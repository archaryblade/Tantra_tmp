import type {
  AdaptiveInsights,
  CategoryId,
  CoachReplanRecord,
  CoachReplanSnapshot,
  CoachReplanTrigger,
  DayRecord,
  FocusMode,
  IntensityMode,
  ModelWeekDay,
  ModelWeekPlan,
  ModelWeekSlot,
  ModelWeekSubjectBudget,
  PlanConfig,
  RunwayPhaseId,
  ScheduleBlock,
  ScheduleWarning,
  TrackType,
  WorklogDB,
} from '../types.ts';
import {
  computeAdaptiveInsights,
  computeBjorkInterleavingBonus,
  computeCircadianUltradianFactor,
  computeRunwayPlanForDb,
  computeSleepConsistency,
  computeZpdPriorityBoost,
  evaluateCoachFeasibility,
  getHardSleepCutoffMin,
  getMinSleepMinutes,
  getNextDayWakeMin,
  getSubjectDisplayName,
  getWakeMinForTrack,
  rankTopicsByMarksPerHour,
  recordSleepNightEntry,
} from './studyEngine.ts';
import { buildDayTemplate, ensureDayRecord, hasAnyScheduleSource } from './migrate.ts';
import { clamp } from './math.ts';
import { addDays, diffDays, formatMin12, getNowMinutes, getTodayKey, inferTrackForDate, nowMs, nowDate, parseDateKey } from './time.ts';
import { getBlockEffectiveSec, getBlockLiveSec, getMinCompleteSec, isPaperBlock } from './xp.ts';

const CAT_BASE_PRIORITY: Record<string, number> = {
  maths_practice: 102,
  physics_practice: 100,
  chem_practice: 98,
  class_session: 96,
  special_study: 94,
  maths_theory: 95,
  physics_theory: 93,
  chem_theory: 91,
  recall: 76,
  vtaper: 74,
  english: 45,
  hobby: 38,
  walk: 35,
  adaptive_buffer: 20,
  free_time: 10,
};

export function isImmutableClass(b: ScheduleBlock): boolean {
  if (b.custom) return false;
  return (
    b.cat === 'class_session' ||
    b.cat === 'free_time' ||
    /^\[FIXED CLASS\]|^\[SCHOOL\]|^\[FREE TIME\]/i.test(b.title || '')
  );
}

export function isFixedAnchor(b: ScheduleBlock): boolean {
  return isImmutableClass(b) || Boolean(b.pin);
}

export function getEffectiveIntensity(day: DayRecord | undefined, db: WorklogDB): IntensityMode {
  return day?.intensity || db.intensity || 'normal';
}

export function getEffectiveFocus(day: DayRecord | undefined, db: WorklogDB): FocusMode {
  return day?.focus || db.focus || 'deep_focus';
}

export function getEffectiveBreakMin(
  day: DayRecord | undefined,
  db: WorklogDB,
  plan: PlanConfig
): number {
  const custom = day?.breakMin ?? db.breakMin;
  if (custom !== undefined && custom !== null && Number.isFinite(custom)) {
    return clamp(Math.round(custom), 3, 60);
  }
  const mode = getEffectiveIntensity(day, db);
  return plan.scheduler.modeBreaks[mode] ?? (mode === 'light' ? 25 : mode === 'hard' ? 5 : 15);
}

export function getPreferredSleepCutoff(day: DayRecord | undefined, db: WorklogDB): number {
  return day?.cutoff ?? db.sleepCutoffMin ?? 1380; // 11:00 PM default
}

export interface DayCapacityInfo {
  wakeMin: number;
  fixedClassMin: number;
  maxFreeHours: number;
  scheduledFlexMin: number;
  recommendedCapMin: number;
  hardcoreHours: number | null;
  effectiveCutoff: number;
  sleepFloorCutoff?: number;
  remainingWallMin: number;
  cutoffPassed: boolean;
}

function sumFreeMinutesInRange(
  rangeStart: number,
  rangeEnd: number,
  occupied: Array<[number, number]>
): number {
  if (rangeEnd <= rangeStart) return 0;
  const clamped = occupied
    .map(([s, e]): [number, number] => [Math.max(rangeStart, s), Math.min(rangeEnd, e)])
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);

  const merged: Array<[number, number]> = [];
  for (const [s, e] of clamped) {
    if (merged.length === 0 || s > merged[merged.length - 1][1]) {
      merged.push([s, e]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
    }
  }

  let free = rangeEnd - rangeStart;
  for (const [s, e] of merged) {
    free -= e - s;
  }
  return Math.max(0, free);
}

export function getDayCapacityInfo(
  dayKey: string,
  day: DayRecord | undefined,
  db: WorklogDB,
  plan: PlanConfig
): DayCapacityInfo {
  const track: TrackType = day?.track || inferTrackForDate(dayKey, db);
  const blocks = day?.[track] || [];
  const intensity = getEffectiveIntensity(day, db);

  const isToday = dayKey === getTodayKey();
  const nowMin = isToday ? getNowMinutes(dayKey) : 0;
  const wakeMin = getWakeMinForTrack(track, db);
  const effectiveStartMin = isToday ? Math.max(wakeMin, nowMin) : wakeMin;

  const fixedClassMin = blocks
    .filter((b) => isImmutableClass(b) && b.status !== 'missed')
    .reduce((acc, b) => acc + Math.max(0, b.end - b.start), 0);

  const prefCutoff = getPreferredSleepCutoff(day, db);
  const sleepFloorCutoff = getNextDayWakeMin(dayKey, db) + 1440 - getMinSleepMinutes(db);
  const hardCeiling = getHardSleepCutoffMin(dayKey, prefCutoff, db, plan.scheduler.cutoff);
  const cutoffPassed = isToday && hardCeiling <= effectiveStartMin;

  // Compute exact non-overlapping free intervals from effectiveStartMin to hardCeiling.
  // Note: already-completed blocks do NOT block remaining free time even if their planned
  // slot ended later in the day, because completed tasks free up remaining time when packed.
  const occupiedIntervals: Array<[number, number]> = [];
  for (const b of blocks) {
    if (b.status === 'missed') continue;
    if (isImmutableClass(b)) {
      occupiedIntervals.push([b.start, b.end]);
    } else if (b.status === 'running') {
      const remStart = Math.max(effectiveStartMin, b.start);
      const remEnd = Math.max(remStart, b.end);
      occupiedIntervals.push([remStart, remEnd]);
    }
  }

  const remainingWallMin = sumFreeMinutesInRange(
    effectiveStartMin,
    hardCeiling,
    occupiedIntervals
  );

  const doneOrRunningFlexMin = blocks
    .filter(
      (b) =>
        !isImmutableClass(b) &&
        b.cat !== 'free_time' &&
        b.cat !== 'hobby' &&
        (b.status === 'completed' || b.status === 'running')
    )
    .reduce((acc, b) => acc + Math.max(0, b.end - b.start), 0);

  // Reserve ~10% for breaks between blocks
  const remainingStudyRoomMin = Math.floor(remainingWallMin * 0.9);
  const maxFreeHours = clamp(
    Math.floor((doneOrRunningFlexMin + remainingStudyRoomMin) / 60),
    1,
    20
  );

  const scheduledFlexMin = blocks
    .filter(
      (b) =>
        !isImmutableClass(b) &&
        b.cat !== 'free_time' &&
        b.cat !== 'hobby' &&
        b.status !== 'missed' &&
        b.status !== 'unscheduled'
    )
    .reduce((acc, b) => acc + Math.max(0, b.end - b.start), 0);

  const recommendedCapMin = track === 'class' ? 360 : 540; // 6h school day / 9h home day
  const rawHc = day?.hardcoreHours ?? db.hardcoreHours ?? null;
  const hardcoreHours =
    intensity === 'hard' && rawHc !== null
      ? clamp(Math.round(rawHc), 1, maxFreeHours)
      : intensity === 'hard'
        ? Math.min(maxFreeHours, track === 'class' ? 5 : 9)
        : null;

  const effectiveCutoff = hardCeiling;

  return {
    wakeMin,
    fixedClassMin,
    maxFreeHours,
    scheduledFlexMin,
    recommendedCapMin,
    hardcoreHours,
    effectiveCutoff,
    sleepFloorCutoff,
    remainingWallMin,
    cutoffPassed,
  };
}

function scoreBlockPriority(
  b: ScheduleBlock,
  intensity: IntensityMode,
  focus: FocusMode,
  dayKey: string,
  nowMin: number,
  plan: PlanConfig,
  insights?: AdaptiveInsights | null,
  autoAdaptEnabled = false,
  db?: WorklogDB,
  recentPlacedCats: Array<CategoryId | string> = []
): number {
  let s = CAT_BASE_PRIORITY[b.cat] ?? 50;
  const cf = plan.scheduler.cats[b.cat];
  const isPap = isPaperBlock(b, plan);
  const isTh = /_theory$/.test(b.cat) || (b.cat === 'special_study' && /theory|deep study/i.test(b.title));

  if (isPap) s += 14;
  if (b.status === 'paused') s += 15;
  if (b.custom) s += 10;
  if (b.campaignId) s += isPap ? 45 : 26;
  if (dayKey <= plan.meta.theoryDeadline && isTh) s += 18;

  if (autoAdaptEnabled && insights) {
    s += insights.focusBoosts[b.cat] ?? 0;
    const nowWin = nowMin < 720 ? 'morning' : nowMin < 1080 ? 'afternoon' : 'evening';
    if (insights.bestWindow === nowWin && (isTh || isPap || b.cat === 'special_study')) {
      s += 8;
    }
  }

  // Research-based procedural adjustments:
  // 1) Borbely Circadian + Kleitman 90-min BRAC ultradian efficiency modulates cognitively demanding study blocks
  if (isTh || isPap || b.cat === 'special_study') {
    const peakHr =
      insights?.bestWindow === 'evening' ? 19 : insights?.bestWindow === 'afternoon' ? 15.5 : 9.5;
    const bio = computeCircadianUltradianFactor(b.start || nowMin, 0, peakHr);
    s += Math.round((bio - 0.95) * 32);
  }
  // 2) Bjork desirable-difficulty cross-subject interleaving
  s += computeBjorkInterleavingBonus(b.cat, recentPlacedCats);
  // 3) Vygotsky ZPD mastery band (45-88%) + overdue FSRS cards + exam proximity + marks/hour ranking boost
  if (db) {
    const subj = b.customSubject || plan.categories[b.cat]?.subj;
    s += computeZpdPriorityBoost(b.unit, db, subj, dayKey);
    if (b.unit && insights?.topicRanks && insights.topicRanks.length > 0) {
      const rankIdx = insights.topicRanks.findIndex((r) => r.unitId === b.unit);
      if (rankIdx >= 0) {
        const maxR = Math.max(1, insights.topicRanks[0].score);
        s += Math.round((insights.topicRanks[rankIdx].score / maxR) * 16);
      }
    }
  }

  if (intensity === 'hard') {
    if (isTh || isPap || b.cat === 'special_study') s += 15;
    if (b.cat === 'walk' || b.cat === 'english' || b.cat === 'hobby') s -= 20;
  } else if (intensity === 'light') {
    if (b.cat === 'walk' || b.cat === 'english') s -= 40;
  }

  if (focus === 'deep_focus') {
    if (b.id.includes('_df_')) s += 45;
    if (isTh || isPap || b.cat === 'special_study') s += 24;
  } else if (focus === 'theory') {
    if (isTh) s += 45;
    if (b.cat === 'recall') s += 15;
    if (isPap) s -= 35;
  } else if (focus === 'paper') {
    if (isPap) s += 42;
    if (isTh) s -= 25;
  } else if (focus === 'workout') {
    if (b.cat === 'vtaper' || b.cat === 'walk') s += 55;
  } else if (focus === 'balanced' && dayKey <= plan.meta.theoryDeadline && isTh) {
    s += 16;
  }

  if (cf?.softWindow && cf.window && nowMin > cf.window[1] && focus !== 'workout') {
    s = Math.round(s * (cf.latePenalty ?? 0.4));
  }
  return s;
}

