import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calculator,
  CheckCircle2,
  Copy,
  Pin,
  Plus,
  Printer,
  Scale,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { MathText } from '../components/MathText.tsx';
import { AppSelect } from '../components/ui.tsx';
import { practice } from '../commands/index.ts';
import { canonicalizeSubjectName, getCanonicalSubjectOptions } from '../lib/examPrep.ts';
import { getSubjectLabelI18n } from '../lib/i18n.ts';
import { useI18n } from '../hooks/useI18n.ts';
import {
  SYMBOLIC_EQUATIONS,
  checkDimensionalConsistency,
  formatDimVec,
  formatSigFigs,
  packCheatSheet2D,
} from '../lib/mathEngine.ts';
import { getSpringForLevel } from '../lib/themes.ts';
import type { FormulaCard } from '../types.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';

export const BUILTIN_FORMULAS: FormulaCard[] = [
  // PHYSICS — Complete G.C.E. A/L Syllabus (18 cards)
  {
    id: 'bf_units_errors',
    subject: 'Physics',
    tags: ['units', 'measurement', 'errors'],
    title: 'Vernier, Micrometer & Error Propagation',
    formula: 'dz/z = p(dA/A) + q(dB/B) + r(dC/C) | LC = 1 MSD - 1 VSD',
    latex: '$$z = \\frac{A^p B^q}{C^r} \\implies \\frac{\\Delta z}{z_{\\max}} = p\\frac{\\Delta A}{A} + q\\frac{\\Delta B}{B} + r\\frac{\\Delta C}{C}$$',
    note: 'Fractional & percentage uncertainties always add.',
    custom: false,
  },
  {
    id: 'bf_kinematics',
    subject: 'Physics',
    tags: ['mechanics', 'suvat', 'projectiles'],
    title: 'Kinematics & Projectile Motion',
    formula: 'v = u + at | s = ut + 1/2 at^2 | v^2 = u^2 + 2as | R = u^2 sin(2theta)/g',
    latex: '$$v^2 = u^2 + 2as \\qquad R = \\frac{u^2\\sin(2\\theta)}{g} \\qquad H = \\frac{u^2\\sin^2\\theta}{2g}$$',
    equationKey: 'suvat_v2',
    note: 'Trajectory: $y = x\\tan\\theta - \\frac{gx^2}{2u^2\\cos^2\\theta}$.',
    pinned: true,
    custom: false,
  },
  {
    id: 'bf_work_energy_power',
    subject: 'Physics',
    tags: ['mechanics', 'work', 'energy', 'power'],
    title: 'Work, Energy, Power & Efficiency',
    formula: 'W = F s cos theta | Ek = p^2/(2m) | P = F v | eta = P_out/P_in',
    latex: '$$W = Fs\\cos\\theta \\qquad E_k = \\tfrac{1}{2}mv^2 = \\frac{p^2}{2m} \\qquad P = Fv$$',
    note: 'Work–energy theorem: $W_{\\text{net}} = \\Delta E_k$.',
    custom: false,
  },
  {
    id: 'bf_dynamics_rot',
    subject: 'Physics',
    tags: ['mechanics', 'momentum', 'circular', 'rotation'],
    title: 'Impulse, Circular & Rotational Dynamics',
    formula: 'F = dp/dt | Fc = mv^2/r = mrw^2 | tau = I alpha | L = I w',
    latex: '$$F = \\frac{\\Delta p}{\\Delta t} \\qquad F_c = \\frac{mv^2}{r} = m\\omega^2 r \\qquad \\tau = I\\alpha \\qquad L = I\\omega$$',
    equationKey: 'centripetal_force',
    note: 'Elastic head-on collision: $u_1 - u_2 = v_2 - v_1$.',
    custom: false,
  },
  {
    id: 'bf_moments_equilibrium',
    subject: 'Physics',
    tags: ['mechanics', 'statics', 'center-of-mass'],
    title: 'Equilibrium, Torque & Centre of Mass',
    formula: 'sum F = 0 | sum tau = 0 | x_cm = sum(mi xi)/sum(mi)',
    latex: '$$\\sum \\vec{F} = 0,\\; \\sum \\tau = 0 \\qquad x_{\\text{cm}} = \\frac{\\sum m_i x_i}{\\sum m_i} \\qquad \\tau = Fd\\sin\\theta$$',
    note: 'Solid cone CoM is $h/4$ from base; hemisphere CoM is $3R/8$.',
    custom: false,
  },
  {
    id: 'bf_elasticity',
    subject: 'Physics',
    tags: ['materials', 'young-modulus', 'stress'],
    title: 'Young’s Modulus & Elastic Strain Energy',
    formula: 'E = (F L)/(A e) | U = 1/2 F e | u = 1/2 stress * strain',
    latex: '$$E = \\frac{FL}{Ae} \\qquad U = \\tfrac{1}{2}Fe = \\frac{EAe^2}{2L} \\qquad u = \\tfrac{1}{2}\\sigma\\varepsilon$$',
    note: 'Breaking stress depends only on material, not dimensions.',
    custom: false,
  },
  {
    id: 'bf_fluid_hydro',
    subject: 'Physics',
    tags: ['fluids', 'bernoulli', 'viscosity', 'surface-tension'],
    title: 'Hydrostatics, Bernoulli, Viscosity & Surface Tension',
    formula: 'P + 1/2 rho v^2 + rho g h = const | F = 6 pi eta r v | h = 2T cos theta/(rho g r)',
    latex: '$$P + \\tfrac{1}{2}\\rho v^2 + \\rho g h = \\text{const} \\qquad F = 6\\pi\\eta r v$$ $$\\Delta P = \\frac{2T}{r}\\text{ (drop)},\\;\\frac{4T}{r}\\text{ (bubble)} \\qquad h = \\frac{2T\\cos\\theta}{\\rho g r}$$',
    note: 'Poiseuille flow rate: $Q = \\frac{\\pi \\Delta P r^4}{8\\eta L}$.',
    custom: false,
  },
  {
    id: 'bf_shm',
    subject: 'Physics',
    tags: ['oscillations', 'shm'],
    title: 'Simple Harmonic Motion',
    formula: 'a = -w^2 x | v = +/-w sqrt(A^2 - x^2) | T = 2pi sqrt(L/g)',
    latex: '$$a = -\\omega^2 x \\qquad v = \\pm\\omega\\sqrt{A^2 - x^2}$$ $$T = 2\\pi\\sqrt{\\frac{L}{g}} \\qquad T_{\\text{spring}} = 2\\pi\\sqrt{\\frac{m}{k}}$$',
    equationKey: 'pendulum_shm',
    note: 'Total SHM energy $E = \\tfrac{1}{2}m\\omega^2 A^2$.',
    pinned: true,
    custom: false,
  },
  {
    id: 'bf_waves_doppler',
    subject: 'Physics',
    tags: ['waves', 'doppler', 'sound', 'standing-waves'],
    title: 'Waves, Pipes, Strings & Doppler Effect',
    formula: 'v = f lambda | f_n = n/(2L) sqrt(T/mu) | f\' = f(v +/- vo)/(v -/+ vs)',
    latex: '$$v = f\\lambda \\qquad f_1 = \\frac{1}{2L}\\sqrt{\\frac{T}{\\mu}} \\qquad I = \\frac{P}{4\\pi r^2}$$ $$f\' = f\\left(\\frac{v \\pm v_o}{v \\mp v_s}\\right)$$',
    equationKey: 'wave_intensity',
    note: 'Closed organ pipe has odd harmonics only: $f_n = \\frac{(2k-1)v}{4L}$.',
    custom: false,
  },
  {
    id: 'bf_optics',
    subject: 'Physics',
    tags: ['optics', 'diffraction', 'lenses'],
    title: 'Optics, Snell’s Law, Interference & Diffraction',
    formula: '1/f = 1/v - 1/u | n1 sin i = n2 sin r | d sin theta = n lambda',
    latex: '$$n_1\\sin\\theta_1 = n_2\\sin\\theta_2 \\qquad \\frac{1}{f} = \\frac{1}{v} - \\frac{1}{u} \\qquad M = \\frac{f_o}{f_e}$$ $$d\\sin\\theta = n\\lambda \\qquad y = \\frac{\\lambda D}{a}$$',
    note: 'Combined thin lenses in contact: $\\frac{1}{F} = \\frac{1}{f_1} + \\frac{1}{f_2}$.',
    custom: false,
  },
  {
    id: 'bf_thermal',
    subject: 'Physics',
    tags: ['thermal', 'conduction', 'thermodynamics', 'kinetic-theory'],
    title: 'Thermal Physics, Conduction & Kinetic Theory',
    formula: 'Q = mc dT | dQ/dt = -k A dT/dx | Q = dU + W | P = 1/3 rho c_rms^2',
    latex: '$$\\frac{dQ}{dt} = -kA\\frac{dT}{dx} \\qquad Q = \\Delta U + W \\qquad P = \\frac{1}{3}\\rho\\langle c^2\\rangle$$',
    note: 'Isothermal work $W = nRT\\ln(V_2/V_1)$; adiabatic $PV^\\gamma = \\text{const}$.',
    custom: false,
  },
  {
    id: 'bf_gravitation',
    subject: 'Physics',
    tags: ['fields', 'gravity', 'orbits'],
    title: 'Gravitational Fields & Satellite Orbits',
    formula: 'F = G M m / r^2 | v_esc = sqrt(2GM/R) | T^2 = 4pi^2 r^3 / GM',
    latex: '$$F = \\frac{GMm}{r^2} \\qquad V_g = -\\frac{GM}{r} \\qquad v_{\\text{esc}} = \\sqrt{\\frac{2GM}{R}} \\qquad T^2 = \\frac{4\\pi^2}{GM}r^3$$',
    note: 'Total satellite energy $E = -\\frac{GMm}{2r}$.',
    custom: false,
  },
  {
    id: 'bf_electrostatics',
    subject: 'Physics',
    tags: ['electrostatics', 'capacitors', 'fields', 'gauss'],
    title: 'Electrostatics, Gauss’ Law & Capacitors',
    formula: 'F = q1 q2 / (4 pi eps0 r^2) | Phi = Q/eps0 | C = eps A/d | U = 1/2 C V^2',
    latex: '$$F = \\frac{q_1 q_2}{4\\pi\\varepsilon_0 r^2} \\qquad \\Phi_E = \\frac{Q_{\\text{enc}}}{\\varepsilon_0} \\qquad U = \\tfrac{1}{2}CV^2 = \\frac{Q^2}{2C}$$',
    equationKey: 'capacitor_energy',
    note: 'RC time constant $\\tau = RC$; discharging $Q = Q_0 e^{-t/(RC)}$.',
    custom: false,
  },
  {
    id: 'bf_circuits',
    subject: 'Physics',
    tags: ['electricity', 'kirchhoff', 'power'],
    title: 'Current Electricity, Potentiometer & EMF',
    formula: 'E = I(R + r) | P = VI = I^2 R | I = n A v q',
    latex: '$$E = I(R + r) \\qquad P = VI = I^2 R = \\frac{V^2}{R} \\qquad I = nAvq$$',
    equationKey: 'ohms_emf',
    note: 'Max power transfer to load when $R = r$.',
    custom: false,
  },
  {
    id: 'bf_magnetism',
    subject: 'Physics',
    tags: ['electromagnetism', 'induction', 'ac'],
    title: 'Magnetic Fields, Faraday Induction & AC',
    formula: 'F = B I L sin theta | r = mv/(qB) | e = -N dPhi/dt | Irms = I0/sqrt(2)',
    latex: '$$F = BIL\\sin\\theta \\qquad r = \\frac{mv}{qB} \\qquad \\varepsilon = -N\\frac{d\\Phi}{dt} \\qquad B = \\frac{\\mu_0 I}{2\\pi r}$$',
    note: 'Solenoid $B = \\mu_0 n I$; Transformer $V_s/V_p = N_s/N_p$.',
    custom: false,
  },
  {
    id: 'bf_electronics',
    subject: 'Physics',
    tags: ['electronics', 'opamp', 'transistor'],
    title: 'BJT Transistor, Logic Gates & Op-Amp Gains',
    formula: 'Ic = beta Ib | Av(inv) = -Rf/Rin | Av(non-inv) = 1 + Rf/R1',
    latex: '$$I_E = I_C + I_B,\\; I_C = \\beta I_B \\qquad A_{v,\\text{inv}} = -\\frac{R_f}{R_{\\text{in}}} \\qquad A_{v,\\text{non}} = 1 + \\frac{R_f}{R_1}$$',
    note: 'De Morgan: $\\overline{A\\cdot B}=\\overline{A}+\\overline{B}$, $\\overline{A+B}=\\overline{A}\\cdot\\overline{B}$.',
    custom: false,
  },
  {
    id: 'bf_modern_nuclear',
    subject: 'Physics',
    tags: ['modern', 'quantum', 'nuclear'],
    title: 'Photoelectric, de Broglie, X-Rays & Nuclear Decay',
    formula: 'hf = phi + Kmax | lambda = h/p | N = N0 e^(-lambda t)',
    latex: '$$hf = \\Phi + eV_s \\qquad \\lambda = \\frac{h}{mv} \\qquad N = N_0 e^{-\\lambda t} \\qquad t_{1/2} = \\frac{\\ln 2}{\\lambda}$$',
    note: 'Activity $A = \\lambda N$; X-ray cutoff $\\lambda_{\\min} = \\frac{hc}{eV}$.',
    custom: false,
  },
  {
    id: 'bf_ac_impedance',
    subject: 'Physics',
    tags: ['electricity', 'ac', 'resonance'],
    title: 'AC Reactance, Impedance & Resonance',
    formula: 'XL = 2 pi f L | XC = 1/(2 pi f C) | Z = sqrt(R^2 + (XL - XC)^2)',
    latex: '$$X_L = \\omega L,\\quad X_C = \\frac{1}{\\omega C} \\qquad Z = \\sqrt{R^2 + (X_L - X_C)^2} \\qquad f_0 = \\frac{1}{2\\pi\\sqrt{LC}}$$',
    note: 'Power factor $\\cos\\phi = R/Z$; true power $P = V_{\\text{rms}}I_{\\text{rms}}\\cos\\phi$.',
    custom: false,
  },

  // COMBINED MATHS — Complete Pure & Applied G.C.E. A/L Syllabus (16 cards)
  {
    id: 'bf_quad',
    subject: 'Maths',
    tags: ['pure', 'algebra', 'quadratics'],
    title: 'Quadratic Equations & Vieta Relations',
    formula: 'x = (-b +/- sqrt(b^2 - 4ac)) / (2a) | alpha+beta = -b/a',
    latex: '$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} \\qquad \\alpha + \\beta = -\\frac{b}{a},\\quad \\alpha\\beta = \\frac{c}{a}$$',
    note: 'Cubic Vieta: $\\sum\\alpha=-b/a$, $\\sum\\alpha\\beta=c/a$, $\\alpha\\beta\\gamma=-d/a$.',
    pinned: true,
    custom: false,
  },
  {
    id: 'bf_log_indices',
    subject: 'Maths',
    tags: ['pure', 'algebra', 'logarithms'],
    title: 'Logarithms, Surds & Modular Inequalities',
    formula: 'log_a(x) = ln(x)/ln(a) | |x - a| < r <=> a - r < x < a + r',
    latex: '$$\\log_b(xy) = \\log_b x + \\log_b y \\qquad \\log_a x = \\frac{\\ln x}{\\ln a} \\qquad |a+b| \\le |a|+|b|$$',
    note: 'AM–GM inequality for $a,b>0$: $\\frac{a+b}{2} \\ge \\sqrt{ab}$.',
    custom: false,
  },
  {
    id: 'bf_series_binom',
    subject: 'Maths',
    tags: ['pure', 'series', 'binomial'],
    title: 'AP, GP, Power Sums & Binomial Theorem',
    formula: 'Sn(AP) = n/2(2a+(n-1)d) | Sn(GP) = a(r^n-1)/(r-1) | sum r^2 = n(n+1)(2n+1)/6',
    latex: '$$S_n = \\frac{n}{2}[2a+(n-1)d] \\qquad S_\\infty = \\frac{a}{1-r}\\;(|r|<1)$$ $$\\sum_{r=1}^n r^2 = \\frac{n(n+1)(2n+1)}{6},\\quad \\sum_{r=1}^n r^3 = \\left[\\frac{n(n+1)}{2}\\right]^2$$',
    equationKey: 'gp_sum_n',
    note: 'General binomial term: $T_{k+1} = \\binom{n}{k}a^{n-k}b^k$.',
    custom: false,
  },
  {
    id: 'bf_perm_comb',
    subject: 'Maths',
    tags: ['pure', 'combinatorics', 'counting'],
    title: 'Permutations, Combinations & Induction',
    formula: 'nPr = n!/(n-r)! | nCr = n!/(r!(n-r)!) | nCr + nC(r-1) = (n+1)Cr',
    latex: '$$^nP_r = \\frac{n!}{(n-r)!} \\qquad \\binom{n}{r} = \\frac{n!}{r!(n-r)!} \\qquad \\binom{n}{r} + \\binom{n}{r-1} = \\binom{n+1}{r}$$',
    note: 'Circular arrangements of $n$ distinct objects: $(n-1)!$.',
    custom: false,
  },
  {
    id: 'bf_trig_ids',
    subject: 'Maths',
    tags: ['pure', 'trigonometry'],
    title: 'Trigonometric, Factor & t-Substitutions',
    formula: 'sin(A+/-B) = sinA cosB +/- cosA sinB | cos 2A = 1 - 2 sin^2 A | t = tan(x/2)',
    latex: '$$\\sin(A\\pm B) = \\sin A\\cos B \\pm \\cos A\\sin B \\qquad \\cos 2A = 2\\cos^2 A - 1 = 1 - 2\\sin^2 A$$ $$\\sin x = \\frac{2t}{1+t^2},\\quad \\cos x = \\frac{1-t^2}{1+t^2}\\quad\\left(t=\\tan\\frac{x}{2}\\right)$$',
    note: 'Sum-to-product: $\\sin C + \\sin D = 2\\sin\\frac{C+D}{2}\\cos\\frac{C-D}{2}$.',
    custom: false,
  },
  {
    id: 'bf_diff_rules',
    subject: 'Maths',
    tags: ['pure', 'calculus', 'derivatives'],
    title: 'Differentiation, Limits & Maclaurin Series',
    formula: 'd/dx(u/v) = (v u\' - u v\')/v^2 | lim(x->0) sin x/x = 1',
    latex: '$$\\frac{d}{dx}\\left(\\frac{u}{v}\\right) = \\frac{vu\' - uv\'}{v^2} \\qquad \\frac{d}{dx}(\\arctan x) = \\frac{1}{1+x^2} \\qquad \\lim_{x\\to 0}\\frac{\\sin x}{x}=1$$ $$e^x = \\sum_{n=0}^{\\infty} \\frac{x^n}{n!},\\quad \\ln(1+x)=x-\\frac{x^2}{2}+\\frac{x^3}{3}-\\cdots$$',
    note: 'Leibniz/parametric: $\\frac{dy}{dx} = \\frac{dy/dt}{dx/dt}$, $\\frac{d^2y}{dx^2}=\\frac{d}{dt}(\\frac{dy}{dx})/\\frac{dx}{dt}$.',
    custom: false,
  },
  {
    id: 'bf_calc_parts',
    subject: 'Maths',
    tags: ['pure', 'calculus', 'integration'],
    title: 'Integration Standards, By Parts & Reduction',
    formula: 'integral u dv = uv - integral v du | integral f\'/f dx = ln|f|',
    latex: '$$\\int u\\,dv = uv - \\int v\\,du \\qquad \\int \\frac{f\'(x)}{f(x)}\\,dx = \\ln|f(x)| + C$$ $$\\int \\frac{dx}{a^2 + x^2} = \\frac{1}{a}\\arctan\\!\\left(\\frac{x}{a}\\right) + C \\qquad \\int \\frac{dx}{\\sqrt{a^2-x^2}} = \\arcsin\\frac{x}{a}+C$$',
    note: 'Volume of revolution about x-axis: $V = \\pi \\int_a^b y^2\\,dx$.',
    custom: false,
  },
  {
    id: 'bf_diff_eq',
    subject: 'Maths',
    tags: ['pure', 'calculus', 'ode'],
    title: 'First-Order Differential Equations',
    formula: 'dy/dx + P(x)y = Q(x) | IF = exp(integral P dx)',
    latex: '$$\\frac{dy}{dx} + P(x)y = Q(x),\\quad \\mu(x) = e^{\\int P(x)\\,dx} \\implies \\frac{d}{dx}(\\mu y) = \\mu Q(x)$$',
    note: 'Also test for variable-separable or homogeneous $y = vx$ form first.',
    custom: false,
  },
  {
    id: 'bf_complex_matrices',
    subject: 'Maths',
    tags: ['pure', 'complex', 'matrices'],
    title: 'Complex Numbers, De Moivre & 2×2 Matrices',
    formula: '(cos theta + i sin theta)^n = cos(n theta) + i sin(n theta)',
    latex: '$$z = r(\\cos\\theta + i\\sin\\theta) = re^{i\\theta},\\quad z^n = r^n(\\cos n\\theta + i\\sin n\\theta)$$ $$A^{-1} = \\frac{1}{ad - bc}\\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix}$$',
    note: 'Locus $|z - z_1| = |z - z_2|$ is the perpendicular bisector.',
    custom: false,
  },
  {
    id: 'bf_coord_lines',
    subject: 'Maths',
    tags: ['pure', 'geometry', 'lines'],
    title: 'Straight Lines, Angle Between Lines & Distance',
    formula: 'Dist = |ax0+by0+c|/sqrt(a^2+b^2) | tan theta = |(m1-m2)/(1+m1 m2)|',
    latex: '$$d = \\frac{|ax_0+by_0+c|}{\\sqrt{a^2+b^2}} \\qquad \\tan\\theta = \\left|\\frac{m_1-m_2}{1+m_1 m_2}\\right|$$',
    note: 'Area of triangle with vertices $(x_i,y_i)$ equals $\\frac{1}{2}|\\det|$.',
    custom: false,
  },
  {
    id: 'bf_circles_conics',
    subject: 'Maths',
    tags: ['pure', 'circles', 'conics'],
    title: 'Circles, Parabola, Ellipse & Hyperbola',
    formula: 'x^2+y^2+2gx+2fy+c=0 | r=sqrt(g^2+f^2-c) | e = c/a',
    latex: '$$x^2+y^2+2gx+2fy+c=0,\\; r=\\sqrt{g^2+f^2-c}$$ $$\\frac{x^2}{a^2} + \\frac{y^2}{b^2} = 1\\; (b^2=a^2(1-e^2)) \\qquad y^2 = 4ax$$',
    note: 'Orthogonal circles condition: $2g_1 g_2 + 2f_1 f_2 = c_1 + c_2$.',
    custom: false,
  },
  {
    id: 'bf_vectors',
    subject: 'Maths',
    tags: ['pure', 'vectors', 'geometry'],
    title: 'Vectors, Dot Product & Section Formula',
    formula: 'a . b = |a||b| cos theta | r = (m b + n a)/(m + n)',
    latex: '$$\\vec{a}\\cdot\\vec{b} = |\\vec{a}||\\vec{b}|\\cos\\theta \\qquad \\vec{r} = \\frac{m\\vec{b}+n\\vec{a}}{m+n}$$',
    note: 'Projection of $\\vec{a}$ onto unit vector $\\hat{u}$ is $(\\vec{a}\\cdot\\hat{u})\\hat{u}$.',
    custom: false,
  },
  {
    id: 'bf_applied_relative',
    subject: 'Maths',
    tags: ['applied', 'kinematics', 'relative-motion'],
    title: 'Applied: Relative Velocity & Pulley Systems',
    formula: 'v_{A/B} = v_A - v_B | a = (m2 - m1)g / (m1 + m2)',
    latex: '$$\\vec{v}_{A/B} = \\vec{v}_A - \\vec{v}_B \\qquad T = \\frac{2m_1 m_2 g}{m_1 + m_2}$$',
    note: 'Closest approach when relative position is perpendicular to $\\vec{v}_{A/B}$.',
    custom: false,
  },
  {
    id: 'bf_applied_impacts',
    subject: 'Maths',
    tags: ['applied', 'impulse', 'collisions'],
    title: 'Applied: Impulse, Restitution & Smooth Impacts',
    formula: 'v2 - v1 = e(u1 - u2) | m1 u1 + m2 u2 = m1 v1 + m2 v2',
    latex: '$$v_2 - v_1 = e(u_1 - u_2) \\qquad I = m(v - u) \\qquad \\Delta E_{\\text{loss}} = \\frac{m_1 m_2(u_1-u_2)^2(1-e^2)}{2(m_1+m_2)}$$',
    note: 'Coefficient of restitution $0 \\le e \\le 1$.',
    custom: false,
  },
  {
    id: 'bf_applied_statics',
    subject: 'Maths',
    tags: ['applied', 'statics', 'friction', 'frameworks'],
    title: 'Applied: Statics, Friction, Lami & Joint Equilibrium',
    formula: 'F <= mu R | P/sin alpha = Q/sin beta = R/sin gamma',
    latex: '$$F_{\\max} = \\mu R = R\\tan\\lambda \\qquad \\frac{P}{\\sin\\alpha} = \\frac{Q}{\\sin\\beta} = \\frac{R}{\\sin\\gamma}$$',
    note: 'Angle of friction $\\lambda = \\arctan\\mu$.',
    custom: false,
  },
  {
    id: 'bf_applied_prob_stat',
    subject: 'Maths',
    tags: ['applied', 'probability', 'statistics'],
    title: 'Applied: Probability, Bayes & Variance',
    formula: 'P(A|B) = P(A n B)/P(B) | Var(X) = E[X^2] - (E[X])^2',
    latex: '$$P(A\\mid B) = \\frac{P(A\\cap B)}{P(B)} \\qquad P(A_i\\mid B) = \\frac{P(A_i)P(B\\mid A_i)}{\\sum_j P(A_j)P(B\\mid A_j)}$$ $$\\text{Var}(X) = E(X^2) - [E(X)]^2$$',
    note: 'Combined mean $\\bar{x} = \\frac{n_1\\bar{x}_1 + n_2\\bar{x}_2}{n_1+n_2}$.',
    custom: false,
  },

  // CHEMISTRY — Complete G.C.E. A/L Syllabus (15 cards)
  {
    id: 'bf_chem_atomic',
    subject: 'Chemistry',
    tags: ['atomic', 'quantum', 'spectroscopy'],
    title: 'Atomic Spectra, Quantum & Rydberg Energy',
    formula: 'E = hf = hc/lambda | 1/lambda = R_H (1/n1^2 - 1/n2^2)',
    latex: '$$E = hf = \\frac{hc}{\\lambda} \\qquad \\frac{1}{\\lambda} = R_H\\left(\\frac{1}{n_1^2} - \\frac{1}{n_2^2}\\right)$$',
    note: 'Lyman $n_1=1$ (UV), Balmer $n_1=2$ (visible); $2n^2$ e⁻ per shell.',
    custom: false,
  },
  {
    id: 'bf_chem_bonding_vsepr',
    subject: 'Chemistry',
    tags: ['bonding', 'vsepr', 'dipole'],
    title: 'Formal Charge, Bond Order & Dipole Moment',
    formula: 'FC = V - N - B/2 | mu = q * d',
    latex: '$$\\text{FC} = V - N_{\\text{nonbond}} - \\tfrac{1}{2}N_{\\text{bond}} \\qquad \\mu = q \\cdot d$$',
    note: 'VSEPR repulsion: lp–lp > lp–bp > bp–bp.',
    custom: false,
  },
  {
    id: 'bf_chem_gas',
    subject: 'Chemistry',
    tags: ['stoichiometry', 'gases'],
    title: 'Ideal Gas, Moles, Dalton & Graham Laws',
    formula: 'PV = nRT | n = m/M = cV | c1 V1 = c2 V2 | r1/r2 = sqrt(M2/M1)',
    latex: '$$PV = nRT \\qquad n = \\frac{m}{M} = cV \\qquad c_1 V_1 = c_2 V_2 \\qquad \\frac{r_1}{r_2} = \\sqrt{\\frac{M_2}{M_1}}$$',
    equationKey: 'ideal_gas',
    note: 'Real gas van der Waals: $\\left(P+\\frac{an^2}{V^2}\\right)(V-nb)=nRT$.',
    pinned: true,
    custom: false,
  },
  {
    id: 'bf_chem_stoich_yield',
    subject: 'Chemistry',
    tags: ['stoichiometry', 'titrations', 'yield'],
    title: 'Titration Molar Ratio, Yield & Atom Economy',
    formula: '(C1 V1)/n1 = (C2 V2)/n2 | %Yield = actual/theo * 100',
    latex: '$$\\frac{C_1 V_1}{\\nu_1} = \\frac{C_2 V_2}{\\nu_2} \\qquad \\%\\text{Yield} = \\frac{m_{\\text{actual}}}{m_{\\text{theo}}}\\times 100$$',
    note: 'Parts per million (w/w): $\\text{ppm} = \\frac{m_{\\text{solute}}}{m_{\\text{solution}}}\\times 10^6$.',
    custom: false,
  },
  {
    id: 'bf_chem_thermo',
    subject: 'Chemistry',
    tags: ['energetics', 'hess', 'entropy', 'born-haber'],
    title: 'Energetics, Hess’s Law & Gibbs Free Energy',
    formula: 'q = mc dT | dH = sum dH_f(prod) - sum dH_f(react) | dG = dH - T dS',
    latex: '$$q = mc\\Delta T \\qquad \\Delta G = \\Delta H - T\\Delta S = -RT\\ln K$$ $$\\Delta H_{\\text{rxn}} = \\sum E_{\\text{broken}} - \\sum E_{\\text{formed}}$$',
    equationKey: 'calorimetry_q',
    note: 'Spontaneous forward process when $\\Delta G < 0$; equilibrium at $\\Delta G = 0$.',
    custom: false,
  },
  {
    id: 'bf_chem_kinetics',
    subject: 'Chemistry',
    tags: ['kinetics', 'rates', 'arrhenius'],
    title: 'Chemical Kinetics, Half-Life & Arrhenius',
    formula: 'Rate = k[A]^m[B]^n | k = A e^(-Ea/RT) | t_1/2 = ln(2)/k',
    latex: '$$k = A e^{-E_a/(RT)} \\qquad \\ln\\!\\left(\\frac{k_2}{k_1}\\right) = \\frac{E_a}{R}\\left(\\frac{1}{T_1} - \\frac{1}{T_2}\\right)$$ $$[A]_t = [A]_0 e^{-kt}\\;(\\text{1st order}),\\quad t_{1/2} = \\frac{\\ln 2}{k}$$',
    note: 'Zero-order half-life $t_{1/2} = \\frac{[A]_0}{2k}$.',
    custom: false,
  },
  {
    id: 'bf_chem_equil',
    subject: 'Chemistry',
    tags: ['equilibrium', 'kp', 'kc'],
    title: 'Equilibrium Constants, Kp/Kc & van’t Hoff',
    formula: 'Kp = Kc (RT)^dn | Kc = [C]^c[D]^d / ([A]^a[B]^b)',
    latex: '$$K_p = K_c(RT)^{\\Delta n_{\\text{gas}}} \\qquad \\ln\\!\\left(\\frac{K_2}{K_1}\\right) = \\frac{\\Delta H^\\circ}{R}\\left(\\frac{1}{T_1}-\\frac{1}{T_2}\\right)$$',
    note: 'Only temperature changes $K_p$ and $K_c$.',
    custom: false,
  },
  {
    id: 'bf_chem_ph',
    subject: 'Chemistry',
    tags: ['acids', 'bases', 'buffer', 'hydrolysis'],
    title: 'pH, Weak Acids, Hydrolysis & Buffers',
    formula: 'pH = -log10[H+] | [H+] = sqrt(Ka C) | pH = pKa + log([A-]/[HA])',
    latex: '$$\\text{pH} = -\\log_{10}[\\text{H}^+] \\qquad [\\text{H}^+] \\approx \\sqrt{K_a C}$$ $$\\text{pH} = \\text{p}K_a + \\log_{10}\\!\\left(\\frac{[\\text{A}^-]}{[\\text{HA}]}\\right) \\qquad K_a K_b = K_w = 10^{-14}$$',
    note: 'Weak acid midpoint equivalence: $\\text{pH} = \\text{p}K_a$.',
    custom: false,
  },
  {
    id: 'bf_chem_ksp',
    subject: 'Chemistry',
    tags: ['solubility', 'ksp', 'precipitation'],
    title: 'Solubility Product & Common-Ion Effect',
    formula: 'Ksp = [M+]^a[X-]^b | s(M2X) = (Ksp/4)^(1/3)',
    latex: '$$M_a X_b(s) \\rightleftharpoons aM^{b+} + bX^{a-},\\quad K_{sp} = (as)^a(bs)^b$$',
    note: 'Precipitate forms when ionic product $Q_{sp} > K_{sp}$.',
    custom: false,
  },
  {
    id: 'bf_chem_phase_solutions',
    subject: 'Chemistry',
    tags: ['phase', 'raoult', 'henry', 'partition'],
    title: 'Raoult’s Law, Henry’s Law & Partition Coefficient',
    formula: 'P_A = x_A P_A* | K_D = C_org / C_aq',
    latex: '$$P_A = x_A P_A^\\circ,\\; P_{\\text{tot}} = x_A P_A^\\circ + x_B P_B^\\circ \\qquad K_D = \\frac{[\\text{X}]_{\\text{org}}}{[\\text{X}]_{\\text{aq}}}$$',
    note: 'Multi-step extraction leaves fraction $\\left(\\frac{V_{\\text{aq}}}{V_{\\text{aq}} + K_D V_{\\text{org}}}\\right)^n$.',
    custom: false,
  },
  {
    id: 'bf_chem_electro',
    subject: 'Chemistry',
    tags: ['electrochemistry', 'nernst', 'faraday'],
    title: 'Electrochemistry, Nernst & Faraday’s Laws',
    formula: 'E_cell = E_cathode - E_anode | m = (Q M)/(z F) | E = E0 - (0.0592/n) log Q',
    latex: '$$E^\\circ_{\\text{cell}} = E^\\circ_{\\text{cathode}} - E^\\circ_{\\text{anode}} \\qquad m = \\frac{It\\,M}{zF}$$ $$E = E^\\circ - \\frac{RT}{nF}\\ln Q \\qquad \\Delta G^\\circ = -nFE^\\circ_{\\text{cell}}$$',
    note: 'Faraday constant $F = 96485\\text{ C mol}^{-1}$; at 298 K $\\frac{2.303RT}{F}=0.0592\\text{ V}$.',
    custom: false,
  },
  {
    id: 'bf_chem_inorganic_trends',
    subject: 'Chemistry',
    tags: ['inorganic', 's-block', 'p-block', 'd-block'],
    title: 'Inorganic: s/p/d-Block Trends & Complexes',
    formula: 'Z_eff = Z - S | CN = number of coordinate bonds | Flame colors',
    latex: '$$\\text{Thermal stability: } \\text{BaCO}_3 > \\text{SrCO}_3 > \\text{CaCO}_3 > \\text{MgCO}_3$$',
    note: 'Period-3 acidic/amphoteric/basic oxides; $d$-$d$ transitions give colored complexes.',
    custom: false,
  },
  {
    id: 'bf_chem_organic_isomer',
    subject: 'Chemistry',
    tags: ['organic', 'iupac', 'isomerism', 'dou'],
    title: 'Organic: Degree of Unsaturation (DBE) & Isomers',
    formula: 'DBE = C + 1 - H/2 - X/2 + N/2',
    latex: '$$\\text{DBE} = C + 1 - \\frac{H + X - N}{2}$$',
    note: 'Benzene ring = 4 DBE; carbonyl C=O = 1 DBE; triple bond = 2 DBE.',
    custom: false,
  },
  {
    id: 'bf_chem_organic_mech',
    subject: 'Chemistry',
    tags: ['organic', 'mechanisms', 'reactions'],
    title: 'Organic: Core Reaction Mechanisms & Tests',
    formula: 'SN1/SN2 | E1/E2 | Electrophilic Addn & Subn | Lucas / Tollens / Iodoform',
    latex: '$$\\text{SN2: } r=k[\\text{RX}][\\text{Nu}^-]\\;(\\text{inversion}) \\qquad \\text{SN1: } r=k[\\text{RX}]\\;(3^\\circ > 2^\\circ > 1^\\circ)$$',
    note: 'Aldol, Grignard ($\\text{R-MgX}$), Diazonium ($0\\text{–}5^\\circ\\text{C}$), and Esterification.',
    custom: false,
  },
  {
    id: 'bf_chem_env_green',
    subject: 'Chemistry',
    tags: ['industrial', 'environment', 'green-chemistry'],
    title: 'Environmental & Industrial Chemistry (Haber / Contact)',
    formula: 'N2 + 3H2 <-> 2NH3 (450C, 200atm, Fe) | 2SO2 + O2 <-> 2SO3 (V2O5)',
    latex: '$$\\text{BOD}_5 = \\text{DO}_0 - \\text{DO}_5 \\qquad \\%\\text{Atom Economy} = \\frac{M_{\\text{desired}}}{\\sum M_{\\text{reactants}}}\\times 100$$',
    note: 'Ozone cycle, acid rain ($\\text{SO}_x/\\text{NO}_x$), and eutrophication.',
    custom: false,
  },
];

