import { strict as assert } from 'node:assert';
import { z } from 'zod';
import {
  buildReadOnlyContext,
  ReadOnlyResponseSchema,
  containsModificationLanguage,
  extractCitedPaths,
  reconcileCitations,
  redactHallucinatedPaths,
  ReadOnlyUntrustedError,
} from '../src/read-only/responder.js';
import type { RepoScanResult, EngineOptions } from '@steward/shared';

function makeScan(overrides?: Partial<RepoScanResult>): RepoScanResult {
  return {
    rootPath: '/tmp/test-repo',
    name: 'test-repo',
    structure: {
      'src': 'directory',
      'src/index.ts': 'typescript',
      'src/utils.ts': 'typescript',
      'src/config.json': 'json',
      'README.md': 'markdown',
    },
    languages: { typescript: { files: 2, lines: 100 } },
    frameworks: [],
    testPatterns: [],
    dependencies: {},
    totalFiles: 4,
    testCommand: null,
    ...overrides,
  };
}

function makeOptions(overrides?: Partial<EngineOptions>): EngineOptions {
  return {
    repoPath: '/tmp/test-repo',
    taskDescription: 'What does this repo do?',
    ...overrides,
  };
}

// ─── Part 1: buildReadOnlyContext ───────────────────────────────────

console.log('Part 1: buildReadOnlyContext');

{
  const scan = makeScan();
  const options = makeOptions();
  const ctx = buildReadOnlyContext(scan, options);

  assert.strictEqual(ctx.taskDescription, 'What does this repo do?');
  assert.strictEqual(ctx.scan, scan);
  assert.ok(typeof ctx.relevantFileContents === 'object');
}
console.log('  context has expected shape');

{
  const scan = makeScan();
  const options = makeOptions();
  const ctx = buildReadOnlyContext(scan, options);

  assert.ok(!('constraints' in ctx), 'read-only context must not carry constraints');
  assert.ok(!('revisionHistory' in ctx), 'read-only context must not carry revisionHistory');
}
console.log('  context excludes change-mode fields');

// ─── Part 2: ReadOnlyResponseSchema ─────────────────────────────────

console.log('Part 2: ReadOnlyResponseSchema');

{
  const valid = {
    answer: 'The repo implements a task runner with plan-and-execute architecture. See src/index.ts for the entry point.',
    referencedFiles: ['src/index.ts'],
    confidence: 'high',
  };
  const result = ReadOnlyResponseSchema.parse(valid);
  assert.strictEqual(result.answer, valid.answer);
  assert.deepStrictEqual(result.referencedFiles, ['src/index.ts']);
  assert.strictEqual(result.confidence, 'high');
}
console.log('  accepts valid response');

{
  const valid = {
    answer: 'This is a monorepo structure.',
    referencedFiles: [],
    confidence: 'medium',
  };
  const result = ReadOnlyResponseSchema.parse(valid);
  assert.deepStrictEqual(result.referencedFiles, []);
}
console.log('  accepts empty referencedFiles');

{
  const invalid = {
    answer: 'short',
    referencedFiles: ['src/index.ts'],
    confidence: 'high',
  };
  assert.throws(
    () => ReadOnlyResponseSchema.parse(invalid),
    /too_small/,
    'should reject answer shorter than 10 chars',
  );
}
console.log('  rejects answer too short');

{
  const invalid = {
    answer: 'Valid answer that is long enough',
    referencedFiles: ['src/index.ts'],
    confidence: 'very_high',
  };
  assert.throws(
    () => ReadOnlyResponseSchema.parse(invalid),
    /invalid_enum_value/,
    'should reject invalid confidence value',
  );
}
console.log('  rejects invalid confidence');

{
  const missing = {
    answer: 'Valid answer that is long enough',
    confidence: 'high',
  };
  assert.throws(
    () => ReadOnlyResponseSchema.parse(missing),
    /required/i,
    'should reject missing referencedFiles',
  );
}
console.log('  rejects missing referencedFiles');

// ─── Part 3: Referenced file validation ─────────────────────────────

console.log('Part 3: Referenced file validation');

{
  const scan = makeScan();
  const knownFiles = new Set(Object.keys(scan.structure));

  const refs = ['src/index.ts', 'src/utils.ts'];
  const valid = refs.filter(f => knownFiles.has(f));
  assert.deepStrictEqual(valid, refs, 'all valid files should pass');
}
console.log('  valid files pass through');

