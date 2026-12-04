import type {
  DayRecord,
  IntensityMode,
  PlanConfig,
  ScheduleBlock,
  WorklogDB,
} from '../types.ts';
import { clamp } from './math.ts';
import { addDays, getTodayKey, diffDays, parseDateKey, getNowMinutes, nowMs as clockNowMs } from './time.ts';

export const TRADE_COST = 1500;
export const PENALTY_UNDO = 250;
export const PENALTY_DELETE = 150;
export const PENALTY_DEFER = 75;
export const PENALTY_EARLY_SPAM = 100;
export const FOCUS_PAPER_SWITCH_PENALTY = 150;
export const FOCUS_PENALTY_PER_10S = 100;
export const FOCUS_GRACE_SEC = 2;

const NON_PAPER_CATS = new Set<string>([
  'maths_theory',
  'physics_theory',
  'chem_theory',
  'vtaper',
  'walk',
  'hobby',
  'free_time',
  'adaptive_buffer',
  'recall',
  'class_session',
]);

export function isPaperBlock(b: ScheduleBlock, plan: PlanConfig): boolean {
  if (typeof b.isPaper === 'boolean') return b.isPaper;
  if (plan.categories[b.cat]?.isPaper) return true;
  if (NON_PAPER_CATS.has(b.cat)) return false;
  // Strip complexity suffix tags like "(35% A/L Paper)" or "(45% School Paper)" before title inspection
  const cleanedTitle = (b.title || '').replace(/\(\s*\d+%\s+[^)]+\)/gi, ' ').trim();
  if (!/\bpaper\b/i.test(cleanedTitle)) return false;
  if (
    /\btheory\b/i.test(cleanedTitle) &&
    !/\b(past|practice|full|mcq|structured|essay)\s+paper\b/i.test(cleanedTitle)
  ) {
    return false;
  }
  return true;
}

export function getDayBlocks(day: DayRecord | undefined): ScheduleBlock[] {
  if (!day) return [];
  const activeTrack = day.track || 'home';
  return day[activeTrack] || [...(day.class || []), ...(day.home || [])];
}

export function getAllBlocks(db: WorklogDB): ScheduleBlock[] {
  return Object.values(db.days || {}).flatMap((day) => [
    ...(day.class || []),
    ...(day.home || []),
  ]);
}

export function getBlockLiveSec(b: ScheduleBlock, nowMs = clockNowMs()): number {
  const base = Math.max(0, b.elapsedSec || 0);
  if (b.status === 'running' && b.lastStartedAt) {
    return base + Math.max(0, Math.floor((nowMs - b.lastStartedAt) / 1000));
  }
  return base;
}

/** Minimum real timer seconds required before a block can be marked completed honestly */
export function getMinCompleteSec(b: ScheduleBlock): number {
  if (b.cat === 'class_session' || b.cat === 'adaptive_buffer' || b.cat === 'free_time') return 0;
  const idealMin =
    b.ideal ||
    (b.orig ? Math.max(10, b.orig[1] - b.orig[0]) : Math.max(10, b.end - b.start));
  const idealSec = Math.max(60, idealMin * 60);
  return Math.min(idealSec, Math.max(180, Math.round(idealSec * 0.4)));
}

export function getBreakRemainingSec(
  b: ScheduleBlock,
  nowMs = clockNowMs(),
  blockDayKey?: string
): number {
  const todayKey = getTodayKey();
  if (blockDayKey && blockDayKey !== todayKey) {
    return 0;
  }
  if (b.brkEndAt && b.brkEndAt > 0) {
    return Math.max(0, Math.ceil((b.brkEndAt - nowMs) / 1000));
  }
  if (!b.brk) return 0;
  const nowMin = getNowMinutes(todayKey);
  if (nowMin < b.brk[0] || nowMin >= b.brk[1]) {
    return 0;
  }
  const dayStartMs = parseDateKey(todayKey).getTime();
  const endMs = dayStartMs + b.brk[1] * 60_000;
  return Math.max(0, Math.ceil((endMs - nowMs) / 1000));
}

export function getBlockEffectiveSec(b: ScheduleBlock, nowMs = clockNowMs()): number {
  const live = getBlockLiveSec(b, nowMs);
  const idealMin =
    b.ideal ||
    (b.orig ? Math.max(5, b.orig[1] - b.orig[0]) : Math.max(5, b.end - b.start));
  if (b.status === 'completed') {
    if (b.loggedMin !== undefined) {
      return Math.min(Math.max(live, b.loggedMin * 60), Math.max(idealMin * 120, b.loggedMin * 60));
    }
    return live > 0 ? live : idealMin * 60;
  }
  return live;
}

