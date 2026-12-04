import { fsrs, generatorParameters, Rating, State, type Card as TsFsrsCard, type Grade } from 'ts-fsrs';
import type { ConfidenceSample, EducationLevelId, FsrsCard, MentalMathElo, MistakeEntry, MistakeErrorType } from '../types.ts';
import { SYMBOLIC_EQUATIONS, formatSigFigs } from './mathEngine.ts';
import { clamp } from './math.ts';
import { nowMs as clockNowMs } from './time.ts';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type PracticeProblemMode =
  | 'all'
  | 'formula'
  | 'scaling'
  | 'chained'
  | 'wrong_step'
  | 'graph'
  | 'chemistry'
  | 'maths'
  | 'mistake_twin';

export interface GraphSpec {
  type: 'vt_area' | 'vt_accel' | 'regression_slope';
  xLabel: string;
  yLabel: string;
  xMax: number;
  yMax: number;
  points: Array<{ x: number; y: number }>;
  fitLine?: { slope: number; intercept: number };
}

export interface ParametricProblem {
  seed: number;
  mode: PracticeProblemMode;
  answerKind: 'numeric' | 'mcq';
  subject: 'Physics' | 'Maths' | 'Chemistry' | string;
  topic: string;
  promptLatex: string;
  unit: string;
  expected: number; // for 'mcq', this is the 0-based correct option index
  options?: string[];
  expectedSigFigs?: number;
  tolerancePct: number;
  educationLevels?: EducationLevelId[];
  intermediateValues: Array<{ label: string; value: number }>;
  stepsLatex: string[];
  graphSpec?: GraphSpec;
}

export function countSignificantFigures(rawStr: string): number | null {
  const cleaned = rawStr.trim().replace(/^[+-]/, '').replace(/\s+/g, '');
  if (!cleaned || !/^\d*\.?\d+(?:[eE][+-]?\d+)?$/.test(cleaned)) return null;
  const mantissa = cleaned.split(/[eE]/)[0];
  if (mantissa.includes('.')) {
    const stripped = mantissa.replace(/^0+/, '').replace('.', '');
    if (!stripped || /^0+$/.test(stripped)) return 1;
    const digitsOnly = mantissa.replace('.', '');
    const firstNonZero = digitsOnly.search(/[1-9]/);
    if (firstNonZero === -1) return 1;
    return digitsOnly.length - firstNonZero;
  }
  const noLeading = mantissa.replace(/^0+/, '');
  if (!noLeading) return 1;
  return noLeading.replace(/0+$/, '').length || 1;
}

export function evaluateNumericAnswer(
  rawStr: string,
  expected: number,
  tolerancePct: number,
  expectedSigFigs?: number,
  lang: 'en' | 'si' = 'en'
): {
  validNumber: boolean;
  parsed: number;
  isCorrect: boolean;
  sigFigsUsed: number | null;
  sigFigTip: string | null;
} {
  const parsed = Number(rawStr.trim());
  if (!rawStr.trim() || !Number.isFinite(parsed)) {
    return { validNumber: false, parsed: NaN, isCorrect: false, sigFigsUsed: null, sigFigTip: null };
  }
  const tol = Math.max(0.02, Math.abs(expected) * (tolerancePct / 100));
  const isCorrect = Math.abs(parsed - expected) <= tol;
  const sigFigsUsed = countSignificantFigures(rawStr);
  let sigFigTip: string | null = null;
  if (isCorrect && expectedSigFigs && sigFigsUsed !== null && sigFigsUsed !== expectedSigFigs) {
    sigFigTip =
      lang === 'si'
        ? `අගය නිවැරදියි — විභාග උපදෙස: සාර්ථක ඉලක්කම් ${expectedSigFigs} කට ගලපන්න (ඔබ ඇතුළත් කළේ ඉලක්කම් ${sigFigsUsed} කි).`
        : `Numerically correct — exam tip: match ${expectedSigFigs} sig figs (you entered ${sigFigsUsed} sf).`;
  }
  return { validNumber: true, parsed, isCorrect, sigFigsUsed, sigFigTip };
}

// ============================================================================
// Rule-Based Chemistry Engine (Formula Parser + Molar Mass + Equation Balancer)
// ============================================================================

const ATOMIC_MASSES: Record<string, number> = {
  H: 1.0,
  He: 4.0,
  Li: 6.9,
  Be: 9.0,
  B: 10.8,
  C: 12.0,
  N: 14.0,
  O: 16.0,
  F: 19.0,
  Na: 23.0,
  Mg: 24.3,
  Al: 27.0,
  Si: 28.1,
  P: 31.0,
  S: 32.1,
  Cl: 35.5,
  K: 39.1,
  Ca: 40.1,
  Cr: 52.0,
  Mn: 54.9,
  Fe: 55.8,
  Cu: 63.5,
  Zn: 65.4,
  Br: 79.9,
  Ag: 107.9,
  I: 126.9,
  Ba: 137.3,
  Pb: 207.2,
};

export function parseChemicalFormula(formula: string): Record<string, number> {
  const stack: Array<Record<string, number>> = [{}];
  let i = 0;
  const s = formula.trim();
  while (i < s.length) {
    const ch = s[i];
    if (ch === '(' || ch === '[') {
      stack.push({});
      i++;
    } else if (ch === ')' || ch === ']') {
      i++;
      let numStr = '';
      while (i < s.length && /\d/.test(s[i])) {
        numStr += s[i++];
      }
      const mult = numStr ? Number(numStr) : 1;
      const top = stack.pop() || {};
      const cur = stack[stack.length - 1];
      for (const [el, cnt] of Object.entries(top)) {
        cur[el] = (cur[el] || 0) + cnt * mult;
      }
    } else if (/[A-Z]/.test(ch)) {
      let el = ch;
      i++;
      while (i < s.length && /[a-z]/.test(s[i])) {
        el += s[i++];
      }
      let numStr = '';
      while (i < s.length && /\d/.test(s[i])) {
        numStr += s[i++];
      }
      const cnt = numStr ? Number(numStr) : 1;
      const cur = stack[stack.length - 1];
      cur[el] = (cur[el] || 0) + cnt;
    } else {
      i++;
    }
  }
  return stack[0];
}

