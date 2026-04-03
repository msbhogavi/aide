import * as fs from 'node:fs';
import * as path from 'node:path';
import { z } from 'zod';
import type { EngineOptions, RepoScanResult, ReadOnlyResponse } from '@steward/shared';
import { callLLM } from '../llm/client.js';
import { extractJSON, isRetryableError } from '../llm/parse.js';

export interface ReadOnlyContext {
  taskDescription: string;
  scan: RepoScanResult;
  relevantFileContents: Record<string, string>;
}

export function buildReadOnlyContext(
  scan: RepoScanResult,
  options: EngineOptions,
): ReadOnlyContext {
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
    if (kind !== 'directory' && relPath.match(/\.(ts|js|tsx|jsx|py|go|rs|java|rb|swift)$/) && !relPath.includes('node_modules')) {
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
    scan,
    relevantFileContents,
  };
}

function buildReadOnlySystemPrompt(scannedFiles: string[]): string {
  const fileList = scannedFiles.map(f => `  - ${f}`).join('\n');

  return `You are a senior software engineer who reads code carefully and provides precise, evidence-based answers.

You will receive:
1. A question or request for explanation about a codebase
2. A repo scan (structure, languages, frameworks, test patterns, dependencies)
3. Contents of relevant source files

## YOUR OBLIGATIONS
1. Answer ONLY from the code and context you were given. Do not speculate about code you have not seen.
2. CITE file paths exactly as provided — use the exact paths from the ALLOWED FILE PATHS list.
3. When referencing specific code, quote the relevant lines or expressions.
4. Do NOT suggest changes, fixes, refactoring, or modifications. You are answering a question, not proposing edits.
5. If you cannot answer from the provided context, say so explicitly rather than guessing.

## ALLOWED FILE PATHS
These are the ONLY files that exist in this repo. Use these exact paths in your citations.

${fileList}

## RESPONSE FORMAT
Respond with ONLY a JSON object:
{
  "answer": "Your detailed answer here, citing file paths and code.",
  "referencedFiles": ["src/file1.ts", "src/file2.ts"],
  "confidence": "high"
}

- answer: Your grounded explanation. Cite specific files, functions, and line content.
- referencedFiles: Every file path you reference in your answer. Must be exact paths from the list above.
- confidence: "high" if the answer is fully supported by provided code, "medium" if partially supported, "low" if mostly inferred.`;
}

function formatReadOnlyUserPrompt(context: ReadOnlyContext): string {
  const parts: string[] = [];

  parts.push(`## Question\n${context.taskDescription}`);

  parts.push(`## Repository: ${context.scan.name}`);
  parts.push(`Total files: ${context.scan.totalFiles}`);
  parts.push(`Languages: ${Object.entries(context.scan.languages).map(([l, s]) => `${l} (${s.files} files)`).join(', ')}`);

  if (context.scan.frameworks.length > 0) {
    parts.push(`Frameworks: ${context.scan.frameworks.join(', ')}`);
  }

  parts.push(`## Directory structure\n${Object.keys(context.scan.structure).map(k => `  ${k}`).join('\n')}`);

  if (Object.keys(context.scan.dependencies).length > 0) {
    const topDeps = Object.entries(context.scan.dependencies).slice(0, 20);
    parts.push(`## Key dependencies\n${topDeps.map(([n, v]) => `  ${n}: ${v}`).join('\n')}`);
  }

  if (Object.keys(context.relevantFileContents).length > 0) {
    parts.push('## File contents (cite these exact paths in your answer)');
    for (const [fp, content] of Object.entries(context.relevantFileContents)) {
      const lines = content.split('\n');
      const numbered = lines.map((line, i) => `${i + 1}: ${line}`).join('\n');
      parts.push(`### ${fp}\n\`\`\`\n${numbered}\n\`\`\``);
    }
  }

  return parts.join('\n\n');
}

const ReadOnlyResponseSchema = z.object({
  answer: z.string().min(10),
  referencedFiles: z.array(z.string()),
  confidence: z.enum(['high', 'medium', 'low']),
});

export { ReadOnlyResponseSchema };

function validateReferencedFiles(
  referencedFiles: string[],
  scan: RepoScanResult,
): string[] {
  const knownFiles = new Set(Object.keys(scan.structure));
  return referencedFiles.filter(f => knownFiles.has(f));
}

const MODIFICATION_PATTERNS: RegExp[] = [
  /\byou should (change|fix|update|modify|refactor|replace|rewrite)\b/i,
  /\b(fix this|change this|update this) by\b/i,
  /\bI would (recommend|suggest) (changing|fixing|updating|modifying)\b/i,
  /\bhere'?s (how to|the) fix\b/i,
];

export function containsModificationLanguage(answer: string): boolean {
  return MODIFICATION_PATTERNS.some(p => p.test(answer));
}

