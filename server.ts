import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { Innertube, Log, Parser } from 'youtubei.js';
import { WebSocketServer, type WebSocket } from 'ws';
import 'dotenv/config';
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
} from './src/lib/planImport.ts';
import { sanitizeWorklogDB } from './src/lib/migrate.ts';
import { FutureSchemaVersionError, migrateToCurrent } from './src/lib/schemaMigrations.ts';
import {
  sanitizePortalInputEvent,
  type PortalPeerState,
  type PortalRole,
} from './src/lib/portalProtocol.ts';
import { searchCuratedStudyMusic } from './src/lib/youtube.ts';
import { verifyLeaderboardPacket } from './src/lib/leaderboard.ts';
import { rotateDbJsonSnapshotBackups, writePreMigrationBackupSync } from './server/backups.ts';
import {
  CorruptDbError,
  SqliteWorkspaceStore,
  getAllowedVideoMimeType,
} from './server/sqliteStore.ts';
import type {
  ExamCampaign,
  PlanConfig,
  PlannerAction,
  RoutineBlueprint,
  UnifiedUnit,
  WorklogDB,
} from './src/types.ts';

const APP_DIR = process.env.TANTRA_APP_DIR
  ? path.resolve(process.env.TANTRA_APP_DIR)
  : process.cwd();
const DATA_DIR = process.env.TANTRA_DATA_DIR
  ? path.resolve(process.env.TANTRA_DATA_DIR)
  : path.join(APP_DIR, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const ARCHIVE_DIR = path.join(DATA_DIR, 'archive');
const PLAN_CUSTOM_FILE = path.join(DATA_DIR, 'plan.json');
const SYLLABUS_CUSTOM_FILE = path.join(DATA_DIR, 'syllabus.json');
const DOOM_ASSETS_DIR = path.join(APP_DIR, 'assets', 'doom');
const DATA_DOOM_DIR = path.join(DATA_DIR, 'doom');
const DATA_DOOM_WAD_FILE = path.join(DATA_DOOM_DIR, 'freedoom1.wad');

const sqliteStore = new SqliteWorkspaceStore(DATA_DIR);

let doomWadExtractPromise: Promise<string | null> | null = null;

function purgeWritableDoomDataDir(): boolean {
  try {
    if (fs.existsSync(DATA_DOOM_DIR)) {
      fs.rmSync(DATA_DOOM_DIR, { recursive: true, force: true });
    }
    return true;
  } catch {
    return false;
  }
}

function isEasterEggPermanentlyDisabled(): boolean {
  if (sqliteStore.isEasterEggSeen()) return true;
  const raw = sqliteStore.readRawWorklog();
  if (raw?.easterEggSeen) {
    sqliteStore.markEasterEggSeen();
    return true;
  }
  return false;
}

async function ensureExtractedFreedoomWad(): Promise<string | null> {
  if (isEasterEggPermanentlyDisabled()) return null;
  if (fs.existsSync(DATA_DOOM_WAD_FILE)) return DATA_DOOM_WAD_FILE;
  if (doomWadExtractPromise) return doomWadExtractPromise;

  doomWadExtractPromise = (async () => {
    try {
      if (isEasterEggPermanentlyDisabled()) return null;
      const gzPath = path.join(DOOM_ASSETS_DIR, 'freedoom1.wad.gz');
      if (!fs.existsSync(gzPath)) return null;
      const compressed = await fs.promises.readFile(gzPath);
      const rawWad = await new Promise<Buffer>((resolve, reject) => {
        zlib.gunzip(compressed, (err, out) => {
          if (err) reject(err);
          else resolve(out);
        });
      });
      if (isEasterEggPermanentlyDisabled()) return null;
      await fs.promises.mkdir(DATA_DOOM_DIR, { recursive: true });
      const tmpPath = `${DATA_DOOM_WAD_FILE}.tmp-${Date.now()}`;
      await fs.promises.writeFile(tmpPath, rawWad);
      await fs.promises.rename(tmpPath, DATA_DOOM_WAD_FILE);
      if (isEasterEggPermanentlyDisabled()) {
        purgeWritableDoomDataDir();
        return null;
      }
      return DATA_DOOM_WAD_FILE;
    } finally {
      doomWadExtractPromise = null;
    }
  })();

  return doomWadExtractPromise;
}

let lastStartupCorruptBackupPath: string | null = null;

function readJsonFileSafe<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

function getFileMtimeMs(filePath: string): number {
  try {
    return fs.statSync(filePath).mtimeMs;
  } catch {
    return -1;
  }
}

async function writeJsonAtomic(filePath: string, payload: unknown): Promise<void> {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
  const tmpFile = `${filePath}.tmp`;
  await fs.promises.writeFile(tmpFile, JSON.stringify(payload, null, 1), 'utf-8');
  await fs.promises.rename(tmpFile, filePath);
}

async function rotateDbBackupBeforeOverwrite(snapshotDb?: WorklogDB | null): Promise<void> {
  if (snapshotDb) {
    await rotateDbJsonSnapshotBackups(snapshotDb, BACKUPS_DIR);
  }
}

async function archiveAndPruneOldDaysIfEnabled(db: WorklogDB): Promise<void> {
  const rawDays = Number(process.env.TANTRA_PRUNE_DAYS_OLDER_THAN);
  if (!Number.isFinite(rawDays) || rawDays < 30 || !db.days) return;
  const cutoffMs = Date.now() - Math.floor(rawDays) * 86_400_000;
  const cutoffKey = new Date(cutoffMs).toISOString().slice(0, 10);
  const prunedEntries: Record<string, WorklogDB['days'][string]> = {};
  for (const dk of Object.keys(db.days)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(dk) && dk < cutoffKey) {
      prunedEntries[dk] = db.days[dk];
      delete db.days[dk];
    }
  }
  const prunedKeys = Object.keys(prunedEntries);
  if (prunedKeys.length === 0) return;
  await fs.promises.mkdir(ARCHIVE_DIR, { recursive: true });
  const archiveFile = path.join(ARCHIVE_DIR, `days-pruned-${new Date().toISOString().slice(0, 10)}.json`);
  const existingArchive = readJsonFileSafe<Record<string, unknown>>(archiveFile) || {};
  await writeJsonAtomic(archiveFile, { ...existingArchive, ...prunedEntries });
  console.info(`[db/prune] archived ${prunedKeys.length} day(s) older than ${cutoffKey} to ${archiveFile}`);
}

function removeFileIfExists(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore unlink failure
  }
}

interface CachedPlanPayload {
  planMtime: number;
  sylMtime: number;
  value: {
    plan: PlanConfig;
    syllabusRaw: unknown;
    hasCustomPlan: boolean;
    hasCustomSyllabus: boolean;
  };
}

let planCache: CachedPlanPayload | null = null;

function invalidatePlanCache(): void {
  planCache = null;
}