export function computeMolarMass(formula: string): number {
  const counts = parseChemicalFormula(formula);
  let sum = 0;
  for (const [el, cnt] of Object.entries(counts)) {
    const m = ATOMIC_MASSES[el];
    if (!m) throw new Error(`Unknown element "${el}" in "${formula}"`);
    sum += m * cnt;
  }
  return Number(sum.toFixed(2));
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function lcm(a: number, b: number): number {
  return (a * b) / gcd(a, b);
}

/**
 * Exact stoichiometric equation balancer using integer rational Gaussian elimination.
 */
export function balanceChemicalEquation(
  reactants: string[],
  products: string[]
): number[] | null {
  const species = [...reactants, ...products];
  const parsed = species.map((sp) => parseChemicalFormula(sp));
  const elements = Array.from(new Set(parsed.flatMap((p) => Object.keys(p))));
  const rows = elements.length;
  const cols = species.length;
  if (cols < 2 || rows === 0) return null;

  // Build integer matrix A (rows x cols): reactants +, products -
  const mat: Array<Array<{ num: number; den: number }>> = elements.map((el) =>
    parsed.map((counts, cIdx) => ({
      num: (cIdx < reactants.length ? 1 : -1) * (counts[el] || 0),
      den: 1,
    }))
  );

  const norm = (num: number, den: number) => {
    if (num === 0) return { num: 0, den: 1 };
    const sign = den < 0 ? -1 : 1;
    const g = gcd(num, den);
    return { num: (sign * num) / g, den: Math.abs(den) / g };
  };
  const subFrac = (a: { num: number; den: number }, b: { num: number; den: number }) =>
    norm(a.num * b.den - b.num * a.den, a.den * b.den);
  const mulFrac = (a: { num: number; den: number }, b: { num: number; den: number }) =>
    norm(a.num * b.num, a.den * b.den);
  const divFrac = (a: { num: number; den: number }, b: { num: number; den: number }) =>
    norm(a.num * b.den, a.den * b.num);

  // Reduced row echelon form
  let pivotRow = 0;
  const pivotCols: number[] = [];
  for (let col = 0; col < cols && pivotRow < rows; col++) {
    let sel = -1;
    for (let r = pivotRow; r < rows; r++) {
      if (mat[r][col].num !== 0) {
        sel = r;
        break;
      }
    }
    if (sel === -1) continue;
    [mat[pivotRow], mat[sel]] = [mat[sel], mat[pivotRow]];
    const piv = mat[pivotRow][col];
    for (let c = col; c < cols; c++) {
      mat[pivotRow][c] = divFrac(mat[pivotRow][c], piv);
    }
    for (let r = 0; r < rows; r++) {
      if (r !== pivotRow && mat[r][col].num !== 0) {
        const factor = mat[r][col];
        for (let c = col; c < cols; c++) {
          mat[r][c] = subFrac(mat[r][c], mulFrac(factor, mat[pivotRow][c]));
        }
      }
    }
    pivotCols.push(col);
    pivotRow++;
  }

  // Last variable free = 1 (assumes nullspace dim 1 for standard equations)
  const freeCols = Array.from({ length: cols }, (_, c) => c).filter((c) => !pivotCols.includes(c));
  if (freeCols.length === 0) return null;
  const freeCol = freeCols[freeCols.length - 1];
  const vec: Array<{ num: number; den: number }> = Array.from({ length: cols }, (_, c) =>
    c === freeCol ? { num: 1, den: 1 } : { num: 0, den: 1 }
  );

  for (let r = 0; r < pivotCols.length; r++) {
    const pCol = pivotCols[r];
    vec[pCol] = norm(-mat[r][freeCol].num, mat[r][freeCol].den);
  }

  const commonDen = vec.reduce((acc, v) => lcm(acc, v.den), 1);
  let ints = vec.map((v) => Math.round((v.num * commonDen) / v.den));
  if (ints.every((x) => x <= 0)) ints = ints.map((x) => -x);
  if (ints.some((x) => x <= 0)) return null;
  const g = ints.reduce((acc, x) => gcd(acc, x), ints[0]);
  return ints.map((x) => x / g);
}

// ============================================================================
// Algorithmic Question Generators
// ============================================================================

const TOPIC_SI_MAP: Record<string, string> = {
  Mechanics: 'යාන්ත්‍ර විද්‍යාව',
  'Work, Energy & Power': 'කාර්යය, ශක්තිය හා ක්ෂමතාව',
  'Circular Motion': 'වෘත්තාකාර චලිතය',
  'Oscillations & Waves': 'දෝලන හා තරංග',
  'Current Electricity': 'ධාරා විද්‍යුතය',
  Electrostatics: 'ස්ථිති විද්‍යුතය',
  Gases: 'වායු',
  Energetics: 'ශක්ති විද්‍යාව',
  Series: 'ශ්‍රේණි',
};

function cleanStepLatexForSi(step: string): string {
  return step
    .replace(/\\text\{Take square root:\s*\}/g, '')
    .replace(/\\text\{Divide by \}/g, '\\div ')
    .replace(/\\text\{Divide by\}/g, '\\div ')
    .trim();
}

export function generateFormulaSolverProblem(
  seed: number,
  subjectFilter: string,
  lang: 'en' | 'si' = 'en'
): ParametricProblem {
  const isSi = lang === 'si';
  const rng = mulberry32(seed);
  const pickInt = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;

  const candidates = SYMBOLIC_EQUATIONS.filter(
    (eq) => subjectFilter === 'All' || eq.subject.toLowerCase() === subjectFilter.toLowerCase()
  );
  const eq = candidates[pickInt(0, Math.max(0, candidates.length - 1))] || SYMBOLIC_EQUATIONS[0];
  const targetVar = eq.variables[pickInt(0, eq.variables.length - 1)];

  for (let attempt = 0; attempt < 8; attempt++) {
    const known: Record<string, number> = {};
    for (const v of eq.variables) {
      if (v.symbol === targetVar.symbol) continue;
      const lo = v.domainMin ?? 1;
      const hi = v.domainMax ?? 10;
      const val =
        hi - lo <= 1
          ? lo
          : Number((lo + rng() * (hi - lo)).toFixed(hi <= 5 ? 2 : 1));
      known[v.symbol] = val;
    }
    const rawAns = eq.evaluateFor(targetVar.symbol, known);
    if (rawAns !== null && Number.isFinite(rawAns) && Math.abs(rawAns) > 1e-4) {
      const expected = Number(formatSigFigs(rawAns, 3));
      const givenText = eq.variables
        .filter((v) => v.symbol !== targetVar.symbol)
        .map((v) => `$${v.latex} = ${known[v.symbol]}${v.defaultUnit ? `\\text{ ${v.defaultUnit}}` : ''}$`)
        .join(', ');
      const solved = eq.solveFor(targetVar.symbol);
      const topicSi = TOPIC_SI_MAP[eq.topic] || eq.topic;
      return {
        seed,
        mode: 'formula',
        answerKind: 'numeric',
        subject: eq.subject,
        topic: isSi ? `${topicSi} · සූත්‍ර විසඳුම` : `${eq.topic} · Formula Solver`,
        promptLatex: isSi
          ? `$${eq.latex}$ සමීකරණය භාවිතයෙන්, ${givenText} දී ඇති විට $${targetVar.latex}$ හි අගය${
              targetVar.defaultUnit ? ` ($\\text{${targetVar.defaultUnit}}$ වලින්)` : ''
            } සොයන්න.`
          : `Using $${eq.latex}$, given ${givenText}, solve for $${targetVar.latex}$${
              targetVar.defaultUnit ? ` (in $\\text{${targetVar.defaultUnit}}$)` : ''
            }.`,
        unit: targetVar.defaultUnit,
        expected,
        expectedSigFigs: 3,
        tolerancePct: 2.5,
        educationLevels: ['al', 'university'],
        intermediateValues: [],
        stepsLatex: [
          ...(isSi ? solved.stepsLatex.map(cleanStepLatexForSi) : solved.stepsLatex),
          `${targetVar.latex} = ${expected}${targetVar.defaultUnit ? `\\text{ ${targetVar.defaultUnit}}` : ''}`,
        ],
      };
    }
  }

  const u = pickInt(4, 15);
  const a = pickInt(2, 6);
  const s = pickInt(5, 25);
  const v = Number(Math.sqrt(u * u + 2 * a * s).toFixed(2));
  return {
    seed,
    mode: 'formula',
    answerKind: 'numeric',
    subject: 'Physics',
    topic: isSi ? 'යාන්ත්‍ර විද්‍යාව · සූත්‍ර විසඳුම' : 'Mechanics · Formula Solver',
    promptLatex: isSi
      ? `$v^2 = u^2 + 2as$ භාවිතයෙන්, $u = ${u}\\text{ m/s}$, $a = ${a}\\text{ m/s}^2$, $s = ${s}\\text{ m}$ විට $v$ සොයන්න.`
      : `Using $v^2 = u^2 + 2as$, find $v$ when $u = ${u}\\text{ m/s}$, $a = ${a}\\text{ m/s}^2$, $s = ${s}\\text{ m}$.`,
    unit: 'm/s',
    expected: v,
    expectedSigFigs: 3,
    tolerancePct: 2,
    intermediateValues: [{ label: isSi ? 'වර්ගමූලයට පෙර v²' : 'v² before root', value: u * u + 2 * a * s }],
    stepsLatex: [`v = \\sqrt{${u}^2 + 2(${a})(${s})} = ${v}\\text{ m/s}`],
  };
}

export function generateScalingProblem(
  seed: number,
  subjectFilter: string,
  lang: 'en' | 'si' = 'en'
): ParametricProblem {
  const isSi = lang === 'si';
  const rng = mulberry32(seed);
  const pickInt = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;

  const scalingBank = [
    {
      subject: 'Physics',
      topic: 'Oscillations · Scaling',
      topicSi: 'දෝලන · පරිමාණ විචලනය',
      formula: 'T = 2\\pi\\sqrt{\\frac{L}{g}}',
      varName: 'pendulum length $L$',
      varNameSi: 'අවලම්බ දිග $L$',
      targetName: 'period $T$',
      targetNameSi: 'ආවර්ත කාලය $T$',
      exponent: 0.5,
      factors: [4, 9, 0.25],
    },
    {
      subject: 'Physics',
      topic: 'Waves · Inverse-Square Scaling',
      topicSi: 'තරංග · ප්‍රතිලෝම වර්ග නියමය',
      formula: 'I = \\frac{P}{4\\pi r^2}',
      varName: 'distance $r$',
      varNameSi: 'දුර $r$',
      targetName: 'intensity $I$',
      targetNameSi: 'තීව්‍රතාව $I$',
      exponent: -2,
      factors: [2, 3, 0.5],
    },
    {
      subject: 'Physics',
      topic: 'Work & Energy · Scaling',
      topicSi: 'කාර්යය හා ශක්තිය · පරිමාණ විචලනය',
      formula: 'E_k = \\frac{1}{2}mv^2',
      varName: 'speed $v$',
      varNameSi: 'වේගය $v$',
      targetName: 'kinetic energy $E_k$',
      targetNameSi: 'චාලක ශක්තිය $E_k$',
      exponent: 2,
      factors: [2, 3, 0.5],
    },
    {
      subject: 'Physics',
      topic: 'Circular Motion · Scaling',
      topicSi: 'වෘත්තාකාර චලිතය · පරිමාණ විචලනය',
      formula: 'F_c = \\frac{mv^2}{r}',
      varName: 'radius $r$ (at constant $m, v$)',
      varNameSi: 'අරය $r$ ($m, v$ නියතව තබා)',
      targetName: 'centripetal force $F_c$',
      targetNameSi: 'කේන්ද්‍රාභිසාරී බලය $F_c$',
      exponent: -1,
      factors: [2, 3, 0.5],
    },
    {
      subject: 'Physics',
      topic: 'Electrostatics · Capacitor Scaling',
      topicSi: 'ස්ථිති විද්‍යුතය · ධාරිත්‍රක පරිමාණය',
      formula: 'U = \\frac{1}{2}CV^2',
      varName: 'voltage $V$ (at constant $C$)',
      varNameSi: 'වෝල්ටීයතාව $V$ ($C$ නියතව තබා)',
      targetName: 'stored energy $U$',
      targetNameSi: 'ගබඩා වූ ශක්තිය $U$',
      exponent: 2,
      factors: [2, 3, 0.5],
    },
    {
      subject: 'Chemistry',
      topic: 'Gases · Scaling',
      topicSi: 'වායු · පරිමාණ විචලනය',
      formula: 'PV = nRT',
      varName: 'absolute temperature $T$ (at constant $n, V$)',
      varNameSi: 'නිරපේක්ෂ උෂ්ණත්වය $T$ ($n, V$ නියතව තබා)',
      targetName: 'pressure $P$',
      targetNameSi: 'පීඩනය $P$',
      exponent: 1,
      factors: [2, 3, 0.5],
    },
  ].filter((item) => subjectFilter === 'All' || item.subject.toLowerCase() === subjectFilter.toLowerCase());

  const chosen = scalingBank[pickInt(0, Math.max(0, scalingBank.length - 1))] || {
    subject: 'Physics',
    topic: 'Oscillations · Scaling',
    topicSi: 'දෝලන · පරිමාණ විචලනය',
    formula: 'T = 2\\pi\\sqrt{\\frac{L}{g}}',
    varName: 'pendulum length $L$',
    varNameSi: 'අවලම්බ දිග $L$',
    targetName: 'period $T$',
    targetNameSi: 'ආවර්ත කාලය $T$',
    exponent: 0.5,
    factors: [4, 9, 0.25],
  };

  const k = chosen.factors[pickInt(0, chosen.factors.length - 1)];
  const mult = Number(Math.pow(k, chosen.exponent).toFixed(4));
  const labelMult = (m: number) =>
    isSi
      ? m === 0.5
        ? 'අඩක් වේ ($\\times\\tfrac{1}{2}$)'
        : m === 0.25
          ? 'හතරෙන් එකක් ($\\tfrac{1}{4}$) බවට පත් වේ'
          : m === 0.125
            ? 'අටෙන් එකක් ($\\tfrac{1}{8}$) බවට පත් වේ'
            : m === 0.1111
              ? 'නවයෙන් එකක් ($\\tfrac{1}{9}$) බවට පත් වේ'
              : Number.isInteger(m)
                ? `$${m}\\times$ ගුණයකින් වැඩි වේ`
                : `$${Number(m.toFixed(2))}\\times$ ගුණයකින් ගුණ වේ`
      : m === 0.5
        ? 'halves ($\\times\\tfrac{1}{2}$)'
        : m === 0.25
          ? 'becomes $\\tfrac{1}{4}$ as large'
          : m === 0.125
            ? 'becomes $\\tfrac{1}{8}$ as large'
            : m === 0.1111
              ? 'becomes $\\tfrac{1}{9}$ as large'
              : Number.isInteger(m)
                ? `increases by a factor of $${m}\\times$`
                : `multiplies by $${Number(m.toFixed(2))}\\times$`;

  const factorWord = isSi
    ? k === 2
      ? 'දෙගුණ කළහොත්'
      : k === 3
        ? 'තෙගුණ කළහොත්'
        : k === 4
          ? 'සිව්ගුණ කළහොත්'
          : k === 9
            ? '$9\\times$ ගුණයකින් වැඩි කළහොත්'
            : k === 0.5
              ? 'අඩකින් අඩු කළහොත්'
              : '$\\tfrac{1}{4}$ දක්වා අඩු කළහොත්'
    : k === 2
      ? 'is doubled'
      : k === 3
        ? 'is tripled'
        : k === 4
          ? 'is quadrupled'
          : k === 9
            ? 'becomes $9\\times$ larger'
            : k === 0.5
              ? 'is halved'
              : 'is reduced to $\\tfrac{1}{4}$';

  const correctLabel = labelMult(mult);
  const candidatePool = [
    correctLabel,
    labelMult(k),
    labelMult(Number((1 / k).toFixed(4))),
    labelMult(Number(Math.pow(k, Math.abs(chosen.exponent) === 2 ? 0.5 : 2).toFixed(4))),
    isSi ? 'වෙනස් නොවේ ($1\\times$)' : 'remains unchanged ($1\\times$)',
  ];
  const uniqueOpts: string[] = [];
  for (const o of candidatePool) {
    if (!uniqueOpts.includes(o)) uniqueOpts.push(o);
  }
  while (uniqueOpts.length < 4) {
    uniqueOpts.push(
      isSi ? `$${uniqueOpts.length + 2}\\times$ ගුණයකින් පරිමාණ වේ` : `scales by $${uniqueOpts.length + 2}\\times$`
    );
  }
  const fourOpts = uniqueOpts.slice(0, 4);
  for (let i = fourOpts.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [fourOpts[i], fourOpts[j]] = [fourOpts[j], fourOpts[i]];
  }
  const correctIndex = fourOpts.indexOf(correctLabel);

  return {
    seed,
    mode: 'scaling',
    answerKind: 'mcq',
    subject: chosen.subject,
    topic: isSi ? chosen.topicSi : chosen.topic,
    promptLatex: isSi
      ? `$${chosen.formula}$ අනුව, අනෙක් විචල්‍යයන් නියතව තබා ${chosen.varNameSi} ${factorWord}, ${chosen.targetNameSi} කෙසේ වෙනස් වේද?`
      : `From $${chosen.formula}$, if the ${chosen.varName} ${factorWord} while other variables remain constant, how does the ${chosen.targetName} change?`,
    unit: '',
    expected: correctIndex,
    options: fourOpts,
    tolerancePct: 0,
    educationLevels: ['al', 'university'],
    intermediateValues: [],
    stepsLatex: isSi
      ? [
          `පරිමාණ දර්ශකය $p = ${chosen.exponent}$`,
          `ගුණාකාරය $= (${k})^{${chosen.exponent}} = ${Number(mult.toFixed(2))}$`,
        ]
      : [
          `\\text{Scaling exponent } p = ${chosen.exponent}`,
          `\\text{Factor} = (${k})^{${chosen.exponent}} = ${Number(mult.toFixed(2))}`,
        ],
  };
}

export function generateChainedProblem(
  seed: number,
  subjectFilter: string,
  lang: 'en' | 'si' = 'en'
): ParametricProblem {
  const isSi = lang === 'si';
  const rng = mulberry32(seed);
  const pickInt = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;

  if (subjectFilter === 'Chemistry') {
    const c = Number((0.2 + pickInt(1, 5) * 0.2).toFixed(1));
    const vL = Number((0.5 + pickInt(1, 4) * 0.5).toFixed(1));
    const n = Number((c * vL).toFixed(3));
    const T = [300, 320, 350][pickInt(0, 2)];
    const VgasL = [10, 20, 25][pickInt(0, 2)];
    const Vm3 = VgasL / 1000;
    const P_kPa = Number(((n * 8.314 * T) / Vm3 / 1000).toFixed(1));
    return {
      seed,
      mode: 'chained',
      answerKind: 'numeric',
      subject: 'Chemistry',
      topic: isSi ? 'දාම ගැටලු · ස්ටොයිකියෝමිතිය → පරිපූර්ණ වායු' : 'Chained · Stoichiometry → Ideal Gas',
      promptLatex: isSi
        ? `$${c}\\text{ mol dm}^{-3}$ අම්ලයෙන් $${vL}\\text{ dm}^3$ ප්‍රතික්‍රියා කර වායු මවුල $n$ නිපදවයි ($n = cV$). එම වායුව $${T}\\text{ K}$ හිදී $${VgasL}\\text{ dm}^3$ භාජනයකට එකතු කළ විට පීඩනය $P$ ($\\text{kPa}$ වලින්) සොයන්න ($R = 8.314$).`
        : `Reaction of $${vL}\\text{ dm}^3$ of $${c}\\text{ mol dm}^{-3}$ acid produces $n$ moles of gas ($n = cV$), which is collected in a $${VgasL}\\text{ dm}^3$ vessel at $${T}\\text{ K}$. Find gas pressure $P$ in $\\text{kPa}$ ($R = 8.314$).`,
      unit: 'kPa',
      expected: P_kPa,
      expectedSigFigs: 3,
      tolerancePct: 2.5,
      intermediateValues: [{ label: isSi ? 'වායු මවුල n' : 'Moles of gas n', value: n }],
      stepsLatex: isSi
        ? [
            `පියවර 1: $n = cV = ${c}\\times ${vL} = ${n}\\text{ mol}$`,
            `පියවර 2: $P = \\frac{nRT}{V} = \\frac{${n}\\times 8.314\\times ${T}}{${Vm3}\\times 1000} = ${P_kPa}\\text{ kPa}$`,
          ]
        : [
            `\\text{Step 1: } n = cV = ${c}\\times ${vL} = ${n}\\text{ mol}`,
            `\\text{Step 2: } P = \\frac{nRT}{V} = \\frac{${n}\\times 8.314\\times ${T}}{${Vm3}\\times 1000} = ${P_kPa}\\text{ kPa}`,
          ],
    };
  }

  if (subjectFilter === 'Maths') {
    const a = pickInt(2, 5);
    const r = pickInt(2, 3);
    const n = pickInt(3, 4);
    const tn = a * Math.pow(r, n - 1);
    const sn = (a * (Math.pow(r, n) - 1)) / (r - 1);
    return {
      seed,
      mode: 'chained',
      answerKind: 'numeric',
      subject: 'Maths',
      topic: isSi ? 'දාම ගැටලු · ගුණෝත්තර ශ්‍රේඪි අනුපාතය → ඓක්‍යය' : 'Chained · GP Ratio → Sum',
      promptLatex: isSi
        ? `ගුණෝත්තර ශ්‍රේඪියක පළමු පදය $a = ${a}$ වන අතර $${n}$ වැනි පදය $T_${n} = ${tn}$ ($r > 0$) වේ. පළමු පද $${n}$ හි ඓක්‍යය $S_${n}$ සොයන්න.`
        : `A geometric progression starts with $a = ${a}$ and its $${n}$th term is $T_${n} = ${tn}$ ($r > 0$). Find the sum of the first $${n}$ terms $S_${n}$.`,
      unit: '',
      expected: sn,
      tolerancePct: 0.5,
      intermediateValues: [{ label: isSi ? 'පොදු අනුපාතය r' : 'Common ratio r', value: r }],
      stepsLatex: [
        `r^{${n - 1}} = \\frac{${tn}}{${a}} = ${Math.pow(r, n - 1)} \\implies r = ${r}`,
        `S_${n} = \\frac{${a}(${r}^{${n}} - 1)}{${r} - 1} = ${sn}`,
      ],
    };
  }

  const m = pickInt(2, 10);
  const u = pickInt(2, 8);
  const a = pickInt(2, 5);
  const t = pickInt(3, 6);
  const v = u + a * t;
  const ke = Number((0.5 * m * v * v).toFixed(1));
  return {
    seed,
    mode: 'chained',
    answerKind: 'numeric',
    subject: 'Physics',
    topic: isSi ? 'දාම ගැටලු · චාලක විද්‍යාව → චාලක ශක්තිය' : 'Chained · Kinematics → Kinetic Energy',
    promptLatex: isSi
      ? `$${m}\\text{ kg}$ ස්කන්ධයක් ඇති ට්‍රොලියක් $u = ${u}\\text{ m/s}$ ප්‍රවේගයෙන් ආරම්භ කර $a = ${a}\\text{ m/s}^2$ ඒකාකාර ත්වරණයෙන් $t = ${t}\\text{ s}$ කාලයක් ගමන් කරයි. එහි අවසාන චාලක ශක්තිය $E_k$ ජූල් ($\\text{J}$) වලින් ගණනය කරන්න.`
      : `A $${m}\\text{ kg}$ trolley starting at $u = ${u}\\text{ m/s}$ accelerates uniformly at $a = ${a}\\text{ m/s}^2$ for $t = ${t}\\text{ s}$. Calculate its final kinetic energy $E_k$ in Joules.`,
    unit: 'J',
    expected: ke,
    expectedSigFigs: 3,
    tolerancePct: 2,
    intermediateValues: [{ label: isSi ? 'අවසාන ප්‍රවේගය v = u + at' : 'Final velocity v = u + at', value: v }],
    stepsLatex: isSi
      ? [
          `පියවර 1: $v = u + at = ${u} + (${a})(${t}) = ${v}\\text{ m/s}$`,
          `පියවර 2: $E_k = \\tfrac{1}{2}mv^2 = 0.5(${m})(${v})^2 = ${ke}\\text{ J}$`,
        ]
      : [
          `\\text{Step 1: } v = u + at = ${u} + (${a})(${t}) = ${v}\\text{ m/s}`,
          `\\text{Step 2: } E_k = \\tfrac{1}{2}mv^2 = 0.5(${m})(${v})^2 = ${ke}\\text{ J}`,
        ],
  };
}

export function generateWrongStepProblem(
  seed: number,
  subjectFilter: string,
  lang: 'en' | 'si' = 'en'
): ParametricProblem {
  const isSi = lang === 'si';
  const rng = mulberry32(seed);

  const bank = [
    {
      subject: 'Physics',
      topic: 'Find the Wrong Step · Circuits',
      topicSi: 'වැරදි පියවර සොයන්න · විද්‍යුත් පරිපථ',
      promptLatex:
        'A $12\\text{ V}$ cell ($r = 2\\,\\Omega$) drives a $4\\,\\Omega$ resistor. Which step in the working below contains an error?',
      promptLatexSi:
        'අභ්‍යන්තර ප්‍රතිරෝධය $r = 2\\,\\Omega$ සහිත $12\\text{ V}$ කෝෂයක් $4\\,\\Omega$ ප්‍රතිරෝධකයකට සම්බන්ධ කර ඇත. පහත ගණනයේ වැරදි පියවර කුමක්ද?',
      steps: [
        'Step 1: Total resistance $R_{\\text{tot}} = R + r = 4 + 2 = 6\\,\\Omega$',
        'Step 2: Circuit current $I = E / R_{\\text{tot}} = 12 / 6 = 2\\text{ A}$',
        'Step 3: Terminal voltage $V = E + Ir = 12 + 2(2) = 16\\text{ V}$',
        'Step 4: Load power $P = I^2 R = 4 \\times 4 = 16\\text{ W}$',
      ],
      stepsSi: [
        'පියවර 1: මුළු ප්‍රතිරෝධය $R_{\\text{tot}} = R + r = 4 + 2 = 6\\,\\Omega$',
        'පියවර 2: පරිපථ ධාරාව $I = E / R_{\\text{tot}} = 12 / 6 = 2\\text{ A}$',
        'පියවර 3: අග්‍ර විභව අන්තරය $V = E + Ir = 12 + 2(2) = 16\\text{ V}$',
        'පියවර 4: භාර ක්ෂමතාව $P = I^2 R = 4 \\times 4 = 16\\text{ W}$',
      ],
      wrongIdx: 2,
      explain: 'Step 3 added $Ir$ instead of subtracting it: discharging terminal voltage is $V = E - Ir = 8\\text{ V}$.',
      explainSi: 'පියවර 3 හිදී $Ir$ අඩු කිරීම වෙනුවට එකතු කර ඇත: විසර්ජන අග්‍ර විභව අන්තරය $V = E - Ir = 8\\text{ V}$ වේ.',
    },
    {
      subject: 'Maths',
      topic: 'Find the Wrong Step · Logarithms',
      topicSi: 'වැරදි පියවර සොයන්න · ලඝුගණක',
      promptLatex: 'Solve $\\log_2(x - 1) + \\log_2(x + 1) = 3$. Which step introduces an error?',
      promptLatexSi: '$\\log_2(x - 1) + \\log_2(x + 1) = 3$ සමීකරණය විසඳීමේදී වැරදි පියවර කුමක්ද?',
      steps: [
        'Step 1: Combine logs: $\\log_2[(x - 1)(x + 1)] = 3$',
        'Step 2: Exponentiate: $x^2 - 1 = 3^2 = 9$',
        'Step 3: Rearrange: $x^2 = 10 \\implies x = \\sqrt{10}$',
        'Step 4: Reject negative root since domain requires $x > 1$',
      ],
      stepsSi: [
        'පියවර 1: ලඝුගණක එක් කිරීම: $\\log_2[(x - 1)(x + 1)] = 3$',
        'පියවර 2: දර්ශක ආකාරය: $x^2 - 1 = 3^2 = 9$',
        'පියවර 3: සුළු කිරීම: $x^2 = 10 \\implies x = \\sqrt{10}$',
        'පියවර 4: $x > 1$ විය යුතු බැවින් සෘණ මූලය ඉවත් කිරීම',
      ],
      wrongIdx: 1,
      explain: 'Step 2 wrote $3^2$ instead of $2^3 = 8$; the true solution is $x^2 - 1 = 8 \\implies x = 3$.',
      explainSi: 'පියවර 2 හිදී $2^3 = 8$ වෙනුවට $3^2$ ලියා ඇත; නිවැරදි විසඳුම $x^2 - 1 = 8 \\implies x = 3$ වේ.',
    },
    {
      subject: 'Chemistry',
      topic: 'Find the Wrong Step · Stoichiometry',
      topicSi: 'වැරදි පියවර සොයන්න · ස්ටොයිකියෝමිතිය',
      promptLatex:
        'Find the mass of $\\text{NaOH}$ ($M = 40\\text{ g/mol}$) in $250\\text{ cm}^3$ of $0.50\\text{ mol dm}^{-3}$ solution. Identify the flawed step:',
      promptLatexSi:
        '$0.50\\text{ mol dm}^{-3}$ සාන්ද්‍රණය ඇති $\\text{NaOH}$ ($M = 40\\text{ g/mol}$) ද්‍රාවණයෙන් $250\\text{ cm}^3$ ක ඇති ස්කන්ධය සෙවීමේදී වැරදි පියවර හඳුනාගන්න:',
      steps: [
        'Step 1: Convert volume: $V = 250 / 1000 = 0.25\\text{ dm}^3$',
        'Step 2: Compute moles: $n = c \\times V = 0.50 \\times 0.25 = 0.125\\text{ mol}$',
        'Step 3: Compute mass: $m = n / M = 0.125 / 40 = 0.003125\\text{ g}$',
        'Step 4: State unit of mass in grams',
      ],
      stepsSi: [
        'පියවර 1: පරිමාව හැරවීම: $V = 250 / 1000 = 0.25\\text{ dm}^3$',
        'පියවර 2: මවුල ගණන: $n = c \\times V = 0.50 \\times 0.25 = 0.125\\text{ mol}$',
        'පියවර 3: ස්කන්ධය: $m = n / M = 0.125 / 40 = 0.003125\\text{ g}$',
        'පියවර 4: ස්කන්ධයේ ඒකකය ග්‍රෑම් වලින් දැක්වීම',
      ],
      wrongIdx: 2,
      explain: 'Step 3 divided by molar mass instead of multiplying: $m = n \\times M = 0.125 \\times 40 = 5.0\\text{ g}$.',
      explainSi: 'පියවර 3 හිදී මවුලික ස්කන්ධයෙන් ගුණ කිරීම වෙනුවට බෙදා ඇත: නිවැරදිව $m = n \\times M = 0.125 \\times 40 = 5.0\\text{ g}$ වේ.',
    },
    {
      subject: 'Physics',
      topic: 'Find the Wrong Step · Kinematics',
      topicSi: 'වැරදි පියවර සොයන්න · චාලක විද්‍යාව',
      promptLatex:
        'A stone is dropped from rest ($g = 10\\text{ m/s}^2$). Find the distance fallen during the $3\\text{rd}$ second ($t = 2\\text{ s}$ to $t = 3\\text{ s}$). Which step is wrong?',
      promptLatexSi:
        'නිශ්චලතාවයෙන් අතහරින ලද ගලක් ($g = 10\\text{ m/s}^2$) $3$ වැනි තත්පරය තුළ ($t = 2\\text{ s}$ සිට $t = 3\\text{ s}$ දක්වා) වැටෙන දුර සෙවීමේදී වැරදි පියවර කුමක්ද?',
      steps: [
        'Step 1: Distance in first $3\\text{ s}$: $s_3 = \\frac{1}{2}(10)(3^2) = 45\\text{ m}$',
        'Step 2: Distance in first $2\\text{ s}$: $s_2 = \\frac{1}{2}(10)(2^2) = 20\\text{ m}$',
        'Step 3: Distance in $3\\text{rd}$ second $= s_3 + s_2 = 65\\text{ m}$',
        'Step 4: Express final displacement magnitude in meters',
      ],
      stepsSi: [
        'පියවර 1: පළමු $3\\text{ s}$ තුළ දුර: $s_3 = \\frac{1}{2}(10)(3^2) = 45\\text{ m}$',
        'පියවර 2: පළමු $2\\text{ s}$ තුළ දුර: $s_2 = \\frac{1}{2}(10)(2^2) = 20\\text{ m}$',
        'පියවර 3: $3$ වැනි තත්පරයේ දුර $= s_3 + s_2 = 65\\text{ m}$',
        'පියවර 4: අවසාන විස්ථාපන විශාලත්වය මීටර් වලින් දැක්වීම',
      ],
      wrongIdx: 2,
      explain: 'Step 3 added $s_2$ instead of subtracting it: distance in the 3rd second is $s_3 - s_2 = 45 - 20 = 25\\text{ m}$.',
      explainSi: 'පියවර 3 හිදී $s_2$ අඩු කිරීම වෙනුවට එකතු කර ඇත: $3$ වැනි තත්පරයේ දුර $s_3 - s_2 = 45 - 20 = 25\\text{ m}$ වේ.',
    },
    {
      subject: 'Maths',
      topic: 'Find the Wrong Step · Differentiation',
      topicSi: 'වැරදි පියවර සොයන්න · අවකලනය',
      promptLatex: 'Find the derivative of $y = e^{2x}\\sin x$. Identify the erroneous step:',
      promptLatexSi: '$y = e^{2x}\\sin x$ හි ව්‍යුත්පන්නය සෙවීමේදී වැරදි පියවර හඳුනාගන්න:',
      steps: [
        'Step 1: Apply product rule: $y\' = (e^{2x})\'\\sin x + e^{2x}(\\sin x)\'$',
        'Step 2: Differentiate $e^{2x}$ as $2e^{2x}$',
        'Step 3: Differentiate $\\sin x$ as $-\\cos x$',
        'Step 4: Combine both terms cleanly',
      ],
      stepsSi: [
        'පියවර 1: ගුණිත නීතිය යෙදීම: $y\' = (e^{2x})\'\\sin x + e^{2x}(\\sin x)\'$',
        'පියවර 2: $e^{2x}$ අවකලනයෙන් $2e^{2x}$ ලබාගැනීම',
        'පියවර 3: $\\sin x$ අවකලනයෙන් $-\\cos x$ ලබාගැනීම',
        'පියවර 4: පද දෙක නිවැරදිව එක් කිරීම',
      ],
      wrongIdx: 2,
      explain: 'Step 3 has a sign error: $\\frac{d}{dx}(\\sin x) = +\\cos x$, not $-\\cos x$.',
      explainSi: 'පියවර 3 හි ලකුණු දෝෂයක් ඇත: $\\frac{d}{dx}(\\sin x) = +\\cos x$ මිස $-\\cos x$ නොවේ.',
    },
  ].filter((x) => subjectFilter === 'All' || x.subject.toLowerCase() === subjectFilter.toLowerCase());

  const idx = Math.floor(rng() * Math.max(1, bank.length));
  const picked = bank[idx] || bank[0];
  return {
    seed,
    mode: 'wrong_step',
    answerKind: 'mcq',
    subject: picked.subject,
    topic: isSi ? picked.topicSi : picked.topic,
    promptLatex: isSi ? picked.promptLatexSi : picked.promptLatex,
    unit: '',
    expected: picked.wrongIdx,
    options: isSi ? picked.stepsSi : picked.steps,
    tolerancePct: 0,
    intermediateValues: [],
    stepsLatex: [isSi ? picked.explainSi : picked.explain],
  };
}

export function generateGraphProblem(seed: number, lang: 'en' | 'si' = 'en'): ParametricProblem {
  const isSi = lang === 'si';
  const rng = mulberry32(seed);
  const pickInt = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;
  const variant = pickInt(0, 1);

  if (variant === 0) {
    const vPeak = pickInt(2, 5) * 4;
    const t1 = pickInt(2, 4);
    const t2 = t1 + pickInt(3, 5);
    const t3 = t2 + pickInt(2, 4);
    const area = 0.5 * t1 * vPeak + (t2 - t1) * vPeak + 0.5 * (t3 - t2) * vPeak;
    return {
      seed,
      mode: 'graph',
      answerKind: 'numeric',
      subject: 'Physics',
      topic: isSi ? 'චාලක විද්‍යාව · v-t ප්‍රස්තාර වර්ගඵලය' : 'Kinematics · v-t Graph Area',
      promptLatex: isSi
        ? `පහත දක්වා ඇති ප්‍රවේග–කාල ප්‍රස්තාරයෙන් ($0$ සිට $${t3}\\text{ s}$ දක්වා) මුළු විස්ථාපනය $s$ මීටර් ($\\text{m}$) වලින් සොයන්න.`
        : `From the velocity–time graph plotted below ($0$ to $${t3}\\text{ s}$), find the total displacement $s$ in meters.`,
      unit: 'm',
      expected: area,
      tolerancePct: 2,
      intermediateValues: [
        { label: isSi ? 'ත්වරණ ත්‍රිකෝණ වර්ගඵලය' : 'Accel triangle area', value: 0.5 * t1 * vPeak },
        { label: isSi ? 'නියත වේග සෘජුකෝණාස්‍ර වර්ගඵලය' : 'Cruise rectangle area', value: (t2 - t1) * vPeak },
      ],
      stepsLatex: [
        `s = \\tfrac{1}{2}(${t1})(${vPeak}) + (${t2 - t1})(${vPeak}) + \\tfrac{1}{2}(${t3 - t2})(${vPeak}) = ${area}\\text{ m}`,
      ],
      graphSpec: {
        type: 'vt_area',
        xLabel: 't (s)',
        yLabel: 'v (m/s)',
        xMax: t3 + 1,
        yMax: vPeak + 4,
        points: [
          { x: 0, y: 0 },
          { x: t1, y: vPeak },
          { x: t2, y: vPeak },
          { x: t3, y: 0 },
        ],
      },
    };
  }

  const trueSlope = pickInt(2, 6);
  const intercept = pickInt(1, 5);
  const xs = [1, 2, 3, 4, 5, 6];
  const points = xs.map((x) => {
    const jitter = Number(((rng() - 0.5) * 0.8).toFixed(2));
    return { x, y: Number((trueSlope * x + intercept + jitter).toFixed(2)) };
  });
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = points.reduce((a, p) => a + p.y, 0) / points.length;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.x - meanX) * (p.y - meanY);
    den += (p.x - meanX) ** 2;
  }
  const olsSlope = Number((num / den).toFixed(2));
  const olsIntercept = Number((meanY - olsSlope * meanX).toFixed(2));

  return {
    seed,
    mode: 'graph',
    answerKind: 'numeric',
    subject: 'Physics',
    topic: isSi ? 'ප්‍රායෝගික දත්ත · ප්‍රතිපායන අනුක්‍රමණය' : 'Practical Data · Linear Regression Slope',
    promptLatex: isSi
      ? 'ප්‍රස්තාරගත පරීක්ෂණාත්මක දත්ත ලක්ෂ්‍ය සඳහා හොඳම ගැලපෙන සරල රේඛාවේ අනුක්‍රමණය $\\frac{\\Delta y}{\\Delta x}$ ඇස්තමේන්තු කරන්න.'
      : 'Estimate the best-fit gradient $\\frac{\\Delta y}{\\Delta x}$ of the plotted experimental data points.',
    unit: isSi ? 'ඒකක/s' : 'units/s',
    expected: olsSlope,
    expectedSigFigs: 2,
    tolerancePct: 12,
    intermediateValues: [{ label: isSi ? 'හොඳම ගැලපෙන අන්තඃඛණ්ඩය' : 'Best-fit intercept', value: olsIntercept }],
    stepsLatex: isSi
      ? [
          `හොඳම ගැලපෙන රේඛාව: $y \\approx ${olsSlope}x + ${olsIntercept}$`,
          `අනුක්‍රමණය $m \\approx ${olsSlope}$`,
        ]
      : [
          `\\text{Least-squares line: } y \\approx ${olsSlope}x + ${olsIntercept}`,
          `\\text{Gradient } m \\approx ${olsSlope}`,
        ],
    graphSpec: {
      type: 'regression_slope',
      xLabel: 'x',
      yLabel: 'y',
      xMax: 7,
      yMax: Math.ceil(Math.max(...points.map((p) => p.y)) + 4),
      points,
      fitLine: { slope: olsSlope, intercept: olsIntercept },
    },
  };
}

