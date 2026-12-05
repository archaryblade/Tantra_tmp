import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Clock,
  Compass,
  Eye,
  FlaskConical,
  GraduationCap,
  Save,
  Trash2,
  User,
} from 'lucide-react';
import { motion } from 'motion/react';
import { processAvatarImageFile } from '../../lib/avatar.ts';
import type {
  ClockFormatPreset,
  FocusMode,
  IntensityMode,
  UiAppearanceSettings,
  UserProfile,
  WorklogDB,
} from '../../types.ts';
import { getExperimentalToolPlugins } from '../../tools/index.ts';
import { type I18nKey, getSubjectLabelI18n } from '../../lib/i18n.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { isDoomEasterEggDisabledClient } from '../../lib/doomEasterEgg.ts';
import { AppSelect, AppSwitch } from '../ui.tsx';

interface SettingsWorkspaceSectionProps {
  appearance: UiAppearanceSettings;
  db: WorklogDB;
  hasUnsavedChanges?: boolean;
  isSavingWorkspace?: boolean;
  highlightExperimentalNonce?: number;
  onToggleAutosave?: (enabled: boolean) => void;
  onToggleExperimentalFeatures?: (enabled: boolean) => void;
  onTriggerDoomEasterEgg?: () => void;
  onSaveWorkspaceNow?: () => Promise<boolean> | void;
  onUpdateAppearance: (patch: Partial<UiAppearanceSettings>) => void;
  onUpdateWorkspaceDefaults: (patch: {
    soundMuted?: boolean;
    intensity?: IntensityMode;
    focus?: FocusMode;
    breakMin?: number;
    sleepCutoffMin?: number;
  }) => void;
  onUpdateUserProfile: (patch: UserProfile | null) => void;
  onReplayTour: () => void;
  onOpenSetupModal: () => void;
  onClose: () => void;
}

