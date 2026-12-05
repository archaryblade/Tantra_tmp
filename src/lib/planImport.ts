import type {
  AcademicProfile,
  CategoryId,
  ExamCampaign,
  FocusMode,
  IntensityMode,
  PlanConfig,
  RoutineBlueprint,
  SyllabusLevel,
  TrackType,
  UiAppearanceSettings,
  UnifiedUnit,
  UserProfile,
  VTaperStage,
  WorklogDB,
} from '../types.ts';
import { clamp } from './math.ts';
import { getTodayKey, nowMs } from './time.ts';
import { isSafeAvatarDataUrl } from './avatar.ts';

export const CM_TO_NIE_MAP: Record<string, string[]> = {
  cm01: ['mp01', 'mp07'],
  cm02: ['mp02'],
  cm03: ['mp03'],
  cm04: ['mp04'],
  cm05: ['mp05'],
  cm06: ['mp05'],
  cm07: ['mp24'],
  cm08: ['mp22'],
  cm09: ['mp19'],
  cm10: ['mp20', 'mp21'],
  cm11: ['mp25'],
  cm12: ['mp23'],
  cm13: ['mp08', 'mp09', 'mp10'],
  cm14: ['mp09'],
  cm15: ['mp11'],
  cm16: ['mp12'],
  cm17: ['mp17', 'mp18'],
  cm18: ['mp18'],
  cm19: ['mp26', 'mp27'],
  cm20: ['mp13'],
  cm21: ['mp14'],
  cm22: ['mp14'],
  cm23: ['mp14'],
  cm24: ['mp15'],
  cm25: ['mp16'],
  cm26: ['mp16'],
  cm27: ['mp16'],
  cm28: ['mp16'],
  cm29: ['mp16'],
  cm30: ['ma01'],
  cm31: ['ma01'],
  cm32: ['ma02'],
  cm33: ['ma02'],
  cm34: ['ma02'],
  cm35: ['ma02'],
  cm36: ['ma02'],
  cm37: ['ma03'],
  cm38: ['ma03'],
  cm39: ['ma03'],
  cm40: ['ma03'],
  cm41: ['ma03'],
  cm42: ['ma03'],
  cm43: ['ma03'],
  cm44: ['ma04', 'ma05'],
};

interface RawSyllabusUnit {
  id?: string;
  unit_id?: string;
  title?: string;
  unit_title?: string;
  periods?: number;
  total_periods?: number;
  levels?: SyllabusLevel[];
}

export interface RawSyllabus {
  meta?: unknown;
  physics?: { units: RawSyllabusUnit[] };
  chemistry?: { units: RawSyllabusUnit[] };
  maths?: { units: RawSyllabusUnit[] };
  [subjectKey: string]: { units: RawSyllabusUnit[] } | unknown;
}