export function getBlockCompletionRatio(b: ScheduleBlock): number {
  const idealMin =
    b.ideal ||
    (b.orig ? Math.max(15, b.orig[1] - b.orig[0]) : Math.max(15, b.end - b.start));
  return Math.min(1, getBlockEffectiveSec(b) / Math.max(60, idealMin * 60));
}

export function getUnitExamRoiMultiplier(
  unitId: string | null | undefined,
  db?: WorklogDB,
  plan?: PlanConfig
): number {
  if (!unitId || !plan) return 1;
  const u = plan.units.find((x) => x.id === unitId);
  if (!u) return 1;
  const marks =
    typeof u.paperWeightMarks === 'number' && Number.isFinite(u.paperWeightMarks) && u.paperWeightMarks > 0
      ? u.paperWeightMarks
      : Math.max(2, Math.round((Number(u.periods) || 20) * 0.2));
  let mult = clamp(0.8 + (marks / 25) * 0.5, 0.8, 1.5);

  if (db) {
    const st = calcUnitStats(db, unitId);
    const pcts = [st.mcqPct, st.strPct, st.essPct].filter((v): v is number => v !== null);
    const avgPct = pcts.length > 0 ? pcts.reduce((a, b) => a + b, 0) / pcts.length : null;
    const unresolvedMistakes = (db.mistakeNotebook || []).filter(
      (m) => !m.resolved && m.unitId === unitId
    ).length;
    const isWeak20 = (avgPct !== null && avgPct < 60) || unresolvedMistakes > 0;
    const isSelectedEssay = Boolean(db.selectedEssayUnitIds?.includes(unitId));
    const hasDueFsrs = (db.fsrsCards || []).some(
      (c) =>
        c.dueAt <= clockNowMs() &&
        (c.subject === u.subject ||
          c.tags?.includes(unitId) ||
          c.front.toLowerCase().includes(u.title.toLowerCase()))
    );

    if (st.mastered && !hasDueFsrs) {
      mult = 0.75;
    } else if (isWeak20 || isSelectedEssay) {
      mult = Math.min(1.5, mult + 0.2);
    }
  }
  return Number(mult.toFixed(2));
}

export function getBlockXpDelta(
  b: ScheduleBlock,
  db?: WorklogDB,
  plan?: PlanConfig
): number {
  if (b.cat === 'adaptive_buffer' || b.cat === 'free_time') return 0;
  const idealMin =
    b.ideal ||
    (b.orig ? Math.max(15, b.orig[1] - b.orig[0]) : Math.max(15, b.end - b.start));
  const actualSec = getBlockEffectiveSec(b);
  const ratio = Math.min(1, actualSec / Math.max(60, idealMin * 60));

  if (b.cat === 'hobby') {
    if (b.status === 'completed') {
      return actualSec < 60 ? 0 : Math.round((actualSec / 60) * 5 + 60 * ratio);
    }
    if (b.status === 'running' || b.status === 'paused') {
      const cappedSec = Math.min(actualSec, idealMin * 120);
      return Math.round((cappedSec / 60) * 5);
    }
    return 0;
  }

  const roiMult =
    db && plan && b.unit && b.cat !== 'vtaper'
      ? getUnitExamRoiMultiplier(b.unit, db, plan)
      : 1;

  if (b.status === 'completed') {
    if (actualSec < 60) return 0;
    const rawXp = Math.round(((actualSec / 60) * 10 + 180 * ratio) * roiMult);
    if (b.paperGate?.skipped) {
      return Math.max(0, Math.round(rawXp * 0.5));
    }
    if (b.retrievalCheck?.required && !b.retrievalCheck.verified) {
      const withheld = Math.max(0, Math.round(b.retrievalCheck.withheldXp ?? 180 * ratio));
      return Math.max(0, rawXp - withheld);
    }
    return rawXp;
  }
  if (b.status === 'missed') {
    const baseMissPen = idealMin * 12 + 400;
    if (actualSec > 0) {
      return -Math.round((1 - ratio) * baseMissPen);
    }
    return -Math.round(baseMissPen);
  }
  if (b.status === 'running' || b.status === 'paused') {
    const cappedSec = Math.min(actualSec, idealMin * 120);
    return Math.round((cappedSec / 60) * 10 * roiMult);
  }
  return 0;
}

