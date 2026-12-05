import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckSquare, Search, SkipForward, Square, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  CategoryId,
  IntensityMode,
  PlanConfig,
  PlannerAction,
  ScheduleBlock,
  TrackType,
  WorklogDB,
} from '../types.ts';
import {
  EXAM_COMPLEXITY_PRESETS,
  describeComplexity,
  getActiveExamSubjects,
  getAllActiveSubjects,
  getUnitsForExamSubject,
} from '../lib/examPrep.ts';
import {
  getSubjectDisplayName,
  getTrainingShortLabel,
  getWakeMinForTrack,
  isTrainingEnabled,
  normalizeSubjectId,
} from '../lib/studyEngine.ts';
import {
  getDayCapacityInfo,
  getEffectiveBreakMin,
  getEffectiveIntensity,
  getPreferredSleepCutoff,
  isImmutableClass,
} from '../lib/scheduler.ts';
import { addDays, formatClock24, formatMin12, getNowMinutes, getTodayKey } from '../lib/time.ts';
import { clamp } from '../lib/math.ts';
import { getCatLabelI18n, getSubjectLabelI18n } from '../lib/i18n.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { translateBlockTitle, translateUnitCode, translateUnitTitle } from '../lib/scheduleI18n.ts';

export type WizardFlow = 'choose' | 'exam_prep' | 'add' | 'tune' | 'manage';

interface GuidedTaskWizardProps {
  db: WorklogDB;
  plan: PlanConfig;
  selectedDate: string;
  initialFlow?: WizardFlow;
  initialQuery?: string;
  onApply: (actions: PlannerAction[]) => void;
  onOpenExamForm?: () => void;
  onClose: () => void;
}

type ManageKind = 'break' | 'replan' | 'rollover' | 'resize' | 'remove';

const CLASS_DURATION_OPTIONS: number[] = Array.from({ length: 19 }, (_, i) => 60 + i * 30);

function formatHoursDuration(min: number, lang: 'en' | 'si' = 'en'): string {
  const hrs = min / 60;
  const u = lang === 'si' ? 'පැ' : 'h';
  return Number.isInteger(hrs) ? `${hrs}${u}` : `${hrs.toFixed(1)}${u}`;
}

const COMP_PRESET_SI: Record<number, { label: string; shortLabel: string }> = {
  25: { label: '25% මූලික මට්ටම', shortLabel: 'මූලික' },
  35: { label: '35% උසස් පෙළ ප්‍රශ්න පත්‍රය', shortLabel: 'උසස් පෙළ පත්‍රය' },
  40: { label: '40% උසස් පෙළ ඉහළ මට්ටම', shortLabel: 'ඉහළ උසස් පෙළ' },
  45: { label: '45% පාසල් වාර පරීක්ෂණය', shortLabel: 'පාසල් පත්‍රය' },
  52: { label: '52% උසස් පාසල් මට්ටම', shortLabel: 'උසස් පාසල්' },
  60: { label: '60% ඔලිම්පියාඩ් මට්ටම', shortLabel: 'ඔලිම්පියාඩ්' },
  75: { label: '75% දැඩි ඔලිම්පියාඩ්', shortLabel: 'දැඩි ඔලිම්පියාඩ්' },
  85: { label: '85% විශ්වවිද්‍යාල පාලම', shortLabel: 'විශ්වවිද්‍යාල' },
  95: { label: '95% ආචාර්ය උපාධි මට්ටම', shortLabel: 'ආචාර්ය උපාධි' },
};

function describeComplexityUi(pct: number, isSi: boolean): { shortLabel: string; fullLabel: string } {
  if (!isSi) return describeComplexity(pct);
  const c = clamp(Math.round(pct), 10, 100);
  if (c <= 30) {
    return { shortLabel: 'මූලික', fullLabel: 'මූලික සංකල්ප අභ්‍යාස (මූලික සිද්ධාන්ත හා ආරම්භක ගැටලු)' };
  }
  if (c <= 39) {
    return { shortLabel: 'උසස් පෙළ පත්‍රය', fullLabel: 'උසස් පෙළ ජාතික ප්‍රශ්න පත්‍ර සම්මත මට්ටම' };
  }
  if (c <= 44) {
    return { shortLabel: 'ඉහළ උසස් පෙළ', fullLabel: 'උසස් පෙළ ඉහළ මට්ටම (ගැඹුරු ව්‍යුහගත හා රචනා ගැටලු)' };
  }
  if (c <= 51) {
    return { shortLabel: 'පාසල් පත්‍රය', fullLabel: 'පාසල් වාර පරීක්ෂණ මට්ටම (සංකීර්ණ හරඹ හා කාල පාලනය)' };
  }
  if (c <= 59) {
    return { shortLabel: 'පූර්ව-ඔලිම්පියාඩ්', fullLabel: 'පූර්ව-ඔලිම්පියාඩ් අතරමැදි මට්ටම' };
  }
  if (c <= 72) {
    return { shortLabel: 'ඔලිම්පියාඩ්', fullLabel: 'ඔලිම්පියාඩ් තරඟකාරී ගැටලු විසඳුම් මට්ටම' };
  }
  if (c <= 89) {
    return { shortLabel: 'උසස් ඔලිම්පියාඩ්', fullLabel: 'උසස් ඔලිම්පියාඩ් / විශ්වවිද්‍යාල මට්ටමේ ව්‍යුත්පන්න' };
  }
  return { shortLabel: 'ආචාර්ය උපාධි', fullLabel: 'ආචාර්ය උපාධි පර්යේෂණ මට්ටමේ ගැඹුරු සාධන' };
}

function getStepSequence(
  flow: WizardFlow,
  opts: {
    addCat: CategoryId;
    tuneIntensity: IntensityMode | null;
    currentIntensity: IntensityMode;
    manageKind: ManageKind;
    examIncludeTheory: boolean;
    hasExamUnits?: boolean;
  }
): string[] {
  if (flow === 'choose') return ['choose'];
  if (flow === 'exam_prep') {
    return [
      'exam_subject',
      'exam_date',
      'exam_depth',
      'exam_theory',
      ...(opts.examIncludeTheory && opts.hasExamUnits !== false ? ['exam_units'] : []),
      'exam_papers',
      'review',
    ];
  }
  if (flow === 'add') {
    const steps = ['add_cat'];
    if (/^(maths|physics|chem)_(theory|practice)$/.test(opts.addCat)) {
      steps.push('add_unit');
    } else if (opts.addCat === 'class_session') {
      steps.push('add_class_name');
    }
    steps.push('add_dur', 'add_time');
    return [...steps, 'review'];
  }
  if (flow === 'tune') {
    const steps = ['tune_track', 'tune_intensity'];
    if ((opts.tuneIntensity ?? opts.currentIntensity) === 'hard') {
      steps.push('tune_hours');
    }
    steps.push('tune_break_sleep', 'review');
    return steps;
  }
  if (flow === 'manage') {
    const steps = ['manage_action'];
    if (opts.manageKind === 'break') steps.push('manage_break_len');
    if (opts.manageKind === 'resize' || opts.manageKind === 'remove') steps.push('manage_target');
    if (opts.manageKind === 'resize') steps.push('manage_resize_min');
    steps.push('review');
    return steps;
  }
  return ['choose'];
}