const SYLLABUS_SUBJECT_ALIASES: Record<string, string> = {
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

function normalizeSyllabusSubjectKey(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  return SYLLABUS_SUBJECT_ALIASES[trimmed.toLowerCase()] || trimmed;
}

export function getRawSyllabusSubjectBuckets(
  rawSyllabus: unknown
): Array<{ subjectKey: string; units: RawSyllabusUnit[] }> {
  if (!isPlainObject(rawSyllabus)) return [];
  const buckets: Array<{ subjectKey: string; units: RawSyllabusUnit[] }> = [];
  for (const [key, val] of Object.entries(rawSyllabus)) {
    if (key === 'meta') continue;
    if (isPlainObject(val) && Array.isArray(val.units)) {
      buckets.push({
        subjectKey: key,
        units: val.units as RawSyllabusUnit[],
      });
    }
  }
  return buckets;
}

function cleanPdfNoise(text: string): string {
  return String(text || '')
    .replace(/\uF0DA|\uF06D|\uF06F|\uF072|\uF0A0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\br\s+o\s+F\b/gi, '')
    .replace(/\bm\s+o\s+C\b/gi, '')
    .trim();
}

export const UNIT_EXAM_METADATA: Record<
  string,
  {
    paperWeightMarks: number;
    examRole: 'compulsory_core' | 'essay_choice' | 'mixed';
    isPractical?: boolean;
  }
> = {
  // Chemistry (NIE) — Organic ~23, Inorganic 22, Equilibrium 18, Industry 12.5, etc.
  ch01: { paperWeightMarks: 4, examRole: 'compulsory_core' },
  ch02: { paperWeightMarks: 5, examRole: 'compulsory_core' },
  ch03: { paperWeightMarks: 9, examRole: 'compulsory_core', isPractical: true },
  ch04: { paperWeightMarks: 3, examRole: 'mixed' },
  ch05: { paperWeightMarks: 8, examRole: 'mixed', isPractical: true },
  ch06: { paperWeightMarks: 22, examRole: 'compulsory_core', isPractical: true },
  ch07: { paperWeightMarks: 3.5, examRole: 'compulsory_core' },
  ch08: { paperWeightMarks: 6.5, examRole: 'compulsory_core' },
  ch09: { paperWeightMarks: 8, examRole: 'compulsory_core' },
  ch10: { paperWeightMarks: 5, examRole: 'compulsory_core' },
  ch11: { paperWeightMarks: 6, examRole: 'mixed', isPractical: true },
  ch12: { paperWeightMarks: 18, examRole: 'compulsory_core' },
  ch13: { paperWeightMarks: 6, examRole: 'essay_choice', isPractical: true },
  ch14: { paperWeightMarks: 12.5, examRole: 'essay_choice' },
  // Physics (NIE) — Mechanics 22, Waves 16, Current Electricity 14, Thermal 12, Measurement 10, etc.
  ph01: { paperWeightMarks: 10, examRole: 'compulsory_core', isPractical: true },
  ph02: { paperWeightMarks: 22, examRole: 'compulsory_core', isPractical: true },
  ph03: { paperWeightMarks: 16, examRole: 'mixed', isPractical: true },
  ph04: { paperWeightMarks: 12, examRole: 'essay_choice', isPractical: true },
  ph05: { paperWeightMarks: 4, examRole: 'essay_choice' },
  ph06: { paperWeightMarks: 8, examRole: 'essay_choice' },
  ph07: { paperWeightMarks: 7, examRole: 'essay_choice' },
  ph08: { paperWeightMarks: 14, examRole: 'compulsory_core', isPractical: true },
  ph09: { paperWeightMarks: 5, examRole: 'essay_choice' },
  ph10: { paperWeightMarks: 6, examRole: 'mixed', isPractical: true },
  ph11: { paperWeightMarks: 6, examRole: 'mixed' },
  // Combined Mathematics — Pure (cm01..cm29)
  cm01: { paperWeightMarks: 4, examRole: 'compulsory_core' },
  cm02: { paperWeightMarks: 4, examRole: 'compulsory_core' },
  cm03: { paperWeightMarks: 6, examRole: 'compulsory_core' },
  cm04: { paperWeightMarks: 4, examRole: 'compulsory_core' },
  cm05: { paperWeightMarks: 3, examRole: 'compulsory_core' },
  cm06: { paperWeightMarks: 3, examRole: 'compulsory_core' },
  cm07: { paperWeightMarks: 5, examRole: 'mixed' },
  cm08: { paperWeightMarks: 4, examRole: 'mixed' },
  cm09: { paperWeightMarks: 3.5, examRole: 'compulsory_core' },
  cm10: { paperWeightMarks: 10, examRole: 'essay_choice' },
  cm11: { paperWeightMarks: 8, examRole: 'essay_choice' },
  cm12: { paperWeightMarks: 10, examRole: 'essay_choice' },
  cm13: { paperWeightMarks: 4, examRole: 'compulsory_core' },
  cm14: { paperWeightMarks: 7, examRole: 'compulsory_core' },
  cm15: { paperWeightMarks: 4, examRole: 'mixed' },
  cm16: { paperWeightMarks: 3, examRole: 'compulsory_core' },
  cm17: { paperWeightMarks: 7, examRole: 'compulsory_core' },
  cm18: { paperWeightMarks: 5, examRole: 'mixed' },
  cm19: { paperWeightMarks: 10, examRole: 'essay_choice' },
  cm20: { paperWeightMarks: 4, examRole: 'compulsory_core' },
  cm21: { paperWeightMarks: 8, examRole: 'compulsory_core' },
  cm22: { paperWeightMarks: 4, examRole: 'compulsory_core' },
  cm23: { paperWeightMarks: 4, examRole: 'mixed' },
  cm24: { paperWeightMarks: 10, examRole: 'compulsory_core' },
  cm25: { paperWeightMarks: 9, examRole: 'compulsory_core' },
  cm26: { paperWeightMarks: 4, examRole: 'compulsory_core' },
  cm27: { paperWeightMarks: 4, examRole: 'compulsory_core' },
  cm28: { paperWeightMarks: 9, examRole: 'essay_choice' },
  cm29: { paperWeightMarks: 6, examRole: 'mixed' },
  // Combined Mathematics — Applied (cm30..cm44)
  cm30: { paperWeightMarks: 6, examRole: 'compulsory_core' },
  cm31: { paperWeightMarks: 6, examRole: 'compulsory_core' },
  cm32: { paperWeightMarks: 7, examRole: 'compulsory_core' },
  cm33: { paperWeightMarks: 6, examRole: 'mixed' },
  cm34: { paperWeightMarks: 8, examRole: 'essay_choice' },
  cm35: { paperWeightMarks: 8, examRole: 'essay_choice' },
  cm36: { paperWeightMarks: 7, examRole: 'essay_choice' },
  cm37: { paperWeightMarks: 6, examRole: 'compulsory_core' },
  cm38: { paperWeightMarks: 7, examRole: 'mixed' },
  cm39: { paperWeightMarks: 10, examRole: 'essay_choice' },
  cm40: { paperWeightMarks: 10, examRole: 'essay_choice' },
  cm41: { paperWeightMarks: 10, examRole: 'compulsory_core' },
  cm42: { paperWeightMarks: 10, examRole: 'essay_choice' },
  cm43: { paperWeightMarks: 10, examRole: 'essay_choice' },
  cm44: { paperWeightMarks: 12, examRole: 'essay_choice' },
};

export function enrichUnitExamMetadata(unit: UnifiedUnit): UnifiedUnit {
  const known = UNIT_EXAM_METADATA[unit.id];
  const levelsText = (unit.levels || [])
    .map((l) => `${l.lesson} ${(l.topics || []).join(' ')}`)
    .join(' ');
  const detectedPractical =
    (unit.subject === 'physics' || unit.subject === 'chemistry') &&
    /\b(practical|experiment|titration|calorimet|potentiometer|metre\s*bridge|spectrometer|vernier|micrometer|spherometer|laboratory)\b/i.test(
      `${unit.title} ${levelsText}`
    );
  const paperWeightMarks =
    typeof unit.paperWeightMarks === 'number' && Number.isFinite(unit.paperWeightMarks) && unit.paperWeightMarks > 0
      ? unit.paperWeightMarks
      : known?.paperWeightMarks ?? Math.max(2, Math.round((Number(unit.periods) || 15) * 0.18 * 2) / 2);
  const isPractical =
    typeof unit.isPractical === 'boolean'
      ? unit.isPractical
      : Boolean(known?.isPractical || detectedPractical);
  const examRole =
    unit.examRole || (isPractical ? 'compulsory_core' : known?.examRole || 'mixed');
  return {
    ...unit,
    paperWeightMarks,
    examRole,
    ...(isPractical ? { isPractical: true } : {}),
  };
}

export function unifySyllabusUnits(
  planUnits: Array<{
    id: string;
    code: string;
    subject: string;
    part?: 'pure' | 'applied';
    title: string;
    periods: number;
    allocMin: number;
    paperWeightMarks?: number;
    examRole?: 'compulsory_core' | 'essay_choice' | 'mixed';
    isPractical?: boolean;
  }>,
  rawSyllabus: RawSyllabus,
  options?: { includeExtraSubjects?: boolean }
): UnifiedUnit[] {
  const byId = new Map<string, RawSyllabusUnit>();
  const buckets = getRawSyllabusSubjectBuckets(rawSyllabus);
  for (const { units: list } of buckets) {
    for (const u of list) {
      const uid = typeof u?.id === 'string' && u.id.trim() ? u.id.trim() : typeof u?.unit_id === 'string' ? u.unit_id.trim() : '';
      if (u && uid) {
        byId.set(uid, u);
      }
    }
  }

  const unified = planUnits.map((pu) => {
    const nieIds = pu.subject === 'maths' ? CM_TO_NIE_MAP[pu.id] || [] : [pu.id];
    const levels: SyllabusLevel[] = [];
    const seenLevels = new Set<string>();

    for (const nid of nieIds) {
      const raw = byId.get(nid);
      if (!raw) continue;
      for (const lv of raw.levels || []) {
        const key = `${nid}:${lv.level}`;
        if (seenLevels.has(key)) continue;
        seenLevels.add(key);
        levels.push({
          level: lv.level,
          lesson: cleanPdfNoise(lv.lesson),
          periods: lv.periods ?? null,
          topics: (lv.topics || []).map(cleanPdfNoise).filter(Boolean),
        });
      }
    }

    return enrichUnitExamMetadata({
      ...pu,
      nieIds,
      levels,
    });
  });

  if (options?.includeExtraSubjects) {
    const coveredSubjects = new Set(unified.map((u) => normalizeSyllabusSubjectKey(u.subject)));
    const existingIds = new Set(unified.map((u) => u.id));
    for (const { subjectKey, units: list } of buckets) {
      const normSubj = normalizeSyllabusSubjectKey(subjectKey);
      if (coveredSubjects.has(normSubj)) continue;
      const synthesized = synthesizeUnitsFromRawSyllabus({ [subjectKey]: { units: list } });
      for (const u of synthesized) {
        if (!existingIds.has(u.id)) {
          existingIds.add(u.id);
          unified.push(u);
        }
      }
    }
  }

  return unified;
}

export function resolveUnitByText(
  units: UnifiedUnit[],
  ref: string | null | undefined,
  title?: string
): UnifiedUnit | null {
  const norm = (s: string) =>
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

  const refNorm = norm(ref || '');
  if (refNorm) {
    const exact = units.find((u) => norm(u.id) === refNorm || norm(u.code) === refNorm);
    if (exact) return exact;
    for (const [cmId, nieIds] of Object.entries(CM_TO_NIE_MAP)) {
      if (nieIds.some((n) => norm(n) === refNorm)) {
        const match = units.find((u) => u.id === cmId);
        if (match) return match;
      }
    }
  }

  const cleanTitle = String(title || '')
    .replace(/^rapid theory sweep:\s*/i, '')
    .replace(/\(.*?\)/g, ' ')
    .trim();
  const tNorm = norm(cleanTitle);
  if (tNorm.length >= 4) {
    const exactTitle = units.find((u) => norm(u.title.replace(/\(.*?\)/g, '')) === tNorm);
    if (exactTitle) return exactTitle;

    const tl = cleanTitle.toLowerCase();
    const aliasChecks: Array<[RegExp, string]> = [
      [/real numbers|inequalities/i, 'cm01'],
      [/single variable functions|functions & graphs/i, 'cm02'],
      [/quadratic/i, 'cm03'],
      [/polynomial/i, 'cm04'],
      [/partial fraction/i, 'cm05'],
      [/indices|logarithm/i, 'cm06'],
      [/permutation|combination/i, 'cm07'],
      [/binomial/i, 'cm08'],
      [/induction/i, 'cm09'],
      [/elementary series|infinite series|finite.*series/i, 'cm10'],
      [/matric/i, 'cm11'],
      [/complex number/i, 'cm12'],
      [/trigonometric identit|trigonometric function|angular measure/i, 'cm13'],
      [/trigonometric equation/i, 'cm14'],
      [/sine.*cosine/i, 'cm15'],
      [/inverse trig/i, 'cm16'],
      [/cartesian axes|straight line geometry/i, 'cm17'],
      [/pair of straight/i, 'cm18'],
      [/circle|tangent.*circle/i, 'cm19'],
      [/limit|continuity/i, 'cm20'],
      [/differentiation|standard derivative/i, 'cm21'],
      [/implicit.*parametric/i, 'cm22'],
      [/tangent.*normal/i, 'cm23'],
      [/function behaviour|maxima.*minima/i, 'cm24'],
      [/integration|indefinite integral/i, 'cm25'],
      [/by parts/i, 'cm26'],
      [/definite integral/i, 'cm27'],
      [/area.*volume/i, 'cm28'],
      [/differential equation/i, 'cm29'],
      [/vector algebra|manipulates vectors|\bvectors\b/i, 'cm30'],
      [/position vector/i, 'cm31'],
      [/coplanar force/i, 'cm32'],
      [/moment|couple/i, 'cm33'],
      [/friction|rigid body/i, 'cm34'],
      [/jointed rod|framework/i, 'cm35'],
      [/centre of mass/i, 'cm36'],
      [/rectilinear/i, 'cm37'],
      [/variable acceleration/i, 'cm38'],
      [/relative velocity/i, 'cm39'],
      [/projectile/i, 'cm40'],
      [/newton.*law|pulley/i, 'cm41'],
      [/work.*power|impulse/i, 'cm42'],
      [/circular motion|\bshm\b/i, 'cm43'],
      [/probability|statistics/i, 'cm44'],
      [/measurement/i, 'ph01'],
      [/mechanics/i, 'ph02'],
      [/oscillation|wave/i, 'ph03'],
      [/thermal/i, 'ph04'],
      [/gravitational/i, 'ph05'],
      [/electrostatic/i, 'ph06'],
      [/magnetic/i, 'ph07'],
      [/current electricity/i, 'ph08'],
      [/electronics/i, 'ph09'],
      [/mechanical properties/i, 'ph10'],
      [/matter.*radiation/i, 'ph11'],
      [/atomic structure/i, 'ch01'],
      [/structure.*bonding/i, 'ch02'],
      [/chemical calc/i, 'ch03'],
      [/gaseous state/i, 'ch04'],
      [/energetics/i, 'ch05'],
      [/s,\s*p.*d\s*block|s block|p block|d block|inorganic/i, 'ch06'],
      [/basic concepts.*organic/i, 'ch07'],
      [/hydrocarbon/i, 'ch08'],
      [/oxygen.*organic/i, 'ch09'],
      [/nitrogen.*organic/i, 'ch10'],
      [/kinetics/i, 'ch11'],
      [/equilibrium/i, 'ch12'],
      [/electrochemistry/i, 'ch13'],
      [/industrial.*environmental/i, 'ch14'],
    ];

    for (const [re, uid] of aliasChecks) {
      if (re.test(tl)) {
        return units.find((u) => u.id === uid) || null;
      }
    }
  }

  return null;
}

export const DEFAULT_PLAN_CATEGORIES: PlanConfig['categories'] = {
  maths_theory: { label: 'Maths Theory (Rapid)', subj: 'maths' },
  maths_practice: { label: 'Maths Past Paper', subj: 'maths', isPaper: true },
  physics_theory: { label: 'Physics Theory (Rapid)', subj: 'physics' },
  physics_practice: { label: 'Physics Past Paper', subj: 'physics', isPaper: true },
  chem_theory: { label: 'Chem Theory (Rapid)', subj: 'chemistry' },
  chem_practice: { label: 'Chem Past Paper', subj: 'chemistry', isPaper: true },
  special_study: { label: 'Special Study', subj: 'recall' },
  vtaper: { label: 'Calisthenics & Strength', subj: 'vtaper' },
  english: { label: 'English Book', subj: 'english' },
  recall: { label: 'Spaced Recall', subj: 'recall' },
  class_session: { label: 'School / Fixed Class', subj: 'class' },
  adaptive_buffer: { label: 'Adaptive Break', subj: 'buffer' },
  walk: { label: 'Morning Exercise / Cardio Walk', subj: 'vtaper' },
  hobby: { label: 'Hobby', subj: 'hobby' },
  free_time: { label: 'Free Time', subj: 'free_time' },
};

export const DEFAULT_SCHEDULER_CONFIG: PlanConfig['scheduler'] = {
  cutoff: 1560,
  buffer: 5,
  modeBreaks: {
    hard: 5,
    normal: 15,
    light: 25,
  },
  presence: 60,
  cats: {
    walk: {
      rigid: true,
      window: [300, 540],
      softWindow: true,
      latePenalty: 0.4,
    },
    vtaper: {
      rigid: true,
    },
    maths_theory: { minFrac: 0.6 },
    physics_theory: { minFrac: 0.6 },
    chem_theory: { minFrac: 0.6 },
    maths_practice: { minFrac: 0.85 },
    physics_practice: { minFrac: 0.85 },
    chem_practice: { minFrac: 0.85 },
    special_study: { minFrac: 0.5 },
    english: { minFrac: 0.5 },
    recall: { minFrac: 0.5 },
    adaptive_buffer: { minFrac: 0.5 },
  },
  tradeCost: 1500,
};

export function createBlankPlanConfig(): PlanConfig {
  const today = getTodayKey();
  return {
    meta: {
      title: 'Tantra Nous',
      start: today,
      theoryDeadline: '',
      termTest: '',
      examDate: '',
      paperGoal: 0,
      base: {
        term: 0,
        vtaper: 0,
        al: 0,
      },
      focus: 'deep_focus',
    },
    categories: { ...DEFAULT_PLAN_CATEGORIES },
    units: [],
    vtaper: [],
    week: {
      class: {},
      home: [],
      homeDays: {},
    },
    special: {},
    scheduler: {
      ...DEFAULT_SCHEDULER_CONFIG,
      modeBreaks: { ...DEFAULT_SCHEDULER_CONFIG.modeBreaks },
      cats: { ...DEFAULT_SCHEDULER_CONFIG.cats },
    },
  };
}

export function createEmptyWorklogDb(): WorklogDB {
  return {
    schemaVersion: 3,
    days: {},
    theoryUnits: {},
    lessonChecks: {},
    unitMarks: {},
    units: {},
    intensity: 'normal',
    focus: 'deep_focus',
    sleepCutoffMin: 1380,
    rev: 1,
    updated: 0,
    xpSpent: 0,
    xpPenalty: 0,
    antiCheatLog: [],
    paperLog: {},
    pastPapers: {},
    paperClasses: [],
    termTests: [],
    sprint: { tags: {} },
    examCampaigns: [],
    leaderboardTrustedOnly: true,
  };
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

const SUBJECT_CODE_PREFIX: Record<string, string> = {
  physics: 'Physics',
  chemistry: 'Chem',
  biology: 'Biology',
  agriculture: 'Agri',
  accounting: 'Acc',
  business_studies: 'BS',
  economics: 'Econ',
  engineering_tech: 'ET',
  biosystems_tech: 'BST',
  science_for_tech: 'SFT',
  ict: 'ICT',
  political_science: 'PolSci',
  logic: 'Logic',
  geography: 'Geog',
  english_lit: 'EngLit',
};

function formatUnitCodeFromId(id: string, subject: string, index: number): string {
  const digits = id.match(/\d+/)?.[0];
  const num = digits ? String(Number(digits)).padStart(2, '0') : String(index + 1).padStart(2, '0');
  const norm = normalizeSyllabusSubjectKey(subject);
  if (norm === 'maths') return id.startsWith('ma') ? `Applied ${num}` : `Pure ${num}`;
  if (SUBJECT_CODE_PREFIX[norm]) return `${SUBJECT_CODE_PREFIX[norm]} ${num}`;
  const cleanLabel = norm
    .replace(/[_-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1, 5))
    .join('');
  return `${cleanLabel || 'Unit'} ${num}`;
}

export function synthesizeUnitsFromRawSyllabus(rawSyllabus: RawSyllabus): UnifiedUnit[] {
  const units: UnifiedUnit[] = [];
  const buckets = getRawSyllabusSubjectBuckets(rawSyllabus);

  for (const { subjectKey, units: rawList } of buckets) {
    const subj = normalizeSyllabusSubjectKey(subjectKey);
    if (!subj || !Array.isArray(rawList)) continue;
    rawList.forEach((raw, idx) => {
      const rawId =
        typeof raw?.id === 'string' && raw.id.trim()
          ? raw.id.trim()
          : typeof raw?.unit_id === 'string' && raw.unit_id.trim()
            ? raw.unit_id.trim()
            : '';
      if (!raw || !rawId) return;
      const rawTitle = String(raw.title || raw.unit_title || rawId).trim();
      const periods = Math.max(1, Number(raw.periods ?? raw.total_periods) || 10);
      const levels: SyllabusLevel[] = Array.isArray(raw.levels)
        ? raw.levels.map((lv) => ({
            level: String(lv.level || `${idx + 1}.1`),
            lesson: String(lv.lesson || rawTitle || rawId),
            periods: lv.periods ?? null,
            topics: Array.isArray(lv.topics) ? lv.topics.map(String).filter(Boolean) : [],
          }))
        : [];
      const part: 'pure' | 'applied' | undefined =
        subj === 'maths' ? (rawId.startsWith('ma') ? 'applied' : 'pure') : undefined;
      units.push(
        enrichUnitExamMetadata({
          id: rawId,
          code: formatUnitCodeFromId(rawId, subj, idx),
          subject: subj,
          part,
          title: rawTitle,
          periods,
          allocMin: Math.max(20, Math.round(periods * 2.5)),
          nieIds: [rawId],
          levels,
        })
      );
    });
  }
  return units;
}

export function buildEffectivePlan(
  planRaw?: Partial<PlanConfig> | null,
  syllabusRaw?: RawSyllabus | null,
  directSyllabusUnits?: UnifiedUnit[] | null,
  options?: { includeExtraSyllabusSubjects?: boolean }
): PlanConfig {
  const blank = createBlankPlanConfig();
  const mergedCategories: PlanConfig['categories'] = { ...blank.categories };
  if (isPlainObject(planRaw?.categories)) {
    for (const [k, v] of Object.entries(planRaw.categories)) {
      if (isPlainObject(v)) {
        mergedCategories[k as CategoryId] = {
          label: String(v.label || k),
          subj: (v.subj as PlanConfig['categories'][CategoryId]['subj']) || 'recall',
          ...(v.isPaper ? { isPaper: true } : {}),
        };
      }
    }
  }

  const baseUnits = Array.isArray(planRaw?.units) ? (planRaw.units as UnifiedUnit[]) : [];
  let effectiveUnits: UnifiedUnit[] = [];
  if (baseUnits.length > 0 && syllabusRaw) {
    effectiveUnits = unifySyllabusUnits(baseUnits, syllabusRaw, {
      includeExtraSubjects: options?.includeExtraSyllabusSubjects,
    });
  } else if (baseUnits.length > 0) {
    effectiveUnits = baseUnits.map((u) =>
      enrichUnitExamMetadata({
        ...u,
        nieIds: Array.isArray(u.nieIds) ? u.nieIds : [u.id],
        levels: Array.isArray(u.levels) ? u.levels : [],
      })
    );
  } else if (syllabusRaw) {
    effectiveUnits = synthesizeUnitsFromRawSyllabus(syllabusRaw);
  } else if (Array.isArray(directSyllabusUnits) && directSyllabusUnits.length > 0) {
    effectiveUnits = directSyllabusUnits.map((u) => enrichUnitExamMetadata(u));
  }

  const mergedScheduler: PlanConfig['scheduler'] = {
    ...blank.scheduler,
    ...(isPlainObject(planRaw?.scheduler) ? planRaw.scheduler : {}),
    modeBreaks: {
      ...blank.scheduler.modeBreaks,
      ...(isPlainObject(planRaw?.scheduler?.modeBreaks) ? planRaw.scheduler.modeBreaks : {}),
    },
    cats: {
      ...blank.scheduler.cats,
      ...(isPlainObject(planRaw?.scheduler?.cats) ? planRaw.scheduler.cats : {}),
    },
  };

  return {
    meta: {
      ...blank.meta,
      ...(isPlainObject(planRaw?.meta) ? planRaw.meta : {}),
      base: {
        ...blank.meta.base,
        ...(isPlainObject(planRaw?.meta?.base) ? planRaw.meta.base : {}),
      },
    },
    categories: mergedCategories,
    units: effectiveUnits,
    vtaper: Array.isArray(planRaw?.vtaper) ? (planRaw.vtaper as VTaperStage[]) : [],
    week: {
      class: isPlainObject(planRaw?.week?.class) ? planRaw.week.class : {},
      home: Array.isArray(planRaw?.week?.home) ? planRaw.week.home : [],
      homeDays: isPlainObject(planRaw?.week?.homeDays) ? planRaw.week.homeDays : {},
    },
    special: isPlainObject(planRaw?.special) ? planRaw.special : {},
    scheduler: mergedScheduler,
  };
}

export interface DataImportSummary {
  daysCount: number;
  marksCount: number;
  paperClassesCount: number;
  omrCount: number;
  hasProfile: boolean;
  hasBlueprint: boolean;
}

export function parseDataImportJson(
  raw: unknown
):
  | { ok: true; dbRaw: Partial<WorklogDB>; summary: DataImportSummary }
  | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Invalid JSON: expected an object for Workspace Data.' };
  }
  const candidate = isPlainObject(raw.db) ? raw.db : raw;

  // Reject clear Syllabus or Plan files mistakenly uploaded into the Data slot
  const looksLikeSyllabus = getRawSyllabusSubjectBuckets(candidate).length > 0;
  if (looksLikeSyllabus && !isPlainObject(candidate.days)) {
    return {
      ok: false,
      error: 'This looks like a Syllabus file. Please import it under Syllabus JSON.',
    };
  }
  const looksLikePlan =
    isPlainObject(candidate.week) && isPlainObject(candidate.scheduler) && !isPlainObject(candidate.days);
  if (looksLikePlan) {
    return {
      ok: false,
      error: 'This looks like a Plan/Schedule file. Please import it under Plan JSON.',
    };
  }

  const recognizedKeys = [
    'days',
    'unitMarks',
    'theoryUnits',
    'lessonChecks',
    'paperClasses',
    'termTests',
    'academicProfile',
    'routineBlueprint',
    'examCampaigns',
    'fsrsCards',
    'omrAttempts',
    'paperAttempts',
    'mockExamSets',
    'mockExamResults',
    'formulaCards',
    'units',
  ];
  const hasAny = recognizedKeys.some((k) => k in candidate);
  if (!hasAny) {
    return {
      ok: false,
      error: 'Unrecognized Data file format. Expected db.json or a Tantra Nous backup export.',
    };
  }

  const dbRaw = candidate as Partial<WorklogDB>;
  return {
    ok: true,
    dbRaw,
    summary: {
      daysCount: isPlainObject(dbRaw.days) ? Object.keys(dbRaw.days).length : 0,
      marksCount: isPlainObject(dbRaw.unitMarks) ? Object.keys(dbRaw.unitMarks).length : 0,
      paperClassesCount: Array.isArray(dbRaw.paperClasses) ? dbRaw.paperClasses.length : 0,
      omrCount: Array.isArray(dbRaw.omrAttempts) ? dbRaw.omrAttempts.length : 0,
      hasProfile: Boolean(dbRaw.academicProfile),
      hasBlueprint: Boolean(dbRaw.routineBlueprint),
    },
  };
}

