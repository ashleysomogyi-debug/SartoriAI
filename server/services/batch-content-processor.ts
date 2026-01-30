import OpenAI from "openai";
import { db } from "../db";
import { clientBlueprints, organizations } from "@shared/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { generateAndSavePersonas } from "./persona-generator";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

export const batchProcessInputSchema = z.object({
  region: z.string().max(100).optional().default(""),
  vertical: z.string().max(100).optional().default(""),
  autoGeneratePersonas: z.preprocess(
    (val) => val === true || val === "true" || val === "1",
    z.boolean()
  ).default(true),
  parsingInstructions: z.string().max(2000).optional().default(""),
});

export interface BatchProcessResult {
  success: boolean;
  processed: number;
  failed: number;
  results: Array<{
    fileName: string;
    success: boolean;
    blueprintId?: number;
    error?: string;
    personasGenerated?: number;
  }>;
  error?: string;
}

export interface StructuredContent {
  subjectName: string;
  trackName: string;
  courseTitle: string;
  lessonTitle: string;
  videoUrl?: string;
  theory: string;
  knowledgeCheck: Array<{
    question: string;
    options: string[];
    answer: string;
  }>;
  discoveryMastery: string[];
  scenarioContext: string;
  gapAnalysis?: {
    missingElements: string[];
    enrichedFromResearch: string[];
    confidenceScore: number;
  };
}

const BATCH_EXTRACTION_PROMPT = `You are a Senior Instructional Designer specializing in B2B sales training. Analyze this document and map it to the Sartori Custom Content Flow.

DOCUMENT TEXT:
{DOCUMENT_TEXT}

CLIENT CONTEXT:
- Region: {REGION}
- Industry Vertical: {VERTICAL}
{CUSTOM_INSTRUCTIONS}

TASK:
1. **Framework Alignment**: Map the content to this sequence:
   - Subject Name (main subject area)
   - Track Name (learning track)
   - Course Title (descriptive course name)
   - Lesson Title (specific lesson name)
   - Theory (3-5 paragraphs of methodology)
   - Knowledge Check (3+ multiple choice questions)
   - Discovery Questions (3+ high-value questions)
   - Real-World Scenario (detailed roleplay context)

2. **Gap Analysis**: Identify where the client's IP is missing or weak:
   - Note any sections that need enrichment
   - Flag terminology or concepts that are unclear
   - Identify industry-specific context that could strengthen the content

3. **Content Enrichment**: Based on your knowledge of 2026 industry trends:
   - Add relevant industry terminology for {VERTICAL}
   - Include regional business context for {REGION}
   - Incorporate current market challenges and trends
   - Strengthen weak sections with best practices

Return ONLY a valid JSON object with this structure:
{
  "subjectName": "The main subject area",
  "trackName": "The learning track (e.g., Enterprise, SMB, K-12)",
  "courseTitle": "A descriptive course title",
  "lessonTitle": "A specific lesson title",
  "theory": "3-5 paragraphs covering methodology, principles, and key terminology. Enriched with industry context.",
  "knowledgeCheck": [
    {
      "question": "Multiple choice question testing key concepts",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answer": "The exact text of the correct option"
    }
  ],
  "discoveryMastery": [
    "High-value discovery question 1",
    "High-value discovery question 2",
    "High-value discovery question 3"
  ],
  "scenarioContext": "Detailed context for AI roleplay: buyer's role, industry ({VERTICAL}), regional context ({REGION}), current challenges, and success criteria.",
  "gapAnalysis": {
    "missingElements": ["List of elements that were weak or missing in the original document"],
    "enrichedFromResearch": ["List of elements added based on industry knowledge"],
    "confidenceScore": 0.85
  }
}

REQUIREMENTS:
- knowledgeCheck: Generate at least 3 questions (max 5)
- discoveryMastery: Generate at least 3 questions (max 5)
- theory: Must be substantive (minimum 500 words)
- scenarioContext: Must include specific details about the buyer persona and situation
- gapAnalysis: Honestly identify gaps and enrichments made

Return ONLY the JSON object, no markdown formatting.`;

async function extractStructuredContent(
  documentText: string,
  region: string,
  vertical: string,
  parsingInstructions?: string
): Promise<{ success: boolean; content?: StructuredContent; error?: string }> {
  if (!documentText || documentText.length < 50) {
    return {
      success: false,
      error: "Insufficient document text for extraction",
    };
  }

  try {
    const customInstructionsBlock = parsingInstructions?.trim() 
      ? `\nADMIN PARSING INSTRUCTIONS:\n${parsingInstructions}\n\nIMPORTANT: Follow the admin's parsing instructions above carefully when extracting and categorizing content.`
      : "";
    
    const prompt = BATCH_EXTRACTION_PROMPT
      .replace("{DOCUMENT_TEXT}", documentText)
      .replace(/{REGION}/g, region || "Global")
      .replace(/{VERTICAL}/g, vertical || "Technology")
      .replace("{CUSTOM_INSTRUCTIONS}", customInstructionsBlock);

    const completion = await openai.chat.completions.create({
      model: "gpt-4.1",
      messages: [
        {
          role: "system",
          content: `You are an expert instructional designer for B2B sales training. 
You create structured learning content following the Sartori Custom Content Flow.
You have deep knowledge of 2026 industry trends, regional business practices, and sales methodologies.
Always return valid JSON only. Never include markdown formatting or code blocks.`
        },
        { role: "user", content: prompt }
      ],
      max_completion_tokens: 5000,
    });

    const responseText = completion.choices[0]?.message?.content || "";
    const cleanedResponse = responseText.replace(/```json\n?|\n?```/g, "").trim();
    const content = JSON.parse(cleanedResponse) as StructuredContent;

    const validated = validateStructuredContent(content, region, vertical);

    return {
      success: true,
      content: validated,
    };
  } catch (error) {
    console.error("Structured content extraction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown extraction error",
    };
  }
}

