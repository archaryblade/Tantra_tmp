import type {
  AdaptiveInsights,
  AdaptiveWindowKey,
  AlStreamId,
  BodyTrainingConfig,
  BodyTrainingStyle,
  CategoryId,
  CustomSubjectItem,
  DailyBodyCheckIn,
  EducationLevelId,
  FeasibilityOption,
  FeasibilityReport,
  FeasibilityStatus,
  PlanConfig,
  RoutineBlueprint,
  RunwayPhaseId,
  RunwayPhaseSlice,
  RunwayPlan,
  RunwayWeights,
  ScheduleBlock,
  SleepConsistencyStats,
  SleepNightRecord,
  SubjectMarkForecast,
  TopicRankEntry,
  TrackType,
  VTaperExercise,
  WorklogDB,
} from '../types.ts';
import type { Language } from './i18n.ts';
import { clamp } from './math.ts';
import { getBlockEffectiveSec, calcUnitStats, isPaperBlock } from './xp.ts';
import {
  addDays,
  diffDays,
  getTodayKey,
  inferTrackForDate,
  nowDate,
  nowMs,
  parseDateKey,
} from './time.ts';
import type { StudyAudioToolsController, WakefulController } from './controllerTypes.ts';

// -----------------------------------------------------------------------------
// Adaptive Presets, Training, Subject Metadata & Insights
// -----------------------------------------------------------------------------

export interface TrainingPresetMeta {
  style: BodyTrainingStyle;
  label: string;
  shortLabel: string;
  desc: string;
  defaultTitle: string;
  defaultDurationMin: number;
  defaultStartMin: number;
  defaultDays: number[];
  exercises: VTaperExercise[];
}

export const TRAINING_PRESETS: Record<BodyTrainingStyle, TrainingPresetMeta> = {
  vtaper_calisthenics: {
    style: 'vtaper_calisthenics',
    label: 'Calisthenics & Strength',
    shortLabel: 'Training',
    desc: 'Pull-ups, pike push-ups, rows & core progression',
    defaultTitle: 'Calisthenics & Strength Session',
    defaultDurationMin: 45,
    defaultStartMin: 1020, // 5:00 PM
    defaultDays: [1, 3, 5, 6],
    exercises: [
      { name: 'Wide / Neutral Pull-Ups', prescription: '4 × 6–10 reps', cue: 'Full dead-hang stretch, drive chest up' },
      { name: 'Pike Push-Ups / Dips', prescription: '4 × 8–12 reps', cue: 'Elbows tucked 45°, control eccentric' },
      { name: 'Inverted Rows / Australian Pulls', prescription: '3 × 10–14 reps', cue: 'Squeeze shoulder blades 1s at top' },
      { name: 'Hanging Knee Raises / Plank', prescription: '3 × 12–15 reps', cue: 'Brace core, avoid swinging' },
    ],
  },
  gym_weights: {
    style: 'gym_weights',
    label: 'Gym & Strength Weights',
    shortLabel: 'Gym',
    desc: 'Compound lifts, hypertrophy & progressive overload',
    defaultTitle: 'Gym Strength & Hypertrophy',
    defaultDurationMin: 60,
    defaultStartMin: 1050, // 5:30 PM
    defaultDays: [1, 3, 5, 6],
    exercises: [
      { name: 'Primary Compound Lift', prescription: '4 × 6–8 reps', cue: 'Squat, bench, deadlift or overhead press' },
      { name: 'Upper / Back Pull', prescription: '4 × 8–12 reps', cue: 'Lat pulldowns or barbell rows' },
      { name: 'Accessory Hypertrophy', prescription: '3 × 10–15 reps', cue: 'Controlled tempo, full range of motion' },
      { name: 'Core & Finisher', prescription: '10 min', cue: 'Cable crunches or loaded carries' },
    ],
  },
  cardio_run: {
    style: 'cardio_run',
    label: 'Running & Cardio',
    shortLabel: 'Cardio',
    desc: 'Zone-2 endurance runs, intervals & conditioning',
    defaultTitle: 'Cardio / Endurance Run',
    defaultDurationMin: 40,
    defaultStartMin: 420, // 7:00 AM
    defaultDays: [0, 2, 4, 6],
    exercises: [
      { name: 'Dynamic Warm-Up', prescription: '5 min', cue: 'Leg swings, ankle circles, light jog' },
      { name: 'Steady Zone-2 Run / Pace', prescription: '25–30 min', cue: 'Conversational breathing cadence' },
      { name: 'Cool-Down Walk & Stretch', prescription: '5–10 min', cue: 'Calves, quads, hip flexors' },
    ],
  },
  sports_martial: {
    style: 'sports_martial',
    label: 'Sports & Martial Arts',
    shortLabel: 'Sports',
    desc: 'Team practice, swimming, badminton, boxing or drills',
    defaultTitle: 'Sports / Skill Training',
    defaultDurationMin: 75,
    defaultStartMin: 1020, // 5:00 PM
    defaultDays: [2, 4, 6],
    exercises: [
      { name: 'Footwork & Mobility Prep', prescription: '10 min', cue: 'Agility ladder or shadow drills' },
      { name: 'Main Practice / Sparring / Match', prescription: '50 min', cue: 'Technical consistency under fatigue' },
      { name: 'Conditioning & Stretch', prescription: '15 min', cue: 'Hydrate and decompress spine' },
    ],
  },
  mobility_yoga: {
    style: 'mobility_yoga',
    label: 'Mobility, Posture & Yoga',
    shortLabel: 'Mobility',
    desc: 'Desk-posture recovery, flexibility & breathing reset',
    defaultTitle: 'Mobility & Posture Flow',
    defaultDurationMin: 30,
    defaultStartMin: 1140, // 7:00 PM
    defaultDays: [0, 1, 2, 3, 4, 5, 6],
    exercises: [
      { name: 'Thoracic & Neck Decompression', prescription: '8 min', cue: 'Open chest after long desk sessions' },
      { name: 'Hip Flexor & Hamstring Flow', prescription: '12 min', cue: 'Slow nasal inhales, deep holds' },
      { name: 'Breathwork & Core Reset', prescription: '10 min', cue: '4-4-6-2 box breathing' },
    ],
  },
  custom: {
    style: 'custom',
    label: 'Custom Body Training',
    shortLabel: 'Training',
    desc: 'Build your own custom training split & exercises',
    defaultTitle: 'Custom Training Session',
    defaultDurationMin: 45,
    defaultStartMin: 1050,
    defaultDays: [1, 3, 5],
    exercises: [
      { name: 'Warm-up & Activation', prescription: '10 min', cue: 'Prepare joints and target muscles' },
      { name: 'Main Training Block', prescription: '30 min', cue: 'Track sets, reps or pace' },
      { name: 'Cooldown', prescription: '5 min', cue: 'Slow heart rate and hydrate' },
    ],
  },
  none: {
    style: 'none',
    label: 'No Scheduled Workout',
    shortLabel: 'Rest',
    desc: 'Keep schedule focused on study, classes, hobbies & free time',
    defaultTitle: 'Rest / Active Walk',
    defaultDurationMin: 0,
    defaultStartMin: 1050,
    defaultDays: [],
    exercises: [],
  },
};

export const HOBBY_PRESETS: Array<{ title: string; durationMin: number; preferredWindow: 'morning' | 'afternoon' | 'evening' | 'any' }> = [
  { title: 'Reading', durationMin: 45, preferredWindow: 'evening' },
  { title: 'Coding / Side Project', durationMin: 60, preferredWindow: 'evening' },
  { title: 'Music / Instrument', durationMin: 45, preferredWindow: 'afternoon' },
  { title: 'Art / Sketching', durationMin: 45, preferredWindow: 'afternoon' },
  { title: 'Gaming / Esports', durationMin: 60, preferredWindow: 'evening' },
  { title: 'Language Learning', durationMin: 30, preferredWindow: 'morning' },
  { title: 'Journaling & Reflection', durationMin: 20, preferredWindow: 'evening' },
  { title: 'Photography / Design', durationMin: 60, preferredWindow: 'afternoon' },
];

export interface SubjectPresetItem {
  id: string;
  name: string;
  optional?: boolean;
}

export const SUBJECT_PRESETS_BY_TRACK: Record<string, SubjectPresetItem[]> = {
  ol: [
    { id: 'Mathematics', name: 'Mathematics' },
    { id: 'Science', name: 'Science' },
    { id: 'English', name: 'English' },
    { id: 'History', name: 'History' },
    { id: 'ict', name: 'ICT', optional: true },
    { id: 'Commerce', name: 'Business & Accounting', optional: true },
  ],
  al_physical_science: [
    { id: 'maths', name: 'Combined Mathematics' },
    { id: 'physics', name: 'Physics' },
    { id: 'chemistry', name: 'Chemistry' },
    { id: 'ict', name: 'ICT (Alternative / Non-Stream Elective)', optional: true },
  ],
  al_bio_science: [
    { id: 'biology', name: 'Biology' },
    { id: 'chemistry', name: 'Chemistry' },
    { id: 'physics', name: 'Physics' },
    { id: 'agriculture', name: 'Agricultural Science', optional: true },
  ],
  al_commerce: [
    { id: 'accounting', name: 'Accounting' },
    { id: 'business_studies', name: 'Business Studies' },
    { id: 'economics', name: 'Economics' },
    { id: 'ict', name: 'ICT', optional: true },
  ],
  al_technology: [
    { id: 'engineering_tech', name: 'Engineering Technology' },
    { id: 'biosystems_tech', name: 'Bio-Systems Technology' },
    { id: 'science_for_tech', name: 'Science for Technology' },
    { id: 'ict', name: 'ICT' },
  ],
  al_arts: [
    { id: 'economics', name: 'Economics' },
    { id: 'political_science', name: 'Political Science' },
    { id: 'logic', name: 'Logic & Scientific Method' },
    { id: 'geography', name: 'Geography' },
    { id: 'english_lit', name: 'English Literature' },
    { id: 'ict', name: 'ICT', optional: true },
  ],
  university: [
    { id: 'Core Major', name: 'Core Major Module' },
    { id: 'Data Structures & Algorithms', name: 'Algorithms & Systems' },
    { id: 'Applied Calculus & Linear Algebra', name: 'Engineering Maths' },
    { id: 'Lab / Capstone Project', name: 'Lab / Project Work' },
  ],
  phd: [
    { id: 'Literature Review', name: 'Literature Review' },
    { id: 'Research Experiments', name: 'Experiments / Analysis' },
    { id: 'Manuscript & Thesis Writing', name: 'Thesis / Paper Writing' },
    { id: 'Advisor Seminar Prep', name: 'Qualifying / Seminar Prep' },
  ],
  custom: [
    { id: 'Deep Work Skill', name: 'Deep Work / Core Skill' },
    { id: 'Problem Solving', name: 'Practice & Drills' },
    { id: 'Language / Reading', name: 'Theory & Reading' },
  ],
};

export const BUILTIN_AL_SUBJECT_IDS = new Set<string>([
  'maths',
  'physics',
  'chemistry',
  'ict',
  'biology',
  'agriculture',
  'accounting',
  'business_studies',
  'economics',
  'engineering_tech',
  'biosystems_tech',
  'science_for_tech',
  'political_science',
  'logic',
  'geography',
  'english_lit',
]);

const SUBJECT_ID_ALIASES: Record<string, string> = {
  math: 'maths',
  maths: 'maths',
  combined_maths: 'maths',
  'combined maths': 'maths',
  'combined mathematics': 'maths',
  phys: 'physics',
  physics: 'physics',
  chem: 'chemistry',
  chemistry: 'chemistry',
  ict: 'ict',
  'ict (it)': 'ict',
  'information technology': 'ict',
  'information & communication technology': 'ict',
  bio: 'biology',
  biology: 'biology',
  agri: 'agriculture',
  agriculture: 'agriculture',
  'agricultural science': 'agriculture',
  acc: 'accounting',
  accounting: 'accounting',
  bs: 'business_studies',
  business_studies: 'business_studies',
  'business studies': 'business_studies',
  econ: 'economics',
  economics: 'economics',
  et: 'engineering_tech',
  engineering_tech: 'engineering_tech',
  'engineering tech': 'engineering_tech',
  'engineering technology': 'engineering_tech',
  bst: 'biosystems_tech',
  biosystems_tech: 'biosystems_tech',
  'bio-systems tech': 'biosystems_tech',
  'bio-systems technology': 'biosystems_tech',
  'biosystems technology': 'biosystems_tech',
  sft: 'science_for_tech',
  science_for_tech: 'science_for_tech',
  'science for tech': 'science_for_tech',
  'science for technology': 'science_for_tech',
  political_science: 'political_science',
  'political science': 'political_science',
  logic: 'logic',
  'logic & scientific method': 'logic',
  geography: 'geography',
  english_lit: 'english_lit',
  'english literature': 'english_lit',
};

export function normalizeSubjectId(idOrName: string): string {
  const trimmed = String(idOrName || '').trim();
  if (!trimmed) return '';
  return SUBJECT_ID_ALIASES[trimmed.toLowerCase()] || trimmed;
}

export function getTrainingCategoryForStyle(style: BodyTrainingStyle): CategoryId {
  return style === 'cardio_run' || style === 'mobility_yoga' ? 'walk' : 'vtaper';
}

const TRAINING_SHORT_SI: Record<BodyTrainingStyle, string> = {
  vtaper_calisthenics: 'ශරීර පුහුණුව',
  gym_weights: 'බර ඉසිලීම',
  cardio_run: 'හෘද ව්‍යායාම',
  sports_martial: 'ක්‍රීඩා',
  mobility_yoga: 'නම්‍යශීලී පුහුණුව',
  custom: 'පුහුණුව',
  none: 'විවේකය',
};