export function packDaySchedule(
  dayKey: string,
  db: WorklogDB,
  plan: PlanConfig,
  options: { pullFromNow?: boolean } = {}
): { placed: number; dropped: number } {
  const day = ensureDayRecord(db, dayKey, plan);
  const track = day.track;
  const list = day[track] || [];
  const todayKey = getTodayKey();
  const isToday = dayKey === todayKey;
  const isUpcomingOrToday = dayKey >= todayKey;
  const capInfo = getDayCapacityInfo(dayKey, day, db, plan);
  const nowMin = isToday ? getNowMinutes(dayKey) : capInfo.wakeMin;
  const pullNow = Boolean(options.pullFromNow);

  const intensity = getEffectiveIntensity(day, db);
  const focus = getEffectiveFocus(day, db);
  const buf = getEffectiveBreakMin(day, db, plan);
  const autoAdapt = db.routineBlueprint ? db.routineBlueprint.autoAdaptEnabled !== false : false;
  const insights = autoAdapt ? computeAdaptiveInsights(db, plan) : null;
  const deepFocusInsights = insights || (focus === 'deep_focus' ? computeAdaptiveInsights(db, plan) : null);
  const sleepStats = computeSleepConsistency(db, dayKey);
  const runway = computeRunwayPlanForDb(db, plan);
  const isModernWorkspace = Boolean(
    db.routineBlueprint ||
      db.academicProfile?.setupCompleted ||
      (db.paperAttempts?.length || 0) > 0 ||
      (db.mistakeNotebook?.length || 0) > 0 ||
      (db.sleepLogs && Object.keys(db.sleepLogs).length > 0)
  );
  const rankedTopics =
    isUpcomingOrToday && (isModernWorkspace || runway.theoryBehindPace)
      ? rankTopicsByMarksPerHour(db, plan, { todayKey: dayKey })
      : [];
  const weak20Units = rankedTopics.filter((r) => r.isWeak20);
  const weak20IdSet = new Set(weak20Units.map((r) => r.unitId));

  // Auto-automations for today & upcoming 48h (never alter untouched legacy snapshots)
  if (isUpcomingOrToday) {
    const existingDrillSources = new Set<string>();
    const trackedMistakeIds = new Set<string>();
    for (const dRec of Object.values(db.days || {})) {
      for (const blk of [...(dRec.class || []), ...(dRec.home || [])]) {
        if (blk.speedDrillSourceId && blk.status !== 'missed') {
          existingDrillSources.add(blk.speedDrillSourceId);
        }
        if (blk.mistakeIds && blk.status !== 'missed') {
          for (const mid of blk.mistakeIds) trackedMistakeIds.add(mid);
        }
      }
    }

    // 1. Timed Speed Drill auto-acceleration within next 48h for slow (>1.05x) or <75% papers
    if (diffDays(todayKey, dayKey) <= 2) {
      const catForSubj = (subjRaw: string): CategoryId => {
        const s = subjRaw.toLowerCase();
        if (s.includes('math')) return 'maths_practice';
        if (s.includes('phys')) return 'physics_practice';
        if (s.includes('chem')) return 'chem_practice';
        return 'special_study';
      };

      const drillCandidates: Array<{
        sourceId: string;
        title: string;
        cat: CategoryId;
        unit: string | null;
        baseMin: number;
      }> = [];

      for (const [dk, dRec] of Object.entries(db.days || {})) {
        const gapDays = diffDays(dk, dayKey);
        if (gapDays < 0 || gapDays > 2) continue;
        for (const blk of [...(dRec.class || []), ...(dRec.home || [])]) {
          if (blk.status !== 'completed' || !isPaperBlock(blk, plan)) continue;
          const baseMin = blk.ideal || Math.max(20, blk.end - blk.start);
          const ratio =
            blk.paperGate?.speedRatio ?? getBlockEffectiveSec(blk) / Math.max(60, baseMin * 60);
          const pct =
            blk.paperGate && typeof blk.paperGate.got === 'number' && blk.paperGate.total
              ? (blk.paperGate.got / blk.paperGate.total) * 100
              : null;
          if (ratio > 1.05 || (pct !== null && pct < 75)) {
            drillCandidates.push({
              sourceId: `blk:${blk.id}`,
              title: blk.title,
              cat: isPaperBlock(blk, plan) ? blk.cat : 'special_study',
              unit: blk.unit ?? null,
              baseMin,
            });
          }
        }
      }

      const curNowMs = nowMs();
      for (const pa of db.paperAttempts || []) {
        if (curNowMs - pa.takenAt > 48 * 3600_000) continue;
        const pct = pa.totalMax > 0 ? (pa.totalGot / pa.totalMax) * 100 : 100;
        const sr = pa.speedRatio ?? 1;
        if (sr > 1.05 || pct < 75) {
          drillCandidates.push({
            sourceId: `pa:${pa.id}`,
            title: pa.paperTitle,
            cat: catForSubj(pa.subject),
            unit: pa.unitId ?? null,
            baseMin: Math.max(20, Math.round((pa.durationSec || 3600) / 60)),
          });
        }
      }

      for (const dc of drillCandidates) {
        if (existingDrillSources.has(dc.sourceId)) continue;
        existingDrillSources.add(dc.sourceId);
        const tighterMin = clamp(Math.round((dc.baseMin * 0.9) / 5) * 5, 15, Math.max(15, dc.baseMin - 5));
        const cleanName = dc.title.replace(/^Timed Speed Drill:\s*/i, '');
        list.push({
          id: `spd_${nowMs().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          start: nowMin,
          end: nowMin + tighterMin,
          orig: [nowMin, nowMin + tighterMin],
          ideal: tighterMin,
          baseIdeal: tighterMin,
          cat: dc.cat,
          unit: dc.unit,
          stage: null,
          isPaper: true,
          speedDrillSourceId: dc.sourceId,
          status: 'pending',
          elapsedSec: 0,
          title: `Timed Speed Drill: ${cleanName}`.slice(0, 120),
          whyThisTopic: 'Auto-accelerated drill: >1.05× time or <75% score (10% tighter cap)',
          whyThisTopicSi: 'වේග පෙරහුරුව: කාලය >1.05× හෝ ලකුණු <75% නිසා 10% කෙටි කාල සීමාවක්',
        });
      }
    }

    // 2. Error-Fix & FSRS Retrieval block for unresolved >24h mistakes
    const curMs = nowMs();
    const overdueMistakes = (db.mistakeNotebook || []).filter(
      (mk) =>
        !mk.resolved &&
        curMs - mk.createdAt >= 24 * 3600_000 &&
        !trackedMistakeIds.has(mk.id)
    );
    if (
      overdueMistakes.length > 0 &&
      !list.some((b) => b.status !== 'missed' && b.mistakeIds && b.mistakeIds.length > 0)
    ) {
      const batch = overdueMistakes.slice(0, 3);
      const topUnitId = batch.find((m) => m.unitId)?.unitId ?? null;
      list.push({
        id: `errfix_${curMs.toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        start: nowMin,
        end: nowMin + 20,
        orig: [nowMin, nowMin + 20],
        ideal: 20,
        baseIdeal: 20,
        cat: 'recall',
        unit: topUnitId,
        stage: null,
        mistakeIds: batch.map((m) => m.id),
        status: 'pending',
        elapsedSec: 0,
        title: `Error-Fix & FSRS Retrieval (${batch.length} mistake${batch.length > 1 ? 's' : ''})`,
        whyThisTopic: `${batch[0].topic}: unresolved >24h mistake review`,
        whyThisTopicSi: `${batch[0].topic}: පැය 24+ නොවිසඳුණු වැරදි පුනරීක්ෂණය`,
      });
    }

    // 3. Weak-20% Unit Hunter daily allocation guarantee (skipped in deep_focus so single-topic block isn't fragmented)
    if (
      focus !== 'deep_focus' &&
      isModernWorkspace &&
      weak20Units.length > 0 &&
      !list.some((b) => b.status !== 'missed' && b.unit && weak20IdSet.has(b.unit))
    ) {
      const topWeak = weak20Units[0];
      const weakCat: CategoryId = topWeak.theoryDone
        ? topWeak.subject === 'maths'
          ? 'maths_practice'
          : topWeak.subject === 'physics'
            ? 'physics_practice'
            : 'chem_practice'
        : topWeak.subject === 'maths'
          ? 'maths_theory'
          : topWeak.subject === 'physics'
            ? 'physics_theory'
            : 'chem_theory';
      list.push({
        id: `wk20_${curMs.toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        start: nowMin,
        end: nowMin + 45,
        orig: [nowMin, nowMin + 45],
        ideal: 45,
        baseIdeal: 45,
        cat: weakCat,
        unit: topWeak.unitId,
        stage: null,
        status: 'pending',
        elapsedSec: 0,
        title: `Weak-20% Attack: ${topWeak.title}`.slice(0, 120),
        whyThisTopic: `Weak-20% (<85%): ${topWeak.whyEn}`,
        whyThisTopicSi: `දුර්වල 20% (<85%): ${topWeak.whySi}`,
      });
    }

    // 4. Theory Deadline Runway Guard: suppress optional hobbies/buffers and sweep high-yield theory
    if (runway.theoryBehindPace) {
      for (let i = list.length - 1; i >= 0; i--) {
        const blk = list[i];
        if (blk.cat === 'adaptive_buffer' && blk.status === 'pending' && (blk.elapsedSec || 0) === 0 && !blk.custom) {
          list.splice(i, 1);
        } else if (blk.cat === 'hobby' && !blk.pin && ['pending', 'paused'].includes(blk.status)) {
          blk.status = 'unscheduled';
          blk.reason = 'theory_runway';
        }
      }
      const hasPendingTheory = list.some(
        (b) => b.status !== 'missed' && /_theory$/.test(b.cat) && !db.theoryUnits?.[b.unit || '']
      );
      if (!hasPendingTheory && focus !== 'deep_focus') {
        const topTheory = rankedTopics.find((r) => !db.theoryUnits?.[r.unitId]);
        if (topTheory) {
          const thCat: CategoryId =
            topTheory.subject === 'maths'
              ? 'maths_theory'
              : topTheory.subject === 'physics'
                ? 'physics_theory'
                : 'chem_theory';
          list.push({
            id: `thsweep_${curMs.toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
            start: nowMin,
            end: nowMin + 45,
            orig: [nowMin, nowMin + 45],
            ideal: 45,
            baseIdeal: 45,
            cat: thCat,
            unit: topTheory.unitId,
            stage: null,
            status: 'pending',
            elapsedSec: 0,
            runwayPhase: 'learn',
            title: `Rapid Theory Sweep: ${topTheory.title}`.slice(0, 120),
            whyThisTopic: 'Theory deadline guard: high-yield rapid sweep',
            whyThisTopicSi: 'සිද්ධාන්ත කාලසීමා ආරක්ෂකය: වේගවත් ඒකක ආවරණය',
          });
        }
      }
    }
  }

  // Sleep is a hard rule across ALL modes (never schedule past cutoff or cut into 7h+ sleep floor)
  const packCeiling = capInfo.effectiveCutoff;

  // Locked intervals: completed blocks in active range, running block, fixed anchors (class/free_time/pin)
  const lockedIntervals: Array<[number, number]> = [];
  for (const b of list) {
    if (b.status === 'running') {
      lockedIntervals.push([Math.min(b.start, nowMin), Math.max(b.end, nowMin)]);
    } else if (b.status === 'completed') {
      const recoveryEnd = b.brk && b.brk[1] > nowMin ? b.brk[1] : b.end;
      lockedIntervals.push([b.start, Math.max(b.end, recoveryEnd)]);
    } else if (isFixedAnchor(b) && b.status !== 'missed') {
      // Give 15m recovery/commute gap after long >= 180m school/class blocks; don't steal pre-class wake slots
      const preBuffer = isImmutableClass(b) ? 0 : buf;
      const postRecovery =
        b.cat === 'free_time'
          ? 5
          : isImmutableClass(b) && b.end - b.start >= 180
            ? 15
            : buf;
      lockedIntervals.push([Math.max(0, b.start - preBuffer), b.end + postRecovery]);
    }
  }

  // Merge locked intervals and build free gaps starting from nowMin
  const sortedLocked = lockedIntervals.sort((a, b) => a[0] - b[0]);
  const gaps: Array<[number, number]> = [];
  let cursor = nowMin;
  for (const [l0, l1] of sortedLocked) {
    if (l1 <= cursor) continue;
    if (l0 > cursor) {
      gaps.push([cursor, Math.min(l0, packCeiling)]);
    }
    cursor = Math.max(cursor, l1);
    if (cursor >= packCeiling) break;
  }
  if (cursor < packCeiling) {
    gaps.push([cursor, packCeiling]);
  }

  const recentCompletedCats = list
    .filter((b) => b.status === 'completed' || b.status === 'running')
    .map((b) => b.cat)
    .slice(-2);

  // Deep Focus consolidation when a day has fragmented untouched template study slices
  if (focus === 'deep_focus') {
    const untouchedTemplateStudy = list.filter(
      (b) =>
        ['pending', 'unscheduled'].includes(b.status) &&
        !isFixedAnchor(b) &&
        !b.custom &&
        !b.fixed &&
        (b.elapsedSec || 0) === 0 &&
        !b.id.includes('_df_') &&
        /_theory$|_practice$|recall|special_study/.test(b.cat)
    );
    const hasActiveDf = list.some((b) => b.id.includes('_df_') && b.status !== 'missed');
    if (!hasActiveDf && untouchedTemplateStudy.length >= 2) {
      const dfDropIds = new Set(untouchedTemplateStudy.map((b) => b.id));
      for (let i = list.length - 1; i >= 0; i--) {
        if (dfDropIds.has(list[i].id)) list.splice(i, 1);
      }
      const allRankedForDf =
        rankedTopics.length > 0 ? rankedTopics : rankTopicsByMarksPerHour(db, plan, { todayKey: dayKey });
      const activeCampaign = (db.examCampaigns || []).find(
        (c) => dayKey >= c.startDate && dayKey <= c.targetDate
      );
      const campPool = activeCampaign
        ? allRankedForDf.filter((r) => {
            if (activeCampaign.subject !== 'all' && r.subject !== activeCampaign.subject) return false;
            if (activeCampaign.subject === 'maths' && activeCampaign.part && activeCampaign.part !== 'all') {
              const u = plan.units.find((x) => x.id === r.unitId);
              if (u?.part && u.part !== activeCampaign.part) return false;
            }
            return true;
          })
        : [];
      const dfPool = campPool.length > 0 ? campPool : allRankedForDf.filter((r) => r.isWeak20);
      const topRank = (dfPool.length > 0 ? dfPool : allRankedForDf)[0] || null;
      const topUnit = topRank ? plan.units.find((u) => u.id === topRank.unitId) || null : null;
      const bestFreeSpan = gaps.reduce((mx, [g0, g1]) => Math.max(mx, g1 - g0), 0);
      const adaptiveTarget =
        (deepFocusInsights?.deepFocusTargetMin ?? 420) >= 420
          ? 450
          : Math.max(60, deepFocusInsights?.deepFocusTargetMin ?? 420);
      const levelPeriodsSum = (topUnit?.levels || []).reduce(
        (sum, lv) => sum + (Number(lv.periods) || 0),
        0
      );
      const effectivePeriods = Math.max(topUnit?.periods || 25, levelPeriodsSum);
      const topicNeed = topUnit
        ? clamp(
            Math.round((effectivePeriods * (topRank?.theoryDone ? 6 : 10)) / 15) * 15,
            60,
            450
          )
        : adaptiveTarget;
      const dfDur = clamp(
        Math.floor(Math.min(topicNeed, adaptiveTarget, Math.max(60, bestFreeSpan - 10)) / 5) * 5,
        45,
        450
      );
      const dfCat: CategoryId = topUnit
        ? topRank?.theoryDone
          ? topUnit.subject === 'maths'
            ? 'maths_practice'
            : topUnit.subject === 'physics'
              ? 'physics_practice'
              : 'chem_practice'
          : topUnit.subject === 'maths'
            ? 'maths_theory'
            : topUnit.subject === 'physics'
              ? 'physics_theory'
              : 'chem_theory'
        : untouchedTemplateStudy[0].cat;
      const bestGapStart = gaps.slice().sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0]?.[0] ?? nowMin;
      list.push({
        id: `${dayKey}${track[0]}_df_${nowMs().toString(36)}`,
        start: bestGapStart,
        end: bestGapStart + dfDur,
        orig: [bestGapStart, bestGapStart + dfDur],
        ideal: dfDur,
        baseIdeal: topicNeed,
        cat: dfCat,
        unit: topUnit ? topUnit.id : untouchedTemplateStudy[0].unit,
        stage: null,
        status: 'pending',
        elapsedSec: 0,
        title: topUnit
          ? `Deep Focus Mastery: ${topUnit.title}`.slice(0, 120)
          : untouchedTemplateStudy[0].title,
        whyThisTopic: topRank
          ? `${topRank.whyEn} · Full topic completion block`
          : 'Deep Focus single-topic completion block',
        whyThisTopicSi: topRank
          ? `${topRank.whySi} · සම්පූර්ණ ඒකක අවධාන සැසිය`
          : 'ගැඹුරු අවධානය — එක් ඒකකයක් සම්පූර්ණ කිරීම',
      });
    }
  }

  // Gather movable candidate blocks
  const candidates = list
    .filter(
      (b) =>
        ['pending', 'paused', 'unscheduled'].includes(b.status) && !isFixedAnchor(b)
    )
    .map((b) => {
      let ideal =
        b.ideal ||
        (b.orig ? Math.max(15, b.orig[1] - b.orig[0]) : Math.max(15, b.end - b.start));
      const isDfBlock = b.id.includes('_df_');
      if (
        autoAdapt &&
        insights &&
        !b.custom &&
        !b.fixed &&
        (b.elapsedSec || 0) === 0 &&
        b.loggedMin === undefined &&
        b.cat !== 'class_session' &&
        b.cat !== 'free_time'
      ) {
        if (!b.baseIdeal) b.baseIdeal = ideal;
        if (isDfBlock && focus === 'deep_focus') {
          const adaptiveCap =
            (insights.deepFocusTargetMin ?? 420) >= 420
              ? 450
              : Math.max(60, insights.deepFocusTargetMin ?? 420);
          ideal = clamp(Math.min(b.baseIdeal, adaptiveCap), 60, 480);
          b.ideal = ideal;
        } else if (!isDfBlock && insights.categoryMultipliers[b.cat]) {
          ideal = clamp(Math.round((b.baseIdeal * insights.categoryMultipliers[b.cat]) / 5) * 5, 20, 120);
          b.ideal = ideal;
        }
      }
      const cf = plan.scheduler.cats[b.cat] || { rigid: b.cat === 'hobby' };
      const isRigid = b.fixed ?? cf.rigid ?? (cf.minFrac === undefined);
      const minDur = isDfBlock && !b.fixed
        ? clamp(Math.round((ideal * 0.5) / 5) * 5, 45, ideal)
        : isRigid
          ? ideal
          : clamp(Math.round((ideal * (cf.minFrac ?? 0.6)) / 5) * 5, 15, ideal);
      let prio = scoreBlockPriority(
        b,
        intensity,
        focus,
        dayKey,
        nowMin,
        plan,
        insights,
        autoAdapt,
        db,
        recentCompletedCats
      );
      if (b.unit && weak20IdSet.has(b.unit)) prio += 16;
      if (runway.theoryBehindPace && /_theory$/.test(b.cat)) prio += 18;
      if (b.speedDrillSourceId) prio += 14;
      if (b.mistakeIds && b.mistakeIds.length > 0) prio += 14;
      return {
        block: b,
        ideal,
        minDur,
        prio,
        origStart: b.was ? b.was[0] : b.start,
      };
    })
    .sort((a, b) => {
      const ao = a.block.order;
      const bo = b.block.order;
      if (ao !== undefined && bo !== undefined && ao !== bo) return ao - bo;
      if (ao !== undefined && bo === undefined) return -1;
      if (ao === undefined && bo !== undefined) return 1;
      return b.prio - a.prio || a.origStart - b.origStart;
    });

  // Hardcore hours cap + recovery load reduction after a sleep overrun or consecutive short weekdays
  const baseHardCap =
    intensity === 'hard' && capInfo.hardcoreHours !== null
      ? capInfo.hardcoreHours * 60
      : Infinity;

  const isNextDayAfterBadNight = Boolean(
    sleepStats.needsRecoveryLoadCut &&
      sleepStats.latestNight &&
      sleepStats.latestNight.date < dayKey &&
      diffDays(sleepStats.latestNight.date, dayKey) === 1
  );
  const isRecoveryCutActive =
    isNextDayAfterBadNight || (sleepStats.weekdaySleepGuardActive && dayKey >= todayKey);
  const recoveryBaselineMin =
    baseHardCap < Infinity ? baseHardCap : capInfo.recommendedCapMin;
  const recoveryBudgetMin = isRecoveryCutActive
    ? Math.max(
        90,
        Math.round((recoveryBaselineMin * (1 - sleepStats.recoveryCutPct / 100)) / 15) * 15
      )
    : Infinity;
  const maxFlexMinBudget = Math.min(baseHardCap, recoveryBudgetMin);

  let usedFlexMin = list
    .filter(
      (b) =>
        !isImmutableClass(b) &&
        (b.status === 'completed' ||
          b.status === 'running' ||
          (b.pin && b.status !== 'missed' && b.status !== 'unscheduled'))
    )
    .reduce((acc, b) => acc + Math.max(0, b.end - b.start), 0);

  let placedCount = 0;
  let droppedCount = 0;

  const gapCursors = gaps.map((g) => g[0]);

  const tryFit = (minStart: number, dur: number): number | null => {
    for (let i = 0; i < gaps.length; i++) {
      const st = Math.max(gapCursors[i], gaps[i][0], minStart);
      if (st + dur <= gaps[i][1]) {
        gapCursors[i] = st + dur + buf;
        return st;
      }
    }
    return null;
  };

  for (const c of candidates) {
    const b = c.block;
    if (runway.theoryBehindPace && b.cat === 'hobby' && !b.pin) {
      b.status = 'unscheduled';
      b.reason = 'theory_runway';
      droppedCount++;
      continue;
    }
    if (intensity === 'light' && c.prio < 10) {
      b.status = 'unscheduled';
      b.reason = 'light_mode';
      droppedCount++;
      continue;
    }

    if (usedFlexMin + c.minDur > maxFlexMinBudget && b.cat !== 'vtaper') {
      b.status = 'unscheduled';
      b.reason = isRecoveryCutActive && recoveryBudgetMin <= baseHardCap ? 'sleep_guard' : 'hour_cap';
      droppedCount++;
      continue;
    }

    const desiredDur =
      usedFlexMin + c.ideal <= maxFlexMinBudget
        ? c.ideal
        : Math.max(c.minDur, Math.floor((maxFlexMinBudget - usedFlexMin) / 5) * 5);

    const earliest = Math.max(
      pullNow || b.order !== undefined ? nowMin : Math.max(nowMin, c.origStart),
      b.floorMin ?? 0
    );
    let fittedStart = tryFit(earliest, desiredDur);
    let finalDur = desiredDur;

    if (fittedStart === null && c.minDur < desiredDur) {
      fittedStart = tryFit(earliest, c.minDur);
      finalDur = c.minDur;
    }
    // Second try from nowMin if original start was later and no explicit anchor floor was set
    if (fittedStart === null && earliest > nowMin && !b.floorMin) {
      fittedStart = tryFit(nowMin, desiredDur);
      finalDur = desiredDur;
      if (fittedStart === null && c.minDur < desiredDur) {
        fittedStart = tryFit(nowMin, c.minDur);
        finalDur = c.minDur;
      }
    }

    if (fittedStart !== null) {
      if (fittedStart !== b.start || fittedStart + finalDur !== b.end) {
        b.was = b.was || [b.start, b.end];
      }
      b.start = fittedStart;
      b.end = fittedStart + finalDur;
      if (b.status === 'unscheduled') b.status = 'pending';
      delete b.reason;
      usedFlexMin += finalDur;
      placedCount++;
    } else {
      b.status = 'unscheduled';
      b.reason =
        capInfo.sleepFloorCutoff !== undefined && capInfo.effectiveCutoff <= capInfo.sleepFloorCutoff && isNextDayAfterBadNight
          ? 'sleep_guard'
          : 'no_room';
      droppedCount++;
    }
  }

  list.sort((a, b) => a.start - b.start || a.end - b.end);
  return { placed: placedCount, dropped: droppedCount };
}