function validateStructuredContent(
  data: Partial<StructuredContent>,
  region: string,
  vertical: string
): StructuredContent {
  return {
    subjectName: data.subjectName || "Sales Training",
    trackName: data.trackName || "Enterprise",
    courseTitle: data.courseTitle || "Custom Training Course",
    lessonTitle: data.lessonTitle || "Custom Lesson",
    videoUrl: data.videoUrl,
    theory: data.theory || "Draft: Needs Client Review",
    knowledgeCheck: data.knowledgeCheck?.length ? data.knowledgeCheck.slice(0, 5).map(q => ({
      question: q.question || "Draft: Needs Client Review",
      options: q.options?.length === 4 ? q.options : ["Option A", "Option B", "Option C", "Option D"],
      answer: q.answer || q.options?.[0] || "Option A",
    })) : [
      { question: "Draft: Needs Client Review", options: ["Option A", "Option B", "Option C", "Option D"], answer: "Option A" },
      { question: "Draft: Needs Client Review", options: ["Option A", "Option B", "Option C", "Option D"], answer: "Option A" },
      { question: "Draft: Needs Client Review", options: ["Option A", "Option B", "Option C", "Option D"], answer: "Option A" },
    ],
    discoveryMastery: data.discoveryMastery?.length ? data.discoveryMastery.slice(0, 5) : [
      "Draft: Needs Client Review",
      "Draft: Needs Client Review",
      "Draft: Needs Client Review",
    ],
    scenarioContext: data.scenarioContext || `Draft: Create a realistic sales scenario for ${vertical} in ${region}.`,
    gapAnalysis: data.gapAnalysis || {
      missingElements: [],
      enrichedFromResearch: [],
      confidenceScore: 0.5,
    },
  };
}

export async function batchProcessContent(
  files: Array<{ fileName: string; text: string }>,
  organizationId: number,
  options: {
    region?: string;
    vertical?: string;
    autoGeneratePersonas?: boolean;
    parsingInstructions?: string;
  } = {}
): Promise<BatchProcessResult> {
  const results: BatchProcessResult["results"] = [];
  let processed = 0;
  let failed = 0;

  const region = options.region || "Global";
  const vertical = options.vertical || "Technology";
  const autoGeneratePersonas = options.autoGeneratePersonas !== false;
  const parsingInstructions = options.parsingInstructions || "";

  console.log(`Starting batch processing of ${files.length} files for org ${organizationId}`);
  if (parsingInstructions) {
    console.log(`Using custom parsing instructions: ${parsingInstructions.substring(0, 100)}...`);
  }

  for (const file of files) {
    try {
      console.log(`Processing: ${file.fileName}`);

      const extraction = await extractStructuredContent(file.text, region, vertical, parsingInstructions);

      if (!extraction.success || !extraction.content) {
        failed++;
        results.push({
          fileName: file.fileName,
          success: false,
          error: extraction.error || "Failed to extract content",
        });
        continue;
      }

      const content = extraction.content;

      const extractedData = {
        theory: content.theory,
        knowledgeCheck: content.knowledgeCheck,
        discoveryMastery: content.discoveryMastery,
        scenarioContext: content.scenarioContext,
      };

      const [blueprint] = await db.insert(clientBlueprints).values({
        organizationId,
        name: content.lessonTitle || file.fileName.replace(/\.[^/.]+$/, ""),
        sourceFileName: file.fileName,
        region,
        vertical,
        subjectName: content.subjectName,
        trackName: content.trackName,
        courseTitle: content.courseTitle,
        lessonTitle: content.lessonTitle,
        extractedData: extractedData as any,
        track: content.trackName?.toLowerCase().includes("k12") ? "k12" : 
               content.trackName?.toLowerCase().includes("enterprise") ? "enterprise" : "custom",
        isActive: true,
      }).returning();

      let personasGenerated = 0;

      if (autoGeneratePersonas && blueprint) {
        const personaResult = await generateAndSavePersonas(blueprint.id, content.trackName);
        if (personaResult.success && personaResult.personas) {
          personasGenerated = personaResult.personas.length;
        }
      }

      await db.update(organizations)
        .set({ 
          defaultTrack: "custom",
        })
        .where(eq(organizations.id, organizationId));

      processed++;
      results.push({
        fileName: file.fileName,
        success: true,
        blueprintId: blueprint?.id,
        personasGenerated,
      });

    } catch (error) {
      console.error(`Failed to process ${file.fileName}:`, error);
      failed++;
      results.push({
        fileName: file.fileName,
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  console.log(`Batch processing complete: ${processed} processed, ${failed} failed`);

  return {
    success: failed === 0,
    processed,
    failed,
    results,
  };
}

export async function processSingleFile(
  fileName: string,
  text: string,
  organizationId: number,
  options: {
    region?: string;
    vertical?: string;
    autoGeneratePersonas?: boolean;
  } = {}
): Promise<BatchProcessResult["results"][0]> {
  const result = await batchProcessContent(
    [{ fileName, text }],
    organizationId,
    options
  );
  return result.results[0];
}
