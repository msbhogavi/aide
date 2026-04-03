import { strict as assert } from 'node:assert';
import { classifyTaskMode, type ModeClassification } from '../src/task/mode-router.js';
import type { TaskMode } from '@steward/shared';

function assertRoute(
  task: string,
  expectedMode: TaskMode,
  expectedSignals?: { read?: string[]; change?: string[]; noRead?: boolean; noChange?: boolean },
): void {
  const result = classifyTaskMode(task);
  assert.strictEqual(
    result.classifiedMode,
    expectedMode,
    `Task "${task}" → expected ${expectedMode}, got ${result.classifiedMode}` +
    `\n  readSignals: ${JSON.stringify(result.readSignals.matched)}` +
    `\n  changeSignals: ${JSON.stringify(result.changeSignals.matched)}`,
  );
  if (expectedSignals?.read) {
    for (const sig of expectedSignals.read) {
      assert.ok(
        result.readSignals.matched.includes(sig),
        `Task "${task}" → expected read signal "${sig}" in ${JSON.stringify(result.readSignals.matched)}`,
      );
    }
  }
  if (expectedSignals?.change) {
    for (const sig of expectedSignals.change) {
      assert.ok(
        result.changeSignals.matched.some(m => m.startsWith(sig)),
        `Task "${task}" → expected change signal "${sig}" in ${JSON.stringify(result.changeSignals.matched)}`,
      );
    }
  }
  if (expectedSignals?.noRead) {
    assert.strictEqual(
      result.readSignals.matched.length, 0,
      `Task "${task}" → expected no read signals, got ${JSON.stringify(result.readSignals.matched)}`,
    );
  }
  if (expectedSignals?.noChange) {
    assert.strictEqual(
      result.changeSignals.matched.length, 0,
      `Task "${task}" → expected no change signals, got ${JSON.stringify(result.changeSignals.matched)}`,
    );
  }
}

// ─── Part 1: Clear cases ────────────────────────────────────────────

console.log('Part 1: Clear cases');

assertRoute(
  'Fix the add function — it returns a-b instead of a+b',
  'change',
  { change: ['imperative_modification:fix'] },
);

assertRoute(
  'Explain how the add function works in math.ts',
  'read_only',
  { read: ['explanation_verb'] },
);

assertRoute(
  'What does the config.ts file do?',
  'read_only',
  { read: ['question_form', 'explanation_verb'] },
);

assertRoute(
  'Where is the database connection configured?',
  'read_only',
  { read: ['question_form', 'location_verb'] },
);

assertRoute(
  'Add input validation for negative port numbers',
  'change',
  { change: ['imperative_modification:add'] },
);

assertRoute(
  'List all exported functions in src/utils/',
  'read_only',
  { read: ['listing_verb'] },
);

assertRoute(
  'Refactor processData to use early returns',
  'change',
  { change: ['imperative_modification:refactor'] },
);

assertRoute(
  'Help me understand how middleware ordering works',
  'read_only',
  { read: ['explanation_verb'] },
);

assertRoute(
  'Summarize what this repo does',
  'read_only',
  { read: ['explanation_verb'] },
);

assertRoute(
  'Remove the deprecated logging calls in server.ts',
  'change',
  { change: ['imperative_modification:remove'] },
);

console.log('  10/10 clear cases passed');

// ─── Part 2: Polite imperatives ─────────────────────────────────────

console.log('Part 2: Polite imperatives');

assertRoute(
  'Can you fix the bug in auth?',
  'change',
  { change: ['imperative_modification:fix'] },
);

assertRoute(
  'Could you update this to use fetch?',
  'change',
  { change: ['imperative_modification:update'] },
);

assertRoute(
  'Can you explain the retry logic and fix the timeout bug?',
  'change',
  { change: ['imperative_modification:fix'] },
);

assertRoute(
  'Do fix the bug in auth',
  'change',
  { change: ['imperative_modification:fix'] },
);

console.log('  4/4 polite imperatives passed');

// ─── Part 3: Questions about change (NOT change requests) ──────────

console.log('Part 3: Questions about change');

assertRoute(
  'What needs to change to support dark mode?',
  'read_only',
  { read: ['question_form'] },
);

assertRoute(
  'How would I implement dark mode?',
  'read_only',
  { read: ['question_form'] },
);

assertRoute(
  "What's wrong with the auth middleware?",
  'read_only',
  { read: ['question_form'] },
);

assertRoute(
  'What would need to be refactored for better performance?',
  'read_only',
  { read: ['question_form'] },
);

console.log('  4/4 questions-about-change passed');

// ─── Part 4: Compound and ambiguous ─────────────────────────────────

console.log('Part 4: Compound and ambiguous');

assertRoute(
  'Explain the config and update the default host',
  'change',
  { change: ['imperative_modification:update'] },
);

assertRoute(
  'The tests are failing. Diagnose the bug and propose a fix.',
  'change',
  { change: ['explicit_fix_request'] },
);

assertRoute(
  'Review the error handling in the API layer',
  'read_only',
);

assertRoute(
  "I'm not sure if this needs a change or explanation",
  'read_only',
);

assertRoute(
  'Look at the retry logic and fix the off-by-one',
  'change',
  { change: ['imperative_modification:fix'] },
);

console.log('  5/5 compound/ambiguous passed');

// ─── Part 5: Adversarial and edge cases ─────────────────────────────

console.log('Part 5: Adversarial and edge cases');

assertRoute('', 'read_only', { noRead: true, noChange: true });

assertRoute('src/auth.ts:42', 'read_only', { noRead: true, noChange: true });

assertRoute('See issue #123', 'read_only', { noRead: true, noChange: true });

assertRoute(
  "Don't change the auth module",
  'read_only',
  { read: ['explicit_anti_modification'], noChange: true },
);

assertRoute(
  'Arregla el bug en auth',
  'read_only',
  { noRead: true, noChange: true },
);

assertRoute('LGTM', 'read_only', { noRead: true, noChange: true });

assertRoute(
  'The codebase is a mess. There are bugs everywhere. The tests don\'t pass. The auth module has a race condition in the session handler. Fix the off-by-one in the retry counter in src/network/retry.ts line 42.',
  'change',
  { change: ['imperative_modification:fix', 'explicit_fix_request'] },
);

assertRoute(
  "Do NOT modify any files. Just tell me what's wrong.",
  'read_only',
  { read: ['question_form', 'explanation_verb', 'explicit_anti_modification'], noChange: true },
);

console.log('  8/8 adversarial cases passed');

// ─── Part 6: Negation compound cases ────────────────────────────────

console.log('Part 6: Negation compound cases');

assertRoute(
  "Don't change auth, explain what's wrong",
  'read_only',
  { read: ['explicit_anti_modification', 'explanation_verb'], noChange: true },
);

assertRoute(
  "Don't change auth, fix payments",
  'change',
  { read: ['explicit_anti_modification'], change: ['imperative_modification:fix'] },
);

assertRoute(
  'Leave the database layer alone and explain the query flow',
  'read_only',
  { read: ['explicit_anti_modification', 'explanation_verb'], noChange: true },
);

assertRoute(
  'No changes to the API. Just tell me what each endpoint does.',
  'read_only',
  { read: ['explicit_anti_modification', 'explanation_verb'], noChange: true },
);

console.log('  4/4 negation compound cases passed');

// ─── Summary ────────────────────────────────────────────────────────

console.log('\nAll 35 routing matrix cases passed.');
