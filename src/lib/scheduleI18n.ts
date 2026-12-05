import type { Language } from './i18n.ts';
import type { PlanConfig, VTaperExercise, VTaperStage, WorklogDB } from '../types.ts';

/**
 * Pure Sinhala translations for all 69 NIE 2017 units + historical aliases.
 * Zero English/Latin characters in Sinhala values.
 */
export const UNIT_TITLES_SI: Record<string, string> = {
  // Combined Maths (Pure) cm01 - cm29
  cm01: 'තාත්වික සංඛ්‍යා සහ අසමානතා',
  cm02: 'ශ්‍රිත සහ ප්‍රස්තාර',
  cm03: 'වර්ගජ ශ්‍රිත',
  cm04: 'බහුපද සහ පරිමේය ශ්‍රිත',
  cm05: 'ආංශික භාග',
  cm06: 'දර්ශක සහ ලඝුගණක',
  cm07: 'සංකරණ සහ සංයෝජන',
  cm08: 'ද්විපද ප්‍රසාරණය',
  cm09: 'ගණිත අභ්‍යුහනය',
  cm10: 'පරිමිත සහ අපරිමිත ශ්‍රේණි',
  cm11: 'න්‍යාස සහ නිශ්චායක',
  cm12: 'සංකීර්ණ සංඛ්‍යා',
  cm13: 'ත්‍රිකෝණමිතික සර්වසාම්‍ය',
  cm14: 'ත්‍රිකෝණමිතික සමීකරණ',
  cm15: 'සයින් සහ කොසයින් නීති',
  cm16: 'ප්‍රතිලෝම ත්‍රිකෝණමිතික ශ්‍රිත',
  cm17: 'සරල රේඛා ජ්‍යාමිතිය',
  cm18: 'සරල රේඛා යුගල',
  cm19: 'වෘත්ත ජ්‍යාමිතිය',
  cm20: 'සීමා සහ සන්තතිකතාව',
  cm21: 'සම්මත ව්‍යුත්පන්න',
  cm22: 'ව්‍යංග සහ පරාමිතික අවකලනය',
  cm23: 'ස්පර්ශක, අභිලම්බ සහ වෙනස්වීමේ සීඝ්‍රතා',
  cm24: 'උපරිම, අවම සහ වක්‍ර',
  cm25: 'අනිශ්චිත අනුකලනය',
  cm26: 'කොටස් සහ ආංශික භාග මඟින් අනුකලනය',
  cm27: 'නිශ්චිත අනුකල',
  cm28: 'වර්ගඵලය සහ භ්‍රමණ පරිමාව',
  cm29: 'අවකල සමීකරණ',

  // Combined Maths (Applied) cm30 - cm44
  cm30: 'දෛශික වීජ ගණිතය',
  cm31: 'පිහිටුම් දෛශික',
  cm32: 'ඒකතල බල සහ සමතුලිතතාව',
  cm33: 'ඝූර්ණ සහ බල යුග්ම',
  cm34: 'දෘඪ වස්තු සහ ඝර්ෂණය',
  cm35: 'සන්ධි කළ දඬු සහ රාමු',
  cm36: 'ස්කන්ධ කේන්ද්‍රය',
  cm37: 'සරල රේඛීය චලිතය',
  cm38: 'විචල්‍ය ත්වරණය',
  cm39: 'සාපේක්ෂ ප්‍රවේගය',
  cm40: 'ප්‍රක්ෂිප්ත',
  cm41: 'නිව්ටන් නියම සහ කප්පි',
  cm42: 'කාර්යය, ක්ෂමතාව, ශක්තිය සහ ආවේගය',
  cm43: 'වෘත්ත චලිතය සහ සරල අනුවර්තී චලිතය',
  cm44: 'සම්භාවිතාව සහ සංඛ්‍යානය',

  // Physics ph01 - ph11
  ph01: 'මිනුම',
  ph02: 'යාන්ත්‍ර විද්‍යාව',
  ph03: 'දෝලන සහ තරංග',
  ph04: 'තාප භෞතිකය',
  ph05: 'ගුරුත්වාකර්ෂණ ක්ෂේත්‍රය',
  ph06: 'ස්ථිති විද්‍යුත් ක්ෂේත්‍රය',
  ph07: 'චුම්බක ක්ෂේත්‍රය',
  ph08: 'ධාරා විද්‍යුතය',
  ph09: 'ඉලෙක්ට්‍රොනික විද්‍යාව',
  ph10: 'පදාර්ථයේ යාන්ත්‍රික ගුණ',
  ph11: 'පදාර්ථය සහ විකිරණය',

  // Chemistry ch01 - ch14
  ch01: 'පරමාණුක ව්‍යුහය',
  ch02: 'ව්‍යුහය හා බන්ධන',
  ch03: 'රසායනික ගණනය කිරීම්',
  ch04: 'පදාර්ථයේ වායු අවස්ථාව',
  ch05: 'ශක්ති විද්‍යාව',
  ch06: 'එස්, පී සහ ඩී ගොනුවේ මූලද්‍රව්‍ය',
  ch07: 'කාබනික රසායනයේ මූලික සංකල්ප',
  ch08: 'හයිඩ්‍රොකාබන සහ හැලෝහයිඩ්‍රොකාබන',
  ch09: 'ඔක්සිජන් අඩංගු කාබනික සංයෝග',
  ch10: 'නයිට්‍රජන් අඩංගු කාබනික සංයෝග',
  ch11: 'රසායනික චාලක විද්‍යාව',
  ch12: 'සමතුලිතතාව',
  ch13: 'විද්‍යුත් රසායනය',
  ch14: 'කර්මාන්ත සහ පාරිසරික රසායනය',
};

