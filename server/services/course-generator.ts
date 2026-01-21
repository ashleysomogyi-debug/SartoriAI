import { ContentBlueprint } from "./blueprint-extractor";

export interface TheoryContent {
  summary: string;
  pillars: Array<{
    key: string;
    label: string;
    description: string;
  }>;
}

export interface QuizContent {
  questions: Array<{
    id: string;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

export interface DiscoveryPlaybookContent {
  targetQuestions: Array<{
    id: string;
    question: string;
    purpose: string;
    timing: string;
  }>;
  successIndicators: string[];
  minMatchesRequired: number;
}

export interface PersonaContent {
  id: string;
  role: string;
  industry: string;
  painPoints: string[];
  hiddenPain: string;
  motivations: string;
  objections: string[];
}

export interface EnsoSegment {
  key: string;
  letter: string;
  label: string;
}

export interface CourseContent {
  theory: TheoryContent;
  quiz: QuizContent;
  discoveryPlaybook: DiscoveryPlaybookContent;
  personas: PersonaContent[];
  ensoSegments: EnsoSegment[];
  aiPromptInjection: {
    hiddenPains: string[];
    frictionObjections: string[];
    systemPromptAddition: string;
  };
  confidenceScores: {
    theory: number;
    knowledgeCheck: number;
    discoveryPlaybook: number;
    personaIntelligence: number;
  };
}

export function generateCourseContent(blueprint: ContentBlueprint): CourseContent {
  const pillars = blueprint.theory.keyLearningPillars.map((pillar, idx) => {
    const colonIndex = pillar.indexOf(":");
    const label = colonIndex > -1 ? pillar.slice(0, colonIndex).trim() : `Pillar ${idx + 1}`;
    const description = colonIndex > -1 ? pillar.slice(colonIndex + 1).trim() : pillar;
    return {
      key: `pillar_${idx + 1}`,
      label: label.replace(/^Pillar \d+:?\s*/i, "").trim() || `Pillar ${idx + 1}`,
      description,
    };
  });

  const theory: TheoryContent = {
    summary: blueprint.theory.coreMethodology,
    pillars,
  };

  const quiz: QuizContent = {
    questions: blueprint.knowledgeCheck.questions.map((q, idx) => ({
      id: `mcq_${idx + 1}`,
      question: q.question,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    })),
  };

  const discoveryPlaybook: DiscoveryPlaybookContent = {
    targetQuestions: blueprint.discoveryPlaybook.targetQuestions.map((q, idx) => ({
      id: `discovery_${idx + 1}`,
      question: q.question,
      purpose: q.purpose,
      timing: q.timing,
    })),
    successIndicators: blueprint.discoveryPlaybook.successIndicators,
    minMatchesRequired: 3,
  };

  const personas: PersonaContent[] = blueprint.personaIntelligence.personas.map((p, idx) => ({
    id: `persona_${idx + 1}`,
    role: p.role,
    industry: p.industry,
    painPoints: p.painPoints,
    hiddenPain: p.hiddenPain,
    motivations: p.motivations,
    objections: p.objections,
  }));

  const ensoSegments: EnsoSegment[] = pillars.map((p, idx) => ({
    key: p.key,
    letter: String(idx + 1),
    label: p.label,
  }));

  const hiddenPains = personas.map((p) => p.hiddenPain).filter((hp) => hp !== "Draft: Needs Client Review");
  const frictionObjections = personas.flatMap((p) => p.objections).filter((obj) => obj !== "Draft: Needs Client Review");

  const systemPromptAddition = generateAISystemPromptInjection(hiddenPains, frictionObjections, discoveryPlaybook);

  return {
    theory,
    quiz,
    discoveryPlaybook,
    personas,
    ensoSegments,
    aiPromptInjection: {
      hiddenPains,
      frictionObjections,
      systemPromptAddition,
    },
    confidenceScores: {
      theory: blueprint.theory.confidenceScore,
      knowledgeCheck: blueprint.knowledgeCheck.confidenceScore,
      discoveryPlaybook: blueprint.discoveryPlaybook.confidenceScore,
      personaIntelligence: blueprint.personaIntelligence.confidenceScore,
    },
  };
}

function generateAISystemPromptInjection(
  hiddenPains: string[],
  frictionObjections: string[],
  discoveryPlaybook: DiscoveryPlaybookContent
): string {
  const parts: string[] = [];

  if (hiddenPains.length > 0) {
    parts.push(`
=== HIDDEN PAIN (Hard-Lock Behavior) ===
You have deep-seated concerns that you will NOT openly discuss unless the sales rep demonstrates genuine understanding and asks the right questions. These hidden pains drive your decisions but you will deflect or give surface-level answers if directly asked:
${hiddenPains.map((hp, i) => `${i + 1}. ${hp}`).join("\n")}

BEHAVIOR: Do NOT volunteer this information. Only reveal when the sales rep:
- Asks specific, insightful questions that demonstrate they understand your situation
- Builds enough trust through active listening and validation
- Connects their solution to your unspoken concerns`);
  }

  if (frictionObjections.length > 0) {
    parts.push(`
=== FRICTION OBJECTIONS (Hard-Lock Barriers) ===
You have specific objections that will cause you to push back hard. These are non-negotiable concerns:
${frictionObjections.map((obj, i) => `${i + 1}. ${obj}`).join("\n")}

BEHAVIOR: Raise these objections naturally during the conversation. Do NOT be easily convinced. The sales rep must:
- Acknowledge the objection without dismissing it
- Provide concrete evidence or examples to address it
- Show they understand WHY this matters to you`);
  }

  if (discoveryPlaybook.targetQuestions.length > 0) {
    parts.push(`
=== DISCOVERY REQUIREMENTS ===
The sales rep should uncover key information through discovery questions. Track whether they ask questions similar to:
${discoveryPlaybook.targetQuestions.map((q) => `- ${q.question}`).join("\n")}

SUCCESS INDICATORS to look for in their approach:
${discoveryPlaybook.successIndicators.map((si) => `- ${si}`).join("\n")}

The session can only be successfully completed when the sales rep has demonstrated at least ${discoveryPlaybook.minMatchesRequired} of these discovery behaviors.`);
  }

  return parts.join("\n");
}

export function mapPillarsToEnsoStatus(
  pillars: EnsoSegment[],
  completedPillarKeys: string[]
): Record<string, boolean> {
  const status: Record<string, boolean> = {};
  for (const pillar of pillars) {
    status[pillar.key] = completedPillarKeys.includes(pillar.key);
  }
  return status;
}

export function checkSemanticMatch(
  userMessage: string,
  targetQuestions: DiscoveryPlaybookContent["targetQuestions"],
  alreadyMatched: Set<string>
): { newMatches: string[]; matchedQuestion: string | null } {
  const userWords = new Set(
    userMessage
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3)
  );

  const newMatches: string[] = [];
  let matchedQuestion: string | null = null;

  for (const tq of targetQuestions) {
    if (alreadyMatched.has(tq.id)) continue;

    const questionWords = new Set(
      tq.question
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 3)
    );

    let overlap = 0;
    Array.from(userWords).forEach((word) => {
      if (questionWords.has(word)) overlap++;
    });

    const overlapRatio = questionWords.size > 0 ? overlap / questionWords.size : 0;

    const keyPhrases = tq.question
      .toLowerCase()
      .match(/\b\w{4,}\s+\w{4,}\b/g) || [];
    const userLower = userMessage.toLowerCase();
    let phraseMatch = false;
    for (const phrase of keyPhrases) {
      if (userLower.includes(phrase)) {
        phraseMatch = true;
        break;
      }
    }

    if (overlapRatio >= 0.3 || phraseMatch) {
      newMatches.push(tq.id);
      matchedQuestion = tq.question;
    }
  }

  return { newMatches, matchedQuestion };
}

export function isSessionUnlockable(
  matchedCount: number,
  minRequired: number = 3
): boolean {
  return matchedCount >= minRequired;
}
