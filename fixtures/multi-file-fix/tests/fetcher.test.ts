import { describe, it, expect } from 'vitest';
import { fetchWithRetry } from '../src/fetcher';

describe('fetchWithRetry', () => {
  it('succeeds on first try with no failures', () => {
    const result = fetchWithRetry('https://api.example.com', 0);
    expect(result.success).toBe(true);
    expect(result.attempts).toBe(1);
    expect(result.data).toBe('Response from https://api.example.com');
  });

  it('retries after transient failures', () => {
    const result = fetchWithRetry('https://api.example.com', 2);
    expect(result.success).toBe(true);
    expect(result.attempts).toBe(3);
  });

  it('fails after exhausting all retries', () => {
    const result = fetchWithRetry('https://api.example.com', 100);
    expect(result.success).toBe(false);
    expect(result.attempts).toBe(3);
  });
});