{
  const scan = makeScan();
  const knownFiles = new Set(Object.keys(scan.structure));

  const refs = ['src/index.ts', 'src/nonexistent.ts', 'fake/path.ts'];
  const valid = refs.filter(f => knownFiles.has(f));
  assert.deepStrictEqual(valid, ['src/index.ts'], 'only existing files should survive');
}
console.log('  invalid files are filtered out');

{
  const scan = makeScan();
  const knownFiles = new Set(Object.keys(scan.structure));

  const refs: string[] = [];
  const valid = refs.filter(f => knownFiles.has(f));
  assert.deepStrictEqual(valid, [], 'empty input produces empty output');
}
console.log('  empty input produces empty output');

// ─── Part 4: Modification language detection (production guard) ──────

console.log('Part 4: Modification language detection (production)');

{
  const clean = 'The add function in src/math.ts returns a - b on line 3. This is the subtraction operator.';
  assert.ok(!containsModificationLanguage(clean), 'clean answer should not trigger');
}
console.log('  clean answer passes');

{
  const dirty = 'You should change the operator from - to + in the add function.';
  assert.ok(containsModificationLanguage(dirty), 'modification language should trigger');
}
console.log('  modification language detected');

{
  const dirty2 = "Here's the fix: replace return a - b with return a + b.";
  assert.ok(containsModificationLanguage(dirty2), 'fix suggestion should trigger');
}
console.log('  fix suggestion detected');

{
  const clean2 = 'The function uses the subtraction operator, which explains why the test fails.';
  assert.ok(!containsModificationLanguage(clean2), 'explanation of causality should not trigger');
}
console.log('  causal explanation passes');

// ─── Part 5: Answer citation extraction ─────────────────────────────

console.log('Part 5: Answer citation extraction');

{
  const scan = makeScan();
  const knownFiles = new Set(Object.keys(scan.structure));
  const answer = 'The entry point is in src/index.ts which imports from src/utils.ts.';
  const result = extractCitedPaths(answer, knownFiles);
  assert.deepStrictEqual(result.valid.sort(), ['src/index.ts', 'src/utils.ts']);
  assert.deepStrictEqual(result.invalid, []);
}
console.log('  extracts valid paths from answer text');

{
  const scan = makeScan();
  const knownFiles = new Set(Object.keys(scan.structure));
  const answer = 'See src/index.ts and src/nonexistent.ts for details.';
  const result = extractCitedPaths(answer, knownFiles);
  assert.deepStrictEqual(result.valid, ['src/index.ts']);
  assert.deepStrictEqual(result.invalid, ['src/nonexistent.ts']);
}
console.log('  separates valid from hallucinated paths');

{
  const scan = makeScan();
  const knownFiles = new Set(Object.keys(scan.structure));
  const answer = 'The error message says "connection failed". No file references here.';
  const result = extractCitedPaths(answer, knownFiles);
  assert.deepStrictEqual(result.valid, []);
  assert.deepStrictEqual(result.invalid, []);
}
console.log('  plain text without paths returns empty');

{
  const scan = makeScan();
  const knownFiles = new Set(Object.keys(scan.structure));
  const answer = 'Check `src/index.ts` and `src/index.ts` again.';
  const result = extractCitedPaths(answer, knownFiles);
  assert.strictEqual(result.valid.length, 1, 'deduplicates repeated paths');
}
console.log('  deduplicates repeated paths');

// ─── Part 6: Citation reconciliation ────────────────────────────────

console.log('Part 6: Citation reconciliation');

{
  const scan = makeScan();
  const answer = 'The entry point is src/index.ts.';
  const sidecar = ['src/index.ts'];
  const result = reconcileCitations(answer, sidecar, scan, 'high');
  assert.deepStrictEqual(result.referencedFiles, ['src/index.ts']);
  assert.strictEqual(result.confidence, 'high');
  assert.strictEqual(result.hadHallucinatedPaths, false);
  assert.strictEqual(result.redactedAnswer, answer, 'clean answer is returned unchanged');
}
console.log('  consistent citations preserve confidence');

