export interface AppConfig {
  port: number;
  host: string;
  dbUrl: string;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

export function loadConfig(): AppConfig {
  return {
    port: parseInt(process.env['PORT'] || '3000', 10),
    host: process.env['HOST'] || '0.0.0.0',
    dbUrl: process.env['DATABASE_URL'] || 'sqlite://local.db',
    logLevel: (process.env['LOG_LEVEL'] as AppConfig['logLevel']) || 'info',
  };
}

export function validateConfig(config: AppConfig): string[] {
  const errors: string[] = [];
  if (config.port < 1 || config.port > 65535) {
    errors.push(`Invalid port: ${config.port}`);
  }
  if (!config.dbUrl) {
    errors.push('Database URL is required');
  }
  return errors;
}
