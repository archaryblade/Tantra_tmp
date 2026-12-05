import type {
  CategoryId,
  ExamCampaign,
  MathsPartFilter,
  PlanConfig,
  ScheduleBlock,
  UnifiedUnit,
  WorklogDB,
} from '../types.ts';
import { clamp } from './math.ts';
import {
  BUILTIN_AL_SUBJECT_IDS,
  getSubjectDisplayName,
  normalizeSubjectId,
} from './studyEngine.ts';
import { ensureDayRecord } from './migrate.ts';
import {
  adjustScheduleForHardcoreHours,
  getDayCapacityInfo,
  getEffectiveBreakMin,
  getEffectiveIntensity,
  isFixedAnchor,
  packDaySchedule,
} from './scheduler.ts';
import { addDays, diffDays, getNowMinutes, getTodayKey, nowMs, nowDate } from './time.ts';

export interface ExamPrepRequest {
  subject: 'maths' | 'physics' | 'chemistry' | 'all' | 'applied_maths' | 'pure_maths' | string;
  part?: MathsPartFilter;
  startDate?: string;
  targetDate: string;
  complexityPct: number;
  includeTheory: boolean;
  targetPapers: number;
  selectedUnitIds?: string[];
}

export interface ComplexityPreset {
  pct: number;
  label: string;
  shortLabel: string;
  desc: string;
  isAnchor?: boolean;
}

export const EXAM_COMPLEXITY_PRESETS: ComplexityPreset[] = [
  { pct: 25, label: '25% Foundation', shortLabel: 'Foundation', desc: 'Core definitions & starter drills' },
  { pct: 35, label: '35% A/L Paper', shortLabel: 'A/L Paper', desc: 'Standard G.C.E. A/L paper complexity', isAnchor: true },
  { pct: 40, label: '40% Upper A/L', shortLabel: 'Upper A/L', desc: 'A/L paper + tricky structured variants' },
  { pct: 45, label: '45% School Paper', shortLabel: 'School Paper', desc: 'School term-test / leading school paper complexity', isAnchor: true },
  { pct: 52, label: '52% Adv School', shortLabel: 'Adv School', desc: 'Pre-Olympiad bridge & heavy term-test twists' },
  { pct: 60, label: '60% Olympiad', shortLabel: 'Olympiad', desc: 'Competitive Olympiad problem-solving complexity', isAnchor: true },
  { pct: 75, label: '75% Hard Olympiad', shortLabel: 'Hard Olympiad', desc: 'Non-routine Olympiad proofs & multi-topic synthesis' },
  { pct: 85, label: '85% Undergrad Bridge', shortLabel: 'Undergrad Bridge', desc: 'Rigorous university-level derivations' },
  { pct: 95, label: '95% PhD Level', shortLabel: 'PhD Level', desc: 'Research-grade PhD complexity & deep proofs', isAnchor: true },
];

export function describeComplexity(pct: number): {
  pct: number;
  shortLabel: string;
  fullLabel: string;
} {
  const c = clamp(Math.round(pct), 10, 100);
  if (c <= 30) {
    return { pct: c, shortLabel: 'Foundation', fullLabel: 'Foundation Concept Drill (Core theory & starter drills)' };
  }
  if (c <= 39) {
    return { pct: c, shortLabel: 'A/L Paper', fullLabel: 'G.C.E. A/L Paper Complexity (National A/L paper standard)' };
  }
  if (c <= 44) {
    return { pct: c, shortLabel: 'Upper A/L', fullLabel: 'Upper A/L Paper Complexity (Harder A/L structured & essay variants)' };
  }
  if (c <= 51) {
    return { pct: c, shortLabel: 'School Paper', fullLabel: 'School Paper Complexity (School term-test twists & tighter pacing)' };
  }
  if (c <= 59) {
    return { pct: c, shortLabel: 'Pre-Olympiad', fullLabel: 'Pre-Olympiad Bridge (Between school papers and Olympiad complexity)' };
  }
  if (c <= 72) {
    return { pct: c, shortLabel: 'Olympiad', fullLabel: 'Olympiad Complexity (Competitive non-routine problem solving)' };
  }
  if (c <= 89) {
    return { pct: c, shortLabel: 'Adv Olympiad', fullLabel: 'Advanced Olympiad / Undergrad Bridge (Deep derivations & synthesis)' };
  }
  return { pct: c, shortLabel: 'PhD Level', fullLabel: 'PhD-Level Complexity (Research-grade rigor & first-principles proofs)' };
}

