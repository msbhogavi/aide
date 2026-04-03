import { useState } from 'react';

interface Plan {
  diagnosis: string;
  approach: string;
  riskLevel: string;
  scope: string;
  affectedFiles: string[];
  checks: { command: string; description: string }[];
  steps: { description: string; type: string }[];
  warnings?: { code: string; message: string }[];
  scopeWarning?: string;
  revisionIndex?: number;
}

interface Props {
  plan: Plan;
  onApprove: () => void;
  onReject: () => void;
  onRevise: (constraint: string) => void;
}

export function PlanReview({ plan, onApprove, onReject, onRevise }: Props) {
  const [decided, setDecided] = useState(false);
  const [highRiskAck, setHighRiskAck] = useState(false);
  const [showRevise, setShowRevise] = useState(false);
  const [constraint, setConstraint] = useState('');

  const isHighRisk = plan.riskLevel === 'high';
  const hasAutomatedVerification = plan.checks.length > 0;
  const verificationBadgeClass = hasAutomatedVerification ? 'checks_defined' : 'no_checks';
  const verificationBadgeLabel = hasAutomatedVerification ? 'automated checks defined' : 'no automated verification';

  function handleApprove() {
    setDecided(true);
    onApprove();
  }

  function handleReject() {
    setDecided(true);
    onReject();
  }

  return (
    <div className="phase">
      <div className="phase-header">
        <h2>Plan Proposal</h2>
        {plan.revisionIndex && plan.revisionIndex > 1 && (
          <span className="badge revision">Plan v{plan.revisionIndex}</span>
        )}
        <span className={`badge ${plan.riskLevel}`}>{plan.riskLevel} risk</span>
        <span className={`badge ${verificationBadgeClass}`}>{verificationBadgeLabel}</span>
        <span className="badge scope">{plan.scope}</span>
      </div>
      <div className="phase-body">

        {plan.scopeWarning && (
          <div className="scope-warning">
            <strong>Scope concern:</strong> {plan.scopeWarning}
          </div>
        )}

        {plan.warnings && plan.warnings.length > 0 && (
          <div className="warnings">
            {plan.warnings.map((w, i) => (
              <p key={i}>{w.message}</p>
            ))}
          </div>
        )}

        <div className="plan-section">
          <h3>Diagnosis</h3>
          <p>{plan.diagnosis}</p>
        </div>

        <div className="plan-section">
          <h3>Approach</h3>
          <p>{plan.approach}</p>
        </div>

        <div className="plan-section">
          <h3>Files to change</h3>
          <ul className="file-list">
            {plan.affectedFiles.map(f => <li key={f}>{f}</li>)}
          </ul>
        </div>

        {plan.checks.length > 0 && (
          <div className="plan-section">
            <h3>Verification</h3>
            {plan.checks.map((c, i) => (
              <p key={i} style={{ fontFamily: 'var(--mono)', fontSize: 13 }}>
                $ {c.command} <span style={{ color: 'var(--text-muted)' }}>({c.description})</span>
              </p>
            ))}
          </div>
        )}

        <div className="plan-section">
          <h3>Steps</h3>
          <ol className="step-list">
            {plan.steps.map((s, i) => (
              <li key={i}>
                <span className="step-type">{s.type}</span>
                <span>{s.description}</span>
              </li>
            ))}
          </ol>
        </div>

        {!decided && (
          <>
            {isHighRisk && (
              <div className="high-risk-gate">
                <label className="ack-label">
                  <input
                    type="checkbox"
                    checked={highRiskAck}
                    onChange={e => setHighRiskAck(e.target.checked)}
                  />
                  <span>
                    {plan.checks.length === 0
                      ? 'I have reviewed the plan and understand this change has no automated verification. I accept the risk.'
                      : 'I have reviewed the plan and understand the elevated risk level. I want to proceed.'}
                  </span>
                </label>
              </div>
            )}
            {showRevise && (
              <div className="revise-input">
                <label className="form-label-sm" htmlFor="revise-constraint">Constraint for re-planning</label>
                <textarea
                  id="revise-constraint"
                  value={constraint}
                  onChange={e => setConstraint(e.target.value)}
                  placeholder="e.g., 'Only modify files in src/api/', 'Add tests for the change', 'Don't touch the auth module'"
                  rows={3}
                />
                <div className="btn-row">
                  <button
                    className="btn primary"
                    onClick={() => {
                      setDecided(true);
                      onRevise(constraint.trim());
                      setShowRevise(false);
                      setConstraint('');
                    }}
                    disabled={!constraint.trim()}
                  >
                    Submit constraint
                  </button>
                  <button className="btn" onClick={() => setShowRevise(false)}>Cancel</button>
                </div>
              </div>
            )}
            <div className="btn-row">
              {isHighRisk ? (
                <button
                  className="btn high-risk-approve"
                  onClick={handleApprove}
                  disabled={!highRiskAck}
                >
                  Approve anyway
                </button>
              ) : (
                <button className="btn primary" onClick={handleApprove}>Approve</button>
              )}
              <button className="btn" onClick={() => setShowRevise(true)}>
                Revise with constraints
              </button>
              <button className="btn danger" onClick={handleReject}>Reject</button>
            </div>
          </>
        )}

        {decided && (
          <div className="loading-state" style={{ marginTop: 12 }}>
            <span className="spinner" /> Executing...
          </div>
        )}
      </div>
    </div>
  );
}
