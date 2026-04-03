export interface AppConfig {
  port: number;
  host: string;
  maxRetries: number;
}

export function loadConfig(): AppConfig {
  return {
    port: 3000,
    host: 'localhost',
    // BUG: maxRetries should be 2 but is set to 0, causing the retry loop to never execute
    maxRetries: 0,
  };
}