export function calcUnitStats(db: WorklogDB, unitId: string) {
  const yearsObj = db.unitMarks?.[unitId] || {};
  let mg = 0,
    mt = 0,
    sg = 0,
    st = 0,
    eg = 0,
    etot = 0,
    count = 0;

  for (const row of Object.values(yearsObj)) {
    if (!row) continue;
    count++;
    mg += Math.max(0, Number(row.mg) || 0);
    mt += Math.max(0, Number(row.mt) || 0);
    sg += Math.max(0, Number(row.sg) || 0);
    st += Math.max(0, Number(row.st) || 0);
    eg += Math.max(0, Number(row.eg) || 0);
    etot += Math.max(0, Number(row.et) || 0);
  }

  const mcqPct = mt > 0 ? (mg / mt) * 100 : null;
  const strPct = st > 0 ? (sg / st) * 100 : null;
  const essPct = etot > 0 ? (eg / etot) * 100 : null;
  const mastered =
    mcqPct !== null &&
    strPct !== null &&
    essPct !== null &&
    mcqPct > 90 &&
    strPct > 90 &&
    essPct > 90;

  return { mg, mt, sg, st, eg, etot, count, mcqPct, strPct, essPct, mastered };
}

export const MAX_LEVEL = 20;
export const AL_A_PLUS_MIN_LEVEL = 15;

export const LEVEL_THRESHOLDS: readonly number[] = [
  0,      // Lv 1
  600,    // Lv 2
  1500,   // Lv 3
  2800,   // Lv 4
  4600,   // Lv 5
  7000,   // Lv 6
  10100,  // Lv 7
  14000,  // Lv 8
  18800,  // Lv 9
  24600,  // Lv 10
  31500,  // Lv 11
  39600,  // Lv 12
  49000,  // Lv 13
  59800,  // Lv 14
  72000,  // Lv 15 (A/L A+ Certified Entry)
  86000,  // Lv 16
  102000, // Lv 17
  120000, // Lv 18
  141000, // Lv 19
  165000, // Lv 20 (Max Level)
];

export const LEVEL_RANKS: readonly string[] = [
  'Syllabus Novice',
  'Concept Builder',
  'Formula Apprentice',
  'Problem Solver',
  'Method-Mark Hunter',
  'Past-Paper Sprinter',
  'Structured Tactician',
  'Essay Architect',
  'Timed-Paper Duelist',
  'Triple-Subject Striker',
  'Syllabus Sweeper',
  'Distinction Contender',
  'Provincial Elite',
  'Pre-A+ Vanguard',
  'A/L A+ Certified (Tier I)',
  'A/L A+ Certified (Tier II)',
  'A/L A+ Distinction Master',
  'A/L A+ Grandmaster',
  'A/L A+ Olympiad Apex',
  'A/L A+ Sovereign (Max)',
];

export function getLevelModifiers(level: number): {
  level: number;
  xpGainMult: number;
  penaltyMult: number;
  isAlAPlusReady: boolean;
} {
  const lv = clamp(Math.round(level), 1, MAX_LEVEL);
  const xpGainMult = Number(Math.max(0.43, 1 - (lv - 1) * 0.03).toFixed(2));
  const penaltyMult = Number((1 + (lv - 1) * 0.12).toFixed(2));
  return {
    level: lv,
    xpGainMult,
    penaltyMult,
    isAlAPlusReady: lv >= AL_A_PLUS_MIN_LEVEL,
  };
}

/**
 * Maps cumulative raw positive XP through progressive level brackets so each
 * higher level reduces XP earn rate (1.00x at Lv.1 down to 0.43x at Lv.20)
 * monotonically without oscillation.
 */
function applyProgressiveLevelYield(rawPositiveXp: number): number {
  let remaining = Math.max(0, rawPositiveXp);
  let effective = 0;
  for (let lv = 1; lv < MAX_LEVEL && remaining > 0; lv++) {
    const span = LEVEL_THRESHOLDS[lv] - LEVEL_THRESHOLDS[lv - 1];
    const yieldMult = getLevelModifiers(lv).xpGainMult;
    const rawNeeded = span / yieldMult;
    if (remaining >= rawNeeded) {
      effective += span;
      remaining -= rawNeeded;
    } else {
      effective += remaining * yieldMult;
      remaining = 0;
    }
  }
  if (remaining > 0) {
    effective += remaining * getLevelModifiers(MAX_LEVEL).xpGainMult;
  }
  return Math.round(effective);
}

