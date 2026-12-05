import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getRelaySockets, joinRoom, type Room } from 'trystero';
import type { PlanConfig, WorklogDB } from '../types.ts';
import type {
  LeaderboardPeerEntry,
  PeerLeaderboardController,
  RelaySocketStatus,
} from '../lib/controllerTypes.ts';
import {
  LEADERBOARD_APP_ID,
  type LocalStudyRoomDailyStats,
  type SignedLeaderboardPacket,
  buildSignedLeaderboardPacket,
  computeLocalLeaderboardBuckets,
  deriveLeaderboardRoomId,
  hasAnyLeaderboardSharing,
  isLeaderboardPeerAuthorized,
  isLeaderboardTrustedOnly,
  isNewerLeaderboardPacket,
  mergeLeaderboardPeers,
  normalizeLeaderboardGroupCode,
  sanitizeLeaderboardPrivacy,
  verifyLeaderboardPacket,
} from '../lib/leaderboard.ts';
import { readJSON, writeJSON } from '../lib/safeStorage.ts';
import type { StorageBackendMode } from '../lib/storageApi.ts';
import { getTodayKey, nowMs } from '../lib/time.ts';
import { getOrCreateSigningIdentity } from '../lib/trustAndGraph.ts';
import { loadRelayUrls } from './useBodyDoubling.ts';

const LB_IDB_NAME = 'tantra_leaderboard_idb_v1';
const LB_IDB_STORE = 'cache';
const LB_IDB_KEY = 'verified_peers_v1';
const LB_SEQ_KEY = 'learnos_lb_seq_v1';
const LB_ROOM_STATS_KEY = 'learnos_lb_room_stats_v1';

interface StoredPeerCacheEntry {
  packet: SignedLeaderboardPacket;
  roomIds?: string[];
}

