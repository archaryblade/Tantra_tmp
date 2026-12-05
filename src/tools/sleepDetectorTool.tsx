import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Download,
  Eye,
  Film,
  FlaskConical,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AppSelect } from '../components/ui.tsx';
import { useI18n } from '../hooks/useI18n.ts';
import type { WakefulController, WakefulRotationSetting } from '../hooks/useWakeful.ts';
import type { ToolPlugin } from './types.ts';

const SleepDetectorPanel: React.FC<{
  wakeful: WakefulController;
  onOpenExperimentalSettings?: () => void;
}> = ({ wakeful, onOpenExperimentalSettings }) => {
  const { lang, t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);
  const importJsonInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmErase, setConfirmErase] = useState(false);

  const registerCanvas = wakeful.registerCanvas;
  useEffect(() => {
    registerCanvas(canvasRef.current);
    return () => {
      registerCanvas(null);
    };
  }, [registerCanvas]);

  const stageBorderClass =
    wakeful.stageState === 'alarm'
      ? 'border-rose-500 ring-2 ring-rose-500/60 animate-pulse'
      : wakeful.stageState === 'warn'
        ? 'border-amber-500/80'
        : wakeful.stageState === 'awake'
          ? 'border-emerald-500/80'
          : 'border-slate-300/60 dark:border-white/15';

  const activeUnratedAlert = wakeful.activeAlertId
    ? wakeful.history.find((h) => h.id === wakeful.activeAlertId && h.rating === null)
    : undefined;

  return (
    <div className="space-y-4">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
            <FlaskConical className="h-3 w-3" />
            {lang === 'si' ? 'පර්යේෂණාත්මක · Opt-in' : 'Experimental · Opt-in'}
          </span>
          <span className="text-slate-700 dark:text-slate-200">
            {lang === 'si'
              ? 'වෙබ් කැමරාව සහ අඛණ්ඩ දේශීය CPU/GPU මුහුණු ආකෘති (~12 MB) භාවිතා කරයි. කැමරාව ආරම්භ කළ විට පමණක් ක්‍රියාත්මක වේ.'
              : 'Uses your webcam and continuous local CPU/GPU MediaPipe inference (~12 MB model). Camera remains off until you start it.'}
          </span>
        </div>
        {onOpenExperimentalSettings && (
          <button
            type="button"
            onClick={onOpenExperimentalSettings}
            className="glass-subtle shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-amber-700 hover:brightness-110 dark:text-amber-300"
          >
            {lang === 'si' ? 'සැකසුම් විවෘත කරන්න' : 'Open Settings'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 @3xl:grid-cols-12">
      {/* Left: Live Camera / Video Stage + Controls */}
      <section className="glass-panel min-w-0 rounded-2xl p-5 @3xl:col-span-7">
        <div
          className={`relative aspect-[4/3] w-full overflow-hidden rounded-xl border-2 bg-slate-950 transition-colors ${stageBorderClass}`}
        >
          <canvas
            ref={canvasRef}
            className={`absolute inset-0 h-full w-full object-contain ${
              wakeful.watching && !wakeful.usingFile ? '-scale-x-100' : ''
            }`}
          />
          {!wakeful.watching && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-xs text-slate-300">
              <Camera className="mb-3 h-8 w-8 shrink-0 text-slate-400" />
              <p className="max-w-md break-words leading-relaxed text-slate-200">{wakeful.idleText}</p>
            </div>
          )}
          {wakeful.watching && wakeful.bannerText && (
            <div
              className={`absolute inset-x-0 bottom-0 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-sm ${
                wakeful.stageState === 'alarm'
                  ? 'bg-rose-600/85'
                  : wakeful.stageState === 'warn'
                    ? 'bg-amber-600/80'
                    : 'bg-slate-950/75'
              }`}
            >
              {wakeful.bannerText}
            </div>
          )}
        </div>

        {/* Controls Row */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={wakeful.loadingModel}
            onClick={() => {
              if (wakeful.watching) wakeful.stopWatching();
              else void wakeful.startWatching(null);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50 ${
              wakeful.watching
                ? 'bg-rose-600 text-white hover:bg-rose-500'
                : 'accent-btn'
            }`}
          >
            {wakeful.watching ? (
              <CameraOff className="h-3.5 w-3.5" />
            ) : (
              <Camera className="h-3.5 w-3.5" />
            )}
            <span>
              {wakeful.loadingModel
                ? lang === 'si'
                  ? 'මුහුණු ආකෘතිය පූරණය වෙමින්…'
                  : 'Loading Face Model…'
                : wakeful.watching
                  ? t('sleep.stopCamera')
                  : t('sleep.startCamera')}
            </span>
          </button>

          <button
            type="button"
            disabled={wakeful.loadingModel}
            onClick={() => videoFileInputRef.current?.click()}
            className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-slate-800 hover:brightness-110 dark:text-slate-100 whitespace-nowrap"
          >
            <Film className="h-3.5 w-3.5" />
            {lang === 'si' ? 'වීඩියෝ ගොනුවකින් පරීක්ෂා කරන්න' : 'Test on Video File'}
          </button>
          <input
            ref={videoFileInputRef}
            type="file"
            accept="video/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void wakeful.startWatching(f);
            }}
            className="hidden"
          />

          <button
            type="button"
            disabled={!wakeful.canRecalibrate}
            onClick={wakeful.recalibrate}
            className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 hover:brightness-110 disabled:opacity-40 dark:text-slate-100 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {lang === 'si' ? 'යළි ක්‍රමාංකනය' : 'Recalibrate'}
          </button>

          <button
            type="button"
            disabled={!wakeful.alerting}
            onClick={wakeful.silenceAlarm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-35 whitespace-nowrap"
          >
            <VolumeX className="h-3.5 w-3.5" />
            {t('sleep.silenceAlarm')}
          </button>

          <button
            type="button"
            onClick={wakeful.testAlarm}
            className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 hover:brightness-110 dark:text-slate-100 whitespace-nowrap"
          >
            <Volume2 className="h-3.5 w-3.5" />
            {t('sleep.testAlarm')}
          </button>
        </div>

        {/* Feedback Learner Rating Bar */}
        <div className="glass-subtle mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs">
          <div className="row-wrap">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {lang === 'si' ? 'අවසන් අනතුරු ඇඟවීම නිවැරදිද?' : 'Was the last alert right?'}
            </span>
            <button
              type="button"
              disabled={!activeUnratedAlert}
              onClick={() => activeUnratedAlert && wakeful.rateAlert(activeUnratedAlert.id, 1)}
              className="glass-panel inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-emerald-700 hover:brightness-110 disabled:opacity-40 dark:text-emerald-400"
            >
              <ThumbsUp className="h-3.5 w-3.5" />
              {lang === 'si' ? 'නිවැරදියි' : 'Correct'}
            </button>
            <button
              type="button"
              disabled={!activeUnratedAlert}
              onClick={() => activeUnratedAlert && wakeful.rateAlert(activeUnratedAlert.id, -1)}
              className="glass-panel inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-rose-700 hover:brightness-110 disabled:opacity-40 dark:text-rose-400"
            >
              <ThumbsDown className="h-3.5 w-3.5" />
              {lang === 'si' ? 'වැරදි අනතුරු ඇඟවීමක්' : 'False Alarm'}
            </button>
          </div>
          <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {wakeful.upCount || wakeful.downCount
              ? `${lang === 'si' ? 'ඇගයීම්' : 'Rated'}: 👍 ${wakeful.upCount} · 👎 ${wakeful.downCount}`
              : lang === 'si'
                ? 'තවම ඇගයීම් නැත'
                : 'No rated alerts yet'}
          </div>
        </div>
      </section>

      {/* Right: Live Readings + Settings + Storage + Event Log */}
      <div className="min-w-0 space-y-4 @3xl:col-span-5">
        <section className="glass-panel rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'si' ? 'සජීවී මිනුම්' : 'Live Readings'}
          </h3>
          <div className="mt-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
              <span className="min-w-0 truncate">
                {lang === 'si' ? 'හිසේ පිහිටීම' : 'Head position found'}
              </span>
              <span className="shrink-0 font-mono font-semibold text-slate-900 dark:text-slate-100">
                {wakeful.metrics.headPosText}
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>
                  {lang === 'si' ? 'නොකඩවා ඇස් පියවූ කාලය' : 'Eyes closed without a break'}
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {wakeful.metrics.closedSecs.toFixed(1)} {t('common.secondsShort')}
                </span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
                <div
                  className={`h-full transition-all duration-100 ${
                    wakeful.metrics.closedSecs > wakeful.settings.sClose * 0.6
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      (wakeful.metrics.closedSecs / Math.max(1, wakeful.settings.sClose)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>
                  {lang === 'si' ? 'අවසන් තත්පර 15 ඇස් පියවීම්' : 'Time eyes closed, last 15 s'}
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {wakeful.metrics.perclos === null
                    ? wakeful.watching
                      ? lang === 'si'
                        ? 'මනිමින්…'
                        : 'measuring…'
                      : '–'
                    : `${Math.round(wakeful.metrics.perclos * 100)}%`}
                </span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
                <div
                  className={`h-full transition-all duration-100 ${
                    (wakeful.metrics.perclos ?? 0) > 0.45 ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  style={{
                    width: `${Math.min(100, ((wakeful.metrics.perclos ?? 0) / 0.75) * 100)}%`,
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="glass-subtle rounded-lg px-3 py-2">
                <div className="muted-2xs">
                  {lang === 'si' ? 'පහත බැලීම' : 'Looking down'}
                </div>
                <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {wakeful.metrics.lookDownPct === null ? '–' : `${wakeful.metrics.lookDownPct}%`}
                </div>
              </div>
              <div className="glass-subtle rounded-lg px-3 py-2">
                <div className="muted-2xs">
                  {lang === 'si' ? 'ශරීර චලනය' : 'Body movement'}
                </div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {wakeful.metrics.moving === null
                    ? '–'
                    : wakeful.metrics.moving
                      ? lang === 'si'
                        ? 'චලනය වේ'
                        : 'moving'
                      : lang === 'si'
                        ? 'නිශ්චලයි'
                        : 'still'}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>
                  {lang === 'si' ? 'ඇස් පියවීම් ප්‍රතිශතය' : 'Eye closure (learned model)'}
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {wakeful.metrics.closurePct === null
                    ? wakeful.watching
                      ? lang === 'si'
                        ? 'මුහුණ නැත'
                        : 'no face'
                      : '–'
                    : `${wakeful.metrics.closurePct}%`}
                </span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
                <div
                  className={`h-full transition-all duration-100 ${
                    wakeful.metrics.isClosedNow ? 'bg-rose-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, wakeful.metrics.closurePct ?? 0)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>{lang === 'si' ? 'මුහුණ නොපෙනෙන කාලය' : 'Face missing for'}</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {wakeful.metrics.lostSecs.toFixed(1)} {t('common.secondsShort')}
                </span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
                <div
                  className={`h-full transition-all duration-100 ${
                    wakeful.metrics.lostSecs > 2 ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, (wakeful.metrics.lostSecs / 4) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        <section className="glass-panel rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'si' ? 'හඳුනාගැනීමේ සැකසුම්' : 'Detection Settings'}
          </h3>

          <div className="block text-xs text-slate-600 dark:text-slate-300">
            <div className="mb-1">{lang === 'si' ? 'හිසේ පිහිටීම' : 'Head position'}</div>
            <AppSelect
              value={wakeful.settings.sRot}
              onValueChange={(val) =>
                wakeful.updateSettings({ sRot: val as WakefulRotationSetting })
              }
              ariaLabel={lang === 'si' ? 'හිසේ පිහිටීම' : 'Head position'}
              className="w-full"
              options={[
                {
                  value: 'auto',
                  label: lang === 'si' ? 'ස්වයංක්‍රීයව හඳුනාගන්න' : 'Auto-detect (any angle)',
                },
                { value: '0', label: lang === 'si' ? 'සෘජු' : 'Upright' },
                {
                  value: '90',
                  label: lang === 'si' ? 'වම් පසට ඇලවී' : 'Sideways, top of head to the left',
                },
                {
                  value: '270',
                  label: lang === 'si' ? 'දකුණු පසට ඇලවී' : 'Sideways, top of head to the right',
                },
                { value: '180', label: lang === 'si' ? 'උඩු යටිකුරු' : 'Upside down' },
              ]}
            />
          </div>

          <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={wakeful.settings.cLearn}
                onChange={(e) => wakeful.updateSettings({ cLearn: e.target.checked })}
                className="mt-0.5 h-3.5 w-3.5 rounded"
              />
              <span>
                {lang === 'si'
                  ? 'වැරදි අනතුරු ඇඟවීම් ඇගයීම් වලින් ස්වයංක්‍රීයව ඉගෙනගන්න'
                  : 'Learn from 👎 ratings (reduces false alarms automatically)'}
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={wakeful.settings.cRead}
                onChange={(e) => wakeful.updateSettings({ cRead: e.target.checked })}
                className="mt-0.5 h-3.5 w-3.5 rounded"
              />
              <span>{t('sleep.readingSafe')}</span>
            </label>
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={wakeful.settings.cReuse}
                onChange={(e) => wakeful.updateSettings({ cReuse: e.target.checked })}
                className="mt-0.5 h-3.5 w-3.5 rounded"
              />
              <span>
                {lang === 'si'
                  ? 'ආරම්භයේදී සුරැකි ක්‍රමාංකනය යළි භාවිතා කරන්න'
                  : 'Reuse saved calibration on camera start'}
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={wakeful.settings.cLost}
                onChange={(e) => wakeful.updateSettings({ cLost: e.target.checked })}
                className="mt-0.5 h-3.5 w-3.5 rounded"
              />
              <span>{t('sleep.soundAlarmOnHidden')}</span>
            </label>
          </div>

          <div className="space-y-2 pt-1 text-xs">
            <div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>{t('sleep.closedThreshold')}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {wakeful.settings.sClose.toFixed(1)} {t('common.secondsShort')}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={0.5}
                value={wakeful.settings.sClose}
                onChange={(e) => wakeful.updateSettings({ sClose: Number(e.target.value) })}
                className="mt-1 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>
                  {lang === 'si' ? 'ඇස් පියවීම් සංවේදීතා සීමාව' : 'Eyes count as closed threshold'}
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {wakeful.settings.sThr}%
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={85}
                step={1}
                value={wakeful.settings.sThr}
                onChange={(e) => wakeful.updateSettings({ sThr: Number(e.target.value) })}
                className="mt-1 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>{lang === 'si' ? 'නළාවේ ශබ්ද ප්‍රමාණය' : 'Alarm volume'}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {wakeful.settings.sVol}%
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={wakeful.settings.sVol}
                onChange={(e) => wakeful.updateSettings({ sVol: Number(e.target.value) })}
                className="mt-1 w-full"
              />
            </div>
          </div>
        </section>

        <section className="glass-panel rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t('sleep.eventsLog')}
          </h3>
          <p className="muted-xs">
            {lang === 'si'
              ? `ඇගයුම් ${wakeful.history.length} ක් උපාංගයේ සුරැකී ඇත.`
              : `Settings${wakeful.hasCalibration ? ', calibration' : ''}, ${wakeful.history.length} rated alert${wakeful.history.length === 1 ? '' : 's'}${wakeful.modelBytes > 0 ? `, & offline face model (${(wakeful.modelBytes / 1048576).toFixed(1)} MB)` : ''}.`}
          </p>
          <div className="row-wrap">
            <button
              type="button"
              onClick={wakeful.exportWakefulJson}
              className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              {t('common.export')}
            </button>
            <button
              type="button"
              onClick={() => importJsonInputRef.current?.click()}
              className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
            >
              <Upload className="h-3.5 w-3.5" />
              {t('common.import')}
            </button>
            <input
              ref={importJsonInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void wakeful.importWakefulJson(f);
              }}
              className="hidden"
            />
            {confirmErase ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    wakeful.eraseSavedData();
                    setConfirmErase(false);
                  }}
                  className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  {lang === 'si' ? 'මැකීම තහවුරු කරන්න' : 'Confirm Erase'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmErase(false)}
                  className="glass-subtle rounded-lg px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                >
                  {t('common.cancel')}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmErase(true)}
                className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:brightness-110 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {lang === 'si' ? 'දත්ත මකන්න' : 'Erase'}
              </button>
            )}
          </div>

          <div className="max-h-44 overflow-y-auto border-t border-slate-200/60 pt-2.5 text-[11px] dark:border-white/10">
            {wakeful.logs.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400">
                {lang === 'si' ? 'තවම සිදුවීම් වාර්තා වී නැත.' : 'No Wakeful events yet.'}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {wakeful.logs.map((item) => {
                  const histItem = item.alertId
                    ? wakeful.history.find((h) => h.id === item.alertId)
                    : undefined;
                  return (
                    <li
                      key={item.id}
                      className="grid grid-cols-[auto_1fr_auto] items-start gap-2 rounded-lg px-1.5 py-1 text-slate-600 odd:bg-slate-500/5 dark:text-slate-300"
                    >
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400">
                        {item.timeStr}
                      </span>
                      <span className="min-w-0 break-words leading-snug">{item.msg}</span>
                      {histItem && histItem.rating === null ? (
                        <span className="inline-flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => wakeful.rateAlert(histItem.id, 1)}
                            aria-label={lang === 'si' ? 'නිවැරදි ලෙස අගයන්න' : 'Rate correct'}
                            title={lang === 'si' ? 'නිවැරදි ලෙස අගයන්න' : 'Rate alert correct'}
                            className="rounded border border-slate-300/60 px-1.5 py-0.5 leading-none hover:bg-emerald-500/15 dark:border-white/15"
                          >
                            👍
                          </button>
                          <button
                            type="button"
                            onClick={() => wakeful.rateAlert(histItem.id, -1)}
                            aria-label={lang === 'si' ? 'වැරදි අනතුරු ඇඟවීමක් ලෙස අගයන්න' : 'Rate false alarm'}
                            title={lang === 'si' ? 'වැරදි අනතුරු ඇඟවීමක් ලෙස අගයන්න' : 'Rate false alarm'}
                            className="rounded border border-slate-300/60 px-1.5 py-0.5 leading-none hover:bg-rose-500/15 dark:border-white/15"
                          >
                            👎
                          </button>
                        </span>
                      ) : histItem ? (
                        <span className="shrink-0 font-mono text-[10px] text-slate-400">
                          {histItem.rating === 1 ? '👍' : '👎'}
                        </span>
                      ) : (
                        <span />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
      </div>
    </div>
  );
};

export const sleepDetectorToolPlugin: ToolPlugin = {
  id: 'sleep_detector',
  name: 'Sleep Detector',
  shortName: 'Sleep Guard',
  subtitle: 'Local webcam drowsiness & posture guard',
  description:
    'Tracks eye closure, PERCLOS, and reading posture locally in your browser without sending video anywhere.',
  category: 'focus',
  icon: Eye,
  defaultEnabled: true,
  getStatus: ({ wakeful }) => ({
    label: wakeful.watching
      ? wakeful.alerting
        ? 'Alarm'
        : wakeful.usingFile
          ? 'Video'
          : 'Watching'
      : 'Idle',
    active: wakeful.watching,
    alert: wakeful.alerting,
  }),
  render: ({ wakeful, onOpenExperimentalSettings }) => (
    <SleepDetectorPanel
      wakeful={wakeful}
      onOpenExperimentalSettings={onOpenExperimentalSettings}
    />
  ),
};
