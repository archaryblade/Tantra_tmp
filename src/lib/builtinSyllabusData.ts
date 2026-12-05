import type { PlanConfig } from '../types.ts';
import type { RawSyllabus } from './planImport.ts';

export const BUILTIN_PLAN_TEMPLATE = ({
  "meta": {
    "title": "Study Worklog — Tantra Nous",
    "start": "2026-11-17",
    "theoryDeadline": "2026-12-31",
    "termTest": "2027-08-02",
    "examDate": "2027-08-02",
    "paperGoal": 120,
    "base": {
      "term": 22,
      "vtaper": 24,
      "al": 32
    },
    "focus": "balanced",
    "font": {
      "family": "Noto Sans Sinhala",
      "file": "NotoSansSinhalaUI-Regular.ttf"
    }
  },
  "categories": {
    "maths_theory": {
      "label": "Maths Theory (Rapid)",
      "subj": "maths"
    },
    "maths_practice": {
      "label": "Maths Past Paper",
      "subj": "maths",
      "isPaper": true
    },
    "physics_theory": {
      "label": "Physics Theory (Rapid)",
      "subj": "physics"
    },
    "physics_practice": {
      "label": "Physics Past Paper",
      "subj": "physics",
      "isPaper": true
    },
    "chem_theory": {
      "label": "Chem Theory (Rapid)",
      "subj": "chemistry"
    },
    "chem_practice": {
      "label": "Chem Past Paper",
      "subj": "chemistry",
      "isPaper": true
    },
    "special_study": {
      "label": "Special Study",
      "subj": "recall"
    },
    "vtaper": {
      "label": "Calisthenics & Strength",
      "subj": "vtaper"
    },
    "english": {
      "label": "English Book",
      "subj": "english"
    },
    "recall": {
      "label": "Spaced Recall",
      "subj": "recall"
    },
    "class_session": {
      "label": "School / Fixed Class",
      "subj": "class"
    },
    "adaptive_buffer": {
      "label": "Adaptive Break",
      "subj": "buffer"
    },
    "walk": {
      "label": "Morning Exercise / Cardio Walk",
      "subj": "vtaper"
    }
  },
  "units": [
    {
      "id": "cm01",
      "code": "Maths 01",
      "subject": "maths",
      "title": "Real Numbers & Inequalities",
      "periods": 12,
      "allocMin": 29,
      "part": "pure"
    },
    {
      "id": "cm02",
      "code": "Maths 02",
      "subject": "maths",
      "title": "Functions & Graphs",
      "periods": 15,
      "allocMin": 36,
      "part": "pure"
    },
    {
      "id": "cm03",
      "code": "Maths 03",
      "subject": "maths",
      "title": "Quadratic Functions",
      "periods": 15,
      "allocMin": 36,
      "part": "pure"
    },
    {
      "id": "cm04",
      "code": "Maths 04",
      "subject": "maths",
      "title": "Polynomials & Rational Functions",
      "periods": 15,
      "allocMin": 36,
      "part": "pure"
    },
    {
      "id": "cm05",
      "code": "Maths 05",
      "subject": "maths",
      "title": "Partial Fractions",
      "periods": 10,
      "allocMin": 24,
      "part": "pure"
    },
    {
      "id": "cm06",
      "code": "Maths 06",
      "subject": "maths",
      "title": "Indices & Logarithms",
      "periods": 12,
      "allocMin": 29,
      "part": "pure"
    },
    {
      "id": "cm07",
      "code": "Maths 07",
      "subject": "maths",
      "title": "Permutations & Combinations",
      "periods": 18,
      "allocMin": 43,
      "part": "pure"
    },
    {
      "id": "cm08",
      "code": "Maths 08",
      "subject": "maths",
      "title": "Binomial Expansion",
      "periods": 12,
      "allocMin": 29,
      "part": "pure"
    },
    {
      "id": "cm09",
      "code": "Maths 09",
      "subject": "maths",
      "title": "Mathematical Induction",
      "periods": 10,
      "allocMin": 24,
      "part": "pure"
    },
    {
      "id": "cm10",
      "code": "Maths 10",
      "subject": "maths",
      "title": "Finite & Infinite Series",
      "periods": 18,
      "allocMin": 43,
      "part": "pure"
    },
    {
      "id": "cm11",
      "code": "Maths 11",
      "subject": "maths",
      "title": "Matrices & Determinants",
      "periods": 16,
      "allocMin": 38,
      "part": "pure"
    },
    {
      "id": "cm12",
      "code": "Maths 12",
      "subject": "maths",
      "title": "Complex Numbers",
      "periods": 18,
      "allocMin": 43,
      "part": "pure"
    },
    {
      "id": "cm13",
      "code": "Maths 13",
      "subject": "maths",
      "title": "Trigonometric Identities",
      "periods": 16,
      "allocMin": 38,
      "part": "pure"
    },
    {
      "id": "cm14",
      "code": "Maths 14",
      "subject": "maths",
      "title": "Trigonometric Equations",
      "periods": 14,
      "allocMin": 34,
      "part": "pure"
    },
    {
      "id": "cm15",
      "code": "Maths 15",
      "subject": "maths",
      "title": "Sine & Cosine Rules",
      "periods": 12,
      "allocMin": 29,
      "part": "pure"
    },
    {
      "id": "cm16",
      "code": "Maths 16",
      "subject": "maths",
      "title": "Inverse Trig Functions",
      "periods": 10,
      "allocMin": 24,
      "part": "pure"
    },
    {
      "id": "cm17",
      "code": "Maths 17",
      "subject": "maths",
      "title": "Straight Line Geometry",
      "periods": 18,
      "allocMin": 43,
      "part": "pure"
    },
    {
      "id": "cm18",
      "code": "Maths 18",
      "subject": "maths",
      "title": "Pair of Straight Lines",
      "periods": 10,
      "allocMin": 24,
      "part": "pure"
    },
    {
      "id": "cm19",
      "code": "Maths 19",
      "subject": "maths",
      "title": "Circle Geometry",
      "periods": 18,
      "allocMin": 43,
      "part": "pure"
    },
    {
      "id": "cm20",
      "code": "Maths 20",
      "subject": "maths",
      "title": "Limits & Continuity",
      "periods": 14,
      "allocMin": 34,
      "part": "pure"
    },
    {
      "id": "cm21",
      "code": "Maths 21",
      "subject": "maths",
      "title": "Standard Derivatives",
      "periods": 16,
      "allocMin": 38,
      "part": "pure"
    },
    {
      "id": "cm22",
      "code": "Maths 22",
      "subject": "maths",
      "title": "Implicit & Parametric Diff.",
      "periods": 14,
      "allocMin": 34,
      "part": "pure"
    },
    {
      "id": "cm23",
      "code": "Maths 23",
      "subject": "maths",
      "title": "Tangents, Normals & Rates",
      "periods": 14,
      "allocMin": 34,
      "part": "pure"
    },
    {
      "id": "cm24",
      "code": "Maths 24",
      "subject": "maths",
      "title": "Maxima, Minima & Curves",
      "periods": 18,
      "allocMin": 43,
      "part": "pure"
    },
    {
      "id": "cm25",
      "code": "Maths 25",
      "subject": "maths",
      "title": "Indefinite Integration",
      "periods": 16,
      "allocMin": 38,
      "part": "pure"
    },
    {
      "id": "cm26",
      "code": "Maths 26",
      "subject": "maths",
      "title": "Integration by Parts/Partial",
      "periods": 16,
      "allocMin": 38,
      "part": "pure"
    },
    {
      "id": "cm27",
      "code": "Maths 27",
      "subject": "maths",
      "title": "Definite Integrals",
      "periods": 14,
      "allocMin": 34,
      "part": "pure"
    },
    {
      "id": "cm28",
      "code": "Maths 28",
      "subject": "maths",
      "title": "Area & Volume of Revolution",
      "periods": 14,
      "allocMin": 34,
      "part": "pure"
    },
    {
      "id": "cm29",
      "code": "Maths 29",
      "subject": "maths",
      "title": "Differential Equations",
      "periods": 12,
      "allocMin": 29,
      "part": "pure"
    },
    {
      "id": "cm30",
      "code": "Maths 30",
      "subject": "maths",
      "title": "Vector Algebra",
      "periods": 16,
      "allocMin": 38,
      "part": "applied"
    },
    {
      "id": "cm31",
      "code": "Maths 31",
      "subject": "maths",
      "title": "Position Vectors",
      "periods": 12,
      "allocMin": 29,
      "part": "applied"
    },
    {
      "id": "cm32",
      "code": "Maths 32",
      "subject": "maths",
      "title": "Coplanar Forces & Equilibrium",
      "periods": 14,
      "allocMin": 34,
      "part": "applied"
    },
    {
      "id": "cm33",
      "code": "Maths 33",
      "subject": "maths",
      "title": "Moments & Couples",
      "periods": 14,
      "allocMin": 34,
      "part": "applied"
    },
    {
      "id": "cm34",
      "code": "Maths 34",
      "subject": "maths",
      "title": "Rigid Body & Friction",
      "periods": 16,
      "allocMin": 38,
      "part": "applied"
    },
    {
      "id": "cm35",
      "code": "Maths 35",
      "subject": "maths",
      "title": "Jointed Rods & Frameworks",
      "periods": 10,
      "allocMin": 24,
      "part": "applied"
    },
    {
      "id": "cm36",
      "code": "Maths 36",
      "subject": "maths",
      "title": "Centre of Mass",
      "periods": 12,
      "allocMin": 29,
      "part": "applied"
    },
    {
      "id": "cm37",
      "code": "Maths 37",
      "subject": "maths",
      "title": "Rectilinear Motion",
      "periods": 12,
      "allocMin": 29,
      "part": "applied"
    },
    {
      "id": "cm38",
      "code": "Maths 38",
      "subject": "maths",
      "title": "Variable Acceleration",
      "periods": 10,
      "allocMin": 24,
      "part": "applied"
    },
    {
      "id": "cm39",
      "code": "Maths 39",
      "subject": "maths",
      "title": "Relative Velocity",
      "periods": 12,
      "allocMin": 29,
      "part": "applied"
    },
    {
      "id": "cm40",
      "code": "Maths 40",
      "subject": "maths",
      "title": "Projectiles",
      "periods": 14,
      "allocMin": 34,
      "part": "applied"
    },
    {
      "id": "cm41",
      "code": "Maths 41",
      "subject": "maths",
      "title": "Newton’s Laws & Pulleys",
      "periods": 14,
      "allocMin": 34,
      "part": "applied"
    },
    {
      "id": "cm42",
      "code": "Maths 42",
      "subject": "maths",
      "title": "Work, Power, Energy & Impulse",
      "periods": 14,
      "allocMin": 34,
      "part": "applied"
    },
    {
      "id": "cm43",
      "code": "Maths 43",
      "subject": "maths",
      "title": "Circular Motion & SHM",
      "periods": 14,
      "allocMin": 34,
      "part": "applied"
    },
    {
      "id": "cm44",
      "code": "Maths 44",
      "subject": "maths",
      "title": "Probability & Statistics",
      "periods": 14,
      "allocMin": 34,
      "part": "applied"
    },
    {
      "id": "ph01",
      "code": "Physics 01",
      "subject": "physics",
      "title": "Measurement",
      "periods": 30,
      "allocMin": 71
    },
    {
      "id": "ph02",
      "code": "Physics 02",
      "subject": "physics",
      "title": "Mechanics",
      "periods": 110,
      "allocMin": 260
    },
    {
      "id": "ph03",
      "code": "Physics 03",
      "subject": "physics",
      "title": "Oscillations & Waves",
      "periods": 100,
      "allocMin": 236
    },
    {
      "id": "ph04",
      "code": "Physics 04",
      "subject": "physics",
      "title": "Thermal Physics",
      "periods": 60,
      "allocMin": 142
    },
    {
      "id": "ph05",
      "code": "Physics 05",
      "subject": "physics",
      "title": "Gravitational Field",
      "periods": 20,
      "allocMin": 47
    },
    {
      "id": "ph06",
      "code": "Physics 06",
      "subject": "physics",
      "title": "Electrostatic Field",
      "periods": 60,
      "allocMin": 142
    },
    {
      "id": "ph07",
      "code": "Physics 07",
      "subject": "physics",
      "title": "Magnetic Field",
      "periods": 40,
      "allocMin": 94
    },
    {
      "id": "ph08",
      "code": "Physics 08",
      "subject": "physics",
      "title": "Current Electricity",
      "periods": 70,
      "allocMin": 165
    },
    {
      "id": "ph09",
      "code": "Physics 09",
      "subject": "physics",
      "title": "Electronics",
      "periods": 40,
      "allocMin": 94
    },
    {
      "id": "ph10",
      "code": "Physics 10",
      "subject": "physics",
      "title": "Mechanical Properties of Matter",
      "periods": 40,
      "allocMin": 94
    },
    {
      "id": "ph11",
      "code": "Physics 11",
      "subject": "physics",
      "title": "Matter & Radiation",
      "periods": 30,
      "allocMin": 71
    },
    {
      "id": "ch01",
      "code": "Chem 01",
      "subject": "chemistry",
      "title": "Atomic Structure",
      "periods": 35,
      "allocMin": 252
    },
    {
      "id": "ch02",
      "code": "Chem 02",
      "subject": "chemistry",
      "title": "Structure & Bonding",
      "periods": 35,
      "allocMin": 252
    },
    {
      "id": "ch03",
      "code": "Chem 03",
      "subject": "chemistry",
      "title": "Chemical Calculations",
      "periods": 37,
      "allocMin": 266
    },
    {
      "id": "ch04",
      "code": "Chem 04",
      "subject": "chemistry",
      "title": "Gaseous State of Matter",
      "periods": 32,
      "allocMin": 230
    },
    {
      "id": "ch05",
      "code": "Chem 05",
      "subject": "chemistry",
      "title": "Energetics",
      "periods": 41,
      "allocMin": 295
    },
    {
      "id": "ch06",
      "code": "Chem 06",
      "subject": "chemistry",
      "title": "s, p & d Block Elements",
      "periods": 64,
      "allocMin": 461
    },
    {
      "id": "ch07",
      "code": "Chem 07",
      "subject": "chemistry",
      "title": "Basic Concepts of Organic Chemistry",
      "periods": 17,
      "allocMin": 122
    },
    {
      "id": "ch08",
      "code": "Chem 08",
      "subject": "chemistry",
      "title": "Hydrocarbons & Halohydrocarbons",
      "periods": 46,
      "allocMin": 331
    },
    {
      "id": "ch09",
      "code": "Chem 09",
      "subject": "chemistry",
      "title": "Oxygen-Containing Organic",
      "periods": 46,
      "allocMin": 331
    },
    {
      "id": "ch10",
      "code": "Chem 10",
      "subject": "chemistry",
      "title": "Nitrogen-Containing Organic",
      "periods": 14,
      "allocMin": 101
    },
    {
      "id": "ch11",
      "code": "Chem 11",
      "subject": "chemistry",
      "title": "Chemical Kinetics",
      "periods": 41,
      "allocMin": 295
    },
    {
      "id": "ch12",
      "code": "Chem 12",
      "subject": "chemistry",
      "title": "Equilibrium",
      "periods": 94,
      "allocMin": 677
    },
    {
      "id": "ch13",
      "code": "Chem 13",
      "subject": "chemistry",
      "title": "Electrochemistry",
      "periods": 33,
      "allocMin": 238
    },
    {
      "id": "ch14",
      "code": "Chem 14",
      "subject": "chemistry",
      "title": "Industrial & Environmental Chem",
      "periods": 65,
      "allocMin": 468
    }
  ],
  "vtaper": [
    {
      "stage": 1,
      "label": "Stage 1: Upper-body strength foundation",
      "short": "Upper-body push, pull & core foundation",
      "exercises": [
        {
          "name": "Calisthenics: vertical push (shoulders)",
          "prescription": "4 sets × 8–10 reps · slow 4-second lowering · 2 min rest",
          "cue": "Full range of motion; keep elbows tucked and core braced."
        },
        {
          "name": "Calisthenics: horizontal push (chest & triceps)",
          "prescription": "4 sets × 10 reps · 2-second pause at the bottom",
          "cue": "Move to a harder variation once every rep feels easy."
        },
        {
          "name": "Calisthenics: horizontal pull (back)",
          "prescription": "4 sets × 10 reps · 2-second squeeze at the top",
          "cue": "Lead with the elbows and keep the torso still."
        },
        {
          "name": "Core control (static holds & slow reps)",
          "prescription": "3 sets × 45–60s hold + slow controlled reps",
          "cue": "Keep the pelvis tucked and the ribs down."
        }
      ]
    },
    {
      "stage": 2,
      "label": "Stage 2: Progressive overload & volume",
      "short": "Progressive overload: push, pull & core",
      "exercises": [
        {
          "name": "Calisthenics: vertical push (shoulders)",
          "prescription": "5 sets × 8–10 reps · slow 4-second lowering · 2 min rest",
          "cue": "Full range of motion; keep elbows tucked and core braced."
        },
        {
          "name": "Calisthenics: horizontal push (chest & triceps)",
          "prescription": "5 sets × 12 reps · 2-second pause at the bottom",
          "cue": "Move to a harder variation once every rep feels easy."
        },
        {
          "name": "Calisthenics: horizontal pull (back)",
          "prescription": "5 sets × 12 reps · 2-second squeeze at the top",
          "cue": "Lead with the elbows and keep the torso still."
        },
        {
          "name": "Core control (static holds & slow reps)",
          "prescription": "4 sets × 45–60s hold + slow controlled reps",
          "cue": "Keep the pelvis tucked and the ribs down."
        }
      ]
    },
    {
      "stage": 3,
      "label": "Stage 3: Peak volume & intensity techniques",
      "short": "High-volume push, pull & core with drop sets",
      "exercises": [
        {
          "name": "Calisthenics: vertical push (shoulders)",
          "prescription": "5 sets × 8–10 reps · slow 4-second lowering · 2 min rest",
          "cue": "Full range of motion; keep elbows tucked and core braced."
        },
        {
          "name": "Calisthenics: horizontal push (chest & triceps)",
          "prescription": "5 sets × 12 reps · 2-second pause at the bottom",
          "cue": "Move to a harder variation once every rep feels easy."
        },
        {
          "name": "Calisthenics: horizontal pull (back)",
          "prescription": "5 sets × 12 reps · 2-second squeeze at the top",
          "cue": "Lead with the elbows and keep the torso still."
        },
        {
          "name": "Core control (static holds & slow reps)",
          "prescription": "4 sets × 45–60s hold + slow controlled reps",
          "cue": "Keep the pelvis tucked and the ribs down."
        }
      ]
    },
    {
      "stage": 4,
      "label": "Stage 4: Consolidation & conditioning",
      "short": "Consolidation: full-range push, pull & core",
      "exercises": [
        {
          "name": "Calisthenics: vertical push (shoulders)",
          "prescription": "5 sets × 8–10 reps · slow 4-second lowering · 2 min rest",
          "cue": "Full range of motion; keep elbows tucked and core braced."
        },
        {
          "name": "Calisthenics: horizontal push (chest & triceps)",
          "prescription": "5 sets × 15 reps · 2-second pause at the bottom",
          "cue": "Move to a harder variation once every rep feels easy."
        },
        {
          "name": "Calisthenics: horizontal pull (back)",
          "prescription": "5 sets × 15 reps · 2-second squeeze at the top",
          "cue": "Lead with the elbows and keep the torso still."
        },
        {
          "name": "Core control (static holds & slow reps)",
          "prescription": "4 sets × 45–60s hold + slow controlled reps",
          "cue": "Keep the pelvis tucked and the ribs down."
        }
      ]
    }
  ],
  "week": {
    "class": {
      "0": [
        {
          "time": "04:30 AM – 05:00 AM",
          "cat": "walk",
          "title": "Wake Up & Morning Exercise (30 min)"
        },
        {
          "time": "05:30 AM – 04:30 PM",
          "cat": "class_session",
          "title": "[FIXED CLASS] Sunday Combined Maths Class"
        },
        {
          "time": "05:15 PM – 06:05 PM",
          "cat": "vtaper",
          "title": "Calisthenics Stage {vt.stage}: {vt.short}"
        },
        {
          "time": "06:30 PM – 08:30 PM",
          "cat": "maths_practice",
          "title": "Timed Combined Maths Past Paper ({paper})"
        },
        {
          "time": "08:40 PM – 09:20 PM",
          "cat": "recall",
          "title": "Spaced Recall: Mistake Log & Formula Audit"
        }
      ],
      "1": [
        {
          "time": "04:15 AM – 04:45 AM",
          "cat": "walk",
          "title": "Wake Up & Morning Exercise (30 min)"
        },
        {
          "time": "05:00 AM – 03:00 PM",
          "cat": "class_session",
          "title": "[SCHOOL] School Day — depart 5:00 AM · home 3:00 PM"
        },
        {
          "time": "03:30 PM – 05:00 PM",
          "cat": "maths_theory",
          "title": "Rapid Theory Sweep: {m.title}",
          "unit": "m"
        },
        {
          "time": "05:15 PM – 06:45 PM",
          "cat": "physics_theory",
          "title": "Rapid Theory Sweep: {p.title}",
          "unit": "p"
        },
        {
          "time": "07:00 PM – 07:50 PM",
          "cat": "vtaper",
          "title": "Calisthenics Stage {vt.stage}: {vt.short}"
        },
        {
          "time": "08:00 PM – 10:30 PM",
          "cat": "class_session",
          "title": "[FIXED CLASS] Monday Chemistry Class"
        }
      ],
      "2": [
        {
          "time": "04:15 AM – 04:45 AM",
          "cat": "walk",
          "title": "Wake Up & Morning Exercise (30 min)"
        },
        {
          "time": "05:00 AM – 03:00 PM",
          "cat": "class_session",
          "title": "[SCHOOL] School Day — depart 5:00 AM · home 3:00 PM"
        },
        {
          "time": "03:30 PM – 05:00 PM",
          "cat": "chem_theory",
          "title": "Rapid Theory Sweep: {c.title}",
          "unit": "c"
        },
        {
          "time": "05:15 PM – 06:45 PM",
          "cat": "maths_theory",
          "title": "Rapid Theory Sweep: {m.title}",
          "unit": "m"
        },
        {
          "time": "07:00 PM – 07:50 PM",
          "cat": "vtaper",
          "title": "Calisthenics Stage {vt.stage}: {vt.short}"
        },
        {
          "time": "08:00 PM – 09:00 PM",
          "cat": "physics_theory",
          "title": "Rapid Theory Sweep: {p.title}",
          "unit": "p"
        }
      ],
      "3": [
        {
          "time": "04:15 AM – 04:45 AM",
          "cat": "walk",
          "title": "Wake Up & Morning Exercise (30 min)"
        },
        {
          "time": "05:00 AM – 03:00 PM",
          "cat": "class_session",
          "title": "[SCHOOL] School Day — depart 5:00 AM · home 3:00 PM"
        },
        {
          "time": "03:30 PM – 06:45 PM",
          "cat": "class_session",
          "title": "[FIXED CLASS] Wednesday Maths Paper Class"
        },
        {
          "time": "07:00 PM – 07:50 PM",
          "cat": "vtaper",
          "title": "Calisthenics Stage {vt.stage}: {vt.short}"
        },
        {
          "time": "08:00 PM – 09:00 PM",
          "cat": "chem_theory",
          "title": "Rapid Theory Sweep: {c.title}",
          "unit": "c"
        }
      ],
      "4": [
        {
          "time": "04:15 AM – 04:45 AM",
          "cat": "walk",
          "title": "Wake Up & Morning Exercise (30 min)"
        },
        {
          "time": "05:00 AM – 03:00 PM",
          "cat": "class_session",
          "title": "[SCHOOL] School Day — depart 5:00 AM · home 3:00 PM"
        },
        {
          "time": "03:15 PM – 03:55 PM",
          "cat": "recall",
          "title": "Spaced Recall: Mistake Log & Formula Audit"
        },
        {
          "time": "04:00 PM – 09:00 PM",
          "cat": "class_session",
          "title": "[FIXED CLASS] Thursday Chemistry Class"
        }
      ],
      "5": [
        {
          "time": "04:15 AM – 04:45 AM",
          "cat": "walk",
          "title": "Wake Up & Morning Exercise (30 min)"
        },
        {
          "time": "05:00 AM – 03:00 PM",
          "cat": "class_session",
          "title": "[SCHOOL] School Day — depart 5:00 AM · home 3:00 PM"
        },
        {
          "time": "03:30 PM – 05:00 PM",
          "cat": "physics_theory",
          "title": "Rapid Theory Sweep: {p.title}",
          "unit": "p"
        },
        {
          "time": "05:15 PM – 06:05 PM",
          "cat": "vtaper",
          "title": "Calisthenics Stage {vt.stage}: {vt.short}"
        },
        {
          "time": "06:30 PM – 09:00 PM",
          "cat": "class_session",
          "title": "[FIXED CLASS] Friday Maths Class"
        }
      ],
      "6": [
        {
          "time": "05:45 AM – 06:15 AM",
          "cat": "walk",
          "title": "Morning Cardio & Mobility (30 min)"
        },
        {
          "time": "06:30 AM – 08:30 AM",
          "cat": "maths_theory",
          "title": "Rapid Theory Sweep: {m.title}",
          "unit": "m"
        },
        {
          "time": "08:45 AM – 10:30 AM",
          "cat": "chem_theory",
          "title": "Rapid Theory Sweep: {c.title}",
          "unit": "c"
        },
        {
          "time": "12:20 PM – 12:50 PM",
          "cat": "recall",
          "title": "Spaced Recall: Mistake Log & Formula Audit"
        },
        {
          "time": "01:00 PM – 04:00 PM",
          "cat": "class_session",
          "title": "[FIXED CLASS] Saturday Physics Class"
        },
        {
          "time": "04:15 PM – 05:05 PM",
          "cat": "vtaper",
          "title": "Calisthenics Stage {vt.stage}: {vt.short}"
        },
        {
          "time": "05:20 PM – 07:50 PM",
          "cat": "maths_practice",
          "title": "Timed Combined Maths Past Paper ({paper})"
        },
        {
          "time": "08:05 PM – 11:05 PM",
          "cat": "physics_practice",
          "title": "Physics Essay Paper ({p.title})",
          "unit": "p"
        }
      ]
    },
    "home": [
      {
        "time": "05:45 AM – 06:15 AM",
        "cat": "walk",
        "title": "Morning Cardio & Mobility (30 min)"
      },
      {
        "time": "06:30 AM – 08:00 AM",
        "cat": "maths_theory",
        "title": "Rapid Theory Sweep: {m.title}",
        "unit": "m"
      },
      {
        "time": "08:15 AM – 09:45 AM",
        "cat": "chem_theory",
        "title": "Rapid Theory Sweep: {c.title}",
        "unit": "c"
      },
      {
        "time": "10:00 AM – 11:30 AM",
        "cat": "physics_theory",
        "title": "Rapid Theory Sweep: {p.title}",
        "unit": "p"
      },
      {
        "time": "11:45 AM – 12:15 PM",
        "cat": "recall",
        "title": "Spaced Recall: Mistake Log & Formula Audit"
      },
      {
        "time": "01:30 PM – 04:00 PM",
        "cat": "maths_practice",
        "title": "Timed Combined Maths Full Past Paper ({paper})"
      },
      {
        "time": "04:15 PM – 05:05 PM",
        "cat": "vtaper",
        "title": "Calisthenics Stage {vt.stage}: {vt.short}"
      },
      {
        "time": "05:20 PM – 07:50 PM",
        "cat": "physics_practice",
        "title": "Timed Physics Full Past Paper ({paper})"
      },
      {
        "time": "08:05 PM – 10:05 PM",
        "cat": "chem_practice",
        "title": "Timed Chemistry Full Past Paper ({paper})"
      }
    ],
    "homeDays": {
      "0": [
        {
          "time": "04:30 AM – 05:00 AM",
          "cat": "walk",
          "title": "Wake Up & Morning Exercise (30 min)"
        },
        {
          "time": "05:30 AM – 04:30 PM",
          "cat": "class_session",
          "title": "[FIXED CLASS] Sunday Combined Maths Class"
        },
        {
          "time": "05:15 PM – 06:05 PM",
          "cat": "vtaper",
          "title": "Calisthenics Stage {vt.stage}: {vt.short}"
        },
        {
          "time": "06:30 PM – 08:30 PM",
          "cat": "maths_practice",
          "title": "Timed Combined Maths Past Paper ({paper})"
        },
        {
          "time": "08:40 PM – 09:20 PM",
          "cat": "recall",
          "title": "Spaced Recall: Mistake Log & Formula Audit"
        }
      ],
      "6": [
        {
          "time": "05:45 AM – 06:15 AM",
          "cat": "walk",
          "title": "Morning Cardio & Mobility (30 min)"
        },
        {
          "time": "06:30 AM – 08:30 AM",
          "cat": "maths_theory",
          "title": "Rapid Theory Sweep: {m.title}",
          "unit": "m"
        },
        {
          "time": "08:45 AM – 10:30 AM",
          "cat": "chem_theory",
          "title": "Rapid Theory Sweep: {c.title}",
          "unit": "c"
        },
        {
          "time": "12:20 PM – 12:50 PM",
          "cat": "recall",
          "title": "Spaced Recall: Mistake Log & Formula Audit"
        },
        {
          "time": "01:00 PM – 04:00 PM",
          "cat": "class_session",
          "title": "[FIXED CLASS] Saturday Physics Class"
        },
        {
          "time": "04:15 PM – 05:05 PM",
          "cat": "vtaper",
          "title": "Calisthenics Stage {vt.stage}: {vt.short}"
        },
        {
          "time": "05:20 PM – 07:50 PM",
          "cat": "maths_practice",
          "title": "Timed Combined Maths Past Paper ({paper})"
        },
        {
          "time": "08:05 PM – 11:05 PM",
          "cat": "physics_practice",
          "title": "Physics Essay Paper ({p.title})",
          "unit": "p"
        }
      ]
    }
  },
  "special": {
    "2027-08-02": {
      "class": [
        {
          "time": "08:00 AM – 01:00 PM",
          "cat": "maths_practice",
          "title": "G.C.E. A/L FINAL EXAMINATION",
          "pin": true
        }
      ],
      "home": [
        {
          "time": "08:00 AM – 01:00 PM",
          "cat": "maths_practice",
          "title": "G.C.E. A/L FINAL EXAMINATION",
          "pin": true
        }
      ]
    }
  },
  "scheduler": {
    "cutoff": 1560,
    "buffer": 5,
    "modeBreaks": {
      "hard": 5,
      "normal": 15,
      "light": 25
    },
    "presence": 60,
    "cats": {
      "walk": {
        "rigid": true,
        "window": [
          300,
          540
        ],
        "softWindow": true,
        "latePenalty": 0.4
      },
      "vtaper": {
        "rigid": true
      },
      "maths_theory": {
        "minFrac": 0.6
      },
      "physics_theory": {
        "minFrac": 0.6
      },
      "chem_theory": {
        "minFrac": 0.6
      },
      "maths_practice": {
        "minFrac": 0.85
      },
      "physics_practice": {
        "minFrac": 0.85
      },
      "chem_practice": {
        "minFrac": 0.85
      },
      "special_study": {
        "minFrac": 0.5
      },
      "english": {
        "minFrac": 0.5
      },
      "recall": {
        "minFrac": 0.5
      },
      "adaptive_buffer": {
        "minFrac": 0.5
      }
    },
    "tradeCost": 1500
  }
}) as unknown as Partial<PlanConfig>;

