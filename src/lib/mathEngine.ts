import { clamp } from './math.ts';

export interface DimensionVec {
  M: number; // mass kg
  L: number; // length m
  T: number; // time s
  I: number; // current A
  Theta: number; // temperature K
  N: number; // amount mol
}

export interface VariableSpec {
  symbol: string;
  latex: string;
  label: string;
  defaultUnit: string;
  units: Array<{ label: string; toSi: (v: number) => number; fromSi: (si: number) => number }>;
  dim: DimensionVec;
  exponentInLhs?: number; // used for automated scaling MCQs (e.g. L: 0.5 in T = 2pi sqrt(L/g))
  domainMin?: number;
  domainMax?: number;
}

export interface SymbolicEquation {
  key: string;
  title: string;
  subject: 'Physics' | 'Maths' | 'Chemistry';
  topic: string;
  latex: string;
  variables: VariableSpec[];
  scalingNote?: string;
  solveFor: (
    targetSymbol: string
  ) => {
    resultLatex: string;
    stepsLatex: string[];
  };
  evaluateFor: (targetSymbol: string, knownSi: Record<string, number>) => number | null;
}

const zeroDim = (): DimensionVec => ({ M: 0, L: 0, T: 0, I: 0, Theta: 0, N: 0 });
const dim = (patch: Partial<DimensionVec>): DimensionVec => ({ ...zeroDim(), ...patch });

const simpleUnit = (label: string, factor = 1) => ({
  label,
  toSi: (v: number) => v * factor,
  fromSi: (si: number) => si / factor,
});

export const UNIT_REGISTRY: Record<string, { dim: DimensionVec; label: string }> = {
  m: { dim: dim({ L: 1 }), label: 'm' },
  s: { dim: dim({ T: 1 }), label: 's' },
  kg: { dim: dim({ M: 1 }), label: 'kg' },
  v: { dim: dim({ L: 1, T: -1 }), label: 'm/s' },
  u: { dim: dim({ L: 1, T: -1 }), label: 'm/s' },
  a: { dim: dim({ L: 1, T: -2 }), label: 'm/s²' },
  g: { dim: dim({ L: 1, T: -2 }), label: 'm/s²' },
  h: { dim: dim({ L: 1 }), label: 'm' },
  x: { dim: dim({ L: 1 }), label: 'm' },
  L: { dim: dim({ L: 1 }), label: 'm' },
  r: { dim: dim({ L: 1 }), label: 'm' },
  T: { dim: dim({ T: 1 }), label: 's' },
  t: { dim: dim({ T: 1 }), label: 's' },
  f: { dim: dim({ T: -1 }), label: 'Hz' },
  lambda: { dim: dim({ L: 1 }), label: 'm' },
  F: { dim: dim({ M: 1, L: 1, T: -2 }), label: 'N' },
  E: { dim: dim({ M: 1, L: 2, T: -2 }), label: 'J' },
  KE: { dim: dim({ M: 1, L: 2, T: -2 }), label: 'J' },
  P: { dim: dim({ M: 1, L: -1, T: -2 }), label: 'Pa' },
  V_vol: { dim: dim({ L: 3 }), label: 'm³' },
  n: { dim: dim({ N: 1 }), label: 'mol' },
  R: { dim: dim({ M: 1, L: 2, T: -2, Theta: -1, N: -1 }), label: 'J/(mol·K)' },
  Temp: { dim: dim({ Theta: 1 }), label: 'K' },
  V_volt: { dim: dim({ M: 1, L: 2, T: -3, I: -1 }), label: 'V' },
  I: { dim: dim({ I: 1 }), label: 'A' },
  Res: { dim: dim({ M: 1, L: 2, T: -3, I: -2 }), label: 'Ω' },
  Pow: { dim: dim({ M: 1, L: 2, T: -3 }), label: 'W' },
  q: { dim: dim({ I: 1, T: 1 }), label: 'C' },
  Cap: { dim: dim({ M: -1, L: -2, T: 4, I: 2 }), label: 'F' },
  B_field: { dim: dim({ M: 1, T: -2, I: -1 }), label: 'T' },
  k: { dim: dim({ M: 1, T: -2 }), label: 'N/m' },
  omega: { dim: dim({ T: -1 }), label: 'rad/s' },
  c: { dim: dim({ L: 1, T: -1 }), label: 'm/s' },
  rho: { dim: dim({ M: 1, L: -3 }), label: 'kg/m³' },
  c_heat: { dim: dim({ L: 2, T: -2, Theta: -1 }), label: 'J/(kg·K)' },
  G_const: { dim: dim({ M: -1, L: 3, T: -2 }), label: 'N·m²/kg²' },
  h_planck: { dim: dim({ M: 1, L: 2, T: -1 }), label: 'J·s' },
  Intensity: { dim: dim({ M: 1, T: -3 }), label: 'W/m²' },
};

