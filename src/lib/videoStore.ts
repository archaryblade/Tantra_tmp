import type { VideoWallpaperItem } from '../types.ts';
import { nowMs } from './time.ts';

const DB_NAME = 'learnos_live_wallpapers_v1';
const STORE_NAME = 'videos';
const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogv)$/i;

interface StoredVideoRecord {
  id: string;
  name: string;
  blob: Blob;
  addedAt: number;
}

function isVideoFile(file: File): boolean {
  return file.type.startsWith('video/') || VIDEO_EXT_RE.test(file.name);
}

function formatVideoDisplayName(file: File, fallbackIdx: number): string {
  const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  if (rel && rel.includes('/')) {
    const parts = rel.split('/').filter(Boolean);
    const cleaned = parts.length > 1 ? parts.slice(1).join(' / ') : parts[0];
    return cleaned.replace(/\.[^.]+$/, '') || `Wallpaper ${fallbackIdx + 1}`;
  }
  return file.name.replace(/\.[^.]+$/, '') || `Wallpaper ${fallbackIdx + 1}`;
}

function openVideoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open video store'));
  });
}

export async function saveLocalVideoFiles(files: FileList | File[]): Promise<VideoWallpaperItem[]> {
  const list = Array.from(files)
    .filter(isVideoFile)
    .sort((a, b) => {
      const ka = (a as File & { webkitRelativePath?: string }).webkitRelativePath || a.name;
      const kb = (b as File & { webkitRelativePath?: string }).webkitRelativePath || b.name;
      return ka.localeCompare(kb, undefined, { numeric: true, sensitivity: 'base' });
    });

  if (list.length === 0) return [];

  const db = await openVideoDb();
  const added: VideoWallpaperItem[] = [];

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const now = nowMs();
    list.forEach((file, idx) => {
      const id = `lvid_${now.toString(36)}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
      const record: StoredVideoRecord = {
        id,
        name: formatVideoDisplayName(file, idx),
        blob: file,
        addedAt: now + idx,
      };
      store.put(record);
      added.push({
        id,
        name: record.name,
        source: 'local',
        addedAt: record.addedAt,
      });
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed saving videos'));
  });

  db.close();
  return added;
}

type EntryLike = {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath?: string;
  file?: (cb: (f: File) => void, err?: () => void) => void;
  createReader?: () => { readEntries: (cb: (entries: EntryLike[]) => void, err?: () => void) => void };
};

async function collectFromEntry(entry: EntryLike): Promise<File[]> {
  if (entry.isFile && entry.file) {
    return new Promise((resolve) => {
      entry.file!(
        (f) => resolve(isVideoFile(f) ? [f] : []),
        () => resolve([])
      );
    });
  }
  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    const allEntries: EntryLike[] = [];
    const readBatch = (): Promise<void> =>
      new Promise((resolve) => {
        reader.readEntries(
          (batch) => {
            if (!batch || batch.length === 0) {
              resolve();
              return;
            }
            allEntries.push(...batch);
            readBatch().then(resolve);
          },
          () => resolve()
        );
      });
    await readBatch();
    const nested = await Promise.all(allEntries.map(collectFromEntry));
    return nested.flat();
  }
  return [];
}

export async function extractVideoFilesFromDrop(dataTransfer: DataTransfer): Promise<File[]> {
  const items = Array.from(dataTransfer.items || []);
  const entries = items
    .map((item) => {
      const fn = (item as unknown as { webkitGetAsEntry?: () => EntryLike | null }).webkitGetAsEntry;
      return fn ? fn.call(item) : null;
    })
    .filter((e): e is EntryLike => Boolean(e));

  if (entries.length > 0) {
    const collected = await Promise.all(entries.map(collectFromEntry));
    const flat = collected.flat();
    if (flat.length > 0) return flat;
  }

  return Array.from(dataTransfer.files || []).filter(isVideoFile);
}

export async function getLocalVideoBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openVideoDb();
    const record = await new Promise<StoredVideoRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result as StoredVideoRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record?.blob || null;
  } catch {
    return null;
  }
}

export async function deleteLocalVideo(id: string): Promise<void> {
  try {
    const db = await openVideoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore cleanup failures
  }
}

export async function clearAllLocalVideos(): Promise<void> {
  try {
    const db = await openVideoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore cleanup failures
  }
}