const TITLE_TEXT_TO_SI: Record<string, string> = {
  'real numbers & inequalities': UNIT_TITLES_SI.cm01,
  'functions & graphs': UNIT_TITLES_SI.cm02,
  'single variable functions': 'තනි විචල්‍ය ශ්‍රිත',
  'quadratic functions': UNIT_TITLES_SI.cm03,
  'polynomials & rational functions': UNIT_TITLES_SI.cm04,
  'polynomial functions': 'බහුපද ශ්‍රිත',
  'partial fractions': UNIT_TITLES_SI.cm05,
  'indices & logarithms': UNIT_TITLES_SI.cm06,
  'permutations & combinations': UNIT_TITLES_SI.cm07,
  'binomial expansion': UNIT_TITLES_SI.cm08,
  'mathematical induction': UNIT_TITLES_SI.cm09,
  'finite & infinite series': UNIT_TITLES_SI.cm10,
  'infinite series': 'අපරිමිත ශ්‍රේණි',
  'elementary series': 'මූලික ශ්‍රේණි',
  'matrices & determinants': UNIT_TITLES_SI.cm11,
  matrices: 'න්‍යාස',
  'complex numbers': UNIT_TITLES_SI.cm12,
  'trigonometric identities': UNIT_TITLES_SI.cm13,
  'trigonometric functions': 'ත්‍රිකෝණමිතික ශ්‍රිත',
  'trigonometric equations': UNIT_TITLES_SI.cm14,
  'sine & cosine rules': UNIT_TITLES_SI.cm15,
  'inverse trig functions': UNIT_TITLES_SI.cm16,
  'straight line geometry': UNIT_TITLES_SI.cm17,
  'cartesian axes': 'කාටිසීය අක්ෂ',
  'pair of straight lines': UNIT_TITLES_SI.cm18,
  'circle geometry': UNIT_TITLES_SI.cm19,
  'tangents to circle': 'වෘත්තයකට ස්පර්ශක',
  'limits & continuity': UNIT_TITLES_SI.cm20,
  'standard derivatives': UNIT_TITLES_SI.cm21,
  differentiation: 'අවකලනය',
  'function behaviour': 'ශ්‍රිත හැසිරීම',
  'implicit & parametric diff.': UNIT_TITLES_SI.cm22,
  'tangents, normals & rates': UNIT_TITLES_SI.cm23,
  'maxima, minima & curves': UNIT_TITLES_SI.cm24,
  'indefinite integration': UNIT_TITLES_SI.cm25,
  integration: 'අනුකලනය',
  'integration by parts/partial': UNIT_TITLES_SI.cm26,
  'definite integrals': UNIT_TITLES_SI.cm27,
  'area & volume of revolution': UNIT_TITLES_SI.cm28,
  'differential equations': UNIT_TITLES_SI.cm29,
  'vector algebra': UNIT_TITLES_SI.cm30,
  vectors: 'දෛශික',
  'manipulates vectors': 'දෛශික හැසිරවීම',
  'position vectors': UNIT_TITLES_SI.cm31,
  'coplanar forces & equilibrium': UNIT_TITLES_SI.cm32,
  'moments & couples': UNIT_TITLES_SI.cm33,
  'rigid body & friction': UNIT_TITLES_SI.cm34,
  'jointed rods & frameworks': UNIT_TITLES_SI.cm35,
  'centre of mass': UNIT_TITLES_SI.cm36,
  'rectilinear motion': UNIT_TITLES_SI.cm37,
  'variable acceleration': UNIT_TITLES_SI.cm38,
  'relative velocity': UNIT_TITLES_SI.cm39,
  projectiles: UNIT_TITLES_SI.cm40,
  'newton’s laws & pulleys': UNIT_TITLES_SI.cm41,
  "newton's laws & pulleys": UNIT_TITLES_SI.cm41,
  'work, power, energy & impulse': UNIT_TITLES_SI.cm42,
  'circular motion & shm': UNIT_TITLES_SI.cm43,
  'probability & statistics': UNIT_TITLES_SI.cm44,
  probability: 'සම්භාවිතාව',
  inequalities: 'අසමානතා',
  'angular measures': 'කෝණික මිනුම්',
  measurement: UNIT_TITLES_SI.ph01,
  mechanics: UNIT_TITLES_SI.ph02,
  'oscillations & waves': UNIT_TITLES_SI.ph03,
  'thermal physics': UNIT_TITLES_SI.ph04,
  'gravitational field': UNIT_TITLES_SI.ph05,
  'electrostatic field': UNIT_TITLES_SI.ph06,
  'magnetic field': UNIT_TITLES_SI.ph07,
  'current electricity': UNIT_TITLES_SI.ph08,
  electronics: UNIT_TITLES_SI.ph09,
  'mechanical properties of matter': UNIT_TITLES_SI.ph10,
  'matter & radiation': UNIT_TITLES_SI.ph11,
  'atomic structure': UNIT_TITLES_SI.ch01,
  'structure & bonding': UNIT_TITLES_SI.ch02,
  'chemical calculations': UNIT_TITLES_SI.ch03,
  'gaseous state of matter': UNIT_TITLES_SI.ch04,
  energetics: UNIT_TITLES_SI.ch05,
  's, p & d block elements': UNIT_TITLES_SI.ch06,
  's block elements': 'එස් ගොනුවේ මූලද්‍රව්‍ය',
  'p block elements (c, n, o)': 'පී ගොනුවේ මූලද්‍රව්‍ය',
  'd block elements': 'ඩී ගොනුවේ මූලද්‍රව්‍ය',
  's/p block trends & compounds': 'එස් හා පී ගොනු ප්‍රවණතා සහ සංයෝග',
  'd block compounds': 'ඩී ගොනු සංයෝග',
  'inorganic chemistry part 1': 'අකාබනික රසායනය (පළමු කොටස)',
  'basic concepts of organic chemistry': UNIT_TITLES_SI.ch07,
  'hydrocarbons & halohydrocarbons': UNIT_TITLES_SI.ch08,
  'oxygen-containing organic': UNIT_TITLES_SI.ch09,
  'nitrogen-containing organic': UNIT_TITLES_SI.ch10,
  'chemical kinetics': UNIT_TITLES_SI.ch11,
  equilibrium: UNIT_TITLES_SI.ch12,
  electrochemistry: UNIT_TITLES_SI.ch13,
  'industrial & environmental chem': UNIT_TITLES_SI.ch14,
  'mistake log & formula audit': 'වැරදි සටහන් සහ සූත්‍ර පරීක්ෂාව',
  'projectiles & formula audit': 'ප්‍රක්ෂිප්ත සහ සූත්‍ර පරීක්ෂාව',
  'binomial expansion & coplanar forces': 'ද්විපද ප්‍රසාරණය සහ ඒකතල බල',
  'hydrocarbons & oxygen organic conversions': 'හයිඩ්‍රොකාබන සහ ඔක්සිජන් කාබනික පරිවර්තන',
  'combined maths past paper': 'සංයුක්ත ගණිතය පසුගිය ප්‍රශ්න පත්‍රය',
};

