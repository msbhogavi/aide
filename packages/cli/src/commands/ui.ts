import { createServer } from '../server/index.js';

export async function commandUI(args: string[]): Promise<void> {
  let port = 7400;
  const portIdx = args.indexOf('--port');
  if (portIdx !== -1 && args[portIdx + 1]) {
    port = parseInt(args[portIdx + 1], 10);
  }

  const server = createServer(port);
  const url = `http://localhost:${port}`;

  setTimeout(async () => {
    try {
      const { exec } = await import('node:child_process');
      const platform = process.platform;
      const cmd = platform === 'darwin' ? 'open'
        : platform === 'win32' ? 'start'
        : 'xdg-open';
      exec(`${cmd} ${url}`);
    } catch {
      // if browser launch fails, the URL is already printed
    }
  }, 500);

  await new Promise<void>((resolve) => {
    process.on('SIGINT', () => {
      console.log('\nShutting down Steward UI...');
      server.close(() => resolve());
    });
    process.on('SIGTERM', () => {
      server.close(() => resolve());
    });
  });
}
