import type {
  AuditChainEntry,
  ConfidenceSample,
  FormulaCard,
  FsrsCard,
  MentalMathElo,
  MistakeEntry,
  MockExamResult,
  MockExamSet,
  OmrAttemptRecord,
  PaperAttemptRecord,
  PlanConfig,
  WorklogDB,
} from '../types.ts';
import { replanFromToday } from '../lib/scheduler.ts';
import { nowMs } from '../lib/time.ts';

export function recordPracticeAttempt(
  draft: WorklogDB,
  args: {
    confidencePct: number;
    correct: boolean;
    mistakeEntry?: MistakeEntry;
  }
): void {
  const ts = nowMs();
  draft.confidenceSamples = [
    ...(draft.confidenceSamples || []),
    {
      id: `cs_${ts.toString(36)}`,
      domain: 'practice' as const,
      confidencePct: args.confidencePct,
      correct: args.correct,
      ts,
    },
  ].slice(-300);

  if (!args.correct && args.mistakeEntry) {
    draft.mistakeNotebook = [args.mistakeEntry, ...(draft.mistakeNotebook || [])].slice(0, 150);
  }
}

export function recordMentalMathDrill(
  draft: WorklogDB,
  args: {
    nextElo: MentalMathElo;
    mistake?: MistakeEntry;
  }
): void {
  draft.mentalMathElo = args.nextElo;
  if (args.mistake) {
    draft.mistakeNotebook = [args.mistake, ...(draft.mistakeNotebook || [])].slice(0, 150);
  }
}

export function rateFsrsCard(
  draft: WorklogDB,
  args: {
    updatedCard: FsrsCard;
    rating: 1 | 2 | 3 | 4;
    nextChain: AuditChainEntry[];
  }
): void {
  const list = [...(draft.fsrsCards || [])];
  const idx = list.findIndex((c) => c.id === args.updatedCard.id);
  if (idx >= 0) list[idx] = args.updatedCard;
  else list.unshift(args.updatedCard);
  draft.fsrsCards = list;

  const ts = nowMs();
  draft.confidenceSamples = [
    ...(draft.confidenceSamples || []),
    {
      id: `cs_fsrs_${ts.toString(36)}`,
      domain: 'fsrs' as const,
      confidencePct: args.rating >= 3 ? 85 : 50,
      correct: args.rating >= 3,
      ts,
    },
  ].slice(-300);
  draft.auditChain = args.nextChain;
}

export function prependFsrsCards(draft: WorklogDB, args: { cards: FsrsCard[] }): void {
  if (args.cards.length === 0) return;
  draft.fsrsCards = [...args.cards, ...(draft.fsrsCards || [])];
}

export function clearMistakeNotebook(draft: WorklogDB): void {
  draft.mistakeNotebook = [];
}

export function logPaperHubAttempt(
  draft: WorklogDB,
  args: { attempt: PaperAttemptRecord },
  plan?: PlanConfig
): void {
  draft.paperAttempts = [args.attempt, ...(draft.paperAttempts || [])].slice(0, 120);
  if (plan) replanFromToday(draft, plan, 'mark_logged');
}

export function logPaperHubMistake(draft: WorklogDB, args: { entry: MistakeEntry }): void {
  draft.mistakeNotebook = [args.entry, ...(draft.mistakeNotebook || [])].slice(0, 150);
}

export function recordOmrSubmission(
  draft: WorklogDB,
  args: {
    record: OmrAttemptRecord;
    newMistakes: MistakeEntry[];
    newSamples: ConfidenceSample[];
  },
  plan?: PlanConfig
): void {
  draft.omrAttempts = [args.record, ...(draft.omrAttempts || [])].slice(0, 120);
  if (args.newMistakes.length > 0) {
    draft.mistakeNotebook = [...args.newMistakes, ...(draft.mistakeNotebook || [])].slice(0, 150);
  }
  if (args.newSamples.length > 0) {
    draft.confidenceSamples = [...(draft.confidenceSamples || []), ...args.newSamples].slice(-300);
  }
  if (plan) replanFromToday(draft, plan, 'mark_logged');
}

export function toggleFormulaPin(draft: WorklogDB, args: { card: FormulaCard }): void {
  const list = [...(draft.formulaCards || [])];
  const idx = list.findIndex((x) => x.id === args.card.id);
  const ts = nowMs();
  if (idx >= 0) {
    list[idx] = { ...list[idx], pinned: !list[idx].pinned, updatedAt: ts };
  } else {
    list.unshift({ ...args.card, pinned: !args.card.pinned, updatedAt: ts });
  }
  draft.formulaCards = list;
}

export function addFormulaCard(draft: WorklogDB, args: { card: FormulaCard }): void {
  draft.formulaCards = [args.card, ...(draft.formulaCards || [])];
}

export function deleteFormulaCard(draft: WorklogDB, args: { cardId: string }): void {
  draft.formulaCards = (draft.formulaCards || []).filter((c) => c.id !== args.cardId);
}

export function recordMockExamResult(
  draft: WorklogDB,
  args: {
    result: MockExamResult;
    newConfSamples: ConfidenceSample[];
    missedEntries: MistakeEntry[];
  },
  plan?: PlanConfig
): void {
  draft.mockExamResults = [args.result, ...(draft.mockExamResults || [])].slice(0, 100);
  if (args.newConfSamples.length > 0) {
    draft.confidenceSamples = [
      ...(draft.confidenceSamples || []),
      ...args.newConfSamples,
    ].slice(-300);
  }
  if (args.missedEntries.length > 0) {
    draft.mistakeNotebook = [...args.missedEntries, ...(draft.mistakeNotebook || [])].slice(0, 150);
  }
  if (plan) replanFromToday(draft, plan, 'mark_logged');
}

export function addMockExamSet(
  draft: WorklogDB,
  args: { set: MockExamSet; maxCount?: number }
): void {
  const next = [args.set, ...(draft.mockExamSets || [])];
  draft.mockExamSets = args.maxCount ? next.slice(0, args.maxCount) : next;
}

export function deleteMockExamSet(draft: WorklogDB, args: { setId: string }): void {
  draft.mockExamSets = (draft.mockExamSets || []).filter((x) => x.id !== args.setId);
}

export function toggleSavedDictionaryWord(draft: WorklogDB, args: { word: string }): void {
  const norm = args.word.trim().toLowerCase();
  if (!norm) return;
  const cur = Array.isArray(draft.dictionarySavedWords) ? draft.dictionarySavedWords : [];
  draft.dictionarySavedWords = cur.includes(norm)
    ? cur.filter((w) => w !== norm)
    : [norm, ...cur].slice(0, 200);
}
