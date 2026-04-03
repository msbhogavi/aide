import { useState, useCallback, useRef } from 'react';
import { createTask, submitDecision, subscribeToEvents } from './api';
import { TaskIntake } from './views/TaskIntake';
import { PlanReview } from './views/PlanReview';
import { ExecutionProgress } from './views/ExecutionProgress';
import { ReviewDecision } from './views/ReviewDecision';
import { ReadOnlyAnswer } from './views/ReadOnlyAnswer';

type Phase = 'intake' | 'planning' | 'plan_review' | 'executing' | 'review' | 'complete';

interface CompletionResult {
  status: string;
  summary: string;
  testStatus?: string;
  completionReason?: string;
  refusal?: { code: string; message: string; signals?: string[] };
  readOnlyResponse?: {
    answer: string;
    referencedFiles: string[];
    confidence: 'high' | 'medium' | 'low';
  };
}

type ResultClass = 'success' | 'unverified' | 'tests_failed' | 'rolled_back' | 'stopped' | 'refused' | 'read_only' | 'failure';

function classifyResult(r: CompletionResult): ResultClass {
  switch (r.completionReason) {
    case 'accepted_verified': return 'success';
    case 'accepted_unverified': return 'unverified';
    case 'accepted_tests_failed': return 'tests_failed';
    case 'rolled_back': return 'rolled_back';
    case 'stopped_by_user': return 'stopped';
    case 'engine_refused': return 'refused';
    case 'read_only_not_supported': return 'read_only';
    case 'read_only_answered': return 'read_only';
    case 'read_only_untrusted': return 'refused';
    case 'plan_revision_limit': return 'stopped';
    case 'plan_rejected':
    case 'plan_failed':
    case 'execution_failed':
    default: return 'failure';
  }
}

function formatResultBanner(result: CompletionResult, resultClass: ResultClass): string {
  if (resultClass === 'unverified') {
    return `${result.summary} — changes applied but not verified by tests`;
  }
  if (resultClass === 'tests_failed') {
    return `${result.summary} — tests ran and failed; review changes carefully`;
  }
  if (resultClass === 'rolled_back') {
    return `${result.summary} — repository restored to its previous state`;
  }
  return result.summary;
}

