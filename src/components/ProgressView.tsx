import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  AnimationLevel,
  PaperClassEntry,
  PaperClassGroup,
  PlanConfig,
  TermTestRecord,
  WorklogDB,
} from '../types.ts';
import { addDays, formatDurationSec, getTodayKey } from '../lib/time.ts';
import { clamp } from '../lib/math.ts';
import {
  canonicalizeSubjectName,
  getActiveExamSubjects,
  getAllActiveSubjects,
  getCanonicalSubjectOptions,
} from '../lib/examPrep.ts';
import {
  computeWeightPlateauDiagnostic,
  getSubjectDisplayName,
  normalizeSubjectId,
} from '../lib/studyEngine.ts';
import { calcUnitStats, computeStats, getBlockEffectiveSec, isPaperBlock } from '../lib/xp.ts';
import { getRankLabelI18n, getSubjectLabelI18n, type Language } from '../lib/i18n.ts';
import { saveTextExport } from '../lib/storageApi.ts';
import { readSessionJSON, writeSessionJSON } from '../lib/safeStorage.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { AnimatedCircularProgressBar, MagicCard, NumberTicker } from './magicui.tsx';
import { BlurText } from './reactbits.tsx';
import { AppSelect } from './ui.tsx';

interface ProgressViewProps {
  db: WorklogDB;
  plan: PlanConfig;
  animations?: AnimationLevel;
  onJumpToDate: (d: string) => void;
  onImportJson: (data: Partial<WorklogDB>) => void;
  onResetSeed: () => void;
  onAddPaperClass: (group: Omit<PaperClassGroup, 'id' | 'entries'>) => void;
  onDeletePaperClass: (classId: string) => void;
  onAddPaperClassEntry: (classId: string, entry: Omit<PaperClassEntry, 'id'>) => void;
  onDeletePaperClassEntry: (classId: string, entryId: string) => void;
  onUpdateTermTest: (term: 1 | 2 | 3 | 4 | 5 | 6, patch: Partial<TermTestRecord>) => void;
  onUpdatePaperYears?: (startYear: number, endYear: number) => void;
  onAddWeightLog?: (date: string, kg: number) => void;
  onImportError?: (message: string) => void;
}

function getAlGrade(pct: number): string {
  if (pct >= 75) return 'A';
  if (pct >= 65) return 'B';
  if (pct >= 55) return 'C';
  if (pct >= 35) return 'S';
  return 'F';
}

