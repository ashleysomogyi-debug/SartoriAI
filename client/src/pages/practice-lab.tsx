import { useState, useEffect, useRef, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import Layout from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Video, VideoOff, Wifi, WifiOff, Send, Mic, MicOff } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

type ConnectionState = 'idle' | 'connecting' | 'ready' | 'speaking' | 'error';

interface DIDTokenResponse {
  clientKey: string;
}

interface DIDAgentsResponse {
  agents: Array<{ id: string; preview_name: string }>;
}

export default function PracticeLabPage() {
  const [connectionState, setConnectionState] = useState<ConnectionState>('idle');
  const [message, setMessage] = useState("");
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'avatar'; text: string }>>([]);
  const [sdkError, setSdkError] = useState<string | null>(null);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const agentManagerRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const connectionStateRef = useRef<ConnectionState>('idle');

  useEffect(() => {
    connectionStateRef.current = connectionState;
  }, [connectionState]);
  
  const { data: tokenData, isLoading: isTokenLoading, error: tokenError } = useQuery<DIDTokenResponse>({
    queryKey: ["/api/get-did-token"],
    enabled: true,
    staleTime: 4 * 60 * 1000,
  });

  const { data: agentsData, isLoading: isAgentsLoading } = useQuery<DIDAgentsResponse>({
    queryKey: ["/api/did-agents"],
    enabled: !!tokenData?.clientKey,
    staleTime: 5 * 60 * 1000,
  });

  const selectedAgentId = agentsData?.agents?.[0]?.id;

  const cleanup = useCallback(async () => {
    if (agentManagerRef.current) {
      try {
        await agentManagerRef.current.disconnect();
      } catch (e) {
        console.error("[PracticeLab] Cleanup disconnect error:", e);
      }
      agentManagerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const initializeSDK = useCallback(async () => {
    if (!tokenData?.clientKey || !selectedAgentId) {
      console.log("[PracticeLab] Missing clientKey or agentId");
      return;
    }

    await cleanup();
    
    setConnectionState('connecting');
    setSdkError(null);

    try {
      console.log("[PracticeLab] Loading D-ID Client SDK...");
      const didSdk = await import("@d-id/client-sdk");
      
      console.log("[PracticeLab] Creating agent manager with agentId:", selectedAgentId);
      
      const agentManager = await didSdk.createAgentManager(selectedAgentId, {
        auth: { type: "key", clientKey: tokenData.clientKey },
        callbacks: {
          onConnectionStateChange: (state: string) => {
            console.log("[PracticeLab] Connection state:", state);
            if (state === 'connected') {
              setConnectionState('ready');
            } else if (state === 'disconnected' || state === 'failed') {
              setConnectionState('error');
            }
          },
          onVideoStateChange: (state: string) => {
            console.log("[PracticeLab] Video state:", state);
            if (state === 'playing') {
              setConnectionState('speaking');
            } else if (state === 'idle' && connectionStateRef.current === 'speaking') {
              setConnectionState('ready');
            }
          },
          onSrcObjectReady: (stream: MediaStream) => {
            console.log("[PracticeLab] Stream ready, attaching to video element");
            streamRef.current = stream;
            if (videoRef.current) {
              videoRef.current.srcObject = stream;
              videoRef.current.play().catch(console.error);
            }
          },
          onError: (error: any) => {
            console.error("[PracticeLab] SDK Error:", error);
            setSdkError(error?.message || "Connection failed");
            setConnectionState('error');
          },
        },
      });

      agentManagerRef.current = agentManager;
      
      console.log("[PracticeLab] Calling connect()...");
      await agentManager.connect();
      console.log("[PracticeLab] Connected successfully!");
      
    } catch (error: any) {
      console.error("[PracticeLab] SDK initialization error:", error);
      setSdkError(error?.message || "Failed to initialize SDK");
      setConnectionState('error');
    }
  }, [tokenData, selectedAgentId, cleanup]);

  const playAvatarResponse = useCallback(async (text: string) => {
    if (!agentManagerRef.current || connectionState !== 'ready') {
      console.log("[PracticeLab] Cannot speak - not ready");
      return;
    }

    try {
      console.log("[PracticeLab] Speaking:", text.substring(0, 50) + "...");
      setConnectionState('speaking');
      
      await agentManagerRef.current.speak({
        type: 'text',
        input: text,
      });
      
      setChatHistory(prev => [...prev, { role: 'avatar', text }]);
    } catch (error: any) {
      console.error("[PracticeLab] Speak error:", error);
      setSdkError(error?.message || "Failed to speak");
      setConnectionState('ready');
    }
  }, [connectionState]);

  const handleSendMessage = useCallback(async () => {
    if (!message.trim()) return;
    
    const userMessage = message.trim();
    setMessage("");
    setChatHistory(prev => [...prev, { role: 'user', text: userMessage }]);
    
    try {
      const response = await apiRequest("POST", "/api/chat/demo", { 
        message: userMessage 
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.response) {
          await playAvatarResponse(data.response);
        }
      }
    } catch (error) {
      console.error("[PracticeLab] Chat error:", error);
      await playAvatarResponse("I apologize, I'm having trouble processing your request right now.");
    }
  }, [message, playAvatarResponse]);

  const disconnect = useCallback(async () => {
    await cleanup();
    setConnectionState('idle');
  }, [cleanup]);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  const getStateColor = () => {
    switch (connectionState) {
      case 'connecting': return 'bg-yellow-500';
      case 'ready': return 'bg-green-500';
      case 'speaking': return 'bg-blue-500';
      case 'error': return 'bg-red-500';
      default: return 'bg-gray-500';
    }
  };

  const getStateText = () => {
    switch (connectionState) {
      case 'connecting': return 'Connecting...';
      case 'ready': return 'Ready';
      case 'speaking': return 'Speaking';
      case 'error': return 'Error';
      default: return 'Disconnected';
    }
  };

  return (
    <Layout>
      <div className="container mx-auto p-6 max-w-6xl">
        <div className="mb-6">
          <h1 className="text-3xl font-bold" data-testid="text-page-title">Practice Lab</h1>
          <p className="text-muted-foreground mt-2">
            Interactive AI avatar powered by D-ID Client SDK with WebRTC streaming
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
              <CardTitle className="flex items-center gap-2">
                <Video className="w-5 h-5" />
                Avatar Stream
              </CardTitle>
              <Badge 
                variant="outline" 
                className={`${getStateColor()} text-white border-0`}
                data-testid="badge-connection-state"
              >
                {getStateText()}
              </Badge>
            </CardHeader>
            <CardContent>
              <div className="relative aspect-video bg-muted rounded-lg overflow-hidden">
                <video
                  ref={videoRef}
                  id="avatar-video"
                  autoPlay
                  playsInline
                  muted={false}
                  className="w-full h-full object-cover"
                  data-testid="video-avatar"
                />

                <AnimatePresence>
                  {connectionState === 'idle' && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 flex items-center justify-center bg-background/80"
                    >
                      <div className="text-center space-y-4">
                        <VideoOff className="w-12 h-12 mx-auto text-muted-foreground" />
                        <p className="text-sm text-muted-foreground">Avatar not connected</p>
                        <Button 
                          onClick={initializeSDK}
                          disabled={isTokenLoading || isAgentsLoading || !tokenData || !selectedAgentId}
                          data-testid="button-connect"
                        >
                          {isTokenLoading || isAgentsLoading ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              Loading...
                            </>
                          ) : (
                            <>
                              <Wifi className="w-4 h-4 mr-2" />
                              Connect Avatar
                            </>
                          )}
                        </Button>
                      </div>
                    </motion.div>
                  )}

                  {connectionState === 'connecting' && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 flex items-center justify-center bg-background/80"
                    >
                      <div className="text-center space-y-4">
                        <Loader2 className="w-12 h-12 mx-auto animate-spin text-primary" />
                        <p className="text-sm text-muted-foreground">Establishing WebRTC connection...</p>
                      </div>
                    </motion.div>
                  )}

                  {connectionState === 'error' && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 flex items-center justify-center bg-background/80"
                    >
                      <div className="text-center space-y-4">
                        <WifiOff className="w-12 h-12 mx-auto text-destructive" />
                        <p className="text-sm text-destructive">{sdkError || "Connection failed"}</p>
                        <Button 
                          onClick={initializeSDK}
                          variant="outline"
                          data-testid="button-retry"
                        >
                          Retry Connection
                        </Button>
                      </div>
                    </motion.div>
                  )}

                  {connectionState === 'speaking' && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute bottom-4 left-1/2 -translate-x-1/2"
                    >
                      <Badge className="bg-blue-500 text-white flex items-center gap-2">
                        <motion.div
                          animate={{ scale: [1, 1.2, 1] }}
                          transition={{ repeat: Infinity, duration: 0.8 }}
                        >
                          <Mic className="w-3 h-3" />
                        </motion.div>
                        Speaking...
                      </Badge>
                    </motion.div>
                  )}
                </AnimatePresence>

                {connectionState === 'ready' && (
                  <div className="absolute top-4 right-4">
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={disconnect}
                      data-testid="button-disconnect"
                    >
                      <VideoOff className="w-4 h-4" />
                    </Button>
                  </div>
                )}
              </div>

              {tokenError && (
                <p className="mt-2 text-sm text-destructive">
                  Failed to obtain D-ID credentials. Please check your API key.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Chat with Avatar</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div 
                className="h-[300px] overflow-y-auto border rounded-lg p-4 space-y-3 bg-muted/30"
                data-testid="container-chat-history"
              >
                {chatHistory.length === 0 ? (
                  <p className="text-center text-muted-foreground text-sm">
                    Start a conversation by sending a message
                  </p>
                ) : (
                  chatHistory.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-lg px-3 py-2 ${
                          msg.role === 'user'
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-card border'
                        }`}
                        data-testid={`text-chat-message-${idx}`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="flex gap-2">
                <Textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Type your message..."
                  className="resize-none"
                  rows={2}
                  disabled={connectionState !== 'ready'}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  data-testid="input-message"
                />
                <Button
                  onClick={handleSendMessage}
                  disabled={connectionState !== 'ready' || !message.trim()}
                  data-testid="button-send"
                >
                  <Send className="w-4 h-4" />
                </Button>
              </div>

              {connectionState !== 'ready' && connectionState !== 'speaking' && (
                <p className="text-sm text-muted-foreground text-center">
                  Connect the avatar to start chatting
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>SDK Integration Details</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground">Token Status</p>
                <p className="font-medium">
                  {isTokenLoading ? "Loading..." : tokenData ? "Ready" : "Not available"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Agent ID</p>
                <p className="font-mono text-xs truncate">
                  {selectedAgentId || "—"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Connection</p>
                <p className="font-medium capitalize">{connectionState}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Messages</p>
                <p className="font-medium">{chatHistory.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
