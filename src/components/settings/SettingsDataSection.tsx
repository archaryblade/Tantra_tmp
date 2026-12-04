import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ListFilter,
  Upload,
} from 'lucide-react';
import type { PlanConfig, WorklogDB } from '../../types.ts';
import {
  clearEventLog,
  formatEventLogText,
  getEventLog,
  subscribeEventLog,
  type EventLogCategory,
  type EventLogEntry,
} from '../../lib/trustAndGraph.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { AppSelect } from '../ui.tsx';

interface SettingsDataSectionProps {
  db: WorklogDB;
  plan?: PlanConfig;
  syllabusRaw?: unknown;
  hasCustomPlan?: boolean;
  hasCustomSyllabus?: boolean;
  onImportSeparateFile?: (
    kind: 'data' | 'plan' | 'syllabus',
    raw: unknown
  ) => Promise<{ ok: boolean; error?: string }>;
  onResetLogs: () => void;
  onResetPlans: () => void;
  onResetSeed: () => void;
}

export const SettingsDataSection: React.FC<SettingsDataSectionProps> = ({
  db,
  plan,
  syllabusRaw,
  hasCustomPlan,
  hasCustomSyllabus,
  onImportSeparateFile,
  onResetLogs,
  onResetPlans,
  onResetSeed,
}) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';

  const [importErrorMsg, setImportErrorMsg] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<'logs' | 'plans' | 'seed'>('logs');
  const [confirmReset, setConfirmReset] = useState(false);
  const [eventLogEntries, setEventLogEntries] = useState<EventLogEntry[]>(() => getEventLog());
  const [eventCategoryFilter, setEventCategoryFilter] = useState<'all' | EventLogCategory>('all');
  const [copiedEvents, setCopiedEvents] = useState(false);

  useEffect(() => {
    setEventLogEntries(getEventLog());
    return subscribeEventLog(() => setEventLogEntries(getEventLog()));
  }, []);

  return (
    <>
      {/* Reset Logs & Plans Controls */}
      <div className="glass-subtle subcard-pad">
        <div>
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {isSi ? 'දත්ත හා යළි සැකසුම' : 'Data & Reset'}
          </div>
          <p className="muted-xs mt-1">
            {isSi
              ? 'සියලු අධ්‍යයන වාර්තා හා ලකුණු මකන්නද නැතහොත් කාල සටහන් හා විභාග වේග සැලසුම් යළි සකසන්නද යන්න තෝරන්න.'
              : 'Choose whether to wipe all study logs/marks/XP or reset schedules & exam sprints.'}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <AppSelect
            value={resetTarget}
            onValueChange={(val) => {
              setResetTarget(val as 'logs' | 'plans' | 'seed');
              setConfirmReset(false);
            }}
            ariaLabel={isSi ? 'යළි සැකසීමේ විකල්පය' : 'Reset target'}
            className="min-w-0 flex-1"
            options={[
              {
                value: 'logs',
                label: isSi
                  ? 'සියලු වාර්තා මකන්න (ඉතිහාසය හා ලකුණු — සැලසුම් තබාගන්න)'
                  : 'Reset All Logs (history, XP, marks & paper classes — keep plans)',
              },
              {
                value: 'plans',
                label: isSi
                  ? 'සියලු සැලසුම් යළි සකසන්න (කාල සටහන් හා වේග සැලසුම් — වාර්තා තබාගන්න)'
                  : 'Reset All Plans (schedules & exam sprints — keep logs)',
              },
              {
                value: 'seed',
                label: isSi
                  ? 'සියල්ල මකා මුල් හිස් තත්ත්වයට යළි සකසන්න (දත්ත, සැලසුම් හා විෂය නිර්දේශ)'
                  : 'Full Reset to Blank Default (wipe all data, plans & syllabus)',
              },
            ]}
          />

          {confirmReset ? (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (resetTarget === 'logs') onResetLogs();
                  else if (resetTarget === 'plans') onResetPlans();
                  else onResetSeed();
                  setConfirmReset(false);
                }}
                className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
              >
                {isSi ? 'යළි සැකසීම තහවුරු කරන්න' : 'Confirm Reset'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="glass-subtle rounded-lg px-3 py-2 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap"
              >
                {t('common.cancel')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="rounded-lg border border-rose-500/45 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/20 dark:text-rose-400 whitespace-nowrap shrink-0"
            >
              {isSi ? 'තේරූ දෑ යළි සකසන්න' : 'Reset Selected'}
            </button>
          )}
        </div>

        {/* Separate Data / Plan / Syllabus Import & Export */}
        <div className="space-y-2 border-t border-slate-200/50 pt-3 dark:border-white/10">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            {isSi
              ? 'වෙන වෙනම ගොනු ආයාත හා නිර්යාත කිරීම (දත්ත / සැලසුම / විෂය නිර්දේශය)'
              : 'Separate File Import & Export (Data / Plan / Syllabus)'}
          </div>
          {importErrorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-600 dark:text-rose-300">
              {importErrorMsg}
            </div>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(
              [
                {
                  kind: 'data' as const,
                  title: isSi ? 'දත්ත (db.json)' : 'Data (db.json)',
                  status: `${Object.keys(db.days || {}).length} ${t('common.days')}`,
                  onExport: () => {
                    const blob = new Blob([JSON.stringify(db, null, 2)], {
                      type: 'application/json',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `tantra-nous-db-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                  },
                  canExport: true,
                },
                {
                  kind: 'plan' as const,
                  title: isSi ? 'සැලසුම (plan.json)' : 'Plan (plan.json)',
                  status: hasCustomPlan
                    ? isSi ? 'අභිරුචි ගොනුව' : 'Custom Loaded'
                    : isSi ? 'හිස් මූලික' : 'Blank Default',
                  onExport: () => {
                    if (!plan) return;
                    const portablePlanExport = {
                      schemaVersion: 3,
                      exportedAt: new Date().toISOString(),
                      plan,
                      ...(db.userProfile ? { userProfile: db.userProfile } : {}),
                      ...(db.academicProfile ? { academicProfile: db.academicProfile } : {}),
                      ...(db.routineBlueprint ? { routineBlueprint: db.routineBlueprint } : {}),
                      ...(db.examCampaigns?.length ? { examCampaigns: db.examCampaigns } : {}),
                      ...(db.appearance ? { appearance: db.appearance } : {}),
                      ...(db.language ? { language: db.language } : {}),
                      ...(db.enabledTools !== undefined ? { enabledTools: db.enabledTools } : {}),
                      intensity: db.intensity,
                      focus: db.focus,
                      ...(db.track ? { track: db.track } : {}),
                      ...(typeof db.breakMin === 'number' ? { breakMin: db.breakMin } : {}),
                      ...(typeof db.sleepCutoffMin === 'number'
                        ? { sleepCutoffMin: db.sleepCutoffMin }
                        : {}),
                      ...(db.soundMuted !== undefined ? { soundMuted: db.soundMuted } : {}),
                      ...(db.autosaveEnabled !== undefined
                        ? { autosaveEnabled: db.autosaveEnabled }
                        : {}),
                      ...(db.experimentalFeaturesEnabled !== undefined
                        ? { experimentalFeaturesEnabled: db.experimentalFeaturesEnabled }
                        : {}),
                    };
                    const blob = new Blob([JSON.stringify(portablePlanExport, null, 2)], {
                      type: 'application/json',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `tantra-nous-plan-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                  },
                  canExport: Boolean(plan),
                },
                {
                  kind: 'syllabus' as const,
                  title: isSi ? 'විෂය නිර්දේශය' : 'Syllabus JSON',
                  status: hasCustomSyllabus
                    ? isSi ? 'පූරණය කර ඇත' : 'Loaded'
                    : `${plan?.units.length || 0} ${isSi ? 'ඒකක' : 'units'}`,
                  onExport: () => {
                    const payload = syllabusRaw || { units: plan?.units || [] };
                    const blob = new Blob([JSON.stringify(payload, null, 2)], {
                      type: 'application/json',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `tantra-nous-syllabus-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                  },
                  canExport: Boolean(syllabusRaw || (plan?.units.length || 0) > 0),
                },
              ]
            ).map((slot) => (
              <div key={slot.kind} className="glass-panel rounded-lg p-2.5 text-xs">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {slot.title}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  {slot.status}
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  {onImportSeparateFile && (
                    <label className="glass-subtle flex-1 cursor-pointer inline-flex items-center justify-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap">
                      <Upload className="h-3 w-3" />
                      <span>{isSi ? 'ආයාත' : 'Import'}</span>
                      <input
                        type="file"
                        accept="application/json,.json"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setImportErrorMsg(null);
                          try {
                            const parsed = JSON.parse(await f.text());
                            const res = await onImportSeparateFile(slot.kind, parsed);
                            if (!res.ok && res.error) setImportErrorMsg(res.error);
                          } catch {
                            setImportErrorMsg(
                              isSi
                                ? 'වලංගු JSON ගොනුවක් කියවීමට නොහැකි විය.'
                                : 'Unable to parse valid JSON from this file.'
                            );
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    disabled={!slot.canExport}
                    onClick={slot.onExport}
                    className="glass-subtle flex-1 inline-flex items-center justify-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 disabled:opacity-40 dark:text-slate-200 whitespace-nowrap"
                  >
                    <Download className="h-3 w-3" />
                    <span>{isSi ? 'නිර්යාත' : 'Export'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              setResetTarget('logs');
              setConfirmReset(true);
            }}
            className="glass-subtle rounded-lg px-3 py-1.5 text-xs font-medium text-rose-600 hover:brightness-110 dark:text-rose-400 whitespace-nowrap"
          >
            {t('progress.resetLogs')}
          </button>
          <button
            type="button"
            onClick={() => {
              setResetTarget('plans');
              setConfirmReset(true);
            }}
            className="glass-subtle rounded-lg px-3 py-1.5 text-xs font-medium text-amber-600 hover:brightness-110 dark:text-amber-400 whitespace-nowrap"
          >
            {t('progress.resetPlans')}
          </button>
        </div>
      </div>

      {/* Workspace Event Log */}
      <div className="glass-subtle subcard-pad">
        <div className="row-between">
          <div>
            <div className="section-heading">
              <ListFilter className="accent-text h-4 w-4" />
              <span>
                {isSi
                  ? `සිදුවීම් සටහන (${eventLogEntries.length}/500)`
                  : `Event Log (${eventLogEntries.length}/500)`}
              </span>
            </div>
            <p className="muted-xs mt-0.5">
              {isSi
                ? 'මෑත දැනුම්දීම්, කාල සටහන් වෙනස්කම්, මෙවලම් ක්‍රියා හා ආරක්ෂණ අනතුරු ඇඟවීම්.'
                : 'Recent notifications, schedule adjustments, tool actions, and verification alerts.'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <AppSelect
              value={eventCategoryFilter}
              onValueChange={(val) =>
                setEventCategoryFilter(val as 'all' | EventLogCategory)
              }
              ariaLabel={isSi ? 'සිදුවීම් ප්‍රවර්ගය පෙරන්න' : 'Filter event log category'}
              variant="panel"
              size="xs"
              options={[
                { value: 'all', label: t('common.all') },
                { value: 'planner', label: t('nav.planner') },
                { value: 'tools', label: t('nav.tools') },
                { value: 'room', label: t('nav.studyRoom') },
                { value: 'exam', label: isSi ? 'විභාග' : 'Exams' },
                { value: 'security', label: isSi ? 'ආරක්ෂාව' : 'Security' },
                { value: 'system', label: isSi ? 'පද්ධතිය' : 'System' },
              ]}
            />
            <button
              type="button"
              onClick={() => {
                const filtered =
                  eventCategoryFilter === 'all'
                    ? eventLogEntries
                    : eventLogEntries.filter((e) => e.category === eventCategoryFilter);
                void navigator.clipboard?.writeText(formatEventLogText(filtered));
                setCopiedEvents(true);
                window.setTimeout(() => setCopiedEvents(false), 1600);
              }}
              className="glass-panel inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
            >
              {copiedEvents ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedEvents ? t('common.copied') : t('common.copy')}
            </button>
            <button
              type="button"
              onClick={() => clearEventLog()}
              className="glass-panel rounded-lg px-2.5 py-1 text-xs font-medium text-rose-500 hover:brightness-110 whitespace-nowrap"
            >
              {t('common.clear')}
            </button>
          </div>
        </div>

        {(() => {
          const filtered =
            eventCategoryFilter === 'all'
              ? eventLogEntries
              : eventLogEntries.filter((e) => e.category === eventCategoryFilter);
          if (filtered.length === 0) {
            return (
              <div className="rounded-lg border border-dashed border-slate-300/60 px-3 py-4 text-center text-xs text-slate-500 dark:border-white/15 dark:text-slate-400">
                {isSi
                  ? 'මෙම ප්‍රවර්ගයේ තවම සිදුවීම් වාර්තා වී නැත.'
                  : 'No events logged in this category yet.'}
              </div>
            );
          }
          const catLabelSi: Record<EventLogCategory, string> = {
            planner: 'සැලසුම්',
            tools: 'මෙවලම්',
            room: 'කාමර',
            exam: 'විභාග',
            security: 'ආරක්ෂාව',
            system: 'පද්ධතිය',
          };
          return (
            <div className="learnos-scroll max-h-52 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {filtered.slice(0, 80).map((evt) => (
                <div
                  key={evt.id}
                  className="glass-panel flex items-start justify-between gap-2 rounded-lg px-3 py-1.5"
                >
                  <div className="min-w-0 flex-1">
                    <span className="mr-1.5 font-mono text-[10px] uppercase accent-text">
                      [{isSi ? catLabelSi[evt.category] || evt.category : evt.category}]
                    </span>
                    <span className="text-slate-800 dark:text-slate-200 break-words">
                      {evt.message}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    {new Date(evt.ts).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          );
        })()}
      </div>
    </>
  );
};
