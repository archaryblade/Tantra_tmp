import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  Coffee,
  Eye,
  Maximize2,
  Moon,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { useI18n } from '../hooks/useI18n.ts';
import { translateBlockTitle } from '../lib/scheduleI18n.ts';
import { fmtMinSec } from '../lib/format.ts';
import { clamp } from '../lib/math.ts';
import { formatHms, formatMin12 } from '../lib/time.ts';
import type { BodyDoublingController } from '../hooks/useBodyDoubling.ts';
import type { StudyAudioToolsController } from '../hooks/useStudyAudioTools.ts';
import type { WakefulController } from '../hooks/useWakeful.ts';
import { getBlockLiveSec, getBreakRemainingSec, getMinCompleteSec } from '../lib/xp.ts';
import type { ScheduleBlock } from '../types.ts';
import { AnimatedCircularProgressBar, BorderBeam } from './magicui.tsx';

interface FloatingTimerProps {
  runningBlock: ScheduleBlock | null;
  pausedBlock: ScheduleBlock | null;
  activeBreakBlock: ScheduleBlock | null;
  isPaperRunning?: boolean;
  onAction: (id: string, action: 'start' | 'pause' | 'done' | 'trim_runaway') => void;
  onSkipBreak: (blockId: string) => void;
  onExtendBreak: (blockId: string, extraMin: number) => void;
  onOpenFocusOverlay: () => void;
}