export function getTrainingShortLabel(db?: WorklogDB, lang: 'en' | 'si' = 'en'): string {
  const bt = db?.routineBlueprint?.bodyTraining;
  if (!bt) return lang === 'si' ? 'ශරීර පුහුණුව' : 'Body Training';
  if (!bt.enabled || bt.style === 'none') return lang === 'si' ? 'ව්‍යායාම' : 'Fitness';
  if (bt.style === 'custom' && bt.title.trim()) {
    return bt.title.trim().split(/\s+/).slice(0, 2).join(' ');
  }
  if (lang === 'si') {
    return TRAINING_SHORT_SI[bt.style] || 'පුහුණුව';
  }
  return TRAINING_PRESETS[bt.style]?.shortLabel || 'Training';
}

export function isTrainingEnabled(db?: WorklogDB): boolean {
  if (!db?.routineBlueprint) return true;
  return Boolean(db.routineBlueprint.bodyTraining?.enabled && db.routineBlueprint.bodyTraining.style !== 'none');
}

export function getCategoryLabel(
  cat: CategoryId | string,
  plan: PlanConfig,
  db?: WorklogDB,
  customSubject?: string,
  lang: 'en' | 'si' = 'en'
): string {
  if (cat === 'hobby') return lang === 'si' ? 'විනෝදාංශය' : 'Hobby';
  if (cat === 'free_time') return lang === 'si' ? 'නිදහස් වේලාව' : 'Free Time';
  if (cat === 'class_session') {
    return customSubject
      ? lang === 'si'
        ? `${customSubject} පන්තිය`
        : `${customSubject} Class`
      : lang === 'si'
        ? 'පන්තිය'
        : 'Class';
  }
  if (cat === 'special_study' && customSubject) return customSubject;
  if (cat === 'vtaper' && db?.routineBlueprint?.bodyTraining?.enabled) {
    return getTrainingShortLabel(db, lang);
  }
  return (plan.categories as Record<string, { label?: string }>)[cat]?.label || customSubject || cat;
}

export function getWakeMinForTrack(track: TrackType, db?: WorklogDB): number {
  const bp = db?.routineBlueprint;
  if (bp) {
    return track === 'class' ? bp.wakeUpClassMin || 360 : bp.wakeUpHomeMin || 420;
  }
  return track === 'class' ? 255 : 345;
}

const CANONICAL_DISPLAY_NAMES: Record<string, string> = {
  maths: 'Combined Maths',
  physics: 'Physics',
  chemistry: 'Chemistry',
  ict: 'ICT',
  biology: 'Biology',
  agriculture: 'Agricultural Science',
  accounting: 'Accounting',
  business_studies: 'Business Studies',
  economics: 'Economics',
  engineering_tech: 'Engineering Technology',
  biosystems_tech: 'Bio-Systems Technology',
  science_for_tech: 'Science for Technology',
  political_science: 'Political Science',
  logic: 'Logic & Scientific Method',
  geography: 'Geography',
  english_lit: 'English Literature',
};

export function getSubjectDisplayName(idOrName: string, db?: WorklogDB): string {
  const norm = normalizeSubjectId(idOrName);
  if (CANONICAL_DISPLAY_NAMES[norm]) return CANONICAL_DISPLAY_NAMES[norm];
  const custom = db?.academicProfile?.customSubjects?.find(
    (c) => c.id.toLowerCase() === idOrName.toLowerCase() || c.name.toLowerCase() === idOrName.toLowerCase()
  );
  return custom?.name || idOrName;
}

export function getDefaultExamDateForYear(year: number): string {
  const safeYear = clamp(Math.round(year) || 2027, 2024, 2040);
  const aug1 = new Date(Date.UTC(safeYear, 7, 1));
  const dow = aug1.getUTCDay();
  const firstMonDay = dow === 1 ? 1 : dow === 0 ? 2 : 9 - dow;
  return `${safeYear}-08-${String(firstMonDay).padStart(2, '0')}`;
}

export function getUpcomingDefaultSitting(todayKey = getTodayKey()): {
  examYear: number;
  targetExamDate: string;
} {
  const curYr = Number(todayKey.slice(0, 4)) || nowDate().getFullYear();
  const thisYrDate = getDefaultExamDateForYear(curYr);
  if (todayKey <= thisYrDate) {
    return { examYear: curYr, targetExamDate: thisYrDate };
  }
  const nextYr = curYr + 1;
  return { examYear: nextYr, targetExamDate: getDefaultExamDateForYear(nextYr) };
}

export function getConfiguredPaperYears(db?: WorklogDB): number[] {
  const rawStart = Number(db?.routineBlueprint?.paperYearStart) || 2015;
  const rawEnd = Number(db?.routineBlueprint?.paperYearEnd) || 2026;
  const lo = clamp(Math.min(rawStart, rawEnd), 1970, 2035);
  const hi = clamp(Math.max(rawStart, rawEnd), lo, 2035);
  const years: number[] = [];
  for (let y = hi; y >= lo; y--) {
    years.push(y);
  }
  return years;
}

export function createDefaultBlueprint(opts: {
  level: EducationLevelId;
  streamId?: AlStreamId;
  goalTitle?: string;
  examYear?: number;
  targetExamDate?: string;
  paperYearStart?: number;
  paperYearEnd?: number;
  subjects?: string[];
  customSubjects?: CustomSubjectItem[];
}): RoutineBlueprint {
  const isSchoolLevel = opts.level === 'ol' || opts.level === 'al';
  const upcoming = getUpcomingDefaultSitting();
  const resolvedYear =
    opts.examYear ||
    (opts.targetExamDate ? Number(opts.targetExamDate.slice(0, 4)) : 0) ||
    upcoming.examYear;
  const resolvedDate =
    opts.targetExamDate ||
    (opts.examYear ? getDefaultExamDateForYear(opts.examYear) : upcoming.targetExamDate);
  const paperStart = clamp(opts.paperYearStart ?? 2015, 1970, 2035);
  const paperEnd = clamp(opts.paperYearEnd ?? 2026, paperStart, 2035);

  const defaultGoal =
    opts.goalTitle ||
    (opts.level === 'ol'
      ? 'G.C.E. O/L Distinctions'
      : opts.level === 'al'
        ? `G.C.E. A/L ${resolvedYear} Target`
        : opts.level === 'university'
          ? 'Semester Finals & GPA Goal'
          : opts.level === 'phd'
            ? 'Research Milestone / Defense'
            : 'Personal Mastery Plan');

  const vtPreset = TRAINING_PRESETS.vtaper_calisthenics;
  const bodyTraining: BodyTrainingConfig = {
    enabled: true,
    style: 'vtaper_calisthenics',
    title: vtPreset.defaultTitle,
    days: [...vtPreset.defaultDays],
    durationMin: vtPreset.defaultDurationMin,
    preferredStartMin: vtPreset.defaultStartMin,
    exercises: vtPreset.exercises.map((e) => ({ ...e })),
  };

  return {
    wakeUpClassMin: isSchoolLevel ? 360 : 420,
    wakeUpHomeMin: 420,
    goalTitle: defaultGoal,
    examYear: resolvedYear,
    targetExamDate: resolvedDate,
    paperYearStart: paperStart,
    paperYearEnd: paperEnd,
    paperGoal: opts.level === 'phd' ? 40 : opts.level === 'university' ? 60 : 120,
    studyBlockMin: 60,
    hasSchool: isSchoolLevel,
    schoolLabel: opts.level === 'ol' ? 'School Classes' : 'School',
    schoolDays: [1, 2, 3, 4, 5],
    schoolStartMin: 450,
    schoolEndMin: 810,
    recurringClasses: [],
    freeTimes: [
      {
        id: 'ft_evening',
        label: 'Dinner & Unwind',
        days: [0, 1, 2, 3, 4, 5, 6],
        startMin: 1200,
        durationMin: 45,
      },
    ],
    hobbies: [
      {
        id: 'hb_reading',
        title: 'Reading / Personal Interest',
        days: [0, 3, 6],
        durationMin: 45,
        preferredWindow: 'evening',
      },
    ],
    bodyTraining,
    autoAdaptEnabled: true,
  };
}

function getWindowForStartMin(startMin: number): AdaptiveWindowKey {
  if (startMin < 720) return 'morning';
  if (startMin < 1080) return 'afternoon';
  return 'evening';
}

export function computeAdaptiveInsights(
  db: WorklogDB,
  plan?: PlanConfig,
  lang: 'en' | 'si' = 'en'
): AdaptiveInsights {
  const windowStats: Record<AdaptiveWindowKey, { completed: number; missed: number; rate: number }> = {
    morning: { completed: 0, missed: 0, rate: 0.5 },
    afternoon: { completed: 0, missed: 0, rate: 0.5 },
    evening: { completed: 0, missed: 0, rate: 0.5 },
  };

  const catTotals: Record<string, { completed: number; missed: number; ratioSum: number; ratioCount: number }> = {};

  for (const day of Object.values(db.days || {})) {
    const blocks: ScheduleBlock[] = day[day.track || 'home'] || [];
    for (const b of blocks) {
      if (b.cat === 'adaptive_buffer' || b.cat === 'free_time') continue;
      if (b.status !== 'completed' && b.status !== 'missed') continue;

      const win = getWindowForStartMin(b.start);
      if (b.status === 'completed') windowStats[win].completed++;
      else windowStats[win].missed++;

      const entry = (catTotals[b.cat] ||= { completed: 0, missed: 0, ratioSum: 0, ratioCount: 0 });
      if (b.status === 'completed') {
        entry.completed++;
        const ideal = b.baseIdeal || b.ideal || Math.max(15, b.end - b.start);
        const effMin = getBlockEffectiveSec(b) / 60;
        if (ideal >= 15 && effMin >= 5) {
          const r = clamp(effMin / ideal, 0.65, 1.5);
          entry.ratioSum += r;
          entry.ratioCount++;
        }
      } else {
        entry.missed++;
      }
    }
  }

  let sampleSize = 0;
  let bestWindow: AdaptiveWindowKey | null = null;
  let bestWinScore = -1;

  for (const w of ['morning', 'afternoon', 'evening'] as AdaptiveWindowKey[]) {
    const st = windowStats[w];
    const tot = st.completed + st.missed;
    sampleSize += tot;
    st.rate = tot > 0 ? st.completed / tot : 0.5;
    if (tot >= 2 && st.rate > bestWinScore) {
      bestWinScore = st.rate;
      bestWindow = w;
    }
  }

  const categoryMultipliers: Record<string, number> = {};
  const categoryMissRates: Record<string, number> = {};
  const focusBoosts: Record<string, number> = {};

  for (const [cat, st] of Object.entries(catTotals)) {
    const tot = st.completed + st.missed;
    if (tot > 0) {
      const missRate = st.missed / tot;
      categoryMissRates[cat] = Number(missRate.toFixed(2));
      if (tot >= 2 && missRate >= 0.35) {
        focusBoosts[cat] = Math.round(missRate * 18);
      }
    }
    if (st.ratioCount >= 2) {
      const avgRatio = st.ratioSum / st.ratioCount;
      const mult = clamp(0.5 + 0.5 * avgRatio, 0.75, 1.35);
      categoryMultipliers[cat] = Number(mult.toFixed(2));
    }
  }

  const summaryLines: string[] = [];
  if (sampleSize === 0) {
    summaryLines.push(
      lang === 'si'
        ? 'ඔබේ අධ්‍යයන රටාව හඳුනාගනිමින් සිටී — කාලසීමාවන් සහ වේලාවන් ස්වයංක්‍රීයව සකස් වීමට සැසි කිහිපයක් සම්පූර්ණ කරන්න.'
        : 'Learning your pace — complete or miss a few blocks to auto-tune durations and time windows.'
    );
  } else {
    if (bestWindow) {
      const label =
        lang === 'si'
          ? bestWindow === 'morning'
            ? 'උදෑසන'
            : bestWindow === 'afternoon'
              ? 'සවස'
              : 'රාත්‍රී'
          : bestWindow === 'morning'
            ? 'Morning'
            : bestWindow === 'afternoon'
              ? 'Afternoon'
              : 'Evening';
      const pct = Math.round(windowStats[bestWindow].rate * 100);
      summaryLines.push(
        lang === 'si'
          ? `ඉහළම අවධාන කාලසීමාව: ${label} (සම්පූර්ණ කිරීම ${pct}%).`
          : `Peak focus window: ${label} (${pct}% completion).`
      );
    }
    const tuned = Object.entries(categoryMultipliers)
      .filter(([, m]) => Math.abs(m - 1) >= 0.08)
      .slice(0, 2);
    if (tuned.length > 0) {
      const desc = tuned
        .map(([cat, m]) => {
          const lbl = plan ? getCategoryLabel(cat, plan, db, undefined, lang) : cat;
          return `${lbl} ${Math.round(m * 100)}%`;
        })
        .join(', ');
      summaryLines.push(
        lang === 'si'
          ? `කාලසීමා වේගය සකස් කරන ලදී: ${desc}.`
          : `Duration pace tuned: ${desc}.`
      );
    }
    const highMiss = Object.entries(categoryMissRates)
      .filter(([, r]) => r >= 0.4)
      .slice(0, 2);
    if (highMiss.length > 0) {
      const desc = highMiss
        .map(([c]) => (plan ? getCategoryLabel(c, plan, db, undefined, lang) : c))
        .join(', ');
      summaryLines.push(
        lang === 'si'
          ? `මුල් කාල අවකාශ ප්‍රමුඛතාව සක්‍රීයයි: ${desc}.`
          : `Earlier slot boost active for: ${desc}.`
      );
    }
  }

  // Deep Focus adaptive sustainable span tracking (420m -> 240m -> 120m -> 60m on fallbacks)
  let deepFocusTargetMin = 420;
  let deepFocusSamples = 0;
  const sortedDayKeys = Object.keys(db.days || {}).sort();
  for (const dk of sortedDayKeys) {
    const dayRec = db.days[dk];
    const dayBlocks: ScheduleBlock[] = dayRec?.[dayRec.track || 'home'] || [];
    for (const b of dayBlocks) {
      if (
        b.cat === 'adaptive_buffer' ||
        b.cat === 'free_time' ||
        b.cat === 'class_session' ||
        b.cat === 'vtaper' ||
        b.cat === 'hobby' ||
        b.cat === 'walk'
      ) {
        continue;
      }
      const ideal = b.baseIdeal || b.ideal || Math.max(15, b.end - b.start);
      const isDeepBlock =
        ideal >= 90 || b.id.includes('_df_') || dayRec?.focus === 'deep_focus';
      if (!isDeepBlock) continue;
      const effMin = getBlockEffectiveSec(b) / 60;
      if (b.status === 'missed') {
        deepFocusSamples++;
        const stepped =
          deepFocusTargetMin >= 360
            ? 240
            : deepFocusTargetMin >= 180
              ? 120
              : 60;
        deepFocusTargetMin = Math.max(60, Math.min(stepped, Math.round((ideal * 0.6) / 15) * 15 || stepped));
      } else if (b.status === 'paused' && ideal >= 120 && effMin >= 5 && effMin < ideal * 0.72) {
        deepFocusSamples++;
        const sustainable = clamp(Math.round((effMin * 1.15) / 15) * 15, 60, 420);
        const stepped =
          deepFocusTargetMin >= 360
            ? 240
            : deepFocusTargetMin >= 180
              ? 120
              : 60;
        deepFocusTargetMin = Math.max(60, Math.min(deepFocusTargetMin, Math.max(stepped, sustainable)));
      } else if (b.status === 'completed') {
        deepFocusSamples++;
        if (effMin >= ideal * 0.85) {
          deepFocusTargetMin = clamp(
            Math.max(deepFocusTargetMin, Math.round((deepFocusTargetMin + 60) / 15) * 15),
            60,
            420
          );
        } else if (effMin >= 5 && effMin < ideal * 0.72) {
          const sustainable = clamp(Math.round((effMin * 1.1) / 15) * 15, 60, 420);
          deepFocusTargetMin = Math.min(deepFocusTargetMin, sustainable);
        }
      }
    }
  }

  let deepFocusAdaptiveNoteEn: string | undefined;
  let deepFocusAdaptiveNoteSi: string | undefined;
  if (deepFocusSamples > 0 && deepFocusTargetMin < 420) {
    const hrsLbl = `${Number((deepFocusTargetMin / 60).toFixed(1))}h`;
    deepFocusAdaptiveNoteEn = `Deep Focus span auto-tuned to ${hrsLbl} from recent session pace (editable).`;
    deepFocusAdaptiveNoteSi = `මෑත සැසි වේගය අනුව ගැඹුරු අවධාන කාලය පැය ${Number((deepFocusTargetMin / 60).toFixed(1))} ලෙස සකස් විය (වෙනස් කළ හැක).`;
  }

  const sleepConsistency = computeSleepConsistency(db);
  const runway = plan ? computeRunwayPlanForDb(db, plan) : undefined;
  const topicRanks = plan ? rankTopicsByMarksPerHour(db, plan) : undefined;
  const feasibility = plan ? evaluateCoachFeasibility(db, plan) : undefined;
  const subjectForecasts = plan ? computeSubjectMarkProjections(db, plan) : undefined;
  const lowBalanceSubjects = topicRanks
    ? Array.from(
        new Set(
          topicRanks
            .filter((r) => r.subjectFloorBoostApplied)
            .map((r) => r.subject)
        )
      )
    : undefined;

  return {
    sampleSize,
    bestWindow,
    windowRates: windowStats,
    categoryMultipliers,
    categoryMissRates,
    focusBoosts,
    deepFocusTargetMin,
    ...(deepFocusAdaptiveNoteEn ? { deepFocusAdaptiveNoteEn } : {}),
    ...(deepFocusAdaptiveNoteSi ? { deepFocusAdaptiveNoteSi } : {}),
    ...(lowBalanceSubjects && lowBalanceSubjects.length > 0 ? { lowBalanceSubjects } : {}),
    summaryLines,
    ...(runway ? { runway } : {}),
    ...(topicRanks ? { topicRanks } : {}),
    ...(feasibility ? { feasibility } : {}),
    ...(subjectForecasts ? { subjectForecasts } : {}),
    sleepConsistency,
  };
}

