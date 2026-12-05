import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  FlaskConical,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { AnimationLevel, PlanConfig, ScheduleBlock, WorklogDB } from '../types.ts';
import type { WakefulController } from '../hooks/useWakeful.ts';
import type { StudyAudioToolsController } from '../hooks/useStudyAudioTools.ts';
import type { BodyDoublingController } from '../hooks/useBodyDoubling.ts';
import type { PeerLeaderboardController } from '../lib/controllerTypes.ts';
import {
  getSessionPresetsLocalized,
  isTemptationBundleTimerActive,
  type LiveCognitiveState,
  type SessionPresetId,
} from '../lib/studyEngine.ts';
import { type I18nKey } from '../lib/i18n.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { profile } from '../commands/index.ts';
import {
  getDefaultEnabledToolIds,
  getExperimentalToolPlugins,
  getStandardToolPlugins,
  getToolPlugin,
  getVisibleToolPlugins,
  isExperimentalEnabled,
  resolveEnabledToolIds,
  type ToolPluginContext,
} from '../tools/index.ts';
import { MagicCard } from './magicui.tsx';

interface ToolsViewProps {
  db: WorklogDB;
  plan: PlanConfig;
  selectedDate: string;
  globalMuted?: boolean;
  wakeful: WakefulController;
  audioTools: StudyAudioToolsController;
  bodyDoubling: BodyDoublingController;
  leaderboard: PeerLeaderboardController;
  cognitiveState: LiveCognitiveState;
  animations?: AnimationLevel;
  requestedToolId?: string | null;
  onClearRequestedTool?: () => void;
  onActiveToolChange?: (toolId: string) => void;
  mutateDb: (mutator: (draft: WorklogDB, plan: PlanConfig) => void) => void;
  showToast: (msg: string) => void;
  onQuickAddStudyBlock: (title: string, durMin?: number) => void;
  onTakeBreak: (minutes: number) => void;
  onRunPreset: (presetId: SessionPresetId) => void;
  onUndoAutoPilot?: (decisionId: string) => void;
  paperHubGuardActive?: boolean;
  onSetPaperHubGuardActive?: (active: boolean, paperTitle?: string) => void;
  activePaperBlock?: ScheduleBlock | null;
  onStartPaperHubSession?: (opts: {
    paperId: string;
    title: string;
    subject: string;
    durationMin: number;
  }) => void;
  onPausePaperHubSession?: (paperId: string) => void;
  onDonePaperHubSession?: (paperId: string) => boolean;
  onOpenExperimentalSettings?: () => void;
  requestedDictionaryWord?: string | null;
  onClearRequestedDictionaryWord?: () => void;
  onLookupDictionaryWord?: (word: string) => void;
}


