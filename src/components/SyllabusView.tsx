import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckSquare, ChevronDown, ChevronRight, FileSpreadsheet, GitFork, List, Search, Square } from 'lucide-react';
import { readSessionJSON, writeSessionJSON } from '../lib/safeStorage.ts';
import type { PlanConfig, UnifiedUnit, WorklogDB } from '../types.ts';
import { getActiveExamSubjects, getAllActiveSubjects } from '../lib/examPrep.ts';
import {
  getConfiguredPaperYears,
  getSubjectDisplayName,
  isTrainingEnabled,
  normalizeSubjectId,
  rankTopicsByMarksPerHour,
} from '../lib/studyEngine.ts';
import { calcUnitStats, getBlockEffectiveSec } from '../lib/xp.ts';
import { buildSyllabusPrerequisiteGraph } from '../lib/trustAndGraph.ts';
import { getSubjectLabelI18n } from '../lib/i18n.ts';
import { useI18n } from '../hooks/useI18n.ts';
import {
  translateBlockTitle,
  translateExercise,
  translateTrainingStage,
  translateUnitCode,
  translateUnitTitle,
} from '../lib/scheduleI18n.ts';
import { motion } from 'motion/react';
import { AnimatedCircularProgressBar, MagicCard, NumberTicker } from './magicui.tsx';
import { BlurText, SpotlightCard } from './reactbits.tsx';

interface SyllabusViewProps {
  db: WorklogDB;
  plan: PlanConfig;
  onToggleTheory: (unitId: string) => void;
  onToggleLessonCheck: (unitId: string, level: string) => void;
  onToggleEssayUnit?: (unitId: string) => void;
  onOpenMarksModal: (unit: UnifiedUnit) => void;
  onUpdatePaperYears?: (startYear: number, endYear: number) => void;
  onOpenSetupModal?: () => void;
}

function wrapGraphTitle(text: string, maxChars = 25, maxLines = 2): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(word.slice(0, maxChars - 1) + '…');
        current = '';
      }
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].filter(Boolean).join(' ');
        if (rest.length <= maxChars) {
          lines.push(rest);
        } else {
          lines.push(`${rest.slice(0, maxChars - 1).trimEnd()}…`);
        }
        return lines;
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

type FilterKey =
  | 'all'
  | 'pure_maths'
  | 'applied_maths'
  | 'mastered'
  | 'theory_pending'
  | (string & {});