export interface PlanImportSummary {
  unitsCount: number;
  homeSlots: number;
  classDays: number;
  vtaperStages: number;
}

export interface PlanPortableData {
  userProfile?: UserProfile;
  academicProfile?: AcademicProfile;
  routineBlueprint?: RoutineBlueprint;
  examCampaigns?: ExamCampaign[];
  appearance?: UiAppearanceSettings;
  language?: 'en' | 'si';
  enabledTools?: string[];
  intensity?: IntensityMode;
  focus?: FocusMode;
  track?: TrackType;
  breakMin?: number;
  sleepCutoffMin?: number;
  soundMuted?: boolean;
  autosaveEnabled?: boolean;
  experimentalFeaturesEnabled?: boolean;
}

function sanitizePortableUserProfile(raw: unknown): UserProfile | undefined {
  if (!isPlainObject(raw)) return undefined;
  const displayName =
    typeof raw.displayName === 'string' ? raw.displayName.trim().slice(0, 40) || undefined : undefined;
  const targetTrackNote =
    typeof raw.targetTrackNote === 'string'
      ? raw.targetTrackNote.trim().slice(0, 80) || undefined
      : undefined;
  const bio = typeof raw.bio === 'string' ? raw.bio.trim().slice(0, 200) || undefined : undefined;
  const avatarDataUrl = isSafeAvatarDataUrl(raw.avatarDataUrl) ? raw.avatarDataUrl.trim() : undefined;
  if (!displayName && !targetTrackNote && !bio && !avatarDataUrl) return undefined;
  return {
    ...(displayName ? { displayName } : {}),
    ...(targetTrackNote ? { targetTrackNote } : {}),
    ...(bio ? { bio } : {}),
    ...(avatarDataUrl ? { avatarDataUrl } : {}),
  };
}

