import { useCallback, useEffect, useRef, useState } from 'react';
import {
  defaultRelayUrls,
  getRelaySockets,
  joinRoom,
  roles,
  scale,
  setRelayConnectivity,
  type MessageAction,
  type RequestAction,
  type RolesPluginApi,
  type RoomError,
  type RoomWithPlugins,
  type ScalePluginApi,
  type SharedState,
  type TopologySnapshot,
  type TurnServerConfig,
  type UserState,
} from 'trystero';
import { clamp } from '../lib/math.ts';
import { readJSON, writeJSON } from '../lib/safeStorage.ts';
import { getOrCreateSigningIdentity, pushEventLog, verifySignedAuditProof } from '../lib/trustAndGraph.ts';
import { CURATED_STUDY_MUSIC_TRACKS, parseYouTubeInput } from '../lib/youtube.ts';
import type {
  BodyDoublingController,
  BodyDoublingIceConfig,
  BodyDoublingMode,
  EmoteStyle,
  IncomingNudge,
  PeerAuditVerification,
  PendingReconnectRoom,
  RelaySocketStatus,
  RoomChatMessage,
  RoomEmoteBurst,
  RoomPeerInfo,
  SelfRoomIdentity,
  SyncedRoomTimer,
} from '../lib/controllerTypes.ts';

export type {
  BodyDoublingController,
  BodyDoublingIceConfig,
  BodyDoublingMode,
  EmoteStyle,
  IncomingNudge,
  PeerAuditVerification,
  PendingReconnectRoom,
  RelaySocketStatus,
  RoomChatMessage,
  RoomEmoteBurst,
  RoomPeerInfo,
  SelfRoomIdentity,
  SyncedRoomTimer,
};

interface UserPresence {
  name: string;
  mode: BodyDoublingMode;
  micEnabled: boolean;
  goal: string;
  subject: string;
  verifiedEvents: number;
  signingPubKey?: string;
}

interface SyncedYtTrack {
  input: string;
  title: string;
  senderName: string;
}

interface ChatWirePayload {
  id: string;
  senderName: string;
  text: string;
  ts: number;
}

interface EmoteWirePayload {
  emoji: string;
  senderName: string;
}

interface NudgeWirePayload {
  fromName: string;
  message: string;
  ts: number;
}

type StudyRoomPlugins = readonly [ReturnType<typeof roles>, ReturnType<typeof scale>];
type StudyRoomInstance = RoomWithPlugins<StudyRoomPlugins> & RolesPluginApi & ScalePluginApi;

const APP_ID = 'learnos-2-study-rooms';
const ICE_STORAGE_KEY = 'learnos_webrtc_ice_v1';
const RELAYS_STORAGE_KEY = 'learnos_trystero_relays_v1';
const NAME_STORAGE_KEY = 'learnos_study_room_name_v1';
const ACTIVE_ROOM_SESSION_KEY = 'learnos_bd_active_room_v1';
const EMOTE_STYLE_KEY = 'learnos_emote_style_v1';

export const FREE_PUBLIC_TURN_PRESET = {
  turnUrl:
    'turn:openrelay.metered.ca:80,turn:openrelay.metered.ca:443,turns:openrelay.metered.ca:443?transport=tcp',
  turnUser: 'openrelayproject',
  turnCred: 'openrelayproject',
} as const;

const DEFAULT_ICE_CONFIG: BodyDoublingIceConfig = {
  stunUrls:
    'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302,stun:stun2.l.google.com:19302,stun:stun.cloudflare.com:3478',
  turnUrl: FREE_PUBLIC_TURN_PRESET.turnUrl,
  turnUser: FREE_PUBLIC_TURN_PRESET.turnUser,
  turnCred: FREE_PUBLIC_TURN_PRESET.turnCred,
  iceTransportPolicy: 'all',
  turnDisabledByUser: false,
};

function loadDisplayName(): string {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(NAME_STORAGE_KEY) : null;
    if (saved && saved.trim()) return saved.trim().slice(0, 32);
  } catch {
    // ignore
  }
  return 'Scholar';
}

function loadEmoteStyle(): EmoteStyle {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(EMOTE_STYLE_KEY) : null;
    if (saved === 'float' || saved === 'burst' || saved === 'subtle' || saved === 'off') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'float';
}

function loadSavedSessionRoom(): PendingReconnectRoom | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(ACTIVE_ROOM_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingReconnectRoom>;
    if (typeof parsed.effectiveRoomId === 'string' && parsed.effectiveRoomId.trim()) {
      return {
        roomCode: String(parsed.roomCode || parsed.effectiveRoomId.split('~')[0] || ''),
        effectiveRoomId: parsed.effectiveRoomId.trim(),
        mode: parsed.mode === 'call' ? 'call' : 'silent',
        asHost: Boolean(parsed.asHost),
      };
    }
  } catch {
    // ignore
  }
  return null;
}

function saveSessionRoom(info: PendingReconnectRoom | null): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (!info) {
      sessionStorage.removeItem(ACTIVE_ROOM_SESSION_KEY);
    } else {
      sessionStorage.setItem(ACTIVE_ROOM_SESSION_KEY, JSON.stringify(info));
    }
  } catch {
    // ignore
  }
}

function loadIceConfig(): BodyDoublingIceConfig {
  const p = readJSON<Partial<BodyDoublingIceConfig> | null>(ICE_STORAGE_KEY, null);
  if (!p) return { ...DEFAULT_ICE_CONFIG };
  const disabledByUser = Boolean(p.turnDisabledByUser);
  const savedTurn = String(p.turnUrl || '').trim();
  const shouldAutofillFreeTurn = !savedTurn && !disabledByUser;
  return {
    stunUrls: String(p.stunUrls || DEFAULT_ICE_CONFIG.stunUrls),
    turnUrl: shouldAutofillFreeTurn ? FREE_PUBLIC_TURN_PRESET.turnUrl : savedTurn,
    turnUser: shouldAutofillFreeTurn
      ? FREE_PUBLIC_TURN_PRESET.turnUser
      : String(p.turnUser || ''),
    turnCred: shouldAutofillFreeTurn
      ? FREE_PUBLIC_TURN_PRESET.turnCred
      : String(p.turnCred || ''),
    iceTransportPolicy: p.iceTransportPolicy === 'relay' ? 'relay' : 'all',
    turnDisabledByUser: disabledByUser,
  };
}

