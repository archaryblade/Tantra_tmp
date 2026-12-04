import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eraser,
  Flag,
  KeyRound,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Unlock,
  XCircle,
} from 'lucide-react';
import { AppSelect } from '../components/ui.tsx';
import { practice } from '../commands/index.ts';
import { canonicalizeSubjectName, getCanonicalSubjectOptions } from '../lib/examPrep.ts';
import { fmtMinSec } from '../lib/format.ts';
import { clamp } from '../lib/math.ts';
import { getSubjectLabelI18n } from '../lib/i18n.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { parseOmrAnswerKey, scoreOmrQuestions } from '../lib/omr.ts';
import { consumePendingOmrPaper } from '../lib/paperHub.ts';
import type {
  ConfidenceSample,
  FsrsCard,
  MistakeEntry,
  OmrAttemptRecord,
  OmrMarkingScheme,
  OmrQuestionRecord,
} from '../types.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';

const LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

export { parseOmrAnswerKey, scoreOmrQuestions };

function makeBlankQuestions(count: number): OmrQuestionRecord[] {
  return Array.from({ length: count }, (_, idx) => ({
    qNum: idx + 1,
    selected: null,
    firstSelected: null,
    revisionLocked: false,
    eliminated: [],
    flagged: false,
    confidencePct: null,
    timeSpentSec: 0,
    topic: '',
    correctOption: null,
  }));
}


export interface OmrSheetWorkspaceProps {
  ctx: ToolPluginContext;
  initialTitle?: string;
  initialSubject?: string;
  initialPaperId?: string;
  compact?: boolean;
  hideHeaderTimer?: boolean;
}

