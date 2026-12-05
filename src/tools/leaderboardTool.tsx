import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Download,
  EyeOff,
  FileCheck2,
  Flame,
  Lock,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import type { LeaderboardPrivacyPrefs } from '../types.ts';
import type { LeaderboardPeerEntry } from '../lib/controllerTypes.ts';
import {
  DEFAULT_LEADERBOARD_PRIVACY,
  type LeaderboardSortKey,
  type LeaderboardTimeframe,
  hasAnyLeaderboardSharing,
  sanitizeLeaderboardPrivacy,
  shortKeyFingerprint,
} from '../lib/leaderboard.ts';
import { readSessionJSON, writeSessionJSON } from '../lib/safeStorage.ts';
import { useI18n } from '../hooks/useI18n.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';

const LEADERBOARD_UI_KEY = 'tantra_leaderboard_ui_v1';

interface LeaderboardUiState {
  timeframe: LeaderboardTimeframe;
  sortBy: LeaderboardSortKey;
  showPrivacyPanel: boolean;
}

function fmtHoursMin(totalMin: number | null): string {
  if (totalMin === null) return '—';
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function fmtRelativeTime(ts: number, isSi: boolean): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return isSi ? 'දැන්' : 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return isSi ? `මිනි ${mins}` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isSi ? `පැ ${hrs}` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return isSi ? `දින ${days}` : `${days}d ago`;
}

function getBucketSortValue(
  entry: LeaderboardPeerEntry,
  timeframe: LeaderboardTimeframe,
  sortBy: LeaderboardSortKey
): number | null {
  const b = entry.buckets[timeframe];
  switch (sortBy) {
    case 'studyMin':
      return b.studyMin;
    case 'exercises':
      return b.exercises;
    case 'papers':
      return b.papers;
    case 'focusScore':
      return b.focusScore;
    case 'studyRoomMin':
      return b.studyRoomMin;
    case 'xpDelta':
    default:
      return b.xpDelta;
  }
}

const LeaderboardPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const lb = ctx.leaderboard;

  const [uiState, setUiState] = useState<LeaderboardUiState>(() =>
    readSessionJSON<LeaderboardUiState>(LEADERBOARD_UI_KEY, {
      timeframe: 'week',
      sortBy: 'xpDelta',
      showPrivacyPanel: true,
    })
  );

  const updateUi = (patch: Partial<LeaderboardUiState>) => {
    setUiState((prev) => {
      const next = { ...prev, ...patch };
      writeSessionJSON(LEADERBOARD_UI_KEY, next);
      return next;
    });
  };

  const privacy = useMemo(
    () => sanitizeLeaderboardPrivacy(ctx.db.leaderboardPrivacy ?? DEFAULT_LEADERBOARD_PRIVACY),
    [ctx.db.leaderboardPrivacy]
  );
  const sharingEnabled = hasAnyLeaderboardSharing(privacy);

  const sortedEntries = useMemo(() => {
    const list = [...lb.entries];
    list.sort((a, b) => {
      const av = getBucketSortValue(a, uiState.timeframe, uiState.sortBy);
      const bv = getBucketSortValue(b, uiState.timeframe, uiState.sortBy);
      if (av === null && bv === null) {
        if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      }
      if (av === null) return 1;
      if (bv === null) return -1;
      if (bv !== av) return bv - av;
      // Tie-breaker: XP -> Study minutes -> Name
      const ax = a.buckets[uiState.timeframe].xpDelta ?? -1;
      const bx = b.buckets[uiState.timeframe].xpDelta ?? -1;
      if (bx !== ax) return bx - ax;
      return a.displayName.localeCompare(b.displayName);
    });
    return list;
  }, [lb.entries, uiState.sortBy, uiState.timeframe]);

  const togglePrivacyKey = (key: keyof LeaderboardPrivacyPrefs) => {
    ctx.mutateDb((draft) => {
      const cur = sanitizeLeaderboardPrivacy(draft.leaderboardPrivacy);
      draft.leaderboardPrivacy = {
        ...cur,
        [key]: !cur[key],
      };
    });
  };

  const setAllPrivacy = (val: boolean) => {
    ctx.mutateDb((draft) => {
      draft.leaderboardPrivacy = {
        shareStudyTime: val,
        shareExercises: val,
        sharePapersXp: val,
        shareInsights: val,
        shareStudyRoom: val,
      };
    });
  };

  const handleExportPacket = async () => {
    const json = await lb.exportMyPacketJson();
    if (!json) {
      ctx.showToast(isSi ? 'අත්සන් කළ පැකට්ටුව සෑදිය නොහැකි විය.' : 'Could not sign local leaderboard packet.');
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tantra-leaderboard-signed-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    ctx.showToast(isSi ? 'අත්සන් කළ පැකට්ටුව නිර්යාත කරන ලදී.' : 'Exported signed leaderboard packet.');
  };

  const handleImportPacket = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const res = await lb.importPeerPacketJson(parsed);
      if (res.ok) {
        ctx.showToast(isSi ? 'සත්‍යාපිත මිතුරු දත්ත එක් කළා.' : 'Verified and imported peer leaderboard data.');
      } else {
        ctx.showToast(
          isSi ? `ප්‍රතික්ෂේප විය: ${res.error || 'වලංගු නැත'}` : `Rejected tampered/invalid packet: ${res.error}`
        );
      }
    } catch {
      ctx.showToast(isSi ? 'වලංගු JSON ගොනුවක් නොවේ.' : 'Unable to parse valid JSON file.');
    }
  };

  const privacyOptions: Array<{
    key: keyof LeaderboardPrivacyPrefs;
    label: string;
    desc: string;
  }> = [
    {
      key: 'shareStudyTime',
      label: isSi ? 'අධ්‍යයන කාලය' : 'Study Time',
      desc: isSi ? 'දෛනික, සතිපතා හා මාසික පැය ගණන' : 'Daily, weekly & monthly focused hours',
    },
    {
      key: 'shareExercises',
      label: isSi ? 'අභ්‍යාස සහ පුහුණු' : 'Exercises & Practice',
      desc: isSi ? 'ව්‍යායාම, ප්‍රශ්න හා පුහුණු වාර' : 'Workouts, questions solved & FSRS reviews',
    },
    {
      key: 'sharePapersXp',
      label: isSi ? 'ප්‍රශ්න පත්‍ර හා ලකුණු' : 'Papers & XP',
      desc: isSi ? 'සම්පූර්ණ කළ පත්‍ර හා උපයූ XP' : 'Past/OMR papers & earned XP delta',
    },
    {
      key: 'shareInsights',
      label: isSi ? 'අවධාන විශ්ලේෂණ' : 'Focus Score',
      desc: isSi ? 'අවධාන ගුණාත්මක භාවය (%)' : '0–100 focus honesty & accuracy score',
    },
    {
      key: 'shareStudyRoom',
      label: isSi ? 'අධ්‍යයන කාමර කාලය' : 'Study Room Stats',
      desc: isSi ? 'සමාන්තර කාමර කාලය හා පණිවිඩ' : 'Peer room minutes & chat count',
    },
  ];

  const sortColumns: Array<{
    id: LeaderboardSortKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'xpDelta', label: isSi ? 'XP ලකුණු' : 'XP', icon: Flame },
    { id: 'studyMin', label: isSi ? 'අධ්‍යයන කාලය' : 'Study Time', icon: Clock },
    { id: 'papers', label: isSi ? 'ප්‍රශ්න පත්‍ර' : 'Papers', icon: FileCheck2 },
    { id: 'exercises', label: isSi ? 'අභ්‍යාස' : 'Exercises', icon: Sparkles },
    { id: 'focusScore', label: isSi ? 'අවධාන ලකුණු' : 'Focus Score', icon: ShieldCheck },
    { id: 'studyRoomMin', label: isSi ? 'කාමර කාලය' : 'Room Time', icon: Users },
  ];

  const openRelays = lb.relayStatuses.filter((r) => r.label === 'open').length;

  return (
    <div className="space-y-4">
      {/* Top Banner */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="accent-text h-5 w-5" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {isSi ? 'සමවයස් ප්‍රමුඛතා පුවරුව' : 'Peer-to-Peer Verified Leaderboard'}
              </h3>
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-3 w-3" />
                {isSi ? 'සත්‍යාපිත' : 'Signed · Anti-Tamper'}
              </span>
            </div>
            <p className="muted-xs mt-1">
              {isSi
                ? 'සියලු දත්ත ගුප්තලේඛන අත්සන් මගින් සත්‍යාපනය කෙරේ. නොබැඳි අවස්ථාවේදී පවා සුරැකි දත්ත බැලිය හැක.'
                : 'Cryptographically signed P2P peer sync with local SQLite & IndexedDB offline cache. Tampered or rolled-back stats are rejected.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:text-slate-200">
              <Radio
                className={`h-3.5 w-3.5 ${
                  lb.connectedPeerCount > 0 || openRelays > 0 ? 'text-emerald-500' : 'text-slate-400'
                }`}
              />
              <span>
                {isSi
                  ? `මිතුරන් ${lb.connectedPeerCount} · සුරැකි ${lb.entries.length - 1}`
                  : `${lb.connectedPeerCount} live · ${lb.entries.length - 1} cached`}
              </span>
            </span>

            <button
              type="button"
              onClick={() => void lb.syncNow()}
              disabled={lb.syncing}
              className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${lb.syncing ? 'animate-spin' : ''}`} />
              <span>{isSi ? 'සමමුහුර්ත කරන්න' : 'Sync Now'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExportPacket()}
              className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
              title={isSi ? 'අත්සන් කළ JSON නිර්යාත කරන්න' : 'Export Signed Packet JSON'}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isSi ? 'නිර්යාත' : 'Export'}</span>
            </button>

            <label className="glass-subtle inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200">
              <Upload className="h-3.5 w-3.5" />
              <span>{isSi ? 'ආයාත' : 'Import'}</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleImportPacket(e)}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {(lb.rejectedCount > 0 || lb.lastError || lb.lastSyncedAt) && (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            {lb.lastSyncedAt && (
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                {isSi ? `අවසන් සමමුහුර්තය: ${fmtRelativeTime(lb.lastSyncedAt, true)}` : `Synced ${fmtRelativeTime(lb.lastSyncedAt, false)}`}
              </span>
            )}
            {lb.rejectedCount > 0 && (
              <span className="font-mono text-amber-600 dark:text-amber-300">
                {isSi
                  ? `වලංගු නොවන පැකට් ${lb.rejectedCount} ක් ප්‍රතික්ෂේප කෙරිණි`
                  : `${lb.rejectedCount} tampered/invalid packet(s) rejected`}
              </span>
            )}
            {lb.lastError && <span className="text-amber-600 dark:text-amber-300">{lb.lastError}</span>}
          </div>
        )}
      </div>

      {/* Opt-in Privacy Controls (All OFF by default) */}
      <div className="glass-panel rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => updateUi({ showPrivacyPanel: !uiState.showPrivacyPanel })}
            className="flex items-center gap-2 text-left"
          >
            <Lock className={`h-4 w-4 ${sharingEnabled ? 'accent-text' : 'text-slate-400'}`} />
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {isSi ? 'පෞද්ගලිකත්ව සහ බෙදාගැනීමේ පාලන (පෙරනිමියෙන් අක්‍රීයයි)' : 'Opt-In Sharing Privacy (All Off by Default)'}
              </div>
              <div className="muted-2xs">
                {sharingEnabled
                  ? isSi
                    ? 'තෝරාගත් කාණ්ඩ පමණක් P2P හරහා බෙදා ගැනේ.'
                    : 'Only toggled categories are included in your signed leaderboard broadcast.'
                  : isSi
                    ? 'සියලු බෙදාගැනීම් විරාම ගන්වා ඇත — ඔබේ සංඛ්‍යා කිසිවෙකුට නොයවයි.'
                    : 'All sharing is off — your numbers stay strictly private on your device.'}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            {sharingEnabled && (
              <button
                type="button"
                onClick={() => setAllPrivacy(false)}
                className="glass-subtle rounded-lg px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:brightness-110 dark:text-rose-400"
              >
                {isSi ? 'සියල්ල නවතන්න' : 'Pause All'}
              </button>
            )}
            <button
              type="button"
              onClick={() => updateUi({ showPrivacyPanel: !uiState.showPrivacyPanel })}
              className="glass-subtle rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
            >
              {uiState.showPrivacyPanel ? (isSi ? 'සඟවන්න' : 'Hide') : isSi ? 'වෙනස් කරන්න' : 'Configure'}
            </button>
          </div>
        </div>

        {uiState.showPrivacyPanel && (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {privacyOptions.map((item) => {
              const on = privacy[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => togglePrivacyKey(item.key)}
                  className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition-all ${
                    on
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'glass-subtle opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {item.label}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        on
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-500/15 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {on ? (isSi ? 'සක්‍රීය' : 'ON') : isSi ? 'අක්‍රීය' : 'OFF'}
                    </span>
                  </div>
                  <span className="mt-1 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                    {item.desc}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Timeframe & Sort Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="glass-subtle inline-flex rounded-xl p-1">
          {(
            [
              ['day', isSi ? 'අද (දිනය)' : 'Day'],
              ['week', isSi ? 'සතිය (දින 7)' : 'Week'],
              ['month', isSi ? 'මාසය (දින 30)' : 'Month'],
            ] as Array<[LeaderboardTimeframe, string]>
          ).map(([tf, label]) => (
            <button
              key={tf}
              type="button"
              onClick={() => updateUi({ timeframe: tf })}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                uiState.timeframe === tf
                  ? 'accent-btn'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {sortColumns.map((col) => {
            const Icon = col.icon;
            const active = uiState.sortBy === col.id;
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => updateUi({ sortBy: col.id })}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'accent-btn'
                    : 'glass-subtle text-slate-600 hover:brightness-110 dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{col.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Rankings Table */}
      <div className="glass-panel overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/60 text-[11px] uppercase tracking-wider text-slate-500 dark:border-white/10 dark:text-slate-400">
                <th className="px-4 py-3 font-semibold">#</th>
                <th className="px-3 py-3 font-semibold">{isSi ? 'ශිෂ්‍යයා' : 'Scholar'}</th>
                <th className="px-3 py-3 font-semibold">{isSi ? 'අධ්‍යයන කාලය' : 'Study'}</th>
                <th className="px-3 py-3 font-semibold">{isSi ? 'අභ්‍යාස' : 'Exercises'}</th>
                <th className="px-3 py-3 font-semibold">{isSi ? 'පත්‍ර' : 'Papers'}</th>
                <th className="px-3 py-3 font-semibold">{isSi ? 'XP' : 'XP'}</th>
                <th className="px-3 py-3 font-semibold">{isSi ? 'අවධානය' : 'Focus'}</th>
                <th className="px-3 py-3 font-semibold">{isSi ? 'කාමරය' : 'Room'}</th>
                <th className="px-4 py-3 font-semibold text-right">{isSi ? 'යාවත්කාලීන' : 'Updated'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/40 dark:divide-white/5">
              {sortedEntries.map((entry, idx) => {
                const bucket = entry.buckets[uiState.timeframe];
                const isTop1 = idx === 0 && getBucketSortValue(entry, uiState.timeframe, uiState.sortBy) !== null;
                const hiddenCell = (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
                    <EyeOff className="h-3 w-3" />
                    <span>{isSi ? 'සැඟවූ' : 'Private'}</span>
                  </span>
                );
                return (
                  <tr
                    key={entry.pubKey}
                    className={`transition-colors ${
                      entry.isSelf
                        ? 'bg-[var(--accent-soft)]/50'
                        : 'hover:bg-slate-200/20 dark:hover:bg-white/5'
                    }`}
                  >
                    <td className="px-4 py-3 font-mono font-bold tabular-nums">
                      {isTop1 ? (
                        <span className="inline-flex items-center gap-1 text-amber-500">
                          <Crown className="h-4 w-4" />1
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">{idx + 1}</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        {entry.avatarDataUrl ? (
                          <img
                            src={entry.avatarDataUrl}
                            alt={entry.displayName}
                            className="h-8 w-8 rounded-full object-cover ring-1 ring-white/20"
                          />
                        ) : (
                          <div className="glass-subtle flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-bold text-slate-700 dark:text-slate-200">
                            {entry.displayName.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-semibold text-slate-900 dark:text-white">
                              {entry.displayName}
                            </span>
                            {entry.isSelf && (
                              <span className="rounded bg-[var(--accent-primary)]/15 px-1.5 py-0.5 text-[10px] font-bold accent-text">
                                {isSi ? 'ඔබ' : 'YOU'}
                              </span>
                            )}
                            {entry.verifiedSignature && (
                              <span
                                title={`${entry.alg} · ${shortKeyFingerprint(entry.pubKey)}`}
                                className="inline-flex items-center gap-0.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
                              >
                                <ShieldCheck className="h-3 w-3" />
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                            {entry.trackNote && <span className="truncate max-w-[160px]">{entry.trackNote}</span>}
                            <span className="font-mono opacity-75">
                              {shortKeyFingerprint(entry.pubKey)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold tabular-nums">
                      {bucket.studyMin === null ? hiddenCell : fmtHoursMin(bucket.studyMin)}
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold tabular-nums">
                      {bucket.exercises === null ? hiddenCell : bucket.exercises}
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold tabular-nums">
                      {bucket.papers === null ? hiddenCell : bucket.papers}
                    </td>
                    <td className="px-3 py-3 font-mono font-bold tabular-nums accent-text">
                      {bucket.xpDelta === null ? hiddenCell : bucket.xpDelta.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold tabular-nums">
                      {bucket.focusScore === null ? hiddenCell : `${bucket.focusScore}%`}
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold tabular-nums">
                      {bucket.studyRoomMin === null
                        ? hiddenCell
                        : `${fmtHoursMin(bucket.studyRoomMin)} (${bucket.studyRoomMessages ?? 0})`}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {entry.isSelf ? (isSi ? 'සජීවී' : 'Live') : fmtRelativeTime(entry.issuedAt, isSi)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const leaderboardToolPlugin: ToolPlugin = {
  id: 'leaderboard',
  name: 'Peer Leaderboard',
  shortName: 'Leaderboard',
  subtitle: 'Tamper-resistant P2P rankings with opt-in privacy',
  description:
    'Compare daily, weekly, and monthly study progress across signed peer logbooks cached offline.',
  category: 'social',
  icon: Trophy,
  defaultEnabled: true,
  getStatus: (ctx) => {
    const peerCount = Math.max(0, ctx.leaderboard.entries.length - 1);
    const sharing = hasAnyLeaderboardSharing(
      sanitizeLeaderboardPrivacy(ctx.db.leaderboardPrivacy)
    );
    return {
      label: sharing ? `${peerCount} peers · Sharing` : `${peerCount} peers · Private`,
      active: ctx.leaderboard.connectedPeerCount > 0 || sharing,
    };
  },
  render: (ctx) => <LeaderboardPanel ctx={ctx} />,
};