export function generateChemistryRuleProblem(seed: number, lang: 'en' | 'si' = 'en'): ParametricProblem {
  const isSi = lang === 'si';
  const rng = mulberry32(seed);
  const pickInt = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;
  const subType = pickInt(0, 4);

  if (subType === 0) {
    const reactions: Array<{ react: string[]; prod: string[] }> = [
      { react: ['Fe', 'O2'], prod: ['Fe2O3'] },
      { react: ['CH4', 'O2'], prod: ['CO2', 'H2O'] },
      { react: ['Al', 'HCl'], prod: ['AlCl3', 'H2'] },
      { react: ['NH3', 'O2'], prod: ['NO', 'H2O'] },
      { react: ['Ca(OH)2', 'H3PO4'], prod: ['Ca3(PO4)2', 'H2O'] },
    ];
    const rxn = reactions[pickInt(0, reactions.length - 1)];
    const coeffs = balanceChemicalEquation(rxn.react, rxn.prod) || [1];
    const sumCoeff = coeffs.reduce((a, b) => a + b, 0);
    const lhs = rxn.react.map((r) => `\\text{${r}}`).join(' + ');
    const rhs = rxn.prod.map((p) => `\\text{${p}}`).join(' + ');
    return {
      seed,
      mode: 'chemistry',
      answerKind: 'numeric',
      subject: 'Chemistry',
      topic: isSi ? 'රසායනික සමීකරණ තුලනය' : 'Reaction Balancing',
      promptLatex: isSi
        ? `$${lhs} \\rightarrow ${rhs}$ ප්‍රතික්‍රියාව කුඩාම පූර්ණ සංඛ්‍යා ස්ටොයිකියෝමිතික සංගුණක භාවිතයෙන් තුලනය කරන්න. සියලු සංගුණකවල **ඓක්‍යය** ඇතුළත් කරන්න.`
        : `Balance $${lhs} \\rightarrow ${rhs}$ using the smallest whole-number coefficients. Enter the **sum** of all stoichiometric coefficients.`,
      unit: '',
      expected: sumCoeff,
      tolerancePct: 0.1,
      intermediateValues: [{ label: isSi ? 'පළමු ප්‍රතික්‍රියක සංගුණකය' : 'Leading reactant coeff', value: coeffs[0] }],
      stepsLatex: isSi
        ? [
            `තුලිත සංගුණක: $${coeffs.join(' : ')}$`,
            `ඓක්‍යය $= ${coeffs.join(' + ')} = ${sumCoeff}$`,
          ]
        : [
            `\\text{Balanced coefficients: } ${coeffs.join(' : ')}`,
            `\\text{Sum} = ${coeffs.join(' + ')} = ${sumCoeff}`,
          ],
    };
  }

  if (subType === 1) {
    const formulas = ['Na2CO3', 'Ca(OH)2', 'CuSO4', 'Al2(SO4)3', 'H2SO4', 'MgCl2'];
    const f = formulas[pickInt(0, formulas.length - 1)];
    const M = computeMolarMass(f);
    return {
      seed,
      mode: 'chemistry',
      answerKind: 'numeric',
      subject: 'Chemistry',
      topic: isSi ? 'මවුලික ස්කන්ධය හා සූත්‍ර සංයුතිය' : 'Molar Mass & Formula Composition',
      promptLatex: isSi
        ? `සම්මත පරමාණුක ස්කන්ධ භාවිතයෙන් $\\text{${f}}$ හි මවුලික ස්කන්ධය $\\text{g mol}^{-1}$ වලින් ගණනය කරන්න.`
        : `Calculate the molar mass of $\\text{${f}}$ in $\\text{g mol}^{-1}$ (using standard atomic weights).`,
      unit: 'g/mol',
      expected: M,
      expectedSigFigs: 3,
      tolerancePct: 1.5,
      intermediateValues: [],
      stepsLatex: [`M(\\text{${f}}) = ${M}\\text{ g mol}^{-1}`],
    };
  }

  if (subType === 2) {
    const c1 = Number((1 + pickInt(0, 4) * 0.5).toFixed(1));
    const v1 = [10, 20, 25, 50][pickInt(0, 3)];
    const v2 = v1 * pickInt(4, 10);
    const c2 = Number(((c1 * v1) / v2).toFixed(3));
    return {
      seed,
      mode: 'chemistry',
      answerKind: 'numeric',
      subject: 'Chemistry',
      topic: isSi ? 'ද්‍රාවණ තනුක කිරීම' : 'Dilution',
      promptLatex: isSi
        ? `$${c1}\\text{ mol dm}^{-3}$ ද්‍රාවණයකින් $${v1}\\text{ cm}^3$ ක් $${v2}\\text{ cm}^3$ දක්වා තනුක කරනු ලැබේ. අවසාන සාන්ද්‍රණය $c_2$ ($\\text{mol dm}^{-3}$) සොයන්න.`
        : `$${v1}\\text{ cm}^3$ of $${c1}\\text{ mol dm}^{-3}$ solution is diluted to $${v2}\\text{ cm}^3$. Find the final concentration $c_2$ in $\\text{mol dm}^{-3}$.`,
      unit: 'mol/dm³',
      expected: c2,
      expectedSigFigs: 2,
      tolerancePct: 2,
      intermediateValues: [{ label: isSi ? 'මවුල n (mmol)' : 'Moles n (mmol)', value: Number((c1 * v1).toFixed(2)) }],
      stepsLatex: [`c_2 = \\frac{c_1 V_1}{V_2} = \\frac{${c1}\\times ${v1}}{${v2}} = ${c2}\\text{ mol dm}^{-3}`],
    };
  }

  if (subType === 3) {
    const cBase = Number((0.1 + pickInt(0, 3) * 0.05).toFixed(2));
    const vBase = [20, 25, 30][pickInt(0, 2)];
    const vAcid = [10, 12.5, 25][pickInt(0, 2)];
    const cAcid = Number(((cBase * vBase) / (2 * vAcid)).toFixed(3));
    return {
      seed,
      mode: 'chemistry',
      answerKind: 'numeric',
      subject: 'Chemistry',
      topic: isSi ? 'අම්ල–භස්ම අනුමාපනය' : 'Acid–Base Titration',
      promptLatex: isSi
        ? `$\\text{H}_2\\text{SO}_4$ ද්‍රාවණයකින් $${vAcid}\\text{ cm}^3$ ක් $${cBase}\\text{ mol dm}^{-3}\\text{ NaOH}$ ද්‍රාවණයෙන් $${vBase}\\text{ cm}^3$ මගින් උදාසීන වේ. $\\text{H}_2\\text{SO}_4$ හි සාන්ද්‍රණය ($\\text{mol dm}^{-3}$) ගණනය කරන්න.`
        : `$${vAcid}\\text{ cm}^3$ of $\\text{H}_2\\text{SO}_4$ is neutralized by $${vBase}\\text{ cm}^3$ of $${cBase}\\text{ mol dm}^{-3}\\text{ NaOH}$. Calculate the concentration of $\\text{H}_2\\text{SO}_4$ ($\\text{mol dm}^{-3}$).`,
      unit: 'mol/dm³',
      expected: cAcid,
      expectedSigFigs: 2,
      tolerancePct: 2,
      intermediateValues: [{ label: isSi ? 'NaOH මවුල (mmol)' : 'n(NaOH) mmol', value: Number((cBase * vBase).toFixed(2)) }],
      stepsLatex: [
        `\\text{H}_2\\text{SO}_4 + 2\\text{NaOH} \\rightarrow \\text{Na}_2\\text{SO}_4 + 2\\text{H}_2\\text{O}`,
        `c_{\\text{acid}} = \\frac{c_{\\text{base}}V_{\\text{base}}}{2V_{\\text{acid}}} = ${cAcid}\\text{ mol dm}^{-3}`,
      ],
    };
  }

  const nH2 = pickInt(2, 7);
  const nO2 = pickInt(2, 6);
  const prod = Math.min(nH2, 2 * nO2);
  return {
    seed,
    mode: 'chemistry',
    answerKind: 'numeric',
    subject: 'Chemistry',
    topic: isSi ? 'සීමාකාරී ප්‍රතික්‍රියකය' : 'Limiting Reagent',
    promptLatex: isSi
      ? `$2\\text{H}_2 + \\text{O}_2 \\rightarrow 2\\text{H}_2\\text{O}$ ප්‍රතික්‍රියාව අනුව $\\text{H}_2$ මවුල $${nH2}\\text{ mol}$ හා $\\text{O}_2$ මවුල $${nO2}\\text{ mol}$ ප්‍රතික්‍රියා කරයි. සෑදෙන උපරිම $\\text{H}_2\\text{O}$ මවුල ගණන කීයද?`
      : `$${nH2}\\text{ mol}$ of $\\text{H}_2$ reacts with $${nO2}\\text{ mol}$ of $\\text{O}_2$ via $2\\text{H}_2 + \\text{O}_2 \\rightarrow 2\\text{H}_2\\text{O}$. Maximum moles of $\\text{H}_2\\text{O}$ formed?`,
    unit: 'mol',
    expected: prod,
    tolerancePct: 0.5,
    intermediateValues: [
      { label: isSi ? 'H2 සීමාකාරී නම්' : 'If H2 limiting', value: nH2 },
      { label: isSi ? 'O2 සීමාකාරී නම්' : 'If O2 limiting', value: 2 * nO2 },
    ],
    stepsLatex: [`\\min(${nH2},\\; 2\\times ${nO2}) = ${prod}\\text{ mol H}_2\\text{O}`],
  };
}

