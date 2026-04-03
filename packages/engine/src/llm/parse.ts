export function extractJSON(content: string): unknown {
  const trimmed = content.trim();

  try {
    return JSON.parse(trimmed);
  } catch {
    // fall through
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*\n?([\s\S]*?)```/);
  if (fenceMatch) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch {
      // fall through
    }
  }

  const braceStart = trimmed.indexOf('{');
  const braceEnd = trimmed.lastIndexOf('}');
  if (braceStart !== -1 && braceEnd > braceStart) {
    try {
      return JSON.parse(trimmed.slice(braceStart, braceEnd + 1));
    } catch {
      // fall through
    }
  }

  throw new Error(
    `Could not extract valid JSON from LLM response. First 200 chars: ${trimmed.slice(0, 200)}`,
  );
}

export function isRetryableError(err: Error): boolean {
  const msg = err.message.toLowerCase();
  return msg.includes('json') || msg.includes('parse') || msg.includes('zod')
    || msg.includes('rejected by validation');
}
