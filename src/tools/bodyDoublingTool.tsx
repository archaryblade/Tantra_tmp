import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarClock,
  Check,
  Copy,
  Crown,
  Headphones,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Mic,
  MicOff,
  Music2,
  Pause,
  Play,
  QrCode,
  Radio,
  RotateCcw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Smile,
  Unlock,
  UserX,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import QRCode from 'qrcode';
import {
  FREE_PUBLIC_TURN_PRESET,
  extractRoomCodeFromHash,
  type BodyDoublingController,
  type BodyDoublingMode,
  type EmoteStyle,
  type RoomPeerInfo,
} from '../hooks/useBodyDoubling.ts';
import {
  CURATED_STUDY_MUSIC_TRACKS,
  YOUTUBE_MUSIC_SUGGESTION_CHIPS,
  parseYouTubeInput,
  searchCuratedStudyMusic,
} from '../lib/youtube.ts';
import { getSubjectLabelI18n } from '../lib/i18n.ts';
import { useI18n } from '../hooks/useI18n.ts';

interface MusicSearchItem {
  input: string;
  title: string;
  subtitle?: string;
  category?: string;
  artist?: string;
  mood?: string;
  durationText?: string;
}
import {
  buildSignedAuditProof,
  intersectFreeIntervals,
  verifyAuditChain,
  verifySignedAuditProof,
  type TimeInterval,
} from '../lib/trustAndGraph.ts';
import { fmtMinSec } from '../lib/format.ts';
import { clamp } from '../lib/math.ts';
import { formatMin12 } from '../lib/time.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';

function parseIntervalLines(text: string): TimeInterval[] {
  const out: TimeInterval[] = [];
  const matches = text.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/g) || [];
  for (const m of matches) {
    const [, a, b] = m.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/) || [];
    if (!a || !b) continue;
    const [ah, am] = a.split(':').map(Number);
    const [bh, bm] = b.split(':').map(Number);
    const startMin = ah * 60 + am;
    const endMin = bh * 60 + bm;
    if (endMin > startMin && startMin >= 0 && startMin <= 1440 && endMin <= 1440) {
      out.push({ startMin, endMin });
    }
  }
  return out;
}

function playSoftNudgeTone() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
    window.setTimeout(() => void ctx.close().catch(() => {}), 500);
  } catch {
    // ignore autoplay restriction
  }
}

/**
 * Audio-only peer presence tile (never renders camera video feeds).
 */