function stripParentheticalCodeOrSi(s: string): string {
  // Remove trailing bilingual hints like " (ව්‍යුහය හා බන්ධන)" or "(ma01)"
  return s
    .replace(/\s*\([\u0D80-\u0DFF\s]+\)\s*$/u, '')
    .replace(/\s*\([a-z]{1,4}\d+\)\s*$/i, '')
    .trim();
}

export function translateUnitCode(code: string, lang: Language): string {
  if (lang !== 'si') return code;
  const m = code.trim().match(/^(maths|physics|chem|chemistry|pure|applied|biology|bio|agri|agriculture|acc|accounting|bs|econ|economics|et|bst|sft|ict|polsci|logic|geog|englit)\s*(\d+)$/i);
  if (!m) return code;
  const subj = m[1].toLowerCase();
  const num = m[2];
  const map: Record<string, string> = {
    maths: 'ගණිතය',
    pure: 'ශුද්ධ',
    applied: 'ව්‍යවහාරික',
    physics: 'භෞතික',
    chem: 'රසායන',
    chemistry: 'රසායන',
    biology: 'ජීව',
    bio: 'ජීව',
    agri: 'කෘෂි',
    agriculture: 'කෘෂි',
    acc: 'ගිණුම්',
    accounting: 'ගිණුම්',
    bs: 'ව්‍යාපාර',
    econ: 'ආර්ථික',
    economics: 'ආර්ථික',
    et: 'ඉංජි.තාක්',
    bst: 'ජෛව.තාක්',
    sft: 'විද්‍යා.තාක්',
    ict: 'තොරතුරු',
    polsci: 'දේශපාලන',
    logic: 'තර්ක',
    geog: 'භූගෝල',
    englit: 'සාහිත්‍ය',
  };
  return `${map[subj] || subj} ${num}`;
}

export function translateUnitTitle(
  unitIdOrTitle: string,
  lang: Language,
  fallbackTitle?: string
): string {
  if (lang !== 'si') {
    const base = fallbackTitle || unitIdOrTitle;
    return stripParentheticalCodeOrSi(base);
  }
  const byId = UNIT_TITLES_SI[unitIdOrTitle];
  if (byId) return byId;

  const raw = fallbackTitle || unitIdOrTitle;
  const cleaned = stripParentheticalCodeOrSi(raw).toLowerCase();
  if (TITLE_TEXT_TO_SI[cleaned]) return TITLE_TEXT_TO_SI[cleaned];
  if (UNIT_TITLES_SI[cleaned]) return UNIT_TITLES_SI[cleaned];
  return raw;
}

