import type { EducationLevelId, MockExamQuestion, MockExamSet, MockExamTopicScore, WorklogDB } from '../types.ts';
import { matchesEducationScope } from './examPrep.ts';
import { computeWeakTopicRanks } from './paperHub.ts';
import { generateScalingProblem, generateWrongStepProblem } from './practiceEngine.ts';
import { nowMs } from './time.ts';

export interface BilingualMockQuestion {
  id: string;
  topic: string;
  topicSi: string;
  prompt: string;
  promptSi: string;
  options: string[];
  optionsSi: string[];
  correctIndex: number;
  explanation: string;
  explanationSi: string;
}

export interface BilingualMockExamSet {
  id: string;
  title: string;
  titleSi: string;
  subject: string;
  educationLevels: EducationLevelId[];
  durationMin: number;
  questions: BilingualMockQuestion[];
}

export const EXAM_TOPIC_SI: Record<string, string> = {
  Mechanics: 'යාන්ත්‍ර විද්‍යාව',
  'Oscillations & Waves': 'දෝලන හා තරංග',
  Optics: 'ප්‍රකාශ විද්‍යාව',
  'Thermal Physics': 'තාප භෞතික විද්‍යාව',
  Gravitation: 'ගුරුත්වාකර්ෂණය',
  Electrostatics: 'ස්ථිති විද්‍යුතය',
  'Current Electricity': 'ධාරා විද්‍යුතය',
  Electromagnetism: 'විද්‍යුත්චුම්බකත්වය',
  Electronics: 'ඉලෙක්ට්‍රොනික විද්‍යාව',
  'Nuclear & Radiation': 'න්‍යෂ්ටික හා විකිරණ විද්‍යාව',
  Calculus: 'කලනය',
  Algebra: 'වීජ ගණිතය',
  'Complex Numbers': 'සංකීර්ණ සංඛ්‍යා',
  Series: 'ශ්‍රේණි',
  Matrices: 'න්‍යාස',
  Trigonometry: 'ත්‍රිකෝණමිතිය',
  'Coordinate Geometry': 'ඛණ්ඩාංක ජ්‍යාමිතිය',
  Vectors: 'දෛශික',
  'Statics & Friction': 'ස්ථිතිකය හා ඝර්ෂණය',
  Kinematics: 'චාලක විද්‍යාව',
  "Newton's Laws": 'නිව්ටන් නියම',
  'Work, Energy & Impulse': 'කාර්යය, ශක්තිය හා ආවේගය',
  Projectiles: 'ප්‍රක්ෂිප්ත',
  Probability: 'සම්භාවිතාව',
  Stoichiometry: 'ස්ටොයිකියෝමිතිය',
  'Chemical Equilibrium': 'රසායනික සමතුලිතතාව',
  'Atomic Structure': 'පරමාණුක ව්‍යුහය',
  'Acids & Bases': 'අම්ල හා භස්ම',
  'Chemical Kinetics': 'රසායනික චාලක විද්‍යාව',
  Electrochemistry: 'විද්‍යුත් රසායනය',
  Gases: 'වායු',
  Energetics: 'ශක්ති විද්‍යාව',
  'Bonding & VSEPR': 'බන්ධන හා අණුක හැඩය',
  Periodicity: 'ආවර්තිතාව',
  'Organic · Alkanes & Alkenes': 'කාබනික · ඇල්කේන හා ඇල්කීන',
  'Organic · Alkenes': 'කාබනික · ඇල්කීන',
  'Organic · Alcohols & Halides': 'කාබනික · ඇල්කොහොල හා හේලයිඩ',
  'Organic · Carbonyls': 'කාබනික · කාබොනයිල් සංයෝග',
  'Organic · Carboxylic Acids': 'කාබනික · කාබොක්සිලික් අම්ල',
  'Units & Scale': 'ඒකක හා පරිමාණ',
  'Data Interpretation': 'දත්ත අර්ථකථනය',
  'Quantitative Reasoning': 'ප්‍රමාණාත්මක තර්කනය',
  General: 'පොදු',
};

