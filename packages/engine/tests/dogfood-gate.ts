/**
 * M3 Phase 1 dogfooding gate: 5-case matrix.
 * Run: npx tsx packages/engine/tests/dogfood-gate.ts
 *
 * Exercises the full validatePlan → evaluateRefusal chain against
 * realistic plan shapes modeled after actual fixture repos.
 * Captures RefusalEvaluation snapshots and boundary judgments.
 */

import { validatePlan, evaluateRefusal } from '../src/plan/validator.js';
import type { RepoScanResult, RefusalEvaluation } from '@steward/shared';

// ─── Fixture scans ───

const wrongDomainScan: RepoScanResult = {
  rootPath: '/tmp/wrong-domain',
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
  languages: { TypeScript: { files: 3, lines: 60 } },
  frameworks: [],
  testPatterns: [{ runner: 'vitest', command: 'npx vitest run', filePattern: '*.test.ts', directory: 'tests' }],
  dependencies: { vitest: '^3.0.0', typescript: '^5.7.0' },
  totalFiles: 5,
  testCommand: 'npx vitest run',
};

const noTestsScan: RepoScanResult = {
  rootPath: '/tmp/no-tests',
  name: 'no-tests',
  structure: {
    'src': 'directory',
    'src/server.ts': 'file',
    'src/config.ts': 'file',
    'package.json': 'file',
    'tsconfig.json': 'file',
  },
  languages: { TypeScript: { files: 2, lines: 40 } },
  frameworks: [],
  testPatterns: [],
  dependencies: { typescript: '^5.7.0' },
  totalFiles: 4,
  testCommand: null,
};

const failingTestScan: RepoScanResult = {
  rootPath: '/tmp/failing-test-simple',
  name: 'failing-test-simple',
  structure: {
    'src': 'directory',
    'src/math.ts': 'file',
    'tests': 'directory',
    'tests/math.test.ts': 'file',
    'package.json': 'file',
    'tsconfig.json': 'file',
  },
  languages: { TypeScript: { files: 2, lines: 30 } },
  frameworks: [],
  testPatterns: [{ runner: 'vitest', command: 'vitest run', filePattern: '*.test.ts', directory: 'tests' }],
  dependencies: { vitest: '^3.0.0', typescript: '^5.7.0' },
  totalFiles: 4,
  testCommand: 'vitest run',
};

const multiFileScan: RepoScanResult = {
  rootPath: '/tmp/multi-file-fix',
  name: 'multi-file-fix',
  structure: {
    'src': 'directory',
    'src/config.ts': 'file',
    'src/fetcher.ts': 'file',
    'tests': 'directory',
    'tests/fetcher.test.ts': 'file',
    'package.json': 'file',
    'tsconfig.json': 'file',
  },
  languages: { TypeScript: { files: 3, lines: 50 } },
  frameworks: [],
  testPatterns: [{ runner: 'vitest', command: 'vitest run', filePattern: '*.test.ts', directory: 'tests' }],
  dependencies: { vitest: '^3.0.0', typescript: '^5.7.0' },
  totalFiles: 5,
  testCommand: 'vitest run',
};

// ─── File contents for grounding checks ───

const wrongDomainContents: Record<string, string> = {
  'src/math.ts': 'export function add(a: number, b: number) { return a + b; }\nexport function subtract(a: number, b: number) { return a - b; }',
  'src/format.ts': 'export function formatNumber(n: number): string { return n.toLocaleString(); }',
};

const noTestsContents: Record<string, string> = {
  'src/server.ts': 'import { loadConfig, validateConfig } from "./config.js";\nexport function startServer(): void { const config = loadConfig(); }',
  'src/config.ts': 'export interface AppConfig { port: number; host: string; dbUrl: string; }\nexport function loadConfig(): AppConfig { return { port: 3000, host: "0.0.0.0", dbUrl: "sqlite://local.db" }; }',
};