const STAGE_LABEL_SI: Record<number, { label: string; short: string }> = {
  1: {
    label: 'අදියර 1: උඩුකය ශක්ති පදනම',
    short: 'උඩුකය තල්ලු, ඇදීම් හා උදර ශක්ති පදනම',
  },
  2: {
    label: 'අදියර 2: ක්‍රමානුකූල බර වැඩි කිරීම',
    short: 'ක්‍රමානුකූල වර්ධනය: තල්ලු, ඇදීම් හා උදර',
  },
  3: {
    label: 'අදියර 3: උපරිම ධාරිතාව සහ තීව්‍රතාව',
    short: 'අධි-ධාරිතා තල්ලු, ඇදීම් හා උදර පුහුණුව',
  },
  4: {
    label: 'අදියර 4: ශක්තිය ස්ථාවර කිරීම හා විඳදරාගැනීම',
    short: 'ස්ථාවර කිරීම: පූර්ණ-පරාස තල්ලු, ඇදීම් හා උදර',
  },
};

const EXERCISE_NAME_SI: Record<string, string> = {
  'Calisthenics: vertical push (shoulders)': 'ශරීර බර පුහුණුව: සිරස් තල්ලු කිරීම (උරහිස්)',
  'Calisthenics: horizontal push (chest & triceps)': 'ශරීර බර පුහුණුව: තිරස් තල්ලු කිරීම (පපුව හා බාහු)',
  'Calisthenics: horizontal pull (back)': 'ශරීර බර පුහුණුව: තිරස් ඇදීම (පිටුපස)',
  'Core control (static holds & slow reps)': 'උදර මධ්‍ය පාලනය (ස්ථිති රඳවා තැබීම් හා සෙමින් වාර)',
  'Wide / Neutral Pull-Ups': 'පුළුල් / මධ්‍යස්ථ පුල්-අප්ස්',
  'Pike Push-Ups / Dips': 'පයික් පුෂ්-අප්ස් / ඩිප්ස්',
  'Inverted Rows / Australian Pulls': 'තිරස් ඇදීම්',
  'Hanging Knee Raises / Plank': 'එල්ලී දණහිස් එසවීම / ප්ලෑන්ක්',
  'Primary Compound Lift': 'ප්‍රධාන සංයුක්ත බර ඉසිලීම',
  'Upper / Back Pull': 'උඩුකය / පිටුපස ඇදීම',
  'Accessory Hypertrophy': 'උපකාරක මාංශ පේශි වර්ධනය',
  'Core & Finisher': 'උදර පුහුණුව හා අවසන් කිරීම',
  'Dynamic Warm-Up': 'ගතික උණුසුම් වීම',
  'Steady Zone-2 Run / Pace': 'ස්ථාවර දිවීමේ පුහුණුව',
  'Cool-Down Walk & Stretch': 'සිසිල් වීමේ ඇවිදීම හා දිගහැරීම',
  'Footwork & Mobility Prep': 'පාද චලන හා නම්‍යශීලී සූදානම',
  'Main Practice / Sparring / Match': 'ප්‍රධාන ක්‍රීඩා පුහුණුව / තරඟය',
  'Conditioning & Stretch': 'ශරීර යෝග්‍යතාව හා දිගහැරීම',
  'Thoracic & Neck Decompression': 'උරස් හා ගෙල ලිහිල් කිරීම',
  'Hip Flexor & Hamstring Flow': 'උකුල් හා කලවා නම්‍යශීලී පුහුණුව',
  'Breathwork & Core Reset': 'ශ්වසන අභ්‍යාස හා උදර සැහැල්ලු කිරීම',
  'Warm-up & Activation': 'උණුසුම් වීම හා සක්‍රීය කිරීම',
  'Main Training Block': 'ප්‍රධාන පුහුණු සැසිය',
  Cooldown: 'සිසිල් වීම',
};

