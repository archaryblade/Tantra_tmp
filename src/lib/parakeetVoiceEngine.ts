export type ParakeetVariantId = 'wasm-int8' | 'webgpu-hybrid';
export type ParakeetInputMode = 'toggle' | 'hold';
export type ParakeetPhase =
  | 'checking'
  | 'download_required'
  | 'downloading'
  | 'initializing'
  | 'ready'
  | 'listening'
  | 'transcribing'
  | 'error';

export interface ParakeetDownloadProgress {
  file: string;
  loadedBytes: number;
  totalBytes: number;
  filePercent: number;
  overallPercent: number;
  filesCompleted: number;
  totalFiles: number;
}

export interface ParakeetTranscriptEntry {
  id: string;
  text: string;
  durationSec: number;
  rtf?: number;
  createdAt: number;
  source: 'mic' | 'file';
}

export interface ParakeetCacheInfo {
  cached: boolean;
  bytes: number;
  fileCount: number;
}

export interface ParakeetVoiceConfigState {
  variant: ParakeetVariantId;
  inputMode: ParakeetInputMode;
  autoCopy: boolean;
  deviceId?: string;
}

export const PARAKEET_ENGLISH_MODEL_ID = 'parakeet-tdt-0.6b-v2';
export const PARAKEET_ENGLISH_REPO_ID = 'ysdede/parakeet-tdt-0.6b-v2-onnx';
const PARAKEET_IDB_NAME = 'parakeet-cache-db';
const PARAKEET_IDB_STORE = 'file-store';

export const PARAKEET_VARIANTS: Record<
  ParakeetVariantId,
  {
    id: ParakeetVariantId;
    label: string;
    labelSi: string;
    backend: 'wasm' | 'webgpu';
    encoderQuant: 'int8' | 'fp32';
    decoderQuant: 'int8';
    approxSizeLabel: string;
    detail: string;
  }
> = {
  'wasm-int8': {
    id: 'wasm-int8',
    label: 'WASM INT8 (English Only · Recommended)',
    labelSi: 'WASM INT8 (ඉංග්‍රීසි පමණි · නිර්දේශිත)',
    backend: 'wasm',
    encoderQuant: 'int8',
    decoderQuant: 'int8',
    approxSizeLabel: '~650 MB',
    detail: 'Quantized INT8 weights cached in browser storage. Works on all browsers offline once downloaded.',
  },
  'webgpu-hybrid': {
    id: 'webgpu-hybrid',
    label: 'WebGPU Hybrid (English Only · GPU Encoder)',
    labelSi: 'WebGPU Hybrid (ඉංග්‍රීසි පමණි · GPU වේගවත්)',
    backend: 'webgpu',
    encoderQuant: 'fp32',
    decoderQuant: 'int8',
    approxSizeLabel: '~2.4 GB',
    detail: 'FP32 encoder on WebGPU + INT8 WASM decoder for maximum GPU throughput on high-VRAM desktops.',
  },
};

export interface ParakeetVoiceController {
  phase: ParakeetPhase;
  variant: ParakeetVariantId;
  inputMode: ParakeetInputMode;
  autoCopy: boolean;
  deviceId: string;
  devices: Array<{ deviceId: string; label: string }>;
  webGpuSupported: boolean;
  cacheInfo: ParakeetCacheInfo;
  downloadProgress: ParakeetDownloadProgress | null;
  errorMessage: string | null;
  activeBackendLabel: string;
  spectrumBars: number[];
  recordingSec: number;
  lastTranscript: string;
  setLastTranscript: (text: string) => void;
  history: ParakeetTranscriptEntry[];
  setConfig: (patch: Partial<ParakeetVoiceConfigState>) => void;
  refreshCacheStatus: (variantOverride?: ParakeetVariantId) => Promise<ParakeetCacheInfo>;
  refreshAudioDevices: () => Promise<void>;
  downloadAndInitialize: (variantOverride?: ParakeetVariantId) => Promise<boolean>;
  loadCachedModel: (variantOverride?: ParakeetVariantId) => Promise<boolean>;
  deleteCachedModel: () => Promise<void>;
  startListening: () => Promise<void>;
  stopListeningAndTranscribe: () => Promise<string | null>;
  cancelListening: () => void;
  transcribeAudioFile: (file: File) => Promise<string | null>;
  clearHistory: () => void;
  removeHistoryEntry: (id: string) => void;
  insertTextIntoLastTarget: (text: string) => boolean;
  hasLastFocusedEditable: boolean;
}