export const BILINGUAL_MOCK_EXAM_SETS: BilingualMockExamSet[] = [
  {
    id: 'builtin_physics_core',
    title: 'Physics Paper I Drill — Mechanics, Waves & Optics',
    titleSi: 'භෞතික විද්‍යාව I පත්‍ර පුහුණුව — යාන්ත්‍ර විද්‍යාව, තරංග හා ප්‍රකාශ විද්‍යාව',
    subject: 'Physics',
    educationLevels: ['al', 'university'],
    durationMin: 30,
    questions: [
      {
        id: 'pq1',
        topic: 'Mechanics',
        topicSi: 'යාන්ත්‍ර විද්‍යාව',
        prompt: 'A ball is thrown vertically upward with speed $20\\text{ m/s}$ ($g = 10\\text{ m/s}^2$). What is its maximum height?',
        promptSi: 'බෝලයක් $20\\text{ m/s}$ වේගයෙන් සිරස්ව ඉහළට විසි කරනු ලැබේ ($g = 10\\text{ m/s}^2$). එය ළඟා වන උපරිම උස කොපමණද?',
        options: ['10 m', '20 m', '40 m', '80 m'],
        optionsSi: ['10 m', '20 m', '40 m', '80 m'],
        correctIndex: 1,
        explanation: '$v^2 = u^2 - 2gh \\implies 0 = 400 - 20h \\implies h = 20\\text{ m}$.',
        explanationSi: '$v^2 = u^2 - 2gh \\implies 0 = 400 - 20h \\implies h = 20\\text{ m}$ වේ.',
      },
      {
        id: 'pq2',
        topic: 'Mechanics',
        topicSi: 'යාන්ත්‍ර විද්‍යාව',
        prompt: 'Two forces of $6\\text{ N}$ and $8\\text{ N}$ act perpendicular to each other. What is the resultant magnitude?',
        promptSi: 'එකිනෙකට ලම්බව ක්‍රියා කරන $6\\text{ N}$ හා $8\\text{ N}$ බල දෙකක සම්ප්‍රයුක්ත බලයේ විශාලත්වය කොපමණද?',
        options: ['2 N', '10 N', '14 N', '48 N'],
        optionsSi: ['2 N', '10 N', '14 N', '48 N'],
        correctIndex: 1,
        explanation: '$\\sqrt{6^2 + 8^2} = 10\\text{ N}$.',
        explanationSi: 'සම්ප්‍රයුක්ත බලය $= \\sqrt{6^2 + 8^2} = 10\\text{ N}$ වේ.',
      },
      {
        id: 'pq3',
        topic: 'Oscillations & Waves',
        topicSi: 'දෝලන හා තරංග',
        prompt: 'A wave has frequency $500\\text{ Hz}$ and wavelength $0.68\\text{ m}$. What is its speed?',
        promptSi: 'තරංගයක සංඛ්‍යාතය $500\\text{ Hz}$ සහ තරංග ආයාමය $0.68\\text{ m}$ නම් එහි වේගය කොපමණද?',
        options: ['170 m/s', '340 m/s', '500 m/s', '680 m/s'],
        optionsSi: ['170 m/s', '340 m/s', '500 m/s', '680 m/s'],
        correctIndex: 1,
        explanation: '$v = f\\lambda = 500 \\times 0.68 = 340\\text{ m/s}$.',
        explanationSi: '$v = f\\lambda = 500 \\times 0.68 = 340\\text{ m/s}$ වේ.',
      },
      {
        id: 'pq4',
        topic: 'Oscillations & Waves',
        topicSi: 'දෝලන හා තරංග',
        prompt: 'In simple harmonic motion, where is the magnitude of acceleration maximum?',
        promptSi: 'සරල අනුවර්තී චලිතයකදී ත්වරණයේ විශාලත්වය උපරිම වන්නේ කොතැනද?',
        options: [
          'At equilibrium position',
          'At half amplitude',
          'At extreme turning points',
          'Acceleration is constant everywhere',
        ],
        optionsSi: [
          'සමතුලිත පිහිටුමේදී',
          'විස්තාරයෙන් අඩකදී',
          'අන්ත හැරවුම් ලක්ෂ්‍යවලදී',
          'සෑම තැනම ත්වරණය නියත වේ',
        ],
        correctIndex: 2,
        explanation: '$a = -\\omega^2 x$, peaking at $x = \\pm A$.',
        explanationSi: '$a = -\\omega^2 x$ බැවින් විස්ථාපනය $x = \\pm A$ වන අන්ත ලක්ෂ්‍යවලදී ත්වරණය උපරිම වේ.',
      },
      {
        id: 'pq5',
        topic: 'Optics',
        topicSi: 'ප්‍රකාශ විද්‍යාව',
        prompt: 'Monochromatic light ($\\lambda = 600\\text{ nm}$) hits a grating of spacing $2.0\\,\\mu\\text{m}$ normally. What is $\\sin\\theta$ for the 2nd order maximum?',
        promptSi: 'තරංග ආයාමය $\\lambda = 600\\text{ nm}$ වූ ඒකවර්ණ ආලෝකය ග්‍රේටිං අන්තරය $2.0\\,\\mu\\text{m}$ වූ ග්‍රේටිමක් මත ලම්බව පතනය වේ. දෙවන අනුපිළිවෙල උපරිමය සඳහා $\\sin\\theta$ අගය කුමක්ද?',
        options: ['0.15', '0.30', '0.60', '0.80'],
        optionsSi: ['0.15', '0.30', '0.60', '0.80'],
        correctIndex: 2,
        explanation: '$d\\sin\\theta = n\\lambda \\implies \\sin\\theta = \\frac{2\\times 600\\times 10^{-9}}{2\\times 10^{-6}} = 0.60$.',
        explanationSi: '$d\\sin\\theta = n\\lambda \\implies \\sin\\theta = \\frac{2\\times 600\\times 10^{-9}}{2\\times 10^{-6}} = 0.60$ වේ.',
      },
      {
        id: 'pq6',
        topic: 'Thermal Physics',
        topicSi: 'තාප භෞතික විද්‍යාව',
        prompt: 'For an ideal gas undergoing an isothermal expansion, which quantity equals zero?',
        promptSi: 'පරිපූර්ණ වායුවක් සමතාප ප්‍රසාරණයකට භාජනය වන විට ශූන්‍ය වන රාශිය කුමක්ද?',
        options: [
          'Work done $W$',
          'Heat absorbed $Q$',
          'Change in internal energy $\\Delta U$',
          'Pressure change $\\Delta P$',
        ],
        optionsSi: [
          'කළ කාර්යය $W$',
          'අවශෝෂණය කළ තාපය $Q$',
          'අභ්‍යන්තර ශක්ති වෙනස $\\Delta U$',
          'පීඩන වෙනස $\\Delta P$',
        ],
        correctIndex: 2,
        explanation: 'At constant temperature, internal energy of an ideal gas stays constant ($\\Delta U = 0$).',
        explanationSi: 'නියත උෂ්ණත්වයේදී පරිපූර්ණ වායුවක අභ්‍යන්තර ශක්තිය නියතව පවතී ($\\Delta U = 0$).',
      },
      {
        id: 'pq7',
        topic: 'Mechanics',
        topicSi: 'යාන්ත්‍ර විද්‍යාව',
        prompt: 'A $4\\text{ kg}$ block on a rough horizontal floor is pulled by $20\\text{ N}$ against $4\\text{ N}$ friction. Find its acceleration.',
        promptSi: 'රළු තිරස් තලයක් මත ඇති $4\\text{ kg}$ කුට්ටියක් $4\\text{ N}$ ඝර්ෂණ බලයට එරෙහිව $20\\text{ N}$ බලයකින් අදිනු ලැබේ. එහි ත්වරණය සොයන්න.',
        options: ['2 m/s²', '4 m/s²', '5 m/s²', '6 m/s²'],
        optionsSi: ['2 m/s²', '4 m/s²', '5 m/s²', '6 m/s²'],
        correctIndex: 1,
        explanation: 'Net force $= 20 - 4 = 16\\text{ N}$, so $a = 16 / 4 = 4\\text{ m/s}^2$.',
        explanationSi: 'ශුද්ධ බලය $= 20 - 4 = 16\\text{ N}$ බැවින් $a = 16 / 4 = 4\\text{ m/s}^2$ වේ.',
      },
      {
        id: 'pq8',
        topic: 'Mechanics',
        topicSi: 'යාන්ත්‍ර විද්‍යාව',
        prompt: 'A stone is projected horizontally at $15\\text{ m/s}$ from a $20\\text{ m}$ high cliff ($g = 10\\text{ m/s}^2$). Find the horizontal range.',
        promptSi: 'මීටර් $20\\text{ m}$ ක් උස කඳු මුදුනකින් ගලක් $15\\text{ m/s}$ තිරස් වේගයෙන් ප්‍රක්ෂේපණය කෙරේ ($g = 10\\text{ m/s}^2$). එහි තිරස් පරාසය කොපමණද?',
        options: ['15 m', '20 m', '30 m', '45 m'],
        optionsSi: ['15 m', '20 m', '30 m', '45 m'],
        correctIndex: 2,
        explanation: 'Fall time $t = \\sqrt{2h/g} = \\sqrt{40/10} = 2\\text{ s}$, so range $R = 15 \\times 2 = 30\\text{ m}$.',
        explanationSi: 'පහත වැටෙන කාලය $t = \\sqrt{2h/g} = 2\\text{ s}$ බැවින් පරාසය $R = 15 \\times 2 = 30\\text{ m}$ වේ.',
      },
      {
        id: 'pq9',
        topic: 'Mechanics',
        topicSi: 'යාන්ත්‍ර විද්‍යාව',
        prompt: 'A uniform $2\\text{ m}$ rod pivoted at its center carries $10\\text{ N}$ downward $0.4\\text{ m}$ left of the pivot. What downward force at $0.8\\text{ m}$ right balances it?',
        promptSi: 'මධ්‍ය ලක්ෂ්‍යයෙන් භ්‍රමණය වන ඒකාකාර $2\\text{ m}$ දණ්ඩක විවර්තනයට $0.4\\text{ m}$ වම් පසින් $10\\text{ N}$ බලයක් පහළට ක්‍රියා කරයි. දකුණු පසින් $0.8\\text{ m}$ දුරින් තුලිත කිරීමට යෙදිය යුතු බලය කොපමණද?',
        options: ['5 N', '8 N', '10 N', '20 N'],
        optionsSi: ['5 N', '8 N', '10 N', '20 N'],
        correctIndex: 0,
        explanation: 'Clockwise moment equals anticlockwise moment: $10 \\times 0.4 = F \\times 0.8 \\implies F = 5\\text{ N}$.',
        explanationSi: 'ඝූර්ණ සමතුලිතතාව අනුව $10 \\times 0.4 = F \\times 0.8 \\implies F = 5\\text{ N}$ වේ.',
      },
      {
        id: 'pq10',
        topic: 'Mechanics',
        topicSi: 'යාන්ත්‍ර විද්‍යාව',
        prompt: 'A $0.5\\text{ kg}$ ball strikes a wall at $+6\\text{ m/s}$ and rebounds perpendicularly at $-4\\text{ m/s}$. What is the impulse magnitude?',
        promptSi: '$0.5\\text{ kg}$ බෝලයක් $+6\\text{ m/s}$ වේගයෙන් බිත්තියක ගැටී ලම්බව $-4\\text{ m/s}$ වේගයෙන් ආපසු පොළා පනී. ආවේගයේ විශාලත්වය කොපමණද?',
        options: ['1 N·s', '5 N·s', '10 N·s', '12 N·s'],
        optionsSi: ['1 N·s', '5 N·s', '10 N·s', '12 N·s'],
        correctIndex: 1,
        explanation: '$|\\Delta p| = m|v - u| = 0.5 \\times |{-4} - 6| = 5\\text{ N}\\cdot\\text{s}$.',
        explanationSi: '$|\\Delta p| = m|v - u| = 0.5 \\times |{-4} - 6| = 5\\text{ N}\\cdot\\text{s}$ වේ.',
      },
      {
        id: 'pq11',
        topic: 'Oscillations & Waves',
        topicSi: 'දෝලන හා තරංග',
        prompt: 'If the length $L$ of a simple pendulum is quadrupled ($4L$), how does its period $T$ change?',
        promptSi: 'සරල අවලම්බයක දිග $L$ සිව්ගුණ කළහොත් ($4L$), එහි ආවර්ත කාලය $T$ කෙසේ වෙනස් වේද?',
        options: ['Halves ($T/2$)', 'Unchanged ($T$)', 'Doubles ($2T$)', 'Quadruples ($4T$)'],
        optionsSi: ['අඩක් වේ ($T/2$)', 'වෙනස් නොවේ ($T$)', 'දෙගුණ වේ ($2T$)', 'සිව්ගුණ වේ ($4T$)'],
        correctIndex: 2,
        explanation: '$T = 2\\pi\\sqrt{L/g} \\propto \\sqrt{L}$, so $\\sqrt{4} = 2$ times the original period.',
        explanationSi: '$T \\propto \\sqrt{L}$ බැවින් දිග $4$ ගුණ වන විට ආවර්ත කාලය $2$ ගුණ වේ.',
      },
      {
        id: 'pq12',
        topic: 'Oscillations & Waves',
        topicSi: 'දෝලන හා තරංග',
        prompt: 'A stretched string of length $1.2\\text{ m}$ fixed at both ends vibrates in its 3rd harmonic (3 loops). What is the wavelength?',
        promptSi: 'දෙකෙළවරින්ම ගැටගසා ඇති $1.2\\text{ m}$ දිග ඇදි තන්තුවක් එහි $3$ වැනි ප්‍රසංවාදයෙන් (ලූප $3$ කින්) කම්පනය වේ. තරංග ආයාමය කොපමණද?',
        options: ['0.4 m', '0.8 m', '1.2 m', '2.4 m'],
        optionsSi: ['0.4 m', '0.8 m', '1.2 m', '2.4 m'],
        correctIndex: 1,
        explanation: '3 loops span $L = \\frac{3}{2}\\lambda = 1.2\\text{ m} \\implies \\lambda = 0.8\\text{ m}$.',
        explanationSi: 'ලූප $3$ ක් සඳහා $L = \\frac{3}{2}\\lambda = 1.2\\text{ m} \\implies \\lambda = 0.8\\text{ m}$ වේ.',
      },
      {
        id: 'pq13',
        topic: 'Oscillations & Waves',
        topicSi: 'දෝලන හා තරංග',
        prompt: 'A whistle emitting $320\\text{ Hz}$ moves toward a stationary listener at $20\\text{ m/s}$ (speed of sound $340\\text{ m/s}$). Observed frequency is:',
        promptSi: '$320\\text{ Hz}$ ධ්වනි සංඛ්‍යාතයක් නිකුත් කරන නළාවක් නිශ්චල නිරීක්ෂකයෙකු දෙසට $20\\text{ m/s}$ වේගයෙන් ළඟා වේ (ධ්වනි වේගය $340\\text{ m/s}$). ඇසෙන සංඛ්‍යාතය කීයද?',
        options: ['300 Hz', '320 Hz', '340 Hz', '360 Hz'],
        optionsSi: ['300 Hz', '320 Hz', '340 Hz', '360 Hz'],
        correctIndex: 2,
        explanation: '$f\' = f\\frac{v}{v - v_s} = 320\\times\\frac{340}{340 - 20} = 340\\text{ Hz}$.',
        explanationSi: '$f\' = f\\frac{v}{v - v_s} = 320\\times\\frac{340}{320} = 340\\text{ Hz}$ වේ.',
      },
      {
        id: 'pq14',
        topic: 'Optics',
        topicSi: 'ප්‍රකාශ විද්‍යාව',
        prompt: 'An object is placed $30\\text{ cm}$ in front of a thin converging lens of focal length $20\\text{ cm}$. Where does the image form?',
        promptSi: 'නාභීය දුර $20\\text{ cm}$ වූ තුනී අභිසාරී කාචයක් ඉදිරියෙන් $30\\text{ cm}$ දුරින් වස්තුවක් තබා ඇත. ප්‍රතිබිම්බය සෑදෙන්නේ කොතැනද?',
        options: ['12 cm (virtual)', '30 cm (real)', '60 cm (real)', '60 cm (virtual)'],
        optionsSi: ['12 cm (අතාත්වික)', '30 cm (තාත්වික)', '60 cm (තාත්වික)', '60 cm (අතාත්වික)'],
        correctIndex: 2,
        explanation: '$\\frac{1}{v} = \\frac{1}{f} - \\frac{1}{u} = \\frac{1}{20} - \\frac{1}{30} = \\frac{1}{60} \\implies v = 60\\text{ cm}$ (real).',
        explanationSi: '$\\frac{1}{v} = \\frac{1}{20} - \\frac{1}{30} = \\frac{1}{60} \\implies v = 60\\text{ cm}$ (තාත්වික ප්‍රතිබිම්බයකි).',
      },
      {
        id: 'pq15',
        topic: 'Optics',
        topicSi: 'ප්‍රකාශ විද්‍යාව',
        prompt: 'Light travels from glass ($n = 1.5$) toward air ($n = 1.0$). What is the critical angle $c$ for total internal reflection?',
        promptSi: 'වීදුරු ($n = 1.5$) තුළ සිට වාතය ($n = 1.0$) දෙසට ආලෝකය ගමන් කරයි. පූර්ණ අභ්‍යන්තර පරාවර්තනය සඳහා අවධි කෝණය $c$ කුමක්ද?',
        options: ['$\\sin^{-1}(0.50)$', '$\\sin^{-1}(2/3)$', '$\\sin^{-1}(0.75)$', '$\\sin^{-1}(0.90)$'],
        optionsSi: ['$\\sin^{-1}(0.50)$', '$\\sin^{-1}(2/3)$', '$\\sin^{-1}(0.75)$', '$\\sin^{-1}(0.90)$'],
        correctIndex: 1,
        explanation: '$\\sin c = \\frac{1}{n} = \\frac{1}{1.5} = \\frac{2}{3}$.',
        explanationSi: '$\\sin c = \\frac{1}{n} = \\frac{1}{1.5} = \\frac{2}{3}$ බැවින් $c = \\sin^{-1}(2/3)$ වේ.',
      },
      {
        id: 'pq16',
        topic: 'Optics',
        topicSi: 'ප්‍රකාශ විද්‍යාව',
        prompt: 'In Young’s double-slit experiment with $D = 2.0\\text{ m}$, slit separation $a = 0.5\\text{ mm}$, and $\\lambda = 500\\text{ nm}$, find the fringe spacing.',
        promptSi: 'යංගේ ද්වි-විවර පරීක්ෂණයකදී $D = 2.0\\text{ m}$, විවර අතර පරතරය $a = 0.5\\text{ mm}$ සහ $\\lambda = 500\\text{ nm}$ නම් බැමි අතර පරතරය කොපමණද?',
        options: ['1.0 mm', '2.0 mm', '4.0 mm', '5.0 mm'],
        optionsSi: ['1.0 mm', '2.0 mm', '4.0 mm', '5.0 mm'],
        correctIndex: 1,
        explanation: '$y = \\frac{\\lambda D}{a} = \\frac{500\\times 10^{-9}\\times 2.0}{0.5\\times 10^{-3}} = 2.0\\text{ mm}$.',
        explanationSi: '$y = \\frac{\\lambda D}{a} = \\frac{500\\times 10^{-9}\\times 2.0}{0.5\\times 10^{-3}} = 2.0\\text{ mm}$ වේ.',
      },
      {
        id: 'pq17',
        topic: 'Thermal Physics',
        topicSi: 'තාප භෞතික විද්‍යාව',
        prompt: 'A fixed mass of ideal gas in a rigid cylinder at $300\\text{ K}$ and $100\\text{ kPa}$ is heated to $450\\text{ K}$. Find the new pressure.',
        promptSi: 'දෘඪ සිලින්ඩරයක $300\\text{ K}$ උෂ්ණත්වයේදී $100\\text{ kPa}$ පීඩනයක පවතින නියත පරිපූර්ණ වායු ස්කන්ධයක් $450\\text{ K}$ දක්වා රත් කෙරේ. නව පීඩනය කීයද?',
        options: ['67 kPa', '125 kPa', '150 kPa', '200 kPa'],
        optionsSi: ['67 kPa', '125 kPa', '150 kPa', '200 kPa'],
        correctIndex: 2,
        explanation: 'At constant volume, $P_2 = P_1(T_2/T_1) = 100 \\times (450/300) = 150\\text{ kPa}$.',
        explanationSi: 'නියත පරිමාවේදී $P_2 = P_1(T_2/T_1) = 100 \\times (450/300) = 150\\text{ kPa}$ වේ.',
      },
      {
        id: 'pq18',
        topic: 'Thermal Physics',
        topicSi: 'තාප භෞතික විද්‍යාව',
        prompt: 'How much heat energy raises the temperature of $2\\text{ kg}$ of water ($c = 4200\\text{ J kg}^{-1}\\text{K}^{-1}$) by $10\\text{ K}$?',
        promptSi: 'ජලය $2\\text{ kg}$ ($c = 4200\\text{ J kg}^{-1}\\text{K}^{-1}$) ක උෂ්ණත්වය $10\\text{ K}$ කින් ඉහළ නැංවීමට අවශ්‍ය තාප ශක්තිය කොපමණද?',
        options: ['8.4 kJ', '42 kJ', '84 kJ', '420 kJ'],
        optionsSi: ['8.4 kJ', '42 kJ', '84 kJ', '420 kJ'],
        correctIndex: 2,
        explanation: '$Q = mc\\Delta T = 2 \\times 4200 \\times 10 = 84\\,000\\text{ J} = 84\\text{ kJ}$.',
        explanationSi: '$Q = mc\\Delta T = 2 \\times 4200 \\times 10 = 84\\,000\\text{ J} = 84\\text{ kJ}$ වේ.',
      },
    ],
  },
  {
    id: 'builtin_physics_fields',
    title: 'Physics A/L Fields — Gravitation, Electricity & Nuclear',
    titleSi: 'භෞතික විද්‍යාව ක්ෂේත්‍ර — ගුරුත්වාකර්ෂණය, විද්‍යුතය හා න්‍යෂ්ටික විද්‍යාව',
    subject: 'Physics',
    educationLevels: ['al', 'university'],
    durationMin: 30,
    questions: [
      {
        id: 'pf1',
        topic: 'Gravitation',
        topicSi: 'ගුරුත්වාකර්ෂණය',
        prompt: 'If a satellite orbits at radius $2R$ around Earth (surface gravity $g$, radius $R$), its centripetal acceleration is:',
        promptSi: 'පෘථිවිය වටා (පෘෂ්ඨීය ගුරුත්වය $g$, අරය $R$) $2R$ අරයක් ඇති කක්ෂයක ගමන් කරන චන්ද්‍රිකාවක කේන්ද්‍රාභිසාරී ත්වරණය කොපමණද?',
        options: ['$g/2$', '$g/4$', '$g/8$', '$2g$'],
        optionsSi: ['$g/2$', '$g/4$', '$g/8$', '$2g$'],
        correctIndex: 1,
        explanation: '$g(r) \\propto 1/r^2$, so doubling radius reduces field strength to $g/4$.',
        explanationSi: '$g(r) \\propto 1/r^2$ බැවින් අරය දෙගුණ වන විට ක්ෂේත්‍ර තීව්‍රතාව $g/4$ දක්වා අඩු වේ.',
      },
      {
        id: 'pf2',
        topic: 'Electrostatics',
        topicSi: 'ස්ථිති විද්‍යුතය',
        prompt: 'Two identical capacitors of capacitance $C$ are connected in series across voltage $V$. Total energy stored is:',
        promptSi: 'ධාරිතාව $C$ බැගින් වූ සමාන ධාරිත්‍රක දෙකක් ශ්‍රේණිගතව $V$ විභව අන්තරයක් හරහා සම්බන්ධ කර ඇත. ගබඩා වන මුළු ශක්තිය කොපමණද?',
        options: ['$\\frac{1}{4}CV^2$', '$\\frac{1}{2}CV^2$', '$CV^2$', '$2CV^2$'],
        optionsSi: ['$\\frac{1}{4}CV^2$', '$\\frac{1}{2}CV^2$', '$CV^2$', '$2CV^2$'],
        correctIndex: 0,
        explanation: '$C_{\\text{eq}} = C/2$, so $U = \\frac{1}{2}(C/2)V^2 = \\frac{1}{4}CV^2$.',
        explanationSi: 'සමක ධාරිතාව $C_{\\text{eq}} = C/2$ බැවින් $U = \\frac{1}{2}(C/2)V^2 = \\frac{1}{4}CV^2$ වේ.',
      },
      {
        id: 'pf3',
        topic: 'Current Electricity',
        topicSi: 'ධාරා විද්‍යුතය',
        prompt: 'Three $6\\,\\Omega$ resistors are connected in parallel. What is the equivalent resistance?',
        promptSi: '$6\\,\\Omega$ ප්‍රතිරෝධක තුනක් සමාන්තරගතව සම්බන්ධ කළ විට සමක ප්‍රතිරෝධය කොපමණද?',
        options: ['2 Ω', '3 Ω', '6 Ω', '18 Ω'],
        optionsSi: ['2 Ω', '3 Ω', '6 Ω', '18 Ω'],
        correctIndex: 0,
        explanation: '$1/R_{\\text{eq}} = 3/6 = 1/2 \\implies R_{\\text{eq}} = 2\\,\\Omega$.',
        explanationSi: '$1/R_{\\text{eq}} = 3/6 = 1/2 \\implies R_{\\text{eq}} = 2\\,\\Omega$ වේ.',
      },
      {
        id: 'pf4',
        topic: 'Electromagnetism',
        topicSi: 'විද්‍යුත්චුම්බකත්වය',
        prompt: 'According to Lenz’s Law, the direction of induced EMF always:',
        promptSi: 'ලෙන්ස්ගේ නියමයට අනුව, ප්‍රේරිත විද්‍යුත් ගාමක බලයේ දිශාව සෑම විටම:',
        options: [
          'Reinforces the applied magnetic field',
          'Opposes the change in magnetic flux linkage producing it',
          'Flows clockwise in any coil',
          'Remains zero when flux changes linearly',
        ],
        optionsSi: [
          'යොදන ලද චුම්බක ක්ෂේත්‍රය ශක්තිමත් කරයි',
          'එය නිපදවීමට හේතු වන චුම්බක ස්‍රාව බන්ධන වෙනසට විරුද්ධ වේ',
          'ඕනෑම දඟරයක දක්ෂිණාවර්තව ගලා යයි',
          'ස්‍රාවය රේඛීයව වෙනස් වන විට ශූන්‍යව පවතී',
        ],
        correctIndex: 1,
        explanation: 'Conservation of energy requires induced current to oppose the flux change.',
        explanationSi: 'ශක්ති සංස්ථිති නියමය අනුව ප්‍රේරිත ධාරාව ස්‍රාව වෙනසට ප්‍රතිරෝධී විය යුතුය.',
      },
      {
        id: 'pf5',
        topic: 'Electronics',
        topicSi: 'ඉලෙක්ට්‍රොනික විද්‍යාව',
        prompt: 'An inverting ideal op-amp has $R_{\\text{in}} = 10\\text{ k}\\Omega$ and $R_f = 100\\text{ k}\\Omega$. What is the closed-loop voltage gain?',
        promptSi: 'ප්‍රතිවර්තක පරිපූර්ණ කාරක වර්ධකයක $R_{\\text{in}} = 10\\text{ k}\\Omega$ සහ $R_f = 100\\text{ k}\\Omega$ නම් සංවෘත-පුඩු වෝල්ටීයතා ලාභය කොපමණද?',
        options: ['+10', '-10', '+11', '-0.1'],
        optionsSi: ['+10', '-10', '+11', '-0.1'],
        correctIndex: 1,
        explanation: 'Inverting gain $A_v = -R_f / R_{\\text{in}} = -100/10 = -10$.',
        explanationSi: 'ප්‍රතිවර්තක ලාභය $A_v = -R_f / R_{\\text{in}} = -100/10 = -10$ වේ.',
      },
      {
        id: 'pf6',
        topic: 'Nuclear & Radiation',
        topicSi: 'න්‍යෂ්ටික හා විකිරණ විද්‍යාව',
        prompt: 'A radioactive isotope has half-life $4\\text{ h}$. What fraction of nuclei remains undecayed after $12\\text{ h}$?',
        promptSi: 'විකිරණශීලී සමස්ථානිකයක අර්ධ ආයු කාලය පැය $4\\text{ h}$ කි. පැය $12\\text{ h}$ කට පසු ක්ෂය නොවී ඉතිරි වන න්‍යෂ්ටි භාගය කොපමණද?',
        options: ['1/4', '1/6', '1/8', '1/16'],
        optionsSi: ['1/4', '1/6', '1/8', '1/16'],
        correctIndex: 2,
        explanation: '$12\\text{ h} = 3$ half-lives, leaving $(1/2)^3 = 1/8$.',
        explanationSi: 'පැය $12\\text{ h}$ යනු අර්ධ ආයු කාල $3$ කි; එබැවින් ඉතිරි භාගය $(1/2)^3 = 1/8$ වේ.',
      },
      {
        id: 'pf7',
        topic: 'Gravitational Fields',
        topicSi: 'ගුරුත්වාකර්ෂණ ක්ෂේත්‍ර',
        prompt: 'If escape velocity from a planet surface is $v_e$, what is the orbital speed of a satellite skimming just above its surface?',
        promptSi: 'ග්‍රහලෝකයක පෘෂ්ඨයෙන් ගැලවුම් ප්‍රවේගය $v_e$ නම්, එහි පෘෂ්ඨයට ඉතා ආසන්නව කක්ෂගත වන චන්ද්‍රිකාවක කක්ෂීය වේගය කොපමණද?',
        options: ['$v_e / 2$', '$v_e / \\sqrt{2}$', '$v_e$', '$\\sqrt{2}\\,v_e$'],
        optionsSi: ['$v_e / 2$', '$v_e / \\sqrt{2}$', '$v_e$', '$\\sqrt{2}\\,v_e$'],
        correctIndex: 1,
        explanation: '$v_e = \\sqrt{2gR}$ while $v_o = \\sqrt{gR} = v_e / \\sqrt{2}$.',
        explanationSi: '$v_e = \\sqrt{2gR}$ හා කක්ෂීය වේගය $v_o = \\sqrt{gR} = v_e / \\sqrt{2}$ වේ.',
      },
      {
        id: 'pf8',
        topic: 'Gravitational Fields',
        topicSi: 'ගුරුත්වාකර්ෂණ ක්ෂේත්‍ර',
        prompt: 'Gravitational potential at Earth’s surface (radius $R$) is $-6.0\\times 10^7\\text{ J/kg}$. What is the potential at distance $3R$ from Earth’s center?',
        promptSi: 'පෘථිවි පෘෂ්ඨයේ (අරය $R$) ගුරුත්වාකර්ෂණ විභවය $-6.0\\times 10^7\\text{ J/kg}$ වේ. පෘථිවි කේන්ද්‍රයේ සිට $3R$ දුරින් විභවය කොපමණද?',
        options: ['$-2.0\\times 10^7\\text{ J/kg}$', '$-0.67\\times 10^7\\text{ J/kg}$', '$-1.8\\times 10^8\\text{ J/kg}$', '$-3.0\\times 10^7\\text{ J/kg}$'],
        optionsSi: ['$-2.0\\times 10^7\\text{ J/kg}$', '$-0.67\\times 10^7\\text{ J/kg}$', '$-1.8\\times 10^8\\text{ J/kg}$', '$-3.0\\times 10^7\\text{ J/kg}$'],
        correctIndex: 0,
        explanation: '$V = -GM/r \\propto 1/r$, so at $3R$ it equals $-6.0\\times 10^7 / 3 = -2.0\\times 10^7\\text{ J/kg}$.',
        explanationSi: '$V = -GM/r \\propto 1/r$ බැවින් $3R$ දුරේදී විභවය $-6.0\\times 10^7 / 3 = -2.0\\times 10^7\\text{ J/kg}$ වේ.',
      },
      {
        id: 'pf9',
        topic: 'Electric Fields',
        topicSi: 'විද්‍යුත් ක්ෂේත්‍ර',
        prompt: 'Two point charges $+q$ and $+4q$ are fixed distance $3d$ apart. Where between them is the net electric field zero?',
        promptSi: 'ලක්ෂ්‍යාකාර ආරෝපණ $+q$ සහ $+4q$ එකිනෙකින් $3d$ දුරින් තබා ඇත. ඒවා අතර ශුද්ධ විද්‍යුත් ක්ෂේත්‍ර තීව්‍රතාව ශූන්‍ය වන්නේ $+q$ සිට කොපමණ දුරකද?',
        options: ['Distance $d$ from $+q$', 'Distance $1.5d$ from $+q$', 'Distance $2d$ from $+q$', 'Nowhere between them'],
        optionsSi: ['$+q$ සිට $d$ දුරින්', '$+q$ සිට $1.5d$ දුරින්', '$+q$ සිට $2d$ දුරින්', 'අතර කිසිම තැනක නොවේ'],
        correctIndex: 0,
        explanation: '$\\frac{q}{x^2} = \\frac{4q}{(3d-x)^2} \\implies 3d - x = 2x \\implies x = d$.',
        explanationSi: '$\\frac{q}{x^2} = \\frac{4q}{(3d-x)^2} \\implies 3d - x = 2x \\implies x = d$ වේ.',
      },
      {
        id: 'pf10',
        topic: 'Electric Fields',
        topicSi: 'විද්‍යුත් ක්ෂේත්‍ර',
        prompt: 'A uniform electric field of $2000\\text{ V/m}$ exists between parallel plates $5\\text{ mm}$ apart. Find the potential difference.',
        promptSi: '$5\\text{ mm}$ පරතරයකින් පිහිටි සමාන්තර තහඩු දෙකක් අතර $2000\\text{ V/m}$ ඒකාකාර විද්‍යුත් ක්ෂේත්‍රයක් ඇත. විභව අන්තරය කොපමණද?',
        options: ['4 V', '10 V', '40 V', '100 V'],
        optionsSi: ['4 V', '10 V', '40 V', '100 V'],
        correctIndex: 1,
        explanation: '$V = Ed = 2000 \\times 0.005 = 10\\text{ V}$.',
        explanationSi: '$V = Ed = 2000 \\times 0.005 = 10\\text{ V}$ වේ.',
      },
      {
        id: 'pf11',
        topic: 'Current Electricity',
        topicSi: 'ධාරා විද්‍යුතය',
        prompt: 'A uniform copper wire of resistance $R$ is stretched uniformly to double its length (volume constant). What is its new resistance?',
        promptSi: 'ප්‍රතිරෝධය $R$ වූ ඒකාකාර තඹ කම්බියක් නියත පරිමාවෙන් යුතුව දිග දෙගුණ වන තෙක් අදින ලදී. නව ප්‍රතිරෝධය කොපමණද?',
        options: ['$R/2$', '$2R$', '$4R$', '$8R$'],
        optionsSi: ['$R/2$', '$2R$', '$4R$', '$8R$'],
        correctIndex: 2,
        explanation: 'Doubling $L$ halves area $A$, so $R\' = \\rho(2L)/(A/2) = 4R$.',
        explanationSi: 'දිග $2L$ වන විට හරස්කඩ වර්ගඵලය $A/2$ වන බැවින් $R\' = 4R$ වේ.',
      },
      {
        id: 'pf12',
        topic: 'Current Electricity',
        topicSi: 'ධාරා විද්‍යුතය',
        prompt: 'A cell of EMF $6\\text{ V}$ and internal resistance $1\\,\\Omega$ supplies current to a $5\\,\\Omega$ resistor. What is the terminal voltage?',
        promptSi: 'විද්‍යුත් ගාමක බලය $6\\text{ V}$ හා අභ්‍යන්තර ප්‍රතිරෝධය $1\\,\\Omega$ වූ කෝෂයක් $5\\,\\Omega$ ප්‍රතිරෝධකයකට සම්බන්ධ කර ඇත. අග්‍ර විභව අන්තරය කොපමණද?',
        options: ['1 V', '4 V', '5 V', '6 V'],
        optionsSi: ['1 V', '4 V', '5 V', '6 V'],
        correctIndex: 2,
        explanation: '$I = 6 / (5+1) = 1\\text{ A}$, so $V = E - Ir = 6 - 1(1) = 5\\text{ V}$.',
        explanationSi: '$I = 6 / (5+1) = 1\\text{ A}$ බැවින් $V = E - Ir = 5\\text{ V}$ වේ.',
      },
      {
        id: 'pf13',
        topic: 'Current Electricity',
        topicSi: 'ධාරා විද්‍යුතය',
        prompt: 'Find the maximum power transferable to an external load from a $12\\text{ V}$ cell with internal resistance $3\\,\\Omega$.',
        promptSi: '$12\\text{ V}$ විද්‍යුත් ගාමක බලය හා $3\\,\\Omega$ අභ්‍යන්තර ප්‍රතිරෝධය ඇති කෝෂයකින් බාහිර භාරයකට සැපයිය හැකි උපරිම ක්ෂමතාව කොපමණද?',
        options: ['6 W', '12 W', '24 W', '48 W'],
        optionsSi: ['6 W', '12 W', '24 W', '48 W'],
        correctIndex: 1,
        explanation: '$P_{\\max} = \\frac{E^2}{4r} = \\frac{144}{4\\times 3} = 12\\text{ W}$ (when $R = 3\\,\\Omega$).',
        explanationSi: '$P_{\\max} = \\frac{E^2}{4r} = \\frac{144}{12} = 12\\text{ W}$ ($R = 3\\,\\Omega$ විට).',
      },
      {
        id: 'pf14',
        topic: 'Electromagnetism',
        topicSi: 'විද්‍යුත්චුම්බකත්වය',
        prompt: 'A $0.5\\text{ m}$ wire carries $4\\text{ A}$ perpendicular to a uniform magnetic field $B = 0.3\\text{ T}$. Find the magnetic force on it.',
        promptSi: '$0.3\\text{ T}$ ඒකාකාර චුම්බක ක්ෂේත්‍රයකට ලම්බව තබා ඇති $0.5\\text{ m}$ දිග කම්බියකින් $4\\text{ A}$ ධාරාවක් ගලයි. එය මත ක්‍රියා කරන චුම්බක බලය කොපමණද?',
        options: ['0.3 N', '0.6 N', '1.2 N', '2.4 N'],
        optionsSi: ['0.3 N', '0.6 N', '1.2 N', '2.4 N'],
        correctIndex: 1,
        explanation: '$F = BIL\\sin 90^\\circ = 0.3 \\times 4 \\times 0.5 = 0.6\\text{ N}$.',
        explanationSi: '$F = BIL = 0.3 \\times 4 \\times 0.5 = 0.6\\text{ N}$ වේ.',
      },
      {
        id: 'pf15',
        topic: 'Electromagnetism',
        topicSi: 'විද්‍යුත්චුම්බකත්වය',
        prompt: 'An ideal transformer has $200$ primary turns connected to $240\\text{ V}$ AC and $50$ secondary turns. Find the secondary EMF.',
        promptSi: 'පරිපූර්ණ පරිණාමකයක ප්‍රාථමික දඟරයේ පොට $200$ ක් $240\\text{ V}$ ප්‍රත්‍යාවර්ත සැපයුමකට සම්බන්ධ කර ඇති අතර ද්විතීයික දඟරයේ පොට $50$ කි. ද්විතීයික විභවය කොපමණද?',
        options: ['60 V', '120 V', '480 V', '960 V'],
        optionsSi: ['60 V', '120 V', '480 V', '960 V'],
        correctIndex: 0,
        explanation: '$V_s = V_p \\frac{N_s}{N_p} = 240 \\times \\frac{50}{200} = 60\\text{ V}$.',
        explanationSi: '$V_s = V_p \\frac{N_s}{N_p} = 240 \\times \\frac{50}{200} = 60\\text{ V}$ වේ.',
      },
      {
        id: 'pf16',
        topic: 'Electronics',
        topicSi: 'ඉලෙක්ට්‍රොනික විද්‍යාව',
        prompt: 'Which 2-input logic gate produces output LOW ($0$) ONLY when BOTH inputs are HIGH ($1$)?',
        promptSi: 'ආදාන දෙකම ඉහළ ($1$) වන විට පමණක් ප්‍රතිදානය පහළ ($0$) වන ද්වි-ආදාන තර්ක ද්වාරය කුමක්ද?',
        options: ['AND', 'OR', 'NAND', 'NOR'],
        optionsSi: ['AND', 'OR', 'NAND', 'NOR'],
        correctIndex: 2,
        explanation: 'NAND output is $\\overline{A\\cdot B}$, which equals $0$ solely when $A=1$ and $B=1$.',
        explanationSi: 'NAND ද්වාරයේ ප්‍රතිදානය $\\overline{A\\cdot B}$ වන අතර $A=1, B=1$ විට පමණක් $0$ වේ.',
      },
      {
        id: 'pf17',
        topic: 'Nuclear & Radiation',
        topicSi: 'න්‍යෂ්ටික හා විකිරණ විද්‍යාව',
        prompt: 'Photons of energy $5.2\\text{ eV}$ strike a metal surface with work function $2.2\\text{ eV}$. What is the maximum kinetic energy of photoelectrons?',
        promptSi: 'කාර්ය ශ්‍රිතය $2.2\\text{ eV}$ වූ ලෝහ පෘෂ්ඨයක් මත $5.2\\text{ eV}$ ශක්තියැති ෆෝටෝන පතනය වේ. ප්‍රකාශ ඉලෙක්ට්‍රෝනවල උපරිම චාලක ශක්තිය කොපමණද?',
        options: ['2.2 eV', '3.0 eV', '5.2 eV', '7.4 eV'],
        optionsSi: ['2.2 eV', '3.0 eV', '5.2 eV', '7.4 eV'],
        correctIndex: 1,
        explanation: '$K_{\\max} = hf - \\phi = 5.2 - 2.2 = 3.0\\text{ eV}$.',
        explanationSi: '$K_{\\max} = hf - \\phi = 5.2 - 2.2 = 3.0\\text{ eV}$ වේ.',
      },
      {
        id: 'pf18',
        topic: 'Nuclear & Radiation',
        topicSi: 'න්‍යෂ්ටික හා විකිරණ විද්‍යාව',
        prompt: 'In the nuclear decay $^{238}_{92}\\text{U} \\to ^{234}_{90}\\text{Th} + X$, what is particle $X$?',
        promptSi: '$^{238}_{92}\\text{U} \\to ^{234}_{90}\\text{Th} + X$ න්‍යෂ්ටික ක්ෂය වීමේදී $X$ අංශුව කුමක්ද?',
        options: ['Alpha particle ($^4_2\\text{He}$)', 'Beta-minus ($e^-$)', 'Gamma photon ($\\gamma$)', 'Neutron ($^1_0n$)'],
        optionsSi: ['ඇල්ෆා අංශුවක් ($^4_2\\text{He}$)', 'බීටා-සෘණ අංශුවක් ($e^-$)', 'ගැමා ෆෝටෝනයක් ($\\gamma$)', 'නියුට්‍රෝනයක් ($^1_0n$)'],
        correctIndex: 0,
        explanation: 'Mass number drops by $4$ and atomic number drops by $2$, identifying an $\\alpha$ particle.',
        explanationSi: 'ස්කන්ධ ක්‍රමාංකය $4$ කින් හා පරමාණුක ක්‍රමාංකය $2$ කින් අඩු වන බැවින් $X$ යනු ඇල්ෆා ($\\alpha$) අංශුවකි.',
      },
    ],
  },
  {
    id: 'builtin_maths_core',
    title: 'Pure Maths A/L — Calculus, Complex, Series & Matrices',
    titleSi: 'ශුද්ධ ගණිතය උ/පෙළ — කලනය, සංකීර්ණ සංඛ්‍යා, ශ්‍රේණි හා න්‍යාස',
    subject: 'Maths',
    educationLevels: ['al', 'university'],
    durationMin: 30,
    questions: [
      {
        id: 'mq1',
        topic: 'Calculus',
        topicSi: 'කලනය',
        prompt: 'What is $\\frac{d}{dx}\\ln(3x^2 + 1)$?',
        promptSi: '$\\frac{d}{dx}\\ln(3x^2 + 1)$ හි ව්‍යුත්පන්නය කුමක්ද?',
        options: ['$\\frac{6x}{3x^2+1}$', '$\\frac{1}{3x^2+1}$', '$\\frac{6}{3x^2+1}$', '$\\frac{3x^2}{3x^2+1}$'],
        optionsSi: ['$\\frac{6x}{3x^2+1}$', '$\\frac{1}{3x^2+1}$', '$\\frac{6}{3x^2+1}$', '$\\frac{3x^2}{3x^2+1}$'],
        correctIndex: 0,
        explanation: 'Chain rule gives $6x / (3x^2 + 1)$.',
        explanationSi: 'දාම නීතිය අනුව $6x / (3x^2 + 1)$ ලැබේ.',
      },
      {
        id: 'mq2',
        topic: 'Calculus',
        topicSi: 'කලනය',
        prompt: 'Evaluate $\\int_1^4 2x\\,dx$.',
        promptSi: '$\\int_1^4 2x\\,dx$ හි අගය සොයන්න.',
        options: ['6', '12', '15', '16'],
        optionsSi: ['6', '12', '15', '16'],
        correctIndex: 2,
        explanation: '$[x^2]_1^4 = 16 - 1 = 15$.',
        explanationSi: '$[x^2]_1^4 = 16 - 1 = 15$ වේ.',
      },
      {
        id: 'mq3',
        topic: 'Algebra',
        topicSi: 'වීජ ගණිතය',
        prompt: 'If the roots of $x^2 - 5x + k = 0$ have product $6$, what is $k$?',
        promptSi: '$x^2 - 5x + k = 0$ සමීකරණයේ මූලවල ගුණිතය $6$ නම් $k$ හි අගය කුමක්ද?',
        options: ['-6', '5', '6', '11'],
        optionsSi: ['-6', '5', '6', '11'],
        correctIndex: 2,
        explanation: 'Product of roots $= c/a = k = 6$.',
        explanationSi: 'මූලවල ගුණිතය $= c/a = k = 6$ වේ.',
      },
      {
        id: 'mq4',
        topic: 'Complex Numbers',
        topicSi: 'සංකීර්ණ සංඛ්‍යා',
        prompt: 'Using De Moivre’s theorem, what is $(\\cos\\frac{\\pi}{6} + i\\sin\\frac{\\pi}{6})^3$?',
        promptSi: 'ඩී මොයිවර්ගේ ප්‍රමේයය අනුව $(\\cos\\frac{\\pi}{6} + i\\sin\\frac{\\pi}{6})^3$ හි අගය කුමක්ද?',
        options: ['$1$', '$i$', '$-1$', '$-i$'],
        optionsSi: ['$1$', '$i$', '$-1$', '$-i$'],
        correctIndex: 1,
        explanation: '$\\cos(\\pi/2) + i\\sin(\\pi/2) = i$.',
        explanationSi: '$\\cos(\\pi/2) + i\\sin(\\pi/2) = i$ වේ.',
      },
      {
        id: 'mq5',
        topic: 'Series',
        topicSi: 'ශ්‍රේණි',
        prompt: 'Find the sum to infinity of the GP $6 + 2 + \\frac{2}{3} + \\cdots$',
        promptSi: '$6 + 2 + \\frac{2}{3} + \\cdots$ ගුණෝත්තර ශ්‍රේණියේ අනන්තය දක්වා ඓක්‍යය සොයන්න.',
        options: ['8', '9', '12', '18'],
        optionsSi: ['8', '9', '12', '18'],
        correctIndex: 1,
        explanation: '$S_\\infty = \\frac{6}{1 - 1/3} = 9$.',
        explanationSi: '$S_\\infty = \\frac{6}{1 - 1/3} = 9$ වේ.',
      },
      {
        id: 'mq6',
        topic: 'Matrices',
        topicSi: 'න්‍යාස',
        prompt: 'For $A = \\begin{pmatrix} 3 & 2 \\\\ 5 & 4 \\end{pmatrix}$, what is $\\det(A)$?',
        promptSi: '$A = \\begin{pmatrix} 3 & 2 \\\\ 5 & 4 \\end{pmatrix}$ නම් $\\det(A)$ හි අගය කුමක්ද?',
        options: ['2', '10', '22', '-2'],
        optionsSi: ['2', '10', '22', '-2'],
        correctIndex: 0,
        explanation: '$3(4) - 2(5) = 12 - 10 = 2$.',
        explanationSi: '$3(4) - 2(5) = 12 - 10 = 2$ වේ.',
      },
      {
        id: 'mq7',
        topic: 'Calculus',
        topicSi: 'කලනය',
        prompt: 'What is the stationary point of $y = x^3 - 3x^2$ for $x > 0$?',
        promptSi: '$x > 0$ සඳහා $y = x^3 - 3x^2$ වක්‍රයේ ස්ථාවර ලක්ෂ්‍යය කුමක්ද?',
        options: ['$(1, -2)$', '$(2, -4)$', '$(3, 0)$', '$(2, 4)$'],
        optionsSi: ['$(1, -2)$', '$(2, -4)$', '$(3, 0)$', '$(2, 4)$'],
        correctIndex: 1,
        explanation: '$y\' = 3x^2 - 6x = 0 \\implies x = 2$ ($x>0$), giving $y = 8 - 12 = -4$.',
        explanationSi: '$y\' = 3x^2 - 6x = 0 \\implies x = 2$ ($x>0$) වන අතර $y = 8 - 12 = -4$ වේ.',
      },
      {
        id: 'mq8',
        topic: 'Calculus',
        topicSi: 'කලනය',
        prompt: 'Evaluate $\\int_0^{\\pi/2} \\cos x\\,dx$.',
        promptSi: '$\\int_0^{\\pi/2} \\cos x\\,dx$ හි අගය සොයන්න.',
        options: ['0', '1', '-1', '$\\pi/2$'],
        optionsSi: ['0', '1', '-1', '$\\pi/2$'],
        correctIndex: 1,
        explanation: '$[\\sin x]_0^{\\pi/2} = \\sin(\\pi/2) - \\sin 0 = 1$.',
        explanationSi: '$[\\sin x]_0^{\\pi/2} = \\sin(\\pi/2) - \\sin 0 = 1$ වේ.',
      },
      {
        id: 'mq9',
        topic: 'Calculus',
        topicSi: 'කලනය',
        prompt: 'Find the gradient of the normal to $y = x^2 + 1$ at $x = 1$.',
        promptSi: '$x = 1$ හිදී $y = x^2 + 1$ වක්‍රයට අඳින ලද අභිලම්බයේ අනුක්‍රමණය කුමක්ද?',
        options: ['$-\\frac{1}{2}$', '$\\frac{1}{2}$', '$-2$', '$2$'],
        optionsSi: ['$-\\frac{1}{2}$', '$\\frac{1}{2}$', '$-2$', '$2$'],
        correctIndex: 0,
        explanation: 'Tangent slope $y\'(1) = 2(1) = 2$, so normal slope $= -1/2$.',
        explanationSi: 'ස්පර්ශකයේ අනුක්‍රමණය $y\'(1) = 2$ බැවින් අභිලම්බයේ අනුක්‍රමණය $-1/2$ වේ.',
      },
      {
        id: 'mq10',
        topic: 'Algebra',
        topicSi: 'වීජ ගණිතය',
        prompt: 'What is the remainder when $P(x) = x^3 - 4x + 5$ is divided by $(x - 2)$?',
        promptSi: '$P(x) = x^3 - 4x + 5$ බහුපදය $(x - 2)$ න් බෙදූ විට ලැබෙන ශේෂය කුමක්ද?',
        options: ['1', '3', '5', '9'],
        optionsSi: ['1', '3', '5', '9'],
        correctIndex: 2,
        explanation: 'By remainder theorem, $P(2) = 8 - 8 + 5 = 5$.',
        explanationSi: 'ශේෂ ප්‍රමේයය අනුව $P(2) = 8 - 8 + 5 = 5$ වේ.',
      },
      {
        id: 'mq11',
        topic: 'Algebra',
        topicSi: 'වීජ ගණිතය',
        prompt: 'Solve the modulus equation $|2x - 3| = 5$.',
        promptSi: '$|2x - 3| = 5$ මාපාංක සමීකරණය විසඳන්න.',
        options: ['$x = 4$ only', '$x = 4$ or $x = -1$', '$x = 1$ or $x = -4$', '$x = 5$ or $x = -5$'],
        optionsSi: ['$x = 4$ පමණි', '$x = 4$ හෝ $x = -1$', '$x = 1$ හෝ $x = -4$', '$x = 5$ හෝ $x = -5$'],
        correctIndex: 1,
        explanation: '$2x - 3 = 5 \\implies x = 4$, and $2x - 3 = -5 \\implies x = -1$.',
        explanationSi: '$2x - 3 = 5 \\implies x = 4$ සහ $2x - 3 = -5 \\implies x = -1$ වේ.',
      },
      {
        id: 'mq12',
        topic: 'Algebra',
        topicSi: 'වීජ ගණිතය',
        prompt: 'Find the coefficient of $x^2$ in the binomial expansion of $(1 + 2x)^4$.',
        promptSi: '$(1 + 2x)^4$ ද්විපද ප්‍රසාරණයේ $x^2$ පදයේ සංගුණකය කුමක්ද?',
        options: ['6', '12', '24', '32'],
        optionsSi: ['6', '12', '24', '32'],
        correctIndex: 2,
        explanation: '$\\binom{4}{2}(2x)^2 = 6 \\times 4x^2 = 24x^2$.',
        explanationSi: '$\\binom{4}{2}(2x)^2 = 6 \\times 4x^2 = 24x^2$ බැවින් සංගුණකය $24$ වේ.',
      },
      {
        id: 'mq13',
        topic: 'Complex Numbers',
        topicSi: 'සංකීර්ණ සංඛ්‍යා',
        prompt: 'What is the modulus $|z|$ of the complex number $z = 3 - 4i$?',
        promptSi: '$z = 3 - 4i$ සංකීර්ණ සංඛ්‍යාවේ මාපාංකය $|z|$ කොපමණද?',
        options: ['1', '3.5', '5', '7'],
        optionsSi: ['1', '3.5', '5', '7'],
        correctIndex: 2,
        explanation: '$|3 - 4i| = \\sqrt{3^2 + (-4)^2} = \\sqrt{25} = 5$.',
        explanationSi: '$|3 - 4i| = \\sqrt{3^2 + (-4)^2} = 5$ වේ.',
      },
      {
        id: 'mq14',
        topic: 'Complex Numbers',
        topicSi: 'සංකීර්ණ සංඛ්‍යා',
        prompt: 'Simplify $\\frac{1 + i}{1 - i}$ to $a + bi$ form.',
        promptSi: '$\\frac{1 + i}{1 - i}$ යන්න $a + bi$ ආකාරයට සුළු කරන්න.',
        options: ['$1$', '$i$', '$-i$', '$1 + i$'],
        optionsSi: ['$1$', '$i$', '$-i$', '$1 + i$'],
        correctIndex: 1,
        explanation: 'Multiply numerator & denominator by $(1+i)$: $\\frac{(1+i)^2}{1+1} = \\frac{2i}{2} = i$.',
        explanationSi: 'ලවය හා හරය $(1+i)$ න් ගුණ කළ විට $\\frac{2i}{2} = i$ ලැබේ.',
      },
      {
        id: 'mq15',
        topic: 'Series',
        topicSi: 'ශ්‍රේණි',
        prompt: 'Find the sum of the first $10$ terms of the arithmetic progression $3, 7, 11, \\dots$',
        promptSi: '$3, 7, 11, \\dots$ සමාන්තර ශ්‍රේඪියේ පළමු පද $10$ හි ඓක්‍යය සොයන්න.',
        options: ['190', '200', '210', '220'],
        optionsSi: ['190', '200', '210', '220'],
        correctIndex: 2,
        explanation: '$S_{10} = \\frac{10}{2}[2(3) + 9(4)] = 5(42) = 210$.',
        explanationSi: '$S_{10} = \\frac{10}{2}[2(3) + 9(4)] = 5(42) = 210$ වේ.',
      },
      {
        id: 'mq16',
        topic: 'Matrices',
        topicSi: 'න්‍යාස',
        prompt: 'For what value of $k$ is the matrix $\\begin{pmatrix} 2 & k \\\\ 3 & 6 \\end{pmatrix}$ singular (has no inverse)?',
        promptSi: '$\\begin{pmatrix} 2 & k \\\\ 3 & 6 \\end{pmatrix}$ න්‍යාසය ඒකීය (ප්‍රතිලෝමයක් නැති) වීමට $k$ හි අගය කුමක් විය යුතුද?',
        options: ['2', '4', '6', '12'],
        optionsSi: ['2', '4', '6', '12'],
        correctIndex: 1,
        explanation: 'Singular means $\\det = 0 \\implies 2(6) - 3k = 0 \\implies k = 4$.',
        explanationSi: 'ඒකීය න්‍යාසයක නිශ්චායකය ශූන්‍ය බැවින් $12 - 3k = 0 \\implies k = 4$ වේ.',
      },
      {
        id: 'mq17',
        topic: 'Trigonometry',
        topicSi: 'ත්‍රිකෝණමිතිය',
        prompt: 'Given $\\sin\\theta = \\frac{3}{5}$ with $0 < \\theta < \\frac{\\pi}{2}$, find $\\cos(2\\theta)$.',
        promptSi: '$0 < \\theta < \\frac{\\pi}{2}$ විට $\\sin\\theta = \\frac{3}{5}$ නම් $\\cos(2\\theta)$ හි අගය කුමක්ද?',
        options: ['$\\frac{7}{25}$', '$\\frac{16}{25}$', '$\\frac{24}{25}$', '$-\\frac{7}{25}$'],
        optionsSi: ['$\\frac{7}{25}$', '$\\frac{16}{25}$', '$\\frac{24}{25}$', '$-\\frac{7}{25}$'],
        correctIndex: 0,
        explanation: '$\\cos(2\\theta) = 1 - 2\\sin^2\\theta = 1 - 2\\left(\\frac{9}{25}\\right) = \\frac{7}{25}$.',
        explanationSi: '$\\cos(2\\theta) = 1 - 2\\sin^2\\theta = 1 - \\frac{18}{25} = \\frac{7}{25}$ වේ.',
      },
      {
        id: 'mq18',
        topic: 'Coordinate Geometry',
        topicSi: 'ඛණ්ඩාංක ජ්‍යාමිතිය',
        prompt: 'What is the distance between points $A(1, -2)$ and $B(7, 6)$?',
        promptSi: '$A(1, -2)$ සහ $B(7, 6)$ ලක්ෂ්‍ය දෙක අතර දුර කොපමණද?',
        options: ['6', '8', '10', '14'],
        optionsSi: ['6', '8', '10', '14'],
        correctIndex: 2,
        explanation: '$\\sqrt{(7-1)^2 + (6 - (-2))^2} = \\sqrt{36 + 64} = 10$.',
        explanationSi: '$\\sqrt{(7-1)^2 + (6 - (-2))^2} = \\sqrt{36 + 64} = 10$ වේ.',
      },
    ],
  },
  {
    id: 'builtin_applied_maths',
    title: 'Applied Maths A/L — Vectors, Mechanics & Probability',
    titleSi: 'ව්‍යවහාරික ගණිතය උ/පෙළ — දෛශික, යාන්ත්‍ර විද්‍යාව හා සම්භාවිතාව',
    subject: 'Maths',
    educationLevels: ['al', 'university'],
    durationMin: 28,
    questions: [
      {
        id: 'am1',
        topic: 'Vectors',
        topicSi: 'දෛශික',
        prompt: 'What is the dot product of $\\vec{a} = (2, -3, 1)$ and $\\vec{b} = (4, 2, -2)$?',
        promptSi: '$\\vec{a} = (2, -3, 1)$ සහ $\\vec{b} = (4, 2, -2)$ දෛශිකවල අදිශ ගුණිතය කුමක්ද?',
        options: ['0', '2', '4', '12'],
        optionsSi: ['0', '2', '4', '12'],
        correctIndex: 0,
        explanation: '$2(4) + (-3)(2) + 1(-2) = 0$.',
        explanationSi: '$2(4) + (-3)(2) + 1(-2) = 0$ වේ.',
      },
      {
        id: 'am2',
        topic: 'Statics & Friction',
        topicSi: 'ස්ථිතිකය හා ඝර්ෂණය',
        prompt: 'A $10\\text{ kg}$ block rests on a rough horizontal table ($\\mu = 0.4$, $g = 10\\text{ m/s}^2$). Maximum static friction is:',
        promptSi: '$10\\text{ kg}$ කුට්ටියක් රළු තිරස් මේසයක් මත නිශ්චලව පවතී ($\\mu = 0.4$, $g = 10\\text{ m/s}^2$). උපරිම ස්ථිතික ඝර්ෂණ බලය කොපමණද?',
        options: ['4 N', '25 N', '40 N', '100 N'],
        optionsSi: ['4 N', '25 N', '40 N', '100 N'],
        correctIndex: 2,
        explanation: '$F_{\\max} = \\mu R = 0.4 \\times 100 = 40\\text{ N}$.',
        explanationSi: '$F_{\\max} = \\mu R = 0.4 \\times 100 = 40\\text{ N}$ වේ.',
      },
      {
        id: 'am3',
        topic: 'Projectiles',
        topicSi: 'ප්‍රක්ෂිප්ත',
        prompt: 'For a projectile on level ground at speed $u$, range is maximized at launch angle:',
        promptSi: 'සමතලා භූමියක $u$ ප්‍රවේගයෙන් ප්‍රක්ෂේපණය කළ ප්‍රක්ෂිප්තයක උපරිම තිරස් පරාසය ලැබෙන ප්‍රක්ෂේපණ කෝණය කුමක්ද?',
        options: ['$30^\\circ$', '$45^\\circ$', '$60^\\circ$', '$90^\\circ$'],
        optionsSi: ['$30^\\circ$', '$45^\\circ$', '$60^\\circ$', '$90^\\circ$'],
        correctIndex: 1,
        explanation: '$R = \\frac{u^2\\sin(2\\theta)}{g}$ peaks when $\\sin(2\\theta)=1 \\implies \\theta = 45^\\circ$.',
        explanationSi: '$R = \\frac{u^2\\sin(2\\theta)}{g}$ උපරිම වන්නේ $\\sin(2\\theta)=1 \\implies \\theta = 45^\\circ$ විටය.',
      },
      {
        id: 'am4',
        topic: 'Probability',
        topicSi: 'සම්භාවිතාව',
        prompt: 'Two fair coins are tossed once. What is $P(\\text{at least one Head})$?',
        promptSi: 'සාධාරණ කාසි දෙකක් එක් වරක් උඩ දමනු ලැබේ. අවම වශයෙන් එක් සිරසක් ලැබීමේ සම්භාවිතාව කොපමණද?',
        options: ['1/4', '1/2', '3/4', '1'],
        optionsSi: ['1/4', '1/2', '3/4', '1'],
        correctIndex: 2,
        explanation: '$1 - P(TT) = 1 - 1/4 = 3/4$.',
        explanationSi: '$1 - P(TT) = 1 - 1/4 = 3/4$ වේ.',
      },
      {
        id: 'am5',
        topic: 'Vectors',
        topicSi: 'දෛශික',
        prompt: 'What is the unit vector in the direction of $\\vec{v} = 3\\mathbf{i} + 4\\mathbf{j}$?',
        promptSi: '$\\vec{v} = 3\\mathbf{i} + 4\\mathbf{j}$ දෛශිකයේ දිශාවට ඇති ඒකක දෛශිකය කුමක්ද?',
        options: [
          '$\\frac{3}{7}\\mathbf{i} + \\frac{4}{7}\\mathbf{j}$',
          '$\\frac{3}{5}\\mathbf{i} + \\frac{4}{5}\\mathbf{j}$',
          '$\\frac{4}{5}\\mathbf{i} + \\frac{3}{5}\\mathbf{j}$',
          '$3\\mathbf{i} + 4\\mathbf{j}$',
        ],
        optionsSi: [
          '$\\frac{3}{7}\\mathbf{i} + \\frac{4}{7}\\mathbf{j}$',
          '$\\frac{3}{5}\\mathbf{i} + \\frac{4}{5}\\mathbf{j}$',
          '$\\frac{4}{5}\\mathbf{i} + \\frac{3}{5}\\mathbf{j}$',
          '$3\\mathbf{i} + 4\\mathbf{j}$',
        ],
        correctIndex: 1,
        explanation: '$|\\vec{v}| = \\sqrt{3^2+4^2} = 5$, so $\\hat{v} = \\frac{3}{5}\\mathbf{i} + \\frac{4}{5}\\mathbf{j}$.',
        explanationSi: '$|\\vec{v}| = 5$ බැවින් ඒකක දෛශිකය $\\frac{3}{5}\\mathbf{i} + \\frac{4}{5}\\mathbf{j}$ වේ.',
      },
      {
        id: 'am6',
        topic: 'Vectors',
        topicSi: 'දෛශික',
        prompt: 'If $\\vec{p} = (2, k, -1)$ is perpendicular to $\\vec{q} = (3, -2, 4)$, find $k$.',
        promptSi: '$\\vec{p} = (2, k, -1)$ සහ $\\vec{q} = (3, -2, 4)$ දෛශික එකිනෙකට ලම්බ නම් $k$ හි අගය සොයන්න.',
        options: ['$-1$', '$1$', '$2$', '$5$'],
        optionsSi: ['$-1$', '$1$', '$2$', '$5$'],
        correctIndex: 1,
        explanation: '$\\vec{p}\\cdot\\vec{q} = 6 - 2k - 4 = 0 \\implies 2k = 2 \\implies k = 1$.',
        explanationSi: '$\\vec{p}\\cdot\\vec{q} = 6 - 2k - 4 = 0 \\implies k = 1$ වේ.',
      },
      {
        id: 'am7',
        topic: 'Statics & Friction',
        topicSi: 'ස්ථිතිකය හා ඝර්ෂණය',
        prompt: 'What force parallel to a smooth $30^\\circ$ incline holds a $5\\text{ kg}$ block at rest ($g = 10\\text{ m/s}^2$)?',
        promptSi: '$30^\\circ$ ආනත සුමට තලයක් මත $5\\text{ kg}$ කුට්ටියක් නිශ්චලව තබා ගැනීමට තලය දිගේ ඉහළට යෙදිය යුතු බලය කොපමණද ($g = 10\\text{ m/s}^2$)?',
        options: ['15 N', '25 N', '43.3 N', '50 N'],
        optionsSi: ['15 N', '25 N', '43.3 N', '50 N'],
        correctIndex: 1,
        explanation: '$F = mg\\sin 30^\\circ = 5 \\times 10 \\times 0.5 = 25\\text{ N}$.',
        explanationSi: '$F = mg\\sin 30^\\circ = 50 \\times 0.5 = 25\\text{ N}$ වේ.',
      },
      {
        id: 'am8',
        topic: 'Statics & Friction',
        topicSi: 'ස්ථිතිකය හා ඝර්ෂණය',
        prompt: 'Three coplanar forces $5\\text{ N}$, $12\\text{ N}$ (perpendicular to each other), and $F$ keep a particle in equilibrium. Find $F$.',
        promptSi: 'එකිනෙකට ලම්බ $5\\text{ N}$ හා $12\\text{ N}$ බල දෙකක් සමඟ තුන්වන බලය $F$ මගින් අංශුවක් සමතුලිතව තබයි නම් $F$ හි විශාලත්වය කොපමණද?',
        options: ['7 N', '11 N', '13 N', '17 N'],
        optionsSi: ['7 N', '11 N', '13 N', '17 N'],
        correctIndex: 2,
        explanation: 'Equilibrant balances resultant: $F = \\sqrt{5^2 + 12^2} = 13\\text{ N}$.',
        explanationSi: 'සමතුලිත බලය $F = \\sqrt{5^2 + 12^2} = 13\\text{ N}$ වේ.',
      },
      {
        id: 'am9',
        topic: 'Kinematics',
        topicSi: 'චාලක විද්‍යාව',
        prompt: 'A car traveling at $30\\text{ m/s}$ brakes uniformly with deceleration $5\\text{ m/s}^2$ until stopping. Find the stopping distance.',
        promptSi: '$30\\text{ m/s}$ වේගයෙන් ගමන් කරන මෝටර් රථයක් $5\\text{ m/s}^2$ ඒකාකාර මන්දනයකින් නවතී. එය නැවතීමට පෙර ගමන් කළ දුර කොපමණද?',
        options: ['45 m', '60 m', '90 m', '180 m'],
        optionsSi: ['45 m', '60 m', '90 m', '180 m'],
        correctIndex: 2,
        explanation: '$0 = 30^2 - 2(5)s \\implies s = 900/10 = 90\\text{ m}$.',
        explanationSi: '$0 = 30^2 - 2(5)s \\implies s = 90\\text{ m}$ වේ.',
      },
      {
        id: 'am10',
        topic: 'Kinematics',
        topicSi: 'චාලක විද්‍යාව',
        prompt: 'A particle moves with displacement $x(t) = t^3 - 6t^2 + 9t$. Find its acceleration at $t = 2\\text{ s}$.',
        promptSi: 'අංශුවක විස්ථාපනය $x(t) = t^3 - 6t^2 + 9t$ නම් $t = 2\\text{ s}$ හිදී එහි ත්වරණය කොපමණද?',
        options: ['0 m/s²', '3 m/s²', '6 m/s²', '-6 m/s²'],
        optionsSi: ['0 m/s²', '3 m/s²', '6 m/s²', '-6 m/s²'],
        correctIndex: 0,
        explanation: '$v(t) = 3t^2 - 12t + 9$, $a(t) = 6t - 12$, so $a(2) = 12 - 12 = 0\\text{ m/s}^2$.',
        explanationSi: '$a(t) = \\frac{d^2x}{dt^2} = 6t - 12$ බැවින් $a(2) = 0\\text{ m/s}^2$ වේ.',
      },
      {
        id: 'am11',
        topic: 'Projectiles',
        topicSi: 'ප්‍රක්ෂිප්ත',
        prompt: 'A ball is launched at $20\\text{ m/s}$ at angle $30^\\circ$ above level ground ($g = 10\\text{ m/s}^2$). What is its total time of flight?',
        promptSi: 'සමතලා භූමියෙන් $30^\\circ$ කෝණයකින් $20\\text{ m/s}$ වේගයෙන් බෝලයක් ප්‍රක්ෂේපණය කෙරේ ($g = 10\\text{ m/s}^2$). මුළු පියාසර කාලය කොපමණද?',
        options: ['1 s', '2 s', '3 s', '4 s'],
        optionsSi: ['1 s', '2 s', '3 s', '4 s'],
        correctIndex: 1,
        explanation: '$T = \\frac{2u\\sin\\theta}{g} = \\frac{2(20)(0.5)}{10} = 2\\text{ s}$.',
        explanationSi: '$T = \\frac{2u\\sin\\theta}{g} = \\frac{2(20)(0.5)}{10} = 2\\text{ s}$ වේ.',
      },
      {
        id: 'am12',
        topic: "Newton's Laws",
        topicSi: 'නිව්ටන් නියම',
        prompt: 'Masses $3\\text{ kg}$ and $2\\text{ kg}$ hang on a light string over a smooth pulley ($g = 10\\text{ m/s}^2$). Find their acceleration.',
        promptSi: 'සුමට කප්පියක් මතින් යන සැහැල්ලු තන්තුවක $3\\text{ kg}$ සහ $2\\text{ kg}$ ස්කන්ධ දෙකක් එල්ලා ඇත ($g = 10\\text{ m/s}^2$). පද්ධතියේ ත්වරණය කොපමණද?',
        options: ['1 m/s²', '2 m/s²', '5 m/s²', '10 m/s²'],
        optionsSi: ['1 m/s²', '2 m/s²', '5 m/s²', '10 m/s²'],
        correctIndex: 1,
        explanation: '$a = \\frac{(3 - 2)g}{3 + 2} = \\frac{10}{5} = 2\\text{ m/s}^2$.',
        explanationSi: '$a = \\frac{(3 - 2)g}{3 + 2} = \\frac{10}{5} = 2\\text{ m/s}^2$ වේ.',
      },
      {
        id: 'am13',
        topic: "Newton's Laws",
        topicSi: 'නිව්ටන් නියම',
        prompt: 'A $60\\text{ kg}$ student stands inside a lift accelerating upward at $2\\text{ m/s}^2$ ($g = 10\\text{ m/s}^2$). Find the floor normal reaction.',
        promptSi: '$2\\text{ m/s}^2$ ත්වරණයකින් ඉහළට ගමන් කරන විදුලි සෝපානයක් තුළ $60\\text{ kg}$ ශිෂ්‍යයෙකු සිටගෙන සිටී ($g = 10\\text{ m/s}^2$). බිම මගින් ඇති කරන අභිලම්බ ප්‍රතික්‍රියාව කීයද?',
        options: ['480 N', '600 N', '720 N', '840 N'],
        optionsSi: ['480 N', '600 N', '720 N', '840 N'],
        correctIndex: 2,
        explanation: '$R = m(g + a) = 60(10 + 2) = 720\\text{ N}$.',
        explanationSi: '$R = m(g + a) = 60(10 + 2) = 720\\text{ N}$ වේ.',
      },
      {
        id: 'am14',
        topic: 'Work, Energy & Impulse',
        topicSi: 'කාර්යය, ශක්තිය හා ආවේගය',
        prompt: 'A $2\\text{ kg}$ trolley moving at $6\\text{ m/s}$ collides and sticks to a stationary $4\\text{ kg}$ trolley. What is their common speed after impact?',
        promptSi: '$6\\text{ m/s}$ වේගයෙන් යන $2\\text{ kg}$ ට්‍රොලියක් නිශ්චල $4\\text{ kg}$ ට්‍රොලියක ගැටී එයට ඇලී ගමන් කරයි. ගැටුමෙන් පසු පොදු වේගය කොපමණද?',
        options: ['2 m/s', '3 m/s', '4 m/s', '6 m/s'],
        optionsSi: ['2 m/s', '3 m/s', '4 m/s', '6 m/s'],
        correctIndex: 0,
        explanation: 'Momentum conservation: $(2)(6) = (2 + 4)v \\implies v = 12/6 = 2\\text{ m/s}$.',
        explanationSi: 'ගම්‍යතා සංස්ථිතිය අනුව $(2)(6) = 6v \\implies v = 2\\text{ m/s}$ වේ.',
      },
      {
        id: 'am15',
        topic: 'Probability',
        topicSi: 'සම්භාවිතාව',
        prompt: 'A fair 6-sided die is rolled once. What is the probability of rolling a prime number?',
        promptSi: 'සාධාරණ ඝනක දාදු කැටයක් එක් වරක් දමනු ලැබේ. ප්‍රථමක සංඛ්‍යාවක් ලැබීමේ සම්භාවිතාව කොපමණද?',
        options: ['1/3', '1/2', '2/3', '5/6'],
        optionsSi: ['1/3', '1/2', '2/3', '5/6'],
        correctIndex: 1,
        explanation: 'Primes on a die are $\\{2, 3, 5\\}$, so $P = 3/6 = 1/2$.',
        explanationSi: 'ප්‍රථමක සංඛ්‍යා $\\{2, 3, 5\\}$ බැවින් $P = 3/6 = 1/2$ වේ.',
      },
      {
        id: 'am16',
        topic: 'Probability',
        topicSi: 'සම්භාවිතාව',
        prompt: 'If independent events $A$ and $B$ have $P(A) = 0.4$ and $P(B) = 0.5$, find $P(A \\cup B)$.',
        promptSi: '$A$ සහ $B$ ස්වායත්ත සිද්ධි දෙකක් සඳහා $P(A) = 0.4$ සහ $P(B) = 0.5$ නම් $P(A \\cup B)$ සොයන්න.',
        options: ['0.2', '0.5', '0.7', '0.9'],
        optionsSi: ['0.2', '0.5', '0.7', '0.9'],
        correctIndex: 2,
        explanation: '$P(A \\cup B) = 0.4 + 0.5 - (0.4)(0.5) = 0.9 - 0.2 = 0.7$.',
        explanationSi: '$P(A \\cup B) = 0.4 + 0.5 - 0.2 = 0.7$ වේ.',
      },
    ],
  },
  {
    id: 'builtin_chem_core',
    title: 'Chemistry A/L — Physical, Equilibrium & Electrochemistry',
    titleSi: 'රසායන විද්‍යාව උ/පෙළ — භෞතික රසායනය, සමතුලිතතාව හා විද්‍යුත් රසායනය',
    subject: 'Chemistry',
    educationLevels: ['al', 'university'],
    durationMin: 30,
    questions: [
      {
        id: 'cq1',
        topic: 'Stoichiometry',
        topicSi: 'ස්ටොයිකියෝමිතිය',
        prompt: 'How many moles of $\\text{O}_2$ are needed to completely combust $2\\text{ mol}$ of $\\text{CH}_4$ ($\\text{CH}_4 + 2\\text{O}_2 \\to \\text{CO}_2 + 2\\text{H}_2\\text{O}$)?',
        promptSi: '$\\text{CH}_4$ මවුල $2\\text{ mol}$ ක් සම්පූර්ණයෙන් දහනය කිරීමට අවශ්‍ය $\\text{O}_2$ මවුල ගණන කොපමණද ($\\text{CH}_4 + 2\\text{O}_2 \\to \\text{CO}_2 + 2\\text{H}_2\\text{O}$)?',
        options: ['1 mol', '2 mol', '3 mol', '4 mol'],
        optionsSi: ['1 mol', '2 mol', '3 mol', '4 mol'],
        correctIndex: 3,
        explanation: '$1:2$ ratio gives $2 \\times 2 = 4\\text{ mol O}_2$.',
        explanationSi: '$1:2$ අනුපාතය අනුව $2 \\times 2 = 4\\text{ mol O}_2$ අවශ්‍ය වේ.',
      },
      {
        id: 'cq2',
        topic: 'Chemical Equilibrium',
        topicSi: 'රසායනික සමතුලිතතාව',
        prompt: 'For an endothermic forward reaction, increasing temperature shifts $K_c$:',
        promptSi: 'තාප අවශෝෂක ඉදිරි ප්‍රතික්‍රියාවක් සඳහා උෂ්ණත්වය වැඩි කළ විට $K_c$ අගය කෙසේ වෙනස් වේද?',
        options: ['Smaller (shifts left)', 'Larger (shifts right)', 'Unchanged', 'To zero'],
        optionsSi: ['කුඩා වේ (වමට නැඹුරු වේ)', 'විශාල වේ (දකුණට නැඹුරු වේ)', 'වෙනස් නොවේ', 'ශූන්‍ය වේ'],
        correctIndex: 1,
        explanation: 'Adding heat favors the endothermic forward direction, raising $K_c$.',
        explanationSi: 'තාපය සැපයීමෙන් තාප අවශෝෂක ඉදිරි ප්‍රතික්‍රියාව වේගවත් වන බැවින් $K_c$ වැඩි වේ.',
      },
      {
        id: 'cq3',
        topic: 'Atomic Structure',
        topicSi: 'පරමාණුක ව්‍යුහය',
        prompt: 'How many valence electrons does a neutral Nitrogen atom ($Z = 7$) have?',
        promptSi: 'උදාසීන නයිට්‍රජන් පරමාණුවක ($Z = 7$) ඇති සංයුජතා ඉලෙක්ට්‍රෝන ගණන කීයද?',
        options: ['2', '3', '5', '7'],
        optionsSi: ['2', '3', '5', '7'],
        correctIndex: 2,
        explanation: '$1s^2 2s^2 2p^3 \\implies 5$ valence electrons in $n = 2$.',
        explanationSi: '$1s^2 2s^2 2p^3$ වින්‍යාසය අනුව $n = 2$ කවචයේ සංයුජතා ඉලෙක්ට්‍රෝන $5$ ක් ඇත.',
      },
      {
        id: 'cq4',
        topic: 'Acids & Bases',
        topicSi: 'අම්ල හා භස්ම',
        prompt: 'At $25^\\circ\\text{C}$, what is the pH of a $0.001\\text{ M}$ strong monoprotic acid ($\\text{HCl}$)?',
        promptSi: '$25^\\circ\\text{C}$ දී $0.001\\text{ M}$ ප්‍රබල ඒක-භාස්මික අම්ල ($\\text{HCl}$) ද්‍රාවණයක $\\text{pH}$ අගය කොපමණද?',
        options: ['1', '2', '3', '4'],
        optionsSi: ['1', '2', '3', '4'],
        correctIndex: 2,
        explanation: '$\\text{pH} = -\\log_{10}(10^{-3}) = 3$.',
        explanationSi: '$\\text{pH} = -\\log_{10}(10^{-3}) = 3$ වේ.',
      },
      {
        id: 'cq5',
        topic: 'Chemical Kinetics',
        topicSi: 'රසායනික චාලක විද්‍යාව',
        prompt: 'For a first-order reaction with $k = 0.0693\\text{ min}^{-1}$, the half-life $t_{1/2}$ is:',
        promptSi: '$k = 0.0693\\text{ min}^{-1}$ වූ පළමු පෙළ ප්‍රතික්‍රියාවක අර්ධ ආයු කාලය $t_{1/2}$ කොපමණද?',
        options: ['5 min', '10 min', '14.4 min', '20 min'],
        optionsSi: ['5 min', '10 min', '14.4 min', '20 min'],
        correctIndex: 1,
        explanation: '$t_{1/2} = \\frac{0.693}{k} = \\frac{0.693}{0.0693} = 10\\text{ min}$.',
        explanationSi: '$t_{1/2} = \\frac{0.693}{k} = \\frac{0.693}{0.0693} = 10\\text{ min}$ වේ.',
      },
      {
        id: 'cq6',
        topic: 'Electrochemistry',
        topicSi: 'විද්‍යුත් රසායනය',
        prompt: 'In an electrochemical cell, oxidation always occurs at the:',
        promptSi: 'විද්‍යුත් රසායනික කෝෂයකදී ඔක්සිකරණය සෑම විටම සිදුවන්නේ කොතැනද?',
        options: ['Cathode', 'Anode', 'Salt bridge', 'Voltmeter'],
        optionsSi: ['කැතෝඩයේදී', 'ඇනෝඩයේදී', 'ලවණ සේතුවේදී', 'වෝල්ට්මීටරයේදී'],
        correctIndex: 1,
        explanation: 'Anode is the site of oxidation (loss of electrons).',
        explanationSi: 'ඉලෙක්ට්‍රෝන ඉවත් වන ඔක්සිකරණ ක්‍රියාවලිය සෑම විටම ඇනෝඩයේදී සිදු වේ.',
      },
      {
        id: 'cq7',
        topic: 'Stoichiometry',
        topicSi: 'ස්ටොයිකියෝමිතිය',
        prompt: 'What mass of $\\text{CO}_2$ ($M = 44\\text{ g/mol}$) is produced when $0.50\\text{ mol}$ of $\\text{CaCO}_3$ decomposes completely?',
        promptSi: '$\\text{CaCO}_3$ මවුල $0.50\\text{ mol}$ ක් සම්පූර්ණයෙන් වියෝජනය වන විට නිපදවෙන $\\text{CO}_2$ ($M = 44\\text{ g/mol}$) ස්කන්ධය කොපමණද?',
        options: ['11 g', '22 g', '44 g', '88 g'],
        optionsSi: ['11 g', '22 g', '44 g', '88 g'],
        correctIndex: 1,
        explanation: '1:1 stoichiometry gives $0.50\\text{ mol CO}_2 = 0.50 \\times 44 = 22\\text{ g}$.',
        explanationSi: '$1:1$ අනුපාතයෙන් $0.50 \\times 44 = 22\\text{ g}$ ලැබේ.',
      },
      {
        id: 'cq8',
        topic: 'Stoichiometry',
        topicSi: 'ස්ටොයිකියෝමිතිය',
        prompt: 'What volume of $0.20\\text{ mol dm}^{-3}\\text{ NaCl}$ solution contains $0.050\\text{ mol}$ of $\\text{NaCl}$?',
        promptSi: '$\\text{NaCl}$ මවුල $0.050\\text{ mol}$ ක් අඩංගු වීමට $0.20\\text{ mol dm}^{-3}$ ද්‍රාවණයෙන් කොපමණ පරිමාවක් අවශ්‍යද?',
        options: ['100 cm³', '200 cm³', '250 cm³', '500 cm³'],
        optionsSi: ['100 cm³', '200 cm³', '250 cm³', '500 cm³'],
        correctIndex: 2,
        explanation: '$V = n/c = 0.050 / 0.20 = 0.25\\text{ dm}^3 = 250\\text{ cm}^3$.',
        explanationSi: '$V = n/c = 0.050 / 0.20 = 0.25\\text{ dm}^3 = 250\\text{ cm}^3$ වේ.',
      },
      {
        id: 'cq9',
        topic: 'Atomic Structure',
        topicSi: 'පරමාණුක ව්‍යුහය',
        prompt: 'What is the maximum number of electrons that can occupy the $n = 3$ principal energy shell?',
        promptSi: '$n = 3$ ප්‍රධාන ශක්ති කවචයේ රඳවා තබා ගත හැකි උපරිම ඉලෙක්ට්‍රෝන ගණන කීයද?',
        options: ['8', '10', '18', '32'],
        optionsSi: ['8', '10', '18', '32'],
        correctIndex: 2,
        explanation: 'Capacity is $2n^2 = 2(3^2) = 18$ electrons ($3s, 3p, 3d$).',
        explanationSi: 'උපරිම ඉලෙක්ට්‍රෝන ගණන $2n^2 = 2(3^2) = 18$ කි.',
      },
      {
        id: 'cq10',
        topic: 'Atomic Structure',
        topicSi: 'පරමාණුක ව්‍යුහය',
        prompt: 'Which set of quantum numbers $(n, l, m_l)$ is NOT allowed for an atomic orbital?',
        promptSi: 'පරමාණුක කාක්ෂිකයක් සඳහා අවසර නොලැබෙන ක්වොන්ටම් සංඛ්‍යා කුලකය $(n, l, m_l)$ කුමක්ද?',
        options: ['$(3, 2, -2)$', '$(2, 1, 0)$', '$(2, 2, 0)$', '$(4, 0, 0)$'],
        optionsSi: ['$(3, 2, -2)$', '$(2, 1, 0)$', '$(2, 2, 0)$', '$(4, 0, 0)$'],
        correctIndex: 2,
        explanation: 'Azimuthal quantum number $l$ must satisfy $0 \\le l \\le n - 1$, so $l = 2$ is impossible for $n = 2$.',
        explanationSi: '$0 \\le l \\le n - 1$ විය යුතු බැවින් $n = 2$ විට $l = 2$ විය නොහැක.',
      },
      {
        id: 'cq11',
        topic: 'Gases',
        topicSi: 'වායු',
        prompt: 'An ideal gas occupying $6.0\\text{ dm}^3$ at $100\\text{ kPa}$ is compressed isothermally to $2.0\\text{ dm}^3$. Find the final pressure.',
        promptSi: '$100\\text{ kPa}$ පීඩනයේදී $6.0\\text{ dm}^3$ පරිමාවක් ගන්නා පරිපූර්ණ වායුවක් සමතාප ලෙස $2.0\\text{ dm}^3$ දක්වා සම්පීඩනය කෙරේ. නව පීඩනය කොපමණද?',
        options: ['33.3 kPa', '200 kPa', '300 kPa', '600 kPa'],
        optionsSi: ['33.3 kPa', '200 kPa', '300 kPa', '600 kPa'],
        correctIndex: 2,
        explanation: 'Boyle’s law $P_1 V_1 = P_2 V_2 \\implies 100 \\times 6 = P_2 \\times 2 \\implies P_2 = 300\\text{ kPa}$.',
        explanationSi: 'බොයිල් නියමය අනුව $P_2 = (100 \\times 6) / 2 = 300\\text{ kPa}$ වේ.',
      },
      {
        id: 'cq12',
        topic: 'Gases',
        topicSi: 'වායු',
        prompt: 'At the same temperature and pressure, which gas effuses fastest through a pinhole?',
        promptSi: 'එකම උෂ්ණත්වය හා පීඩනය යටතේ කුඩා සිදුරකින් වේගයෙන්ම විසරණය වන වායුව කුමක්ද?',
        options: ['$\\text{H}_2$', '$\\text{He}$', '$\\text{CH}_4$', '$\\text{O}_2$'],
        optionsSi: ['$\\text{H}_2$', '$\\text{He}$', '$\\text{CH}_4$', '$\\text{O}_2$'],
        correctIndex: 0,
        explanation: 'By Graham’s law, rate $\\propto 1/\\sqrt{M}$; $\\text{H}_2$ ($M = 2$) has the smallest molar mass.',
        explanationSi: 'ග්‍රැහැම් නියමය අනුව විසරණ වේගය $\\propto 1/\\sqrt{M}$ වන බැවින් අඩුම මවුලික ස්කන්ධයක් ඇති $\\text{H}_2$ වේගවත්ම වේ.',
      },
      {
        id: 'cq13',
        topic: 'Energetics',
        topicSi: 'ශක්ති විද්‍යාව',
        prompt: 'Which species has standard enthalpy of formation $\\Delta H_f^\\circ = 0\\text{ kJ mol}^{-1}$ at $298\\text{ K}$ and $1\\text{ atm}$?',
        promptSi: '$298\\text{ K}$ හා $1\\text{ atm}$ හිදී සම්මත උත්පාදන එන්තැල්පිය $\\Delta H_f^\\circ = 0\\text{ kJ mol}^{-1}$ වන ප්‍රභේදය කුමක්ද?',
        options: ['$\\text{CO}_2(g)$', '$\\text{O}_2(g)$', '$\\text{O}_3(g)$', '$\\text{H}_2\\text{O}(l)$'],
        optionsSi: ['$\\text{CO}_2(g)$', '$\\text{O}_2(g)$', '$\\text{O}_3(g)$', '$\\text{H}_2\\text{O}(l)$'],
        correctIndex: 1,
        explanation: 'A pure element in its most stable standard state ($\\text{O}_2(g)$) has $\\Delta H_f^\\circ = 0$.',
        explanationSi: 'සම්මත තත්වයේ පවතින ස්ථායී මූලද්‍රව්‍යයේ ($\\text{O}_2(g)$) සම්මත උත්පාදන එන්තැල්පිය ශූන්‍ය වේ.',
      },
      {
        id: 'cq14',
        topic: 'Energetics',
        topicSi: 'ශක්ති විද්‍යාව',
        prompt: 'For $\\text{N}_2(g) + 3\\text{H}_2(g) \\to 2\\text{NH}_3(g)$, $\\Delta H = -92\\text{ kJ}$. How much heat is released forming $1\\text{ mol}$ of $\\text{NH}_3$?',
        promptSi: '$\\text{N}_2(g) + 3\\text{H}_2(g) \\to 2\\text{NH}_3(g)$ සඳහා $\\Delta H = -92\\text{ kJ}$ වේ. $\\text{NH}_3$ මවුල $1\\text{ mol}$ සෑදීමේදී පිටවන තාපය කොපමණද?',
        options: ['23 kJ', '46 kJ', '92 kJ', '184 kJ'],
        optionsSi: ['23 kJ', '46 kJ', '92 kJ', '184 kJ'],
        correctIndex: 1,
        explanation: 'The equation forms $2\\text{ mol NH}_3$ releasing $92\\text{ kJ}$, so $1\\text{ mol}$ releases $46\\text{ kJ}$.',
        explanationSi: '$\\text{NH}_3$ මවුල $2$ කට $92\\text{ kJ}$ නිදහස් වන බැවින් මවුල $1$ කට $46\\text{ kJ}$ පිටවේ.',
      },
      {
        id: 'cq15',
        topic: 'Chemical Equilibrium',
        topicSi: 'රසායනික සමතුලිතතාව',
        prompt: 'For $\\text{N}_2(g) + 3\\text{H}_2(g) \\rightleftharpoons 2\\text{NH}_3(g)$, increasing total pressure at constant $T$ shifts equilibrium:',
        promptSi: '$\\text{N}_2(g) + 3\\text{H}_2(g) \\rightleftharpoons 2\\text{NH}_3(g)$ සමතුලිත පද්ධතියේ නියත උෂ්ණත්වයේදී මුළු පීඩනය වැඩි කළහොත් සමතුලිතතාව කුමන දිශාවට ගමන් කරයිද?',
        options: ['Toward reactants ($4$ mol gas)', 'Toward products ($\\text{NH}_3$)', 'No shift', 'Lowers $K_p$'],
        optionsSi: ['ප්‍රතික්‍රියක දෙසට (වායු මවුල $4$)', 'ඵල දෙසට ($\\text{NH}_3$)', 'වෙනසක් නොවේ', '$K_p$ අඩු වේ'],
        correctIndex: 1,
        explanation: 'Higher pressure favors the side with fewer moles of gas ($4\\text{ mol} \\to 2\\text{ mol}$).',
        explanationSi: 'පීඩනය වැඩි කිරීමේදී වායු මවුල ගණන අඩු පැත්ත ($4 \\to 2$) වන ඵල දෙසට නැඹුරු වේ.',
      },
      {
        id: 'cq16',
        topic: 'Chemical Kinetics',
        topicSi: 'රසායනික චාලක විද්‍යාව',
        prompt: 'For a second-order rate law $\\text{rate} = k[A]^2$ (rate in $\\text{mol dm}^{-3}\\text{s}^{-1}$), what are the units of $k$?',
        promptSi: '$\\text{rate} = k[A]^2$ දෙවන පෙළ වේග නියමය සඳහා වේග නියතය $k$ හි ඒකක කුමක්ද?',
        options: ['$\\text{s}^{-1}$', '$\\text{mol dm}^{-3}\\text{ s}^{-1}$', '$\\text{dm}^3\\text{ mol}^{-1}\\text{ s}^{-1}$', '$\\text{dm}^6\\text{ mol}^{-2}\\text{ s}^{-1}$'],
        optionsSi: ['$\\text{s}^{-1}$', '$\\text{mol dm}^{-3}\\text{ s}^{-1}$', '$\\text{dm}^3\\text{ mol}^{-1}\\text{ s}^{-1}$', '$\\text{dm}^6\\text{ mol}^{-2}\\text{ s}^{-1}$'],
        correctIndex: 2,
        explanation: '$k = \\text{rate} / [A]^2 \\implies \\frac{\\text{mol dm}^{-3}\\text{s}^{-1}}{\\text{mol}^2\\text{dm}^{-6}} = \\text{dm}^3\\text{mol}^{-1}\\text{s}^{-1}$.',
        explanationSi: '$k = \\text{rate}/[A]^2$ බැවින් $\\text{dm}^3\\text{ mol}^{-1}\\text{ s}^{-1}$ ලැබේ.',
      },
      {
        id: 'cq17',
        topic: 'Acids & Bases',
        topicSi: 'අම්ල හා භස්ම',
        prompt: 'An aqueous solution at $25^\\circ\\text{C}$ has $\\text{pOH} = 4.0$. What is its $\\text{pH}$?',
        promptSi: '$25^\\circ\\text{C}$ දී ජලීය ද්‍රාවණයක $\\text{pOH} = 4.0$ වේ. එහි $\\text{pH}$ අගය කීයද?',
        options: ['4', '7', '10', '14'],
        optionsSi: ['4', '7', '10', '14'],
        correctIndex: 2,
        explanation: 'At $25^\\circ\\text{C}$, $\\text{pH} + \\text{pOH} = 14 \\implies \\text{pH} = 14 - 4 = 10$.',
        explanationSi: '$25^\\circ\\text{C}$ දී $\\text{pH} + \\text{pOH} = 14 \\implies \\text{pH} = 10$ වේ.',
      },
      {
        id: 'cq18',
        topic: 'Electrochemistry',
        topicSi: 'විද්‍යුත් රසායනය',
        prompt: 'During electrolysis of aqueous $\\text{CuSO}_4$ using inert platinum electrodes, what forms at the cathode?',
        promptSi: 'නිෂ්ක්‍රීය ප්ලැටිනම් ඉලෙක්ට්‍රෝඩ භාවිතයෙන් ජලීය $\\text{CuSO}_4$ විද්‍යුත් විච්ඡේදනයේදී කැතෝඩයේ සෑදෙන ඵලය කුමක්ද?',
        options: ['Copper metal ($\\text{Cu}$)', 'Hydrogen gas ($\\text{H}_2$)', 'Oxygen gas ($\\text{O}_2$)', 'Sulfur dioxide ($\\text{SO}_2$)'],
        optionsSi: ['තඹ ලෝහය ($\\text{Cu}$)', 'හයිඩ්‍රජන් වායුව ($\\text{H}_2$)', 'ඔක්සිජන් වායුව ($\\text{O}_2$)', 'සල්ෆර් ඩයොක්සයිඩ් ($\\text{SO}_2$)'],
        correctIndex: 0,
        explanation: '$\\text{Cu}^{2+}$ has a higher reduction potential than $\\text{H}^+/\\text{H}_2$, so $\\text{Cu}(s)$ plates on the cathode.',
        explanationSi: '$\\text{Cu}^{2+}$ හි ඔක්සිහරණ විභවය $\\text{H}^+$ ට වඩා ඉහළ බැවින් කැතෝඩය මත තඹ තැන්පත් වේ.',
      },
    ],
  },
  {
    id: 'builtin_chem_inorg_org',
    title: 'Chemistry A/L — Bonding, Periodicity & Organic',
    titleSi: 'රසායන විද්‍යාව උ/පෙළ — බන්ධන, ආවර්තිතාව හා කාබනික රසායනය',
    subject: 'Chemistry',
    educationLevels: ['al', 'university'],
    durationMin: 28,
    questions: [
      {
        id: 'cio1',
        topic: 'Bonding & VSEPR',
        topicSi: 'බන්ධන හා අණුක හැඩය',
        prompt: 'What is the VSEPR shape and approximate bond angle of $\\text{NH}_3$?',
        promptSi: '$\\text{NH}_3$ අණුවේ VSEPR හැඩය සහ ආසන්න බන්ධන කෝණය කුමක්ද?',
        options: ['Trigonal planar, $120^\\circ$', 'Trigonal pyramidal, $107^\\circ$', 'Tetrahedral, $109.5^\\circ$', 'Bent, $104.5^\\circ$'],
        optionsSi: ['ත්‍රිකෝණාකාර තලීය, $120^\\circ$', 'ත්‍රිකෝණාකාර පිරමීඩීය, $107^\\circ$', 'චතුස්තලීය, $109.5^\\circ$', 'වක්‍ර හැඩය, $104.5^\\circ$'],
        correctIndex: 1,
        explanation: '3 bond pairs + 1 lone pair compress the $\\text{H–N–H}$ angle to $\\sim 107^\\circ$.',
        explanationSi: 'බන්ධන යුගල 3ක් හා එකලා යුගල 1ක් ඇති නිසා $\\text{H–N–H}$ කෝණය $\\sim 107^\\circ$ දක්වා සම්පීඩනය වේ.',
      },
      {
        id: 'cio2',
        topic: 'Organic · Alkenes',
        topicSi: 'කාබනික · ඇල්කීන',
        prompt: 'Addition of $\\text{HBr}$ to propene follows Markovnikov’s rule to give mainly:',
        promptSi: 'ප්‍රොපීන් සමඟ $\\text{HBr}$ ආකලනයේදී මාර්කොව්නිකොව් නියමය අනුව ප්‍රධාන වශයෙන් සෑදෙන්නේ:',
        options: ['1-bromopropane', '2-bromopropane', '1,2-dibromopropane', 'Propan-1-ol'],
        optionsSi: ['1-බ්‍රෝමෝප්‍රොපේන්', '2-බ්‍රෝමෝප්‍රොපේන්', '1,2-ඩයිබ්‍රෝමෝප්‍රොපේන්', 'ප්‍රොපේන්-1-ඕල්'],
        correctIndex: 1,
        explanation: 'Reaction proceeds via the more stable secondary carbocation intermediate.',
        explanationSi: 'වඩාත් ස්ථායී ද්විතීයික කාබොකැටායන අතරමැදිය හරහා ප්‍රතික්‍රියාව සිදු වේ.',
      },
      {
        id: 'cio3',
        topic: 'Organic · Carbonyls',
        topicSi: 'කාබනික · කාබොනයිල් සංයෝග',
        prompt: 'Which reagent gives a silver mirror selectively with aldehydes (not ketones)?',
        promptSi: 'ඇල්ඩිහයිඩ සමඟ පමණක් (කීටෝන සමඟ නොව) රිදී කැඩපත් පරීක්ෂාව ලබා දෙන ප්‍රතිකාරකය කුමක්ද?',
        options: ['2,4-DNP', 'Tollens’ reagent', 'Bromine water', 'Hot acidified $\\text{KMnO}_4$'],
        optionsSi: ['2,4-DNP ප්‍රතිකාරකය', 'ටොලන්ස් ප්‍රතිකාරකය', 'බ්‍රෝමීන් ජලය', 'උණුසුම් ආම්ලික $\\text{KMnO}_4$'],
        correctIndex: 1,
        explanation: 'Ammoniacal $\\text{AgNO}_3$ (Tollens’ reagent) oxidizes aldehydes while reducing $\\text{Ag}^+$ to $\\text{Ag}$.',
        explanationSi: 'ඇමෝනීය $\\text{AgNO}_3$ (ටොලන්ස් ප්‍රතිකාරකය) ඇල්ඩිහයිඩ ඔක්සිකරණය කරමින් $\\text{Ag}^+$ ලෝහමය රිදී බවට ඔක්සිහරණය කරයි.',
      },
      {
        id: 'cio4',
        topic: 'Energetics',
        topicSi: 'ශක්ති විද්‍යාව',
        prompt: 'A process is spontaneous at ALL temperatures when:',
        promptSi: 'ක්‍රියාවලියක් සියලුම උෂ්ණත්වවලදී ස්වයංසිද්ධ වන්නේ කුමන අවස්ථාවේදීද?',
        options: ['$\\Delta H > 0, \\Delta S < 0$', '$\\Delta H < 0, \\Delta S > 0$', '$\\Delta H > 0, \\Delta S > 0$', '$\\Delta H < 0, \\Delta S < 0$'],
        optionsSi: ['$\\Delta H > 0, \\Delta S < 0$', '$\\Delta H < 0, \\Delta S > 0$', '$\\Delta H > 0, \\Delta S > 0$', '$\\Delta H < 0, \\Delta S < 0$'],
        correctIndex: 1,
        explanation: '$\\Delta G = \\Delta H - T\\Delta S < 0$ unconditionally when $\\Delta H < 0$ and $\\Delta S > 0$.',
        explanationSi: '$\\Delta H < 0$ සහ $\\Delta S > 0$ විට සෑම උෂ්ණත්වයකදීම $\\Delta G = \\Delta H - T\\Delta S < 0$ වේ.',
      },
      {
        id: 'cio5',
        topic: 'Bonding & VSEPR',
        topicSi: 'බන්ධන හා අණුක හැඩය',
        prompt: 'Which molecule has zero net dipole moment despite having polar covalent bonds?',
        promptSi: 'ධ්‍රැවීය සහසංයුජ බන්ධන තිබියදීත් ශුද්ධ ද්විධ්‍රැව ඝූර්ණය ශුන්‍ය වන අණුව කුමක්ද?',
        options: ['$\\text{NH}_3$', '$\\text{H}_2\\text{O}$', '$\\text{CCl}_4$', '$\\text{CHCl}_3$'],
        optionsSi: ['$\\text{NH}_3$', '$\\text{H}_2\\text{O}$', '$\\text{CCl}_4$', '$\\text{CHCl}_3$'],
        correctIndex: 2,
        explanation: '$\\text{CCl}_4$ is symmetrically tetrahedral, so its four bond dipoles cancel completely.',
        explanationSi: '$\\text{CCl}_4$ සමමිතික චතුස්තලීය හැඩයක් ගන්නා බැවින් බන්ධන ද්විධ්‍රැව සම්පූර්ණයෙන්ම අවලංගු වේ.',
      },
      {
        id: 'cio6',
        topic: 'Bonding & VSEPR',
        topicSi: 'බන්ධන හා අණුක හැඩය',
        prompt: 'What is the hybridization of each carbon atom in ethyne ($\\text{C}_2\\text{H}_2$)?',
        promptSi: 'එතයින් ($\\text{C}_2\\text{H}_2$) අණුවේ සෑම කාබන් පරමාණුවකම මුහුම්කරණය කුමක්ද?',
        options: ['$sp$', '$sp^2$', '$sp^3$', '$sp^3d$'],
        optionsSi: ['$sp$', '$sp^2$', '$sp^3$', '$sp^3d$'],
        correctIndex: 0,
        explanation: 'Each carbon has two $\\sigma$ regions and forms a linear triple bond ($sp$ hybridized).',
        explanationSi: 'සෑම කාබන් පරමාණුවක් වටාම $\\sigma$ බන්ධන කලාප 2ක් ඇති බැවින් රේඛීය $sp$ මුහුම්කරණය පවතී.',
      },
      {
        id: 'cio7',
        topic: 'Periodicity',
        topicSi: 'ආවර්තිතාව',
        prompt: 'Which Period 3 oxide is amphoteric (reacts with both acids and alkalis)?',
        promptSi: 'අම්ල සහ භස්ම යන දෙවර්ගය සමඟම ප්‍රතික්‍රියා කරන (උභයගුණී) 3 වැනි ආවර්තයේ ඔක්සයිඩය කුමක්ද?',
        options: ['$\\text{Na}_2\\text{O}$', '$\\text{MgO}$', '$\\text{Al}_2\\text{O}_3$', '$\\text{SO}_3$'],
        optionsSi: ['$\\text{Na}_2\\text{O}$', '$\\text{MgO}$', '$\\text{Al}_2\\text{O}_3$', '$\\text{SO}_3$'],
        correctIndex: 2,
        explanation: '$\\text{Al}_2\\text{O}_3$ reacts with acids to form $\\text{Al}^{3+}$ and with strong alkalis to form aluminates.',
        explanationSi: '$\\text{Al}_2\\text{O}_3$ අම්ල සමඟ $\\text{Al}^{3+}$ ද ප්‍රබල ක්ෂාර සමඟ ඇලුමිනේට අයනද සාදයි.',
      },
      {
        id: 'cio8',
        topic: 'Periodicity',
        topicSi: 'ආවර්තිතාව',
        prompt: 'Why is the first ionization energy of nitrogen ($Z=7$) higher than that of oxygen ($Z=8$)?',
        promptSi: 'නයිට්‍රජන් ($Z=7$) හි පළමු අයනීකරණ ශක්තිය ඔක්සිජන් ($Z=8$) ට වඩා වැඩි වීමට හේතුව කුමක්ද?',
        options: [
          'Nitrogen has a larger atomic radius',
          'Nitrogen has a stable half-filled $2p^3$ subshell',
          'Oxygen has fewer protons',
          'Nitrogen forms metallic bonds',
        ],
        optionsSi: [
          'නයිට්‍රජන් සතු පරමාණුක අරය විශාල වීම',
          'නයිට්‍රජන්හි ස්ථායී අර්ධ පිරුණු $2p^3$ උපකවචයක් තිබීම',
          'ඔක්සිජන් සතු ප්‍රෝටෝන ගණන අඩු වීම',
          'නයිට්‍රජන් ලෝහමය බන්ධන සෑදීම',
        ],
        correctIndex: 1,
        explanation: 'In oxygen ($2p^4$), electron pairing in one $2p$ orbital introduces extra inter-electronic repulsion.',
        explanationSi: 'ඔක්සිජන් ($2p^4$) හි $2p$ කාක්ෂිකයක ඉලෙක්ට්‍රෝන යුගලනය නිසා විකර්ෂණය වැඩි වන අතර නයිට්‍රජන්හි $2p^3$ වින්‍යාසය ස්ථායී වේ.',
      },
      {
        id: 'cio9',
        topic: 'Periodicity',
        topicSi: 'ආවර්තිතාව',
        prompt: 'Down Group 2 ($\\text{Mg}$ to $\\text{Ba}$), how does the thermal stability of metal carbonates change?',
        promptSi: '2 වැනි කාණ්ඩයේ පහළට යන විට ($\\text{Mg}$ සිට $\\text{Ba}$ දක්වා) කාබනේටවල තාප ස්ථායීතාව කෙසේ වෙනස් වේද?',
        options: ['Decreases steadily', 'Increases steadily', 'Remains identical', 'Peaks at calcium'],
        optionsSi: ['ක්‍රමයෙන් අඩු වේ', 'ක්‍රමයෙන් වැඩි වේ', 'නොවෙනස්ව පවතී', 'කැල්සියම්හිදී උපරිම වේ'],
        correctIndex: 1,
        explanation: 'Larger cations have lower charge density, polarizing the $\\text{CO}_3^{2-}$ ion less and raising decomposition temperature.',
        explanationSi: 'කැටායන අරය වැඩි වන විට ආරෝපණ ඝනත්වය අඩු වී $\\text{CO}_3^{2-}$ ධ්‍රැවණය අඩු වන බැවින් තාප ස්ථායීතාව වැඩි වේ.',
      },
      {
        id: 'cio10',
        topic: 'Periodicity',
        topicSi: 'ආවර්තිතාව',
        prompt: 'Which $d$-block ion is colorless in aqueous solution because its $3d$ subshell is empty or full?',
        promptSi: '$3d$ උපකවචය හිස් හෝ සම්පූර්ණ වී ඇති නිසා ජලීය ද්‍රාවණයේදී වර්ණ රහිත වන $d$-ගොනුවේ අයනය කුමක්ද?',
        options: ['$\\text{Cu}^{2+}$', '$\\text{Fe}^{3+}$', '$\\text{Zn}^{2+}$', '$\\text{Cr}^{3+}$'],
        optionsSi: ['$\\text{Cu}^{2+}$', '$\\text{Fe}^{3+}$', '$\\text{Zn}^{2+}$', '$\\text{Cr}^{3+}$'],
        correctIndex: 2,
        explanation: '$\\text{Zn}^{2+}$ has a filled $3d^{10}$ configuration, preventing $d$–$d$ electronic transitions.',
        explanationSi: '$\\text{Zn}^{2+}$ හි සම්පූර්ණයෙන් පිරුණු $3d^{10}$ වින්‍යාසය ඇති බැවින් $d$–$d$ සංක්‍රමණ සිදු නොවේ.',
      },
      {
        id: 'cio11',
        topic: 'Energetics',
        topicSi: 'ශක්ති විද්‍යාව',
        prompt: 'When $2.0\\text{ mol}$ of $\\text{C}_2\\text{H}_6$ combusts completely ($\\Delta H^\\circ_c = -1560\\text{ kJ mol}^{-1}$), total heat released is:',
        promptSi: '$\\text{C}_2\\text{H}_6$ මවුල $2.0$ ක් සම්පූර්ණයෙන් දහනය වන විට ($\\Delta H^\\circ_c = -1560\\text{ kJ mol}^{-1}$) මුදා හරින මුළු තාපය කොපමණද?',
        options: ['$780\\text{ kJ}$', '$1560\\text{ kJ}$', '$3120\\text{ kJ}$', '$4680\\text{ kJ}$'],
        optionsSi: ['$780\\text{ kJ}$', '$1560\\text{ kJ}$', '$3120\\text{ kJ}$', '$4680\\text{ kJ}$'],
        correctIndex: 2,
        explanation: '$q = 2.0 \\times 1560 = 3120\\text{ kJ}$ released.',
        explanationSi: 'මුදා හරින තාපය $= 2.0 \\times 1560 = 3120\\text{ kJ}$ වේ.',
      },
      {
        id: 'cio12',
        topic: 'Organic · Alkanes & Alkenes',
        topicSi: 'කාබනික · ඇල්කේන හා ඇල්කීන',
        prompt: 'Reaction of methane with $\\text{Cl}_2$ under UV light proceeds via which mechanism?',
        promptSi: 'UV ආලෝකය හමුවේ මීතේන් $\\text{Cl}_2$ සමඟ සිදු කරන ප්‍රතික්‍රියාව කුමන යාන්ත්‍රණය ඔස්සේ සිදු වේද?',
        options: ['Electrophilic addition', 'Nucleophilic substitution', 'Free-radical substitution', 'Elimination'],
        optionsSi: ['ඉලෙක්ට්‍රොෆිලික ආකලනය', 'නියුක්ලියෝෆිලික ආදේශය', 'නිදහස් මූලක ආදේශය', 'ඉවත් කිරීමේ ප්‍රතික්‍රියාව'],
        correctIndex: 2,
        explanation: 'UV light causes homolytic fission of $\\text{Cl–Cl}$ to initiate a free-radical chain reaction.',
        explanationSi: 'UV ආලෝකය මගින් $\\text{Cl–Cl}$ සම විච්ඡේදනය වී නිදහස් මූලක දාම ආදේශ ප්‍රතික්‍රියාවක් ඇති වේ.',
      },
      {
        id: 'cio13',
        topic: 'Organic · Alcohols & Halides',
        topicSi: 'කාබනික · ඇල්කොහොල හා හේලයිඩ',
        prompt: 'Heating ethanol with excess concentrated $\\text{H}_2\\text{SO}_4$ at $170^\\circ\\text{C}$ yields:',
        promptSi: '$170^\\circ\\text{C}$ දී එතනෝල් වැඩිපුර සාන්ද්‍ර $\\text{H}_2\\text{SO}_4$ සමඟ රත් කළ විට ලැබෙන ඵලය කුමක්ද?',
        options: ['Ethanal', 'Ethanoic acid', 'Ethene', 'Ethoxyethane'],
        optionsSi: ['එතනැල්', 'එතනොයික් අම්ලය', 'එතීන්', 'එතොක්සිඑතේන්'],
        correctIndex: 2,
        explanation: 'At $170^\\circ\\text{C}$, acid-catalyzed dehydration (elimination) converts ethanol into ethene.',
        explanationSi: '$170^\\circ\\text{C}$ දී අම්ල උත්ප්‍රේරිත විජලනය මගින් එතනෝල් එතීන් බවට පත් වේ.',
      },
      {
        id: 'cio14',
        topic: 'Organic · Alcohols & Halides',
        topicSi: 'කාබනික · ඇල්කොහොල හා හේලයිඩ',
        prompt: 'Which reagent distinguishes a primary alcohol from a tertiary alcohol using warm acidified $\\text{K}_2\\text{Cr}_2\\text{O}_7$?',
        promptSi: 'උණුසුම් ආම්ලික $\\text{K}_2\\text{Cr}_2\\text{O}_7$ සමඟ ප්‍රාථමික ඇල්කොහොලයක් ප්‍රතික්‍රියා කළ විට දක්නට ලැබෙන වර්ණ විපර්යාසය කුමක්ද?',
        options: ['Green to orange', 'Orange to green', 'Purple to colorless', 'Colorless to white'],
        optionsSi: ['කොළ සිට තැඹිලි', 'තැඹිලි සිට කොළ', 'දම් සිට වර්ණ රහිත', 'වර්ණ රහිත සිට සුදු'],
        correctIndex: 1,
        explanation: 'Primary alcohols reduce orange $\\text{Cr}_2\\text{O}_7^{2-}$ to green $\\text{Cr}^{3+}$; tertiary alcohols do not react.',
        explanationSi: 'ප්‍රාථමික ඇල්කොහොල තැඹිලි පැහැති $\\text{Cr}_2\\text{O}_7^{2-}$ කොළ පැහැති $\\text{Cr}^{3+}$ බවට ඔක්සිහරණය කරයි.',
      },
      {
        id: 'cio15',
        topic: 'Organic · Carbonyls',
        topicSi: 'කාබනික · කාබොනයිල් සංයෝග',
        prompt: 'Reduction of propanone with $\\text{NaBH}_4$ followed by dilute acid produces:',
        promptSi: 'ප්‍රොපනෝන් $\\text{NaBH}_4$ මගින් ඔක්සිහරණය කර තනුක අම්ලය එකතු කළ විට ලැබෙන්නේ:',
        options: ['Propan-1-ol', 'Propan-2-ol', 'Propanoic acid', 'Propene'],
        optionsSi: ['ප්‍රොපේන්-1-ඕල්', 'ප්‍රොපේන්-2-ඕල්', 'ප්‍රොපනොයික් අම්ලය', 'ප්‍රොපීන්'],
        correctIndex: 1,
        explanation: 'Ketones are reduced cleanly to secondary alcohols by $\\text{NaBH}_4$.',
        explanationSi: '$\\text{NaBH}_4$ මගින් කීටෝන ද්විතීයික ඇල්කොහොල බවට ඔක්සිහරණය කෙරේ.',
      },
      {
        id: 'cio16',
        topic: 'Organic · Carboxylic Acids',
        topicSi: 'කාබනික · කාබොක්සිලික් අම්ල',
        prompt: 'Which reagent reacts with ethanoic acid at room temperature with brisk effervescence of $\\text{CO}_2$?',
        promptSi: 'කාමර උෂ්ණත්වයේදී එතනොයික් අම්ලය සමඟ $\\text{CO}_2$ බුබුළු නංවමින් ප්‍රතික්‍රියා කරන ප්‍රතිකාරකය කුමක්ද?',
        options: ['$\\text{NaCl}(aq)$', '$\\text{NaHCO}_3(aq)$', '$\\text{AgNO}_3(aq)$', 'Ethanol'],
        optionsSi: ['$\\text{NaCl}(aq)$', '$\\text{NaHCO}_3(aq)$', '$\\text{AgNO}_3(aq)$', 'එතනෝල්'],
        correctIndex: 1,
        explanation: 'Carboxylic acids are strong enough to liberate $\\text{CO}_2$ gas from sodium hydrogencarbonate.',
        explanationSi: 'කාබොක්සිලික් අම්ල $\\text{NaHCO}_3$ වලින් $\\text{CO}_2$ වායුව මුදා හරියි.',
      },
    ],
  },
  {
    id: 'builtin_general_core',
    title: 'Core Foundations — Quantitative & Scientific Reasoning',
    titleSi: 'මූලික පදනම — ප්‍රමාණාත්මක හා විද්‍යාත්මක තර්කනය',
    subject: 'General',
    educationLevels: ['ol', 'al', 'university', 'phd', 'custom'],
    durationMin: 15,
    questions: [
      {
        id: 'gq1',
        topic: 'Units & Scale',
        topicSi: 'ඒකක හා පරිමාණ',
        prompt: 'Converting $90\\text{ km/h}$ into $\\text{m/s}$ gives:',
        promptSi: '$90\\text{ km/h}$ අගය $\\text{m/s}$ බවට හැරවූ විට ලැබෙන්නේ:',
        options: ['15 m/s', '25 m/s', '30 m/s', '45 m/s'],
        optionsSi: ['15 m/s', '25 m/s', '30 m/s', '45 m/s'],
        correctIndex: 1,
        explanation: '$90 / 3.6 = 25\\text{ m/s}$.',
        explanationSi: '$90 / 3.6 = 25\\text{ m/s}$ වේ.',
      },
      {
        id: 'gq2',
        topic: 'Algebra',
        topicSi: 'වීජ ගණිතය',
        prompt: 'If $3x - 7 = 14$, what is $2x + 1$?',
        promptSi: '$3x - 7 = 14$ නම්, $2x + 1$ හි අගය කීයද?',
        options: ['11', '13', '15', '17'],
        optionsSi: ['11', '13', '15', '17'],
        correctIndex: 2,
        explanation: '$3x = 21 \\implies x = 7 \\implies 2(7)+1 = 15$.',
        explanationSi: '$3x = 21 \\implies x = 7$ බැවින් $2(7) + 1 = 15$ වේ.',
      },
      {
        id: 'gq3',
        topic: 'Data Interpretation',
        topicSi: 'දත්ත අර්ථකථනය',
        prompt: 'A student logs $4/5$ completed blocks in morning vs $2/5$ in evening. Which completion rate gap separates the two?',
        promptSi: 'ශිෂ්‍යයෙකු උදෑසන සැසි $4/5$ ක්ද සවස සැසි $2/5$ ක්ද සම්පූර්ණ කරයි. දෙක අතර සම්පූර්ණ කිරීමේ අනුපාත වෙනස කොපමණද?',
        options: ['20%', '30%', '40%', '50%'],
        optionsSi: ['20%', '30%', '40%', '50%'],
        correctIndex: 2,
        explanation: '$80\\% - 40\\% = 40$ percentage points.',
        explanationSi: '$80\\% - 40\\% = 40\\%$ ක වෙනසක් ඇත.',
      },
      {
        id: 'gq4',
        topic: 'Units & Scale',
        topicSi: 'ඒකක හා පරිමාණ',
        prompt: 'Convert $2.5\\text{ cm}^3$ into $\\text{m}^3$:',
        promptSi: '$2.5\\text{ cm}^3$ යන්න $\\text{m}^3$ බවට හරවන්න:',
        options: ['$2.5 \\times 10^{-2}\\text{ m}^3$', '$2.5 \\times 10^{-4}\\text{ m}^3$', '$2.5 \\times 10^{-6}\\text{ m}^3$', '$2.5 \\times 10^{-9}\\text{ m}^3$'],
        optionsSi: ['$2.5 \\times 10^{-2}\\text{ m}^3$', '$2.5 \\times 10^{-4}\\text{ m}^3$', '$2.5 \\times 10^{-6}\\text{ m}^3$', '$2.5 \\times 10^{-9}\\text{ m}^3$'],
        correctIndex: 2,
        explanation: '$1\\text{ cm} = 10^{-2}\\text{ m} \\implies 1\\text{ cm}^3 = 10^{-6}\\text{ m}^3$.',
        explanationSi: '$1\\text{ cm} = 10^{-2}\\text{ m}$ බැවින් $1\\text{ cm}^3 = 10^{-6}\\text{ m}^3$ වේ.',
      },
      {
        id: 'gq5',
        topic: 'Quantitative Reasoning',
        topicSi: 'ප්‍රමාණාත්මක තර්කනය',
        prompt: 'An item price increases by $20\\%$ and then decreases by $20\\%$. What is the net percentage change?',
        promptSi: 'භාණ්ඩයක මිල $20\\%$ කින් වැඩි කර පසුව $20\\%$ කින් අඩු කළහොත් ශුද්ධ ප්‍රතිශත වෙනස කුමක්ද?',
        options: ['No change ($0\\%$)', '$-4\\%$', '$+4\\%$', '$-2\\%$'],
        optionsSi: ['වෙනසක් නැත ($0\\%$)', '$-4\\%$', '$+4\\%$', '$-2\\%$'],
        correctIndex: 1,
        explanation: '$1.20 \\times 0.80 = 0.96$, which is a $4\\%$ decrease.',
        explanationSi: '$1.20 \\times 0.80 = 0.96$ වන බැවින් $4\\%$ ක අඩුවීමකි.',
      },
      {
        id: 'gq6',
        topic: 'Quantitative Reasoning',
        topicSi: 'ප්‍රමාණාත්මක තර්කනය',
        prompt: 'If Physics : Maths : Chemistry study hours are $3 : 4 : 3$ out of $20$ weekly hours, how many hours go to Maths?',
        promptSi: 'සතිපතා පැය $20$ ක අධ්‍යයන කාලය භෞතික විද්‍යාව : ගණිතය : රසායන විද්‍යාව $3 : 4 : 3$ අනුපාතයට බෙදුවහොත් ගණිතය සඳහා ලැබෙන පැය ගණන කීයද?',
        options: ['6 hours', '8 hours', '10 hours', '12 hours'],
        optionsSi: ['පැය 6', 'පැය 8', 'පැය 10', 'පැය 12'],
        correctIndex: 1,
        explanation: 'Maths share is $\\frac{4}{3+4+3} \\times 20 = 8$ hours.',
        explanationSi: 'ගණිතය කොටස $= \\frac{4}{10} \\times 20 = 8$ පැය වේ.',
      },
      {
        id: 'gq7',
        topic: 'Data Interpretation',
        topicSi: 'දත්ත අර්ථකථනය',
        prompt: 'A student scores $62, 70, 74, 82$ across four quizzes. What is the mean score?',
        promptSi: 'ශිෂ්‍යයෙකු පරීක්ෂණ හතරකදී ලකුණු $62, 70, 74, 82$ ලබා ගනී. මධ්‍යන්‍ය ලකුණු ප්‍රමාණය කීයද?',
        options: ['70', '72', '74', '75'],
        optionsSi: ['70', '72', '74', '75'],
        correctIndex: 1,
        explanation: '$(62 + 70 + 74 + 82) / 4 = 288 / 4 = 72$.',
        explanationSi: '$(62 + 70 + 74 + 82) / 4 = 288 / 4 = 72$ වේ.',
      },
      {
        id: 'gq8',
        topic: 'Algebra',
        topicSi: 'වීජ ගණිතය',
        prompt: 'Solve for $x$: $\\frac{x + 3}{2} = \\frac{2x - 1}{3}$.',
        promptSi: '$\\frac{x + 3}{2} = \\frac{2x - 1}{3}$ සමීකරණයෙන් $x$ සොයන්න.',
        options: ['$x = 5$', '$x = 9$', '$x = 11$', '$x = 13$'],
        optionsSi: ['$x = 5$', '$x = 9$', '$x = 11$', '$x = 13$'],
        correctIndex: 2,
        explanation: '$3(x + 3) = 2(2x - 1) \\implies 3x + 9 = 4x - 2 \\implies x = 11$.',
        explanationSi: '$3(x + 3) = 2(2x - 1) \\implies 3x + 9 = 4x - 2 \\implies x = 11$ වේ.',
      },
      {
        id: 'gq9',
        topic: 'Quantitative Reasoning',
        topicSi: 'ප්‍රමාණාත්මක තර්කනය',
        prompt: 'Three study lights blink every $4\\text{ s}$, $6\\text{ s}$, and $8\\text{ s}$. If they blink together at $t = 0$, when do they next blink together?',
        promptSi: 'විදුලි බුබුළු තුනක් පිළිවෙලින් $4\\text{ s}$, $6\\text{ s}$ සහ $8\\text{ s}$ කට වරක් දැල්වේ. $t = 0$ දී එකවර දැල්වුණහොත් ඊළඟට එකවර දැල්වෙන්නේ කවදාද?',
        options: ['$12\\text{ s}$', '$18\\text{ s}$', '$24\\text{ s}$', '$48\\text{ s}$'],
        optionsSi: ['$12\\text{ s}$', '$18\\text{ s}$', '$24\\text{ s}$', '$48\\text{ s}$'],
        correctIndex: 2,
        explanation: '$\\text{LCM}(4, 6, 8) = 24\\text{ s}$.',
        explanationSi: '$4, 6, 8$ හි කු.පො.ගු. $= 24\\text{ s}$ වේ.',
      },
      {
        id: 'gq10',
        topic: 'Data Interpretation',
        topicSi: 'දත්ත අර්ථකථනය',
        prompt: 'In an experiment, $y$ is measured as $4.0 \\pm 0.2$. What is the percentage uncertainty in $y$?',
        promptSi: 'පරීක්ෂණයකදී $y = 4.0 \\pm 0.2$ ලෙස මනිනු ලැබේ. $y$ හි ප්‍රතිශත අවිනිශ්චිතතාව කොපමණද?',
        options: ['$0.5\\%$', '$2.0\\%$', '$4.0\\%$', '$5.0\\%$'],
        optionsSi: ['$0.5\\%$', '$2.0\\%$', '$4.0\\%$', '$5.0\\%$'],
        correctIndex: 3,
        explanation: '$\\frac{0.2}{4.0} \\times 100\\% = 5.0\\%$.',
        explanationSi: '$\\frac{0.2}{4.0} \\times 100\\% = 5.0\\%$ වේ.',
      },
    ],
  },
];