export function formatDimVec(d: DimensionVec): string {
  const parts: string[] = [];
  const entries: Array<[keyof DimensionVec, string]> = [
    ['M', 'M'],
    ['L', 'L'],
    ['T', 'T'],
    ['I', 'I'],
    ['Theta', '\\Theta'],
    ['N', 'N'],
  ];
  for (const [k, sym] of entries) {
    const exp = d[k];
    if (Math.abs(exp) < 1e-9) continue;
    parts.push(exp === 1 ? sym : `${sym}^{${Number(exp.toFixed(2))}}`);
  }
  return parts.length > 0 ? `[${parts.join('\\,')}]` : '[1]';
}

function addDim(a: DimensionVec, b: DimensionVec, sign = 1): DimensionVec {
  return {
    M: a.M + sign * b.M,
    L: a.L + sign * b.L,
    T: a.T + sign * b.T,
    I: a.I + sign * b.I,
    Theta: a.Theta + sign * b.Theta,
    N: a.N + sign * b.N,
  };
}

function scaleDim(a: DimensionVec, factor: number): DimensionVec {
  return {
    M: a.M * factor,
    L: a.L * factor,
    T: a.T * factor,
    I: a.I * factor,
    Theta: a.Theta * factor,
    N: a.N * factor,
  };
}

export function sameDim(a: DimensionVec, b: DimensionVec): boolean {
  return (
    Math.abs(a.M - b.M) < 1e-6 &&
    Math.abs(a.L - b.L) < 1e-6 &&
    Math.abs(a.T - b.T) < 1e-6 &&
    Math.abs(a.I - b.I) < 1e-6 &&
    Math.abs(a.Theta - b.Theta) < 1e-6 &&
    Math.abs(a.N - b.N) < 1e-6
  );
}

const DIM_ALIAS_MAP: Record<string, DimensionVec> = {
  v: UNIT_REGISTRY.v.dim,
  u: UNIT_REGISTRY.u.dim,
  c: UNIT_REGISTRY.c.dim,
  a: UNIT_REGISTRY.a.dim,
  g: UNIT_REGISTRY.g.dim,
  s: UNIT_REGISTRY.m.dim,
  x: UNIT_REGISTRY.m.dim,
  h: UNIT_REGISTRY.m.dim,
  r: UNIT_REGISTRY.m.dim,
  L: UNIT_REGISTRY.m.dim,
  d: UNIT_REGISTRY.m.dim,
  t: UNIT_REGISTRY.s.dim,
  T: UNIT_REGISTRY.s.dim,
  m: UNIT_REGISTRY.kg.dim,
  M: UNIT_REGISTRY.kg.dim,
  F: UNIT_REGISTRY.F.dim,
  E: UNIT_REGISTRY.E.dim,
  W: UNIT_REGISTRY.E.dim,
  KE: UNIT_REGISTRY.E.dim,
  PE: UNIT_REGISTRY.E.dim,
  P: UNIT_REGISTRY.P.dim,
  V: UNIT_REGISTRY.V_vol.dim,
  n: UNIT_REGISTRY.n.dim,
  R: UNIT_REGISTRY.R.dim,
  Temp: UNIT_REGISTRY.Temp.dim,
  K: UNIT_REGISTRY.Temp.dim,
  I: UNIT_REGISTRY.I.dim,
  Volt: UNIT_REGISTRY.V_volt.dim,
  Res: UNIT_REGISTRY.Res.dim,
  Q: UNIT_REGISTRY.q.dim,
  q: UNIT_REGISTRY.q.dim,
  Cap: UNIT_REGISTRY.Cap.dim,
  B: UNIT_REGISTRY.B_field.dim,
  Pow: UNIT_REGISTRY.Pow.dim,
  f: UNIT_REGISTRY.f.dim,
  omega: UNIT_REGISTRY.omega.dim,
  lambda: UNIT_REGISTRY.m.dim,
  k: UNIT_REGISTRY.k.dim,
  rho: UNIT_REGISTRY.rho.dim,
  cHeat: UNIT_REGISTRY.c_heat.dim,
  G: UNIT_REGISTRY.G_const.dim,
  hP: UNIT_REGISTRY.h_planck.dim,
  Int: UNIT_REGISTRY.Intensity.dim,
  pi: zeroDim(),
};

function parseTermDim(term: string): { dim?: DimensionVec; error?: string } {
  const divParts = term.split('/').map((p) => p.trim()).filter(Boolean);
  if (divParts.length === 0) return { error: 'Empty term' };

  const evalProduct = (expr: string): { dim?: DimensionVec; error?: string } => {
    const clean = expr.replace(/[()]/g, ' ').trim();
    const tokens = clean.split(/[\s*]+/).filter(Boolean);
    let acc = zeroDim();
    for (const tok of tokens) {
      if (/^[+-]?\d+(\.\d+)?$/.test(tok)) continue;
      const sqrtMatch = tok.match(/^sqrt\(([^)]+)\)$/);
      if (sqrtMatch) {
        const inner = evalProduct(sqrtMatch[1]);
        if (!inner.dim) return inner;
        acc = addDim(acc, scaleDim(inner.dim, 0.5));
        continue;
      }
      const powMatch = tok.match(/^([A-Za-z_][A-Za-z0-9_]*)\^(-?\d+(?:\.\d+)?)$/);
      if (powMatch) {
        const base = DIM_ALIAS_MAP[powMatch[1]];
        if (!base) return { error: `Unknown symbol "${powMatch[1]}"` };
        acc = addDim(acc, scaleDim(base, Number(powMatch[2])));
        continue;
      }
      const base = DIM_ALIAS_MAP[tok];
      if (!base) return { error: `Unknown symbol "${tok}"` };
      acc = addDim(acc, base);
    }
    return { dim: acc };
  };

  const numRes = evalProduct(divParts[0]);
  if (!numRes.dim) return numRes;
  let cur = numRes.dim;
  for (let i = 1; i < divParts.length; i++) {
    const denRes = evalProduct(divParts[i]);
    if (!denRes.dim) return denRes;
    cur = addDim(cur, denRes.dim, -1);
  }
  return { dim: cur };
}

