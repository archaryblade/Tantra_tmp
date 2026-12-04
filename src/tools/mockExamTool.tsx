import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Flag,
  Layers,
  Maximize2,
  Minimize2,
  Play,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { MathText } from '../components/MathText.tsx';
import { practice, progress } from '../commands/index.ts';
import { fmtMinSec } from '../lib/format.ts';
import { canonicalizeSubjectName, getEducationScopeLabel } from '../lib/examPrep.ts';
import { getSubjectLabelI18n } from '../lib/i18n.ts';
import { useI18n } from '../hooks/useI18n.ts';
import {
  buildWeakTopicMockExam,
  filterExamSetsForProfile,
  getBuiltinMockExamSets,
  localizeExamTopic,
  localizeMockExamSet,
  parseMockExamImport,
  scoreMockExam,
} from '../lib/mockExamBank.ts';
import { getSpringForLevel } from '../lib/themes.ts';
import { appendSignedAuditEntry } from '../lib/trustAndGraph.ts';
import type { ConfidenceSample, FsrsCard, MistakeEntry, MockExamResult, MockExamSet } from '../types.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';

const SAMPLE_JSON_TEMPLATE = {
  title: 'Custom Organic Chemistry Drill',
  subject: 'Chemistry',
  durationMin: 15,
  questions: [
    {
      topic: 'Alkenes',
      prompt: 'Which reagent distinguishes an alkene from an alkane at room temperature?',
      options: ['Bromine water', 'Dilute $\\text{HCl}$', '$\\text{NaOH}(aq)$', 'Limewater'],
      correctIndex: 0,
      explanation: 'Bromine water decolorizes rapidly with alkenes via electrophilic addition.',
    },
    {
      topic: 'Carbonyls',
      prompt: '2,4-DNP forms an orange precipitate with:',
      options: ['Alkanes', 'Aldehydes & Ketones', 'Carboxylic acids', 'Esters'],
      correctIndex: 1,
      explanation: 'Brady’s reagent selectively detects $\\text{C=O}$ in aldehydes and ketones.',
    },
  ],
};

const MockExamPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const allSets: MockExamSet[] = useMemo(
    () => [
      ...(ctx.db.mockExamSets || []).map((s) => localizeMockExamSet(s, lang)),
      ...getBuiltinMockExamSets(lang),
    ],
    [ctx.db.mockExamSets, lang]
  );
  const scopedSets: MockExamSet[] = useMemo(
    () => filterExamSetsForProfile(allSets, ctx.db),
    [allSets, ctx.db]
  );
  const [showAllSets, setShowAllSets] = useState(false);
  const visibleSets = showAllSets || scopedSets.length === 0 ? allSets : scopedSets;
  const scopeLabel = getEducationScopeLabel(ctx.db);
  const isReduced = ctx.animations === 'reduced';
  const springTransition = getSpringForLevel(ctx.animations);

  const [selectedSetId, setSelectedSetId] = useState<string>(() => visibleSets[0]?.id || allSets[0].id);
  const [importText, setImportText] = useState('');
  const [importTitle, setImportTitle] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);

  const [runningSet, setRunningSet] = useState<MockExamSet | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [confidences, setConfidences] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [timeLeftSec, setTimeLeftSec] = useState(0);
  const [isFullscreenOverlay, setIsFullscreenOverlay] = useState(false);
  const [latestReview, setLatestReview] = useState<{
    result: MockExamResult;
    set: MockExamSet;
    answers: Record<string, number>;
  } | null>(null);

  const examStageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const confidencesRef = useRef(confidences);
  confidencesRef.current = confidences;

  const selectedSet = allSets.find((s) => s.id === selectedSetId) || allSets[0];

  const finishExam = useMemo(
    () => (currentSet: MockExamSet, curAnswers: Record<string, number>, remSec: number) => {
      const scored = scoreMockExam(currentSet, curAnswers);
      const totalSec = currentSet.durationMin * 60;
      const result: MockExamResult = {
        id: `mer_${Date.now().toString(36)}`,
        setId: currentSet.id,
        title: currentSet.title,
        subject: currentSet.subject,
        score: scored.score,
        total: scored.total,
        pct: scored.pct,
        durationSec: Math.max(1, totalSec - remSec),
        takenAt: Date.now(),
        byTopic: scored.byTopic,
      };
      const curConfs = confidencesRef.current;
      const newConfSamples: ConfidenceSample[] = [];
      const missedEntries: MistakeEntry[] = [];
      const canonicalSubj = canonicalizeSubjectName(currentSet.subject, ctx.db);

      for (const q of currentSet.questions) {
        const chosen = curAnswers[q.id];
        const ok = chosen === q.correctIndex;
        const conf = curConfs[q.id];
        if (conf && chosen !== undefined) {
          newConfSamples.push({
            id: `cs_${Date.now().toString(36)}_${q.id}`,
            domain: 'mock_exam',
            confidencePct: conf,
            correct: ok,
            ts: Date.now(),
          });
        }
        if (!ok) {
          missedEntries.push({
            id: `mk_me_${Date.now().toString(36)}_${q.id}`,
            subject: canonicalSubj,
            topic: q.topic,
            prompt: q.prompt,
            userAns: chosen !== undefined ? q.options[chosen] || '—' : isSi ? 'හිස්' : 'Blank',
            expectedAns: q.options[q.correctIndex] || '—',
            errorType: 'concept_gap',
            reason:
              q.explanation ||
              (isSi
                ? `මඟහැරුණු අනුකරණ විභාග ප්‍රශ්නය (${q.topic}).`
                : `Missed mock exam question (${q.topic}).`),
            createdAt: Date.now(),
          });
        }
      }

      // Persist result + mistakes synchronously before signing audit entry
      ctx.mutateDb((draft, p) =>
        practice.recordMockExamResult(draft, { result, newConfSamples, missedEntries }, p)
      );

      void appendSignedAuditEntry(
        ctx.db.auditChain,
        'mock_exam',
        `${currentSet.title}: ${result.score}/${result.total} (${result.pct}%)`
      ).then((nextChain) => {
        ctx.mutateDb((draft) => progress.setAuditChain(draft, { chain: nextChain }));
      });

      setLatestReview({ result, set: currentSet, answers: curAnswers });
      setRunningSet(null);
      setIsFullscreenOverlay(false);
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
      ctx.showToast(
        isSi
          ? `භාර දෙන ලදී: ${result.score}/${result.total} (${result.pct}%).`
          : `Submitted: ${result.score}/${result.total} (${result.pct}%).`
      );
    },
    [ctx, isSi]
  );

  const localizedRunningSet = useMemo(
    () => (runningSet ? localizeMockExamSet(runningSet, lang) : null),
    [runningSet, lang]
  );
  const localizedReviewSet = useMemo(
    () => (latestReview ? localizeMockExamSet(latestReview.set, lang) : null),
    [latestReview, lang]
  );

  useEffect(() => {
    if (!localizedRunningSet) return;
    const id = window.setInterval(() => {
      setTimeLeftSec((prev) => {
        if (prev <= 1) {
          finishExam(localizedRunningSet, answersRef.current, 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [localizedRunningSet, finishExam]);

  const startExam = (setToRun: MockExamSet, enterFullscreen = true) => {
    setRunningSet(setToRun);
    setQIdx(0);
    setAnswers({});
    setConfidences({});
    setFlagged({});
    setLatestReview(null);
    setTimeLeftSec(setToRun.durationMin * 60);
    setIsFullscreenOverlay(enterFullscreen);
    if (enterFullscreen) {
      window.setTimeout(() => {
        if (examStageRef.current?.requestFullscreen) {
          void examStageRef.current.requestFullscreen().catch(() => {});
        }
      }, 40);
    }
  };

  const toggleFullscreen = () => {
    const next = !isFullscreenOverlay;
    setIsFullscreenOverlay(next);
    if (next) {
      window.setTimeout(() => {
        if (examStageRef.current?.requestFullscreen) {
          void examStageRef.current.requestFullscreen().catch(() => {});
        }
      }, 40);
    } else if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    const res = parseMockExamImport(
      importText,
      importTitle.trim() || (isSi ? 'ආයාත කළ අනුකරණ විභාගය' : 'Imported Mock Exam')
    );
    if (res.error || !res.set) {
      setImportError(res.error || (isSi ? 'ප්‍රශ්න කට්ටලය කියවීමට නොහැකි විය.' : 'Could not parse question set.'));
      return;
    }
    const newSet = res.set;
    ctx.mutateDb((draft) => practice.addMockExamSet(draft, { set: newSet }));
    setSelectedSetId(newSet.id);
    setImportText('');
    setImportTitle('');
    setShowImport(false);
    ctx.showToast(
      isSi
        ? `"${newSet.title}" ආයාත කරන ලදී (ප්‍රශ්න ${newSet.questions.length}).`
        : `Imported "${newSet.title}" (${newSet.questions.length} Qs).`
    );
  };

  const downloadTemplate = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(SAMPLE_JSON_TEMPLATE, null, 2)], { type: 'application/json' })
    );
    a.download = 'mock-exam-template.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const renderRunningStage = () => {
    if (!localizedRunningSet) return null;
    const q = localizedRunningSet.questions[qIdx] || localizedRunningSet.questions[0];
    const answeredCount = Object.keys(answers).length;
    const qConf = confidences[q.id];

    const stageContent = (
      <div
        ref={examStageRef}
        className={
          isFullscreenOverlay
            ? 'fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-slate-950 p-4 text-slate-100 sm:p-8'
            : 'glass-panel rounded-2xl p-6 space-y-5'
        }
      >
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="min-w-0">
            <div className="text-xs text-slate-400">
              {getSubjectLabelI18n(localizedRunningSet.subject, lang, localizedRunningSet.subject)} ·{' '}
              {isSi
                ? `ප්‍රශ්නය ${qIdx + 1}/${localizedRunningSet.questions.length}`
                : `Q${qIdx + 1}/${localizedRunningSet.questions.length}`}
            </div>
            <h3 className="text-base font-bold text-white">{localizedRunningSet.title}</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${
                timeLeftSec < 60
                  ? 'bg-rose-600 text-white'
                  : 'bg-white/10 text-white'
              }`}
            >
              <Clock className="h-4 w-4" />
              {fmtMinSec(timeLeftSec)}
            </span>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="rounded-lg bg-white/10 p-2 text-slate-200 hover:bg-white/20"
              title={isFullscreenOverlay ? t('common.exitFullscreen') : t('common.fullscreen')}
            >
              {isFullscreenOverlay ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => finishExam(localizedRunningSet, answers, timeLeftSec)}
              className="accent-btn rounded-lg px-4 py-2 text-xs font-semibold"
            >
              {isSi
                ? `භාර දෙන්න (${answeredCount}/${localizedRunningSet.questions.length})`
                : `Submit (${answeredCount}/${localizedRunningSet.questions.length})`}
            </button>
          </div>
        </div>

        <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-6 pt-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="accent-text font-semibold">{q.topic}</span>
                <div className="row-wrap">
                  <div className="inline-flex items-center gap-1 rounded-lg bg-white/10 p-0.5 text-[11px]">
                    <span className="px-1.5 text-slate-400">
                      {isSi ? 'විශ්වාසය:' : 'Conf:'}
                    </span>
                    {[50, 70, 90].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setConfidences((p) => ({ ...p, [q.id]: c }))}
                        className={`rounded px-2 py-0.5 font-mono font-semibold ${
                          qConf === c ? 'accent-btn' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {c}%
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFlagged((f) => ({ ...f, [q.id]: !f[q.id] }))}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                      flagged[q.id]
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    {flagged[q.id] ? (isSi ? 'සලකුණු කළා' : 'Flagged') : isSi ? 'සලකුණු කරන්න' : 'Flag'}
                  </button>
                </div>
              </div>

              <div className="text-sm font-medium leading-relaxed text-white">
                <MathText text={q.prompt} />
              </div>

              <div className="space-y-2">
                {q.options.map((opt, idx) => {
                  const chosen = answers[q.id] === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                      className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-xs transition-colors ${
                        chosen
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] font-semibold text-white'
                          : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <span className="font-mono font-bold">
                        {isSi ? `${idx + 1}.` : `${String.fromCharCode(65 + idx)}.`}
                      </span>
                      <MathText text={opt} />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={qIdx === 0}
                  onClick={() => setQIdx((i) => Math.max(0, i - 1))}
                  className="rounded-lg bg-white/10 px-3.5 py-2 text-xs font-medium text-slate-200 disabled:opacity-40"
                >
                  {isSi ? 'පෙර' : 'Previous'}
                </button>
                <button
                  type="button"
                  disabled={qIdx >= localizedRunningSet.questions.length - 1}
                  onClick={() => setQIdx((i) => Math.min(localizedRunningSet.questions.length - 1, i + 1))}
                  className="accent-btn rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-40"
                >
                  {t('common.next')}
                </button>
              </div>
            </div>
          </div>

          <div className="h-fit rounded-2xl border border-white/10 bg-white/5 p-4 space-y-3 lg:col-span-4">
            <h4 className="text-xs font-semibold text-white">
              {isSi ? 'ප්‍රශ්න සංචාලකය' : 'Question Navigator'}
            </h4>
            <div className="grid grid-cols-5 gap-1.5">
              {localizedRunningSet.questions.map((item, idx) => {
                const isCur = idx === qIdx;
                const isAns = answers[item.id] !== undefined;
                const isFlg = flagged[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setQIdx(idx)}
                    className={`rounded-lg py-2 font-mono text-xs font-semibold tabular-nums ${
                      isCur
                        ? 'accent-btn ring-2 ring-white/60'
                        : isFlg
                          ? 'border border-amber-400/50 bg-amber-500/25 text-amber-300'
                          : isAns
                            ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                            : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );

    if (isFullscreenOverlay && typeof document !== 'undefined') {
      return createPortal(stageContent, document.body);
    }
    return stageContent;
  };

  if (runningSet) {
    return renderRunningStage();
  }

  return (
    <div className="space-y-5">
      <section className="glass-panel panel-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <ClipboardCheck className="accent-text h-4 w-4 shrink-0" />
            <span>{isSi ? 'අනුකරණ විභාග ප්‍රකාරය' : 'Mock Exam Mode'}</span>
            {!isSi && (
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                · Scoped to {scopeLabel}
              </span>
            )}
          </div>
          <div className="row-wrap">
            <button
              type="button"
              onClick={() => {
                const assembled = buildWeakTopicMockExam(ctx.db, 12, undefined, lang);
                ctx.mutateDb((draft) =>
                  practice.addMockExamSet(draft, { set: assembled, maxCount: 40 })
                );
                setSelectedSetId(assembled.id);
                startExam(assembled, true);
              }}
              className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold accent-text hover:brightness-110 whitespace-nowrap"
              title={
                isSi
                  ? 'ඔබගේ දුර්වල මාතෘකා අනුව අනුකරණ විභාගයක් සකසන්න'
                  : 'Assemble a mock paper weighted by your Paper Hub weak-topic ranks'
              }
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isSi ? 'දුර්වල මාතෘකා අනුකරණ විභාගය' : 'Smart Weak-Topic Mock'}
            </button>
            {scopedSets.length < allSets.length && (
              <button
                type="button"
                onClick={() => setShowAllSets((v) => !v)}
                className="glass-subtle rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white whitespace-nowrap"
              >
                {showAllSets
                  ? isSi
                    ? `පැතිකඩ (${scopedSets.length})`
                    : `Scoped (${scopedSets.length})`
                  : isSi
                    ? `සියල්ල (${allSets.length})`
                    : `Show all (${allSets.length})`}
              </button>
            )}
            <button
              type="button"
              onClick={downloadTemplate}
              className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              {isSi ? 'ආකෘතිය' : 'Template'}
            </button>
            <button
              type="button"
              onClick={() => setShowImport((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                showImport
                  ? 'glass-subtle text-slate-800 dark:text-slate-100'
                  : 'accent-btn'
              }`}
            >
              {showImport ? <X className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />}
              {showImport ? t('common.close') : t('common.import')}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {showImport && (
            <motion.form
              initial={isReduced ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={isReduced ? undefined : { opacity: 0, y: -6 }}
              transition={springTransition}
              onSubmit={handleImportSubmit}
              className="glass-subtle rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {isSi ? 'ප්‍රශ්න කට්ටලයක් ආයාත කරන්න' : 'Import Question Set'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowImport(false)}
                  title={t('common.close')}
                  className="rounded-lg p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="row-wrap">
                <input
                  type="text"
                  placeholder={isSi ? 'විභාග කට්ටලයේ නම' : 'Exam set title'}
                  value={importTitle}
                  onChange={(e) => setImportTitle(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="glass-panel rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  {isSi ? 'දත්ත හෝ වගු ගොනුවක් පූරණය කරන්න' : 'Load .json / .csv'}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.csv,application/json,text/csv"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    if (!importTitle) setImportTitle(f.name.replace(/\.(json|csv)$/i, ''));
                    setImportText(await f.text());
                  }}
                />
              </div>
              <textarea
                rows={4}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={
                  isSi
                    ? 'දත්ත ගොනු හෝ වගු ගොනු ආකෘතියෙන් ප්‍රශ්න පේළි මෙහි අලවන්න...'
                    : 'JSON ({questions:[...]}) or CSV (topic,prompt,A,B,C,D,answer,explanation)'
                }
                className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-2 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
              {importError && <p className="text-xs font-medium text-rose-500">{importError}</p>}
              <div className="flex justify-end">
                <button type="submit" className="accent-btn rounded-lg px-4 py-2 text-xs font-semibold">
                  {isSi ? 'කට්ටලය ආයාත කරන්න' : 'Import Set'}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {visibleSets.map((s) => {
            const active = selectedSet.id === s.id;
            return (
              <div
                key={s.id}
                onClick={() => setSelectedSetId(s.id)}
                className={`glass-subtle cursor-pointer rounded-xl p-4 transition-all ${
                  active ? 'ring-2 ring-[var(--accent-primary)]' : 'hover:brightness-105'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {getSubjectLabelI18n(s.subject, lang, s.subject)} ·{' '}
                    {isSi
                      ? `ප්‍රශ්න ${s.questions.length} · ${s.durationMin}${t('common.minutesShort')}`
                      : `${s.questions.length} Qs · ${s.durationMin}m`}
                  </div>
                  {s.custom && (
                    <button
                      type="button"
                      title={t('common.delete')}
                      onClick={(e) => {
                        e.stopPropagation();
                        ctx.mutateDb((draft) => practice.deleteMockExamSet(draft, { setId: s.id }));
                      }}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {s.title}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      startExam(s, true);
                    }}
                    className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                  >
                    <Play className="h-3 w-3" />
                    {isSi ? 'පූර්ණ තිරයෙන් අරඹන්න' : 'Start Fullscreen'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {latestReview && localizedReviewSet && (
        <section className="glass-panel panel-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 pb-3 dark:border-white/10">
            <div>
              <div className="muted-xs">
                {isSi
                  ? `සම්පූර්ණ කළ කාලය: ${fmtMinSec(latestReview.result.durationSec)}`
                  : `Completed in ${fmtMinSec(latestReview.result.durationSec)}`}
              </div>
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                {localizedReviewSet.title} — {latestReview.result.score}/{latestReview.result.total} (
                {latestReview.result.pct}%)
              </h4>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {latestReview.result.byTopic.map((bt) => {
              const pct = Math.round((bt.correct / Math.max(1, bt.total)) * 100);
              return (
                <div key={bt.topic} className="glass-subtle rounded-xl p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {localizeExamTopic(bt.topic, lang)}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                      {bt.correct}/{bt.total} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
                    <div
                      className={`h-full ${pct >= 75 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-2 pt-2">
            {localizedReviewSet.questions.map((q, idx) => {
              const userAns = latestReview.answers[q.id];
              const ok = userAns === q.correctIndex;
              return (
                <div key={q.id} className="glass-subtle rounded-xl p-3 text-xs space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {isSi ? `ප්‍රශ්නය ${idx + 1}. ` : `Q${idx + 1}. `}
                      <MathText text={q.prompt} />
                    </span>
                    {ok ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                    )}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    {isSi ? 'ඔබේ පිළිතුර:' : 'Yours:'}{' '}
                    <span className="font-medium">
                      {userAns !== undefined ? <MathText text={q.options[userAns]} /> : '—'}
                    </span>{' '}
                    · {isSi ? 'නිවැරදි පිළිතුර:' : 'Key:'}{' '}
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      <MathText text={q.options[q.correctIndex]} />
                    </span>
                  </div>
                  {q.explanation && (
                    <div className="muted-2xs">
                      <MathText text={q.explanation} />
                    </div>
                  )}
                  {!ok && (
                    <button
                      type="button"
                      onClick={() => {
                        const card: FsrsCard = {
                          id: `fc_me_${Date.now().toString(36)}_${q.id}`,
                          subject: canonicalizeSubjectName(latestReview.result.subject, ctx.db),
                          tags: ['mock-exam', q.topic.toLowerCase()],
                          front: q.prompt,
                          back: `${q.options[q.correctIndex]}${q.explanation ? ` — ${q.explanation}` : ''}`,
                          stability: 0.4,
                          difficulty: 5,
                          elapsedDays: 0,
                          scheduledDays: 0,
                          reps: 0,
                          lapses: 0,
                          state: 'new',
                          dueAt: 0,
                        };
                        ctx.mutateDb((draft) => practice.prependFsrsCards(draft, { cards: [card] }));
                        ctx.showToast(
                          isSi
                            ? 'මඟහැරුණු ප්‍රශ්නය ස්මාර්ට් මතක කාඩ්පත් වෙත එක් කරන ලදී.'
                            : 'Added missed question to FSRS deck.'
                        );
                      }}
                      className="glass-panel inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold accent-text"
                    >
                      <Layers className="h-3 w-3" />
                      {isSi ? 'මතක කාඩ්පතට එක් කරන්න' : 'Add to FSRS'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

export const mockExamToolPlugin: ToolPlugin = {
  id: 'mock_exam',
  name: 'Mock Exam',
  shortName: 'Mock Exam',
  subtitle: 'Fullscreen quiz & topic stats',
  description:
    'Fullscreen timed question simulator with built-in drills, JSON/CSV import, KaTeX support, confidence calibration, and topic-by-topic breakdowns.',
  category: 'exam',
  icon: ClipboardCheck,
  defaultEnabled: false,
  getStatus: ({ db }) => {
    const count = (db.mockExamResults || []).length;
    return {
      label: count > 0 ? `${count} taken` : 'Ready',
      active: false,
    };
  },
  render: (ctx) => <MockExamPanel ctx={ctx} />,
};
