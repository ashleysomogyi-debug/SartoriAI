import { logTokenUsage } from "../utils/token-logger";

interface DIDSession {
  sessionId: string;
  streamId: string;
  didSessionId: string;
  organizationId: number;
  userId?: number;
  personaRole: string;
  iceServers: any[];
  sdpOffer: string;
  createdAt: Date;
  lastActivity: Date;
  isActive: boolean;
}

interface ElevenLabsVoice {
  voiceId: string;
  name: string;
  gender: "male" | "female";
}

const DEFAULT_VOICES: Record<string, ElevenLabsVoice> = {
  "male_professional": {
    voiceId: "pNInz6obpgDQGcFmaJgB",
    name: "Adam",
    gender: "male"
  },
  "female_professional": {
    voiceId: "21m00Tcm4TlvDq8ikWAM",
    name: "Rachel",
    gender: "female"
  },
  "male_british": {
    voiceId: "IKne3meq5aSn9XLyUdCD",
    name: "Charlie",
    gender: "male"
  },
  "female_british": {
    voiceId: "EXAVITQu4vr4xnSDxMaL",
    name: "Bella",
    gender: "female"
  }
};

const REGION_VOICE_MAP: Record<string, { male: string; female: string }> = {
  "UK": { male: "male_british", female: "female_british" },
  "US": { male: "male_professional", female: "female_professional" },
  "APAC": { male: "male_professional", female: "female_professional" },
  "EU": { male: "male_professional", female: "female_professional" },
  "default": { male: "male_professional", female: "female_professional" }
};

const SESSION_TIMEOUT_MS = 10 * 60 * 1000;

class DIDStreamingManager {
  private activeSessions: Map<string, DIDSession> = new Map();
  private didApiKey: string | null = null;
  private didAuthHeader: string | null = null;
  private elevenLabsApiKey: string | null = null;
  private timeoutChecker: NodeJS.Timeout | null = null;

  constructor() {
    const rawApiKey = process.env.DID_API_KEY || null;
    this.didApiKey = rawApiKey;
    
    // D-ID expects Basic auth - the API key is used directly in the Authorization header
    // Format: "Basic {api_key}" where api_key is the value from D-ID dashboard
    if (rawApiKey) {
      this.didAuthHeader = rawApiKey;
      console.log(`[DIDManager] D-ID API key configured (length: ${rawApiKey.length}, starts with: ${rawApiKey.substring(0, 8)}...)`);
    } else {
      console.log("[DIDManager] D-ID API key not configured");
    }
    
    this.elevenLabsApiKey = process.env.ELEVENLABS_API_KEY || null;
    if (this.elevenLabsApiKey) {
      console.log("[DIDManager] ElevenLabs API key configured");
    }
    this.startTimeoutChecker();
  }

  private startTimeoutChecker() {
    if (this.timeoutChecker) {
      clearInterval(this.timeoutChecker);
    }
    this.timeoutChecker = setInterval(() => {
      this.cleanupInactiveSessions();
    }, 60000);
  }

  private async cleanupInactiveSessions() {
    const now = Date.now();
    const entries = Array.from(this.activeSessions.entries());
    for (const [key, session] of entries) {
      if (now - session.lastActivity.getTime() > SESSION_TIMEOUT_MS) {
        console.log(`[DIDManager] Session ${session.sessionId} timed out due to inactivity`);
        await this.closeSession(session.sessionId);
      }
    }
  }

  isConfigured(): boolean {
    return !!this.didApiKey && !!this.elevenLabsApiKey;
  }

  isDIDConfigured(): boolean {
    return !!this.didApiKey;
  }

  isElevenLabsConfigured(): boolean {
    return !!this.elevenLabsApiKey;
  }

  getVoiceId(region?: string, gender: "male" | "female" = "male"): string {
    const effectiveRegion = (region && REGION_VOICE_MAP[region]) ? region : "default";
    const voiceKey = REGION_VOICE_MAP[effectiveRegion][gender];
    return DEFAULT_VOICES[voiceKey].voiceId;
  }

  getVoiceIdByStyle(voiceStyle?: string, region?: string, gender: "male" | "female" = "female"): string {
    if (voiceStyle && DEFAULT_VOICES[voiceStyle]) {
      return DEFAULT_VOICES[voiceStyle].voiceId;
    }
    return this.getVoiceId(region, gender);
  }