export const GuidedTaskWizard: React.FC<GuidedTaskWizardProps> = ({
  db,
  plan,
  selectedDate,
  initialFlow = 'choose',
  initialQuery = '',
  onApply,
  onOpenExamForm,
  onClose,
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const minUnit = isSi ? 'මි' : 'm';
  const hourUnit = isSi ? 'පැ' : 'h';
  const today = getTodayKey();
  const day = db.days[selectedDate];
  const track: TrackType = day?.track || 'home';
  const blocks: ScheduleBlock[] = day?.[track] || [];
  const currentIntensity = getEffectiveIntensity(day, db);
  const currentBreak = getEffectiveBreakMin(day, db, plan);
  const currentCutoff = getPreferredSleepCutoff(day, db);
  const capInfo = getDayCapacityInfo(selectedDate, day, db, plan);

  const movableBlocks = useMemo(
    () =>
      blocks.filter(
        (b) => !isImmutableClass(b) && ['pending', 'paused', 'unscheduled'].includes(b.status)
      ),
    [blocks]
  );

  const isAlLevel =
    !db.academicProfile?.educationLevel || db.academicProfile.educationLevel === 'al';
  const activeSubjects = useMemo(() => getAllActiveSubjects(db, plan), [db, plan]);
  const activeExamSubjects = useMemo(() => getActiveExamSubjects(db, plan), [db, plan]);
  const unitBackedSubjects = useMemo(
    () =>
      activeExamSubjects.filter((s) =>
        plan.units.some((u) => normalizeSubjectId(u.subject) === s)
      ),
    [activeExamSubjects, plan.units]
  );
  const unitBackedSet = useMemo(() => new Set(unitBackedSubjects), [unitBackedSubjects]);
  const hasMaths = unitBackedSet.has('maths');
  const hasPhysics = unitBackedSet.has('physics');
  const hasChemistry = unitBackedSet.has('chemistry');
  const hasIct = activeSubjects.includes('ict');
  const nonNieSubjects = useMemo(
    () => activeSubjects.filter((s) => !unitBackedSet.has(normalizeSubjectId(s))),
    [activeSubjects, unitBackedSet]
  );
  const activeMathsPart = db.academicProfile?.mathsPart || 'all';
  const trainingEnabled = isTrainingEnabled(db);
  const trainingShortLabel = getTrainingShortLabel(db, lang);
  const hasSchoolConfigured = db.routineBlueprint?.hasSchool !== false;

  const defaultExamSubject: string = hasMaths
    ? activeMathsPart === 'pure'
      ? 'pure_maths'
      : activeMathsPart === 'applied'
        ? 'applied_maths'
        : 'maths'
    : unitBackedSubjects[0] || activeSubjects[0] || 'all';

  const defaultAddCat: CategoryId = hasMaths
    ? 'maths_theory'
    : hasPhysics
      ? 'physics_theory'
      : hasChemistry
        ? 'chem_theory'
        : 'special_study';

  // Flow state
  const [flow, setFlow] = useState<WizardFlow>(initialFlow);
  const [stepIdx, setStepIdx] = useState(0);

  // Exam Prep flow state (scoped to active Academic Setup)
  const [examSubject, setExamSubject] = useState<string>(defaultExamSubject);
  const [examDate, setExamDate] = useState<string>(
    db.routineBlueprint?.targetExamDate || addDays(today, 14)
  );
  const [examDepth, setExamDepth] = useState<number>(isAlLevel ? 35 : 45);
  const [examIncludeTheory, setExamIncludeTheory] = useState<boolean>(true);
  const [examSelectedUnitIds, setExamSelectedUnitIds] = useState<string[]>(() =>
    getUnitsForExamSubject(plan.units, defaultExamSubject, undefined, activeExamSubjects).map(
      (u) => u.id
    )
  );
  const [examUnitFilter, setExamUnitFilter] = useState<string>('');
  const [examPapers, setExamPapers] = useState<number>(5);

  const examSubjectUnits = useMemo(
    () => getUnitsForExamSubject(plan.units, examSubject, undefined, activeExamSubjects),
    [plan.units, examSubject, activeExamSubjects]
  );

  useEffect(() => {
    setExamSelectedUnitIds(examSubjectUnits.map((u) => u.id));
    setExamUnitFilter('');
  }, [examSubject, examSubjectUnits]);

  // Add Block flow state
  const [addCat, setAddCat] = useState<CategoryId>(defaultAddCat);
  const [addUnit, setAddUnit] = useState<string>('');
  const [addUnitFilter, setAddUnitFilter] = useState<string>('');
  const [addClassTitle, setAddClassTitle] = useState<string>('');
  const [addCustomSubj, setAddCustomSubj] = useState<string>(() =>
    nonNieSubjects[0] ? getSubjectDisplayName(nonNieSubjects[0], db) : ''
  );
  const [addDur, setAddDur] = useState<number>(60);
  const [addStartTime, setAddStartTime] = useState<string>('');

  // Tune Today flow state
  const [tuneTrack, setTuneTrack] = useState<TrackType | null>(null);
  const [tuneIntensity, setTuneIntensity] = useState<IntensityMode | null>(null);
  const [tuneHours, setTuneHours] = useState<number | null>(null);
  const [tuneBreak, setTuneBreak] = useState<number | null>(null);
  const [tuneCutoffMin, setTuneCutoffMin] = useState<number | null>(null);

  // Manage flow state
  const [manageKind, setManageKind] = useState<ManageKind>('replan');
  const [manageBreakMin, setManageBreakMin] = useState<number>(currentBreak);
  const [manageTargetId, setManageTargetId] = useState<string>(() => movableBlocks[0]?.id || '');
  const [manageResizeMin, setManageResizeMin] = useState<number>(60);

  const steps = useMemo(
    () =>
      getStepSequence(flow, {
        addCat,
        tuneIntensity,
        currentIntensity,
        manageKind,
        examIncludeTheory,
        hasExamUnits: examSubjectUnits.length > 0,
      }),
    [
      flow,
      addCat,
      tuneIntensity,
      currentIntensity,
      manageKind,
      examIncludeTheory,
      examSubjectUnits.length,
    ]
  );

  const currentStep = steps[Math.min(stepIdx, steps.length - 1)] || 'choose';
  const progressPct = Math.round(((Math.min(stepIdx, steps.length - 1) + 1) / steps.length) * 100);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const goNext = () => {
    setStepIdx((i) => Math.min(steps.length - 1, i + 1));
  };

  const goBack = () => {
    if (stepIdx > 0) {
      setStepIdx((i) => i - 1);
    } else if (flow !== 'choose') {
      setFlow('choose');
      setStepIdx(0);
    }
  };

  const selectFlow = (nextFlow: WizardFlow) => {
    setFlow(nextFlow);
    setStepIdx(0);
  };

  // Build deterministic PlannerAction[] + readable preview lines
  const builtPlan = useMemo((): { actions: PlannerAction[]; lines: string[] } => {
    const subjDisplay = (key: string) => getSubjectLabelI18n(key, lang, getSubjectDisplayName(key, db));
    if (flow === 'exam_prep') {
      const subjLabel =
        examSubject === 'applied_maths'
          ? subjDisplay('applied_maths')
          : examSubject === 'pure_maths'
            ? subjDisplay('pure_maths')
            : examSubject === 'maths'
              ? subjDisplay('maths')
              : examSubject === 'all'
                ? activeSubjects.map((s) => subjDisplay(s)).join(' + ')
                : subjDisplay(examSubject);
      const compInfo = describeComplexityUi(examDepth, isSi);
      const safePapers = Math.max(0, Math.round(examPapers));
      return {
        actions: [
          {
            do: 'exam_prep',
            subject: examSubject,
            targetDate: examDate,
            complexityPct: examDepth,
            includeTheory: examIncludeTheory,
            targetPapers: safePapers,
            selectedUnitIds: examIncludeTheory ? examSelectedUnitIds : [],
          },
        ],
        lines: isSi
          ? [
              `විෂයය: ${subjLabel}`,
              `විභාග දිනය: ${examDate} (${examDepth}% · ${compInfo.shortLabel})`,
              `ආවරණය: ${
                examIncludeTheory
                  ? examSelectedUnitIds.length > 0
                    ? `තෝරාගත් පාඩම් ${examSelectedUnitIds.length} + `
                    : 'අවධාන අධ්‍යයන සැසි + '
                  : 'ප්‍රශ්න පත්‍ර පමණයි · '
              }පසුගිය ප්‍රශ්න පත්‍ර ${safePapers}`,
            ]
          : [
              `Subject: ${subjLabel}`,
              `Exam Date: ${examDate} (${examDepth}% · ${compInfo.shortLabel})`,
              `Coverage: ${
                examIncludeTheory
                  ? examSelectedUnitIds.length > 0
                    ? `${examSelectedUnitIds.length} selected lesson${examSelectedUnitIds.length === 1 ? '' : 's'} + `
                    : 'Focused study blocks + '
                  : 'Papers only · '
              }${safePapers} past paper${safePapers === 1 ? '' : 's'}`,
            ],
      };
    }

    if (flow === 'add') {
      const selectedUnitObj = plan.units.find((u) => u.id === addUnit);
      const isClassBlock = addCat === 'class_session';
      const title = selectedUnitObj
        ? isSi
          ? `සිද්ධාන්ත පුනරීක්ෂණය: ${translateUnitTitle(selectedUnitObj.id, 'si', selectedUnitObj.title)}`
          : `Rapid Theory Sweep: ${selectedUnitObj.title}`
        : isClassBlock
          ? addClassTitle.trim() || (isSi ? 'පන්ති සැසිය' : 'Class Session')
          : addCat === 'hobby'
            ? db.routineBlueprint?.hobbies?.[0]?.title
              ? translateBlockTitle(db.routineBlueprint.hobbies[0].title, { cat: 'hobby' }, lang, plan, db)
              : isSi ? 'විනෝදාංශ සැසිය' : 'Hobby & Personal Interest'
            : addCat === 'free_time'
              ? isSi ? 'නිදහස් කාලය හා විවේකය' : 'Free Time & Rest'
              : addCat === 'vtaper' && db.routineBlueprint?.bodyTraining?.title
                ? translateBlockTitle(db.routineBlueprint.bodyTraining.title, { cat: 'vtaper' }, lang, plan, db)
                : addCat === 'special_study' && addCustomSubj
                  ? isSi ? `${addCustomSubj} අධ්‍යයනය` : `${addCustomSubj} Study`
                  : addCat === 'special_study' && hasIct
                    ? isSi ? 'තොරතුරු තාක්ෂණ සිද්ධාන්ත හා පත්‍ර' : 'ICT Theory & Past Paper Study'
                    : getCatLabelI18n(addCat, lang, plan.categories[addCat]?.label || 'Study Block');
      const safeDur = isClassBlock
        ? clamp(Math.round(addDur / 30) * 30, 60, 600)
        : addDur;
      const durLabel = isClassBlock
        ? `${formatHoursDuration(safeDur, lang)} (${safeDur}${minUnit})`
        : `${safeDur}${minUnit}`;
      let startFormatted: string | undefined;
      let startDisplay: string | undefined;
      if (addStartTime) {
        const [hh, mm] = addStartTime.split(':').map(Number);
        if (Number.isFinite(hh) && Number.isFinite(mm)) {
          startFormatted = formatMin12(hh * 60 + mm);
          startDisplay = formatMin12(hh * 60 + mm, lang);
        }
      }
      return {
        actions: [
          {
            do: 'add',
            cat: addCat,
            unit: addUnit || null,
            title,
            minutes: safeDur,
            start: startFormatted,
            pin: Boolean(startFormatted),
            ...(addCat === 'special_study' && addCustomSubj ? { customSubject: addCustomSubj } : {}),
          },
        ],
        lines: isSi
          ? [
              `සැසිය: ${title} (${durLabel})`,
              `වේලාව: ${startDisplay || 'ඊළඟ හිස් ඉඩට ස්වයංක්‍රීයව එක් වේ'}`,
            ]
          : [
              `Block: ${title} (${durLabel})`,
              `Timing: ${startDisplay ? `${startDisplay}` : 'Auto-packed into next free slot'}`,
            ],
      };
    }

    if (flow === 'tune') {
      const actions: PlannerAction[] = [];
      const lines: string[] = [];
      if (tuneTrack) {
        actions.push({ do: 'day_type', track: tuneTrack });
        lines.push(
          isSi
            ? `දින වර්ගය: ${tuneTrack === 'class' ? (hasSchoolConfigured ? 'පාසල් දිනය' : 'පන්ති දිනය') : 'නිවසේ දිනය'}`
            : `Day type: ${tuneTrack === 'class' ? (hasSchoolConfigured ? 'School Day' : 'Class Day') : 'Home Day'}`
        );
      }
      if (tuneIntensity) {
        actions.push({ do: 'mode', mode: tuneIntensity });
        lines.push(
          isSi
            ? `තීව්‍රතාව: ${tuneIntensity === 'hard' ? 'දැඩි' : tuneIntensity === 'light' ? 'සැහැල්ලු' : 'සාමාන්‍ය'}`
            : `Intensity: ${tuneIntensity === 'hard' ? 'Hardcore' : tuneIntensity === 'light' ? 'Light' : 'Standard'}`
        );
      }
      if (tuneHours !== null && (tuneIntensity ?? currentIntensity) === 'hard') {
        actions.push({ do: 'hardcore_hours', hours: tuneHours });
        lines.push(
          isSi
            ? `දැඩි දෛනික කාල සීමාව: ${tuneHours}${hourUnit}`
            : `Hardcore daily budget: ${tuneHours}h`
        );
      }
      if (tuneBreak !== null) {
        actions.push({ do: 'breaklen', minutes: tuneBreak });
        lines.push(isSi ? `විවේක කාලය: ${tuneBreak}${minUnit}` : `Break length: ${tuneBreak}m`);
      }
      if (tuneCutoffMin !== null) {
        actions.push({ do: 'cutoff', cutoff: formatMin12(tuneCutoffMin) });
        lines.push(
          isSi
            ? `නින්දට යන ඉලක්කය: ${formatMin12(tuneCutoffMin, lang)}`
            : `Sleep target: ${formatMin12(tuneCutoffMin, lang)}`
        );
      }
      if (actions.length === 0) {
        actions.push({ do: 'replan' });
        lines.push(
          isSi
            ? 'වෙනස්කම් තෝරා නැත — දැනට පවතින සැකසුම් අනුව කාලසටහන යළි සකසයි.'
            : 'No overrides picked — re-pack schedule with current settings.'
        );
      }
      return { actions, lines };
    }

    if (flow === 'manage') {
      if (manageKind === 'break') {
        return {
          actions: [{ do: 'break', minutes: manageBreakMin }],
          lines: [
            isSi
              ? `දැන් සිට මිනිත්තු ${manageBreakMin} ක සක්‍රීය විවේකයක් අරඹන්න.`
              : `Start a ${manageBreakMin}m active break from now.`,
          ],
        };
      }
      if (manageKind === 'replan') {
        return {
          actions: [{ do: 'replan' }],
          lines: [
            isSi
              ? `${selectedDate} සඳහා ඉතිරි සියලු සැසි පිළිවෙළට අසුරන්න.`
              : `Pack all remaining blocks cleanly on ${selectedDate}.`,
          ],
        };
      }
      if (manageKind === 'rollover') {
        return {
          actions: [{ do: 'rollover' }],
          lines: [
            isSi
              ? `${selectedDate} දින අතිරික්ත සැසි හෙට දිනට ගෙන යන්න.`
              : `Move overflow blocks from ${selectedDate} to tomorrow.`,
          ],
        };
      }
      const blk = movableBlocks.find((b) => b.id === manageTargetId) || movableBlocks[0];
      if (!blk) {
        return {
          actions: [],
          lines: [isSi ? 'වෙනස් කළ හැකි සැසියක් නොමැත.' : 'No movable block available.'],
        };
      }
      const blkTitle = translateBlockTitle(
        blk.title,
        { cat: blk.cat, unitId: blk.unit, customSubject: blk.customSubject, stage: blk.stage },
        lang,
        plan,
        db
      );
      if (manageKind === 'resize') {
        return {
          actions: [{ do: 'resize', id: blk.id, title: blk.title, minutes: manageResizeMin }],
          lines: [
            isSi
              ? `"${blkTitle}" සැසිය මිනිත්තු ${manageResizeMin} දක්වා වෙනස් කරන්න.`
              : `Resize "${blkTitle}" to ${manageResizeMin} minutes.`,
          ],
        };
      }
      return {
        actions: [{ do: 'remove', id: blk.id, title: blk.title }],
        lines: [
          isSi
            ? `"${blkTitle}" සැසිය ${selectedDate} දිනෙන් ඉවත් කරන්න.`
            : `Remove "${blkTitle}" from ${selectedDate}.`,
        ],
      };
    }

    return { actions: [], lines: [] };
  }, [
    flow,
    movableBlocks,
    selectedDate,
    examSubject,
    examDate,
    examDepth,
    examIncludeTheory,
    examSelectedUnitIds,
    examPapers,
    activeSubjects,
    db,
    hasIct,
    hasSchoolConfigured,
    addCat,
    addUnit,
    addClassTitle,
    addCustomSubj,
    addDur,
    addStartTime,
    plan,
    tuneTrack,
    tuneIntensity,
    tuneHours,
    tuneBreak,
    tuneCutoffMin,
    currentIntensity,
    manageKind,
    manageBreakMin,
    manageTargetId,
    manageResizeMin,
    lang,
    isSi,
    minUnit,
    hourUnit,
  ]);

  // Filtered units for Add Block step (matches selected category & active Maths scope)
  const filteredUnits = useMemo(() => {
    const q = addUnitFilter.trim().toLowerCase();
    const targetSubj = addCat.startsWith('physics')
      ? 'physics'
      : addCat.startsWith('chem')
        ? 'chemistry'
        : 'maths';
    return plan.units.filter((u) => {
      if (u.subject !== targetSubj) return false;
      if (targetSubj === 'maths' && activeMathsPart === 'pure' && u.part !== 'pure') return false;
      if (targetSubj === 'maths' && activeMathsPart === 'applied' && u.part !== 'applied') return false;
      if (
        q &&
        !`${u.code} ${translateUnitCode(u.code, lang)} ${u.title} ${translateUnitTitle(u.id, lang, u.title)}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [plan.units, addUnitFilter, addCat, activeMathsPart, lang]);

  const handleFinish = () => {
    if (builtPlan.actions.length > 0) {
      onApply(builtPlan.actions);
    }
    onClose();
  };

  // Determine whether current step supports Skip and what skipping sets
  const skipConfig: { label: string; onSkip: () => void } | null = (() => {
    const skipPrefix = isSi ? 'මඟහරින්න' : 'Skip';
    switch (currentStep) {
      case 'exam_subject': {
        const defaultName = getSubjectLabelI18n(
          defaultExamSubject,
          lang,
          getSubjectDisplayName(defaultExamSubject, db)
        );
        return {
          label: `${skipPrefix} (${defaultName})`,
          onSkip: () => {
            setExamSubject(defaultExamSubject);
            goNext();
          },
        };
      }
      case 'exam_date':
        return {
          label: isSi ? 'මඟහරින්න (දින 14)' : 'Skip (14 days)',
          onSkip: () => {
            setExamDate(addDays(today, 14));
            goNext();
          },
        };
      case 'exam_depth':
        return {
          label: isSi ? 'මඟහරින්න (35% උසස් පෙළ)' : 'Skip (35% A/L Paper)',
          onSkip: () => {
            setExamDepth(35);
            goNext();
          },
        };
      case 'exam_theory':
        return {
          label: isSi ? 'මඟහරින්න (සිද්ධාන්ත ඇතුළත්ව)' : 'Skip (Include theory)',
          onSkip: () => {
            setExamIncludeTheory(true);
            goNext();
          },
        };
      case 'exam_units':
        return {
          label: isSi
            ? `මඟහරින්න (පාඩම් ${examSubjectUnits.length})`
            : `Skip (All ${examSubjectUnits.length} lessons)`,
          onSkip: () => {
            setExamSelectedUnitIds(examSubjectUnits.map((u) => u.id));
            goNext();
          },
        };
      case 'exam_papers':
        return {
          label: isSi ? 'මඟහරින්න (පත්‍ර 5)' : 'Skip (5 papers)',
          onSkip: () => {
            setExamPapers(5);
            goNext();
          },
        };
      case 'add_cat':
        return {
          label: isSi ? 'මඟහරින්න (පෙරනිමි)' : 'Skip (Default)',
          onSkip: () => {
            setAddCat(defaultAddCat);
            goNext();
          },
        };
      case 'add_unit':
        return {
          label: isSi ? 'මඟහරින්න (පොදු සැසිය)' : 'Skip (General block)',
          onSkip: () => {
            setAddUnit('');
            goNext();
          },
        };
      case 'add_class_name':
        return {
          label: isSi ? 'මඟහරින්න (පන්ති සැසිය)' : 'Skip (Class Session)',
          onSkip: () => {
            setAddClassTitle('');
            goNext();
          },
        };
      case 'add_dur':
        return {
          label:
            addCat === 'class_session'
              ? isSi ? 'මඟහරින්න (1පැ)' : 'Skip (1h)'
              : isSi ? 'මඟහරින්න (60මි)' : 'Skip (60m)',
          onSkip: () => {
            setAddDur(60);
            goNext();
          },
        };
      case 'add_time':
        return {
          label: isSi ? 'මඟහරින්න (ස්වයං-ඇසිරුම)' : 'Skip (Auto-pack)',
          onSkip: () => {
            setAddStartTime('');
            goNext();
          },
        };
      case 'tune_track':
      case 'tune_intensity':
      case 'tune_hours':
        return {
          label: isSi ? 'මඟහරින්න (පවතින ලෙස)' : 'Skip (Keep current)',
          onSkip: () => {
            if (currentStep === 'tune_track') setTuneTrack(null);
            if (currentStep === 'tune_intensity') setTuneIntensity(null);
            if (currentStep === 'tune_hours') setTuneHours(null);
            goNext();
          },
        };
      case 'tune_break_sleep':
        return {
          label: isSi ? 'මඟහරින්න (පවතින ලෙස)' : 'Skip (Keep current)',
          onSkip: () => {
            setTuneBreak(null);
            setTuneCutoffMin(null);
            goNext();
          },
        };
      case 'manage_break_len':
        return {
          label: `${skipPrefix} (${currentBreak}${minUnit})`,
          onSkip: () => {
            setManageBreakMin(currentBreak);
            goNext();
          },
        };
      case 'manage_resize_min':
        return {
          label: `${skipPrefix} (60${minUnit})`,
          onSkip: () => {
            setManageResizeMin(60);
            goNext();
          },
        };
      default:
        return null;
    }
  })();

  const optionBtnClass = (active: boolean) =>
    `flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
      active
        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
        : 'glass-subtle text-slate-800 hover:brightness-110 dark:text-slate-100'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isSi ? 'මාර්ගෝපදේශ කාර්ය සහායකය' : 'Guided Task Assistant'}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        className="glass-overlay w-full max-w-xl rounded-2xl shadow-2xl"
      >
        {/* Top Progress Header */}
        <div className="border-b border-slate-200/60 px-6 py-4 dark:border-white/10">
          <div className="flex items-center justify-between">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{isSi ? 'මාර්ගෝපදේශ කාර්ය සහායකය' : 'Guided Task Assistant'}</span>
              <span className="mx-2">·</span>
              <span className="font-mono tabular-nums">
                {isSi
                  ? `පියවර ${Math.min(stepIdx + 1, steps.length)} / ${steps.length}`
                  : `Step ${Math.min(stepIdx + 1, steps.length)} of ${steps.length}`}
              </span>
              <span className="mx-2">·</span>
              <span className="font-mono tabular-nums">{selectedDate}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/50 dark:text-slate-400 dark:hover:bg-white/10"
              aria-label={isSi ? 'සහායකය වසන්න' : 'Close wizard'}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
            <div
              className="h-full transition-all duration-200"
              style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent-primary)' }}
            />
          </div>
        </div>

        {/* Question Body */}
        <div className="max-h-[68vh] overflow-y-auto px-6 py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.14 }}
            >
          {currentStep === 'choose' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'ඔබට කිරීමට අවශ්‍ය කුමක්ද?' : 'What would you like to do?'}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi
                    ? 'පහතින් කාර්යයක් තෝරන්න — පෙරනිමි අගය අවශ්‍ය නම් ඕනෑම ප්‍රශ්නයක් මඟහැරිය හැක.'
                    : 'Pick a task below — each question can be skipped if you want the default.'}
                  {initialQuery ? (isSi ? ` (ඉල්ලීම: "${initialQuery}")` : ` (Requested: "${initialQuery}")`) : ''}
                </p>
              </div>
              <div className="space-y-2">
                {(isSi
                  ? [
                      ['exam_prep', '01', 'විභාග පෙරහුරු වේග සැලසුම සාදන්න', 'ඔබේ සක්‍රීය විෂයයන් හා කාලගණන ප්‍රශ්න පත්‍ර සඳහා පියවරෙන් පියවර සැලසුම'],
                      ['add', '02', 'සැසියක්, පන්තියක්, විනෝදාංශයක් හෝ විවේකයක් එක් කරන්න', `පන්තියක් (පැ 1–10), අධ්‍යයන සැසියක්, විනෝදාංශයක්, නිදහස් කාලයක් හෝ ${trainingShortLabel} එක් කරන්න`],
                      ['tune', '03', 'අද දින වේගය හා පැය ගණන සකසන්න', `${hasSchoolConfigured ? 'පාසල්/නිවසේ දිනය' : 'පන්ති/නිවසේ දිනය'}, සැහැල්ලු/සාමාන්‍ය/දැඩි මට්ටම හා නින්දේ සීමාව`],
                      ['manage', '04', 'ඉක්මන් සැකසුම, ප්‍රමාණය වෙනස් කිරීම හෝ විවේකය', 'සක්‍රීය විවේකයක් ගන්න, ඉතිරි සැසි අසුරන්න, හෙටට ගෙන යන්න, දිග වෙනස් කරන්න හෝ මකන්න'],
                      ...(onOpenExamForm
                        ? [['exam_form', '05', 'ඉක්මන් විභාග ආකෘතිය විවෘත කරන්න', 'විෂයය, විභාග දිනය, සංකීර්ණතාව, පාඩම් හා ප්‍රශ්න පත්‍ර එකම තිරයක සකසන්න']]
                        : []),
                    ]
                  : [
                      ['exam_prep', '01', 'Build an Exam Prep Sprint', 'Guided step-by-step sprint across your active subjects and timed papers'],
                      ['add', '02', 'Add a Block, Class, Hobby or Break', `Insert a class (1h–10h), study block, hobby, free time, or ${trainingShortLabel}`],
                      ['tune', '03', "Tune Today's Pace & Hours", `Switch ${hasSchoolConfigured ? 'School/Home Day' : 'Class/Home Day'}, Light/Standard/Hardcore, sleep cutoff`],
                      ['manage', '04', 'Quick Cleanup, Resize or Break', 'Take an active break, pack from now, roll overflow, resize or delete (drag cards anytime to reorder)'],
                      ...(onOpenExamForm
                        ? [['exam_form', '05', 'Open Quick Exam Form', 'Configure subject, exam date, complexity, lessons & papers on one screen']]
                        : []),
                    ] as Array<[WizardFlow | 'exam_form', string, string, string]>
                ).map(([key, num, title, desc]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (key === 'exam_form') {
                        onClose();
                        onOpenExamForm?.();
                      } else {
                        selectFlow(key as WizardFlow);
                      }
                    }}
                    className={optionBtnClass(false)}
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        <span className="mr-2.5 font-mono text-xs text-slate-400">{num}</span>
                        {title}
                      </div>
                      <div className="mt-0.5 pl-6 text-xs text-slate-500 dark:text-slate-400">
                        {desc}
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* FLOW: EXAM PREP */}
          {currentStep === 'exam_subject' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'විභාගය කුමන විෂයය සඳහාද?' : 'Which subject is the exam for?'}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi ? 'ධාරාව: ' : 'Track: '}
                  {db.academicProfile?.streamOrProgram || (isSi ? 'අ.පො.ස. උසස් පෙළ භෞතික විද්‍යාව' : 'G.C.E. A/L Physical Science')} ·{' '}
                  {isSi ? 'සක්‍රීය: ' : 'Active: '}
                  {activeSubjects.map((s) => getSubjectLabelI18n(s, lang, getSubjectDisplayName(s, db))).join(', ')}.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(() => {
                  const items: Array<[string, string, string]> = [];
                  if (hasMaths && (activeMathsPart === 'all' || activeMathsPart === 'applied')) {
                    items.push([
                      'applied_maths',
                      getSubjectLabelI18n('applied_maths', lang),
                      isSi ? 'ඒකක 30–44' : 'Units cm30–cm44',
                    ]);
                  }
                  if (hasMaths && (activeMathsPart === 'all' || activeMathsPart === 'pure')) {
                    items.push([
                      'pure_maths',
                      getSubjectLabelI18n('pure_maths', lang),
                      isSi ? 'ඒකක 01–29' : 'Units cm01–cm29',
                    ]);
                  }
                  if (hasMaths && activeMathsPart === 'all') {
                    items.push([
                      'maths',
                      getSubjectLabelI18n('maths', lang),
                      isSi ? 'ශුද්ධ + ව්‍යවහාරික සම්පූර්ණ (ඒකක 44)' : 'Full Pure + Applied (44 units)',
                    ]);
                  }
                  {
                    unitBackedSubjects
                      .filter((subj) => subj !== 'maths')
                      .forEach((subj) => {
                        const subjUnits = plan.units.filter(
                          (u) => normalizeSubjectId(u.subject) === subj
                        );
                        items.push([
                          subj,
                          getSubjectLabelI18n(subj, lang, getSubjectDisplayName(subj, db)),
                          isSi
                            ? `ඒකක ${subjUnits.length} + පසුගිය ප්‍රශ්න පත්‍ර`
                            : `${subjUnits.length} NIE units + past papers`,
                        ]);
                      });
                  }
                  nonNieSubjects.forEach((subj) => {
                    items.push([
                      subj,
                      getSubjectLabelI18n(subj, lang, getSubjectDisplayName(subj, db)),
                      isSi ? 'සැලසුම් කළ සිද්ධාන්ත හා කාලගණන පත්‍ර' : 'Scheduled theory & timed papers',
                    ]);
                  });
                  if (activeSubjects.length >= 2) {
                    items.push([
                      'all',
                      isSi ? 'සියලු සක්‍රීය විෂයයන්' : 'All Active Subjects',
                      activeSubjects
                        .slice(0, 4)
                        .map((s) => getSubjectLabelI18n(s, lang, getSubjectDisplayName(s, db)))
                        .join(' + ') +
                        (activeSubjects.length > 4 ? ` +${activeSubjects.length - 4}` : ''),
                    ]);
                  }
                  return items;
                })().map(([val, lbl, sub]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setExamSubject(val);
                      goNext();
                    }}
                    className={optionBtnClass(examSubject === val)}
                  >
                    <div>
                      <div className="font-medium text-slate-900 dark:text-slate-100">{lbl}</div>
                      <div className="muted-xs mt-0.5">{sub}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentStep === 'exam_date' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'විභාගය පැවැත්වෙන්නේ කවදාද?' : 'When is the exam?'}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi
                    ? 'එම දිනය දක්වා ඇති දින අතර ඔබේ විෂය නිර්දේශ ඒකක හා ප්‍රශ්න පත්‍ර බෙදා දෙනු ලැබේ.'
                    : 'Your syllabus units and papers will be divided across the days up to this date.'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(isSi
                  ? [
                      [1, 'හෙට'],
                      [3, 'දින 3 කින්'],
                      [7, 'දින 7 කින්'],
                      [14, 'දින 14 කින්'],
                    ]
                  : [
                      [1, 'Tomorrow'],
                      [3, 'In 3 Days'],
                      [7, 'In 7 Days'],
                      [14, 'In 14 Days'],
                    ]
                ).map(([d, lbl]) => {
                  const target = addDays(today, Number(d));
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setExamDate(target);
                        goNext();
                      }}
                      className={`rounded-lg border px-3 py-2.5 text-xs font-medium ${
                        examDate === target
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {isSi ? 'නැතිනම් නිශ්චිත විභාග දිනය තෝරන්න:' : 'Or pick exact exam date:'}
                <input
                  type="date"
                  min={today}
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            </div>
          )}

          {currentStep === 'exam_depth' && (() => {
            const compInfo = describeComplexityUi(examDepth, isSi);
            const anchorPresets = EXAM_COMPLEXITY_PRESETS.filter((p) => p.isAnchor);
            const insidePresets = EXAM_COMPLEXITY_PRESETS.filter((p) => !p.isAnchor);
            return (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {isSi ? 'අපහසුතා හෝ සංකීර්ණතා මට්ටම කුමක්ද?' : 'What difficulty or complexity level?'}
                  </h2>
                  <p className="muted-xs mt-1">
                    {isSi
                      ? '35% = උසස් පෙළ පත්‍රය · 45% = පාසල් පත්‍රය · 60% = ඔලිම්පියාඩ් · 95% = ආචාර්ය උපාධි මට්ටම (සහ අතරමැදි මට්ටම්).'
                      : '35% = A/L Paper · 45% = School Paper · 60% = Olympiad · 95% = PhD Level (plus intermediate complexities).'}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {anchorPresets.map((preset) => {
                    const siMeta = COMP_PRESET_SI[preset.pct];
                    return (
                      <button
                        key={preset.pct}
                        type="button"
                        onClick={() => {
                          setExamDepth(preset.pct);
                          goNext();
                        }}
                        className={optionBtnClass(examDepth === preset.pct)}
                      >
                        <div>
                          <div className="font-medium">{isSi && siMeta ? siMeta.label : preset.label}</div>
                          <div className="muted-2xs mt-0.5">
                            {isSi && siMeta ? siMeta.shortLabel : preset.shortLabel}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div>
                  <div className="mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {isSi ? 'අතරමැදි සංකීර්ණතා මට්ටම්:' : 'Intermediate (“inside”) complexities:'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {insidePresets.map((preset) => {
                      const siMeta = COMP_PRESET_SI[preset.pct];
                      return (
                        <button
                          key={preset.pct}
                          type="button"
                          onClick={() => setExamDepth(preset.pct)}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            examDepth === preset.pct
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                              : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
                          }`}
                        >
                          {isSi && siMeta ? siMeta.label : preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="pt-1">
                  <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>{compInfo.fullLabel}</span>
                    <span className="accent-text font-mono font-semibold tabular-nums shrink-0 pl-2">
                      {examDepth}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    step={1}
                    value={examDepth}
                    onChange={(e) => setExamDepth(Number(e.target.value))}
                    className="mt-2 w-full"
                  />
                </div>
              </div>
            );
          })()}

          {currentStep === 'exam_theory' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'විෂය නිර්දේශ සිද්ධාන්ත ආවරණය ඇතුළත් කරන්නද?' : 'Include syllabus theory coverage?'}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi
                    ? 'සිද්ධාන්ත ආවරණය සක්‍රීය කළ විට ඊළඟ පියවරේදී සියලු පාඩම් හෝ විශේෂිත පාඩම් කට්ටලයක් තේරිය හැක.'
                    : 'You can pick all lessons or a specific lesson set next when theory coverage is enabled.'}
                </p>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setExamIncludeTheory(true);
                    goNext();
                  }}
                  className={optionBtnClass(examIncludeTheory)}
                >
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {isSi
                        ? 'ඔව්, විෂය නිර්දේශ සිද්ධාන්ත + පසුගිය ප්‍රශ්න පත්‍ර ආවරණය කරන්න'
                        : 'Yes, Cover Syllabus Theory + Past Papers'}
                    </div>
                    <div className="muted-xs mt-0.5">
                      {isSi
                        ? 'කාලගණන ප්‍රශ්න පත්‍ර සමඟ ඔබේ විෂයයට අදාළ සියලු පාඩම් හෝ තෝරාගත් ඒකක එක් කරන්න'
                        : 'Choose all lessons or specific units relevant to your subject alongside timed papers'}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExamIncludeTheory(false);
                    goNext();
                  }}
                  className={optionBtnClass(!examIncludeTheory)}
                >
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {isSi ? 'නැත, කාලගණන පසුගිය ප්‍රශ්න පත්‍ර පමණයි' : 'No, Timed Past Papers Only'}
                    </div>
                    <div className="muted-xs mt-0.5">
                      {isSi
                        ? 'වේග සැලසුම් කාලය 100% ක්ම කාලගණන ප්‍රශ්න පත්‍ර අභ්‍යාස සඳහා යොදවන්න'
                        : 'Focus 100% of sprint time on timed past paper drills'}
                    </div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {currentStep === 'exam_units' && (() => {
            const q = examUnitFilter.trim().toLowerCase();
            const shownUnits = q
              ? examSubjectUnits.filter((u) =>
                  `${u.code} ${translateUnitCode(u.code, lang)} ${u.title} ${translateUnitTitle(u.id, lang, u.title)} ${u.part || ''}`
                    .toLowerCase()
                    .includes(q)
                )
              : examSubjectUnits;
            const selectedSet = new Set(examSelectedUnitIds);
            const uncoveredIds = examSubjectUnits
              .filter((u) => !db.theoryUnits?.[u.id])
              .map((u) => u.id);

            return (
              <div className="space-y-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {isSi
                      ? `ආවරණය කළ යුතු පාඩම් / ඒකක තෝරන්න (${examSelectedUnitIds.length}/${examSubjectUnits.length})`
                      : `Select lessons / units to cover (${examSelectedUnitIds.length}/${examSubjectUnits.length})`}
                  </h2>
                  <p className="muted-xs mt-1">
                    {isSi
                      ? 'විභාගයට පෙර සැලසුම් කිරීමට සියලු පාඩම් හෝ විශේෂිත මාතෘකා කට්ටලය පමණක් තෝරන්න.'
                      : 'Pick all lessons or only the specific topic set you want scheduled before your exam.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExamSelectedUnitIds(examSubjectUnits.map((u) => u.id))}
                    className="glass-subtle rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:brightness-110 dark:text-slate-100"
                  >
                    {isSi ? `සියලු පාඩම් (${examSubjectUnits.length})` : `All Lessons (${examSubjectUnits.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setExamSelectedUnitIds(uncoveredIds)}
                    className="glass-subtle rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:brightness-110 dark:text-slate-100"
                  >
                    {isSi ? `ආවරණය නොකළ පමණයි (${uncoveredIds.length})` : `Uncovered Only (${uncoveredIds.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setExamSelectedUnitIds([])}
                    className="rounded-lg px-2.5 py-1.5 text-xs text-slate-500 hover:bg-slate-200/40 dark:text-slate-400 dark:hover:bg-white/10"
                  >
                    {isSi ? 'හිස් කරන්න' : 'Clear'}
                  </button>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={examUnitFilter}
                    onChange={(e) => setExamUnitFilter(e.target.value)}
                    placeholder={isSi ? 'ඒකක කේතය හෝ නම අනුව පෙරන්න...' : 'Filter lessons by unit code or name...'}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                  {shownUnits.map((u) => {
                    const checked = selectedSet.has(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() =>
                          setExamSelectedUnitIds((prev) =>
                            prev.includes(u.id) ? prev.filter((x) => x !== u.id) : [...prev, u.id]
                          )
                        }
                        className={optionBtnClass(checked)}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {checked ? (
                            <CheckSquare className="accent-text h-4 w-4 shrink-0" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-slate-400" />
                          )}
                          <span className="font-mono text-xs text-slate-400 shrink-0">
                            {translateUnitCode(u.code, lang)}
                          </span>
                          <span className="truncate font-medium">
                            {translateUnitTitle(u.id, lang, u.title)}
                          </span>
                        </div>
                        <span className="font-mono text-xs text-slate-400 shrink-0">
                          {db.theoryUnits?.[u.id]
                            ? isSi ? 'අවසන්' : 'Done'
                            : `${u.allocMin || 45}${minUnit}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {currentStep === 'exam_papers' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'විභාගයට පෙර ප්‍රශ්න පත්‍ර කීයක් සම්පූර්ණ කරන්නද?' : 'How many past papers before the exam?'}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi
                    ? 'ඔබේ පවතින අධ්‍යයන කාල රාමුවට අනුව ප්‍රශ්න පත්‍ර දිග ස්වයංක්‍රීයව ගැළපේ.'
                    : 'Paper lengths adapt cleanly to your available study window.'}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[0, 3, 5, 8, 12, 15].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => {
                      setExamPapers(cnt);
                      goNext();
                    }}
                    className={`rounded-lg border px-3 py-2.5 font-mono text-xs font-medium tabular-nums ${
                      examPapers === cnt
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900'
                    }`}
                  >
                    {isSi ? `පත්‍ර ${cnt}` : `${cnt} ${cnt === 1 ? 'paper' : 'papers'}`}
                  </button>
                ))}
              </div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {isSi ? 'හෝ අභිරුචි ගණනක්:' : 'Or custom count:'}
                <input
                  type="number"
                  min={0}
                  max={60}
                  step={1}
                  value={examPapers}
                  onChange={(e) =>
                    setExamPapers(Math.max(0, Math.round(Number(e.target.value) || 0)))
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            </div>
          )}

          {/* FLOW: ADD BLOCK */}
          {currentStep === 'add_cat' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'කුමන ආකාරයේ සැසියක් එක් කරන්නද?' : 'What kind of block do you want to add?'}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi
                    ? `ඔබේ ${db.academicProfile?.streamOrProgram || 'සක්‍රීය අධ්‍යයන'} සැකසුමට ගැළපෙන පරිදි.`
                    : `Tailored to your ${db.academicProfile?.streamOrProgram || 'active study'} setup.`}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ...(hasMaths
                      ? [
                          ['maths_theory', getCatLabelI18n('maths_theory', lang, 'Maths Theory')],
                          ['maths_practice', getCatLabelI18n('maths_practice', lang, 'Maths Past Paper')],
                        ]
                      : []),
                    ...(hasPhysics
                      ? [
                          ['physics_theory', getCatLabelI18n('physics_theory', lang, 'Physics Theory')],
                          ['physics_practice', getCatLabelI18n('physics_practice', lang, 'Physics Paper')],
                        ]
                      : []),
                    ...(hasChemistry
                      ? [
                          ['chem_theory', getCatLabelI18n('chem_theory', lang, 'Chemistry Theory')],
                          ['chem_practice', getCatLabelI18n('chem_practice', lang, 'Chemistry Paper')],
                        ]
                      : []),
                    [
                      'special_study',
                      hasIct && nonNieSubjects.length === 1 && nonNieSubjects[0] === 'ict'
                        ? isSi ? 'තොරතුරු තාක්ෂණ අධ්‍යයනය / පත්‍ර' : 'ICT Study / Paper'
                        : getCatLabelI18n('special_study', lang, 'Subject / Deep Study'),
                    ],
                    ['class_session', isSi ? 'පන්ති (පැ 1–10)' : 'Classes (1h–10h)'],
                    ['recall', getCatLabelI18n('recall', lang, 'Spaced Recall')],
                    ...(trainingEnabled ? [['vtaper', trainingShortLabel]] : []),
                    ['walk', getCatLabelI18n('walk', lang, 'Cardio / Mobility')],
                    ['hobby', getCatLabelI18n('hobby', lang, 'Hobby')],
                    ['free_time', isSi ? 'නිදහස් කාලය (සුරැකි)' : 'Free Time (Protected)'],
                  ] as Array<[CategoryId, string]>
                ).map(([cid, lbl]) => (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => {
                      setAddCat(cid);
                      setAddUnit('');
                      if (cid === 'class_session') {
                        setAddDur((prev) =>
                          clamp(Math.round(prev / 30) * 30, 60, 600)
                        );
                      } else {
                        setAddDur((prev) => (prev > 150 ? 60 : prev));
                      }
                      goNext();
                    }}
                    className={optionBtnClass(addCat === cid)}
                  >
                    <span className="font-medium">{lbl}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentStep === 'add_class_name' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'මෙය කුමන පන්තියද? (විකල්ප)' : 'Which class is this? (Optional)'}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi
                    ? 'ඉක්මන් නාමයක් තෝරන්න, පන්ති නම ටයිප් කරන්න, නැතිනම් “පන්ති සැසිය” සඳහා මඟහරින්න.'
                    : 'Pick a quick label, type a class name, or click Skip for “Class Session”.'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  ...activeSubjects
                    .slice(0, 4)
                    .map((s) =>
                      isSi
                        ? `${getSubjectLabelI18n(s, lang, getSubjectDisplayName(s, db))} පන්තිය`
                        : `${getSubjectDisplayName(s, db)} Class`
                    ),
                  isSi ? 'ප්‍රශ්න පත්‍ර / සම්මන්ත්‍රණ පන්තිය' : 'Paper / Seminar Class',
                  isSi ? 'පොදු අධ්‍යයන පන්තිය' : 'General Study Class',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAddClassTitle(preset);
                      goNext();
                    }}
                    className={optionBtnClass(addClassTitle === preset)}
                  >
                    <span className="font-medium">{preset}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                ))}
              </div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {isSi ? 'හෝ අභිරුචි පන්ති නම:' : 'Or custom class name:'}
                <input
                  type="text"
                  value={addClassTitle}
                  onChange={(e) => setAddClassTitle(e.target.value)}
                  placeholder={isSi ? 'උදා: දේශන / පුනරීක්ෂණ පන්තිය' : 'e.g. Lecture / Revision Class'}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </label>
            </div>
          )}

          {currentStep === 'add_unit' && (
            <div className="space-y-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'විෂය නිර්දේශ ඒකකයක් සම්බන්ධ කරන්නද? (විකල්ප)' : 'Link a syllabus unit? (Optional)'}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi
                    ? 'පහතින් ඒකකයක් සොයන්න හෝ තෝරන්න, නැතිනම් පොදු සැසියක් එක් කිරීමට මඟහරින්න.'
                    : 'Search or pick a unit below, or click Skip to add a general block.'}
                </p>
              </div>
              <input
                type="text"
                value={addUnitFilter}
                onChange={(e) => setAddUnitFilter(e.target.value)}
                placeholder={isSi ? 'ඒකක සොයන්න (උදා: දෛශික, යාන්ත්‍ර විද්‍යාව)...' : 'Filter units (e.g. Vector, Mechanics, Equilibrium)...'}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {filteredUnits.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setAddUnit(u.id);
                      goNext();
                    }}
                    className={optionBtnClass(addUnit === u.id)}
                  >
                    <div className="min-w-0">
                      <span className="mr-2 font-mono text-xs text-slate-400">
                        {translateUnitCode(u.code, lang)}
                      </span>
                      <span className="font-medium">
                        {translateUnitTitle(u.id, lang, u.title)}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-slate-400">
                      {db.theoryUnits?.[u.id]
                        ? isSi ? 'අවසන්' : 'Done'
                        : `${u.allocMin || 60}${minUnit}`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentStep === 'add_dur' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {addCat === 'class_session'
                    ? isSi ? 'මෙම පන්තිය කොපමණ වේලාවක් පවතීද?' : 'How long is this class?'
                    : isSi ? 'මෙම සැසිය කොපමණ වේලාවක් පැවතිය යුතුද?' : 'How long should this block be?'}
                </h2>
                <p className="muted-xs mt-1">
                  {addCat === 'class_session'
                    ? isSi
                      ? 'පැය 1 සිට 10 දක්වා (පැය භාග පියවර) කාලසීමාවක් තෝරන්න හෝ පැය 1 සඳහා මඟහරින්න.'
                      : 'Pick a duration from 1 hour to 10 hours (half-hour steps) or skip for 1h.'
                    : isSi
                      ? 'කාලසීමාවක් තෝරන්න හෝ මිනිත්තු 60 සඳහා මඟහරින්න.'
                      : 'Pick a duration or skip for 60 minutes.'}
                </p>
              </div>
              {addCat === 'special_study' && activeSubjects.length > 0 && (
                <div>
                  <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    {isSi ? 'විෂය ටැගය:' : 'Subject tag:'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeSubjects.map((s) => {
                      const sName = getSubjectLabelI18n(s, lang, getSubjectDisplayName(s, db));
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setAddCustomSubj(sName)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                            addCustomSubj === sName
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                              : 'glass-subtle text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {sName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {addCat === 'class_session' ? (
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                  {CLASS_DURATION_OPTIONS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setAddDur(m);
                        goNext();
                      }}
                      className={`rounded-lg border px-2.5 py-2.5 font-mono text-xs font-medium tabular-nums ${
                        addDur === m
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900'
                      }`}
                    >
                      {formatHoursDuration(m, lang)}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {[30, 45, 60, 90, 120, 150].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setAddDur(m);
                        goNext();
                      }}
                      className={`rounded-lg border px-3 py-2.5 font-mono text-xs font-medium tabular-nums ${
                        addDur === m
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900'
                      }`}
                    >
                      {isSi ? `මිනිත්තු ${m}` : `${m} min`}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {currentStep === 'add_time' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'කැමති ආරම්භක වේලාව? (විකල්ප)' : 'Preferred start time? (Optional)'}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi
                    ? 'ඊළඟ හිස් කාල පරාසයට ස්වයංක්‍රීයව එක් කිරීමට හිස්ව තබන්න හෝ මඟහරින්න.'
                    : 'Leave blank or click Skip to let Auto-Pack fit it into your next free gap.'}
                </p>
              </div>
              <div className="field-label">
                <div className="flex items-center justify-between gap-2">
                  <span>{isSi ? 'අභිරුචි ආරම්භක වේලාව:' : 'Custom start time:'}</span>
                  {selectedDate === today && (
                    <button
                      type="button"
                      onClick={() => setAddStartTime(formatClock24(getNowMinutes(selectedDate)))}
                      className="accent-text font-mono text-[11px] font-semibold hover:underline"
                    >
                      {isSi ? 'දැන් වේලාවට ගළපන්න' : 'Sync to Now'}
                    </button>
                  )}
                </div>
                <input
                  type="time"
                  value={addStartTime}
                  onChange={(e) => setAddStartTime(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          {/* FLOW: TUNE TODAY */}
          {currentStep === 'tune_track' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? `${selectedDate} සඳහා කුමන කාලසටහන් ධාරාවද?` : `Which schedule track for ${selectedDate}?`}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi ? 'දැනට: ' : 'Currently: '}
                  {track === 'class'
                    ? hasSchoolConfigured
                      ? isSi ? 'පාසල් දිනය' : 'School Day'
                      : isSi ? 'පන්ති දිනය' : 'Class Day'
                    : isSi ? 'නිවසේ දිනය' : 'Home Day'}
                  {isSi ? '. වෙනස් නොකිරීමට මඟහරින්න.' : '. Skip to keep unchanged.'}
                </p>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setTuneTrack('class');
                    goNext();
                  }}
                  className={optionBtnClass((tuneTrack ?? track) === 'class')}
                >
                  <div>
                    <div className="font-medium">
                      {hasSchoolConfigured
                        ? isSi ? 'පාසල් දිනය' : 'School Day'
                        : isSi ? 'පන්ති දිනය' : 'Class Day'}
                    </div>
                    <div className="muted-xs mt-0.5">
                      {isSi
                        ? 'ඔබේ පාසල්/පන්ති සැසි ස්ථාවරව තබා අධ්‍යයන සැසි ඒ අවට පිළිවෙළට අසුරයි'
                        : 'Anchors your school/class sessions and packs study cleanly around them'}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTuneTrack('home');
                    goNext();
                  }}
                  className={optionBtnClass((tuneTrack ?? track) === 'home')}
                >
                  <div>
                    <div className="font-medium">{isSi ? 'නිවසේ දිනය' : 'Home Day'}</div>
                    <div className="muted-xs mt-0.5">
                      {isSi
                        ? `${formatMin12(getWakeMinForTrack('home', db), lang)} සිට පූර්ණ-දින නිවසේ අධ්‍යයන කාල රාමුව`
                        : `Full-day home study window from ${formatMin12(getWakeMinForTrack('home', db), lang)}`}
                    </div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {currentStep === 'tune_intensity' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'වේගය හා තීව්‍රතා මාදිලිය තෝරන්න' : 'Select pace & intensity mode'}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi
                    ? `දැඩි මාදිලිය පැය 1–${capInfo.maxFreeHours} දෛනික අධ්‍යයන සීමා ස්ලයිඩරය විවෘත කරයි.`
                    : `Hardcore mode unlocks the 1h–${capInfo.maxFreeHours}h daily budget slider.`}
                </p>
              </div>
              <div className="space-y-2">
                {(isSi
                  ? ([
                      ['light', 'සැහැල්ලු මාදිලිය (මි 25 විවේක)', 'වැඩි විවේක කාලයක් සහිත ඉහළ ප්‍රමුඛතා සැසි පමණයි'],
                      ['normal', 'සාමාන්‍ය මාදිලිය (මි 15 විවේක)', 'සමබර දෛනික සිද්ධාන්ත, ප්‍රශ්න පත්‍ර හා පුහුණුව'],
                      ['hard', 'දැඩි මාදිලිය (මි 5 විවේක)', `අභිරුචි පැය 1–${capInfo.maxFreeHours} දෛනික දැඩි අධ්‍යයන ඉලක්කය`],
                    ] as Array<[IntensityMode, string, string]>)
                  : ([
                      ['light', 'Light Mode (25m breaks)', 'High-priority blocks only with generous recovery'],
                      ['normal', 'Standard Mode (15m breaks)', 'Balanced daily theory, papers, and workout'],
                      ['hard', 'Hardcore Mode (5m breaks)', `Custom 1h–${capInfo.maxFreeHours}h daily intensive budget`],
                    ] as Array<[IntensityMode, string, string]>)
                ).map(([m, lbl, sub]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setTuneIntensity(m);
                      goNext();
                    }}
                    className={optionBtnClass((tuneIntensity ?? currentIntensity) === m)}
                  >
                    <div>
                      <div className="font-medium">{lbl}</div>
                      <div className="muted-xs mt-0.5">{sub}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentStep === 'tune_hours' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'අද නම්‍යශීලී අධ්‍යයන පැය කීයක්ද?' : 'How many flexible study hours today?'}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi
                    ? `අද ලබාගත හැකි උපරිමය පැය ${capInfo.maxFreeHours} කි. අමතර ඒකක ස්වයංක්‍රීයව ඇද ගනී හෝ ඉදිරි දිනට යවයි.`
                    : `Maximum available today is ${capInfo.maxFreeHours}h. Extra units are pulled in or overflowed automatically.`}
                </p>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {Array.from({ length: capInfo.maxFreeHours }, (_, idx) => idx + 1).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => {
                      setTuneHours(h);
                      goNext();
                    }}
                    className={`rounded-lg border px-3 py-2 font-mono text-xs font-medium tabular-nums ${
                      (tuneHours ?? capInfo.hardcoreHours ?? 8) === h
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900'
                    }`}
                  >
                    {h}{hourUnit}
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentStep === 'tune_break_sleep' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'විවේක කාලසීමාව හා නින්දේ ඉලක්කය' : 'Break duration & sleep target'}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi
                    ? 'ඕනෑම සැකසුමක් වෙනස් කරන්න හෝ දැනට පවතින අගයන් තබා ගැනීමට මඟහරින්න.'
                    : 'Adjust either setting or click Skip to keep your current values.'}
                </p>
              </div>
              <div>
                <div className="mb-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  {isSi ? 'සැසි අතර විවේකය' : 'Break between blocks'}
                </div>
                <div className="flex flex-wrap gap-2">
                  {[5, 10, 15, 20, 30].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTuneBreak(m)}
                      className={`rounded-lg border px-3 py-2 font-mono text-xs font-medium tabular-nums ${
                        (tuneBreak ?? currentBreak) === m
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                      }`}
                    >
                      {m}{minUnit}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  {isSi ? 'නින්දට යන ඉලක්ක සීමාව' : 'Sleep cutoff target'}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[1380, 1440, 1500, 1560, 1620, 1680].map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => setTuneCutoffMin(min)}
                      className={`rounded-lg border px-3 py-2 font-mono text-xs font-medium tabular-nums ${
                        (tuneCutoffMin ?? currentCutoff) === min
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                      }`}
                    >
                      {formatMin12(min, lang)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* FLOW: MANAGE */}
          {currentStep === 'manage_action' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'ඉක්මන් කාලසටහන් ක්‍රියාවක් තෝරන්න' : 'Pick a quick schedule action'}
                </h2>
              </div>
              <div className="space-y-2">
                {(isSi
                  ? ([
                      ['break', 'දැන් සක්‍රීය විවේකයක් ගන්න', 'වැඩ නවතා දැන් සිට ප්‍රතිසාධන විවේකයක් අරඹන්න'],
                      ['replan', 'ඉතිරි සැසි දැන් සිට අසුරන්න', 'හිස් ඉඩ ඉවත් කර සැලසුම් නොකළ අයිතම පිළිවෙළට අසුරන්න'],
                      ['rollover', 'අතිරික්ත සැසි හෙටට ගෙන යන්න', 'සැලසුම් නොකළ අතිරික්ත කොටස් හෙට දිනට යවන්න'],
                      ['resize', 'සැසියක කාලසීමාව වෙනස් කරන්න', 'ඉතිරි ඕනෑම සැසියක් කෙටි හෝ දිගු කරන්න'],
                      ['remove', 'සැසියක් ඉවත් කරන්න', 'ස්ථාවර නොවන සැසියක් අද දිනෙන් මකා දමන්න'],
                    ] as Array<[ManageKind, string, string]>)
                  : ([
                      ['break', 'Take an Active Break Now', 'Pause work and lock a recovery break starting now'],
                      ['replan', 'Pack Remaining Blocks from Now', 'Eliminate idle gaps and pack unscheduled items cleanly'],
                      ['rollover', 'Roll Overflow Blocks to Tomorrow', 'Push unscheduled overflow cleanly into tomorrow'],
                      ['resize', "Resize a Block's Duration", 'Shorten or extend any pending block'],
                      ['remove', 'Remove a Block', 'Delete a non-fixed block from today'],
                    ] as Array<[ManageKind, string, string]>)
                ).map(([k, lbl, sub]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setManageKind(k);
                      setStepIdx((i) => i + 1);
                    }}
                    className={optionBtnClass(manageKind === k)}
                  >
                    <div>
                      <div className="font-medium">{lbl}</div>
                      <div className="muted-xs mt-0.5">{sub}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentStep === 'manage_break_len' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'මෙම විවේකය කොපමණ වේලාවක්ද?' : 'How long is this break?'}
                </h2>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[5, 10, 15, 20, 30, 45].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setManageBreakMin(m);
                      goNext();
                    }}
                    className={`rounded-lg border px-3 py-2.5 font-mono text-xs font-medium tabular-nums ${
                      manageBreakMin === m
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                    }`}
                  >
                    {m}{minUnit}
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentStep === 'manage_target' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'කුමන සැසියද?' : 'Which block?'}
                </h2>
              </div>
              <div className="space-y-2">
                {movableBlocks.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setManageTargetId(b.id);
                      setManageResizeMin(b.ideal || b.end - b.start);
                      goNext();
                    }}
                    className={optionBtnClass(manageTargetId === b.id)}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">
                        {translateBlockTitle(
                          b.title,
                          { cat: b.cat, unitId: b.unit, customSubject: b.customSubject, stage: b.stage },
                          lang,
                          plan,
                          db
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {b.ideal || b.end - b.start}{minUnit}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentStep === 'manage_resize_min' && (() => {
            const resizeTarget =
              movableBlocks.find((b) => b.id === manageTargetId) || movableBlocks[0];
            const isClassResize = resizeTarget?.cat === 'class_session';
            return (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {isClassResize
                      ? isSi ? 'නව පන්ති කාලසීමාව (පැ 1 – 10)' : 'New class duration (1h – 10h)'
                      : isSi ? 'මිනිත්තු වලින් නව කාලසීමාව' : 'New duration in minutes'}
                  </h2>
                </div>
                {isClassResize ? (
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                    {CLASS_DURATION_OPTIONS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setManageResizeMin(m);
                          goNext();
                        }}
                        className={`rounded-lg border px-2.5 py-2.5 font-mono text-xs font-medium tabular-nums ${
                          manageResizeMin === m
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                        }`}
                      >
                        {formatHoursDuration(m, lang)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {[30, 45, 60, 90, 120, 150].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setManageResizeMin(m);
                          goNext();
                        }}
                        className={`rounded-lg border px-3 py-2.5 font-mono text-xs font-medium tabular-nums ${
                          manageResizeMin === m
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                        }`}
                      >
                        {isSi ? `මිනිත්තු ${m}` : `${m} min`}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* FINAL REVIEW STEP */}
          {currentStep === 'review' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'යෙදීමට සූදානම්' : 'Ready to apply'}
                </h2>
                <p className="muted-xs mt-1">
                  {isSi
                    ? 'නිශ්චිත කාලසටහන් යාවත්කාලීන කිරීම — ඔබේ කාලසටහනට සෘජුවම යෙදේ.'
                    : 'Pure deterministic update — applied directly to your schedule.'}
                </p>
              </div>
              <ul className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                {builtPlan.lines.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom Wizard Navigation */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200/60 px-6 py-4 dark:border-white/10">
          <button
            type="button"
            onClick={goBack}
            disabled={flow === 'choose' && stepIdx === 0}
            className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-slate-700 hover:brightness-110 disabled:opacity-40 dark:text-slate-200 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {isSi ? 'ආපසු' : 'Back'}
          </button>

          <div className="flex items-center gap-2">
            {skipConfig && (
              <button
                type="button"
                onClick={skipConfig.onSkip}
                className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-slate-600 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
              >
                <SkipForward className="h-3.5 w-3.5" />
                {skipConfig.label}
              </button>
            )}

            {currentStep === 'review' ? (
              <button
                type="button"
                onClick={handleFinish}
                disabled={builtPlan.actions.length === 0}
                className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
              >
                <Check className="h-3.5 w-3.5" />
                {isSi ? 'වෙනස්කම් යොදන්න' : 'Apply Changes'}
              </button>
            ) : currentStep !== 'choose' ? (
              <button
                type="button"
                onClick={goNext}
                className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap"
              >
                {isSi ? 'ඉදිරියට' : 'Continue'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
