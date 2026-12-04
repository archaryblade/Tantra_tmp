import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Calculator,
  Check,
  Coffee,
  Delete,
  History,
  Inbox,
  Quote,
  RefreshCw,
  Sparkles,
  Trash2,
  Wind,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AppSelect } from '../components/ui.tsx';
import { useI18n } from '../hooks/useI18n.ts';
import { focus, planning } from '../commands/index.ts';
import { formatMin12 } from '../lib/time.ts';
import type { DistractionItem } from '../types.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';

type MiniToolTab = 'calculator' | 'utilities';
type CalcMode = 'standard' | 'scientific' | 'programmer';
type AngleUnit = 'DEG' | 'RAD' | 'GRAD';
type Radix = 16 | 10 | 8 | 2;
type WordBits = 64 | 32 | 16 | 8;

interface CalcHistoryEntry {
  id: string;
  mode: CalcMode;
  expr: string;
  result: string;
  rawNumeric?: number;
  rawBigInt?: string;
}

const WORD_SIZE_ORDER: Array<{ bits: WordBits; label: string }> = [
  { bits: 64, label: 'QWORD' },
  { bits: 32, label: 'DWORD' },
  { bits: 16, label: 'WORD' },
  { bits: 8, label: 'BYTE' },
];

function formatStdNumber(n: number, forceSci = false): string {
  if (!Number.isFinite(n)) return 'Error';
  const normalized = Object.is(n, -0) ? 0 : n;
  if (forceSci && normalized !== 0) {
    return normalized.toExponential(8).replace(/\.?0+e/, 'e');
  }
  const abs = Math.abs(normalized);
  if (abs !== 0 && (abs >= 1e15 || abs < 1e-10)) {
    return normalized.toExponential(10).replace(/\.?0+e/, 'e');
  }
  const rounded = Number(normalized.toPrecision(14));
  const str = String(rounded);
  if (str.includes('e')) return str;
  const [intPart, decPart] = str.split('.');
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decPart !== undefined ? `${withCommas}.${decPart}` : withCommas;
}

function stripCommas(s: string): string {
  return s.replace(/,/g, '');
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) return NaN;
  if (n > 170) return Infinity;
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function groupDigits(str: string, size: number, sep = ' '): string {
  if (str.length <= size) return str;
  const out: string[] = [];
  for (let i = str.length; i > 0; i -= size) {
    out.unshift(str.slice(Math.max(0, i - size), i));
  }
  return out.join(sep);
}

function formatBigIntBase(val: bigint, bits: WordBits, radix: Radix): string {
  if (radix === 10) {
    const signed = BigInt.asIntN(bits, val);
    const neg = signed < 0n;
    const digits = (neg ? -signed : signed).toString(10);
    return `${neg ? '-' : ''}${groupDigits(digits, 3, ',')}`;
  }
  const unsigned = BigInt.asUintN(bits, val);
  const raw = unsigned.toString(radix).toUpperCase();
  if (radix === 16) return groupDigits(raw, 4, ' ');
  if (radix === 8) return groupDigits(raw, 3, ' ');
  const padLen = Math.ceil(raw.length / 4) * 4;
  return groupDigits(raw.padStart(Math.max(4, padLen), '0'), 4, ' ');
}

function parseRadixEntry(raw: string, radix: Radix, bits: WordBits): bigint {
  const clean = raw.replace(/[\s,]/g, '').toUpperCase();
  if (!clean || clean === '-') return 0n;
  if (radix === 10) {
    try {
      return BigInt.asIntN(bits, BigInt(clean));
    } catch {
      return 0n;
    }
  }
  const prefix = radix === 16 ? '0x' : radix === 8 ? '0o' : '0b';
  try {
    return BigInt.asIntN(bits, BigInt(prefix + clean.replace(/^-/, '')));
  } catch {
    return 0n;
  }
}

type SciToken =
  | { type: 'num'; val: number }
  | { type: 'op'; op: string }
  | { type: 'lparen' }
  | { type: 'rparen' };