export function generateMathsBackwardsProblem(
  seed: number,
  lang: 'en' | 'si' = 'en'
): ParametricProblem {
  const isSi = lang === 'si';
  const rng = mulberry32(seed);
  const pickInt = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;
  const subType = pickInt(0, 2);

  if (subType === 0) {
    const r1 = pickInt(2, 7);
    const r2 = pickInt(-5, -1);
    const p = -(r1 + r2);
    const q = r1 * r2;
    return {
      seed,
      mode: 'maths',
      answerKind: 'numeric',
      subject: 'Maths',
      topic: isSi ? 'වීජ ගණිතය · මූල වලින් ප්‍රතිලෝමව' : 'Algebra · Roots Backwards',
      promptLatex: isSi
        ? `$x^2 + px + (${q}) = 0$ වර්ගජ සමීකරණයේ පූර්ණ සංඛ්‍යා මූල $x = ${r1}$ සහ $x = ${r2}$ නම් $p$ හි අගය කුමක්ද?`
        : `A monic quadratic $x^2 + px + (${q}) = 0$ has integer roots $x = ${r1}$ and $x = ${r2}$. What is $p$?`,
      unit: '',
      expected: p,
      tolerancePct: 0.1,
      intermediateValues: [{ label: isSi ? 'මූලවල ඓක්‍යය' : 'Sum of roots', value: r1 + r2 }],
      stepsLatex: [
        `(x - (${r1}))(x - (${r2})) = x^2 - (${r1 + r2})x + (${q})`,
        `p = -(${r1} + (${r2})) = ${p}`,
      ],
    };
  }

  if (subType === 1) {
    const k = pickInt(2, 5);
    const x1 = pickInt(1, 2);
    const x2 = x1 + pickInt(2, 3);
    const area = k * (x2 * x2 * x2 - x1 * x1 * x1);
    return {
      seed,
      mode: 'maths',
      answerKind: 'numeric',
      subject: 'Maths',
      topic: isSi ? 'කලනය · නිශ්චිත අනුකලන' : 'Calculus · Definite Integrals',
      promptLatex: isSi
        ? `අගය සොයන්න: $$\\int_{${x1}}^{${x2}} ${3 * k}x^2\\,dx$$`
        : `Evaluate $$\\int_{${x1}}^{${x2}} ${3 * k}x^2\\,dx$$`,
      unit: '',
      expected: area,
      tolerancePct: 0.5,
      intermediateValues: [{ label: isSi ? 'ඉහළ සීමා පදය' : 'Upper limit term', value: k * x2 * x2 * x2 }],
      stepsLatex: [`\\left[${k}x^3\\right]_{${x1}}^{${x2}} = ${k}(${x2}^3 - ${x1}^3) = ${area}`],
    };
  }

  const a = pickInt(2, 8);
  const d = pickInt(2, 6);
  const n = pickInt(5, 9);
  const sn = (n / 2) * (2 * a + (n - 1) * d);
  return {
    seed,
    mode: 'maths',
    answerKind: 'numeric',
    subject: 'Maths',
    topic: isSi ? 'සමාන්තර ශ්‍රේඪි · ප්‍රතිලෝම ගණනය' : 'Arithmetic Progression · Backwards',
    promptLatex: isSi
      ? `සමාන්තර ශ්‍රේඪියක පළමු පදය $a = ${a}$ වන අතර පළමු පද $${n}$ හි ඓක්‍යය $S_${n} = ${sn}$ වේ. පොදු අන්තරය $d$ සොයන්න.`
      : `An arithmetic progression has first term $a = ${a}$ and sum of first $${n}$ terms $S_${n} = ${sn}$. Find the common difference $d$.`,
    unit: '',
    expected: d,
    tolerancePct: 0.5,
    intermediateValues: [{ label: isSi ? '2*Sn / n අගය' : '2*Sn / n', value: (2 * sn) / n }],
    stepsLatex: [
      `\\frac{${n}}{2}(2(${a}) + ${n - 1}d) = ${sn}`,
      `d = ${d}`,
    ],
  };
}

