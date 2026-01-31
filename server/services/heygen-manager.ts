import { logTokenUsage } from "../utils/token-logger";

interface HeyGenSession {
  sessionId: string;
  accessToken: string;
  url: string;
  organizationId: number;
  userId?: number;
  personaRole: string;
  avatarId: string;
  createdAt: Date;
  lastActivity: Date;
  isActive: boolean;
}

interface VoiceSettings {
  voiceId: string;
  rate: number;
  emotion: string;
}

interface PersonaMapping {
  role: string;
  avatarId: string;
  voiceId: string;
  defaultEmotion: string;
}

const ROLE_TO_AVATAR_MAP: Record<string, PersonaMapping> = {
  "Executive": {
    role: "Executive",
    avatarId: "josh_lite3_20230714",
    voiceId: "1ae3be1e24894ccabdb4d8139399f721",  // Tony - Professional (male)
    defaultEmotion: "Serious"
  },
  "The Skeptic": {
    role: "The Skeptic",
    avatarId: "josh_lite3_20230714",
    voiceId: "1ae3be1e24894ccabdb4d8139399f721",  // Tony - Professional (male)
    defaultEmotion: "Serious"
  },
  "The Visionary": {
    role: "The Visionary",
    avatarId: "Angela-inblackskirt-20220820",
    voiceId: "1bd001e7e50f421d891986aad5158bc8",  // Sara - Cheerful (female)
    defaultEmotion: "Excited"
  },
  "The Budget-Watchdog": {
    role: "The Budget-Watchdog",
    avatarId: "josh_lite3_20230714",
    voiceId: "1ae3be1e24894ccabdb4d8139399f721",  // Tony - Professional (male)
    defaultEmotion: "Serious"
  },
  "The Time-Pressed Executive": {
    role: "The Time-Pressed Executive",
    avatarId: "Angela-inblackskirt-20220820",
    voiceId: "1bd001e7e50f421d891986aad5158bc8",  // Sara - Cheerful (female)
    defaultEmotion: "Serious"
  },
  "The Risk-Averse Traditionalist": {
    role: "The Risk-Averse Traditionalist",
    avatarId: "josh_lite3_20230714",
    voiceId: "1ae3be1e24894ccabdb4d8139399f721",  // Tony - Professional (male)
    defaultEmotion: "Serious"
  },
  "Technical Lead": {
    role: "Technical Lead",
    avatarId: "josh_lite3_20230714",
    voiceId: "1ae3be1e24894ccabdb4d8139399f721",  // Tony - Professional (male)
    defaultEmotion: "Serious"
  },
  "CFO": {
    role: "CFO",
    avatarId: "josh_lite3_20230714",
    voiceId: "1ae3be1e24894ccabdb4d8139399f721",  // Tony - Professional (male)
    defaultEmotion: "Serious"
  },
  "default": {
    role: "default",
    avatarId: "josh_lite3_20230714",
    voiceId: "1ae3be1e24894ccabdb4d8139399f721",  // Tony - Professional (male)
    defaultEmotion: "Serious"
  }
};

const REGION_VOICE_MAP: Record<string, { male: string; female: string }> = {
  "UK": { male: "e17b99e1b86e47e8b7f4cae0f806aa78", female: "2f72ee82b83d4b00af16c4771d611752" },  // Liam, Jenny - Professional
  "US": { male: "1ae3be1e24894ccabdb4d8139399f721", female: "1bd001e7e50f421d891986aad5158bc8" },  // Tony, Sara - Professional/Cheerful
  "APAC": { male: "f5a3cb4edbfc4d37b5614ce118be7bc8", female: "628161fd1c79432d853b610e84dbc7a4" }, // Ryan, Bella - Professional/Friendly
  "EU": { male: "beaa640abaa24c32bea33b280d2f5ea3", female: "727e9d6d492e456b9f27708fa8018744" },   // Johan, Clara - Friendly/Professional
  "default": { male: "1ae3be1e24894ccabdb4d8139399f721", female: "1bd001e7e50f421d891986aad5158bc8" } // Tony, Sara
};