const EXERCISE_CUE_SI: Record<string, string> = {
  'Full range of motion; keep elbows tucked and core braced.':
    'සම්පූර්ණ චලන පරාසය පවත්වන්න; වැලමිට ළං කර උදරය තදින් තබාගන්න.',
  'Move to a harder variation once every rep feels easy.':
    'සෑම වාරයක්ම පහසු වූ විට වඩා අභියෝගාත්මක ක්‍රමයකට මාරු වන්න.',
  'Lead with the elbows and keep the torso still.':
    'වැලමිටෙන් ඇදීම අරඹා ශරීර කඳ නිශ්චලව තබාගන්න.',
  'Keep the pelvis tucked and the ribs down.':
    'උකුල තරමක් ඇතුළට නමා ඉළ ඇට පහතින් තබාගන්න.',
  'Full dead-hang stretch, drive chest up': 'සම්පූර්ණයෙන් එල්ලී පපුව ඉහළට ඔසවන්න',
  'Elbows tucked 45°, control eccentric': 'වැලමිට අංශක 45 කින් තබා පහළට යෑම පාලනය කරන්න',
  'Squeeze shoulder blades 1s at top': 'ඉහළදී උරහිස් පතුරු තත්පර 1 ක් තද කරන්න',
  'Brace core, avoid swinging': 'උදරය තද කර පැද්දීම වළක්වන්න',
  'Squat, bench, deadlift or overhead press': 'ප්‍රධාන සංයුක්ත ව්‍යායාම නිවැරදි ඉරියව්වෙන් කරන්න',
  'Lat pulldowns or barbell rows': 'පිටුපස මාංශ පේශි ඇදීම් ව්‍යායාම',
  'Controlled tempo, full range of motion': 'පාලිත වේගයෙන් හා සම්පූර්ණ පරාසයෙන් කරන්න',
  'Cable crunches or loaded carries': 'උදර ව්‍යායාම හෝ බර රැගෙන යෑම',
  'Leg swings, ankle circles, light jog': 'පාද පැද්දීම, වළලුකර චලන හා මෘදු දිවීම',
  'Conversational breathing cadence': 'සැහැල්ලු ශ්වසන රිද්දමය පවත්වා ගන්න',
  'Calves, quads, hip flexors': 'පාද සහ උකුල් පේශි දිගහරින්න',
  'Agility ladder or shadow drills': 'වේගවත් පාද චලන අභ්‍යාස',
  'Technical consistency under fatigue': 'වෙහෙස මධ්‍යයේදීත් නිවැරදි ශිල්පීය ක්‍රමය රකින්න',
  'Hydrate and decompress spine': 'ජලය පානය කර කොඳු ඇට පෙළ ලිහිල් කරන්න',
  'Open chest after long desk sessions': 'දිගු වේලාවක් පාඩම් කිරීමෙන් පසු පපුව විවෘත කරන්න',
  'Slow nasal inhales, deep holds': 'නාසයෙන් සෙමින් හුස්ම ගෙන ගැඹුරින් රඳවා තබන්න',
  '4-4-6-2 box breathing': '4-4-6-2 රිද්මයට ශ්වසන පුහුණුව',
  'Prepare joints and target muscles': 'සන්ධි සහ මාංශ පේශි සූදානම් කරන්න',
  'Track sets, reps or pace': 'වට ගණන සහ වේගය සටහන් කරන්න',
  'Slow heart rate and hydrate': 'හෘද ස්පන්දනය සමනය කර ජලය පානය කරන්න',
};

function translatePrescriptionSi(p: string): string {
  return p
    .replace(/sets?/gi, 'වට')
    .replace(/reps?/gi, 'වාර')
    .replace(/slow 4-second lowering/gi, 'තත්පර 4 ක සෙමින් පහළට යෑම')
    .replace(/2-second pause at the bottom/gi, 'පහළම ස්ථානයේ තත්පර 2 ක් නැවතීම')
    .replace(/2-second squeeze at the top/gi, 'ඉහළම ස්ථානයේ තත්පර 2 ක් තද කිරීම')
    .replace(/hold \+ slow controlled reps/gi, 'රඳවා තැබීම + සෙමින් පාලිත වාර')
    .replace(/(\d+)\s*min rest/gi, 'මිනිත්තු $1 විවේකය')
    .replace(/(\d+)\s*min/gi, 'මිනිත්තු $1')
    .replace(/(\d+)\s*s/gi, 'තත්පර $1');
}

export function translateTrainingStage(
  stage: VTaperStage | null | undefined,
  lang: Language
): VTaperStage {
  if (!stage) {
    return {
      stage: 1,
      label: lang === 'si' ? 'ශරීර පුහුණුව' : 'Body Training',
      short: lang === 'si' ? 'ව්‍යායාම සැසිය' : 'Training Session',
      exercises: [],
    };
  }
  if (lang !== 'si') return stage;
  const meta = STAGE_LABEL_SI[stage.stage];
  return {
    stage: stage.stage,
    label: meta?.label || `අදියර ${stage.stage}: ශරීර පුහුණුව`,
    short: meta?.short || stage.short,
    exercises: (stage.exercises || []).map((ex) => translateExercise(ex, lang)),
  };
}

export function translateExercise(
  ex: VTaperExercise | null | undefined,
  lang: Language
): VTaperExercise {
  if (!ex) {
    return { name: '', prescription: '', cue: '' };
  }
  if (lang !== 'si') return ex;
  return {
    name: EXERCISE_NAME_SI[ex.name] || ex.name,
    prescription: translatePrescriptionSi(ex.prescription || ''),
    cue: EXERCISE_CUE_SI[ex.cue] || ex.cue || '',
  };
}

function translateClockSnippetSi(clock: string): string {
  const m = clock.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return clock;
  const h = Number(m[1]);
  const mm = m[2];
  const ap = m[3].toUpperCase();
  const min24 = (ap === 'PM' ? (h % 12) + 12 : h % 12) * 60;
  const period =
    min24 < 240 ? 'අලුයම' : min24 < 720 ? 'පෙ.ව.' : min24 < 1080 ? 'ප.ව.' : 'රාත්‍රී';
  return `${period} ${h}:${mm}`;
}

function translateDayPrefixSi(word: string): string {
  const map: Record<string, string> = {
    sunday: 'ඉරිදා',
    monday: 'සඳුදා',
    tuesday: 'අඟහරුවාදා',
    wednesday: 'බදාදා',
    thursday: 'බ්‍රහස්පතින්දා',
    friday: 'සිකුරාදා',
    saturday: 'සෙනසුරාදා',
  };
  return map[word.toLowerCase()] || word;
}