function evaluateSciExpression(expr: string): number {
  const tokens: SciToken[] = [];
  let i = 0;
  const src = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');

  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    const prev = tokens[tokens.length - 1];
    const expectsUnary = !prev || prev.type === 'op' || prev.type === 'lparen';
    if (
      /[0-9.]/.test(ch) ||
      (ch === '-' && expectsUnary && i + 1 < src.length && /[0-9.]/.test(src[i + 1]))
    ) {
      let numStr = ch;
      i++;
      while (i < src.length && /[0-9.]/.test(src[i])) {
        numStr += src[i++];
      }
      if (i < src.length && (src[i] === 'e' || src[i] === 'E')) {
        numStr += src[i++];
        if (i < src.length && (src[i] === '+' || src[i] === '-')) {
          numStr += src[i++];
        }
        while (i < src.length && /[0-9]/.test(src[i])) {
          numStr += src[i++];
        }
      }
      const parsed = Number(numStr);
      if (Number.isNaN(parsed)) return NaN;
      tokens.push({ type: 'num', val: parsed });
      continue;
    }
    if (src.slice(i, i + 5) === 'yroot') {
      tokens.push({ type: 'op', op: 'yroot' });
      i += 5;
      continue;
    }
    if (src.slice(i, i + 3) === 'mod') {
      tokens.push({ type: 'op', op: 'mod' });
      i += 3;
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      if (ch === '-' && expectsUnary) {
        tokens.push({ type: 'op', op: 'neg' });
      } else {
        tokens.push({ type: 'op', op: ch });
      }
      i++;
      continue;
    }
    return NaN;
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    while (peek()?.type === 'op' && (peek() as { op: string }).op.match(/^[+-]$/)) {
      const op = (consume() as { op: string }).op;
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseMulDiv = (): number => {
    let left = parsePower();
    while (peek()?.type === 'op') {
      const op = (peek() as { op: string }).op;
      if (op !== '*' && op !== '/' && op !== 'mod') break;
      consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') left = right === 0 ? NaN : left / right;
      else left = right === 0 ? NaN : left % right;
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek()?.type === 'op') {
      const op = (peek() as { op: string }).op;
      if (op === '^' || op === 'yroot') {
        consume();
        const exp = parsePower();
        return op === '^' ? Math.pow(base, exp) : exp === 0 ? NaN : Math.pow(base, 1 / exp);
      }
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek()?.type === 'op' && (peek() as { op: string }).op === 'neg') {
      consume();
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = consume();
    if (!tok) return NaN;
    if (tok.type === 'num') return tok.val;
    if (tok.type === 'lparen') {
      const v = parseAddSub();
      if (peek()?.type === 'rparen') consume();
      return v;
    }
    return NaN;
  };

  const out = parseAddSub();
  return pos === tokens.length ? out : NaN;
}

const ScientificCalculator: React.FC<{
  isSi: boolean;
  onCopyResult: (msg: string) => void;
}> = ({ isSi, onCopyResult }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<CalcMode>('standard');
  const [display, setDisplay] = useState('0');
  const [expr, setExpr] = useState('');
  const [replaceNext, setReplaceNext] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Standard mode state
  const [stdAcc, setStdAcc] = useState<number | null>(null);
  const [stdOp, setStdOp] = useState<'+' | '-' | '*' | '/' | null>(null);
  const [stdLastOp, setStdLastOp] = useState<'+' | '-' | '*' | '/' | null>(null);
  const [stdLastOperand, setStdLastOperand] = useState<number | null>(null);

  // Scientific mode state
  const [angleUnit, setAngleUnit] = useState<AngleUnit>('DEG');
  const [sciSecond, setSciSecond] = useState(false);
  const [sciHyp, setSciHyp] = useState(false);
  const [forceSciNotation, setForceSciNotation] = useState(false);
  const [sciTokensExpr, setSciTokensExpr] = useState('');
  const [openParens, setOpenParens] = useState(0);

  // Programmer mode state
  const [radix, setRadix] = useState<Radix>(10);
  const [wordIdx, setWordIdx] = useState(0); // 0 = QWORD
  const wordBits = WORD_SIZE_ORDER[wordIdx].bits;
  const wordLabel = WORD_SIZE_ORDER[wordIdx].label;
  const [progVal, setProgVal] = useState<bigint>(0n);
  const [progEntryStr, setProgEntryStr] = useState('0');
  const [progAcc, setProgAcc] = useState<bigint | null>(null);
  const [progOp, setProgOp] = useState<string | null>(null);

  // Memory & History
  const [memoryVal, setMemoryVal] = useState<number | null>(null);
  const [history, setHistory] = useState<CalcHistoryEntry[]>([]);
  const [showHistoryMobile, setShowHistoryMobile] = useState(false);

  const pushHistory = useCallback((entry: Omit<CalcHistoryEntry, 'id'>) => {
    setHistory((prev) => [
      { ...entry, id: `ch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}` },
      ...prev.slice(0, 29),
    ]);
  }, []);

  const currentNumeric = useMemo(() => {
    if (mode === 'programmer') return Number(BigInt.asIntN(wordBits, progVal));
    const n = Number(stripCommas(display));
    return Number.isFinite(n) ? n : 0;
  }, [display, mode, progVal, wordBits]);

  const resetAll = useCallback(() => {
    setDisplay('0');
    setExpr('');
    setReplaceNext(true);
    setErrorMsg(null);
    setStdAcc(null);
    setStdOp(null);
    setStdLastOp(null);
    setStdLastOperand(null);
    setSciTokensExpr('');
    setOpenParens(0);
    setProgVal(0n);
    setProgEntryStr('0');
    setProgAcc(null);
    setProgOp(null);
  }, []);

  const clearEntry = useCallback(() => {
    setErrorMsg(null);
    if (mode === 'programmer') {
      setProgEntryStr('0');
      setProgVal(0n);
    } else {
      setDisplay('0');
    }
    setReplaceNext(true);
  }, [mode]);

  const switchMode = (next: CalcMode) => {
    if (next === mode) return;
    setMode(next);
    setErrorMsg(null);
    setExpr('');
    setReplaceNext(true);
    if (next === 'programmer') {
      const n = Math.trunc(Number(stripCommas(display)) || 0);
      const big = BigInt.asIntN(wordBits, BigInt(Number.isFinite(n) ? n : 0));
      setProgVal(big);
      setProgEntryStr(BigInt.asUintN(wordBits, big).toString(radix).toUpperCase());
      setProgAcc(null);
      setProgOp(null);
    } else {
      const num = mode === 'programmer' ? Number(BigInt.asIntN(wordBits, progVal)) : Number(stripCommas(display));
      setDisplay(formatStdNumber(Number.isFinite(num) ? num : 0, next === 'scientific' && forceSciNotation));
      setStdAcc(null);
      setStdOp(null);
      setSciTokensExpr('');
      setOpenParens(0);
    }
  };

  // Standard binary evaluator
  const applyStdOp = (a: number, b: number, op: '+' | '-' | '*' | '/'): number | string => {
    if (op === '+') return a + b;
    if (op === '-') return a - b;
    if (op === '*') return a * b;
    if (b === 0) return isSi ? 'ශුන්‍යයෙන් බෙදිය නොහැක' : 'Cannot divide by zero';
    return a / b;
  };

  const opSymbol = (op: string) => (op === '*' ? '×' : op === '/' ? '÷' : op === '-' ? '−' : op);

  // Input digit / decimal
  const handleDigit = useCallback(
    (d: string) => {
      setErrorMsg(null);
      if (mode === 'programmer') {
        const upper = d.toUpperCase();
        const allowed =
          radix === 2 ? '01' : radix === 8 ? '01234567' : radix === 10 ? '0123456789' : '0123456789ABCDEF';
        if (!allowed.includes(upper)) return;
        const nextStr = replaceNext || progEntryStr === '0' ? upper : progEntryStr + upper;
        const parsed = parseRadixEntry(nextStr, radix, wordBits);
        const masked = radix === 10 ? BigInt.asIntN(wordBits, parsed) : BigInt.asUintN(wordBits, parsed);
        // Reject overflow beyond wordBits in unsigned/signed bounds if length exploded
        if (nextStr.length > 64) return;
        setProgEntryStr(nextStr);
        setProgVal(BigInt.asIntN(wordBits, masked));
        setReplaceNext(false);
        return;
      }

      const raw = stripCommas(display);
      if (replaceNext) {
        setDisplay(d);
        setReplaceNext(false);
      } else {
        if (raw.replace(/[-.]/g, '').length >= 16) return;
        const nextRaw = raw === '0' ? d : raw + d;
        if (nextRaw.includes('.')) {
          const [intP, decP] = nextRaw.split('.');
          setDisplay(`${intP.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${decP}`);
        } else {
          setDisplay(nextRaw.replace(/\B(?=(\d{3})+(?!\d))/g, ','));
        }
      }
    },
    [display, mode, progEntryStr, radix, replaceNext, wordBits]
  );

  const handleDecimal = useCallback(() => {
    if (mode === 'programmer') return;
    setErrorMsg(null);
    if (replaceNext) {
      setDisplay('0.');
      setReplaceNext(false);
      return;
    }
    const raw = stripCommas(display);
    if (!raw.includes('.')) {
      setDisplay(`${display}.`);
    }
  }, [display, mode, replaceNext]);

  const handleBackspace = useCallback(() => {
    if (errorMsg) {
      resetAll();
      return;
    }
    if (replaceNext) return;
    if (mode === 'programmer') {
      const next = progEntryStr.length <= 1 ? '0' : progEntryStr.slice(0, -1);
      setProgEntryStr(next);
      setProgVal(parseRadixEntry(next, radix, wordBits));
      return;
    }
    const raw = stripCommas(display);
    const next = raw.length <= 1 || (raw.length === 2 && raw.startsWith('-')) ? '0' : raw.slice(0, -1);
    if (next.includes('.')) {
      const [intP, decP] = next.split('.');
      setDisplay(`${intP.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${decP}`);
    } else {
      setDisplay(next.replace(/\B(?=(\d{3})+(?!\d))/g, ','));
    }
  }, [display, errorMsg, mode, progEntryStr, radix, replaceNext, resetAll, wordBits]);

  const handleNegate = useCallback(() => {
    setErrorMsg(null);
    if (mode === 'programmer') {
      const next = BigInt.asIntN(wordBits, -progVal);
      setProgVal(next);
      setProgEntryStr(
        radix === 10
          ? next.toString(10)
          : BigInt.asUintN(wordBits, next).toString(radix).toUpperCase()
      );
      return;
    }
    const raw = stripCommas(display);
    if (raw === '0' || raw === '0.') return;
    const nextRaw = raw.startsWith('-') ? raw.slice(1) : `-${raw}`;
    if (nextRaw.includes('.')) {
      const [intP, decP] = nextRaw.split('.');
      setDisplay(`${intP.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${decP}`);
    } else {
      setDisplay(nextRaw.replace(/\B(?=(\d{3})+(?!\d))/g, ','));
    }
  }, [display, mode, progVal, radix, wordBits]);

  // Standard & Scientific & Programmer Operators
  const handleOperator = useCallback(
    (op: string) => {
      setErrorMsg(null);
      if (mode === 'standard') {
        const typedOp = op as '+' | '-' | '*' | '/';
        const cur = Number(stripCommas(display));
        if (stdOp && !replaceNext && stdAcc !== null) {
          const res = applyStdOp(stdAcc, cur, stdOp);
          if (typeof res === 'string') {
            setErrorMsg(res);
            return;
          }
          setStdAcc(res);
          setDisplay(formatStdNumber(res));
          setExpr(`${formatStdNumber(res)} ${opSymbol(typedOp)}`);
        } else {
          setStdAcc(cur);
          setExpr(`${formatStdNumber(cur)} ${opSymbol(typedOp)}`);
        }
        setStdOp(typedOp);
        setReplaceNext(true);
        return;
      }

      if (mode === 'scientific') {
        const curRaw = stripCommas(display);
        const appendOp = op === 'yroot' ? ' yroot ' : op === 'mod' ? ' mod ' : ` ${op} `;
        if (replaceNext && sciTokensExpr && /[+\-*/^]$|mod $|yroot $/.test(sciTokensExpr.trimEnd() + (sciTokensExpr.endsWith(' ') ? ' ' : ''))) {
          const trimmed = sciTokensExpr.replace(/\s+(?:[+\-*/^]|mod|yroot)\s*$/, '');
          const nextE = `${trimmed}${appendOp}`;
          setSciTokensExpr(nextE);
          setExpr(nextE.replace(/\*/g, '×').replace(/\//g, '÷'));
          return;
        }
        const nextE = sciTokensExpr.trimEnd().endsWith(')')
          ? `${sciTokensExpr}${appendOp}`
          : `${sciTokensExpr}${curRaw}${appendOp}`;
        setSciTokensExpr(nextE);
        setExpr(nextE.replace(/\*/g, '×').replace(/\//g, '÷'));
        setReplaceNext(true);
        return;
      }

      // Programmer mode operator
      const cur = BigInt.asIntN(wordBits, progVal);
      if (progOp && !replaceNext && progAcc !== null) {
        const nextVal = evalProgOp(progAcc, cur, progOp, wordBits);
        if (nextVal === null) {
          setErrorMsg(isSi ? 'ශුන්‍යයෙන් බෙදිය නොහැක' : 'Cannot divide by zero');
          return;
        }
        setProgAcc(nextVal);
        setProgVal(nextVal);
        setProgEntryStr(
          radix === 10
            ? nextVal.toString(10)
            : BigInt.asUintN(wordBits, nextVal).toString(radix).toUpperCase()
        );
        setExpr(`${formatBigIntBase(nextVal, wordBits, radix)} ${op}`);
      } else {
        setProgAcc(cur);
        setExpr(`${formatBigIntBase(cur, wordBits, radix)} ${op}`);
      }
      setProgOp(op);
      setReplaceNext(true);
    },
    [display, isSi, mode, progAcc, progOp, progVal, radix, replaceNext, sciTokensExpr, stdAcc, stdOp, wordBits]
  );

  const handleEquals = useCallback(() => {
    setErrorMsg(null);
    if (mode === 'standard') {
      const cur = Number(stripCommas(display));
      if (stdOp && stdAcc !== null) {
        const res = applyStdOp(stdAcc, cur, stdOp);
        if (typeof res === 'string') {
          setErrorMsg(res);
          return;
        }
        const fullExpr = `${formatStdNumber(stdAcc)} ${opSymbol(stdOp)} ${formatStdNumber(cur)} =`;
        const formatted = formatStdNumber(res);
        setExpr(fullExpr);
        setDisplay(formatted);
        setStdLastOp(stdOp);
        setStdLastOperand(cur);
        setStdOp(null);
        setStdAcc(null);
        setReplaceNext(true);
        pushHistory({ mode: 'standard', expr: fullExpr, result: formatted, rawNumeric: res });
      } else if (stdLastOp && stdLastOperand !== null) {
        const res = applyStdOp(cur, stdLastOperand, stdLastOp);
        if (typeof res === 'string') {
          setErrorMsg(res);
          return;
        }
        const fullExpr = `${formatStdNumber(cur)} ${opSymbol(stdLastOp)} ${formatStdNumber(stdLastOperand)} =`;
        const formatted = formatStdNumber(res);
        setExpr(fullExpr);
        setDisplay(formatted);
        setReplaceNext(true);
        pushHistory({ mode: 'standard', expr: fullExpr, result: formatted, rawNumeric: res });
      }
      return;
    }

    if (mode === 'scientific') {
      const curRaw = stripCommas(display);
      let full = sciTokensExpr.trimEnd().endsWith(')') ? sciTokensExpr : `${sciTokensExpr}${curRaw}`;
      for (let p = 0; p < openParens; p++) full += ')';
      const val = evaluateSciExpression(full);
      if (!Number.isFinite(val)) {
        setErrorMsg(isSi ? 'වලංගු නොවන ගණනයකි' : 'Invalid calculation');
        return;
      }
      const formatted = formatStdNumber(val, forceSciNotation);
      const prettyExpr = `${full.replace(/\*/g, '×').replace(/\//g, '÷')} =`;
      setExpr(prettyExpr);
      setDisplay(formatted);
      setSciTokensExpr('');
      setOpenParens(0);
      setReplaceNext(true);
      pushHistory({ mode: 'scientific', expr: prettyExpr, result: formatted, rawNumeric: val });
      return;
    }

    // Programmer equals
    if (progOp && progAcc !== null) {
      const cur = BigInt.asIntN(wordBits, progVal);
      const res = evalProgOp(progAcc, cur, progOp, wordBits);
      if (res === null) {
        setErrorMsg(isSi ? 'ශුන්‍යයෙන් බෙදිය නොහැක' : 'Cannot divide by zero');
        return;
      }
      const fullExpr = `${formatBigIntBase(progAcc, wordBits, radix)} ${progOp} ${formatBigIntBase(cur, wordBits, radix)} =`;
      const formatted = formatBigIntBase(res, wordBits, radix);
      setExpr(fullExpr);
      setProgVal(res);
      setProgEntryStr(
        radix === 10 ? res.toString(10) : BigInt.asUintN(wordBits, res).toString(radix).toUpperCase()
      );
      setProgAcc(null);
      setProgOp(null);
      setReplaceNext(true);
      pushHistory({ mode: 'programmer', expr: fullExpr, result: formatted, rawBigInt: res.toString() });
    }
  }, [
    display,
    forceSciNotation,
    isSi,
    mode,
    openParens,
    progAcc,
    progOp,
    progVal,
    pushHistory,
    radix,
    sciTokensExpr,
    stdAcc,
    stdLastOp,
    stdLastOperand,
    stdOp,
    wordBits,
  ]);

  const handlePercent = useCallback(() => {
    if (mode !== 'standard') return;
    setErrorMsg(null);
    const cur = Number(stripCommas(display));
    const val =
      stdAcc !== null && (stdOp === '+' || stdOp === '-')
        ? (stdAcc * cur) / 100
        : cur / 100;
    setDisplay(formatStdNumber(val));
    setReplaceNext(true);
  }, [display, mode, stdAcc, stdOp]);

  const applyUnaryStd = useCallback(
    (kind: 'inv' | 'sqr' | 'sqrt') => {
      setErrorMsg(null);
      const cur = Number(stripCommas(display));
      let res = NaN;
      let label = '';
      if (kind === 'inv') {
        if (cur === 0) {
          setErrorMsg(isSi ? 'ශුන්‍යයෙන් බෙදිය නොහැක' : 'Cannot divide by zero');
          return;
        }
        res = 1 / cur;
        label = `1/(${formatStdNumber(cur)})`;
      } else if (kind === 'sqr') {
        res = cur * cur;
        label = `sqr(${formatStdNumber(cur)})`;
      } else {
        if (cur < 0) {
          setErrorMsg(isSi ? 'වලංගු නොවන ආදානයකි' : 'Invalid input');
          return;
        }
        res = Math.sqrt(cur);
        label = `√(${formatStdNumber(cur)})`;
      }
      const formatted = formatStdNumber(res, mode === 'scientific' && forceSciNotation);
      setDisplay(formatted);
      if (!stdOp && mode === 'standard') setExpr(label);
      setReplaceNext(true);
      if (!stdOp && !sciTokensExpr) {
        pushHistory({ mode, expr: `${label} =`, result: formatted, rawNumeric: res });
      }
    },
    [display, forceSciNotation, isSi, mode, pushHistory, sciTokensExpr, stdOp]
  );

  const toRadians = useCallback(
    (x: number) => (angleUnit === 'DEG' ? (x * Math.PI) / 180 : angleUnit === 'GRAD' ? (x * Math.PI) / 200 : x),
    [angleUnit]
  );
  const fromRadians = useCallback(
    (rad: number) => (angleUnit === 'DEG' ? (rad * 180) / Math.PI : angleUnit === 'GRAD' ? (rad * 200) / Math.PI : rad),
    [angleUnit]
  );

  const applySciUnary = useCallback(
    (fn: string) => {
      setErrorMsg(null);
      const x = Number(stripCommas(display));
      let res = NaN;
      switch (fn) {
        case 'sin':
          res = Math.sin(toRadians(x));
          break;
        case 'cos':
          res = Math.cos(toRadians(x));
          break;
        case 'tan': {
          const rad = toRadians(x);
          res = Math.abs(Math.cos(rad)) < 1e-15 ? NaN : Math.tan(rad);
          break;
        }
        case 'asin':
          res = fromRadians(Math.asin(x));
          break;
        case 'acos':
          res = fromRadians(Math.acos(x));
          break;
        case 'atan':
          res = fromRadians(Math.atan(x));
          break;
        case 'sinh':
          res = Math.sinh(x);
          break;
        case 'cosh':
          res = Math.cosh(x);
          break;
        case 'tanh':
          res = Math.tanh(x);
          break;
        case 'asinh':
          res = Math.asinh(x);
          break;
        case 'acosh':
          res = Math.acosh(x);
          break;
        case 'atanh':
          res = Math.atanh(x);
          break;
        case 'sqr':
          res = x * x;
          break;
        case 'cube':
          res = x * x * x;
          break;
        case 'sqrt':
          res = x < 0 ? NaN : Math.sqrt(x);
          break;
        case 'cbrt':
          res = Math.cbrt(x);
          break;
        case 'pow10':
          res = Math.pow(10, x);
          break;
        case 'pow2':
          res = Math.pow(2, x);
          break;
        case 'exp':
          res = Math.exp(x);
          break;
        case 'log':
          res = x <= 0 ? NaN : Math.log10(x);
          break;
        case 'log2':
          res = x <= 0 ? NaN : Math.log2(x);
          break;
        case 'ln':
          res = x <= 0 ? NaN : Math.log(x);
          break;
        case 'abs':
          res = Math.abs(x);
          break;
        case 'fact':
          res = factorial(x);
          break;
        case 'inv':
          res = x === 0 ? NaN : 1 / x;
          break;
        default:
          break;
      }
      if (!Number.isFinite(res)) {
        setErrorMsg(isSi ? 'වලංගු නොවන ආදානයකි' : 'Invalid input');
        return;
      }
      // Clean floating rounding near 0 for trig (e.g. sin(180°))
      if (Math.abs(res) < 1e-14) res = 0;
      const formatted = formatStdNumber(res, forceSciNotation);
      setDisplay(formatted);
      setReplaceNext(true);
      if (!sciTokensExpr) {
        const label = `${fn}(${formatStdNumber(x)}) =`;
        setExpr(label);
        pushHistory({ mode: 'scientific', expr: label, result: formatted, rawNumeric: res });
      }
    },
    [display, forceSciNotation, fromRadians, isSi, pushHistory, sciTokensExpr, toRadians]
  );

  const insertSciParen = useCallback(
    (p: '(' | ')') => {
      if (mode !== 'scientific') return;
      setErrorMsg(null);
      if (p === '(') {
        const next = `${sciTokensExpr}(`;
        setSciTokensExpr(next);
        setExpr(next.replace(/\*/g, '×').replace(/\//g, '÷'));
        setOpenParens((n) => n + 1);
        setReplaceNext(true);
      } else if (openParens > 0) {
        const curRaw = stripCommas(display);
        const next = sciTokensExpr.trimEnd().endsWith(')')
          ? `${sciTokensExpr})`
          : `${sciTokensExpr}${curRaw})`;
        setSciTokensExpr(next);
        setExpr(next.replace(/\*/g, '×').replace(/\//g, '÷'));
        setOpenParens((n) => Math.max(0, n - 1));
        setReplaceNext(true);
      }
    },
    [display, mode, openParens, sciTokensExpr]
  );

  const handleProgNot = () => {
    const next = BigInt.asIntN(wordBits, ~progVal);
    setProgVal(next);
    setProgEntryStr(
      radix === 10 ? next.toString(10) : BigInt.asUintN(wordBits, next).toString(radix).toUpperCase()
    );
    setReplaceNext(true);
  };

  // Keyboard support scoped to calculator panel
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (/^[0-9]$/.test(k)) {
      e.preventDefault();
      handleDigit(k);
    } else if (mode === 'programmer' && radix === 16 && /^[a-fA-F]$/.test(k)) {
      e.preventDefault();
      handleDigit(k.toUpperCase());
    } else if (k === '.' && mode !== 'programmer') {
      e.preventDefault();
      handleDecimal();
    } else if (k === '+' || k === '-' || k === '*' || k === '/') {
      e.preventDefault();
      handleOperator(k);
    } else if (k === '%' && mode === 'standard') {
      e.preventDefault();
      handlePercent();
    } else if ((k === '(' || k === ')') && mode === 'scientific') {
      e.preventDefault();
      insertSciParen(k);
    } else if (k === '^' && mode === 'scientific') {
      e.preventDefault();
      handleOperator('^');
    } else if (k === 'Enter' || k === '=') {
      e.preventDefault();
      handleEquals();
    } else if (k === 'Backspace') {
      e.preventDefault();
      handleBackspace();
    } else if (k === 'Escape') {
      e.preventDefault();
      resetAll();
    } else if (k === 'Delete') {
      e.preventDefault();
      clearEntry();
    }
  };

  const memoryAction = (kind: 'MC' | 'MR' | 'M+' | 'M-' | 'MS') => {
    const cur = currentNumeric;
    if (kind === 'MC') setMemoryVal(null);
    else if (kind === 'MS') setMemoryVal(cur);
    else if (kind === 'M+') setMemoryVal((m) => (m ?? 0) + cur);
    else if (kind === 'M-') setMemoryVal((m) => (m ?? 0) - cur);
    else if (kind === 'MR' && memoryVal !== null) {
      if (mode === 'programmer') {
        const big = BigInt.asIntN(wordBits, BigInt(Math.trunc(memoryVal)));
        setProgVal(big);
        setProgEntryStr(BigInt.asUintN(wordBits, big).toString(radix).toUpperCase());
      } else {
        setDisplay(formatStdNumber(memoryVal, mode === 'scientific' && forceSciNotation));
      }
      setReplaceNext(true);
    }
  };

  const mainReadout = useMemo(() => {
    if (errorMsg) return errorMsg;
    if (mode === 'programmer') return formatBigIntBase(progVal, wordBits, radix);
    return display;
  }, [display, errorMsg, mode, progVal, radix, wordBits]);

  const btnBase =
    'rounded-xl text-sm font-medium transition-all active:scale-[0.97] select-none flex items-center justify-center h-11';
  const btnNum = `${btnBase} glass-panel text-slate-900 dark:text-slate-100 hover:brightness-110 font-semibold`;
  const btnFn = `${btnBase} glass-subtle text-slate-700 dark:text-slate-200 hover:brightness-110`;
  const btnAccent = `${btnBase} accent-btn font-semibold`;

  const isHexDisabled = (d: string) => {
    if (radix === 16) return false;
    if (radix === 10) return 'ABCDEF'.includes(d);
    if (radix === 8) return '89ABCDEF'.includes(d);
    return !'01'.includes(d);
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="grid grid-cols-1 gap-5 lg:grid-cols-12 focus:outline-none"
    >
      {/* Calculator Deck */}
      <section className="glass-panel rounded-2xl p-5 space-y-3 lg:col-span-8">
        {/* Top Mode Bar */}
        <div className="row-between">
          <div className="flex items-center gap-2">
            <Calculator className="accent-text h-4 w-4 shrink-0" />
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isSi ? 'ගණක යන්ත්‍රය' : 'Calculator'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="glass-subtle inline-flex rounded-xl p-0.5 text-xs">
              {(
                [
                  { id: 'standard', en: 'Standard', si: 'සාමාන්‍ය' },
                  { id: 'scientific', en: 'Scientific', si: 'විද්‍යාත්මක' },
                  { id: 'programmer', en: 'Programmer', si: 'ක්‍රමලේඛන' },
                ] as Array<{ id: CalcMode; en: string; si: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => switchMode(m.id)}
                  className={`rounded-lg px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    mode === m.id
                      ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isSi ? m.si : m.en}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowHistoryMobile((v) => !v)}
              className="glass-subtle rounded-lg p-1.5 text-slate-600 dark:text-slate-300 lg:hidden"
              title={isSi ? 'ඉතිහාසය' : 'History'}
            >
              <History className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Display Screen */}
        <div
          onClick={() => {
            if (navigator.clipboard?.writeText) {
              navigator.clipboard.writeText(stripCommas(mainReadout)).catch(() => {});
              onCopyResult(isSi ? 'ප්‍රතිඵලය පිටපත් කළා.' : 'Copied result to clipboard.');
            }
          }}
          title={isSi ? 'පිටපත් කිරීමට ක්ලික් කරන්න' : 'Click readout to copy'}
          className="glass-subtle cursor-pointer rounded-2xl px-4 py-3.5 text-right transition-colors hover:brightness-105"
        >
          <div className="min-h-[1.25rem] truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {expr || '\u00A0'}
          </div>
          <div
            className={`mt-1 truncate font-mono font-bold tabular-nums tracking-tight ${
              errorMsg
                ? 'text-lg text-rose-500'
                : mainReadout.length > 20
                  ? 'text-xl text-slate-900 dark:text-white'
                  : 'text-3xl text-slate-900 dark:text-white'
            }`}
          >
            {mainReadout}
          </div>
        </div>

        {/* Programmer 4-Base Live Rows */}
        {mode === 'programmer' && (
          <div className="glass-subtle rounded-xl p-2 space-y-1 font-mono text-xs tabular-nums">
            {(
              [
                { r: 16 as Radix, label: 'HEX' },
                { r: 10 as Radix, label: 'DEC' },
                { r: 8 as Radix, label: 'OCT' },
                { r: 2 as Radix, label: 'BIN' },
              ] as const
            ).map((row) => {
              const active = radix === row.r;
              return (
                <button
                  key={row.label}
                  type="button"
                  onClick={() => {
                    setRadix(row.r);
                    setProgEntryStr(
                      row.r === 10
                        ? BigInt.asIntN(wordBits, progVal).toString(10)
                        : BigInt.asUintN(wordBits, progVal).toString(row.r).toUpperCase()
                    );
                    setReplaceNext(true);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-1 text-left transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-600 hover:bg-white/5 dark:text-slate-300'
                  }`}
                >
                  <span className="w-8 shrink-0 text-[11px]">{row.label}</span>
                  <span className="min-w-0 flex-1 truncate">{formatBigIntBase(progVal, wordBits, row.r)}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Scientific / Programmer Mode Controls + Memory Bar */}
        <div className="row-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {mode === 'scientific' && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setAngleUnit((u) => (u === 'DEG' ? 'RAD' : u === 'RAD' ? 'GRAD' : 'DEG'))
                  }
                  className="glass-subtle rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                >
                  {angleUnit}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !forceSciNotation;
                    setForceSciNotation(next);
                    const n = Number(stripCommas(display));
                    if (Number.isFinite(n)) setDisplay(formatStdNumber(n, next));
                  }}
                  className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold ${
                    forceSciNotation
                      ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                      : 'glass-subtle text-slate-600 dark:text-slate-300'
                  }`}
                >
                  F-E
                </button>
                <button
                  type="button"
                  onClick={() => setSciHyp((v) => !v)}
                  className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold ${
                    sciHyp
                      ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                      : 'glass-subtle text-slate-600 dark:text-slate-300'
                  }`}
                >
                  HYP
                </button>
              </>
            )}
            {mode === 'programmer' && (
              <button
                type="button"
                onClick={() => {
                  const nextIdx = (wordIdx + 1) % WORD_SIZE_ORDER.length;
                  const nextBits = WORD_SIZE_ORDER[nextIdx].bits;
                  const masked = BigInt.asIntN(nextBits, progVal);
                  setWordIdx(nextIdx);
                  setProgVal(masked);
                  setProgEntryStr(
                    radix === 10
                      ? masked.toString(10)
                      : BigInt.asUintN(nextBits, masked).toString(radix).toUpperCase()
                  );
                }}
                className="glass-subtle rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-100"
              >
                {wordLabel} · {wordBits}-bit
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            {(['MC', 'MR', 'M+', 'M-', 'MS'] as const).map((m) => {
              const disabled = (m === 'MC' || m === 'MR') && memoryVal === null;
              return (
                <button
                  key={m}
                  type="button"
                  disabled={disabled}
                  onClick={() => memoryAction(m)}
                  className={`rounded-lg px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                    disabled
                      ? 'text-slate-400/50 dark:text-slate-600 cursor-not-allowed'
                      : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
                  }`}
                >
                  {m}
                </button>
              );
            })}
            {memoryVal !== null && (
              <span className="ml-1 font-mono text-[10px] tabular-nums text-emerald-500">
                M={formatStdNumber(memoryVal)}
              </span>
            )}
          </div>
        </div>

        {/* Keypads */}
        {mode === 'standard' && (
          <div className="grid grid-cols-4 gap-2">
            <button type="button" onClick={handlePercent} className={btnFn}>%</button>
            <button type="button" onClick={clearEntry} className={btnFn}>CE</button>
            <button type="button" onClick={resetAll} className={btnFn}>C</button>
            <button type="button" onClick={handleBackspace} className={btnFn} aria-label="Backspace">
              <Delete className="h-4 w-4" />
            </button>

            <button type="button" onClick={() => applyUnaryStd('inv')} className={btnFn}>1/x</button>
            <button type="button" onClick={() => applyUnaryStd('sqr')} className={btnFn}>x²</button>
            <button type="button" onClick={() => applyUnaryStd('sqrt')} className={btnFn}>√x</button>
            <button type="button" onClick={() => handleOperator('/')} className={btnFn}>÷</button>

            {['7', '8', '9'].map((d) => (
              <button key={d} type="button" onClick={() => handleDigit(d)} className={btnNum}>{d}</button>
            ))}
            <button type="button" onClick={() => handleOperator('*')} className={btnFn}>×</button>

            {['4', '5', '6'].map((d) => (
              <button key={d} type="button" onClick={() => handleDigit(d)} className={btnNum}>{d}</button>
            ))}
            <button type="button" onClick={() => handleOperator('-')} className={btnFn}>−</button>

            {['1', '2', '3'].map((d) => (
              <button key={d} type="button" onClick={() => handleDigit(d)} className={btnNum}>{d}</button>
            ))}
            <button type="button" onClick={() => handleOperator('+')} className={btnFn}>+</button>

            <button type="button" onClick={handleNegate} className={btnNum}>+/−</button>
            <button type="button" onClick={() => handleDigit('0')} className={btnNum}>0</button>
            <button type="button" onClick={handleDecimal} className={btnNum}>.</button>
            <button type="button" onClick={handleEquals} className={btnAccent}>=</button>
          </div>
        )}

        {mode === 'scientific' && (
          <div className="space-y-2">
            {/* Trig row */}
            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={() => setSciSecond((v) => !v)}
                className={`${btnBase} text-xs font-semibold ${
                  sciSecond ? 'accent-btn' : 'glass-subtle text-slate-700 dark:text-slate-200'
                }`}
              >
                2nd
              </button>
              <button
                type="button"
                onClick={() => applySciUnary(sciHyp ? (sciSecond ? 'asinh' : 'sinh') : sciSecond ? 'asin' : 'sin')}
                className={`${btnFn} text-xs`}
              >
                {sciHyp ? (sciSecond ? 'sinh⁻¹' : 'sinh') : sciSecond ? 'sin⁻¹' : 'sin'}
              </button>
              <button
                type="button"
                onClick={() => applySciUnary(sciHyp ? (sciSecond ? 'acosh' : 'cosh') : sciSecond ? 'acos' : 'cos')}
                className={`${btnFn} text-xs`}
              >
                {sciHyp ? (sciSecond ? 'cosh⁻¹' : 'cosh') : sciSecond ? 'cos⁻¹' : 'cos'}
              </button>
              <button
                type="button"
                onClick={() => applySciUnary(sciHyp ? (sciSecond ? 'atanh' : 'tanh') : sciSecond ? 'atan' : 'tan')}
                className={`${btnFn} text-xs`}
              >
                {sciHyp ? (sciSecond ? 'tanh⁻¹' : 'tanh') : sciSecond ? 'tan⁻¹' : 'tan'}
              </button>
              <button type="button" onClick={() => applySciUnary('abs')} className={`${btnFn} text-xs`}>|x|</button>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={() => applySciUnary(sciSecond ? 'cube' : 'sqr')}
                className={`${btnFn} text-xs`}
              >
                {sciSecond ? 'x³' : 'x²'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDisplay(String(Math.PI));
                  setReplaceNext(true);
                }}
                className={`${btnFn} text-xs`}
              >
                π
              </button>
              <button
                type="button"
                onClick={() => {
                  setDisplay(String(Math.E));
                  setReplaceNext(true);
                }}
                className={`${btnFn} text-xs`}
              >
                e
              </button>
              <button type="button" onClick={resetAll} className={`${btnFn} text-xs`}>C</button>
              <button type="button" onClick={handleBackspace} className={btnFn} aria-label="Backspace">
                <Delete className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => applySciUnary(sciSecond ? 'cbrt' : 'sqrt')}
                className={`${btnFn} text-xs`}
              >
                {sciSecond ? '∛x' : '²√x'}
              </button>
              <button type="button" onClick={() => insertSciParen('(')} className={`${btnFn} text-xs`}>
                ({openParens > 0 ? <sub className="ml-0.5 text-[10px]">{openParens}</sub> : null}
              </button>
              <button type="button" onClick={() => insertSciParen(')')} className={`${btnFn} text-xs`}>)</button>
              <button type="button" onClick={() => applySciUnary('fact')} className={`${btnFn} text-xs`}>n!</button>
              <button type="button" onClick={() => handleOperator('/')} className={btnFn}>÷</button>

              <button
                type="button"
                onClick={() => handleOperator(sciSecond ? 'yroot' : '^')}
                className={`${btnFn} text-xs`}
              >
                {sciSecond ? 'ʸ√x' : 'xʸ'}
              </button>
              {['7', '8', '9'].map((d) => (
                <button key={d} type="button" onClick={() => handleDigit(d)} className={btnNum}>{d}</button>
              ))}
              <button type="button" onClick={() => handleOperator('*')} className={btnFn}>×</button>

              <button
                type="button"
                onClick={() => applySciUnary(sciSecond ? 'pow2' : 'pow10')}
                className={`${btnFn} text-xs`}
              >
                {sciSecond ? '2ˣ' : '10ˣ'}
              </button>
              {['4', '5', '6'].map((d) => (
                <button key={d} type="button" onClick={() => handleDigit(d)} className={btnNum}>{d}</button>
              ))}
              <button type="button" onClick={() => handleOperator('-')} className={btnFn}>−</button>

              <button
                type="button"
                onClick={() => applySciUnary(sciSecond ? 'log2' : 'log')}
                className={`${btnFn} text-xs`}
              >
                {sciSecond ? 'log₂' : 'log'}
              </button>
              {['1', '2', '3'].map((d) => (
                <button key={d} type="button" onClick={() => handleDigit(d)} className={btnNum}>{d}</button>
              ))}
              <button type="button" onClick={() => handleOperator('+')} className={btnFn}>+</button>

              <button
                type="button"
                onClick={() => applySciUnary(sciSecond ? 'exp' : 'ln')}
                className={`${btnFn} text-xs`}
              >
                {sciSecond ? 'eˣ' : 'ln'}
              </button>
              <button type="button" onClick={handleNegate} className={btnNum}>+/−</button>
              <button type="button" onClick={() => handleDigit('0')} className={btnNum}>0</button>
              <button type="button" onClick={handleDecimal} className={btnNum}>.</button>
              <button type="button" onClick={handleEquals} className={btnAccent}>=</button>

              <button type="button" onClick={() => applySciUnary('inv')} className={`${btnFn} text-xs`}>1/x</button>
              <button type="button" onClick={() => handleOperator('mod')} className={`${btnFn} text-xs`}>mod</button>
              <button type="button" onClick={clearEntry} className={`${btnFn} text-xs col-span-3`}>
                CE · {isSi ? 'ඇතුළත් කිරීම මකන්න' : 'Clear Entry'}
              </button>
            </div>
          </div>
        )}

        {mode === 'programmer' && (
          <div className="space-y-2">
            {/* Bitwise strip */}
            <div className="grid grid-cols-6 gap-1.5">
              {(['AND', 'OR', 'XOR', 'NAND', 'NOR'] as const).map((bop) => (
                <button
                  key={bop}
                  type="button"
                  onClick={() => handleOperator(bop)}
                  className={`${btnFn} font-mono text-[11px]`}
                >
                  {bop}
                </button>
              ))}
              <button type="button" onClick={handleProgNot} className={`${btnFn} font-mono text-[11px]`}>
                NOT
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                disabled={isHexDisabled('A')}
                onClick={() => handleDigit('A')}
                className={`${btnNum} disabled:opacity-30 disabled:cursor-not-allowed`}
              >
                A
              </button>
              <button type="button" onClick={() => handleOperator('<<')} className={`${btnFn} font-mono text-xs`}>
                &lt;&lt;
              </button>
              <button type="button" onClick={() => handleOperator('>>')} className={`${btnFn} font-mono text-xs`}>
                &gt;&gt;
              </button>
              <button type="button" onClick={resetAll} className={`${btnFn} text-xs`}>C</button>
              <button type="button" onClick={handleBackspace} className={btnFn} aria-label="Backspace">
                <Delete className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={isHexDisabled('B')}
                onClick={() => handleDigit('B')}
                className={`${btnNum} disabled:opacity-30 disabled:cursor-not-allowed`}
              >
                B
              </button>
              <button type="button" onClick={clearEntry} className={`${btnFn} text-xs`}>CE</button>
              <button type="button" onClick={() => handleOperator('%')} className={btnFn}>%</button>
              <button type="button" onClick={() => handleOperator('MOD')} className={`${btnFn} font-mono text-[11px]`}>
                MOD
              </button>
              <button type="button" onClick={() => handleOperator('/')} className={btnFn}>÷</button>

              <button
                type="button"
                disabled={isHexDisabled('C')}
                onClick={() => handleDigit('C')}
                className={`${btnNum} disabled:opacity-30 disabled:cursor-not-allowed`}
              >
                C
              </button>
              {['7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={isHexDisabled(d)}
                  onClick={() => handleDigit(d)}
                  className={`${btnNum} disabled:opacity-30 disabled:cursor-not-allowed`}
                >
                  {d}
                </button>
              ))}
              <button type="button" onClick={() => handleOperator('*')} className={btnFn}>×</button>

              <button
                type="button"
                disabled={isHexDisabled('D')}
                onClick={() => handleDigit('D')}
                className={`${btnNum} disabled:opacity-30 disabled:cursor-not-allowed`}
              >
                D
              </button>
              {['4', '5', '6'].map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={isHexDisabled(d)}
                  onClick={() => handleDigit(d)}
                  className={`${btnNum} disabled:opacity-30 disabled:cursor-not-allowed`}
                >
                  {d}
                </button>
              ))}
              <button type="button" onClick={() => handleOperator('-')} className={btnFn}>−</button>

              <button
                type="button"
                disabled={isHexDisabled('E')}
                onClick={() => handleDigit('E')}
                className={`${btnNum} disabled:opacity-30 disabled:cursor-not-allowed`}
              >
                E
              </button>
              {['1', '2', '3'].map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={isHexDisabled(d)}
                  onClick={() => handleDigit(d)}
                  className={`${btnNum} disabled:opacity-30 disabled:cursor-not-allowed`}
                >
                  {d}
                </button>
              ))}
              <button type="button" onClick={() => handleOperator('+')} className={btnFn}>+</button>

              <button
                type="button"
                disabled={isHexDisabled('F')}
                onClick={() => handleDigit('F')}
                className={`${btnNum} disabled:opacity-30 disabled:cursor-not-allowed`}
              >
                F
              </button>
              <button type="button" onClick={handleNegate} className={btnNum}>+/−</button>
              <button type="button" onClick={() => handleDigit('0')} className={btnNum}>0</button>
              <button type="button" disabled className={`${btnNum} opacity-30 cursor-not-allowed`}>.</button>
              <button type="button" onClick={handleEquals} className={btnAccent}>=</button>
            </div>
          </div>
        )}
      </section>

      {/* History Tape */}
      <aside
        className={`glass-panel rounded-2xl p-5 space-y-3 lg:col-span-4 ${
          showHistoryMobile ? 'block' : 'hidden lg:block'
        }`}
      >
        <div className="flex items-center justify-between">
          <h4 className="section-heading">
            <History className="accent-text h-4 w-4" />
            <span>{isSi ? 'ගණනය කිරීමේ ඉතිහාසය' : 'History'}</span>
          </h4>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setHistory([])}
              className="glass-subtle rounded-lg p-1.5 text-slate-500 hover:text-rose-500"
              title={isSi ? 'ඉතිහාසය මකන්න' : 'Clear history'}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="learnos-scroll max-h-[26rem] space-y-2 overflow-y-auto pr-1">
          {history.length === 0 ? (
            <div className="glass-subtle rounded-xl p-4 text-center text-xs text-slate-500 dark:text-slate-400">
              {isSi
                ? 'තවම ගණනය කිරීම් නැත. ප්‍රතිඵල මෙහි දිස්වේ.'
                : 'No calculations yet. Results appear here.'}
            </div>
          ) : (
            history.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  if (h.rawBigInt !== undefined && mode === 'programmer') {
                    const big = BigInt.asIntN(wordBits, BigInt(h.rawBigInt));
                    setProgVal(big);
                    setProgEntryStr(BigInt.asUintN(wordBits, big).toString(radix).toUpperCase());
                    setExpr(h.expr);
                    setReplaceNext(true);
                  } else if (h.rawNumeric !== undefined) {
                    if (mode === 'programmer') setMode('standard');
                    setDisplay(formatStdNumber(h.rawNumeric, mode === 'scientific' && forceSciNotation));
                    setExpr(h.expr);
                    setReplaceNext(true);
                  }
                }}
                className="glass-subtle block w-full rounded-xl px-3 py-2 text-right transition-colors hover:brightness-110"
              >
                <div className="truncate font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {h.expr}
                </div>
                <div className="truncate font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {h.result}
                </div>
              </button>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};