function subjDisplayName(cls: PaperClassGroup, lang: Language): string {
  if (cls.subject === 'maths') return getSubjectLabelI18n('maths', lang);
  if (cls.subject === 'physics') return getSubjectLabelI18n('physics', lang);
  if (cls.subject === 'chemistry') return getSubjectLabelI18n('chemistry', lang);
  const canon = canonicalizeSubjectName(cls.customSubject);
  return canon ? getSubjectLabelI18n(canon, lang, canon) : getSubjectLabelI18n('general', lang);
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  db,
  plan,
  animations = 'smooth',
  onJumpToDate,
  onImportJson,
  onResetSeed,
  onAddPaperClass,
  onDeletePaperClass,
  onAddPaperClassEntry,
  onDeletePaperClassEntry,
  onUpdateTermTest,
  onUpdatePaperYears,
  onAddWeightLog,
  onImportError,
}) => {
  const { lang, t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const today = getTodayKey();
  const stats = computeStats(db, plan);
  const isReduced = animations === 'reduced';
  const subjectOptions = useMemo(() => getCanonicalSubjectOptions(db, plan, false), [db, plan]);

  const paperClasses = db.paperClasses || [];
  const termTests = db.termTests || [];

  const initialProgressUi = useMemo(
    () =>
      readSessionJSON<{ activeClassId?: string; activeTermNum?: 1 | 2 | 3 | 4 | 5 | 6 }>(
        'tantra_progress_ui_v1',
        {}
      ),
    []
  );
  const [activeClassId, setActiveClassId] = useState<string>(
    () => initialProgressUi.activeClassId || paperClasses[0]?.id || 'pc_maths'
  );
  const [showNewClassForm, setShowNewClassForm] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newClassSubjectLabel, setNewClassSubjectLabel] = useState<string>(subjectOptions[0] || 'Maths');

  // Paper class entry form
  const activeClass =
    paperClasses.find((c) => c.id === activeClassId) || paperClasses[0] || null;
  const [paperName, setPaperName] = useState('');
  const [paperDate, setPaperDate] = useState(today);
  const [paperGot, setPaperGot] = useState<number>(75);
  const [paperTotal, setPaperTotal] = useState<number>(100);
  const [showSectionBreakdown, setShowSectionBreakdown] = useState(false);
  const [mcqGot, setMcqGot] = useState<number>(0);
  const [mcqTotal, setMcqTotal] = useState<number>(50);
  const [strGot, setStrGot] = useState<number>(0);
  const [strTotal, setStrTotal] = useState<number>(40);
  const [essGot, setEssGot] = useState<number>(0);
  const [essTotal, setEssTotal] = useState<number>(60);
  const [paperNotes, setPaperNotes] = useState('');

  // Term test active tab & custom subject adder
  const [activeTermNum, setActiveTermNum] = useState<1 | 2 | 3 | 4 | 5 | 6>(() => {
    const t = initialProgressUi.activeTermNum;
    return t && t >= 1 && t <= 6 ? t : 1;
  });
  useEffect(() => {
    writeSessionJSON('tantra_progress_ui_v1', { activeClassId, activeTermNum });
  }, [activeClassId, activeTermNum]);
  const [newTermSubjName, setNewTermSubjName] = useState('');
  const [newTermSubjGot, setNewTermSubjGot] = useState(70);
  const [newTermSubjTotal, setNewTermSubjTotal] = useState(100);

  const weightDiag = useMemo(() => computeWeightPlateauDiagnostic(db, today), [db, today]);
  const [weightDateInput, setWeightDateInput] = useState(today);
  const [weightInput, setWeightInput] = useState<string>(() =>
    weightDiag.latestWeightKg !== null ? String(weightDiag.latestWeightKg) : '68'
  );

  // Build 14-day window ending today
  const chartDays = Array.from({ length: 14 }, (_, idx) => {
    const dk = addDays(today, idx - 13);
    const day = db.days[dk];
    const blocks = day ? [...(day.class || []), ...(day.home || [])] : [];
    const studySec = blocks
      .filter((b) => b.status === 'completed' || b.status === 'running' || b.status === 'paused')
      .filter((b) => b.cat !== 'vtaper')
      .reduce((acc, b) => acc + getBlockEffectiveSec(b), 0);
    const papers =
      blocks.filter(
        (b) => b.status === 'completed' && isPaperBlock(b, plan)
      ).length + (day?.extraFullPapers || 0);

    return {
      date: dk,
      label: dk.slice(5),
      hours: Number((studySec / 3600).toFixed(1)),
      papers,
    };
  });

  const maxHours = Math.max(4, ...chartDays.map((d) => d.hours));

  const activeExamSubjects = getActiveExamSubjects(db, plan);
  const allActiveSubjects = getAllActiveSubjects(db, plan);
  const mathsPart = db.academicProfile?.mathsPart || 'all';
  const unitBackedSubjects = activeExamSubjects.filter((subj) =>
    plan.units.some((u) => {
      const norm = normalizeSubjectId(u.subject);
      if (norm !== subj) return false;
      if (subj === 'maths' && mathsPart !== 'all' && u.part !== mathsPart) return false;
      return true;
    })
  );
  const unitBackedSet = new Set(unitBackedSubjects);
  const nieSubjectRows = unitBackedSubjects.map((subj) => {
    const units = plan.units.filter((u) => {
      if (normalizeSubjectId(u.subject) !== subj) return false;
      if (subj === 'maths' && mathsPart !== 'all' && u.part !== mathsPart) return false;
      return true;
    });
    const theoryDone = units.filter((u) => db.theoryUnits?.[u.id]).length;
    const mastered = units.filter((u) => calcUnitStats(db, u.id).mastered).length;
    const displayName = getSubjectDisplayName(subj, db);
    return {
      isNie: true as const,
      subject:
        subj === 'maths'
          ? mathsPart === 'pure'
            ? t('subj.pure')
            : mathsPart === 'applied'
              ? t('subj.applied')
              : t('subj.maths')
          : getSubjectLabelI18n(subj, lang, displayName),
      total: units.length,
      theoryDone,
      mastered,
      loggedBlocks: 0,
      loggedHours: 0,
    };
  });
  const nonNieSubjectRows = allActiveSubjects
    .filter((s) => !unitBackedSet.has(normalizeSubjectId(s)))
    .map((subj) => {
      const displayName = getSubjectDisplayName(subj, db);
      let loggedBlocks = 0;
      let loggedSec = 0;
      for (const dk of Object.keys(db.days || {})) {
        const d = db.days[dk];
        for (const b of d[d.track] || []) {
          if (b.status !== 'completed') continue;
          const matches =
            (b.customSubject && b.customSubject.toLowerCase() === displayName.toLowerCase()) ||
            b.title.toLowerCase().includes(displayName.toLowerCase());
          if (matches) {
            loggedBlocks++;
            loggedSec += getBlockEffectiveSec(b);
          }
        }
      }
      return {
        isNie: false as const,
        subject: getSubjectLabelI18n(subj, lang, displayName),
        total: 0,
        theoryDone: 0,
        mastered: 0,
        loggedBlocks,
        loggedHours: Number((loggedSec / 3600).toFixed(1)),
      };
    });
  const subjectRows = [...nieSubjectRows, ...nonNieSubjectRows];

  const levelTag =
    lang === 'si'
      ? db.academicProfile?.educationLevel === 'ol'
        ? 'සා/පෙළ'
        : db.academicProfile?.educationLevel === 'university'
          ? 'විශ්වවිද්‍යාල'
          : db.academicProfile?.educationLevel === 'phd'
            ? 'පර්යේෂණ'
            : db.academicProfile?.educationLevel === 'custom'
              ? 'සැලසුම'
              : 'උ/පෙළ'
      : db.academicProfile?.educationLevel === 'ol'
        ? 'O/L'
        : db.academicProfile?.educationLevel === 'university'
          ? 'Semester'
          : db.academicProfile?.educationLevel === 'phd'
            ? 'Research'
            : db.academicProfile?.educationLevel === 'custom'
              ? 'Plan'
              : 'A/L';

  const historyDates = Object.keys(db.days || {}).sort().reverse();

  const activeClassStats = useMemo(() => {
    const entries = activeClass?.entries || [];
    if (entries.length === 0) return { count: 0, avgPct: null as number | null, bestPct: null as number | null };
    const pcts = entries.map((e) => (e.total > 0 ? Math.min(100, (e.got / e.total) * 100) : 0));
    const avgPct = Number((pcts.reduce((a, b) => a + b, 0) / pcts.length).toFixed(1));
    const bestPct = Number(Math.max(...pcts).toFixed(1));
    return { count: entries.length, avgPct, bestPct };
  }, [activeClass]);

  const activeTerm: TermTestRecord =
    termTests.find((tRec) => tRec.term === activeTermNum) || {
      term: activeTermNum,
      label: `${t('common.term')} ${activeTermNum}`,
      customSubjects: [],
    };

  const handleExportJson = () => {
    void saveTextExport({
      filename: `tantra-nous-db-${today}.json`,
      content: JSON.stringify(db, null, 2),
      mimeType: 'application/json',
      filterName: 'Tantra Nous Database JSON',
      extensions: ['json'],
    });
  };

  const handleExportCsv = () => {
    const rows = ['Date,Track,StudyHours,Papers,Questions,Notes'];
    for (const dk of historyDates) {
      const day = db.days[dk];
      const blocks = day[day.track] || [];
      const sec = blocks
        .filter((b) => b.status === 'completed' && b.cat !== 'vtaper')
        .reduce((acc, b) => acc + getBlockEffectiveSec(b), 0);
      const papers =
        blocks.filter((b) => b.status === 'completed' && plan.categories[b.cat]?.isPaper).length +
        (day.extraFullPapers || 0);
      const safeNotes = `"${String(day.notes || '').replace(/"/g, '""')}"`;
      rows.push(`${dk},${day.track},${(sec / 3600).toFixed(2)},${papers},${day.questionsDone || 0},${safeNotes}`);
    }
    void saveTextExport({
      filename: `tantra-nous-history-${today}.csv`,
      content: rows.join('\n'),
      mimeType: 'text/csv',
      filterName: 'CSV History',
      extensions: ['csv'],
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        onImportJson(parsed);
      } catch (err) {
        console.warn('[ProgressView] Failed to parse imported JSON file:', err);
        onImportError?.(
          lang === 'si'
            ? 'වලංගු JSON ගොනුවක් කියවීමට නොහැකි විය.'
            : 'Invalid JSON file — unable to import workspace data.'
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCreateClass = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newClassName.trim();
    if (!name) return;
    const canon = canonicalizeSubjectName(newClassSubjectLabel, db);
    const low = canon.toLowerCase();
    const mappedSubject: PaperClassGroup['subject'] =
      low === 'maths'
        ? 'maths'
        : low === 'physics'
          ? 'physics'
          : low === 'chemistry'
            ? 'chemistry'
            : 'custom';
    onAddPaperClass({
      name,
      subject: mappedSubject,
      customSubject: mappedSubject === 'custom' ? canon : undefined,
    });
    setNewClassName('');
    setShowNewClassForm(false);
  };

  const handleCreatePaperEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    const title =
      paperName.trim() ||
      (lang === 'si'
        ? `ප්‍රශ්න පත්‍රය #${(activeClass.entries?.length || 0) + 1}`
        : `Paper #${(activeClass.entries?.length || 0) + 1}`);
    const safeTotal = Math.max(1, Number(paperTotal) || 100);
    const safeGot = clamp(Number(paperGot) || 0, 0, safeTotal);
    onAddPaperClassEntry(activeClass.id, {
      paperName: title,
      date: paperDate || today,
      got: safeGot,
      total: safeTotal,
      ...(showSectionBreakdown
        ? {
            mcqGot: Math.max(0, Number(mcqGot) || 0),
            mcqTotal: Math.max(1, Number(mcqTotal) || 50),
            structuredGot: Math.max(0, Number(strGot) || 0),
            structuredTotal: Math.max(1, Number(strTotal) || 40),
            essayGot: Math.max(0, Number(essGot) || 0),
            essayTotal: Math.max(1, Number(essTotal) || 60),
          }
        : {}),
      notes: paperNotes.trim() || undefined,
    });
    setPaperName('');
    setPaperNotes('');
  };

  const handleAddCustomTermSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTerm) return;
    const name = newTermSubjName.trim();
    if (!name) return;
    const nextList = [
      ...(activeTerm.customSubjects || []),
      {
        id: `ts_${Date.now().toString(36)}`,
        name,
        got: Math.max(0, Number(newTermSubjGot) || 0),
        total: Math.max(1, Number(newTermSubjTotal) || 100),
      },
    ];
    onUpdateTermTest(activeTerm.term, { customSubjects: nextList });
    setNewTermSubjName('');
  };

  return (
    <div className="space-y-6">
      {/* 14-Day Study Volume Chart */}
      <MagicCard className="rounded-2xl p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5 min-w-0">
            <AnimatedCircularProgressBar
              value={stats.al}
              size={48}
              strokeWidth={9}
              className="shrink-0 text-slate-900 dark:text-slate-100"
            />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                <BlurText text={t('progress.title')} reducedMotion={isReduced} />
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {t('planner.logged')}: {formatDurationSec(stats.totalSec)} · {t('planner.papersLogged')}:{' '}
                  <NumberTicker value={stats.eqPapers} />/{stats.paperGoal} (
                  {(db.routineBlueprint?.paperYearStart ?? 2015) > 1970
                    ? t('progress.eraClassic')
                    : `${db.routineBlueprint?.paperYearStart ?? 1970}–${db.routineBlueprint?.paperYearEnd ?? 2026}`}
                  ) ·{' '}
                  {lang === 'si' ? 'මට්ටම' : 'Level'} {stats.level}/{stats.maxLevel} (
                  {getRankLabelI18n(stats.rank, lang)}) · {levelTag}{' '}
                  {db.routineBlueprint?.examYear || db.routineBlueprint?.targetExamDate?.slice(0, 4) || ''}
                </span>
                {onUpdatePaperYears && (
                  <button
                    type="button"
                    onClick={() => {
                      const curStart = db.routineBlueprint?.paperYearStart ?? 2015;
                      const curEnd = db.routineBlueprint?.paperYearEnd ?? 2026;
                      onUpdatePaperYears(curStart <= 1970 ? 2015 : 1970, Math.max(2026, curEnd));
                    }}
                    title={t('progress.eraSelector')}
                    className="glass-subtle rounded-lg border border-transparent px-2 py-0.5 font-mono text-[11px] font-medium transition-all duration-200 hover:border-[var(--accent-primary)] hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
                  >
                    {(db.routineBlueprint?.paperYearStart ?? 2015) <= 1970
                      ? `${t('progress.eraAll')} ✓`
                      : `+ ${t('progress.eraLegacy')}`}
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              title={t('omr.exportCsv')}
              aria-label={t('omr.exportCsv')}
              className="glass-subtle inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:brightness-110 dark:text-slate-200"
            >
              <FileSpreadsheet className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              title={t('progress.exportJson')}
              aria-label={t('progress.exportJson')}
              className="glass-subtle inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:brightness-110 dark:text-slate-200"
            >
              <Download className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title={t('progress.importJson')}
              aria-label={t('progress.importJson')}
              className="glass-subtle inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:brightness-110 dark:text-slate-200"
            >
              <Upload className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onResetSeed}
              title={lang === 'si' ? 'මූලික දත්ත යළි පූරණය කරන්න' : 'Reload Initial Workspace'}
              aria-label={lang === 'si' ? 'මූලික දත්ත යළි පූරණය කරන්න' : 'Reload Initial Workspace'}
              className="glass-subtle inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:brightness-110 dark:text-slate-200"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
        </div>

        <div className="mt-6 grid grid-cols-14 items-end gap-2 border-b border-slate-200 pb-3 pt-4 dark:border-slate-800" style={{ height: '190px' }}>
          {chartDays.map((d) => {
            const pct = Math.max(4, Math.round((d.hours / maxHours) * 100));
            return (
              <button
                key={d.date}
                type="button"
                onClick={() => onJumpToDate(d.date)}
                title={`${d.date}: ${d.hours}${t('common.hoursShort')}, ${d.papers}`}
                className="group flex h-full flex-col items-center justify-end gap-1.5"
              >
                <span className="font-mono text-[10px] tabular-nums text-slate-500 opacity-0 transition-opacity group-hover:opacity-100 dark:text-slate-400">
                  {d.hours}{t('common.hoursShort')}
                </span>
                <div
                  className={`w-full rounded-t transition-colors ${
                    d.date === today
                      ? 'bg-blue-600'
                      : d.hours > 0
                        ? 'bg-emerald-500/80 group-hover:bg-emerald-500'
                        : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                  style={{ height: `${pct}%` }}
                />
                <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                  {d.label}
                </span>
              </button>
            );
          })}
        </div>
      </MagicCard>

      {/* Paper Classes & Unlimited Paper Marks Ledger */}
      <MagicCard className="rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 pb-3 dark:border-white/10">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t('progress.paperClasses')} ({stats.paperClassCount})
            </h3>
            <p className="muted-xs mt-0.5">
              {t('progress.subtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewClassForm((v) => !v)}
            className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {lang === 'si' ? 'ප්‍රශ්න පත්‍ර පන්තියක් එක් කරන්න' : 'Add Paper Class'}
          </button>
        </div>

        <AnimatePresence>
          {showNewClassForm && (
            <motion.form
              initial={isReduced ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={isReduced ? undefined : { opacity: 0, height: 0 }}
              transition={{ duration: isReduced ? 0.01 : 0.16 }}
              onSubmit={handleCreateClass}
              className="mt-4 overflow-hidden"
            >
              <div className="glass-subtle rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {lang === 'si' ? 'නව ප්‍රශ්න පත්‍ර පන්තිය' : 'New Paper Class'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewClassForm(false)}
                    aria-label={t('common.close')}
                    className="glass-panel rounded-lg p-1 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 sm:items-end">
                  <label className="text-xs text-slate-600 dark:text-slate-300 sm:col-span-2">
                    {lang === 'si' ? 'පන්ති නාමය' : 'Class Name'}
                    <input
                      type="text"
                      required
                      value={newClassName}
                      onChange={(e) => setNewClassName(e.target.value)}
                      placeholder={lang === 'si' ? 'උදා: පුනරීක්ෂණ ප්‍රශ්න පත්‍ර පන්තිය' : 'e.g. Revision Paper Class'}
                      className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                    />
                  </label>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    <div className="mb-1">{t('common.subject')}</div>
                    <AppSelect
                      value={newClassSubjectLabel}
                      onValueChange={setNewClassSubjectLabel}
                      ariaLabel={t('common.subject')}
                      className="w-full"
                      options={subjectOptions.map((s) => ({
                        value: s,
                        label: getSubjectLabelI18n(s, lang, s),
                      }))}
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewClassForm(false)}
                      className="glass-panel rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="submit"
                      className="accent-btn rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      {t('common.create')}
                    </button>
                  </div>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Class Selector Tabs */}
        {paperClasses.length === 0 && !showNewClassForm ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300/60 p-6 text-center dark:border-white/15">
            <p className="muted-xs">
              {lang === 'si'
                ? 'තවම ප්‍රශ්න පත්‍ර පන්ති එක් කර නැත.'
                : 'No paper classes added yet.'}
            </p>
            <button
              type="button"
              onClick={() => setShowNewClassForm(true)}
              className="glass-subtle mt-2.5 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100"
            >
              <Plus className="h-3.5 w-3.5" />
              {lang === 'si' ? 'පළමු පන්තිය එක් කරන්න' : 'Add Your First Paper Class'}
            </button>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            {paperClasses.map((cls) => {
              const isSel = activeClass?.id === cls.id;
              const count = cls.entries?.length || 0;
              const avg =
                count > 0
                  ? Math.round(
                      cls.entries.reduce(
                        (s, e) => s + (e.total > 0 ? (e.got / e.total) * 100 : 0),
                        0
                      ) / count
                    )
                  : null;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => setActiveClassId(cls.id)}
                  className={`rounded-xl border px-3.5 py-2 text-left text-xs transition-all duration-200 ${
                    isSel
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 shadow-xs dark:text-white'
                      : 'glass-subtle border-transparent text-slate-700 hover:border-slate-300/60 hover:brightness-110 dark:text-slate-200 dark:hover:border-white/20'
                  }`}
                >
                  <div className="font-semibold">{cls.name}</div>
                  <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {subjDisplayName(cls, lang)} · {count}
                    {avg !== null ? ` · ${avg}%` : ''}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Active Paper Class Detail & Log Form */}
        {activeClass && (
          <div className="mt-4 space-y-4 border-t border-slate-200/60 pt-4 dark:border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <AnimatedCircularProgressBar
                  value={Math.round(activeClassStats.avgPct ?? 0)}
                  size={44}
                  strokeWidth={9}
                  className="shrink-0 text-slate-900 dark:text-slate-100"
                />
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {activeClass.name}
                  </span>{' '}
                  · {subjDisplayName(activeClass, lang)} ·{' '}
                  <span className="font-mono tabular-nums">
                    {activeClassStats.count} {t('planner.papersLogged')}
                    {activeClassStats.avgPct !== null ? ` · ${activeClassStats.avgPct}%` : ''}
                    {activeClassStats.bestPct !== null
                      ? ` · ${lang === 'si' ? 'ඉහළම' : 'Best'} ${activeClassStats.bestPct}%`
                      : ''}
                  </span>
                </div>
              </div>
              {paperClasses.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeletePaperClass(activeClass.id)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t('common.remove')}
                </button>
              )}
            </div>

            <form
              onSubmit={handleCreatePaperEntry}
              className="glass-subtle subcard-pad"
            >
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 sm:items-end">
                <label className="col-span-2 text-xs text-slate-600 dark:text-slate-300">
                  {t('common.title')}
                  <input
                    type="text"
                    value={paperName}
                    onChange={(e) => setPaperName(e.target.value)}
                    placeholder={
                      lang === 'si'
                        ? `ප්‍රශ්න පත්‍රය #${(activeClass.entries?.length || 0) + 1}`
                        : `Paper #${(activeClass.entries?.length || 0) + 1}`
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                </label>
                <label className="text-xs text-slate-600 dark:text-slate-300">
                  {t('common.date')}
                  <input
                    type="date"
                    value={paperDate}
                    onChange={(e) => setPaperDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                </label>
                <label className="text-xs text-slate-600 dark:text-slate-300">
                  {t('marks.got')}
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={paperGot}
                    onChange={(e) => setPaperGot(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                    className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                </label>
                <label className="text-xs text-slate-600 dark:text-slate-300">
                  {t('marks.total')}
                  <input
                    type="number"
                    min={1}
                    value={paperTotal}
                    onChange={(e) => setPaperTotal(Math.max(1, Number(e.target.value)))}
                    className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                </label>
                <button
                  type="submit"
                  className="accent-btn inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t('common.add')}
                </button>
              </div>

              <div className="row-between">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={showSectionBreakdown}
                    onChange={(e) => setShowSectionBreakdown(e.target.checked)}
                    className="accent-[var(--accent-primary)]"
                  />
                  <span>
                    {lang === 'si'
                      ? 'බහුවරණ / ව්‍යුහගත / රචනා කොටස් ලකුණු ඇතුළත් කරන්න'
                      : 'Include MCQ / Structured / Essay section split'}
                  </span>
                </label>
                <input
                  type="text"
                  value={paperNotes}
                  onChange={(e) => setPaperNotes(e.target.value)}
                  placeholder={lang === 'si' ? 'විකල්ප සටහන් හෝ දුර්වල ප්‍රශ්න...' : 'Optional paper remarks / rank / weak question notes...'}
                  className="w-full sm:w-80 rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </div>

              {showSectionBreakdown && (
                <div className="grid grid-cols-2 gap-3 border-t border-slate-200/50 pt-3 dark:border-white/10 sm:grid-cols-6">
                  <label className="muted-2xs">
                    {t('marks.mcqLabel')} ({t('marks.got')})
                    <input
                      type="number"
                      min={0}
                      value={mcqGot}
                      onChange={(e) => setMcqGot(Number(e.target.value))}
                      className="mt-0.5 w-full rounded border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                    />
                  </label>
                  <label className="muted-2xs">
                    {t('marks.mcqLabel')} ({t('marks.total')})
                    <input
                      type="number"
                      min={1}
                      value={mcqTotal}
                      onChange={(e) => setMcqTotal(Number(e.target.value))}
                      className="mt-0.5 w-full rounded border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                    />
                  </label>
                  <label className="muted-2xs">
                    {t('marks.structuredLabel')} ({t('marks.got')})
                    <input
                      type="number"
                      min={0}
                      value={strGot}
                      onChange={(e) => setStrGot(Number(e.target.value))}
                      className="mt-0.5 w-full rounded border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                    />
                  </label>
                  <label className="muted-2xs">
                    {t('marks.structuredLabel')} ({t('marks.total')})
                    <input
                      type="number"
                      min={1}
                      value={strTotal}
                      onChange={(e) => setStrTotal(Number(e.target.value))}
                      className="mt-0.5 w-full rounded border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                    />
                  </label>
                  <label className="muted-2xs">
                    {t('marks.essayLabel')} ({t('marks.got')})
                    <input
                      type="number"
                      min={0}
                      value={essGot}
                      onChange={(e) => setEssGot(Number(e.target.value))}
                      className="mt-0.5 w-full rounded border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                    />
                  </label>
                  <label className="muted-2xs">
                    {t('marks.essayLabel')} ({t('marks.total')})
                    <input
                      type="number"
                      min={1}
                      value={essTotal}
                      onChange={(e) => setEssTotal(Number(e.target.value))}
                      className="mt-0.5 w-full rounded border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                    />
                  </label>
                </div>
              )}
            </form>

            {activeClass.entries.length === 0 ? (
              <p className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'si'
                  ? 'තවම මෙම පන්තියේ ප්‍රශ්න පත්‍ර සටහන් කර නැත.'
                  : `No papers logged in ${activeClass.name} yet.`}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/60 text-slate-500 dark:border-white/10 dark:text-slate-400">
                      <th className="py-2 font-medium">{t('common.title')}</th>
                      <th className="py-2 font-medium">{t('common.date')}</th>
                      <th className="py-2 text-right font-medium">{t('common.score')}</th>
                      <th className="py-2 text-right font-medium">%</th>
                      <th className="py-2 pl-4 font-medium">{t('common.notes')}</th>
                      <th className="py-2 text-right font-medium">{t('common.delete')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeClass.entries.map((entry) => {
                      const pct =
                        entry.total > 0 ? Number(((entry.got / entry.total) * 100).toFixed(1)) : 0;
                      const parts: string[] = [];
                      if (entry.mcqTotal) parts.push(`${t('marks.mcqLabel')} ${entry.mcqGot ?? 0}/${entry.mcqTotal}`);
                      if (entry.structuredTotal)
                        parts.push(`${t('marks.structuredLabel')} ${entry.structuredGot ?? 0}/${entry.structuredTotal}`);
                      if (entry.essayTotal)
                        parts.push(`${t('marks.essayLabel')} ${entry.essayGot ?? 0}/${entry.essayTotal}`);
                      if (entry.notes) parts.push(entry.notes);
                      return (
                        <tr
                          key={entry.id}
                          className="border-b border-slate-200/40 dark:border-white/10"
                        >
                          <td className="py-2 font-medium text-slate-900 dark:text-slate-100">
                            {entry.paperName}
                          </td>
                          <td className="py-2 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {entry.date}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                            {entry.got} / {entry.total}
                          </td>
                          <td
                            className={`py-2 text-right font-mono font-semibold tabular-nums ${
                              pct >= 75
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : pct >= 55
                                  ? 'accent-text'
                                  : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {pct}% ({getAlGrade(pct)})
                          </td>
                          <td className="max-w-xs truncate py-2 pl-4 text-slate-500 dark:text-slate-400">
                            {parts.join(' · ') || '—'}
                          </td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() => onDeletePaperClassEntry(activeClass.id, entry.id)}
                              className="rounded p-1 text-slate-400 hover:text-rose-500"
                              aria-label={`${t('common.delete')} ${entry.paperName}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </MagicCard>

      {/* Term Test Marks (All 6 Terms) */}
      <MagicCard className="rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 pb-3 dark:border-white/10">
          <div className="flex items-center gap-3">
            {(() => {
              const scores: number[] = [];
              if (activeTerm?.maths && activeTerm.maths.total > 0) {
                scores.push((activeTerm.maths.got / activeTerm.maths.total) * 100);
              }
              if (activeTerm?.physics && activeTerm.physics.total > 0) {
                scores.push((activeTerm.physics.got / activeTerm.physics.total) * 100);
              }
              if (activeTerm?.chemistry && activeTerm.chemistry.total > 0) {
                scores.push((activeTerm.chemistry.got / activeTerm.chemistry.total) * 100);
              }
              for (const cs of activeTerm?.customSubjects || []) {
                if (cs.total > 0) scores.push((cs.got / cs.total) * 100);
              }
              const avgTermPct =
                scores.length > 0
                  ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
                  : 0;
              return (
                <AnimatedCircularProgressBar
                  value={clamp(avgTermPct, 0, 100)}
                  size={44}
                  strokeWidth={9}
                  className="shrink-0 text-slate-900 dark:text-slate-100"
                />
              );
            })()}
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t('progress.termTests')}
              </h3>
              <p className="muted-xs mt-0.5">
                {lang === 'si'
                  ? 'සෑම වාර විභාගයකම ප්‍රධාන සහ අමතර විෂය ලකුණු සටහන් කරන්න.'
                  : 'Record core scores plus any custom modules or subjects from your active program.'}
              </p>
            </div>
          </div>
          <div className="glass-subtle flex flex-wrap gap-1 rounded-xl p-1">
            {([1, 2, 3, 4, 5, 6] as const).map((tNum) => {
              const active = activeTermNum === tNum;
              return (
                <button
                  key={tNum}
                  type="button"
                  onClick={() => setActiveTermNum(tNum)}
                  className={`relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap focus:outline-none ${
                    active
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="progress-term-pill"
                      className="absolute inset-0 rounded-lg bg-[var(--accent-soft)] border-b-2 border-[var(--accent-primary)]"
                    />
                  )}
                  <span className="relative z-10">
                    {t('common.term')} {tNum}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Term Editor */}
        {activeTerm && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              {(
                [
                  ['maths', t('subj.maths')],
                  ['physics', t('subj.physics')],
                  ['chemistry', t('subj.chemistry')],
                ] as const
              ).map(([subjKey, subjLabel]) => {
                const val = activeTerm[subjKey];
                const pct =
                  val && val.total > 0 ? Math.round((val.got / val.total) * 100) : null;
                return (
                  <div key={subjKey} className="rounded-xl border border-slate-200/70 bg-white/40 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {subjLabel}
                      </span>
                      <span className="font-mono font-semibold tabular-nums accent-text">
                        {pct !== null ? `${pct}% (${getAlGrade(pct)})` : '—'}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <label className="muted-2xs">
                        {t('marks.got')}
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          value={val?.got ?? ''}
                          placeholder="—"
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === '') {
                              onUpdateTermTest(activeTerm.term, { [subjKey]: undefined });
                              return;
                            }
                            onUpdateTermTest(activeTerm.term, {
                              [subjKey]: {
                                got: Math.max(0, Number(raw)),
                                total: val?.total || 100,
                              },
                            });
                          }}
                          className="mt-0.5 w-full rounded border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                        />
                      </label>
                      <label className="muted-2xs">
                        {t('marks.total')}
                        <input
                          type="number"
                          min={1}
                          value={val?.total ?? 100}
                          onChange={(e) =>
                            onUpdateTermTest(activeTerm.term, {
                              [subjKey]: {
                                got: val?.got ?? 0,
                                total: Math.max(1, Number(e.target.value)),
                              },
                            })
                          }
                          className="mt-0.5 w-full rounded border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}

              <div className="rounded-xl border border-slate-200/70 bg-white/40 p-3 space-y-2 dark:border-white/10 dark:bg-white/[0.03]">
                <label className="block text-[11px] text-slate-500 dark:text-slate-400">
                  {t('common.date')} ({t('common.term')} {activeTerm.term})
                  <input
                    type="date"
                    value={activeTerm.date || ''}
                    onChange={(e) => onUpdateTermTest(activeTerm.term, { date: e.target.value })}
                    className="mt-0.5 w-full rounded border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                </label>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400">
                  {t('common.notes')}
                  <input
                    type="text"
                    value={activeTerm.notes || ''}
                    placeholder={lang === 'si' ? 'උදා: පන්තියේ ස්ථානය' : 'e.g. Rank 4 / 120'}
                    onChange={(e) => onUpdateTermTest(activeTerm.term, { notes: e.target.value })}
                    className="mt-0.5 w-full rounded border border-slate-300/70 bg-white/80 px-2 py-1 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                </label>
              </div>
            </div>

            {/* Extra Custom Term Subjects */}
            {(activeTerm.customSubjects || []).length > 0 && (
              <div className="flex flex-wrap gap-2">
                {(activeTerm.customSubjects || []).map((cs) => {
                  const p = cs.total > 0 ? Math.round((cs.got / cs.total) * 100) : 0;
                  return (
                    <div
                      key={cs.id}
                      className="glass-subtle flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs"
                    >
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {cs.name}:
                      </span>
                      <span className="font-mono tabular-nums accent-text">
                        {cs.got}/{cs.total} ({p}% {getAlGrade(p)})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateTermTest(activeTerm.term, {
                            customSubjects: (activeTerm.customSubjects || []).filter(
                              (x) => x.id !== cs.id
                            ),
                          })
                        }
                        className="text-slate-400 hover:text-rose-500"
                        aria-label={`${t('common.remove')} ${cs.name}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={handleAddCustomTermSubject}
              className="flex flex-wrap items-center gap-2 text-xs"
            >
              <input
                type="text"
                value={newTermSubjName}
                onChange={(e) => setNewTermSubjName(e.target.value)}
                placeholder={lang === 'si' ? 'අමතර විෂයයක් එක් කරන්න' : 'Add extra subject'}
                className="glass-subtle min-w-[220px] flex-1 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="number"
                min={0}
                value={newTermSubjGot}
                onChange={(e) => setNewTermSubjGot(Number(e.target.value))}
                className="glass-subtle w-20 rounded-lg px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100"
              />
              <span className="text-slate-400">/</span>
              <input
                type="number"
                min={1}
                value={newTermSubjTotal}
                onChange={(e) => setNewTermSubjTotal(Math.max(1, Number(e.target.value)))}
                className="glass-subtle w-20 rounded-lg px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="glass-subtle inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('common.add')}
              </button>
            </form>

            {/* 6-Term Summary Table */}
            <div className="overflow-x-auto border-t border-slate-200/60 pt-3 dark:border-white/10">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200/60 text-slate-500 dark:border-white/10 dark:text-slate-400">
                    <th className="py-2 font-medium">{t('common.term')}</th>
                    <th className="py-2 text-right font-medium">{t('subj.maths')}</th>
                    <th className="py-2 text-right font-medium">{t('subj.physics')}</th>
                    <th className="py-2 text-right font-medium">{t('subj.chemistry')}</th>
                    <th className="py-2 text-right font-medium">{t('marks.average')}</th>
                    <th className="py-2 pl-4 font-medium">{t('common.notes')}</th>
                  </tr>
                </thead>
                <tbody>
                  {termTests.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-4 text-center text-xs text-slate-500 dark:text-slate-400"
                      >
                        {lang === 'si'
                          ? 'තවම වාර විභාග ලකුණු සටහන් කර නැත.'
                          : 'No term test marks recorded yet.'}
                      </td>
                    </tr>
                  ) : (
                    termTests.map((tRec) => {
                      const fmt = (m?: { got: number; total: number }) =>
                        m && m.total > 0
                          ? `${Math.round((m.got / m.total) * 100)}% (${getAlGrade((m.got / m.total) * 100)})`
                          : '—';
                      const scores = [tRec.maths, tRec.physics, tRec.chemistry, ...(tRec.customSubjects || [])].filter(
                        (m): m is { got: number; total: number } => Boolean(m && m.total > 0)
                      );
                      const avg =
                        scores.length > 0
                          ? Number(
                              (
                                scores.reduce((s, m) => s + (m.got / m.total) * 100, 0) /
                                scores.length
                              ).toFixed(1)
                            )
                          : null;
                      return (
                        <tr
                          key={tRec.term}
                          onClick={() => setActiveTermNum(tRec.term)}
                          className={`cursor-pointer border-b border-slate-200/40 transition-colors hover:bg-white/5 dark:border-white/10 ${
                            tRec.term === activeTermNum ? 'bg-[var(--accent-soft)]' : ''
                          }`}
                        >
                          <td className="py-2 font-medium text-slate-900 dark:text-slate-100">
                            {t('common.term')} {tRec.term}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {fmt(tRec.maths)}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {fmt(tRec.physics)}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {fmt(tRec.chemistry)}
                          </td>
                          <td className="accent-text py-2 text-right font-mono font-semibold tabular-nums">
                            {avg !== null ? `${avg}%` : '—'}
                          </td>
                          <td className="max-w-xs truncate py-2 pl-4 text-slate-500 dark:text-slate-400">
                            {tRec.notes || '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </MagicCard>

      {/* Subject Breakdown */}
      <MagicCard className="rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t('syllabus.overallMastery')}
        </h3>
        <div className="mt-4 overflow-x-auto">
          {subjectRows.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
              {lang === 'si'
                ? 'තවම සක්‍රීය විෂයයන් සකසා නැත.'
                : 'No active subjects configured yet.'}
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/60 text-slate-500 dark:border-white/10 dark:text-slate-400">
                  <th className="py-2 font-medium">{t('common.subject')}</th>
                  <th className="py-2 text-right font-medium">{t('planner.focusTheory')}</th>
                  <th className="py-2 text-right font-medium">{t('syllabus.mastered')}</th>
                  <th className="py-2 text-right font-medium">{t('common.status')}</th>
                </tr>
              </thead>
              <tbody>
                {subjectRows.map((row) => {
                  if (row.isNie) {
                    const pct = Math.round((row.theoryDone / Math.max(1, row.total)) * 100);
                    return (
                      <tr key={row.subject} className="border-b border-slate-200/40 dark:border-white/10">
                        <td className="py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          {row.subject}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {row.theoryDone} / {row.total}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {row.mastered} / {row.total}
                        </td>
                        <td className="accent-text py-2.5 text-right font-mono tabular-nums">
                          {pct}%
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={row.subject} className="border-b border-slate-200/40 dark:border-white/10">
                      <td className="py-2.5 font-medium text-slate-900 dark:text-slate-100">
                        {row.subject}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.loggedHours}{t('common.hoursShort')}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.loggedBlocks}
                      </td>
                      <td className="accent-text py-2.5 text-right font-mono tabular-nums">
                        {t('common.active')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </MagicCard>

      {/* Weekly Sunday Weight Check */}
      <MagicCard className="rounded-2xl border border-slate-200/70 p-5 dark:border-white/10">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-serif text-base font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'si' ? 'සතිපතා ඉරිදා බර පරීක්ෂාව' : 'Weekly Sunday Weight Check'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'si'
                ? 'සෑම ඉරිදාවකම උදෑසන බර සටහන් කර දින 14 ප්‍රගතිය මැන බලන්න.'
                : 'Log a quick Sunday weigh-in to track lean trend vs. 14-day plateaus.'}
            </p>
          </div>
          {weightDiag.latestWeightKg !== null && (
            <div className="rounded-xl border border-slate-200/70 bg-white/60 px-3 py-1.5 text-right dark:border-white/10 dark:bg-white/[0.04]">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {lang === 'si' ? 'නවතම බර' : 'Latest'}
              </div>
              <div className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {weightDiag.latestWeightKg} kg
                {weightDiag.weightDelta14dKg !== null && (
                  <span
                    className={`ml-1.5 text-[11px] font-semibold ${
                      weightDiag.plateauFlagged
                        ? 'text-amber-600 dark:text-amber-300'
                        : 'text-emerald-600 dark:text-emerald-300'
                    }`}
                  >
                    ({weightDiag.weightDelta14dKg > 0 ? '+' : ''}
                    {weightDiag.weightDelta14dKg} kg / 14d)
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <div
          className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs ${
            weightDiag.plateauFlagged
              ? 'border-amber-300/70 bg-amber-50/70 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-200'
              : weightDiag.needsSundayCheck
                ? 'border-sky-300/70 bg-sky-50/70 text-sky-900 dark:border-sky-500/30 dark:bg-sky-950/25 dark:text-sky-200'
                : 'border-slate-200/70 bg-slate-50/70 text-slate-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300'
          }`}
        >
          {lang === 'si' ? weightDiag.noteSi : weightDiag.noteEn}
        </div>

        <form
          className="mt-3 flex flex-wrap items-end gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = Number(weightInput);
            if (!Number.isFinite(parsed) || parsed < 25 || parsed > 250) return;
            onAddWeightLog?.(weightDateInput || today, parsed);
          }}
        >
          <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            <span>{t('common.date')}</span>
            <input
              type="date"
              value={weightDateInput}
              onChange={(e) => setWeightDateInput(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            <span>{lang === 'si' ? 'බර (kg)' : 'Weight (kg)'}</span>
            <input
              type="number"
              min={25}
              max={250}
              step={0.1}
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          <button
            type="submit"
            disabled={!onAddWeightLog}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            {lang === 'si' ? 'බර සටහන් කරන්න' : 'Log Weigh-In'}
          </button>
        </form>

        {weightDiag.mergedLogs.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {weightDiag.mergedLogs.slice(-8).reverse().map((row) => (
              <div
                key={row.date}
                className="rounded-lg border border-slate-200/70 bg-white/60 px-2.5 py-1 text-[11px] dark:border-white/10 dark:bg-white/[0.03]"
              >
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {row.date.slice(5)}
                </span>
                <span className="ml-1.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {row.kg}kg
                </span>
              </div>
            ))}
          </div>
        )}
      </MagicCard>

      {/* Daily History Ledger */}
      <MagicCard className="rounded-2xl border border-slate-200/70 p-5 dark:border-white/10">
        <h3 className="font-serif text-base font-semibold text-slate-900 dark:text-slate-100">
          {t('progress.dailyPaperLog')} ({historyDates.length} {t('common.days')})
        </h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 font-medium">{t('common.date')}</th>
                <th className="py-2 font-medium">{lang === 'si' ? 'දින වර්ගය' : 'Track'}</th>
                <th className="py-2 text-right font-medium">{t('common.completed')}</th>
                <th className="py-2 text-right font-medium">{t('common.missed')}</th>
                <th className="py-2 text-right font-medium">{t('common.time')}</th>
                <th className="py-2 font-medium pl-4">{t('common.notes')}</th>
                <th className="py-2 text-right font-medium">{t('common.open')}</th>
              </tr>
            </thead>
            <tbody>
              {historyDates.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-6 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    {lang === 'si'
                      ? 'තවම දෛනික අධ්‍යයන ඉතිහාසයක් වාර්තා වී නැත.'
                      : 'No daily history logged yet.'}
                  </td>
                </tr>
              ) : (
                historyDates.map((dk) => {
                  const day = db.days[dk];
                  const blocks = day[day.track] || [];
                  const doneCount = blocks.filter((b) => b.status === 'completed').length;
                  const missedCount = blocks.filter((b) => b.status === 'missed').length;
                  const studySec = blocks
                    .filter((b) => b.status === 'completed' && b.cat !== 'vtaper')
                    .reduce((acc, b) => acc + getBlockEffectiveSec(b), 0);
                  return (
                    <tr key={dk} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="py-2.5 font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        {dk}
                      </td>
                      <td className="py-2.5 text-slate-600 dark:text-slate-400">
                        {day.track === 'class' ? t('planner.trackClass') : t('planner.trackHome')}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {doneCount}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        {missedCount}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatDurationSec(studySec)}
                      </td>
                      <td className="max-w-xs truncate py-2.5 pl-4 text-slate-500 dark:text-slate-400">
                        {day.notes || '—'}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onJumpToDate(dk)}
                          className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {t('common.open')}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </MagicCard>
    </div>
  );
};
