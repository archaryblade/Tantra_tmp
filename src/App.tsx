import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronDown,
  Eye,
  GraduationCap,
  Menu,
  MoonStar,
  PanelLeftClose,
  PanelLeftOpen,
  Save,
  Search,
  Settings,
  Sun,
  ThumbsDown,
  ThumbsUp,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Toaster, toast as sonnerToast } from 'sonner';
import type {
  CategoryId,
  FeasibilityOption,
  FocusMode,
  IntensityMode,
  PaperClassEntry,
  PaperClassGroup,
  PlanConfig,
  PlannerAction,
  RunwayWeights,
  ScheduleBlock,
  TermTestRecord,
  ThemeId,
  TrackType,
  UnifiedUnit,
  UnitMarkYear,
  WorklogDB,
} from './types.ts';
import { ensureDayRecord, hasAnyScheduleSource, resetLogsOnly, resetPlansOnly } from './lib/migrate.ts';
import { createBlankPlanConfig, createEmptyWorklogDb, parseDataImportJson } from './lib/planImport.ts';
import {
  LATEST_SYLLABUS_VERSION,
  reconcileWorkspaceForSyllabusUpdate,
  resolveBuiltinPlanForProfile,
  shouldAutoUpdateBuiltinSyllabus,
} from './lib/builtinSyllabus.ts';
import {
  SESSION_PRESETS,
  estimateCognitiveState,
  getSubjectDisplayName,
  isTemptationBundleTimerActive,
  runSessionPreset,
  type SessionPresetId,
} from './lib/studyEngine.ts';
import {
  closePastDays,
  getDayCapacityInfo,
  packDaySchedule,
  replanFromToday,
} from './lib/scheduler.ts';
import {
  syncActiveCampaignToDayTrack,
  type ExamPrepRequest,
} from './lib/examPrep.ts';
import {
  ACCENTS,
  DEFAULT_APPEARANCE,
  THEMES,
  applyAppearanceToDocument,
  getSpringForLevel,
  resolveAppearance,
} from './lib/themes.ts';
import {
  playCompleteTone,
  playErrorTone,
  playStartTone,
  setAudioMuted,
  useStudyAudioTools,
} from './hooks/useStudyAudioTools.ts';
import { addDays, formatMin12, getNowMinutes, getTodayKey } from './lib/time.ts';
import { clamp } from './lib/math.ts';
import {
  FOCUS_GRACE_SEC,
  FOCUS_PAPER_SWITCH_PENALTY,
  FOCUS_PENALTY_PER_10S,
  TRADE_COST,
  computeStats,
  getBlockLiveSec,
  getBreakRemainingSec,
  isPaperBlock,
  type RecoveryQuestId,
} from './lib/xp.ts';
import {
  curriculum,
  focus,
  planning,
  practice,
  profile,
  progress,
} from './commands/index.ts';
import {
  bootstrapWorkspace,
  clearLocalAutosaveBackup,
  flushWorkspaceBeacon,
  importWorkspaceDb,
  importWorkspacePlanFile,
  importWorkspaceSetupFiles,
  importWorkspaceSyllabusFile,
  isAutosaveActive,
  persistWorkspaceDb,
  resetWorkspaceToBlank,
  saveLocalBackupSync,
  saveTextExport,
  subscribeStorageWarnings,
  type SetupImportBundle,
  type StorageBackendMode,
} from './lib/storageApi.ts';
import { PlannerView } from './components/PlannerView.tsx';
import { SyllabusView } from './components/SyllabusView.tsx';
import { ProgressView } from './components/ProgressView.tsx';
import { isDoomEasterEggDisabledClient } from './lib/doomEasterEgg.ts';
import { DoomEasterEggModal } from './components/DoomEasterEggModal.tsx';
import { SettingsDrawer } from './components/SettingsDrawer.tsx';
import { WallpaperBackdrop } from './components/WallpaperBackdrop.tsx';
import { ExamPrepModal } from './components/ExamPrepModal.tsx';
import { AddBlockModal } from './components/AddBlockModal.tsx';
import { UnitMarksModal } from './components/UnitMarksModal.tsx';
import { FloatingTimer, FocusOverlay, MiniTimerDock } from './components/FocusWidgets.tsx';
import { GuidedTaskWizard, type WizardFlow } from './components/GuidedTaskWizard.tsx';
import { AcademicSetupModal } from './components/AcademicSetupModal.tsx';
import { ToolsView } from './components/ToolsView.tsx';
import { CommandPaletteModal } from './components/CommandPaletteModal.tsx';
import { FeatureTourModal } from './components/FeatureTourModal.tsx';
import { AccountBar } from './components/ui.tsx';
import { DictionaryMenuBarApplet } from './components/MenuBarApplets.tsx';
import { Dock, DockIcon } from './components/magicui.tsx';
import { ClickSpark } from './components/reactbits.tsx';
import { CursorOverlay } from './components/CursorOverlay.tsx';
import { useWakeful } from './hooks/useWakeful.ts';
import { useBodyDoubling } from './hooks/useBodyDoubling.ts';
import { usePeerLeaderboard } from './hooks/usePeerLeaderboard.ts';
import {
  appendAuditChainEntry,
  buildIcsCalendar,
  pushEventLog,
  signAuditEntry,
} from './lib/trustAndGraph.ts';
import { getDefaultEnabledToolIds, getToolPlugin, getVisibleToolPlugins, resolveEnabledToolIds } from './tools/index.ts';
import { I18nContext } from './hooks/useI18n.ts';
import { translateWith, type I18nKey, type Language, type TranslationVars } from './lib/i18n.ts';

type TabKey = 'planner' | 'syllabus' | 'progress' | 'tools';

function parseRouteFromHash(): { tab: TabKey; toolId: string | null; isStudyRoomInvite: boolean } {
  if (typeof window === 'undefined') {
    return { tab: 'planner', toolId: null, isStudyRoomInvite: false };
  }
  const hash = window.location.hash || '';
  if (hash.includes('studyroom=')) {
    return { tab: 'tools', toolId: 'body_doubling', isStudyRoomInvite: true };
  }
  const cleaned = hash.replace(/^#\/?/, '').split('?')[0];
  const parts = cleaned.split('/').filter(Boolean);
  const head = parts[0] as TabKey | undefined;
  if (head === 'syllabus' || head === 'progress' || head === 'planner') {
    return { tab: head, toolId: null, isStudyRoomInvite: false };
  }
  if (head === 'tools') {
    return { tab: 'tools', toolId: parts[1] || null, isStudyRoomInvite: false };
  }
  return { tab: 'planner', toolId: null, isStudyRoomInvite: false };
}

function cloneDb(db: WorklogDB): WorklogDB {
  return structuredClone(db);
}

function StudyRoomRemotePeerAudio({
  stream,
  muted,
}: {
  stream: MediaStream | null;
  muted: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = muted;
    if (stream) {
      void el.play().catch(() => {});
    }
  }, [stream, muted]);

  return <audio ref={audioRef} muted={muted} autoPlay playsInline className="hidden" aria-hidden="true" />;
}

