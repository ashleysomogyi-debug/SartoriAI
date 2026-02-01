import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Loader2, Video, VideoOff, Clock, CheckCircle2, Volume2, VolumeX, Wifi, WifiOff } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { GENDER_AVATARS, getVoiceStyleForPersona, getPersonaProfile } from "@/lib/avatar-utils";
import genericBusinessAvatar from "@/assets/images/generic-business-avatar.png";
import { useAvatarSync } from "@/hooks/use-avatar-sync";

type ConnectionState = 'idle' | 'connecting' | 'ready' | 'speaking' | 'error';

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

const SESSION_TIMEOUT_MS = 10 * 60 * 1000;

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
  
  // Connection states
  const [connectionState, setConnectionState] = useState<ConnectionState>('idle');
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [autoTTS, setAutoTTS] = useState(false);
  const [localIsSpeaking, setLocalIsSpeaking] = useState(false);
  const [useWebSocketSync, setUseWebSocketSync] = useState(false);
  const [useSdkMode, setUseSdkMode] = useState(true);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [pendingAudioUrl, setPendingAudioUrl] = useState<string | null>(null);
  const [sdkError, setSdkError] = useState<string | null>(null);
  
  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const agentManagerRef = useRef<any>(null);
  const sessionStartTimeRef = useRef<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const mountedRef = useRef<boolean>(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wsAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastSpokenRef = useRef<string | null>(null);
  const keepaliveIntervalRef = useRef<NodeJS.Timeout | null>(null);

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

  // Play avatar response using D-ID Client SDK
  const playAvatarResponse = useCallback(async (text: string) => {
    if (!agentManagerRef.current || connectionState !== 'ready') {
      console.log("[StreamingAvatar] Cannot speak - not connected. State:", connectionState);
      return false;
    }
    
    try {
      console.log("[StreamingAvatar] Speaking via D-ID SDK:", text.substring(0, 50) + "...");
      setConnectionState('speaking');
      
      await agentManagerRef.current.speak({
        type: 'text',
        input: text
      });
      
      return true;
    } catch (error: any) {
      console.error("[StreamingAvatar] SDK speak error:", error);
      setConnectionState('ready');
      return false;
    }
  }, [connectionState]);

  // Initialize D-ID Client SDK connection
  const initializeSdkConnection = useCallback(async () => {
    if (connectionState !== 'idle' && connectionState !== 'error') {
      console.log("[StreamingAvatar] Already connecting or connected");
      return;
    }
    
    setConnectionState('connecting');
    setSdkError(null);
    
    try {
      console.log("[StreamingAvatar] Fetching D-ID client token...");
      
      // Get client key from our backend
      const tokenResponse = await apiRequest("POST", "/api/get-did-token", {});
      
      if (!tokenResponse.ok) {
        const errorData = await tokenResponse.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to get D-ID token");
      }
      
      const tokenData = await tokenResponse.json();
      const clientKey = tokenData.clientKey || tokenData.token;
      
      if (!clientKey) {
        throw new Error("No client key received from server");
      }
      
      console.log("[StreamingAvatar] Got client key, importing D-ID SDK...");
      
      // Dynamically import the D-ID SDK
      const sdk = await import('@d-id/client-sdk');
      
      // Get source URL for avatar
      const sourceUrl = buildSourceUrl();
      console.log("[StreamingAvatar] Using avatar source:", sourceUrl);
      
      // Create auth config
      const auth = {
        type: 'key' as const,
        clientKey: clientKey
      };
      
      // Define SDK callbacks
      const callbacks = {
        onSrcObjectReady: (value: MediaStream) => {
          console.log("[StreamingAvatar] Stream ready, attaching to video element");
          if (videoRef.current) {
            videoRef.current.srcObject = value;
            videoRef.current.play().catch(e => console.error("[StreamingAvatar] Video play error:", e));
          }
          return value;
        },
        onConnectionStateChange: (state: string) => {
          console.log("[StreamingAvatar] Connection state changed:", state);
          if (state === 'connected') {
            setConnectionState('ready');
            sessionStartTimeRef.current = Date.now();
            onSessionStart?.('sdk-session');
          } else if (state === 'disconnected' || state === 'failed') {
            setConnectionState('error');
            setSdkError('Connection lost');
            onSessionEnd?.();
          }
        },
        onVideoStateChange: (state: string) => {
          console.log("[StreamingAvatar] Video state changed:", state);
          if (state === 'speaking') {
            setConnectionState('speaking');
            setLocalIsSpeaking(true);
          } else if (state === 'idle') {
            setConnectionState((prev) => prev === 'speaking' ? 'ready' : prev);
            setLocalIsSpeaking(false);
          }
        },
        onError: (error: any, errorData: any) => {
          console.error("[StreamingAvatar] SDK error:", error, errorData);
          setSdkError(error?.message || 'Unknown error');
          
          // On error, fall back to TTS
          if (connectionState !== 'error') {
            toast({
              title: "Video avatar error",
              description: "Falling back to voice-only mode",
            });
            setConnectionState('error');
            setAutoTTS(true);
          }
        }
      };
      
      // Stream options
      const streamOptions = {
        compatibilityMode: 'auto' as const,
        streamWarmup: true
      };
      
      // We need an agentId - for now, we'll try to list existing agents or create one
      console.log("[StreamingAvatar] Fetching available agents...");
      
      const agentsResponse = await apiRequest("GET", "/api/did-agents");
      let agentId: string | null = null;
      
      if (agentsResponse.ok) {
        const agentsData = await agentsResponse.json();
        const agents = agentsData.agents || [];
        
        if (agents.length > 0) {
          agentId = agents[0].id;
          console.log("[StreamingAvatar] Using existing agent:", agentId);
        }
      }
      
      // If no agent exists, try to create one
      if (!agentId) {
        console.log("[StreamingAvatar] No agent found, creating one...");
        const createResponse = await apiRequest("POST", "/api/did-agent/create", {
          name: `SartoriAI ${personaName || personaRole}`,
          sourceUrl: sourceUrl
        });
        
        if (createResponse.ok) {
          const createData = await createResponse.json();
          agentId = createData.agentId;
          console.log("[StreamingAvatar] Created new agent:", agentId);
        } else {
          const errorText = await createResponse.text();
          console.error("[StreamingAvatar] Failed to create agent:", errorText);
          throw new Error("No D-ID agent available and failed to create one");
        }
      }
      
      if (!agentId) {
        throw new Error("No D-ID agent ID available");
      }
      
      console.log("[StreamingAvatar] Creating agent manager with ID:", agentId);
      
      // Create the agent manager
      const agentManager = await sdk.createAgentManager(agentId, {
        auth,
        callbacks,
        streamOptions
      });
      
      agentManagerRef.current = agentManager;
      
      console.log("[StreamingAvatar] Connecting to D-ID...");
      await agentManager.connect();
      
      console.log("[StreamingAvatar] SDK connected successfully!");
      setConnectionState('ready');
      
    } catch (error: any) {
      console.error("[StreamingAvatar] SDK initialization failed:", error);
      setSdkError(error.message || 'Failed to connect');
      setConnectionState('error');
      setAutoTTS(true); // Enable TTS fallback
      
      toast({
        title: "Video streaming unavailable",
        description: error.message || "Using voice fallback",
      });
    }
  }, [connectionState, buildSourceUrl, personaName, personaRole, onSessionStart, onSessionEnd, toast]);

  // Disconnect SDK
  const disconnectSdk = useCallback(async () => {
    if (agentManagerRef.current) {
      try {
        console.log("[StreamingAvatar] Disconnecting SDK...");
        await agentManagerRef.current.disconnect?.();
      } catch (e) {
        console.error("[StreamingAvatar] Error disconnecting:", e);
      }
      agentManagerRef.current = null;
    }
    setConnectionState('idle');
    setSdkError(null);
    onSessionEnd?.();
  }, [onSessionEnd]);

  // TTS fallback functions
  const playAudioFromUrl = useCallback(async (audioUrl: string, retryOnBlock = true) => {
    try {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      
      const audio = new Audio(audioUrl);
      audioRef.current = audio;
      
      audio.onended = () => {
        setLocalIsSpeaking(false);
        setAudioBlocked(false);
        URL.revokeObjectURL(audioUrl);
      };
      
      audio.onerror = () => {
        console.error("[StreamingAvatar] Audio error during playback");
        setLocalIsSpeaking(false);
        URL.revokeObjectURL(audioUrl);
      };
      
      await audio.play();
      setAudioBlocked(false);
      console.log("[StreamingAvatar] Audio playing successfully");
    } catch (error: any) {
      console.error("[StreamingAvatar] Audio play error:", error?.name, error?.message);
      
      if (error?.name === "NotAllowedError" && retryOnBlock) {
        console.log("[StreamingAvatar] Autoplay blocked - waiting for user interaction");
        setAudioBlocked(true);
        setPendingAudioUrl(audioUrl);
        setLocalIsSpeaking(false);
      } else {
        setLocalIsSpeaking(false);
        URL.revokeObjectURL(audioUrl);
      }
    }
  }, []);

  const playTTS = useCallback(async (text: string) => {
    if (!text || localIsSpeaking) return;
    
    try {
      setLocalIsSpeaking(true);
      console.log("[StreamingAvatar] Requesting TTS for:", text.substring(0, 50) + "...");
      const response = await apiRequest("POST", "/api/tts/speak", { text, region });
      
      if (!response.ok) {
        throw new Error("TTS request failed");
      }
      
      const blob = await response.blob();
      console.log("[StreamingAvatar] Received TTS audio:", blob.size, "bytes");
      const audioUrl = URL.createObjectURL(blob);
      
      await playAudioFromUrl(audioUrl);
    } catch (error) {
      console.error("[StreamingAvatar] TTS error:", error);
      setLocalIsSpeaking(false);
    }
  }, [region, localIsSpeaking, playAudioFromUrl]);

  const handleEnableAudio = useCallback(() => {
    if (pendingAudioUrl) {
      setLocalIsSpeaking(true);
      playAudioFromUrl(pendingAudioUrl, false);
      setPendingAudioUrl(null);
    }
  }, [pendingAudioUrl, playAudioFromUrl]);

  // Handle AI response - speak via SDK or TTS
  useEffect(() => {
    if (aiResponse && aiResponse !== lastSpokenRef.current) {
      lastSpokenRef.current = aiResponse;
      
      // Try SDK first if connected
      if (useSdkMode && connectionState === 'ready' && agentManagerRef.current) {
        playAvatarResponse(aiResponse);
      } else if (autoTTS || connectionState === 'error') {
        // Fall back to TTS
        playTTS(aiResponse);
      } else if (useWebSocketSync && avatarSync.isConnected) {
        avatarSync.speak(aiResponse);
      }
    }
  }, [aiResponse, connectionState, useSdkMode, autoTTS, playAvatarResponse, playTTS, useWebSocketSync, avatarSync]);

  // Auto-start on engage
  const hasAutoStartedRef = useRef(false);
  
  useEffect(() => {
    if (
      autoStartOnEngage && 
      hasUserEngaged && 
      canUseStreaming && 
      useSdkMode &&
      connectionState === 'idle' &&
      !hasAutoStartedRef.current
    ) {
      hasAutoStartedRef.current = true;
      initializeSdkConnection();
    }
  }, [autoStartOnEngage, hasUserEngaged, canUseStreaming, useSdkMode, connectionState, initializeSdkConnection]);

  // Show success animation
  useEffect(() => {
    if (showSuccessAnimation) {
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 2000);
    }
  }, [showSuccessAnimation]);

  // Cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      disconnectSdk();
      if (keepaliveIntervalRef.current) {
        clearInterval(keepaliveIntervalRef.current);
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (wsAudioRef.current) {
        wsAudioRef.current.pause();
      }
      avatarSync.disconnect();
    };
  }, [disconnectSdk, avatarSync]);

  const avatarImage = fallbackAvatar || genericBusinessAvatar;
  const showSpeakingIndicator = isSpeaking || localIsSpeaking || connectionState === 'speaking';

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

  // Show 2D avatar fallback for non-Master orgs
  if (!canUseStreaming) {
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
                {[0.4, 0.5, 0.35, 0.45, 0.38].map((duration, i) => (
                  <motion.div
                    key={i}
                    className="w-1.5 h-3 bg-primary rounded-full"
                    animate={{ scaleY: [1, 1.5 + i * 0.2, 1] }}
                    transition={{ duration, repeat: Infinity, repeatDelay: i * 0.05 }}
                  />
                ))}
              </motion.div>
            </div>
          )}
          {audioBlocked && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50 z-10">
              <Button
                onClick={handleEnableAudio}
                className="bg-primary hover:bg-primary/90 text-white px-6 py-3"
                data-testid="button-enable-audio"
              >
                <Volume2 className="w-5 h-5 mr-2" />
                Click to Enable Audio
              </Button>
            </div>
          )}
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-4">
            <p className="text-white text-sm font-medium">{personaName || "AI Persona"}</p>
          </div>
          <div className="absolute top-3 right-3">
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

  // Main video avatar UI
  return (
    <div className="relative w-full aspect-video bg-black rounded-lg overflow-hidden">
      <video 
        ref={videoRef}
        autoPlay
        playsInline
        muted={false}
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          connectionState === 'ready' || connectionState === 'speaking' ? "opacity-100" : "opacity-0"
        }`}
        data-testid="video-streaming-avatar"
      />

      {/* Idle state - show start button */}
      {connectionState === 'idle' && (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-background/80 to-background">
          <div className="relative w-full h-full">
            <img 
              src={avatarImage} 
              alt={personaName || "AI Persona"} 
              className="w-full h-full object-cover opacity-50"
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <Button
                onClick={() => initializeSdkConnection()}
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

      {/* Connecting state */}
      {connectionState === 'connecting' && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80">
          <div className="text-center space-y-3">
            <Loader2 className="w-10 h-10 animate-spin mx-auto text-primary" />
            <p className="text-sm text-muted-foreground">Connecting to video avatar...</p>
          </div>
        </div>
      )}

      {/* Error state with fallback */}
      {connectionState === 'error' && (
        <div className="absolute inset-0">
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
              >
                {[0.4, 0.5, 0.35, 0.45, 0.38].map((duration, i) => (
                  <motion.div
                    key={i}
                    className="w-1.5 h-3 bg-primary rounded-full"
                    animate={{ scaleY: [1, 1.5 + i * 0.2, 1] }}
                    transition={{ duration, repeat: Infinity, repeatDelay: i * 0.05 }}
                  />
                ))}
              </motion.div>
            </div>
          )}
          {audioBlocked && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50 z-10">
              <Button
                onClick={handleEnableAudio}
                className="bg-primary hover:bg-primary/90 text-white px-6 py-3"
                data-testid="button-enable-audio"
              >
                <Volume2 className="w-5 h-5 mr-2" />
                Click to Enable Audio
              </Button>
            </div>
          )}
          <div className="absolute top-3 left-3">
            <Badge variant="secondary" className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
              Voice Only Mode
            </Badge>
          </div>
          <div className="absolute top-3 right-3 flex gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setConnectionState('idle');
                setSdkError(null);
                hasAutoStartedRef.current = false;
              }}
              className="bg-black/40 hover:bg-black/60 text-white"
              data-testid="button-retry-connection"
              title="Retry video connection"
            >
              <Video className="h-4 w-4" />
            </Button>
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
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-4">
            <p className="text-white text-sm font-medium">{personaName || "AI Persona"}</p>
            {sdkError && <p className="text-yellow-400 text-xs">{sdkError}</p>}
          </div>
        </div>
      )}

      {/* Ready/Speaking state overlays */}
      {(connectionState === 'ready' || connectionState === 'speaking') && (
        <>
          <div className="absolute top-3 left-3 flex items-center gap-2">
            <Badge variant="secondary" className="bg-green-500/20 text-green-400 border-green-500/30">
              <div className="w-2 h-2 rounded-full bg-green-400 mr-1.5 animate-pulse" />
              Live
            </Badge>
            {connectionState === 'speaking' && (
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
              onClick={disconnectSdk}
              className="bg-background/50 backdrop-blur-sm"
              data-testid="button-stop-streaming-avatar"
            >
              <VideoOff className="w-4 h-4 mr-1" />
              End
            </Button>
          </div>
        </>
      )}

      {/* Success animation */}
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

      {/* Discovery progress */}
      {discoveryProgress && (connectionState === 'ready' || connectionState === 'speaking') && (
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