// -----------------------------------------------------------------------------
// Research-Based Procedural Algorithms
// 1. Borbely Two-Process Circadian (Process C) + Kleitman 90-min BRAC Ultradian
// 2. Bjork Desirable-Difficulty Cross-Subject Interleaving
// 3. Vygotsky Zone of Proximal Development (ZPD) Mastery & FSRS Due Targeting
// -----------------------------------------------------------------------------

/**
 * Combines Borbely's Two-Process circadian curve (alertness peaks around 09:30 and 18:00,
 * post-prandial dip around 14:15, nocturnal trough past 23:00) with Kleitman's 90-minute
 * Basic Rest-Activity Cycle (BRAC) ultradian wave and homeostatic sleep pressure (Process S).
 * Returns efficiency factor clamped in [0.72, 1.22].
 */
export function computeCircadianUltradianFactor(
  minuteOfDay: number,
  minsSinceBreak = 0,
  chronotypePeakHour = 9.5
): number {
  const hr = ((minuteOfDay % 1440) + 1440) % 1440 / 60;
  // Circadian two-harmonic alertness curve (morning + evening peaks, post-lunch dip)
  const phase1 = ((hr - chronotypePeakHour) / 24) * 2 * Math.PI;
  const phase2 = ((hr - 18.0) / 12) * 2 * Math.PI;
  const circadian = 0.94 + 0.14 * Math.cos(phase1) + 0.06 * Math.cos(phase2);

  // Kleitman 90-minute BRAC ultradian rhythm
  const bracPhase = ((Math.max(0, minsSinceBreak) % 90) / 90) * 2 * Math.PI;
  const ultradian = 1 + 0.06 * Math.cos(bracPhase);

  // Homeostatic Process S decay after ~50 continuous study minutes without recovery
  const processS = Math.max(0.78, 1 - Math.max(0, minsSinceBreak - 50) * 0.0032);

  return Number(clamp(circadian * ultradian * processS, 0.72, 1.22).toFixed(3));
}

function getStudySubjectFamily(cat: CategoryId | string): string {
  if (cat.startsWith('maths')) return 'maths';
  if (cat.startsWith('physics')) return 'physics';
  if (cat.startsWith('chem')) return 'chemistry';
  return String(cat);
}

/**
 * Bjork Desirable-Difficulty Interleaving Score:
 * Penalizes immediate back-to-back blocks from the exact same subject family (-16)
 * and rewards fresh subject switches (+14) to maximize discriminative encoding.
 */
export function computeBjorkInterleavingBonus(
  cat: CategoryId | string,
  recentPlacedCats: Array<CategoryId | string>
): number {
  if (recentPlacedCats.length === 0) return 0;
  if (cat === 'adaptive_buffer' || cat === 'free_time' || cat === 'class_session') return 0;
  const fam = getStudySubjectFamily(cat);
  const lastFam = getStudySubjectFamily(recentPlacedCats[recentPlacedCats.length - 1]);
  if (fam === lastFam) return -16;
  const recentWindow = recentPlacedCats.slice(-2).map(getStudySubjectFamily);
  if (!recentWindow.includes(fam)) return 14;
  return 6;
}

/**
 * Vygotsky Zone of Proximal Development (ZPD) Priority Boost:
 * Targets units inside the 45%–88% formative mastery sweet spot (+12), boosts overdue
 * FSRS recall pressure (up to +14), and amplifies urgency for near-term exam campaigns.
 */
export function computeZpdPriorityBoost(
  unitId: string | null | undefined,
  db: WorklogDB,
  subject?: string,
  dayKey = getTodayKey()
): number {
  let boost = 0;

  if (unitId) {
    const st = calcUnitStats(db, unitId);
    const pcts = [st.mcqPct, st.strPct, st.essPct].filter((x): x is number => x !== null);
    if (pcts.length > 0) {
      const avg = pcts.reduce((a, b) => a + b, 0) / pcts.length;
      if (avg >= 45 && avg <= 88) {
        boost += 12; // Exact ZPD growth band
      } else if (avg < 45) {
        boost += 8; // Foundational scaffolding needed
      } else {
        boost -= 4; // Already near ceiling (>88%)
      }
    } else if (!db.theoryUnits?.[unitId]) {
      boost += 6; // Unstarted syllabus unit
    }
  }

  // FSRS due backlog pressure for subject (or overall deck)
  const now = nowMs();
  const cards = (db.fsrsCards || []).filter((c) => {
    if (!subject) return true;
    return c.subject.toLowerCase().includes(subject.toLowerCase());
  });
  if (cards.length > 0) {
    const dueCount = cards.filter((c) => c.dueAt <= now).length;
    const dueRatio = dueCount / cards.length;
    boost += Math.round(Math.min(14, dueRatio * 14));
  }

  // Active exam campaign proximity urgency
  const camps = db.examCampaigns || [];
  for (const camp of camps) {
    if (!subject || camp.subject === 'all' || camp.subject.toLowerCase() === subject.toLowerCase()) {
      const targetMs = Date.parse(`${camp.targetDate}T00:00:00Z`);
      const curMs = Date.parse(`${dayKey}T00:00:00Z`);
      const daysLeft = Number.isFinite(targetMs) && Number.isFinite(curMs)
        ? Math.max(1, Math.round((targetMs - curMs) / 86_400_000))
        : 30;
      if (daysLeft <= 14) boost += 10;
      else if (daysLeft <= 30) boost += 5;
      break;
    }
  }

  return boost;
}

// -----------------------------------------------------------------------------
// Session Presets (Quick Launchers)
// -----------------------------------------------------------------------------

export type SessionPresetId = 'deep_focus' | 'calm_reading' | 'power_nap' | 'stand_down';

export interface SessionPresetDef {
  id: SessionPresetId;
  name: string;
  summary: string;
  detail: string;
  enablesTools: string[];
  preferredToolId?: string;
}

export const SESSION_PRESETS: SessionPresetDef[] = [
  {
    id: 'deep_focus',
    name: 'Deep Focus',
    summary: '40Hz + Rain · 25m Chime · Sleep Guard Armed',
    detail:
      'Starts Rain (45%) & Fireplace (15%), engages Deep Work 40Hz binaural beat, arms 25m interval chime, and starts Wakeful sleep detector.',
    enablesTools: ['sleep_detector', 'ambient_mixer'],
    preferredToolId: 'ambient_mixer',
  },
  {
    id: 'calm_reading',
    name: 'Calm Reading',
    summary: '14Hz Beta + Cafe/Rain · 30m Chime',
    detail:
      'Blends gentle Cafe murmur (40%) + soft Rain (20%) with Reading 14Hz beta entrainment and a 30-minute chime.',
    enablesTools: ['ambient_mixer'],
    preferredToolId: 'ambient_mixer',
  },
  {
    id: 'power_nap',
    name: 'Power Nap (20m Fade)',
    summary: 'Rain + 4Hz Wind Down · 20m Fade-Out',
    detail:
      'Plays soft Rain + 4Hz Theta Wind Down with an automatic 20-minute sleep fade-out and stands down alarms.',
    enablesTools: ['ambient_mixer'],
    preferredToolId: 'ambient_mixer',
  },
  {
    id: 'stand_down',
    name: 'Silence All Tools',
    summary: 'Stop Ambient Audio, Chime & Sleep Guard',
    detail: 'Stops all running sound layers, interval chime, sleep timer, and sleep detector camera.',
    enablesTools: [],
  },
];

const SESSION_PRESETS_SI: Record<SessionPresetId, { name: string; summary: string; detail: string }> = {
  deep_focus: {
    name: 'ගැඹුරු අවධානය',
    summary: 'අවධාන තරංග + වැසි · මිනි 25 සීනුව · නිදිමත ආරක්ෂණය',
    detail: 'වැසි (45%) හා ගිනි උදුන (15%) සමඟ ගැඹුරු අවධාන තරංග, මිනි 25 සීනුව සහ නිදිමත හඳුනාගැනීම අරඹයි.',
  },
  calm_reading: {
    name: 'සන්සුන් කියවීම',
    summary: 'කියවීමේ තරංග + කැෆේ/වැසි · මිනි 30 සීනුව',
    detail: 'සැහැල්ලු කැෆේ (40%) + වැසි (20%) ශබ්ද සමඟ කියවීමේ තරංග හා මිනි 30 සීනුව අරඹයි.',
  },
  power_nap: {
    name: 'කෙටි නින්ද (මිනි 20)',
    summary: 'වැසි + සැහැල්ලු තරංග · මිනි 20 ක්‍රමික නිහඬතාව',
    detail: 'මෘදු වැසි හා සැහැල්ලු තරංග සමඟ මිනි 20 කින් ක්‍රමයෙන් නිහඬ වී අනතුරු ඇඟවීම් නතර කරයි.',
  },
  stand_down: {
    name: 'සියලු මෙවලම් නිහඬ කරන්න',
    summary: 'පරිසර ශබ්ද, සීනුව සහ නිදිමත හඳුනාගැනීම නතර කරන්න',
    detail: 'සියලු ශබ්ද ස්ථර, කාල සීනුව සහ කැමරා නිදිමත හඳුනාගැනීම නතර කරයි.',
  },
};

export function getSessionPresetsLocalized(lang: Language): SessionPresetDef[] {
  if (lang !== 'si') return SESSION_PRESETS;
  return SESSION_PRESETS.map((p) => ({
    ...p,
    name: SESSION_PRESETS_SI[p.id].name,
    summary: SESSION_PRESETS_SI[p.id].summary,
    detail: SESSION_PRESETS_SI[p.id].detail,
  }));
}

