import type { OmrAttemptRecord, PaperAttemptRecord, WorklogDB } from '../types.ts';
import { canonicalizeSubjectName } from './examPrep.ts';
import { nowMs, nowDate } from './time.ts';

export type PaperKind = 'full-paper' | 'marking-scheme' | 'paper-and-ms';
export type PaperExamType = 'al' | 'provincial' | 'school' | 'mock';

export interface PaperIndexEntry {
  id: string;
  subject: string;
  year: number;
  paper: string;
  medium: string;
  kind: PaperKind;
  examType?: PaperExamType;
  term?: 1 | 2 | 3;
  file: string;
  sha256: string;
  sizeBytes?: number;
  mimeType?: string;
}

export function normalizePaperKind(raw: unknown): PaperKind | null {
  if (raw === 'full-paper' || raw === 'marking-scheme' || raw === 'paper-and-ms') return raw;
  if (raw === 'mcq' || raw === 'structured' || raw === 'essay') return 'full-paper';
  return null;
}

export interface PaperSource {
  readonly sourceType: 'local_folder';
  readonly folderLabel: string;
  list(): Promise<PaperIndexEntry[]>;
  open(id: string): Promise<Blob>;
}

export interface WeakTopicRank {
  subject: string;
  topic: string;
  topicFrequency: number;
  marksLost: number;
  rankScore: number;
  working: string;
  samplePrompts: Array<{
    paperTitle: string;
    qNum: number;
    lostMarks: number;
    note?: string;
  }>;
}

const IDB_NAME = 'learnos_paper_hub_v1';
const IDB_VERSION = 1;
const STORE_HANDLES = 'handles';
const STORE_BLOBS = 'blobs';
const STORE_META = 'meta';

const OMR_LINK_KEY = 'learnos_pending_omr_paper_v1';

export interface PendingOmrLaunch {
  paperId: string;
  paperTitle: string;
  subject: string;
}

export function queuePaperForOmr(launch: PendingOmrLaunch): void {
  try {
    sessionStorage.setItem(OMR_LINK_KEY, JSON.stringify(launch));
  } catch {
    // ignore storage errors
  }
}

export function consumePendingOmrPaper(): PendingOmrLaunch | null {
  try {
    const raw = sessionStorage.getItem(OMR_LINK_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(OMR_LINK_KEY);
    const parsed = JSON.parse(raw) as PendingOmrLaunch;
    return parsed?.paperId ? parsed : null;
  } catch {
    return null;
  }
}

function openHubIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_HANDLES)) db.createObjectStore(STORE_HANDLES);
      if (!db.objectStoreNames.contains(STORE_BLOBS)) db.createObjectStore(STORE_BLOBS);
      if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

