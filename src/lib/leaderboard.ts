import type {
  LeaderboardPrivacyPrefs,
  PlanConfig,
  WorklogDB,
} from '../types.ts';
import { isSafeAvatarDataUrl } from './avatar.ts';
import { clamp } from './math.ts';
import { addDays, getTodayKey, nowMs as clockNowMs, parseDateKey } from './time.ts';
import { getOrCreateSigningIdentity } from './trustAndGraph.ts';
import { getBlockEffectiveSec, getBlockXpDelta, isPaperBlock } from './xp.ts';

export const LEADERBOARD_APP_ID = 'learnos-2-leaderboard-v1';
export const DEFAULT_LEADERBOARD_TRUSTED_ONLY = true;

export type LeaderboardTimeframe = 'day' | 'week' | 'month';
export type LeaderboardSortKey =
  | 'xpDelta'
  | 'studyMin'
  | 'exercises'
  | 'papers'
  | 'focusScore'
  | 'studyRoomMin';

export const DEFAULT_LEADERBOARD_PRIVACY: LeaderboardPrivacyPrefs = {
  shareStudyTime: false,
  shareExercises: false,
  sharePapersXp: false,
  shareInsights: false,
  shareStudyRoom: false,
};

export interface LeaderboardStatsBucket {
  studyMin: number | null;
  exercises: number | null;
  papers: number | null;
  xpDelta: number | null;
  focusScore: number | null;
  studyRoomMin: number | null;
  studyRoomMessages: number | null;
}

export interface LocalStudyRoomDailyStats {
  byDay: Record<string, { min: number; messages: number }>;
}

export interface SignedLeaderboardPacket {
  version: 1;
  pubKey: string;
  alg: 'Ed25519' | 'ECDSA-P256';
  seq: number;
  issuedAt: number;
  displayName: string;
  avatarDataUrl?: string;
  trackNote?: string;
  privacy: LeaderboardPrivacyPrefs;
  buckets: {
    day: LeaderboardStatsBucket;
    week: LeaderboardStatsBucket;
    month: LeaderboardStatsBucket;
  };
  sig: string;
}

export interface PacketVerifyResult {
  valid: boolean;
  reason?: string;
  packet?: SignedLeaderboardPacket;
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

export function isLeaderboardTrustedOnly(
  db?: Pick<WorklogDB, 'leaderboardTrustedOnly'> | null
): boolean {
  return db?.leaderboardTrustedOnly !== false;
}

export function normalizeLeaderboardGroupCode(raw?: string | null): string {
  return String(raw || '').trim().slice(0, 64);
}

export function normalizeTrustedPeerKeyInput(raw?: string | null): string {
  return String(raw || '').trim().slice(0, 512);
}

export async function deriveLeaderboardRoomId(
  groupCode?: string | null
): Promise<string | null> {
  const clean = normalizeLeaderboardGroupCode(groupCode);
  if (!clean) return null;
  const subtle = getSubtle();
  if (!subtle) return null;
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(clean));
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `tantra-lb-${hex.slice(0, 48)}`;
}

export function isTrustedPeerKey(
  pubKey: string,
  trustedKeys?: readonly string[] | null
): boolean {
  const cleanPub = String(pubKey || '').trim();
  if (!cleanPub || !Array.isArray(trustedKeys) || trustedKeys.length === 0) return false;
  const fp = shortKeyFingerprint(cleanPub);
  for (const rawEntry of trustedKeys) {
    if (typeof rawEntry !== 'string') continue;
    const entry = rawEntry.trim();
    if (!entry) continue;
    if (entry === cleanPub) return true;
    const normEntryFp = entry.replace(/\.\.\./g, '…');
    if (normEntryFp === fp) return true;
  }
  return false;
}

export function isLeaderboardPeerAuthorized(opts: {
  pubKey: string;
  selfPubKey?: string | null;
  trustedPeerKeys?: readonly string[] | null;
  leaderboardTrustedOnly?: boolean;
  activeRoomId?: string | null;
  packetRoomIds?: readonly string[] | null;
  fromActivePrivateRoom?: boolean;
}): boolean {
  if (opts.selfPubKey && opts.pubKey === opts.selfPubKey) return true;
  if (opts.leaderboardTrustedOnly === false) return true;
  if (isTrustedPeerKey(opts.pubKey, opts.trustedPeerKeys)) return true;
  if (opts.activeRoomId) {
    if (opts.fromActivePrivateRoom) return true;
    if (Array.isArray(opts.packetRoomIds) && opts.packetRoomIds.includes(opts.activeRoomId)) {
      return true;
    }
  }
  return false;
}