export function loadRelayUrls(): string[] {
  const parsed = readJSON<unknown>(RELAYS_STORAGE_KEY, null);
  if (Array.isArray(parsed)) {
    const clean = parsed
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter((u) => u.startsWith('wss://') || u.startsWith('ws://'));
    if (clean.length > 0) return clean;
  }
  return [...defaultRelayUrls];
}

export function buildIceConfiguration(cfg: BodyDoublingIceConfig): {
  rtcConfig: RTCConfiguration;
  turnConfig: TurnServerConfig[];
} {
  const stunList = cfg.stunUrls
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.startsWith('stun:') || s.startsWith('stuns:'));

  const turnEntries = cfg.turnUrl
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.startsWith('turn:') || s.startsWith('turns:'));

  const username = cfg.turnUser.trim();
  const credential = cfg.turnCred.trim();
  const turnConfig: TurnServerConfig[] = turnEntries.map((url) => ({
    urls: url,
    ...(username ? { username } : {}),
    ...(credential ? { credential } : {}),
  }));

  const rtcConfig: RTCConfiguration = {
    iceServers: [
      {
        urls:
          stunList.length > 0
            ? stunList
            : ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'],
      },
      ...turnEntries.map((url) => ({
        urls: url,
        ...(username ? { username } : {}),
        ...(credential ? { credential } : {}),
      })),
    ],
    ...(cfg.iceTransportPolicy === 'relay' && turnEntries.length > 0
      ? { iceTransportPolicy: 'relay' as RTCIceTransportPolicy }
      : {}),
  };

  return { rtcConfig, turnConfig };
}

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function sanitizeRoomInput(raw?: string): string {
  let trimmed = (raw || '').trim();
  if (!trimmed) return makeRoomCode();
  const hashMatch = trimmed.match(/studyroom=([^&#\s]+)/i);
  if (hashMatch?.[1]) {
    try {
      trimmed = decodeURIComponent(hashMatch[1]).trim();
    } catch {
      trimmed = hashMatch[1].trim();
    }
  }
  // Support self-certifying Trystero roomIds like ABC123~userId (case-sensitive suffix!)
  const tildeIdx = trimmed.indexOf('~');
  if (tildeIdx > 0) {
    const base = trimmed
      .slice(0, tildeIdx)
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 16);
    const suffix = trimmed.slice(tildeIdx + 1).replace(/[^A-Za-z0-9_-]/g, '');
    if (base && suffix) return `${base}~${suffix}`;
  }
  const clean = trimmed
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
  return clean || makeRoomCode();
}

export function extractRoomCodeFromHash(): string {
  if (typeof window === 'undefined') return '';
  const hash = window.location.hash || '';
  const m = hash.match(/studyroom=([^&]+)/i);
  if (!m?.[1]) return '';
  try {
    return decodeURIComponent(m[1]).trim();
  } catch {
    return m[1].trim();
  }
}

function formatRoomError(err: RoomError): string {
  switch (err.code) {
    case 'decrypt-failed':
      return 'Passphrase mismatch with a peer in this room. Verify everyone typed the same room passphrase.';
    case 'banned':
      return err.reason ? `Room access denied: ${err.reason}` : 'You were removed from this study room by the host.';
    case 'room-full':
      return 'This study room reached its direct peer capacity.';
    case 'relay-failed':
      return 'Nostr signaling relay connection issue. Check Relays or your network connection.';
    case 'peer-connect-failed':
      return err.turnConfigured
        ? 'Direct WebRTC connection failed with a peer even with TURN configured.'
        : 'NAT traversal failed for a peer. Adding a TURN server in Relays/ICE can resolve strict firewalls.';
    default:
      return err.message || 'P2P room connection error.';
  }
}

function summarizeRelays(): RelaySocketStatus[] {
  try {
    const sockets = getRelaySockets();
    return Object.entries(sockets).map(([url, ws]) => {
      const rs = ws?.readyState ?? 3;
      const label: RelaySocketStatus['label'] =
        rs === 1 ? 'open' : rs === 0 ? 'connecting' : rs === 2 ? 'closing' : 'closed';
      return { url, readyState: rs, label };
    });
  } catch {
    return [];
  }
}

export function useBodyDoubling(): BodyDoublingController {
  const [myPeerId, setMyPeerId] = useState(
    () => `local_${Math.random().toString(36).slice(2, 8)}`
  );
  const [displayName, setDisplayNameState] = useState<string>(() => loadDisplayName());
  const [inRoom, setInRoom] = useState(false);
  const [joining, setJoining] = useState(false);
  const [roomCode, setRoomCode] = useState('');
  const [effectiveRoomId, setEffectiveRoomId] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [isHostIntent, setIsHostIntent] = useState(false);
  const [mode, setMode] = useState<BodyDoublingMode>('silent');
  const [selfInfo, setSelfInfo] = useState<SelfRoomIdentity | null>(null);
  const [studyGoal, setStudyGoal] = useState('');
  const [studySubject, setStudySubject] = useState('');

  // Local media state (strictly audio-only, never video)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(false);
  const [remoteMuted, setRemoteMuted] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [localAudioLevel, setLocalAudioLevel] = useState(0);
  const [pendingReconnectRoom, setPendingReconnectRoom] = useState<PendingReconnectRoom | null>(
    () => (extractRoomCodeFromHash() ? null : loadSavedSessionRoom())
  );
  const [emoteStyle, setEmoteStyleState] = useState<EmoteStyle>(() => loadEmoteStyle());

  // ICE & Nostr Relay Config + Diagnostics
  const [iceConfig, setIceConfigState] = useState<BodyDoublingIceConfig>(() => loadIceConfig());
  const [relayUrls, setRelayUrlsState] = useState<string[]>(() => loadRelayUrls());
  const [relayStatuses, setRelayStatuses] = useState<RelaySocketStatus[]>([]);
  const [topology, setTopology] = useState<TopologySnapshot | null>(null);
  const [iceDiagnostic, setIceDiagnostic] = useState<string>('Ready (Trystero Nostr WebRTC)');

  // Peers & Presence
  const [peers, setPeers] = useState<RoomPeerInfo[]>([]);
  const [hostTimerLocked, setHostTimerLocked] = useState(false);
  const [lastNudge, setLastNudge] = useState<IncomingNudge | null>(null);

  // Shared Study Room Features
  const [timer, setTimer] = useState<SyncedRoomTimer>({
    running: false,
    durationSec: 25 * 60,
    remainingSec: 25 * 60,
    updatedAt: Date.now(),
    label: 'Deep Focus Block',
  });
  const [ytTrack, setYtTrack] = useState<{ input: string; title: string }>(() => ({
    input: CURATED_STUDY_MUSIC_TRACKS[0].input,
    title: CURATED_STUDY_MUSIC_TRACKS[0].title,
  }));
  const [chatMessages, setChatMessages] = useState<RoomChatMessage[]>([]);
  const [emotes, setEmotes] = useState<RoomEmoteBurst[]>([]);

  // Trystero Room & Channel Refs
  const roomRef = useRef<StudyRoomInstance | null>(null);
  const timerStateRef = useRef<SharedState<SyncedRoomTimer> | null>(null);
  const ytStateRef = useRef<SharedState<SyncedYtTrack> | null>(null);
  const lockStateRef = useRef<SharedState<boolean> | null>(null);
  const presenceStateRef = useRef<UserState<UserPresence> | null>(null);
  const chatActionRef = useRef<MessageAction<ChatWirePayload> | null>(null);
  const emoteActionRef = useRef<MessageAction<EmoteWirePayload> | null>(null);
  const nudgeActionRef = useRef<MessageAction<NudgeWirePayload> | null>(null);
  const auditReqActionRef = useRef<RequestAction<{ requesterName: string }, string> | null>(null);
  const unsubsRef = useRef<Array<() => void>>([]);

  const peerStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const peerRttRef = useRef<Map<string, number>>(new Map());
  const peerAuditRef = useRef<Map<string, PeerAuditVerification>>(new Map());
  const auditProofSupplierRef = useRef<(() => string) | null>(null);
  const verifiedEventsCountRef = useRef<number>(0);
  const signingPubKeyRef = useRef<string | null>(null);

  const localStreamRef = useRef<MediaStream | null>(null);
  const modeRef = useRef<BodyDoublingMode>(mode);
  modeRef.current = mode;
  const micEnabledRef = useRef(micEnabled);
  micEnabledRef.current = micEnabled;
  const displayNameRef = useRef(displayName);
  displayNameRef.current = displayName;
  const studyGoalRef = useRef(studyGoal);
  studyGoalRef.current = studyGoal;
  const studySubjectRef = useRef(studySubject);
  studySubjectRef.current = studySubject;
  const timerRef = useRef(timer);
  timerRef.current = timer;
  const hostTimerLockedRef = useRef(hostTimerLocked);
  hostTimerLockedRef.current = hostTimerLocked;
  const selfInfoRef = useRef(selfInfo);
  selfInfoRef.current = selfInfo;
  const iceConfigRef = useRef(iceConfig);
  iceConfigRef.current = iceConfig;
  const relayUrlsRef = useRef(relayUrls);
  relayUrlsRef.current = relayUrls;

  const setDisplayName = useCallback((name: string) => {
    const clean = name.slice(0, 32);
    setDisplayNameState(clean);
    displayNameRef.current = clean;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(NAME_STORAGE_KEY, clean);
      }
    } catch {
      // ignore
    }
    const ps = presenceStateRef.current;
    if (ps) {
      void ps
        .set((prev) => ({
          ...prev,
          name: clean.trim() || 'Scholar',
        }))
        .catch((err) => {
          pushEventLog(`Presence name sync failed: ${err instanceof Error ? err.message : String(err)}`, 'room');
        });
    }
  }, []);

  const setDefaultProfileName = useCallback(
    (name: string) => {
      const trimmed = name.trim().slice(0, 32);
      if (!trimmed) return;
      if (!displayNameRef.current.trim() || displayNameRef.current.trim() === 'Scholar') {
        setDisplayName(trimmed);
      }
    },
    [setDisplayName]
  );

  const setEmoteStyle = useCallback((style: EmoteStyle) => {
    setEmoteStyleState(style);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(EMOTE_STYLE_KEY, style);
      }
    } catch {
      // ignore
    }
  }, []);

  const setIceConfig = useCallback((patch: Partial<BodyDoublingIceConfig>) => {
    setIceConfigState((prev) => {
      const next = { ...prev, ...patch };
      iceConfigRef.current = next;
      writeJSON(ICE_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const setRelayUrls = useCallback((urls: string[]) => {
    const clean = urls
      .map((u) => u.trim())
      .filter((u) => u.startsWith('wss://') || u.startsWith('ws://'));
    const next = clean.length > 0 ? clean : [...defaultRelayUrls];
    setRelayUrlsState(next);
    relayUrlsRef.current = next;
    writeJSON(RELAYS_STORAGE_KEY, next);
  }, []);

  const resetRelayUrls = useCallback(() => {
    setRelayUrls([...defaultRelayUrls]);
  }, [setRelayUrls]);

  const pushEmoteLocal = useCallback((emoji: string, senderName: string) => {
    if (emoteStyle === 'off') return;
    const id = `em_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const leftPct = 12 + Math.floor(Math.random() * 76);
    setEmotes((prev) => [...prev.slice(-14), { id, emoji, senderName, leftPct }]);
    window.setTimeout(() => {
      setEmotes((prev) => prev.filter((e) => e.id !== id));
    }, 2400);
  }, [emoteStyle]);

  const rebuildPeersSnapshot = useCallback(() => {
    const room = roomRef.current;
    if (!room) {
      setPeers([]);
      return;
    }
    const rawPeers = room.getPeers();
    const rawUsers = room.getUsers();
    const allPresence = presenceStateRef.current?.getAll() || {};
    const list: RoomPeerInfo[] = Object.entries(rawPeers).map(([peerId, info]) => {
      const userId = info.userId;
      const presence = allPresence[userId];
      const stream = peerStreamsRef.current.get(peerId) || null;
      const pc = info.connection;
      const rolesList =
        info.roles && info.roles.length > 0
          ? info.roles
          : rawUsers[userId]?.roles || [];
      const hasAudio = Boolean(stream && stream.getAudioTracks().length > 0);
      return {
        peerId,
        userId,
        name: (presence?.name || 'Study Partner').slice(0, 40),
        connectionState: pc?.connectionState || (info.direct ? 'connecting' : 'connected'),
        iceConnectionState: pc?.iceConnectionState,
        iceGatheringState: pc?.iceGatheringState,
        mode: presence?.mode === 'call' || hasAudio ? 'call' : 'silent',
        micEnabled: presence?.micEnabled ?? true,
        goal: presence?.goal || '',
        subject: presence?.subject || '',
        verifiedEvents: Number(presence?.verifiedEvents) || 0,
        roles: [...rolesList],
        direct: info.direct,
        hops: info.hops,
        rttMs: peerRttRef.current.get(peerId) ?? null,
        hasAudio,
        hasVideo: false,
        remoteStream: stream,
        signingPubKey:
          typeof presence?.signingPubKey === 'string' && presence.signingPubKey.trim()
            ? presence.signingPubKey.trim()
            : undefined,
        auditVerification: peerAuditRef.current.get(peerId) || { status: 'idle' },
      };
    });
    setPeers(list);

    try {
      const snap = room.getTopology();
      setTopology(snap);
      const openRelays = summarizeRelays().filter((r) => r.label === 'open').length;
      setIceDiagnostic(
        `Nostr relays: ${openRelays} open · Direct: ${snap.directPeerIds.length} · Mesh: ${snap.roomPeerIds.length} · Sent: ${snap.stats.messagesSent}`
      );
    } catch {
      // ignore if room is closing
    }
  }, []);

  const syncLocalPresence = useCallback(
    (patch?: Partial<UserPresence>) => {
      const ps = presenceStateRef.current;
      if (!ps) return;
      const next: UserPresence = {
        name: (displayNameRef.current || 'Scholar').trim().slice(0, 32) || 'Scholar',
        mode: modeRef.current,
        micEnabled: micEnabledRef.current,
        goal: studyGoalRef.current.slice(0, 120),
        subject: studySubjectRef.current.slice(0, 40),
        verifiedEvents: verifiedEventsCountRef.current,
        ...(signingPubKeyRef.current ? { signingPubKey: signingPubKeyRef.current } : {}),
        ...patch,
      };
      void ps.set(next).catch((err) => {
        pushEventLog(`Presence sync rejected: ${err instanceof Error ? err.message : String(err)}`, 'room');
      });
    },
    []
  );

  useEffect(() => {
    let active = true;
    void getOrCreateSigningIdentity().then((id) => {
      if (!active || !id) return;
      signingPubKeyRef.current = id.pubKeyB64;
      if (presenceStateRef.current) {
        syncLocalPresence({ signingPubKey: id.pubKeyB64 });
      }
    });
    return () => {
      active = false;
    };
  }, [syncLocalPresence]);

  const updateMyPresence = useCallback(
    (patch: { goal?: string; subject?: string; verifiedEvents?: number }) => {
      if (patch.goal !== undefined) {
        const g = patch.goal.slice(0, 120);
        setStudyGoal(g);
        studyGoalRef.current = g;
      }
      if (patch.subject !== undefined) {
        const s = patch.subject.slice(0, 40);
        setStudySubject(s);
        studySubjectRef.current = s;
      }
      if (patch.verifiedEvents !== undefined) {
        verifiedEventsCountRef.current = patch.verifiedEvents;
      }
      syncLocalPresence(patch);
    },
    [syncLocalPresence]
  );

  const stopLocalMedia = useCallback(() => {
    const room = roomRef.current;
    if (localStreamRef.current) {
      if (room) {
        try {
          room.removeStream(localStreamRef.current);
        } catch {
          // ignore
        }
      }
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setMediaError(null);
  }, []);

  const switchRoomMode = useCallback(
    async (nextMode: BodyDoublingMode) => {
      setMediaError(null);
      if (nextMode === 'silent') {
        setMode('silent');
        modeRef.current = 'silent';
        stopLocalMedia();
        syncLocalPresence({ mode: 'silent', micEnabled: false });
        return;
      }

      try {
        // Strictly audio-only study calls — never request video
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        if (localStreamRef.current) {
          stopLocalMedia();
        }
        localStreamRef.current = audioOnly;
        setLocalStream(audioOnly);
        setMicEnabled(true);
        micEnabledRef.current = true;
        setCamEnabled(false);
        setMode('call');
        modeRef.current = 'call';
        if (roomRef.current) {
          await roomRef.current.addStream(audioOnly, { metadata: { kind: 'audio-study' } });
        }
        syncLocalPresence({ mode: 'call', micEnabled: true });
      } catch (err) {
        setMode('silent');
        modeRef.current = 'silent';
        setCamEnabled(false);
        setMediaError(
          err instanceof Error
            ? `Microphone unavailable (${err.message}). Staying in Silent Co-Study mode.`
            : 'Microphone access denied. Staying in Silent Co-Study mode.'
        );
        syncLocalPresence({ mode: 'silent', micEnabled: false });
      }
    },
    [stopLocalMedia, syncLocalPresence]
  );

  const toggleMic = useCallback(() => {
    if (!localStreamRef.current) return;
    const next = !micEnabledRef.current;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setMicEnabled(next);
    micEnabledRef.current = next;
    syncLocalPresence({ micEnabled: next });
  }, [syncLocalPresence]);

  // Camera stays permanently disabled — audio-only study rooms
  const toggleCam = useCallback(() => {
    setCamEnabled(false);
  }, []);

  const teardownRoom = useCallback(async () => {
    unsubsRef.current.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore
      }
    });
    unsubsRef.current = [];
    stopLocalMedia();

    const room = roomRef.current;
    roomRef.current = null;
    timerStateRef.current = null;
    ytStateRef.current = null;
    lockStateRef.current = null;
    presenceStateRef.current = null;
    chatActionRef.current = null;
    emoteActionRef.current = null;
    nudgeActionRef.current = null;
    auditReqActionRef.current = null;
    peerStreamsRef.current.clear();
    peerRttRef.current.clear();
    peerAuditRef.current.clear();

    if (room) {
      try {
        await room.leave();
      } catch {
        // ignore
      }
    }
  }, [stopLocalMedia]);

  const leaveRoom = useCallback(() => {
    void teardownRoom();
    saveSessionRoom(null);
    setPendingReconnectRoom(null);
    setInRoom(false);
    setJoining(false);
    setRoomCode('');
    setEffectiveRoomId('');
    setSelfInfo(null);
    setPeers([]);
    setTopology(null);
    setHostTimerLocked(false);
    setLastNudge(null);
    setRoomError(null);
    setTimer((t) => ({ ...t, running: false }));
    setIceDiagnostic('Disconnected');
    pushEventLog('Left Study Room.', 'room');
  }, [teardownRoom]);

  const createOrJoinRoom = useCallback(
    async (
      customCode?: string,
      preferredMode: BodyDoublingMode = 'silent',
      options?: { password?: string; asHost?: boolean }
    ) => {
      setJoining(true);
      setRoomError(null);
      setMediaError(null);
      await teardownRoom();

      const targetRoomId = sanitizeRoomInput(customCode);
      const isSelfCertRoom = targetRoomId.includes('~');
      const requestedHost = options?.asHost !== undefined ? options.asHost : isHostIntent;
      const useSelfAsAdmin = Boolean(requestedHost && !isSelfCertRoom);
      const pw = (options?.password ?? roomPassword).trim();
      const { rtcConfig, turnConfig } = buildIceConfiguration(iceConfigRef.current);

      try {
        setRelayConnectivity('online');
      } catch {
        // ignore
      }

      try {
        const room = joinRoom(
          {
            appId: APP_ID,
            ...(pw ? { password: pw } : {}),
            identity: 'local',
            trickleIce: true,
            rtcConfig,
            ...(turnConfig.length > 0 ? { turnConfig } : {}),
            relayConfig: {
              urls: relayUrlsRef.current,
              redundancy: 5,
              warnOnRelayFailure: false,
            },
            use: [
              roles(useSelfAsAdmin ? { selfAsAdmin: true } : {}),
              scale({ maxDirectPeers: 8 }),
            ],
          },
          targetRoomId
        ) as StudyRoomInstance;

        roomRef.current = room;
        const baseFallback = targetRoomId.split('~')[0] || targetRoomId;
        setRoomCode(baseFallback);
        setEffectiveRoomId(targetRoomId);
        setInRoom(true);
        setIceDiagnostic('Connecting to Nostr signaling relays…');

        // Replicated shared states
        const timerState = room.makeState<SyncedRoomTimer>(
          'timer',
          {
            running: false,
            durationSec: 25 * 60,
            remainingSec: 25 * 60,
            updatedAt: Date.now(),
            label: 'Deep Focus Block',
          },
          {
            roles: '*',
            validate: (_next, ctx) => !hostTimerLockedRef.current || ctx.roles.includes('admin'),
          }
        );
        const ytState = room.makeState<SyncedYtTrack>(
          'yt',
          {
            input: CURATED_STUDY_MUSIC_TRACKS[0].input,
            title: CURATED_STUDY_MUSIC_TRACKS[0].title,
            senderName: 'System',
          },
          { roles: '*' }
        );
        const lockState = room.makeState<boolean>('lock', false, {
          roles: 'admin',
        });
        const presenceState = room.makeUserState<UserPresence>(
          'presence',
          {
            name: (displayNameRef.current || 'Scholar').trim() || 'Scholar',
            mode: preferredMode,
            micEnabled: preferredMode === 'call',
            goal: studyGoalRef.current,
            subject: studySubjectRef.current,
            verifiedEvents: verifiedEventsCountRef.current,
            ...(signingPubKeyRef.current ? { signingPubKey: signingPubKeyRef.current } : {}),
          },
          { roles: '*' }
        );

        // NOTE: Trystero makeAction expects undefined (open to all) or explicit role names; '*' is treated literally!
        const chatAction = room.makeAction<ChatWirePayload>('chat');
        const emoteAction = room.makeAction<EmoteWirePayload>('emote');
        const nudgeAction = room.makeAction<NudgeWirePayload>('nudge');
        const auditReqAction = room.makeAction<{ requesterName: string }, string>('audit_req', {
          kind: 'request',
        });

        timerStateRef.current = timerState;
        ytStateRef.current = ytState;
        lockStateRef.current = lockState;
        presenceStateRef.current = presenceState;
        chatActionRef.current = chatAction;
        emoteActionRef.current = emoteAction;
        nudgeActionRef.current = nudgeAction;
        auditReqActionRef.current = auditReqAction;

        const unsubs: Array<() => void> = [];

        unsubs.push(
          room.onError((err) => {
            const msg = formatRoomError(err);
            setRoomError(msg);
            pushEventLog(msg, 'room');
            if (err.code === 'banned') {
              saveSessionRoom(null);
            }
          })
        );

        unsubs.push(
          room.onPeerJoin(() => {
            rebuildPeersSnapshot();
          })
        );

        unsubs.push(
          room.onPeerLeave(({ peerId }) => {
            peerStreamsRef.current.delete(peerId);
            peerRttRef.current.delete(peerId);
            peerAuditRef.current.delete(peerId);
            rebuildPeersSnapshot();
          })
        );

        unsubs.push(
          room.onUserJoin(() => {
            rebuildPeersSnapshot();
          }),
          room.onUserLeave(() => {
            rebuildPeersSnapshot();
          }),
          room.onRoleChange((ctx) => {
            if (ctx.local) {
              setSelfInfo((prev) =>
                prev
                  ? {
                      ...prev,
                      roles: [...ctx.roles],
                      isAdmin: ctx.roles.includes('admin'),
                    }
                  : prev
              );
            }
            rebuildPeersSnapshot();
          })
        );

        unsubs.push(
          room.onPeerStream((stream, ctx) => {
            // Audio-only: keep audio tracks only, discard any video tracks
            const audioTracks = stream.getAudioTracks();
            const audioOnlyStream = audioTracks.length > 0 ? new MediaStream(audioTracks) : null;
            if (audioOnlyStream) {
              peerStreamsRef.current.set(ctx.peerId, audioOnlyStream);
            } else {
              peerStreamsRef.current.delete(ctx.peerId);
            }
            rebuildPeersSnapshot();
          })
        );

        unsubs.push(
          timerState.onChange(
            (val) => {
              if (!val) return;
              const now = Date.now();
              const elapsedWhileRunning = val.running
                ? Math.max(0, Math.floor((now - (Number(val.updatedAt) || now)) / 1000))
                : 0;
              const durationSec = clamp(Number(val.durationSec) || 1500, 60, 10800);
              const rawRem = clamp(Number(val.remainingSec) || 0, 0, 10800);
              const syncedRem = Math.max(0, rawRem - elapsedWhileRunning);
              setTimer({
                running: Boolean(val.running && syncedRem > 0),
                durationSec,
                remainingSec: syncedRem,
                updatedAt: now,
                label: String(val.label || 'Deep Focus Block').slice(0, 80),
                startClock: typeof val.startClock === 'string' ? val.startClock.slice(0, 16) : undefined,
                endClock: typeof val.endClock === 'string' ? val.endClock.slice(0, 16) : undefined,
                timeFrameLabel:
                  typeof val.timeFrameLabel === 'string'
                    ? val.timeFrameLabel.slice(0, 48)
                    : undefined,
              });
            },
            { replay: true }
          )
        );

        unsubs.push(
          ytState.onChange(
            (val) => {
              if (!val || typeof val.input !== 'string') return;
              const parsed = parseYouTubeInput(val.input);
              if (parsed) {
                setYtTrack({
                  input: val.input,
                  title: String(val.title || parsed.displayLabel).slice(0, 100),
                });
              }
            },
            { replay: true }
          )
        );

        unsubs.push(
          lockState.onChange(
            (locked) => {
              const b = Boolean(locked);
              hostTimerLockedRef.current = b;
              setHostTimerLocked(b);
            },
            { replay: true }
          )
        );

        unsubs.push(
          presenceState.onChange(() => {
            rebuildPeersSnapshot();
          }, { replay: true })
        );

        unsubs.push(
          chatAction.onMessage((payload, ctx) => {
            if (!payload || typeof payload.text !== 'string') return;
            const cleanText = payload.text.trim().slice(0, 400);
            if (!cleanText) return;
            const msgId = String(payload.id || `cm_${Date.now()}_${ctx.peerId}`);
            setChatMessages((prev) => {
              if (prev.some((c) => c.id === msgId)) return prev;
              return [
                ...prev.slice(-79),
                {
                  id: msgId,
                  senderId: ctx.peerId,
                  senderUserId: ctx.userId,
                  senderName: String(payload.senderName || 'Partner').slice(0, 40),
                  text: cleanText,
                  ts: Number(payload.ts) || Date.now(),
                },
              ];
            });
          })
        );

        unsubs.push(
          emoteAction.onMessage((payload) => {
            if (!payload || typeof payload.emoji !== 'string') return;
            pushEmoteLocal(
              String(payload.emoji).slice(0, 8),
              String(payload.senderName || 'Partner').slice(0, 40)
            );
          })
        );

        unsubs.push(
          nudgeAction.onMessage((payload, ctx) => {
            if (!payload || typeof payload.message !== 'string') return;
            setLastNudge({
              id: `nd_${Date.now()}_${ctx.peerId}`,
              fromPeerId: ctx.peerId,
              fromName: String(payload.fromName || 'Partner').slice(0, 40),
              message: String(payload.message).slice(0, 140),
              ts: Number(payload.ts) || Date.now(),
            });
          })
        );

        unsubs.push(
          auditReqAction.onRequest(() => {
            if (auditProofSupplierRef.current) {
              return auditProofSupplierRef.current();
            }
            return JSON.stringify({ error: 'No audit log available' });
          })
        );

        unsubsRef.current = unsubs;

        await room.ready;
        if (roomRef.current !== room) return;

        const self = await room.getSelf();
        setMyPeerId(self.peerId);
        setRoomCode(self.baseRoomId);
        setEffectiveRoomId(self.roomId);
        const identityObj: SelfRoomIdentity = {
          peerId: self.peerId,
          userId: self.userId,
          isAdmin: self.isAdmin,
          roles: [...self.roles],
          roomId: self.roomId,
          baseRoomId: self.baseRoomId,
        };
        setSelfInfo(identityObj);
        selfInfoRef.current = identityObj;

        if (preferredMode === 'call') {
          await switchRoomMode('call');
        } else {
          setMode('silent');
          modeRef.current = 'silent';
          syncLocalPresence({ mode: 'silent', micEnabled: false });
        }

        setRelayStatuses(summarizeRelays());
        rebuildPeersSnapshot();
        setPendingReconnectRoom(null);
        saveSessionRoom({
          roomCode: self.baseRoomId,
          effectiveRoomId: self.roomId,
          mode: preferredMode,
          asHost: useSelfAsAdmin,
        });
        pushEventLog(`Joined Study Room ${self.baseRoomId} (${preferredMode}).`, 'room');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not join P2P study room.';
        setRoomError(msg);
        pushEventLog(msg, 'room');
        setInRoom(false);
      } finally {
        setJoining(false);
      }
    },
    [
      isHostIntent,
      pushEmoteLocal,
      rebuildPeersSnapshot,
      roomPassword,
      switchRoomMode,
      syncLocalPresence,
      teardownRoom,
    ]
  );

  // Live relay health + RTT ping + Trystero mesh topology polling while inside a room
  useEffect(() => {
    if (!inRoom) {
      setRelayStatuses(summarizeRelays());
      return;
    }
    const id = window.setInterval(() => {
      setRelayStatuses(summarizeRelays());
      const room = roomRef.current;
      if (!room) return;
      const peerMap = room.getPeers();
      Object.entries(peerMap).forEach(([pid, info]) => {
        if (!info.direct) return;
        void room
          .ping(pid)
          .then((ms) => {
            if (Number.isFinite(ms)) {
              peerRttRef.current.set(pid, Math.round(ms));
            }
          })
          .catch(() => {});
      });
      rebuildPeersSnapshot();
    }, 2500);
    return () => window.clearInterval(id);
  }, [inRoom, rebuildPeersSnapshot]);

  // Shared Timer countdown
  useEffect(() => {
    if (!inRoom || !timer.running) return;
    const id = window.setInterval(() => {
      setTimer((prev) => {
        if (!prev.running) return prev;
        if (prev.remainingSec <= 1) {
          return { ...prev, running: false, remainingSec: 0, updatedAt: Date.now() };
        }
        return { ...prev, remainingSec: prev.remainingSec - 1, updatedAt: Date.now() };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [inRoom, timer.running]);

  // Local Microphone Web Audio AnalyserNode speaking level meter
  useEffect(() => {
    if (!localStream || !micEnabled) {
      setLocalAudioLevel(0);
      return;
    }
    const tracks = localStream.getAudioTracks();
    if (tracks.length === 0) {
      setLocalAudioLevel(0);
      return;
    }
    let rafId = 0;
    let ctx: AudioContext | null = null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(new MediaStream(tracks));
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.65;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let lastPush = 0;
      const sample = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length / 128;
        const norm = clamp(avg, 0, 1);
        const now = performance.now();
        if (now - lastPush > 75) {
          lastPush = now;
          setLocalAudioLevel(norm > 0.04 ? norm : 0);
        }
        rafId = window.requestAnimationFrame(sample);
      };
      rafId = window.requestAnimationFrame(sample);
    } catch {
      setLocalAudioLevel(0);
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
      setLocalAudioLevel(0);
    };
  }, [localStream, micEnabled]);

  const updateSyncedTimer = useCallback((patch: Partial<SyncedRoomTimer>) => {
    const isSelfAdmin = Boolean(
      selfInfoRef.current?.isAdmin || selfInfoRef.current?.roles.includes('admin')
    );
    if (hostTimerLockedRef.current && !isSelfAdmin) {
      setRoomError('Timer is locked by the room host.');
      return;
    }
    setTimer((prev) => {
      const next: SyncedRoomTimer = {
        ...prev,
        ...patch,
        updatedAt: Date.now(),
      };
      if (timerStateRef.current) {
        void timerStateRef.current.set(next).catch((err) => {
          const msg = err instanceof Error ? err.message : 'Shared timer sync rejected.';
          setRoomError(msg);
          pushEventLog(msg, 'room');
        });
      }
      return next;
    });
  }, []);

  const toggleHostTimerLock = useCallback(async () => {
    const ls = lockStateRef.current;
    if (!ls) return;
    const isSelfAdmin = Boolean(
      selfInfoRef.current?.isAdmin || selfInfoRef.current?.roles.includes('admin')
    );
    if (!isSelfAdmin) {
      setRoomError('Only the room host can toggle timer lock.');
      return;
    }
    const next = !hostTimerLockedRef.current;
    try {
      await ls.set(next);
      hostTimerLockedRef.current = next;
      setHostTimerLocked(next);
      pushEventLog(next ? 'Host locked the shared study timer.' : 'Host unlocked the shared study timer.', 'room');
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Only the room host can toggle timer lock.');
    }
  }, []);

  const shareYouTubeTrack = useCallback((input: string, title?: string) => {
    const parsed = parseYouTubeInput(input);
    if (!parsed) return false;
    const cleanTitle = (title || parsed.displayLabel).trim().slice(0, 100);
    setYtTrack({ input, title: cleanTitle });
    if (ytStateRef.current) {
      void ytStateRef.current
        .set({
          input,
          title: cleanTitle,
          senderName: displayNameRef.current || 'Partner',
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : 'Could not sync music track to room.';
          setRoomError(msg);
          pushEventLog(msg, 'room');
        });
    }
    return true;
  }, []);

  const sendEmote = useCallback(
    (emoji: string) => {
      const senderName = (displayNameRef.current || 'Scholar').trim() || 'Scholar';
      pushEmoteLocal(emoji, senderName);
      if (emoteActionRef.current) {
        void emoteActionRef.current.send({ emoji, senderName }).catch((err) => {
          const msg = err instanceof Error ? err.message : 'Failed to broadcast emote.';
          pushEventLog(msg, 'room');
        });
      }
    },
    [pushEmoteLocal]
  );

  const sendChat = useCallback(
    (text: string) => {
      const clean = text.trim().slice(0, 400);
      if (!clean) return;
      const senderName = (displayNameRef.current || 'Scholar').trim() || 'Scholar';
      const msg: RoomChatMessage = {
        id: `cm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        senderId: selfInfoRef.current?.peerId || myPeerId,
        senderUserId: selfInfoRef.current?.userId,
        senderName,
        text: clean,
        ts: Date.now(),
      };
      setChatMessages((prev) => [...prev.slice(-79), msg]);
      if (chatActionRef.current) {
        void chatActionRef.current
          .send({
            id: msg.id,
            senderName: msg.senderName,
            text: msg.text,
            ts: msg.ts,
          })
          .catch((err) => {
            const errMsg = err instanceof Error ? err.message : 'Room chat delivery failed.';
            setRoomError(errMsg);
            pushEventLog(errMsg, 'room');
          });
      }
    },
    [myPeerId]
  );

  const nudgePeer = useCallback(
    async (peerId: string, message = 'Quick focus check — staying locked in!') => {
      if (!nudgeActionRef.current) return false;
      try {
        await nudgeActionRef.current.send(
          {
            fromName: (displayNameRef.current || 'Partner').trim() || 'Partner',
            message: message.slice(0, 140),
            ts: Date.now(),
          },
          { target: peerId }
        );
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not send focus nudge.';
        setRoomError(msg);
        pushEventLog(msg, 'room');
        return false;
      }
    },
    []
  );

  const rejoinSavedRoom = useCallback(async () => {
    const saved = pendingReconnectRoom || loadSavedSessionRoom();
    if (!saved) return;
    setPendingReconnectRoom(null);
    await createOrJoinRoom(saved.effectiveRoomId, saved.mode, { asHost: saved.asHost });
  }, [createOrJoinRoom, pendingReconnectRoom]);

  const dismissPendingReconnect = useCallback(() => {
    setPendingReconnectRoom(null);
    saveSessionRoom(null);
  }, []);

  const dismissNudge = useCallback(() => {
    setLastNudge(null);
  }, []);

  const setAuditProofSupplier = useCallback((fn: (() => string) | null) => {
    auditProofSupplierRef.current = fn;
  }, []);

  const verifyPeerLiveAudit = useCallback(
    async (peerId: string) => {
      const req = auditReqActionRef.current;
      if (!req) return;
      peerAuditRef.current.set(peerId, { status: 'verifying' });
      rebuildPeersSnapshot();
      try {
        const rawProof = await req.request(
          { requesterName: displayNameRef.current || 'Scholar' },
          { target: peerId, timeoutMs: 8000 }
        );
        const verdict = await verifySignedAuditProof(rawProof);
        peerAuditRef.current.set(peerId, {
          status: verdict.ok ? 'verified' : 'failed',
          ownerLabel: verdict.ownerLabel,
          reason: verdict.reason,
          verifiedCount: verdict.length,
          checkedAt: Date.now(),
        });
      } catch (err) {
        peerAuditRef.current.set(peerId, {
          status: 'failed',
          reason: err instanceof Error ? err.message : 'Verification request timed out.',
          checkedAt: Date.now(),
        });
      }
      rebuildPeersSnapshot();
    },
    [rebuildPeersSnapshot]
  );

  // Strictly max 1 Host per room — co-host promotion is disabled by design.
  const grantModerator = useCallback(async (_userId: string) => {
    setRoomError('Only 1 host is allowed per study room.');
  }, []);

  const revokeModerator = useCallback(async (_userId: string) => {}, []);

  const banPeer = useCallback(
    async (userId: string) => {
      const room = roomRef.current;
      if (!room) return;
      try {
        await room.ban(userId, { reason: 'Removed by study room host' });
        rebuildPeersSnapshot();
      } catch (err) {
        setRoomError(err instanceof Error ? err.message : 'Only the room host can ban peers.');
      }
    },
    [rebuildPeersSnapshot]
  );

  const clearRoomError = useCallback(() => setRoomError(null), []);

  useEffect(() => {
    return () => {
      void teardownRoom();
    };
  }, [teardownRoom]);

  return {
    myPeerId,
    displayName,
    setDisplayName,
    setDefaultProfileName,
    inRoom,
    joining,
    roomCode,
    effectiveRoomId,
    roomPassword,
    setRoomPassword,
    isHostIntent,
    setIsHostIntent,
    selfInfo,
    studyGoal,
    studySubject,
    updateMyPresence,
    mode,
    localStream,
    localAudioLevel,
    micEnabled,
    camEnabled,
    remoteMuted,
    setRemoteMuted,
    mediaError,
    roomError,
    clearRoomError,
    pendingReconnectRoom,
    rejoinSavedRoom,
    dismissPendingReconnect,
    iceConfig,
    setIceConfig,
    relayUrls,
    setRelayUrls,
    resetRelayUrls,
    defaultRelayUrls,
    relayStatuses,
    topology,
    iceDiagnostic,
    peers,
    hostTimerLocked,
    toggleHostTimerLock,
    lastNudge,
    dismissNudge,
    timer,
    ytTrack,
    chatMessages,
    emotes,
    emoteStyle,
    setEmoteStyle,
    createOrJoinRoom,
    leaveRoom,
    switchRoomMode,
    toggleMic,
    toggleCam,
    updateSyncedTimer,
    shareYouTubeTrack,
    sendEmote,
    sendChat,
    nudgePeer,
    setAuditProofSupplier,
    verifyPeerLiveAudit,
    grantModerator,
    revokeModerator,
    banPeer,
  };
}
