import type {
  AuditChainEntry,
  PaperClassEntry,
  PaperClassGroup,
  PlanConfig,
  TermTestRecord,
  WorklogDB,
} from '../types.ts';
import { ensureDayRecord } from '../lib/migrate.ts';
import { replanFromToday } from '../lib/scheduler.ts';
import { nowMs } from '../lib/time.ts';

export function addWeightLog(
  draft: WorklogDB,
  args: { date: string; kg: number }
): { date: string; kg: number } | null {
  if (!Number.isFinite(args.kg) || args.kg <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(args.date)) {
    return null;
  }
  const kg = Math.max(25, Math.min(250, Number(args.kg.toFixed(1))));
  const list = [...(draft.weightLogs || [])];
  const idx = list.findIndex((w) => w.date === args.date);
  if (idx >= 0) {
    list[idx] = { date: args.date, kg };
  } else {
    list.push({ date: args.date, kg });
  }
  list.sort((a, b) => a.date.localeCompare(b.date));
  draft.weightLogs = list.slice(-104);
  const latest = draft.weightLogs[draft.weightLogs.length - 1];
  if (latest && latest.date === args.date) {
    draft.userProfile = { ...(draft.userProfile || {}), bodyWeightKg: kg };
  }
  return { date: args.date, kg };
}

export function updateDayLog(
  draft: WorklogDB,
  plan: PlanConfig,
  args: {
    date: string;
    patch: {
      questionsDone?: number;
      extraFullPapers?: number;
      notes?: string;
      paperSections?: NonNullable<WorklogDB['days'][string]['paperSections']>;
      bodyCheckIn?: NonNullable<WorklogDB['days'][string]['bodyCheckIn']>;
    };
  }
): void {
  const d = ensureDayRecord(draft, args.date, plan);
  if (args.patch.questionsDone !== undefined) d.questionsDone = args.patch.questionsDone;
  if (args.patch.extraFullPapers !== undefined) d.extraFullPapers = args.patch.extraFullPapers;
  if (args.patch.notes !== undefined) d.notes = args.patch.notes;
  if (args.patch.paperSections !== undefined) d.paperSections = args.patch.paperSections;
  if (args.patch.bodyCheckIn !== undefined) {
    const next = { ...(d.bodyCheckIn || d.fitnessLog || {}), ...args.patch.bodyCheckIn, updatedAt: nowMs() };
    if (typeof next.proteinGrams === 'number' && Number.isFinite(next.proteinGrams)) {
      next.proteinGrams = Math.max(0, Math.min(500, Math.round(next.proteinGrams)));
    }
    if (typeof next.weightKg === 'number' && Number.isFinite(next.weightKg)) {
      next.weightKg = Math.max(25, Math.min(250, Number(next.weightKg.toFixed(1))));
      draft.userProfile = { ...(draft.userProfile || {}), bodyWeightKg: next.weightKg };
      addWeightLog(draft, { date: args.date, kg: next.weightKg });
    }
    d.bodyCheckIn = next;
    d.fitnessLog = next;
  }
}

export function addPaperClass(
  draft: WorklogDB,
  args: { group: Omit<PaperClassGroup, 'id' | 'entries'> }
): void {
  draft.paperClasses = [
    ...(draft.paperClasses || []),
    {
      ...args.group,
      id: `pc_${nowMs().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      entries: [],
    },
  ];
}

export function deletePaperClass(draft: WorklogDB, args: { classId: string }): void {
  draft.paperClasses = (draft.paperClasses || []).filter((c) => c.id !== args.classId);
}

export function addPaperClassEntry(
  draft: WorklogDB,
  args: { classId: string; entry: Omit<PaperClassEntry, 'id'> },
  plan?: PlanConfig
): void {
  draft.paperClasses = (draft.paperClasses || []).map((c) =>
    c.id === args.classId
      ? {
          ...c,
          entries: [
            {
              ...args.entry,
              id: `pce_${nowMs().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
            },
            ...(c.entries || []),
          ],
        }
      : c
  );
  if (plan) replanFromToday(draft, plan, 'mark_logged');
}

export function deletePaperClassEntry(
  draft: WorklogDB,
  args: { classId: string; entryId: string }
): void {
  draft.paperClasses = (draft.paperClasses || []).map((c) =>
    c.id === args.classId
      ? { ...c, entries: (c.entries || []).filter((e) => e.id !== args.entryId) }
      : c
  );
}

export function updateTermTest(
  draft: WorklogDB,
  args: { term: 1 | 2 | 3 | 4 | 5 | 6; patch: Partial<TermTestRecord> },
  plan?: PlanConfig
): void {
  const list = [...(draft.termTests || [])];
  const idx = list.findIndex((t) => t.term === args.term);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...args.patch };
  } else {
    const grade = args.term <= 3 ? 12 : 13;
    const subTerm = ((args.term - 1) % 3) + 1;
    list.push({
      term: args.term,
      label: `Grade ${grade} · Term ${subTerm}`,
      customSubjects: [],
      ...args.patch,
    });
  }
  draft.termTests = list.sort((a, b) => a.term - b.term);
  if (plan) replanFromToday(draft, plan, 'mark_logged');
}

export function setAuditChain(draft: WorklogDB, args: { chain: AuditChainEntry[] }): void {
  draft.auditChain = args.chain;
}

export function applySignedAuditEntry(draft: WorklogDB, args: { signed: AuditChainEntry }): void {
  draft.auditChain = (draft.auditChain || []).map((e) =>
    e.idx === args.signed.idx && e.ts === args.signed.ts && e.hash === args.signed.hash
      ? args.signed
      : e
  );
}
