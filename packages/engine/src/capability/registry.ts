import type { CapabilityDefinition, CapabilityName } from './types.js';

const CAPABILITIES: CapabilityDefinition[] = [
  {
    name: 'repo.read_file',
    purpose: 'Read a file from the repository for inspection',
    approvalClass: 'implicit',
    scopeRule: 'repo_root',
    rollbackBehavior: null,
  },
  {
    name: 'repo.search',
    purpose: 'Search for patterns or symbols in the repository',
    approvalClass: 'implicit',
    scopeRule: 'repo_root',
    rollbackBehavior: null,
  },
  {
    name: 'exec.command',
    purpose: 'Execute an allowlisted deterministic command',
    approvalClass: 'plan-gated',
    scopeRule: 'allowlist',
    rollbackBehavior: null,
  },
  {
    name: 'exec.test',
    purpose: 'Execute an allowlisted test command for verification',
    approvalClass: 'plan-gated',
    scopeRule: 'allowlist',
    rollbackBehavior: null,
  },
  {
    name: 'file.edit',
    purpose: 'Apply a bounded code edit to a file in the task worktree',
    approvalClass: 'plan-gated',
    scopeRule: 'worktree',
    rollbackBehavior: 'Revert via git.rollback to pre-edit checkpoint',
  },
  {
    name: 'git.checkpoint.create',
    purpose: 'Create a restorable checkpoint commit in the task worktree',
    approvalClass: 'plan-gated',
    scopeRule: 'worktree',
    rollbackBehavior: null,
  },
  {
    name: 'git.rollback',
    purpose: 'Reset the worktree to a prior checkpoint',
    approvalClass: 'explicit',
    scopeRule: 'checkpoints',
    rollbackBehavior: 'This IS the rollback capability',
  },
];

const registry = new Map<CapabilityName, CapabilityDefinition>();
for (const cap of CAPABILITIES) {
  registry.set(cap.name, cap);
}

export function getCapability(name: CapabilityName): CapabilityDefinition {
  const cap = registry.get(name);
  if (!cap) throw new Error(`Unknown capability: ${name}`);
  return cap;
}

export function allCapabilities(): CapabilityDefinition[] {
  return [...registry.values()];
}