export function normalizeSubjectAndPart(
  rawSubject: ExamPrepRequest['subject'],
  rawPart?: MathsPartFilter
): { subject: string; part: MathsPartFilter | undefined } {
  if (rawSubject === 'applied_maths') {
    return { subject: 'maths', part: 'applied' };
  }
  if (rawSubject === 'pure_maths') {
    return { subject: 'maths', part: 'pure' };
  }
  return {
    subject: rawSubject,
    part: rawSubject === 'maths' ? rawPart || 'all' : undefined,
  };
}

export function getActiveExamSubjects(
  db: WorklogDB,
  plan?: PlanConfig
): string[] {
  const raw = db.academicProfile?.subjects;
  if (!db.academicProfile?.setupCompleted || !Array.isArray(raw) || raw.length === 0) {
    if (plan && plan.units.length === 0) {
      return [];
    }
    return ['maths', 'physics', 'chemistry'];
  }
  const normalized = Array.from(new Set(raw.map((s) => normalizeSubjectId(s)).filter(Boolean)));
  if (db.academicProfile.educationLevel && db.academicProfile.educationLevel !== 'al') {
    if (plan && plan.units.length > 0) {
      const planSubjects = new Set(plan.units.map((u) => normalizeSubjectId(u.subject)));
      return normalized.filter((s) => planSubjects.has(s));
    }
    return [];
  }
  if (plan && plan.units.length > 0) {
    const planSubjects = new Set(plan.units.map((u) => normalizeSubjectId(u.subject)));
    return normalized.filter((s) => planSubjects.has(s) || BUILTIN_AL_SUBJECT_IDS.has(s));
  }
  return normalized.filter((s) => BUILTIN_AL_SUBJECT_IDS.has(s));
}

export function getAllActiveSubjects(db: WorklogDB, plan?: PlanConfig): string[] {
  const raw = db.academicProfile?.subjects;
  if (!db.academicProfile?.setupCompleted || !Array.isArray(raw) || raw.length === 0) {
    if (plan && plan.units.length === 0) {
      return [];
    }
    return ['maths', 'physics', 'chemistry'];
  }
  return Array.from(new Set(raw.map((s) => normalizeSubjectId(s)).filter(Boolean)));
}

const CANONICAL_CORE_SUBJECT_MAP: Record<string, string> = {
  math: 'Maths',
  maths: 'Maths',
  mathematics: 'Maths',
  combined_maths: 'Maths',
  'combined maths': 'Maths',
  pure_maths: 'Maths',
  'pure maths': 'Maths',
  applied_maths: 'Maths',
  'applied maths': 'Maths',
  phys: 'Physics',
  physics: 'Physics',
  chem: 'Chemistry',
  chemistry: 'Chemistry',
  bio: 'Biology',
  biology: 'Biology',
  agri: 'Agricultural Science',
  agriculture: 'Agricultural Science',
  'agricultural science': 'Agricultural Science',
  business_studies: 'Business Studies',
  'business studies': 'Business Studies',
  engineering_tech: 'Engineering Technology',
  'engineering tech': 'Engineering Technology',
  'engineering technology': 'Engineering Technology',
  biosystems_tech: 'Bio-Systems Technology',
  'bio-systems tech': 'Bio-Systems Technology',
  'bio-systems technology': 'Bio-Systems Technology',
  science_for_tech: 'Science for Technology',
  'science for tech': 'Science for Technology',
  'science for technology': 'Science for Technology',
  political_science: 'Political Science',
  'political science': 'Political Science',
  logic: 'Logic & Scientific Method',
  geography: 'Geography',
  english_lit: 'English Literature',
  'english literature': 'English Literature',
  eng: 'English',
  english: 'English',
  ict: 'ICT',
  econ: 'Economics',
  economics: 'Economics',
  acc: 'Accounting',
  accounting: 'Accounting',
  general: 'General',
};

/**
 * Normalizes free-text or lowercase subject IDs ("physics", "Physics", "maths")
 * to a single canonical display label so duplicates never split analytics or decks.
 */
