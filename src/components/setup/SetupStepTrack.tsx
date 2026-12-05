import React, { useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  Layers,
  Plus,
  Sparkles,
  Square,
} from 'lucide-react';
import type {
  AlStreamId,
  EducationLevelId,
  MathsPartFilter,
  RoutineBlueprint,
  SyllabusEditionChoice,
} from '../../types.ts';
import { SYLLABUS_CATALOG } from '../../lib/builtinSyllabus.ts';
import {
  getDefaultExamDateForYear,
  getUpcomingDefaultSitting,
} from '../../lib/studyEngine.ts';
import { formatMin12, getTodayKey } from '../../lib/time.ts';
import { clamp } from '../../lib/math.ts';
import { getSubjectLabelI18n } from '../../lib/i18n.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { AppSelect } from '../ui.tsx';
import {
  AL_STREAMS,
  LEVELS,
  SLEEP_OPTION_MINS,
  minToTimeInput,
  timeInputToMin,
} from './setupConstants.ts';

interface SetupStepTrackProps {
  importSlot?: React.ReactNode;
  level: EducationLevelId;
  streamId: AlStreamId;
  streamOrProgram: string;
  selectedSubjects: string[];
  allSubjectChoices: Array<{ id: string; name: string; isCustom: boolean; optional?: boolean }>;
  mathsPart: MathsPartFilter;
  sleepMin: number;
  autosaveEnabled: boolean;
  blueprint: RoutineBlueprint;
  syllabusChoice: SyllabusEditionChoice;
  hasCustomSyllabus?: boolean;
  onSelectLevel: (level: EducationLevelId) => void;
  onSelectAlStream: (streamId: AlStreamId) => void;
  onChangeStreamOrProgram: (val: string) => void;
  onToggleSubject: (id: string) => void;
  onAddCustomSubject: (name: string) => void;
  onChangeMathsPart: (val: MathsPartFilter) => void;
  onChangeSleepMin: (min: number) => void;
  onChangeAutosaveEnabled: (enabled: boolean) => void;
  onChangeSyllabusChoice: (choice: SyllabusEditionChoice) => void;
  onUpdateBlueprint: React.Dispatch<React.SetStateAction<RoutineBlueprint>>;
}