export function runSessionPreset(
  presetId: SessionPresetId,
  audioTools: StudyAudioToolsController,
  wakeful: WakefulController,
  lang: Language = 'en'
): string {
  const isSi = lang === 'si';
  if (presetId === 'deep_focus') {
    audioTools.setMasterVol(60);
    audioTools.startSleepTimer(0);
    audioTools.setAllLayers({ rain: 45, fireplace: 15, cafe: 0, fan: 0 });
    audioTools.setBinauralPreset('deep_work');
    audioTools.startChime(25);
    if (!wakeful.watching && !wakeful.loadingModel) {
      void wakeful.startWatching(null);
    }
    return isSi
      ? 'ගැඹුරු අවධානය සක්‍රීයයි: වැසි ශබ්දය, මිනි 25 සීනුව සහ නිදිමත ආරක්ෂණය සූදානම්.'
      : 'Deep Focus active: Rain + 40Hz Deep Work, 25m Chime, Sleep Detector armed.';
  }
  if (presetId === 'calm_reading') {
    audioTools.setMasterVol(55);
    audioTools.startSleepTimer(0);
    audioTools.setAllLayers({ cafe: 40, rain: 20, fan: 0, fireplace: 0 });
    audioTools.setBinauralPreset('reading');
    audioTools.startChime(30);
    return isSi
      ? 'සන්සුන් කියවීම සක්‍රීයයි: කැෆේ + වැසි ශබ්ද සහ මිනි 30 සීනුව.'
      : 'Calm Reading active: Cafe + Rain, 14Hz Reading mode, 30m Chime.';
  }
  if (presetId === 'power_nap') {
    audioTools.stopChime();
    if (wakeful.watching) wakeful.stopWatching(isSi ? 'කෙටි නින්ද' : 'Power nap preset');
    audioTools.setMasterVol(55);
    audioTools.setAllLayers({ rain: 45, fan: 15, cafe: 0, fireplace: 0 });
    audioTools.setBinauralPreset('wind_down');
    audioTools.startSleepTimer(20);
    return isSi
      ? 'කෙටි නින්ද සක්‍රීයයි: මිනිත්තු 20 කින් ශබ්දය ක්‍රමයෙන් නිහඬ වේ.'
      : 'Power Nap active: 20m fade-out with 4Hz Wind Down.';
  }
  audioTools.stopAmbientAudio();
  audioTools.stopChime();
  if (wakeful.watching) wakeful.stopWatching(isSi ? 'නිහඬ කරන ලදී' : 'Silenced via preset');
  return isSi
    ? 'සියලු ශබ්ද, සීනු සහ නිදිමත හඳුනාගැනීම නතර කරන ලදී.'
    : 'All active audio, chimes & Sleep Detector stopped.';
}

// -----------------------------------------------------------------------------
// Live Cognitive State Estimator (Camera as optional ~8% weight signal)
// -----------------------------------------------------------------------------

export interface LiveCognitiveState {
  alertnessPct: number;
  focusPct: number;
  cognitiveLoadPct: number;
  verdict: 'Peak Flow' | 'Steady' | 'Dipping' | 'Overloaded';
  recommendation: string;
  sources: string[];
  confidenceLevel: 'Low' | 'Medium' | 'High';
  confidenceReason: string;
}

export interface BehavioralAnalytics {
  subjectMultipliers: Array<{
    subject: string;
    multiplier: number;
    shrunkMultiplier: number;
    rawMultiplier: number;
    samples: number;
    isCalibrated: boolean;
  }>;
  avgStartLatencyMin: number | null;
  avoidanceAlert: boolean;
  optimalCycleWorkMin: number;
  optimalCycleBreakMin: number;
  chronotypeBins: Array<{
    hourLabel: string;
    hour: number;
    completionPct: number;
    count: number;
    done: number;
    missed: number;
  }>;
  peakWindowLabel: string;
}

const NON_STUDY_CATS = new Set([
  'vtaper',
  'recall',
  'hobby',
  'free_time',
  'adaptive_buffer',
  'class_session',
  'walk',
]);

const NON_STUDY_SUBJECTS = new Set([
  'vtaper',
  'recall',
  'hobby',
  'free_time',
  'buffer',
  'class',
  'walk',
]);

function normalizeSubjName(rawName: string, db: WorklogDB): string {
  const norm = normalizeSubjectId(rawName);
  if (CANONICAL_DISPLAY_NAMES[norm]) return CANONICAL_DISPLAY_NAMES[norm];
  return getSubjectDisplayName(rawName, db);
}

/**
 * Driven ~92% by Borbely circadian + Kleitman ultradian rhythm, typing/mouse cadence,
 * time since break, and practice accuracy. The Sleep Detector camera is strictly optional
 * (~8% weight) so studying without a camera never penalizes alertness or forces Low confidence.
 */
export function estimateCognitiveState(params: {
  wakeful: WakefulController;
  lastInputAtMs: number;
  keystrokesLastMin: number;
  minsSinceLastBreak: number;
  recentAccuracyPct: number | null;
  now?: Date;
}): LiveCognitiveState {
  const { wakeful, lastInputAtMs, keystrokesLastMin, minsSinceLastBreak, recentAccuracyPct } = params;
  const now = params.now || nowDate();
  const minuteOfDay = now.getHours() * 60 + now.getMinutes();

  const sources: string[] = ['Borbely Circadian + 90m Ultradian'];
  const hasRecentCadence = nowMs() - lastInputAtMs < 600_000 || keystrokesLastMin > 0;
  if (hasRecentCadence) sources.push('Typing & input cadence');
  if (recentAccuracyPct !== null) sources.push('Practice accuracy');
  if (wakeful.watching) sources.push('Optional camera (~8% weight)');

  let confidenceLevel: LiveCognitiveState['confidenceLevel'] = 'Medium';
  let confidenceReason =
    'Driven by circadian + 90-minute ultradian curve (camera optional, no penalty when off).';
  if (hasRecentCadence && recentAccuracyPct !== null) {
    confidenceLevel = 'High';
    confidenceReason = wakeful.watching
      ? 'High-confidence fusion from circadian/ultradian curve, typing cadence, practice accuracy, and optional camera.'
      : 'High-confidence fusion from circadian/ultradian curve, typing cadence, and recent practice accuracy (camera off).';
  } else if (hasRecentCadence || recentAccuracyPct !== null) {
    confidenceLevel = 'Medium';
    confidenceReason = wakeful.watching
      ? 'Driven by circadian/ultradian curve + active study signal with light optional camera check.'
      : 'Driven by circadian/ultradian curve + active study signal (Sleep Detector camera optional).';
  } else {
    confidenceLevel = 'Medium';
    confidenceReason =
      'Baseline computed from Borbely circadian & Kleitman ultradian curve (camera optional).';
  }

  // Primary alertness baseline (~92% non-camera model)
  const bioFactor = computeCircadianUltradianFactor(minuteOfDay, minsSinceLastBreak);
  let alertness = Math.round(76 * bioFactor + (hasRecentCadence ? 6 : 0));

  // Optional Sleep Detector camera signal (~8% subtle adjustment unless active doze alert)
  if (wakeful.watching) {
    const camMod = clamp((wakeful.metrics.moving ? 4 : 0) - (wakeful.metrics.perclos ?? 0) * 8 - wakeful.metrics.closedSecs * 1.5, -7, 4);
    alertness += camMod;
    if (wakeful.alerting) {
      alertness = Math.min(alertness, 44);
    }
  }
  alertness = clamp(Math.round(alertness), 12, 100);

  // Focus score primarily from input cadence + accuracy (optional camera <= ~4 pt nudge)
  const idleSec = Math.max(0, (nowMs() - lastInputAtMs) / 1000);
  let focus = 80;
  if (idleSec < 30) focus += 9;
  else if (idleSec > 240) focus -= 14;
  if (keystrokesLastMin >= 10) focus += 6;
  if (wakeful.watching && wakeful.metrics.lostSecs > 6) focus -= 4;
  if (recentAccuracyPct !== null) {
    focus = Math.round(focus * 0.72 + recentAccuracyPct * 0.28);
  }
  focus = clamp(focus, 15, 100);

  // Cognitive load from session stretch + accuracy strain
  let load = 34 + Math.min(42, Math.round(minsSinceLastBreak * 0.6));
  if (recentAccuracyPct !== null && recentAccuracyPct < 55) load += 16;
  if (alertness < 45) load += 12;
  load = clamp(load, 10, 100);

  let verdict: LiveCognitiveState['verdict'] = 'Steady';
  let recommendation = 'Good steady state — stay on current study block.';
  if (alertness < 45 || load >= 85) {
    verdict = 'Overloaded';
    recommendation = 'Fatigue spike detected — trigger a 10m break or swap to light FSRS review.';
  } else if (alertness < 64 || focus < 58) {
    verdict = 'Dipping';
    recommendation = 'Ultradian dip — take a 5m walk or switch to active recall / interleaving.';
  } else if (alertness >= 79 && focus >= 78 && load < 70) {
    verdict = 'Peak Flow';
    recommendation = 'Peak cognitive window — tackle past papers or ZPD priority units now.';
  }

  return {
    alertnessPct: alertness,
    focusPct: focus,
    cognitiveLoadPct: load,
    verdict,
    recommendation,
    sources,
    confidenceLevel,
    confidenceReason,
  };
}

export function computeBehavioralAnalytics(db: WorklogDB, plan: PlanConfig): BehavioralAnalytics {
  const subjStats = new Map<string, { est: number; actual: number; count: number }>();
  const latencies: number[] = [];
  const completedLengths: number[] = [];
  const hourBuckets = new Map<number, { done: number; missed: number }>();

  for (const day of Object.values(db.days || {})) {
    const blocks = day[day.track || 'home'] || [];
    for (const b of blocks) {
      if (b.cat === 'adaptive_buffer' || b.cat === 'free_time' || b.cat === 'class_session') continue;

      const hr = Math.floor((b.start % 1440) / 60);
      if (b.status === 'completed' || b.status === 'missed') {
        const hb = hourBuckets.get(hr) || { done: 0, missed: 0 };
        if (b.status === 'completed') hb.done += 1;
        else hb.missed += 1;
        hourBuckets.set(hr, hb);
      }

      if (typeof b.startLatencyMin === 'number' && Number.isFinite(b.startLatencyMin)) {
        latencies.push(b.startLatencyMin);
      }

      if (b.status === 'completed' && b.loggedMin && b.loggedMin > 0) {
        completedLengths.push(b.loggedMin);
        const rawCatSubj = plan.categories[b.cat]?.subj;
        if (NON_STUDY_CATS.has(b.cat) || (rawCatSubj && NON_STUDY_SUBJECTS.has(rawCatSubj))) {
          continue;
        }
        const rawName = b.customSubject || rawCatSubj || 'General';
        if (NON_STUDY_SUBJECTS.has(rawName.trim().toLowerCase())) {
          continue;
        }
        const subj = normalizeSubjName(rawName, db);
        const est = b.estimatedMin || b.ideal || Math.max(15, b.end - b.start);
        const cur = subjStats.get(subj) || { est: 0, actual: 0, count: 0 };
        cur.est += est;
        cur.actual += b.loggedMin;
        cur.count += 1;
        subjStats.set(subj, cur);
      }
    }
  }

  const SHRINK_K = 4;
  const CALIBRATION_MIN_SAMPLES = 5;
  const subjectMultipliers = Array.from(subjStats.entries()).map(([subject, v]) => {
    const rawMultiplier = Number(clamp(v.actual / Math.max(1, v.est), 0.5, 2.5).toFixed(2));
    const alpha = v.count / (v.count + SHRINK_K);
    const shrunkMultiplier = Number((1 + alpha * (rawMultiplier - 1)).toFixed(2));
    return {
      subject,
      multiplier: shrunkMultiplier,
      shrunkMultiplier,
      rawMultiplier,
      samples: v.count,
      isCalibrated: v.count >= CALIBRATION_MIN_SAMPLES,
    };
  });

  const recentLatencies = latencies.slice(-8);
  const avgStartLatencyMin = recentLatencies.length
    ? Math.round(recentLatencies.reduce((a, b) => a + b, 0) / recentLatencies.length)
    : null;
  const avoidanceAlert = avgStartLatencyMin !== null && avgStartLatencyMin >= 15;

  const sortedLens = [...completedLengths].sort((a, b) => a - b);
  const medianWork = sortedLens.length
    ? sortedLens[Math.floor(sortedLens.length * 0.65)]
    : 55;
  const optimalCycleWorkMin = clamp(Math.round(medianWork / 5) * 5, 25, 95);
  const optimalCycleBreakMin = optimalCycleWorkMin >= 70 ? 18 : optimalCycleWorkMin >= 45 ? 12 : 7;

  const chronotypeBins = Array.from({ length: 16 }, (_, idx) => idx + 6).map((hr) => {
    const hb = hourBuckets.get(hr) || { done: 0, missed: 0 };
    const total = hb.done + hb.missed;
    const pct = total > 0 ? Math.round((hb.done / total) * 100) : 0;
    const h12 = hr > 12 ? `${hr - 12}p` : hr === 12 ? '12p' : `${hr}a`;
    return { hour: hr, hourLabel: h12, completionPct: pct, count: total, done: hb.done, missed: hb.missed };
  });

  const bestBin = [...chronotypeBins]
    .filter((b) => b.count >= 2)
    .sort((a, b) => b.completionPct - a.completionPct || b.done - a.done)[0];
  const peakWindowLabel = bestBin
    ? `${bestBin.hourLabel} · ${bestBin.completionPct}% completed (${bestBin.done}/${bestBin.count} blocks)`
    : 'Learning chronotype (needs 2+ blocks in an hour)…';

  return {
    subjectMultipliers,
    avgStartLatencyMin,
    avoidanceAlert,
    optimalCycleWorkMin,
    optimalCycleBreakMin,
    chronotypeBins,
    peakWindowLabel,
  };
}

