import type { TaskMode } from '@steward/shared';

export interface SignalCounts {
  strong: number;
  moderate: number;
  total: number;
  matched: string[];
}

export interface ModeClassification {
  taskDescription: string;
  readSignals: SignalCounts;
  changeSignals: SignalCounts;
  classifiedMode: TaskMode;
}

const QUESTION_STARTS = /^\s*(what|where|how|why|which|when|who|is|are|does|can|could|should|would|do)\b/i;
const UNAMBIGUOUS_QUESTION_STARTS = /^\s*(what|where|how|why|which|when|who|is|are)\b/i;
const QUESTION_MARK = /\?\s*$/;

const EXPLANATION_PATTERNS: RegExp[] = [
  /\bexplain\b/i,
  /\bdescribe\b/i,
  /\bsummarize\b/i,
  /\bwalk me through\b/i,
  /\btell me about\b/i,
  /\bhelp me understand\b/i,
  /\bshow me how\b/i,
  /\bwhat does\b.+\bdo\b/i,
  /\btell me\b/i,
  /\bwhat.+wrong\b/i,
];

const LOCATION_PATTERNS: RegExp[] = [
  /\bwhere is\b/i,
  /\bwhere does\b/i,
  /\bfind where\b/i,
  /\blocate\b/i,
  /\bwhich file\b/i,
  /\bwhich module\b/i,
];

const LISTING_PATTERNS: RegExp[] = [
  /\blist all\b/i,
  /\bshow all\b/i,
  /\benumerate\b/i,
  /\bwhat are the\b/i,
];

const IMPERATIVE_VERBS = [
  'fix', 'change', 'update', 'modify', 'refactor', 'rename', 'move',
  'extract', 'inline', 'replace', 'rewrite', 'convert', 'migrate',
  'upgrade', 'delete', 'remove', 'add', 'make',
];

const POLITE_IMPERATIVE = /^\s*(can you|could you|would you|please)\b/i;

const BUG_REFERENCES = /\b(bugs?|broken|failing|errors?|wrong|incorrect|crash(?:es|ing)?|regression)\b/i;
const FIX_VERBS = /\b(fix|resolve|patch)\b/i;

const IMPLEMENTATION_PATTERNS: RegExp[] = [
  /\bimplement\b/i,
  /\bcreate\b/i,
  /\bbuild\b/i,
  /\bset up\b/i,
  /\bwire up\b/i,
];

const SUBORDINATE_CHANGE = /\b(what needs to|what would|how would|how should|what should)\b.+\b(change|update|modify|refactor|implement|fix)\b/i;

const NEGATION_PATTERNS: RegExp[] = [
  /\bdon'?t\s+(change|modify|update|edit|touch|alter|remove|delete|fix|refactor)\b/i,
  /\bdo\s+not\s+(change|modify|update|edit|touch|alter|remove|delete|fix|refactor)\b/i,
  /\bnever\s+(change|modify|update|edit|touch|alter|remove|delete|fix|refactor)\b/i,
  /\bno\s+(changes?|modifications?|edits?|updates?)\b/i,
  /\bwithout\s+(changing|modifying|editing|updating|touching)\b/i,
  /\bleave\b.+\b(alone|unchanged|as is|untouched)\b/i,
];

const CLAUSE_SPLITTER = /[.!;]\s+|,\s+|\s+(?:and|then|also)\s+/i;
const FILLER_BEFORE_VERB = /^(please|also|now|first|then|do)?$/i;

function matchImperativeModification(text: string): string | null {
  if (SUBORDINATE_CHANGE.test(text)) return null;

  if (UNAMBIGUOUS_QUESTION_STARTS.test(text) && !POLITE_IMPERATIVE.test(text)) return null;

  const stripped = text.replace(POLITE_IMPERATIVE, '').trim();
  const clauses = stripped.split(CLAUSE_SPLITTER);

  for (const clause of clauses) {
    const trimmed = clause.trim();
    if (!trimmed) continue;
    for (const verb of IMPERATIVE_VERBS) {
      const pattern = new RegExp(`\\b${verb}\\b`, 'i');
      const m = pattern.exec(trimmed);
      if (m) {
        const before = trimmed.slice(0, m.index).trim();
        if (FILLER_BEFORE_VERB.test(before)) {
          return verb;
        }
      }
    }
  }
  return null;
}

function countReadOnlySignals(text: string): SignalCounts {
  const matched: string[] = [];
  let strong = 0;
  let moderate = 0;

  if (QUESTION_STARTS.test(text) || QUESTION_MARK.test(text)) {
    matched.push('question_form');
    strong++;
  }

  for (const p of EXPLANATION_PATTERNS) {
    if (p.test(text)) {
      matched.push('explanation_verb');
      strong++;
      break;
    }
  }

  for (const p of LOCATION_PATTERNS) {
    if (p.test(text)) {
      matched.push('location_verb');
      strong++;
      break;
    }
  }

  for (const p of LISTING_PATTERNS) {
    if (p.test(text)) {
      matched.push('listing_verb');
      moderate++;
      break;
    }
  }

  for (const p of NEGATION_PATTERNS) {
    if (p.test(text)) {
      matched.push('explicit_anti_modification');
      strong++;
      break;
    }
  }

  return { strong, moderate, total: strong + moderate, matched };
}

function countChangeSignals(text: string): SignalCounts {
  const matched: string[] = [];
  let strong = 0;
  let moderate = 0;

  const imperative = matchImperativeModification(text);
  if (imperative) {
    matched.push(`imperative_modification:${imperative}`);
    strong++;
  }

  if (BUG_REFERENCES.test(text) && FIX_VERBS.test(text)) {
    if (!SUBORDINATE_CHANGE.test(text)) {
      matched.push('explicit_fix_request');
      strong++;
    }
  }

  if (!imperative) {
    const strippedForImpl = text.replace(POLITE_IMPERATIVE, '').trim();
    for (const p of IMPLEMENTATION_PATTERNS) {
      if (p.test(strippedForImpl)) {
        if (!UNAMBIGUOUS_QUESTION_STARTS.test(text) || POLITE_IMPERATIVE.test(text)) {
          matched.push('implementation_phrase');
          moderate++;
          break;
        }
      }
    }
  }

  return { strong, moderate, total: strong + moderate, matched };
}

export function classifyTaskMode(taskDescription: string): ModeClassification {
  const readSignals = countReadOnlySignals(taskDescription);
  const changeSignals = countChangeSignals(taskDescription);

  let classifiedMode: TaskMode;

  if (changeSignals.strong > 0) {
    classifiedMode = 'change';
  } else if (readSignals.strong > 0) {
    classifiedMode = 'read_only';
  } else if (changeSignals.moderate > 0 && readSignals.total === 0) {
    classifiedMode = 'change';
  } else {
    classifiedMode = 'read_only';
  }

  return {
    taskDescription,
    readSignals,
    changeSignals,
    classifiedMode,
  };
}
