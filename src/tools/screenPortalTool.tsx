import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cast,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Keyboard,
  Monitor,
  MonitorSmartphone,
  MousePointer2,
  PictureInPicture2,
  Plus,
  QrCode,
  Radio,
  Send,
  Shield,
  ShieldAlert,
  Square,
  Terminal,
  Trash2,
  Wifi,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useI18n } from '../hooks/useI18n.ts';
import { focus } from '../commands/index.ts';
import {
  isSafeHttpUrl,
  mapClientPointToVideoNorm,
  sanitizePortalInputEvent,
  type PortalInputEvent,
  type PortalPeerState,
} from '../lib/portalProtocol.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';

type PortalMode = 'capture' | 'embed' | 'viewer';

interface PortalBookmark {
  id: string;
  label: string;
  url: string;
  mode?: 'capture' | 'embed';
}

interface PortalSessionCreds {
  roomId: string;
  hostToken: string;
  viewerToken: string;
  agentToken: string;
}

const DEFAULT_PORTAL_PRESETS: PortalBookmark[] = [
  { id: 'preset_chatgpt', label: 'ChatGPT', url: 'https://chatgpt.com', mode: 'capture' },
  { id: 'preset_claude', label: 'Claude', url: 'https://claude.ai', mode: 'capture' },
  { id: 'preset_perplexity', label: 'Perplexity', url: 'https://www.perplexity.ai', mode: 'capture' },
  { id: 'preset_desmos', label: 'Desmos Graphing', url: 'https://www.desmos.com/calculator', mode: 'embed' },
  { id: 'preset_geogebra', label: 'GeoGebra', url: 'https://www.geogebra.org/classic', mode: 'embed' },
];

const PROMPT_TEMPLATES = [
  {
    id: 'explain_steps',
    en: 'Explain step-by-step',
    si: 'පියවරෙන් පියවර පැහැදිලි කරන්න',
    body: 'Walk me through this concept step-by-step using clear derivations and check my understanding with one follow-up question.',
  },
  {
    id: 'check_work',
    en: 'Check my working',
    si: 'මගේ ගණනය පරීක්ෂා කරන්න',
    body: 'Inspect my working above carefully. Point out only the first line where a mistake or wrong assumption occurs, without spoiling the final answer.',
  },
  {
    id: 'al_quiz',
    en: '5-min rapid drill',
    si: 'මිනිත්තු 5 පුහුණු ප්‍රශ්න',
    body: 'Give me 3 A/L-level conceptual questions on this topic, one at a time, and wait for my answer before revealing the marking scheme.',
  },
];

function getPortalWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/portal`;
}

export const ScreenPortalPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';

  const [mode, setMode] = useState<PortalMode>('capture');
  const [selectedUrl, setSelectedUrl] = useState<string>('https://chatgpt.com');
  const [newLabel, setNewLabel] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newBookmarkMode, setNewBookmarkMode] = useState<'capture' | 'embed'>('capture');

  // ScreenCapture media stream state
  const [capturing, setCapturing] = useState(false);
  const [captureLabel, setCaptureLabel] = useState('');
  const [videoDims, setVideoDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [pipActive, setPipActive] = useState(false);

  // Interactive control surface state
  const [capturePointerMove, setCapturePointerMove] = useState(false);
  const [captureKeyboard, setCaptureKeyboard] = useState(false);
  const [stageFocused, setStageFocused] = useState(false);
  const [crosshair, setCrosshair] = useState<{ nx: number; ny: number; inside: boolean } | null>(null);
  const [promptDraft, setPromptDraft] = useState('');
  const [eventLog, setEventLog] = useState<Array<{ id: string; summary: string; via: string; ts: number }>>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // WebSocket + WebRTC bridge state
  const [sessionCreds, setSessionCreds] = useState<PortalSessionCreds | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [dcOpen, setDcOpen] = useState(false);
  const [peerState, setPeerState] = useState<PortalPeerState | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [showAgentSetup, setShowAgentSetup] = useState(false);
  const [bridgeError, setBridgeError] = useState<string | null>(null);

  // Companion Viewer credentials (for second device / tab)
  const [viewerRoomInput, setViewerRoomInput] = useState('');
  const [viewerTokenInput, setViewerTokenInput] = useState('');
  const [viewerConnecting, setViewerConnecting] = useState(false);
  const [viewerHasRemoteStream, setViewerHasRemoteStream] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const hostPcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const hostDcsRef = useRef<Map<string, RTCDataChannel>>(new Map());
  const lastMoveSentRef = useRef<number>(0);

  const customBookmarks: PortalBookmark[] = useMemo(
    () => (Array.isArray(ctx.db.portalBookmarks) ? ctx.db.portalBookmarks : []),
    [ctx.db.portalBookmarks]
  );

  const allBookmarks = useMemo(
    () => [...DEFAULT_PORTAL_PRESETS, ...customBookmarks],
    [customBookmarks]
  );

  const pushEventLog = useCallback((summary: string, via: string) => {
    setEventLog((prev) => [
      { id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, summary, via, ts: Date.now() },
      ...prev.slice(0, 17),
    ]);
  }, []);

  const copyText = useCallback(
    async (key: string, value: string, toastMsg: string) => {
      try {
        await navigator.clipboard.writeText(value);
        setCopiedKey(key);
        ctx.showToast(toastMsg);
        window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600);
      } catch {
        ctx.showToast(isSi ? 'පසුරු පුවරුවට පිටපත් කළ නොහැක.' : 'Clipboard copy blocked.');
      }
    },
    [ctx, isSi]
  );

  const refreshHostDcOpen = useCallback(() => {
    const anyOpen = Array.from(hostDcsRef.current.values()).some(
      (dc) => dc.readyState === 'open'
    );
    setDcOpen(anyOpen || dcRef.current?.readyState === 'open');
  }, []);

  const closeHostPeer = useCallback(
    (viewerId: string) => {
      try {
        hostDcsRef.current.get(viewerId)?.close();
      } catch {
        // ignore
      }
      hostDcsRef.current.delete(viewerId);
      try {
        hostPcsRef.current.get(viewerId)?.close();
      } catch {
        // ignore
      }
      hostPcsRef.current.delete(viewerId);
      refreshHostDcOpen();
    },
    [refreshHostDcOpen]
  );

  const closeBridgeConnections = useCallback(() => {
    for (const dc of hostDcsRef.current.values()) {
      try {
        dc.close();
      } catch {
        // ignore
      }
    }
    hostDcsRef.current.clear();
    for (const pc of hostPcsRef.current.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    hostPcsRef.current.clear();
    try {
      dcRef.current?.close();
    } catch {
      // ignore
    }
    dcRef.current = null;
    setDcOpen(false);
    try {
      pcRef.current?.close();
    } catch {
      // ignore
    }
    pcRef.current = null;
    try {
      wsRef.current?.close();
    } catch {
      // ignore
    }
    wsRef.current = null;
    setWsConnected(false);
    setPeerState(null);
    setViewerHasRemoteStream(false);
  }, []);

  const stopCapture = useCallback(() => {
    const s = streamRef.current;
    if (s) {
      for (const tr of s.getTracks()) tr.stop();
      streamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    setCapturing(false);
    setCaptureLabel('');
    setVideoDims({ w: 0, h: 0 });
    setPipActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCapture();
      closeBridgeConnections();
    };
  }, [stopCapture, closeBridgeConnections]);

  // Support opening directly into Companion Viewer from `#portal=...` QR link
  useEffect(() => {
    try {
      const hash = window.location.hash || '';
      if (!hash.startsWith('#portal=')) return;
      const raw = decodeURIComponent(hash.slice('#portal='.length));
      const parsed = JSON.parse(raw) as { room?: string; token?: string };
      if (parsed.room && parsed.token) {
        setMode('viewer');
        setViewerRoomInput(parsed.room.toUpperCase());
        setViewerTokenInput(parsed.token);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    } catch {
      // Ignore malformed hash
    }
  }, []);

  // Re-attach captured MediaStream to <video> whenever mode returns to 'capture'
  useEffect(() => {
    if (mode === 'capture' && localVideoRef.current && streamRef.current) {
      localVideoRef.current.srcObject = streamRef.current;
      void localVideoRef.current.play().catch(() => undefined);
    }
  }, [mode, capturing]);

  const sendPortalEvent = useCallback(
    (rawEvt: Omit<PortalInputEvent, 'ts'>) => {
      const evt = sanitizePortalInputEvent({ ...rawEvt, ts: Date.now() });
      if (!evt) return;

      let via = 'local';
      // 1. Prefer low-latency WebRTC DataChannel when Viewer -> Host channel is open
      if (dcRef.current && dcRef.current.readyState === 'open' && mode === 'viewer') {
        try {
          dcRef.current.send(JSON.stringify({ type: 'portal_input', event: evt }));
          via = 'webrtc-dc';
        } catch {
          // Fall back to WebSocket below
        }
      }
      // 2. Send over authenticated WebSocket /ws/portal to server relay -> host agent
      if (via === 'local' && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'portal_input', event: evt }));
        via = 'ws';
      }

      if (evt.type !== 'pointer_move') {
        const desc =
          evt.type === 'text_paste'
            ? `paste("${(evt.text || '').slice(0, 26)}${(evt.text || '').length > 26 ? '…' : ''}")`
            : evt.type === 'key_down' || evt.type === 'key_up'
              ? `${evt.type} [${evt.key}]`
              : evt.type === 'panic_disarm'
                ? 'PANIC DISARM'
                : `${evt.type} (${evt.nx?.toFixed(3)}, ${evt.ny?.toFixed(3)})`;
        pushEventLog(desc, via);
      }
    },
    [mode, pushEventLog]
  );

  // Start Host WebRTC + WebSocket bridge per viewerId
  const setupHostRtcForViewer = useCallback(
    (ws: WebSocket, viewerId: string) => {
      closeHostPeer(viewerId);
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      hostPcsRef.current.set(viewerId, pc);

      const stream = streamRef.current;
      if (stream) {
        for (const track of stream.getTracks()) {
          pc.addTrack(track, stream);
        }
      }

      const dc = pc.createDataChannel('portal-input', { ordered: true });
      hostDcsRef.current.set(viewerId, dc);
      dc.onopen = () => refreshHostDcOpen();
      dc.onclose = () => refreshHostDcOpen();
      dc.onmessage = (msgEv) => {
        try {
          const msg = JSON.parse(String(msgEv.data)) as { type?: string; event?: unknown };
          if (msg.type === 'portal_input') {
            const safe = sanitizePortalInputEvent(msg.event);
            if (!safe) return;
            // Host forwards DataChannel input directly to native agent over WebSocket
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'portal_input', event: safe }));
            }
            if (safe.type !== 'pointer_move') {
              pushEventLog(`viewer:${safe.type}`, 'webrtc-dc');
            }
          }
        } catch {
          // Ignore malformed DataChannel frame
        }
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate && ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'rtc_ice',
              targetViewerId: viewerId,
              payload: ev.candidate,
            })
          );
        }
      };

      void pc
        .createOffer()
        .then((offer) => pc.setLocalDescription(offer).then(() => offer))
        .then((offer) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: 'rtc_offer',
                targetViewerId: viewerId,
                payload: offer,
              })
            );
          }
        })
        .catch(() => undefined);
    },
    [closeHostPeer, pushEventLog, refreshHostDcOpen]
  );

  const handleCreateBridgeSession = useCallback(async () => {
    setBridgeError(null);
    try {
      closeBridgeConnections();
      const res = await fetch('/api/portal/session', { method: 'POST' });
      if (!res.ok) {
        const msg = isSi
          ? `ද්වාර සේවාදායකය සම්බන්ධ කළ නොහැක (HTTP ${res.status}). මෙම පාලම සඳහා Tantra Nous දේශීය සේවාදායකය / Desktop App ක්‍රියාත්මක විය යුතුය. Screen Capture සහ Embed Frame තවමත් දේශීයව ක්‍රියා කරයි.`
          : `Portal bridge unavailable (HTTP ${res.status}). WebRTC/WS pairing requires the Tantra Nous local server or Desktop app; standalone Screen Capture and Embed Frame continue to work.`;
        setBridgeError(msg);
        ctx.showToast(isSi ? 'සැසිය ආරම්භ කිරීමට නොහැකි විය.' : 'Portal bridge server unavailable.');
        return;
      }
      const creds = (await res.json()) as PortalSessionCreds;
      setSessionCreds(creds);

      const viewerHash = encodeURIComponent(
        JSON.stringify({ room: creds.roomId, token: creds.viewerToken })
      );
      const viewerUrl = `${window.location.origin}${window.location.pathname}#portal=${viewerHash}`;
      const qr = await QRCode.toDataURL(viewerUrl, { width: 176, margin: 1 });
      setQrDataUrl(qr);

      const ws = new WebSocket(getPortalWsUrl());
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        ws.send(
          JSON.stringify({
            type: 'auth',
            roomId: creds.roomId,
            role: 'host',
            token: creds.hostToken,
          })
        );
      });

      ws.addEventListener('message', async (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            viewerId?: string;
            state?: PortalPeerState;
            payload?: unknown;
            event?: PortalInputEvent;
          };
          if (msg.type === 'auth_ok') {
            setWsConnected(true);
            setBridgeError(null);
            ctx.showToast(
              isSi
                ? `ද්වාර කාමරය ${creds.roomId} සම්බන්ධ විය.`
                : `Portal bridge room ${creds.roomId} connected.`
            );
          } else if (msg.type === 'peer_state' && msg.state) {
            setPeerState(msg.state);
            const activeIds = new Set(msg.state.viewerIds || []);
            for (const existingId of Array.from(hostPcsRef.current.keys())) {
              if (!activeIds.has(existingId)) {
                closeHostPeer(existingId);
              }
            }
            for (const vid of activeIds) {
              if (!hostPcsRef.current.has(vid)) {
                setupHostRtcForViewer(ws, vid);
              }
            }
          } else if (msg.type === 'rtc_answer' && msg.payload) {
            const targetPc = msg.viewerId
              ? hostPcsRef.current.get(msg.viewerId)
              : hostPcsRef.current.values().next().value;
            if (targetPc) {
              await targetPc.setRemoteDescription(msg.payload as RTCSessionDescriptionInit);
            }
          } else if (msg.type === 'rtc_ice' && msg.payload) {
            const targetPc = msg.viewerId
              ? hostPcsRef.current.get(msg.viewerId)
              : hostPcsRef.current.values().next().value;
            if (targetPc) {
              await targetPc.addIceCandidate(msg.payload as RTCIceCandidateInit);
            }
          } else if (msg.type === 'portal_input' && msg.event) {
            if (msg.event.type !== 'pointer_move') {
              pushEventLog(`viewer:${msg.event.type}`, 'ws');
            }
          }
        } catch {
          // ignore
        }
      });

      ws.addEventListener('error', () => {
        setBridgeError(
          isSi
            ? 'WebSocket පාලම සම්බන්ධ වීම අසාර්ථක විය. දේශීය සේවාදායකය ක්‍රියාත්මක දැයි පරීක්ෂා කරන්න.'
            : 'WebSocket connection failed. Ensure the local Tantra Nous server is running or use Screen Capture directly.'
        );
      });

      ws.addEventListener('close', () => {
        setWsConnected(false);
      });
    } catch (err) {
      const msg = isSi
        ? 'ද්වාර සේවාදායකයට සම්බන්ධ වීමට නොහැකි විය. Screen Capture තවමත් ක්‍රියා කරයි.'
        : `Could not reach portal server (${err instanceof Error ? err.message : String(err)}). Screen Capture remains usable locally.`;
      setBridgeError(msg);
      ctx.showToast(msg);
    }
  }, [closeBridgeConnections, closeHostPeer, ctx, isSi, pushEventLog, setupHostRtcForViewer]);

  const handleConnectAsViewer = useCallback(async () => {
    const roomId = viewerRoomInput.trim().toUpperCase();
    const token = viewerTokenInput.trim();
    if (!roomId || !token) {
      ctx.showToast(isSi ? 'කාමර කේතය සහ ටෝකනය ඇතුළත් කරන්න.' : 'Enter Room ID and Viewer Token.');
      return;
    }
    setViewerConnecting(true);
    closeBridgeConnections();

    try {
      const ws = new WebSocket(getPortalWsUrl());
      wsRef.current = ws;

      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      pcRef.current = pc;

      pc.ontrack = (trackEv) => {
        const [stream] = trackEv.streams;
        if (stream && remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = stream;
          setViewerHasRemoteStream(true);
          void remoteVideoRef.current.play().catch(() => undefined);
        }
      };

      pc.ondatachannel = (dcEv) => {
        const dc = dcEv.channel;
        dcRef.current = dc;
        dc.onopen = () => setDcOpen(true);
        dc.onclose = () => setDcOpen(false);
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'rtc_ice', payload: ev.candidate }));
        }
      };

      ws.addEventListener('open', () => {
        ws.send(
          JSON.stringify({
            type: 'auth',
            roomId,
            role: 'viewer',
            token,
          })
        );
      });

      ws.addEventListener('message', async (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            state?: PortalPeerState;
            payload?: unknown;
          };
          if (msg.type === 'auth_ok') {
            setWsConnected(true);
            setViewerConnecting(false);
            ctx.showToast(isSi ? 'නරඹන්නා ලෙස සම්බන්ධ විය.' : `Connected to ${roomId} as Viewer.`);
          } else if (msg.type === 'peer_state' && msg.state) {
            setPeerState(msg.state);
          } else if (msg.type === 'rtc_offer' && msg.payload) {
            await pc.setRemoteDescription(msg.payload as RTCSessionDescriptionInit);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            ws.send(JSON.stringify({ type: 'rtc_answer', payload: answer }));
          } else if (msg.type === 'rtc_ice' && msg.payload) {
            await pc.addIceCandidate(msg.payload as RTCIceCandidateInit);
          }
        } catch {
          // ignore
        }
      });

      ws.addEventListener('close', () => {
        setWsConnected(false);
        setViewerConnecting(false);
      });
    } catch (err) {
      setViewerConnecting(false);
      ctx.showToast(`Viewer error: ${String(err)}`);
    }
  }, [closeBridgeConnections, ctx, isSi, viewerRoomInput, viewerTokenInput]);

  const handleStartScreenCapture = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      ctx.showToast(
        isSi
          ? 'මෙම බ්‍රවුසරයේ ScreenCapture API සහාය නොදක්වයි.'
          : 'ScreenCapture API is unavailable in this browser context.'
      );
      return;
    }
    try {
      stopCapture();
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 } },
        audio: false,
      });
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      setCaptureLabel(track?.label || 'Captured Surface');
      setCapturing(true);
      track?.addEventListener('ended', () => {
        stopCapture();
      });
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        await localVideoRef.current.play().catch(() => undefined);
      }
      if (wsRef.current?.readyState === WebSocket.OPEN && peerState?.viewerIds?.length) {
        for (const vid of peerState.viewerIds) {
          setupHostRtcForViewer(wsRef.current, vid);
        }
      }
    } catch (err) {
      const name = (err as { name?: string })?.name;
      if (name !== 'AbortError' && name !== 'NotAllowedError') {
        ctx.showToast(isSi ? 'තිර ග්‍රහණය අසාර්ථක විය.' : `Capture error: ${String(err)}`);
      }
    }
  };

  const handleTogglePip = async () => {
    const vid = localVideoRef.current;
    if (!vid || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        setPipActive(false);
      } else {
        await vid.requestPictureInPicture();
        setPipActive(true);
      }
    } catch {
      ctx.showToast(isSi ? 'Picture-in-Picture විවෘත කළ නොහැක.' : 'Picture-in-Picture unavailable.');
    }
  };

  const handleAddBookmark = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newLabel.trim().slice(0, 48);
    const url = newUrl.trim();
    if (!label || !isSafeHttpUrl(url)) {
      ctx.showToast(
        isSi
          ? 'වලංගු නමක් සහ http:// හෝ https:// සබැඳියක් ඇතුළත් කරන්න.'
          : 'Enter a label and valid http:// or https:// URL.'
      );
      return;
    }
    const item: PortalBookmark = {
      id: `pb_${Date.now().toString(36)}`,
      label,
      url,
      mode: newBookmarkMode,
    };
    ctx.mutateDb((draft) => focus.addPortalBookmark(draft, { item }));
    setSelectedUrl(item.url);
    setMode(item.mode || 'capture');
    setNewLabel('');
    setNewUrl('');
  };

  const handleRemoveBookmark = (id: string) => {
    ctx.mutateDb((draft) => focus.removePortalBookmark(draft, { id }));
  };

  const getVideoEl = () => (mode === 'viewer' ? remoteVideoRef.current : localVideoRef.current);

  const computeVideoCoords = (clientX: number, clientY: number) => {
    const vid = getVideoEl();
    if (!vid) return null;
    const rect = vid.getBoundingClientRect();
    return mapClientPointToVideoNorm(
      clientX,
      clientY,
      rect.left,
      rect.top,
      rect.width,
      rect.height,
      vid.videoWidth,
      vid.videoHeight
    );
  };

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const mapped = computeVideoCoords(e.clientX, e.clientY);
    if (!mapped) return;
    setCrosshair({ nx: mapped.nx, ny: mapped.ny, inside: mapped.inside });
    if (!capturePointerMove || !mapped.inside) return;
    const now = performance.now();
    if (now - lastMoveSentRef.current < 32) return;
    lastMoveSentRef.current = now;
    sendPortalEvent({ type: 'pointer_move', nx: mapped.nx, ny: mapped.ny });
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const mapped = computeVideoCoords(e.clientX, e.clientY);
    if (!mapped || !mapped.inside) return;
    const button = e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left';
    sendPortalEvent({
      type: 'pointer_down',
      nx: mapped.nx,
      ny: mapped.ny,
      button,
      ctrl: e.ctrlKey,
      alt: e.altKey,
      shift: e.shiftKey,
    });
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const mapped = computeVideoCoords(e.clientX, e.clientY);
    if (!mapped || !mapped.inside) return;
    const button = e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left';
    sendPortalEvent({
      type: 'pointer_up',
      nx: mapped.nx,
      ny: mapped.ny,
      button,
      ctrl: e.ctrlKey,
      alt: e.altKey,
      shift: e.shiftKey,
    });
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const mapped = computeVideoCoords(e.clientX, e.clientY);
    if (!mapped || !mapped.inside) return;
    const button = e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left';
    sendPortalEvent({
      type: 'click',
      nx: mapped.nx,
      ny: mapped.ny,
      button,
      ctrl: e.ctrlKey,
      alt: e.altKey,
      shift: e.shiftKey,
    });
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const mapped = computeVideoCoords(e.clientX, e.clientY);
    if (!mapped || !mapped.inside) return;
    sendPortalEvent({
      type: 'wheel',
      nx: mapped.nx,
      ny: mapped.ny,
      deltaX: Math.round(e.deltaX),
      deltaY: Math.round(e.deltaY),
    });
  };

  const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!captureKeyboard) return;
    if (e.key === 'Escape' && e.shiftKey) {
      sendPortalEvent({ type: 'panic_disarm' });
      setCaptureKeyboard(false);
      return;
    }
    e.preventDefault();
    sendPortalEvent({
      type: 'key_down',
      key: e.key,
      code: e.code,
      ctrl: e.ctrlKey,
      alt: e.altKey,
      shift: e.shiftKey,
      meta: e.metaKey,
    });
  };

  const handleArmToggle = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const nextArm = !peerState?.agentArmed;
    wsRef.current.send(JSON.stringify({ type: 'agent_arm', armed: nextArm }));
  };

  const handlePanicDisarm = () => {
    sendPortalEvent({ type: 'panic_disarm' });
    setCapturePointerMove(false);
    setCaptureKeyboard(false);
    ctx.showToast(isSi ? 'හදිසි නතර කිරීම සිදු කළා (Disarmed).' : 'Emergency Panic Disarm sent.');
  };

  const activeBookmark = allBookmarks.find((b) => b.url === selectedUrl);
  const agentCommand = sessionCreds
    ? `node scripts/portal-host-agent.mjs --url ${getPortalWsUrl()} --room ${sessionCreds.roomId} --token ${sessionCreds.agentToken}`
    : '';
  const viewerJoinUrl = sessionCreds
    ? `${window.location.origin}${window.location.pathname}#portal=${encodeURIComponent(
        JSON.stringify({ room: sessionCreds.roomId, token: sessionCreds.viewerToken })
      )}`
    : '';

  return (
    <div className="space-y-4">
      {/* Header & Mode Switcher */}
      <div className="glass-panel rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)]">
              <Cast className="accent-text h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {isSi ? 'යෙදුම් හා AI ද්වාරය' : 'App & AI Portal'}
                </h2>
                <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-300">
                  {isSi ? 'පර්යේෂණාත්මක' : 'Experimental'}
                </span>
              </div>
              <p className="muted-xs">
                {isSi
                  ? 'ScreenCapture + WebRTC/WebSocket දුරස්ථ ආදාන පාලනය, Prompt පාලම හෝ Embed කළ හැකි වෙබ් යෙදුම්.'
                  : 'Stream any AI site or desktop app via ScreenCapture, bridge clicks/keys over WebRTC/WebSocket, or dock embeddable apps.'}
              </p>
            </div>
          </div>

          <div className="glass-subtle grid grid-cols-3 gap-1 rounded-xl p-1">
            {(
              [
                ['capture', isSi ? 'තිර ග්‍රහණය' : 'Screen Capture', Monitor],
                ['viewer', isSi ? 'දුරස්ථ පාලකය' : 'Remote Viewer', MonitorSmartphone],
                ['embed', isSi ? 'වෙබ් රාමුව' : 'Embed Frame', Globe],
              ] as Array<[PortalMode, string, React.ComponentType<{ className?: string }>]>
            ).map(([m, label, Icon]) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === m
                    ? 'accent-btn'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Saved AI & Study App Launchers */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200/50 pt-3 dark:border-white/10">
          {allBookmarks.map((item) => {
            const isCustom = !item.id.startsWith('preset_');
            const active = selectedUrl === item.url;
            return (
              <div key={item.id} className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUrl(item.url);
                    if (item.mode && mode !== 'viewer') {
                      setMode(item.mode);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                      : 'glass-subtle text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                </button>
                {isCustom && (
                  <button
                    type="button"
                    onClick={() => handleRemoveBookmark(item.id)}
                    aria-label={`Remove ${item.label}`}
                    className="rounded p-1 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}

          {isSafeHttpUrl(selectedUrl) && (
            <a
              href={selectedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-subtle ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5 accent-text" />
              <span>
                {isSi
                  ? `${activeBookmark?.label || 'යෙදුම'} විවෘත කරන්න`
                  : `Open ${activeBookmark?.label || 'Site'}`}
              </span>
            </a>
          )}
        </div>

        {/* Add Custom Bookmark */}
        <form onSubmit={handleAddBookmark} className="mt-2.5 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder={isSi ? 'යෙදුමේ නම (උදා: Local AI)' : 'App label (e.g., My AI)'}
            className="glass-subtle w-36 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <input
            type="url"
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            placeholder="https://... (e.g., https://www.desmos.com/calculator)"
            className="glass-subtle min-w-[200px] flex-1 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => setNewBookmarkMode((m) => (m === 'capture' ? 'embed' : 'capture'))}
            className="glass-subtle rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200"
            title="Default open mode for this link"
          >
            {newBookmarkMode === 'embed' ? 'Embed' : 'Capture'}
          </button>
          <button
            type="submit"
            className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isSi ? 'සුරකින්න' : 'Save'}</span>
          </button>
        </form>
      </div>

      {/* Mode 1: Screen Capture + Coordinate Bridge */}
      {mode === 'capture' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="space-y-3 xl:col-span-2">
            {/* Capture Controls Toolbar */}
            <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
              <div className="row-wrap">
                {!capturing ? (
                  <button
                    type="button"
                    onClick={() => void handleStartScreenCapture()}
                    className="accent-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                  >
                    <Cast className="h-3.5 w-3.5" />
                    <span>{isSi ? 'AI ටැබය / කවුළුව තෝරන්න' : 'Select Tab / Window / Screen'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCapture}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    <Square className="h-3.5 w-3.5" />
                    <span>{isSi ? 'නතර කරන්න' : 'Stop Capture'}</span>
                  </button>
                )}

                {capturing && document.pictureInPictureEnabled && (
                  <button
                    type="button"
                    onClick={() => void handleTogglePip()}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                      pipActive
                        ? 'accent-btn'
                        : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
                    }`}
                  >
                    <PictureInPicture2 className="h-3.5 w-3.5" />
                    <span>PiP</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setCapturePointerMove((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium ${
                    capturePointerMove
                      ? 'accent-btn'
                      : 'glass-subtle text-slate-600 dark:text-slate-300'
                  }`}
                  title="Stream continuous throttled pointermove coordinates"
                >
                  <MousePointer2 className="h-3.5 w-3.5" />
                  <span>{isSi ? 'චලන' : 'Hover Move'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCaptureKeyboard((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium ${
                    captureKeyboard
                      ? 'accent-btn'
                      : 'glass-subtle text-slate-600 dark:text-slate-300'
                  }`}
                  title="Capture keyboard input when video stage is focused"
                >
                  <Keyboard className="h-3.5 w-3.5" />
                  <span>{isSi ? 'යතුරු' : 'Keys'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {crosshair && (
                  <span>
                    ({crosshair.nx.toFixed(3)}, {crosshair.ny.toFixed(3)})
                  </span>
                )}
                {videoDims.w > 0 && (
                  <span>
                    {videoDims.w}×{videoDims.h}
                  </span>
                )}
              </div>
            </div>

            {/* Interactive Video Surface */}
            <div
              tabIndex={0}
              onFocus={() => setStageFocused(true)}
              onBlur={() => setStageFocused(false)}
              onMouseMove={handleStageMouseMove}
              onMouseLeave={() => setCrosshair(null)}
              onPointerDown={handleStagePointerDown}
              onPointerUp={handleStagePointerUp}
              onClick={handleStageClick}
              onWheel={handleStageWheel}
              onKeyDown={handleStageKeyDown}
              onContextMenu={(e) => e.preventDefault()}
              className={`glass-panel relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-2xl border transition-all outline-none ${
                stageFocused && captureKeyboard
                  ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/40'
                  : 'border-slate-300/40 dark:border-white/10'
              }`}
            >
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  setVideoDims({ w: v.videoWidth, h: v.videoHeight });
                }}
                className={`h-full w-full object-contain ${capturing ? 'block' : 'hidden'}`}
              />

              {!capturing && (
                <div className="max-w-md space-y-3 p-6 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)]">
                    <Monitor className="accent-text h-6 w-6" />
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isSi ? 'ඕනෑම AI වෙබ් අඩවියක් හෝ යෙදුමක් මෙහි ග්‍රහණය කරන්න' : 'Capture Any External AI Website or Desktop App'}
                  </div>
                  <p className="muted-xs">
                    {isSi
                      ? 'ඉහත "Open" බොත්තමෙන් ChatGPT / Claude විවෘත කර, "Select Tab / Window" ඔබා එම ටැබය තෝරන්න. වීඩියෝව මත ක්ලික්/යතුරු ස්ථානගත කිරීම සජීවීව මැන බලයි.'
                      : '1) Open your AI site in another tab or app. 2) Click "Select Tab / Window / Screen" to stream it here. 3) Pair a phone/tablet Viewer or Host Bridge Agent to inject real clicks, typing & pasted prompts.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleStartScreenCapture()}
                    className="accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                  >
                    <Cast className="h-3.5 w-3.5" />
                    <span>{isSi ? 'තිර ග්‍රහණය අරඹන්න' : 'Start ScreenCapture'}</span>
                  </button>
                </div>
              )}

              {capturing && captureLabel && (
                <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="max-w-[220px] truncate">{captureLabel}</span>
                </div>
              )}

              {capturing && peerState?.agentArmed && (
                <div className="pointer-events-none absolute right-3 top-3 flex items-center gap-1 rounded-lg bg-rose-600/90 px-2.5 py-1 text-[11px] font-semibold text-white">
                  <Radio className="h-3 w-3 animate-pulse" />
                  <span>LIVE INPUT ARMED</span>
                </div>
              )}
            </div>

            {/* Better-Idea Prompt Composer + Clipboard / Text-Paste Bridge */}
            <div className="glass-panel space-y-2.5 rounded-2xl p-4">
              <div className="row-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <ClipboardPaste className="accent-text h-4 w-4" />
                  <span>
                    {isSi
                      ? 'ස්මාර්ට් AI Prompt පාලම (එක්-ක්ලික් පිටපත් / Host Paste)'
                      : 'Smart AI Prompt Composer (Instant Clipboard / Host Paste Bridge)'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {PROMPT_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() =>
                        setPromptDraft((prev) => (prev ? `${prev.trim()}\n\n${tpl.body}` : tpl.body))
                      }
                      className="glass-subtle rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
                    >
                      + {isSi ? tpl.si : tpl.en}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <textarea
                  rows={2}
                  value={promptDraft}
                  onChange={(e) => setPromptDraft(e.target.value)}
                  placeholder={
                    isSi
                      ? 'ඔබේ ප්‍රශ්නය මෙහි ලියන්න — පිටපත් කරන්න හෝ Host Agent වෙත කෙලින්ම Paste කරන්න...'
                      : 'Compose a study prompt cleanly here, then Copy or send via Host Agent `text_paste` (avoids per-keystroke IME glitches)...'
                  }
                  className="glass-subtle flex-1 resize-none rounded-xl px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
                />
                <div className="flex shrink-0 flex-row gap-1.5 sm:flex-col">
                  <button
                    type="button"
                    disabled={!promptDraft.trim()}
                    onClick={() =>
                      void copyText(
                        'prompt',
                        promptDraft.trim(),
                        isSi ? 'Prompt පිටපත් කළා.' : 'Prompt copied to clipboard.'
                      )
                    }
                    className="glass-subtle inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 hover:brightness-110 disabled:opacity-40 dark:text-slate-100"
                  >
                    {copiedKey === 'prompt' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{isSi ? 'පිටපත්' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!promptDraft.trim()}
                    onClick={() => {
                      sendPortalEvent({ type: 'text_paste', text: promptDraft.trim() });
                    }}
                    className="accent-btn inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{isSi ? 'Host වෙත යවන්න' : 'Send Paste'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: WebRTC / WebSocket Pairing + Host Native Agent + Live Telemetry */}
          <div className="space-y-3">
            <div className="glass-panel space-y-3 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <Wifi className="accent-text h-4 w-4" />
                  <span>{isSi ? 'WebRTC & WebSocket පාලම' : 'WebRTC & WebSocket Bridge'}</span>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    wsConnected
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      : 'bg-slate-500/15 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {wsConnected ? (dcOpen ? 'WS + RTC DC' : 'WS LIVE') : 'OFFLINE'}
                </span>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {isSi
                  ? 'එකම පරිගණකයේ කර්සර ගැටුම් වළක්වා ගැනීමට, දුරකථනයකින් හෝ ටැබ්ලටයකින් තිරය පාලනය කිරීමට QR කේතය පරිලෝකනය කරන්න.'
                  : 'Pair a phone, tablet, or second window as a remote touch/keyboard controller over WebRTC DataChannel + WebSocket, or run the native host input agent.'}
              </p>

              {bridgeError && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                  {bridgeError}
                </div>
              )}

              {!sessionCreds ? (
                <button
                  type="button"
                  onClick={() => void handleCreateBridgeSession()}
                  className="accent-btn w-full rounded-xl py-2 text-xs font-semibold"
                >
                  {isSi ? 'සජීවී පාලමක් අරඹන්න (/ws/portal)' : 'Start Paired Bridge Session'}
                </button>
              ) : (
                <div className="space-y-2.5">
                  <div className="glass-subtle flex items-center justify-between rounded-xl px-3 py-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Room Code
                      </div>
                      <div className="font-mono text-sm font-bold tracking-widest text-slate-900 dark:text-white">
                        {sessionCreds.roomId}
                      </div>
                    </div>
                    <div className="text-right font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      <div>Viewers: {peerState?.viewerCount ?? 0}</div>
                      <div>Agent: {peerState?.agentConnected ? 'Online' : 'Waiting'}</div>
                    </div>
                  </div>

                  {qrDataUrl && (
                    <div className="flex items-center gap-3 rounded-xl border border-slate-200/50 bg-white/70 p-2.5 dark:border-white/10 dark:bg-slate-950/60">
                      <img
                        src={qrDataUrl}
                        alt="Companion Viewer QR"
                        className="h-20 w-20 shrink-0 rounded-lg bg-white p-1"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                          <QrCode className="h-3.5 w-3.5 accent-text" />
                          <span>{isSi ? 'සහකාර නරඹන්නා' : 'Companion Viewer'}</span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {isSi ? 'දුරකථනයෙන් ස්කෑන් කරන්න හෝ සබැඳිය පිටපත් කරන්න.' : 'Scan on second device or copy pairing URL.'}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            void copyText('viewer_url', viewerJoinUrl, 'Companion Viewer link copied.')
                          }
                          className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                        >
                          {copiedKey === 'viewer_url' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                          <span>Copy Link</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Agent Arm / Panic Controls */}
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={!peerState?.agentConnected}
                      onClick={handleArmToggle}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold disabled:opacity-40 ${
                        peerState?.agentArmed
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'glass-subtle text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      <Shield className="h-3.5 w-3.5" />
                      <span>{peerState?.agentArmed ? 'Disarm Agent' : 'Arm Host Agent'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePanicDisarm}
                      className="inline-flex items-center justify-center gap-1 rounded-xl bg-rose-600/90 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                      title="Immediately disarm host injection (Shift+Esc)"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>Stop</span>
                    </button>
                  </div>

                  {/* Host Native Agent Setup Collapsible */}
                  <div className="border-t border-slate-200/50 pt-2 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setShowAgentSetup((v) => !v)}
                      className="flex w-full items-center justify-between text-left text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Terminal className="h-3.5 w-3.5 accent-text" />
                        <span>Native Host Input Agent (Node ≥22)</span>
                      </span>
                      <span>{showAgentSetup ? 'Hide' : 'Setup'}</span>
                    </button>
                    {showAgentSetup && (
                      <div className="mt-2 space-y-2 rounded-xl bg-slate-950/75 p-2.5 font-mono text-[10px] text-slate-200">
                        <div className="text-slate-300">
                          {peerState?.agentConnected
                            ? 'Host agent is connected. Click "Arm Host Agent" above when ready to relay input.'
                            : 'Host agent not detected yet. Download and run this script on your computer (add `--arm` to inject OS clicks/keys via xdotool/PowerShell/osascript):'}
                        </div>
                        <div className="break-all rounded bg-black/50 p-2 text-emerald-300 select-all">
                          {agentCommand}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void copyText('agent_cmd', `${agentCommand} --arm`, 'Agent command copied.')
                            }
                            className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-[10px] font-semibold hover:bg-white/20"
                          >
                            <Copy className="h-3 w-3" />
                            <span>Copy w/ --arm</span>
                          </button>
                          <a
                            href="/api/portal/agent"
                            download="portal-host-agent.mjs"
                            className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-[10px] font-semibold hover:bg-white/20"
                          >
                            <Download className="h-3 w-3" />
                            <span>Download .mjs</span>
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Live Event Stream Inspector */}
            <div className="glass-panel space-y-2 rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {isSi ? 'සජීවී ආදාන සිදුවීම්' : 'Normalized Input Stream'}
                </span>
                {eventLog.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setEventLog([])}
                    className="text-[11px] text-slate-400 hover:text-slate-200"
                  >
                    Clear
                  </button>
                )}
              </div>
              {eventLog.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300/50 p-3 text-center text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                  {isSi
                    ? 'වීඩියෝව මත ක්ලික්, scroll හෝ Prompt යවන විට ඛණ්ඩාංක මෙහි පෙන්වයි.'
                    : 'Click, scroll, type, or send a prompt over the captured video to inspect normalized (x, y) & WebRTC/WS events.'}
                </div>
              ) : (
                <div className="learnos-scroll max-h-48 space-y-1 overflow-y-auto font-mono text-[10px]">
                  {eventLog.map((item) => (
                    <div
                      key={item.id}
                      className="glass-subtle flex items-center justify-between gap-2 rounded-lg px-2 py-1"
                    >
                      <span className="truncate text-slate-800 dark:text-slate-200">{item.summary}</span>
                      <span className="shrink-0 uppercase text-[var(--accent-primary)]">{item.via}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mode 2: Companion Remote Viewer */}
      {mode === 'viewer' && (
        <div className="space-y-3">
          <div className="glass-panel flex flex-wrap items-end gap-2 rounded-2xl p-4">
            <label className="w-32 text-xs text-slate-600 dark:text-slate-300">
              Room ID
              <input
                type="text"
                value={viewerRoomInput}
                onChange={(e) => setViewerRoomInput(e.target.value.toUpperCase())}
                placeholder="ABCD1234"
                className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
            </label>
            <label className="min-w-[200px] flex-1 text-xs text-slate-600 dark:text-slate-300">
              Viewer Token
              <input
                type="password"
                value={viewerTokenInput}
                onChange={(e) => setViewerTokenInput(e.target.value)}
                placeholder="Paste viewer token or open QR link"
                className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
            </label>
            <button
              type="button"
              disabled={viewerConnecting}
              onClick={() => void handleConnectAsViewer()}
              className="accent-btn rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {viewerConnecting ? 'Connecting...' : wsConnected ? 'Reconnect' : 'Connect Viewer'}
            </button>
            <button
              type="button"
              onClick={() => setCaptureKeyboard((v) => !v)}
              className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                captureKeyboard ? 'accent-btn' : 'glass-subtle text-slate-700 dark:text-slate-200'
              }`}
            >
              Keys: {captureKeyboard ? 'ON' : 'OFF'}
            </button>
          </div>

          <div
            tabIndex={0}
            onMouseMove={handleStageMouseMove}
            onPointerDown={handleStagePointerDown}
            onPointerUp={handleStagePointerUp}
            onClick={handleStageClick}
            onWheel={handleStageWheel}
            onKeyDown={handleStageKeyDown}
            onContextMenu={(e) => e.preventDefault()}
            className="glass-panel relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-2xl outline-none"
          >
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`h-full w-full object-contain ${viewerHasRemoteStream ? 'block' : 'hidden'}`}
            />
            {!viewerHasRemoteStream && (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {wsConnected
                  ? 'Connected! Waiting for Host ScreenCapture WebRTC track...'
                  : 'Connect using the Room ID & Viewer Token (or QR link) from the Host device.'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mode 3: Embeddable Web App Frame */}
      {mode === 'embed' && (
        <div className="space-y-3">
          <div className="glass-subtle flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
              <span>
                {isSi
                  ? 'ChatGPT/Claude වැනි බොහෝ AI අඩවි iframe අවහිර කරයි — ඒවා සඳහා ඉහත "Screen Capture" භාවිතා කරන්න. Desmos/GeoGebra මෙහි ක්‍රියා කරයි.'
                  : 'Note: Major AI hosts (ChatGPT, Claude) block iframes via X-Frame-Options—use Screen Capture above for those. Desmos & GeoGebra embed directly here.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMode('capture')}
              className="accent-btn rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap"
            >
              Switch to ScreenCapture
            </button>
          </div>
          {isSafeHttpUrl(selectedUrl) ? (
            typeof window !== 'undefined' &&
            window.location.protocol === 'https:' &&
            selectedUrl.toLowerCase().startsWith('http://') ? (
              <div className="glass-panel flex flex-col items-center justify-center gap-3 rounded-2xl p-8 text-center">
                <AlertTriangle className="h-8 w-8 text-amber-500" />
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  {isSi
                    ? 'HTTPS පිටුවක් තුළ HTTP අඩවියක් embed කළ නොහැක (Mixed Content අවහිර කර ඇත)'
                    : 'Cannot embed an HTTP URL inside an HTTPS page (Mixed Content blocked)'}
                </div>
                <p className="muted-xs max-w-md">
                  {isSi
                    ? 'එම සබැඳිය නව ටැබයක විවෘත කර Screen Capture භාවිතා කරන්න, නැතහොත් https:// ලිපිනයක් යොදන්න.'
                    : 'Open this URL in an external tab and use Screen Capture above, or update the bookmark to use https://.'}
                </p>
                <div className="row-wrap justify-center">
                  <a
                    href={selectedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5 accent-text" />
                    <span>{isSi ? 'නව ටැබයක විවෘත කරන්න' : 'Open in External Tab'}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setMode('capture')}
                    className="accent-btn rounded-xl px-3.5 py-2 text-xs font-semibold"
                  >
                    {isSi ? 'Screen Capture වෙත යන්න' : 'Switch to ScreenCapture'}
                  </button>
                </div>
              </div>
            ) : (
              <iframe
                key={selectedUrl}
                src={selectedUrl}
                title={activeBookmark?.label || 'Embedded App Portal'}
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                className="glass-panel h-[68vh] w-full rounded-2xl border-0 bg-white dark:bg-slate-950"
              />
            )
          ) : (
            <div className="glass-panel rounded-2xl p-6 text-center text-xs text-slate-500">
              Select a valid http:// or https:// app above.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const screenPortalToolPlugin: ToolPlugin = {
  id: 'screen_portal',
  name: 'App & AI Portal',
  shortName: 'AI Portal',
  subtitle: 'ScreenCapture app bridge, WebRTC/WS remote input & quick launch',
  description:
    'Stream an external AI website or app via ScreenCapture, relay normalized pointer/key/prompt events over WebRTC DataChannel & WebSocket to a native host agent, or dock embeddable study tools.',
  category: 'experimental',
  icon: Cast,
  defaultEnabled: false,
  experimental: true,
  getStatus: () => ({
    label: 'Portal',
    active: false,
  }),
  render: (ctx) => <ScreenPortalPanel ctx={ctx} />,
};