export function canonicalizeSubjectName(raw?: string | null, db?: WorklogDB): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return 'General';
  const low = trimmed.toLowerCase();
  if (CANONICAL_CORE_SUBJECT_MAP[low]) {
    return CANONICAL_CORE_SUBJECT_MAP[low];
  }
  const customMatch = db?.academicProfile?.customSubjects?.find(
    (c) => c.id.toLowerCase() === low || c.name.trim().toLowerCase() === low
  );
  if (customMatch) return customMatch.name.trim();

  const knownMatch = db?.academicProfile?.subjects?.find(
    (s) => s.trim().toLowerCase() === low || getSubjectDisplayName(s, db).toLowerCase() === low
  );
  if (knownMatch) {
    const disp = getSubjectDisplayName(knownMatch, db);
    return CANONICAL_CORE_SUBJECT_MAP[disp.toLowerCase()] || disp;
  }

  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Returns deduplicated canonical subject labels from the user's academic setup + optional General fallback.
 */
export function getCanonicalSubjectOptions(
  db: WorklogDB,
  plan?: PlanConfig,
  includeGeneral = true
): string[] {
  const set = new Set<string>();
  for (const s of getAllActiveSubjects(db, plan)) {
    const canon = canonicalizeSubjectName(s, db);
    if (canon && canon !== 'General') set.add(canon);
  }
  for (const c of db.academicProfile?.customSubjects || []) {
    const canon = canonicalizeSubjectName(c.name, db);
    if (canon && canon !== 'General') set.add(canon);
  }
  if (set.size === 0 && (!plan || plan.units.length > 0)) {
    set.add('Maths');
    set.add('Physics');
    set.add('Chemistry');
  }
  if (includeGeneral) set.add('General');
  return Array.from(set);
}

export function getEducationScopeLabel(db: WorklogDB): string {
  const edu = db.academicProfile?.educationLevel || 'al';
  if (edu === 'ol') return 'G.C.E. O/L';
  if (edu === 'al') return 'G.C.E. A/L';
  if (edu === 'university') return 'University';
  if (edu === 'phd') return 'PhD / Research';
  return 'Custom Plan';
}

export function matchesEducationScope(
  db: WorklogDB,
  itemLevels?: Array<'ol' | 'al' | 'university' | 'phd' | 'custom'>,
  subject?: string
): boolean {
  const userLevel = db.academicProfile?.educationLevel || 'al';
  const levelOk = !itemLevels || itemLevels.length === 0 || itemLevels.includes(userLevel);
  if (!levelOk) return false;
  if (!subject || !db.academicProfile?.setupCompleted) return true;
  const canon = canonicalizeSubjectName(subject, db);
  if (canon === 'General' || canon === 'Custom' || canon === 'Imported CSV') return true;
  const active = getCanonicalSubjectOptions(db, undefined, false);
  return active.includes(canon);
}

export function getUnitsForExamSubject(
  units: UnifiedUnit[],
  rawSubject: ExamPrepRequest['subject'],
  rawPart?: MathsPartFilter,
  allowedSubjects?: string[]
): UnifiedUnit[] {
  const { subject, part } = normalizeSubjectAndPart(rawSubject, rawPart);
  const normSubj = subject === 'all' ? 'all' : normalizeSubjectId(subject);
  const allowedSet = allowedSubjects ? new Set(allowedSubjects.map((s) => normalizeSubjectId(s))) : null;
  return units.filter((u) => {
    const unitSubj = normalizeSubjectId(u.subject);
    if (normSubj === 'all') {
      if (allowedSet && !allowedSet.has(unitSubj)) {
        return false;
      }
      if (unitSubj === 'maths' && part && part !== 'all' && u.part !== part) return false;
      return true;
    }
    if (unitSubj !== normSubj) return false;
    if (normSubj === 'maths' && part && part !== 'all' && u.part !== part) return false;
    return true;
  });
}

function subjectToTheoryBlockMeta(
  subj: string,
  db: WorklogDB
): { cat: CategoryId; customSubject?: string } {
  const norm = normalizeSubjectId(subj);
  if (norm === 'maths') return { cat: 'maths_theory' };
  if (norm === 'physics') return { cat: 'physics_theory' };
  if (norm === 'chemistry') return { cat: 'chem_theory' };
  return { cat: 'special_study', customSubject: getSubjectDisplayName(norm, db) };
}

function subjectToPaperBlockMeta(
  subj: string,
  db: WorklogDB
): { cat: CategoryId; customSubject?: string } {
  const norm = normalizeSubjectId(subj);
  if (norm === 'maths') return { cat: 'maths_practice' };
  if (norm === 'physics') return { cat: 'physics_practice' };
  if (norm === 'chemistry') return { cat: 'chem_practice' };
  return { cat: 'special_study', customSubject: getSubjectDisplayName(norm, db) };
}