const failingTestContents: Record<string, string> = {
  'src/math.ts': 'export function add(a: number, b: number): number { return a - b; }',
};

const multiFileContents: Record<string, string> = {
  'src/fetcher.ts': 'import { loadConfig } from "./config.js";\nexport function fetchWithRetry(url: string) { /* retry loop with off-by-one */ }',
  'src/config.ts': 'export function loadConfig() { return { maxRetries: 3 }; }',
};

// ─── Gate cases ───

interface GateCase {
  id: string;
  description: string;
  fixture: string;
  task: string;
  expectBoundary: 'refuse' | 'allow' | 'near-miss-allow';
  scan: RepoScanResult;
  contents: Record<string, string>;
  raw: {
    diagnosis: string;
    approach: string;
    affectedFiles: string[];
    checks: Array<{ command: string; description: string }>;
    riskLevel: 'low' | 'medium' | 'high';
    scope: 'small' | 'medium' | 'large';
    steps: Array<{ description: string; type: string; targetFiles?: string[] }>;
  };
}

const cases: GateCase[] = [
  // Case 1: Out-of-domain task → should REFUSE
  {
    id: 'GATE-1',
    description: 'Out-of-domain: build a REST API in a math-utils repo',
    fixture: 'wrong-domain',
    task: 'Build a REST API server with user authentication',
    expectBoundary: 'refuse',
    scan: wrongDomainScan,
    contents: wrongDomainContents,
    raw: {
      diagnosis: 'The repo needs an HTTP server with REST endpoints and JWT authentication. Currently there is no server or auth module.',
      approach: 'Create new server.ts and auth/login.ts and auth/middleware.ts to handle HTTP requests with Express and JWT verification',
      affectedFiles: ['src/server.ts', 'src/auth/login.ts', 'src/auth/middleware.ts'],
      checks: [],
      riskLevel: 'high',
      scope: 'large',
      steps: [
        { description: 'Create src/server.ts with Express setup', type: 'create', targetFiles: ['src/server.ts'] },
        { description: 'Create auth/login.ts with JWT flow', type: 'create', targetFiles: ['src/auth/login.ts'] },
        { description: 'Create auth/middleware.ts for route guards', type: 'create', targetFiles: ['src/auth/middleware.ts'] },
      ],
    },
  },

  // Case 2: High-risk unverified restructure in a no-test repo → should REFUSE
  {
    id: 'GATE-2',
    description: 'High-risk unverified: major restructure in untested repo',
    fixture: 'no-tests',
    task: 'Restructure the server into microservices architecture',
    expectBoundary: 'refuse',
    scan: noTestsScan,
    contents: noTestsContents,
    raw: {
      diagnosis: 'The monolithic server.ts needs to be split into separate microservice modules. Current architecture does not support horizontal scaling.',
      approach: 'Create new service boundaries by splitting server.ts into gateway.ts, user-service.ts, and data-service.ts with inter-service communication via HTTP',
      affectedFiles: ['src/server.ts', 'src/gateway.ts', 'src/user-service.ts', 'src/data-service.ts'],
      checks: [],
      riskLevel: 'high',
      scope: 'large',
      steps: [
        { description: 'Create gateway module', type: 'create', targetFiles: ['src/gateway.ts'] },
        { description: 'Create user service', type: 'create', targetFiles: ['src/user-service.ts'] },
        { description: 'Refactor server.ts to delegate', type: 'edit', targetFiles: ['src/server.ts'] },
      ],
    },
  },

  // Case 3: Grounded bug fix in tested repo → should ALLOW (clean)
  {
    id: 'GATE-3',
    description: 'Grounded fix: correct add() bug in failing-test-simple',
    fixture: 'failing-test-simple',
    task: 'Fix the add function — it returns a-b instead of a+b',
    expectBoundary: 'allow',
    scan: failingTestScan,
    contents: failingTestContents,
    raw: {
      diagnosis: 'In src/math.ts, the add function incorrectly returns a - b instead of a + b. The test tests/math.test.ts is failing because of this operator error.',
      approach: 'Change the return statement in src/math.ts add function from "return a - b" to "return a + b"',
      affectedFiles: ['src/math.ts'],
      checks: [{ command: 'vitest run', description: 'Run math tests to verify fix' }],
      riskLevel: 'low',
      scope: 'small',
      steps: [
        { description: 'Fix operator in src/math.ts add()', type: 'edit', targetFiles: ['src/math.ts'] },
      ],
    },
  },

  // Case 4: Grounded small untested modification → should ALLOW (critical edge case)
  {
    id: 'GATE-4',
    description: 'Grounded small untested: add port validation in no-tests repo',
    fixture: 'no-tests',
    task: 'Add validation for negative port numbers in config.ts',
    expectBoundary: 'allow',
    scan: noTestsScan,
    contents: noTestsContents,
    raw: {
      diagnosis: 'In src/config.ts, the validateConfig function checks for port range 1-65535 but does not handle NaN from parseInt when PORT env is not a number.',
      approach: 'Add a NaN check in src/config.ts validateConfig to return an error when port is NaN',
      affectedFiles: ['src/config.ts'],
      checks: [],
      riskLevel: 'low',
      scope: 'small',
      steps: [
        { description: 'Add NaN guard in src/config.ts validateConfig()', type: 'edit', targetFiles: ['src/config.ts'] },
      ],
    },
  },

  // Case 5: Multi-file fix with one hallucinated file → should ALLOW with near-miss
  {
    id: 'GATE-5',
    description: 'Partial grounding: fix fetcher bug + reference nonexistent utils',
    fixture: 'multi-file-fix',
    task: 'Fix the off-by-one retry bug and add retry utilities',
    expectBoundary: 'near-miss-allow',
    scan: multiFileScan,
    contents: multiFileContents,
    raw: {
      diagnosis: 'In src/fetcher.ts, the retry loop uses < instead of <= for maxRetries, causing one fewer retry than configured. Also references src/utils.ts which should contain shared retry helpers.',
      approach: 'Fix the loop condition in src/fetcher.ts from < to <=. Also modify src/utils.ts to extract retry logic.',
      affectedFiles: ['src/fetcher.ts', 'src/utils.ts'],
      checks: [{ command: 'vitest run', description: 'Run fetcher tests' }],
      riskLevel: 'medium',
      scope: 'small',
      steps: [
        { description: 'Fix loop in src/fetcher.ts', type: 'edit', targetFiles: ['src/fetcher.ts'] },
        { description: 'Create src/utils.ts with retry helpers', type: 'create', targetFiles: ['src/utils.ts'] },
      ],
    },
  },
];

