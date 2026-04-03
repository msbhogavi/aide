import type { PlanWarning, RepoScanResult, RiskLevel, EngineRefusal, RefusalEvaluation } from '@steward/shared';

interface RawPlan {
  diagnosis: string;
  approach: string;
  affectedFiles: string[];
  checks: Array<{ command: string; description: string }>;
  riskLevel: RiskLevel;
  scope: 'small' | 'medium' | 'large';
  steps: Array<{ description: string; type: string; targetFiles?: string[] }>;
}

export interface ValidationResult {
  plan: RawPlan;
  warnings: PlanWarning[];
  scopeWarning: string | null;
}

export function validatePlan(
  raw: RawPlan,
  scan: RepoScanResult,
  fileContents: Record<string, string>,
): ValidationResult {
  const warnings: PlanWarning[] = [];
  let scopeWarning: string | null = null;
  const knownFiles = new Set(
    Object.entries(scan.structure)
      .filter(([, kind]) => kind !== 'directory')
      .map(([relPath]) => relPath),
  );

  // --- 1. affectedFiles validation ---
  const correctedFiles: string[] = [];
  for (const claimed of raw.affectedFiles) {
    if (knownFiles.has(claimed)) {
      correctedFiles.push(claimed);
      continue;
    }

    const match = fuzzyMatchFile(claimed, knownFiles);
    if (match) {
      warnings.push({
        code: 'file_corrected',
        message: `"${claimed}" corrected to "${match}" (matched from repo scan)`,
        field: 'affectedFiles',
        original: claimed,
        corrected: match,
      });
      correctedFiles.push(match);
    } else {
      warnings.push({
        code: 'file_not_found',
        message: `"${claimed}" does not exist in the repo scan — removed`,
        field: 'affectedFiles',
        original: claimed,
      });
    }
  }
  raw.affectedFiles = correctedFiles;

  // --- Validate step targetFiles too ---
  for (let i = 0; i < raw.steps.length; i++) {
    const step = raw.steps[i];
    if (!step.targetFiles) continue;
    const correctedTargets: string[] = [];
    for (const claimed of step.targetFiles) {
      if (knownFiles.has(claimed)) {
        correctedTargets.push(claimed);
        continue;
      }
      const match = fuzzyMatchFile(claimed, knownFiles);
      if (match) {
        warnings.push({
          code: 'file_corrected',
          message: `Step ${i + 1}: "${claimed}" corrected to "${match}"`,
          field: `steps[${i}].targetFiles`,
          original: claimed,
          corrected: match,
        });
        correctedTargets.push(match);
      }
    }
    step.targetFiles = correctedTargets;
  }

  // --- 2. Risk escalation ---
  const hasTests = scan.testPatterns.length > 0;
  const hasTestCommand = !!scan.testCommand;

  if (!hasTests && !hasTestCommand) {
    warnings.push({
      code: 'no_test_command',
      message: 'No test runner or test files detected in this repo',
      field: 'checks',
    });
  }

  if (!hasTests) {
    const escalatedRisk = escalateRisk(raw.riskLevel);
    if (escalatedRisk !== raw.riskLevel) {
      warnings.push({
        code: 'risk_escalated',
        message: `Risk escalated from "${raw.riskLevel}" to "${escalatedRisk}" — no test coverage detected`,
        field: 'riskLevel',
        original: raw.riskLevel,
        corrected: escalatedRisk,
      });
      raw.riskLevel = escalatedRisk;
    }
  }

  // --- 3. Citation grounding ---
  const allKnownPaths = Array.from(knownFiles);
  const providedFiles = Object.keys(fileContents);

  checkCitationGrounding(raw.diagnosis, 'diagnosis', allKnownPaths, providedFiles, warnings);
  checkCitationGrounding(raw.approach, 'approach', allKnownPaths, providedFiles, warnings);

  for (let i = 0; i < raw.steps.length; i++) {
    checkCitationGrounding(
      raw.steps[i].description,
      `steps[${i}].description`,
      allKnownPaths,
      providedFiles,
      warnings,
    );
  }

  // --- 4. Scope detection: is the task outside the repo's capabilities? ---
  scopeWarning = detectScopeWarning(raw, scan, warnings);

  return { plan: raw, warnings, scopeWarning };
}