export function sanitizeLeaderboardPrivacy(
  raw?: Partial<LeaderboardPrivacyPrefs> | null
): LeaderboardPrivacyPrefs {
  return {
    shareStudyTime: Boolean(raw?.shareStudyTime),
    shareExercises: Boolean(raw?.shareExercises),
    sharePapersXp: Boolean(raw?.sharePapersXp),
    shareInsights: Boolean(raw?.shareInsights),
    shareStudyRoom: Boolean(raw?.shareStudyRoom),
  };
}

export function hasAnyLeaderboardSharing(privacy: LeaderboardPrivacyPrefs): boolean {
  return (
    privacy.shareStudyTime ||
    privacy.shareExercises ||
    privacy.sharePapersXp ||
    privacy.shareInsights ||
    privacy.shareStudyRoom
  );
}

function computeWindowBucket(
  db: WorklogDB,
  plan: PlanConfig,
  todayKey: string,
  windowDays: 1 | 7 | 30,
  privacy: LeaderboardPrivacyPrefs,
  roomStats?: LocalStudyRoomDailyStats
): LeaderboardStatsBucket {
  const minDayKey = addDays(todayKey, -(windowDays - 1));
  const minMs = parseDateKey(minDayKey).getTime();
  const maxMs = parseDateKey(addDays(todayKey, 1)).getTime();

  let studySec = 0;
  let exercises = 0;
  let papers = 0;
  let xpDelta = 0;
  let completedBlocks = 0;
  let totalScheduledActionable = 0;
  let honestBlocks = 0;

  for (const [dayKey, day] of Object.entries(db.days || {})) {
    if (!day || dayKey < minDayKey || dayKey > todayKey) continue;
    const modeMult =
      (day.intensity || db.intensity) === 'hard'
        ? 1.35
        : (day.intensity || db.intensity) === 'light'
          ? 0.85
          : 1;

    exercises += Math.max(0, Math.round(Number(day.questionsDone) || 0));
    papers += Math.max(0, Math.round(Number(day.extraFullPapers) || 0));

    const ps = day.paperSections;
    if (ps) {
      const partSum =
        Math.max(0, Math.round(Number(ps.mcq?.papers) || 0)) +
        Math.max(0, Math.round(Number(ps.structured?.papers) || 0)) +
        Math.max(0, Math.round(Number(ps.essay?.papers) || 0));
      papers += Math.floor(partSum / 3);
    }

    const blocks = [...(day.class || []), ...(day.home || [])];
    for (const b of blocks) {
      if (b.cat === 'adaptive_buffer' || b.cat === 'free_time') continue;
      const effSec = getBlockEffectiveSec(b);
      if (b.cat !== 'hobby') {
        studySec += effSec;
        totalScheduledActionable++;
      }

      const delta = getBlockXpDelta(b, db, plan);
      if (delta > 0) {
        xpDelta += Math.round(delta * modeMult);
      }

      if (b.status === 'completed') {
        if (b.cat === 'vtaper') {
          exercises += 1;
        } else if (b.cat !== 'hobby') {
          completedBlocks++;
          if (!b.paperGate?.skipped && !(b.retrievalCheck?.required && !b.retrievalCheck.verified)) {
            honestBlocks++;
          }
          if (isPaperBlock(b, plan)) {
            papers += 1;
          }
        }
      }
    }
  }

  // Recent timed Mock Exams, FSRS reviews, Paper Hub attempts, OMR attempts
  for (const res of db.mockExamResults || []) {
    if (res.takenAt >= minMs && res.takenAt < maxMs) {
      exercises += Math.max(0, Math.round(Number(res.total) || 0));
      xpDelta += Math.max(40, Math.round((Number(res.pct) || 0) * 2));
    }
  }

  for (const card of db.fsrsCards || []) {
    if (card.lastReviewedAt && card.lastReviewedAt >= minMs && card.lastReviewedAt < maxMs) {
      exercises += 1;
      xpDelta += 8;
    }
  }

  for (const pa of db.paperAttempts || []) {
    if (pa.takenAt >= minMs && pa.takenAt < maxMs) {
      papers += 1;
      xpDelta += 140;
    }
  }

  for (const oa of db.omrAttempts || []) {
    if (oa.takenAt >= minMs && oa.takenAt < maxMs) {
      papers += 1;
      xpDelta += 120;
    }
  }

  // Focus score: deterministic 0..100 score combining completion + retrieval honesty + confidence accuracy
  let focusScore = 0;
  if (totalScheduledActionable > 0 || completedBlocks > 0) {
    const completionPct =
      totalScheduledActionable > 0
        ? clamp((completedBlocks / totalScheduledActionable) * 100, 0, 100)
        : 100;
    const honestyPct =
      completedBlocks > 0 ? clamp((honestBlocks / completedBlocks) * 100, 0, 100) : 75;
    const confSamples = (db.confidenceSamples || []).filter(
      (s) => s.ts >= minMs && s.ts < maxMs
    );
    const accuracyPct =
      confSamples.length > 0
        ? (confSamples.filter((s) => s.correct).length / confSamples.length) * 100
        : honestyPct;
    focusScore = clamp(
      Math.round(completionPct * 0.5 + honestyPct * 0.3 + accuracyPct * 0.2),
      0,
      100
    );
  }

  // Study Room daily stats
  let roomMin = 0;
  let roomMessages = 0;
  if (roomStats?.byDay) {
    for (const [dk, entry] of Object.entries(roomStats.byDay)) {
      if (dk >= minDayKey && dk <= todayKey) {
        roomMin += Math.max(0, Number(entry?.min) || 0);
        roomMessages += Math.max(0, Number(entry?.messages) || 0);
      }
    }
  }

  const maxStudyMin = windowDays * 1440;
  const maxExercises = windowDays * 500;
  const maxPapers = windowDays * 25;
  const maxXp = windowDays * 25000;
  const maxRoomMin = windowDays * 1440;
  const maxRoomMsg = windowDays * 500;

  return {
    studyMin: privacy.shareStudyTime ? clamp(Math.round(studySec / 60), 0, maxStudyMin) : null,
    exercises: privacy.shareExercises ? clamp(Math.round(exercises), 0, maxExercises) : null,
    papers: privacy.sharePapersXp ? clamp(Math.round(papers), 0, maxPapers) : null,
    xpDelta: privacy.sharePapersXp ? clamp(Math.round(xpDelta), 0, maxXp) : null,
    focusScore: privacy.shareInsights ? clamp(Math.round(focusScore), 0, 100) : null,
    studyRoomMin: privacy.shareStudyRoom ? clamp(Math.round(roomMin), 0, maxRoomMin) : null,
    studyRoomMessages: privacy.shareStudyRoom
      ? clamp(Math.round(roomMessages), 0, maxRoomMsg)
      : null,
  };
}