async function idbGet<T>(store: string, key: string): Promise<T | null> {
  try {
    const db = await openHubIdb();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbSet(store: string, key: string, val: unknown): Promise<void> {
  try {
    const db = await openHubIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore cache failure
  }
}

async function idbDelete(store: string, key: string): Promise<void> {
  try {
    const db = await openHubIdb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Lightweight deterministic FNV fallback if SubtleCrypto is absent in non-browser context
  const bytes = new Uint8Array(buffer);
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[bytes.length - 1 - i];
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`.repeat(4);
}

/**
 * Infers subject, year, paper label, medium, and kind from a past paper filename/path.
 */
export function inferPaperMetaFromFilename(
  filePath: string,
  db?: WorklogDB
): Omit<PaperIndexEntry, 'id' | 'file' | 'sha256'> {
  const clean = filePath.replace(/\\/g, '/');
  const low = clean.toLowerCase().replace(/[_./-]+/g, ' ');

  // Year (1970..2039)
  const yearMatch = clean.match(/(?:19[7-9]\d|20[0-3]\d)/);
  const year = yearMatch ? Number(yearMatch[0]) : nowDate().getFullYear();

  // Subject
  let rawSubj = 'General';
  if (/\b(phy|phys|physics)\b/i.test(low)) rawSubj = 'Physics';
  else if (/\b(chem|chemistry)\b/i.test(low)) rawSubj = 'Chemistry';
  else if (/\b(math|maths|combined maths|pure maths|applied maths)\b/i.test(low)) {
    rawSubj = 'Maths';
  } else if (/\b(bio|biology)\b/i.test(low)) rawSubj = 'Biology';
  else if (/\b(ict|computing)\b/i.test(low)) rawSubj = 'ICT';
  else if (/\b(econ|economics)\b/i.test(low)) rawSubj = 'Economics';
  else if (/\b(acc|accounting)\b/i.test(low)) rawSubj = 'Accounting';
  const subject = canonicalizeSubjectName(rawSubj, db);

  // Kind: Full Paper, Marking Scheme, or Full Paper + Marking Scheme
  const hasMsCue = /\b(marking|scheme|ms|answer|answers|key)\b/i.test(low);
  const hasPaperCue = /\b(paper|full|mcq|p1|p2|structured|essay|part)\b/i.test(low);
  let kind: PaperKind = 'full-paper';
  if (/\b(both|with ms|paper and ms|paper ms)\b/i.test(low) || (hasMsCue && hasPaperCue && !/\bp[12]?\s*(marking|scheme|ms)\b/i.test(low))) {
    kind = 'paper-and-ms';
  } else if (hasMsCue) {
    kind = 'marking-scheme';
  }

  // Exam Type & Term
  let examType: PaperExamType = 'al';
  let term: 1 | 2 | 3 | undefined;
  if (/\b(provincial|western|central|southern|northern|eastern|sabaragamuwa|uva|north western|north central|wp|cp|sp|nw)\b/i.test(low)) {
    examType = 'provincial';
  } else if (/\b(school|royal|ananda|visakha|college|vidyalaya)\b/i.test(low)) {
    examType = 'school';
  } else if (/\b(mock|model|practice|guess)\b/i.test(low)) {
    examType = 'mock';
  }
  if (examType === 'provincial' || examType === 'school') {
    if (/\b(term\s*3|3rd\s*term|t3)\b/i.test(low)) term = 3;
    else if (/\b(term\s*2|2nd\s*term|t2)\b/i.test(low)) term = 2;
    else term = 1;
  }

  // Medium
  let medium = 'English';
  if (/\b(sm|sinhala|sin)\b/i.test(low)) medium = 'Sinhala';
  else if (/\b(tm|tamil|tam)\b/i.test(low)) medium = 'Tamil';

  // Paper title label
  let paper = 'Full Paper';
  if (kind === 'paper-and-ms') {
    paper = 'Full Paper + Marking Scheme';
  } else if (kind === 'marking-scheme') {
    paper = 'Marking Scheme';
  } else if (/\b(pure)\b/i.test(low)) {
    paper = 'Pure Maths';
  } else if (/\b(applied)\b/i.test(low)) {
    paper = 'Applied Maths';
  } else if (/\b(mcq|p1|paper 1|paper i)\b/i.test(low)) {
    paper = 'Full Paper (MCQ)';
  } else if (/\b(p2|paper 2|paper ii|structured|essay)\b/i.test(low)) {
    paper = 'Full Paper (Part II)';
  }

  return { subject, year, paper, medium, kind, examType, ...(term ? { term } : {}) };
}

/**
 * Validates a papers.json index array against the strict Tantra Nous Paper Hub schema.
 */
export function validatePapersIndexSchema(input: unknown): {
  valid: boolean;
  entries: PaperIndexEntry[];
  errors: string[];
} {
  if (!Array.isArray(input)) {
    return { valid: false, entries: [], errors: ['papers.json root must be a JSON array.'] };
  }

  const entries: PaperIndexEntry[] = [];
  const errors: string[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < input.length; i++) {
    const raw = input[i] as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') {
      errors.push(`Row ${i}: entry must be an object.`);
      continue;
    }
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    const subject = typeof raw.subject === 'string' ? raw.subject.trim() : '';
    const year = Number(raw.year);
    const paper = typeof raw.paper === 'string' ? raw.paper.trim() : '';
    const medium = typeof raw.medium === 'string' ? raw.medium.trim() : '';
    const normalizedKind = normalizePaperKind(raw.kind);
    const rawExamType = raw.examType;
    const examType: PaperExamType =
      rawExamType === 'al' || rawExamType === 'provincial' || rawExamType === 'school' || rawExamType === 'mock'
        ? rawExamType
        : 'al';
    const rawTerm = Number(raw.term);
    const term: 1 | 2 | 3 | undefined =
      (examType === 'provincial' || examType === 'school') && (rawTerm === 1 || rawTerm === 2 || rawTerm === 3)
        ? rawTerm
        : examType === 'provincial' || examType === 'school'
          ? 1
          : undefined;
    const file = typeof raw.file === 'string' ? raw.file.trim() : '';
    const sha256 = typeof raw.sha256 === 'string' ? raw.sha256.trim().toLowerCase() : '';

    const rowErrs: string[] = [];
    if (!id) rowErrs.push('missing id');
    if (id && seenIds.has(id)) rowErrs.push(`duplicate id "${id}"`);
    if (!subject) rowErrs.push('missing subject');
    if (!Number.isInteger(year) || year < 1970 || year > 2099) rowErrs.push('invalid year');
    if (!paper) rowErrs.push('missing paper');
    if (!medium) rowErrs.push('missing medium');
    if (!normalizedKind) {
      rowErrs.push('kind must be full-paper | marking-scheme | paper-and-ms');
    }
    if (!file) rowErrs.push('missing file');
    if (!/^[a-f0-9]{64}$/.test(sha256)) rowErrs.push('sha256 must be 64 hex characters');

    if (rowErrs.length > 0) {
      errors.push(`Row ${i} (${id || file || 'unknown'}): ${rowErrs.join(', ')}`);
      continue;
    }

    seenIds.add(id);
    entries.push({
      id,
      subject,
      year,
      paper,
      medium,
      kind: normalizedKind!,
      examType,
      ...(term ? { term } : {}),
      file,
      sha256,
      sizeBytes: typeof raw.sizeBytes === 'number' ? raw.sizeBytes : undefined,
      mimeType: typeof raw.mimeType === 'string' ? raw.mimeType : undefined,
    });
  }

  return {
    valid: errors.length === 0,
    entries,
    errors,
  };
}

interface CachedBlobPayload {
  sha256: string;
  mimeType: string;
  data: ArrayBuffer;
  cachedAt: number;
}

export async function getCachedBlobBySha(sha256: string): Promise<Blob | null> {
  const hit = await idbGet<CachedBlobPayload>(STORE_BLOBS, sha256);
  if (!hit || !hit.data) return null;
  return new Blob([hit.data], { type: hit.mimeType || 'application/pdf' });
}

export async function cacheBlobBySha(sha256: string, blob: Blob): Promise<void> {
  const buf = await blob.arrayBuffer();
  await idbSet(STORE_BLOBS, sha256, {
    sha256,
    mimeType: blob.type || 'application/pdf',
    data: buf,
    cachedAt: nowMs(),
  } satisfies CachedBlobPayload);
}

export async function saveRememberedDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  await idbSet(STORE_HANDLES, 'rootDir', handle);
  await idbSet(STORE_META, 'lastFolderLabel', handle.name);
}

export async function loadRememberedDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  return idbGet<FileSystemDirectoryHandle>(STORE_HANDLES, 'rootDir');
}

export async function loadSavedPaperIndex(): Promise<{
  folderLabel: string;
  entries: PaperIndexEntry[];
} | null> {
  return idbGet<{ folderLabel: string; entries: PaperIndexEntry[] }>(STORE_META, 'papersIndex');
}

export async function savePaperIndexToCache(folderLabel: string, entries: PaperIndexEntry[]): Promise<void> {
  await idbSet(STORE_META, 'papersIndex', { folderLabel, entries });
}

export async function clearSavedPaperFolder(): Promise<void> {
  await idbDelete(STORE_HANDLES, 'rootDir');
  await idbDelete(STORE_META, 'papersIndex');
  await idbDelete(STORE_META, 'lastFolderLabel');
  await idbDelete(STORE_META, 'electronDirPath');
}

export interface ElectronFsBridge {
  isElectron?: boolean;
  pickDirectory?: () => Promise<string | null>;
  restoreAuthorizedDir?: (dirPath: string) => Promise<string | null>;
  listFilesRecursive?: (dirPath: string) => Promise<Array<{ relPath: string; sizeBytes?: number }>>;
  readFileBuffer?: (dirPath: string, relPath: string) => Promise<Uint8Array | ArrayBuffer>;
  writePaperFile?: (dirPath: string, relPath: string, textContent: string) => Promise<boolean>;
  saveExportFile?: (options: {
    defaultName: string;
    content: string;
    filters?: Array<{ name: string; extensions: string[] }>;
  }) => Promise<{ saved: boolean; canceled?: boolean; filePath?: string }>;
}

function getElectronFs(): ElectronFsBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { electronFs?: ElectronFsBridge };
  return w.electronFs || null;
}

export function supportsFileSystemAccess(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

interface ScannedFileItem {
  relPath: string;
  readFile: () => Promise<File | Blob>;
  sizeBytes?: number;
}

async function scanDirectoryHandleRecursive(
  dirHandle: FileSystemDirectoryHandle,
  prefix = ''
): Promise<{ files: ScannedFileItem[]; papersJsonBlob: Blob | null }> {
  const files: ScannedFileItem[] = [];
  let papersJsonBlob: Blob | null = null;
  const dirIterable = dirHandle as unknown as {
    entries(): AsyncIterable<[string, FileSystemHandle]>;
  };
  for await (const [name, handle] of dirIterable.entries()) {
    if (name.startsWith('.')) continue;
    const relPath = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === 'directory') {
      const sub = await scanDirectoryHandleRecursive(handle as FileSystemDirectoryHandle, relPath);
      files.push(...sub.files);
      if (!papersJsonBlob && sub.papersJsonBlob) papersJsonBlob = sub.papersJsonBlob;
    } else if (handle.kind === 'file') {
      const fh = handle as FileSystemFileHandle;
      if (relPath === 'papers.json') {
        papersJsonBlob = await fh.getFile();
      } else if (/\.(pdf|png|jpe?g|webp)$/i.test(name)) {
        files.push({
          relPath,
          readFile: () => fh.getFile(),
        });
      }
    }
  }
  return { files, papersJsonBlob };
}

export class LocalFolderSource implements PaperSource {
  readonly sourceType = 'local_folder' as const;
  readonly folderLabel: string;
  private entries: PaperIndexEntry[];
  private fileReaders: Map<string, () => Promise<Blob>>;
  private dirHandle?: FileSystemDirectoryHandle | null;
  private electronDirPath?: string | null;

  constructor(opts: {
    folderLabel: string;
    entries: PaperIndexEntry[];
    fileReaders: Map<string, () => Promise<Blob>>;
    dirHandle?: FileSystemDirectoryHandle | null;
    electronDirPath?: string | null;
  }) {
    this.folderLabel = opts.folderLabel;
    this.entries = opts.entries;
    this.fileReaders = opts.fileReaders;
    this.dirHandle = opts.dirHandle ?? null;
    this.electronDirPath = opts.electronDirPath ?? null;
  }

  async list(): Promise<PaperIndexEntry[]> {
    return this.entries;
  }

  updateEntries(next: PaperIndexEntry[]): void {
    this.entries = next;
    void savePaperIndexToCache(this.folderLabel, next);
  }

  async writePapersJsonIfWritable(): Promise<boolean> {
    if (this.electronDirPath) {
      const bridge = getElectronFs();
      if (bridge?.writePaperFile) {
        try {
          return await bridge.writePaperFile(
            this.electronDirPath,
            'papers.json',
            JSON.stringify(this.entries, null, 2)
          );
        } catch {
          return false;
        }
      }
    }
    if (!this.dirHandle) return false;
    try {
      // @ts-expect-error queryPermission/requestPermission are part of FS Access API
      const perm = await this.dirHandle.requestPermission?.({ mode: 'readwrite' });
      if (perm !== 'granted') return false;
      const fh = await this.dirHandle.getFileHandle('papers.json', { create: true });
      const writable = await fh.createWritable();
      await writable.write(JSON.stringify(this.entries, null, 2));
      await writable.close();
      return true;
    } catch {
      return false;
    }
  }

  async open(id: string): Promise<Blob> {
    const entry = this.entries.find((e) => e.id === id);
    if (!entry) throw new Error(`Paper "${id}" not found in index.`);

    const reader = this.fileReaders.get(entry.file) || this.fileReaders.get(id);
    // In Electron desktop mode, read directly from disk to avoid duplicating multi-MB PDFs in IndexedDB
    if (this.electronDirPath && reader) {
      return await reader();
    }

    // 1. Fast IndexedDB cache lookup by sha256
    const cached = await getCachedBlobBySha(entry.sha256);
    if (cached) return cached;

    // 2. Direct reader from folder handle / Electron fs / FileList
    if (!reader) {
      throw new Error(
        `File "${entry.file}" is not cached and requires re-selecting folder "${this.folderLabel}".`
      );
    }
    const blob = await reader();
    if (!this.electronDirPath) {
      await cacheBlobBySha(entry.sha256, blob);
    }
    return blob;
  }
}

async function buildEntriesFromScanned(
  folderLabel: string,
  scanned: ScannedFileItem[],
  existingJsonText: string | null,
  db?: WorklogDB,
  options: { cacheBlobs?: boolean } = { cacheBlobs: true }
): Promise<{
  entries: PaperIndexEntry[];
  fileReaders: Map<string, () => Promise<Blob>>;
  schemaWarnings: string[];
}> {
  const existingByFile = new Map<string, PaperIndexEntry>();
  const existingBySha = new Map<string, PaperIndexEntry>();
  const schemaWarnings: string[] = [];

  if (existingJsonText) {
    try {
      const parsed = JSON.parse(existingJsonText) as unknown;
      const validated = validatePapersIndexSchema(parsed);
      if (!validated.valid) {
        schemaWarnings.push(...validated.errors);
      }
      for (const e of validated.entries) {
        existingByFile.set(e.file, e);
        existingBySha.set(e.sha256, e);
      }
    } catch {
      schemaWarnings.push('Existing papers.json could not be parsed; rebuilt index from files.');
    }
  }

  // Also preserve manually edited metadata cached in IDB for matching sha256
  const cachedIndex = await loadSavedPaperIndex();
  if (cachedIndex) {
    for (const e of cachedIndex.entries) {
      if (!existingBySha.has(e.sha256)) {
        existingBySha.set(e.sha256, e);
      }
    }
  }

  const fileReaders = new Map<string, () => Promise<Blob>>();
  const entries: PaperIndexEntry[] = [];

  for (let i = 0; i < scanned.length; i++) {
    const item = scanned[i];
    const blob = await item.readFile();
    const buf = await blob.arrayBuffer();
    const sha256 = await sha256Hex(buf);
    const mimeType =
      blob.type || (item.relPath.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png');
    if (options.cacheBlobs !== false) {
      await cacheBlobBySha(sha256, new Blob([buf], { type: mimeType }));
    }

    const prev = existingByFile.get(item.relPath) || existingBySha.get(sha256);
    const inferred = inferPaperMetaFromFilename(item.relPath, db);
    const id = prev?.id || `paper_${sha256.slice(0, 10)}`;

    const entry: PaperIndexEntry = {
      id,
      subject: prev ? canonicalizeSubjectName(prev.subject, db) : inferred.subject,
      year: prev?.year ?? inferred.year,
      paper: prev?.paper ?? inferred.paper,
      medium: prev?.medium ?? inferred.medium,
      kind: (prev ? normalizePaperKind(prev.kind) : null) ?? inferred.kind,
      examType: prev?.examType ?? inferred.examType ?? 'al',
      ...(prev?.term || inferred.term ? { term: prev?.term ?? inferred.term } : {}),
      file: item.relPath,
      sha256,
      sizeBytes: buf.byteLength,
      mimeType,
    };

    fileReaders.set(item.relPath, item.readFile);
    fileReaders.set(id, item.readFile);
    entries.push(entry);
  }

  entries.sort((a, b) => b.year - a.year || a.subject.localeCompare(b.subject) || a.file.localeCompare(b.file));
  await savePaperIndexToCache(folderLabel, entries);
  return { entries, fileReaders, schemaWarnings };
}

export async function openFolderWithFileSystemAccess(db?: WorklogDB): Promise<{
  source: LocalFolderSource;
  schemaWarnings: string[];
}> {
  const picker = (window as unknown as {
    showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
  }).showDirectoryPicker;
  const dirHandle = await picker({ mode: 'read' });
  await saveRememberedDirectoryHandle(dirHandle);
  const { files, papersJsonBlob } = await scanDirectoryHandleRecursive(dirHandle);
  const existingJson = papersJsonBlob ? await papersJsonBlob.text() : null;
  const { entries, fileReaders, schemaWarnings } = await buildEntriesFromScanned(
    dirHandle.name,
    files,
    existingJson,
    db
  );
  return {
    source: new LocalFolderSource({
      folderLabel: dirHandle.name,
      entries,
      fileReaders,
      dirHandle,
    }),
    schemaWarnings,
  };
}

export async function restoreRememberedFolderSource(db?: WorklogDB): Promise<{
  source: LocalFolderSource | null;
  needsPermissionPrompt: boolean;
  rememberedLabel: string | null;
}> {
  const bridge = getElectronFs();
  if (bridge?.restoreAuthorizedDir && bridge.listFilesRecursive && bridge.readFileBuffer) {
    const rememberedDir = await idbGet<string>(STORE_META, 'electronDirPath');
    if (rememberedDir) {
      try {
        const verifiedDir = await bridge.restoreAuthorizedDir(rememberedDir);
        if (verifiedDir) {
          const opened = await loadElectronFolderAtPath(bridge, verifiedDir, db);
          return {
            source: opened.source,
            needsPermissionPrompt: false,
            rememberedLabel: opened.source.folderLabel,
          };
        }
      } catch {
        // Fall through to browser handle or cached index
      }
    }
  }

  const handle = await loadRememberedDirectoryHandle();
  if (handle) {
    try {
      // @ts-expect-error queryPermission is standard in Chromium FS Access API
      const perm = await handle.queryPermission?.({ mode: 'read' });
      if (perm === 'granted') {
        const { files, papersJsonBlob } = await scanDirectoryHandleRecursive(handle);
        const existingJson = papersJsonBlob ? await papersJsonBlob.text() : null;
        const { entries, fileReaders } = await buildEntriesFromScanned(
          handle.name,
          files,
          existingJson,
          db
        );
        return {
          source: new LocalFolderSource({
            folderLabel: handle.name,
            entries,
            fileReaders,
            dirHandle: handle,
          }),
          needsPermissionPrompt: false,
          rememberedLabel: handle.name,
        };
      }
      // Permission needs a user gesture — return cached index right away so UI is usable immediately
      const cached = await loadSavedPaperIndex();
      return {
        source: cached
          ? new LocalFolderSource({
              folderLabel: handle.name,
              entries: cached.entries,
              fileReaders: new Map(),
              dirHandle: handle,
            })
          : null,
        needsPermissionPrompt: true,
        rememberedLabel: handle.name,
      };
    } catch {
      // Fall back to cached metadata/blobs below
    }
  }

  const cached = await loadSavedPaperIndex();
  if (cached && cached.entries.length > 0) {
    return {
      source: new LocalFolderSource({
        folderLabel: cached.folderLabel,
        entries: cached.entries,
        fileReaders: new Map(),
      }),
      needsPermissionPrompt: false,
      rememberedLabel: cached.folderLabel,
    };
  }
  return { source: null, needsPermissionPrompt: false, rememberedLabel: null };
}

export async function requestSavedFolderPermission(db?: WorklogDB): Promise<LocalFolderSource | null> {
  const handle = await loadRememberedDirectoryHandle();
  if (!handle) return null;
  // @ts-expect-error requestPermission is standard in Chromium FS Access API
  const perm = await handle.requestPermission?.({ mode: 'read' });
  if (perm !== 'granted') return null;
  const { files, papersJsonBlob } = await scanDirectoryHandleRecursive(handle);
  const existingJson = papersJsonBlob ? await papersJsonBlob.text() : null;
  const { entries, fileReaders } = await buildEntriesFromScanned(
    handle.name,
    files,
    existingJson,
    db
  );
  return new LocalFolderSource({
    folderLabel: handle.name,
    entries,
    fileReaders,
    dirHandle: handle,
  });
}

export async function openFolderFromFileList(
  fileList: FileList,
  db?: WorklogDB
): Promise<{
  source: LocalFolderSource;
  schemaWarnings: string[];
}> {
  const filesArr = Array.from(fileList);
  const firstRel = filesArr[0]?.webkitRelativePath || 'Local Folder';
  const folderLabel = firstRel.includes('/') ? firstRel.split('/')[0] : 'Local Folder';
  let papersJsonFile: File | null = null;
  const scanned: ScannedFileItem[] = [];

  for (const f of filesArr) {
    const rel = f.webkitRelativePath
      ? f.webkitRelativePath.replace(/^[^/]+\//, '')
      : f.name;
    if (rel === 'papers.json') {
      papersJsonFile = f;
    } else if (/\.(pdf|png|jpe?g|webp)$/i.test(f.name)) {
      scanned.push({ relPath: rel, readFile: async () => f, sizeBytes: f.size });
    }
  }

  const existingJson = papersJsonFile ? await papersJsonFile.text() : null;
  const { entries, fileReaders, schemaWarnings } = await buildEntriesFromScanned(
    folderLabel,
    scanned,
    existingJson,
    db
  );
  return {
    source: new LocalFolderSource({
      folderLabel,
      entries,
      fileReaders,
    }),
    schemaWarnings,
  };
}

async function loadElectronFolderAtPath(
  bridge: ElectronFsBridge,
  dirPath: string,
  db?: WorklogDB
): Promise<{
  source: LocalFolderSource;
  schemaWarnings: string[];
}> {
  const list = await bridge.listFilesRecursive!(dirPath);
  const folderLabel = dirPath.split(/[/\\]/).filter(Boolean).pop() || dirPath;
  await idbSet(STORE_META, 'electronDirPath', dirPath);
  let existingJson: string | null = null;
  const scanned: ScannedFileItem[] = [];

  for (const item of list) {
    if (item.relPath === 'papers.json') {
      const buf = await bridge.readFileBuffer!(dirPath, item.relPath);
      existingJson = new TextDecoder().decode(buf);
    } else if (/\.(pdf|png|jpe?g|webp)$/i.test(item.relPath)) {
      scanned.push({
        relPath: item.relPath,
        sizeBytes: item.sizeBytes,
        readFile: async () => {
          const raw = await bridge.readFileBuffer!(dirPath, item.relPath);
          const arrBuf: ArrayBuffer =
            raw instanceof ArrayBuffer
              ? raw
              : raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
          return new Blob([arrBuf], {
            type: item.relPath.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png',
          });
        },
      });
    }
  }

  const { entries, fileReaders, schemaWarnings } = await buildEntriesFromScanned(
    folderLabel,
    scanned,
    existingJson,
    db,
    { cacheBlobs: false }
  );
  return {
    source: new LocalFolderSource({
      folderLabel,
      entries,
      fileReaders,
      electronDirPath: dirPath,
    }),
    schemaWarnings,
  };
}

export async function openFolderWithElectronFs(db?: WorklogDB): Promise<{
  source: LocalFolderSource;
  schemaWarnings: string[];
} | null> {
  const bridge = getElectronFs();
  if (!bridge?.pickDirectory || !bridge.listFilesRecursive || !bridge.readFileBuffer) return null;
  const dirPath = await bridge.pickDirectory();
  if (!dirPath) return null;
  return loadElectronFolderAtPath(bridge, dirPath, db);
}

/**
 * Weak-topic ranking = topicFrequency × marksLost, with explicit arithmetic working shown.
 */
export function computeWeakTopicRanks(
  paperAttempts: PaperAttemptRecord[] = [],
  omrAttempts: OmrAttemptRecord[] = []
): WeakTopicRank[] {
  const map = new Map<
    string,
    {
      subject: string;
      topic: string;
      topicFrequency: number;
      marksLost: number;
      samplePrompts: WeakTopicRank['samplePrompts'];
    }
  >();

  for (const att of paperAttempts) {
    for (const q of att.questions || []) {
      const lost = Math.max(0, Number((q.max - q.got).toFixed(2)));
      if (lost <= 0) continue;
      const subj = att.subject || 'General';
      const topic = (q.topic || 'General').trim() || 'General';
      const key = `${subj.toLowerCase()}::${topic.toLowerCase()}`;
      const cur = map.get(key) || {
        subject: subj,
        topic,
        topicFrequency: 0,
        marksLost: 0,
        samplePrompts: [],
      };
      cur.topicFrequency += 1;
      cur.marksLost = Number((cur.marksLost + lost).toFixed(2));
      cur.samplePrompts.push({
        paperTitle: att.paperTitle,
        qNum: q.qNum,
        lostMarks: lost,
        note: q.note,
      });
      map.set(key, cur);
    }
  }

  for (const omr of omrAttempts) {
    const perQuestionMax = Math.max(0.5, omr.scheme?.correctMarks ?? 1);
    for (const q of omr.questions || []) {
      if (q.correctOption == null) continue;
      if (q.selected === q.correctOption) continue;
      const subj = omr.subject || 'General';
      const topic = (q.topic || 'MCQ').trim() || 'MCQ';
      const key = `${subj.toLowerCase()}::${topic.toLowerCase()}`;
      const cur = map.get(key) || {
        subject: subj,
        topic,
        topicFrequency: 0,
        marksLost: 0,
        samplePrompts: [],
      };
      cur.topicFrequency += 1;
      cur.marksLost = Number((cur.marksLost + perQuestionMax).toFixed(2));
      cur.samplePrompts.push({
        paperTitle: omr.title,
        qNum: q.qNum,
        lostMarks: perQuestionMax,
        note: q.selected == null ? 'Left blank' : `Picked ${q.selected}, Key ${q.correctOption}`,
      });
      map.set(key, cur);
    }
  }

  const list: WeakTopicRank[] = Array.from(map.values()).map((item) => {
    const rankScore = Number((item.topicFrequency * item.marksLost).toFixed(2));
    return {
      subject: item.subject,
      topic: item.topic,
      topicFrequency: item.topicFrequency,
      marksLost: item.marksLost,
      rankScore,
      working: `${item.topicFrequency} × ${item.marksLost} = ${rankScore}`,
      samplePrompts: item.samplePrompts.slice(0, 8),
    };
  });

  list.sort((a, b) => b.rankScore - a.rankScore || b.marksLost - a.marksLost);
  return list;
}
