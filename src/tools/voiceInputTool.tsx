import React, { useEffect, useRef, useState } from 'react';
import {
  BookA,
  Check,
  Copy,
  CornerDownLeft,
  Download,
  FileAudio,
  HardDrive,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Settings2,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../hooks/useI18n.ts';
import { clamp } from '../lib/math.ts';
import {
  PARAKEET_ENGLISH_REPO_ID,
  PARAKEET_VARIANTS,
  formatBytesCompact,
  type ParakeetVariantId,
  type ParakeetVoiceController,
} from '../lib/parakeetVoiceEngine.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';
import { AppSelect, AppSwitch } from '../components/ui.tsx';

/**
 * Murmur-inspired live audio waveform HUD shared between the Voice Tool
 * and the Menu Bar Voice Applet.
 */
export const MurmurWaveformHud: React.FC<{
  voice: ParakeetVoiceController;
  compact?: boolean;
  isSi?: boolean;
}> = ({ voice, compact = false, isSi = false }) => {
  const isListening = voice.phase === 'listening';
  const isProcessing = voice.phase === 'transcribing' || voice.phase === 'initializing';
  const isReady = voice.phase === 'ready';

  const barColorClass = isListening
    ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.45)]'
    : isProcessing
      ? 'bg-amber-400'
      : isReady
        ? 'bg-[var(--accent-primary)]/75'
        : 'bg-slate-400/40 dark:bg-white/20';

  const statusText = isListening
    ? isSi
      ? 'සවන් දෙමින් · ඉංග්‍රීසි'
      : 'Listening · English'
    : voice.phase === 'transcribing'
      ? isSi
        ? 'Parakeet පරිවර්තනය කරමින්...'
        : 'Transcribing with Parakeet...'
      : voice.phase === 'downloading'
        ? isSi
          ? 'ආකෘතිය බාගත වෙමින්...'
          : 'Downloading model...'
        : voice.phase === 'initializing'
          ? isSi
            ? 'ආරම්භ වෙමින්...'
            : 'Initializing runtime...'
          : isReady
            ? isSi
              ? 'සූදානම් · ඉංග්‍රීසි පමණි'
              : 'Ready · English only'
            : voice.cacheInfo.cached
              ? isSi
                ? 'සුරැකි ආකෘතිය පූරණයට සූදානම්'
                : 'Cached offline · Click Load'
              : isSi
                ? 'ආකෘතිය බාගත කිරීම අවශ්‍යයි'
                : 'Model download required';

  const mm = String(Math.floor(voice.recordingSec / 60)).padStart(2, '0');
  const ss = String(voice.recordingSec % 60).padStart(2, '0');

  return (
    <div
      className={`rounded-2xl border transition-colors ${
        compact ? 'px-3 py-2.5' : 'px-5 py-4'
      } ${
        isListening
          ? 'border-emerald-500/40 bg-slate-950/90 text-white'
          : isProcessing
            ? 'border-amber-500/35 bg-slate-950/85 text-white'
            : 'border-slate-200/70 bg-slate-950/85 text-white dark:border-white/12'
      }`}
    >
      <div className="flex items-center justify-between gap-3 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              isListening
                ? 'bg-emerald-400 animate-pulse'
                : isProcessing
                  ? 'bg-amber-400 animate-pulse'
                  : isReady
                    ? 'bg-sky-400'
                    : 'bg-slate-400'
            }`}
          />
          <span className="truncate font-medium text-slate-100">{statusText}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-slate-400">
          <span>{voice.activeBackendLabel}</span>
          {isListening && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-300 font-semibold">
                {mm}:{ss}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Reactive spectrum bars (Murmure capsule visualizer) */}
      <div
        className={`mt-3 flex items-center justify-center gap-1 ${
          compact ? 'h-9' : 'h-14'
        }`}
        aria-hidden="true"
      >
        {voice.spectrumBars.map((level, idx) => {
          const heightPct = isListening
            ? clamp(Math.round(level * 100), 14, 100)
            : isProcessing
              ? Math.round(28 + ((idx * 17) % 45))
              : isReady
                ? 14
                : 10;
          return (
            <span
              key={idx}
              style={{ height: `${heightPct}%` }}
              className={`w-1 rounded-full transition-[height] duration-75 ${barColorClass}`}
            />
          );
        })}
      </div>
    </div>
  );
};

export const ParakeetDownloadGateCard: React.FC<{
  voice: ParakeetVoiceController;
  compact?: boolean;
  isSi?: boolean;
}> = ({ voice, compact = false, isSi = false }) => {
  const selectedVariant = PARAKEET_VARIANTS[voice.variant];
  const isBusy = voice.phase === 'downloading' || voice.phase === 'initializing';
  const pct = voice.downloadProgress?.overallPercent ?? 0;

  return (
    <div className="space-y-3 rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5 dark:border-white/12 dark:bg-white/[0.03]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {isSi
              ? 'ඉදිරියට යාමට Parakeet ආකෘතිය බාගත කරන්න'
              : 'Download Parakeet Model to Continue'}
          </div>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            {isSi
              ? 'සම්පූර්ණයෙන්ම පරිශීලක උපාංගය තුළ ධාවනය වන ඉංග්‍රීසි පමණක් වූ Parakeet TDT 0.6B v2 කථන-පෙළ ආකෘතිය. වරක් බාගත කළ පසු නොබැඳිව භාවිතා කළ හැක.'
              : 'English-only Parakeet TDT 0.6B v2 runs 100% locally in your browser (WebGPU/WASM) with zero cloud audio uploads.'}
          </p>
        </div>
        <span className="shrink-0 font-mono text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          EN Only
        </span>
      </div>

      {/* Variant Selector */}
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {(Object.keys(PARAKEET_VARIANTS) as ParakeetVariantId[]).map((vId) => {
          const vSpec = PARAKEET_VARIANTS[vId];
          const active = voice.variant === vId;
          const disabledGpu = vId === 'webgpu-hybrid' && !voice.webGpuSupported;
          return (
            <button
              key={vId}
              type="button"
              disabled={isBusy || disabledGpu}
              onClick={() => {
                voice.setConfig({ variant: vId });
                void voice.refreshCacheStatus(vId);
              }}
              className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                active
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                  : 'border-slate-200/70 bg-white/60 text-slate-700 hover:bg-white dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-300'
              } disabled:opacity-45`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                <span className="truncate">{isSi ? vSpec.labelSi : vSpec.label}</span>
                <span className="shrink-0 font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
                  {vSpec.approxSizeLabel}
                </span>
              </div>
              {!compact && (
                <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                  {disabledGpu
                    ? isSi
                      ? 'මෙම බ්‍රවුසරයේ WebGPU නොමැත'
                      : 'WebGPU unavailable in this browser'
                    : vSpec.detail}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Metadata strip (no pills per design guidelines) */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span>{PARAKEET_ENGLISH_REPO_ID}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">{selectedVariant.approxSizeLabel}</span>
        {voice.cacheInfo.bytes > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {isSi ? 'සුරැකි:' : 'Cached:'} {formatBytesCompact(voice.cacheInfo.bytes)}
            </span>
          </>
        )}
      </div>

      {isBusy && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-200">
            <span className="truncate pr-2">
              {voice.downloadProgress?.file || (isSi ? 'ආරම්භ වෙමින්...' : 'Initializing...')}
            </span>
            <span className="shrink-0">{pct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
            <div
              className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-150"
              style={{ width: `${Math.max(4, pct)}%` }}
            />
          </div>
          {voice.downloadProgress && voice.downloadProgress.totalBytes > 0 && (
            <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {formatBytesCompact(voice.downloadProgress.loadedBytes)} /{' '}
              {formatBytesCompact(voice.downloadProgress.totalBytes)}
            </div>
          )}
        </div>
      )}

      {voice.errorMessage && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-600 dark:text-rose-300">
          {voice.errorMessage}
        </div>
      )}

      <div className="row-wrap">
        {voice.cacheInfo.cached ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void voice.loadCachedModel()}
            className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
          >
            {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mic className="h-3.5 w-3.5" />}
            <span>{isSi ? 'සුරැකි Parakeet පූරණය කරන්න' : 'Load Cached Parakeet (English)'}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void voice.downloadAndInitialize()}
            className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
          >
            {isBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>
              {isBusy
                ? isSi
                  ? 'බාගත වෙමින්...'
                  : 'Downloading...'
                : isSi
                  ? 'Parakeet (ඉංග්‍රීසි) බාගත කර අරඹන්න'
                  : 'Download Parakeet (English) & Continue'}
            </span>
          </button>
        )}

        {voice.cacheInfo.bytes > 0 && !isBusy && (
          <button
            type="button"
            onClick={() => void voice.deleteCachedModel()}
            className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:brightness-110 dark:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{isSi ? 'හිස් කරන්න' : 'Clear Cache'}</span>
          </button>
        )}
      </div>
    </div>
  );
};

const VoiceInputToolPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const voice = ctx.parakeetVoice;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAudioSettings, setShowAudioSettings] = useState(false);

  const voicePhase = voice?.phase;
  const voiceInputMode = voice?.inputMode;
  const startListeningFn = voice?.startListening;
  const stopListeningFn = voice?.stopListeningAndTranscribe;

  useEffect(() => {
    if (voiceInputMode !== 'hold' || !startListeningFn || !stopListeningFn) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (voicePhase === 'ready' && ev.code === 'Space' && (ev.ctrlKey || ev.altKey) && !ev.repeat) {
        ev.preventDefault();
        void startListeningFn();
      }
    };
    const onKeyUp = (ev: KeyboardEvent) => {
      if (ev.code === 'Space' && voicePhase === 'listening') {
        ev.preventDefault();
        void stopListeningFn();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [voicePhase, voiceInputMode, startListeningFn, stopListeningFn]);

  if (!voice) {
    return (
      <div className="glass-panel rounded-2xl p-6 text-xs text-slate-500 dark:text-slate-400">
        {isSi ? 'හඬ එන්ජිම ආරම්භ වෙමින් පවතී...' : 'Initializing Parakeet Voice controller...'}
      </div>
    );
  }

  const modelReady =
    voice.phase === 'ready' || voice.phase === 'listening' || voice.phase === 'transcribing';
  const isListening = voice.phase === 'listening';
  const isTranscribing = voice.phase === 'transcribing';

  const copyValue = async (id: string, text: string) => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      ctx.showToast(isSi ? 'පසුරු පුවරුවට පිටපත් කළා.' : 'Copied transcript.');
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    } catch {
      ctx.showToast(isSi ? 'පිටපත් කිරීමට අවසර නැත.' : 'Clipboard copy blocked.');
    }
  };

  const extractLookupWord = (raw: string): string => {
    const words = raw
      .trim()
      .split(/\s+/)
      .map((w) => w.replace(/[^a-zA-Z'-]/g, ''))
      .filter(Boolean);
    return words[words.length - 1] || '';
  };

  return (
    <div className="space-y-4">
      {/* Header Strip */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {isSi ? 'Parakeet හඬ ආදාන මැදිරිය' : 'Voice Input Studio (Parakeet)'}
            </h2>
            <p className="muted-xs mt-0.5">
              <span>{isSi ? 'ඉංග්‍රීසි පමණි' : 'English only'}</span>
              <span aria-hidden="true"> · </span>
              <span>{isSi ? 'සම්පූර්ණයෙන්ම දේශීයව' : 'On-device Murmur-style HUD'}</span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono tabular-nums">{voice.activeBackendLabel}</span>
            </p>
          </div>

          <div className="row-wrap">
            <button
              type="button"
              onClick={() => setShowAudioSettings((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                showAudioSettings
                  ? 'accent-btn'
                  : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>{isSi ? 'සැකසුම්' : 'Audio & Model'}</span>
            </button>
          </div>
        </div>

        {/* Audio & Model Configuration Drawer */}
        {showAudioSettings && (
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200/60 pt-4 dark:border-white/10 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                <span>{isSi ? 'මයික්‍රෆෝන උපාංගය' : 'Microphone Input'}</span>
                <button
                  type="button"
                  onClick={() => void voice.refreshAudioDevices()}
                  className="inline-flex items-center gap-1 text-[11px] accent-text hover:underline"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>{isSi ? 'යළි පරීක්ෂා කරන්න' : 'Refresh'}</span>
                </button>
              </div>
              <AppSelect
                value={voice.deviceId || '__default__'}
                onValueChange={(val) =>
                  voice.setConfig({ deviceId: val === '__default__' ? '' : val })
                }
                ariaLabel="Microphone Input"
                options={[
                  { value: '__default__', label: isSi ? 'පද්ධති පෙරනිමි මයික්‍රෆෝනය' : 'System Default Microphone' },
                  ...voice.devices.map((d) => ({ value: d.deviceId, label: d.label })),
                ]}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                <span>{isSi ? 'පටිගත කිරීමේ ප්‍රකාරය' : 'Recording Trigger Mode'}</span>
                <div className="flex items-center gap-1 rounded-lg bg-slate-200/60 p-0.5 dark:bg-white/10">
                  {(['toggle', 'hold'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => voice.setConfig({ inputMode: m })}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        voice.inputMode === m
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {m === 'toggle'
                        ? isSi
                          ? 'ක්ලික් මාරුව'
                          : 'Toggle'
                        : isSi
                          ? 'Ctrl+Alt+Space'
                          : 'Hold Key'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200">
                <span>{isSi ? 'පරිවර්තනය ස්වයංක්‍රීයව පිටපත් කරන්න' : 'Auto-copy transcript'}</span>
                <AppSwitch
                  checked={voice.autoCopy}
                  onCheckedChange={(checked) => voice.setConfig({ autoCopy: checked })}
                  ariaLabel="Auto-copy transcript"
                />
              </div>
            </div>

            {voice.cacheInfo.bytes > 0 && (
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/40 pt-3 text-xs dark:border-white/10">
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <HardDrive className="h-3.5 w-3.5 text-slate-400" />
                  <span>
                    {isSi ? 'උපාංගයේ සුරැකි Parakeet ගොනු:' : 'Local IndexedDB model cache:'}{' '}
                    <span className="font-mono font-semibold tabular-nums">
                      {formatBytesCompact(voice.cacheInfo.bytes)}
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void voice.deleteCachedModel()}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isSi ? 'ආකෘති කෑෂය මකන්න' : 'Remove Downloaded Model'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Model Gate OR Murmur Recorder Stage */}
      {!modelReady ? (
        <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <MurmurWaveformHud voice={voice} isSi={isSi} />
          <ParakeetDownloadGateCard voice={voice} isSi={isSi} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Primary Capture & Waveform Panel */}
          <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4 lg:col-span-7">
            <MurmurWaveformHud voice={voice} isSi={isSi} />

            {/* Tactile Murmur Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="row-wrap">
                {!isListening ? (
                  <button
                    type="button"
                    disabled={isTranscribing}
                    onClick={() => void voice.startListening()}
                    className="accent-btn inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-50"
                  >
                    {isTranscribing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Mic className="h-4 w-4" />
                    )}
                    <span>
                      {isTranscribing
                        ? isSi
                          ? 'පරිවර්තනය වෙමින්...'
                          : 'Transcribing...'
                        : isSi
                          ? 'ඉංග්‍රීසි කථනය අරඹන්න'
                          : 'Start Dictation (English)'}
                    </span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void voice.stopListeningAndTranscribe()}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>{isSi ? 'නවතා පරිවර්තනය කරන්න' : 'Stop & Transcribe'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => voice.cancelListening()}
                      className="glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{isSi ? 'අවලංගු කරන්න' : 'Cancel'}</span>
                    </button>
                  </>
                )}
              </div>

              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(ev) => {
                    const file = ev.target.files?.[0];
                    if (file) void voice.transcribeAudioFile(file);
                    ev.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={isListening || isTranscribing}
                  onClick={() => fileInputRef.current?.click()}
                  className="glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:brightness-110 disabled:opacity-50 dark:text-slate-200"
                >
                  <FileAudio className="h-3.5 w-3.5" />
                  <span>{isSi ? 'ශ්‍රව්‍ය ගොනුවක් පරිවර්තනය' : 'Transcribe Audio File'}</span>
                </button>
              </div>
            </div>

            {/* Active Editable Transcript Box */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>{isSi ? 'සජීවී ඉංග්‍රීසි පෙළ ප්‍රතිදානය' : 'Transcript Output'}</span>
                {voice.lastTranscript && (
                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {voice.lastTranscript.trim().split(/\s+/).filter(Boolean).length} words
                  </span>
                )}
              </div>
              <textarea
                value={voice.lastTranscript}
                onChange={(ev) => voice.setLastTranscript(ev.target.value)}
                rows={4}
                placeholder={
                  isSi
                    ? 'ඔබ කතා කරන ඉංග්‍රීසි වචන මෙහි දිස්වේ...'
                    : 'Your English dictation appears here. Edit freely, insert into a planner input, look up words, or turn into a study block...'
                }
                className="w-full rounded-xl border border-slate-200/70 bg-white/75 px-3 py-2.5 text-sm leading-relaxed text-slate-900 outline-none focus:border-[var(--accent-primary)] dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-100"
              />
              <div className="row-wrap">
                <button
                  type="button"
                  disabled={!voice.lastTranscript.trim()}
                  onClick={() => void copyValue('current', voice.lastTranscript)}
                  className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 disabled:opacity-40 dark:text-slate-200"
                >
                  {copiedId === 'current' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{isSi ? 'පිටපත් කරන්න' : 'Copy'}</span>
                </button>

                {voice.hasLastFocusedEditable && (
                  <button
                    type="button"
                    disabled={!voice.lastTranscript.trim()}
                    onClick={() => {
                      const ok = voice.insertTextIntoLastTarget(voice.lastTranscript);
                      if (ok) {
                        ctx.showToast(isSi ? 'අවසන් ආදාන කොටුවට එක් කළා.' : 'Inserted into focused input.');
                      }
                    }}
                    className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 disabled:opacity-40 dark:text-slate-200"
                  >
                    <CornerDownLeft className="h-3.5 w-3.5" />
                    <span>{isSi ? 'ආදානයට ඇතුළු කරන්න' : 'Insert to Field'}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!voice.lastTranscript.trim()}
                  onClick={() => {
                    const clean = voice.lastTranscript.trim();
                    if (!clean) return;
                    ctx.onQuickAddStudyBlock(clean.slice(0, 72), 45);
                    ctx.showToast(isSi ? 'අධ්‍යයන කාල සැසියක් සෑදුවා.' : 'Created 45m study block from dictation.');
                  }}
                  className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 disabled:opacity-40 dark:text-slate-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isSi ? 'සැසියක් ලෙස එක් කරන්න' : 'Create Study Block'}</span>
                </button>

                {ctx.onLookupDictionaryWord && (
                  <button
                    type="button"
                    disabled={!extractLookupWord(voice.lastTranscript)}
                    onClick={() => {
                      const word = extractLookupWord(voice.lastTranscript);
                      if (word) ctx.onLookupDictionaryWord?.(word);
                    }}
                    className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 disabled:opacity-40 dark:text-slate-200"
                  >
                    <BookA className="h-3.5 w-3.5" />
                    <span>{isSi ? 'ශබ්දකෝෂයෙන් බලන්න' : 'Define Last Word'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right Panel: Dictation History */}
          <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col lg:col-span-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {isSi ? 'සැසි පිටපත් ඉතිහාසය' : 'Recent Transcripts'} ({voice.history.length})
              </div>
              {voice.history.length > 0 && (
                <button
                  type="button"
                  onClick={() => voice.clearHistory()}
                  className="text-[11px] font-medium text-rose-500 hover:underline"
                >
                  {isSi ? 'හිස් කරන්න' : 'Clear'}
                </button>
              )}
            </div>

            {voice.history.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200/70 p-6 text-center text-xs text-slate-500 dark:border-white/12 dark:text-slate-400">
                <Mic className="mb-2 h-5 w-5 opacity-60" />
                <div>
                  {isSi
                    ? 'තවම පරිවර්තන නැත. ඉංග්‍රීසි කථනය අරඹන්න.'
                    : 'No transcripts yet. Record a short English phrase or drop an audio clip.'}
                </div>
              </div>
            ) : (
              <div className="learnos-scroll max-h-[380px] space-y-2 overflow-y-auto pr-1">
                {voice.history.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200/60 bg-white/55 p-3 dark:border-white/10 dark:bg-white/[0.03]"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">
                        {new Date(item.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {item.durationSec}s
                        {item.rtf !== undefined ? ` · RTF ${item.rtf}` : ''}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void copyValue(item.id, item.text)}
                          title="Copy"
                          className="rounded p-1 hover:bg-slate-200/60 dark:hover:bg-white/10"
                        >
                          {copiedId === item.id ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => voice.removeHistoryEntry(item.id)}
                          title="Remove"
                          className="rounded p-1 hover:bg-rose-500/15 hover:text-rose-500"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <p
                      onClick={() => voice.setLastTranscript(item.text)}
                      className="mt-1 cursor-pointer text-xs leading-relaxed text-slate-800 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white"
                    >
                      {item.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const voiceInputToolPlugin: ToolPlugin = {
  id: 'voice_input',
  name: 'Voice Input (Parakeet)',
  shortName: 'Voice',
  subtitle: 'Offline English Parakeet dictation, Murmur HUD & audio transcription',
  description:
    'Local English-only speech recognition powered by NVIDIA Parakeet TDT with a Murmur-inspired audio waveform HUD and audio file transcription.',
  category: 'focus',
  icon: Mic,
  defaultEnabled: true,
  getStatus: (ctx) => {
    const phase = ctx.parakeetVoice?.phase;
    if (phase === 'listening') return { label: 'Listening', active: true };
    if (phase === 'transcribing') return { label: 'Transcribing', active: true };
    if (phase === 'ready') return { label: 'Ready (EN)', active: true };
    return { label: 'Setup', active: false };
  },
  render: (ctx) => <VoiceInputToolPanel ctx={ctx} />,
};