export function computeLocalLeaderboardBuckets(
  db: WorklogDB,
  plan: PlanConfig,
  todayKey = getTodayKey(),
  roomStats?: LocalStudyRoomDailyStats
): SignedLeaderboardPacket['buckets'] {
  const privacy = sanitizeLeaderboardPrivacy(db.leaderboardPrivacy);
  const day = computeWindowBucket(db, plan, todayKey, 1, privacy, roomStats);
  const week = computeWindowBucket(db, plan, todayKey, 7, privacy, roomStats);
  const month = computeWindowBucket(db, plan, todayKey, 30, privacy, roomStats);

  // Enforce strict monotonicity across cumulative windows
  const monotonicClamp = (
    dVal: number | null,
    wVal: number | null,
    mVal: number | null
  ): [number | null, number | null, number | null] => {
    if (dVal === null || wVal === null || mVal === null) return [dVal, wVal, mVal];
    const wNext = Math.max(dVal, wVal);
    const mNext = Math.max(wNext, mVal);
    return [dVal, wNext, mNext];
  };

  const [dStudy, wStudy, mStudy] = monotonicClamp(day.studyMin, week.studyMin, month.studyMin);
  const [dEx, wEx, mEx] = monotonicClamp(day.exercises, week.exercises, month.exercises);
  const [dPap, wPap, mPap] = monotonicClamp(day.papers, week.papers, month.papers);
  const [dXp, wXp, mXp] = monotonicClamp(day.xpDelta, week.xpDelta, month.xpDelta);
  const [dRmMin, wRmMin, mRmMin] = monotonicClamp(
    day.studyRoomMin,
    week.studyRoomMin,
    month.studyRoomMin
  );
  const [dRmMsg, wRmMsg, mRmMsg] = monotonicClamp(
    day.studyRoomMessages,
    week.studyRoomMessages,
    month.studyRoomMessages
  );

  return {
    day: {
      ...day,
      studyMin: dStudy,
      exercises: dEx,
      papers: dPap,
      xpDelta: dXp,
      studyRoomMin: dRmMin,
      studyRoomMessages: dRmMsg,
    },
    week: {
      ...week,
      studyMin: wStudy,
      exercises: wEx,
      papers: wPap,
      xpDelta: wXp,
      studyRoomMin: wRmMin,
      studyRoomMessages: wRmMsg,
    },
    month: {
      ...month,
      studyMin: mStudy,
      exercises: mEx,
      papers: mPap,
      xpDelta: mXp,
      studyRoomMin: mRmMin,
      studyRoomMessages: mRmMsg,
    },
  };
}