export function resolveLevelFromXp(xp: number): {
  level: number;
  prevLvlXp: number;
  nextLvlXp: number;
  lvlPct: number;
  rank: string;
} {
  const safeXp = Math.max(0, Math.round(xp));
  let level = 1;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (safeXp >= LEVEL_THRESHOLDS[i]) {
      level = i + 1;
    }
  }
  level = clamp(level, 1, MAX_LEVEL);
  const prevLvlXp = LEVEL_THRESHOLDS[level - 1];
  const nextLvlXp = level >= MAX_LEVEL ? LEVEL_THRESHOLDS[MAX_LEVEL - 1] : LEVEL_THRESHOLDS[level];
  const lvlPct =
    level >= MAX_LEVEL
      ? 100
      : clamp(Math.round(((safeXp - prevLvlXp) / Math.max(1, nextLvlXp - prevLvlXp)) * 100), 0, 100);
  const rank = LEVEL_RANKS[level - 1] || LEVEL_RANKS[0];
  return { level, prevLvlXp, nextLvlXp, lvlPct, rank };
}

export interface ProgressStats {
  term: number;
  vt: number;
  al: number;
  xpAlJump: number;
  vtN: number;
  papers: number;
  paperClassCount: number;
  termTestCount: number;
  eqPapers: number;
  paperGoal: number;
  paperPct: number;
  xp: number;
  xpPenalty: number;
  xpSpent: number;
  nextLvlXp: number;
  level: number;
  maxLevel: number;
  lvlPct: number;
  rank: string;
  xpGainMult: number;
  penaltyMult: number;
  isAlAPlusReady: boolean;
  streak: number;
  combo: number;
  maxCombo: number;
  masteredCount: number;
  theoryCount: number;
  totalUnits: number;
  totalSec: number;
  lockedCount: number;
  thPaceWeek: number;
  papPaceWeek: number;
}