export function extractPortablePlanData(raw: Record<string, unknown>): PlanPortableData {
  const intensity: IntensityMode | undefined =
    raw.intensity === 'light' || raw.intensity === 'normal' || raw.intensity === 'hard'
      ? raw.intensity
      : undefined;
  const focus: FocusMode | undefined =
    raw.focus === 'deep_focus' ||
    raw.focus === 'balanced' ||
    raw.focus === 'theory' ||
    raw.focus === 'paper' ||
    raw.focus === 'workout'
      ? raw.focus
      : undefined;
  const track: TrackType | undefined =
    raw.track === 'class' || raw.track === 'home' ? raw.track : undefined;
  const language: 'en' | 'si' | undefined =
    raw.language === 'en' || raw.language === 'si' ? raw.language : undefined;
  const breakMin =
    typeof raw.breakMin === 'number' && Number.isFinite(raw.breakMin)
      ? clamp(Math.round(raw.breakMin), 5, 60)
      : undefined;
  const sleepCutoffMin =
    typeof raw.sleepCutoffMin === 'number' && Number.isFinite(raw.sleepCutoffMin)
      ? clamp(Math.round(raw.sleepCutoffMin), 1260, 1680)
      : undefined;
  const soundMuted = typeof raw.soundMuted === 'boolean' ? raw.soundMuted : undefined;
  const autosaveEnabled =
    typeof raw.autosaveEnabled === 'boolean' ? raw.autosaveEnabled : undefined;
  const experimentalFeaturesEnabled =
    typeof raw.experimentalFeaturesEnabled === 'boolean'
      ? raw.experimentalFeaturesEnabled
      : undefined;
  const enabledTools = Array.isArray(raw.enabledTools)
    ? Array.from(new Set(raw.enabledTools.map((s) => String(s).trim()).filter(Boolean)))
    : undefined;

  return {
    ...(sanitizePortableUserProfile(raw.userProfile)
      ? { userProfile: sanitizePortableUserProfile(raw.userProfile) }
      : {}),
    ...(isPlainObject(raw.academicProfile)
      ? { academicProfile: raw.academicProfile as unknown as AcademicProfile }
      : {}),
    ...(isPlainObject(raw.routineBlueprint)
      ? { routineBlueprint: raw.routineBlueprint as unknown as RoutineBlueprint }
      : {}),
    ...(Array.isArray(raw.examCampaigns)
      ? { examCampaigns: raw.examCampaigns as ExamCampaign[] }
      : {}),
    ...(isPlainObject(raw.appearance)
      ? { appearance: raw.appearance as unknown as UiAppearanceSettings }
      : {}),
    ...(language !== undefined ? { language } : {}),
    ...(enabledTools !== undefined ? { enabledTools } : {}),
    ...(intensity !== undefined ? { intensity } : {}),
    ...(focus !== undefined ? { focus } : {}),
    ...(track !== undefined ? { track } : {}),
    ...(breakMin !== undefined ? { breakMin } : {}),
    ...(sleepCutoffMin !== undefined ? { sleepCutoffMin } : {}),
    ...(soundMuted !== undefined ? { soundMuted } : {}),
    ...(autosaveEnabled !== undefined ? { autosaveEnabled } : {}),
    ...(experimentalFeaturesEnabled !== undefined ? { experimentalFeaturesEnabled } : {}),
  };
}