// -----------------------------------------------------------------------------
// Timeline-Driven Personal Coach (Phase 1):
// Runway Phases, Marks/Hour Topic Ranking, Hard Sleep Guard, Feasibility & Forecast
// -----------------------------------------------------------------------------

export const DEFAULT_RUNWAY_WEIGHTS: RunwayWeights = {
  learn: 40,
  practice: 30,
  simulation: 20,
  taper: 10,
};

export function normalizeRunwayWeights(weights?: Partial<RunwayWeights> | null): RunwayWeights {
  const raw = {
    learn: Math.max(0, Number(weights?.learn ?? DEFAULT_RUNWAY_WEIGHTS.learn) || 0),
    practice: Math.max(0, Number(weights?.practice ?? DEFAULT_RUNWAY_WEIGHTS.practice) || 0),
    simulation: Math.max(0, Number(weights?.simulation ?? DEFAULT_RUNWAY_WEIGHTS.simulation) || 0),
    taper: Math.max(0, Number(weights?.taper ?? DEFAULT_RUNWAY_WEIGHTS.taper) || 0),
  };
  const sum = raw.learn + raw.practice + raw.simulation + raw.taper;
  if (sum <= 0) return { ...DEFAULT_RUNWAY_WEIGHTS };
  const learn = Math.round((raw.learn / sum) * 100);
  const practice = Math.round((raw.practice / sum) * 100);
  const simulation = Math.round((raw.simulation / sum) * 100);
  const taper = Math.max(0, 100 - learn - practice - simulation);
  return { learn, practice, simulation, taper };
}

export function getCoachTargetDate(db: WorklogDB, plan?: PlanConfig): string | null {
  const today = getTodayKey();
  const candidates: string[] = [];
  if (db.routineBlueprint?.targetExamDate && /^\d{4}-\d{2}-\d{2}$/.test(db.routineBlueprint.targetExamDate)) {
    candidates.push(db.routineBlueprint.targetExamDate);
  }
  for (const camp of db.examCampaigns || []) {
    if (camp.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(camp.targetDate) && camp.targetDate >= today) {
      candidates.push(camp.targetDate);
    }
  }
  if (candidates.length === 0 && plan?.meta?.examDate && /^\d{4}-\d{2}-\d{2}$/.test(plan.meta.examDate)) {
    candidates.push(plan.meta.examDate);
  }
  if (candidates.length === 0) return null;
  // Prefer explicit routineBlueprint targetExamDate if in future or nearest active campaign
  if (db.routineBlueprint?.targetExamDate && /^\d{4}-\d{2}-\d{2}$/.test(db.routineBlueprint.targetExamDate)) {
    return db.routineBlueprint.targetExamDate;
  }
  return candidates.sort()[0];
}

function allocateIntegerDaysByWeight(
  totalDays: number,
  entries: Array<{ id: RunwayPhaseId; weight: number }>
): Record<RunwayPhaseId, number> {
  const result: Record<RunwayPhaseId, number> = { learn: 0, practice: 0, simulation: 0, taper: 0 };
  const active = entries.filter((e) => e.weight > 0);
  if (active.length === 0 || totalDays <= 0) return result;
  const weightSum = active.reduce((acc, e) => acc + e.weight, 0);
  const exact = active.map((e) => ({
    id: e.id,
    raw: (totalDays * e.weight) / weightSum,
    floor: Math.floor((totalDays * e.weight) / weightSum),
    rem: ((totalDays * e.weight) / weightSum) % 1,
  }));
  let remaining = totalDays - exact.reduce((acc, x) => acc + x.floor, 0);
  for (const x of exact) result[x.id] = x.floor;
  const byRem = [...exact].sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < remaining; i++) {
    result[byRem[i % byRem.length].id] += 1;
  }
  return result;
}

export function computeRunwayPlan(
  daysLeftInput: number,
  weightsInput?: Partial<RunwayWeights> | null,
  opts: { targetDate?: string | null; highYieldOnly?: boolean } = {}
): RunwayPlan {
  const daysLeft = Math.max(1, Math.round(daysLeftInput));
  const weights = normalizeRunwayWeights(weightsInput);
  const triageHighYield = daysLeft <= 14 || Boolean(opts.highYieldOnly);

  let dayMap: Record<RunwayPhaseId, number>;
  if (triageHighYield) {
    if (daysLeft === 1) {
      dayMap = { learn: 0, practice: 0, simulation: 0, taper: 1 };
    } else if (daysLeft === 2) {
      dayMap = { learn: 0, practice: 1, simulation: 0, taper: 1 };
    } else {
      dayMap = allocateIntegerDaysByWeight(daysLeft, [
        { id: 'practice', weight: Math.max(10, weights.practice) },
        { id: 'simulation', weight: Math.max(8, weights.simulation) },
        { id: 'taper', weight: Math.max(5, weights.taper) },
      ]);
      if (dayMap.taper === 0) {
        dayMap.taper = 1;
        if (dayMap.practice > 1) dayMap.practice -= 1;
        else if (dayMap.simulation > 1) dayMap.simulation -= 1;
      }
      if (dayMap.practice === 0) {
        dayMap.practice = 1;
        if (dayMap.simulation > 1) dayMap.simulation -= 1;
        else if (dayMap.taper > 1) dayMap.taper -= 1;
      }
    }
  } else {
    dayMap = allocateIntegerDaysByWeight(daysLeft, [
      { id: 'learn', weight: weights.learn },
      { id: 'practice', weight: weights.practice },
      { id: 'simulation', weight: weights.simulation },
      { id: 'taper', weight: weights.taper },
    ]);
  }

  const order: RunwayPhaseId[] = ['learn', 'practice', 'simulation', 'taper'];
  const phases: RunwayPhaseSlice[] = [];
  let cursor = 0;
  for (const id of order) {
    const d = dayMap[id];
    const pct = Math.round((d / daysLeft) * 100);
    phases.push({
      id,
      pct,
      days: d,
      startDayOffset: cursor,
      endDayOffset: cursor + Math.max(0, d - 1),
    });
    cursor += d;
  }

  const firstActive = phases.find((p) => p.days > 0)?.id || 'taper';
  const summaryEn = triageHighYield
    ? `${daysLeft}d left · Triage mode: Learn skipped, focus on high-yield Practice (${dayMap.practice}d), Exam Simulation (${dayMap.simulation}d), Taper (${dayMap.taper}d).`
    : `${daysLeft}d runway · Learn ${dayMap.learn}d · Practice ${dayMap.practice}d · Exam Sim ${dayMap.simulation}d · Taper ${dayMap.taper}d.`;
  const summarySi = triageHighYield
    ? `දින ${daysLeft} ක් ඉතිරියි · ප්‍රමුඛතා මාදිලිය: ඉහළ ලකුණු පුහුණුව (${dayMap.practice}දි), විභාග අනුකරණ (${dayMap.simulation}දි), ලිහිල් කිරීම (${dayMap.taper}දි).`
    : `දින ${daysLeft} ක සැලැස්ම · ඉගෙනුම ${dayMap.learn}දි · පුහුණුව ${dayMap.practice}දි · අනුකරණ ${dayMap.simulation}දි · ලිහිල් ${dayMap.taper}දි.`;

  return {
    daysLeft,
    targetDate: opts.targetDate ?? null,
    triageHighYield,
    activePhase: firstActive,
    weights,
    phases,
    summaryEn,
    summarySi,
  };
}

export function getRunwayPhaseForDayOffset(runway: RunwayPlan, dayOffset: number): RunwayPhaseId {
  const safeOffset = Math.max(0, Math.round(dayOffset));
  for (const slice of runway.phases) {
    if (slice.days > 0 && safeOffset >= slice.startDayOffset && safeOffset <= slice.endDayOffset) {
      return slice.id;
    }
  }
  const lastActive = [...runway.phases].reverse().find((p) => p.days > 0);
  return lastActive?.id || 'taper';
}

export function computeRunwayPlanForDb(
  db: WorklogDB,
  plan?: PlanConfig,
  overrideTargetDate?: string | null
): RunwayPlan {
  const today = getTodayKey();
  const targetDate = overrideTargetDate ?? getCoachTargetDate(db, plan);
  const rawDaysLeft = targetDate ? diffDays(today, targetDate) : 60;
  const daysLeft = Math.max(1, rawDaysLeft);

  let theoryBehindPace = false;
  if (plan?.meta?.theoryDeadline && /^\d{4}-\d{2}-\d{2}$/.test(plan.meta.theoryDeadline)) {
    const daysToTheory = diffDays(today, plan.meta.theoryDeadline);
    const remainingTheory = plan.units.filter((u) => !db.theoryUnits?.[u.id]).length;
    if (
      remainingTheory > 0 &&
      ((daysToTheory <= 14 && remainingTheory > Math.max(0, daysToTheory)) ||
        remainingTheory > Math.max(1, daysToTheory) * 2)
    ) {
      theoryBehindPace = true;
    }
  }

  const runway = computeRunwayPlan(daysLeft, db.routineBlueprint?.runwayWeights, {
    targetDate,
    highYieldOnly: Boolean(db.routineBlueprint?.highYieldOnly || theoryBehindPace),
  });
  return theoryBehindPace ? { ...runway, theoryBehindPace: true } : runway;
}

export function getMinSleepMinutes(db: WorklogDB): number {
  const hrs = db.routineBlueprint?.minSleepHours ?? db.minSleepHours ?? 7;
  return clamp(Math.round(hrs * 60), 240, 660); // 4h to 11h, default 7h (420m)
}

export function getNextDayWakeMin(dayKey: string, db: WorklogDB): number {
  const nextKey = addDays(dayKey, 1);
  const nextDay = db.days?.[nextKey];
  const nextTrack: TrackType = nextDay?.track || inferTrackForDate(nextKey, db);
  return getWakeMinForTrack(nextTrack, db);
}

export function getHardSleepCutoffMin(
  dayKey: string,
  dayPrefCutoff: number | undefined,
  db: WorklogDB,
  planMaxCutoff = 1680
): number {
  const pref = dayPrefCutoff ?? db.sleepCutoffMin ?? 1380;
  const minSleepMin = getMinSleepMinutes(db);
  const nextWakeMin = getNextDayWakeMin(dayKey, db);
  const sleepFloorCeiling = nextWakeMin + 1440 - minSleepMin;
  return Math.min(Math.max(planMaxCutoff, 1680), pref, sleepFloorCeiling);
}

export function recordSleepNightEntry(
  db: WorklogDB,
  args: { dayKey: string; bedtimeMin: number; plannedCutoffMin?: number }
): SleepNightRecord {
  const day = db.days?.[args.dayKey];
  const prefCutoff = args.plannedCutoffMin ?? day?.cutoff ?? db.sleepCutoffMin ?? 1380;
  const wakeMin = getNextDayWakeMin(args.dayKey, db);
  const minSleepMin = getMinSleepMinutes(db);
  const actualSleepMin = Math.max(0, wakeMin + 1440 - args.bedtimeMin);
  const sleepHours = Number((actualSleepMin / 60).toFixed(2));
  const overrunMin = Math.max(0, Math.round(args.bedtimeMin - prefCutoff));
  const shortNight = actualSleepMin < minSleepMin;
  const rec: SleepNightRecord = {
    date: args.dayKey,
    plannedCutoffMin: Math.round(prefCutoff),
    wakeMin,
    bedtimeMin: Math.round(args.bedtimeMin),
    sleepHours,
    overrunMin,
    shortNight,
  };
  db.sleepLogs = {
    ...(db.sleepLogs || {}),
    [args.dayKey]: rec,
  };
  return rec;
}

export function computeSleepConsistency(
  db: WorklogDB,
  referenceDayKey = getTodayKey()
): SleepConsistencyStats {
  const minSleepMin = getMinSleepMinutes(db);
  const minSleepHours = Number((minSleepMin / 60).toFixed(1));
  const entries = Object.values(db.sleepLogs || {})
    .filter((r) => r && typeof r.date === 'string' && r.date <= referenceDayKey)
    .sort((a, b) => a.date.localeCompare(b.date));

  const recent = entries.slice(-14);
  const nightsTracked = recent.length;
  const onTimeNights = recent.filter((r) => r.overrunMin <= 0 && !r.shortNight).length;
  const shortNights = recent.filter((r) => r.shortNight).length;
  const overrunNights = recent.filter((r) => r.overrunMin > 0).length;
  const avgSleepHours =
    nightsTracked > 0
      ? Number((recent.reduce((acc, r) => acc + r.sleepHours, 0) / nightsTracked).toFixed(2))
      : null;
  const consistencyPct = nightsTracked > 0 ? Math.round((onTimeNights / nightsTracked) * 100) : 100;

  // Track consecutive weekday (< 7h) nights walking backwards until a >= 7h night is logged
  let consecutiveShortWeekdays = 0;
  for (let i = entries.length - 1; i >= 0; i--) {
    const rec = entries[i];
    if (rec.sleepHours >= 7) {
      break;
    }
    const dow = parseDateKey(rec.date).getDay();
    if (dow >= 1 && dow <= 5) {
      consecutiveShortWeekdays += 1;
    }
  }
  const weekdaySleepGuardActive = consecutiveShortWeekdays >= 2;

  const latestNight = entries.length > 0 ? entries[entries.length - 1] : null;
  const yesterdayKey = addDays(referenceDayKey, -1);
  const yesterdayRec = db.sleepLogs?.[yesterdayKey] || (latestNight?.date === referenceDayKey ? latestNight : null);
  const triggerRec =
    yesterdayRec ||
    (latestNight && Math.abs(diffDays(latestNight.date, referenceDayKey)) <= 1 ? latestNight : null);
  const needsRecoveryLoadCut = Boolean(
    (triggerRec && (triggerRec.overrunMin > 0 || triggerRec.shortNight)) ||
      weekdaySleepGuardActive
  );
  const baseRecoveryCut =
    triggerRec && (triggerRec.overrunMin > 0 || triggerRec.shortNight)
      ? clamp(
          Math.round(triggerRec.overrunMin / 3) + (triggerRec.shortNight ? 18 : 10),
          15,
          35
        )
      : 0;
  const recoveryCutPct = needsRecoveryLoadCut
    ? Math.max(baseRecoveryCut, weekdaySleepGuardActive ? 25 : 15)
    : 0;

  return {
    nightsTracked,
    minSleepHours,
    avgSleepHours,
    onTimeNights,
    shortNights,
    overrunNights,
    consistencyPct,
    latestNight,
    needsRecoveryLoadCut,
    recoveryCutPct,
    consecutiveShortWeekdays,
    weekdaySleepGuardActive,
  };
}

