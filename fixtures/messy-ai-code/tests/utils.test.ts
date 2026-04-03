import { describe, it, expect } from 'vitest';
import { processData, formatUserName, calculateDiscount } from '../src/utils.js';

describe('processData', () => {
  it('filters and converts mixed data', () => {
    const result = processData(['hello', 42, null, '', '  ', { a: 1 }, [], undefined]);
    expect(result).toEqual(['hello', '42', '{"a":1}']);
  });

  it('handles empty array', () => {
    expect(processData([])).toEqual([]);
  });
});

describe('formatUserName', () => {
  it('formats full name', () => {
    expect(formatUserName('John', 'Doe', 'M')).toBe('John M Doe');
  });

  it('formats without middle name', () => {
    expect(formatUserName('Jane', 'Smith')).toBe('Jane Smith');
  });
});

describe('calculateDiscount', () => {
  it('calculates 20% off $100', () => {
    expect(calculateDiscount(100, 20)).toBe(80);
  });

  it('handles negative price', () => {
    expect(calculateDiscount(-50, 10)).toBe(0);
  });

  it('handles discount over 100%', () => {
    expect(calculateDiscount(100, 150)).toBe(0);
  });
});
