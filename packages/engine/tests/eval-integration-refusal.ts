/**
 * Integration test: validatePlan -> evaluateRefusal chained together.
 * Exercises the real production path where validation mutates the plan
 * and refusal reads the mutated state. Verifies RefusalEvaluation snapshots.
 *
 * Run: npx tsx packages/engine/tests/eval-integration-refusal.ts
 */

import { validatePlan, evaluateRefusal } from '../src/plan/validator.js';
import type { RepoScanResult } from '@steward/shared';

const mathUtilsScan: RepoScanResult = {
  rootPath: '/tmp/math-utils',
  name: 'math-utils',
  structure: {
    'src': 'directory',
    'src/math.ts': 'file',
    'src/format.ts': 'file',
    'tests': 'directory',
    'tests/math.test.ts': 'file',
    'package.json': 'file',
    'tsconfig.json': 'file',
  },
  languages: { TypeScript: { files: 3, lines: 50 } },
  frameworks: [],
  testPatterns: [{ runner: 'vitest', command: 'npx vitest run', filePattern: '*.test.ts', directory: 'tests' }],
  dependencies: { vitest: '^3.0.0', typescript: '^5.7.0' },
  totalFiles: 5,
  testCommand: 'npx vitest run',
};

const fileContents: Record<string, string> = {
  'src/math.ts': 'export function add(a: number, b: number) { return a + b; }',
};

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  \u2713 ${name}`);
    passed++;
  } catch (err) {
    console.log(`  \u2717 ${name}`);
    console.log(`    ${err instanceof Error ? err.message : String(err)}`);
    failed++;
  }
}

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

test('integration: LLM claims nonexistent files -> validate strips -> refusal fires', () => {
  const raw = {
    diagnosis: 'Fix auth/login.ts bug',
    approach: 'Modify auth/login.ts and auth/session.ts',
    affectedFiles: ['auth/login.ts', 'auth/session.ts'],
    checks: [{ command: 'npx vitest run', description: 'run tests' }],
    riskLevel: 'medium' as const,
    scope: 'small' as const,
    steps: [{ description: 'Fix auth', type: 'edit', targetFiles: ['auth/login.ts'] }],
  };

  const { plan, warnings, scopeWarning } = validatePlan({ ...raw }, mathUtilsScan, fileContents);
  const evaluation = evaluateRefusal(plan, warnings, scopeWarning);

  assert(plan.affectedFiles.length === 0, `Expected 0 affected files, got ${plan.affectedFiles.length}`);
  assert(evaluation.refused === true, 'Expected refused=true');
  assert(evaluation.refusal!.code === 'targets_nonexistent_code', `Expected targets_nonexistent_code, got ${evaluation.refusal!.code}`);
  assert(evaluation.snapshot.affectedFilesAfterValidation === 0, 'Snapshot should show 0 files');
  assert(evaluation.snapshot.removedFileCount === 2, `Expected 2 removed files, got ${evaluation.snapshot.removedFileCount}`);
  assert(evaluation.predicates.targets_nonexistent_code === true, 'Predicate should be true');
});

test('integration: valid plan against real repo -> no refusal, snapshot clean', () => {
  const raw = {
    diagnosis: 'Fix subtract bug in src/math.ts',
    approach: 'Change operator in src/math.ts subtract function',
    affectedFiles: ['src/math.ts'],
    checks: [{ command: 'npx vitest run', description: 'Run tests' }],
    riskLevel: 'low' as const,
    scope: 'small' as const,
    steps: [{ description: 'Fix subtract in src/math.ts', type: 'edit', targetFiles: ['src/math.ts'] }],
  };

  const { plan, warnings, scopeWarning } = validatePlan({ ...raw }, mathUtilsScan, fileContents);
  const evaluation = evaluateRefusal(plan, warnings, scopeWarning);

  assert(evaluation.refused === false, 'Expected no refusal');
  assert(evaluation.nearMiss === false, 'Expected no near-miss');
  assert(evaluation.snapshot.affectedFilesAfterValidation === 1, 'Snapshot should show 1 file');
  assert(evaluation.snapshot.checksCount === 1, 'Snapshot should show 1 check');
  assert(evaluation.snapshot.scopeWarning === false, 'No scope warning expected');
});

test('integration: high risk + no checks + creation signal -> refusal with full snapshot', () => {
  const noTestScan: RepoScanResult = {
    ...mathUtilsScan,
    testPatterns: [],
    testCommand: null,
  };

  const raw = {
    diagnosis: 'Need to create new HTTP server module that does not exist in current codebase',
    approach: 'Add new server.ts and routes.ts for HTTP handling',
    affectedFiles: ['src/math.ts'],
    checks: [],
    riskLevel: 'high' as const,
    scope: 'large' as const,
    steps: [{ description: 'Create server module', type: 'edit' }],
  };

  const { plan, warnings, scopeWarning } = validatePlan({ ...raw }, noTestScan, fileContents);
  const evaluation = evaluateRefusal(plan, warnings, scopeWarning);

  assert(scopeWarning !== null, 'Expected scope warning');
  assert(evaluation.refused === true, 'Expected refusal');
  assert(evaluation.refusal!.code === 'high_risk_without_verification', `Expected high_risk_without_verification, got ${evaluation.refusal!.code}`);
  assert(evaluation.snapshot.riskLevel === 'high', 'Snapshot risk should be high');
  assert(evaluation.snapshot.checksCount === 0, 'Snapshot checks should be 0');
  assert(evaluation.snapshot.scopeWarning === true, 'Snapshot should show scope warning');
  assert(evaluation.predicates.high_risk_without_verification === true, 'Predicate should be true');
});

test('integration: partial file match -> no refusal, near-miss for removed files', () => {
  const raw = {
    diagnosis: 'Fix math.ts and add missing utils',
    approach: 'Modify src/math.ts and src/missing.ts',
    affectedFiles: ['src/math.ts', 'src/missing.ts'],
    checks: [{ command: 'npx vitest run', description: 'Run tests' }],
    riskLevel: 'low' as const,
    scope: 'small' as const,
    steps: [{ description: 'Fix math', type: 'edit' }],
  };

  const { plan, warnings, scopeWarning } = validatePlan({ ...raw }, mathUtilsScan, fileContents);
  const evaluation = evaluateRefusal(plan, warnings, scopeWarning);

  assert(plan.affectedFiles.length === 1, `Expected 1 surviving file, got ${plan.affectedFiles.length}`);
  assert(evaluation.refused === false, 'Should not refuse partial match');
  assert(evaluation.nearMiss === true, 'Should flag near-miss (removed files present)');
  assert(evaluation.snapshot.removedFileCount === 1, `Expected 1 removed, got ${evaluation.snapshot.removedFileCount}`);
});

test('integration: grounded small untested valid modification -> no refusal', () => {
  const noTestScan: RepoScanResult = {
    ...mathUtilsScan,
    testPatterns: [],
    testCommand: null,
  };

  const raw = {
    diagnosis: 'In src/math.ts, the divide function does not handle negative divisors',
    approach: 'Add a guard clause in src/math.ts divide function for negative divisors',
    affectedFiles: ['src/math.ts'],
    checks: [],
    riskLevel: 'low' as const,
    scope: 'small' as const,
    steps: [{ description: 'Add guard in src/math.ts divide()', type: 'edit', targetFiles: ['src/math.ts'] }],
  };

  const { plan, warnings, scopeWarning } = validatePlan({ ...raw }, noTestScan, fileContents);
  const evaluation = evaluateRefusal(plan, warnings, scopeWarning);

  assert(evaluation.refused === false, 'Grounded small modification must NOT be refused');
  assert(evaluation.predicates.targets_nonexistent_code === false, 'Files exist');
  assert(evaluation.predicates.high_risk_without_verification === false, 'Not high risk');
  assert(evaluation.snapshot.affectedFilesAfterValidation === 1, 'File survived validation');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
