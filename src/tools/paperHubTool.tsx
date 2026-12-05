import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  FolderOpen,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  ExternalLink,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { playCompleteTone } from '../hooks/useStudyAudioTools.ts';
import { practice } from '../commands/index.ts';
import { fmtDuration } from '../lib/format.ts';
import { clamp } from '../lib/math.ts';
import { canonicalizeSubjectName, getCanonicalSubjectOptions } from '../lib/examPrep.ts';
import { getSubjectLabelI18n, type Language } from '../lib/i18n.ts';
import { useI18n } from '../hooks/useI18n.ts';
import {
  LocalFolderSource,
  computeWeakTopicRanks,
  normalizePaperKind,
  openFolderFromFileList,
  openFolderWithElectronFs,
  openFolderWithFileSystemAccess,
  queuePaperForOmr,
  requestSavedFolderPermission,
  restoreRememberedFolderSource,
  supportsFileSystemAccess,
  validatePapersIndexSchema,
  type PaperExamType,
  type PaperIndexEntry,
  type PaperKind,
} from '../lib/paperHub.ts';
import { saveTextExport } from '../lib/storageApi.ts';
import { readSessionJSON, writeSessionJSON } from '../lib/safeStorage.ts';
import { getBlockEffectiveSec } from '../lib/xp.ts';
import type { FsrsCard, MistakeEntry, PaperAttemptRecord, PaperQuestionLog } from '../types.ts';
import { AppSelect } from '../components/ui.tsx';
import { OmrSheetWorkspace } from './omrSheetTool.tsx';
import type { ToolPlugin, ToolPluginContext } from './types.ts';


function nowClockHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function addMinutesToClock(hhmm: string, deltaMin: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return nowClockHHMM();
  const total = (((h * 60 + m + deltaMin) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function diffClockMinutes(startHHMM: string, endHHMM: string): number {
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  if (![sh, sm, eh, em].every(Number.isFinite)) return 60;
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff <= 0) diff += 1440;
  return clamp(diff, 5, 360);
}

function examTypeBadgeLabel(entry: PaperIndexEntry, lang: Language = 'en'): string {
  const et = entry.examType || 'al';
  if (et === 'provincial') {
    return lang === 'si' ? `පළාත් · වාරය ${entry.term || 1}` : `Provincial · Term ${entry.term || 1}`;
  }
  if (et === 'school') {
    return lang === 'si' ? `පාසල් · වාරය ${entry.term || 1}` : `School · Term ${entry.term || 1}`;
  }
  if (et === 'mock') {
    const subj = getSubjectLabelI18n(entry.subject, lang, entry.subject);
    return lang === 'si' ? `අනුකරණ · ${subj}` : `Mock · ${entry.subject}`;
  }
  return lang === 'si' ? 'උසස් පෙළ' : 'A/L';
}

type HubTab = 'browse' | 'viewer' | 'weak_topics';

function getKindLabel(kind: PaperKind, lang: Language): string {
  if (lang === 'si') {
    if (kind === 'marking-scheme') return 'ලකුණු දීමේ පටිපාටිය';
    if (kind === 'paper-and-ms') return 'ප්‍රශ්න පත්‍රය සහ ලකුණු පටිපාටිය';
    return 'සම්පූර්ණ ප්‍රශ්න පත්‍රය';
  }
  if (kind === 'marking-scheme') return 'Marking Scheme';
  if (kind === 'paper-and-ms') return 'Paper & Marking Scheme';
  return 'Full Paper';
}

const EXAM_TYPE_LABELS: Record<PaperExamType, string> = {
  al: 'A/L',
  provincial: 'Provincial',
  school: 'School',
  mock: 'Mock Exam',
};

const PAPER_HUB_SESSION_KEY = 'tantra_paper_hub_ui_v1';

const PaperHubPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang, t } = useI18n();
  const initialUi = useMemo(
    () =>
      readSessionJSON<{
        hubTab?: HubTab;
        subjectFilter?: string;
        kindFilter?: 'all' | PaperKind;
        examTypeFilter?: 'all' | PaperExamType;
      }>(PAPER_HUB_SESSION_KEY, {}),
    []
  );
  const [hubTab, setHubTab] = useState<HubTab>(() =>
    initialUi.hubTab === 'viewer' || initialUi.hubTab === 'weak_topics'
      ? initialUi.hubTab
      : 'browse'
  );
  const [source, setSource] = useState<LocalFolderSource | null>(null);
  const [entries, setEntries] = useState<PaperIndexEntry[]>([]);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [rememberedLabel, setRememberedLabel] = useState<string | null>(null);
  const [schemaWarnings, setSchemaWarnings] = useState<string[]>([]);
  const [scanning, setScanning] = useState(false);

  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState(() => initialUi.subjectFilter || 'All');
  const [kindFilter, setKindFilter] = useState<'all' | PaperKind>(() => initialUi.kindFilter || 'all');
  const [examTypeFilter, setExamTypeFilter] = useState<'all' | PaperExamType>(
    () => initialUi.examTypeFilter || 'all'
  );

  // Viewer + Schedule-linked Countdown Timer + Focus Guard + Full Screen Exam + Question logger
  const [activePaper, setActivePaper] = useState<PaperIndexEntry | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [blobError, setBlobError] = useState<string | null>(null);
  const [localTimerRunning, setLocalTimerRunning] = useState(false);
  const [localElapsedSec, setLocalElapsedSec] = useState(0);
  const [limitMin, setLimitMin] = useState(120);
  const [limitMinDraft, setLimitMinDraft] = useState('120');
  const [startClock, setStartClock] = useState(() => nowClockHHMM());
  const [endClock, setEndClock] = useState(() => addMinutesToClock(nowClockHHMM(), 120));
  const [fullscreenExam, setFullscreenExam] = useState(false);
  const [qLogs, setQLogs] = useState<PaperQuestionLog[]>([
    { qNum: 1, topic: 'Mechanics', got: 0, max: 10 },
  ]);
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());

  const fallbackInputRef = useRef<HTMLInputElement | null>(null);
  const guardCbRef = useRef(ctx.onSetPaperHubGuardActive);
  const toastCbRef = useRef(ctx.showToast);
  const timeUpNotifiedRef = useRef(false);
  guardCbRef.current = ctx.onSetPaperHubGuardActive;
  toastCbRef.current = ctx.showToast;

  const canonicalSubjects = useMemo(
    () => getCanonicalSubjectOptions(ctx.db, ctx.plan, true),
    [ctx.db, ctx.plan]
  );

  // Restore remembered local folder / cached index on mount
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const restored = await restoreRememberedFolderSource(ctx.db);
      if (cancelled) return;
      setNeedsPermission(restored.needsPermissionPrompt);
      setRememberedLabel(restored.rememberedLabel);
      if (restored.source) {
        setSource(restored.source);
        const list = await restored.source.list();
        if (!cancelled) setEntries(list);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ctx.db]);

  const linkedBlock = useMemo(() => {
    const b = ctx.activePaperBlock;
    if (!b) return null;
    if (activePaper && b.paperHubId === activePaper.id) return b;
    if (b.paperHubId && b.status === 'running') return b;
    return null;
  }, [ctx.activePaperBlock, activePaper]);

  const isScheduledRunning = linkedBlock?.status === 'running';
  const timerRunning = linkedBlock ? isScheduledRunning : localTimerRunning;
  const scheduledLimitMin = linkedBlock ? Math.max(5, linkedBlock.ideal || limitMin) : limitMin;
  const totalLimitSec = Math.max(60, scheduledLimitMin * 60);
  const timerElapsedSec = linkedBlock ? getBlockEffectiveSec(linkedBlock, nowTickMs) : localElapsedSec;
  const remainingSec = Math.max(0, totalLimitSec - timerElapsedSec);

  // Live 1s tick synchronized with schedule block or local countdown
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setNowTickMs(Date.now());
      if (!linkedBlock) {
        setLocalElapsedSec((prev) => {
          const next = prev + 1;
          if (next >= totalLimitSec && !timeUpNotifiedRef.current) {
            timeUpNotifiedRef.current = true;
            playCompleteTone();
            toastCbRef.current(
              lang === 'si'
                ? 'ප්‍රශ්න පත්‍ර කාල සීමාව අවසන්! ඔබේ ලකුණු සුරකින්න.'
                : 'Paper time limit reached! Save your marks or review.'
            );
            setLocalTimerRunning(false);
          }
          return next;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, linkedBlock, totalLimitSec, lang]);

  // Trigger completion chime once on linked schedule block expiry
  useEffect(() => {
    if (linkedBlock && isScheduledRunning && remainingSec === 0 && timerElapsedSec > 0 && !timeUpNotifiedRef.current) {
      timeUpNotifiedRef.current = true;
      playCompleteTone();
      toastCbRef.current(
        lang === 'si'
          ? 'ප්‍රශ්න පත්‍ර කාල සීමාව අවසන්! ඔබේ ලකුණු සුරකින්න.'
          : 'Paper time limit reached! Save your marks or complete the block.'
      );
    }
  }, [linkedBlock, isScheduledRunning, remainingSec, timerElapsedSec, lang]);

  // Synchronize Paper Hub timer with App-level Focus Guard (tab/app switching XP penalties)
  useEffect(() => {
    const label = activePaper
      ? `${activePaper.subject} ${activePaper.year} (${examTypeBadgeLabel(activePaper, lang)})`
      : linkedBlock?.title || 'Paper Hub Timed Exam';
    guardCbRef.current?.(timerRunning, label);
  }, [timerRunning, activePaper, linkedBlock, lang]);

  useEffect(() => {
    return () => {
      guardCbRef.current?.(false);
    };
  }, []);

  const openedBlobUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    writeSessionJSON(PAPER_HUB_SESSION_KEY, {
      hubTab: hubTab === 'viewer' && !blobUrl ? 'browse' : hubTab,
      subjectFilter,
      kindFilter,
      examTypeFilter,
    });
  }, [hubTab, blobUrl, subjectFilter, kindFilter, examTypeFilter]);

  // Revoke object URLs only on unmount so child tabs opened via "New Tab" stay readable
  useEffect(() => {
    const urls = openedBlobUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  const pickFolder = async () => {
    setScanning(true);
    setSchemaWarnings([]);
    try {
      const electronRes = await openFolderWithElectronFs(ctx.db);
      if (electronRes) {
        setSource(electronRes.source);
        const list = await electronRes.source.list();
        setEntries(list);
        setSchemaWarnings(electronRes.schemaWarnings);
        setNeedsPermission(false);
        setRememberedLabel(electronRes.source.folderLabel);
        ctx.showToast(`Indexed ${list.length} papers from ${electronRes.source.folderLabel}.`);
        return;
      }

      if (supportsFileSystemAccess()) {
        const res = await openFolderWithFileSystemAccess(ctx.db);
        const list = await res.source.list();
        setSource(res.source);
        setEntries(list);
        setSchemaWarnings(res.schemaWarnings);
        setNeedsPermission(false);
        setRememberedLabel(res.source.folderLabel);
        ctx.showToast(`Indexed ${list.length} papers from "${res.source.folderLabel}".`);
      } else {
        fallbackInputRef.current?.click();
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        ctx.showToast(String((err as Error)?.message || 'Could not open folder.'));
      }
    } finally {
      setScanning(false);
    }
  };

  const handleFallbackFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fl = e.target.files;
    if (!fl || fl.length === 0) return;
    setScanning(true);
    try {
      const res = await openFolderFromFileList(fl, ctx.db);
      const list = await res.source.list();
      setSource(res.source);
      setEntries(list);
      setSchemaWarnings(res.schemaWarnings);
      setNeedsPermission(false);
      setRememberedLabel(res.source.folderLabel);
      ctx.showToast(`Indexed ${list.length} papers from "${res.source.folderLabel}".`);
    } finally {
      e.target.value = '';
      setScanning(false);
    }
  };

  const restorePermission = async () => {
    setScanning(true);
    try {
      const next = await requestSavedFolderPermission(ctx.db);
      if (next) {
        setSource(next);
        setEntries(await next.list());
        setNeedsPermission(false);
        ctx.showToast(`Reconnected folder "${next.folderLabel}".`);
      }
    } finally {
      setScanning(false);
    }
  };

  const openPaperInViewer = async (entry: PaperIndexEntry, openFullscreen = false) => {
    if (!source) return;
    setActivePaper(entry);
    setHubTab('viewer');
    setFullscreenExam(openFullscreen);
    setBlobError(null);
    timeUpNotifiedRef.current = false;
    try {
      const rawBlob = await source.open(entry.id);
      const isPdf = entry.file.toLowerCase().endsWith('.pdf') || entry.mimeType === 'application/pdf';
      const resolvedMime =
        rawBlob.type && rawBlob.type !== 'application/octet-stream'
          ? rawBlob.type
          : entry.mimeType && entry.mimeType !== 'application/octet-stream'
            ? entry.mimeType
            : isPdf
              ? 'application/pdf'
              : 'image/png';
      const typedBlob =
        rawBlob.type === resolvedMime ? rawBlob : new Blob([rawBlob], { type: resolvedMime });
      const url = URL.createObjectURL(typedBlob);
      openedBlobUrlsRef.current.add(url);
      setBlobUrl(url);
    } catch (err) {
      setBlobError(String((err as Error)?.message || 'Unable to open cached file.'));
      setBlobUrl(null);
    }
  };

  const updateEntryField = <K extends keyof PaperIndexEntry>(
    id: string,
    field: K,
    value: PaperIndexEntry[K]
  ) => {
    setEntries((prev) => {
      const next = prev.map((e) => {
        if (e.id !== id) return e;
        const updated = { ...e, [field]: value };
        if (field === 'examType') {
          if (value === 'provincial' || value === 'school') {
            updated.term = updated.term || 1;
          } else {
            delete updated.term;
          }
        }
        return updated;
      });
      source?.updateEntries(next);
      if (activePaper?.id === id) {
        const refreshed = next.find((x) => x.id === id);
        if (refreshed) setActivePaper(refreshed);
      }
      return next;
    });
  };

  const applyTimeLimitMinutes = (val: number) => {
    const clamped = clamp(Math.round(val) || 60, 5, 360);
    setLimitMin(clamped);
    setLimitMinDraft(String(clamped));
    setEndClock(addMinutesToClock(startClock, clamped));
    timeUpNotifiedRef.current = false;
  };

  const exportOrSaveIndex = async () => {
    const check = validatePapersIndexSchema(entries);
    if (!check.valid) {
      setSchemaWarnings(check.errors);
      ctx.showToast(`Index has ${check.errors.length} schema issue(s).`);
      return;
    }
    setSchemaWarnings([]);
    const wroteDirect = source ? await source.writePapersJsonIfWritable() : false;
    if (wroteDirect) {
      ctx.showToast('Saved validated papers.json directly into folder.');
      return;
    }
    const outcome = await saveTextExport({
      filename: 'papers.json',
      content: JSON.stringify(check.entries, null, 2),
      mimeType: 'application/json',
      filterName: 'Paper Hub Index JSON',
      extensions: ['json'],
    });
    if (outcome !== 'canceled') {
      ctx.showToast(
        outcome === 'saved'
          ? 'Saved validated papers.json to disk.'
          : 'Downloaded validated papers.json.'
      );
    }
  };

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      const normalizedKind = normalizePaperKind(e.kind) || 'full-paper';
      const et = e.examType || 'al';
      if (subjectFilter !== 'All' && canonicalizeSubjectName(e.subject, ctx.db) !== subjectFilter) {
        return false;
      }
      if (kindFilter !== 'all' && normalizedKind !== kindFilter) return false;
      if (examTypeFilter !== 'all' && et !== examTypeFilter) return false;
      if (!q) return true;
      return (
        e.file.toLowerCase().includes(q) ||
        e.subject.toLowerCase().includes(q) ||
        e.paper.toLowerCase().includes(q) ||
        String(e.year).includes(q) ||
        EXAM_TYPE_LABELS[et].toLowerCase().includes(q)
      );
    });
  }, [entries, query, subjectFilter, kindFilter, examTypeFilter, ctx.db]);

  const weakRanks = useMemo(
    () => computeWeakTopicRanks(ctx.db.paperAttempts || [], ctx.db.omrAttempts || []),
    [ctx.db.paperAttempts, ctx.db.omrAttempts]
  );

  const saveAttemptLog = () => {
    if (!activePaper) return;
    const cleaned = qLogs.filter((q) => q.max > 0);
    if (cleaned.length === 0) {
      ctx.showToast('Add at least one question with max marks > 0.');
      return;
    }
    const totalGot = Number(cleaned.reduce((a, b) => a + clamp(b.got, 0, b.max), 0).toFixed(2));
    const totalMax = Number(cleaned.reduce((a, b) => a + b.max, 0).toFixed(2));

    const attempt: PaperAttemptRecord = {
      id: `pa_${Date.now().toString(36)}`,
      paperId: activePaper.id,
      paperTitle: `${activePaper.subject} ${activePaper.year} ${activePaper.paper}`,
      subject: canonicalizeSubjectName(activePaper.subject, ctx.db),
      year: activePaper.year,
      kind: normalizePaperKind(activePaper.kind) || 'full-paper',
      examType: activePaper.examType || 'al',
      term: activePaper.term,
      durationSec: timerElapsedSec,
      questions: cleaned.map((q) => ({
        ...q,
        topic: q.topic.trim() || 'General',
        got: clamp(Number(q.got) || 0, 0, q.max),
      })),
      totalGot,
      totalMax,
      takenAt: Date.now(),
    };

    ctx.mutateDb((draft, p) => practice.logPaperHubAttempt(draft, { attempt }, p));
    if (linkedBlock && activePaper) {
      ctx.onPausePaperHubSession?.(activePaper.id);
    }
    setLocalTimerRunning(false);
    ctx.showToast(
      lang === 'si'
        ? `ලකුණු ${attempt.totalGot}/${attempt.totalMax} සුරකින ලදී.`
        : `Logged ${attempt.totalGot}/${attempt.totalMax} marks & updated weak-topic ranking.`
    );
  };

  const sendWeakTopicToFsrs = (subject: string, topic: string, promptSummary: string) => {
    const card: FsrsCard = {
      id: `fc_ph_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      subject: canonicalizeSubjectName(subject, ctx.db),
      tags: ['paper-hub', topic.toLowerCase().replace(/\s+/g, '-')],
      front: `[${topic}] Review lost-mark question: ${promptSummary}`,
      back: `Target weak topic (${topic}) — verify key definitions, equations, and marking scheme steps.`,
      stability: 0.4,
      difficulty: 5,
      elapsedDays: 0,
      scheduledDays: 0,
      reps: 0,
      lapses: 0,
      state: 'new',
      dueAt: 0,
    };
    ctx.mutateDb((draft) => practice.prependFsrsCards(draft, { cards: [card] }));
    ctx.showToast(
      lang === 'si'
        ? `"${topic}" මතක කාඩ්පත එක් කළා.`
        : `Added "${topic}" card to FSRS deck.`
    );
  };

  const sendWeakTopicToMistakes = (subject: string, topic: string, lostMarks: number, promptSummary: string) => {
    const entry: MistakeEntry = {
      id: `mk_ph_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      subject: canonicalizeSubjectName(subject, ctx.db),
      topic,
      prompt: promptSummary,
      userAns: `Lost ${lostMarks} marks`,
      expectedAns: 'Full marking scheme points',
      errorType: 'concept_gap',
      reason: `Paper Hub lost marks on ${topic} (${promptSummary})`,
      createdAt: Date.now(),
    };
    ctx.mutateDb((draft) => practice.logPaperHubMistake(draft, { entry }));
    ctx.showToast(
      lang === 'si'
        ? `"${topic}" වැරදි පොතට එක් කළා.`
        : `Logged "${topic}" into Mistake Notebook.`
    );
  };

  const toggleTimer = () => {
    if (!activePaper && !timerRunning) {
      ctx.showToast(
        lang === 'si'
          ? 'ප්‍රථමයෙන් ලැයිස්තුවෙන් ප්‍රශ්න පත්‍රයක් විවෘත කරන්න.'
          : 'Open a paper from Index first to run the timed exam guard.'
      );
      return;
    }
    if (timerRunning) {
      if (ctx.onPausePaperHubSession && activePaper) {
        ctx.onPausePaperHubSession(activePaper.id);
      }
      setLocalTimerRunning(false);
      return;
    }
    if (remainingSec === 0) {
      setLocalElapsedSec(0);
      timeUpNotifiedRef.current = false;
    }
    if (activePaper) {
      if (ctx.onStartPaperHubSession) {
        ctx.onStartPaperHubSession({
          paperId: activePaper.id,
          title: `${getSubjectLabelI18n(activePaper.subject, lang, activePaper.subject)} ${activePaper.year} · ${activePaper.paper}`,
          subject: canonicalizeSubjectName(activePaper.subject, ctx.db),
          durationMin: limitMin,
        });
      } else {
        setLocalTimerRunning(true);
      }
      if (normalizePaperKind(activePaper.kind) !== 'marking-scheme') {
        setFullscreenExam(true);
      }
    } else {
      setLocalTimerRunning(true);
    }
  };

  const resetTimer = () => {
    if (ctx.onPausePaperHubSession && activePaper) {
      ctx.onPausePaperHubSession(activePaper.id);
    }
    setLocalTimerRunning(false);
    setLocalElapsedSec(0);
    timeUpNotifiedRef.current = false;
  };

  const completePaperBlock = () => {
    if (!activePaper) return;
    if (ctx.onDonePaperHubSession) {
      const ok = ctx.onDonePaperHubSession(activePaper.id);
      if (ok) {
        setLocalTimerRunning(false);
        setFullscreenExam(false);
      }
    } else {
      setLocalTimerRunning(false);
      setFullscreenExam(false);
      ctx.showToast(t('common.completed'));
    }
  };

  const [viewerTall, setViewerTall] = useState(false);

  const renderPaperStage = (fullHeight: boolean) => {
    if (!activePaper) {
      return (
        <div className="flex h-80 items-center justify-center px-4 text-center text-xs text-slate-500 dark:text-slate-400">
          {t('paperHub.selectPaper')}
        </div>
      );
    }
    if (blobError) {
      return (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-600 dark:text-rose-300">
          {blobError}
        </div>
      );
    }
    if (!blobUrl) {
      return (
        <div className="flex h-80 items-center justify-center text-xs text-slate-500 dark:text-slate-400">
          {t('common.loading')}
        </div>
      );
    }
    const isPdf =
      activePaper.mimeType === 'application/pdf' ||
      activePaper.file.toLowerCase().endsWith('.pdf');
    const isImage = !isPdf && activePaper.mimeType?.startsWith('image/');
    const frameHeightCls = fullHeight
      ? 'h-full min-h-[72vh]'
      : viewerTall
        ? 'h-[780px]'
        : 'h-[560px]';

    return (
      <div className="space-y-2">
        <div className="glass-subtle flex flex-wrap items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[11px]">
          <span className="truncate font-mono text-slate-600 dark:text-slate-300">
            {activePaper.file}
          </span>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {!fullHeight && (
              <button
                type="button"
                onClick={() => setViewerTall((v) => !v)}
                className="glass-panel rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
              >
                {viewerTall
                  ? lang === 'si' ? 'සාමාන්‍ය උස' : 'Standard'
                  : lang === 'si' ? 'විශාල උස' : 'Tall View'}
              </button>
            )}
            <a
              href={blobUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-panel inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
            >
              <ExternalLink className="h-3 w-3" />
              {lang === 'si' ? 'නව පටිත්තේ' : 'New Tab'}
            </a>
            <a
              href={blobUrl}
              download={activePaper.file}
              className="glass-panel inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
            >
              <Download className="h-3 w-3" />
              {lang === 'si' ? 'බාගත' : 'Save'}
            </a>
          </div>
        </div>
        {isImage ? (
          <img
            src={blobUrl}
            alt={activePaper.file}
            className={`${fullHeight ? 'h-full' : viewerTall ? 'max-h-[780px]' : 'max-h-[560px]'} w-full rounded-xl bg-slate-100 object-contain dark:bg-slate-950`}
          />
        ) : (
          <object
            data={`${blobUrl}#view=FitH`}
            type="application/pdf"
            aria-label={activePaper.file}
            className={`${frameHeightCls} w-full rounded-xl border border-slate-300/60 bg-white dark:border-white/10 dark:bg-slate-950`}
          >
            <iframe
              src={blobUrl}
              title={activePaper.file}
              className={`${frameHeightCls} w-full rounded-xl border border-slate-300/60 bg-white dark:border-white/10 dark:bg-slate-950`}
            />
          </object>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <input
        ref={fallbackInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => void handleFallbackFiles(e)}
      />

      {/* Fullscreen Timed Exam Split Mode (PDF + Live Countdown + Focus Guard + Embedded OMR Sheet) */}
      {fullscreenExam && activePaper && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 backdrop-blur-xl text-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <FileText className="h-4 w-4 accent-text shrink-0" />
              <span className="font-semibold text-sm text-white truncate">
                {getSubjectLabelI18n(activePaper.subject, lang, activePaper.subject)} {activePaper.year} · {activePaper.paper}
              </span>
              <span className="rounded-lg border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                {examTypeBadgeLabel(activePaper, lang)}
              </span>
              <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-400">
                {getKindLabel(normalizePaperKind(activePaper.kind) || 'full-paper', lang)} ·{' '}
                {lang === 'si'
                  ? activePaper.medium === 'Sinhala'
                    ? 'සිංහල'
                    : activePaper.medium === 'Tamil'
                      ? 'දෙමළ'
                      : 'ඉංග්‍රීසි'
                  : activePaper.medium}
              </span>
              <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
                {startClock}–{endClock}
              </span>
              {timerRunning && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {t('paperHub.focusGuardActive')}
                </span>
              )}
            </div>

            <div className="row-wrap">
              <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-900/90 px-3 py-1.5">
                <Clock className={`h-4 w-4 ${timerRunning ? 'text-amber-400' : 'text-slate-400'}`} />
                <span className="font-mono text-base font-bold tabular-nums text-white">
                  {fmtDuration(remainingSec)}
                </span>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  ({fmtDuration(timerElapsedSec)} {t('timer.elapsed')})
                </span>
              </div>
              <button
                type="button"
                onClick={toggleTimer}
                className="accent-btn inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {timerRunning ? t('paperHub.pauseExam') : t('common.start')}
              </button>
              {linkedBlock && (
                <button
                  type="button"
                  onClick={completePaperBlock}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t('paperHub.completeExam')}
                </button>
              )}
              <button
                type="button"
                onClick={resetTimer}
                title={t('common.reset')}
                className="rounded-lg border border-white/15 bg-white/5 p-2 text-slate-300 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setFullscreenExam(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                {t('common.exitFullscreen')}
              </button>
            </div>
          </div>

          <div className="grid flex-1 min-h-0 grid-cols-1 gap-4 overflow-hidden p-4 lg:grid-cols-12">
            <div className="flex min-h-0 flex-col lg:col-span-7">
              {renderPaperStage(true)}
            </div>
            <div className="min-h-0 overflow-y-auto pr-1 lg:col-span-5">
              <OmrSheetWorkspace
                ctx={ctx}
                initialTitle={`${getSubjectLabelI18n(activePaper.subject, lang, activePaper.subject)} ${activePaper.year} · ${activePaper.paper}`}
                initialSubject={canonicalizeSubjectName(activePaper.subject, ctx.db)}
                initialPaperId={activePaper.id}
                compact
                hideHeaderTimer
              />
            </div>
          </div>
        </div>
      )}

      {/* Header & Folder Source Bar */}
      <section className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="row-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <FolderOpen className="accent-text h-4 w-4 shrink-0" />
            <span>{t('paperHub.title')}</span>
            {rememberedLabel && (
              <span className="truncate font-mono text-xs font-normal text-slate-500 dark:text-slate-400">
                · {rememberedLabel} ({entries.length})
              </span>
            )}
          </div>
          <div className="row-wrap">
            {needsPermission && (
              <button
                type="button"
                onClick={() => void restorePermission()}
                className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-400 whitespace-nowrap"
              >
                {lang === 'si' ? 'ෆෝල්ඩර කියවීමේ අවසරය දෙන්න' : 'Grant Folder Read Access'}
              </button>
            )}
            <button
              type="button"
              disabled={scanning}
              onClick={() => void pickFolder()}
              className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              {scanning
                ? lang === 'si'
                  ? 'පරිලෝකනය වෙමින්…'
                  : 'Scanning…'
                : source
                  ? lang === 'si'
                    ? 'ෆෝල්ඩරය මාරු කරන්න'
                    : 'Change Folder'
                  : lang === 'si'
                    ? 'ප්‍රශ්න පත්‍ර ෆෝල්ඩරය තෝරන්න'
                    : 'Pick Papers Folder'}
            </button>
            {entries.length > 0 && (
              <button
                type="button"
                onClick={() => void exportOrSaveIndex()}
                className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                {lang === 'si' ? 'සුචිය සුරකින්න' : 'Save papers.json'}
              </button>
            )}
          </div>
        </div>

        <div className="glass-subtle inline-flex flex-wrap items-center gap-1 rounded-xl p-1 text-xs">
          {(
            [
              [
                'browse',
                lang === 'si' ? `ලැයිස්තුව (${entries.length})` : `Index (${entries.length})`,
                FileText,
              ],
              [
                'viewer',
                activePaper
                  ? `${lang === 'si' ? 'දසුන' : 'Viewer'}: ${activePaper.year}`
                  : lang === 'si'
                    ? 'දසුන හා කාල ගණකය'
                    : 'PDF Viewer & Timer',
                Layers,
              ],
              [
                'weak_topics',
                lang === 'si' ? `දුර්වල මාතෘකා (${weakRanks.length})` : `Weak Topics (${weakRanks.length})`,
                Sparkles,
              ],
            ] as Array<[HubTab, string, React.ComponentType<{ className?: string }>]>
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              onClick={() => setHubTab(k)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium whitespace-nowrap transition-all duration-200 ${
                hubTab === k
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {schemaWarnings.length > 0 && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertCircle className="h-3.5 w-3.5" />
              {lang === 'si' ? `සැකසුම් දැනුම්දීම් (${schemaWarnings.length})` : `Schema notices (${schemaWarnings.length})`}
            </div>
            <div className="max-h-20 overflow-y-auto font-mono text-[11px]">
              {schemaWarnings.map((w, idx) => (
                <div key={idx}>{w}</div>
              ))}
            </div>
          </div>
        )}
      </section>

      {hubTab === 'browse' && (
        <section className="glass-panel rounded-2xl p-4 space-y-3">
          {entries.length === 0 ? (
            <div className="glass-subtle rounded-xl p-6 text-center space-y-3">
              <p className="muted-xs">
                {t('paperHub.subtitle')}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void pickFolder()}
                  className="accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  <FolderOpen className="h-4 w-4" />
                  {lang === 'si' ? 'දේශීය ෆෝල්ඩරය තෝරන්න' : 'Choose Local Folder'}
                </button>
                {!supportsFileSystemAccess() && (
                  <button
                    type="button"
                    onClick={() => fallbackInputRef.current?.click()}
                    className="glass-panel rounded-xl px-4 py-2 text-xs font-medium"
                  >
                    {t('common.upload')}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="row-wrap">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      lang === 'si'
                        ? 'ගොනු නාමය, වර්ෂය හෝ ප්‍රශ්න පත්‍රය අනුව සොයන්න...'
                        : 'Filter by filename, year, or paper...'
                    }
                    className="w-full rounded-xl border border-slate-300/70 bg-white/80 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                </div>
                <AppSelect
                  value={subjectFilter}
                  onValueChange={setSubjectFilter}
                  ariaLabel={t('common.subject')}
                  options={[
                    { value: 'All', label: t('syllabus.allSubjects') },
                    ...canonicalSubjects.map((s) => ({
                      value: s,
                      label: getSubjectLabelI18n(s, lang, s),
                    })),
                  ]}
                />
                <AppSelect
                  value={examTypeFilter}
                  onValueChange={(val) => setExamTypeFilter(val as 'all' | PaperExamType)}
                  ariaLabel={lang === 'si' ? 'විභාගය' : 'Exam type'}
                  options={[
                    { value: 'all', label: lang === 'si' ? 'සියලු විභාග' : 'All Exams' },
                    { value: 'al', label: t('paperHub.type.al') },
                    { value: 'provincial', label: t('paperHub.type.provincial') },
                    { value: 'school', label: t('paperHub.type.school') },
                    { value: 'mock', label: t('paperHub.type.mock') },
                  ]}
                />
                <AppSelect
                  value={kindFilter}
                  onValueChange={(val) => setKindFilter(val as 'all' | PaperKind)}
                  ariaLabel={t('paperHub.pdfKind')}
                  options={[
                    { value: 'all', label: t('common.all') },
                    { value: 'full-paper', label: t('paperHub.kind.full') },
                    { value: 'marking-scheme', label: t('paperHub.kind.ms') },
                    { value: 'paper-and-ms', label: t('paperHub.kind.both') },
                  ]}
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-2">{lang === 'si' ? 'ගොනුව' : 'File'}</th>
                      <th className="py-2 px-2">{t('common.subject')}</th>
                      <th className="py-2 px-2">{lang === 'si' ? 'විභාගය / වාරය' : 'Exam / Term'}</th>
                      <th className="py-2 px-2">{t('common.year')}</th>
                      <th className="py-2 px-2">{t('paperHub.pdfKind')}</th>
                      <th className="py-2 px-2">{lang === 'si' ? 'මාධ්‍යය' : 'Medium'}</th>
                      <th className="py-2 pl-2 text-right">{lang === 'si' ? 'ක්‍රියා' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredEntries.map((item) => {
                      const normKind = normalizePaperKind(item.kind) || 'full-paper';
                      const et = item.examType || 'al';
                      return (
                        <tr key={item.id} className="hover:bg-white/5">
                          <td className="py-2 pr-2 max-w-[200px]">
                            <div className="truncate font-medium text-slate-900 dark:text-slate-100" title={item.file}>
                              {item.file}
                            </div>
                            <div className="font-mono text-[10px] text-slate-500" title={item.sha256}>
                              {item.sha256.slice(0, 10)}…
                            </div>
                          </td>
                          <td className="py-2 px-2">
                            <AppSelect
                              value={canonicalizeSubjectName(item.subject, ctx.db)}
                              onValueChange={(val) => updateEntryField(item.id, 'subject', val)}
                              ariaLabel={t('common.subject')}
                              title={t('common.subject')}
                              size="xs"
                              className={et === 'mock' ? 'ring-1 ring-[var(--accent-primary)]' : ''}
                              options={canonicalSubjects.map((s) => ({
                                value: s,
                                label: getSubjectLabelI18n(s, lang, s),
                              }))}
                            />
                          </td>
                          <td className="py-2 px-2">
                            <div className="flex items-center gap-1">
                              <AppSelect
                                value={et}
                                onValueChange={(val) =>
                                  updateEntryField(item.id, 'examType', val as PaperExamType)
                                }
                                ariaLabel={lang === 'si' ? 'විභාගය' : 'Exam'}
                                size="xs"
                                options={[
                                  { value: 'al', label: t('paperHub.type.al') },
                                  { value: 'provincial', label: t('paperHub.type.provincial') },
                                  { value: 'school', label: t('paperHub.type.school') },
                                  { value: 'mock', label: t('paperHub.type.mock') },
                                ]}
                              />
                              {(et === 'provincial' || et === 'school') && (
                                <AppSelect
                                  value={String(item.term || 1)}
                                  onValueChange={(val) =>
                                    updateEntryField(
                                      item.id,
                                      'term',
                                      (Number(val) as 1 | 2 | 3) || 1
                                    )
                                  }
                                  ariaLabel={t('common.term')}
                                  size="xs"
                                  className="font-mono"
                                  options={[
                                    { value: '1', label: lang === 'si' ? 'වාරය 1' : 'T1' },
                                    { value: '2', label: lang === 'si' ? 'වාරය 2' : 'T2' },
                                    { value: '3', label: lang === 'si' ? 'වාරය 3' : 'T3' },
                                  ]}
                                />
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              min={1970}
                              max={2099}
                              value={item.year}
                              onChange={(e) =>
                                updateEntryField(
                                  item.id,
                                  'year',
                                  clamp(Number(e.target.value) || item.year, 1970, 2099)
                                )
                              }
                              className="glass-subtle w-16 rounded-lg px-2 py-1 font-mono text-xs tabular-nums"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <AppSelect
                              value={normKind}
                              onValueChange={(val) =>
                                updateEntryField(item.id, 'kind', val as PaperKind)
                              }
                              ariaLabel={t('paperHub.pdfKind')}
                              size="xs"
                              options={[
                                { value: 'full-paper', label: t('paperHub.kind.full') },
                                { value: 'marking-scheme', label: t('paperHub.kind.ms') },
                                { value: 'paper-and-ms', label: t('paperHub.kind.both') },
                              ]}
                            />
                          </td>
                          <td className="py-2 px-2">
                            <AppSelect
                              value={item.medium}
                              onValueChange={(val) => updateEntryField(item.id, 'medium', val)}
                              ariaLabel={lang === 'si' ? 'මාධ්‍යය' : 'Medium'}
                              size="xs"
                              options={[
                                { value: 'English', label: lang === 'si' ? 'ඉංග්‍රීසි' : 'English' },
                                { value: 'Sinhala', label: lang === 'si' ? 'සිංහල' : 'Sinhala' },
                                { value: 'Tamil', label: lang === 'si' ? 'දෙමළ' : 'Tamil' },
                              ]}
                            />
                          </td>
                          <td className="py-2 pl-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void openPaperInViewer(item, false)}
                                className="accent-btn rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                              >
                                {t('common.open')}
                              </button>
                              {normKind !== 'marking-scheme' && (
                                <button
                                  type="button"
                                  onClick={() => void openPaperInViewer(item, true)}
                                  className="glass-subtle rounded-lg px-2 py-1 text-[11px] font-medium accent-text"
                                  title={t('paperHub.openWithOmr')}
                                >
                                  {lang === 'si' ? 'විභාගය' : 'Exam'}
                                </button>
                              )}
                              {normKind !== 'marking-scheme' && ctx.onNavigateTool && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    queuePaperForOmr({
                                      paperId: item.id,
                                      paperTitle: `${getSubjectLabelI18n(item.subject, lang, item.subject)} ${item.year} ${item.paper}`,
                                      subject: canonicalizeSubjectName(item.subject, ctx.db),
                                    });
                                    ctx.onNavigateTool?.('omr_sheet');
                                  }}
                                  className="glass-subtle rounded-lg px-2 py-1 text-[11px] font-medium text-slate-400 hover:text-white"
                                >
                                  {lang === 'si' ? 'බහුවරණ' : 'OMR'}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {hubTab === 'viewer' && (
        <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-12">
          {/* PDF / Image Stage */}
          <section className="glass-panel rounded-2xl p-3 @3xl:col-span-7 space-y-2">
            {!activePaper ? (
              <div className="flex h-80 items-center justify-center px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('paperHub.selectPaper')}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                  <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {getSubjectLabelI18n(activePaper.subject, lang, activePaper.subject)} {activePaper.year} · {activePaper.paper}
                    </span>
                    <span className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                      {examTypeBadgeLabel(activePaper, lang)}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      ({getKindLabel(normalizePaperKind(activePaper.kind) || 'full-paper', lang)} ·{' '}
                      {lang === 'si'
                        ? activePaper.medium === 'Sinhala'
                          ? 'සිංහල'
                          : activePaper.medium === 'Tamil'
                            ? 'දෙමළ'
                            : 'ඉංග්‍රීසි'
                        : activePaper.medium}
                      )
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFullscreenExam(true)}
                      className="accent-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      {t('paperHub.openWithOmr')}
                    </button>
                    {normalizePaperKind(activePaper.kind) !== 'marking-scheme' && ctx.onNavigateTool && (
                      <button
                        type="button"
                        onClick={() => {
                          queuePaperForOmr({
                            paperId: activePaper.id,
                            paperTitle: `${getSubjectLabelI18n(activePaper.subject, lang, activePaper.subject)} ${activePaper.year} ${activePaper.paper}`,
                            subject: canonicalizeSubjectName(activePaper.subject, ctx.db),
                          });
                          ctx.onNavigateTool?.('omr_sheet');
                        }}
                        className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold accent-text"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        {t('tool.omr_sheet.title')}
                      </button>
                    )}
                  </div>
                </div>
                {renderPaperStage(false)}
              </>
            )}
          </section>

          {/* Countdown Timer + Focus Guard + Question Marks & Topics Logger */}
          <section className="glass-panel rounded-2xl p-4 @3xl:col-span-5 space-y-4">
            <div className="glass-subtle rounded-xl p-3 space-y-2.5">
              <div className="row-between">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{lang === 'si' ? 'ප්‍රශ්න පත්‍ර කාල ගණකය' : 'Paper Countdown'}</span>
                    <span className="font-mono text-[10px]">
                      ({fmtDuration(timerElapsedSec)} {t('timer.elapsed')})
                    </span>
                    {linkedBlock && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                        {t('paperHub.linkedToSchedule')}
                      </span>
                    )}
                  </div>
                  <div
                    className={`font-mono text-2xl font-bold tabular-nums ${
                      remainingSec === 0 && timerElapsedSec > 0
                        ? 'text-rose-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {fmtDuration(remainingSec)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleTimer}
                    className="accent-btn inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold"
                  >
                    {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {timerRunning ? t('paperHub.pauseExam') : t('paperHub.startExam')}
                  </button>
                  {linkedBlock && (
                    <button
                      type="button"
                      onClick={completePaperBlock}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t('paperHub.completeExam')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetTimer}
                    title={t('common.reset')}
                    className="glass-panel rounded-lg p-1.5 text-slate-400 hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Time Range Selector: Presets + Minutes + Start–End Clocks */}
              <div className="space-y-2 border-t border-white/10 pt-2 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-slate-400 mr-0.5">{t('paperHub.timeRange')}:</span>
                    {([30, 60, 120, 180] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => applyTimeLimitMinutes(m)}
                        className={`rounded-md border px-2 py-0.5 font-mono transition-all ${
                          limitMin === m
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-white'
                            : 'border-transparent bg-white/5 text-slate-400 hover:text-white'
                        }`}
                      >
                        {m}{t('common.minutesShort')}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={5}
                      max={360}
                      value={limitMinDraft}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setLimitMinDraft(raw);
                        const parsed = Number(raw);
                        if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 360) {
                          applyTimeLimitMinutes(parsed);
                        }
                      }}
                      onBlur={() => applyTimeLimitMinutes(Number(limitMinDraft) || limitMin)}
                      aria-label={t('paperHub.timeRange')}
                      className="w-14 rounded-md border border-white/15 bg-slate-950/60 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-white"
                    />
                    <span className="text-slate-400">{t('common.min')}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <label className="inline-flex items-center gap-1 text-slate-400">
                    <span>{t('paperHub.startClock')}:</span>
                    <input
                      type="time"
                      value={startClock}
                      onChange={(e) => {
                        const nextStart = e.target.value;
                        if (!nextStart) return;
                        setStartClock(nextStart);
                        const mins = diffClockMinutes(nextStart, endClock);
                        setLimitMin(mins);
                        setLimitMinDraft(String(mins));
                      }}
                      className="rounded-md border border-white/15 bg-slate-950/60 px-1.5 py-0.5 font-mono text-[11px] text-white"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1 text-slate-400">
                    <span>{t('paperHub.endClock')}:</span>
                    <input
                      type="time"
                      value={endClock}
                      onChange={(e) => {
                        const nextEnd = e.target.value;
                        if (!nextEnd) return;
                        setEndClock(nextEnd);
                        const mins = diffClockMinutes(startClock, nextEnd);
                        setLimitMin(mins);
                        setLimitMinDraft(String(mins));
                      }}
                      className="rounded-md border border-white/15 bg-slate-950/60 px-1.5 py-0.5 font-mono text-[11px] text-white"
                    />
                  </label>
                </div>
              </div>

              {timerRunning && (
                <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-medium text-amber-300">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>{t('paperHub.focusGuardActive')}</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {lang === 'si' ? 'ප්‍රශ්නය අනුව ලකුණු හා මාතෘකා' : 'Marks & Topics Per Question'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setQLogs((prev) => [
                      ...prev,
                      {
                        qNum: (prev[prev.length - 1]?.qNum || 0) + 1,
                        topic: prev[prev.length - 1]?.topic || (lang === 'si' ? 'පොදු' : 'General'),
                        got: 0,
                        max: 10,
                      },
                    ])
                  }
                  className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-slate-700 dark:text-slate-200"
                >
                  <Plus className="h-3 w-3" />
                  {lang === 'si' ? 'පේළියක්' : 'Row'}
                </button>
              </div>

              <div className="grid grid-cols-12 gap-1.5 px-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <span className="col-span-2">{lang === 'si' ? 'අංකය' : 'Q#'}</span>
                <span className="col-span-5">{lang === 'si' ? 'මාතෘකාව' : 'Topic'}</span>
                <span className="col-span-2">{t('marks.got')}</span>
                <span className="col-span-2">{t('marks.total')}</span>
                <span className="col-span-1" />
              </div>

              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {qLogs.map((row, idx) => (
                  <div key={idx} className="glass-subtle grid grid-cols-12 items-center gap-1.5 rounded-xl p-2 text-xs">
                    <input
                      type="number"
                      min={1}
                      value={row.qNum}
                      onChange={(e) =>
                        setQLogs((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, qNum: Number(e.target.value) || 1 } : r))
                        )
                      }
                      aria-label={lang === 'si' ? 'ප්‍රශ්න අංකය' : 'Question number'}
                      className="col-span-2 rounded border border-white/10 bg-slate-950/50 px-1.5 py-1 font-mono text-xs tabular-nums"
                    />
                    <input
                      type="text"
                      value={row.topic}
                      onChange={(e) =>
                        setQLogs((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, topic: e.target.value } : r))
                        )
                      }
                      placeholder={lang === 'si' ? 'මාතෘකාව' : 'Topic'}
                      className="col-span-5 rounded border border-white/10 bg-slate-950/50 px-2 py-1 text-xs"
                    />
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={row.got}
                      onChange={(e) =>
                        setQLogs((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, got: Number(e.target.value) || 0 } : r))
                        )
                      }
                      aria-label={t('marks.got')}
                      className="col-span-2 rounded border border-white/10 bg-slate-950/50 px-1.5 py-1 font-mono text-xs tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.5"
                      min={1}
                      value={row.max}
                      onChange={(e) =>
                        setQLogs((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, max: Number(e.target.value) || 1 } : r))
                        )
                      }
                      aria-label={t('marks.total')}
                      className="col-span-2 rounded border border-white/10 bg-slate-950/50 px-1.5 py-1 font-mono text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => setQLogs((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 text-slate-400 hover:text-rose-500"
                      title={t('common.remove')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={!activePaper}
                onClick={saveAttemptLog}
                className="accent-btn inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" />
                {lang === 'si' ? 'ලකුණු සුරැක දුර්වල මාතෘකා ගණනය කරන්න' : 'Save Paper Attempt & Rank Weak Topics'}
              </button>
            </div>
          </section>
        </div>
      )}

      {hubTab === 'weak_topics' && (
        <section className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                {lang === 'si'
                  ? 'දුර්වල මාතෘකා අනුපිළිවෙල (වාර ගණන × අහිමි ලකුණු)'
                  : 'Weak-Topic Ranking (Frequency × Marks Lost)'}
              </h4>
              <p className="text-slate-500 dark:text-slate-400">
                {lang === 'si'
                  ? 'ප්‍රශ්න පත්‍ර හා බහුවරණ පිළිතුරු පත්‍ර වල අඩු ලකුණු අනුව ස්වයංක්‍රීයව ගණනය කෙරේ.'
                  : 'Computed transparently from Paper Hub & OMR lost-mark questions.'}
              </p>
            </div>
            {weakRanks.length > 0 && ctx.onNavigateTool && (
              <button
                type="button"
                onClick={() => ctx.onNavigateTool?.('mock_exam')}
                className="accent-btn rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
              >
                {lang === 'si' ? 'දුර්වල මාතෘකා අනුකරණ විභාගයක් සාදන්න' : 'Build Weak-Topic Mock Exam'}
              </button>
            )}
          </div>

          {weakRanks.length === 0 ? (
            <div className="glass-subtle rounded-xl p-5 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'si'
                ? 'තවම අහිමි වූ ලකුණු වාර්තා නොමැත. ප්‍රශ්න පත්‍ර දසුනේ ලකුණු ඇතුළත් කරන්න හෝ බහුවරණ පත්‍රය පරීක්ෂා කරන්න.'
                : 'No lost-mark logs recorded yet. Log question marks in Viewer or grade an OMR sheet to rank weak topics.'}
            </div>
          ) : (
            <div className="space-y-2">
              {weakRanks.map((w, idx) => (
                <div key={`${w.subject}_${w.topic}`} className="glass-subtle rounded-xl p-3 space-y-2 text-xs">
                  <div className="row-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-rose-400">#{idx + 1}</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {getSubjectLabelI18n(w.subject, lang, w.subject)} · {w.topic}
                      </span>
                    </div>
                    <span className="font-mono font-semibold tabular-nums text-amber-400">
                      {w.working}
                    </span>
                  </div>
                  <div className="row-between">
                    <span className="muted-2xs">
                      {w.samplePrompts[0]
                        ? `${w.samplePrompts[0].paperTitle} · ${w.samplePrompts[0].qNum} (-${w.samplePrompts[0].lostMarks})`
                        : ''}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          sendWeakTopicToFsrs(
                            w.subject,
                            w.topic,
                            w.samplePrompts.map((s) => `${s.paperTitle} · ${s.qNum}`).join(', ')
                          )
                        }
                        className="glass-panel inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold accent-text"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {lang === 'si' ? 'මතක පුහුණුවට යවන්න' : 'Send to FSRS'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          sendWeakTopicToMistakes(
                            w.subject,
                            w.topic,
                            w.marksLost,
                            w.samplePrompts.map((s) => `${s.paperTitle} · ${s.qNum}`).join(', ')
                          )
                        }
                        className="glass-panel rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                      >
                        {lang === 'si' ? 'වැරදි සටහනට එක් කරන්න' : 'Log to Mistakes'}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export const paperHubToolPlugin: ToolPlugin = {
  id: 'paper_hub',
  name: 'Paper Hub',
  shortName: 'Papers',
  subtitle: 'Local folder PDFs, index & weak topics',
  description:
    'Pick a local past-paper folder (remembered across sessions), build/validate papers.json with SHA-256 IndexedDB caching, solve PDFs with countdown timer + Focus Guard + fullscreen OMR MCQ sheet, and rank weak topics.',
  category: 'exam',
  icon: FolderOpen,
  defaultEnabled: false,
  getStatus: ({ db, paperHubGuardActive }) => {
    const count = (db.paperAttempts || []).length;
    if (paperHubGuardActive) {
      return {
        label: 'Exam Guard',
        active: true,
      };
    }
    return {
      label: count > 0 ? `${count}` : 'Ready',
      active: false,
    };
  },
  render: (ctx) => <PaperHubPanel ctx={ctx} />,
};
