import fs from 'node:fs';
import path from 'node:path';

const HOURLY_RE = /^db-\d{8}-\d{2}\.json$/;
const DAILY_RE = /^db-\d{8}\.json$/;
const WEEKLY_RE = /^db-week-\d{8}\.json$/;
const PRE_MIGRATION_RE = /^db-v\d+-.+\.json$/;

const MAX_HOURLY = 24;
const MAX_DAILY = 30;
const MAX_WEEKLY = 12;
const MAX_PRE_MIGRATION = 5;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatYmdUtc(d: Date): string {
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}`;
}

export function formatHourlyBackupName(now: Date): string {
  return `db-${formatYmdUtc(now)}-${pad2(now.getUTCHours())}.json`;
}

export function formatDailyBackupName(now: Date): string {
  return `db-${formatYmdUtc(now)}.json`;
}

export function getMondayUtc(now: Date): Date {
  const day = now.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + diffToMonday));
}

export function formatWeeklyBackupName(now: Date): string {
  return `db-week-${formatYmdUtc(getMondayUtc(now))}.json`;
}

export function formatPreMigrationBackupName(fromVersion: number, now: Date): string {
  const stamp = `${formatYmdUtc(now)}-${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}${String(now.getUTCMilliseconds()).padStart(3, '0')}`;
  return `db-v${Math.max(0, Math.floor(fromVersion))}-${stamp}.json`;
}

async function pruneMatchingFiles(dir: string, pattern: RegExp, keepCount: number): Promise<void> {
  let entries: string[];
  try {
    entries = await fs.promises.readdir(dir);
  } catch {
    return;
  }
  const matching = entries.filter((name) => pattern.test(name)).sort().reverse();
  if (matching.length <= keepCount) return;
  await Promise.all(
    matching.slice(keepCount).map((oldName) =>
      fs.promises.unlink(path.join(dir, oldName)).catch(() => undefined)
    )
  );
}

async function copyIfMissingAndPrune(
  dbFile: string,
  tierDir: string,
  fileName: string,
  pattern: RegExp,
  keepCount: number
): Promise<void> {
  await fs.promises.mkdir(tierDir, { recursive: true });
  const target = path.join(tierDir, fileName);
  if (!fs.existsSync(target)) {
    await fs.promises.copyFile(dbFile, target);
  }
  await pruneMatchingFiles(tierDir, pattern, keepCount);
}

async function writeSnapshotIfMissingAndPrune(
  jsonText: string,
  tierDir: string,
  fileName: string,
  pattern: RegExp,
  keepCount: number
): Promise<void> {
  await fs.promises.mkdir(tierDir, { recursive: true });
  const target = path.join(tierDir, fileName);
  if (!fs.existsSync(target)) {
    const tmp = `${target}.tmp`;
    await fs.promises.writeFile(tmp, jsonText, 'utf8');
    await fs.promises.rename(tmp, target);
  }
  await pruneMatchingFiles(tierDir, pattern, keepCount);
}

/**
 * Tiered snapshot backup before overwriting `db.json`.
 * Captures the first state seen in each UTC hour, day, and week (Monday start).
 * Never touches legacy flat `backups/db-*.json` files.
 */
export async function rotateDbBackups(
  dbFile: string,
  backupsDir: string,
  now: Date = new Date()
): Promise<void> {
  try {
    if (!fs.existsSync(dbFile)) return;
    await fs.promises.mkdir(backupsDir, { recursive: true });
    await copyIfMissingAndPrune(
      dbFile,
      path.join(backupsDir, 'hourly'),
      formatHourlyBackupName(now),
      HOURLY_RE,
      MAX_HOURLY
    );
    await copyIfMissingAndPrune(
      dbFile,
      path.join(backupsDir, 'daily'),
      formatDailyBackupName(now),
      DAILY_RE,
      MAX_DAILY
    );
    await copyIfMissingAndPrune(
      dbFile,
      path.join(backupsDir, 'weekly'),
      formatWeeklyBackupName(now),
      WEEKLY_RE,
      MAX_WEEKLY
    );
  } catch (err) {
    console.warn('[backup] failed to rotate db backup:', err);
  }
}

export async function rotateDbJsonSnapshotBackups(
  snapshotPayload: unknown,
  backupsDir: string,
  now: Date = new Date()
): Promise<void> {
  try {
    await fs.promises.mkdir(backupsDir, { recursive: true });
    const hourlyTarget = path.join(backupsDir, 'hourly', formatHourlyBackupName(now));
    const dailyTarget = path.join(backupsDir, 'daily', formatDailyBackupName(now));
    const weeklyTarget = path.join(backupsDir, 'weekly', formatWeeklyBackupName(now));
    if (fs.existsSync(hourlyTarget) && fs.existsSync(dailyTarget) && fs.existsSync(weeklyTarget)) {
      return;
    }
    const jsonText = JSON.stringify(snapshotPayload, null, 1);
    await writeSnapshotIfMissingAndPrune(
      jsonText,
      path.join(backupsDir, 'hourly'),
      formatHourlyBackupName(now),
      HOURLY_RE,
      MAX_HOURLY
    );
    await writeSnapshotIfMissingAndPrune(
      jsonText,
      path.join(backupsDir, 'daily'),
      formatDailyBackupName(now),
      DAILY_RE,
      MAX_DAILY
    );
    await writeSnapshotIfMissingAndPrune(
      jsonText,
      path.join(backupsDir, 'weekly'),
      formatWeeklyBackupName(now),
      WEEKLY_RE,
      MAX_WEEKLY
    );
  } catch (err) {
    console.warn('[backup] failed to rotate SQLite snapshot backup:', err);
  }
}

export async function writePreMigrationBackup(
  dbFile: string,
  backupsDir: string,
  fromVersion: number,
  now: Date = new Date()
): Promise<string | null> {
  try {
    if (!fs.existsSync(dbFile)) return null;
    const dir = path.join(backupsDir, 'pre-migration');
    await fs.promises.mkdir(dir, { recursive: true });
    const fileName = formatPreMigrationBackupName(fromVersion, now);
    const target = path.join(dir, fileName);
    await fs.promises.copyFile(dbFile, target);
    await pruneMatchingFiles(dir, PRE_MIGRATION_RE, MAX_PRE_MIGRATION);
    return target;
  } catch (err) {
    console.warn('[backup] failed to write pre-migration backup:', err);
    return null;
  }
}

export function writePreMigrationBackupSync(
  dbFile: string,
  backupsDir: string,
  fromVersion: number,
  now: Date = new Date()
): string | null {
  try {
    if (!fs.existsSync(dbFile)) return null;
    const dir = path.join(backupsDir, 'pre-migration');
    fs.mkdirSync(dir, { recursive: true });
    const fileName = formatPreMigrationBackupName(fromVersion, now);
    const target = path.join(dir, fileName);
    fs.copyFileSync(dbFile, target);
    const entries = fs.readdirSync(dir);
    const matching = entries.filter((name) => PRE_MIGRATION_RE.test(name)).sort().reverse();
    for (const oldName of matching.slice(MAX_PRE_MIGRATION)) {
      try {
        fs.unlinkSync(path.join(dir, oldName));
      } catch {
        // Ignore prune failure
      }
    }
    return target;
  } catch (err) {
    console.warn('[backup] failed to write pre-migration backup:', err);
    return null;
  }
}
