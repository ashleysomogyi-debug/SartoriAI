import OpenAI from "openai";

const openai = new OpenAI();

// New CustomLesson structure following Universal Lesson Factory
// Scaffold: Theory -> Quiz -> Discovery -> AI Scenario
export interface CustomLesson {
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
}

// Legacy interface for backward compatibility
export interface ContentBlueprint {
  theory: {
    coreMethodology: string;
    keyLearningPillars: string[];
    confidenceScore: number;
  };
  knowledgeCheck: {
    questions: Array<{
      question: string;
      options: string[];
      correctIndex: number;
      explanation: string;
    }>;
    confidenceScore: number;
  };
  discoveryPlaybook: {
    targetQuestions: Array<{
      question: string;
      purpose: string;
      timing: string;
    }>;
    successIndicators: string[];
    confidenceScore: number;
  };
  personaIntelligence: {
    personas: Array<{
      role: string;
      industry: string;
      painPoints: string[];
      hiddenPain: string;
      motivations: string;
      objections: string[];
    }>;
    confidenceScore: number;
  };
}

export interface ExtractionResult {
  success: boolean;
  blueprint?: ContentBlueprint;
  error?: string;
}

const EXTRACTION_PROMPT = `You are an expert sales methodology analyst. Analyze this document and extract a comprehensive Content Blueprint for a sales training platform.

DOCUMENT TEXT:
{DOCUMENT_TEXT}

Extract and return ONLY a valid JSON object with this exact structure:
{
  "theory": {
    "coreMethodology": "A comprehensive 2-4 paragraph summary of the core sales methodology, key principles, frameworks, and unique terminology from the document.",
    "keyLearningPillars": ["Pillar 1: Description", "Pillar 2: Description", "Pillar 3: Description"],
    "confidenceScore": 0.95
  },
  "knowledgeCheck": {
    "questions": [
      {
        "question": "Multiple choice question testing understanding",
        "options": ["Option A", "Option B", "Option C", "Option D"],
        "correctIndex": 0,
        "explanation": "Why this answer is correct"
      }
    ],
    "confidenceScore": 0.90
  },
  "discoveryPlaybook": {
    "targetQuestions": [
      {
        "question": "A strategic discovery question",
        "purpose": "What this question uncovers",
        "timing": "When to ask in the sales process"
      }
    ],
    "successIndicators": ["Indicator that shows the question worked", "Another success indicator"],
    "confidenceScore": 0.85
  },
  "personaIntelligence": {
    "personas": [
      {
        "role": "Job title (e.g., CFO, IT Director)",
        "industry": "Industry context for this persona",
        "painPoints": ["Specific pain point 1", "Specific pain point 2", "Specific pain point 3"],
        "hiddenPain": "The unspoken concern that drives decisions but isn't openly discussed",
        "motivations": "What drives this persona's decisions",
        "objections": ["Common objection 1", "Common objection 2"]
      }
    ],
    "confidenceScore": 0.80
  }
}

REQUIREMENTS:
- Theory: Extract the core methodology summary and identify exactly 3 key learning pillars
- Knowledge Check: Generate 5-10 multiple choice questions based on the document content
- Discovery Playbook: Extract 5-8 target questions with success indicators for each
- Persona Intelligence: Identify 3-5 buyer personas with industry-specific pain points and a "Hidden Pain" for roleplay scenarios
- Confidence Scores: Rate 0.0 to 1.0 based on how well the document supports each section
  - If content is clearly present and detailed: 0.85-1.0
  - If content is implied or partially present: 0.50-0.84
  - If content is missing/invented: Set to 0.0 and use placeholder text "Draft: Needs Client Review"
- Use specific terminology and concepts from the document
- If a section cannot be extracted from the document, set confidenceScore to 0 and use "Draft: Needs Client Review" for text fields

Return ONLY the JSON object, no additional text or markdown formatting.`;

export async function extractBlueprint(documentText: string): Promise<ExtractionResult> {
  if (!documentText || documentText.length < 50) {
    return {
      success: false,
      error: "Insufficient document text for extraction",
    };
  }

  try {
    const prompt = EXTRACTION_PROMPT.replace("{DOCUMENT_TEXT}", documentText);

    const completion = await openai.chat.completions.create({
      model: "gpt-4.1",
      messages: [
        {
          role: "system",
          content: "You are a precise JSON extraction assistant specializing in sales methodology analysis. You always return valid JSON only. Never include markdown formatting or code blocks.",
        },
        { role: "user", content: prompt },
      ],
      max_completion_tokens: 4000,
    });

    const responseText = completion.choices[0]?.message?.content || "";

    const cleanedResponse = responseText.replace(/```json\n?|\n?```/g, "").trim();
    const extractedData = JSON.parse(cleanedResponse) as ContentBlueprint;

    const validatedBlueprint = validateAndEnrichBlueprint(extractedData);

    return {
      success: true,
      blueprint: validatedBlueprint,
    };
  } catch (error) {
    console.error("Blueprint extraction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown extraction error",
    };
  }
}