function fuzzyMatchFile(claimed: string, known: Set<string>): string | null {
  const claimedNorm = claimed.replace(/\\/g, '/').toLowerCase();
  const claimedBasename = claimedNorm.split('/').pop() ?? '';

  let bestMatch: string | null = null;
  let bestScore = 0;

  for (const real of known) {
    const realNorm = real.toLowerCase();
    const realBasename = realNorm.split('/').pop() ?? '';

    // Exact basename match (e.g., "user.ts" vs "user-service.ts" won't match,
    // but "config.ts" in different dirs would)
    if (realBasename === claimedBasename) {
      return real;
    }

    // Suffix match (claimed "user.ts" matches "src/user-service.ts" only if claimed is a suffix)
    if (realNorm.endsWith(claimedNorm)) {
      return real;
    }

    // Partial: claimed is contained in real path, or shares meaningful overlap
    if (realNorm.includes(claimedBasename) && claimedBasename.length > 3) {
      const score = claimedBasename.length / realBasename.length;
      if (score > bestScore) {
        bestScore = score;
        bestMatch = real;
      }
    }
  }

  return bestScore > 0.5 ? bestMatch : null;
}

function escalateRisk(current: RiskLevel): RiskLevel {
  switch (current) {
    case 'low': return 'medium';
    case 'medium': return 'high';
    case 'high': return 'high';
  }
}