function loadPlanAndSyllabus(): {
  plan: PlanConfig;
  syllabusRaw: unknown;
  hasCustomPlan: boolean;
  hasCustomSyllabus: boolean;
} {
  const planMtime = getFileMtimeMs(PLAN_CUSTOM_FILE);
  const sylMtime = getFileMtimeMs(SYLLABUS_CUSTOM_FILE);
  if (planCache && planCache.planMtime === planMtime && planCache.sylMtime === sylMtime) {
    return planCache.value;
  }

  const planRaw = readJsonFileSafe<Partial<PlanConfig>>(PLAN_CUSTOM_FILE);
  const storedSyllabus = readJsonFileSafe<
    RawSyllabus | { directUnits?: UnifiedUnit[]; syllabusRaw?: RawSyllabus }
  >(SYLLABUS_CUSTOM_FILE);

  let rawSyllabus: RawSyllabus | null = null;
  let directUnits: UnifiedUnit[] | null = null;
  if (storedSyllabus && typeof storedSyllabus === 'object') {
    if ('directUnits' in storedSyllabus && Array.isArray(storedSyllabus.directUnits)) {
      directUnits = storedSyllabus.directUnits;
    } else if (
      'syllabusRaw' in storedSyllabus &&
      storedSyllabus.syllabusRaw &&
      typeof storedSyllabus.syllabusRaw === 'object'
    ) {
      rawSyllabus = storedSyllabus.syllabusRaw as RawSyllabus;
    } else {
      rawSyllabus = storedSyllabus as RawSyllabus;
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

  const value = {
    plan,
    syllabusRaw: directUnits ? { units: directUnits } : rawSyllabus,
    hasCustomPlan,
    hasCustomSyllabus,
  };
  planCache = { planMtime, sylMtime, value };
  return value;
}

let writeChain: Promise<void> = Promise.resolve();

async function runSerializedWrite<T>(task: () => Promise<T>): Promise<T> {
  const next = writeChain.then(task);
  // Attach self-healing handler so a single failed write never permanently poisons writeChain
  writeChain = next.then(
    () => undefined,
    (err) => {
      console.error('[writeChain] serialized write failed:', err);
    }
  );
  return next;
}

async function writeDbAtomic(db: WorklogDB): Promise<void> {
  const existingSnapshot = sqliteStore.readRawWorklog() as WorklogDB | null;
  await rotateDbBackupBeforeOverwrite(existingSnapshot || db);
  await archiveAndPruneOldDaysIfEnabled(db);
  sqliteStore.writeWorklog(db);
}

function loadOrBootstrapDb(
  plan: PlanConfig,
  options: { bootstrapIfCorrupt?: boolean } = {}
): WorklogDB {
  const res = sqliteStore.loadOrBootstrapWorklog(DB_FILE, BACKUPS_DIR, plan, options);
  if (res.corruptRecoveryPath) {
    lastStartupCorruptBackupPath = res.corruptRecoveryPath;
  }
  return res.db;
}

function createSlidingWindowRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const prev = buckets.get(ip) || [];
    const active = prev.filter((ts) => now - ts < windowMs);
    if (active.length >= maxRequests) {
      const retrySec = Math.max(1, Math.ceil((windowMs - (now - active[0])) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      res.status(429).json({ error: `Rate limit exceeded. Try again in ${retrySec}s.` });
      return;
    }
    active.push(now);
    buckets.set(ip, active);
    if (buckets.size > 500) {
      for (const [k, list] of buckets.entries()) {
        if (list.every((ts) => now - ts >= windowMs)) buckets.delete(k);
      }
    }
    next();
  };
}


async function withTimeoutBudget<T>(promise: Promise<T>, maxMs: number, label: string): Promise<T> {
  if (maxMs <= 0) throw new Error(`${label} budget exhausted`);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => rej(new Error(`${label} timeout`)), maxMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function startServer() {
  const portFlagIdx = process.argv.indexOf('--port');
  const cliPort = portFlagIdx >= 0 ? Number(process.argv[portFlagIdx + 1]) : NaN;
  const PORT =
    Number.isFinite(cliPort) && cliPort > 0
      ? cliPort
      : process.env.TANTRA_PORT
        ? Number(process.env.TANTRA_PORT)
        : process.env.PORT
          ? Number(process.env.PORT)
          : 3000;
  const hostFlagIdx = process.argv.indexOf('--host');
  const cliHost = hostFlagIdx >= 0 ? String(process.argv[hostFlagIdx + 1] || '').trim() : '';
  const hasLanFlag = process.argv.includes('--lan');
  const envAllowLan = process.env.TANTRA_ALLOW_LAN === '1';
  const isHostedRuntime =
    !process.env.TANTRA_PORT &&
    Boolean(process.env.K_SERVICE || process.env.CLOUD_RUN_JOB);

  let bindHost = '127.0.0.1';
  if (cliHost) {
    bindHost = cliHost;
  } else if (hasLanFlag || envAllowLan || isHostedRuntime) {
    bindHost = '0.0.0.0';
  }

  const isLoopbackBind =
    bindHost === '127.0.0.1' || bindHost === '::1' || bindHost === 'localhost';
  const allowedLoopbackHosts = new Set([
    `127.0.0.1:${PORT}`,
    `localhost:${PORT}`,
    `[::1]:${PORT}`,
    ...(PORT === 80 ? ['127.0.0.1', 'localhost', '[::1]'] : []),
  ]);

  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.use((req, res, next) => {
    const hostHeader = String(req.headers.host || '').trim().toLowerCase();
    if (isLoopbackBind && !allowedLoopbackHosts.has(hostHeader)) {
      res.status(403).json({ error: 'Forbidden: invalid Host header in loopback mode' });
      return;
    }
    if (req.method !== 'GET' && req.headers.origin) {
      try {
        const originHost = new URL(String(req.headers.origin)).host.toLowerCase();
        const forwardedHost = String(req.headers['x-forwarded-host'] || '')
          .split(',')[0]
          .trim()
          .toLowerCase();
        const allowedHosts = new Set([hostHeader, forwardedHost].filter(Boolean));
        const isProxyOrigin =
          !isLoopbackBind &&
          (originHost.endsWith('.run.app') ||
            originHost.endsWith('.aistudio.google.com') ||
            originHost.endsWith('.googleusercontent.com'));
        if (!isProxyOrigin && (!hostHeader || !allowedHosts.has(originHost))) {
          res.status(403).json({ error: 'Forbidden: Origin host does not match Host header' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Forbidden: invalid Origin header' });
        return;
      }
    }
    next();
  });

  const json5Mb = express.json({ limit: '5mb' });
  const json15Mb = express.json({ limit: '15mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/import') {
      json15Mb(req, res, next);
      return;
    }
    json5Mb(req, res, next);
  });

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const scriptInline = isProd ? '' : "'unsafe-inline' ";
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'self'; script-src 'self' 'wasm-unsafe-eval' ${scriptInline}https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self' wss: ws: https://storage.googleapis.com https://cdn.jsdelivr.net https://huggingface.co https://*.hf.co https://*.huggingface.co https://api.dictionaryapi.dev https://api.datamuse.com; frame-src 'self' blob: http: https:; worker-src 'self' blob:; object-src 'self' blob:; base-uri 'self';`
    );
    next();
  });

  // Explicitly serve MediaPipe WASM/JS assets with strict MIME types and zero SPA HTML fallback
  const publicWasmDir = path.join(APP_DIR, 'public', 'mediapipe-wasm');
  const nodeModulesWasmDir = path.join(APP_DIR, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
  const setWasmHeaders = (res: express.Response, filePath: string) => {
    if (filePath.endsWith('.wasm')) {
      res.setHeader('Content-Type', 'application/wasm');
    } else if (filePath.endsWith('.js') || filePath.endsWith('.mjs')) {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    }
  };
  if (fs.existsSync(nodeModulesWasmDir)) {
    app.use('/mediapipe-wasm', express.static(nodeModulesWasmDir, { setHeaders: setWasmHeaders }));
  }
  if (fs.existsSync(publicWasmDir)) {
    app.use('/mediapipe-wasm', express.static(publicWasmDir, { setHeaders: setWasmHeaders }));
  }
  app.use('/mediapipe-wasm', (_req, res) => {
    res.status(404).type('text/plain').send('MediaPipe WASM asset not found');
  });

  // Bootstrap SQLite store and migrate any existing db.json on startup
  try {
    const bootDb = loadOrBootstrapDb(loadPlanAndSyllabus().plan, { bootstrapIfCorrupt: true });
    if (bootDb.easterEggSeen || sqliteStore.isEasterEggSeen()) {
      sqliteStore.markEasterEggSeen();
      purgeWritableDoomDataDir();
    }
  } catch (err) {
    if (err instanceof FutureSchemaVersionError) {
      console.error(`[CRITICAL] ${err.message}`);
    } else {
      throw err;
    }
  }

  app.get('/api/bootstrap', (_req, res) => {
    try {
      const { plan, syllabusRaw, hasCustomPlan, hasCustomSyllabus } = loadPlanAndSyllabus();
      const db = loadOrBootstrapDb(plan);
      const recoveryPath = lastStartupCorruptBackupPath;
      lastStartupCorruptBackupPath = null;
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        db,
        plan,
        syllabusRaw,
        hasCustomPlan,
        hasCustomSyllabus,
        ...(recoveryPath ? { corruptRecoveryPath: recoveryPath } : {}),
      });
    } catch (err) {
      if (err instanceof FutureSchemaVersionError) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (err instanceof CorruptDbError) {
        res.status(500).json({ error: err.message, corruptBackupPath: err.corruptBackupPath });
        return;
      }
      res.status(500).json({ error: String(err) });
    }
  });

  app.get('/db.json', (_req, res) => {
    try {
      const latestPlan = loadPlanAndSyllabus().plan;
      const db = loadOrBootstrapDb(latestPlan);
      res.setHeader('Cache-Control', 'no-store');
      res.json(db);
    } catch (err) {
      if (err instanceof FutureSchemaVersionError) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (err instanceof CorruptDbError) {
        res.status(500).json({ error: err.message, corruptBackupPath: err.corruptBackupPath });
        return;
      }
      res.status(500).json({ error: String(err) });
    }
  });

  const handleSaveWorklog = async (req: express.Request, res: express.Response) => {
    try {
      const incoming = req.body as Partial<WorklogDB>;
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        res.status(400).json({ error: 'JSON object required' });
        return;
      }
      await runSerializedWrite(async () => {
        const latestPlan = loadPlanAndSyllabus().plan;
        const current = loadOrBootstrapDb(latestPlan);
        const clientRev = Number(incoming.rev ?? 0);
        const force = req.query.force === '1' || req.query.force === 'true';
        if (clientRev !== current.rev && !force) {
          res.status(409).json({ rev: current.rev, db: current, error: 'stale' });
          return;
        }
        const migratedIncoming = migrateToCurrent(incoming);
        if (migratedIncoming.migratedFrom !== null) {
          writePreMigrationBackupSync(DB_FILE, BACKUPS_DIR, migratedIncoming.migratedFrom);
        }
        const sanitizedIncoming = sanitizeWorklogDB(migratedIncoming.raw, latestPlan, {
          preserveRunningTimers: true,
        });
        const seen =
          Boolean(sanitizedIncoming.easterEggSeen) ||
          Boolean(current.easterEggSeen) ||
          sqliteStore.isEasterEggSeen();
        const nextDb: WorklogDB = {
          ...sanitizedIncoming,
          ...(seen ? { easterEggSeen: true } : {}),
          rev: current.rev + 1,
          updated: Date.now(),
        };
        if (seen) {
          sqliteStore.markEasterEggSeen();
          purgeWritableDoomDataDir();
        }
        await writeDbAtomic(nextDb);
        res.json({ rev: nextDb.rev, updated: nextDb.updated });
      });
    } catch (err) {
      if (err instanceof FutureSchemaVersionError) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (err instanceof CorruptDbError) {
        res.status(500).json({ error: err.message, corruptBackupPath: err.corruptBackupPath });
        return;
      }
      res.status(500).json({ error: String(err) });
    }
  };

  app.post('/api/worklog', handleSaveWorklog);
  app.post('/db.json', handleSaveWorklog);

  app.post('/api/import', async (req, res) => {
    try {
      const body = req.body as {
        mode?:
          | 'reset_blank'
          | 'reset_seed'
          | 'upload'
          | 'upload_db'
          | 'upload_plan'
          | 'upload_syllabus'
          | 'import_bundle';
        data?: unknown;
        bundle?: {
          dataRaw?: Partial<WorklogDB>;
          planRaw?: Partial<PlanConfig>;
          syllabusRaw?: RawSyllabus;
          directUnits?: UnifiedUnit[];
          markSetupCompleted?: boolean;
        } & PlanPortableData;
      };
      const mode = body.mode || 'upload';

      await runSerializedWrite(async () => {
        const currentPlan = loadPlanAndSyllabus().plan;
        const currentDb = loadOrBootstrapDb(currentPlan);
        const currentRev = Number(currentDb.rev) || 1;
        const loadMigratedExistingDb = (): Partial<WorklogDB> => currentDb;

        if (mode === 'reset_blank' || mode === 'reset_seed') {
          removeFileIfExists(PLAN_CUSTOM_FILE);
          removeFileIfExists(SYLLABUS_CUSTOM_FILE);
          invalidatePlanCache();
          const blankPlan = createBlankPlanConfig();
          const blankDb = sanitizeWorklogDB(createEmptyWorklogDb(), blankPlan, {
            preserveRunningTimers: false,
          });
          if (sqliteStore.isEasterEggSeen()) {
            blankDb.easterEggSeen = true;
          }
          blankDb.rev = currentRev + 1;
          blankDb.updated = Date.now();
          await writeDbAtomic(blankDb);
          res.json({
            db: blankDb,
            plan: blankPlan,
            syllabusRaw: null,
            hasCustomPlan: false,
            hasCustomSyllabus: false,
          });
          return;
        }

        if (mode === 'upload_plan') {
          const parsed = parsePlanImportJson(body.data);
          if (!parsed.ok) {
            res.status(400).json({ error: parsed.error });
            return;
          }
          const curDb = loadMigratedExistingDb();
          await writeJsonAtomic(PLAN_CUSTOM_FILE, parsed.planRaw);
          invalidatePlanCache();
          const { plan: nextPlan, syllabusRaw, hasCustomPlan, hasCustomSyllabus } =
            loadPlanAndSyllabus();
          const mergedRaw = applyPortablePlanDataToDb(curDb, parsed);
          const repaired = sanitizeWorklogDB(mergedRaw, nextPlan, {
            preserveRunningTimers: false,
          });
          repaired.rev = currentRev + 1;
          repaired.updated = Date.now();
          await writeDbAtomic(repaired);
          res.json({
            db: repaired,
            plan: nextPlan,
            syllabusRaw,
            hasCustomPlan,
            hasCustomSyllabus,
          });
          return;
        }

        if (mode === 'upload_syllabus') {
          const parsed = parseSyllabusImportJson(body.data);
          if (!parsed.ok) {
            res.status(400).json({ error: parsed.error });
            return;
          }
          const curDb = loadMigratedExistingDb();
          await writeJsonAtomic(
            SYLLABUS_CUSTOM_FILE,
            parsed.directUnits ? { directUnits: parsed.directUnits } : parsed.syllabusRaw || {}
          );
          invalidatePlanCache();
          const { plan: nextPlan, syllabusRaw, hasCustomPlan, hasCustomSyllabus } =
            loadPlanAndSyllabus();
          const repaired = sanitizeWorklogDB(curDb, nextPlan, {
            preserveRunningTimers: false,
          });
          repaired.rev = currentRev + 1;
          repaired.updated = Date.now();
          await writeDbAtomic(repaired);
          res.json({
            db: repaired,
            plan: nextPlan,
            syllabusRaw,
            hasCustomPlan,
            hasCustomSyllabus,
          });
          return;
        }

        if (mode === 'import_bundle' && body.bundle) {
          const b = body.bundle;
          const existingDb = loadMigratedExistingDb();
          const migratedDataRaw = b.dataRaw ? migrateToCurrent(b.dataRaw).raw : undefined;
          const bundleNormalized = migratedDataRaw ? { ...b, dataRaw: migratedDataRaw } : b;
          if (bundleNormalized.planRaw) {
            await writeJsonAtomic(PLAN_CUSTOM_FILE, bundleNormalized.planRaw);
          }
          if (bundleNormalized.directUnits && bundleNormalized.directUnits.length > 0) {
            await writeJsonAtomic(SYLLABUS_CUSTOM_FILE, { directUnits: bundleNormalized.directUnits });
          } else if (bundleNormalized.syllabusRaw) {
            await writeJsonAtomic(SYLLABUS_CUSTOM_FILE, bundleNormalized.syllabusRaw);
          }
          invalidatePlanCache();
          const { plan: nextPlan, syllabusRaw, hasCustomPlan, hasCustomSyllabus } =
            loadPlanAndSyllabus();
          const baseSource = mergeBundleIntoDb(existingDb, bundleNormalized, nextPlan);

          const repaired = sanitizeWorklogDB(baseSource, nextPlan, {
            preserveRunningTimers: false,
          });
          repaired.rev = currentRev + 1;
          repaired.updated = Date.now();
          await writeDbAtomic(repaired);
          res.json({
            db: repaired,
            plan: nextPlan,
            syllabusRaw,
            hasCustomPlan,
            hasCustomSyllabus,
          });
          return;
        }

        // Default: 'upload' | 'upload_db'
        const parsedData = parseDataImportJson(body.data ?? {});
        if (!parsedData.ok) {
          res.status(400).json({ error: parsedData.error });
          return;
        }
        const migratedUpload = migrateToCurrent(parsedData.dbRaw);
        if (migratedUpload.migratedFrom !== null) {
          writePreMigrationBackupSync(DB_FILE, BACKUPS_DIR, migratedUpload.migratedFrom);
        }
        const { plan: latestPlan, syllabusRaw, hasCustomPlan, hasCustomSyllabus } =
          loadPlanAndSyllabus();
        const repaired = sanitizeWorklogDB(migratedUpload.raw, latestPlan, {
          preserveRunningTimers: false,
        });
        repaired.rev = currentRev + 1;
        repaired.updated = Date.now();
        await writeDbAtomic(repaired);
        res.json({
          db: repaired,
          plan: latestPlan,
          syllabusRaw,
          hasCustomPlan,
          hasCustomSyllabus,
        });
      });
    } catch (err) {
      if (err instanceof FutureSchemaVersionError) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: String(err) });
    }
  });

  const ytRateLimit = createSlidingWindowRateLimiter(24, 60_000);

  let innertubePromise: Promise<Innertube> | null = null;
  const getInnertube = (): Promise<Innertube> => {
    if (!innertubePromise) {
      Log.setLevel(Log.Level.ERROR);
      Parser.setParserErrorHandler((err) => {
        const msg = String((err as { message?: string })?.message || err || '');
        if (/not found!/i.test(msg)) return;
        console.warn('[youtubei/parser]', msg);
      });
      innertubePromise = Innertube.create({ retrieve_player: false }).catch((err) => {
        innertubePromise = null;
        throw err;
      });
    }
    return innertubePromise;
  };

  interface YtTrackItem {
    title: string;
    subtitle: string;
    input: string;
    category: string;
    durationText?: string;
  }

  const YT_CACHE_TTL_MS = 10 * 60_000;
  const ytSearchCache = new Map<string, { ts: number; source: string; tracks: YtTrackItem[] }>();

  app.get('/api/yt/search', ytRateLimit, async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const q = rawQ.slice(0, 120);
    const cacheKey = q.toLowerCase();
    const cached = ytSearchCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < YT_CACHE_TTL_MS) {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ source: cached.source, tracks: cached.tracks, cached: true });
      return;
    }

    const saveCache = (source: string, tracks: YtTrackItem[]) => {
      if (ytSearchCache.size >= 100) {
        const oldestKey = ytSearchCache.keys().next().value;
        if (oldestKey !== undefined) ytSearchCache.delete(oldestKey);
      }
      ytSearchCache.set(cacheKey, { ts: Date.now(), source, tracks });
    };

    const overallDeadlineMs = Date.now() + 8000;
    const remainingMs = () => Math.max(0, overallDeadlineMs - Date.now());

    if (q.length >= 2) {
      // 1. Primary: InnerTube init + search combined under a single 6s budget inside the 8s ceiling
      try {
        const innerTubeBudgetMs = Math.min(6000, remainingMs());
        const tracks = await withTimeoutBudget(
          (async () => {
            const yt = await getInnertube();
            const collected: YtTrackItem[] = [];
            const seenIds = new Set<string>();

            const pushTrack = (
              videoId: unknown,
              title: unknown,
              subtitle: unknown,
              durationText?: unknown,
              category = 'YouTube Music'
            ) => {
              const id = typeof videoId === 'string' ? videoId.trim() : '';
              if (!/^[A-Za-z0-9_-]{11}$/.test(id) || seenIds.has(id)) return;
              seenIds.add(id);
              collected.push({
                title: String(title || 'Study Track').trim().slice(0, 95) || 'Study Track',
                subtitle: String(subtitle || 'YouTube Music').trim().slice(0, 65) || 'YouTube Music',
                input: id,
                category,
                ...(typeof durationText === 'string' && durationText.trim()
                  ? { durationText: durationText.trim().slice(0, 16) }
                  : {}),
              });
            };

            try {
              const musicRes = (await yt.music.search(q, { type: 'song' })) as {
                songs?: { contents?: unknown[] };
                contents?: Array<{ contents?: unknown[] }>;
                results?: Array<{ contents?: unknown[] }>;
              };
              const musicItems: unknown[] = [
                ...(Array.isArray(musicRes?.songs?.contents) ? musicRes.songs.contents : []),
                ...(Array.isArray(musicRes?.contents)
                  ? musicRes.contents.flatMap((shelf) =>
                      Array.isArray(shelf?.contents) ? shelf.contents : []
                    )
                  : []),
                ...(Array.isArray(musicRes?.results)
                  ? musicRes.results.flatMap((shelf) =>
                      Array.isArray(shelf?.contents) ? shelf.contents : []
                    )
                  : []),
              ];
              for (const item of musicItems) {
                const rec = item as {
                  id?: string;
                  video_id?: string;
                  title?: unknown;
                  artists?: Array<{ name?: string }>;
                  author?: { name?: string } | string;
                  duration?: { text?: string };
                  flex_columns?: Array<{ title?: { text?: string } }>;
                };
                const vid = rec?.id || rec?.video_id;
                const titleText =
                  typeof rec?.title === 'string'
                    ? rec.title
                    : (rec?.title as { text?: string })?.text || rec?.flex_columns?.[0]?.title?.text;
                const artistNames = Array.isArray(rec?.artists)
                  ? rec.artists.map((a) => a?.name).filter(Boolean).join(', ')
                  : typeof rec?.author === 'string'
                    ? rec.author
                    : rec?.author?.name || rec?.flex_columns?.[1]?.title?.text || '';
                pushTrack(vid, titleText, artistNames || 'YouTube Music', rec?.duration?.text, 'YouTube Music');
                if (collected.length >= 10) break;
              }
            } catch {
              // Fall through to standard InnerTube search within same 6s budget
            }

            if (collected.length === 0) {
              const stdRes = await yt.search(`${q} music`);
              const videos =
                (stdRes as { videos?: unknown[]; results?: unknown[] })?.videos ||
                (stdRes as { results?: unknown[] })?.results ||
                [];
              for (const v of videos) {
                const rec = v as {
                  id?: string;
                  video_id?: string;
                  title?: { text?: string } | string;
                  author?: { name?: string } | string;
                  duration?: { text?: string };
                };
                const titleText = typeof rec?.title === 'string' ? rec.title : rec?.title?.text;
                const authorText = typeof rec?.author === 'string' ? rec.author : rec?.author?.name;
                pushTrack(
                  rec?.id || rec?.video_id,
                  titleText,
                  authorText || 'YouTube Music',
                  rec?.duration?.text,
                  'YouTube Audio'
                );
                if (collected.length >= 10) break;
              }
            }

            return collected;
          })(),
          innerTubeBudgetMs,
          'InnerTube search'
        );

        if (tracks.length > 0) {
          saveCache('innertube', tracks);
          res.setHeader('Cache-Control', 'no-store');
          res.json({ source: 'innertube', tracks });
          return;
        }
      } catch {
        // Fall through to official Data API / curated fallback within remaining 8s budget
      }
    }

    const curated = searchCuratedStudyMusic(q);
    saveCache('curated', curated);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      source: 'curated',
      tracks: curated,
    });
  });

  // Ephemeral ScreenCapture & Remote Control Portal Relay (/api/portal/* & /ws/portal)
  interface PortalRoom {
    id: string;
    hostToken: string;
    viewerToken: string;
    agentToken: string;
    createdAt: number;
    lastActiveAt: number;
    host: WebSocket | null;
    viewers: Map<string, WebSocket>;
    agent: WebSocket | null;
    agentArmed: boolean;
    agentDryRun: boolean;
    agentPlatform?: string;
  }

  const PORTAL_ROOM_TTL_MS = 2 * 60 * 60_000;
  const MAX_PORTAL_ROOMS = 64;
  const portalRooms = new Map<string, PortalRoom>();
  const portalCreateRateLimit = createSlidingWindowRateLimiter(20, 60_000);

  const safeWsSend = (ws: WebSocket | null | undefined, payload: string) => {
    if (!ws || ws.readyState !== 1) return;
    try {
      ws.send(payload);
    } catch {
      // Ignore send errors on closing sockets
    }
  };

  const timingSafeTokenMatch = (candidate: string, expected: string): boolean => {
    const a = Buffer.from(candidate, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || a.length === 0) return false;
    return crypto.timingSafeEqual(a, b);
  };

  const cleanupExpiredPortalRooms = () => {
    const now = Date.now();
    for (const [roomId, room] of portalRooms.entries()) {
      if (now - room.lastActiveAt > PORTAL_ROOM_TTL_MS) {
        try {
          room.host?.close(4000, 'Session expired');
          room.agent?.close(4000, 'Session expired');
          for (const v of room.viewers.values()) v.close(4000, 'Session expired');
        } catch {
          // Ignore close cleanup errors
        }
        portalRooms.delete(roomId);
      }
    }
  };

  const broadcastPortalPeerState = (room: PortalRoom) => {
    const activeViewerIds: string[] = [];
    for (const [viewerId, v] of room.viewers.entries()) {
      if (v.readyState === 1) activeViewerIds.push(viewerId);
    }
    const state: PortalPeerState = {
      roomId: room.id,
      hostConnected: Boolean(room.host && room.host.readyState === 1),
      viewerCount: activeViewerIds.length,
      viewerIds: activeViewerIds,
      agentConnected: Boolean(room.agent && room.agent.readyState === 1),
      agentArmed: Boolean(room.agent && room.agent.readyState === 1 && room.agentArmed),
      agentPlatform: room.agentPlatform,
      agentDryRun: room.agentDryRun,
    };
    const msg = JSON.stringify({ type: 'peer_state', state });
    safeWsSend(room.host, msg);
    for (const v of room.viewers.values()) {
      safeWsSend(v, msg);
    }
  };

  app.post('/api/portal/session', portalCreateRateLimit, (_req, res) => {
    cleanupExpiredPortalRooms();
    if (portalRooms.size >= MAX_PORTAL_ROOMS) {
      const oldest = portalRooms.keys().next().value;
      if (oldest) portalRooms.delete(oldest);
    }
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const rawBytes = crypto.randomBytes(8);
    let roomId = '';
    for (let i = 0; i < 8; i++) roomId += alphabet[rawBytes[i] % alphabet.length];
    const hostToken = crypto.randomBytes(24).toString('base64url');
    const viewerToken = crypto.randomBytes(24).toString('base64url');
    const agentToken = crypto.randomBytes(24).toString('base64url');
    const now = Date.now();
    portalRooms.set(roomId, {
      id: roomId,
      hostToken,
      viewerToken,
      agentToken,
      createdAt: now,
      lastActiveAt: now,
      host: null,
      viewers: new Map(),
      agent: null,
      agentArmed: false,
      agentDryRun: true,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ roomId, hostToken, viewerToken, agentToken, expiresInSec: PORTAL_ROOM_TTL_MS / 1000 });
  });

  app.get('/api/portal/agent', (_req, res) => {
    const scriptsBase = path.resolve(APP_DIR, 'scripts');
    const agentFile = path.resolve(scriptsBase, 'portal-host-agent.mjs');
    if (!agentFile.startsWith(scriptsBase + path.sep) || !fs.existsSync(agentFile)) {
      res.status(404).type('text/plain').send('Companion host agent script not found on server.');
      return;
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="portal-host-agent.mjs"');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(agentFile);
  });

  // Dictionary Lookup API (/api/dictionary?word=...) — rate-limited & sanitized
  interface DictDefinitionPayload {
    definition: string;
    example?: string;
    synonyms?: string[];
    antonyms?: string[];
  }
  interface DictMeaningPayload {
    partOfSpeech: string;
    definitions: DictDefinitionPayload[];
    synonyms?: string[];
    antonyms?: string[];
  }
  interface DictEntryPayload {
    word: string;
    phonetic?: string;
    audioUrl?: string;
    origin?: string;
    source: 'dictionaryapi' | 'datamuse' | 'not_found';
    meanings: DictMeaningPayload[];
    suggestions?: string[];
  }

  const dictRateLimit = createSlidingWindowRateLimiter(45, 60_000);
  const dictCache = new Map<string, { ts: number; entry: DictEntryPayload }>();
  const DICT_CACHE_TTL_MS = 30 * 60_000;

  const normalizeSafeHttpsAudio = (rawUrl: unknown): string | undefined => {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return undefined;
    const candidate = rawUrl.trim().startsWith('//') ? `https:${rawUrl.trim()}` : rawUrl.trim();
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:') return parsed.toString();
    } catch {
      return undefined;
    }
    return undefined;
  };

  app.get('/api/dictionary', dictRateLimit, async (req, res) => {
    const rawWord = typeof req.query.word === 'string' ? req.query.word.trim() : '';
    const cleaned = rawWord.replace(/\s+/g, ' ').slice(0, 64);
    if (!cleaned || !/^[a-zA-Z][a-zA-Z\s'-]{0,63}$/.test(cleaned)) {
      res.status(400).json({ error: 'Enter a valid English word (letters, spaces, hyphens, or apostrophes).' });
      return;
    }
    const cacheKey = cleaned.toLowerCase();
    const cached = dictCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < DICT_CACHE_TTL_MS) {
      res.setHeader('Cache-Control', 'no-store');
      res.json(cached.entry);
      return;
    }

    const saveDictCache = (entry: DictEntryPayload) => {
      if (dictCache.size >= 250) {
        const oldest = dictCache.keys().next().value;
        if (oldest !== undefined) dictCache.delete(oldest);
      }
      dictCache.set(cacheKey, { ts: Date.now(), entry });
    };

    try {
      const upstreamRes = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cacheKey)}`,
        { signal: AbortSignal.timeout(4500), headers: { Accept: 'application/json' } }
      );
      if (upstreamRes.ok) {
        const payload = (await upstreamRes.json()) as Array<{
          word?: string;
          phonetic?: string;
          origin?: string;
          phonetics?: Array<{ text?: string; audio?: string }>;
          meanings?: Array<{
            partOfSpeech?: string;
            definitions?: Array<{
              definition?: string;
              example?: string;
              synonyms?: string[];
              antonyms?: string[];
            }>;
            synonyms?: string[];
            antonyms?: string[];
          }>;
        }>;
        const first = Array.isArray(payload) ? payload[0] : undefined;
        if (first && Array.isArray(first.meanings) && first.meanings.length > 0) {
          const phoneticText =
            first.phonetic ||
            first.phonetics?.find((p) => typeof p?.text === 'string' && p.text.trim())?.text;
          const audioUrl = first.phonetics
            ?.map((p) => normalizeSafeHttpsAudio(p?.audio))
            .find((u): u is string => Boolean(u));

          const entry: DictEntryPayload = {
            word: String(first.word || cleaned).slice(0, 80),
            ...(phoneticText ? { phonetic: phoneticText.slice(0, 80) } : {}),
            ...(audioUrl ? { audioUrl } : {}),
            ...(typeof first.origin === 'string' && first.origin.trim()
              ? { origin: first.origin.trim().slice(0, 400) }
              : {}),
            source: 'dictionaryapi',
            meanings: first.meanings.slice(0, 8).map((m) => ({
              partOfSpeech: String(m.partOfSpeech || 'term').slice(0, 32),
              definitions: (m.definitions || [])
                .filter((d) => typeof d?.definition === 'string' && d.definition.trim())
                .slice(0, 8)
                .map((d) => ({
                  definition: String(d.definition).trim().slice(0, 500),
                  ...(typeof d.example === 'string' && d.example.trim()
                    ? { example: d.example.trim().slice(0, 300) }
                    : {}),
                  ...(Array.isArray(d.synonyms) && d.synonyms.length > 0
                    ? { synonyms: d.synonyms.slice(0, 8).map((s) => String(s).slice(0, 40)) }
                    : {}),
                  ...(Array.isArray(d.antonyms) && d.antonyms.length > 0
                    ? { antonyms: d.antonyms.slice(0, 8).map((s) => String(s).slice(0, 40)) }
                    : {}),
                })),
              ...(Array.isArray(m.synonyms) && m.synonyms.length > 0
                ? { synonyms: m.synonyms.slice(0, 10).map((s) => String(s).slice(0, 40)) }
                : {}),
              ...(Array.isArray(m.antonyms) && m.antonyms.length > 0
                ? { antonyms: m.antonyms.slice(0, 10).map((s) => String(s).slice(0, 40)) }
                : {}),
            })),
          };
          saveDictCache(entry);
          res.setHeader('Cache-Control', 'no-store');
          res.json(entry);
          return;
        }
      }
    } catch {
      // Fall through to Datamuse spell/def lookup
    }

    try {
      const dmRes = await fetch(
        `https://api.datamuse.com/words?sp=${encodeURIComponent(cacheKey)}&md=dp&max=8`,
        { signal: AbortSignal.timeout(4000), headers: { Accept: 'application/json' } }
      );
      if (dmRes.ok) {
        const dmItems = (await dmRes.json()) as Array<{
          word?: string;
          defs?: string[];
          tags?: string[];
        }>;
        const exact = dmItems.find(
          (item) => typeof item.word === 'string' && item.word.toLowerCase() === cacheKey && Array.isArray(item.defs) && item.defs.length > 0
        );
        const suggestions = dmItems
          .map((item) => item.word)
          .filter((w): w is string => typeof w === 'string' && w.toLowerCase() !== cacheKey)
          .slice(0, 6);
        if (exact && exact.defs) {
          const grouped = new Map<string, DictDefinitionPayload[]>();
          for (const rawDef of exact.defs.slice(0, 12)) {
            const tabIdx = rawDef.indexOf('\t');
            const pos = tabIdx > 0 ? rawDef.slice(0, tabIdx) : 'term';
            const posFull =
              pos === 'n' ? 'noun' : pos === 'v' ? 'verb' : pos === 'adj' ? 'adjective' : pos === 'adv' ? 'adverb' : pos;
            const defText = (tabIdx >= 0 ? rawDef.slice(tabIdx + 1) : rawDef).trim();
            if (!defText) continue;
            const list = grouped.get(posFull) || [];
            list.push({ definition: defText.slice(0, 500) });
            grouped.set(posFull, list);
          }
          const entry: DictEntryPayload = {
            word: exact.word || cleaned,
            source: 'datamuse',
            meanings: Array.from(grouped.entries()).map(([partOfSpeech, definitions]) => ({
              partOfSpeech,
              definitions,
            })),
            ...(suggestions.length > 0 ? { suggestions } : {}),
          };
          saveDictCache(entry);
          res.setHeader('Cache-Control', 'no-store');
          res.json(entry);
          return;
        }
        res.setHeader('Cache-Control', 'no-store');
        res.json({
          word: cleaned,
          source: 'not_found',
          meanings: [],
          suggestions,
        } satisfies DictEntryPayload);
        return;
      }
    } catch {
      // Upstream unavailable
    }

    res.status(503).json({
      error: 'Dictionary lookup service is currently unavailable.',
      word: cleaned,
      source: 'not_found',
      meanings: [],
    });
  });

  // Local video wallpaper metadata registration + Range-capable disk streaming (Electron / desktop loopback mode)
  app.get('/api/wallpapers', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const items = sqliteStore.listVideoWallpapers().map((rec) => ({
      id: rec.id,
      name: rec.name,
      source: 'local' as const,
      url: `/api/wallpapers/stream?id=${encodeURIComponent(rec.id)}`,
      filePath: rec.filePath,
      addedAt: rec.addedAt,
    }));
    res.json({ items });
  });

  app.post('/api/wallpapers/register', (req, res) => {
    if (!isLoopbackBind) {
      res.status(403).json({ error: 'Local wallpaper registration is only permitted in loopback desktop mode.' });
      return;
    }
    try {
      const body = req.body as {
        files?: Array<{ id?: string; filePath: string; name?: string }>;
        replaceExisting?: boolean;
      };
      if (!body || !Array.isArray(body.files)) {
        res.status(400).json({ error: 'Expected { files: [...] }' });
        return;
      }
      const registered = sqliteStore.registerVideoWallpapers(
        body.files.slice(0, 200),
        Boolean(body.replaceExisting)
      );
      res.json({
        items: registered.map((rec) => ({
          id: rec.id,
          name: rec.name,
          source: 'local' as const,
          url: `/api/wallpapers/stream?id=${encodeURIComponent(rec.id)}`,
          filePath: rec.filePath,
          addedAt: rec.addedAt,
        })),
      });
    } catch (err) {
      res.status(400).json({ error: String((err as Error)?.message || err) });
    }
  });

  app.delete('/api/wallpapers', (req, res) => {
    if (!isLoopbackBind) {
      res.status(403).json({ error: 'Local wallpaper modification is only permitted in loopback desktop mode.' });
      return;
    }
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    const all = req.query.all === '1' || req.query.all === 'true';
    if (all) {
      sqliteStore.clearVideoWallpapers();
    } else if (id) {
      sqliteStore.deleteVideoWallpaper(id);
    }
    res.json({ ok: true });
  });

  app.get('/api/wallpapers/stream', (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!id) {
      res.status(400).type('text/plain').send('Missing wallpaper id');
      return;
    }
    const rec = sqliteStore.getVideoWallpaper(id);
    if (!rec) {
      res.status(404).type('text/plain').send('Wallpaper video not found');
      return;
    }
    const mimeType = getAllowedVideoMimeType(rec.filePath) || rec.mimeType || 'video/mp4';
    let stat: fs.Stats;
    try {
      const realPath = fs.realpathSync(rec.filePath);
      if (!getAllowedVideoMimeType(realPath)) {
        res.status(403).type('text/plain').send('Disallowed media file type');
        return;
      }
      stat = fs.statSync(realPath);
      if (!stat.isFile()) {
        res.status(404).type('text/plain').send('Wallpaper file missing');
        return;
      }
      const totalSize = stat.size;
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('Content-Type', mimeType);

      const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
      if (rangeHeader) {
        const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader);
        if (!match) {
          res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
          return;
        }
        const rawStart = match[1];
        const rawEnd = match[2];
        let start: number;
        let end: number;
        if (rawStart === '' && rawEnd !== '') {
          const suffixLen = Number(rawEnd);
          start = Math.max(0, totalSize - suffixLen);
          end = Math.max(0, totalSize - 1);
        } else {
          start = Number(rawStart);
          end = rawEnd === '' ? totalSize - 1 : Math.min(totalSize - 1, Number(rawEnd));
        }
        if (
          !Number.isInteger(start) ||
          !Number.isInteger(end) ||
          start < 0 ||
          start >= totalSize ||
          start > end
        ) {
          res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
          return;
        }
        const chunkSize = end - start + 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
        res.setHeader('Content-Length', String(chunkSize));
        const stream = fs.createReadStream(realPath, { start, end });
        stream.on('error', () => {
          if (!res.headersSent) res.status(500).end();
          else res.destroy();
        });
        res.on('close', () => stream.destroy());
        stream.pipe(res);
        return;
      }

      res.status(200);
      res.setHeader('Content-Length', String(totalSize));
      const stream = fs.createReadStream(realPath);
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.destroy();
      });
      res.on('close', () => stream.destroy());
      stream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(404).type('text/plain').send('Wallpaper file unavailable on disk');
      }
    }
  });

  // Tamper-resistant P2P Leaderboard offline cache endpoints
  app.get('/api/leaderboard/peers', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ peers: sqliteStore.listLeaderboardPeers() });
  });

  app.post('/api/leaderboard/peers', async (req, res) => {
    try {
      const check = await verifyLeaderboardPacket(req.body);
      if (!check.valid || !check.packet) {
        res.status(400).json({ error: check.reason || 'Invalid signed leaderboard packet.' });
        return;
      }
      const upsertRes = sqliteStore.upsertLeaderboardPeer(check.packet);
      if (!upsertRes.accepted) {
        res.status(409).json({ error: upsertRes.reason || 'Stale sequence number.' });
        return;
      }
      res.json({ ok: true, peer: check.packet, peers: sqliteStore.listLeaderboardPeers() });
    } catch (err) {
      res.status(400).json({ error: String((err as Error)?.message || err) });
    }
  });

  // One-time hidden Freedoom Phase 1 WASM Easter egg endpoints (permanently disabled once seen)
  const serveDoomAsset = (
    fileName: string,
    contentType: string
  ): express.RequestHandler => {
    return (_req, res) => {
      if (isEasterEggPermanentlyDisabled()) {
        res.status(410).type('text/plain').send('Easter egg permanently disabled.');
        return;
      }
      const assetPath = path.join(DOOM_ASSETS_DIR, fileName);
      if (!fs.existsSync(assetPath)) {
        res.status(404).type('text/plain').send(`Missing Doom asset: ${fileName}`);
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', contentType);
      res.sendFile(assetPath);
    };
  };

  app.get('/api/easter-egg/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ seen: isEasterEggPermanentlyDisabled() });
  });

  app.get('/api/easter-egg/frame', serveDoomAsset('doom-player.html', 'text/html; charset=utf-8'));
  app.get('/api/easter-egg/player.js', serveDoomAsset('doom-player.js', 'application/javascript; charset=utf-8'));
  app.get('/api/easter-egg/engine.js', serveDoomAsset('websockets-doom.js', 'application/javascript; charset=utf-8'));
  app.get('/api/easter-egg/websockets-doom.wasm', serveDoomAsset('websockets-doom.wasm', 'application/wasm'));
  app.get('/api/easter-egg/default.cfg', serveDoomAsset('default.cfg', 'text/plain; charset=utf-8'));

  app.get('/api/easter-egg/wad', async (_req, res) => {
    if (isEasterEggPermanentlyDisabled()) {
      res.status(410).type('text/plain').send('Easter egg asset loader permanently disabled.');
      return;
    }
    try {
      const wadPath = await ensureExtractedFreedoomWad();
      if (wadPath && fs.existsSync(wadPath)) {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', 'application/octet-stream');
        res.sendFile(wadPath);
        return;
      }
      // Fallback: stream decompressed bytes directly if DATA_DIR extraction was unavailable
      const gzPath = path.join(DOOM_ASSETS_DIR, 'freedoom1.wad.gz');
      if (!fs.existsSync(gzPath)) {
        res.status(404).type('text/plain').send('Freedoom IWAD bundle missing.');
        return;
      }
      const compressed = await fs.promises.readFile(gzPath);
      const rawWad = await new Promise<Buffer>((resolve, reject) => {
        zlib.gunzip(compressed, (err, out) => (err ? reject(err) : resolve(out)));
      });
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'application/octet-stream');
      res.send(rawWad);
    } catch (err) {
      res.status(500).type('text/plain').send(String(err));
    }
  });

  app.post('/api/easter-egg/complete', async (_req, res) => {
    try {
      await runSerializedWrite(async () => {
        sqliteStore.markEasterEggSeen();
        const wadDeleted = purgeWritableDoomDataDir();
        const latestPlan = loadPlanAndSyllabus().plan;
        const current = loadOrBootstrapDb(latestPlan);
        const nextDb: WorklogDB = {
          ...current,
          easterEggSeen: true,
          rev: current.rev + 1,
          updated: Date.now(),
        };
        await writeDbAtomic(nextDb);
        res.setHeader('Cache-Control', 'no-store');
        res.json({
          ok: true,
          easterEggSeen: true,
          wadDeleted,
          rev: nextDb.rev,
          updated: nextDb.updated,
        });
      });
    } catch (err) {
      res.status(500).json({ error: String((err as Error)?.message || err) });
    }
  });

  // Never let unknown /api/* paths fall through to SPA index.html
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Unknown API route' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(APP_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const portalWss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024 });

  httpServer.on('error', (err) => {
    console.error('[http] server error:', err);
  });

  portalWss.on('error', (err) => {
    console.error('[ws/portal] server error:', err);
  });

  httpServer.on('upgrade', (req, socket, head) => {
    socket.on('error', (err) => {
      console.warn('[ws/portal] upgrade socket error:', err?.message || err);
    });
    try {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      if (reqUrl.pathname !== '/ws/portal') {
        return;
      }
      portalWss.handleUpgrade(req, socket, head, (ws) => {
        portalWss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  });

  portalWss.on('connection', (ws) => {
    let authedRoom: PortalRoom | null = null;
    let authedRole: PortalRole | null = null;
    let authedViewerId: string | null = null;
    let eventsInWindow = 0;
    let windowStart = Date.now();

    const authTimeout = setTimeout(() => {
      if (!authedRoom) {
        try {
          ws.close(4001, 'Auth timeout');
        } catch {
          // Ignore close failure
        }
      }
    }, 5000);

    ws.on('error', (err) => {
      clearTimeout(authTimeout);
      console.warn('[ws/portal] client socket error:', err?.message || err);
    });

    ws.on('message', (rawBuf) => {
      const now = Date.now();
      if (now - windowStart >= 1000) {
        windowStart = now;
        eventsInWindow = 0;
      }
      if (++eventsInWindow > 150) {
        return;
      }

      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(rawBuf.toString('utf8')) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        msg = parsed as Record<string, unknown>;
      } catch {
        return;
      }

      if (!authedRoom || !authedRole) {
        if (msg.type !== 'auth') {
          ws.close(4002, 'Authentication required');
          return;
        }
        const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim().toUpperCase() : '';
        const role = msg.role as PortalRole;
        const token = typeof msg.token === 'string' ? msg.token.trim() : '';
        const room = portalRooms.get(roomId);
        if (!room || (role !== 'host' && role !== 'viewer' && role !== 'agent')) {
          ws.close(4003, 'Invalid room or role');
          return;
        }
        const expectedToken =
          role === 'host'
            ? room.hostToken
            : role === 'agent'
              ? room.agentToken
              : room.viewerToken;
        if (!timingSafeTokenMatch(token, expectedToken)) {
          ws.close(4003, 'Invalid token');
          return;
        }
        clearTimeout(authTimeout);
        authedRoom = room;
        authedRole = role;
        room.lastActiveAt = now;

        if (role === 'host') {
          if (room.host && room.host !== ws && room.host.readyState === 1) {
            room.host.close(4009, 'Replaced by new host');
          }
          room.host = ws;
        } else if (role === 'agent') {
          if (room.agent && room.agent !== ws && room.agent.readyState === 1) {
            room.agent.close(4009, 'Replaced by new agent');
          }
          room.agent = ws;
          room.agentArmed = Boolean(msg.armed);
          room.agentDryRun = msg.dryRun !== false;
          room.agentPlatform =
            typeof msg.platform === 'string' ? msg.platform.slice(0, 48) : 'desktop';
        } else {
          if (room.viewers.size >= 4) {
            ws.close(4008, 'Viewer limit reached');
            return;
          }
          authedViewerId = `v_${crypto.randomBytes(4).toString('hex')}`;
          room.viewers.set(authedViewerId, ws);
        }

        safeWsSend(
          ws,
          JSON.stringify({
            type: 'auth_ok',
            roomId: room.id,
            role,
            ...(authedViewerId ? { viewerId: authedViewerId } : {}),
          })
        );
        broadcastPortalPeerState(room);
        return;
      }

      authedRoom.lastActiveAt = now;
      const msgType = String(msg.type || '');

      if (msgType === 'ping') {
        safeWsSend(ws, JSON.stringify({ type: 'pong', ts: now }));
        return;
      }

      if (
        (msgType === 'rtc_offer' || msgType === 'rtc_answer' || msgType === 'rtc_ice') &&
        (authedRole === 'host' || authedRole === 'viewer')
      ) {
        if (authedRole === 'host') {
          const targetViewerId =
            typeof msg.targetViewerId === 'string' ? msg.targetViewerId.trim() : '';
          const relay = JSON.stringify({
            type: msgType,
            from: authedRole,
            ...(targetViewerId ? { targetViewerId } : {}),
            payload: msg.payload ?? null,
          });
          if (targetViewerId) {
            safeWsSend(authedRoom.viewers.get(targetViewerId), relay);
          } else {
            for (const v of authedRoom.viewers.values()) {
              safeWsSend(v, relay);
            }
          }
        } else {
          const relay = JSON.stringify({
            type: msgType,
            from: authedRole,
            ...(authedViewerId ? { viewerId: authedViewerId } : {}),
            payload: msg.payload ?? null,
          });
          safeWsSend(authedRoom.host, relay);
        }
        return;
      }

      if (msgType === 'agent_arm' && authedRole === 'host') {
        safeWsSend(
          authedRoom.agent,
          JSON.stringify({ type: 'agent_arm', armed: Boolean(msg.armed) })
        );
        return;
      }

      if (msgType === 'agent_status' && authedRole === 'agent') {
        authedRoom.agentArmed = Boolean(msg.armed);
        authedRoom.agentDryRun = msg.dryRun !== false;
        if (typeof msg.platform === 'string') {
          authedRoom.agentPlatform = msg.platform.slice(0, 48);
        }
        broadcastPortalPeerState(authedRoom);
        return;
      }

      if (msgType === 'portal_input' && (authedRole === 'host' || authedRole === 'viewer')) {
        const safeEvt = sanitizePortalInputEvent(msg.event);
        if (!safeEvt) return;
        const payload = JSON.stringify({
          type: 'portal_input',
          from: authedRole,
          event: safeEvt,
        });
        safeWsSend(authedRoom.agent, payload);
        // Echo sanitized event to host telemetry so host sees incoming viewer interactions
        if (authedRole === 'viewer') {
          safeWsSend(authedRoom.host, payload);
        }
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      if (!authedRoom || !authedRole) return;
      if (authedRole === 'host' && authedRoom.host === ws) {
        authedRoom.host = null;
      } else if (authedRole === 'agent' && authedRoom.agent === ws) {
        authedRoom.agent = null;
        authedRoom.agentArmed = false;
      } else if (authedRole === 'viewer' && authedViewerId) {
        authedRoom.viewers.delete(authedViewerId);
      }
      broadcastPortalPeerState(authedRoom);
    });
  });

  if (!isLoopbackBind) {
    console.warn(
      `\n[SECURITY WARNING] Binding to "${bindHost}" exposes Tantra Nous on the network.\n` +
        `  - Workspace routes (/db.json, /api/worklog, /api/import) have NO authentication.\n` +
        `  - Anyone on the network can read, overwrite, or wipe your workspace.\n`
    );
  }

  httpServer.listen(PORT, bindHost, () => {
    console.log(`Tantra Nous listening on http://${bindHost}:${PORT}`);
  });
}

startServer();
