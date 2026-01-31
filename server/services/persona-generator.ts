import OpenAI from "openai";
import { db } from "../db";
import { clientBlueprints } from "@shared/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { logTokenUsage } from "../utils/token-logger";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

export const personaGenerationInputSchema = z.object({
  trackName: z.string().optional(),
  region: z.string().max(100).optional(),
  vertical: z.string().max(100).optional(),
});

export const blueprintSettingsSchema = z.object({
  region: z.string().max(100).optional(),
  vertical: z.string().max(100).optional(),
});

export interface GeneratedPersona {
  archetype: string;
  title: string;
  description: string;
  industry: string;
  region: string;
  painPoints: string[];
  hiddenPain: string;
  motivations: string;
  objections: string[];
  communicationStyle: string;
  decisionMakingProcess: string;
  keyPhrases: string[];
  currentChallenges2026: string[];
}

export interface PersonaGenerationResult {
  success: boolean;
  personas?: GeneratedPersona[];
  error?: string;
}

const PERSONA_ARCHETYPES = [
  "The Skeptic",
  "The Visionary",
  "The Budget-Watchdog",
  "The Time-Pressed Executive",
  "The Risk-Averse Traditionalist"
];

const PERSONA_GENERATION_PROMPT = `You are an expert Industry Research Assistant specializing in B2B sales persona development for 2026.

CONTEXT:
Region: {REGION}
Industry Vertical: {VERTICAL}
Track: {TRACK_NAME}
Client's Core Methodology: {METHODOLOGY_SUMMARY}
Key Friction Points from Client IP: {FRICTION_POINTS}

TASK:
Generate a high-fidelity buyer persona for the archetype: "{ARCHETYPE}"

The persona must:
1. Reflect real challenges found in the {VERTICAL} vertical for 2026
2. Incorporate regional business etiquette for {REGION}
3. Use industry-specific terminology and current trends
4. Include the archetype's characteristic decision-making style
5. Reference current 2026 industry challenges (budget pressures, AI adoption, regulatory changes, etc.)

Return ONLY a valid JSON object with this structure:
{
  "archetype": "{ARCHETYPE}",
  "title": "Job title appropriate for {VERTICAL} (e.g., VP of Operations, Chief Digital Officer)",
  "description": "A 2-3 sentence overview of this persona's role, responsibilities, and key concerns",
  "industry": "{VERTICAL}",
  "region": "{REGION}",
  "painPoints": [
    "Specific pain point 1 relevant to 2026 challenges",
    "Specific pain point 2 based on client's friction points",
    "Specific pain point 3 unique to this archetype"
  ],
  "hiddenPain": "The unspoken concern that drives decisions but isn't openly discussed - specific to this archetype",
  "motivations": "What drives this persona's decisions in the context of their role and the archetype",
  "objections": [
    "Common objection 1 reflecting the archetype's style",
    "Common objection 2 based on industry challenges",
    "Common objection 3 based on regional business culture"
  ],
  "communicationStyle": "How this persona prefers to communicate based on their archetype and regional culture",
  "decisionMakingProcess": "How this archetype approaches purchasing decisions",
  "keyPhrases": [
    "Phrase this persona would typically say",
    "Another characteristic phrase",
    "Industry jargon they use"
  ],
  "currentChallenges2026": [
    "Current industry challenge 1 from web research",
    "Current challenge 2 affecting their role",
    "Current regulatory or market pressure"
  ]
}

Return ONLY the JSON object, no additional text or markdown formatting.`;

async function generateSinglePersona(
  archetype: string,
  region: string,
  vertical: string,
  trackName: string,
  methodologySummary: string,
  frictionPoints: string[],
  organizationId?: number
): Promise<GeneratedPersona | null> {
  try {
    const prompt = PERSONA_GENERATION_PROMPT
      .replace(/{REGION}/g, region || "Global")
      .replace(/{VERTICAL}/g, vertical || "Technology")
      .replace(/{TRACK_NAME}/g, trackName || "Enterprise")
      .replace(/{ARCHETYPE}/g, archetype)
      .replace("{METHODOLOGY_SUMMARY}", methodologySummary || "Standard sales qualification methodology")
      .replace("{FRICTION_POINTS}", frictionPoints?.length > 0 ? frictionPoints.join(", ") : "Budget constraints, long decision cycles, multiple stakeholders");

    const completion = await openai.chat.completions.create({
      model: "gpt-4.1",
      messages: [
        {
          role: "system",
          content: `You are an expert B2B sales persona researcher. You create realistic, industry-specific buyer personas based on current 2026 market conditions. Always return valid JSON only. Never include markdown formatting or code blocks.

Consider these 2026 market factors when creating personas:
- AI adoption pressures across all industries
- Economic uncertainty and budget scrutiny
- Hybrid/remote work environment challenges
- Cybersecurity and data privacy concerns
- Sustainability and ESG requirements
- Talent retention challenges`
        },
        { role: "user", content: prompt }
      ],
      max_completion_tokens: 1500,
    });

    // Log token usage for persona generation
    const personaUsage = completion.usage;
    if (organizationId && personaUsage) {
      logTokenUsage({
        organizationId,
        model: "gpt-4.1",
        promptTokens: personaUsage.prompt_tokens || 0,
        completionTokens: personaUsage.completion_tokens || 0,
        feature: "persona_generation"
      });
    }

    const responseText = completion.choices[0]?.message?.content || "";
    const cleanedResponse = responseText.replace(/```json\n?|\n?```/g, "").trim();
    
    return JSON.parse(cleanedResponse) as GeneratedPersona;
  } catch (error) {
    console.error(`Failed to generate persona for archetype ${archetype}:`, error);
    return null;
  }
}

