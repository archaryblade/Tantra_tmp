import type { AuditChainEntry, PlanConfig, UnifiedUnit, WorklogDB } from '../types.ts';
import { addDays, parseDateKey, nowMs, nowDate } from './time.ts';
import { readJSON, writeJSON } from './safeStorage.ts';
import { normalizeSubjectId } from './studyEngine.ts';

const KEYPAIR_STORAGE_KEY = 'learnos_audit_keypair_v1';

interface StoredKeypairRecord {
  alg: 'Ed25519' | 'ECDSA-P256';
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
  pubKeyB64: string;
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function getSubtle(): SubtleCrypto | null {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
      return globalThis.crypto.subtle;
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Deterministic 64-bit hex hash (double-FNV1a) for tamper-evident audit chaining.
 */
export function computeChainHash(payload: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 255);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export function entryCanonicalPayload(entry: Pick<AuditChainEntry, 'idx' | 'ts' | 'kind' | 'summary' | 'prevHash' | 'hash'>): string {
  return `${entry.idx}|${entry.ts}|${entry.kind}|${entry.summary}|${entry.prevHash}|${entry.hash}`;
}

let cachedIdentityPromise: Promise<StoredKeypairRecord | null> | null = null;

export async function getOrCreateSigningIdentity(): Promise<StoredKeypairRecord | null> {
  if (cachedIdentityPromise) return cachedIdentityPromise;
  cachedIdentityPromise = (async () => {
    const subtle = getSubtle();
    if (!subtle) return null;

    const parsed = readJSON<StoredKeypairRecord | null>(KEYPAIR_STORAGE_KEY, null);
    if (parsed?.publicJwk && parsed?.privateJwk && parsed?.pubKeyB64 && (parsed.alg === 'Ed25519' || parsed.alg === 'ECDSA-P256')) {
      return parsed;
    }

    let alg: StoredKeypairRecord['alg'] = 'Ed25519';
    let kp: CryptoKeyPair;
    try {
      kp = (await subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    } catch {
      alg = 'ECDSA-P256';
      kp = (await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    }

    const publicJwk = await subtle.exportKey('jwk', kp.publicKey);
    const privateJwk = await subtle.exportKey('jwk', kp.privateKey);
    const spki = new Uint8Array(await subtle.exportKey('spki', kp.publicKey));
    const rec: StoredKeypairRecord = {
      alg,
      publicJwk,
      privateJwk,
      pubKeyB64: bytesToB64(spki),
    };
    writeJSON(KEYPAIR_STORAGE_KEY, rec);
    return rec;
  })();
  return cachedIdentityPromise;
}

export async function signAuditEntry(
  entry: AuditChainEntry
): Promise<AuditChainEntry> {
  const subtle = getSubtle();
  const id = await getOrCreateSigningIdentity();
  if (!subtle || !id) return entry;

  const data = new TextEncoder().encode(entryCanonicalPayload(entry));
  if (id.alg === 'Ed25519') {
    const key = await subtle.importKey('jwk', id.privateJwk, { name: 'Ed25519' }, false, ['sign']);
    const sigBuf = await subtle.sign({ name: 'Ed25519' }, key, data);
    return { ...entry, sig: bytesToB64(new Uint8Array(sigBuf)), pubKey: id.pubKeyB64, alg: 'Ed25519' };
  }
  const key = await subtle.importKey('jwk', id.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sigBuf = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, data);
  return { ...entry, sig: bytesToB64(new Uint8Array(sigBuf)), pubKey: id.pubKeyB64, alg: 'ECDSA-P256' };
}

export async function verifySingleAuditEntrySignature(entry: AuditChainEntry): Promise<boolean> {
  if (!entry.sig || !entry.pubKey || !entry.alg) return false;
  const subtle = getSubtle();
  if (!subtle) return false;
  try {
    const spkiBuf = b64ToBytes(entry.pubKey);
    const sigBuf = b64ToBytes(entry.sig);
    const data = new TextEncoder().encode(entryCanonicalPayload(entry));
    const keyParams =
      entry.alg === 'Ed25519'
        ? { name: 'Ed25519' }
        : { name: 'ECDSA', namedCurve: 'P-256' };
    const pubKey = await subtle.importKey('spki', spkiBuf.buffer as ArrayBuffer, keyParams, false, ['verify']);
    const verifyParams =
      entry.alg === 'Ed25519'
        ? { name: 'Ed25519' }
        : { name: 'ECDSA', hash: 'SHA-256' };
    return await subtle.verify(verifyParams, pubKey, sigBuf.buffer as ArrayBuffer, data);
  } catch {
    return false;
  }
}

export function appendAuditChainEntry(
  chain: AuditChainEntry[] | undefined,
  kind: AuditChainEntry['kind'],
  summary: string,
  ts = nowMs()
): AuditChainEntry[] {
  const list = Array.isArray(chain) ? [...chain] : [];
  const prev = list.length > 0 ? list[list.length - 1] : null;
  const prevHash = prev ? prev.hash : '0000000000000000';
  const prevIdx = prev ? Number(prev.idx) : -1;
  const idx =
    prev && Number.isInteger(prevIdx) && prevIdx >= 0
      ? Math.max(list.length, prevIdx + 1)
      : list.length;
  const cleanSummary = summary.slice(0, 140);
  const hash = computeChainHash(`${idx}|${ts}|${kind}|${cleanSummary}|${prevHash}`);
  return [...list.slice(-499), { idx, ts, kind, summary: cleanSummary, prevHash, hash }];
}

export async function appendSignedAuditEntry(
  chain: AuditChainEntry[] | undefined,
  kind: AuditChainEntry['kind'],
  summary: string,
  ts = nowMs()
): Promise<AuditChainEntry[]> {
  const next = appendAuditChainEntry(chain, kind, summary, ts);
  const lastIdx = next.length - 1;
  next[lastIdx] = await signAuditEntry(next[lastIdx]);
  return next;
}

export function verifyAuditChain(chain: AuditChainEntry[] | undefined): {
  valid: boolean;
  empty: boolean;
  length: number;
  brokenAtIdx: number | null;
} {
  const list = Array.isArray(chain) ? chain : [];
  if (list.length === 0) {
    return { valid: false, empty: true, length: 0, brokenAtIdx: null };
  }
  for (let i = 0; i < list.length; i++) {
    const entry = list[i];
    if (!Number.isInteger(entry.idx) || entry.idx < 0) {
      return { valid: false, empty: false, length: list.length, brokenAtIdx: i };
    }
    if (i === 0) {
      if (entry.idx === 0) {
        if (entry.prevHash !== '0000000000000000') {
          return { valid: false, empty: false, length: list.length, brokenAtIdx: i };
        }
      } else if (typeof entry.prevHash !== 'string' || !/^[0-9a-f]{16}$/.test(entry.prevHash)) {
        return { valid: false, empty: false, length: list.length, brokenAtIdx: i };
      }
    } else {
      const prev = list[i - 1];
      if (entry.idx !== prev.idx + 1 || entry.prevHash !== prev.hash) {
        return { valid: false, empty: false, length: list.length, brokenAtIdx: i };
      }
    }
    const expectedHash = computeChainHash(
      `${entry.idx}|${entry.ts}|${entry.kind}|${entry.summary}|${entry.prevHash}`
    );
    if (entry.hash !== expectedHash) {
      return { valid: false, empty: false, length: list.length, brokenAtIdx: i };
    }
  }
  return { valid: true, empty: false, length: list.length, brokenAtIdx: null };
}

export async function verifyAuditChainFull(chain: AuditChainEntry[] | undefined): Promise<{
  hashValid: boolean;
  empty: boolean;
  length: number;
  brokenAtIdx: number | null;
  signedCount: number;
  verifiedSigCount: number;
  invalidSigAtIdx: number | null;
}> {
  const base = verifyAuditChain(chain);
  const list = Array.isArray(chain) ? chain : [];
  let signedCount = 0;
  let verifiedSigCount = 0;
  let invalidSigAtIdx: number | null = null;
  for (let i = 0; i < list.length; i++) {
    const entry = list[i];
    if (entry.sig && entry.pubKey && entry.alg) {
      signedCount++;
      const ok = await verifySingleAuditEntrySignature(entry);
      if (ok) verifiedSigCount++;
      else if (invalidSigAtIdx === null) invalidSigAtIdx = i;
    }
  }
  return {
    hashValid: base.valid,
    empty: base.empty,
    length: base.length,
    brokenAtIdx: base.brokenAtIdx,
    signedCount,
    verifiedSigCount,
    invalidSigAtIdx,
  };
}

export interface SignedAuditProofBundle {
  v: 1;
  ownerLabel: string;
  exportedAt: number;
  entries: AuditChainEntry[];
}

export function buildSignedAuditProof(
  chain: AuditChainEntry[] | undefined,
  ownerLabel = 'Scholar'
): string {
  const bundle: SignedAuditProofBundle = {
    v: 1,
    ownerLabel: ownerLabel.slice(0, 60) || 'Scholar',
    exportedAt: nowMs(),
    entries: Array.isArray(chain) ? chain.slice(-100) : [],
  };
  return JSON.stringify(bundle, null, 2);
}

export async function verifySignedAuditProof(rawJson: string): Promise<{
  ok: boolean;
  ownerLabel?: string;
  length: number;
  verifiedSigCount: number;
  signedCount: number;
  reason: string;
}> {
  try {
    const parsed = JSON.parse(rawJson.trim()) as Partial<SignedAuditProofBundle>;
    if (!parsed || !Array.isArray(parsed.entries)) {
      return { ok: false, length: 0, verifiedSigCount: 0, signedCount: 0, reason: 'Invalid proof JSON format.' };
    }
    if (parsed.entries.length === 0) {
      return {
        ok: false,
        ownerLabel: parsed.ownerLabel,
        length: 0,
        verifiedSigCount: 0,
        signedCount: 0,
        reason: 'Empty proof (0 audit entries).',
      };
    }
    const res = await verifyAuditChainFull(parsed.entries);
    if (!res.hashValid) {
      return {
        ok: false,
        ownerLabel: parsed.ownerLabel,
        length: res.length,
        verifiedSigCount: res.verifiedSigCount,
        signedCount: res.signedCount,
        reason: `Hash chain broken at entry #${res.brokenAtIdx}.`,
      };
    }
    if (res.invalidSigAtIdx !== null) {
      return {
        ok: false,
        ownerLabel: parsed.ownerLabel,
        length: res.length,
        verifiedSigCount: res.verifiedSigCount,
        signedCount: res.signedCount,
        reason: `Cryptographic signature mismatch at entry #${res.invalidSigAtIdx}.`,
      };
    }
    if (res.signedCount === 0) {
      return {
        ok: false,
        ownerLabel: parsed.ownerLabel,
        length: res.length,
        verifiedSigCount: 0,
        signedCount: 0,
        reason: 'Hash chain is continuous, but no entries carry a cryptographic signature.',
      };
    }
    return {
      ok: true,
      ownerLabel: parsed.ownerLabel || 'Scholar',
      length: res.length,
      verifiedSigCount: res.verifiedSigCount,
      signedCount: res.signedCount,
      reason: `Verified ${res.verifiedSigCount}/${res.length} signed events (${parsed.entries.find((e) => e.alg)?.alg || 'WebCrypto'}).`,
    };
  } catch {
    return { ok: false, length: 0, verifiedSigCount: 0, signedCount: 0, reason: 'Could not parse JSON proof.' };
  }
}

export interface TimeInterval {
  startMin: number;
  endMin: number;
  label?: string;
}

/**
 * Computes exact overlapping free-time windows between two study partner schedules.
 */
export function intersectFreeIntervals(
  mine: TimeInterval[],
  partner: TimeInterval[],
  minSlotMinutes = 25
): TimeInterval[] {
  const out: TimeInterval[] = [];
  const cleanA = [...mine].filter((x) => x.endMin > x.startMin).sort((a, b) => a.startMin - b.startMin);
  const cleanB = [...partner].filter((x) => x.endMin > x.startMin).sort((a, b) => a.startMin - b.startMin);

  let i = 0;
  let j = 0;
  while (i < cleanA.length && j < cleanB.length) {
    const start = Math.max(cleanA[i].startMin, cleanB[j].startMin);
    const end = Math.min(cleanA[i].endMin, cleanB[j].endMin);
    if (end - start >= minSlotMinutes) {
      out.push({ startMin: start, endMin: end });
    }
    if (cleanA[i].endMin < cleanB[j].endMin) i++;
    else j++;
  }
  return out;
}

function fmtIcsUtc(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

function escapeIcsText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/**
 * Generates an RFC-5545 .ics calendar file from scheduled Tantra Nous blocks.
 */
export function buildIcsCalendar(
  db: WorklogDB,
  plan: PlanConfig,
  startDateKey: string,
  daysCount = 7
): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tantra Nous//Study Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (let offset = 0; offset < daysCount; offset++) {
    const dk = addDays(startDateKey, offset);
    const day = db.days?.[dk];
    if (!day) continue;
    const blocks = (day[day.track || 'home'] || []).filter(
      (b) => b.status !== 'unscheduled' && b.cat !== 'adaptive_buffer'
    );
    const baseDate = parseDateKey(dk);
    for (const b of blocks) {
      const startDt = new Date(
        baseDate.getFullYear(),
        baseDate.getMonth(),
        baseDate.getDate(),
        Math.floor(b.start / 60),
        b.start % 60
      );
      const endDt = new Date(
        baseDate.getFullYear(),
        baseDate.getMonth(),
        baseDate.getDate(),
        Math.floor(b.end / 60),
        b.end % 60
      );
      const catLabel = plan.categories[b.cat]?.label || b.cat;
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${b.id}@tantranous.local`);
      lines.push(`DTSTAMP:${fmtIcsUtc(nowDate())}`);
      lines.push(`DTSTART:${fmtIcsUtc(startDt)}`);
      lines.push(`DTEND:${fmtIcsUtc(endDt)}`);
      lines.push(`SUMMARY:${escapeIcsText(b.title)}`);
      lines.push(`DESCRIPTION:${escapeIcsText(`${catLabel} (${b.end - b.start}m) · Status: ${b.status}`)}`);
      lines.push('END:VEVENT');
    }
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export interface GraphNode {
  id: string;
  code: string;
  title: string;
  subject: UnifiedUnit['subject'];
  done: boolean;
  col: number;
  row: number;
  onCriticalPath: boolean;
}

export interface GraphEdge {
  from: string;
  to: string;
  onCriticalPath: boolean;
}

/**
 * Builds a sequential syllabus study-order chain per subject and highlights
 * the longest remaining effort sequence (not an authoritative prerequisite graph).
 */
export function buildSyllabusPrerequisiteGraph(
  units: UnifiedUnit[],
  theoryUnits: Record<string, boolean>,
  unitDone: Record<string, boolean>,
  subject: UnifiedUnit['subject']
): { nodes: GraphNode[]; edges: GraphEdge[]; criticalIds: string[] } {
  const normTarget = normalizeSubjectId(subject);
  const scoped = units.filter((u) => normalizeSubjectId(u.subject) === normTarget).slice(0, 12);
  if (scoped.length === 0) return { nodes: [], edges: [], criticalIds: [] };

  // Sequential study-order backbone + skip-ahead pacing links across syllabus order
  const rawEdges: Array<{ from: string; to: string }> = [];
  for (let i = 1; i < scoped.length; i++) {
    rawEdges.push({ from: scoped[i - 1].id, to: scoped[i].id });
    if (i >= 3 && i % 3 === 0) {
      rawEdges.push({ from: scoped[i - 2].id, to: scoped[i].id });
    }
  }

  const isDone = (u: UnifiedUnit) => Boolean(unitDone[u.id] || theoryUnits[u.id]);

  // Longest path by remaining effort minutes (Critical Path Method)
  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  for (const u of scoped) {
    dist.set(u.id, isDone(u) ? 0 : Math.max(30, u.allocMin || 60));
    prev.set(u.id, null);
  }
  for (const e of rawEdges) {
    const uTo = scoped.find((x) => x.id === e.to)!;
    const weightTo = isDone(uTo) ? 1 : Math.max(30, uTo.allocMin || 60);
    const cand = (dist.get(e.from) || 0) + weightTo;
    if (cand > (dist.get(e.to) || 0)) {
      dist.set(e.to, cand);
      prev.set(e.to, e.from);
    }
  }

  let endId = scoped[scoped.length - 1].id;
  let maxD = -1;
  for (const [id, d] of dist.entries()) {
    if (d > maxD) {
      maxD = d;
      endId = id;
    }
  }

  const criticalSet = new Set<string>();
  const criticalIds: string[] = [];
  let cur: string | null = endId;
  while (cur) {
    criticalSet.add(cur);
    criticalIds.unshift(cur);
    cur = prev.get(cur) || null;
  }

  const nodes: GraphNode[] = scoped.map((u, idx) => ({
    id: u.id,
    code: u.code,
    title: u.title,
    subject: u.subject,
    done: isDone(u),
    col: idx % 4,
    row: Math.floor(idx / 4),
    onCriticalPath: criticalSet.has(u.id),
  }));

  const edges: GraphEdge[] = rawEdges.map((e) => ({
    ...e,
    onCriticalPath: criticalSet.has(e.from) && criticalSet.has(e.to),
  }));

  return { nodes, edges, criticalIds };
}

export type EventLogCategory =
  | 'system'
  | 'planner'
  | 'tools'
  | 'room'
  | 'exam'
  | 'security';

export interface EventLogEntry {
  id: string;
  ts: number;
  category: EventLogCategory;
  message: string;
  detail?: string;
}

const EVENT_LOG_STORAGE_KEY = 'learnos_event_log_v1';
const EVENT_LOG_MAX_ENTRIES = 500;

function loadInitialEventLogEntries(): EventLogEntry[] {
  const parsed = readJSON<unknown>(EVENT_LOG_STORAGE_KEY, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(
      (e): e is EventLogEntry =>
        Boolean(e && typeof e === 'object' && typeof e.message === 'string' && typeof e.ts === 'number')
    )
    .slice(0, EVENT_LOG_MAX_ENTRIES);
}

let memoryEventEntries: EventLogEntry[] = loadInitialEventLogEntries();
const eventListeners = new Set<() => void>();

function saveEventEntries(entries: EventLogEntry[]) {
  writeJSON(EVENT_LOG_STORAGE_KEY, entries);
}

function notifyEventListeners() {
  for (const fn of eventListeners) {
    try {
      fn();
    } catch {
      // ignore subscriber errors
    }
  }
}

export function inferEventCategory(message: string): EventLogCategory {
  const lower = message.toLowerCase();
  if (/audit|tamper|signature|csp|schema|ban|moderator|host/i.test(lower)) return 'security';
  if (/room|peer|nostr|emote|nudge|webrtc|music/i.test(lower)) return 'room';
  if (/mock|paper|omr|fsrs|mistake|exam|quiz|practice/i.test(lower)) return 'exam';
  if (/wakeful|sleep|ambient|chime|binaural|formula|mind map|distraction|breath|mute/i.test(lower)) {
    return 'tools';
  }
  if (/block|pack|break|sprint|hardcore|schedule|day|xp|unlock|plan/i.test(lower)) {
    return 'planner';
  }
  return 'system';
}

export function pushEventLog(
  message: string,
  category?: EventLogCategory,
  detail?: string
): EventLogEntry {
  const entry: EventLogEntry = {
    id: `evt_${nowMs().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    ts: nowMs(),
    category: category || inferEventCategory(message),
    message: message.slice(0, 260),
    detail: detail ? detail.slice(0, 400) : undefined,
  };
  memoryEventEntries = [entry, ...memoryEventEntries].slice(0, EVENT_LOG_MAX_ENTRIES);
  saveEventEntries(memoryEventEntries);
  notifyEventListeners();
  return entry;
}

export function getEventLog(): EventLogEntry[] {
  return memoryEventEntries;
}

export function clearEventLog(): void {
  memoryEventEntries = [];
  saveEventEntries(memoryEventEntries);
  notifyEventListeners();
}

export function subscribeEventLog(listener: () => void): () => void {
  eventListeners.add(listener);
  return () => {
    eventListeners.delete(listener);
  };
}

export function formatEventLogText(entries: EventLogEntry[]): string {
  return entries
    .map((e) => {
      const time = new Date(e.ts).toISOString();
      return `[${time}] [${e.category.toUpperCase()}] ${e.message}${e.detail ? ` — ${e.detail}` : ''}`;
    })
    .join('\n');
}
