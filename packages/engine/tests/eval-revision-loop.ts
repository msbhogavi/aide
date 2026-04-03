/**
 * Eval test for the plan revision loop.
 * Run: npx tsx packages/engine/tests/eval-revision-loop.ts
 *
 * Part 1: rebuildContext constraint accumulation semantics.
 * Part 2: Loop-level integration — simulates the runTask revision loop
 *         against controlled plan generators and decision sequences.
 *         Covers: revise→approve, revise→reject, revision limit,
 *         refusal during revision, and constraint visibility in prompt.
 */

import { rebuildContext, MAX_PLAN_REVISIONS, type PlanContext } from '../src/plan/planner.js';
import type {
  RepoScanResult,
  PlanGenerationOutcome,
  Plan,
  PlanDecision,
  TaskResult,
  EngineRefusal,
  RefusalEvaluation,
} from '@steward/shared';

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

const baseScan: RepoScanResult = {
  rootPath: '/tmp/test',
  name: 'test-repo',
  structure: { 'src/main.ts': 'file', 'package.json': 'file' },
  languages: { TypeScript: { files: 1, lines: 10 } },
  frameworks: [],
  testPatterns: [],
  dependencies: {},
  totalFiles: 2,
  testCommand: null,
};

const baseContext: PlanContext = {
  taskDescription: 'Fix the bug in main.ts',
  constraints: ['only modify src/'],
  scan: baseScan,
  relevantFileContents: { 'src/main.ts': 'console.log("hello")' },
};

function makePlan(taskId: string, overrides?: Partial<Plan>): Plan {
  return {
    id: 'plan-' + Math.random().toString(36).slice(2, 8),
    taskId,
    diagnosis: 'Test diagnosis',
    approach: 'Test approach',
    affectedFiles: ['src/main.ts'],
    checks: [],
    riskLevel: 'low',
    scope: 'small',
    status: 'proposed',
    steps: [{ description: 'Edit main.ts', type: 'edit' }],
    createdAt: new Date().toISOString(),
    warnings: [],
    scopeWarning: null,
    ...overrides,
  };
}

const cleanEval: RefusalEvaluation = {
  refused: false,
  refusal: null,
  nearMiss: false,
  predicates: { targets_nonexistent_code: false, high_risk_without_verification: false },
  snapshot: { affectedFilesAfterValidation: 1, removedFileCount: 0, riskLevel: 'low', checksCount: 0, scopeWarning: false },
};

/**
 * Simulate the revision loop from runTask. Mirrors the exact control flow
 * in task-manager.ts lines 48-129, but uses injectable plan generators
 * and decision functions instead of real LLM calls and callbacks.
 */
function simulateRevisionLoop(opts: {
  originalContext: PlanContext;
  generatePlan: (ctx: PlanContext) => PlanGenerationOutcome;
  decide: (plan: Plan, revision: number) => PlanDecision;
}): { completionReason: string; plan: Plan | null; revisionHistory: Array<{ at: string; note: string }>; constraintsPerRound: string[][] } {
  const taskId = 'test-task';
  const revisionHistory: Array<{ at: string; note: string }> = [];
  const constraintsPerRound: string[][] = [];
  let planContext = opts.originalContext;
  let plan: Plan | undefined;

  for (let revision = 0; revision <= MAX_PLAN_REVISIONS; revision++) {
    constraintsPerRound.push([...planContext.constraints]);

    const outcome = opts.generatePlan(planContext);

    if (outcome.kind === 'refused') {
      return {
        completionReason: 'engine_refused',
        plan: null,
        revisionHistory,
        constraintsPerRound,
      };
    }

    plan = outcome.plan;
    const decision = opts.decide(plan, revision);

    if (decision === 'approve') {
      plan.status = 'approved';
      return {
        completionReason: 'approved',
        plan,
        revisionHistory,
        constraintsPerRound,
      };
    }

    if (decision === 'reject') {
      return {
        completionReason: 'plan_rejected',
        plan,
        revisionHistory,
        constraintsPerRound,
      };
    }

    if (typeof decision === 'object' && 'revise' in decision) {
      if (revision === MAX_PLAN_REVISIONS) {
        return {
          completionReason: 'plan_revision_limit',
          plan,
          revisionHistory,
          constraintsPerRound,
        };
      }
      revisionHistory.push({ at: new Date().toISOString(), note: decision.revise });
      planContext = rebuildContext(opts.originalContext, revisionHistory);
      continue;
    }
  }

  return {
    completionReason: 'plan_rejected',
    plan: plan ?? null,
    revisionHistory,
    constraintsPerRound,
  };
}