export function adjustScheduleForHardcoreHours(
  dayKey: string,
  hours: number,
  db: WorklogDB,
  plan: PlanConfig
): { addedUnits: number; warnings: ScheduleWarning[] } {
  const day = ensureDayRecord(db, dayKey, plan);
  day.intensity = 'hard';
  if (dayKey === getTodayKey()) {
    db.intensity = 'hard';
  }
  const cap = getDayCapacityInfo(dayKey, day, db, plan);
  const clampedHours = clamp(Math.round(hours), 1, cap.maxFreeHours);
  day.hardcoreHours = clampedHours;
  if (dayKey === getTodayKey()) {
    db.hardcoreHours = clampedHours;
  }

  const rawList = day[day.track] || [];
  // Prune previously auto-injected untouched hc_ filler blocks so repeated slider drags never pile up duplicates
  const list = rawList.filter((b) => {
    const isUntouchedHc =
      /hc_/.test(b.id) &&
      (b.status === 'pending' || b.status === 'unscheduled') &&
      (b.elapsedSec || 0) === 0;
    return !isUntouchedHc;
  });
  day[day.track] = list;

  // Capture stable baseline duration on every flexible block before scaling up or down
  for (const b of list) {
    if (!isImmutableClass(b) && b.status !== 'missed') {
      if (!b.baseIdeal) {
        b.baseIdeal =
          b.ideal ||
          (b.orig ? Math.max(15, b.orig[1] - b.orig[0]) : Math.max(15, b.end - b.start));
      }
      if (b.status === 'unscheduled' && (b.reason === 'hour_cap' || b.reason === 'no_room' || b.reason === 'sleep_guard')) {
        b.status = b.elapsedSec > 0 ? 'paused' : 'pending';
        delete b.reason;
      }
    }
  }

  const targetFlexMin = clampedHours * 60;
  const lockedFlexMin = list
    .filter(
      (b) =>
        !isImmutableClass(b) &&
        b.status !== 'missed' &&
        (b.status === 'completed' || b.status === 'running' || Boolean(b.pin))
    )
    .reduce((acc, b) => acc + Math.max(0, b.end - b.start), 0);

  const movable = list.filter(
    (b) =>
      !isImmutableClass(b) &&
      !b.pin &&
      (b.status === 'pending' || b.status === 'paused')
  );

  // Restore baseline durations first
  for (const b of movable) {
    b.ideal = b.baseIdeal || b.ideal || Math.max(15, b.end - b.start);
  }

  const baseMovableMin = movable.reduce((acc, b) => acc + b.ideal, 0);
  const availableMovableMin = Math.max(0, targetFlexMin - lockedFlexMin);

  if (baseMovableMin > availableMovableMin && movable.length > 0) {
    // Scale down resizable study blocks toward minFrac so as many blocks stay scheduled as possible
    const resizable = movable.filter((b) => {
      const cf = plan.scheduler.cats[b.cat] || { rigid: true };
      const isRigid = b.fixed ?? cf.rigid ?? (cf.minFrac === undefined);
      return !isRigid && b.status === 'pending' && (b.elapsedSec || 0) === 0;
    });
    const fixedMovableMin = movable
      .filter((b) => !resizable.includes(b))
      .reduce((acc, b) => acc + b.ideal, 0);
    const resizableBaseMin = resizable.reduce((acc, b) => acc + b.ideal, 0);
    const targetResizableMin = Math.max(0, availableMovableMin - fixedMovableMin);

    if (resizableBaseMin > 0 && targetResizableMin < resizableBaseMin) {
      const ratio = targetResizableMin / resizableBaseMin;
      for (const b of resizable) {
        const cf = plan.scheduler.cats[b.cat] || {};
        const minDur = Math.max(25, Math.round((b.ideal * (cf.minFrac ?? 0.55)) / 5) * 5);
        const scaled = Math.max(minDur, Math.min(b.ideal, Math.round((b.ideal * ratio) / 5) * 5));
        b.ideal = scaled;
        b.end = b.start + scaled;
      }
    }
  } else if (availableMovableMin > baseMovableMin + 15) {
    // Expand existing resizable study blocks first (normal + exam-prep) to deepen coverage
    let surplus = availableMovableMin - baseMovableMin;
    const expandable = movable.filter(
      (b) =>
        b.status === 'pending' &&
        (b.elapsedSec || 0) === 0 &&
        /_theory$|_practice$|recall|special_study|english/.test(b.cat)
    );
    if (expandable.length > 0 && surplus >= 15) {
      const perBlockBoost = Math.floor(surplus / expandable.length / 5) * 5;
      if (perBlockBoost >= 5) {
        for (const b of expandable) {
          const maxCap = /_practice$/.test(b.cat) ? 180 : 120;
          const nextDur = Math.min(maxCap, b.ideal + Math.min(45, perBlockBoost));
          const delta = nextDur - b.ideal;
          if (delta > 0) {
            b.ideal = nextDur;
            b.end = b.start + nextDur;
            surplus -= delta;
          }
        }
      }
    }
  }

  const afterResizeFlexMin =
    lockedFlexMin + movable.reduce((acc, b) => acc + b.ideal, 0);
  let addedUnits = 0;

  if (afterResizeFlexMin < targetFlexMin - 25) {
    let remainingNeed = targetFlexMin - afterResizeFlexMin;
    const alreadyOnDay = new Set(list.map((b) => b.unit).filter(Boolean));
    const activeCampaign = (db.examCampaigns || []).find(
      (c) => dayKey >= c.startDate && dayKey <= c.targetDate
    );

    const candidateUnits = plan.units.filter((u) => {
      if (alreadyOnDay.has(u.id)) return false;
      if (activeCampaign && activeCampaign.subject !== 'all') {
        if (u.subject !== activeCampaign.subject) return false;
        if (
          u.subject === 'maths' &&
          activeCampaign.part &&
          activeCampaign.part !== 'all' &&
          u.part !== activeCampaign.part
        ) {
          return false;
        }
      }
      return !db.theoryUnits?.[u.id];
    });

    const fallbackUnits = candidateUnits.length
      ? candidateUnits
      : plan.units.filter((u) => {
          if (alreadyOnDay.has(u.id)) return false;
          if (
            activeCampaign &&
            activeCampaign.subject !== 'all' &&
            u.subject !== activeCampaign.subject
          ) {
            return false;
          }
          if (
            activeCampaign?.subject === 'maths' &&
            activeCampaign.part &&
            activeCampaign.part !== 'all' &&
            u.part !== activeCampaign.part
          ) {
            return false;
          }
          return true;
        });

    const usedIds = new Set(list.map((b) => b.id));
    let seq = 0;
    const mathsPaperLabel =
      activeCampaign?.part === 'applied'
        ? 'Applied Maths'
        : activeCampaign?.part === 'pure'
          ? 'Pure Maths'
          : 'Combined Maths';

    const rankedFallback = rankTopicsByMarksPerHour(db, plan, { todayKey: dayKey });
    const rankScoreMap = new Map(rankedFallback.map((r) => [r.unitId, r]));
    fallbackUnits.sort((a, b) => (rankScoreMap.get(b.id)?.score ?? 0) - (rankScoreMap.get(a.id)?.score ?? 0));

    while (remainingNeed >= 40 && seq < 12) {
      const u =
        fallbackUnits.length > 0
          ? fallbackUnits[seq % fallbackUnits.length]
          : undefined;
      const uRank = u ? rankScoreMap.get(u.id) : undefined;
      const isPaperCycle = !u || seq % 3 === 2;
      const dur = isPaperCycle
        ? clamp(remainingNeed, 45, 120)
        : clamp(remainingNeed, 40, 90);
      const cat: CategoryId = isPaperCycle
        ? activeCampaign?.subject === 'physics'
          ? 'physics_practice'
          : activeCampaign?.subject === 'chemistry'
            ? 'chem_practice'
            : 'maths_practice'
        : u.subject === 'maths'
          ? 'maths_theory'
          : u.subject === 'physics'
            ? 'physics_theory'
            : 'chem_theory';

      const id = `${dayKey}${day.track[0]}hc_${nowMs().toString(36)}_${++seq}`;
      if (!usedIds.has(id)) {
        usedIds.add(id);
        list.push({
          id,
          start: 360,
          end: 360 + dur,
          orig: [360, 360 + dur],
          ideal: dur,
          baseIdeal: dur,
          cat,
          unit: isPaperCycle ? null : u.id,
          stage: null,
          status: 'pending',
          elapsedSec: 0,
          custom: true,
          campaignId: activeCampaign?.id,
          isPaper: isPaperCycle,
          title: isPaperCycle
            ? `Hardcore Drill: ${cat.startsWith('physics') ? 'Physics' : cat.startsWith('chem') ? 'Chemistry' : mathsPaperLabel} Past Paper`
            : `Rapid Theory Sweep: ${u.title}`,
          whyThisTopic: uRank
            ? `High-priority boost: ${uRank.whyEn}`
            : 'Added within sleep cap to meet daily hour target',
          whyThisTopicSi: uRank
            ? `ඉහළ ප්‍රමුඛතාව: ${uRank.whySi}`
            : 'නින්ද සීමාව තුළ දෛනික ඉලක්කය සපුරාලීමට එක් කරන ලදී',
        });
        addedUnits++;
      }
      remainingNeed -= dur;
    }
  }

  packDaySchedule(dayKey, db, plan, { pullFromNow: dayKey === getTodayKey() });
  return {
    addedUnits,
    warnings: computeDayWarnings(dayKey, db, plan),
  };
}

