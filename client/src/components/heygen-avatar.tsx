import { useState, useEffect, useRef, useCallback } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Loader2, Video, VideoOff, AlertCircle, Clock, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import * as LiveKitClient from "livekit-client";

interface HeyGenAvatarProps {
  personaRole: string;
  personaName?: string;
  blueprintId?: number;
  region?: string;
  vertical?: string;
  onMessage?: (message: string) => void;
  onSessionStart?: (sessionId: string) => void;
  onSessionEnd?: () => void;
  aiResponse?: string;
  discoveryProgress?: {
    matched: number;
    required: number;
    canFinish: boolean;
  };
  showSuccessAnimation?: boolean;
  fallbackAvatar?: string;
  isSpeaking?: boolean;
}

interface SessionInfo {
  sessionId: string;
  accessToken: string;
  url: string;
  avatarId: string;
}

const SESSION_TIMEOUT_MS = 10 * 60 * 1000;
const KEEPALIVE_INTERVAL_MS = 30 * 1000;

export function HeyGenAvatar({
  personaRole,
  personaName,
  blueprintId,
  region,
  vertical,
  onMessage,
  onSessionStart,
  onSessionEnd,
  aiResponse,
  discoveryProgress,
  showSuccessAnimation = false,
  fallbackAvatar,
  isSpeaking = false
}: HeyGenAvatarProps) {
  const { toast } = useToast();
  const [sessionInfo, setSessionInfo] = useState<SessionInfo | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isAvatarSpeaking, setIsAvatarSpeaking] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const roomRef = useRef<LiveKitClient.Room | null>(null);
  const keepaliveIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const sessionStartTimeRef = useRef<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const isConnectingRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  const { data: heygenStatus } = useQuery<{ configured: boolean; activeSessions: number }>({
    queryKey: ["/api/heygen/status"],
    refetchInterval: 60000,
  });

  const createSessionMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/heygen/session", {
        personaRole,
        blueprintId,
        region,
        vertical
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to create session");
      }
      return res.json();
    },
    onSuccess: async (data: SessionInfo) => {
      setSessionInfo(data);
      sessionStartTimeRef.current = Date.now();
      onSessionStart?.(data.sessionId);
      await connectToStream(data);
    },
    onError: (error: Error) => {
      const isLimitError = error.message?.includes("limit") || error.message?.includes("concurrent");
      toast({
        title: isLimitError ? "Session Limit Reached" : "Connection Failed",
        description: isLimitError 
          ? "HeyGen session limit reached. Please wait a few minutes for previous sessions to expire, or upgrade your HeyGen plan."
          : "Could not connect to avatar. Using fallback mode.",
        variant: "destructive"
      });
    }
  });

  const startSessionMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      const res = await apiRequest("POST", `/api/heygen/session/${sessionId}/start`, {});
      if (!res.ok) throw new Error("Failed to start session");
      return res.json();
    }
  });

  const speakMutation = useMutation({
    mutationFn: async ({ sessionId, text }: { sessionId: string; text: string }) => {
      const res = await apiRequest("POST", `/api/heygen/session/${sessionId}/speak`, {
        text,
        taskType: "talk"
      });
      if (!res.ok) throw new Error("Failed to send speak command");
      return res.json();
    },
    onSuccess: () => {
      setIsAvatarSpeaking(true);
      lastActivityRef.current = Date.now();
    }
  });

  const stopSessionMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      const res = await apiRequest("POST", `/api/heygen/session/${sessionId}/stop`, {});
      return res.json();
    },
    onSuccess: () => {
      cleanupSession();
    }
  });

  const keepaliveMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      const res = await apiRequest("POST", `/api/heygen/session/${sessionId}/keepalive`, {});
      return res.json();
    }
  });

  const connectToStream = async (session: SessionInfo) => {
    if (isConnectingRef.current) {
      console.log("[HeyGen] Already connecting, skipping...");
      return;
    }
    isConnectingRef.current = true;
    
    try {
      console.log("[HeyGen] Creating room with URL:", session.url);
      console.log("[HeyGen] Token preview:", session.accessToken.substring(0, 50) + "...");
      
      const room = new LiveKitClient.Room({
        adaptiveStream: true,
        dynacast: true,
      });
      roomRef.current = room;

      room.on(LiveKitClient.RoomEvent.TrackSubscribed, (track, publication, participant) => {
        console.log("[HeyGen] Track subscribed:", track.kind, participant.identity);
        if (track.kind === "video" && videoRef.current) {
          track.attach(videoRef.current);
          setIsConnected(true);
        }
        if (track.kind === "audio") {
          const audioElement = track.attach();
          document.body.appendChild(audioElement);
        }
      });

      room.on(LiveKitClient.RoomEvent.TrackUnsubscribed, (track) => {
        console.log("[HeyGen] Track unsubscribed:", track.kind);
        if (track.kind === "video" && videoRef.current) {
          track.detach(videoRef.current);
        }
        if (track.kind === "audio") {
          track.detach();
        }
      });

      room.on(LiveKitClient.RoomEvent.Connected, async () => {
        console.log("[HeyGen] Room connected, starting HeyGen session...");
        isConnectingRef.current = false;
        if (!mountedRef.current) {
          console.log("[HeyGen] Component unmounted, aborting session start");
          return;
        }
        try {
          await startSessionMutation.mutateAsync(session.sessionId);
          console.log("[HeyGen] Session started successfully");
          startKeepalive(session.sessionId);
        } catch (err) {
          console.error("[HeyGen] Failed to start session after connect:", err);
          if (mountedRef.current) {
            toast({
              title: "Session Start Failed",
              description: "Connected to stream but failed to start avatar.",
              variant: "destructive"
            });
          }
        }
      });

      room.on(LiveKitClient.RoomEvent.Reconnecting, () => {
        console.log("[HeyGen] Room reconnecting...");
      });

      room.on(LiveKitClient.RoomEvent.Reconnected, () => {
        console.log("[HeyGen] Room reconnected");
      });

      room.on(LiveKitClient.RoomEvent.Disconnected, (reason) => {
        console.log("[HeyGen] Room disconnected, reason:", reason);
        setIsConnected(false);
        onSessionEnd?.();
      });

      room.on(LiveKitClient.RoomEvent.SignalConnected, () => {
        console.log("[HeyGen] Signal connected");
      });

      room.on(LiveKitClient.RoomEvent.MediaDevicesError, (error) => {
        console.error("[HeyGen] Media devices error:", error);
      });

      room.on(LiveKitClient.RoomEvent.DataReceived, (payload) => {
        try {
          const message = new TextDecoder().decode(payload);
          console.log("[HeyGen] Data received:", message);
          const data = JSON.parse(message);
          if (data.type === "avatar_stop_talking") {
            setIsAvatarSpeaking(false);
          }
          onMessage?.(message);
        } catch (e) {
          console.error("Error parsing message:", e);
        }
      });

      console.log("[HeyGen] Attempting to connect to room...");
      await room.connect(session.url, session.accessToken);
      console.log("[HeyGen] Room.connect() completed, state:", room.state);

      if (room.state === LiveKitClient.ConnectionState.Connected) {
        console.log("[HeyGen] Already connected, starting session...");
        try {
          await startSessionMutation.mutateAsync(session.sessionId);
          console.log("[HeyGen] Session started successfully");
          startKeepalive(session.sessionId);
        } catch (err) {
          console.error("[HeyGen] Failed to start session:", err);
        }
      }

    } catch (error: any) {
      console.error("[HeyGen] Failed to connect to LiveKit:", error);
      console.error("[HeyGen] Error details:", error?.message, error?.code);
      isConnectingRef.current = false;
      if (mountedRef.current) {
        toast({
          title: "Stream Connection Failed",
          description: error?.message || "Could not establish video stream. Please try again.",
          variant: "destructive"
        });
        cleanupSession();
      }
    }
  };

  const startKeepalive = (sessionId: string) => {
    if (keepaliveIntervalRef.current) {
      clearInterval(keepaliveIntervalRef.current);
    }

    keepaliveIntervalRef.current = setInterval(() => {
      const inactiveTime = Date.now() - lastActivityRef.current;
      
      if (inactiveTime >= SESSION_TIMEOUT_MS) {
        toast({
          title: "Session Timeout",
          description: "Session ended due to inactivity to preserve credits.",
        });
        stopSession();
        return;
      }

      keepaliveMutation.mutate(sessionId);
      
      if (sessionStartTimeRef.current) {
        const elapsed = Date.now() - sessionStartTimeRef.current;
        const remaining = Math.max(0, SESSION_TIMEOUT_MS - (Date.now() - lastActivityRef.current));
        setTimeRemaining(Math.floor(remaining / 1000));
      }
    }, KEEPALIVE_INTERVAL_MS);
  };

  const cleanupSession = useCallback(() => {
    if (keepaliveIntervalRef.current) {
      clearInterval(keepaliveIntervalRef.current);
      keepaliveIntervalRef.current = null;
    }

    if (roomRef.current) {
      roomRef.current.disconnect();
      roomRef.current = null;
    }

    setSessionInfo(null);
    setIsConnected(false);
    setIsAvatarSpeaking(false);
    setTimeRemaining(null);
    sessionStartTimeRef.current = null;
    onSessionEnd?.();
  }, [onSessionEnd]);

  const stopSession = useCallback(() => {
    if (sessionInfo) {
      stopSessionMutation.mutate(sessionInfo.sessionId);
    } else {
      cleanupSession();
    }
  }, [sessionInfo, cleanupSession]);

  const lastSpokenRef = useRef<string | null>(null);
  
  useEffect(() => {
    if (aiResponse && sessionInfo && isConnected && aiResponse !== lastSpokenRef.current) {
      lastSpokenRef.current = aiResponse;
      speakMutation.mutate({ sessionId: sessionInfo.sessionId, text: aiResponse });
    }
  }, [aiResponse, sessionInfo, isConnected]);

  useEffect(() => {
    if (showSuccessAnimation) {
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 2000);
    }
  }, [showSuccessAnimation]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      isConnectingRef.current = false;
      if (keepaliveIntervalRef.current) {
        clearInterval(keepaliveIntervalRef.current);
        keepaliveIntervalRef.current = null;
      }
      if (roomRef.current) {
        roomRef.current.disconnect();
        roomRef.current = null;
      }
    };
  }, []);

  const updateActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
  }, []);

  const isConfigured = heygenStatus?.configured ?? false;

  if (!isConfigured) {
    return (
      <div className="relative w-full aspect-video bg-muted rounded-lg overflow-hidden flex items-center justify-center">
        {fallbackAvatar ? (
          <div className="relative w-full h-full">
            <img 
              src={fallbackAvatar} 
              alt={personaName || "AI Persona"} 
              className="w-full h-full object-cover"
            />
            {isSpeaking && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <motion.div
                  className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-black/60 px-3 py-1.5 rounded-full"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                >
                  <motion.div
                    className="w-1.5 h-3 bg-primary rounded-full"
                    animate={{ scaleY: [1, 1.8, 1] }}
                    transition={{ duration: 0.4, repeat: Infinity, repeatDelay: 0.1 }}
                  />
                  <motion.div
                    className="w-1.5 h-3 bg-primary rounded-full"
                    animate={{ scaleY: [1, 2, 1] }}
                    transition={{ duration: 0.5, repeat: Infinity, repeatDelay: 0.05 }}
                  />
                  <motion.div
                    className="w-1.5 h-3 bg-primary rounded-full"
                    animate={{ scaleY: [1, 1.5, 1] }}
                    transition={{ duration: 0.35, repeat: Infinity, repeatDelay: 0.15 }}
                  />
                  <motion.div
                    className="w-1.5 h-3 bg-primary rounded-full"
                    animate={{ scaleY: [1, 2.2, 1] }}
                    transition={{ duration: 0.45, repeat: Infinity, repeatDelay: 0 }}
                  />
                  <motion.div
                    className="w-1.5 h-3 bg-primary rounded-full"
                    animate={{ scaleY: [1, 1.6, 1] }}
                    transition={{ duration: 0.38, repeat: Infinity, repeatDelay: 0.08 }}
                  />
                </motion.div>
              </div>
            )}
            <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-4">
              <p className="text-white text-sm font-medium">{personaName || "AI Persona"}</p>
            </div>
          </div>
        ) : (
          <div className="text-center p-4">
            <VideoOff className="w-12 h-12 mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Video avatar not available</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full aspect-video bg-black rounded-lg overflow-hidden" onClick={updateActivity}>
      <video 
        ref={videoRef}
        autoPlay
        playsInline
        muted={false}
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          isConnected ? "opacity-100" : "opacity-0"
        }`}
        data-testid="video-heygen-avatar"
      />

      {!isConnected && !createSessionMutation.isPending && !sessionInfo && (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-background/80 to-background">
          {fallbackAvatar ? (
            <div className="relative w-full h-full">
              <img 
                src={fallbackAvatar} 
                alt={personaName || "AI Persona"} 
                className="w-full h-full object-cover opacity-50"
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <Button
                  onClick={() => createSessionMutation.mutate()}
                  size="lg"
                  className="gap-2"
                  data-testid="button-start-avatar"
                >
                  <Video className="w-5 h-5" />
                  Start Video Avatar
                </Button>
              </div>
            </div>
          ) : (
            <Button
              onClick={() => createSessionMutation.mutate()}
              size="lg"
              className="gap-2"
              data-testid="button-start-avatar"
            >
              <Video className="w-5 h-5" />
              Start Video Avatar
            </Button>
          )}
        </div>
      )}

      {(createSessionMutation.isPending || (sessionInfo && !isConnected)) && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80">
          <div className="text-center space-y-3">
            <Loader2 className="w-10 h-10 animate-spin mx-auto text-primary" />
            <p className="text-sm text-muted-foreground">Connecting to avatar...</p>
          </div>
        </div>
      )}

      {isConnected && (
        <>
          <div className="absolute top-3 left-3 flex items-center gap-2">
            <Badge variant="secondary" className="bg-green-500/20 text-green-400 border-green-500/30">
              <div className="w-2 h-2 rounded-full bg-green-400 mr-1.5 animate-pulse" />
              Live
            </Badge>
            {isAvatarSpeaking && (
              <Badge variant="secondary" className="bg-blue-500/20 text-blue-400 border-blue-500/30">
                Speaking
              </Badge>
            )}
          </div>

          {timeRemaining !== null && timeRemaining < 120 && (
            <div className="absolute top-3 right-3">
              <Badge variant="secondary" className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
                <Clock className="w-3 h-3 mr-1" />
                {Math.floor(timeRemaining / 60)}:{(timeRemaining % 60).toString().padStart(2, "0")}
              </Badge>
            </div>
          )}

          <div className="absolute bottom-3 right-3">
            <Button
              variant="outline"
              size="sm"
              onClick={stopSession}
              className="bg-background/50 backdrop-blur-sm"
              data-testid="button-stop-avatar"
            >
              <VideoOff className="w-4 h-4 mr-1" />
              End
            </Button>
          </div>
        </>
      )}

      <AnimatePresence>
        {showSuccess && (
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
          >
            <motion.div
              animate={{ 
                scale: [1, 1.2, 1],
                rotate: [0, 10, -10, 0]
              }}
              transition={{ duration: 0.5 }}
              className="bg-green-500/30 backdrop-blur-md rounded-full p-6"
            >
              <CheckCircle2 className="w-16 h-16 text-green-400" />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {discoveryProgress && (
        <div className="absolute bottom-3 left-3">
          <Badge 
            variant="secondary" 
            className={`backdrop-blur-sm ${
              discoveryProgress.canFinish 
                ? "bg-green-500/20 text-green-400 border-green-500/30" 
                : "bg-background/50"
            }`}
          >
            Discovery: {discoveryProgress.matched}/{discoveryProgress.required}
          </Badge>
        </div>
      )}
    </div>
  );
}