function evalProgOp(a: bigint, b: bigint, op: string, bits: WordBits): bigint | null {
  let raw = 0n;
  switch (op) {
    case '+':
      raw = a + b;
      break;
    case '-':
      raw = a - b;
      break;
    case '*':
      raw = a * b;
      break;
    case '/':
      if (b === 0n) return null;
      raw = a / b;
      break;
    case '%':
    case 'MOD':
      if (b === 0n) return null;
      raw = a % b;
      break;
    case 'AND':
      raw = a & b;
      break;
    case 'OR':
      raw = a | b;
      break;
    case 'XOR':
      raw = a ^ b;
      break;
    case 'NAND':
      raw = ~(a & b);
      break;
    case 'NOR':
      raw = ~(a | b);
      break;
    case '<<':
      raw = a << (b < 0n ? 0n : b > BigInt(bits) ? BigInt(bits) : b);
      break;
    case '>>':
      raw = a >> (b < 0n ? 0n : b > BigInt(bits) ? BigInt(bits) : b);
      break;
    default:
      raw = b;
  }
  return BigInt.asIntN(bits, raw);
}

type BreathMode = 'box' | '478';

interface BreathPhase {
  label: string;
  labelSi: string;
  secs: number;
  scale: number;
}

const BREATH_MODES: Record<
  BreathMode,
  { name: string; subtitle: string; subtitleSi: string; phases: BreathPhase[] }