export function computeDayWarnings(
  dayKey: string,
  db: WorklogDB,
  plan: PlanConfig,
  lang: 'en' | 'si' = 'en'
): ScheduleWarning[] {
  const day = db.days[dayKey];
  if (!day) return [];
  const blocks = day[day.track] || [];
  const warnings: ScheduleWarning[] = [];

  const prefSleep = getPreferredSleepCutoff(day, db);
  const capInfo = getDayCapacityInfo(dayKey, day, db, plan);
  const active = blocks.filter(
    (b) => b.status !== 'missed' && b.status !== 'unscheduled'
  );

  const latestEnd = active.reduce((mx, b) => Math.max(mx, b.end), 0);
  if (latestEnd > prefSleep) {
    warnings.push({
      code: 'late_night',
      severity: latestEnd > Math.max(1560, prefSleep + 30) ? 'danger' : 'warn',
      message:
        lang === 'si'
          ? `කාල සටහන ${formatMin12(latestEnd, 'si')} දක්වා දිවෙයි (ඔබේ ${formatMin12(prefSleep, 'si')} නින්ද සීමාව ඉක්මවයි).`
          : `Schedule runs until ${formatMin12(latestEnd)} (past your ${formatMin12(prefSleep)} sleep target).`,
    });
  }

  const flexStudyMin = active
    .filter((b) => !isImmutableClass(b) && b.cat !== 'walk' && b.cat !== 'vtaper' && b.cat !== 'hobby' && b.cat !== 'free_time')
    .reduce((acc, b) => acc + Math.max(0, b.end - b.start), 0);

  if (flexStudyMin > capInfo.recommendedCapMin + 60) {
    const hrs = (flexStudyMin / 60).toFixed(1);
    const dayTypeLabel =
      day.track === 'class'
        ? db.routineBlueprint?.hasSchool === false
          ? lang === 'si'
            ? 'පන්ති දිනයක්'
            : 'Class Day'
          : lang === 'si'
            ? 'පාසල් දිනයක්'
            : 'School Day'
        : lang === 'si'
          ? 'නිවසේ දිනයක්'
          : 'Home Day';
    warnings.push({
      code: 'overload',
      severity: flexStudyMin > capInfo.recommendedCapMin + 180 ? 'danger' : 'warn',
      message:
        lang === 'si'
          ? `ඉහළ දෛනික අධ්‍යයන ප්‍රමාණයකි (${dayTypeLabel} තුළ පැය ${hrs}ක නම්‍යශීලී අධ්‍යයනය).`
          : `High daily study volume (${hrs}h flexible study on a ${dayTypeLabel}).`,
    });
  }

  const minSleepHrs = Number((getMinSleepMinutes(db) / 60).toFixed(1));
  const tomorrowTrack = inferTrackForDate(addDays(dayKey, 1), db);
  const tomorrowWake = getWakeMinForTrack(tomorrowTrack, db);
  const sleepHrs = (tomorrowWake + 1440 - latestEnd) / 60;
  const dow = parseDateKey(dayKey).getDay();
  const isWeekday = dow >= 1 && dow <= 5;
  const loggedWeekdaySleep = db.sleepLogs?.[dayKey]?.sleepHours;
  if (isWeekday && typeof loggedWeekdaySleep === 'number' && loggedWeekdaySleep < 7) {
    warnings.push({
      code: 'short_sleep',
      severity: 'danger',
      message:
        lang === 'si'
          ? `සතියේ දිනයක නින්ද පැය ${loggedWeekdaySleep.toFixed(1)}ක් පමණි (අවම පැය 7.0 අවශ්‍යයි).`
          : `Weekday sleep logged at ${loggedWeekdaySleep.toFixed(1)}h (< 7.0h weekday minimum).`,
    });
  } else if (
    (latestEnd > 1200 && sleepHrs < minSleepHrs) ||
    (isWeekday && latestEnd > 1140 && sleepHrs < 7)
  ) {
    const reqHrs = isWeekday ? Math.max(7, minSleepHrs) : minSleepHrs;
    warnings.push({
      code: 'short_sleep',
      severity: 'danger',
      message:
        lang === 'si'
          ? `හෙට ${formatMin12(tomorrowWake, 'si')} අවදි වීමට පෙර පැය ${sleepHrs.toFixed(1)}ක නින්දක් පමණි (අවම පැය ${reqHrs} අවශ්‍යයි).`
          : `Only ${sleepHrs.toFixed(1)}h sleep window before tomorrow's ${formatMin12(tomorrowWake)} wake-up (${reqHrs}h minimum required).`,
    });
  }

  const sleepStats = computeSleepConsistency(db, dayKey);
  if (sleepStats.weekdaySleepGuardActive) {
    warnings.push({
      code: 'sleep_recovery',
      severity: 'danger',
      message:
        lang === 'si'
          ? `සතියේ දින ${sleepStats.consecutiveShortWeekdays} ක් අඛණ්ඩව පැය 7ට අඩු නින්දක්: 7h+ රාත්‍රියක් සටහන් කරන තෙක් අධ්‍යයන බර ${sleepStats.recoveryCutPct}% කින් අඩු කර ඇත.`
          : `Weekday sleep-restriction guard (${sleepStats.consecutiveShortWeekdays} consecutive weekdays <7h): non-essential load cut by ${sleepStats.recoveryCutPct}% until a 7h+ night is logged.`,
    });
  } else if (
    sleepStats.needsRecoveryLoadCut &&
    sleepStats.latestNight &&
    sleepStats.latestNight.date < dayKey &&
    diffDays(sleepStats.latestNight.date, dayKey) === 1
  ) {
    warnings.push({
      code: 'sleep_recovery',
      severity: 'warn',
      message:
        lang === 'si'
          ? `ඊයේ නින්ද අඩුවීම/ප්‍රමාදය නිසා අද අධ්‍යයන බර ${sleepStats.recoveryCutPct}% කින් අඩු කරන ලදී.`
          : `Recovery guard active: lowered today's load by ${sleepStats.recoveryCutPct}% after last night's sleep overrun/short night.`,
    });
  }

  const unschedList = blocks.filter((b) => b.status === 'unscheduled');
  const unschedCount = unschedList.length;
  if (unschedCount > 0) {
    const sleepDropped = unschedList.filter((b) => b.reason === 'sleep_guard').length;
    warnings.push({
      code: 'unscheduled_items',
      severity: 'warn',
      message:
        lang === 'si'
          ? sleepDropped > 0
            ? `නින්ද සීමාව ආරක්ෂා කිරීමට සැසි ${unschedCount} ක් අද ඉවත් කරන ලදී — ඉඩ ඇති පමණක් හෙටට ගෙන යන්න.`
            : `සැසි ${unschedCount} ක් අද කාල සීමාවට ඇතුළත් කළ නොහැකි විය.`
          : sleepDropped > 0
            ? `${unschedCount} lower-priority block${unschedCount === 1 ? '' : 's'} dropped to protect your sleep floor.`
            : `${unschedCount} block${unschedCount === 1 ? '' : 's'} couldn't fit today's budget before sleep limits.`,
    });
  }

  return warnings;
}

