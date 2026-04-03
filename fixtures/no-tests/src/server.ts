import { loadConfig, validateConfig } from './config.js';

export function startServer(): void {
  const config = loadConfig();
  const errors = validateConfig(config);

  if (errors.length > 0) {
    console.error('Configuration errors:', errors);
    process.exit(1);
  }

  console.log(`Starting server on ${config.host}:${config.port}`);
}
