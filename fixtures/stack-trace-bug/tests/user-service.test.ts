import { describe, it, expect } from 'vitest';
import { getUserById, getUserEmail, formatUserSummary } from '../src/user-service.js';

describe('getUserById', () => {
  it('returns user for valid id', () => {
    const user = getUserById('1');
    expect(user).toEqual({ id: '1', name: 'Alice', email: 'alice@example.com' });
  });

  it('returns undefined for missing id', () => {
    const user = getUserById('999');
    expect(user).toBeUndefined();
  });
});

describe('getUserEmail', () => {
  it('returns uppercased email for valid user', () => {
    expect(getUserEmail('1')).toBe('ALICE@EXAMPLE.COM');
  });

  it('returns empty string for missing user instead of crashing', () => {
    expect(getUserEmail('999')).toBe('');
  });
});

describe('formatUserSummary', () => {
  it('formats valid user', () => {
    expect(formatUserSummary('1')).toBe('Alice <alice@example.com>');
  });

  it('returns fallback for missing user instead of crashing', () => {
    expect(formatUserSummary('999')).toBe('Unknown user');
  });
});
