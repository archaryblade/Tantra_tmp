import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Brain,
  Calculator,
  CheckCircle2,
  Dices,
  Layers,
  Plus,
  RefreshCw,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { MathText } from '../components/MathText.tsx';
import { AppSelect } from '../components/ui.tsx';
import {
  canonicalizeSubjectName,
  getCanonicalSubjectOptions,
  getEducationScopeLabel,
} from '../lib/examPrep.ts';
import { getSubjectLabelI18n } from '../lib/i18n.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { practice, progress } from '../commands/index.ts';
import {
  computeCalibrationStats,
  detectMistakePattern,
  evaluateNumericAnswer,
  generateMentalMathDrill,
  generateParametricProblem,
  getBuiltinFsrsCards,
  localizeFsrsCard,
  scheduleFsrsCard,
  updateMentalElo,
  type FsrsRating,
  type GraphSpec,
  type MentalSkillKey,
  type PracticeProblemMode,
} from '../lib/practiceEngine.ts';
import { getSpringForLevel } from '../lib/themes.ts';
import { appendSignedAuditEntry } from '../lib/trustAndGraph.ts';
import type { FsrsCard, MentalMathElo, MistakeEntry } from '../types.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';

type PracticeTab = 'parametric' | 'mental' | 'fsrs' | 'calibration';

const DEFAULT_ELO: MentalMathElo = {
  arithmetic: 1200,
  squares: 1200,
  logs: 1200,
  units: 1200,
};

const MISTAKE_LABELS: Record<MistakeEntry['errorType'], { label: string; labelSi: string; cls: string }> = {
  unit_slip: { label: 'Unit Slip (10^k)', labelSi: 'ඒකක දෝෂය (10^)', cls: 'text-amber-500 border-amber-500/40 bg-amber-500/10' },
  sign_error: { label: 'Sign Error (+/-)', labelSi: 'ලකුණු දෝෂය (+/-)', cls: 'text-rose-500 border-rose-500/40 bg-rose-500/10' },
  transcription_error: { label: 'Digit Swap', labelSi: 'ඉලක්කම් මාරුව', cls: 'text-orange-500 border-orange-500/40 bg-orange-500/10' },
  skipped_step: { label: 'Skipped Step', labelSi: 'පියවර මඟහැරීම', cls: 'text-sky-500 border-sky-500/40 bg-sky-500/10' },
  concept_gap: { label: 'Formula / Setup', labelSi: 'සූත්‍ර / සැකසුම් දෝෂය', cls: 'text-purple-500 border-purple-500/40 bg-purple-500/10' },
  speed_timeout: { label: 'Speed / Timeout', labelSi: 'වේගය / කාලය මදි', cls: 'text-amber-500 border-amber-500/40 bg-amber-500/10' },
  careless_slip: { label: 'Careless Slip', labelSi: 'අතපසුවීම', cls: 'text-rose-500 border-rose-500/40 bg-rose-500/10' },
  marking_keyword: { label: 'Marking Keyword', labelSi: 'ලකුණු පද', cls: 'text-indigo-500 border-indigo-500/40 bg-indigo-500/10' },
};

const MODE_LABELS: Array<[PracticeProblemMode, string, string]> = [
  ['all', 'Mixed', 'මිශ්‍ර'],
  ['formula', 'Formula', 'සූත්‍ර'],
  ['scaling', 'Scaling', 'පරිමාණ'],
  ['chained', 'Chained', 'දාම ගැටලු'],
  ['wrong_step', 'Wrong Step', 'වැරදි පියවර'],
  ['graph', 'Graph', 'ප්‍රස්තාර'],
  ['chemistry', 'Chem Rules', 'රසායන නීති'],
  ['maths', 'Maths', 'ගණිතය'],
  ['mistake_twin', 'Twin', 'නිවුන් ගැටලු'],
];

