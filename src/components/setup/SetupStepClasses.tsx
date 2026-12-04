import React, { useState } from 'react';
import { CalendarClock, Plus, Trash2 } from 'lucide-react';
import type { RecurringClassSlot, RoutineBlueprint } from '../../types.ts';
import { formatMin12 } from '../../lib/time.ts';
import { getSubjectLabelI18n } from '../../lib/i18n.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { AppSelect } from '../ui.tsx';
import {
  CLASS_DURATION_OPTIONS,
  DAY_LETTERS_EN,
  DAY_LETTERS_SI,
  formatDaysShort,
  formatHoursDuration,
  minToTimeInput,
  timeInputToMin,
  toggleDayInList,
} from './setupConstants.ts';

interface SetupStepClassesProps {
  isSchoolLevel: boolean;
  blueprint: RoutineBlueprint;
  selectedSubjects: string[];
  allSubjectChoices: Array<{ id: string; name: string; isCustom: boolean }>;
  onUpdateBlueprint: React.Dispatch<React.SetStateAction<RoutineBlueprint>>;
}

export const SetupStepClasses: React.FC<SetupStepClassesProps> = ({
  isSchoolLevel,
  blueprint,
  selectedSubjects,
  allSubjectChoices,
  onUpdateBlueprint,
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const dayLetters = isSi ? DAY_LETTERS_SI : DAY_LETTERS_EN;

  const [clsTitle, setClsTitle] = useState('');
  const [clsSubject, setClsSubject] = useState('General');
  const [clsDays, setClsDays] = useState<number[]>([2, 4]);
  const [clsStartMin, setClsStartMin] = useState<number>(930);
  const [clsDurMin, setClsDurMin] = useState<number>(120);

  const handleAddClass = () => {
    const subjName = clsSubject !== 'General' ? getSubjectLabelI18n(clsSubject, lang, clsSubject) : '';
    const cleanTitle =
      clsTitle.trim() ||
      (subjName
        ? isSi ? `${subjName} පන්තිය` : `${subjName} Class`
        : isSi ? 'අධ්‍යයන පන්තිය' : 'Study Class');
    const item: RecurringClassSlot = {
      id: `cls_${Date.now().toString(36)}`,
      title: cleanTitle,
      subject: clsSubject,
      days: clsDays.length > 0 ? clsDays : [1],
      startMin: clsStartMin,
      durationMin: clsDurMin,
    };
    onUpdateBlueprint((prev) => ({
      ...prev,
      recurringClasses: [...prev.recurringClasses, item],
    }));
    setClsTitle('');
  };

  return (
    <div className="space-y-5">
      {/* School Schedule */}
      <div className="glass-subtle subcard-pad">
        <div className="row-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <CalendarClock className="accent-text h-4 w-4" />
              <span>
                {isSchoolLevel
                  ? isSi ? 'පාසල් පැමිණීම හා වේලාවන්' : 'School Attendance & Hours'
                  : isSi ? 'දිවා පාසල් / විශ්වවිද්‍යාල කාලය (විකල්ප)' : 'Daytime School / Campus Block (Optional)'}
              </span>
            </div>
            <p className="muted-2xs mt-0.5">
              {isSchoolLevel
                ? isSi
                  ? 'පාසල් දිනවල ස්ථාවර පාසල් කාලසටහන තබා අධ්‍යයන හා ව්‍යායාම ඒ අවට ස්වයංක්‍රීයව සකසයි.'
                  : 'Anchors your fixed school timetable on school days so study and workouts auto-pack around it.'
                : isSi
                  ? 'සතියේ දිනවල ස්ථාවර දේශන හෝ රැකියා කාලයක් ඇත්නම් පමණක් සක්‍රීය කරන්න.'
                  : 'Enable only if you have a fixed daily campus/work block on weekdays.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateBlueprint((prev) => ({ ...prev, hasSchool: !prev.hasSchool }))
            }
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              blueprint.hasSchool
                ? 'accent-btn'
                : 'glass-panel text-slate-600 dark:text-slate-300'
            }`}
          >
            {blueprint.hasSchool
              ? isSi ? 'පාසල සක්‍රීයයි' : 'School Enabled'
              : isSi ? 'නිත්‍ය පාසලක් නැත' : 'No Regular School'}
          </button>
        </div>

        {blueprint.hasSchool && (
          <div className="space-y-3 border-t border-slate-200/50 pt-3 dark:border-white/10">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="field-label">
                {isSi ? 'පාසලේ / ආයතනයේ නම' : 'School / Institution Label'}
                <input
                  type="text"
                  value={blueprint.schoolLabel}
                  onChange={(e) =>
                    onUpdateBlueprint((prev) => ({ ...prev, schoolLabel: e.target.value }))
                  }
                  placeholder={isSi ? 'උදා: පාසල් පන්ති' : 'e.g. School Classes'}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <label className="field-label">
                {isSi ? 'ආරම්භක වේලාව' : 'Start Time'}
                <input
                  type="time"
                  value={minToTimeInput(blueprint.schoolStartMin)}
                  onChange={(e) =>
                    onUpdateBlueprint((prev) => ({
                      ...prev,
                      schoolStartMin: timeInputToMin(e.target.value, 450),
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <label className="field-label">
                {isSi ? 'අවසන් වේලාව' : 'End Time'}
                <input
                  type="time"
                  value={minToTimeInput(blueprint.schoolEndMin)}
                  onChange={(e) =>
                    onUpdateBlueprint((prev) => ({
                      ...prev,
                      schoolEndMin: timeInputToMin(e.target.value, 810),
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
            </div>
            <div className="row-wrap">
              <span className="text-xs text-slate-600 dark:text-slate-400">
                {isSi ? 'පාසල් දින:' : 'School Days:'}
              </span>
              {dayLetters.map((ltr, idx) => {
                const active = blueprint.schoolDays.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      onUpdateBlueprint((prev) => ({
                        ...prev,
                        schoolDays: toggleDayInList(prev.schoolDays, idx),
                      }))
                    }
                    className={`h-7 w-7 rounded-lg font-mono text-xs font-semibold transition-colors ${
                      active
                        ? 'accent-btn'
                        : 'glass-panel text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {ltr}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Recurring Weekly Classes / Tuition / Lectures */}
      <div className="glass-subtle subcard-pad">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              {isSi ? 'සතිපතා පන්ති, උපකාරක පන්ති හා දේශන' : 'Recurring Weekly Classes, Tuition & Lectures'}
            </div>
            <p className="muted-2xs mt-0.5">
              {isSi
                ? 'ඔබේ සතිපතා පන්ති (පැය 1 සිට 10 දක්වා) එක් කළ විට එම දිනවල ස්වයංක්‍රීයව ස්ථාපිත වේ.'
                : 'Add your weekly classes (1h to 10h) and they will lock into those days automatically.'}
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap shrink-0">
            {isSi
              ? `${blueprint.recurringClasses.length} සැකසූ`
              : `${blueprint.recurringClasses.length} configured`}
          </span>
        </div>

        {blueprint.recurringClasses.length > 0 && (
          <div className="space-y-1.5">
            {blueprint.recurringClasses.map((cls) => (
              <div
                key={cls.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/60 bg-white/40 px-3 py-2 text-xs dark:border-white/10 dark:bg-white/5"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {cls.title}
                  </span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    {formatDaysShort(cls.days, lang)} · {formatMin12(cls.startMin, lang)} ({formatHoursDuration(cls.durationMin, lang)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBlueprint((prev) => ({
                      ...prev,
                      recurringClasses: prev.recurringClasses.filter((c) => c.id !== cls.id),
                    }))
                  }
                  aria-label={isSi ? `${cls.title} ඉවත් කරන්න` : `Remove ${cls.title}`}
                  className="rounded p-1 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2.5 border-t border-slate-200/50 pt-3 dark:border-white/10 sm:grid-cols-4">
          <input
            type="text"
            value={clsTitle}
            onChange={(e) => setClsTitle(e.target.value)}
            placeholder={isSi ? 'පන්තියේ නම (උදා: භෞතික විද්‍යා සිද්ධාන්ත)' : 'Class / Lecture name (e.g. Physics Theory)'}
            className="sm:col-span-2 rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
          />
          <AppSelect
            value={clsSubject}
            onValueChange={setClsSubject}
            ariaLabel={isSi ? 'විෂයය' : 'Subject'}
            className="w-full"
            options={[
              { value: 'General', label: isSi ? 'පොදු විෂයය' : 'General Subject' },
              ...allSubjectChoices
                .filter((s) => selectedSubjects.includes(s.id))
                .map((s) => ({
                  value: s.name,
                  label: getSubjectLabelI18n(s.id, lang, s.name),
                })),
            ]}
          />
          <AppSelect
            value={String(clsDurMin)}
            onValueChange={(val) => setClsDurMin(Number(val))}
            ariaLabel={isSi ? 'කාලසීමාව' : 'Duration'}
            className="w-full font-mono"
            options={CLASS_DURATION_OPTIONS.map((m) => ({
              value: String(m),
              label: `${formatHoursDuration(m, lang)} (${m}${isSi ? 'මි' : 'm'})`,
            }))}
          />
        </div>

        <div className="row-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {dayLetters.map((ltr, idx) => {
              const active = clsDays.includes(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setClsDays((prev) => toggleDayInList(prev, idx))}
                  className={`h-7 w-7 rounded-lg font-mono text-xs font-semibold ${
                    active
                      ? 'accent-btn'
                      : 'glass-panel text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {ltr}
                </button>
              );
            })}
            <input
              type="time"
              value={minToTimeInput(clsStartMin)}
              onChange={(e) => setClsStartMin(timeInputToMin(e.target.value, 930))}
              className="ml-2 rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
            />
          </div>
          <button
            type="button"
            onClick={handleAddClass}
            className="accent-btn inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {isSi ? 'සතිපතා පන්තිය එක් කරන්න' : 'Add Weekly Class'}
          </button>
        </div>
      </div>
    </div>
  );
};
