import type {
  AuditChainEntry,
  CategoryId,
  FeasibilityOption,
  FocusMode,
  FsrsCard,
  IntensityMode,
  MistakeEntry,
  MistakeRootCause,
  PaperAttemptRecord,
  PlanConfig,
  PlannerAction,
  RunwayWeights,
  StrengthTarget,
  TrackType,
  WorklogDB,
} from '../types.ts';
import {
  buildExamPrepCampaign,
  syncActiveCampaignToDayTrack,
  type ExamPrepRequest,
} from '../lib/examPrep.ts';
import { clamp } from '../lib/math.ts';
import { buildDayTemplate, ensureDayRecord, resetTimelineFromDate } from '../lib/migrate.ts';
import { applyPlannerActions } from '../lib/nlp.ts';
import {
  adjustScheduleForHardcoreHours,
  captureCoachReplanSnapshot,
  endDayNow as _endDayNow,
  getDayCapacityInfo,
  getEffectiveBreakMin,
  getEffectiveIntensity,
  isImmutableClass,
  packDaySchedule,
  replanFromToday,
  reorderBlockToSlot,
  rolloverBlocksToTomorrow,
  scheduleBreakOrFreeTimeActivity as _scheduleBreakOrFreeTimeActivity,
  undoLastCoachReplan,
} from '../lib/scheduler.ts';
import {
  createDefaultBlueprint,
  normalizeRunwayWeights,
  recordSleepNightEntry,
} from '../lib/studyEngine.ts';
import { addDays, getNowMinutes, getTodayKey, nowDate, nowMs, parseClockStr } from '../lib/time.ts';
import { appendAuditChainEntry } from '../lib/trustAndGraph.ts';
import {
  PENALTY_DEFER,
  PENALTY_DELETE,
  PENALTY_EARLY_SPAM,
  PENALTY_UNDO,
  TRADE_COST,
  calcUnitStats,
  computeStats,
  computeWeeklySprintStats,
  getBlockEffectiveSec,
  getBlockLiveSec,
  getBlockXpDelta,
  getBreakRemainingSec,
  getLevelModifiers,
  getMinCompleteSec,
  isPaperBlock,
  type RecoveryQuestId,
} from '../lib/xp.ts';

export type BlockActionType =
  | 'start'
  | 'ignite_2m'
  | 'pause'
  | 'done'
  | 'miss'
  | 'undo'
  | 'unlock'
  | 'delete'
  | 'rollover_one'
  | 'trim_runaway';

export interface PerformBlockActionOutcome {
  ok: boolean;
  sound?: 'start' | 'complete' | 'error';
  toast?:
    | { kind: 'deleted_penalized'; charged: number }
    | { kind: 'deleted_free'; cat: CategoryId }
    | { kind: 'rolled_over_penalized'; charged: number }
    | { kind: 'rolled_over_free' }
    | { kind: 'trimmed'; cappedMin: number }
    | { kind: 'started'; title: string; ignited2m?: boolean }
    | { kind: 'paused' }
    | { kind: 'blocked_early'; charged: number; reqMin: number; curMin: number; curRem: number }
    | { kind: 'completed_break' }
    | { kind: 'completed_free' }
    | {
        kind: 'completed_work';
        loggedMin: number;
        xpEarned: number;
        retrievalPending?: boolean;
        withheldXp?: number;
      }
    | { kind: 'undone_penalized'; charged: number }
    | { kind: 'undone_free'; cat: CategoryId }
    | { kind: 'missed_free'; cat: CategoryId }
    | { kind: 'missed_hobby' };
  pendingAuditEntry?: AuditChainEntry;
}

const isPenaltyFreeCat = (cat: CategoryId) => cat === 'adaptive_buffer' || cat === 'free_time';
const isNoPaywallCat = (cat: CategoryId) => isPenaltyFreeCat(cat) || cat === 'hobby';

export function quickAddStudyBlock(
  draft: WorklogDB,
  plan: PlanConfig,
  args: {
    targetDate: string;
    isTodayTarget: boolean;
    nowMin: number;
    title: string;
    durMin?: number;
    ifCue?: string;
  }
): void {
  const durMin = args.durMin ?? 20;
  const trimmedCue = args.ifCue?.trim().slice(0, 160);
  const d = ensureDayRecord(draft, args.targetDate, plan);
  const list = d[d.track] || [];
  const start = args.nowMin;
  const minOrder = list.reduce(
    (mn, item) => (typeof item.order === 'number' ? Math.min(mn, item.order) : mn),
    0
  );
  list.push({
    id: `${args.targetDate}${d.track[0]}q_${nowMs().toString(36)}`,
    start,
    end: start + durMin,
    orig: [start, start + durMin],
    ideal: durMin,
    cat: 'special_study',
    unit: null,
    stage: null,
    order: args.isTodayTarget ? minOrder - 1 : undefined,
    floorMin: args.isTodayTarget ? start : undefined,
    status: 'pending',
    elapsedSec: 0,
    custom: true,
    title: args.title.slice(0, 120),
    ...(trimmedCue ? { ifCue: trimmedCue } : {}),
  });
  packDaySchedule(args.targetDate, draft, plan, { pullFromNow: args.isTodayTarget });
}

export function applyWizardActions(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { actions: PlannerAction[]; selectedDate: string; lang: 'en' | 'si' }
) {
  return applyPlannerActions(args.actions, args.selectedDate, draft, plan, args.lang);
}

export function reorderToSlot(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { selectedDate: string; blockId: string; targetFullIndex: number }
) {
  return reorderBlockToSlot(args.selectedDate, args.blockId, args.targetFullIndex, draft, plan);
}

export function buildExamPrep(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { req: ExamPrepRequest }
) {
  const res = buildExamPrepCampaign(args.req, draft, plan);
  replanFromToday(draft, plan, 'deadline_changed');
  return res;
}

