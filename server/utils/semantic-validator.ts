interface DiscoveryQuestion {
  question: string;
  purpose?: string;
  timing?: string;
}

interface ValidationResult {
  matched: number;
  required: number;
  total: number;
  canFinish: boolean;
  matchedQuestions: string[];
  remainingQuestions: string[];
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractKeywords(text: string): string[] {
  const stopWords = new Set([
    "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
    "have", "has", "had", "do", "does", "did", "will", "would", "could",
    "should", "may", "might", "must", "shall", "can", "need", "dare",
    "ought", "used", "to", "of", "in", "for", "on", "with", "at", "by",
    "from", "as", "into", "through", "during", "before", "after", "above",
    "below", "between", "under", "again", "further", "then", "once", "here",
    "there", "when", "where", "why", "how", "all", "each", "few", "more",
    "most", "other", "some", "such", "no", "nor", "not", "only", "own",
    "same", "so", "than", "too", "very", "just", "and", "but", "if", "or",
    "because", "until", "while", "although", "though", "after", "before",
    "what", "which", "who", "whom", "this", "that", "these", "those", "am",
    "your", "you", "we", "they", "their", "our", "my", "me", "him", "her",
    "its", "us", "them", "i", "he", "she", "it", "about", "tell", "know"
  ]);

  return normalizeText(text)
    .split(" ")
    .filter(word => word.length > 2 && !stopWords.has(word));
}

function calculateSimilarity(text1: string, text2: string): number {
  const keywords1 = new Set(extractKeywords(text1));
  const keywords2 = new Set(extractKeywords(text2));

  if (keywords1.size === 0 || keywords2.size === 0) return 0;

  let matchCount = 0;
  const keywords1Array = Array.from(keywords1);
  for (const word of keywords1Array) {
    if (keywords2.has(word)) {
      matchCount++;
    }
  }

  const jaccard = matchCount / (keywords1.size + keywords2.size - matchCount);

  const minSize = Math.min(keywords1.size, keywords2.size);
  const overlap = minSize > 0 ? matchCount / minSize : 0;

  return Math.max(jaccard, overlap * 0.8);
}

function checkPhraseMatch(userMessage: string, targetQuestion: string): boolean {
  const normalizedUser = normalizeText(userMessage);
  const normalizedTarget = normalizeText(targetQuestion);

  const keyPhrases = [
    "budget", "decision", "timeline", "process", "criteria",
    "stakeholder", "approval", "roi", "metrics", "success",
    "pain", "challenge", "problem", "goal", "objective",
    "competitor", "alternative", "current solution", "evaluation",
    "implementation", "support", "training", "pricing", "cost",
    "deadline", "urgency", "priority", "authority", "influence"
  ];

  for (const phrase of keyPhrases) {
    if (normalizedTarget.includes(phrase) && normalizedUser.includes(phrase)) {
      return true;
    }
  }

  return false;
}

export function validateDiscoveryQuestion(
  userMessage: string,
  discoveryQuestions: (string | DiscoveryQuestion)[]
): { isMatch: boolean; matchedQuestion: string | null; similarity: number } {
  const SIMILARITY_THRESHOLD = 0.35;

  for (const dq of discoveryQuestions) {
    const questionText = typeof dq === "string" ? dq : dq.question;

    const similarity = calculateSimilarity(userMessage, questionText);

    if (similarity >= SIMILARITY_THRESHOLD) {
      return { isMatch: true, matchedQuestion: questionText, similarity };
    }

    if (checkPhraseMatch(userMessage, questionText)) {
      return { isMatch: true, matchedQuestion: questionText, similarity: 0.4 };
    }
  }

  return { isMatch: false, matchedQuestion: null, similarity: 0 };
}

export function validateUserProgress(
  conversationHistory: string[],
  discoveryQuestions: (string | DiscoveryQuestion)[],
  minimumRequired: number = 3
): ValidationResult {
  const matchedQuestions: Set<string> = new Set();

  for (const message of conversationHistory) {
    const result = validateDiscoveryQuestion(message, discoveryQuestions);
    if (result.isMatch && result.matchedQuestion) {
      matchedQuestions.add(result.matchedQuestion);
    }
  }

  const allQuestions = discoveryQuestions.map(dq => 
    typeof dq === "string" ? dq : dq.question
  );
  const remainingQuestions = allQuestions.filter(q => !matchedQuestions.has(q));

  return {
    matched: matchedQuestions.size,
    required: minimumRequired,
    total: discoveryQuestions.length,
    canFinish: matchedQuestions.size >= minimumRequired,
    matchedQuestions: Array.from(matchedQuestions),
    remainingQuestions
  };
}

export function shouldMaintainSkepticBehavior(
  conversationHistory: string[],
  discoveryQuestions: (string | DiscoveryQuestion)[]
): boolean {
  const progress = validateUserProgress(conversationHistory, discoveryQuestions, 3);
  return !progress.canFinish;
}

export function getSkepticPromptModifier(
  matchedCount: number,
  requiredCount: number
): string {
  if (matchedCount === 0) {
    return "You are highly skeptical and dismissive. The user hasn't asked any meaningful discovery questions yet. Be guarded and give short, vague answers. Push back on their assumptions.";
  } else if (matchedCount < requiredCount) {
    return `You are warming up slightly but still skeptical. The user has asked ${matchedCount} good discovery questions but needs to ask ${requiredCount - matchedCount} more to earn your trust. Be somewhat more open but still guarded about key details.`;
  } else {
    return "You are now more open and engaged. The user has demonstrated genuine interest in understanding your needs. You can share more detailed information and be more collaborative.";
  }
}
