import React, { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Search, Square, X } from 'lucide-react';
import type { PlanConfig, WorklogDB } from '../types.ts';
import {
  EXAM_COMPLEXITY_PRESETS,
  describeComplexity,
  getActiveExamSubjects,
  getAllActiveSubjects,
  getUnitsForExamSubject,
  type ExamPrepRequest,
} from '../lib/examPrep.ts';
import { getSubjectDisplayName } from '../lib/studyEngine.ts';
import { getSubjectLabelI18n } from '../lib/i18n.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { translateUnitCode, translateUnitTitle } from '../lib/scheduleI18n.ts';
import { addDays, diffDays, getTodayKey } from '../lib/time.ts';
import { AppSelect } from './ui.tsx';

interface ExamPrepModalProps {
  db: WorklogDB;
  plan: PlanConfig;
  onBuild: (req: ExamPrepRequest) => void;
  onClose: () => void;
}

export const ExamPrepModal: React.FC<ExamPrepModalProps> = ({
  db,
  plan,
  onBuild,
  onClose,
}) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const today = getTodayKey();
  const isAlLevel =
    !db.academicProfile?.educationLevel || db.academicProfile.educationLevel === 'al';
  const activeSubjects = useMemo(() => getAllActiveSubjects(db, plan), [db, plan]);
  const activeExamSubjects = useMemo(() => getActiveExamSubjects(db, plan), [db, plan]);
  const hasMaths = isAlLevel && activeExamSubjects.includes('maths');
  const hasPhysics = isAlLevel && activeExamSubjects.includes('physics');
  const hasChemistry = isAlLevel && activeExamSubjects.includes('chemistry');
  const nonNieSubjects = useMemo(
    () =>
      activeSubjects.filter(
        (s) => !isAlLevel || (s !== 'maths' && s !== 'physics' && s !== 'chemistry')
      ),
    [activeSubjects, isAlLevel]
  );
  const activeMathsPart = db.academicProfile?.mathsPart || 'all';
  const defaultSubject: string = hasMaths
    ? activeMathsPart === 'pure'
      ? 'pure_maths'
      : activeMathsPart === 'applied'
        ? 'applied_maths'
        : 'maths'
    : hasPhysics
      ? 'physics'
      : hasChemistry
        ? 'chemistry'
        : activeSubjects[0] || 'all';

  const [subject, setSubject] = useState<string>(defaultSubject);
  const [targetDate, setTargetDate] = useState(
    db.routineBlueprint?.targetExamDate || addDays(today, 14)
  );
  const [complexityPct, setComplexityPct] = useState(isAlLevel ? 35 : 45);
  const [includeTheory, setIncludeTheory] = useState(true);
  const [targetPapers, setTargetPapers] = useState(8);
  const [unitFilter, setUnitFilter] = useState('');

  const subjectUnits = useMemo(
    () =>
      isAlLevel
        ? getUnitsForExamSubject(plan.units, subject, undefined, activeExamSubjects)
        : [],
    [plan.units, subject, activeExamSubjects, isAlLevel]
  );

  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>(() =>
    isAlLevel
      ? getUnitsForExamSubject(plan.units, defaultSubject, undefined, activeExamSubjects).map(
          (u) => u.id
        )
      : []
  );

  useEffect(() => {
    setSelectedUnitIds(subjectUnits.map((u) => u.id));
    setUnitFilter('');
  }, [subject, subjectUnits]);

  const filteredUnits = useMemo(() => {
    const q = unitFilter.trim().toLowerCase();
    if (!q) return subjectUnits;
    return subjectUnits.filter((u) =>
      `${u.code} ${translateUnitCode(u.code, lang)} ${u.title} ${translateUnitTitle(u.id, lang, u.title)} ${u.part || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [subjectUnits, unitFilter, lang]);

  const selectedSet = useMemo(() => new Set(selectedUnitIds), [selectedUnitIds]);
  const uncoveredCount = useMemo(
    () => subjectUnits.filter((u) => !db.theoryUnits?.[u.id]).length,
    [subjectUnits, db.theoryUnits]
  );

  const daysRemaining = Math.max(1, diffDays(today, targetDate) + 1);
  const compInfo = describeComplexity(complexityPct);

  const toggleUnit = (id: string) => {
    setSelectedUnitIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onBuild({
      subject,
      targetDate,
      complexityPct,
      includeTheory,
      targetPapers: Math.max(0, Math.round(targetPapers)),
      selectedUnitIds: includeTheory ? selectedUnitIds : [],
    });
    onClose();
  };

  const localizePresetLabel = (pct: number, fallback: string) => {
    if (!isSi) return fallback;
    if (pct <= 25) return '20% සැහැල්ලු';
    if (pct <= 45) return '35% සමතුලිත';
    if (pct <= 65) return '55% අභියෝගාත්මක';
    if (pct <= 85) return '75% දැඩි';
    return '95% විභාග උපරිම';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t('examPrep.title')}
    >
      <div className="glass-overlay max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-2 border-b border-slate-200/60 pb-4 dark:border-white/10">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {isSi ? 'විභාග පෙර සූදානම් වේග සැලසුම්කරු' : 'Exam Prep Sprint Generator'}
            </h2>
            <p className="muted-xs mt-1">
              {isSi
                ? 'ඔබගේ විභාග දිනය දක්වා අධ්‍යයන සැසි, සිද්ධාන්ත ආවරණය සහ කාලසටහන්ගත ප්‍රශ්න පත්‍ර ස්වයංක්‍රීයව බෙදා හරියි.'
                : 'Automatically distributes study sessions, theory coverage & timed papers up to your exam date.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-200/50 dark:text-slate-400 dark:hover:bg-white/10 shrink-0"
            aria-label={t('common.close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="field-label">
              <div className="mb-1.5">
                {isSi
                  ? 'ඉලක්ක විෂයය'
                  : `Target Subject (${db.academicProfile?.streamOrProgram || 'G.C.E. A/L · Physical Science'})`}
              </div>
              <AppSelect
                value={subject}
                onValueChange={setSubject}
                ariaLabel={isSi ? 'ඉලක්ක විෂයය' : 'Target Subject'}
                size="md"
                className="w-full"
                options={[
                  ...(hasMaths && (activeMathsPart === 'all' || activeMathsPart === 'applied')
                    ? [
                        {
                          value: 'applied_maths',
                          label: isSi
                            ? 'ව්‍යවහාරික ගණිතය (ඒකක 30–44)'
                            : 'Applied Mathematics (cm30–44)',
                        },
                      ]
                    : []),
                  ...(hasMaths && (activeMathsPart === 'all' || activeMathsPart === 'pure')
                    ? [
                        {
                          value: 'pure_maths',
                          label: isSi
                            ? 'ශුද්ධ ගණිතය (ඒකක 01–29)'
                            : 'Pure Mathematics (cm01–29)',
                        },
                      ]
                    : []),
                  ...(hasMaths && activeMathsPart === 'all'
                    ? [
                        {
                          value: 'maths',
                          label: isSi
                            ? 'සංයුක්ත ගණිතය (සම්පූර්ණ ඒකක 44)'
                            : 'Combined Mathematics (Full 44 units)',
                        },
                      ]
                    : []),
                  ...(hasPhysics
                    ? [
                        {
                          value: 'physics',
                          label: isSi
                            ? 'භෞතික විද්‍යාව (ඒකක 11)'
                            : 'Physics (11 units · ph01–11)',
                        },
                      ]
                    : []),
                  ...(hasChemistry
                    ? [
                        {
                          value: 'chemistry',
                          label: isSi
                            ? 'රසායන විද්‍යාව (ඒකක 14)'
                            : 'Chemistry (14 units · ch01–14)',
                        },
                      ]
                    : []),
                  ...nonNieSubjects.map((subj) => ({
                    value: subj,
                    label: getSubjectLabelI18n(subj, lang, getSubjectDisplayName(subj, db)),
                  })),
                  ...(activeSubjects.length >= 2
                    ? [
                        {
                          value: 'all',
                          label: `${isSi ? 'සියලුම සක්‍රීය විෂයයන්' : 'All Active Subjects'} (${activeSubjects
                            .slice(0, 4)
                            .map((s) =>
                              getSubjectLabelI18n(s, lang, getSubjectDisplayName(s, db))
                            )
                            .join(' + ')}${activeSubjects.length > 4 ? ` +${activeSubjects.length - 4}` : ''})`,
                        },
                      ]
                    : []),
                ]}
              />
            </div>

            <label className="field-label">
              {isSi
                ? `විභාග දිනය (දින ${daysRemaining})`
                : `Exam Date (${daysRemaining} day${daysRemaining === 1 ? '' : 's'})`}
              <input
                type="date"
                min={today}
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-2 font-mono text-sm text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
            </label>
          </div>

          <div className="glass-subtle rounded-xl p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>{isSi ? 'දුෂ්කරතා / තීව්‍රතා මට්ටම' : 'Complexity / Difficulty Tier (Anchors + Intermediate Steps)'}</span>
              <span className="accent-text font-mono font-semibold tabular-nums">
                {complexityPct}% · {localizePresetLabel(complexityPct, compInfo.shortLabel)}
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {EXAM_COMPLEXITY_PRESETS.map((preset) => (
                <button
                  key={preset.pct}
                  type="button"
                  onClick={() => setComplexityPct(preset.pct)}
                  title={isSi ? undefined : preset.desc}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    complexityPct === preset.pct
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                      : preset.isAnchor
                        ? 'glass-panel text-slate-800 hover:brightness-110 dark:text-slate-100'
                        : 'glass-subtle text-slate-600 hover:brightness-110 dark:text-slate-300'
                  }`}
                >
                  {isSi ? `${preset.pct}%` : preset.label}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={20}
              max={100}
              step={1}
              value={complexityPct}
              onChange={(e) => setComplexityPct(Number(e.target.value))}
              className="mt-3 w-full"
            />
            <p className="muted-xs mt-1">
              {isSi
                ? `තෝරාගත් තීව්‍රතාව: ${complexityPct}% — විභාග දිනය දක්වා දෛනික බර ගැලපේ.`
                : compInfo.fullLabel}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="field-label">
              {isSi ? 'විභාගයට පෙර ප්‍රශ්න පත්‍ර ගණන' : 'Papers Before Exam'}
              <input
                type="number"
                min={0}
                max={60}
                step={1}
                value={targetPapers}
                onChange={(e) =>
                  setTargetPapers(Math.max(0, Math.round(Number(e.target.value) || 0)))
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-2 font-mono text-sm text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 sm:pt-6 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={includeTheory}
                onChange={(e) => setIncludeTheory(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>{isSi ? 'විෂය සිද්ධාන්ත + පසුගිය ප්‍රශ්න පත්‍ර ආවරණය කරන්න' : 'Cover Syllabus Theory + Past Papers'}</span>
            </label>
          </div>

          {includeTheory && subjectUnits.length > 0 && (
            <div className="glass-subtle space-y-2.5 rounded-xl p-3.5">
              <div className="row-between">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {isSi
                    ? `පාඩම් / ඒකක තෝරන්න (${selectedUnitIds.length} / ${subjectUnits.length})`
                    : `Select Lessons / Units (${selectedUnitIds.length} / ${subjectUnits.length} selected)`}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedUnitIds(subjectUnits.map((u) => u.id))}
                    className="glass-panel rounded-md px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:brightness-110 dark:text-slate-100"
                  >
                    {isSi ? `සියල්ල (${subjectUnits.length})` : `Select All (${subjectUnits.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedUnitIds(
                        subjectUnits.filter((u) => !db.theoryUnits?.[u.id]).map((u) => u.id)
                      )
                    }
                    className="glass-panel rounded-md px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:brightness-110 dark:text-slate-100"
                  >
                    {isSi ? `ආවරණය නොකළ පමණි (${uncoveredCount})` : `Uncovered Only (${uncoveredCount})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedUnitIds([])}
                    className="rounded-md px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-200/40 dark:text-slate-400 dark:hover:bg-white/10"
                  >
                    {t('common.clear')}
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={unitFilter}
                  onChange={(e) => setUnitFilter(e.target.value)}
                  placeholder={isSi ? 'කේතය හෝ නම අනුව පෙරහන් කරන්න...' : 'Filter lessons by code or title...'}
                  className="w-full rounded-lg border border-slate-300/70 bg-white/80 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </div>

              <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                {filteredUnits.map((u) => {
                  const checked = selectedSet.has(u.id);
                  const covered = Boolean(db.theoryUnits?.[u.id]);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggleUnit(u.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                        checked
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                          : 'border-transparent bg-white/30 text-slate-600 hover:bg-white/50 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {checked ? (
                          <CheckSquare className="accent-text h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Square className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                          {translateUnitCode(u.code, lang)}
                        </span>
                        <span className="truncate font-medium">
                          {translateUnitTitle(u.id, lang, u.title)}
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                        {covered
                          ? t('common.done')
                          : `${u.allocMin || 45}${t('common.minutesShort')}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {includeTheory && subjectUnits.length === 0 && (
            <div className="glass-subtle rounded-xl p-3 text-xs text-slate-600 dark:text-slate-300">
              {isSi ? (
                <>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {getSubjectLabelI18n(subject, lang, getSubjectDisplayName(subject, db))}
                  </span>{' '}
                  සඳහා ඉලක්කගත අධ්‍යයන සහ පුහුණු සැසි {targetDate} දක්වා ඒකාකාරව බෙදා හරිනු ඇත.
                </>
              ) : (
                <>
                  Focused study &amp; practice sessions for{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {getSubjectDisplayName(subject, db)}
                  </span>{' '}
                  will be distributed evenly alongside timed papers up to {targetDate}.
                </>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200/60 pt-4 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="glass-subtle rounded-lg px-4 py-2 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="accent-btn rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {isSi ? 'විභාගයට කාල සටහන යළි සකසන්න' : 'Rebuild Schedule to Exam'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

