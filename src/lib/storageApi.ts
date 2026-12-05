import type {
  AcademicProfile,
  CustomSubjectItem,
  ExamCampaign,
  PaperClassGroup,
  PlanConfig,
  RoutineBlueprint,
  ScheduleBlock,
  TermTestRecord,
  TermTestSubjectMark,
  UnifiedUnit,
  UnitMarkYear,
  WorklogDB,
} from '../types.ts';
import { nowMs } from './time.ts';
import { sanitizeWorklogDB } from './migrate.ts';
import { migrateToCurrent } from './schemaMigrations.ts';
import {
  applyPortablePlanDataToDb,
  buildEffectivePlan,
  createBlankPlanConfig,
  createEmptyWorklogDb,
  mergeBundleIntoDb,
  parseDataImportJson,
  parsePlanImportJson,
  parseSyllabusImportJson,
  type PlanPortableData,
  type RawSyllabus,
} from './planImport.ts';
import {
  isDoomEasterEggDisabledClient,
  markDoomEasterEggSeenClient,
  purgeBrowserDoomCache,
} from './doomEasterEgg.ts';

export type StorageBackendMode = 'server' | 'browser';

const PREVIEW_STORAGE_KEY = 'tantra_preview_db_v1';
const AUTOSAVE_BACKUP_KEY = 'tantra_autosave_backup_v1';
const CONFLICT_BACKUP_KEY = 'tantra_conflict_backup_v1';
const PREVIEW_PLAN_KEY = 'tantra_preview_plan_v1';
const PREVIEW_SYLLABUS_KEY = 'tantra_preview_syllabus_v1';

const LEGACY_KEY_MIGRATIONS: ReadonlyArray<[string, string]> = [
  ['learnos_preview_db_v1', PREVIEW_STORAGE_KEY],
  ['learnos_autosave_backup_v1', AUTOSAVE_BACKUP_KEY],
];

let lastKnownServerRev = 0;

export interface WorkspaceBootstrapResult {
  db: WorklogDB;
  plan: PlanConfig;
  syllabusRaw: unknown;
  hasCustomPlan: boolean;
  hasCustomSyllabus: boolean;
  mode: StorageBackendMode;
  corruptRecoveryPath?: string;
}

export interface SetupImportBundle extends PlanPortableData {
  dataRaw?: Partial<WorklogDB>;
  planRaw?: Partial<PlanConfig>;
  syllabusRaw?: RawSyllabus;
  directUnits?: UnifiedUnit[];
  markSetupCompleted?: boolean;
}

export type PersistWorkspaceResult =
  | { rev: number; updated: number; mergedDb?: WorklogDB }
  | { conflictStashed: true; serverRev: number; serverDb?: WorklogDB }
  | null;

type FetchJsonResult<T> =
  | { ok: true; data: T }
  | { ok: false; kind: 'offline'; error: string }
  | { ok: false; kind: 'http'; status: number; error: string };

async function fetchJsonResult<T>(url: string, init?: RequestInit): Promise<FetchJsonResult<T>> {
  try {
    const res = await fetch(url, init);
    const ct = res.headers.get('content-type') || '';
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      if (ct.includes('application/json')) {
        try {
          const body = (await res.json()) as { error?: string };
          if (body?.error) detail = body.error;
        } catch {
          // ignore JSON parse failure on error body
        }
      }
      return { ok: false, kind: 'http', status: res.status, error: detail };
    }
    if (!ct.includes('application/json')) {
      return {
        ok: false,
        kind: 'http',
        status: res.status || 502,
        error: `Expected JSON response from ${url}, got ${ct || 'unknown content-type'}`,
      };
    }
    return { ok: true, data: (await res.json()) as T };
  } catch (err) {
    return { ok: false, kind: 'offline', error: String(err) };
  }
}

export type StorageWarningListener = (message: string) => void;
const storageWarningListeners = new Set<StorageWarningListener>();
let lastWarningMsg = '';
let lastWarningAt = 0;

export function subscribeStorageWarnings(cb: StorageWarningListener): () => void {
  storageWarningListeners.add(cb);
  return () => {
    storageWarningListeners.delete(cb);
  };
}

export function emitStorageWarning(message: string): void {
  const now = Date.now();
  if (message === lastWarningMsg && now - lastWarningAt < 8000) return;
  lastWarningMsg = message;
  lastWarningAt = now;
  for (const cb of storageWarningListeners) {
    try {
      cb(message);
    } catch {
      // Ignore listener failure
    }
  }
}

const WORKSPACE_IDB_NAME = 'tantra_workspace_idb_v1';
const WORKSPACE_IDB_STORE = 'kv';

function openWorkspaceIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(WORKSPACE_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(WORKSPACE_IDB_STORE)) {
        idb.createObjectStore(WORKSPACE_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open workspace IndexedDB'));
  });
}

async function idbGetJson<T>(key: string): Promise<T | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const idb = await openWorkspaceIdb();
    const res = await new Promise<T | null>((resolve) => {
      const tx = idb.transaction(WORKSPACE_IDB_STORE, 'readonly');
      const req = tx.objectStore(WORKSPACE_IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    });
    idb.close();
    return res;
  } catch {
    return null;
  }
}

async function idbSetJson(key: string, payload: unknown): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  try {
    const idb = await openWorkspaceIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(WORKSPACE_IDB_STORE, 'readwrite');
      tx.objectStore(WORKSPACE_IDB_STORE).put(payload, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
    });
    idb.close();
    return true;
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    console.warn('[storageApi] IndexedDB write failed:', err);
    emitStorageWarning(
      isQuota
        ? 'Browser storage quota exceeded while saving workspace to IndexedDB. Please export a backup.'
        : `Failed to save workspace to browser IndexedDB: ${String((err as Error)?.message || err)}`
    );
    return false;
  }
}

async function idbDeleteKey(key: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const idb = await openWorkspaceIdb();
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(WORKSPACE_IDB_STORE, 'readwrite');
      tx.objectStore(WORKSPACE_IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    idb.close();
  } catch {
    // Ignore IDB delete error
  }
}

