import type { Plan, Step, Checkpoint, ReviewSummary } from '@steward/shared';

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';

export function printPlan(plan: Plan): void {
  const riskColor = plan.riskLevel === 'low' ? GREEN
    : plan.riskLevel === 'medium' ? YELLOW
    : RED;

  console.log('');
  console.log(`${BOLD}╔══════════════════════════════════════════════════╗${RESET}`);
  console.log(`${BOLD}║  STEWARD — Plan Proposal                         ║${RESET}`);
  console.log(`${BOLD}╠══════════════════════════════════════════════════╣${RESET}`);
  console.log(`${BOLD}║${RESET}`);
  console.log(`${BOLD}║${RESET}  ${BOLD}Diagnosis:${RESET}`);
  console.log(`${BOLD}║${RESET}  ${plan.diagnosis}`);
  console.log(`${BOLD}║${RESET}`);
  console.log(`${BOLD}║${RESET}  ${BOLD}Approach:${RESET}`);
  console.log(`${BOLD}║${RESET}  ${plan.approach}`);
  console.log(`${BOLD}║${RESET}`);
  console.log(`${BOLD}║${RESET}  ${BOLD}Risk:${RESET} ${riskColor}${plan.riskLevel}${RESET}  ${BOLD}Scope:${RESET} ${plan.scope}`);
  console.log(`${BOLD}║${RESET}`);
  console.log(`${BOLD}║${RESET}  ${BOLD}Will change:${RESET}`);
  for (const f of plan.affectedFiles) {
    console.log(`${BOLD}║${RESET}  ${CYAN}•${RESET} ${f}`);
  }
  console.log(`${BOLD}║${RESET}`);
  console.log(`${BOLD}║${RESET}  ${BOLD}Will verify:${RESET}`);
  if (plan.checks.length === 0) {
    console.log(`${BOLD}║${RESET}  ${DIM}(no test runner detected)${RESET}`);
  }
  for (const c of plan.checks) {
    console.log(`${BOLD}║${RESET}  ${DIM}$${RESET} ${c.command}  ${DIM}(${c.description})${RESET}`);
  }
  console.log(`${BOLD}║${RESET}`);
  console.log(`${BOLD}║${RESET}  ${BOLD}Steps:${RESET}`);
  for (let i = 0; i < plan.steps.length; i++) {
    const s = plan.steps[i];
    console.log(`${BOLD}║${RESET}  ${DIM}${i + 1}.${RESET} [${s.type}] ${s.description}`);
  }

  if (plan.warnings && plan.warnings.length > 0) {
    console.log(`${BOLD}║${RESET}`);
    console.log(`${BOLD}║${RESET}  ${YELLOW}${BOLD}Validation notes:${RESET}`);
    for (const w of plan.warnings) {
      const icon = w.code === 'risk_escalated' || w.code === 'no_test_command'
        ? `${YELLOW}▲${RESET}`
        : w.code === 'file_corrected'
        ? `${CYAN}~${RESET}`
        : w.code === 'ungrounded_reference'
        ? `${RED}?${RESET}`
        : `${YELLOW}!${RESET}`;
      console.log(`${BOLD}║${RESET}  ${icon} ${w.message}`);
    }
  }

  console.log(`${BOLD}║${RESET}`);
  console.log(`${BOLD}╠══════════════════════════════════════════════════╣${RESET}`);
  console.log(`${BOLD}║${RESET}  ${GREEN}[a]${RESET} Approve   ${YELLOW}[e]${RESET} Edit constraints   ${RED}[r]${RESET} Reject`);
  console.log(`${BOLD}╚══════════════════════════════════════════════════╝${RESET}`);
  console.log('');
}

export function printStepProgress(step: Step): void {
  const icon = step.status === 'completed' ? `${GREEN}✓${RESET}`
    : step.status === 'failed' ? `${RED}✗${RESET}`
    : `${YELLOW}…${RESET}`;

  const duration = step.durationMs ? `${DIM}(${step.durationMs}ms, ${step.route})${RESET}` : '';
  console.log(`  ${icon} Step ${step.index + 1}: ${step.description}  ${duration}`);
}

export function printCheckpoint(checkpoint: Checkpoint): void {
  console.log(`  ${CYAN}◆${RESET} Checkpoint #${checkpoint.index}: ${checkpoint.summary}`);
}

export function printReview(review: ReviewSummary): void {
  const testIcon = review.testStatus === 'pass' ? `${GREEN}✓${RESET}`
    : review.testStatus === 'fail' ? `${RED}✗${RESET}`
    : `${YELLOW}—${RESET}`;

  console.log('');
  console.log(`${BOLD}╔══════════════════════════════════════════════════╗${RESET}`);
  console.log(`${BOLD}║  STEWARD — Review                                ║${RESET}`);
  console.log(`${BOLD}╠══════════════════════════════════════════════════╣${RESET}`);
  console.log(`${BOLD}║${RESET}`);
  console.log(`${BOLD}║${RESET}  ${BOLD}Tests:${RESET} ${testIcon} ${review.testStatus}`);
  console.log(`${BOLD}║${RESET}`);
  console.log(`${BOLD}║${RESET}  ${BOLD}Changed files:${RESET}`);
  for (const f of review.changedFiles) {
    console.log(`${BOLD}║${RESET}  ${CYAN}•${RESET} ${f}`);
  }
  console.log(`${BOLD}║${RESET}`);
  console.log(`${BOLD}║${RESET}  ${BOLD}Diff:${RESET}`);
  for (const line of review.diff.split('\n').slice(0, 30)) {
    const color = line.startsWith('+') ? GREEN
      : line.startsWith('-') ? RED
      : '';
    console.log(`${BOLD}║${RESET}  ${color}${line}${RESET}`);
  }
  console.log(`${BOLD}║${RESET}`);
  console.log(`${BOLD}║${RESET}  ${BOLD}Rationale:${RESET}`);
  console.log(`${BOLD}║${RESET}  ${review.rationale}`);
  console.log(`${BOLD}║${RESET}`);
  console.log(`${BOLD}║${RESET}  ${BOLD}Checkpoints:${RESET}`);
  for (const cp of review.checkpoints) {
    console.log(`${BOLD}║${RESET}  [${cp.index}] ${cp.summary}`);
  }
  console.log(`${BOLD}║${RESET}`);
  console.log(`${BOLD}╠══════════════════════════════════════════════════╣${RESET}`);
  console.log(`${BOLD}║${RESET}  ${GREEN}[a]${RESET} Accept  ${YELLOW}[b]${RESET} Roll back  ${RED}[s]${RESET} Stop`);
  console.log(`${BOLD}╚══════════════════════════════════════════════════╝${RESET}`);
  console.log('');
}

export function printError(phase: string, message: string): void {
  console.error(`\n${RED}${BOLD}Error during ${phase}:${RESET} ${message}\n`);
}

export function printSuccess(message: string): void {
  console.log(`\n${GREEN}${BOLD}✓${RESET} ${message}\n`);
}

export function printInfo(message: string): void {
  console.log(`${DIM}${message}${RESET}`);
}
