import type { TopologySnapshot } from 'trystero';

export type WakefulRotationSetting = 'auto' | '0' | '90' | '270' | '180';
export type WakefulStageState = 'idle' | 'awake' | 'warn' | 'alarm';

export interface WakefulSettings {
  sRot: WakefulRotationSetting;
  cLearn: boolean;
  cRead: boolean;
  cReuse: boolean;
  cLost: boolean;
  sClose: number;
  sThr: number;
  sVol: number;
}

export interface WakefulCalibration {
  ear: number;
  t: number;
}

export interface WakefulHistoryFeatures {
  lookDown: number;
  moving: boolean;
  closure: number;
  closedSecs: number;
  closed15s: number;
  needSecs: number;
  strictness: number;
}

export interface WakefulHistoryEntry {
  id: string;
  t: number;
  reason: string;
  rating: 1 | -1 | null;
  feat: WakefulHistoryFeatures | null;
}

export interface WakefulLogItem {
  id: string;
  timeStr: string;
  msg: string;
  alertId?: string;
}

export interface WakefulMetrics {
  headPosText: string;
  closedSecs: number;
  closeTargetSecs: number;
  perclos: number | null;
  lookDownPct: number | null;
  moving: boolean | null;
  closurePct: number | null;
  isClosedNow: boolean;
  lostSecs: number;
}

export interface WakefulController {
  videoRef: { current: HTMLVideoElement | null };
  registerCanvas: (el: HTMLCanvasElement | null) => void;
  watching: boolean;
  active: boolean;
  loadingModel: boolean;
  usingFile: boolean;
  stageState: WakefulStageState;
  bannerText: string;
  idleText: string;
  canRecalibrate: boolean;
  alerting: boolean;
  alertReason: string;
  activeAlertId: string | null;
  settings: WakefulSettings;
  metrics: WakefulMetrics;
  logs: WakefulLogItem[];
  history: WakefulHistoryEntry[];
  upCount: number;
  downCount: number;
  hasCalibration: boolean;
  modelBytes: number;
  startWatching: (file?: File | null) => Promise<void>;
  stopWatching: (msg?: string) => void;
  stopMonitoring: (msg?: string) => void;
  recalibrate: () => void;
  silenceAlarm: () => void;
  testAlarm: () => void;
  rateAlert: (alertId: string, rating: 1 | -1) => void;
  updateSettings: (patch: Partial<WakefulSettings>) => void;
  setGlobalMuted: (muted: boolean) => void;
  exportWakefulJson: () => void;
  importWakefulJson: (file: File) => Promise<void>;
  eraseSavedData: () => void;
}

export type AmbientLayerKey = 'rain' | 'cafe' | 'fan' | 'fireplace';

export type AmbientLayerVolumes = Record<AmbientLayerKey, number>;

export type MoodistCategoryId =
  | 'nature'
  | 'water'
  | 'places'
  | 'transport'
  | 'animals'
  | 'noise';

export type MoodistSoundId =
  | 'rain'
  | 'heavy_rain'
  | 'thunder'
  | 'wind'
  | 'forest'
  | 'river'
  | 'waves'
  | 'underwater'
  | 'fireplace'
  | 'cafe'
  | 'library'
  | 'keyboard'
  | 'clock'
  | 'wind_chimes'
  | 'singing_bowl'
  | 'train'
  | 'airplane'
  | 'fan'
  | 'crickets'
  | 'birds'
  | 'frogs'
  | 'white_noise'
  | 'pink_noise'
  | 'brown_noise';

export interface MoodistSoundMeta {
  id: MoodistSoundId;
  category: MoodistCategoryId;
  label: string;
  labelSi: string;
  desc: string;
  descSi: string;
  gainScale: number;
}

export type MoodistSoundVolumes = Record<MoodistSoundId, number>;

export type BinauralPresetId = 'off' | 'deep_work' | 'reading' | 'wind_down';

export interface BinauralPresetMeta {
  id: BinauralPresetId;
  label: string;
  hzLabel: string;
  beatHz: number;
  carrierHz: number;
  desc: string;
}