export const SyllabusView: React.FC<SyllabusViewProps> = ({
  db,
  plan,
  onToggleTheory,
  onToggleLessonCheck,
  onToggleEssayUnit,
  onOpenMarksModal,
  onUpdatePaperYears,
  onOpenSetupModal,
}) => {
  const { lang, t } = useI18n();
  const initialUi = useMemo(
    () =>
      readSessionJSON<{
        filter?: FilterKey;
        sortMode?: 'order' | 'roi';
        viewMode?: 'list' | 'graph';
        graphSubj?: string;
      }>('tantra_syllabus_ui_v1', {}),
    []
  );
  const [filter, setFilter] = useState<FilterKey>(() => initialUi.filter || 'all');
  const [sortMode, setSortMode] = useState<'order' | 'roi'>(() =>
    initialUi.sortMode === 'roi' ? 'roi' : 'order'
  );
  const [query, setQuery] = useState('');
  const [expandedUnitId, setExpandedUnitId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'graph'>(() =>
    initialUi.viewMode === 'graph' ? 'graph' : 'list'
  );
  const [graphSubj, setGraphSubj] = useState<string>(() =>
    initialUi.graphSubj ? normalizeSubjectId(initialUi.graphSubj) : 'physics'
  );

  useEffect(() => {
    writeSessionJSON('tantra_syllabus_ui_v1', { filter, sortMode, viewMode, graphSubj });
  }, [filter, sortMode, viewMode, graphSubj]);

  const activeSubjects = useMemo(() => getActiveExamSubjects(db, plan), [db, plan]);
  const allActiveSubjects = useMemo(() => getAllActiveSubjects(db, plan), [db, plan]);
  const mathsPart = db.academicProfile?.mathsPart || 'all';
  const trainingEnabled = isTrainingEnabled(db);
  const customBody = db.routineBlueprint?.bodyTraining;

  const scopedUnits = useMemo(() => {
    return plan.units.filter((u) => {
      const normSubj = normalizeSubjectId(u.subject);
      if (!activeSubjects.includes(normSubj)) return false;
      if (normSubj === 'maths' && mathsPart !== 'all' && u.part !== mathsPart) return false;
      return true;
    });
  }, [plan.units, activeSubjects, mathsPart]);

  const scopedSubjectSet = useMemo(
    () => new Set(scopedUnits.map((u) => normalizeSubjectId(u.subject))),
    [scopedUnits]
  );

  const effectiveFilter: FilterKey = useMemo(() => {
    if (filter === 'all' || filter === 'mastered' || filter === 'theory_pending') return filter;
    if (filter === 'pure_maths') {
      return activeSubjects.includes('maths') && mathsPart !== 'applied' ? filter : 'all';
    }
    if (filter === 'applied_maths') {
      return activeSubjects.includes('maths') && mathsPart !== 'pure' ? filter : 'all';
    }
    const normFilter = normalizeSubjectId(filter);
    return scopedSubjectSet.has(normFilter) ? normFilter : 'all';
  }, [filter, activeSubjects, mathsPart, scopedSubjectSet]);

  const roiRankMap = useMemo(() => {
    const ranked = rankTopicsByMarksPerHour(db, plan, { highYieldOnly: false });
    return new Map(ranked.map((r, idx) => [r.unitId, { rankIdx: idx, roi: r }]));
  }, [db, plan]);

  const filteredUnits = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = scopedUnits.filter((u) => {
      const stats = calcUnitStats(db, u.id);
      const theoryDone = Boolean(db.theoryUnits?.[u.id]);
      const normSubj = normalizeSubjectId(u.subject);
      if (effectiveFilter === 'pure_maths' && (normSubj !== 'maths' || u.part !== 'pure')) return false;
      if (effectiveFilter === 'applied_maths' && (normSubj !== 'maths' || u.part !== 'applied')) return false;
      if (effectiveFilter === 'mastered' && !stats.mastered) return false;
      if (effectiveFilter === 'theory_pending' && theoryDone) return false;
      if (
        effectiveFilter !== 'all' &&
        effectiveFilter !== 'pure_maths' &&
        effectiveFilter !== 'applied_maths' &&
        effectiveFilter !== 'mastered' &&
        effectiveFilter !== 'theory_pending' &&
        normSubj !== effectiveFilter
      ) {
        return false;
      }

      if (q) {
        const localizedTitle = translateUnitTitle(u.id, lang, u.title);
        const localizedCode = translateUnitCode(u.code, lang);
        const hay = `${u.code} ${localizedCode} ${u.title} ${localizedTitle} ${u.subject} ${u.part || ''} ${u.levels.map((l) => l.lesson).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (sortMode === 'roi') {
      return [...list].sort((a, b) => {
        const ra = roiRankMap.get(a.id)?.roi.score ?? 0;
        const rb = roiRankMap.get(b.id)?.roi.score ?? 0;
        return rb - ra;
      });
    }
    return list;
  }, [db, scopedUnits, effectiveFilter, query, lang, sortMode, roiRankMap]);

  const totalTheoryDone = scopedUnits.filter((u) => db.theoryUnits?.[u.id]).length;
  const totalMastered = scopedUnits.filter((u) => calcUnitStats(db, u.id).mastered).length;

  const chartGroups = useMemo(() => {
    const defs: Array<{ label: string; units: UnifiedUnit[] }> = [];
    for (const subj of activeSubjects) {
      if (subj === 'maths') {
        if (mathsPart !== 'applied') {
          const pureUnits = scopedUnits.filter(
            (u) => normalizeSubjectId(u.subject) === 'maths' && u.part === 'pure'
          );
          if (pureUnits.length > 0) {
            defs.push({ label: t('subj.pure'), units: pureUnits });
          }
        }
        if (mathsPart !== 'pure') {
          const appliedUnits = scopedUnits.filter(
            (u) => normalizeSubjectId(u.subject) === 'maths' && u.part === 'applied'
          );
          if (appliedUnits.length > 0) {
            defs.push({ label: t('subj.applied'), units: appliedUnits });
          }
        }
        continue;
      }
      const subjUnits = scopedUnits.filter((u) => normalizeSubjectId(u.subject) === subj);
      if (subjUnits.length > 0) {
        defs.push({
          label: getSubjectLabelI18n(subj, lang, getSubjectDisplayName(subj, db)),
          units: subjUnits,
        });
      }
    }
    return defs.map((g) => {
      const n = Math.max(1, g.units.length);
      const theoryPct = Math.round((g.units.filter((u) => db.theoryUnits?.[u.id]).length / n) * 100);
      const masteredPct = Math.round((g.units.filter((u) => calcUnitStats(db, u.id).mastered).length / n) * 100);
      let sum = 0;
      let cnt = 0;
      for (const u of g.units) {
        const st = calcUnitStats(db, u.id);
        const parts = [st.mcqPct, st.strPct, st.essPct].filter((v): v is number => v !== null);
        if (parts.length > 0) {
          sum += parts.reduce((a, b) => a + b, 0) / parts.length;
          cnt++;
        }
      }
      const avgPct = cnt > 0 ? Math.round(sum / cnt) : 0;
      return { label: g.label, theoryPct, avgPct, masteredPct };
    });
  }, [db, scopedUnits, activeSubjects, mathsPart, lang, t]);

  const filterButtons = useMemo(() => {
    const btns: Array<[FilterKey, string]> = [['all', t('common.all')]];
    for (const subj of activeSubjects) {
      if (subj === 'maths') {
        if (mathsPart !== 'applied' && scopedUnits.some((u) => normalizeSubjectId(u.subject) === 'maths' && u.part === 'pure')) {
          btns.push(['pure_maths', t('subj.pure')]);
        }
        if (mathsPart !== 'pure' && scopedUnits.some((u) => normalizeSubjectId(u.subject) === 'maths' && u.part === 'applied')) {
          btns.push(['applied_maths', t('subj.applied')]);
        }
        continue;
      }
      if (scopedSubjectSet.has(subj)) {
        btns.push([subj, getSubjectLabelI18n(subj, lang, getSubjectDisplayName(subj, db))]);
      }
    }
    btns.push(
      ['mastered', t('syllabus.mastered')],
      ['theory_pending', lang === 'si' ? 'සිද්ධාන්ත ඉතිරි' : 'Theory Pending']
    );
    return btns;
  }, [activeSubjects, mathsPart, scopedUnits, scopedSubjectSet, db, lang, t]);

  return (
    <div className="space-y-6">
      {scopedUnits.length === 0 ? (
        <section className="glass-panel rounded-2xl p-6">
          {allActiveSubjects.length === 0 ? (
            <div className="py-6 text-center">
              <BookOpen className="accent-text mx-auto h-8 w-8 opacity-80" />
              <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'si'
                  ? 'තවම විෂය නිර්දේශයක් හෝ විෂයයන් පූරණය කර නැත'
                  : 'No syllabus or subjects loaded yet'}
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                {lang === 'si'
                  ? 'ඔබේ විෂය නිර්දේශ ගොනුව (syllabus.json) ආයාත කිරීමට හෝ විෂයයන් තේරීමට සැකසුම විවෘත කරන්න.'
                  : 'Open Setup to import your Syllabus JSON file or configure your subjects and study track.'}
              </p>
              {onOpenSetupModal && (
                <button
                  type="button"
                  onClick={onOpenSetupModal}
                  className="accent-btn mt-4 rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  {lang === 'si' ? 'සැකසුම හා ගොනු ආයාත විවෘත කරන්න' : 'Open Setup & Import Files'}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {t('syllabus.allSubjects')}
                  </h2>
                  <p className="muted-xs mt-1">
                    {lang === 'si' ? 'වැඩසටහන:' : 'Program:'}{' '}
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {db.academicProfile?.streamOrProgram ||
                        (lang === 'si' ? 'පුද්ගලික අධ්‍යයන සැලසුම' : 'Personal Study Plan')}
                    </span>
                    {db.routineBlueprint?.targetExamDate
                      ? ` · ${lang === 'si' ? 'ඉලක්ක දිනය' : 'Target Date'}: ${db.routineBlueprint.targetExamDate}`
                      : ''}
                  </p>
                </div>
                <div className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                  {lang === 'si'
                    ? `සක්‍රීය විෂයයන් ${allActiveSubjects.length}`
                    : `${allActiveSubjects.length} active subject${allActiveSubjects.length === 1 ? '' : 's'}`}
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {allActiveSubjects.map((subj) => {
                  const name = getSubjectLabelI18n(subj, lang, getSubjectDisplayName(subj, db));
                  let doneMin = 0;
                  let doneCount = 0;
                  for (const day of Object.values(db.days || {})) {
                    for (const b of day[day.track] || []) {
                      if (b.status !== 'completed') continue;
                      const match =
                        (b.customSubject && b.customSubject.toLowerCase() === name.toLowerCase()) ||
                        b.title.toLowerCase().includes(name.toLowerCase());
                      if (match) {
                        doneMin += Math.round(getBlockEffectiveSec(b) / 60);
                        doneCount++;
                      }
                    }
                  }
                  const classEntries = (db.routineBlueprint?.recurringClasses || []).filter(
                    (c) => (c.subject || '').toLowerCase() === subj.toLowerCase()
                  );
                  return (
                    <div key={subj} className="glass-subtle rounded-xl p-4">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {name}
                      </div>
                      <div className="mt-2 flex items-center justify-between font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        <span>
                          {lang === 'si' ? `සැසි ${doneCount}` : `${doneCount} blocks done`}
                        </span>
                        <span>
                          {(doneMin / 60).toFixed(1)}{t('common.hoursShort')}
                        </span>
                      </div>
                      {classEntries.length > 0 && (
                        <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {lang === 'si'
                            ? `සතිපතා පන්ති ${classEntries.length}`
                            : `${classEntries.length} weekly class${classEntries.length === 1 ? '' : 'es'} scheduled`}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      ) : (
        <>
          <MagicCard className="rounded-2xl p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  <BlurText text={`${t('syllabus.title')} (${db.routineBlueprint?.paperGoal || 120})`} />
                </h2>
                <p className="muted-xs mt-1">
                  {t('syllabus.subtitle')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                {(() => {
                  const yrs = getConfiguredPaperYears(db);
                  const curStart = yrs[yrs.length - 1] ?? 2015;
                  const curEnd = yrs[0] ?? 2026;
                  return (
                    <>
                      <span>
                        {curStart > 1970 ? t('syllabus.range2015_2025') : `${curStart}–${curEnd}`} ·
                      </span>
                      {onUpdatePaperYears && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdatePaperYears(curStart <= 1970 ? 2015 : 1970, Math.max(2026, curEnd))
                          }
                          className="glass-subtle rounded-lg border border-transparent px-2 py-0.5 text-[11px] font-medium transition-all duration-200 hover:border-[var(--accent-primary)] whitespace-nowrap"
                          title={t('syllabus.paperRange')}
                        >
                          {curStart <= 1970
                            ? `${t('syllabus.range1970_2025')} ✓`
                            : `+ ${t('syllabus.range1970_2015')}`}
                        </button>
                      )}
                    </>
                  );
                })()}
                <span>
                  {t('planner.focusTheory')}: <NumberTicker value={totalTheoryDone} />/{scopedUnits.length} · {t('syllabus.mastered')}: <NumberTicker value={totalMastered} />/{scopedUnits.length}
                </span>
              </div>
            </div>

            {/* Subject Comparison Chart */}
            <div className="glass-subtle mt-4 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {t('syllabus.overallMastery')}
                </span>
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" />
                    {t('planner.focusTheory')} %
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
                    {t('marks.average')} %
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                    {t('syllabus.mastered')}
                  </span>
                </div>
              </div>

              {(() => {
                const denom = Math.max(1, scopedUnits.length);
                const totalTheoryPct = Math.round((totalTheoryDone / denom) * 100);
                const totalMasteredPct = Math.round((totalMastered / denom) * 100);
                const avgSum = chartGroups.reduce((s, g) => s + g.avgPct, 0);
                const totalAvgPct =
                  chartGroups.length > 0 ? Math.round(avgSum / chartGroups.length) : 0;
                return (
                  <div className="grid grid-cols-1 gap-3 border-b border-slate-200/60 pb-3 dark:border-white/10 sm:grid-cols-3">
                    <div className="flex items-center gap-3 rounded-lg bg-slate-900/[0.04] px-3 py-2 dark:bg-white/[0.04]">
                      <AnimatedCircularProgressBar
                        value={totalTheoryPct}
                        size={42}
                        strokeWidth={9}
                        gaugePrimaryColor="#2563eb"
                        className="shrink-0 text-slate-900 dark:text-slate-100"
                      />
                      <div className="min-w-0">
                        <div className="muted-2xs">
                          {t('syllabus.theoryDone')}
                        </div>
                        <div className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                          {totalTheoryDone}/{scopedUnits.length}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-lg bg-slate-900/[0.04] px-3 py-2 dark:bg-white/[0.04]">
                      <AnimatedCircularProgressBar
                        value={totalAvgPct}
                        size={42}
                        strokeWidth={9}
                        gaugePrimaryColor="#f59e0b"
                        className="shrink-0 text-slate-900 dark:text-slate-100"
                      />
                      <div className="min-w-0">
                        <div className="muted-2xs">
                          {t('marks.average')}
                        </div>
                        <div className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                          {totalAvgPct}%
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-lg bg-slate-900/[0.04] px-3 py-2 dark:bg-white/[0.04]">
                      <AnimatedCircularProgressBar
                        value={totalMasteredPct}
                        size={42}
                        strokeWidth={9}
                        gaugePrimaryColor="#10b981"
                        className="shrink-0 text-slate-900 dark:text-slate-100"
                      />
                      <div className="min-w-0">
                        <div className="muted-2xs">
                          {t('syllabus.mastered')}
                        </div>
                        <div className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                          {totalMastered}/{scopedUnits.length}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {chartGroups.map((g) => (
                  <div key={g.label} className="space-y-1.5">
                    <div className="flex h-24 items-end gap-1.5 border-b border-slate-200 pb-1 dark:border-slate-800">
                      <div className="flex flex-1 flex-col items-center justify-end h-full">
                        <span className="font-mono text-[10px] tabular-nums text-slate-500">
                          {g.theoryPct}%
                        </span>
                        <div
                          className="w-full rounded-t bg-blue-600 transition-all"
                          style={{ height: `${Math.max(4, g.theoryPct * 0.78)}%` }}
                        />
                      </div>
                      <div className="flex flex-1 flex-col items-center justify-end h-full">
                        <span className="font-mono text-[10px] tabular-nums text-slate-500">
                          {g.avgPct}%
                        </span>
                        <div
                          className="w-full rounded-t bg-amber-500 transition-all"
                          style={{ height: `${Math.max(4, g.avgPct * 0.78)}%` }}
                        />
                      </div>
                      <div className="flex flex-1 flex-col items-center justify-end h-full">
                        <span className="font-mono text-[10px] tabular-nums text-slate-500">
                          {g.masteredPct}%
                        </span>
                        <div
                          className="w-full rounded-t bg-emerald-500 transition-all"
                          style={{ height: `${Math.max(4, g.masteredPct * 0.78)}%` }}
                        />
                      </div>
                    </div>
                    <div className="text-center text-xs font-medium text-slate-700 dark:text-slate-300">
                      {g.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center">
              <div className="glass-subtle flex flex-wrap items-center gap-1 rounded-xl p-1">
                {filterButtons.map(([k, label]) => {
                  const active = effectiveFilter === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setFilter(k)}
                      className={`relative rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus:outline-none ${
                        active
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="syllabus-filter-pill"
                          className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-white/15"
                        />
                      )}
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="relative flex-1 min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('syllabus.searchPlaceholder')}
                  className="w-full rounded-xl border border-slate-300/70 bg-white/80 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </div>

              <div className="glass-subtle inline-flex items-center gap-1 rounded-xl p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setSortMode(sortMode === 'roi' ? 'order' : 'roi')}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    sortMode === 'roi'
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {lang === 'si' ? 'ලකුණු ROI පිළිවෙල' : 'Mark ROI Sort'}
                </button>
                <span className="h-4 w-px bg-slate-200/70 dark:bg-white/10" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus:outline-none ${
                    viewMode === 'list'
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {viewMode === 'list' && (
                    <motion.span
                      layoutId="syllabus-view-pill"
                      className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-white/15"
                    />
                  )}
                  <List className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{lang === 'si' ? 'ලැයිස්තුව' : 'List'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('graph')}
                  className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus:outline-none ${
                    viewMode === 'graph'
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {viewMode === 'graph' && (
                    <motion.span
                      layoutId="syllabus-view-pill"
                      className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-white/15"
                    />
                  )}
                  <GitFork className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{lang === 'si' ? 'ප්‍රස්තාරය' : 'Graph'}</span>
                </button>
              </div>
            </div>
          </MagicCard>

          {viewMode === 'graph' ? (
            (() => {
              const graphSubjects = activeSubjects.filter((s) => scopedSubjectSet.has(s));
              const effSubj = graphSubjects.includes(graphSubj)
                ? graphSubj
                : graphSubjects[0] || activeSubjects[0] || 'physics';
              const dag = buildSyllabusPrerequisiteGraph(
                scopedUnits,
                db.theoryUnits || {},
                db.units || {},
                effSubj
              );

              const cols = 3;
              const cardW = 248;
              const cardH = 74;
              const gapX = 44;
              const gapY = 44;
              const padX = 24;
              const padY = 24;
              const totalRows = Math.max(1, Math.ceil(dag.nodes.length / cols));
              const svgW = padX * 2 + cols * cardW + (cols - 1) * gapX;
              const svgH = padY * 2 + totalRows * cardH + (totalRows - 1) * gapY;

              const nodeBoxes = dag.nodes.map((n, idx) => {
                const row = Math.floor(idx / cols);
                const rawCol = idx % cols;
                const col = row % 2 === 1 ? cols - 1 - rawCol : rawCol;
                const x = padX + col * (cardW + gapX);
                const y = padY + row * (cardH + gapY);
                return {
                  node: n,
                  idx,
                  row,
                  col,
                  x,
                  y,
                  cx: x + cardW / 2,
                  cy: y + cardH / 2,
                };
              });
              const boxById = new Map(nodeBoxes.map((b) => [b.node.id, b]));

              return (
                <section className="glass-panel panel-card">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <GitFork className="accent-text h-4 w-4 shrink-0" />
                        <span>
                          {lang === 'si' ? 'අධ්‍යයන අනුපිළිවෙල' : 'Study Order Chain'}
                        </span>
                      </div>
                      <p className="muted-xs">
                        {lang === 'si'
                          ? 'සිද්ධාන්ත තත්ත්වය මාරු කිරීමට ඕනෑම ඒකකයක් ක්ලික් කරන්න'
                          : 'Click any unit node to toggle Theory completion'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-xs border border-emerald-500 bg-emerald-500/25" />
                          <span>{lang === 'si' ? 'සම්පූර්ණයි' : 'Done'}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-xs border border-amber-500 bg-amber-500/25" />
                          <span>{lang === 'si' ? 'මූලික මඟ' : 'Focus Path'}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-xs border border-slate-400/50 bg-slate-500/15" />
                          <span>{lang === 'si' ? 'ඉතිරි' : 'Remaining'}</span>
                        </span>
                      </div>

                      <div className="glass-subtle inline-flex flex-wrap gap-1 rounded-xl p-1 text-xs">
                        {graphSubjects.map((s) => {
                          const active = effSubj === s;
                          return (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setGraphSubj(s)}
                              className={`relative rounded-lg px-2.5 py-1 font-medium whitespace-nowrap transition-colors focus:outline-none ${
                                active
                                  ? 'text-slate-900 dark:text-white'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="syllabus-graph-subj-pill"
                                  className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-white/15"
                                />
                              )}
                              <span className="relative z-10">
                                {getSubjectLabelI18n(s, lang, getSubjectDisplayName(s, db))}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {dag.nodes.length === 0 ? (
                    <div className="glass-subtle rounded-xl p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'si'
                        ? 'මෙම විෂය සඳහා ඒකක තවම එක් කර නැත.'
                        : 'No syllabus units loaded for this subject yet.'}
                    </div>
                  ) : (
                    <div className="glass-subtle overflow-x-auto rounded-xl p-3 sm:p-4">
                      <svg
                        viewBox={`0 0 ${svgW} ${svgH}`}
                        className="mx-auto w-full min-w-[640px] max-w-[920px] h-auto select-none"
                      >
                        <defs>
                          <marker
                            id="dag-arrow-muted"
                            markerWidth="7"
                            markerHeight="7"
                            refX="6"
                            refY="3.5"
                            orient="auto"
                          >
                            <path d="M0,0.5 L6.5,3.5 L0,6.5 z" fill="rgba(148,163,184,0.55)" />
                          </marker>
                          <marker
                            id="dag-arrow-crit"
                            markerWidth="7"
                            markerHeight="7"
                            refX="6"
                            refY="3.5"
                            orient="auto"
                          >
                            <path d="M0,0.5 L6.5,3.5 L0,6.5 z" fill="#f59e0b" />
                          </marker>
                        </defs>

                        {/* Connector Paths routed strictly through inter-card gutters */}
                        {dag.edges.map((e, i) => {
                          const from = boxById.get(e.from);
                          const to = boxById.get(e.to);
                          if (!from || !to) return null;

                          const isDirectNext = to.idx - from.idx === 1;
                          let d = '';

                          if (isDirectNext) {
                            if (from.row === to.row) {
                              const goingRight = to.col > from.col;
                              const x1 = goingRight ? from.x + cardW : from.x;
                              const x2 = goingRight ? to.x - 3 : to.x + cardW + 3;
                              d = `M ${x1} ${from.cy} L ${x2} ${to.cy}`;
                            } else {
                              d = `M ${from.cx} ${from.y + cardH} L ${to.cx} ${to.y - 3}`;
                            }
                          } else {
                            // Non-adjacent skip edge routed neatly above or in row gutter
                            if (from.row === to.row) {
                              const arcY = from.y - 14;
                              d = `M ${from.cx} ${from.y} Q ${(from.cx + to.cx) / 2} ${arcY} ${to.cx} ${to.y - 3}`;
                            } else {
                              const laneY = from.y + cardH + gapY * 0.5;
                              d = `M ${from.cx} ${from.y + cardH} L ${from.cx} ${laneY} L ${to.cx} ${laneY} L ${to.cx} ${to.y - 3}`;
                            }
                          }

                          return (
                            <path
                              key={`${e.from}-${e.to}-${i}`}
                              d={d}
                              fill="none"
                              stroke={e.onCriticalPath ? '#f59e0b' : 'rgba(148,163,184,0.45)'}
                              strokeWidth={isDirectNext ? (e.onCriticalPath ? 2 : 1.5) : 1.25}
                              strokeDasharray={isDirectNext ? undefined : '4 4'}
                              strokeOpacity={isDirectNext ? (e.onCriticalPath ? 0.92 : 0.7) : 0.42}
                              markerEnd={
                                e.onCriticalPath ? 'url(#dag-arrow-crit)' : 'url(#dag-arrow-muted)'
                              }
                            />
                          );
                        })}

                        {/* Unit Node Cards */}
                        {nodeBoxes.map(({ node: n, idx, x, y }) => {
                          const fullTitle = translateUnitTitle(n.id, lang, n.title);
                          const lines = wrapGraphTitle(fullTitle, 26, 2);
                          const fillClass = n.done
                            ? 'fill-emerald-500/15'
                            : n.onCriticalPath
                              ? 'fill-amber-500/12'
                              : 'fill-white/80 dark:fill-slate-900/55';
                          const stroke = n.done
                            ? '#10b981'
                            : n.onCriticalPath
                              ? '#f59e0b'
                              : 'rgba(148, 163, 184, 0.4)';
                          const codeClass = n.done
                            ? 'fill-emerald-600 dark:fill-emerald-400'
                            : n.onCriticalPath
                              ? 'fill-amber-600 dark:fill-amber-400'
                              : 'fill-slate-700 dark:fill-slate-300';

                          return (
                            <g
                              key={n.id}
                              transform={`translate(${x}, ${y})`}
                              onClick={() => onToggleTheory(n.id)}
                              className="cursor-pointer transition-opacity hover:opacity-90"
                            >
                              <title>{`${translateUnitCode(n.code, lang)} — ${fullTitle}`}</title>
                              <rect
                                width={cardW}
                                height={cardH}
                                rx={12}
                                className={fillClass}
                                stroke={stroke}
                                strokeWidth={n.onCriticalPath || n.done ? 1.5 : 1}
                              />
                              <text
                                x={14}
                                y={22}
                                fontSize={11}
                                fontWeight="700"
                                className={codeClass}
                              >
                                {`${String(idx + 1).padStart(2, '0')} · ${translateUnitCode(n.code, lang)}`}
                              </text>
                              <text
                                x={cardW - 14}
                                y={22}
                                textAnchor="end"
                                fontSize={10}
                                fontWeight="600"
                                className={
                                  n.done
                                    ? 'fill-emerald-600 dark:fill-emerald-400'
                                    : n.onCriticalPath
                                      ? 'fill-amber-600 dark:fill-amber-400'
                                      : 'fill-slate-500 dark:fill-slate-400'
                                }
                              >
                                {n.done
                                  ? lang === 'si' ? 'අවසන්' : 'Done'
                                  : n.onCriticalPath
                                    ? lang === 'si' ? 'මූලික' : 'Focus'
                                    : lang === 'si' ? 'ඉතිරි' : 'Next'}
                              </text>
                              {lines.map((line, li) => (
                                <text
                                  key={li}
                                  x={14}
                                  y={42 + li * 15}
                                  fontSize={11.5}
                                  fontWeight="500"
                                  className="fill-slate-800 dark:fill-slate-200"
                                >
                                  {line}
                                </text>
                              ))}
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  )}
                </section>
              );
            })()
          ) : filteredUnits.length === 0 ? (
            <div className="glass-panel rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {lang === 'si' ? 'මෙම පෙරහනට ගැලපෙන ඒකක හමු නොවීය.' : 'No syllabus units match this filter.'}
            </div>
          ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredUnits.map((u) => {
            const theoryDone = Boolean(db.theoryUnits?.[u.id]);
            const stats = calcUnitStats(db, u.id);
            const isExpanded = expandedUnitId === u.id;
            const checkedLessons = u.levels.filter(
              (lv) => db.lessonChecks?.[`${u.id}:${lv.level}`]
            ).length;

            return (
              <SpotlightCard
                key={u.id}
                spotlightColor={stats.mastered ? 'rgba(16, 185, 129, 0.14)' : 'rgba(59, 130, 246, 0.12)'}
                className={`rounded-2xl p-4 ${
                  stats.mastered
                    ? 'border-emerald-500/45'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {translateUnitCode(u.code, lang)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {u.periods} {t('syllabus.periods')}
                      </span>
                      {typeof u.paperWeightMarks === 'number' && u.paperWeightMarks > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                            {lang === 'si' ? `ලකුණු ${u.paperWeightMarks}` : `${u.paperWeightMarks} marks`}
                          </span>
                        </>
                      )}
                      {u.isPractical && (
                        <span className="rounded border border-cyan-500/35 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                          {lang === 'si' ? 'ප්‍රායෝගික / Lab' : 'Lab / Practical'}
                        </span>
                      )}
                      {u.examRole === 'compulsory_core' && (
                        <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          {lang === 'si' ? 'අනිවාර්ය Core' : 'Compulsory Core'}
                        </span>
                      )}
                      {u.examRole === 'essay_choice' && onToggleEssayUnit && (
                        <button
                          type="button"
                          onClick={() => onToggleEssayUnit(u.id)}
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                            db.selectedEssayUnitIds?.includes(u.id)
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] accent-text'
                              : 'border-slate-300/60 text-slate-600 hover:border-[var(--accent-primary)] dark:border-white/15 dark:text-slate-300'
                          }`}
                        >
                          {db.selectedEssayUnitIds?.includes(u.id)
                            ? lang === 'si' ? 'රචනා තේරීම ✓' : 'Essay Pick ✓'
                            : lang === 'si' ? '+ රචනා තේරීම' : '+ Essay Choice'}
                        </button>
                      )}
                      {u.part && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">
                            {getSubjectLabelI18n(u.part, lang, u.part)}
                          </span>
                        </>
                      )}
                      {stats.mastered && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {t('syllabus.mastered')}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {translateUnitTitle(u.id, lang, u.title)}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleTheory(u.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                      theoryDone
                        ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                        : 'border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {theoryDone ? t('syllabus.theoryDone') : t('marks.markTheory')}
                  </button>
                </div>

                {/* Marks Summary Row */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800/70">
                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    <span>{t('syllabus.mcq')}: {stats.mcqPct !== null ? `${stats.mcqPct.toFixed(0)}%` : '—'}</span>
                    <span>{t('syllabus.structured')}: {stats.strPct !== null ? `${stats.strPct.toFixed(0)}%` : '—'}</span>
                    <span>{t('syllabus.essay')}: {stats.essPct !== null ? `${stats.essPct.toFixed(0)}%` : '—'}</span>
                  </div>

                  <div className="row-wrap">
                    <button
                      type="button"
                      onClick={() => setExpandedUnitId(isExpanded ? null : u.id)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      <BookOpen className="h-3 w-3" />
                      {t('syllabus.lessons')} ({checkedLessons}/{u.levels.length})
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenMarksModal(u)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <FileSpreadsheet className="h-3 w-3" />
                      {t('syllabus.unitMarks')}
                    </button>
                  </div>
                </div>

                {/* Expandable NIE 2017 Competency Lessons */}
                {isExpanded && (
                  <div className="mt-3 space-y-2 border-t border-slate-200/60 pt-3 dark:border-white/10">
                    {u.levels.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        {lang === 'si' ? 'උප පාඩම් ලැයිස්තුගත කර නැත.' : 'No sub-lessons listed.'}
                      </p>
                    ) : (
                      u.levels.map((lv) => {
                        const checked = Boolean(db.lessonChecks?.[`${u.id}:${lv.level}`]);
                        return (
                          <div
                            key={lv.level}
                            className="border-b border-slate-200/50 py-2 last:border-b-0 dark:border-white/10"
                          >
                            <button
                              type="button"
                              onClick={() => onToggleLessonCheck(u.id, lv.level)}
                              className="flex w-full items-start gap-2 text-left"
                            >
                              {checked ? (
                                <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                                  <span className="accent-text font-mono">
                                    {lv.level}
                                  </span>{' '}
                                  {lv.lesson}
                                  {lv.periods ? (
                                    <span className="ml-1.5 font-mono text-slate-400">
                                      ({lv.periods})
                                    </span>
                                  ) : null}
                                </div>
                                {lv.topics.length > 0 && (
                                  <div className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                                    {lv.topics.slice(0, 6).join(' · ')}
                                    {lv.topics.length > 6
                                      ? lang === 'si'
                                        ? ` (+${lv.topics.length - 6} තව)`
                                        : ` (+${lv.topics.length - 6} more)`
                                      : ''}
                                  </div>
                                )}
                              </div>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </SpotlightCard>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Body Training & Physical Conditioning Section */}
      {trainingEnabled &&
        (customBody && customBody.style !== 'vtaper_calisthenics'
          ? customBody.exercises.length > 0
          : plan.vtaper.length > 0) && (
        <section className="glass-panel rounded-2xl p-5">
          {customBody && customBody.style !== 'vtaper_calisthenics' ? (
            <>
              <div className="row-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {customBody.title
                    ? translateBlockTitle(customBody.title, { cat: 'vtaper' }, lang)
                    : t('cat.vtaper')}
                </h3>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {customBody.durationMin}{t('common.minutesShort')} · {customBody.days.length}{' '}
                  {lang === 'si' ? 'දින/සතියට' : 'days/week'}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                {customBody.exercises.map((rawEx, i) => {
                  const ex = translateExercise(rawEx, lang);
                  return (
                    <div key={i} className="glass-subtle rounded-xl p-3.5">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {ex.name}
                      </div>
                      <div className="accent-text mt-1 font-mono text-xs font-medium">
                        {ex.prescription}
                      </div>
                      {ex.cue && (
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {ex.cue}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'si'
                  ? 'ශරීර පුහුණු අදියර 4 ප්‍රගති සැලසුම'
                  : 'Body Conditioning 4-Stage Progression'}
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                {plan.vtaper.map((rawSt) => {
                  const st = translateTrainingStage(rawSt, lang);
                  return (
                    <div
                      key={st.stage}
                      className="glass-subtle rounded-xl p-3.5"
                    >
                      <div className="accent-text font-mono text-xs font-semibold">
                        {lang === 'si' ? `අදියර ${st.stage}` : `Stage ${st.stage}`}
                      </div>
                      <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {st.short}
                      </div>
                      <ul className="mt-2 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {st.exercises.map((ex, i) => (
                          <li key={i}>• {ex.prescription}</li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
};
