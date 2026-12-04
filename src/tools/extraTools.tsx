import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Binary,
  Braces,
  Clock,
  Copy,
  FileText,
  Fingerprint,
  Hash,
  KeyRound,
  Palette,
  Regex,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { AppSelect } from '../components/ui.tsx';
import { useI18n } from '../hooks/useI18n.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';

type ExtraToolId =
  | 'json'
  | 'codec'
  | 'hash'
  | 'uuid'
  | 'regex'
  | 'timestamp'
  | 'jwt'
  | 'color'
  | 'text'
  | 'bases';

interface ExtraToolMeta {
  id: ExtraToolId;
  en: string;
  si: string;
  icon: React.ComponentType<{ className?: string }>;
}

const EXTRA_TOOLS: ExtraToolMeta[] = [
  { id: 'json', en: 'JSON Formatter', si: 'JSON හැඩතලකරු', icon: Braces },
  { id: 'codec', en: 'Base64 & URL', si: 'Base64 සහ URL', icon: ArrowLeftRight },
  { id: 'hash', en: 'Hash Generator', si: 'හෑෂ් ජනකය', icon: Hash },
  { id: 'uuid', en: 'UUID & Passwords', si: 'UUID සහ මුරපද', icon: KeyRound },
  { id: 'regex', en: 'Regex Tester', si: 'රෙජෙක්ස් පරීක්ෂකය', icon: Regex },
  { id: 'timestamp', en: 'Unix Timestamp', si: 'කාල මුද්‍රා පරිවර්තකය', icon: Clock },
  { id: 'jwt', en: 'JWT Inspector', si: 'JWT පරීක්ෂකය', icon: ShieldCheck },
  { id: 'color', en: 'Color & Contrast', si: 'වර්ණ හා ප්‍රභේදනය', icon: Palette },
  { id: 'text', en: 'Text & Case', si: 'පෙළ හා අකුරු රටා', icon: FileText },
  { id: 'bases', en: 'Base & Byte Units', si: 'සංඛ්‍යා පාද හා දත්ත', icon: Binary },
];

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToUtf8(b64: string): string {
  const clean = b64.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function sortJsonKeys(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortJsonKeys);
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(val as Record<string, unknown>).sort()) {
      out[k] = sortJsonKeys((val as Record<string, unknown>)[k]);
    }
    return out;
  }
  return val;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const m = hex.trim().replace(/^#/, '');
  const full = m.length === 3 ? m.split('').map((c) => c + c).join('') : m;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function normalizeToStrictHex(hex: string, fallback: string): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return fallback;
  return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, Math.round(l * 100)];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [Math.round(h * 60), Math.round(s * 100), Math.round(l * 100)];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const lin = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(rgb1: [number, number, number], rgb2: [number, number, number]): number {
  const l1 = relativeLuminance(rgb1);
  const l2 = relativeLuminance(rgb2);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

const ExtraToolsPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const [activeTool, setActiveTool] = useState<ExtraToolId>('json');

  const copyText = (text: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    ctx.showToast(isSi ? 'පසුරු පුවරුවට පිටපත් කළා.' : 'Copied to clipboard.');
  };

  // 1. JSON Formatter
  const [jsonInput, setJsonInput] = useState('{"app":"Tantra Nous","version":2,"subjects":["Physics","Maths","Chemistry"]}');
  const [jsonIndent, setJsonIndent] = useState<2 | 4 | 0>(2);
  const [jsonSortKeys, setJsonSortKeys] = useState(false);
  const jsonResult = useMemo(() => {
    try {
      const parsed = JSON.parse(jsonInput);
      const val = jsonSortKeys ? sortJsonKeys(parsed) : parsed;
      const formatted = jsonIndent === 0 ? JSON.stringify(val) : JSON.stringify(val, null, jsonIndent);
      return { ok: true as const, output: formatted };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : 'Invalid JSON' };
    }
  }, [jsonInput, jsonIndent, jsonSortKeys]);

  // 2. Base64 & URL Codec
  const [codecMode, setCodecMode] = useState<'b64' | 'url'>('b64');
  const [codecDir, setCodecDir] = useState<'encode' | 'decode'>('encode');
  const [codecInput, setCodecInput] = useState('Tantra Nous Study OS');
  const codecResult = useMemo(() => {
    try {
      if (codecMode === 'b64') {
        return { ok: true as const, output: codecDir === 'encode' ? utf8ToBase64(codecInput) : base64ToUtf8(codecInput) };
      }
      return { ok: true as const, output: codecDir === 'encode' ? encodeURIComponent(codecInput) : decodeURIComponent(codecInput) };
    } catch {
      return { ok: false as const, error: isSi ? 'වලංගු නොවන ආදානයකි.' : 'Malformed encoded input.' };
    }
  }, [codecDir, codecInput, codecMode, isSi]);

  // 3. WebCrypto Hash Generator
  const [hashInput, setHashInput] = useState('Tantra Nous');
  const [hashEnc, setHashEnc] = useState<'hex' | 'base64'>('hex');
  const [hashCompare, setHashCompare] = useState('');
  const [hashes, setHashes] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    const data = new TextEncoder().encode(hashInput);
    const algos = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const;
    Promise.all(
      algos.map(async (alg) => {
        const digest = await crypto.subtle.digest(alg, data);
        const bytes = new Uint8Array(digest);
        if (hashEnc === 'hex') {
          return [alg, Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')] as const;
        }
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return [alg, btoa(bin)] as const;
      })
    )
      .then((entries) => {
        if (!cancelled) setHashes(Object.fromEntries(entries));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [hashInput, hashEnc]);

  // 4. UUID & Password Generator
  const [uuidCount, setUuidCount] = useState(5);
  const [uuidList, setUuidList] = useState<string[]>(() =>
    Array.from({ length: 5 }, () => crypto.randomUUID())
  );
  const [pwLen, setPwLen] = useState(16);
  const [pwUpper, setPwUpper] = useState(true);
  const [pwLower, setPwLower] = useState(true);
  const [pwNum, setPwNum] = useState(true);
  const [pwSym, setPwSym] = useState(true);
  const [pwValue, setPwValue] = useState('');
  const [pwEntropy, setPwEntropy] = useState(0);
  const regeneratePassword = () => {
    let pool = '';
    if (pwUpper) pool += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (pwLower) pool += 'abcdefghijklmnopqrstuvwxyz';
    if (pwNum) pool += '0123456789';
    if (pwSym) pool += '!@#$%^&*()-_=+[]{}';
    if (!pool) pool = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const buf = new Uint32Array(pwLen);
    crypto.getRandomValues(buf);
    let out = '';
    for (let i = 0; i < pwLen; i++) out += pool[buf[i] % pool.length];
    setPwValue(out);
    setPwEntropy(Math.round(pwLen * Math.log2(pool.length)));
  };
  useEffect(() => {
    regeneratePassword();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pwLen, pwUpper, pwLower, pwNum, pwSym]);

  // 5. Regex Tester
  const [regexPattern, setRegexPattern] = useState('([A-Z][a-z]+)\\s+(\\d+)');
  const [regexFlags, setRegexFlags] = useState('g');
  const [regexText, setRegexText] = useState('Physics 1998, Chemistry 2012, Maths 2024');
  const regexResult = useMemo(() => {
    if (!regexPattern) return { ok: true as const, matches: [] as RegExpExecArray[], slices: [{ text: regexText, match: false }] };
    try {
      const safeFlags = regexFlags.includes('g') ? regexFlags : `${regexFlags}g`;
      const re = new RegExp(regexPattern, safeFlags);
      const matches: RegExpExecArray[] = [];
      let m: RegExpExecArray | null;
      let guard = 0;
      while ((m = re.exec(regexText)) !== null && guard < 200) {
        matches.push(m);
        if (m[0] === '') re.lastIndex += 1;
        guard++;
      }
      const slices: Array<{ text: string; match: boolean }> = [];
      let cursor = 0;
      for (const hit of matches) {
        const start = hit.index;
        const end = start + hit[0].length;
        if (start > cursor) slices.push({ text: regexText.slice(cursor, start), match: false });
        if (end > start) slices.push({ text: regexText.slice(start, end), match: true });
        cursor = end;
      }
      if (cursor < regexText.length) slices.push({ text: regexText.slice(cursor), match: false });
      return { ok: true as const, matches, slices };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : 'Invalid regex' };
    }
  }, [regexFlags, regexPattern, regexText]);

  // 6. Unix Timestamp Converter
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [epochLive, setEpochLive] = useState(true);
  const [epochInput, setEpochInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [isoInput, setIsoInput] = useState(() => new Date().toISOString().slice(0, 19));
  useEffect(() => {
    if (!epochLive) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [epochLive]);
  const parsedEpochDate = useMemo(() => {
    const n = Number(epochInput.trim());
    if (!Number.isFinite(n)) return null;
    const ms = Math.abs(n) < 1e12 ? n * 1000 : n;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }, [epochInput]);

  // 7. JWT Inspector
  const [jwtInput, setJwtInput] = useState(
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJzdHVkZW50XzEiLCJyb2xlIjoic2Nob2xhciIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoxOTAwMDAwMDAwfQ.signature'
  );
  const jwtParsed = useMemo(() => {
    const parts = jwtInput.trim().split('.');
    if (parts.length < 2) return { ok: false as const, error: isSi ? 'JWT කොටස් 3 ක් අවශ්‍යයි.' : 'JWT requires dot-separated segments.' };
    try {
      const header = JSON.parse(base64ToUtf8(parts[0]));
      const payload = JSON.parse(base64ToUtf8(parts[1])) as Record<string, unknown>;
      return { ok: true as const, header, payload, hasSig: Boolean(parts[2]) };
    } catch {
      return { ok: false as const, error: isSi ? 'Base64URL JWT දත්ත කියවිය නොහැක.' : 'Unable to decode JWT header/payload.' };
    }
  }, [isSi, jwtInput]);

  // 8. Color & Contrast Checker
  const [fgHex, setFgHex] = useState('#F8FAFC');
  const [bgHex, setBgHex] = useState('#0F172A');
  const colorStats = useMemo(() => {
    const fgRgb = hexToRgb(fgHex);
    const bgRgb = hexToRgb(bgHex);
    const fgHsl = fgRgb ? rgbToHsl(...fgRgb) : null;
    const ratio = fgRgb && bgRgb ? contrastRatio(fgRgb, bgRgb) : null;
    return { fgRgb, bgRgb, fgHsl, ratio };
  }, [bgHex, fgHex]);

  // 9. Text Inspector & Case Converter
  const [textInput, setTextInput] = useState('AL Physics Mechanics\nCircular Motion & Gravitation');
  const textStats = useMemo(() => {
    const bytes = new TextEncoder().encode(textInput).length;
    const words = textInput.trim() ? textInput.trim().split(/\s+/).length : 0;
    const lines = textInput === '' ? 0 : textInput.split(/\r?\n/).length;
    return { chars: textInput.length, words, lines, bytes };
  }, [textInput]);

  const transformCase = (kind: string) => {
    const words = textInput.replace(/([a-z])([A-Z])/g, '$1 $2').trim().split(/[\s_-]+/).filter(Boolean);
    if (kind === 'upper') setTextInput(textInput.toUpperCase());
    else if (kind === 'lower') setTextInput(textInput.toLowerCase());
    else if (kind === 'title') setTextInput(words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' '));
    else if (kind === 'camel') setTextInput(words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join(''));
    else if (kind === 'snake') setTextInput(words.map((w) => w.toLowerCase()).join('_'));
    else if (kind === 'kebab') setTextInput(words.map((w) => w.toLowerCase()).join('-'));
    else if (kind === 'dedupe') setTextInput(Array.from(new Set(textInput.split(/\r?\n/))).join('\n'));
    else if (kind === 'sort') setTextInput(textInput.split(/\r?\n/).sort((a, b) => a.localeCompare(b)).join('\n'));
  };

  // 10. Base & Byte Converter
  const [baseNumInput, setBaseNumInput] = useState('255');
  const [baseFrom, setBaseFrom] = useState<2 | 8 | 10 | 16>(10);
  const baseConverted = useMemo(() => {
    const clean = baseNumInput.trim().replace(/[\s,]/g, '');
    if (!clean) return null;
    try {
      const prefix = baseFrom === 16 ? '0x' : baseFrom === 8 ? '0o' : baseFrom === 2 ? '0b' : '';
      const val = BigInt(prefix + clean);
      return {
        bin: val.toString(2),
        oct: val.toString(8),
        dec: val.toString(10),
        hex: val.toString(16).toUpperCase(),
      };
    } catch {
      return null;
    }
  }, [baseFrom, baseNumInput]);

  const [byteAmt, setByteAmt] = useState('1024');
  const [byteUnit, setByteUnit] = useState<'B' | 'KB' | 'MB' | 'GB' | 'KiB' | 'MiB' | 'GiB'>('KiB');
  const byteTable = useMemo(() => {
    const n = Number(byteAmt);
    if (!Number.isFinite(n) || n < 0) return null;
    const mult: Record<string, number> = {
      B: 1,
      KB: 1e3,
      MB: 1e6,
      GB: 1e9,
      KiB: 1024,
      MiB: 1024 ** 2,
      GiB: 1024 ** 3,
    };
    const bytes = n * mult[byteUnit];
    return {
      Bits: (bytes * 8).toLocaleString(),
      Bytes: bytes.toLocaleString(),
      KB: (bytes / 1e3).toFixed(4),
      KiB: (bytes / 1024).toFixed(4),
      MB: (bytes / 1e6).toFixed(6),
      MiB: (bytes / 1024 ** 2).toFixed(6),
      GB: (bytes / 1e9).toFixed(6),
      GiB: (bytes / 1024 ** 3).toFixed(6),
    };
  }, [byteAmt, byteUnit]);

  const activeMeta = EXTRA_TOOLS.find((t) => t.id === activeTool)!;
  const inputCls =
    'w-full rounded-xl border border-slate-300/70 bg-white/80 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100';

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Tool Picker Rail */}
      <aside className="glass-panel rounded-2xl p-3 lg:col-span-3 space-y-1">
        <div className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {isSi ? 'මෙවලම් කට්ටලය' : 'Utility Kit'}
        </div>
        <div className="grid grid-cols-2 gap-1 lg:grid-cols-1">
          {EXTRA_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setActiveTool(tool.id)}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white font-semibold'
                    : 'text-slate-600 hover:bg-white/10 dark:text-slate-300'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'accent-text' : ''}`} />
                <span className="truncate">{isSi ? tool.si : tool.en}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Active Tool Workspace */}
      <section className="glass-panel rounded-2xl p-5 lg:col-span-9 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200/60 pb-3 dark:border-white/10">
          <div className="flex items-center gap-2">
            <activeMeta.icon className="accent-text h-4 w-4 shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isSi ? activeMeta.si : activeMeta.en}
            </h3>
          </div>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {isSi ? 'සම්පූර්ණයෙන්ම නොබැඳිව ක්‍රියා කරයි' : 'Runs locally · zero network'}
          </span>
        </div>

        {/* 1. JSON Formatter */}
        {activeTool === 'json' && (
          <div className="space-y-3">
            <div className="row-between">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {([2, 4, 0] as const).map((ind) => (
                  <button
                    key={ind}
                    type="button"
                    onClick={() => setJsonIndent(ind)}
                    className={`rounded-lg px-2.5 py-1 font-medium ${
                      jsonIndent === ind ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white' : 'glass-subtle text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {ind === 0 ? (isSi ? 'හකුළන්න' : 'Minify') : `${ind} spaces`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setJsonSortKeys((v) => !v)}
                  className={`rounded-lg px-2.5 py-1 font-medium ${
                    jsonSortKeys ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white' : 'glass-subtle text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isSi ? 'යතුරු පෙළගස්වන්න' : 'Sort keys'}
                </button>
              </div>
              {jsonResult.ok && (
                <button
                  type="button"
                  onClick={() => copyText(jsonResult.output)}
                  className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {isSi ? 'පිටපත් කරන්න' : 'Copy'}
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <textarea
                rows={12}
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                className={inputCls}
                placeholder='{"key": "value"}'
              />
              <div className="glass-subtle rounded-xl p-3">
                {jsonResult.ok ? (
                  <pre className="learnos-scroll max-h-64 overflow-auto font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-all">
                    {jsonResult.output}
                  </pre>
                ) : (
                  <div className="text-xs text-rose-500 font-mono">{jsonResult.error}</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 2. Base64 & URL Codec */}
        {activeTool === 'codec' && (
          <div className="space-y-3">
            <div className="row-between">
              <div className="flex items-center gap-2 text-xs">
                <div className="glass-subtle inline-flex rounded-lg p-0.5">
                  {(['b64', 'url'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCodecMode(m)}
                      className={`rounded-md px-2.5 py-1 font-medium ${
                        codecMode === m ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {m === 'b64' ? 'Base64 (UTF-8)' : 'URL Component'}
                    </button>
                  ))}
                </div>
                <div className="glass-subtle inline-flex rounded-lg p-0.5">
                  {(['encode', 'decode'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setCodecDir(d)}
                      className={`rounded-md px-2.5 py-1 font-medium ${
                        codecDir === d ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {d === 'encode' ? (isSi ? 'කේතනය' : 'Encode') : isSi ? 'විකේතනය' : 'Decode'}
                    </button>
                  ))}
                </div>
              </div>
              {codecResult.ok && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCodecInput(codecResult.output);
                      setCodecDir((d) => (d === 'encode' ? 'decode' : 'encode'));
                    }}
                    className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    {isSi ? 'මාරු කරන්න' : 'Swap'}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(codecResult.output)}
                    className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {isSi ? 'පිටපත් කරන්න' : 'Copy'}
                  </button>
                </div>
              )}
            </div>
            <textarea rows={5} value={codecInput} onChange={(e) => setCodecInput(e.target.value)} className={inputCls} />
            <div className="glass-subtle rounded-xl p-3">
              {codecResult.ok ? (
                <pre className="font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-all">
                  {codecResult.output}
                </pre>
              ) : (
                <div className="text-xs text-rose-500">{codecResult.error}</div>
              )}
            </div>
          </div>
        )}

        {/* 3. Hash Generator */}
        {activeTool === 'hash' && (
          <div className="space-y-3">
            <div className="row-between">
              <div className="glass-subtle inline-flex rounded-lg p-0.5 text-xs">
                {(['hex', 'base64'] as const).map((enc) => (
                  <button
                    key={enc}
                    type="button"
                    onClick={() => setHashEnc(enc)}
                    className={`rounded-md px-2.5 py-1 font-medium uppercase ${
                      hashEnc === enc ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {enc}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={hashCompare}
                onChange={(e) => setHashCompare(e.target.value)}
                placeholder={isSi ? 'සැසඳීමට හෑෂ් අගය අලවන්න...' : 'Paste expected hash to verify match...'}
                className="w-full sm:w-72 rounded-xl border border-slate-300/70 bg-white/80 px-3 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
            </div>
            <textarea rows={3} value={hashInput} onChange={(e) => setHashInput(e.target.value)} className={inputCls} />
            <div className="space-y-2">
              {(['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const).map((alg) => {
                const val = hashes[alg] || '';
                const matched = Boolean(hashCompare.trim() && val.toLowerCase() === hashCompare.trim().toLowerCase());
                return (
                  <div
                    key={alg}
                    className={`glass-subtle flex items-center justify-between gap-3 rounded-xl px-3 py-2 ${
                      matched ? 'ring-1 ring-emerald-500' : ''
                    }`}
                  >
                    <span className="w-16 shrink-0 font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {alg}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                      {val}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(val)}
                      className="rounded-lg p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. UUID & Passwords */}
        {activeTool === 'uuid' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="glass-subtle rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <Fingerprint className="accent-text h-3.5 w-3.5" />
                  UUID v4
                </span>
                <div className="flex items-center gap-2">
                  <AppSelect
                    value={String(uuidCount)}
                    onValueChange={(val) => {
                      const c = Number(val);
                      setUuidCount(c);
                      setUuidList(Array.from({ length: c }, () => crypto.randomUUID()));
                    }}
                    ariaLabel="UUID count"
                    variant="panel"
                    size="xs"
                    className="font-mono"
                    options={[1, 5, 10, 20].map((n) => ({
                      value: String(n),
                      label: String(n),
                    }))}
                  />
                  <button
                    type="button"
                    onClick={() => setUuidList(Array.from({ length: uuidCount }, () => crypto.randomUUID()))}
                    className="accent-btn rounded-lg px-2.5 py-1 text-xs font-semibold"
                  >
                    {isSi ? 'නව' : 'Generate'}
                  </button>
                </div>
              </div>
              <div className="learnos-scroll max-h-52 space-y-1.5 overflow-y-auto">
                {uuidList.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => copyText(u)}
                    className="glass-panel flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 font-mono text-xs text-slate-800 hover:brightness-110 dark:text-slate-100"
                  >
                    <span className="truncate">{u}</span>
                    <Copy className="h-3 w-3 shrink-0 opacity-60" />
                  </button>
                ))}
              </div>
            </div>

            <div className="glass-subtle rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {isSi ? 'මුරපද ජනකය' : 'Password / Token'}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-emerald-500">
                  ~{pwEntropy} bits
                </span>
              </div>
              <div className="glass-panel flex items-center justify-between gap-2 rounded-xl px-3 py-2.5">
                <span className="min-w-0 flex-1 truncate font-mono text-sm font-semibold text-slate-900 dark:text-white">
                  {pwValue}
                </span>
                <button type="button" onClick={() => copyText(pwValue)} className="rounded-lg p-1 text-slate-500 hover:text-white">
                  <Copy className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="font-mono tabular-nums w-16">{isSi ? `දිග ${pwLen}` : `Len: ${pwLen}`}</span>
                <input
                  type="range"
                  min={8}
                  max={64}
                  value={pwLen}
                  onChange={(e) => setPwLen(Number(e.target.value))}
                  className="flex-1"
                />
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-slate-700 dark:text-slate-200">
                {[
                  { label: 'A-Z', val: pwUpper, set: setPwUpper },
                  { label: 'a-z', val: pwLower, set: setPwLower },
                  { label: '0-9', val: pwNum, set: setPwNum },
                  { label: '!@#', val: pwSym, set: setPwSym },
                ].map((opt) => (
                  <label key={opt.label} className="inline-flex items-center gap-1.5 cursor-pointer font-mono">
                    <input type="checkbox" checked={opt.val} onChange={(e) => opt.set(e.target.checked)} />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
              <button type="button" onClick={regeneratePassword} className="accent-btn w-full rounded-xl py-2 text-xs font-semibold">
                {isSi ? 'අලුත් මුරපදයක් සාදන්න' : 'Regenerate Password'}
              </button>
            </div>
          </div>
        )}

        {/* 5. Regex Tester */}
        {activeTool === 'regex' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input
                type="text"
                value={regexPattern}
                onChange={(e) => setRegexPattern(e.target.value)}
                placeholder="Pattern..."
                className={`${inputCls} sm:col-span-3`}
              />
              <input
                type="text"
                value={regexFlags}
                onChange={(e) => setRegexFlags(e.target.value.replace(/[^gimsuvy]/g, ''))}
                placeholder="Flags (gim)"
                className={inputCls}
              />
            </div>
            <textarea rows={4} value={regexText} onChange={(e) => setRegexText(e.target.value)} className={inputCls} />
            {regexResult.ok ? (
              <div className="space-y-2">
                <div className="glass-subtle rounded-xl p-3 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                  {regexResult.slices.map((s, idx) =>
                    s.match ? (
                      <mark key={idx} className="rounded bg-[var(--accent-soft)] px-0.5 text-slate-900 dark:text-white">
                        {s.text}
                      </mark>
                    ) : (
                      <React.Fragment key={idx}>{s.text}</React.Fragment>
                    )
                  )}
                </div>
                <div className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {isSi ? `ගැලපුම්: ${regexResult.matches.length}` : `Matches: ${regexResult.matches.length}`}
                  {regexResult.matches.slice(0, 6).map((m, i) => (
                    <span key={i} className="ml-3">
                      #{i + 1}: {m[0]} {m.length > 1 ? `(${m.slice(1).join(', ')})` : ''}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-xs font-mono text-rose-500">{regexResult.error}</div>
            )}
          </div>
        )}

        {/* 6. Unix Timestamp */}
        {activeTool === 'timestamp' && (
          <div className="space-y-4">
            <div className="glass-subtle flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3">
              <div className="font-mono text-xs tabular-nums">
                <span className="text-slate-500 dark:text-slate-400">{isSi ? 'දැන් Epoch (s): ' : 'Now (s): '}</span>
                <strong className="text-sm text-slate-900 dark:text-white">{Math.floor(nowMs / 1000)}</strong>
                <span className="ml-4 text-slate-500 dark:text-slate-400">ms: </span>
                <strong className="text-slate-800 dark:text-slate-200">{nowMs}</strong>
              </div>
              <button
                type="button"
                onClick={() => setEpochLive((v) => !v)}
                className="glass-panel rounded-lg px-2.5 py-1 text-xs font-medium"
              >
                {epochLive ? (isSi ? 'නවත්වන්න' : 'Pause') : isSi ? 'සජීවී' : 'Resume'}
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {isSi ? 'Unix Epoch (තත්පර හෝ මිලිතත්පර)' : 'Epoch (seconds or ms)'}
                </label>
                <input type="text" value={epochInput} onChange={(e) => setEpochInput(e.target.value)} className={inputCls} />
                {parsedEpochDate ? (
                  <div className="glass-subtle rounded-xl p-3 space-y-1 font-mono text-xs">
                    <div>UTC: {parsedEpochDate.toUTCString()}</div>
                    <div>ISO: {parsedEpochDate.toISOString()}</div>
                    <div>Local: {parsedEpochDate.toLocaleString()}</div>
                  </div>
                ) : (
                  <div className="text-xs text-rose-500">{isSi ? 'වලංගු නොවන අගයකි' : 'Invalid epoch number'}</div>
                )}
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {isSi ? 'දිනය හා වේලාව → Epoch' : 'Date/Time → Epoch'}
                </label>
                <input
                  type="datetime-local"
                  value={isoInput}
                  onChange={(e) => {
                    setIsoInput(e.target.value);
                    const ms = Date.parse(e.target.value);
                    if (Number.isFinite(ms)) setEpochInput(String(Math.floor(ms / 1000)));
                  }}
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        )}

        {/* 7. JWT Inspector */}
        {activeTool === 'jwt' && (
          <div className="space-y-3">
            <textarea rows={3} value={jwtInput} onChange={(e) => setJwtInput(e.target.value)} className={inputCls} />
            <div className="muted-2xs">
              {isSi
                ? 'සටහන: අත්සන සත්‍යාපනයකින් තොරව දත්ත පමණක් දේශීයව කියවයි.'
                : 'Client-side decode only (does not verify cryptographic signature).'}
            </div>
            {jwtParsed.ok ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="glass-subtle rounded-xl p-3">
                  <div className="mb-1 font-mono text-[11px] font-semibold uppercase text-slate-500">Header</div>
                  <pre className="font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                    {JSON.stringify(jwtParsed.header, null, 2)}
                  </pre>
                </div>
                <div className="glass-subtle rounded-xl p-3">
                  <div className="mb-1 font-mono text-[11px] font-semibold uppercase text-slate-500">Payload</div>
                  <pre className="font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                    {JSON.stringify(jwtParsed.payload, null, 2)}
                  </pre>
                  {typeof jwtParsed.payload.exp === 'number' && (
                    <div className="mt-2 border-t border-white/10 pt-2 font-mono text-[11px] text-slate-400">
                      exp: {new Date(jwtParsed.payload.exp * 1000).toISOString()}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-xs font-mono text-rose-500">{jwtParsed.error}</div>
            )}
          </div>
        )}

        {/* 8. Color & Contrast */}
        {activeTool === 'color' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="glass-subtle rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <span>{isSi ? 'ඉදිරිපස වර්ණය' : 'Foreground'}</span>
                  <label className="relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300/70 px-2 py-1 text-[11px] font-mono hover:border-[var(--accent-primary)] dark:border-white/15">
                    <span
                      className="h-4 w-6 rounded border border-white/25 shadow-xs"
                      style={{ backgroundColor: normalizeToStrictHex(fgHex, '#f8fafc') }}
                    />
                    <span>{isSi ? 'තෝරන්න' : 'Pick'}</span>
                    <input
                      type="color"
                      aria-label={isSi ? 'ඉදිරිපස වර්ණය තෝරන්න' : 'Pick Foreground Color'}
                      value={normalizeToStrictHex(fgHex, '#f8fafc')}
                      onChange={(e) => setFgHex(e.target.value.toUpperCase())}
                      className="sr-only"
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={fgHex}
                  onChange={(e) => setFgHex(e.target.value)}
                  placeholder="#F8FAFC"
                  className={inputCls}
                />
                {colorStats.fgRgb && colorStats.fgHsl && (
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    rgb({colorStats.fgRgb.join(', ')}) · hsl({colorStats.fgHsl[0]}, {colorStats.fgHsl[1]}%, {colorStats.fgHsl[2]}%)
                  </div>
                )}
              </div>
              <div className="glass-subtle rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <span>{isSi ? 'පසුබිම් වර්ණය' : 'Background'}</span>
                  <label className="relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300/70 px-2 py-1 text-[11px] font-mono hover:border-[var(--accent-primary)] dark:border-white/15">
                    <span
                      className="h-4 w-6 rounded border border-white/25 shadow-xs"
                      style={{ backgroundColor: normalizeToStrictHex(bgHex, '#0f172a') }}
                    />
                    <span>{isSi ? 'තෝරන්න' : 'Pick'}</span>
                    <input
                      type="color"
                      aria-label={isSi ? 'පසුබිම් වර්ණය තෝරන්න' : 'Pick Background Color'}
                      value={normalizeToStrictHex(bgHex, '#0f172a')}
                      onChange={(e) => setBgHex(e.target.value.toUpperCase())}
                      className="sr-only"
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={bgHex}
                  onChange={(e) => setBgHex(e.target.value)}
                  placeholder="#0F172A"
                  className={inputCls}
                />
                {colorStats.bgRgb && (
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    rgb({colorStats.bgRgb.join(', ')})
                  </div>
                )}
              </div>
            </div>

            <div className="row-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  ['Obsidian', '#F8FAFC', '#0F172A'],
                  ['Daylight', '#0F172A', '#F8FAFC'],
                  ['Emerald', '#10B981', '#062019'],
                  ['Amber Alert', '#FEF3C7', '#78350F'],
                ].map(([label, fg, bg]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setFgHex(fg);
                      setBgHex(bg);
                    }}
                    className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
                  >
                    <span className="h-2.5 w-2.5 rounded-full border border-white/30" style={{ backgroundColor: bg }} />
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const prevFg = fgHex;
                  setFgHex(bgHex);
                  setBgHex(prevFg);
                }}
                className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                {isSi ? 'වර්ණ මාරු කරන්න' : 'Swap FG / BG'}
              </button>
            </div>

            {colorStats.ratio !== null && colorStats.fgRgb && colorStats.bgRgb && (
              <div
                className="rounded-2xl border border-slate-300/40 p-5 flex flex-wrap items-center justify-between gap-4 dark:border-white/15"
                style={{
                  backgroundColor: normalizeToStrictHex(bgHex, '#0f172a'),
                  color: normalizeToStrictHex(fgHex, '#f8fafc'),
                }}
              >
                <div>
                  <div className="text-base font-bold">{isSi ? 'පෙළ නිරූපණ පෙරදසුන' : 'Readable Text Preview'}</div>
                  <div className="text-xs opacity-90">{isSi ? 'WCAG ප්‍රභේදන අනුපාත පරීක්ෂාව' : 'WCAG 2.1 contrast check'}</div>
                </div>
                <div className="font-mono text-sm font-bold tabular-nums">
                  {colorStats.ratio.toFixed(2)}:1 · AA {colorStats.ratio >= 4.5 ? 'PASS' : 'FAIL'} · AAA {colorStats.ratio >= 7 ? 'PASS' : 'FAIL'}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 9. Text Inspector & Case */}
        {activeTool === 'text' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
              <span>
                {textStats.chars} {isSi ? 'අකුරු' : 'chars'} · {textStats.words} {isSi ? 'වචන' : 'words'} · {textStats.lines}{' '}
                {isSi ? 'පේළි' : 'lines'} · {textStats.bytes} B
              </span>
              <button type="button" onClick={() => copyText(textInput)} className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs">
                <Copy className="h-3.5 w-3.5" />
                {isSi ? 'පිටපත් කරන්න' : 'Copy'}
              </button>
            </div>
            <textarea rows={6} value={textInput} onChange={(e) => setTextInput(e.target.value)} className={inputCls} />
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                { id: 'upper', label: 'UPPER' },
                { id: 'lower', label: 'lower' },
                { id: 'title', label: 'Title Case' },
                { id: 'camel', label: 'camelCase' },
                { id: 'snake', label: 'snake_case' },
                { id: 'kebab', label: 'kebab-case' },
                { id: 'sort', label: isSi ? 'පේළි පෙළගස්වන්න' : 'Sort Lines' },
                { id: 'dedupe', label: isSi ? 'අනුපිටපත් ඉවත් කරන්න' : 'Dedupe Lines' },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => transformCase(btn.id)}
                  className="glass-subtle rounded-lg px-2.5 py-1 font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 10. Base & Byte Units */}
        {activeTool === 'bases' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="glass-subtle rounded-xl p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {isSi ? 'සංඛ්‍යා පාද පරිවර්තනය' : 'Arbitrary-Precision Base Converter'}
              </div>
              <div className="flex gap-2">
                <AppSelect
                  value={String(baseFrom)}
                  onValueChange={(val) => setBaseFrom(Number(val) as 2 | 8 | 10 | 16)}
                  ariaLabel="Base"
                  variant="panel"
                  size="md"
                  className="shrink-0 font-mono"
                  options={[
                    { value: '10', label: 'DEC (10)' },
                    { value: '16', label: 'HEX (16)' },
                    { value: '8', label: 'OCT (8)' },
                    { value: '2', label: 'BIN (2)' },
                  ]}
                />
                <input type="text" value={baseNumInput} onChange={(e) => setBaseNumInput(e.target.value)} className={inputCls} />
              </div>
              {baseConverted ? (
                <div className="space-y-1.5 font-mono text-xs tabular-nums">
                  {(['hex', 'dec', 'oct', 'bin'] as const).map((k) => (
                    <div key={k} className="glass-panel flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5">
                      <span className="uppercase text-slate-500">{k}</span>
                      <span className="truncate text-slate-900 dark:text-slate-100">{baseConverted[k]}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-rose-500">{isSi ? 'වලංගු නොවන සංඛ්‍යාවකි' : 'Invalid number for selected base'}</div>
              )}
            </div>

            <div className="glass-subtle rounded-xl p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {isSi ? 'දත්ත ප්‍රමාණ පරිවර්තනය (SI / IEC)' : 'Data Size Converter (SI / IEC)'}
              </div>
              <div className="flex gap-2">
                <input type="number" min={0} value={byteAmt} onChange={(e) => setByteAmt(e.target.value)} className={inputCls} />
                <AppSelect
                  value={byteUnit}
                  onValueChange={(val) => setByteUnit(val as typeof byteUnit)}
                  ariaLabel="Byte unit"
                  variant="panel"
                  size="md"
                  className="shrink-0 font-mono"
                  options={(['B', 'KB', 'MB', 'GB', 'KiB', 'MiB', 'GiB'] as const).map((u) => ({
                    value: u,
                    label: u,
                  }))}
                />
              </div>
              {byteTable && (
                <div className="grid grid-cols-2 gap-1.5 font-mono text-xs tabular-nums">
                  {Object.entries(byteTable).map(([unit, val]) => (
                    <div key={unit} className="glass-panel flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5">
                      <span className="text-slate-500">{unit}</span>
                      <span className="truncate text-slate-900 dark:text-slate-100">{val}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

export const extraToolsPlugin: ToolPlugin = {
  id: 'extra_tools',
  name: 'Extra',
  shortName: 'Extra',
  subtitle: 'JSON, Base64, Hash, UUID, Regex, Timestamp, JWT, Color & Unit tools',
  description:
    'Ten everyday developer and STEM utilities inspired by IT-Tools: JSON formatter, Base64/URL codec, WebCrypto hashes, UUID/password generator, Regex tester, Unix epoch converter, JWT decoder, WCAG contrast, text stats, and base/byte converters.',
  category: 'reference',
  icon: Wrench,
  defaultEnabled: false,
  experimental: true,
  getStatus: () => ({
    label: '10 utilities',
    active: false,
  }),
  render: (ctx) => <ExtraToolsPanel ctx={ctx} />,
};