function getExpectedVariantFiles(variant: ParakeetVariantId): string[] {
  if (variant === 'webgpu-hybrid') {
    return ['encoder-model.onnx', 'decoder_joint-model.int8.onnx', 'vocab.txt'];
  }
  return ['encoder-model.int8.onnx', 'decoder_joint-model.int8.onnx', 'vocab.txt'];
}

export async function inspectParakeetIdbCache(
  variant: ParakeetVariantId
): Promise<ParakeetCacheInfo> {
  if (typeof indexedDB === 'undefined') {
    return { cached: false, bytes: 0, fileCount: 0 };
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(PARAKEET_IDB_NAME, 1);
      req.onupgradeneeded = (ev) => {
        const db = (ev.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(PARAKEET_IDB_STORE)) {
          db.createObjectStore(PARAKEET_IDB_STORE);
        }
      };
      req.onerror = () => resolve({ cached: false, bytes: 0, fileCount: 0 });
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PARAKEET_IDB_STORE)) {
          db.close();
          resolve({ cached: false, bytes: 0, fileCount: 0 });
          return;
        }
        try {
          const tx = db.transaction([PARAKEET_IDB_STORE], 'readonly');
          const store = tx.objectStore(PARAKEET_IDB_STORE);
          const keysReq = store.getAllKeys();
          keysReq.onerror = () => {
            db.close();
            resolve({ cached: false, bytes: 0, fileCount: 0 });
          };
          keysReq.onsuccess = async () => {
            const keys = (keysReq.result || []).map((k) => String(k));
            const matchingRepoKeys = keys.filter((k) =>
              k.startsWith(`hf-${PARAKEET_ENGLISH_REPO_ID}-`)
            );
            const expectedFiles = getExpectedVariantFiles(variant);
            const hasAllRequired = expectedFiles.every((file) =>
              matchingRepoKeys.some((k) => k.endsWith(`-${file}`) || k.endsWith(`/${file}`))
            );

            let totalBytes = 0;
            await Promise.all(
              matchingRepoKeys.map(
                (k) =>
                  new Promise<void>((resKey) => {
                    try {
                      const getReq = store.get(k);
                      getReq.onsuccess = () => {
                        const val = getReq.result as Blob | undefined;
                        if (val && typeof val.size === 'number') totalBytes += val.size;
                        resKey();
                      };
                      getReq.onerror = () => resKey();
                    } catch {
                      resKey();
                    }
                  })
              )
            );
            db.close();
            resolve({
              cached: hasAllRequired,
              bytes: totalBytes,
              fileCount: matchingRepoKeys.length,
            });
          };
        } catch {
          db.close();
          resolve({ cached: false, bytes: 0, fileCount: 0 });
        }
      };
    } catch {
      resolve({ cached: false, bytes: 0, fileCount: 0 });
    }
  });
}

export async function purgeParakeetIdbCache(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await new Promise<void>((resolve) => {
    try {
      const req = indexedDB.open(PARAKEET_IDB_NAME, 1);
      req.onerror = () => resolve();
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PARAKEET_IDB_STORE)) {
          db.close();
          resolve();
          return;
        }
        try {
          const tx = db.transaction([PARAKEET_IDB_STORE], 'readwrite');
          const store = tx.objectStore(PARAKEET_IDB_STORE);
          const keysReq = store.getAllKeys();
          keysReq.onsuccess = () => {
            const keys = (keysReq.result || []).map((k) => String(k));
            for (const k of keys) {
              if (k.startsWith(`hf-${PARAKEET_ENGLISH_REPO_ID}-`)) {
                store.delete(k);
              }
            }
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            resolve();
          };
        } catch {
          db.close();
          resolve();
        }
      };
    } catch {
      resolve();
    }
  });
}

/**
 * Downsamples mono Float32 PCM from srcRate to 16000 Hz using linear interpolation.
 */
export function resampleTo16kMono(input: Float32Array, srcRate: number): Float32Array {
  if (!input.length) return new Float32Array(0);
  if (srcRate === 16000) return input;
  const ratio = srcRate / 16000;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(input.length - 1, idx + 1)] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

export function mergePcmChunks(chunks: Float32Array[]): Float32Array {
  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}
