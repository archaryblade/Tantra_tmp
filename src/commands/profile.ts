import type {
  AcademicProfile,
  FocusMode,
  IntensityMode,
  PlanConfig,
  RoutineBlueprint,
  ThemeId,
  UiAppearanceSettings,
  UserProfile,
  WorklogDB,
} from '../types.ts';
import type { Language } from '../lib/i18n.ts';
import { clamp } from '../lib/math.ts';
import { ensureDayRecord, regenerateUpcomingFromBlueprint } from '../lib/migrate.ts';
import {
  adjustScheduleForHardcoreHours,
  getDayCapacityInfo,
  getEffectiveIntensity,
  packDaySchedule,
  replanFromToday,
} from '../lib/scheduler.ts';
import { DEFAULT_APPEARANCE, resolveAppearance } from '../lib/themes.ts';
import { getTodayKey } from '../lib/time.ts';

export function setExperimentalFeatures(draft: WorklogDB, args: { enabled: boolean }): void {
  draft.experimentalFeaturesEnabled = args.enabled;
}

export function setLanguage(draft: WorklogDB, args: { language: Language }): void {
  draft.language = args.language;
}

export function toggleLanguage(draft: WorklogDB): void {
  draft.language = draft.language === 'si' ? 'en' : 'si';
}

export function enableTools(
  draft: WorklogDB,
  args: { toolIds: string[]; defaultToolIds?: string[]; enableExperimental?: boolean }
): void {
  if (args.enableExperimental && !draft.experimentalFeaturesEnabled) {
    draft.experimentalFeaturesEnabled = true;
  }
  const base = Array.isArray(draft.enabledTools)
    ? draft.enabledTools
    : args.defaultToolIds ?? [];
  const next = Array.from(new Set([...base, ...args.toolIds]));
  if (next.length !== base.length || !Array.isArray(draft.enabledTools)) {
    draft.enabledTools = next;
  }
}

export function setEnabledTools(draft: WorklogDB, args: { toolIds: string[] }): void {
  draft.enabledTools = args.toolIds;
}

export function setParakeetVoiceConfig(
  draft: WorklogDB,
  args: { config: NonNullable<WorklogDB['parakeetVoiceConfig']> }
): void {
  draft.parakeetVoiceConfig = args.config;
}

export function setSoundMuted(draft: WorklogDB, args: { muted: boolean }): void {
  draft.soundMuted = args.muted;
}

export function setTheme(draft: WorklogDB, args: { themeId: ThemeId }): void {
  draft.appearance = {
    ...resolveAppearance(draft.appearance),
    themeId: args.themeId,
  };
}

export function updateAppearance(
  draft: WorklogDB,
  args: { patch: Partial<UiAppearanceSettings> }
): void {
  draft.appearance = {
    ...resolveAppearance(draft.appearance),
    ...args.patch,
  };
}

export function resetAppearance(draft: WorklogDB): void {
  draft.appearance = {
    ...DEFAULT_APPEARANCE,
    videoPlaylist: draft.appearance?.videoPlaylist || [],
  };
}

export function updateWorkspaceDefaults(
  draft: WorklogDB,
  plan: PlanConfig,
  args: {
    date: string;
    patch: {
      soundMuted?: boolean;
      intensity?: IntensityMode;
      focus?: FocusMode;
      breakMin?: number;
      sleepCutoffMin?: number;
    };
  }
): void {
  const d = ensureDayRecord(draft, args.date, plan);
  if (args.patch.soundMuted !== undefined) {
    draft.soundMuted = args.patch.soundMuted;
  }
  if (args.patch.intensity !== undefined) {
    d.intensity = draft.intensity = args.patch.intensity;
    delete d.breakMin;
    delete draft.breakMin;
  }
  if (args.patch.focus !== undefined) {
    d.focus = draft.focus = args.patch.focus;
  }
  if (args.patch.breakMin !== undefined) {
    d.breakMin = draft.breakMin = args.patch.breakMin;
  }
  const prevCutoff = draft.sleepCutoffMin ?? 1380;
  if (args.patch.sleepCutoffMin !== undefined) {
    d.cutoff = draft.sleepCutoffMin = args.patch.sleepCutoffMin;
  }
  if (getEffectiveIntensity(d, draft) === 'hard') {
    const newCap = getDayCapacityInfo(args.date, d, draft, plan);
    const nextHc = clamp(d.hardcoreHours ?? draft.hardcoreHours ?? 8, 1, newCap.maxFreeHours);
    adjustScheduleForHardcoreHours(args.date, nextHc, draft, plan);
  } else {
    packDaySchedule(args.date, draft, plan, { pullFromNow: args.date === getTodayKey() });
  }
  if (args.patch.sleepCutoffMin !== undefined && args.patch.sleepCutoffMin < prevCutoff) {
    replanFromToday(draft, plan, 'sleep_overrun');
  }
}

export function updateUserProfile(
  draft: WorklogDB,
  args: { profile: UserProfile | null }
): void {
  draft.userProfile = args.profile || undefined;
}

export function saveAcademicSetup(
  draft: WorklogDB,
  plan: PlanConfig,
  args: {
    date: string;
    profile: AcademicProfile;
    sleepCutoffMin: number;
    routineBlueprint: RoutineBlueprint;
    autosaveEnabled: boolean;
  }
): void {
  const prevTargetDate = draft.routineBlueprint?.targetExamDate;
  const prevCutoff = draft.sleepCutoffMin ?? 1380;
  draft.academicProfile = args.profile;
  draft.sleepCutoffMin = args.sleepCutoffMin;
  draft.minSleepHours = args.routineBlueprint.minSleepHours ?? draft.minSleepHours ?? 7;
  if (!draft.focus) draft.focus = 'deep_focus';
  draft.routineBlueprint = args.routineBlueprint;
  draft.autosaveEnabled = args.autosaveEnabled;
  regenerateUpcomingFromBlueprint(draft, plan, getTodayKey());
  const d = ensureDayRecord(draft, args.date, plan);
  d.cutoff = args.sleepCutoffMin;
  if (getEffectiveIntensity(d, draft) === 'hard') {
    const cap = getDayCapacityInfo(args.date, d, draft, plan);
    const nextHc = clamp(d.hardcoreHours ?? draft.hardcoreHours ?? 8, 1, cap.maxFreeHours);
    adjustScheduleForHardcoreHours(args.date, nextHc, draft, plan);
  } else {
    packDaySchedule(args.date, draft, plan, { pullFromNow: args.date === getTodayKey() });
  }
  const trigger =
    prevTargetDate && args.routineBlueprint.targetExamDate !== prevTargetDate
      ? 'deadline_changed'
      : args.sleepCutoffMin < prevCutoff
        ? 'sleep_overrun'
        : 'goal_updated';
  replanFromToday(draft, plan, trigger);
}

export function completeTour(draft: WorklogDB): void {
  draft.tourCompleted = true;
}