function readLocalStorageJson<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeLocalStorageJson(key: string, payload: unknown): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(key, JSON.stringify(payload));
    return true;
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    console.warn(`[storageApi] localStorage write failed for "${key}":`, err);
    emitStorageWarning(
      isQuota
        ? 'Browser localStorage 5 MB quota reached — workspace could not be backed up locally. Please export a backup or free browser storage.'
        : `Unable to write local browser storage (${String((err as Error)?.message || err)}).`
    );
    return false;
  }
}

function removeLocalStorageKey(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

function migrateLegacyLocalStorageKeys(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    for (const [legacyKey, nextKey] of LEGACY_KEY_MIGRATIONS) {
      const legacyVal = window.localStorage.getItem(legacyKey);
      if (legacyVal !== null) {
        if (window.localStorage.getItem(nextKey) === null) {
          window.localStorage.setItem(nextKey, legacyVal);
        }
        window.localStorage.removeItem(legacyKey);
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

function readLocalStorageDb(key: string): Partial<WorklogDB> | null {
  return readLocalStorageJson<Partial<WorklogDB>>(key);
}

function writeLocalStorageDb(key: string, db: WorklogDB): void {
  writeLocalStorageJson(key, db);
}

export function readConflictBackup(): WorklogDB | null {
  return readLocalStorageJson<WorklogDB>(CONFLICT_BACKUP_KEY);
}

export function clearConflictBackup(): void {
  removeLocalStorageKey(CONFLICT_BACKUP_KEY);
}

function parseBrowserEffectivePlan(
  planRaw: Partial<PlanConfig> | null,
  storedSyl: RawSyllabus | { directUnits?: UnifiedUnit[]; syllabusRaw?: RawSyllabus } | null
): {
  plan: PlanConfig;
  syllabusRaw: unknown;
  hasCustomPlan: boolean;
  hasCustomSyllabus: boolean;
} {
  let rawSyllabus: RawSyllabus | null = null;
  let directUnits: UnifiedUnit[] | null = null;
  if (storedSyl && typeof storedSyl === 'object') {
    if ('directUnits' in storedSyl && Array.isArray(storedSyl.directUnits)) {
      directUnits = storedSyl.directUnits;
    } else if ('syllabusRaw' in storedSyl && storedSyl.syllabusRaw && typeof storedSyl.syllabusRaw === 'object') {
      rawSyllabus = storedSyl.syllabusRaw as RawSyllabus;
    } else {
      rawSyllabus = storedSyl as RawSyllabus;
    }
  }
  const hasCustomPlan = Boolean(planRaw);
  const hasCustomSyllabus = Boolean(rawSyllabus || directUnits);
  const plan =
    hasCustomPlan || hasCustomSyllabus
      ? buildEffectivePlan(planRaw, rawSyllabus, directUnits, {
          includeExtraSyllabusSubjects: hasCustomSyllabus,
        })
      : createBlankPlanConfig();
  return {
    plan,
    syllabusRaw: directUnits ? { units: directUnits } : rawSyllabus,
    hasCustomPlan,
    hasCustomSyllabus,
  };
}

async function loadBrowserEffectivePlanAsync(): Promise<{
  plan: PlanConfig;
  syllabusRaw: unknown;
  hasCustomPlan: boolean;
  hasCustomSyllabus: boolean;
}> {
  let planRaw = await idbGetJson<Partial<PlanConfig>>(PREVIEW_PLAN_KEY);
  if (!planRaw) {
    planRaw = readLocalStorageJson<Partial<PlanConfig>>(PREVIEW_PLAN_KEY);
    if (planRaw) {
      await idbSetJson(PREVIEW_PLAN_KEY, planRaw);
    }
  }
  let storedSyl = await idbGetJson<
    RawSyllabus | { directUnits?: UnifiedUnit[]; syllabusRaw?: RawSyllabus }
  >(PREVIEW_SYLLABUS_KEY);
  if (!storedSyl) {
    storedSyl = readLocalStorageJson<
      RawSyllabus | { directUnits?: UnifiedUnit[]; syllabusRaw?: RawSyllabus }
    >(PREVIEW_SYLLABUS_KEY);
    if (storedSyl) {
      await idbSetJson(PREVIEW_SYLLABUS_KEY, storedSyl);
    }
  }
  return parseBrowserEffectivePlan(planRaw, storedSyl);
}

export async function saveTextExport(opts: {
  filename: string;
  content: string;
  mimeType: string;
  filterName?: string;
  extensions?: string[];
}): Promise<'saved' | 'canceled' | 'browser'> {
  if (typeof window !== 'undefined') {
    const w = window as unknown as {
      electronFs?: {
        saveExportFile?: (args: {
          defaultName: string;
          content: string;
          filters?: Array<{ name: string; extensions: string[] }>;
        }) => Promise<{ saved: boolean; canceled?: boolean; filePath?: string }>;
      };
    };
    if (w.electronFs?.saveExportFile) {
      const res = await w.electronFs.saveExportFile({
        defaultName: opts.filename,
        content: opts.content,
        filters: opts.extensions
          ? [{ name: opts.filterName || 'Export File', extensions: opts.extensions }]
          : undefined,
      });
      if (res.canceled) return 'canceled';
      if (res.saved) return 'saved';
    }
    const blob = new Blob([opts.content], { type: opts.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = opts.filename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return 'browser';
}

export function isAutosaveActive(db?: Pick<WorklogDB, 'autosaveEnabled'> | null): boolean {
  return db?.autosaveEnabled !== false;
}

export function clearLocalAutosaveBackup(): void {
  removeLocalStorageKey(AUTOSAVE_BACKUP_KEY);
  removeLocalStorageKey(CONFLICT_BACKUP_KEY);
  void idbDeleteKey(AUTOSAVE_BACKUP_KEY);
}

export function saveLocalBackupSync(db: WorklogDB): void {
  void idbSetJson(AUTOSAVE_BACKUP_KEY, db);
  writeLocalStorageDb(AUTOSAVE_BACKUP_KEY, db);
}

export function flushWorkspaceBeacon(db: WorklogDB, mode: StorageBackendMode): void {
  if (!isAutosaveActive(db)) return;
  saveLocalBackupSync(db);
  if (mode !== 'server' || typeof window === 'undefined') {
    if (mode === 'browser') {
      void idbSetJson(PREVIEW_STORAGE_KEY, db);
      writeLocalStorageDb(PREVIEW_STORAGE_KEY, db);
    }
    return;
  }
  // Never force-overwrite on unload; if another tab incremented rev, server returns 409 and localStorage preserves our edits.
  const canSendBeacon = typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function';
  const targetUrl = '/api/worklog';
  const payload = JSON.stringify(db);
  if (canSendBeacon) {
    try {
      const blob = new Blob([payload], { type: 'application/json' });
      if (navigator.sendBeacon(targetUrl, blob)) {
        return;
      }
    } catch {
      // Fall back to keepalive fetch
    }
  }
  try {
    void fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    });
  } catch {
    // Best-effort unload flush; localStorage backup already saved synchronously
  }
}

function blockProgressRank(b: ScheduleBlock): number {
  const statusScore =
    b.status === 'completed'
      ? 400_000
      : b.status === 'running'
        ? 300_000
        : b.status === 'paused'
          ? 200_000
          : b.status === 'missed'
            ? 100_000
            : 0;
  return statusScore + (b.elapsedSec || 0);
}

function mergeBlockLists(serverList: ScheduleBlock[] | undefined, localList: ScheduleBlock[] | undefined): ScheduleBlock[] | undefined {
  if (!serverList && !localList) return undefined;
  const byId = new Map<string, ScheduleBlock>();
  for (const b of serverList || []) {
    byId.set(b.id, b);
  }
  for (const b of localList || []) {
    const existing = byId.get(b.id);
    if (!existing || blockProgressRank(b) >= blockProgressRank(existing)) {
      byId.set(b.id, b);
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.start - b.start || a.end - b.end);
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function mergeDeepRecord(
  a: Record<string, unknown> | undefined,
  b: Record<string, unknown> | undefined
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(a || {}) };
  for (const [k, bVal] of Object.entries(b || {})) {
    const aVal = out[k];
    if (typeof aVal === 'boolean' && typeof bVal === 'boolean') {
      out[k] = aVal || bVal;
    } else if (isPlainRecord(aVal) && isPlainRecord(bVal)) {
      out[k] = mergeDeepRecord(aVal, bVal);
    } else if (bVal !== undefined) {
      out[k] = bVal;
    }
  }
  return out;
}

function unitMarkRank(m: UnitMarkYear): number {
  return (m.mt || 0) + (m.st || 0) + (m.et || 0) + ((m.mg || 0) + (m.sg || 0) + (m.eg || 0)) * 0.001;
}

function mergeUnitMarks(
  serverMarks: WorklogDB['unitMarks'] | undefined,
  localMarks: WorklogDB['unitMarks'] | undefined,
  preferLocal: boolean
): WorklogDB['unitMarks'] {
  const out: WorklogDB['unitMarks'] = {};
  const allUnits = new Set([...Object.keys(serverMarks || {}), ...Object.keys(localMarks || {})]);
  for (const unitId of allUnits) {
    const sYears = serverMarks?.[unitId] || {};
    const lYears = localMarks?.[unitId] || {};
    const mergedYears: Record<string, UnitMarkYear> = { ...sYears };
    for (const [yr, lVal] of Object.entries(lYears)) {
      const sVal = mergedYears[yr];
      if (!sVal) {
        mergedYears[yr] = lVal;
      } else {
        const sRank = unitMarkRank(sVal);
        const lRank = unitMarkRank(lVal);
        if (lRank > sRank || (lRank === sRank && preferLocal)) {
          mergedYears[yr] = lVal;
        }
      }
    }
    out[unitId] = mergedYears;
  }
  return out;
}

function mergeTermMark(
  sMark: TermTestSubjectMark | undefined,
  lMark: TermTestSubjectMark | undefined,
  preferLocal: boolean
): TermTestSubjectMark | undefined {
  if (!sMark) return lMark;
  if (!lMark) return sMark;
  if ((lMark.total || 0) > (sMark.total || 0)) return lMark;
  if ((sMark.total || 0) > (lMark.total || 0)) return sMark;
  if ((lMark.got || 0) > (sMark.got || 0)) return lMark;
  if ((sMark.got || 0) > (lMark.got || 0)) return sMark;
  return preferLocal ? lMark : sMark;
}

export function mergeWorklogConflict(serverDb: WorklogDB, localDb: WorklogDB): WorklogDB {
  const serverUpdated = Number(serverDb.updated) || 0;
  const localUpdated = Number(localDb.updated) || 0;
  const preferLocal = localUpdated >= serverUpdated;

  const mergedDays: WorklogDB['days'] = { ...serverDb.days };
  for (const [dayKey, localDay] of Object.entries(localDb.days || {})) {
    const serverDay = serverDb.days?.[dayKey];
    if (!serverDay) {
      mergedDays[dayKey] = localDay;
      continue;
    }
    mergedDays[dayKey] = {
      ...serverDay,
      ...localDay,
      extraFullPapers: Math.max(Number(serverDay.extraFullPapers) || 0, Number(localDay.extraFullPapers) || 0) || undefined,
      questionsDone: Math.max(Number(serverDay.questionsDone) || 0, Number(localDay.questionsDone) || 0) || undefined,
      ...(serverDay.bodyCheckIn || localDay.bodyCheckIn || serverDay.fitnessLog || localDay.fitnessLog
        ? (() => {
            const sB = serverDay.bodyCheckIn || serverDay.fitnessLog;
            const lB = localDay.bodyCheckIn || localDay.fitnessLog;
            const picked = !sB
              ? lB
              : !lB
                ? sB
                : (Number(lB.updatedAt) || 0) !== (Number(sB.updatedAt) || 0)
                  ? (Number(lB.updatedAt) || 0) > (Number(sB.updatedAt) || 0)
                    ? lB
                    : sB
                  : preferLocal
                    ? lB
                    : sB;
            return picked ? { bodyCheckIn: picked, fitnessLog: picked } : {};
          })()
        : {}),
      notes: localDay.notes && localDay.notes.length >= (serverDay.notes || '').length ? localDay.notes : serverDay.notes,
      class: mergeBlockLists(serverDay.class, localDay.class),
      home: mergeBlockLists(serverDay.home, localDay.home),
    };
  }

  const mergeBoolMap = (a?: Record<string, boolean>, b?: Record<string, boolean>) => {
    const out: Record<string, boolean> = { ...(a || {}) };
    for (const [k, v] of Object.entries(b || {})) {
      out[k] = Boolean(out[k] || v);
    }
    return out;
  };

  const mergeById = <T extends { id: string }>(
    a?: T[],
    b?: T[],
    choose?: (existing: T, incoming: T) => T
  ): T[] | undefined => {
    if (!a && !b) return undefined;
    const map = new Map<string, T>();
    for (const item of a || []) map.set(item.id, item);
    for (const item of b || []) {
      const prev = map.get(item.id);
      map.set(item.id, prev && choose ? choose(prev, item) : item);
    }
    return Array.from(map.values());
  };

  const mergedPaperClasses: PaperClassGroup[] | undefined = (() => {
    if (!serverDb.paperClasses && !localDb.paperClasses) return undefined;
    return mergeById(serverDb.paperClasses, localDb.paperClasses, (sGroup, lGroup) => {
      const base = preferLocal ? lGroup : sGroup;
      const entries = mergeById(sGroup.entries, lGroup.entries, (sEntry, lEntry) => {
        if (preferLocal) return lEntry;
        return sEntry;
      }) || [];
      return { ...base, entries };
    });
  })();

  const mergedTermTests: TermTestRecord[] | undefined = (() => {
    if (!serverDb.termTests && !localDb.termTests) return undefined;
    const byTerm = new Map<number, TermTestRecord>();
    for (const t of serverDb.termTests || []) byTerm.set(t.term, t);
    for (const lTest of localDb.termTests || []) {
      const sTest = byTerm.get(lTest.term);
      if (!sTest) {
        byTerm.set(lTest.term, lTest);
        continue;
      }
      const base = preferLocal ? lTest : sTest;
      byTerm.set(lTest.term, {
        ...base,
        maths: mergeTermMark(sTest.maths, lTest.maths, preferLocal),
        physics: mergeTermMark(sTest.physics, lTest.physics, preferLocal),
        chemistry: mergeTermMark(sTest.chemistry, lTest.chemistry, preferLocal),
        customSubjects: mergeById(sTest.customSubjects, lTest.customSubjects),
        notes:
          (lTest.notes || '').length >= (sTest.notes || '').length ? lTest.notes : sTest.notes,
      });
    }
    return Array.from(byTerm.values()).sort((a, b) => a.term - b.term);
  })();

  const mergedExamCampaigns: ExamCampaign[] | undefined = mergeById(
    serverDb.examCampaigns,
    localDb.examCampaigns,
    (sCamp, lCamp) => {
      const sCreated = Date.parse(sCamp.createdAt || '') || 0;
      const lCreated = Date.parse(lCamp.createdAt || '') || 0;
      if (lCreated !== sCreated) return lCreated > sCreated ? lCamp : sCamp;
      return preferLocal ? lCamp : sCamp;
    }
  );

  const mergedAcademicProfile: AcademicProfile | undefined = (() => {
    const sProf = serverDb.academicProfile;
    const lProf = localDb.academicProfile;
    if (!sProf) return lProf;
    if (!lProf) return sProf;
    const sTs = Number(sProf.updatedAt) || 0;
    const lTs = Number(lProf.updatedAt) || 0;
    const base = lTs !== sTs ? (lTs > sTs ? lProf : sProf) : preferLocal ? lProf : sProf;
    const mergedCustom = mergeById<CustomSubjectItem>(sProf.customSubjects, lProf.customSubjects);
    return {
      ...base,
      setupCompleted: Boolean(sProf.setupCompleted || lProf.setupCompleted),
      subjects: Array.from(new Set([...(sProf.subjects || []), ...(lProf.subjects || [])])),
      ...(mergedCustom ? { customSubjects: mergedCustom } : {}),
    };
  })();

  const mergedRoutineBlueprint: RoutineBlueprint | undefined = (() => {
    const sBp = serverDb.routineBlueprint;
    const lBp = localDb.routineBlueprint;
    if (!sBp) return lBp;
    if (!lBp) return sBp;
    const base = preferLocal ? lBp : sBp;
    return {
      ...base,
      recurringClasses: mergeById(sBp.recurringClasses, lBp.recurringClasses) || [],
      freeTimes: mergeById(sBp.freeTimes, lBp.freeTimes) || [],
      hobbies: mergeById(sBp.hobbies, lBp.hobbies) || [],
      ...(sBp.subjectTargetMarks || lBp.subjectTargetMarks
        ? {
            subjectTargetMarks: preferLocal
              ? { ...(sBp.subjectTargetMarks || {}), ...(lBp.subjectTargetMarks || {}) }
              : { ...(lBp.subjectTargetMarks || {}), ...(sBp.subjectTargetMarks || {}) },
          }
        : {}),
    };
  })();

  const baseDb = preferLocal ? { ...serverDb, ...localDb } : { ...localDb, ...serverDb };

  return {
    ...baseDb,
    ...(serverDb.easterEggSeen || localDb.easterEggSeen ? { easterEggSeen: true } : {}),
    days: mergedDays,
    theoryUnits: mergeBoolMap(serverDb.theoryUnits, localDb.theoryUnits),
    lessonChecks: mergeBoolMap(serverDb.lessonChecks, localDb.lessonChecks),
    units: mergeBoolMap(serverDb.units, localDb.units),
    unitMarks: mergeUnitMarks(serverDb.unitMarks, localDb.unitMarks, preferLocal),
    paperLog: mergeDeepRecord(serverDb.paperLog, localDb.paperLog),
    pastPapers: mergeDeepRecord(serverDb.pastPapers, localDb.pastPapers),
    ...(mergedPaperClasses ? { paperClasses: mergedPaperClasses } : {}),
    ...(mergedTermTests ? { termTests: mergedTermTests } : {}),
    ...(mergedExamCampaigns ? { examCampaigns: mergedExamCampaigns } : {}),
    ...(mergedAcademicProfile ? { academicProfile: mergedAcademicProfile } : {}),
    ...(mergedRoutineBlueprint ? { routineBlueprint: mergedRoutineBlueprint } : {}),
    ...(serverDb.sleepLogs || localDb.sleepLogs
      ? { sleepLogs: { ...(serverDb.sleepLogs || {}), ...(localDb.sleepLogs || {}) } }
      : {}),
    ...(serverDb.recoveryQuests || localDb.recoveryQuests
      ? {
          recoveryQuests: {
            claimedIds: {
              ...(serverDb.recoveryQuests?.claimedIds || {}),
              ...(localDb.recoveryQuests?.claimedIds || {}),
            },
            xpOffset: Math.max(
              Number(serverDb.recoveryQuests?.xpOffset) || 0,
              Number(localDb.recoveryQuests?.xpOffset) || 0
            ),
          },
        }
      : {}),
    ...(serverDb.portalBookmarks || localDb.portalBookmarks
      ? { portalBookmarks: mergeById(serverDb.portalBookmarks, localDb.portalBookmarks) }
      : {}),
    ...(serverDb.dictionarySavedWords || localDb.dictionarySavedWords
      ? {
          dictionarySavedWords: Array.from(
            new Set([
              ...(serverDb.dictionarySavedWords || []),
              ...(localDb.dictionarySavedWords || []),
            ])
          ),
        }
      : {}),
    strengthTargets: mergeById(serverDb.strengthTargets, localDb.strengthTargets),
    strengthLogs: mergeById(serverDb.strengthLogs, localDb.strengthLogs),
    paperAttempts: mergeById(serverDb.paperAttempts, localDb.paperAttempts),
    omrAttempts: mergeById(serverDb.omrAttempts, localDb.omrAttempts),
    mockExamSets: mergeById(serverDb.mockExamSets, localDb.mockExamSets),
    mockExamResults: mergeById(serverDb.mockExamResults, localDb.mockExamResults),
    mistakeNotebook: mergeById(serverDb.mistakeNotebook, localDb.mistakeNotebook),
    distractions: mergeById(serverDb.distractions, localDb.distractions),
    formulaCards: mergeById(serverDb.formulaCards, localDb.formulaCards),
    confidenceSamples: mergeById(serverDb.confidenceSamples, localDb.confidenceSamples),
    autoPilotLog: mergeById(serverDb.autoPilotLog, localDb.autoPilotLog),
    nOf1Trials: mergeById(serverDb.nOf1Trials, localDb.nOf1Trials),
    fsrsCards: (() => {
      const merged = new Map(
        (serverDb.fsrsCards || []).map((c) => [c.id, c])
      );
      for (const c of localDb.fsrsCards || []) {
        const prev = merged.get(c.id);
        if (!prev || c.reps >= prev.reps) {
          merged.set(c.id, c);
        }
      }
      return merged.size > 0 ? Array.from(merged.values()) : undefined;
    })(),
    auditChain:
      (localDb.auditChain?.length || 0) >= (serverDb.auditChain?.length || 0)
        ? localDb.auditChain
        : serverDb.auditChain,
    rev: Number(serverDb.rev) || 1,
    updated: nowMs(),
  };
}

function isUntouchedBlankWorkspace(
  db: WorklogDB,
  hasCustomPlan?: boolean,
  hasCustomSyllabus?: boolean
): boolean {
  return (
    Number(db.rev || 1) <= 1 &&
    !hasCustomPlan &&
    !hasCustomSyllabus &&
    !db.academicProfile?.setupCompleted &&
    !db.userProfile &&
    Object.keys(db.days || {}).length === 0 &&
    Object.keys(db.unitMarks || {}).length === 0 &&
    Object.keys(db.pastPapers || {}).length === 0 &&
    (db.paperClasses?.length || 0) === 0 &&
    (db.termTests?.length || 0) === 0
  );
}

export async function bootstrapWorkspace(): Promise<WorkspaceBootstrapResult> {
  migrateLegacyLocalStorageKeys();

  const res = await fetchJsonResult<{
    db: WorklogDB;
    plan: PlanConfig;
    syllabusRaw?: unknown;
    hasCustomPlan?: boolean;
    hasCustomSyllabus?: boolean;
    corruptRecoveryPath?: string;
  }>('/api/bootstrap');

  if (res.ok) {
    const serverData = res.data;
    if (!serverData.db || !serverData.plan) {
      throw new Error('Malformed /api/bootstrap payload from server');
    }
    lastKnownServerRev = Math.max(1, Number(serverData.db.rev) || 1);
    const serverIsUntouchedBlank =
      isUntouchedBlankWorkspace(
        serverData.db,
        serverData.hasCustomPlan,
        serverData.hasCustomSyllabus
      ) && !serverData.corruptRecoveryPath;

    if (serverIsUntouchedBlank) {
      removeLocalStorageKey(PREVIEW_STORAGE_KEY);
      removeLocalStorageKey(PREVIEW_PLAN_KEY);
      removeLocalStorageKey(PREVIEW_SYLLABUS_KEY);
      removeLocalStorageKey(AUTOSAVE_BACKUP_KEY);
      removeLocalStorageKey(CONFLICT_BACKUP_KEY);
    }

    const serverAutosaveActive = isAutosaveActive(serverData.db);
    const localBackup =
      serverIsUntouchedBlank || !serverAutosaveActive
        ? null
        : readLocalStorageDb(AUTOSAVE_BACKUP_KEY);
    const serverUpdated = Number(serverData.db.updated) || 0;
    const backupUpdated = Number(localBackup?.updated) || 0;

    const migratedServerDb = migrateToCurrent(serverData.db).raw;

    if (localBackup && backupUpdated > serverUpdated) {
      const migratedLocal = migrateToCurrent(localBackup).raw;
      const recovered = sanitizeWorklogDB(migratedLocal, serverData.plan, {
        preserveRunningTimers: true,
      });
      recovered.rev = serverData.db.rev;
      recovered.updated = backupUpdated;
      saveLocalBackupSync(recovered);
      const saved = await persistWorkspaceDb(recovered, 'server');
      if (saved && 'rev' in saved) {
        const finalDb = saved.mergedDb || recovered;
        finalDb.rev = saved.rev;
        finalDb.updated = saved.updated;
        saveLocalBackupSync(finalDb);
        return {
          db: finalDb,
          plan: serverData.plan,
          syllabusRaw: serverData.syllabusRaw ?? null,
          hasCustomPlan: Boolean(serverData.hasCustomPlan),
          hasCustomSyllabus: Boolean(serverData.hasCustomSyllabus),
          mode: 'server',
          corruptRecoveryPath: serverData.corruptRecoveryPath,
        };
      }
      return {
        db: recovered,
        plan: serverData.plan,
        syllabusRaw: serverData.syllabusRaw ?? null,
        hasCustomPlan: Boolean(serverData.hasCustomPlan),
        hasCustomSyllabus: Boolean(serverData.hasCustomSyllabus),
        mode: 'server',
        corruptRecoveryPath: serverData.corruptRecoveryPath,
      };
    }

    const cleanServerDb = sanitizeWorklogDB(migratedServerDb, serverData.plan, {
      preserveRunningTimers: true,
    });
    if (cleanServerDb.easterEggSeen) {
      markDoomEasterEggSeenClient();
    } else if (isDoomEasterEggDisabledClient()) {
      cleanServerDb.easterEggSeen = true;
    }
    if (!serverIsUntouchedBlank && isAutosaveActive(cleanServerDb)) {
      saveLocalBackupSync(cleanServerDb);
    } else {
      clearLocalAutosaveBackup();
    }
    return {
      db: cleanServerDb,
      plan: serverData.plan,
      syllabusRaw: serverData.syllabusRaw ?? null,
      hasCustomPlan: Boolean(serverData.hasCustomPlan),
      hasCustomSyllabus: Boolean(serverData.hasCustomSyllabus),
      mode: 'server',
      corruptRecoveryPath: serverData.corruptRecoveryPath,
    };
  }

  // Only downgrade to static browser-only storage when offline or running without backend routes (404/405).
  // Never silently hide HTTP 500/502/503/401 server errors behind a blank browser workspace.
  const canFallbackToBrowser =
    res.kind === 'offline' || (res.kind === 'http' && (res.status === 404 || res.status === 405));
  if (!canFallbackToBrowser) {
    throw new Error(`Server bootstrap failed (${res.status}): ${res.error}`);
  }

  const { plan, syllabusRaw, hasCustomPlan, hasCustomSyllabus } =
    await loadBrowserEffectivePlanAsync();
  const [idbLocalRaw, idbBackupRaw] = await Promise.all([
    idbGetJson<Partial<WorklogDB>>(PREVIEW_STORAGE_KEY),
    idbGetJson<Partial<WorklogDB>>(AUTOSAVE_BACKUP_KEY),
  ]);
  const lsLocalRaw = readLocalStorageDb(PREVIEW_STORAGE_KEY);
  const lsBackupRaw = readLocalStorageDb(AUTOSAVE_BACKUP_KEY);
  const candidates = [idbLocalRaw, idbBackupRaw, lsLocalRaw, lsBackupRaw].filter(
    (c): c is Partial<WorklogDB> => Boolean(c)
  );
  candidates.sort((a, b) => Number(b.updated || 0) - Number(a.updated || 0));
  const chosen = candidates[0] || createEmptyWorklogDb();
  const migratedChosen = migrateToCurrent(chosen).raw;
  const db = sanitizeWorklogDB(migratedChosen, plan, { preserveRunningTimers: true });
  if (db.easterEggSeen) {
    markDoomEasterEggSeenClient();
  } else if (isDoomEasterEggDisabledClient()) {
    db.easterEggSeen = true;
  }
  await idbSetJson(PREVIEW_STORAGE_KEY, db);
  if (isAutosaveActive(db)) {
    await idbSetJson(AUTOSAVE_BACKUP_KEY, db);
  }
  return { db, plan, syllabusRaw, hasCustomPlan, hasCustomSyllabus, mode: 'browser' };
}

export async function persistWorkspaceDb(
  nextDb: WorklogDB,
  mode: StorageBackendMode
): Promise<PersistWorkspaceResult> {
  if (isAutosaveActive(nextDb)) {
    saveLocalBackupSync(nextDb);
  } else {
    clearLocalAutosaveBackup();
  }

  if (mode === 'server') {
    try {
      const res = await fetch('/api/worklog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextDb),
      });
      if (res.ok) {
        const okData = (await res.json()) as { rev: number; updated: number };
        lastKnownServerRev = Math.max(lastKnownServerRev, Number(okData.rev) || 1);
        clearConflictBackup();
        return okData;
      }
      if (res.status === 409) {
        let serverDb: WorklogDB | undefined;
        let serverRev = nextDb.rev;
        try {
          const conflictBody = (await res.json()) as { rev?: number; db?: WorklogDB };
          serverDb = conflictBody.db;
          if (conflictBody.rev) serverRev = conflictBody.rev;
        } catch {
          // ignore
        }
        if (!serverDb) {
          const boot = await fetchJsonResult<{ db: WorklogDB }>('/api/bootstrap');
          if (boot.ok && boot.data?.db) {
            serverDb = boot.data.db;
            serverRev = boot.data.db.rev;
          }
        }
        if (serverDb) {
          writeLocalStorageDb(CONFLICT_BACKUP_KEY, nextDb);
          const merged = mergeWorklogConflict(serverDb, nextDb);
          merged.rev = Number(serverDb.rev) || serverRev || 1;
          const retryRes = await fetch('/api/worklog', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(merged),
          });
          if (retryRes.ok) {
            const retryData = (await retryRes.json()) as { rev: number; updated: number };
            lastKnownServerRev = Math.max(lastKnownServerRev, Number(retryData.rev) || 1);
            clearConflictBackup();
            const synced: WorklogDB = {
              ...merged,
              rev: retryData.rev,
              updated: retryData.updated,
            };
            if (isAutosaveActive(synced)) {
              saveLocalBackupSync(synced);
            } else {
              clearLocalAutosaveBackup();
            }
            return { rev: retryData.rev, updated: retryData.updated, mergedDb: synced };
          }
          return {
            conflictStashed: true,
            serverRev: Number(serverDb.rev) || serverRev,
            serverDb,
          };
        }
        writeLocalStorageDb(CONFLICT_BACKUP_KEY, nextDb);
        return { conflictStashed: true, serverRev };
      }
      // Server returned an error (401/403/404/500) — never silently diverge into browser-storage mode.
      console.warn(`[storageApi] Server returned HTTP ${res.status} while persisting workspace.`);
      return null;
    } catch (err) {
      console.warn('[storageApi] Failed to persist workspace to server:', err);
      return null;
    }
  }

  const stamped: WorklogDB = {
    ...nextDb,
    rev: (nextDb.rev || 1) + 1,
    updated: nowMs(),
  };
  await idbSetJson(PREVIEW_STORAGE_KEY, stamped);
  if (isAutosaveActive(stamped)) {
    await idbSetJson(AUTOSAVE_BACKUP_KEY, stamped);
  } else {
    clearLocalAutosaveBackup();
  }
  return { rev: stamped.rev, updated: stamped.updated };
}

export async function resetWorkspaceToBlank(
  storageMode: StorageBackendMode
): Promise<Omit<WorkspaceBootstrapResult, 'mode'>> {
  for (const [legacyKey] of LEGACY_KEY_MIGRATIONS) removeLocalStorageKey(legacyKey);
  removeLocalStorageKey(PREVIEW_PLAN_KEY);
  removeLocalStorageKey(PREVIEW_SYLLABUS_KEY);
  removeLocalStorageKey(PREVIEW_STORAGE_KEY);
  removeLocalStorageKey(AUTOSAVE_BACKUP_KEY);
  removeLocalStorageKey(CONFLICT_BACKUP_KEY);
  await Promise.all([
    idbDeleteKey(PREVIEW_PLAN_KEY),
    idbDeleteKey(PREVIEW_SYLLABUS_KEY),
    idbDeleteKey(PREVIEW_STORAGE_KEY),
    idbDeleteKey(AUTOSAVE_BACKUP_KEY),
  ]);

  if (storageMode === 'server') {
    const res = await fetchJsonResult<{
      db: WorklogDB;
      plan: PlanConfig;
      syllabusRaw?: unknown;
      hasCustomPlan?: boolean;
      hasCustomSyllabus?: boolean;
    }>('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'reset_blank' }),
    });
    if (!res.ok) {
      throw new Error(`Failed to reset workspace on server: ${res.error}`);
    }
    if (res.data?.db && res.data?.plan) {
      lastKnownServerRev = Math.max(1, Number(res.data.db.rev) || 1);
      return {
        db: res.data.db,
        plan: res.data.plan,
        syllabusRaw: res.data.syllabusRaw ?? null,
        hasCustomPlan: Boolean(res.data.hasCustomPlan),
        hasCustomSyllabus: Boolean(res.data.hasCustomSyllabus),
      };
    }
  }

  const blankPlan = createBlankPlanConfig();
  const blankDb = sanitizeWorklogDB(createEmptyWorklogDb(), blankPlan, {
    preserveRunningTimers: false,
  });
  if (isDoomEasterEggDisabledClient()) {
    blankDb.easterEggSeen = true;
  }
  blankDb.rev = 1;
  blankDb.updated = nowMs();
  return {
    db: blankDb,
    plan: blankPlan,
    syllabusRaw: null,
    hasCustomPlan: false,
    hasCustomSyllabus: false,
  };
}

export async function importWorkspaceDb(
  importMode: 'reset_seed' | 'reset_blank' | 'upload',
  data: Partial<WorklogDB> | undefined,
  plan: PlanConfig,
  storageMode: StorageBackendMode
): Promise<WorklogDB | null> {
  if (importMode === 'reset_seed' || importMode === 'reset_blank') {
    const res = await resetWorkspaceToBlank(storageMode);
    return res.db;
  }

  const parsed = parseDataImportJson(data ?? {});
  if (!parsed.ok) return null;

  if (storageMode === 'server') {
    const res = await fetchJsonResult<{ db: WorklogDB }>('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'upload', data: parsed.dbRaw }),
    });
    if (res.ok && res.data?.db) {
      lastKnownServerRev = Math.max(1, Number(res.data.db.rev) || 1);
      saveLocalBackupSync(res.data.db);
      return res.data.db;
    }
    return null;
  }

  const migratedUpload = migrateToCurrent(parsed.dbRaw).raw;
  const repaired = sanitizeWorklogDB(migratedUpload, plan, { preserveRunningTimers: false });
  repaired.rev = (repaired.rev || 1) + 1;
  repaired.updated = nowMs();
  await idbSetJson(PREVIEW_STORAGE_KEY, repaired);
  await idbSetJson(AUTOSAVE_BACKUP_KEY, repaired);
  return repaired;
}

export async function importWorkspacePlanFile(
  raw: unknown,
  curDb: WorklogDB,
  storageMode: StorageBackendMode
): Promise<{
  ok: true;
  db: WorklogDB;
  plan: PlanConfig;
  syllabusRaw: unknown;
  hasCustomPlan: boolean;
  hasCustomSyllabus: boolean;
} | { ok: false; error: string }> {
  const parsed = parsePlanImportJson(raw);
  if (!parsed.ok) return parsed;

  if (storageMode === 'server') {
    const res = await fetchJsonResult<{
      db: WorklogDB;
      plan: PlanConfig;
      syllabusRaw?: unknown;
      hasCustomPlan?: boolean;
      hasCustomSyllabus?: boolean;
    }>('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'upload_plan', data: raw }),
    });
    if (res.ok && res.data?.db && res.data?.plan) {
      lastKnownServerRev = Math.max(1, Number(res.data.db.rev) || 1);
      saveLocalBackupSync(res.data.db);
      return {
        ok: true,
        db: res.data.db,
        plan: res.data.plan,
        syllabusRaw: res.data.syllabusRaw ?? null,
        hasCustomPlan: Boolean(res.data.hasCustomPlan),
        hasCustomSyllabus: Boolean(res.data.hasCustomSyllabus),
      };
    }
    return {
      ok: false,
      error: res.ok ? 'Malformed server response' : res.error,
    };
  }

  const migratedCur = migrateToCurrent(curDb).raw;
  await idbSetJson(PREVIEW_PLAN_KEY, parsed.planRaw);
  const effective = await loadBrowserEffectivePlanAsync();
  const mergedRaw = applyPortablePlanDataToDb(migratedCur, parsed);
  const nextDb = sanitizeWorklogDB(mergedRaw, effective.plan, {
    preserveRunningTimers: false,
  });
  nextDb.rev = (curDb.rev || 1) + 1;
  nextDb.updated = nowMs();
  await idbSetJson(PREVIEW_STORAGE_KEY, nextDb);
  await idbSetJson(AUTOSAVE_BACKUP_KEY, nextDb);
  return { ok: true, db: nextDb, ...effective };
}

export async function importWorkspaceSyllabusFile(
  raw: unknown,
  curDb: WorklogDB,
  storageMode: StorageBackendMode
): Promise<{
  ok: true;
  db: WorklogDB;
  plan: PlanConfig;
  syllabusRaw: unknown;
  hasCustomPlan: boolean;
  hasCustomSyllabus: boolean;
} | { ok: false; error: string }> {
  const parsed = parseSyllabusImportJson(raw);
  if (!parsed.ok) return parsed;

  if (storageMode === 'server') {
    const res = await fetchJsonResult<{
      db: WorklogDB;
      plan: PlanConfig;
      syllabusRaw?: unknown;
      hasCustomPlan?: boolean;
      hasCustomSyllabus?: boolean;
    }>('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'upload_syllabus', data: raw }),
    });
    if (res.ok && res.data?.db && res.data?.plan) {
      lastKnownServerRev = Math.max(1, Number(res.data.db.rev) || 1);
      saveLocalBackupSync(res.data.db);
      return {
        ok: true,
        db: res.data.db,
        plan: res.data.plan,
        syllabusRaw: res.data.syllabusRaw ?? null,
        hasCustomPlan: Boolean(res.data.hasCustomPlan),
        hasCustomSyllabus: Boolean(res.data.hasCustomSyllabus),
      };
    }
    return {
      ok: false,
      error: res.ok ? 'Malformed server response' : res.error,
    };
  }

  const migratedCur = migrateToCurrent(curDb).raw;
  await idbSetJson(
    PREVIEW_SYLLABUS_KEY,
    parsed.directUnits ? { directUnits: parsed.directUnits } : parsed.syllabusRaw || {}
  );
  const effective = await loadBrowserEffectivePlanAsync();
  const nextDb = sanitizeWorklogDB(migratedCur, effective.plan, {
    preserveRunningTimers: false,
  });
  nextDb.rev = (curDb.rev || 1) + 1;
  nextDb.updated = nowMs();
  await idbSetJson(PREVIEW_STORAGE_KEY, nextDb);
  await idbSetJson(AUTOSAVE_BACKUP_KEY, nextDb);
  return { ok: true, db: nextDb, ...effective };
}