export function generateMistakeTwinProblem(
  seed: number,
  mistakes: MistakeEntry[],
  lang: 'en' | 'si' = 'en'
): ParametricProblem {
  if (mistakes.length === 0) {
    return generateParametricProblem(seed, 'All', 'al', 'all', [], lang);
  }
  const rng = mulberry32(seed);
  const pick = mistakes[Math.floor(rng() * mistakes.length)];
  const twinSeed = (pick.seed || seed) + 137;
  return {
    ...generateParametricProblem(twinSeed, pick.subject, 'al', 'all', [], lang),
    mode: 'mistake_twin',
    topic: lang === 'si' ? `නිවුන් පුහුණුව · ${pick.topic}` : `Twin Drill · ${pick.topic}`,
  };
}

export function generateParametricProblem(
  seedInput?: number,
  subjectFilter: string = 'All',
  educationLevel?: EducationLevelId,
  mode: PracticeProblemMode = 'all',
  mistakes: MistakeEntry[] = [],
  lang: 'en' | 'si' = 'en'
): ParametricProblem {
  const isSi = lang === 'si';
  const seed = seedInput ?? (Math.floor(Math.random() * 89999) + 10000);
  const rng = mulberry32(seed);
  const pickInt = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;

  if (mode === 'formula') return generateFormulaSolverProblem(seed, subjectFilter, lang);
  if (mode === 'scaling') return generateScalingProblem(seed, subjectFilter, lang);
  if (mode === 'chained') return generateChainedProblem(seed, subjectFilter, lang);
  if (mode === 'wrong_step') return generateWrongStepProblem(seed, subjectFilter, lang);
  if (mode === 'graph') return generateGraphProblem(seed, lang);
  if (mode === 'chemistry') return generateChemistryRuleProblem(seed, lang);
  if (mode === 'maths') return generateMathsBackwardsProblem(seed, lang);
  if (mode === 'mistake_twin') return generateMistakeTwinProblem(seed, mistakes, lang);

  const normFilter =
    subjectFilter === 'All'
      ? 'All'
      : subjectFilter.toLowerCase().includes('phys')
        ? 'Physics'
        : subjectFilter.toLowerCase().includes('math')
          ? 'Maths'
          : subjectFilter.toLowerCase().includes('chem')
            ? 'Chemistry'
            : 'General';

  const pool: Array<() => ParametricProblem> = [];

  if (normFilter === 'All' || normFilter === 'Physics') {
    pool.push(() => generateFormulaSolverProblem(seed + 1, 'Physics', lang));
    pool.push(() => generateScalingProblem(seed + 2, 'Physics', lang));
    pool.push(() => generateChainedProblem(seed + 3, 'Physics', lang));
    pool.push(() => generateGraphProblem(seed + 4, lang));
    pool.push(() => generateWrongStepProblem(seed + 5, 'Physics', lang));
    if (educationLevel !== 'ol') {
      pool.push(() => {
        const m = pickInt(2, 18);
        const deg = [25, 30, 37, 45, 53, 60][pickInt(0, 5)];
        const rad = (deg * Math.PI) / 180;
        const mu = Number((0.1 + pickInt(0, 2) * 0.05).toFixed(2));
        const g = 9.8;
        const gSin = g * Math.sin(rad);
        const muGCos = mu * g * Math.cos(rad);
        const acc = Number(Math.max(0.2, gSin - muGCos).toFixed(2));
        return {
          seed,
          mode: 'all',
          answerKind: 'numeric',
          subject: 'Physics',
          topic: isSi ? 'ආනත තල ගතික විද්‍යාව' : 'Incline Dynamics',
          promptLatex: isSi
            ? `ස්කන්ධය $m = ${m}\\text{ kg}$ වූ කුට්ටියක් චාලක ඝර්ෂණ සංගුණකය $\\mu_k = ${mu}$ ඇති $\\theta = ${deg}^\\circ$ රළු ආනත තලයක් දිගේ පහළට ලිස්සා යයි ($g = 9.8\\text{ m/s}^2$). එහි ත්වරණය $a$ ($\\text{m/s}^2$) සොයන්න.`
            : `A block of mass $m = ${m}\\text{ kg}$ slides down a rough incline of angle $\\theta = ${deg}^\\circ$ with kinetic friction $\\mu_k = ${mu}$ ($g = 9.8\\text{ m/s}^2$). Find acceleration $a$ ($\\text{m/s}^2$).`,
          unit: 'm/s²',
          expected: acc,
          expectedSigFigs: 2,
          tolerancePct: 2.5,
          educationLevels: ['al', 'university'],
          intermediateValues: [
            { label: 'g·sin(θ)', value: Number(gSin.toFixed(2)) },
            { label: 'μg·cos(θ)', value: Number(muGCos.toFixed(2)) },
          ],
          stepsLatex: [
            `a = g(\\sin\\theta - \\mu_k\\cos\\theta) = ${acc}\\text{ m/s}^2`,
          ],
        };
      });
    }
  }

  if (normFilter === 'All' || normFilter === 'Maths') {
    pool.push(() => generateMathsBackwardsProblem(seed + 6, lang));
    pool.push(() => generateChainedProblem(seed + 7, 'Maths', lang));
    pool.push(() => generateWrongStepProblem(seed + 8, 'Maths', lang));
  }

  if (normFilter === 'All' || normFilter === 'Chemistry') {
    pool.push(() => generateChemistryRuleProblem(seed + 9, lang));
    pool.push(() => generateChainedProblem(seed + 10, 'Chemistry', lang));
    pool.push(() => generateScalingProblem(seed + 11, 'Chemistry', lang));
    pool.push(() => generateWrongStepProblem(seed + 12, 'Chemistry', lang));
  }

  if (pool.length === 0) {
    pool.push(() => {
      const principal = pickInt(2, 12) * 500;
      const ratePct = pickInt(4, 15);
      const years = pickInt(2, 4);
      const interest = Number(((principal * ratePct * years) / 100).toFixed(2));
      return {
        seed,
        mode: 'all',
        answerKind: 'numeric',
        subject: subjectFilter === 'All' ? 'General' : subjectFilter,
        topic: isSi ? 'ප්‍රමාණාත්මක තර්කනය' : 'Quantitative Reasoning',
        promptLatex: isSi
          ? `$${principal}$ මුදලක් වාර්ෂිකව $${ratePct}\\%$ සරල පොලී අනුපාතයකින් වසර $${years}$ ක් සඳහා ආයෝජනය කෙරේ. ලැබෙන මුළු පොලිය සොයන්න.`
          : `A sum of $${principal}$ grows at simple interest $${ratePct}\\%$ per year for $${years}$ years. Find the total interest earned.`,
        unit: '',
        expected: interest,
        tolerancePct: 1,
        intermediateValues: [],
        stepsLatex: [`I = Prt = ${interest}`],
      };
    });
  }

  const fn = pool[pickInt(0, pool.length - 1)];
  return fn();
}