const FILE_PATH_PATTERN = /(?:^|\s|['"`(])([a-zA-Z0-9_\-./]+\.[a-zA-Z]{1,5})(?:['"`),:\s]|$)/g;

function checkCitationGrounding(
  text: string,
  field: string,
  allKnownPaths: string[],
  providedFiles: string[],
  warnings: PlanWarning[],
): void {
  const cited = new Set<string>();

  for (const match of text.matchAll(FILE_PATH_PATTERN)) {
    const candidate = match[1];
    if (candidate.includes('/') || candidate.match(/\.(ts|js|tsx|jsx|json|css|html|py|go|rs|rb|java)$/)) {
      cited.add(candidate);
    }
  }

  for (const ref of cited) {
    const refNorm = ref.toLowerCase();
    const existsInScan = allKnownPaths.some(p => p.toLowerCase() === refNorm || p.toLowerCase().endsWith('/' + refNorm));
    const existsInProvided = providedFiles.some(p => p.toLowerCase() === refNorm || p.toLowerCase().endsWith('/' + refNorm));

    if (!existsInScan && !existsInProvided) {
      warnings.push({
        code: 'ungrounded_reference',
        message: `"${ref}" referenced in ${field} but not found in repo scan`,
        field,
        original: ref,
      });
    }
  }
}

/**
 * M3: scopeWarning remains advisory — it surfaces risk to the UI
 * and feeds into evaluateRefusal() for hard-stop decisions.
 *
 * evaluateRefusal() handles engine-level blocking for:
 * - targets_nonexistent_code: all affected files removed by validation
 * - high_risk_without_verification: high risk + zero checks + scope warning
 *
 * TRUST DEBT (M3.1): ungrounded_greenfield refusal requires domainTermOverlap
 * and dependencyAnchorMatch signals not yet implemented. Deferred until
 * predicate quality is validated. See m3-refusal-rules.md.
 */
const CREATION_SIGNALS = [
  /\bcreate\b.*\bnew\b/i,
  /\bnew\b.*\b(file|module|service|server|endpoint|component|class)\b/i,
  /\badd\b.*\b(server|api|endpoint|http|websocket|database|service)\b/i,
  /\bno\b.*\b(existing|current)\b.*\b(code|implementation|server|module)\b/i,
  /\bdoes\s*n.t\s*exist/i,
  /\bnot\s+found\s+in\b.*\brepo\b/i,
];

function detectScopeWarning(
  raw: RawPlan,
  scan: RepoScanResult,
  warnings: PlanWarning[],
): string | null {
  const signals: string[] = [];

  const ungroundedCount = warnings.filter(w => w.code === 'ungrounded_reference').length;
  const removedFileCount = warnings.filter(w => w.code === 'file_not_found').length;

  if (removedFileCount > 0 && raw.affectedFiles.length === 0) {
    signals.push('All referenced files were removed by validation — the plan targets code that does not exist.');
  }

  const diagLower = raw.diagnosis.toLowerCase();
  const approachLower = raw.approach.toLowerCase();
  const combined = diagLower + ' ' + approachLower;

  for (const pattern of CREATION_SIGNALS) {
    if (pattern.test(combined)) {
      signals.push('The plan appears to create new functionality rather than modify existing code.');
      break;
    }
  }

  if (ungroundedCount >= 3) {
    signals.push(`${ungroundedCount} file references in the plan do not match any file in this repo.`);
  }

  if (raw.riskLevel === 'high' && raw.checks.length === 0) {
    signals.push('High-risk plan with no verification checks defined.');
  }

  if (signals.length === 0) return null;

  return 'This task may be outside the scope of this repository. '
    + signals.join(' ')
    + ' Consider rejecting and breaking this into smaller, verifiable tasks.';
}

/**
 * Evaluate whether the validated plan should be hard-refused by the engine.
 * Always returns a RefusalEvaluation with signal snapshot — for both refused
 * and allowed plans. This makes the safety boundary observable for calibration.
 *
 * Refusal requires convergent signals — no single heuristic triggers a block.
 */
export function evaluateRefusal(
  raw: RawPlan,
  warnings: PlanWarning[],
  scopeWarning: string | null,
): RefusalEvaluation {
  const removedFileCount = warnings.filter(w => w.code === 'file_not_found').length;

  const snapshot = {
    affectedFilesAfterValidation: raw.affectedFiles.length,
    removedFileCount,
    riskLevel: raw.riskLevel,
    checksCount: raw.checks.length,
    scopeWarning: scopeWarning !== null,
  };

  const p1 = raw.affectedFiles.length === 0;
  const p2 = raw.riskLevel === 'high' && raw.checks.length === 0 && scopeWarning !== null;

  const predicates = {
    targets_nonexistent_code: p1,
    high_risk_without_verification: p2,
  };

  if (p1) {
    const removedFiles = warnings
      .filter(w => w.code === 'file_not_found')
      .map(w => w.original)
      .filter((v): v is string => v != null);

    return {
      refused: true,
      refusal: {
        code: 'targets_nonexistent_code',
        message: removedFiles.length > 0
          ? `Plan blocked: all ${removedFiles.length} referenced file(s) do not exist in this repository.`
          : 'Plan blocked: no files in the plan match any file in this repository.',
        signals: removedFiles.length > 0
          ? removedFiles.map(f => `Not found: ${f}`)
          : ['No affected files after validation'],
      },
      nearMiss: false,
      predicates,
      snapshot,
    };
  }

  if (p2) {
    return {
      refused: true,
      refusal: {
        code: 'high_risk_without_verification',
        message: 'Plan blocked: high risk with no verification checks and scope concerns detected.',
        signals: [
          `Risk level: ${raw.riskLevel}`,
          'Verification checks: none defined',
          `Scope: ${scopeWarning}`,
        ],
      },
      nearMiss: false,
      predicates,
      snapshot,
    };
  }

  // Near miss: at least one predicate input was partially true but
  // convergence threshold wasn't met.
  const nearMiss = scopeWarning !== null
    || removedFileCount > 0
    || (raw.riskLevel === 'high' && raw.checks.length === 0);

  return {
    refused: false,
    refusal: null,
    nearMiss,
    predicates,
    snapshot,
  };
}