export function computeStats(db: WorklogDB, plan: PlanConfig): ProgressStats {
  let term = plan.meta?.base?.term ?? 0;
  let vtScore = plan.meta?.base?.vtaper ?? 0;
  const baseAl = plan.meta?.base?.al ?? 0;
  let alEffortGain = 0;
  let alPenalty = 0;
  let vtN = 0,
    papers = 0,
    extraPapers = 0,
    qDone = 0,
    totalSec = 0,
    streak = 0,
    combo = 0,
    maxCombo = 0,
    lockedCount = 0;
  let positiveBlockXp = 0;
  let missedBlockPenaltyXp = 0;
  let prevDayKey: string | null = null;

  const todayStr = getTodayKey();
  const modeMultOf = (mode?: IntensityMode) =>
    mode === 'hard' ? 1.35 : mode === 'light' ? 0.85 : 1;

  let secPaperPartsSum = 0;
  let secMarksBonusXp = 0;

  for (const dayKey of Object.keys(db.days || {}).sort()) {
    const day = db.days[dayKey];
    if (prevDayKey && diffDays(prevDayKey, dayKey) > 1 && dayKey <= todayStr) {
      streak = 0;
    }
    extraPapers += Math.max(0, Math.round(Number(day.extraFullPapers) || 0));
    qDone += Math.max(0, Math.round(Number(day.questionsDone) || 0));
    const ps = day.paperSections;
    if (ps) {
      const partSum =
        Math.max(0, Math.round(Number(ps.mcq?.papers) || 0)) +
        Math.max(0, Math.round(Number(ps.structured?.papers) || 0)) +
        Math.max(0, Math.round(Number(ps.essay?.papers) || 0));
      secPaperPartsSum += partSum;
      for (const sec of [ps.mcq, ps.structured, ps.essay]) {
        if (sec && sec.total > 0 && sec.got >= 0) {
          const pct = (sec.got / sec.total) * 100;
          secMarksBonusXp += pct > 90 ? 220 : pct >= 75 ? 120 : 60;
        }
      }
    }
    let dayHadWork = false;
    let dayPosXp = 0;
    let dayNegXp = 0;

    const blocks = [...(day.class || []), ...(day.home || [])];
    for (const j of blocks) {
      if (j.cat === 'free_time') continue;
      const sec = getBlockEffectiveSec(j);
      const isVt = j.cat === 'vtaper';
      const isHobby = j.cat === 'hobby';
      const isPap = isPaperBlock(j, plan);
      const hrs = sec / 3600;
      const mult = isPap ? 1.5 : 1.05;

      if (!isHobby) totalSec += sec;
      const delta = getBlockXpDelta(j, db, plan);
      if (delta >= 0) dayPosXp += delta;
      else dayNegXp += Math.abs(delta);
      if (j.status === 'missed' && j.needsTrade && j.cat !== 'adaptive_buffer' && !isHobby) lockedCount++;

      if (j.status === 'completed') {
        if (isVt) {
          vtN++;
          vtScore += 2.8;
        } else if (isHobby) {
          dayHadWork = true;
        } else if (j.cat !== 'adaptive_buffer') {
          if (isPap) papers++;
          term += hrs * mult;
          alEffortGain += hrs * 0.75;
          combo++;
          dayHadWork = true;
          if (combo > maxCombo) maxCombo = combo;
        }
      } else if (j.status === 'running' || j.status === 'paused') {
        if (isVt) vtScore += Math.min(2.8, (sec / 900) * 2.8);
        else if (!isHobby && j.cat !== 'adaptive_buffer') {
          term += hrs * mult;
          alEffortGain += hrs * 0.75;
        }
        if (j.cat !== 'adaptive_buffer' && !isHobby && sec >= 600) dayHadWork = true;
      } else if (j.status === 'missed' && j.cat !== 'adaptive_buffer' && !isHobby) {
        term -= 1.2;
        alPenalty += 0.6;
        if (isVt) vtScore -= 1.5;
        combo = 0;
      }
    }

    const dayModeMult = modeMultOf(day.intensity || db.intensity);
    positiveBlockXp += dayPosXp * dayModeMult;
    missedBlockPenaltyXp += dayNegXp;
    if (dayHadWork) streak++;
    else if (dayKey < todayStr) streak = 0;
    prevDayKey = dayKey;
  }

  // Paper Classes & 6-Term Tests contributions
  let paperClassCount = 0;
  let paperClassBonusXp = 0;
  for (const cls of db.paperClasses || []) {
    for (const entry of cls.entries || []) {
      paperClassCount++;
      const pct = entry.total > 0 ? (entry.got / entry.total) * 100 : 0;
      paperClassBonusXp += pct >= 85 ? 240 : pct >= 70 ? 150 : 90;
    }
  }

  let termTestCount = 0;
  let termScoreSum = 0;
  let termBonusXp = 0;
  for (const t of db.termTests || []) {
    const marks = [t.maths, t.physics, t.chemistry, ...(t.customSubjects || [])].filter(
      (m): m is { got: number; total: number } => Boolean(m && m.total > 0)
    );
    if (marks.length > 0) {
      termTestCount++;
      const avg =
        marks.reduce((sum, m) => sum + Math.min(100, (m.got / m.total) * 100), 0) /
        marks.length;
      termScoreSum += avg;
      termBonusXp += Math.round(avg * 3);
    }
  }

  const masteredCount = Object.values(db.units || {}).filter(Boolean).length;
  const theoryCount = Object.values(db.theoryUnits || {}).filter(Boolean).length;
  const secPaperEq = Math.floor(secPaperPartsSum / 3);
  const totalExtraEq = extraPapers + secPaperEq + paperClassCount;
  const eqPapers = Math.max(0, Math.round(papers + totalExtraEq));
  const rawPaperGoal = db.routineBlueprint?.paperGoal ?? plan.meta?.paperGoal ?? 0;
  const paperGoal = Math.max(0, Math.round(Number(rawPaperGoal) || 0));

  term +=
    masteredCount * 0.6 +
    theoryCount * 0.2 +
    totalExtraEq * 1.8 +
    (qDone / 100) * 0.9 +
    (termTestCount > 0 ? (termScoreSum / termTestCount) * 0.25 : 0);

  const modeMult = modeMultOf(db.intensity);
  const xpSpent = Number(db.xpSpent) || 0;
  const rawXpPenalty = Number(db.xpPenalty) || 0;
  const recoveryOffset = Math.max(0, Math.round(Number(db.recoveryQuests?.xpOffset) || 0));
  const xpPenalty = Math.max(0, rawXpPenalty - recoveryOffset);
  const unitById = new Map(plan.units.map((u) => [u.id, u]));
  const unitWeightScale = (uid: string): number => {
    const u = unitById.get(uid);
    if (!u || typeof u.paperWeightMarks !== 'number' || u.paperWeightMarks <= 0) return 1;
    return Math.min(1.5, Math.max(0.8, 0.8 + (u.paperWeightMarks / 25) * 0.5));
  };
  const masteredBonusXp = Object.entries(db.units || {})
    .filter(([, done]) => Boolean(done))
    .reduce((sum, [uid]) => sum + Math.round(500 * unitWeightScale(uid)), 0);
  const theoryBonusXp = Object.entries(db.theoryUnits || {})
    .filter(([, done]) => Boolean(done))
    .reduce((sum, [uid]) => sum + Math.round(180 * unitWeightScale(uid)), 0);

  const netFromBonuses =
    masteredBonusXp +
    theoryBonusXp +
    Math.round(
      eqPapers * 450 +
        qDone * 4 +
        streak * 150 +
        secMarksBonusXp +
        paperClassBonusXp +
        termBonusXp
    );

  const rawPositiveXp = Math.max(0, Math.round(positiveBlockXp + netFromBonuses * modeMult));
  const progressivePositiveXp = applyProgressiveLevelYield(rawPositiveXp);
  const preLevelInfo = resolveLevelFromXp(Math.max(0, progressivePositiveXp - xpSpent - xpPenalty));
  const preMods = getLevelModifiers(preLevelInfo.level);
  const scaledMissedPenalty = Math.round(missedBlockPenaltyXp * preMods.penaltyMult);

  const xp = Math.max(0, progressivePositiveXp - scaledMissedPenalty - xpSpent - xpPenalty);
  const { level, nextLvlXp, lvlPct, rank: baseRank } = resolveLevelFromXp(xp);
  const isAlLevel = !db.academicProfile?.educationLevel || db.academicProfile.educationLevel === 'al';
  const rank = isAlLevel ? baseRank : baseRank.replace(/^A\/L A\+\s*/i, 'Peak Mastery ');
  const { xpGainMult, penaltyMult, isAlAPlusReady } = getLevelModifiers(level);

  // Higher XP boosts both readiness percentage gain multiplier and adds direct XP jump points
  const xpGainMultiplier = 1 + Math.min(1.25, xp / 15000);
  const xpAlJump = Number((Math.sqrt(xp) * 0.14).toFixed(1));
  const rawAlGain =
    (alEffortGain + masteredCount * 0.7 + theoryCount * 0.25 + totalExtraEq * 1.1) *
    xpGainMultiplier;
  const al = baseAl + rawAlGain + xpAlJump - alPenalty;

  const clamp = (val: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, Number(val.toFixed(1))));

  const targetExamDate = db.routineBlueprint?.targetExamDate || plan.meta?.examDate || '';
  const thDaysLeft =
    plan.meta?.theoryDeadline && /^\d{4}-\d{2}-\d{2}$/.test(plan.meta.theoryDeadline)
      ? Math.max(1, diffDays(todayStr, plan.meta.theoryDeadline))
      : 1;
  const rawExamDays =
    targetExamDate && /^\d{4}-\d{2}-\d{2}$/.test(targetExamDate)
      ? diffDays(todayStr, targetExamDate)
      : 0;
  const exDaysLeft = Math.max(1, rawExamDays);
  const thRemaining = Math.max(0, plan.units.length - theoryCount);
  const papersRemaining = Math.max(0, paperGoal - eqPapers);

  return {
    term: clamp(term, 0, 99),
    vt: clamp(vtScore, 0, 99),
    al: clamp(al, 0, 100),
    xpAlJump,
    vtN,
    papers,
    paperClassCount,
    termTestCount,
    eqPapers,
    paperGoal,
    paperPct: paperGoal > 0 ? Math.min(100, Math.round((eqPapers / paperGoal) * 100)) : 0,
    xp,
    xpPenalty,
    xpSpent,
    nextLvlXp,
    level,
    maxLevel: MAX_LEVEL,
    lvlPct,
    rank,
    xpGainMult,
    penaltyMult,
    isAlAPlusReady,
    streak,
    combo,
    maxCombo,
    masteredCount,
    theoryCount,
    totalUnits: plan.units.length,
    totalSec,
    lockedCount,
    thPaceWeek: Number((thRemaining / (thDaysLeft / 7)).toFixed(1)),
    papPaceWeek: rawExamDays < 0 ? 0 : Number((papersRemaining / (exDaysLeft / 7)).toFixed(1)),
  };
}