const BILINGUAL_SET_BY_ID = new Map<string, BilingualMockExamSet>(
  BILINGUAL_MOCK_EXAM_SETS.map((s) => [s.id, s])
);

const BILINGUAL_Q_BY_ID = new Map<string, BilingualMockQuestion>();
for (const s of BILINGUAL_MOCK_EXAM_SETS) {
  for (const q of s.questions) {
    BILINGUAL_Q_BY_ID.set(q.id, q);
  }
}

function toMockQuestion(q: BilingualMockQuestion, lang: 'en' | 'si'): MockExamQuestion {
  return lang === 'si'
    ? {
        id: q.id,
        topic: q.topicSi,
        prompt: q.promptSi,
        options: q.optionsSi,
        correctIndex: q.correctIndex,
        explanation: q.explanationSi,
      }
    : {
        id: q.id,
        topic: q.topic,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
      };
}

export const BUILTIN_MOCK_EXAM_SETS: MockExamSet[] = BILINGUAL_MOCK_EXAM_SETS.map((s) => ({
  id: s.id,
  title: s.title,
  subject: s.subject,
  educationLevels: s.educationLevels,
  durationMin: s.durationMin,
  questions: s.questions.map((q) => toMockQuestion(q, 'en')),
}));

export function getBuiltinMockExamSets(lang: 'en' | 'si' = 'en'): MockExamSet[] {
  return BILINGUAL_MOCK_EXAM_SETS.map((s) => ({
    id: s.id,
    title: lang === 'si' ? s.titleSi : s.title,
    subject: s.subject,
    educationLevels: s.educationLevels,
    durationMin: s.durationMin,
    questions: s.questions.map((q) => toMockQuestion(q, lang)),
  }));
}

