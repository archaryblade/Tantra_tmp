import type {
  AlStreamId,
  BodyTrainingStyle,
  EducationLevelId,
  HobbyWindow,
} from '../../types.ts';
import { getDayNameI18n } from '../../lib/i18n.ts';

export const LEVELS: Array<{
  id: EducationLevelId;
  title: string;
  titleSi: string;
  subtitle: string;
  subtitleSi: string;
  tag: string;
  tagSi: string;
}> = [
  {
    id: 'ol',
    title: 'G.C.E. O/L',
    titleSi: 'අ.පො.ස. සාමාන්‍ය පෙළ',
    subtitle: 'Ordinary Level · Grades 10–11 core syllabus & papers',
    subtitleSi: 'සාමාන්‍ය පෙළ · 10–11 ශ්‍රේණි මූලික විෂය නිර්දේශය හා ප්‍රශ්න පත්‍ර',
    tag: 'School + Papers',
    tagSi: 'පාසල + පත්‍ර',
  },
  {
    id: 'al',
    title: 'G.C.E. A/L',
    titleSi: 'අ.පො.ස. උසස් පෙළ',
    subtitle: 'Advanced Level · All streams, custom subjects & full papers',
    subtitleSi: 'උසස් පෙළ · සියලු විෂය ධාරා, අභිරුචි විෂයයන් හා සම්පූර්ණ පත්‍ර',
    tag: 'All Streams',
    tagSi: 'සියලු ධාරා',
  },
  {
    id: 'university',
    title: 'University / College',
    titleSi: 'විශ්වවිද්‍යාල / උසස් අධ්‍යාපන',
    subtitle: 'Lectures, labs, semester exams, assignments & projects',
    subtitleSi: 'දේශන, විද්‍යාගාර, සමාසික විභාග, පැවරුම් හා ව්‍යාපෘති',
    tag: 'Modules + Labs',
    tagSi: 'ඒකක + විද්‍යාගාර',
  },
  {
    id: 'phd',
    title: 'PhD & Research',
    titleSi: 'ආචාර්ය උපාධි හා පර්යේෂණ',
    subtitle: 'Literature review, experiments, manuscripts & defense prep',
    subtitleSi: 'සාහිත්‍ය විමර්ශන, පරීක්ෂණ, නිබන්ධන හා ඉදිරිපත් කිරීම්',
    tag: 'Research Deep Work',
    tagSi: 'ගැඹුරු පර්යේෂණ',
  },
  {
    id: 'custom',
    title: 'Custom / Independent',
    titleSi: 'අභිරුචි / ස්වාධීන අධ්‍යයන',
    subtitle: 'Self-study, certifications, coding bootcamps or personal goals',
    subtitleSi: 'ස්වයං අධ්‍යයන, සහතිකපත්, ක්‍රමලේඛන පුහුණු හා පෞද්ගලික ඉලක්ක',
    tag: 'Any Goal',
    tagSi: 'ඕනෑම ඉලක්කයක්',
  },
];