const AudioPeerCard: React.FC<{
  peer: RoomPeerInfo;
  muted: boolean;
  selfIsAdmin: boolean;
  onNudge: (peerId: string) => void;
  onVerifyAudit: (peerId: string) => void;
  onBan: (userId: string) => void;
}> = ({ peer, muted, selfIsAdmin, onNudge, onVerifyAudit, onBan }) => {
  const { lang, t } = useI18n();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [speakingLevel, setSpeakingLevel] = useState(0);
  const peerIsAdmin = peer.roles.includes('admin');
  const isCall = peer.mode === 'call';

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.srcObject = peer.remoteStream;
    el.muted = muted;
    if (peer.remoteStream) void el.play().catch(() => {});
  }, [peer.remoteStream, muted]);

  useEffect(() => {
    if (!peer.remoteStream || !peer.hasAudio || muted) {
      setSpeakingLevel(0);
      return;
    }
    const tracks = peer.remoteStream.getAudioTracks();
    if (tracks.length === 0) {
      setSpeakingLevel(0);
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
        const norm = clamp(sum / data.length / 128, 0, 1);
        const now = performance.now();
        if (now - lastPush > 80) {
          lastPush = now;
          setSpeakingLevel(norm > 0.04 ? norm : 0);
        }
        rafId = window.requestAnimationFrame(sample);
      };
      rafId = window.requestAnimationFrame(sample);
    } catch {
      setSpeakingLevel(0);
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
      setSpeakingLevel(0);
    };
  }, [peer.remoteStream, peer.hasAudio, muted]);

  const isSpeaking = speakingLevel > 0.06 && peer.micEnabled && !muted;

  return (
    <div
      className={`glass-subtle rounded-xl border p-3 space-y-2 transition-shadow ${
        isSpeaking
          ? 'border-emerald-500/70 ring-1 ring-emerald-500/35'
          : 'border-slate-300/60 dark:border-white/15'
      }`}
    >
      <audio ref={audioRef} muted={muted} autoPlay className="hidden" />
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all ${
              isCall
                ? isSpeaking
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'bg-emerald-500/20 text-emerald-500'
                : 'bg-[var(--accent-soft)] accent-text'
            }`}
          >
            {isCall ? (
              peer.micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />
            ) : (
              <Headphones className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                {peer.name}
              </span>
              {peerIsAdmin && (
                <span
                  title={t('room.hostBadge')}
                  className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300"
                >
                  <Crown className="h-2.5 w-2.5" />
                  {t('room.hostBadge')}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
              <span>
                {isCall
                  ? peer.micEnabled
                    ? lang === 'si'
                      ? 'හඬ'
                      : 'Voice'
                    : lang === 'si'
                      ? 'නිහඬ'
                      : 'Muted'
                  : lang === 'si'
                    ? 'නිශ්ශබ්ද'
                    : 'Silent'}
              </span>
              <span>·</span>
              <span>
                {peer.direct
                  ? lang === 'si'
                    ? 'සෘජු'
                    : 'Direct'
                  : lang === 'si'
                    ? `පියවර ${peer.hops}`
                    : `${peer.hops}-hop`}
              </span>
              {peer.rttMs !== null && (
                <>
                  <span>·</span>
                  <span>{peer.rttMs}</span>
                </>
              )}
              <span>·</span>
              <span title={peer.userId}>{peer.userId.slice(0, 6)}</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onNudge(peer.peerId)}
            title={lang === 'si' ? 'අවධාන සිහිකැඳවීමක් යවන්න' : 'Send gentle focus nudge'}
            className="glass-panel rounded-lg p-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <Bell className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onVerifyAudit(peer.peerId)}
            disabled={peer.auditVerification.status === 'verifying'}
            title={lang === 'si' ? 'සත්‍යාපිත අධ්‍යයන වාර්තාව පරීක්ෂා කරන්න' : 'Verify peer signed study log'}
            className={`glass-panel rounded-lg p-1.5 disabled:opacity-45 ${
              peer.auditVerification.status === 'verified'
                ? 'text-emerald-500'
                : peer.auditVerification.status === 'failed'
                  ? 'text-rose-500'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
          </button>
          {selfIsAdmin && !peerIsAdmin && (
            <button
              type="button"
              onClick={() => onBan(peer.userId)}
              title={lang === 'si' ? 'සාමාජිකයා ඉවත් කරන්න' : 'Remove peer from room'}
              className="glass-panel rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/15"
            >
              <UserX className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {(peer.goal || peer.subject || peer.verifiedEvents > 0 || peer.auditVerification.status !== 'idle') && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-2 text-[11px] dark:border-white/10">
          <div className="min-w-0 truncate text-slate-700 dark:text-slate-300">
            {peer.subject && (
              <span className="font-semibold accent-text mr-1.5">
                [{getSubjectLabelI18n(peer.subject, lang, peer.subject)}]
              </span>
            )}
            {peer.goal || (
              <span className="text-slate-400">
                {lang === 'si' ? 'අවධාන අධ්‍යයන සැසිය' : 'Focused study block'}
              </span>
            )}
          </div>
          <div className="shrink-0 font-mono text-[10px]">
            {peer.auditVerification.status === 'verified' ? (
              <span className="text-emerald-500" title={peer.auditVerification.reason}>
                {lang === 'si'
                  ? `සත්‍යාපිත (${peer.auditVerification.verifiedCount ?? peer.verifiedEvents})`
                  : `Verified (${peer.auditVerification.verifiedCount ?? peer.verifiedEvents})`}
              </span>
            ) : peer.auditVerification.status === 'verifying' ? (
              <span className="text-sky-400">{t('common.loading')}</span>
            ) : peer.auditVerification.status === 'failed' ? (
              <span className="text-rose-500" title={peer.auditVerification.reason}>
                {lang === 'si' ? 'සත්‍යාපනය අසාර්ථකයි' : 'Proof Failed'}
              </span>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">
                {lang === 'si' ? `වාර්තා ${peer.verifiedEvents}` : `${peer.verifiedEvents} logged`}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const EMOTE_LIST = ['🔥', '🎯', '☕', '👏', '💪', '⚡', '✨', '🧠'];

const EMOJI_PICKER_GROUPS: Array<{ label: string; emojis: string[] }> = [
  { label: 'Study', emojis: ['📚', '📝', '🧠', '🔬', '📐', '🧪', '💻', '📖'] },
  { label: 'Energy', emojis: ['🔥', '⚡', '☕', '💪', '🚀', '🎯', '🎧', '⏱️'] },
  { label: 'Cheers', emojis: ['👏', '✨', '🙌', '🎉', '✅', '💯', '🤝', '🌟'] },
];

const InviteLinkQrCard: React.FC<{
  inviteUrl: string;
  effectiveRoomId: string;
  onCopy: (id: string, val: string) => void;
  copiedId: string | null;
  onClose: () => void;
}> = ({ inviteUrl, effectiveRoomId, onCopy, copiedId, onClose }) => {
  const { lang, t } = useI18n();
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!inviteUrl) return;
    QRCode.toDataURL(inviteUrl, {
      width: 176,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [inviteUrl]);

  return (
    <div className="glass-subtle rounded-xl border border-slate-300/60 p-3.5 space-y-3 dark:border-white/15">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
          <QrCode className="accent-text h-4 w-4" />
          <span>{t('room.shareCode')}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="glass-panel rounded-lg p-1 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {qrDataUrl && (
          <div className="flex shrink-0 flex-col items-center rounded-xl bg-white p-2">
            <img src={qrDataUrl} alt={t('room.copyInvite')} className="h-28 w-28 rounded" />
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-2 text-xs">
          <div className="text-[11px] text-slate-600 dark:text-slate-300">
            {t('room.connectionHelp')}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              readOnly
              value={effectiveRoomId}
              className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => onCopy('room_id', effectiveRoomId)}
              className="glass-panel inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-100"
            >
              {copiedId === 'room_id' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              {copiedId === 'room_id' ? t('common.copied') : t('common.copy')}
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              readOnly
              value={inviteUrl}
              className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => onCopy('invite_url', inviteUrl)}
              className="accent-btn inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
            >
              {copiedId === 'invite_url' ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
              {lang === 'si' ? 'සබැඳිය' : 'Link'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

function nowClockHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function addMinutesClock(hhmm: string, deltaMin: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return nowClockHHMM();
  const total = (((h * 60 + m + deltaMin) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function diffClockMinutesRoom(startHHMM: string, endHHMM: string): number {
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  if (![sh, sm, eh, em].every(Number.isFinite)) return 50;
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff <= 0) diff += 1440;
  return clamp(diff, 1, 360);
}

const BodyDoublingPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang, t } = useI18n();
  const bd: BodyDoublingController = ctx.bodyDoubling;
  const isReduced = ctx.animations === 'reduced';
  const [lobbyAction, setLobbyAction] = useState<'create' | 'join'>(() =>
    extractRoomCodeFromHash() ? 'join' : 'create'
  );
  const [joinCodeInput, setJoinCodeInput] = useState(() => extractRoomCodeFromHash());
  const [customTimerMin, setCustomTimerMin] = useState('50');
  const [frameStartClock, setFrameStartClock] = useState(() => bd.timer.startClock || nowClockHHMM());
  const [frameEndClock, setFrameEndClock] = useState(
    () => bd.timer.endClock || addMinutesClock(nowClockHHMM(), Math.round(bd.timer.durationSec / 60) || 50)
  );
  const [ytSearchQuery, setYtSearchQuery] = useState('');
  const [ytSearchResults, setYtSearchResults] = useState<MusicSearchItem[]>(() =>
    CURATED_STUDY_MUSIC_TRACKS.slice(0, 6)
  );
  const [ytSearching, setYtSearching] = useState(false);
  const [ytSearchNote, setYtSearchNote] = useState<string | null>(null);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [partnerSlotsText, setPartnerSlotsText] = useState('16:30-18:30, 20:00-22:30');
  const [showMatcher, setShowMatcher] = useState(false);
  const [showNetworkConfig, setShowNetworkConfig] = useState(false);
  const [showProofDrawer, setShowProofDrawer] = useState(false);
  const [showInviteQr, setShowInviteQr] = useState(false);
  const [relayDraft, setRelayDraft] = useState(() => bd.relayUrls.join('\n'));
  const [partnerProofInput, setPartnerProofInput] = useState('');
  const [proofResult, setProofResult] = useState<{
    ok: boolean;
    ownerLabel?: string;
    reason: string;
  } | null>(null);

  const lastChimedNudgeIdRef = useRef<string | null>(null);

  const effectiveAudioMuted = Boolean(ctx.globalMuted || bd.remoteMuted);
  const parsedYt = parseYouTubeInput(bd.ytTrack.input);
  const auditVerdict = useMemo(() => verifyAuditChain(ctx.db.auditChain), [ctx.db.auditChain]);
  const selfIsAdmin = Boolean(bd.selfInfo?.isAdmin || bd.selfInfo?.roles.includes('admin'));

  // Register live WebCrypto proof supplier & sync verified events count into Trystero user state
  useEffect(() => {
    bd.setAuditProofSupplier(() => buildSignedAuditProof(ctx.db.auditChain, bd.displayName));
    return () => bd.setAuditProofSupplier(null);
  }, [bd, ctx.db.auditChain]);

  useEffect(() => {
    if (!bd.inRoom) return;
    bd.updateMyPresence({ verifiedEvents: auditVerdict.valid ? auditVerdict.length : 0 });
  }, [auditVerdict.length, auditVerdict.valid, bd.inRoom]);

  // Pre-fill room code if URL hash has #studyroom=...
  useEffect(() => {
    const onHashChange = () => {
      const extracted = extractRoomCodeFromHash();
      if (extracted) {
        setJoinCodeInput(extracted);
        setLobbyAction('join');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Gentle audio chime for incoming focus nudges (respecting global mute)
  useEffect(() => {
    if (!bd.lastNudge || bd.lastNudge.id === lastChimedNudgeIdRef.current) return;
    lastChimedNudgeIdRef.current = bd.lastNudge.id;
    if (!effectiveAudioMuted) {
      playSoftNudgeTone();
    }
  }, [bd.lastNudge, effectiveAudioMuted]);

  const bundleLocked = Boolean(
    ctx.audioTools.temptationBundlingEnabled && !ctx.temptationBundleActive
  );

  useEffect(() => {
    if ((ctx.globalMuted || bundleLocked) && musicPlaying) {
      setMusicPlaying(false);
    }
  }, [bundleLocked, ctx.globalMuted, musicPlaying]);

  useEffect(() => {
    setRelayDraft(bd.relayUrls.join('\n'));
  }, [bd.relayUrls]);

  const inviteUrl = useMemo(() => {
    if (typeof window === 'undefined' || !bd.inRoom) return '';
    const code = bd.effectiveRoomId || bd.roomCode;
    return `${window.location.origin}${window.location.pathname}#studyroom=${encodeURIComponent(code)}`;
  }, [bd.effectiveRoomId, bd.inRoom, bd.roomCode]);

  const openRelaysCount = useMemo(
    () => bd.relayStatuses.filter((r) => r.label === 'open').length,
    [bd.relayStatuses]
  );

  const myFreeIntervals: TimeInterval[] = useMemo(() => {
    const free = ctx.db.routineBlueprint?.freeTimes || [];
    if (free.length > 0) {
      return free.map((f) => ({
        startMin: f.startMin,
        endMin: f.startMin + f.durationMin,
        label: f.label,
      }));
    }
    return [
      { startMin: 16 * 60, endMin: 19 * 60 },
      { startMin: 19 * 60 + 30, endMin: 23 * 60 },
    ];
  }, [ctx.db.routineBlueprint?.freeTimes]);

  const matchedWindows = useMemo(() => {
    const partnerIntervals = parseIntervalLines(partnerSlotsText);
    return intersectFreeIntervals(myFreeIntervals, partnerIntervals, 25);
  }, [myFreeIntervals, partnerSlotsText]);

  const copyToken = (id: string, val: string) => {
    void navigator.clipboard?.writeText(val);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
  };

  const handleCopyMyProof = () => {
    const proof = buildSignedAuditProof(ctx.db.auditChain, bd.displayName);
    copyToken('my_proof', proof);
    ctx.showToast('Copied your signed WebCrypto study proof JSON.');
  };

  const handleVerifyProof = async () => {
    const res = await verifySignedAuditProof(partnerProofInput);
    setProofResult({
      ok: res.ok,
      ownerLabel: res.ownerLabel,
      reason: res.reason,
    });
  };

  const handleSaveRelays = () => {
    const parsed = relayDraft
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter((s) => s.startsWith('wss://') || s.startsWith('ws://'));
    bd.setRelayUrls(parsed);
    ctx.showToast(
      parsed.length > 0
        ? `Saved ${parsed.length} Nostr signaling relays.`
        : 'Reset to default Trystero Nostr relays.'
    );
  };

  const runMusicSearch = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) {
      setYtSearchResults(CURATED_STUDY_MUSIC_TRACKS.slice(0, 6));
      setYtSearchNote(null);
      return;
    }
    // Also support direct paste of YouTube / YT Music URL seamlessly
    const directParsed = parseYouTubeInput(q);
    if (directParsed) {
      bd.shareYouTubeTrack(q, directParsed.displayLabel);
      if (!ctx.globalMuted) setMusicPlaying(true);
      setYtSearchQuery('');
      setYtSearchNote(null);
      return;
    }
    setYtSearching(true);
    setYtSearchNote(null);
    try {
      const resp = await fetch(`/api/yt/search?q=${encodeURIComponent(q)}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = (await resp.json()) as {
        source?: string;
        tracks?: Array<{
          videoId?: string;
          input?: string;
          title?: string;
          subtitle?: string;
          category?: string;
          artist?: string;
          mood?: string;
          durationText?: string;
        }>;
        results?: Array<{
          videoId?: string;
          input?: string;
          title?: string;
          subtitle?: string;
          category?: string;
          artist?: string;
          mood?: string;
          durationText?: string;
        }>;
      };
      const rawItems = data.tracks || data.results || [];
      const items: MusicSearchItem[] = rawItems
        .map((r) => ({
          input: r.input || (r.videoId ? `https://music.youtube.com/watch?v=${r.videoId}` : ''),
          title: r.title || 'Study Audio',
          subtitle: r.subtitle,
          category: r.category,
          artist: r.artist,
          mood:
            r.mood ||
            r.artist ||
            r.category ||
            (data.source === 'innertube' || data.source === 'youtube_api'
              ? 'YouTube Music'
              : 'Curated'),
          durationText: r.durationText,
        }))
        .filter((x) => Boolean(x.input));
      if (items.length > 0) {
        setYtSearchResults(items);
        setYtSearchNote(
          data.source === 'innertube' || data.source === 'youtube_api'
            ? lang === 'si'
              ? `“${q}” සඳහා ගීත සෙවුම් ප්‍රතිඵල`
              : `YouTube Music search results for “${q}”`
            : lang === 'si'
              ? `“${q}” සඳහා ගැලපෙන අධ්‍යයන ගීත`
              : `Curated study tracks matching “${q}”`
        );
      } else {
        const localMatches = searchCuratedStudyMusic(q);
        setYtSearchResults(localMatches);
        setYtSearchNote(
          localMatches.length > 0
            ? lang === 'si'
              ? `“${q}” සඳහා දේශීය ගැලපුම්`
              : `Curated fallback matches for “${q}”`
            : lang === 'si'
              ? `“${q}” සඳහා ගීත හමු නොවීය. වෙනත් වචනයක් උත්සාහ කරන්න.`
              : `No tracks matched “${q}”. Try another keyword or paste a link.`
        );
      }
    } catch {
      const localMatches = searchCuratedStudyMusic(q);
      setYtSearchResults(localMatches);
      setYtSearchNote(
        lang === 'si' ? `“${q}” සඳහා දේශීය ගැලපුම්` : `Local curated matches for “${q}”`
      );
    } finally {
      setYtSearching(false);
    }
  };

  const networkConfigDrawer = (
    <AnimatePresence>
      {showNetworkConfig && (
        <motion.div
          initial={isReduced ? false : { opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={isReduced ? undefined : { opacity: 0, height: 0 }}
          transition={{ duration: isReduced ? 0.01 : 0.16 }}
          className="overflow-hidden"
        >
          <div className="glass-subtle rounded-xl border border-slate-300/60 p-3.5 space-y-3 dark:border-white/15">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {t('room.relaysIce')}
                </div>
                <div className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {bd.iceDiagnostic}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNetworkConfig(false)}
                aria-label={t('common.close')}
                className="glass-panel rounded-lg p-1 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {bd.relayStatuses.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {bd.relayStatuses.map((r) => (
                  <span
                    key={r.url}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] ${
                      r.label === 'open'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        : r.label === 'connecting'
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          : 'bg-slate-500/15 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Radio className="h-2.5 w-2.5" />
                    {r.url.replace(/^wss?:\/\//, '')} ({r.label})
                  </span>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <span>
                  {lang === 'si' ? 'සංඥා සේවාදායක ලිපින (පේළියකට එක බැගින්)' : 'Nostr Signaling Relays (one per line)'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={bd.resetRelayUrls}
                    className="text-[11px] text-slate-500 hover:underline dark:text-slate-400"
                  >
                    {t('common.reset')}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveRelays}
                    className="accent-btn rounded px-2 py-0.5 text-[11px] font-semibold"
                  >
                    {t('common.save')}
                  </button>
                </div>
              </div>
              <textarea
                rows={3}
                value={relayDraft}
                onChange={(e) => setRelayDraft(e.target.value)}
                className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] text-slate-600 dark:text-slate-300">
                  {lang === 'si' ? 'සෘජු ජාල සේවාදායක' : 'STUN Servers'}
                </label>
                <div className="row-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      bd.setIceConfig({
                        stunUrls:
                          'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302,stun:stun2.l.google.com:19302,stun:stun.cloudflare.com:3478',
                      })
                    }
                    className="text-[11px] font-medium accent-text hover:underline"
                  >
                    {lang === 'si' ? 'පොදු සෘජු සේවාදායක යොදන්න' : 'Apply Google + Cloudflare STUN'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      bd.setIceConfig({
                        turnUrl: FREE_PUBLIC_TURN_PRESET.turnUrl,
                        turnUser: FREE_PUBLIC_TURN_PRESET.turnUser,
                        turnCred: FREE_PUBLIC_TURN_PRESET.turnCred,
                        turnDisabledByUser: false,
                      })
                    }
                    className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300 hover:brightness-110"
                  >
                    {t('room.applyFreeTurn')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      bd.setIceConfig({
                        turnUrl: '',
                        turnUser: '',
                        turnCred: '',
                        iceTransportPolicy: 'all',
                        turnDisabledByUser: true,
                      })
                    }
                    className="glass-panel rounded px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    {t('room.stunOnly')}
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={bd.iceConfig.stunUrls}
                onChange={(e) => bd.setIceConfig({ stunUrls: e.target.value })}
                placeholder="stun:stun.l.google.com:19302"
                className="sm:col-span-2 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
              <label className="text-[11px] text-slate-600 dark:text-slate-300 sm:col-span-2">
                {t('room.turnHint')}
                <input
                  type="text"
                  value={bd.iceConfig.turnUrl}
                  onChange={(e) =>
                    bd.setIceConfig({
                      turnUrl: e.target.value,
                      turnDisabledByUser: !e.target.value.trim(),
                    })
                  }
                  placeholder={FREE_PUBLIC_TURN_PRESET.turnUrl}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <label className="text-[11px] text-slate-600 dark:text-slate-300">
                {lang === 'si' ? 'පරිශීලක නාමය' : 'TURN Username'}
                <input
                  type="text"
                  value={bd.iceConfig.turnUser}
                  onChange={(e) => bd.setIceConfig({ turnUser: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <label className="text-[11px] text-slate-600 dark:text-slate-300">
                {lang === 'si' ? 'රහස් මුරපදය' : 'TURN Credential'}
                <input
                  type="password"
                  value={bd.iceConfig.turnCred}
                  onChange={(e) => bd.setIceConfig({ turnCred: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                <span className="text-slate-600 dark:text-slate-300">{t('room.icePolicy')}:</span>
                <div className="glass-subtle inline-flex rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => bd.setIceConfig({ iceTransportPolicy: 'all' })}
                    className={`rounded px-2.5 py-1 font-medium ${
                      (bd.iceConfig.iceTransportPolicy || 'all') === 'all'
                        ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {t('room.iceAll')}
                  </button>
                  <button
                    type="button"
                    onClick={() => bd.setIceConfig({ iceTransportPolicy: 'relay' })}
                    className={`rounded px-2.5 py-1 font-medium ${
                      bd.iceConfig.iceTransportPolicy === 'relay'
                        ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {t('room.iceRelay')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const proofDrawer = (
    <AnimatePresence>
      {showProofDrawer && (
        <motion.div
          initial={isReduced ? false : { opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={isReduced ? undefined : { opacity: 0, height: 0 }}
          transition={{ duration: isReduced ? 0.01 : 0.16 }}
          className="overflow-hidden"
        >
          <div className="glass-subtle rounded-xl border border-slate-300/60 p-3.5 space-y-2.5 dark:border-white/15">
            <div className="row-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                <span>
                  {lang === 'si'
                    ? 'නොබැඳි සගයාගේ අධ්‍යයන සාක්ෂි සත්‍යාපකය'
                    : 'Offline Partner Study Proof Verifier'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyMyProof}
                  className="glass-panel inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100"
                >
                  {copiedId === 'my_proof' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  {lang === 'si' ? 'මගේ සාක්ෂිය පිටපත් කරන්න' : 'Copy My Proof'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowProofDrawer(false)}
                  aria-label={t('common.close')}
                  className="glass-panel rounded-lg p-1 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <textarea
              rows={3}
              value={partnerProofInput}
              onChange={(e) => {
                setPartnerProofInput(e.target.value);
                setProofResult(null);
              }}
              placeholder={
                lang === 'si'
                  ? 'මිතුරාගේ අත්සන් කළ අධ්‍යයන සාක්ෂිය මෙහි අලවන්න...'
                  : "Paste friend's signed audit proof JSON (or verify live inside a room with one click)..."
              }
              className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
            />
            <div className="row-between">
              <button
                type="button"
                disabled={!partnerProofInput.trim()}
                onClick={() => void handleVerifyProof()}
                className="accent-btn rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
              >
                {lang === 'si' ? 'අත්සන සත්‍යාපනය කරන්න' : 'Verify Signature'}
              </button>
              {proofResult && (
                <span
                  className={`text-xs font-medium ${
                    proofResult.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                  }`}
                >
                  {proofResult.ownerLabel ? `${proofResult.ownerLabel}: ` : ''}
                  {proofResult.reason}
                </span>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (!bd.inRoom) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-5 @3xl:grid-cols-12">
          {/* Join or Create Room */}
          <section className="glass-panel min-w-0 rounded-2xl p-5 space-y-4 @3xl:col-span-8">
            <div className="row-between">
              <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                <Users className="accent-text h-4 w-4 shrink-0" />
                <span>{t('room.title')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowProofDrawer((v) => !v)}
                className={`glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-[11px] ${
                  auditVerdict.empty
                    ? 'text-slate-500 dark:text-slate-400'
                    : auditVerdict.valid
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-500'
                }`}
                title={lang === 'si' ? 'සහතික කළ අධ්‍යයන වාර්තා පරීක්ෂා කරන්න' : 'Verify signed study proofs'}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {lang === 'si' ? `වාර්තා ${auditVerdict.length}` : `${auditVerdict.length} events`}
              </button>
            </div>

            <div className="glass-subtle inline-flex flex-wrap rounded-xl p-1 text-xs">
              {(
                [
                  ['create', t('room.createTab')],
                  ['join', t('room.joinTab')],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setLobbyAction(tabKey)}
                  className={`rounded-lg border px-3 py-1 font-medium transition-all duration-200 ${
                    lobbyAction === tabKey
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                      : 'border-transparent text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="text-xs text-slate-600 dark:text-slate-300">
                {t('room.yourName')}
                <input
                  type="text"
                  value={bd.displayName}
                  onChange={(e) => bd.setDisplayName(e.target.value.slice(0, 32))}
                  className="mt-1 w-full rounded-xl border border-slate-300/70 bg-white/80 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <label className="text-xs text-slate-600 dark:text-slate-300">
                {lobbyAction === 'create'
                  ? lang === 'si'
                    ? 'අභිරුචි කේතය (හිස් = ස්වයං)'
                    : 'Custom Code (Blank = auto)'
                  : t('room.roomCode')}
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  placeholder={
                    lobbyAction === 'create'
                      ? lang === 'si'
                        ? 'හිස්ව තැබූ විට ස්වයං කේතය'
                        : 'Blank = random code'
                      : lang === 'si'
                        ? 'සම්පූර්ණ කාමර කේතය අලවන්න'
                        : 'Paste full room code (e.g. ABCD12~...)'
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300/70 bg-white/80 px-3 py-2 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <label className="text-xs text-slate-600 dark:text-slate-300">
                {lang === 'si' ? 'රහස් කේතය (විකල්ප)' : 'Passphrase (Optional)'}
                <input
                  type="password"
                  value={bd.roomPassword}
                  onChange={(e) => bd.setRoomPassword(e.target.value)}
                  placeholder={lang === 'si' ? 'විකල්ප රහස් කේතය' : 'Optional passphrase'}
                  className="mt-1 w-full rounded-xl border border-slate-300/70 bg-white/80 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <label className={`text-xs text-slate-600 dark:text-slate-300 ${lobbyAction === 'create' ? 'sm:col-span-7' : 'sm:col-span-12'}`}>
                {lang === 'si' ? 'වත්මන් අධ්‍යයන ඉලක්කය' : 'Current Study Goal'}
                <input
                  type="text"
                  value={bd.studyGoal}
                  onChange={(e) => bd.updateMyPresence({ goal: e.target.value })}
                  placeholder={lang === 'si' ? 'උදා: 2022 භෞතික විද්‍යාව ව්‍යුහගත ප්‍රශ්න පත්‍රය' : 'e.g., 2022 Physics Structured Paper'}
                  className="mt-1 w-full rounded-xl border border-slate-300/70 bg-white/80 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              {lobbyAction === 'create' ? (
                <div className="flex items-end sm:col-span-5">
                  <button
                    type="button"
                    onClick={() => bd.setIsHostIntent(!bd.isHostIntent)}
                    title={t('room.asHost')}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-all duration-200 ${
                      bd.isHostIntent
                        ? 'border-amber-500/60 bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'glass-subtle border-transparent text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                      <Crown className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{t('room.asHost')}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px]">
                      {bd.isHostIntent ? t('common.on') : t('common.off')}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="sm:col-span-12 rounded-xl border border-slate-300/40 bg-white/5 px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                  {t('room.asJoinerInfo')}
                </div>
              )}
            </div>

            {bd.roomError && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                <span>{bd.roomError}</span>
                <button type="button" onClick={bd.clearRoomError} aria-label={t('common.close')}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={bd.joining || (lobbyAction === 'join' && !joinCodeInput.trim())}
                onClick={() =>
                  void bd.createOrJoinRoom(joinCodeInput || undefined, 'silent', {
                    asHost: lobbyAction === 'create' && bd.isHostIntent,
                  })
                }
                className="accent-btn inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-50"
              >
                <Headphones className="h-4 w-4" />
                {bd.joining
                  ? t('common.loading')
                  : lobbyAction === 'join'
                    ? lang === 'si'
                      ? 'නිශ්ශබ්ද කාමරයට එක්වන්න'
                      : 'Join Silent Room'
                    : lang === 'si'
                      ? 'නිශ්ශබ්ද අධ්‍යයන කාමරය'
                      : 'Silent Co-Study'}
              </button>
              <button
                type="button"
                disabled={bd.joining || (lobbyAction === 'join' && !joinCodeInput.trim())}
                onClick={() =>
                  void bd.createOrJoinRoom(joinCodeInput || undefined, 'call', {
                    asHost: lobbyAction === 'create' && bd.isHostIntent,
                  })
                }
                className="glass-subtle inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-800 hover:brightness-110 disabled:opacity-50 dark:text-slate-100"
              >
                <Mic className="h-4 w-4" />
                {lobbyAction === 'join'
                  ? lang === 'si'
                    ? 'හඬ ඇමතුමට එක්වන්න'
                    : 'Join Audio Call'
                  : lang === 'si'
                    ? 'හඬ අධ්‍යයන ඇමතුම'
                    : 'Audio Study Call'}
              </button>
              <button
                type="button"
                onClick={() => setShowMatcher((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                  showMatcher
                    ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                    : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
                }`}
              >
                <CalendarClock className="h-4 w-4" />
                {lang === 'si' ? 'නිදහස් වේලා ගලපන්න' : 'Match Free Slots'}
              </button>
              <button
                type="button"
                onClick={() => setShowNetworkConfig((v) => !v)}
                title={t('room.relaysIce')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold ${
                  showNetworkConfig
                    ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                    : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
                }`}
              >
                <Settings2 className="h-3.5 w-3.5" />
                {t('room.relaysIce')}
              </button>
            </div>

            {networkConfigDrawer}
            {proofDrawer}

            <AnimatePresence>
              {showMatcher && (
                <motion.div
                  initial={isReduced ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={isReduced ? undefined : { opacity: 0, height: 0 }}
                  transition={{ duration: isReduced ? 0.01 : 0.16 }}
                  className="overflow-hidden"
                >
                  <div className="glass-subtle rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      <span>{lang === 'si' ? 'හවුල් අධ්‍යයන වේලා ගැලපීම' : 'Study-Partner Schedule Overlap'}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-500">24h</span>
                        <button
                          type="button"
                          onClick={() => setShowMatcher(false)}
                          aria-label={t('common.close')}
                          className="glass-panel rounded-lg p-1 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={partnerSlotsText}
                      onChange={(e) => setPartnerSlotsText(e.target.value)}
                      placeholder="16:30-18:30, 20:00-22:30"
                      className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                    />
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {matchedWindows.length === 0 ? (
                        <span className="text-slate-500 dark:text-slate-400">
                          {lang === 'si' ? 'ගැලපෙන වේලා හමු නොවීය.' : 'No 25m+ overlap found.'}
                        </span>
                      ) : (
                        matchedWindows.map((w, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              ctx.onQuickAddStudyBlock(
                                `${t('nav.studyRoom')} (${formatMin12(w.startMin)})`,
                                Math.min(90, w.endMin - w.startMin)
                              )
                            }
                            className="accent-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold"
                          >
                            <CalendarClock className="h-3 w-3" />
                            {formatMin12(w.startMin)}–{formatMin12(w.endMin)} ({w.endMin - w.startMin}{t('common.minutesShort')})
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Compact Serverless Capabilities Overview */}
          <section className="glass-panel min-w-0 rounded-2xl p-5 space-y-3 @3xl:col-span-4">
            <h4 className="section-heading">
              <Radio className="accent-text h-4 w-4" />
              <span>{lang === 'si' ? 'සෘජු සම්බන්ධතා විශේෂාංග' : 'Zero-Server Discovery'}</span>
            </h4>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <Link2 className="accent-text mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {lang === 'si'
                    ? 'සම්පූර්ණ කාමර කේතය හෝ ආරාධනා සබැඳිය බෙදාගෙන මිතුරන් සමඟ ස්වයංක්‍රීයව සම්බන්ධ වන්න.'
                    : 'Share the full room code or QR link — relays match peers automatically.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Lock className="accent-text mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {lang === 'si'
                    ? 'කාමරයකට එක් සත්කාරකයෙකු පමණක් අවසර ලබන අතර සාමාජිකයන්ට සත්කාරක පාලන භාවිත කළ නොහැක.'
                    : 'Strict 1-Host rule ensures joiners connect cleanly without conflicting host controls.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="accent-text mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {lang === 'si'
                    ? 'නොමිලේ ප්‍රතිසම්ප්‍රේෂණ සේවාදායක මඟින් දැඩි ජාල බාධක මඟහරවා සම්බන්ධතාව සුරකී.'
                    : 'Built-in multi-transport TURN relays resolve strict firewalls automatically.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Headphones className="accent-text mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {lang === 'si'
                    ? 'ශ්‍රව්‍ය පමණක් සමගාමී අධ්‍යයනය, කාල රාමු සමමුහුර්තනය හා සජීවී සංගීත සෙවුම.'
                    : 'Audio-only co-study calls, shared time frames, live chat & synced music search.'}
                </span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Room Top Bar */}
      <section className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                {bd.mode === 'call'
                  ? lang === 'si'
                    ? 'හඬ අධ්‍යයන ඇමතුම'
                    : 'Audio Study Call'
                  : lang === 'si'
                    ? 'නිශ්ශබ්ද අධ්‍යයනය'
                    : 'Silent Co-Study'}
              </span>
              <span>·</span>
              <span
                className={`inline-flex items-center gap-1 font-mono ${
                  openRelaysCount > 0 ? 'text-emerald-500' : 'text-amber-500'
                }`}
                title={bd.iceDiagnostic}
              >
                <Radio className="h-3 w-3" />
                {lang === 'si'
                  ? `සම්බන්ධක ${openRelaysCount}/${bd.relayStatuses.length || bd.relayUrls.length}`
                  : `${openRelaysCount}/${bd.relayStatuses.length || bd.relayUrls.length} relays`}
              </span>
              <span>·</span>
              <button
                type="button"
                onClick={() => setShowProofDrawer((v) => !v)}
                className={`inline-flex items-center gap-1 hover:underline ${
                  auditVerdict.empty
                    ? 'text-slate-500 dark:text-slate-400'
                    : auditVerdict.valid
                      ? 'text-emerald-500'
                      : 'text-rose-500'
                }`}
                title={lang === 'si' ? 'හවුල්කරු සත්‍යාපන ලාච්චුව' : 'Open Partner Proof Verifier'}
              >
                <ShieldCheck className="h-3 w-3" />
                {auditVerdict.empty
                  ? lang === 'si'
                    ? 'වාර්තා 0'
                    : '0 logged'
                  : lang === 'si'
                    ? `${auditVerdict.length} ${auditVerdict.valid ? 'සත්‍යාපිත' : 'පරීක්ෂාව'}`
                    : `${auditVerdict.length} ${auditVerdict.valid ? 'verified' : 'check'}`}
              </button>
            </div>
            <div className="row-wrap">
              <span className="font-mono text-base font-bold text-slate-900 dark:text-white break-all">
                {bd.effectiveRoomId || bd.roomCode}
              </span>
              <button
                type="button"
                onClick={() => {
                  const shareCode = bd.effectiveRoomId || bd.roomCode;
                  copyToken('header_room_code', shareCode);
                  ctx.showToast(
                    shareCode.includes('~')
                      ? lang === 'si'
                        ? 'මිතුරන්ට එක්වීමට සම්පූර්ණ සත්කාරක කාමර කේතය පිටපත් විය.'
                        : 'Copied full Host Room ID for friends to join.'
                      : lang === 'si'
                        ? 'කාමර කේතය පිටපත් විය.'
                        : 'Copied Room Code.'
                  );
                }}
                title={t('room.shareCode')}
                className="glass-subtle inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] text-slate-600 hover:brightness-110 dark:text-slate-300"
              >
                {copiedId === 'header_room_code' ? (
                  <Check className="h-2.5 w-2.5 text-emerald-500" />
                ) : (
                  <Copy className="h-2.5 w-2.5" />
                )}
                {t('common.copy')}
              </button>
              {selfIsAdmin && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                  <Crown className="h-2.5 w-2.5" />
                  {t('room.hostBadge')}
                </span>
              )}
              {bd.roomPassword && (
                <span
                  title={lang === 'si' ? 'රහස් කේත ආරක්ෂණය සක්‍රීයයි' : 'Encrypted room passphrase active'}
                  className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-300"
                >
                  <Lock className="h-2.5 w-2.5" />
                  {lang === 'si' ? 'රහස්‍ය' : 'E2EE'}
                </span>
              )}
              <span className="muted-xs">
                · {t('room.peersOnline', { count: bd.peers.length + 1 })}
              </span>
            </div>
          </div>
        </div>

        <div className="row-wrap">
          <div className="glass-subtle inline-flex rounded-xl p-1 text-xs">
            {(['silent', 'call'] as BodyDoublingMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => void bd.switchRoomMode(m)}
                className={`rounded-lg px-3 py-1 font-medium transition-colors whitespace-nowrap ${
                  bd.mode === m
                    ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {m === 'silent'
                  ? lang === 'si'
                    ? 'නිශ්ශබ්ද'
                    : 'Silent'
                  : lang === 'si'
                    ? 'හඬ ඇමතුම'
                    : 'Audio Call'}
              </button>
            ))}
          </div>

          {bd.mode === 'call' && (
            <button
              type="button"
              onClick={bd.toggleMic}
              className={`rounded-lg p-2 text-xs ${
                bd.micEnabled
                  ? 'glass-subtle text-slate-800 dark:text-slate-100'
                  : 'bg-rose-600 text-white'
              }`}
              title={
                bd.micEnabled
                  ? lang === 'si'
                    ? 'මයික්‍රෆෝනය නිහඬ කරන්න'
                    : 'Mute mic'
                  : lang === 'si'
                    ? 'මයික්‍රෆෝනය සක්‍රීය කරන්න'
                    : 'Unmute mic'
              }
            >
              {bd.micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => bd.setRemoteMuted(!bd.remoteMuted)}
            className={`rounded-lg p-2 text-xs ${
              effectiveAudioMuted
                ? 'bg-amber-600 text-white'
                : 'glass-subtle text-slate-800 dark:text-slate-100'
            }`}
            title={
              effectiveAudioMuted
                ? lang === 'si'
                  ? 'කාමර ශබ්දය නිහඬ කර ඇත'
                  : 'Room speaker muted'
                : lang === 'si'
                  ? 'කාමර ශබ්දය නිහඬ කරන්න'
                  : 'Mute room speaker audio'
            }
          >
            {effectiveAudioMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowInviteQr((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold whitespace-nowrap ${
              showInviteQr
                ? 'bg-[var(--accent-soft)] accent-text'
                : 'glass-subtle text-slate-700 dark:text-slate-200'
            }`}
            title={t('room.copyInvite')}
          >
            <QrCode className="h-4 w-4" />
            {lang === 'si' ? 'ආරාධනා' : 'Invite'}
          </button>

          <button
            type="button"
            onClick={() => setShowNetworkConfig((v) => !v)}
            className={`rounded-lg p-2 text-xs ${
              showNetworkConfig
                ? 'bg-[var(--accent-soft)] accent-text'
                : 'glass-subtle text-slate-700 dark:text-slate-200'
            }`}
            title={t('room.relaysIce')}
          >
            <Settings2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={bd.leaveRoom}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t('common.leave')}
          </button>
        </div>
      </section>

      <AnimatePresence>
        {showInviteQr && (
          <motion.div
            initial={isReduced ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={isReduced ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: isReduced ? 0.01 : 0.16 }}
            className="overflow-hidden"
          >
            <InviteLinkQrCard
              inviteUrl={inviteUrl}
              effectiveRoomId={bd.effectiveRoomId || bd.roomCode}
              onCopy={copyToken}
              copiedId={copiedId}
              onClose={() => setShowInviteQr(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {networkConfigDrawer}
      {proofDrawer}

      {bd.lastNudge && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-900 dark:text-sky-200">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 shrink-0 text-sky-500" />
            <span>
              <strong className="font-semibold">{bd.lastNudge.fromName}:</strong>{' '}
              {bd.lastNudge.message}
            </span>
          </div>
          <button
            type="button"
            onClick={bd.dismissNudge}
            aria-label={t('common.close')}
            className="rounded p-1 hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {(bd.mediaError || bd.roomError) && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-700 dark:text-amber-300">
          <span>{bd.roomError || bd.mediaError}</span>
          {bd.roomError && (
            <button type="button" onClick={bd.clearRoomError} aria-label={t('common.close')}>
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 @3xl:grid-cols-12">
        {/* Left 7 cols */}
        <div className="min-w-0 space-y-5 @3xl:col-span-7">
          {/* Audio-Only Presence + Live Goals + Emotes */}
          <section className="glass-panel relative overflow-hidden rounded-2xl p-5 space-y-4">
            {bd.emoteStyle !== 'off' && (
              <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
                <AnimatePresence>
                  {bd.emotes.map((em) => {
                    const animProps = isReduced
                      ? { initial: { opacity: 0.9 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
                      : bd.emoteStyle === 'burst'
                        ? {
                            initial: { opacity: 0, scale: 0.4, y: 0 },
                            animate: { opacity: 1, scale: [0.4, 1.35, 1], y: -56 },
                            exit: { opacity: 0, scale: 0.7, y: -90 },
                          }
                        : bd.emoteStyle === 'subtle'
                          ? {
                              initial: { opacity: 0, y: 4 },
                              animate: { opacity: 0.9, y: -12 },
                              exit: { opacity: 0, y: -20 },
                            }
                          : {
                              initial: { opacity: 0, y: 12, scale: 0.85 },
                              animate: { opacity: 1, y: -88, scale: 1.05 },
                              exit: { opacity: 0, y: -130, scale: 0.9 },
                            };
                    return (
                      <motion.div
                        key={em.id}
                        style={{ left: `${em.leftPct}%` }}
                        initial={animProps.initial}
                        animate={animProps.animate}
                        exit={animProps.exit}
                        transition={{ duration: isReduced ? 0.1 : 1.15, ease: 'easeOut' }}
                        className="absolute bottom-6 text-center"
                      >
                        <div className="text-2xl drop-shadow">{em.emoji}</div>
                        <div className="rounded bg-slate-950/75 px-1.5 py-0.5 text-[10px] text-white whitespace-nowrap">
                          {em.senderName}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Self Card */}
              <div
                className={`glass-subtle rounded-xl border p-3 space-y-2 transition-shadow ${
                  bd.localAudioLevel > 0.06 && bd.mode === 'call' && bd.micEnabled
                    ? 'border-emerald-500/70 ring-1 ring-emerald-500/35'
                    : 'border-slate-300/60 dark:border-white/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                        bd.mode === 'call'
                          ? bd.localAudioLevel > 0.06 && bd.micEnabled
                            ? 'bg-emerald-500 text-white shadow-sm'
                            : 'bg-emerald-500/20 text-emerald-500'
                          : 'bg-[var(--accent-soft)] accent-text'
                      }`}
                    >
                      {bd.mode === 'call' ? (
                        bd.micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />
                      ) : (
                        <Headphones className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {bd.displayName} ({lang === 'si' ? 'ඔබ' : 'You'})
                      </div>
                      <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {bd.mode === 'call'
                          ? bd.micEnabled
                            ? lang === 'si'
                              ? 'මයික්‍රෆෝනය සක්‍රීයයි'
                              : 'Mic live'
                            : lang === 'si'
                              ? 'මයික්‍රෆෝනය නිහඬයි'
                              : 'Mic muted'
                          : lang === 'si'
                            ? 'නිශ්ශබ්ද අවධානය'
                            : 'Silent focus'}
                        {bd.selfInfo?.userId ? ` · ${bd.selfInfo.userId.slice(0, 6)}` : ''}
                      </div>
                    </div>
                  </div>
                  {auditVerdict.valid && (
                    <span className="font-mono text-[10px] text-emerald-500">
                      {lang === 'si' ? `සත්‍යාපිත ${auditVerdict.length}` : `${auditVerdict.length} verified`}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={bd.studyGoal}
                  onChange={(e) => bd.updateMyPresence({ goal: e.target.value })}
                  placeholder={lang === 'si' ? 'වත්මන් අධ්‍යයන ඉලක්කය බෙදාගන්න…' : 'Broadcast current focus goal…'}
                  className="w-full rounded-lg border border-slate-300/60 bg-white/75 px-2.5 py-1 text-[11px] text-slate-900 dark:border-white/10 dark:bg-slate-950/50 dark:text-slate-100"
                />
              </div>

              {bd.peers.length === 0 ? (
                <div className="glass-subtle flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300/60 px-3 py-4 text-center text-xs text-slate-500 dark:border-white/15 dark:text-slate-400">
                  <span>{t('room.waitingPeers')}</span>
                  <strong className="mt-1 font-mono text-slate-700 dark:text-slate-200 break-all">
                    {bd.effectiveRoomId || bd.roomCode}
                  </strong>
                  <button
                    type="button"
                    onClick={() => copyToken('quick_invite', inviteUrl)}
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold accent-text hover:underline"
                  >
                    {copiedId === 'quick_invite' ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
                    {copiedId === 'quick_invite' ? t('common.copied') : t('room.copyInvite')}
                  </button>
                </div>
              ) : (
                bd.peers.map((p) => (
                  <AudioPeerCard
                    key={p.peerId}
                    peer={p}
                    muted={effectiveAudioMuted}
                    selfIsAdmin={selfIsAdmin}
                    onNudge={(pid) => {
                      void bd.nudgePeer(pid).then((ok) => {
                        if (ok) {
                          ctx.showToast(
                            lang === 'si'
                              ? `${p.name} වෙත අවධාන සිහිකැඳවීමක් යවන ලදී.`
                              : `Sent focus nudge to ${p.name}.`
                          );
                        }
                      });
                    }}
                    onVerifyAudit={(pid) => void bd.verifyPeerLiveAudit(pid)}
                    onBan={(uid) => void bd.banPeer(uid)}
                  />
                ))
              )}
            </div>

            <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-3 dark:border-white/10">
              <div className="row-wrap">
                <span className="muted-xs">
                  {lang === 'si' ? 'හැඟීම්' : 'Emotes'}
                </span>
                <div className="glass-subtle inline-flex rounded-lg p-0.5 text-[10px]">
                  {(['float', 'burst', 'subtle', 'off'] as EmoteStyle[]).map((st) => {
                    const stLabel =
                      lang === 'si'
                        ? st === 'float'
                          ? 'පාවෙන'
                          : st === 'burst'
                            ? 'පිපිරුම්'
                            : st === 'subtle'
                              ? 'සියුම්'
                              : 'අක්‍රීය'
                        : st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => bd.setEmoteStyle(st)}
                        className={`rounded px-1.5 py-0.5 capitalize font-medium whitespace-nowrap ${
                          bd.emoteStyle === st
                            ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {stLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {EMOTE_LIST.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => bd.sendEmote(em)}
                    className="glass-subtle rounded-lg px-2 py-1 text-base transition-transform hover:scale-110"
                  >
                    {em}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker((v) => !v)}
                  title={lang === 'si' ? 'තවත් හැඟීම් සංකේත' : 'More emojis'}
                  aria-label={lang === 'si' ? 'හැඟීම් සංකේත' : 'Toggle emoji picker'}
                  className={`rounded-lg p-1.5 ${
                    showEmojiPicker
                      ? 'accent-btn'
                      : 'glass-subtle text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Smile className="h-4 w-4" />
                </button>
              </div>

              {showEmojiPicker && (
                <div className="glass-panel mt-2 w-full rounded-xl border border-slate-300/60 p-3 space-y-2 dark:border-white/15">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      {lang === 'si' ? 'ප්‍රතිචාර සංකේත' : 'Emoji Reactions'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker(false)}
                      aria-label={t('common.close')}
                      className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {EMOJI_PICKER_GROUPS.map((grp) => {
                      const grpLabel =
                        lang === 'si'
                          ? grp.label === 'Study'
                            ? 'අධ්‍යයන'
                            : grp.label === 'Energy'
                              ? 'ශක්තිය'
                              : 'ප්‍රශංසා'
                          : grp.label;
                      return (
                        <div key={grp.label} className="flex flex-wrap items-center gap-1">
                          <span className="w-14 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            {grpLabel}
                          </span>
                          {grp.emojis.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => {
                                bd.sendEmote(em);
                                setShowEmojiPicker(false);
                              }}
                              className="glass-subtle rounded px-1.5 py-0.5 text-sm hover:scale-110"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Shared Synced Study Timer + Selectable Time Frame */}
          <section className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{t('room.timeFrame')}</span>
                  {bd.timer.startClock && bd.timer.endClock && (
                    <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-800 dark:text-white">
                      {bd.timer.startClock} – {bd.timer.endClock}
                    </span>
                  )}
                  {bd.hostTimerLocked && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                      <Lock className="h-2.5 w-2.5" />
                      {lang === 'si' ? 'සත්කාරක අගුල' : 'Host-Locked'}
                    </span>
                  )}
                </div>
                <div className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {fmtMinSec(bd.timer.remainingSec)}
                </div>
              </div>
              <div className="row-wrap">
                {selfIsAdmin && (
                  <button
                    type="button"
                    onClick={() => void bd.toggleHostTimerLock()}
                    title={
                      bd.hostTimerLocked
                        ? lang === 'si'
                          ? 'සියලු දෙනාට කාල ගණකය විවෘත කරන්න'
                          : 'Unlock timer for all peers'
                        : lang === 'si'
                          ? 'සත්කාරකට පමණක් කාල ගණකය අගුළු දමන්න'
                          : 'Lock timer to Host only'
                    }
                    className={`rounded-xl p-2 text-xs ${
                      bd.hostTimerLocked
                        ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                        : 'glass-subtle text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {bd.hostTimerLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                  </button>
                )}
                <button
                  type="button"
                  disabled={bd.hostTimerLocked && !selfIsAdmin}
                  onClick={() => bd.updateSyncedTimer({ running: !bd.timer.running })}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-45 whitespace-nowrap ${
                    bd.timer.running ? 'bg-amber-600 text-white' : 'accent-btn'
                  }`}
                >
                  {bd.timer.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {bd.timer.running ? t('common.pause') : t('common.start')}
                </button>
                <button
                  type="button"
                  disabled={bd.hostTimerLocked && !selfIsAdmin}
                  onClick={() =>
                    bd.updateSyncedTimer({ running: false, remainingSec: bd.timer.durationSec })
                  }
                  className="glass-subtle rounded-xl p-2 text-slate-700 disabled:opacity-45 dark:text-slate-200"
                  title={t('room.resetTimer')}
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="row-wrap">
              <div className="glass-subtle inline-flex flex-wrap gap-1 rounded-xl p-1 text-xs">
                {[15, 25, 45, 60, 90, 120, 180].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    disabled={bd.hostTimerLocked && !selfIsAdmin}
                    onClick={() => {
                      const s = nowClockHHMM();
                      const e = addMinutesClock(s, mins);
                      setFrameStartClock(s);
                      setFrameEndClock(e);
                      setCustomTimerMin(String(mins));
                      bd.updateSyncedTimer({
                        running: false,
                        durationSec: mins * 60,
                        remainingSec: mins * 60,
                        startClock: s,
                        endClock: e,
                        timeFrameLabel: `${s}–${e}`,
                      });
                    }}
                    className={`rounded-lg border px-2.5 py-1 font-mono font-semibold tabular-nums transition-all duration-200 disabled:opacity-45 whitespace-nowrap ${
                      bd.timer.durationSec === mins * 60
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                        : 'border-transparent text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {mins}{t('common.minutesShort')}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const mins = clamp(Math.round(Number(customTimerMin) || 25), 1, 360);
                  const s = frameStartClock || nowClockHHMM();
                  const endStr = addMinutesClock(s, mins);
                  setCustomTimerMin(String(mins));
                  setFrameEndClock(endStr);
                  bd.updateSyncedTimer({
                    running: false,
                    durationSec: mins * 60,
                    remainingSec: mins * 60,
                    startClock: s,
                    endClock: endStr,
                    timeFrameLabel: `${s}–${endStr}`,
                  });
                }}
                className="inline-flex items-center gap-1.5 text-xs"
              >
                <input
                  type="number"
                  min={1}
                  max={360}
                  disabled={bd.hostTimerLocked && !selfIsAdmin}
                  value={customTimerMin}
                  onChange={(e) => setCustomTimerMin(e.target.value)}
                  aria-label={t('common.duration')}
                  className="w-16 rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs tabular-nums text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
                <span className="muted-2xs">{t('common.min')}</span>
                <button
                  type="submit"
                  disabled={bd.hostTimerLocked && !selfIsAdmin}
                  className="glass-subtle rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 hover:brightness-110 disabled:opacity-45 dark:text-slate-200 whitespace-nowrap"
                >
                  {t('common.apply')}
                </button>
              </form>
            </div>

            {/* Clock-based Time Frame Selector */}
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/50 pt-2.5 text-xs dark:border-white/10">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {t('room.timeFrame')}:
              </span>
              <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span>{t('room.startClock')}</span>
                <input
                  type="time"
                  disabled={bd.hostTimerLocked && !selfIsAdmin}
                  value={frameStartClock}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setFrameStartClock(nextStart);
                    if (nextStart && frameEndClock) {
                      setCustomTimerMin(String(diffClockMinutesRoom(nextStart, frameEndClock)));
                    }
                  }}
                  className="rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span>{t('room.endClock')}</span>
                <input
                  type="time"
                  disabled={bd.hostTimerLocked && !selfIsAdmin}
                  value={frameEndClock}
                  onChange={(e) => {
                    const nextEnd = e.target.value;
                    setFrameEndClock(nextEnd);
                    if (frameStartClock && nextEnd) {
                      setCustomTimerMin(String(diffClockMinutesRoom(frameStartClock, nextEnd)));
                    }
                  }}
                  className="rounded-lg border border-slate-300/70 bg-white/80 px-2 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </label>
              <button
                type="button"
                disabled={bd.hostTimerLocked && !selfIsAdmin}
                onClick={() => {
                  const mins = diffClockMinutesRoom(frameStartClock, frameEndClock);
                  setCustomTimerMin(String(mins));
                  bd.updateSyncedTimer({
                    running: false,
                    durationSec: mins * 60,
                    remainingSec: mins * 60,
                    startClock: frameStartClock,
                    endClock: frameEndClock,
                    timeFrameLabel: `${frameStartClock}–${frameEndClock}`,
                  });
                }}
                className="accent-btn rounded-lg px-3 py-1 text-xs font-semibold disabled:opacity-45 whitespace-nowrap"
              >
                {t('room.applyTimeFrame')}
              </button>
            </div>
          </section>

          {/* Audio-Only Music Search & Synced Player (Zero Video Stage) */}
          <section className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="row-between">
              <div className="section-heading">
                <Music2 className="accent-text h-4 w-4 shrink-0" />
                <span>{t('room.musicTitle')}</span>
              </div>
              {parsedYt && (
                <button
                  type="button"
                  disabled={Boolean(ctx.globalMuted) || bundleLocked}
                  onClick={() => {
                    if (bundleLocked) return;
                    setMusicPlaying((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-45 whitespace-nowrap ${
                    musicPlaying && !ctx.globalMuted && !bundleLocked
                      ? 'bg-rose-600 text-white hover:bg-rose-500'
                      : 'accent-btn'
                  }`}
                >
                  {bundleLocked ? (
                    <Lock className="h-3.5 w-3.5" />
                  ) : musicPlaying && !ctx.globalMuted ? (
                    <VolumeX className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                  {ctx.globalMuted
                    ? lang === 'si'
                      ? 'නිහඬ කර ඇත'
                      : 'Globally Muted'
                    : bundleLocked
                      ? lang === 'si'
                        ? 'Paper/Workout අරඹන්න'
                        : 'Locked (Start Paper/Workout)'
                      : musicPlaying
                        ? t('common.stop')
                        : lang === 'si'
                          ? 'ශ්‍රව්‍ය අරඹන්න'
                          : 'Play Audio'}
                </button>
              )}
            </div>

            {bundleLocked && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {lang === 'si'
                    ? 'Temptation Bundling සක්‍රීයයි: YouTube ශ්‍රව්‍ය වාදනය කිරීමට ප්‍රශ්න පත්‍ර හෝ ශරීර පුහුණු ව්‍යායාම ටයිමරයක් අරඹන්න.'
                    : 'Temptation Bundling active: start a Past Paper or Strength Training / Workout timer to unlock reward audio.'}
                </span>
              </div>
            )}

            <div className="glass-subtle flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    musicPlaying && !ctx.globalMuted ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                  {bd.ytTrack.title}
                </span>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-slate-500">
                {ctx.globalMuted
                  ? lang === 'si'
                    ? 'නිහඬ'
                    : 'Muted'
                  : musicPlaying
                    ? lang === 'si'
                      ? 'වාදනය වේ'
                      : 'Playing'
                    : t('common.paused')}
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runMusicSearch(ytSearchQuery);
              }}
              className="row-wrap"
            >
              <div className="relative flex-1 min-w-[180px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={ytSearchQuery}
                  onChange={(e) => setYtSearchQuery(e.target.value)}
                  placeholder={t('room.musicPlaceholder')}
                  className="w-full rounded-xl border border-slate-300/70 bg-white/80 py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={ytSearching}
                className="accent-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
              >
                {ytSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                {t('room.musicSearchBtn')}
              </button>
            </form>

            {/* Quick Suggestion Chips */}
            <div className="flex flex-wrap gap-1.5">
              {YOUTUBE_MUSIC_SUGGESTION_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setYtSearchQuery(chip);
                    void runMusicSearch(chip);
                  }}
                  className="glass-subtle rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
                >
                  {chip}
                </button>
              ))}
            </div>

            {ytSearchNote && (
              <div className="muted-2xs">{ytSearchNote}</div>
            )}

            {ytSearchResults.length > 0 && (
              <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                {ytSearchResults.map((tr) => {
                  const isCurrent = bd.ytTrack.input === tr.input;
                  return (
                    <div
                      key={tr.input}
                      className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs ${
                        isCurrent
                          ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                          : 'glass-subtle text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">{tr.title}</div>
                        <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                          {[tr.artist || tr.subtitle || tr.mood || tr.category, tr.durationText]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={bundleLocked}
                        onClick={() => {
                          if (bundleLocked) return;
                          bd.shareYouTubeTrack(tr.input, tr.title);
                          if (!ctx.globalMuted) setMusicPlaying(true);
                        }}
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold disabled:opacity-45 whitespace-nowrap ${
                          isCurrent ? 'accent-btn' : 'glass-panel text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {isCurrent
                          ? lang === 'si'
                            ? 'සමමුහුර්තයි'
                            : 'Synced'
                          : lang === 'si'
                            ? 'වාදනය කරන්න'
                            : 'Sync & Play'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Hidden audio-only stream iframe — never renders visible video */}
            {parsedYt && musicPlaying && !ctx.globalMuted && !bundleLocked && (
              <iframe
                title={`Audio stream: ${bd.ytTrack.title}`}
                src={`${parsedYt.embedUrl}&autoplay=1`}
                referrerPolicy="strict-origin-when-cross-origin"
                allow="autoplay; encrypted-media"
                className="pointer-events-none fixed h-px w-px opacity-0"
              />
            )}
          </section>
        </div>

        {/* Right 5 cols: P2P Mesh Summary + Room Chat */}
        <div className="min-w-0 space-y-5 @3xl:col-span-5">
          <section className="glass-panel rounded-2xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <span className="flex items-center gap-1.5">
                <Radio className="accent-text h-3.5 w-3.5" />
                {lang === 'si' ? 'ජාල සම්බන්ධතා තත්ත්වය' : 'Mesh Network Telemetry'}
              </span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {bd.topology
                  ? lang === 'si'
                    ? `සෘජු ${bd.topology.directPeerIds.length} · ජාලයේ ${bd.topology.roomPeerIds.length}`
                    : `${bd.topology.directPeerIds.length} direct · ${bd.topology.roomPeerIds.length} in mesh`
                  : lang === 'si'
                    ? 'ජාලය සූදානම් වෙමින්'
                    : 'Mesh warming up'}
              </span>
            </div>
            {bd.topology && (
              <div className="grid grid-cols-3 gap-2 text-center font-mono text-[11px]">
                <div className="glass-subtle rounded-lg px-2 py-1.5">
                  <div className="text-[10px] text-slate-500">
                    {lang === 'si' ? 'යැවූ' : 'Sent'}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {bd.topology.stats.messagesSent}
                  </div>
                </div>
                <div className="glass-subtle rounded-lg px-2 py-1.5">
                  <div className="text-[10px] text-slate-500">
                    {lang === 'si' ? 'ලැබුණු' : 'Recv'}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {bd.topology.stats.messagesReceived}
                  </div>
                </div>
                <div className="glass-subtle rounded-lg px-2 py-1.5">
                  <div className="text-[10px] text-slate-500">
                    {lang === 'si' ? 'ප්‍රතිසම්ප්‍රේෂණ' : 'Relayed'}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {bd.topology.stats.messagesForwarded}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Room Chat */}
          <section className="glass-panel flex h-[380px] flex-col rounded-2xl p-5">
            <h4 className="border-b border-slate-200/60 pb-2 text-sm font-semibold text-slate-900 dark:border-white/10 dark:text-slate-100">
              {t('room.chatTitle')}
            </h4>
            <div className="learnos-scroll my-2.5 flex-1 space-y-2 overflow-y-auto pr-1 text-xs">
              {bd.chatMessages.length === 0 ? (
                <p className="text-slate-500 dark:text-slate-400">
                  {lang === 'si' ? 'ඔබගේ අධ්‍යයන ඉලක්කය බෙදාගන්න…' : 'Share your sprint goal…'}
                </p>
              ) : (
                bd.chatMessages.map((m) => {
                  const mine =
                    m.senderId === bd.myPeerId ||
                    (Boolean(bd.selfInfo?.userId) && m.senderUserId === bd.selfInfo?.userId);
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl px-3 py-2 ${
                        mine
                          ? 'ml-6 bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                          : 'glass-subtle mr-6 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold opacity-70">
                        <span>{m.senderName}</span>
                        <span className="font-mono">
                          {new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div className="mt-0.5 break-words">{m.text}</div>
                    </div>
                  );
                })
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                bd.sendChat(chatInput);
                setChatInput('');
              }}
              className="flex items-center gap-2 border-t border-slate-200/60 pt-2.5 dark:border-white/10"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={t('room.chatPlaceholder')}
                className="flex-1 rounded-xl border border-slate-300/70 bg-white/80 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
              <button type="submit" aria-label={t('room.send')} className="accent-btn rounded-xl p-2">
                <Send className="h-4 w-4" />
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
};

export const bodyDoublingToolPlugin: ToolPlugin = {
  id: 'body_doubling',
  name: 'Study Rooms',
  shortName: 'Rooms',
  subtitle: 'Parallel peer timer, audio & verified logs',
  description:
    'Peer-to-peer study rooms with strict 1-host control, built-in NAT traversal relays, shared study time frames, audio-only calls, and music search.',
  category: 'social',
  icon: Users,
  defaultEnabled: false,
  getStatus: ({ bodyDoubling }) => ({
    label: bodyDoubling.inRoom
      ? bodyDoubling.peers.length > 0
        ? `${bodyDoubling.peers.length + 1}`
        : bodyDoubling.effectiveRoomId || bodyDoubling.roomCode
      : '',
    active: bodyDoubling.inRoom,
  }),
  render: (ctx) => <BodyDoublingPanel ctx={ctx} />,
};