function parseSideDim(side: string): { dim?: DimensionVec; error?: string } {
  const additiveTerms = side
    .split(/(?=[+-])/)
    .map((s) => s.replace(/^[+-]\s*/, '').trim())
    .filter(Boolean);
  if (additiveTerms.length === 0) return { error: 'Empty side' };
  const first = parseTermDim(additiveTerms[0]);
  if (!first.dim) return first;
  for (let i = 1; i < additiveTerms.length; i++) {
    const next = parseTermDim(additiveTerms[i]);
    if (!next.dim) return next;
    if (!sameDim(first.dim, next.dim)) {
      return {
        error: `Cannot add/subtract incompatible units: ${formatDimVec(first.dim)} vs ${formatDimVec(next.dim)}`,
      };
    }
  }
  return { dim: first.dim };
}

export function checkDimensionalConsistency(equation: string): {
  valid: boolean;
  lhsLatex: string;
  rhsLatex: string;
  message: string;
} {
  const parts = equation.split('=');
  if (parts.length !== 2) {
    return {
      valid: false,
      lhsLatex: '?',
      rhsLatex: '?',
      message: 'Equation must contain a single "=" sign (e.g. v^2 = u^2 + 2*a*s).',
    };
  }
  const lhs = parseSideDim(parts[0].trim());
  const rhs = parseSideDim(parts[1].trim());
  if (!lhs.dim) {
    return { valid: false, lhsLatex: '?', rhsLatex: '?', message: `LHS: ${lhs.error}` };
  }
  if (!rhs.dim) {
    return { valid: false, lhsLatex: formatDimVec(lhs.dim), rhsLatex: '?', message: `RHS: ${rhs.error}` };
  }
  const lhsLatex = formatDimVec(lhs.dim);
  const rhsLatex = formatDimVec(rhs.dim);
  const ok = sameDim(lhs.dim, rhs.dim);
  return {
    valid: ok,
    lhsLatex,
    rhsLatex,
    message: ok
      ? 'Dimensionally consistent: both sides share identical SI dimensions.'
      : `Dimension mismatch: LHS ${lhsLatex} ≠ RHS ${rhsLatex}. Check missing powers or variables.`,
  };
}

export function formatSigFigs(val: number, sigFigs = 3): string {
  if (!Number.isFinite(val)) return 'NaN';
  if (val === 0) return '0';
  const sf = clamp(sigFigs, 2, 6);
  if (Math.abs(val) >= 1e5 || (Math.abs(val) > 0 && Math.abs(val) < 1e-3)) {
    return Number(val.toPrecision(sf)).toExponential(sf - 1);
  }
  return String(Number(val.toPrecision(sf)));
}

