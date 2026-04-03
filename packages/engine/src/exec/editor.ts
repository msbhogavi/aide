import * as fs from 'node:fs';
import * as path from 'node:path';
import { z } from 'zod';
import type { Plan, RepoScanResult } from '@steward/shared';
import { callLLM } from '../llm/client.js';

export interface EditResult {
  filePath: string;
  original: string;
  modified: string;
  applied: boolean;
  error?: string;
}

const EditResponseSchema = z.object({
  edits: z.array(z.object({
    filePath: z.string(),
    search: z.string().min(1),
    replace: z.string(),
  })).min(1),
});

function buildEditPrompt(
  plan: Plan,
  fileContents: Record<string, string>,
  retryHint?: string,
): string {
  const retrySection = retryHint
    ? `\n## PREVIOUS ATTEMPT FAILED\nThe following error occurred on the previous attempt. Fix your search strings accordingly:\n${retryHint}\n`
    : '';

  return `You are applying a code fix. You have a plan and the file contents. Produce exact search-and-replace edits.

## Plan
Diagnosis: ${plan.diagnosis}
Approach: ${plan.approach}

## Files to edit
${plan.affectedFiles.map(f => `- ${f}`).join('\n')}
${retrySection}
## Current file contents
${Object.entries(fileContents).map(([fp, content]) => {
  const numbered = content.split('\n').map((line, i) => `${i + 1}: ${line}`).join('\n');
  return `### ${fp}\n\`\`\`\n${numbered}\n\`\`\``;
}).join('\n\n')}

Respond with ONLY a JSON object:
{
  "edits": [
    {
      "filePath": "src/math.ts",
      "search": "return a - b;",
      "replace": "return a + b;"
    }
  ]
}

Rules:
- "search" must be an EXACT substring of the current file content. Copy it character-for-character including whitespace and indentation.
- If multiple edits target the same file, each "search" must match a DISTINCT region. After edit N is applied, edit N+1 searches the modified content.
- "replace" is what it should become.
- Only edit files listed in the plan's affectedFiles.
- Make the minimum change needed. Do not rewrite entire files.
- Do NOT include text outside the JSON.`;
}

export async function generateAndApplyEdits(
  plan: Plan,
  worktreePath: string,
  scan: RepoScanResult,
  retryHint?: string,
): Promise<EditResult[]> {
  const fileContents: Record<string, string> = {};
  for (const fp of plan.affectedFiles) {
    try {
      fileContents[fp] = fs.readFileSync(path.join(worktreePath, fp), 'utf-8');
    } catch {
      // file doesn't exist in worktree
    }
  }

  if (Object.keys(fileContents).length === 0) {
    return [{
      filePath: plan.affectedFiles[0] ?? 'unknown',
      original: '',
      modified: '',
      applied: false,
      error: 'No affected files found in worktree',
    }];
  }

  const model = process.env['STEWARD_MODEL'] || '';
  const response = await callLLM({
    model,
    systemPrompt: 'You are a precise code editor. Output only valid JSON with search-and-replace edits.',
    userPrompt: buildEditPrompt(plan, fileContents, retryHint),
    maxTokens: 2048,
    jsonMode: true,
  });

  const parsed = extractEditJSON(response.content);
  const validated = EditResponseSchema.parse(parsed);

  const results: EditResult[] = [];

  for (const edit of validated.edits) {
    const fullPath = path.join(worktreePath, edit.filePath);

    // Re-read from disk each time so sequential edits to the same file see prior changes
    let current: string;
    try {
      current = fs.readFileSync(fullPath, 'utf-8');
    } catch {
      results.push({
        filePath: edit.filePath,
        original: '',
        modified: '',
        applied: false,
        error: `File not readable: ${edit.filePath}`,
      });
      continue;
    }

    if (!current.includes(edit.search)) {
      results.push({
        filePath: edit.filePath,
        original: current,
        modified: '',
        applied: false,
        error: `Search string not found in ${edit.filePath}: "${edit.search.slice(0, 80)}"`,
      });
      continue;
    }

    const modified = current.replace(edit.search, edit.replace);
    fs.writeFileSync(fullPath, modified, 'utf-8');

    results.push({
      filePath: edit.filePath,
      original: current,
      modified,
      applied: true,
    });
  }

  return results;
}

function extractEditJSON(content: string): unknown {
  const trimmed = content.trim();

  try { return JSON.parse(trimmed); } catch { /* fall through */ }

  const fenceMatch = trimmed.match(/```(?:json)?\s*\n?([\s\S]*?)```/);
  if (fenceMatch) {
    try { return JSON.parse(fenceMatch[1].trim()); } catch { /* fall through */ }
  }

  const braceStart = trimmed.indexOf('{');
  const braceEnd = trimmed.lastIndexOf('}');
  if (braceStart !== -1 && braceEnd > braceStart) {
    try { return JSON.parse(trimmed.slice(braceStart, braceEnd + 1)); } catch { /* fall through */ }
  }

  throw new Error(`Could not extract edit JSON from LLM response`);
}
