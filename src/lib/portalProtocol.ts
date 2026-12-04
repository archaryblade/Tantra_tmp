import { clamp } from './math.ts';
import { nowMs } from './time.ts';

export type PortalRole = 'host' | 'viewer' | 'agent';

export type PortalInputType =
  | 'pointer_move'
  | 'pointer_down'
  | 'pointer_up'
  | 'click'
  | 'dblclick'
  | 'wheel'
  | 'key_down'
  | 'key_up'
  | 'text_paste'
  | 'panic_disarm';

export type PortalMouseButton = 'left' | 'middle' | 'right';

export interface PortalInputEvent {
  type: PortalInputType;
  nx?: number;
  ny?: number;
  button?: PortalMouseButton;
  deltaX?: number;
  deltaY?: number;
  key?: string;
  code?: string;
  ctrl?: boolean;
  alt?: boolean;
  shift?: boolean;
  meta?: boolean;
  text?: string;
  ts: number;
}

export interface PortalPeerState {
  roomId: string;
  hostConnected: boolean;
  viewerCount: number;
  viewerIds?: string[];
  agentConnected: boolean;
  agentArmed: boolean;
  agentPlatform?: string;
  agentDryRun?: boolean;
}

export interface VideoContentRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface MappedVideoPoint {
  nx: number;
  ny: number;
  inside: boolean;
  rect: VideoContentRect;
}

const ALLOWED_SPECIAL_KEYS = new Set([
  'Backspace',
  'Tab',
  'Enter',
  'Escape',
  'Delete',
  'Insert',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  ' ',
]);

const ALLOWED_INPUT_TYPES = new Set<PortalInputType>([
  'pointer_move',
  'pointer_down',
  'pointer_up',
  'click',
  'dblclick',
  'wheel',
  'key_down',
  'key_up',
  'text_paste',
  'panic_disarm',
]);

export function clampUnitCoord(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return clamp(Number(value.toFixed(5)), 0, 1);
}

export function isAllowedPortalKey(key: unknown): key is string {
  if (typeof key !== 'string' || key.length === 0) return false;
  if (ALLOWED_SPECIAL_KEYS.has(key)) return true;
  // Single printable Unicode character (blocks control chars / escape sequences)
  if ([...key].length === 1) {
    const cp = key.codePointAt(0) ?? 0;
    return cp >= 0x20 && cp !== 0x7f;
  }
  // Function keys F1..F12
  if (/^F([1-9]|1[0-2])$/.test(key)) return true;
  return false;
}

export function sanitizePortalText(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
  if (!cleaned) return undefined;
  return cleaned.slice(0, 4000);
}

export function sanitizePortalInputEvent(raw: unknown): PortalInputEvent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const type = rec.type as PortalInputType;
  if (!ALLOWED_INPUT_TYPES.has(type)) return null;

  const ts =
    typeof rec.ts === 'number' && Number.isFinite(rec.ts) ? Math.round(rec.ts) : nowMs();

  if (type === 'panic_disarm') {
    return { type: 'panic_disarm', ts };
  }

  if (type === 'text_paste') {
    const text = sanitizePortalText(rec.text);
    if (!text) return null;
    return { type: 'text_paste', text, ts };
  }

  if (type === 'key_down' || type === 'key_up') {
    if (!isAllowedPortalKey(rec.key)) return null;
    return {
      type,
      key: rec.key,
      ...(typeof rec.code === 'string' && rec.code.length <= 24 ? { code: rec.code } : {}),
      ...(rec.ctrl ? { ctrl: true } : {}),
      ...(rec.alt ? { alt: true } : {}),
      ...(rec.shift ? { shift: true } : {}),
      ...(rec.meta ? { meta: true } : {}),
      ts,
    };
  }

  const nx = clampUnitCoord(rec.nx);
  const ny = clampUnitCoord(rec.ny);
  if (nx === undefined || ny === undefined) return null;

  const button: PortalMouseButton =
    rec.button === 'right' || rec.button === 'middle' ? rec.button : 'left';

  if (type === 'wheel') {
    const dx =
      typeof rec.deltaX === 'number' && Number.isFinite(rec.deltaX)
        ? clamp(Math.round(rec.deltaX), -2000, 2000)
        : 0;
    const dy =
      typeof rec.deltaY === 'number' && Number.isFinite(rec.deltaY)
        ? clamp(Math.round(rec.deltaY), -2000, 2000)
        : 0;
    return { type: 'wheel', nx, ny, deltaX: dx, deltaY: dy, ts };
  }

  return {
    type,
    nx,
    ny,
    ...(type !== 'pointer_move' ? { button } : {}),
    ...(rec.ctrl ? { ctrl: true } : {}),
    ...(rec.alt ? { alt: true } : {}),
    ...(rec.shift ? { shift: true } : {}),
    ts,
  };
}

/**
 * Calculates the actual rendered video content box inside an HTML <video> styled with `object-contain`.
 * Eliminates pillarbox / letterbox black-bar offset skew when mapping cursor coordinates.
 */
export function computeVideoContentRect(
  videoWidth: number,
  videoHeight: number,
  boxWidth: number,
  boxHeight: number
): VideoContentRect {
  if (boxWidth <= 0 || boxHeight <= 0) {
    return { left: 0, top: 0, width: 0, height: 0 };
  }
  if (videoWidth <= 0 || videoHeight <= 0) {
    return { left: 0, top: 0, width: boxWidth, height: boxHeight };
  }
  const videoAspect = videoWidth / videoHeight;
  const boxAspect = boxWidth / boxHeight;

  if (boxAspect > videoAspect) {
    // Pillarboxed horizontally
    const height = boxHeight;
    const width = height * videoAspect;
    return {
      left: (boxWidth - width) / 2,
      top: 0,
      width,
      height,
    };
  }
  // Letterboxed vertically
  const width = boxWidth;
  const height = width / videoAspect;
  return {
    left: 0,
    top: (boxHeight - height) / 2,
    width,
    height,
  };
}

export function mapClientPointToVideoNorm(
  clientX: number,
  clientY: number,
  boxLeft: number,
  boxTop: number,
  boxWidth: number,
  boxHeight: number,
  videoWidth: number,
  videoHeight: number
): MappedVideoPoint {
  const rect = computeVideoContentRect(videoWidth, videoHeight, boxWidth, boxHeight);
  if (rect.width <= 0 || rect.height <= 0) {
    return { nx: 0, ny: 0, inside: false, rect };
  }
  const relX = clientX - boxLeft - rect.left;
  const relY = clientY - boxTop - rect.top;
  const inside = relX >= 0 && relX <= rect.width && relY >= 0 && relY <= rect.height;
  const nx = clamp(relX / rect.width, 0, 1);
  const ny = clamp(relY / rect.height, 0, 1);
  return {
    nx: Number(nx.toFixed(5)),
    ny: Number(ny.toFixed(5)),
    inside,
    rect,
  };
}

export function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