function hasSwappedAdjacentDigits(aStr: string, bStr: string): boolean {
  const s1 = aStr.replace(/[^0-9]/g, '');
  const s2 = bStr.replace(/[^0-9]/g, '');
  if (s1.length < 2 || s1.length !== s2.length || s1 === s2) return false;
  let diffs = 0;
  for (let i = 0; i < s1.length; i++) {
    if (s1[i] !== s2[i]) diffs++;
  }
  if (diffs !== 2) return false;
  for (let i = 0; i < s1.length - 1; i++) {
    if (s1[i] !== s2[i] && s1[i] === s2[i + 1] && s1[i + 1] === s2[i]) {
      return true;
    }
  }
  return false;
}

export function detectMistakePattern(
  userAns: number,
  expected: number,
  intermediateValues: Array<{ label: string; value: number }> = [],
  lang: 'en' | 'si' = 'en'
): { errorType: MistakeErrorType; reason: string } {
  const isSi = lang === 'si';
  if (!Number.isFinite(userAns)) {
    return {
      errorType: 'concept_gap',
      reason: isSi ? 'සංඛ්‍යාත්මක නොවන හෝ හිස් ඇතුළත් කිරීමකි.' : 'Non-numeric or empty entry.',
    };
  }
  if (expected !== 0 && Math.abs(userAns + expected) <= Math.max(0.05, Math.abs(expected) * 0.03)) {
    return {
      errorType: 'sign_error',
      reason: isSi
        ? `ප්‍රතිවිරුද්ධ ලකුණ හඳුනාගැනිණි (${userAns} හා ${expected}) — ධන/සෘණ දිශාව පරීක්ෂා කරන්න.`
        : `Opposite sign detected (${userAns} vs ${expected}) — check positive/negative direction.`,
    };
  }
  if (expected !== 0 && userAns !== 0) {
    const ratio = Math.abs(userAns / expected);
    for (const pow of [10, 100, 1000, 0.1, 0.01, 0.001]) {
      if (Math.abs(ratio - pow) / pow < 0.03) {
        return {
          errorType: 'unit_slip',
          reason: isSi
            ? `${pow}× ගුණාකාරයකින් වෙනස් වී ඇත — ඒකක උපසර්ග හෝ දශම ස්ථාන මාරුවක් (cm↔m, mL↔L) සිදුවී ඇති බව පෙනේ.`
            : `Off by a factor of ${pow}× — likely a unit prefix or decimal shift (cm↔m, mL↔L).`,
        };
      }
    }
  }
  if (hasSwappedAdjacentDigits(String(userAns), String(expected))) {
    return {
      errorType: 'transcription_error',
      reason: isSi
        ? `ඉලක්කම් මාරු වී ඇත (${userAns} හා ${expected}) — සංඛ්‍යා පිටපත් කිරීමේදී සිදු වූ දෝෂයකි.`
        : `Swapped digits (${userAns} vs ${expected}) — transcription slip when copying numbers.`,
    };
  }
  for (const step of intermediateValues) {
    if (
      step.value !== 0 &&
      Math.abs(userAns - step.value) <= Math.max(0.05, Math.abs(step.value) * 0.03)
    ) {
      return {
        errorType: 'skipped_step',
        reason: isSi
          ? `පිළිතුර අතරමැදි අගයකට සමාන වේ (${step.label} = ${step.value}) — අවසාන පියවර සම්පූර්ණ කර නැත.`
          : `Answer matches intermediate value (${step.label} = ${step.value}) — stopped one step early.`,
      };
    }
  }
  return {
    errorType: 'concept_gap',
    reason: isSi
      ? `සූත්‍ර සැකසුම හෝ ගණනය වෙනස් විය (ලැබුණේ ${userAns}, නිවැරදි අගය ${expected}).`
      : `Formula setup or arithmetic differed (got ${userAns}, expected ${expected}).`,
  };
}

