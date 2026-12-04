import type { PlanConfig, UnitMarkYear, WorklogDB } from '../types.ts';
import { replanFromToday } from '../lib/scheduler.ts';
import { createDefaultBlueprint } from '../lib/studyEngine.ts';
import { calcUnitStats } from '../lib/xp.ts';

export function toggleTheoryUnit(draft: WorklogDB, args: { unitId: string }): void {
  draft.theoryUnits[args.unitId] = !draft.theoryUnits[args.unitId];
}

export function toggleLessonCheck(draft: WorklogDB, args: { unitId: string; level: string }): void {
  draft.lessonChecks ||= {};
  const key = `${args.unitId}:${args.level}`;
  draft.lessonChecks[key] = !draft.lessonChecks[key];
}

export function toggleEssayUnit(draft: WorklogDB, args: { unitId: string }): void {
  const cur = Array.isArray(draft.selectedEssayUnitIds) ? [...draft.selectedEssayUnitIds] : [];
  const idx = cur.indexOf(args.unitId);
  if (idx >= 0) {
    cur.splice(idx, 1);
  } else {
    cur.push(args.unitId);
  }
  draft.selectedEssayUnitIds = cur;
}

export function syncPaperSectionToUnit(
  draft: WorklogDB,
  args: {
    section: 'mcq' | 'structured' | 'essay';
    unitId: string;
    year: string | number;
    got: number;
    total: number;
  },
  plan?: PlanConfig
): void {
  draft.unitMarks ||= {};
  draft.unitMarks[args.unitId] ||= {};
  const yearKey = String(args.year);
  const prev = draft.unitMarks[args.unitId][yearKey] || {
    mg: 0,
    mt: 0,
    sg: 0,
    st: 0,
    eg: 0,
    et: 0,
  };
  if (args.section === 'mcq') {
    prev.mg += args.got;
    prev.mt += args.total;
  } else if (args.section === 'structured') {
    prev.sg += args.got;
    prev.st += args.total;
  } else {
    prev.eg += args.got;
    prev.et += args.total;
  }
  draft.unitMarks[args.unitId][yearKey] = prev;
  draft.units[args.unitId] = calcUnitStats(draft, args.unitId).mastered;
  if (plan) replanFromToday(draft, plan, 'mark_logged');
}

export function saveUnitMarksYear(
  draft: WorklogDB,
  args: { unitId: string; year: string | number; entry: UnitMarkYear },
  plan?: PlanConfig
): void {
  draft.unitMarks ||= {};
  draft.unitMarks[args.unitId] ||= {};
  draft.unitMarks[args.unitId][String(args.year)] = args.entry;
  draft.units[args.unitId] = calcUnitStats(draft, args.unitId).mastered;
  if (plan) replanFromToday(draft, plan, 'mark_logged');
}

export function deleteUnitMarksYear(
  draft: WorklogDB,
  args: { unitId: string; year: string | number }
): void {
  if (draft.unitMarks?.[args.unitId]) {
    delete draft.unitMarks[args.unitId][String(args.year)];
    draft.units[args.unitId] = calcUnitStats(draft, args.unitId).mastered;
  }
}

export function updatePaperYears(
  draft: WorklogDB,
  args: { startYear: number; endYear: number }
): void {
  draft.routineBlueprint ||= createDefaultBlueprint({
    level: draft.academicProfile?.educationLevel || 'al',
    streamId: draft.academicProfile?.streamId,
    subjects: draft.academicProfile?.subjects,
    customSubjects: draft.academicProfile?.customSubjects,
  });
  draft.routineBlueprint.paperYearStart = args.startYear;
  draft.routineBlueprint.paperYearEnd = args.endYear;
}