function translateClassSubjectSi(raw: string): string {
  const s = raw.trim().toLowerCase();
  if (s === 'combined maths' || s === 'maths' || s === 'combined mathematics') return 'සංයුක්ත ගණිත';
  if (s === 'maths paper') return 'ගණිත ප්‍රශ්න පත්‍ර';
  if (s === 'physics') return 'භෞතික විද්‍යා';
  if (s === 'chemistry') return 'රසායන විද්‍යා';
  if (s === 'ict' || s === 'ict (it)') return 'තොරතුරු තාක්ෂණ';
  if (s === 'biology') return 'ජීව විද්‍යා';
  if (s === 'english' || s === 'general english') return 'ඉංග්‍රීසි';
  return raw;
}

const HOBBY_SI: Record<string, string> = {
  reading: 'පොත් කියවීම',
  'reading / personal interest': 'කියවීම හා පෞද්ගලික රුචිකත්වය',
  'coding / side project': 'පරිගණක ක්‍රමලේඛන ව්‍යාපෘති',
  'music / instrument': 'සංගීතය හා වාද්‍ය භාණ්ඩ',
  'art / sketching': 'චිත්‍ර හා සැලසුම් ඇඳීම',
  'gaming / esports': 'පරිගණක ක්‍රීඩා',
  'language learning': 'භාෂා ඉගෙනීම',
  'journaling & reflection': 'දිනපොත් ලිවීම හා ආවර්ජනය',
  'photography / design': 'ඡායාරූපකරණය හා නිර්මාණකරණය',
};

const SIMPLE_BLOCK_SI: Record<string, string> = {
  'wake up & morning exercise (30 min)': 'අවදි වීම සහ උදෑසන ව්‍යායාම (මිනිත්තු 30)',
  'morning cardio & mobility (30 min)': 'උදෑසන හෘද ව්‍යායාම සහ නම්‍යශීලී පුහුණුව (මිනිත්තු 30)',
  'calisthenics & v-taper session': 'ශරීර බර සහ ශක්ති පුහුණු සැසිය',
  'calisthenics & strength session': 'ශරීර බර සහ ශක්ති පුහුණු සැසිය',
  'gym strength & hypertrophy': 'ශරීර සුවතා මධ්‍යස්ථාන ශක්ති පුහුණුව',
  'cardio / endurance run': 'දිවීමේ හා විඳදරාගැනීමේ පුහුණුව',
  'sports / skill training': 'ක්‍රීඩා හා කුසලතා පුහුණුව',
  'mobility & posture flow': 'නම්‍යශීලී හා ඉරියව් පුහුණුව',
  'custom training session': 'අභිරුචි ශරීර පුහුණු සැසිය',
  'rest / active walk': 'විවේකය / සැහැල්ලු ඇවිදීම',
  'dinner & unwind': 'රාත්‍රී ආහාරය සහ විවේකය',
  '[free time] personal break': '[නිදහස් වේලාව] පුද්ගලික විවේකය',
  'spaced recall: mistake log & formula audit': 'සක්‍රීය මතක පුහුණුව: වැරදි සටහන් සහ සූත්‍ර පරීක්ෂාව',
  'timed combined maths full past paper': 'කාලගණන සංයුක්ත ගණිතය සම්පූර්ණ පසුගිය ප්‍රශ්න පත්‍රය',
  'hardcore drill: combined maths past paper': 'දැඩි පුහුණුව: සංයුක්ත ගණිතය පසුගිය ප්‍රශ්න පත්‍රය',
  'g.c.e. a/l final examination': 'අ.පො.ස. උසස් පෙළ අවසාන විභාගය',
  'g.c.e. a/l final examination — island 1st': 'අ.පො.ස. උසස් පෙළ අවසාන විභාගය',
  'inorganic chemistry part 1': 'අකාබනික රසායනය (පළමු කොටස)',
  'chem 06: s block elements': 'රසායන 06: එස් ගොනුවේ මූලද්‍රව්‍ය',
  'maths class revision': 'ගණිත පන්ති පුනරීක්ෂණය',
  'physics class homework': 'භෞතික විද්‍යා පන්ති ගෙදර වැඩ',
  'give me for have a wash': 'සෝදා පිරිසිදු වීමේ විවේකය',
  'study worklog — tantra nous': 'අධ්‍යයන සැලසුම — Tantra Nous',
};

