export function capitalize(str: string): string {
  // BUG 1: lowercases instead of uppercasing
  return str.charAt(0).toLowerCase() + str.slice(1);
}

export function reverse(str: string): string {
  // BUG 2: splits by space instead of by character
  return str.split(' ').reverse().join(' ');
}

export function truncate(str: string, maxLen: number): string {
  if (str.length <= maxLen) {
    return str;
  }
  // BUG 3: off-by-three — should leave room for '...'
  return str.slice(0, maxLen) + '...';
}
