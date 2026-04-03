import * as fs from 'node:fs';
import * as path from 'node:path';
import { z } from 'zod';
import type { Plan, EngineOptions, RepoScanResult, PlannedStep, PlannedCheck, PlanWarning, PlanGenerationOutcome } from '@steward/shared';
import { callLLM } from '../llm/client.js';
import { extractJSON, isRetryableError } from '../llm/parse.js';
import { validatePlan, evaluateRefusal } from './validator.js';

function buildSystemPrompt(scannedFiles: string[], hasTests: boolean): string {
  const fileList = scannedFiles.map(f => `  - ${f}`).join('\n');

  return `You are a senior software engineer who reads code carefully and produces precise, evidence-based plans.

You will receive:
1. A task description
2. A repo scan (structure, languages, frameworks, test patterns, deps)
3. Contents of relevant source and test files

YOUR PRIMARY OBLIGATION: ground every claim in the actual code you were given.

## ALLOWED FILE PATHS
These are the ONLY files that exist in this repo. You MUST use these exact paths.
Do NOT invent, abbreviate, or paraphrase file paths.

${fileList}

## GROUNDING RULES
1. affectedFiles: MUST be exact paths from the list above. Never use directory names.
2. diagnosis: MUST cite the exact file path, the function/symbol name as it appears in the code, and quote the problematic expression verbatim.
3. approach: MUST state the exact file path, the exact current code, and the exact replacement.
4. steps.targetFiles: MUST be exact paths from the list above.
5. steps.description: MUST name the exact file and function being changed. If you have the file contents and can see the fix, describe the specific edit — never say "inspect to find the issue."
6. checks.command: MUST use the actual test runner detected in the repo.${!hasTests ? ' If no test runner exists, leave checks as an empty array.' : ''}

## RISK CLASSIFICATION
- low: 1-2 files AND tests exist to verify the change
- medium: 3-10 files OR tests only partially cover the change
- high: 10+ files OR NO test coverage exists for the affected code

## SCOPE CLASSIFICATION  
- small: single function change
- medium: multiple functions or files
- large: cross-module or architectural change

## ANTI-PATTERNS (never do these)
- "likely due to a bug" — name the bug or say you cannot determine it from the provided context.
- "inspect files to find the issue" — if file contents were provided, you already have them.
- Listing directories ("src", "tests") as affected files.
- Using approximate file paths (e.g., "src/user.ts" when the real file is "src/user-service.ts").
- Citing property names differently than they appear in code (e.g., "config.LOG_LEVEL" when code says "config.logLevel").

Respond with ONLY a JSON object:
{
  "diagnosis": "In src/math.ts line 3, the add function returns a - b instead of a + b. The test expects add(2, 3) === 5 but gets -1.",
  "approach": "In src/math.ts, change 'return a - b' to 'return a + b' in the add() function.",
  "affectedFiles": ["src/math.ts"],
  "checks": [{ "command": "npx vitest run", "description": "Verify all tests pass" }],
  "riskLevel": "low",
  "scope": "small",
  "steps": [
    { "description": "In src/math.ts, change 'return a - b' to 'return a + b' in the add function", "type": "edit", "targetFiles": ["src/math.ts"] },
    { "description": "Run npx vitest run to confirm both tests pass", "type": "verify", "targetFiles": [] }
  ]
}`;
}

const PlanResponseSchema = z.object({
  diagnosis: z.string().min(10),
  approach: z.string().min(10),
  // .min(1): LLM is instructed to always provide files. An empty array is a
  // malformed response worth retrying. If files are real-looking but wrong,
  // validatePlan strips them and evaluateRefusal fires targets_nonexistent_code.
  affectedFiles: z.array(z.string()).min(1),
  checks: z.array(z.object({
    command: z.string(),
    description: z.string(),
  })),
  riskLevel: z.enum(['low', 'medium', 'high']),
  scope: z.enum(['small', 'medium', 'large']),
  steps: z.array(z.object({
    description: z.string(),
    type: z.enum(['inspect', 'edit', 'verify']),
    targetFiles: z.array(z.string()).optional(),
  })).min(1),
});

export interface PlanContext {
  taskDescription: string;
  constraints: string[];
  scan: RepoScanResult;
  relevantFileContents: Record<string, string>;
  revisionHistory?: Array<{ at: string; note: string }>;
}

export const MAX_PLAN_REVISIONS = 3;

/**
 * Rebuild a PlanContext with accumulated revision constraints.
 * `base` should be the ORIGINAL context (from buildPlanContext), not
 * a previously rebuilt one. All revision notes become explicit constraints
 * so the LLM treats them as binding, not advisory.
 */
export function rebuildContext(
  base: PlanContext,
  revisionHistory: Array<{ at: string; note: string }>,
): PlanContext {
  return {
    ...base,
    constraints: [...base.constraints, ...revisionHistory.map(r => r.note)],
    revisionHistory,
  };
}