  async generateSpeechFromElevenLabs(
    text: string,
    voiceId: string,
    organizationId: number,
    userId?: number
  ): Promise<Buffer | null> {
    if (!this.elevenLabsApiKey) {
      console.error("[DIDManager] ElevenLabs API key not configured");
      return null;
    }

    try {
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream`, {
        method: "POST",
        headers: {
          "Accept": "audio/mpeg",
          "Content-Type": "application/json",
          "xi-api-key": this.elevenLabsApiKey
        },
        body: JSON.stringify({
          text: text,
          model_id: "eleven_turbo_v2_5",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.0,
            use_speaker_boost: true
          }
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[DIDManager] ElevenLabs TTS error:", errorText);
        return null;
      }

      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = Buffer.from(arrayBuffer);

      const estimatedTokens = Math.ceil(text.length / 4);
      logTokenUsage({
        organizationId,
        userId,
        model: "eleven_turbo_v2_5",
        promptTokens: estimatedTokens,
        completionTokens: 0,
        feature: "tts"
      });

      console.log(`[DIDManager] Generated ${audioBuffer.length} bytes of audio for ${text.length} chars`);
      return audioBuffer;
    } catch (error) {
      console.error("[DIDManager] Error generating speech:", error);
      return null;
    }
  }

  // D-ID Talks API - generates video file (no WebRTC required)
  async createTalkVideo(params: {
    text: string;
    sourceUrl: string;
    voiceId?: string;
    organizationId: number;
    userId?: number;
  }): Promise<{ talkId: string; resultUrl?: string } | null> {
    if (!this.didApiKey) {
      console.error("[DIDManager] D-ID API key not configured");
      return null;
    }

    console.log(`[DIDManager] Creating talk video for text: "${params.text.substring(0, 50)}..."`);

    try {
      // Use D-ID's Talks API with text-to-speech
      const response = await fetch("https://api.d-id.com/talks", {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json",
          "Authorization": `Basic ${this.didAuthHeader}`
        },
        body: JSON.stringify({
          source_url: params.sourceUrl,
          script: {
            type: "text",
            input: params.text,
            provider: {
              type: "elevenlabs",
              voice_id: params.voiceId || "21m00Tcm4TlvDq8ikWAM" // Rachel by default
            }
          },
          config: {
            fluent: true,
            stitch: true
          }
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[DIDManager] Failed to create D-ID talk - Status:", response.status);
        console.error("[DIDManager] Error response:", errorText);
        return null;
      }

      const data = await response.json();
      console.log("[DIDManager] D-ID talk created - id:", data.id, "status:", data.status);

      // Log token usage
      const estimatedTokens = Math.ceil(params.text.length / 4);
      logTokenUsage({
        organizationId: params.organizationId,
        userId: params.userId,
        model: "d-id-talks",
        promptTokens: estimatedTokens,
        completionTokens: 0,
        feature: "roleplay"
      });

      return {
        talkId: data.id,
        resultUrl: data.result_url
      };
    } catch (error) {
      console.error("[DIDManager] Error creating talk:", error);
      return null;
    }
  }

  // Poll for talk video completion
  async getTalkStatus(talkId: string): Promise<{ status: string; resultUrl?: string } | null> {
    if (!this.didApiKey) {
      return null;
    }

    try {
      const response = await fetch(`https://api.d-id.com/talks/${talkId}`, {
        method: "GET",
        headers: {
          "Accept": "application/json",
          "Authorization": `Basic ${this.didAuthHeader}`
        }
      });

      if (!response.ok) {
        console.error("[DIDManager] Failed to get talk status:", response.status);
        return null;
      }