function unitMatchesTopicString(unit: PlanConfig['units'][number], topicRaw: string): boolean {
  const t = topicRaw.trim().toLowerCase();
  if (!t) return false;
  if (t === unit.id.toLowerCase() || t.includes(unit.code.toLowerCase())) return true;
  const titleWords = unit.title
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);
  if (unit.title.toLowerCase().includes(t) || t.includes(unit.title.toLowerCase())) return true;
  if (titleWords.some((w) => t.includes(w))) return true;
  for (const lv of unit.levels || []) {
    if (lv.lesson && t.includes(lv.lesson.toLowerCase())) return true;
    for (const subTopic of lv.topics || []) {
      const subLow = subTopic.toLowerCase();
      if (subLow.length >= 4 && (t.includes(subLow) || subLow.includes(t))) return true;
    }
  }
  return false;
}

export function rankTopicsByMarksPerHour(
  db: WorklogDB,
  plan: PlanConfig,
  opts: {
    subject?: string;
    highYieldOnly?: boolean;
    todayKey?: string;
  } = {}
): TopicRankEntry[] {
  const today = opts.todayKey || getTodayKey();
  const now = nowMs();
  const activeSubjects = db.academicProfile?.setupCompleted
    ? db.academicProfile.subjects.map((s) => normalizeSubjectId(s))
    : ['maths', 'physics', 'chemistry'];
  const mathsPart = db.academicProfile?.mathsPart || 'all';
  const highYieldOnly = opts.highYieldOnly ?? Boolean(db.routineBlueprint?.highYieldOnly);
  const filterSubj = opts.subject && opts.subject !== 'all' ? normalizeSubjectId(opts.subject) : null;

  const scopedUnits = plan.units.filter((u) => {
    const unitSubj = normalizeSubjectId(u.subject);
    if (filterSubj && unitSubj !== filterSubj) return false;
    if (!activeSubjects.includes(unitSubj)) return false;
    if (unitSubj === 'maths' && mathsPart !== 'all' && u.part && u.part !== mathsPart) return false;
    return true;
  });

  if (scopedUnits.length === 0) return [];

  const avgPeriods =
    scopedUnits.reduce((acc, u) => acc + Math.max(1, u.periods || 25), 0) / scopedUnits.length;

  // Map last studied date per unitId from db.days
  const lastStudiedByUnit = new Map<string, string>();
  for (const [dk, dayRec] of Object.entries(db.days || {})) {
    const blocks = [...(dayRec.class || []), ...(dayRec.home || [])];
    for (const b of blocks) {
      if (!b.unit) continue;
      if (b.status === 'completed' || b.status === 'running' || b.status === 'paused') {
        const prev = lastStudiedByUnit.get(b.unit);
        if (!prev || dk > prev) lastStudiedByUnit.set(b.unit, dk);
      }
    }
  }

  const ranked = scopedUnits.map((u): TopicRankEntry => {
    const st = calcUnitStats(db, u.id);
    const unitMarkPcts = [st.mcqPct, st.strPct, st.essPct].filter((v): v is number => v !== null);

    // PaperAttempt per-question topic breakdown
    let attemptGot = 0;
    let attemptMax = 0;
    for (const pa of db.paperAttempts || []) {
      const paSubj = pa.subject.toLowerCase();
      if (!paSubj.includes(u.subject) && !(u.subject === 'maths' && paSubj.includes('math'))) continue;
      for (const q of pa.questions || []) {
        if (unitMatchesTopicString(u, q.topic)) {
          attemptGot += Math.max(0, Number(q.got) || 0);
          attemptMax += Math.max(1, Number(q.max) || 1);
        }
      }
    }

    // MockExamResults byTopic breakdown
    let mockCorrect = 0;
    let mockTotal = 0;
    for (const mr of db.mockExamResults || []) {
      const mrSubj = mr.subject.toLowerCase();
      if (!mrSubj.includes(u.subject) && !(u.subject === 'maths' && mrSubj.includes('math'))) continue;
      for (const bt of mr.byTopic || []) {
        if (unitMatchesTopicString(u, bt.topic)) {
          mockCorrect += Math.max(0, Number(bt.correct) || 0);
          mockTotal += Math.max(1, Number(bt.total) || 1);
        }
      }
    }

    const combinedPcts = [...unitMarkPcts];
    if (attemptMax > 0) combinedPcts.push(Math.round((attemptGot / attemptMax) * 100));
    if (mockTotal > 0) combinedPcts.push(Math.round((mockCorrect / mockTotal) * 100));

    const currentPct =
      combinedPcts.length > 0
        ? Math.round(combinedPcts.reduce((a, b) => a + b, 0) / combinedPcts.length)
        : null;

    // Mistake notebook count (total & unresolved) for this unit
    let mistakeCount = 0;
    let unresolvedMistakeCount = 0;
    for (const mk of db.mistakeNotebook || []) {
      const mkSubj = mk.subject.toLowerCase();
      const idMatch = Boolean(mk.unitId && mk.unitId === u.id);
      const textMatch =
        (mkSubj.includes(u.subject) || (u.subject === 'maths' && mkSubj.includes('math'))) &&
        (unitMatchesTopicString(u, mk.topic) || unitMatchesTopicString(u, mk.prompt));
      if (idMatch || textMatch) {
        mistakeCount += 1;
        if (!mk.resolved) unresolvedMistakeCount += 1;
      }
    }
    const errorDensity = Number(
      (unresolvedMistakeCount / Math.max(1, (u.periods || 25) / 15)).toFixed(2)
    );

    // FSRS due items matching this unit (plus small fractional fallback if subject deck has overdue cards)
    let directDueFsrs = 0;
    let subjectDueFsrs = 0;
    for (const c of db.fsrsCards || []) {
      if (c.dueAt > now && c.state !== 'relearning') continue;
      const cs = c.subject.toLowerCase();
      const subjHit = cs.includes(u.subject) || (u.subject === 'maths' && cs.includes('math'));
      if (!subjHit) continue;
      subjectDueFsrs += 1;
      const tagHit =
        (c.tags || []).some((tg) => unitMatchesTopicString(u, tg)) ||
        unitMatchesTopicString(u, c.front);
      if (tagHit) directDueFsrs += 1;
    }
    const dueFsrsCount = directDueFsrs > 0 ? directDueFsrs : subjectDueFsrs > 0 ? 1 : 0;

    const theoryDone = Boolean(db.theoryUnits?.[u.id]);
    const lastStudied = lastStudiedByUnit.get(u.id) || null;
    const daysSinceStudied = lastStudied ? Math.max(0, diffDays(lastStudied, today)) : null;
    const isStale = daysSinceStudied !== null && daysSinceStudied >= 7;
    const isUntested = currentPct === null;
    const isUntestedOrStale = isUntested || isStale;

    const isModernWorkspace = Boolean(
      db.routineBlueprint ||
        db.academicProfile?.setupCompleted ||
        (db.paperAttempts?.length || 0) > 0 ||
        (db.mistakeNotebook?.length || 0) > 0 ||
        (db.sleepLogs && Object.keys(db.sleepLogs).length > 0) ||
        (db.selectedEssayUnitIds?.length || 0) > 0 ||
        (db.examCampaigns?.length || 0) > 0
    );

    const periodsWeight = Number(
      clamp((u.periods || 25) / Math.max(1, avgPeriods), 0.5, 2.2).toFixed(2)
    );
    const hasMarkWeight =
      isModernWorkspace &&
      typeof u.paperWeightMarks === 'number' &&
      Number.isFinite(u.paperWeightMarks) &&
      u.paperWeightMarks > 0;
    const syllabusWeight = hasMarkWeight
      ? Number(clamp((u.paperWeightMarks || 10) / 10, 0.35, 2.4).toFixed(2))
      : periodsWeight;
    const baselinePct = currentPct ?? (theoryDone ? 58 : 32);
    const roomToImprove = clamp(100 - baselinePct + Math.min(20, unresolvedMistakeCount * 5 + mistakeCount * 2), 5, 100);
    const allocMin = Math.max(60, u.allocMin || (u.periods || 25) * 25);
    const remainingFrac = theoryDone
      ? currentPct !== null
        ? clamp((100 - currentPct) / 100, 0.25, 0.75)
        : 0.45
      : 0.85;
    const hoursNeeded = Number(clamp((allocMin / 60) * remainingFrac, 0.75, 24).toFixed(2));
    const rawMarkPoints = hasMarkWeight ? (u.paperWeightMarks || 10) * (roomToImprove / 100) : syllabusWeight * roomToImprove;
    const marksPerHour = Number((rawMarkPoints / hoursNeeded).toFixed(2));

    const untestedOrStaleBoost = isUntested ? 8 : isStale ? 5 : 0;
    const fsrsBoost = directDueFsrs > 0 ? Math.min(14, directDueFsrs * 4) : subjectDueFsrs > 0 ? 2 : 0;
    const errorBoost = Math.min(20, unresolvedMistakeCount * 4 + Math.round(errorDensity * 3));
    const highYieldBoost = highYieldOnly && syllabusWeight >= 1 ? 4 : 0;
    const isSelectedEssay = Boolean(db.selectedEssayUnitIds?.includes(u.id));
    const roleBoost = !isModernWorkspace
      ? 0
      : u.isPractical
        ? 6
        : u.examRole === 'compulsory_core'
          ? 4
          : u.examRole === 'essay_choice'
            ? isSelectedEssay
              ? 5
              : (db.selectedEssayUnitIds?.length || 0) > 0
                ? -4
                : 0
            : 0;
    const score = Number(
      (marksPerHour + untestedOrStaleBoost + fsrsBoost + errorBoost + highYieldBoost + roleBoost).toFixed(2)
    );

    const reasonsEn: string[] = [];
    const reasonsSi: string[] = [];
    if (hasMarkWeight) {
      reasonsEn.push(`${u.paperWeightMarks}m exam weight`);
      reasonsSi.push(`විභාග ලකුණු ${u.paperWeightMarks}`);
    }
    if (isModernWorkspace && u.isPractical) {
      reasonsEn.push('Lab / Practical');
      reasonsSi.push('ප්‍රායෝගික පරීක්ෂණ');
    } else if (isModernWorkspace && u.examRole === 'compulsory_core') {
      reasonsEn.push('Core');
      reasonsSi.push('අනිවාර්ය');
    } else if (isModernWorkspace && isSelectedEssay) {
      reasonsEn.push('Essay Choice');
      reasonsSi.push('රචනා තේරීම');
    }
    if (currentPct !== null) {
      reasonsEn.push(`${currentPct}% marks`);
      reasonsSi.push(`ලකුණු ${currentPct}%`);
    } else {
      reasonsEn.push('untested');
      reasonsSi.push('පරීක්ෂා නොකළ');
    }
    if (!theoryDone) {
      reasonsEn.push('theory pending');
      reasonsSi.push('සිද්ධාන්ත ඉතිරි');
    }
    if (unresolvedMistakeCount > 0) {
      reasonsEn.push(`${unresolvedMistakeCount} unresolved mistake${unresolvedMistakeCount === 1 ? '' : 's'}`);
      reasonsSi.push(`නොවිසඳුණු වැරදි ${unresolvedMistakeCount}`);
    } else if (mistakeCount > 0) {
      reasonsEn.push(`${mistakeCount} mistake${mistakeCount === 1 ? '' : 's'}`);
      reasonsSi.push(`වැරදි ${mistakeCount}`);
    }
    if (directDueFsrs > 0) {
      reasonsEn.push(`${directDueFsrs} FSRS due`);
      reasonsSi.push(`FSRS ${directDueFsrs} ඉතිරි`);
    } else if (isStale && daysSinceStudied !== null) {
      reasonsEn.push(`${daysSinceStudied}d stale`);
      reasonsSi.push(`දින ${daysSinceStudied} පැරණි`);
    }

    const whyEn = isModernWorkspace
      ? `${reasonsEn.join(' · ')} (~${marksPerHour.toFixed(1)} marks/hr)`
      : `${reasonsEn.join(' · ')} (~${Math.round(marksPerHour)} pts/hr)`;
    const whySi = isModernWorkspace
      ? `${reasonsSi.join(' · ')} (පැයට ~${marksPerHour.toFixed(1)} ලකුණු)`
      : `${reasonsSi.join(' · ')} (පැයට ~${Math.round(marksPerHour)} ලකුණු)`;

    return {
      unitId: u.id,
      code: u.code,
      subject: u.subject,
      title: u.title,
      score,
      marksPerHour,
      syllabusWeight,
      roomToImprove,
      hoursNeeded,
      currentPct,
      dueFsrsCount,
      mistakeCount,
      unresolvedMistakeCount,
      errorDensity,
      isWeak20: false,
      ...(hasMarkWeight ? { paperWeightMarks: u.paperWeightMarks } : {}),
      ...(u.examRole ? { examRole: u.examRole } : {}),
      ...(u.isPractical ? { isPractical: true } : {}),
      daysSinceStudied,
      isUntestedOrStale,
      theoryDone,
      whyEn,
      whySi,
    };
  });

  // Weak-20% Unit Hunter: flag lowest-scoring 20% of units (or highest unresolved mistake density)
  // until their mastery/marks exceed 85% (and no unresolved mistakes remain when marks >= 85).
  const weakQuota = Math.max(1, Math.ceil(ranked.length * 0.2));
  const weakCandidates = ranked
    .filter((r) => {
      if (r.currentPct !== null && r.currentPct >= 85) {
        return false;
      }
      return (r.currentPct !== null && r.currentPct < 85) || (r.unresolvedMistakeCount || 0) > 0;
    })
    .sort((a, b) => {
      const aWeakScore = (a.currentPct ?? 55) - (a.unresolvedMistakeCount || 0) * 14 - (a.errorDensity || 0) * 6;
      const bWeakScore = (b.currentPct ?? 55) - (b.unresolvedMistakeCount || 0) * 14 - (b.errorDensity || 0) * 6;
      return aWeakScore - bWeakScore || b.score - a.score;
    })
    .slice(0, weakQuota);

  const weakIds = new Set(weakCandidates.map((c) => c.unitId));
  for (const item of ranked) {
    if (weakIds.has(item.unitId)) {
      item.isWeak20 = true;
      item.score = Number((item.score + 12).toFixed(2));
      item.whyEn = `Weak-20% priority · ${item.whyEn}`;
      item.whySi = `දුර්වල 20% ප්‍රමුඛතාව · ${item.whySi}`;
    }
  }

  // Safeguard 1: 7-Day Subject-Balance Floor (< 20% of recent 7d hours outside deep_focus override)
  const todayFocus = db.days?.[today]?.focus || db.focus || 'deep_focus';
  if ((!opts.subject || opts.subject === 'all') && todayFocus !== 'deep_focus') {
    const subjectsInScope = Array.from(new Set(scopedUnits.map((u) => normalizeSubjectId(u.subject))));
    const coreActive = subjectsInScope.filter((s) => activeSubjects.includes(s));
    if (coreActive.length >= 2) {
      const sec7d: Record<string, number> = Object.fromEntries(coreActive.map((s) => [s, 0]));
      const windowStart = addDays(today, -6);
      for (const [dk, dayRec] of Object.entries(db.days || {})) {
        if (dk < windowStart || dk > today) continue;
        for (const b of [...(dayRec.class || []), ...(dayRec.home || [])]) {
          if (b.status !== 'completed') continue;
          if (
            b.cat === 'class_session' ||
            b.cat === 'vtaper' ||
            b.cat === 'hobby' ||
            b.cat === 'adaptive_buffer' ||
            b.cat === 'free_time' ||
            b.cat === 'walk'
          ) {
            continue;
          }
          const catSubj = plan.categories[b.cat]?.subj;
          const unitSubj = b.unit ? plan.units.find((x) => x.id === b.unit)?.subject : undefined;
          const customSubj = b.customSubject ? normalizeSubjectId(b.customSubject) : undefined;
          const sKey = unitSubj
            ? normalizeSubjectId(unitSubj)
            : customSubj && customSubj in sec7d
              ? customSubj
              : catSubj && catSubj in sec7d
                ? catSubj
                : undefined;
          if (sKey && sKey in sec7d) {
            sec7d[sKey] += getBlockEffectiveSec(b);
          }
        }
      }
      const total7dSec = coreActive.reduce((acc, s) => acc + (sec7d[s] || 0), 0);
      if (total7dSec > 0) {
        const preSorted = [...ranked].sort(
          (a, b) => b.score - a.score || b.marksPerHour - a.marksPerHour || a.unitId.localeCompare(b.unitId)
        );
        for (const s of coreActive) {
          if ((sec7d[s] || 0) / total7dSec < 0.2) {
            const topForSubj = preSorted.find((r) => normalizeSubjectId(r.subject) === s);
            if (topForSubj) {
              topForSubj.score = Number((topForSubj.score + 30).toFixed(2));
              topForSubj.subjectFloorBoostApplied = true;
              topForSubj.whyEn = `7d balance floor (<20%) · ${topForSubj.whyEn}`;
              topForSubj.whySi = `දින 7 විෂය සමබරතා ආරක්ෂාව (<20%) · ${topForSubj.whySi}`;
            }
          }
        }
      }
    }
  }

  ranked.sort((a, b) => b.score - a.score || b.marksPerHour - a.marksPerHour || a.unitId.localeCompare(b.unitId));
  if (highYieldOnly && ranked.length > 4) {
    const keepCount = Math.max(3, Math.ceil(ranked.length * 0.55));
    return ranked.slice(0, keepCount);
  }
  return ranked;
}

