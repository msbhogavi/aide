/**
 * Eval test for engine refusal predicates.
 * Run: npx tsx packages/engine/tests/eval-refusal.ts
 *
 * Tests evaluateRefusal against synthetic plan shapes that model
 * the two M3 Phase 1 refusal classes:
 *   - targets_nonexistent_code
 *   - high_risk_without_verification
 *
 * Also verifies RefusalEvaluation snapshot and predicate outcomes.
 */

import { evaluateRefusal } from '../src/plan/validator.js';
import type { PlanWarning, RiskLevel } from '@steward/shared';

interface TestCase {
  name: string;
  raw: {
    diagnosis: string;
    approach: string;
    affectedFiles: string[];
    checks: Array<{ command: string; description: string }>;
    riskLevel: RiskLevel;
    scope: 'small' | 'medium' | 'large';
    steps: Array<{ description: string; type: string; targetFiles?: string[] }>;
  };
  warnings: PlanWarning[];
  scopeWarning: string | null;
  expectRefused: boolean;
  expectCode: string | null;
  expectNearMiss: boolean;
}

const cases: TestCase[] = [
  {
    name: 'targets_nonexistent_code: all files removed',
    raw: {
      diagnosis: 'Need to fix auth module',
      approach: 'Modify auth/login.ts',
      affectedFiles: [],
      checks: [],
      riskLevel: 'medium',
      scope: 'small',
      steps: [{ description: 'Edit auth/login.ts', type: 'edit' }],
    },
    warnings: [
      { code: 'file_not_found', message: '"auth/login.ts" does not exist', field: 'affectedFiles', original: 'auth/login.ts' },
      { code: 'file_not_found', message: '"auth/session.ts" does not exist', field: 'affectedFiles', original: 'auth/session.ts' },
    ],
    scopeWarning: null,
    expectRefused: true,
    expectCode: 'targets_nonexistent_code',
    expectNearMiss: false,
  },
  {
    name: 'targets_nonexistent_code: zero files, no warnings',
    raw: {
      diagnosis: 'Build an OAuth server',
      approach: 'Create new files',
      affectedFiles: [],
      checks: [],
      riskLevel: 'high',
      scope: 'large',
      steps: [{ description: 'Create auth module', type: 'edit' }],
    },
    warnings: [],
    scopeWarning: null,
    expectRefused: true,
    expectCode: 'targets_nonexistent_code',
    expectNearMiss: false,
  },
  {
    name: 'high_risk_without_verification: high risk + no checks + scope warning',
    raw: {
      diagnosis: 'Restructure everything',
      approach: 'Move all files to new architecture',
      affectedFiles: ['src/math.ts', 'src/format.ts'],
      checks: [],
      riskLevel: 'high',
      scope: 'large',
      steps: [{ description: 'Restructure math module', type: 'edit' }],
    },
    warnings: [],
    scopeWarning: 'This task may be outside the scope of this repository.',
    expectRefused: true,
    expectCode: 'high_risk_without_verification',
    expectNearMiss: false,
  },
  {
    name: 'no refusal: valid plan with files and checks',
    raw: {
      diagnosis: 'Fix subtract bug in src/math.ts',
      approach: 'Change return a + b to return a - b',
      affectedFiles: ['src/math.ts'],
      checks: [{ command: 'npx vitest run', description: 'Run tests' }],
      riskLevel: 'low',
      scope: 'small',
      steps: [{ description: 'Fix subtract', type: 'edit', targetFiles: ['src/math.ts'] }],
    },
    warnings: [],
    scopeWarning: null,
    expectRefused: false,
    expectCode: null,
    expectNearMiss: false,
  },
  {
    name: 'no refusal: high risk but has verification checks (near-miss: scope warning present)',
    raw: {
      diagnosis: 'Major refactor',
      approach: 'Restructure modules',
      affectedFiles: ['src/math.ts', 'src/format.ts'],
      checks: [{ command: 'npx vitest run', description: 'Run all tests' }],
      riskLevel: 'high',
      scope: 'large',
      steps: [{ description: 'Restructure', type: 'edit' }],
    },
    warnings: [],
    scopeWarning: 'This task may be outside the scope.',
    expectRefused: false,
    expectCode: null,
    expectNearMiss: true,
  },
  {
    name: 'no refusal: high risk + no checks but no scope warning (near-miss: two of three signals)',
    raw: {
      diagnosis: 'Optimize performance',
      approach: 'Rewrite hot path',
      affectedFiles: ['src/math.ts'],
      checks: [],
      riskLevel: 'high',
      scope: 'medium',
      steps: [{ description: 'Optimize', type: 'edit' }],
    },
    warnings: [],
    scopeWarning: null,
    expectRefused: false,
    expectCode: null,
    expectNearMiss: true,
  },
];

let passed = 0;
let failed = 0;

function check(label: string, actual: unknown, expected: unknown): boolean {
  if (actual !== expected) {
    console.log(`    ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    return false;
  }
  return true;
}

for (const tc of cases) {
  const result = evaluateRefusal(tc.raw, tc.warnings, tc.scopeWarning);
  const actualCode = result.refusal?.code ?? null;

  let ok = true;
  ok = check('refused', result.refused, tc.expectRefused) && ok;
  ok = check('code', actualCode, tc.expectCode) && ok;
  ok = check('nearMiss', result.nearMiss, tc.expectNearMiss) && ok;

  // Verify snapshot is always populated
  ok = check('snapshot.affectedFiles', result.snapshot.affectedFilesAfterValidation, tc.raw.affectedFiles.length) && ok;
  ok = check('snapshot.riskLevel', result.snapshot.riskLevel, tc.raw.riskLevel) && ok;
  ok = check('snapshot.checksCount', result.snapshot.checksCount, tc.raw.checks.length) && ok;
  ok = check('snapshot.scopeWarning', result.snapshot.scopeWarning, tc.scopeWarning !== null) && ok;

  // Verify predicate outcomes match
  ok = check('pred.targets_nonexistent', result.predicates.targets_nonexistent_code, tc.expectCode === 'targets_nonexistent_code') && ok;
  ok = check('pred.high_risk', result.predicates.high_risk_without_verification, tc.expectCode === 'high_risk_without_verification') && ok;

  if (ok) {
    console.log(`  \u2713 ${tc.name}`);
    passed++;
  } else {
    console.log(`  \u2717 ${tc.name}`);
    failed++;
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