export function App() {
  const [phase, setPhase] = useState<Phase>('intake');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [plan, setPlan] = useState<any>(null);
  const [steps, setSteps] = useState<any[]>([]);
  const [checkpoints, setCheckpoints] = useState<any[]>([]);
  const [review, setReview] = useState<any>(null);
  const [result, setResult] = useState<CompletionResult | null>(null);
  const [errors, setErrors] = useState<any[]>([]);
  const [readOnlyNotice, setReadOnlyNotice] = useState<string | null>(null);
  const [readOnlyResponse, setReadOnlyResponse] = useState<CompletionResult['readOnlyResponse'] | null>(null);
  const [lastRepoPath, setLastRepoPath] = useState<string | undefined>();
  const [lastTask, setLastTask] = useState<string | undefined>();
  const [lastConstraints, setLastConstraints] = useState<string[] | undefined>();
  const esRef = useRef<EventSource | null>(null);

  const handleTaskSubmit = useCallback(async (repoPath: string, taskDescription: string, constraints: string[]) => {
    setLastRepoPath(repoPath);
    setLastTask(taskDescription);
    setLastConstraints(constraints);
    setPhase('planning');
    setSteps([]);
    setCheckpoints([]);
    setErrors([]);
    setPlan(null);
    setReview(null);
    setResult(null);
    setReadOnlyNotice(null);
    setReadOnlyResponse(null);

    const id = await createTask(repoPath, taskDescription, constraints);
    setSessionId(id);

    const es = subscribeToEvents(id, {
      onPlanReady(p) {
        setPlan(p);
        setPhase('plan_review');
      },
      onStepComplete(step) {
        setSteps(prev => {
          const idx = prev.findIndex(s => s.id === step.id);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = step;
            return next;
          }
          return [...prev, step];
        });
        if (phase !== 'executing') setPhase('executing');
      },
      onCheckpoint(cp) {
        setCheckpoints(prev => [...prev, cp]);
      },
      onReviewReady(r) {
        setReview(r);
        setPhase('review');
      },
      onReadOnlyResponse(response) {
        setReadOnlyResponse(response);
      },
      onError(err) {
        setErrors(prev => [...prev, err]);
      },
      onTaskComplete(r) {
        if (r.completionReason === 'read_only_not_supported') {
          setReadOnlyNotice(r.summary);
          setPhase('intake');
          es.close();
          return;
        }
        setResult(r);
        setPhase('complete');
        es.close();
      },
    });

    esRef.current = es;
  }, []);

  const handlePlanApprove = useCallback(() => {
    if (sessionId) {
      submitDecision(sessionId, 'approve');
      setPhase('executing');
    }
  }, [sessionId]);

  const handlePlanReject = useCallback(() => {
    if (sessionId) {
      submitDecision(sessionId, 'reject');
    }
  }, [sessionId]);

  const handlePlanRevise = useCallback((constraint: string) => {
    if (sessionId) {
      submitDecision(sessionId, { revise: constraint });
      setPhase('planning');
    }
  }, [sessionId]);

  const handleAccept = useCallback(() => {
    if (sessionId) submitDecision(sessionId, 'accept');
  }, [sessionId]);

  const handleRollback = useCallback((checkpointIndex: string) => {
    if (sessionId) submitDecision(sessionId, { rollback: checkpointIndex });
  }, [sessionId]);

  const handleStop = useCallback(() => {
    if (sessionId) submitDecision(sessionId, 'stop');
  }, [sessionId]);

  const handleNewTask = useCallback(() => {
    esRef.current?.close();
    setPhase('intake');
    setSessionId(null);
    setPlan(null);
    setSteps([]);
    setCheckpoints([]);
    setReview(null);
    setResult(null);
    setErrors([]);
    setReadOnlyNotice(null);
    setReadOnlyResponse(null);
    setLastRepoPath(undefined);
    setLastTask(undefined);
    setLastConstraints(undefined);
  }, []);

  const resultClass = result ? classifyResult(result) : null;

  return (
    <div className="app">
      <div className="app-header">
        <h1>Steward</h1>
        <p>Governed AI task runner</p>
      </div>

      {phase === 'intake' && readOnlyNotice && (
        <div className="result-banner read_only">
          {'\u2139'} {readOnlyNotice}
        </div>
      )}

      {phase === 'intake' && (
        <TaskIntake
          onSubmit={handleTaskSubmit}
          initialRepoPath={readOnlyNotice ? lastRepoPath : undefined}
          initialTask={readOnlyNotice ? lastTask : undefined}
          initialConstraints={readOnlyNotice ? lastConstraints : undefined}
        />
      )}

      {phase === 'planning' && (
        <div className="phase">
          <div className="phase-header">
            <h2>Working</h2>
          </div>
          <div className="phase-body">
            <div className="loading-state">
              <span className="spinner" /> Scanning repo and analyzing task...
            </div>
          </div>
        </div>
      )}

      {phase === 'plan_review' && plan && (
        <PlanReview
          plan={plan}
          onApprove={handlePlanApprove}
          onReject={handlePlanReject}
          onRevise={handlePlanRevise}
        />
      )}

      {(phase === 'executing' || phase === 'review' || phase === 'complete') && (
        <ExecutionProgress
          steps={steps}
          checkpoints={checkpoints}
          collapsed={phase === 'review' || phase === 'complete'}
        />
      )}

      {phase === 'review' && review && (
        <ReviewDecision
          review={review}
          onAccept={handleAccept}
          onRollback={handleRollback}
          onStop={handleStop}
        />
      )}

      {phase === 'complete' && result && resultClass === 'read_only' && (readOnlyResponse || result.readOnlyResponse) && (
        <ReadOnlyAnswer
          response={readOnlyResponse ?? result.readOnlyResponse!}
          onNewTask={handleNewTask}
        />
      )}

      {phase === 'complete' && result && resultClass !== 'read_only' && (
        <>
          <div className={`result-banner ${resultClass}`}>
            {resultClass === 'success' && '\u2713 '}
            {resultClass === 'unverified' && '\u26A0 '}
            {resultClass === 'tests_failed' && '\u2717 '}
            {resultClass === 'rolled_back' && '\u21BA '}
            {resultClass === 'stopped' && '\u23F9 '}
            {resultClass === 'refused' && '\u26D4 '}
            {resultClass === 'failure' && '\u2717 '}
            {formatResultBanner(result, resultClass!)}
          </div>
          {resultClass === 'refused' && result.refusal?.signals && result.refusal.signals.length > 0 && (
            <div className="refusal-detail">
              <ul>
                {result.refusal.signals.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          )}
          <div className="btn-row">
            <button className="btn primary" onClick={handleNewTask}>
              {resultClass === 'refused' ? 'Narrow scope & retry' : 'New Task'}
            </button>
          </div>
        </>
      )}

      {errors.length > 0 && (
        <div style={{ marginTop: 16 }}>
          {errors.map((err, i) => (
            <div key={i} className={`result-banner failure`} style={{ marginBottom: 8 }}>
              {err.recoverable ? 'Warning' : 'Error'} ({err.phase}): {err.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
