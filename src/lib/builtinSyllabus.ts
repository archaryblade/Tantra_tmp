import type {
  AcademicProfile,
  PlanConfig,
  SyllabusEditionChoice,
  WorklogDB,
} from '../types.ts';
import { BUILTIN_PLAN_TEMPLATE, BUILTIN_SYLLABUS_LATEST_RAW } from './builtinSyllabusData.ts';
import { buildEffectivePlan } from './planImport.ts';
import { nowMs } from './time.ts';

export const LATEST_SYLLABUS_VERSION = '2026.2';
export const NIE_2017_SYLLABUS_VERSION = '2017.0';

export interface SyllabusEditionInfo {
  id: SyllabusEditionChoice;
  version: string;
  label: string;
  labelSi: string;
  badge: string;
  badgeSi: string;
  subtitle: string;
  subtitleSi: string;
  recommended: boolean;
  autoUpdates: boolean;
}

export const SYLLABUS_CATALOG: readonly SyllabusEditionInfo[] = [
  {
    id: 'latest',
    version: LATEST_SYLLABUS_VERSION,
    label: 'Latest G.C.E. A/L Syllabus',
    labelSi: 'නවතම අ.පො.ස. උසස් පෙළ විෂය නිර්දේශය',
    badge: 'Recommended · Auto-Updates',
    badgeSi: 'නිර්දේශිතයි · ස්වයං-යාවත්කාලීන',
    subtitle:
      'Built-in current NIE A/L syllabi across Physical Science, Bio Science, Commerce, Technology, Arts & ICT. Automatically migrates while preserving your marks & progress.',
    subtitleSi:
      'භෞතික, ජීව, වාණිජ, තාක්ෂණ, කලා හා තොරතුරු තාක්ෂණ ධාරා සඳහා නවතම NIE විෂය නිර්දේශය. ඔබේ ලකුණු හා ප්‍රගතිය සුරැකිව ස්වයංක්‍රීයව යාවත්කාලීන වේ.',
    recommended: true,
    autoUpdates: true,
  },
  {
    id: 'nie-2017',
    version: NIE_2017_SYLLABUS_VERSION,
    label: 'NIE 2017 Official Archive',
    labelSi: 'NIE 2017 නිල සංරක්ෂණ සංස්කරණය',
    badge: 'Locked · Archive',
    badgeSi: 'ස්ථාවර · සංරක්ෂණ',
    subtitle:
      'Fixed 2017 NIE syllabus structure for students following the archival unit edition without automatic syllabus updates.',
    subtitleSi:
      'ස්වයංක්‍රීය යාවත්කාලීන නොවන පැරණි 2017 NIE නිල විෂය නිර්දේශ ව්‍යුහය භාවිතා කරන සිසුන් සඳහා.',
    recommended: false,
    autoUpdates: false,
  },
];

export function getSyllabusEditionInfo(choice: SyllabusEditionChoice = 'latest'): SyllabusEditionInfo {
  return SYLLABUS_CATALOG.find((item) => item.id === choice) || SYLLABUS_CATALOG[0];
}

export function buildBuiltinPlan(choice: SyllabusEditionChoice = 'latest'): PlanConfig {
  const effective = buildEffectivePlan(BUILTIN_PLAN_TEMPLATE, BUILTIN_SYLLABUS_LATEST_RAW, null, {
    includeExtraSyllabusSubjects: true,
  });
  if (choice === 'nie-2017') {
    return {
      ...effective,
      meta: {
        ...effective.meta,
        title: 'Study Worklog — Tantra Nous (NIE 2017)',
      },
    };
  }
  return effective;
}

export function resolveBuiltinPlanForProfile(opts: {
  academicProfile?: AcademicProfile;
  currentPlan: PlanConfig;
  hasCustomPlan: boolean;
  hasCustomSyllabus: boolean;
}): PlanConfig {
  const { academicProfile, currentPlan, hasCustomPlan, hasCustomSyllabus } = opts;
  if (hasCustomSyllabus) return currentPlan;
  if (!academicProfile?.setupCompleted) return currentPlan;

  const explicitChoice = academicProfile.syllabusChoice;
  const usesAlBuiltin =
    explicitChoice !== undefined ||
    (academicProfile.educationLevel === 'al' && currentPlan.units.length === 0);
  if (!usesAlBuiltin && hasCustomPlan) return currentPlan;

  const choice: SyllabusEditionChoice = explicitChoice === 'nie-2017' ? 'nie-2017' : 'latest';
  const builtin = buildBuiltinPlan(choice);

  if (hasCustomPlan) {
    if (currentPlan.units.length === 0) {
      return {
        ...currentPlan,
        units: builtin.units,
      };
    }
    const existingIds = new Set(currentPlan.units.map((u) => u.id));
    const missingUnits = builtin.units.filter((u) => !existingIds.has(u.id));
    return {
      ...currentPlan,
      units: missingUnits.length > 0 ? [...currentPlan.units, ...missingUnits] : currentPlan.units,
    };
  }
  return builtin;
}