const EXTRA_TOPIC_SI: Record<string, string> = {
  ...EXAM_TOPIC_SI,
  Fields: 'ක්ෂේත්‍ර',
  'Electric Fields': 'විද්‍යුත් ක්ෂේත්‍ර',
  'Magnetic Fields': 'චුම්බක ක්ෂේත්‍ර',
  'Gravitational Fields': 'ගුරුත්වාකර්ෂණ ක්ෂේත්‍ර',
  Waves: 'තරංග',
  'Oscillations · Scaling': 'දෝලන · පරිමාණ විචලනය',
  'Waves · Inverse-Square Scaling': 'තරංග · ප්‍රතිලෝම වර්ග නියමය',
  'Work & Energy · Scaling': 'කාර්යය හා ශක්තිය · පරිමාණ විචලනය',
  'Circular Motion · Scaling': 'වෘත්තාකාර චලිතය · පරිමාණ විචලනය',
  'Electrostatics · Capacitor Scaling': 'ස්ථිති විද්‍යුතය · ධාරිත්‍රක පරිමාණය',
  'Gases · Scaling': 'වායු · පරිමාණ විචලනය',
  'Find the Wrong Step · Circuits': 'වැරදි පියවර සොයන්න · විද්‍යුත් පරිපථ',
  'Find the Wrong Step · Logarithms': 'වැරදි පියවර සොයන්න · ලඝුගණක',
  'Find the Wrong Step · Stoichiometry': 'වැරදි පියවර සොයන්න · ස්ටොයිකියෝමිතිය',
  'Find the Wrong Step · Kinematics': 'වැරදි පියවර සොයන්න · චාලක විද්‍යාව',
  'Find the Wrong Step · Capacitors': 'වැරදි පියවර සොයන්න · ධාරිත්‍රක',
  Imported: 'ආයාත කළ',
  Custom: 'අභිරුචි',
};