export type MentalSkillKey = keyof MentalMathElo;

export interface MentalMathDrill {
  skill: MentalSkillKey;
  promptLatex: string;
  expected: number;
  hint: string;
}

export function generateMentalMathDrill(
  skill: MentalSkillKey,
  elo: number,
  lang: 'en' | 'si' = 'en'
): MentalMathDrill {
  const isSi = lang === 'si';
  const tier = elo < 1100 ? 1 : elo < 1350 ? 2 : 3;
  const r = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

  if (skill === 'arithmetic') {
    if (tier === 1) {
      const a = r(12, 49);
      const b = r(12, 49);
      return { skill, promptLatex: `$${a} + ${b}$`, expected: a + b, hint: isSi ? 'මනෝ එකතු කිරීම' : 'Mental addition' };
    }
    if (tier === 2) {
      const a = r(12, 29);
      const b = r(6, 18);
      return { skill, promptLatex: `$${a} \\times ${b}$`, expected: a * b, hint: isSi ? 'දහයේ ස්ථානවලට කඩන්න' : 'Break into tens' };
    }
    const a = r(24, 68);
    const b = r(13, 37);
    return { skill, promptLatex: `$${a} \\times ${b}$`, expected: a * b, hint: isSi ? 'කොටස් කර බෙදා ගුණ කරන්න' : 'Split & distribute' };
  }

  if (skill === 'squares') {
    const base = tier === 1 ? r(11, 20) : tier === 2 ? r(21, 35) : r(36, 75);
    return { skill, promptLatex: `$${base}^2$`, expected: base * base, hint: '$(a+b)^2 = a^2+2ab+b^2$' };
  }

  if (skill === 'logs') {
    const base = tier === 1 ? 2 : tier === 2 ? 10 : r(2, 5);
    const exp = tier === 1 ? r(2, 6) : tier === 2 ? r(2, 5) : r(2, 4);
    const arg = Math.pow(base, exp);
    return {
      skill,
      promptLatex: `$\\log_{${base}}(${arg})$`,
      expected: exp,
      hint: isSi ? `$${base}$ හි කුමන බලයද?` : `What power of ${base}?`,
    };
  }

  const pairs: Array<{ prompt: string; exp: number; hint: string }> =
    tier === 1
      ? [
          {
            prompt: isSi ? '$72\\text{ km/h}$ යනු $\\text{m/s}$ වලින්' : '$72\\text{ km/h}$ in $\\text{m/s}$',
            exp: 20,
            hint: isSi ? '3.6 න් බෙදන්න' : 'Divide by 3.6',
          },
          {
            prompt: isSi ? '$250\\text{ cm}$ යනු $\\text{m}$ වලින්' : '$250\\text{ cm}$ in $\\text{m}$',
            exp: 2.5,
            hint: isSi ? '100 න් බෙදන්න' : 'Divide by 100',
          },
          {
            prompt: isSi ? '$3.5\\text{ kg}$ යනු $\\text{g}$ වලින්' : '$3.5\\text{ kg}$ in $\\text{g}$',
            exp: 3500,
            hint: isSi ? '1000 න් ගුණ කරන්න' : 'Multiply by 1000',
          },
        ]
      : tier === 2
        ? [
            {
              prompt: isSi ? '$108\\text{ km/h}$ යනු $\\text{m/s}$ වලින්' : '$108\\text{ km/h}$ in $\\text{m/s}$',
              exp: 30,
              hint: '÷ 3.6',
            },
            {
              prompt: isSi ? '$25^{\\circ}\\text{C}$ යනු $\\text{K}$ වලින්' : '$25^{\\circ}\\text{C}$ in $\\text{K}$',
              exp: 298.15,
              hint: '+ 273.15',
            },
            {
              prompt: isSi ? '$450\\text{ cm}^3$ යනු $\\text{dm}^3$ වලින්' : '$450\\text{ cm}^3$ in $\\text{dm}^3$',
              exp: 0.45,
              hint: '÷ 1000',
            },
          ]
        : [
            {
              prompt: isSi ? '$144\\text{ km/h}$ යනු $\\text{m/s}$ වලින්' : '$144\\text{ km/h}$ in $\\text{m/s}$',
              exp: 40,
              hint: '÷ 3.6',
            },
            {
              prompt: isSi ? '$2.4\\text{ kWh}$ යනු $\\text{MJ}$ වලින්' : '$2.4\\text{ kWh}$ in $\\text{MJ}$',
              exp: 8.64,
              hint: '1 kWh = 3.6 MJ',
            },
            {
              prompt: isSi ? '$1.5\\text{ m}^2$ යනු $\\text{cm}^2$ වලින්' : '$1.5\\text{ m}^2$ in $\\text{cm}^2$',
              exp: 15000,
              hint: '× 10^4',
            },
          ];
  const pick = pairs[r(0, pairs.length - 1)];
  return { skill, promptLatex: pick.prompt, expected: pick.exp, hint: pick.hint };
}

export function updateMentalElo(currentElo: number, correct: boolean, elapsedMs: number): number {
  const k = 24;
  const speedBonus = correct && elapsedMs < 4500 ? 0.15 : 0;
  const actual = correct ? 1 : 0;
  const expectedProb = 1 / (1 + Math.pow(10, (1200 - currentElo) / 400));
  const delta = Math.round(k * (actual - expectedProb + speedBonus));
  return clamp(currentElo + delta, 800, 2400);
}

/**
 * FSRS scheduling powered by `ts-fsrs` with long-term graduated intervals
 * (`enable_short_term: false`, `request_retention: 0.9`).
 * Ratings: 1 = Again, 2 = Hard, 3 = Good, 4 = Easy.
 */
const TARGET_RETENTION = 0.9;
const MS_PER_DAY = 86_400_000;
const DECAY = -0.5;
const FACTOR = 19 / 81;

const TS_FSRS_ENGINE = fsrs(
  generatorParameters({
    enable_short_term: false,
    request_retention: TARGET_RETENTION,
  })
);

export type FsrsRating = 1 | 2 | 3 | 4;

export function fsrsRetrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  return Math.pow(1 + (FACTOR * Math.max(0, elapsedDays)) / stability, DECAY);
}

export function nextFsrsIntervalDays(stability: number, requestedRetention = TARGET_RETENTION): number {
  const raw = (stability / FACTOR) * (Math.pow(requestedRetention, 1 / DECAY) - 1);
  return Math.max(1, Math.round(raw));
}

function toTsFsrsState(state: FsrsCard['state']): State {
  if (state === 'learning') return State.Learning;
  if (state === 'review') return State.Review;
  if (state === 'relearning') return State.Relearning;
  return State.New;
}

function toTsFsrsGrade(rating: FsrsRating): Grade {
  if (rating === 1) return Rating.Again;
  if (rating === 2) return Rating.Hard;
  if (rating === 4) return Rating.Easy;
  return Rating.Good;
}

export function scheduleFsrsCard(
  card: FsrsCard,
  rating: FsrsRating,
  nowMs = clockNowMs()
): FsrsCard {
  const elapsedDays = card.lastReviewedAt
    ? Math.max(0, (nowMs - card.lastReviewedAt) / MS_PER_DAY)
    : 0;

  const tsInput: TsFsrsCard = {
    due: new Date(card.dueAt || nowMs),
    stability: Math.max(0.1, card.stability || 0.4),
    difficulty: clamp(card.difficulty || 5, 1, 10),
    scheduled_days: card.scheduledDays || 0,
    learning_steps: 0,
    reps: card.reps || 0,
    lapses: card.lapses || 0,
    state: card.reps === 0 ? State.New : toTsFsrsState(card.state),
    last_review: card.lastReviewedAt ? new Date(card.lastReviewedAt) : undefined,
  };

  const result = TS_FSRS_ENGINE.next(tsInput, new Date(nowMs), toTsFsrsGrade(rating)).card;
  const nextStability = Number(Math.max(0.2, result.stability).toFixed(2));
  const nextDifficulty = Number(clamp(result.difficulty, 1, 10).toFixed(2));

  const nextState: FsrsCard['state'] =
    rating === 1
      ? card.reps > 0
        ? 'relearning'
        : 'learning'
      : 'review';

  const scheduledDays =
    rating === 1
      ? 0
      : Math.max(1, Math.round(result.scheduled_days || nextFsrsIntervalDays(nextStability)));
  const dueAt =
    rating === 1
      ? nowMs + 10 * 60_000
      : nowMs + scheduledDays * MS_PER_DAY;

  return {
    ...card,
    stability: nextStability,
    difficulty: nextDifficulty,
    elapsedDays: Number(elapsedDays.toFixed(2)),
    scheduledDays,
    reps: result.reps,
    lapses: result.lapses,
    state: nextState,
    dueAt,
    lastReviewedAt: nowMs,
  };
}

export function computeFsrsDueRisk(cards: FsrsCard[], nowMs = clockNowMs()): {
  dueCount: number;
  overdueCount: number;
  avgRetrievability: number;
} {
  if (!cards.length) return { dueCount: 0, overdueCount: 0, avgRetrievability: 1 };
  let dueCount = 0;
  let overdueCount = 0;
  let retSum = 0;
  for (const c of cards) {
    if (c.dueAt <= nowMs) {
      dueCount += 1;
      if (c.lastReviewedAt && nowMs - c.dueAt > MS_PER_DAY) overdueCount += 1;
    }
    const elapsed = c.lastReviewedAt ? Math.max(0, (nowMs - c.lastReviewedAt) / MS_PER_DAY) : 0;
    retSum += c.reps === 0 ? 1 : fsrsRetrievability(elapsed, c.stability);
  }
  return {
    dueCount,
    overdueCount,
    avgRetrievability: Number((retSum / cards.length).toFixed(3)),
  };
}

