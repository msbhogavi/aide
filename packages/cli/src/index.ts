#!/usr/bin/env node

import * as fs from 'node:fs';
import * as path from 'node:path';
import { commandRun } from './commands/run.js';
import { commandUI } from './commands/ui.js';

function loadEnv(): void {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(import.meta.dirname, '..', '..', '..', '.env'),
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
      const eqIdx = trimmed.indexOf('=');
      const key = trimmed.slice(0, eqIdx).trim();
      const value = trimmed.slice(eqIdx + 1).trim();
      if (key && !(key in process.env)) {
        process.env[key] = value;
      }
    }
    break;
  }
}

loadEnv();

const args = process.argv.slice(2);
const command = args[0];

async function main(): Promise<void> {
  switch (command) {
    case 'run':
      await commandRun(args.slice(1));
      break;
    case 'ui':
      await commandUI(args.slice(1));
      break;
    case 'init':
      console.log('steward init — not yet implemented (M3)');
      break;
    case 'status':
      console.log('steward status — not yet implemented (M1)');
      break;
    default:
      console.log('Usage: steward <command>');
      console.log('');
      console.log('Commands:');
      console.log('  run "<task>"    Run a task against the current repo');
      console.log('  ui              Open governance UI in browser');
      console.log('  init            Initialize repo profile');
      console.log('  status          Check active task status');
      console.log('');
      console.log('Options:');
      console.log('  --repo <path>         Path to repo (default: cwd)');
      console.log('  --constraint <text>   Add a constraint (repeatable)');
      console.log('');
      console.log('Environment:');
      console.log('  STEWARD_LLM_TIMEOUT_MS   LLM request timeout in ms (default: 60000)');
      console.log('  STEWARD_LLM_RETRIES      LLM retry count on transient failures (default: 2)');
      process.exit(command ? 1 : 0);
  }
}

main().catch((err) => {
  console.error('Fatal error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