const TOPIC_EN_FROM_SI = new Map<string, string>(
  Object.entries(EXTRA_TOPIC_SI).map(([en, si]) => [si, en])
);

export function localizeExamTopic(topic: string, lang: 'en' | 'si' = 'en'): string {
  const trimmed = (topic || '').trim();
  if (!trimmed) return lang === 'si' ? 'පොදු' : 'General';
  if (lang === 'si') {
    if (EXTRA_TOPIC_SI[trimmed]) return EXTRA_TOPIC_SI[trimmed];
    const ci = Object.entries(EXTRA_TOPIC_SI).find(
      ([en]) => en.toLowerCase() === trimmed.toLowerCase()
    );
    return ci ? ci[1] : trimmed;
  }
  return TOPIC_EN_FROM_SI.get(trimmed) || trimmed;
}

export function localizeMockExamSet(
  examSet: MockExamSet,
  lang: 'en' | 'si' = 'en'
): MockExamSet {
  const builtin = BILINGUAL_SET_BY_ID.get(examSet.id);
  if (builtin) {
    return {
      ...examSet,
      title: lang === 'si' ? builtin.titleSi : builtin.title,
      questions: examSet.questions.map((q) => {
        const bq = BILINGUAL_Q_BY_ID.get(q.id);
        return bq ? toMockQuestion(bq, lang) : { ...q, topic: localizeExamTopic(q.topic, lang) };
      }),
    };
  }

  let nextTitle = examSet.title;
  if (examSet.id.startsWith('auto_mock_')) {
    const parenMatch = examSet.title.match(/\(([^)]+)\)$/);
    const inner = parenMatch?.[1] || '';
    if (lang === 'si') {
      const targetMatch = inner.match(/^(?:Target:|ඉලක්කය:)\s*(.+)$/);
      const suffix = targetMatch
        ? `ඉලක්කය: ${localizeExamTopic(targetMatch[1], 'si')}`
        : 'උ/පෙළ මිශ්‍ර දුර්වල මාතෘකා';
      nextTitle = `ස්මාර්ට් දුර්වල මාතෘකා අනුකරණ විභාගය (${suffix})`;
    } else {
      const targetMatch = inner.match(/^(?:Target:|ඉලක්කය:)\s*(.+)$/);
      const suffix = targetMatch
        ? `Target: ${localizeExamTopic(targetMatch[1], 'en')}`
        : 'A/L Mixed Weak-Spot Assembly';
      nextTitle = `Smart Weak-Topic Mock (${suffix})`;
    }
  }

  const nextQuestions: MockExamQuestion[] = examSet.questions.map((q) => {
    const autoBuiltinMatch = q.id.match(/^auto_([a-z0-9]+)_\d+$/i);
    if (autoBuiltinMatch) {
      const bq = BILINGUAL_Q_BY_ID.get(autoBuiltinMatch[1]);
      if (bq) {
        return {
          ...toMockQuestion(bq, lang),
          id: q.id,
        };
      }
    }
    const scaleMatch = q.id.match(/^auto_scale_(\d+)$/);
    if (scaleMatch) {
      const seedBase = Number(scaleMatch[1]);
      const p = generateScalingProblem(seedBase + 11, 'All', lang);
      if (p.options) {
        return {
          id: q.id,
          topic: p.topic,
          prompt: p.promptLatex,
          options: p.options,
          correctIndex: p.expected,
          explanation: p.stepsLatex.join(' '),
        };
      }
    }
    const wrongMatch = q.id.match(/^auto_wrongstep_(\d+)$/);
    if (wrongMatch) {
      const seedBase = Number(wrongMatch[1]);
      const p = generateWrongStepProblem(seedBase + 29, 'All', lang);
      if (p.options) {
        return {
          id: q.id,
          topic: p.topic,
          prompt: p.promptLatex,
          options: p.options,
          correctIndex: p.expected,
          explanation: p.stepsLatex.join(' '),
        };
      }
    }
    return {
      ...q,
      topic: localizeExamTopic(q.topic, lang),
    };
  });

  return {
    ...examSet,
    title: nextTitle,
    questions: nextQuestions,
  };
}