> = {
  box: {
    name: 'Box Breathing (4-4-4-4)',
    subtitle: 'Steady nervous-system reset before timed exams',
    subtitleSi: 'විභාගයට පෙර ස්නායු පද්ධතිය සන්සුන් කිරීමේ සමතුලිත හුස්ම රටාව',
    phases: [
      { label: 'Inhale', labelSi: 'ආශ්වාසය', secs: 4, scale: 1.38 },
      { label: 'Hold', labelSi: 'රඳවා ගන්න', secs: 4, scale: 1.38 },
      { label: 'Exhale', labelSi: 'ප්‍රාශ්වාසය', secs: 4, scale: 0.85 },
      { label: 'Hold', labelSi: 'රඳවා ගන්න', secs: 4, scale: 0.85 },
    ],
  },
  '478': {
    name: '4-7-8 Breathing',
    subtitle: 'Deep tension release between heavy study blocks',
    subtitleSi: 'බර අධ්‍යයන සැසි අතර ආතතිය දුරු කිරීමේ ගැඹුරු හුස්ම රටාව',
    phases: [
      { label: 'Inhale', labelSi: 'ආශ්වාසය', secs: 4, scale: 1.38 },
      { label: 'Hold', labelSi: 'රඳවා ගන්න', secs: 7, scale: 1.38 },
      { label: 'Exhale', labelSi: 'ප්‍රාශ්වාසය', secs: 8, scale: 0.85 },
    ],
  },
};