export const FloatingTimer: React.FC<FloatingTimerProps> = ({
  runningBlock,
  pausedBlock,
  activeBreakBlock,
  isPaperRunning = false,
  onAction,
  onSkipBreak,
  onExtendBreak,
  onOpenFocusOverlay,
}) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const [tickNow, setTickNow] = useState(() => Date.now());
  const pipWindowRef = useRef<Window | null>(null);

  const target = runningBlock || pausedBlock;
  const hasActiveBreak = Boolean(
    activeBreakBlock && getBreakRemainingSec(activeBreakBlock) > 0
  );
  const shouldTick = Boolean(runningBlock || hasActiveBreak);

  useEffect(() => {
    if (!shouldTick) return;
    setTickNow(Date.now());
    let id: number | null = null;
    const hasOpenPip = () => Boolean(pipWindowRef.current && !pipWindowRef.current.closed);
    const start = () => {
      if (id === null && (!document.hidden || hasOpenPip())) {
        id = window.setInterval(() => setTickNow(Date.now()), 1000);
      }
    };
    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const onVis = () => {
      if (document.hidden && !hasOpenPip()) stop();
      else {
        setTickNow(Date.now());
        start();
      }
    };
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [shouldTick, runningBlock?.id, runningBlock?.lastStartedAt, activeBreakBlock?.id, activeBreakBlock?.brkEndAt]);

  useEffect(() => {
    return () => {
      const win = pipWindowRef.current;
      if (win && !win.closed) {
        try {
          win.close();
        } catch {
          // ignore
        }
      }
      (window as unknown as { __tantraPipWindow?: Window | null }).__tantraPipWindow = null;
    };
  }, []);

  const breakRemainingSec = activeBreakBlock ? getBreakRemainingSec(activeBreakBlock, tickNow) : 0;
  const isBreakView = Boolean(
    activeBreakBlock && breakRemainingSec > 0 && (!runningBlock || runningBlock.cat === 'adaptive_buffer')
  );

  // Update open Document Picture-in-Picture window live if user opened one
  useEffect(() => {
    const win = pipWindowRef.current;
    if (!win || win.closed) return;
    const tmEl = win.document.getElementById('pip-tm');
    const titleEl = win.document.getElementById('pip-title');
    if (isBreakView && activeBreakBlock && tmEl && titleEl) {
      tmEl.textContent = formatHms(getBreakRemainingSec(activeBreakBlock, tickNow));
      titleEl.textContent = isSi ? 'සක්‍රීය විවේක කාලය' : 'Active Recovery Break';
      return;
    }
    if (tmEl && target) {
      const idealSec = Math.max(60, (target.ideal || target.end - target.start) * 60);
      const rem = idealSec - getBlockLiveSec(target, tickNow);
      tmEl.textContent = rem >= 0 ? formatHms(rem) : `+${formatHms(-rem)}`;
    }
    if (titleEl && target) {
      titleEl.textContent = translateBlockTitle(
        target.title,
        { cat: target.cat, unitId: target.unit, customSubject: target.customSubject, stage: target.stage },
        lang
      );
    }
  }, [tickNow, target, isBreakView, activeBreakBlock, isSi, lang]);

  const handleOpenPip = async () => {
    if (!target) return;
    const dpip = (window as unknown as {
      documentPictureInPicture?: { requestWindow: (opts: { width: number; height: number }) => Promise<Window> };
    }).documentPictureInPicture;
    if (!dpip) {
      onOpenFocusOverlay();
      return;
    }
    try {
      const pipWin = await dpip.requestWindow({ width: 320, height: 150 });
      pipWindowRef.current = pipWin;
      (window as unknown as { __tantraPipWindow?: Window | null }).__tantraPipWindow = pipWin;
      pipWin.addEventListener('pagehide', () => {
        if (pipWindowRef.current === pipWin) {
          pipWindowRef.current = null;
          (window as unknown as { __tantraPipWindow?: Window | null }).__tantraPipWindow = null;
        }
      });
      pipWin.document.body.style.cssText =
        'margin:0;padding:14px;background:#0f172a;color:#f8fafc;font-family:system-ui,sans-serif;display:flex;flex-direction:column;justify-content:center;gap:6px;';
      pipWin.document.body.innerHTML = `
        <div id="pip-title" style="font-size:12px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></div>
        <div id="pip-tm" style="font-size:32px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:-0.02em;"></div>
      `;
      const tmEl = pipWin.document.getElementById('pip-tm');
      const titleEl = pipWin.document.getElementById('pip-title');
      if (tmEl) {
        const idealSec = Math.max(60, (target.ideal || target.end - target.start) * 60);
        const rem = idealSec - getBlockLiveSec(target, Date.now());
        tmEl.textContent = rem >= 0 ? formatHms(rem) : `+${formatHms(-rem)}`;
      }
      if (titleEl) {
        titleEl.textContent = translateBlockTitle(
          target.title,
          { cat: target.cat, unitId: target.unit, customSubject: target.customSubject, stage: target.stage },
          lang
        );
      }
    } catch {
      onOpenFocusOverlay();
    }
  };

  if (!target && breakRemainingSec <= 0) return null;

  if (isBreakView && activeBreakBlock) {
    const totalBrkSec =
      activeBreakBlock.brkStartAt && activeBreakBlock.brkEndAt
        ? Math.max(60, Math.round((activeBreakBlock.brkEndAt - activeBreakBlock.brkStartAt) / 1000))
        : activeBreakBlock.brk
          ? Math.max(60, (activeBreakBlock.brk[1] - activeBreakBlock.brk[0]) * 60)
          : 600;
    const remPct = clamp(Math.round((breakRemainingSec / totalBrkSec) * 100), 0, 100);

    return (
      <div className="glass-overlay fixed bottom-4 right-4 z-40 w-[25rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border-emerald-500/40 p-4 shadow-xl">
        <BorderBeam size={58} duration={5} colorFrom="#10b981" colorTo="#34d399" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Coffee className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{isSi ? 'සක්‍රීය විවේක කාල ගණකය' : 'Active Break Countdown'}</span>
          </span>
          {activeBreakBlock.brk && (
            <span className="font-mono tabular-nums shrink-0">
              {isSi ? 'අවසන්' : 'Ends'} {formatMin12(activeBreakBlock.brk[1], lang)}
            </span>
          )}
        </div>
        <div className="relative z-10 mt-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <AnimatedCircularProgressBar
              value={remPct}
              size={38}
              strokeWidth={8}
              gaugePrimaryColor="#10b981"
              showValue={false}
            />
            <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {formatHms(breakRemainingSec)}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onExtendBreak(activeBreakBlock.id, 5)}
              className="glass-subtle inline-flex items-center gap-0.5 rounded-lg px-2.5 py-1.5 font-mono text-xs font-semibold text-emerald-700 hover:brightness-110 dark:text-emerald-300 whitespace-nowrap"
              title={isSi ? 'සක්‍රීය විවේකයට මිනිත්තු 5ක් එක් කරන්න' : 'Add 5 minutes to active break'}
            >
              <Plus className="h-3 w-3" />
              5{t('common.minutesShort')}
            </button>
            <button
              type="button"
              onClick={() => onSkipBreak(activeBreakBlock.id)}
              className="rounded-lg border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300 whitespace-nowrap"
            >
              {isSi ? 'විවේකය අවසන් කරන්න' : 'End Break'}
            </button>
          </div>
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-emerald-500/15">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${remPct}%` }}
          />
        </div>
      </div>
    );
  }

  const block = target!;
  const liveSec = getBlockLiveSec(block, tickNow);
  const minReqSec = getMinCompleteSec(block);
  const canCompleteHonest = liveSec >= minReqSec;
  const idealSec = Math.max(60, (block.ideal || block.end - block.start) * 60);
  const remainSec = idealSec - liveSec;
  const pct = Math.min(100, Math.round((liveSec / idealSec) * 100));
  const isRunaway = liveSec > Math.max(idealSec * 1.75, 4 * 3600);
  const minUnit = t('common.minutesShort');

  return (
    <div className="glass-overlay fixed bottom-4 right-4 z-40 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl p-4 shadow-2xl">
      {block.status === 'running' && (
        <BorderBeam size={58} duration={5} borderWidth={1.5} />
      )}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="accent-text flex min-w-0 items-center gap-1.5 font-medium">
          {block.status === 'running' ? (
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: 'var(--accent-primary)' }} />
          ) : null}
          <span className="truncate">
            {block.status === 'running'
              ? remainSec >= 0
                ? isSi
                  ? 'කාල ගණකය'
                  : 'Countdown Timer'
                : t('timer.overtime')
              : isSi
                ? 'විරාම ගත කළ'
                : 'Paused Countdown'}
          </span>
        </span>
        <span className="font-mono tabular-nums shrink-0">
          {isSi ? 'ඉලක්කය' : 'Target'} {Math.round(idealSec / 60)}{minUnit}
        </span>
      </div>

      <div className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
        {translateBlockTitle(
          block.title,
          { cat: block.cat, unitId: block.unit, customSubject: block.customSubject, stage: block.stage },
          lang
        )}
      </div>

      {isPaperRunning && block.status === 'running' && (
        <div className="mt-1 flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
          <ShieldAlert className="h-3 w-3 shrink-0" />
          <span className="min-w-0 leading-snug">
            {isSi
              ? 'ප්‍රශ්න පත්‍ර ආරක්ෂණය: වෙනත් පටිති වෙත මාරුවීමෙන් ලකුණු අඩු වේ'
              : 'Paper Focus Guard: switching tabs/apps deducts heavy XP'}
          </span>
        </div>
      )}

      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <div
          className={`font-mono text-2xl font-bold tabular-nums ${
            remainSec < 0
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-slate-900 dark:text-slate-100'
          }`}
        >
          {remainSec >= 0 ? formatHms(remainSec) : `+${formatHms(-remainSec)}`}
        </div>
        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {formatHms(liveSec)} {t('timer.elapsed')}
        </span>
      </div>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
        <div
          className={`h-full transition-all duration-300 ${isRunaway ? 'bg-amber-500' : ''}`}
          style={{
            width: `${pct}%`,
            backgroundColor: isRunaway ? undefined : 'var(--accent-primary)',
          }}
        />
      </div>

      {isRunaway && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-300">
          <span className="flex items-center gap-1">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {isSi ? 'අමතකව ධාවනය වේද?' : 'Left running?'}
          </span>
          <button
            type="button"
            onClick={() => onAction(block.id, 'trim_runaway')}
            className="font-semibold underline hover:no-underline whitespace-nowrap"
          >
            {isSi ? `${Math.round(idealSec / 60)}${minUnit} ට සීමා කරන්න` : `Cap to ${Math.round(idealSec / 60)}m`}
          </button>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {block.status === 'running' ? (
          <button
            type="button"
            onClick={() => onAction(block.id, 'pause')}
            className="glass-subtle inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100 whitespace-nowrap"
          >
            <Pause className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t('common.pause')}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onAction(block.id, 'start')}
            className="accent-btn inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t('common.resume')}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onAction(block.id, 'done')}
          className={`inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
            canCompleteHonest
              ? 'bg-emerald-600 text-white hover:bg-emerald-500'
              : 'glass-subtle text-slate-600 hover:brightness-110 dark:text-slate-300'
          }`}
        >
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {canCompleteHonest
              ? t('common.done')
              : `${t('common.done')} (${Math.ceil(minReqSec / 60)}${minUnit})`}
          </span>
        </button>

        <button
          type="button"
          onClick={handleOpenPip}
          className="glass-subtle rounded-lg p-1.5 text-slate-600 hover:brightness-110 dark:text-slate-300 shrink-0"
          title={isSi ? 'පාවෙන කුඩා කවුළුව විවෘත කරන්න' : 'Pop-out Picture-in-Picture Timer'}
          aria-label={isSi ? 'පාවෙන කුඩා කවුළුව විවෘත කරන්න' : 'Pop-out Picture-in-Picture Timer'}
        >
          <PictureInPicture2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenFocusOverlay}
          className="glass-subtle rounded-lg p-1.5 text-slate-600 hover:brightness-110 dark:text-slate-300 shrink-0"
          title={t('timer.focusMode')}
          aria-label={t('timer.focusMode')}
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};