export function filterExamSetsForProfile(sets: MockExamSet[], db: WorklogDB): MockExamSet[] {
  return sets.filter((s) => s.custom || matchesEducationScope(db, s.educationLevels, s.subject));
}

export function buildWeakTopicMockExam(
  db: WorklogDB,
  questionCount = 12,
  seedBase = nowMs() % 100000,
  lang: 'en' | 'si' = 'en'
): MockExamSet {
  const ranks = computeWeakTopicRanks(db.paperAttempts || [], db.omrAttempts || []);
  const allBuiltinQuestions = BILINGUAL_MOCK_EXAM_SETS.flatMap((s) =>
    s.questions.map((q) => ({ ...q, _subj: s.subject }))
  );

  const scoredPool = allBuiltinQuestions.map((q, idx) => {
    let weight = 1;
    const qt = q.topic.toLowerCase();
    const qs = q._subj.toLowerCase();
    for (const r of ranks) {
      if (qt.includes(r.topic.toLowerCase()) || r.topic.toLowerCase().includes(qt)) {
        weight += Math.max(2, r.rankScore);
      } else if (qs === r.subject.toLowerCase()) {
        weight += 1.5;
      }
    }
    return { q, weight, tie: (idx * 37 + seedBase) % 97 };
  });

  scoredPool.sort((a, b) => b.weight - a.weight || a.tie - b.tie);
  const picked: MockExamQuestion[] = scoredPool.slice(0, Math.max(4, questionCount - 2)).map((x) => ({
    ...toMockQuestion(x.q, lang),
    id: `auto_${x.q.id}_${seedBase}`,
  }));

  const scalingMcq = generateScalingProblem(seedBase + 11, 'All', lang);
  if (scalingMcq.options) {
    picked.push({
      id: `auto_scale_${seedBase}`,
      topic: scalingMcq.topic,
      prompt: scalingMcq.promptLatex,
      options: scalingMcq.options,
      correctIndex: scalingMcq.expected,
      explanation: scalingMcq.stepsLatex.join(' '),
    });
  }
  const wrongStepMcq = generateWrongStepProblem(seedBase + 29, 'All', lang);
  if (wrongStepMcq.options) {
    picked.push({
      id: `auto_wrongstep_${seedBase}`,
      topic: wrongStepMcq.topic,
      prompt: wrongStepMcq.promptLatex,
      options: wrongStepMcq.options,
      correctIndex: wrongStepMcq.expected,
      explanation: wrongStepMcq.stepsLatex.join(' '),
    });
  }

  const title =
    lang === 'si'
      ? `ස්මාර්ට් දුර්වල මාතෘකා අනුකරණ විභාගය (${ranks[0] ? `ඉලක්කය: ${localizeExamTopic(ranks[0].topic, 'si')}` : 'උ/පෙළ මිශ්‍ර දුර්වල මාතෘකා'})`
      : `Smart Weak-Topic Mock (${ranks[0] ? `Target: ${ranks[0].topic}` : 'A/L Mixed Weak-Spot Assembly'})`;

  return {
    id: `auto_mock_${seedBase}`,
    title,
    subject: ranks[0]?.subject || 'Mixed A/L',
    durationMin: Math.max(10, picked.length * 2),
    questions: picked.slice(0, questionCount),
    custom: true,
  };
}

