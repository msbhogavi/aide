import { useState } from 'react';

interface Checkpoint {
  index: number;
  summary: string;
}

interface Review {
  diff: string;
  rationale: string;
  testStatus: string;
  changedFiles: string[];
  checkpoints: Checkpoint[];
}

interface Props {
  review: Review;
  onAccept: () => void;
  onRollback: (checkpointIndex: string) => void;
  onStop: () => void;
}

function DiffViewer({ diff }: { diff: string }) {
  const lines = diff.split('\n');
  return (
    <div className="diff-viewer">
      {lines.map((line, i) => {
        let cls = '';
        if (line.startsWith('+++') || line.startsWith('---')) cls = 'diff-header';
        else if (line.startsWith('+')) cls = 'diff-add';
        else if (line.startsWith('-')) cls = 'diff-del';
        else if (line.startsWith('@@')) cls = 'diff-range';
        else if (line.startsWith('diff ')) cls = 'diff-header';
        return <div key={i} className={cls}>{line || ' '}</div>;
      })}
    </div>
  );
}

export function ReviewDecision({ review, onAccept, onRollback, onStop }: Props) {
  const [confirmRollback, setConfirmRollback] = useState(false);
  const [decided, setDecided] = useState(false);

  function handleAccept() {
    setDecided(true);
    onAccept();
  }

  function handleRollback() {
    setDecided(true);
    onRollback('0');
  }

  function handleStop() {
    setDecided(true);
    onStop();
  }

  const testBadge = review.testStatus === 'pass' ? 'pass'
    : review.testStatus === 'fail' ? 'fail'
    : 'not_run';

  const testLabel = review.testStatus === 'pass' ? 'tests passed'
    : review.testStatus === 'fail' ? 'tests failed'
    : 'not verified by tests';

  return (
    <div className="phase">
      <div className="phase-header">
        <h2>Review</h2>
        <span className={`badge ${testBadge}`}>
          {testLabel}
        </span>
      </div>
      <div className="phase-body">
        <div className="plan-section">
          <h3>Changed files</h3>
          <ul className="file-list">
            {review.changedFiles.map(f => <li key={f}>{f}</li>)}
          </ul>
        </div>

        <div className="plan-section">
          <h3>Diff</h3>
          <DiffViewer diff={review.diff} />
        </div>

        <details className="plan-section rationale-section">
          <summary className="section-label">Rationale</summary>
          <p style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>{review.rationale}</p>
        </details>

        <div className="plan-section">
          <h3>Checkpoints</h3>
          <div className="timeline" style={{ paddingLeft: 16 }}>
            {review.checkpoints.map(cp => (
              <div key={cp.index} className="timeline-item" style={{ padding: '4px 0' }}>
                <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--mono)', fontSize: 12 }}>
                  [{cp.index}]
                </span>{' '}
                {cp.summary}
              </div>
            ))}
          </div>
        </div>

        {!decided && (
          <>
            {confirmRollback ? (
              <div style={{
                padding: 12,
                background: 'var(--yellow-bg)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid rgba(210, 153, 34, 0.2)',
                marginTop: 12,
              }}>
                <p style={{ fontSize: 14, marginBottom: 10 }}>
                  Reset to <strong>checkpoint #0</strong>: {review.checkpoints[0]?.summary ?? 'initial state'}.
                  All changes will be discarded.
                </p>
                <div className="btn-row">
                  <button className="btn danger" onClick={handleRollback}>
                    Confirm rollback
                  </button>
                  <button className="btn" onClick={() => setConfirmRollback(false)}>Cancel</button>
                </div>
              </div>
            ) : (
              <div className="btn-row">
                <button className="btn primary" onClick={handleAccept}>Accept</button>
                <button className="btn warning" onClick={() => setConfirmRollback(true)}>Roll back</button>
                <button className="btn danger" onClick={handleStop}>Stop</button>
              </div>
            )}
          </>
        )}

        {decided && (
          <div className="loading-state" style={{ marginTop: 12 }}>
            <span className="spinner" /> Processing decision...
          </div>
        )}
      </div>
    </div>
  );
}
