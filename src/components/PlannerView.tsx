import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookCheck,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Download,
  Dumbbell,
  FileSpreadsheet,
  Flame,
  GraduationCap,
  GripVertical,
  Info,
  ListChecks,
  Lock,
  MoonStar,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Target,
  Trash2,
  TrendingUp,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  Wand2,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  AnimatedCircularProgressBar,
  MagicCard,
  NumberTicker,
  ShimmerButton,
} from './magicui.tsx';
import { SpotlightCard } from './reactbits.tsx';
import { AppSelect } from './ui.tsx';
import { MathText } from './MathText.tsx';
import type { WizardFlow } from './GuidedTaskWizard.tsx';
import { readSessionJSON, writeSessionJSON } from '../lib/safeStorage.ts';
import { computeBehavioralAnalytics } from '../lib/studyEngine.ts';
import type {
  DailyBodyCheckIn,
  DailyPaperSections,
  FeasibilityOption,
  FocusMode,
  IntensityMode,
  MistakeRootCause,
  PaperSectionLog,
  PlanConfig,
  RunwayWeights,
  ScheduleBlock,
  TrackType,
  UiAppearanceSettings,
  WorklogDB,
} from '../types.ts';
import {
  allocateModelWeek,
  computeDayWarnings,
  getDayCapacityInfo,
  getEffectiveBreakMin,
  getEffectiveFocus,
  getEffectiveIntensity,
  getPreferredSleepCutoff,
  isImmutableClass,
} from '../lib/scheduler.ts';
import { getSpringForLevel } from '../lib/themes.ts';
import { clamp } from '../lib/math.ts';
import {
  addDays,
  diffDays,
  formatClockTime,
  formatDurationSec,
  formatHms,
  getNowMinutes,
  getTodayKey,
  parseDateKey,
} from '../lib/time.ts';
import {
  computeAdaptiveInsights,
  computeRunwayPlanForDb,
  computeSleepConsistency,
  evaluateBodyCheckIn,
  evaluateCoachFeasibility,
  getCategoryLabel,
  getConfiguredPaperYears,
  getSubjectDisplayName,
  getTrainingShortLabel,
  isTrainingEnabled,
  normalizeRunwayWeights,
  normalizeSubjectId,
} from '../lib/studyEngine.ts';
import {
  canonicalizeSubjectName,
  getActiveExamSubjects,
  getAllActiveSubjects,
} from '../lib/examPrep.ts';
import {
  PENALTY_DEFER,
  PENALTY_DELETE,
  PENALTY_EARLY_SPAM,
  PENALTY_UNDO,
  TRADE_COST,
  computeDaySubjectBreakdown,
  computeStats,
  computeWeeklySprintStats,
  getBlockEffectiveSec,
  getBlockLiveSec,
  getBlockXpDelta,
  getBreakRemainingSec,
  getMinCompleteSec,
  getUnitExamRoiMultiplier,
  isPaperBlock,
  type RecoveryQuestId,
} from '../lib/xp.ts';
import { getDayNameI18n, getMonthNameI18n, getRankLabelI18n, getSubjectLabelI18n } from '../lib/i18n.ts';
import { useI18n } from '../hooks/useI18n.ts';
import {
  translateBlockTitle,
  translateExercise,
  translateTrainingStage,
  translateUnitCode,
  translateUnitTitle,
} from '../lib/scheduleI18n.ts';

interface PlannerViewProps {
  db: WorklogDB;
  plan: PlanConfig;
  selectedDate: string;
  appearance: UiAppearanceSettings;
  onSelectDate: (d: string) => void;
  onSetTrack: (track: TrackType) => void;
  onSetIntensity: (mode: IntensityMode) => void;
  onSetFocus: (focus: FocusMode) => void;
  onSetBreakLen: (min: number) => void;
  onSetHardcoreHours: (hrs: number) => void;
  onTakeBreak: (min: number) => void;
  onSkipBreak: (blockId: string) => void;
  onPackNow: () => void;
  onResetDayPlan: () => void;
  onRolloverOverflow: () => void;
  onToggleSound: () => void;
  onBlockAction: (
    id: string,
    action: 'start' | 'ignite_2m' | 'pause' | 'done' | 'miss' | 'undo' | 'unlock' | 'delete' | 'rollover_one',
    extra?: {
      retrievalResponse?: string;
      retrievalVerified?: boolean;
      paperCompletion?: {
        skipped?: boolean;
        got?: number;
        total?: number;
        unitId?: string;
        mistakeReason?: string;
        fixRule?: string;
        rootCause?: MistakeRootCause;
      };
      fsrsCard?: {
        front: string;
        back: string;
        subject?: string;
      };
    }
  ) => boolean | void;
  onToggleUnitTheory: (unitId: string) => void;
  onOpenUnitMarks: (unitId: string) => void;
  onUpdateDayLog: (patch: {
    questionsDone?: number;
    extraFullPapers?: number;
    notes?: string;
    paperSections?: DailyPaperSections;
    bodyCheckIn?: Partial<DailyBodyCheckIn>;
  }) => void;
  onSyncPaperSectionToUnit: (
    section: 'mcq' | 'structured' | 'essay',
    unitId: string,
    year: string,
    got: number,
    total: number
  ) => void;
  onDeleteCampaign: (campaignId: string) => void;
  onOpenAddModal: () => void;
  onOpenSetupModal: () => void;
  onOpenWizard: (flow?: WizardFlow, query?: string) => void;
  onReorderToSlot: (blockId: string, targetFullIndex: number) => void;
  onSetSleepCutoff: (min: number) => void;
  onSetBlockDuration?: (blockId: string, durMin: number) => void;
  onExportIcs: () => void;
  onUpdateCoachGoals?: (args: {
    targetExamDate?: string;
    subjectTargetMarks?: Record<string, number>;
    runwayWeights?: Partial<RunwayWeights>;
    minSleepHours?: number;
    highYieldOnly?: boolean;
  }) => void;
  onAddStrengthTarget?: (args: {
    name: string;
    unit: string;
    currentValue: number;
    targetValue: number;
    targetDate: string;
  }) => void;
  onLogStrengthProgress?: (targetId: string, value: number) => void;
  onDeleteStrengthTarget?: (targetId: string) => void;
  onLogSleepNight?: (bedtimeMin: number, dayKey?: string) => void;
  onRunWeeklyReview?: () => void;
  onApplyFeasibilityFix?: (opt: {
    action: FeasibilityOption['action'];
    suggestedDate?: string;
    extraDailyMin?: number;
  }) => void;
  onUndoCoachReplan?: () => void;
  onVerifyTheoryRetrieval?: (blockId: string, response: string) => boolean;
  onClaimRecoveryQuest?: (questId: RecoveryQuestId) => void;
}

const DEFAULT_PAPER_SECTIONS: DailyPaperSections = {
  mcq: { papers: 0, got: 0, total: 50, year: '2024' },
  structured: { papers: 0, got: 0, total: 40, year: '2024' },
  essay: { papers: 0, got: 0, total: 60, year: '2024' },
};

const LiveClockBadge: React.FC<{ clockFormat?: '12h' | '24h'; showSeconds?: boolean }> = ({
  clockFormat = '12h',
  showSeconds = true,
}) => {
  const { lang } = useI18n();
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    let id: number | null = null;
    const start = () => {
      if (id === null && !document.hidden) {
        id = window.setInterval(() => setNowMs(Date.now()), showSeconds ? 1000 : 10000);
      }
    };
    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const onVis = () => {
      if (document.hidden) stop();
      else {
        setNowMs(Date.now());
        start();
      }
    };
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [showSeconds]);

  const nowDate = new Date(nowMs);
  const hh24 = nowDate.getHours();
  const mm = String(nowDate.getMinutes()).padStart(2, '0');
  const ss = String(nowDate.getSeconds()).padStart(2, '0');
  const formattedClock =
    clockFormat === '24h'
      ? `${String(hh24).padStart(2, '0')}:${mm}${showSeconds ? `:${ss}` : ''}`
      : lang === 'si'
        ? `${hh24 >= 12 ? 'ප.ව.' : 'පෙ.ව.'} ${String(hh24 % 12 || 12).padStart(2, '0')}:${mm}${showSeconds ? `:${ss}` : ''}`
        : `${String(hh24 % 12 || 12).padStart(2, '0')}:${mm}${showSeconds ? `:${ss}` : ''} ${hh24 >= 12 ? 'PM' : 'AM'}`;

  return (
    <span className="glass-panel inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
      <Clock className="accent-text h-3.5 w-3.5 shrink-0" />
      {formattedClock}
    </span>
  );
};

const BlockLiveCountdown: React.FC<{ block: ScheduleBlock; idealMin: number }> = ({
  block,
  idealMin,
}) => {
  const { lang } = useI18n();
  const isRunning = block.status === 'running';
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isRunning) return;
    setNowMs(Date.now());
    let id: number | null = null;
    const start = () => {
      if (id === null && !document.hidden) {
        id = window.setInterval(() => setNowMs(Date.now()), 1000);
      }
    };
    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const onVis = () => {
      if (document.hidden) stop();
      else {
        setNowMs(Date.now());
        start();
      }
    };
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isRunning, block.id, block.lastStartedAt, block.elapsedSec]);

  const liveSec = getBlockLiveSec(block, nowMs);
  const remSec = idealMin * 60 - liveSec;
  const isSi = lang === 'si';

  return (
    <span
      className={`font-mono font-medium tabular-nums ${
        block.cat === 'adaptive_buffer'
          ? 'text-emerald-600 dark:text-emerald-400'
          : isRunning
            ? 'accent-text'
            : 'text-amber-600 dark:text-amber-400'
      }`}
    >
      {block.cat === 'adaptive_buffer'
        ? isRunning
          ? isSi ? 'විවේක ගණනය' : 'Break Countdown'
          : isSi ? 'විවේකය විරාමගතයි' : 'Break Paused'
        : isRunning
          ? isSi ? 'ගණනය වෙමින්' : 'Countdown'
          : isSi ? 'විරාමගතයි' : 'Paused'}{' '}
      ·{' '}
      {remSec >= 0
        ? isSi
          ? `ඉතිරි ${formatHms(remSec)}`
          : `${formatHms(remSec)} left`
        : isSi
          ? `අතිරේක +${formatHms(-remSec)}`
          : `+${formatHms(-remSec)} overtime`}{' '}
      <span className="text-slate-500 dark:text-slate-400">
        ({isSi ? `ගතවූ ${formatHms(liveSec)}` : `${formatHms(liveSec)} elapsed`})
      </span>
    </span>
  );
};

