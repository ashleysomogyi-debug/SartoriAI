const PII_PATTERNS = [
  { pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, replacement: "[EMAIL_REDACTED]" },
  { pattern: /\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g, replacement: "[PHONE_REDACTED]" },
  { pattern: /\b\d{3}[-]?\d{2}[-]?\d{4}\b/g, replacement: "[SSN_REDACTED]" },
  { pattern: /\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/g, replacement: "[CARD_REDACTED]" },
  { pattern: /\b\d{4}[-\s]?\d{6}[-\s]?\d{5}\b/g, replacement: "[CARD_REDACTED]" },
  { pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, replacement: "[IP_REDACTED]" },
  { pattern: /\b[A-Z]{2}\d{2}[A-Z0-9]{4}\d{7}([A-Z0-9]?){0,16}\b/gi, replacement: "[IBAN_REDACTED]" },
  { pattern: /\b\d{5}(?:[-\s]\d{4})?\b/g, replacement: "[ZIP_REDACTED]" },
  { pattern: /\b(?:0?[1-9]|1[0-2])[-\/](?:0?[1-9]|[12]\d|3[01])[-\/](?:19|20)?\d{2}\b/g, replacement: "[DATE_REDACTED]" },
];

const NAME_INDICATORS = [
  /(?:my name is|i am|this is|call me|i'm)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/gi,
  /(?:signed|regards|sincerely|best|thanks),?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/gi,
];

export function sanitizePII(text: string): string {
  if (!text || typeof text !== "string") {
    return text;
  }

  let sanitized = text;

  for (const { pattern, replacement } of PII_PATTERNS) {
    sanitized = sanitized.replace(pattern, replacement);
  }

  for (const namePattern of NAME_INDICATORS) {
    sanitized = sanitized.replace(namePattern, (match, name) => {
      return match.replace(name, "[NAME_REDACTED]");
    });
  }

  return sanitized;
}

export function sanitizeMessages(
  messages: Array<{ role: string; content: string }>
): Array<{ role: string; content: string }> {
  return messages.map((msg) => ({
    ...msg,
    content: sanitizePII(msg.content),
  }));
}

export function createSanitizedLog(data: Record<string, any>): Record<string, any> {
  const sanitized: Record<string, any> = {};
  
  for (const [key, value] of Object.entries(data)) {
    if (typeof value === "string") {
      sanitized[key] = sanitizePII(value);
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map(item => 
        typeof item === "string" ? sanitizePII(item) : 
        typeof item === "object" && item !== null ? createSanitizedLog(item) : item
      );
    } else if (typeof value === "object" && value !== null) {
      sanitized[key] = createSanitizedLog(value);
    } else {
      sanitized[key] = value;
    }
  }
  
  return sanitized;
}