export const ToolsView: React.FC<ToolsViewProps> = ({
  db,
  plan,
  selectedDate,
  globalMuted = false,
  wakeful,
  audioTools,
  bodyDoubling,
  leaderboard,
  cognitiveState,
  animations = 'smooth',
  requestedToolId,
  onClearRequestedTool,
  onActiveToolChange,
  mutateDb,
  showToast,
  onQuickAddStudyBlock,
  onTakeBreak,
  onRunPreset,
  onUndoAutoPilot,
  paperHubGuardActive,
  onSetPaperHubGuardActive,
  activePaperBlock,
  onStartPaperHubSession,
  onPausePaperHubSession,
  onDonePaperHubSession,
  onOpenExperimentalSettings,
  requestedDictionaryWord,
  onClearRequestedDictionaryWord,
  onLookupDictionaryWord,
}) => {
  const { lang, t } = useI18n();
  const experimentalEnabled = isExperimentalEnabled(db);
  const standardPlugins = useMemo(() => getStandardToolPlugins(), []);
  const experimentalPlugins = useMemo(() => getExperimentalToolPlugins(), []);
  const visiblePlugins = useMemo(() => getVisibleToolPlugins(db), [db]);
  const enabledToolIds = useMemo(() => resolveEnabledToolIds(db), [db]);
  const enabledPlugins = useMemo(
    () => visiblePlugins.filter((p) => enabledToolIds.includes(p.id)),
    [visiblePlugins, enabledToolIds]
  );
  const enabledStandardPlugins = useMemo(
    () => enabledPlugins.filter((p) => !p.experimental),
    [enabledPlugins]
  );
  const enabledExperimentalPlugins = useMemo(
    () => enabledPlugins.filter((p) => Boolean(p.experimental)),
    [enabledPlugins]
  );

  const [activeToolId, setActiveToolId] = useState<string>(
    () => requestedToolId || enabledPlugins[0]?.id || 'sleep_detector'
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showManageTools, setShowManageTools] = useState(false);

  const getToolTitle = (pluginId: string, fallback: string) => {
    const k = `tool.${pluginId}.title` as I18nKey;
    const translated = t(k);
    return translated === String(k) ? fallback : translated;
  };

  const getToolSubtitle = (pluginId: string, fallback: string) => {
    const k = `tool.${pluginId}.short` as I18nKey;
    const translated = t(k);
    return translated === String(k) ? fallback : translated;
  };

  useEffect(() => {
    if (requestedToolId) {
      setActiveToolId(requestedToolId);
      onClearRequestedTool?.();
    }
  }, [requestedToolId, onClearRequestedTool]);

  useEffect(() => {
    if (!enabledPlugins.some((p) => p.id === activeToolId)) {
      setActiveToolId(enabledPlugins[0]?.id || '');
    }
  }, [enabledPlugins, activeToolId]);

  useEffect(() => {
    if (activeToolId) {
      onActiveToolChange?.(activeToolId);
    }
  }, [activeToolId, onActiveToolChange]);

  const isReduced = animations === 'reduced';

  const pluginCtx: ToolPluginContext = useMemo(
    () => ({
      db,
      plan,
      selectedDate,
      animations,
      globalMuted,
      wakeful,
      audioTools,
      bodyDoubling,
      leaderboard,
      cognitiveState,
      mutateDb,
      showToast,
      onQuickAddStudyBlock,
      onTakeBreak,
      onUndoAutoPilot,
      paperHubGuardActive,
      temptationBundleActive: isTemptationBundleTimerActive(db, plan, paperHubGuardActive),
      onSetPaperHubGuardActive,
      activePaperBlock,
      onStartPaperHubSession,
      onPausePaperHubSession,
      onDonePaperHubSession,
      onOpenExperimentalSettings,
      requestedDictionaryWord,
      onClearRequestedDictionaryWord,
      onLookupDictionaryWord,
      onNavigateTool: (toolId: string) => {
        mutateDb((draft) =>
          profile.enableTools(draft, { toolIds: [toolId], defaultToolIds: getDefaultEnabledToolIds() })
        );
        setActiveToolId(toolId);
      },
    }),
    [
      activePaperBlock,
      animations,
      audioTools,
      bodyDoubling,
      leaderboard,
      cognitiveState,
      db,
      globalMuted,
      mutateDb,
      onClearRequestedDictionaryWord,
      onDonePaperHubSession,
      onLookupDictionaryWord,
      onOpenExperimentalSettings,
      onPausePaperHubSession,
      onQuickAddStudyBlock,
      onSetPaperHubGuardActive,
      onStartPaperHubSession,
      onTakeBreak,
      onUndoAutoPilot,
      paperHubGuardActive,
      plan,
      requestedDictionaryWord,
      selectedDate,
      showToast,
      wakeful,
    ]
  );

  const togglePlugin = (pluginId: string) => {
    const plugin = getToolPlugin(pluginId);
    if (plugin?.experimental && !experimentalEnabled) return;
    const rawSavedIds = Array.isArray(db.enabledTools) ? db.enabledTools : getDefaultEnabledToolIds();
    const isCurrentlyEnabled = rawSavedIds.includes(pluginId);
    const nextIds = isCurrentlyEnabled
      ? rawSavedIds.filter((id) => id !== pluginId)
      : Array.from(new Set([...rawSavedIds, pluginId]));

    mutateDb((draft) => profile.setEnabledTools(draft, { toolIds: nextIds }));
    if (!isCurrentlyEnabled) {
      setActiveToolId(pluginId);
      const toolLabel = plugin ? getToolTitle(plugin.id, plugin.name) : pluginId;
      showToast(lang === 'si' ? `එක් කරන ලදී: ${toolLabel}` : `Added: ${toolLabel}`);
    }
  };

  const selectAllPlugins = () => {
    const visibleIds = visiblePlugins.map((p) => p.id);
    const preservedHidden = !experimentalEnabled && Array.isArray(db.enabledTools)
      ? db.enabledTools.filter((id) => getToolPlugin(id)?.experimental)
      : [];
    const nextIds = Array.from(new Set([...visibleIds, ...preservedHidden]));
    mutateDb((draft) => profile.setEnabledTools(draft, { toolIds: nextIds }));
    if (!activeToolId && visibleIds[0]) {
      setActiveToolId(visibleIds[0]);
    }
    showToast(lang === 'si' ? 'සියලු මෙවලම් සක්‍රීය කළා.' : 'Enabled all tools.');
  };

  const deselectAllPlugins = () => {
    const preservedHidden = !experimentalEnabled && Array.isArray(db.enabledTools)
      ? db.enabledTools.filter((id) => getToolPlugin(id)?.experimental)
      : [];
    mutateDb((draft) => profile.setEnabledTools(draft, { toolIds: preservedHidden }));
    showToast(lang === 'si' ? 'සියලු මෙවලම් අක්‍රීය කළා.' : 'Disabled all tools.');
  };

  const resetDefaultPlugins = () => {
    const defaults = getDefaultEnabledToolIds();
    mutateDb((draft) => profile.setEnabledTools(draft, { toolIds: defaults }));
    if (defaults[0]) {
      setActiveToolId(defaults[0]);
    }
    showToast(lang === 'si' ? 'පෙරනිමි මෙවලම් යළි සකසන ලදී.' : 'Restored default tools.');
  };

  const activePlugin = enabledPlugins.length > 0
    ? getToolPlugin(activeToolId) && enabledToolIds.includes(activeToolId)
      ? getToolPlugin(activeToolId)
      : enabledPlugins[0]
    : undefined;

  return (
    <div className="space-y-4">
      {/* Compact Preset & Action Strip */}
      <MagicCard className="rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Sparkles className="accent-text h-4 w-4 shrink-0" />
            {getSessionPresetsLocalized(lang).map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={preset.detail}
                onClick={() => onRunPreset(preset.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  preset.id === 'deep_focus'
                    ? 'accent-btn'
                    : preset.id === 'stand_down'
                      ? 'glass-subtle text-rose-500 hover:brightness-110'
                      : 'glass-subtle text-slate-800 hover:brightness-110 dark:text-slate-100'
                }`}
              >
                {preset.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowManageTools((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                showManageTools
                  ? 'accent-btn'
                  : 'glass-subtle text-slate-800 hover:brightness-110 dark:text-slate-100'
              }`}
            >
              {showManageTools ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>
                {t('nav.tools')} ({enabledPlugins.length}/{visiblePlugins.length})
              </span>
            </button>
          </div>
        </div>

        {/* Plugin Manager Drawer */}
        <AnimatePresence>
          {showManageTools && (
            <motion.div
              initial={isReduced ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={isReduced ? undefined : { opacity: 0, height: 0 }}
              transition={{ duration: isReduced ? 0.01 : 0.18 }}
              className="mt-3 overflow-hidden border-t border-slate-200/60 pt-3 dark:border-white/10"
            >
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {lang === 'si' ? 'මෙවලම් සක්‍රීය හෝ අක්‍රීය කරන්න' : 'Enable or Disable Modular Tools'}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={selectAllPlugins}
                    disabled={enabledToolIds.length === visiblePlugins.length}
                    className="glass-subtle rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:brightness-110 disabled:opacity-40 dark:text-slate-200 whitespace-nowrap"
                  >
                    {lang === 'si' ? 'සියල්ල තෝරන්න' : 'Select All'}
                  </button>
                  <button
                    type="button"
                    onClick={deselectAllPlugins}
                    disabled={enabledToolIds.length === 0}
                    className="glass-subtle rounded-lg px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:brightness-110 disabled:opacity-40 dark:text-rose-400 whitespace-nowrap"
                  >
                    {lang === 'si' ? 'සියල්ල ඉවත් කරන්න' : 'Deselect All'}
                  </button>
                  <button
                    type="button"
                    onClick={resetDefaultPlugins}
                    className="glass-subtle rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:brightness-110 dark:text-slate-300 whitespace-nowrap"
                  >
                    {lang === 'si' ? 'පෙරනිමි' : 'Defaults'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowManageTools(false)}
                    aria-label={t('common.close')}
                    className="glass-subtle rounded-lg p-1 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {standardPlugins.map((plugin) => {
                  const Icon = plugin.icon;
                  const isAdded = enabledToolIds.includes(plugin.id);
                  const pluginTitle = getToolTitle(plugin.id, plugin.name);
                  const pluginSub = getToolSubtitle(plugin.id, plugin.subtitle);
                  return (
                    <button
                      key={plugin.id}
                      type="button"
                      onClick={() => togglePlugin(plugin.id)}
                      className={`flex items-center justify-between gap-2.5 rounded-xl p-3 text-left transition-all ${
                        isAdded
                          ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                          : 'glass-subtle opacity-85 hover:opacity-100'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Icon className={`h-4 w-4 shrink-0 ${isAdded ? 'accent-text' : 'text-slate-400'}`} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {pluginTitle}
                            </span>
                            {plugin.id === 'sleep_detector' && (
                              <span className="shrink-0 rounded bg-amber-500/15 px-1 py-0.5 font-mono text-[9px] font-semibold uppercase text-amber-700 dark:text-amber-300">
                                {lang === 'si' ? 'පර්යේ.' : 'EXP'}
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {pluginSub}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                          isAdded ? 'accent-btn' : 'border border-slate-300/70 dark:border-white/20'
                        }`}
                      >
                        {isAdded && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {experimentalEnabled ? (
                <div className="mt-3 border-t border-slate-200/50 pt-3 dark:border-white/10">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                    <FlaskConical className="h-3.5 w-3.5" />
                    <span>{lang === 'si' ? 'පර්යේෂණාත්මක මෙවලම්' : 'Experimental Tools'}</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {experimentalPlugins.map((plugin) => {
                      const Icon = plugin.icon;
                      const isAdded = enabledToolIds.includes(plugin.id);
                      const pluginTitle = getToolTitle(plugin.id, plugin.name);
                      const pluginSub = getToolSubtitle(plugin.id, plugin.subtitle);
                      return (
                        <button
                          key={plugin.id}
                          type="button"
                          onClick={() => togglePlugin(plugin.id)}
                          className={`flex items-center justify-between gap-2.5 rounded-xl p-3 text-left transition-all ${
                            isAdded
                              ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                              : 'glass-subtle opacity-85 hover:opacity-100'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Icon className={`h-4 w-4 shrink-0 ${isAdded ? 'accent-text' : 'text-slate-400'}`} />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {pluginTitle}
                              </div>
                              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {pluginSub}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                              isAdded ? 'accent-btn' : 'border border-slate-300/70 dark:border-white/20'
                            }`}
                          >
                            {isAdded && <Check className="h-3.5 w-3.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/50 pt-2.5 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                  <div>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {experimentalPlugins.map((p) => getToolTitle(p.id, p.name)).join(' · ')}
                    </span>
                    {' — '}
                    <span>
                      {lang === 'si'
                        ? 'පර්යේෂණාත්මක විකල්ප වල දිස්වේ'
                        : 'Appears in experimental options'}
                    </span>
                  </div>
                  {onOpenExperimentalSettings && (
                    <button
                      type="button"
                      onClick={onOpenExperimentalSettings}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold accent-text hover:underline"
                    >
                      <FlaskConical className="h-3 w-3" />
                      <span>{lang === 'si' ? 'සැකසුම් වලින් සක්‍රීය කරන්න' : 'Open Settings'}</span>
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </MagicCard>

      {/* Main Workspace: Collapsible Uniform Slim Left Sidebar + Tool Stage */}
      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        {/* Left Collapsible Navigation Rail */}
        <aside
          aria-label={t('tools.sidebarTitle')}
          className={`glass-panel shrink-0 rounded-2xl p-2 transition-all duration-200 ${
            sidebarCollapsed ? 'md:w-14' : 'md:w-60'
          }`}
        >
          <div className="mb-1.5 flex items-center justify-between px-1">
            {!sidebarCollapsed && (
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {lang === 'si' ? 'සක්‍රීය මෙවලම්' : 'Enabled'}
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              title={sidebarCollapsed ? t('tools.expand') : t('tools.collapse')}
              aria-label={sidebarCollapsed ? t('tools.expand') : t('tools.collapse')}
              className="glass-subtle ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:brightness-110 dark:text-slate-300"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          <nav className="learnos-scroll flex flex-row gap-1 overflow-x-auto md:flex-col md:overflow-visible">
            {enabledPlugins.length === 0 && !sidebarCollapsed && (
              <div className="px-2 py-3 text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'si' ? 'සක්‍රීය මෙවලම් නැත.' : 'No tools enabled.'}
              </div>
            )}
            {[...enabledStandardPlugins, ...enabledExperimentalPlugins].map((plugin, idx) => {
              const Icon = plugin.icon;
              const selected = activePlugin?.id === plugin.id;
              const status = plugin.getStatus(pluginCtx);
              const pluginTitle = getToolTitle(plugin.id, plugin.name);
              const showExperimentalDivider =
                !sidebarCollapsed &&
                Boolean(plugin.experimental) &&
                idx === enabledStandardPlugins.length;

              const stopAction: (() => void) | null =
                plugin.id === 'sleep_detector' && wakeful.active
                  ? () => {
                      wakeful.stopMonitoring();
                      showToast(
                        lang === 'si'
                          ? 'නිදිමත හඳුනාගැනීමේ කැමරාව නතර කරන ලදී.'
                          : 'Stopped Sleep Detector camera.'
                      );
                    }
                  : plugin.id === 'ambient_mixer' && status.active
                    ? () => {
                        audioTools.stopAmbientAudio();
                        audioTools.stopChime();
                        audioTools.stopSleepTimer();
                        showToast(
                          lang === 'si'
                            ? 'පරිසර ශබ්ද හා සීනු නතර කරන ලදී.'
                            : 'Stopped ambient audio & chimes.'
                        );
                      }
                    : plugin.id === 'body_doubling' && bodyDoubling.roomCode
                      ? () => {
                          bodyDoubling.leaveRoom();
                          showToast(lang === 'si' ? 'අධ්‍යයන කාමරයෙන් ඉවත් විය.' : 'Left Study Room.');
                        }
                      : plugin.id === 'paper_hub' &&
                          (paperHubGuardActive || Boolean(activePaperBlock?.paperHubId))
                        ? () => {
                            if (activePaperBlock?.paperHubId) {
                              onPausePaperHubSession?.(activePaperBlock.paperHubId);
                            }
                            onSetPaperHubGuardActive?.(false);
                            showToast(
                              lang === 'si'
                                ? 'ප්‍රශ්න පත්‍ර මධ්‍යස්ථාන සැසිය නතර කරන ලදී.'
                                : 'Stopped Paper Hub exam guard.'
                            );
                          }
                        : null;

              const isPluginActive =
                status.active ||
                (plugin.id === 'paper_hub' &&
                  (Boolean(paperHubGuardActive) || Boolean(activePaperBlock?.paperHubId)));

              return (
                <React.Fragment key={plugin.id}>
                  {showExperimentalDivider && (
                    <div className="hidden md:flex items-center gap-1.5 px-2 pt-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-600/90 dark:text-amber-300/90">
                      <FlaskConical className="h-3 w-3 shrink-0" />
                      <span>{lang === 'si' ? 'පර්යේෂණාත්මක' : 'Experimental'}</span>
                    </div>
                  )}
                  <div
                    className={`relative flex h-10 shrink-0 items-center rounded-xl transition-all duration-200 ${
                      sidebarCollapsed ? 'mx-auto w-10 justify-center' : 'w-full justify-between gap-1 px-1.5'
                    } ${
                      selected
                        ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                        : 'text-slate-600 hover:bg-slate-200/40 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId={isReduced ? undefined : 'tools-active-indicator'}
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        aria-hidden="true"
                        className="hidden md:block absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-[var(--accent-primary)]"
                      />
                    )}
                    <button
                      type="button"
                      title={pluginTitle}
                      onClick={() => setActiveToolId(plugin.id)}
                      className={`flex h-full min-w-0 flex-1 items-center gap-2.5 text-left ${
                        sidebarCollapsed ? 'justify-center px-0' : 'px-1.5'
                      }`}
                    >
                      <span className="relative flex items-center">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            selected ? 'accent-text' : 'text-slate-400'
                          }`}
                        />
                        {isPluginActive && sidebarCollapsed && (
                          stopAction ? (
                            <span
                              role="button"
                              tabIndex={0}
                              title={t('nav.stopTool', { tool: pluginTitle })}
                              aria-label={t('nav.stopTool', { tool: pluginTitle })}
                              onClick={(e) => {
                                e.stopPropagation();
                                stopAction();
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  stopAction();
                                }
                              }}
                              className={`absolute -right-2 -top-2 h-2.5 w-2.5 cursor-pointer rounded-full ring-2 ring-slate-950/70 transition-all duration-200 hover:scale-125 hover:bg-rose-500 ${
                                status.alert ? 'bg-rose-500' : 'bg-emerald-500'
                              }`}
                            />
                          ) : (
                            <span
                              className={`absolute -right-1.5 -top-1.5 h-2 w-2 rounded-full ${
                                status.alert ? 'bg-rose-500' : 'bg-emerald-500'
                              }`}
                            />
                          )
                        )}
                      </span>
                      {!sidebarCollapsed && (
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate whitespace-nowrap text-xs font-semibold">
                            {pluginTitle}
                          </span>
                          {plugin.id === 'sleep_detector' && (
                            <span className="shrink-0 rounded bg-amber-500/15 px-1 py-0.5 font-mono text-[9px] font-semibold uppercase text-amber-700 dark:text-amber-300">
                              EXP
                            </span>
                          )}
                        </span>
                      )}
                    </button>

                    {!sidebarCollapsed && isPluginActive && (
                      <div className="flex shrink-0 items-center pr-1">
                        {stopAction ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              stopAction();
                            }}
                            title={t('nav.stopTool', { tool: pluginTitle })}
                            aria-label={t('nav.stopTool', { tool: pluginTitle })}
                            className="group/dot flex h-6 w-6 items-center justify-center rounded-full transition-all duration-200 hover:bg-rose-500/15"
                          >
                            <span
                              className={`h-2.5 w-2.5 rounded-full transition-all duration-200 group-hover/dot:scale-125 group-hover/dot:bg-rose-500 ${
                                status.alert ? 'bg-rose-500' : 'bg-emerald-500'
                              }`}
                            />
                          </button>
                        ) : (
                          <span
                            className={`mr-1.5 h-2.5 w-2.5 rounded-full ${
                              status.alert ? 'bg-rose-500' : 'bg-emerald-500'
                            }`}
                          />
                        )}
                      </div>
                    )}
                  </div>
                </React.Fragment>
              );
            })}
          </nav>

          {/* Experimental Tools Small-Font Notice Below Tool Panel */}
          {!sidebarCollapsed && (
            <div className="mt-2.5 border-t border-slate-200/40 px-2 pt-2 dark:border-white/10">
              <div className="text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                <div className="font-medium text-slate-600 dark:text-slate-300">
                  {experimentalPlugins.map((p) => getToolTitle(p.id, p.name)).join(' · ')}
                </div>
                <div className="mt-0.5">
                  {onOpenExperimentalSettings ? (
                    <button
                      type="button"
                      onClick={onOpenExperimentalSettings}
                      className="text-left text-[10px] text-slate-400 underline-offset-2 hover:text-slate-700 hover:underline dark:hover:text-slate-200"
                    >
                      {lang === 'si'
                        ? 'පර්යේෂණාත්මක විකල්ප වල දිස්වේ'
                        : 'Appears in experimental options'}
                    </button>
                  ) : (
                    <span>
                      {lang === 'si'
                        ? 'පර්යේෂණාත්මක විකල්ප වල දිස්වේ'
                        : 'Appears in experimental options'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Active Stage (Single or @container Split View) */}
        <div className="min-w-0 flex-1">
          {!activePlugin ? (
            <div className="glass-panel rounded-2xl p-8 text-center space-y-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'si' ? 'මෙවලම් සියල්ල අක්‍රීය කර ඇත' : 'No study tools currently enabled'}
              </div>
              <p className="muted-xs">
                {lang === 'si'
                  ? 'ඉහත "මෙවලම්" බොත්තමෙන් අවශ්‍ය මෙවලම් තෝරා ගන්න.'
                  : 'Enable any tools above or restore defaults to populate your Dock and workspace.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowManageTools(true)}
                  className="accent-btn rounded-xl px-3.5 py-2 text-xs font-semibold"
                >
                  {lang === 'si' ? 'මෙවලම් තෝරන්න' : 'Choose Tools'}
                </button>
                <button
                  type="button"
                  onClick={selectAllPlugins}
                  className="glass-subtle rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100"
                >
                  {lang === 'si' ? 'සියල්ල සක්‍රීය කරන්න' : 'Select All'}
                </button>
              </div>
            </div>
          ) : (
            <div className="@container min-w-0 w-full">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activePlugin.id}
                  initial={isReduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={isReduced ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: isReduced ? 0.01 : 0.16 }}
                  className="min-w-0"
                >
                  {activePlugin.render(pluginCtx)}
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
