import type { IncomingMessage, ServerResponse } from 'node:http';
import { startTask, submitDecision, addSSEClient, getSession } from './bridge.js';

function json(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString()));
    req.on('error', reject);
  });
}

export async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const method = req.method ?? 'GET';
  const pathname = url.pathname;

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  if (method === 'POST' && pathname === '/api/tasks') {
    const body = JSON.parse(await readBody(req)) as {
      repoPath: string;
      taskDescription: string;
      constraints?: string[];
    };

    if (!body.repoPath || !body.taskDescription) {
      json(res, 400, { error: 'repoPath and taskDescription are required' });
      return;
    }

    const sessionId = startTask({
      repoPath: body.repoPath,
      taskDescription: body.taskDescription,
      constraints: body.constraints ?? [],
    });

    json(res, 201, { sessionId });
    return;
  }

  const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)\/events$/);
  if (method === 'GET' && taskMatch) {
    const sessionId = taskMatch[1];
    if (!addSSEClient(sessionId, res)) {
      json(res, 404, { error: 'Task not found' });
    }
    return;
  }

  const decideMatch = pathname.match(/^\/api\/tasks\/([^/]+)\/decide$/);
  if (method === 'POST' && decideMatch) {
    const sessionId = decideMatch[1];
    const body = JSON.parse(await readBody(req)) as { decision: unknown };

    if (!submitDecision(sessionId, body.decision as any)) {
      json(res, 400, { error: 'No pending decision or task not found' });
      return;
    }

    json(res, 200, { ok: true });
    return;
  }

  const stateMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
  if (method === 'GET' && stateMatch) {
    const session = getSession(stateMatch[1]);
    if (!session) {
      json(res, 404, { error: 'Task not found' });
      return;
    }
    json(res, 200, {
      id: session.id,
      result: session.result,
      hasPendingDecision: session.pendingDecision?.type ?? null,
      currentPlan: session.currentPlan,
      currentReview: session.currentReview,
    });
    return;
  }

  return undefined as any;
}
