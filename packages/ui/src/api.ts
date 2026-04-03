const BASE = '';

export async function createTask(repoPath: string, taskDescription: string, constraints: string[] = []): Promise<string> {
  const res = await fetch(`${BASE}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repoPath, taskDescription, constraints }),
  });
  const data = await res.json();
  return data.sessionId;
}

export async function submitDecision(sessionId: string, decision: unknown): Promise<void> {
  await fetch(`${BASE}/api/tasks/${sessionId}/decide`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision }),
  });
}

export function subscribeToEvents(
  sessionId: string,
  handlers: {
    onPlanReady?: (plan: any) => void;
    onStepComplete?: (step: any) => void;
    onCheckpoint?: (checkpoint: any) => void;
    onReviewReady?: (review: any) => void;
    onReadOnlyResponse?: (response: any) => void;
    onError?: (error: any) => void;
    onTaskComplete?: (result: any) => void;
  },
): EventSource {
  const es = new EventSource(`${BASE}/api/tasks/${sessionId}/events`);

  es.addEventListener('plan_ready', (e) => handlers.onPlanReady?.(JSON.parse(e.data)));
  es.addEventListener('step_complete', (e) => handlers.onStepComplete?.(JSON.parse(e.data)));
  es.addEventListener('checkpoint', (e) => handlers.onCheckpoint?.(JSON.parse(e.data)));
  es.addEventListener('review_ready', (e) => handlers.onReviewReady?.(JSON.parse(e.data)));
  es.addEventListener('read_only_response', (e) => handlers.onReadOnlyResponse?.(JSON.parse(e.data)));
  es.addEventListener('error', (e) => {
    try { handlers.onError?.(JSON.parse((e as MessageEvent).data)); } catch { /* SSE native errors */ }
  });
  es.addEventListener('task_complete', (e) => handlers.onTaskComplete?.(JSON.parse(e.data)));

  return es;
}