const BREAK_IDEAS: Array<{
  category: string;
  categorySi: string;
  title: string;
  titleSi: string;
  detail: string;
  detailSi: string;
}> = [
  {
    category: 'Eye Rest',
    categorySi: 'ඇස් විවේකය',
    title: '20-20-20 Horizon Gaze',
    titleSi: '20-20-20 දුර බැලීම',
    detail: 'Look out a window at something 20+ feet away for 20 seconds to relax ciliary focus.',
    detailSi: 'ඇස් වෙහෙස දුරු කිරීමට තත්පර 20 ක් අඩි 20 කට වඩා ඈත දෙයක් දෙස බලා සිටින්න.',
  },
  {
    category: 'Posture',
    categorySi: 'ඉරියව්ව',
    title: 'Thoracic Doorway Opener',
    titleSi: 'උරහිස් හා පපුව දිගු කිරීම',
    detail: 'Stand tall, clasp hands behind back, squeeze shoulder blades for 30s to counter desk slouch.',
    detailSi: 'කෙළින් සිටගෙන දෑත් පිටුපසින් අල්ලා තත්පර 30 ක් උරහිස් පිටුපසට අදින්න.',
  },
  {
    category: 'Hydration',
    categorySi: 'ජල පානය',
    title: 'Full Glass + Walk',
    titleSi: 'ජල වීදුරුවක් හා ඇවිදීම',
    detail: 'Drink 300ml water away from your screen before sitting back down.',
    detailSi: 'තිරයෙන් ඈත්වී ජලය මිලිලීටර් 300 ක් පානය කර නැවත වාඩි වන්න.',
  },
  {
    category: 'Mobility',
    categorySi: 'චලනය',
    title: '10 Bodyweight Squats + Wrist Circles',
    titleSi: 'ව්‍යායාම 10 ක් හා මැණික් කටු කරකැවීම',
    detail: 'Pump blood back into legs and loosen writing grip fatigue in 90 seconds.',
    detailSi: 'තත්පර 90 කින් රුධිර සංසරණය වැඩි කර ලිවීමේ අත් වෙහෙස අඩු කරගන්න.',
  },
  {
    category: 'Mental Reset',
    categorySi: 'මානසික විවේකය',
    title: 'Zero-Screen Porch Pause',
    titleSi: 'තිර රහිත මිනිත්තු 3 ක විවේකය',
    detail: 'Step away from phone and desk for 3 minutes without scrolling.',
    detailSi: 'දුරකථනය හා මේසයෙන් ඉවත්ව මිනිත්තු 3 ක් නිදහසේ සිටින්න.',
  },
  {
    category: 'Focus Prep',
    categorySi: 'අවධාන සූදානම',
    title: 'Clear Physical Desk Surface',
    titleSi: 'මේසය පිළිවෙළ කිරීම',
    detail: 'Stack loose scratch sheets and keep only the single next problem sheet open.',
    detailSi: 'අමතර කොළ ඉවත් කර ඊළඟට අවශ්‍ය ප්‍රශ්න පත්‍රය පමණක් මේසය මත තබන්න.',
  },
];

