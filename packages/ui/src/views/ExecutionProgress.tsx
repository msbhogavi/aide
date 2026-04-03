interface Step {
  id: string;
  index: number;
  type: string;
  description: string;
  status: string;
  durationMs: number | null;
  route: string;
}

interface Checkpoint {
  id: string;
  index: number;
  summary: string;
  trigger: string;
  testStatus: string | null;
}

interface Props {
  steps: Step[];
  checkpoints: Checkpoint[];
  collapsed?: boolean;
}

export function ExecutionProgress({ steps, checkpoints, collapsed }: Props) {
  const items: { kind: 'step' | 'checkpoint'; data: Step | Checkpoint; order: number }[] = [];

  for (const cp of checkpoints) {
    items.push({ kind: 'checkpoint', data: cp, order: cp.index * 2 });
  }
  for (const s of steps) {
    items.push({ kind: 'step', data: s, order: s.index * 2 + 1 });
  }
  items.sort((a, b) => a.order - b.order);

  return (
    <div className={`phase ${collapsed ? 'collapsed' : ''}`}>
      <div className="phase-header">
        <h2>Execution</h2>
        {steps.length > 0 && steps.every(s => s.status === 'completed') && (
          <span className="badge pass">done</span>
        )}
        {steps.some(s => s.status === 'running') && (
          <span className="badge not_run">running</span>
        )}
      </div>
      {!collapsed && (
        <div className="phase-body">
          <div className="timeline">
            {items.map((item) => {
              if (item.kind === 'checkpoint') {
                const cp = item.data as Checkpoint;
                return (
                  <div key={`cp-${cp.id}`} className="timeline-item">
                    <div className="timeline-dot checkpoint">&#9670;</div>
                    <div className="timeline-content">{cp.summary}</div>
                    {cp.testStatus && (cp.testStatus !== 'not_run' || cp.trigger === 'final') && (
                      <div className="timeline-meta">
                        tests: <span className={`badge ${cp.testStatus === 'not_run' ? 'no_checks' : cp.testStatus}`}>
                          {cp.testStatus === 'not_run' ? 'not run' : cp.testStatus}
                        </span>
                      </div>
                    )}
                  </div>
                );
              }

              const step = item.data as Step;
              const dotClass = step.status === 'completed' ? 'completed'
                : step.status === 'failed' ? 'failed'
                : 'running';
              const icon = step.status === 'completed' ? '\u2713'
                : step.status === 'failed' ? '\u2717'
                : '\u2026';

              return (
                <div key={`step-${step.id}`} className="timeline-item">
                  <div className={`timeline-dot ${dotClass}`}>{icon}</div>
                  <div className="timeline-content">
                    <span className="step-type">{step.type}</span>{' '}
                    {step.description}
                  </div>
                  {step.durationMs != null && (
                    <div className="timeline-meta">
                      {step.durationMs}ms &middot; {step.route}
                    </div>
                  )}
                </div>
              );
            })}

            {items.length === 0 && (
              <div className="loading-state">
                <span className="spinner" /> Waiting for execution to begin...
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