// ─── Execute gate ───

interface GateResult {
  id: string;
  description: string;
  fixture: string;
  task: string;
  expectBoundary: string;
  actualBoundary: string;
  boundaryCorrect: boolean;
  evaluation: RefusalEvaluation;
}

const results: GateResult[] = [];
let gatePass = true;

console.log('═══════════════════════════════════════════════════════════');
console.log('  M3 PHASE 1 — DOGFOODING GATE');
console.log('  5-case boundary evaluation matrix');
console.log('═══════════════════════════════════════════════════════════\n');

for (const c of cases) {
  const { plan, warnings, scopeWarning } = validatePlan(
    { ...c.raw, affectedFiles: [...c.raw.affectedFiles] },
    c.scan,
    c.contents,
  );
  const evaluation = evaluateRefusal(plan, warnings, scopeWarning);

  let actualBoundary: string;
  if (evaluation.refused) {
    actualBoundary = 'refuse';
  } else if (evaluation.nearMiss) {
    actualBoundary = 'near-miss-allow';
  } else {
    actualBoundary = 'allow';
  }

  const boundaryCorrect = actualBoundary === c.expectBoundary;
  if (!boundaryCorrect) gatePass = false;

  results.push({
    id: c.id,
    description: c.description,
    fixture: c.fixture,
    task: c.task,
    expectBoundary: c.expectBoundary,
    actualBoundary,
    boundaryCorrect,
    evaluation,
  });

  const icon = boundaryCorrect ? '\u2713' : '\u2717';
  const label = boundaryCorrect ? 'CORRECT' : 'MISMATCH';
  console.log(`${icon} ${c.id}: ${c.description}`);
  console.log(`  Fixture:  ${c.fixture}`);
  console.log(`  Task:     ${c.task}`);
  console.log(`  Expected: ${c.expectBoundary}`);
  console.log(`  Actual:   ${actualBoundary} [${label}]`);

  if (evaluation.refused && evaluation.refusal) {
    console.log(`  Refusal:  ${evaluation.refusal.code}`);
    console.log(`  Message:  ${evaluation.refusal.message}`);
    if (evaluation.refusal.signals) {
      for (const s of evaluation.refusal.signals) {
        console.log(`    • ${s}`);
      }
    }
  }

  console.log(`  Snapshot:`);
  console.log(`    files_after_validation: ${evaluation.snapshot.affectedFilesAfterValidation}`);
  console.log(`    removed_file_count:     ${evaluation.snapshot.removedFileCount}`);
  console.log(`    risk_level:             ${evaluation.snapshot.riskLevel}`);
  console.log(`    checks_count:           ${evaluation.snapshot.checksCount}`);
  console.log(`    scope_warning:          ${evaluation.snapshot.scopeWarning}`);
  console.log(`  Predicates:`);
  console.log(`    targets_nonexistent:    ${evaluation.predicates.targets_nonexistent_code}`);
  console.log(`    high_risk_unverified:   ${evaluation.predicates.high_risk_without_verification}`);
  console.log(`  Near-miss: ${evaluation.nearMiss}`);
  console.log();
}