export function applyPortablePlanDataToDb(
  curDb: Partial<WorklogDB>,
  portable: PlanPortableData
): Partial<WorklogDB> {
  return {
    ...curDb,
    ...(portable.userProfile ? { userProfile: portable.userProfile } : {}),
    ...(portable.academicProfile ? { academicProfile: portable.academicProfile } : {}),
    ...(portable.routineBlueprint ? { routineBlueprint: portable.routineBlueprint } : {}),
    ...(portable.examCampaigns ? { examCampaigns: portable.examCampaigns } : {}),
    ...(portable.appearance ? { appearance: portable.appearance } : {}),
    ...(portable.language !== undefined ? { language: portable.language } : {}),
    ...(portable.enabledTools !== undefined ? { enabledTools: portable.enabledTools } : {}),
    ...(portable.intensity !== undefined ? { intensity: portable.intensity } : {}),
    ...(portable.focus !== undefined ? { focus: portable.focus } : {}),
    ...(portable.track !== undefined ? { track: portable.track } : {}),
    ...(portable.breakMin !== undefined ? { breakMin: portable.breakMin } : {}),
    ...(portable.sleepCutoffMin !== undefined ? { sleepCutoffMin: portable.sleepCutoffMin } : {}),
    ...(portable.soundMuted !== undefined ? { soundMuted: portable.soundMuted } : {}),
    ...(portable.autosaveEnabled !== undefined
      ? { autosaveEnabled: portable.autosaveEnabled }
      : {}),
    ...(portable.experimentalFeaturesEnabled !== undefined
      ? { experimentalFeaturesEnabled: portable.experimentalFeaturesEnabled }
      : {}),
  };
}