{
  const scan = makeScan();
  const answer = 'See src/index.ts and src/fake.ts for details.';
  const sidecar = ['src/index.ts', 'src/fake.ts'];
  const result = reconcileCitations(answer, sidecar, scan, 'high');
  assert.ok(result.referencedFiles.includes('src/index.ts'));
  assert.ok(!result.referencedFiles.includes('src/fake.ts'), 'hallucinated path removed from sidecar');
  assert.strictEqual(result.hadHallucinatedPaths, true);
  assert.strictEqual(result.confidence, 'medium', 'high downgraded to medium on hallucination');
  assert.ok(result.redactedAnswer.includes('[unknown file]'), 'hallucinated path redacted in answer');
  assert.ok(!result.redactedAnswer.includes('src/fake.ts'), 'hallucinated path no longer in answer text');
}
console.log('  hallucinated paths downgrade confidence and redact answer');

{
  const scan = makeScan();
  const answer = 'See src/index.ts and src/nonexistent.ts.';
  const sidecar = ['src/index.ts'];
  const result = reconcileCitations(answer, sidecar, scan, 'medium');
  assert.strictEqual(result.confidence, 'low', 'medium downgraded to low on hallucination');
  assert.ok(result.redactedAnswer.includes('[unknown file]'));
}
console.log('  medium confidence downgrades to low');

{
  const scan = makeScan();
  const answer = 'The utils module at src/utils.ts exports helpers used by src/index.ts.';
  const sidecar = ['src/index.ts'];
  const result = reconcileCitations(answer, sidecar, scan, 'high');
  assert.ok(result.referencedFiles.includes('src/utils.ts'), 'path cited in answer but missing from sidecar is added');
  assert.ok(result.referencedFiles.includes('src/index.ts'));
  assert.strictEqual(result.hadHallucinatedPaths, false);
  assert.strictEqual(result.redactedAnswer, answer, 'no redaction when all paths valid');
}
console.log('  answer-only valid paths merged into referencedFiles');

// ─── Part 7: redactHallucinatedPaths ────────────────────────────────

console.log('Part 7: redactHallucinatedPaths');

{
  const answer = 'Check src/auth.ts for the login flow.';
  const redacted = redactHallucinatedPaths(answer, ['src/auth.ts']);
  assert.strictEqual(redacted, 'Check [unknown file] for the login flow.');
}
console.log('  single path redacted');

{
  const answer = 'See src/auth.ts and lib/crypto.ts for details.';
  const redacted = redactHallucinatedPaths(answer, ['src/auth.ts', 'lib/crypto.ts']);
  assert.ok(!redacted.includes('src/auth.ts'));
  assert.ok(!redacted.includes('lib/crypto.ts'));
  assert.strictEqual(redacted, 'See [unknown file] and [unknown file] for details.');
}
console.log('  multiple paths redacted');

{
  const answer = 'The file src/auth.ts is referenced twice: src/auth.ts handles both.';
  const redacted = redactHallucinatedPaths(answer, ['src/auth.ts']);
  assert.ok(!redacted.includes('src/auth.ts'), 'all occurrences replaced');
  assert.strictEqual(redacted.split('[unknown file]').length - 1, 2, 'two replacements');
}
console.log('  repeated occurrences all redacted');

{
  const answer = 'This answer has no hallucinated paths.';
  const redacted = redactHallucinatedPaths(answer, []);
  assert.strictEqual(redacted, answer, 'empty invalid list returns unchanged answer');
}
console.log('  empty invalid list is a no-op');

// ─── Part 8: ReadOnlyUntrustedError ─────────────────────────────────

console.log('Part 8: ReadOnlyUntrustedError');

{
  const err = new ReadOnlyUntrustedError('test message');
  assert.ok(err instanceof Error, 'extends Error');
  assert.ok(err instanceof ReadOnlyUntrustedError, 'instanceof check works');
  assert.strictEqual(err.name, 'ReadOnlyUntrustedError');
  assert.strictEqual(err.message, 'test message');
}
console.log('  error type is correctly structured');

{
  try {
    throw new ReadOnlyUntrustedError('boundary violation');
  } catch (err) {
    assert.ok(err instanceof ReadOnlyUntrustedError, 'catchable by type');
  }
}
console.log('  catchable by instanceof in try/catch');

// ─── Summary ────────────────────────────────────────────────────────

console.log('\nAll read-only response tests passed.');
