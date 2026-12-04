import React, { useState } from 'react';
import { Dumbbell, Plus, Trash2 } from 'lucide-react';
import type {
  AlStreamId,
  BodyTrainingStyle,
  EducationLevelId,
  RoutineBlueprint,
  VTaperExercise,
} from '../../types.ts';
import { TRAINING_PRESETS } from '../../lib/studyEngine.ts';
import { formatMin12 } from '../../lib/time.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { AppSelect } from '../ui.tsx';
import {
  DAY_LETTERS_EN,
  DAY_LETTERS_SI,
  TRAINING_SI_MAP,
  defaultStreamLabel,
  minToTimeInput,
  timeInputToMin,
  toggleDayInList,
} from './setupConstants.ts';

interface SetupStepTrainingProps {
  level: EducationLevelId;
  streamId: AlStreamId;
  streamOrProgram: string;
  selectedSubjects: string[];
  sleepMin: number;
  autosaveEnabled: boolean;
  blueprint: RoutineBlueprint;
  onChangeAutosaveEnabled: (enabled: boolean) => void;
  onUpdateBlueprint: React.Dispatch<React.SetStateAction<RoutineBlueprint>>;
}

export const SetupStepTraining: React.FC<SetupStepTrainingProps> = ({
  level,
  streamId,
  streamOrProgram,
  selectedSubjects,
  sleepMin,
  autosaveEnabled,
  blueprint,
  onChangeAutosaveEnabled,
  onUpdateBlueprint,
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const minUnit = isSi ? 'මි' : 'm';
  const dayLetters = isSi ? DAY_LETTERS_SI : DAY_LETTERS_EN;

  const [exName, setExName] = useState('');
  const [exRx, setExRx] = useState('3 × 10 reps');
  const [exCue, setExCue] = useState('');

  const handleSelectTrainingStyle = (style: BodyTrainingStyle) => {
    const preset = TRAINING_PRESETS[style];
    onUpdateBlueprint((prev) => ({
      ...prev,
      bodyTraining: {
        enabled: style !== 'none',
        style,
        title: preset.defaultTitle,
        days: [...preset.defaultDays],
        durationMin: preset.defaultDurationMin,
        preferredStartMin: preset.defaultStartMin,
        exercises: preset.exercises.map((e) => ({ ...e })),
      },
    }));
  };

  const handleUpdateExercise = (idx: number, patch: Partial<VTaperExercise>) => {
    onUpdateBlueprint((prev) => ({
      ...prev,
      bodyTraining: {
        ...prev.bodyTraining,
        exercises: prev.bodyTraining.exercises.map((ex, i) =>
          i === idx ? { ...ex, ...patch } : ex
        ),
      },
    }));
  };

  const handleAddExercise = () => {
    const clean = exName.trim();
    if (!clean) return;
    onUpdateBlueprint((prev) => ({
      ...prev,
      bodyTraining: {
        ...prev.bodyTraining,
        exercises: [
          ...prev.bodyTraining.exercises,
          {
            name: clean,
            prescription: exRx.trim() || '3 × 10',
            cue: exCue.trim() || (isSi ? 'පාලිත වේගයෙන්' : 'Controlled tempo'),
          },
        ],
      },
    }));
    setExName('');
    setExCue('');
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <Dumbbell className="accent-text h-3.5 w-3.5" />
          <span>{isSi ? 'ශරීර පුහුණුව හා යෝග්‍යතා රටාව' : 'Body Training & Fitness Routine'}</span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(Object.keys(TRAINING_PRESETS) as BodyTrainingStyle[]).map((styleKey) => {
            const meta = TRAINING_PRESETS[styleKey];
            const siMeta = TRAINING_SI_MAP[styleKey];
            const active = blueprint.bodyTraining.style === styleKey;
            return (
              <button
                key={styleKey}
                type="button"
                onClick={() => handleSelectTrainingStyle(styleKey)}
                className={`rounded-xl border p-3 text-left transition-all ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] shadow-sm'
                    : 'glass-subtle hover:brightness-110'
                }`}
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {isSi ? siMeta.label : meta.label}
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  {isSi ? siMeta.desc : meta.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {blueprint.bodyTraining.style !== 'none' && (
        <div className="glass-subtle subcard-pad">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="field-label">
              {isSi ? 'සැසියේ නම' : 'Session Title'}
              <input
                type="text"
                value={blueprint.bodyTraining.title}
                onChange={(e) =>
                  onUpdateBlueprint((prev) => ({
                    ...prev,
                    bodyTraining: { ...prev.bodyTraining, title: e.target.value },
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
            </label>
            <label className="field-label">
              {isSi ? 'කැමති වේලාව' : 'Preferred Time'}
              <input
                type="time"
                value={minToTimeInput(blueprint.bodyTraining.preferredStartMin)}
                onChange={(e) =>
                  onUpdateBlueprint((prev) => ({
                    ...prev,
                    bodyTraining: {
                      ...prev.bodyTraining,
                      preferredStartMin: timeInputToMin(e.target.value, 1020),
                    },
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
            </label>
            <div className="field-label">
              <div className="mb-1">
                {isSi ? 'කාලසීමාව (මිනිත්තු)' : 'Duration (min)'}
              </div>
              <AppSelect
                value={String(blueprint.bodyTraining.durationMin)}
                onValueChange={(val) =>
                  onUpdateBlueprint((prev) => ({
                    ...prev,
                    bodyTraining: {
                      ...prev.bodyTraining,
                      durationMin: Number(val),
                    },
                  }))
                }
                ariaLabel={isSi ? 'කාලසීමාව (මිනිත්තු)' : 'Duration (min)'}
                className="w-full font-mono"
                options={[15, 25, 30, 40, 45, 60, 75, 90, 120, 150].map((m) => ({
                  value: String(m),
                  label: isSi ? `මිනිත්තු ${m}` : `${m} min`,
                }))}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-slate-600 dark:text-slate-400">
              {isSi ? 'පුහුණු දින:' : 'Training Days:'}
            </span>
            {dayLetters.map((ltr, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() =>
                  onUpdateBlueprint((prev) => ({
                    ...prev,
                    bodyTraining: {
                      ...prev.bodyTraining,
                      days: toggleDayInList(prev.bodyTraining.days, idx),
                    },
                  }))
                }
                className={`h-7 w-7 rounded-lg font-mono text-xs font-semibold ${
                  blueprint.bodyTraining.days.includes(idx)
                    ? 'accent-btn'
                    : 'glass-panel text-slate-600 dark:text-slate-400'
                }`}
              >
                {ltr}
              </button>
            ))}
          </div>

          {/* Editable Exercises */}
          <div className="space-y-1.5 border-t border-slate-200/50 pt-3 dark:border-white/10">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {isSi
                ? `ව්‍යායාම හා අභ්‍යාස (${blueprint.bodyTraining.exercises.length})`
                : `Exercises & Drills (${blueprint.bodyTraining.exercises.length})`}
            </div>
            {blueprint.bodyTraining.exercises.map((ex, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-1.5 sm:grid-cols-12 sm:items-center">
                <input
                  type="text"
                  value={ex.name}
                  onChange={(e) => handleUpdateExercise(idx, { name: e.target.value })}
                  placeholder={isSi ? 'ව්‍යායාමයේ නම' : 'Exercise name'}
                  className="sm:col-span-4 rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={ex.prescription}
                  onChange={(e) => handleUpdateExercise(idx, { prescription: e.target.value })}
                  placeholder={isSi ? 'වාර × පුනරාවර්තන / මිනිත්තු' : 'Sets × reps / min'}
                  className="sm:col-span-3 rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={ex.cue}
                  onChange={(e) => handleUpdateExercise(idx, { cue: e.target.value })}
                  placeholder={isSi ? 'ඉරියව් සටහන / ඉලක්කය' : 'Form cue / target'}
                  className="sm:col-span-4 rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBlueprint((prev) => ({
                      ...prev,
                      bodyTraining: {
                        ...prev.bodyTraining,
                        exercises: prev.bodyTraining.exercises.filter((_, i) => i !== idx),
                      },
                    }))
                  }
                  aria-label={isSi ? 'ව්‍යායාමය ඉවත් කරන්න' : 'Remove exercise'}
                  className="rounded p-1 text-slate-400 hover:text-rose-500 justify-self-end"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-12 sm:items-center">
              <input
                type="text"
                value={exName}
                onChange={(e) => setExName(e.target.value)}
                placeholder={isSi ? 'ව්‍යායාමයක් එක් කරන්න...' : 'Add exercise / drill...'}
                className="sm:col-span-4 rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
              <input
                type="text"
                value={exRx}
                onChange={(e) => setExRx(e.target.value)}
                placeholder={isSi ? 'වාර / කාලසීමාව' : 'Sets / duration'}
                className="sm:col-span-3 rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
              <input
                type="text"
                value={exCue}
                onChange={(e) => setExCue(e.target.value)}
                placeholder={isSi ? 'සටහන් / උපදෙස්' : 'Notes / cue'}
                className="sm:col-span-3 rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleAddExercise}
                className="sm:col-span-2 glass-panel inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100 whitespace-nowrap"
              >
                <Plus className="h-3 w-3" />
                {isSi ? 'එක් කරන්න' : 'Add'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auto-Adapt Toggle */}
      <div className="glass-subtle flex items-center justify-between gap-4 rounded-xl p-4">
        <div>
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            {isSi
              ? 'සම්පූර්ණ කළ හා මඟහැරුණු සැසි අනුව සැලසුම ස්වයං-අනුගත කරන්න'
              : 'Auto-Adapt Schedule From Completed & Skipped Tasks'}
          </div>
          <p className="muted-2xs mt-0.5">
            {isSi
              ? 'ඔබේ සැබෑ වේගය අනුව අධ්‍යයන සැසි දිග සකසා වැඩිපුර මඟහැරෙන විෂයයන් ශක්තිමත්ම අවධාන කාලයට ගෙන එයි.'
              : 'Automatically tunes study block durations to your actual pace and moves high-miss subjects into your strongest focus window.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onUpdateBlueprint((prev) => ({
              ...prev,
              autoAdaptEnabled: !prev.autoAdaptEnabled,
            }))
          }
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
            blueprint.autoAdaptEnabled
              ? 'accent-btn'
              : 'glass-panel text-slate-600 dark:text-slate-300'
          }`}
        >
          {blueprint.autoAdaptEnabled
            ? isSi ? 'ස්වයං-අනුගත සක්‍රීයයි' : 'Auto-Adapt On'
            : isSi ? 'අතින් පමණයි' : 'Manual Only'}
        </button>
      </div>

      {/* Autosave Preference Card */}
      <div className="glass-subtle flex flex-wrap items-center justify-between gap-4 rounded-xl p-4">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            {isSi
              ? 'ඔබේ වැඩබිම් දත්ත ස්වයංක්‍රීයව සුරකින්නද? (Autosave)'
              : 'Do You Want Automatic Saving (Autosave)?'}
          </div>
          <p className="muted-2xs mt-0.5">
            {autosaveEnabled
              ? isSi
                ? 'සක්‍රීයයි: කාලසටහන්, ලකුණු හා සැකසුම් data/ ෆෝල්ඩරයේ හා බ්‍රව්සරයේ ස්වයංක්‍රීයව සුරැකේ.'
                : 'Enabled: schedules, logs, and settings save automatically. You can turn this off anytime in Settings.'
              : isSi
                ? 'අක්‍රීයයි: අතින් "Save Now" ක්ලික් කරන තෙක් හෝ JSON නිර්යාත කරන තෙක් කිසිදු දත්තයක් ස්වයංක්‍රීයව ලියැවෙන්නේ නැත.'
                : 'Disabled: keeps everything purely in session memory with zero automatic writes until you click Save Now or export JSON.'}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onChangeAutosaveEnabled(true)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
              autosaveEnabled
                ? 'accent-btn'
                : 'glass-panel text-slate-600 dark:text-slate-300'
            }`}
          >
            {isSi ? 'සක්‍රීය කරන්න' : 'Autosave On'}
          </button>
          <button
            type="button"
            onClick={() => onChangeAutosaveEnabled(false)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
              !autosaveEnabled
                ? 'accent-btn'
                : 'glass-panel text-slate-600 dark:text-slate-300'
            }`}
          >
            {isSi ? 'අක්‍රීය කරන්න' : 'Manual Only'}
          </button>
        </div>
      </div>

      {/* Plan Summary Card */}
      <div className="glass-subtle rounded-xl p-4 text-xs">
        <div className="font-semibold text-slate-900 dark:text-white">
          {isSi ? 'සැලසුම් සැකිලි සාරාංශය' : 'Plan Blueprint Summary'}
        </div>
        <div className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">{isSi ? 'ධාරාව:' : 'Track:'}</span>
            <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
              {streamOrProgram || defaultStreamLabel(level, streamId, lang)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">{isSi ? 'විෂයයන්:' : 'Subjects:'}</span>
            <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
              {isSi ? `${selectedSubjects.length} සක්‍රීයයි` : `${selectedSubjects.length} active`}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">{isSi ? 'පාසල / පන්ති:' : 'School / Classes:'}</span>
            <span className="font-mono text-slate-800 dark:text-slate-200">
              {blueprint.hasSchool
                ? `${formatMin12(blueprint.schoolStartMin, lang)}–${formatMin12(blueprint.schoolEndMin, lang)}`
                : isSi ? 'පාසලක් නැත' : 'No school'}{' '}
              · {isSi ? `පන්ති ${blueprint.recurringClasses.length}` : `${blueprint.recurringClasses.length} classes`}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">{isSi ? 'නිදහස් කාලය හා විනෝදාංශ:' : 'Free Time & Hobbies:'}</span>
            <span className="font-mono text-slate-800 dark:text-slate-200">
              {isSi
                ? `නිදහස් ${blueprint.freeTimes.length} · විනෝදාංශ ${blueprint.hobbies.length}`
                : `${blueprint.freeTimes.length} free · ${blueprint.hobbies.length} hobbies`}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">{isSi ? 'ශරීර පුහුණුව:' : 'Body Training:'}</span>
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {blueprint.bodyTraining.style === 'none'
                ? isSi ? 'විවේකය / නැත' : 'Rest / None'
                : `${isSi ? TRAINING_SI_MAP[blueprint.bodyTraining.style].shortLabel : TRAINING_PRESETS[blueprint.bodyTraining.style].shortLabel} (${blueprint.bodyTraining.durationMin}${minUnit})`}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">{isSi ? 'විභාග වර්ෂය හා දිනය:' : 'Exam Sitting & Date:'}</span>
            <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
              {blueprint.examYear || blueprint.targetExamDate.slice(0, 4)} · {blueprint.targetExamDate}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">{isSi ? 'පසුගිය ප්‍රශ්න පත්‍ර පරාසය:' : 'Past-Paper Range:'}</span>
            <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
              {blueprint.paperYearStart ?? 2015}–{blueprint.paperYearEnd ?? 2026}{' '}
              ({Math.max(1, (blueprint.paperYearEnd ?? 2026) - (blueprint.paperYearStart ?? 2015) + 1)}{' '}
              {isSi ? 'වසර' : 'yrs'})
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">{isSi ? 'අවදි කාල රාමුව:' : 'Awake Window:'}</span>
            <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
              {formatMin12(blueprint.wakeUpHomeMin, lang)} → {formatMin12(sleepMin, lang)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">{isSi ? 'සුරැකීමේ මාදිලිය:' : 'Saving Mode:'}</span>
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {autosaveEnabled
                ? isSi ? 'ස්වයං-සුරැකුම සක්‍රීයයි' : 'Autosave On'
                : isSi ? 'අතින් සුරැකීම පමණයි' : 'Manual Save Only'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