export const BUILTIN_FSRS_CARDS: FsrsCard[] = [
  {
    id: 'fc_1',
    subject: 'Physics',
    front: 'State Lenz’s Law of electromagnetic induction.',
    back: 'The induced EMF always opposes the change in magnetic flux linkage that produces it ($\\varepsilon = -N\\frac{d\\Phi}{dt}$).',
    stability: 0.4,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: 0,
  },
  {
    id: 'fc_2',
    subject: 'Physics',
    front: 'What is the condition for maximum power transfer from a cell of EMF $E$ and internal resistance $r$?',
    back: 'External load resistance $R$ equals internal resistance $r$, yielding $P_{\\max} = \\frac{E^2}{4r}$.',
    stability: 0.4,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: 0,
  },
  {
    id: 'fc_3',
    subject: 'Maths',
    front: 'What is $\\int \\frac{f\'(x)}{f(x)}\\,dx$?',
    back: '$\\ln|f(x)| + C$',
    stability: 0.4,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: 0,
  },
  {
    id: 'fc_4',
    subject: 'Chemistry',
    front: 'Why does adding a catalyst NOT change equilibrium constant $K_c$?',
    back: 'A catalyst lowers activation energy $E_a$ equally for both forward and reverse reactions, increasing both rates identically.',
    stability: 0.4,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: 0,
  },
  {
    id: 'fc_5',
    subject: 'Physics',
    front: 'State the First Law of Thermodynamics and define each sign convention.',
    back: '$\\Delta Q = \\Delta U + W$, where $\\Delta Q$ is heat supplied to the system, $\\Delta U$ is increase in internal energy, and $W$ is work done by the system ($P\\Delta V$).',
    stability: 0.4,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: 0,
  },
  {
    id: 'fc_6',
    subject: 'Physics',
    front: 'Write the diffraction grating equation and the condition for the highest visible order.',
    back: '$d\\sin\\theta = n\\lambda$. Since $\\sin\\theta \\le 1$, the maximum integer order is $n_{\\max} = \\lfloor d / \\lambda \\rfloor$.',
    stability: 0.4,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: 0,
  },
  {
    id: 'fc_7',
    subject: 'Physics',
    front: 'How are electric field strength $E$ and electric potential $V$ related radially?',
    back: '$E = -\\frac{dV}{dr}$ (electric field points in the direction of steepest potential decrease).',
    stability: 0.4,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: 0,
  },
  {
    id: 'fc_8',
    subject: 'Maths',
    front: 'State De Moivre’s theorem for complex numbers in polar form.',
    back: '$(\\cos\\theta + i\\sin\\theta)^n = \\cos(n\\theta) + i\\sin(n\\theta)$ for rational/integer $n$.',
    stability: 0.4,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: 0,
  },
  {
    id: 'fc_9',
    subject: 'Maths',
    front: 'What is the integration by parts formula?',
    back: '$\\int u\\frac{dv}{dx}\\,dx = uv - \\int v\\frac{du}{dx}\\,dx$',
    stability: 0.4,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: 0,
  },
  {
    id: 'fc_10',
    subject: 'Maths',
    front: 'What is the condition for two vectors $\\vec{a}$ and $\\vec{b}$ to be perpendicular?',
    back: 'Their scalar (dot) product equals zero: $\\vec{a}\\cdot\\vec{b} = |\\vec{a}||\\vec{b}|\\cos 90^\\circ = 0$.',
    stability: 0.4,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: 0,
  },
  {
    id: 'fc_11',
    subject: 'Chemistry',
    front: 'What is the Henderson–Hasselbalch equation for an acidic buffer?',
    back: '$\\text{pH} = \\text{p}K_a + \\log_{10}\\frac{[\\text{A}^-]}{[\\text{HA}]}$',
    stability: 0.4,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: 0,
  },
  {
    id: 'fc_12',
    subject: 'Chemistry',
    front: 'State Hess’s Law of constant heat summation.',
    back: 'The total enthalpy change $\\Delta H$ of a chemical reaction depends only on the initial and final states, independent of the reaction pathway.',
    stability: 0.4,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: 0,
  },
];

const FSRS_CARD_SI: Record<string, { front: string; back: string }> = {
  fc_1: {
    front: 'විද්‍යුත්චුම්බක ප්‍රේරණය පිළිබඳ ලෙන්ස්ගේ නියමය ප්‍රකාශ කරන්න.',
    back: 'ප්‍රේරිත විද්‍යුත් ගාමක බලයේ දිශාව සෑම විටම එය නිපදවීමට හේතු වන චුම්බක ස්‍රාව බන්ධන වෙනසට ප්‍රතිරෝධී වේ ($\\varepsilon = -N\\frac{d\\Phi}{dt}$).',
  },
  fc_2: {
    front: 'විද්‍යුත් ගාමක බලය $E$ හා අභ්‍යන්තර ප්‍රතිරෝධය $r$ ඇති කෝෂයකින් උපරිම ක්ෂමතා හුවමාරුව සඳහා අවශ්‍යතාව කුමක්ද?',
    back: 'බාහිර භාර ප්‍රතිරෝධය $R$, අභ්‍යන්තර ප්‍රතිරෝධය $r$ ට සමාන විය යුතු අතර, එවිට $P_{\\max} = \\frac{E^2}{4r}$ ලැබේ.',
  },
  fc_3: {
    front: '$\\int \\frac{f\'(x)}{f(x)}\\,dx$ හි අගය කුමක්ද?',
    back: '$\\ln|f(x)| + C$',
  },
  fc_4: {
    front: 'උත්ප්‍රේරකයක් එකතු කිරීමෙන් සමතුලිතතා නියතය $K_c$ වෙනස් නොවන්නේ ඇයි?',
    back: 'උත්ප්‍රේරකය ඉදිරි හා ආපසු ප්‍රතික්‍රියා දෙකෙහිම සක්‍රියන ශක්තිය $E_a$ සමානව අඩු කරන බැවින්, ප්‍රතික්‍රියා වේග දෙකම සමානව වැඩි වේ.',
  },
  fc_5: {
    front: 'තාපගති විද්‍යාවේ පළමු නියමය ප්‍රකාශ කර එහි ලකුණු සම්මුතිය පැහැදිලි කරන්න.',
    back: '$\\Delta Q = \\Delta U + W$; මෙහි $\\Delta Q$ යනු පද්ධතියට සැපයූ තාපය, $\\Delta U$ යනු අභ්‍යන්තර ශක්ති වැඩිවීම, සහ $W$ යනු පද්ධතිය මගින් කළ කාර්යය ($P\\Delta V$) වේ.',
  },
  fc_6: {
    front: 'විවර්තන ග්‍රේටිං සමීකරණය හා නිරීක්ෂණය කළ හැකි උපරිම අනුපිළිවෙල ලියන්න.',
    back: '$d\\sin\\theta = n\\lambda$. $\\sin\\theta \\le 1$ බැවින් උපරිම පූර්ණ සංඛ්‍යාත්මක අනුපිළිවෙල $n_{\\max} = \\lfloor d / \\lambda \\rfloor$ වේ.',
  },
  fc_7: {
    front: 'විද්‍යුත් ක්ෂේත්‍ර තීව්‍රතාව $E$ සහ විද්‍යුත් විභවය $V$ අතර අරීය සම්බන්ධතාව කුමක්ද?',
    back: '$E = -\\frac{dV}{dr}$ (විද්‍යුත් ක්ෂේත්‍රය සෑම විටම විභවය වේගයෙන්ම අඩු වන දිශාවට ක්‍රියා කරයි).',
  },
  fc_8: {
    front: 'ධ්‍රැවීය ආකාරයේ සංකීර්ණ සංඛ්‍යා සඳහා ඩී මොයිවර්ගේ ප්‍රමේයය ප්‍රකාශ කරන්න.',
    back: 'ඕනෑම පූර්ණ හෝ පරිමේය $n$ සඳහා $(\\cos\\theta + i\\sin\\theta)^n = \\cos(n\\theta) + i\\sin(n\\theta)$ වේ.',
  },
  fc_9: {
    front: 'කොටස් වශයෙන් අනුකලනය කිරීමේ සූත්‍රය කුමක්ද?',
    back: '$\\int u\\frac{dv}{dx}\\,dx = uv - \\int v\\frac{du}{dx}\\,dx$',
  },
  fc_10: {
    front: '$\\vec{a}$ සහ $\\vec{b}$ දෛශික දෙකක් එකිනෙකට ලම්බ වීමට අවශ්‍ය කොන්දේසිය කුමක්ද?',
    back: 'ඒවායේ අදිශ ගුණිතය ශූන්‍ය විය යුතුය: $\\vec{a}\\cdot\\vec{b} = |\\vec{a}||\\vec{b}|\\cos 90^\\circ = 0$.',
  },
  fc_11: {
    front: 'ආම්ලික ස්වාරක්ෂක ද්‍රාවණයක් සඳහා හෙන්ඩර්සන්–හැසල්බාල්ක් සමීකරණය ලියන්න.',
    back: '$\\text{pH} = \\text{p}K_a + \\log_{10}\\frac{[\\text{A}^-]}{[\\text{HA}]}$',
  },
  fc_12: {
    front: 'නියත තාප ආකලනය පිළිබඳ හෙස්ගේ නියමය ප්‍රකාශ කරන්න.',
    back: 'රසායනික ප්‍රතික්‍රියාවක මුළු එන්තැල්පි වෙනස ($\\Delta H$) එය සිදුවන මාර්ගය මත රඳා නොපවතින අතර ආරම්භක හා අවසාන අවස්ථා මත පමණක් රඳා පවතී.',
  },
};

export function localizeFsrsCard(card: FsrsCard, lang: 'en' | 'si' = 'en'): FsrsCard {
  if (lang !== 'si') return card;
  const si = FSRS_CARD_SI[card.id];
  if (!si) return card;
  return { ...card, front: si.front, back: si.back };
}

export function getBuiltinFsrsCards(lang: 'en' | 'si' = 'en'): FsrsCard[] {
  return lang === 'si' ? BUILTIN_FSRS_CARDS.map((c) => localizeFsrsCard(c, 'si')) : BUILTIN_FSRS_CARDS;
}

export interface CalibrationBin {
  bucketLabel: string;
  expectedPct: number;
  actualPct: number;
  count: number;
}

export function computeCalibrationStats(
  samples: ConfidenceSample[],
  lang: 'en' | 'si' = 'en'
): {
  brierScore: number | null;
  verdict: string;
  bins: CalibrationBin[];
} {
  if (samples.length === 0) {
    return {
      brierScore: null,
      verdict:
        lang === 'si'
          ? 'විශ්වාසනීයත්වය මැනීමට පිළිතුරු දීමට පෙර ඔබේ විශ්වාස අගය තෝරන්න.'
          : 'Rate confidence before answering to calibrate.',
      bins: [],
    };
  }
  let brierSum = 0;
  const groups = new Map<number, { sumConf: number; correct: number; total: number }>([
    [50, { sumConf: 0, correct: 0, total: 0 }],
    [70, { sumConf: 0, correct: 0, total: 0 }],
    [90, { sumConf: 0, correct: 0, total: 0 }],
  ]);

  let totalConf = 0;
  let totalCorrect = 0;

  for (const s of samples) {
    const p = s.confidencePct / 100;
    const y = s.correct ? 1 : 0;
    brierSum += (p - y) * (p - y);
    totalConf += s.confidencePct;
    totalCorrect += y * 100;

    const bucketKey = s.confidencePct < 60 ? 50 : s.confidencePct < 82 ? 70 : 90;
    const g = groups.get(bucketKey)!;
    g.sumConf += s.confidencePct;
    g.correct += y;
    g.total += 1;
  }

  const brierScore = Number((brierSum / samples.length).toFixed(3));
  const avgDiff = (totalConf - totalCorrect) / samples.length;
  const verdict =
    lang === 'si'
      ? Math.abs(avgDiff) < 7
        ? 'හොඳින් සමතුලිත අවබෝධයකි'
        : avgDiff > 0
          ? `අධි-විශ්වාසය (+${Math.round(avgDiff)}%)`
          : `අඩු-විශ්වාසය (${Math.round(avgDiff)}%)`
      : Math.abs(avgDiff) < 7
        ? 'Well-calibrated intuition'
        : avgDiff > 0
          ? `Overconfident by +${Math.round(avgDiff)}%`
          : `Underconfident by ${Math.round(avgDiff)}%`;

  const bins: CalibrationBin[] = Array.from(groups.entries()).map(([k, g]) => ({
    bucketLabel: `${k}%`,
    expectedPct: g.total ? Math.round(g.sumConf / g.total) : k,
    actualPct: g.total ? Math.round((g.correct / g.total) * 100) : 0,
    count: g.total,
  }));

  return { brierScore, verdict, bins };
}
