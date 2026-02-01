import { useState, useRef, useCallback, useEffect } from "react";

interface AvatarSyncMessage {
  type: string;
  sessionId?: string;
  didSessionId?: string;
  audio?: string;
  chunk?: string;
  index?: number;
  format?: string;
  text?: string;
  error?: string;
  message?: string;
  totalChunks?: number;
  voiceId?: string;
}

interface UseAvatarSyncOptions {
  organizationId?: number;
  userId?: number;
  voiceStyle?: string;
  autoConnect?: boolean;
  onAudioReceived?: (audioBase64: string, format: string) => void;
  onAudioChunk?: (chunk: string, index: number) => void;
  onSpeakingStarted?: (text: string) => void;
  onSpeakingEnded?: () => void;
  onStreamEnded?: (totalChunks: number) => void;
  onError?: (error: string) => void;
}

export function useAvatarSync(options: UseAvatarSyncOptions = {}) {
  const {
    organizationId = 1,
    userId,
    voiceStyle = "female_professional",
    autoConnect = false,
    onAudioReceived,
    onAudioChunk,
    onSpeakingStarted,
    onSpeakingEnded,
    onStreamEnded,
    onError
  } = options;

  const [isConnected, setIsConnected] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [didSessionId, setDidSessionId] = useState<string | null>(null);
  
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttempts = useRef(0);
  const maxReconnectAttempts = 3;
  const audioChunksRef = useRef<string[]>([]);
  const manualDisconnectRef = useRef(false);
  const isConnectingRef = useRef(false);

  const connect = useCallback(() => {
    // Prevent multiple simultaneous connection attempts
    if (wsRef.current?.readyState === WebSocket.OPEN || 
        wsRef.current?.readyState === WebSocket.CONNECTING ||
        isConnectingRef.current) {
      return;
    }

    isConnectingRef.current = true;
    manualDisconnectRef.current = false;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws/avatar-sync`;
    
    try {
      wsRef.current = new WebSocket(wsUrl);
      
      wsRef.current.onopen = () => {
        console.log("[AvatarSync] WebSocket connected");
        isConnectingRef.current = false;
        setIsConnected(true);
        reconnectAttempts.current = 0;
        
        // Verify socket is truly ready before sending
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({
            type: "init",
            organizationId,
            userId,
            voiceStyle
          }));
        }
      };

      wsRef.current.onmessage = (event) => {
        try {
          const message: AvatarSyncMessage = JSON.parse(event.data);
          handleMessage(message);
        } catch (error) {
          console.error("[AvatarSync] Error parsing message:", error);
        }
      };

      wsRef.current.onclose = () => {
        console.log("[AvatarSync] WebSocket closed");
        isConnectingRef.current = false;
        setIsConnected(false);
        setSessionId(null);
        
        // Only reconnect if it was a clean disconnect and we haven't hit max attempts
        // Don't auto-reconnect on errors to prevent spam
        if (!manualDisconnectRef.current && reconnectAttempts.current < maxReconnectAttempts && reconnectAttempts.current > 0) {
          const delay = Math.min(5000, 2000 * reconnectAttempts.current);
          reconnectAttempts.current++;
          setTimeout(() => connect(), delay);
        }
      };

      wsRef.current.onerror = (error) => {
        console.error("[AvatarSync] WebSocket error:", error);
        isConnectingRef.current = false;
        // Don't trigger reconnection on errors - just notify
        manualDisconnectRef.current = true; // Prevent auto-reconnect on error
        onError?.("WebSocket connection error");
      };
    } catch (error) {
      console.error("[AvatarSync] Failed to create WebSocket:", error);
      isConnectingRef.current = false;
      onError?.("Failed to create WebSocket connection");
    }
  }, [organizationId, userId, voiceStyle, onError]);

  const handleMessage = useCallback((message: AvatarSyncMessage) => {
    switch (message.type) {
      case "connected":
        setSessionId(message.sessionId || null);
        break;
        
      case "initialized":
        setSessionId(message.sessionId || null);
        if (message.didSessionId) {
          setDidSessionId(message.didSessionId);
        }
        break;
        
      case "speaking_started":
        setIsSpeaking(true);
        onSpeakingStarted?.(message.text || "");
        break;
        
      case "speaking_ended":
        setIsSpeaking(false);
        onSpeakingEnded?.();
        break;
        
      case "audio_data":
        if (message.audio) {
          onAudioReceived?.(message.audio, message.format || "mp3");
        }
        break;
        
      case "stream_started":
        audioChunksRef.current = [];
        setIsSpeaking(true);
        break;
        
      case "audio_chunk":
        if (message.chunk !== undefined && message.index !== undefined) {
          audioChunksRef.current[message.index] = message.chunk;
          onAudioChunk?.(message.chunk, message.index);
        }
        break;
        
      case "stream_ended":
        setIsSpeaking(false);
        onStreamEnded?.(message.totalChunks || 0);
        break;
        
      case "did_speaking":
        break;
        
      case "did_session_set":
        setDidSessionId(message.didSessionId || null);
        break;
        
      case "error":
        onError?.(message.error || "Unknown error");
        break;
        
      case "pong":
        break;
        
      default:
        console.log("[AvatarSync] Unknown message type:", message.type);
    }
  }, [onAudioReceived, onAudioChunk, onSpeakingStarted, onSpeakingEnded, onStreamEnded, onError]);

  const disconnect = useCallback(() => {
    manualDisconnectRef.current = true;
    reconnectAttempts.current = 0;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsConnected(false);
    setSessionId(null);
    setDidSessionId(null);
  }, []);

  const speak = useCallback((text: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      onError?.("WebSocket not connected");
      return false;
    }

    wsRef.current.send(JSON.stringify({
      type: "speak",
      text
    }));
    return true;
  }, [onError]);

  const streamSpeak = useCallback((text: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      onError?.("WebSocket not connected");
      return false;
    }

    wsRef.current.send(JSON.stringify({
      type: "stream_speak",
      text
    }));
    return true;
  }, [onError]);

  const setDIDSession = useCallback((newDidSessionId: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return false;
    }

    wsRef.current.send(JSON.stringify({
      type: "set_did_session",
      didSessionId: newDidSessionId
    }));
    setDidSessionId(newDidSessionId);
    return true;
  }, []);

  const ping = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "ping" }));
    }
  }, []);

  const getCollectedAudio = useCallback((): string => {
    return audioChunksRef.current.join("");
  }, []);

  useEffect(() => {
    if (autoConnect) {
      connect();
    }
    
    return () => {
      disconnect();
    };
  }, [autoConnect, connect, disconnect]);

  useEffect(() => {
    if (!isConnected) return;
    
    const pingInterval = setInterval(ping, 25000);
    return () => clearInterval(pingInterval);
  }, [isConnected, ping]);

  return {
    isConnected,
    isSpeaking,
    sessionId,
    didSessionId,
    connect,
    disconnect,
    speak,
    streamSpeak,
    setDIDSession,
    getCollectedAudio,
    ping
  };
}
