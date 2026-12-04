import type { WorklogDB } from '../types.ts';

export const CURRENT_SCHEMA_VERSION = 3;

export interface Migration {
  from: number;
  to: number;
  run: (raw: Record<string, unknown>) => Record<string, unknown>;
}

export const MIGRATIONS: Migration[] = [
  {
    from: 1,
    to: 2,
    run: (raw) => ({
      ...raw,
      sleepCutoffMin:
        typeof raw.sleepCutoffMin === 'number' && Number.isFinite(raw.sleepCutoffMin)
          ? raw.sleepCutoffMin
          : 1380,
    }),
  },
  {
    from: 2,
    to: 3,
    run: (raw) => {
      const bp =
        raw.routineBlueprint && typeof raw.routineBlueprint === 'object'
          ? { ...(raw.routineBlueprint as Record<string, unknown>) }
          : undefined;
      if (bp && bp.minSleepHours === undefined) {
        bp.minSleepHours = typeof raw.minSleepHours === 'number' ? raw.minSleepHours : 7;
      }
      return {
        ...raw,
        minSleepHours: typeof raw.minSleepHours === 'number' ? raw.minSleepHours : 7,
        ...(bp ? { routineBlueprint: bp } : {}),
      };
    },
  },
];

export class FutureSchemaVersionError extends Error {
  readonly foundVersion: number;
  readonly currentVersion: number;

  constructor(foundVersion: number, currentVersion = CURRENT_SCHEMA_VERSION) {
    super(
      `Unsupported workspace schemaVersion ${foundVersion} (this build supports up to v${currentVersion}). Upgrade Tantra Nous before opening this file.`
    );
    this.name = 'FutureSchemaVersionError';
    this.foundVersion = foundVersion;
    this.currentVersion = currentVersion;
  }
}

export interface MigrateToCurrentResult {
  raw: Partial<WorklogDB>;
  migratedFrom: number | null;
}

/**
 * Validates and migrates raw workspace JSON before sanitizeWorklogDB runs.
 * - Rejects schemaVersion > CURRENT_SCHEMA_VERSION via FutureSchemaVersionError
 *   without mutating the caller's object or file on disk.
 * - Leaves missing / older versions intact unless an explicit Migration step
 *   exists for that version, returning `migratedFrom` when migrations execute.
 */
export function migrateToCurrent(
  raw: unknown,
  migrations: readonly Migration[] = MIGRATIONS
): MigrateToCurrentResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { raw: {}, migratedFrom: null };
  }

  const obj = raw as Record<string, unknown>;
  const declared = obj.schemaVersion;
  const parsedVersion =
    typeof declared === 'number' && Number.isFinite(declared)
      ? Math.floor(declared)
      : declared === undefined || declared === null
        ? 1
        : Number(declared);

  if (Number.isFinite(parsedVersion) && parsedVersion > CURRENT_SCHEMA_VERSION) {
    throw new FutureSchemaVersionError(parsedVersion, CURRENT_SCHEMA_VERSION);
  }

  let version = Number.isFinite(parsedVersion) && parsedVersion >= 1 ? parsedVersion : 1;
  let current: Record<string, unknown> = obj;
  let migratedFrom: number | null = null;

  while (version < CURRENT_SCHEMA_VERSION) {
    const step = migrations.find((m) => m.from === version && m.to > version);
    if (!step) break;
    if (migratedFrom === null) migratedFrom = version;
    current = step.run({ ...current });
    version = step.to;
    current.schemaVersion = version;
  }

  return {
    raw: current as Partial<WorklogDB>,
    migratedFrom,
  };
}
