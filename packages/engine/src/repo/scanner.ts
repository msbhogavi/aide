import * as fs from 'node:fs';
import * as path from 'node:path';
import type { RepoScanResult, TestPattern } from '@steward/shared';

const IGNORE_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', '.next', '.nuxt',
  'coverage', '.turbo', '.cache', '__pycache__', '.steward-worktrees',
]);

const LANGUAGE_MAP: Record<string, string> = {
  '.ts': 'typescript', '.tsx': 'typescript',
  '.js': 'javascript', '.jsx': 'javascript', '.mjs': 'javascript',
  '.py': 'python',
  '.go': 'go',
  '.rs': 'rust',
  '.java': 'java',
  '.rb': 'ruby',
  '.swift': 'swift',
  '.css': 'css', '.scss': 'css',
  '.html': 'html',
  '.json': 'json',
  '.md': 'markdown',
  '.yaml': 'yaml', '.yml': 'yaml',
};

const TEST_FILE_PATTERNS = [
  /\.test\.\w+$/,
  /\.spec\.\w+$/,
  /_test\.\w+$/,
  /^test_.*\.\w+$/,
];

export async function scanRepo(repoPath: string): Promise<RepoScanResult> {
  const absPath = path.resolve(repoPath);
  const name = path.basename(absPath);

  const structure: Record<string, string> = {};
  const langStats: Record<string, { files: number; lines: number }> = {};
  const testFiles: string[] = [];
  let totalFiles = 0;

  walkDirectory(absPath, absPath, 0, 8, (relPath, isDir, stats) => {
    if (isDir) {
      structure[relPath] = 'directory';
      return;
    }

    totalFiles++;
    const ext = path.extname(relPath);
    const lang = LANGUAGE_MAP[ext];
    structure[relPath] = lang ?? ext ?? 'file';
    if (lang) {
      if (!langStats[lang]) langStats[lang] = { files: 0, lines: 0 };
      langStats[lang].files++;
      if (stats && stats.size < 500_000) {
        try {
          const content = fs.readFileSync(path.join(absPath, relPath), 'utf-8');
          langStats[lang].lines += content.split('\n').length;
        } catch {
          // skip unreadable files
        }
      }
    }

    const basename = path.basename(relPath);
    if (TEST_FILE_PATTERNS.some(p => p.test(basename))) {
      testFiles.push(relPath);
    }
  });

  const { dependencies, frameworks, testCommand } = parsePackageJson(absPath);
  const testPatterns = detectTestPatterns(testFiles, testCommand);

  return {
    rootPath: absPath,
    name,
    structure,
    languages: langStats,
    frameworks,
    testPatterns,
    dependencies,
    totalFiles,
    testCommand,
  };
}

function walkDirectory(
  root: string,
  dirPath: string,
  depth: number,
  maxDepth: number,
  callback: (relPath: string, isDir: boolean, stats: fs.Stats | null) => void,
): void {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    if (entry.name.startsWith('.') && entry.name !== '.') continue;

    const fullPath = path.join(dirPath, entry.name);
    const relPath = path.relative(root, fullPath);

    if (entry.isDirectory()) {
      callback(relPath, true, null);
      if (depth < maxDepth) {
        walkDirectory(root, fullPath, depth + 1, maxDepth, callback);
      }
    } else if (entry.isFile()) {
      let stats: fs.Stats | null = null;
      try { stats = fs.statSync(fullPath); } catch { /* skip */ }
      callback(relPath, false, stats);
    }
  }
}

function parsePackageJson(repoPath: string): {
  dependencies: Record<string, string>;
  frameworks: string[];
  testCommand: string | null;
} {
  const pkgPath = path.join(repoPath, 'package.json');
  const dependencies: Record<string, string> = {};
  const frameworks: string[] = [];
  let testCommand: string | null = null;

  try {
    const raw = fs.readFileSync(pkgPath, 'utf-8');
    const pkg = JSON.parse(raw) as Record<string, unknown>;

    const deps = pkg['dependencies'] as Record<string, string> | undefined;
    const devDeps = pkg['devDependencies'] as Record<string, string> | undefined;
    const allDeps = { ...deps, ...devDeps };

    for (const [name, version] of Object.entries(allDeps)) {
      dependencies[name] = version;
    }

    const FRAMEWORK_MARKERS: Record<string, string> = {
      'react': 'React', 'next': 'Next.js', 'vue': 'Vue',
      'nuxt': 'Nuxt', 'svelte': 'Svelte', 'express': 'Express',
      'fastify': 'Fastify', 'nestjs': 'NestJS', '@angular/core': 'Angular',
    };

    for (const [dep, label] of Object.entries(FRAMEWORK_MARKERS)) {
      if (dep in allDeps) frameworks.push(label);
    }

    const scripts = pkg['scripts'] as Record<string, string> | undefined;
    if (scripts?.['test']) {
      testCommand = scripts['test'];
    }
  } catch {
    // no package.json or invalid JSON
  }

  return { dependencies, frameworks, testCommand };
}

function detectTestPatterns(
  testFiles: string[],
  testCommand: string | null,
): TestPattern[] {
  if (testFiles.length === 0 && !testCommand) return [];

  const dirs = new Set(testFiles.map(f => {
    const parts = f.split(path.sep);
    return parts.length > 1 ? parts[0] : '.';
  }));

  const filePatterns = new Set<string>();
  for (const f of testFiles) {
    const base = path.basename(f);
    if (base.includes('.test.')) filePatterns.add('*.test.*');
    else if (base.includes('.spec.')) filePatterns.add('*.spec.*');
    else if (base.startsWith('test_')) filePatterns.add('test_*.*');
  }

  let runner = 'unknown';
  if (testCommand) {
    if (testCommand.includes('vitest')) runner = 'vitest';
    else if (testCommand.includes('jest')) runner = 'jest';
    else if (testCommand.includes('mocha')) runner = 'mocha';
    else if (testCommand.includes('pytest')) runner = 'pytest';
    else if (testCommand.includes('go test')) runner = 'go test';
  }

  return [{
    runner,
    command: testCommand ?? 'npm test',
    filePattern: [...filePatterns][0] ?? '*.test.*',
    directory: [...dirs][0] ?? 'tests',
  }];
}