export const SYMBOLIC_EQUATIONS: SymbolicEquation[] = [
  {
    key: 'suvat_v2',
    title: 'Kinematics (Velocity-Displacement)',
    subject: 'Physics',
    topic: 'Mechanics',
    latex: 'v^2 = u^2 + 2as',
    variables: [
      {
        symbol: 'v',
        latex: 'v',
        label: 'Final velocity',
        defaultUnit: 'm/s',
        units: [simpleUnit('m/s', 1), simpleUnit('km/h', 1 / 3.6)],
        dim: UNIT_REGISTRY.v.dim,
        domainMin: 4,
        domainMax: 45,
      },
      {
        symbol: 'u',
        latex: 'u',
        label: 'Initial velocity',
        defaultUnit: 'm/s',
        units: [simpleUnit('m/s', 1), simpleUnit('km/h', 1 / 3.6)],
        dim: UNIT_REGISTRY.u.dim,
        domainMin: 0,
        domainMax: 20,
      },
      {
        symbol: 'a',
        latex: 'a',
        label: 'Acceleration',
        defaultUnit: 'm/s²',
        units: [simpleUnit('m/s²', 1)],
        dim: UNIT_REGISTRY.a.dim,
        domainMin: 1,
        domainMax: 12,
      },
      {
        symbol: 's',
        latex: 's',
        label: 'Displacement',
        defaultUnit: 'm',
        units: [simpleUnit('m', 1), simpleUnit('km', 1000), simpleUnit('cm', 0.01)],
        dim: UNIT_REGISTRY.m.dim,
        domainMin: 5,
        domainMax: 80,
      },
    ],
    solveFor: (target) => {
      if (target === 'v') {
        return {
          resultLatex: 'v = \\pm\\sqrt{u^2 + 2as}',
          stepsLatex: ['v^2 = u^2 + 2as', '\\text{Take square root: } v = \\pm\\sqrt{u^2 + 2as}'],
        };
      }
      if (target === 'u') {
        return {
          resultLatex: 'u = \\pm\\sqrt{v^2 - 2as}',
          stepsLatex: ['v^2 = u^2 + 2as', 'u^2 = v^2 - 2as', 'u = \\pm\\sqrt{v^2 - 2as}'],
        };
      }
      if (target === 'a') {
        return {
          resultLatex: 'a = \\frac{v^2 - u^2}{2s}',
          stepsLatex: ['v^2 - u^2 = 2as', '\\text{Divide by } 2s: a = \\frac{v^2 - u^2}{2s}'],
        };
      }
      return {
        resultLatex: 's = \\frac{v^2 - u^2}{2a}',
        stepsLatex: ['v^2 - u^2 = 2as', '\\text{Divide by } 2a: s = \\frac{v^2 - u^2}{2a}'],
      };
    },
    evaluateFor: (target, k) => {
      if (target === 'v') return k.u * k.u + 2 * k.a * k.s < 0 ? null : Math.sqrt(k.u * k.u + 2 * k.a * k.s);
      if (target === 'u') return k.v * k.v - 2 * k.a * k.s < 0 ? null : Math.sqrt(k.v * k.v - 2 * k.a * k.s);
      if (target === 'a') return k.s === 0 ? null : (k.v * k.v - k.u * k.u) / (2 * k.s);
      if (target === 's') return k.a === 0 ? null : (k.v * k.v - k.u * k.u) / (2 * k.a);
      return null;
    },
  },
  {
    key: 'ke_energy',
    title: 'Kinetic Energy',
    subject: 'Physics',
    topic: 'Work, Energy & Power',
    latex: 'E_k = \\frac{1}{2} m v^2',
    variables: [
      {
        symbol: 'E',
        latex: 'E_k',
        label: 'Kinetic energy',
        defaultUnit: 'J',
        units: [simpleUnit('J', 1), simpleUnit('kJ', 1000)],
        dim: UNIT_REGISTRY.E.dim,
        domainMin: 20,
        domainMax: 2000,
      },
      {
        symbol: 'm',
        latex: 'm',
        label: 'Mass',
        defaultUnit: 'kg',
        units: [simpleUnit('kg', 1), simpleUnit('g', 0.001)],
        dim: UNIT_REGISTRY.kg.dim,
        exponentInLhs: 1,
        domainMin: 2,
        domainMax: 40,
      },
      {
        symbol: 'v',
        latex: 'v',
        label: 'Speed',
        defaultUnit: 'm/s',
        units: [simpleUnit('m/s', 1), simpleUnit('km/h', 1 / 3.6)],
        dim: UNIT_REGISTRY.v.dim,
        exponentInLhs: 2,
        domainMin: 3,
        domainMax: 30,
      },
    ],
    solveFor: (target) => {
      if (target === 'E') return { resultLatex: 'E_k = \\tfrac{1}{2}mv^2', stepsLatex: ['E_k = \\tfrac{1}{2}mv^2'] };
      if (target === 'm') return { resultLatex: 'm = \\frac{2E_k}{v^2}', stepsLatex: ['2E_k = mv^2', 'm = \\frac{2E_k}{v^2}'] };
      return { resultLatex: 'v = \\sqrt{\\frac{2E_k}{m}}', stepsLatex: ['v^2 = \\frac{2E_k}{m}', 'v = \\sqrt{\\frac{2E_k}{m}}'] };
    },
    evaluateFor: (target, k) => {
      if (target === 'E') return 0.5 * k.m * k.v * k.v;
      if (target === 'm') return k.v === 0 ? null : (2 * k.E) / (k.v * k.v);
      if (target === 'v') return k.m <= 0 || k.E < 0 ? null : Math.sqrt((2 * k.E) / k.m);
      return null;
    },
  },
  {
    key: 'centripetal_force',
    title: 'Centripetal Force',
    subject: 'Physics',
    topic: 'Circular Motion',
    latex: 'F = \\frac{m v^2}{r}',
    variables: [
      { symbol: 'F', latex: 'F', label: 'Centripetal force', defaultUnit: 'N', units: [simpleUnit('N', 1)], dim: UNIT_REGISTRY.F.dim, domainMin: 10, domainMax: 500 },
      { symbol: 'm', latex: 'm', label: 'Mass', defaultUnit: 'kg', units: [simpleUnit('kg', 1), simpleUnit('g', 0.001)], dim: UNIT_REGISTRY.kg.dim, exponentInLhs: 1, domainMin: 1, domainMax: 20 },
      { symbol: 'v', latex: 'v', label: 'Speed', defaultUnit: 'm/s', units: [simpleUnit('m/s', 1)], dim: UNIT_REGISTRY.v.dim, exponentInLhs: 2, domainMin: 2, domainMax: 25 },
      { symbol: 'r', latex: 'r', label: 'Radius', defaultUnit: 'm', units: [simpleUnit('m', 1), simpleUnit('cm', 0.01)], dim: UNIT_REGISTRY.r.dim, exponentInLhs: -1, domainMin: 1, domainMax: 15 },
    ],
    solveFor: (target) => {
      if (target === 'F') return { resultLatex: 'F = \\frac{mv^2}{r}', stepsLatex: ['F = \\frac{mv^2}{r}'] };
      if (target === 'm') return { resultLatex: 'm = \\frac{Fr}{v^2}', stepsLatex: ['Fr = mv^2', 'm = \\frac{Fr}{v^2}'] };
      if (target === 'v') return { resultLatex: 'v = \\sqrt{\\frac{Fr}{m}}', stepsLatex: ['v^2 = \\frac{Fr}{m}', 'v = \\sqrt{\\frac{Fr}{m}}'] };
      return { resultLatex: 'r = \\frac{mv^2}{F}', stepsLatex: ['Fr = mv^2', 'r = \\frac{mv^2}{F}'] };
    },
    evaluateFor: (target, k) => {
      if (target === 'F') return k.r === 0 ? null : (k.m * k.v * k.v) / k.r;
      if (target === 'm') return k.v === 0 ? null : (k.F * k.r) / (k.v * k.v);
      if (target === 'v') return k.m <= 0 ? null : Math.sqrt(Math.max(0, (k.F * k.r) / k.m));
      if (target === 'r') return k.F === 0 ? null : (k.m * k.v * k.v) / k.F;
      return null;
    },
  },
  {
    key: 'pendulum_shm',
    title: 'Simple Pendulum Period',
    subject: 'Physics',
    topic: 'Oscillations & Waves',
    latex: 'T = 2\\pi\\sqrt{\\frac{L}{g}}',
    variables: [
      { symbol: 'T', latex: 'T', label: 'Period', defaultUnit: 's', units: [simpleUnit('s', 1), simpleUnit('ms', 0.001)], dim: UNIT_REGISTRY.T.dim, domainMin: 1, domainMax: 6 },
      { symbol: 'L', latex: 'L', label: 'Length', defaultUnit: 'm', units: [simpleUnit('m', 1), simpleUnit('cm', 0.01)], dim: UNIT_REGISTRY.L.dim, exponentInLhs: 0.5, domainMin: 0.5, domainMax: 4 },
      { symbol: 'g', latex: 'g', label: 'Gravity', defaultUnit: 'm/s²', units: [simpleUnit('m/s²', 1)], dim: UNIT_REGISTRY.g.dim, exponentInLhs: -0.5, domainMin: 9.8, domainMax: 9.81 },
    ],
    solveFor: (target) => {
      if (target === 'T') return { resultLatex: 'T = 2\\pi\\sqrt{\\frac{L}{g}}', stepsLatex: ['T = 2\\pi\\sqrt{L/g}'] };
      if (target === 'L') return { resultLatex: 'L = \\frac{g T^2}{4\\pi^2}', stepsLatex: ['T^2 = 4\\pi^2\\frac{L}{g}', 'L = \\frac{g T^2}{4\\pi^2}'] };
      return { resultLatex: 'g = \\frac{4\\pi^2 L}{T^2}', stepsLatex: ['T^2 = 4\\pi^2\\frac{L}{g}', 'g = \\frac{4\\pi^2 L}{T^2}'] };
    },
    evaluateFor: (target, k) => {
      if (target === 'T') return k.g <= 0 || k.L < 0 ? null : 2 * Math.PI * Math.sqrt(k.L / k.g);
      if (target === 'L') return (k.g * k.T * k.T) / (4 * Math.PI * Math.PI);
      if (target === 'g') return k.T === 0 ? null : (4 * Math.PI * Math.PI * k.L) / (k.T * k.T);
      return null;
    },
  },
  {
    key: 'wave_intensity',
    title: 'Point Source Wave Intensity',
    subject: 'Physics',
    topic: 'Oscillations & Waves',
    latex: 'I = \\frac{P}{4\\pi r^2}',
    variables: [
      { symbol: 'Int', latex: 'I', label: 'Intensity', defaultUnit: 'W/m²', units: [simpleUnit('W/m²', 1)], dim: UNIT_REGISTRY.Intensity.dim, domainMin: 1, domainMax: 100 },
      { symbol: 'P', latex: 'P', label: 'Source Power', defaultUnit: 'W', units: [simpleUnit('W', 1), simpleUnit('kW', 1000)], dim: UNIT_REGISTRY.Pow.dim, exponentInLhs: 1, domainMin: 20, domainMax: 500 },
      { symbol: 'r', latex: 'r', label: 'Distance', defaultUnit: 'm', units: [simpleUnit('m', 1), simpleUnit('km', 1000)], dim: UNIT_REGISTRY.r.dim, exponentInLhs: -2, domainMin: 2, domainMax: 20 },
    ],
    solveFor: (target) => {
      if (target === 'Int') return { resultLatex: 'I = \\frac{P}{4\\pi r^2}', stepsLatex: ['I = \\frac{P}{4\\pi r^2}'] };
      if (target === 'P') return { resultLatex: 'P = 4\\pi r^2 I', stepsLatex: ['P = 4\\pi r^2 I'] };
      return { resultLatex: 'r = \\sqrt{\\frac{P}{4\\pi I}}', stepsLatex: ['r^2 = \\frac{P}{4\\pi I}', 'r = \\sqrt{\\frac{P}{4\\pi I}}'] };
    },
    evaluateFor: (target, k) => {
      if (target === 'Int') return k.r === 0 ? null : k.P / (4 * Math.PI * k.r * k.r);
      if (target === 'P') return 4 * Math.PI * k.r * k.r * k.Int;
      if (target === 'r') return k.Int <= 0 ? null : Math.sqrt(Math.max(0, k.P / (4 * Math.PI * k.Int)));
      return null;
    },
  },
  {
    key: 'ohms_emf',
    title: 'Cell EMF & Internal Resistance',
    subject: 'Physics',
    topic: 'Current Electricity',
    latex: 'E = I(R + r)',
    variables: [
      { symbol: 'E', latex: 'E', label: 'EMF', defaultUnit: 'V', units: [simpleUnit('V', 1)], dim: UNIT_REGISTRY.V_volt.dim, domainMin: 6, domainMax: 24 },
      { symbol: 'I', latex: 'I', label: 'Current', defaultUnit: 'A', units: [simpleUnit('A', 1), simpleUnit('mA', 0.001)], dim: UNIT_REGISTRY.I.dim, domainMin: 0.5, domainMax: 5 },
      { symbol: 'R', latex: 'R', label: 'Load Resistance', defaultUnit: 'Ω', units: [simpleUnit('Ω', 1), simpleUnit('kΩ', 1000)], dim: UNIT_REGISTRY.Res.dim, domainMin: 2, domainMax: 20 },
      { symbol: 'r', latex: 'r', label: 'Internal Resistance', defaultUnit: 'Ω', units: [simpleUnit('Ω', 1)], dim: UNIT_REGISTRY.Res.dim, domainMin: 0.5, domainMax: 4 },
    ],
    solveFor: (target) => {
      if (target === 'E') return { resultLatex: 'E = I(R + r)', stepsLatex: ['E = IR + Ir = I(R + r)'] };
      if (target === 'I') return { resultLatex: 'I = \\frac{E}{R + r}', stepsLatex: ['E = I(R+r)', 'I = \\frac{E}{R + r}'] };
      if (target === 'R') return { resultLatex: 'R = \\frac{E}{I} - r', stepsLatex: ['\\frac{E}{I} = R + r', 'R = \\frac{E}{I} - r'] };
      return { resultLatex: 'r = \\frac{E}{I} - R', stepsLatex: ['\\frac{E}{I} = R + r', 'r = \\frac{E}{I} - R'] };
    },
    evaluateFor: (target, k) => {
      if (target === 'E') return k.I * (k.R + k.r);
      if (target === 'I') return k.R + k.r === 0 ? null : k.E / (k.R + k.r);
      if (target === 'R') return k.I === 0 ? null : k.E / k.I - k.r;
      if (target === 'r') return k.I === 0 ? null : k.E / k.I - k.R;
      return null;
    },
  },
  {
    key: 'capacitor_energy',
    title: 'Capacitor Stored Energy',
    subject: 'Physics',
    topic: 'Electrostatics',
    latex: 'U = \\frac{1}{2} C V^2',
    variables: [
      { symbol: 'E', latex: 'U', label: 'Energy stored', defaultUnit: 'J', units: [simpleUnit('J', 1), simpleUnit('mJ', 0.001)], dim: UNIT_REGISTRY.E.dim, domainMin: 0.01, domainMax: 5 },
      { symbol: 'C', latex: 'C', label: 'Capacitance', defaultUnit: 'F', units: [simpleUnit('F', 1), simpleUnit('µF', 1e-6)], dim: UNIT_REGISTRY.Cap.dim, exponentInLhs: 1, domainMin: 0.001, domainMax: 0.05 },
      { symbol: 'V', latex: 'V', label: 'Voltage', defaultUnit: 'V', units: [simpleUnit('V', 1), simpleUnit('kV', 1000)], dim: UNIT_REGISTRY.V_volt.dim, exponentInLhs: 2, domainMin: 5, domainMax: 50 },
    ],
    solveFor: (target) => {
      if (target === 'E') return { resultLatex: 'U = \\tfrac{1}{2}CV^2', stepsLatex: ['U = \\tfrac{1}{2}CV^2'] };
      if (target === 'C') return { resultLatex: 'C = \\frac{2U}{V^2}', stepsLatex: ['2U = CV^2', 'C = \\frac{2U}{V^2}'] };
      return { resultLatex: 'V = \\sqrt{\\frac{2U}{C}}', stepsLatex: ['V^2 = \\frac{2U}{C}', 'V = \\sqrt{\\frac{2U}{C}}'] };
    },
    evaluateFor: (target, k) => {
      if (target === 'E') return 0.5 * k.C * k.V * k.V;
      if (target === 'C') return k.V === 0 ? null : (2 * k.E) / (k.V * k.V);
      if (target === 'V') return k.C <= 0 ? null : Math.sqrt(Math.max(0, (2 * k.E) / k.C));
      return null;
    },
  },
  {
    key: 'ideal_gas',
    title: 'Ideal Gas Law',
    subject: 'Chemistry',
    topic: 'Gases',
    latex: 'PV = nRT',
    variables: [
      { symbol: 'P', latex: 'P', label: 'Pressure', defaultUnit: 'Pa', units: [simpleUnit('Pa', 1), simpleUnit('kPa', 1000), simpleUnit('atm', 101325)], dim: UNIT_REGISTRY.P.dim, domainMin: 80000, domainMax: 250000 },
      { symbol: 'V', latex: 'V', label: 'Volume', defaultUnit: 'm³', units: [simpleUnit('m³', 1), simpleUnit('dm³ (L)', 0.001), simpleUnit('cm³ (mL)', 1e-6)], dim: UNIT_REGISTRY.V_vol.dim, domainMin: 0.01, domainMax: 0.1 },
      { symbol: 'n', latex: 'n', label: 'Moles', defaultUnit: 'mol', units: [simpleUnit('mol', 1), simpleUnit('mmol', 0.001)], dim: UNIT_REGISTRY.n.dim, domainMin: 0.5, domainMax: 8 },
      { symbol: 'T', latex: 'T', label: 'Temperature', defaultUnit: 'K', units: [simpleUnit('K', 1), { label: '°C', toSi: (c) => c + 273.15, fromSi: (k) => k - 273.15 }], dim: UNIT_REGISTRY.Temp.dim, domainMin: 273, domainMax: 500 },
    ],
    solveFor: (target) => {
      if (target === 'P') return { resultLatex: 'P = \\frac{nRT}{V}', stepsLatex: ['PV = nRT', '\\text{Divide by } V: P = \\frac{nRT}{V}'] };
      if (target === 'V') return { resultLatex: 'V = \\frac{nRT}{P}', stepsLatex: ['PV = nRT', '\\text{Divide by } P: V = \\frac{nRT}{P}'] };
      if (target === 'n') return { resultLatex: 'n = \\frac{PV}{RT}', stepsLatex: ['PV = nRT', '\\text{Divide by } RT: n = \\frac{PV}{RT}'] };
      return { resultLatex: 'T = \\frac{PV}{nR}', stepsLatex: ['PV = nRT', '\\text{Divide by } nR: T = \\frac{PV}{nR}'] };
    },
    evaluateFor: (target, k) => {
      const R = 8.314;
      if (target === 'P') return k.V === 0 ? null : (k.n * R * k.T) / k.V;
      if (target === 'V') return k.P === 0 ? null : (k.n * R * k.T) / k.P;
      if (target === 'n') return k.T === 0 ? null : (k.P * k.V) / (R * k.T);
      if (target === 'T') return k.n === 0 ? null : (k.P * k.V) / (k.n * R);
      return null;
    },
  },
  {
    key: 'calorimetry_q',
    title: 'Calorimetry Heat Transfer',
    subject: 'Chemistry',
    topic: 'Energetics',
    latex: 'q = m c \\Delta T',
    variables: [
      { symbol: 'q', latex: 'q', label: 'Heat energy', defaultUnit: 'J', units: [simpleUnit('J', 1), simpleUnit('kJ', 1000)], dim: UNIT_REGISTRY.E.dim, domainMin: 500, domainMax: 25000 },
      { symbol: 'm', latex: 'm', label: 'Mass', defaultUnit: 'kg', units: [simpleUnit('kg', 1), simpleUnit('g', 0.001)], dim: UNIT_REGISTRY.kg.dim, exponentInLhs: 1, domainMin: 0.1, domainMax: 1.5 },
      { symbol: 'c', latex: 'c', label: 'Specific heat capacity', defaultUnit: 'J/(kg·K)', units: [simpleUnit('J/(kg·K)', 1), simpleUnit('J/(g·K)', 1000)], dim: UNIT_REGISTRY.c_heat.dim, domainMin: 4180, domainMax: 4180 },
      { symbol: 'dT', latex: '\\Delta T', label: 'Temp change', defaultUnit: 'K', units: [simpleUnit('K', 1)], dim: UNIT_REGISTRY.Temp.dim, exponentInLhs: 1, domainMin: 4, domainMax: 35 },
    ],
    solveFor: (target) => {
      if (target === 'q') return { resultLatex: 'q = mc\\Delta T', stepsLatex: ['q = mc\\Delta T'] };
      if (target === 'm') return { resultLatex: 'm = \\frac{q}{c\\Delta T}', stepsLatex: ['m = \\frac{q}{c\\Delta T}'] };
      if (target === 'c') return { resultLatex: 'c = \\frac{q}{m\\Delta T}', stepsLatex: ['c = \\frac{q}{m\\Delta T}'] };
      return { resultLatex: '\\Delta T = \\frac{q}{mc}', stepsLatex: ['\\Delta T = \\frac{q}{mc}'] };
    },
    evaluateFor: (target, k) => {
      if (target === 'q') return k.m * k.c * k.dT;
      if (target === 'm') return k.c * k.dT === 0 ? null : k.q / (k.c * k.dT);
      if (target === 'c') return k.m * k.dT === 0 ? null : k.q / (k.m * k.dT);
      if (target === 'dT') return k.m * k.c === 0 ? null : k.q / (k.m * k.c);
      return null;
    },
  },
  {
    key: 'gp_sum_n',
    title: 'Geometric Series Sum',
    subject: 'Maths',
    topic: 'Series',
    latex: 'S_n = \\frac{a(r^n - 1)}{r - 1}',
    variables: [
      { symbol: 'S', latex: 'S_n', label: 'Sum of n terms', defaultUnit: '', units: [simpleUnit('units', 1)], dim: zeroDim(), domainMin: 15, domainMax: 500 },
      { symbol: 'a', latex: 'a', label: 'First term', defaultUnit: '', units: [simpleUnit('units', 1)], dim: zeroDim(), domainMin: 2, domainMax: 10 },
      { symbol: 'r', latex: 'r', label: 'Common ratio', defaultUnit: '', units: [simpleUnit('ratio', 1)], dim: zeroDim(), domainMin: 2, domainMax: 4 },
      { symbol: 'n', latex: 'n', label: 'Terms count', defaultUnit: '', units: [simpleUnit('terms', 1)], dim: zeroDim(), domainMin: 3, domainMax: 6 },
    ],
    solveFor: (target) => {
      if (target === 'S') return { resultLatex: 'S_n = \\frac{a(r^n - 1)}{r - 1}', stepsLatex: ['S_n = \\frac{a(r^n - 1)}{r - 1}'] };
      if (target === 'a') return { resultLatex: 'a = \\frac{S_n(r - 1)}{r^n - 1}', stepsLatex: ['S_n(r-1) = a(r^n - 1)', 'a = \\frac{S_n(r - 1)}{r^n - 1}'] };
      if (target === 'n') return { resultLatex: 'n = \\log_r\\!\\left(1 + \\frac{S_n(r-1)}{a}\\right)', stepsLatex: ['r^n - 1 = \\frac{S_n(r-1)}{a}', 'n = \\frac{\\ln(1 + S_n(r-1)/a)}{\\ln r}'] };
      return { resultLatex: 'r \\text{ solved numerically from } r^n - \\frac{S_n}{a}r + (\\frac{S_n}{a}-1)=0', stepsLatex: ['r^n - 1 = \\frac{S_n}{a}(r - 1)'] };
    },
    evaluateFor: (target, k) => {
      if (target === 'S') return k.r === 1 ? k.a * k.n : (k.a * (Math.pow(k.r, k.n) - 1)) / (k.r - 1);
      if (target === 'a') {
        const den = Math.pow(k.r, k.n) - 1;
        return den === 0 ? null : (k.S * (k.r - 1)) / den;
      }
      if (target === 'n') {
        const inside = 1 + (k.S * (k.r - 1)) / Math.max(1e-9, k.a);
        return inside <= 0 || k.r <= 0 || k.r === 1 ? null : Math.log(inside) / Math.log(k.r);
      }
      return null;
    },
  },
];