export interface DaySubjectBreakdown {
  mT: number;
  mP: number;
  pT: number;
  pP: number;
  cT: number;
  cP: number;
  vM: number;
  hobbyM: number;
  classM: number;
  otherM: number;
  customSubjectTotals: Record<string, number>;
  theoryMin: number;
  practiceMin: number;
  totalMin: number;
}

export function computeDaySubjectBreakdown(
  day: DayRecord | undefined,
  _plan?: PlanConfig
): DaySubjectBreakdown {
  const res: DaySubjectBreakdown = {
    mT: 0,
    mP: 0,
    pT: 0,
    pP: 0,
    cT: 0,
    cP: 0,
    vM: 0,
    hobbyM: 0,
    classM: 0,
    otherM: 0,
    customSubjectTotals: {},
    theoryMin: 0,
    practiceMin: 0,
    totalMin: 0,
  };
  if (!day) return res;
  const blocks = day[day.track || 'home'] || [];
  for (const b of blocks) {
    if (b.status === 'missed' || b.status === 'unscheduled' || b.cat === 'free_time' || b.cat === 'adaptive_buffer') continue;
    const min =
      b.status === 'completed' || b.status === 'running' || b.status === 'paused'
        ? Math.max(
            Math.round(getBlockEffectiveSec(b) / 60),
            b.status === 'completed' ? 0 : Math.max(10, b.end - b.start)
          )
        : Math.max(10, b.end - b.start);
    if (b.cat === 'maths_theory') res.mT += min;
    else if (b.cat === 'maths_practice') res.mP += min;
    else if (b.cat === 'physics_theory') res.pT += min;
    else if (b.cat === 'physics_practice') res.pP += min;
    else if (b.cat === 'chem_theory') res.cT += min;
    else if (b.cat === 'chem_practice') res.cP += min;
    else if (b.cat === 'vtaper' || b.cat === 'walk') res.vM += min;
    else if (b.cat === 'hobby') res.hobbyM += min;
    else if (b.cat === 'class_session') res.classM += min;
    else if (b.cat === 'special_study' && b.customSubject) {
      res.customSubjectTotals[b.customSubject] = (res.customSubjectTotals[b.customSubject] || 0) + min;
      res.otherM += min;
    } else {
      res.otherM += min;
    }
  }
  res.theoryMin = res.mT + res.pT + res.cT;
  res.practiceMin = res.mP + res.pP + res.cP;
  res.totalMin = Math.max(
    1,
    res.mT + res.mP + res.pT + res.pP + res.cT + res.cP + res.vM + res.hobbyM + res.classM + res.otherM
  );
  return res;
}