export function parsePlanImportJson(
  raw: unknown
):
  | ({
      ok: true;
      planRaw: PlanConfig;
      summary: PlanImportSummary;
    } & PlanPortableData)
  | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Invalid JSON: expected an object for Plan / Schedule.' };
  }
  const candidate = isPlainObject(raw.plan) ? raw.plan : raw;

  const looksLikeSyllabus = getRawSyllabusSubjectBuckets(candidate).length > 0;
  if (looksLikeSyllabus && !isPlainObject(candidate.week) && !isPlainObject(candidate.scheduler)) {
    return {
      ok: false,
      error: 'This looks like a Syllabus file. Please import it under Syllabus JSON.',
    };
  }
  if (isPlainObject(candidate.days) && !isPlainObject(candidate.week) && !isPlainObject(candidate.scheduler)) {
    return {
      ok: false,
      error: 'This looks like a Workspace Data file. Please import it under Data JSON.',
    };
  }

  const hasPlanShape =
    isPlainObject(candidate.week) ||
    isPlainObject(candidate.scheduler) ||
    isPlainObject(candidate.meta) ||
    isPlainObject(candidate.categories) ||
    Array.isArray(candidate.vtaper) ||
    isPlainObject(candidate.special) ||
    (Array.isArray(candidate.units) &&
      candidate.units.some((u) => isPlainObject(u) && 'subject' in u && 'code' in u));

  if (!hasPlanShape) {
    return {
      ok: false,
      error: 'Unrecognized Plan format. Expected plan.json with week/meta/scheduler/units.',
    };
  }

  const normalized = buildEffectivePlan(candidate as Partial<PlanConfig>, null);
  const classDays = Object.values(normalized.week.class || {}).filter(
    (list) => Array.isArray(list) && list.length > 0
  ).length;
  const homeDaySlots = Object.values(normalized.week.homeDays || {}).reduce(
    (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
    0
  );
  const homeSlots = (normalized.week.home?.length || 0) + homeDaySlots;
  const portable = extractPortablePlanData(raw);

  return {
    ok: true,
    planRaw: normalized,
    ...portable,
    summary: {
      unitsCount: normalized.units.length,
      homeSlots,
      classDays,
      vtaperStages: normalized.vtaper.length,
    },
  };
}