function estimateFixedOccupiedMinutesForWeekday(
  dayKey: string,
  track: TrackType,
  db: WorklogDB
): number {
  const dow = parseDateKey(dayKey).getDay();
  const bp = db.routineBlueprint;
  if (!bp) {
    return track === 'class' ? 420 : 90;
  }
  let busy = 0;
  if (track === 'class' && bp.hasSchool && bp.schoolDays?.includes(dow)) {
    busy += Math.max(0, (bp.schoolEndMin || 810) - (bp.schoolStartMin || 450));
  }
  for (const cls of bp.recurringClasses || []) {
    if (cls.days?.includes(dow)) busy += Math.max(0, cls.durationMin || 0);
  }
  for (const ft of bp.freeTimes || []) {
    if (ft.days?.includes(dow)) busy += Math.max(0, ft.durationMin || 0);
  }
  if (bp.bodyTraining?.enabled && bp.bodyTraining.style !== 'none' && bp.bodyTraining.days?.includes(dow)) {
    busy += Math.max(0, bp.bodyTraining.durationMin || 0);
  }
  for (const hb of bp.hobbies || []) {
    if (hb.days?.includes(dow)) busy += Math.max(0, hb.durationMin || 0);
  }
  return busy;
}

export function evaluateCoachFeasibility(
  db: WorklogDB,
  plan: PlanConfig,
  overrideTargetDate?: string | null
): FeasibilityReport {
  const today = getTodayKey();
  const targetDate = overrideTargetDate ?? getCoachTargetDate(db, plan);
  const daysLeft = Math.max(1, targetDate ? diffDays(today, targetDate) : 60);

  const ranked = rankTopicsByMarksPerHour(db, plan, { todayKey: today });
  const activeCustomSubjects = (db.academicProfile?.customSubjects || []).length;
  const curriculumHours =
    ranked.length > 0
      ? ranked.reduce((acc, r) => acc + r.hoursNeeded, 0)
      : Math.max(12, activeCustomSubjects * 20);
  const campaignPaperHours = (db.examCampaigns || []).reduce(
    (acc, c) => acc + Math.max(0, c.targetPapers || 0) * 1.5,
    0
  );
  const strengthGapHours = (db.strengthTargets || []).reduce((acc, st) => {
    const gap = Math.max(0, st.targetValue - st.currentValue);
    return acc + (gap > 0 ? 4 : 0);
  }, 0);
  const hoursNeeded = Number((curriculumHours + campaignPaperHours + strengthGapHours).toFixed(1));

  // Sample 7-day cycle to compute available study hours up to deadline strictly within hard sleep floor
  const minSleepMin = getMinSleepMinutes(db);
  const prefCutoff = db.sleepCutoffMin ?? 1380;
  let cycleAvailMin = 0;
  let cycleHeadroomMin = 0;
  const maxTrackableStudyMinPerDay = (track: TrackType) => (track === 'home' ? 540 : 360);

  const sampleDays = Math.min(7, daysLeft);
  for (let i = 0; i < sampleDays; i++) {
    const dk = addDays(today, i);
    const track = db.days?.[dk]?.track || inferTrackForDate(dk, db);
    const wakeMin = getWakeMinForTrack(track, db);
    const nextWake = getNextDayWakeMin(dk, db);
    const hardCutoff = Math.min(prefCutoff, nextWake + 1440 - minSleepMin);
    const rawWindow = Math.max(0, hardCutoff - wakeMin);
    const busy = estimateFixedOccupiedMinutesForWeekday(dk, track, db);
    const netRoomBeforeSleep = Math.max(0, Math.floor((rawWindow - busy) * 0.88));
    const plannedCap = Math.min(netRoomBeforeSleep, maxTrackableStudyMinPerDay(track));
    cycleAvailMin += plannedCap;
    cycleHeadroomMin += Math.max(0, netRoomBeforeSleep - plannedCap);
  }

  const dailyAvailMin = cycleAvailMin / Math.max(1, sampleDays);
  const dailyHeadroomMin = cycleHeadroomMin / Math.max(1, sampleDays);
  const hoursAvailable = Number(((dailyAvailMin * daysLeft) / 60).toFixed(1));
  const dailyAvailableAvgHours = Number((dailyAvailMin / 60).toFixed(1));
  const headroomHoursBeforeSleep = Number(((dailyHeadroomMin * daysLeft) / 60).toFixed(1));
  const loadRatio = Number((hoursNeeded / Math.max(0.5, hoursAvailable)).toFixed(2));

  let status: FeasibilityStatus = 'on_track';
  if (loadRatio > 1.05 || hoursAvailable <= 0.5) status = 'unrealistic';
  else if (loadRatio > 0.85) status = 'at_risk';

  const options: FeasibilityOption[] = [];
  if (status !== 'on_track') {
    const highYieldCutHours = Number((hoursNeeded * 0.55).toFixed(1));
    options.push({
      action: 'cut_scope_high_yield',
      labelEn: `Cut scope to high-yield (~${highYieldCutHours}h)`,
      labelSi: `ඉහළ ලකුණු ඒකක පමණක් තෝරන්න (~පැ ${highYieldCutHours})`,
      detailEn: 'Focuses on top 55% syllabus topics ranked by marks gained per hour.',
      detailSi: 'පැයකට වැඩිම ලකුණු ලැබෙන 55% ඒකකවලට සීමා කරයි.',
    });

    const neededDaysAtCurrentPace = Math.max(
      daysLeft + 1,
      Math.ceil((hoursNeeded * 1.05) / Math.max(0.5, dailyAvailableAvgHours || 1))
    );
    const suggestedDate = addDays(today, neededDaysAtCurrentPace);
    options.push({
      action: 'move_deadline',
      labelEn: `Move target date to ${suggestedDate}`,
      labelSi: `ඉලක්ක දිනය ${suggestedDate} දක්වා ගෙන යන්න`,
      detailEn: `Adds ${neededDaysAtCurrentPace - daysLeft}d so daily load stays under your ${Number((minSleepMin / 60).toFixed(1))}h sleep floor.`,
      detailSi: `නින්ද පැය ${Number((minSleepMin / 60).toFixed(1))} ආරක්ෂා කරමින් දින ${neededDaysAtCurrentPace - daysLeft} ක් එක් කරයි.`,
      suggestedDate,
    });

    const shortfallHours = Math.max(0, hoursNeeded - hoursAvailable);
    const extraDailyMin =
      headroomHoursBeforeSleep > 0.5
        ? Math.min(
            Math.round((dailyHeadroomMin / 5)) * 5,
            Math.max(15, Math.ceil(((shortfallHours * 60) / daysLeft) / 5) * 5)
          )
        : 0;
    if (extraDailyMin >= 15) {
      options.push({
        action: 'add_hours_within_sleep',
        labelEn: `Add +${extraDailyMin}m/day inside sleep cap`,
        labelSi: `නින්ද සීමාව තුළ දිනකට +${extraDailyMin}මි එක් කරන්න`,
        detailEn: 'Uses spare daytime gaps without crossing your sleep cutoff.',
        detailSi: 'නින්ද සීමාව නොඉක්මවා දිවා ඉඩ භාවිතා කරයි.',
        extraDailyMin,
      });
    }
  }

  const summaryEn =
    status === 'on_track'
      ? `On track: ${hoursNeeded}h needed vs ${hoursAvailable}h available before sleep limits (${daysLeft}d left).`
      : status === 'at_risk'
        ? `At risk: ${hoursNeeded}h needed for ${hoursAvailable}h available (${daysLeft}d left, ${Math.round(loadRatio * 100)}% load).`
        : `Unrealistic before sleep floor: ${hoursNeeded}h needed, only ${hoursAvailable}h available in ${daysLeft}d.`;

  const summarySi =
    status === 'on_track'
      ? `නිවැරදි මඟේ: නින්ද සීමාවට පෙර පැය ${hoursAvailable} ක් ඇත (අවශ්‍ය පැය ${hoursNeeded} · දින ${daysLeft}).`
      : status === 'at_risk'
        ? `අවදානම්: ඉතිරි දින ${daysLeft} තුළ පැය ${hoursAvailable} කට පැය ${hoursNeeded} ක් අවශ්‍යයි (${Math.round(loadRatio * 100)}%).`
        : `නින්ද සීමාව තුළ කළ නොහැක: දින ${daysLeft} තුළ ඇත්තේ පැය ${hoursAvailable} ක් පමණි (අවශ්‍ය පැය ${hoursNeeded}).`;

  return {
    status,
    daysLeft,
    hoursNeeded,
    hoursAvailable,
    dailyAvailableAvgHours,
    loadRatio,
    headroomHoursBeforeSleep,
    summaryEn,
    summarySi,
    options,
  };
}