interface MiniTimerDockProps {
  wakeful?: WakefulController;
  audioTools: StudyAudioToolsController;
  bodyDoubling: BodyDoublingController;
  onOpenTool: (toolId: string) => void;
}

const HoverStopDot: React.FC<{
  onStop: () => void;
  title: string;
  alert?: boolean;
}> = ({ onStop, title, alert }) => (
  <button
    type="button"
    onClick={onStop}
    title={title}
    aria-label={title}
    className="group/dot flex h-5 w-5 items-center justify-center rounded-full transition-all duration-200 hover:bg-rose-500/15"
  >
    <span
      className={`h-2.5 w-2.5 rounded-full transition-all duration-200 group-hover/dot:scale-110 group-hover/dot:bg-rose-500 ${
        alert ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'
      }`}
    />
  </button>
);

export const MiniTimerDock: React.FC<MiniTimerDockProps> = ({
  wakeful,
  audioTools,
  bodyDoubling,
  onOpenTool,
}) => {
  const { lang, t } = useI18n();
  const hasChime = audioTools.chimeActive;
  const hasSleepFade = audioTools.sleepTimerTotalMin > 0;
  const hasAmbient = audioTools.hasAmbientPlaying && !hasSleepFade && !hasChime;
  const hasRoomTimer =
    bodyDoubling.inRoom &&
    (bodyDoubling.timer.running || bodyDoubling.timer.remainingSec < bodyDoubling.timer.durationSec);
  const hasWakeful = Boolean(wakeful?.watching);
  const canControlRoomTimer =
    !bodyDoubling.hostTimerLocked ||
    Boolean(bodyDoubling.selfInfo?.isAdmin || bodyDoubling.selfInfo?.roles.includes('admin'));

  if (!hasChime && !hasSleepFade && !hasAmbient && !hasRoomTimer && !hasWakeful) return null;

  return (
    <div
      aria-label={t('tools.sidebarTitle')}
      className="fixed bottom-20 left-4 z-30 flex flex-wrap items-center gap-2 print:hidden"
    >
      {hasWakeful && wakeful && (
        <div className="glass-overlay flex items-center gap-2 rounded-xl px-3 py-2 text-xs shadow-lg">
          <button
            type="button"
            onClick={() => onOpenTool('sleep_detector')}
            className="flex items-center gap-1.5 font-medium text-slate-800 hover:underline dark:text-slate-100"
          >
            <Eye className={`h-3.5 w-3.5 ${wakeful.alerting ? 'text-rose-500' : 'text-emerald-500'}`} />
            <span className="font-mono font-bold tabular-nums">
              {wakeful.alerting
                ? lang === 'si'
                  ? 'අනතුරු ඇඟවීම!'
                  : 'ALERT'
                : lang === 'si'
                  ? 'අවදියෙන්'
                  : 'Awake'}
            </span>
          </button>
          <HoverStopDot
            onStop={() => wakeful.stopMonitoring()}
            title={t('nav.stopTool', { tool: t('tool.sleep_detector.title') })}
            alert={wakeful.alerting}
          />
        </div>
      )}

      {hasChime && (
        <div className="glass-overlay flex items-center gap-2 rounded-xl px-3 py-2 text-xs shadow-lg">
          <button
            type="button"
            onClick={() => onOpenTool('ambient_mixer')}
            className="flex items-center gap-1.5 font-medium text-slate-800 hover:underline dark:text-slate-100"
          >
            <Bell className="accent-text h-3.5 w-3.5" />
            <span className="font-mono font-bold tabular-nums">
              {fmtMinSec(audioTools.chimeRemainingSec)}
            </span>
          </button>
          <HoverStopDot
            onStop={audioTools.stopChime}
            title={lang === 'si' ? 'කාල සීනුව නතර කරන්න' : 'Stop interval chime'}
          />
        </div>
      )}

      {hasSleepFade && (
        <div className="glass-overlay flex items-center gap-2 rounded-xl px-3 py-2 text-xs shadow-lg">
          <button
            type="button"
            onClick={() => onOpenTool('ambient_mixer')}
            className="flex items-center gap-1.5 font-medium text-slate-800 hover:underline dark:text-slate-100"
          >
            <Moon className="h-3.5 w-3.5 text-amber-400" />
            <span className="font-mono font-bold tabular-nums">
              {fmtMinSec(audioTools.sleepTimerRemainingSec)}
            </span>
          </button>
          <HoverStopDot
            onStop={audioTools.stopSleepTimer}
            title={lang === 'si' ? 'නින්ද කාල ගණකය නතර කරන්න' : 'Stop sleep fade timer'}
          />
        </div>
      )}

      {hasAmbient && (
        <div className="glass-overlay flex items-center gap-2 rounded-xl px-3 py-2 text-xs shadow-lg">
          <button
            type="button"
            onClick={() => onOpenTool('ambient_mixer')}
            className="flex items-center gap-1.5 font-medium text-slate-800 hover:underline dark:text-slate-100"
          >
            <span>{lang === 'si' ? 'පරිසර ශබ්ද සක්‍රීයයි' : 'Ambient On'}</span>
          </button>
          <HoverStopDot
            onStop={audioTools.stopAmbientAudio}
            title={lang === 'si' ? 'පරිසර ශබ්ද නතර කරන්න' : 'Stop ambient audio'}
          />
        </div>
      )}

      {hasRoomTimer && (
        <div className="glass-overlay flex items-center gap-2 rounded-xl px-3 py-2 text-xs shadow-lg">
          <button
            type="button"
            onClick={() => onOpenTool('body_doubling')}
            className="flex items-center gap-1.5 font-medium text-slate-800 hover:underline dark:text-slate-100"
          >
            <Users className="accent-text h-3.5 w-3.5" />
            <span className="font-mono font-bold tabular-nums">
              {fmtMinSec(bodyDoubling.timer.remainingSec)}
            </span>
          </button>
          {canControlRoomTimer && (
            <>
              <button
                type="button"
                onClick={() =>
                  bodyDoubling.updateSyncedTimer({ running: !bodyDoubling.timer.running })
                }
                className="glass-subtle rounded p-1 text-slate-600 transition-colors dark:text-slate-300"
                title={bodyDoubling.timer.running ? t('room.pauseTimer') : t('room.resumeTimer')}
              >
                {bodyDoubling.timer.running ? (
                  <Pause className="h-3 w-3" />
                ) : (
                  <Play className="h-3 w-3" />
                )}
              </button>
              <HoverStopDot
                onStop={() =>
                  bodyDoubling.updateSyncedTimer({
                    running: false,
                    remainingSec: bodyDoubling.timer.durationSec,
                  })
                }
                title={t('room.resetTimer')}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
};

interface FocusOverlayProps {
  block: ScheduleBlock | null;
  isPaper?: boolean;
  onAction: (id: string, action: 'start' | 'pause' | 'done') => void;
  onClose: () => void;
}

export const FocusOverlay: React.FC<FocusOverlayProps> = ({
  block,
  isPaper = false,
  onAction,
  onClose,
}) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const [tickNow, setTickNow] = useState(() => Date.now());
  const isRunning = block?.status === 'running';

  useEffect(() => {
    if (!isRunning) return;
    setTickNow(Date.now());
    let id: number | null = null;
    const start = () => {
      if (id === null && !document.hidden) {
        id = window.setInterval(() => setTickNow(Date.now()), 1000);
      }
    };
    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const onVis = () => {
      if (document.hidden) stop();
      else {
        setTickNow(Date.now());
        start();
      }
    };
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isRunning, block?.id, block?.lastStartedAt]);

  if (!block) return null;

  const liveSec = getBlockLiveSec(block, tickNow);
  const minReqSec = getMinCompleteSec(block);
  const canCompleteHonest = liveSec >= minReqSec;
  const idealSec = Math.max(60, (block.ideal || block.end - block.start) * 60);
  const remainSec = idealSec - liveSec;
  const pct = Math.min(100, Math.round((liveSec / idealSec) * 100));
  const minUnit = t('common.minutesShort');

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/90 p-6 text-slate-100 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t('timer.focusMode')}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-6 top-6 rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"
        aria-label={t('common.close')}
      >
        <X className="h-5 w-5" />
      </button>

      <div className="glass-overlay relative w-full max-w-xl overflow-hidden rounded-3xl p-8 text-center shadow-2xl">
        {isRunning && <BorderBeam size={110} duration={7} borderWidth={1.5} />}
        <p className="accent-text relative z-10 text-xs font-medium">
          {formatMin12(block.start, lang)} – {formatMin12(block.end, lang)} · {isSi ? 'ඉලක්කය' : 'Target'}{' '}
          {Math.round(idealSec / 60)}
          {minUnit}
        </p>
        <h2 className="relative z-10 mt-2 text-2xl font-semibold text-white">
          {translateBlockTitle(
            block.title,
            { cat: block.cat, unitId: block.unit, customSubject: block.customSubject, stage: block.stage },
            lang
          )}
        </h2>

        {isPaper && isRunning && (
          <div className="relative z-10 mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span>
              {isSi
                ? 'ප්‍රශ්න පත්‍ර ආරක්ෂණය සක්‍රීයයි — වෙනත් පටිති හෝ යෙදුම් වෙත මාරුවීමෙන් ලකුණු අඩු වේ'
                : 'Paper Focus Guard active — switching tabs or apps deducts heavy XP'}
            </span>
          </div>
        )}

        <div className="relative z-10 mt-8 font-mono text-6xl font-bold tabular-nums tracking-tight text-white sm:text-7xl">
          {remainSec >= 0 ? formatHms(remainSec) : `+${formatHms(-remainSec)}`}
        </div>
        <p className="relative z-10 mt-2 font-mono text-sm tabular-nums text-slate-300">
          {remainSec >= 0
            ? isSi
              ? 'ඉතිරි කාල ගණකය'
              : 'Remaining countdown'
            : isSi
              ? 'ඉලක්ක කාලය සම්පූර්ණයි (අතිරේක කාලය)'
              : 'Target duration reached (overtime)'}{' '}
          · {formatHms(liveSec)} {t('timer.elapsed')}
        </p>

        <div className="relative z-10 mt-5 flex items-center justify-center gap-4">
          <AnimatedCircularProgressBar
            value={pct}
            size={54}
            strokeWidth={8}
            className="text-white shrink-0"
          />
          <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${pct}%`, backgroundColor: 'var(--accent-primary)' }}
            />
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          {block.status === 'running' ? (
            <button
              type="button"
              onClick={() => onAction(block.id, 'pause')}
              className="glass-subtle inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold text-white hover:brightness-110 whitespace-nowrap"
            >
              <Pause className="h-4 w-4" />
              {t('common.pause')}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onAction(block.id, 'start')}
              className="accent-btn inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              {t('common.resume')}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onAction(block.id, 'done');
              if (canCompleteHonest) onClose();
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold whitespace-nowrap ${
              canCompleteHonest
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'glass-subtle text-slate-300 hover:brightness-110'
            }`}
          >
            <Check className="h-4 w-4" />
            {canCompleteHonest
              ? isSi
                ? 'සම්පූර්ණ ලෙස සලකුණු කරන්න'
                : 'Mark Complete'
              : isSi
                ? `අවම මිනි ${Math.ceil(minReqSec / 60)}+ අවශ්‍යයි`
                : `Need ${Math.ceil(minReqSec / 60)}m+ Logged`}
          </button>
        </div>
      </div>
    </div>
  );
};