export interface CheatBox {
  id: string;
  title: string;
  subject: string;
  latex: string;
  note?: string;
  w: number;
  h: number;
}

export interface PackedCheatItem extends CheatBox {
  x: number;
  y: number;
}

export function packCheatSheet2D(
  cards: Array<{ id: string; title: string; subject: string; latex?: string; formula: string; note?: string }>,
  pageWidth = 100,
  pageHeight = 140
): { packed: PackedCheatItem[]; overflowCount: number } {
  const boxes: CheatBox[] = cards.map((c) => {
    const contentLen = (c.latex || c.formula).length + c.title.length;
    const w = contentLen > 52 ? 48 : 32;
    const h = c.note && c.note.length > 40 ? 24 : 18;
    return {
      id: c.id,
      title: c.title,
      subject: c.subject,
      latex: c.latex || c.formula,
      note: c.note,
      w,
      h,
    };
  });

  boxes.sort((a, b) => b.h - a.h || b.w - a.w);

  const gap = 2;
  let cursorX = gap;
  let cursorY = gap;
  let shelfH = 0;
  const packed: PackedCheatItem[] = [];
  let overflowCount = 0;

  for (const box of boxes) {
    if (cursorX + box.w + gap > pageWidth) {
      cursorX = gap;
      cursorY += shelfH + gap;
      shelfH = 0;
    }
    if (cursorY + box.h + gap > pageHeight) {
      overflowCount++;
      continue;
    }
    packed.push({ ...box, x: cursorX, y: cursorY });
    cursorX += box.w + gap;
    shelfH = Math.max(shelfH, box.h);
  }

  return { packed, overflowCount };
}
