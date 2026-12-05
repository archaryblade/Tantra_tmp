import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { sanitizeWorklogDB } from '../src/lib/migrate.ts';
import { createEmptyWorklogDb } from '../src/lib/planImport.ts';
import { FutureSchemaVersionError, migrateToCurrent } from '../src/lib/schemaMigrations.ts';
import {
  isNewerLeaderboardPacket,
  type SignedLeaderboardPacket,
} from '../src/lib/leaderboard.ts';
import type { PlanConfig, WorklogDB } from '../src/types.ts';
import { writePreMigrationBackupSync } from './backups.ts';

export class CorruptDbError extends Error {
  corruptBackupPath: string;
  constructor(corruptBackupPath: string, cause: unknown) {
    super(`Corrupt db.json detected; preserved copy at ${corruptBackupPath} (${String(cause)})`);
    this.name = 'CorruptDbError';
    this.corruptBackupPath = corruptBackupPath;
  }
}

export interface VideoWallpaperRecord {
  id: string;
  filePath: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  addedAt: number;
}

const ALLOWED_VIDEO_EXT_MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.ogv': 'video/ogg',
};

export function getAllowedVideoMimeType(filePath: string): string | null {
  const ext = path.extname(filePath).toLowerCase();
  return ALLOWED_VIDEO_EXT_MIME[ext] || null;
}

export function preserveCorruptDbJsonFile(dbFile: string, err: unknown): string {
  const isoStamp = new Date().toISOString().replace(/[:.]/g, '-');
  const corruptPath = `${dbFile}.corrupt-${isoStamp}`;
  try {
    fs.renameSync(dbFile, corruptPath);
  } catch (renameErr) {
    console.error('[CRITICAL] Failed to rename corrupt db.json:', renameErr);
  }
  console.error(`[CRITICAL] Corrupt db.json preserved at ${corruptPath}:`, err);
  return corruptPath;
}

export class SqliteWorkspaceStore {
  readonly dbPath: string;
  private readonly conn: DatabaseSync;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.dbPath = path.join(dataDir, 'tantra.db');
    this.conn = new DatabaseSync(this.dbPath);
    this.conn.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA busy_timeout = 5000;