export const AL_STREAMS: Array<{
  id: AlStreamId;
  title: string;
  titleSi: string;
  subtitle: string;
  subtitleSi: string;
}> = [
  {
    id: 'physical_science',
    title: 'Physical Science (Maths)',
    titleSi: 'භෞතික විද්‍යා (ගණිත) ධාරාව',
    subtitle: 'Combined Maths, Physics & Chemistry (ICT elective)',
    subtitleSi: 'සංයුක්ත ගණිතය, භෞතික විද්‍යාව හා රසායන විද්‍යාව (තොරතුරු තාක්ෂණ විකල්ප)',
  },
  {
    id: 'bio_science',
    title: 'Biological Science',
    titleSi: 'ජීව විද්‍යා ධාරාව',
    subtitle: 'Biology, Chemistry & Physics',
    subtitleSi: 'ජීව විද්‍යාව, රසායන විද්‍යාව හා භෞතික විද්‍යාව',
  },
  {
    id: 'commerce',
    title: 'Commerce Stream',
    titleSi: 'වාණිජ ධාරාව',
    subtitle: 'Accounting, Business Studies & Economics',
    subtitleSi: 'ගිණුම්කරණය, ව්‍යාපාර අධ්‍යයනය හා ආර්ථික විද්‍යාව',
  },
  {
    id: 'technology',
    title: 'Technology Stream',
    titleSi: 'තාක්ෂණවේද ධාරාව',
    subtitle: 'Engineering Tech, Bio-Systems, SFT & ICT',
    subtitleSi: 'ඉංජිනේරු තාක්ෂණය, ජෛව පද්ධති, විද්‍යාව හා තොරතුරු තාක්ෂණය',
  },
  {
    id: 'arts',
    title: 'Arts & Humanities',
    titleSi: 'කලා හා මානව ශාස්ත්‍ර ධාරාව',
    subtitle: 'Economics, Political Science, Logic & Languages',
    subtitleSi: 'ආර්ථික විද්‍යාව, දේශපාලන විද්‍යාව, තර්ක ශාස්ත්‍රය හා භාෂා',
  },
  {
    id: 'custom',
    title: 'Custom A/L Combo',
    titleSi: 'අභිරුචි උසස් පෙළ සංයෝජනය',
    subtitle: 'Mix any 3+ custom subjects or languages',
    subtitleSi: 'ඕනෑම අභිරුචි විෂයයන් 3+ හෝ භාෂා එක් කරන්න',
  },
];

export const SLEEP_OPTION_MINS = [1320, 1350, 1380, 1440, 1500, 1560, 1620, 1680];

export const TRAINING_SI_MAP: Record<BodyTrainingStyle, { label: string; shortLabel: string; desc: string }> = {
  vtaper_calisthenics: {
    label: 'කැලිස්තෙනික්ස් හා ශරීර හැඩගැන්වීම',
    shortLabel: 'ශරීර පුහුණුව',
    desc: 'ආකර්ෂණ, තල්ලු කිරීම්, පේළි හා මූලික ශක්ති ප්‍රගතිය',
  },
  gym_weights: {
    label: 'බර ඉසිලීම හා ශක්ති පුහුණුව',
    shortLabel: 'ශක්ති පුහුණුව',
    desc: 'මූලික බර එසවීම්, මාංශපේශි වර්ධනය හා ප්‍රගතිශීලී පුහුණුව',
  },
  cardio_run: {
    label: 'දිවීම හා හෘද පුහුණුව',
    shortLabel: 'හෘද පුහුණුව',
    desc: 'දරාගැනීමේ දිවීම, වේග පරතර හා ක්‍රියාශීලී පුහුණුව',
  },
  sports_martial: {
    label: 'ක්‍රීඩා හා සටන් කලා',
    shortLabel: 'ක්‍රීඩා',
    desc: 'කණ්ඩායම් පුහුණු, පිහිනුම්, බැඩ්මින්ටන් හෝ කුසලතා අභ්‍යාස',
  },
  mobility_yoga: {
    label: 'නම්‍යශීලීතාව, ඉරියව් හා යෝග',
    shortLabel: 'නම්‍යශීලීතාව',
    desc: 'මේස ඉරියව් ප්‍රතිසාධනය, නම්‍යශීලීතාව හා හුස්ම පාලනය',
  },
  custom: {
    label: 'අභිරුචි ශරීර පුහුණුව',
    shortLabel: 'පුහුණුව',
    desc: 'ඔබගේම අභිරුචි පුහුණු රටාව හා ව්‍යායාම සකසන්න',
  },
  none: {
    label: 'සැලසුම් කළ ව්‍යායාම නොමැත',
    shortLabel: 'විවේකය',
    desc: 'අධ්‍යයනය, පන්ති, විනෝදාංශ හා නිදහස් වේලාව කෙරෙහි අවධානය යොමු කරන්න',
  },
};

