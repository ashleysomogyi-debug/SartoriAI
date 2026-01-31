import { storage } from "../storage";
import { InsertTokenUsage } from "@shared/schema";

export type TokenLogParams = {
  organizationId: number;
  userId?: number;
  model: string;
  promptTokens: number;
  completionTokens: number;
  feature: "roleplay" | "persona_generation" | "blueprint_extraction" | "custom_lesson_extraction" | "tts" | "coaching_insights";
};

export async function logTokenUsage(params: TokenLogParams): Promise<void> {
  try {
    const usage: InsertTokenUsage = {
      organizationId: params.organizationId,
      userId: params.userId || null,
      model: params.model,
      promptTokens: params.promptTokens,
      completionTokens: params.completionTokens,
      totalTokens: params.promptTokens + params.completionTokens,
      feature: params.feature,
    };
    
    await storage.logTokenUsage(usage);
  } catch (error) {
    console.error("Failed to log token usage:", error);
  }
}
