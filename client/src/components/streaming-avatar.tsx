import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Loader2, Video, VideoOff, Clock, CheckCircle2, Volume2, VolumeX, Wifi, WifiOff } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { GENDER_AVATARS, getVideoPresenterForPersona, getVoiceStyleForPersona, getPersonaProfile } from "@/lib/avatar-utils";
import genericBusinessAvatar from "@/assets/images/generic-business-avatar.png";
import { useAvatarSync } from "@/hooks/use-avatar-sync";

interface StreamingAvatarProps {
  personaRole: string;
  personaName?: string;
  blueprintId?: number;
  region?: string;
  vertical?: string;
  gender?: "male" | "female";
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
  isMasterOrg?: boolean;
  autoStartOnEngage?: boolean;
  hasUserEngaged?: boolean;
}

interface SessionInfo {
  sessionId: string;
  streamId: string;
  iceServers: any[];
  sdpOffer: string;
}

const SESSION_TIMEOUT_MS = 10 * 60 * 1000;
const KEEPALIVE_INTERVAL_MS = 30 * 1000;

export function StreamingAvatar({
  personaRole,
  personaName,
  blueprintId,
  region,
  vertical,
  gender = "female",
  onMessage,
  onSessionStart,
  onSessionEnd,
  aiResponse,
  discoveryProgress,
  showSuccessAnimation = false,
  fallbackAvatar,
  isSpeaking = false,
  isMasterOrg = false,
  autoStartOnEngage = true,
  hasUserEngaged = false
}: StreamingAvatarProps) {
  const { toast } = useToast();
  const [sessionInfo, setSessionInfo] = useState<SessionInfo | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isAvatarSpeaking, setIsAvatarSpeaking] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [autoTTS, setAutoTTS] = useState(false);
  const [localIsSpeaking, setLocalIsSpeaking] = useState(false);
  const [useWebSocketSync, setUseWebSocketSync] = useState(false);
  const [webRtcFailed, setWebRtcFailed] = useState(false);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const wsAudioRef = useRef<HTMLAudioElement | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const keepaliveIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const sessionStartTimeRef = useRef<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const isConnectingRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const { data: streamingStatus, isLoading: isStatusLoading } = useQuery<{ configured: boolean; activeSessions: number }>({
    queryKey: ["/api/streaming/status"],
    refetchInterval: 60000,
    enabled: isMasterOrg,
  });

  const voiceStyle = useMemo(() => {
    return getVoiceStyleForPersona(personaName);
  }, [personaName]);

  const playWsAudio = useCallback((audioBase64: string, format: string) => {
    try {
      const audioBlob = new Blob(
        [Uint8Array.from(atob(audioBase64), c => c.charCodeAt(0))],
        { type: `audio/${format}` }
      );
      const audioUrl = URL.createObjectURL(audioBlob);
      
      if (wsAudioRef.current) {
        wsAudioRef.current.pause();
      }
      
      const audio = new Audio(audioUrl);
      wsAudioRef.current = audio;
      
      setLocalIsSpeaking(true);
      audio.onended = () => {
        setLocalIsSpeaking(false);
        URL.revokeObjectURL(audioUrl);
      };
      audio.onerror = () => {
        setLocalIsSpeaking(false);
        URL.revokeObjectURL(audioUrl);
      };
      
      audio.play().catch(err => {
        console.error("[StreamingAvatar] WebSocket audio play error:", err);
        setLocalIsSpeaking(false);
      });
    } catch (error) {
      console.error("[StreamingAvatar] Error playing WebSocket audio:", error);
    }
  }, []);

  const avatarSync = useAvatarSync({
    organizationId: 1,
    voiceStyle: voiceStyle,
    autoConnect: isMasterOrg && useWebSocketSync,
    onAudioReceived: playWsAudio,
    onSpeakingStarted: () => setLocalIsSpeaking(true),
    onSpeakingEnded: () => setLocalIsSpeaking(false),
    onError: (error) => {
      console.error("[StreamingAvatar] WebSocket sync error:", error);
    }
  });

  const buildSourceUrl = useCallback(() => {
    const profile = getPersonaProfile(personaName);
    if (profile) {
      return profile.videoPresenter;
    }
    
    const DEFAULT_DID_PRESENTER = GENDER_AVATARS[gender];
    
    if (fallbackAvatar && fallbackAvatar.startsWith("https://")) {
      return fallbackAvatar;
    }
    
    return DEFAULT_DID_PRESENTER;
  }, [fallbackAvatar, gender, personaName]);

  const canUseStreaming = isMasterOrg && streamingStatus?.configured === true;

  const createSessionMutation = useMutation({
    mutationFn: async () => {
      if (!canUseStreaming) {
        throw new Error("Streaming not available for this organization");
      }
      
      const sourceUrl = buildSourceUrl();
      
      if (!sourceUrl.startsWith("http") && !sourceUrl.startsWith("data:")) {
        throw new Error("Invalid source URL for streaming avatar");
      }
      
      const res = await apiRequest("POST", "/api/streaming/session", {
        personaRole,
        blueprintId,
        region,
        vertical,
        sourceUrl,
        gender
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
      await setupWebRTCConnection(data);
    },
    onError: (error: Error) => {
      toast({
        title: "Connection Failed",
        description: error.message || "Could not connect to streaming avatar.",
        variant: "destructive"
      });
    }
  });

  const speakMutation = useMutation({
    mutationFn: async ({ sessionId, text }: { sessionId: string; text: string }) => {
      if (!canUseStreaming) {
        throw new Error("Streaming not available");
      }
      const res = await apiRequest("POST", `/api/streaming/session/${sessionId}/speak`, {
        text,
        region,
        gender,
        voiceStyle
      });
      if (!res.ok) throw new Error("Failed to send speak command");
      return res.json();
    },
    onSuccess: () => {
      setIsAvatarSpeaking(true);
      lastActivityRef.current = Date.now();
    }
  });

  const closeSessionMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      const res = await apiRequest("POST", `/api/streaming/session/${sessionId}/close`, {});
      return res.json();
    },
    onSuccess: () => {
      cleanupSession();
    }
  });

  const keepaliveMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      const res = await apiRequest("POST", `/api/streaming/session/${sessionId}/keepalive`, {});
      return res.json();
    }
  });

  const setupWebRTCConnection = async (session: SessionInfo) => {
    if (isConnectingRef.current) {
      console.log("[StreamingAvatar] Already connecting, skipping...");
      return;
    }
    isConnectingRef.current = true;

    try {
      console.log("[StreamingAvatar] Setting up WebRTC connection");

      const peerConnection = new RTCPeerConnection({
        iceServers: session.iceServers.length > 0 ? session.iceServers : [
          { urls: "stun:stun.l.google.com:19302" }
        ]
      });
      peerConnectionRef.current = peerConnection;

      peerConnection.ontrack = (event) => {
        console.log("[StreamingAvatar] Received track:", event.track.kind, "streams:", event.streams.length);
        if (event.track.kind === "video" && videoRef.current) {
          console.log("[StreamingAvatar] Setting video srcObject");
          videoRef.current.srcObject = event.streams[0];
          videoRef.current.onloadedmetadata = () => {
            console.log("[StreamingAvatar] Video metadata loaded, playing...");
            videoRef.current?.play().catch(e => console.error("[StreamingAvatar] Play error:", e));
          };
          setIsConnected(true);
        }
      };

      peerConnection.onicecandidate = async (event) => {
        if (event.candidate) {
          console.log("[StreamingAvatar] Sending ICE candidate");
          try {
            await apiRequest("POST", `/api/streaming/session/${session.sessionId}/ice`, {
              candidate: event.candidate.candidate,
              sdpMid: event.candidate.sdpMid,
              sdpMLineIndex: event.candidate.sdpMLineIndex
            });
          } catch (error) {
            console.error("[StreamingAvatar] Error sending ICE candidate:", error);
          }
        }
      };

      peerConnection.oniceconnectionstatechange = () => {
        console.log("[StreamingAvatar] ICE connection state:", peerConnection.iceConnectionState);
        if (peerConnection.iceConnectionState === "connected" || peerConnection.iceConnectionState === "completed") {
          console.log("[StreamingAvatar] ICE connected! Starting keepalive...");
          setIsConnected(true);
          startKeepalive(session.sessionId);
        } else if (peerConnection.iceConnectionState === "disconnected" || 
                   peerConnection.iceConnectionState === "failed") {
          console.log("[StreamingAvatar] ICE failed/disconnected");
          setIsConnected(false);
          onSessionEnd?.();
        }
      };

      peerConnection.onconnectionstatechange = () => {
        console.log("[StreamingAvatar] Connection state:", peerConnection.connectionState);
      };

      console.log("[StreamingAvatar] Setting remote description from D-ID offer...");
      console.log("[StreamingAvatar] SDP offer length:", session.sdpOffer?.length);
      
      if (!session.sdpOffer) {
        throw new Error("No SDP offer received from D-ID");
      }

      // Remove data channel section from SDP to avoid potential issues
      let modifiedSdp = session.sdpOffer;
      const dataChannelIndex = modifiedSdp.indexOf("m=application");
      if (dataChannelIndex > 0) {
        modifiedSdp = modifiedSdp.substring(0, dataChannelIndex);
        // Also remove data channel from BUNDLE group
        modifiedSdp = modifiedSdp.replace("a=group:BUNDLE a v d", "a=group:BUNDLE a v");
        console.log("[StreamingAvatar] Removed data channel from SDP");
      }

      const offer = new RTCSessionDescription({
        type: "offer",
        sdp: modifiedSdp
      });
      
      console.log("[StreamingAvatar] Calling setRemoteDescription...");
      
      // Add timeout for setRemoteDescription (5 seconds) - if it hangs, WebRTC isn't working
      const setRemotePromise = peerConnection.setRemoteDescription(offer);
      const timeoutPromise = new Promise<never>((_, reject) => 
        setTimeout(() => reject(new Error("WebRTC connection timeout - falling back to 2D avatar")), 5000)
      );
      
      await Promise.race([setRemotePromise, timeoutPromise]);
      console.log("[StreamingAvatar] Remote description set successfully");

      console.log("[StreamingAvatar] Creating answer...");
      const answer = await peerConnection.createAnswer();
      console.log("[StreamingAvatar] Answer created with SDP length:", answer.sdp?.length);
      
      await peerConnection.setLocalDescription(answer);
      console.log("[StreamingAvatar] Local description set");

      console.log("[StreamingAvatar] Sending SDP answer to start stream...");
      const res = await apiRequest("POST", `/api/streaming/session/${session.sessionId}/start`, {
        sdpAnswer: answer.sdp
      });

      const responseText = await res.text();
      console.log("[StreamingAvatar] Start stream response:", res.status, responseText);

      if (!res.ok) {
        console.error("[StreamingAvatar] Start stream failed:", responseText);
        throw new Error("Failed to start stream");
      }

      console.log("[StreamingAvatar] WebRTC connection established, waiting for ICE...");
      isConnectingRef.current = false;

    } catch (error: any) {
      console.error("[StreamingAvatar] Failed to setup WebRTC:", error);
      isConnectingRef.current = false;
      
      if (mountedRef.current) {
        // Check if this is a timeout error - indicates WebRTC environment issue
        const isTimeoutError = error?.message?.includes("timeout") || error?.message?.includes("falling back");
        
        if (isTimeoutError) {
          console.log("[StreamingAvatar] WebRTC failed, enabling 2D avatar fallback with TTS");
          setWebRtcFailed(true);
          setAutoTTS(true); // Enable auto TTS for the fallback mode
          setSessionInfo(null); // Clear session to ensure clean fallback state
          setIsConnected(false);
          toast({
            title: "Video streaming unavailable",
            description: "Using animated avatar with voice instead.",
          });
        } else {
          toast({
            title: "Stream Connection Failed",
            description: error?.message || "Could not establish video stream.",
            variant: "destructive"
          });
        }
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
          description: "Session ended due to inactivity.",
        });
        stopSession();
        return;
      }

      keepaliveMutation.mutate(sessionId);
      
      if (sessionStartTimeRef.current) {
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

    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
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
      closeSessionMutation.mutate(sessionInfo.sessionId);
    } else {
      cleanupSession();
    }
  }, [sessionInfo, cleanupSession]);

  const playTTS = useCallback(async (text: string) => {
    if (!text || localIsSpeaking) return;
    
    try {
      setLocalIsSpeaking(true);
      const response = await apiRequest("POST", "/api/tts/speak", { text, region });
      
      if (!response.ok) {
        throw new Error("TTS request failed");
      }
      
      const blob = await response.blob();
      const audioUrl = URL.createObjectURL(blob);
      
      if (audioRef.current) {
        audioRef.current.pause();
      }
      
      const audio = new Audio(audioUrl);
      audioRef.current = audio;
      
      audio.onended = () => {
        setLocalIsSpeaking(false);
        URL.revokeObjectURL(audioUrl);
      };
      
      audio.onerror = () => {
        setLocalIsSpeaking(false);
        URL.revokeObjectURL(audioUrl);
      };
      
      await audio.play();
    } catch (error) {
      console.error("[StreamingAvatar] TTS error:", error);
      setLocalIsSpeaking(false);
    }
  }, [region, localIsSpeaking]);

  const lastSpokenRef = useRef<string | null>(null);
  const pendingResponseRef = useRef<string | null>(null);
  
  // Store response that arrived before WebRTC failed
  useEffect(() => {
    if (aiResponse && !webRtcFailed) {
      pendingResponseRef.current = aiResponse;
    }
  }, [aiResponse, webRtcFailed]);
  
  // When webRtcFailed becomes true with autoTTS, speak the pending response
  useEffect(() => {
    if (webRtcFailed && autoTTS && pendingResponseRef.current && pendingResponseRef.current !== lastSpokenRef.current) {
      console.log("[StreamingAvatar] WebRTC fallback activated - playing pending TTS");
      lastSpokenRef.current = pendingResponseRef.current;
      playTTS(pendingResponseRef.current);
      pendingResponseRef.current = null;
    }
  }, [webRtcFailed, autoTTS, playTTS]);
  
  useEffect(() => {
    if (aiResponse && aiResponse !== lastSpokenRef.current) {
      // If WebRTC failed, always use TTS fallback
      if (webRtcFailed && autoTTS) {
        console.log("[StreamingAvatar] Playing TTS (WebRTC fallback mode)");
        lastSpokenRef.current = aiResponse;
        playTTS(aiResponse);
        return;
      }
      
      if (sessionInfo && isConnected) {
        lastSpokenRef.current = aiResponse;
        if (useWebSocketSync && avatarSync.isConnected) {
          avatarSync.setDIDSession(sessionInfo.sessionId);
          avatarSync.speak(aiResponse);
        } else {
          speakMutation.mutate({ sessionId: sessionInfo.sessionId, text: aiResponse });
        }
      } else if (useWebSocketSync && avatarSync.isConnected) {
        lastSpokenRef.current = aiResponse;
        avatarSync.speak(aiResponse);
      } else if (autoTTS && !sessionInfo) {
        lastSpokenRef.current = aiResponse;
        playTTS(aiResponse);
      }
    }
  }, [aiResponse, sessionInfo, isConnected, autoTTS, playTTS, useWebSocketSync, avatarSync, webRtcFailed]);

  useEffect(() => {
    if (showSuccessAnimation) {
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 2000);
    }
  }, [showSuccessAnimation]);

  const hasAutoStartedRef = useRef(false);
  
  useEffect(() => {
    if (
      autoStartOnEngage && 
      hasUserEngaged && 
      canUseStreaming && 
      !sessionInfo && 
      !createSessionMutation.isPending &&
      !hasAutoStartedRef.current
    ) {
      hasAutoStartedRef.current = true;
      createSessionMutation.mutate();
    }
  }, [autoStartOnEngage, hasUserEngaged, canUseStreaming, sessionInfo, createSessionMutation.isPending]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      isConnectingRef.current = false;
      if (keepaliveIntervalRef.current) {
        clearInterval(keepaliveIntervalRef.current);
        keepaliveIntervalRef.current = null;
      }
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
        peerConnectionRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (wsAudioRef.current) {
        wsAudioRef.current.pause();
        wsAudioRef.current = null;
      }
      avatarSync.disconnect();
    };
  }, [avatarSync]);

  const updateActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
  }, []);

  const avatarImage = fallbackAvatar || genericBusinessAvatar;
  const showSpeakingIndicator = isSpeaking || localIsSpeaking || isAvatarSpeaking;

  if (isMasterOrg && isStatusLoading) {
    return (
      <div className="relative w-full aspect-video bg-muted rounded-lg overflow-hidden flex items-center justify-center">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" />
          <p className="text-sm text-muted-foreground">Checking video availability...</p>
        </div>
      </div>
    );
  }

  // Show 2D avatar if streaming not available OR if WebRTC failed (fallback mode)
  if (!canUseStreaming || webRtcFailed) {
    return (
      <div className="relative w-full aspect-video bg-muted rounded-lg overflow-hidden flex items-center justify-center">
        <div className="relative w-full h-full">
          <img 
            src={avatarImage} 
            alt={personaName || "AI Persona"} 
            className="w-full h-full object-cover"
          />
          {showSpeakingIndicator && (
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
          <div className="absolute top-3 right-3 flex gap-2">
            {isMasterOrg && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setUseWebSocketSync(!useWebSocketSync);
                  if (!useWebSocketSync) {
                    avatarSync.connect();
                  } else {
                    avatarSync.disconnect();
                  }
                }}
                className={`bg-black/40 hover:bg-black/60 text-white ${useWebSocketSync && avatarSync.isConnected ? 'ring-2 ring-green-400' : ''}`}
                data-testid="button-toggle-ws-sync"
                title={useWebSocketSync ? "WebSocket Sync Active" : "Enable WebSocket Sync"}
              >
                {useWebSocketSync && avatarSync.isConnected ? <Wifi className="h-4 w-4 text-green-400" /> : <WifiOff className="h-4 w-4" />}
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setAutoTTS(!autoTTS)}
              className="bg-black/40 hover:bg-black/60 text-white"
              data-testid="button-toggle-tts"
            >
              {autoTTS ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </Button>
          </div>
        </div>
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
        data-testid="video-streaming-avatar"
      />

      {!isConnected && !createSessionMutation.isPending && !sessionInfo && (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-background/80 to-background">
          <div className="relative w-full h-full">
            <img 
              src={avatarImage} 
              alt={personaName || "AI Persona"} 
              className="w-full h-full object-cover opacity-50"
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <Button
                onClick={() => createSessionMutation.mutate()}
                size="lg"
                className="gap-2"
                data-testid="button-start-streaming-avatar"
              >
                <Video className="w-5 h-5" />
                Start Video Avatar
              </Button>
            </div>
          </div>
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
            {useWebSocketSync && avatarSync.isConnected && (
              <Badge variant="secondary" className="bg-purple-500/20 text-purple-400 border-purple-500/30">
                <Wifi className="w-3 h-3 mr-1" />
                WS Sync
              </Badge>
            )}
            {(isAvatarSpeaking || avatarSync.isSpeaking) && (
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
              data-testid="button-stop-streaming-avatar"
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
