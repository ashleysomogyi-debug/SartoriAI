import { WebSocket, WebSocketServer } from "ws";
import { Server } from "http";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { didStreamingManager } from "./did-streaming-manager";
import { logTokenUsage } from "../utils/token-logger";

interface AvatarSyncSession {
  ws: WebSocket;
  sessionId: string;
  didSessionId: string | null;
  organizationId: number;
  userId?: number;
  voiceId: string;
  isStreaming: boolean;
  createdAt: Date;
}

const GEORGE_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb";
const RACHEL_VOICE_ID = "21m00Tcm4TlvDq8ikWAM";

const VOICE_MAP: Record<string, string> = {
  "male_professional": GEORGE_VOICE_ID,
  "female_professional": RACHEL_VOICE_ID,
  "male_british": "IKne3meq5aSn9XLyUdCD",
  "female_british": "EXAVITQu4vr4xnSDxMaL",
  "george": GEORGE_VOICE_ID,
  "rachel": RACHEL_VOICE_ID,
};

class AvatarWebSocketSync {
  private wss: WebSocketServer | null = null;
  private activeSessions: Map<string, AvatarSyncSession> = new Map();
  private elevenLabsClient: ElevenLabsClient | null = null;

  constructor() {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (apiKey) {
      this.elevenLabsClient = new ElevenLabsClient({ apiKey });
      console.log("[AvatarSync] ElevenLabs client initialized");
    } else {
      console.log("[AvatarSync] ElevenLabs API key not configured");
    }
  }

  initialize(server: Server) {
    this.wss = new WebSocketServer({ 
      server,
      path: "/ws/avatar-sync"
    });

    this.wss.on("connection", (ws, req) => {
      console.log("[AvatarSync] New WebSocket connection");
      this.handleConnection(ws, req);
    });

    console.log("[AvatarSync] WebSocket server initialized on /ws/avatar-sync");
  }

