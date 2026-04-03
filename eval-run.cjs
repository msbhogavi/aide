const fs = require('fs');
const path = require('path');

// Load .env
for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf-8').split('\n')) {
  const t = line.trim();
  if (!t || t.startsWith('#') || !t.includes('=')) continue;
  const i = t.indexOf('=');
  const k = t.slice(0, i).trim(), v = t.slice(i + 1).trim();
  if (k && !process.env[k]) process.env[k] = v;
}

const { runTask } = require('./packages/engine/dist/index.js');

const question = process.argv[2];
const repoPath = process.argv[3] || process.cwd();

if (!question) {
  console.error('Usage: node eval-run.cjs "<question>" [repo-path]');
  process.exit(1);
}

const start = Date.now();

const callbacks = {
  async onPlanReady() { return 'reject'; },
  onStepComplete() {},
  onCheckpoint() {},
  async onReviewReady() { return 'accept'; },
  onError(err) { console.error('[error]', err.phase, err.message); },
  onReadOnlyResponse(resp) {
    // captured via TaskResult instead
  },
};

runTask({ repoPath, taskDescription: question, constraints: [] }, callbacks)
  .then(result => {
    const elapsed = Date.now() - start;
    const output = {
      question,
      repoPath,
      elapsedMs: elapsed,
      completionReason: result.completionReason,
      status: result.status,
      mode: result.mode,
      answer: result.readOnlyResponse?.answer ?? result.summary ?? null,
      referencedFiles: result.readOnlyResponse?.referencedFiles ?? [],
      confidence: result.readOnlyResponse?.confidence ?? null,
      summary: result.summary,
    };
    console.log(JSON.stringify(output, null, 2));
  })
  .catch(err => {
    console.error('Fatal:', err.message);
    process.exit(1);
  });