export interface SyllabusImportSummary {
  unitCount: number;
  lessonCount: number;
  subjects: string[];
}

export function parseSyllabusImportJson(
  raw: unknown
):
  | {
      ok: true;
      syllabusRaw?: RawSyllabus;
      directUnits?: UnifiedUnit[];
      summary: SyllabusImportSummary;
    }
  | { ok: false; error: string } {
  const looksLikeUnifiedArray = (arr: unknown[]): arr is UnifiedUnit[] =>
    arr.length > 0 &&
    arr.every(
      (u) =>
        isPlainObject(u) &&
        typeof u.id === 'string' &&
        typeof u.title === 'string' &&
        typeof u.subject === 'string' &&
        u.subject.trim().length > 0
    );

  if (Array.isArray(raw)) {
    if (!looksLikeUnifiedArray(raw)) {
      return { ok: false, error: 'Syllabus array has no valid syllabus units.' };
    }
    const subjects = Array.from(new Set(raw.map((u) => u.subject)));
    const lessonCount = raw.reduce((s, u) => s + (Array.isArray(u.levels) ? u.levels.length : 0), 0);
    return {
      ok: true,
      directUnits: raw,
      summary: { unitCount: raw.length, lessonCount, subjects },
    };
  }

  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Invalid JSON: expected an object or array for Syllabus.' };
  }

  // Case 1: Multi-subject NIE RawSyllabus ({ <subjectKey>: { units: [...] } })
  const buckets = getRawSyllabusSubjectBuckets(raw);
  if (buckets.length > 0) {
    const unitCount = buckets.reduce((s, b) => s + b.units.length, 0);
    const lessonCount = buckets.reduce(
      (s, b) =>
        s + b.units.reduce((ls, u) => ls + (Array.isArray(u?.levels) ? u.levels.length : 0), 0),
      0
    );
    const preservedSyllabus: RawSyllabus = {
      ...(isPlainObject(raw.meta) ? { meta: raw.meta } : {}),
    };
    for (const { subjectKey, units: bucketUnits } of buckets) {
      preservedSyllabus[subjectKey] = { units: bucketUnits };
    }
    return {
      ok: true,
      syllabusRaw: preservedSyllabus,
      summary: {
        unitCount,
        lessonCount,
        subjects: buckets.map((b) => normalizeSyllabusSubjectKey(b.subjectKey)),
      },
    };
  }

  // Case 2: Unified units export ({ units: UnifiedUnit[] }) — reject full PlanConfig without explicit syllabus intention only if days exist
  if (isPlainObject(raw.days) && !Array.isArray(raw.units)) {
    return {
      ok: false,
      error: 'This looks like a Workspace Data file. Please import it under Data JSON.',
    };
  }
  if (Array.isArray(raw.units) && looksLikeUnifiedArray(raw.units)) {
    const subjects = Array.from(new Set(raw.units.map((u) => u.subject)));
    const lessonCount = raw.units.reduce(
      (s, u) => s + (Array.isArray(u.levels) ? u.levels.length : 0),
      0
    );
    return {
      ok: true,
      directUnits: raw.units,
      summary: { unitCount: raw.units.length, lessonCount, subjects },
    };
  }

  return {
    ok: false,
    error: 'Unrecognized Syllabus JSON. Expected { <subject>: { units: [...] } } or { units: [...] }.',
  };
}