function parseCsvRow(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

export function parseMockExamImport(
  rawText: string,
  fallbackTitle = 'Imported Mock Exam'
): { set?: MockExamSet; error?: string } {
  const trimmed = rawText.trim();
  if (!trimmed) return { error: 'Input is empty.' };
  if (trimmed.length > 500_000) return { error: 'File exceeds 500 KB limit.' };

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const obj = Array.isArray(parsed)
        ? { title: fallbackTitle, subject: 'Custom', durationMin: 20, questions: parsed }
        : (parsed as Record<string, unknown>);

      if (!obj || typeof obj !== 'object' || !Array.isArray(obj.questions)) {
        return { error: 'JSON must be an object with a "questions" array (or a question array).' };
      }

      const questions: MockExamQuestion[] = [];
      for (let i = 0; i < Math.min(200, obj.questions.length); i++) {
        const q = obj.questions[i] as Record<string, unknown>;
        if (!q || typeof q !== 'object') continue;
        const prompt = String(q.prompt || q.question || '').trim();
        const rawOpts = Array.isArray(q.options) ? q.options : [];
        const options = rawOpts.map((o) => String(o ?? '').trim()).filter(Boolean).slice(0, 8);
        if (!prompt || options.length < 2) continue;

        let correctIndex = Number(q.correctIndex ?? q.answerIndex ?? 0);
        if (typeof q.answer === 'string' && q.correctIndex === undefined) {
          const letter = q.answer.trim().toUpperCase();
          const alphaIdx = ['A', 'B', 'C', 'D', 'E', 'F'].indexOf(letter);
          if (alphaIdx >= 0 && alphaIdx < options.length) correctIndex = alphaIdx;
        }
        correctIndex = Math.max(0, Math.min(options.length - 1, Math.round(correctIndex) || 0));

        questions.push({
          id: String(q.id || `imp_${nowMs().toString(36)}_${i}`),
          topic: String(q.topic || 'General').trim().slice(0, 80) || 'General',
          prompt: prompt.slice(0, 1000),
          options: options.map((o) => o.slice(0, 400)),
          correctIndex,
          explanation: q.explanation ? String(q.explanation).trim().slice(0, 600) : undefined,
        });
      }

      if (questions.length === 0) {
        return { error: 'No valid questions found in JSON (each needs prompt and at least 2 options).' };
      }

      return {
        set: {
          id: `custom_set_${nowMs().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          title: String(obj.title || fallbackTitle).trim().slice(0, 140) || fallbackTitle,
          subject: String(obj.subject || 'Custom').trim().slice(0, 60) || 'Custom',
          durationMin: Math.max(1, Math.min(240, Math.round(Number(obj.durationMin) || questions.length * 2))),
          questions,
          custom: true,
        },
      };
    } catch {
      return { error: 'Invalid JSON syntax.' };
    }
  }

  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) {
    return {
      error:
        'CSV needs a header row plus at least 1 question row (columns: topic,prompt,optA,optB,optC,optD,answer,explanation).',
    };
  }

  const questions: MockExamQuestion[] = [];
  const startIdx = /topic|prompt|question/i.test(lines[0]) ? 1 : 0;

  for (let i = startIdx; i < lines.length && questions.length < 200; i++) {
    const cols = parseCsvRow(lines[i]);
    if (cols.length < 5) continue;
    const topic = (cols[0] || 'General').slice(0, 80);
    const prompt = (cols[1] || '').slice(0, 1000);
    const options = cols.slice(2, 6).map((s) => s.trim()).filter(Boolean);
    if (!prompt || options.length < 2) continue;

    const ansRaw = (cols[6] || '0').trim().toUpperCase();
    const letterIdx = ['A', 'B', 'C', 'D'].indexOf(ansRaw);
    let correctIndex = letterIdx >= 0 ? letterIdx : Math.round(Number(ansRaw) || 0);
    correctIndex = Math.max(0, Math.min(options.length - 1, correctIndex));

    questions.push({
      id: `csv_${nowMs().toString(36)}_${i}`,
      topic,
      prompt,
      options,
      correctIndex,
      explanation: cols[7] ? cols[7].slice(0, 600) : undefined,
    });
  }

  if (questions.length === 0) {
    return { error: 'No valid CSV rows matched (need topic, prompt, 2–4 options, and answer).' };
  }

  return {
    set: {
      id: `custom_csv_${nowMs().toString(36)}`,
      title: fallbackTitle,
      subject: 'Imported CSV',
      durationMin: Math.max(5, Math.min(180, questions.length * 2)),
      questions,
      custom: true,
    },
  };
}

export function scoreMockExam(
  examSet: MockExamSet,
  answers: Record<string, number>
): {
  score: number;
  total: number;
  pct: number;
  byTopic: MockExamTopicScore[];
} {
  const topicMap = new Map<string, { correct: number; total: number }>();
  let score = 0;

  for (const q of examSet.questions) {
    const topicKey = q.topic || 'General';
    const cur = topicMap.get(topicKey) || { correct: 0, total: 0 };
    cur.total += 1;
    if (answers[q.id] === q.correctIndex) {
      score += 1;
      cur.correct += 1;
    }
    topicMap.set(topicKey, cur);
  }

  const total = Math.max(1, examSet.questions.length);
  const pct = Math.round((score / total) * 100);
  const byTopic: MockExamTopicScore[] = Array.from(topicMap.entries()).map(([topic, vals]) => ({
    topic,
    correct: vals.correct,
    total: vals.total,
  }));

  return { score, total: examSet.questions.length, pct, byTopic };
}

