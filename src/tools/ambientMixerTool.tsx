import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Bird,
  BookmarkPlus,
  BookOpen,
  Bug,
  Check,
  Clock,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  Coffee,
  Copy,
  Download,
  Droplets,
  Fan,
  FileText,
  Flame,
  FlaskConical,
  Headphones,
  Heart,
  Keyboard,
  ListTodo,
  Lock,
  Moon,
  Music2,
  Pause,
  Plane,
  Play,
  Plus,
  Power,
  Radio,
  RotateCcw,
  Search,
  Share2,
  Shuffle,
  Sparkles,
  Timer,
  Train,
  Trash2,
  Trees,
  Unlock,
  Upload,
  Volume2,
  Waves,
  Wind,
} from 'lucide-react';
import { focus } from '../commands/index.ts';
import { motion } from 'motion/react';
import { AnimatedCircularProgressBar } from '../components/magicui.tsx';
import { AppSelect } from '../components/ui.tsx';
import { fmtMinSec } from '../lib/format.ts';
import { clamp } from '../lib/math.ts';
import { readJSON, readSessionJSON, writeJSON, writeSessionJSON } from '../lib/safeStorage.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { computeBehavioralAnalytics } from '../lib/studyEngine.ts';
import {
  BINAURAL_PRESETS,
  MOODIST_CATEGORIES,
  MOODIST_SOUNDS,
  computeSleepFadeMultiplier,
  type MoodistCategoryId,
  type MoodistSoundId,
} from '../hooks/useStudyAudioTools.ts';
import { getSpringForLevel } from '../lib/themes.ts';
import {
  CURATED_STUDY_MUSIC_TRACKS,
  parseYouTubeInput,
} from '../lib/youtube.ts';
import type { NOf1Trial } from '../types.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';


const SOUND_ICONS: Record<MoodistSoundId, React.ComponentType<{ className?: string }>> = {
  rain: CloudDrizzle,
  heavy_rain: CloudRain,
  thunder: CloudLightning,
  wind: Wind,
  forest: Trees,
  fireplace: Flame,
  river: Droplets,
  waves: Waves,
  underwater: Droplets,
  cafe: Coffee,
  library: BookOpen,
  keyboard: Keyboard,
  clock: Clock,
  train: Train,
  airplane: Plane,
  fan: Fan,
  crickets: Bug,
  birds: Bird,
  frogs: Bug,
  white_noise: Radio,
  pink_noise: Radio,
  brown_noise: Radio,
  wind_chimes: Bell,
  singing_bowl: Sparkles,
};

interface CustomMixPreset {
  id: string;
  name: string;
  volumes: Partial<Record<MoodistSoundId, number>>;
}

interface MoodistTodoItem {
  id: string;
  text: string;
  done: boolean;
}

const FAVS_STORAGE_KEY = 'tantra_moodist_favorites_v1';
const PRESETS_STORAGE_KEY = 'tantra_moodist_presets_v1';
const NOTEPAD_STORAGE_KEY = 'tantra_moodist_notepad_v1';
const TODOS_STORAGE_KEY = 'tantra_moodist_todos_v1';

type StudioTab = 'mixer' | 'breathing' | 'timers' | 'notes';
type CategoryFilter = MoodistCategoryId | 'all' | 'favorites';

interface BreathingPattern {
  id: string;
  label: string;
  labelSi: string;
  sub: string;
  inhale: number;
  hold1: number;
  exhale: number;
  hold2: number;
}

const BREATHING_PATTERNS: BreathingPattern[] = [
  {
    id: 'box',
    label: 'Box Breathing',
    labelSi: 'පෙට්ටි හුස්ම (4-4-4-4)',
    sub: '4s · 4s · 4s · 4s',
    inhale: 4,
    hold1: 4,
    exhale: 4,
    hold2: 4,
  },
  {
    id: 'relax',
    label: '4-7-8 Calm',
    labelSi: 'සන්සුන් (4-7-8)',
    sub: '4s · 7s · 8s',
    inhale: 4,
    hold1: 7,
    exhale: 8,
    hold2: 0,
  },
  {
    id: 'energize',
    label: 'Focus Reset',
    labelSi: 'අවධාන ප්‍රබෝධය (4-2-4)',
    sub: '4s · 2s · 4s',
    inhale: 4,
    hold1: 2,
    exhale: 4,
    hold2: 0,
  },
  {
    id: 'coherent',
    label: 'Coherent Balance',
    labelSi: 'සමබර හුස්ම (5-5)',
    sub: '5s · 5s',
    inhale: 5,
    hold1: 0,
    exhale: 5,
    hold2: 0,
  },
];

const BUILT_IN_RECIPES: Array<{
  id: string;
  label: string;
  labelSi: string;
  mix: Partial<Record<MoodistSoundId, number>>;
}> = [
  {
    id: 'deep_rain',
    label: 'Deep Focus Rain',
    labelSi: 'වැසි අධ්‍යයනය',
    mix: { rain: 55, brown_noise: 25, fireplace: 20 },
  },
  {
    id: 'library_cafe',
    label: 'Library & Keys',
    labelSi: 'පුස්තකාල හා කැෆේ',
    mix: { library: 45, cafe: 25, keyboard: 30 },
  },
  {
    id: 'storm_cabin',
    label: 'Storm Cabin',
    labelSi: 'වැසි කුණාටු කුටිය',
    mix: { heavy_rain: 50, thunder: 35, fireplace: 45 },
  },
  {
    id: 'calm_tide',
    label: 'Ocean & Wind',
    labelSi: 'සාගර හා සුළඟ',
    mix: { waves: 60, wind: 25, pink_noise: 20 },
  },
  {
    id: 'night_express',
    label: 'Night Train',
    labelSi: 'රාත්‍රී දුම්රිය',
    mix: { train: 55, rain: 30, brown_noise: 20 },
  },
];

const AmbientMixerPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const { audioTools, animations } = ctx;
  const springTransition = getSpringForLevel(animations);
  const isReduced = animations === 'reduced';
  const fadeMult =
    audioTools.sleepTimerTotalMin > 0
      ? computeSleepFadeMultiplier(
          audioTools.sleepTimerRemainingSec,
          audioTools.sleepTimerTotalMin * 60
        )
      : 1;

  const analytics = useMemo(
    () => computeBehavioralAnalytics(ctx.db, ctx.plan),
    [ctx.db, ctx.plan]
  );

  // Studio Tab State (persisted for current session)
  const initialStudioUi = useMemo(
    () =>
      readSessionJSON<{ studioTab?: StudioTab; categoryFilter?: CategoryFilter }>(
        'tantra_ambient_studio_ui_v1',
        {}
      ),
    []
  );
  const [studioTab, setStudioTab] = useState<StudioTab>(() =>
    initialStudioUi.studioTab === 'breathing' ||
    initialStudioUi.studioTab === 'timers' ||
    initialStudioUi.studioTab === 'notes'
      ? initialStudioUi.studioTab
      : 'mixer'
  );
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>(
    () => initialStudioUi.categoryFilter || 'all'
  );
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    writeSessionJSON('tantra_ambient_studio_ui_v1', { studioTab, categoryFilter });
  }, [studioTab, categoryFilter]);

  // Persisted Favorites, Presets, Notepad, To-Do
  const [favorites, setFavorites] = useState<MoodistSoundId[]>(() =>
    readJSON<MoodistSoundId[]>(FAVS_STORAGE_KEY, ['rain', 'cafe', 'brown_noise'])
  );
  const [customPresets, setCustomPresets] = useState<CustomMixPreset[]>(() =>
    readJSON<CustomMixPreset[]>(PRESETS_STORAGE_KEY, [])
  );
  const [newPresetName, setNewPresetName] = useState('');
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [showImportShare, setShowImportShare] = useState(false);
  const [mixImportCode, setMixImportCode] = useState('');

  const [notepadText, setNotepadText] = useState<string>(() =>
    typeof window !== 'undefined' ? window.localStorage.getItem(NOTEPAD_STORAGE_KEY) || '' : ''
  );
  const [todos, setTodos] = useState<MoodistTodoItem[]>(() =>
    readJSON<MoodistTodoItem[]>(TODOS_STORAGE_KEY, [])
  );
  const [newTodoText, setNewTodoText] = useState('');

  // Breathing Exercise State
  const [breathPatternId, setBreathPatternId] = useState<string>('box');
  const [breathRunning, setBreathRunning] = useState(false);
  const [breathElapsedSec, setBreathElapsedSec] = useState(0);

  // Moodist Pomodoro State
  const [pomoMode, setPomoMode] = useState<'focus' | 'short' | 'long'>('focus');
  const [pomoFocusMin, setPomoFocusMin] = useState(25);
  const [pomoShortMin, setPomoShortMin] = useState(5);
  const [pomoLongMin, setPomoLongMin] = useState(15);
  const [pomoSecLeft, setPomoSecLeft] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);
  const [pomoSessionsDone, setPomoSessionsDone] = useState(0);
  const [rewardUrlDraft, setRewardUrlDraft] = useState(audioTools.rewardYtInput);
  const parsedRewardYt = useMemo(
    () => parseYouTubeInput(audioTools.rewardYtInput),
    [audioTools.rewardYtInput]
  );
  const bundleUnlocked = !audioTools.temptationBundlingEnabled || Boolean(ctx.temptationBundleActive || audioTools.temptationBundleUnlocked);

  // N-of-1 Self-Experiment State
  const trials = ctx.db.nOf1Trials || [];
  const [trialArm, setTrialArm] = useState<'binaural_40hz' | 'control'>(() =>
    trials.length % 2 === 0 ? 'binaural_40hz' : 'control'
  );
  const [trialScore, setTrialScore] = useState(80);
  const [trialNote, setTrialNote] = useState('');

  useEffect(() => {
    writeJSON(FAVS_STORAGE_KEY, favorites);
  }, [favorites]);

  useEffect(() => {
    writeJSON(PRESETS_STORAGE_KEY, customPresets);
  }, [customPresets]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(NOTEPAD_STORAGE_KEY, notepadText);
      } catch {
        // ignore
      }
    }
  }, [notepadText]);

  useEffect(() => {
    writeJSON(TODOS_STORAGE_KEY, todos);
  }, [todos]);

  // Breathing timer tick
  useEffect(() => {
    if (!breathRunning) return;
    const id = window.setInterval(() => {
      setBreathElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [breathRunning]);

  // Pomodoro tick
  useEffect(() => {
    if (!pomoRunning) return;
    const id = window.setInterval(() => {
      setPomoSecLeft((prev) => {
        if (prev <= 1) {
          setPomoRunning(false);
          audioTools.playChimeBell();
          if (pomoMode === 'focus') {
            setPomoSessionsDone((c) => c + 1);
            ctx.showToast(isSi ? 'පොමොඩෝරෝ අවධාන වටය අවසන්!' : 'Focus pomodoro finished!');
          } else {
            ctx.showToast(isSi ? 'විවේක කාලය අවසන්!' : 'Break timer finished!');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomoRunning, pomoMode, audioTools, ctx, isSi]);

  const activePattern =
    BREATHING_PATTERNS.find((p) => p.id === breathPatternId) || BREATHING_PATTERNS[0];

  const breathState = useMemo(() => {
    const cycleTotal =
      activePattern.inhale + activePattern.hold1 + activePattern.exhale + activePattern.hold2;
    const pos = cycleTotal > 0 ? breathElapsedSec % cycleTotal : 0;
    const cyclesDone = cycleTotal > 0 ? Math.floor(breathElapsedSec / cycleTotal) : 0;
    if (pos < activePattern.inhale) {
      return {
        phase: 'inhale' as const,
        label: isSi ? 'හුස්ම ගන්න' : 'Inhale',
        secLeft: activePattern.inhale - pos,
        scale: 1.24,
        cyclesDone,
      };
    }
    if (pos < activePattern.inhale + activePattern.hold1) {
      return {
        phase: 'hold1' as const,
        label: isSi ? 'රඳවා තබන්න' : 'Hold',
        secLeft: activePattern.inhale + activePattern.hold1 - pos,
        scale: 1.24,
        cyclesDone,
      };
    }
    if (pos < activePattern.inhale + activePattern.hold1 + activePattern.exhale) {
      return {
        phase: 'exhale' as const,
        label: isSi ? 'පිට කරන්න' : 'Exhale',
        secLeft: activePattern.inhale + activePattern.hold1 + activePattern.exhale - pos,
        scale: 0.78,
        cyclesDone,
      };
    }
    return {
      phase: 'hold2' as const,
      label: isSi ? 'විවේකීව සිටින්න' : 'Hold Empty',
      secLeft: cycleTotal - pos,
      scale: 0.78,
      cyclesDone,
    };
  }, [activePattern, breathElapsedSec, isSi]);

  const filteredSounds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MOODIST_SOUNDS.filter((s) => {
      if (categoryFilter === 'favorites' && !favorites.includes(s.id)) return false;
      if (categoryFilter !== 'all' && categoryFilter !== 'favorites' && s.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.label.toLowerCase().includes(q) ||
        s.desc.toLowerCase().includes(q) ||
        s.labelSi.includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, favorites, searchQuery]);

  const toggleFavorite = (id: MoodistSoundId) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSaveCustomPreset = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPresetName.trim();
    if (!clean) return;
    const activeMix: Partial<Record<MoodistSoundId, number>> = {};
    audioTools.activeSoundIds.forEach((id) => {
      activeMix[id] = audioTools.soundVolumes[id];
    });
    if (Object.keys(activeMix).length === 0) {
      ctx.showToast(isSi ? 'පළමුව අවම වශයෙන් එක් ශබ්දයක් සක්‍රීය කරන්න.' : 'Activate at least one sound first.');
      return;
    }
    const preset: CustomMixPreset = {
      id: `mix_${Date.now().toString(36)}`,
      name: clean,
      volumes: activeMix,
    };
    setCustomPresets((prev) => [preset, ...prev].slice(0, 16));
    setNewPresetName('');
    setShowPresetForm(false);
    ctx.showToast(isSi ? `සුරැකිණි: ${clean}` : `Saved mix preset: ${clean}`);
  };

  const handleCopyShareCode = () => {
    const activeMix: Partial<Record<MoodistSoundId, number>> = {};
    audioTools.activeSoundIds.forEach((id) => {
      activeMix[id] = audioTools.soundVolumes[id];
    });
    const encoded = JSON.stringify(activeMix);
    void navigator.clipboard?.writeText(encoded);
    ctx.showToast(isSi ? 'මිශ්‍රණ කේතය පිටපත් විය.' : 'Mix JSON copied to clipboard.');
  };

  const handleImportShareCode = () => {
    try {
      const parsed = JSON.parse(mixImportCode.trim()) as Record<string, unknown>;
      const validIds = new Set<string>(MOODIST_SOUNDS.map((s) => s.id));
      const cleanMix: Partial<Record<MoodistSoundId, number>> = {};
      Object.entries(parsed).forEach(([k, v]) => {
        if (validIds.has(k) && typeof v === 'number' && Number.isFinite(v)) {
          cleanMix[k as MoodistSoundId] = clamp(Math.round(v), 0, 100);
        }
      });
      if (Object.keys(cleanMix).length === 0) {
        ctx.showToast(isSi ? 'වලංගු ශබ්ද කේතයක් නොමැත.' : 'No valid sound keys found.');
        return;
      }
      audioTools.applySoundMix(cleanMix);
      setMixImportCode('');
      setShowImportShare(false);
      ctx.showToast(isSi ? 'මිශ්‍රණය යොදන ලදී.' : 'Imported sound mix applied.');
    } catch {
      ctx.showToast(isSi ? 'වැරදි JSON කේතයකි.' : 'Invalid mix JSON code.');
    }
  };

  const switchPomoMode = (nextMode: 'focus' | 'short' | 'long') => {
    setPomoRunning(false);
    setPomoMode(nextMode);
    const targetMin =
      nextMode === 'focus' ? pomoFocusMin : nextMode === 'short' ? pomoShortMin : pomoLongMin;
    setPomoSecLeft(targetMin * 60);
  };

  const pomoTotalSec =
    (pomoMode === 'focus' ? pomoFocusMin : pomoMode === 'short' ? pomoShortMin : pomoLongMin) * 60;
  const pomoDonePct =
    pomoTotalSec > 0 ? Math.min(100, Math.round(((pomoTotalSec - pomoSecLeft) / pomoTotalSec) * 100)) : 0;

  const todoDoneCount = todos.filter((item) => item.done).length;
  const todoPct = todos.length > 0 ? Math.round((todoDoneCount / todos.length) * 100) : 0;

  const sleepTotalSec = audioTools.sleepTimerTotalMin * 60;
  const sleepProgressPct =
    sleepTotalSec > 0
      ? Math.min(100, Math.round((audioTools.sleepTimerRemainingSec / sleepTotalSec) * 100))
      : 0;

  // N-of-1 Self-Experiment summary
  const nOf1Summary = useMemo(() => {
    const bTrials = trials.filter((tItem) => tItem.arm === 'binaural_40hz');
    const cTrials = trials.filter((tItem) => tItem.arm === 'control');
    const avgB = bTrials.length
      ? bTrials.reduce((s, tItem) => s + tItem.scorePct, 0) / bTrials.length
      : null;
    const avgC = cTrials.length
      ? cTrials.reduce((s, tItem) => s + tItem.scorePct, 0) / cTrials.length
      : null;
    const delta = avgB !== null && avgC !== null ? Number((avgB - avgC).toFixed(1)) : null;
    return {
      bCount: bTrials.length,
      cCount: cTrials.length,
      avgB: avgB !== null ? Math.round(avgB) : null,
      avgC: avgC !== null ? Math.round(avgC) : null,
      delta,
      ready: bTrials.length >= 3 && cTrials.length >= 3,
    };
  }, [trials]);

  const startRandomizedArm = () => {
    const nextArm: 'binaural_40hz' | 'control' =
      Math.random() < 0.5 ? 'binaural_40hz' : 'control';
    setTrialArm(nextArm);
    if (nextArm === 'binaural_40hz') {
      audioTools.setBinauralPreset('deep_work');
      ctx.showToast(
        isSi
          ? 'පෞද්ගලික පරීක්ෂණ අංශය: හර්ට්ස් 40 තරංග (පරීක්ෂණාත්මක).'
          : 'N-of-1 arm assigned: 40Hz Binaural (Experimental).'
      );
    } else {
      audioTools.setBinauralPreset('off');
      ctx.showToast(
        isSi
          ? 'පෞද්ගලික පරීක්ෂණ අංශය: පාලන කණ්ඩායම (තරංග අක්‍රීය).'
          : 'N-of-1 arm assigned: Control (Binaural Off).'
      );
    }
  };

  const logNOf1Trial = (e: React.FormEvent) => {
    e.preventDefault();
    const entry: NOf1Trial = {
      id: `n1_${Date.now().toString(36)}`,
      arm: trialArm,
      scorePct: clamp(Math.round(trialScore), 0, 100),
      durationMin: analytics.optimalCycleWorkMin,
      note: trialNote.trim() || undefined,
      ts: Date.now(),
    };
    ctx.mutateDb((draft) => focus.addNOf1Trial(draft, { entry }));
    setTrialNote('');
    setTrialArm((a) => (a === 'binaural_40hz' ? 'control' : 'binaural_40hz'));
    ctx.showToast(
      isSi
        ? `${entry.arm === 'binaural_40hz' ? 'හර්ට්ස් 40' : 'පාලන'} පරීක්ෂණ වාරය වාර්තා විය (${entry.scorePct}%).`
        : `Logged N-of-1 ${entry.arm === 'binaural_40hz' ? '40Hz' : 'Control'} trial (${entry.scorePct}%).`
    );
  };

  return (
    <div className="space-y-5">
      {/* Studio Top Bar: Title + Global Sound Controls + 4 Moodist Suite Tabs */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <Headphones className="accent-text h-4 w-4 shrink-0" />
              <span>{t('ambient.title')}</span>
            </h3>
            <p className="muted-xs mt-0.5">
              {t('ambient.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                audioTools.randomizeSoundMix(categoryFilter, favorites);
                ctx.showToast(isSi ? 'අහඹු පරිසර මිශ්‍රණයක් සැකසුණි.' : 'Generated random ambient mix.');
              }}
              className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>{isSi ? 'අහඹු මිශ්‍රණය' : 'Random Mix'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowImportShare((v) => !v)}
              className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{isSi ? 'බෙදාගන්න' : 'Share / JSON'}</span>
            </button>
            {audioTools.hasAmbientPlaying && (
              <button
                type="button"
                onClick={audioTools.stopAmbientAudio}
                className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:brightness-110 dark:text-rose-400 whitespace-nowrap"
              >
                <Power className="h-3.5 w-3.5" />
                <span>{isSi ? 'නතර කරන්න' : 'Stop All'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Share & Import Mix JSON Panel */}
        {showImportShare && (
          <div className="glass-subtle rounded-xl p-3 space-y-2.5 text-xs">
            <div className="row-between">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {isSi ? 'මිශ්‍රණ කේතය බෙදාගන්න හෝ ආයාත කරන්න' : 'Share or Import Sound Mix JSON'}
              </span>
              <button
                type="button"
                onClick={handleCopyShareCode}
                className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold"
              >
                <Copy className="h-3 w-3" />
                {isSi ? 'වත්මන් මිශ්‍රණය පිටපත් කරන්න' : 'Copy Current Mix'}
              </button>
            </div>
            <div className="row-wrap">
              <input
                type="text"
                value={mixImportCode}
                onChange={(e) => setMixImportCode(e.target.value)}
                placeholder='{"rain":55,"cafe":30,"brown_noise":20}'
                className="min-w-[200px] flex-1 rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleImportShareCode}
                className="glass-panel inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-white"
              >
                <Upload className="h-3.5 w-3.5" />
                {isSi ? 'යොදන්න' : 'Apply Code'}
              </button>
            </div>
          </div>
        )}

        {/* Moodist Studio Workspace Tabs */}
        <div className="glass-subtle inline-flex flex-wrap items-center gap-1 rounded-xl p-1 text-xs">
          {(
            [
              ['mixer', Headphones, isSi ? `ශබ්ද මිශ්‍රකය (${audioTools.activeSoundIds.length})` : `Soundscapes (${audioTools.activeSoundIds.length})`],
              ['breathing', Wind, isSi ? 'හුස්ම පුහුණුව' : 'Breathing'],
              ['timers', Timer, isSi ? 'පොමොඩෝරෝ හා කාල ගණක' : 'Pomodoro & Timers'],
              ['notes', ListTodo, isSi ? 'සටහන් හා කාර්ය ලැයිස්තුව' : 'Notepad & To-Do'],
            ] as Array<[StudioTab, React.ComponentType<{ className?: string }>, string]>
          ).map(([id, Icon, label]) => {
            const active = studioTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setStudioTab(id)}
                className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold whitespace-nowrap transition-colors focus:outline-none ${
                  active
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={isReduced ? undefined : 'moodist-studio-tab'}
                    transition={springTransition}
                    className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-white/15"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: SOUND MIXER + PRESETS + BINAURAL + N-OF-1 */}
      {studioTab === 'mixer' && (
        <div className="space-y-5">
          {/* Categories + Search + Quick/Custom Presets */}
          <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="glass-subtle inline-flex flex-wrap items-center gap-1 rounded-xl p-1 text-xs">
                {(
                  [
                    ['all', isSi ? 'සියල්ල (24)' : 'All (24)'],
                    ['favorites', isSi ? `ප්‍රියතම (${favorites.length})` : `Favorites (${favorites.length})`],
                    ...MOODIST_CATEGORIES.map((c) => [c.id, isSi ? c.labelSi : c.label] as [CategoryFilter, string]),
                  ] as Array<[CategoryFilter, string]>
                ).map(([catId, label]) => {
                  const active = categoryFilter === catId;
                  return (
                    <button
                      key={catId}
                      type="button"
                      onClick={() => setCategoryFilter(catId)}
                      className={`relative rounded-lg px-2.5 py-1.5 font-medium whitespace-nowrap transition-colors focus:outline-none ${
                        active
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={isReduced ? undefined : 'moodist-cat-tab'}
                          transition={springTransition}
                          className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-white/15"
                        />
                      )}
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="relative min-w-[200px] lg:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isSi ? 'ශබ්ද සොයන්න...' : 'Filter 24 sounds...'}
                  className="w-full rounded-xl border border-slate-300/70 bg-white/80 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Built-in & Custom Saved Presets */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="mr-1 shrink-0 text-slate-500 dark:text-slate-400">
                {isSi ? 'මිශ්‍රණ:' : 'Mixes:'}
              </span>
              {BUILT_IN_RECIPES.map((recipe) => (
                <button
                  key={recipe.id}
                  type="button"
                  onClick={() => audioTools.applySoundMix(recipe.mix)}
                  className="glass-subtle rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
                >
                  {isSi ? recipe.labelSi : recipe.label}
                </button>
              ))}
              {customPresets.map((cp) => (
                <div
                  key={cp.id}
                  className="glass-subtle inline-flex items-center gap-1 rounded-lg pl-2.5 pr-1 py-1 text-xs font-medium text-[var(--accent-hover)]"
                >
                  <button
                    type="button"
                    onClick={() => audioTools.applySoundMix(cp.volumes)}
                    className="hover:underline whitespace-nowrap"
                  >
                    {cp.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomPresets((prev) => prev.filter((x) => x.id !== cp.id))}
                    aria-label={`Remove preset ${cp.name}`}
                    className="rounded p-0.5 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setShowPresetForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-400/50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-[var(--accent-primary)] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white whitespace-nowrap"
              >
                <BookmarkPlus className="h-3 w-3" />
                {isSi ? 'මිශ්‍රණය සුරකින්න' : 'Save Mix'}
              </button>
            </div>

            {showPresetForm && (
              <form onSubmit={handleSaveCustomPreset} className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="text"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder={isSi ? 'නව මිශ්‍රණ නාමය...' : 'Preset name (e.g., Physics Night)...'}
                  className="flex-1 min-w-[180px] rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
                <button type="submit" className="accent-btn rounded-lg px-3 py-1.5 text-xs font-semibold">
                  {t('common.save')}
                </button>
              </form>
            )}

            {/* Sound Cards Grid */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredSounds.map((sound) => {
                const Icon = SOUND_ICONS[sound.id] || Headphones;
                const val = audioTools.soundVolumes[sound.id] || 0;
                const active = val > 0;
                const isFav = favorites.includes(sound.id);
                const label = isSi ? sound.labelSi : sound.label;
                const desc = isSi ? sound.descSi : sound.desc;
                return (
                  <div
                    key={sound.id}
                    className={`glass-subtle rounded-xl p-3.5 transition-all ${
                      active ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent-primary)]/40' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => audioTools.setSoundVolume(sound.id, active ? 0 : 45)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${active ? 'accent-text' : 'text-slate-400'}`}
                        />
                        <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {label}
                        </span>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                          {val}%
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(sound.id)}
                          aria-label={isFav ? 'Unfavorite sound' : 'Favorite sound'}
                          className={`rounded p-1 transition-colors ${
                            isFav ? 'text-rose-500' : 'text-slate-400 hover:text-rose-400'
                          }`}
                        >
                          <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {desc}
                    </p>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={val}
                      aria-label={label}
                      onChange={(e) => audioTools.setSoundVolume(sound.id, Number(e.target.value))}
                      className="mt-2.5 w-full"
                    />
                  </div>
                );
              })}
            </div>

            {filteredSounds.length === 0 && (
              <div className="glass-subtle rounded-xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {isSi ? 'ගැලපෙන ශබ්ද හමු නොවීය.' : 'No sounds match your filter.'}
              </div>
            )}

            {/* Master Output + Binaural */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 pt-1">
              <div className="glass-subtle rounded-xl p-3.5 text-xs space-y-2 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                    <Volume2 className="h-3.5 w-3.5 shrink-0" />
                    {isSi ? 'ප්‍රධාන ශබ්ද පාලකය' : 'Master Output'}{' '}
                    {audioTools.globalMuted ? (isSi ? '(නිහඬයි)' : '(Muted)') : ''}
                    {audioTools.sleepTimerTotalMin > 0 && fadeMult < 1 && (
                      <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
                        · {isSi ? 'අඩුවේ' : 'Fading'} {Math.round(fadeMult * 100)}%
                      </span>
                    )}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                    {audioTools.masterVol}%
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  step={5}
                  value={audioTools.masterVol}
                  onChange={(e) => audioTools.setMasterVol(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div className="lg:col-span-7 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                    <Waves className="accent-text h-3.5 w-3.5 shrink-0" />
                    <span>
                      {isSi ? 'ද්වි-කර්ණ හා අවධාන තරංග' : 'Binaural & Isochronic Waves'}
                    </span>
                  </span>
                  <span className="muted-2xs">
                    {isSi ? 'හිස් ආවරණ සමඟ සුදුසුයි' : 'Headphones recommended'}
                  </span>
                </div>
                <div className="glass-subtle grid grid-cols-2 gap-1.5 rounded-xl p-1 sm:grid-cols-4">
                  {BINAURAL_PRESETS.map((preset) => {
                    const selected = audioTools.binauralPreset === preset.id;
                    const siPresetLabel =
                      preset.id === 'off'
                        ? 'අක්‍රීයයි'
                        : preset.id === 'deep_work'
                          ? '40Hz ගැමා'
                          : preset.id === 'reading'
                            ? '14Hz බීටා'
                            : '4Hz තීටා';
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => audioTools.setBinauralPreset(preset.id)}
                        title={preset.desc}
                        className={`relative rounded-lg px-2.5 py-2 text-left transition-colors focus:outline-none ${
                          selected
                            ? 'text-slate-900 dark:text-white'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        {selected && (
                          <motion.span
                            layoutId={isReduced ? undefined : 'tools-binaural-pill'}
                            transition={springTransition}
                            className="absolute inset-0 rounded-lg bg-[var(--accent-soft)] border-b-2 border-[var(--accent-primary)]"
                          />
                        )}
                        <span className="relative z-10 block truncate text-[11px] font-semibold">
                          {isSi ? siPresetLabel : preset.label.replace(' (Experimental)', '')}
                        </span>
                        <span className="relative z-10 block font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {preset.hzLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Temptation Bundling — Reward YouTube / Audio Gate */}
          <section className="glass-panel panel-card">
            <div className="row-between">
              <div className="min-w-0">
                <h3 className="section-heading">
                  {bundleUnlocked ? (
                    <Unlock className="h-4 w-4 shrink-0 text-emerald-500" />
                  ) : (
                    <Lock className="h-4 w-4 shrink-0 text-amber-500" />
                  )}
                  <span>
                    {isSi
                      ? 'ප්‍රලෝභන බැඳීම (Reward Audio / YouTube අගුල)'
                      : 'Temptation Bundling (Reward Audio Gate)'}
                  </span>
                </h3>
                <p className="muted-xs mt-0.5">
                  {isSi
                    ? 'YouTube හෝ reward ශ්‍රව්‍ය වාදනය සක්‍රීය ප්‍රශ්න පත්‍ර හෝ ශරීර පුහුණු ව්‍යායාම ටයිමරයකට පමණක් සීමා කරන්න.'
                    : 'Lock reward YouTube audio so it only plays while a Past Paper or Strength Training / Workout timer is actively running.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  audioTools.setTemptationBundlingEnabled(!audioTools.temptationBundlingEnabled)
                }
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  audioTools.temptationBundlingEnabled
                    ? 'accent-btn'
                    : 'glass-subtle text-slate-700 dark:text-slate-200'
                }`}
              >
                {audioTools.temptationBundlingEnabled ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" />
                )}
                {audioTools.temptationBundlingEnabled
                  ? isSi
                    ? 'Paper/Workout අගුල සක්‍රීයයි'
                    : 'Locked to Active Paper/Workout'
                  : isSi
                    ? 'Paper/Workout අගුල අක්‍රීයයි'
                    : 'Lock to Active Paper/Workout'}
              </button>
            </div>

            <div className="glass-subtle flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <Music2 className="accent-text h-3.5 w-3.5 shrink-0" />
                <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                  {audioTools.rewardYtTitle}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    bundleUnlocked
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {audioTools.temptationBundlingEnabled
                    ? bundleUnlocked
                      ? isSi
                        ? 'අගුලු හැර ඇත (සක්‍රීය ටයිමරය)'
                        : 'Unlocked · Timer Active'
                      : isSi
                        ? 'අගුලු දමා ඇත · Paper/Workout අරඹන්න'
                        : 'Locked · Start Paper or Workout'
                    : isSi
                      ? 'නිදහස් වාදනය'
                      : 'Free Play'}
                </span>
                <button
                  type="button"
                  disabled={!bundleUnlocked || Boolean(ctx.globalMuted) || !parsedRewardYt}
                  onClick={() => audioTools.setRewardYtPlaying(!audioTools.rewardYtPlaying)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold disabled:opacity-45 ${
                    audioTools.rewardYtPlaying && bundleUnlocked && !ctx.globalMuted
                      ? 'bg-rose-600 text-white hover:bg-rose-500'
                      : 'accent-btn'
                  }`}
                >
                  {audioTools.rewardYtPlaying && bundleUnlocked ? (
                    <Pause className="h-3 w-3" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                  {audioTools.rewardYtPlaying && bundleUnlocked
                    ? isSi
                      ? 'නවතන්න'
                      : 'Stop'
                    : isSi
                      ? 'වාදනය'
                      : 'Play'}
                </button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                audioTools.setRewardYtTrack(rewardUrlDraft);
              }}
              className="flex flex-wrap items-center gap-2 text-xs"
            >
              <input
                type="text"
                value={rewardUrlDraft}
                onChange={(e) => setRewardUrlDraft(e.target.value)}
                placeholder={
                  isSi
                    ? 'YouTube URL හෝ Video ID ඇතුළත් කරන්න...'
                    : 'Paste YouTube URL or Video ID for bundled reward audio...'
                }
                className="flex-1 min-w-[200px] rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
              <button
                type="submit"
                className="glass-subtle rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200"
              >
                {isSi ? 'සකසන්න' : 'Load Track'}
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {CURATED_STUDY_MUSIC_TRACKS.slice(0, 4).map((tr) => (
                <button
                  key={tr.input}
                  type="button"
                  onClick={() => {
                    setRewardUrlDraft(tr.input);
                    audioTools.setRewardYtTrack(tr.input, tr.title);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                    audioTools.rewardYtInput === tr.input
                      ? 'accent-btn'
                      : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
                  }`}
                >
                  {tr.title}
                </button>
              ))}
            </div>

            {parsedRewardYt &&
              audioTools.rewardYtPlaying &&
              bundleUnlocked &&
              !ctx.globalMuted && (
                <iframe
                  title={`Bundled audio: ${audioTools.rewardYtTitle}`}
                  src={`${parsedRewardYt.embedUrl}&autoplay=1`}
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="autoplay; encrypted-media"
                  className="pointer-events-none fixed h-px w-px opacity-0"
                />
              )}
          </section>

          {/* N-of-1 Self-Experiment for Binaural Claims */}
          <section className="glass-panel panel-card">
            <div className="row-between">
              <div className="min-w-0">
                <h3 className="section-heading">
                  <FlaskConical className="accent-text h-4 w-4 shrink-0" />
                  <span>
                    {isSi
                      ? 'පෞද්ගලික අවධාන පරීක්ෂණය (තරංග එදිරිව පාලන)'
                      : 'N-of-1 Focus Experiment (Binaural vs Control)'}
                  </span>
                </h3>
                <p className="muted-xs mt-0.5">
                  {isSi
                    ? 'හර්ට්ස් 40 තරංග ශබ්ද ඔබගේ මතකයට සහ නිරවද්‍යතාවයට උපකාරී වේදැයි අහඹු සැසි හරහා පරීක්ෂා කරන්න.'
                    : 'Test whether 40Hz binaural audio actually improves your recall accuracy across randomized blocks.'}
                </p>
              </div>
              <div className="row-wrap">
                <button
                  type="button"
                  onClick={startRandomizedArm}
                  className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  {isSi ? 'අහඹු අංශයක් තෝරන්න' : 'Assign Random Arm'}
                </button>
                {trials.length > 0 && (
                  <button
                    type="button"
                    onClick={() => ctx.mutateDb((draft) => focus.clearNOf1Trials(draft))}
                    title={isSi ? 'පරීක්ෂණ වාර්තාව මකන්න' : 'Clear N-of-1 trial log'}
                    className="glass-subtle rounded-lg p-1.5 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <div className="glass-subtle rounded-xl p-3">
                <div className="text-slate-500 dark:text-slate-400">
                  {isSi ? 'හර්ට්ස් 40 තරංග' : '40Hz Binaural'}
                </div>
                <div className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {nOf1Summary.avgB !== null
                    ? isSi
                      ? `${nOf1Summary.avgB}% (වාර ${nOf1Summary.bCount})`
                      : `${nOf1Summary.avgB}% (${nOf1Summary.bCount} trials)`
                    : isSi
                      ? 'වාර 0'
                      : '0 trials'}
                </div>
              </div>
              <div className="glass-subtle rounded-xl p-3">
                <div className="text-slate-500 dark:text-slate-400">
                  {isSi ? 'පාලන අංශය' : 'Control (Off)'}
                </div>
                <div className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {nOf1Summary.avgC !== null
                    ? isSi
                      ? `${nOf1Summary.avgC}% (වාර ${nOf1Summary.cCount})`
                      : `${nOf1Summary.avgC}% (${nOf1Summary.cCount} trials)`
                    : isSi
                      ? 'වාර 0'
                      : '0 trials'}
                </div>
              </div>
              <div className="glass-subtle rounded-xl p-3">
                <div className="text-slate-500 dark:text-slate-400">
                  {isSi ? 'මධ්‍යන්‍ය වෙනස' : 'Mean Delta'}
                </div>
                <div className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {nOf1Summary.delta !== null
                    ? `${nOf1Summary.delta >= 0 ? `+${nOf1Summary.delta}` : nOf1Summary.delta}%`
                    : '—'}
                  <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                    {nOf1Summary.ready
                      ? t('common.ready')
                      : isSi
                        ? 'එක් අංශයකට වාර 3+ අවශ්‍යයි'
                        : 'Need ≥3 per arm'}
                  </span>
                </div>
              </div>
            </div>

            <form onSubmit={logNOf1Trial} className="flex flex-wrap items-center gap-2 text-xs">
              <AppSelect
                value={trialArm}
                onValueChange={(val) => setTrialArm(val as 'binaural_40hz' | 'control')}
                ariaLabel={isSi ? 'පරීක්ෂණ අංශය' : 'Experiment arm'}
                options={[
                  {
                    value: 'binaural_40hz',
                    label: isSi ? 'හර්ට්ස් 40 තරංග' : '40Hz Binaural',
                  },
                  {
                    value: 'control',
                    label: isSi ? 'පාලන අංශය' : 'Control (No Binaural)',
                  },
                ]}
              />
              <label className="inline-flex items-center gap-1.5">
                <span className="text-slate-500">
                  {isSi ? 'නිරවද්‍යතා %' : 'Accuracy %'}
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={trialScore}
                  onChange={(e) => setTrialScore(Number(e.target.value))}
                  className="w-20 rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <input
                type="text"
                value={trialNote}
                onChange={(e) => setTrialNote(e.target.value)}
                placeholder={isSi ? 'අමතර සැසි සටහනක්...' : 'Optional block note...'}
                className="flex-1 min-w-[160px] rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
              <button type="submit" className="accent-btn rounded-lg px-3.5 py-1.5 text-xs font-semibold">
                {isSi ? 'වාර්තා කරන්න' : 'Log Trial'}
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 2: MOODIST GUIDED BREATHING EXERCISE */}
      {studioTab === 'breathing' && (
        <section className="glass-panel rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                <Wind className="accent-text h-4 w-4 shrink-0" />
                <span>{isSi ? 'මඟපෙන්වන හුස්ම ව්‍යායාමය' : 'Guided Breathing Exercise'}</span>
              </h3>
              <p className="muted-xs mt-0.5">
                {isSi
                  ? 'අධ්‍යයනයට පෙර හෝ විවේකයේදී ස්නායු පද්ධතිය සන්සුන් කරගන්න.'
                  : 'Calm your nervous system between sprints with timed visual respiratory pacing.'}
              </p>
            </div>
            <div className="glass-subtle inline-flex flex-wrap gap-1 rounded-xl p-1 text-xs">
              {BREATHING_PATTERNS.map((p) => {
                const selected = breathPatternId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setBreathPatternId(p.id);
                      setBreathElapsedSec(0);
                    }}
                    className={`relative rounded-lg px-2.5 py-1.5 font-medium whitespace-nowrap transition-colors focus:outline-none ${
                      selected
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId={isReduced ? undefined : 'moodist-breath-tab'}
                        transition={springTransition}
                        className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-white/15"
                      />
                    )}
                    <span className="relative z-10">{isSi ? p.labelSi : p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col items-center justify-center py-6 space-y-6">
            <div className="relative flex h-56 w-56 items-center justify-center">
              <div className="absolute inset-2 rounded-full border border-slate-300/40 dark:border-white/10" />
              <motion.div
                animate={{
                  scale: breathRunning && !isReduced ? breathState.scale : 1,
                }}
                transition={{ duration: 0.9, ease: 'easeInOut' }}
                className="flex h-40 w-40 flex-col items-center justify-center rounded-full border border-[var(--accent-primary)]/50 bg-[var(--accent-soft)] px-3 text-center shadow-lg"
              >
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {breathRunning ? breathState.label : isSi ? 'සූදානම්' : 'Ready'}
                </span>
                <span
                  className={
                    breathRunning
                      ? 'mt-1 font-mono text-2xl font-bold tabular-nums accent-text'
                      : 'mt-1.5 font-mono text-xs font-semibold tracking-tight tabular-nums accent-text whitespace-nowrap'
                  }
                >
                  {breathRunning ? `${breathState.secLeft}s` : activePattern.sub}
                </span>
              </motion.div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setBreathRunning((v) => !v)}
                className="accent-btn inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold"
              >
                {breathRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span>{breathRunning ? t('common.pause') : t('common.start')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBreathRunning(false);
                  setBreathElapsedSec(0);
                }}
                className="glass-subtle inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t('common.reset')}</span>
              </button>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {isSi ? `වට: ${breathState.cyclesDone}` : `Cycles: ${breathState.cyclesDone}`}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: POMODORO + SLEEP FADE + INTERVAL CHIME */}
      {studioTab === 'timers' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Moodist Pomodoro Timer */}
          <section className="glass-panel rounded-2xl p-5 space-y-4 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="section-heading">
                  <Timer className="accent-text h-4 w-4 shrink-0" />
                  <span>{isSi ? 'අවධාන පොමොඩෝරෝ' : 'Focus Pomodoro'}</span>
                </h3>
                <p className="muted-xs mt-0.5">
                  {isSi
                    ? 'අවසන් වූ විට සන්සුන් සීනු නාදයක් සමඟ ස්වාධීන කාල ගණකය.'
                    : 'Standalone ambient Pomodoro that rings harmonic bells on finish.'}
                </p>
              </div>
              <AnimatedCircularProgressBar
                value={pomoDonePct}
                size={52}
                strokeWidth={9}
                className="shrink-0 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="glass-subtle grid grid-cols-3 gap-1 rounded-xl p-1 text-xs">
              {(
                [
                  ['focus', isSi ? 'අවධානය' : 'Focus'],
                  ['short', isSi ? 'කෙටි විවේකය' : 'Short Break'],
                  ['long', isSi ? 'දිගු විවේකය' : 'Long Break'],
                ] as const
              ).map(([m, label]) => {
                const active = pomoMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => switchPomoMode(m)}
                    className={`relative rounded-lg py-1.5 font-semibold whitespace-nowrap transition-colors focus:outline-none ${
                      active
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={isReduced ? undefined : 'moodist-pomo-tab'}
                        transition={springTransition}
                        className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-white/15"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl bg-slate-900/5 py-5 dark:bg-white/5">
              <div className="font-mono text-4xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-white">
                {fmtMinSec(pomoSecLeft)}
              </div>
              <div className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {isSi ? `අවසන් කළ වට: ${pomoSessionsDone}` : `Completed sessions: ${pomoSessionsDone}`}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="space-y-1">
                <span className="muted-2xs">
                  {isSi ? 'අවධාන මිනි' : 'Focus (m)'}
                </span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={pomoFocusMin}
                  onChange={(e) => {
                    const v = clamp(Number(e.target.value) || 25, 5, 120);
                    setPomoFocusMin(v);
                    if (pomoMode === 'focus' && !pomoRunning) setPomoSecLeft(v * 60);
                  }}
                  className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="muted-2xs">
                  {isSi ? 'කෙටි මිනි' : 'Short (m)'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={pomoShortMin}
                  onChange={(e) => {
                    const v = clamp(Number(e.target.value) || 5, 1, 30);
                    setPomoShortMin(v);
                    if (pomoMode === 'short' && !pomoRunning) setPomoSecLeft(v * 60);
                  }}
                  className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="muted-2xs">
                  {isSi ? 'දිගු මිනි' : 'Long (m)'}
                </span>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={pomoLongMin}
                  onChange={(e) => {
                    const v = clamp(Number(e.target.value) || 15, 5, 60);
                    setPomoLongMin(v);
                    if (pomoMode === 'long' && !pomoRunning) setPomoSecLeft(v * 60);
                  }}
                  className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPomoRunning((v) => !v)}
                className="accent-btn flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                {pomoRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{pomoRunning ? t('common.pause') : t('common.start')}</span>
              </button>
              <button
                type="button"
                onClick={() => switchPomoMode(pomoMode)}
                className="glass-subtle inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t('common.reset')}</span>
              </button>
            </div>
          </section>

          {/* Right 7 cols: Sleep Fade Timer + Interval Chime Bell */}
          <div className="space-y-5 lg:col-span-7">
            <section className="glass-panel panel-card">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="section-heading">
                    <Moon className="accent-text h-4 w-4 shrink-0" />
                    <span>{isSi ? 'නින්දේ නිහඬ කාල ගණකය' : 'Fade-Out Sleep Timer'}</span>
                  </h3>
                  <p className="muted-xs mt-0.5">
                    {isSi
                      ? 'කෙටි නින්ද සඳහා ශබ්දය ක්‍රමයෙන් අඩු කර නිහඬ කරයි.'
                      : 'Gradually tapers volume down to silence for power naps.'}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {audioTools.sleepTimerTotalMin > 0
                      ? fmtMinSec(audioTools.sleepTimerRemainingSec)
                      : t('common.off')}
                  </div>
                  {audioTools.sleepTimerTotalMin > 0 && (
                    <AnimatedCircularProgressBar
                      value={sleepProgressPct}
                      size={44}
                      strokeWidth={9}
                      className="text-slate-900 dark:text-slate-100"
                    />
                  )}
                </div>
              </div>

              <div className="glass-subtle grid grid-cols-4 gap-1 rounded-xl p-1">
                {[0, 10, 15, 20, 30, 45, 60].map((mins) => {
                  const selected = audioTools.sleepTimerTotalMin === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => audioTools.startSleepTimer(mins)}
                      className={`relative rounded-lg py-1.5 font-mono text-xs font-semibold tabular-nums transition-colors focus:outline-none ${
                        selected
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId={isReduced ? undefined : 'moodist-sleep-pill'}
                          transition={springTransition}
                          className="absolute inset-0 rounded-lg bg-[var(--accent-soft)] border-b-2 border-[var(--accent-primary)]"
                        />
                      )}
                      <span className="relative z-10">
                        {mins === 0 ? t('common.off') : `${mins}${t('common.minutesShort')}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="glass-panel panel-card">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="section-heading">
                    <Bell className="accent-text h-4 w-4 shrink-0" />
                    <span>{isSi ? 'කාල අන්තර සීනුව' : 'Interval Chime Bell'}</span>
                  </h3>
                  <p className="muted-xs mt-0.5">
                    {isSi
                      ? 'වේගය පවත්වා ගැනීමට සෑම කාල අන්තරයකදීම මෘදු සීනුව නාද වේ.'
                      : 'Rings a calm harmonic bell every interval to keep sprint pacing sharp.'}
                  </p>
                </div>
                <div className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                  {fmtMinSec(audioTools.chimeRemainingSec)}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>{isSi ? 'සීනු කාල අන්තරය' : 'Chime Interval'}</span>
                  <button
                    type="button"
                    onClick={() => {
                      audioTools.updateChimeInterval(analytics.optimalCycleWorkMin);
                      ctx.showToast(
                        isSi
                          ? `ප්‍රශස්ත මිනි ${analytics.optimalCycleWorkMin} කාල චක්‍රය යොදන ලදී.`
                          : `Chime interval matched to your ${analytics.optimalCycleWorkMin}m ultradian cycle.`
                      );
                    }}
                    className="accent-text font-mono text-[11px] hover:underline"
                  >
                    {isSi
                      ? `ප්‍රශස්ත (${analytics.optimalCycleWorkMin}${t('common.minutesShort')})`
                      : `Use optimal (${analytics.optimalCycleWorkMin}m)`}
                  </button>
                </div>
                <div className="glass-subtle inline-flex flex-wrap items-center gap-1 rounded-xl p-1">
                  {Array.from(new Set([15, 25, 30, 45, 60, analytics.optimalCycleWorkMin]))
                    .sort((a, b) => a - b)
                    .map((m) => {
                      const isActive = audioTools.chimeIntervalMin === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => audioTools.updateChimeInterval(m)}
                          className={`relative rounded-lg px-3 py-1.5 font-mono text-xs font-semibold tabular-nums transition-colors focus:outline-none ${
                            isActive
                              ? 'text-slate-900 dark:text-white'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId={isReduced ? undefined : 'tools-chime-pill'}
                              transition={springTransition}
                              className="absolute inset-0 rounded-lg bg-[var(--accent-soft)] border-b-2 border-[var(--accent-primary)]"
                            />
                          )}
                          <span className="relative z-10">{m}{t('common.minutesShort')}</span>
                        </button>
                      );
                    })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={audioTools.toggleChime}
                  className={`flex-1 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                    audioTools.chimeActive
                      ? 'bg-amber-600 text-white hover:bg-amber-500'
                      : 'accent-btn'
                  }`}
                >
                  {audioTools.chimeActive
                    ? isSi
                      ? 'සීනුව විරාම කරන්න'
                      : 'Pause Chime'
                    : isSi
                      ? 'සීනුව අරඹන්න'
                      : 'Start Interval Chime'}
                </button>
                <button
                  type="button"
                  onClick={audioTools.playChimeBell}
                  className="glass-subtle rounded-lg px-3.5 py-2 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
                >
                  {isSi ? 'දැන් නාද කරන්න' : 'Ring Now'}
                </button>
              </div>

              <label className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-slate-200/50 px-3 py-2 text-xs dark:border-white/10">
                <span className="text-slate-700 dark:text-slate-300">
                  {isSi
                    ? 'යෙදුම විවෘත කළ විට ක්‍රියාත්මකව තිබූ සීනුව ස්වයංක්‍රීයව අරඹන්න'
                    : 'Auto-resume interval chime when launching app'}
                </span>
                <input
                  type="checkbox"
                  checked={audioTools.autoStartChimeOnLaunch}
                  onChange={(e) => audioTools.setAutoStartChimeOnLaunch(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>
            </section>
          </div>
        </div>
      )}

      {/* TAB 4: MOODIST SCRATCHPAD NOTEPAD & TO-DO LIST */}
      {studioTab === 'notes' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Notepad */}
          <section className="glass-panel rounded-2xl p-5 space-y-3 lg:col-span-6">
            <div className="row-between">
              <div>
                <h3 className="section-heading">
                  <FileText className="accent-text h-4 w-4 shrink-0" />
                  <span>{isSi ? 'අධ්‍යයන සටහන් පෑඩය' : 'Focus Scratchpad'}</span>
                </h3>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {notepadText.length} chars ·{' '}
                  {notepadText.trim() ? notepadText.trim().split(/\s+/).length : 0} words
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([notepadText], { type: 'text/plain;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'focus-study-notes.txt';
                    a.click();
                    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                  className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t('common.download')}
                </button>
                <button
                  type="button"
                  onClick={() => setNotepadText('')}
                  className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-rose-500 hover:brightness-110"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t('common.clear')}
                </button>
              </div>
            </div>
            <textarea
              value={notepadText}
              onChange={(e) => setNotepadText(e.target.value)}
              rows={11}
              placeholder={
                isSi
                  ? 'සූත්‍ර, ප්‍රශ්න අංක, හෝ සිතුවිලි මෙහි සටහන් කරන්න...'
                  : 'Quick session scratchpad — jot formulas, paper references, or stray thoughts...'
              }
              className="w-full rounded-xl border border-slate-300/70 bg-white/80 p-3 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
            />
          </section>

          {/* Session To-Do Checklist */}
          <section className="glass-panel rounded-2xl p-5 space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="section-heading">
                  <ListTodo className="accent-text h-4 w-4 shrink-0" />
                  <span>{isSi ? 'සැසි කාර්ය ලැයිස්තුව' : 'Session To-Do Checklist'}</span>
                </h3>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {todoDoneCount} / {todos.length} {isSi ? 'සම්පූර්ණයි' : 'completed'}
                </p>
              </div>
              <AnimatedCircularProgressBar
                value={todoPct}
                size={46}
                strokeWidth={9}
                className="shrink-0 text-slate-900 dark:text-slate-100"
              />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = newTodoText.trim();
                if (!clean) return;
                setTodos((prev) => [
                  { id: `td_${Date.now().toString(36)}`, text: clean, done: false },
                  ...prev,
                ]);
                setNewTodoText('');
              }}
              className="flex items-center gap-2 text-xs"
            >
              <input
                type="text"
                value={newTodoText}
                onChange={(e) => setNewTodoText(e.target.value)}
                placeholder={isSi ? 'නව කාර්යයක් එක් කරන්න...' : 'Add a study sprint task...'}
                className="flex-1 rounded-xl border border-slate-300/70 bg-white/80 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
              <button
                type="submit"
                className="accent-btn inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('common.add')}
              </button>
            </form>

            <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {todos.length === 0 ? (
                <div className="glass-subtle rounded-xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {isSi ? 'තවම කාර්යයන් එක් කර නැත.' : 'No tasks queued for this session yet.'}
                </div>
              ) : (
                todos.map((item) => (
                  <div
                    key={item.id}
                    className="glass-subtle flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setTodos((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x))
                        )
                      }
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          item.done
                            ? 'accent-btn border-transparent'
                            : 'border-slate-400/60 dark:border-white/25'
                        }`}
                      >
                        {item.done && <Check className="h-3 w-3" />}
                      </span>
                      <span
                        className={`truncate ${
                          item.done
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {item.text}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTodos((prev) => prev.filter((x) => x.id !== item.id))}
                      aria-label="Remove task"
                      className="rounded p-1 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {todoDoneCount > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setTodos((prev) => prev.filter((x) => !x.done))}
                  className="text-xs font-medium text-slate-500 hover:text-rose-500 dark:text-slate-400"
                >
                  {isSi ? 'සම්පූර්ණ කළ ඒවා ඉවත් කරන්න' : 'Clear completed'}
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export const ambientMixerToolPlugin: ToolPlugin = {
  id: 'ambient_mixer',
  name: 'Focus Studio',
  shortName: 'Focus Studio',
  subtitle: '24 soundscapes, breathing, pomodoro, notepad, sleep fade & N-of-1',
  description:
    'Complete Focus Studio with 24 procedural Web Audio soundscapes across 6 categories, guided breathing, standalone Pomodoro, scratchpad & to-do checklist, binaural beats, and N-of-1 trials.',
  category: 'audio',
  icon: Headphones,
  defaultEnabled: false,
  getStatus: ({ audioTools }) => {
    const parts: string[] = [];
    if (audioTools.activeSoundIds.length > 0) {
      parts.push(`${audioTools.activeSoundIds.length} sounds`);
    }
    if (audioTools.binauralPreset !== 'off') {
      const p = BINAURAL_PRESETS.find((b) => b.id === audioTools.binauralPreset);
      if (p) parts.push(p.label.replace(' (Experimental)', ''));
    }
    if (audioTools.sleepTimerTotalMin > 0) {
      parts.push(`Nap ${fmtMinSec(audioTools.sleepTimerRemainingSec)}`);
    }
    if (audioTools.chimeActive) {
      parts.push(`Bell ${fmtMinSec(audioTools.chimeRemainingSec)}`);
    }
    return {
      label: parts.length > 0 ? parts.join(' · ') : 'Ready',
      active:
        audioTools.hasAmbientPlaying || audioTools.chimeActive || audioTools.sleepTimerTotalMin > 0,
    };
  },
  render: (ctx) => <AmbientMixerPanel ctx={ctx} />,
};