export const HOBBY_SI_TITLES: Record<string, string> = {
  Reading: 'කියවීම',
  'Coding / Side Project': 'ක්‍රමලේඛන / ව්‍යාපෘති',
  'Music / Instrument': 'සංගීතය / වාදනය',
  'Art / Sketching': 'චිත්‍ර / රූප ඇඳීම',
  'Gaming / Esports': 'පරිගණක ක්‍රීඩා',
  'Language Learning': 'භාෂා ඉගෙනීම',
  'Journaling & Reflection': 'දිනපොත් හා සටහන්',
  'Photography / Design': 'ඡායාරූපකරණය / නිර්මාණ',
};

export function getWindowLabel(win: HobbyWindow, lang: 'en' | 'si'): string {
  if (lang !== 'si') {
    if (win === 'morning') return 'Morning';
    if (win === 'afternoon') return 'Afternoon';
    if (win === 'evening') return 'Evening';
    return 'Any Time';
  }
  if (win === 'morning') return 'උදෑසන';
  if (win === 'afternoon') return 'සවස';
  if (win === 'evening') return 'රාත්‍රී';
  return 'ඕනෑම වේලාවක';
}

export const DAY_LETTERS_EN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
export const DAY_LETTERS_SI = ['ඉ', 'ස', 'අ', 'බ', 'බ්‍ර', 'සි', 'සෙ'] as const;
export const CLASS_DURATION_OPTIONS: number[] = Array.from({ length: 19 }, (_, i) => 60 + i * 30);

export function minToTimeInput(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function timeInputToMin(val: string, fallback: number): number {
  const [hh, mm] = val.split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return fallback;
  return hh * 60 + mm;
}

export function getPresetsKey(level: EducationLevelId, streamId: AlStreamId): string {
  if (level === 'al') {
    return streamId === 'custom' ? 'al_physical_science' : `al_${streamId}`;
  }
  return level;
}

export function defaultStreamLabel(level: EducationLevelId, streamId: AlStreamId, lang: 'en' | 'si' = 'en'): string {
  if (level === 'ol') return lang === 'si' ? 'අ.පො.ස. සාමාන්‍ය පෙළ' : 'G.C.E. O/L';
  if (level === 'al') {
    const found = AL_STREAMS.find((s) => s.id === streamId);
    if (lang === 'si') return `${found?.titleSi || 'අභිරුචි'} · උසස් පෙළ`;
    return `${found?.title || 'Custom'} · G.C.E. A/L`;
  }
  if (level === 'university') return lang === 'si' ? 'විශ්වවිද්‍යාල / උපාධි' : 'Undergraduate / University';
  if (level === 'phd') return lang === 'si' ? 'ආචාර්ය උපාධි හා පර්යේෂණ' : 'PhD & Research';
  return lang === 'si' ? 'පෞද්ගලික අධ්‍යයන සැලැස්ම' : 'Personal Mastery Plan';
}

export function formatDaysShort(days: number[], lang: 'en' | 'si' = 'en'): string {
  if (days.length === 7) return lang === 'si' ? 'සෑම දිනකම' : 'Every day';
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) {
    return lang === 'si' ? 'සතියේ දින' : 'Weekdays';
  }
  if (days.length === 2 && days.includes(0) && days.includes(6)) {
    return lang === 'si' ? 'සති අන්ත' : 'Weekends';
  }
  return [...days]
    .sort((a, b) => a - b)
    .map((d) => getDayNameI18n(d, lang, true))
    .join(', ');
}

export function formatHoursDuration(min: number, lang: 'en' | 'si' = 'en'): string {
  const hrs = min / 60;
  const u = lang === 'si' ? 'පැ' : 'h';
  return Number.isInteger(hrs) ? `${hrs}${u}` : `${hrs.toFixed(1)}${u}`;
}

export function toggleDayInList(days: number[], dow: number): number[] {
  if (days.includes(dow)) {
    return days.length > 1 ? days.filter((d) => d !== dow) : days;
  }
  return [...days, dow].sort((a, b) => a - b);
}