// ═══════════════════════════════════════════════════════════
// Part 1: rebuildContext constraint accumulation
// ═══════════════════════════════════════════════════════════

console.log('\nPart 1: rebuildContext');

test('MAX_PLAN_REVISIONS is 3', () => {
  assert(MAX_PLAN_REVISIONS === 3, `Expected 3, got ${MAX_PLAN_REVISIONS}`);
});

test('single revision adds one constraint', () => {
  const history = [{ at: '2026-04-02T10:00:00Z', note: 'Only touch the API layer' }];
  const rebuilt = rebuildContext(baseContext, history);

  assert(rebuilt.constraints.length === 2, `Expected 2 constraints, got ${rebuilt.constraints.length}`);
  assert(rebuilt.constraints[0] === 'only modify src/', 'Original constraint preserved');
  assert(rebuilt.constraints[1] === 'Only touch the API layer', 'Revision constraint appended');
});

test('two revisions accumulate both constraints', () => {
  const history = [
    { at: '2026-04-02T10:00:00Z', note: 'Only touch the API layer' },
    { at: '2026-04-02T10:01:00Z', note: 'Add tests for the change' },
  ];
  const rebuilt = rebuildContext(baseContext, history);

  assert(rebuilt.constraints.length === 3, `Expected 3 constraints (1 original + 2 revisions), got ${rebuilt.constraints.length}`);
  assert(rebuilt.constraints[0] === 'only modify src/', 'Original preserved');
  assert(rebuilt.constraints[1] === 'Only touch the API layer', 'First revision preserved');
  assert(rebuilt.constraints[2] === 'Add tests for the change', 'Second revision appended');
});

test('three revisions (max) all accumulate', () => {
  const history = [
    { at: '2026-04-02T10:00:00Z', note: 'Only src/api/' },
    { at: '2026-04-02T10:01:00Z', note: 'Add error handling' },
    { at: '2026-04-02T10:02:00Z', note: 'Include tests' },
  ];
  const rebuilt = rebuildContext(baseContext, history);

  assert(rebuilt.constraints.length === 4, `Expected 4, got ${rebuilt.constraints.length}`);
  assert(rebuilt.constraints[1] === 'Only src/api/', 'r1 preserved');
  assert(rebuilt.constraints[2] === 'Add error handling', 'r2 preserved');
  assert(rebuilt.constraints[3] === 'Include tests', 'r3 preserved');
});

test('preserves base context immutably', () => {
  const history = [{ at: '2026-04-02T10:00:00Z', note: 'Narrow scope' }];
  const rebuilt = rebuildContext(baseContext, history);

  assert(baseContext.constraints.length === 1, 'Base constraints unchanged');
  assert(baseContext.revisionHistory === undefined, 'Base has no history');
  assert(rebuilt.taskDescription === baseContext.taskDescription, 'Description carried');
  assert(rebuilt.scan === baseContext.scan, 'Scan reference preserved');
});

test('empty history adds no constraints', () => {
  const rebuilt = rebuildContext(baseContext, []);

  assert(rebuilt.constraints.length === 1, 'Only original constraint');
  assert(rebuilt.revisionHistory!.length === 0, 'Empty history');
});

test('idempotent: calling twice with same history gives same result', () => {
  const history = [
    { at: '2026-04-02T10:00:00Z', note: 'r1' },
    { at: '2026-04-02T10:01:00Z', note: 'r2' },
  ];
  const first = rebuildContext(baseContext, history);
  const second = rebuildContext(baseContext, history);

  assert(first.constraints.length === second.constraints.length, 'Same constraint count');
  assert(first.constraints[0] === second.constraints[0], 'Same c0');
  assert(first.constraints[1] === second.constraints[1], 'Same c1');
  assert(first.constraints[2] === second.constraints[2], 'Same c2');
});

// ═══════════════════════════════════════════════════════════
// Part 2: Revision loop integration
// ═══════════════════════════════════════════════════════════

console.log('\nPart 2: Revision loop');

test('loop: revise once → approve on second plan', () => {
  const result = simulateRevisionLoop({
    originalContext: baseContext,
    generatePlan: (ctx) => ({
      kind: 'plan',
      plan: makePlan('t1'),
      evaluation: cleanEval,
    }),
    decide: (_plan, revision) => {
      if (revision === 0) return { revise: 'narrow to src/api only' };
      return 'approve';
    },
  });

  assert(result.completionReason === 'approved', `Expected approved, got ${result.completionReason}`);
  assert(result.plan!.status === 'approved', 'Plan should be approved');
  assert(result.revisionHistory.length === 1, 'One revision recorded');
  assert(result.revisionHistory[0].note === 'narrow to src/api only', 'Correct note');
});