export function computeSubjectMarkProjections(
  db: WorklogDB,
  plan: PlanConfig
): SubjectMarkForecast[] {
  const today = getTodayKey();
  const targetDate = getCoachTargetDate(db, plan);
  const daysLeft = Math.max(1, targetDate ? diffDays(today, targetDate) : 60);
  const sleepStats = computeSleepConsistency(db, today);
  const feasibility = evaluateCoachFeasibility(db, plan, targetDate);

  const rawSubjs =
    db.academicProfile?.setupCompleted && db.academicProfile.subjects.length > 0
      ? db.academicProfile.subjects.map((s) => normalizeSubjectId(s))
      : ['maths', 'physics', 'chemistry'];
  const uniqueSubjs = Array.from(new Set(rawSubjs));
  const perSubjectAvailHours = Number(
    (feasibility.hoursAvailable / Math.max(1, uniqueSubjs.length)).toFixed(1)
  );

  // Adherence per subject family from past completed vs missed blocks
  const adherenceBySubj = new Map<string, { done: number; missed: number }>();
  for (const dayRec of Object.values(db.days || {})) {
    for (const b of [...(dayRec.class || []), ...(dayRec.home || [])]) {
      if (b.status !== 'completed' && b.status !== 'missed') continue;
      if (b.cat === 'adaptive_buffer' || b.cat === 'free_time' || b.cat === 'hobby' || b.cat === 'vtaper' || b.cat === 'walk') continue;
      const catSubj = plan.categories[b.cat]?.subj;
      const unitSubj = b.unit ? plan.units.find((u) => u.id === b.unit)?.subject : undefined;
      const key = normalizeSubjectId(b.customSubject || unitSubj || catSubj || 'general').toLowerCase();
      const cur = adherenceBySubj.get(key) || { done: 0, missed: 0 };
      if (b.status === 'completed') cur.done += 1;
      else cur.missed += 1;
      adherenceBySubj.set(key, cur);
    }
  }

  return uniqueSubjs.map((subj) => {
    const subjLower = normalizeSubjectId(subj).toLowerCase();
    const marksSamples: number[] = [];

    // 1. unitMarks
    for (const u of plan.units) {
      if (normalizeSubjectId(u.subject).toLowerCase() !== subjLower) continue;
      const st = calcUnitStats(db, u.id);
      const tot = st.mt + st.st + st.etot;
      if (tot > 0) marksSamples.push(Math.round(((st.mg + st.sg + st.eg) / tot) * 100));
    }
    // 2. paperAttempts
    for (const pa of db.paperAttempts || []) {
      const s = normalizeSubjectId(pa.subject).toLowerCase();
      if ((s === subjLower || (subjLower === 'maths' && s.includes('math'))) && pa.totalMax > 0) {
        marksSamples.push(Math.round((pa.totalGot / pa.totalMax) * 100));
      }
    }
    // 3. mockExamResults
    for (const mr of db.mockExamResults || []) {
      const s = normalizeSubjectId(mr.subject).toLowerCase();
      if (s === subjLower || (subjLower === 'maths' && s.includes('math'))) {
        marksSamples.push(mr.pct);
      }
    }
    // 4. termTests
    for (const tt of db.termTests || []) {
      const slot =
        subjLower === 'maths'
          ? tt.maths
          : subjLower === 'physics'
            ? tt.physics
            : subjLower === 'chemistry'
              ? tt.chemistry
              : tt.customSubjects?.find((c) => normalizeSubjectId(c.name).toLowerCase() === subjLower);
      if (slot && slot.total > 0) {
        marksSamples.push(Math.round((slot.got / slot.total) * 100));
      }
    }
    // 5. paperClasses
    for (const pc of db.paperClasses || []) {
      const s = normalizeSubjectId(pc.customSubject || pc.subject).toLowerCase();
      if (s === subjLower || (subjLower === 'maths' && s.includes('math'))) {
        for (const e of pc.entries || []) {
          if (e.total > 0) marksSamples.push(Math.round((e.got / e.total) * 100));
        }
      }
    }

    const sampleCount = marksSamples.length;
    const currentPct =
      sampleCount > 0
        ? Math.round(marksSamples.reduce((a, b) => a + b, 0) / sampleCount)
        : null;

    const adh = adherenceBySubj.get(subjLower);
    const adhTotal = adh ? adh.done + adh.missed : 0;
    const adherencePct = adhTotal > 0 ? Math.round((adh!.done / adhTotal) * 100) : 72;
    const sleepConsistencyPct = sleepStats.consistencyPct;

    const unitRanks = rankTopicsByMarksPerHour(db, plan, {
      subject: subjLower,
      todayKey: today,
    });
    const subjHoursNeeded =
      unitRanks.length > 0
        ? unitRanks.reduce((acc, r) => acc + r.hoursNeeded, 0)
        : 24;

    const coverageRatio = clamp(perSubjectAvailHours / Math.max(1, subjHoursNeeded), 0.1, 1.25);
    const paceEfficiency = clamp(
      0.42 + 0.38 * (adherencePct / 100) + 0.2 * (sleepConsistencyPct / 100),
      0.35,
      1.05
    );
    const basePct = currentPct ?? 45;
    const roomToGrow = Math.max(0, 96 - basePct);
    const expectedGain = Math.round(roomToGrow * clamp(coverageRatio * paceEfficiency * 0.7, 0, 0.88));
    const projectedExpected = clamp(basePct + expectedGain, 0, 99);

    const spread = sampleCount >= 6 ? 5 : sampleCount >= 2 ? 9 : 14;
    const projectedLow = clamp(projectedExpected - spread, 0, projectedExpected);
    const projectedHigh = clamp(projectedExpected + spread, projectedExpected, 100);

    const targetPct = clamp(
      Math.round(db.routineBlueprint?.subjectTargetMarks?.[subj] ?? db.routineBlueprint?.subjectTargetMarks?.[subjLower] ?? 75),
      1,
      100
    );
    const gapToTarget = targetPct - projectedExpected;
    const confidence: SubjectMarkForecast['confidence'] =
      sampleCount >= 6 ? 'solid' : sampleCount >= 2 ? 'moderate' : 'sparse';

    const labelEn = getSubjectDisplayName(subj, db);
    const labelSi =
      subjLower === 'maths'
        ? 'සංයුක්ත ගණිතය'
        : subjLower === 'physics'
          ? 'භෞතික විද්‍යාව'
          : subjLower === 'chemistry'
            ? 'රසායන විද්‍යාව'
            : labelEn;

    const noteEn =
      confidence === 'sparse'
        ? `Low data (${sampleCount} mark sample${sampleCount === 1 ? '' : 's'}): wide ±${spread}% range until more papers or unit marks are logged.`
        : `${sampleCount} mark samples · ${adherencePct}% adherence · ${sleepConsistencyPct}% sleep consistency over ${daysLeft}d.`;
    const noteSi =
      confidence === 'sparse'
        ? `දත්ත අඩුයි (ලකුණු නියැදි ${sampleCount}): තවත් ලකුණු සටහන් කරන තෙක් ±${spread}% පරාසයක් ඇත.`
        : `ලකුණු නියැදි ${sampleCount} · සැසි අඛණ්ඩතාව ${adherencePct}% · නින්ද අඛණ්ඩතාව ${sleepConsistencyPct}% (දින ${daysLeft}).`;

    return {
      subject: subj,
      labelEn,
      labelSi,
      currentPct,
      targetPct,
      projectedLow,
      projectedHigh,
      projectedExpected,
      gapToTarget,
      hoursAvailableToDeadline: perSubjectAvailHours,
      adherencePct,
      sleepConsistencyPct,
      sampleCount,
      confidence,
      noteEn,
      noteSi,
    };
  });
}

export interface BodyCheckInEvaluation {
  weightKg: number | null;
  proteinGrams: number | null;
  proteinTargetG: number | null;
  proteinHit: boolean;
  calorieDeficitHit: boolean;
  overloadBeatLast: boolean;
  hitsCount: number;
}

export function evaluateBodyCheckIn(checkIn?: DailyBodyCheckIn): BodyCheckInEvaluation {
  const weightKg =
    typeof checkIn?.weightKg === 'number' && Number.isFinite(checkIn.weightKg) && checkIn.weightKg > 0
      ? Number(checkIn.weightKg.toFixed(1))
      : null;
  const proteinGrams =
    typeof checkIn?.proteinGrams === 'number' && Number.isFinite(checkIn.proteinGrams) && checkIn.proteinGrams >= 0
      ? Math.round(checkIn.proteinGrams)
      : null;
  const proteinTargetG = weightKg !== null ? Math.round(weightKg * 1.6) : null;
  const proteinHit = proteinTargetG !== null && proteinGrams !== null && proteinGrams >= proteinTargetG;
  const calorieDeficitHit = Boolean(checkIn?.calorieDeficitHit);
  const overloadBeatLast = Boolean(checkIn?.overloadBeatLast);
  const hitsCount = (calorieDeficitHit ? 1 : 0) + (proteinHit ? 1 : 0) + (overloadBeatLast ? 1 : 0);
  return {
    weightKg,
    proteinGrams,
    proteinTargetG,
    proteinHit,
    calorieDeficitHit,
    overloadBeatLast,
    hitsCount,
  };
}

export function isTemptationBundleTimerActive(
  db: WorklogDB | null | undefined,
  plan: PlanConfig | null | undefined,
  paperHubGuardActive = false
): boolean {
  if (paperHubGuardActive) return true;
  if (!db) return false;
  for (const day of Object.values(db.days || {})) {
    for (const blk of [...(day.class || []), ...(day.home || [])]) {
      if (blk.status !== 'running') continue;
      if (blk.cat === 'adaptive_buffer' || blk.cat === 'free_time') continue;
      if (blk.cat === 'vtaper') return true;
      if (plan ? isPaperBlock(blk, plan) : Boolean(blk.isPaper)) return true;
    }
  }
  return false;
}

export interface WeightPlateauDiagnostic {
  latestWeightKg: number | null;
  weightDelta14dKg: number | null;
  deficitDays14d: number;
  plateauFlagged: boolean;
  isSunday: boolean;
  needsSundayCheck: boolean;
  mergedLogs: Array<{ date: string; kg: number }>;
  noteEn: string;
  noteSi: string;
}

export function computeWeightPlateauDiagnostic(
  db: WorklogDB,
  referenceDayKey = getTodayKey()
): WeightPlateauDiagnostic {
  const byDate = new Map<string, number>();
  for (const [dk, dayRec] of Object.entries(db.days || {})) {
    const w = dayRec?.bodyCheckIn?.weightKg ?? dayRec?.fitnessLog?.weightKg;
    if (typeof w === 'number' && Number.isFinite(w) && w > 0) {
      byDate.set(dk, Number(w.toFixed(1)));
    }
  }
  for (const wl of db.weightLogs || []) {
    if (wl && typeof wl.date === 'string' && typeof wl.kg === 'number' && wl.kg > 0) {
      byDate.set(wl.date, Number(wl.kg.toFixed(1)));
    }
  }
  const mergedLogs = Array.from(byDate.entries())
    .filter(([d]) => d <= referenceDayKey)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, kg]) => ({ date, kg }));

  const latestWeightKg = mergedLogs.length > 0 ? mergedLogs[mergedLogs.length - 1].kg : null;
  const latestDate = mergedLogs.length > 0 ? mergedLogs[mergedLogs.length - 1].date : null;

  const windowStart = addDays(referenceDayKey, -14);
  let deficitDays14d = 0;
  for (const [dk, dayRec] of Object.entries(db.days || {})) {
    if (dk < windowStart || dk > referenceDayKey) continue;
    const hit = dayRec?.bodyCheckIn?.calorieDeficitHit ?? dayRec?.fitnessLog?.calorieDeficitHit;
    if (hit) deficitDays14d++;
  }

  let weightDelta14dKg: number | null = null;
  let plateauFlagged = false;
  if (mergedLogs.length >= 2) {
    const baselineBeforeWindow = [...mergedLogs].reverse().find((x) => x.date <= windowStart);
    const oldestInOrBeforeWindow =
      baselineBeforeWindow || mergedLogs.find((x) => x.date >= windowStart) || mergedLogs[0];
    const newest = mergedLogs[mergedLogs.length - 1];
    if (newest.date !== oldestInOrBeforeWindow.date) {
      weightDelta14dKg = Number((newest.kg - oldestInOrBeforeWindow.kg).toFixed(1));
      const spanDays = diffDays(oldestInOrBeforeWindow.date, newest.date);
      if (deficitDays14d >= 10 && spanDays >= 10 && weightDelta14dKg >= 0) {
        plateauFlagged = true;
      }
    }
  }

  const isSunday = parseDateKey(referenceDayKey).getDay() === 0;
  const daysSinceWeight = latestDate ? diffDays(latestDate, referenceDayKey) : 99;
  const needsSundayCheck = isSunday ? latestDate !== referenceDayKey : daysSinceWeight >= 7;

  const noteEn = plateauFlagged
    ? `${deficitDays14d} deficit days logged with zero drop (${weightDelta14dKg! >= 0 ? `+${weightDelta14dKg}` : weightDelta14dKg} kg) — verify food tracking accuracy or lower intake by ~150 kcal.`
    : needsSundayCheck
      ? 'Sunday weekly weigh-in due — log morning fasted weight (kg) to verify fat-loss trend.'
      : latestWeightKg !== null
        ? `Latest logged: ${latestWeightKg} kg${weightDelta14dKg !== null ? ` (${weightDelta14dKg >= 0 ? '+' : ''}${weightDelta14dKg} kg over recent logs)` : ''}.`
        : 'Log weekly Sunday morning weight (kg) to calibrate calorie deficit.';

  const noteSi = plateauFlagged
    ? `කැලරි අඩු දින ${deficitDays14d} ක් සමඟ බර අඩු නොවීය (${weightDelta14dKg! >= 0 ? `+${weightDelta14dKg}` : weightDelta14dKg} kg) — ආහාර ගණනය පරීක්ෂා කර ~150 kcal කපා හරින්න.`
    : needsSundayCheck
      ? 'ඉරිදා සතිපතා බර පරීක්ෂාව — ප්‍රගතිය තහවුරු කිරීමට උදෑසන බර (kg) සටහන් කරන්න.'
      : latestWeightKg !== null
        ? `අවසන් බර: ${latestWeightKg} kg${weightDelta14dKg !== null ? ` (වෙනස ${weightDelta14dKg >= 0 ? '+' : ''}${weightDelta14dKg} kg)` : ''}.`
        : 'සතිපතා ඉරිදා උදෑසන බර (kg) සටහන් කරන්න.';

  return {
    latestWeightKg,
    weightDelta14dKg,
    deficitDays14d,
    plateauFlagged,
    isSunday,
    needsSundayCheck,
    mergedLogs,
    noteEn,
    noteSi,
  };
}