function validateAndEnrichBlueprint(data: ContentBlueprint): ContentBlueprint {
  const blueprint: ContentBlueprint = {
    theory: {
      coreMethodology: data.theory?.coreMethodology || "Draft: Needs Client Review",
      keyLearningPillars: data.theory?.keyLearningPillars?.length >= 3
        ? data.theory.keyLearningPillars.slice(0, 3)
        : ["Draft: Needs Client Review", "Draft: Needs Client Review", "Draft: Needs Client Review"],
      confidenceScore: data.theory?.coreMethodology && data.theory.coreMethodology !== "Draft: Needs Client Review"
        ? (data.theory.confidenceScore ?? 0.5)
        : 0,
    },
    knowledgeCheck: {
      questions: data.knowledgeCheck?.questions?.length >= 5
        ? data.knowledgeCheck.questions.slice(0, 10)
        : generatePlaceholderQuestions(data.knowledgeCheck?.questions || []),
      confidenceScore: (data.knowledgeCheck?.questions?.length ?? 0) >= 5
        ? (data.knowledgeCheck?.confidenceScore ?? 0.5)
        : 0,
    },
    discoveryPlaybook: {
      targetQuestions: data.discoveryPlaybook?.targetQuestions?.length >= 3
        ? data.discoveryPlaybook.targetQuestions
        : generatePlaceholderTargetQuestions(data.discoveryPlaybook?.targetQuestions || []),
      successIndicators: data.discoveryPlaybook?.successIndicators?.length >= 2
        ? data.discoveryPlaybook.successIndicators
        : ["Draft: Needs Client Review", "Draft: Needs Client Review"],
      confidenceScore: (data.discoveryPlaybook?.targetQuestions?.length ?? 0) >= 3
        ? (data.discoveryPlaybook?.confidenceScore ?? 0.5)
        : 0,
    },
    personaIntelligence: {
      personas: data.personaIntelligence?.personas?.length >= 1
        ? data.personaIntelligence.personas.map(enrichPersona)
        : [generatePlaceholderPersona()],
      confidenceScore: (data.personaIntelligence?.personas?.length ?? 0) >= 1
        ? (data.personaIntelligence?.confidenceScore ?? 0.5)
        : 0,
    },
  };

  return blueprint;
}

function generatePlaceholderQuestions(existing: ContentBlueprint["knowledgeCheck"]["questions"]) {
  const placeholders = [];
  for (let i = existing.length; i < 5; i++) {
    placeholders.push({
      question: "Draft: Needs Client Review",
      options: ["Option A", "Option B", "Option C", "Option D"],
      correctIndex: 0,
      explanation: "Draft: Needs Client Review",
    });
  }
  return [...existing, ...placeholders];
}

function generatePlaceholderTargetQuestions(existing: ContentBlueprint["discoveryPlaybook"]["targetQuestions"]) {
  const placeholders = [];
  for (let i = existing.length; i < 5; i++) {
    placeholders.push({
      question: "Draft: Needs Client Review",
      purpose: "Draft: Needs Client Review",
      timing: "Draft: Needs Client Review",
    });
  }
  return [...existing, ...placeholders];
}

function enrichPersona(persona: ContentBlueprint["personaIntelligence"]["personas"][0]) {
  return {
    role: persona.role || "Draft: Needs Client Review",
    industry: persona.industry || "Draft: Needs Client Review",
    painPoints: persona.painPoints?.length >= 3
      ? persona.painPoints
      : [...(persona.painPoints || []), ...Array(3 - (persona.painPoints?.length || 0)).fill("Draft: Needs Client Review")],
    hiddenPain: persona.hiddenPain || "Draft: Needs Client Review",
    motivations: persona.motivations || "Draft: Needs Client Review",
    objections: persona.objections?.length >= 2
      ? persona.objections
      : [...(persona.objections || []), ...Array(2 - (persona.objections?.length || 0)).fill("Draft: Needs Client Review")],
  };
}

function generatePlaceholderPersona() {
  return {
    role: "Draft: Needs Client Review",
    industry: "Draft: Needs Client Review",
    painPoints: ["Draft: Needs Client Review", "Draft: Needs Client Review", "Draft: Needs Client Review"],
    hiddenPain: "Draft: Needs Client Review",
    motivations: "Draft: Needs Client Review",
    objections: ["Draft: Needs Client Review", "Draft: Needs Client Review"],
  };
}

