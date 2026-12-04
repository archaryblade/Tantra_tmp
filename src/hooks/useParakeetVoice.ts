import { useCallback, useEffect, useRef, useState } from 'react';
import type { ParakeetModel } from 'parakeet.js';
import { clamp } from '../lib/math.ts';
import {
  PARAKEET_ENGLISH_MODEL_ID,
  PARAKEET_VARIANTS,
  inspectParakeetIdbCache,
  mergePcmChunks,
  purgeParakeetIdbCache,
  resampleTo16kMono,
  type ParakeetCacheInfo,
  type ParakeetDownloadProgress,
  type ParakeetInputMode,
  type ParakeetPhase,
  type ParakeetTranscriptEntry,
  type ParakeetVariantId,
  type ParakeetVoiceConfigState,
  type ParakeetVoiceController,
} from '../lib/parakeetVoiceEngine.ts';

export type {
  ParakeetCacheInfo,
  ParakeetDownloadProgress,
  ParakeetInputMode,
  ParakeetPhase,
  ParakeetTranscriptEntry,
  ParakeetVariantId,
  ParakeetVoiceConfigState,
  ParakeetVoiceController,
};

const DEFAULT_SPECTRUM = Array.from({ length: 28 }, () => 0.06);

export function useParakeetVoice(options: {
  initialConfig?: Partial<ParakeetVoiceConfigState>;
  onConfigChange?: (next: ParakeetVoiceConfigState) => void;
  onToast?: (msg: string) => void;
} = {}): ParakeetVoiceController {
  const { initialConfig, onConfigChange, onToast } = options;

  const webGpuSupported = typeof navigator !== 'undefined' && 'gpu' in navigator;

  const [config, setConfigState] = useState<ParakeetVoiceConfigState>({
    variant:
      initialConfig?.variant === 'webgpu-hybrid' && webGpuSupported ? 'webgpu-hybrid' : 'wasm-int8',
    inputMode: initialConfig?.inputMode === 'hold' ? 'hold' : 'toggle',
    autoCopy: Boolean(initialConfig?.autoCopy ?? true),
    deviceId: initialConfig?.deviceId || '',
  });

  useEffect(() => {
    if (!initialConfig) return;
    setConfigState((prev) => {
      const nextVariant: ParakeetVariantId =
        initialConfig.variant === 'webgpu-hybrid' && webGpuSupported ? 'webgpu-hybrid' : 'wasm-int8';
      const nextMode: ParakeetInputMode = initialConfig.inputMode === 'hold' ? 'hold' : 'toggle';
      const nextAutoCopy = Boolean(initialConfig.autoCopy ?? prev.autoCopy);
      const nextDevice = initialConfig.deviceId || '';
      if (
        prev.variant === nextVariant &&
        prev.inputMode === nextMode &&
        prev.autoCopy === nextAutoCopy &&
        (prev.deviceId || '') === nextDevice
      ) {
        return prev;
      }
      return {
        variant: nextVariant,
        inputMode: nextMode,
        autoCopy: nextAutoCopy,
        deviceId: nextDevice,
      };
    });
  }, [initialConfig, webGpuSupported]);

  const [phase, setPhase] = useState<ParakeetPhase>('checking');
  const [cacheInfo, setCacheInfo] = useState<ParakeetCacheInfo>({
    cached: false,
    bytes: 0,
    fileCount: 0,
  });
  const [downloadProgress, setDownloadProgress] = useState<ParakeetDownloadProgress | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeBackendLabel, setActiveBackendLabel] = useState<string>('WASM INT8');
  const [devices, setDevices] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [spectrumBars, setSpectrumBars] = useState<number[]>(DEFAULT_SPECTRUM);
  const [recordingSec, setRecordingSec] = useState<number>(0);
  const [lastTranscript, setLastTranscript] = useState<string>('');
  const [history, setHistory] = useState<ParakeetTranscriptEntry[]>([]);
  const [hasLastFocusedEditable, setHasLastFocusedEditable] = useState<boolean>(false);

  const modelRef = useRef<ParakeetModel | null>(null);
  const loadedVariantRef = useRef<ParakeetVariantId | null>(null);
  const loadingPromiseRef = useRef<Promise<boolean> | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const nativeSampleRateRef = useRef<number>(48000);
  const recordingStartTsRef = useRef<number>(0);
  const lastFocusedElRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;
  const onConfigChangeRef = useRef(onConfigChange);
  onConfigChangeRef.current = onConfigChange;

  // Track last focused external input/textarea so Voice Applet "Insert" pastes right into it
  useEffect(() => {
    const onFocusIn = (ev: FocusEvent) => {
      const target = ev.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
      if (target.closest('[data-voice-applet-ui="true"]')) return;
      if (
        target instanceof HTMLInputElement &&
        !['text', 'search', 'url', 'email', 'tel'].includes(target.type || 'text')
      ) {
        return;
      }
      if (target.readOnly || target.disabled) return;
      lastFocusedElRef.current = target;
      setHasLastFocusedEditable(true);
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, []);

  const refreshAudioDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const mics = list
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${idx + 1}`,
        }));
      setDevices(mics);
    } catch {
      // Ignore permission constraints until user interacts
    }
  }, []);

  const refreshCacheStatus = useCallback(
    async (variantOverride?: ParakeetVariantId): Promise<ParakeetCacheInfo> => {
      const targetVariant = variantOverride || config.variant;
      const info = await inspectParakeetIdbCache(targetVariant);
      setCacheInfo(info);
      setPhase((cur) => {
        if (
          cur === 'downloading' ||
          cur === 'initializing' ||
          cur === 'listening' ||
          cur === 'transcribing'
        ) {
          return cur;
        }
        if (modelRef.current && loadedVariantRef.current === targetVariant) {
          return 'ready';
        }
        return info.cached ? (cur === 'ready' ? 'ready' : 'download_required') : 'download_required';
      });
      return info;
    },
    [config.variant]
  );

  // Initial check: determine whether English Parakeet weights are cached locally
  useEffect(() => {
    let active = true;
    void (async () => {
      const info = await inspectParakeetIdbCache(config.variant);
      if (!active) return;
      setCacheInfo(info);
      setPhase('download_required');
      void refreshAudioDevices();
    })();
    return () => {
      active = false;
    };
  }, [config.variant, refreshAudioDevices]);

  const setConfig = useCallback((patch: Partial<ParakeetVoiceConfigState>) => {
    setConfigState((prev) => {
      const next: ParakeetVoiceConfigState = {
        ...prev,
        ...patch,
      };
      onConfigChangeRef.current?.(next);
      return next;
    });
  }, []);

  const loadOrDownloadParakeet = useCallback(
    async (variantOverride?: ParakeetVariantId, expectCachedOnly = false): Promise<boolean> => {
      const targetVariant = variantOverride || config.variant;
      if (modelRef.current && loadedVariantRef.current === targetVariant) {
        setPhase('ready');
        return true;
      }
      if (loadingPromiseRef.current) {
        return loadingPromiseRef.current;
      }

      const promise = (async (): Promise<boolean> => {
        const spec = PARAKEET_VARIANTS[targetVariant];
        setErrorMessage(null);
        setPhase(expectCachedOnly ? 'initializing' : 'downloading');
        setDownloadProgress(
          expectCachedOnly
            ? null
            : {
                file: 'Checking repository manifest…',
                loadedBytes: 0,
                totalBytes: 0,
                filePercent: 0,
                overallPercent: 0,
                filesCompleted: 0,
                totalFiles: 3,
              }
        );

        try {
          const ortMod = await import('onnxruntime-web');
          const ort = (ortMod.default || ortMod) as {
            env?: { wasm?: { wasmPaths?: string } };
          };
          if (ort?.env?.wasm) {
            ort.env.wasm.wasmPaths = '/ort-wasm/';
          }

          const { fromHub } = await import('parakeet.js');
          const fileSizes = new Map<string, { loaded: number; total: number }>();

          const model = await fromHub(PARAKEET_ENGLISH_MODEL_ID, {
            backend: spec.backend,
            encoderQuant: spec.encoderQuant,
            decoderQuant: spec.decoderQuant,
            preprocessorBackend: 'js',
            wasmPaths: '/ort-wasm/',
            progress: ({ loaded, total, file }: { loaded: number; total: number; file: string }) => {
              fileSizes.set(file, { loaded, total });
              let sumLoaded = 0;
              let sumTotal = 0;
              let doneFiles = 0;
              for (const entry of fileSizes.values()) {
                sumLoaded += entry.loaded;
                sumTotal += entry.total || entry.loaded;
                if (entry.total > 0 && entry.loaded >= entry.total) doneFiles++;
              }
              const filePct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
              const overallPct =
                sumTotal > 0 ? Math.min(100, Math.round((sumLoaded / sumTotal) * 100)) : filePct;
              setPhase('downloading');
              setDownloadProgress({
                file,
                loadedBytes: sumLoaded,
                totalBytes: sumTotal,
                filePercent: filePct,
                overallPercent: overallPct,
                filesCompleted: doneFiles,
                totalFiles: Math.max(3, fileSizes.size),
              });
            },
          });

          setPhase('initializing');
          modelRef.current = model;
          loadedVariantRef.current = targetVariant;
          setActiveBackendLabel(spec.backend === 'webgpu' ? 'WebGPU Hybrid' : 'WASM INT8');
          const updatedCache = await inspectParakeetIdbCache(targetVariant);
          setCacheInfo(updatedCache);
          setDownloadProgress(null);
          setPhase('ready');
          onToastRef.current?.('Parakeet (English) model ready locally.');
          return true;
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : String(err || 'Failed to load Parakeet model.');
          setErrorMessage(msg);
          setDownloadProgress(null);
          setPhase('error');
          onToastRef.current?.(`Parakeet load failed: ${msg}`);
          return false;
        } finally {
          loadingPromiseRef.current = null;
        }
      })();

      loadingPromiseRef.current = promise;
      return promise;
    },
    [config.variant]
  );

  const downloadAndInitialize = useCallback(
    async (variantOverride?: ParakeetVariantId) => {
      return loadOrDownloadParakeet(variantOverride, false);
    },
    [loadOrDownloadParakeet]
  );

  const loadCachedModel = useCallback(
    async (variantOverride?: ParakeetVariantId) => {
      const targetVariant = variantOverride || config.variant;
      const info = await inspectParakeetIdbCache(targetVariant);
      setCacheInfo(info);
      if (!info.cached) {
        setPhase('download_required');
        onToastRef.current?.('Please download the Parakeet English model before continuing.');
        return false;
      }
      return loadOrDownloadParakeet(targetVariant, true);
    },
    [config.variant, loadOrDownloadParakeet]
  );

  const teardownAudioNodes = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;
    try {
      sourceNodeRef.current?.disconnect();
    } catch {
      // ignore
    }
    sourceNodeRef.current = null;
    try {
      analyserRef.current?.disconnect();
    } catch {
      // ignore
    }
    analyserRef.current = null;
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) track.stop();
      micStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => undefined);
    }
    audioCtxRef.current = null;
    setSpectrumBars(DEFAULT_SPECTRUM);
  }, []);

  const deleteCachedModel = useCallback(async () => {
    teardownAudioNodes();
    modelRef.current = null;
    loadedVariantRef.current = null;
    await purgeParakeetIdbCache();
    setCacheInfo({ cached: false, bytes: 0, fileCount: 0 });
    setDownloadProgress(null);
    setErrorMessage(null);
    setPhase('download_required');
    onToastRef.current?.('Cleared local Parakeet English model cache.');
  }, [teardownAudioNodes]);

  useEffect(() => {
    return () => {
      teardownAudioNodes();
    };
  }, [teardownAudioNodes]);

  const startListening = useCallback(async () => {
    if (!modelRef.current) {
      if (cacheInfo.cached) {
        const loaded = await loadCachedModel();
        if (!loaded) return;
      } else {
        setPhase('download_required');
        onToastRef.current?.('Download the Parakeet English model first before dictating.');
        return;
      }
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMessage('Microphone capture is not available in this browser context.');
      setPhase('error');
      return;
    }

    teardownAudioNodes();
    pcmChunksRef.current = [];
    setErrorMessage(null);

    try {
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(config.deviceId ? { deviceId: { exact: config.deviceId } } : {}),
      };
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      micStreamRef.current = stream;
      void refreshAudioDevices();

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      nativeSampleRateRef.current = ctx.sampleRate || 48000;

      const src = ctx.createMediaStreamSource(stream);
      sourceNodeRef.current = src;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      analyserRef.current = analyser;

      // Capture mono Float32 PCM chunks reliably across browsers
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      processor.onaudioprocess = (ev) => {
        const ch = ev.inputBuffer.getChannelData(0);
        if (ch && ch.length > 0) {
          pcmChunksRef.current.push(new Float32Array(ch));
        }
      };

      src.connect(analyser);
      analyser.connect(processor);
      processor.connect(ctx.destination);

      recordingStartTsRef.current = Date.now();
      setRecordingSec(0);
      setPhase('listening');

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const tickVisualizer = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(freqData);
        const bars: number[] = [];
        const binStep = Math.max(1, Math.floor((freqData.length * 0.75) / 28));
        for (let i = 0; i < 28; i++) {
          const val = freqData[Math.min(freqData.length - 1, i * binStep)] || 0;
          bars.push(clamp(val / 210, 0.08, 1));
        }
        setSpectrumBars(bars);
        rafRef.current = requestAnimationFrame(tickVisualizer);
      };
      rafRef.current = requestAnimationFrame(tickVisualizer);

      timerRef.current = window.setInterval(() => {
        setRecordingSec(Math.max(0, Math.floor((Date.now() - recordingStartTsRef.current) / 1000)));
      }, 250);
    } catch (err) {
      teardownAudioNodes();
      const msg = err instanceof Error ? err.message : 'Microphone access denied.';
      setErrorMessage(msg);
      setPhase('ready');
      onToastRef.current?.(`Microphone unavailable: ${msg}`);
    }
  }, [cacheInfo.cached, config.deviceId, loadCachedModel, refreshAudioDevices, teardownAudioNodes]);

  const runTranscribeOn16kPcm = useCallback(
    async (pcm16k: Float32Array, source: 'mic' | 'file'): Promise<string | null> => {
      const model = modelRef.current;
      if (!model) return null;
      if (pcm16k.length < 1600) {
        setPhase('ready');
        onToastRef.current?.('Recording too short — speak at least 0.2 seconds.');
        return null;
      }

      setPhase('transcribing');
      try {
        const res = await model.transcribe(pcm16k, 16000, {
          returnTimestamps: false,
          enableProfiling: true,
        });
        const cleanText = String(res?.utterance_text || '').trim();
        setPhase('ready');
        if (!cleanText) {
          onToastRef.current?.('No English speech detected.');
          return '';
        }
        setLastTranscript(cleanText);
        const entry: ParakeetTranscriptEntry = {
          id: `pk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          text: cleanText,
          durationSec: Math.round((pcm16k.length / 16000) * 10) / 10,
          rtf: typeof res?.metrics?.rtf === 'number' ? Number(res.metrics.rtf.toFixed(2)) : undefined,
          createdAt: Date.now(),
          source,
        };
        setHistory((prev) => [entry, ...prev.slice(0, 39)]);
        if (config.autoCopy && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(cleanText).catch(() => undefined);
        }
        return cleanText;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMessage(msg);
        setPhase('ready');
        onToastRef.current?.(`Transcription error: ${msg}`);
        return null;
      }
    },
    [config.autoCopy]
  );

  const stopListeningAndTranscribe = useCallback(async (): Promise<string | null> => {
    const chunks = pcmChunksRef.current.slice();
    const srcRate = nativeSampleRateRef.current;
    pcmChunksRef.current = [];
    teardownAudioNodes();

    const merged = mergePcmChunks(chunks);
    const pcm16k = resampleTo16kMono(merged, srcRate);
    return runTranscribeOn16kPcm(pcm16k, 'mic');
  }, [runTranscribeOn16kPcm, teardownAudioNodes]);

  const cancelListening = useCallback(() => {
    pcmChunksRef.current = [];
    teardownAudioNodes();
    setPhase(modelRef.current ? 'ready' : 'download_required');
  }, [teardownAudioNodes]);

  const transcribeAudioFile = useCallback(
    async (file: File): Promise<string | null> => {
      if (!modelRef.current) {
        if (cacheInfo.cached) {
          const ok = await loadCachedModel();
          if (!ok) return null;
        } else {
          setPhase('download_required');
          onToastRef.current?.('Please download the Parakeet English model first.');
          return null;
        }
      }
      setPhase('transcribing');
      try {
        const arrBuf = await file.arrayBuffer();
        const decodeCtx = new AudioContext({ sampleRate: 16000 });
        let decoded: AudioBuffer;
        try {
          decoded = await decodeCtx.decodeAudioData(arrBuf);
        } finally {
          await decodeCtx.close().catch(() => undefined);
        }
        const len = decoded.length;
        const mono = new Float32Array(len);
        const numCh = decoded.numberOfChannels || 1;
        for (let ch = 0; ch < numCh; ch++) {
          const data = decoded.getChannelData(ch);
          for (let i = 0; i < len; i++) {
            mono[i] += data[i] / numCh;
          }
        }
        const pcm16k = resampleTo16kMono(mono, decoded.sampleRate || 16000);
        return await runTranscribeOn16kPcm(pcm16k, 'file');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to decode audio file.';
        setErrorMessage(msg);
        setPhase('ready');
        onToastRef.current?.(msg);
        return null;
      }
    },
    [cacheInfo.cached, loadCachedModel, runTranscribeOn16kPcm]
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  const removeHistoryEntry = useCallback((id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const insertTextIntoLastTarget = useCallback((text: string): boolean => {
    const clean = text.trim();
    const el = lastFocusedElRef.current;
    if (!clean || !el || !document.body.contains(el)) return false;

    try {
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const before = el.value.slice(0, start);
      const after = el.value.slice(end);
      const spacer = before && !/\s$/.test(before) ? ' ' : '';
      const nextVal = `${before}${spacer}${clean}${after}`;
      const proto =
        el instanceof HTMLTextAreaElement
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
      const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (nativeSetter) {
        nativeSetter.call(el, nextVal);
      } else {
        el.value = nextVal;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.focus();
      const cursor = before.length + spacer.length + clean.length;
      el.setSelectionRange(cursor, cursor);
      return true;
    } catch {
      return false;
    }
  }, []);

  return {
    phase,
    variant: config.variant,
    inputMode: config.inputMode,
    autoCopy: config.autoCopy,
    deviceId: config.deviceId || '',
    devices,
    webGpuSupported,
    cacheInfo,
    downloadProgress,
    errorMessage,
    activeBackendLabel,
    spectrumBars,
    recordingSec,
    lastTranscript,
    setLastTranscript,
    history,
    setConfig,
    refreshCacheStatus,
    refreshAudioDevices,
    downloadAndInitialize,
    loadCachedModel,
    deleteCachedModel,
    startListening,
    stopListeningAndTranscribe,
    cancelListening,
    transcribeAudioFile,
    clearHistory,
    removeHistoryEntry,
    insertTextIntoLastTarget,
    hasLastFocusedEditable,
  };
}