      const data = await response.json();
      return {
        status: data.status,
        resultUrl: data.result_url
      };
    } catch (error) {
      console.error("[DIDManager] Error getting talk status:", error);
      return null;
    }
  }

  async createStreamingSession(params: {
    organizationId: number;
    userId?: number;
    personaRole: string;
    sourceUrl: string;
    region?: string;
  }): Promise<{
    sessionId: string;
    streamId: string;
    didSessionId: string;
    iceServers: any[];
    sdpOffer: string;
  } | null> {
    if (!this.didApiKey) {
      console.error("[DIDManager] D-ID API key not configured");
      return null;
    }

    console.log(`[DIDManager] Creating streaming session for persona: ${params.personaRole}`);

    try {
      const response = await fetch("https://api.d-id.com/talks/streams", {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json",
          "Authorization": `Basic ${this.didAuthHeader}`
        },
        body: JSON.stringify({
          source_url: params.sourceUrl,
          driver_url: "bank://lively",
          config: {
            stitch: true,
            fluent: true
          }
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[DIDManager] Failed to create D-ID stream - Status:", response.status);
        console.error("[DIDManager] Error response:", errorText);
        console.error("[DIDManager] Source URL used:", params.sourceUrl);
        return null;
      }

      const data = await response.json();
      console.log("[DIDManager] D-ID API full response:", JSON.stringify(data, null, 2));
      console.log("[DIDManager] D-ID stream created - id:", data.id, "session_id:", data.session_id);

      const session: DIDSession = {
        sessionId: data.id,
        streamId: data.id,
        didSessionId: data.session_id || data.id,
        organizationId: params.organizationId,
        userId: params.userId,
        personaRole: params.personaRole,
        iceServers: data.ice_servers || [],
        sdpOffer: data.offer?.sdp || "",
        createdAt: new Date(),
        lastActivity: new Date(),
        isActive: true
      };

      this.activeSessions.set(session.sessionId, session);

      return {
        sessionId: session.sessionId,
        streamId: session.streamId,
        didSessionId: session.didSessionId,
        iceServers: session.iceServers,
        sdpOffer: session.sdpOffer
      };
    } catch (error) {
      console.error("[DIDManager] Error creating stream:", error);
      return null;
    }
  }

  async startStream(sessionId: string, sdpAnswer: string): Promise<boolean> {
    if (!this.didApiKey) {
      console.error("[DIDManager] No API key configured");
      return false;
    }

    const session = this.activeSessions.get(sessionId);
    if (!session) {
      console.error("[DIDManager] Session not found:", sessionId);
      console.log("[DIDManager] Active sessions:", Array.from(this.activeSessions.keys()));
      return false;
    }

    try {
      console.log(`[DIDManager] Starting stream ${sessionId} with didSessionId: ${session.didSessionId?.substring(0, 50)}...`);
      
      const headers: Record<string, string> = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Authorization": `Basic ${this.didAuthHeader}`
      };
      
      if (session.didSessionId && session.didSessionId.startsWith("AWSALB")) {
        headers["Cookie"] = session.didSessionId;
        console.log("[DIDManager] Cookie header set for D-ID session");
      }
      
      const response = await fetch(`https://api.d-id.com/talks/streams/${sessionId}/sdp`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          answer: {
            type: "answer",
            sdp: sdpAnswer
          }
        })
      });

      console.log(`[DIDManager] D-ID SDP response status: ${response.status}`);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error("[DIDManager] Failed to start stream:", errorText);
        return false;
      }

      session.lastActivity = new Date();
      console.log(`[DIDManager] Stream started successfully: ${sessionId}`);
      return true;
    } catch (error) {
      console.error("[DIDManager] Error starting stream:", error);
      return false;
    }
  }

  async sendIceCandidate(sessionId: string, candidate: any, sdpMid: string, sdpMLineIndex: number): Promise<boolean> {
    if (!this.didApiKey) return false;

    const session = this.activeSessions.get(sessionId);
    if (!session) return false;

    try {
      const headers: Record<string, string> = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Authorization": `Basic ${this.didAuthHeader}`
      };
      
      if (session.didSessionId && session.didSessionId.startsWith("AWSALB")) {
        headers["Cookie"] = session.didSessionId;
      }
      
      const response = await fetch(`https://api.d-id.com/talks/streams/${sessionId}/ice`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          candidate: candidate,
          sdpMid: sdpMid,
          sdpMLineIndex: sdpMLineIndex
        })
      });

      session.lastActivity = new Date();
      return response.ok;
    } catch (error) {
      console.error("[DIDManager] Error sending ICE candidate:", error);
      return false;
    }
  }

  async speakWithAudio(sessionId: string, audioUrl: string): Promise<boolean> {
    if (!this.didApiKey) return false;

    const session = this.activeSessions.get(sessionId);
    if (!session) {
      console.error("[DIDManager] Session not found:", sessionId);
      return false;
    }

    try {
      const headers: Record<string, string> = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Authorization": `Basic ${this.didAuthHeader}`
      };
      
      if (session.didSessionId && session.didSessionId.startsWith("AWSALB")) {
        headers["Cookie"] = session.didSessionId;
      }
      
      const response = await fetch(`https://api.d-id.com/talks/streams/${sessionId}`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          script: {
            type: "audio",
            audio_url: audioUrl
          },
          config: {
            stitch: true,
            fluent: true
          }
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[DIDManager] Failed to speak:", errorText);
        return false;
      }

      session.lastActivity = new Date();
      console.log(`[DIDManager] Speaking with audio on session: ${sessionId}`);
      return true;
    } catch (error) {
      console.error("[DIDManager] Error speaking:", error);
      return false;
    }
  }

  async speakWithText(sessionId: string, text: string, voiceId?: string): Promise<boolean> {
    if (!this.didApiKey) return false;

    const session = this.activeSessions.get(sessionId);
    if (!session) {
      console.error("[DIDManager] Session not found:", sessionId);
      return false;
    }

    try {
      const headers: Record<string, string> = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Authorization": `Basic ${this.didAuthHeader}`
      };
      
      if (session.didSessionId && session.didSessionId.startsWith("AWSALB")) {
        headers["Cookie"] = session.didSessionId;
      }
      
      const response = await fetch(`https://api.d-id.com/talks/streams/${sessionId}`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          script: {
            type: "text",
            input: text,
            provider: {
              type: "elevenlabs",
              voice_id: voiceId || DEFAULT_VOICES["male_professional"].voiceId
            }
          },
          config: {
            stitch: true,
            fluent: true
          }
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[DIDManager] Failed to speak:", errorText);
        return false;
      }

      const estimatedTokens = Math.ceil(text.length / 4);
      logTokenUsage({
        organizationId: session.organizationId,
        userId: session.userId,
        model: "did-streaming",
        promptTokens: estimatedTokens,
        completionTokens: 0,
        feature: "tts"
      });

      session.lastActivity = new Date();
      console.log(`[DIDManager] Speaking on session: ${sessionId}`);
      return true;
    } catch (error) {
      console.error("[DIDManager] Error speaking:", error);
      return false;
    }
  }

  async closeSession(sessionId: string): Promise<boolean> {
    if (!this.didApiKey) return false;

    const session = this.activeSessions.get(sessionId);
    if (!session) {
      console.error("[DIDManager] Session not found for close:", sessionId);
      return false;
    }

    try {
      const response = await fetch(`https://api.d-id.com/talks/streams/${sessionId}`, {
        method: "DELETE",
        headers: {
          "Accept": "application/json",
          "Authorization": `Basic ${this.didAuthHeader}`
        }
      });

      this.activeSessions.delete(sessionId);
      console.log(`[DIDManager] Session closed: ${sessionId}`);
      return response.ok;
    } catch (error) {
      console.error("[DIDManager] Error closing session:", error);
      this.activeSessions.delete(sessionId);
      return false;
    }
  }

  updateActivity(sessionId: string): void {
    const session = this.activeSessions.get(sessionId);
    if (session) {
      session.lastActivity = new Date();
    }
  }

  getSession(sessionId: string): DIDSession | undefined {
    return this.activeSessions.get(sessionId);
  }

  getActiveSessionCount(): number {
    return this.activeSessions.size;
  }

  getSessionsForOrg(organizationId: number): DIDSession[] {
    return Array.from(this.activeSessions.values())
      .filter(s => s.organizationId === organizationId);
  }

  async closeAllSessions(): Promise<number> {
    const sessions = Array.from(this.activeSessions.keys());
    let closed = 0;
    for (const sessionId of sessions) {
      try {
        await this.closeSession(sessionId);
        closed++;
      } catch (e) {
        console.error(`[DIDManager] Failed to close session ${sessionId}:`, e);
      }
    }
    console.log(`[DIDManager] Closed ${closed} sessions`);
    return closed;
  }

  async forceDestroySession(streamId: string): Promise<boolean> {
    if (!this.didApiKey) return false;
    try {
      const response = await fetch(`https://api.d-id.com/talks/streams/${streamId}`, {
        method: "DELETE",
        headers: {
          "Accept": "application/json",
          "Authorization": `Basic ${this.didAuthHeader}`
        }
      });
      console.log(`[DIDManager] Force destroy session ${streamId}: ${response.status}`);
      this.activeSessions.delete(streamId);
      return response.ok || response.status === 404;
    } catch (error) {
      console.error("[DIDManager] Error force destroying session:", error);
      return false;
    }
  }
}

export const didStreamingManager = new DIDStreamingManager();