const ProblemCanvasPlot: React.FC<{ spec: GraphSpec; revealFit?: boolean }> = ({
  spec,
  revealFit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const c2d = cv.getContext('2d');
    if (!c2d) return;

    const W = cv.width;
    const H = cv.height;
    const padL = 44;
    const padR = 16;
    const padT = 16;
    const padB = 32;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const toPx = (x: number, y: number) => ({
      px: padL + (x / Math.max(1, spec.xMax)) * plotW,
      py: padT + plotH - (y / Math.max(1, spec.yMax)) * plotH,
    });

    c2d.clearRect(0, 0, W, H);
    c2d.fillStyle = '#0f172a';
    c2d.fillRect(0, 0, W, H);

    // Grid
    c2d.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    c2d.lineWidth = 1;
    for (let i = 1; i <= 5; i++) {
      const gx = padL + (i / 5) * plotW;
      const gy = padT + (i / 5) * plotH;
      c2d.beginPath();
      c2d.moveTo(gx, padT);
      c2d.lineTo(gx, padT + plotH);
      c2d.stroke();
      c2d.beginPath();
      c2d.moveTo(padL, gy);
      c2d.lineTo(padL + plotW, gy);
      c2d.stroke();
    }

    // Axes
    c2d.strokeStyle = 'rgba(226, 232, 240, 0.6)';
    c2d.lineWidth = 1.5;
    c2d.beginPath();
    c2d.moveTo(padL, padT);
    c2d.lineTo(padL, padT + plotH);
    c2d.lineTo(padL + plotW, padT + plotH);
    c2d.stroke();

    // Axis ticks & labels
    c2d.fillStyle = '#94a3b8';
    c2d.font = '11px monospace';
    c2d.textAlign = 'center';
    for (let i = 0; i <= 4; i++) {
      const xv = Number(((i / 4) * spec.xMax).toFixed(1));
      const { px } = toPx(xv, 0);
      c2d.fillText(String(xv), px, padT + plotH + 14);
    }
    c2d.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
      const yv = Number(((i / 4) * spec.yMax).toFixed(1));
      const { py } = toPx(0, yv);
      c2d.fillText(String(yv), padL - 6, py + 4);
    }

    c2d.fillStyle = '#cbd5e1';
    c2d.textAlign = 'center';
    c2d.fillText(spec.xLabel, padL + plotW / 2, H - 4);
    c2d.save();
    c2d.translate(12, padT + plotH / 2);
    c2d.rotate(-Math.PI / 2);
    c2d.fillText(spec.yLabel, 0, 0);
    c2d.restore();

    if (spec.type === 'vt_area' || spec.type === 'vt_accel') {
      c2d.fillStyle = 'rgba(56, 189, 248, 0.16)';
      c2d.strokeStyle = '#38bdf8';
      c2d.lineWidth = 2.5;
      c2d.beginPath();
      spec.points.forEach((pt, idx) => {
        const { px, py } = toPx(pt.x, pt.y);
        if (idx === 0) c2d.moveTo(px, py);
        else c2d.lineTo(px, py);
      });
      c2d.stroke();
      c2d.closePath();
      c2d.fill();
    }

    // Points + coordinates
    for (const pt of spec.points) {
      const { px, py } = toPx(pt.x, pt.y);
      c2d.fillStyle = '#34d399';
      c2d.beginPath();
      c2d.arc(px, py, 4, 0, Math.PI * 2);
      c2d.fill();
      c2d.fillStyle = '#e2e8f0';
      c2d.font = '10px monospace';
      c2d.textAlign = 'left';
      c2d.fillText(`(${pt.x},${pt.y})`, px + 5, py - 5);
    }

    if (revealFit && spec.fitLine) {
      const p0 = toPx(0, spec.fitLine.intercept);
      const p1 = toPx(spec.xMax, spec.fitLine.slope * spec.xMax + spec.fitLine.intercept);
      c2d.strokeStyle = '#f59e0b';
      c2d.lineWidth = 2;
      c2d.setLineDash([5, 4]);
      c2d.beginPath();
      c2d.moveTo(p0.px, p0.py);
      c2d.lineTo(p1.px, p1.py);
      c2d.stroke();
      c2d.setLineDash([]);
    }
  }, [spec, revealFit]);

  return (
    <canvas
      ref={canvasRef}
      width={460}
      height={210}
      className="w-full max-w-lg rounded-xl border border-white/10"
    />
  );
};

const PracticeLabPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const [tab, setTab] = useState<PracticeTab>('parametric');
  const isReduced = ctx.animations === 'reduced';
  const springTransition = getSpringForLevel(ctx.animations);

  const canonicalSubjects = useMemo(
    () => getCanonicalSubjectOptions(ctx.db, ctx.plan, false),
    [ctx.db, ctx.plan]
  );
  const canonicalOptionsWithGeneral = useMemo(
    () => getCanonicalSubjectOptions(ctx.db, ctx.plan, true),
    [ctx.db, ctx.plan]
  );
  const eduLevel = ctx.db.academicProfile?.educationLevel || 'al';
  const scopeLabel = getEducationScopeLabel(ctx.db);

  // 1. Seeded Generator state
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [problemMode, setProblemMode] = useState<PracticeProblemMode>('all');
  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 89999) + 10000);
  const [seedInput, setSeedInput] = useState<string>(() => String(seed));
  const [answerInput, setAnswerInput] = useState('');
  const [selectedMcq, setSelectedMcq] = useState<number | null>(null);
  const [confidence, setConfidence] = useState<50 | 70 | 90 | null>(null);
  const [confidenceNeededWarn, setConfidenceNeededWarn] = useState(false);
  const [sessionStreak, setSessionStreak] = useState(0);
  const [problemFeedback, setProblemFeedback] = useState<{
    correct: boolean;
    message: string;
    sigFigTip?: string | null;
    errorType?: MistakeEntry['errorType'];
  } | null>(null);

  const mistakes = ctx.db.mistakeNotebook || [];
  const problem = useMemo(
    () => generateParametricProblem(seed, subjectFilter, eduLevel, problemMode, mistakes, lang),
    [seed, subjectFilter, eduLevel, problemMode, mistakes, lang]
  );

  const loadNewProblem = (nextSeed?: number) => {
    const s = nextSeed ?? Math.floor(Math.random() * 89999) + 10000;
    setSeed(s);
    setSeedInput(String(s));
    setAnswerInput('');
    setSelectedMcq(null);
    setConfidence(null);
    setConfidenceNeededWarn(false);
    setProblemFeedback(null);
  };

  const checkProblemAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (confidence === null) {
      setConfidenceNeededWarn(true);
      ctx.showToast(
        isSi
          ? 'පරීක්ෂා කිරීමට පෙර ඔබගේ විශ්වාසනීයත්වය (50%, 70%, 90%) තෝරන්න.'
          : 'Pick your confidence (50%, 70%, or 90%) before checking.'
      );
      return;
    }
    setConfidenceNeededWarn(false);

    let ok = false;
    let userAnsText = '';
    let expectedAnsText = '';
    let sigFigTip: string | null = null;
    let mistake: { errorType: MistakeEntry['errorType']; reason: string } | null = null;

    if (problem.answerKind === 'mcq') {
      if (selectedMcq === null) {
        ctx.showToast(isSi ? 'පරීක්ෂා කිරීමට පෙර විකල්පයක් තෝරන්න.' : 'Select an option before checking.');
        return;
      }
      ok = selectedMcq === problem.expected;
      userAnsText = problem.options?.[selectedMcq] || String(selectedMcq + 1);
      expectedAnsText = problem.options?.[problem.expected] || String(problem.expected + 1);
      if (!ok) {
        mistake = {
          errorType: 'concept_gap',
          reason: problem.stepsLatex[0] || (isSi ? 'තෝරාගත් විකල්පය නිවැරදි පිළිතුරෙන් වෙනස් විය.' : 'Selected option differed from correct answer.'),
        };
      }
    } else {
      const evalRes = evaluateNumericAnswer(
        answerInput,
        problem.expected,
        problem.tolerancePct,
        problem.expectedSigFigs,
        lang
      );
      if (!evalRes.validNumber) {
        ctx.showToast(isSi ? 'වලංගු සංඛ්‍යාත්මක පිළිතුරක් ඇතුළත් කරන්න.' : 'Enter a valid numeric answer.');
        return;
      }
      ok = evalRes.isCorrect;
      sigFigTip = evalRes.sigFigTip;
      userAnsText = answerInput.trim();
      expectedAnsText = `${problem.expected}${problem.unit ? ` ${problem.unit}` : ''}`;
      if (!ok) {
        mistake = detectMistakePattern(evalRes.parsed, problem.expected, problem.intermediateValues, lang);
      }
    }

    setSessionStreak((s) => (ok ? s + 1 : 0));
    setProblemFeedback({
      correct: ok,
      message: ok ? (isSi ? `නිවැරදියි! (${expectedAnsText})` : `Correct! (${expectedAnsText})`) : mistake!.reason,
      sigFigTip,
      errorType: mistake?.errorType,
    });

    // Record confidence sample + wrong-answer mistake synchronously before audit hash
    const mistakeEntry: MistakeEntry | undefined =
      !ok && mistake
        ? {
            id: `mk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 4)}`,
            subject: canonicalizeSubjectName(problem.subject, ctx.db),
            topic: problem.topic,
            prompt: problem.promptLatex,
            userAns: userAnsText,
            expectedAns: expectedAnsText,
            errorType: mistake.errorType,
            reason: mistake.reason,
            seed: problem.seed,
            createdAt: Date.now(),
          }
        : undefined;
    const attemptArgs = { confidencePct: confidence, correct: ok, mistakeEntry };
    ctx.mutateDb((draft) => practice.recordPracticeAttempt(draft, attemptArgs));

    void appendSignedAuditEntry(
      ctx.db.auditChain,
      'practice',
      `${problem.subject} #${problem.seed}: ${ok ? 'Solved' : mistake?.errorType || 'Missed'}`
    ).then((nextChain) => {
      ctx.mutateDb((draft) => progress.setAuditChain(draft, { chain: nextChain }));
    });
  };

  // 2. Elo Mental Math Drills state
  const elo = ctx.db.mentalMathElo || DEFAULT_ELO;
  const [skill, setSkill] = useState<MentalSkillKey>('arithmetic');
  const [drill, setDrill] = useState(() => generateMentalMathDrill('arithmetic', elo.arithmetic, lang));
  const [drillStartedAt, setDrillStartedAt] = useState(() => Date.now());
  const [drillInput, setDrillInput] = useState('');
  const [drillMsg, setDrillMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setDrill(generateMentalMathDrill(skill, elo[skill], lang));
  }, [lang, skill]); // eslint-disable-line react-hooks/exhaustive-deps

  const nextDrill = (nextSkill = skill, nextEloMap = elo) => {
    setDrill(generateMentalMathDrill(nextSkill, nextEloMap[nextSkill], lang));
    setDrillStartedAt(Date.now());
    setDrillInput('');
  };

  const submitDrill = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(drillInput.trim());
    if (!drillInput.trim() || !Number.isFinite(num)) return;
    const elapsedMs = Date.now() - drillStartedAt;
    const ok = Math.abs(num - drill.expected) <= Math.max(0.02, Math.abs(drill.expected) * 0.015);
    const oldElo = elo[skill];
    const nextEloVal = updateMentalElo(oldElo, ok, elapsedMs);
    const delta = nextEloVal - oldElo;
    const nextMap = { ...elo, [skill]: nextEloVal };

    const drillMistake: MistakeEntry | undefined = !ok
      ? (() => {
          const m = detectMistakePattern(num, drill.expected, [], lang);
          return {
            id: `mk_mm_${Date.now().toString(36)}`,
            subject: 'Maths',
            topic: `Mental Math (${skill})`,
            prompt: drill.promptLatex,
            userAns: drillInput.trim(),
            expectedAns: String(drill.expected),
            errorType: m.errorType,
            reason: m.reason,
            createdAt: Date.now(),
          };
        })()
      : undefined;
    ctx.mutateDb((draft) =>
      practice.recordMentalMathDrill(draft, { nextElo: nextMap, mistake: drillMistake })
    );
    setDrillMsg({
      ok,
      text: isSi
        ? `${ok ? '✓' : `✕ පිළිතුර: ${drill.expected}`} · ශ්‍රේණිය ${oldElo} → ${nextEloVal} (${
            delta >= 0 ? `+${delta}` : delta
          }) · ${(elapsedMs / 1000).toFixed(1)} ${t('common.secondsShort')}`
        : `${ok ? '✓' : `✕ Key: ${drill.expected}`} · Elo ${oldElo} → ${nextEloVal} (${
            delta >= 0 ? `+${delta}` : delta
          }) · ${(elapsedMs / 1000).toFixed(1)}s`,
    });
    nextDrill(skill, nextMap);
  };

  // 3. FSRS Spaced Repetition Deck
  const fsrsDeck: FsrsCard[] = useMemo(() => {
    const saved = (ctx.db.fsrsCards || []).map((c) => localizeFsrsCard(c, lang));
    const savedIds = new Set(saved.map((c) => c.id));
    return [...saved, ...getBuiltinFsrsCards(lang).filter((b) => !savedIds.has(b.id))];
  }, [ctx.db.fsrsCards, lang]);

  const nowMs = Date.now();
  const dueCards = useMemo(
    () => fsrsDeck.filter((c) => c.dueAt <= nowMs).sort((a, b) => a.dueAt - b.dueAt),
    [fsrsDeck, nowMs]
  );
  const currentCard = dueCards[0] || fsrsDeck[0] || null;
  const [flipped, setFlipped] = useState(false);
  const [showAddCard, setShowAddCard] = useState(false);
  const [cardSubj, setCardSubj] = useState(() => canonicalOptionsWithGeneral[0] || 'Physics');
  const [cardTags, setCardTags] = useState('');
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');

  const rateCurrentCard = async (rating: FsrsRating) => {
    if (!currentCard) return;
    const updated = scheduleFsrsCard(currentCard, rating);
    const nextChain = await appendSignedAuditEntry(
      ctx.db.auditChain,
      'fsrs_review',
      `FSRS ${updated.subject}: next in ${updated.scheduledDays}d`
    );
    ctx.mutateDb((draft) =>
      practice.rateFsrsCard(draft, { updatedCard: updated, rating, nextChain })
    );
    setFlipped(false);
    ctx.showToast(
      updated.scheduledDays === 0
        ? isSi
          ? 'මිනිත්තු 10 කින් නැවත පෙන්වීමට සැලසුම් විය.'
          : 'Re-queued for 10m review'
        : isSi
          ? `ඊළඟ සමාලෝචනය දින ${updated.scheduledDays} කින් සැලසුම් විය.`
          : `Scheduled next review in ${updated.scheduledDays} day${updated.scheduledDays === 1 ? '' : 's'}.`
    );
  };

  const addCustomFsrsCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardFront.trim() || !cardBack.trim()) return;
    const tags = cardTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 6);
    const item: FsrsCard = {
      id: `fc_${Date.now().toString(36)}`,
      subject: canonicalizeSubjectName(cardSubj, ctx.db),
      tags: tags.length > 0 ? tags : undefined,
      front: cardFront.trim(),
      back: cardBack.trim(),
      stability: 0.4,
      difficulty: 5,
      elapsedDays: 0,
      scheduledDays: 0,
      reps: 0,
      lapses: 0,
      state: 'new',
      dueAt: 0,
    };
    ctx.mutateDb((draft) => practice.prependFsrsCards(draft, { cards: [item] }));
    setCardFront('');
    setCardBack('');
    setCardTags('');
    setShowAddCard(false);
    ctx.showToast(isSi ? 'නව මතක කාඩ්පත එක් කරන ලදී.' : 'Added FSRS flashcard.');
  };

  const todayStats = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const minTs = startOfDay.getTime();
    const samples = (ctx.db.confidenceSamples || []).filter(
      (s) => s.domain === 'practice' && s.ts >= minTs
    );
    const correctCount = samples.filter((s) => s.correct).length;
    return {
      total: samples.length,
      pct: samples.length > 0 ? Math.round((correctCount / samples.length) * 100) : null,
    };
  }, [ctx.db.confidenceSamples]);

  const calibStats = useMemo(
    () => computeCalibrationStats(ctx.db.confidenceSamples || [], lang),
    [ctx.db.confidenceSamples, lang]
  );

  return (
    <div className="space-y-4">
      <section className="glass-panel rounded-2xl p-4">
        <div className="row-between">
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Brain className="accent-text h-4 w-4 shrink-0" />
            <span>{isSi ? 'පුහුණු හා ස්මාර්ට් මතක විද්‍යාගාරය' : 'Practice & FSRS Lab'}</span>
            {!isSi && (
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                · {scopeLabel}
              </span>
            )}
          </div>
          <div className="glass-subtle inline-flex flex-wrap items-center gap-1 rounded-xl p-1 text-xs">
            {(
              [
                ['parametric', isSi ? 'ගැටලු' : 'Problems', Dices],
                ['mental', isSi ? 'මනෝ ගණිතය' : 'Mental Math', Zap],
                ['fsrs', isSi ? `මතක කාඩ් (${dueCards.length})` : `FSRS (${dueCards.length})`, Layers],
                ['calibration', isSi ? `වැරදි (${mistakes.length})` : `Mistakes (${mistakes.length})`, AlertCircle],
              ] as Array<[PracticeTab, string, React.ComponentType<{ className?: string }>]>
            ).map(([k, label, Icon]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium whitespace-nowrap transition-colors ${
                  tab === k
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-b-2 border-[var(--accent-primary)]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {tab === 'parametric' && (
        <div className="space-y-4">
          <section className="glass-panel panel-card">
            <div className="row-between">
              <div className="glass-subtle inline-flex flex-wrap gap-1 rounded-xl p-1 text-xs">
                {['All', ...canonicalSubjects].map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => {
                      setSubjectFilter(sub);
                      loadNewProblem();
                    }}
                    className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                      subjectFilter === sub
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)]'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {sub === 'All' ? t('common.all') : getSubjectLabelI18n(sub, lang, sub)}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-500">{isSi ? 'අංකය' : 'Seed'}</span>
                <input
                  type="number"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                  className="w-20 rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    const s = Math.max(1, Math.round(Number(seedInput) || seed));
                    loadNewProblem(s);
                  }}
                  className="glass-subtle rounded-lg px-2.5 py-1 font-medium text-slate-700 dark:text-slate-200"
                >
                  {isSi ? 'නැවත' : 'Replay'}
                </button>
                <button
                  type="button"
                  onClick={() => loadNewProblem()}
                  className="accent-btn inline-flex items-center gap-1 rounded-lg px-3 py-1 font-semibold"
                >
                  <RefreshCw className="h-3 w-3" />
                  {t('common.next')}
                </button>
              </div>
            </div>

            {/* Algorithmic Generator Modes */}
            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              {MODE_LABELS.map(([m, label, labelSi]) => (
                <button
                  key={m}
                  type="button"
                  disabled={m === 'mistake_twin' && mistakes.length === 0}
                  onClick={() => {
                    setProblemMode(m);
                    loadNewProblem();
                  }}
                  className={`rounded-lg px-2.5 py-1 font-medium transition-colors whitespace-nowrap disabled:opacity-35 ${
                    problemMode === m
                      ? 'accent-btn'
                      : 'glass-subtle text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isSi ? labelSi : label}
                </button>
              ))}
            </div>

            <div className="glass-subtle rounded-xl p-4 space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {getSubjectLabelI18n(problem.subject, lang, problem.subject)} · {problem.topic} · #{problem.seed}
              </div>
              <div className="text-sm leading-relaxed text-slate-900 dark:text-slate-100">
                <MathText text={problem.promptLatex} />
              </div>
              {problem.graphSpec && (
                <div className="pt-1">
                  <ProblemCanvasPlot
                    spec={problem.graphSpec}
                    revealFit={Boolean(problemFeedback)}
                  />
                </div>
              )}
              {problem.answerKind === 'mcq' && problem.options && (
                <div className="space-y-1.5 pt-1">
                  {problem.options.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedMcq(idx)}
                      className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                        selectedMcq === idx
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] font-semibold text-white'
                          : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <span className="font-mono font-bold">
                        {isSi ? `${idx + 1}.` : `${String.fromCharCode(65 + idx)}.`}
                      </span>
                      <MathText text={opt} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={checkProblemAnswer} className="flex flex-wrap items-center gap-2.5">
              {problem.answerKind === 'numeric' && (
                <input
                  type="text"
                  inputMode="decimal"
                  value={answerInput}
                  onChange={(e) => setAnswerInput(e.target.value)}
                  placeholder={`${isSi ? 'පිළිතුර' : 'Answer'}${problem.unit ? ` (${problem.unit})` : ''}...`}
                  className="w-48 rounded-xl border border-slate-300/70 bg-white/80 px-3 py-2 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              )}
              <div
                className={`glass-subtle inline-flex items-center gap-1 rounded-xl p-1 text-xs ${
                  confidenceNeededWarn ? 'ring-1 ring-amber-500' : ''
                }`}
              >
                <span className="px-1.5 text-[11px] text-slate-500">
                  {isSi ? 'විශ්වාසය' : 'Confidence'}{confidence === null ? '*' : ''}:
                </span>
                {([50, 70, 90] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setConfidence(c);
                      setConfidenceNeededWarn(false);
                    }}
                    className={`rounded-lg px-2 py-1 font-mono font-semibold transition-colors ${
                      confidence === c ? 'accent-btn' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {c}%
                  </button>
                ))}
              </div>
              <button type="submit" className="accent-btn rounded-xl px-4 py-2 text-xs font-semibold">
                {isSi ? 'පරීක්ෂා කරන්න' : 'Check'}
              </button>
            </form>

            {confidenceNeededWarn && (
              <div className="text-xs font-medium text-amber-500">
                {isSi
                  ? 'නිරවද්‍යතා විශ්ලේෂණය නිවැරදිව තබා ගැනීමට පළමුව ඔබගේ විශ්වාසනීයත්වය (50%, 70%, 90%) තෝරන්න.'
                  : 'Select your confidence level (50%, 70%, or 90%) first so Brier calibration stays unbiased.'}
              </div>
            )}

            {problemFeedback && (
              <div
                className={`glass-subtle rounded-xl border p-4 space-y-2 text-xs ${
                  problemFeedback.correct ? 'border-emerald-500/40' : 'border-rose-500/40'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2 font-semibold">
                  {problemFeedback.correct ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-rose-500" />
                  )}
                  <span className="text-slate-900 dark:text-white">{problemFeedback.message}</span>
                  {problemFeedback.errorType && (
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                        MISTAKE_LABELS[problemFeedback.errorType].cls
                      }`}
                    >
                      {isSi
                        ? MISTAKE_LABELS[problemFeedback.errorType].labelSi
                        : MISTAKE_LABELS[problemFeedback.errorType].label}
                    </span>
                  )}
                </div>
                {problemFeedback.sigFigTip && (
                  <div className="text-[11px] text-amber-400">{problemFeedback.sigFigTip}</div>
                )}
                <div className="space-y-1 border-t border-slate-200/60 pt-2 text-slate-700 dark:border-white/10 dark:text-slate-300">
                  {problem.stepsLatex.map((st, idx) => (
                    <div key={idx}>
                      <MathText text={st.includes('$') ? st : `$$${st}$$`} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="glass-panel rounded-2xl p-4 space-y-1">
              <div className="muted-xs">
                {isSi ? 'පුහුණු අඛණ්ඩතාව' : 'Practice Streak'}
              </div>
              <div className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {isSi ? `විසඳූ ${sessionStreak}` : `${sessionStreak} solved`}
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-4 space-y-1">
              <div className="muted-xs">
                {isSi ? 'අද නිරවද්‍යතාව' : "Today's Accuracy"}
              </div>
              <div className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {todayStats.pct !== null
                  ? `${todayStats.pct}% (${todayStats.total})`
                  : isSi
                    ? 'තවම නැත'
                    : 'No checks yet'}
              </div>
            </div>
            <div className="glass-panel flex items-center justify-between gap-2 rounded-2xl p-4">
              <div className="min-w-0">
                <div className="muted-xs">
                  {isSi ? 'මීළඟ මතක කාඩ්පත' : 'Next Due FSRS'}
                </div>
                <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {dueCards[0]
                    ? `${getSubjectLabelI18n(dueCards[0].subject, lang, dueCards[0].subject)}: ${dueCards[0].front}`
                    : isSi
                      ? 'සියල්ල සම්පූර්ණයි'
                      : 'All caught up'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('fsrs')}
                className="glass-subtle shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold accent-text hover:brightness-110 whitespace-nowrap"
              >
                {isSi ? `සමාලෝචන (${dueCards.length})` : `Review (${dueCards.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'mental' && (
        <section className="glass-panel panel-card">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                ['arithmetic', isSi ? 'අංක ගණිතය' : 'Arithmetic'],
                ['squares', isSi ? 'වර්ග සංඛ්‍යා' : 'Squares'],
                ['logs', isSi ? 'ලඝුගණක' : 'Logs'],
                ['units', isSi ? 'ඒකක පරිවර්තනය' : 'Unit Conv'],
              ] as Array<[MentalSkillKey, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setSkill(k);
                  setDrillMsg(null);
                  nextDrill(k, elo);
                }}
                className={`rounded-xl p-3 text-left transition-all ${
                  skill === k
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-b-2 border-[var(--accent-primary)]'
                    : 'glass-subtle text-slate-800 dark:text-slate-200'
                }`}
              >
                <div className="text-xs font-semibold">{label}</div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                  {isSi ? `ශ්‍රේණිය ${elo[k]}` : `Elo ${elo[k]}`}
                </div>
              </button>
            ))}
          </div>

          <div className="glass-subtle rounded-xl p-6 text-center space-y-3">
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              <MathText text={drill.promptLatex} />
            </div>
            <div className="muted-xs">
              <MathText text={drill.hint} />
            </div>
            <form onSubmit={submitDrill} className="mx-auto flex max-w-xs items-center gap-2 pt-2">
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={drillInput}
                onChange={(e) => setDrillInput(e.target.value)}
                placeholder={isSi ? 'අගය...' : 'Value...'}
                className="flex-1 rounded-xl border border-slate-300/70 bg-white/90 px-3 py-2 text-center font-mono text-sm text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
              <button type="submit" className="accent-btn rounded-xl px-4 py-2 text-xs font-semibold">
                {isSi ? 'යවන්න' : 'Go'}
              </button>
            </form>
            {drillMsg && (
              <div
                className={`font-mono text-xs font-semibold ${
                  drillMsg.ok ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {drillMsg.text}
              </div>
            )}
          </div>
        </section>
      )}

      {tab === 'fsrs' && (
        <section className="glass-panel panel-card">
          <div className="row-between">
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {isSi
                ? `ස්මාර්ට් මතක පද්ධතිය · නියමිත ${dueCards.length} / මුළු කාඩ්පත් ${fsrsDeck.length}`
                : `FSRS-4.5 · ${dueCards.length} due / ${fsrsDeck.length} total cards`}
            </div>
            <button
              type="button"
              onClick={() => setShowAddCard((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                showAddCard
                  ? 'glass-subtle text-slate-800 dark:text-slate-100'
                  : 'accent-btn'
              }`}
            >
              {showAddCard ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {showAddCard ? t('common.close') : isSi ? 'නව කාඩ්පතක්' : 'New Card'}
            </button>
          </div>

          <AnimatePresence initial={false}>
            {showAddCard && (
              <motion.form
                initial={isReduced ? false : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={isReduced ? undefined : { opacity: 0, y: -6 }}
                transition={springTransition}
                onSubmit={addCustomFsrsCard}
                className="glass-subtle rounded-xl p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {isSi ? 'නව මතක කාඩ්පතක්' : 'New FSRS Flashcard'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddCard(false)}
                    title={t('common.close')}
                    className="rounded-lg p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <AppSelect
                    value={cardSubj}
                    onValueChange={setCardSubj}
                    ariaLabel={t('common.subject')}
                    className="w-full"
                    options={canonicalOptionsWithGeneral.map((opt) => ({
                      value: opt,
                      label: getSubjectLabelI18n(opt, lang, opt),
                    }))}
                  />
                  <input
                    type="text"
                    placeholder={isSi ? 'ටැග් (විකල්ප, කොමාවෙන් වෙන් කරන්න)' : '#tags (optional, comma separated)'}
                    value={cardTags}
                    onChange={(e) => setCardTags(e.target.value)}
                    className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                </div>
                <input
                  type="text"
                  placeholder={isSi ? 'ඉදිරිපස ප්‍රශ්නය (ගණිත සූත්‍ර සහිතව)' : 'Front prompt (supports $KaTeX$)'}
                  value={cardFront}
                  onChange={(e) => setCardFront(e.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder={isSi ? 'පසුපස පිළිතුර (ගණිත සූත්‍ර සහිතව)' : 'Back answer (supports $KaTeX$)'}
                    value={cardBack}
                    onChange={(e) => setCardBack(e.target.value)}
                    required
                    className="flex-1 rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                  <button type="submit" className="accent-btn rounded-lg px-4 py-1.5 text-xs font-semibold">
                    {t('common.save')}
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {currentCard && (
            <div className="glass-subtle rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between font-mono text-[11px] text-slate-500">
                <span>
                  {getSubjectLabelI18n(canonicalizeSubjectName(currentCard.subject, ctx.db), lang, currentCard.subject)} ·{' '}
                  {isSi
                    ? currentCard.state === 'new'
                      ? 'නව'
                      : currentCard.state === 'review'
                        ? 'සමාලෝචන'
                        : 'ඉගෙනුම්'
                    : currentCard.state.toUpperCase()}
                  {currentCard.tags && currentCard.tags.length > 0
                    ? ` · ${currentCard.tags.map((t) => `#${t}`).join(' ')}`
                    : ''}
                </span>
                <span>
                  {isSi
                    ? `ස්ථායීතාව ${currentCard.stability}${t('common.days')} · අපහසුතාව ${currentCard.difficulty}`
                    : `S=${currentCard.stability}d · D=${currentCard.difficulty}`}
                </span>
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                <MathText text={currentCard.front} />
              </div>

              {!flipped ? (
                <button
                  type="button"
                  onClick={() => setFlipped(true)}
                  className="accent-btn rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  {isSi ? 'පිළිතුර පෙන්වන්න' : 'Reveal Answer'}
                </button>
              ) : (
                <div className="space-y-4 border-t border-slate-200/60 pt-4 dark:border-white/10">
                  <div className="text-sm text-emerald-700 dark:text-emerald-300">
                    <MathText text={currentCard.back} />
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-xs">
                    {(
                      [
                        [1, isSi ? 'නැවත' : 'Again', 'bg-rose-600 text-white'],
                        [2, isSi ? 'අමාරුයි' : 'Hard', 'bg-amber-600 text-white'],
                        [3, isSi ? 'හොඳයි' : 'Good', 'bg-emerald-600 text-white'],
                        [4, isSi ? 'පහසුයි' : 'Easy', 'accent-btn'],
                      ] as Array<[FsrsRating, string, string]>
                    ).map(([rating, label, cls]) => {
                      const sim = scheduleFsrsCard(currentCard, rating);
                      return (
                        <button
                          key={rating}
                          type="button"
                          onClick={() => void rateCurrentCard(rating)}
                          className={`rounded-xl py-2 font-semibold ${cls}`}
                        >
                          <div>{label}</div>
                          <div className="font-mono text-[10px] opacity-85">
                            {sim.scheduledDays === 0
                              ? `10${t('common.minutesShort')}`
                              : `${sim.scheduledDays}${isSi ? 'දි' : 'd'}`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'calibration' && (
        <div className="grid grid-cols-1 gap-5 @3xl:grid-cols-12">
          <section className="glass-panel rounded-2xl p-5 space-y-3 @3xl:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="section-heading">
                <Calculator className="accent-text h-4 w-4 shrink-0" />
                <span>{isSi ? 'විශ්වාසනීයත්ව ක්‍රමාංකනය' : 'Confidence Calibration'}</span>
              </h4>
              <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                {calibStats.brierScore !== null
                  ? `${isSi ? 'නිරවද්‍යතා ලකුණු' : 'Brier'} ${calibStats.brierScore}`
                  : isSi
                    ? 'දත්ත නැත'
                    : 'No data'}
              </span>
            </div>
            <div className="muted-xs">{calibStats.verdict}</div>

            <div className="glass-subtle rounded-xl p-3">
              <svg viewBox="0 0 220 130" className="w-full h-36 overflow-visible">
                <line x1="25" y1="110" x2="200" y2="110" stroke="currentColor" strokeOpacity="0.2" />
                <line x1="25" y1="15" x2="25" y2="110" stroke="currentColor" strokeOpacity="0.2" />
                <line
                  x1="25"
                  y1="110"
                  x2="200"
                  y2="15"
                  stroke="currentColor"
                  strokeDasharray="3 3"
                  strokeOpacity="0.35"
                />
                {calibStats.bins.map((b) => {
                  if (b.count === 0) return null;
                  const cx = 25 + (b.expectedPct / 100) * 175;
                  const cy = 110 - (b.actualPct / 100) * 95;
                  return (
                    <g key={b.bucketLabel}>
                      <circle cx={cx} cy={cy} r="5" fill="var(--accent-primary)" />
                      <text x={cx} y={cy - 9} textAnchor="middle" fontSize="9" fill="currentColor">
                        {b.actualPct}% ({b.count})
                      </text>
                    </g>
                  );
                })}
                <text x="25" y="124" fontSize="9" fill="currentColor" opacity="0.6">
                  {isSi ? '0% විශ්වාසය' : '0% conf'}
                </text>
                <text x="165" y="124" fontSize="9" fill="currentColor" opacity="0.6">
                  {isSi ? '100% විශ්වාසය' : '100% conf'}
                </text>
              </svg>
            </div>
          </section>

          <section className="glass-panel rounded-2xl p-5 space-y-3 @3xl:col-span-7">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isSi ? 'ස්වයං-විශ්ලේෂිත වැරදි සටහන් පොත' : 'Auto-Diagnosed Mistake Notebook'}
              </h4>
              {mistakes.length > 0 && (
                <button
                  type="button"
                  onClick={() => ctx.mutateDb((draft) => practice.clearMistakeNotebook(draft))}
                  className="inline-flex items-center gap-1 text-xs text-rose-500 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t('common.clear')}
                </button>
              )}
            </div>

            {mistakes.length === 0 ? (
              <p className="muted-xs">
                {isSi
                  ? 'ගැටලු, පරිමාණ, දාම, ප්‍රස්තාර, රසායන හා මනෝ ගණිතයේ වැරදි පිළිතුරු මෙහි ස්වයංක්‍රීයව වර්ගීකරණය වේ.'
                  : 'Wrong answers across Problems, Scaling, Chained, Graphs, Chemistry, and Mental Math are auto-classified here.'}
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {mistakes.slice(0, 30).map((m) => {
                  const tag = MISTAKE_LABELS[m.errorType];
                  return (
                    <div key={m.id} className="glass-subtle rounded-xl p-3 text-xs space-y-1">
                      <div className="row-between">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {getSubjectLabelI18n(m.subject, lang, m.subject)} · {m.topic} {m.seed ? `#${m.seed}` : ''}
                        </span>
                        <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${tag.cls}`}>
                          {isSi ? tag.labelSi : tag.label}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">{m.reason}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {isSi ? 'ඔබේ පිළිතුර:' : 'Entered:'} {m.userAns} · {isSi ? 'නිවැරදි:' : 'Key:'} {m.expectedAns}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export const practiceLabToolPlugin: ToolPlugin = {
  id: 'practice_lab',
  name: 'Practice & FSRS',
  shortName: 'Practice',
  subtitle: 'Generators, Chem/Maths, Elo & FSRS',
  description:
    'Formula-derived problems, scaling MCQs, chained multi-step questions, wrong-step drills, canvas graphs, Chemistry equation balancer, FSRS-4.5 deck, and mistake twins.',
  category: 'exam',
  icon: Brain,
  defaultEnabled: false,
  getStatus: ({ db }) => {
    const due = (db.fsrsCards || []).filter((c) => c.dueAt <= Date.now()).length;
    return {
      label: due > 0 ? `${due} due` : 'Ready',
      active: due > 0,
    };
  },
  render: (ctx) => <PracticeLabPanel ctx={ctx} />,
};