export function unlockBlock(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { selectedDate: string; blockId: string; isToday: boolean; nowMin: number }
): { unlocked: boolean; isFreeRestore: boolean } {
  const day = ensureDayRecord(draft, args.selectedDate, plan);
  const b = (day[day.track] || []).find((x) => x.id === args.blockId);
  if (!b) return { unlocked: false, isFreeRestore: false };
  const isFreeRestore = isNoPaywallCat(b.cat);
  if (!isFreeRestore) {
    draft.xpSpent = (draft.xpSpent || 0) + TRADE_COST;
  }
  b.status = (b.elapsedSec || 0) > 0 ? 'paused' : 'pending';
  b.traded = true;
  delete b.skippedAt;
  delete b.expired;
  delete b.undoneAt;
  delete b.needsTrade;
  delete b.reason;
  if (args.isToday) {
    const dur = b.ideal || Math.max(15, b.end - b.start);
    b.start = args.nowMin;
    b.end = args.nowMin + dur;
    packDaySchedule(args.selectedDate, draft, plan, { pullFromNow: true });
  }
  return { unlocked: true, isFreeRestore };
}

export interface PaperCompletionArgs {
  skipped?: boolean;
  got?: number;
  total?: number;
  unitId?: string;
  mistakeReason?: string;
  fixRule?: string;
  rootCause?: MistakeRootCause;
}

export interface FsrsCompletionCardArgs {
  front: string;
  back: string;
  subject?: string;
}