export const WEEKLY_SPRINT_CAP_XP = 3500;

export type RecoveryQuestId = 'rq_sleep_3' | 'rq_vtaper_2' | 'rq_clean_5' | 'rq_recall_2';

export interface RecoveryQuestItem {
  id: RecoveryQuestId;
  titleEn: string;
  titleSi: string;
  progress: number;
  target: number;
  rewardXp: number;
  unlocked: boolean;
  claimed: boolean;
  claimedAt?: number;
}

export interface WeeklySprintStats {
  startKey: string;
  endKey: string;
  sprintDay: number;
  completedSprints: number;
  rawEarnedXp: number;
  earnedXp: number;
  capXp: number;
  pct: number;
  capped: boolean;
  remainingXp: number;
  quests: RecoveryQuestItem[];
}

export function computeWeeklySprintStats(
  db: WorklogDB,
  _plan: PlanConfig,
  todayKey = getTodayKey()
): WeeklySprintStats {
  const startKey = addDays(todayKey, -6);
  const modeMultOf = (mode?: IntensityMode) =>
    mode === 'hard' ? 1.35 : mode === 'light' ? 0.85 : 1;

  let rawEarnedSum = 0;
  let sleepNights7h = 0;
  let vtaperDoneCount = 0;
  let studyBlocksDone = 0;
  let recallBlocksDone = 0;
  const activeDaySet = new Set<string>();

  for (let i = 0; i < 7; i++) {
    const dk = addDays(startKey, i);
    const night = db.sleepLogs?.[dk];
    if (night && typeof night.sleepHours === 'number' && night.sleepHours >= 7) {
      sleepNights7h++;
    }
    const day = db.days?.[dk];
    if (!day) continue;
    const mult = modeMultOf(day.intensity || db.intensity);
    const seenIds = new Set<string>();
    for (const blk of [...(day.class || []), ...(day.home || [])]) {
      if (seenIds.has(blk.id)) continue;
      seenIds.add(blk.id);
      if (blk.cat === 'free_time' || blk.cat === 'adaptive_buffer') continue;
      const dXp = getBlockXpDelta(blk);
      if (dXp > 0) {
        rawEarnedSum += dXp * mult;
      }
      if (blk.status === 'completed') {
        activeDaySet.add(dk);
        if (blk.cat === 'vtaper') {
          vtaperDoneCount++;
        } else if (blk.cat !== 'hobby') {
          studyBlocksDone++;
        }
        if (blk.cat === 'recall' || (blk.mistakeIds && blk.mistakeIds.length > 0)) {
          recallBlocksDone++;
        }
      }
    }
  }

  const rawEarnedXp = Math.max(0, Math.round(rawEarnedSum));
  const capXp = WEEKLY_SPRINT_CAP_XP;
  const earnedXp = Math.min(capXp, rawEarnedXp);
  const claimedMap = db.recoveryQuests?.claimedIds || {};
  const restoredDays = claimedMap.rq_recall_2 ? 1 : 0;
  const sprintDay = Math.min(7, activeDaySet.size + restoredDays);

  // Count completed 7-day sprints prior to the current 7-day sprint window
  let completedSprints = 0;
  const priorDays = Object.keys(db.days || {})
    .filter((dk) => dk < startKey)
    .sort();
  if (priorDays.length > 0) {
    const earliest = priorDays[0];
    let cursor = startKey;
    while (cursor > earliest) {
      const winEnd = addDays(cursor, -1);
      const winStart = addDays(cursor, -7);
      let winActiveDays = 0;
      let winXp = 0;
      for (let d = 0; d < 7; d++) {
        const dk = addDays(winStart, d);
        const day = db.days?.[dk];
        if (!day) continue;
        const mult = modeMultOf(day.intensity || db.intensity);
        let dayHasDone = false;
        const seen = new Set<string>();
        for (const blk of [...(day.class || []), ...(day.home || [])]) {
          if (seen.has(blk.id)) continue;
          seen.add(blk.id);
          if (blk.cat === 'free_time' || blk.cat === 'adaptive_buffer') continue;
          const dx = getBlockXpDelta(blk);
          if (dx > 0) winXp += dx * mult;
          if (blk.status === 'completed') dayHasDone = true;
        }
        if (dayHasDone) winActiveDays++;
      }
      if (winActiveDays >= 5 || winXp >= 1500) {
        completedSprints++;
      }
      if (winEnd <= earliest) break;
      cursor = winStart;
    }
  }

  const makeQuest = (
    id: RecoveryQuestId,
    titleEn: string,
    titleSi: string,
    progress: number,
    target: number,
    rewardXp: number
  ): RecoveryQuestItem => ({
    id,
    titleEn,
    titleSi,
    progress: Math.min(target, progress),
    target,
    rewardXp,
    unlocked: progress >= target,
    claimed: Boolean(claimedMap[id]),
    claimedAt: claimedMap[id],
  });

  const quests: RecoveryQuestItem[] = [
    makeQuest(
      'rq_sleep_3',
      '3 nights ≥ 7h sleep',
      'රාත්‍රී 3ක් ≥ පැය 7 නින්ද',
      sleepNights7h,
      3,
      150
    ),
    makeQuest(
      'rq_vtaper_2',
      '2 workouts completed',
      'ව්‍යායාම 2ක් සම්පූර්ණයි',
      vtaperDoneCount,
      2,
      200
    ),
    makeQuest(
      'rq_clean_5',
      '5 study blocks completed',
      'අධ්‍යයන කොටස් 5ක් සම්පූර්ණයි',
      studyBlocksDone,
      5,
      250
    ),
    makeQuest(
      'rq_recall_2',
      '2 Error-Fix / Recall blocks (restore 1 sprint day)',
      'දෝෂ නිවැරදි / මතක සැසි 2ක් (Sprint දින 1 ප්‍රතිසාධනය)',
      recallBlocksDone,
      2,
      180
    ),
  ];

  return {
    startKey,
    endKey: todayKey,
    sprintDay,
    completedSprints,
    rawEarnedXp,
    earnedXp,
    capXp,
    pct: clamp(Math.round((earnedXp / capXp) * 100), 0, 100),
    capped: rawEarnedXp >= capXp,
    remainingXp: Math.max(0, capXp - earnedXp),
    quests,
  };
}