export const SettingsWorkspaceSection: React.FC<SettingsWorkspaceSectionProps> = ({
  appearance,
  db,
  hasUnsavedChanges,
  isSavingWorkspace,
  highlightExperimentalNonce = 0,
  onToggleAutosave,
  onToggleExperimentalFeatures,
  onTriggerDoomEasterEgg,
  onSaveWorkspaceNow,
  onUpdateAppearance,
  onUpdateWorkspaceDefaults,
  onUpdateUserProfile,
  onReplayTour,
  onOpenSetupModal,
  onClose,
}) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [experimentalHighlighted, setExperimentalHighlighted] = useState(false);
  const experimentalRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!highlightExperimentalNonce) return;
    const scrollTimer = window.setTimeout(() => {
      experimentalRef.current?.scrollIntoView({
        behavior: appearance.scrollBehavior === 'instant' ? 'auto' : 'smooth',
        block: 'center',
      });
    }, 60);
    setExperimentalHighlighted(true);
    const clearTimer = window.setTimeout(() => {
      setExperimentalHighlighted(false);
    }, 1050);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightExperimentalNonce, appearance.scrollBehavior]);

  return (
    <>
      {/* Academic Level & Subject Track */}
      <div className="glass-subtle flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
        <div className="min-w-0 flex-1">
          <div className="section-heading">
            <GraduationCap className="accent-text h-4 w-4 shrink-0" />
            <span>
              {isSi ? 'අධ්‍යයන සැකසුම' : 'Academic Setup'}
            </span>
          </div>
          <div className="muted-xs mt-1">
            {isSi ? 'සක්‍රීය:' : 'Active:'}{' '}
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {db.academicProfile?.streamOrProgram ||
                (isSi
                  ? 'භෞතික විද්‍යා අංශය · උසස් පෙළ'
                  : 'Physical Science · G.C.E. A/L')}
              {' · '}
              {(() => {
                const raw = db.academicProfile?.subjects?.length
                  ? db.academicProfile.subjects.map((s) =>
                      s === 'combined_maths' ? 'maths' : s
                    )
                  : ['maths', 'physics', 'chemistry'];
                return raw
                  .map((s) => {
                    if (s === 'maths') {
                      return db.academicProfile?.mathsPart === 'pure'
                        ? getSubjectLabelI18n('pure', lang)
                        : db.academicProfile?.mathsPart === 'applied'
                          ? getSubjectLabelI18n('applied', lang)
                          : getSubjectLabelI18n('maths', lang);
                    }
                    if (s === 'physics' || s === 'chemistry') {
                      return getSubjectLabelI18n(s, lang);
                    }
                    if (s === 'ict') return isSi ? 'තොරතුරු තාක්ෂණය' : 'ICT';
                    const custom = db.academicProfile?.customSubjects?.find(
                      (c) =>
                        c.id.toLowerCase() === s.toLowerCase() ||
                        c.name.toLowerCase() === s.toLowerCase()
                    );
                    return custom?.name || getSubjectLabelI18n(s, lang);
                  })
                  .join(', ');
              })()}
            </span>
            {db.routineBlueprint && (
              <span>
                {isSi
                  ? ` · සතිපතා පන්ති ${db.routineBlueprint.recurringClasses.length} · විනෝදාංශ ${db.routineBlueprint.hobbies.length} · ${
                      db.routineBlueprint.bodyTraining.enabled
                        ? db.routineBlueprint.bodyTraining.title
                        : 'ව්‍යායාම නැත'
                    }`
                  : ` · ${db.routineBlueprint.recurringClasses.length} weekly classes · ${db.routineBlueprint.hobbies.length} hobbies · ${
                      db.routineBlueprint.bodyTraining.enabled
                        ? db.routineBlueprint.bodyTraining.title
                        : 'No workout'
                    }`}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onReplayTour();
            }}
            className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
          >
            <Compass className="h-3.5 w-3.5" />
            {isSi ? 'මාර්ගෝපදේශය නැවත බලන්න' : 'Replay Tour'}
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSetupModal();
            }}
            className="accent-btn rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {isSi ? 'සැලසුම, පන්ති හා සැකසුම සංස්කරණය' : 'Edit Plan, Classes & Setup'}
          </button>
        </div>
      </div>

      {/* Personal Profile */}
      {(() => {
        const prof = db.userProfile;
        const profName = prof?.displayName?.trim() || (isSi ? 'ශිෂ්‍යයා' : 'Scholar');
        const profInitials = (profName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('') || 'S').toUpperCase();
        return (
          <div className="glass-subtle subcard-pad">
            <div className="row-between">
              <div className="section-heading">
                <User className="accent-text h-4 w-4" />
                <span>{isSi ? 'පැතිකඩ' : 'Profile'}</span>
              </div>
              {(prof?.displayName || prof?.targetTrackNote || prof?.bio || prof?.avatarDataUrl) && (
                <button
                  type="button"
                  onClick={() => onUpdateUserProfile(null)}
                  className="text-xs font-medium text-rose-500 hover:underline"
                >
                  {isSi ? 'පැතිකඩ හිස් කරන්න' : 'Clear Profile'}
                </button>
              )}
            </div>
            <p className="muted-xs">
              {isSi
                ? 'අධ්‍යයන කාමර හැඳුනුම, සූත්‍ර පත්‍රිකා මුද්‍රණ ශීර්ෂ, සැලසුම් උපස්ථ (plan.json) සහ විගණන වාර්තා සඳහා භාවිත වේ.'
                : 'Used for Study Rooms identity, formula sheet print headers, plan.json exports, and signed audit proofs.'}
            </p>
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200/50 p-3 dark:border-white/10">
              <div className="relative shrink-0">
                {prof?.avatarDataUrl ? (
                  <img
                    src={prof.avatarDataUrl}
                    alt={profName}
                    className="h-14 w-14 rounded-full object-cover ring-2 ring-[var(--accent-primary)]/45"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-primary)] font-mono text-base font-bold text-white">
                    {profInitials}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  {isSi ? 'පැතිකඩ ඡායාරූපය' : 'Profile Picture'}
                </div>
                <div className="row-wrap">
                  <label className="glass-subtle inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200">
                    <Camera className="h-3.5 w-3.5 accent-text" />
                    <span>
                      {prof?.avatarDataUrl
                        ? isSi ? 'ඡායාරූපය වෙනස් කරන්න' : 'Change Photo'
                        : isSi ? 'ඡායාරූපයක් එක් කරන්න' : 'Upload Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setAvatarError(null);
                        try {
                          const avatarDataUrl = await processAvatarImageFile(file);
                          onUpdateUserProfile({
                            ...db.userProfile,
                            avatarDataUrl,
                          });
                        } catch (err) {
                          setAvatarError(
                            err instanceof Error ? err.message : 'Unable to process image.'
                          );
                        }
                      }}
                    />
                  </label>
                  {prof?.avatarDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarError(null);
                        const next: UserProfile = {
                          ...db.userProfile,
                          avatarDataUrl: undefined,
                        };
                        if (!next.displayName && !next.targetTrackNote && !next.bio) {
                          onUpdateUserProfile(null);
                        } else {
                          onUpdateUserProfile(next);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 px-2.5 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {isSi ? 'ඉවත් කරන්න' : 'Remove Photo'}
                    </button>
                  )}
                </div>
                {avatarError && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-500">
                    {avatarError}
                  </div>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs text-slate-600 dark:text-slate-300">
                {isSi ? 'පෙනෙන නම' : 'Display Name'}
                <input
                  type="text"
                  value={db.userProfile?.displayName || ''}
                  onChange={(e) =>
                    onUpdateUserProfile({
                      ...db.userProfile,
                      displayName: e.target.value.slice(0, 40),
                    })
                  }
                  placeholder={isSi ? 'උදා: කසුන් පෙරේරා' : 'e.g., Kasun Perera'}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <label className="text-xs text-slate-600 dark:text-slate-300">
                {isSi ? 'ඉලක්ක විභාග සටහන' : 'Target Exam / Track Note'}
                <input
                  type="text"
                  value={db.userProfile?.targetTrackNote || ''}
                  onChange={(e) =>
                    onUpdateUserProfile({
                      ...db.userProfile,
                      targetTrackNote: e.target.value.slice(0, 80),
                    })
                  }
                  placeholder={
                    isSi
                      ? 'උදා: 2027 භෞතික විද්‍යා අංශය · දිවයිනේ ප්‍රථම ස්ථානය'
                      : 'e.g., 2027 Physical Science · Island Rank'
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
            </div>
            <label className="block text-xs text-slate-600 dark:text-slate-300">
              {isSi ? 'පෞද්ගලික අධ්‍යයන සටහන' : 'Study Motto / Personal Note'}
              <input
                type="text"
                value={db.userProfile?.bio || ''}
                onChange={(e) =>
                  onUpdateUserProfile({
                    ...db.userProfile,
                    bio: e.target.value.slice(0, 200),
                  })
                }
                placeholder={isSi ? 'උදා: දිනපතා පසුගිය ප්‍රශ්න පත්‍ර 2ක්...' : 'e.g., Daily past paper discipline...'}
                className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
            </label>
          </div>
        );
      })()}

      {/* Clock & Timeline Visibility Customizations */}
      <div className="glass-subtle subcard-pad">
        <div className="section-heading">
          <Eye className="accent-text h-4 w-4" />
          <span>{isSi ? 'ඔරලෝසුව හා දසුන' : 'Clock & View'}</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/50 px-3 py-2 dark:border-white/10">
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {t('settings.clockFormat')}
            </span>
            <div className="glass-subtle grid grid-cols-2 gap-1 rounded-lg p-0.5">
              {(['12h', '24h'] as ClockFormatPreset[]).map((fmt) => {
                const active = (appearance.clockFormat || '12h') === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => onUpdateAppearance({ clockFormat: fmt })}
                    className={`relative rounded px-2.5 py-1 font-mono text-xs font-semibold transition-colors focus:outline-none whitespace-nowrap ${
                      active
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={appearance.animations === 'reduced' ? undefined : 'settings-clock-format-pill'}
                        className="absolute inset-0 rounded bg-white shadow-xs dark:bg-white/15"
                      />
                    )}
                    <span className="relative z-10">
                      {isSi ? (fmt === '12h' ? 'පැය 12' : 'පැය 24') : fmt.toUpperCase()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/50 px-3 py-2 dark:border-white/10">
            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
              {isSi ? 'සජීවී ඔරලෝසු තත්පර' : 'Live Clock Seconds'}
            </span>
            <AppSwitch
              checked={appearance.showClockSeconds !== false}
              onCheckedChange={(checked) =>
                onUpdateAppearance({ showClockSeconds: checked })
              }
              ariaLabel={isSi ? 'සජීවී ඔරලෝසු තත්පර' : 'Live Clock Seconds'}
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/50 px-3 py-2 dark:border-white/10">
            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
              {isSi ? 'ඉහළ ලකුණු හා දර්ශක තීරුව' : 'Top XP & KPI Strip'}
            </span>
            <AppSwitch
              checked={appearance.showKpiStrip !== false}
              onCheckedChange={(checked) =>
                onUpdateAppearance({ showKpiStrip: checked })
              }
              ariaLabel={isSi ? 'ඉහළ ලකුණු හා දර්ශක තීරුව' : 'Top XP & KPI Strip'}
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/50 px-3 py-2 dark:border-white/10">
            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
              {isSi ? 'අවසන් කළ සැසි සඟවන්න' : 'Hide Completed Blocks'}
            </span>
            <AppSwitch
              checked={Boolean(appearance.hideCompletedBlocks)}
              onCheckedChange={(checked) =>
                onUpdateAppearance({ hideCompletedBlocks: checked })
              }
              ariaLabel={isSi ? 'අවසන් කළ සැසි සඟවන්න' : 'Hide Completed Blocks'}
            />
          </div>
        </div>
      </div>

      {/* Study Defaults */}
      <div className="glass-subtle space-y-4 rounded-xl p-4">
        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {isSi ? 'අධ්‍යයන පෙරනිමි' : 'Study Defaults'}
        </div>

        <div className="flex items-center justify-between gap-4 border-b border-slate-200/50 pb-3 dark:border-white/10">
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {isSi ? 'කාල ගණක ශබ්ද ඉඟි' : 'Timer Audio Cues'}
            </div>
            <div className="muted-xs">
              {isSi
                ? 'ආරම්භ කිරීම, අවසන් කිරීම හා මඟහැරීමේ ශබ්ද ඉඟි වාදනය කරන්න'
                : 'Play crisp start, completion, and miss sound cues'}
            </div>
          </div>
          <AppSwitch
            checked={!db.soundMuted}
            onCheckedChange={(checked) => onUpdateWorkspaceDefaults({ soundMuted: !checked })}
            ariaLabel={isSi ? 'කාල ගණක ශබ්ද ඉඟි' : 'Timer Audio Cues'}
          />
        </div>

        <div>
          <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            {isSi ? 'පෙරනිමි තීව්‍රතා මට්ටම' : 'Global Intensity Default'}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['light', isSi ? 'සැහැල්ලු (මිනි 25)' : 'Light (25m)'],
                ['normal', isSi ? 'සාමාන්‍ය (මිනි 15)' : 'Standard (15m)'],
                ['hard', isSi ? 'දැඩි (මිනි 5)' : 'Hardcore (5m)'],
              ] as Array<[IntensityMode, string]>
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => onUpdateWorkspaceDefaults({ intensity: val })}
                className={`rounded-lg py-2 text-xs font-semibold whitespace-nowrap ${
                  db.intensity === val
                    ? 'accent-btn'
                    : 'glass-subtle text-slate-700 dark:text-slate-200'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            {isSi ? 'පෙරනිමි අවධාන මාදිලිය' : 'Global Focus Mode Default'}
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            {(
              [
                ['deep_focus', t('planner.focusDeepFocus')],
                ['balanced', t('planner.focusBalanced')],
                ['theory', t('planner.focusTheory')],
                ['paper', t('planner.focusPaper')],
                [
                  'workout',
                  db.routineBlueprint?.bodyTraining?.enabled === false
                    ? isSi
                      ? 'විවේකය'
                      : 'Rest'
                    : db.routineBlueprint?.bodyTraining?.style === 'gym_weights'
                      ? isSi
                        ? 'බර ඉසිලීම'
                        : 'Gym'
                      : db.routineBlueprint?.bodyTraining?.style === 'cardio_run'
                        ? isSi
                          ? 'හෘද ව්‍යායාම'
                          : 'Cardio'
                        : db.routineBlueprint?.bodyTraining?.style === 'sports_martial'
                          ? isSi
                            ? 'ක්‍රීඩා'
                            : 'Sports'
                          : db.routineBlueprint?.bodyTraining?.style === 'mobility_yoga'
                            ? isSi
                              ? 'නම්‍යශීලී'
                              : 'Mobility'
                            : db.routineBlueprint?.bodyTraining?.style === 'custom'
                              ? t('planner.focusWorkout')
                              : isSi
                                ? 'ශරීර පුහුණුව'
                                : 'Body Training',
                ],
              ] as Array<[FocusMode, string]>
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => onUpdateWorkspaceDefaults({ focus: val })}
                className={`rounded-lg py-2 text-xs font-semibold whitespace-nowrap truncate ${
                  db.focus === val
                    ? 'accent-btn'
                    : 'glass-subtle text-slate-700 dark:text-slate-200'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('settings.breakDuration')}
            </div>
            <div className="flex gap-1">
              {[5, 10, 15, 20, 30].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdateWorkspaceDefaults({ breakMin: m })}
                  className={`flex-1 rounded-lg py-1.5 font-mono text-xs tabular-nums whitespace-nowrap ${
                    (db.breakMin ?? 15) === m
                      ? 'accent-btn'
                      : 'glass-subtle text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {isSi ? `${m}මි` : `${m}m`}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('settings.sleepCutoff')}
            </div>
            <AppSelect
              value={String(db.sleepCutoffMin ?? 1380)}
              onValueChange={(val) =>
                onUpdateWorkspaceDefaults({ sleepCutoffMin: Number(val) })
              }
              ariaLabel={t('settings.sleepCutoff')}
              className="w-full font-mono"
              options={[
                { value: '1320', label: isSi ? 'රාත්‍රී 10:00' : '10:00 PM' },
                { value: '1350', label: isSi ? 'රාත්‍රී 10:30' : '10:30 PM' },
                { value: '1380', label: isSi ? 'රාත්‍රී 11:00' : '11:00 PM' },
                { value: '1410', label: isSi ? 'රාත්‍රී 11:30' : '11:30 PM' },
                { value: '1440', label: isSi ? 'මධ්‍යම රාත්‍රී 12:00' : '12:00 AM' },
                { value: '1500', label: isSi ? 'පෙ.ව. 01:00' : '01:00 AM' },
                { value: '1560', label: isSi ? 'පෙ.ව. 02:00' : '02:00 AM' },
                { value: '1590', label: isSi ? 'පෙ.ව. 02:30' : '02:30 AM' },
                { value: '1620', label: isSi ? 'පෙ.ව. 03:00' : '03:00 AM' },
                { value: '1650', label: isSi ? 'පෙ.ව. 03:30' : '03:30 AM' },
                { value: '1680', label: isSi ? 'පෙ.ව. 04:00' : '04:00 AM' },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Autosave & Manual Saving Card */}
      <div className="glass-subtle subcard-pad">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="section-heading">
              <span>{isSi ? 'ස්වයංක්‍රීය සුරැකීම (Autosave)' : 'Automatic Saving (Autosave)'}</span>
              {db.autosaveEnabled === false && hasUnsavedChanges && (
                <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                  {isSi ? 'සුරැක නැත' : 'Unsaved'}
                </span>
              )}
            </div>
            <p className="muted-xs mt-1">
              {db.autosaveEnabled !== false
                ? isSi
                  ? 'සක්‍රීයයි: වෙනස්කම් ස්වයංක්‍රීයව data/ ෆෝල්ඩරයට සහ බ්‍රව්සරයට සුරැකේ.'
                  : 'Enabled: schedules, logs, and settings save automatically to storage.'
                : isSi
                  ? 'අක්‍රීයයි: "දැන් සුරකින්න" ක්ලික් කරන තෙක් හෝ නිර්යාත කරන තෙක් වෙනස්කම් සැසියේ මතකයේ පමණක් පවතී.'
                  : 'Disabled: changes stay in memory only until you click Save Workspace Now or export JSON.'}
            </p>
          </div>
          <AppSwitch
            checked={db.autosaveEnabled !== false}
            onCheckedChange={(checked) => onToggleAutosave?.(checked)}
            ariaLabel={isSi ? 'ස්වයංක්‍රීය සුරැකීම' : 'Automatic Saving'}
          />
        </div>

        {onSaveWorkspaceNow && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/50 pt-3 dark:border-white/10">
            <span className="muted-2xs">
              {db.autosaveEnabled === false
                ? hasUnsavedChanges
                  ? isSi
                    ? 'දැනට සුරැක නොමැති සැසි වෙනස්කම් පවතී.'
                    : 'You have unsaved changes in this session.'
                  : isSi
                    ? 'අවසන් වරට අතින් සුරැකූ තත්ත්වය යාවත්කාලීනය.'
                    : 'Workspace matches last manual save.'
                : isSi
                  ? 'අවශ්‍ය නම් දැන්ම අතින් සුරැකීමක් කළ හැක.'
                  : 'You can also trigger an immediate manual snapshot anytime.'}
            </span>
            <button
              type="button"
              disabled={isSavingWorkspace}
              onClick={() => void onSaveWorkspaceNow()}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all disabled:opacity-50 whitespace-nowrap ${
                db.autosaveEnabled === false && hasUnsavedChanges
                  ? 'accent-btn'
                  : 'glass-panel text-slate-800 hover:brightness-110 dark:text-slate-100'
              }`}
            >
              <Save className="h-3.5 w-3.5" />
              {isSavingWorkspace
                ? isSi ? 'සුරකිමින්...' : 'Saving...'
                : isSi ? 'දැන් වැඩබිම සුරකින්න' : 'Save Workspace Now'}
            </button>
          </div>
        )}
      </div>

      {/* Experimental Features Toggle Card */}
      <div
        id="settings-experimental-section"
        ref={experimentalRef}
        className={`glass-subtle space-y-2.5 rounded-xl p-4 transition-all duration-300 ${
          experimentalHighlighted
            ? 'ring-2 ring-amber-400/90 shadow-lg shadow-amber-500/20'
            : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="section-heading">
              <FlaskConical className="accent-text h-4 w-4 shrink-0" />
              <span>
                {isSi ? 'පර්යේෂණාත්මක විශේෂාංග' : 'Experimental Features'}
              </span>
              <span
                className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                  db.experimentalFeaturesEnabled
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    : 'bg-slate-500/15 text-slate-500 dark:text-slate-400'
                }`}
              >
                {db.experimentalFeaturesEnabled
                  ? isSi ? 'සක්‍රීයයි' : 'Enabled'
                  : isSi ? 'අක්‍රීයයි' : 'Off'}
              </span>
            </div>
            <p className="muted-xs mt-1">
              {isSi
                ? 'මෙවලම් පුවරුවේ පර්යේෂණාත්මක කොටස සක්‍රීය කරයි:'
                : 'Unlocks experimental tools inside the Tools workspace:'}
            </p>
          </div>
          {(() => {
            const seenEasterEgg = Boolean(db.easterEggSeen) || isDoomEasterEggDisabledClient();
            const isChecked = Boolean(db.experimentalFeaturesEnabled);
            const label = isSi ? 'පර්යේෂණාත්මක විශේෂාංග' : 'Experimental Features';

            if (seenEasterEgg) {
              return (
                <AppSwitch
                  checked={isChecked}
                  onCheckedChange={(checked) => onToggleExperimentalFeatures?.(checked)}
                  ariaLabel={label}
                />
              );
            }

            const handleThreeWayClick = (e: React.MouseEvent<HTMLButtonElement>) => {
              // Keyboard activation (Tab + Enter/Space) has detail === 0 -> behave as normal 2-way toggle
              if (e.detail === 0) {
                onToggleExperimentalFeatures?.(!isChecked);
                return;
              }
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width <= 0) {
                onToggleExperimentalFeatures?.(!isChecked);
                return;
              }
              const relX = (e.clientX - rect.left) / rect.width;
              if (relX >= 0.34 && relX <= 0.66) {
                onTriggerDoomEasterEgg?.();
              } else if (relX < 0.34) {
                onToggleExperimentalFeatures?.(false);
              } else {
                onToggleExperimentalFeatures?.(true);
              }
            };

            const handleThreeWayKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                onToggleExperimentalFeatures?.(false);
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                onToggleExperimentalFeatures?.(true);
              }
            };

            return (
              <button
                type="button"
                role="switch"
                aria-checked={isChecked}
                aria-label={label}
                data-testid="experimental-3way-toggle"
                onClick={handleThreeWayClick}
                onKeyDown={handleThreeWayKeyDown}
                className={`group relative inline-flex h-5 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
                  isChecked
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]'
                    : 'border-slate-300 bg-slate-300/70 dark:border-white/20 dark:bg-white/15'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current opacity-20 transition-opacity group-hover:opacity-45"
                />
                <span
                  className={`pointer-events-none block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
                    isChecked ? 'translate-x-[30px]' : 'translate-x-[3px]'
                  }`}
                />
              </button>
            );
          })()}
        </div>
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {getExperimentalToolPlugins().map((plugin) => {
            const tKey = `tool.${plugin.id}.title` as I18nKey;
            const translated = t(tKey);
            const label = translated === String(tKey) ? plugin.name : translated;
            return (
              <span
                key={plugin.id}
                className="rounded-md border border-slate-300/50 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-white/10 dark:text-slate-300"
              >
                {label}
              </span>
            );
          })}
        </div>
      </div>
    </>
  );
};