const BlockDoneButton: React.FC<{
  block: ScheduleBlock;
  onDone: () => void;
}> = ({ block, onDone }) => {
  const { lang } = useI18n();
  const minReqSec = getMinCompleteSec(block);
  const isRunning = block.status === 'running';
  const [nowMs, setNowMs] = useState(() => Date.now());
  const canCompleteHonest = getBlockLiveSec(block, nowMs) >= minReqSec;

  useEffect(() => {
    if (!isRunning || canCompleteHonest) return;
    setNowMs(Date.now());
    let id: number | null = null;
    const start = () => {
      if (id === null && !document.hidden) {
        id = window.setInterval(() => setNowMs(Date.now()), 1000);
      }
    };
    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const onVis = () => {
      if (document.hidden) stop();
      else {
        setNowMs(Date.now());
        start();
      }
    };
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isRunning, canCompleteHonest, block.id, block.lastStartedAt, block.elapsedSec]);

  const minReq = Math.ceil(minReqSec / 60);
  const isSi = lang === 'si';

  return (
    <button
      type="button"
      onClick={onDone}
      title={
        block.cat === 'adaptive_buffer'
          ? isSi ? 'සක්‍රීය විවේකය අවසන් කර කාලසටහන යළි අරඹන්න' : 'End active break and resume schedule'
          : canCompleteHonest
            ? isSi ? 'සැසිය සම්පූර්ණ කළ ලෙස සලකුණු කරන්න' : 'Mark block completed'
            : isSi
              ? `පළමුව අවම වශයෙන් මිනිත්තු ${minReq} ක් ධාවනය කරන්න (ඉක්මන් අවසන් කිරීමේ දඩය ලකුණු -${PENALTY_EARLY_SPAM})`
              : `Run timer at least ${minReq}m first (early spam costs -${PENALTY_EARLY_SPAM} XP)`
      }
      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
        canCompleteHonest
          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
          : 'glass-subtle text-slate-600 hover:brightness-110 dark:text-slate-300'
      }`}
    >
      <Check className="h-3.5 w-3.5" />
      {block.cat === 'adaptive_buffer'
        ? isSi ? 'විවේකය නිමයි' : 'End Break'
        : canCompleteHonest
          ? isSi ? 'අවසන්' : 'Done'
          : isSi ? `අවසන් (${minReq}මි අවශ්‍යයි)` : `Done (${minReq}m req)`}
    </button>
  );
};

const BreakLiveLeftText: React.FC<{ block: ScheduleBlock }> = ({ block }) => {
  const { lang } = useI18n();
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    let id: number | null = null;
    const start = () => {
      if (id === null && !document.hidden) {
        id = window.setInterval(() => setNowMs(Date.now()), 1000);
      }
    };
    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const onVis = () => {
      if (document.hidden) stop();
      else {
        setNowMs(Date.now());
        start();
      }
    };
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [block.id, block.brkEndAt]);

  return (
    <span className="font-semibold">
      {lang === 'si'
        ? `ඉතිරි ${formatHms(getBreakRemainingSec(block, nowMs))}`
        : `${formatHms(getBreakRemainingSec(block, nowMs))} left`}
    </span>
  );
};

export const PlannerView: React.FC<PlannerViewProps> = ({
  db,
  plan,
  selectedDate,
  appearance,
  onSelectDate,
  onSetTrack,
  onSetIntensity,
  onSetFocus,
  onSetBreakLen,
  onSetHardcoreHours,
  onTakeBreak,
  onSkipBreak,
  onPackNow,
  onResetDayPlan,
  onRolloverOverflow,
  onToggleSound,
  onBlockAction,
  onToggleUnitTheory,
  onOpenUnitMarks,
  onUpdateDayLog,
  onSyncPaperSectionToUnit,
  onDeleteCampaign,
  onOpenAddModal,
  onOpenSetupModal,
  onOpenWizard,
  onReorderToSlot,
  onSetSleepCutoff,
  onSetBlockDuration,
  onExportIcs,
  onUpdateCoachGoals,
  onAddStrengthTarget,
  onLogStrengthProgress,
  onDeleteStrengthTarget,
  onLogSleepNight,
  onRunWeeklyReview,
  onApplyFeasibilityFix,
  onUndoCoachReplan,
  onVerifyTheoryRetrieval,
  onClaimRecoveryQuest,
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const minUnit = isSi ? 'මි' : 'm';
  const hrUnit = isSi ? 'පැ' : 'h';
  const xpLabel = isSi ? 'ලකුණු' : 'XP';
  const [confirmMissId, setConfirmMissId] = useState<string | null>(null);
  const [confirmUnlockId, setConfirmUnlockId] = useState<string | null>(null);
  const [expandedVtId, setExpandedVtId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [previewIds, setPreviewIds] = useState<string[] | null>(null);
  const [showBreakPicker, setShowBreakPicker] = useState(false);
  const [customBreakMin, setCustomBreakMin] = useState(15);
  const [showCoachPanel, setShowCoachPanel] = useState(true);
  const [showAddStrength, setShowAddStrength] = useState(false);
  const [strengthTitle, setStrengthTitle] = useState('');
  const [strengthUnit, setStrengthUnit] = useState('kg');
  const [strengthCurrent, setStrengthCurrent] = useState('0');
  const [strengthGoal, setStrengthGoal] = useState('10');
  const [strengthTargetDate, setStrengthTargetDate] = useState(() => addDays(getTodayKey(), 60));
  const [strengthInputMap, setStrengthInputMap] = useState<Record<string, string>>({});
  const [weightDraft, setWeightDraft] = useState<RunwayWeights>(() =>
    normalizeRunwayWeights(db.routineBlueprint?.runwayWeights)
  );
  const [retrievalDrafts, setRetrievalDrafts] = useState<Record<string, string>>({});
  const [paperGateBlock, setPaperGateBlock] = useState<ScheduleBlock | null>(null);
  const [paperGot, setPaperGot] = useState('');
  const [paperTotal, setPaperTotal] = useState('100');
  const [paperUnitId, setPaperUnitId] = useState('');
  const [paperMistakeReason, setPaperMistakeReason] = useState('');
  const [paperFixRule, setPaperFixRule] = useState('');
  const [paperRootCause, setPaperRootCause] = useState<MistakeRootCause | ''>('');
  const [paperGateErr, setPaperGateErr] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'day' | 'week'>(() => {
    const saved = readSessionJSON<{ viewMode?: 'day' | 'week' }>('tantra_planner_ui_v1', {});
    return saved.viewMode === 'week' ? 'week' : 'day';
  });
  useEffect(() => {
    writeSessionJSON('tantra_planner_ui_v1', { viewMode });
  }, [viewMode]);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [expandedWhyId, setExpandedWhyId] = useState<string | null>(null);
  const [customDurInput, setCustomDurInput] = useState<string>('');
  const [theoryGateBlock, setTheoryGateBlock] = useState<ScheduleBlock | null>(null);
  const [theoryGateMode, setTheoryGateMode] = useState<'summary' | 'fsrs'>('summary');
  const [theorySummaryText, setTheorySummaryText] = useState('');
  const [fsrsFront, setFsrsFront] = useState('');
  const [fsrsBack, setFsrsBack] = useState('');
  const [theoryGateErr, setTheoryGateErr] = useState<string | null>(null);
  const [fitnessGateOpen, setFitnessGateOpen] = useState(false);
  const [fitDeficit, setFitDeficit] = useState(true);
  const [fitProtein, setFitProtein] = useState('110');
  const [fitWeight, setFitWeight] = useState('68');
  const [fitOverload, setFitOverload] = useState(true);
  const [breakPopoverPos, setBreakPopoverPos] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  const breakPickerRef = useRef<HTMLDivElement | null>(null);
  const breakBtnRef = useRef<HTMLButtonElement | null>(null);
  const breakPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setWeightDraft(normalizeRunwayWeights(db.routineBlueprint?.runwayWeights));
  }, [
    db.routineBlueprint?.runwayWeights?.learn,
    db.routineBlueprint?.runwayWeights?.practice,
    db.routineBlueprint?.runwayWeights?.simulation,
    db.routineBlueprint?.runwayWeights?.taper,
  ]);

  useEffect(() => {
    if (!showBreakPicker) return;
    const updatePos = () => {
      const btn = breakBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const popWidth = 288;
      const left = clamp(rect.right - popWidth, 12, window.innerWidth - popWidth - 12);
      const top = Math.min(window.innerHeight - 260, rect.bottom + 8);
      setBreakPopoverPos({ top, left });
    };
    updatePos();
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        !breakPickerRef.current?.contains(target) &&
        !breakPopoverRef.current?.contains(target)
      ) {
        setShowBreakPicker(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowBreakPicker(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [showBreakPicker]);

  useEffect(() => {
    if (!openMenuId) return;
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-block-menu="true"]')) return;
      setOpenMenuId(null);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onEsc);
    };
  }, [openMenuId]);

  const today = getTodayKey();
  const isToday = selectedDate === today;
  const nowMin = getNowMinutes(today);
  const day = db.days[selectedDate];
  const track: TrackType = day?.track || 'home';
  const blocks: ScheduleBlock[] = day?.[track] || [];
  const intensity = getEffectiveIntensity(day, db);
  const focus = getEffectiveFocus(day, db);
  const breakMin = getEffectiveBreakMin(day, db, plan);
  const capInfo = getDayCapacityInfo(selectedDate, day, db, plan);
  const prefSleep = getPreferredSleepCutoff(day, db);
  const warnings = computeDayWarnings(selectedDate, db, plan, lang);
  const stats = computeStats(db, plan);
  const breakdown = computeDaySubjectBreakdown(day, plan);

  const vtDoneCount = Object.values(db.days || {})
    .flatMap((d) => [...(d.class || []), ...(d.home || [])])
    .filter((b) => b.cat === 'vtaper' && b.status === 'completed' && getBlockEffectiveSec(b) >= 900)
    .length;
  const activeVtStage =
    plan.vtaper.length > 0
      ? plan.vtaper[Math.min(plan.vtaper.length - 1, Math.floor(vtDoneCount / 4))] || plan.vtaper[0]
      : undefined;

  const dayStudySec = blocks
    .filter((b) => b.status === 'completed' || b.status === 'running' || b.status === 'paused')
    .filter((b) => b.cat !== 'vtaper')
    .reduce((acc, b) => acc + getBlockEffectiveSec(b), 0);

  const activeCampaigns = (db.examCampaigns || []).filter((c) => c.targetDate >= today);
  const springTransition = useMemo(
    () => getSpringForLevel(appearance.animations),
    [appearance.animations]
  );

  useEffect(() => {
    setDraggedId(null);
    setPreviewIds(null);
  }, [selectedDate, track]);

  const clockFmt = appearance.clockFormat || '12h';
  const showClockSec = appearance.showClockSeconds !== false;
  const visualStyle = appearance.interfaceStyle || 'notebook_sheet';
  const isBentoTelemetry = visualStyle === 'bento_telemetry';
  const isNotebookSheet = visualStyle === 'notebook_sheet';
  const isSwissEditorial = visualStyle === 'swiss_editorial';
  const trainingEnabled = isTrainingEnabled(db);
  const trainingShortLabel = getTrainingShortLabel(db, lang);
  const hasSetup = Boolean(db.academicProfile?.setupCompleted);
  const eduLevel = db.academicProfile?.educationLevel || 'al';
  const isTraditionalPaperTrack = eduLevel === 'al' || eduLevel === 'ol';

  const triggerBlockDone = (b: ScheduleBlock) => {
    if (getBlockLiveSec(b) < getMinCompleteSec(b)) {
      onBlockAction(b.id, 'done');
      return;
    }
    if (isPaperBlock(b, plan)) {
      setPaperGateBlock(b);
      setPaperGot('');
      setPaperTotal('100');
      setPaperUnitId(b.unit || '');
      setPaperMistakeReason('');
      setPaperFixRule('');
      setPaperRootCause('');
      setPaperGateErr(null);
      return;
    }
    if (/_theory$/.test(b.cat)) {
      setTheoryGateBlock(b);
      setTheoryGateMode('summary');
      setTheorySummaryText('');
      setFsrsFront('');
      setFsrsBack('');
      setTheoryGateErr(null);
      return;
    }
    const ok = onBlockAction(b.id, 'done');
    if (b.cat === 'vtaper' && ok !== false) {
      const w =
        day?.fitnessLog?.weightKg ||
        day?.bodyCheckIn?.weightKg ||
        db.userProfile?.bodyWeightKg ||
        68;
      setFitDeficit(
        day?.fitnessLog?.calorieDeficitHit ?? day?.bodyCheckIn?.calorieDeficitHit ?? true
      );
      setFitProtein(
        String(
          day?.fitnessLog?.proteinGrams ??
            day?.bodyCheckIn?.proteinGrams ??
            Math.round(1.6 * w)
        )
      );
      setFitWeight(String(w));
      setFitOverload(
        day?.fitnessLog?.overloadBeatLast ?? day?.bodyCheckIn?.overloadBeatLast ?? true
      );
      setFitnessGateOpen(true);
    }
  };
  const adaptiveInsights = useMemo(() => computeAdaptiveInsights(db, plan, lang), [db, plan, lang]);
  const modelWeek = useMemo(() => allocateModelWeek(db, plan, selectedDate), [db, plan, selectedDate]);
  const behavioralInsights = useMemo(() => computeBehavioralAnalytics(db, plan), [db, plan]);
  const runway = useMemo(() => computeRunwayPlanForDb(db, plan), [db, plan]);
  const feasibility = useMemo(() => evaluateCoachFeasibility(db, plan), [db, plan]);
  const sleepStats = useMemo(() => computeSleepConsistency(db, today), [db, today]);
  const weeklySprint = useMemo(() => computeWeeklySprintStats(db, plan, today), [db, plan, today]);
  const bodyCheckInEval = useMemo(() => evaluateBodyCheckIn(day?.bodyCheckIn), [day?.bodyCheckIn]);
  const topicWhyByUnit = useMemo(
    () => new Map((adaptiveInsights.topicRanks || []).map((t) => [t.unitId, t])),
    [adaptiveInsights.topicRanks]
  );
  const dueFsrsCards = useMemo(() => {
    const nowMs = Date.now();
    return (db.fsrsCards || [])
      .filter((c) => c.dueAt <= nowMs)
      .sort((a, b) => a.dueAt - b.dueAt);
  }, [db.fsrsCards]);
  const recentClassConsolidations = useMemo(() => {
    const windowDays = [selectedDate, addDays(selectedDate, -1), addDays(selectedDate, -2)];
    const seen = new Set<string>();
    const items: Array<{ dayKey: string; block: ScheduleBlock }> = [];
    for (const dk of windowDays) {
      const rec = db.days[dk];
      if (!rec) continue;
      const list = [...(rec.class || []), ...(rec.home || [])];
      for (const blk of list) {
        if (blk.cat !== 'class_session') continue;
        const key = `${dk}:${blk.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({ dayKey: dk, block: blk });
      }
    }
    return items.slice(0, 4);
  }, [db.days, selectedDate]);
  const levelShortLabel = !hasSetup
    ? isSi ? 'සැකසුම අවශ්‍යයි' : 'Setup Required'
    : eduLevel === 'ol'
      ? isSi ? 'සා.පෙළ' : 'O/L'
      : eduLevel === 'al'
        ? isSi ? 'උ.පෙළ' : 'A/L'
        : eduLevel === 'university'
          ? isSi ? 'විශ්වවිද්‍යාල' : 'Semester'
          : eduLevel === 'phd'
            ? isSi ? 'පර්යේෂණ' : 'Research'
            : isSi ? 'සැලැස්ම' : 'Plan';

  const academicScopeLabel = useMemo(() => {
    if (!hasSetup && plan.units.length === 0) {
      return isSi ? 'වැඩබිම සකසන්න / ගොනු ආයාත කරන්න' : 'Setup / Import Files';
    }
    const rawSubjs = db.academicProfile?.subjects?.length
      ? db.academicProfile.subjects.map((s) => (s === 'combined_maths' ? 'maths' : s))
      : activeExamSubjectsFromPlan(plan);
    const labels = rawSubjs.slice(0, 3).map((s) => {
      if (s === 'maths') {
        return db.academicProfile?.mathsPart === 'pure'
          ? isSi ? 'ශුද්ධ ගණිතය' : 'Pure'
          : db.academicProfile?.mathsPart === 'applied'
            ? isSi ? 'ව්‍යවහාරික ගණිතය' : 'Applied'
            : isSi ? 'ගණිතය' : 'Maths';
      }
      return getSubjectLabelI18n(s, lang, getSubjectDisplayName(s, db));
    });
    const extra = rawSubjs.length > 3 ? ` +${rawSubjs.length - 3}` : '';
    return `${levelShortLabel} · ${labels.join(' · ') || (isSi ? 'අභිරුචි සැලැස්ම' : 'Custom Plan')}${extra}`;
  }, [db, plan, hasSetup, levelShortLabel, isSi, lang]);

  function activeExamSubjectsFromPlan(p: PlanConfig): string[] {
    return getActiveExamSubjects(db, p);
  }

  const displayBlocks = useMemo(() => {
    const ordered =
      !draggedId || !previewIds
        ? blocks
        : (() => {
            const byId = new Map(blocks.map((b) => [b.id, b]));
            const picked = previewIds
              .map((id) => byId.get(id))
              .filter((b): b is ScheduleBlock => Boolean(b));
            const missing = blocks.filter((b) => !previewIds.includes(b.id));
            return [...picked, ...missing];
          })();
    if (appearance.hideCompletedBlocks && !draggedId) {
      return ordered.filter((b) => b.status !== 'completed');
    }
    return ordered;
  }, [blocks, draggedId, previewIds, appearance.hideCompletedBlocks]);

  const hiddenCompletedCount = appearance.hideCompletedBlocks
    ? blocks.filter((b) => b.status === 'completed').length
    : 0;

  const runningBlock = blocks.find((b) => b.status === 'running');
  const pausedBlock = blocks.find((b) => b.status === 'paused');
  const nextPendingBlock = blocks.find((b) => b.status === 'pending');
  const recBlock = isToday ? runningBlock || pausedBlock || nextPendingBlock : undefined;

  const configuredYears = useMemo(() => getConfiguredPaperYears(db), [db]);
  const defaultPaperYear = String(configuredYears[0] || 2025);

  const paperSections: DailyPaperSections = {
    mcq: { ...DEFAULT_PAPER_SECTIONS.mcq, year: defaultPaperYear, ...(day?.paperSections?.mcq || {}) },
    structured: { ...DEFAULT_PAPER_SECTIONS.structured, year: defaultPaperYear, ...(day?.paperSections?.structured || {}) },
    essay: { ...DEFAULT_PAPER_SECTIONS.essay, year: defaultPaperYear, ...(day?.paperSections?.essay || {}) },
  };

  const updatePaperSection = (
    key: 'mcq' | 'structured' | 'essay',
    patch: Partial<PaperSectionLog>
  ) => {
    onUpdateDayLog({
      paperSections: {
        ...paperSections,
        [key]: {
          ...paperSections[key],
          ...patch,
        },
      },
    });
  };

  const parsedSelDate = parseDateKey(selectedDate);
  const weekdayLabel = `${getDayNameI18n(parsedSelDate.getDay(), lang, true)}, ${getMonthNameI18n(parsedSelDate.getMonth(), lang)} ${parsedSelDate.getDate()}`;

  const targetDateForCountdown = (db.routineBlueprint?.targetExamDate || plan.meta.examDate || '').trim();
  const hasTargetCountdown = /^\d{4}-\d{2}-\d{2}$/.test(targetDateForCountdown);
  const rawDaysToAl = hasTargetCountdown ? diffDays(today, targetDateForCountdown) : null;
  const examSittingYear =
    db.routineBlueprint?.examYear ||
    (hasTargetCountdown ? Number(targetDateForCountdown.slice(0, 4)) : '') ||
    '';

  const activeExamSubjects = useMemo(() => getActiveExamSubjects(db, plan), [db, plan]);
  const allActiveSubjs = useMemo(() => getAllActiveSubjects(db, plan), [db, plan]);
  const scopedLinkUnits = useMemo(() => {
    const part = db.academicProfile?.mathsPart || 'all';
    return plan.units.filter((u) => {
      const normSubj = normalizeSubjectId(u.subject);
      if (!activeExamSubjects.includes(normSubj)) return false;
      if (normSubj === 'maths' && part !== 'all' && u.part !== part) return false;
      return true;
    });
  }, [plan.units, activeExamSubjects, db.academicProfile?.mathsPart]);

  const pillarRows: Array<[string, number, string]> = useMemo(() => {
    const rows: Array<[string, number, string]> = [];
    const seenCanonIdx = new Map<string, number>();
    const thTag = isSi ? 'සි' : 'th';
    const prTag = isSi ? 'ප්‍ර' : 'pr';
    const addCanonicalRow = (keyId: string, label: string, mins: number, detail: string) => {
      const key = keyId.toLowerCase();
      const existingIdx = seenCanonIdx.get(key);
      if (existingIdx !== undefined) {
        const prevMin = rows[existingIdx][1];
        rows[existingIdx] = [rows[existingIdx][0], prevMin + mins, `${prevMin + mins}${minUnit}`];
        return;
      }
      seenCanonIdx.set(key, rows.length);
      rows.push([label, mins, detail]);
    };

    if (activeExamSubjects.includes('maths')) {
      addCanonicalRow(
        'maths',
        isSi ? 'සංයුක්ත ගණිතය' : 'Maths',
        breakdown.mT + breakdown.mP,
        `${breakdown.mT}${minUnit} ${thTag} · ${breakdown.mP}${minUnit} ${prTag}`
      );
    }
    if (activeExamSubjects.includes('physics')) {
      addCanonicalRow(
        'physics',
        isSi ? 'භෞතික විද්‍යාව' : 'Physics',
        breakdown.pT + breakdown.pP,
        `${breakdown.pT}${minUnit} ${thTag} · ${breakdown.pP}${minUnit} ${prTag}`
      );
    }
    if (activeExamSubjects.includes('chemistry')) {
      addCanonicalRow(
        'chemistry',
        isSi ? 'රසායන විද්‍යාව' : 'Chemistry',
        breakdown.cT + breakdown.cP,
        `${breakdown.cT}${minUnit} ${thTag} · ${breakdown.cP}${minUnit} ${prTag}`
      );
    }

    for (const [cName, cMin] of Object.entries(breakdown.customSubjectTotals || {})) {
      const canon = canonicalizeSubjectName(cName, db);
      addCanonicalRow(normalizeSubjectId(canon), getSubjectLabelI18n(canon, lang, canon), cMin, `${cMin}${minUnit}`);
    }
    for (const s of allActiveSubjs) {
      if ((s === 'maths' || s === 'physics' || s === 'chemistry') && activeExamSubjects.includes(s)) {
        continue;
      }
      const disp = getSubjectDisplayName(s, db);
      addCanonicalRow(normalizeSubjectId(s), getSubjectLabelI18n(s, lang, disp), 0, `0${minUnit}`);
    }

    if (trainingEnabled || breakdown.vM > 0) {
      rows.push([trainingShortLabel, breakdown.vM, `${breakdown.vM}${minUnit}`]);
    }
    if ((db.routineBlueprint?.hobbies?.length || 0) > 0 || breakdown.hobbyM > 0) {
      rows.push([isSi ? 'විනෝදාංශ' : 'Hobbies', breakdown.hobbyM, `${breakdown.hobbyM}${minUnit}`]);
    }
    if (breakdown.classM > 0) {
      rows.push([isSi ? 'පාසල් / පන්ති' : 'School / Classes', breakdown.classM, `${breakdown.classM}${minUnit}`]);
    }
    if (breakdown.otherM > 0 || rows.length < 3) {
      rows.push([isSi ? 'මතක පුහුණුව / අධ්‍යයනය' : 'Recall / Study', breakdown.otherM, `${breakdown.otherM}${minUnit}`]);
    }
    return rows;
  }, [activeExamSubjects, allActiveSubjs, breakdown, db, trainingEnabled, trainingShortLabel, isSi, lang, minUnit]);

  const sectionMeta: Array<{
    key: 'mcq' | 'structured' | 'essay';
    title: string;
    defaultTotal: number;
  }> = [
    { key: 'mcq', title: isSi ? 'බහුවරණ කොටස' : 'MCQ Paper Block', defaultTotal: 50 },
    { key: 'structured', title: isSi ? 'ව්‍යුහගත රචනා කොටස' : 'Structured Essay Block', defaultTotal: 40 },
    { key: 'essay', title: isSi ? 'රචනා කොටස' : 'Essay Paper Block', defaultTotal: 60 },
  ];

  return (
    <div className={isSwissEditorial ? 'space-y-8' : 'space-y-6'}>
      {/* Compact Gamified Status & KPI Strip (Magic UI MagicCard + NumberTicker + Circular Gauge) */}
      {appearance.showKpiStrip !== false && (
      <MagicCard className="rounded-2xl">
      <section className="grid grid-cols-1 divide-y divide-slate-200/60 dark:divide-white/10 sm:grid-cols-2 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
        <div className="min-w-0 p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate" title={getRankLabelI18n(stats.rank, lang)}>
              {isSi ? `මට්ටම ${stats.level}/${stats.maxLevel}` : `Lv ${stats.level}/${stats.maxLevel}`} · {getRankLabelI18n(stats.rank, lang)}
            </span>
            {stats.xpPenalty > 0 && (
              <span className="font-mono text-[11px] tabular-nums text-rose-500 dark:text-rose-400 shrink-0">
                -{stats.xpPenalty.toLocaleString()}
              </span>
            )}
          </div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            <NumberTicker value={stats.xp} /> {xpLabel}
          </div>
          {isBentoTelemetry ? (
            <div
              className="mt-2 flex items-center gap-[3px]"
              aria-hidden="true"
            >
              {Array.from({ length: 24 }, (_, idx) => {
                const filled = idx < Math.round((stats.lvlPct / 100) * 24);
                return (
                  <span
                    key={idx}
                    className={`h-3.5 flex-1 rounded-[1px] transition-colors ${
                      filled ? 'bg-[var(--accent-primary)]' : 'bg-slate-300/60 dark:bg-white/12'
                    }`}
                  />
                );
              })}
            </div>
          ) : (
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${stats.lvlPct}%`, backgroundColor: 'var(--accent-primary)' }}
              />
            </div>
          )}
          <div className="mt-1 font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
            {isSi
              ? `${Math.round(stats.xpGainMult * 100)}% ලකුණු ඵලදාව · ${stats.penaltyMult.toFixed(2)}× දඩ`
              : `${Math.round(stats.xpGainMult * 100)}% XP yield · ${stats.penaltyMult.toFixed(2)}x pen`}
          </div>
        </div>

        <div className="min-w-0 p-4">
          <div className="muted-xs">
            {isSi ? 'අඛණ්ඩතාව හා සංයෝජනය' : 'Consistency & Combo'}
          </div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {isSi ? (
              <>දින <NumberTicker value={stats.streak} /> · {stats.combo}×</>
            ) : (
              <><NumberTicker value={stats.streak} />d streak · {stats.combo}x</>
            )}
          </div>
          <div className="muted-xs mt-1">
            {stats.lockedCount > 0 ? (
              <span className="font-medium text-rose-600 dark:text-rose-400">
                {isSi
                  ? `අගුළු දැමූ ${stats.lockedCount} (මුදාගැනීමට ලකුණු ${TRADE_COST.toLocaleString()})`
                  : `${stats.lockedCount} locked (${TRADE_COST.toLocaleString()} XP unlock)`}
              </span>
            ) : (
              isSi ? 'අගුළු දැමූ සැසි නැත' : 'Zero locked blocks'
            )}
          </div>
        </div>

        <div className="flex min-w-0 items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <div className="muted-xs">
              {isSi ? 'සිද්ධාන්ත ආවරණය' : 'Theory Coverage'}
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              <NumberTicker value={stats.theoryCount} /> / {stats.totalUnits}
            </div>
            <div className="mt-1 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {isSi
                ? `අවශ්‍ය වේගය: සතියට ${stats.thPaceWeek}`
                : `Pace needed: ${stats.thPaceWeek}/wk`}
            </div>
          </div>
          <AnimatedCircularProgressBar
            value={Math.round((stats.theoryCount / Math.max(1, stats.totalUnits)) * 100)}
            size={44}
            strokeWidth={9}
            className="shrink-0 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex min-w-0 items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <div className="muted-xs">
              {stats.paperGoal}{' '}
              {isTraditionalPaperTrack
                ? isSi ? 'පසුගිය ප්‍රශ්න පත්‍ර' : 'Past Papers'
                : isSi ? 'ඉලක්ක සැසි' : 'Target Sessions'}
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              <NumberTicker value={stats.eqPapers} /> / {stats.paperGoal}
            </div>
            <div className="mt-1 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {isSi
                ? `${stats.paperPct}% · සතියට ${stats.papPaceWeek} අවශ්‍යයි`
                : `${stats.paperPct}% · ${stats.papPaceWeek}/wk needed`}
            </div>
          </div>
          <AnimatedCircularProgressBar
            value={Math.min(100, Math.round(stats.paperPct))}
            size={44}
            strokeWidth={9}
            className="shrink-0 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex min-w-0 items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="truncate">
                {levelShortLabel}
                {examSittingYear ? ` ${examSittingYear}` : ''} {isSi ? 'සූදානම' : 'Readiness'}
              </span>
              <span className="accent-text font-mono shrink-0">
                {isSi ? `+${stats.xpAlJump}%` : `+${stats.xpAlJump}% XP`}
              </span>
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {rawDaysToAl === null ? (
                <button
                  type="button"
                  onClick={onOpenSetupModal}
                  className="text-slate-500 hover:underline dark:text-slate-400"
                >
                  —
                </button>
              ) : rawDaysToAl < 0 ? (
                <button
                  type="button"
                  onClick={onOpenSetupModal}
                  className="text-amber-600 hover:underline dark:text-amber-400"
                  title={
                    isSi
                      ? `ඉලක්ක දිනය (${targetDateForCountdown}) පසු වී ඇත — ඊළඟ විභාග දිනය සකසන්න`
                      : `Target date (${targetDateForCountdown}) passed — click to set your next sitting`
                  }
                >
                  {isSi ? 'දිනය පසු විය' : 'Date Passed'}
                </button>
              ) : (
                isSi ? `දින ${rawDaysToAl} ක්` : `${rawDaysToAl}d left`
              )}
            </div>
            <div className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 truncate">
              {trainingEnabled
                ? isSi
                  ? `${trainingShortLabel} ${stats.vt}% · වාර ${stats.term}%`
                  : `${trainingShortLabel} ${stats.vt}% · Term ${stats.term}%`
                : isSi
                  ? `වාර / ඇගයීම් ${stats.term}%`
                  : `Term / Eval ${stats.term}%`}
            </div>
          </div>
          <AnimatedCircularProgressBar
            value={stats.al}
            size={48}
            strokeWidth={9}
            className="shrink-0 text-slate-900 dark:text-slate-100"
          />
        </div>
      </section>

      {/* 7-Day Capped Sprint & Earned Recovery Quests */}
      <div className="flex flex-col gap-2 border-t border-slate-200/60 px-4 py-2.5 text-xs dark:border-white/10 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
            <Flame className="accent-text h-3.5 w-3.5 shrink-0" />
            {isSi ? 'දින 7 වේග සීමාව' : '7-Day Sprint Cap'}
          </span>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
            {isSi
              ? `දින ${weeklySprint.sprintDay}/7 · වේග සැසි ${weeklySprint.completedSprints}`
              : `Sprint Day ${weeklySprint.sprintDay}/7 · ${weeklySprint.completedSprints} sprints`}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
            {weeklySprint.earnedXp.toLocaleString()} / {weeklySprint.capXp.toLocaleString()} {xpLabel} ({weeklySprint.pct}%)
          </span>
          {isBentoTelemetry ? (
            <div className="flex items-center gap-[2px]" aria-hidden="true">
              {Array.from({ length: 20 }, (_, idx) => {
                const filled = idx < Math.round((weeklySprint.pct / 100) * 20);
                return (
                  <span
                    key={idx}
                    className={`h-3 w-[2.5px] rounded-[1px] transition-colors ${
                      filled ? 'bg-[var(--accent-primary)]' : 'bg-slate-300/60 dark:bg-white/12'
                    }`}
                  />
                );
              })}
            </div>
          ) : (
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${weeklySprint.pct}%`, backgroundColor: 'var(--accent-primary)' }}
              />
            </div>
          )}
          {weeklySprint.capped && (
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
              {isSi ? 'සීමාව සම්පූර්ණයි' : 'Capped'}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {isSi ? 'ප්‍රතිසාධන මෙහෙයුම්:' : 'Recovery Quests:'}
          </span>
          {weeklySprint.quests.map((q) => (
            <button
              key={q.id}
              type="button"
              disabled={!q.unlocked || q.claimed || !onClaimRecoveryQuest}
              onClick={() => onClaimRecoveryQuest?.(q.id)}
              title={
                q.claimed
                  ? isSi ? 'දැනටමත් ලබාගෙන ඇත' : 'Already claimed'
                  : q.unlocked
                    ? isSi ? `දඩ ලකුණු ${q.rewardXp} ක් ආපසු ලබාගන්න` : `Claim +${q.rewardXp} XP penalty relief`
                    : isSi ? `සම්පූර්ණ වීමට ${q.progress}/${q.target}` : `Progress ${q.progress}/${q.target}`
              }
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-mono text-[10px] font-semibold transition ${
                q.claimed
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : q.unlocked
                    ? 'accent-btn hover:brightness-110'
                    : 'glass-subtle text-slate-500 dark:text-slate-400 opacity-75'
              }`}
            >
              <ShieldCheck className="h-3 w-3 shrink-0" />
              <span>{isSi ? q.titleSi : q.titleEn}</span>
              <span>
                ({q.progress}/{q.target}) · {q.claimed ? (isSi ? 'ලැබුණි' : 'Claimed') : `+${q.rewardXp}`}
              </span>
            </button>
          ))}
        </div>
      </div>
      </MagicCard>
      )}

      {/* Guided Task Assistant & Quick Deterministic Control Panel */}
      <section className="glass-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ShimmerButton
            type="button"
            onClick={() => onOpenWizard('choose')}
          >
            <ListChecks className="h-4 w-4" />
            {isSi ? 'මඟපෙන්වන කාර්යය අරඹන්න' : 'Start Guided Task'}
          </ShimmerButton>
          <button
            type="button"
            onClick={onOpenSetupModal}
            className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap shrink-0"
            title={isSi ? 'අධ්‍යයන මට්ටම, විෂය ධාරාව සහ විෂයයන් වෙනස් කරන්න' : 'Change Academic Level, Stream & Subjects'}
          >
            <GraduationCap className="accent-text h-3.5 w-3.5" />
            <span>{academicScopeLabel}</span>
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-slate-200/60 pt-4 dark:border-white/10 xl:flex-row xl:items-center xl:justify-between">
          {/* Primary Planning Tracks (Single-elevation tonal segments, zero nested cards) */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Focus Mode Track */}
            <div
              role="group"
              aria-label={isSi ? 'අවධාන මාදිලිය' : 'Focus mode'}
              className="inline-flex min-h-8 flex-wrap items-center gap-0.5 rounded-lg bg-slate-900/[0.06] p-0.5 dark:bg-white/[0.06]"
            >
              {(
                [
                  ['deep_focus', isSi ? 'ගැඹුරු අවධානය' : 'Deep Focus'],
                  ['balanced', isSi ? 'සමතුලිත' : 'Balanced'],
                  ['theory', isSi ? 'සිද්ධාන්ත' : 'Theory'],
                  [
                    'paper',
                    isTraditionalPaperTrack
                      ? isSi ? `ප්‍රශ්න පත්‍ර ${stats.paperGoal}` : `${stats.paperGoal} Papers`
                      : isSi ? 'පුහුණුව' : 'Practice',
                  ],
                  ...(trainingEnabled ? [['workout', trainingShortLabel] as [FocusMode, string]] : []),
                ] as Array<[FocusMode, string]>
              ).map(([val, label]) => {
                const isActive = focus === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onSetFocus(val)}
                    className={`relative h-7 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId={appearance.animations === 'reduced' ? undefined : 'planner-focus-pill'}
                        transition={springTransition}
                        className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-white/15"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>

            <span className="hidden h-4 w-px bg-slate-200/80 dark:bg-white/10 sm:inline-block" aria-hidden="true" />

            {/* Intensity Mode Track */}
            <div
              role="group"
              aria-label={isSi ? 'තීව්‍රතා මාදිලිය' : 'Intensity mode'}
              className="inline-flex min-h-8 flex-wrap items-center gap-0.5 rounded-lg bg-slate-900/[0.06] p-0.5 dark:bg-white/[0.06]"
            >
              {(
                [
                  ['light', isSi ? 'සැහැල්ලු (25මි)' : 'Light · 25m'],
                  ['normal', isSi ? 'සාමාන්‍ය (15මි)' : 'Standard · 15m'],
                  ['hard', isSi ? 'දැඩි (5මි)' : 'Hardcore · 5m'],
                ] as Array<[IntensityMode, string]>
              ).map(([val, label]) => {
                const isActive = intensity === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onSetIntensity(val)}
                    className={`relative h-7 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? val === 'hard'
                          ? 'text-white'
                          : 'text-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId={appearance.animations === 'reduced' ? undefined : 'planner-intensity-pill'}
                        transition={springTransition}
                        className={`absolute inset-0 rounded-md shadow-xs ${
                          val === 'hard'
                            ? 'bg-rose-600'
                            : 'bg-white dark:bg-white/15'
                        }`}
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Break Duration, Sleep Target & Sound Cue Strip */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
            <div className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900/[0.06] px-1.5 py-0.5 dark:bg-white/[0.06]">
              <span className="px-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {isSi ? 'විවේකය' : 'Break'}
              </span>
              <div className="flex items-center gap-0.5">
                {[5, 10, 15, 20, 30].map((m) => {
                  const isActive = breakMin === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onSetBreakLen(m)}
                      className={`relative h-7 rounded-md px-2 font-mono text-xs tabular-nums whitespace-nowrap transition-colors ${
                        isActive
                          ? 'text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId={appearance.animations === 'reduced' ? undefined : 'planner-break-pill'}
                          transition={springTransition}
                          className="accent-btn absolute inset-0 rounded-md shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{m}{minUnit}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <AppSelect
              value={String(prefSleep)}
              onValueChange={(val) => onSetSleepCutoff(Number(val))}
              ariaLabel={isSi ? 'නින්ද' : 'Sleep'}
              prefix={isSi ? 'නින්ද' : 'Sleep'}
              variant="inline"
              size="sm"
              className="font-mono whitespace-nowrap"
              options={[1320, 1350, 1380, 1410, 1440, 1500, 1560, 1590, 1620, 1650, 1680].map((val) => ({
                value: String(val),
                label: formatClockTime(val, clockFmt, lang),
              }))}
            />

            <button
              type="button"
              onClick={onToggleSound}
              title={
                db.soundMuted
                  ? isSi ? 'ශබ්ද සංඥා සක්‍රීය කරන්න' : 'Unmute timer cues'
                  : isSi ? 'ශබ්ද සංඥා නිහඬ කරන්න' : 'Mute timer cues'
              }
              aria-label={db.soundMuted ? 'Unmute timer cues' : 'Mute timer cues'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900/[0.06] text-slate-600 transition-colors hover:bg-slate-900/[0.1] hover:text-slate-900 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/[0.12] dark:hover:text-white shrink-0"
            >
              {db.soundMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {focus === 'deep_focus' && adaptiveInsights.deepFocusAdaptiveNoteEn && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-slate-900/[0.03] px-3.5 py-2 text-xs text-slate-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
            <span>
              {isSi ? adaptiveInsights.deepFocusAdaptiveNoteSi : adaptiveInsights.deepFocusAdaptiveNoteEn}
            </span>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-800 dark:text-slate-100">
              {adaptiveInsights.deepFocusTargetMin ?? 420}m
            </span>
          </div>
        )}

        {/* Hardcore Daily Hours Slider (ONLY visible on Today when Hardcore Mode is active) */}
        {isToday && intensity === 'hard' && (() => {
          const sliderMax = Math.max(1, capInfo.maxFreeHours);
          const sliderVal = Math.max(
            1,
            Math.min(sliderMax, capInfo.hardcoreHours ?? Math.min(sliderMax, 8))
          );
          const scheduledHrs = (capInfo.scheduledFlexMin / 60).toFixed(1);
          return (
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {capInfo.cutoffPassed
                    ? isSi
                      ? `දැඩි මාදිලියේ අධ්‍යයන අයවැය (අද නින්ද සීමාව ${formatClockTime(capInfo.effectiveCutoff, clockFmt, lang)} පසු වී ඇත)`
                      : `Hardcore Mode Study Budget (Sleep cutoff ${formatClockTime(capInfo.effectiveCutoff, clockFmt, lang)} passed today)`
                    : isSi
                      ? `දැඩි මාදිලියේ අධ්‍යයන අයවැය (අද උපරිම 1${hrUnit} – ${sliderMax}${hrUnit})`
                      : `Hardcore Mode Study Budget (1h – ${sliderMax}h max available today)`}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  {capInfo.cutoffPassed
                    ? isSi
                      ? `ඔබේ වත්මන් වේලාව අද නින්ද සීමාව (${formatClockTime(capInfo.effectiveCutoff, clockFmt, lang)}) ඉක්මවා ඇත — රාත්‍රී අධ්‍යයනය සඳහා සීමාව වැඩි කරන්න හෝ හෙට දිනය සැලසුම් කරන්න · `
                      : `Your current clock is past today's ${formatClockTime(capInfo.effectiveCutoff, clockFmt, lang)} sleep target — raise Sleep target for late-night study or plan tomorrow · `
                    : isSi
                      ? 'මෙය සකස් කිරීමෙන් අද දින කාලසටහනේ සැසි ස්වයංක්‍රීයව ප්‍රසාරණය හෝ කෙටි වේ · '
                      : 'Adjusting this dynamically expands or trims blocks across today’s normal and exam-prep schedules · '}
                  <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                    {isSi ? `පැය ${scheduledHrs} සැලසුම් කර ඇත` : `${scheduledHrs}h scheduled`}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3 sm:w-80">
                <input
                  type="range"
                  min={1}
                  max={sliderMax}
                  step={1}
                  disabled={sliderMax <= 1}
                  value={sliderVal}
                  onChange={(e) => onSetHardcoreHours(Number(e.target.value))}
                  className="w-full cursor-pointer accent-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
                />
                <span className="w-14 text-right font-mono text-sm font-bold tabular-nums text-rose-700 dark:text-rose-300">
                  {sliderVal}{hrUnit}
                </span>
              </div>
            </div>
          );
        })()}
        {!isToday && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-300/50 bg-white/40 px-3.5 py-2 text-[11px] text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <span>
              {isSi
                ? `ඔබ ${selectedDate} දිනයේ සැලසුම නරඹමින් සිටී — මෙහි වෙනස්කම් අද දිනයට බල නොපායි.`
                : `Viewing ${selectedDate} — edits here stay scoped to this date without modifying today's workspace defaults.`}
            </span>
          </div>
        )}
      </section>

      {/* 1-Line Coach Replan Banner with Undo */}
      {db.lastCoachReplan && !db.lastCoachReplan.undone && (
        <section className="glass-panel flex flex-col gap-2.5 rounded-2xl border border-indigo-500/35 bg-indigo-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-2.5 text-xs font-medium text-slate-900 dark:text-slate-100">
            <RefreshCw className="accent-text h-4 w-4 shrink-0" />
            <span className="truncate" title={isSi ? db.lastCoachReplan.reasonSi : db.lastCoachReplan.reasonEn}>
              {isSi ? db.lastCoachReplan.reasonSi : db.lastCoachReplan.reasonEn}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onUndoCoachReplan && (
              <button
                type="button"
                onClick={onUndoCoachReplan}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-white dark:border-white/15 dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/20 whitespace-nowrap"
              >
                <Undo2 className="h-3.5 w-3.5" />
                {isSi ? 'ආපසු ගන්න' : 'Undo'}
              </button>
            )}
            {onRunWeeklyReview && (
              <button
                type="button"
                onClick={onRunWeeklyReview}
                className="accent-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
              >
                <TrendingUp className="h-3.5 w-3.5" />
                {isSi ? 'සතිපතා සමාලෝචනය' : 'Weekly Review'}
              </button>
            )}
          </div>
        </section>
      )}

      {/* Active Exam Campaigns */}
      {activeCampaigns.length > 0 && (
        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {activeCampaigns.map((camp) => {
            const left = Math.max(0, diffDays(today, camp.targetDate));
            const campSubjLabel =
              camp.subject === 'maths'
                ? camp.part === 'applied'
                  ? isSi ? 'ව්‍යවහාරික ගණිතය' : 'APPLIED MATHS'
                  : camp.part === 'pure'
                    ? isSi ? 'ශුද්ධ ගණිතය' : 'PURE MATHS'
                    : isSi ? 'සංයුක්ත ගණිතය' : 'COMBINED MATHS'
                : getSubjectLabelI18n(camp.subject, lang, camp.subject.toUpperCase());
            return (
              <div
                key={camp.id}
                className="glass-panel swiss-editorial-divider flex items-center justify-between gap-4 rounded-2xl px-4 py-3"
              >
                <div>
                  <div className="accent-text text-xs font-medium">
                    {isSi
                      ? `සක්‍රීය විභාග වේග සැලසුම · සංකීර්ණත්වය ${camp.complexityPct}% · දින ${left} ඉතිරියි`
                      : `Active Exam Sprint · ${camp.complexityPct}% Complexity · ${left}d left`}
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {isSi
                      ? `${campSubjLabel} විභාගය (${camp.targetDate}) — ඒකක ${camp.unitIds.length} සහ ප්‍රශ්න පත්‍ර ${camp.targetPapers}`
                      : `${campSubjLabel} Exam (${camp.targetDate}) — ${camp.unitIds.length} units & ${camp.targetPapers} papers`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteCampaign(camp.id)}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-200/50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
                >
                  {isSi ? 'මකන්න' : 'Clear'}
                </button>
              </div>
            );
          })}
        </section>
      )}

      {/* Timeline Coach: Runway, Feasibility, Subject Targets, Sleep Floor & Strength Targets */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Target className="accent-text h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'කාලරාමු සහ කාර්යසාධන පුහුණුකරු' : 'Timeline & Performance Coach'}
                </h2>
                <span
                  className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                    feasibility.status === 'on_track'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : feasibility.status === 'at_risk'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {feasibility.status === 'on_track'
                    ? isSi ? 'නිවැරදි මඟේ' : 'On Track'
                    : feasibility.status === 'at_risk'
                      ? isSi ? 'අවදානම්' : 'At Risk'
                      : isSi ? 'අසාධ්‍යයි / ඉඩ මදි' : 'Unrealistic'}
                </span>
                {runway.triageHighYield && (
                  <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    {isSi ? 'ඉහළ ලකුණු ප්‍රමුඛතාව' : 'High-Yield Triage'}
                  </span>
                )}
              </div>
              <p className="muted-xs mt-0.5 truncate">
                {isSi ? runway.summarySi : runway.summaryEn}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onRunWeeklyReview && (
              <button
                type="button"
                onClick={onRunWeeklyReview}
                className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {isSi ? 'සතිපතා සමාලෝචනය' : 'Weekly Review'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCoachPanel((v) => !v)}
              className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
            >
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showCoachPanel ? 'rotate-180' : ''}`} />
              {showCoachPanel ? (isSi ? 'හකුළන්න' : 'Hide Coach') : (isSi ? 'පෙන්වන්න' : 'Show Coach')}
            </button>
          </div>
        </div>

        {showCoachPanel && (
          <div className="mt-4 space-y-4 border-t border-slate-200/60 pt-4 dark:border-white/10">
            {/* Row 1: Target Exam Date + Runway Phases Bar + Editable Weights */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-2 lg:col-span-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isSi ? 'ප්‍රධාන විභාග / අවසන් දිනය' : 'Target Exam / Goal Date'}
                  </label>
                  <input
                    type="date"
                    value={runway.targetDate || targetDateForCountdown || ''}
                    min={today}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val && onUpdateCoachGoals) {
                        onUpdateCoachGoals({ targetExamDate: val });
                      }
                    }}
                    aria-label={isSi ? 'ප්‍රධාන ඉලක්ක දිනය' : 'Target Goal Date'}
                    className="rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                </div>

                {/* Proportional Runway Bar */}
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
                  {runway.phases.map((ph) => {
                    if (ph.days <= 0) return null;
                    const colorClass =
                      ph.id === 'learn'
                        ? 'bg-sky-500'
                        : ph.id === 'practice'
                          ? 'bg-amber-500'
                          : ph.id === 'simulation'
                            ? 'bg-violet-500'
                            : 'bg-emerald-500';
                    const widthPct = Math.max(4, Math.round((ph.days / Math.max(1, runway.daysLeft)) * 100));
                    return (
                      <div
                        key={ph.id}
                        style={{ width: `${widthPct}%` }}
                        className={`${colorClass} h-full transition-all`}
                        title={`${ph.id}: ${ph.days}d (${ph.pct}%)`}
                      />
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                  {runway.phases.map((ph) => {
                    const label =
                      ph.id === 'learn'
                        ? isSi ? 'ඉගෙනුම' : 'Learn'
                        : ph.id === 'practice'
                          ? isSi ? 'දුර්වල පුහුණු' : 'Weak Practice'
                          : ph.id === 'simulation'
                            ? isSi ? 'විභාග අනුකරණ' : 'Exam Sim'
                            : isSi ? 'ලිහිල්' : 'Taper';
                    const dotColor =
                      ph.id === 'learn'
                        ? 'bg-sky-500'
                        : ph.id === 'practice'
                          ? 'bg-amber-500'
                          : ph.id === 'simulation'
                            ? 'bg-violet-500'
                            : 'bg-emerald-500';
                    return (
                      <span key={ph.id} className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                        {label}: {ph.days}{isSi ? 'දි' : 'd'}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Adjustable Runway % Weights + High-Yield Scope Toggle */}
              <div className="space-y-2 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isSi ? 'අදියර අනුපාත % (ඉගෙනුම / පුහුණුව / අනුකරණ / ලිහිල්)' : 'Phase Split % (Learn / Practice / Sim / Taper)'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCoachGoals?.({
                        highYieldOnly: !db.routineBlueprint?.highYieldOnly,
                      })
                    }
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      db.routineBlueprint?.highYieldOnly
                        ? 'bg-amber-600 text-white'
                        : 'glass-subtle text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {db.routineBlueprint?.highYieldOnly
                      ? isSi ? 'ඉහළ ලකුණු ඒකක පමණි: සක්‍රීයයි' : 'High-Yield Filter: ON'
                      : isSi ? 'සියලු ඒකක ඇතුළත්' : 'Scope: All Syllabus'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      ['learn', isSi ? 'ඉගෙනුම' : 'Learn'],
                      ['practice', isSi ? 'පුහුණුව' : 'Practice'],
                      ['simulation', isSi ? 'අනුකරණ' : 'Sim'],
                      ['taper', isSi ? 'ලිහිල්' : 'Taper'],
                    ] as Array<[keyof RunwayWeights, string]>
                  ).map(([k, lbl]) => (
                    <label key={k} className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs">
                      <span className="text-slate-600 dark:text-slate-300">{lbl}</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={weightDraft[k]}
                        onChange={(e) =>
                          setWeightDraft((prev) => ({
                            ...prev,
                            [k]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-12 bg-transparent text-right font-mono text-xs font-semibold text-slate-900 focus:outline-none dark:text-slate-100"
                      />
                      <span className="muted-xs">%</span>
                    </label>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const norm = normalizeRunwayWeights(weightDraft);
                      setWeightDraft(norm);
                      onUpdateCoachGoals?.({ runwayWeights: norm });
                    }}
                    className="accent-btn rounded-lg px-2.5 py-1 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    {isSi ? 'යොදන්න' : 'Apply Split'}
                  </button>
                </div>
              </div>
            </div>

            {/* Row 2: Feasibility Check & Plain Recovery Options */}
            <div
              className={`rounded-xl border px-3.5 py-2.5 ${
                feasibility.status === 'on_track'
                  ? 'border-emerald-500/30 bg-emerald-500/10'
                  : feasibility.status === 'at_risk'
                    ? 'border-amber-500/35 bg-amber-500/10'
                    : 'border-rose-500/40 bg-rose-500/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                  {feasibility.status === 'on_track' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-rose-400" />
                  )}
                  <span>{isSi ? feasibility.summarySi : feasibility.summaryEn}</span>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                  {isSi
                    ? `දිනක සාමාන්‍යය: පැ ${feasibility.dailyAvailableAvgHours} / අවශ්‍ය පැ ${feasibility.hoursNeeded}`
                    : `Avg ${feasibility.dailyAvailableAvgHours}h/day · ${Math.round(feasibility.loadRatio * 100)}% load`}
                </span>
              </div>
              {feasibility.options.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {feasibility.options.map((opt) => (
                    <button
                      key={opt.action}
                      type="button"
                      onClick={() => onApplyFeasibilityFix?.(opt)}
                      title={isSi ? opt.detailSi : opt.detailEn}
                      className="rounded-lg border border-slate-300/70 bg-white/85 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-white dark:border-white/15 dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/20"
                    >
                      {isSi ? opt.labelSi : opt.labelEn}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Row 3: Subject Target Marks + Sleep Floor Consistency + Strength Targets */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* Subject Target Marks */}
              <div className="glass-subtle rounded-xl p-3 space-y-2">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {isSi ? 'විෂය ඉලක්ක ලකුණු %' : 'Target Marks % per Subject'}
                </div>
                <div className="flex flex-wrap gap-2">
                  {allActiveSubjs.map((subj) => {
                    const currTarget =
                      db.routineBlueprint?.subjectTargetMarks?.[subj] ?? 80;
                    const subjLabel = getSubjectLabelI18n(subj, lang, getSubjectDisplayName(subj, db));
                    return (
                      <label
                        key={subj}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white/60 px-2.5 py-1 text-xs dark:border-white/10 dark:bg-slate-950/40"
                      >
                        <span className="font-medium text-slate-700 dark:text-slate-200">{subjLabel}</span>
                        <input
                          type="number"
                          min={35}
                          max={100}
                          value={currTarget}
                          onChange={(e) => {
                            const val = clamp(Math.round(Number(e.target.value) || 0), 35, 100);
                            onUpdateCoachGoals?.({
                              subjectTargetMarks: {
                                ...(db.routineBlueprint?.subjectTargetMarks || {}),
                                [subj]: val,
                              },
                            });
                          }}
                          className="w-12 bg-transparent text-right font-mono text-xs font-bold text-slate-900 focus:outline-none dark:text-slate-100"
                        />
                        <span className="muted-xs">%</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Hard Sleep Floor & Sleep Consistency */}
              <div className="glass-subtle rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                    <MoonStar className="accent-text h-3.5 w-3.5" />
                    {isSi ? 'අනිවාර්ය නින්ද සහ ස්ථාවරත්වය' : 'Hard Sleep Floor & Consistency'}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    {sleepStats.nightsTracked > 0
                      ? `${sleepStats.consistencyPct}% (${sleepStats.avgSleepHours ?? '-'}h)`
                      : isSi ? 'නව' : 'No logs yet'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <AppSelect
                    value={String(db.routineBlueprint?.minSleepHours ?? db.minSleepHours ?? 7)}
                    onValueChange={(v) => onUpdateCoachGoals?.({ minSleepHours: Number(v) })}
                    ariaLabel={isSi ? 'අවම නින්ද පැය' : 'Minimum sleep floor'}
                    prefix={isSi ? 'අවම නින්ද' : 'Min Sleep'}
                    variant="inline"
                    size="sm"
                    options={Array.from({ length: 15 }, (_, i) => 4 + i * 0.5).map((h) => ({
                      value: String(h),
                      label: `${h}${hrUnit}`,
                    }))}
                  />
                  {onLogSleepNight && (
                    <AppSelect
                      value=""
                      onValueChange={(v) => {
                        if (v) onLogSleepNight(Number(v), today);
                      }}
                      ariaLabel={isSi ? 'නින්දට ගිය වේලාව සටහන් කරන්න' : 'Log actual bedtime'}
                      prefix={isSi ? 'නින්ද සටහන' : 'Log Bed'}
                      variant="inline"
                      size="sm"
                      options={[
                        { value: '', label: isSi ? 'වේලාව තෝරන්න' : 'Select time' },
                        ...[1290, 1320, 1350, 1380, 1410, 1440, 1470, 1500, 1560].map((m) => ({
                          value: String(m),
                          label: formatClockTime(m, clockFmt, lang),
                        })),
                      ]}
                    />
                  )}
                </div>
                {sleepStats.needsRecoveryLoadCut && (
                  <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    {isSi
                      ? `කෙටි නින්දක් නිසා අද සැලසුමේ බර ${sleepStats.recoveryCutPct}% කින් අඩු කර ඇත.`
                      : `Recovery guard active: load reduced by ${sleepStats.recoveryCutPct}% after short/late sleep.`}
                  </div>
                )}
              </div>

              {/* Strength Targets */}
              <div className="glass-subtle rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                    <Dumbbell className="accent-text h-3.5 w-3.5" />
                    {isSi ? 'ශක්ති ඉලක්ක' : 'Strength Targets'}
                  </span>
                  {onAddStrengthTarget && (
                    <button
                      type="button"
                      onClick={() => setShowAddStrength((v) => !v)}
                      className="accent-text text-[11px] font-semibold hover:underline"
                    >
                      {showAddStrength ? (isSi ? 'වසන්න' : 'Cancel') : (isSi ? '+ එක් කරන්න' : '+ Add Goal')}
                    </button>
                  )}
                </div>

                {(db.strengthTargets || []).length === 0 && !showAddStrength && (
                  <p className="muted-xs">
                    {isSi
                      ? 'ශාරීරික ශක්ති ඉලක්ක (උදා: පුෂ්-අප්, ස්කොට්, 5km) දින වකවානු සමඟ එක් කරන්න.'
                      : 'Add measurable strength targets (e.g., push-ups, squat kg, run time) with target dates.'}
                  </p>
                )}

                <div className="space-y-1.5">
                  {(db.strengthTargets || []).map((st) => {
                    const draftVal = strengthInputMap[st.id] ?? String(st.currentValue);
                    return (
                      <div
                        key={st.id}
                        className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-slate-200/60 bg-white/60 px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-950/40"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
                            {st.title}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {st.currentValue}/{st.targetValue} {st.unit} · {st.targetDate}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            value={draftVal}
                            onChange={(e) =>
                              setStrengthInputMap((prev) => ({ ...prev, [st.id]: e.target.value }))
                            }
                            aria-label={st.title}
                            className="w-14 rounded border border-slate-300/70 bg-white/80 px-1.5 py-0.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => onLogStrengthProgress?.(st.id, Number(draftVal) || 0)}
                            className="accent-btn rounded px-2 py-0.5 text-[11px] font-semibold text-white"
                          >
                            {isSi ? 'සුරකින්න' : 'Log'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteStrengthTarget?.(st.id)}
                            aria-label={isSi ? 'මකන්න' : 'Delete strength target'}
                            className="rounded p-1 text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {showAddStrength && onAddStrengthTarget && (
                  <form
                    className="space-y-1.5 border-t border-slate-200/60 pt-2 dark:border-white/10"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!strengthTitle.trim()) return;
                      onAddStrengthTarget({
                        name: strengthTitle.trim(),
                        unit: strengthUnit.trim() || 'reps',
                        currentValue: Number(strengthCurrent) || 0,
                        targetValue: Number(strengthGoal) || 10,
                        targetDate: strengthTargetDate || addDays(today, 60),
                      });
                      setStrengthTitle('');
                      setShowAddStrength(false);
                    }}
                  >
                    <input
                      type="text"
                      required
                      placeholder={isSi ? 'ව්‍යායාමය (උදා: Bench / Push-ups)' : 'Lift / Skill (e.g. Pull-ups)'}
                      value={strengthTitle}
                      onChange={(e) => setStrengthTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                    />
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="number"
                        placeholder={isSi ? 'දැන්' : 'Now'}
                        value={strengthCurrent}
                        onChange={(e) => setStrengthCurrent(e.target.value)}
                        className="rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                      />
                      <input
                        type="number"
                        placeholder={isSi ? 'ඉලක්කය' : 'Target'}
                        value={strengthGoal}
                        onChange={(e) => setStrengthGoal(e.target.value)}
                        className="rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        placeholder="kg / reps"
                        value={strengthUnit}
                        onChange={(e) => setStrengthUnit(e.target.value)}
                        className="rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="date"
                        min={today}
                        value={strengthTargetDate}
                        onChange={(e) => setStrengthTargetDate(e.target.value)}
                        className="rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        className="accent-btn rounded-lg px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        {isSi ? 'සුරකින්න' : 'Save Goal'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Day Navigation Toolbar (responsive wrap prevents clipping longer Sinhala labels) */}
      <section className="row-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="glass-panel flex items-center rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => onSelectDate(addDays(selectedDate, -1))}
              className="p-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              aria-label={isSi ? 'පෙර දිනය' : 'Previous day'}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onSelectDate(today)}
              title={
                isToday
                  ? isSi ? 'අද දිනය බලමින්' : 'Viewing Today'
                  : isSi ? `අද වෙත යන්න (${today})` : `Jump back to Today (${today})`
              }
              className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
              <span className="font-mono tabular-nums">{selectedDate}</span>
              <span className="text-slate-500 dark:text-slate-400">
                · {weekdayLabel}
                {isToday ? (isSi ? ' · අද' : ' · Today') : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSelectDate(addDays(selectedDate, 1))}
              className="p-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              aria-label={isSi ? 'ඊළඟ දිනය' : 'Next day'}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {!isToday && (
            <button
              type="button"
              onClick={() => onSelectDate(today)}
              className="glass-panel accent-text rounded-xl px-2.5 py-1.5 text-xs font-semibold hover:brightness-110 whitespace-nowrap shrink-0"
              title={isSi ? `අද දිනයට ආපසු යන්න (${today})` : `Return to Today (${today})`}
            >
              {isSi ? 'අද' : 'Today'}
            </button>
          )}

          <div className="glass-subtle flex items-center gap-0.5 rounded-xl p-1 shrink-0">
            <button
              type="button"
              onClick={() => onSetTrack('class')}
              className={`rounded-lg px-2 py-1 text-xs font-medium whitespace-nowrap ${
                track === 'class'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {db.routineBlueprint?.hasSchool === false
                ? isSi ? 'පන්ති' : 'Class'
                : isSi ? 'පාසල්' : 'School'}
            </button>
            <button
              type="button"
              onClick={() => onSetTrack('home')}
              className={`rounded-lg px-2 py-1 text-xs font-medium whitespace-nowrap ${
                track === 'home'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isSi ? 'නිවස' : 'Home'}
            </button>
          </div>

          <div
            role="group"
            aria-label={isSi ? 'දසුන් මාදිලිය' : 'Schedule view'}
            className="glass-subtle flex items-center gap-0.5 rounded-xl p-1 shrink-0"
          >
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                viewMode === 'day'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isSi ? 'දිනය' : 'Day'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                viewMode === 'week'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isSi ? 'සතිය' : 'Week'}
            </button>
          </div>

          <LiveClockBadge clockFormat={clockFmt} showSeconds={showClockSec} />
        </div>

        <div ref={breakPickerRef} className="relative flex flex-wrap items-center gap-1.5">
          {isToday && (
            <button
              ref={breakBtnRef}
              type="button"
              aria-haspopup="true"
              aria-expanded={showBreakPicker}
              onClick={() => {
                setCustomBreakMin(breakMin);
                const btn = breakBtnRef.current;
                if (btn) {
                  const rect = btn.getBoundingClientRect();
                  const popWidth = 288;
                  setBreakPopoverPos({
                    top: Math.min(window.innerHeight - 260, rect.bottom + 8),
                    left: clamp(rect.right - popWidth, 12, window.innerWidth - popWidth - 12),
                  });
                }
                setShowBreakPicker((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 backdrop-blur-md hover:bg-emerald-500/25 dark:text-emerald-300 whitespace-nowrap shrink-0"
            >
              <Coffee className="h-3.5 w-3.5 shrink-0" />
              <span>{isSi ? `විවේකය (${breakMin}${minUnit})` : `Break (${breakMin}m)`}</span>
              <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${showBreakPicker ? 'rotate-180' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={onPackNow}
            title={isSi ? 'දැන් සිට සකසන්න' : 'Pack Now'}
            aria-label={isSi ? 'දැන් සිට සකසන්න' : 'Pack Now'}
            className="glass-panel inline-flex items-center justify-center rounded-xl p-2 text-slate-800 hover:brightness-110 dark:text-slate-100 shrink-0"
          >
            <Wand2 className="h-3.5 w-3.5 shrink-0" />
          </button>
          <button
            type="button"
            onClick={onResetDayPlan}
            title={isSi ? 'මෙම දිනය සහ ඉදිරි සැලසුම් යළි සකසන්න' : 'Reset this day & future planned edits'}
            aria-label={isSi ? 'මෙම දිනය සහ ඉදිරි සැලසුම් යළි සකසන්න' : 'Reset this day & future planned edits'}
            className="glass-panel inline-flex items-center justify-center rounded-xl p-2 text-slate-700 hover:brightness-110 dark:text-slate-200 shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          </button>
          <button
            type="button"
            onClick={onExportIcs}
            title={isSi ? 'දින 7ක දින දසුන් ගොනුව නිර්යාත කරන්න' : 'Export 7-Day .ics Calendar'}
            aria-label={isSi ? 'දින දසුන නිර්යාත කරන්න' : 'Export .ics Calendar'}
            className="glass-panel inline-flex items-center justify-center rounded-xl p-2 text-slate-700 hover:brightness-110 dark:text-slate-200 shrink-0"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
          </button>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span>{isSi ? 'එක් කරන්න' : 'Add'}</span>
          </button>

          {showBreakPicker &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                ref={breakPopoverRef}
                style={{ top: breakPopoverPos.top, left: breakPopoverPos.left }}
                className="glass-popover fixed z-50 w-72 rounded-2xl border border-emerald-500/35 p-3.5 shadow-2xl"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <span>{isSi ? 'විවේක කාල පරාසය තෝරන්න' : 'Select Break Time Frame'}</span>
                  <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                    {isSi ? 'සජීවී ගණනය' : 'Live Countdown'}
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                  {[5, 10, 15, 20, 25, 30, 45, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        onTakeBreak(m);
                        setShowBreakPicker(false);
                      }}
                      className={`rounded-lg py-1.5 font-mono text-xs font-semibold tabular-nums transition-colors ${
                        breakMin === m
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
                      }`}
                    >
                      {m}{minUnit}
                    </button>
                  ))}
                </div>
                <form
                  className="mt-3 flex items-center gap-1.5 border-t border-slate-200/60 pt-2.5 dark:border-white/10"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const mins = clamp(Math.round(customBreakMin || 10), 1, 180);
                    onTakeBreak(mins);
                    setShowBreakPicker(false);
                  }}
                >
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={customBreakMin}
                    onChange={(e) => setCustomBreakMin(clamp(Number(e.target.value), 1, 180))}
                    aria-label={isSi ? 'අභිරුචි විවේක මිනිත්තු' : 'Custom break minutes'}
                    className="w-16 rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                  <span className="muted-xs">{isSi ? 'මිනි' : 'min'}</span>
                  <button
                    type="submit"
                    className="ml-auto rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
                  >
                    {isSi ? 'විවේකය අරඹන්න' : 'Start Break'}
                  </button>
                </form>
              </div>,
              document.body
            )}
        </div>
      </section>

      {/* Weekday Sleep-Restriction Guard Banner */}
      {sleepStats.weekdaySleepGuardActive && (
        <section className="flex flex-col gap-3 rounded-xl border border-rose-500/45 bg-rose-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs font-medium text-rose-800 dark:text-rose-200">
            <MoonStar className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-300" />
            <div>
              <div className="font-semibold">
                {isSi
                  ? `සතියේ දින ${sleepStats.consecutiveShortWeekdays} ක් අඩු නින්ද (< 7h) — ප්‍රතිසාධන ආරක්ෂාව සක්‍රීයයි`
                  : `Weekday Sleep-Restriction Guard Active (${sleepStats.consecutiveShortWeekdays} nights < 7h)`}
              </div>
              <p className="mt-0.5 text-[11px] opacity-90">
                {isSi
                  ? `පැය 7+ නින්දක් වාර්තා වන තුරු අධ්‍යයන බර ${sleepStats.recoveryCutPct}% කින් අඩු කර ඇත (ව්‍යායාම සුරැකේ).`
                  : `Study load trimmed by ${sleepStats.recoveryCutPct}% (workouts protected) until you log a 7h+ recovery night.`}
              </p>
            </div>
          </div>
          {onLogSleepNight && (
            <button
              type="button"
              onClick={() => {
                const wakeMin = Math.min(
                  db.routineBlueprint?.wakeUpHomeMin ?? 300,
                  db.routineBlueprint?.wakeUpClassMin ?? 300
                );
                const recoveryBedMin = wakeMin + 1440 - 450;
                onLogSleepNight(recoveryBedMin, today);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap shrink-0"
            >
              <MoonStar className="h-3.5 w-3.5" />
              {isSi ? '7.5h නින්ද වාර්තා කරන්න' : 'Log 7.5h Recovery Night'}
            </button>
          )}
        </section>
      )}

      {/* Overload & Late-Night Warning Banner */}
      {warnings.length > 0 && (
        <section className="flex flex-col gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            {warnings.map((w) => (
              <div
                key={w.code}
                className={`flex items-center gap-2 text-xs font-medium ${
                  w.severity === 'danger'
                    ? 'text-rose-700 dark:text-rose-300'
                    : 'text-amber-800 dark:text-amber-200'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{w.message}</span>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={onRolloverOverflow}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500 whitespace-nowrap shrink-0"
          >
            {isSi ? 'අතිරික්ත සැසි හෙටට ගෙන යන්න' : 'Roll Overflow to Tomorrow'}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {/* Model Week (Mon-Sun) Grid or Main Split Workspace */}
      {viewMode === 'week' ? (
        <section className="glass-panel rounded-2xl border border-slate-200/70 p-5 dark:border-white/10 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {isSi ? 'ආදර්ශ සති සැලසුම (සඳුදා–ඉරිදා)' : 'Model Week Allocation'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isSi
                  ? 'තද වර්ණ = පන්ති සැසි · ලා වර්ණ = ස්වයං අධ්‍යයනය / ප්‍රශ්න පත්‍ර · දිනය විවෘත කිරීමට කොටුවක් ක්ලික් කරන්න.'
                  : 'Dark = Class · Light = Own Work · 1 timed paper per core subject on separate days. Click any block to inspect that day.'}
              </p>
            </div>
            <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              <span>{modelWeek.weekStartKey} – {modelWeek.days[6]?.dayKey}</span>
            </div>
          </div>

          {/* Weekly Subject Budget Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {modelWeek.budgets.map((b) => {
              const clsStyle =
                b.subject === 'maths'
                  ? 'border-indigo-500/30 bg-indigo-500/[0.06]'
                  : b.subject === 'physics'
                    ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
                    : 'border-amber-500/30 bg-amber-500/[0.06]';
              return (
                <div
                  key={b.subject}
                  className={`rounded-xl border px-3.5 py-2.5 ${clsStyle}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {getSubjectLabelI18n(b.subject, lang)}
                    </span>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                      {b.weeklyTargetHours}{hrUnit} {isSi ? 'ඉලක්කය' : 'target'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                    <span>{isSi ? `පන්ති ${b.classHours}${hrUnit}` : `Class ${b.classHours}h`}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {isSi ? `ස්වයං ${b.ownWorkNeededHours}${hrUnit}` : `Own Work ${b.ownWorkNeededHours}h`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {b.fullPapersCount > 0
                        ? isSi
                          ? `ප්‍රශ්න පත්‍ර ${b.fullPapersCount} ✓`
                          : `1 Paper (${modelWeek.days.find((d) => d.paperSubjects.includes(b.subject))?.dayKey.slice(5) || 'Scheduled'})`
                        : isSi ? 'ප්‍රශ්න පත්‍ර 0' : '0 Papers'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 7-Day Proportional Time-Block Grid (6 AM - 10 PM) */}
          <div className="overflow-x-auto">
            <div className="min-w-[820px]">
              {/* Day Headers */}
              <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] gap-1.5 border-b border-slate-200/70 pb-2 dark:border-white/10">
                <div />
                {modelWeek.days.map((wd) => {
                  const isSel = wd.dayKey === selectedDate;
                  return (
                    <button
                      key={wd.dayKey}
                      type="button"
                      onClick={() => {
                        onSelectDate(wd.dayKey);
                        setViewMode('day');
                      }}
                      className={`rounded-lg px-2 py-1.5 text-left transition hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] ${
                        isSel ? 'ring-1 ring-[var(--accent-primary)] bg-slate-900/[0.03] dark:bg-white/[0.04]' : ''
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {getDayNameI18n(wd.dayOfWeek, lang, true)}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {wd.totalHours}{hrUnit}
                        </span>
                      </div>
                      <div className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                        {wd.dayKey.slice(5)}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Timeline Body */}
              <div className="mt-2 grid grid-cols-[56px_repeat(7,minmax(0,1fr))] gap-1.5">
                {/* Hour Ruler */}
                <div className="relative h-[640px]">
                  {[360, 480, 600, 720, 840, 960, 1080, 1200, 1320].map((m) => (
                    <div
                      key={m}
                      style={{ top: `${((m - 360) / 960) * 100}%` }}
                      className="absolute right-2 -translate-y-1/2 font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500"
                    >
                      {formatClockTime(m, clockFmt, lang)}
                    </div>
                  ))}
                </div>

                {/* 7 Columns */}
                {modelWeek.days.map((wd) => (
                  <div
                    key={wd.dayKey}
                    className="relative h-[640px] rounded-xl border border-slate-200/60 bg-slate-900/[0.015] dark:border-white/10 dark:bg-white/[0.015]"
                  >
                    {[480, 600, 720, 840, 960, 1080, 1200].map((m) => (
                      <div
                        key={m}
                        style={{ top: `${((m - 360) / 960) * 100}%` }}
                        className="pointer-events-none absolute inset-x-0 border-t border-slate-200/50 dark:border-white/[0.05]"
                      />
                    ))}

                    {wd.slots.map((slot) => {
                      const visStart = clamp(slot.startMin, 360, 1310);
                      const visEnd = clamp(slot.endMin, visStart + 25, 1320);
                      const topPct = ((visStart - 360) / 960) * 100;
                      const heightPct = Math.max(3.4, ((visEnd - visStart) / 960) * 100);
                      const isCls = slot.kind === 'class';
                      const colorCls =
                        slot.subject === 'maths'
                          ? isCls
                            ? 'border-indigo-500/70 bg-indigo-700 text-white'
                            : 'border-indigo-400/50 bg-indigo-500/15 text-indigo-950 dark:bg-indigo-500/20 dark:text-indigo-100'
                          : slot.subject === 'physics'
                            ? isCls
                              ? 'border-emerald-500/70 bg-emerald-700 text-white'
                              : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-950 dark:bg-emerald-500/20 dark:text-emerald-100'
                            : slot.subject === 'chemistry'
                              ? isCls
                                ? 'border-amber-500/70 bg-amber-700 text-white'
                                : 'border-amber-400/50 bg-amber-500/15 text-amber-950 dark:bg-amber-500/20 dark:text-amber-100'
                              : slot.cat === 'vtaper'
                                ? 'border-rose-400/50 bg-rose-500/15 text-rose-950 dark:bg-rose-500/20 dark:text-rose-100'
                                : isCls
                                  ? 'border-slate-600 bg-slate-800 text-white'
                                  : 'border-slate-400/40 bg-slate-500/15 text-slate-900 dark:bg-white/10 dark:text-slate-100';

                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => {
                            onSelectDate(slot.dayKey);
                            setViewMode('day');
                          }}
                          style={{ top: `${topPct}%`, height: `${heightPct}%` }}
                          title={`${formatClockTime(slot.startMin, clockFmt, lang)}–${formatClockTime(slot.endMin, clockFmt, lang)} · ${slot.title}`}
                          className={`absolute inset-x-1 flex flex-col justify-start overflow-hidden rounded-lg border px-1.5 py-1 text-left transition hover:brightness-105 ${colorCls}`}
                        >
                          <div className="truncate text-[10px] font-semibold leading-tight">
                            {slot.title}
                          </div>
                          {visEnd - visStart >= 50 && (
                            <div className="mt-0.5 truncate font-mono text-[9px] tabular-nums opacity-80">
                              {formatClockTime(slot.startMin, clockFmt, lang)}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : isNotebookSheet ? (
        /* Notebook Sheet 3-Column Digital Bullet-Journal Sheet */
        <section
          data-testid="notebook-daily-sheet"
          className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch"
        >
          {/* Column 1: Today's Priorities · Due Next · Notes / Mistakes */}
          <div className="flex flex-col gap-4 lg:col-span-4">
            {/* Today's Priorities (Weak-20% + Top Priority Blocks) */}
            <div className="glass-panel notebook-card-lavender rounded-lg border border-slate-300/60 p-4 dark:border-white/10 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-300/60 pb-2 dark:border-white/10">
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-[#c4b5fd]">
                  <Target className="h-3.5 w-3.5 text-[#a78bfa]" />
                  <span>{isSi ? 'අද ප්‍රමුඛතා' : "Today's Priorities"}</span>
                </h3>
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {blocks.filter((b) => b.status === 'completed').length}/{blocks.length}
                </span>
              </div>

              {(() => {
                const weakItems = (adaptiveInsights.topicRanks || [])
                  .filter((t) => t.isWeak20)
                  .slice(0, 3);
                const priorityBlocks = blocks
                  .filter((b) => b.cat !== 'adaptive_buffer')
                  .sort(
                    (a, b) =>
                      Number(a.status === 'completed') - Number(b.status === 'completed') ||
                      Number(Boolean(b.pin)) - Number(Boolean(a.pin)) ||
                      a.start - b.start
                  )
                  .slice(0, 4);

                return (
                  <div className="space-y-3">
                    {weakItems.length > 0 && (
                      <div className="space-y-1">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-[#8b5cf6] dark:text-[#a78bfa]">
                          {isSi ? 'දුර්වල-20% ඉලක්ක' : 'Weak-20% Focus'}
                        </div>
                        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.07]">
                          {weakItems.map((wt) => (
                            <button
                              key={wt.unitId}
                              type="button"
                              onClick={() => onOpenUnitMarks(wt.unitId)}
                              className="flex w-full items-center justify-between gap-2 py-1.5 text-left text-xs transition-colors hover:text-[#7c3aed] dark:hover:text-[#c4b5fd]"
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#a78bfa]" />
                                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                  {wt.title}
                                </span>
                              </span>
                              <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#7c3aed] dark:text-[#c4b5fd]">
                                {wt.currentPct !== null ? `${Math.round(wt.currentPct)}%` : 'Weak-20%'}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {priorityBlocks.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isSi ? 'අද ප්‍රමුඛතා සැසි නොමැත.' : 'No study or training blocks scheduled yet.'}
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-200/70 dark:divide-white/[0.07]">
                        {priorityBlocks.map((pb) => {
                          const title = translateBlockTitle(
                            pb.title,
                            { cat: pb.cat, unitId: pb.unit, customSubject: pb.customSubject, stage: pb.stage },
                            lang,
                            plan,
                            db
                          );
                          const isRun = pb.status === 'running';
                          const isDone = pb.status === 'completed';
                          return (
                            <li
                              key={pb.id}
                              className="flex items-center justify-between gap-2 py-2 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    isDone ? onBlockAction(pb.id, 'undo') : triggerBlockDone(pb)
                                  }
                                  aria-label={isDone ? 'Mark incomplete' : 'Mark complete'}
                                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] transition-colors ${
                                    isDone
                                      ? 'border-[#a78bfa] bg-[#a78bfa] text-slate-950'
                                      : 'border-slate-400/70 text-transparent hover:border-[#a78bfa] dark:border-white/30'
                                  }`}
                                >
                                  <Check className="h-2.5 w-2.5" />
                                </button>
                                <div className="min-w-0">
                                  <div
                                    className={`truncate font-medium ${
                                      isDone
                                        ? 'line-through text-slate-400 dark:text-slate-500'
                                        : 'text-slate-900 dark:text-slate-100'
                                    }`}
                                  >
                                    {title}
                                  </div>
                                  <div className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                                    {formatClockTime(pb.start, clockFmt, lang)} · {Math.max(1, pb.end - pb.start)}{minUnit}
                                  </div>
                                </div>
                              </div>
                              {!isDone && (
                                <button
                                  type="button"
                                  onClick={() => onBlockAction(pb.id, isRun ? 'pause' : 'start')}
                                  className={`shrink-0 border px-2 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                                    isRun
                                      ? 'border-[#a78bfa] bg-[#a78bfa]/20 text-slate-900 dark:text-[#c4b5fd]'
                                      : 'border-slate-300/80 text-slate-700 hover:border-[#a78bfa] dark:border-white/15 dark:text-slate-200'
                                  }`}
                                >
                                  {isRun ? (isSi ? 'විරාම' : 'Pause') : isSi ? 'අරඹන්න' : 'Start'}
                                </button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Due Next (FSRS Due + Recent 48h Class Consolidations) */}
            <div className="glass-panel notebook-card-sage resize-y overflow-auto rounded-lg border border-slate-300/60 p-4 dark:border-white/10 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-300/60 pb-2 dark:border-white/10">
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-[#bef264]">
                  <ListChecks className="h-3.5 w-3.5 text-[#a3e635]" />
                  <span>{isSi ? 'ඊළඟට නියමිත' : 'Due Next'}</span>
                </h3>
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {dueFsrsCards.length} FSRS · {recentClassConsolidations.length} {isSi ? 'පන්ති' : '48h'}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                {dueFsrsCards.slice(0, 3).map((card) => (
                  <div
                    key={card.id}
                    title={card.front}
                    className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-1.5 dark:border-white/[0.07]"
                  >
                    <span className="min-w-0 truncate text-slate-800 hover:whitespace-normal hover:break-words dark:text-slate-200">
                      <span className="mr-1.5 font-mono text-[10px] uppercase text-[#65a30d] dark:text-[#a3e635]">
                        FSRS
                      </span>
                      <MathText text={card.front} />
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {getSubjectLabelI18n(card.subject, lang, getSubjectDisplayName(card.subject, db))}
                    </span>
                  </div>
                ))}

                {recentClassConsolidations.slice(0, 3).map(({ dayKey, block }) => {
                  const translatedTitle = translateBlockTitle(
                    block.title,
                    { cat: block.cat, unitId: block.unit, customSubject: block.customSubject, stage: block.stage },
                    lang,
                    plan,
                    db
                  );
                  return (
                    <div
                      key={`${dayKey}_${block.id}`}
                      title={translatedTitle}
                      className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-1.5 dark:border-white/[0.07]"
                    >
                      <span className="min-w-0 truncate text-slate-800 hover:whitespace-normal hover:break-words dark:text-slate-200">
                        <span className="mr-1.5 font-mono text-[10px] uppercase text-[#65a30d] dark:text-[#a3e635]">
                          48h
                        </span>
                        <MathText text={translatedTitle} />
                      </span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                        {dayKey.slice(5)}
                      </span>
                    </div>
                  );
                })}

                {dueFsrsCards.length === 0 &&
                  recentClassConsolidations.length === 0 &&
                  (adaptiveInsights.topicRanks || []).slice(0, 3).map((tr) => (
                    <button
                      key={tr.unitId}
                      type="button"
                      title={tr.title}
                      onClick={() => onOpenUnitMarks(tr.unitId)}
                      className="flex w-full items-center justify-between gap-2 border-b border-slate-200/70 pb-1.5 text-left transition-colors hover:text-[#65a30d] dark:border-white/[0.07] dark:hover:text-[#bef264]"
                    >
                      <span className="min-w-0 truncate font-medium text-slate-800 hover:whitespace-normal hover:break-words dark:text-slate-200">
                        <MathText text={tr.title} />
                      </span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#65a30d] dark:text-[#a3e635]">
                        {tr.currentPct !== null ? `${Math.round(tr.currentPct)}%` : 'New'}
                      </span>
                    </button>
                  ))}

                {dueFsrsCards.length === 0 &&
                  recentClassConsolidations.length === 0 &&
                  (adaptiveInsights.topicRanks || []).length === 0 && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isSi
                        ? 'FSRS හෝ පැය 48 පන්ති පුනරීක්ෂණ නොමැත.'
                        : 'No due FSRS cards or 48h class consolidations.'}
                    </p>
                  )}
              </div>
            </div>

            {/* Ruled Notes / Mistakes */}
            <div className="glass-panel flex flex-1 flex-col rounded-lg border border-slate-300/60 p-4 dark:border-white/10 space-y-2">
              <div className="flex items-center justify-between border-b border-slate-300/60 pb-2 dark:border-white/10">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {isSi ? 'සටහන් / වැරදි' : 'Notes / Mistakes'}
                </h3>
                <span className="font-mono text-[10px] tabular-nums text-slate-400">
                  {selectedDate}
                </span>
              </div>
              <textarea
                rows={5}
                value={day?.notes ?? ''}
                onChange={(e) => onUpdateDayLog({ notes: e.target.value })}
                placeholder={
                  isSi
                    ? 'දුර්වල සූත්‍ර, වැරදි හෝ දෛනික සටහන් ලියන්න...'
                    : 'Log weak formulas, silly mistakes, or takeaways...'
                }
                className="notebook-ruled-notes min-h-[140px] w-full flex-1 resize-none border border-slate-200/70 bg-transparent px-2.5 py-0 text-xs leading-[28px] text-slate-800 focus:border-[#a78bfa] focus:outline-none dark:border-white/10 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Column 2: Daily Goal · Clean Schedule · Breaks & Training Dot Trackers */}
          <div className="flex flex-col gap-4 lg:col-span-4">
            {/* Daily Goal */}
            <div className="glass-panel rounded-lg border border-slate-300/60 p-4 dark:border-white/10 space-y-2">
              <div className="flex items-center justify-between border-b border-slate-300/60 pb-2 dark:border-white/10">
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  <Calendar className="h-3.5 w-3.5 text-[#a78bfa]" />
                  <span>{isSi ? 'දෛනික ඉලක්කය' : 'Daily Goal'}</span>
                </h3>
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {formatClockTime(prefSleep, clockFmt, lang)} {isSi ? 'නින්ද' : 'cutoff'}
                </span>
              </div>
              <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {db.routineBlueprint?.goalTitle?.trim() || academicScopeLabel}
              </div>
              <div className="flex items-center justify-between font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                <span>
                  {isSi ? 'අධ්‍යයනය' : 'Logged'}: {(dayStudySec / 3600).toFixed(1)}h
                </span>
                <span>
                  {isSi ? 'සැලසුම්' : 'Target'}: {(capInfo.scheduledFlexMin / 60).toFixed(1)}h
                </span>
              </div>
            </div>

            {/* Clean Schedule */}
            <div className="glass-panel flex-1 rounded-lg border border-slate-300/60 p-4 dark:border-white/10 space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-300/60 pb-2 dark:border-white/10">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {isSi ? 'කාලසටහන' : 'Schedule'}
                </h3>
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="inline-flex items-center gap-1 border border-slate-300/70 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-[#a78bfa] dark:border-white/15 dark:text-slate-200"
                >
                  <Plus className="h-3 w-3" />
                  {isSi ? 'එක් කරන්න' : 'Add'}
                </button>
              </div>

              {displayBlocks.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {isSi ? 'සැලසුම් කළ සැසි නොමැත.' : 'No schedule blocks for this day.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-200/70 dark:divide-white/[0.07]">
                  {displayBlocks.map((b) => {
                    const isDone = b.status === 'completed';
                    const isRun = b.status === 'running';
                    const isPau = b.status === 'paused';
                    const isSage =
                      b.cat === 'vtaper' ||
                      b.cat === 'class_session' ||
                      b.cat === 'adaptive_buffer';
                    const liveSec = getBlockLiveSec(b);
                    const title = translateBlockTitle(
                      b.title,
                      { cat: b.cat, unitId: b.unit, customSubject: b.customSubject, stage: b.stage },
                      lang,
                      plan,
                      db
                    );
                    const menuOpen = openMenuId === b.id;
                    return (
                      <div key={b.id} className={`py-2 ${isDone ? 'opacity-60' : ''}`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                isDone ? onBlockAction(b.id, 'undo') : triggerBlockDone(b)
                              }
                              aria-label={isDone ? 'Undo completion' : 'Mark complete'}
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] transition-colors ${
                                isDone
                                  ? isSage
                                    ? 'border-[#a3e635] bg-[#a3e635] text-slate-950'
                                    : 'border-[#a78bfa] bg-[#a78bfa] text-slate-950'
                                  : isSage
                                    ? 'border-[#a3e635]/70 text-transparent hover:bg-[#a3e635]/20'
                                    : 'border-[#a78bfa]/70 text-transparent hover:bg-[#a78bfa]/20'
                              }`}
                            >
                              <Check className="h-2.5 w-2.5" />
                            </button>
                            <div className="min-w-0 truncate text-xs">
                              <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                {formatClockTime(b.start, clockFmt, lang)}
                              </span>
                              <span className="mx-1 text-slate-400">·</span>
                              <span
                                className={`font-medium ${
                                  isDone
                                    ? 'line-through text-slate-400 dark:text-slate-500'
                                    : 'text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {title}
                              </span>
                              {(isRun || isPau || liveSec > 0) && (
                                <span className="ml-1.5 font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                                  {formatDurationSec(liveSec, lang)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="relative flex items-center gap-1 shrink-0" data-block-menu="true">
                            {!isDone && (
                              <button
                                type="button"
                                onClick={() => onBlockAction(b.id, isRun ? 'pause' : 'start')}
                                className={`border px-2 py-0.5 font-mono text-[10px] font-medium ${
                                  isRun
                                    ? 'border-amber-400 bg-amber-400/15 text-amber-700 dark:text-amber-300'
                                    : 'border-slate-300/80 text-slate-700 hover:border-[#a78bfa] dark:border-white/15 dark:text-slate-200'
                                }`}
                              >
                                {isRun ? (isSi ? 'විරාම' : 'Pause') : isSi ? 'අරඹන්න' : 'Start'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setOpenMenuId(menuOpen ? null : b.id)}
                              aria-label="More actions"
                              className="inline-flex h-6 w-6 items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                            >
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </button>
                            {menuOpen && (
                              <div className="glass-overlay absolute right-0 top-7 z-30 w-36 border border-slate-300/70 p-1 text-xs shadow-xl dark:border-white/15">
                                {!isDone && onSetBlockDuration && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onSetBlockDuration(b.id, Math.max(15, b.end - b.start + 15));
                                      setOpenMenuId(null);
                                    }}
                                    className="flex w-full items-center gap-1.5 px-2 py-1.5 text-left hover:bg-slate-900/5 dark:hover:bg-white/10"
                                  >
                                    <Plus className="h-3 w-3" />
                                    +15{minUnit}
                                  </button>
                                )}
                                {!isDone && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onBlockAction(b.id, 'rollover_one');
                                      setOpenMenuId(null);
                                    }}
                                    className="flex w-full items-center gap-1.5 px-2 py-1.5 text-left hover:bg-slate-900/5 dark:hover:bg-white/10"
                                  >
                                    <SkipForward className="h-3 w-3" />
                                    {isSi ? 'හෙටට යොමු' : 'Defer'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    onBlockAction(b.id, 'delete');
                                    setOpenMenuId(null);
                                  }}
                                  className="flex w-full items-center gap-1.5 px-2 py-1.5 text-left text-rose-500 hover:bg-rose-500/10"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  {isSi ? 'මකන්න' : 'Delete'}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Breaks & Training Circular Dot Trackers */}
            {(() => {
              const breakBlocks = blocks.filter((b) => b.cat === 'adaptive_buffer');
              const doneBreaks = breakBlocks.filter((b) => b.status === 'completed').length;
              const trainBlocks = blocks.filter((b) => b.cat === 'vtaper');
              const doneTrain = trainBlocks.filter((b) => b.status === 'completed').length;
              return (
                <div className="glass-panel notebook-card-sage rounded-lg border border-slate-300/60 p-4 dark:border-white/10 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-300/60 pb-2 dark:border-white/10">
                    <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-[#bef264]">
                      <Coffee className="h-3.5 w-3.5 text-[#a3e635]" />
                      {trainingEnabled
                        ? isSi ? 'විවේක හා පුහුණුව' : 'Breaks & vtaper'
                        : isSi ? 'විවේක ලක්ෂ්‍ය' : 'Breaks'}
                    </span>
                    <div className="flex items-center gap-1">
                      {[5, 10, 15].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onTakeBreak(m)}
                          className="border border-slate-300/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-700 hover:border-[#a3e635] dark:border-white/15 dark:text-slate-200"
                        >
                          +{m}{minUnit}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-300">
                      {isSi ? 'විවේක' : 'Breaks'} ({doneBreaks}/{Math.max(4, breakBlocks.length)})
                    </span>
                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: Math.max(4, breakBlocks.length) }, (_, idx) => {
                        const targetBlk = breakBlocks[idx];
                        const filled = idx < doneBreaks;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              if (targetBlk) {
                                onBlockAction(targetBlk.id, filled ? 'undo' : 'done');
                              } else {
                                onTakeBreak(10);
                              }
                            }}
                            title={
                              targetBlk
                                ? filled ? 'Undo break' : 'Mark break done'
                                : 'Start 10m break'
                            }
                            className={`h-3 w-3 rounded-full border transition-colors ${
                              filled
                                ? 'border-[#a3e635] bg-[#a3e635]'
                                : 'border-slate-400/60 hover:border-[#a3e635] dark:border-white/25'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                  {trainingEnabled && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                        <Dumbbell className="h-3.5 w-3.5 text-[#a3e635]" />
                        {trainingShortLabel} ({doneTrain}/{Math.max(1, trainBlocks.length)})
                      </span>
                      <div className="flex items-center gap-1.5">
                        {Array.from({ length: Math.max(3, trainBlocks.length) }, (_, idx) => {
                          const targetTrain = trainBlocks[idx];
                          const filled = idx < doneTrain;
                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={!targetTrain}
                              onClick={() => {
                                if (targetTrain) {
                                  if (filled) onBlockAction(targetTrain.id, 'undo');
                                  else triggerBlockDone(targetTrain);
                                }
                              }}
                              title={
                                targetTrain
                                  ? filled ? 'Undo training' : 'Complete training block'
                                  : trainingShortLabel
                              }
                              className={`h-3 w-3 rounded-full border transition-colors disabled:opacity-45 ${
                                filled
                                  ? 'border-[#a3e635] bg-[#a3e635]'
                                  : 'border-slate-400/60 hover:border-[#a3e635] dark:border-white/25'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Column 3: Hour × 10-Min Precision Grid (05–23 × 10 | 20 | 30 | 40 | 50 | 60) */}
          <div className="glass-panel flex flex-col rounded-lg border border-slate-300/60 p-4 dark:border-white/10 lg:col-span-4 space-y-2.5">
            <div className="flex items-center justify-between border-b border-slate-300/60 pb-2 dark:border-white/10">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                <Clock className="h-3.5 w-3.5 text-[#a78bfa]" />
                <span>{isSi ? 'පැය × මිනිත්තු 10 ජාලය' : 'Hour × 10-Min Grid'}</span>
              </h3>
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                10m / col
              </span>
            </div>

            <div className="grid grid-cols-[28px_1fr] items-center gap-2 border-b border-slate-200/70 pb-1 font-mono text-[10px] text-slate-400 dark:border-white/10 dark:text-slate-500">
              <span className="text-right">{isSi ? 'පැය' : 'Hr'}</span>
              <div className="grid grid-cols-[repeat(6,minmax(0,1fr))] gap-1 text-center">
                {['10', '20', '30', '40', '50', '60'].map((lbl) => (
                  <span key={lbl}>{lbl}</span>
                ))}
              </div>
            </div>

            <div className="flex flex-1 flex-col justify-between gap-1">
              {(() => {
                const minHour = Math.min(5, ...blocks.map((b) => Math.floor(b.start / 60)));
                const maxHour = Math.max(23, ...blocks.map((b) => Math.floor(Math.max(0, b.end - 1) / 60)));
                const hours: number[] = [];
                for (let h = Math.max(0, minHour); h <= Math.min(25, maxHour); h++) {
                  hours.push(h);
                }
                return hours.map((hr) => {
                  const slots: Array<{ startCol: number; span: number; block: ScheduleBlock | null }> = [];
                  for (let col = 0; col < 6; col++) {
                    const slotStart = hr * 60 + col * 10;
                    const slotMid = slotStart + 5;
                    const match = blocks.find((b) => slotMid >= b.start && slotMid < b.end) || null;
                    const prev = slots[slots.length - 1];
                    if (prev && match && prev.block && prev.block.id === match.id) {
                      prev.span += 1;
                    } else {
                      slots.push({ startCol: col, span: 1, block: match });
                    }
                  }
                  return (
                    <div key={hr} className="grid grid-cols-[28px_1fr] items-center gap-2">
                      <span className="text-right font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                        {String(hr % 24).padStart(2, '0')}
                      </span>
                      <div className="grid grid-cols-[repeat(6,minmax(0,1fr))] gap-1">
                        {slots.map((seg) => {
                          const slotStart = hr * 60 + seg.startCol * 10;
                          const slotEnd = slotStart + seg.span * 10;
                          const isNowCell = isToday && nowMin >= slotStart && nowMin < slotEnd;
                          if (!seg.block) {
                            return (
                              <button
                                key={seg.startCol}
                                type="button"
                                onClick={onOpenAddModal}
                                title={`${formatClockTime(slotStart, clockFmt, lang)} — ${isSi ? 'සැසියක් එක් කරන්න' : 'Click to add block'}`}
                                className={`h-5 w-full min-w-0 rounded-[3px] border transition-colors ${
                                  isNowCell
                                    ? 'border-amber-400/80 bg-amber-400/15'
                                    : 'border-slate-200/80 bg-transparent hover:bg-slate-900/[0.05] dark:border-white/[0.08] dark:hover:bg-white/[0.06]'
                                }`}
                              />
                            );
                          }
                          const blk = seg.block;
                          const isSage =
                            blk.cat === 'vtaper' ||
                            blk.cat === 'class_session' ||
                            blk.cat === 'adaptive_buffer';
                          const isRun = blk.status === 'running';
                          const isDone = blk.status === 'completed';
                          const blkTitle = translateBlockTitle(
                            blk.title,
                            {
                              cat: blk.cat,
                              unitId: blk.unit,
                              customSubject: blk.customSubject,
                              stage: blk.stage,
                            },
                            lang,
                            plan,
                            db
                          );
                          return (
                            <button
                              key={seg.startCol}
                              type="button"
                              style={{ gridColumn: `span ${seg.span} / span ${seg.span}` }}
                              onClick={() => {
                                if (blk.status !== 'completed') {
                                  onBlockAction(blk.id, isRun ? 'pause' : 'start');
                                }
                              }}
                              title={`${blkTitle} (${formatClockTime(blk.start, clockFmt, lang)} – ${formatClockTime(blk.end, clockFmt, lang)})`}
                              className={`flex h-5 w-full min-w-0 items-center overflow-hidden rounded-[3px] border px-1 text-left font-mono text-[9px] font-medium transition-colors ${
                                isRun
                                  ? 'border-amber-400 bg-amber-400/30 text-amber-950 dark:text-amber-100'
                                  : isSage
                                    ? isDone
                                      ? 'border-[#a3e635]/40 bg-[#a3e635]/10 text-slate-500 opacity-60 dark:text-[#bef264]/70'
                                      : 'border-[#a3e635]/75 bg-[#a3e635]/20 text-lime-950 hover:bg-[#a3e635]/30 dark:text-[#bef264]'
                                    : isDone
                                      ? 'border-[#a78bfa]/40 bg-[#a78bfa]/10 text-slate-500 opacity-60 dark:text-[#c4b5fd]/70'
                                      : 'border-[#a78bfa]/75 bg-[#a78bfa]/20 text-violet-950 hover:bg-[#a78bfa]/30 dark:text-[#c4b5fd]'
                              } ${isNowCell ? 'ring-1 ring-white/60' : ''}`}
                            >
                              {seg.span >= 2 && (
                                <span className="truncate">{blkTitle}</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </section>
      ) : (
      <div className={`grid grid-cols-1 lg:grid-cols-12 ${isBentoTelemetry ? 'gap-5' : 'gap-6'}`}>
        {/* Timeline List */}
        <div
          className="space-y-2.5 lg:col-span-8"
          onDragOver={(e) => {
            if (draggedId) e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (!draggedId) return;
            const order = previewIds || blocks.map((x) => x.id);
            const targetIdx = order.indexOf(draggedId);
            const id = draggedId;
            setDraggedId(null);
            setPreviewIds(null);
            if (targetIdx >= 0) onReorderToSlot(id, targetIdx);
          }}
        >
          {/* Up Next / Active / Resume Paused Spotlight Card */}
          {recBlock && (
            <div className="glass-panel swiss-editorial-divider relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-slate-200/70 px-4 py-3.5 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative z-10 min-w-0">
                <div className="accent-text text-xs font-semibold">
                  {recBlock.status === 'running'
                    ? isSi ? 'සක්‍රීය සැසිය ක්‍රියාත්මකයි' : 'Active Session Running'
                    : recBlock.status === 'paused'
                      ? isSi ? 'විරාම ගත සැසිය යළි අරඹන්න' : 'Resume Paused Session'
                      : isSi ? 'ඊළඟට නිර්දේශිත සැසිය' : 'Up Next Recommended'}
                  <span className="mx-1.5">·</span>
                  <span className="font-mono tabular-nums">
                    {formatClockTime(recBlock.start, clockFmt, lang)} – {formatClockTime(recBlock.end, clockFmt, lang)}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {translateBlockTitle(
                    recBlock.title,
                    {
                      cat: recBlock.cat,
                      unitId: recBlock.unit,
                      customSubject: recBlock.customSubject,
                      stage: recBlock.stage,
                    },
                    lang,
                    plan,
                    db
                  )}
                </div>
              </div>
              {recBlock.status === 'running' ? (
                <button
                  type="button"
                  onClick={() => onBlockAction(recBlock.id, 'pause')}
                  className="glass-subtle relative z-10 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100 whitespace-nowrap shrink-0"
                >
                  <Pause className="h-3.5 w-3.5" />
                  {isSi ? 'විරාම කරන්න' : 'Pause Session'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onBlockAction(recBlock.id, 'start')}
                  className="accent-btn relative z-10 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <Play className="h-3.5 w-3.5" />
                  {recBlock.status === 'paused'
                    ? isSi ? 'දැන් යළි අරඹන්න' : 'Resume Now'
                    : isSi ? 'දැන් අරඹන්න' : 'Start Now'}
                </button>
              )}
            </div>
          )}

          {hiddenCompletedCount > 0 && (
            <div className="glass-subtle rounded-xl px-3.5 py-2 text-xs text-slate-500 dark:text-slate-400">
              {isSi
                ? `සැකසුම් මඟින් සම්පූර්ණ කළ සැසි ${hiddenCompletedCount} ක් සඟවා ඇත.`
                : `${hiddenCompletedCount} completed block${hiddenCompletedCount === 1 ? '' : 's'} hidden via Settings.`}
            </div>
          )}

          {displayBlocks.length === 0 ? (
            <div className="glass-panel swiss-editorial-divider rounded-2xl p-8 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {blocks.length > 0 && hiddenCompletedCount > 0
                  ? isSi
                    ? `${selectedDate} සඳහා සියලු සැසි ${hiddenCompletedCount} සම්පූර්ණ කර ඇත.`
                    : `All ${hiddenCompletedCount} blocks for ${selectedDate} are completed.`
                  : isSi
                    ? `${selectedDate} සඳහා සැලසුම් කළ සැසි නොමැත.`
                    : `No blocks scheduled for ${selectedDate}.`}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="accent-btn rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  {isSi ? 'පළමු සැසිය එක් කරන්න' : 'Add First Block'}
                </button>
                {!hasSetup && (
                  <button
                    type="button"
                    onClick={onOpenSetupModal}
                    className="glass-subtle rounded-lg px-4 py-2 text-xs font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200"
                  >
                    {isSi ? 'සැකසුම හෝ ගොනු ආයාත කරන්න' : 'Setup & Import Files'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            displayBlocks.map((b) => {
              const isDone = b.status === 'completed';
              const isRunning = b.status === 'running';
              const isPaused = b.status === 'paused';
              const isMissed = b.status === 'missed';
              const isUnsched = b.status === 'unscheduled';
              const immutable = isImmutableClass(b);
              const canDrag = !immutable && !isDone && !isRunning && !isMissed;
              const isDragging = draggedId === b.id;
              const xpDelta = getBlockXpDelta(b);
              const effMin = Math.round(getBlockEffectiveSec(b) / 60);
              const durMin = Math.max(10, b.end - b.start);
              const idealMin = b.ideal || durMin;
              const thDone = b.unit ? Boolean(db.theoryUnits?.[b.unit]) : false;

              const customTraining =
                db.routineBlueprint?.bodyTraining &&
                db.routineBlueprint.bodyTraining.style !== 'vtaper_calisthenics' &&
                db.routineBlueprint.bodyTraining.enabled
                  ? db.routineBlueprint.bodyTraining
                  : null;
              const isTrainingBlock = b.cat === 'vtaper' || (Boolean(customTraining) && b.cat === 'walk');
              const rawVtStage =
                b.cat === 'vtaper' && !customTraining && plan.vtaper.length > 0
                  ? plan.vtaper[Math.min(plan.vtaper.length - 1, Math.max(0, (b.stage || 1) - 1))]
                  : null;
              const vtStage = rawVtStage ? translateTrainingStage(rawVtStage, lang) : null;
              const activeExercises = customTraining
                ? isTrainingBlock
                  ? customTraining.exercises.map((ex) => translateExercise(ex, lang))
                  : []
                : vtStage?.exercises || [];
              const exerciseHeaderLabel = customTraining
                ? isSi
                  ? `${translateBlockTitle(customTraining.title, { cat: b.cat }, lang, plan, db)} (අභ්‍යාස ${activeExercises.length})`
                  : `${customTraining.title} (${activeExercises.length} drills)`
                : vtStage
                  ? isSi
                    ? `${vtStage.label} (ව්‍යායාම ${vtStage.exercises.length})`
                    : `${vtStage.label} (${vtStage.exercises.length} exercises)`
                  : '';
              const isNoPaywallCat =
                b.cat === 'adaptive_buffer' || b.cat === 'free_time' || b.cat === 'hobby';
              const isPenaltyFreeCat = b.cat === 'adaptive_buffer' || b.cat === 'free_time';

              const breakLeftSec =
                isDone && b.brk && isToday ? getBreakRemainingSec(b) : 0;
              const hasLiveBreak = Boolean(
                isDone &&
                  b.brk &&
                  isToday &&
                  breakLeftSec > 0 &&
                  (b.brkEndAt ? true : b.brk[0] <= nowMin && nowMin < b.brk[1])
              );

              return (
                <motion.div
                  key={b.id}
                  layout={draggedId ? 'position' : false}
                  transition={springTransition}
                  onDragOver={(e) => {
                    if (!draggedId) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (draggedId === b.id) return;
                    setPreviewIds((prev) => {
                      const base = prev ? [...prev] : blocks.map((x) => x.id);
                      const fromIdx = base.indexOf(draggedId);
                      const toIdx = base.indexOf(b.id);
                      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
                      base.splice(fromIdx, 1);
                      base.splice(toIdx, 0, draggedId);
                      return base;
                    });
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!draggedId) return;
                    const order = previewIds || blocks.map((x) => x.id);
                    const targetIdx = order.indexOf(draggedId);
                    const id = draggedId;
                    setDraggedId(null);
                    setPreviewIds(null);
                    if (targetIdx >= 0) onReorderToSlot(id, targetIdx);
                  }}
                  className="space-y-2.5"
                >
                  <SpotlightCard
                    spotlightColor={
                      isRunning
                        ? 'rgba(59, 130, 246, 0.16)'
                        : isDone
                          ? 'rgba(16, 185, 129, 0.10)'
                          : 'rgba(148, 163, 184, 0.08)'
                    }
                    draggable={canDrag}
                    onDragStart={(e) => {
                      if (!canDrag) {
                        e.preventDefault();
                        return;
                      }
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', b.id);
                      setDraggedId(b.id);
                      setPreviewIds(blocks.map((x) => x.id));
                    }}
                    onDragEnd={() => {
                      if (draggedId && previewIds) {
                        const targetIdx = previewIds.indexOf(draggedId);
                        const id = draggedId;
                        setDraggedId(null);
                        setPreviewIds(null);
                        if (targetIdx >= 0) onReorderToSlot(id, targetIdx);
                      } else {
                        setDraggedId(null);
                        setPreviewIds(null);
                      }
                    }}
                    className={`group rounded-2xl border p-4 transition-all duration-150 ${
                      canDrag ? 'cursor-grab active:cursor-grabbing' : ''
                    } ${
                      isDragging
                        ? 'scale-[1.01] border-[var(--accent-primary)] opacity-75 ring-2 ring-[var(--accent-primary)] shadow-2xl'
                        : isRunning
                          ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]'
                          : isMissed
                            ? 'border-rose-500/45 bg-rose-500/10'
                            : isDone
                              ? 'border-emerald-500/35'
                              : 'border-slate-200/70 dark:border-white/10'
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        {canDrag && (
                          <span
                            className="mt-0.5 shrink-0 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-200"
                            title={isSi ? 'අනුපිළිවෙල වෙනස් කිරීමට ඇදගෙන යන්න' : 'Drag anywhere in timeline to reorder'}
                            aria-hidden="true"
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                              {isUnsched
                                ? isSi ? 'සැලසුම් නොකළ' : 'Unscheduled'
                                : `${formatClockTime(b.start, clockFmt, lang)} – ${formatClockTime(b.end, clockFmt, lang)}`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{durMin}{minUnit}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {b.cat === 'class_session' && b.custom
                                ? isSi ? 'පන්ති අධ්‍යයන සැසිය' : 'Class Study Block'
                                : getCategoryLabel(b.cat, plan, db, b.customSubject, lang)}
                            </span>
                            {b.unit && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className={`font-mono ${isSi ? '' : 'uppercase'}`}>
                                  {translateUnitCode(b.unit, lang)}
                                  {thDone ? ' ✓' : ''}
                                </span>
                              </>
                            )}
                            {immutable && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{isSi ? 'ස්ථාවර නැංගුරම' : 'Fixed Anchor'}</span>
                              </>
                            )}
                          </div>

                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <div
                            className={`text-sm font-semibold ${
                              isDone
                                ? 'text-slate-500 line-through dark:text-slate-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {translateBlockTitle(
                              b.title,
                              {
                                cat: b.cat,
                                unitId: b.unit,
                                customSubject: b.customSubject,
                                stage: b.stage,
                              },
                              lang,
                              plan,
                              db
                            )}
                          </div>
                          {(() => {
                            const roiMult = b.unit ? getUnitExamRoiMultiplier(b.unit, db, plan) : 1;
                            if (!b.unit || roiMult < 1.25) return null;
                            return (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                                {roiMult.toFixed(1)}× ROI
                              </span>
                            );
                          })()}
                          {(() => {
                            const topicHint = b.unit ? topicWhyByUnit.get(b.unit) : undefined;
                            const whyText = isSi
                              ? b.whyThisTopicSi || topicHint?.whySi
                              : b.whyThisTopic || topicHint?.whyEn;
                            if (!whyText) return null;
                            return (
                              <button
                                type="button"
                                onClick={() => setExpandedWhyId(expandedWhyId === b.id ? null : b.id)}
                                title={whyText}
                                aria-label={isSi ? 'මෙම මාතෘකාව තෝරාගත් හේතුව' : 'Why this topic'}
                                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-slate-900/5 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-white/10 dark:hover:text-slate-200"
                              >
                                <Info className="h-3.5 w-3.5" />
                              </button>
                            );
                          })()}
                        </div>

                        {expandedWhyId === b.id && (() => {
                          const topicHint = b.unit ? topicWhyByUnit.get(b.unit) : undefined;
                          const whyText = isSi
                            ? b.whyThisTopicSi || topicHint?.whySi
                            : b.whyThisTopic || topicHint?.whyEn;
                          if (!whyText) return null;
                          return (
                            <div className="mt-1 rounded-lg border border-slate-200/70 bg-slate-900/[0.025] px-2.5 py-1.5 text-[11px] text-slate-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
                              <span className="accent-text font-semibold">
                                {isSi ? 'අද මේ මාතෘකාව: ' : 'Why this topic: '}
                              </span>
                              {whyText}
                            </div>
                          );
                        })()}

                        {b.ifCue && (isRunning || isPaused) && (
                          <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                            <Zap className="h-3 w-3 shrink-0" />
                            <span>
                              {isSi ? 'If-Then: ' : 'If-Then: '}
                              {b.ifCue}
                            </span>
                          </div>
                        )}

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                          {b.unit && topicWhyByUnit.get(b.unit)?.isWeak20 && (expandedWhyId === b.id || isRunning || isPaused) && (
                            <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                              <Target className="h-3 w-3" />
                              {isSi ? 'දුර්වල 20%' : 'Weak-20%'}
                            </span>
                          )}
                          {b.speedDrillSourceId && (
                            <span className="inline-flex items-center gap-1 rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                              {isSi ? 'වේග පුහුණුව' : 'Speed Drill'}
                            </span>
                          )}
                          {b.ignited2m && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              <Zap className="h-3 w-3" />
                              {isSi ? '2මි ජ්වලනය' : '2m Ignited'}
                            </span>
                          )}
                          {b.paperGate?.skipped && (
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              {isSi ? 'ලකුණු මඟහැරියා (50% XP)' : '50% XP (Marks Skipped)'}
                            </span>
                          )}
                          {isDone && (
                            <span className="font-mono font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                              {b.cat === 'adaptive_buffer'
                                ? isSi ? `විවේකය නිමයි · මිනි ${effMin} විවේකය` : `Break completed · ${effMin}m rest`
                                : b.cat === 'free_time'
                                  ? isSi ? `නිදහස් වේලාව නිමයි · මිනි ${effMin}` : `Free time completed · ${effMin}m`
                                  : isSi
                                    ? `සම්පූර්ණයි · ${effMin}${minUnit} / ${idealMin}${minUnit} වාර්තා විය · +${xpDelta} ${xpLabel}`
                                    : `Completed · ${effMin}m / ${idealMin}m logged · +${xpDelta} XP`}
                            </span>
                          )}
                          {isDone && b.retrievalCheck?.verified && (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              <Check className="h-3 w-3" />
                              {isSi ? 'මතක පරීක්ෂාව තහවුරුයි' : 'Recall Verified'}
                            </span>
                          )}
                          {(isRunning || isPaused) && (
                            <BlockLiveCountdown block={b} idealMin={idealMin} />
                          )}
                          {isMissed && !isNoPaywallCat && (
                            <span className="inline-flex items-center gap-1 font-mono font-medium tabular-nums text-rose-600 dark:text-rose-400">
                              <Lock className="h-3 w-3" />
                              {isSi
                                ? `මඟහැරුණි (${xpDelta} දඩය) · අගුල ඇරීමට: ලකුණු ${TRADE_COST.toLocaleString()}`
                                : `Missed (${xpDelta} XP penalty) · Paywall: ${TRADE_COST.toLocaleString()} XP to unlock`}
                            </span>
                          )}
                          {isMissed && b.cat === 'hobby' && (
                            <span className="font-mono font-medium text-slate-500 dark:text-slate-400">
                              {isSi ? 'විනෝදාංශය මඟහැරියා (දඩ ලකුණු 0)' : 'Hobby skipped (0 XP penalty)'}
                            </span>
                          )}
                          {isUnsched && (
                            <span className="text-amber-600 dark:text-amber-400">
                              {isSi
                                ? `අතිරික්තය (${b.reason === 'hour_cap' ? 'දැඩි පැය සීමාව ඉක්මවා ඇත' : 'නින්ද සීමාවට පෙර ඉඩ මදියි'})`
                                : `Overflow (${b.reason === 'hour_cap' ? 'beyond Hardcore hour cap' : 'no room before cutoff'})`}
                            </span>
                          )}
                        </div>

                        {/* Spaced-Retrieval Gate for Theory Completion XP */}
                        {isDone && b.retrievalCheck?.required && !b.retrievalCheck.verified && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const val = (retrievalDrafts[b.id] || '').trim();
                              const ok = onVerifyTheoryRetrieval?.(b.id, val);
                              if (ok) {
                                setRetrievalDrafts((prev) => {
                                  const next = { ...prev };
                                  delete next[b.id];
                                  return next;
                                });
                              }
                            }}
                            className="mt-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1 font-semibold text-amber-800 dark:text-amber-200">
                              <span>
                                {isSi
                                  ? `සිද්ධාන්ත මතක පරීක්ෂාව (+${b.retrievalCheck.withheldXp ?? 0} ${xpLabel} හා ඒකකය අගුළු හරින්න)`
                                  : `Spaced-Retrieval Gate (Unlock +${b.retrievalCheck.withheldXp ?? 0} bonus XP & mark theory covered)`}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input
                                type="text"
                                value={retrievalDrafts[b.id] || ''}
                                onChange={(e) =>
                                  setRetrievalDrafts((prev) => ({ ...prev, [b.id]: e.target.value }))
                                }
                                placeholder={
                                  isSi
                                    ? 'සටහන් නොබලා ප්‍රධාන සූත්‍රය/සංකල්පය 1 වැකියකින් ලියන්න (අකුරු 8+)...'
                                    : 'Write 1 key formula/concept from memory without notes (8+ chars)...'
                                }
                                className="min-w-[200px] flex-1 rounded-lg border border-amber-500/40 bg-white/90 px-2.5 py-1 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/70 dark:text-slate-100"
                              />
                              <button
                                type="submit"
                                className="accent-btn rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap"
                              >
                                {isSi ? 'තහවුරු කර XP ගන්න' : 'Verify Recall (+XP)'}
                              </button>
                            </div>
                          </form>
                        )}

                        {/* Expandable Training Exercise Checklist inside block */}
                        {isTrainingBlock && activeExercises.length > 0 && (
                          <div className="mt-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedVtId(expandedVtId === b.id ? null : b.id)
                              }
                              className="accent-text inline-flex items-center gap-1 text-xs font-medium hover:underline"
                            >
                              {expandedVtId === b.id ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                              {exerciseHeaderLabel}
                            </button>
                            {expandedVtId === b.id && (
                              <ul className="glass-subtle mt-2 space-y-1.5 rounded-xl p-3 text-xs">
                                {activeExercises.map((ex, idx) => (
                                  <li key={idx}>
                                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                                      {ex.name}
                                    </span>{' '}
                                    <span className="accent-text font-mono">
                                      — {ex.prescription}
                                    </span>
                                    <div className="muted-2xs">
                                      {ex.cue}
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                        </div>
                      </div>

                      {/* Controls */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {isMissed && b.cat === 'hobby' ? (
                          <button
                            type="button"
                            onClick={() => onBlockAction(b.id, 'unlock')}
                            className="glass-subtle inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            {isSi ? 'විනෝදාංශය යළි සකසන්න' : 'Restore Hobby'}
                          </button>
                        ) : isMissed && b.needsTrade && !isNoPaywallCat ? (
                          confirmUnlockId === b.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onBlockAction(b.id, 'unlock');
                                  setConfirmUnlockId(null);
                                }}
                                disabled={stats.xp < TRADE_COST}
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-40 whitespace-nowrap"
                              >
                                {isSi
                                  ? `තහවුරු -${TRADE_COST.toLocaleString()} ${xpLabel}`
                                  : `Confirm -${TRADE_COST.toLocaleString()} XP`}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmUnlockId(null)}
                                className="glass-subtle rounded-lg px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                              >
                                {isSi ? 'අවලංගු' : 'Cancel'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmUnlockId(b.id)}
                              disabled={stats.xp < TRADE_COST}
                              title={
                                stats.xp < TRADE_COST
                                  ? isSi
                                    ? `ලකුණු ${TRADE_COST.toLocaleString()} අවශ්‍යයි (ඔබ සතු ලකුණු ${stats.xp.toLocaleString()})`
                                    : `Need ${TRADE_COST.toLocaleString()} XP (you have ${stats.xp.toLocaleString()} XP)`
                                  : isSi
                                    ? `අගුල ඇරීමට ලකුණු ${TRADE_COST.toLocaleString()} වැය කරන්න`
                                    : `Spend ${TRADE_COST.toLocaleString()} XP to unlock`
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 disabled:opacity-40 dark:text-amber-300 whitespace-nowrap"
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              {isSi
                                ? `අගුල අරින්න (${TRADE_COST.toLocaleString()})`
                                : `Unlock (${TRADE_COST.toLocaleString()} XP)`}
                            </button>
                          )
                        ) : isDone ? (
                          <>
                            {b.unit && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onToggleUnitTheory(b.unit!)}
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                                    thDone
                                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                                      : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
                                  }`}
                                >
                                  <BookCheck className="h-3.5 w-3.5" />
                                  {thDone
                                    ? isSi ? 'සිද්ධාන්ත ආවරණය විය' : 'Theory Covered'
                                    : isSi ? 'සිද්ධාන්ත සලකුණු' : 'Mark Theory'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenUnitMarks(b.unit!)}
                                  className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
                                >
                                  <FileSpreadsheet className="h-3.5 w-3.5" />
                                  {isSi ? 'ලකුණු සටහන්' : 'Log Marks'}
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => onBlockAction(b.id, 'undo')}
                              title={
                                isPenaltyFreeCat
                                  ? isSi ? 'සැසිය ආපසු හරවන්න' : 'Revert block'
                                  : isSi
                                    ? `සැසිය ආපසු හරවන්න (දඩය ලකුණු -${PENALTY_UNDO})`
                                    : `Revert block to pending (-${PENALTY_UNDO} XP penalty)`
                              }
                              className="glass-subtle inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              {isPenaltyFreeCat
                                ? isSi ? 'ආපසු හරවන්න' : 'Undo'
                                : isSi ? `ආපසු (-${PENALTY_UNDO})` : `Undo (-${PENALTY_UNDO})`}
                            </button>
                          </>
                        ) : (
                          <div className="relative flex flex-wrap items-center gap-1.5">
                            {isRunning ? (
                              <button
                                type="button"
                                onClick={() => onBlockAction(b.id, 'pause')}
                                className="glass-subtle inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100 whitespace-nowrap"
                              >
                                <Pause className="h-3.5 w-3.5" />
                                {isSi ? 'විරාමය' : 'Pause'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onBlockAction(b.id, 'start')}
                                className="accent-btn inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                              >
                                <Play className="h-3.5 w-3.5" />
                                {isPaused ? (isSi ? 'යළි අරඹන්න' : 'Resume') : isSi ? 'අරඹන්න' : 'Start'}
                              </button>
                            )}

                            {(isRunning || isPaused) && (
                              <BlockDoneButton
                                block={b}
                                onDone={() => triggerBlockDone(b)}
                              />
                            )}

                            {confirmMissId === b.id && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onBlockAction(b.id, 'miss');
                                    setConfirmMissId(null);
                                  }}
                                  className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
                                >
                                  {isSi ? 'මඟහැරීම තහවුරු' : 'Confirm Miss'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmMissId(null)}
                                  className="glass-subtle rounded-lg px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                                >
                                  {isSi ? 'අවලංගු' : 'Cancel'}
                                </button>
                              </div>
                            )}

                            {/* Compact hover-only quick icon actions */}
                            {!isRunning && !isPaused && !isPenaltyFreeCat && (
                              <button
                                type="button"
                                onClick={() => onBlockAction(b.id, 'ignite_2m')}
                                title={isSi ? '2මි අරඹන්න' : '2m Ignite'}
                                aria-label={isSi ? '2මි අරඹන්න' : '2m Ignite'}
                                className="hidden sm:inline-flex items-center justify-center rounded-lg p-1.5 text-amber-600 opacity-0 transition-opacity hover:bg-amber-500/10 group-hover:opacity-100 focus-visible:opacity-100 dark:text-amber-300"
                              >
                                <Zap className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {!immutable && !isPenaltyFreeCat && (
                              <button
                                type="button"
                                onClick={() => onBlockAction(b.id, 'rollover_one')}
                                title={isSi ? 'හෙටට ගෙන යන්න' : 'Defer to tomorrow'}
                                aria-label={isSi ? 'හෙටට ගෙන යන්න' : 'Defer to tomorrow'}
                                className="hidden sm:inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 opacity-0 transition-opacity hover:bg-slate-200/50 hover:text-slate-700 group-hover:opacity-100 focus-visible:opacity-100 dark:hover:bg-white/10 dark:hover:text-slate-200"
                              >
                                <SkipForward className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {!immutable && (
                              <button
                                type="button"
                                onClick={() => onBlockAction(b.id, 'delete')}
                                title={isSi ? 'සැසිය මකන්න' : 'Delete block'}
                                aria-label={isSi ? 'සැසිය මකන්න' : 'Delete block'}
                                className="hidden sm:inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 opacity-0 transition-opacity hover:bg-slate-200/50 hover:text-rose-600 group-hover:opacity-100 focus-visible:opacity-100 dark:hover:bg-white/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}

                            {/* Overflow Menu Button */}
                            <div data-block-menu="true" className="relative">
                              <button
                                type="button"
                                onClick={() => {
                                  setCustomDurInput(String(durMin));
                                  setOpenMenuId(openMenuId === b.id ? null : b.id);
                                }}
                                aria-label={isSi ? 'තවත් ක්‍රියා' : 'More block actions'}
                                aria-expanded={openMenuId === b.id}
                                className="glass-subtle inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </button>

                              {openMenuId === b.id && (
                                <div className="glass-panel absolute right-0 top-9 z-30 w-56 rounded-xl border border-slate-200/80 p-1.5 shadow-xl dark:border-white/15">
                                  {!isRunning && !isPaused && !isPenaltyFreeCat && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        onBlockAction(b.id, 'ignite_2m');
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                                    >
                                      <Zap className="h-3.5 w-3.5 shrink-0" />
                                      <span>{isSi ? '2මි ක්ෂණිකව අරඹන්න' : '2m Ignite'}</span>
                                    </button>
                                  )}

                                  {!immutable && !isDone && onSetBlockDuration && (
                                    <div className="my-1 border-y border-slate-200/60 px-2 py-1.5 dark:border-white/10">
                                      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                        {isSi ? 'කාලසීමාව වෙනස් කරන්න' : 'Adjust Duration'}
                                      </div>
                                      <div className="flex flex-wrap gap-1">
                                        {[60, 120, 240, 420].map((m) => (
                                          <button
                                            key={m}
                                            type="button"
                                            onClick={() => {
                                              onSetBlockDuration(b.id, m);
                                              setOpenMenuId(null);
                                            }}
                                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                                              durMin === m
                                                ? 'accent-btn'
                                                : 'bg-slate-900/5 text-slate-700 hover:bg-slate-900/10 dark:bg-white/10 dark:text-slate-200'
                                            }`}
                                          >
                                            {m / 60}h
                                          </button>
                                        ))}
                                      </div>
                                      <form
                                        className="mt-1.5 flex items-center gap-1"
                                        onSubmit={(e) => {
                                          e.preventDefault();
                                          const parsed = Math.round(Number(customDurInput));
                                          if (Number.isFinite(parsed) && parsed >= 30 && parsed <= 480) {
                                            onSetBlockDuration(b.id, parsed);
                                            setOpenMenuId(null);
                                          }
                                        }}
                                      >
                                        <input
                                          type="number"
                                          min={30}
                                          max={480}
                                          step={15}
                                          value={customDurInput}
                                          onChange={(e) => setCustomDurInput(e.target.value)}
                                          className="w-16 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-slate-100"
                                        />
                                        <span className="text-[10px] text-slate-500">m</span>
                                        <button
                                          type="submit"
                                          className="ml-auto rounded bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white dark:bg-white dark:text-slate-900"
                                        >
                                          {isSi ? 'සකසන්න' : 'Set'}
                                        </button>
                                      </form>
                                    </div>
                                  )}

                                  {!immutable && !isPenaltyFreeCat && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        onBlockAction(b.id, 'rollover_one');
                                      }}
                                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-900/5 dark:text-slate-200 dark:hover:bg-white/10"
                                    >
                                      <span className="inline-flex items-center gap-2">
                                        <SkipForward className="h-3.5 w-3.5 shrink-0" />
                                        {isSi ? 'හෙටට ගෙන යන්න' : 'Defer to Tomorrow'}
                                      </span>
                                      {!isNoPaywallCat && (
                                        <span className="font-mono text-[10px] text-slate-400">-{PENALTY_DEFER}</span>
                                      )}
                                    </button>
                                  )}

                                  {b.cat !== 'adaptive_buffer' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        if (isNoPaywallCat) {
                                          onBlockAction(b.id, 'miss');
                                        } else {
                                          setConfirmMissId(b.id);
                                        }
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                                    >
                                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                      <span>{isNoPaywallCat ? (isSi ? 'මඟහරින්න' : 'Skip') : (isSi ? 'මඟහැරුණා' : 'Mark Missed')}</span>
                                    </button>
                                  )}

                                  {!immutable && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        onBlockAction(b.id, 'delete');
                                      }}
                                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                                    >
                                      <span className="inline-flex items-center gap-2">
                                        <Trash2 className="h-3.5 w-3.5 shrink-0" />
                                        {isSi ? 'සැසිය මකන්න' : 'Delete Block'}
                                      </span>
                                      {!isPenaltyFreeCat && (
                                        <span className="font-mono text-[10px] opacity-75">-{PENALTY_DELETE}</span>
                                      )}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </SpotlightCard>

                  {/* Inline Break Strip after completed blocks */}
                  {isDone && b.brk && (
                    <div
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-xs backdrop-blur-md ${
                        hasLiveBreak
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'glass-subtle text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <span className="font-medium">
                        {hasLiveBreak
                          ? isSi ? '● සක්‍රීය ප්‍රතිසාධන විවේකය' : '● Active Recovery Break'
                          : isSi ? 'ප්‍රතිසාධන විවේකය' : 'Recovery Break'}{' '}
                        ({b.brk[1] - b.brk[0]}{minUnit})
                      </span>
                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        {hasLiveBreak && (
                          <>
                            <BreakLiveLeftText block={b} />
                            <button
                              type="button"
                              onClick={() => onSkipBreak(b.id)}
                              className="rounded border border-emerald-500/40 px-2 py-0.5 font-sans text-xs font-semibold hover:bg-emerald-500/20"
                            >
                              {isSi ? 'විවේකය මඟහරින්න' : 'Skip Break'}
                            </button>
                          </>
                        )}
                        <span>
                          {formatClockTime(b.brk[0], clockFmt, lang)} – {formatClockTime(b.brk[1], clockFmt, lang)}
                        </span>
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })
          )}
        </div>

        {/* Right Sidebar: 3-Block Daily Paper Log + 4-Pillar Balance + Strength Training Routine */}
        <aside className="space-y-4 lg:col-span-4">
          {/* 3-Block Daily Paper Log (MCQ / Structured / Essay with Marks — clean hairline dividers, zero nested card-soup) */}
          <MagicCard className="rounded-2xl p-5">
            <div className="flex items-center justify-between border-b border-slate-200/60 pb-3 dark:border-white/10">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isSi ? 'දෛනික ප්‍රශ්න පත්‍ර හා ක්‍රියාත්මක සටහන' : 'Daily Paper & Execution Log'}
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {isSi ? `අධ්‍යයනය ${formatDurationSec(dayStudySec, lang)}` : `${formatDurationSec(dayStudySec, lang)} study`}
              </span>
            </div>

            {/* Three Dedicated Paper Section Rows: MCQ, Structured, Essay */}
            <div className="mt-3 divide-y divide-slate-200/50 dark:divide-white/10">
              {sectionMeta.map(({ key, title, defaultTotal }) => {
                const sec = paperSections[key];
                const pct =
                  sec.total > 0 ? Math.min(100, Math.round((sec.got / sec.total) * 100)) : null;

                return (
                  <div
                    key={key}
                    className="py-3 first:pt-1 last:pb-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {title}
                      </span>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          pct === null
                            ? 'text-slate-400'
                            : pct > 90
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : pct >= 70
                                ? 'accent-text'
                                : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {pct !== null
                          ? `${pct}% (${sec.got}/${sec.total})`
                          : isSi ? 'ලකුණු නැත' : 'No marks'}
                      </span>
                    </div>

                    <div className="mt-2 grid grid-cols-3 gap-2">
                      <label className="min-w-0 text-[11px] text-slate-500 dark:text-slate-400">
                        {isSi ? 'ප්‍රශ්න පත්‍ර' : 'Papers'}
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={sec.papers}
                          onChange={(e) =>
                            updatePaperSection(key, {
                              papers: Math.max(0, Math.round(Number(e.target.value) || 0)),
                            })
                          }
                          className="mt-0.5 w-full rounded border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                        />
                      </label>
                      <label className="min-w-0 text-[11px] text-slate-500 dark:text-slate-400">
                        {isSi ? 'ලැබුණු ලකුණු' : 'Marks Got'}
                        <input
                          type="number"
                          min={0}
                          value={sec.got}
                          onChange={(e) =>
                            updatePaperSection(key, {
                              got: Math.max(0, Number(e.target.value)),
                            })
                          }
                          className="mt-0.5 w-full rounded border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                        />
                      </label>
                      <label className="min-w-0 text-[11px] text-slate-500 dark:text-slate-400">
                        {isSi ? 'මුළු ලකුණු' : 'Out Of'}
                        <input
                          type="number"
                          min={1}
                          value={sec.total || defaultTotal}
                          onChange={(e) =>
                            updatePaperSection(key, {
                              total: Math.max(1, Number(e.target.value)),
                            })
                          }
                          className="mt-0.5 w-full rounded border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                        />
                      </label>
                    </div>

                    {/* Optional Syllabus Unit Sync */}
                    <div className="mt-2 flex items-center gap-1.5">
                      <AppSelect
                        value={sec.unitId || ''}
                        onValueChange={(val) =>
                          updatePaperSection(key, {
                            unitId: val || undefined,
                          })
                        }
                        ariaLabel={isSi ? 'ඒකකයක් සම්බන්ධ කරන්න' : 'Link unit (optional)'}
                        size="xs"
                        className="min-w-0 flex-1"
                        options={[
                          {
                            value: '',
                            label: isSi
                              ? 'ඒකකයක් සම්බන්ධ කරන්න (අත්‍යවශ්‍ය නොවේ)'
                              : 'Link unit (optional)',
                          },
                          ...scopedLinkUnits.map((u) => ({
                            value: u.id,
                            label: `${translateUnitCode(u.code, lang)} · ${translateUnitTitle(u.id, lang, u.title)}`,
                          })),
                        ]}
                      />
                      <AppSelect
                        value={sec.year || defaultPaperYear}
                        onValueChange={(val) => updatePaperSection(key, { year: val })}
                        ariaLabel={isSi ? `${title} වර්ෂය` : `${title} paper year`}
                        size="xs"
                        className="w-20 shrink-0 font-mono"
                        options={[
                          ...(!configuredYears.some(
                            (y) => String(y) === (sec.year || defaultPaperYear)
                          )
                            ? [
                                {
                                  value: sec.year || defaultPaperYear,
                                  label: sec.year || defaultPaperYear,
                                },
                              ]
                            : []),
                          ...configuredYears.map((y) => ({
                            value: String(y),
                            label: String(y),
                          })),
                        ]}
                      />
                      <button
                        type="button"
                        disabled={!sec.unitId || (sec.total || 0) <= 0}
                        onClick={() =>
                          sec.unitId &&
                          onSyncPaperSectionToUnit(
                            key,
                            sec.unitId,
                            (sec.year || defaultPaperYear).trim() || defaultPaperYear,
                            sec.got,
                            sec.total || defaultTotal
                          )
                        }
                        className="accent-btn rounded px-2 py-1 text-[11px] font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        {isSi ? 'සුරකින්න' : 'Save'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-200/60 pt-3 dark:border-white/10">
              <label className="text-xs text-slate-600 dark:text-slate-400">
                {isSi ? 'සම්පූර්ණ කළ මුළු ප්‍රශ්න' : 'Total Qs Done'}
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={day?.questionsDone ?? 0}
                  onChange={(e) =>
                    onUpdateDayLog({
                      questionsDone: Math.max(0, Math.round(Number(e.target.value) || 0)),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>

              <label className="text-xs text-slate-600 dark:text-slate-400">
                {isSi ? 'අතිරේක සම්පූර්ණ ප්‍රශ්න පත්‍ර' : 'Extra Full Papers'}
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={day?.extraFullPapers ?? 0}
                  onChange={(e) =>
                    onUpdateDayLog({
                      extraFullPapers: Math.max(0, Math.round(Number(e.target.value) || 0)),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
            </div>

            <label className="mt-3 block text-xs text-slate-600 dark:text-slate-400">
              {isSi ? 'වැරදි, දුර්වල ඒකක හා පුහුණු සටහන්' : 'Mistakes, Weak Topics & Workout Notes'}
              <textarea
                rows={3}
                value={day?.notes ?? ''}
                onChange={(e) => onUpdateDayLog({ notes: e.target.value })}
                placeholder={
                  isSi
                    ? 'දුර්වල සූත්‍ර, සුළු අතපසුවීම් හෝ ව්‍යායාම ප්‍රගතිය සටහන් කරන්න...'
                    : 'Log weak formulas, silly mistakes, or calisthenics progression...'
                }
                className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-2 text-sm text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
            </label>
          </MagicCard>

          {/* Daily Balance & Auto-Adaptive Pacing */}
          <MagicCard className="rounded-2xl p-5">
            <div className="flex items-center justify-between border-b border-slate-200/60 pb-3 dark:border-white/10">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isSi ? 'දෛනික සමතුලිතතාව' : 'Daily Balance'}
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {isSi
                  ? `සි ${breakdown.theoryMin}${minUnit} · ප්‍ර ${breakdown.practiceMin}${minUnit}`
                  : `Th ${breakdown.theoryMin}m · Pr ${breakdown.practiceMin}m`}
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              {pillarRows.slice(0, 5).map(([label, totMin]) => {
                const pct = Math.min(100, Math.round((totMin / Math.max(1, breakdown.totalMin)) * 100));
                return (
                  <div key={label}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 dark:text-slate-300">{label}</span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {totMin}{minUnit} ({pct}%)
                      </span>
                    </div>
                    {isBentoTelemetry ? (
                      <div className="mt-1.5 flex items-center gap-[3px]" aria-hidden="true">
                        {Array.from({ length: 24 }, (_, idx) => {
                          const filled = idx < Math.round((pct / 100) * 24);
                          return (
                            <span
                              key={idx}
                              className={`h-3 flex-1 rounded-[1px] transition-colors ${
                                filled ? 'bg-[var(--accent-primary)]' : 'bg-slate-300/60 dark:bg-white/12'
                              }`}
                            />
                          );
                        })}
                      </div>
                    ) : (
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
                        <div
                          className="h-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: 'var(--accent-primary)' }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {isBentoTelemetry && pillarRows.length > 0 && (() => {
              const matrixRows = pillarRows.slice(0, 5);
              const maxPillar = Math.max(1, ...matrixRows.map((r) => r[1]));
              return (
              <div className="mt-4 border-t border-slate-200/60 pt-3 dark:border-white/10">
                <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <span>{isSi ? 'තිත් අනුපාත සටහන' : 'Telemetry Matrix'}</span>
                  <span className="tabular-nums">{breakdown.totalMin}{minUnit}</span>
                </div>
                <div
                  className="grid gap-2"
                  style={{ gridTemplateColumns: `repeat(${matrixRows.length}, minmax(0, 1fr))` }}
                >
                  {matrixRows.map(([label, totMin]) => {
                    const litRows = Math.round((totMin / maxPillar) * 6);
                    return (
                      <div key={label} className="flex flex-col items-center gap-1.5 min-w-0">
                        <div className="grid grid-cols-2 gap-1" aria-hidden="true">
                          {Array.from({ length: 6 }, (_, rowIdx) => {
                            const active = 6 - rowIdx <= litRows && totMin > 0;
                            return (
                              <React.Fragment key={rowIdx}>
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    active ? 'bg-[var(--accent-primary)]' : 'bg-slate-300/50 dark:bg-white/10'
                                  }`}
                                />
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    active ? 'bg-[var(--accent-primary)]' : 'bg-slate-300/50 dark:bg-white/10'
                                  }`}
                                />
                              </React.Fragment>
                            );
                          })}
                        </div>
                        <span className="w-full truncate text-center font-mono text-[9px] text-slate-500 dark:text-slate-400">
                          {label.split(' ')[0]}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
              );
            })()}

            <div className="mt-4 space-y-1.5 border-t border-slate-200/60 pt-3 text-xs dark:border-white/10">
              {pillarRows.map(([label, totMin, detail]) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">{label}</span>
                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {totMin}{minUnit}{' '}
                    <span className="text-slate-400 dark:text-slate-500">({detail})</span>
                  </span>
                </div>
              ))}
            </div>

            {db.routineBlueprint?.autoAdaptEnabled !== false && adaptiveInsights.summaryLines.length > 0 && (
              <div className="glass-subtle mt-3 rounded-xl px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="accent-text font-semibold">{isSi ? 'ස්වයං-අනුගත: ' : 'Auto-Adapt: '}</span>
                {adaptiveInsights.summaryLines[0]}
              </div>
            )}
            {(behavioralInsights.avgStartLatencyMin !== null ||
              behavioralInsights.subjectMultipliers.length > 0) && (
              <div className="glass-subtle mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  {isSi ? 'චක්‍රය:' : 'Cycle:'} {behavioralInsights.optimalCycleWorkMin}/{behavioralInsights.optimalCycleBreakMin}{minUnit}
                </span>
                {behavioralInsights.avgStartLatencyMin !== null && (
                  <span className={behavioralInsights.avoidanceAlert ? 'text-rose-500 font-semibold' : ''}>
                    {isSi ? 'ප්‍රමාදය:' : 'Latency:'} {behavioralInsights.avgStartLatencyMin}{minUnit}
                  </span>
                )}
              </div>
            )}
          </MagicCard>

          {/* Daily Cut & Overload Check-In */}
          <MagicCard className="rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200/60 pb-2.5 dark:border-white/10">
              <div className="flex items-center gap-2">
                <Dumbbell className="accent-text h-4 w-4 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'දෛනික Cut & Overload පිරික්සුම' : 'Daily Cut & Overload Check-In'}
                </h3>
              </div>
              <span className="font-mono text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200">
                {bodyCheckInEval.hitsCount}/3
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  onUpdateDayLog({
                    bodyCheckIn: {
                      calorieDeficitHit: !bodyCheckInEval.calorieDeficitHit,
                    },
                  })
                }
                className={`flex items-center justify-between gap-1.5 rounded-xl border px-3 py-2 font-semibold transition ${
                  bodyCheckInEval.calorieDeficitHit
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-300/60 bg-white/50 text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'
                }`}
              >
                <span className="truncate">{isSi ? 'කැලරි අඩු ඉලක්කය' : 'Calorie Deficit Hit'}</span>
                {bodyCheckInEval.calorieDeficitHit && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateDayLog({
                    bodyCheckIn: {
                      overloadBeatLast: !bodyCheckInEval.overloadBeatLast,
                    },
                  })
                }
                className={`flex items-center justify-between gap-1.5 rounded-xl border px-3 py-2 font-semibold transition ${
                  bodyCheckInEval.overloadBeatLast
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-300/60 bg-white/50 text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'
                }`}
              >
                <span className="truncate">{isSi ? 'පෙර වාරය ඉක්මවීය' : 'Beat Last Session'}</span>
                {bodyCheckInEval.overloadBeatLast && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="text-slate-600 dark:text-slate-400">
                {isSi ? 'ශරීර බර (kg)' : 'Weight (kg)'}
                <input
                  type="number"
                  min={25}
                  max={250}
                  step={0.5}
                  value={day?.bodyCheckIn?.weightKg ?? ''}
                  placeholder="68"
                  onChange={(e) => {
                    const raw = e.target.value;
                    onUpdateDayLog({
                      bodyCheckIn: {
                        weightKg: raw === '' ? undefined : Number(raw),
                      },
                    });
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <label className="text-slate-600 dark:text-slate-400">
                {isSi ? 'ප්‍රෝටීන් (g)' : 'Protein (g)'}
                <input
                  type="number"
                  min={0}
                  max={500}
                  step={5}
                  value={day?.bodyCheckIn?.proteinGrams ?? ''}
                  placeholder={bodyCheckInEval.proteinTargetG ? String(bodyCheckInEval.proteinTargetG) : '110'}
                  onChange={(e) => {
                    const raw = e.target.value;
                    onUpdateDayLog({
                      bodyCheckIn: {
                        proteinGrams: raw === '' ? undefined : Number(raw),
                      },
                    });
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
            </div>

            <div className="glass-subtle flex items-center justify-between rounded-xl px-3 py-1.5 text-[11px]">
              <span className="text-slate-600 dark:text-slate-300">
                {bodyCheckInEval.proteinTargetG !== null
                  ? isSi
                    ? `ප්‍රෝටීන් ඉලක්කය (1.6×kg): ${bodyCheckInEval.proteinTargetG}g`
                    : `Protein target (1.6 × kg): ${bodyCheckInEval.proteinTargetG}g`
                  : isSi
                    ? 'ඉලක්කය ගණනයට බර (kg) යොදන්න (≥ 1.6×kg)'
                    : 'Enter weight (kg) to calculate 1.6× protein target'}
              </span>
              {bodyCheckInEval.proteinTargetG !== null && (
                <span
                  className={`font-mono font-semibold ${
                    bodyCheckInEval.proteinHit
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {bodyCheckInEval.proteinHit
                    ? isSi ? 'සපුරා ඇත' : 'Target Met'
                    : isSi ? 'අඩුයි' : 'Below Target'}
                </span>
              )}
            </div>
          </MagicCard>

          {/* Active Body Training Routine Card */}
          {(() => {
            const bt = db.routineBlueprint?.bodyTraining;
            if ((bt && (!bt.enabled || bt.style === 'none')) || (!bt && !activeVtStage)) {
              return (
                <MagicCard className="rounded-2xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {isSi ? 'සක්‍රීය විවේකය හා ප්‍රතිසාධනය' : 'Active Rest & Recovery'}
                      </h3>
                      <p className="muted-xs mt-0.5">
                        {isSi
                          ? 'දැනට ශරීර පුහුණු සැසි සැලසුම් කර නැත. සැකසුමෙන් ඕනෑම වේලාවක ව්‍යායාම එක් කරන්න.'
                          : 'No body training scheduled right now. Add workouts anytime in Setup.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenSetupModal}
                      className="glass-subtle rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100 whitespace-nowrap shrink-0"
                    >
                      {isSi ? 'සකසන්න' : 'Configure'}
                    </button>
                  </div>
                </MagicCard>
              );
            }
            const useCustomTraining = Boolean(
              bt && (bt.style !== 'vtaper_calisthenics' || !activeVtStage)
            );
            const localizedStage = activeVtStage ? translateTrainingStage(activeVtStage, lang) : null;
            const cardTitle =
              useCustomTraining && bt
                ? translateBlockTitle(bt.title, { cat: 'vtaper' }, lang, plan, db)
                : localizedStage?.label || (isSi ? 'ශරීර පුහුණුව' : 'Body Training');
            const cardSub =
              useCustomTraining && bt
                ? isSi
                  ? `${trainingShortLabel} · මිනි ${bt.durationMin} සැසිය`
                  : `${trainingShortLabel} · ${bt.durationMin}m split`
                : isSi
                  ? `සක්‍රීය පුහුණු අදියර · සැසි ${vtDoneCount} ක් වාර්තා විය`
                  : `Active Training Stage · ${vtDoneCount} sessions logged`;
            const exercises = (
              useCustomTraining && bt ? bt.exercises || [] : localizedStage?.exercises || []
            ).map((ex) => (useCustomTraining ? translateExercise(ex, lang) : ex));

            return (
              <MagicCard className="rounded-2xl p-5">
                <div className="border-b border-slate-200/60 pb-3 dark:border-white/10">
                  <div className="muted-xs">{cardSub}</div>
                  <h3 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {cardTitle}
                  </h3>
                </div>
                <ul className="mt-3 space-y-3">
                  {exercises.map((ex, i) => (
                    <li
                      key={i}
                      className="border-b border-slate-200/50 pb-2.5 last:border-0 last:pb-0 dark:border-white/10"
                    >
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {ex.name}
                      </div>
                      <div className="accent-text mt-0.5 font-mono text-xs">
                        {ex.prescription}
                      </div>
                      <div className="muted-xs mt-0.5">{ex.cue}</div>
                    </li>
                  ))}
                </ul>
              </MagicCard>
            );
          })()}
        </aside>
      </div>
      )}

      {/* Paper Completion Gate Modal */}
      {paperGateBlock &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
            <div className="glass-panel w-full max-w-md rounded-2xl border border-slate-300/60 p-5 shadow-2xl dark:border-white/15">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {isSi ? 'ප්‍රශ්න පත්‍ර ලකුණු හා වැරදි සටහන' : 'Past-Paper Marks & Mistake Gate'}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {isSi
                      ? '100% ලකුණු (XP) ලබා ගැනීමට ලකුණු ඇතුළත් කරන්න (මඟ හැරියහොත් 50% XP).'
                      : 'Log your marks for 100% XP and automatic speed-drill scheduling (skipping awards 50% XP).'}
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                      {isSi ? 'ලබාගත් ලකුණු' : 'Marks Scored'}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={paperGot}
                      onChange={(e) => {
                        setPaperGot(e.target.value);
                        setPaperGateErr(null);
                      }}
                      placeholder="e.g. 68"
                      className="w-full rounded-lg border border-slate-300/70 bg-white/90 px-3 py-2 font-mono text-slate-900 dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                      {isSi ? 'මුළු ලකුණු' : 'Out Of (Total)'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={paperTotal}
                      onChange={(e) => {
                        setPaperTotal(e.target.value);
                        setPaperGateErr(null);
                      }}
                      className="w-full rounded-lg border border-slate-300/70 bg-white/90 px-3 py-2 font-mono text-slate-900 dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-100"
                    />
                  </label>
                </div>

                {plan.units.length > 0 && (
                  <label className="block">
                    <span className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                      {isSi ? 'අදාළ ඒකකය (විකල්ප)' : 'Unit (optional)'}
                    </span>
                    <select
                      value={paperUnitId}
                      onChange={(e) => setPaperUnitId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300/70 bg-white/90 px-3 py-2 text-slate-900 dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-100"
                    >
                      <option value="">{isSi ? 'සාමාන්‍ය / මිශ්‍ර පත්‍රය' : 'General / Full Paper'}</option>
                      {plan.units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {translateUnitCode(u.id, lang)} · {translateUnitTitle(u.title, lang)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {(() => {
                  const g = Number(paperGot);
                  const tot = Math.max(1, Number(paperTotal) || 100);
                  const needsMistake = paperGot.trim() !== '' && Number.isFinite(g) && g / tot < 0.95;
                  if (!needsMistake) return null;
                  return (
                    <div className="space-y-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
                      <div className="font-semibold text-amber-800 dark:text-amber-200">
                        {isSi
                          ? '95% ට අඩු නිසා අවම වශයෙන් එක් වැරැද්දක් හා නිවැරදි කිරීමේ නීතියක් එක් කරන්න:'
                          : 'Score < 95% — log 1 mistake & fix rule for your Error-Fix queue:'}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['concept_gap', isSi ? 'සංකල්ප හිඩැස' : 'Concept Gap'],
                            ['speed_timeout', isSi ? 'වේගය / කාලය මදි' : 'Speed / Timeout'],
                            ['careless_slip', isSi ? 'අතපසුවීම' : 'Careless Slip'],
                            ['marking_keyword', isSi ? 'ලකුණු පද' : 'Marking Keyword'],
                          ] as Array<[MistakeRootCause, string]>
                        ).map(([rc, label]) => {
                          const active = paperRootCause === rc;
                          return (
                            <button
                              key={rc}
                              type="button"
                              onClick={() => setPaperRootCause(active ? '' : rc)}
                              className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                                active
                                  ? 'border-amber-600 bg-amber-600 text-white'
                                  : 'border-amber-500/40 bg-white/70 text-amber-900 hover:bg-amber-500/15 dark:bg-slate-900/60 dark:text-amber-200'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        value={paperMistakeReason}
                        onChange={(e) => {
                          setPaperMistakeReason(e.target.value);
                          setPaperGateErr(null);
                        }}
                        placeholder={isSi ? 'වැරදුණු හේතුව (උදා: ලකුණු කිරීමේදී සංඥා වැරදීම)' : 'Mistake reason (e.g. sign error in F=ma)'}
                        className="w-full rounded-lg border border-slate-300/70 bg-white/95 px-3 py-1.5 text-slate-900 dark:border-white/15 dark:bg-slate-900/90 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        value={paperFixRule}
                        onChange={(e) => setPaperFixRule(e.target.value)}
                        placeholder={isSi ? 'නිවැරදි කිරීමේ නීතිය (උදා: පළමුව දිශා ඊතල අඳින්න)' : 'Fix rule (e.g. draw free-body arrows before equations)'}
                        className="w-full rounded-lg border border-slate-300/70 bg-white/95 px-3 py-1.5 text-slate-900 dark:border-white/15 dark:bg-slate-900/90 dark:text-slate-100"
                      />
                    </div>
                  );
                })()}

                {paperGateErr && (
                  <div className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {paperGateErr}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPaperGateBlock(null)}
                    className="glass-subtle rounded-lg px-3 py-2 font-medium text-slate-700 dark:text-slate-300"
                  >
                    {isSi ? 'අවලංගු' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const blk = paperGateBlock;
                      setPaperGateBlock(null);
                      onBlockAction(blk.id, 'done', { paperCompletion: { skipped: true } });
                    }}
                    className="rounded-lg border border-amber-500/40 px-3 py-2 font-semibold text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                  >
                    {isSi ? 'මඟහරින්න (50% XP)' : 'Skip Marks (50% XP)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const g = Number(paperGot);
                      const tot = Number(paperTotal);
                      if (paperGot.trim() === '' || !Number.isFinite(g) || !Number.isFinite(tot) || tot <= 0 || g < 0 || g > tot) {
                        setPaperGateErr(
                          isSi
                            ? 'වලංගු ලකුණු සහ මුළු ලකුණු ඇතුළත් කරන්න.'
                            : 'Enter valid scored and total marks.'
                        );
                        return;
                      }
                      if (g / tot < 0.95 && paperMistakeReason.trim().length < 3) {
                        setPaperGateErr(
                          isSi
                            ? '95% ට අඩු නිසා කෙටි වැරදි හේතුවක් සටහන් කරන්න.'
                            : 'Log a brief mistake reason for scores below 95%.'
                        );
                        return;
                      }
                      const blk = paperGateBlock;
                      setPaperGateBlock(null);
                      onBlockAction(blk.id, 'done', {
                        paperCompletion: {
                          got: g,
                          total: tot,
                          ...(paperUnitId ? { unitId: paperUnitId } : {}),
                          ...(paperMistakeReason.trim() ? { mistakeReason: paperMistakeReason.trim() } : {}),
                          ...(paperFixRule.trim() ? { fixRule: paperFixRule.trim() } : {}),
                          ...(paperRootCause ? { rootCause: paperRootCause } : {}),
                        },
                      });
                    }}
                    className="accent-btn rounded-lg px-4 py-2 font-semibold"
                  >
                    {isSi ? 'ලකුණු සුරකින්න (100% XP)' : 'Save Marks (100% XP)'}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Pre-Completion Theory Retrieval Gate Modal */}
      {theoryGateBlock &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
            <div className="glass-panel w-full max-w-md rounded-2xl border border-slate-300/60 p-5 shadow-2xl dark:border-white/15">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {isSi ? 'සිද්ධාන්ත මතක පරීක්ෂාව (Spaced Retrieval)' : 'Theory Active-Recall Gate'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isSi
                  ? '100% XP සහ ඒකක සම්පූර්ණ ලකුණු සඳහා කෙටි සාරාංශයක් හෝ FSRS කාඩ්පතක් එක් කරන්න.'
                  : 'Complete active recall (3-bullet summary OR 1 FSRS flashcard) to unlock full Theory XP.'}
              </p>

              <div className="mt-3 flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setTheoryGateMode('summary');
                    setTheoryGateErr(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 font-semibold ${
                    theoryGateMode === 'summary'
                      ? 'accent-btn'
                      : 'glass-subtle text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isSi ? 'මතක සාරාංශය' : '3-Bullet Summary'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTheoryGateMode('fsrs');
                    setTheoryGateErr(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 font-semibold ${
                    theoryGateMode === 'fsrs'
                      ? 'accent-btn'
                      : 'glass-subtle text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isSi ? 'FSRS කාඩ්පතක් සාදන්න' : 'Create 1 FSRS Card'}
                </button>
              </div>

              <div className="mt-3 space-y-2.5 text-xs">
                {theoryGateMode === 'summary' ? (
                  <textarea
                    rows={4}
                    value={theorySummaryText}
                    onChange={(e) => {
                      setTheorySummaryText(e.target.value);
                      setTheoryGateErr(null);
                    }}
                    placeholder={
                      isSi
                        ? 'සටහන් නොබලා ප්‍රධාන සූත්‍ර හෝ කරුණු 3ක් ලියන්න...'
                        : 'Write 1–3 key formulas or takeaways from memory without looking at notes...'
                    }
                    className="w-full rounded-xl border border-slate-300/70 bg-white/90 p-3 text-slate-900 dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-100"
                  />
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={fsrsFront}
                      onChange={(e) => {
                        setFsrsFront(e.target.value);
                        setTheoryGateErr(null);
                      }}
                      placeholder={isSi ? 'ප්‍රශ්නය (Front)' : 'Front: Active-recall question / prompt'}
                      className="w-full rounded-lg border border-slate-300/70 bg-white/90 px-3 py-2 text-slate-900 dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-100"
                    />
                    <textarea
                      rows={2}
                      value={fsrsBack}
                      onChange={(e) => {
                        setFsrsBack(e.target.value);
                        setTheoryGateErr(null);
                      }}
                      placeholder={isSi ? 'පිළිතුර (Back)' : 'Back: Formula / concise answer'}
                      className="w-full rounded-lg border border-slate-300/70 bg-white/90 px-3 py-2 text-slate-900 dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-100"
                    />
                  </div>
                )}

                {theoryGateErr && (
                  <div className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {theoryGateErr}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setTheoryGateBlock(null)}
                    className="glass-subtle rounded-lg px-3 py-2 font-medium text-slate-700 dark:text-slate-300"
                  >
                    {isSi ? 'අවලංගු' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const blk = theoryGateBlock;
                      setTheoryGateBlock(null);
                      onBlockAction(blk.id, 'done', {});
                    }}
                    className="rounded-lg border border-amber-500/40 px-3 py-2 font-semibold text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                  >
                    {isSi ? 'පසුව (අර්ධ XP)' : 'Verify Later (Partial XP)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const blk = theoryGateBlock;
                      if (theoryGateMode === 'summary') {
                        if (theorySummaryText.trim().length < 8) {
                          setTheoryGateErr(
                            isSi
                              ? 'අවම වශයෙන් අකුරු 8 ක් වත් ලියන්න.'
                              : 'Enter at least 8 characters from recall.'
                          );
                          return;
                        }
                        setTheoryGateBlock(null);
                        onBlockAction(blk.id, 'done', {
                          retrievalResponse: theorySummaryText.trim(),
                        });
                      } else {
                        if (fsrsFront.trim().length < 3 || fsrsBack.trim().length < 3) {
                          setTheoryGateErr(
                            isSi
                              ? 'ප්‍රශ්නය සහ පිළිතුර දෙකම ඇතුළත් කරන්න.'
                              : 'Provide both card front question and back answer.'
                          );
                          return;
                        }
                        setTheoryGateBlock(null);
                        onBlockAction(blk.id, 'done', {
                          fsrsCard: {
                            front: fsrsFront.trim(),
                            back: fsrsBack.trim(),
                          },
                        });
                      }
                    }}
                    className="accent-btn rounded-lg px-4 py-2 font-semibold"
                  >
                    {isSi ? 'තහවුරු කර 100% XP ගන්න' : 'Verify & Claim 100% XP'}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 3-Tap Daily Cut & Overload Check-In Modal (Post-Workout) */}
      {fitnessGateOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
            <div className="glass-panel w-full max-w-sm rounded-2xl border border-slate-300/60 p-5 shadow-2xl dark:border-white/15">
              <div className="flex items-center gap-2">
                <Dumbbell className="accent-text h-5 w-5" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'දෛනික Cut & Overload සටහන' : 'Daily Cut & Overload Check-In'}
                </h3>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isSi
                  ? `ප්‍රෝටීන් ඉලක්කය: ${Math.round(1.6 * Math.max(35, Number(fitWeight) || 68))}g (1.6g/kg)`
                  : `Protein target: ${Math.round(1.6 * Math.max(35, Number(fitWeight) || 68))}g (1.6g × ${Math.max(35, Number(fitWeight) || 68)}kg)`}
              </p>

              <div className="mt-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFitDeficit((v) => !v)}
                    className={`rounded-xl border px-3 py-2 text-left font-semibold transition ${
                      fitDeficit
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'glass-subtle text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isSi ? 'කැලරි අඩු කිරීම' : 'Calorie Deficit'}: {fitDeficit ? 'Yes ✓' : 'No'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFitOverload((v) => !v)}
                    className={`rounded-xl border px-3 py-2 text-left font-semibold transition ${
                      fitOverload
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'glass-subtle text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isSi ? 'පසුගිය සැසිය පරාජය' : 'Beat Last Session'}: {fitOverload ? 'Yes ✓' : 'No'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                      {isSi ? 'ප්‍රෝටීන් (g)' : 'Protein (g)'}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={400}
                      value={fitProtein}
                      onChange={(e) => setFitProtein(e.target.value)}
                      className="w-full rounded-lg border border-slate-300/70 bg-white/90 px-3 py-2 font-mono text-slate-900 dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                      {isSi ? 'බර (kg)' : 'Weight (kg)'}
                    </span>
                    <input
                      type="number"
                      min={30}
                      max={250}
                      step="0.1"
                      value={fitWeight}
                      onChange={(e) => setFitWeight(e.target.value)}
                      className="w-full rounded-lg border border-slate-300/70 bg-white/90 px-3 py-2 font-mono text-slate-900 dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-100"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setFitnessGateOpen(false)}
                    className="glass-subtle rounded-lg px-3 py-2 font-medium text-slate-700 dark:text-slate-300"
                  >
                    {isSi ? 'පසුව' : 'Skip'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const weightKg = clamp(Math.round((Number(fitWeight) || 68) * 10) / 10, 30, 250);
                      const proteinGrams = clamp(Math.round(Number(fitProtein) || 0), 0, 400);
                      onUpdateDayLog({
                        bodyCheckIn: {
                          calorieDeficitHit: fitDeficit,
                          proteinGrams,
                          weightKg,
                          overloadBeatLast: fitOverload,
                        },
                      });
                      setFitnessGateOpen(false);
                    }}
                    className="accent-btn rounded-lg px-4 py-2 font-semibold"
                  >
                    {isSi ? 'සුරකින්න' : 'Save Check-In'}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