export const OmrSheetWorkspace: React.FC<OmrSheetWorkspaceProps> = ({
  ctx,
  initialTitle,
  initialSubject,
  initialPaperId,
  compact = false,
  hideHeaderTimer = false,
}) => {
  const { lang, t } = useI18n();
  const canonicalOptions = useMemo(
    () => getCanonicalSubjectOptions(ctx.db, ctx.plan, false),
    [ctx.db, ctx.plan]
  );

  const [title, setTitle] = useState(
    initialTitle || (lang === 'si' ? 'උසස් පෙළ බහුවරණ පුහුණුව' : 'A/L Paper I MCQ Practice')
  );
  const [subject, setSubject] = useState(() =>
    initialSubject ? canonicalizeSubjectName(initialSubject, ctx.db) : canonicalOptions[0] || 'Physics'
  );
  const [linkedPaperId, setLinkedPaperId] = useState<string | undefined>(initialPaperId);
  const [questionCount, setQuestionCount] = useState(50);
  const [questionCountDraft, setQuestionCountDraft] = useState('50');
  const [restrictSecondChange, setRestrictSecondChange] = useState(true);
  const [scheme, setScheme] = useState<OmrMarkingScheme>({
    correctMarks: 1,
    wrongMarks: 0,
    blankMarks: 0,
    choiceCount: 5,
  });

  const [questions, setQuestions] = useState<OmrQuestionRecord[]>(() => makeBlankQuestions(50));
  const [activeQ, setActiveQ] = useState(1);
  const [elimMode, setElimMode] = useState(false);
  const [timerRunning, setTimerRunning] = useState(true);
  const [totalSec, setTotalSec] = useState(0);
  const [keyInput, setKeyInput] = useState('');
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<OmrAttemptRecord | null>(null);

  const sheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialTitle) setTitle(initialTitle);
    if (initialSubject) setSubject(canonicalizeSubjectName(initialSubject, ctx.db));
    if (initialPaperId !== undefined) setLinkedPaperId(initialPaperId);
  }, [initialTitle, initialSubject, initialPaperId, ctx.db]);

  // Consume optional paper launch context from Paper Hub when opened standalone
  useEffect(() => {
    if (initialPaperId) return;
    const pending = consumePendingOmrPaper();
    if (pending) {
      setTitle(pending.paperTitle);
      setSubject(canonicalizeSubjectName(pending.subject, ctx.db));
      setLinkedPaperId(pending.paperId);
    }
  }, [ctx.db, initialPaperId]);

  const applyQuestionCount = (count: number) => {
    const clamped = clamp(Math.round(count) || 1, 1, 100);
    setQuestionCount(clamped);
    setQuestionCountDraft(String(clamped));
    setQuestions((prev) => {
      if (prev.length === clamped) return prev;
      if (prev.length > clamped) return prev.slice(0, clamped);
      return [
        ...prev,
        ...makeBlankQuestions(clamped - prev.length).map((q, i) => ({
          ...q,
          qNum: prev.length + i + 1,
        })),
      ];
    });
    if (activeQ > clamped) setActiveQ(clamped);
  };

  // Per-question time tracker (credits 1s every second to activeQ while running)
  useEffect(() => {
    if (!timerRunning || submittedRecord) return;
    const id = window.setInterval(() => {
      setTotalSec((s) => s + 1);
      setQuestions((prev) =>
        prev.map((q) => (q.qNum === activeQ ? { ...q, timeSpentSec: q.timeSpentSec + 1 } : q))
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, activeQ, submittedRecord]);

  const toggleChoice = useCallback(
    (qNum: number, opt: number) => {
      if (submittedRecord) return;
      setQuestions((prev) =>
        prev.map((q) => {
          if (q.qNum !== qNum) return q;
          if (elimMode) {
            const exists = q.eliminated.includes(opt);
            return {
              ...q,
              eliminated: exists ? q.eliminated.filter((x) => x !== opt) : [...q.eliminated, opt],
              selected: q.selected === opt ? null : q.selected,
            };
          }

          if (restrictSecondChange) {
            // Once changed once, no further bubble edits are allowed on this question
            if (q.revisionLocked) {
              return q;
            }
            // 1st selection on an unanswered row -> normal blue fill
            if (q.selected === null) {
              return {
                ...q,
                selected: opt,
                firstSelected: null,
                revisionLocked: false,
              };
            }
            // Clicking same bubble before any revision keeps it selected (or no-op)
            if (q.selected === opt) {
              return q;
            }
            // 2nd different choice -> keep 1st bubble blue with center horizontal line, new bubble solid blue, lock row
            return {
              ...q,
              firstSelected: q.selected,
              selected: opt,
              revisionLocked: true,
            };
          }

          return {
            ...q,
            selected: q.selected === opt ? null : opt,
          };
        })
      );
    },
    [elimMode, restrictSecondChange, submittedRecord]
  );

  const toggleFlag = useCallback((qNum: number) => {
    setQuestions((prev) =>
      prev.map((q) => (q.qNum === qNum ? { ...q, flagged: !q.flagged } : q))
    );
  }, []);

  // Keyboard navigation when focused inside OMR card
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!sheetRef.current?.contains(document.activeElement) && document.activeElement !== document.body) {
        return;
      }
      if (/^[1-5]$/.test(e.key)) {
        const num = Number(e.key);
        if (num <= scheme.choiceCount) {
          e.preventDefault();
          toggleChoice(activeQ, num);
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveQ((q) => Math.min(questionCount, q + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveQ((q) => Math.max(1, q - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveQ((q) => Math.min(questionCount, q + 10 <= questionCount ? q + 10 : q + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveQ((q) => Math.max(1, q - 10 >= 1 ? q - 10 : q - 1));
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFlag(activeQ);
      } else if (e.key.toLowerCase() === 'x') {
        e.preventDefault();
        setElimMode((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeQ, questionCount, scheme.choiceCount, toggleChoice, toggleFlag]);

  const applyAnswerKey = () => {
    const parsed = parseOmrAnswerKey(keyInput, questionCount, scheme.choiceCount);
    const totalDigits = keyInput.replace(/\D+/g, '').length;
    if (parsed.size === 0) {
      ctx.showToast(
        lang === 'si'
          ? `1 සිට ${scheme.choiceCount} දක්වා ඉලක්කම් අනුක්‍රමයක් ඇතුළත් කරන්න.`
          : `Enter digit sequence like "13524..." (1–${scheme.choiceCount}, one digit per question).`
      );
      return;
    }
    setQuestions((prev) =>
      prev.map((q) => ({
        ...q,
        correctOption: parsed.get(q.qNum) ?? q.correctOption ?? null,
      }))
    );
    setShowKeyBox(false);
    const skipped = totalDigits - parsed.size;
    ctx.showToast(
      lang === 'si'
        ? skipped > 0
          ? `ප්‍රශ්න ${parsed.size} සඳහා යතුර යෙදීය (ඉලක්කම් ${skipped} මඟහැරිණි).`
          : `ප්‍රශ්න ${parsed.size} සඳහා පිළිතුරු යතුර යෙදීය.`
        : skipped > 0
          ? `Applied key for ${parsed.size} questions (${skipped} out-of-range/extra digit(s) skipped).`
          : `Applied answer key for ${parsed.size} questions.`
    );
  };

  const gradeAndSave = () => {
    const withKeys = questions.filter((q) => q.correctOption != null);
    if (withKeys.length === 0) {
      setShowKeyBox(true);
      ctx.showToast(
        lang === 'si'
          ? 'ලකුණු කිරීමට පෙර පිළිතුරු යතුර ඇතුළත් කරන්න.'
          : 'Enter the digit answer key first to grade.'
      );
      return;
    }
    const scored = scoreOmrQuestions(questions, scheme);
    const canonicalSubj = canonicalizeSubjectName(subject, ctx.db);
    const record: OmrAttemptRecord = {
      id: `omr_${Date.now().toString(36)}`,
      title: title.trim() || canonicalSubj,
      subject: canonicalSubj,
      paperId: linkedPaperId,
      questionCount,
      scheme,
      questions,
      ...scored,
      durationSec: totalSec,
      takenAt: Date.now(),
    };

    const newMistakes: MistakeEntry[] = [];
    const newSamples: ConfidenceSample[] = [];
    for (const q of questions) {
      if (q.correctOption == null) continue;
      const isOk = q.selected === q.correctOption;
      if (q.confidencePct !== null) {
        newSamples.push({
          id: `cs_omr_${Date.now().toString(36)}_${q.qNum}`,
          domain: 'mock_exam',
          confidencePct: q.confidencePct,
          correct: isOk,
          ts: Date.now(),
        });
      }
      if (!isOk) {
        newMistakes.push({
          id: `mk_omr_${Date.now().toString(36)}_${q.qNum}`,
          subject: canonicalSubj,
          topic: (q.topic || 'MCQ').trim() || 'MCQ',
          prompt: `${record.title} — Q${q.qNum}`,
          userAns: q.selected == null ? 'Blank' : `${q.selected} (${LETTERS[q.selected - 1]})`,
          expectedAns: `${q.correctOption} (${LETTERS[q.correctOption - 1]})`,
          errorType: 'concept_gap',
          reason: `OMR Q${q.qNum} missed (${q.timeSpentSec}s spent)`,
          createdAt: Date.now(),
        });
      }
    }

    ctx.mutateDb((draft, p) =>
      practice.recordOmrSubmission(draft, { record, newMistakes, newSamples }, p)
    );

    setTimerRunning(false);
    setSubmittedRecord(record);
    ctx.showToast(
      lang === 'si'
        ? `ලකුණු: ${scored.score}/${scored.maxScore} (${scored.correctCount}✓, ${scored.wrongCount}✕, හිස් ${scored.blankCount})`
        : `Graded OMR: ${scored.score}/${scored.maxScore} (${scored.correctCount}✓, ${scored.wrongCount}✕, ${scored.blankCount} blank).`
    );
  };

  const resetSheet = () => {
    setQuestions(makeBlankQuestions(questionCount));
    setActiveQ(1);
    setTotalSec(0);
    setTimerRunning(true);
    setSubmittedRecord(null);
  };

  const createFsrsFromMissed = () => {
    if (!submittedRecord) return;
    const missed = submittedRecord.questions.filter(
      (q) => q.correctOption != null && q.selected !== q.correctOption
    );
    if (missed.length === 0) return;
    const cards: FsrsCard[] = missed.slice(0, 15).map((q) => ({
      id: `fc_omr_${Date.now().toString(36)}_${q.qNum}`,
      subject: submittedRecord.subject,
      tags: ['omr', (q.topic || 'mcq').toLowerCase()],
      front: `${submittedRecord.title} · Q${q.qNum} (${q.topic || 'MCQ'})`,
      back: `Correct bubble: ${q.correctOption} (${LETTERS[(q.correctOption || 1) - 1]})`,
      stability: 0.4,
      difficulty: 5,
      elapsedDays: 0,
      scheduledDays: 0,
      reps: 0,
      lapses: 0,
      state: 'new',
      dueAt: 0,
    }));
    ctx.mutateDb((draft) => practice.prependFsrsCards(draft, { cards }));
    ctx.showToast(
      lang === 'si'
        ? `වැරදුණු ප්‍රශ්න වලින් මතක කාඩ්පත් ${cards.length} ක් සාදන ලදී.`
        : `Created ${cards.length} FSRS cards from missed questions.`
    );
  };

  const activeItem = questions[activeQ - 1] || questions[0];
  const answeredCount = questions.filter((q) => q.selected !== null).length;

  const topicBreakdown = useMemo(() => {
    if (!submittedRecord) return [];
    const map = new Map<string, { correct: number; total: number; timeSec: number }>();
    for (const q of submittedRecord.questions) {
      if (q.correctOption == null) continue;
      const t = (q.topic || 'General').trim() || 'General';
      const cur = map.get(t) || { correct: 0, total: 0, timeSec: 0 };
      cur.total += 1;
      cur.timeSec += q.timeSpentSec;
      if (q.selected === q.correctOption) cur.correct += 1;
      map.set(t, cur);
    }
    return Array.from(map.entries()).map(([topic, val]) => ({ topic, ...val }));
  }, [submittedRecord]);

  return (
    <div ref={sheetRef} tabIndex={-1} className="space-y-3 outline-none">
      {/* Header & Controls */}
      <section className="glass-panel rounded-2xl p-3.5 space-y-3">
        <div className="row-between">
          <div className="section-heading">
            <ClipboardCheck className="accent-text h-4 w-4 shrink-0" />
            <span>{t('omr.title')}</span>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              · {answeredCount}/{questionCount}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {!hideHeaderTimer && (
              <>
                <span className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-xs font-bold tabular-nums">
                  <Clock className="h-3.5 w-3.5 accent-text" />
                  {fmtMinSec(totalSec)}
                </span>
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="glass-subtle rounded-lg p-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  title={timerRunning ? t('common.pause') : t('common.resume')}
                >
                  {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setRestrictSecondChange((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all duration-200 whitespace-nowrap ${
                restrictSecondChange
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                  : 'glass-subtle border-transparent text-slate-600 dark:text-slate-300'
              }`}
              title={t('omr.restrictHint')}
            >
              {restrictSecondChange ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              {t('omr.restrictOneChange')}
            </button>
            <button
              type="button"
              onClick={() => setElimMode((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all duration-200 whitespace-nowrap ${
                elimMode
                  ? 'border-amber-500/50 bg-amber-500/20 text-amber-400'
                  : 'glass-subtle border-transparent text-slate-600 dark:text-slate-300'
              }`}
              title={lang === 'si' ? 'වැරදි විකල්ප කපා හැරීමේ ප්‍රකාරය' : 'Toggle option elimination strike mode (Shortcut: X)'}
            >
              <Eraser className="h-3.5 w-3.5" />
              {elimMode
                ? lang === 'si'
                  ? 'කපා හරිමින්'
                  : 'Eliminating'
                : lang === 'si'
                  ? 'විකල්ප කපන්න'
                  : 'Eliminate'}
            </button>
            <button
              type="button"
              onClick={() => setShowKeyBox((v) => !v)}
              className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {lang === 'si' ? 'යතුර' : 'Key'}
            </button>
            {!submittedRecord ? (
              <button
                type="button"
                onClick={gradeAndSave}
                className="accent-btn rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
              >
                {t('omr.gradeNow')}
              </button>
            ) : (
              <button
                type="button"
                onClick={resetSheet}
                className="accent-btn inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('common.reset')}
              </button>
            )}
          </div>
        </div>

        {/* Metadata & Marking Scheme Config */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-6 text-xs">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={lang === 'si' ? 'ප්‍රශ්න පත්‍ර නාමය' : 'Paper title'}
            className="col-span-2 rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
          />
          <AppSelect
            value={subject}
            onValueChange={setSubject}
            ariaLabel={t('common.subject')}
            className="w-full"
            options={canonicalOptions.map((s) => ({
              value: s,
              label: getSubjectLabelI18n(s, lang, s),
            }))}
          />
          <div className="app-field flex items-center rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100">
            <span className="mr-1.5 text-[11px] text-slate-500 shrink-0">
              {t('omr.questionsCount')}:
            </span>
            <input
              type="number"
              min={1}
              max={100}
              value={questionCountDraft}
              onChange={(e) => {
                const raw = e.target.value;
                setQuestionCountDraft(raw);
                const parsed = Number(raw);
                if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 100) {
                  applyQuestionCount(parsed);
                }
              }}
              onBlur={() => applyQuestionCount(Number(questionCountDraft) || questionCount)}
              aria-label={t('omr.questionsCount')}
              className="w-full min-w-0 bg-transparent font-mono text-xs tabular-nums focus:outline-none"
            />
          </div>
          <AppSelect
            value={String(scheme.choiceCount)}
            onValueChange={(val) =>
              setScheme((s) => ({ ...s, choiceCount: Number(val) === 4 ? 4 : 5 }))
            }
            ariaLabel={lang === 'si' ? 'විකල්ප ගණන' : 'Choices'}
            className="w-full font-mono"
            options={[
              { value: '5', label: lang === 'si' ? '1–5 (විකල්ප පහ)' : '1–5 (A–E)' },
              { value: '4', label: lang === 'si' ? '1–4 (විකල්ප හතර)' : '1–4 (A–D)' },
            ]}
          />
          <AppSelect
            value={String(scheme.wrongMarks)}
            onValueChange={(val) =>
              setScheme((s) => ({ ...s, wrongMarks: Number(val) }))
            }
            ariaLabel={lang === 'si' ? 'වැරදි ලකුණු' : 'Wrong marks'}
            className="w-full font-mono"
            options={[
              { value: '0', label: lang === 'si' ? 'වැරදි: 0' : 'Wrong: 0' },
              { value: '-0.25', label: lang === 'si' ? 'වැරදි: -0.25' : 'Wrong: -0.25' },
              { value: '-0.5', label: lang === 'si' ? 'වැරදි: -0.5' : 'Wrong: -0.5' },
            ]}
          />
        </div>

        {showKeyBox && (
          <div className="glass-subtle rounded-xl p-3 space-y-2 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              {t('omr.answerKeyHint')}
            </div>
            <textarea
              rows={2}
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="1352569..."
              className="w-full rounded-lg border border-white/15 bg-slate-950/60 px-3 py-2 font-mono text-xs tracking-wider text-slate-100"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowKeyBox(false)}
                className="glass-panel rounded-lg px-3 py-1"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={applyAnswerKey}
                className="accent-btn rounded-lg px-3 py-1 font-semibold"
              >
                {t('common.apply')}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Active Question Inspector (Topic, Flag, Confidence, Time) */}
      <section className="glass-panel rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="row-wrap">
          <span className="font-mono font-bold text-sm accent-text">
            {lang === 'si' ? `ප්‍රශ්නය ${activeQ}` : `Q${activeQ}`}
          </span>
          <input
            type="text"
            value={activeItem?.topic || ''}
            onChange={(e) => {
              const val = e.target.value;
              setQuestions((prev) =>
                prev.map((q) => (q.qNum === activeQ ? { ...q, topic: val } : q))
              );
            }}
            placeholder={lang === 'si' ? 'මාතෘකාව (උදා: යාන්ත්‍ර විද්‍යාව)' : 'Topic tag (e.g. Mechanics)'}
            className="w-36 rounded-lg border border-white/15 bg-slate-950/60 px-2.5 py-1 text-xs"
          />
          <button
            type="button"
            onClick={() => toggleFlag(activeQ)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
              activeItem?.flagged ? 'bg-amber-500/20 text-amber-300' : 'glass-subtle text-slate-400'
            }`}
          >
            <Flag className="h-3 w-3" />
            {activeItem?.flagged
              ? t('omr.flagged')
              : lang === 'si'
                ? 'සලකුණු කරන්න'
                : 'Flag (F)'}
          </button>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            {activeItem?.timeSpentSec || 0} {t('common.secondsShort')}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <span className="text-[11px] text-slate-400 mr-1">
            {lang === 'si' ? 'විශ්වාසය:' : 'Conf:'}
          </span>
          {([50, 70, 90] as const).map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() =>
                setQuestions((prev) =>
                  prev.map((q) =>
                    q.qNum === activeQ
                      ? { ...q, confidencePct: q.confidencePct === pct ? null : pct }
                      : q
                  )
                )
              }
              className={`rounded-lg px-2 py-1 font-mono text-[11px] font-semibold ${
                activeItem?.confidencePct === pct
                  ? 'accent-btn'
                  : 'glass-subtle text-slate-400 hover:text-white'
              }`}
            >
              {pct}%
            </button>
          ))}
        </div>
      </section>

      {/* Post-Submit Analytics */}
      {submittedRecord && (
        <section className="glass-panel rounded-2xl p-4 space-y-3 border border-emerald-500/30">
          <div className="row-between">
            <div>
              <div className="text-xs text-slate-400">
                {lang === 'si'
                  ? `ගතවූ කාලය ${fmtMinSec(submittedRecord.durationSec)} · ලකුණු ක්‍රමය: +${scheme.correctMarks} / ${scheme.wrongMarks} / ${scheme.blankMarks}`
                  : `Completed in ${fmtMinSec(submittedRecord.durationSec)} · Marking: +${scheme.correctMarks} / ${scheme.wrongMarks} / ${scheme.blankMarks}`}
              </div>
              <h4 className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                {t('common.score')}: {submittedRecord.score} / {submittedRecord.maxScore} ·{' '}
                <span className="text-emerald-400">{submittedRecord.correctCount}✓</span>{' '}
                <span className="text-rose-400">{submittedRecord.wrongCount}✕</span>{' '}
                <span className="text-slate-400">
                  {submittedRecord.blankCount} {t('omr.blank')}
                </span>
              </h4>
            </div>
            {submittedRecord.wrongCount + submittedRecord.blankCount > 0 && (
              <button
                type="button"
                onClick={createFsrsFromMissed}
                className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold accent-text"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {lang === 'si' ? 'වැරදුණු ප්‍රශ්න මතක කාඩ්පත් වෙත' : 'Add Missed to FSRS'}
              </button>
            )}
          </div>

          {topicBreakdown.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {topicBreakdown.map((tb) => (
                <div key={tb.topic} className="glass-subtle rounded-xl p-2.5 text-xs">
                  <div className="flex items-center justify-between font-semibold">
                    <span>{tb.topic}</span>
                    <span className="font-mono tabular-nums">
                      {tb.correct}/{tb.total}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-slate-400">
                    {t('common.duration')}: {fmtMinSec(tb.timeSec)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Bubble Matrix */}
      <section className="glass-panel rounded-2xl p-3.5">
        <div className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
          {lang === 'si'
            ? `1–${scheme.choiceCount} යතුරු මඟින් බුබුළු තෝරන්න · ඊතල යතුරු මඟින් ගමන් කරන්න · ${restrictSecondChange ? 'එක් වෙනස් කිරීමේ අගුල සක්‍රීයයි (නිල් + මැද සුදු ඉර = පළමු පිළිතුර)' : 'නිදහස් සංස්කරණය'}`
            : `Keys 1–${scheme.choiceCount} bubble · Arrows navigate · F flag · X eliminate · ${restrictSecondChange ? '1-Revision lock active (blue + white mid-line = 1st choice)' : 'Free edits'}`}
        </div>
        <div
          className={`grid grid-cols-1 gap-2 ${
            compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 @3xl:grid-cols-5'
          }`}
        >
          {Array.from({ length: Math.ceil(questionCount / 10) }, (_, colIdx) => {
            const slice = questions.slice(colIdx * 10, colIdx * 10 + 10);
            return (
              <div key={colIdx} className="glass-subtle rounded-xl p-2 space-y-1.5">
                {slice.map((q) => {
                  const isActive = q.qNum === activeQ;
                  const gradedCorrect =
                    submittedRecord && q.correctOption != null && q.selected === q.correctOption;
                  const gradedWrong =
                    submittedRecord && q.correctOption != null && q.selected !== q.correctOption;
                  return (
                    <div
                      key={q.qNum}
                      onClick={() => setActiveQ(q.qNum)}
                      className={`flex items-center justify-between gap-1 rounded-lg px-1.5 py-1 transition-all duration-150 cursor-pointer ${
                        isActive
                          ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent-primary)]'
                          : 'hover:bg-white/5'
                      }`}
                    >
                      <span className="w-6 font-mono text-[11px] font-bold tabular-nums text-slate-400 flex items-center gap-0.5">
                        {String(q.qNum).padStart(2, '0')}
                        {q.flagged && <span className="text-amber-400">•</span>}
                      </span>

                      <div className="flex items-center gap-1">
                        {Array.from({ length: scheme.choiceCount }, (_, i) => i + 1).map((opt) => {
                          const isSelected = q.selected === opt;
                          const isFirstCanceled = q.firstSelected === opt;
                          const isElim = q.eliminated.includes(opt);
                          const isKey = submittedRecord && q.correctOption === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={Boolean(
                                !elimMode && restrictSecondChange && q.revisionLocked
                              )}
                              title={
                                isFirstCanceled
                                  ? lang === 'si'
                                    ? 'පළමු තේරීම (වෙනස් කිරීමෙන් පසු කපා හරින ලදී)'
                                    : 'Original selection (struck after 1 revision)'
                                  : q.revisionLocked && restrictSecondChange
                                    ? lang === 'si'
                                      ? 'එක් වෙනස් කිරීමකින් පසු අගුළු දමා ඇත'
                                      : 'Locked after 1 revision'
                                    : undefined
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveQ(q.qNum);
                                toggleChoice(q.qNum, opt);
                              }}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setQuestions((prev) =>
                                  prev.map((row) =>
                                    row.qNum === q.qNum
                                      ? {
                                          ...row,
                                          eliminated: row.eliminated.includes(opt)
                                            ? row.eliminated.filter((x) => x !== opt)
                                            : [...row.eliminated, opt],
                                        }
                                      : row
                                  )
                                );
                              }}
                              className={`relative h-6 w-6 rounded-full border font-mono text-[10px] font-bold transition-all duration-150 ${
                                isKey
                                  ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                                  : isSelected && gradedWrong
                                    ? 'border-rose-400 bg-rose-500 text-white'
                                    : isSelected
                                      ? 'border-blue-500 bg-blue-600 text-white shadow-sm'
                                      : isFirstCanceled
                                        ? 'border-blue-500 bg-blue-600 text-white'
                                        : isElim
                                          ? 'border-white/10 bg-white/5 text-slate-600 line-through opacity-40'
                                          : 'border-slate-400/40 text-slate-300 hover:border-blue-400'
                              }`}
                            >
                              {opt}
                              {isFirstCanceled && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-x-0.5 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-white"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {submittedRecord && q.correctOption != null && (
                        <span className="w-4 flex justify-end">
                          {gradedCorrect ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-rose-400" />
                          )}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

const OmrSheetPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => (
  <OmrSheetWorkspace ctx={ctx} />
);

export const omrSheetToolPlugin: ToolPlugin = {
  id: 'omr_sheet',
  name: 'OMR MCQ Sheet',
  shortName: 'OMR',
  subtitle: 'Custom bubble sheet, 1-change lock & grading',
  description:
    'Keyboard-driven 1–100 × 1–5 OMR bubble sheet with 1-change revision lock, sequential-digit answer keys, elimination, per-question timing, and negative marking.',
  category: 'exam',
  icon: ClipboardCheck,
  defaultEnabled: false,
  getStatus: ({ db }) => {
    const count = (db.omrAttempts || []).length;
    return {
      label: count > 0 ? `${count} graded` : 'Ready',
      active: false,
    };
  },
  render: (ctx) => <OmrSheetPanel ctx={ctx} />,
};
