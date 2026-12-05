import { useCallback, useEffect, useRef, useState } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type {
  WakefulCalibration,
  WakefulController,
  WakefulHistoryEntry,
  WakefulHistoryFeatures,
  WakefulLogItem,
  WakefulMetrics,
  WakefulRotationSetting,
  WakefulSettings,
  WakefulStageState,
} from '../lib/controllerTypes.ts';
import type { Language } from '../lib/i18n.ts';
import { clamp } from '../lib/math.ts';
import { readJSON, writeJSON } from '../lib/safeStorage.ts';

export type {
  WakefulCalibration,
  WakefulController,
  WakefulHistoryEntry,
  WakefulHistoryFeatures,
  WakefulLogItem,
  WakefulMetrics,
  WakefulRotationSetting,
  WakefulSettings,
  WakefulStageState,
};

const DEFAULT_SETTINGS: WakefulSettings = {
  sRot: 'auto',
  cLearn: true,
  cRead: true,
  cReuse: true,
  cLost: true,
  sClose: 3,
  sThr: 55,
  sVol: 80,
};

const KEY = {
  set: 'wakeful_settings',
  cal: 'wakeful_cal',
  hist: 'wakeful_history',
} as const;

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const R_EYE = [33, 160, 158, 133, 153, 144];
const L_EYE = [362, 385, 387, 263, 373, 380];
const ROTS = [0, 90, 270, 180] as const;
const ROTNAME_EN: Record<number, string> = {
  0: 'upright',
  90: 'sideways (top left)',
  270: 'sideways (top right)',
  180: 'upside down',
};
const ROTNAME_SI: Record<number, string> = {
  0: 'සෘජු',
  90: 'වම් පසට ඇලවී',
  270: 'දකුණු පසට ඇලවී',
  180: 'උඩු යටිකුරු',
};
const getRotName = (rot: number, lang: Language) =>
  (lang === 'si' ? ROTNAME_SI[rot] : ROTNAME_EN[rot]) || `${rot}°`;

const IDLE_DEFAULT_EN =
  'Press Start Sleep Watch and allow the camera, then keep your eyes open for 3 seconds. Any head angle works, including sitting sideways or leaning.';
const IDLE_DEFAULT_SI =
  'නිදිමත හඳුනාගැනීම අරඹා කැමරාවට අවසර දී තත්පර 3 ක් ඇස් විවෘතව තබන්න. පැත්තට හැරී හෝ හේත්තු වී සිටියද හිසේ ඕනෑම කෝණයක් හඳුනාගනී.';

const WORKER_SRC =
  'const T={};onmessage=e=>{const d=e.data;if(d.stop){clearInterval(T[d.id]);clearTimeout(T[d.id]);delete T[d.id];return;}const f=()=>postMessage(d.id);T[d.id]=d.once?setTimeout(f,d.ms):setInterval(f,d.ms);};';

function openIdb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open('wakeful', 1);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains('kv')) {
        r.result.createObjectStore('kv');
      }
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function idbGet(k: string): Promise<ArrayBuffer | undefined> {
  const d = await openIdb();
  return new Promise((res, rej) => {
    const q = d.transaction('kv').objectStore('kv').get(k);
    q.onsuccess = () => res(q.result as ArrayBuffer | undefined);
    q.onerror = () => rej(q.error);
  });
}

async function idbSet(k: string, v: ArrayBuffer): Promise<void> {
  const d = await openIdb();
  return new Promise((res, rej) => {
    const t = d.transaction('kv', 'readwrite');
    t.objectStore('kv').put(v, k);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}

function loadStoredSettings(): WakefulSettings {
  const raw = readJSON<Partial<Record<keyof WakefulSettings, unknown>>>(KEY.set, {});
  return {
    sRot:
      raw.sRot === 'auto' ||
      raw.sRot === '0' ||
      raw.sRot === '90' ||
      raw.sRot === '270' ||
      raw.sRot === '180'
        ? raw.sRot
        : DEFAULT_SETTINGS.sRot,
    cLearn: raw.cLearn !== undefined ? Boolean(raw.cLearn) : DEFAULT_SETTINGS.cLearn,
    cRead: raw.cRead !== undefined ? Boolean(raw.cRead) : DEFAULT_SETTINGS.cRead,
    cReuse: raw.cReuse !== undefined ? Boolean(raw.cReuse) : DEFAULT_SETTINGS.cReuse,
    cLost: raw.cLost !== undefined ? Boolean(raw.cLost) : DEFAULT_SETTINGS.cLost,
    sClose: clamp(Number(raw.sClose) || DEFAULT_SETTINGS.sClose, 1, 8),
    sThr: clamp(Number(raw.sThr) || DEFAULT_SETTINGS.sThr, 30, 85),
    sVol: clamp(Number(raw.sVol) || DEFAULT_SETTINGS.sVol, 10, 100),
  };
}

function loadStoredCal(): WakefulCalibration | null {
  const raw = readJSON<WakefulCalibration | null>(KEY.cal, null);
  if (raw && typeof raw.ear === 'number' && raw.ear > 0) return raw;
  return null;
}

function loadStoredHist(): WakefulHistoryEntry[] {
  const raw = readJSON<unknown>(KEY.hist, []);
  if (!Array.isArray(raw)) return [];
  return raw.slice(-300).map((h, idx) => ({
    id: typeof h.id === 'string' ? h.id : `wh_${h.t || idx}_${idx}`,
    t: Number(h.t) || Date.now(),
    reason: String(h.reason || 'Alert'),
    rating: h.rating === 1 || h.rating === -1 ? h.rating : null,
    feat: h.feat || null,
  }));
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);
const ear = (p: Array<{ x: number; y: number }>, i: number[]) =>
  (dist(p[i[1]], p[i[5]]) + dist(p[i[2]], p[i[4]])) / (2 * dist(p[i[0]], p[i[3]]));
const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)] || 0.25;
};

interface PackedFace {
  p: Array<{ x: number; y: number }>;
  blink: number | null;
  look: number | null;
}