test('loop: revise once → reject on second plan', () => {
  const result = simulateRevisionLoop({
    originalContext: baseContext,
    generatePlan: (ctx) => ({
      kind: 'plan',
      plan: makePlan('t2'),
      evaluation: cleanEval,
    }),
    decide: (_plan, revision) => {
      if (revision === 0) return { revise: 'add tests' };
      return 'reject';
    },
  });

  assert(result.completionReason === 'plan_rejected', `Expected plan_rejected, got ${result.completionReason}`);
  assert(result.revisionHistory.length === 1, 'One revision before rejection');
});

test('loop: exhaust MAX_PLAN_REVISIONS → plan_revision_limit', () => {
  const result = simulateRevisionLoop({
    originalContext: baseContext,
    generatePlan: (ctx) => ({
      kind: 'plan',
      plan: makePlan('t3'),
      evaluation: cleanEval,
    }),
    decide: (_plan, revision) => {
      return { revise: `constraint ${revision + 1}` };
    },
  });

  assert(result.completionReason === 'plan_revision_limit', `Expected plan_revision_limit, got ${result.completionReason}`);
  assert(result.revisionHistory.length === MAX_PLAN_REVISIONS, `Expected ${MAX_PLAN_REVISIONS} revisions, got ${result.revisionHistory.length}`);
});

test('loop: refusal fires during revision → engine_refused with history', () => {
  let callCount = 0;
  const refusal: EngineRefusal = {
    code: 'targets_nonexistent_code',
    message: 'Plan blocked after revision',
  };

  const result = simulateRevisionLoop({
    originalContext: baseContext,
    generatePlan: (ctx) => {
      callCount++;
      if (callCount === 1) {
        return { kind: 'plan', plan: makePlan('t4'), evaluation: cleanEval };
      }
      return {
        kind: 'refused',
        refusal,
        evaluation: { ...cleanEval, refused: true, refusal },
      };
    },
    decide: (_plan, revision) => {
      return { revise: 'narrow scope' };
    },
  });

  assert(result.completionReason === 'engine_refused', `Expected engine_refused, got ${result.completionReason}`);
  assert(result.plan === null, 'No plan on refusal');
  assert(result.revisionHistory.length === 1, 'One revision before refusal');
});

test('loop: constraints accumulate correctly across all rounds', () => {
  const result = simulateRevisionLoop({
    originalContext: baseContext,
    generatePlan: (ctx) => ({
      kind: 'plan',
      plan: makePlan('t5'),
      evaluation: cleanEval,
    }),
    decide: (_plan, revision) => {
      if (revision < 2) return { revise: `constraint-${revision + 1}` };
      return 'approve';
    },
  });

  assert(result.completionReason === 'approved', 'Should approve on round 3');

  // Round 0: original constraints only
  assert(result.constraintsPerRound[0].length === 1, `Round 0: expected 1, got ${result.constraintsPerRound[0].length}`);
  assert(result.constraintsPerRound[0][0] === 'only modify src/', 'Round 0: original');

  // Round 1: original + constraint-1
  assert(result.constraintsPerRound[1].length === 2, `Round 1: expected 2, got ${result.constraintsPerRound[1].length}`);
  assert(result.constraintsPerRound[1][1] === 'constraint-1', 'Round 1: first revision');

  // Round 2: original + constraint-1 + constraint-2
  assert(result.constraintsPerRound[2].length === 3, `Round 2: expected 3, got ${result.constraintsPerRound[2].length}`);
  assert(result.constraintsPerRound[2][1] === 'constraint-1', 'Round 2: first still present');
  assert(result.constraintsPerRound[2][2] === 'constraint-2', 'Round 2: second added');
});

test('loop: immediate approve with no revisions → empty history', () => {
  const result = simulateRevisionLoop({
    originalContext: baseContext,
    generatePlan: (ctx) => ({
      kind: 'plan',
      plan: makePlan('t6'),
      evaluation: cleanEval,
    }),
    decide: () => 'approve',
  });

  assert(result.completionReason === 'approved', 'Should approve immediately');
  assert(result.revisionHistory.length === 0, 'No revision history');
  assert(result.constraintsPerRound.length === 1, 'Only one round');
});

test('loop: immediate reject → empty history', () => {
  const result = simulateRevisionLoop({
    originalContext: baseContext,
    generatePlan: (ctx) => ({
      kind: 'plan',
      plan: makePlan('t7'),
      evaluation: cleanEval,
    }),
    decide: () => 'reject',
  });

  assert(result.completionReason === 'plan_rejected', 'Should reject');
  assert(result.revisionHistory.length === 0, 'No revisions');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