type SheetSubTab = 'sheet' | 'solver' | 'dimensions' | 'packer';

const FormulaSheetPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const canonicalOptions = useMemo(
    () => getCanonicalSubjectOptions(ctx.db, ctx.plan, true),
    [ctx.db, ctx.plan]
  );
  const [subTab, setSubTab] = useState<SheetSubTab>('sheet');
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState(() => canonicalOptions[0] || 'Physics');
  const [tagInput, setTagInput] = useState('');
  const [formula, setFormula] = useState('');
  const [note, setNote] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const isReduced = ctx.animations === 'reduced';
  const springTransition = getSpringForLevel(ctx.animations);

  // Symbolic Rearranger + Unit Calculator state
  const [eqKey, setEqKey] = useState<string>(SYMBOLIC_EQUATIONS[0].key);
  const activeEq = useMemo(
    () => SYMBOLIC_EQUATIONS.find((e) => e.key === eqKey) || SYMBOLIC_EQUATIONS[0],
    [eqKey]
  );
  const [solveTarget, setSolveTarget] = useState<string>(SYMBOLIC_EQUATIONS[0].variables[0].symbol);
  const [inputVals, setInputVals] = useState<Record<string, string>>({
    v: '20',
    u: '0',
    a: '9.8',
    s: '20',
    P: '101325',
    V: '0.024',
    n: '1',
    T: '298',
    E: '12',
    I: '2',
    R: '5',
    r: '1',
    L: '1',
    g: '9.81',
  });
  const [selectedUnits, setSelectedUnits] = useState<Record<string, string>>({});
  const [sigFigs, setSigFigs] = useState(3);

  // Dimensional Analysis Checker state
  const [dimInput, setDimInput] = useState('v^2 = u^2 + 2*a*s');
  const dimResult = useMemo(() => checkDimensionalConsistency(dimInput), [dimInput]);

  const customCards = ctx.db.formulaCards || [];
  const allCards = useMemo(() => {
    const customIds = new Set(customCards.map((c) => c.id));
    const merged = [...customCards, ...BUILTIN_FORMULAS.filter((b) => !customIds.has(b.id))];
    return merged.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [customCards]);

  const subjects = useMemo(() => {
    const set = new Set<string>(['All', ...canonicalOptions.filter((s) => s !== 'General')]);
    allCards.forEach((c) => set.add(canonicalizeSubjectName(c.subject, ctx.db)));
    return Array.from(set);
  }, [allCards, canonicalOptions, ctx.db]);

  const visibleCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allCards.filter((c) => {
      if (subjectFilter !== 'All' && canonicalizeSubjectName(c.subject, ctx.db) !== subjectFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.formula.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        (c.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [allCards, query, subjectFilter, ctx.db]);

  const pinnedCards = useMemo(() => allCards.filter((c) => c.pinned), [allCards]);
  const packedCheat = useMemo(() => packCheatSheet2D(pinnedCards), [pinnedCards]);

  const solvedAlgebra = useMemo(
    () => activeEq.solveFor(solveTarget),
    [activeEq, solveTarget]
  );

  const numericSolution = useMemo(() => {
    const knownSi: Record<string, number> = {};
    for (const v of activeEq.variables) {
      if (v.symbol === solveTarget) continue;
      const raw = Number(inputVals[v.symbol]);
      if (!Number.isFinite(raw)) return null;
      const unitLabel = selectedUnits[v.symbol] || v.defaultUnit;
      const unitObj = v.units.find((u) => u.label === unitLabel) || v.units[0];
      knownSi[v.symbol] = unitObj.toSi(raw);
    }
    const siRes = activeEq.evaluateFor(solveTarget, knownSi);
    if (siRes === null || !Number.isFinite(siRes)) return null;
    const targetVar = activeEq.variables.find((v) => v.symbol === solveTarget);
    if (!targetVar) return null;
    const outUnitLabel = selectedUnits[solveTarget] || targetVar.defaultUnit;
    const outUnit = targetVar.units.find((u) => u.label === outUnitLabel) || targetVar.units[0];
    return {
      formatted: formatSigFigs(outUnit.fromSi(siRes), sigFigs),
      unitLabel: outUnit.label,
      dimLatex: formatDimVec(targetVar.dim),
    };
  }, [activeEq, solveTarget, inputVals, selectedUnits, sigFigs]);

  const togglePin = (card: FormulaCard) => {
    ctx.mutateDb((draft) => practice.toggleFormulaPin(draft, { card }));
  };

  const addFormula = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !formula.trim()) return;
    const raw = formula.trim();
    const latex = raw.includes('$') ? raw : `$$${raw}$$`;
    const tags = tagInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 6);
    const item: FormulaCard = {
      id: `fc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      subject: canonicalizeSubjectName(subject, ctx.db),
      tags: tags.length > 0 ? tags : undefined,
      title: title.trim(),
      formula: raw,
      latex,
      note: note.trim() || undefined,
      pinned: true,
      custom: true,
      updatedAt: Date.now(),
    };
    ctx.mutateDb((draft) => practice.addFormulaCard(draft, { card: item }));
    setTitle('');
    setFormula('');
    setNote('');
    setTagInput('');
    setShowAdd(false);
    ctx.showToast(isSi ? `සූත්‍රය ස්ථිර කරන ලදී: ${item.title}` : `Pinned formula: ${item.title}`);
  };

  const openEquationInSolver = (key: string) => {
    const eq = SYMBOLIC_EQUATIONS.find((x) => x.key === key);
    if (!eq) return;
    setEqKey(eq.key);
    setSolveTarget(eq.variables[0].symbol);
    setSubTab('solver');
  };

  return (
    <div className="space-y-4">
      {/* Compact Header & Sub-Mode Strip */}
      <section className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="row-between">
          <div className="section-heading">
            <BookOpen className="accent-text h-4 w-4 shrink-0" />
            <span>{t('formula.title')}</span>
          </div>
          <div className="glass-subtle inline-flex flex-wrap items-center gap-1 rounded-xl p-1 text-xs">
            {(
              [
                ['sheet', isSi ? 'පත්‍රිකාව' : 'Sheet', BookOpen],
                ['solver', isSi ? 'විසඳුම' : 'Rearrange & Solve', Calculator],
                ['dimensions', isSi ? 'මාන විශ්ලේෂණය' : 'Dimensions', Scale],
                ['packer', isSi ? 'එක් පිටු මුද්‍රණය' : '1-Page Print', Printer],
              ] as Array<[SheetSubTab, string, React.ComponentType<{ className?: string }>]>
            ).map(([k, label, Icon]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSubTab(k)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap ${
                  subTab === k
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-b-2 border-[var(--accent-primary)]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {subTab === 'sheet' && (
        <>
          <section className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="row-between">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={isSi ? 'සූත්‍ර සොයන්න...' : 'Search formulas...'}
                  className="w-full rounded-xl border border-slate-300/70 bg-white/80 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
              </div>
              <div className="glass-subtle inline-flex flex-wrap items-center gap-1 rounded-xl p-1">
                {subjects.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSubjectFilter(sub)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      subjectFilter === sub
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)]'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {sub === 'All' ? t('common.all') : getSubjectLabelI18n(sub, lang, sub)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowAdd((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                  showAdd ? 'glass-subtle text-slate-800 dark:text-slate-100' : 'accent-btn'
                }`}
              >
                {showAdd ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {showAdd ? t('common.close') : t('common.add')}
              </button>
            </div>

            <AnimatePresence initial={false}>
              {showAdd && (
                <motion.form
                  initial={isReduced ? false : { opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={isReduced ? undefined : { opacity: 0, y: -6 }}
                  transition={springTransition}
                  onSubmit={addFormula}
                  className="glass-subtle rounded-xl p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {isSi ? 'නව සූත්‍ර කාඩ්පත' : 'New Formula Card'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAdd(false)}
                      title={t('common.close')}
                      className="rounded-lg p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      type="text"
                      placeholder={t('common.title')}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                      className="sm:col-span-2 rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                    />
                    <AppSelect
                      value={subject}
                      onValueChange={setSubject}
                      ariaLabel={t('common.subject')}
                      className="w-full"
                      options={canonicalOptions.map((opt) => ({
                        value: opt,
                        label: getSubjectLabelI18n(opt, lang, opt),
                      }))}
                    />
                    <input
                      type="text"
                      placeholder={isSi ? 'ටැග් (කොමාවෙන් වෙන් කරන්න)' : '#tags (comma separated)'}
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      className="rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder={isSi ? 'සමීකරණය හෝ ගණිත සූත්‍රය' : 'LaTeX or equation (e.g. A = \\varepsilon c l)'}
                    value={formula}
                    onChange={(e) => setFormula(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                  <div className="row-wrap">
                    <input
                      type="text"
                      placeholder={isSi ? 'ඒකක සටහන (ගණිත සූත්‍ර සහිතව)' : 'Unit note (supports $KaTeX$)'}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                    />
                    <button type="submit" className="accent-btn rounded-lg px-4 py-1.5 text-xs font-semibold">
                      {t('common.save')}
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </section>

          <div className="columns-1 gap-3 space-y-3 md:columns-2">
            {visibleCards.map((card) => (
              <div
                key={card.id}
                className={`glass-panel break-inside-avoid rounded-2xl p-4 space-y-2 ${
                  card.pinned ? 'bg-[var(--accent-soft)]/25' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {getSubjectLabelI18n(card.subject, lang, card.subject)}
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {card.title}
                    </h4>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {card.equationKey && (
                      <button
                        type="button"
                        title={isSi ? 'විසඳුම වෙත යන්න' : 'Rearrange & Solve'}
                        onClick={() => openEquationInSolver(card.equationKey!)}
                        className="glass-subtle rounded-lg p-1.5 accent-text hover:brightness-110"
                      >
                        <Calculator className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      title={t('common.copy')}
                      onClick={() => {
                        void navigator.clipboard?.writeText(card.formula);
                        ctx.showToast(isSi ? `පිටපත් විය: ${card.title}` : `Copied: ${card.title}`);
                      }}
                      className="glass-subtle rounded-lg p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title={card.pinned ? (isSi ? 'ස්ථිර බව ඉවත් කරන්න' : 'Unpin') : (isSi ? 'ස්ථිර කරන්න' : 'Pin')}
                      onClick={() => togglePin(card)}
                      className={`rounded-lg p-1.5 ${
                        card.pinned
                          ? 'accent-text bg-[var(--accent-soft)]'
                          : 'glass-subtle text-slate-400'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    {card.custom && (
                      <button
                        type="button"
                        title={t('common.delete')}
                        onClick={() =>
                          ctx.mutateDb((draft) => practice.deleteFormulaCard(draft, { cardId: card.id }))
                        }
                        className="glass-subtle rounded-lg p-1.5 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="glass-subtle learnos-scroll overflow-x-auto rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100">
                  <MathText text={card.latex || `$$${card.formula}$$`} />
                </div>
                {(card.note || (card.tags && card.tags.length > 0)) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{card.note && <MathText text={card.note} />}</span>
                    {card.tags && card.tags.length > 0 && (
                      <span className="font-mono text-[10px]">
                        {card.tags.map((t) => `#${t}`).join(' ')}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {subTab === 'solver' && (
        <section className="glass-panel panel-card">
          <div className="row-wrap">
            {SYMBOLIC_EQUATIONS.map((eq) => (
              <button
                key={eq.key}
                type="button"
                onClick={() => {
                  setEqKey(eq.key);
                  setSolveTarget(eq.variables[0].symbol);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeEq.key === eq.key
                    ? 'accent-btn'
                    : 'glass-subtle text-slate-700 dark:text-slate-200'
                }`}
              >
                {eq.title}
              </button>
            ))}
          </div>

          <div className="glass-subtle rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-base text-slate-900 dark:text-white">
              <MathText text={`$$${activeEq.latex}$$`} />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                {isSi ? 'විසඳන්න:' : 'Solve for:'}
              </span>
              {activeEq.variables.map((v) => (
                <button
                  key={v.symbol}
                  type="button"
                  onClick={() => setSolveTarget(v.symbol)}
                  className={`rounded-lg px-2.5 py-1 font-semibold ${
                    solveTarget === v.symbol
                      ? 'accent-btn'
                      : 'glass-panel text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <MathText text={`$${v.latex}$`} />
                </button>
              ))}
            </div>
          </div>

          {/* Algebraic Steps in KaTeX */}
          <div className="glass-subtle rounded-xl p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isSi ? 'වීජීය ප්‍රතිසංවිධානය' : 'Algebraic Rearrangement'}
            </div>
            <div className="space-y-1 text-sm text-slate-900 dark:text-white">
              {solvedAlgebra.stepsLatex.map((st, idx) => (
                <div key={idx}>
                  <MathText text={`$$${st}$$`} />
                </div>
              ))}
            </div>
          </div>

          {/* Plug-in Calculator with Units & Sig Figs */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {isSi ? 'ඒකක සහිත ගණක යන්ත්‍රය' : 'Unit-Aware Calculator'}
              </span>
              <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <span>{isSi ? 'සැලකිය යුතු අංක' : 'Sig Figs'}</span>
                <AppSelect
                  value={String(sigFigs)}
                  onValueChange={(val) => setSigFigs(Number(val))}
                  ariaLabel={isSi ? 'සැලකිය යුතු අංක' : 'Sig Figs'}
                  size="xs"
                  className="font-mono"
                  options={[2, 3, 4, 5, 6].map((n) => ({
                    value: String(n),
                    label: isSi ? `${n} අංක` : `${n} sf`,
                  }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {activeEq.variables.map((v) => {
                const isTarget = v.symbol === solveTarget;
                const unitVal = selectedUnits[v.symbol] || v.defaultUnit;
                return (
                  <div
                    key={v.symbol}
                    className={`glass-subtle rounded-xl p-3 space-y-1.5 ${
                      isTarget ? 'ring-1 ring-[var(--accent-primary)]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        <MathText text={`$${v.latex}$`} /> · {v.label}
                      </span>
                      <AppSelect
                        value={unitVal}
                        onValueChange={(val) =>
                          setSelectedUnits((prev) => ({ ...prev, [v.symbol]: val }))
                        }
                        ariaLabel={`${v.label} unit`}
                        size="xs"
                        className="font-mono"
                        options={v.units.map((u) => ({
                          value: u.label,
                          label: u.label,
                        }))}
                      />
                    </div>
                    {isTarget ? (
                      <div className="rounded-lg bg-[var(--accent-soft)] px-2.5 py-1.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                        {numericSolution
                          ? `${numericSolution.formatted} ${numericSolution.unitLabel}`
                          : '—'}
                      </div>
                    ) : (
                      <input
                        type="number"
                        step="any"
                        value={inputVals[v.symbol] ?? ''}
                        onChange={(e) =>
                          setInputVals((prev) => ({ ...prev, [v.symbol]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {subTab === 'dimensions' && (
        <section className="glass-panel panel-card">
          <div className="flex flex-wrap gap-1.5 text-xs">
            {[
              'v^2 = u^2 + 2*a*s',
              'E = 0.5*m*v^2 + m*g*h',
              'F = m*v/t',
              'v = u + a*t^2',
              'P*V = n*R*Temp',
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setDimInput(sample)}
                className="glass-subtle rounded-lg px-2.5 py-1 font-mono text-[11px] text-slate-700 hover:brightness-110 dark:text-slate-200"
              >
                {sample}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={dimInput}
            onChange={(e) => setDimInput(e.target.value)}
            placeholder={
              isSi
                ? 'සමීකරණයක් ඇතුළත් කරන්න...'
                : 'Type equation using v, u, a, g, s, h, t, m, F, E, P, V, n, R, Temp, I, Volt, Res...'
            }
            className="w-full rounded-xl border border-slate-300/70 bg-white/80 px-3.5 py-2.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
          />

          <div
            className={`glass-subtle flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
              dimResult.valid ? 'border-emerald-500/40' : 'border-rose-500/40'
            }`}
          >
            <div className="flex items-center gap-2.5 text-xs">
              {dimResult.valid ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
              ) : (
                <XCircle className="h-5 w-5 text-rose-500 shrink-0" />
              )}
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">
                  {isSi
                    ? dimResult.valid
                      ? 'මාන අනුකූලයි — දෙපසම සමානයි'
                      : 'මාන නොගැළපේ හෝ සමීකරණ දෝෂයකි'
                    : dimResult.message}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span>{isSi ? 'වම් පස:' : 'LHS:'}</span>
                  <MathText text={`$${dimResult.lhsLatex}$`} />
                  <span>· {isSi ? 'දකුණු පස:' : 'RHS:'}</span>
                  <MathText text={`$${dimResult.rhsLatex}$`} />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {subTab === 'packer' && (
        <section className="glass-panel panel-card">
          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="muted-xs">
              {isSi
                ? `ස්ථිර කළ සූත්‍ර ${packedCheat.packed.length} ක් එක් පිටුවකට සැකසී ඇත`
                : `Packed ${packedCheat.packed.length} pinned cards onto 1 sheet`}
              {packedCheat.overflowCount > 0
                ? isSi
                  ? ` (${packedCheat.overflowCount} ක් මඟහැරී ඇත)`
                  : ` (${packedCheat.overflowCount} skipped)`
                : ''}
              .
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="accent-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <Printer className="h-3.5 w-3.5" />
              {t('common.print')}
            </button>
          </div>

          <div className="relative min-h-[540px] w-full overflow-hidden rounded-xl border border-slate-300/60 bg-white p-4 text-slate-900 dark:border-white/15">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 text-xs font-bold">
              <span>
                {isSi ? 'Tantra Nous — සූත්‍ර පත්‍රිකාව' : 'Tantra Nous — Packed Cheat Sheet'}
                {ctx.db.userProfile?.displayName ? ` · ${ctx.db.userProfile.displayName}` : ''}
                {ctx.db.userProfile?.targetTrackNote ? ` (${ctx.db.userProfile.targetTrackNote})` : ''}
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {isSi ? `සූත්‍ර ${packedCheat.packed.length}` : `${packedCheat.packed.length} formulas`}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {packedCheat.packed.map((box) => (
                <div
                  key={box.id}
                  className={`rounded-lg border border-slate-200 p-2.5 ${
                    box.w > 40 ? 'sm:col-span-2' : ''
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {box.subject} · {box.title}
                  </div>
                  <div className="mt-1 overflow-x-auto text-xs text-slate-900">
                    <MathText text={box.latex} />
                  </div>
                  {box.note && (
                    <div className="mt-1 text-[10px] text-slate-500">
                      <MathText text={box.note} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

export const formulaSheetToolPlugin: ToolPlugin = {
  id: 'formula_sheet',
  name: 'Formula Sheet',
  shortName: 'Formulas',
  subtitle: 'KaTeX, solver, dimensions & print',
  description:
    'KaTeX reference sheet with symbolic equation rearranger, unit calculator with sig figs, dimensional consistency checker, and 2D cheat-sheet packer.',
  category: 'reference',
  icon: BookOpen,
  defaultEnabled: false,
  getStatus: ({ db }) => {
    const pinned = (db.formulaCards || []).filter((f) => f.pinned).length;
    return {
      label: pinned > 0 ? `${pinned} pinned` : 'Ready',
      active: pinned > 0,
    };
  },
  render: (ctx) => <FormulaSheetPanel ctx={ctx} />,
};