export async function importWorkspaceSetupFiles(
  bundle: SetupImportBundle,
  curDb: WorklogDB,
  storageMode: StorageBackendMode
): Promise<Omit<WorkspaceBootstrapResult, 'mode'>> {
  if (storageMode === 'server') {
    const res = await fetchJsonResult<{
      db: WorklogDB;
      plan: PlanConfig;
      syllabusRaw?: unknown;
      hasCustomPlan?: boolean;
      hasCustomSyllabus?: boolean;
    }>('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'import_bundle', bundle }),
    });
    if (!res.ok) {
      throw new Error(`Server import failed: ${res.error}`);
    }
    if (res.data?.db && res.data?.plan) {
      lastKnownServerRev = Math.max(1, Number(res.data.db.rev) || 1);
      saveLocalBackupSync(res.data.db);
      return {
        db: res.data.db,
        plan: res.data.plan,
        syllabusRaw: res.data.syllabusRaw ?? null,
        hasCustomPlan: Boolean(res.data.hasCustomPlan),
        hasCustomSyllabus: Boolean(res.data.hasCustomSyllabus),
      };
    }
    throw new Error('Malformed server import response');
  }

  const migratedCur = migrateToCurrent(curDb).raw;
  const normalizedBundle = bundle.dataRaw
    ? { ...bundle, dataRaw: migrateToCurrent(bundle.dataRaw).raw }
    : bundle;
  if (normalizedBundle.planRaw) {
    await idbSetJson(PREVIEW_PLAN_KEY, normalizedBundle.planRaw);
  }
  if (normalizedBundle.directUnits && normalizedBundle.directUnits.length > 0) {
    await idbSetJson(PREVIEW_SYLLABUS_KEY, { directUnits: normalizedBundle.directUnits });
  } else if (normalizedBundle.syllabusRaw) {
    await idbSetJson(PREVIEW_SYLLABUS_KEY, normalizedBundle.syllabusRaw);
  }

  const effective = await loadBrowserEffectivePlanAsync();
  const baseSource = mergeBundleIntoDb(migratedCur, normalizedBundle, effective.plan);
  const nextDb = sanitizeWorklogDB(baseSource, effective.plan, {
    preserveRunningTimers: false,
  });
  nextDb.rev = (curDb.rev || 1) + 1;
  nextDb.updated = nowMs();
  await idbSetJson(PREVIEW_STORAGE_KEY, nextDb);
  await idbSetJson(AUTOSAVE_BACKUP_KEY, nextDb);
  return {
    db: nextDb,
    plan: effective.plan,
    syllabusRaw: effective.syllabusRaw,
    hasCustomPlan: effective.hasCustomPlan,
    hasCustomSyllabus: effective.hasCustomSyllabus,
  };
}

export async function completeDoomEasterEgg(
  storageMode: StorageBackendMode
): Promise<{ rev?: number; updated?: number }> {
  markDoomEasterEggSeenClient();
  await purgeBrowserDoomCache();

  if (storageMode === 'server') {
    const res = await fetchJsonResult<{
      ok: boolean;
      easterEggSeen: boolean;
      rev?: number;
      updated?: number;
    }>('/api/easter-egg/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (res.ok && res.data) {
      if (typeof res.data.rev === 'number') {
        lastKnownServerRev = Math.max(lastKnownServerRev, res.data.rev);
      }
      return { rev: res.data.rev, updated: res.data.updated };
    }
  }
  return {};
}
