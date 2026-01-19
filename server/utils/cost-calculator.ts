// AI Cost Calculator Utility
// Based on OpenAI GPT-4o pricing as of 2024
// Input: $2.50 per 1M tokens, Output: $10.00 per 1M tokens

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
}

export interface CostCalculation {
  inputCost: number;
  outputCost: number;
  totalCost: number;
}

// Pricing per 1 million tokens (in USD)
const PRICING = {
  'gpt-4o': {
    input: 2.50,  // $2.50 per 1M input tokens
    output: 10.00, // $10.00 per 1M output tokens
  },
  'gpt-4o-mini': {
    input: 0.15,  // $0.15 per 1M input tokens
    output: 0.60, // $0.60 per 1M output tokens
  },
  'gpt-4-turbo': {
    input: 10.00,
    output: 30.00,
  },
  'gpt-3.5-turbo': {
    input: 0.50,
    output: 1.50,
  },
} as const;

type ModelName = keyof typeof PRICING;

export function calculateLLMCost(
  usage: TokenUsage,
  model: string = 'gpt-4o'
): CostCalculation {
  const modelPricing = PRICING[model as ModelName] || PRICING['gpt-4o'];
  
  const inputCost = (usage.promptTokens / 1_000_000) * modelPricing.input;
  const outputCost = (usage.completionTokens / 1_000_000) * modelPricing.output;
  const totalCost = inputCost + outputCost;

  return {
    inputCost: Math.round(inputCost * 1000000) / 1000000, // Round to 6 decimal places
    outputCost: Math.round(outputCost * 1000000) / 1000000,
    totalCost: Math.round(totalCost * 1000000) / 1000000,
  };
}

export function formatCost(cost: number): string {
  if (cost < 0.01) {
    return `$${(cost * 100).toFixed(4)}¢`;
  }
  return `$${cost.toFixed(4)}`;
}
