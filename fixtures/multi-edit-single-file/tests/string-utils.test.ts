import { describe, it, expect } from 'vitest';
import { capitalize, reverse, truncate } from '../src/string-utils';

describe('capitalize', () => {
  it('uppercases first letter', () => {
    expect(capitalize('hello')).toBe('Hello');
  });

  it('handles already capitalized', () => {
    expect(capitalize('World')).toBe('World');
  });
});

describe('reverse', () => {
  it('reverses a string', () => {
    expect(reverse('abc')).toBe('cba');
  });

  it('handles single char', () => {
    expect(reverse('x')).toBe('x');
  });
});

describe('truncate', () => {
  it('does not truncate short strings', () => {
    expect(truncate('hi', 10)).toBe('hi');
  });

  it('truncates with ellipsis within maxLen', () => {
    expect(truncate('hello world', 8)).toBe('hello...');
  });
});