      CREATE TABLE IF NOT EXISTS workspace_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS workspace_scalars (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS worklog_days (
        day_key TEXT PRIMARY KEY,
        data_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS video_wallpapers (
        id TEXT PRIMARY KEY,
        file_path TEXT NOT NULL,
        name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        added_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS leaderboard_peers (
        pub_key TEXT PRIMARY KEY,
        seq INTEGER NOT NULL,
        issued_at INTEGER NOT NULL,
        packet_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);
  }

  close(): void {
    try {
      this.conn.close();
    } catch {
      // Ignore close failure
    }
  }

  private getMeta(key: string): string | null {
    const row = this.conn
      .prepare('SELECT value FROM workspace_meta WHERE key = ?')
      .get(key) as { value?: string } | undefined;
    return typeof row?.value === 'string' ? row.value : null;
  }

  private setMeta(key: string, value: string): void {
    this.conn
      .prepare('INSERT INTO workspace_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(key, value);
  }

  isEasterEggSeen(): boolean {
    const row = this.conn
      .prepare("SELECT value_json FROM workspace_scalars WHERE key = 'easterEggSeen'")
      .get() as { value_json?: string } | undefined;
    if (!row || typeof row.value_json !== 'string') return false;
    try {
      return Boolean(JSON.parse(row.value_json));
    } catch {
      return row.value_json === 'true';
    }
  }

  markEasterEggSeen(): void {
    this.conn
      .prepare(
        "INSERT INTO workspace_scalars (key, value_json) VALUES ('easterEggSeen', 'true') ON CONFLICT(key) DO UPDATE SET value_json = 'true'"
      )
      .run();
  }

  hasWorkspaceData(): boolean {
    const row = this.conn
      .prepare('SELECT 1 AS ok FROM workspace_scalars LIMIT 1')
      .get() as { ok?: number } | undefined;
    if (row?.ok) return true;
    const dayRow = this.conn
      .prepare('SELECT 1 AS ok FROM worklog_days LIMIT 1')
      .get() as { ok?: number } | undefined;
    return Boolean(dayRow?.ok);
  }

  readRawWorklog(): Partial<WorklogDB> | null {
    if (!this.hasWorkspaceData()) return null;

    const scalars = this.conn
      .prepare('SELECT key, value_json FROM workspace_scalars')
      .all() as Array<{ key: string; value_json: string }>;
    const dayRows = this.conn
      .prepare('SELECT day_key, data_json FROM worklog_days ORDER BY day_key ASC')
      .all() as Array<{ day_key: string; data_json: string }>;

    const raw: Record<string, unknown> = { days: {} };
    for (const s of scalars) {
      try {
        raw[s.key] = JSON.parse(s.value_json);
      } catch {
        // Skip malformed scalar JSON safely
      }
    }
    const days: Record<string, unknown> = {};
    for (const d of dayRows) {
      try {
        days[d.day_key] = JSON.parse(d.data_json);
      } catch {
        // Skip malformed day JSON safely
      }
    }
    raw.days = days;
    return raw as Partial<WorklogDB>;
  }

  writeWorklog(db: WorklogDB): void {
    const seen = Boolean(db.easterEggSeen) || this.isEasterEggSeen();
    const incomingRecord = db as unknown as Record<string, unknown>;
    const desiredScalars = new Map<string, string>();
    for (const [key, val] of Object.entries(incomingRecord)) {
      if (key === 'days' || val === undefined) continue;
      desiredScalars.set(key, JSON.stringify(val));
    }
    if (seen) {
      desiredScalars.set('easterEggSeen', 'true');
    }

    const desiredDays = new Map<string, string>();
    for (const [dayKey, dayVal] of Object.entries(db.days || {})) {
      if (dayVal === undefined) continue;
      desiredDays.set(dayKey, JSON.stringify(dayVal));
    }

    this.conn.exec('BEGIN IMMEDIATE');
    try {
      const existingScalars = this.conn
        .prepare('SELECT key, value_json FROM workspace_scalars')
        .all() as Array<{ key: string; value_json: string }>;
      const existingScalarMap = new Map(existingScalars.map((r) => [r.key, r.value_json]));

      const delScalar = this.conn.prepare('DELETE FROM workspace_scalars WHERE key = ?');
      const upsertScalar = this.conn.prepare(
        'INSERT INTO workspace_scalars (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json'
      );

      for (const key of existingScalarMap.keys()) {
        if (!desiredScalars.has(key)) delScalar.run(key);
      }
      for (const [key, valJson] of desiredScalars.entries()) {
        if (existingScalarMap.get(key) !== valJson) {
          upsertScalar.run(key, valJson);
        }
      }

      const existingDays = this.conn
        .prepare('SELECT day_key, data_json FROM worklog_days')
        .all() as Array<{ day_key: string; data_json: string }>;
      const existingDayMap = new Map(existingDays.map((r) => [r.day_key, r.data_json]));

      const delDay = this.conn.prepare('DELETE FROM worklog_days WHERE day_key = ?');
      const upsertDay = this.conn.prepare(
        'INSERT INTO worklog_days (day_key, data_json) VALUES (?, ?) ON CONFLICT(day_key) DO UPDATE SET data_json = excluded.data_json'
      );

      for (const dayKey of existingDayMap.keys()) {
        if (!desiredDays.has(dayKey)) delDay.run(dayKey);
      }
      for (const [dayKey, dataJson] of desiredDays.entries()) {
        if (existingDayMap.get(dayKey) !== dataJson) {
          upsertDay.run(dayKey, dataJson);
        }
      }

      this.setMeta('rev', String(db.rev ?? 1));
      this.setMeta('updated', String(db.updated ?? Date.now()));
      this.setMeta('schemaVersion', String(db.schemaVersion ?? 1));
      this.conn.exec('COMMIT');
    } catch (err) {
      try {
        this.conn.exec('ROLLBACK');
      } catch {
        // Ignore rollback error
      }
      throw err;
    }
  }

  /**
   * Synchronizes an external/legacy `db.json` into SQLite if `db.json` exists on disk
   * and has not yet been imported (or was modified externally).
   * Preserves `FutureSchemaVersionError` untouched and moves corrupt files aside.
   */
  syncExternalDbJsonIfNeeded(
    dbFile: string,
    backupsDir: string,
    plan: PlanConfig,
    options: { bootstrapIfCorrupt?: boolean } = {}
  ): { migratedCorruptPath?: string } {
    if (!fs.existsSync(dbFile)) return {};

    let stat: fs.Stats;
    try {
      stat = fs.statSync(dbFile);
    } catch {
      return {};
    }

    const lastMtime = Number(this.getMeta('imported_db_mtime_ms') || '-1');
    const lastSize = Number(this.getMeta('imported_db_size') || '-1');
    const lastHash = this.getMeta('imported_db_sha256') || '';

    let rawBytes: Buffer;
    try {
      rawBytes = fs.readFileSync(dbFile);
    } catch {
      return {};
    }

    const currentHash = crypto.createHash('sha256').update(rawBytes).digest('hex');
    if (
      this.hasWorkspaceData() &&
      stat.mtimeMs === lastMtime &&
      stat.size === lastSize &&
      currentHash === lastHash
    ) {
      return {};
    }
    if (this.hasWorkspaceData() && lastHash && currentHash === lastHash) {
      return {};
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBytes.toString('utf8'));
    } catch (err) {
      const corruptPath = preserveCorruptDbJsonFile(dbFile, err);
      if (!options.bootstrapIfCorrupt) {
        throw new CorruptDbError(corruptPath, err);
      }
      return { migratedCorruptPath: corruptPath };
    }

    // Throws FutureSchemaVersionError BEFORE touching db.json or SQLite
    const migrated = migrateToCurrent(parsed);
    if (migrated.migratedFrom !== null) {
      writePreMigrationBackupSync(dbFile, backupsDir, migrated.migratedFrom);
    }

    let sanitized: WorklogDB;
    try {
      sanitized = sanitizeWorklogDB(migrated.raw, plan, { preserveRunningTimers: true });
    } catch (err) {
      const corruptPath = preserveCorruptDbJsonFile(dbFile, err);
      if (!options.bootstrapIfCorrupt) {
        throw new CorruptDbError(corruptPath, err);
      }
      return { migratedCorruptPath: corruptPath };
    }

    this.writeWorklog(sanitized);
    this.conn.exec('BEGIN IMMEDIATE');
    try {
      this.setMeta('imported_db_mtime_ms', String(stat.mtimeMs));
      this.setMeta('imported_db_size', String(stat.size));
      this.setMeta('imported_db_sha256', currentHash);
      this.conn.exec('COMMIT');
    } catch (err) {
      try {
        this.conn.exec('ROLLBACK');
      } catch {
        // Ignore rollback error
      }
      throw err;
    }
    return {};
  }

  loadOrBootstrapWorklog(
    dbFile: string,
    backupsDir: string,
    plan: PlanConfig,
    options: { bootstrapIfCorrupt?: boolean } = {}
  ): { db: WorklogDB; corruptRecoveryPath?: string } {
    const syncRes = this.syncExternalDbJsonIfNeeded(dbFile, backupsDir, plan, options);
    const stored = this.readRawWorklog();
    if (stored) {
      const migrated = migrateToCurrent(stored);
      const sanitized = sanitizeWorklogDB(migrated.raw, plan, {
        preserveRunningTimers: true,
      });
      if (this.isEasterEggSeen() && !sanitized.easterEggSeen) {
        sanitized.easterEggSeen = true;
      }
      return {
        db: sanitized,
        ...(syncRes.migratedCorruptPath ? { corruptRecoveryPath: syncRes.migratedCorruptPath } : {}),
      };
    }

    const blank = sanitizeWorklogDB(createEmptyWorklogDb(), plan, {
      preserveRunningTimers: false,
    });
    if (this.isEasterEggSeen()) {
      blank.easterEggSeen = true;
    }
    this.writeWorklog(blank);
    return {
      db: blank,
      ...(syncRes.migratedCorruptPath ? { corruptRecoveryPath: syncRes.migratedCorruptPath } : {}),
    };
  }

  registerVideoWallpapers(
    inputs: Array<{ id?: string; filePath: string; name?: string }>,
    replaceExisting = false
  ): VideoWallpaperRecord[] {
    const addedAtBase = Date.now();
    const records: VideoWallpaperRecord[] = [];

    for (let i = 0; i < inputs.length; i++) {
      const item = inputs[i];
      if (!item || typeof item.filePath !== 'string' || !item.filePath.trim()) {
        continue;
      }
      const rawPath = item.filePath.trim();
      if (!path.isAbsolute(rawPath)) {
        throw new Error(`Wallpaper video path must be absolute: ${rawPath}`);
      }
      const mimeType = getAllowedVideoMimeType(rawPath);
      if (!mimeType) {
        throw new Error(`Unsupported video extension for ${path.basename(rawPath)}`);
      }
      const realPath = fs.realpathSync(rawPath);
      const realMime = getAllowedVideoMimeType(realPath);
      if (!realMime) {
        throw new Error(`Unsupported resolved video extension for ${path.basename(realPath)}`);
      }
      const stat = fs.statSync(realPath);
      if (!stat.isFile()) {
        throw new Error(`Wallpaper target is not a file: ${realPath}`);
      }
      const stableHash = crypto.createHash('sha1').update(realPath).digest('hex').slice(0, 12);
      const id =
        typeof item.id === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(item.id.trim())
          ? item.id.trim()
          : `svid_${stableHash}`;
      const fallbackName = path.basename(realPath, path.extname(realPath));
      const cleanName =
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim().slice(0, 80)
          : fallbackName.slice(0, 80) || `Video ${i + 1}`;
      records.push({
        id,
        filePath: realPath,
        name: cleanName,
        mimeType: realMime,
        sizeBytes: stat.size,
        addedAt: addedAtBase + i,
      });
    }

    this.conn.exec('BEGIN IMMEDIATE');
    try {
      if (replaceExisting) {
        this.conn.exec('DELETE FROM video_wallpapers');
      }
      const upsert = this.conn.prepare(`
        INSERT INTO video_wallpapers (id, file_path, name, mime_type, size_bytes, added_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          file_path = excluded.file_path,
          name = excluded.name,
          mime_type = excluded.mime_type,
          size_bytes = excluded.size_bytes,
          added_at = excluded.added_at
      `);
      for (const rec of records) {
        upsert.run(rec.id, rec.filePath, rec.name, rec.mimeType, rec.sizeBytes, rec.addedAt);
      }
      this.conn.exec('COMMIT');
    } catch (err) {
      try {
        this.conn.exec('ROLLBACK');
      } catch {
        // Ignore rollback error
      }
      throw err;
    }
    return records;
  }

  getVideoWallpaper(id: string): VideoWallpaperRecord | null {
    const row = this.conn
      .prepare('SELECT id, file_path, name, mime_type, size_bytes, added_at FROM video_wallpapers WHERE id = ?')
      .get(id) as
      | {
          id: string;
          file_path: string;
          name: string;
          mime_type: string;
          size_bytes: number;
          added_at: number;
        }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      filePath: row.file_path,
      name: row.name,
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      addedAt: row.added_at,
    };
  }

  listVideoWallpapers(): VideoWallpaperRecord[] {
    const rows = this.conn
      .prepare('SELECT id, file_path, name, mime_type, size_bytes, added_at FROM video_wallpapers ORDER BY added_at ASC')
      .all() as Array<{
      id: string;
      file_path: string;
      name: string;
      mime_type: string;
      size_bytes: number;
      added_at: number;
    }>;
    return rows.map((row) => ({
      id: row.id,
      filePath: row.file_path,
      name: row.name,
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      addedAt: row.added_at,
    }));
  }

  deleteVideoWallpaper(id: string): void {
    this.conn.prepare('DELETE FROM video_wallpapers WHERE id = ?').run(id);
  }

  clearVideoWallpapers(): void {
    this.conn.exec('DELETE FROM video_wallpapers');
  }

  listLeaderboardPeers(): SignedLeaderboardPacket[] {
    const rows = this.conn
      .prepare('SELECT packet_json FROM leaderboard_peers ORDER BY issued_at DESC LIMIT 200')
      .all() as Array<{ packet_json?: string }>;
    const out: SignedLeaderboardPacket[] = [];
    for (const row of rows) {
      if (typeof row?.packet_json !== 'string') continue;
      try {
        const parsed = JSON.parse(row.packet_json) as SignedLeaderboardPacket;
        if (parsed && typeof parsed.pubKey === 'string') {
          out.push(parsed);
        }
      } catch {
        // Ignore malformed row
      }
    }
    return out;
  }

  upsertLeaderboardPeer(packet: SignedLeaderboardPacket): { accepted: boolean; reason?: string } {
    const row = this.conn
      .prepare('SELECT seq, issued_at, packet_json FROM leaderboard_peers WHERE pub_key = ?')
      .get(packet.pubKey) as { seq?: number; issued_at?: number; packet_json?: string } | undefined;

    if (row && typeof row.packet_json === 'string') {
      try {
        const existing = JSON.parse(row.packet_json) as SignedLeaderboardPacket;
        if (!isNewerLeaderboardPacket(packet, existing)) {
          return { accepted: false, reason: 'Stale or rolled-back sequence number.' };
        }
      } catch {
        // Replace corrupt row
      }
    }

    this.conn
      .prepare(
        `INSERT INTO leaderboard_peers (pub_key, seq, issued_at, packet_json, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(pub_key) DO UPDATE SET
           seq = excluded.seq,
           issued_at = excluded.issued_at,
           packet_json = excluded.packet_json,
           updated_at = excluded.updated_at`
      )
      .run(
        packet.pubKey,
        packet.seq,
        packet.issuedAt,
        JSON.stringify(packet),
        Date.now()
      );
    return { accepted: true };
  }
}

export { FutureSchemaVersionError };
