export interface User {
  id: string;
  name: string;
  email: string;
}

const users: User[] = [
  { id: '1', name: 'Alice', email: 'alice@example.com' },
  { id: '2', name: 'Bob', email: 'bob@example.com' },
];

export function getUserById(id: string): User | undefined {
  return users.find(u => u.id === id);
}

export function getUserEmail(id: string): string {
  const user = getUserById(id);
  // BUG: no null check — crashes with TypeError on missing user
  return user!.email.toUpperCase();
}

export function formatUserSummary(id: string): string {
  const user = getUserById(id);
  // BUG: same pattern — crashes on missing user
  return `${user!.name} <${user!.email}>`;
}
