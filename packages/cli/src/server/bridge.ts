import type { ServerResponse } from 'node:http';
import { runTask } from '@steward/engine';
import type {
  EngineCallbacks,
  EngineOptions,
  Plan,
  PlanDecision,
  ReadOnlyResponse,
  ReviewDecision,
  ReviewSummary,
  Step,
  Checkpoint,
  TaskResult,
} from '@steward/shared';

export interface TaskSession {
  id: string;
  options: EngineOptions;
  sseClients: Set<ServerResponse>;
  pendingDecision: {
    type: 'plan' | 'review';
    resolve: (value: PlanDecision | ReviewDecision) => void;
  } | null;
  result: TaskResult | null;
  currentPlan: Plan | null;
  currentReview: ReviewSummary | null;
  currentReadOnlyResponse: ReadOnlyResponse | null;
  planRevisionCount: number;
}

const sessions = new Map<string, TaskSession>();

function broadcast(session: TaskSession, event: string, data: unknown): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of session.sseClients) {
    try {
      res.write(payload);
    } catch {
      session.sseClients.delete(res);
    }
  }
}

export function getSession(id: string): TaskSession | undefined {
  return sessions.get(id);
}

export function startTask(options: EngineOptions): string {
  const sessionId = crypto.randomUUID().slice(0, 8);

  const session: TaskSession = {
    id: sessionId,
    options,
    sseClients: new Set(),
    pendingDecision: null,
    result: null,
    currentPlan: null,
    currentReview: null,
    currentReadOnlyResponse: null,
    planRevisionCount: 0,
  };

  sessions.set(sessionId, session);

  const callbacks: EngineCallbacks = {
    async onPlanReady(plan: Plan): Promise<PlanDecision> {
      session.currentPlan = plan;
      session.planRevisionCount++;
      broadcast(session, 'plan_ready', {
        ...plan,
        revisionIndex: session.planRevisionCount,
      });
      return new Promise((resolve) => {
        session.pendingDecision = { type: 'plan', resolve: resolve as (v: PlanDecision | ReviewDecision) => void };
      });
    },

    onStepComplete(step: Step): void {
      broadcast(session, 'step_complete', step);
    },

    onCheckpoint(checkpoint: Checkpoint): void {
      broadcast(session, 'checkpoint', checkpoint);
    },

    async onReviewReady(review: ReviewSummary): Promise<ReviewDecision> {
      session.currentReview = review;
      broadcast(session, 'review_ready', review);
      return new Promise((resolve) => {
        session.pendingDecision = { type: 'review', resolve: resolve as (v: PlanDecision | ReviewDecision) => void };
      });
    },

    onError(error): void {
      broadcast(session, 'error', error);
    },

    onReadOnlyResponse(response: ReadOnlyResponse): void {
      session.currentReadOnlyResponse = response;
      broadcast(session, 'read_only_response', response);
    },
  };

  runTask(options, callbacks)
    .then((result) => {
      session.result = result;
      broadcast(session, 'task_complete', result);
    })
    .catch((err) => {
      const message = err instanceof Error ? err.message : String(err);
      session.result = {
        taskId: sessionId,
        status: 'failed',
        mode: 'change',
        plan: null,
        checkpoints: [],
        branch: null,
        summary: message,
        testStatus: null,
        completionReason: 'execution_failed',
      };
      broadcast(session, 'task_complete', session.result);
    });

  return sessionId;
}

export function submitDecision(
  sessionId: string,
  decision: PlanDecision | ReviewDecision,
): boolean {
  const session = sessions.get(sessionId);
  if (!session?.pendingDecision) return false;
  session.pendingDecision.resolve(decision);
  session.pendingDecision = null;
  return true;
}

export function addSSEClient(sessionId: string, res: ServerResponse): boolean {
  const session = sessions.get(sessionId);
  if (!session) return false;

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'Access-Control-Allow-Origin': '*',
  });
  res.write(`event: connected\ndata: ${JSON.stringify({ sessionId })}\n\n`);

  session.sseClients.add(res);

  res.on('close', () => {
    session.sseClients.delete(res);
  });

  if (session.currentPlan && session.pendingDecision?.type === 'plan') {
    res.write(`event: plan_ready\ndata: ${JSON.stringify({
      ...session.currentPlan,
      revisionIndex: session.planRevisionCount,
    })}\n\n`);
  }
  if (session.currentReview && session.pendingDecision?.type === 'review') {
    res.write(`event: review_ready\ndata: ${JSON.stringify(session.currentReview)}\n\n`);
  }
  if (session.currentReadOnlyResponse) {
    res.write(`event: read_only_response\ndata: ${JSON.stringify(session.currentReadOnlyResponse)}\n\n`);
  }
  if (session.result) {
    res.write(`event: task_complete\ndata: ${JSON.stringify(session.result)}\n\n`);
  }

  return true;
}