export function translateBlockTitle(
  rawTitle: string,
  opts: { cat?: string; unitId?: string | null; customSubject?: string; stage?: number | null },
  lang: Language,
  _plan?: PlanConfig,
  _db?: WorklogDB
): string {
  if (!rawTitle) return '';
  if (lang !== 'si') {
    // Keep English clean: strip legacy "— ISLAND 1ST" or duplicate parenthetical Sinhala/V-Taper if needed
    return rawTitle
      .replace(/\s*—\s*ISLAND 1ST$/i, '')
      .replace(/Calisthenics & V-Taper Session/g, 'Calisthenics & Strength Session')
      .replace(/\s*\([\u0D80-\u0DFF\s]+\)\s*$/u, '')
      .trim();
  }

  const trimmed = rawTitle.trim();
  const lower = trimmed.toLowerCase();

  if (SIMPLE_BLOCK_SI[lower]) return SIMPLE_BLOCK_SI[lower];
  if (HOBBY_SI[lower]) return HOBBY_SI[lower];

  // [SCHOOL] School Day — depart 5:00 AM · home 3:00 PM
  const schoolMatch = trimmed.match(/^\[SCHOOL\]\s*(.+?)\s*—\s*depart\s+(.+?)\s*·\s*home\s+(.+)$/i);
  if (schoolMatch) {
    const label = schoolMatch[1].toLowerCase() === 'school day' ? 'පාසල් දිනය' : schoolMatch[1];
    return `[පාසල] ${label} — පිටත්වීම ${translateClockSnippetSi(schoolMatch[2])} · නිවසට ${translateClockSnippetSi(schoolMatch[3])}`;
  }
  const schoolSimple = trimmed.match(/^\[SCHOOL\]\s*(.+)$/i);
  if (schoolSimple) {
    const label = schoolSimple[1].toLowerCase() === 'school day' ? 'පාසල් දිනය' : schoolSimple[1];
    return `[පාසල] ${label}`;
  }

  // [FIXED CLASS] Sunday Combined Maths Class — leave 5:30 AM · class from 7:00 AM · home ~4:30 PM
  const fixedFull = trimmed.match(
    /^\[FIXED CLASS\]\s*(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)?\s*(.+?)\s+Class(?:\s*—\s*leave\s+([^·]+)·\s*class from\s+([^·]+)·\s*home\s*~?(.+))?$/i
  );
  if (fixedFull) {
    const daySi = fixedFull[1] ? `${translateDayPrefixSi(fixedFull[1])} ` : '';
    const subjSi = translateClassSubjectSi(fixedFull[2]);
    if (fixedFull[3] && fixedFull[4] && fixedFull[5]) {
      return `[ස්ථාවර පන්තිය] ${daySi}${subjSi} පන්තිය — පිටත්වීම ${translateClockSnippetSi(fixedFull[3])} · පන්තිය ${translateClockSnippetSi(fixedFull[4])} · නිවසට ~${translateClockSnippetSi(fixedFull[5])}`;
    }
    return `[ස්ථාවර පන්තිය] ${daySi}${subjSi} පන්තිය`;
  }
  const fixedSimple = trimmed.match(/^\[FIXED CLASS\]\s*(.+)$/i);
  if (fixedSimple) {
    return `[ස්ථාවර පන්තිය] ${fixedSimple[1]}`;
  }

  // [FREE TIME] ...
  const freeMatch = trimmed.match(/^\[FREE TIME\]\s*(.+)$/i);
  if (freeMatch) {
    const inner = freeMatch[1].trim();
    const mappedInner = SIMPLE_BLOCK_SI[inner.toLowerCase()] || inner;
    return `[නිදහස් වේලාව] ${mappedInner}`;
  }

  // Active Recovery Break (Nm) / Active Break (Nm)
  const brkMatch = trimmed.match(/^Active\s+(?:Recovery\s+)?Break\s*\((\d+)m\)$/i);
  if (brkMatch) {
    return `සක්‍රීය විවේකය (මිනිත්තු ${brkMatch[1]})`;
  }

  // Calisthenics Stage N: ...
  const calStageMatch = trimmed.match(/^Calisthenics Stage (\d+):\s*(.+)$/i);
  if (calStageMatch) {
    const stNum = Number(calStageMatch[1]);
    const stMeta = STAGE_LABEL_SI[stNum];
    return stMeta
      ? `ශරීර බර පුහුණුව · අදියර ${stNum}: ${stMeta.short}`
      : `ශරීර බර පුහුණුව · අදියර ${stNum}`;
  }

  // Rapid Theory Sweep: <Unit>
  const rapidMatch = trimmed.match(/^Rapid Theory Sweep:\s*(.+)$/i);
  if (rapidMatch) {
    const unitSi = translateUnitTitle(opts.unitId || rapidMatch[1], 'si', rapidMatch[1]);
    return `සිද්ධාන්ත පුනරීක්ෂණය: ${unitSi}`;
  }

  // Exam Prep Theory (60%): <Unit>
  const examTheoryMatch = trimmed.match(/^Exam Prep Theory \((\d+)%\):\s*(.+)$/i);
  if (examTheoryMatch) {
    const unitSi = translateUnitTitle(opts.unitId || examTheoryMatch[2], 'si', examTheoryMatch[2]);
    return `විභාග සිද්ධාන්ත (${examTheoryMatch[1]}%): ${unitSi}`;
  }

  // Applied Maths Theory (Maths 30–Maths 44, 65%): <Unit> + N more
  const appliedTheoryMatch = trimmed.match(
    /^Applied Maths Theory \((?:Maths\s*(\d+)[–-]Maths\s*(\d+),\s*)?(\d+)%\):\s*(.+?)(?:\s*\+\s*(\d+)\s*more)?$/i
  );
  if (appliedTheoryMatch) {
    const pct = appliedTheoryMatch[3];
    const firstUnitSi = translateUnitTitle(
      opts.unitId || appliedTheoryMatch[4],
      'si',
      appliedTheoryMatch[4]
    );
    const more = appliedTheoryMatch[5] ? ` + තව ${appliedTheoryMatch[5]} ක්` : '';
    const rangeTxt =
      appliedTheoryMatch[1] && appliedTheoryMatch[2]
        ? `ඒකක ${appliedTheoryMatch[1]}–${appliedTheoryMatch[2]}, `
        : '';
    return `ව්‍යවහාරික ගණිතය සිද්ධාන්ත (${rangeTxt}${pct}%): ${firstUnitSi}${more}`;
  }

  // Timed <Subj> [Full] Past Paper (YYYY)
  const timedPaperMatch = trimmed.match(
    /^Timed\s+(Combined Maths|Physics|Chemistry)\s+(Full\s+)?Past Paper(?:\s*\((\d{4})\))?$/i
  );
  if (timedPaperMatch) {
    const subjLower = timedPaperMatch[1].toLowerCase();
    const subjSi =
      subjLower === 'physics'
        ? 'භෞතික විද්‍යාව'
        : subjLower === 'chemistry'
          ? 'රසායන විද්‍යාව'
          : 'සංයුක්ත ගණිතය';
    const fullWord = timedPaperMatch[2] ? 'සම්පූර්ණ ' : '';
    const yr = timedPaperMatch[3] ? ` (${timedPaperMatch[3]})` : '';
    return `කාලගණන ${subjSi} ${fullWord}පසුගිය ප්‍රශ්න පත්‍රය${yr}`;
  }

  // Applied Maths Past Paper #N (XX% A/L Depth | Term-Test)
  const appPaperMatch = trimmed.match(
    /^Applied Maths Past Paper #(\d+)\s*\((\d+)%\s*(A\/L Depth|Term-Test(?:\s*Depth)?)\)$/i
  );
  if (appPaperMatch) {
    const kind = /term/i.test(appPaperMatch[3]) ? 'වාර විභාග මට්ටම' : 'උසස් පෙළ මට්ටම';
    return `ව්‍යවහාරික ගණිතය පසුගිය ප්‍රශ්න පත්‍රය #${appPaperMatch[1]} (${appPaperMatch[2]}% ${kind})`;
  }

  // Combined Maths Exam Paper #N (XX% Term-Test Depth | A/L Depth)
  const cmPaperMatch = trimmed.match(
    /^(Combined Maths|Pure Maths|Applied Maths|Physics|Chemistry)\s+Exam Paper #(\d+)\s*\((\d+)%\s*(A\/L Depth|Term-Test(?:\s*Depth)?)\)$/i
  );
  if (cmPaperMatch) {
    const subj = cmPaperMatch[1].toLowerCase();
    const subjSi = subj.includes('pure')
      ? 'ශුද්ධ ගණිතය'
      : subj.includes('applied')
        ? 'ව්‍යවහාරික ගණිතය'
        : subj.includes('physics')
          ? 'භෞතික විද්‍යාව'
          : subj.includes('chem')
            ? 'රසායන විද්‍යාව'
            : 'සංයුක්ත ගණිතය';
    const kind = /term/i.test(cmPaperMatch[4]) ? 'වාර විභාග මට්ටම' : 'උසස් පෙළ මට්ටම';
    return `${subjSi} විභාග ප්‍රශ්න පත්‍රය #${cmPaperMatch[2]} (${cmPaperMatch[3]}% ${kind})`;
  }

  // Physics Essay Paper (<Unit>)
  const phyEssayMatch = trimmed.match(/^Physics Essay Paper\s*\((.+)\)$/i);
  if (phyEssayMatch) {
    const unitSi = translateUnitTitle(opts.unitId || phyEssayMatch[1], 'si', phyEssayMatch[1]);
    return `භෞතික විද්‍යාව රචනා ප්‍රශ්න පත්‍රය (${unitSi})`;
  }

  // Physics Paper: <Topic>
  const phyPaperMatch = trimmed.match(/^Physics Paper:\s*(.+)$/i);
  if (phyPaperMatch) {
    const topicSi = translateUnitTitle(opts.unitId || phyPaperMatch[1], 'si', phyPaperMatch[1]);
    return `භෞතික විද්‍යා ප්‍රශ්න පත්‍රය: ${topicSi}`;
  }

  // Maths Drill / Chem Drill / Spaced Recall
  const drillMatch = trimmed.match(/^(Maths Drill|Chem Drill|Physics Drill|Spaced Recall):\s*(.+)$/i);
  if (drillMatch) {
    const prefix = drillMatch[1].toLowerCase();
    const prefixSi = prefix.startsWith('maths')
      ? 'ගණිත අභ්‍යාසය'
      : prefix.startsWith('chem')
        ? 'රසායන විද්‍යා අභ්‍යාසය'
        : prefix.startsWith('physics')
          ? 'භෞතික විද්‍යා අභ්‍යාසය'
          : 'සක්‍රීය මතක පුහුණුව';
    const topicSi = translateUnitTitle('', 'si', drillMatch[2]);
    return `${prefixSi}: ${topicSi}`;
  }

  // Generic: "<Subject> Study Block" / "<Subject> Past Paper #N" / "<Subject> Paper"
  const genericPaperMatch = trimmed.match(/^(.+?)\s+Past Paper\s*(#\d+)?(?:\s*\((\d{4})\))?$/i);
  if (genericPaperMatch) {
    const num = genericPaperMatch[2] ? ` ${genericPaperMatch[2]}` : '';
    const yr = genericPaperMatch[3] ? ` (${genericPaperMatch[3]})` : '';
    return `${genericPaperMatch[1]} පසුගිය ප්‍රශ්න පත්‍රය${num}${yr}`;
  }

  return trimmed;
}
