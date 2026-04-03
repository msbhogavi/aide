const fs = require('fs');
const path = require('path');

for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf-8').split('\n')) {
  const t = line.trim();
  if (!t || t.startsWith('#') || !t.includes('=')) continue;
  const i = t.indexOf('=');
  const k = t.slice(0, i).trim(), v = t.slice(i + 1).trim();
  if (k && !process.env[k]) process.env[k] = v;
}

const { runTask } = require('./packages/engine/dist/index.js');

const task = process.argv[2];
const repoPath = process.argv[3] || process.cwd();

if (!task) {
  console.error('Usage: node eval-change.cjs "<task>" [repo-path]');
  process.exit(1);
}

const start = Date.now();
const events = [];

const callbacks = {
  async onPlanReady(plan) {
    events.push({ type: 'plan', plan });
    return 'approve';
  },
  onStepComplete(step) {
    events.push({ type: 'step', step });
  },
  onCheckpoint(checkpoint) {
    events.push({ type: 'checkpoint', checkpoint });
  },
  async onReviewReady(review) {
    events.push({ type: 'review', review });
    return 'accept';
  },
  onError(err) {
    events.push({ type: 'error', error: err });
  },
};

runTask({ repoPath, taskDescription: task, constraints: [] }, callbacks)
  .then(result => {
    const elapsed = Date.now() - start;
    const output = {
      task,
      repoPath,
      elapsedMs: elapsed,
      completionReason: result.completionReason,
      status: result.status,
      mode: result.mode,
      branch: result.branch,
      testStatus: result.testStatus,
      summary: result.summary,
      plan: result.plan,
      checkpoints: result.checkpoints,
      planRevisionHistory: result.planRevisionHistory,
      events,
    };
    console.log(JSON.stringify(output, null, 2));
  })
  .catch(err => {
    console.error('Fatal:', err.message);
    process.exit(1);
  });