export const BUILTIN_SYLLABUS_LATEST_RAW = ({
  "meta": {
    "source": "NIE Sri Lanka G.C.E. A/L syllabi (Physics 2017, Chemistry 2017, Combined Mathematics)",
    "note": "unit = syllabus unit; level = competency level (a lesson); periods = teaching periods; topics = syllabus contents"
  },
  "physics": {
    "units": [
      {
        "id": "ph01",
        "title": "Measurement",
        "periods": 30,
        "levels": [
          {
            "level": "1.1",
            "lesson": "Inquires the scope of physics and how to use the scientific methodology for explorations.",
            "periods": 2,
            "topics": [
              "Introduction to physics",
              "Explaining simply the subject area of physics and how it relates to daily life and nature",
              "How physics contributed to the development of society",
              "Basic concepts in scientific methodology"
            ]
          },
          {
            "level": "1.2",
            "lesson": "Use units appropriately in scientific work and daily pursuits.",
            "periods": 4,
            "topics": [
              "Physical quantities and units",
              "Fundamental physical quantities",
              "International system of units (SI units)",
              "Base units",
              "Supplementary units",
              "Derived physical quantities and derived units",
              "Physical quantities without units",
              "Multiples and submultiples of units"
            ]
          },
          {
            "level": "1.3",
            "lesson": "Investigates physical quantities using dimensions.",
            "periods": 4,
            "topics": [
              "Dimensions",
              "Dimensions of basic physical quantities used in mechanics",
              "Mass",
              "Length",
              "Time",
              "Dimensions of derived physical quantities",
              "Uses of dimensions",
              "Testing the correctness of a physical equation",
              "Finding the units of a given quantity",
              "Deriving expressions"
            ]
          },
          {
            "level": "1.4",
            "lesson": "Takes measuremen ts accurately by selecting appropriate instruments to minimize errors.",
            "periods": 12,
            "topics": [
              "Measuring instruments",
              "Principle, Least count and Range",
              "Errors of measurement",
              "Systematic Error",
              "random Error",
              "Fractional error and percentage error",
              "Laboratory measuring instruments",
              "Metre ruler",
              "Vernier calipers",
              "Micrometer screw gauge",
              "Spherometer",
              "Travelling microscope",
              "Triple beam balance/Four beam balance/ Scientific electronic balance",
              "Stop clock/stopwatch/ Digital stopwatch",
              "Digital multimeter",
              "Laboratory practical’s Using measuring instruments",
              "Vernier calipers",
              "Micrometer screw gauge",
              "Spherometer",
              "Travelling microscope"
            ]
          },
          {
            "level": "1.5",
            "lesson": "Uses vector addition and resolution appropriately.",
            "periods": 8,
            "topics": [
              "Scalars and vectors",
              "Scalar quantities",
              "Vector quantities",
              "Geometrical representation of a vector quantity",
              "Resultant vector of",
              "two vectors in the same line and parallel lines",
              "Two inclined vectors",
              "Parallelogram law",
              "Triangle method",
              "System of vectors",
              "Polygon method",
              "Resolution of vectors"
            ]
          }
        ]
      },
      {
        "id": "ph02",
        "title": "Mechanics",
        "periods": 110,
        "levels": [
          {
            "level": "2.1",
            "lesson": "Analyze one dimensional and two dimensional motion",
            "periods": 15,
            "topics": [
              "Kinematics",
              "Relative motion",
              "Motion in the same direction",
              "Motion in the opposite directions",
              "Rectilinear motion under constant acceleration",
              "Graphs of motion",
              "s-t graphs",
              "v-t graphs",
              "Equations of motion",
              "Motion in a straight line",
              "Projectile motion under gravity"
            ]
          },
          {
            "level": "2.2",
            "lesson": "Uses resultant force and moment of force to determine the centre of gravity of a body.",
            "periods": 15,
            "topics": [
              "Resultant of forces",
              "Resultant of two forces",
              "Resultant of a system of coplanar forces",
              "Moment of a force",
              "Moment of a force about a point",
              "Moment of a couple (of forces)",
              "Resultant of parallel forces and the line of action(parallel forces in the same direction)",
              "Centre of gravity of a body (using the resultant of parallel forces)",
              "Centre of gravity of regular shaped bodies",
              "Centre of gravity of regular shaped compound bodies",
              "Centre of mass",
              "Determination of weight of a body using the law of parallelogram of forces"
            ]
          },
          {
            "level": "2.3",
            "lesson": "Uses Newton's laws of motion to analyze the motion of a body.",
            "periods": 20,
            "topics": [
              "Force and motion",
              "Mass",
              "Inertial mass",
              "Gravitational mass",
              "Inertial and non – inertial frames",
              "Newton's first law of motion",
              "Momentum",
              "Newton's second law of motion",
              "Obtaining F = ma",
              "Defining the unit ‘newton’",
              "Impulse and impulsive forces",
              "Principle of conservation of linear momentum",
              "Newton's third law of motion",
              "Applications of Newton's laws",
              "Self adjusting forces",
              "Tension",
              "Thrust / compression",
              "Frictional forces",
              "Static friction",
              "Limiting friction",
              "Dynamic friction",
              "Free body force diagrams"
            ]
          },
          {
            "level": "2.4",
            "lesson": "Manipulates the conditions necessary to keep a body in equilibrium.",
            "periods": 10,
            "topics": [
              "Equilibrium",
              "Conditions for equilibrium",
              "Principle of moments",
              "Equilibrium under two forces",
              "Equilibrium of coplanar forces",
              "Three non parallel forces",
              "Three parallel forces",
              "Theorem of triangle of forces",
              "Polygon of forces",
              "States of equilibrium",
              "Stable",
              "Unstable",
              "Neutral",
              "Determination of weight of a body using the principle of moments"
            ]
          },
          {
            "level": "2.5",
            "lesson": "Consumes and transforms mechanical energy productively.",
            "periods": 15,
            "topics": [
              "Work, energy and power",
              "Work",
              "Work done by force in translational motion",
              "Mechanical energy",
              "Kinetic energy",
              "Translational kinetic energy",
              "Potential energy",
              "Gravitational potential energy",
              "Elastic potential energy",
              "Power and efficiency",
              "Principle of conservation of energy",
              "Principle of conservation of mechanical energy",
              "Work-energy principle"
            ]
          },
          {
            "level": "2.6",
            "lesson": "Investigates the concepts related to rotational motion and circular motion.",
            "periods": 15,
            "topics": [
              "Rotational motion",
              "Angular displacement",
              "Angular velocity",
              "Frequency of rotation",
              "Angular acceleration",
              "Equations of rotational motion under uniform angular acceleration",
              "Moment of inertia",
              "Thin uniform rod",
              "Thin uniform ring",
              "Uniform circular disk and cylinder",
              "Uniform sphere",
              "Angular momentum",
              "Torque",
              "Relationship between torque, moment of inertia and angular acceleration",
              "Principle of conservation of angular momentum",
              "Work done in rotational motion",
              "Rotational kinetic energy",
              "Analogy between linear motion and rotational motion",
              "Circular motion with uniform angular velocity in a horizontal plane",
              "Frequency",
              "Period",
              "Tangential velocity",
              "Centripetal acceleration",
              "Centripetal force"
            ]
          },
          {
            "level": "2.8",
            "lesson": "Uses the principles and laws related to flowing fluids in scientific work and daily pursuits.",
            "periods": 8,
            "topics": [
              "Fluid-dynamics",
              "Streamline flow and turbulent flow",
              "Equation of continuity for a steady, stream line flow",
              "Bernoulli's principle (derivation not necessary)",
              "Applications of Bernoulli's principle"
            ]
          }
        ]
      },
      {
        "id": "ph03",
        "title": "Oscillations and Waves",
        "periods": 100,
        "levels": [
          {
            "level": "3.1",
            "lesson": "Analyzes oscillations on the basis of physics.",
            "periods": 15,
            "topics": [
              "Oscillations",
              "Simple harmonic motion",
              "Physical quantities related to simple harmonic motion",
              "Amplitude",
              "Frequency",
              "Period",
              "Energy",
              "Definition of S. H. M",
              "Characteristic equation of the simple harmonic motion",
              "Simple harmonic motion as a projection of a uniform circular motion",
              "Phase",
              "Phase difference",
              "Equation of displacement (Only for oscillations starting with and )",
              "Displacement – time graph corresponding to simple harmonic motion",
              "Small oscillations of a simple pendulum",
              "Period",
              "Determination of gravitational acceleration by using simple pendulum",
              "Small oscillations of a mass suspended by a light helical spring.",
              "Period",
              "Determination of the spring constant of a light helical spring",
              "Free oscillations",
              "Damped oscillations",
              "Forced oscillations and Resonance"
            ]
          },
          {
            "level": "3.2",
            "lesson": "Investigates various types of wave – motions and their uses.",
            "periods": 8,
            "topics": [
              "Mechanical waves",
              "Transverse waves",
              "Longitudinal waves",
              "Graphical representation of a wave",
              "Physical quantities related to waves",
              "Frequency –",
              "Wavelength –",
              "Speed - v",
              "Amplitude – A",
              "Speed of waves"
            ]
          },
          {
            "level": "3.3",
            "lesson": "Investigates the uses of waves on the basis of their properties",
            "periods": 15,
            "topics": [
              "Properties of waves",
              "Reflection",
              "Rigid reflection",
              "Soft reflection",
              "Refraction",
              "Diffraction",
              "Polarization",
              "Principle of superposition of waves",
              "Interference",
              "Stationary waves",
              "Beats",
              "(derivation is not necessary)",
              "Comparison of stationary waves and progressive waves"
            ]
          },
          {
            "level": "3.4",
            "lesson": "Uses the modes of vibration of strings by manipulating variables.",
            "periods": 12,
            "topics": [
              "Stationary waves in strings",
              "Stationary waves in a stretched string",
              "Speed of transverse waves",
              "Modes of vibrations in a stretched string",
              "Fundamental tone",
              "Overtones and harmonics",
              "Sonometer",
              "Determination of the frequency of a tuning fork by changing the tension of the string",
              "Verification of the relationship between the vibrating length and frequency",
              "Speed of longitudinal wave",
              "Seismic waves, Earth quakes, Richter scale and Tsunami"
            ]
          },
          {
            "level": "3.5",
            "lesson": "Uses the vibrations in air columns by manipulating the variables.",
            "periods": 10,
            "topics": [
              "Waves in gases",
              "Speed of sound in air",
              "Factors affecting the speed of sound in air",
              "Modes of vibrations in an air column",
              "Closed tube",
              "Open tube",
              "Determination of the speed of sound in air using a closed tube",
              "by using one tuning fork",
              "by using a set of tuning forks (graphical method)"
            ]
          },
          {
            "level": "3.6",
            "lesson": "Inquires about the uses of Doppler effect.",
            "periods": 5,
            "topics": [
              "Doppler effect",
              "Equations for apparent frequency",
              "Only the observer is moving",
              "Only the source is moving",
              "Both observer and source are moving along the same line",
              "Sonic boom"
            ]
          },
          {
            "level": "3.7",
            "lesson": "Produces and propagates sound by considering characteristics of sound.",
            "periods": 5,
            "topics": [
              "Nature of sound",
              "Characteristics of sound",
              "Pitch",
              "Loudness",
              "Quality of sound",
              "Limits of hearing",
              "Threshold of hearing",
              "Threshold of pain",
              "Intensity and intensity level of sound (decibel)",
              "Graph of intensity level versus the frequency for human ear"
            ]
          },
          {
            "level": "3.8",
            "lesson": "Inquires about electromagne tic waves.",
            "periods": 5,
            "topics": [
              "Electromagnetic waves",
              "Electromagnetic spectrum",
              "Properties of electromagnetic waves",
              "Uses of electromagnetic waves",
              "LASER",
              "Principle",
              "Properties",
              "Uses"
            ]
          },
          {
            "level": "3.9",
            "lesson": "Applies the principles of refraction of light for daily pursuits.",
            "periods": 15,
            "topics": [
              "Geometrical optics",
              "Refraction",
              "Laws of refraction",
              "Refractive index",
              "Absolute refractive index",
              "Relative refractive index",
              "Relationship between refractive indices",
              "Relationship between real depth and apparent depth",
              "Apparent displacement",
              "Determination of the refractive index of glass using a travelling microscope",
              "Critical angle",
              "Relationship between the critical",
              "angle and the relative refractive index",
              "Total internal reflection",
              "Refraction through a prism",
              "Experimental investigation of deviation of a light ray through a prism",
              "Deviation",
              "– graph",
              "Minimum deviation",
              "Relationship between prism angle, reflective index and the angle of minimum deviation.",
              "Determination of the refractive index of material of prism by critical angle method",
              "Spectrometer",
              "Main adjustments",
              "Determination of the angle of a prism",
              "Finding the angle of minimum deviation",
              "Refraction through thin lenses",
              "Real and virtual images of convex and concave lenses",
              "Lens formula with Cartesian sign convention",
              "Linear magnification",
              "Determination of focal length of convex lenses and concave lenses",
              "Power of a lens",
              "Combination of thin lenses in contact"
            ]
          },
          {
            "level": "3.10",
            "lesson": "Applies the knowledge of images formed by lenses for the correction of defects of vision appropriately.",
            "periods": 4,
            "topics": [
              "Human eye",
              "Formation of an image",
              "Visual angle",
              "Defects of vision and correction",
              "Short sight",
              "Long sight",
              "Presbyopia"
            ]
          },
          {
            "level": "3.11",
            "lesson": "Applies the knowledge of the images formed by lenses in using the optical instruments appropriately.",
            "periods": 6,
            "topics": [
              "Optical instruments",
              "Simple microscope",
              "Normal adjustment",
              "Magnifying power (Angular magnification)",
              "Compound microscope",
              "Normal adjustment",
              "Magnifying power (Angular magnification)",
              "image at infinity",
              "Astronomical telescope",
              "Normal adjustment",
              "Magnifying power (Angular magnification)",
              "image at near point"
            ]
          }
        ]
      },
      {
        "id": "ph04",
        "title": "Thermal Physics",
        "periods": 60,
        "levels": [
          {
            "level": "4.1",
            "lesson": "Measures temperature correctly by selecting appropriate thermometer according to the need.",
            "periods": 8,
            "topics": [
              "Temperature",
              "Thermal equilibrium",
              "Zeroth law of thermodynamics",
              "Thermometric properties",
              "Expression for temperature based on two fixed points",
              "Celsius scale",
              "Absolute scale (Thermodynamic scale)",
              "Absolute zero",
              "Triple point of water",
              "Expression for absolute temperature based on triple point of water",
              "Relationship between Celsius and absolute temperatures",
              "Thermometers",
              "Mercury/ alcohol in glass thermometer",
              "Thermister",
              "Thermocouple"
            ]
          },
          {
            "level": "4.2",
            "lesson": "Inquires about the instances where the expansion of solids and liquids are used.",
            "periods": 6,
            "topics": [
              "Thermal expansion",
              "Expansion of solids",
              "Linear expansion",
              "Area expansion",
              "Volume expansion",
              "Relationship between linear, area and volume expansivities",
              "Volume expansion of liquids",
              "Real expansion",
              "Apparent expansion",
              "(Derivation not necessary)",
              "Variation of density with temperature",
              "Anomalous expansion of water"
            ]
          },
          {
            "level": "4.3",
            "lesson": "Investigates the behavior of gases",
            "periods": 6,
            "topics": [
              "Gas laws",
              "Boyle's law",
              "Determination of the atmospheric pressure using quill tube",
              "Charles's law",
              "Investigation of relationship between volume and temperature at constant pressure",
              "Pressure law",
              "Investigation of relationship between pressure and temperature at constant volume",
              "Ideal gas equation pV = nRT",
              "Dolton's law of partial pressure"
            ]
          },
          {
            "level": "4.4",
            "lesson": "Inquires about the pressure exerted by a gas on its container using kinetic theory of gases.",
            "periods": 4,
            "topics": [
              "Kinetic theory of gases",
              "Elementary assumptions of the kinetic theory",
              "(Derivation is not necessary)",
              "Expression for mean translational kinetic energy of air an molecule,"
            ]
          },
          {
            "level": "4.5",
            "lesson": "Quantifies the amount of heat exchange among the objects using the specific heat capacity of substances.",
            "periods": 10,
            "topics": [
              "Heat exchange",
              "Heat capacity",
              "Specific heat capacity of solids and liquids",
              "Molar heat capacities of gases",
              "Determination of specific heat capacities of solids by the method of mixtures",
              "Newton's law of cooling",
              "Determination of specific heat capacities of a liquid by the method of cooling"
            ]
          },
          {
            "level": "4.6",
            "lesson": "Inquires about the productive use of the heat exchange during the change in state of matter.",
            "periods": 8,
            "topics": [
              "Change of state",
              "State of matter",
              "Qualitative molecular account of the difference between solids, liquids and gases",
              "Simple explanation of the molecular processes in fusion and boiling",
              "Fusion (melting)",
              "Specific latent heat of fusion",
              "Determination of specific latent heat of fusion of ice (method of mixtures)",
              "Vaporization at Boiling",
              "Specific latent heat of vaporization",
              "Determination of specific latent heat of vaporization of water ( method of mixtures)",
              "Effect of pressure on boiling point and melting point"
            ]
          },
          {
            "level": "4.7",
            "lesson": "Relates the effect of water vapour on weather.",
            "periods": 8,
            "topics": [
              "Vapour and humidity",
              "Evaporation",
              "Comparison of evaporation and vaporization (boiling)",
              "Vapour pressure and saturated vapour pressure",
              "Variation of vapour pressure with temperature",
              "Variation of vapour pressure with volume",
              "Dew point",
              "Absolute humidity",
              "Relative humidity",
              "Determination of relative humidity using polished calorimeter"
            ]
          },
          {
            "level": "4.8",
            "lesson": "Uses laws of thermodynamic s to analyze the various thermodynamic processes.",
            "periods": 4,
            "topics": [
              "Thermodynamics",
              "Explanation of heat as a state of transfer of energy",
              "Internal energy",
              "First law of thermodynamics",
              "Special instances where the first law of thermodynamics is applicable",
              "Constant pressure processes",
              "Constant volume processes",
              "Isothermal processes",
              "Adiabatic processes",
              "Cyclic processes",
              "Pressure – volume curves for above processes"
            ]
          },
          {
            "level": "4.9",
            "lesson": "Designs daily and scientific work by considering the methods and amount of transfer of heat.",
            "periods": 6,
            "topics": [
              "Transfer of heat",
              "Conduction",
              "Thermal conductivity",
              "Equation for the rate of conduction of heat",
              "Temperature variation of lagged & non lagged uniform rods.",
              "Determination of thermal conductivity of a metal",
              "Searle's method",
              "Convection",
              "Radiation"
            ]
          }
        ]
      },
      {
        "id": "ph05",
        "title": "Gravitational Field",
        "periods": 20,
        "levels": [
          {
            "level": "5.1",
            "lesson": "Analyses the effect of gravitational force on objects using Newton's law of gravitation.",
            "periods": 8,
            "topics": [
              "Gravitational force field",
              "Gravitational force",
              "Gravitational force between two masses",
              "Newton's law of universal gravitation",
              "Gravitational field",
              "Gravitational field intensity",
              "Field intensity at a point away from a point mass",
              "Field intensity at a point outside a spherical mass",
              "Graphical representation of the variation of field intensity",
              "Gravitational potential",
              "Expression for gravitational potential at a point distance r from a point mass (derivation is not necessary)",
              "Potential energy of a mass in a gravitational field",
              "Graphical representation of the variation of potential with distance",
              "Expression for the energy of a mass m moving on a circular path of radius r taking centre as the centre of a spherical mass M (Energy equation)"
            ]
          },
          {
            "level": "5.2",
            "lesson": "Inquires about the instances of using the knowledge on Earth's gravitational field to fulfill human activities.",
            "periods": 12,
            "topics": [
              "Earth's gravitational field",
              "Gravitational field intensity near the Earth surface",
              "Relationship between the acceleration due to gravity and gravitational field intensity",
              "Earth satellites",
              "Geostationary satellites",
              "Escape velocity"
            ]
          }
        ]
      },
      {
        "id": "ph06",
        "title": "Electrostatic Field",
        "periods": 60,
        "levels": [
          {
            "level": "6.1",
            "lesson": "Uses the laws related to electrostatic force appropriately to find the distribution and magnitude of electrostatic field produced by various charged objects.",
            "periods": 15,
            "topics": [
              "Electrostatic force",
              "Force electro static force between two charges",
              "Coulomb's law",
              "Electric field intensity",
              "Electric field lines",
              "Around a point charge",
              "Around two point charges",
              "Between two charged parallel plates",
              "Field intensity of a point due to a point charge",
              "Graphical representation of the variation of field intensity"
            ]
          },
          {
            "level": "6.2",
            "lesson": "Quantifies the electrostatic field using the flux model.",
            "periods": 15,
            "topics": [
              "Flux model",
              "Electric flux",
              "Gauss's theorem",
              "Finding electrostatic field intensities using Gauss's theorem",
              "Around a point charge",
              "Near an infinite charge plate",
              "Around a charged conducting sphere",
              "Outside the sphere",
              "On the surface of the sphere",
              "Inside the sphere",
              "Field intensity at a distance r from an infinitely long charged thin wire"
            ]
          },
          {
            "level": "6.3",
            "lesson": "Quantifies the potential energy of charges placed in an electrostatic field.",
            "periods": 15,
            "topics": [
              "Electric potential",
              "Definition of potential at a point in an electrostatic field",
              "Potential at a point due to a point charge, (derivation is not necessary)",
              "Potential at a point due to distribution of point charges",
              "Potential difference between two points",
              "Work done in moving a charge across a potential difference",
              "Potential energy of a charge in an electric field",
              "Potential energy of a system with two charges",
              "Potential gradient",
              "Relationship between potential gradient and electric field intensity",
              "Equipotential surfaces",
              "Equipotential surfaces in different",
              "fields",
              "Near a point charge",
              "Near like point, charges Near unlike point charges"
            ]
          },
          {
            "level": "6.4",
            "lesson": "Uses capacitors appropriately in electrical circuits.",
            "periods": 15,
            "topics": [
              "Electric capacitance",
              "Definition of capacitance",
              "Parallel plate capacitor",
              "Derivation of the equation",
              "Capacitance of a spherical conductor (spherical capacitors are not included)",
              "Combination of capacitors",
              "Series combination",
              "Parallel combination",
              "Energy stored in a charged capacitor",
              "Derivation of expression for energy",
              "Distribution of charges on conductors having different shapes",
              "Point discharge (corona discharge)"
            ]
          }
        ]
      },
      {
        "id": "ph07",
        "title": "Magnetic Field",
        "periods": 40,
        "levels": [
          {
            "level": "7.1",
            "lesson": "Manipulates the variables to control the force acting on a current carrying conductor and moving charge placed in a magnetic field.",
            "periods": 10,
            "topics": [
              "Magnetic force",
              "Force acting on a current carrying conductor placed in a magnetic field",
              "Expression for the magnitude of force",
              "Magnetic flux density",
              "Fleming's left hand rule",
              "Force acting on a charge moving in a magnetic field",
              "Magnitude of the force",
              "Direction of the force",
              "Hall effect",
              "Qualitative explanation",
              "Derivation of an expression for Hall voltage"
            ]
          },
          {
            "level": "7.2",
            "lesson": "Constructs magnetic fields by manipulating variables for the needs.",
            "periods": 15,
            "topics": [
              "Magnetic force field",
              "Biot –Savart law",
              "Maxwell’s corkscrew rule",
              "Magnetic flux density near a current carrying infinitely long straight conductor (derivation is not necessary)",
              "Magnetic flux density at the centre of a current carrying circular coil",
              "Magnetic flux density along the axis of a current carrying long solenoid (derivation is not necessary)",
              "Magnitude of the force between two current carrying infinitely long parallel conductors",
              "Definition of Ampere"
            ]
          },
          {
            "level": "7.3",
            "lesson": "Inquires the rotational effect due to the interrelationship of electricity and magnetism.",
            "periods": 15,
            "topics": [
              "Torque acting on a current loop",
              "Rectangular coil placed in a uniform magnetic field",
              "Rectangular coil placed in a radial magnetic field",
              "Moving coil galvanometer",
              "Expression for deflection",
              "Factors affecting the current sensitivity",
              "Direct current motor"
            ]
          }
        ]
      },
      {
        "id": "ph08",
        "title": "Current Electricity",
        "periods": 70,
        "levels": [
          {
            "level": "8.1",
            "lesson": "Manipulates the physical quantities related to current electricity wherever appropriate.",
            "periods": 10,
            "topics": [
              "Fundamental concepts",
              "Electric charges and electric current",
              "Mechanism of conduction of electricity through a metallic conductor",
              "Expression for the relationship between current and drift velocity",
              "Current density",
              "Potential difference",
              "Resistance and resistivity",
              "Variation of resistance with temperature",
              "Temperature coefficient of resistance",
              "Superconductivity",
              "Behavior of superconductors",
              "Super conducting materials",
              "Properties of superconductors",
              "Uses of superconductors",
              "Combination of resistors",
              "Series combination",
              "Parallel combination",
              "Ohm's law",
              "Conditions for validity of Ohm's law",
              "I-V curves",
              "Ohmic conductors",
              "Non-ohmic conductors",
              "Potential divider circuit"
            ]
          },
          {
            "level": "8.2",
            "lesson": "Quantifies the energy and power in direct current (dc) circuits.",
            "periods": 5,
            "topics": [
              "Energy and power",
              "Expression for energy dissipated due to flow of charges and",
              "Expression for power ( rate of dissipation of energy)",
              "Obtaining , and ,",
              "Application of and any electrical appliance Application of , , and for appliances producing heat only (Joule heating)"
            ]
          },
          {
            "level": "8.3",
            "lesson": "Inquires the power supply of an electric circuit quantitatively",
            "periods": 10,
            "topics": [
              "Electromotive force",
              "Formation of potential difference between plates of a simple cell",
              "Transformation of different forms of energy in various sources of Electromotive force",
              "Definition of electromotive force",
              "Introduction of internal resistance",
              "Application of the law of conservation of energy to a circuit having a source of electromotive force",
              "Expression for the potential difference between the terminals of a cell in a closed circuit",
              "Determination of electromotive force and internal resistance of a cell (graphical method)",
              "Combination of sources of electromotive force",
              "Series connection",
              "Parallel connection of identical sources",
              "Graphical representation of the relationship between resistance and power dissipation of a resistor",
              "Condition for maximum power transfer (derivation is not necessary)"
            ]
          },
          {
            "level": "8.4",
            "lesson": "Uses the laws and principles related to current electricity for designing circuits.",
            "periods": 5,
            "topics": [
              "Electric circuits",
              "Kirchhoff's laws",
              "First law (conservation of charges)",
              "Second law (conservation of energy)"
            ]
          },
          {
            "level": "8.5",
            "lesson": "Selects suitable instruments according to the quantity to be measured and uses electrical measuring instruments accurately and protectively.",
            "periods": 4,
            "topics": [
              "Electrical measuring instruments based on moving coil galvanometer",
              "Ammeter",
              "Arrangement",
              "Properties of an ideal ammeter",
              "Changing the range of an ammeter",
              "Voltmeter",
              "Arrangement",
              "Properties of an ideal voltmeter",
              "Changing the range of a voltmeter",
              "Ohm – meter"
            ]
          },
          {
            "level": "8.6",
            "lesson": "Uses Wheatstone bridge",
            "periods": 6,
            "topics": [
              "Wheatstone bridge",
              "Relationship between resistances for balanced condition.",
              "Meter bridge",
              "facts to be considered in using meter bridge.",
              "Uses of meter bridge",
              "Finding temperature coefficient of resistance"
            ]
          },
          {
            "level": "8.7",
            "lesson": "Uses potentiometer by setting up the circuit appropriately.",
            "periods": 10,
            "topics": [
              "Potentiometer",
              "Principle of potentiometer",
              "Calibration of potentiometer",
              "Facts to be considered in using potentiometer",
              "Uses of potentiometer",
              "Comparison of electromotive forces",
              "Comparison of resistances",
              "Determination of internal resistance of a cell",
              "Advantages and disadvantage of using potentiometer"
            ]
          },
          {
            "level": "8.8",
            "lesson": "Uses the laws and rules in electromagne tic induction for technical needs.",
            "periods": 20,
            "topics": [
              "Electromagnetic induction",
              "Magnetic flux and flux linkage",
              "Laws of electromagnetic induction",
              "Faraday's law",
              "Lenz's law",
              "Demonstrating the laws of electromagnetic induction",
              "Electromotive force induced in a straight rod moving in a uniform magnetic field",
              "Expression for induced electromotive force",
              "Fleming's right hand rule",
              "Electromotive force induced in a rod rotating in a magnetic field",
              "Electromotive force induced in a disc rotating in a magnetic field",
              "Electromotive force induced in a rectangular coil rotating in a magnetic field and expression for maximum value",
              "Alternating current generator",
              "Arrangement",
              "Graphical representation of the variation of electromotive force with time",
              "Introduction to alternating current and voltage",
              "r.m.s value and peak value of current and voltage.",
              "Average power in watts in a resistive circuits.",
              "Eddy currents and their uses",
              "Back e.m.f. of an electric motor",
              "Demonstration of back e. m. f. of electric motor",
              "Effect of the back e.m.f. on the armature current",
              "Controlling the initial current /starter swich",
              "Transformers",
              "Structure",
              "Relationship between the number of turns and the voltages of primary and secondary coils for ideal transformers.",
              "Step-down and step-up transformers",
              "Input and output power of the transformer",
              "The product VI, as input / output power of a transformer",
              "Energy loss in a transformer",
              "Loss due to Joule heating",
              "Loss due to eddy current",
              "Method to minimize energy loss.",
              "Uses of transformers",
              "Transmission of electric power"
            ]
          }
        ]
      },
      {
        "id": "ph09",
        "title": "Electronics",
        "periods": 40,
        "levels": [
          {
            "level": "9.1",
            "lesson": "Inquires about the principle of action of a semiconductor diode.",
            "periods": 10,
            "topics": [
              "Semiconductors",
              "Intrinsic semiconductors",
              "Extrinsic semiconductors",
              "n – type",
              "ptype",
              "Junction diode",
              "p-n junction",
              "Depletion layer",
              "Forward bias",
              "Reverse bias",
              "Characteristic curves of a diode",
              "I-V curve of ideal diode",
              "I-V curve of a practical diode",
              "Diode as a rectifier",
              "Half wave rectification",
              "Full wave rectification",
              "Smoothing",
              "Demonstration of rectification using CRO",
              "Diode as a switch",
              "Types of diodes",
              "Zener diode",
              "Voltage regulation using Zener diode",
              "Light emitting diode(LED)",
              "Photo diode",
              "Solar power"
            ]
          },
          {
            "level": "9.2",
            "lesson": "Uses the action of transistor for practical needs.",
            "periods": 14,
            "topics": [
              "Transistor",
              "Bipolar transistor",
              "Structure and circuit symbol of npn and pnp transistors",
              "npn transistor circuits",
              "Action of a transistor",
              "Circuit configuration",
              "Common – base",
              "Common – emitter",
              "Common – collector",
              "Action of a transistor",
              "Investigating the characteristics of common emitter configuration of a transistor",
              "Input characteristic",
              "Transfer characteristic",
              "Output characteristic",
              "Biasing a transistor",
              "Common emitter transistor amplifier",
              "Current amplification",
              "Voltage amplification",
              "Common emitter transistor switch",
              "Unipolar transistor (JFET)",
              "Structure of p-channel and n-channel JFET",
              "Action of n-channel JFET",
              "characteristic"
            ]
          },
          {
            "level": "9.3",
            "lesson": "Investigates on the uses of operational amplifier.",
            "periods": 6,
            "topics": [
              "Operational amplifier",
              "Operational amplifier as an integrated circuit (IC)",
              "Identification of pins",
              "Action of operational amplifier",
              "Characteristics of the open loop state",
              "Uses of operational amplifier as a voltage amplifier",
              "Close loop state",
              "Golden rules I and II",
              "Inverting amplifier",
              "Non-inverting amplifier",
              "Use of operational amplifier as a voltage comparator/ switch"
            ]
          },
          {
            "level": "9.4",
            "lesson": "Uses logic gates to control the action of digital circuits.",
            "periods": 10,
            "topics": [
              "Digital electronics",
              "Boolean expressions and truth tables of logic gates",
              "AND gate",
              "OR gate",
              "NOT gate",
              "NAND gate",
              "NOR gate",
              "EXOR gate",
              "EXNOR gate",
              "Investigating the truth tables of basic logic gates",
              "Logic expressions for simple digital circuits (maximum of three inputs)",
              "Converting a given logic expression to a logic gate circuit",
              "Logic expression for a truth table",
              "Designing simple logic circuits",
              "Electronic memory",
              "Single memory element with NOR gates",
              "Basic SR flip-flop (Bistable)"
            ]
          }
        ]
      },
      {
        "id": "ph10",
        "title": "Mechanical Properties of Matter",
        "periods": 40,
        "levels": [
          {
            "level": "10.1",
            "lesson": "Selects relevant materials for daytoday needs in life using the knowledge about elasticity.",
            "periods": 10,
            "topics": [
              "Elasticity of solids",
              "Tension and extension",
              "Load-extension graph",
              "Hooke's law",
              "Tensile stress",
              "Tensile strain",
              "Young modulus",
              "Determination of Young modulus of a metal using a wire",
              "Stress-strain graph",
              "Energy stored in a stretched string"
            ]
          },
          {
            "level": "10.2",
            "lesson": "Uses the knowledge on viscosity in scientific work and daily pursuits.",
            "periods": 15,
            "topics": [
              "Viscosity",
              "Viscous force",
              "Coefficient of viscosity F=Aη (v -v ) /d 1 2",
              "Poiseuille's equation for a fluid flow",
              "Conditions of validity",
              "Correctness of the equation through dimensional analysis",
              "Determination of coefficient of viscosity by using Poiseuille's formula",
              "Motion of an object through viscous media",
              "Forces acting on a spherical object",
              "Terminal velocity",
              "Stokes’ law",
              "Correctness of formula through dimensional analysis",
              "Derivation of expressions for terminal velocity",
              "Object moving upwards",
              "Object moving downwards"
            ]
          },
          {
            "level": "10.3",
            "lesson": "Uses the knowledge on surface tension to explain the natural phenomena and to fulfill the daily pursuits.",
            "periods": 15,
            "topics": [
              "Surface tension",
              "Definition of surface tension",
              "Angle of contact",
              "Relationship between nature of the liquid meniscus and the angle of contact",
              "Free surface energy",
              "Expression for the work done in increasing the surface area of a liquid film isothermally",
              "Relationship between surface energy and surface tension",
              "Expression for pressure difference across a spherical meniscus",
              "Capillary rise",
              "Expression for capillary rise",
              "Determination of surface tension",
              "Using a microscope slide",
              "Capillary rise method",
              "Jaegar's method"
            ]
          }
        ]
      },
      {
        "id": "ph11",
        "title": "Matter and Radiation",
        "periods": 30,
        "levels": [
          {
            "level": "11.1",
            "lesson": "Applies the quantum theories to explain the intensity distribution of black body radiation.",
            "periods": 8,
            "topics": [
              "Quantum nature of radiation",
              "Black body radiation",
              "Stefan's law",
              "Modification of the Stefan's law for non-black bodies",
              "Intensity distribution of black body radiation",
              "Wien's displacement law",
              "Failure of the classical physics to explain the distribution of intensity of radiation",
              "Planck’s hypotheses"
            ]
          },
          {
            "level": "11.2",
            "lesson": "Applies the quantum theories to explain the photoelectric effect.",
            "periods": 8,
            "topics": [
              "Photoelectric effect",
              "Threshold frequency",
              "I-V graphs",
              "Stopping potential",
              "Graph of frequency against stopping potential",
              "Graphs for different metals",
              "Failure of the classical physics to explain photoelectric effect",
              "Hypotheses put forward by Einstein to explain the photoelectric effect Explaining photoelectric effect considering energy quanta (photon)",
              "Work function",
              "Einstein's photoelectric effect equation",
              "Relationship between work function and threshold frequency",
              "Relationship between stopping potential and maximum kinetic energy"
            ]
          },
          {
            "level": "11.3",
            "lesson": "Inquires about wave particle duality",
            "periods": 2,
            "topics": [
              "Wave nature of matter",
              "de Broglie wavelength for matter waves",
              "Evidences about wave nature of matter",
              "Principle of electron microscope"
            ]
          },
          {
            "level": "11.4",
            "lesson": "Uses X – rays to fulfill human needs.",
            "periods": 2,
            "topics": [
              "X – rays",
              "Production of X – rays",
              "Properties of X – rays",
              "Uses of X – rays"
            ]
          },
          {
            "level": "11.5",
            "lesson": "Inquires about radioactivity to fulfill human needs.",
            "periods": 6,
            "topics": [
              "Radioactivity",
              "Natural radioactive decay",
              "Emission of α- particles",
              "Emission of β- particles",
              "Emission of γ-rays",
              "Radioactive disintegration law",
              "Graphical representation",
              "Decay constant",
              "Activity",
              "Half life",
              "Uses of radioactivity",
              "Radioactive dating (C+14)",
              "In medicine, engineering and agriculture",
              "Health hazards of radiation and safety precautions",
              "Measurement of quantity of radiation",
              "Radiation dose (Gy)",
              "RBE (Relative Biological Effectiveness) / Q (Quality Factor)",
              "Effective dose (Sv)",
              "Health hazards",
              "time of expose",
              "Area of the body which exposed to radiation",
              "Safety precaution"
            ]
          },
          {
            "level": "11.6",
            "lesson": "Inquires about the nuclear energy and its uses",
            "periods": 4,
            "topics": [
              "Atomic nucleus",
              "Stability of nucleus",
              "Unified atomic mass unit",
              "Mass defect",
              "Einstein's mass – energy equation",
              "Binding energy",
              "Graphical representation between atomic number and binding energy of a nucleon",
              "Comparison of energy released in chemical reaction and nuclear reaction",
              "Nuclear energy",
              "Nuclear fission",
              "Action of an atomic bomb",
              "Action of a nuclear power station",
              "Nuclear fusion",
              "Conditions necessary for fusion reaction",
              "Fusion reaction inside the sun",
              "Attempt of using fusion reaction for producing energy"
            ]
          }
        ]
      }
    ]
  },
  "chemistry": {
    "units": [
      {
        "id": "ch01",
        "title": "Atomic Structure",
        "periods": 35,
        "levels": [
          {
            "level": "1.1",
            "lesson": "Reviews the models of atomic structure",
            "periods": 6,
            "topics": [
              "Properties of cathode rays",
              "Introduction to atom and sub atomic particles",
              "Rutherford model",
              "Atomic number and mass number",
              "Isotopes",
              "Nuclides",
              "Relative atomic mass",
              "Demonstrating properties of cathode rays"
            ]
          },
          {
            "level": "1.2",
            "lesson": "Investigates the different types of electromagnetic radiation",
            "periods": 4,
            "topics": [
              "Waveparticle dual nature of matter",
              "Electromagnetic radiation",
              "[speed (c), wavelength (λ), frequency (ν), energy (E)]",
              "c = νλ, E = hν",
              "E = h ν, λ= mV",
              "Electromagnetic spectrum"
            ]
          },
          {
            "level": "1.3",
            "lesson": "States the evidence for electronic energy levels of atoms",
            "periods": 9,
            "topics": [
              "Variation of successive ionization energies of variation of successive ionization energies of elements",
              "Introduction to Bohr theory and Bohr model",
              "Atomic spectrum of hydrogen",
              "Explanation of hydrogen spectrum using Bohr theory",
              "Quantization of energy",
              "Existence of electrons in energy levels",
              "Introduction to atomic orbitals s, p, d and f",
              "Brief introduction to four quantum numbers",
              "The principal quantum number (n)",
              "The Azimuthal quantum number (l)",
              "The magnetic quantum number (m) l",
              "The spin quantum number (m) s",
              "Shapes of orbitals (s and p only)"
            ]
          },
          {
            "level": "1.4",
            "lesson": "States the ground state electronic configuration of isolated (gaseous) atoms and ions",
            "periods": 6,
            "topics": [
              "The maximum numbers of electrons in sub energy levels",
              "Principles and rules relevant to the filling up of electrons",
              "Hund rule",
              "Pauli exclusion principle",
              "Aufbau principle and its deviations in higher atomic numbers",
              "Ground state electronic configurations of isolated gaseous atoms of elements of atomic numbers from 1 to 54 and their ions",
              "Relatively stable electron configurations of sub energy levels(s2, p3, p6 , d5 and d10 only)"
            ]
          },
          {
            "level": "1.5",
            "lesson": "Analyses the electronic configuration of elements to verify their placement in the periodic table and relates atomic properties to electronic configuration",
            "periods": 8,
            "topics": [
              "Building up of the periodic table",
              "Introduction to the long form of the periodic table",
              "s, p, d and f blocks",
              "Elements in groups 1- 18",
              "Trends shown by s and p block elements across the period and down the group",
              "shielding effect and effective nuclear charge (qualitative discussion only)",
              "Atomic radius;",
              "Covalent radius",
              "van der Waals radius",
              "Metallic radius",
              "Ionization energy/ successive ionization energy",
              "Electron gain energy (quantitatively only)",
              "Electronegativity (Pauling scale only)",
              "Formation of cations and anions"
            ]
          }
        ]
      },
      {
        "id": "ch02",
        "title": "Structure and Bonding",
        "periods": 35,
        "levels": [
          {
            "level": "2.1",
            "lesson": "Analyses the primary interactions of polyatomic systems by means of determining the structure and properties of matter",
            "periods": 12,
            "topics": [
              "Formation of chemical bonds primary interactions",
              "Covalent bonding",
              "Single bonds and multiple bonds",
              "Structure of molecules and ions",
              "Lewis structures (dot-cross,dot -dot and dot-dash structures)",
              "Rules for drawing Lewis structures.",
              "Electronegativity differences to compare bond nature (Pauling electronegativity only)",
              "Polarity and dipole moment of a bond",
              "Nonpolar covalent bonding (e.g. - H , Cl , O , N ) 2 2 2 2",
              "Polar covalent bonding (e.g. HCl, H O, 2 NH ) 3",
              "Dipole moment of molecules",
              "Co-ordinate (Dative covalent) bonding (e.g. H O+,NH +, NH BF ) 3 4 3 3",
              "Ionic bonding",
              "Ionic Lattice",
              "Covalent character of ionic bonds",
              "Polarizing power of cations",
              "Polarizability of anions",
              "Metallic bonding"
            ]
          },
          {
            "level": "2.2",
            "lesson": "Analyses the shapes of covalent and polar covalent molecules and simple ionic groups",
            "periods": 16,
            "topics": [
              "Concept of resonance",
              "Resonance structures of simple molecules and ions using Lewis dot dash structures",
              "Hybridization of the central atom (sp, sp2 and sp3 only, excluding compounds containing unpaired electrons- 2nd period only) (Hybridization of terminal atoms not required)",
              "Nature of σ and π bonds in molecules/ ions",
              "Valence shell electron pair repulsion (VSEPR) theory",
              "Predicting the shape of molecules/ ions using VSEPR theory (central atom surrounded by a maximum of six pairs of electrons only)",
              "Geometrical shapes",
              "Linear",
              "Trigonal planar",
              "Tetrahedral",
              "Pyramidal",
              "Angular",
              "Trigonal bipyramid",
              "Seesaw shape (distorted tetrahedral)",
              "T-shaped",
              "Octahedral",
              "Square pyramid",
              "Square planar",
              "Variations of electronegativities with environment (charge/hybridization/ oxidation number only)",
              "Displaying the shapes by using models"
            ]
          },
          {
            "level": "2.3",
            "lesson": "Analyses the secondary interactions existing in various systems as a means of determining the structure and propertiesof matter",
            "periods": 7,
            "topics": [
              "Secondary interactions (van der Waals forces)",
              "Dipole - dipole interactions",
              "Ion - dipole interactions",
              "Hydrogen bonding",
              "Ion - induced dipole interactions",
              "Dipole - induced dipole interactions",
              "Dispersion interactions (London forces) (qualitative treatment only)",
              "Formation of simple molecular lattices due to secondary interactions. (I and H O) 2 2"
            ]
          }
        ]
      },
      {
        "id": "ch03",
        "title": "Chemical Calculations",
        "periods": 37,
        "levels": [
          {
            "level": "3.1",
            "lesson": "Determines chemical formulae using physical quantities related to atoms and molecules and works out relevant calculations usingrelevant data",
            "periods": 13,
            "topics": [
              "The concept of oxidation number",
              "Chemical formulae and IUPAC nomenclature of simple compounds",
              "Common names of simple compounds",
              "Simple calculation based on moles molar mass and Avogadro constant",
              "Empirical formula and molecular formula",
              "The parameters of composition",
              "Mass fraction Weight percentage (w/w%) Parts per million, mg kg-1 Parts per billion, µg kg-1",
              "Volume fraction Volume percentage (v/v%) Parts per million (for gases), µL L1",
              "Mole fraction",
              "Weight/volume ppm as mg dm-3for dilute aqueous solutions ppb as µg dm-3 for dilute aqueous solutions",
              "Concentration (molarity), mol/volume mol dm-3, mmol m-3 , mol m-3",
              "Preparation of solutions",
              "Handling glassware and four beam balance"
            ]
          },
          {
            "level": "3.2",
            "lesson": "Uses different kind of methods to balance the equations",
            "periods": 10,
            "topics": [
              "Balancing chemical equations",
              "Inspection method",
              "Redox method",
              "Using oxidation number",
              "Using half ionic equations",
              "Balancing simple nuclear reactions"
            ]
          },
          {
            "level": "3.3",
            "lesson": "Carries out calculations associated with stoichiometry and reaction equations.",
            "periods": 14,
            "topics": [
              "Calculations involving in various types of chemical reactions",
              "Calculation involving acid-base and redox reactions",
              "Calculation involving precipitation (gravimetry)",
              "Preparation of solution"
            ]
          }
        ]
      },
      {
        "id": "ch04",
        "title": "Gaseous State of Matter",
        "periods": 32,
        "levels": [
          {
            "level": "4.1",
            "lesson": "Uses organization of particles in three principal states of matter to explain their typical characteristics",
            "periods": 2,
            "topics": [
              "Principal states of matter",
              "Solid",
              "Liquid",
              "Gas",
              "Arrangement of particles and their movements",
              "Qualitative comparison of properties",
              "Volume",
              "Density",
              "Shape/ gravity",
              "Compressibility"
            ]
          },
          {
            "level": "4.2",
            "lesson": "Uses the model of ideal gas as a means of describing the behavioral patterns of real gases.",
            "periods": 10,
            "topics": [
              "Introduction to an ideal gas",
              "Ideal gas equation and its derivatives (P,V, T and n as variables) P=CRT Pv=m/M RT PM=dRT",
              "Boyle law, Charles law and Avogadro law",
              "Consistency of Boyle law, Charles law and Avagadro law with the ideal gas equation",
              "Molar volume",
              "Experimental determination of molar volume of a gas",
              "Experimental determination of relative atomic mass of magnesium using molar volume of hydrogen gas"
            ]
          },
          {
            "level": "4.3",
            "lesson": "Uses molecular kinetic theory of gases as a means of explaining the behavior of real gases",
            "periods": 8,
            "topics": [
              "Molecular kinetic theory of gases",
              "Pressure of a gas",
              "Expressions for mean speed, mean square speed and root mean square speed",
              "Kinetic molecular equation 1 PV = mNC2 (Derivation is not 3 necessary.)",
              "Simplified form of Maxwell - Boltzmann distribution (graphically)",
              "Variation of the distribution with temperature and molar mass"
            ]
          },
          {
            "level": "4.4",
            "lesson": "Uses Dalton law of partial pressures to explain the behavior of a gaseous mixture 4.5 Analyses",
            "periods": 6,
            "topics": [
              "Total pressure and partial pressure",
              "Dalton law of partial pressures"
            ]
          },
          {
            "level": "4.5",
            "lesson": "amendments to the ideal gas equation for applying it to real gases",
            "periods": 6,
            "topics": [
              "Compressibility factor (only to check the ideality)",
              "Deviation of real gases from ideal gas law",
              "Molecular interactions",
              "Volume of molecules",
              "Corrections to the ideal gas equation",
              "van der Waals equation (Qualitative description only)",
              "Critical temperature"
            ]
          }
        ]
      },
      {
        "id": "ch05",
        "title": "Energetics",
        "periods": 41,
        "levels": [
          {
            "level": "5.1",
            "lesson": "Explores concepts related to enthalpy",
            "periods": 5,
            "topics": [
              "Extensive and intensive properties",
              "System, surroundings and boundary",
              "Standard states of pure substances and solutions",
              "State of a system and state functions",
              "Heat and enthalpy",
              "Integral enthalpy changes associated with a process, ΔH=H(final) –H(initial) express in kJ enthalpy change per extent of reaction expressed in kJ mol-1",
              "Enthalpy changers associated with standard states o o o ΔH =H (final) –H (initial)"
            ]
          },
          {
            "level": "5.2",
            "lesson": "Defines the enthalpy changes and calculates enthalpy changes associated with a given conversion",
            "periods": 23,
            "topics": [
              "Calculation of heat changes and heat of a reaction, using Q = mcΔT",
              "Endothermic (energy absorbing) and exothermic (energy releasing) processes",
              "Enthalpy changes and standard enthalpy changes",
              "Enthalpy of formation ( ΔHf )",
              "Enthalpy of combustion ( ΔHc)",
              "Enthalpy of bond dissociation ( ΔHd)",
              "Mean bond dissociation enthalpies",
              "Enthalpy of neutralization( ΔHneu )",
              "Enthalpy of hydration ( ΔHhyd )",
              "Enthalpy of solution ( ΔHsol)",
              "Enthalpy level diagrams and enthalpy cycles of different processes",
              "Difference between an Enthalpy level diagram and an Enthalpy cycle",
              "Hess law (as an application of state function)",
              "Calculations of enthalpy changes associated with different processes using different methods and applying Hess law",
              "Experimental determination of the enthalpy of acid/base neutralization (NaOH and HCl, KOH and HNO , 3 NaOH and CH COOH, NH OH and 3 4 HCl)",
              "Validation of Hess law through experiments"
            ]
          },
          {
            "level": "5.3",
            "lesson": "Calculates the lattice enthalpy or enthalpy of formation of an ionic compound using Born-Haber cycles",
            "periods": 8,
            "topics": [
              "Calculation of lattice energy of ionic compounds by using Born - Haber cycle",
              "Enthalpy of sublimation ( ΔHs )",
              "Enthalpy of vapourisation ( ΔHvap)",
              "Enthalpy of fusion ( ΔHfus )",
              "Enthalpy of atomization ( ΔHatm)",
              "Enthalpy of ionization ( ΔHI )",
              "Enthalpy of electron gain ( ΔHEA)",
              "Lattice enthalpy ( ΔHLE )"
            ]
          },
          {
            "level": "5.4",
            "lesson": "Predicts the spontaneity of chemical reactions",
            "periods": 5,
            "topics": [
              "Entropy (S) and entropy change (ΔS)",
              "Gibbs energy (G) and Gibbs energy change (ΔG)",
              "Relationship between ΔG, ΔH and ΔS",
              "ΔG = ΔH –TΔS",
              "Standard Gibbs energy change G0 and standard entropy change ΔS0",
              "Relationship between G0, H0 and S0",
              "ΔG0 = ΔH0 -TΔS0",
              "Determination of spontaneity of a reaction using ΔG",
              "ΔG = 0, equilibrium",
              "ΔG< 0, spontaneous",
              "ΔG> 0, non spontaneous"
            ]
          }
        ]
      },
      {
        "id": "ch06",
        "title": "Chemistry of s, p and d Block Elements",
        "periods": 64,
        "levels": [
          {
            "level": "6.1",
            "lesson": "Investigates the properties of elements in the s block",
            "periods": 10,
            "topics": [
              "Occurrence of s block elements (only Na, k, Mg and Ca)",
              "Reactions of selected s block elements",
              "with water",
              "with air/ O 2",
              "with N 2",
              "with H 2",
              "with acids",
              "Comparison of the reactions of sblock metals with air, water and acids",
              "Identification of elements of compounds by the flame test (Li, Na, K, Ca, Ba, Sr)"
            ]
          },
          {
            "level": "6.2",
            "lesson": "Investigates the properties of elements and compounds of p block",
            "periods": 23,
            "topics": [
              "occurrence of p block elements (only C, N, O)",
              "p block elements (groups 13- 18)",
              "Properties of selected elements and their compounds",
              "Aluminium",
              "Aluminium oxide",
              "Amphoteric properties of aluminium and aluminium oxide",
              "Electron deficiency of aluminium chloride",
              "Carbon",
              "Allotropes of carbon (diamond, graphite and fullarin.",
              "Oxides of carbon",
              "Oxoacids of carbon",
              "Nitrogen",
              "Oxidation numbers of nitrogen in nitrogen containing compounds",
              "Acyclic oxoacids and oxides",
              "Reactions of HNO with metals and 3 nonmetals (Mg, Cu, C, S)",
              "Ammonia",
              "Oxidizing and reducing properties ( with Na, Mg,Cl , CuO) 2",
              "Ammonium salts",
              "Thermal decomposition of ammonium salts. (halides, NO -,NO -,CO 2- ,SO 2- 3 2 3 4 ,Cr O 2-) 2 7",
              "Oxygen and sulphur",
              "Allotropes",
              "Acyclic oxoacids (H SO , H SO , 2 4 2 3 H S O ) 2 2 3",
              "Reactions of H SO (with metals, C 2 4 and S)",
              "Compounds containing oxygen and sulphur",
              "Amphiprotic property of water",
              "Oxidizing and reducing properties of H O , H S, SO 2 2 2 2",
              "Halogens",
              "Reactions of chlorine with copper , iron and ammonia",
              "Displacement reactions of halogens with other halide ions",
              "Disproportionation of chlorine with water and NaOH",
              "Disproportionation of chlorate(I) ion",
              "Oxoacids of chlorine",
              "Halides",
              "Acidity of hydrogen halides in aqueous media",
              "Noble gases",
              "Fluorides of xenon",
              "Identification of anions",
              "halides, SO 2-, SO 2-, S O 2-, S2-, 4 3 2 3 CO 2-, NO−, NO− (except F-) 3 3 2",
              "Showing the presence of nitrogen in air by experiment",
              "Identification of halides",
              "Standardization of solution of thiosulphate ions using KIO and KI 3",
              "Identification of ammonia gas and ammonium salts (with litmus, HCl, Nessler’s reagent)"
            ]
          },
          {
            "level": "6.3",
            "lesson": "Investigates the properties of compounds and their trends associated with s and p block elements.",
            "periods": 8,
            "topics": [
              "Trends shown by compounds of s block elements down the groups.",
              "Comparing solubility of hydroxides, carbonates, bicarbonates, nitrites, nitrates, halides, sulphides, sulphities , chromates, phosphates, oxalates and sulphates of s block elements",
              "Comparing thermal stability of nitrates, bicarbonates and carbonates of s block elements",
              "Trends shown by compounds of s and p block elements across the period and down the group",
              "Acid/base/ amphoteric nature of oxides and hydroxides accross the 3rd period.",
              "Reactions of hydrides and halides with water across the third period",
              "Reactions of halides with water down the group 15",
              "Testing the solubility of salts of s block elements",
              "Testing the thermal stability of nitrates, and carbonates of s block elements"
            ]
          },
          {
            "level": "6.4",
            "lesson": "Investigates properties of elements of d block and their variation across the period",
            "periods": 6,
            "topics": [
              "Occurence and uses of some d block elements and their cmpounds (Cu, Fe and Ti)",
              "Comparison of the following properties of d block elements with s and p block elements",
              "Electron configurations and variable oxidation states",
              "Electronegativity",
              "Metallic properties",
              "Catalytic action",
              "Ability to form coloured compounds",
              "Identification of the colours of complex ions in aqueous medium"
            ]
          },
          {
            "level": "6.5",
            "lesson": "Investigates properties of compounds of the d block.",
            "periods": 8,
            "topics": [
              "Acidic/basic/amphoteric nature of oxides of chromium and manganese",
              "Oxoanions of chromium and manganese",
              "CrO 2-, Cr O 2- and MnO - ions as 4 2 7 4 oxidizing agents",
              "Determination of the concentration of a ferrous ion solution using acidified potassium permanganate",
              "Determination of the concentration of KMnO solution using standard 4 acidified K C O solution. 2 2 4"
            ]
          },
          {
            "level": "6.6",
            "lesson": "Investigates properties of complex compounds of the d block",
            "periods": 9,
            "topics": [
              "Complex compounds of ions of Cr, Mn, Fe, Co, Ni and Cu formed with the following mono-dentate ligands and their colours",
              "H O, 2",
              "Cl-",
              "Names of above complex using IUPAC rules",
              "Reactions of cations ( Cr3+, Mn2+, Fe2+, Fe3+ Co2+, Ni2+, Cu2+, Zn2+ ) with NaOH and NH (aq) (ammine complexes of Mn2+, 3 Fe3+ and Cr3+ are not required)",
              "Observing the colours of the complexes of Cu(II), Ni(II) and Co(II) with hydrochloric acid and ammonia",
              "Observing the different colours of oxidation states (+2,+4,+6,+7) of manganese containing compounds using redox reactions",
              "Identification of Ni2+, Fe2+, Fe3+, Cu2+ and Cr3+ ions using NaOH and NH 3"
            ]
          }
        ]
      },
      {
        "id": "ch07",
        "title": "Basic Concepts of Organic Chemistry",
        "periods": 17,
        "levels": [
          {
            "level": "7.1",
            "lesson": "Investigates the importance of organic chemistry as a special field of chemistry",
            "periods": 2,
            "topics": [
              "Introduction to organic chemistry",
              "Reasons for the presence of a large number of organic compounds",
              "Importance of organic compounds in day to day life"
            ]
          },
          {
            "level": "7.2",
            "lesson": "Investigates the variety of organic compounds in terms of the functional groups",
            "periods": 2,
            "topics": [
              "Variety of organic compounds",
              "Aliphatic (acyclic) hydrocarbons and aromatic hydrocarbons (benzene and substituted benzenes only)",
              "Alkyl halides and aryl halides",
              "Alcohols and phenols",
              "Ethers",
              "Aldehydes and ketones",
              "Carboxylic acids",
              "Acid chlorides",
              "Esters",
              "Amides",
              "Aliphatic amines and aryl amines",
              "Amino acids"
            ]
          },
          {
            "level": "7.3",
            "lesson": "Names simple aliphatic organic compounds.",
            "periods": 6,
            "topics": [
              "Trivial names of common organic compounds",
              "Rules of IUPAC nomenclature applicable to compounds within the following structural limits",
              "The number of carbon atoms in the main carbon chain should not exceed six.",
              "Only saturated, unbranched and unsubstituted side chains of C should be connected to the main chain.",
              "The total number of C-C double bonds and triple bonds of an unsaturated compound should not exceed one.",
              "The C-C double bond or triple bond is not considered a substituent but is a part of the main chain.",
              "The number of substituent groups on the main carbon chain should not exceed two.",
              "Only the following groups should be present as substituent groups.-F, -Cl, -Br, -I, -CH , -CH CH , -OH, -NH , 3 2 3 2 -NO , -CN,-CHO, >C=O 2",
              "Only the following groups should be present as the principal functional group. -OH, -CHO, >C=O, - COOH, -COX, -COOR, -NH , 2 -CONH 2",
              "The principal functional group should not occur more than once(nomenclature of aromatic compounds will not be tested)"
            ]
          },
          {
            "level": "7.4",
            "lesson": "Investigates the different possible arrangements of atoms in molecules having the same molecular formula.",
            "periods": 7,
            "topics": [
              "Isomerism",
              "Constitutional (structural) isomers",
              "Chain isomers",
              "Position isomers",
              "Functional group isomers",
              "Stereoisomers",
              "Diastereomers (illustrated by geometrical isomers only)"
            ]
          }
        ]
      },
      {
        "id": "ch08",
        "title": "Hydrocarbons and Halohydrocarbons",
        "periods": 46,
        "levels": [
          {
            "level": "8.1",
            "lesson": "Investigates the structure,physical properties and nature of bonds of aliphatic hydrocarbons. (only acyclic aliphatic compounds are considered)",
            "periods": 5,
            "topics": [
              "Types of hydrocarbons",
              "Alkanes",
              "Alkenes",
              "Alkynes",
              "Homologous series",
              "Physical properties",
              "Intermolecular forces",
              "Melting points and boiling points",
              "Hybridization of carbon atoms in organic compounds (sp3, sp2 and sp)",
              "Geometrical shapes of alkanes, alkenes and alkynes"
            ]
          },
          {
            "level": "8.2",
            "lesson": "Investigates and compares the chemical reactions of alkanes, alkenes and alkynes in terms of their structures\\",
            "periods": 14,
            "topics": [
              "Reactions of alkanes",
              "Lack of reactivity of alkanes towards common reagents",
              "Reactions with free radicals",
              "Substitution reactions with chlorine",
              "Mechanism of chlorination of methane",
              "Homolytic cleavage of bonds",
              "Free radicals as reaction intermediates",
              "Reactions of alkenes",
              "Electrophilic additions as characteristic reactions of alkenes",
              "Addition of hydrogen halides to simple alkenes and its mechanism",
              "Carbocations as reactive intermediates",
              "Relative stability of primary, secondary and tertiary carbocations",
              "Anomalous behaviour of HBr in the presence of peroxides (mechanism is not necessary)",
              "Addition of bromine to simple alkenes",
              "Mechanism of addition of bromine to propene",
              "Addition of sulphuric acid and the hydrolysis of the addition product",
              "Catalytic addition of hydrogen",
              "Reactions of alkenes with cold alkaline KMnO (Bayer's test) 4",
              "Reactions of alkynes",
              "Electrophilic additions as characteristic reactions of alkynes",
              "Addition of bromine",
              "Addition of hydrogen halide",
              "Addition of water in the presence of mercuric ions and sulphuric acid",
              "Catalytic addition of hydrogen including partial hydrogenation",
              "Acidic nature of alkynes with terminal hydrogen explained by the nature of bonding",
              "Reactions of alkynes with terminal hydrogen",
              "Na and NaNH 2",
              "Ammonical CuCl",
              "Ammonical AgNO 3",
              "Observing reactions of alkenes and alkynes with alkaline KMnO and 4 bromine water.",
              "Observing reactions of terminal alkynes with ammonical silver nitrate and ammonical cuprous chloride."
            ]
          },
          {
            "level": "8.3",
            "lesson": "Investigates the nature of bonding in benzene",
            "periods": 3,
            "topics": [
              "Structure of benzene",
              "Hybridization of carbon atoms",
              "Delocalization of electrons",
              "Concept of resonance",
              "Stability of benzene"
            ]
          },
          {
            "level": "8.4",
            "lesson": "Analyses the stability of benzene in terms of its characteristic reactions",
            "periods": 7,
            "topics": [
              "Preference for substitution reactions over addition reactions",
              "Electrophilic substitution reactions as characteristic reactions of benzene",
              "Nitration and its mechanism",
              "Alkylation and its mechanism",
              "Acylation and its mechanism",
              "Halogenation in the presence of FeX 3 and its mechanism (X = Cl, Br)",
              "Resistance to oxidation",
              "Oxidation of alkyl benzene (except tertiary) and acylbenzene using H+/ KMnO and H+/K Cr O 4 2 2 7",
              "Difficulty of hydrogenation compared to alkenes",
              "Catalytic hydrogenation of benzene"
            ]
          },
          {
            "level": "8.5",
            "lesson": "Recognizes the directing abilityof substituent groups of monosubstituted benzene",
            "periods": 5,
            "topics": [
              "Ortho, para directing groups -OH, -NH , -NHR, -R, -Cl, -Br, -OCH 2 3",
              "Meta directing groups -COOH, -CHO, -COR, -NO 2 (explanation is not necessary)"
            ]
          },
          {
            "level": "8.6",
            "lesson": "Investigates the structure and polar nature of C-X bond and reactions of alkyl halides",
            "periods": 9,
            "topics": [
              "Classification",
              "Primary, secondary, tertiary",
              "Polar nature of the C-X bond (X=F, Cl, Br,I)",
              "Physical properties (melting point, boiling point, solubility)",
              "Nucleophilic substitution reactions of alkyl halides",
              "Elimination as a competing reaction",
              "Hydroxide ions, cyanide ion, acetylide, alkynide ion, alkoxide ion as nucleophiles",
              "Comparison of non-reactivity of aryl halides and vinyl halides with alkyl halides.",
              "Reaction of alkyl halides with magnesium (preparation of Grignard reagent)",
              "The need for anhydrous conditions",
              "Nature of the metal-carbon bond",
              "Reactions of Grignard reagent with proton donors,",
              "Water",
              "Acids",
              "Alcohols and phenols",
              "Amines",
              "Alkynes with acidic ‘H’ atoms"
            ]
          },
          {
            "level": "8.7",
            "lesson": "Analyses the nucleophilic substitution reactions of alkylhalides in terms of the timing of bond making and bond breaking steps",
            "periods": 3,
            "topics": [
              "One step reaction (Bond making and bond breaking steps take place simultaneously. No reaction intermediates are formed.)",
              "Two step reaction (Bond breaking step takes place first. A carbocation is formed as a reaction intermediate. In the second step nucleophile forms a bond with the carbocation)"
            ]
          }
        ]
      },
      {
        "id": "ch09",
        "title": "Oxygen Containing Organic Compounds",
        "periods": 46,
        "levels": [
          {
            "level": "9.1",
            "lesson": "Investigates the structure, polar nature of carbonoxygen bond and oxygen-hydrogen bond and reactions of alcohols",
            "periods": 8,
            "topics": [
              "Classification of alcohols",
              "Primary, secondary and tertiary",
              "Physical properties",
              "Boiling point",
              "Solubility in water and common organic solvents",
              "Reactions involving cleavage of O-H bond",
              "Reaction with sodium (Acidic nature of hydrogen bonded to oxygen)",
              "Reaction with carboxylic acid (Acylation of alcohols to give esters)",
              "Nucleophilic substitution reactions involving cleavage of C-O bond",
              "Reaction with",
              "HBr and HI",
              "PCl₃ / PBr₃",
              "PCl₅",
              "Reactions with ZnCl₂ and conc. HCl acid (Lucas test)(Explained by the relative stability of the carbocation formed by the cleavage of C-O bond ) - Reaction of benzyl alcohol is not necessary",
              "Elimination reaction with concentrated sulphuric acid or Al₂O₃ (dehydration to give alkenes)",
              "Oxidation with",
              "H+/KMnO₄",
              "H+/K₂Cr₂O₇",
              "Pyridiniumchlorochromate (primary alcohols to aldehydes and secondary alcohols to ketones)",
              "Testing properties of alcohols"
            ]
          },
          {
            "level": "9.2",
            "lesson": "Analyses the reactions of phenol in terms of its carbon-oxygen bond and oxygen-hydrogen bond",
            "periods": 4,
            "topics": [
              "Structure of hydroxy benzene, the simplest phenol",
              "Higher acidity of phenols compared to alcohols",
              "Reactions of phenols with",
              "sodium metal",
              "sodium hydroxide",
              "Non reactivity of phenols under conditions where alcohols undergo nucleophilic substitution reactions",
              "Testing properties of phenol"
            ]
          },
          {
            "level": "9.3",
            "lesson": "Investigates the effect of the -OH group on the reactivity of the benzene ring in phenol",
            "periods": 2,
            "topics": [
              "Electrophilic substitution reactions",
              "Bromination",
              "Nitration"
            ]
          },
          {
            "level": "9.4",
            "lesson": "Investigates the polar nature and unsaturated nature of > C=O bond in aldehydes and ketones as exemplified by their reactions",
            "periods": 16,
            "topics": [
              "Nucleophilic addition reactions as characteristic reactions of aldehydes and ketones",
              "Reaction with HCN and its mechanism",
              "Reaction with Grignard reagent and its mechanism",
              "Reaction with 2,4-dinitrophenyl hydrazine (2,4-DNP or Brady’s reagent) (Explained as a nucleophilic addition followed by dehydration / Detailed mechanism is not necessary.)",
              "Self-condensation reactions of aldehydes and ketones in the presence of sodium hydroxide",
              "Reduction of aldehydes and ketones by NaBH₄ or LiAlH₄ followed by hydrolysis (Detailed mechanism and intermediate products are not necessary)",
              "Reaction with Zn(Hg)/concentrated HCl (Clemmenson reduction of carbonyl group to methylene group)",
              "Oxidation of aldehydes",
              "By ammonical silver nitrate (Tollens’ reagent)",
              "By Fehling’s solution",
              "By H+/KMnO₄",
              "By H+/K₂Cr₂O₇ (Compare with the non reactivity of ketones)",
              "Tests for aldehydes and ketones"
            ]
          },
          {
            "level": "9.5",
            "lesson": "Compares the structure and properties of carboxylic acids with the other oxygen containing organic compounds",
            "periods": 10,
            "topics": [
              "Physical properties -Importance of H- bonding",
              "Melting points/ Boiling points",
              "Solubility in water and common organic solvents (Presence of dimeric structures)",
              "Comparison of the reactivity pattern of a -COOH group with >C=O group in aldehydes and ketones and -OH group in alcohols and phenols",
              "Reaction involving cleavage of the O - H bond",
              "Acidic nature of H bonded to O in carboxylic acids",
              "Comparison of acidic properties of carboxylic acids with that of alcohols and phenol, based on the relative stability of their conjugate base",
              "Reactions with",
              "Na",
              "NaOH",
              "NaHCO₃ / Na₂CO₃",
              "Reactions involving cleavage of the C - O bond",
              "Reaction with PCl₃ or PCl₅",
              "Reaction with alcohol",
              "Reduction of carboxylic acids with LiAlH₄",
              "Testing the properties of carboxylic acids"
            ]
          },
          {
            "level": "9.6",
            "lesson": "Investigates the characteristic reactions of acid derivatives",
            "periods": 6,
            "topics": [
              "Acid chloride",
              "Reaction with aqueous sodium hydroxide and its mechanism",
              "Reactions with",
              "Water",
              "Ammonia",
              "Primary amines",
              "Alcohols",
              "Phenol",
              "Esters",
              "Reaction with dilute mineral acids",
              "Reaction with aqueous sodium hydroxide",
              "Reaction with Grignard reagent",
              "Reduction by LiAlH₄",
              "Amides",
              "Reaction with aqueous sodium hydroxide",
              "Reduction with LiAlH₄"
            ]
          }
        ]
      },
      {
        "id": "ch10",
        "title": "Nitrogen Containing Organic Compounds",
        "periods": 14,
        "levels": [
          {
            "level": "10.1",
            "lesson": "Analyses amines and aniline in terms of their characteristic reactions and properties",
            "periods": 8,
            "topics": [
              "Types of amines",
              "Aliphatic and aromatic amines",
              "Primary amines",
              "Secondary amines",
              "Tertiary amines",
              "Aniline as an aromatic amine",
              "Reaction of aniline with bromine",
              "Reactions of primary amines (only)",
              "with alkyl halides",
              "with aldehydes and ketones",
              "with acid chlorides",
              "with nitrous acid"
            ]
          },
          {
            "level": "10.2",
            "lesson": "Compares and contrasts the basicity of amines with other organic compounds",
            "periods": 2,
            "topics": [
              "Basicity of amines compared to alcohols",
              "Comparison of the basicity of primary aliphatic amines with that of aniline",
              "Basicity of amines compared to amides"
            ]
          },
          {
            "level": "10.3",
            "lesson": "Investigates the reactions of diazonium salts",
            "periods": 4,
            "topics": [
              "Reactions in which the diazonium group is replaced by an atom or another group",
              "Reactions with",
              "water",
              "hypophosphorous acid",
              "CuCl",
              "CuCN",
              "CuBr",
              "KI",
              "Reactions in which the diazonium ion acts as an electrophile",
              "Coupling reaction with phenol",
              "Coupling reaction with 2 – naphthol"
            ]
          }
        ]
      },
      {
        "id": "ch11",
        "title": "Chemical Kinetics",
        "periods": 41,
        "levels": [
          {
            "level": "11.1",
            "lesson": "Introduces reaction rate and determines the factors affecting the rate of chemical reactions",
            "periods": 6,
            "topics": [
              "Rate of a reaction",
              "Rate in terms of concentration aA + bB → cC + dD",
              "Rate of reaction with respect to reactant A (ΔC ) −| A | ( ) Δt",
              "Rate of reaction with respect to product =",
              "Factors affecting the rate of chemical reactions",
              "Temperature",
              "Concentration /pressure",
              "Physical nature (surface area of reactants)",
              "Catalysts"
            ]
          },
          {
            "level": "11.2",
            "lesson": "Uses molecular kinetic theory to explain the effect of factors affecting the rate of chemical reactions",
            "periods": 6,
            "topics": [
              "Energy diagram for a single step reaction",
              "Activation energy",
              "Requirements to be satisfied by reactant molecules for the occurrence of a reaction",
              "Collision of molecules",
              "An appropriate orientation",
              "Surmounting the activation energy",
              "Effect of temperature on reaction rate"
            ]
          },
          {
            "level": "11.3",
            "lesson": "Controls the rate of a reaction by appropriately manipulating the concentration of reactants.",
            "periods": 16,
            "topics": [
              "Ways of express the rate of reaction",
              "Initial rate",
              "Instantaneous rate",
              "Average rate",
              "Effect of concentration on reaction rate",
              "Rate law, order with respect to components, order of a reaction (overall order)",
              "Rate constant",
              "Classification of reactions based on order (zeroth order, first order and second order only)",
              "Half life for a first order reaction and its graphical representation (Equation is not required)",
              "Methods to determine the order of a reaction and rate constant",
              "Initial rate method",
              "Experimental determination of the effect of acid concentration on the reaction rate between Mg and acids reaction",
              "Experimental determination of the effect of concentration on the reaction rate between Na S O and 2 2 3 HNO reaction 3"
            ]
          },
          {
            "level": "11.4",
            "lesson": "Investigates the effect of physical nature and catalysts on reaction rate",
            "periods": 2,
            "topics": [
              "Explanations of physical nature and catalysts on reaction rate"
            ]
          },
          {
            "level": "11.5",
            "lesson": "Uses reaction mechanisms to describe the rate of chemical reactions.",
            "periods": 11,
            "topics": [
              "Elementary reactions",
              "Multistep reactions",
              "Energy diagrams",
              "Transition state and intermediates",
              "Rate determining step and its effect on the rate of overall reaction",
              "Experimental determination of the order of reaction with respect to Fe3+ for the reaction between Fe3+ and I -"
            ]
          }
        ]
      },
      {
        "id": "ch12",
        "title": "Equilibrium",
        "periods": 94,
        "levels": [
          {
            "level": "12.1",
            "lesson": "Quantitatively determines the macroscopic properties of systems with the help of the concept of equilibrium",
            "periods": 19,
            "topics": [
              "Systems in equilibrium (dynamic processes and reversibility)",
              "Systems in equilibrium (heterogeneous and homogeneous)",
              "Chemical",
              "Ionic",
              "Solubility",
              "Phase",
              "Electrode",
              "Equilibrium law",
              "Equilibrium constant",
              "Chemical equilibrium",
              "K K and Q p c",
              "K =K(RT)Δn p c",
              "Equilibrium point",
              "Factors affecting the equilibrium point",
              "Le - Chatelier Principle",
              "Experimental study of the characteristics of a dynamic equilibrium system using Fe3+ /SCN - system.",
              "Experimental study of the effect of temperature on the equilibrium system of NO and N O 2 2 4."
            ]
          },
          {
            "level": "12.2",
            "lesson": "Quantifies properties of ionic equilibrium systems related to weak acids, weak bases, acidic salts and basic salts",
            "periods": 26,
            "topics": [
              "Acids, bases and salts",
              "Theories of acids and bases",
              "Conjugate acids and bases",
              "Dissociation constants K , K , K w a b",
              "Ostwald law of dilution",
              "pH value",
              "Calculation of the pH value of acids (monobasic), bases (monoacidic)",
              "Calculation of the pH values of salts",
              "Acid – base titrations",
              "Simple calculations based on titrations",
              "Titration curves",
              "Theory of indicators",
              "Determination of the equivalence point (visual methods -using indicators only)",
              "Selection of suitable indicators for titrations based on pK values In",
              "Experimental determination of the acidic/basic/neutral nature of aqueous solutions of salts by testing pH",
              "Titration between Na CO and HCl 2 3 using phenolphthalein and methyl orange"
            ]
          },
          {
            "level": "12.3",
            "lesson": "Prepares buffer solutions according to the requirements",
            "periods": 12,
            "topics": [
              "Buffer solutions (qualitatively and quantitatively)",
              "Derivation of Henderson equation and its applications (monobasic and monoacidic systems only; calculations involving quadratic equations are not required.)",
              "pH of a buffer system"
            ]
          },
          {
            "level": "12.4",
            "lesson": "Quantifies properties of equilibrium systems related to sparingly soluble ionic compounds (Heterogeneous ionic equilibria)",
            "periods": 12,
            "topics": [
              "Solubility product and ionic product (K ) sp",
              "Precipitation",
              "Solubility",
              "Common ion effect",
              "Application in qualitative analysis of cations (group analysis)",
              "Experimental determination of the solubility product of Ca(OH) 2"
            ]
          },
          {
            "level": "12.5",
            "lesson": "Investigates how liquid - vapour equilibrium varies in single component systems. (Phase equilibria)",
            "periods": 4,
            "topics": [
              "Pure liquid systems",
              "Equilibrium between liquid and vapour",
              "Describing equilibrium in a liquidvapour system in terms of molecular motion",
              "Saturated vapour pressure and boiling point",
              "Variation of vapour pressure of water and other liquids with temperature",
              "Critical temperature",
              "Phase diagram of single xomponent system.",
              "Phase diagram of water",
              "Triple point",
              "Vapour pressure and boiling point"
            ]
          },
          {
            "level": "12.6",
            "lesson": "Investigates the variation of liquid - vapour equilibrium in binary liquid systems",
            "periods": 12,
            "topics": [
              "Liquid - Liquid systems",
              "Totally miscible liquid - liquid systems",
              "Raoult law",
              "Ideal solutions",
              "Nonideal solutions",
              "Phase diagrams for totally miscible liquid systems excluding azeotropes",
              "Vapour pressure – composition variation graphs",
              "Temperature – composition phase diagrams and fractional distillation"
            ]
          },
          {
            "level": "12.7",
            "lesson": "Investigates the distribution of substances between two immiscible liquid systems",
            "periods": 9,
            "topics": [
              "Totally immiscible liquidliquid systems",
              "Partition coefficient",
              "Experimental determination of distribution coefficient of ethanoic acid between water and 2 -butanol"
            ]
          }
        ]
      },
      {
        "id": "ch13",
        "title": "Electrochemistry",
        "periods": 33,
        "levels": [
          {
            "level": "13.1",
            "lesson": "Uses conductivity to understand the nature of solutes and their concentration in an aqueous solution.",
            "periods": 4,
            "topics": [
              "Tupes of electrolytes",
              "Conductance (1/R)",
              "Conductivity (as reciprocal of resistivity) l k = AR",
              "Factors affecting conductivity",
              "Nature of solute: Aqueous solutions of strong, weak and non electrolytes, molten electrolytes.",
              "Concentration",
              "Temperature"
            ]
          },
          {
            "level": "13.2",
            "lesson": "Investigates electrodes in equilibrium and electrode reactions related to them",
            "periods": 6,
            "topics": [
              "Reversible electrodes in equilibrium and electrode reactions",
              "Metal - metal ions",
              "Metal - insoluble salts",
              "Gas electrodes (O , H , Cl ) 2 2 2",
              "Redox electrodes eg. - Pt(s)|Fe3+(aq),Fe2+(aq)"
            ]
          },
          {
            "level": "13.3",
            "lesson": "Determines the properties of electrochemical cells.",
            "periods": 15,
            "topics": [
              "Liquid junction",
              "Salt bridge",
              "Separator",
              "Cells without a liquid junction",
              "Electro chemical cells",
              "Cell reactions",
              "Electromotive force of a cell",
              "Electrode potential (E)",
              "Standard electrode potential (E°) E° = E° - E° cell (Cathode) (Anode) (Nernst equation is not required)",
              "Different types of practical cells",
              "Daniel cell",
              "Electrochemical series",
              "Properties of elements in relation to their position in the series",
              "Relationship between position of metals in the electrochemical series and their occurrence and extraction",
              "Experimental determination of the relative position of commonly available metals in the electrochemical series.",
              "Preparation of standard Ag(s), AgCl(s)/Cl-(aq)electrode."
            ]
          },
          {
            "level": "13.4",
            "lesson": "Identifies the requirements to be fulfilled in the process of electrolysis and carries out related calculations using Faraday constant.",
            "periods": 8,
            "topics": [
              "Principles of electrolysis",
              "Electrolysis of water",
              "Electrolysis of aqueous CuSO / 4 CuCl using copper electrodes 2",
              "Electrolysis of aqueous CuSO using 4 platinum electrodes",
              "Electrolysis of aqueous NaCl/ Na SO using carbon electrodes 2 4",
              "Electrolysis of molten NaCl (principle only)",
              "Application of Faraday constant to electrochemical calculations"
            ]
          }
        ]
      },
      {
        "id": "ch14",
        "title": "Industrial Chemistry and Environmental Pollution",
        "periods": 65,
        "levels": [
          {
            "level": "14.1",
            "lesson": "Investigates the production and uses of elements and compounds of s block",
            "periods": 11,
            "topics": [
              "Basic factors to be considered for designing a chemical industry",
              "Selection of raw materials",
              "Production of",
              "magnesium from bittern solution (Dow process)",
              "NaOH (membrane cell method)",
              "soap",
              "Na CO - Solvay process 2 3",
              "Preparation of a soap sample in the laboratory"
            ]
          },
          {
            "level": "14.2",
            "lesson": "Investigates the production and uses of the compounds and elements of p block elements",
            "periods": 8,
            "topics": [
              "Production and uses of",
              "Ammonia (Haber process)",
              "Nitric acid (Ostwald process)",
              "Sulphuric acid (Contact process)"
            ]
          },
          {
            "level": "14.3",
            "lesson": "Investigates production and uses of d-block elements and their compounds",
            "periods": 4,
            "topics": [
              "Production and uses of titanium dioxide from rutile (chloride process).",
              "Production and uses of iron using blast furnance"
            ]
          },
          {
            "level": "14.4",
            "lesson": "Investigates the chemistry of polymeric substances",
            "periods": 8,
            "topics": [
              "Addition and condensation polymers and polymerization processes",
              "Polythene, Polyvinyl chloride (PVC),polystyrene, teflon",
              "Polyesters and nylon",
              "Bakelite",
              "Plastic additives",
              "Natural polymers",
              "Structure, properties and uses of natural rubber (NR)",
              "Coagulation of rubber latex and prevention of coagulation",
              "NR vulcanization"
            ]
          },
          {
            "level": "14.5",
            "lesson": "Investigates some chemical industries based on plant materials",
            "periods": 12,
            "topics": [
              "Some plant based industries - ethanol, vinegar, biodiesel",
              "Extraction and separation of compounds from plants by steam distillation (essential oils)(structural formulae of specific compounds will not be tested)",
              "Uses of ethanol, vinegar essential oils and biodieseal",
              "Extracting cinnamon oil from cinnamon leaves by steam distillation",
              "Preparation of and biodiesel",
              "Determination of the percentage of acetic acid in vinegar"
            ]
          },
          {
            "level": "14.6",
            "lesson": "Chemistry of the air pollution by industrial emissions.",
            "periods": 7,
            "topics": [
              "Air quality parameters (COx,NOx,SOx,CxHy, particulars matter in air)",
              "Acid rains",
              "Photochemical smog",
              "Ozone layer depletion",
              "Global warming"
            ]
          },
          {
            "level": "14.7",
            "lesson": "Chemistry of water pollution by industrial discharges",
            "periods": 15,
            "topics": [
              "Water quality parameters (pH, temperature conductivity, turbibity, hardness, dissolved oxygen (DO), chemical oxygen demand (COD),of water.",
              "Eutrophication by NO - and PO 3− 3 4 mainly caused by excessive use of fertilizers",
              "Dissolved organic compounds effluent from industries (e.g. latex industry)",
              "Heavy metal ions (Cd, As, Pb, Hg)",
              "Chemical oxygen demand (COD) and dissolved oxygen(DO)",
              "Thermal pollution",
              "Acidity /Basicity",
              "Turbidity and hardness of water",
              "Determination of dissolved oxygen level in water by Winkler method"
            ]
          }
        ]
      }
    ]
  },
  "maths": {
    "units": [
      {
        "id": "mp01",
        "part": "Combined Maths I (Pure)",
        "title": "Analyses the system of real numbers",
        "periods": 2,
        "levels": [
          {
            "level": "1.1",
            "lesson": "Classifies the set of real numbers",
            "periods": 1,
            "topics": [
              "Historical evolution of the number system",
              "Notations for sets of numbers , + , , ', , +",
              "Geometrical representatimon of real numbers Number line."
            ]
          },
          {
            "level": "1.2",
            "lesson": "Uses surds or decimals to describe real numbers",
            "periods": 1,
            "topics": [
              "m o",
              "CDecimal representation of a real number Decimals, infinite decimals, · recurring decimals, and non-recurrring decimals",
              "Simplification of expressions involving surds"
            ]
          }
        ]
      },
      {
        "id": "mp02",
        "part": "Combined Maths I (Pure)",
        "title": "Analyses single variable functions",
        "periods": 4,
        "levels": [
          {
            "level": "2.1",
            "lesson": "Review of functions",
            "periods": 2,
            "topics": [
              "Intuitive idea of a function Constants, Variables · Expressions involving relationships · between two variables Functions of a single variable · Functional notation · Domain, codomain and range · One - one functions · Onto functions · Inverse functions"
            ]
          },
          {
            "level": "2.2",
            "lesson": "Reviews types of functions",
            "periods": 2,
            "topics": [
              "Types of functions Constant functions, linear functions, · piece-wise functions, modulus (absolute value) function",
              "Graph of a function",
              "Composite functions"
            ]
          }
        ]
      },
      {
        "id": "mp03",
        "part": "Combined Maths I (Pure)",
        "title": "Analyses quadratic functions",
        "periods": 25,
        "levels": [
          {
            "level": "3.1",
            "lesson": "Explores the properties of quadratic functions",
            "periods": 10,
            "topics": [
              "m",
              "Quadratic functions m Definition of a quadratic function f(x)≡oax2 +bx+c; a, b, c∈ ; Cand a≠0 Completing the square · Discriminent",
              "Properties of a quadratic function Greatest value, least value · Existence / non-existence of real · zeros Graphs of quadratic functions"
            ]
          },
          {
            "level": "3.2",
            "lesson": "Interprets the roots of a quadratic equation",
            "periods": 15,
            "topics": [
              "Roots of a quadratic equation Sum and product of the roots · Equations whose roots are · symmetric expressions of the roots of a quadratic equation Nature of roots using discriminant · Condition for two quadratic · equations to have a common root Transformation of quadratic · equations"
            ]
          }
        ]
      },
      {
        "id": "mp04",
        "part": "Combined Maths I (Pure)",
        "title": "Manipulates Polynomial functions",
        "periods": 2,
        "levels": [
          {
            "level": "4.1",
            "lesson": "Explores polynomials of a single variable",
            "periods": 1,
            "topics": [
              "Polynomials of single variable polynomials Terms, coefficients, degree, · leading term, leading coefficient"
            ]
          },
          {
            "level": "4.2",
            "lesson": "Applies algebraic operations to polynomials",
            "periods": 1,
            "topics": [
              "m m",
              "o Addition, subtraction, multiplication, C division and long division",
              "Division algorithm",
              "Synthetic division",
              "Remainder theorem",
              "Factor theorem and its converse",
              "Solution of polynomial equations"
            ]
          },
          {
            "level": "4.3",
            "lesson": "Solves problems using Remainder theorem, Factor theorem and its converse",
            "periods": null,
            "topics": []
          }
        ]
      },
      {
        "id": "mp05",
        "part": "Combined Maths I (Pure)",
        "title": "Resolves rational functions into partial fractions",
        "periods": 6,
        "levels": [
          {
            "level": "5.1",
            "lesson": "Resolves rational function into partial fractions",
            "periods": 6,
            "topics": [
              "Rational functions Proper and improper rational · functions",
              "Partial fractions of rational functions With distinct linear factors in the · e denominator m With recurring linear factors in the · denomminator With quadratic factors in the · o denominator (Up to 4 unknowns)",
              "C",
              "The index laws",
              "Logarithmic laws of base",
              "Change of base"
            ]
          }
        ]
      },
      {
        "id": "mp07",
        "part": "Combined Maths I (Pure)",
        "title": "Solves inequalities involving real numbers",
        "periods": 14,
        "levels": [
          {
            "level": "7.1",
            "lesson": "States basic properties of inequalities",
            "periods": 4,
            "topics": [
              "Basic properties of inequalities including trichotomy law",
              "Numerical inequalities Representing inequalities on the real · number line Introducting intervals using · inequalities"
            ]
          },
          {
            "level": "7.2",
            "lesson": "Analyses inequalities",
            "periods": 4,
            "topics": [
              "m m",
              "Inequalities involving simple algebraic o functions C Manipulation of linear, quadratic and · rational inequalities Finding the solutions of the above · inequalities algebraically · graphically"
            ]
          },
          {
            "level": "7.3",
            "lesson": "Solves inequalities involving modulus (absolute value) function",
            "periods": 6,
            "topics": [
              "Inequalities involving modulli (absolute value) Manipulation of simple inequalities · involving modulus (absolute value) sign Solutions of the above inequalities · algebraically · graphically"
            ]
          }
        ]
      },
      {
        "id": "mp08",
        "part": "Combined Maths I (Pure)",
        "title": "Uses relations involving angular measures",
        "periods": 2,
        "levels": [
          {
            "level": "8.1",
            "lesson": "States the relationship between radians and degres",
            "periods": 1,
            "topics": [
              "Angulur measure",
              "The angle and its sign convention",
              "Degree and radian measures"
            ]
          },
          {
            "level": "8.2",
            "lesson": "Solves problems involving arc length and area of a circular sector",
            "periods": 1,
            "topics": [
              "Length of a circular arc, S =rθ m",
              "Area of a circular sector, A= r2θ"
            ]
          }
        ]
      },
      {
        "id": "mp09",
        "part": "Combined Maths I (Pure)",
        "title": "Interpretes trigonometric funtions",
        "periods": 16,
        "levels": [
          {
            "level": "9.1",
            "lesson": "Describes basic trigonometric (circulrar) o functions F",
            "periods": 4,
            "topics": [
              "Basic trigonometric functions Definitions of the six basic trigono · metric functions , domain and range"
            ]
          },
          {
            "level": "9.2",
            "lesson": "Derives values of basic trigonometric functions at commonly used angles",
            "periods": 1,
            "topics": [
              "Values of the circular functions of the angles π π π π 0, , , and 6 4 3 2"
            ]
          },
          {
            "level": "9.3",
            "lesson": "Derives the values of basic trigonometric functions at angles differing by odd multiples of π/2 and integer multiples of π",
            "periods": 3,
            "topics": [
              "trigonometric relations of the angle π 3π −θ, ±θ,π±θ, ±θ, 2π±θ 2 2 etc m m"
            ]
          },
          {
            "level": "9.4",
            "lesson": "Describes the behaviorur of o basic trigonometric F functions graphically",
            "periods": 4,
            "topics": [
              "o C",
              "Graphs of the basic trigonometric functions and their periodic properties"
            ]
          },
          {
            "level": "9.5",
            "lesson": "Finds general solutions",
            "periods": 4,
            "topics": [
              "General solutions of the form sinθ=sinα, cosθ=cosα and tanθ=tanα"
            ]
          }
        ]
      },
      {
        "id": "mp10",
        "part": "Combined Maths I (Pure)",
        "title": "Manipulates trigonometric identities",
        "periods": 14,
        "levels": [
          {
            "level": "10.1",
            "lesson": "Uses Pythagorean identities",
            "periods": 4,
            "topics": [
              "Pythagorean identities Trigonometric identities"
            ]
          },
          {
            "level": "10.2",
            "lesson": "Solves trigonometric problems using sum and difference formulae",
            "periods": 2,
            "topics": [
              "m",
              "Sum and diofference formulae Applications involving sum and · difference formulae"
            ]
          },
          {
            "level": "10.3",
            "lesson": "Solves trigonomeotric F problems using product-sum and sum-product formulae",
            "periods": 5,
            "topics": [
              "C r",
              "Productsum, sum-product formulae Applications involving product-sum, · and sum - product formulae"
            ]
          },
          {
            "level": "10.4",
            "lesson": "Solves trigonometric problems using Double angles, Triple angles and Half angles",
            "periods": 3,
            "topics": [
              "Double angle, triple angle and half angle formulae",
              "solutions of equations of the form acosθ+bsinθ=c , where a,b,c∈"
            ]
          }
        ]
      },
      {
        "id": "mp11",
        "part": "Combined Maths I (Pure)",
        "title": "Applies sine rule and cosine rule to solve trigonometric problems",
        "periods": 7,
        "levels": [
          {
            "level": "11.1",
            "lesson": "States and proves sine rule and cosine rule",
            "periods": 1,
            "topics": [
              "Sine rule and cosine rule"
            ]
          },
          {
            "level": "11.2",
            "lesson": "Applies sine rule and cosine rule",
            "periods": 6,
            "topics": [
              "Problems involving sine rule and cosine rule"
            ]
          }
        ]
      },
      {
        "id": "mp12",
        "part": "Combined Maths I (Pure)",
        "title": "Solves problems involving inverse trigonometric functions",
        "periods": 6,
        "levels": [
          {
            "level": "12.1",
            "lesson": "Describes inverse trigonometric functions",
            "periods": 2,
            "topics": [
              "m o",
              "InveCrse trigonometric functions",
              "P rincipal values r",
              "Sketching graphs of inverse trigonometric functions sin-1, cos-1, tan-1"
            ]
          },
          {
            "level": "12.2",
            "lesson": "Represents inverse functions graphically",
            "periods": null,
            "topics": []
          },
          {
            "level": "12.3",
            "lesson": "Solves problems involving inverse trigonometric functions",
            "periods": 4,
            "topics": [
              "Problems involving inverse trigonometric functions"
            ]
          }
        ]
      },
      {
        "id": "mp13",
        "part": "Combined Maths I (Pure)",
        "title": "Determines the limit of a function",
        "periods": 16,
        "levels": [
          {
            "level": "13.1",
            "lesson": "Explains the limit of a function",
            "periods": 2,
            "topics": [
              "Intuitive idea of lim f(x)=l , where a,l∈ x→a"
            ]
          },
          {
            "level": "13.2",
            "lesson": "Solves problems using the theorems on limits",
            "periods": 3,
            "topics": [
              "m",
              "Basic theorems on limits and their applications"
            ]
          },
          {
            "level": "13.3",
            "lesson": "Uses the limit lim(x→a) [(xⁿ − aⁿ) / (x − a)] = n·aⁿ⁻¹ to solve problems",
            "periods": 3,
            "topics": [
              "( xn −an )",
              "Proof of lim| |=nan−1, x→a( x−a ) where n is a rational number and its applications"
            ]
          },
          {
            "level": "13.4",
            "lesson": "Uses the limit lim(x→0) (sin x / x) = 1 to solve problems",
            "periods": 3,
            "topics": [
              "Sandwich theorem (without Proof)",
              "Proof of (sinx) lim | | =1 and its x→0( x ) applications"
            ]
          },
          {
            "level": "13.5",
            "lesson": "Interprets one sided limits",
            "periods": 2,
            "topics": [
              "Intuitive idea of one sided limit",
              ": Right hand limit and left hand limit lim f (x), lim f (x) x→a+ x→a−"
            ]
          },
          {
            "level": "13.6",
            "lesson": "Find limits at infinity and its applications to find limit of rational functions",
            "periods": 2,
            "topics": [
              "Limit of a rational function as x→±∞ Horizontal asymptotes"
            ]
          },
          {
            "level": "13.7",
            "lesson": "Interprets infinite limits",
            "periods": 1,
            "topics": [
              "m m o",
              "CInfinite limits Vertical asymptotes using one · sided limits",
              "Intuitive idea of continuity"
            ]
          },
          {
            "level": "13.8",
            "lesson": "Interprets continuity at a point",
            "periods": null,
            "topics": []
          }
        ]
      },
      {
        "id": "mp14",
        "part": "Combined Maths I (Pure)",
        "title": "Differentiates functions using suitable methods",
        "periods": 22,
        "levels": [
          {
            "level": "14.1",
            "lesson": "Describes the idea of derivative of a function",
            "periods": 6,
            "topics": [
              "Derivative as the slope of tangent line",
              "Derivative as a limit",
              "Derivative as a rate of change"
            ]
          },
          {
            "level": "14.2",
            "lesson": "Determines the derivatives from the first principles",
            "periods": 5,
            "topics": [
              "Derivatives from the first principles m xn, where n is a rational number · m Basic trigonometric functions · Functions formed by elementary · algebraic operations of the above"
            ]
          },
          {
            "level": "14.3",
            "lesson": "States and uses the o theorems on differentiation F",
            "periods": 3,
            "topics": [
              "o C r",
              "Theorems on differentiation Constant multiple rule · Sum rule · Product rule · Quotient rule · Chain rule",
              "Derivatives of inverse trigonometric functions"
            ]
          },
          {
            "level": "14.4",
            "lesson": "Differentiates inverse trigonometric functions",
            "periods": null,
            "topics": []
          },
          {
            "level": "14.5",
            "lesson": "Describes natural exponential function and find its derivative r",
            "periods": 2,
            "topics": [
              "The properties of natural exponential function d ( ex) =ex · dx Graph of ex m · m o",
              "C",
              "Properties of natural logarithmic function Definition of natural logarithmic · function, lnx or log x(x>0), e as the inverse function of ex, its domain and range d 1 (ln x)= , for x > 0 · dx x Graph of lnx",
              "Definition of ax and its derivative"
            ]
          },
          {
            "level": "14.6",
            "lesson": "Describes naturaol logarithmic functioFn",
            "periods": null,
            "topics": []
          },
          {
            "level": "14.7",
            "lesson": "Differentiates implicit functions and parametric functions",
            "periods": 6,
            "topics": [
              "Intuitive idea of implicit functions and parametric functions",
              "Diferentiation involving Implicit functions and parametric equation including parametric forms at parabola x2 y2 y2 = 4 ax and clipse + =1 a2 b2 m and hyperabola o",
              "C r",
              "Successive differentiation",
              "Derivatives of higher order"
            ]
          },
          {
            "level": "14.8",
            "lesson": "Obtains derivatives of higher order",
            "periods": null,
            "topics": []
          }
        ]
      },
      {
        "id": "mp15",
        "part": "Combined Maths I (Pure)",
        "title": "Analyses the behaviour of a function using derivatives",
        "periods": 15,
        "levels": [
          {
            "level": "15.1",
            "lesson": "Investigates the turning points using the derivative",
            "periods": 5,
            "topics": [
              "Stationary points",
              "Increasing / decreasing functions",
              "Maximum points (local), minimum points (local)",
              "Point to inflection m",
              "First derivative test and second m derivative test o C"
            ]
          },
          {
            "level": "15.2",
            "lesson": "Investigates the concavity",
            "periods": 2,
            "topics": [
              "Concavity and points of inflection"
            ]
          },
          {
            "level": "15.3",
            "lesson": "Sketches curves",
            "periods": 4,
            "topics": [
              "Sketching curves only (including horizontal and vertical asymptotes)"
            ]
          },
          {
            "level": "15.4",
            "lesson": "Applies derivatives for practical situations",
            "periods": 4,
            "topics": [
              "Optimization problems"
            ]
          }
        ]
      },
      {
        "id": "mp16",
        "part": "Combined Maths I (Pure)",
        "title": "Find indefinite and definite Integrales of functions",
        "periods": 21,
        "levels": [
          {
            "level": "16.1",
            "lesson": "Deduces indefinite Integral using anti-derivatives",
            "periods": 3,
            "topics": [
              "Integration as the reverse process of differentiation (anti - derivatives of a function)"
            ]
          },
          {
            "level": "16.2",
            "lesson": "Uses theorems on integration",
            "periods": 2,
            "topics": [
              "Theorems of integration"
            ]
          },
          {
            "level": "16.3",
            "lesson": "Review the basic properties of a definite integral using the fundamental theorem of calculus",
            "periods": 2,
            "topics": [
              "m m",
              "Fundameontal Theorem of Calculus",
              "C Intuitive idea of the definite integral",
              "Definite integral and its properties",
              "Evaluation of definite integrals",
              "Indefinite integrals of functions of the form f′(x) ; where f′(x) is the f(x) derivative of f (x) with respect to x"
            ]
          },
          {
            "level": "16.4",
            "lesson": "Integrates rational functions using appropriate methods",
            "periods": null,
            "topics": []
          },
          {
            "level": "16.5",
            "lesson": "Integrates trigonometric expressions using trigonometric identities",
            "periods": 3,
            "topics": [
              "Use of partial fractions",
              "Use of trigonometric identities 0000000000"
            ]
          },
          {
            "level": "16.6",
            "lesson": "Uses the method of substitution for integration",
            "periods": 4,
            "topics": [
              "Integration by substitution"
            ]
          },
          {
            "level": "16.7",
            "lesson": "Solve problems using integration by parts",
            "periods": 3,
            "topics": [
              "m",
              "Integration by parts"
            ]
          },
          {
            "level": "16.8",
            "lesson": "Determines the area of a region bounded by curves using integration",
            "periods": 4,
            "topics": [
              "Uses of integration Area under a curve · Area between two curves",
              "b",
              "Use of the formulae ∫π ( f (x))2 dx a to find the volume of revolution"
            ]
          },
          {
            "level": "16.9",
            "lesson": "Determines the volume of revolution",
            "periods": null,
            "topics": []
          }
        ]
      },
      {
        "id": "mp17",
        "part": "Combined Maths I (Pure)",
        "title": "Uses the rectangular system of Cartesian axes and geometrical results",
        "periods": 1,
        "levels": [
          {
            "level": "17.1",
            "lesson": "Finds the distance between two points on the Cartesian plane",
            "periods": 1,
            "topics": [
              "Rectangular Cartesian coordinates Rectangular Cartesian system · m m Distance between two points · o C",
              "Coordinates of the point that divides a line segment joining two given points in a given ratio internally",
              "externally"
            ]
          },
          {
            "level": "17.2",
            "lesson": "Finds Co-ordinates of the point dividing the straight line segment joining two given points in a given ratio",
            "periods": null,
            "topics": []
          }
        ]
      },
      {
        "id": "mp18",
        "part": "Combined Maths I (Pure)",
        "title": "Interprets the straight line in terms of Cartesian co-ordinates",
        "periods": 15,
        "levels": [
          {
            "level": "18.1",
            "lesson": "Derives the equation of a straight line",
            "periods": 5,
            "topics": [
              "Straight line Inclination (angle), gradient (slope) · Intercepts on the x and yaxes · Various forms of equation of a · straight line"
            ]
          },
          {
            "level": "18.2",
            "lesson": "Derives the equation of a straight line passing through the point of intersection of two given non parallel straight lines",
            "periods": 2,
            "topics": [
              "m",
              "Point of intersmection of two non parallel straight ines o",
              "The equation of the straight line pass- C ing through the point of intersection of two given non parallel straight lines",
              "The condition that the two given points are on the same or opposite sides of a given straight line"
            ]
          },
          {
            "level": "18.3",
            "lesson": "Describe the relative position of two points with respect to a given straight line",
            "periods": null,
            "topics": []
          },
          {
            "level": "18.4",
            "lesson": "Finds the angle between two straight lines",
            "periods": 2,
            "topics": [
              "Angle between two straight lines",
              "The relationship between the gradients of pairs of parallel lines perpendicular lines"
            ]
          },
          {
            "level": "18.5",
            "lesson": "Derives the perpendicular distance from a given point to a given straight line",
            "periods": 6,
            "topics": [
              "Parametric equation of a straight line",
              "Perpendicular distance from a point to a straight line",
              "Equations of bisectors of the angles between two intersecting straight lines"
            ]
          }
        ]
      },
      {
        "id": "mp19",
        "part": "Combined Maths I (Pure)",
        "title": "Applies the principle of Mathematical Induction as a type of proof for Mathematical results for positive integers",
        "periods": 5,
        "levels": [
          {
            "level": "19.1",
            "lesson": "Uses the principle of Mathematical Induction",
            "periods": 5,
            "topics": [
              "Principle of Mathematical Induction",
              "Applications involving divisibility, summation, and inequalities"
            ]
          }
        ]
      },
      {
        "id": "mp20",
        "part": "Combined Maths I (Pure)",
        "title": "Finds sums of elementary series",
        "periods": 5,
        "levels": [
          {
            "level": "20.1",
            "lesson": "Describes finite series and their properties",
            "periods": 4,
            "topics": [
              "Sigma notation",
              "Σ(Ur + Vr) = ΣUr + ΣVr (r = 1 to n)",
              "Σ(k·Ur) = k·ΣUr (r = 1 to n, where k is a constant)"
            ]
          },
          {
            "level": "20.2",
            "lesson": "Finds sums of elementary series",
            "periods": 5,
            "topics": [
              "Arithmetric series and geometric series n n n",
              "Σr, Σr2,Σr3 and their applications r=1 r=1 r=1"
            ]
          }
        ]
      },
      {
        "id": "mp21",
        "part": "Combined Maths I (Pure)",
        "title": "Investigates infinite series",
        "periods": 11,
        "levels": [
          {
            "level": "21.1",
            "lesson": "Sums series using various methods",
            "periods": 8,
            "topics": [
              "m m o",
              "Summation of series C Method of differences · Method of partial fractions · Principle of Mathematical Induction"
            ]
          },
          {
            "level": "21.2",
            "lesson": "Uses partial sum to detemine convergence and divergence",
            "periods": 3,
            "topics": [
              "Sequences",
              "Partial sums",
              "Concept of convergence and divergence",
              "Sum to infinity",
              "Sequences"
            ]
          }
        ]
      },
      {
        "id": "mp22",
        "part": "Combined Maths I (Pure)",
        "title": "Explores the binomial expansion for positive integral indices",
        "periods": 9,
        "levels": [
          {
            "level": "22.1",
            "lesson": "Describes the basic properties of the binomial expansion",
            "periods": 3,
            "topics": [
              "Binomial theorem for positive integral indices Binomial coefficients, general term · Proof of the theorem using · mathematical Induction"
            ]
          },
          {
            "level": "22.2",
            "lesson": "Applies binomial theorem",
            "periods": 6,
            "topics": [
              "m o",
              "Relationships among the binomial C coefficients r",
              "Specific terms",
              "Imaginary unit",
              "Introduction of , the set of complex numbers",
              "Real part and imaginary part of a complex number",
              "Purely imaginary numbers",
              "Equality of two complex numbers"
            ]
          }
        ]
      },
      {
        "id": "mp23",
        "part": "Combined Maths I (Pure)",
        "title": "introduces algebraic operations on complex numbers",
        "periods": 16,
        "levels": [
          {
            "level": "23.2",
            "lesson": "introduces algebraic operations on complex numbers",
            "periods": 2,
            "topics": [
              "Algebraic operations on complex numbers z z +z , z −z , z ×z , 1 1 2 1 2 1 2 z (z 2 ≠0) 2"
            ]
          },
          {
            "level": "23.3",
            "lesson": "Proves basic properties of complex conjugate",
            "periods": 2,
            "topics": [
              "m m o",
              "Definition of z C",
              "Proofs of the following results: r z +z = z +z · 1 2 1 2 z −z = z −z · 1 2 1 2 z ×z = z ×z · 1 2 1 2 ( z ) ( z ) | 1 |=| 1 | · ( z ) ( z ) 2 2"
            ]
          },
          {
            "level": "23.4",
            "lesson": "Define the modulus of a complex number",
            "periods": 4,
            "topics": [
              "Definition of z , modulus of a complex number z",
              "Proves of the following results: z ×z = z × z · 1 2 1 2 z z 1 = 1 if z ≠0 · z z 2 2 2 2 z×z = z · 2 2 2 z +z = z +2Re(z ×z )+ z"
            ]
          },
          {
            "level": "23.5",
            "lesson": "Illustrates algebraic operations geometrically using the Argand diagram",
            "periods": 4,
            "topics": [
              "The Argand diagram",
              "Representing z = x+iy by the point (x, y)",
              "Geometrical representatiomns of z +z , z −z , z, λz 1 2 1 m2 where λ∈ o",
              "CPolar form of a non zero complex number",
              "Definition of arg (z)",
              "Definiting Arg z , principal value of the argument z is the value of θ satisfying −π<θ≤π",
              "Geometrical representation of z z ×z , 1 ;z ≠0 · 1 2 z 2 2 r(cosα+isinα), where · α∈ , r > 0 λz +μz 1 2 , where λ, μ∈ · λ+μ and λ+μ≠0",
              "proof of the triangle inequality z +z ≤ z + z 1 2 1 2",
              "Deduction of reverse triangle inequality m z − z ≤ z −z 1 2 1 m2",
              "o C",
              "State and prove of the DeMovier’s Theorem",
              "Elementary applications of DeMovier’s theorem"
            ]
          },
          {
            "level": "23.6",
            "lesson": "Uses De Moivre’s theorem",
            "periods": 3,
            "topics": [
              "De Moivre’s theorem for integral and rational indices",
              "Roots of complex numbers"
            ]
          },
          {
            "level": "23.7",
            "lesson": "Identifies locus / region of a variable complex number",
            "periods": 4,
            "topics": [
              "Locus of z−z =k and z−z ≤k · 0 0 Arg(z−z )=α a n d · 0 Arg(z−z )≤α 0 where−π≤α≤π and z is fixed 0 z−z = z−z , where z and z · 1 2 1 2 are given distinct complex numbers"
            ]
          }
        ]
      },
      {
        "id": "mp24",
        "part": "Combined Maths I (Pure)",
        "title": "Uses permutations and combinations as mathematica models for sorting and arranging",
        "periods": 62,
        "levels": [
          {
            "level": "24.1",
            "lesson": "Defines factorial l 24.2 Explains fundamental principles of counting",
            "periods": 1,
            "topics": [
              "Definition of n ! , the factorial n for n∈ + or n = 0. General form · Recursive relation",
              "Techniques regarding the principles of counting"
            ]
          },
          {
            "level": "24.3",
            "lesson": "Use of permutations as a technique of solving o mathematical problems F",
            "periods": 6,
            "topics": [
              "Permutations rDefinition · The notation nP and the formulae · r When 0≤r ≤n; γ∈Z+"
            ]
          },
          {
            "level": "24.4",
            "lesson": "Uses combinations as a technique of solving mathematical problems",
            "periods": 55,
            "topics": [
              "Combinations Definition · Define asnC and finds a formulae · r for nC r m Distinction between permutation and · combination"
            ]
          }
        ]
      },
      {
        "id": "mp25",
        "part": "Combined Maths I (Pure)",
        "title": "Manipulates matrices",
        "periods": 8,
        "levels": [
          {
            "level": "25.1",
            "lesson": "Describes basic properties of o matrices F",
            "periods": 2,
            "topics": [
              "o C",
              "Definition and notation Elements, rows, columns · Size of a matrix · Row matrix, column matrix, · square matrix, null matrix",
              "Equality of two matrices",
              "Meaning of λAwhere λ is a scalar Properties of scaler product · Definition of addition · Properties of addition",
              "Subtractions of matrices",
              "Multiplication of matrices Compatibility · Definition of multiplication · Properties of multiplication"
            ]
          },
          {
            "level": "25.2",
            "lesson": "Explains special cases of square matrices",
            "periods": 2,
            "topics": [
              "m Square matrices Order of a square matrix · Identity matrix, diagonal matrix, · symmetric r matrix, skew symmetric matrix Triangular matrices (upper, lower )",
              "Transpose of a matrix Definition and notation",
              "Inverse of a matrix Only for 2×2 matrices"
            ]
          },
          {
            "level": "25.3",
            "lesson": "Describes the transpose and the inverse of a matrix",
            "periods": null,
            "topics": []
          },
          {
            "level": "25.4",
            "lesson": "Uses matrices to solve simultaneous equations",
            "periods": 4,
            "topics": [
              "Solution of a pair of linear equations with two variables Solutions graphically · The existence of a unique · solutions, infinitely many solutions and no solutions graphically"
            ]
          }
        ]
      },
      {
        "id": "mp26",
        "part": "Combined Maths I (Pure)",
        "title": "Interprets the Cartesian equation of a circle",
        "periods": 3,
        "levels": [
          {
            "level": "26.1",
            "lesson": "Finds the Cartesian equation of a circle r o 27.1 DescrFibes the position of a straight line relative to a circle",
            "periods": 3,
            "topics": [
              "Equation of a circle with origin as the cetre and a given radius",
              "Equation of a circle with a given centre and radius m m o",
              "C",
              "Conditions that a circle and a straight line intersects, touches or do not intersect",
              "Equation of the tangent to a circle at a point on circle"
            ]
          }
        ]
      },
      {
        "id": "mp27",
        "part": "Combined Maths I (Pure)",
        "title": "Finds the equations of tangents drawn to a circle from an external point.",
        "periods": 10,
        "levels": [
          {
            "level": "27.2",
            "lesson": "Finds the equations of tangents drawn to a circle from an external point.",
            "periods": 3,
            "topics": [
              "Equation tangent drawn to a circle from an external point",
              "length of tangent drawn from an extenal point to a circle",
              "Equation of chord of contact"
            ]
          },
          {
            "level": "27.3",
            "lesson": "Derives the general equation of a circle passing through point of intersection of a given straight line and a given circle",
            "periods": 2,
            "topics": [
              "The equation of a circle passing through the points of intersection of a straight line and a circle"
            ]
          },
          {
            "level": "27.4",
            "lesson": "Describes the position of two circles",
            "periods": 3,
            "topics": [
              "m Position of two circles Intersection of two circles · CNon-intersection of two circles · Two circles touching externally · rTwo circles touching internally · One circle lying within the other"
            ]
          },
          {
            "level": "27.5",
            "lesson": "Finds the condition for two circle to intersect orthogonally",
            "periods": 2,
            "topics": [
              "Condition for two circles to enter seet orthogonaly"
            ]
          }
        ]
      },
      {
        "id": "ma01",
        "part": "Combined Maths II (Applied)",
        "title": "Manipulates Vectors",
        "periods": 8,
        "levels": [
          {
            "level": "1.1",
            "lesson": "Investigates vectors",
            "periods": 3,
            "topics": [
              "Introduction of scalar quantities and scalars",
              "Introduction of vector quantities and vectors",
              "Magnitude and direction of am vector",
              "Vector notation m Algebraic, Geometric · o Null vector",
              "C Notation for magnitude (modulus) of a vector",
              "Equality of two vectors",
              "Triangle law of vector addition",
              "Multiplying a vector by a scalar",
              "Defining the difference of two vectors as a sum",
              "Unit vectors",
              "Parallel vectors Condition for two vectors to be · parallel",
              "Addition of three or more vectors",
              "Resolution of a vector in any directions"
            ]
          },
          {
            "level": "1.2",
            "lesson": "Constructs algebraic system for vectors r 1.3 Applies positoion vectors to solvFe problems",
            "periods": 1,
            "topics": [
              "m m",
              "laws for vector addition and multiplication by a scaler",
              "o C",
              "Position vectors",
              "Introduction of iand j",
              "Position vector relative to the 2D Cartesian Co-ordinate system",
              "Application of the following results If a and b are non - zero and · non - parallel vectors and if λa+μb=0 then λ=0 and μ=0"
            ]
          },
          {
            "level": "1.4",
            "lesson": "Interprets scalar and vector product",
            "periods": 4,
            "topics": [
              "Definition of scalar product of two vectors",
              "Properties of scalar product a×b =b×a (Commutative law) · a×(b+c) =a×b + a×c(Distributive · m law)",
              "Conditiomn for two non-zerovectors to be perpendicular o C",
              "Introduction of k",
              "Definition of vector product of two vectors",
              "Properties of vector product a∧b = −b∧a"
            ]
          }
        ]
      },
      {
        "id": "ma02",
        "part": "Combined Maths II (Applied)",
        "title": "Uses systems of coplanar forces",
        "periods": 87,
        "levels": [
          {
            "level": "2.1",
            "lesson": "Explains forces acting on a particle",
            "periods": 2,
            "topics": [
              "Concept of a particle",
              "Concept of a force and its representation",
              "Dimension and unit of force",
              "Types of forces",
              "Resultant force"
            ]
          },
          {
            "level": "2.2",
            "lesson": "Explains the action of two forces acting on a particle",
            "periods": 4,
            "topics": [
              "Resultant of two forces",
              "Parallelogram law of forces",
              "Equilibrium under two forces",
              "m Resolution of a force in two given directions · in two directions perpendicular to · o each other C"
            ]
          },
          {
            "level": "2.3",
            "lesson": "Explains the action of a systems of coplanar forces acting on a particle.",
            "periods": 4,
            "topics": [
              "Define coplanar forces acting on a particle",
              "Resolving the system of coplanar forces in two directions perpendicular to each other",
              "Resultant of the system of coplanar forces method of resolution of forces · graphical method",
              "Conditions for equilibrium null resultant vector · R = Xi+Y j = 0 Vector sum = 0 or, equivalently,, · m X =0 and Y =0 Completion of Polygon of forces"
            ]
          },
          {
            "level": "2.4",
            "lesson": "Explains equilibrium of a particle under the action of three forces.",
            "periods": 5,
            "topics": [
              "m o",
              "Triangle Law C",
              "Lami’s Theorem r",
              "Problems involving Lami’s theorem"
            ]
          },
          {
            "level": "2.5",
            "lesson": "Explains the Resultant of coplanar forces acting on a rigid body",
            "periods": 4,
            "topics": [
              "Concept of a rigid body Principle of transmission of forces · Explaining the translational and · rotational effect of a force m Forces acting on a rigid body · Defining them moment of a force · about a point o Dimension and unit of moment C · Physical meaning of moment · Magnitude and sense of moment of · a force about a point Geometric interpretation of moment",
              "General principle about moment of forces Algebraic sum ofthe moments of the · component forces about a point on the plane of a system of coplanar forces is equvalent to moment of the resultant force about that point"
            ]
          },
          {
            "level": "2.6",
            "lesson": "Explains the effect of two parallel coplanar forces acting on a rigid body",
            "periods": 6,
            "topics": [
              "Resultant of two forces When the two forces are not parallel · When the two forces are parallel and · like When two forces of unequal · magnitude are parallel and unlike m",
              "Equilibrium under two forces",
              "o Introduction of a couple",
              "C Moment of a couple Magnitude and sense of the moment r · of a couple The moment of a couple is · independent of the point about which the moment is taken",
              "Equivalence of two coplanar couples",
              "Equilibrium under two couples",
              "Composition of coplanar couples"
            ]
          },
          {
            "level": "2.7",
            "lesson": "Analyses a system of coplanar forces acting on a rigid body",
            "periods": 8,
            "topics": [
              "A force (F) acting at a point is equivalent to a force F acting at any given point together with a couple",
              "Reducing a system of coplanar forces to a single force R acting at a given point m together with a couple of moment G",
              "m Magnitude, direction and line of action of the resoultant",
              "CConditions for the reduction of system of coplanar forces to a single force: · R ≠ 0 ( X≠0 or Y≠0) a couple : · R=0 ( X=0 and Y=0) and G ≠ 0 equilibrium · R=0 (X=0 andY=0) and G=0 Single force at other point :R ≠ 0, · G ≠ 0",
              "Problems involving equlibrium of rigid bodies under the action of coplanar forces"
            ]
          },
          {
            "level": "2.8",
            "lesson": "Explains the Equillibrium of three coplanar forces acting on a rigid body",
            "periods": 8,
            "topics": [
              "All forces must be either concurrent or all parallel",
              "Use of Triangle Law of forces and its · converse Lami’s theorem · Cotangent rule m · Geometrical properties · Resolving in two perpendicular · directions"
            ]
          },
          {
            "level": "2.9",
            "lesson": "Investigates the efofect of friction F",
            "periods": 10,
            "topics": [
              "o C r",
              "Introduction of smooth and rough surfaces",
              "Frictional force and its nature",
              "Advantages and disadvantages of friction",
              "Limiting frictional force",
              "Laws of friction",
              "Coefficient of friction",
              "Angle of friction",
              "Problems involving friction"
            ]
          },
          {
            "level": "2.10",
            "lesson": "Applies the properties of systems of coplanar forces to investigate equilibrium involving smooth joints",
            "periods": 10,
            "topics": [
              "Types of simple joints",
              "Distinguish a movable joint and a rigid joint",
              "Forces acting at a smooth joint",
              "Applications involving jointed rods"
            ]
          },
          {
            "level": "2.11",
            "lesson": "Determines the stresses in the rods of a framework with smoothly jointed rods",
            "periods": 8,
            "topics": [
              "Frameworks with light rods",
              "Conditions for the equilibrium at each joint at the framework Bow’s notation and stress · diagram Calculation of stresses"
            ]
          },
          {
            "level": "2.12",
            "lesson": "Applies various techniques to determine the centre of mass oof symmetricaFl uniform bodies",
            "periods": 4,
            "topics": [
              "m o",
              "C Definition of centre of mass",
              "Centre of mass of a plane body r symmetrical about a line Uniform thin rod · Uniform rectangular lamina · Uniform circular ring · Uniform circular disc",
              "Centre of mass of a body symmetrical about a plane Uniform hollow or solid cylinder · Uniform hollow or solid sphere",
              "Use of thin rectangular stripes to find the centre of mass of a plane lamina and use of it in finding the centre of mass of the following lamina Uniform triangular lamina · Uniform lamina in the shape of a · parallelogram"
            ]
          },
          {
            "level": "2.13",
            "lesson": "Finds the centre of mass of simple geometrical bodies using integration",
            "periods": 6,
            "topics": [
              "Centre of mass of uniform continuous symmetric bodies Circular arc, circular sector",
              "The centre of mass of uniform symmetric bodies Hollow right circular cone · Solid right circular cone · Hollow hemisphere · Solid hemisphere · Segment of a hollow sphere · Segment of a solid sphere"
            ]
          },
          {
            "level": "2.14",
            "lesson": "Finds the centre of mass (centre of gravity) of composite bodies and remaining bodies",
            "periods": 4,
            "topics": [
              "Centre of mass of composite bodies",
              "Centre of mass of remaining bodies"
            ]
          },
          {
            "level": "2.15",
            "lesson": "Explains centre of gravity",
            "periods": null,
            "topics": [
              "Introduction of centre of gravity",
              "Coincidence of the centre of gravity and centre of mass"
            ]
          },
          {
            "level": "2.16",
            "lesson": "Determines the stability of bodies in equilibrium",
            "periods": 2,
            "topics": [
              "Stability of equilibrium of bodies resting on a plane"
            ]
          },
          {
            "level": "2.17",
            "lesson": "Determines the angle of inclination of suspended bodies",
            "periods": 2,
            "topics": [
              "problems involving suspended bodies"
            ]
          }
        ]
      },
      {
        "id": "ma03",
        "part": "Combined Maths II (Applied)",
        "title": "Applyes the Newtonian model to describe the instantaneous motion in a plane",
        "periods": 126,
        "levels": [
          {
            "level": "3.1",
            "lesson": "Uses graphs to solve problems involving motion in a straight line",
            "periods": 8,
            "topics": [
              "Distance and speed and their dimensions and units",
              "Average speed, instantaneous speed, uniform speed",
              "Position coordinates",
              "Displacement and velmocity and their dimensions and units o",
              "AveCrage velocity, instantaneous velocity, uniform velocity r",
              "Displacement - time graphs Average velocity between two · positions Instantaneous velocity at a point",
              "Average acceleration, its dimensions and units",
              "Instantaneous acceleration, uniform acceleration and retardation",
              "Velocity-time graphs",
              "Gradient of the velocity time graph is equal to the instantaneous acceleration at that instant",
              "The area signed between the time axis and the velocity time graph is equal to the displacement described during that time interval"
            ]
          },
          {
            "level": "3.2",
            "lesson": "Uses kinematic equations to solve problems involving motion in a straight line with constant acceleration",
            "periods": 8,
            "topics": [
              "Derivation of constant acceleration formulae Using definitions · Using velocity - time graphs · m ( u+v 1 2 2 2 ) |v=u+at, s= t, s=ut+ at , v =u +2as| ( 2 2 ) m",
              "Vertical motion under constant acceleration due to gravity C Use of graphs and kinematic · equations",
              "Frame of reference for one dimensional motion",
              "Relative motion in a straight line",
              "Principle of relative displacement, relative velocity and relative acceleration",
              "Use of kinematic equations and graphs when relative acceleration is constant"
            ]
          },
          {
            "level": "3.3",
            "lesson": "Investigates relative motion between bodies moving in a a straight line with constant accelerations",
            "periods": null,
            "topics": []
          },
          {
            "level": "3.4",
            "lesson": "Explains the motion of a particle on a plane.",
            "periods": 6,
            "topics": [
              "Position vector relative to the origin rof a moving particle",
              "Velocity and acceleration when the position vector is given as a function of time"
            ]
          },
          {
            "level": "3.5",
            "lesson": "Determines the relative motion of two particles moving on a plane",
            "periods": 6,
            "topics": [
              "Frame of reference",
              "Displacement, velocity and acceleration relative to a frame of reference",
              "Introduce relative motion of two particles moving on a plane",
              "Principles of relative displacement, relative velocity,and relative acceleration.",
              "Path of a particle relative to another particle",
              "Velocity of a particle relative to another particle"
            ]
          },
          {
            "level": "3.6",
            "lesson": "Uses principles of relative motion to solve real word problems",
            "periods": 10,
            "topics": [
              "Shortest distance between two particles and the time taken to reach the shortest distance",
              "The time taken and position when two bodies collide",
              "Time taken to describe a given path",
              "Use of vectors"
            ]
          },
          {
            "level": "3.7",
            "lesson": "Explains the motion of a projectile in a vertical plane",
            "periods": 8,
            "topics": [
              "Given the initial position and the initial velocity of a projected particle the horizontal and vertical components of (i) velocity (ii) displacement , after a time t",
              "Equation of the path of a projectile",
              "Maximum height",
              "Time of flight",
              "Horizontal range Two angles of projection which · give the same horizontal range Maximum Horizontal range",
              "m m o",
              "C r"
            ]
          },
          {
            "level": "3.8",
            "lesson": "Applies Newton’s laws to explain motion relative to an inertial frame",
            "periods": 15,
            "topics": [
              "Newton’s first law of motion",
              "concept of mass linear momentum and inertial frame of reference",
              "Newton’s second lawm of motion",
              "Absolute units and gravitional units of m force o",
              "Distinguish between weight and mass C",
              "Newton’s third law of motion",
              "Application of newton’s laws (under constant foce only)",
              "Bodies in contact and particales connected by light inextensible string"
            ]
          },
          {
            "level": "3.9",
            "lesson": "Interprets mechanical energy",
            "periods": 8,
            "topics": [
              "Definition of work work done by constant force Dimension and units of work",
              "Introduce energy,its dimensions and units m",
              "Kinetic energy as a type of mechanical m energy Definoition of kinetic energy of a Cparticle work energy equation for kinetic energy",
              "Disssipative and conservative forces",
              "Potential energy as a type of mechanical energy Definition of potential energy Definition of gravitational potential energy work energy equation for potential energy",
              "Definition of elastic potential energy",
              "Expression for the elastic potential energy",
              "The work done by a conservative force is independent of the path described",
              "Principle of conservation of mechanical energy and its applications"
            ]
          },
          {
            "level": "3.10",
            "lesson": "Solves problems involving power",
            "periods": 8,
            "topics": [
              "Definition of power its dimensions and units",
              "Tractive force( F) constant case only",
              "Definition and application of Power= tractive force x velocity ( P=F.V)De"
            ]
          },
          {
            "level": "3.11",
            "lesson": "Interprets the effect of an impulsive action",
            "periods": 5,
            "topics": [
              "m m",
              "Impulse aso a vector its dimension and C units r",
              "I = Δ (mv) Formula",
              "Loss of kinetic energy due to an impulsive actione"
            ]
          },
          {
            "level": "3.12",
            "lesson": "Uses Newton’s law of restitution to direct elastic impact",
            "periods": 10,
            "topics": [
              "Newton’s law of restitution",
              "Coefficient of restitution (e), 0<e≤1",
              "Perfect elasticity (e=1)",
              "Loss of energy when e<1",
              "Direct impact of two smooth elastic spheres",
              "Impact of a smooth elastic sphere moving perpendicular to a plane"
            ]
          },
          {
            "level": "3.13",
            "lesson": "Solves problems using the conservation of linear momentum",
            "periods": 4,
            "topics": [
              "Principle of conservation of linear momentum"
            ]
          },
          {
            "level": "3.14",
            "lesson": "Investigatesvelocity and acceleration for motion in circular",
            "periods": 6,
            "topics": [
              "Angular velocity ̇ and angular θ acceleration θ ̇̇ of a particle moving on a circle",
              "Velocity and acceleration of a particle moving on a circle"
            ]
          },
          {
            "level": "3.15",
            "lesson": "Investigates motion in a horizontal circle",
            "periods": 4,
            "topics": [
              "m m",
              "Motion of a particle attached to an end o Cof a light in extensible string whose other end is fixed, on a smooth horizontal plane",
              "Conical pendulum"
            ]
          },
          {
            "level": "3.16",
            "lesson": "Investigates the relevant principles for motion on a vertical circle",
            "periods": 10,
            "topics": [
              "Applications of law of conservation of energy",
              "uses the law F =ma",
              "Motion of a particle on the surface of a smooth sphere · inside the hollow smooth sphere · suspende from an inextensible,light · string attached to a fixed point threaded in a fixed smooth circular · vertical wire In a vertical tube"
            ]
          },
          {
            "level": "3.17",
            "lesson": "Analyses simple harmonic motion",
            "periods": 4,
            "topics": [
              "Definition of simple harmonic motion",
              "Characterstic equation of simple harmonic motion,and its solutions",
              "Velocity as a function of displacement m",
              "The amplitude and period",
              "Displacement ams a function of time",
              "Interpretation of simple harmonic o motion by uniform circular motion, C and finding time",
              "Using Hooke’s law Tension in a elastic string · Tension or thrust in a spring",
              "Simple harmonic motion of a particle under the action of elastic forces"
            ]
          },
          {
            "level": "3.18",
            "lesson": "Describes the nature of a simple harmonic motion on a horizontal line",
            "periods": null,
            "topics": []
          },
          {
            "level": "3.19",
            "lesson": "Describes the nature of a simple harmonic motion on a vertical line",
            "periods": 6,
            "topics": [
              "Simple harmonic motion of a particle on a vertical line under the action of elastic forces and its own weight",
              "Combination of simple harmonic motion and free motion under gravity"
            ]
          }
        ]
      },
      {
        "id": "ma04",
        "part": "Combined Maths II (Applied)",
        "title": "Applies mathematical models to analyse random events",
        "periods": 28,
        "levels": [
          {
            "level": "4.1",
            "lesson": "Interprets events of a random experiment",
            "periods": 4,
            "topics": [
              "Intuitive idea of probability",
              "Definition of a random experiment",
              "Definition of sample space and sample points Finite sample spacem · Infinite sample space · m",
              "Events o Definition · C Simple event, composite events, · null event complementary events, Union of two events, intersection of · two events Mutually exclusive events · Exhaustive events · Equally probable events · Event space"
            ]
          },
          {
            "level": "4.2",
            "lesson": "Applies probability models to solve problems on random events",
            "periods": 6,
            "topics": [
              "Classical definition of probability and its limitations",
              "Frequency approximation to probability, and its limitations",
              "Axiomatic definition of probability, and its importance",
              "Theorems on probability with proofs Let A and B be any two events in a · given sample space (i) P(A′)=1−P(A) where A′ is m the complementary event of A (ii) Addition rule P(A∪B)=P(A)+P(B)−P(A∩B) · If A⊆ B, then P(A)≤P(B)"
            ]
          },
          {
            "level": "4.3",
            "lesson": "Applies the conrcept of o conditional probability to F determine the probability of a random event under given conditions",
            "periods": 8,
            "topics": [
              "o C",
              "Definiton of conditional probability",
              "Theorems with proofs let A,B,B ,B 1 2 be any four events is a given sample space with P(A)>0. then (i) P ( ∅ A ) = 0 (ii) P ( B′ A ) =1 − P ( B A ) , (iii) P(B A)=P(B ∩B A)+P ( B ∩B/ A ) 1 1 2 1 2 (iv) P[(B ∪B ) A]=P(B A)+P(B A)− [ 1 2 ] 1 2 ( ) P B ∩B A) 1 2",
              "Multiplication rule",
              "If A,A are any two events in a given 1 2 sample space with P(A)>0 1 then P(A ∩A )=P(A )×P ( A A ) 1 2 1 2"
            ]
          },
          {
            "level": "4.4",
            "lesson": "Uses the probability model to determine the independence of two or three events",
            "periods": 4,
            "topics": [
              "Independence of two events",
              "Independence of three events",
              "Pairwise Independence",
              "Mutually Independence m m"
            ]
          },
          {
            "level": "4.5",
            "lesson": "Applies Bayes theorem",
            "periods": 6,
            "topics": [
              "o C r",
              "Partition of a sample space",
              "Theorem on total probability, with proof",
              "Baye’s Theorem"
            ]
          }
        ]
      },
      {
        "id": "ma05",
        "part": "Combined Maths II (Applied)",
        "title": "Applies scientific tools to develop decision making skills",
        "periods": 14,
        "levels": [
          {
            "level": "5.1",
            "lesson": "Introduces the nature of statistics",
            "periods": 1,
            "topics": [
              "Definition of statistics",
              "Descriptive statistics"
            ]
          },
          {
            "level": "5.2",
            "lesson": "Describes measures of central tendency",
            "periods": 3,
            "topics": [
              "m",
              "Arithmetric mean, mode and median m",
              "Ungrouped data",
              "Data wioth frequency distributions",
              "CGrouped data with frequency distributions",
              "Weighted arithmetric mean",
              "r",
              "Median, Quartiles and Percentiles for ungrouped and grouped data with frequency distributions BOX Plots"
            ]
          },
          {
            "level": "5.3",
            "lesson": "Interprets a frequency distribution using measures of relative positions",
            "periods": null,
            "topics": []
          },
          {
            "level": "5.4",
            "lesson": "Describes measure of dispersion",
            "periods": 8,
            "topics": [
              "Introduction to Measures of disper sion and their importancy",
              "Types of dispersion measurements Range · Inter Quartile range and Semi · inter - quartile range m mean deviation · o variance and standard deviation · C ungrouped data · rungrouped data with frequency · distributions group data with frequency · distributions",
              "pooled mean",
              "pooled variance",
              "z - score"
            ]
          },
          {
            "level": "5.5",
            "lesson": "Determines the shape of a distribution by using measures of skewness.",
            "periods": 2,
            "topics": [
              "Introduction to Measures of skewness",
              "Karl Pearson’s measures of skewness"
            ]
          }
        ]
      }
    ]
  },
  "biology": {
    "units": [
      {
        "id": "bi01",
        "title": "Introduction to Biology",
        "periods": 10,
        "levels": [
          { "level": "1.1", "lesson": "Scope of Biology and Diversity of Living Organisms", "periods": 5, "topics": ["Characteristics of living organisms", "Levels of biological organization", "Scientific method in biology"] },
          { "level": "1.2", "lesson": "Role of Biologists in Sustainable Development", "periods": 5, "topics": ["Food security & agriculture", "Health & disease prevention", "Conservation & biotechnology"] }
        ]
      },
      {
        "id": "bi02",
        "title": "Chemical and Cellular Basis of Life",
        "periods": 36,
        "levels": [
          { "level": "2.1", "lesson": "Biological Molecules and Water", "periods": 12, "topics": ["Properties of water", "Carbohydrates, lipids & proteins", "Nucleic acids (DNA & RNA)", "Vitamins & minerals"] },
          { "level": "2.2", "lesson": "Cell Structure, Organelles and Microscopy", "periods": 12, "topics": ["Prokaryotic vs eukaryotic cells", "Fluid mosaic model of plasma membrane", "Endomembrane system, mitochondria & chloroplasts"] },
          { "level": "2.3", "lesson": "Enzymes, Cell Cycle and Energy Transformations", "periods": 12, "topics": ["Enzyme kinetics & inhibition", "Mitosis & meiosis", "Photosynthesis & cellular respiration (ATP)"] }
        ]
      },
      {
        "id": "bi03",
        "title": "Evolution and Diversity of Organisms",
        "periods": 34,
        "levels": [
          { "level": "3.1", "lesson": "Origin of Life and Evolutionary Theories", "periods": 10, "topics": ["Biochemical evolution", "Lamarckism, Darwinism & Neo-Darwinism", "Speciation & natural selection"] },
          { "level": "3.2", "lesson": "Classification and Kingdom Diversity", "periods": 24, "topics": ["Three-domain classification", "Bacteria, Archaea & Protista", "Fungi, Plantae (Bryophyta to Angiospermae) & Animalia phyla"] }
        ]
      },
      {
        "id": "bi04",
        "title": "Plant Form and Function",
        "periods": 42,
        "levels": [
          { "level": "4.1", "lesson": "Plant Tissues, Primary and Secondary Growth", "periods": 14, "topics": ["Meristematic & permanent tissues", "Anatomy of root, stem & leaf", "Secondary thickening & wood formation"] },
          { "level": "4.2", "lesson": "Transport, Nutrition and Plant Growth Regulators", "periods": 16, "topics": ["Water potential & transpiration", "Phloem translocation (pressure-flow)", "Mineral nutrition & plant hormones (auxin, gibberellin, cytokinin, ABA, ethylene)"] },
          { "level": "4.3", "lesson": "Plant Reproduction and Stress Responses", "periods": 12, "topics": ["Alternation of generations", "Double fertilization in angiosperms", "Photoperiodism & plant defense"] }
        ]
      },
      {
        "id": "bi05",
        "title": "Animal Form and Function",
        "periods": 72,
        "levels": [
          { "level": "5.1", "lesson": "Animal Tissues, Nutrition and Gas Exchange", "periods": 18, "topics": ["Epithelial, connective, muscular & nervous tissues", "Human digestive system & absorption", "Respiratory organs, ventilation & oxygen dissociation"] },
          { "level": "5.2", "lesson": "Circulation, Immunity and Osmoregulation", "periods": 20, "topics": ["Human heart & cardiac cycle", "Innate & adaptive immunity", "Nephron structure, urine formation & homeostasis"] },
          { "level": "5.3", "lesson": "Nervous Coordination, Sensory Organs and Movement", "periods": 18, "topics": ["Action potential & synaptic transmission", "Brain structure, eye & ear", "Human skeleton & sliding filament theory"] },
          { "level": "5.4", "lesson": "Endocrine Regulation and Human Reproduction", "periods": 16, "topics": ["Hypothalamus-pituitary axis & feedback", "Gametogenesis, menstrual cycle & embryonic development"] }
        ]
      },
      {
        "id": "bi06",
        "title": "Genetics",
        "periods": 24,
        "levels": [
          { "level": "6.1", "lesson": "Mendelian Inheritance and Extensions", "periods": 12, "topics": ["Monohybrid & dihybrid crosses", "Incomplete dominance, codominance & multiple alleles", "Epistasis & polygenic inheritance"] },
          { "level": "6.2", "lesson": "Linkage, Sex-Linked Traits and Population Genetics", "periods": 12, "topics": ["Chromosome mapping & sex linkage", "Pedigree analysis & mutations", "Hardy-Weinberg equilibrium"] }
        ]
      },
      {
        "id": "bi07",
        "title": "Molecular Biology and Recombinant DNA Technology",
        "periods": 32,
        "levels": [
          { "level": "7.1", "lesson": "DNA Replication, Transcription and Translation", "periods": 16, "topics": ["Semiconservative replication & enzymes", "Genetic code, transcription & RNA processing", "Protein synthesis & lac operon regulation"] },
          { "level": "7.2", "lesson": "Recombinant DNA Technology and Applications", "periods": 16, "topics": ["Restriction enzymes, vectors & PCR", "Gel electrophoresis & DNA fingerprinting", "GMOs, gene therapy & biosafety"] }
        ]
      },
      {
        "id": "bi08",
        "title": "Environmental Biology",
        "periods": 28,
        "levels": [
          { "level": "8.1", "lesson": "Ecosystems, Energy Flow and Biomes", "periods": 14, "topics": ["Trophic levels & ecological pyramids", "Carbon & nitrogen cycles", "Tropical rainforest, mangrove & coral reef ecosystems of Sri Lanka"] },
          { "level": "8.2", "lesson": "Biodiversity Conservation and Global Change", "periods": 14, "topics": ["Endemism & IUCN Red List categories", "In-situ & ex-situ conservation", "Climate change, eutrophication & ozone depletion"] }
        ]
      },
      {
        "id": "bi09",
        "title": "Microbiology",
        "periods": 24,
        "levels": [
          { "level": "9.1", "lesson": "Diversity of Microorganisms and Laboratory Techniques", "periods": 12, "topics": ["Bacteria, fungi & viruses", "Sterilization, aseptic techniques & culture media"] },
          { "level": "9.2", "lesson": "Medical, Industrial and Environmental Microbiology", "periods": 12, "topics": ["Microbial diseases & antibiotics", "Fermentation, biofertilizers & wastewater treatment"] }
        ]
      },
      {
        "id": "bi10",
        "title": "Applied Biology",
        "periods": 18,
        "levels": [
          { "level": "10.1", "lesson": "Aquaculture, Ornamental Fish and Plant Tissue Culture", "periods": 9, "topics": ["Induced breeding & pond management", "Micropropagation & callus culture"] },
          { "level": "10.2", "lesson": "Vector Control, Nanotechnology and Forensic Biology", "periods": 9, "topics": ["Dengue & malaria integrated vector management", "Bionanotechnology & DNA forensics"] }
        ]
      }
    ]
  },
  "agriculture": {
    "units": [
      {
        "id": "ag01",
        "title": "Scope of Agriculture & Agro-Meteorology",
        "periods": 20,
        "levels": [
          { "level": "1.1", "lesson": "Agricultural Evolution and Agro-Ecological Zones", "periods": 10, "topics": ["Agro-ecological zones of Sri Lanka", "Weather elements & microclimate modification"] },
          { "level": "1.2", "lesson": "Sustainable Farming Systems", "periods": 10, "topics": ["Integrated farming & Chena transitions", "Home gardening & climate-smart agriculture"] }
        ]
      },
      {
        "id": "ag02",
        "title": "Soil Science and Soil Conservation",
        "periods": 32,
        "levels": [
          { "level": "2.1", "lesson": "Soil Formation, Physical and Chemical Properties", "periods": 16, "topics": ["Soil profile & horizons", "Texture, structure & porosity", "Soil pH, CEC & salinity"] },
          { "level": "2.2", "lesson": "Soil Fertility, Water Relations and Erosion Control", "periods": 16, "topics": ["Organic matter & soil microorganisms", "Soil moisture constants", "Mechanical & agronomic conservation"] }
        ]
      },
      {
        "id": "ag03",
        "title": "Plant Nutrition & Crop Production",
        "periods": 36,
        "levels": [
          { "level": "3.1", "lesson": "Essential Plant Nutrients and Fertilizer Management", "periods": 16, "topics": ["Macro & micronutrients", "Deficiency symptoms", "Inorganic vs organic fertilizers"] },
          { "level": "3.2", "lesson": "Agronomy of Field, Plantation & Horticultural Crops", "periods": 20, "topics": ["Land preparation & nursery management", "Rice, tea, rubber & coconut cultivation", "Protected agriculture & hydroponics"] }
        ]
      },
      {
        "id": "ag04",
        "title": "Plant Breeding, Propagation & Biotechnology",
        "periods": 26,
        "levels": [
          { "level": "4.1", "lesson": "Sexual and Vegetative Plant Propagation", "periods": 14, "topics": ["Seed germination & dormancy", "Grafting, budding & layering"] },
          { "level": "4.2", "lesson": "Crop Improvement and Tissue Culture", "periods": 12, "topics": ["Hybridization & selection", "Micropropagation & genetic engineering"] }
        ]
      },
      {
        "id": "ag05",
        "title": "Crop Protection (Pests, Diseases & Weeds)",
        "periods": 28,
        "levels": [
          { "level": "5.1", "lesson": "Insect Pests, Plant Pathogens and Weeds", "periods": 14, "topics": ["Insect life cycles & damage", "Fungal, bacterial & viral plant diseases", "Weed ecology & competition"] },
          { "level": "5.2", "lesson": "Integrated Pest Management (IPM)", "periods": 14, "topics": ["Biological & cultural control", "Safe pesticide handling & calibration"] }
        ]
      },
      {
        "id": "ag06",
        "title": "Post-Harvest Technology & Food Preservation",
        "periods": 22,
        "levels": [
          { "level": "6.1", "lesson": "Post-Harvest Losses and Value Addition", "periods": 11, "topics": ["Maturity indices & harvesting", "Cold chain, packaging & storage"] },
          { "level": "6.2", "lesson": "Food Processing, Spoilage and Quality Standards", "periods": 11, "topics": ["Dehydration, canning & fermentation", "SLS, ISO & HACCP food safety"] }
        ]
      },
      {
        "id": "ag07",
        "title": "Livestock, Dairy and Poultry Production",
        "periods": 34,
        "levels": [
          { "level": "7.1", "lesson": "Animal Breeds, Nutrition and Housing", "periods": 18, "topics": ["Cattle, goat & poultry breeds", "Ruminant vs monogastric digestion", "Deep litter & free-stall housing"] },
          { "level": "7.2", "lesson": "Livestock Health, Breeding and Dairy Processing", "periods": 16, "topics": ["Artificial insemination", "Vaccination & biosecurity", "Clean milk production & dairy products"] }
        ]
      },
      {
        "id": "ag08",
        "title": "Farm Power, Machinery & Irrigation Engineering",
        "periods": 26,
        "levels": [
          { "level": "8.1", "lesson": "Tillage Implements, Tractors and Sprayers", "periods": 13, "topics": ["Two-wheel & four-wheel tractors", "Primary & secondary tillage equipment"] },
          { "level": "8.2", "lesson": "Irrigation Systems and Farm Structures", "periods": 13, "topics": ["Drip & sprinkler irrigation design", "Greenhouse & storage structures"] }
        ]
      },
      {
        "id": "ag09",
        "title": "Agricultural Economics, Marketing & Extension",
        "periods": 24,
        "levels": [
          { "level": "9.1", "lesson": "Farm Management, Production Economics & Credit", "periods": 12, "topics": ["Law of diminishing returns", "Farm budgeting & break-even analysis"] },
          { "level": "9.2", "lesson": "Agri-Marketing, Cooperatives and Rural Extension", "periods": 12, "topics": ["Value chains & price stabilization", "Extension methods & farmer organizations"] }
        ]
      }
    ]
  },
  "accounting": {
    "units": [
      {
        "id": "ac01",
        "title": "Introduction to Accounting & Conceptual Framework",
        "periods": 16,
        "levels": [
          { "level": "1.1", "lesson": "Objectives, Users and Qualitative Characteristics", "periods": 8, "topics": ["Financial vs management accounting", "LKAS / SLFRS conceptual framework"] },
          { "level": "1.2", "lesson": "Accounting Concepts and Conventions", "periods": 8, "topics": ["Accrual, going concern & materiality", "Prudence, consistency & historical cost"] }
        ]
      },
      {
        "id": "ac02",
        "title": "Accounting Equation & Double Entry System",
        "periods": 20,
        "levels": [
          { "level": "2.1", "lesson": "Elements of Financial Statements & Equation", "periods": 10, "topics": ["Assets, liabilities, equity, income & expenses", "Impact of business transactions"] },
          { "level": "2.2", "lesson": "Rules of Debit and Credit", "periods": 10, "topics": ["Ledger accounts & balancing", "Source documents & vouchers"] }
        ]
      },
      {
        "id": "ac03",
        "title": "Prime Entry Books, Ledgers & Trial Balance",
        "periods": 24,
        "levels": [
          { "level": "3.1", "lesson": "Cash Book, Petty Cash & Day Books", "periods": 14, "topics": ["Three-column cash book", "Imprest petty cash system", "Sales, purchases & returns journals"] },
          { "level": "3.2", "lesson": "General Ledger & Trial Balance Preparation", "periods": 10, "topics": ["Posting to subsidiary & general ledgers", "Extracting & verifying trial balance"] }
        ]
      },
      {
        "id": "ac04",
        "title": "Control Accounts, Bank Reconciliation & Error Correction",
        "periods": 24,
        "levels": [
          { "level": "4.1", "lesson": "Receivables & Payables Control Accounts", "periods": 8, "topics": ["Debtors & creditors control accounts", "Reconciliation with subsidiary schedules"] },
          { "level": "4.2", "lesson": "Bank Reconciliation & Suspense Account Errors", "periods": 16, "topics": ["Adjusted cash book & bank statement", "Errors disclosed & not disclosed by trial balance", "Journal entries & suspense clearance"] }
        ]
      },
      {
        "id": "ac05",
        "title": "Accounting Adjustments & Inventory Valuation (LKAS 2 & 16)",
        "periods": 28,
        "levels": [
          { "level": "5.1", "lesson": "Accruals, Prepayments, Bad Debts & Depreciation", "periods": 16, "topics": ["Accrued expenses & unearned income", "Allowance for doubtful debts", "Straight-line & reducing balance depreciation, disposals"] },
          { "level": "5.2", "lesson": "Inventory Valuation (LKAS 2) & Property Plant Equipment (LKAS 16)", "periods": 12, "topics": ["FIFO & weighted average cost", "Lower of cost & NRV", "Revaluation & impairment"] }
        ]
      },
      {
        "id": "ac06",
        "title": "Financial Statements of Sole Proprietorships",
        "periods": 24,
        "levels": [
          { "level": "6.1", "lesson": "Income Statement & Statement of Financial Position", "periods": 14, "topics": ["Trading & profit/loss preparation", "Drawings & capital adjustments"] },
          { "level": "6.2", "lesson": "Manufacturing Accounts & Incomplete Records", "periods": 10, "topics": ["Prime cost & factory overheads", "Statement of affairs & missing figures"] }
        ]
      },
      {
        "id": "ac07",
        "title": "Partnership Accounting",
        "periods": 28,
        "levels": [
          { "level": "7.1", "lesson": "Appropriation Account & Partner Capital/Current Accounts", "periods": 14, "topics": ["Interest on capital/drawings & salaries", "Profit-sharing ratios & fixed vs fluctuating capitals"] },
          { "level": "7.2", "lesson": "Goodwill, Admission, Retirement & Dissolution", "periods": 14, "topics": ["Revaluation of assets", "Goodwill treatment & realisation account"] }
        ]
      },
      {
        "id": "ac08",
        "title": "Not-for-Profit Organizations",
        "periods": 16,
        "levels": [
          { "level": "8.1", "lesson": "Receipts & Payments vs Income & Expenditure", "periods": 16, "topics": ["Accumulated fund calculation", "Subscriptions adjustment & life membership"] }
        ]
      },
      {
        "id": "ac09",
        "title": "Limited Liability Companies (SLFRS / LKAS 1)",
        "periods": 36,
        "levels": [
          { "level": "9.1", "lesson": "Share Capital, Reserves & Dividends", "periods": 14, "topics": ["Issue & rights issue of shares", "Reserves, retained earnings & debentures"] },
          { "level": "9.2", "lesson": "Published Financial Statements (LKAS 1)", "periods": 22, "topics": ["Statement of Profit or Loss & OCI", "Statement of Changes in Equity & Financial Position", "Notes & events after reporting period (LKAS 10)"] }
        ]
      },
      {
        "id": "ac10",
        "title": "Statement of Cash Flows (LKAS 7) & Ratio Analysis",
        "periods": 24,
        "levels": [
          { "level": "10.1", "lesson": "Cash Flows from Operating, Investing & Financing", "periods": 14, "topics": ["Direct & indirect methods", "Working capital & tax/dividend cash movements"] },
          { "level": "10.2", "lesson": "Financial Statement Interpretation & Ratios", "periods": 10, "topics": ["Profitability, liquidity & efficiency ratios", "Gearing & investor ratios"] }
        ]
      },
      {
        "id": "ac11",
        "title": "Cost & Management Accounting",
        "periods": 28,
        "levels": [
          { "level": "11.1", "lesson": "Material, Labour and Overhead Absorption", "periods": 16, "topics": ["EOQ & stock control levels", "Remuneration & piece-rate schemes", "Allocation, apportionment & OAR"] },
          { "level": "11.2", "lesson": "Job, Process & Marginal Costing (CVP)", "periods": 12, "topics": ["Break-even point & margin of safety", "Contribution & limiting factor decisions"] }
        ]
      },
      {
        "id": "ac12",
        "title": "Budgeting & Capital Investment Appraisal",
        "periods": 20,
        "levels": [
          { "level": "12.1", "lesson": "Cash Budgets and Master Budgets", "periods": 10, "topics": ["Functional budgets", "Cash surplus/deficit forecasting"] },
          { "level": "12.2", "lesson": "Payback Period, ARR & Net Present Value (NPV)", "periods": 10, "topics": ["Discounted cash flows", "Capital budgeting decision rules"] }
        ]
      }
    ]
  },
  "business_studies": {
    "units": [
      {
        "id": "bs01",
        "title": "Foundations of Business & Satisfying Needs",
        "periods": 16,
        "levels": [
          { "level": "1.1", "lesson": "Business Concepts, Stakeholders & Classification", "periods": 16, "topics": ["Goods & services, primary/secondary/tertiary sectors", "Stakeholder objectives & social responsibility"] }
        ]
      },
      {
        "id": "bs02",
        "title": "Business Environment & Social Responsibility",
        "periods": 20,
        "levels": [
          { "level": "2.1", "lesson": "Internal, Task and Macro Environment (PESTEL)", "periods": 12, "topics": ["Economic, political, legal & technological forces", "SWOT environmental scanning"] },
          { "level": "2.2", "lesson": "Business Ethics & Corporate Social Responsibility", "periods": 8, "topics": ["Ethical governance & consumer protection", "Triple bottom line & sustainability"] }
        ]
      },
      {
        "id": "bs03",
        "title": "Government Role & Legal Framework",
        "periods": 18,
        "levels": [
          { "level": "3.1", "lesson": "Public Policy, Fiscal Support & Consumer Law", "periods": 18, "topics": ["Central Bank & regulatory institutions", "Consumer Affairs Authority, contracts & IP law"] }
        ]
      },
      {
        "id": "bs04",
        "title": "Forms of Business Organizations",
        "periods": 24,
        "levels": [
          { "level": "4.1", "lesson": "Private Sector Ownership Models", "periods": 14, "topics": ["Sole traders & partnerships", "Private vs public limited companies (Companies Act No. 07 of 2007)", "Franchises & cooperatives"] },
          { "level": "4.2", "lesson": "Public Sector Enterprises & Combinations", "periods": 10, "topics": ["State corporations & authorities", "Mergers, joint ventures & multinationals"] }
        ]
      },
      {
        "id": "bs05",
        "title": "Entrepreneurship & Small and Medium Enterprises (SMEs)",
        "periods": 20,
        "levels": [
          { "level": "5.1", "lesson": "Entrepreneurial Traits, Innovation & Business Plans", "periods": 20, "topics": ["Identifying opportunities & risk management", "Structuring an executive business plan", "SME challenges & state support"] }
        ]
      },
      {
        "id": "bs06",
        "title": "Money, Banking & Financial Markets",
        "periods": 24,
        "levels": [
          { "level": "6.1", "lesson": "Commercial Banks, Central Bank & Financial Instruments", "periods": 12, "topics": ["Functions of money & electronic banking", "Monetary stability & leasing/factoring"] },
          { "level": "6.2", "lesson": "Colombo Stock Exchange (CSE) & Insurance", "periods": 12, "topics": ["Primary & secondary capital markets, ASPI", "Principles of insurance & risk transfer"] }
        ]
      },
      {
        "id": "bs07",
        "title": "International Trade & Globalization",
        "periods": 20,
        "levels": [
          { "level": "7.1", "lesson": "Export-Import Procedures, Payment & Trade Blocs", "periods": 20, "topics": ["Letters of credit & bills of lading", "Tariffs, quotas & WTO/SAFTA", "Foreign exchange & balance of trade"] }
        ]
      },
      {
        "id": "bs08",
        "title": "Management Process (Planning, Organizing, Leading, Controlling)",
        "periods": 26,
        "levels": [
          { "level": "8.1", "lesson": "Functions & Principles of Management", "periods": 14, "topics": ["Planning & SMART objectives", "Organizational structures & delegation"] },
          { "level": "8.2", "lesson": "Leadership, Motivation & Control Systems", "periods": 12, "topics": ["Maslow, Herzberg & leadership styles", "Controlling standards & corrective action"] }
        ]
      },
      {
        "id": "bs09",
        "title": "Operations & Production Management",
        "periods": 22,
        "levels": [
          { "level": "9.1", "lesson": "Production Systems, Quality & Inventory Control", "periods": 22, "topics": ["Job, batch & flow production", "Plant layout, TQM & ISO 9001", "Supply chain & JIT inventory"] }
        ]
      },
      {
        "id": "bs10",
        "title": "Marketing Management",
        "periods": 28,
        "levels": [
          { "level": "10.1", "lesson": "STP Strategy, Market Research & Buyer Behaviour", "periods": 12, "topics": ["Segmentation, targeting & positioning", "Product life cycle & branding"] },
          { "level": "10.2", "lesson": "Marketing Mix (4Ps / 7Ps) & Digital Marketing", "periods": 16, "topics": ["Product, Price, Place & Promotion", "E-commerce & service marketing mix"] }
        ]
      },
      {
        "id": "bs11",
        "title": "Human Resource Management (HRM)",
        "periods": 22,
        "levels": [
          { "level": "11.1", "lesson": "HR Planning, Recruitment, Training & Performance", "periods": 22, "topics": ["Job analysis & selection", "Training & development", "Compensation, EPF/ETF & industrial relations"] }
        ]
      },
      {
        "id": "bs12",
        "title": "Financial Management & Business Information Systems",
        "periods": 20,
        "levels": [
          { "level": "12.1", "lesson": "Capital Structure, Working Capital & MIS", "periods": 20, "topics": ["Equity vs debt financing", "MIS, ERP & cybersecurity in business"] }
        ]
      }
    ]
  },
  "economics": {
    "units": [
      {
        "id": "ec01",
        "title": "Basic Economic Concepts & Systems",
        "periods": 24,
        "levels": [
          { "level": "1.1", "lesson": "Scarcity, Choice, Opportunity Cost & PPC", "periods": 14, "topics": ["Economic resources & factor rewards", "Production Possibility Curve shifts & efficiency"] },
          { "level": "1.2", "lesson": "Economic Systems & Resource Allocation", "periods": 10, "topics": ["Market, command & mixed economies", "Role of price mechanism"] }
        ]
      },
      {
        "id": "ec02",
        "title": "Demand, Supply & Elasticity",
        "periods": 30,
        "levels": [
          { "level": "2.1", "lesson": "Law of Demand, Supply & Determinants", "periods": 14, "topics": ["Movements vs shifts of demand & supply", "Consumer preferences & producer expectations"] },
          { "level": "2.2", "lesson": "Price, Income & Cross Elasticity of Demand/Supply", "periods": 16, "topics": ["PED, YED, XED & PES calculations", "Elasticity & total revenue / tax incidence"] }
        ]
      },
      {
        "id": "ec03",
        "title": "Market Equilibrium & Government Intervention",
        "periods": 26,
        "levels": [
          { "level": "3.1", "lesson": "Equilibrium, Consumer/Producer Surplus & Deadweight Loss", "periods": 12, "topics": ["Market clearing & disequilibrium", "Welfare maximization & efficiency"] },
          { "level": "3.2", "lesson": "Price Controls, Taxes, Subsidies & Market Failures", "periods": 14, "topics": ["Price ceilings & price floors", "Specific taxes, subsidies & externalities / public goods"] }
        ]
      },
      {
        "id": "ec04",
        "title": "Production, Costs & Market Structures",
        "periods": 32,
        "levels": [
          { "level": "4.1", "lesson": "Short-Run & Long-Run Production and Cost Curves", "periods": 16, "topics": ["Law of diminishing marginal returns", "TFC, TVC, ATC, MC & economies of scale"] },
          { "level": "4.2", "lesson": "Perfect Competition, Monopoly & Imperfect Competition", "periods": 16, "topics": ["MR = MC profit maximization", "Monopolistic competition & oligopoly kinked demand"] }
        ]
      },
      {
        "id": "ec05",
        "title": "Macroeconomic Objectives & National Income Accounting",
        "periods": 28,
        "levels": [
          { "level": "5.1", "lesson": "Circular Flow & GDP / GNI Measurement", "periods": 16, "topics": ["Output, income & expenditure approaches", "Nominal vs real GDP, GDP deflator & limitations"] },
          { "level": "5.2", "lesson": "Aggregate Demand, Aggregate Supply & Multiplier", "periods": 12, "topics": ["Consumption, savings & investment functions", "Keynesian multiplier & inflationary/deflationary gaps"] }
        ]
      },
      {
        "id": "ec06",
        "title": "Money, Banking & Monetary Policy",
        "periods": 26,
        "levels": [
          { "level": "6.1", "lesson": "Money Supply, Credit Creation & Financial System", "periods": 14, "topics": ["M1, M2, M2b monetary aggregates", "Credit multiplier & Central Bank tools"] },
          { "level": "6.2", "lesson": "Inflation, Interest Rates & Monetary Policy", "periods": 12, "topics": ["Demand-pull vs cost-push inflation", "Policy interest rates, OMO & SRR"] }
        ]
      },
      {
        "id": "ec07",
        "title": "Public Finance & Fiscal Policy",
        "periods": 22,
        "levels": [
          { "level": "7.1", "lesson": "Government Revenue, Expenditure & Budget Deficits", "periods": 12, "topics": ["Direct vs indirect taxation & progressivity", "Recurrent vs capital expenditure"] },
          { "level": "7.2", "lesson": "Public Debt & Fiscal Sustainability", "periods": 10, "topics": ["Domestic & foreign debt dynamics", "Primary balance & fiscal stabilization"] }
        ]
      },
      {
        "id": "ec08",
        "title": "International Trade, Exchange Rates & Balance of Payments",
        "periods": 28,
        "levels": [
          { "level": "8.1", "lesson": "Comparative Advantage, Protectionism & Terms of Trade", "periods": 14, "topics": ["Absolute & comparative advantage", "Tariffs, quotas & trade liberalization"] },
          { "level": "8.2", "lesson": "Balance of Payments (BOP) & Exchange Rate Regimes", "periods": 14, "topics": ["Current, capital & financial accounts", "Floating, fixed & managed float exchange rates"] }
        ]
      },
      {
        "id": "ec09",
        "title": "Economic Growth, Development & Human Capital",
        "periods": 20,
        "levels": [
          { "level": "9.1", "lesson": "Growth vs Development, Poverty & Inequality Indicators", "periods": 20, "topics": ["HDI, Gini coefficient & Lorenz curve", "Sustainable Development Goals (SDGs)"] }
        ]
      },
      {
        "id": "ec10",
        "title": "Recent Economic Trends & Policy of Sri Lanka",
        "periods": 18,
        "levels": [
          { "level": "10.1", "lesson": "Sectoral Structure, Labour Market & Macroeconomic Reforms", "periods": 18, "topics": ["Agriculture, industry & services share of GDP", "Youth unemployment, remittances & structural reforms"] }
        ]
      }
    ]
  },
  "engineering_tech": {
    "units": [
      {
        "id": "et01",
        "title": "Engineering Drawing & Computer-Aided Design (CAD)",
        "periods": 30,
        "levels": [
          { "level": "1.1", "lesson": "Orthographic, Isometric & Sectional Projections", "periods": 18, "topics": ["First & third angle projection", "Sectional views, dimensioning & tolerances"] },
          { "level": "1.2", "lesson": "2D & 3D CAD Modelling", "periods": 12, "topics": ["CAD layers, constraints & assembly drawings", "Plot scale & engineering blueprints"] }
        ]
      },
      {
        "id": "et02",
        "title": "Engineering Materials & Testing",
        "periods": 24,
        "levels": [
          { "level": "2.1", "lesson": "Ferrous, Non-Ferrous Metals, Polymers & Composites", "periods": 14, "topics": ["Stress-strain curves & heat treatment", "Timber, concrete & ceramic properties"] },
          { "level": "2.2", "lesson": "Destructive & Non-Destructive Material Testing", "periods": 10, "topics": ["Tensile, hardness & impact tests", "Concrete slump & cube crushing tests"] }
        ]
      },
      {
        "id": "et03",
        "title": "Manufacturing Processes & Workshop Technology",
        "periods": 34,
        "levels": [
          { "level": "3.1", "lesson": "Metrology, Fitting, Welding & Sheet Metal", "periods": 18, "topics": ["Vernier, micrometer & dial gauge", "Arc, MIG/TIG welding & brazing"] },
          { "level": "3.2", "lesson": "Machining Operations (Lathe, Milling & CNC)", "periods": 16, "topics": ["Turning, drilling & grinding", "Introduction to CNC & additive manufacturing"] }
        ]
      },
      {
        "id": "et04",
        "title": "Civil Construction, Surveying & Levelling",
        "periods": 32,
        "levels": [
          { "level": "4.1", "lesson": "Building Materials, Foundations & Structural Elements", "periods": 18, "topics": ["Masonry, reinforced concrete & formwork", "Roofing, plumbing & estimation (BOQ)"] },
          { "level": "4.2", "lesson": "Chain Surveying, Dumpy Level & Total Station", "periods": 14, "topics": ["Height of collimation & rise/fall", "Contour mapping & setting out"] }
        ]
      },
      {
        "id": "et05",
        "title": "Applied Mechanics & Strength of Structures",
        "periods": 26,
        "levels": [
          { "level": "5.1", "lesson": "Force Systems, Beams & Trusses", "periods": 14, "topics": ["Moments, couples & reactions", "Shear force & bending moment diagrams"] },
          { "level": "5.2", "lesson": "Direct Stress, Shear Stress & Factor of Safety", "periods": 12, "topics": ["Pin-jointed trusses", "Power transmission via belts & gears"] }
        ]
      },
      {
        "id": "et06",
        "title": "Fluid Mechanics & Hydraulic Machines",
        "periods": 22,
        "levels": [
          { "level": "6.1", "lesson": "Fluid Statics, Bernoulli Principle & Pipe Flow", "periods": 12, "topics": ["Manometers & hydrostatic force", "Continuity & energy equation"] },
          { "level": "6.2", "lesson": "Pumps, Turbines & Hydraulic Actuators", "periods": 10, "topics": ["Centrifugal pumps & cavitation", "Hydraulic jacks & pneumatic circuits"] }
        ]
      },
      {
        "id": "et07",
        "title": "Electrical Engineering, Power & Machines",
        "periods": 34,
        "levels": [
          { "level": "7.1", "lesson": "DC/AC Circuits, Three-Phase Power & Wiring", "periods": 18, "topics": ["Single-phase & 3-phase star/delta", "Domestic wiring, MCB, RCCB & earthing"] },
          { "level": "7.2", "lesson": "Transformers, Motors & Renewable Power", "periods": 16, "topics": ["Single-phase transformers", "DC & AC induction motors, solar PV systems"] }
        ]
      },
      {
        "id": "et08",
        "title": "Electronics, Instrumentation & Automation",
        "periods": 28,
        "levels": [
          { "level": "8.1", "lesson": "Semiconductors, Power Supplies & Op-Amps", "periods": 14, "topics": ["Rectifiers, voltage regulators & BJT/MOSFET", "Inverting & non-inverting amplifiers"] },
          { "level": "8.2", "lesson": "Digital Logic, Sensors & Microcontrollers", "periods": 14, "topics": ["Logic gates, flip-flops & counters", "PLC & Arduino/microcontroller interfacing"] }
        ]
      },
      {
        "id": "et09",
        "title": "Automobile & Thermal Engineering Systems",
        "periods": 26,
        "levels": [
          { "level": "9.1", "lesson": "Internal Combustion Engines & Hybrid Vehicles", "periods": 16, "topics": ["4-stroke SI & CI cycles", "Fuel injection, cooling & lubrication", "EV & hybrid powertrains"] },
          { "level": "9.2", "lesson": "Transmission, Braking & Refrigeration Cycles", "periods": 10, "topics": ["Clutch, gearbox, ABS & suspension", "Vapour compression refrigeration & AC"] }
        ]
      },
      {
        "id": "et10",
        "title": "Industrial Safety, Quality & Project Management",
        "periods": 18,
        "levels": [
          { "level": "10.1", "lesson": "Occupational Health, 5S & Project Scheduling", "periods": 18, "topics": ["PPE, hazard mitigation & fire safety", "Gantt charts, CPM & cost estimation"] }
        ]
      }
    ]
  },
  "biosystems_tech": {
    "units": [
      {
        "id": "bt01",
        "title": "Principles of Biosystems & Ecological Engineering",
        "periods": 22,
        "levels": [
          { "level": "1.1", "lesson": "Biosystems Scope, Cycles & Sustainable Design", "periods": 22, "topics": ["Natural vs managed biosystems", "Resource efficiency & circular bioeconomy"] }
        ]
      },
      {
        "id": "bt02",
        "title": "Soil, Water Conservation & Watershed Engineering",
        "periods": 30,
        "levels": [
          { "level": "2.1", "lesson": "Soil Physical Characterization & Hydrology", "periods": 16, "topics": ["Bulk density, infiltration & water holding capacity", "Rainfall-runoff estimation"] },
          { "level": "2.2", "lesson": "Soil Conservation Structures & Drainage", "periods": 14, "topics": ["Contour bunds, terraces & gabions", "Surface & subsurface drainage"] }
        ]
      },
      {
        "id": "bt03",
        "title": "Surveying, Levelling & GIS Mapping for Biosystems",
        "periods": 24,
        "levels": [
          { "level": "3.1", "lesson": "Land Surveying, Contouring & GPS/GIS", "periods": 24, "topics": ["Tape, compass & dumpy level surveying", "Area calculation & digital land-use mapping"] }
        ]
      },
      {
        "id": "bt04",
        "title": "Protected Agriculture, Irrigation & Hydroponics",
        "periods": 32,
        "levels": [
          { "level": "4.1", "lesson": "Greenhouse Structures & Microclimate Control", "periods": 16, "topics": ["Polytunnels, shade nets & fertigation", "NFT, DFT & aeroponics systems"] },
          { "level": "4.2", "lesson": "Pressurized Irrigation Design", "periods": 16, "topics": ["Crop water requirement & ET0", "Drip & sprinkler hydraulics, pump sizing"] }
        ]
      },
      {
        "id": "bt05",
        "title": "Post-Harvest Engineering & Food Processing Technology",
        "periods": 32,
        "levels": [
          { "level": "5.1", "lesson": "Thermal Processing, Drying & Cold Storage", "periods": 16, "topics": ["Solar & mechanical dryers, psychrometry", "Pasteurization, sterilization & cold chain"] },
          { "level": "5.2", "lesson": "Value-Added Food Engineering & Packaging", "periods": 16, "topics": ["Modified atmosphere packaging (MAP)", "Extrusion, milling & dairy technology"] }
        ]
      },
      {
        "id": "bt06",
        "title": "Animal Biosystems & Precision Livestock Farming",
        "periods": 26,
        "levels": [
          { "level": "6.1", "lesson": "Livestock Housing, Ventilation & Automated Feeding", "periods": 26, "topics": ["Microclimate stress management", "Milking machines & hatcheries", "Effluent management"] }
        ]
      },
      {
        "id": "bt07",
        "title": "Bio-Energy, Biogas & Agricultural Waste Management",
        "periods": 24,
        "levels": [
          { "level": "7.1", "lesson": "Biogas Digesters, Biodiesel & Composting", "periods": 24, "topics": ["Anaerobic digestion kinetics", "Bioethanol, biomass gasification & vermicomposting"] }
        ]
      },
      {
        "id": "bt08",
        "title": "Biosystem Instrumentation, Sensors & Automation",
        "periods": 24,
        "levels": [
          { "level": "8.1", "lesson": "Soil Moisture, pH, EC Sensors & IoT Control", "periods": 24, "topics": ["Data logging & automated fertigation", "Drone imaging & precision agriculture"] }
        ]
      },
      {
        "id": "bt09",
        "title": "Aquaculture & Fisheries Engineering",
        "periods": 22,
        "levels": [
          { "level": "9.1", "lesson": "Pond Design, Water Quality & RAS", "periods": 22, "topics": ["Dissolved oxygen, ammonia & aeration", "Recirculating aquaculture systems & fish preservation"] }
        ]
      },
      {
        "id": "bt10",
        "title": "Quality Assurance, Food Safety & Agribusiness",
        "periods": 20,
        "levels": [
          { "level": "10.1", "lesson": "HACCP, ISO 22000 & Agribusiness Project Design", "periods": 20, "topics": ["GAP, GMP & traceability", "Feasibility studies & enterprise economics"] }
        ]
      }
    ]
  },
  "science_for_tech": {
    "units": [
      {
        "id": "st01",
        "title": "Measurement, Vectors & Engineering Mechanics",
        "periods": 28,
        "levels": [
          { "level": "1.1", "lesson": "SI Units, Errors & Measuring Instruments", "periods": 12, "topics": ["Dimensional analysis & uncertainty", "Vernier caliper & micrometer screw gauge"] },
          { "level": "1.2", "lesson": "Kinematics, Newton's Laws, Work, Energy & Power", "periods": 16, "topics": ["Forces, moments & equilibrium", "Efficiency, friction & rotational torque"] }
        ]
      },
      {
        "id": "st02",
        "title": "Electricity, Magnetism & Basic Electronics",
        "periods": 30,
        "levels": [
          { "level": "2.1", "lesson": "DC Circuits, Ohm's Law & Electrical Power", "periods": 14, "topics": ["Series-parallel networks & Kirchhoff's laws", "Domestic supply, energy tariff & safety"] },
          { "level": "2.2", "lesson": "Electromagnetism, Diodes, Transistors & Sensors", "periods": 16, "topics": ["Electromagnetic induction & transformers", "Rectifiers, relays & transducer circuits"] }
        ]
      },
      {
        "id": "st03",
        "title": "Waves, Optics & Thermal Physics for Technology",
        "periods": 24,
        "levels": [
          { "level": "3.1", "lesson": "Heat Transfer, Thermodynamics & Fluid Pressure", "periods": 12, "topics": ["Specific heat, latent heat & conduction/convection", "Pascal's principle & buoyancy"] },
          { "level": "3.2", "lesson": "Optics, Lasers & Acoustic Waves", "periods": 12, "topics": ["Lenses, optical fibres & ultrasound"] }
        ]
      },
      {
        "id": "st04",
        "title": "Atomic Structure, Bonding & Materials Chemistry",
        "periods": 26,
        "levels": [
          { "level": "4.1", "lesson": "Stoichiometry, Solutions & Chemical Bonding", "periods": 14, "topics": ["Mole concept & molarity", "Ionic, covalent & metallic lattices"] },
          { "level": "4.2", "lesson": "Acids, Bases, Buffers & Titrimetry", "periods": 12, "topics": ["pH scale & indicators", "Water hardness & chemical testing"] }
        ]
      },
      {
        "id": "st05",
        "title": "Electrochemistry, Corrosion & Polymer Chemistry",
        "periods": 26,
        "levels": [
          { "level": "5.1", "lesson": "Galvanic Cells, Electrolysis & Corrosion Prevention", "periods": 14, "topics": ["Batteries & fuel cells", "Electroplating & cathodic protection"] },
          { "level": "5.2", "lesson": "Hydrocarbons, Polymers & Industrial Materials", "periods": 12, "topics": ["Thermoplastics, thermosets & natural rubber", "Adhesives, paints & cement chemistry"] }
        ]
      },
      {
        "id": "st06",
        "title": "Biochemistry & Food Chemistry",
        "periods": 24,
        "levels": [
          { "level": "6.1", "lesson": "Biomolecules, Enzymes & Metabolic Pathways", "periods": 12, "topics": ["Carbohydrates, proteins & lipids", "Enzyme catalysis & factors"] },
          { "level": "6.2", "lesson": "Food Additives, Nutrition & Chemical Analysis", "periods": 12, "topics": ["Preservatives, antioxidants & browning", "Moisture, ash & protein assays"] }
        ]
      },
      {
        "id": "st07",
        "title": "Cell Biology, Genetics & Industrial Microbiology",
        "periods": 26,
        "levels": [
          { "level": "7.1", "lesson": "Cell Organelles, Biotechnology & PCR", "periods": 13, "topics": ["DNA structure & protein synthesis", "Tissue culture & genetic modification"] },
          { "level": "7.2", "lesson": "Microbial Growth, Sterilization & Bioreactors", "periods": 13, "topics": ["Fermentation technology", "Food & water microbiological testing"] }
        ]
      },
      {
        "id": "st08",
        "title": "Environmental Science & Pollution Control",
        "periods": 22,
        "levels": [
          { "level": "8.1", "lesson": "Water Quality, Air Pollution & Waste Treatment", "periods": 22, "topics": ["BOD, COD & heavy metal toxicity", "Solid waste & industrial effluent remediation", "EIA & green chemistry"] }
        ]
      },
      {
        "id": "st09",
        "title": "Applied Mathematics for Technology",
        "periods": 30,
        "levels": [
          { "level": "9.1", "lesson": "Algebra, Trigonometry & Coordinate Geometry", "periods": 16, "topics": ["Quadratic equations, logs & indices", "Mensuration & trigonometric surveying formulas"] },
          { "level": "9.2", "lesson": "Introductory Calculus & Rate Problems", "periods": 14, "topics": ["Differentiation & optimization", "Definite integration for areas & volumes"] }
        ]
      },
      {
        "id": "st10",
        "title": "Statistics, Experimental Design & Computing",
        "periods": 24,
        "levels": [
          { "level": "10.1", "lesson": "Descriptive Statistics, Probability & Regression", "periods": 14, "topics": ["Mean, standard deviation & normal distribution", "Quality control charts & linear regression"] },
          { "level": "10.2", "lesson": "Spreadsheets, Data Logging & Scientific Computing", "periods": 10, "topics": ["Experimental data analysis & graphing", "Algorithmic calculations"] }
        ]
      }
    ]
  },
  "ict": {
    "units": [
      {
        "id": "it01",
        "title": "Concept of ICT & Information Systems",
        "periods": 14,
        "levels": [
          { "level": "1.1", "lesson": "Data, Information & Information Processing Cycle", "periods": 7, "topics": ["Characteristics of quality information", "Data life cycle & value of information"] },
          { "level": "1.2", "lesson": "ICT Applications Across Society & E-Governance", "periods": 7, "topics": ["Education, health, business & smart systems", "Digital divide & ICT infrastructure"] }
        ]
      },
      {
        "id": "it02",
        "title": "Evolution & Computer System Architecture",
        "periods": 20,
        "levels": [
          { "level": "2.1", "lesson": "Generations, Von Neumann Architecture & Memory", "periods": 12, "topics": ["CPU (ALU, CU, Registers) & Fetch-Execute cycle", "Cache, RAM, ROM & secondary storage"] },
          { "level": "2.2", "lesson": "I/O Ports, Buses & System Performance", "periods": 8, "topics": ["Data, address & control buses", "Clock speed, cores & bus width"] }
        ]
      },
      {
        "id": "it03",
        "title": "Number Systems & Data Representation",
        "periods": 22,
        "levels": [
          { "level": "3.1", "lesson": "Binary, Octal, Hexadecimal & Signed Arithmetic", "periods": 14, "topics": ["Radix conversions & BCD", "Sign-magnitude, 1's & 2's complement arithmetic"] },
          { "level": "3.2", "lesson": "Character Encoding (ASCII, Unicode) & Multimedia", "periods": 8, "topics": ["UTF-8/UTF-16 representation", "Bitmaps, vector graphics, audio sampling"] }
        ]
      },
      {
        "id": "it04",
        "title": "Logic Gates, Boolean Algebra & Digital Circuits",
        "periods": 26,
        "levels": [
          { "level": "4.1", "lesson": "Basic/Universal Logic Gates & Boolean Laws", "periods": 14, "topics": ["Truth tables, NAND/NOR universality", "De Morgan's laws & SOP/POS forms"] },
          { "level": "4.2", "lesson": "Karnaugh Maps (K-Maps) & Combinational Circuits", "periods": 12, "topics": ["2, 3 & 4-variable K-Map simplification", "Half-adder, full-adder & flip-flops"] }
        ]
      },
      {
        "id": "it05",
        "title": "Operating Systems & Process Management",
        "periods": 20,
        "levels": [
          { "level": "5.1", "lesson": "OS Types, Process States & Scheduling", "periods": 10, "topics": ["Batch, real-time & multi-user OS", "Process states, PCB & CPU scheduling"] },
          { "level": "5.2", "lesson": "Memory Management, Paging & File Systems", "periods": 10, "topics": ["Virtual memory, paging & swapping", "FAT, NTFS, ext4 & directory structures"] }
        ]
      },
      {
        "id": "it06",
        "title": "Data Communication & Computer Networking",
        "periods": 30,
        "levels": [
          { "level": "6.1", "lesson": "Transmission Media, Multiplexing & OSI/TCP-IP", "periods": 14, "topics": ["Guided & unguided media, modulation", "7-layer OSI & 4-layer TCP/IP models"] },
          { "level": "6.2", "lesson": "IPv4 Subnetting, Routing, DNS & Network Security", "periods": 16, "topics": ["IP classes, CIDR subnetting & NAT", "Switches, routers, DHCP, HTTP & firewalls"] }
        ]
      },
      {
        "id": "it07",
        "title": "Systems Analysis and Design (SDLC)",
        "periods": 24,
        "levels": [
          { "level": "7.1", "lesson": "SDLC Models & Feasibility Study", "periods": 12, "topics": ["Waterfall, Iterative, Agile & Prototyping", "DFD (Level 0, 1) & context diagrams"] },
          { "level": "7.2", "lesson": "System Implementation, Testing & Maintenance", "periods": 12, "topics": ["Unit, integration & acceptance testing", "Direct, parallel, pilot & phased changeover"] }
        ]
      },
      {
        "id": "it08",
        "title": "Database Management Systems (DBMS & SQL)",
        "periods": 32,
        "levels": [
          { "level": "8.1", "lesson": "ER/EER Modelling & Normalization (1NF–3NF)", "periods": 16, "topics": ["Entities, cardinalities & keys", "Eliminating partial & transitive dependencies"] },
          { "level": "8.2", "lesson": "Relational Algebra & SQL (DDL & DML)", "periods": 16, "topics": ["CREATE, ALTER, INSERT, UPDATE, DELETE", "SELECT, JOIN, GROUP BY, HAVING & subqueries"] }
        ]
      },
      {
        "id": "it09",
        "title": "Programming Concepts & Python Algorithms",
        "periods": 42,
        "levels": [
          { "level": "9.1", "lesson": "Flowcharts, Pseudocode & Control Structures", "periods": 16, "topics": ["Sequence, selection & iteration", "Trace tables & complexity"] },
          { "level": "9.2", "lesson": "Python Data Structures, Functions & File Handling", "periods": 26, "topics": ["Lists, tuples, dictionaries & sets", "Recursion, searching & sorting algorithms, CSV/file I/O"] }
        ]
      },
      {
        "id": "it10",
        "title": "Web Development (HTML, CSS, PHP & MySQL)",
        "periods": 30,
        "levels": [
          { "level": "10.1", "lesson": "Semantic HTML5 & CSS Styling", "periods": 14, "topics": ["Forms, tables, multimedia & semantic tags", "Box model, selectors & responsive CSS"] },
          { "level": "10.2", "lesson": "Server-Side PHP & MySQL Database Integration", "periods": 16, "topics": ["GET/POST form handling & sessions", "CRUD operations with MySQLi / PDO"] }
        ]
      },
      {
        "id": "it11",
        "title": "Internet of Things (IoT) & Embedded Systems",
        "periods": 16,
        "levels": [
          { "level": "11.1", "lesson": "Microcontrollers, Sensors, Actuators & IoT Protocols", "periods": 16, "topics": ["Arduino / ESP prototyping", "MQTT, smart automation & edge sensing"] }
        ]
      },
      {
        "id": "it12",
        "title": "ICT in Business, Ethics, Cyber Law & E-Commerce",
        "periods": 14,
        "levels": [
          { "level": "12.1", "lesson": "E-Commerce Models, Intellectual Property & Cyber Security", "periods": 14, "topics": ["B2B, B2C, C2C & digital payments", "Computer Crimes Act, plagiarism & privacy"] }
        ]
      }
    ]
  },
  "political_science": {
    "units": [
      {
        "id": "ps01",
        "title": "Nature, Scope & Approaches to Political Science",
        "periods": 22,
        "levels": [
          { "level": "1.1", "lesson": "Politics, Power, Authority & Legitimacy", "periods": 12, "topics": ["Traditional vs behavioural approaches", "Relation to law, economics & sociology"] },
          { "level": "1.2", "lesson": "Classical & Modern Political Thinkers", "periods": 10, "topics": ["Plato, Aristotle, Machiavelli & Hobbes/Locke/Rousseau", "Social contract theory"] }
        ]
      },
      {
        "id": "ps02",
        "title": "The State, Sovereignty & Nation-State",
        "periods": 24,
        "levels": [
          { "level": "2.1", "lesson": "Elements of State & Theories of Sovereignty", "periods": 24, "topics": ["Population, territory, government & sovereignty", "Austin's monistic vs pluralistic sovereignty"] }
        ]
      },
      {
        "id": "ps03",
        "title": "Political Ideologies",
        "periods": 28,
        "levels": [
          { "level": "3.1", "lesson": "Liberalism, Socialism, Marxism & Conservatism", "periods": 16, "topics": ["Classical vs modern liberalism", "Scientific socialism & welfare state"] },
          { "level": "3.2", "lesson": "Nationalism, Fascism, Feminism & Green Politics", "periods": 12, "topics": ["Civic vs ethnic nationalism", "Contemporary ecological & rights movements"] }
        ]
      },
      {
        "id": "ps04",
        "title": "Constitutions, Democracy & Forms of Government",
        "periods": 30,
        "levels": [
          { "level": "4.1", "lesson": "Separation of Powers & Rule of Law", "periods": 15, "topics": ["Written vs unwritten & rigid vs flexible constitutions", "Legislature, executive & independent judiciary"] },
          { "level": "4.2", "lesson": "Unitary vs Federal & Parliamentary vs Presidential Systems", "periods": 15, "topics": ["UK, USA & Sri Lankan comparative models", "Devolution & checks and balances"] }
        ]
      },
      {
        "id": "ps05",
        "title": "Political Parties, Electoral Systems & Public Opinion",
        "periods": 26,
        "levels": [
          { "level": "5.1", "lesson": "Party Systems, Pressure Groups & Civil Society", "periods": 14, "topics": ["Single, two & multi-party systems", "Interest groups & mass media"] },
          { "level": "5.2", "lesson": "First-Past-the-Post vs Proportional Representation", "periods": 12, "topics": ["Sri Lankan PR preferential vote system", "Election Commission & franchise"] }
        ]
      },
      {
        "id": "ps06",
        "title": "Sri Lankan Constitutional Development",
        "periods": 36,
        "levels": [
          { "level": "6.1", "lesson": "Colonial Reforms (Colebrooke-Cameron to Soulbury 1947)", "periods": 16, "topics": ["Donoughmore universal franchise (1931)", "Soulbury Constitution & Westminster model"] },
          { "level": "6.2", "lesson": "1972 & 1978 Republican Constitutions & Amendments", "periods": 20, "topics": ["Executive Presidency & 13th Amendment Provincial Councils", "17th, 19th, 20th & 21st Amendments"] }
        ]
      },
      {
        "id": "ps07",
        "title": "Public Administration, Governance & Local Government",
        "periods": 24,
        "levels": [
          { "level": "7.1", "lesson": "Public Policy Cycle, Bureaucracy & Decentralization", "periods": 24, "topics": ["Municipal, Urban & Pradeshiya Sabha", "Public accountability, RTI & e-governance"] }
        ]
      },
      {
        "id": "ps08",
        "title": "International Relations & Global Politics",
        "periods": 30,
        "levels": [
          { "level": "8.1", "lesson": "Realism, Liberalism, Foreign Policy & Diplomacy", "periods": 15, "topics": ["Non-Aligned Movement (NAM) & Sri Lanka's foreign policy", "Geopolitics of the Indian Ocean"] },
          { "level": "8.2", "lesson": "United Nations, Regional Blocs & Human Rights", "periods": 15, "topics": ["UN Security Council, ICJ & SAARC/ASEAN", "UDHR & international humanitarian law"] }
        ]
      }
    ]
  },
  "logic": {
    "units": [
      {
        "id": "lg01",
        "title": "Nature, Scope & Basic Concepts of Logic",
        "periods": 20,
        "levels": [
          { "level": "1.1", "lesson": "Propositions, Arguments, Validity & Soundness", "periods": 20, "topics": ["Premises vs conclusions", "Deductive validity vs inductive strength", "Truth vs validity"] }
        ]
      },
      {
        "id": "lg02",
        "title": "Language, Terms, Definition & Classification",
        "periods": 22,
        "levels": [
          { "level": "2.1", "lesson": "Functions of Language & Connotation/Denotation", "periods": 11, "topics": ["Informative, expressive & directive uses", "Intension & extension of terms"] },
          { "level": "2.2", "lesson": "Aristotelian & Modern Rules of Definition and Division", "periods": 11, "topics": ["Stipulative, lexical & persuasive definitions", "Logical division & Tree of Porphyry"] }
        ]
      },
      {
        "id": "lg03",
        "title": "Categorical Propositions & Immediate Inferences",
        "periods": 28,
        "levels": [
          { "level": "3.1", "lesson": "A, E, I, O Propositions & Traditional Square of Opposition", "periods": 14, "topics": ["Quality, quantity & distribution of terms", "Contradictory, contrary, subcontrary & subalternation"] },
          { "level": "3.2", "lesson": "Conversion, Obversion, Contraposition & Venn Diagrams", "periods": 14, "topics": ["Boolean interpretation & existential import", "Testing validity via two-circle Venn diagrams"] }
        ]
      },
      {
        "id": "lg04",
        "title": "Categorical Syllogisms",
        "periods": 30,
        "levels": [
          { "level": "4.1", "lesson": "Standard Form, Moods, Figures & Rules of Validity", "periods": 16, "topics": ["Major, minor & middle terms", "Six rules & syllogistic fallacies"] },
          { "level": "4.2", "lesson": "Venn Testing, Enthymemes & Sorites", "periods": 14, "topics": ["Three-circle Venn diagrams", "Translating ordinary language into standard syllogisms"] }
        ]
      },
      {
        "id": "lg05",
        "title": "Symbolic / Propositional Logic & Truth Tables",
        "periods": 34,
        "levels": [
          { "level": "5.1", "lesson": "Logical Connectives, Translation & Truth Functions", "periods": 16, "topics": ["Negation, conjunction, disjunction, conditional & biconditional", "Tautology, contradiction & contingency"] },
          { "level": "5.2", "lesson": "Truth-Table Testing & Natural Deduction Proofs", "periods": 18, "topics": ["Indirect truth table method", "18 rules of inference & equivalence, conditional proof"] }
        ]
      },
      {
        "id": "lg06",
        "title": "Predicate Logic (Quantification Theory)",
        "periods": 24,
        "levels": [
          { "level": "6.1", "lesson": "Universal & Existential Quantifiers and Quantifier Proofs", "periods": 24, "topics": ["Translating singular & general propositions", "UI, UG, EI, EG rules & quantifier negation"] }
        ]
      },
      {
        "id": "lg07",
        "title": "Inductive Reasoning, Analogy & Mill's Methods",
        "periods": 28,
        "levels": [
          { "level": "7.1", "lesson": "Enumerative Induction, Analogy & Causal Reasoning", "periods": 14, "topics": ["Strength of analogical arguments", "Necessary vs sufficient conditions"] },
          { "level": "7.2", "lesson": "John Stuart Mill's Five Methods of Induction", "periods": 14, "topics": ["Agreement, Difference, Joint Method, Residues & Concomitant Variation"] }
        ]
      },
      {
        "id": "lg08",
        "title": "Scientific Method, Informal Fallacies & Eastern Logic",
        "periods": 24,
        "levels": [
          { "level": "8.1", "lesson": "Hypothetico-Deductive Method & Popper's Falsifiability", "periods": 12, "topics": ["Hypothesis formulation, testing & paradigms (Kuhn)", "Informal fallacies of relevance, presumption & ambiguity"] },
          { "level": "8.2", "lesson": "Nyaya, Buddhist & Western Logical Comparisons", "periods": 12, "topics": ["Pramanas, Panchavayava syllogism & Catuskoti (Tetralemma)"] }
        ]
      }
    ]
  },
  "geography": {
    "units": [
      {
        "id": "gg01",
        "title": "Lithosphere, Plate Tectonics & Geomorphology",
        "periods": 30,
        "levels": [
          { "level": "1.1", "lesson": "Internal Structure of Earth, Rocks & Plate Margins", "periods": 14, "topics": ["Convergent, divergent & transform boundaries", "Volcanism, earthquakes & rock cycle"] },
          { "level": "1.2", "lesson": "Fluvial, Coastal, Aeolian & Glacial Landforms", "periods": 16, "topics": ["Weathering & mass wasting", "River drainage patterns & coastal erosion/deposition"] }
        ]
      },
      {
        "id": "gg02",
        "title": "Atmosphere, Climatology & Climate Change",
        "periods": 28,
        "levels": [
          { "level": "2.1", "lesson": "Heat Budget, Atmospheric Circulation & Monsoons", "periods": 16, "topics": ["Pressure belts, planetary winds & Coriolis effect", "Southwest & Northeast monsoons, ITCZ & ENSO"] },
          { "level": "2.2", "lesson": "Köppen Climate Classification & Global Warming", "periods": 12, "topics": ["Climate biomes", "Greenhouse effect, mitigation & adaptation"] }
        ]
      },
      {
        "id": "gg03",
        "title": "Biosphere, Soils & Environmental Hazards",
        "periods": 24,
        "levels": [
          { "level": "3.1", "lesson": "Soil Profiles, Biodiversity & Natural Disasters", "periods": 24, "topics": ["Major soil groups & conservation", "Landslides, floods, droughts & disaster risk reduction"] }
        ]
      },
      {
        "id": "gg04",
        "title": "Population Dynamics & Migration",
        "periods": 26,
        "levels": [
          { "level": "4.1", "lesson": "Population Distribution, Density & Demographic Transition", "periods": 14, "topics": ["Fertility, mortality & age-sex pyramids", "Malthusian vs Boserupian perspectives"] },
          { "level": "4.2", "lesson": "Internal & International Migration", "periods": 12, "topics": ["Push-pull factors, brain drain & urbanization impacts"] }
        ]
      },
      {
        "id": "gg05",
        "title": "Settlement Geography & Urbanization",
        "periods": 24,
        "levels": [
          { "level": "5.1", "lesson": "Rural Settlement Patterns & Urban Hierarchy", "periods": 24, "topics": ["Central Place Theory & concentric/sector models", "Megacities, slums & sustainable urban planning"] }
        ]
      },
      {
        "id": "gg06",
        "title": "Economic Geography (Agriculture, Industry & Services)",
        "periods": 28,
        "levels": [
          { "level": "6.1", "lesson": "Agricultural Systems & Von Thünen Location Model", "periods": 14, "topics": ["Plantation, subsistence & commercial farming", "Green Revolution & precision agribusiness"] },
          { "level": "6.2", "lesson": "Weber's Industrial Location, Tourism & Transport Networks", "periods": 14, "topics": ["Industrial corridors & Special Economic Zones", "Eco-tourism & maritime logistics"] }
        ]
      },
      {
        "id": "gg07",
        "title": "Physical & Human Geography of Sri Lanka",
        "periods": 26,
        "levels": [
          { "level": "7.1", "lesson": "Peneplains, Climatic Zones & Resource Regions", "periods": 26, "topics": ["Mahaweli & river basins", "Plantation, dry-zone paddy & industrial corridors of Sri Lanka"] }
        ]
      },
      {
        "id": "gg08",
        "title": "Cartography, Topographic Maps, GIS & Remote Sensing",
        "periods": 30,
        "levels": [
          { "level": "8.1", "lesson": "1:50,000 Topographic Map Interpretation", "periods": 18, "topics": ["Grid references, scale, gradient & cross-sections", "Interpreting physical & cultural symbols"] },
          { "level": "8.2", "lesson": "Quantitative Geography, GIS & Satellite Imagery", "periods": 12, "topics": ["Thematic maps, choropleths & flow-line diagrams", "Vector/raster GIS layers & GPS"] }
        ]
      }
    ]
  },
  "english_lit": {
    "units": [
      {
        "id": "el01",
        "title": "Poetry — Classic & Modern Anthologies",
        "periods": 40,
        "levels": [
          { "level": "1.1", "lesson": "Romantic, Victorian & Metaphysical Verse", "periods": 20, "topics": ["Donne, Wordsworth, Keats, Browning & Dickinson", "Imagery, tone, meter, form & irony"] },
          { "level": "1.2", "lesson": "20th-Century, Postcolonial & Sri Lankan Poetry", "periods": 20, "topics": ["Yeats, Eliot, Heaney, Kamala Das & Sri Lankan poets", "Voice, political allegory & cultural identity"] }
        ]
      },
      {
        "id": "el02",
        "title": "Drama — Shakespearean & Modern Theatre",
        "periods": 42,
        "levels": [
          { "level": "2.1", "lesson": "Shakespearean Tragedy (Othello / King Lear)", "periods": 22, "topics": ["Tragic flaw, dramatic irony & soliloquies", "Theme, characterization & stagecraft"] },
          { "level": "2.2", "lesson": "Modern & Absurdist Drama (A Streetcar Named Desire / Glass Menagerie)", "periods": 20, "topics": ["Realism, expressionism & stage directions", "Gender, class & psychological conflict"] }
        ]
      },
      {
        "id": "el03",
        "title": "Novel & Prose Fiction",
        "periods": 42,
        "levels": [
          { "level": "3.1", "lesson": "19th & Early 20th-Century Novels (Tess / Great Expectations)", "periods": 22, "topics": ["Narrative perspective, setting & symbolism", "Industrialization, morality & social critique"] },
          { "level": "3.2", "lesson": "Postcolonial & Contemporary Fiction", "periods": 20, "topics": ["Hybridity, memory & historical narrative", "Character arc & structural analysis"] }
        ]
      },
      {
        "id": "el04",
        "title": "Short Stories & Sri Lankan Writing in English",
        "periods": 28,
        "levels": [
          { "level": "4.1", "lesson": "World Short Fiction (Chekhov, Mansfield, Carver)", "periods": 14, "topics": ["Epiphany, compression & unreliable narrators"] },
          { "level": "4.2", "lesson": "Sri Lankan Short Stories & Diasporic Voices", "periods": 14, "topics": ["Punyakante Wijenaike, Romesh Gunesekera & Yasmine Gooneratne", "Bilingual cadence & social realism"] }
        ]
      },
      {
        "id": "el05",
        "title": "Literary Theory & Critical Approaches",
        "periods": 20,
        "levels": [
          { "level": "5.1", "lesson": "Formalism, Marxism, Feminism & Postcolonial Criticism", "periods": 20, "topics": ["Close reading vs contextual criticism", "Applying critical lenses in comparative essays"] }
        ]
      },
      {
        "id": "el06",
        "title": "Unseen Poetry & Prose Practical Criticism",
        "periods": 24,
        "levels": [
          { "level": "6.1", "lesson": "Close Stylistic Analysis of Unseen Extracts", "periods": 24, "topics": ["Diction, syntax, prosody & figurative language", "Structuring timed unseen commentary"] }
        ]
      }
    ]
  }
}) as unknown as RawSyllabus;