export function canonicalLeaderboardPayload(
  packet: Omit<SignedLeaderboardPacket, 'sig'>
): string {
  const normBucket = (b: LeaderboardStatsBucket) => [
    b.studyMin,
    b.exercises,
    b.papers,
    b.xpDelta,
    b.focusScore,
    b.studyRoomMin,
    b.studyRoomMessages,
  ];
  return JSON.stringify([
    packet.version,
    packet.pubKey,
    packet.alg,
    packet.seq,
    packet.issuedAt,
    packet.displayName,
    packet.avatarDataUrl || '',
    packet.trackNote || '',
    [
      packet.privacy.shareStudyTime,
      packet.privacy.shareExercises,
      packet.privacy.sharePapersXp,
      packet.privacy.shareInsights,
      packet.privacy.shareStudyRoom,
    ],
    [
      normBucket(packet.buckets.day),
      normBucket(packet.buckets.week),
      normBucket(packet.buckets.month),
    ],
  ]);
}

export async function buildSignedLeaderboardPacket(opts: {
  db: WorklogDB;
  plan: PlanConfig;
  seq: number;
  todayKey?: string;
  issuedAt?: number;
  fallbackDisplayName?: string;
  roomStats?: LocalStudyRoomDailyStats;
}): Promise<SignedLeaderboardPacket | null> {
  const subtle = getSubtle();
  const identity = await getOrCreateSigningIdentity();
  if (!subtle || !identity) return null;

  const privacy = sanitizeLeaderboardPrivacy(opts.db.leaderboardPrivacy);
  const rawName =
    opts.db.userProfile?.displayName ||
    opts.fallbackDisplayName ||
    'Scholar';
  const displayName = rawName.trim().slice(0, 40) || 'Scholar';
  const avatarDataUrl = isSafeAvatarDataUrl(opts.db.userProfile?.avatarDataUrl)
    ? opts.db.userProfile!.avatarDataUrl.trim()
    : undefined;
  const trackNoteRaw =
    opts.db.userProfile?.targetTrackNote ||
    opts.db.academicProfile?.streamOrProgram ||
    undefined;
  const trackNote = trackNoteRaw ? trackNoteRaw.trim().slice(0, 80) || undefined : undefined;

  const unsigned: Omit<SignedLeaderboardPacket, 'sig'> = {
    version: 1,
    pubKey: identity.pubKeyB64,
    alg: identity.alg,
    seq: Math.max(1, Math.floor(opts.seq)),
    issuedAt: typeof opts.issuedAt === 'number' ? Math.round(opts.issuedAt) : clockNowMs(),
    displayName,
    ...(avatarDataUrl ? { avatarDataUrl } : {}),
    ...(trackNote ? { trackNote } : {}),
    privacy,
    buckets: computeLocalLeaderboardBuckets(
      opts.db,
      opts.plan,
      opts.todayKey || getTodayKey(),
      opts.roomStats
    ),
  };

  const payloadBytes = new TextEncoder().encode(canonicalLeaderboardPayload(unsigned));
  let sigBuf: ArrayBuffer;
  if (identity.alg === 'Ed25519') {
    const key = await subtle.importKey('jwk', identity.privateJwk, { name: 'Ed25519' }, false, ['sign']);
    sigBuf = await subtle.sign({ name: 'Ed25519' }, key, payloadBytes);
  } else {
    const key = await subtle.importKey(
      'jwk',
      identity.privateJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign']
    );
    sigBuf = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, payloadBytes);
  }

  return {
    ...unsigned,
    sig: bytesToB64(new Uint8Array(sigBuf)),
  };
}

