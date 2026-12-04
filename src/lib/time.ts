import type { TrackType, WorklogDB } from '../types.ts';

let nowProvider: (() => number) | null = null;

export function setNowProvider(fn: (() => number) | null): void {
  nowProvider = fn;
}

export function nowMs(): number {
  return nowProvider ? nowProvider() : Date.now();
}

export function nowDate(): Date {
  return new Date(nowMs());
}

export function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getTodayKey(): string {
  // Study day resets at 4:00 AM local time to match up to 4:00 AM late-night sleep targets
  return formatLocalDate(new Date(nowMs() - 4 * 3600 * 1000));
}

export function parseDateKey(dayKey: string): Date {
  return new Date(`${dayKey}T00:00:00`);
}

export function addDays(dayKey: string, offset: number): string {
  const d = parseDateKey(dayKey);
  d.setDate(d.getDate() + offset);
  return formatLocalDate(d);
}

export function diffDays(a: string, b: string): number {
  const toUtc = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y || 1970, (m || 1) - 1, d || 1);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86400000);
}

export function getNowMinutes(dayKey = getTodayKey()): number {
  const base = parseDateKey(dayKey).getTime();
  return Math.max(0, Math.floor((nowMs() - base) / 60000));
}

export function formatMin12(min: number, lang: 'en' | 'si' = 'en'): string {
  const wrapped = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  const ap = h < 12 ? (lang === 'si' ? 'පෙ.ව.' : 'AM') : lang === 'si' ? 'ප.ව.' : 'PM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ap}`;
}

export function formatClock24(min: number): string {
  const wrapped = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatClockTime(
  min: number,
  clockFormat: '12h' | '24h' = '12h',
  lang: 'en' | 'si' = 'en'
): string {
  return clockFormat === '24h' ? formatClock24(min) : formatMin12(min, lang);
}

export function parseClockStr(val: string, dayKey = getTodayKey()): number | null {
  const s = String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/([ap])\.m\.?/g, '$1m')
    .replace(/(\d)\.(\d)/g, '$1:$2');
  if (!s) return null;
  if (s === 'now') return getNowMinutes(dayKey);
  const mt = s.match(/^(\d{1,2})(?::?(\d{2}))?\s*(am|pm)?$/);
  if (!mt) return null;
  let hh = Number(mt[1]);
  const mm = Number(mt[2] || 0);
  if (mm > 59 || hh > 28) return null;
  if (mt[3]) {
    if (hh < 1 || hh > 12) return null;
    hh = (hh % 12) + (mt[3] === 'pm' ? 12 : 0);
  }
  let t = hh * 60 + mm;
  if (t <= 240) t += 1440;
  return t;
}

export function parseTemplateTimeToken(s: string): number {
  const match = String(s || '').match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!match) return 0;
  const [, h, mn, ap] = match;
  return ((Number(h) % 12) + (ap.toUpperCase() === 'PM' ? 12 : 0)) * 60 + Number(mn);
}

export function parseTemplateRangeList(times: string[]): Array<[number, number]> {
  let dayOff = 0;
  let prev = -1;
  return times.map((timeStr) => {
    const tokens = String(timeStr || '').match(/\d{1,2}:\d{2}\s*[AP]M/gi);
    let a = 360;
    let b = 420;
    if (tokens && tokens.length >= 2) {
      a = parseTemplateTimeToken(tokens[0]);
      b = parseTemplateTimeToken(tokens[1]);
    } else if (tokens && tokens.length === 1) {
      a = parseTemplateTimeToken(tokens[0]);
      b = a + 60;
    }
    if (prev === -1 && a < 180) dayOff = 1440;
    let i = a + dayOff;
    if (i < prev) {
      dayOff += 1440;
      i = a + dayOff;
    }
    let c = b + dayOff;
    if (c <= i) c += 1440;
    prev = i;
    return [i, c];
  });
}

export function formatDurationSec(sec: number, lang: 'en' | 'si' = 'en'): string {
  const safe = Number.isFinite(sec) ? Math.max(0, sec) : 0;
  const totalMin = Math.round(safe / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (lang === 'si') return `${h}පැ ${String(m).padStart(2, '0')}මි`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatHms(sec: number): string {
  const s = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return [h, m, r].map((n) => String(n).padStart(2, '0')).join(':');
}

export function inferTrackForDate(dayKey: string, db?: WorklogDB): TrackType {
  const dow = parseDateKey(dayKey).getDay();
  const bp = db?.routineBlueprint;
  if (bp) {
    const hasSchoolToday = Boolean(bp.hasSchool && bp.schoolDays?.includes(dow));
    const hasClassToday = Boolean(bp.recurringClasses?.some((c) => c.days?.includes(dow)));
    return hasSchoolToday || hasClassToday ? 'class' : 'home';
  }
  return dow >= 1 && dow <= 5 ? 'class' : 'home';
}