async function openLeaderboardIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return null;
  return await new Promise((resolve) => {
    try {
      const req = indexedDB.open(LB_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(LB_IDB_STORE)) {
          db.createObjectStore(LB_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readPeersFromIdb(): Promise<StoredPeerCacheEntry[]> {
  const idb = await openLeaderboardIdb();
  if (!idb) return [];
  return await new Promise((resolve) => {
    try {
      const tx = idb.transaction(LB_IDB_STORE, 'readonly');
      const req = tx.objectStore(LB_IDB_STORE).get(LB_IDB_KEY);
      req.onsuccess = () => {
        idb.close();
        const raw = req.result;
        if (!Array.isArray(raw)) {
          resolve([]);
          return;
        }
        const entries: StoredPeerCacheEntry[] = [];
        for (const item of raw) {
          if (item && typeof item === 'object' && 'packet' in item && item.packet) {
            entries.push({
              packet: item.packet as SignedLeaderboardPacket,
              roomIds: Array.isArray(item.roomIds)
                ? item.roomIds.filter((r: unknown): r is string => typeof r === 'string')
                : undefined,
            });
          } else if (item && typeof item === 'object' && 'pubKey' in item) {
            // Legacy IDB packet without roomIds metadata (never auto-trusted unless in trustedPeerKeys)
            entries.push({ packet: item as SignedLeaderboardPacket });
          }
        }
        resolve(entries);
      };
      req.onerror = () => {
        idb.close();
        resolve([]);
      };
    } catch {
      idb.close();
      resolve([]);
    }
  });
}

async function writePeersToIdb(
  peers: SignedLeaderboardPacket[],
  roomTagsByPubKey: Record<string, string[]>
): Promise<void> {
  const idb = await openLeaderboardIdb();
  if (!idb) return;
  const payload: StoredPeerCacheEntry[] = peers.slice(0, 200).map((packet) => {
    const roomIds = roomTagsByPubKey[packet.pubKey];
    return roomIds && roomIds.length > 0 ? { packet, roomIds } : { packet };
  });
  await new Promise<void>((resolve) => {
    try {
      const tx = idb.transaction(LB_IDB_STORE, 'readwrite');
      tx.objectStore(LB_IDB_STORE).put(payload, LB_IDB_KEY);
      tx.oncomplete = () => {
        idb.close();
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        resolve();
      };
    } catch {
      idb.close();
      resolve();
    }
  });
}

function readNextSeq(): number {
  const prev = readJSON<number>(LB_SEQ_KEY, 0);
  const next = (Number.isInteger(prev) && prev > 0 ? prev : 0) + 1;
  writeJSON(LB_SEQ_KEY, next);
  return next;
}

function readRoomStats(): LocalStudyRoomDailyStats {
  const parsed = readJSON<LocalStudyRoomDailyStats | null>(LB_ROOM_STATS_KEY, null);
  if (parsed && parsed.byDay && typeof parsed.byDay === 'object') {
    return parsed;
  }
  return { byDay: {} };
}

function writeRoomStats(stats: LocalStudyRoomDailyStats): void {
  const keys = Object.keys(stats.byDay).sort().slice(-45);
  const pruned: Record<string, { min: number; messages: number }> = {};
  for (const k of keys) {
    pruned[k] = stats.byDay[k];
  }
  writeJSON(LB_ROOM_STATS_KEY, { byDay: pruned });
}

export interface UsePeerLeaderboardOptions {
  db: WorklogDB;
  plan: PlanConfig;
  storageMode: StorageBackendMode;
  studyRoomInRoom: boolean;
  studyRoomChatCount: number;
  displayNameFallback?: string;
}

export function usePeerLeaderboard(
  opts: UsePeerLeaderboardOptions
): PeerLeaderboardController {
  const { db, plan, storageMode, studyRoomInRoom, studyRoomChatCount, displayNameFallback } = opts;

  const [cachedPeers, setCachedPeers] = useState<SignedLeaderboardPacket[]>([]);
  const [selfPubKey, setSelfPubKey] = useState<string | null>(null);
  const [selfAlg, setSelfAlg] = useState<'Ed25519' | 'ECDSA-P256'>('Ed25519');
  const [activeGroupRoomId, setActiveGroupRoomId] = useState<string | null>(null);
  const [connectedPeerCount, setConnectedPeerCount] = useState(0);
  const [relayStatuses, setRelayStatuses] = useState<RelaySocketStatus[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [rejectedCount, setRejectedCount] = useState(0);
  const [roomStats, setRoomStats] = useState<LocalStudyRoomDailyStats>(() => readRoomStats());

  const roomRef = useRef<Room | null>(null);
  const sendPacketRef = useRef<((data: SignedLeaderboardPacket, targetPeerId?: string) => void) | null>(null);
  const requestSyncRef = useRef<((data: { ts: number }, targetPeerId?: string) => void) | null>(null);
  const cachedPeersRef = useRef<SignedLeaderboardPacket[]>([]);
  cachedPeersRef.current = cachedPeers;
  const peerRoomTagsRef = useRef<Record<string, string[]>>({});
  const selfPubKeyRef = useRef<string | null>(null);
  selfPubKeyRef.current = selfPubKey;
  const activeGroupRoomIdRef = useRef<string | null>(null);
  activeGroupRoomIdRef.current = activeGroupRoomId;

  const dbRef = useRef(db);
  dbRef.current = db;
  const planRef = useRef(plan);
  planRef.current = plan;
  const storageModeRef = useRef(storageMode);
  storageModeRef.current = storageMode;
  const roomStatsRef = useRef(roomStats);
  roomStatsRef.current = roomStats;
  const prevChatCountRef = useRef(studyRoomChatCount);

  const normalizedRoomCode = normalizeLeaderboardGroupCode(db.leaderboardRoomCode);
  const trustedPeerKeys = useMemo(
    () => (Array.isArray(db.trustedPeerKeys) ? db.trustedPeerKeys : []),
    [db.trustedPeerKeys]
  );
  const trustedKeysSig = JSON.stringify(trustedPeerKeys);
  const trustedOnly = isLeaderboardTrustedOnly(db);

  // Resolve cryptographic identity public key on mount
  useEffect(() => {
    let active = true;
    void getOrCreateSigningIdentity().then((id) => {
      if (!active || !id) return;
      setSelfPubKey(id.pubKeyB64);
      setSelfAlg(id.alg);
    });
    return () => {
      active = false;
    };
  }, []);

  // Derive SHA-256 private room ID from leaderboardRoomCode (never auto-join any public global room)
  useEffect(() => {
    let cancelled = false;
    if (!normalizedRoomCode) {
      setActiveGroupRoomId(null);
      return;
    }
    void deriveLeaderboardRoomId(normalizedRoomCode).then((derived) => {
      if (!cancelled) setActiveGroupRoomId(derived);
    });
    return () => {
      cancelled = true;
    };
  }, [normalizedRoomCode]);

  // Passively accumulate local Study Room time & chat message count (never uploaded unless opt-in toggled on)
  useEffect(() => {
    if (!studyRoomInRoom) return;
    const timer = window.setInterval(() => {
      const todayKey = getTodayKey();
      setRoomStats((prev) => {
        const cur = prev.byDay[todayKey] || { min: 0, messages: 0 };
        const next: LocalStudyRoomDailyStats = {
          byDay: {
            ...prev.byDay,
            [todayKey]: { min: cur.min + 1, messages: cur.messages },
          },
        };
        writeRoomStats(next);
        return next;
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [studyRoomInRoom]);

  useEffect(() => {
    const prevCount = prevChatCountRef.current;
    prevChatCountRef.current = studyRoomChatCount;
    if (!studyRoomInRoom) return;
    const delta = studyRoomChatCount - prevCount;
    if (delta > 0 && delta <= 20) {
      const todayKey = getTodayKey();
      setRoomStats((prev) => {
        const cur = prev.byDay[todayKey] || { min: 0, messages: 0 };
        const next: LocalStudyRoomDailyStats = {
          byDay: {
            ...prev.byDay,
            [todayKey]: { min: cur.min, messages: cur.messages + delta },
          },
        };
        writeRoomStats(next);
        return next;
      });
    }
  }, [studyRoomInRoom, studyRoomChatCount]);

  // Load authorized offline cache (IndexedDB + SQLite server endpoint if available)
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const curDb = dbRef.current;
      const curTrustedKeys = Array.isArray(curDb.trustedPeerKeys) ? curDb.trustedPeerKeys : [];
      const curTrustedOnly = isLeaderboardTrustedOnly(curDb);
      const curRoomId = activeGroupRoomIdRef.current;

      const idbEntries = await readPeersFromIdb();
      const verifiedIdb: SignedLeaderboardPacket[] = [];
      for (const entry of idbEntries) {
        const check = await verifyLeaderboardPacket(entry.packet);
        if (!check.valid || !check.packet) continue;
        if (entry.roomIds && entry.roomIds.length > 0) {
          peerRoomTagsRef.current[check.packet.pubKey] = Array.from(
            new Set([...(peerRoomTagsRef.current[check.packet.pubKey] || []), ...entry.roomIds])
          ).slice(-12);
        }
        const authorized = isLeaderboardPeerAuthorized({
          pubKey: check.packet.pubKey,
          selfPubKey: selfPubKeyRef.current,
          trustedPeerKeys: curTrustedKeys,
          leaderboardTrustedOnly: curTrustedOnly,
          activeRoomId: curRoomId,
          packetRoomIds: peerRoomTagsRef.current[check.packet.pubKey],
        });
        if (authorized) {
          verifiedIdb.push(check.packet);
        }
      }

      if (!cancelled) {
        setCachedPeers((prev) => {
          const filteredPrev = prev.filter((p) =>
            isLeaderboardPeerAuthorized({
              pubKey: p.pubKey,
              selfPubKey: selfPubKeyRef.current,
              trustedPeerKeys: curTrustedKeys,
              leaderboardTrustedOnly: curTrustedOnly,
              activeRoomId: curRoomId,
              packetRoomIds: peerRoomTagsRef.current[p.pubKey],
            })
          );
          return mergeLeaderboardPeers(filteredPrev, verifiedIdb);
        });
      }

      if (storageMode === 'server') {
        try {
          const res = await fetch('/api/leaderboard/peers', { cache: 'no-store' });
          if (res.ok) {
            const payload = (await res.json()) as { peers?: SignedLeaderboardPacket[] };
            const verifiedSrv: SignedLeaderboardPacket[] = [];
            for (const cand of payload.peers || []) {
              const check = await verifyLeaderboardPacket(cand);
              if (!check.valid || !check.packet) continue;
              const authorized = isLeaderboardPeerAuthorized({
                pubKey: check.packet.pubKey,
                selfPubKey: selfPubKeyRef.current,
                trustedPeerKeys: curTrustedKeys,
                leaderboardTrustedOnly: curTrustedOnly,
                activeRoomId: curRoomId,
                packetRoomIds: peerRoomTagsRef.current[check.packet.pubKey],
              });
              if (authorized) {
                verifiedSrv.push(check.packet);
              }
            }
            if (!cancelled && verifiedSrv.length > 0) {
              setCachedPeers((prev) => {
                const merged = mergeLeaderboardPeers(prev, verifiedSrv);
                void writePeersToIdb(merged, peerRoomTagsRef.current);
                return merged;
              });
            }
          }
        } catch {
          // Offline mode stays functional via IndexedDB
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeGroupRoomId, storageMode, trustedKeysSig, trustedOnly]);

  const acceptIncomingPacket = useCallback(
    async (
      raw: unknown,
      acceptOpts?: { fromPrivateRoomId?: string | null }
    ): Promise<{ ok: boolean; error?: string }> => {
      const check = await verifyLeaderboardPacket(raw);
      if (!check.valid || !check.packet) {
        setRejectedCount((c) => c + 1);
        return { ok: false, error: check.reason || 'Invalid signature or metrics.' };
      }
      const pkt = check.packet;

      const curDb = dbRef.current;
      const curTrustedKeys = Array.isArray(curDb.trustedPeerKeys) ? curDb.trustedPeerKeys : [];
      const curTrustedOnly = isLeaderboardTrustedOnly(curDb);
      const curActiveRoomId = activeGroupRoomIdRef.current;
      const fromActivePrivateRoom = Boolean(
        acceptOpts?.fromPrivateRoomId &&
          curActiveRoomId &&
          acceptOpts.fromPrivateRoomId === curActiveRoomId
      );

      const authorized = isLeaderboardPeerAuthorized({
        pubKey: pkt.pubKey,
        selfPubKey: selfPubKeyRef.current,
        trustedPeerKeys: curTrustedKeys,
        leaderboardTrustedOnly: curTrustedOnly,
        activeRoomId: curActiveRoomId,
        packetRoomIds: peerRoomTagsRef.current[pkt.pubKey],
        fromActivePrivateRoom,
      });

      if (!authorized) {
        setRejectedCount((c) => c + 1);
        return {
          ok: false,
          error: 'Peer is not in your trusted allowlist or active private group.',
        };
      }

      const existing = cachedPeersRef.current.find((p) => p.pubKey === pkt.pubKey);
      if (!isNewerLeaderboardPacket(pkt, existing)) {
        return { ok: false, error: 'Packet sequence is older than cached peer state.' };
      }

      if (fromActivePrivateRoom && curActiveRoomId) {
        peerRoomTagsRef.current[pkt.pubKey] = Array.from(
          new Set([...(peerRoomTagsRef.current[pkt.pubKey] || []), curActiveRoomId])
        ).slice(-12);
      }

      const nextList = mergeLeaderboardPeers(cachedPeersRef.current, [pkt]);
      setCachedPeers(nextList);
      setLastSyncedAt(nowMs());
      void writePeersToIdb(nextList, peerRoomTagsRef.current);

      if (storageModeRef.current === 'server') {
        try {
          await fetch('/api/leaderboard/peers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(pkt),
          });
        } catch {
          // Ignore server persist hiccup while offline
        }
      }
      return { ok: true };
    },
    []
  );

  const signAndPublishIfOptedIn = useCallback(
    async (targetPeerId?: string) => {
      const curActiveRoomId = activeGroupRoomIdRef.current;
      const curRoomCode = normalizeLeaderboardGroupCode(dbRef.current.leaderboardRoomCode);
      // Never broadcast lbPkt unless user has joined a private Group Code room
      if (!curActiveRoomId || !curRoomCode || !sendPacketRef.current) return;

      const privacy = sanitizeLeaderboardPrivacy(dbRef.current.leaderboardPrivacy);
      if (!hasAnyLeaderboardSharing(privacy)) return;

      const pkt = await buildSignedLeaderboardPacket({
        db: dbRef.current,
        plan: planRef.current,
        seq: readNextSeq(),
        fallbackDisplayName: displayNameFallback,
        roomStats: roomStatsRef.current,
      });
      if (!pkt) return;

      peerRoomTagsRef.current[pkt.pubKey] = Array.from(
        new Set([...(peerRoomTagsRef.current[pkt.pubKey] || []), curActiveRoomId])
      ).slice(-12);

      const merged = mergeLeaderboardPeers(cachedPeersRef.current, [pkt]);
      setCachedPeers(merged);
      void writePeersToIdb(merged, peerRoomTagsRef.current);

      if (storageModeRef.current === 'server') {
        try {
          await fetch('/api/leaderboard/peers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(pkt),
          });
        } catch {
          // Offline-safe
        }
      }

      if (sendPacketRef.current) {
        try {
          sendPacketRef.current(pkt, targetPeerId);
        } catch {
          // Ignore transient RTC send errors
        }
      }
    },
    [displayNameFallback]
  );

  // Join Trystero WebRTC mesh ONLY when a private Group Code SHA-256 room ID is configured
  useEffect(() => {
    if (!activeGroupRoomId) {
      setConnectedPeerCount(0);
      setRelayStatuses([]);
      return;
    }
    if (typeof window === 'undefined' || typeof RTCPeerConnection === 'undefined') return;
    let disposed = false;
    let room: Room | null = null;
    try {
      room = joinRoom(
        {
          appId: LEADERBOARD_APP_ID,
          relayConfig: {
            urls: loadRelayUrls(),
            redundancy: 5,
            warnOnRelayFailure: false,
          },
        },
        activeGroupRoomId
      );
    } catch {
      return;
    }
    roomRef.current = room;

    const packetAction = room.makeAction<SignedLeaderboardPacket>('lbPkt');
    const syncReqAction = room.makeAction<{ ts: number }>('lbReq');

    sendPacketRef.current = (data, targetPeerId) => {
      void packetAction.send(data, targetPeerId ? { target: targetPeerId } : undefined).catch(() => {});
    };
    requestSyncRef.current = (data, targetPeerId) => {
      void syncReqAction.send(data, targetPeerId ? { target: targetPeerId } : undefined).catch(() => {});
    };

    const unsubPacket = packetAction.onMessage((data) => {
      if (disposed) return;
      void acceptIncomingPacket(data, { fromPrivateRoomId: activeGroupRoomId });
    });

    const unsubSyncReq = syncReqAction.onMessage((_data, ctx) => {
      if (disposed) return;
      const peerId = ctx.peerId;
      const curDb = dbRef.current;
      const curTrustedKeys = Array.isArray(curDb.trustedPeerKeys) ? curDb.trustedPeerKeys : [];
      const curTrustedOnly = isLeaderboardTrustedOnly(curDb);
      // Share only packets authorized for this private group + self if opted-in
      for (const pkt of cachedPeersRef.current.slice(0, 40)) {
        const okToRelay = isLeaderboardPeerAuthorized({
          pubKey: pkt.pubKey,
          selfPubKey: selfPubKeyRef.current,
          trustedPeerKeys: curTrustedKeys,
          leaderboardTrustedOnly: curTrustedOnly,
          activeRoomId: activeGroupRoomId,
          packetRoomIds: peerRoomTagsRef.current[pkt.pubKey],
        });
        if (!okToRelay) continue;
        try {
          void packetAction.send(pkt, { target: peerId }).catch(() => {});
        } catch {
          // ignore
        }
      }
      void signAndPublishIfOptedIn(peerId);
    });

    const unsubJoin = room.onPeerJoin((ctx) => {
      if (disposed) return;
      const peerId = ctx.peerId;
      setConnectedPeerCount(Object.keys(room?.getPeers() || {}).length);
      try {
        void syncReqAction.send({ ts: nowMs() }, { target: peerId }).catch(() => {});
      } catch {
        // ignore
      }
      void signAndPublishIfOptedIn(peerId);
    });

    const unsubLeave = room.onPeerLeave(() => {
      if (disposed) return;
      setConnectedPeerCount(Object.keys(room?.getPeers() || {}).length);
    });

    const relayTimer = window.setInterval(() => {
      if (disposed) return;
      try {
        const sockets = getRelaySockets();
        const statuses: RelaySocketStatus[] = Object.entries(sockets).map(([url, ws]) => {
          const rs = (ws as WebSocket | undefined)?.readyState ?? 3;
          const label =
            rs === 0 ? 'connecting' : rs === 1 ? 'open' : rs === 2 ? 'closing' : 'closed';
          return { url, readyState: rs, label };
        });
        setRelayStatuses(statuses);
        setConnectedPeerCount(Object.keys(room?.getPeers() || {}).length);
      } catch {
        // ignore
      }
    }, 3000);

    return () => {
      disposed = true;
      window.clearInterval(relayTimer);
      unsubPacket();
      unsubSyncReq();
      unsubJoin();
      unsubLeave();
      sendPacketRef.current = null;
      requestSyncRef.current = null;
      roomRef.current = null;
      setConnectedPeerCount(0);
      setRelayStatuses([]);
      try {
        void room?.leave();
      } catch {
        // ignore
      }
    };
  }, [acceptIncomingPacket, activeGroupRoomId, signAndPublishIfOptedIn]);

  // Re-publish inside active private room when opt-in privacy switches change
  const privacyKey = JSON.stringify(sanitizeLeaderboardPrivacy(db.leaderboardPrivacy));
  useEffect(() => {
    if (!activeGroupRoomId) return;
    const privacy = sanitizeLeaderboardPrivacy(dbRef.current.leaderboardPrivacy);
    if (!hasAnyLeaderboardSharing(privacy)) return;
    void signAndPublishIfOptedIn();
  }, [activeGroupRoomId, privacyKey, signAndPublishIfOptedIn]);

  const syncNow = useCallback(async () => {
    setSyncing(true);
    setLastError(null);
    try {
      await signAndPublishIfOptedIn();
      if (activeGroupRoomIdRef.current && requestSyncRef.current) {
        try {
          requestSyncRef.current({ ts: nowMs() });
        } catch {
          // ignore
        }
      }
      if (storageModeRef.current === 'server') {
        try {
          const res = await fetch('/api/leaderboard/peers', { cache: 'no-store' });
          if (res.ok) {
            const payload = (await res.json()) as { peers?: SignedLeaderboardPacket[] };
            const curDb = dbRef.current;
            const curTrustedKeys = Array.isArray(curDb.trustedPeerKeys)
              ? curDb.trustedPeerKeys
              : [];
            const curTrustedOnly = isLeaderboardTrustedOnly(curDb);
            const curRoomId = activeGroupRoomIdRef.current;
            const valid: SignedLeaderboardPacket[] = [];
            for (const cand of payload.peers || []) {
              const check = await verifyLeaderboardPacket(cand);
              if (!check.valid || !check.packet) continue;
              const authorized = isLeaderboardPeerAuthorized({
                pubKey: check.packet.pubKey,
                selfPubKey: selfPubKeyRef.current,
                trustedPeerKeys: curTrustedKeys,
                leaderboardTrustedOnly: curTrustedOnly,
                activeRoomId: curRoomId,
                packetRoomIds: peerRoomTagsRef.current[check.packet.pubKey],
              });
              if (authorized) valid.push(check.packet);
            }
            if (valid.length > 0) {
              setCachedPeers((prev) => {
                const merged = mergeLeaderboardPeers(prev, valid);
                void writePeersToIdb(merged, peerRoomTagsRef.current);
                return merged;
              });
            }
          }
        } catch {
          setLastError('Server sync unavailable; using offline peer cache.');
        }
      }
      setLastSyncedAt(nowMs());
    } finally {
      setSyncing(false);
    }
  }, [signAndPublishIfOptedIn]);

  const importPeerPacketJson = useCallback(
    async (raw: unknown): Promise<{ ok: boolean; error?: string }> => {
      if (Array.isArray(raw)) {
        let accepted = 0;
        let lastErr: string | undefined;
        for (const item of raw.slice(0, 100)) {
          const r = await acceptIncomingPacket(item);
          if (r.ok) accepted++;
          else lastErr = r.error;
        }
        return accepted > 0
          ? { ok: true }
          : { ok: false, error: lastErr || 'No valid authorized signed packets found in JSON array.' };
      }
      return await acceptIncomingPacket(raw);
    },
    [acceptIncomingPacket]
  );

  const exportMyPacketJson = useCallback(async (): Promise<string | null> => {
    const pkt = await buildSignedLeaderboardPacket({
      db: dbRef.current,
      plan: planRef.current,
      seq: readNextSeq(),
      fallbackDisplayName: displayNameFallback,
      roomStats: roomStatsRef.current,
    });
    return pkt ? JSON.stringify(pkt, null, 2) : null;
  }, [displayNameFallback]);

  const clearCachedPeers = useCallback(async () => {
    setCachedPeers([]);
    peerRoomTagsRef.current = {};
    await writePeersToIdb([], {});
  }, []);

  const entries: LeaderboardPeerEntry[] = useMemo(() => {
    const privacy = sanitizeLeaderboardPrivacy(db.leaderboardPrivacy);
    const localBuckets = computeLocalLeaderboardBuckets(db, plan, getTodayKey(), roomStats);
    const localName =
      (db.userProfile?.displayName || displayNameFallback || 'Scholar').trim().slice(0, 40) ||
      'Scholar';
    const localEntry: LeaderboardPeerEntry = {
      pubKey: selfPubKey || 'local-self',
      alg: selfAlg,
      seq: 0,
      issuedAt: nowMs(),
      displayName: localName,
      avatarDataUrl: db.userProfile?.avatarDataUrl,
      trackNote: db.userProfile?.targetTrackNote || db.academicProfile?.streamOrProgram,
      isSelf: true,
      verifiedSignature: Boolean(selfPubKey),
      privacy,
      buckets: localBuckets,
    };

    const peerRows: LeaderboardPeerEntry[] = cachedPeers
      .filter((p) => {
        if (selfPubKey && p.pubKey === selfPubKey) return false;
        return isLeaderboardPeerAuthorized({
          pubKey: p.pubKey,
          selfPubKey,
          trustedPeerKeys,
          leaderboardTrustedOnly: trustedOnly,
          activeRoomId: activeGroupRoomId,
          packetRoomIds: peerRoomTagsRef.current[p.pubKey],
        });
      })
      .map((p) => ({
        pubKey: p.pubKey,
        alg: p.alg,
        seq: p.seq,
        issuedAt: p.issuedAt,
        displayName: p.displayName,
        avatarDataUrl: p.avatarDataUrl,
        trackNote: p.trackNote,
        isSelf: false,
        verifiedSignature: true,
        privacy: p.privacy,
        buckets: p.buckets,
      }));

    return [localEntry, ...peerRows];
  }, [
    activeGroupRoomId,
    cachedPeers,
    db,
    displayNameFallback,
    plan,
    roomStats,
    selfAlg,
    selfPubKey,
    trustedOnly,
    trustedPeerKeys,
  ]);

  return {
    entries,
    selfPubKey,
    activeGroupRoomId,
    connectedPeerCount,
    relayStatuses,
    syncing,
    lastSyncedAt,
    lastError,
    rejectedCount,
    syncNow,
    importPeerPacketJson,
    exportMyPacketJson,
    clearCachedPeers,
  };
}
