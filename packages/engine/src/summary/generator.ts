import type { Plan, TestStatus } from '@steward/shared';
import { callLLM } from '../llm/client.js';

const MAX_DIFF_CHARS = 2000;
const MAX_TEST_OUTPUT_CHARS = 800;

function compactDiff(diff: string, changedFiles: string[]): string {
  const meaningful = diff
    .split('\n')
    .filter(line => !line.startsWith('diff --git a/node_modules/') &&
                    !line.startsWith('+++ b/node_modules/') &&
                    !line.startsWith('--- a/node_modules/'))
    .join('\n');

  if (meaningful.length <= MAX_DIFF_CHARS) return meaningful;

  const truncated = meaningful.slice(0, MAX_DIFF_CHARS);
  const lastNewline = truncated.lastIndexOf('\n');
  const clean = lastNewline > 0 ? truncated.slice(0, lastNewline) : truncated;

  return `${clean}\n\n[diff truncated — ${changedFiles.length} file(s) total: ${changedFiles.join(', ')}]`;
}

function compactTestOutput(testOutput: string, testStatus: TestStatus): string {
  if (testOutput === '(no tests run)') return 'No tests were run.';

  const lines = testOutput.split('\n');
  const relevant = lines.filter(line => {
    const trimmed = line.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('npm warn')) return false;
    if (/test files?\s/i.test(trimmed)) return true;
    if (/tests?\s.*(?:passed|failed)/i.test(trimmed)) return true;
    if (/^\$\s/.test(trimmed)) return true;
    if (/duration/i.test(trimmed)) return true;
    if (testStatus === 'fail' && /(?:error|fail|✗|×|FAIL)/i.test(trimmed)) return true;
    return false;
  });

  if (relevant.length > 0) {
    const joined = relevant.join('\n');
    return joined.length <= MAX_TEST_OUTPUT_CHARS
      ? joined
      : joined.slice(0, MAX_TEST_OUTPUT_CHARS) + '\n[output truncated]';
  }

  if (testOutput.length <= MAX_TEST_OUTPUT_CHARS) return testOutput;
  return testOutput.slice(-MAX_TEST_OUTPUT_CHARS) + '\n[output truncated]';
}

function buildSummaryPrompt(
  plan: Plan,
  diff: string,
  changedFiles: string[],
  testStatus: TestStatus,
  testOutput: string,
): string {
  const compDiff = compactDiff(diff, changedFiles);
  const compTest = compactTestOutput(testOutput, testStatus);

  return `Summarize this code change for a human code reviewer.

## Diagnosis
${plan.diagnosis}

## Approach
${plan.approach}

## Files changed
${changedFiles.map(f => `- ${f}`).join('\n')}

## Diff
${compDiff}

## Verification
Status: ${testStatus}
${compTest}

Write a concise summary (3–6 sentences) that a reviewer can act on.

Rules:
- Write in third person ("Fixed...", "Updated...", not "I have...")
- Do not pad with filler sentences like "No additional risks were identified"
- Mention at least one specific file and what changed in it
- State the verification result truthfully (tests passed, failed, or not run)
- Note any caveats or risks only if they are real
- Do NOT mention changes that are not in the diff
- Do NOT use code blocks or markdown formatting
- Write plain text only`;
}

function formatTestStatusLabel(status: TestStatus): string {
  return status === 'not_run' ? 'not run' : status;
}

export async function generateTaskSummary(
  plan: Plan,
  diff: string,
  changedFiles: string[],
  testStatus: TestStatus,
  testOutput: string,
  branch: string,
): Promise<string> {
  const fallback = `Task completed. Tests: ${formatTestStatusLabel(testStatus)}. Branch: ${branch}`;

  try {
    const model = process.env['STEWARD_FAST_MODEL']
      || process.env['CIRCUIT_FAST_MODEL']
      || '';
    const response = await callLLM({
      model,
      systemPrompt: 'You summarize code changes concisely for human reviewers. Be specific, truthful, and brief.',
      userPrompt: buildSummaryPrompt(plan, diff, changedFiles, testStatus, testOutput),
      maxTokens: 512,
    });

    const summary = response.content.trim();
    if (!summary) {
      process.stderr.write('[steward] summary generation returned empty; using template fallback\n');
      return fallback;
    }

    return summary;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[steward] summary generation failed (${message}); using template fallback\n`);
    return fallback;
  }
}