export function rolloverBlocksToTomorrow(
  db: WorklogDB,
  fromDayKey: string,
  plan: PlanConfig,
  blockIds?: string[]
): number {
  const day = ensureDayRecord(db, fromDayKey, plan);
  const list = day[day.track] || [];
  const nextKey = addDays(fromDayKey, 1);
  const nextDay = ensureDayRecord(db, nextKey, plan);
  const nextList = nextDay[nextDay.track] || [];
  const nextCap = getDayCapacityInfo(nextKey, nextDay, db, plan);
  const nextBuf = getEffectiveBreakMin(nextDay, db, plan);
  const nextIntensity = getEffectiveIntensity(nextDay, db);
  const nextFocus = getEffectiveFocus(nextDay, db);

  // Never silently pile missed/overflow work onto tomorrow past tomorrow's sleep limit!
  const nextRemainingRoomMin = Math.max(
    0,
    nextCap.remainingWallMin - nextCap.scheduledFlexMin
  );

  const targetSet = blockIds ? new Set(blockIds) : null;
  const candidates = list.filter((b) => {
    if (isFixedAnchor(b) || b.status === 'completed' || b.status === 'missed') return false;
    if (targetSet) return targetSet.has(b.id);
    if (b.status === 'unscheduled') return true;
    return b.end > nextCap.effectiveCutoff;
  });

  if (candidates.length === 0 || nextRemainingRoomMin < 20) return 0;

  // Sort candidates by priority so only the highest-value blocks that genuinely fit are moved
  const rankedCandidates = [...candidates].sort(
    (a, b) =>
      scoreBlockPriority(b, nextIntensity, nextFocus, nextKey, nextCap.wakeMin, plan, null, false, db) -
      scoreBlockPriority(a, nextIntensity, nextFocus, nextKey, nextCap.wakeMin, plan, null, false, db)
  );

  let budgetLeftMin = nextRemainingRoomMin;
  const toMove: ScheduleBlock[] = [];
  for (const b of rankedCandidates) {
    const dur = Math.max(15, b.ideal || b.end - b.start);
    const cf = plan.scheduler.cats[b.cat] || { rigid: true };
    const minDur = b.fixed ?? cf.rigid ?? (cf.minFrac === undefined)
      ? dur
      : clamp(Math.round((dur * (cf.minFrac ?? 0.6)) / 5) * 5, 15, dur);
    if (minDur + nextBuf <= budgetLeftMin) {
      toMove.push(b);
      budgetLeftMin -= Math.min(dur, budgetLeftMin) + nextBuf;
    }
  }

  if (toMove.length === 0) return 0;

  const moveIds = new Set(toMove.map((b) => b.id));
  day[day.track] = list.filter((b) => !moveIds.has(b.id));

  for (const b of toMove) {
    const movedBlock: ScheduleBlock = {
      ...b,
      id: `${nextKey}${nextDay.track[0]}r_${nowMs().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      status: b.elapsedSec > 0 ? 'paused' : 'pending',
      custom: true,
    };
    delete movedBlock.reason;
    nextList.push(movedBlock);
  }

  packDaySchedule(nextKey, db, plan, { pullFromNow: false });
  return toMove.length;
}

/**
 * Schedules a distraction/errand item strictly inside a free-time or gap/break slot
 * without displacing or interrupting scheduled study blocks.
 */
export function scheduleBreakOrFreeTimeActivity(
  dayKey: string,
  db: WorklogDB,
  plan: PlanConfig,
  rawTitle: string,
  rawDurMin = 15
): { start: number; end: number; slotKind: 'existing_free' | 'gap_break' } {
  const durMin = clamp(Math.round(rawDurMin || 15), 5, 60);
  const day = ensureDayRecord(db, dayKey, plan);
  const track = day.track || inferTrackForDate(dayKey, db);
  day[track] ||= [];
  const list = day[track]!;
  const isToday = dayKey === getTodayKey();
  const minStart = isToday ? getNowMinutes(dayKey) : getWakeMinForTrack(track, db);
  const cleanTitle = `Break Errand: ${rawTitle.trim().slice(0, 96)}`;

  // 1. Check for an upcoming pending free_time block that has enough time
  const freeCandidates = list
    .filter((b) => b.cat === 'free_time' && b.status === 'pending' && b.end >= minStart + 5)
    .sort((a, b) => a.start - b.start);

  for (const freeBlk of freeCandidates) {
    const availStart = Math.max(minStart, freeBlk.start);
    const availSpan = freeBlk.end - availStart;
    if (availSpan >= durMin) {
      const assignedStart = availStart;
      const assignedEnd = assignedStart + durMin;
      if (availSpan >= durMin + 10) {
        // Split cleanly: keep remaining free_time window untouched
        freeBlk.start = assignedEnd;
        freeBlk.ideal = Math.max(5, freeBlk.end - freeBlk.start);
        list.push({
          id: `${dayKey}${track[0]}dj_${nowMs().toString(36)}`,
          start: assignedStart,
          end: assignedEnd,
          orig: [assignedStart, assignedEnd],
          ideal: durMin,
          cat: 'free_time',
          unit: null,
          stage: null,
          pin: true,
          fixed: false,
          status: 'pending',
          elapsedSec: 0,
          custom: true,
          title: cleanTitle,
        });
      } else {
        freeBlk.title = `${cleanTitle} (${freeBlk.title})`;
      }
      list.sort((a, b) => a.start - b.start);
      return { start: assignedStart, end: assignedEnd, slotKind: 'existing_free' };
    }
  }

  // 2. Otherwise find the earliest free gap between active scheduled blocks (without moving study blocks!)
  const active = list
    .filter((b) => b.status !== 'missed' && b.status !== 'unscheduled')
    .sort((a, b) => a.start - b.start);

  let cursor = minStart;
  for (const blk of active) {
    if (blk.start - cursor >= durMin) {
      const s = cursor;
      const e = s + durMin;
      list.push({
        id: `${dayKey}${track[0]}dj_${nowMs().toString(36)}`,
        start: s,
        end: e,
        orig: [s, e],
        ideal: durMin,
        cat: 'free_time',
        unit: null,
        stage: null,
        pin: true,
        status: 'pending',
        elapsedSec: 0,
        custom: true,
        title: cleanTitle,
      });
      list.sort((a, b) => a.start - b.start);
      return { start: s, end: e, slotKind: 'gap_break' };
    }
    cursor = Math.max(cursor, blk.end);
  }

  // 3. Fallback: place right after the last scheduled block as a wind-down free-time activity
  const start = cursor;
  const end = start + durMin;
  list.push({
    id: `${dayKey}${track[0]}dj_${nowMs().toString(36)}`,
    start,
    end,
    orig: [start, end],
    ideal: durMin,
    cat: 'free_time',
    unit: null,
    stage: null,
    pin: true,
    status: 'pending',
    elapsedSec: 0,
    custom: true,
    title: cleanTitle,
  });
  list.sort((a, b) => a.start - b.start);
  return { start, end, slotKind: 'gap_break' };
}

export function closePastDays(db: WorklogDB, plan: PlanConfig): boolean {
  const todayStr = getTodayKey();
  let changed = false;

  for (const d of Object.keys(db.days || {})) {
    if (d >= todayStr) continue;
    const day = db.days[d];
    if (!day.intensity) {
      day.intensity = db.intensity || 'normal';
      changed = true;
    }

    for (const b of [...(day.class || []), ...(day.home || [])]) {
      if (b.status === 'running') {
        b.elapsedSec = getBlockLiveSec(b);
        delete b.lastStartedAt;
        b.status = 'paused';
        changed = true;
      }
      if (['pending', 'paused', 'unscheduled'].includes(b.status) && !b.traded) {
        changed = true;
        const liveSec = getBlockLiveSec(b);
        if (b.cat === 'adaptive_buffer' || b.cat === 'free_time') {
          b.status = 'completed';
          b.loggedMin = Math.round(liveSec / 60);
          b.completedAt = b.completedAt || nowDate().toISOString();
          delete b.needsTrade;
          delete b.brk;
          delete b.brkStartAt;
          delete b.brkEndAt;
        } else if (liveSec >= clamp(getMinCompleteSec(b), 180, 900)) {
          b.status = 'completed';
          b.loggedMin = b.loggedMin ?? Math.max(1, Math.round(liveSec / 60));
          b.completedAt = b.completedAt || nowDate().toISOString();
          if (b.unit && /_theory$/.test(b.cat)) {
            db.theoryUnits[b.unit] = true;
          }
        } else {
          // Enforce high penalty + 1,500 XP paywall on unfinished past study blocks (not hobbies)
          b.status = 'missed';
          b.expired = true;
          if (b.cat !== 'hobby') b.needsTrade = true;
          delete b.reason;
        }
      }
    }
  }
  return changed;
}

export function getFreeMinutesLeftToday(
  dayKey: string,
  db: WorklogDB,
  plan: PlanConfig
): number {
  const day = ensureDayRecord(db, dayKey, plan);
  const blocks = day[day.track] || [];
  const isToday = dayKey === getTodayKey();
  const nowMin = isToday ? getNowMinutes(dayKey) : getWakeMinForTrack(day.track, db);
  const cut = getDayCapacityInfo(dayKey, day, db, plan).effectiveCutoff;
  const buf = getEffectiveBreakMin(day, db, plan);
  let booked = 0;
  let count = 0;
  for (const b of blocks) {
    if (b.status === 'completed' || b.status === 'missed') continue;
    booked +=
      b.status === 'unscheduled'
        ? b.ideal || Math.max(15, b.end - b.start)
        : Math.max(0, b.end - Math.max(b.start, nowMin));
    count++;
  }
  return Math.max(0, cut - nowMin - booked - count * buf);
}

export function endDayNow(
  dayKey: string,
  db: WorklogDB,
  plan: PlanConfig
): { endMin: number; missedCount: number; completedCount: number } {
  const day = ensureDayRecord(db, dayKey, plan);
  const endMin = getNowMinutes(dayKey);
  day.cutoff = endMin;
  let missedCount = 0;
  let completedCount = 0;

  for (const b of day[day.track] || []) {
    if (b.status === 'running') {
      b.elapsedSec = getBlockLiveSec(b);
      delete b.lastStartedAt;
      b.status = 'paused';
    }
    if (['pending', 'paused', 'unscheduled'].includes(b.status)) {
      const liveSec = getBlockLiveSec(b);
      if (b.cat === 'adaptive_buffer' || b.cat === 'free_time') {
        b.status = 'completed';
        b.loggedMin = Math.round(liveSec / 60);
        b.completedAt = b.completedAt || nowDate().toISOString();
        delete b.needsTrade;
        delete b.brk;
        delete b.brkStartAt;
        delete b.brkEndAt;
      } else if (liveSec >= clamp(getMinCompleteSec(b), 180, 900)) {
        b.status = 'completed';
        b.loggedMin = b.loggedMin ?? Math.max(1, Math.round(liveSec / 60));
        b.completedAt = b.completedAt || nowDate().toISOString();
        if (b.unit && /_theory$/.test(b.cat)) {
          db.theoryUnits[b.unit] = true;
        }
        completedCount++;
      } else {
        b.status = 'missed';
        b.expired = true;
        if (b.cat !== 'hobby') b.needsTrade = true;
        b.skippedAt = b.skippedAt || nowMs();
        delete b.reason;
        if (b.cat !== 'hobby') missedCount++;
      }
    }
  }

  if (endMin >= 1140) {
    recordSleepNightEntry(db, {
      dayKey,
      bedtimeMin: endMin,
      plannedCutoffMin: db.sleepCutoffMin ?? 1380,
    });
  }

  return { endMin, missedCount, completedCount };
}

export function daysUntil(fromDay: string, toDay: string): number {
  return diffDays(fromDay, toDay);
}

const REPLAN_TRIGGER_EN: Record<CoachReplanTrigger, string> = {
  new_day: 'New day opened',
  day_end: 'Day ended',
  block_missed: 'Block missed',
  deadline_changed: 'Deadline updated',
  mark_logged: 'New marks logged',
  sleep_overrun: 'Sleep guard triggered',
  weekly_review: 'Weekly review ran',
  goal_updated: 'Targets updated',
  manual: 'Plan refreshed',
};

const REPLAN_TRIGGER_SI: Record<CoachReplanTrigger, string> = {
  new_day: 'නව දිනය ඇරඹුණි',
  day_end: 'දිනය අවසන් විය',
  block_missed: 'සැසියක් මඟහැරුණි',
  deadline_changed: 'විභාග දිනය වෙනස් විය',
  mark_logged: 'නව ලකුණු සටහන් විය',
  sleep_overrun: 'නින්ද ආරක්ෂකය ක්‍රියාත්මක විය',
  weekly_review: 'සතිපතා සමාලෝචනය ක්‍රියාත්මක විය',
  goal_updated: 'ඉලක්ක යාවත්කාලීන විය',
  manual: 'සැලසුම යාවත්කාලීන විය',
};

export function captureCoachReplanSnapshot(
  db: WorklogDB,
  todayKey = getTodayKey()
): CoachReplanSnapshot {
  const prevDays: Record<string, DayRecord> = {};
  for (const [dk, val] of Object.entries(db.days || {})) {
    if (dk >= todayKey) {
      prevDays[dk] = JSON.parse(JSON.stringify(val)) as DayRecord;
    }
  }
  return {
    days: prevDays,
    routineBlueprint: db.routineBlueprint
      ? (JSON.parse(JSON.stringify(db.routineBlueprint)) as WorklogDB['routineBlueprint'])
      : undefined,
    sleepCutoffMin: db.sleepCutoffMin,
    hardcoreHours: db.hardcoreHours,
    minSleepHours: db.minSleepHours,
  };
}

export function replanFromToday(
  db: WorklogDB,
  plan: PlanConfig,
  trigger: CoachReplanTrigger,
  opts: {
    blockTitle?: string;
    todayKey?: string;
    recordHistory?: boolean;
    prevSnapshot?: CoachReplanSnapshot;
  } = {}
): CoachReplanRecord | null {
  const todayKey = opts.todayKey || getTodayKey();
  if (!hasAnyScheduleSource(db, plan)) {
    return null;
  }

  const prevSnapshot = opts.prevSnapshot || captureCoachReplanSnapshot(db, todayKey);

  // Rebuild today & future unstarted blueprint slots with latest marks/hr ranking + runway phase + sleep guard
  const tomorrowKey = addDays(todayKey, 1);
  const candidateKeys = new Set<string>([todayKey, tomorrowKey]);
  for (const dk of Object.keys(db.days || {})) {
    if (dk >= todayKey) candidateKeys.add(dk);
  }

  for (const dk of Array.from(candidateKeys).sort()) {
    const existing = db.days[dk];
    const track = existing?.track || inferTrackForDate(dk, db);
    const list = existing?.[track] || [];
    const lockedBlocks = list.filter(
      (b) =>
        b.status === 'completed' ||
        b.status === 'running' ||
        b.status === 'paused' ||
        b.status === 'missed' ||
        Boolean(b.custom) ||
        Boolean(b.campaignId) ||
        Boolean(b.pin) ||
        isImmutableClass(b)
    );

    if (lockedBlocks.length === 0) {
      const nextDay: DayRecord = existing
        ? { ...existing, track }
        : {
            track,
            intensity: db.intensity || 'normal',
            focus: db.focus || 'deep_focus',
          };
      nextDay[track] = buildDayTemplate(dk, track, plan, db);
      db.days[dk] = nextDay;
    } else if (dk === todayKey && db.routineBlueprint) {
      // Preserve active/done/missed/custom/fixed blocks on Today and refresh untouched blueprint study slots
      const freshTemplate = buildDayTemplate(dk, track, plan, db);
      const lockedUnits = new Set(
        lockedBlocks
          .filter((b) => b.unit && (b.status === 'completed' || b.status === 'running' || b.status === 'paused'))
          .map((b) => b.unit as string)
      );
      const lockedBlueprints = new Set(lockedBlocks.map((b) => b.blueprintId).filter(Boolean));
      const freshSlots = freshTemplate.filter(
        (b) =>
          !isImmutableClass(b) &&
          !b.pin &&
          (!b.blueprintId || !lockedBlueprints.has(b.blueprintId)) &&
          (!b.unit || !lockedUnits.has(b.unit))
      );
      const targetMaxFlexSlots = Math.max(0, 6 - lockedBlocks.filter((b) => !isImmutableClass(b) && b.cat !== 'free_time').length);
      db.days[dk] = {
        ...existing!,
        track,
        [track]: [...lockedBlocks, ...freshSlots.slice(0, Math.max(1, targetMaxFlexSlots))],
      };
    } else if (dk === todayKey && existing) {
      const freshById = new Map(buildDayTemplate(dk, track, plan, db).map((t) => [t.id, t]));
      db.days[dk] = {
        ...existing,
        track,
        [track]: list.map((b) => {
          if (
            b.status === 'pending' &&
            !b.custom &&
            !b.pin &&
            !isImmutableClass(b) &&
            (b.elapsedSec || 0) === 0
          ) {
            const fresh = freshById.get(b.id);
            if (fresh) {
              return {
                ...b,
                unit: fresh.unit,
                title: fresh.title,
                whyThisTopic: fresh.whyThisTopic,
                whyThisTopicSi: fresh.whyThisTopicSi,
                runwayPhase: fresh.runwayPhase,
              };
            }
          }
          return b;
        }),
      };
    }
  }

  const packToday = packDaySchedule(todayKey, db, plan, {
    pullFromNow: todayKey === getTodayKey(),
  });
  packDaySchedule(tomorrowKey, db, plan, { pullFromNow: false });

  const runway = computeRunwayPlanForDb(db, plan);
  const topTopic = rankTopicsByMarksPerHour(db, plan, { todayKey })[0];
  const feas = evaluateCoachFeasibility(db, plan);
  const sleepStats = computeSleepConsistency(db, todayKey);
  const isRecoveryCut =
    sleepStats.needsRecoveryLoadCut &&
    sleepStats.latestNight &&
    diffDays(sleepStats.latestNight.date, todayKey) <= 1;

  const phaseEn: Record<RunwayPhaseId, string> = {
    learn: 'Learn',
    practice: 'Practice',
    simulation: 'Exam Sim',
    taper: 'Taper',
  };
  const phaseSi: Record<RunwayPhaseId, string> = {
    learn: 'ඉගෙනුම',
    practice: 'පුහුණුව',
    simulation: 'අනුකරණ',
    taper: 'ලිහිල්',
  };
  const feasEn =
    feas.status === 'on_track' ? 'On track' : feas.status === 'at_risk' ? 'At risk' : 'Unrealistic';
  const feasSi =
    feas.status === 'on_track' ? 'නිවැරදි මඟේ' : feas.status === 'at_risk' ? 'අවදානම්' : 'නින්ද සීමාව ඉක්මවයි';

  const prefixEn = opts.blockTitle
    ? `${REPLAN_TRIGGER_EN[trigger]} ("${opts.blockTitle.slice(0, 28)}")`
    : REPLAN_TRIGGER_EN[trigger];
  const prefixSi = opts.blockTitle
    ? `${REPLAN_TRIGGER_SI[trigger]} ("${opts.blockTitle.slice(0, 24)}")`
    : REPLAN_TRIGGER_SI[trigger];

  const detailsEn: string[] = [
    `${phaseEn[runway.activePhase]} phase (${runway.daysLeft}d left)`,
  ];
  const detailsSi: string[] = [
    `${phaseSi[runway.activePhase]} (දින ${runway.daysLeft})`,
  ];
  if (topTopic) {
    detailsEn.push(`top focus: ${topTopic.code}`);
    detailsSi.push(`ප්‍රමුඛ ඒකකය: ${topTopic.code}`);
  }
  if (isRecoveryCut) {
    detailsEn.push(`-${sleepStats.recoveryCutPct}% sleep recovery load`);
    detailsSi.push(`නින්ද ආරක්ෂාවට බර -${sleepStats.recoveryCutPct}%`);
  } else if (packToday.dropped > 0) {
    detailsEn.push(`${packToday.dropped} deferred before sleep floor`);
    detailsSi.push(`නින්ද සීමාවට පෙර සැසි ${packToday.dropped} ක් ඉවත් කළා`);
  }
  detailsEn.push(feasEn);
  detailsSi.push(feasSi);

  const record: CoachReplanRecord = {
    id: `replan_${nowMs().toString(36)}`,
    trigger,
    at: nowMs(),
    dayKey: todayKey,
    reasonEn: `${prefixEn} -> ${detailsEn.join(' · ')}.`,
    reasonSi: `${prefixSi} -> ${detailsSi.join(' · ')}.`,
    undone: false,
    prevSnapshot,
  };

  if (opts.recordHistory !== false) {
    db.lastCoachReplan = record;
  }
  if (trigger === 'new_day') {
    db.lastCoachDayKey = todayKey;
  }
  if (trigger === 'weekly_review') {
    db.lastWeeklyReviewAt = nowMs();
  }
  return record;
}

export function undoLastCoachReplan(db: WorklogDB): { ok: boolean; record?: CoachReplanRecord } {
  const rec = db.lastCoachReplan;
  if (!rec || rec.undone || !rec.prevSnapshot) {
    return { ok: false };
  }
  const snap = rec.prevSnapshot;
  for (const dk of Object.keys(db.days || {})) {
    if (dk >= rec.dayKey && !(dk in snap.days)) {
      delete db.days[dk];
    }
  }
  for (const [dk, dayVal] of Object.entries(snap.days)) {
    db.days[dk] = JSON.parse(JSON.stringify(dayVal)) as DayRecord;
  }
  db.routineBlueprint = snap.routineBlueprint
    ? (JSON.parse(JSON.stringify(snap.routineBlueprint)) as WorklogDB['routineBlueprint'])
    : undefined;
  db.sleepCutoffMin = snap.sleepCutoffMin;
  db.hardcoreHours = snap.hardcoreHours;
  db.minSleepHours = snap.minSleepHours;
  rec.undone = true;
  return { ok: true, record: rec };
}

export function reorderBlockStep(
  dayKey: string,
  blockId: string,
  direction: 'up' | 'down',
  db: WorklogDB,
  plan: PlanConfig
): { moved: boolean; title?: string; newStart?: number; reason?: string } {
  const day = ensureDayRecord(db, dayKey, plan);
  const list = day[day.track] || [];
  const movable = list.filter(
    (b) => !isImmutableClass(b) && ['pending', 'paused', 'unscheduled'].includes(b.status)
  );
  const idx = movable.findIndex((b) => b.id === blockId);
  if (idx < 0) return { moved: false, reason: 'Block is not movable.' };

  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= movable.length) {
    return { moved: false, reason: direction === 'up' ? 'Already at top.' : 'Already at bottom.' };
  }

  const target = movable[idx];
  const neighbor = movable[swapIdx];

  // Clear pin on the swapped pair so they can cleanly exchange timeline slots
  delete target.pin;
  delete neighbor.pin;
  if (target.status === 'unscheduled') {
    target.status = target.elapsedSec > 0 ? 'paused' : 'pending';
    delete target.reason;
  }
  if (neighbor.status === 'unscheduled') {
    neighbor.status = neighbor.elapsedSec > 0 ? 'paused' : 'pending';
    delete neighbor.reason;
  }

  movable[idx] = neighbor;
  movable[swapIdx] = target;

  // Assign deterministic sequential order across all movable blocks on this track
  movable.forEach((b, i) => {
    b.order = i;
    delete b.was;
  });

  packDaySchedule(dayKey, db, plan, { pullFromNow: false });
  return {
    moved: true,
    title: target.title,
    newStart: target.start,
  };
}

export function reorderBlockToSlot(
  dayKey: string,
  blockId: string,
  targetFullIndex: number,
  db: WorklogDB,
  plan: PlanConfig
): { moved: boolean; title?: string; newStart?: number } {
  const day = ensureDayRecord(db, dayKey, plan);
  const list = day[day.track] || [];
  const fromIdx = list.findIndex((b) => b.id === blockId);
  if (fromIdx < 0) return { moved: false };
  const dragged = list[fromIdx];
  if (isImmutableClass(dragged) || !['pending', 'paused', 'unscheduled'].includes(dragged.status)) {
    return { moved: false };
  }

  // Reorder inside the full visual timeline list
  const visual = [...list];
  visual.splice(fromIdx, 1);
  const clampedTarget = clamp(targetFullIndex, 0, visual.length);
  visual.splice(clampedTarget, 0, dragged);

  // Unpin the dragged block and reactivate if it came out of overflow
  delete dragged.pin;
  if (dragged.status === 'unscheduled') {
    dragged.status = dragged.elapsedSec > 0 ? 'paused' : 'pending';
    delete dragged.reason;
  }

  const isToday = dayKey === getTodayKey();
  const nowMin = isToday ? getNowMinutes(dayKey) : getWakeMinForTrack(day.track, db);
  const buf = getEffectiveBreakMin(day, db, plan);
  let anchorFloor = nowMin;
  let seq = 0;

  for (const b of visual) {
    if (isImmutableClass(b) || b.status === 'completed' || b.status === 'running') {
      const postRecovery =
        isImmutableClass(b) && b.end - b.start >= 180
          ? 15
          : b.status === 'completed' && b.brk
            ? Math.max(buf, b.brk[1] - b.end)
            : buf;
      if (b.status !== 'missed') {
        anchorFloor = Math.max(anchorFloor, b.end + postRecovery);
      }
      continue;
    }
    if (['pending', 'paused', 'unscheduled'].includes(b.status)) {
      if (b.pin) {
        anchorFloor = Math.max(anchorFloor, b.end + buf);
        continue;
      }
      if (b.status === 'unscheduled') {
        b.status = b.elapsedSec > 0 ? 'paused' : 'pending';
        delete b.reason;
      }
      b.order = seq++;
      b.floorMin = anchorFloor > nowMin ? anchorFloor : undefined;
      if (!b.floorMin) delete b.floorMin;
      delete b.was;
    }
  }

  day[day.track] = visual;
  packDaySchedule(dayKey, db, plan, { pullFromNow: false });
  return {
    moved: true,
    title: dragged.title,
    newStart: dragged.start,
  };
}

type CoreSubjectKey = 'maths' | 'physics' | 'chemistry';
const MODEL_WEEK_CORE_SUBJECTS: CoreSubjectKey[] = ['maths', 'physics', 'chemistry'];

function resolveModelWeekSubject(
  b: Pick<ScheduleBlock, 'cat' | 'title' | 'customSubject' | 'unit'>,
  plan: PlanConfig
): CoreSubjectKey | 'general' {
  const unitSubj = b.unit ? plan.units.find((u) => u.id === b.unit)?.subject : undefined;
  if (unitSubj === 'maths' || unitSubj === 'physics' || unitSubj === 'chemistry') return unitSubj;
  const catSubj = plan.categories[b.cat]?.subj;
  if (catSubj === 'maths' || catSubj === 'physics' || catSubj === 'chemistry') return catSubj;
  const txt = `${b.customSubject || ''} ${b.title || ''}`.toLowerCase();
  if (/\b(math|maths|pure|applied|calculus|algebra|trig)\b/.test(txt)) return 'maths';
  if (/\b(phys|physics|mechanics|electro|waves|optics|field)\b/.test(txt)) return 'physics';
  if (/\b(chem|chemistry|organic|inorganic|stoich|equilibrium|kinetics)\b/.test(txt)) return 'chemistry';
  return 'general';
}

function detectClassStyleAndFollowUp(title: string): {
  classStyle: 'theory' | 'revision' | 'discussion';
  pairedFollowUpEn: string;
  pairedFollowUpSi: string;
} {
  if (/discussion|paper\s*class/i.test(title)) {
    return {
      classStyle: 'discussion',
      pairedFollowUpEn: 'Paper follow-up: analyze marking scheme & re-solve missed questions',
      pairedFollowUpSi: 'විවරණ පසු-වැඩ: ලකුණු පටිපාටිය පරීක්ෂා කර වැරදුණු ප්‍රශ්න නැවත විසඳන්න',
    };
  }
  if (/revision|rev\b/i.test(title)) {
    return {
      classStyle: 'revision',
      pairedFollowUpEn: 'Revision homework: rapid recall & weak-unit practice drills',
      pairedFollowUpSi: 'පුනරීක්ෂණ ගෙදර වැඩ: වේගවත් මතක පරීක්ෂාව සහ දුර්වල ඒකක පුහුණුව',
    };
  }
  return {
    classStyle: 'theory',
    pairedFollowUpEn: 'Theory homework: consolidate class notes & core worked examples',
    pairedFollowUpSi: 'සිද්ධාන්ත ගෙදර වැඩ: පන්ති සටහන් සහ මූලික ගැටලු සම්පූර්ණ කරන්න',
  };
}

function getMondayOfWeek(anchorKey: string): string {
  const dow = parseDateKey(anchorKey).getDay(); // 0=Sun..6=Sat
  const offsetFromMonday = (dow + 6) % 7;
  return addDays(anchorKey, -offsetFromMonday);
}

/**
 * Computes a Mon-Sun Model Week plan:
 * - Tallies weekly class_session hours per core subject (maths, physics, chemistry)
 * - Subtracts class hours from each subject's weekly target -> ownWorkNeededHours
 * - Ensures 1 full timed past paper per core subject on 3 separate days
 * - Pairs each class style (Theory / Revision / Discussion) with matching follow-up work
 * - Rotates evening study away from that day's class & paper subject(s)
 */
export function allocateModelWeek(
  db: WorklogDB,
  plan: PlanConfig,
  weekStartKey?: string
): ModelWeekPlan {
  const weekStart = getMondayOfWeek(weekStartKey || getTodayKey());
  const weekEnd = addDays(weekStart, 6);
  const dayKeys = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const fixedSlotsByDay = new Map<string, ModelWeekSlot[]>();
  const classBlocksMetaByDay = new Map<
    string,
    Array<{ subject: CoreSubjectKey; classStyle: 'theory' | 'revision' | 'discussion'; pairedFollowUpEn: string; pairedFollowUpSi: string }>
  >();
  const classHoursBySubj: Record<CoreSubjectKey, number> = { maths: 0, physics: 0, chemistry: 0 };
  const existingPaperDays = new Map<CoreSubjectKey, string>();

  for (const dk of dayKeys) {
    const existingDay = db.days?.[dk];
    const track: TrackType = existingDay?.track || inferTrackForDate(dk, db);
    const rawBlocks =
      existingDay?.[track] && existingDay[track]!.length > 0
        ? existingDay[track]!
        : buildDayTemplate(dk, track, plan, db);

    const slots: ModelWeekSlot[] = [];
    const clsMeta: Array<{
      subject: CoreSubjectKey;
      classStyle: 'theory' | 'revision' | 'discussion';
      pairedFollowUpEn: string;
      pairedFollowUpSi: string;
    }> = [];

    for (const b of rawBlocks) {
      if (b.status === 'missed' || b.status === 'unscheduled') continue;
      if (b.cat === 'adaptive_buffer') continue;
      const startMin = clamp(b.start, 360, 1320);
      const endMin = clamp(b.end, startMin + 15, 1380);
      const subj = resolveModelWeekSubject(b, plan);

      if (b.cat === 'class_session') {
        const pair = detectClassStyleAndFollowUp(b.title);
        if (subj !== 'general') {
          classHoursBySubj[subj] += (endMin - startMin) / 60;
          clsMeta.push({ subject: subj, ...pair });
        }
        slots.push({
          id: `mw_${dk}_${b.id}`,
          dayKey: dk,
          startMin,
          endMin,
          title: b.title,
          subject: subj,
          kind: 'class',
          cat: 'class_session',
          classStyle: pair.classStyle,
          pairedFollowUpEn: pair.pairedFollowUpEn,
          pairedFollowUpSi: pair.pairedFollowUpSi,
          blockId: b.id,
        });
      } else if (isImmutableClass(b) || b.pin || b.cat === 'vtaper' || b.status === 'completed' || b.custom) {
        const isTimedPap =
          isPaperBlock(b, plan) && endMin - startMin >= 90 && subj !== 'general';
        if (isTimedPap && !existingPaperDays.has(subj) && !Array.from(existingPaperDays.values()).includes(dk)) {
          existingPaperDays.set(subj, dk);
        }
        slots.push({
          id: `mw_${dk}_${b.id}`,
          dayKey: dk,
          startMin,
          endMin,
          title: b.title,
          subject: subj,
          kind: 'own_work',
          cat: b.cat,
          ...(isTimedPap ? { isTimedPaper: true } : {}),
          blockId: b.id,
        });
      }
    }

    fixedSlotsByDay.set(dk, slots);
    classBlocksMetaByDay.set(dk, clsMeta);
  }

  // Compute weekly targets and remaining own work needed per subject
  const weeklyTargetBySubj: Record<CoreSubjectKey, number> = {
    maths: clamp(Number(db.routineBlueprint?.weeklySubjectHours?.maths ?? 18), 4, 45),
    physics: clamp(Number(db.routineBlueprint?.weeklySubjectHours?.physics ?? 18), 4, 45),
    chemistry: clamp(Number(db.routineBlueprint?.weeklySubjectHours?.chemistry ?? 18), 4, 45),
  };
  const ownWorkNeededBySubj: Record<CoreSubjectKey, number> = {
    maths: Math.max(0, Number((weeklyTargetBySubj.maths - classHoursBySubj.maths).toFixed(1))),
    physics: Math.max(0, Number((weeklyTargetBySubj.physics - classHoursBySubj.physics).toFixed(1))),
    chemistry: Math.max(0, Number((weeklyTargetBySubj.chemistry - classHoursBySubj.chemistry).toFixed(1))),
  };
  const remainingOwnMin: Record<CoreSubjectKey, number> = {
    maths: Math.round(ownWorkNeededBySubj.maths * 60),
    physics: Math.round(ownWorkNeededBySubj.physics * 60),
    chemistry: Math.round(ownWorkNeededBySubj.chemistry * 60),
  };

  // Pick 3 separate days for the 3 full timed papers (one per core subject)
  const usedPaperDays = new Set<string>(existingPaperDays.values());
  const paperDayBySubj = new Map<CoreSubjectKey, string>(existingPaperDays);

  const dayFreeEstimate = (dk: string): number => {
    const busy = (fixedSlotsByDay.get(dk) || []).reduce((acc, s) => acc + (s.endMin - s.startMin), 0);
    return Math.max(0, 960 - busy);
  };

  for (const subj of MODEL_WEEK_CORE_SUBJECTS) {
    if (paperDayBySubj.has(subj)) continue;
    const candidates = dayKeys
      .filter((dk) => !usedPaperDays.has(dk))
      .sort((a, b) => {
        const aClassCnt = new Set((classBlocksMetaByDay.get(a) || []).map((m) => m.subject)).size;
        const bClassCnt = new Set((classBlocksMetaByDay.get(b) || []).map((m) => m.subject)).size;
        const aHeavy = aClassCnt >= 2 ? 1 : 0;
        const bHeavy = bClassCnt >= 2 ? 1 : 0;
        if (aHeavy !== bHeavy) return aHeavy - bHeavy;
        const aHasSameClass = (classBlocksMetaByDay.get(a) || []).some((m) => m.subject === subj) ? 1 : 0;
        const bHasSameClass = (classBlocksMetaByDay.get(b) || []).some((m) => m.subject === subj) ? 1 : 0;
        if (aHasSameClass !== bHasSameClass) return aHasSameClass - bHasSameClass;
        return dayFreeEstimate(b) - dayFreeEstimate(a);
      });
    const chosenDay = candidates[0] || dayKeys[MODEL_WEEK_CORE_SUBJECTS.indexOf(subj) * 2];
    paperDayBySubj.set(subj, chosenDay);
    usedPaperDays.add(chosenDay);
  }

  const placeSlotInGaps = (
    occupied: ModelWeekSlot[],
    minStart: number,
    maxEnd: number,
    desiredDur: number,
    minDur: number
  ): { startMin: number; endMin: number } | null => {
    const sorted = [...occupied].sort((a, b) => a.startMin - b.startMin);
    let cursor = minStart;
    for (const occ of sorted) {
      if (occ.endMin + 10 <= cursor) continue;
      if (occ.startMin > cursor) {
        const avail = Math.min(maxEnd, occ.startMin - 5) - cursor;
        if (avail >= minDur) {
          const dur = Math.min(desiredDur, Math.floor(avail / 15) * 15 || avail);
          return { startMin: cursor, endMin: cursor + Math.max(minDur, dur) };
        }
      }
      cursor = Math.max(cursor, occ.endMin + (occ.cat === 'class_session' && occ.endMin - occ.startMin >= 180 ? 15 : 10));
    }
    if (maxEnd - cursor >= minDur) {
      const avail = maxEnd - cursor;
      const dur = Math.min(desiredDur, Math.floor(avail / 15) * 15 || avail);
      return { startMin: cursor, endMin: cursor + Math.max(minDur, dur) };
    }
    return null;
  };

  const practiceCat = (s: CoreSubjectKey): CategoryId =>
    s === 'maths' ? 'maths_practice' : s === 'physics' ? 'physics_practice' : 'chem_practice';
  const theoryCat = (s: CoreSubjectKey): CategoryId =>
    s === 'maths' ? 'maths_theory' : s === 'physics' ? 'physics_theory' : 'chem_theory';

  const days: ModelWeekDay[] = [];
  const plannedOwnHoursBySubj: Record<CoreSubjectKey, number> = { maths: 0, physics: 0, chemistry: 0 };
  const fullPapersBySubj: Record<CoreSubjectKey, number> = { maths: 0, physics: 0, chemistry: 0 };

  dayKeys.forEach((dk, dayIdx) => {
    const dow = parseDateKey(dk).getDay();
    const dayTrack: TrackType = db.days?.[dk]?.track || inferTrackForDate(dk, db);
    const wakeMin = clamp(getWakeMinForTrack(dayTrack, db), 300, 540);
    const cutoffMin = clamp(getHardSleepCutoffMin(dk, db.sleepCutoffMin, db, plan.scheduler.cutoff), 1200, 1440);
    const slots: ModelWeekSlot[] = [...(fixedSlotsByDay.get(dk) || [])];
    const clsMeta = classBlocksMetaByDay.get(dk) || [];
    const classSubjects = Array.from(new Set(clsMeta.map((m) => m.subject)));
    const paperSubjects: CoreSubjectKey[] = [];

    // Check if an existing timed paper is already placed on dk
    for (const s of slots) {
      if (s.isTimedPaper && s.subject !== 'general') {
        paperSubjects.push(s.subject);
        fullPapersBySubj[s.subject] += 1;
        plannedOwnHoursBySubj[s.subject] += (s.endMin - s.startMin) / 60;
        remainingOwnMin[s.subject] = Math.max(0, remainingOwnMin[s.subject] - (s.endMin - s.startMin));
      }
    }

    // 1. Place the scheduled Full Timed Past Paper assigned to dk (if any and not already placed)
    for (const subj of MODEL_WEEK_CORE_SUBJECTS) {
      if (paperDayBySubj.get(subj) === dk && !paperSubjects.includes(subj)) {
        const span = placeSlotInGaps(slots, Math.max(wakeMin, 420), Math.min(cutoffMin, 1140), 180, 90)
          || placeSlotInGaps(slots, wakeMin, cutoffMin, 120, 60);
        if (span) {
          const dur = span.endMin - span.startMin;
          const subjLabel = getSubjectDisplayName(subj, db);
          slots.push({
            id: `mw_${dk}_paper_${subj}`,
            dayKey: dk,
            startMin: span.startMin,
            endMin: span.endMin,
            title: `${subjLabel} Full Timed Past Paper`,
            subject: subj,
            kind: 'own_work',
            cat: practiceCat(subj),
            isTimedPaper: true,
          });
          paperSubjects.push(subj);
          fullPapersBySubj[subj] += 1;
          plannedOwnHoursBySubj[subj] += dur / 60;
          remainingOwnMin[subj] = Math.max(0, remainingOwnMin[subj] - dur);
        }
      }
    }

    // 2. Pair each class type to its matching Own Work follow-up block
    for (const cls of clsMeta) {
      const followDur = remainingOwnMin[cls.subject] >= 90 ? 90 : 60;
      const span = placeSlotInGaps(slots, wakeMin, Math.min(cutoffMin, 1140), followDur, 45);
      if (span) {
        const dur = span.endMin - span.startMin;
        const subjLabel = getSubjectDisplayName(cls.subject, db);
        const followTitle =
          cls.classStyle === 'discussion'
            ? `${subjLabel} Paper Follow-up (After Discussion)`
            : cls.classStyle === 'revision'
              ? `${subjLabel} Revision Homework`
              : `${subjLabel} Theory Homework`;
        slots.push({
          id: `mw_${dk}_follow_${cls.subject}_${slots.length}`,
          dayKey: dk,
          startMin: span.startMin,
          endMin: span.endMin,
          title: followTitle,
          subject: cls.subject,
          kind: 'own_work',
          cat: cls.classStyle === 'discussion' ? practiceCat(cls.subject) : theoryCat(cls.subject),
          classStyle: cls.classStyle,
          pairedFollowUpEn: cls.pairedFollowUpEn,
          pairedFollowUpSi: cls.pairedFollowUpSi,
        });
        plannedOwnHoursBySubj[cls.subject] += dur / 60;
        remainingOwnMin[cls.subject] = Math.max(0, remainingOwnMin[cls.subject] - dur);
      }
    }

    // 3. Allocate daytime Own Work blocks for subjects that still need weekly hours
    const daytimeTargets = [...MODEL_WEEK_CORE_SUBJECTS].sort(
      (a, b) => remainingOwnMin[b] - remainingOwnMin[a]
    );
    for (let pass = 0; pass < 3; pass++) {
      const pick = daytimeTargets[pass % daytimeTargets.length];
      if (remainingOwnMin[pick] < 45) continue;
      const span = placeSlotInGaps(
        slots,
        wakeMin,
        Math.min(cutoffMin, 1080),
        Math.min(180, Math.max(60, remainingOwnMin[pick])),
        45
      );
      if (!span) break;
      const dur = span.endMin - span.startMin;
      const subjLabel = getSubjectDisplayName(pick, db);
      slots.push({
        id: `mw_${dk}_own_${pick}_${slots.length}`,
        dayKey: dk,
        startMin: span.startMin,
        endMin: span.endMin,
        title: `${subjLabel} Deep Focus Mastery`,
        subject: pick,
        kind: 'own_work',
        cat: theoryCat(pick),
      });
      plannedOwnHoursBySubj[pick] += dur / 60;
      remainingOwnMin[pick] = Math.max(0, remainingOwnMin[pick] - dur);
    }

    // 4. Rotate evening study away from today's class & paper subject(s)
    const avoidEvening = new Set<CoreSubjectKey>([...classSubjects, ...paperSubjects]);
    const eveningCandidates = MODEL_WEEK_CORE_SUBJECTS.filter((s) => !avoidEvening.has(s));
    const rotatedPool = eveningCandidates.length > 0
      ? eveningCandidates
      : MODEL_WEEK_CORE_SUBJECTS.filter((s) => !paperSubjects.includes(s));
    const eveningSubject: CoreSubjectKey =
      rotatedPool.length > 0
        ? rotatedPool.sort((a, b) => remainingOwnMin[b] - remainingOwnMin[a])[dayIdx % rotatedPool.length] || rotatedPool[0]
        : MODEL_WEEK_CORE_SUBJECTS[(dayIdx + 1) % MODEL_WEEK_CORE_SUBJECTS.length];

    const eveningSpan = placeSlotInGaps(
      slots,
      Math.max(wakeMin, 1080),
      cutoffMin,
      Math.min(180, Math.max(60, remainingOwnMin[eveningSubject] || 90)),
      45
    );
    if (eveningSpan) {
      const dur = eveningSpan.endMin - eveningSpan.startMin;
      const subjLabel = getSubjectDisplayName(eveningSubject, db);
      slots.push({
        id: `mw_${dk}_eve_${eveningSubject}`,
        dayKey: dk,
        startMin: eveningSpan.startMin,
        endMin: eveningSpan.endMin,
        title: `${subjLabel} Evening Rotation Focus`,
        subject: eveningSubject,
        kind: 'own_work',
        cat: theoryCat(eveningSubject),
      });
      plannedOwnHoursBySubj[eveningSubject] += dur / 60;
      remainingOwnMin[eveningSubject] = Math.max(0, remainingOwnMin[eveningSubject] - dur);
    }

    slots.sort((a, b) => a.startMin - b.startMin);
    const dayClassHrs = Number(
      (
        slots
          .filter((s) => s.kind === 'class')
          .reduce((acc, s) => acc + (s.endMin - s.startMin), 0) / 60
      ).toFixed(1)
    );
    const dayOwnHrs = Number(
      (
        slots
          .filter((s) => s.kind === 'own_work')
          .reduce((acc, s) => acc + (s.endMin - s.startMin), 0) / 60
      ).toFixed(1)
    );
    days.push({
      dayKey: dk,
      dayOfWeek: dow,
      totalHours: Number((dayClassHrs + dayOwnHrs).toFixed(1)),
      classHours: dayClassHrs,
      ownWorkHours: dayOwnHrs,
      classSubjects,
      paperSubjects,
      eveningSubject,
      slots,
    });
  });

  const budgets: ModelWeekSubjectBudget[] = MODEL_WEEK_CORE_SUBJECTS.map((subj) => ({
    subject: subj,
    weeklyTargetHours: weeklyTargetBySubj[subj],
    classHours: Number(classHoursBySubj[subj].toFixed(1)),
    ownWorkNeededHours: ownWorkNeededBySubj[subj],
    ownWorkPlannedHours: Number(plannedOwnHoursBySubj[subj].toFixed(1)),
    fullPapersCount: fullPapersBySubj[subj],
  }));

  return {
    weekStartKey: weekStart,
    weekEndKey: weekEnd,
    days,
    budgets,
  };
}