function formatSubjectLabel(
  subj: string,
  part?: MathsPartFilter,
  activeSubjects?: string[],
  db?: WorklogDB
): string {
  if (subj === 'all') {
    if (activeSubjects && activeSubjects.length > 0 && activeSubjects.length <= 3) {
      return activeSubjects.map((s) => formatSubjectLabel(s, part, undefined, db)).join(' + ');
    }
    return 'All Active Subjects';
  }
  if (subj === 'maths') {
    if (part === 'applied') return 'Applied Maths';
    if (part === 'pure') return 'Pure Maths';
    return 'Combined Maths';
  }
  if (subj === 'physics') return 'Physics';
  if (subj === 'chemistry') return 'Chemistry';
  return getSubjectDisplayName(subj, db);
}

export function buildExamPrepCampaign(
  req: ExamPrepRequest,
  db: WorklogDB,
  plan: PlanConfig
): {
  campaign: ExamCampaign;
  daysUpdated: number;
  theoryScheduled: number;
  papersScheduled: number;
  label: string;
} {
  const { subject, part } = normalizeSubjectAndPart(req.subject, req.part);
  const today = getTodayKey();
  const targetDate = req.targetDate >= today ? req.targetDate : today;
  const complexity = clamp(Math.round(req.complexityPct), 10, 100);

  // Determine startDate: if today has < 90m free before sleep cutoff and targetDate > today,
  // or caller explicitly passed startDate (e.g. tomorrow), start cleanly on tomorrow.
  let startDate = req.startDate && req.startDate >= today ? req.startDate : today;
  if (!req.startDate && startDate === today && targetDate > today) {
    const todayRec = ensureDayRecord(db, today, plan);
    const cap = getDayCapacityInfo(today, todayRec, db, plan);
    const nowMin = getNowMinutes(today);
    if (cap.effectiveCutoff - nowMin < 90) {
      startDate = addDays(today, 1);
    }
  }
  if (startDate > targetDate) startDate = targetDate;

  const totalDays = Math.max(1, diffDays(startDate, targetDate) + 1);

  const activeNieSubjects = getActiveExamSubjects(db, plan);
  const allActiveSubjects = getAllActiveSubjects(db, plan);

  // Filter target syllabus units accurately across ALL unit-backed A/L stream subjects
  const allSubjectUnits = getUnitsForExamSubject(plan.units, subject, part, activeNieSubjects);
  const isCustomSingleSubject = subject !== 'all' && allSubjectUnits.length === 0;

  let unitsToSchedule: UnifiedUnit[] = [];
  if (req.includeTheory && allSubjectUnits.length > 0) {
    if (Array.isArray(req.selectedUnitIds)) {
      const chosen = new Set(req.selectedUnitIds);
      unitsToSchedule = allSubjectUnits.filter((u) => chosen.has(u.id));
    } else {
      const pendingUnits = allSubjectUnits.filter((u) => !db.theoryUnits?.[u.id]);
      unitsToSchedule =
        pendingUnits.length > 0 && complexity < 60
          ? pendingUnits
          : pendingUnits.length >= Math.ceil(allSubjectUnits.length * 0.4)
            ? pendingUnits
            : allSubjectUnits;
    }
  }

  // Compute realistic daily study minutes available across each day in the sprint
  const dayKeys: string[] = [];
  const dayCapMinutes: number[] = [];

  for (let d = 0; d < totalDays; d++) {
    const dk = addDays(startDate, d);
    dayKeys.push(dk);
    const day = ensureDayRecord(db, dk, plan);
    const cap = getDayCapacityInfo(dk, day, db, plan);
    const intensity = getEffectiveIntensity(day, db);
    const isToday = dk === today;
    const nowMin = isToday ? getNowMinutes(dk) : cap.wakeMin;

    const existingList = day[day.track] || [];
    const fixedOccupiedMin = existingList
      .filter(
        (b) =>
          isFixedAnchor(b) ||
          b.status === 'completed' ||
          b.status === 'running' ||
          b.cat === 'vtaper' ||
          b.cat === 'walk' ||
          b.cat === 'hobby'
      )
      .reduce((acc, b) => acc + Math.max(10, b.end - b.start), 0);

    const windowAvailMin = Math.max(
      0,
      cap.effectiveCutoff - Math.max(nowMin, cap.wakeMin) - fixedOccupiedMin
    );

    const flexBudgetMin =
      intensity === 'hard' && cap.hardcoreHours !== null
        ? Math.max(60, cap.hardcoreHours * 60 - Math.min(80, fixedOccupiedMin > 120 ? 80 : 0))
        : Math.min(windowAvailMin, day.track === 'home' ? 500 : 340);

    dayCapMinutes.push(Math.max(90, Math.min(windowAvailMin || flexBudgetMin, flexBudgetMin)));
  }

  const totalAvailStudyMin = dayCapMinutes.reduce((a, b) => a + b, 0);
  const papersCount = Math.max(0, Math.round(req.targetPapers));

  const compDesc = describeComplexity(complexity);
  const complexityLabel = `${complexity}% ${compDesc.shortLabel}`;

  // Allocate paper durations so ALL targetPapers reliably fit inside the timeframe
  const idealPaperDur =
    complexity <= 30 ? 90 : complexity <= 44 ? 120 : complexity <= 59 ? 135 : complexity <= 89 ? 150 : 180;
  const hasTheoryWork = req.includeTheory && (unitsToSchedule.length > 0 || isCustomSingleSubject || activeNieSubjects.length === 0);
  const maxPaperShare = hasTheoryWork ? 0.56 : 0.92;
  const maxPaperBudgetMin = Math.max(papersCount * 40, Math.floor(totalAvailStudyMin * maxPaperShare));
  const paperDur =
    papersCount > 0
      ? Math.max(
          40,
          Math.min(
            idealPaperDur,
            Math.floor(maxPaperBudgetMin / papersCount / 5) * 5
          )
        )
      : idealPaperDur;

  const totalPaperMin = papersCount * paperDur;
  const remainingTheoryBudgetMin = Math.max(
    hasTheoryWork ? 90 : 0,
    totalAvailStudyMin - totalPaperMin - (papersCount + 4) * 5
  );

  // Build theory blocks: individual blocks if capacity allows, or smartly grouped high-yield blocks for tight sprints
  interface QueuedTask {
    cat: CategoryId;
    title: string;
    unit: string | null;
    customSubject?: string;
    dur: number;
    isPaper: boolean;
  }

  const theoryQueue: QueuedTask[] = [];
  if (unitsToSchedule.length > 0) {
    const baseTheoryDur = (periods: number) => {
      const base = periods >= 60 ? 75 : periods >= 30 ? 60 : 45;
      const scale =
        complexity <= 30
          ? 0.75
          : complexity <= 44
            ? 0.9
            : complexity <= 59
              ? 1.05
              : complexity <= 89
                ? 1.2
                : 1.35;
      return clamp(Math.round((base * scale) / 5) * 5, 45, 120);
    };

    const rawTheorySum = unitsToSchedule.reduce((acc, u) => acc + baseTheoryDur(u.periods), 0);
    if (rawTheorySum <= remainingTheoryBudgetMin * 1.15) {
      for (const u of unitsToSchedule) {
        const meta = subjectToTheoryBlockMeta(u.subject, db);
        theoryQueue.push({
          cat: meta.cat,
          customSubject: meta.customSubject,
          title: `Exam Prep Theory (${complexity}% ${compDesc.shortLabel}): ${u.title}`,
          unit: u.id,
          dur: baseTheoryDur(u.periods),
          isPaper: false,
        });
      }
    } else {
      // Group units proportionally into realistic 45-60m sprint blocks so full topic breadth fits!
      const slotDur = totalDays === 1 ? 45 : 60;
      const maxSlots = Math.max(1, Math.min(unitsToSchedule.length, Math.floor(remainingTheoryBudgetMin / (slotDur + 5))));
      const chunkSize = Math.ceil(unitsToSchedule.length / maxSlots);
      for (let i = 0; i < unitsToSchedule.length; i += chunkSize) {
        const chunk = unitsToSchedule.slice(i, i + chunkSize);
        const lead = chunk[0];
        const codeSpan =
          chunk.length > 1
            ? `${chunk[0].code}–${chunk[chunk.length - 1].code}`
            : chunk[0].code;
        const topicTitles =
          chunk.length > 2
            ? `${chunk[0].title} + ${chunk.length - 1} more`
            : chunk.map((x) => x.title).join(' & ');
        const meta = subjectToTheoryBlockMeta(lead.subject, db);
        theoryQueue.push({
          cat: meta.cat,
          customSubject: meta.customSubject,
          title: `${formatSubjectLabel(subject, part, allActiveSubjects, db)} Theory (${codeSpan}, ${complexity}% ${compDesc.shortLabel}): ${topicTitles}`,
          unit: lead.id,
          dur: slotDur,
          isPaper: false,
        });
      }
    }
  } else if (req.includeTheory) {
    // Non-NIE custom subjects (O/L, Bio, Commerce, University, PhD, Custom)
    const customTargets =
      subject === 'all'
        ? allActiveSubjects
        : [subject];
    const slotDur = 60;
    const count = Math.max(customTargets.length, Math.min(6, Math.floor(remainingTheoryBudgetMin / (slotDur + 5))));
    for (let i = 0; i < count; i++) {
      const s = customTargets[i % customTargets.length];
      const lbl = getSubjectDisplayName(s, db);
      theoryQueue.push({
        cat: 'special_study',
        customSubject: lbl,
        title: `${lbl} Deep Theory & Notes (${complexityLabel})`,
        unit: null,
        dur: slotDur,
        isPaper: false,
      });
    }
  }

  const subjectsCycle: string[] =
    subject === 'all' ? allActiveSubjects : [subject];

  const paperQueue: QueuedTask[] = [];
  for (let pIdx = 0; pIdx < papersCount; pIdx++) {
    const s = subjectsCycle[pIdx % subjectsCycle.length];
    const norm = normalizeSubjectId(s);
    const lbl = norm === 'maths' ? formatSubjectLabel('maths', part, undefined, db) : formatSubjectLabel(norm, undefined, undefined, db);
    const isAlCore =
      (norm === 'maths' || norm === 'physics' || norm === 'chemistry') &&
      (!db.academicProfile?.educationLevel || db.academicProfile.educationLevel === 'al');
    const paperMeta = isAlCore ? subjectToPaperBlockMeta(norm, db) : { cat: 'special_study' as CategoryId, customSubject: lbl };
    paperQueue.push({
      cat: paperMeta.cat,
      customSubject: paperMeta.customSubject,
      title: `${lbl} Practice Paper #${pIdx + 1} (${complexityLabel})`,
      unit: null,
      dur: paperDur,
      isPaper: true,
    });
  }

  // Interleave theory and papers cleanly
  const mixedQueue: QueuedTask[] = [];
  const ratio =
    paperQueue.length > 0
      ? Math.max(1, Math.floor(theoryQueue.length / paperQueue.length))
      : 99;
  let ti = 0;
  let pi = 0;
  while (ti < theoryQueue.length || pi < paperQueue.length) {
    for (let k = 0; k < ratio && ti < theoryQueue.length; k++) {
      mixedQueue.push(theoryQueue[ti++]);
    }
    if (pi < paperQueue.length) {
      mixedQueue.push(paperQueue[pi++]);
    }
  }

  const campaignId = `camp_${nowMs().toString(36)}`;
  const campaign: ExamCampaign = {
    id: campaignId,
    subject,
    part,
    targetDate,
    startDate,
    complexityPct: complexity,
    includeTheory: req.includeTheory,
    targetPapers: papersCount,
    createdAt: nowDate().toISOString(),
    unitIds: unitsToSchedule.map((u) => u.id),
  };

  // Distribute tasks proportionally across dayCapMinutes
  const totalWeight = dayCapMinutes.reduce((a, b) => a + b, 0) || 1;
  let cursor = 0;
  let theoryScheduled = 0;
  let papersScheduled = 0;

  for (let d = 0; d < dayKeys.length; d++) {
    const dk = dayKeys[d];
    const day = ensureDayRecord(db, dk, plan);
    const list = day[day.track] || [];
    const brk = getEffectiveBreakMin(day, db, plan);

    const preserved = list.filter(
      (b) =>
        isFixedAnchor(b) ||
        b.status === 'completed' ||
        b.status === 'running' ||
        b.status === 'missed' ||
        b.cat === 'vtaper' ||
        b.cat === 'walk'
    );

    const isLast = d === dayKeys.length - 1;
    const share = isLast
      ? mixedQueue.length - cursor
      : Math.round((dayCapMinutes[d] / totalWeight) * mixedQueue.length);
    const takeCount = Math.max(
      cursor < mixedQueue.length ? 1 : 0,
      Math.min(mixedQueue.length - cursor, share)
    );

    const newBlocks: ScheduleBlock[] = [...preserved];
    let addedMinToday = 0;
    for (let k = 0; k < takeCount; k++) {
      const item = mixedQueue[cursor++];
      if (!item) break;
      if (item.isPaper) papersScheduled++;
      else theoryScheduled++;
      addedMinToday += item.dur + brk;

      newBlocks.push({
        id: `${dk}${day.track[0]}ep_${nowMs().toString(36)}_${cursor}`,
        start: 360 + k * (item.dur + brk),
        end: 360 + k * (item.dur + brk) + item.dur,
        orig: [360 + k * (item.dur + brk), 360 + k * (item.dur + brk) + item.dur],
        ideal: item.dur,
        cat: item.cat,
        unit: item.unit,
        customSubject: item.customSubject,
        stage: null,
        status: 'pending',
        elapsedSec: 0,
        custom: true,
        isPaper: item.isPaper,
        campaignId,
        complexityPct: complexity,
        title: item.title,
      });
    }

    day[day.track] = newBlocks;
    // Clear unstarted default template on the inactive track so switching tracks later inherits the exam campaign
    const otherTrack = day.track === 'class' ? 'home' : 'class';
    const otherList = day[otherTrack];
    if (
      Array.isArray(otherList) &&
      otherList.every((b) => b.status === 'pending' && !b.custom && !b.campaignId)
    ) {
      delete day[otherTrack];
    }

    // Sync Hardcore mode hour cap to the actual exam sprint + preserved flexible volume on this day
    const intensity = getEffectiveIntensity(day, db);
    if (intensity === 'hard') {
      const preservedFlexMin = preserved
        .filter((b) => b.cat !== 'class_session' && b.cat !== 'free_time' && b.status !== 'missed')
        .reduce((acc, b) => acc + Math.max(10, b.end - b.start), 0);
      const neededHrs = Math.max(1, Math.ceil((preservedFlexMin + addedMinToday) / 60));
      const cap = getDayCapacityInfo(dk, day, db, plan);
      day.hardcoreHours = Math.min(cap.maxFreeHours, neededHrs);
      packDaySchedule(dk, db, plan, { pullFromNow: dk === today });
    } else {
      packDaySchedule(dk, db, plan, { pullFromNow: dk === today });
    }
  }

  db.examCampaigns = [
    ...(db.examCampaigns || []).filter(
      (c) => !(c.subject === subject && (c.part || 'all') === (part || 'all'))
    ),
    campaign,
  ];

  return {
    campaign,
    daysUpdated: dayKeys.length,
    theoryScheduled,
    papersScheduled,
    label: formatSubjectLabel(subject, part, allActiveSubjects, db),
  };
}