export function useWakeful(lang: Language = 'en'): WakefulController {
  const langRef = useRef<Language>(lang);
  langRef.current = lang;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const visibleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const probeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const zoomCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const motionCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [settings, setSettings] = useState<WakefulSettings>(() => loadStoredSettings());
  const settingsRef = useRef<WakefulSettings>(settings);
  settingsRef.current = settings;

  const [watching, setWatching] = useState(false);
  const [loadingModel, setLoadingModel] = useState(false);
  const [usingFile, setUsingFile] = useState(false);
  const [stageState, setStageState] = useState<WakefulStageState>('idle');
  const [bannerText, setBannerText] = useState('');
  const [idleError, setIdleError] = useState<{ type: 'blocked' } | { type: 'err'; detail: string } | null>(null);
  const idleText =
    idleError?.type === 'blocked'
      ? lang === 'si'
        ? 'කැමරාව අවහිර කර ඇත. බ්‍රවුසර ලිපින තීරුවෙන් කැමරා අවසරය ලබා දී නැවත අරඹන්න.'
        : 'Camera blocked. Allow camera access in your browser address bar, then press Start again.'
      : idleError?.type === 'err'
        ? lang === 'si'
          ? `ආරම්භ කිරීමට නොහැකි විය: ${idleError.detail}. කැමරා අවසරය සහ අන්තර්ජාල සබඳතාව පරීක්ෂා කරන්න.`
          : `Couldn’t start: ${idleError.detail}. Check camera access and internet connection (face model downloads on first load).`
        : lang === 'si'
          ? IDLE_DEFAULT_SI
          : IDLE_DEFAULT_EN;
  const [canRecalibrate, setCanRecalibrate] = useState(false);
  const [alerting, setAlerting] = useState(false);
  const [alertReason, setAlertReason] = useState('');
  const [activeAlertId, setActiveAlertId] = useState<string | null>(null);
  const [history, setHistory] = useState<WakefulHistoryEntry[]>(() => loadStoredHist());
  const [hasCalibration, setHasCalibration] = useState<boolean>(() => Boolean(loadStoredCal()));
  const [modelBytes, setModelBytes] = useState<number>(0);
  const [logs, setLogs] = useState<WakefulLogItem[]>([]);
  const [metrics, setMetrics] = useState<WakefulMetrics>({
    headPosText: '–',
    closedSecs: 0,
    closeTargetSecs: settings.sClose,
    perclos: null,
    lookDownPct: null,
    moving: null,
    closurePct: null,
    isClosedNow: false,
    lostSecs: 0,
  });

  // Mutable runtime refs for 20Hz loop & background worker ticking
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileUrlRef = useRef<string | null>(null);
  const tickTimerRef = useRef<number | null>(null);
  const alarmTimerRef = useRef<number | null>(null);
  const titleTimerRef = useRef<number | null>(null);
  const originalTitleRef = useRef<string>(
    typeof document !== 'undefined' ? document.title || 'Tantra Nous' : 'Tantra Nous'
  );

  const audioCtxRef = useRef<AudioContext | null>(null);
  const keepOscRef = useRef<OscillatorNode | null>(null);
  const globalMutedRef = useRef<boolean>(false);

  const workerRef = useRef<Worker | null>(null);
  const workerTidRef = useRef(0);
  const workerCbRef = useRef<Map<number, { fn: () => void; once?: boolean }>>(new Map());

  const calRef = useRef<{ ear: number } | null>(null);
  const calSamplesRef = useRef<number[]>([]);
  const calStartRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const closedTRef = useRef(0);
  const lostTRef = useRef(0);
  const winRef = useRef<Array<{ t: number; dt: number; c: number }>>([]);
  const awakeTRef = useRef(0);
  const alarmingRef = useRef(false);
  const silencedUntilRef = useRef(0);
  const curRotRef = useRef(0);
  const altIdxRef = useRef(0);
  const usingFileRef = useRef(false);
  const busyRef = useRef(false);
  const grabbedFrameRef = useRef<ImageBitmap | null>(null);
  const imageCaptureRef = useRef<{ grabFrame: () => Promise<ImageBitmap> } | null>(null);
  const lastBoxRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const lastBoxRotRef = useRef(0);
  const prevMotionGrayRef = useRef<Uint8Array | null>(null);
  const lastMoveRef = useRef(0);
  const lastFeatRef = useRef<WakefulHistoryFeatures | null>(null);
  const activeAlertIdRef = useRef<string | null>(null);
  const lastUiPushRef = useRef(0);
  const alarmStartRef = useRef(0);
  const lastSliderLogAtRef = useRef(0);
  const histRef = useRef<WakefulHistoryEntry[]>(history);
  histRef.current = history;

  const pushLog = useCallback((msg: string, alertId?: string) => {
    const timeStr = new Date().toLocaleTimeString();
    setLogs((prev) =>
      [{ id: `wl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, timeStr, msg, alertId }, ...prev].slice(0, 30)
    );
  }, []);

  const refreshSavedInfo = useCallback(async () => {
    setHasCalibration(Boolean(loadStoredCal()));
    try {
      const b = await idbGet('model');
      setModelBytes(b ? b.byteLength : 0);
    } catch {
      setModelBytes(0);
    }
  }, []);

  useEffect(() => {
    if (navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }
    void refreshSavedInfo();
  }, [refreshSavedInfo]);

  // Background-safe Web Worker timers
  useEffect(() => {
    let w: Worker | null = null;
    try {
      const blobUrl = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
      w = new Worker(blobUrl);
      URL.revokeObjectURL(blobUrl);
      w.onmessage = (e) => {
        const cb = workerCbRef.current.get(e.data);
        if (!cb) return;
        if (cb.once) workerCbRef.current.delete(e.data);
        cb.fn();
      };
      workerRef.current = w;
    } catch {
      workerRef.current = null;
    }
    return () => {
      if (w) w.terminate();
      workerRef.current = null;
      workerCbRef.current.clear();
    };
  }, []);

  const setBgTimer = useCallback((fn: () => void, ms: number, once?: boolean): number => {
    const w = workerRef.current;
    if (!w) {
      return once ? window.setTimeout(fn, ms) : window.setInterval(fn, ms);
    }
    const id = ++workerTidRef.current;
    workerCbRef.current.set(id, { fn, once });
    w.postMessage({ id, ms, once });
    return id;
  }, []);

  const clearBgTimer = useCallback((id: number | null) => {
    if (id === null) return;
    const w = workerRef.current;
    if (w && workerCbRef.current.has(id)) {
      workerCbRef.current.delete(id);
      w.postMessage({ id, stop: true });
    } else {
      window.clearTimeout(id);
      window.clearInterval(id);
    }
  }, []);

  const stopKeepAlive = useCallback(() => {
    if (keepOscRef.current) {
      try {
        keepOscRef.current.stop();
        keepOscRef.current.disconnect();
      } catch {
        // ignore already stopped
      }
      keepOscRef.current = null;
    }
  }, []);

  const ensureAudio = useCallback((withKeepAlive = false) => {
    if (!audioCtxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new Ctx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') void ctx.resume();
    if (withKeepAlive && !keepOscRef.current) {
      // Nearly inaudible 30Hz keepalive keeps background Web Worker + audio scheduling alive while watching
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      g.gain.value = 0.0003;
      o.frequency.value = 30;
      o.connect(g).connect(ctx.destination);
      o.start();
      keepOscRef.current = o;
    }
    return ctx;
  }, []);

  useEffect(() => {
    const onVis = () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'running') {
        void audioCtxRef.current.resume();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const playTone = useCallback(
    (f0: number, f1: number, t0: number, dur: number, type: OscillatorType, vol: number) => {
      if (globalMutedRef.current) return;
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) o.frequency.linearRampToValueAtTime(f1, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
      g.gain.setValueAtTime(vol, t0 + dur - 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    },
    []
  );

  const playBurst = useCallback(
    (level: number) => {
      if (globalMutedRef.current) return;
      const ctx = ensureAudio(false);
      const t = ctx.currentTime + 0.02;
      const volPref = settingsRef.current.sVol / 100;
      const v = Math.max(0.02, volPref * (level ? 0.8 : 0.55));
      for (let i = 0; i < 4; i++) {
        const f = i % 2 ? 2100 : 1700;
        playTone(f, f, t + i * 0.16, 0.1, 'square', v);
      }
      if (level >= 1) playTone(700, 1500, t + 0.72, 0.45, 'sawtooth', v);
      if (level >= 2) playTone(1500, 700, t + 1.2, 0.45, 'sawtooth', v);
    },
    [ensureAudio, playTone]
  );

  const setGlobalMuted = useCallback((muted: boolean) => {
    globalMutedRef.current = muted;
  }, []);

  const stopAlarm = useCallback(
    (why: string) => {
      if (!alarmingRef.current) return;
      alarmingRef.current = false;
      setAlerting(false);
      setAlertReason('');
      clearBgTimer(alarmTimerRef.current);
      clearBgTimer(titleTimerRef.current);
      alarmTimerRef.current = null;
      titleTimerRef.current = null;
      document.title = originalTitleRef.current || 'Tantra Nous';
      pushLog(why);
    },
    [clearBgTimer, pushLog]
  );

  const persistHistory = useCallback((next: WakefulHistoryEntry[]) => {
    const trimmed = next.slice(-300);
    histRef.current = trimmed;
    setHistory(trimmed);
    writeJSON(KEY.hist, trimmed);
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<WakefulSettings>) => {
      const prev = settingsRef.current;
      const next: WakefulSettings = {
        ...prev,
        ...patch,
        sClose: clamp(Number(patch.sClose ?? prev.sClose), 1, 8),
        sThr: clamp(Number(patch.sThr ?? prev.sThr), 30, 85),
        sVol: clamp(Number(patch.sVol ?? prev.sVol), 10, 100),
      };
      if (patch.sRot !== undefined) {
        curRotRef.current = next.sRot === 'auto' ? 0 : Number(next.sRot);
        lastBoxRef.current = null;
      }
      settingsRef.current = next;
      setSettings(next);
      setMetrics((m) =>
        m.closeTargetSecs === next.sClose ? m : { ...m, closeTargetSecs: next.sClose }
      );
      writeJSON(KEY.set, next);

      if (patch.sRot !== undefined && patch.sRot !== prev.sRot) {
        pushLog(
          langRef.current === 'si'
            ? `හිසේ දිශානතිය: ${next.sRot === 'auto' ? 'ස්වයංක්‍රීය' : getRotName(Number(next.sRot), 'si')}`
            : `Head orientation set to ${
                next.sRot === 'auto' ? 'auto-detect' : getRotName(Number(next.sRot), 'en')
              }`
        );
      } else if (patch.cLearn !== undefined && patch.cLearn !== prev.cLearn) {
        pushLog(
          langRef.current === 'si'
            ? `වැරදි අනතුරු ඇඟවීම් වලින් ඉගෙනීම ${next.cLearn ? 'සක්‍රීයයි' : 'අක්‍රීයයි'}`
            : `Auto-learn from false alarms ${next.cLearn ? 'enabled' : 'disabled'}`
        );
      } else if (patch.cRead !== undefined && patch.cRead !== prev.cRead) {
        pushLog(
          langRef.current === 'si'
            ? `පහත බලා කියවීමේ ආරක්ෂණය ${next.cRead ? 'සක්‍රීයයි' : 'අක්‍රීයයි'}`
            : `Reading-while-looking-down guard ${next.cRead ? 'enabled' : 'disabled'}`
        );
      } else if (patch.cReuse !== undefined && patch.cReuse !== prev.cReuse) {
        pushLog(
          langRef.current === 'si'
            ? `සුරැකි ක්‍රමාංකනය යළි භාවිතය ${next.cReuse ? 'සක්‍රීයයි' : 'අක්‍රීයයි'}`
            : `Reuse saved calibration ${next.cReuse ? 'enabled' : 'disabled'}`
        );
      } else if (patch.cLost !== undefined && patch.cLost !== prev.cLost) {
        pushLog(
          langRef.current === 'si'
            ? `මුහුණ සැඟවුණු අනතුරු ඇඟවීම ${next.cLost ? 'සක්‍රීයයි' : 'අක්‍රීයයි'}`
            : `Face-missing alert ${next.cLost ? 'enabled' : 'disabled'}`
        );
      } else if (
        patch.sClose !== undefined ||
        patch.sThr !== undefined ||
        patch.sVol !== undefined
      ) {
        const now = Date.now();
        if (now - lastSliderLogAtRef.current > 650) {
          lastSliderLogAtRef.current = now;
          pushLog(
            langRef.current === 'si'
              ? `සීමාවන් යාවත්කාලීනයි: ${next.sClose.toFixed(1)}ත · ${next.sThr}% සංවේදීතාව · ${next.sVol}% ශබ්දය`
              : `Thresholds updated: ${next.sClose.toFixed(1)}s closure · ${next.sThr}% eye strictness · ${next.sVol}% volume`
          );
        }
      }
    },
    [pushLog]
  );

  const rateAlert = useCallback(
    (alertId: string, rating: 1 | -1) => {
      let targetReason = '';
      let didRate = false;
      setHistory((prev) => {
        const entry = prev.find((h) => h.id === alertId);
        if (!entry || entry.rating !== null) return prev;
        didRate = true;
        targetReason = entry.reason;
        const next = prev.map((h) => (h.id === alertId ? { ...h, rating } : h)).slice(-300);
        histRef.current = next;
        writeJSON(KEY.hist, next);
        return next;
      });
      if (!didRate) return;

      if (activeAlertIdRef.current === alertId) {
        activeAlertIdRef.current = null;
        setActiveAlertId(null);
      }
      pushLog(
        langRef.current === 'si'
          ? rating > 0
            ? 'අනතුරු ඇඟවීම නිවැරදි බව සටහන් කළා'
            : 'වැරදි අනතුරු ඇඟවීමක් ලෙස සටහන් කළා'
          : rating > 0
            ? 'You rated that alert correct'
            : 'You rated that alert a false alarm'
      );
      if (alarmingRef.current) {
        silencedUntilRef.current = performance.now() + 5000;
        stopAlarm(
          langRef.current === 'si'
            ? 'ඔබගේ ඇගයීමෙන් පසු නළාව නතර විය'
            : 'Alarm stopped after your rating'
        );
        closedTRef.current = 0;
        lostTRef.current = 0;
        winRef.current = [];
      }
      if (rating < 0 && settingsRef.current.cLearn) {
        if (/face|මුහුණ/.test(targetReason)) {
          pushLog(
            langRef.current === 'si'
              ? 'ඉඟිය: මුහුණ සැඟවුණු විට නළාව නොවැදීමට එම සැකසුම ඉවත් කරන්න'
              : 'Tip: untick “Alarm if face hidden / occluded” if that alert was wrong'
          );
        } else {
          const nextClose = Math.min(8, settingsRef.current.sClose + 0.5);
          const nextThr = Math.min(85, settingsRef.current.sThr + 3);
          updateSettings({ sClose: nextClose, sThr: nextThr });
          pushLog(
            langRef.current === 'si'
              ? `ඇස් පියවීම් සංවේදීතාව සකස් කෙරිණි (${nextClose.toFixed(1)} ත, ${nextThr}%)`
              : `Made eye alerts less sensitive (${nextClose.toFixed(1)} s, ${nextThr}%)`
          );
        }
      }
    },
    [pushLog, stopAlarm, updateSettings]
  );

  const startAlarm = useCallback(
    (reason: string) => {
      if (alarmingRef.current) return;
      alarmingRef.current = true;
      alarmStartRef.current = performance.now();
      setAlerting(true);
      setAlertReason(reason);

      const newId = `wa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const rec: WakefulHistoryEntry = {
        id: newId,
        t: Date.now(),
        reason,
        rating: null,
        feat: lastFeatRef.current,
      };
      activeAlertIdRef.current = newId;
      setActiveAlertId(newId);
      persistHistory([...histRef.current, rec]);
      pushLog(langRef.current === 'si' ? `අනතුරු ඇඟවීම: ${reason}` : `ALERT: ${reason}`, newId);

      const cycle = () => {
        if (!alarmingRef.current) return;
        const el = (performance.now() - alarmStartRef.current) / 1000;
        const level = el > 8 ? 2 : el > 3 ? 1 : 0;
        playBurst(level);
        if (navigator.vibrate) navigator.vibrate([250, 100, 250]);
        alarmTimerRef.current = setBgTimer(cycle, level ? 1900 : 900, true);
      };
      cycle();

      let flip = false;
      titleTimerRef.current = setBgTimer(() => {
        flip = !flip;
        document.title = flip
          ? langRef.current === 'si'
            ? '⚠ අවදි වන්න'
            : '⚠ WAKE UP'
          : originalTitleRef.current || 'Tantra Nous';
      }, 500);
    },
    [persistHistory, playBurst, pushLog, setBgTimer]
  );

  const getProbeCanvas = useCallback((): HTMLCanvasElement => {
    if (!probeCanvasRef.current) {
      probeCanvasRef.current = document.createElement('canvas');
    }
    return probeCanvasRef.current;
  }, []);

  const getFrameSourceDims = useCallback((): {
    src: CanvasImageSource;
    sw: number;
    sh: number;
  } | null => {
    const video = videoRef.current;
    const frame = grabbedFrameRef.current;
    const vw = frame ? frame.width : video?.videoWidth || 0;
    const vh = frame ? frame.height : video?.videoHeight || 0;
    const src = frame || video;
    if (!src || !vw || !vh) return null;
    const s = Math.min(1, 640 / Math.max(vw, vh));
    return {
      src,
      sw: Math.round(vw * s),
      sh: Math.round(vh * s),
    };
  }, []);

  // Always draw upright (0°) onto the visible preview canvas so rotation probing never flips the user's video
  const drawUprightPreview = useCallback((): { upW: number; upH: number } | null => {
    const dims = getFrameSourceDims();
    if (!dims) return null;
    const { src, sw, sh } = dims;
    const cv = visibleCanvasRef.current;
    if (cv) {
      const ctx = cv.getContext('2d', { willReadFrequently: false });
      if (ctx) {
        if (cv.width !== sw || cv.height !== sh) {
          cv.width = sw;
          cv.height = sh;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(src, 0, 0, sw, sh);
      }
    }
    return { upW: sw, upH: sh };
  }, [getFrameSourceDims]);

  const drawProbeFrame = useCallback(
    (rot: number): { cv: HTMLCanvasElement; upW: number; upH: number } | null => {
      const dims = getFrameSourceDims();
      if (!dims) return null;
      const { src, sw, sh } = dims;
      const cv = getProbeCanvas();
      const ctx = cv.getContext('2d', { willReadFrequently: false });
      if (!ctx) return null;

      const swap = rot === 90 || rot === 270;
      const W = swap ? sh : sw;
      const H = swap ? sw : sh;
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.translate(W / 2, H / 2);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.drawImage(src, -sw / 2, -sh / 2, sw, sh);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      return { cv, upW: sw, upH: sh };
    },
    [getFrameSourceDims, getProbeCanvas]
  );

  const unrotatePoint = (
    q: { x: number; y: number },
    rot: number,
    rotW: number,
    rotH: number,
    upW: number,
    upH: number
  ): { x: number; y: number } => {
    if (rot === 0) return q;
    const rad = (rot * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const vx = q.x - rotW / 2;
    const vy = q.y - rotH / 2;
    return {
      x: vx * cos + vy * sin + upW / 2,
      y: -vx * sin + vy * cos + upH / 2,
    };
  };

  const packFace = (
    res: ReturnType<FaceLandmarker['detect']>,
    map: (q: { x: number; y: number }) => { x: number; y: number }
  ): PackedFace | null => {
    const f = res.faceLandmarks?.[0];
    if (!f) return null;
    const cats = res.faceBlendshapes?.[0]?.categories || [];
    const g = (name: string) => {
      const c = cats.find((cat) => cat.categoryName === name);
      return c ? c.score : null;
    };
    const av = (a: number | null, b: number | null) =>
      a == null || b == null ? null : (a + b) / 2;
    return {
      p: f.map(map),
      blink: av(g('eyeBlinkLeft'), g('eyeBlinkRight')),
      look: av(g('eyeLookDownLeft'), g('eyeLookDownRight')),
    };
  };

  const rememberBox = (r: PackedFace, rot: number) => {
    let x0 = 1e9;
    let y0 = 1e9;
    let x1 = -1e9;
    let y1 = -1e9;
    for (const q of r.p) {
      if (q.x < x0) x0 = q.x;
      if (q.x > x1) x1 = q.x;
      if (q.y < y0) y0 = q.y;
      if (q.y > y1) y1 = q.y;
    }
    lastBoxRef.current = { x0, y0, x1, y1 };
    lastBoxRotRef.current = rot;
  };

  const zoomDetect = useCallback((cv: HTMLCanvasElement, lm: FaceLandmarker): PackedFace | null => {
    const box = lastBoxRef.current;
    if (!box) return null;
    if (!zoomCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      zoomCanvasRef.current = c;
    }
    const zc = zoomCanvasRef.current;
    const zctx = zc.getContext('2d');
    if (!zctx) return null;

    const side = Math.min(
      Math.max(box.x1 - box.x0, box.y1 - box.y0) * 1.9,
      cv.width,
      cv.height
    );
    if (!side || side <= 0) return null;
    const x = clamp((box.x0 + box.x1) / 2 - side / 2, 0, cv.width - side);
    const y = clamp((box.y0 + box.y1) / 2 - side / 2, 0, cv.height - side);
    zctx.drawImage(cv, x, y, side, side, 0, 0, 256, 256);
    return packFace(lm.detect(zc), (q) => ({ x: x + q.x * side, y: y + q.y * side }));
  }, []);

  const detectFace = useCallback((): PackedFace | null => {
    const lm = landmarkerRef.current;
    if (!lm) return null;
    const previewDims = drawUprightPreview();
    if (!previewDims) return null;

    const order: number[] = [curRotRef.current];
    if (settingsRef.current.sRot === 'auto') {
      const alts = ROTS.filter((r) => r !== curRotRef.current);
      order.push(alts[altIdxRef.current++ % alts.length]);
    }
    for (const rot of order) {
      const probe = drawProbeFrame(rot);
      if (!probe) return null;
      const { cv, upW, upH } = probe;
      let r = packFace(lm.detect(cv), (q) => ({ x: q.x * cv.width, y: q.y * cv.height }));
      if (
        !r &&
        rot === curRotRef.current &&
        lastBoxRef.current &&
        lastBoxRotRef.current === rot &&
        lostTRef.current < 6
      ) {
        r = zoomDetect(cv, lm);
      }
      if (r) {
        if (rot !== curRotRef.current) {
          curRotRef.current = rot;
          const rotText = getRotName(rot, langRef.current);
          pushLog(
            langRef.current === 'si'
              ? `මුහුණ හමුවිය (${rotText})`
              : `Head found ${rotText}`
          );
        }
        rememberBox(r, rot);
        // Transform probe-space points back to upright preview canvas coordinates
        return {
          ...r,
          p: r.p.map((pt) => unrotatePoint(pt, rot, cv.width, cv.height, upW, upH)),
        };
      }
    }
    return null;
  }, [drawProbeFrame, drawUprightPreview, pushLog, zoomDetect]);

  const senseMotion = useCallback((now: number) => {
    const src = grabbedFrameRef.current || videoRef.current;
    if (!src) return 0;
    if (!motionCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 80;
      c.height = 60;
      motionCanvasRef.current = c;
    }
    const mctx = motionCanvasRef.current.getContext('2d', { willReadFrequently: true });
    if (!mctx) return 0;
    mctx.drawImage(src, 0, 0, 80, 60);
    const d = mctx.getImageData(0, 0, 80, 60).data;
    const g = new Uint8Array(4800);
    let ch = 0;
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    }
    if (prevMotionGrayRef.current) {
      for (let j = 0; j < 4800; j++) {
        if (Math.abs(g[j] - prevMotionGrayRef.current[j]) > 18) ch++;
      }
      if (ch / 4800 > 0.008) lastMoveRef.current = now;
    }
    prevMotionGrayRef.current = g;
    return ch / 4800;
  }, []);

  const drawEyes = useCallback(
    (p: Array<{ x: number; y: number }>, closed: boolean) => {
      const cv = visibleCanvasRef.current;
      if (!cv) return;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.lineWidth = 2;
      ctx.strokeStyle = closed ? '#ff5a4f' : '#4cc38a';
      for (const set of [R_EYE, L_EYE]) {
        ctx.beginPath();
        set.forEach((idx, k) => {
          const pt = p[idx];
          if (!pt) return;
          if (k) ctx.lineTo(pt.x, pt.y);
          else ctx.moveTo(pt.x, pt.y);
        });
        ctx.closePath();
        ctx.stroke();
      }
    },
    []
  );

  const tickInner = useCallback(() => {
    const video = videoRef.current;
    const frame = grabbedFrameRef.current;
    if (!frame && (!video || video.readyState < 2)) return;

    const now = performance.now();
    const dt = clamp((now - lastFrameTimeRef.current) / 1000, 0.01, 0.25);
    lastFrameTimeRef.current = now;

    senseMotion(now);
    const moving = now - lastMoveRef.current < 1500;
    const r = detectFace();
    const p = r?.p || null;
    const cfg = settingsRef.current;
    const useLost = cfg.cLost;

    const l = langRef.current;
    if (!p) {
      lostTRef.current += dt;
      closedTRef.current = 0;

      if (!calRef.current) {
        const faceSleepPreCal = useLost && lostTRef.current >= 4;
        if (faceSleepPreCal) {
          awakeTRef.current = 0;
          const hiddenReason = l === 'si' ? 'මුහුණ දසුනෙන් ඉවත්ව ඇත' : 'face lost from view';
          if (now > silencedUntilRef.current) startAlarm(hiddenReason);
          setStageState('alarm');
          setBannerText(
            l === 'si' ? 'අවදි වන්න – මුහුණ දසුනෙන් ඉවත්ව ඇත' : 'WAKE UP – face lost from view'
          );
        } else {
          if (alarmingRef.current && !useLost) {
            stopAlarm(l === 'si' ? 'මුහුණ සැඟවුණු අනතුරු ඇඟවීම අක්‍රීයයි' : 'Face-missing alert disabled');
          }
          setStageState('warn');
          setBannerText(
            l === 'si' ? 'මුහුණ හඳුනා නොගැනුණි – කැමරාව දෙස බලන්න' : 'No face found – look at the camera'
          );
        }
        setMetrics((m) => ({
          ...m,
          headPosText: l === 'si' ? 'සොයමින්…' : 'searching…',
          moving,
          lostSecs: lostTRef.current,
        }));
        return;
      }
    } else {
      lostTRef.current = Math.max(0, lostTRef.current - dt * 2.5);
    }

    let c = 0;
    let closed = false;
    let look = 0;
    let reading = false;

    if (p) {
      const e = (ear(p, R_EYE) + ear(p, L_EYE)) / 2;
      if (!calRef.current) {
        if (!calStartRef.current) calStartRef.current = now;
        calSamplesRef.current.push(e);
        drawEyes(p, false);
        const elapsedCalMs = now - calStartRef.current;
        const left = Math.max(0, 3 - elapsedCalMs / 1000);
        setStageState('warn');
        setBannerText(
          l === 'si'
            ? `ක්‍රමාංකනය වෙමින්… ඇස් විවෘතව නිශ්චලව තබන්න (${left.toFixed(1)} ත)`
            : `Calibrating… keep eyes open and hold still (${left.toFixed(1)} s)`
        );
        setMetrics((m) => ({
          ...m,
          headPosText: getRotName(curRotRef.current, l),
          moving,
        }));
        if (left <= 0 || elapsedCalMs > 3500) {
          const sampled = median(calSamplesRef.current);
          const baseEar = Math.max(0.24, sampled || 0.24);
          calRef.current = { ear: baseEar };
          setCanRecalibrate(true);
          pushLog(
            l === 'si'
              ? `ක්‍රමාංකනය සම්පූර්ණයි (විවෘත ඇස් අගය ${baseEar.toFixed(2)})`
              : `Calibrated (open-eye reading ${baseEar.toFixed(2)})`
          );
          if (!usingFileRef.current) {
            if (writeJSON(KEY.cal, { ear: baseEar, t: Date.now() })) {
              void refreshSavedInfo();
            }
          }
        }
        return;
      }

      look = r?.look == null ? 0 : r.look;
      const base = calRef.current.ear * (1 - 0.45 * look);
      const c1 = clamp((1 - e / base) / 0.7, 0, 1);
      const bl = r?.blink == null ? null : Math.max(0, r.blink - 0.35 * look);
      c = bl == null ? c1 : (c1 + bl) / 2;
      const strict = cfg.sThr / 100;
      closed = c > strict;
      reading = cfg.cRead && look > 0.25 && moving && c < 0.72;
      if (reading) {
        closed = false;
        c = Math.min(c, 0.3);
      }
      drawEyes(p, closed);
      closedTRef.current = closed ? closedTRef.current + dt : Math.max(0, closedTRef.current - dt * 3);
      winRef.current.push({ t: now, dt, c: closed ? 1 : 0 });
    }

    if (!calRef.current) return;

    while (winRef.current.length && now - winRef.current[0].t > 15000) {
      winRef.current.shift();
    }
    const tot = winRef.current.reduce((a, w) => a + w.dt, 0);
    const cl = winRef.current.reduce((a, w) => a + w.c * w.dt, 0);
    const perclos = tot >= 12 ? cl / tot : null;

    const strict = cfg.sThr / 100;
    lastFeatRef.current = {
      lookDown: +look.toFixed(2),
      moving,
      closure: +c.toFixed(2),
      closedSecs: +closedTRef.current.toFixed(1),
      closed15s: +(perclos ?? 0).toFixed(2),
      needSecs: cfg.sClose,
      strictness: strict,
    };

    const eyeSleep = closedTRef.current >= cfg.sClose;
    const dozing = perclos !== null && perclos >= 0.75;
    const faceSleep = useLost && lostTRef.current >= 4;
    const sleeping = eyeSleep || dozing || faceSleep;
    const why = eyeSleep
      ? l === 'si'
        ? 'දිගු වේලාවක් ඇස් පියවී ඇත'
        : 'eyes closed too long'
      : dozing
        ? l === 'si'
          ? 'අවසන් තත්පර 15 තුළ වැඩි කාලයක් ඇස් පියවී ඇත'
          : 'eyes closed most of the last 15 s'
        : l === 'si'
          ? 'මුහුණ දසුනෙන් ඉවත්ව ඇත'
          : 'face lost from view';

    if (sleeping) {
      awakeTRef.current = 0;
      if (now > silencedUntilRef.current) startAlarm(why);
      setStageState('alarm');
      setBannerText(l === 'si' ? `අවදි වන්න – ${why}` : `WAKE UP – ${why}`);
    } else {
      awakeTRef.current += dt;
      if (alarmingRef.current && awakeTRef.current > 1.2) {
        stopAlarm(l === 'si' ? 'නැවත අවදියෙන් – නළාව නතර විය' : 'Awake again – alarm stopped');
      }
      if (!alarmingRef.current) {
        if (!p) {
          setStageState('warn');
          setBannerText(l === 'si' ? 'මුහුණ නොපෙනේ…' : 'Face not visible…');
        } else if (closed) {
          setStageState('warn');
          setBannerText(l === 'si' ? 'ඇස් පියවී ඇත…' : 'Eyes closed…');
        } else {
          setStageState('awake');
          setBannerText(
            reading
              ? l === 'si'
                ? 'අවදියෙන් – පහත බලා පාඩම් කරමින්'
                : 'Awake – looking down and moving'
              : l === 'si'
                ? 'අවදියෙන්'
                : 'Awake'
          );
        }
      }
    }

    if (now - lastUiPushRef.current >= 90) {
      lastUiPushRef.current = now;
      setMetrics({
        headPosText: p ? getRotName(curRotRef.current, l) : l === 'si' ? 'සොයමින්…' : 'searching…',
        closedSecs: closedTRef.current,
        closeTargetSecs: cfg.sClose,
        perclos,
        lookDownPct: p ? Math.round(look * 100) : null,
        moving,
        closurePct: p ? Math.round(c * 100) : null,
        isClosedNow: closed,
        lostSecs: lostTRef.current,
      });
    }
  }, [detectFace, drawEyes, pushLog, refreshSavedInfo, senseMotion, startAlarm, stopAlarm]);

  const tick = useCallback(async () => {
    if (busyRef.current || !landmarkerRef.current) return;
    busyRef.current = true;
    try {
      grabbedFrameRef.current = null;
      if (document.hidden && imageCaptureRef.current) {
        try {
          grabbedFrameRef.current = await imageCaptureRef.current.grabFrame();
        } catch {
          // ignore track stall
        }
      }
      tickInner();
    } catch (err) {
      console.error(err);
    } finally {
      if (grabbedFrameRef.current?.close) grabbedFrameRef.current.close();
      grabbedFrameRef.current = null;
      busyRef.current = false;
    }
  }, [tickInner]);

  const loadModel = useCallback(async () => {
    if (landmarkerRef.current) return;
    const l = langRef.current;

    let buf: ArrayBuffer | undefined;
    try {
      const c = await idbGet('model');
      if (c && c.byteLength > 1_000_000) {
        buf = c;
        pushLog(
          l === 'si' ? 'සුරැකි ගබඩාවෙන් මුහුණු ආකෘතිය පූරණය විය' : 'Face model loaded from saved storage'
        );
      }
    } catch {
      // ignore idb read failure
    }
    if (!buf) {
      const resp = await fetch(MODEL_URL);
      if (!resp.ok) throw new Error(`Model download failed (${resp.status})`);
      buf = await resp.arrayBuffer();
      try {
        await idbSet('model', buf);
        pushLog(
          l === 'si'
            ? 'මුහුණු ආකෘතිය මෙම උපාංගයේ සුරකින ලදී'
            : 'Face model saved on this device for next time'
        );
        void refreshSavedInfo();
      } catch {
        // ignore idb write failure
      }
    }

    const createWithBase = async (wasmBaseUrl: string): Promise<FaceLandmarker> => {
      const fs = await FilesetResolver.forVisionTasks(wasmBaseUrl);
      const mkOpts = (delegate: 'GPU' | 'CPU') => ({
        baseOptions: {
          modelAssetBuffer: new Uint8Array(buf!.slice(0)),
          delegate,
        },
        runningMode: 'IMAGE' as const,
        numFaces: 1,
        outputFaceBlendshapes: true,
        minFaceDetectionConfidence: 0.2,
        minFacePresenceConfidence: 0.2,
        minTrackingConfidence: 0.2,
      });
      try {
        return await FaceLandmarker.createFromOptions(fs, mkOpts('GPU'));
      } catch {
        return await FaceLandmarker.createFromOptions(fs, mkOpts('CPU'));
      }
    };

    try {
      const localWasmBase =
        typeof document !== 'undefined'
          ? new URL('./mediapipe-wasm', document.baseURI).href.replace(/\/$/, '')
          : './mediapipe-wasm';
      landmarkerRef.current = await createWithBase(localWasmBase);
    } catch (localErr) {
      console.warn('Local ./mediapipe-wasm init failed, falling back to CDN WASM:', localErr);
      landmarkerRef.current = await createWithBase(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm'
      );
    }
  }, [pushLog, refreshSavedInfo]);

  const stopWatching = useCallback(
    (msg?: string) => {
      clearBgTimer(tickTimerRef.current);
      tickTimerRef.current = null;
      imageCaptureRef.current = null;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.srcObject = null;
        video.removeAttribute('src');
      }
      if (fileUrlRef.current) {
        URL.revokeObjectURL(fileUrlRef.current);
        fileUrlRef.current = null;
      }
      stopAlarm(msg || (langRef.current === 'si' ? 'නතර කෙරිණි' : 'Stopped'));
      stopKeepAlive();
      document.title = originalTitleRef.current || 'Tantra Nous';
      setWatching(false);
      setUsingFile(false);
      usingFileRef.current = false;
      setStageState('idle');
      setBannerText('');
      setCanRecalibrate(false);
      setMetrics((m) => ({
        ...m,
        headPosText: '–',
        closedSecs: 0,
        perclos: null,
        lookDownPct: null,
        moving: null,
        closurePct: null,
        isClosedNow: false,
        lostSecs: 0,
      }));
    },
    [clearBgTimer, stopAlarm, stopKeepAlive]
  );

  const startWatching = useCallback(
    async (file: File | null = null) => {
      const l = langRef.current;
      if (tickTimerRef.current !== null) {
        stopWatching(l === 'si' ? 'මූලාශ්‍රය මාරු වෙමින්' : 'Switching source');
      }
      usingFileRef.current = Boolean(file);
      setUsingFile(Boolean(file));
      prevMotionGrayRef.current = null;
      ensureAudio(true);
      setLoadingModel(true);
      setIdleError(null);
      try {
        await loadModel();
        const video = videoRef.current;
        if (!video) throw new Error('Video element unavailable');

        if (file) {
          fileUrlRef.current = URL.createObjectURL(file);
          video.src = fileUrlRef.current;
          video.loop = true;
        } else {
          streamRef.current = await navigator.mediaDevices.getUserMedia({
            video: { width: 640, height: 480, facingMode: 'user' },
            audio: false,
          });
          video.srcObject = streamRef.current;
          video.loop = false;
        }
        await video.play();

        calRef.current = null;
        calSamplesRef.current = [];
        calStartRef.current = 0;
        closedTRef.current = 0;
        lostTRef.current = 0;
        awakeTRef.current = 0;
        winRef.current = [];
        setCanRecalibrate(false);

        const savedCal = loadStoredCal();
        if (!file && settingsRef.current.cReuse && savedCal) {
          calRef.current = { ear: savedCal.ear };
          setCanRecalibrate(true);
          pushLog(l === 'si' ? 'සුරැකි ක්‍රමාංකනය භාවිතා වේ' : 'Using your saved calibration');
        }

        curRotRef.current =
          settingsRef.current.sRot === 'auto' ? 0 : Number(settingsRef.current.sRot);
        lastFrameTimeRef.current = performance.now();
        imageCaptureRef.current = null;

        if (!file && streamRef.current && 'ImageCapture' in window) {
          try {
            const IC = (
              window as unknown as {
                ImageCapture: new (t: MediaStreamTrack) => { grabFrame: () => Promise<ImageBitmap> };
              }
            ).ImageCapture;
            imageCaptureRef.current = new IC(streamRef.current.getVideoTracks()[0]);
          } catch {
            // ignore unsupported ImageCapture
          }
        }

        tickTimerRef.current = setBgTimer(() => {
          void tick();
        }, 50);
        setWatching(true);
        setIdleError(null);
        pushLog(
          file
            ? l === 'si'
              ? `${file.name} පරීක්ෂා කෙරේ`
              : `Testing on ${file.name}`
            : l === 'si'
              ? 'කැමරාව ආරම්භ විය'
              : 'Camera started'
        );
      } catch (err) {
        const e = err as Error;
        console.error(err);
        stopWatching(l === 'si' ? 'ආරම්භ කළ නොහැකි විය' : 'Could not start');
        setIdleError(
          e?.name === 'NotAllowedError'
            ? { type: 'blocked' }
            : { type: 'err', detail: e?.message || String(err) }
        );
      } finally {
        setLoadingModel(false);
      }
    },
    [ensureAudio, loadModel, pushLog, setBgTimer, stopWatching, tick]
  );

  const silenceAlarm = useCallback(() => {
    silencedUntilRef.current = performance.now() + 5000;
    stopAlarm(langRef.current === 'si' ? 'ඔබ විසින් නළාව නිහඬ කරන ලදී' : 'Alarm silenced by you');
    closedTRef.current = 0;
    lostTRef.current = 0;
    winRef.current = [];
  }, [stopAlarm]);

  const recalibrate = useCallback(() => {
    calRef.current = null;
    calSamplesRef.current = [];
    calStartRef.current = 0;
    closedTRef.current = 0;
    lostTRef.current = 0;
    winRef.current = [];
    setCanRecalibrate(false);
    stopAlarm(langRef.current === 'si' ? 'යළි ක්‍රමාංකනය වේ' : 'Recalibrating');
  }, [stopAlarm]);

  const registerCanvas = useCallback((el: HTMLCanvasElement | null) => {
    visibleCanvasRef.current = el;
  }, []);

  const exportWakefulJson = useCallback(() => {
    const payload = {
      app: 'wakeful',
      version: 1,
      settings: settingsRef.current,
      calibration: loadStoredCal(),
      history: histRef.current,
    };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    );
    a.download = 'wakeful-data.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, []);

  const importWakefulJson = useCallback(
    async (file: File) => {
      try {
        const o = JSON.parse(await file.text()) as {
          app?: string;
          settings?: Partial<WakefulSettings>;
          calibration?: WakefulCalibration;
          history?: WakefulHistoryEntry[];
        };
        if (o.app !== 'wakeful') throw new Error('Invalid file');
        if (o.settings) updateSettings(o.settings);
        if (o.calibration && typeof o.calibration.ear === 'number') {
          writeJSON(KEY.cal, o.calibration);
        }
        if (Array.isArray(o.history)) {
          persistHistory(
            o.history.map((h, idx) => ({
              id: typeof h.id === 'string' ? h.id : `wh_${h.t || idx}_${idx}`,
              t: Number(h.t) || Date.now(),
              reason: String(h.reason || 'Alert'),
              rating: h.rating === 1 || h.rating === -1 ? h.rating : null,
              feat: h.feat || null,
            }))
          );
        }
        pushLog(langRef.current === 'si' ? 'සුරැකි දත්ත ආයාත කෙරිණි' : 'Imported saved sleep detector data');
        await refreshSavedInfo();
      } catch {
        pushLog(langRef.current === 'si' ? 'එය වලංගු දත්ත ගොනුවක් නොවේ' : 'That file isn’t a valid sleep detector export');
      }
    },
    [persistHistory, pushLog, refreshSavedInfo, updateSettings]
  );

  const eraseSavedData = useCallback(() => {
    Object.values(KEY).forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // ignore
      }
    });
    activeAlertIdRef.current = null;
    setActiveAlertId(null);
    persistHistory([]);
    calRef.current = null;
    setCanRecalibrate(false);
    pushLog(
      langRef.current === 'si'
        ? 'සුරැකි සැකසුම්, ක්‍රමාංකනය හා ඇගයීම් මකා දමන ලදී'
        : 'Saved settings, calibration and ratings erased'
    );
    void refreshSavedInfo();
  }, [persistHistory, pushLog, refreshSavedInfo]);

  // Cleanup on full app unmount
  useEffect(() => {
    return () => {
      clearBgTimer(tickTimerRef.current);
      clearBgTimer(alarmTimerRef.current);
      clearBgTimer(titleTimerRef.current);
      stopKeepAlive();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (fileUrlRef.current) URL.revokeObjectURL(fileUrlRef.current);
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [clearBgTimer, stopKeepAlive]);

  const testAlarm = useCallback(() => playBurst(1), [playBurst]);

  const upCount = history.filter((h) => h.rating === 1).length;
  const downCount = history.filter((h) => h.rating === -1).length;

  return {
    videoRef,
    registerCanvas,
    watching,
    active: watching,
    loadingModel,
    usingFile,
    stageState,
    bannerText,
    idleText,
    canRecalibrate,
    alerting,
    alertReason,
    activeAlertId,
    settings,
    metrics,
    logs,
    history,
    upCount,
    downCount,
    hasCalibration,
    modelBytes,
    startWatching,
    stopWatching,
    stopMonitoring: stopWatching,
    recalibrate,
    silenceAlarm,
    testAlarm,
    rateAlert,
    updateSettings,
    setGlobalMuted,
    exportWakefulJson,
    importWakefulJson,
    eraseSavedData,
  };
}