const MALE_AVATARS = ["josh_lite3_20230714"];
const FEMALE_AVATARS = ["Angela-inblackskirt-20220820"];

const SESSION_TIMEOUT_MS = 10 * 60 * 1000;

class HeyGenManager {
  private activeSessions: Map<string, HeyGenSession> = new Map();
  private apiKey: string | null = null;
  private timeoutChecker: NodeJS.Timeout | null = null;

  constructor() {
    this.apiKey = process.env.HEYGEN_API_KEY || null;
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
        console.log(`[HeyGenManager] Session ${session.sessionId} timed out due to inactivity`);
        await this.stopSession(session.sessionId);
      }
    }
  }

  isConfigured(): boolean {
    return !!this.apiKey;
  }

  getPersonaMapping(personaRole: string, region?: string): PersonaMapping {
    const mapping = ROLE_TO_AVATAR_MAP[personaRole] || ROLE_TO_AVATAR_MAP["default"];
    
    // Always apply gender-appropriate voice, defaulting to "default" region if not specified
    const effectiveRegion = (region && REGION_VOICE_MAP[region]) ? region : "default";
    const regionVoices = REGION_VOICE_MAP[effectiveRegion];
    const isMale = MALE_AVATARS.includes(mapping.avatarId);
    
    return {
      ...mapping,
      voiceId: isMale ? regionVoices.male : regionVoices.female
    };
  }

  async createSession(params: {
    organizationId: number;
    userId?: number;
    personaRole: string;
    region?: string;
    vertical?: string;
    industryContext?: string;
  }): Promise<{ sessionId: string; accessToken: string; url: string; avatarId: string } | null> {
    if (!this.apiKey) {
      console.error("[HeyGenManager] API key not configured");
      return null;
    }

    const mapping = this.getPersonaMapping(params.personaRole, params.region);
    
    console.log(`[HeyGenManager] Creating session with persona: ${params.personaRole}, region: ${params.region}`);
    console.log(`[HeyGenManager] Using avatar: ${mapping.avatarId}, voice: ${mapping.voiceId}`);

    try {
      const requestBody = {
        version: "v2",
        avatar_id: mapping.avatarId,
        voice: {
          voice_id: mapping.voiceId,
          rate: 1.0,
          emotion: mapping.defaultEmotion
        },
        video_encoding: "H264",
        idle_timeout: 600
      };
      
      console.log(`[HeyGenManager] Request body:`, JSON.stringify(requestBody));
      
      const response = await fetch("https://api.heygen.com/v1/streaming.new", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": this.apiKey
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[HeyGenManager] Failed to create session:", errorText);
        return null;
      }

      const data = await response.json();
      
      if (!data.data) {
        console.error("[HeyGenManager] Invalid response:", data);
        return null;
      }

      const session: HeyGenSession = {
        sessionId: data.data.session_id,
        accessToken: data.data.access_token,
        url: data.data.url,
        organizationId: params.organizationId,
        userId: params.userId,
        personaRole: params.personaRole,
        avatarId: mapping.avatarId,
        createdAt: new Date(),
        lastActivity: new Date(),
        isActive: true
      };

      this.activeSessions.set(session.sessionId, session);

      console.log(`[HeyGenManager] Session created: ${session.sessionId} for org ${params.organizationId}`);

      return {
        sessionId: session.sessionId,
        accessToken: session.accessToken,
        url: session.url,
        avatarId: mapping.avatarId
      };
    } catch (error) {
      console.error("[HeyGenManager] Error creating session:", error);
      return null;
    }
  }

  async startSession(sessionId: string): Promise<boolean> {
    if (!this.apiKey) return false;

    const session = this.activeSessions.get(sessionId);
    if (!session) {
      console.error("[HeyGenManager] Session not found:", sessionId);
      return false;
    }

    try {
      const response = await fetch("https://api.heygen.com/v1/streaming.start", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": this.apiKey
        },
        body: JSON.stringify({
          session_id: sessionId
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[HeyGenManager] Failed to start session:", errorText);
        return false;
      }

      session.lastActivity = new Date();
      console.log(`[HeyGenManager] Session started: ${sessionId}`);
      return true;
    } catch (error) {
      console.error("[HeyGenManager] Error starting session:", error);
      return false;
    }
  }

  async speak(sessionId: string, text: string, taskType: "talk" | "repeat" = "talk"): Promise<boolean> {
    if (!this.apiKey) return false;

    const session = this.activeSessions.get(sessionId);
    if (!session) {
      console.error("[HeyGenManager] Session not found:", sessionId);
      return false;
    }

    try {
      const response = await fetch("https://api.heygen.com/v1/streaming.task", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": this.apiKey
        },
        body: JSON.stringify({
          session_id: sessionId,
          text: text,
          task_type: taskType
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[HeyGenManager] Failed to send task:", errorText);
        return false;
      }

      session.lastActivity = new Date();

      const estimatedTokens = Math.ceil(text.length / 4);
      logTokenUsage({
        organizationId: session.organizationId,
        userId: session.userId,
        model: "heygen-avatar",
        promptTokens: estimatedTokens,
        completionTokens: 0,
        feature: "tts"
      });

      return true;
    } catch (error) {
      console.error("[HeyGenManager] Error sending task:", error);
      return false;
    }
  }

  async interrupt(sessionId: string): Promise<boolean> {
    if (!this.apiKey) return false;

    const session = this.activeSessions.get(sessionId);
    if (!session) return false;

    try {
      const response = await fetch("https://api.heygen.com/v1/streaming.interrupt", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": this.apiKey
        },
        body: JSON.stringify({
          session_id: sessionId
        })
      });

      session.lastActivity = new Date();
      return response.ok;
    } catch (error) {
      console.error("[HeyGenManager] Error interrupting:", error);
      return false;
    }
  }

  async stopSession(sessionId: string): Promise<boolean> {
    if (!this.apiKey) return false;

    const session = this.activeSessions.get(sessionId);
    if (!session) {
      console.error("[HeyGenManager] Session not found for stop:", sessionId);
      return false;
    }

    try {
      const response = await fetch("https://api.heygen.com/v1/streaming.stop", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": this.apiKey
        },
        body: JSON.stringify({
          session_id: sessionId
        })
      });

      this.activeSessions.delete(sessionId);
      console.log(`[HeyGenManager] Session stopped: ${sessionId}`);
      return response.ok;
    } catch (error) {
      console.error("[HeyGenManager] Error stopping session:", error);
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

  getSession(sessionId: string): HeyGenSession | undefined {
    return this.activeSessions.get(sessionId);
  }

  getActiveSessionCount(): number {
    return this.activeSessions.size;
  }

  getSessionsForOrg(organizationId: number): HeyGenSession[] {
    return Array.from(this.activeSessions.values())
      .filter(s => s.organizationId === organizationId);
  }

  async listVoices(): Promise<any[] | null> {
    if (!this.apiKey) {
      console.error("[HeyGenManager] API key not configured");
      return null;
    }

    try {
      const response = await fetch("https://api.heygen.com/v2/voices", {
        method: "GET",
        headers: {
          "X-API-KEY": this.apiKey
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[HeyGenManager] Failed to list voices:", errorText);
        return null;
      }

      const data = await response.json();
      console.log("[HeyGenManager] Available voices:", JSON.stringify(data.data?.voices?.slice(0, 5) || [], null, 2));
      return data.data?.voices || [];
    } catch (error) {
      console.error("[HeyGenManager] Error listing voices:", error);
      return null;
    }
  }
}

export const heygenManager = new HeyGenManager();