export interface BundleMergeInput extends PlanPortableData {
  dataRaw?: Partial<WorklogDB>;
  markSetupCompleted?: boolean;
}

export function mergeBundleIntoDb(
  existingDb: Partial<WorklogDB>,
  bundle: BundleMergeInput,
  nextPlan: PlanConfig
): Partial<WorklogDB> {
  const baseSource: Partial<WorklogDB> = bundle.dataRaw
    ? {
        language: existingDb.language,
        appearance: existingDb.appearance,
        ...bundle.dataRaw,
      }
    : { ...existingDb };

  if (bundle.userProfile && !bundle.dataRaw?.userProfile) {
    baseSource.userProfile = bundle.userProfile;
  }
  if (bundle.academicProfile && !bundle.dataRaw?.academicProfile) {
    baseSource.academicProfile = bundle.academicProfile;
  }
  if (bundle.routineBlueprint && !baseSource.routineBlueprint) {
    baseSource.routineBlueprint = bundle.routineBlueprint;
  }
  if (
    bundle.examCampaigns &&
    (!baseSource.examCampaigns || baseSource.examCampaigns.length === 0)
  ) {
    baseSource.examCampaigns = bundle.examCampaigns;
  }
  if (bundle.appearance && !bundle.dataRaw?.appearance) {
    baseSource.appearance = bundle.appearance;
  }
  if (bundle.language !== undefined && bundle.dataRaw?.language === undefined) {
    baseSource.language = bundle.language;
  }
  if (bundle.enabledTools !== undefined && bundle.dataRaw?.enabledTools === undefined) {
    baseSource.enabledTools = bundle.enabledTools;
  }
  if (bundle.intensity !== undefined && bundle.dataRaw?.intensity === undefined) {
    baseSource.intensity = bundle.intensity;
  }
  if (bundle.focus !== undefined && bundle.dataRaw?.focus === undefined) {
    baseSource.focus = bundle.focus;
  }
  if (bundle.track !== undefined && bundle.dataRaw?.track === undefined) {
    baseSource.track = bundle.track;
  }
  if (bundle.breakMin !== undefined && bundle.dataRaw?.breakMin === undefined) {
    baseSource.breakMin = bundle.breakMin;
  }
  if (bundle.sleepCutoffMin !== undefined && bundle.dataRaw?.sleepCutoffMin === undefined) {
    baseSource.sleepCutoffMin = bundle.sleepCutoffMin;
  }
  if (bundle.soundMuted !== undefined && bundle.dataRaw?.soundMuted === undefined) {
    baseSource.soundMuted = bundle.soundMuted;
  }
  if (bundle.autosaveEnabled !== undefined && bundle.dataRaw?.autosaveEnabled === undefined) {
    baseSource.autosaveEnabled = bundle.autosaveEnabled;
  }
  if (
    bundle.experimentalFeaturesEnabled !== undefined &&
    bundle.dataRaw?.experimentalFeaturesEnabled === undefined
  ) {
    baseSource.experimentalFeaturesEnabled = bundle.experimentalFeaturesEnabled;
  }
  if (bundle.markSetupCompleted && !baseSource.academicProfile?.setupCompleted) {
    const inferredSubjects = Array.from(
      new Set(nextPlan.units.map((u) => u.subject).filter(Boolean))
    );
    const prevProf = baseSource.academicProfile;
    baseSource.academicProfile = {
      ...(prevProf || {}),
      setupCompleted: true,
      educationLevel: prevProf?.educationLevel || 'al',
      streamId: prevProf?.streamId || 'physical_science',
      streamOrProgram: prevProf?.streamOrProgram || 'Physical Science · G.C.E. A/L',
      mathsPart: prevProf?.mathsPart || 'all',
      subjects:
        prevProf?.subjects?.length
          ? prevProf.subjects
          : inferredSubjects.length > 0
            ? inferredSubjects
            : ['Deep Work'],
      updatedAt: nowMs(),
    };
  }

  return baseSource;
}