export interface StudyAudioToolsController {
  soundVolumes: MoodistSoundVolumes;
  setSoundVolume: (key: MoodistSoundId, rawVol: number) => void;
  applySoundMix: (mix: Partial<Record<MoodistSoundId, number>>) => void;
  randomizeSoundMix: (
    category?: MoodistCategoryId | 'all' | 'favorites',
    favorites?: MoodistSoundId[]
  ) => MoodistSoundId[];
  resetAllSounds: () => void;
  activeSoundIds: MoodistSoundId[];
  layers: AmbientLayerVolumes;
  masterVol: number;
  setMasterVol: (v: number | ((prev: number) => number)) => void;
  globalMuted: boolean;
  setGlobalMuted: (muted: boolean) => void;
  setLayerVolume: (key: AmbientLayerKey, rawVol: number) => void;
  setAllLayers: (next: Partial<AmbientLayerVolumes>) => void;
  binauralPreset: BinauralPresetId;
  setBinauralPreset: (presetId: BinauralPresetId) => void;
  sleepTimerTotalMin: number;
  sleepTimerRemainingSec: number;
  startSleepTimer: (minutes: number) => void;
  stopSleepTimer: () => void;
  stopAmbientAudio: () => void;
  hasAmbientPlaying: boolean;
  activeLayerNames: string[];
  chimeIntervalMin: number;
  updateChimeInterval: (mins: number) => void;
  chimeActive: boolean;
  chimeRemainingSec: number;
  chimesTriggered: number;
  autoStartChimeOnLaunch: boolean;
  setAutoStartChimeOnLaunch: (enabled: boolean) => void;
  startChime: (intervalMin?: number) => void;
  stopChime: () => void;
  toggleChime: () => void;
  playChimeBell: () => void;
  temptationBundlingEnabled: boolean;
  setTemptationBundlingEnabled: (enabled: boolean) => void;
  temptationBundleUnlocked: boolean;
  rewardYtInput: string;
  rewardYtTitle: string;
  rewardYtPlaying: boolean;
  setRewardYtTrack: (input: string, title?: string) => void;
  setRewardYtPlaying: (playing: boolean) => void;
}

export type BodyDoublingMode = 'silent' | 'call';
export type EmoteStyle = 'float' | 'burst' | 'subtle' | 'off';

export interface PendingReconnectRoom {
  roomCode: string;
  effectiveRoomId: string;
  mode: BodyDoublingMode;
  asHost: boolean;
}

export interface RoomChatMessage {
  id: string;
  senderId: string;
  senderUserId?: string;
  senderName: string;
  text: string;
  ts: number;
}

export interface RoomEmoteBurst {
  id: string;
  emoji: string;
  senderName: string;
  leftPct: number;
}

export interface SyncedRoomTimer {
  running: boolean;
  durationSec: number;
  remainingSec: number;
  updatedAt: number;
  label: string;
  startClock?: string;
  endClock?: string;
  timeFrameLabel?: string;
}

export interface PeerAuditVerification {
  status: 'idle' | 'verifying' | 'verified' | 'failed';
  ownerLabel?: string;
  reason?: string;
  verifiedCount?: number;
  checkedAt?: number;
}

export interface RoomPeerInfo {
  peerId: string;
  userId: string;
  name: string;
  connectionState: RTCPeerConnectionState | 'connecting';
  iceConnectionState?: RTCIceConnectionState;
  iceGatheringState?: RTCIceGatheringState;
  mode: BodyDoublingMode;
  micEnabled: boolean;
  goal: string;
  subject: string;
  verifiedEvents: number;
  roles: string[];
  direct: boolean;
  hops: number;
  rttMs: number | null;
  hasAudio: boolean;
  hasVideo: false;
  remoteStream: MediaStream | null;
  signingPubKey?: string;
  auditVerification: PeerAuditVerification;
}

export interface BodyDoublingIceConfig {
  stunUrls: string;
  turnUrl: string;
  turnUser: string;
  turnCred: string;
  iceTransportPolicy?: 'all' | 'relay';
  turnDisabledByUser?: boolean;
}

export interface RelaySocketStatus {
  url: string;
  readyState: number;
  label: 'open' | 'connecting' | 'closing' | 'closed';
}

export interface IncomingNudge {
  id: string;
  fromPeerId: string;
  fromName: string;
  message: string;
  ts: number;
}

export interface SelfRoomIdentity {
  peerId: string;
  userId: string;
  isAdmin: boolean;
  roles: string[];
  roomId: string;
  baseRoomId: string;
}