  private handleConnection(ws: WebSocket, req: any) {
    const sessionId = `sync_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const session: AvatarSyncSession = {
      ws,
      sessionId,
      didSessionId: null,
      organizationId: 1,
      userId: undefined,
      voiceId: RACHEL_VOICE_ID,
      isStreaming: false,
      createdAt: new Date()
    };

    this.activeSessions.set(sessionId, session);

    ws.on("message", async (data) => {
      try {
        const message = JSON.parse(data.toString());
        await this.handleMessage(session, message);
      } catch (error) {
        console.error("[AvatarSync] Error handling message:", error);
        this.sendError(ws, "Failed to process message");
      }
    });

    ws.on("close", () => {
      console.log(`[AvatarSync] Connection closed: ${sessionId}`);
      this.cleanupSession(sessionId);
    });

    ws.on("error", (error) => {
      console.error(`[AvatarSync] WebSocket error for ${sessionId}:`, error);
      this.cleanupSession(sessionId);
    });

    this.send(ws, {
      type: "connected",
      sessionId,
      message: "Avatar sync connection established"
    });
  }

  private async handleMessage(session: AvatarSyncSession, message: any) {
    switch (message.type) {
      case "init":
        await this.handleInit(session, message);
        break;
      case "speak":
        await this.handleSpeak(session, message);
        break;
      case "stream_speak":
        await this.handleStreamSpeak(session, message);
        break;
      case "set_did_session":
        session.didSessionId = message.didSessionId;
        this.send(session.ws, { type: "did_session_set", didSessionId: message.didSessionId });
        break;
      case "ping":
        this.send(session.ws, { type: "pong" });
        break;
      default:
        console.log(`[AvatarSync] Unknown message type: ${message.type}`);
    }
  }

  private async handleInit(session: AvatarSyncSession, message: any) {
    session.organizationId = message.organizationId || 1;
    session.userId = message.userId;
    session.voiceId = VOICE_MAP[message.voiceStyle] || RACHEL_VOICE_ID;
    
    if (message.didSessionId) {
      session.didSessionId = message.didSessionId;
    }

    this.send(session.ws, {
      type: "initialized",
      sessionId: session.sessionId,
      voiceId: session.voiceId,
      didSessionId: session.didSessionId
    });

    console.log(`[AvatarSync] Session initialized: org=${session.organizationId}, voice=${session.voiceId}`);
  }

  private async handleSpeak(session: AvatarSyncSession, message: any) {
    const { text } = message;
    if (!text || !this.elevenLabsClient) {
      this.sendError(session.ws, "Text required or ElevenLabs not configured");
      return;
    }

    session.isStreaming = true;
    this.send(session.ws, { type: "speaking_started", text });

    try {
      if (session.didSessionId) {
        const success = await didStreamingManager.speakWithText(
          session.didSessionId,
          text,
          session.voiceId
        );

        if (success) {
          this.send(session.ws, { type: "did_speaking", text });
        } else {
          this.sendError(session.ws, "Failed to send speech to D-ID");
        }
      } else {
        const audioResponse = await this.elevenLabsClient.textToSpeech.convert(session.voiceId, {
          text,
          modelId: "eleven_turbo_v2_5",
          outputFormat: "mp3_44100_128"
        });

        const chunks: Buffer[] = [];
        const reader = audioResponse.getReader();
        let done = false;
        while (!done) {
          const result = await reader.read();
          done = result.done;
          if (result.value) {
            chunks.push(Buffer.from(result.value));
          }
        }
        const audioBuffer = Buffer.concat(chunks);
        const audioBase64 = audioBuffer.toString("base64");

        this.send(session.ws, {
          type: "audio_data",
          audio: audioBase64,
          format: "mp3"
        });

        logTokenUsage({
          organizationId: session.organizationId,
          userId: session.userId,
          model: "eleven_turbo_v2_5",
          promptTokens: Math.ceil(text.length / 4),
          completionTokens: 0,
          feature: "tts"
        });
      }
    } catch (error) {
      console.error("[AvatarSync] Error generating speech:", error);
      this.sendError(session.ws, "Failed to generate speech");
    } finally {
      session.isStreaming = false;
      this.send(session.ws, { type: "speaking_ended" });
    }
  }

  private async handleStreamSpeak(session: AvatarSyncSession, message: any) {
    const { text } = message;
    if (!text || !this.elevenLabsClient) {
      this.sendError(session.ws, "Text required or ElevenLabs not configured");
      return;
    }

    session.isStreaming = true;
    this.send(session.ws, { type: "stream_started", text });

    try {
      const audioResponse = await this.elevenLabsClient.textToSpeech.convert(session.voiceId, {
        text,
        modelId: "eleven_turbo_v2_5",
        outputFormat: "mp3_44100_128"
      });

      const reader = audioResponse.getReader();
      let chunkIndex = 0;
      let done = false;
      
      while (!done) {
        const result = await reader.read();
        done = result.done;
        
        if (result.value && session.ws.readyState === WebSocket.OPEN) {
          const chunkBase64 = Buffer.from(result.value).toString("base64");
          this.send(session.ws, {
            type: "audio_chunk",
            chunk: chunkBase64,
            index: chunkIndex++,
            format: "mp3"
          });
        }
      }

      this.send(session.ws, { type: "stream_ended", totalChunks: chunkIndex });

      logTokenUsage({
        organizationId: session.organizationId,
        userId: session.userId,
        model: "eleven_turbo_v2_5",
        promptTokens: Math.ceil(text.length / 4),
        completionTokens: 0,
        feature: "tts"
      });

    } catch (error) {
      console.error("[AvatarSync] Error streaming speech:", error);
      this.sendError(session.ws, "Failed to stream speech");
    } finally {
      session.isStreaming = false;
    }
  }

  async speakToSession(sessionId: string, text: string): Promise<boolean> {
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      console.error(`[AvatarSync] Session not found: ${sessionId}`);
      return false;
    }

    await this.handleSpeak(session, { text });
    return true;
  }

  broadcastToOrg(organizationId: number, message: any) {
    const sessions = Array.from(this.activeSessions.values());
    for (const session of sessions) {
      if (session.organizationId === organizationId && session.ws.readyState === WebSocket.OPEN) {
        this.send(session.ws, message);
      }
    }
  }

  private send(ws: WebSocket, data: any) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  }

  private sendError(ws: WebSocket, error: string) {
    this.send(ws, { type: "error", error });
  }

  private cleanupSession(sessionId: string) {
    const session = this.activeSessions.get(sessionId);
    if (session) {
      session.isStreaming = false;
      this.activeSessions.delete(sessionId);
    }
  }

  getActiveSessionCount(): number {
    return this.activeSessions.size;
  }

  getSessionsForOrg(organizationId: number): string[] {
    return Array.from(this.activeSessions.values())
      .filter(s => s.organizationId === organizationId)
      .map(s => s.sessionId);
  }
}

export const avatarWebSocketSync = new AvatarWebSocketSync();
