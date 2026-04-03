import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { handleRequest } from './routes.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function resolveUIDistPath(): string {
  // From packages/cli/dist/server/ -> packages/ui/dist/
  return path.resolve(import.meta.dirname, '..', '..', '..', 'ui', 'dist');
}

function serveStatic(res: http.ServerResponse, filePath: string): boolean {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;

    const ext = path.extname(filePath);
    const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
    const content = fs.readFileSync(filePath);

    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache' });
    res.end(content);
    return true;
  } catch {
    return false;
  }
}

export function createServer(port: number = 7400): http.Server {
  const uiDist = resolveUIDistPath();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

    if (url.pathname.startsWith('/api/')) {
      try {
        await handleRequest(req, res);
        if (!res.writableEnded && !res.headersSent) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Not found' }));
        }
      } catch (err) {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Internal server error' }));
        }
      }
      return;
    }

    let filePath = path.join(uiDist, url.pathname === '/' ? 'index.html' : url.pathname);
    if (serveStatic(res, filePath)) return;

    filePath = path.join(uiDist, 'index.html');
    if (serveStatic(res, filePath)) return;

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Steward UI running at http://localhost:${port}`);
  });

  return server;
}