export function shouldAutoUpdateBuiltinSyllabus(
  profile: AcademicProfile | null | undefined,
  hasCustomSyllabus: boolean
): boolean {
  if (hasCustomSyllabus || !profile?.setupCompleted) return false;
  const choice = profile.syllabusChoice;
  if (choice === 'nie-2017') return false;
  const isBuiltinAl = choice === 'latest' || profile.educationLevel === 'al';
  if (!isBuiltinAl) return false;
  return profile.syllabusAppliedVersion !== LATEST_SYLLABUS_VERSION;
}

export function reconcileWorkspaceForSyllabusUpdate(
  db: WorklogDB,
  nextPlan: PlanConfig,
  choice: SyllabusEditionChoice = 'latest',
  version = getSyllabusEditionInfo(choice).version
): WorklogDB {
  const validUnitIds = new Set(nextPlan.units.map((u) => u.id));
  const validLevelKeys = new Set<string>();
  for (const u of nextPlan.units) {
    for (const lv of u.levels || []) {
      validLevelKeys.add(`${u.id}:${lv.level}`);
    }
  }

  const nextTheoryUnits: Record<string, boolean> = { ...(db.theoryUnits || {}) };
  for (const id of Object.keys(nextTheoryUnits)) {
    if (!nextTheoryUnits[id] && !validUnitIds.has(id)) {
      delete nextTheoryUnits[id];
    }
  }

  const nextLessonChecks: Record<string, boolean> = { ...(db.lessonChecks || {}) };
  for (const key of Object.keys(nextLessonChecks)) {
    if (!nextLessonChecks[key] && !validLevelKeys.has(key)) {
      delete nextLessonChecks[key];
    }
  }

  const nextUnits: Record<string, boolean> = { ...(db.units || {}) };
  for (const u of nextPlan.units) {
    if (nextUnits[u.id] === undefined) {
      nextUnits[u.id] = false;
    }
  }

  const preservedEssayIds = Array.isArray(db.selectedEssayUnitIds)
    ? db.selectedEssayUnitIds.filter((id) => validUnitIds.has(id) || Boolean(db.unitMarks?.[id]))
    : undefined;

  return {
    ...db,
    theoryUnits: nextTheoryUnits,
    lessonChecks: nextLessonChecks,
    units: nextUnits,
    ...(preservedEssayIds !== undefined ? { selectedEssayUnitIds: preservedEssayIds } : {}),
    ...(db.academicProfile
      ? {
          academicProfile: {
            ...db.academicProfile,
            syllabusChoice: choice,
            syllabusAppliedVersion: version,
            updatedAt: db.academicProfile.updatedAt || nowMs(),
          },
        }
      : {}),
  };
}

export const MINIMAL_PLAN_TEMPLATE_JSON = JSON.stringify(
  {
    meta: {
      title: 'My Custom Study Plan',
      start: '2026-01-01',
      theoryDeadline: '2026-10-01',
      termTest: '2026-11-15',
      examDate: '2027-08-02',
      paperGoal: 80,
      focus: 'balanced',
    },
    week: {
      class: {
        mon: [
          { time: '07:30-13:30', cat: 'class_session', title: 'School / Classes', pin: true },
          { time: '19:00-21:00', cat: 'maths_theory', title: 'Combined Maths Practice' },
        ],
      },
      home: [
        { time: '08:00-10:00', cat: 'physics_theory', title: 'Physics Deep Study' },
        { time: '10:30-12:30', cat: 'chem_practice', title: 'Chemistry Past Paper' },
      ],
    },
    scheduler: {
      cutoff: 1380,
      buffer: 15,
    },
  },
  null,
  2
);

export const MINIMAL_SYLLABUS_TEMPLATE_JSON = JSON.stringify(
  {
    physics: {
      units: [
        {
          id: 'ph01',
          title: 'Measurement',
          periods: 30,
          levels: [
            {
              level: '1.1',
              lesson: 'Physical quantities, units & dimensions',
              periods: 10,
              topics: ['SI base & derived units', 'Dimensional analysis'],
            },
            {
              level: '1.2',
              lesson: 'Errors, uncertainty & measuring instruments',
              periods: 20,
              topics: ['Vernier caliper', 'Micrometer screw gauge'],
            },
          ],
        },
      ],
    },
    chemistry: {
      units: [
        {
          id: 'ch01',
          title: 'Atomic Structure',
          periods: 28,
          levels: [
            {
              level: '1.1',
              lesson: 'Subatomic particles & electronic configuration',
              periods: 14,
              topics: ['Quantum numbers', 'Aufbau principle'],
            },
          ],
        },
      ],
    },
    maths: {
      units: [
        {
          id: 'mp01',
          title: 'Real Numbers & Inequalities',
          periods: 18,
          levels: [
            {
              level: '1.1',
              lesson: 'Properties of real numbers',
              periods: 18,
              topics: ['Inequalities', 'Modulus functions'],
            },
          ],
        },
      ],
    },
  },
  null,
  2
);
