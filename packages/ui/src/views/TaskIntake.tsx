import { useState } from 'react';

interface Props {
  onSubmit: (repoPath: string, taskDescription: string, constraints: string[]) => void;
  initialRepoPath?: string;
  initialTask?: string;
  initialConstraints?: string[];
}

export function TaskIntake({ onSubmit, initialRepoPath, initialTask, initialConstraints }: Props) {
  const [repoPath, setRepoPath] = useState(initialRepoPath ?? '');
  const [task, setTask] = useState(initialTask ?? '');
  const [constraint, setConstraint] = useState('');
  const [constraints, setConstraints] = useState<string[]>(initialConstraints ?? []);
  const [submitting, setSubmitting] = useState(false);

  function addConstraint() {
    const trimmed = constraint.trim();
    if (trimmed) {
      setConstraints(prev => [...prev, trimmed]);
      setConstraint('');
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!repoPath.trim() || !task.trim()) return;
    setSubmitting(true);
    onSubmit(repoPath.trim(), task.trim(), constraints);
  }

  return (
    <div className="phase">
      <div className="phase-header">
        <h2>New Task</h2>
      </div>
      <div className="phase-body">
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="repo">Repository path</label>
            <input
              id="repo"
              type="text"
              value={repoPath}
              onChange={e => setRepoPath(e.target.value)}
              placeholder="/path/to/repo"
              required
              autoFocus
            />
          </div>
          <div className="form-group">
            <label htmlFor="task">Task description</label>
            <textarea
              id="task"
              value={task}
              onChange={e => setTask(e.target.value)}
              placeholder="Fix the failing test in math.ts..."
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="constraint">Constraints (optional)</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="constraint"
                type="text"
                value={constraint}
                onChange={e => setConstraint(e.target.value)}
                placeholder="e.g. don't touch API surface"
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addConstraint(); } }}
              />
              <button type="button" className="btn" onClick={addConstraint}>Add</button>
            </div>
            {constraints.length > 0 && (
              <ul className="file-list" style={{ marginTop: 8 }}>
                {constraints.map((c, i) => (
                  <li key={i} style={{ color: 'var(--text)' }}>{c}</li>
                ))}
              </ul>
            )}
          </div>
          <div className="btn-row">
            <button type="submit" className="btn primary" disabled={submitting || !repoPath || !task}>
              {submitting ? <><span className="spinner" /> Starting...</> : 'Run Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