export function buildPlanContext(
  scan: RepoScanResult,
  options: EngineOptions,
): PlanContext {
  const relevantFileContents: Record<string, string> = {};

  if (options.filePaths) {
    for (const fp of options.filePaths) {
      try {
        const content = fs.readFileSync(path.join(scan.rootPath, fp), 'utf-8');
        relevantFileContents[fp] = content;
      } catch {
        // file doesn't exist or can't be read
      }
    }
  }

  for (const [relPath, kind] of Object.entries(scan.structure)) {
    if (kind !== 'directory' && relPath.match(/\.(ts|js|tsx|jsx)$/) && !relPath.includes('node_modules')) {
      try {
        const fullPath = path.join(scan.rootPath, relPath);
        const stat = fs.statSync(fullPath);
        if (stat.size < 10_000) {
          relevantFileContents[relPath] = fs.readFileSync(fullPath, 'utf-8');
        }
      } catch {
        // skip
      }
    }
  }

  return {
    taskDescription: options.taskDescription,
    constraints: options.constraints ?? [],
    scan,
    relevantFileContents,
  };
}

const MAX_RETRIES = 2;

export async function generatePlan(
  taskId: string,
  context: PlanContext,
): Promise<PlanGenerationOutcome> {
  const userPrompt = formatUserPrompt(context);

  const scannedFiles = Object.entries(context.scan.structure)
    .filter(([, kind]) => kind !== 'directory')
    .map(([relPath]) => relPath);
  const hasTests = context.scan.testPatterns.length > 0;
  const systemPrompt = buildSystemPrompt(scannedFiles, hasTests);

  const model = process.env['STEWARD_MODEL'] || '';
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await callLLM({
        model,
        systemPrompt,
        userPrompt,
        maxTokens: 2048,
        jsonMode: true,
      });

      const parsed = extractJSON(response.content);
      const validated = PlanResponseSchema.parse(parsed);

      const { plan: corrected, warnings, scopeWarning } = validatePlan(
        { ...validated },
        context.scan,
        context.relevantFileContents,
      );

      const evaluation = evaluateRefusal(corrected, warnings, scopeWarning);

      if (evaluation.refused) {
        process.stderr.write(`[steward] plan refused: ${evaluation.refusal!.code} — ${evaluation.refusal!.message}\n`);
        process.stderr.write(`[steward] snapshot: ${JSON.stringify(evaluation.snapshot)}\n`);
        return { kind: 'refused', refusal: evaluation.refusal!, evaluation };
      }

      if (evaluation.nearMiss) {
        process.stderr.write(`[steward] near-miss: plan allowed but signals present — ${JSON.stringify(evaluation.snapshot)}\n`);
      }

      return {
        kind: 'plan',
        evaluation,
        plan: {
          id: crypto.randomUUID(),
          taskId,
          diagnosis: corrected.diagnosis,
          approach: corrected.approach,
          affectedFiles: corrected.affectedFiles,
          checks: corrected.checks as PlannedCheck[],
          riskLevel: corrected.riskLevel,
          scope: corrected.scope,
          status: 'proposed',
          steps: corrected.steps as PlannedStep[],
          createdAt: new Date().toISOString(),
          warnings,
          scopeWarning,
        },
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      if (attempt < MAX_RETRIES && isRetryableError(lastError)) {
        continue;
      }
    }
  }

  const msg = lastError?.message ?? 'unknown error';
  throw new Error(`Plan generation failed after ${MAX_RETRIES + 1} attempts: ${msg}`);
}


function formatUserPrompt(context: PlanContext): string {
  const parts: string[] = [];

  parts.push(`## Task\n${context.taskDescription}`);

  if (context.constraints.length > 0) {
    parts.push(`## Constraints\n${context.constraints.map(c => `- ${c}`).join('\n')}`);
  }

  parts.push(`## Repository: ${context.scan.name}`);
  parts.push(`Total files: ${context.scan.totalFiles}`);
  parts.push(`Languages: ${Object.entries(context.scan.languages).map(([l, s]) => `${l} (${s.files} files)`).join(', ')}`);

  if (context.scan.frameworks.length > 0) {
    parts.push(`Frameworks: ${context.scan.frameworks.join(', ')}`);
  }

  if (context.scan.testCommand) {
    parts.push(`Test command: \`${context.scan.testCommand}\``);
  } else {
    parts.push(`Test command: (none detected — this repo has no test infrastructure)`);
  }

  if (context.scan.testPatterns.length > 0) {
    const tp = context.scan.testPatterns[0];
    parts.push(`Test runner: ${tp.runner}, pattern: ${tp.filePattern}, directory: ${tp.directory}`);
  } else {
    parts.push(`Test runner: (none detected)`);
  }

  parts.push(`## Directory structure\n${Object.keys(context.scan.structure).map(k => `  ${k}`).join('\n')}`);

  if (Object.keys(context.scan.dependencies).length > 0) {
    const topDeps = Object.entries(context.scan.dependencies).slice(0, 20);
    parts.push(`## Key dependencies\n${topDeps.map(([n, v]) => `  ${n}: ${v}`).join('\n')}`);
  }

  if (context.revisionHistory && context.revisionHistory.length > 0) {
    parts.push('## Prior revision feedback (the user rejected previous plans)');
    for (const rev of context.revisionHistory) {
      parts.push(`- [${rev.at}]: "${rev.note}"`);
    }
    parts.push('Address this feedback in your new plan. Do NOT repeat the same approach that was rejected.');
  }

  if (Object.keys(context.relevantFileContents).length > 0) {
    parts.push('## File contents (you have full access to these files — cite them exactly in your diagnosis)');
    for (const [fp, content] of Object.entries(context.relevantFileContents)) {
      const lines = content.split('\n');
      const numbered = lines.map((line, i) => `${i + 1}: ${line}`).join('\n');
      parts.push(`### ${fp}\n\`\`\`\n${numbered}\n\`\`\``);
    }
  }

  return parts.join('\n\n');
}