/**
 * Extract path-like references from answer text and classify them
 * against the scan's known files. A "path-like" string must contain
 * a slash (to avoid matching plain words like "error.message") and
 * end with a file extension.
 */
export function extractCitedPaths(
  answer: string,
  knownFiles: Set<string>,
): { valid: string[]; invalid: string[] } {
  const pathPattern = /(?:^|\s|`|"|'|\()([\w\-.]+\/[\w\-./]+\.\w{1,10})\b/g;
  const valid: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();

  let match;
  while ((match = pathPattern.exec(answer)) !== null) {
    const candidate = match[1];
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    if (knownFiles.has(candidate)) {
      valid.push(candidate);
    } else {
      invalid.push(candidate);
    }
  }

  return { valid, invalid };
}

export interface ReconciliationResult {
  referencedFiles: string[];
  confidence: 'high' | 'medium' | 'low';
  hadHallucinatedPaths: boolean;
  redactedAnswer: string;
}

/**
 * Replace every occurrence of each hallucinated path in the answer
 * with a visible redaction marker so the user never sees a
 * nonexistent file presented as real.
 */
export function redactHallucinatedPaths(
  answer: string,
  invalidPaths: string[],
): string {
  let redacted = answer;
  for (const p of invalidPaths) {
    redacted = redacted.split(p).join('[unknown file]');
  }
  return redacted;
}

/**
 * Reconcile the LLM's claimed referencedFiles with what the answer
 * text actually cites and what exists in the repo scan.
 *
 * - referencedFiles = union of (validated sidecar list) and (valid paths found in answer text)
 * - confidence is downgraded if the answer cites nonexistent paths
 * - hallucinated paths are redacted from the answer text
 */
export function reconcileCitations(
  answer: string,
  sidecarFiles: string[],
  scan: RepoScanResult,
  declaredConfidence: 'high' | 'medium' | 'low',
): ReconciliationResult {
  const knownFiles = new Set(Object.keys(scan.structure));
  const validSidecar = sidecarFiles.filter(f => knownFiles.has(f));
  const cited = extractCitedPaths(answer, knownFiles);

  const merged = new Set([...validSidecar, ...cited.valid]);

  let confidence = declaredConfidence;
  if (cited.invalid.length > 0) {
    confidence = confidence === 'high' ? 'medium' : 'low';
  }

  const redactedAnswer = cited.invalid.length > 0
    ? redactHallucinatedPaths(answer, cited.invalid)
    : answer;

  return {
    referencedFiles: [...merged],
    confidence,
    hadHallucinatedPaths: cited.invalid.length > 0,
    redactedAnswer,
  };
}

export class ReadOnlyUntrustedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReadOnlyUntrustedError';
  }
}

const MAX_RETRIES = 2;

export async function generateReadOnlyResponse(
  taskId: string,
  context: ReadOnlyContext,
): Promise<ReadOnlyResponse> {
  const userPrompt = formatReadOnlyUserPrompt(context);

  const scannedFiles = Object.entries(context.scan.structure)
    .filter(([, kind]) => kind !== 'directory')
    .map(([relPath]) => relPath);
  const systemPrompt = buildReadOnlySystemPrompt(scannedFiles);

  const model = process.env['STEWARD_MODEL'] || '';
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await callLLM({
        model,
        systemPrompt,
        userPrompt,
        maxTokens: 4096,
        jsonMode: true,
      });

      const parsed = extractJSON(response.content);
      const validated = ReadOnlyResponseSchema.parse(parsed);

      if (containsModificationLanguage(validated.answer)) {
        if (attempt < MAX_RETRIES) {
          process.stderr.write(`[steward] read-only response contained modification language (attempt ${attempt + 1}), retrying\n`);
          continue;
        }
        throw new ReadOnlyUntrustedError(
          'Read-only response contained modification suggestions after all retry attempts. ' +
          'The model could not produce a response within read-only safety boundaries.',
        );
      }

      const reconciled = reconcileCitations(
        validated.answer,
        validated.referencedFiles,
        context.scan,
        validated.confidence,
      );

      if (reconciled.hadHallucinatedPaths) {
        process.stderr.write(`[steward] read-only response cited nonexistent files — redacted and confidence downgraded to ${reconciled.confidence}\n`);
      }

      return {
        taskId,
        answer: reconciled.redactedAnswer,
        referencedFiles: reconciled.referencedFiles,
        confidence: reconciled.confidence,
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      if (attempt < MAX_RETRIES && isRetryableError(lastError)) {
        continue;
      }
    }
  }

  const msg = lastError?.message ?? 'unknown error';
  throw new Error(`Read-only response generation failed after ${MAX_RETRIES + 1} attempts: ${msg}`);
}