export function convertToLegacyFormat(blueprint: ContentBlueprint): {
  executiveSummary?: string;
  knowledgeCheck?: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
  discoveryQuestions?: Array<{
    question: string;
    purpose?: string;
    timing?: string;
  }>;
  buyerPersonas?: Array<{
    title: string;
    description: string;
    painPoints: string[];
    motivations: string;
    objections: string[];
  }>;
  contentBlueprint?: ContentBlueprint;
} {
  return {
    executiveSummary: blueprint.theory.coreMethodology,
    knowledgeCheck: blueprint.knowledgeCheck.questions,
    discoveryQuestions: blueprint.discoveryPlaybook.targetQuestions,
    buyerPersonas: blueprint.personaIntelligence.personas.map((p) => ({
      title: p.role,
      description: `${p.industry} - Hidden Pain: ${p.hiddenPain}`,
      painPoints: p.painPoints,
      motivations: p.motivations,
      objections: p.objections,
    })),
    contentBlueprint: blueprint,
  };
}

// New CustomLesson extraction prompt following Universal Lesson Factory
const CUSTOM_LESSON_PROMPT = `You are an expert curriculum architect. Analyze this document and extract a structured CustomLesson for a sales training platform.

DOCUMENT TEXT:
{DOCUMENT_TEXT}

Extract and return ONLY a valid JSON object with this exact structure:
{
  "subjectName": "The main subject area (e.g., 'Sales Training', 'Customer Success')",
  "trackName": "The learning track (e.g., 'Enterprise', 'SMB', 'K-12')",
  "courseTitle": "A descriptive course title based on the content",
  "lessonTitle": "A specific lesson title for this content",
  "theory": "A comprehensive 3-5 paragraph summary of the core methodology, key principles, frameworks, and terminology from the document. This forms the Theory section of the lesson.",
  "knowledgeCheck": [
    {
      "question": "Multiple choice question testing understanding of the material",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answer": "The exact text of the correct option"
    }
  ],
  "discoveryMastery": [
    "High-value discovery question 1 that helps uncover buyer needs",
    "High-value discovery question 2 that reveals pain points",
    "High-value discovery question 3 that qualifies opportunities"
  ],
  "scenarioContext": "A detailed context paragraph for AI roleplay scenarios. Describe a realistic sales situation where the learner must use these techniques. Include: the buyer's role, industry, current challenges, and what outcome would constitute success."
}

REQUIREMENTS:
- subjectName: Identify the main subject from the document content
- trackName: Determine appropriate track based on content complexity and audience
- courseTitle: Create a descriptive course title
- lessonTitle: Create a specific, actionable lesson title
- theory: Extract 3-5 paragraphs covering methodology, principles, and key terminology
- knowledgeCheck: Generate exactly 3 multiple choice questions with 4 options each
- discoveryMastery: Generate exactly 3 high-value discovery questions
- scenarioContext: Create a rich, realistic scenario for AI roleplay practice

Return ONLY the JSON object, no additional text or markdown formatting.`;

export interface CustomLessonResult {
  success: boolean;
  lesson?: CustomLesson;
  error?: string;
}

export async function extractCustomLesson(documentText: string): Promise<CustomLessonResult> {
  if (!documentText || documentText.length < 50) {
    return {
      success: false,
      error: "Insufficient document text for extraction",
    };
  }

  try {
    const prompt = CUSTOM_LESSON_PROMPT.replace("{DOCUMENT_TEXT}", documentText);

    const completion = await openai.chat.completions.create({
      model: "gpt-4.1",
      messages: [
        {
          role: "system",
          content: "You are a precise curriculum architect specializing in sales training. You always return valid JSON only. Never include markdown formatting or code blocks.",
        },
        { role: "user", content: prompt },
      ],
      max_completion_tokens: 4000,
    });

    const responseText = completion.choices[0]?.message?.content || "";
    const cleanedResponse = responseText.replace(/```json\n?|\n?```/g, "").trim();
    const lesson = JSON.parse(cleanedResponse) as CustomLesson;

    // Validate and enrich the lesson
    const validatedLesson = validateCustomLesson(lesson);

    return {
      success: true,
      lesson: validatedLesson,
    };
  } catch (error) {
    console.error("CustomLesson extraction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown extraction error",
    };
  }
}

function validateCustomLesson(data: Partial<CustomLesson>): CustomLesson {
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
    scenarioContext: data.scenarioContext || "Draft: Needs Client Review - Create a realistic sales scenario for roleplay practice.",
  };
}

// Convert CustomLesson to database format
export function customLessonToExtractedData(lesson: CustomLesson): {
  theory?: string;
  knowledgeCheck?: Array<{ question: string; options: string[]; answer: string }>;
  discoveryMastery?: string[];
  scenarioContext?: string;
} {
  return {
    theory: lesson.theory,
    knowledgeCheck: lesson.knowledgeCheck,
    discoveryMastery: lesson.discoveryMastery,
    scenarioContext: lesson.scenarioContext,
  };
}