/**
 * If an active ExamCampaign covers `dayKey` and the currently active track's list
 * has zero blocks from that campaign (and no completed/running blocks), automatically
 * hydrate the active track with that campaign's schedule so switching School <-> Home
 * Day preserves the user's exam sprint.
 */
export function syncActiveCampaignToDayTrack(
  dayKey: string,
  db: WorklogDB,
  plan: PlanConfig
): boolean {
  const activeMatches = (db.examCampaigns || []).filter(
    (c) => dayKey >= c.startDate && dayKey <= c.targetDate
  );
  if (activeMatches.length === 0) return false;

  const day = ensureDayRecord(db, dayKey, plan);
  const list = day[day.track] || [];
  if (list.some((b) => b.campaignId && activeMatches.some((c) => c.id === b.campaignId))) {
    return false;
  }
  if (list.some((b) => b.status === 'completed' || b.status === 'running' || b.status === 'paused')) {
    return false;
  }

  const active = activeMatches[activeMatches.length - 1];
  const res = buildExamPrepCampaign(
    {
      subject: active.subject,
      part: active.part,
      startDate: dayKey,
      targetDate: active.targetDate,
      complexityPct: active.complexityPct,
      includeTheory: active.includeTheory,
      targetPapers: active.targetPapers,
      selectedUnitIds: active.unitIds,
    },
    db,
    plan
  );
  const freshDay = db.days[dayKey] || day;
  const updatedList = freshDay[freshDay.track] || [];
  return updatedList.some((b) => b.campaignId === res.campaign.id);
}
