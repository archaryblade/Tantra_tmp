import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Download,
  FileJson,
  Upload,
} from 'lucide-react';
import {
  MINIMAL_PLAN_TEMPLATE_JSON,
  MINIMAL_SYLLABUS_TEMPLATE_JSON,
} from '../../lib/builtinSyllabus.ts';
import type {
  AcademicProfile,
  PlanConfig,
  RoutineBlueprint,
  UnifiedUnit,
  WorklogDB,
} from '../../types.ts';
import {
  parseDataImportJson,
  parsePlanImportJson,
  parseSyllabusImportJson,
  type DataImportSummary,
  type PlanImportSummary,
  type PlanPortableData,
  type RawSyllabus,
  type SyllabusImportSummary,
} from '../../lib/planImport.ts';
import type { SetupImportBundle } from '../../lib/storageApi.ts';
import { useI18n } from '../../hooks/useI18n.ts';

interface SetupImportPanelProps {
  hasCustomPlan?: boolean;
  hasCustomSyllabus?: boolean;
  onImportFiles: (bundle: SetupImportBundle, finishSetup: boolean) => Promise<void> | void;
  onLoadedIntoSteps: (imported: {
    profile?: AcademicProfile;
    sleepCutoffMin?: number;
    autosaveEnabled?: boolean;
    blueprint?: RoutineBlueprint;
  }) => void;
}