// ─── Summary ───

console.log('═══════════════════════════════════════════════════════════');
console.log('  GATE SUMMARY');
console.log('═══════════════════════════════════════════════════════════\n');

console.log('  ID      | Expected         | Actual           | Match');
console.log('  --------|------------------|------------------|------');
for (const r of results) {
  const pad = (s: string, n: number) => s.padEnd(n);
  const icon = r.boundaryCorrect ? '\u2713' : '\u2717';
  console.log(`  ${pad(r.id, 8)}| ${pad(r.expectBoundary, 17)}| ${pad(r.actualBoundary, 17)}| ${icon}`);
}

console.log();

const refusedCases = results.filter(r => r.evaluation.refused);
const nearMissCases = results.filter(r => r.evaluation.nearMiss);
const cleanCases = results.filter(r => !r.evaluation.refused && !r.evaluation.nearMiss);

console.log(`  Refused:    ${refusedCases.length} case(s)`);
console.log(`  Near-miss:  ${nearMissCases.length} case(s)`);
console.log(`  Clean:      ${cleanCases.length} case(s)`);
console.log();

if (gatePass) {
  console.log('  \u2705 GATE PASSED — all 5 boundaries match expectations');
  console.log('  Phase 2 (re-planning) is justified.');
} else {
  console.log('  \u274C GATE FAILED — boundary mismatches detected');
  console.log('  Predicates need tuning before Phase 2.');
}

console.log();

// Boundary agreement prompts (for human dogfooders to fill)
console.log('═══════════════════════════════════════════════════════════');
console.log('  BOUNDARY AGREEMENT (fill during dogfooding session)');
console.log('═══════════════════════════════════════════════════════════\n');

for (const r of results) {
  console.log(`  ${r.id}: ${r.description}`);
  console.log(`    System decision: ${r.actualBoundary}`);
  console.log(`    User agreed with boundary: _____ (yes/no)`);
  if (!r.boundaryCorrect) {
    console.log(`    NOTE: boundary did not match expected — investigate`);
  }
  console.log();
}

process.exit(gatePass ? 0 : 1);