export function performBlockAction(
  draft: WorklogDB,
  plan: PlanConfig,
  args: {
    selectedDate: string;
    blockId: string;
    action: Exclude<BlockActionType, 'unlock'>;
    retrievalResponse?: string;
    retrievalVerified?: boolean;
    paperCompletion?: PaperCompletionArgs;
    fsrsCard?: FsrsCompletionCardArgs;
  }
): PerformBlockActionOutcome {
  let targetDayKey = args.selectedDate;
  let day = ensureDayRecord(draft, args.selectedDate, plan);
  let list = day[day.track] || [];
  let idx = list.findIndex((b) => b.id === args.blockId);
  if (idx < 0) {
    for (const [dk, dRec] of Object.entries(draft.days || {})) {
      const activeList = dRec[dRec.track || 'home'] || [];
      const foundIdx = activeList.findIndex((b) => b.id === args.blockId);
      if (foundIdx >= 0) {
        targetDayKey = dk;
        day = dRec;
        list = activeList;
        idx = foundIdx;
        break;
      }
      for (const tr of ['home', 'class'] as const) {
        const trList = dRec[tr] || [];
        const trIdx = trList.findIndex((b) => b.id === args.blockId);
        if (trIdx >= 0) {
          targetDayKey = dk;
          day = dRec;
          list = trList;
          idx = trIdx;
          break;
        }
      }
      if (idx >= 0) break;
    }
  }
  if (idx < 0) {
    return { ok: false };
  }

  const b = list[idx];
  const targetIsToday = targetDayKey === getTodayKey();
  const targetNowMin = getNowMinutes(targetDayKey);
  const currentLevelMods = getLevelModifiers(computeStats(draft, plan).level);

  const stopRunning = (item: typeof b) => {
    if (item.status === 'running') {
      item.elapsedSec = getBlockLiveSec(item);
      delete item.lastStartedAt;
    }
  };

  const recordPenalty = (reason: string, baseAmount: number): number => {
    if (baseAmount <= 0) return 0;
    const scaled = Math.round(baseAmount * currentLevelMods.penaltyMult);
    draft.xpPenalty = (draft.xpPenalty || 0) + scaled;
    draft.antiCheatLog = [
      ...(draft.antiCheatLog || []).slice(-49),
      { at: nowMs(), reason, xpDelta: -scaled },
    ];
    return scaled;
  };

  if (args.action === 'delete') {
    if (isImmutableClass(b)) {
      return { ok: false };
    }
    list.splice(idx, 1);
    if (targetIsToday) packDaySchedule(targetDayKey, draft, plan);
    if (!isPenaltyFreeCat(b.cat)) {
      const charged = recordPenalty(`Removed block "${b.title}"`, PENALTY_DELETE);
      return {
        ok: true,
        sound: 'error',
        toast: { kind: 'deleted_penalized', charged },
      };
    }
    return {
      ok: true,
      toast: { kind: 'deleted_free', cat: b.cat },
    };
  }

  if (args.action === 'rollover_one') {
    if (isImmutableClass(b)) {
      return { ok: false };
    }
    const moved = rolloverBlocksToTomorrow(draft, targetDayKey, plan, [args.blockId]);
    if (moved > 0) {
      if (!isNoPaywallCat(b.cat)) {
        const charged = recordPenalty(`Deferred "${b.title}" to tomorrow`, PENALTY_DEFER);
        return {
          ok: true,
          toast: { kind: 'rolled_over_penalized', charged },
        };
      }
      return { ok: true, toast: { kind: 'rolled_over_free' } };
    }
    return { ok: true };
  }

  if (args.action === 'trim_runaway') {
    const safeSec = (b.ideal || Math.max(15, b.end - b.start)) * 60;
    b.elapsedSec = safeSec;
    if (b.status === 'running') b.lastStartedAt = nowMs();
    return {
      ok: true,
      toast: { kind: 'trimmed', cappedMin: Math.round(safeSec / 60) },
    };
  }

  if (args.action === 'start' || args.action === 'ignite_2m') {
    if (b.status === 'missed') {
      return { ok: false };
    }
    const isIgnite2m = args.action === 'ignite_2m';
    if (isIgnite2m) {
      b.ignited2m = true;
      b.ignitionMode = true;
      b.ignitedAtMs = nowMs();
    }
    const isStartingWorkBlock = b.cat !== 'adaptive_buffer';
    // Pause any other running block across DB and cleanly close active breaks when starting work
    for (const dRec of Object.values(draft.days)) {
      for (const item of [...(dRec.class || []), ...(dRec.home || [])]) {
        if (isStartingWorkBlock && item.id !== b.id) {
          delete item.brk;
          delete item.brkStartAt;
          delete item.brkEndAt;
        }
        if (item.id !== b.id && item.status === 'running') {
          item.elapsedSec = getBlockLiveSec(item);
          delete item.lastStartedAt;
          if (item.cat === 'adaptive_buffer') {
            item.loggedMin = Math.max(1, Math.round(item.elapsedSec / 60));
            item.status = 'completed';
            item.completedAt = nowDate().toISOString();
          } else {
            item.status = 'paused';
          }
        } else if (
          isStartingWorkBlock &&
          item.id !== b.id &&
          item.cat === 'adaptive_buffer' &&
          item.status === 'paused'
        ) {
          item.loggedMin = Math.max(1, Math.round((item.elapsedSec || 0) / 60));
          item.status = 'completed';
          item.completedAt = nowDate().toISOString();
        }
      }
    }
    if (
      targetIsToday &&
      !isImmutableClass(b) &&
      (b.status === 'unscheduled' ||
        (b.elapsedSec || 0) === 0 ||
        b.end <= targetNowMin ||
        b.start > targetNowMin)
    ) {
      const fullDur = Math.max(15, b.ideal || b.end - b.start);
      const remDur =
        (b.elapsedSec || 0) > 0
          ? Math.max(15, fullDur - Math.floor((b.elapsedSec || 0) / 60))
          : fullDur;
      b.was = b.was || [b.start, b.end];
      b.start = targetNowMin;
      b.end = targetNowMin + remDur;
      delete b.reason;
    }
    const startedNow = nowMs();
    if (!b.startedAtMs) {
      b.startedAtMs = startedNow;
      if (targetIsToday && !isImmutableClass(b)) {
        b.startLatencyMin = clamp(targetNowMin - b.start, -30, 240);
      }
    }
    b.status = 'running';
    b.lastStartedAt = startedNow;
    if (targetIsToday) packDaySchedule(targetDayKey, draft, plan);
    return {
      ok: true,
      sound: 'start',
      toast: { kind: 'started', title: b.title, ...(isIgnite2m ? { ignited2m: true } : {}) },
    };
  }

  if (args.action === 'pause') {
    stopRunning(b);
    b.status = 'paused';
    return { ok: true, toast: { kind: 'paused' } };
  }

  if (args.action === 'done') {
    const liveSec = getBlockLiveSec(b);
    const minReqSec = getMinCompleteSec(b);
    if (liveSec < minReqSec) {
      const charged = recordPenalty(
        `Spam/early Done on "${b.title}" (${liveSec}s < ${minReqSec}s)`,
        PENALTY_EARLY_SPAM
      );
      return {
        ok: false,
        sound: 'error',
        toast: {
          kind: 'blocked_early',
          charged,
          reqMin: Math.ceil(minReqSec / 60),
          curMin: Math.floor(liveSec / 60),
          curRem: liveSec % 60,
        },
      };
    }
    stopRunning(b);
    const idealMin = b.ideal || Math.max(15, b.end - b.start);
    const maxSensibleMin = Math.max(idealMin * 2, 240);
    const actualMin =
      b.cat === 'class_session' && liveSec < 60 ? idealMin : Math.max(1, Math.round(liveSec / 60));
    b.loggedMin = Math.min(actualMin, maxSensibleMin);
    b.elapsedSec = liveSec > 0 ? Math.min(liveSec, maxSensibleMin * 60) : 0;
    b.status = 'completed';
    const completedIso = nowDate().toISOString();
    b.completedAt = completedIso;
    delete b.reason;
    for (const item of [...(day.class || []), ...(day.home || [])]) {
      if (item.id !== b.id) {
        delete item.brk;
        delete item.brkStartAt;
        delete item.brkEndAt;
        if (item.cat === 'adaptive_buffer' && item.status === 'running') {
          item.elapsedSec = getBlockLiveSec(item);
          item.loggedMin = Math.max(1, Math.round(item.elapsedSec / 60));
          item.status = 'completed';
          item.completedAt = completedIso;
          delete item.lastStartedAt;
        }
      }
    }
    delete b.brk;
    delete b.brkStartAt;
    delete b.brkEndAt;
    if (b.cat === 'adaptive_buffer') {
      if (targetIsToday) packDaySchedule(targetDayKey, draft, plan, { pullFromNow: true });
      return { ok: true, sound: 'complete', toast: { kind: 'completed_break' } };
    }
    if (b.cat === 'free_time') {
      if (targetIsToday) packDaySchedule(targetDayKey, draft, plan, { pullFromNow: true });
      return { ok: true, sound: 'complete', toast: { kind: 'completed_free' } };
    }
    if (targetIsToday && !isImmutableClass(b) && b.end > targetNowMin) {
      b.end = Math.max(b.start + 5, targetNowMin);
    }
    const effectiveSec = getBlockEffectiveSec(b);
    const catSubj = plan.categories[b.cat]?.subj;
    const blockSubj = String(b.customSubject || catSubj || 'General');

    if (isPaperBlock(b, plan)) {
      const speedRatio = Number((effectiveSec / Math.max(60, idealMin * 60)).toFixed(3));
      const pc = args.paperCompletion;
      if (pc?.skipped) {
        b.paperGate = { skipped: true, speedRatio };
      } else if (pc && typeof pc.got === 'number' && typeof pc.total === 'number' && pc.total > 0) {
        const total = Math.max(1, Math.round(pc.total));
        const got = clamp(Math.round(pc.got), 0, total);
        const unitId = pc.unitId || b.unit || undefined;
        const yr = nowDate().getFullYear();
        const attempt: PaperAttemptRecord = {
          id: `pa_${nowMs().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          paperId: b.paperHubId || b.id,
          paperTitle: b.title,
          subject: blockSubj,
          ...(unitId ? { unitId } : {}),
          year: yr,
          kind: 'full-paper',
          durationSec: Math.max(60, Math.round(effectiveSec)),
          speedRatio,
          questions: [],
          totalGot: got,
          totalMax: total,
          takenAt: nowMs(),
        };
        draft.paperAttempts = [attempt, ...(draft.paperAttempts || [])].slice(0, 300);
        if (unitId) {
          draft.unitMarks ||= {};
          draft.unitMarks[unitId] ||= {};
          const yrKey = String(yr);
          const prev = draft.unitMarks[unitId][yrKey] || { mg: 0, mt: 0, sg: 0, st: 0, eg: 0, et: 0 };
          prev.sg += got;
          prev.st += total;
          draft.unitMarks[unitId][yrKey] = prev;
          draft.units[unitId] = calcUnitStats(draft, unitId).mastered;
        }
        const reasonText = pc.mistakeReason?.trim() || '';
        const rootCause = pc.rootCause;
        if (got / total < 0.95 && (reasonText || rootCause)) {
          const fixText = pc.fixRule?.trim() || '';
          const entry: MistakeEntry = {
            id: `mk_${nowMs().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
            subject: blockSubj,
            topic: unitId || b.title,
            ...(unitId ? { unitId } : {}),
            prompt: b.title.slice(0, 300),
            userAns: `${got}/${total}`,
            expectedAns: `>=95%`,
            errorType: rootCause || 'concept_gap',
            ...(rootCause ? { rootCause } : {}),
            reason: (reasonText || (rootCause ? rootCause.replace(/_/g, ' ') : '')).slice(0, 240),
            ...(fixText ? { fixRule: fixText.slice(0, 240) } : {}),
            resolved: false,
            createdAt: nowMs(),
          };
          draft.mistakeNotebook = [entry, ...(draft.mistakeNotebook || [])].slice(0, 200);
        }
        b.paperGate = {
          skipped: false,
          got,
          total,
          speedRatio,
          mistakeLogged: Boolean(reasonText || rootCause),
          ...(rootCause ? { rootCause } : {}),
        };
      }
    }

    if (b.mistakeIds && b.mistakeIds.length > 0 && Array.isArray(draft.mistakeNotebook)) {
      const idSet = new Set(b.mistakeIds);
      const resolvedTs = nowMs();
      draft.mistakeNotebook = draft.mistakeNotebook.map((mk) =>
        idSet.has(mk.id) ? { ...mk, resolved: true, resolvedAt: resolvedTs } : mk
      );
    }

    if (/_theory$/.test(b.cat)) {
      const ratio = Math.min(1, effectiveSec / Math.max(60, idealMin * 60));
      const trimmedResp = args.retrievalResponse?.trim() || '';
      const fcFront = args.fsrsCard?.front?.trim() || '';
      const fcBack = args.fsrsCard?.back?.trim() || '';
      const hasFsrsCard = fcFront.length >= 3 && fcBack.length >= 3;
      if (hasFsrsCard) {
        const card: FsrsCard = {
          id: `fsrs_${nowMs().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          subject: args.fsrsCard?.subject?.trim() || blockSubj,
          ...(b.unit ? { tags: [b.unit] } : {}),
          front: fcFront.slice(0, 500),
          back: fcBack.slice(0, 500),
          stability: 0.4,
          difficulty: 5,
          elapsedDays: 0,
          scheduledDays: 1,
          reps: 0,
          lapses: 0,
          state: 'new',
          dueAt: nowMs(),
        };
        draft.fsrsCards = [card, ...(draft.fsrsCards || [])].slice(0, 400);
      }
      const isRetrievalVerified = Boolean(args.retrievalVerified || trimmedResp.length >= 8 || hasFsrsCard);
      if (isRetrievalVerified) {
        const respText = hasFsrsCard
          ? `FSRS: ${fcFront} -> ${fcBack}`
          : trimmedResp;
        b.retrievalCheck = {
          required: true,
          verified: true,
          ...(respText ? { response: respText.slice(0, 500) } : {}),
          verifiedAt: nowMs(),
          withheldXp: 0,
        };
        if (b.unit) draft.theoryUnits[b.unit] = true;
      } else {
        const withheldXp = Math.max(40, Math.round(180 * ratio));
        b.retrievalCheck = {
          required: true,
          verified: false,
          prompt: `Recall 1 key formula or idea from "${b.title}" without notes:`,
          withheldXp,
        };
      }
    }
    const xpEarned = Math.round(getBlockXpDelta(b, draft, plan) * currentLevelMods.xpGainMult);
    if (targetIsToday && !isImmutableClass(b) && b.cat !== 'hobby') {
      const brkLen = getEffectiveBreakMin(day, draft, plan) + (b.loggedMin >= 60 ? 5 : 0);
      const brkStartMs = nowMs();
      b.brk = [targetNowMin, targetNowMin + brkLen];
      b.brkStartAt = brkStartMs;
      b.brkEndAt = brkStartMs + brkLen * 60_000;
      packDaySchedule(targetDayKey, draft, plan, { pullFromNow: true });
    } else if (targetIsToday || isPaperBlock(b, plan)) {
      packDaySchedule(targetDayKey, draft, plan, { pullFromNow: targetIsToday });
    }
    if (isPaperBlock(b, plan)) {
      const drillSource = `blk:${b.id}`;
      const todayList = day[day.track] || [];
      const droppedIdx = todayList.findIndex(
        (x) => x.speedDrillSourceId === drillSource && x.status === 'unscheduled'
      );
      if (droppedIdx >= 0) {
        const [drillBlk] = todayList.splice(droppedIdx, 1);
        const tomorrowKey = addDays(targetDayKey, 1);
        const tmrDay = ensureDayRecord(draft, tomorrowKey, plan);
        const tmrList = tmrDay[tmrDay.track] || [];
        drillBlk.status = 'pending';
        delete drillBlk.reason;
        tmrList.push(drillBlk);
        packDaySchedule(tomorrowKey, draft, plan, { pullFromNow: false });
      }
    }
    const nextChain = appendAuditChainEntry(
      draft.auditChain,
      'block_done',
      `${b.title} (${b.loggedMin}m)`
    );
    draft.auditChain = nextChain;
    const pendingAuditEntry = nextChain[nextChain.length - 1];
    const retrievalPending = Boolean(b.retrievalCheck?.required && !b.retrievalCheck.verified);
    return {
      ok: true,
      sound: 'complete',
      toast: {
        kind: 'completed_work',
        loggedMin: b.loggedMin,
        xpEarned,
        ...(retrievalPending
          ? { retrievalPending: true, withheldXp: b.retrievalCheck?.withheldXp ?? 0 }
          : {}),
      },
      pendingAuditEntry,
    };
  }

  if (args.action === 'undo') {
    stopRunning(b);
    b.status = b.elapsedSec > 0 ? 'paused' : 'pending';
    b.undoneAt = nowMs();
    delete b.completedAt;
    delete b.loggedMin;
    delete b.brk;
    delete b.brkStartAt;
    delete b.brkEndAt;
    if (!isPenaltyFreeCat(b.cat)) {
      const charged = recordPenalty(`Undid completed block "${b.title}"`, PENALTY_UNDO);
      if (targetIsToday) packDaySchedule(targetDayKey, draft, plan);
      return {
        ok: true,
        sound: 'error',
        toast: { kind: 'undone_penalized', charged },
      };
    }
    if (targetIsToday) packDaySchedule(targetDayKey, draft, plan);
    return {
      ok: true,
      toast: { kind: 'undone_free', cat: b.cat },
    };
  }

  // action === 'miss'
  stopRunning(b);
  if (isPenaltyFreeCat(b.cat)) {
    b.status = 'completed';
    b.loggedMin = Math.round(getBlockLiveSec(b) / 60);
    b.completedAt = nowDate().toISOString();
    delete b.needsTrade;
    delete b.brk;
    delete b.brkStartAt;
    delete b.brkEndAt;
    delete b.reason;
    if (targetIsToday) packDaySchedule(targetDayKey, draft, plan, { pullFromNow: true });
    return {
      ok: true,
      toast: { kind: 'missed_free', cat: b.cat },
    };
  }
  if (b.cat === 'hobby') {
    b.status = 'missed';
    b.skippedAt = nowMs();
    delete b.needsTrade;
    delete b.reason;
    if (targetIsToday) packDaySchedule(targetDayKey, draft, plan, { pullFromNow: true });
    return {
      ok: true,
      toast: { kind: 'missed_hobby' },
    };
  }
  b.status = 'missed';
  b.skippedAt = nowMs();
  b.needsTrade = true;
  delete b.reason;
  if (targetIsToday) packDaySchedule(targetDayKey, draft, plan, { pullFromNow: true });
  replanFromToday(draft, plan, 'block_missed', { blockTitle: b.title });
  return {
    ok: true,
    sound: 'error',
  };
}

export function startPaperHubSession(
  draft: WorklogDB,
  plan: PlanConfig,
  args: {
    targetDate: string;
    isTodayTarget: boolean;
    paperId: string;
    title: string;
    mappedCat: CategoryId;
    durationMin: number;
  }
): void {
  const d = ensureDayRecord(draft, args.targetDate, plan);
  const list = d[d.track] || [];
  const tNow = nowMs();
  // Pause any other running work block cleanly
  for (const dRec of Object.values(draft.days)) {
    for (const item of [...(dRec.class || []), ...(dRec.home || [])]) {
      if (item.paperHubId !== args.paperId) {
        delete item.brk;
        delete item.brkStartAt;
        delete item.brkEndAt;
      }
      if (item.paperHubId !== args.paperId && item.status === 'running') {
        item.elapsedSec = getBlockLiveSec(item);
        delete item.lastStartedAt;
        if (item.cat === 'adaptive_buffer') {
          item.loggedMin = Math.max(1, Math.round(item.elapsedSec / 60));
          item.status = 'completed';
          item.completedAt = nowDate().toISOString();
        } else {
          item.status = 'paused';
        }
      }
    }
  }

  const existing = list.find(
    (b) => b.paperHubId === args.paperId && b.status !== 'completed' && b.status !== 'missed'
  );
  const nowMin = args.isTodayTarget ? getNowMinutes(args.targetDate) : 360;
  if (existing) {
    existing.ideal = args.durationMin;
    if (!existing.startedAtMs) existing.startedAtMs = tNow;
    if (args.isTodayTarget && (existing.elapsedSec || 0) === 0) {
      existing.start = nowMin;
      existing.end = nowMin + args.durationMin;
    } else {
      existing.end = Math.max(existing.start + 15, existing.start + args.durationMin);
    }
    existing.status = 'running';
    existing.lastStartedAt = tNow;
  } else {
    const minOrder = list.reduce(
      (mn, item) => (typeof item.order === 'number' ? Math.min(mn, item.order) : mn),
      0
    );
    list.push({
      id: `${args.targetDate}${d.track[0]}ph_${tNow.toString(36)}`,
      start: nowMin,
      end: nowMin + args.durationMin,
      orig: [nowMin, nowMin + args.durationMin],
      ideal: args.durationMin,
      cat: args.mappedCat,
      unit: null,
      stage: null,
      order: args.isTodayTarget ? minOrder - 1 : undefined,
      floorMin: args.isTodayTarget ? nowMin : undefined,
      status: 'running',
      elapsedSec: 0,
      startedAtMs: tNow,
      lastStartedAt: tNow,
      custom: true,
      paperHubId: args.paperId,
      title: args.title.slice(0, 120),
    });
  }
  if (args.isTodayTarget) {
    packDaySchedule(args.targetDate, draft, plan, { pullFromNow: true });
  }
}

export function expireBreak(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { dayKey: string; blockId: string }
): void {
  const dayRec = ensureDayRecord(draft, args.dayKey, plan);
  const blk = (dayRec[dayRec.track] || []).find((x) => x.id === args.blockId);
  if (!blk) return;
  delete blk.brk;
  delete blk.brkStartAt;
  delete blk.brkEndAt;
  if (blk.cat === 'adaptive_buffer' && blk.status === 'running') {
    blk.elapsedSec = getBlockLiveSec(blk);
    blk.loggedMin = Math.max(1, Math.round(blk.elapsedSec / 60));
    blk.status = 'completed';
    blk.completedAt = nowDate().toISOString();
    delete blk.lastStartedAt;
  }
  packDaySchedule(args.dayKey, draft, plan, { pullFromNow: args.dayKey === getTodayKey() });
}

export function endDay(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string }
): { completedCount: number; missedCount: number } {
  const res = _endDayNow(args.date, draft, plan);
  const sleepRec = draft.sleepLogs?.[args.date];
  const isSleepIssue = Boolean(sleepRec && (sleepRec.overrunMin > 0 || sleepRec.shortNight));
  replanFromToday(draft, plan, isSleepIssue ? 'sleep_overrun' : 'day_end');
  return res;
}

export function setTrack(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string; track: TrackType }
): void {
  const d = ensureDayRecord(draft, args.date, plan);
  d.track = args.track;
  ensureDayRecord(draft, args.date, plan);
  syncActiveCampaignToDayTrack(args.date, draft, plan);
  packDaySchedule(args.date, draft, plan, { pullFromNow: args.date === getTodayKey() });
}

export function setIntensity(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string; mode: IntensityMode }
): void {
  const d = ensureDayRecord(draft, args.date, plan);
  d.intensity = args.mode;
  delete d.breakMin;
  if (args.date === getTodayKey()) {
    draft.intensity = args.mode;
    delete draft.breakMin;
  }
  if (args.mode === 'hard' && d.hardcoreHours) {
    adjustScheduleForHardcoreHours(args.date, d.hardcoreHours, draft, plan);
  } else {
    packDaySchedule(args.date, draft, plan, { pullFromNow: args.date === getTodayKey() });
  }
}

export function setFocus(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string; focus: FocusMode }
): void {
  const d = ensureDayRecord(draft, args.date, plan);
  d.focus = args.focus;
  if (args.date === getTodayKey()) {
    draft.focus = args.focus;
  }
  const track = d.track;
  const curList = d[track] || [];
  if (
    args.focus !== 'deep_focus' &&
    curList.some((b) => b.id.includes('_df_') && !b.custom && (b.elapsedSec || 0) === 0 && b.status !== 'completed')
  ) {
    const kept = curList.filter(
      (b) =>
        b.status === 'completed' ||
        b.status === 'running' ||
        b.status === 'paused' ||
        b.status === 'missed' ||
        Boolean(b.custom) ||
        Boolean(b.pin) ||
        isImmutableClass(b)
    );
    const fresh = buildDayTemplate(args.date, track, plan, draft).filter(
      (b) => !isImmutableClass(b) && !b.pin
    );
    d[track] = [...kept, ...fresh];
  }
  packDaySchedule(args.date, draft, plan, { pullFromNow: args.date === getTodayKey() });
}

export function setBlockDuration(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string; blockId: string; durMin: number }
): { ok: boolean; durMin: number } {
  const d = ensureDayRecord(draft, args.date, plan);
  const list = d[d.track] || [];
  const blk = list.find((x) => x.id === args.blockId);
  if (!blk || isImmutableClass(blk) || blk.status === 'completed' || blk.status === 'missed') {
    return { ok: false, durMin: 0 };
  }
  const durMin = clamp(Math.round(args.durMin / 5) * 5, 30, 480);
  blk.ideal = durMin;
  blk.baseIdeal = durMin;
  blk.end = blk.start + durMin;
  blk.fixed = true;
  if (blk.status === 'unscheduled') {
    blk.status = (blk.elapsedSec || 0) > 0 ? 'paused' : 'pending';
    delete blk.reason;
  }
  packDaySchedule(args.date, draft, plan, { pullFromNow: args.date === getTodayKey() });
  return { ok: true, durMin };
}

export function setBreakLen(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string; min: number }
): void {
  const d = ensureDayRecord(draft, args.date, plan);
  d.breakMin = args.min;
  if (args.date === getTodayKey()) {
    draft.breakMin = args.min;
  }
  packDaySchedule(args.date, draft, plan, { pullFromNow: args.date === getTodayKey() });
}

export function setHardcoreHours(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string; hours: number }
): void {
  adjustScheduleForHardcoreHours(args.date, args.hours, draft, plan);
}

export function takeBreak(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string; minutes: number }
): void {
  applyPlannerActions([{ do: 'break', minutes: args.minutes }], args.date, draft, plan);
}

export function skipBreak(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string; blockId: string; searchAcrossDays?: boolean }
): void {
  let targetDayKey = args.date;
  if (args.searchAcrossDays) {
    for (const [dk, dRec] of Object.entries(draft.days || {})) {
      const list = dRec[dRec.track || 'home'] || [];
      if (list.some((x) => x.id === args.blockId)) {
        targetDayKey = dk;
        break;
      }
    }
  }
  const d = ensureDayRecord(draft, targetDayKey, plan);
  for (const item of [...(d.class || []), ...(d.home || [])]) {
    if (item.id === args.blockId || item.brk || item.brkEndAt) {
      delete item.brk;
      delete item.brkStartAt;
      delete item.brkEndAt;
    }
    if (item.cat === 'adaptive_buffer' && item.status === 'running') {
      item.elapsedSec = getBlockLiveSec(item);
      item.loggedMin = Math.max(1, Math.round(item.elapsedSec / 60));
      item.status = 'completed';
      item.completedAt = nowDate().toISOString();
      delete item.lastStartedAt;
    }
  }
  packDaySchedule(targetDayKey, draft, plan, { pullFromNow: targetDayKey === getTodayKey() });
}

export function extendBreak(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { blockId: string; extraMin: number; fallbackNowMin: number }
): boolean {
  let targetDayKey = getTodayKey();
  for (const [dk, dRec] of Object.entries(draft.days || {})) {
    const list = dRec[dRec.track || 'home'] || [];
    if (list.some((x) => x.id === args.blockId)) {
      targetDayKey = dk;
      break;
    }
  }
  const d = ensureDayRecord(draft, targetDayKey, plan);
  const blk = (d[d.track] || []).find((x) => x.id === args.blockId);
  if (!blk) return false;
  const nowM = targetDayKey === getTodayKey() ? getNowMinutes(targetDayKey) : args.fallbackNowMin;
  const curMs = nowMs();
  const curEndMs =
    blk.brkEndAt && blk.brkEndAt > curMs
      ? blk.brkEndAt
      : curMs + getBreakRemainingSec(blk, curMs, targetDayKey) * 1000;
  const nextEndMs = curEndMs + args.extraMin * 60_000;
  const curEndMin = blk.brk ? blk.brk[1] : nowM;
  blk.brk = [blk.brk ? blk.brk[0] : nowM, curEndMin + args.extraMin];
  blk.brkStartAt = blk.brkStartAt || curMs;
  blk.brkEndAt = nextEndMs;
  if (blk.cat === 'adaptive_buffer') {
    blk.ideal = Math.max(1, (blk.ideal || 10) + args.extraMin);
    blk.end = blk.start + blk.ideal;
  }
  packDaySchedule(targetDayKey, draft, plan, { pullFromNow: targetDayKey === getTodayKey() });
  return true;
}

export function packDay(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string; pullFromNow?: boolean }
) {
  return packDaySchedule(args.date, draft, plan, {
    pullFromNow: args.pullFromNow ?? args.date === getTodayKey(),
  });
}

export function resetDayPlan(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string }
) {
  return resetTimelineFromDate(draft, plan, args.date, true);
}

export function rolloverOverflow(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string }
): number {
  return rolloverBlocksToTomorrow(draft, args.date, plan);
}

export function deleteCampaign(draft: WorklogDB, args: { campaignId: string }): void {
  draft.examCampaigns = (draft.examCampaigns || []).filter((c) => c.id !== args.campaignId);
}

export function setSleepCutoff(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string; min: number }
): void {
  const prevSnapshot = captureCoachReplanSnapshot(draft);
  const prevCutoff = draft.sleepCutoffMin ?? 1380;
  const d = ensureDayRecord(draft, args.date, plan);
  d.cutoff = args.min;
  if (args.date === getTodayKey()) {
    draft.sleepCutoffMin = args.min;
  }
  if (getEffectiveIntensity(d, draft) === 'hard') {
    const newCap = getDayCapacityInfo(args.date, d, draft, plan);
    const nextHc = clamp(d.hardcoreHours ?? draft.hardcoreHours ?? 8, 1, newCap.maxFreeHours);
    adjustScheduleForHardcoreHours(args.date, nextHc, draft, plan);
  } else {
    packDaySchedule(args.date, draft, plan, { pullFromNow: args.date === getTodayKey() });
  }
  if (args.min < prevCutoff) {
    replanFromToday(draft, plan, 'sleep_overrun', { prevSnapshot });
  }
}

export function addCustomBlock(
  draft: WorklogDB,
  plan: PlanConfig,
  args: {
    date: string;
    title: string;
    cat: CategoryId;
    unit: string | null;
    customSubject?: string;
    durMin: number;
    startStr?: string;
    pin: boolean;
    ifCue?: string;
  }
): { start: number } {
  const isTodayTarget = args.date === getTodayKey();
  const d = ensureDayRecord(draft, args.date, plan);
  const list = d[d.track] || [];
  const liveNowMin = isTodayTarget ? getNowMinutes(args.date) : 360;
  const parsedStart = args.startStr ? parseClockStr(args.startStr, args.date) : null;
  const start = parsedStart ?? liveNowMin;
  const shouldPin = parsedStart !== null ? args.pin : false;
  const trimmedCue = args.ifCue?.trim().slice(0, 160);
  const minOrder = list.reduce(
    (mn, item) => (typeof item.order === 'number' ? Math.min(mn, item.order) : mn),
    0
  );
  const newBlock = {
    id: `${args.date}${d.track[0]}m_${nowMs().toString(36)}`,
    start,
    end: start + args.durMin,
    orig: [start, start + args.durMin] as [number, number],
    ideal: args.durMin,
    cat: args.cat,
    unit: args.unit,
    customSubject: args.customSubject,
    stage: null,
    pin: shouldPin ? true : undefined,
    order: shouldPin ? undefined : isTodayTarget ? minOrder - 1 : undefined,
    floorMin: !shouldPin && isTodayTarget ? liveNowMin : undefined,
    status: 'pending' as const,
    elapsedSec: 0,
    custom: true,
    title: args.title,
    ...(trimmedCue ? { ifCue: trimmedCue } : {}),
  };
  list.push(newBlock);
  if (getEffectiveIntensity(d, draft) === 'hard') {
    const cap = getDayCapacityInfo(args.date, d, draft, plan);
    const nextScheduledMin = list
      .filter(
        (x) => !isImmutableClass(x) && x.status !== 'missed' && x.status !== 'unscheduled'
      )
      .reduce((acc, x) => acc + Math.max(15, x.end - x.start), 0);
    const neededHrs = Math.ceil(nextScheduledMin / 60);
    if (neededHrs > (cap.hardcoreHours ?? 0)) {
      d.hardcoreHours = Math.min(cap.maxFreeHours, neededHrs);
    }
  }
  packDaySchedule(args.date, draft, plan, { pullFromNow: false });
  return { start: newBlock.start };
}

export function scheduleDistractionSlot(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { date: string; distractionId: string; text: string; durMin: number }
) {
  const assigned = _scheduleBreakOrFreeTimeActivity(
    args.date,
    draft,
    plan,
    args.text,
    args.durMin
  );
  draft.distractions = (draft.distractions || []).map((x) =>
    x.id === args.distractionId ? { ...x, resolved: true } : x
  );
  return assigned;
}

function ensureBlueprintForCoach(draft: WorklogDB) {
  if (!draft.routineBlueprint) {
    draft.routineBlueprint = createDefaultBlueprint({
      level: draft.academicProfile?.educationLevel || 'al',
      streamId: draft.academicProfile?.streamId,
      subjects: draft.academicProfile?.subjects,
      customSubjects: draft.academicProfile?.customSubjects,
    });
  }
  return draft.routineBlueprint;
}

export function updateCoachGoals(
  draft: WorklogDB,
  plan: PlanConfig,
  args: {
    targetExamDate?: string;
    subjectTargetMarks?: Record<string, number>;
    runwayWeights?: Partial<RunwayWeights>;
    minSleepHours?: number;
    highYieldOnly?: boolean;
  }
) {
  const prevSnapshot = captureCoachReplanSnapshot(draft);
  const bp = ensureBlueprintForCoach(draft);
  const prevDate = bp.targetExamDate;
  const dateChanged = Boolean(args.targetExamDate && args.targetExamDate !== prevDate);

  if (args.targetExamDate && /^\d{4}-\d{2}-\d{2}$/.test(args.targetExamDate)) {
    bp.targetExamDate = args.targetExamDate;
    bp.examYear = Number(args.targetExamDate.slice(0, 4)) || bp.examYear;
  }
  if (args.subjectTargetMarks) {
    const nextMarks: Record<string, number> = { ...(bp.subjectTargetMarks || {}) };
    for (const [k, v] of Object.entries(args.subjectTargetMarks)) {
      if (Number.isFinite(Number(v))) {
        nextMarks[k] = clamp(Math.round(Number(v)), 1, 100);
      }
    }
    bp.subjectTargetMarks = nextMarks;
  }
  if (args.runwayWeights) {
    bp.runwayWeights = normalizeRunwayWeights({ ...(bp.runwayWeights || {}), ...args.runwayWeights });
  }
  if (args.minSleepHours !== undefined && Number.isFinite(Number(args.minSleepHours))) {
    const hrs = clamp(Math.round(Number(args.minSleepHours) * 2) / 2, 4, 11);
    bp.minSleepHours = hrs;
    draft.minSleepHours = hrs;
  }
  if (args.highYieldOnly !== undefined) {
    bp.highYieldOnly = args.highYieldOnly || undefined;
  }

  return replanFromToday(draft, plan, dateChanged ? 'deadline_changed' : 'goal_updated', {
    prevSnapshot,
  });
}

export function addStrengthTarget(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { name: string; unit: string; currentValue: number; targetValue: number; targetDate: string }
) {
  const ts = nowMs();
  const title = args.name.trim().slice(0, 80) || 'Strength Goal';
  const item: StrengthTarget = {
    id: `st_${ts.toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    title,
    metric: title,
    unit: args.unit.trim().slice(0, 16) || 'reps',
    currentValue: Number(args.currentValue) || 0,
    targetValue: Math.max(1, Number(args.targetValue) || 1),
    targetDate: args.targetDate || getTodayKey(),
    updatedAt: ts,
  };
  draft.strengthTargets = [...(draft.strengthTargets || []), item];
  draft.strengthLogs = [
    ...(draft.strengthLogs || []),
    { id: `sl_${ts.toString(36)}`, targetId: item.id, date: getTodayKey(), value: item.currentValue, ts },
  ].slice(-200);
  return replanFromToday(draft, plan, 'goal_updated');
}

export function logStrengthProgress(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { targetId: string; value: number; date?: string }
) {
  const ts = nowMs();
  const date = args.date || getTodayKey();
  const val = Number(args.value) || 0;
  draft.strengthTargets = (draft.strengthTargets || []).map((t) =>
    t.id === args.targetId ? { ...t, currentValue: val, updatedAt: ts } : t
  );
  draft.strengthLogs = [
    ...(draft.strengthLogs || []),
    { id: `sl_${ts.toString(36)}`, targetId: args.targetId, date, value: val, ts },
  ].slice(-200);
  return replanFromToday(draft, plan, 'mark_logged');
}

export function deleteStrengthTarget(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { targetId: string }
) {
  draft.strengthTargets = (draft.strengthTargets || []).filter((t) => t.id !== args.targetId);
  return replanFromToday(draft, plan, 'goal_updated');
}

export function logSleepNight(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { dayKey?: string; bedtimeMin: number }
) {
  const dayKey = args.dayKey || addDays(getTodayKey(), -1);
  const rec = recordSleepNightEntry(draft, {
    dayKey,
    bedtimeMin: args.bedtimeMin,
    plannedCutoffMin: draft.sleepCutoffMin ?? 1380,
  });
  const trigger = rec.overrunMin > 0 || rec.shortNight ? 'sleep_overrun' : 'goal_updated';
  const replan = replanFromToday(draft, plan, trigger);
  return { sleepRecord: rec, replan };
}

export function runWeeklyReview(draft: WorklogDB, plan: PlanConfig) {
  return replanFromToday(draft, plan, 'weekly_review');
}

export function applyFeasibilityFix(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { action: FeasibilityOption['action']; suggestedDate?: string; extraDailyMin?: number }
) {
  const prevSnapshot = captureCoachReplanSnapshot(draft);
  const bp = ensureBlueprintForCoach(draft);
  if (args.action === 'cut_scope_high_yield') {
    bp.highYieldOnly = true;
    return replanFromToday(draft, plan, 'goal_updated', { prevSnapshot });
  }
  if (args.action === 'move_deadline' && args.suggestedDate) {
    bp.targetExamDate = args.suggestedDate;
    bp.examYear = Number(args.suggestedDate.slice(0, 4)) || bp.examYear;
    return replanFromToday(draft, plan, 'deadline_changed', { prevSnapshot });
  }
  // add_hours_within_sleep
  const today = getTodayKey();
  const d = ensureDayRecord(draft, today, plan);
  const cap = getDayCapacityInfo(today, d, draft, plan);
  bp.studyBlockMin = 90;
  d.intensity = draft.intensity = 'hard';
  d.hardcoreHours = draft.hardcoreHours = cap.maxFreeHours;
  return replanFromToday(draft, plan, 'goal_updated', { prevSnapshot });
}

export function undoCoachReplan(draft: WorklogDB) {
  return undoLastCoachReplan(draft);
}

export function triggerManualReplan(draft: WorklogDB, plan: PlanConfig) {
  return replanFromToday(draft, plan, 'manual');
}

export function verifyTheoryRetrieval(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { selectedDate: string; blockId: string; response: string }
): { ok: boolean; unlockedXp: number; reason?: 'too_short' | 'not_found' } {
  const trimmed = args.response.trim();
  if (trimmed.length < 8) {
    return { ok: false, unlockedXp: 0, reason: 'too_short' };
  }
  let target = (ensureDayRecord(draft, args.selectedDate, plan)[
    ensureDayRecord(draft, args.selectedDate, plan).track
  ] || []).find((x) => x.id === args.blockId);

  if (!target) {
    for (const dRec of Object.values(draft.days || {})) {
      target = [...(dRec.class || []), ...(dRec.home || [])].find((x) => x.id === args.blockId);
      if (target) break;
    }
  }
  if (!target) {
    return { ok: false, unlockedXp: 0, reason: 'not_found' };
  }

  const levelMods = getLevelModifiers(computeStats(draft, plan).level);
  const rawWithheld = Math.max(40, Math.round(target.retrievalCheck?.withheldXp ?? 180));
  target.retrievalCheck = {
    required: true,
    verified: true,
    ...(target.retrievalCheck?.prompt ? { prompt: target.retrievalCheck.prompt } : {}),
    response: trimmed.slice(0, 500),
    verifiedAt: nowMs(),
    withheldXp: rawWithheld,
  };
  if (target.unit && /_theory$/.test(target.cat)) {
    draft.theoryUnits[target.unit] = true;
  }
  return {
    ok: true,
    unlockedXp: Math.round(rawWithheld * levelMods.xpGainMult),
  };
}

export function claimRecoveryQuest(
  draft: WorklogDB,
  plan: PlanConfig,
  args: { questId: RecoveryQuestId; todayKey?: string }
): { ok: boolean; xpRecovered: number } {
  const sprint = computeWeeklySprintStats(draft, plan, args.todayKey || getTodayKey());
  const quest = sprint.quests.find((q) => q.id === args.questId);
  if (!quest || !quest.unlocked || quest.claimed) {
    return { ok: false, xpRecovered: 0 };
  }
  draft.recoveryQuests = {
    claimedIds: {
      ...(draft.recoveryQuests?.claimedIds || {}),
      [args.questId]: nowMs(),
    },
    xpOffset: (Number(draft.recoveryQuests?.xpOffset) || 0) + quest.rewardXp,
  };
  return {
    ok: true,
    xpRecovered: quest.rewardXp,
  };
}