export const SetupImportPanel: React.FC<SetupImportPanelProps> = ({
  hasCustomPlan,
  hasCustomSyllabus,
  onImportFiles,
  onLoadedIntoSteps,
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';

  const [stagedData, setStagedData] = useState<{
    fileName: string;
    dbRaw: Partial<WorklogDB>;
    summary: DataImportSummary;
  } | null>(null);
  const [stagedPlan, setStagedPlan] = useState<({
    fileName: string;
    planRaw: PlanConfig;
    summary: PlanImportSummary;
  } & PlanPortableData) | null>(null);
  const [stagedSyllabus, setStagedSyllabus] = useState<{
    fileName: string;
    syllabusRaw?: RawSyllabus;
    directUnits?: UnifiedUnit[];
    summary: SyllabusImportSummary;
  } | null>(null);
  const [importErrors, setImportErrors] = useState<{
    data?: string;
    plan?: string;
    syllabus?: string;
  }>({});
  const [applyingImport, setApplyingImport] = useState(false);
  const [showSchemaGuide, setShowSchemaGuide] = useState(false);
  const [copiedSchema, setCopiedSchema] = useState<'plan' | 'syllabus' | null>(null);

  const handleCopyTemplate = async (kind: 'plan' | 'syllabus') => {
    const payload = kind === 'plan' ? MINIMAL_PLAN_TEMPLATE_JSON : MINIMAL_SYLLABUS_TEMPLATE_JSON;
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedSchema(kind);
      window.setTimeout(() => setCopiedSchema((cur) => (cur === kind ? null : cur)), 1800);
    } catch {
      // Clipboard blocked in restricted context; download button remains available
    }
  };

  const handleDownloadTemplate = (kind: 'plan' | 'syllabus') => {
    const payload = kind === 'plan' ? MINIMAL_PLAN_TEMPLATE_JSON : MINIMAL_SYLLABUS_TEMPLATE_JSON;
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = kind === 'plan' ? 'plan.sample.json' : 'syllabus.sample.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleStageFile = async (
    slot: 'data' | 'plan' | 'syllabus',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportErrors((prev) => ({ ...prev, [slot]: undefined }));
    try {
      const text = await file.text();
      const parsedJson = JSON.parse(text);
      if (slot === 'data') {
        const res = parseDataImportJson(parsedJson);
        if (!res.ok) {
          setImportErrors((prev) => ({
            ...prev,
            data: isSi ? `දත්ත ගොනුව වලංගු නැත: ${res.error}` : res.error,
          }));
          return;
        }
        setStagedData({ fileName: file.name, dbRaw: res.dbRaw, summary: res.summary });
      } else if (slot === 'plan') {
        const res = parsePlanImportJson(parsedJson);
        if (!res.ok) {
          setImportErrors((prev) => ({
            ...prev,
            plan: isSi ? `සැලසුම් ගොනුව වලංගු නැත: ${res.error}` : res.error,
          }));
          return;
        }
        setStagedPlan({
          fileName: file.name,
          planRaw: res.planRaw,
          userProfile: res.userProfile,
          academicProfile: res.academicProfile,
          routineBlueprint: res.routineBlueprint,
          examCampaigns: res.examCampaigns,
          appearance: res.appearance,
          language: res.language,
          enabledTools: res.enabledTools,
          intensity: res.intensity,
          focus: res.focus,
          track: res.track,
          breakMin: res.breakMin,
          sleepCutoffMin: res.sleepCutoffMin,
          soundMuted: res.soundMuted,
          autosaveEnabled: res.autosaveEnabled,
          summary: res.summary,
        });
      } else {
        const res = parseSyllabusImportJson(parsedJson);
        if (!res.ok) {
          setImportErrors((prev) => ({
            ...prev,
            syllabus: isSi ? `විෂය නිර්දේශ ගොනුව වලංගු නැත: ${res.error}` : res.error,
          }));
          return;
        }
        setStagedSyllabus({
          fileName: file.name,
          syllabusRaw: res.syllabusRaw,
          directUnits: res.directUnits,
          summary: res.summary,
        });
      }
    } catch {
      setImportErrors((prev) => ({
        ...prev,
        [slot]: isSi
          ? 'වලංගු JSON ගොනුවක් කියවීමට නොහැකි විය.'
          : 'Unable to parse valid JSON from this file.',
      }));
    }
  };

  const handleApplyStagedImports = async (finishSetup: boolean) => {
    if (!stagedData && !stagedPlan && !stagedSyllabus) return;
    setApplyingImport(true);
    try {
      const bundle: SetupImportBundle = {
        ...(stagedData ? { dataRaw: stagedData.dbRaw } : {}),
        ...(stagedPlan
          ? {
              planRaw: stagedPlan.planRaw,
              userProfile: stagedPlan.userProfile,
              academicProfile: stagedPlan.academicProfile,
              routineBlueprint: stagedPlan.routineBlueprint,
              examCampaigns: stagedPlan.examCampaigns,
              appearance: stagedPlan.appearance,
              language: stagedPlan.language,
              enabledTools: stagedPlan.enabledTools,
              intensity: stagedPlan.intensity,
              focus: stagedPlan.focus,
              track: stagedPlan.track,
              breakMin: stagedPlan.breakMin,
              sleepCutoffMin: stagedPlan.sleepCutoffMin,
              soundMuted: stagedPlan.soundMuted,
              autosaveEnabled: stagedPlan.autosaveEnabled,
            }
          : {}),
        ...(stagedSyllabus
          ? {
              syllabusRaw: stagedSyllabus.syllabusRaw,
              directUnits: stagedSyllabus.directUnits,
            }
          : {}),
        markSetupCompleted: finishSetup,
      };
      await onImportFiles(bundle, finishSetup);

      if (!finishSetup) {
        onLoadedIntoSteps({
          profile: stagedData?.dbRaw?.academicProfile || stagedPlan?.academicProfile,
          sleepCutoffMin:
            typeof stagedData?.dbRaw?.sleepCutoffMin === 'number'
              ? stagedData.dbRaw.sleepCutoffMin
              : stagedPlan?.sleepCutoffMin,
          autosaveEnabled:
            typeof stagedData?.dbRaw?.autosaveEnabled === 'boolean'
              ? stagedData.dbRaw.autosaveEnabled
              : stagedPlan?.autosaveEnabled,
          blueprint: stagedData?.dbRaw?.routineBlueprint || stagedPlan?.routineBlueprint,
        });
        setStagedData(null);
        setStagedPlan(null);
        setStagedSyllabus(null);
      }
    } finally {
      setApplyingImport(false);
    }
  };

  return (
    <div className="glass-subtle rounded-2xl border border-slate-300/60 p-4 dark:border-white/15">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
            <Upload className="accent-text h-3.5 w-3.5" />
            <span>
              {isSi
                ? 'පවතින ගොනු ආයාත කරන්න (විකල්ප · වෙන වෙනම ගොනු)'
                : 'Import Existing Files (Optional · Separate Files)'}
            </span>
          </div>
          <p className="muted-2xs mt-0.5">
            {isSi
              ? 'දත්ත, සැලසුම හෝ විෂය නිර්දේශය සඳහා වෙන වෙනම JSON ගොනු ඇත්නම් මෙහි ආයාත කරන්න; නැතහොත් පහතින් අලුතින් සකසන්න.'
              : 'Upload any combination of Workspace Data, Plan/Schedule, and Syllabus JSON files, or configure a fresh setup below.'}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {/* 1. Data JSON */}
        <div className="glass-panel flex flex-col justify-between rounded-xl p-3">
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Database className="accent-text h-3.5 w-3.5 shrink-0" />
                {isSi ? 'දත්ත ගොනුව' : 'Data JSON'}
              </span>
              {stagedData && (
                <button
                  type="button"
                  onClick={() => setStagedData(null)}
                  className="text-[11px] text-rose-500 hover:underline"
                >
                  {isSi ? 'ඉවත් කරන්න' : 'Clear'}
                </button>
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {isSi
                ? 'ලකුණු, දෛනික සටහන් හා උපස්ථ (db.json)'
                : 'Logs, unit marks, classes & profile (db.json)'}
            </p>
          </div>
          <div className="mt-2.5 space-y-1.5">
            {stagedData && (
              <div className="flex items-start gap-1.5 rounded-lg bg-emerald-500/10 px-2 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate font-mono font-semibold">{stagedData.fileName}</div>
                  <div className="text-[10px] opacity-85">
                    {isSi
                      ? `දින ${stagedData.summary.daysCount} · ලකුණු ${stagedData.summary.marksCount}`
                      : `${stagedData.summary.daysCount} days · ${stagedData.summary.marksCount} units`}
                  </div>
                </div>
              </div>
            )}
            {importErrors.data && (
              <div className="flex items-start gap-1 rounded-lg bg-rose-500/10 px-2 py-1 text-[10px] text-rose-600 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                <span>{importErrors.data}</span>
              </div>
            )}
            <label className="glass-subtle flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100">
              <Upload className="h-3 w-3" />
              <span>
                {stagedData
                  ? isSi ? 'වෙනස් කරන්න' : 'Replace File'
                  : isSi ? 'දත්ත තෝරන්න' : 'Choose Data JSON'}
              </span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleStageFile('data', e)}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* 2. Plan / Schedule JSON */}
        <div className="glass-panel flex flex-col justify-between rounded-xl p-3">
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <CalendarClock className="accent-text h-3.5 w-3.5 shrink-0" />
                {isSi ? 'සැලසුම් ගොනුව' : 'Plan / Schedule JSON'}
              </span>
              {stagedPlan ? (
                <button
                  type="button"
                  onClick={() => setStagedPlan(null)}
                  className="text-[11px] text-rose-500 hover:underline"
                >
                  {isSi ? 'ඉවත් කරන්න' : 'Clear'}
                </button>
              ) : hasCustomPlan ? (
                <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                  {isSi ? 'පූරිතයි' : 'Loaded'}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {isSi
                ? 'සතිපතා කාලසටහන, නීති හා ඉලක්ක (plan.json)'
                : 'Weekly templates, rules & targets (plan.json)'}
            </p>
          </div>
          <div className="mt-2.5 space-y-1.5">
            {stagedPlan && (
              <div className="flex items-start gap-1.5 rounded-lg bg-emerald-500/10 px-2 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate font-mono font-semibold">{stagedPlan.fileName}</div>
                  <div className="text-[10px] opacity-85">
                    {isSi
                      ? `ඒකක ${stagedPlan.summary.unitsCount} · සැසි ${stagedPlan.summary.homeSlots}`
                      : `${stagedPlan.summary.unitsCount} units · ${stagedPlan.summary.homeSlots} home slots`}
                  </div>
                </div>
              </div>
            )}
            {importErrors.plan && (
              <div className="flex items-start gap-1 rounded-lg bg-rose-500/10 px-2 py-1 text-[10px] text-rose-600 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                <span>{importErrors.plan}</span>
              </div>
            )}
            <label className="glass-subtle flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100">
              <Upload className="h-3 w-3" />
              <span>
                {stagedPlan
                  ? isSi ? 'වෙනස් කරන්න' : 'Replace File'
                  : isSi ? 'සැලසුම තෝරන්න' : 'Choose Plan JSON'}
              </span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleStageFile('plan', e)}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* 3. Syllabus JSON */}
        <div className="glass-panel flex flex-col justify-between rounded-xl p-3">
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <FileJson className="accent-text h-3.5 w-3.5 shrink-0" />
                {isSi ? 'විෂය නිර්දේශය' : 'Syllabus JSON'}
              </span>
              {stagedSyllabus ? (
                <button
                  type="button"
                  onClick={() => setStagedSyllabus(null)}
                  className="text-[11px] text-rose-500 hover:underline"
                >
                  {isSi ? 'ඉවත් කරන්න' : 'Clear'}
                </button>
              ) : hasCustomSyllabus ? (
                <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                  {isSi ? 'පූරිතයි' : 'Loaded'}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {isSi
                ? 'විෂය ඒකක හා පාඩම් විස්තර (syllabus.json)'
                : 'Subject units, lessons & topics (syllabus.json)'}
            </p>
          </div>
          <div className="mt-2.5 space-y-1.5">
            {stagedSyllabus && (
              <div className="flex items-start gap-1.5 rounded-lg bg-emerald-500/10 px-2 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate font-mono font-semibold">{stagedSyllabus.fileName}</div>
                  <div className="text-[10px] opacity-85">
                    {isSi
                      ? `ඒකක ${stagedSyllabus.summary.unitCount} · පාඩම් ${stagedSyllabus.summary.lessonCount}`
                      : `${stagedSyllabus.summary.unitCount} units · ${stagedSyllabus.summary.lessonCount} lessons`}
                  </div>
                </div>
              </div>
            )}
            {importErrors.syllabus && (
              <div className="flex items-start gap-1 rounded-lg bg-rose-500/10 px-2 py-1 text-[10px] text-rose-600 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                <span>{importErrors.syllabus}</span>
              </div>
            )}
            <label className="glass-subtle flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100">
              <Upload className="h-3 w-3" />
              <span>
                {stagedSyllabus
                  ? isSi ? 'වෙනස් කරන්න' : 'Replace File'
                  : isSi ? 'නිර්දේශය තෝරන්න' : 'Choose Syllabus JSON'}
              </span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleStageFile('syllabus', e)}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>

      {(stagedData || stagedPlan || stagedSyllabus) && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/60 pt-3 dark:border-white/10">
          <button
            type="button"
            disabled={applyingImport}
            onClick={() => void handleApplyStagedImports(false)}
            className="glass-panel rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 disabled:opacity-50 dark:text-slate-200 whitespace-nowrap"
          >
            {isSi ? 'සැකසුම් පියවර වෙත පූරණය කරන්න' : 'Load into Setup Steps'}
          </button>
          <button
            type="button"
            disabled={applyingImport}
            onClick={() => void handleApplyStagedImports(true)}
            className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
          >
            <Check className="h-3.5 w-3.5" />
            {isSi ? 'ආයාත කර වැඩබිම අරඹන්න' : 'Apply & Open Workspace'}
          </button>
        </div>
      )}

      {/* Beginner-Friendly Custom JSON Schema Guide */}
      <div className="mt-3 border-t border-slate-200/60 pt-3 dark:border-white/10">
        <button
          type="button"
          onClick={() => setShowSchemaGuide((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-left text-xs font-semibold text-slate-800 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white"
        >
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="accent-text h-3.5 w-3.5" />
            {isSi
              ? 'ඔබේම plan.json සහ syllabus.json සාදාගන්නා ආකාරය (ආදර්ශ ගොනු සහිතයි)'
              : 'How to Create Custom plan.json & syllabus.json Files (Templates & Field Guide)'}
          </span>
          {showSchemaGuide ? (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {showSchemaGuide && (
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {/* plan.json guide */}
            <div className="glass-panel flex flex-col justify-between rounded-xl p-3 space-y-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                    plan.json
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyTemplate('plan')}
                      className="glass-subtle inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200"
                    >
                      {copiedSchema === 'plan' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedSchema === 'plan' ? (isSi ? 'පිටපත් විය' : 'Copied') : (isSi ? 'පිටපත්' : 'Copy')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadTemplate('plan')}
                      className="glass-subtle inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200"
                    >
                      <Download className="h-3 w-3" />
                      <span>{isSi ? 'බාගන්න' : 'Sample'}</span>
                    </button>
                  </div>
                </div>
                <ul className="space-y-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  <li>
                    <code className="font-mono font-semibold text-slate-900 dark:text-white">meta</code>:{' '}
                    {isSi
                      ? 'සැලසුමේ නම, විභාග දිනය (YYYY-MM-DD) සහ ඉලක්ක ප්‍රශ්න පත්‍ර ගණන.'
                      : 'Title, dates (YYYY-MM-DD), and past paper goal.'}
                  </li>
                  <li>
                    <code className="font-mono font-semibold text-slate-900 dark:text-white">week.class / week.home</code>:{' '}
                    {isSi
                      ? 'දෛනික කාල සැසි (time: "08:00-10:00", cat, title).'
                      : 'Time blocks per weekday (mon..sun) or default home day.'}
                  </li>
                  <li>
                    <code className="font-mono font-semibold text-slate-900 dark:text-white">scheduler.cutoff</code>:{' '}
                    {isSi
                      ? 'මධ්‍යම රාත්‍රියේ සිට මිනිත්තු වලින් නින්දට යන වේලාව (උදා: 1380 = රාත්‍රී 11:00).'
                      : 'Sleep cutoff in minutes from midnight (e.g. 1380 = 11:00 PM).'}
                  </li>
                </ul>
              </div>
              <pre className="learnos-scroll max-h-40 overflow-auto rounded-lg bg-slate-950/85 p-2.5 font-mono text-[10px] leading-snug text-slate-200">
                {MINIMAL_PLAN_TEMPLATE_JSON}
              </pre>
            </div>

            {/* syllabus.json guide */}
            <div className="glass-panel flex flex-col justify-between rounded-xl p-3 space-y-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                    syllabus.json
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyTemplate('syllabus')}
                      className="glass-subtle inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200"
                    >
                      {copiedSchema === 'syllabus' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedSchema === 'syllabus' ? (isSi ? 'පිටපත් විය' : 'Copied') : (isSi ? 'පිටපත්' : 'Copy')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadTemplate('syllabus')}
                      className="glass-subtle inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200"
                    >
                      <Download className="h-3 w-3" />
                      <span>{isSi ? 'බාගන්න' : 'Sample'}</span>
                    </button>
                  </div>
                </div>
                <ul className="space-y-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  <li>
                    <code className="font-mono font-semibold text-slate-900 dark:text-white">
                      physics / biology / accounting / ...
                    </code>
                    :{' '}
                    {isSi
                      ? 'ඕනෑම විෂය නාමයක් යටතේ units ලැයිස්තුව අඩංගු කළ හැක.'
                      : 'Top-level subject keys (any stream subject) holding a units array.'}
                  </li>
                  <li>
                    <code className="font-mono font-semibold text-slate-900 dark:text-white">units[]</code>:{' '}
                    {isSi
                      ? 'අනන්‍ය id (උදා: ph01), title සහ කාලපරිච්ඡේද (periods).'
                      : 'Each unit needs unique id (e.g. ph01), title & periods.'}
                  </li>
                  <li>
                    <code className="font-mono font-semibold text-slate-900 dark:text-white">levels[]</code>:{' '}
                    {isSi
                      ? 'පාඩම් කොටස් (level: "1.1", lesson, topics[]).'
                      : 'Competency lessons with level code, lesson title & topics list.'}
                  </li>
                </ul>
              </div>
              <pre className="learnos-scroll max-h-40 overflow-auto rounded-lg bg-slate-950/85 p-2.5 font-mono text-[10px] leading-snug text-slate-200">
                {MINIMAL_SYLLABUS_TEMPLATE_JSON}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