const QUOTES: Array<{ text: string; textSi: string; author: string; authorSi: string; tag: string; tagSi: string }> = [
  {
    text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.',
    textSi: 'අප නැවත නැවත කරන දෙය අපගේ ස්වභාවයයි. විශිෂ්ටත්වය යනු ක්‍රියාවක් නොව පුරුද්දකි.',
    author: 'Will Durant',
    authorSi: 'විල් ඩියුරන්ට්',
    tag: 'Consistency',
    tagSi: 'අඛණ්ඩතාව',
  },
  {
    text: 'Amateurs sit and wait for inspiration, the rest of us just get up and go to work.',
    textSi: 'ආධුනිකයන් පෙළඹවීමක් එනතුරු බලා සිටියත් සාර්ථක අය එසේ නොසිට වැඩ අරඹති.',
    author: 'Stephen King',
    authorSi: 'ස්ටීවන් කින්ග්',
    tag: 'Discipline',
    tagSi: 'විනය',
  },
  {
    text: 'You do not rise to the level of your goals. You fall to the level of your systems.',
    textSi: 'ඔබ ඔබේ ඉලක්ක මට්ටමට නොනැඟෙයි; ඔබ පහත වැටෙන්නේ ඔබේ වැඩ ක්‍රමවේදයේ මට්ටමටයි.',
    author: 'James Clear',
    authorSi: 'ජේම්ස් ක්ලියර්',
    tag: 'Systems',
    tagSi: 'ක්‍රමවේද',
  },
  {
    text: 'Concentrate all your thoughts upon the work in hand. The sun’s rays do not burn until brought to a focus.',
    textSi: 'ඔබේ සියලු සිතිවිලි අත ඇති කාර්යයට යොමු කරන්න. හිරු කිරණ පවා එක් තැනකට නාභිගත වන තුරු නොදැවෙයි.',
    author: 'Alexander Graham Bell',
    authorSi: 'ඇලෙක්සැන්ඩර් ග්‍රැහැම් බෙල්',
    tag: 'Focus',
    tagSi: 'අවධානය',
  },
  {
    text: 'The secret of getting ahead is getting started.',
    textSi: 'ඉදිරියට යාමේ රහස නම් ආරම්භ කිරීමයි.',
    author: 'Mark Twain',
    authorSi: 'මාර්ක් ට්වේන්',
    tag: 'Momentum',
    tagSi: 'ගම්‍යතාව',
  },
  {
    text: 'Success is the sum of small efforts, repeated day in and day out.',
    textSi: 'සාර්ථකත්වය යනු දිනපතා නැවත නැවත කරන කුඩා උත්සාහයන්ගේ එකතුවකි.',
    author: 'Robert Collier',
    authorSi: 'රොබට් කොලියර්',
    tag: 'Consistency',
    tagSi: 'අඛණ්ඩතාව',
  },
  {
    text: 'Don’t watch the clock; do what it does. Keep going.',
    textSi: 'ඔරලෝසුව දෙස බලා නොසිටින්න; එය කරන දේම කරන්න. නොනැවතී ඉදිරියට යන්න.',
    author: 'Sam Levenson',
    authorSi: 'සෑම් ලෙවන්සන්',
    tag: 'Perseverance',
    tagSi: 'නොපසුබට උත්සාහය',
  },
];

const MiniToolsPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const [activeTab, setActiveTab] = useState<MiniToolTab>('calculator');

  // 1. Distraction Jar state
  const [thought, setThought] = useState('');
  const [planDurMin, setPlanDurMin] = useState<number>(15);
  const distractions = ctx.db.distractions || [];
  const openCount = distractions.filter((d) => !d.resolved).length;
  const isReduced = ctx.animations === 'reduced';

  // 2. Breathing Guide state
  const [breathMode, setBreathMode] = useState<BreathMode>('box');
  const [breathRunning, setBreathRunning] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [phaseLeftSec, setPhaseLeftSec] = useState(4);
  const [breathCycles, setBreathCycles] = useState(0);

  // 3. Break Suggestion state
  const [breakIdx, setBreakIdx] = useState(0);

  // 4. Motivation Quote state
  const [quoteIdx, setQuoteIdx] = useState(0);

  const phases = BREATH_MODES[breathMode].phases;
  const activePhase = phases[phaseIdx % phases.length];

  useEffect(() => {
    if (!breathRunning) return;
    const id = window.setInterval(() => {
      setPhaseLeftSec((prev) => {
        if (prev > 1) return prev - 1;
        setPhaseIdx((curIdx) => {
          const nextIdx = (curIdx + 1) % phases.length;
          if (nextIdx === 0) setBreathCycles((c) => c + 1);
          setPhaseLeftSec(phases[nextIdx].secs);
          return nextIdx;
        });
        return 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [breathRunning, phases]);

  const startOrSwitchBreath = (nextMode: BreathMode) => {
    setBreathMode(nextMode);
    setPhaseIdx(0);
    setPhaseLeftSec(BREATH_MODES[nextMode].phases[0].secs);
  };

  const addThought = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = thought.trim();
    if (!clean) return;
    const item: DistractionItem = {
      id: `dj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      text: clean.slice(0, 240),
      createdAt: Date.now(),
      resolved: false,
    };
    ctx.mutateDb((draft) => focus.addDistraction(draft, { item }));
    setThought('');
    ctx.showToast(
      isSi
        ? 'බාධාකාරී සිතිවිල්ල සටහන් බඳුනට එක් කරන ලදී.'
        : 'Dropped stray thought into Distraction Jar.'
    );
  };

  const currentBreak = BREAK_IDEAS[breakIdx % BREAK_IDEAS.length];
  const currentQuote = QUOTES[quoteIdx % QUOTES.length];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="glass-subtle inline-flex rounded-xl p-1 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('calculator')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'calculator'
                ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Calculator className="h-3.5 w-3.5" />
            <span>{isSi ? 'ගණක යන්ත්‍රය' : 'Calculator'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('utilities')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'utilities'
                ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isSi ? 'අවධාන මෙවලම්' : 'Focus Utilities'}</span>
            {openCount > 0 && (
              <span className="font-mono text-[11px] tabular-nums opacity-75">· {openCount}</span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'calculator' ? (
        <ScientificCalculator isSi={isSi} onCopyResult={ctx.showToast} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* 1. Distraction Jar */}
          <section className="glass-panel rounded-2xl p-5 space-y-4 lg:col-span-6">
            <div className="row-between">
              <div className="min-w-0">
                <h3 className="section-heading">
                  <Inbox className="accent-text h-4 w-4 shrink-0" />
                  <span>{isSi ? 'අවධාන බඳුන' : 'Distraction Jar'}</span>
                </h3>
                <p className="muted-xs mt-0.5">
                  {isSi
                    ? 'අමතර සිතිවිලි පසුවට සටහන් කර අවධානය බිඳ නොගෙන අධ්‍යයනයේ රැඳෙන්න.'
                    : 'Capture stray thoughts (“check email later”) so you stay locked in your sprint.'}
                </p>
              </div>
              <span className="flex items-center gap-2 shrink-0">
                <AppSelect
                  value={String(planDurMin)}
                  onValueChange={(val) => setPlanDurMin(Number(val))}
                  ariaLabel={isSi ? 'විවේක කාල සීමාව' : 'Break slot duration'}
                  size="xs"
                  className="font-mono"
                  options={[5, 10, 15, 20, 30, 45].map((m) => ({
                    value: String(m),
                    label: isSi ? `මිනි ${m}` : `${m}m slot`,
                  }))}
                />
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {isSi ? `ඉතිරි ${openCount}` : `${openCount} open`}
                </span>
              </span>
            </div>

            <form onSubmit={addThought} className="flex items-center gap-2">
              <input
                type="text"
                value={thought}
                onChange={(e) => setThought(e.target.value)}
                placeholder={
                  isSi
                    ? 'සිතට ආ අමතර කරුණක් මෙහි සටහන් කර නැවත වැඩට යොමු වන්න...'
                    : 'Dump a distracting thought and return to work...'
                }
                className="flex-1 min-w-0 rounded-xl border border-slate-300/70 bg-white/80 px-3 py-2 text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
              <button
                type="submit"
                className="accent-btn rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
              >
                {isSi ? 'එක් කරන්න' : 'Drop In'}
              </button>
            </form>

            <div className="learnos-scroll max-h-72 space-y-2 overflow-y-auto pr-1">
              {distractions.length === 0 ? (
                <div className="glass-subtle rounded-xl p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  {isSi ? 'බඳුන හිස්ය — මනස පැහැදිලිය.' : 'Jar is empty — mind is clear.'}
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {distractions.map((d) => (
                    <motion.div
                      key={d.id}
                      layout={!isReduced}
                      initial={isReduced ? false : { opacity: 0, y: 26, scale: 0.84 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={isReduced ? undefined : { opacity: 0, scale: 0.9, height: 0 }}
                      transition={
                        isReduced
                          ? { duration: 0.01 }
                          : { type: 'spring', stiffness: 520, damping: 22, mass: 0.7 }
                      }
                      className="glass-subtle flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                    >
                      <span
                        className={`flex-1 min-w-0 break-words ${
                          d.resolved
                            ? 'text-slate-400 line-through'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {d.text}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {!d.resolved && (
                          <button
                            type="button"
                            onClick={() => {
                              let assigned: { start: number; end: number; slotKind: string } | null = null;
                              const slotArgs = { date: ctx.selectedDate, distractionId: d.id, text: d.text, durMin: planDurMin };
                              ctx.mutateDb((draft, p) => { assigned = planning.scheduleDistractionSlot(draft, p, slotArgs); });
                              if (assigned) {
                                const startLbl = formatMin12((assigned as { start: number }).start);
                                ctx.showToast(
                                  isSi
                                    ? `"${d.text.slice(0, 32)}" මිනි ${planDurMin} ක විවේක සැසියට එක් කරන ලදී (${startLbl}).`
                                    : `Placed "${d.text.slice(0, 32)}" into ${planDurMin}m free/break slot (${startLbl}).`
                                );
                              }
                            }}
                            className="glass-panel inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
                          >
                            <ArrowUpRight className="h-3 w-3" />
                            {isSi ? 'විවේක සැසියට' : 'Break Slot'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            ctx.mutateDb((draft) => focus.toggleDistractionResolved(draft, { id: d.id }))
                          }
                          className={`rounded-lg p-1.5 ${
                            d.resolved ? 'text-emerald-500' : 'text-slate-400 hover:text-emerald-500'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title={t('common.delete')}
                          onClick={() =>
                            ctx.mutateDb((draft) => focus.deleteDistraction(draft, { id: d.id }))
                          }
                          className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
            </div>
          </section>

          {/* 2. Animated Breathing Guide */}
          <section className="glass-panel rounded-2xl p-5 space-y-4 lg:col-span-6">
            <div className="row-between">
              <div className="min-w-0">
                <h3 className="section-heading">
                  <Wind className="accent-text h-4 w-4 shrink-0" />
                  <span>{isSi ? 'හුස්ම පාලන මාර්ගෝපදේශය' : 'Breathing Reset Guide'}</span>
                </h3>
                <p className="muted-xs mt-0.5">
                  {isSi ? BREATH_MODES[breathMode].subtitleSi : BREATH_MODES[breathMode].subtitle}
                </p>
              </div>
              <div className="glass-subtle inline-flex rounded-lg p-0.5 text-xs shrink-0">
                {(['box', '478'] as BreathMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => startOrSwitchBreath(m)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                      breathMode === m
                        ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {m === 'box' ? (isSi ? 'සම 4-4-4-4' : 'Box 4-4-4-4') : '4-7-8'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col items-center justify-center py-4">
              <div className="relative flex h-40 w-40 items-center justify-center">
                <div
                  className={`h-28 w-28 rounded-full border-2 border-[var(--accent-primary)] bg-[var(--accent-soft)] flex flex-col items-center justify-center text-center shadow-lg ${
                    ctx.animations === 'reduced' ? '' : 'transition-transform duration-1000 ease-in-out'
                  }`}
                  style={{
                    transform: `scale(${
                      ctx.animations === 'reduced' ? 1 : breathRunning ? activePhase.scale : 1
                    })`,
                  }}
                >
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {breathRunning ? (isSi ? activePhase.labelSi : activePhase.label) : t('common.ready')}
                  </span>
                  <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {breathRunning
                      ? `${phaseLeftSec}${t('common.secondsShort')}`
                      : `${activePhase.secs}${t('common.secondsShort')}`}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!breathRunning) {
                      setPhaseIdx(0);
                      setPhaseLeftSec(phases[0].secs);
                    }
                    setBreathRunning((v) => !v);
                  }}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                    breathRunning ? 'bg-amber-600 text-white hover:bg-amber-500' : 'accent-btn'
                  }`}
                >
                  {breathRunning ? t('common.pause') : isSi ? 'හුස්ම ව්‍යායාමය අරඹන්න' : 'Start Breathing'}
                </button>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {isSi ? `වට: ${breathCycles}` : `Cycles: ${breathCycles}`}
                </span>
              </div>
            </div>
          </section>

          {/* 3. Micro-Break Suggestions */}
          <section className="glass-panel rounded-2xl p-5 space-y-3 lg:col-span-6">
            <div className="row-between">
              <h3 className="section-heading">
                <Coffee className="accent-text h-4 w-4 shrink-0" />
                <span>{isSi ? 'විවේක කාල යෝජනා' : 'Break Activity Suggestions'}</span>
              </h3>
              <button
                type="button"
                onClick={() =>
                  setBreakIdx((i) => (i + 1 + Math.floor(Math.random() * (BREAK_IDEAS.length - 1))) % BREAK_IDEAS.length)
                }
                className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {isSi ? 'ඊළඟ අදහස' : 'Next Idea'}
              </button>
            </div>
            <div className="glass-subtle rounded-xl p-4 space-y-1.5">
              <div className="accent-text text-[11px] font-semibold uppercase tracking-wide">
                {isSi ? currentBreak.categorySi : currentBreak.category}
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isSi ? currentBreak.titleSi : currentBreak.title}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isSi ? currentBreak.detailSi : currentBreak.detail}
              </p>
            </div>
            <button
              type="button"
              onClick={() => ctx.onTakeBreak(5)}
              className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-emerald-700 hover:brightness-110 dark:text-emerald-300"
            >
              {isSi ? 'මිනි 5 ක කෙටි විවේකයක් අරඹන්න' : 'Start 5m Micro-Break Timer'}
            </button>
          </section>

          {/* 4. Motivation Quotes */}
          <section className="glass-panel rounded-2xl p-5 space-y-3 lg:col-span-6">
            <div className="row-between">
              <h3 className="section-heading">
                <Sparkles className="accent-text h-4 w-4 shrink-0" />
                <span>{isSi ? 'ධෛර්යය හා අවධාන කියමන්' : 'Motivation & Focus Quotes'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setQuoteIdx((i) => (i + 1) % QUOTES.length)}
                className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {isSi ? 'ඊළඟ කියමන' : 'Inspire'}
              </button>
            </div>
            <div className="glass-subtle rounded-xl p-4 space-y-2">
              <Quote className="accent-text h-4 w-4 opacity-70" />
              <p className="text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                “{isSi ? currentQuote.textSi : currentQuote.text}”
              </p>
              <div className="muted-xs">
                — {isSi ? currentQuote.authorSi : currentQuote.author} · {isSi ? currentQuote.tagSi : currentQuote.tag}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

export const miniToolsToolPlugin: ToolPlugin = {
  id: 'mini_tools',
  name: 'Mini Tools',
  shortName: 'Mini Tools',
  subtitle: 'Scientific Calculator, distraction jar, breathing guide, break ideas & quotes',
  description:
    'Standard/Scientific/Programmer Calculator with memory and history, alongside Distraction Jar, breathing guide, break suggestions, and quotes.',
  category: 'wellbeing',
  icon: Calculator,
  defaultEnabled: false,
  getStatus: ({ db }) => {
    const open = (db.distractions || []).filter((d) => !d.resolved).length;
    return {
      label: open > 0 ? `${open} queued` : 'Calculator + 4',
      active: open > 0,
    };
  },
  render: (ctx) => <MiniToolsPanel ctx={ctx} />,
};
