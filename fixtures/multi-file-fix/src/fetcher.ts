import { loadConfig } from './config.js';

export interface FetchResult {
  success: boolean;
  attempts: number;
  data: string | null;
}

export function fetchWithRetry(url: string, simulateFailures: number = 0): FetchResult {
  const config = loadConfig();
  let attempts = 0;
  let lastError: string | null = null;

  // BUG: uses < instead of <= so even when maxRetries > 0, it retries one fewer time than expected
  for (let i = 0; i < config.maxRetries; i++) {
    attempts++;
    if (attempts <= simulateFailures) {
      lastError = `Connection failed on attempt ${attempts}`;
      continue;
    }
    return { success: true, attempts, data: `Response from ${url}` };
  }

  return { success: false, attempts, data: null };
}
