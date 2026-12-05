import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Clock,
  Copy,
  Cpu,
  Download,
  MoonStar,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { useI18n } from '../hooks/useI18n.ts';
import { focus } from '../commands/index.ts';
import { addDays, getTodayKey } from '../lib/time.ts';
import { getBlockEffectiveSec, isPaperBlock } from '../lib/xp.ts';
import {
  computeBehavioralAnalytics,
  computeRunwayPlanForDb,
  computeSleepConsistency,
  computeSubjectMarkProjections,
  evaluateCoachFeasibility,
} from '../lib/studyEngine.ts';
import {
  buildIcsCalendar,
  buildSignedAuditProof,
  verifyAuditChain,
  verifyAuditChainFull,
} from '../lib/trustAndGraph.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';

type AuditRange = '7d' | '30d';
type AuditSubjectFilter = 'all' | 'maths' | 'physics' | 'chemistry';

const InsightsLabPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const [auditRange, setAuditRange] = useState<AuditRange>('7d');
  const [auditSubj, setAuditSubj] = useState<AuditSubjectFilter>('all');

  const hoursAudit = useMemo(() => {
    const today = ctx.selectedDate || getTodayKey();
    const span = auditRange === '7d' ? 7 : 30;
    const minDate = addDays(today, -(span - 1));
    const bucketNames: Array<'maths' | 'physics' | 'chemistry' | 'general'> = [
      'maths',
      'physics',
      'chemistry',
      'general',
    ];
    const inClassBySubj: Record<string, number> = { maths: 0, physics: 0, chemistry: 0, general: 0 };
    const papersBySubj: Record<string, number> = { maths: 0, physics: 0, chemistry: 0, general: 0 };
    const revisionBySubj: Record<string, number> = { maths: 0, physics: 0, chemistry: 0, general: 0 };

    const detectSubj = (b: { cat: string; customSubject?: string; title: string; unit?: string | null }): 'maths' | 'physics' | 'chemistry' | 'general' => {
      if (b.cat.startsWith('maths')) return 'maths';
      if (b.cat.startsWith('physics')) return 'physics';
      if (b.cat.startsWith('chem')) return 'chemistry';
      if (b.unit) {
        const u = ctx.plan.units.find((x) => x.id === b.unit);
        if (u && (u.subject === 'maths' || u.subject === 'physics' || u.subject === 'chemistry')) {
          return u.subject;
        }
      }
      const txt = `${b.customSubject || ''} ${b.title}`.toLowerCase();
      if (txt.includes('math')) return 'maths';
      if (txt.includes('phys')) return 'physics';
      if (txt.includes('chem')) return 'chemistry';
      return 'general';
    };

    for (const [dk, dayRec] of Object.entries(ctx.db.days || {})) {
      if (dk < minDate || dk > today) continue;
      const trackList = dayRec[dayRec.track || 'home'] || [];
      for (const b of trackList) {
        if (b.cat === 'vtaper' || b.cat === 'walk' || b.cat === 'hobby' || b.cat === 'free_time' || b.cat === 'adaptive_buffer') {
          continue;
        }
        if (b.status !== 'completed' && b.status !== 'running' && b.status !== 'paused') continue;
        const subj = detectSubj(b);
        if (auditSubj !== 'all' && subj !== auditSubj) continue;
        const hrs = getBlockEffectiveSec(b) / 3600;
        if (hrs <= 0) continue;
        if (b.cat === 'class_session') {
          inClassBySubj[subj] += hrs;
        } else if (isPaperBlock(b, ctx.plan)) {
          papersBySubj[subj] += hrs;
        } else {
          revisionBySubj[subj] += hrs;
        }
      }
    }

    const round1 = (v: number) => Number(v.toFixed(1));
    const sumMap = (m: Record<string, number>) => round1(Object.values(m).reduce((a, b) => a + b, 0));
    const totalClass = sumMap(inClassBySubj);
    const totalPapers = sumMap(papersBySubj);
    const totalRevision = sumMap(revisionBySubj);
    const ownTotal = round1(totalPapers + totalRevision);

    const rows = (map: Record<string, number>) =>
      bucketNames
        .filter((k) => (auditSubj === 'all' ? map[k] > 0 || k !== 'general' : k === auditSubj))
        .map((k) => ({
          key: k,
          label:
            k === 'maths'
              ? isSi ? 'ගණිතය' : 'Combined Maths'
              : k === 'physics'
                ? isSi ? 'භෞතික විද්‍යාව' : 'Physics'
                : k === 'chemistry'
                  ? isSi ? 'රසායන විද්‍යාව' : 'Chemistry'
                  : isSi ? 'පොදු / වෙනත්' : 'General / Mixed',
          hours: round1(map[k] || 0),
        }));

    let diagnosticEn = 'Class & own work look balanced — keep at least 1h own revision per 1h of class.';
    let diagnosticSi = 'පන්ති හා ස්වයං අධ්‍යයනය සමතුලිතයි — පන්ති පැයකට ස්වයං අධ්‍යයන පැයක් වත් පවත්වා ගන්න.';
    if (totalClass + ownTotal === 0) {
      diagnosticEn = `No completed study or class hours logged in this ${span}d window yet.`;
      diagnosticSi = `පසුගිය දින ${span} තුළ සම්පූර්ණ කළ පන්ති හෝ අධ්‍යයන පැය තවම වාර්තා වී නැත.`;
    } else if (totalClass > Math.max(2, totalRevision * 1.8)) {
      diagnosticEn = `Balance alert: Class hours (${totalClass}h) outweigh own revision (${totalRevision}h) — protect Deep Focus time.`;
      diagnosticSi = `අවධානයට: පන්ති පැය (${totalClass}h) ස්වයං පුනරීක්ෂණයට (${totalRevision}h) වඩා වැඩිය — Deep Focus කාලය රැකගන්න.`;
    } else if (totalPapers < totalRevision * 0.25 && totalRevision >= 4) {
      diagnosticEn = `Solid revision base (${totalRevision}h), but timed papers (${totalPapers}h) are light — schedule a full paper this week.`;
      diagnosticSi = `හොඳ ස්වයං පුනරීක්ෂණයක් (${totalRevision}h), නමුත් කාලගණන ප්‍රශ්න පත්‍ර (${totalPapers}h) අඩුයි — සම්පූර්ණ පත්‍රයක් එක් කරන්න.`;
    }

    return {
      totalClass,
      totalPapers,
      totalRevision,
      classRows: rows(inClassBySubj),
      paperRows: rows(papersBySubj),
      revisionRows: rows(revisionBySubj),
      diagnosticEn,
      diagnosticSi,
    };
  }, [ctx.db.days, ctx.plan, ctx.selectedDate, auditRange, auditSubj, isSi]);

  const analytics = useMemo(
    () => computeBehavioralAnalytics(ctx.db, ctx.plan),
    [ctx.db, ctx.plan]
  );
  const subjectForecasts = useMemo(
    () => computeSubjectMarkProjections(ctx.db, ctx.plan),
    [ctx.db, ctx.plan]
  );
  const feasibility = useMemo(
    () => evaluateCoachFeasibility(ctx.db, ctx.plan),
    [ctx.db, ctx.plan]
  );
  const sleepStats = useMemo(
    () => computeSleepConsistency(ctx.db, ctx.selectedDate),
    [ctx.db, ctx.selectedDate]
  );
  const runway = useMemo(
    () => computeRunwayPlanForDb(ctx.db, ctx.plan),
    [ctx.db, ctx.plan]
  );
  const auditVerdict = useMemo(() => verifyAuditChain(ctx.db.auditChain), [ctx.db.auditChain]);
  const [fullSigStats, setFullSigStats] = useState<{
    signedCount: number;
    verifiedSigCount: number;
    invalidSigAtIdx: number | null;
  }>({ signedCount: 0, verifiedSigCount: 0, invalidSigAtIdx: null });
  const [verifiedFlash, setVerifiedFlash] = useState(false);

  useEffect(() => {
    let alive = true;
    void verifyAuditChainFull(ctx.db.auditChain).then((res) => {
      if (!alive) return;
      setFullSigStats({
        signedCount: res.signedCount,
        verifiedSigCount: res.verifiedSigCount,
        invalidSigAtIdx: res.invalidSigAtIdx,
      });
    });
    return () => {
      alive = false;
    };
  }, [ctx.db.auditChain]);

  const cog = ctx.cognitiveState;
  const autoPilot = Boolean(ctx.db.cognitiveAutoPilot);
  const autoPilotLog = ctx.db.autoPilotLog || [];

  const downloadIcs = () => {
    const ics = buildIcsCalendar(ctx.db, ctx.plan, ctx.selectedDate, 7);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    a.download = `tantra-nous-${ctx.selectedDate}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    ctx.showToast(isSi ? 'දින 7ක දින දර්ශනය නිර්යාත විය.' : 'Exported 7-day .ics calendar.');
  };

  const exportSignedProof = () => {
    const json = buildSignedAuditProof(ctx.db.auditChain, ctx.db.routineBlueprint?.goalTitle || 'Scholar');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = `tantra-nous-signed-proof-${ctx.selectedDate}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    ctx.showToast(isSi ? 'සහතික කළ අධ්‍යයන වාර්තාව බාගත විය.' : 'Downloaded cryptographic audit proof.');
  };

  return (
    <div className="space-y-6">
      {/* Editorial 3-Column Time Audit: Where Your Hours Go */}
      <section className="glass-panel rounded-2xl p-6 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/70 pb-4 dark:border-white/10">
          <div className="min-w-0">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isSi ? 'කාල විගණනය' : 'Editorial Time Audit'}
            </div>
            <h2 className="font-serif text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {isSi ? 'ඔබේ පැය ගණන වැය වන ආකාරය' : 'Where Your Hours Go'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="inline-flex rounded-lg bg-slate-900/[0.06] p-0.5 dark:bg-white/[0.06]">
              {(['7d', '30d'] as AuditRange[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setAuditRange(r)}
                  className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${
                    auditRange === r
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div className="inline-flex flex-wrap rounded-lg bg-slate-900/[0.06] p-0.5 dark:bg-white/[0.06]">
              {(
                [
                  ['all', isSi ? 'සියල්ල' : 'All'],
                  ['maths', isSi ? 'ගණිතය' : 'Maths'],
                  ['physics', isSi ? 'භෞතික' : 'Physics'],
                  ['chemistry', isSi ? 'රසායන' : 'Chem'],
                ] as Array<[AuditSubjectFilter, string]>
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAuditSubj(val)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    auditSubj === val
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-8">
          {(
            [
              {
                key: 'class',
                title: isSi ? 'පන්ති කාලය' : 'In Class',
                total: hoursAudit.totalClass,
                rows: hoursAudit.classRows,
              },
              {
                key: 'papers',
                title: isSi ? 'ප්‍රශ්න පත්‍ර හා පුහුණු' : 'Papers & Practice',
                total: hoursAudit.totalPapers,
                rows: hoursAudit.paperRows,
              },
              {
                key: 'revision',
                title: isSi ? 'ස්වයං පුනරීක්ෂණය' : 'Own Revision',
                total: hoursAudit.totalRevision,
                rows: hoursAudit.revisionRows,
              },
            ] as const
          ).map((col) => (
            <div
              key={col.key}
              className="insights-editorial-col min-w-0 rounded-xl border border-slate-200/50 bg-slate-900/[0.015] p-4 dark:border-white/[0.06] dark:bg-white/[0.015] space-y-3"
            >
              <div className="flex items-baseline justify-between gap-3 border-b border-slate-200/70 pb-2.5 dark:border-white/10">
                <span className="truncate text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  {col.title}
                </span>
                <span className="shrink-0 font-serif text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {col.total.toFixed(1)}h
                </span>
              </div>
              <div className="divide-y divide-slate-200/60 dark:divide-white/10">
                {col.rows.map((r) => (
                  <div key={r.key} className="flex items-center justify-between gap-3 px-1 py-2.5 text-xs">
                    <span className="min-w-0 truncate text-slate-700 dark:text-slate-300">
                      {r.label}
                    </span>
                    <span className="shrink-0 font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {r.hours.toFixed(1)}h
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <p className="border-t border-slate-200/70 pt-3.5 text-xs leading-relaxed text-slate-600 dark:border-white/10 dark:text-slate-300">
          {isSi ? hoursAudit.diagnosticSi : hoursAudit.diagnosticEn}
        </p>
      </section>

      {/* Transparent Mark Projection & Coach Readiness */}
      <section className="glass-panel panel-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="section-heading">
              <Target className="accent-text h-4 w-4 shrink-0" />
              <span>
                {isSi
                  ? 'විභාග දින ලකුණු පුරෝකථනය සහ සූදානම'
                  : 'Deadline Mark Forecast & Coach Readiness'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {isSi
                ? 'වත්මන් ලකුණු, ඒකක කාර්ය සාධනය, නින්ද සීමාවට පෙර ඇති පැය ගණන සහ අඛණ්ඩතාව මත ගණනය කෙරේ.'
                : 'Transparent math from current marks, topic performance, available hours before sleep limits, and adherence/sleep consistency.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`rounded-lg px-2.5 py-1 font-semibold ${
                feasibility.status === 'on_track'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : feasibility.status === 'at_risk'
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
              }`}
            >
              {isSi
                ? feasibility.status === 'on_track'
                  ? `නිවැරදි මඟේ · දින ${runway.daysLeft}`
                  : feasibility.status === 'at_risk'
                    ? `අවදානම් · දින ${runway.daysLeft}`
                    : `නින්ද සීමාවට නොගැළපේ · දින ${runway.daysLeft}`
                : `${
                    feasibility.status === 'on_track'
                      ? 'On Track'
                      : feasibility.status === 'at_risk'
                        ? 'At Risk'
                        : 'Unrealistic'
                  } · ${runway.daysLeft}d left`}
            </span>
            <span className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono text-slate-700 dark:text-slate-200">
              <MoonStar className="h-3.5 w-3.5 text-sky-500" />
              {isSi
                ? `නින්ද ${sleepStats.consistencyPct}% (${sleepStats.minSleepHours}h+)`
                : `Sleep ${sleepStats.consistencyPct}% (${sleepStats.minSleepHours}h floor)`}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {subjectForecasts.map((f) => {
            const gapLabel =
              f.gapToTarget > 0
                ? isSi
                  ? `ඉලක්කයට -${f.gapToTarget}% අඩුයි`
                  : `-${f.gapToTarget}% gap to ${f.targetPct}%`
                : isSi
                  ? `ඉලක්කයට +${Math.abs(f.gapToTarget)}%`
                  : `+${Math.abs(f.gapToTarget)}% above ${f.targetPct}%`;
            return (
              <div key={f.subject} className="glass-subtle rounded-xl p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {isSi ? f.labelSi : f.labelEn}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {isSi ? `ඉලක්කය ${f.targetPct}%` : `Target ${f.targetPct}%`}
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isSi ? 'පුරෝකථන පරාසය' : 'Projected Range'}
                    </div>
                    <div className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                      {f.projectedLow}% – {f.projectedHigh}%
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isSi ? 'වත්මන්' : 'Current'}
                    </div>
                    <div className="font-mono text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                      {f.currentPct !== null ? `${f.currentPct}%` : isSi ? 'දත්ත නැත' : 'No marks'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                  <span
                    className={`font-semibold ${
                      f.gapToTarget > 0
                        ? 'text-amber-600 dark:text-amber-300'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {gapLabel}
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {f.hoursAvailableToDeadline}h · {f.adherencePct}% adh
                  </span>
                </div>

                <div
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] ${
                    f.confidence === 'sparse'
                      ? 'bg-amber-500/10 text-amber-800 dark:text-amber-200'
                      : 'bg-slate-900/[0.04] text-slate-600 dark:bg-white/[0.04] dark:text-slate-300'
                  }`}
                >
                  {isSi ? f.noteSi : f.noteEn}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live Cognitive State Estimator & Closed-Loop Auto-Pilot */}
      <section className="glass-panel panel-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="section-heading">
              <Cpu className="accent-text h-4 w-4 shrink-0" />
              <span>{t('insights.title')}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {ctx.wakeful.watching
                  ? isSi
                    ? 'සජීවී රිද්ම හා ක්‍රියාකාරී දත්ත (විකල්ප කැමරා පරීක්ෂාව ~8%)'
                    : `Live sources: ${cog.sources.join(' + ')}`
                  : isSi
                    ? 'දෛනික රිද්මය හා ක්‍රියාකාරී දත්ත (කැමරාව විකල්පයි)'
                    : `Active model: ${cog.sources.join(' + ')} (camera optional)`}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-semibold ${
                  cog.confidenceLevel === 'High'
                    ? 'text-emerald-500'
                    : cog.confidenceLevel === 'Medium'
                      ? 'text-sky-500 dark:text-sky-400'
                      : 'text-slate-400'
                }`}
              >
                {isSi
                  ? cog.confidenceLevel === 'High'
                    ? 'ඉහළ නිරවද්‍යතාව'
                    : cog.confidenceLevel === 'Medium'
                      ? 'මධ්‍යම නිරවද්‍යතාව'
                      : 'මූලික ඇස්තමේන්තුව'
                  : `${cog.confidenceLevel} confidence`}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => ctx.mutateDb((draft) => focus.toggleCognitiveAutoPilot(draft))}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              autoPilot
                ? 'accent-btn'
                : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isSi ? `ස්වයං පාලනය: ${autoPilot ? t('common.on') : t('common.off')}` : `Auto-Pilot: ${autoPilot ? 'On' : 'Off'}`}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            [isSi ? 'අවදි බව' : 'Alertness', cog.alertnessPct, cog.alertnessPct >= 70 ? 'bg-emerald-500' : 'bg-amber-500'],
            [isSi ? 'අවධානය' : 'Focus', cog.focusPct, cog.focusPct >= 70 ? 'bg-sky-500' : 'bg-amber-500'],
            [isSi ? 'මානසික බර' : 'Cognitive Load', cog.cognitiveLoadPct, cog.cognitiveLoadPct >= 80 ? 'bg-rose-500' : 'bg-indigo-500'],
          ].map(([label, val, barCls]) => (
            <div key={String(label)} className="glass-subtle rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {val}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
                <div className={`h-full transition-all ${barCls}`} style={{ width: `${val}%` }} />
              </div>
            </div>
          ))}
        </div>

        <div className="glass-subtle space-y-1 rounded-xl px-3.5 py-2.5 text-xs">
          <div>
            <strong className="accent-text">
              {isSi ? 'තත්ත්ව තීරණය:' : `${cog.verdict}:`}
            </strong>{' '}
            <span className="text-slate-700 dark:text-slate-200">{cog.recommendation}</span>
          </div>
          <div className="muted-2xs">
            {cog.confidenceReason}
          </div>
        </div>

        {autoPilotLog.length > 0 && (
          <div className="space-y-2 border-t border-slate-200/60 pt-3 dark:border-white/10">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {isSi ? 'ස්වයං පාලන තීරණ වාර්තාව' : 'Auto-Pilot Decision Log'}
            </div>
            <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {autoPilotLog.slice(0, 8).map((dec) => (
                <div
                  key={dec.id}
                  className="glass-subtle flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {dec.actionTitle} {dec.undone ? (isSi ? '· ආපසු හරවන ලදී' : '· Undone') : ''}
                    </div>
                    <div className="muted-2xs">
                      {new Date(dec.ts).toLocaleTimeString()} · {dec.reason}
                    </div>
                  </div>
                  {!dec.undone && ctx.onUndoAutoPilot && (
                    <button
                      type="button"
                      onClick={() => ctx.onUndoAutoPilot?.(dec.id)}
                      className="glass-panel inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {t('common.undo')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Behavioral Modeling Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="glass-panel rounded-2xl p-5 space-y-3 lg:col-span-6">
          <h4 className="section-heading">
            <Clock className="accent-text h-4 w-4 shrink-0" />
            <span>{isSi ? 'රිද්මය, ආරම්භක ප්‍රමාදය හා කාල ඇස්තමේන්තු' : 'Rhythm, Latency & Planning-Fallacy'}</span>
          </h4>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="glass-subtle rounded-xl p-3">
              <div className="text-slate-500 dark:text-slate-400">
                {isSi ? 'ප්‍රශස්ත වැඩ චක්‍රය' : 'Optimal Work Cycle'}
              </div>
              <div className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                {analytics.optimalCycleWorkMin}{t('common.minutesShort')} / {analytics.optimalCycleBreakMin}{t('common.minutesShort')}
              </div>
            </div>
            <div className="glass-subtle rounded-xl p-3">
              <div className="text-slate-500 dark:text-slate-400">
                {isSi ? 'ආරම්භක ප්‍රමාදය' : 'Start Latency'}
              </div>
              <div
                className={`mt-1 font-mono text-base font-bold tabular-nums ${
                  analytics.avoidanceAlert
                    ? 'text-rose-500'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {analytics.avgStartLatencyMin !== null
                  ? `${analytics.avgStartLatencyMin}${t('common.minutesShort')}${analytics.avoidanceAlert ? ' ⚠' : ''}`
                  : isSi
                    ? 'මනිමින්...'
                    : 'Tracking…'}
              </div>
            </div>
          </div>

          <div className="glass-subtle rounded-xl p-3 space-y-1.5 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              {isSi
                ? 'කාල ඇස්තමේන්තු ගුණක (සැබෑ කාලයට ගැළපූ)'
                : 'Planning-Fallacy Multipliers (Empirical Bayes shrunk toward 1.00×)'}
            </div>
            {analytics.subjectMultipliers.length === 0 ? (
              <div className="text-slate-500">
                {isSi
                  ? 'ඇස්තමේන්තු සැකසීමට කාල සැසි කිහිපයක් සම්පූර්ණ කරන්න.'
                  : 'Complete timed study blocks to calibrate estimates.'}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {analytics.subjectMultipliers.map((sm) => (
                  <span
                    key={sm.subject}
                    title={
                      isSi
                        ? `නියැදි ${sm.samples}: ගැළපූ ${sm.shrunkMultiplier}× · සෘජු ${sm.rawMultiplier}×`
                        : sm.isCalibrated
                          ? `Calibrated (${sm.samples} blocks): shrunk ${sm.shrunkMultiplier}× · raw ${sm.rawMultiplier}×`
                          : `Calibrating (${sm.samples}/5 study blocks): shrunk toward 1.00× to filter tiny-sample noise`
                    }
                    className="glass-panel rounded-lg px-2.5 py-1 font-mono text-[11px]"
                  >
                    {sm.subject}: {sm.shrunkMultiplier.toFixed(2)}×{' '}
                    {isSi
                      ? sm.isCalibrated
                        ? `(සෘජු ${sm.rawMultiplier.toFixed(2)}× · ${sm.samples})`
                        : `(සැකසෙමින් · ${sm.samples})`
                      : sm.isCalibrated
                        ? `(raw ${sm.rawMultiplier.toFixed(2)}× · n=${sm.samples})`
                        : `(calibrating · n=${sm.samples})`}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Chronotype Curve */}
        <section className="glass-panel rounded-2xl p-5 space-y-3 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <h4 className="section-heading">
              <Activity className="accent-text h-4 w-4 shrink-0" />
              <span>{isSi ? 'පෞද්ගලික ජෛව රිද්ම වක්‍රය' : 'Personal Chronotype Curve'}</span>
            </h4>
            <span className="font-mono text-slate-500 dark:text-slate-400">
              {analytics.peakWindowLabel}
            </span>
          </div>

          <div className="glass-subtle flex h-32 items-end gap-1 rounded-xl p-3">
            {analytics.chronotypeBins.map((bin) => {
              const unlearned = bin.count === 0;
              return (
                <div key={bin.hour} className="flex flex-1 flex-col items-center justify-end h-full gap-1">
                  <div
                    title={
                      isSi
                        ? unlearned
                          ? `${bin.hourLabel}: තවම දත්ත නැත`
                          : `${bin.hourLabel}: ${bin.completionPct}% සම්පූර්ණයි (අවසන් ${bin.done}, මඟහැරුණු ${bin.missed})`
                        : unlearned
                          ? `${bin.hourLabel}: Unlearned (no completed or missed blocks yet)`
                          : `${bin.hourLabel}: ${bin.completionPct}% completed (${bin.done} done, ${bin.missed} missed)`
                    }
                    className={`w-full rounded-t transition-all ${
                      unlearned ? 'border border-dashed border-slate-500/40 bg-transparent' : ''
                    }`}
                    style={{
                      height: unlearned ? '10%' : `${Math.max(12, bin.completionPct * 0.85)}%`,
                      backgroundColor: unlearned ? 'transparent' : 'var(--accent-primary)',
                    }}
                  />
                  <span className="font-mono text-[9px] text-slate-500">{bin.hourLabel}</span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {isSi
                ? 'මිනුම: සම්පූර්ණ ÷ (සම්පූර්ණ + මඟහැරුණු)'
                : 'Metric: Completed ÷ (Completed + Missed) · Solid = observed · Dashed = unlearned'}
            </span>
            <button
              type="button"
              onClick={downloadIcs}
              className="accent-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              {isSi ? 'දින 7 කාල සටහන බාගන්න' : 'Export 7-Day .ics Calendar'}
            </button>
          </div>
        </section>
      </div>

      {/* Cryptographically Signed Hash-Chained Audit Log */}
      <section className="glass-panel rounded-2xl p-5 space-y-3">
        <div className="row-between">
          <div className="section-heading">
            {auditVerdict.empty ? (
              <ShieldCheck className="h-4 w-4 text-slate-400" />
            ) : auditVerdict.valid && fullSigStats.invalidSigAtIdx === null ? (
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-rose-500" />
            )}
            <span>
              {isSi ? 'සහතික කළ අධ්‍යයන විගණනය ' : 'Signed Study Audit '}
              {auditVerdict.empty
                ? isSi
                  ? '· හිස් (සටහන් 0)'
                  : '· Empty (0 entries)'
                : isSi
                  ? `(සටහන් ${auditVerdict.length} · ${
                      auditVerdict.valid ? 'දාමය සුරක්ෂිතයි' : `බිඳීම #${auditVerdict.brokenAtIdx}`
                    } · අත්සන් ${fullSigStats.verifiedSigCount}/${fullSigStats.signedCount})`
                  : `(${auditVerdict.length} entries · ${
                      auditVerdict.valid ? 'Chain intact' : `Broken @ #${auditVerdict.brokenAtIdx}`
                    } · ${fullSigStats.verifiedSigCount}/${fullSigStats.signedCount} signed)`}
            </span>
          </div>

          <div className="row-between">
            <button
              type="button"
              onClick={() => {
                if (auditVerdict.empty) {
                  ctx.showToast(
                    isSi
                      ? 'විගණන සටහන හිස්ය. පළමුව කාල සැසියක් සම්පූර්ණ කරන්න.'
                      : 'Audit log is empty (0 entries). Complete a block or check first.'
                  );
                  return;
                }
                setVerifiedFlash(true);
                window.setTimeout(() => setVerifiedFlash(false), 1800);
                ctx.showToast(
                  auditVerdict.valid && fullSigStats.invalidSigAtIdx === null
                    ? isSi
                      ? `දාම සටහන් ${auditVerdict.length} ක් සහ අත්සන් ${fullSigStats.verifiedSigCount} ක් තහවුරු විය.`
                      : `Verified ${auditVerdict.length} chained hashes (${fullSigStats.verifiedSigCount} cryptographic signatures).`
                    : isSi
                      ? 'වෙනස් කිරීමක් හඳුනා ගැනුණි (දාමය හෝ අත්සන නොගැළපේ).'
                      : 'Tamper mismatch detected (broken hash or signature).'
                );
              }}
              className="glass-subtle rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              {verifiedFlash ? (isSi ? 'තහවුරු විය ✓' : 'Verified ✓') : isSi ? 'දාමය පරීක්ෂා කරන්න' : 'Verify Chain'}
            </button>
            {!auditVerdict.empty && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const json = buildSignedAuditProof(
                      ctx.db.auditChain,
                      ctx.db.routineBlueprint?.goalTitle || 'Scholar'
                    );
                    void navigator.clipboard?.writeText(json);
                    ctx.showToast(
                      isSi
                        ? 'අධ්‍යයන කාමර සඳහා සහතික කළ සාක්ෂිය පිටපත් විය.'
                        : 'Copied signed JSON proof for Study Rooms.'
                    );
                  }}
                  className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {isSi ? 'සාක්ෂිය පිටපත් කරන්න' : 'Copy Proof'}
                </button>
                <button
                  type="button"
                  onClick={exportSignedProof}
                  className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isSi ? 'සාක්ෂිය නිර්යාත කරන්න' : 'Export Proof'}
                </button>
              </>
            )}
          </div>
        </div>

        {(ctx.db.auditChain || []).length === 0 ? (
          <p className="muted-xs">
            {isSi
              ? 'හිස්ය (සටහන් 0). සම්පූර්ණ කළ සැසි, පුහුණු පරීක්ෂණ, මතක සමාලෝචන සහ අනුකරණ විභාග මෙහි රහස් අත්සනින් සුරැකේ.'
              : 'Empty (0 entries). Completed blocks, practice checks, FSRS reviews, and mock exams append Ed25519/ECDSA-signed chained entries here.'}
          </p>
        ) : (
          <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1 font-mono text-[11px]">
            {[...(ctx.db.auditChain || [])].reverse().slice(0, 15).map((entry) => (
              <div
                key={`${entry.idx}_${entry.hash}`}
                className="glass-subtle flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-1.5"
              >
                <span className="truncate text-slate-800 dark:text-slate-200">
                  #{entry.idx} [{entry.kind}] {entry.summary}
                </span>
                <span className="text-slate-500 shrink-0">
                  {entry.alg ? `${entry.alg} ✓ · ` : ''}
                  {entry.hash}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export const insightsLabToolPlugin: ToolPlugin = {
  id: 'insights_lab',
  name: 'Cognitive & Trust',
  shortName: 'Cognitive',
  subtitle: 'Auto-pilot, rhythm & audit',
  description:
    'Explainable cognitive state estimator with closed-loop auto-pilot & undo, shrunk planning-fallacy multipliers, honest chronotype curves, .ics export, and signed audit logs.',
  category: 'analytics',
  icon: Cpu,
  defaultEnabled: false,
  getStatus: ({ cognitiveState, db }) => ({
    label: db.cognitiveAutoPilot ? `${cognitiveState.alertnessPct}% Auto` : cognitiveState.verdict,
    active: Boolean(db.cognitiveAutoPilot),
  }),
  render: (ctx) => <InsightsLabPanel ctx={ctx} />,
};