export async function generateTrackPersonas(
  blueprintId: number,
  trackName?: string
): Promise<PersonaGenerationResult> {
  try {
    const [blueprint] = await db
      .select()
      .from(clientBlueprints)
      .where(eq(clientBlueprints.id, blueprintId))
      .limit(1);

    if (!blueprint) {
      return {
        success: false,
        error: "Blueprint not found"
      };
    }

    const region = blueprint.region || "Global";
    const vertical = blueprint.vertical || "Technology";
    const track = trackName || blueprint.trackName || "Enterprise";
    const organizationId = blueprint.organizationId;
    
    const extractedData = blueprint.extractedData as {
      theory?: string;
      executiveSummary?: string;
      customerPainPoints?: string[];
    } | null;

    const methodologySummary = extractedData?.theory || 
                               extractedData?.executiveSummary || 
                               "Standard sales qualification methodology";
    
    const frictionPoints = extractedData?.customerPainPoints || [];

    console.log(`Generating ${PERSONA_ARCHETYPES.length} personas for blueprint ${blueprintId}`);
    console.log(`Region: ${region}, Vertical: ${vertical}, Track: ${track}`);

    const personaPromises = PERSONA_ARCHETYPES.map(archetype =>
      generateSinglePersona(archetype, region, vertical, track, methodologySummary, frictionPoints, organizationId)
    );

    const results = await Promise.all(personaPromises);
    const personas = results.filter((p): p is GeneratedPersona => p !== null);

    if (personas.length === 0) {
      return {
        success: false,
        error: "Failed to generate any personas"
      };
    }

    if (personas.length < PERSONA_ARCHETYPES.length) {
      console.warn(`Only generated ${personas.length}/${PERSONA_ARCHETYPES.length} personas`);
      return {
        success: false,
        error: `Only generated ${personas.length} of ${PERSONA_ARCHETYPES.length} required personas. Please try again.`
      };
    }

    console.log(`Successfully generated ${personas.length} personas`);

    return {
      success: true,
      personas
    };
  } catch (error) {
    console.error("Persona generation failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error during persona generation"
    };
  }
}

export async function savePersonasToBlueprint(
  blueprintId: number,
  personas: GeneratedPersona[]
): Promise<boolean> {
  try {
    const [blueprint] = await db
      .select()
      .from(clientBlueprints)
      .where(eq(clientBlueprints.id, blueprintId))
      .limit(1);

    if (!blueprint) {
      return false;
    }

    const currentData = blueprint.extractedData as Record<string, unknown> || {};
    
    const buyerPersonas = personas.map(p => ({
      title: p.title,
      description: p.description,
      painPoints: p.painPoints,
      motivations: p.motivations,
      objections: p.objections,
      archetype: p.archetype,
      hiddenPain: p.hiddenPain,
      communicationStyle: p.communicationStyle,
      decisionMakingProcess: p.decisionMakingProcess,
      keyPhrases: p.keyPhrases,
      currentChallenges2026: p.currentChallenges2026
    }));

    const updatedData = {
      ...currentData,
      buyerPersonas,
      generatedPersonasMetadata: {
        generatedAt: new Date().toISOString(),
        region: personas[0]?.region,
        vertical: personas[0]?.industry,
        personaCount: personas.length
      }
    };

    await db
      .update(clientBlueprints)
      .set({ 
        extractedData: updatedData,
        updatedAt: new Date()
      })
      .where(eq(clientBlueprints.id, blueprintId));

    return true;
  } catch (error) {
    console.error("Failed to save personas to blueprint:", error);
    return false;
  }
}

export async function generateAndSavePersonas(
  blueprintId: number,
  trackName?: string
): Promise<PersonaGenerationResult> {
  const result = await generateTrackPersonas(blueprintId, trackName);
  
  if (result.success && result.personas) {
    const saved = await savePersonasToBlueprint(blueprintId, result.personas);
    if (!saved) {
      return {
        success: false,
        error: "Failed to save generated personas to database"
      };
    }
  }
  
  return result;
}