export interface BodyDoublingController {
  myPeerId: string;
  displayName: string;
  setDisplayName: (name: string) => void;
  setDefaultProfileName: (name: string) => void;
  inRoom: boolean;
  joining: boolean;
  roomCode: string;
  effectiveRoomId: string;
  roomPassword: string;
  setRoomPassword: (val: string) => void;
  isHostIntent: boolean;
  setIsHostIntent: (val: boolean) => void;
  selfInfo: SelfRoomIdentity | null;
  studyGoal: string;
  studySubject: string;
  updateMyPresence: (patch: { goal?: string; subject?: string; verifiedEvents?: number }) => void;
  mode: BodyDoublingMode;
  localStream: MediaStream | null;
  localAudioLevel: number;
  micEnabled: boolean;
  camEnabled: boolean;
  remoteMuted: boolean;
  setRemoteMuted: (val: boolean) => void;
  mediaError: string | null;
  roomError: string | null;
  clearRoomError: () => void;
  pendingReconnectRoom: PendingReconnectRoom | null;
  rejoinSavedRoom: () => Promise<void>;
  dismissPendingReconnect: () => void;
  iceConfig: BodyDoublingIceConfig;
  setIceConfig: (patch: Partial<BodyDoublingIceConfig>) => void;
  relayUrls: string[];
  setRelayUrls: (urls: string[]) => void;
  resetRelayUrls: () => void;
  defaultRelayUrls: string[];
  relayStatuses: RelaySocketStatus[];
  topology: TopologySnapshot | null;
  iceDiagnostic: string;
  peers: RoomPeerInfo[];
  hostTimerLocked: boolean;
  toggleHostTimerLock: () => Promise<void>;
  lastNudge: IncomingNudge | null;
  dismissNudge: () => void;
  timer: SyncedRoomTimer;
  ytTrack: { input: string; title: string };
  chatMessages: RoomChatMessage[];
  emotes: RoomEmoteBurst[];
  emoteStyle: EmoteStyle;
  setEmoteStyle: (style: EmoteStyle) => void;
  createOrJoinRoom: (
    customCode?: string,
    preferredMode?: BodyDoublingMode,
    options?: { password?: string; asHost?: boolean }
  ) => Promise<void>;
  leaveRoom: () => void;
  switchRoomMode: (nextMode: BodyDoublingMode) => Promise<void>;
  toggleMic: () => void;
  toggleCam: () => void;
  updateSyncedTimer: (patch: Partial<SyncedRoomTimer>) => void;
  shareYouTubeTrack: (input: string, title?: string) => boolean;
  sendEmote: (emoji: string) => void;
  sendChat: (text: string) => void;
  nudgePeer: (peerId: string, message?: string) => Promise<boolean>;
  setAuditProofSupplier: (fn: (() => string) | null) => void;
  verifyPeerLiveAudit: (peerId: string) => Promise<void>;
  grantModerator: (_userId: string) => Promise<void>;
  revokeModerator: (_userId: string) => Promise<void>;
  banPeer: (userId: string) => Promise<void>;
}

export interface LeaderboardPeerEntry {
  pubKey: string;
  alg: 'Ed25519' | 'ECDSA-P256';
  seq: number;
  issuedAt: number;
  displayName: string;
  avatarDataUrl?: string;
  trackNote?: string;
  isSelf: boolean;
  verifiedSignature: boolean;
  privacy: import('../types.ts').LeaderboardPrivacyPrefs;
  buckets: {
    day: import('./leaderboard.ts').LeaderboardStatsBucket;
    week: import('./leaderboard.ts').LeaderboardStatsBucket;
    month: import('./leaderboard.ts').LeaderboardStatsBucket;
  };
}

export interface PeerLeaderboardController {
  entries: LeaderboardPeerEntry[];
  selfPubKey: string | null;
  activeGroupRoomId: string | null;
  connectedPeerCount: number;
  relayStatuses: RelaySocketStatus[];
  syncing: boolean;
  lastSyncedAt: number | null;
  lastError: string | null;
  rejectedCount: number;
  syncNow: () => Promise<void>;
  importPeerPacketJson: (raw: unknown) => Promise<{ ok: boolean; error?: string }>;
  exportMyPacketJson: () => Promise<string | null>;
  clearCachedPeers: () => Promise<void>;
}