export const SetupStepTrack: React.FC<SetupStepTrackProps> = ({
  importSlot,
  level,
  streamId,
  streamOrProgram,
  selectedSubjects,
  allSubjectChoices,
  mathsPart,
  sleepMin,
  autosaveEnabled,
  blueprint,
  syllabusChoice,
  hasCustomSyllabus,
  onSelectLevel,
  onSelectAlStream,
  onChangeStreamOrProgram,
  onToggleSubject,
  onAddCustomSubject,
  onChangeMathsPart,
  onChangeSleepMin,
  onChangeAutosaveEnabled,
  onChangeSyllabusChoice,
  onUpdateBlueprint,
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const [newSubjInput, setNewSubjInput] = useState('');

  const submitCustomSubject = () => {
    const clean = newSubjInput.trim();
    if (!clean) return;
    onAddCustomSubject(clean);
    setNewSubjInput('');
  };

  return (
    <div className="space-y-5">
      {importSlot}

      <div>
        <div className="mb-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
          {isSi ? '1. අධ්‍යාපන මට්ටම හෝ අධ්‍යයන ධාරාව' : '1. Education Level or Learning Track'}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {LEVELS.map((item) => {
            const active = item.id === level;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectLevel(item.id)}
                className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-all ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] shadow-sm'
                    : 'glass-subtle hover:brightness-110'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {isSi ? item.titleSi : item.title}
                  </span>
                  <span className="font-mono text-[10px] accent-text font-semibold shrink-0">
                    {isSi ? item.tagSi : item.tag}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  {isSi ? item.subtitleSi : item.subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {level === 'al' && (
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <Layers className="accent-text h-3.5 w-3.5" />
            <span>{isSi ? 'අ.පො.ස. උසස් පෙළ විෂය ධාරාව' : 'G.C.E. A/L Subject Stream'}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {AL_STREAMS.map((st) => {
              const active = st.id === streamId;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSelectAlStream(st.id)}
                  className={`rounded-xl border p-2.5 text-left transition-all ${
                    active
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] shadow-sm'
                      : 'glass-subtle hover:brightness-110'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {isSi ? st.titleSi : st.title}
                  </div>
                  <div className="muted-2xs mt-0.5">
                    {isSi ? st.subtitleSi : st.subtitle}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Built-in Syllabus Edition Selector */}
          <div className="mt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="accent-text h-3.5 w-3.5" />
                {isSi ? 'විෂය නිර්දේශ සංස්කරණය' : 'Built-in Syllabus Edition'}
              </span>
              {hasCustomSyllabus && (
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {isSi ? 'අභිරුචි syllabus.json සක්‍රීයයි' : 'Custom syllabus.json Active'}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SYLLABUS_CATALOG.map((ed) => {
                const selected = syllabusChoice === ed.id;
                return (
                  <button
                    key={ed.id}
                    type="button"
                    onClick={() => onChangeSyllabusChoice(ed.id)}
                    className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-all ${
                      selected
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] shadow-sm'
                        : 'glass-subtle hover:brightness-110'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {isSi ? ed.labelSi : ed.label}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          ed.recommended
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'glass-panel text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {isSi ? ed.badgeSi : ed.badge}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      {isSi ? ed.subtitleSi : ed.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {(level !== 'al' || streamId === 'custom') && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="field-label">
            {isSi ? 'පාඨමාලාව / ප්‍රධාන විෂය / සැලසුම් නාමය' : 'Program / Major / Plan Name'}
            <input
              type="text"
              value={streamOrProgram}
              onChange={(e) => onChangeStreamOrProgram(e.target.value)}
              placeholder={isSi ? 'උදා: පරිගණක විද්‍යා උපාධිය / 11 ශ්‍රේණිය සා.පෙළ' : 'e.g. Computer Science BSc / Grade 11 O/L / Full-Stack Prep'}
              className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-2 text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
            />
          </label>
          <label className="field-label">
            {isSi ? 'ඉලක්ක විභාගය හෝ කඩඉම් නාමය' : 'Target Milestone / Exam Name'}
            <input
              type="text"
              value={blueprint.goalTitle}
              onChange={(e) =>
                onUpdateBlueprint((prev) => ({ ...prev, goalTitle: e.target.value }))
              }
              placeholder={isSi ? 'උදා: සමාසික අවසාන විභාගය' : 'e.g. Semester Finals / Qualifying Exam'}
              className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-2 text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
            />
          </label>
        </div>
      )}

      {/* Subjects Picker + Custom Subject Adder */}
      <div>
        <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200">
          <span className="flex items-center gap-1.5">
            <BookOpen className="accent-text h-3.5 w-3.5" />
            {isSi ? 'සක්‍රීය විෂයයන් හා අවධාන මාතෘකා' : 'Active Subjects & Focus Topics'}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {isSi ? `සක්‍රීය ${selectedSubjects.length}` : `${selectedSubjects.length} active`}
          </span>
        </div>

        {(() => {
          const coreChoices = allSubjectChoices.filter((c) => !c.optional);
          const optionalChoices = allSubjectChoices.filter((c) => c.optional);
          const renderSubjectBtn = (sub: { id: string; name: string; isCustom: boolean; optional?: boolean }) => {
            const checked = selectedSubjects.includes(sub.id);
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => onToggleSubject(sub.id)}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all ${
                  checked
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                    : 'glass-subtle opacity-75 hover:opacity-100'
                }`}
              >
                <div className="min-w-0 truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {getSubjectLabelI18n(sub.id, lang, sub.name)}
                </div>
                {checked ? (
                  <CheckSquare className="accent-text h-4 w-4 shrink-0" />
                ) : (
                  <Square className="h-4 w-4 shrink-0 text-slate-400" />
                )}
              </button>
            );
          };
          return (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {coreChoices.map(renderSubjectBtn)}
              </div>
              {optionalChoices.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {isSi
                      ? 'විකල්ප / අමතර විෂයයන් (අවශ්‍ය නම් තෝරන්න)'
                      : 'Optional / Alternative Electives (non-stream)'}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {optionalChoices.map(renderSubjectBtn)}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        <div className="mt-2.5 flex items-center gap-2">
          <input
            type="text"
            value={newSubjInput}
            onChange={(e) => setNewSubjInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submitCustomSubject();
              }
            }}
            placeholder={
              isSi
                ? 'අභිරුචි විෂයයක් හෝ ඒකකයක් එක් කරන්න (උදා: කාබනික රසායනය, තොරතුරු තාක්ෂණය)...'
                : 'Add custom subject or module (e.g. Organic Chemistry, Data Structures, French)...'
            }
            className="min-w-0 flex-1 rounded-lg border border-slate-300/70 bg-white/80 px-3 py-2 text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={submitCustomSubject}
            className="glass-subtle inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {isSi ? 'විෂයයක් එක් කරන්න' : 'Add Subject'}
          </button>
        </div>
      </div>

      {/* Maths scope when A/L Maths is selected */}
      {level === 'al' && selectedSubjects.includes('maths') && (
        <div>
          <div className="mb-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
            {isSi ? 'සංයුක්ත ගණිත අවධානය' : 'Combined Mathematics Focus'}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['all', isSi ? 'ශුද්ධ + ව්‍යවහාරික' : 'Pure + Applied'],
                ['pure', isSi ? 'ශුද්ධ ගණිතය පමණි' : 'Pure Maths Only'],
                ['applied', isSi ? 'ව්‍යවහාරික ගණිතය පමණි' : 'Applied Maths Only'],
              ] as Array<[MathsPartFilter, string]>
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => onChangeMathsPart(val)}
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  mathsPart === val
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                    : 'glass-subtle text-slate-600 dark:text-slate-300'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Exam Sitting Year, Target Date & Past-Paper Range */}
      {(() => {
        const todayKey = getTodayKey();
        const upcoming = getUpcomingDefaultSitting(todayKey);
        const curYear = Number(todayKey.slice(0, 4)) || new Date().getFullYear();
        const selectedExamYear =
          blueprint.examYear ||
          Number(blueprint.targetExamDate?.slice(0, 4)) ||
          upcoming.examYear;
        const sittingYears = Array.from(
          new Set([
            selectedExamYear,
            ...Array.from({ length: 6 }, (_, i) => curYear + i),
          ])
        ).sort((a, b) => a - b);
        const paperYearsAll = Array.from(
          { length: Math.max(curYear, 2026) - 1970 + 1 },
          (_, i) => Math.max(curYear, 2026) - i
        );
        const pStart = blueprint.paperYearStart ?? 2015;
        const pEnd = blueprint.paperYearEnd ?? 2026;

        return (
          <>
            <div className="glass-subtle grid grid-cols-1 gap-3 rounded-xl p-3.5 sm:grid-cols-4">
              <div className="field-label">
                <div className="mb-1">
                  {level === 'ol' || level === 'al'
                    ? isSi ? 'විභාග වර්ෂය' : 'Exam Sitting Year'
                    : isSi ? 'ඉලක්ක වර්ෂය' : 'Target Year'}
                </div>
                <AppSelect
                  value={String(selectedExamYear)}
                  onValueChange={(val) => {
                    const yr = Number(val);
                    const nextDate = getDefaultExamDateForYear(yr);
                    onUpdateBlueprint((prev) => ({
                      ...prev,
                      examYear: yr,
                      targetExamDate: nextDate,
                      goalTitle:
                        level === 'al' && /^G\.C\.E\. A\/L(\s+\d{4})?\s+Target$/i.test(prev.goalTitle)
                          ? `G.C.E. A/L ${yr} Target`
                          : prev.goalTitle,
                    }));
                  }}
                  ariaLabel={level === 'ol' || level === 'al' ? 'Exam Sitting Year' : 'Target Year'}
                  className="w-full font-mono"
                  options={sittingYears.map((yr) => ({
                    value: String(yr),
                    label: `${yr}${
                      level === 'al'
                        ? isSi ? ' උ.පෙළ' : ' A/L'
                        : level === 'ol'
                          ? isSi ? ' සා.පෙළ' : ' O/L'
                          : ''
                    }`,
                  }))}
                />
              </div>
              <label className="field-label">
                {isSi ? 'නිශ්චිත ඉලක්ක දිනය' : 'Exact Target Date'}
                <input
                  type="date"
                  value={blueprint.targetExamDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    const yrFromDate = Number(val.slice(0, 4));
                    onUpdateBlueprint((prev) => ({
                      ...prev,
                      targetExamDate: val,
                      examYear:
                        Number.isFinite(yrFromDate) && yrFromDate >= 2024
                          ? yrFromDate
                          : prev.examYear,
                    }));
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <div className="field-label">
                <div className="mb-1">
                  {isSi ? 'ප්‍රශ්න පත්‍ර ආරම්භක වර්ෂය' : 'Past Papers From'}
                </div>
                <AppSelect
                  value={String(pStart)}
                  onValueChange={(val) => {
                    const nextStart = Number(val);
                    onUpdateBlueprint((prev) => ({
                      ...prev,
                      paperYearStart: nextStart,
                      paperYearEnd: Math.max(nextStart, prev.paperYearEnd ?? 2026),
                    }));
                  }}
                  ariaLabel={isSi ? 'ප්‍රශ්න පත්‍ර ආරම්භක වර්ෂය' : 'Past Papers From'}
                  className="w-full font-mono"
                  options={paperYearsAll.map((yr) => ({
                    value: String(yr),
                    label: String(yr),
                  }))}
                />
              </div>
              <div className="field-label">
                <div className="mb-1">
                  {isSi ? 'ප්‍රශ්න පත්‍ර අවසන් වර්ෂය' : 'Past Papers To'}
                </div>
                <AppSelect
                  value={String(pEnd)}
                  onValueChange={(val) => {
                    const nextEnd = Number(val);
                    onUpdateBlueprint((prev) => ({
                      ...prev,
                      paperYearEnd: nextEnd,
                      paperYearStart: Math.min(nextEnd, prev.paperYearStart ?? 2015),
                    }));
                  }}
                  ariaLabel={isSi ? 'ප්‍රශ්න පත්‍ර අවසන් වර්ෂය' : 'Past Papers To'}
                  className="w-full font-mono"
                  options={paperYearsAll.map((yr) => ({
                    value: String(yr),
                    label: String(yr),
                  }))}
                />
              </div>
            </div>

            {/* Pacing, Wake Window & User-Controlled Sleep Floor */}
            {(() => {
              const sleepMod = ((Math.round(sleepMin) % 1440) + 1440) % 1440;
              const calcSleepHrs = (wakeMin: number) => {
                const wMod = ((Math.round(wakeMin) % 1440) + 1440) % 1440;
                const diff = wMod > sleepMod ? wMod - sleepMod : wMod + 1440 - sleepMod;
                return (diff / 60).toFixed(1);
              };
              const classSleepHrs = calcSleepHrs(blueprint.wakeUpClassMin);
              const homeSleepHrs = calcSleepHrs(blueprint.wakeUpHomeMin);
              const minSleepVal = clamp(blueprint.minSleepHours ?? 7, 4, 11);
              const sleepFloorOptions = Array.from({ length: 15 }, (_, i) => 4 + i * 0.5);

              return (
                <div className="glass-subtle space-y-3.5 rounded-xl p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {isSi ? 'අවදි වීම හා නින්ද කාල කවුළුව' : 'Wake-Up & Sleep Window'}
                    </span>
                    <span
                      data-testid="live-sleep-window-pill"
                      className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-sky-700 dark:text-sky-300"
                    >
                      {isSi
                        ? `නින්ද: පැ ${classSleepHrs} (පන්ති) · පැ ${homeSleepHrs} (නිවස) · ${formatMin12(sleepMin, lang)} → ${formatMin12(blueprint.wakeUpClassMin, lang)}`
                        : `Sleep window: ${classSleepHrs}h class · ${homeSleepHrs}h home · ${formatMin12(sleepMin, lang)} → ${formatMin12(blueprint.wakeUpClassMin, lang)}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <div className="field-label">
                      <div className="mb-1">
                        {isSi ? 'අධ්‍යයන සැසි දිග' : 'Study Block Length'}
                      </div>
                      <AppSelect
                        value={String(blueprint.studyBlockMin)}
                        onValueChange={(val) =>
                          onUpdateBlueprint((prev) => ({
                            ...prev,
                            studyBlockMin: Number(val) as 45 | 60 | 90,
                          }))
                        }
                        ariaLabel={isSi ? 'අධ්‍යයන සැසි දිග' : 'Study Block Length'}
                        className="w-full font-mono"
                        options={[
                          { value: '45', label: isSi ? 'මිනිත්තු 45' : '45 min' },
                          { value: '60', label: isSi ? 'මිනිත්තු 60' : '60 min' },
                          { value: '90', label: isSi ? 'මිනිත්තු 90' : '90 min' },
                        ]}
                      />
                    </div>
                    <label className="field-label">
                      {isSi ? 'අවදි වීම (පන්ති/පාසල්)' : 'Wake (Class/School)'}
                      <input
                        type="time"
                        value={minToTimeInput(blueprint.wakeUpClassMin)}
                        onChange={(e) =>
                          onUpdateBlueprint((prev) => ({
                            ...prev,
                            wakeUpClassMin: timeInputToMin(e.target.value, 360),
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                      />
                    </label>
                    <label className="field-label">
                      {isSi ? 'අවදි වීම (නිවසේ දින)' : 'Wake (Home Day)'}
                      <input
                        type="time"
                        value={minToTimeInput(blueprint.wakeUpHomeMin)}
                        onChange={(e) =>
                          onUpdateBlueprint((prev) => ({
                            ...prev,
                            wakeUpHomeMin: timeInputToMin(e.target.value, 420),
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                      />
                    </label>
                    <label className="field-label">
                      {isSi ? 'ඉලක්ක නින්දට යන වේලාව' : 'Target Bedtime'}
                      <input
                        type="time"
                        value={minToTimeInput(sleepMin)}
                        onChange={(e) => {
                          const parsed = timeInputToMin(e.target.value, 1380);
                          const normalized = parsed < 720 ? parsed + 1440 : parsed;
                          onChangeSleepMin(normalized);
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                      />
                    </label>
                    <div className="field-label">
                      <div className="mb-1">
                        {isSi ? 'අවම නින්ද සීමාව' : 'Min Sleep Floor'}
                      </div>
                      <AppSelect
                        value={String(minSleepVal)}
                        onValueChange={(val) =>
                          onUpdateBlueprint((prev) => ({
                            ...prev,
                            minSleepHours: Number(val),
                          }))
                        }
                        ariaLabel={isSi ? 'අවම නින්ද සීමාව' : 'Min Sleep Floor'}
                        className="w-full font-mono"
                        options={sleepFloorOptions.map((h) => ({
                          value: String(h),
                          label: isSi ? `පැ ${h.toFixed(1)}` : `${h.toFixed(1)}h`,
                        }))}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      <span>{isSi ? 'ඉක්මන් නින්දට යන සීමාව' : 'Quick Sleep Cutoff'}</span>
                      <span className="accent-text font-mono tabular-nums">
                        {formatMin12(sleepMin, lang)}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                      {SLEEP_OPTION_MINS.map((min) => (
                        <button
                          key={min}
                          type="button"
                          onClick={() => onChangeSleepMin(min)}
                          className={`rounded-lg border py-1.5 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                            sleepMin === min
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                              : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
                          }`}
                        >
                          {formatMin12(min, lang)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </>
        );
      })()}

      {/* Quick Autosave Choice in Step 1 */}
      <div className="glass-subtle flex flex-wrap items-center justify-between gap-3 rounded-xl p-3.5">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            {isSi ? 'ස්වයංක්‍රීය සුරැකීම (Autosave)' : 'Automatic Saving (Autosave)'}
          </div>
          <p className="muted-2xs mt-0.5">
            {autosaveEnabled
              ? isSi
                ? 'සියලු වෙනස්කම් ස්වයංක්‍රීයව data/ හා බ්‍රව්සරයේ සුරැකේ.'
                : 'Changes save automatically as you study and edit.'
              : isSi
                ? 'අතින් සුරකින තෙක් හෝ නිර්යාත කරන තෙක් තාවකාලිකව මතකයේ පමණක් තබයි.'
                : 'Session-only in memory — nothing is saved until you click Save or Export.'}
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
            {isSi ? 'ස්වයං-සුරැකුම සක්‍රීය' : 'Autosave On'}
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
            {isSi ? 'අතින් පමණයි' : 'Manual Only'}
          </button>
        </div>
      </div>
    </div>
  );
};