function checkStatRange(
  enabled: boolean,
  val: unknown,
  max: number
): boolean {
  if (!enabled) return val === null;
  return (
    typeof val === 'number' &&
    Number.isInteger(val) &&
    val >= 0 &&
    val <= max
  );
}

export async function verifyLeaderboardPacket(
  raw: unknown,
  nowMs = clockNowMs()
): Promise<PacketVerifyResult> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, reason: 'Invalid packet object.' };
  }
  const p = raw as Partial<SignedLeaderboardPacket>;
  if (p.version !== 1) return { valid: false, reason: 'Unsupported packet version.' };
  if (p.alg !== 'Ed25519' && p.alg !== 'ECDSA-P256') {
    return { valid: false, reason: 'Unsupported signature algorithm.' };
  }
  if (typeof p.pubKey !== 'string' || p.pubKey.length < 24 || p.pubKey.length > 512) {
    return { valid: false, reason: 'Invalid public key.' };
  }
  if (typeof p.sig !== 'string' || p.sig.length < 24 || p.sig.length > 512) {
    return { valid: false, reason: 'Invalid signature.' };
  }
  if (typeof p.seq !== 'number' || !Number.isInteger(p.seq) || p.seq < 1) {
    return { valid: false, reason: 'Invalid sequence number.' };
  }
  if (typeof p.issuedAt !== 'number' || !Number.isFinite(p.issuedAt)) {
    return { valid: false, reason: 'Invalid timestamp.' };
  }
  if (p.issuedAt > nowMs + 5 * 60_000) {
    return { valid: false, reason: 'Packet timestamp is too far in the future.' };
  }
  if (p.issuedAt < nowMs - 180 * 86_400_000) {
    return { valid: false, reason: 'Packet timestamp is expired.' };
  }
  if (typeof p.displayName !== 'string' || !p.displayName.trim() || p.displayName.length > 40) {
    return { valid: false, reason: 'Invalid display name.' };
  }
  if (p.avatarDataUrl !== undefined && !isSafeAvatarDataUrl(p.avatarDataUrl)) {
    return { valid: false, reason: 'Unsafe or oversized avatar.' };
  }
  if (p.trackNote !== undefined && (typeof p.trackNote !== 'string' || p.trackNote.length > 80)) {
    return { valid: false, reason: 'Invalid track note.' };
  }
  if (!p.privacy || typeof p.privacy !== 'object') {
    return { valid: false, reason: 'Missing privacy flags.' };
  }
  const priv = p.privacy as LeaderboardPrivacyPrefs;
  for (const k of [
    'shareStudyTime',
    'shareExercises',
    'sharePapersXp',
    'shareInsights',
    'shareStudyRoom',
  ] as const) {
    if (typeof priv[k] !== 'boolean') {
      return { valid: false, reason: `Invalid privacy flag ${k}.` };
    }
  }
  if (!p.buckets || typeof p.buckets !== 'object') {
    return { valid: false, reason: 'Missing stat buckets.' };
  }

  const windows: Array<[LeaderboardTimeframe, number]> = [
    ['day', 1],
    ['week', 7],
    ['month', 30],
  ];
  for (const [tf, days] of windows) {
    const b = p.buckets[tf];
    if (!b || typeof b !== 'object') {
      return { valid: false, reason: `Missing ${tf} bucket.` };
    }
    if (!checkStatRange(priv.shareStudyTime, b.studyMin, days * 1440)) {
      return { valid: false, reason: `Implausible ${tf} studyMin.` };
    }
    if (!checkStatRange(priv.shareExercises, b.exercises, days * 500)) {
      return { valid: false, reason: `Implausible ${tf} exercises.` };
    }
    if (
      !checkStatRange(priv.sharePapersXp, b.papers, days * 25) ||
      !checkStatRange(priv.sharePapersXp, b.xpDelta, days * 25000)
    ) {
      return { valid: false, reason: `Implausible ${tf} papers or XP.` };
    }
    if (!checkStatRange(priv.shareInsights, b.focusScore, 100)) {
      return { valid: false, reason: `Implausible ${tf} focusScore.` };
    }
    if (
      !checkStatRange(priv.shareStudyRoom, b.studyRoomMin, days * 1440) ||
      !checkStatRange(priv.shareStudyRoom, b.studyRoomMessages, days * 500)
    ) {
      return { valid: false, reason: `Implausible ${tf} study room metrics.` };
    }
  }

  // Enforce monotonicity across cumulative buckets
  for (const field of [
    'studyMin',
    'exercises',
    'papers',
    'xpDelta',
    'studyRoomMin',
    'studyRoomMessages',
  ] as const) {
    const d = p.buckets.day[field];
    const w = p.buckets.week[field];
    const m = p.buckets.month[field];
    if (d !== null && w !== null && m !== null && (d > w || w > m)) {
      return { valid: false, reason: `Non-monotonic window totals for ${field}.` };
    }
  }

  const subtle = getSubtle();
  if (!subtle) {
    return { valid: false, reason: 'WebCrypto unavailable.' };
  }

  try {
    const { sig, ...unsigned } = p as SignedLeaderboardPacket;
    const spkiBuf = b64ToBytes(unsigned.pubKey);
    const sigBuf = b64ToBytes(sig);
    const payloadBytes = new TextEncoder().encode(canonicalLeaderboardPayload(unsigned));
    const keyParams =
      unsigned.alg === 'Ed25519'
        ? { name: 'Ed25519' }
        : { name: 'ECDSA', namedCurve: 'P-256' };
    const pubKey = await subtle.importKey(
      'spki',
      spkiBuf.buffer as ArrayBuffer,
      keyParams,
      false,
      ['verify']
    );
    const verifyParams =
      unsigned.alg === 'Ed25519'
        ? { name: 'Ed25519' }
        : { name: 'ECDSA', hash: 'SHA-256' };
    const verified = await subtle.verify(
      verifyParams,
      pubKey,
      sigBuf.buffer as ArrayBuffer,
      payloadBytes
    );
    if (!verified) {
      return { valid: false, reason: 'Signature verification failed.' };
    }
    return { valid: true, packet: p as SignedLeaderboardPacket };
  } catch {
    return { valid: false, reason: 'Malformed cryptographic key or signature.' };
  }
}