export default function App() {
  const initialRoute = useMemo(() => parseRouteFromHash(), []);
  const [db, setDb] = useState<WorklogDB | null>(null);
  const [plan, setPlan] = useState<PlanConfig | null>(null);
  const [paperHubGuard, setPaperHubGuard] = useState<{ active: boolean; title?: string }>({
    active: false,
  });
  const bundleTimerActive = useMemo(
    () => isTemptationBundleTimerActive(db, plan, paperHubGuard.active),
    [db, plan, paperHubGuard.active]
  );
  const lang: Language = db?.language === 'si' ? 'si' : 'en';
  const wakeful = useWakeful(lang);
  const audioTools = useStudyAudioTools({ bundleTimerActive });
  const bodyDoubling = useBodyDoubling();
  const [planMeta, setPlanMeta] = useState<{
    syllabusRaw: unknown;
    hasCustomPlan: boolean;
    hasCustomSyllabus: boolean;
  }>({ syllabusRaw: null, hasCustomPlan: false, hasCustomSyllabus: false });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>(initialRoute.tab);
  const [activeToolIdRoute, setActiveToolIdRoute] = useState<string | null>(initialRoute.toolId);
  const [selectedDate, setSelectedDate] = useState<string>(getTodayKey());
  const [lastDarkTheme, setLastDarkTheme] = useState<ThemeId>('matte_slate');
  const [lastLightTheme, setLastLightTheme] = useState<ThemeId>('daylight');
  const [storageMode, setStorageMode] = useState<StorageBackendMode>('server');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isManualSaving, setIsManualSaving] = useState(false);
  const [appSidebarCollapsed, setAppSidebarCollapsed] = useState(false);
  const [appToolsExpanded, setAppToolsExpanded] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [dockHovered, setDockHovered] = useState(false);

  const [showExamModal, setShowExamModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showDoomEasterEgg, setShowDoomEasterEgg] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<'workspace' | undefined>(undefined);
  const [highlightExperimentalNonce, setHighlightExperimentalNonce] = useState(0);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [requestedToolId, setRequestedToolId] = useState<string | null>(initialRoute.toolId);
  const [marksUnit, setMarksUnit] = useState<UnifiedUnit | null>(null);
  const [showFocusOverlay, setShowFocusOverlay] = useState(false);
  const [showAcademicSetup, setShowAcademicSetup] = useState(false);
  const [showFeatureTour, setShowFeatureTour] = useState(false);
  const [confirmEndDay, setConfirmEndDay] = useState(false);
  const [wizardState, setWizardState] = useState<{
    open: boolean;
    flow: WizardFlow;
    query?: string;
  }>({ open: false, flow: 'choose' });

  const isSavingRef = useRef(false);
  const activeSavePromiseRef = useRef<Promise<void> | null>(null);
  const pendingSaveRef = useRef<{ db: WorklogDB; mode: StorageBackendMode } | null>(null);
  const dbRef = useRef<WorklogDB | null>(null);
  const planRef = useRef<PlanConfig | null>(null);
  const storageModeRef = useRef<StorageBackendMode>(storageMode);
  const selectedDateRef = useRef<string>(selectedDate);
  const knownServerRevRef = useRef<number>(1);
  const syncedCampTrackKeysRef = useRef<Set<string>>(new Set());
  const ignitedToastIdsRef = useRef<Set<string>>(new Set());
  const prevNonToolsTabRef = useRef<Exclude<TabKey, 'tools'>>('planner');
  const tabRef = useRef<TabKey>(tab);
  tabRef.current = tab;
  const tabScrollPositionsRef = useRef<Record<TabKey, number>>({
    planner: 0,
    syllabus: 0,
    progress: 0,
    tools: 0,
  });
  const lastInputAtRef = useRef<number>(Date.now());
  const keystrokeTimesRef = useRef<number[]>([]);
  const lastAutoPilotAtRef = useRef<number>(0);
  const [cogTick, setCogTick] = useState(0);
  const [clockNowMs, setClockNowMs] = useState(() => Date.now());

  if (tab !== 'tools') {
    prevNonToolsTabRef.current = tab;
  }

  dbRef.current = db;
  planRef.current = plan;
  storageModeRef.current = storageMode;
  selectedDateRef.current = selectedDate;

  const leaderboard = usePeerLeaderboard({
    db: db ?? createEmptyWorklogDb(),
    plan: plan ?? createBlankPlanConfig(),
    storageMode,
    studyRoomInRoom: bodyDoubling.inRoom,
    studyRoomChatCount: bodyDoubling.chatMessages.length,
    displayNameFallback: bodyDoubling.displayName,
  });

  const openNormalSettings = useCallback(() => {
    setSettingsInitialSection(undefined);
    setShowSettings(true);
  }, []);

  const openExperimentalSettings = useCallback(() => {
    setSettingsInitialSection('workspace');
    setHighlightExperimentalNonce((n) => n + 1);
    setShowSettings(true);
  }, []);

  const navigateTab = useCallback(
    (nextOrUpdater: TabKey | ((cur: TabKey) => TabKey)) => {
      const curTab = tabRef.current;
      const nextTab =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(curTab) : nextOrUpdater;
      if (nextTab === curTab) return;
      if (typeof window !== 'undefined') {
        tabScrollPositionsRef.current[curTab] = window.scrollY;
      }
      setTab(nextTab);
    },
    []
  );

  const t = useCallback(
    (key: I18nKey, vars?: TranslationVars) => translateWith(lang, key, vars),
    [lang]
  );

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      document.title = t('brand.full');
    }
  }, [lang, t]);

  const showToast = useCallback((msg: string) => {
    pushEventLog(msg);
    sonnerToast.custom(
      (id) => (
        <button
          type="button"
          onClick={() => sonnerToast.dismiss(id)}
          className="glass-panel mx-auto flex max-w-md items-center justify-center rounded-full border border-slate-300/60 px-4 py-2 text-xs font-medium text-slate-800 shadow-2xl transition-transform hover:scale-[1.01] dark:border-white/15 dark:text-slate-100"
        >
          <span className="truncate">{msg}</span>
        </button>
      ),
      { duration: 3200 }
    );
  }, []);

  useEffect(() => {
    return subscribeStorageWarnings((msg) => {
      showToast(msg);
    });
  }, [showToast]);

  const handleSetPaperHubGuardActive = useCallback((active: boolean, title?: string) => {
    setPaperHubGuard((prev) =>
      prev.active === active && prev.title === title ? prev : { active, title }
    );
  }, []);

  // Sync URL hash <-> active tab/tool while preserving #studyroom= invites
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.hash.includes('studyroom=') && tab === 'tools') return;
    const nextHash =
      tab === 'tools'
        ? activeToolIdRoute
          ? `#/tools/${encodeURIComponent(activeToolIdRoute)}`
          : '#/tools'
        : `#/${tab}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
    }
  }, [tab, activeToolIdRoute]);

  useEffect(() => {
    const onHash = () => {
      const parsed = parseRouteFromHash();
      setTab(parsed.tab);
      if (parsed.toolId) {
        setActiveToolIdRoute(parsed.toolId);
        setRequestedToolId(parsed.toolId);
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const appearance = useMemo(() => resolveAppearance(db?.appearance), [db?.appearance]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const behavior: ScrollBehavior =
      appearance.animations === 'reduced'
        ? 'auto'
        : appearance.scrollBehavior === 'instant'
          ? 'auto'
          : 'smooth';
    const targetY =
      appearance.rememberScrollPosition !== false
        ? tabScrollPositionsRef.current[tab] ?? 0
        : 0;
    const raf = window.requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [tab, appearance.animations, appearance.rememberScrollPosition, appearance.scrollBehavior]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 320);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    applyAppearanceToDocument(appearance);
    if (THEMES[appearance.themeId]?.isDark) {
      setLastDarkTheme((prev) => (prev === appearance.themeId ? prev : appearance.themeId));
    } else if (THEMES[appearance.themeId]) {
      setLastLightTheme((prev) => (prev === appearance.themeId ? prev : appearance.themeId));
    }
  }, [appearance]);

  useEffect(() => {
    const showMenuClock = appearance.menuBar?.showClock !== false;
    if (!showMenuClock) return;
    const stepMs = appearance.showClockSeconds !== false ? 1000 : 15000;
    const id = window.setInterval(() => setClockNowMs(Date.now()), stepMs);
    return () => window.clearInterval(id);
  }, [appearance.menuBar?.showClock, appearance.showClockSeconds]);

  const flushSaveQueue = useCallback(async () => {
    if (activeSavePromiseRef.current) {
      return activeSavePromiseRef.current;
    }
    isSavingRef.current = true;
    const runPromise = (async () => {
      try {
        while (pendingSaveRef.current) {
          const next = pendingSaveRef.current;
          pendingSaveRef.current = null;
          next.db.rev = Math.max(
            Number(next.db.rev) || 1,
            knownServerRevRef.current,
            Number(dbRef.current?.rev) || 1
          );
          const data = await persistWorkspaceDb(next.db, next.mode);
          if (data && 'rev' in data) {
            knownServerRevRef.current = Math.max(knownServerRevRef.current, Number(data.rev) || 1);
            if (data.mergedDb) {
              dbRef.current = data.mergedDb;
              setDb(data.mergedDb);
              saveLocalBackupSync(data.mergedDb);
              pushEventLog(
                lang === 'si'
                  ? 'සමගාමී සංස්කරණ ගැටුම ස්වයංක්‍රීයව ඒකාබද්ධ කෙරිණි.'
                  : 'Concurrent edit conflict merged safely.',
                'system'
              );
            } else if (dbRef.current) {
              dbRef.current.rev = knownServerRevRef.current;
              saveLocalBackupSync(dbRef.current);
            }
          } else if (data && 'conflictStashed' in data) {
            knownServerRevRef.current = Math.max(knownServerRevRef.current, Number(data.serverRev) || 1);
            if (data.serverDb) {
              dbRef.current = data.serverDb;
              setDb(data.serverDb);
            }
            showToast(
              lang === 'si'
                ? 'ගැටුමක් හඳුනාගැනිණි — ඔබේ පිටපත දේශීයව ආරක්ෂිතව සුරකින ලදී.'
                : 'Sync conflict detected — your copy was stashed locally instead of overwriting.'
            );
          } else {
            showToast(
              lang === 'si'
                ? 'වැඩබිම් වෙනස්කම් සේවාදායකයේ සුරැකිය නොහැකි විය (දේශීයව සුරකින ලදී)'
                : 'Unable to save workspace changes (saved locally)'
            );
          }
        }
      } finally {
        isSavingRef.current = false;
        activeSavePromiseRef.current = null;
      }
    })();
    activeSavePromiseRef.current = runPromise;
    return runPromise;
  }, [lang, showToast]);

  const persistDb = useCallback(
    (nextDb: WorklogDB, modeOverride?: StorageBackendMode, force = false) => {
      if (!force && !isAutosaveActive(nextDb)) {
        setHasUnsavedChanges(true);
        return;
      }
      const activeMode = modeOverride ?? storageModeRef.current;
      saveLocalBackupSync(nextDb);
      pendingSaveRef.current = { db: nextDb, mode: activeMode };
      setHasUnsavedChanges(false);
      void flushSaveQueue();
    },
    [flushSaveQueue]
  );

  const handleSaveWorkspaceNow = useCallback(async (): Promise<boolean> => {
    setIsManualSaving(true);
    try {
      while (activeSavePromiseRef.current) {
        await activeSavePromiseRef.current;
      }
      const curDb = dbRef.current;
      if (!curDb) return false;
      pendingSaveRef.current = null;

      let result = false;
      isSavingRef.current = true;
      const manualPromise = (async () => {
        try {
          const next = cloneDb(curDb);
          next.rev = Math.max(
            Number(next.rev) || 1,
            knownServerRevRef.current
          );
          next.updated = Date.now();
          saveLocalBackupSync(next);
          const res = await persistWorkspaceDb(next, storageModeRef.current);
          if (res && 'rev' in res) {
            knownServerRevRef.current = Math.max(knownServerRevRef.current, Number(res.rev) || 1);
            const finalDb = res.mergedDb || { ...next, rev: res.rev, updated: res.updated };
            dbRef.current = finalDb;
            setDb(finalDb);
            if (isAutosaveActive(finalDb)) {
              saveLocalBackupSync(finalDb);
            } else {
              clearLocalAutosaveBackup();
            }
            setHasUnsavedChanges(false);
            showToast(
              lang === 'si' ? 'වැඩබිම සාර්ථකව සුරකින ලදී.' : 'Workspace saved.'
            );
            result = true;
            return;
          }
          if (res && 'conflictStashed' in res) {
            knownServerRevRef.current = Math.max(knownServerRevRef.current, Number(res.serverRev) || 1);
            if (res.serverDb) {
              dbRef.current = res.serverDb;
              setDb(res.serverDb);
            }
            showToast(
              lang === 'si'
                ? 'ගැටුමක් හඳුනාගැනිණි — ඔබේ පිටපත දේශීයව ආරක්ෂිතව සුරකින ලදී.'
                : 'Sync conflict detected — your copy was stashed locally.'
            );
            result = false;
            return;
          }
          showToast(
            lang === 'si'
              ? 'වැඩබිම සුරැකීමට නොහැකි විය.'
              : 'Unable to save workspace changes.'
          );
          result = false;
        } finally {
          isSavingRef.current = false;
          activeSavePromiseRef.current = null;
        }
      })();
      activeSavePromiseRef.current = manualPromise;
      await manualPromise;
      if (pendingSaveRef.current) {
        void flushSaveQueue();
      }
      return result;
    } finally {
      setIsManualSaving(false);
    }
  }, [flushSaveQueue, lang, showToast]);

  const handleToggleAutosave = useCallback(
    (enabled: boolean) => {
      const curDb = dbRef.current;
      if (!curDb) return;
      const draft = cloneDb(curDb);
      draft.autosaveEnabled = enabled;
      draft.updated = Date.now();
      dbRef.current = draft;
      setDb(draft);
      if (enabled) {
        persistDb(draft, storageModeRef.current, true);
        showToast(
          lang === 'si'
            ? 'ස්වයංක්‍රීය සුරැකීම සක්‍රීය කර වැඩබිම සුරකින ලදී.'
            : 'Autosave enabled — workspace saved.'
        );
      } else {
        pendingSaveRef.current = null;
        clearLocalAutosaveBackup();
        setHasUnsavedChanges(true);
        showToast(
          lang === 'si'
            ? 'ස්වයංක්‍රීය සුරැකීම අක්‍රීයයි. අවශ්‍ය විට "දැන් සුරකින්න" භාවිතා කරන්න.'
            : 'Autosave disabled — changes stay in memory until you click Save Workspace Now.'
        );
      }
    },
    [lang, persistDb, showToast]
  );

  const mutateDb = useCallback(
    (mutator: (draft: WorklogDB, p: PlanConfig) => void) => {
      const curDb = dbRef.current;
      const curPlan = planRef.current;
      if (!curDb || !curPlan) return;
      const dateKey = selectedDateRef.current;
      const draft = cloneDb(curDb);
      ensureDayRecord(draft, dateKey, curPlan);
      mutator(draft, curPlan);
      draft.updated = Date.now();
      dbRef.current = draft;
      setDb(draft);
      if (isAutosaveActive(draft)) {
        saveLocalBackupSync(draft);
        persistDb(draft);
      } else {
        setHasUnsavedChanges(true);
      }
    },
    [persistDb]
  );

  const handleTriggerDoomEasterEgg = useCallback(() => {
    if (dbRef.current?.easterEggSeen || isDoomEasterEggDisabledClient()) {
      return;
    }
    setShowDoomEasterEgg(true);
  }, []);

  const handleDoomEasterEggSeen = useCallback(
    (serverStamp?: { rev?: number; updated?: number }) => {
      if (typeof serverStamp?.rev === 'number') {
        knownServerRevRef.current = Math.max(knownServerRevRef.current, serverStamp.rev);
      }
      setDb((prev) => {
        if (!prev) return prev;
        const nextRev =
          typeof serverStamp?.rev === 'number'
            ? Math.max(Number(prev.rev) || 1, serverStamp.rev)
            : Number(prev.rev) || 1;
        const next: WorklogDB = {
          ...prev,
          easterEggSeen: true,
          rev: nextRev,
          ...(typeof serverStamp?.updated === 'number' ? { updated: serverStamp.updated } : {}),
        };
        dbRef.current = next;
        if (isAutosaveActive(next)) {
          saveLocalBackupSync(next);
        }
        if (storageModeRef.current === 'browser') {
          void persistWorkspaceDb(next, 'browser');
        }
        return next;
      });
    },
    []
  );

  const handleToggleExperimentalFeatures = useCallback(
    (enabled: boolean) => {
      mutateDb((draft) => profile.setExperimentalFeatures(draft, { enabled }));
      showToast(
        enabled
          ? lang === 'si'
            ? 'පර්යේෂණාත්මක විශේෂාංග සක්‍රීය කරන ලදී — Whiteboard, Extra සහ App & AI Portal දැන් විවෘතයි.'
            : 'Experimental features enabled — Whiteboard, Extra, and App & AI Portal are now available in Tools.'
          : lang === 'si'
            ? 'පර්යේෂණාත්මක විශේෂාංග අක්‍රීය කරන ලදී.'
            : 'Experimental features disabled.'
      );
    },
    [lang, mutateDb, showToast]
  );

  const i18nVal = useMemo(
    () => ({
      lang,
      setLang: (next: Language) => {
        mutateDb((draft) => profile.setLanguage(draft, { language: next }));
      },
      t,
    }),
    [lang, mutateDb, t]
  );

  // Global Ctrl+K / Cmd+K Command Palette & passive keystroke/mouse cadence tracking
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const now = Date.now();
      lastInputAtRef.current = now;
      keystrokeTimesRef.current.push(now);
      if (keystrokeTimesRef.current.length > 120) {
        keystrokeTimesRef.current = keystrokeTimesRef.current.slice(-80);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
      }
    };
    const onPointer = () => {
      lastInputAtRef.current = Date.now();
    };
    const cogInterval = window.setInterval(() => {
      setCogTick((t) => t + 1);
    }, 15_000);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointer, { passive: true });
    return () => {
      window.clearInterval(cogInterval);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, []);

  const handleQuickAddStudyBlock = useCallback(
    (title: string, durMin = 20) => {
      const targetDate = selectedDateRef.current || getTodayKey();
      const isTodayTarget = targetDate === getTodayKey();
      const nowMin = isTodayTarget ? getNowMinutes(targetDate) : 360;
      mutateDb((draft, p) =>
        planning.quickAddStudyBlock(draft, p, { targetDate, isTodayTarget, nowMin, title, durMin })
      );
      showToast(
        lang === 'si'
          ? `"${title.slice(0, 40)}" සැලසුම් කළා (මි ${durMin}).`
          : `Scheduled "${title.slice(0, 40)}" (${durMin}m).`
      );
    },
    [lang, mutateDb, showToast]
  );

  const handleOpenTool = useCallback(
    (toolId: string) => {
      const plugin = getToolPlugin(toolId);
      const toolArgs = { toolIds: [toolId], defaultToolIds: getDefaultEnabledToolIds(), enableExperimental: Boolean(plugin?.experimental) };
      mutateDb((draft) => profile.enableTools(draft, toolArgs));
      setRequestedToolId(toolId);
      navigateTab('tools');
    },
    [mutateDb, navigateTab]
  );

  const [requestedDictionaryWord, setRequestedDictionaryWord] = useState<string | null>(null);

  const handleOpenDictionaryWord = useCallback(
    (word?: string) => {
      if (word && word.trim()) {
        setRequestedDictionaryWord(word.trim());
      }
      handleOpenTool('dictionary');
    },
    [handleOpenTool]
  );

  const handleRunSessionPreset = useCallback(
    (presetId: SessionPresetId) => {
      const def = SESSION_PRESETS.find((p) => p.id === presetId);
      if (def && def.enablesTools.length > 0) {
        const presetToolArgs = { toolIds: def.enablesTools, defaultToolIds: getDefaultEnabledToolIds() };
        mutateDb((draft) => profile.enableTools(draft, presetToolArgs));
      }
      const msg = runSessionPreset(presetId, audioTools, wakeful, lang);
      if (def?.preferredToolId) {
        setRequestedToolId(def.preferredToolId);
      }
      showToast(msg);
    },
    [audioTools, lang, mutateDb, showToast, wakeful]
  );

  const handleExportIcs = useCallback(async () => {
    if (!dbRef.current || !planRef.current) return;
    const ics = buildIcsCalendar(dbRef.current, planRef.current, selectedDateRef.current, 7);
    const outcome = await saveTextExport({
      filename: `tantra-nous-${selectedDateRef.current}.ics`,
      content: ics,
      mimeType: 'text/calendar;charset=utf-8',
      filterName: 'iCalendar',
      extensions: ['ics'],
    });
    if (outcome !== 'canceled') {
      showToast(
        lang === 'si' ? 'දින 7 දින දර්ශන ගොනුව නිර්යාත කරන ලදී.' : 'Exported 7-day .ics calendar.'
      );
    }
  }, [lang, showToast]);

  const cognitiveState = useMemo(() => {
    const now = Date.now();
    const recentKeys = keystrokeTimesRef.current.filter((t) => now - t < 60_000).length;
    const samples = db?.confidenceSamples || [];
    const recentSamples = samples.slice(-10);
    const recentAccuracyPct = recentSamples.length
      ? Math.round((recentSamples.filter((s) => s.correct).length / recentSamples.length) * 100)
      : null;

    let minsSinceLastBreak = 25;
    if (db) {
      const todayDay = db.days[getTodayKey()];
      const list = todayDay?.[todayDay.track || 'home'] || [];
      const running = list.find((b) => b.status === 'running' && b.cat !== 'adaptive_buffer');
      if (running) {
        minsSinceLastBreak = Math.round(getBlockLiveSec(running, now) / 60);
      }
    }

    return estimateCognitiveState({
      wakeful,
      lastInputAtMs: lastInputAtRef.current,
      keystrokesLastMin: recentKeys,
      minsSinceLastBreak,
      recentAccuracyPct,
      now: new Date(now + cogTick * 0),
    });
  }, [cogTick, db, wakeful]);

  const applyGlobalMuteState = useCallback(
    (muted: boolean) => {
      setAudioMuted(muted);
      audioTools.setGlobalMuted(muted);
      wakeful.setGlobalMuted(muted);
      bodyDoubling.setRemoteMuted(muted);
      if (muted && wakeful.alerting) {
        wakeful.silenceAlarm();
      }
    },
    [audioTools, bodyDoubling, wakeful]
  );

  const handleToggleGlobalMute = useCallback(() => {
    const nextMuted = !Boolean(dbRef.current?.soundMuted);
    applyGlobalMuteState(nextMuted);
    mutateDb((draft) => profile.setSoundMuted(draft, { muted: nextMuted }));
    showToast(
      nextMuted
        ? lang === 'si'
          ? 'සියලුම ශබ්ද, පරිසර සංගීතය, නළාව හා කාමර ශබ්දය නිහඬ කරන ලදී.'
          : 'Muted all audio cues, ambient mixer, chime, sleep alarm & room speaker.'
        : lang === 'si'
          ? 'Tantra Nous ශබ්දය සක්‍රීය කරන ලදී.'
          : 'Unmuted Tantra Nous audio.'
    );
  }, [applyGlobalMuteState, lang, mutateDb, showToast]);

  const handleUndoAutoPilot = useCallback(
    (decisionId: string) => {
      const target = dbRef.current?.autoPilotLog?.find((d) => d.id === decisionId);
      if (!target || target.undone) return;
      audioTools.setAllLayers(target.prevSnapshot.layers);
      audioTools.setBinauralPreset(target.prevSnapshot.binauralPreset);
      mutateDb((draft) => focus.undoAutoPilotDecision(draft, { decisionId }));
      showToast(
        lang === 'si'
          ? `ස්වයං-පාලක ක්‍රියාව ආපසු හැරවූවා: ${target.actionTitle}`
          : `Reverted Auto-Pilot action: ${target.actionTitle}`
      );
    },
    [audioTools, lang, mutateDb, showToast]
  );

  // Closed-Loop Auto-Pilot Controller (with Undo snapshot logging)
  useEffect(() => {
    if (!db?.cognitiveAutoPilot) return;
    const now = Date.now();
    if (now - lastAutoPilotAtRef.current < 5 * 60_000) return;
    if (cognitiveState.verdict === 'Dipping' && !audioTools.hasAmbientPlaying) {
      lastAutoPilotAtRef.current = now;
      const prevSnapshot = {
        layers: { ...audioTools.layers },
        binauralPreset: audioTools.binauralPreset,
      };
      const dipDecision = { ts: now, actionTitle: 'Focus Dip Prompt', reason: `Alertness/Focus dipping (${cognitiveState.confidenceReason})`, prevSnapshot };
      mutateDb((draft) => focus.logAutoPilotDecision(draft, dipDecision));
      showToast(
        lang === 'si'
          ? 'ස්වයං-පාලකය: අවධානය අඩු වෙමින් පවතී — කෙටි විවේකයක් හෝ අවධාන ශබ්දයක් සලකා බලන්න.'
          : 'Auto-Pilot: Focus dipping — consider taking a short break or starting focus audio.'
      );
    } else if (cognitiveState.verdict === 'Overloaded') {
      lastAutoPilotAtRef.current = now;
      const prevSnapshot = {
        layers: { ...audioTools.layers },
        binauralPreset: audioTools.binauralPreset,
      };
      if (audioTools.hasAmbientPlaying) {
        audioTools.setBinauralPreset('wind_down');
      }
      const overloadTitle = audioTools.hasAmbientPlaying ? 'Switched to Wind-Down Audio + Break Prompt' : 'High Load Break Prompt';
      const overloadDecision = { ts: now, actionTitle: overloadTitle, reason: `High cognitive load (${cognitiveState.cognitiveLoadPct}%)`, prevSnapshot };
      mutateDb((draft) => focus.logAutoPilotDecision(draft, overloadDecision));
      showToast(
        lang === 'si'
          ? 'ස්වයං-පාලකය: මානසික බර ඉහළයි — මිනිත්තු 10 ක විවේකයක් හෝ සිහිකැඳවීම් සැසියක් ගන්න.'
          : 'Auto-Pilot: High cognitive load — take a 10m break or FSRS review.'
      );
    }
  }, [db?.cognitiveAutoPilot, cognitiveState.verdict, cognitiveState.confidenceReason, cognitiveState.cognitiveLoadPct, audioTools, lang, mutateDb, showToast]);

  // Flush latest workspace synchronously & via beacon on refresh, tab hide, or page close (only when autosave is enabled)
  useEffect(() => {
    const flushNow = () => {
      if (dbRef.current && isAutosaveActive(dbRef.current)) {
        flushWorkspaceBeacon(dbRef.current, storageModeRef.current);
      }
    };
    const onVisChange = () => {
      if (document.hidden && dbRef.current && isAutosaveActive(dbRef.current)) {
        persistDb(dbRef.current);
      }
    };
    window.addEventListener('beforeunload', flushNow);
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.removeEventListener('beforeunload', flushNow);
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [persistDb]);

  useEffect(() => {
    (async () => {
      try {
        const payload = await bootstrapWorkspace();
        setStorageMode(payload.mode);
        storageModeRef.current = payload.mode;
        setPlanMeta({
          syllabusRaw: payload.syllabusRaw ?? null,
          hasCustomPlan: Boolean(payload.hasCustomPlan),
          hasCustomSyllabus: Boolean(payload.hasCustomSyllabus),
        });
        let draft = cloneDb(payload.db);
        const resolvedPlan = resolveBuiltinPlanForProfile({
          academicProfile: draft.academicProfile,
          currentPlan: payload.plan,
          hasCustomPlan: Boolean(payload.hasCustomPlan),
          hasCustomSyllabus: Boolean(payload.hasCustomSyllabus),
        });
        let syllabusAutoUpdated = false;
        if (shouldAutoUpdateBuiltinSyllabus(draft.academicProfile, Boolean(payload.hasCustomSyllabus))) {
          draft = reconcileWorkspaceForSyllabusUpdate(
            draft,
            resolvedPlan,
            'latest',
            LATEST_SYLLABUS_VERSION
          );
          syllabusAutoUpdated = true;
        }
        const closedPast = closePastDays(draft, resolvedPlan);
        const today = getTodayKey();
        const tomorrow = addDays(today, 1);
        const canBuildSchedule = hasAnyScheduleSource(draft, resolvedPlan);
        const openedNewDay = Boolean(draft.lastCoachDayKey && draft.lastCoachDayKey !== today) || closedPast;
        if (canBuildSchedule) {
          ensureDayRecord(draft, today, resolvedPlan);
        }
        const syncedToday = canBuildSchedule
          ? syncActiveCampaignToDayTrack(today, draft, resolvedPlan)
          : false;
        const syncedTomorrow = canBuildSchedule
          ? syncActiveCampaignToDayTrack(tomorrow, draft, resolvedPlan)
          : false;
        if (canBuildSchedule && openedNewDay) {
          replanFromToday(draft, resolvedPlan, 'new_day');
        } else if (canBuildSchedule && draft.days[today]) {
          packDaySchedule(today, draft, resolvedPlan, { pullFromNow: false });
          draft.lastCoachDayKey = today;
        } else if (!draft.lastCoachDayKey) {
          draft.lastCoachDayKey = today;
        }

        knownServerRevRef.current = Math.max(1, Number(draft.rev) || 1);
        planRef.current = resolvedPlan;
        dbRef.current = draft;
        setPlan(resolvedPlan);
        setDb(draft);
        applyGlobalMuteState(Boolean(draft.soundMuted));
        setSelectedDate(today);
        if (window.location.hash?.startsWith('#portal=')) {
          draft.experimentalFeaturesEnabled = true;
          const baseTools = Array.isArray(draft.enabledTools)
            ? draft.enabledTools
            : resolveEnabledToolIds(draft);
          if (!baseTools.includes('screen_portal')) {
            draft.enabledTools = [...baseTools, 'screen_portal'];
          }
          setRequestedToolId('screen_portal');
          navigateTab('tools');
        } else if (!draft.academicProfile?.setupCompleted) {
          setShowAcademicSetup(true);
        } else if (!draft.tourCompleted) {
          setShowFeatureTour(true);
        }
        if (draft.userProfile?.displayName) {
          bodyDoubling.setDefaultProfileName?.(draft.userProfile.displayName);
        }
        if (isAutosaveActive(draft)) {
          saveLocalBackupSync(draft);
        } else {
          clearLocalAutosaveBackup();
        }
        if (payload.corruptRecoveryPath) {
          showToast(
            `Recovered from corrupt db.json; backup preserved at ${payload.corruptRecoveryPath}`
          );
        }
        if (
          (closedPast || openedNewDay || syncedToday || syncedTomorrow || syllabusAutoUpdated) &&
          isAutosaveActive(draft)
        ) {
          draft.updated = Date.now();
          persistDb(draft, payload.mode);
        }
      } catch (err) {
        setLoadError(String(err));
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ensure selected date always has a clean schedule instantiated and active exam sprint synced (only once user configures a schedule or imports a plan)
  useEffect(() => {
    if (!db || !plan || !hasAnyScheduleSource(db, plan)) return;
    const day = db.days[selectedDate];
    const list = day ? day[day.track] || [] : [];
    const matchingCamps = (db.examCampaigns || []).filter(
      (c) => selectedDate >= c.startDate && selectedDate <= c.targetDate
    );
    const hasAnyCampBlocks = matchingCamps.some((c) =>
      list.some((b) => b.campaignId === c.id)
    );
    const hasActiveOrDoneWork = list.some(
      (b) => b.status === 'completed' || b.status === 'running' || b.status === 'paused'
    );
    const campTrackKey = `${selectedDate}|${day?.track || 'home'}|${matchingCamps
      .map((c) => c.id)
      .join(',')}`;
    const needsCampSync =
      matchingCamps.length > 0 &&
      !hasAnyCampBlocks &&
      !hasActiveOrDoneWork &&
      !syncedCampTrackKeysRef.current.has(campTrackKey);

    if (!day || !list.length || needsCampSync) {
      if (matchingCamps.length > 0) {
        syncedCampTrackKeysRef.current.add(campTrackKey);
      }
      const curDb = dbRef.current;
      const curPlan = planRef.current;
      if (!curDb || !curPlan) return;
      const draft = cloneDb(curDb);
      const hadDay = Boolean(draft.days[selectedDate]);
      const dayRec = ensureDayRecord(draft, selectedDate, curPlan);
      const hadList = Boolean(day && (day[dayRec.track] || []).length > 0);
      const synced = syncActiveCampaignToDayTrack(selectedDate, draft, curPlan);
      if (!hadDay || !hadList || synced) {
        draft.updated = Date.now();
        dbRef.current = draft;
        setDb(draft);
        if (isAutosaveActive(draft)) {
          saveLocalBackupSync(draft);
          persistDb(draft);
        }
      }
    }
  }, [selectedDate, db, plan, persistDb]);

  const handleApplyWizardActions = (actions: PlannerAction[]) => {
    if (!db || !plan || actions.length === 0) return;
    let res: ReturnType<typeof planning.applyWizardActions> | null = null;
    mutateDb((draft, p) => {
      res = planning.applyWizardActions(draft, p, { actions, selectedDate, lang });
    });
    syncedCampTrackKeysRef.current.clear();
    const todayKey = getTodayKey();
    const applied = res as ReturnType<typeof planning.applyWizardActions> | null;
    if (
      applied?.focusDate &&
      applied.focusDate !== selectedDate &&
      (applied.focusDate === todayKey || selectedDate < todayKey)
    ) {
      setSelectedDate(applied.focusDate);
    }
    if (applied && applied.appliedCount > 0 && applied.summary.length > 0) {
      showToast(applied.summary.join(' '));
    } else if (applied && applied.notes.length > 0) {
      showToast(applied.notes.join(' '));
    }
  };

  const handleReorderToSlot = (blockId: string, targetFullIndex: number) => {
    if (!db || !plan) return;
    let moveRes: ReturnType<typeof planning.reorderToSlot> | null = null;
    mutateDb((draft, p) => {
      moveRes = planning.reorderToSlot(draft, p, { selectedDate, blockId, targetFullIndex });
    });
    const moved = moveRes as ReturnType<typeof planning.reorderToSlot> | null;
    if (moved?.moved && moved.title) {
      showToast(
        lang === 'si'
          ? `"${moved.title}" ගෙන ගියා${moved.newStart !== undefined ? ` (${formatMin12(moved.newStart, lang)})` : ''}.`
          : `Moved "${moved.title}"${moved.newStart !== undefined ? ` to ${formatMin12(moved.newStart, lang)}` : ''}.`
      );
    }
  };

  const handleBuildExamPrep = (req: ExamPrepRequest) => {
    let prepRes: ReturnType<typeof planning.buildExamPrep> | null = null;
    mutateDb((draft, p) => {
      prepRes = planning.buildExamPrep(draft, p, { req });
    });
    const built = prepRes as ReturnType<typeof planning.buildExamPrep> | null;
    if (built) {
      showToast(
        lang === 'si'
          ? `${built.label} පෙරහුරු සැලසුම සෑදුවා (සිද්ධාන්ත ${built.theoryScheduled} + ප්‍රශ්න පත්‍ර ${built.papersScheduled} · දින ${built.daysUpdated}).`
          : `Built ${built.label} prep plan (${built.theoryScheduled} theory + ${built.papersScheduled} papers over ${built.daysUpdated}d).`
      );
    }
    syncedCampTrackKeysRef.current.clear();
    const todayKey = getTodayKey();
    const nextFocusDate = built?.campaign.startDate;
    if (
      nextFocusDate &&
      nextFocusDate !== selectedDate &&
      (nextFocusDate === todayKey || selectedDate < todayKey)
    ) {
      setSelectedDate(nextFocusDate);
    }
  };

  const handleResetSeed = useCallback(async () => {
    const res = await resetWorkspaceToBlank(storageMode);
    syncedCampTrackKeysRef.current.clear();
    knownServerRevRef.current = Math.max(1, Number(res.db.rev) || 1);
    pendingSaveRef.current = null;
    planRef.current = res.plan;
    dbRef.current = res.db;
    setPlan(res.plan);
    setPlanMeta({
      syllabusRaw: res.syllabusRaw,
      hasCustomPlan: res.hasCustomPlan,
      hasCustomSyllabus: res.hasCustomSyllabus,
    });
    clearLocalAutosaveBackup();
    setHasUnsavedChanges(false);
    setDb(res.db);
    setSelectedDate(getTodayKey());
    setShowSettings(false);
    setShowAcademicSetup(true);
    showToast(
      lang === 'si'
        ? 'සියලු දත්ත, සැලසුම් හා විෂය නිර්දේශ මුල් හිස් තත්ත්වයට යළි සකසන ලදී.'
        : 'Everything reset to blank default (all data, plans & syllabus cleared).'
    );
  }, [lang, storageMode, showToast]);

  const handleImportFilesBundle = useCallback(
    async (bundle: SetupImportBundle, finishSetup: boolean) => {
      const curDb = dbRef.current || createEmptyWorklogDb();
      const res = await importWorkspaceSetupFiles(bundle, curDb, storageModeRef.current);
      syncedCampTrackKeysRef.current.clear();
      const draft = cloneDb(res.db);
      const today = getTodayKey();
      if (hasAnyScheduleSource(draft, res.plan)) {
        ensureDayRecord(draft, today, res.plan);
        syncActiveCampaignToDayTrack(today, draft, res.plan);
        packDaySchedule(today, draft, res.plan, { pullFromNow: false });
      }
      knownServerRevRef.current = Math.max(1, Number(draft.rev) || 1);
      pendingSaveRef.current = null;
      planRef.current = res.plan;
      dbRef.current = draft;
      setPlan(res.plan);
      setPlanMeta({
        syllabusRaw: res.syllabusRaw,
        hasCustomPlan: res.hasCustomPlan,
        hasCustomSyllabus: res.hasCustomSyllabus,
      });
      if (isAutosaveActive(draft)) {
        saveLocalBackupSync(draft);
      } else {
        clearLocalAutosaveBackup();
      }
      setHasUnsavedChanges(false);
      setAudioMuted(Boolean(draft.soundMuted));
      if (draft.userProfile?.displayName) {
        bodyDoubling.setDefaultProfileName?.(draft.userProfile.displayName);
      }
      setDb(draft);
      if (hasAnyScheduleSource(draft, res.plan) && isAutosaveActive(draft)) {
        persistDb(draft, storageModeRef.current);
      }
      if (finishSetup) {
        setShowAcademicSetup(false);
        showToast(
          lang === 'si'
            ? 'ආයාත කළ ගොනු සමඟ වැඩබිම සකසන ලදී!'
            : 'Workspace ready with your imported files!'
        );
      }
    },
    [bodyDoubling, lang, persistDb, showToast]
  );

  const handleImportSeparateFile = useCallback(
    async (kind: 'data' | 'plan' | 'syllabus', raw: unknown): Promise<{ ok: boolean; error?: string }> => {
      const curDb = dbRef.current || createEmptyWorklogDb();
      const curPlan = planRef.current;
      if (!curPlan) return { ok: false, error: 'Workspace not initialized.' };

      if (kind === 'data') {
        const parsed = parseDataImportJson(raw);
        if (!parsed.ok) {
          showToast(parsed.error);
          return { ok: false, error: parsed.error };
        }
        const repaired = await importWorkspaceDb('upload', parsed.dbRaw, curPlan, storageModeRef.current);
        if (!repaired) {
          const msg = lang === 'si' ? 'දත්ත ගොනුව ආයාත කිරීමට අසමත් විය.' : 'Failed to import Data JSON.';
          showToast(msg);
          return { ok: false, error: msg };
        }
        syncedCampTrackKeysRef.current.clear();
        knownServerRevRef.current = Math.max(1, Number(repaired.rev) || 1);
        pendingSaveRef.current = null;
        dbRef.current = repaired;
        if (isAutosaveActive(repaired)) {
          saveLocalBackupSync(repaired);
        } else {
          clearLocalAutosaveBackup();
        }
        setHasUnsavedChanges(false);
        setAudioMuted(Boolean(repaired.soundMuted));
        if (repaired.userProfile?.displayName) {
          bodyDoubling.setDefaultProfileName?.(repaired.userProfile.displayName);
        }
        setDb(repaired);
        showToast(
          lang === 'si'
            ? 'දත්ත ගොනුව සාර්ථකව ආයාත කරන ලදී!'
            : 'Imported Workspace Data JSON!'
        );
        return { ok: true };
      }

      const res =
        kind === 'plan'
          ? await importWorkspacePlanFile(raw, curDb, storageModeRef.current)
          : await importWorkspaceSyllabusFile(raw, curDb, storageModeRef.current);

      if (!res.ok) {
        showToast(res.error);
        return { ok: false, error: res.error };
      }

      syncedCampTrackKeysRef.current.clear();
      const draft = cloneDb(res.db);
      const today = getTodayKey();
      if (hasAnyScheduleSource(draft, res.plan)) {
        ensureDayRecord(draft, today, res.plan);
        syncActiveCampaignToDayTrack(today, draft, res.plan);
        packDaySchedule(today, draft, res.plan, { pullFromNow: false });
      }
      knownServerRevRef.current = Math.max(1, Number(draft.rev) || 1);
      pendingSaveRef.current = null;
      planRef.current = res.plan;
      dbRef.current = draft;
      setPlan(res.plan);
      setPlanMeta({
        syllabusRaw: res.syllabusRaw,
        hasCustomPlan: res.hasCustomPlan,
        hasCustomSyllabus: res.hasCustomSyllabus,
      });
      if (isAutosaveActive(draft)) {
        saveLocalBackupSync(draft);
      } else {
        clearLocalAutosaveBackup();
      }
      setHasUnsavedChanges(false);
      setAudioMuted(Boolean(draft.soundMuted));
      if (draft.userProfile?.displayName) {
        bodyDoubling.setDefaultProfileName?.(draft.userProfile.displayName);
      }
      setDb(draft);
      if (hasAnyScheduleSource(draft, res.plan) && isAutosaveActive(draft)) {
        persistDb(draft, storageModeRef.current);
      }
      showToast(
        kind === 'plan'
          ? lang === 'si'
            ? 'සැලසුම් ගොනුව (plan.json) සාර්ථකව ආයාත කළා!'
            : 'Imported Plan / Schedule JSON!'
          : lang === 'si'
            ? 'විෂය නිර්දේශ ගොනුව (syllabus.json) සාර්ථකව ආයාත කළා!'
            : 'Imported Syllabus JSON!'
      );
      return { ok: true };
    },
    [bodyDoubling, lang, persistDb, showToast]
  );

  const handleResetLogs = useCallback(() => {
    if (!dbRef.current || !planRef.current) return;
    const nextDb = resetLogsOnly(cloneDb(dbRef.current), planRef.current);
    nextDb.updated = Date.now();
    dbRef.current = nextDb;
    setDb(nextDb);
    persistDb(nextDb);
    showToast(
      lang === 'si'
        ? 'සියලු සටහන්, ලකුණු, ඉතිහාසය හා දඩ යළි සකසන ලදී (සැලසුම් සුරැකිණි).'
        : 'All logs, marks, history & XP penalties have been reset (plans kept).'
    );
  }, [lang, persistDb, showToast]);

  const handleResetPlans = useCallback(() => {
    if (!dbRef.current || !planRef.current) return;
    syncedCampTrackKeysRef.current.clear();
    const nextDb = resetPlansOnly(cloneDb(dbRef.current), planRef.current);
    nextDb.updated = Date.now();
    dbRef.current = nextDb;
    setDb(nextDb);
    persistDb(nextDb);
    showToast(
      lang === 'si'
        ? 'සියලු කාලසටහන් හා විභාග වේග සැලසුම් මුල් තත්ත්වයට පත් කළා (සටහන් සුරැකිණි).'
        : 'All schedules & exam sprints have been reset to clean defaults (logs kept).'
    );
  }, [lang, persistDb, showToast]);

  const handleBlockAction = (
    id: string,
    action: planning.BlockActionType,
    extra?: {
      retrievalResponse?: string;
      retrievalVerified?: boolean;
      paperCompletion?: planning.PaperCompletionArgs;
      fsrsCard?: planning.FsrsCompletionCardArgs;
    }
  ): boolean => {
    if (!db || !plan) return false;
    const isToday = selectedDate === getTodayKey();
    const nowMin = getNowMinutes(selectedDate);

    if (action === 'unlock') {
      const targetDay = db.days[selectedDate];
      const targetBlk = (targetDay?.[targetDay.track] || []).find((x) => x.id === id);
      const isFreeRestore = targetBlk
        ? targetBlk.cat === 'adaptive_buffer' ||
          targetBlk.cat === 'free_time' ||
          targetBlk.cat === 'hobby'
        : false;
      const stats = computeStats(db, plan);
      if (!isFreeRestore && stats.xp < TRADE_COST) {
        showToast(
          lang === 'si'
            ? `අගුළු දමා ඇත: ලකුණු ${TRADE_COST.toLocaleString()} ක් අවශ්‍යයි (දැනට ${stats.xp.toLocaleString()}).`
            : `Locked: Need ${TRADE_COST.toLocaleString()} XP (currently ${stats.xp.toLocaleString()} XP).`
        );
        return false;
      }
      mutateDb((draft, p) =>
        planning.unlockBlock(draft, p, { selectedDate, blockId: id, isToday, nowMin })
      );
      showToast(
        isFreeRestore
          ? lang === 'si'
            ? 'ගාස්තුවකින් තොරව ප්‍රතිසාධනය කරන ලදී.'
            : 'Restored with 0 XP cost.'
          : lang === 'si'
            ? `ලකුණු ${TRADE_COST.toLocaleString()} වැය කර සැසිය විවෘත කරන ලදී!`
            : `Spent ${TRADE_COST.toLocaleString()} XP — block unlocked!`
      );
      return true;
    }

    let outcome: planning.PerformBlockActionOutcome = { ok: false };
    mutateDb((draft, p) => {
      outcome = planning.performBlockAction(draft, p, {
        selectedDate,
        blockId: id,
        action,
        ...(extra || {}),
      });
    });

    if (outcome.sound === 'start') playStartTone();
    else if (outcome.sound === 'complete') playCompleteTone();
    else if (outcome.sound === 'error') playErrorTone();

    const tInfo = outcome.toast;
    if (tInfo) {
      if (tInfo.kind === 'deleted_penalized') {
        showToast(
          lang === 'si'
            ? `සැසිය ඉවත් කළා (දඩය -${tInfo.charged}).`
            : `Block removed (-${tInfo.charged} XP penalty).`
        );
      } else if (tInfo.kind === 'deleted_free') {
        showToast(
          lang === 'si'
            ? tInfo.cat === 'free_time'
              ? 'නිදහස් කාලය ඉවත් කළා.'
              : 'විවේක සැසිය ඉවත් කළා.'
            : tInfo.cat === 'free_time'
              ? 'Removed free-time block.'
              : 'Removed break block.'
        );
      } else if (tInfo.kind === 'rolled_over_penalized') {
        showToast(
          lang === 'si'
            ? `සැසිය හෙටට ගෙන ගියා (ගාස්තුව -${tInfo.charged}).`
            : `Moved block to tomorrow (-${tInfo.charged} XP fee).`
        );
      } else if (tInfo.kind === 'rolled_over_free') {
        showToast(lang === 'si' ? 'සැසිය හෙටට ගෙන ගියා.' : 'Moved block to tomorrow.');
      } else if (tInfo.kind === 'trimmed') {
        showToast(
          lang === 'si'
            ? `කාල ගණකය මිනිත්තු ${tInfo.cappedMin} කට සීමා කළා.`
            : `Capped timer to ${tInfo.cappedMin}m.`
        );
      } else if (tInfo.kind === 'started') {
        showToast(
          tInfo.ignited2m
            ? lang === 'si'
              ? `2මි ජ්වලනය ඇරඹුණි: ${tInfo.title}`
              : `2m Ignition started: ${tInfo.title}`
            : lang === 'si'
              ? `ඇරඹුණි: ${tInfo.title}`
              : `Started: ${tInfo.title}`
        );
      } else if (tInfo.kind === 'paused') {
        showToast(lang === 'si' ? 'කාල ගණකය විරාම කළා.' : 'Timer paused.');
      } else if (tInfo.kind === 'blocked_early') {
        showToast(
          lang === 'si'
            ? `කලින් අවසන් කිරීම අවහිර කළා (දඩය -${tInfo.charged}): අවම මිනිත්තු ${tInfo.reqMin} ක් අවශ්‍යයි (දැනට මිනි ${tInfo.curMin} තත් ${tInfo.curRem}).`
            : `Blocked fake completion (-${tInfo.charged} XP): timer needs ${tInfo.reqMin}m+ logged (currently ${tInfo.curMin}m ${tInfo.curRem}s).`
        );
      } else if (tInfo.kind === 'completed_break') {
        showToast(
          lang === 'si'
            ? 'සක්‍රීය විවේකය අවසන් — ඊළඟ අධ්‍යයන සැසියට සූදානම්.'
            : 'Active break ended — ready for your next study block.'
        );
      } else if (tInfo.kind === 'completed_free') {
        showToast(lang === 'si' ? 'නිදහස් කාලය සම්පූර්ණයි.' : 'Free time completed.');
      } else if (tInfo.kind === 'completed_work') {
        showToast(
          tInfo.retrievalPending
            ? lang === 'si'
              ? `සම්පූර්ණයි (මිනි ${tInfo.loggedMin}) · +${tInfo.xpEarned} ${lang === 'si' ? 'ලකුණු' : 'XP'} · +${tInfo.withheldXp ?? 0} ප්‍රසාද ලකුණු ගැනීමට මතක පරීක්ෂාව තහවුරු කරන්න!`
              : `Completed (${tInfo.loggedMin}m) · +${tInfo.xpEarned} XP · Verify 1-sentence recall in card for +${tInfo.withheldXp ?? 0} bonus XP!`
            : lang === 'si'
              ? `සම්පූර්ණයි (සැබෑ කාලය මිනි ${tInfo.loggedMin}) · +${tInfo.xpEarned} ලකුණු`
              : `Completed (${tInfo.loggedMin}m real time) · +${tInfo.xpEarned} XP`
        );
      } else if (tInfo.kind === 'undone_penalized') {
        showToast(
          lang === 'si'
            ? `සැසිය ආපසු හැරවූවා (දඩය -${tInfo.charged}).`
            : `Reverted block to pending (-${tInfo.charged} XP penalty).`
        );
      } else if (tInfo.kind === 'undone_free') {
        showToast(
          lang === 'si'
            ? tInfo.cat === 'free_time'
              ? 'නිදහස් කාලය ආපසු හැරවූවා.'
              : 'විවේක කාල ගණකය ආපසු හැරවූවා.'
            : tInfo.cat === 'free_time'
              ? 'Reverted free-time block.'
              : 'Reverted break timer.'
        );
      } else if (tInfo.kind === 'missed_free') {
        showToast(
          lang === 'si'
            ? tInfo.cat === 'free_time'
              ? 'නිදහස් කාලය මඟහැරියා (දඩ නැත).'
              : 'විවේකය මඟහැරියා (දඩ හෝ අගුළු නැත).'
            : tInfo.cat === 'free_time'
              ? 'Free time skipped (0 XP penalty).'
              : 'Break skipped (no XP penalty or unlock lock).'
        );
      } else if (tInfo.kind === 'missed_hobby') {
        showToast(
          lang === 'si'
            ? 'විනෝදාංශය මඟහැරියා (දඩ හෝ අගුළු නැත).'
            : 'Hobby skipped (0 XP penalty or lock).'
        );
      }
    }

    if (outcome.pendingAuditEntry) {
      void signAuditEntry(outcome.pendingAuditEntry).then((signed) => {
        if (!signed.sig) return;
        mutateDb((d2) => progress.applySignedAuditEntry(d2, { signed }));
      });
    }

    return outcome.ok;
  };

  const handleStartPaperHubSession = useCallback(
    (payload: {
      paperId: string;
      title: string;
      subject: string;
      durationMin: number;
    }) => {
      if (!db || !plan) return;
      const targetDate = selectedDateRef.current || getTodayKey();
      const isTodayTarget = targetDate === getTodayKey();
      const dur = clamp(Math.round(payload.durationMin || 60), 15, 360);
      const subj = payload.subject.toLowerCase();
      const mappedCat: CategoryId =
        subj === 'maths' || subj === 'combined_maths'
          ? 'maths_practice'
          : subj === 'physics'
            ? 'physics_practice'
            : subj === 'chemistry'
              ? 'chem_practice'
              : 'special_study';

      const paperArgs = { targetDate, isTodayTarget, paperId: payload.paperId, title: payload.title, mappedCat, durationMin: dur };
      mutateDb((draft, p) => planning.startPaperHubSession(draft, p, paperArgs));

      playStartTone();
      handleSetPaperHubGuardActive(true, payload.title);
      showToast(
        lang === 'si'
          ? `ප්‍රධාන සැලසුම මත විභාග සැසිය ඇරඹුණි: ${payload.title}`
          : `Started timed paper on schedule: ${payload.title}`
      );
    },
    [db, plan, mutateDb, handleSetPaperHubGuardActive, showToast, lang]
  );

  const handlePausePaperHubSession = useCallback(
    (paperId: string) => {
      if (!dbRef.current) return;
      let runningMatch: ScheduleBlock | null = null;
      for (const dRec of Object.values(dbRef.current.days || {})) {
        for (const item of [...(dRec.class || []), ...(dRec.home || [])]) {
          if (item.paperHubId === paperId && item.status === 'running') {
            runningMatch = item;
            break;
          }
        }
        if (runningMatch) break;
      }
      if (runningMatch) {
        handleBlockAction(runningMatch.id, 'pause');
      }
      handleSetPaperHubGuardActive(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [handleSetPaperHubGuardActive]
  );

  const handleDonePaperHubSession = useCallback(
    (paperId: string): boolean => {
      if (!dbRef.current) return false;
      let match: ScheduleBlock | null = null;
      for (const dRec of Object.values(dbRef.current.days || {})) {
        for (const item of [...(dRec.class || []), ...(dRec.home || [])]) {
          if (item.paperHubId === paperId && item.status !== 'completed' && item.status !== 'missed') {
            match = item;
            break;
          }
        }
        if (match) break;
      }
      if (!match) {
        handleSetPaperHubGuardActive(false);
        return false;
      }
      const ok = handleBlockAction(match.id, 'done');
      if (ok) {
        handleSetPaperHubGuardActive(false);
      }
      return ok;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [handleSetPaperHubGuardActive]
  );

  const todayKeyNow = getTodayKey();
  const runningBlock = db
    ? (() => {
        const orderedDays = [
          selectedDate,
          todayKeyNow,
          ...Object.keys(db.days).filter((k) => k !== selectedDate && k !== todayKeyNow),
        ];
        let fallbackBreak: ScheduleBlock | null = null;
        for (const dk of orderedDays) {
          const d = db.days[dk];
          if (!d) continue;
          const activeList = d[d.track || 'home'] || [];
          const otherList = d[d.track === 'class' ? 'home' : 'class'] || [];
          for (const b of [...activeList, ...otherList]) {
            if (b.status === 'running') {
              if (b.cat !== 'adaptive_buffer') return b;
              if (!fallbackBreak) fallbackBreak = b;
            }
          }
        }
        return fallbackBreak;
      })()
    : null;

  const activePaperBlock = useMemo(() => {
    if (!db) return null;
    if (runningBlock?.paperHubId) return runningBlock;
    for (const dk of [selectedDate, todayKeyNow, ...Object.keys(db.days)]) {
      const d = db.days[dk];
      if (!d) continue;
      for (const item of [...(d.home || []), ...(d.class || [])]) {
        if (item.paperHubId && (item.status === 'running' || item.status === 'paused')) {
          return item;
        }
      }
    }
    return null;
  }, [db, runningBlock, selectedDate, todayKeyNow]);

  // Paper-only Focus Guard: switching tabs or moving to another application during an active PAPER timer deducts heavy XP
  const awaySinceRef = useRef<number | null>(null);
  const chargedBaseRef = useRef<boolean>(false);
  const isPaperRunning = Boolean(runningBlock && plan && isPaperBlock(runningBlock, plan));
  const runningPaperId = isPaperRunning && runningBlock ? runningBlock.id : null;
  const timedPaperActive = Boolean(runningPaperId || paperHubGuard.active || activePaperBlock?.status === 'running');
  const todayBlocksAll = db
    ? db.days[todayKeyNow]?.[db.days[todayKeyNow]?.track || 'home'] || []
    : [];
  const activeBreakMatch = db
    ? (() => {
        const d = db.days[todayKeyNow];
        if (!d) return null;
        const list = d[d.track || 'home'] || [];
        const found = list.find(
          (b) =>
            b.brk &&
            (b.status === 'completed' || (b.cat === 'adaptive_buffer' && b.status === 'running')) &&
            getBreakRemainingSec(b, Date.now(), todayKeyNow) > 0
        );
        return found ? { dayKey: todayKeyNow, block: found } : null;
      })()
    : null;
  const activeBreakAnchor = activeBreakMatch?.block || null;
  const activeBreakId = activeBreakAnchor?.id || null;
  const activeBreakDayKey = activeBreakMatch?.dayKey || null;
  const activeBreakEndAt = activeBreakAnchor?.brkEndAt || null;

  useEffect(() => {
    if (!activeBreakId || !activeBreakDayKey) return;
    const checkExpire = () => {
      const curDb = dbRef.current;
      const curPlan = planRef.current;
      if (!curDb || !curPlan) return;
      const d = curDb.days[activeBreakDayKey];
      const anchor = (d?.[d.track] || []).find((x) => x.id === activeBreakId);
      if (!anchor || getBreakRemainingSec(anchor, Date.now(), activeBreakDayKey) > 0) return;
      mutateDb((draft, p) =>
        planning.expireBreak(draft, p, { dayKey: activeBreakDayKey, blockId: activeBreakId })
      );
      playCompleteTone();
      showToast(
        lang === 'si'
          ? 'විවේක කාලය අවසන් — ඊළඟ සැසියට සූදානම්!'
          : 'Break countdown finished — ready for your next block!'
      );
    };

    let timer: number | null = null;
    const start = () => {
      if (timer === null && !document.hidden) {
        timer = window.setInterval(checkExpire, 1000);
      }
    };
    const stop = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };
    const onVis = () => {
      if (document.hidden) stop();
      else {
        checkExpire();
        start();
      }
    };
    checkExpire();
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [activeBreakId, activeBreakDayKey, activeBreakEndAt, mutateDb, showToast]);

  const runningIgnitionId =
    runningBlock && (runningBlock.ignited2m || runningBlock.ignitionMode)
      ? runningBlock.id
      : null;
  const runningIgnitionTitle = runningBlock?.title || '';
  const runningIgnitionStartedAt = runningBlock?.lastStartedAt || 0;
  const runningIgnitionElapsed = runningBlock?.elapsedSec || 0;

  useEffect(() => {
    if (!runningIgnitionId) return;
    const checkIgnition = () => {
      if (ignitedToastIdsRef.current.has(runningIgnitionId)) return;
      const liveSec =
        runningIgnitionElapsed +
        (runningIgnitionStartedAt ? Math.max(0, Math.floor((Date.now() - runningIgnitionStartedAt) / 1000)) : 0);
      if (liveSec >= 120) {
        ignitedToastIdsRef.current.add(runningIgnitionId);
        playCompleteTone();
        showToast(
          lang === 'si'
            ? `2මි ජ්වලනය සම්පූර්ණයි (${runningIgnitionTitle}) — දිගටම කරගෙන යන්න!`
            : `2-Minute Ignition hit on "${runningIgnitionTitle}" — keep momentum or pause cleanly!`
        );
      }
    };
    checkIgnition();
    const id = window.setInterval(checkIgnition, 1000);
    return () => window.clearInterval(id);
  }, [runningIgnitionId, runningIgnitionTitle, runningIgnitionStartedAt, runningIgnitionElapsed, lang, showToast]);

  useEffect(() => {
    if (!timedPaperActive) {
      awaySinceRef.current = null;
      chargedBaseRef.current = false;
      return;
    }

    const activeGuardLabel =
      !runningPaperId && paperHubGuard.active && paperHubGuard.title
        ? `Paper Hub (${paperHubGuard.title})`
        : 'timed paper';

    const isAppFocused = () => {
      if (document.hidden) return false;
      if (document.hasFocus()) return true;
      const pipWin = (window as unknown as { __tantraPipWindow?: Window | null }).__tantraPipWindow;
      return Boolean(pipWin && !pipWin.closed && pipWin.document.hasFocus());
    };

    const flushAwayPenalty = (returningToTab: boolean) => {
      const started = awaySinceRef.current;
      if (!started) return;
      const awaySec = Math.floor((Date.now() - started) / 1000);
      if (awaySec <= FOCUS_GRACE_SEC) {
        if (returningToTab) {
          awaySinceRef.current = null;
          chargedBaseRef.current = false;
        }
        return;
      }

      const billableUnits = Math.max(1, Math.floor((awaySec - FOCUS_GRACE_SEC + 9) / 10));
      const basePenalty = chargedBaseRef.current ? 0 : FOCUS_PAPER_SWITCH_PENALTY;
      const rawPenalty = basePenalty + billableUnits * FOCUS_PENALTY_PER_10S;
      if (rawPenalty <= 0) return;

      chargedBaseRef.current = !returningToTab;
      awaySinceRef.current = returningToTab ? null : Date.now() - FOCUS_GRACE_SEC * 1000;

      let appliedPenalty = rawPenalty;
      const penaltyArgs = { rawPenalty, awaySec, activeGuardLabel };
      mutateDb((draft, p) => { appliedPenalty = focus.recordTabSwitchPenalty(draft, p, penaltyArgs); });
      if (returningToTab) {
        playErrorTone();
        showToast(
          lang === 'si'
            ? `කාලගණන ප්‍රශ්න පත්‍රය අතරතුර තත්පර ${awaySec} ක් වෙනත් පිටුවකට ගියා (දඩය -${appliedPenalty.toLocaleString()})!`
            : `Switched away for ${awaySec}s during ${activeGuardLabel} (-${appliedPenalty.toLocaleString()} XP penalty)!`
        );
      }
    };

    let awayPoll: number | null = null;
    const stopAwayPoll = () => {
      if (awayPoll !== null) {
        window.clearInterval(awayPoll);
        awayPoll = null;
      }
    };

    const handleLeave = () => {
      if (isAppFocused()) return;
      if (!awaySinceRef.current) {
        awaySinceRef.current = Date.now();
        chargedBaseRef.current = false;
      }
      if (awayPoll === null) {
        awayPoll = window.setInterval(() => {
          if (isAppFocused()) {
            stopAwayPoll();
            flushAwayPenalty(true);
          } else if (
            awaySinceRef.current &&
            Date.now() - awaySinceRef.current >= (FOCUS_GRACE_SEC + 10) * 1000
          ) {
            flushAwayPenalty(false);
          }
        }, 5000);
      }
    };

    const handleReturn = () => {
      if (isAppFocused()) {
        stopAwayPoll();
        flushAwayPenalty(true);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) handleLeave();
      else handleReturn();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleLeave);
    window.addEventListener('focus', handleReturn);

    return () => {
      stopAwayPoll();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleLeave);
      window.removeEventListener('focus', handleReturn);
    };
  }, [timedPaperActive, runningPaperId, paperHubGuard.active, paperHubGuard.title, mutateDb, showToast]);

  if (loading) {
    return (
      <I18nContext.Provider value={i18nVal}>
        <div className="relative flex min-h-screen items-center justify-center text-sm text-slate-500 dark:text-slate-300">
          <WallpaperBackdrop appearance={appearance} />
          <div className="glass-panel rounded-2xl px-6 py-4">{t('common.loading')}</div>
        </div>
      </I18nContext.Provider>
    );
  }

  if (loadError || !db || !plan) {
    return (
      <I18nContext.Provider value={i18nVal}>
        <div className="relative flex min-h-screen items-center justify-center p-6">
          <WallpaperBackdrop appearance={appearance} />
          <div className="glass-panel max-w-md space-y-4 rounded-2xl border-rose-500/40 p-6 text-sm text-rose-700 dark:text-rose-300">
            <p>
              {lang === 'si'
                ? `සැලසුම් වැඩබිම පූරණය කිරීමට නොහැකි විය: ${loadError || t('common.unknown')}`
                : `Failed to load planner workspace: ${loadError || 'Unknown error'}`}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-500"
            >
              {lang === 'si' ? 'නැවත උත්සාහ කරන්න' : 'Retry'}
            </button>
          </div>
        </div>
      </I18nContext.Provider>
    );
  }

  const pausedBlock =
    !runningBlock
      ? (() => {
          const orderedDays = Array.from(new Set([selectedDate, todayKeyNow]));
          let firstPausedAny: (typeof todayBlocksAll)[number] | null = null;
          for (const dk of orderedDays) {
            const d = db.days[dk];
            if (!d) continue;
            const list = d[d.track || 'home'] || [];
            const withElapsed = list.find((b) => b.status === 'paused' && (b.elapsedSec || 0) > 0);
            if (withElapsed) return withElapsed;
            if (!firstPausedAny) {
              firstPausedAny = list.find((b) => b.status === 'paused') || null;
            }
          }
          return firstPausedAny;
        })()
      : null;

  const nowMinToday = getNowMinutes(getTodayKey());

  const isCurrentDark = THEMES[appearance.themeId]?.isDark ?? true;
  const headerStats = computeStats(db, plan);
  const sparkCfg = appearance.clickSpark || DEFAULT_APPEARANCE.clickSpark!;
  const sparkColorMap: Record<string, string> = {
    rainbow: 'rainbow',
    white: '#f8fafc',
    cyan: '#22d3ee',
    emerald: '#10b981',
    teal: '#14b8a6',
    indigo: '#6366f1',
    violet: '#8b5cf6',
    fuchsia: '#e879f9',
    coral: '#f97316',
    rose: '#fb7185',
    gold: '#fbbf24',
    custom: sparkCfg.customHex || '#38bdf8',
  };
  const resolvedSparkColor =
    sparkColorMap[sparkCfg.color] ||
    appearance.customAccentHex ||
    ACCENTS[appearance.accentId]?.hoverHex ||
    (isCurrentDark ? '#60a5fa' : '#2563eb');

  const enabledToolIds = resolveEnabledToolIds(db);
  const visualStyle = appearance.interfaceStyle || 'notebook_sheet';
  const isMatteSidebar = visualStyle === 'matte_sidebar';
  const isNotebookSheet = visualStyle === 'notebook_sheet';
  const isBentoTelemetry = visualStyle === 'bento_telemetry';
  const isSwissEditorial = visualStyle === 'swiss_editorial';
  const enabledToolPlugins = getVisibleToolPlugins(db).filter((p) => enabledToolIds.includes(p.id));
  const dockCfg = {
    ...DEFAULT_APPEARANCE.dock!,
    ...appearance.dock,
  };
  const dockVisibleTools = (() => {
    const visible = getVisibleToolPlugins(db);
    if (dockCfg.scope === 'all') return visible;
    if (dockCfg.scope === 'pinned') {
      const pinnedSet = new Set(dockCfg.pinnedToolIds || []);
      return visible.filter((p) => pinnedSet.has(p.id));
    }
    return enabledToolPlugins;
  })();
  const isAnyToolLive =
    wakeful.watching ||
    audioTools.hasAmbientPlaying ||
    audioTools.chimeActive ||
    audioTools.sleepTimerTotalMin > 0 ||
    bodyDoubling.inRoom ||
    paperHubGuard.active ||
    activePaperBlock?.status === 'running';
  const showFloatingDock =
    dockCfg.enabled !== false &&
    !isBentoTelemetry &&
    !showFocusOverlay &&
    !showSettings &&
    !showCommandPalette &&
    !showAcademicSetup;
  const menuBarCfg = {
    ...DEFAULT_APPEARANCE.menuBar!,
    ...appearance.menuBar,
  };
  const scholarDisplayName =
    db.userProfile?.displayName?.trim() || (lang === 'si' ? 'ශිෂ්‍යයා' : 'Scholar');
  const scholarInitials = (() => {
    const clean = (db.userProfile?.displayName || '').trim();
    if (!clean) return lang === 'si' ? 'ශි' : 'S';
    const parts = clean.split(/\s+/).filter(Boolean);
    return parts.length === 1
      ? parts[0].slice(0, 2).toUpperCase()
      : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  })();
  const workspaceStatusText =
    storageMode === 'server'
      ? lang === 'si' ? 'සර්වරය' : 'Synced'
      : lang === 'si' ? 'පෞද්ගලික' : 'Local';
  const handleUpdateUserProfile = (profilePatch: WorklogDB['userProfile'] | null) => {
    mutateDb((draft) => profile.updateUserProfile(draft, { profile: profilePatch || null }));
    if (profilePatch?.displayName) {
      bodyDoubling.setDefaultProfileName?.(profilePatch.displayName);
    }
    showToast(
      profilePatch
        ? lang === 'si' ? 'පෞද්ගලික ගිණුම යාවත්කාලීන කළා.' : 'Updated personal account profile.'
        : lang === 'si' ? 'පෞද්ගලික ගිණුම හිස් කළා.' : 'Cleared personal account profile.'
    );
  };
  const clockDate = new Date(clockNowMs);
  const nowClockLabel = clockDate.toLocaleTimeString(lang === 'si' ? 'si-LK' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    ...(appearance.showClockSeconds !== false ? { second: '2-digit' } : {}),
    hour12: (appearance.clockFormat || '12h') !== '24h',
  });
  const nowDayShort = clockDate.toLocaleDateString(lang === 'si' ? 'si-LK' : 'en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const toggleLightDark = () => {
    const nextTheme: ThemeId = isCurrentDark
      ? THEMES[lastLightTheme]?.isDark === false
        ? lastLightTheme
        : 'daylight'
      : THEMES[lastDarkTheme]?.isDark
        ? lastDarkTheme
        : 'matte_slate';
    mutateDb((draft) => profile.setTheme(draft, { themeId: nextTheme }));
  };

  const handleTakeBreak = (min: number) => {
    mutateDb((draft, p) => planning.takeBreak(draft, p, { date: getTodayKey(), minutes: min }));
    playStartTone();
    showToast(
      lang === 'si'
        ? `මිනිත්තු ${min} ක සක්‍රීය විවේක කාල ගණකය ඇරඹුණි.`
        : `Started ${min}m active break countdown.`
    );
  };

  const handlePackNow = () => {
    let packed = 0;
    mutateDb((draft, p) => {
      packed = planning.packDay(draft, p, { date: selectedDate }).placed;
    });
    showToast(
      lang === 'si'
        ? `හිස් වේලාවන්ට සැසි ${packed} ක් ඇසුරුවා.`
        : `Packed ${packed} block${packed === 1 ? '' : 's'} into free slots.`
    );
  };

  const handleUpdatePaperYears = (startYear: number, endYear: number) => {
    mutateDb((draft) => curriculum.updatePaperYears(draft, { startYear, endYear }));
    showToast(
      lang === 'si'
        ? `ප්‍රශ්න පත්‍ර වර්ෂ පරාසය ${startYear}–${endYear} ලෙස යාවත්කාලීන කළා.`
        : `Updated past paper range to ${startYear}–${endYear}.`
    );
  };

  return (
    <I18nContext.Provider value={i18nVal}>
    <MotionConfig
      reducedMotion={appearance.animations === 'reduced' ? 'always' : 'user'}
      transition={getSpringForLevel(appearance.animations)}
    >
    <ClickSpark
      sparkColor={resolvedSparkColor}
      sparkSize={sparkCfg.size}
      sparkRadius={sparkCfg.radius}
      sparkCount={sparkCfg.count}
      duration={sparkCfg.duration}
      trigger={sparkCfg.trigger}
      disabled={appearance.animations === 'reduced' || sparkCfg.enabled === false}
    >
    <div
      className={`relative min-h-screen bg-transparent text-slate-900 dark:text-slate-100 ${
        isMatteSidebar ? 'flex flex-col md:flex-row' : ''
      }`}
    >
      <WallpaperBackdrop appearance={appearance} />

      {/* Matte Sidebar Mobile Header + Slide-Over Navigation */}
      {isMatteSidebar && (
        <div className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-slate-200/80 bg-[var(--bg-canvas)]/95 px-3 backdrop-blur-sm dark:border-white/[0.08] md:hidden print:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              aria-label={lang === 'si' ? 'මෙනුව විවෘත කරන්න' : 'Toggle navigation'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/80 text-slate-700 hover:bg-slate-900/5 dark:border-white/10 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
            >
              {mobileSidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => navigateTab('planner')}
              className="inline-flex items-center gap-2 font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-[#f4f4f5]"
            >
              <img
                src="./assets/aistudio/logo_dfc8bc7e.png"
                alt={t('brand.full')}
                className="h-5 w-5 shrink-0 rounded-sm object-contain"
              />
              <span>{t('brand.full')}</span>
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            {db.autosaveEnabled === false && hasUnsavedChanges && (
              <button
                type="button"
                disabled={isManualSaving}
                onClick={() => void handleSaveWorkspaceNow()}
                className="accent-btn inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{isManualSaving ? '...' : lang === 'si' ? 'සුරකින්න' : 'Save'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCommandPalette(true)}
              aria-label={t('nav.command')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-900/5 dark:text-zinc-300 dark:hover:bg-white/[0.06]"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={openNormalSettings}
              aria-label={t('nav.settings')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-900/5 dark:text-zinc-300 dark:hover:bg-white/[0.06]"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Matte Sidebar Shell (Desktop Persistent + Mobile Drawer) */}
      {isMatteSidebar && (
        <>
          {mobileSidebarOpen && (
            <div
              className="fixed inset-0 z-40 bg-black/50 md:hidden"
              onClick={() => setMobileSidebarOpen(false)}
              aria-hidden="true"
            />
          )}
          <aside
            data-testid="matte-sidebar"
            aria-label={t('nav.planner')}
            className={`matte-sidebar-rail print:hidden flex flex-col justify-between border-r border-slate-200/80 bg-[#f7f7f8] text-slate-700 transition-all duration-200 dark:border-white/[0.08] dark:bg-[#161618] dark:text-[#9ca3af] ${
              mobileSidebarOpen
                ? 'fixed inset-y-0 left-0 z-50 w-60 flex'
                : 'hidden md:sticky md:top-0 md:flex md:h-screen md:shrink-0'
            } ${appSidebarCollapsed ? 'md:w-14' : 'md:w-56'}`}
          >
            {/* Top Brand & Collapse Toggle */}
            <div className="flex flex-col min-h-0 flex-1">
              <div
                className={`flex h-12 items-center border-b border-slate-200/80 px-2.5 dark:border-white/[0.08] ${
                  appSidebarCollapsed ? 'md:justify-center' : 'justify-between'
                }`}
              >
                {!appSidebarCollapsed && (
                  <button
                    type="button"
                    onClick={() => {
                      navigateTab('planner');
                      setMobileSidebarOpen(false);
                    }}
                    title={t('nav.backToPlanner')}
                    className="flex min-w-0 items-center gap-2 text-left font-display text-sm font-semibold tracking-tight text-slate-900 transition-opacity hover:opacity-85 dark:text-[#f4f4f5]"
                  >
                    <img
                      src="./assets/aistudio/logo_dfc8bc7e.png"
                      alt={t('brand.full')}
                      className="h-5 w-5 shrink-0 rounded-sm object-contain opacity-90"
                    />
                    <span className="truncate">{t('brand.full')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (mobileSidebarOpen) {
                      setMobileSidebarOpen(false);
                    } else {
                      setAppSidebarCollapsed((v) => !v);
                    }
                  }}
                  title={appSidebarCollapsed ? (lang === 'si' ? 'විහිදුවන්න' : 'Expand sidebar') : (lang === 'si' ? 'හකුළන්න' : 'Collapse sidebar')}
                  aria-label={appSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-900/[0.05] hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-[#f4f4f5]"
                >
                  {appSidebarCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" />
                  )}
                </button>
              </div>

              {/* Primary Navigation */}
              <div className="learnos-scroll flex-1 overflow-y-auto px-2 py-3 space-y-4">
                <nav className="space-y-0.5">
                  {(
                    [
                      ['planner', t('nav.planner'), CalendarDays],
                      ['syllabus', t('nav.syllabus'), BookOpen],
                      ['progress', t('nav.progress'), BarChart3],
                      ['tools', t('nav.tools'), Wrench],
                    ] as Array<[TabKey, string, typeof CalendarDays]>
                  ).map(([k, label, Icon]) => {
                    const active = tab === k;
                    const showToolsLiveDot =
                      k === 'tools' &&
                      (wakeful.watching ||
                        audioTools.hasAmbientPlaying ||
                        audioTools.chimeActive ||
                        audioTools.sleepTimerTotalMin > 0 ||
                        bodyDoubling.inRoom ||
                        paperHubGuard.active ||
                        activePaperBlock?.status === 'running');
                    return (
                      <button
                        key={k}
                        type="button"
                        data-testid={`nav-${k}`}
                        title={label}
                        onClick={() => {
                          navigateTab(k);
                          setMobileSidebarOpen(false);
                        }}
                        className={`flex w-full items-center rounded-lg text-[13px] font-medium transition-colors ${
                          appSidebarCollapsed
                            ? 'md:justify-center md:px-0 md:py-2 px-2.5 py-2 gap-2.5'
                            : 'gap-2.5 px-2.5 py-1.5'
                        } ${
                          active
                            ? 'border border-slate-900/10 bg-white text-slate-900 dark:border-white/10 dark:bg-white/[0.07] dark:text-[#f4f4f5]'
                            : 'border border-transparent text-slate-600 hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-[#9ca3af] dark:hover:bg-white/[0.04] dark:hover:text-[#f4f4f5]'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0 stroke-[1.75]" />
                        {!appSidebarCollapsed && (
                          <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                        )}
                        {showToolsLiveDot && !appSidebarCollapsed && (
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              wakeful.alerting ? 'bg-rose-500' : 'bg-emerald-500'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </nav>

                {/* Active Tools Section */}
                {enabledToolPlugins.length > 0 && (
                  <div className="border-t border-slate-200/80 pt-3 dark:border-white/[0.08]">
                    {!appSidebarCollapsed && (
                      <button
                        type="button"
                        onClick={() => setAppToolsExpanded((v) => !v)}
                        className="mb-1.5 flex w-full items-center justify-between px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500 transition-colors hover:text-slate-800 dark:text-zinc-500 dark:hover:text-zinc-300"
                      >
                        <span>{lang === 'si' ? 'සක්‍රීය මෙවලම්' : 'ACTIVE TOOLS'}</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            appToolsExpanded ? '' : '-rotate-90'
                          }`}
                        />
                      </button>
                    )}

                    {(appSidebarCollapsed || appToolsExpanded) && (
                      <div className="space-y-0.5">
                        {enabledToolPlugins.map((plugin) => {
                          const ToolIcon = plugin.icon;
                          const titleKey = `tool.${plugin.id}.title` as I18nKey;
                          const translated = t(titleKey);
                          const label = translated === String(titleKey) ? plugin.shortName : translated;
                          const isToolActive = tab === 'tools' && activeToolIdRoute === plugin.id;
                          const isToolRunning =
                            (plugin.id === 'sleep_detector' && wakeful.watching) ||
                            (plugin.id === 'ambient_mixer' &&
                              (audioTools.hasAmbientPlaying || audioTools.chimeActive)) ||
                            (plugin.id === 'body_doubling' && bodyDoubling.inRoom) ||
                            (plugin.id === 'paper_hub' &&
                              (paperHubGuard.active || activePaperBlock?.status === 'running'));
                          return (
                            <button
                              key={plugin.id}
                              type="button"
                              title={label}
                              onClick={() => {
                                handleOpenTool(plugin.id);
                                setMobileSidebarOpen(false);
                              }}
                              className={`flex w-full items-center rounded-lg text-xs transition-colors ${
                                appSidebarCollapsed
                                  ? 'md:justify-center md:px-0 md:py-1.5 px-2.5 py-1.5 gap-2.5'
                                  : 'gap-2.5 px-2.5 py-1.5'
                              } ${
                                isToolActive
                                  ? 'border border-slate-900/10 bg-white text-slate-900 dark:border-white/10 dark:bg-white/[0.07] dark:text-[#f4f4f5]'
                                  : 'border border-transparent text-slate-600 hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-[#9ca3af] dark:hover:bg-white/[0.04] dark:hover:text-[#f4f4f5]'
                              }`}
                            >
                              <ToolIcon className="h-4 w-4 shrink-0 stroke-[1.75]" />
                              {!appSidebarCollapsed && (
                                <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                              )}
                              {isToolRunning && !appSidebarCollapsed && (
                                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Footer Actions: Search, Scholar Account Profile, Setup (when incomplete), Settings & Quick Controls */}
            <div className="border-t border-slate-200/80 p-2 space-y-1 dark:border-white/[0.08]">
              {db.autosaveEnabled === false && hasUnsavedChanges && (
                <button
                  type="button"
                  disabled={isManualSaving}
                  onClick={() => void handleSaveWorkspaceNow()}
                  title={lang === 'si' ? 'වෙනස්කම් දැන් සුරකින්න' : 'Save changes now'}
                  className={`accent-btn flex w-full items-center rounded-lg text-xs font-medium disabled:opacity-50 ${
                    appSidebarCollapsed ? 'justify-center py-1.5' : 'gap-2 px-2.5 py-1.5'
                  }`}
                >
                  <Save className="h-4 w-4 shrink-0" />
                  {!appSidebarCollapsed && (
                    <span>{isManualSaving ? '...' : lang === 'si' ? 'සුරකින්න' : 'Save Workspace'}</span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowCommandPalette(true);
                  setMobileSidebarOpen(false);
                }}
                title={`${t('nav.command')} (⌘K)`}
                className={`flex w-full items-center rounded-lg text-xs text-slate-600 transition-colors hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-[#9ca3af] dark:hover:bg-white/[0.04] dark:hover:text-[#f4f4f5] ${
                  appSidebarCollapsed ? 'justify-center py-1.5' : 'justify-between px-2.5 py-1.5'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Search className="h-4 w-4 shrink-0 stroke-[1.75]" />
                  {!appSidebarCollapsed && <span>{t('nav.command')}</span>}
                </span>
                {!appSidebarCollapsed && (
                  <span className="font-mono text-[10px] text-slate-400 dark:text-zinc-500">⌘K</span>
                )}
              </button>

              <AccountBar
                lang={lang}
                profile={db.userProfile}
                level={headerStats.level}
                xp={headerStats.xp}
                streak={headerStats.streak}
                goalTitle={db.routineBlueprint?.goalTitle}
                isDark={isCurrentDark}
                soundMuted={Boolean(db.soundMuted)}
                onToggleLanguage={() => mutateDb((draft) => profile.toggleLanguage(draft))}
                onToggleTheme={toggleLightDark}
                onToggleMute={handleToggleGlobalMute}
                onUpdateProfile={handleUpdateUserProfile}
                onOpenSetup={() => {
                  setShowAcademicSetup(true);
                  setMobileSidebarOpen(false);
                }}
                onOpenSettings={() => {
                  openNormalSettings();
                  setMobileSidebarOpen(false);
                }}
                settingsLabel={t('nav.settings')}
                popoverSide="right"
                popoverAlign="end"
                hideSettingsGear
                setupIncomplete={!db.academicProfile?.setupCompleted}
                workspaceStatusText={workspaceStatusText}
                trigger={
                  <button
                    type="button"
                    data-testid="btn-account-menu"
                    title={lang === 'si' ? `${scholarDisplayName} — ගිණුම හා පැතිකඩ` : `${scholarDisplayName} — Account & Profile`}
                    className={`flex w-full items-center rounded-lg text-xs text-slate-700 transition-colors hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-[#e4e4e7] dark:hover:bg-white/[0.04] dark:hover:text-[#f4f4f5] ${
                      appSidebarCollapsed ? 'justify-center py-1.5' : 'justify-between gap-2 px-2.5 py-1.5'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {db.userProfile?.avatarDataUrl ? (
                        <img
                          src={db.userProfile.avatarDataUrl}
                          alt={scholarDisplayName}
                          className="h-4 w-4 shrink-0 rounded-full object-cover ring-1 ring-white/25"
                        />
                      ) : (
                        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)] font-mono text-[9px] font-bold text-white">
                          {scholarInitials}
                        </span>
                      )}
                      {!appSidebarCollapsed && (
                        <span className="truncate font-medium">{scholarDisplayName}</span>
                      )}
                    </span>
                    {!appSidebarCollapsed && db.userProfile?.bodyWeightKg && (
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400 dark:text-zinc-500">
                        {db.userProfile.bodyWeightKg}kg
                      </span>
                    )}
                  </button>
                }
              />

              {!db.academicProfile?.setupCompleted && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAcademicSetup(true);
                    setMobileSidebarOpen(false);
                  }}
                  title={lang === 'si' ? 'අධ්‍යයන සැකසුම සම්පූර්ණ කරන්න' : 'Complete Academic Setup'}
                  className={`flex w-full items-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-500/15 dark:text-amber-300 ${
                    appSidebarCollapsed ? 'justify-center py-1.5' : 'gap-2.5 px-2.5 py-1.5'
                  }`}
                >
                  <GraduationCap className="h-4 w-4 shrink-0 stroke-[1.75]" />
                  {!appSidebarCollapsed && (
                    <span className="truncate">
                      {lang === 'si' ? 'අධ්‍යයන සැකසුම' : 'Academic Setup'}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                data-testid="btn-settings"
                onClick={() => {
                  openNormalSettings();
                  setMobileSidebarOpen(false);
                }}
                title={t('nav.settings')}
                className={`flex w-full items-center rounded-lg text-xs text-slate-600 transition-colors hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-[#9ca3af] dark:hover:bg-white/[0.04] dark:hover:text-[#f4f4f5] ${
                  appSidebarCollapsed ? 'justify-center py-1.5' : 'gap-2.5 px-2.5 py-1.5'
                }`}
              >
                <Settings className="h-4 w-4 shrink-0 stroke-[1.75]" />
                {!appSidebarCollapsed && <span className="truncate">{t('nav.settings')}</span>}
              </button>

              {selectedDate === todayKeyNow &&
                (confirmEndDay ? (
                  <div className="flex items-center gap-1 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        let res = { completedCount: 0, missedCount: 0 };
                        mutateDb((draft, p) => {
                          res = planning.endDay(draft, p, { date: todayKeyNow });
                        });
                        playErrorTone();
                        showToast(
                          lang === 'si'
                            ? `දිනය අවසන් — ${res.completedCount} සම්පූර්ණයි, ${res.missedCount} මඟහැරුණු (විවෘත කිරීමට ${TRADE_COST.toLocaleString()}).`
                            : `Day ended — ${res.completedCount} completed, ${res.missedCount} missed (${TRADE_COST.toLocaleString()} XP unlock).`
                        );
                        setConfirmEndDay(false);
                      }}
                      className="flex-1 rounded-md bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                    >
                      {t('common.confirm')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmEndDay(false)}
                      className="rounded-md px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-900/5 dark:text-zinc-400 dark:hover:bg-white/[0.06]"
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmEndDay(true)}
                    title={t('nav.endDay')}
                    className={`flex w-full items-center rounded-lg text-xs text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400 ${
                      appSidebarCollapsed ? 'justify-center py-1.5' : 'gap-2.5 px-2.5 py-1.5'
                    }`}
                  >
                    <MoonStar className="h-4 w-4 shrink-0 stroke-[1.75]" />
                    {!appSidebarCollapsed && <span className="truncate">{t('nav.endDay')}</span>}
                  </button>
                ))}

              {!appSidebarCollapsed && (
                <div className="flex items-center justify-between gap-1 border-t border-slate-200/70 pt-2 px-1 text-[11px] dark:border-white/[0.06]">
                  <span className="font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                    {nowClockLabel}
                  </span>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => mutateDb((draft) => profile.toggleLanguage(draft))}
                      className="rounded px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500 hover:bg-slate-900/5 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-[#f4f4f5]"
                      title={t('settings.language')}
                    >
                      {lang === 'si' ? 'EN' : 'සිං'}
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleGlobalMute}
                      className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:bg-slate-900/5 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-[#f4f4f5]"
                      title={db.soundMuted ? 'Unmute' : 'Mute'}
                    >
                      {db.soundMuted ? <VolumeX className="h-3.5 w-3.5 text-rose-500" /> : <Volume2 className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={toggleLightDark}
                      className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:bg-slate-900/5 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-[#f4f4f5]"
                      title={isCurrentDark ? 'Light mode' : 'Dark mode'}
                    >
                      {isCurrentDark ? <Sun className="h-3.5 w-3.5" /> : <MoonStar className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </>
      )}

      {/* Dedicated Navigation Shells for Notebook Sheet, Telemetry Bento, and Swiss Editorial */}
      {isNotebookSheet && (
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#faf8f2]/95 dark:border-white/[0.08] dark:bg-[#141416]/95 print:hidden">
          <div className="mx-auto flex h-12 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 md:grid md:grid-cols-[1fr_auto_1fr]">
            <button
              type="button"
              onClick={() => navigateTab('planner')}
              className="inline-flex items-center gap-2 justify-self-start font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              <img
                src="./assets/aistudio/logo_dfc8bc7e.png"
                alt={t('brand.full')}
                className="h-5 w-5 rounded-sm object-contain"
              />
              <span className="hidden sm:inline">{t('brand.full')}</span>
            </button>

            <nav className="no-scrollbar flex items-center gap-1 overflow-x-auto md:justify-self-center" aria-label={t('nav.planner')}>
              {(
                [
                  ['planner', t('nav.planner'), CalendarDays],
                  ['syllabus', t('nav.syllabus'), BookOpen],
                  ['progress', t('nav.progress'), BarChart3],
                  ['tools', t('nav.tools'), Wrench],
                ] as Array<[TabKey, string, typeof CalendarDays]>
              ).map(([k, label, Icon]) => {
                const active = tab === k;
                const showToolsLiveDot =
                  k === 'tools' &&
                  (wakeful.watching ||
                    audioTools.hasAmbientPlaying ||
                    audioTools.chimeActive ||
                    audioTools.sleepTimerTotalMin > 0 ||
                    bodyDoubling.inRoom ||
                    paperHubGuard.active ||
                    activePaperBlock?.status === 'running');
                return (
                  <button
                    key={k}
                    type="button"
                    data-testid={`nav-${k}`}
                    title={label}
                    aria-label={label}
                    onClick={() => navigateTab(k)}
                    className={`relative inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'border border-slate-900/15 bg-slate-900/[0.06] text-slate-900 dark:border-white/15 dark:bg-white/[0.08] dark:text-white'
                        : 'border border-transparent text-slate-500 hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0 stroke-[1.75]" />
                    <span className="hidden md:inline">{label}</span>
                    {showToolsLiveDot && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          wakeful.alerting ? 'bg-rose-500' : 'bg-emerald-500'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-1 justify-self-end shrink-0">
              {db.autosaveEnabled === false && hasUnsavedChanges && (
                <button
                  type="button"
                  disabled={isManualSaving}
                  onClick={() => void handleSaveWorkspaceNow()}
                  className="accent-btn inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold"
                >
                  <Save className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowCommandPalette(true)}
                aria-label={t('nav.command')}
                title={`${t('nav.command')} (⌘K)`}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-900/5 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleLightDark}
                aria-label={isCurrentDark ? 'Switch to light theme' : 'Switch to dark theme'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-900/5 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                {isCurrentDark ? <Sun className="h-3.5 w-3.5" /> : <MoonStar className="h-3.5 w-3.5" />}
              </button>
              <AccountBar
                lang={lang}
                profile={db.userProfile}
                level={headerStats.level}
                xp={headerStats.xp}
                streak={headerStats.streak}
                goalTitle={db.routineBlueprint?.goalTitle}
                isDark={isCurrentDark}
                soundMuted={Boolean(db.soundMuted)}
                onToggleLanguage={() => mutateDb((draft) => profile.toggleLanguage(draft))}
                onToggleTheme={toggleLightDark}
                onToggleMute={handleToggleGlobalMute}
                onUpdateProfile={handleUpdateUserProfile}
                onOpenSetup={() => setShowAcademicSetup(true)}
                onOpenSettings={openNormalSettings}
                settingsLabel={t('nav.settings')}
                setupIncomplete={!db.academicProfile?.setupCompleted}
                workspaceStatusText={workspaceStatusText}
              />
            </div>
          </div>
        </header>
      )}

      {isBentoTelemetry && (
        <>
          <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-md dark:border-white/[0.07] dark:bg-[#0b0c0e]/90 print:hidden">
            <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:pl-24">
              <button
                type="button"
                onClick={() => navigateTab('planner')}
                className="inline-flex items-center gap-2 justify-self-start font-display text-sm font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
              >
                <img
                  src="./assets/aistudio/logo_dfc8bc7e.png"
                  alt={t('brand.full')}
                  className="h-6 w-6 rounded-md object-contain"
                />
                <span className="hidden sm:inline">{t('brand.full')}</span>
              </button>

              {/* Top Centered Pill-Bar Navigation */}
              <nav
                aria-label={t('nav.planner')}
                className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-full border border-slate-900/10 bg-slate-900/[0.04] p-1 dark:border-white/10 dark:bg-white/[0.04] lg:justify-self-center"
              >
                {(
                  [
                    ['planner', t('nav.planner')],
                    ['syllabus', t('nav.syllabus')],
                    ['progress', t('nav.progress')],
                    ['tools', t('nav.tools')],
                  ] as Array<[TabKey, string]>
                ).map(([k, label]) => {
                  const active = tab === k;
                  const showToolsLiveDot =
                    k === 'tools' &&
                    (wakeful.watching ||
                      audioTools.hasAmbientPlaying ||
                      audioTools.chimeActive ||
                      audioTools.sleepTimerTotalMin > 0 ||
                      bodyDoubling.inRoom ||
                      paperHubGuard.active ||
                      activePaperBlock?.status === 'running');
                  return (
                    <button
                      key={k}
                      type="button"
                      data-testid={`nav-${k}`}
                      onClick={() => navigateTab(k)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-slate-900 font-semibold text-white shadow-xs dark:bg-white dark:text-slate-900'
                          : 'font-medium text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                      }`}
                    >
                      <span>{label}</span>
                      {showToolsLiveDot && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            wakeful.alerting ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </nav>

              <div className="flex items-center gap-1 justify-self-end shrink-0">
                {db.autosaveEnabled === false && hasUnsavedChanges && (
                  <button
                    type="button"
                    disabled={isManualSaving}
                    onClick={() => void handleSaveWorkspaceNow()}
                    className="accent-btn inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{isManualSaving ? '...' : lang === 'si' ? 'සුරකින්න' : 'Save'}</span>
                  </button>
                )}
                {menuBarCfg.showDictionary !== false && (
                  <DictionaryMenuBarApplet
                    lang={lang}
                    savedWords={db.dictionarySavedWords || []}
                    globalMuted={Boolean(db.soundMuted)}
                    onToggleSaveWord={(word) => {
                      const norm = word.trim().toLowerCase();
                      if (!norm) return;
                      mutateDb((draft) => practice.toggleSavedDictionaryWord(draft, { word: norm }));
                    }}
                    onOpenDictionaryTool={(word) => handleOpenDictionaryWord(word)}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setShowCommandPalette(true)}
                  aria-label={t('nav.command')}
                  title={`${t('nav.command')} (⌘K)`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-900/5 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
                <AccountBar
                  lang={lang}
                  profile={db.userProfile}
                  level={headerStats.level}
                  xp={headerStats.xp}
                  streak={headerStats.streak}
                  goalTitle={db.routineBlueprint?.goalTitle}
                  isDark={isCurrentDark}
                  soundMuted={Boolean(db.soundMuted)}
                  onToggleLanguage={() => mutateDb((draft) => profile.toggleLanguage(draft))}
                  onToggleTheme={toggleLightDark}
                  onToggleMute={handleToggleGlobalMute}
                  onUpdateProfile={handleUpdateUserProfile}
                  onOpenSetup={() => setShowAcademicSetup(true)}
                  onOpenSettings={openNormalSettings}
                  settingsLabel={t('nav.settings')}
                  setupIncomplete={!db.academicProfile?.setupCompleted}
                  workspaceStatusText={workspaceStatusText}
                />
              </div>
            </div>
          </header>

          {/* Slim Floating Left Icon-Only Rail for Telemetry Bento */}
          <aside
            aria-label={lang === 'si' ? 'ඉක්මන් මං' : 'Quick navigation rail'}
            className="fixed left-4 top-1/2 z-30 hidden w-14 -translate-y-1/2 flex-col items-center gap-1.5 rounded-full border border-slate-900/10 bg-white/90 p-2 shadow-lg dark:border-white/10 dark:bg-[#141518]/90 lg:flex print:hidden"
          >
            {(
              [
                ['planner', t('nav.planner'), CalendarDays],
                ['syllabus', t('nav.syllabus'), BookOpen],
                ['progress', t('nav.progress'), BarChart3],
                ['tools', t('nav.tools'), Wrench],
              ] as Array<[TabKey, string, typeof CalendarDays]>
            ).map(([k, label, Icon]) => {
              const active = tab === k;
              return (
                <button
                  key={k}
                  type="button"
                  title={label}
                  aria-label={label}
                  onClick={() => navigateTab(k)}
                  className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-500 hover:bg-slate-900/[0.06] hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 stroke-[1.75]" />
                </button>
              );
            })}
            {enabledToolPlugins.slice(0, 3).length > 0 && (
              <>
                <span className="my-0.5 h-px w-6 bg-slate-900/10 dark:bg-white/10" aria-hidden="true" />
                {enabledToolPlugins.slice(0, 3).map((plugin) => {
                  const ToolIcon = plugin.icon;
                  const titleKey = `tool.${plugin.id}.title` as I18nKey;
                  const translated = t(titleKey);
                  const label = translated === String(titleKey) ? plugin.shortName : translated;
                  const active = tab === 'tools' && activeToolIdRoute === plugin.id;
                  return (
                    <button
                      key={plugin.id}
                      type="button"
                      title={label}
                      aria-label={label}
                      onClick={() => handleOpenTool(plugin.id)}
                      className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                        active
                          ? 'bg-[var(--accent-primary)] text-white'
                          : 'text-slate-500 hover:bg-slate-900/[0.06] hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white'
                      }`}
                    >
                      <ToolIcon className="h-3.5 w-3.5 stroke-[1.75]" />
                    </button>
                  );
                })}
              </>
            )}
            <span className="my-0.5 h-px w-6 bg-slate-900/10 dark:bg-white/10" aria-hidden="true" />
            <button
              type="button"
              title={t('nav.settings')}
              aria-label={t('nav.settings')}
              onClick={openNormalSettings}
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-900/[0.06] hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <Settings className="h-3.5 w-3.5 stroke-[1.75]" />
            </button>
          </aside>
        </>
      )}

      {isSwissEditorial && (
        <header className="sticky top-0 z-30 border-b border-slate-900/15 bg-[var(--bg-canvas)]/95 dark:border-white/15 print:hidden">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-6 sm:px-10">
            <div className="flex min-w-0 items-center gap-6">
              <button
                type="button"
                onClick={() => navigateTab('planner')}
                className="inline-flex items-center gap-2 font-display text-base font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
              >
                <img
                  src="./assets/aistudio/logo_dfc8bc7e.png"
                  alt={t('brand.full')}
                  className="h-5 w-5 shrink-0 rounded-sm object-contain"
                />
                <span>{t('brand.full')}</span>
              </button>

              <nav className="no-scrollbar flex h-full items-stretch gap-5 overflow-x-auto" aria-label={t('nav.planner')}>
                {(
                  [
                    ['planner', t('nav.planner')],
                    ['syllabus', t('nav.syllabus')],
                    ['progress', t('nav.progress')],
                    ['tools', t('nav.tools')],
                  ] as Array<[TabKey, string]>
                ).map(([k, label]) => {
                  const active = tab === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      data-testid={`nav-${k}`}
                      onClick={() => navigateTab(k)}
                      className={`-mb-px inline-flex items-center border-b-2 text-xs tracking-wide transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-slate-900 font-semibold text-slate-900 dark:border-white dark:text-white'
                          : 'border-transparent font-medium text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center gap-2 shrink-0 text-xs">
              {db.autosaveEnabled === false && hasUnsavedChanges && (
                <button
                  type="button"
                  disabled={isManualSaving}
                  onClick={() => void handleSaveWorkspaceNow()}
                  className="accent-btn px-2.5 py-1 text-xs font-semibold"
                >
                  {isManualSaving ? '...' : lang === 'si' ? 'සුරකින්න' : 'Save'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowCommandPalette(true)}
                className="hidden sm:inline-flex items-center gap-1 px-1.5 py-1 font-mono text-[11px] text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
                title={t('nav.command')}
              >
                ⌘K
              </button>
              <button
                type="button"
                onClick={() => mutateDb((draft) => profile.toggleLanguage(draft))}
                className="px-1.5 py-1 font-mono text-[11px] text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
              >
                {lang === 'si' ? 'EN' : 'සිං'}
              </button>
              <button
                type="button"
                onClick={toggleLightDark}
                aria-label={isCurrentDark ? 'Switch to light theme' : 'Switch to dark theme'}
                className="inline-flex h-7 w-7 items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
              >
                {isCurrentDark ? <Sun className="h-3.5 w-3.5" /> : <MoonStar className="h-3.5 w-3.5" />}
              </button>
              <AccountBar
                lang={lang}
                profile={db.userProfile}
                level={headerStats.level}
                xp={headerStats.xp}
                streak={headerStats.streak}
                goalTitle={db.routineBlueprint?.goalTitle}
                isDark={isCurrentDark}
                soundMuted={Boolean(db.soundMuted)}
                onToggleLanguage={() => mutateDb((draft) => profile.toggleLanguage(draft))}
                onToggleTheme={toggleLightDark}
                onToggleMute={handleToggleGlobalMute}
                onUpdateProfile={handleUpdateUserProfile}
                onOpenSetup={() => setShowAcademicSetup(true)}
                onOpenSettings={openNormalSettings}
                settingsLabel={t('nav.settings')}
                setupIncomplete={!db.academicProfile?.setupCompleted}
                workspaceStatusText={workspaceStatusText}
              />
            </div>
          </div>
        </header>
      )}

      <div className={isMatteSidebar ? 'min-w-0 flex-1' : ''}>
      <AnimatePresence initial={false}>
        {bodyDoubling.pendingReconnectRoom && !bodyDoubling.inRoom && (
          <motion.div
            initial={appearance.animations === 'reduced' ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={appearance.animations === 'reduced' ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: appearance.animations === 'reduced' ? 0.01 : 0.16 }}
            className={`relative z-20 mx-auto pt-3 ${
              isSwissEditorial
                ? 'max-w-5xl px-6 sm:px-10'
                : isBentoTelemetry
                  ? 'max-w-7xl px-4 sm:px-6 lg:pl-24'
                  : 'max-w-7xl px-4 sm:px-6'
            }`}
          >
            <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs">
              <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
                <Users className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>
                  {lang === 'si' ? 'පෙර අධ්‍යයන කාමර සැසිය ' : 'Previous Study Room session '}
                  <span className="font-mono font-bold">
                    {bodyDoubling.pendingReconnectRoom.roomCode}
                  </span>
                  {lang === 'si' ? ' යළි සම්බන්ධ වීමට සූදානම්ය.' : ' is ready to rejoin.'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleOpenTool('body_doubling');
                    void bodyDoubling.rejoinSavedRoom();
                  }}
                  className="accent-btn rounded-lg px-3 py-1 font-semibold whitespace-nowrap"
                >
                  {lang === 'si'
                    ? `කාමරයට යළි එක්වන්න (${bodyDoubling.pendingReconnectRoom.roomCode})`
                    : `Reconnect to Study Room ${bodyDoubling.pendingReconnectRoom.roomCode}`}
                </button>
                <button
                  type="button"
                  onClick={bodyDoubling.dismissPendingReconnect}
                  aria-label={t('common.close')}
                  className="rounded-lg p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <main
        className={`relative z-10 mx-auto pb-6 ${
          isMatteSidebar
            ? 'max-w-7xl px-6 py-7 sm:px-8'
            : isSwissEditorial
              ? 'max-w-5xl px-6 py-8 sm:px-10'
              : isBentoTelemetry
                ? 'max-w-7xl px-4 py-6 sm:px-6 lg:pl-24'
                : 'max-w-7xl px-4 py-6 sm:px-6'
        }`}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={appearance.animations === 'reduced' ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={appearance.animations === 'reduced' ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: appearance.animations === 'reduced' ? 0.01 : 0.18 }}
          >
            {tab === 'planner' && (
              <PlannerView
                db={db}
                plan={plan}
                selectedDate={selectedDate}
                appearance={appearance}
                onSelectDate={(d) => {
                  setConfirmEndDay(false);
                  setSelectedDate(d);
                }}
            onSetTrack={(track: TrackType) =>
              mutateDb((draft, p) => planning.setTrack(draft, p, { date: selectedDate, track }))
            }
            onSetIntensity={(mode: IntensityMode) =>
              mutateDb((draft, p) => planning.setIntensity(draft, p, { date: selectedDate, mode }))
            }
            onSetFocus={(focusMode: FocusMode) =>
              mutateDb((draft, p) => planning.setFocus(draft, p, { date: selectedDate, focus: focusMode }))
            }
            onSetBreakLen={(min: number) =>
              mutateDb((draft, p) => planning.setBreakLen(draft, p, { date: selectedDate, min }))
            }
            onSetHardcoreHours={(hrs: number) =>
              mutateDb((draft, p) => planning.setHardcoreHours(draft, p, { date: selectedDate, hours: hrs }))
            }
            onTakeBreak={handleTakeBreak}
            onSkipBreak={(blockId: string) => {
              mutateDb((draft, p) =>
                planning.skipBreak(draft, p, { date: selectedDate, blockId })
              );
              showToast(
                lang === 'si'
                  ? 'විවේකය අවසන් — ඊළඟ සැසි ඉදිරියට ගෙන ආවා.'
                  : 'Break ended — next blocks pulled forward.'
              );
            }}
            onPackNow={handlePackNow}
            onResetDayPlan={() => {
              let futureCleared = 0;
              mutateDb((draft, p) => {
                futureCleared = planning.resetDayPlan(draft, p, { date: selectedDate }).futureCleared;
              });
              showToast(
                futureCleared > 0
                  ? lang === 'si'
                    ? `${selectedDate} සහ ඉදිරි සැලසුම් දින ${futureCleared} ක් යළි සකසන ලදී.`
                    : `Reset ${selectedDate} & ${futureCleared} future planned day(s) cleanly.`
                  : lang === 'si'
                    ? 'මුල් සැකිලි වේලාවන් ප්‍රතිසාධනය කළා.'
                    : 'Restored original template times.'
              );
            }}
            onRolloverOverflow={() => {
              let moved = 0;
              mutateDb((draft, p) => {
                moved = planning.rolloverOverflow(draft, p, { date: selectedDate });
              });
              showToast(
                moved > 0
                  ? lang === 'si'
                    ? `අතිරික්ත සැසි ${moved} ක් හෙටට ගෙන ගියා.`
                    : `Moved ${moved} overflow block${moved === 1 ? '' : 's'} to tomorrow.`
                  : lang === 'si'
                    ? 'ගෙන යාමට අතිරික්ත සැසි නොමැත.'
                    : 'No overflow blocks to move.'
              );
            }}
            onToggleSound={handleToggleGlobalMute}
            onBlockAction={handleBlockAction}
            onToggleUnitTheory={(unitId) =>
              mutateDb((draft) => curriculum.toggleTheoryUnit(draft, { unitId }))
            }
            onOpenUnitMarks={(unitId) => {
              const u = plan.units.find((x) => x.id === unitId);
              if (u) setMarksUnit(u);
            }}
            onUpdateDayLog={(patch) =>
              mutateDb((draft, p) => progress.updateDayLog(draft, p, { date: selectedDate, patch }))
            }
            onSyncPaperSectionToUnit={(section, unitId, year, got, total) => {
              mutateDb((draft, p) =>
                curriculum.syncPaperSectionToUnit(draft, { section, unitId, year, got, total }, p)
              );
              const u = plan.units.find((x) => x.id === unitId);
              playCompleteTone();
              showToast(
                lang === 'si'
                  ? `${u?.code || unitId} (${year}) සඳහා ලකුණු (${got}/${total}) සුරකින ලදී.`
                  : `Saved ${section.toUpperCase()} marks (${got}/${total}) to ${u?.code || unitId} (${year}).`
              );
            }}
            onDeleteCampaign={(cid) => {
              mutateDb((draft) => planning.deleteCampaign(draft, { campaignId: cid }));
              showToast(lang === 'si' ? 'විභාග වේග සැලසුම ඉවත් කළා.' : 'Cleared exam campaign badge.');
            }}
            onOpenAddModal={() => setShowAddModal(true)}
            onOpenSetupModal={() => setShowAcademicSetup(true)}
            onOpenWizard={(flow = 'choose', query) =>
              setWizardState({ open: true, flow, query })
            }
            onExportIcs={handleExportIcs}
            onReorderToSlot={handleReorderToSlot}
            onSetSleepCutoff={(min) =>
              mutateDb((draft, p) => planning.setSleepCutoff(draft, p, { date: selectedDate, min }))
            }
            onSetBlockDuration={(blockId, durMin) =>
              mutateDb((draft, p) =>
                planning.setBlockDuration(draft, p, { date: selectedDate, blockId, durMin })
              )
            }
            onUpdateCoachGoals={(args: {
              targetExamDate?: string;
              subjectTargetMarks?: Record<string, number>;
              runwayWeights?: Partial<RunwayWeights>;
              minSleepHours?: number;
              highYieldOnly?: boolean;
            }) => mutateDb((draft, p) => planning.updateCoachGoals(draft, p, args))}
            onAddStrengthTarget={(args: {
              name: string;
              unit: string;
              currentValue: number;
              targetValue: number;
              targetDate: string;
            }) => {
              mutateDb((draft, p) => planning.addStrengthTarget(draft, p, args));
              showToast(
                lang === 'si' ? `ශක්ති ඉලක්කය එක් කළා: ${args.name}` : `Added strength target: ${args.name}`
              );
            }}
            onLogStrengthProgress={(targetId: string, value: number) =>
              mutateDb((draft, p) => planning.logStrengthProgress(draft, p, { targetId, value }))
            }
            onDeleteStrengthTarget={(targetId: string) =>
              mutateDb((draft, p) => planning.deleteStrengthTarget(draft, p, { targetId }))
            }
            onLogSleepNight={(bedtimeMin: number, dayKey?: string) => {
              let msg = '';
              mutateDb((draft, p) => {
                const res = planning.logSleepNight(draft, p, { bedtimeMin, dayKey });
                msg = lang === 'si' ? res.replan?.reasonSi || '' : res.replan?.reasonEn || '';
              });
              if (msg) showToast(msg);
            }}
            onRunWeeklyReview={() => {
              let msg = '';
              mutateDb((draft, p) => {
                const rec = planning.runWeeklyReview(draft, p);
                msg = lang === 'si' ? rec?.reasonSi || '' : rec?.reasonEn || '';
              });
              showToast(
                msg || (lang === 'si' ? 'සතිපතා සමාලෝචනය සම්පූර්ණයි.' : 'Weekly review replan complete.')
              );
            }}
            onApplyFeasibilityFix={(opt: {
              action: FeasibilityOption['action'];
              suggestedDate?: string;
              extraDailyMin?: number;
            }) => {
              let msg = '';
              mutateDb((draft, p) => {
                const rec = planning.applyFeasibilityFix(draft, p, opt);
                msg = lang === 'si' ? rec?.reasonSi || '' : rec?.reasonEn || '';
              });
              if (msg) showToast(msg);
            }}
            onVerifyTheoryRetrieval={(blockId: string, response: string) => {
              let verified = false;
              let unlockedXp = 0;
              mutateDb((draft, p) => {
                const res = planning.verifyTheoryRetrieval(draft, p, { selectedDate, blockId, response });
                verified = res.ok;
                unlockedXp = res.unlockedXp;
              });
              if (verified) {
                playCompleteTone();
                showToast(
                  lang === 'si'
                    ? `මතක පරීක්ෂාව තහවුරුයි! +${unlockedXp} ප්‍රසාද ලකුණු හා සිද්ධාන්ත ඒකකය අගුළු හරින ලදී.`
                    : `Recall verified! Unlocked +${unlockedXp} bonus XP & marked theory covered.`
                );
              } else {
                showToast(
                  lang === 'si'
                    ? 'කරුණාකර සටහන් නොබලා අවම වශයෙන් අකුරු 8ක පිළිතුරක් ලියන්න.'
                    : 'Write at least 8 characters from memory without notes to verify recall.'
                );
              }
              return verified;
            }}
            onClaimRecoveryQuest={(questId: RecoveryQuestId) => {
              let recovered = 0;
              mutateDb((draft, p) => {
                const res = planning.claimRecoveryQuest(draft, p, { questId });
                recovered = res.xpRecovered;
              });
              if (recovered > 0) {
                playCompleteTone();
                showToast(
                  lang === 'si'
                    ? `ප්‍රතිසාධන මෙහෙයුම සම්පූර්ණයි: දඩ ලකුණු +${recovered} ක් ඉවත් කළා!`
                    : `Recovery Quest claimed: +${recovered} XP penalty relief applied!`
                );
              }
            }}
            onUndoCoachReplan={() => {
              let reverted = false;
              mutateDb((draft) => {
                reverted = planning.undoCoachReplan(draft).ok;
              });
              if (reverted) {
                showToast(lang === 'si' ? 'පෙර සැලසුම ප්‍රතිසාධනය කළා.' : 'Reverted to pre-replan schedule.');
              }
            }}
          />
        )}

        {tab === 'syllabus' && (
          <SyllabusView
            db={db}
            plan={plan}
            onToggleTheory={(unitId) =>
              mutateDb((draft) => curriculum.toggleTheoryUnit(draft, { unitId }))
            }
            onToggleLessonCheck={(unitId, level) =>
              mutateDb((draft) => curriculum.toggleLessonCheck(draft, { unitId, level }))
            }
            onToggleEssayUnit={(unitId) =>
              mutateDb((draft) => curriculum.toggleEssayUnit(draft, { unitId }))
            }
            onOpenMarksModal={(u) => setMarksUnit(u)}
            onUpdatePaperYears={handleUpdatePaperYears}
            onOpenSetupModal={() => setShowAcademicSetup(true)}
          />
        )}

        {tab === 'progress' && (
          <ProgressView
            db={db}
            plan={plan}
            animations={appearance.animations}
            onJumpToDate={(dk) => {
              setSelectedDate(dk);
              navigateTab('planner');
            }}
            onImportJson={async (imported) => {
              await handleImportSeparateFile('data', imported);
            }}
            onImportError={(msg) => showToast(msg)}
            onResetSeed={handleResetSeed}
            onAddPaperClass={(group: Omit<PaperClassGroup, 'id' | 'entries'>) => {
              mutateDb((draft) => progress.addPaperClass(draft, { group }));
              showToast(
                lang === 'si'
                  ? `ප්‍රශ්න පත්‍ර පන්තිය එක් කළා: ${group.name}`
                  : `Added paper class: ${group.name}`
              );
            }}
            onDeletePaperClass={(classId: string) => {
              mutateDb((draft) => progress.deletePaperClass(draft, { classId }));
              showToast(lang === 'si' ? 'ප්‍රශ්න පත්‍ර පන්තිය ඉවත් කළා.' : 'Removed paper class.');
            }}
            onAddPaperClassEntry={(classId: string, entry: Omit<PaperClassEntry, 'id'>) => {
              mutateDb((draft, p) => progress.addPaperClassEntry(draft, { classId, entry }, p));
              playCompleteTone();
              showToast(
                lang === 'si'
                  ? `${entry.paperName} සටහන් කළා (${entry.got}/${entry.total}).`
                  : `Logged ${entry.paperName} (${entry.got}/${entry.total}).`
              );
            }}
            onDeletePaperClassEntry={(classId: string, entryId: string) => {
              mutateDb((draft) => progress.deletePaperClassEntry(draft, { classId, entryId }));
              showToast(lang === 'si' ? 'ප්‍රශ්න පත්‍ර සටහන ඉවත් කළා.' : 'Removed paper entry.');
            }}
            onUpdateTermTest={(term: 1 | 2 | 3 | 4 | 5 | 6, patch: Partial<TermTestRecord>) =>
              mutateDb((draft, p) => progress.updateTermTest(draft, { term, patch }, p))
            }
            onUpdatePaperYears={handleUpdatePaperYears}
            onAddWeightLog={(date, kg) => {
              mutateDb((draft) => progress.addWeightLog(draft, { date, kg }));
              showToast(
                lang === 'si'
                  ? `බර (${kg}kg) සුරකින ලදී.`
                  : `Logged weight (${kg}kg) for ${date}.`
              );
            }}
          />
        )}

        {tab === 'tools' && (
          <ToolsView
            db={db}
            plan={plan}
            selectedDate={selectedDate}
            globalMuted={Boolean(db.soundMuted)}
            wakeful={wakeful}
            audioTools={audioTools}
            bodyDoubling={bodyDoubling}
            leaderboard={leaderboard}
            cognitiveState={cognitiveState}
            animations={appearance.animations}
            requestedToolId={requestedToolId}
            onClearRequestedTool={() => setRequestedToolId(null)}
            onActiveToolChange={(tid) => setActiveToolIdRoute(tid)}
            mutateDb={mutateDb}
            showToast={showToast}
            onQuickAddStudyBlock={handleQuickAddStudyBlock}
            onTakeBreak={handleTakeBreak}
            onRunPreset={handleRunSessionPreset}
            onUndoAutoPilot={handleUndoAutoPilot}
            paperHubGuardActive={paperHubGuard.active}
            onSetPaperHubGuardActive={handleSetPaperHubGuardActive}
            activePaperBlock={activePaperBlock}
            onStartPaperHubSession={handleStartPaperHubSession}
            onPausePaperHubSession={handlePausePaperHubSession}
            onDonePaperHubSession={handleDonePaperHubSession}
            onOpenExperimentalSettings={openExperimentalSettings}
            requestedDictionaryWord={requestedDictionaryWord}
            onClearRequestedDictionaryWord={() => setRequestedDictionaryWord(null)}
            onLookupDictionaryWord={handleOpenDictionaryWord}
          />
        )}

          </motion.div>
        </AnimatePresence>
      </main>

      <footer
        className={`relative z-10 mx-auto print:hidden ${
          dockCfg.enabled !== false ? 'pb-24' : 'pb-10'
        } ${
          isMatteSidebar
            ? 'max-w-7xl px-6 sm:px-8'
            : isSwissEditorial
              ? 'max-w-5xl px-6 sm:px-10'
              : isBentoTelemetry
                ? 'max-w-7xl px-4 sm:px-6 lg:pl-24'
                : 'max-w-7xl px-4 sm:px-6'
        }`}
      >
        <div
          className={`flex flex-wrap items-center justify-center gap-1.5 border-t pt-5 text-xs ${
            isSwissEditorial
              ? 'border-slate-900/15 text-slate-600 dark:border-white/15 dark:text-zinc-400'
              : 'border-slate-900/[0.08] text-slate-500 dark:border-white/[0.08] dark:text-zinc-400'
          }`}
        >
          <span>Created by</span>
          <a
            href="https://github.com/archaryblade/Tantra"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-slate-800 underline decoration-slate-400/50 underline-offset-4 transition-colors hover:text-[var(--accent-primary)] hover:decoration-[var(--accent-primary)] dark:text-zinc-200"
          >
            archaryblade
          </a>
        </div>
      </footer>
      </div>

      {/* Persistent hidden video element so Wakeful monitoring survives tab switches */}
      <video
        ref={wakeful.videoRef}
        playsInline
        muted
        className="pointer-events-none fixed h-px w-px opacity-0"
        aria-hidden="true"
      />

      {/* Persistent hidden audio elements so Study Room peer audio survives tab & tool switches */}
      {bodyDoubling.inRoom &&
        bodyDoubling.peers.map((peer) =>
          peer.remoteStream ? (
            <StudyRoomRemotePeerAudio
              key={peer.peerId}
              stream={peer.remoteStream}
              muted={Boolean(db.soundMuted || bodyDoubling.remoteMuted)}
            />
          ) : null
        )}

      {/* Global Wakeful Sleep Alert Banner */}
      {wakeful.alerting && (
        <div
          role="alert"
          className="fixed inset-x-0 top-16 z-40 mx-auto max-w-2xl px-4"
        >
          <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-rose-500 bg-rose-950/90 px-4 py-3 text-white shadow-2xl">
            <div className="flex items-center gap-2.5 text-xs font-semibold">
              <Eye className="h-4 w-4 text-rose-400 animate-pulse shrink-0" />
              <span>
                {lang === 'si' ? 'අවදි වන්න — ' : 'WAKE UP — '}
                {wakeful.alertReason || t('sleep.statusAlert')}
              </span>
            </div>
            <div className="row-wrap">
              <button
                type="button"
                onClick={wakeful.silenceAlarm}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
              >
                <VolumeX className="h-3.5 w-3.5" />
                {t('sleep.silenceAlarm')}
              </button>
              {wakeful.activeAlertId && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      wakeful.activeAlertId && wakeful.rateAlert(wakeful.activeAlertId, 1)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-white/20"
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    {lang === 'si' ? 'නිවැරදියි' : 'Correct'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      wakeful.activeAlertId && wakeful.rateAlert(wakeful.activeAlertId, -1)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-white/20"
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                    {lang === 'si' ? 'වැරදි සංඥාවක්' : 'False alarm'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {showSettings && (
          <SettingsDrawer
            appearance={appearance}
            db={db}
            plan={plan}
            syllabusRaw={planMeta.syllabusRaw}
            hasCustomPlan={planMeta.hasCustomPlan}
            hasCustomSyllabus={planMeta.hasCustomSyllabus}
            hasUnsavedChanges={hasUnsavedChanges}
            isSavingWorkspace={isManualSaving}
            onToggleAutosave={handleToggleAutosave}
            onToggleExperimentalFeatures={handleToggleExperimentalFeatures}
            onTriggerDoomEasterEgg={handleTriggerDoomEasterEgg}
            blockEscapeClose={showDoomEasterEgg}
            onSaveWorkspaceNow={handleSaveWorkspaceNow}
            onImportSeparateFile={handleImportSeparateFile}
            onUpdateAppearance={(patch) =>
              mutateDb((draft) => profile.updateAppearance(draft, { patch }))
            }
            onResetAppearance={() => {
              mutateDb((draft) => profile.resetAppearance(draft));
              showToast(
                lang === 'si'
                  ? 'පෙනුම Tantra Nous මුල් සැකසුම් වෙත යළි සකසන ලදී.'
                  : 'Reset UI appearance to Tantra Nous defaults.'
              );
            }}
            onResetLogs={handleResetLogs}
            onResetPlans={handleResetPlans}
            onResetSeed={handleResetSeed}
            onUpdateWorkspaceDefaults={(patch) => {
              if (patch.soundMuted !== undefined) {
                applyGlobalMuteState(Boolean(patch.soundMuted));
              }
              mutateDb((draft, p) =>
                profile.updateWorkspaceDefaults(draft, p, { date: selectedDate, patch })
              );
            }}
            onUpdateUserProfile={(profilePatch) => {
              mutateDb((draft) => profile.updateUserProfile(draft, { profile: profilePatch }));
              if (profilePatch?.displayName) {
                bodyDoubling.setDefaultProfileName?.(profilePatch.displayName);
              }
              showToast(
                profilePatch
                  ? lang === 'si' ? 'පෞද්ගලික පැතිකඩ යාවත්කාලීන කළා.' : 'Updated personal profile.'
                  : lang === 'si' ? 'පෞද්ගලික පැතිකඩ මකා දැමුවා.' : 'Cleared personal profile.'
              );
            }}
            onReplayTour={() => setShowFeatureTour(true)}
            onOpenSetupModal={() => setShowAcademicSetup(true)}
            initialSection={settingsInitialSection}
            highlightExperimentalNonce={highlightExperimentalNonce}
            onClose={() => {
              setShowSettings(false);
              setSettingsInitialSection(undefined);
            }}
          />
        )}
      </AnimatePresence>

      <DoomEasterEggModal
        open={showDoomEasterEgg}
        displayName={db.userProfile?.displayName}
        storageMode={storageMode}
        onPersistSeen={handleDoomEasterEggSeen}
        onClose={() => setShowDoomEasterEgg(false)}
      />

      {showAcademicSetup && (
        <AcademicSetupModal
          initialProfile={db.academicProfile}
          initialBlueprint={db.routineBlueprint}
          initialSleepCutoffMin={db.sleepCutoffMin ?? 1380}
          initialAutosaveEnabled={db.autosaveEnabled}
          canClose={true}
          hasCustomPlan={planMeta.hasCustomPlan}
          hasCustomSyllabus={planMeta.hasCustomSyllabus}
          onImportFiles={handleImportFilesBundle}
          onSave={(profileArg, sleepCutoffMin, routineBlueprint, autosaveEnabled) => {
            const shouldOfferTour = !db.tourCompleted;
            const resolvedPlan = resolveBuiltinPlanForProfile({
              academicProfile: profileArg,
              currentPlan: planRef.current || plan,
              hasCustomPlan: planMeta.hasCustomPlan,
              hasCustomSyllabus: planMeta.hasCustomSyllabus,
            });
            planRef.current = resolvedPlan;
            setPlan(resolvedPlan);
            const setupArgs = { date: selectedDate, profile: profileArg, sleepCutoffMin, routineBlueprint, autosaveEnabled };
            mutateDb((draft, p) => {
              profile.saveAcademicSetup(draft, p, setupArgs);
              if (profileArg.syllabusChoice && !planMeta.hasCustomSyllabus) {
                const reconciled = reconcileWorkspaceForSyllabusUpdate(
                  draft,
                  p,
                  profileArg.syllabusChoice
                );
                Object.assign(draft, reconciled);
              }
            });
            if (!autosaveEnabled) {
              clearLocalAutosaveBackup();
            }
            setShowAcademicSetup(false);
            if (shouldOfferTour) {
              setShowFeatureTour(true);
            }
            const subjNames = profileArg.subjects
              .slice(0, 4)
              .map((s) => getSubjectDisplayName(s, db || undefined));
            showToast(
              lang === 'si'
                ? `සැලසුම සෑදුවා: ${profileArg.streamOrProgram || 'පෞද්ගලික සැලසුම'} (${subjNames.join(', ')})${autosaveEnabled ? '' : ' · ස්වයං-සුරැකුම අක්‍රීයයි'}.`
                : `Plan generated: ${profileArg.streamOrProgram || 'Personal Plan'} (${subjNames.join(', ')})${autosaveEnabled ? '' : ' · Manual save mode'}.`
            );
          }}
          onClose={() => setShowAcademicSetup(false)}
        />
      )}

      <AnimatePresence>
        {showFeatureTour && (
          <FeatureTourModal
            animations={appearance.animations}
            onNavigateTab={(nextTab) => navigateTab(nextTab)}
            onComplete={() => {
              setShowFeatureTour(false);
              mutateDb((draft) => profile.completeTour(draft));
            }}
          />
        )}
      </AnimatePresence>

      {wizardState.open && (
        <GuidedTaskWizard
          db={db}
          plan={plan}
          selectedDate={selectedDate}
          initialFlow={wizardState.flow}
          initialQuery={wizardState.query}
          onApply={handleApplyWizardActions}
          onOpenExamForm={() => setShowExamModal(true)}
          onClose={() => setWizardState({ open: false, flow: 'choose' })}
        />
      )}

      {showExamModal && (
        <ExamPrepModal
          db={db}
          plan={plan}
          onBuild={handleBuildExamPrep}
          onClose={() => setShowExamModal(false)}
        />
      )}

      {showAddModal && (
        <AddBlockModal
          db={db}
          plan={plan}
          selectedDate={selectedDate}
          onAdd={({ title, cat, unit, customSubject, durMin, startStr, pin, ifCue }) => {
            let addedStart = 0;
            const customArgs = { date: selectedDate, title, cat: cat as CategoryId, unit, customSubject, durMin, startStr, pin, ifCue };
            mutateDb((draft, p) => { addedStart = planning.addCustomBlock(draft, p, customArgs).start; });
            showToast(
              lang === 'si'
                ? `"${title}" එක් කළා (${formatMin12(addedStart, lang)}).`
                : `Added "${title}" (${formatMin12(addedStart, lang)}).`
            );
          }}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {marksUnit && (
        <UnitMarksModal
          unit={marksUnit}
          db={db}
          onSaveYear={(unitId, year, entry: UnitMarkYear) => {
            mutateDb((draft, p) => curriculum.saveUnitMarksYear(draft, { unitId, year, entry }, p));
            showToast(
              lang === 'si'
                ? `${marksUnit.code} සඳහා ${year} ලකුණු සුරැකිණි.`
                : `Saved ${year} marks for ${marksUnit.code}.`
            );
          }}
          onDeleteYear={(unitId, year) =>
            mutateDb((draft) => curriculum.deleteUnitMarksYear(draft, { unitId, year }))
          }
          onClose={() => setMarksUnit(null)}
        />
      )}

      <FloatingTimer
        runningBlock={runningBlock}
        pausedBlock={pausedBlock}
        activeBreakBlock={activeBreakAnchor}
        isPaperRunning={isPaperRunning}
        onAction={(id, act) => handleBlockAction(id, act)}
        onSkipBreak={(blockId) => {
          mutateDb((draft, p) =>
            planning.skipBreak(draft, p, { date: todayKeyNow, blockId, searchAcrossDays: true })
          );
          showToast(
            lang === 'si'
              ? 'විවේකය අවසන් — ඊළඟ සැසි ඉදිරියට ගෙන ආවා.'
              : 'Break ended — next blocks pulled forward.'
          );
        }}
        onExtendBreak={(blockId, extraMin) => {
          let extended = false;
          const extendArgs = { blockId, extraMin, fallbackNowMin: nowMinToday };
          mutateDb((draft, p) => { extended = planning.extendBreak(draft, p, extendArgs); });
          if (extended) {
            showToast(
              lang === 'si'
                ? `විවේකය මිනිත්තු +${extraMin} කින් දීර්ඝ කළා.`
                : `Extended break by +${extraMin}m.`
            );
          }
        }}
        onOpenFocusOverlay={() => setShowFocusOverlay(true)}
      />

      <MiniTimerDock
        audioTools={audioTools}
        bodyDoubling={bodyDoubling}
        wakeful={wakeful}
        onOpenTool={handleOpenTool}
      />

      {showFloatingDock && (
        <div
          aria-label={lang === 'si' ? 'ඉක්මන් ඩොක් තීරුව' : 'Quick Dock'}
          className={`pointer-events-none fixed inset-x-0 bottom-3 z-30 flex justify-center px-3 print:hidden ${
            isMatteSidebar
              ? appSidebarCollapsed
                ? 'md:left-14'
                : 'md:left-56'
              : isBentoTelemetry
                ? 'lg:left-20'
                : ''
          }`}
        >
          <div
            onMouseEnter={() => setDockHovered(true)}
            onMouseLeave={() => setDockHovered(false)}
            onFocus={() => setDockHovered(true)}
            onBlur={() => setDockHovered(false)}
            className={`pointer-events-auto max-w-full transition-all duration-200 ${
              dockCfg.autoHide && !dockHovered
                ? 'translate-y-[calc(100%-8px)] opacity-45 hover:translate-y-0 hover:opacity-100'
                : 'translate-y-0 opacity-100'
            }`}
          >
            <Dock
              className="max-w-full"
              iconSize={dockCfg.iconSize}
              iconMagnification={dockCfg.magnification}
            >
              {dockCfg.showViews !== false && (
                <>
                  <DockIcon
                    title={t('nav.planner')}
                    active={tab === 'planner'}
                    onClick={() => navigateTab('planner')}
                  >
                    <CalendarDays className="h-[18px] w-[18px] stroke-[1.75]" />
                  </DockIcon>
                  <DockIcon
                    title={t('nav.syllabus')}
                    active={tab === 'syllabus'}
                    onClick={() => navigateTab('syllabus')}
                  >
                    <BookOpen className="h-[18px] w-[18px] stroke-[1.75]" />
                  </DockIcon>
                  <DockIcon
                    title={t('nav.progress')}
                    active={tab === 'progress'}
                    onClick={() => navigateTab('progress')}
                  >
                    <BarChart3 className="h-[18px] w-[18px] stroke-[1.75]" />
                  </DockIcon>
                  <DockIcon
                    title={t('nav.tools')}
                    active={tab === 'tools' && !activeToolIdRoute}
                    statusDot={isAnyToolLive ? (wakeful.alerting ? 'rose' : 'emerald') : null}
                    onClick={() =>
                      navigateTab((cur) => (cur === 'tools' ? prevNonToolsTabRef.current : 'tools'))
                    }
                  >
                    <Wrench className="h-[18px] w-[18px] stroke-[1.75]" />
                  </DockIcon>
                  {dockVisibleTools.length > 0 && (
                    <div
                      className="mx-1 h-6 w-px shrink-0 self-center bg-slate-900/15 dark:bg-white/15"
                      aria-hidden="true"
                    />
                  )}
                </>
              )}

              {dockVisibleTools.map((plugin) => {
                const ToolIcon = plugin.icon;
                const titleKey = `tool.${plugin.id}.title` as I18nKey;
                const translated = t(titleKey);
                const label = translated === String(titleKey) ? plugin.shortName : translated;
                const isToolActive = tab === 'tools' && activeToolIdRoute === plugin.id;
                const statusDot: 'emerald' | 'rose' | 'amber' | null =
                  plugin.id === 'sleep_detector' && wakeful.watching
                    ? wakeful.alerting
                      ? 'rose'
                      : 'emerald'
                    : plugin.id === 'ambient_mixer' &&
                        (audioTools.hasAmbientPlaying || audioTools.chimeActive)
                      ? 'emerald'
                      : plugin.id === 'body_doubling' && bodyDoubling.inRoom
                        ? 'emerald'
                        : plugin.id === 'paper_hub' &&
                            (paperHubGuard.active || activePaperBlock?.status === 'running')
                          ? 'amber'
                          : null;
                return (
                  <DockIcon
                    key={plugin.id}
                    title={label}
                    active={isToolActive}
                    statusDot={statusDot}
                    onClick={() => handleOpenTool(plugin.id)}
                  >
                    <ToolIcon className="h-[18px] w-[18px] stroke-[1.75]" />
                  </DockIcon>
                );
              })}

              <div
                className="mx-1 h-6 w-px shrink-0 self-center bg-slate-900/15 dark:bg-white/15"
                aria-hidden="true"
              />
              <DockIcon
                title={`${t('nav.command')} (⌘K)`}
                active={showCommandPalette}
                onClick={() => setShowCommandPalette(true)}
              >
                <Search className="h-[18px] w-[18px] stroke-[1.75]" />
              </DockIcon>
              <DockIcon
                title={t('nav.settings')}
                active={showSettings}
                onClick={openNormalSettings}
              >
                <Settings className="h-[18px] w-[18px] stroke-[1.75]" />
              </DockIcon>
            </Dock>
          </div>
        </div>
      )}

      {showFocusOverlay && (
        <FocusOverlay
          block={runningBlock || pausedBlock}
          isPaper={Boolean(
            (runningBlock || pausedBlock) &&
              plan &&
              isPaperBlock((runningBlock || pausedBlock)!, plan)
          )}
          onAction={(id, act) => handleBlockAction(id, act)}
          onClose={() => setShowFocusOverlay(false)}
        />
      )}

      {showCommandPalette && (
        <CommandPaletteModal
          db={db}
          isDark={isCurrentDark}
          onClose={() => setShowCommandPalette(false)}
          onNavigateTab={(nextTab) => navigateTab(nextTab)}
          onOpenTool={handleOpenTool}
          onRunPreset={handleRunSessionPreset}
          onOpenWizard={() => setWizardState({ open: true, flow: 'choose' })}
          onOpenAddBlock={() => setShowAddModal(true)}
          onTakeBreak={handleTakeBreak}
          onPackNow={handlePackNow}
          onToggleTheme={toggleLightDark}
          onOpenSetup={() => setShowAcademicSetup(true)}
          onOpenSettings={openNormalSettings}
          onExportIcs={handleExportIcs}
        />
      )}

      {appearance.showScrollTopButton !== false &&
        showScrollTop &&
        !showFocusOverlay &&
        !showSettings &&
        !showAcademicSetup &&
        !showCommandPalette && (
          <button
            type="button"
            data-testid="btn-scroll-top"
            onClick={() => {
              const behavior: ScrollBehavior =
                appearance.animations === 'reduced' || appearance.scrollBehavior === 'instant'
                  ? 'auto'
                  : 'smooth';
              window.scrollTo({ top: 0, behavior });
            }}
            title={lang === 'si' ? 'ඉහළට යන්න' : 'Scroll to top'}
            aria-label={lang === 'si' ? 'ඉහළට යන්න' : 'Scroll to top'}
            className="glass-panel fixed right-4 bottom-20 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-slate-300/60 text-slate-700 shadow-lg transition-transform hover:scale-105 hover:brightness-110 dark:border-white/15 dark:text-slate-100 sm:right-6 print:hidden"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        )}

      <Toaster
        theme={isCurrentDark ? 'dark' : 'light'}
        position="bottom-center"
        toastOptions={{
          unstyled: true,
          classNames: {
            toast: 'flex w-auto justify-center !bg-transparent !border-0 !shadow-none !p-0',
          },
        }}
      />

      <CursorOverlay
        cursorStyle={appearance.cursorStyle || (appearance.snapCursor?.enabled ? 'snap' : 'system')}
        snapConfig={appearance.snapCursor}
        reducedMotion={appearance.animations === 'reduced'}
      />
    </div>
    </ClickSpark>
    </MotionConfig>
    </I18nContext.Provider>
  );
}