export function isNewerLeaderboardPacket(
  incoming: SignedLeaderboardPacket,
  existing?: SignedLeaderboardPacket | null
): boolean {
  if (!existing) return true;
  if (incoming.seq > existing.seq) return true;
  if (incoming.seq === existing.seq && incoming.issuedAt > existing.issuedAt) return true;
  return false;
}

export function mergeLeaderboardPeers(
  existing: SignedLeaderboardPacket[],
  incoming: SignedLeaderboardPacket[]
): SignedLeaderboardPacket[] {
  const byPubKey = new Map<string, SignedLeaderboardPacket>();
  for (const item of existing) {
    if (item?.pubKey) byPubKey.set(item.pubKey, item);
  }
  for (const cand of incoming) {
    if (!cand?.pubKey) continue;
    const prev = byPubKey.get(cand.pubKey);
    if (isNewerLeaderboardPacket(cand, prev)) {
      byPubKey.set(cand.pubKey, cand);
    }
  }
  return Array.from(byPubKey.values()).sort((a, b) => b.issuedAt - a.issuedAt);
}

export function shortKeyFingerprint(pubKeyB64: string): string {
  const clean = String(pubKeyB64 || '').replace(/[^A-Za-z0-9]/g, '');
  if (clean.length <= 10) return clean || 'peer';
  return `${clean.slice(0, 5)}…${clean.slice(-5)}`;
}
