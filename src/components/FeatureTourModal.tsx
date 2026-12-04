import React, { useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileText,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useI18n } from '../hooks/useI18n.ts';
import type { AnimationLevel } from '../types.ts';

interface FeatureTourModalProps {
  animations?: AnimationLevel;
  onComplete: () => void;
  onNavigateTab?: (tab: 'planner' | 'syllabus' | 'progress' | 'tools') => void;
}

interface TourStep {
  title: string;
  subtitle: string;
  body: string;
  highlights: string[];
  tabTarget: 'planner' | 'syllabus' | 'progress' | 'tools';
  icon: React.ComponentType<{ className?: string }>;
}

const TOUR_STEPS_EN: TourStep[] = [
  {
    title: 'Dynamic Planner & Study Guard',
    subtitle: 'Adaptive blocks around your fixed classes & sleep target',
    body: 'Start or drag study blocks freely. Focus, Intensity (Light / Standard / Hardcore), and Break lengths pack around immutable sessions without pushing past your sleep cutoff.',
    highlights: [
      'Click Break or Re-pack Day anytime to rebalance remaining hours cleanly',
      'Active timers dock neatly so you keep momentum across tabs',
      'End Day and Morning Rollover prevent backlog pileups',
    ],
    tabTarget: 'planner',
    icon: CalendarClock,
  },
  {
    title: 'Syllabus, Paper Hub & Weak-Topic Ranking',
    subtitle: 'Track theory mastery alongside your local past-paper archive',
    body: 'Track unit completion and 1970–2026 marks in Syllabus & Progress, or upload past papers in Paper Hub inside Tools for fullscreen PDF + OMR timer review on your main schedule.',
    highlights: [
      '1970–2014 archive and 2015–2026 classic past papers supported across Syllabus and Progress',
      'Weak-topic rank multiplies topic frequency × marks lost with clear math',
      '1-click export of missed questions to Flashcards & Mistake Notebook',
    ],
    tabTarget: 'syllabus',
    icon: FileText,
  },
  {
    title: 'Modular Study Tools Suite',
    subtitle: 'Sleep guard, synthesized audio, formulas, practice, OMR & P2P rooms',
    body: 'Enable only the tools you want via Tools. Active tools show green indicators that turn into red Stop buttons on hover.',
    highlights: [
      'Formula Sheet & Lab: equations, symbolic solver, units & 1-page reference',
      'Practice Lab & Mock Exams: generated drills, OMR MCQ sheet & mistake twins',
      'Study Rooms: live P2P co-study, single-host timer sync & music stream search',
    ],
    tabTarget: 'tools',
    icon: Wrench,
  },
  {
    title: 'Explainable Cognitive & Audit Signals',
    subtitle: 'Transparent estimates, spaced retention & signed logs',
    body: 'Every focus percentage clearly labels whether it is estimated from your chronotype or live webcam tracking. Small samples shrink toward 1.00× until calibrated.',
    highlights: [
      'Shortcut: click Search or press Command/Control+K for quick navigation',
      'Settings stores your Display Profile, Language, Themes & Event Log',
      'Local-first JSON backup keeps your workspace portable across devices',
    ],
    tabTarget: 'progress',
    icon: Cpu,
  },
];

const TOUR_STEPS_SI: TourStep[] = [
  {
    title: 'ගතික සැලසුම්කරු සහ අධ්‍යයන ආරක්ෂණය',
    subtitle: 'ස්ථාවර පන්ති සහ නින්දේ වේලාව වටා සැලසුම් කෙරේ',
    body: 'අධ්‍යයන සැසි නිදහසේ අරඹන්න හෝ අදින්න. අවධානය, තීව්‍රතාව සහ විවේක කාලයන් නින්දට පෙර සීමාව නොඉක්මවා සැලසුම් කෙරේ.',
    highlights: [
      'ඉතිරි පැය ගණන නැවත සැලසුම් කිරීමට ඕනෑම විටෙක යළි සකසන්න ඔබන්න',
      'පිටු මාරු කළද සක්‍රීය කාල ගණක දිගටම ක්‍රියාත්මකව පවතී',
      'දිනය අවසන් කිරීම සහ හෙටට ගෙන යාම මඟින් කාර්යයන් ගොඩගැසීම වළක්වයි',
    ],
    tabTarget: 'planner',
    icon: CalendarClock,
  },
  {
    title: 'විෂය නිර්දේශය හා 1970–2026 ප්‍රශ්න පත්‍ර',
    subtitle: 'සිද්ධාන්ත ප්‍රගතිය සහ ප්‍රශ්න පත්‍ර ලකුණු එක්ව ලුහුබඳින්න',
    body: 'විෂය නිර්දේශය සහ ප්‍රගතිය තුළ 1970–2026 ලකුණු වාර්තා කරන්න, නැතහොත් ප්‍රශ්න පත්‍ර මධ්‍යස්ථානය තුළ පූර්ණ තිර පිළිතුරු පත්‍රය සමඟ ප්‍රධාන කාල සැලසුමේ ක්‍රියාත්මක කරන්න.',
    highlights: [
      '1970–2014 ලේඛනාගාරය සහ 2015–2026 සම්භාව්‍ය ප්‍රශ්න පත්‍ර සියල්ලට සහාය දක්වයි',
      'දුර්වල මාතෘකා ශ්‍රේණිගත කිරීම මඟින් අහිමි වූ ලකුණු පැහැදිලිව පෙන්වයි',
      'වැරදුණු ප්‍රශ්න ක්ෂණිකව මතක කාඩ්පත් සහ වැරදි පොතට එක් කළ හැක',
    ],
    tabTarget: 'syllabus',
    icon: FileText,
  },
  {
    title: 'අධ්‍යයන මෙවලම් පද්ධතිය',
    subtitle: 'නිදිමත හඳුනාගැනීම, ශබ්ද මිශ්‍රකය, සූත්‍ර, බහුවරණ හා අධ්‍යයන කාමර',
    body: 'මෙවලම් පිටුවෙන් ඔබට අවශ්‍ය මෙවලම් පමණක් සක්‍රීය කරන්න. සක්‍රීය කොළ තිත මත මූසිකය රැඳවූ විට රතු නැවතුම් තිතක් බවට පත්වේ.',
    highlights: [
      'සූත්‍ර පත්‍රිකාව: සමීකරණ විසඳුම, ඒකක පරිවර්තනය හා මුද්‍රණ පත්‍රිකා',
      'පුහුණු විද්‍යාගාරය: අභ්‍යාස, බහුවරණ පත්‍රය හා අනුකරණ විභාග',
      'අධ්‍යයන කාමර: මිතුරන් සමඟ සජීවී කාල සමමුහුර්තනය හා සංගීත සෙවුම',
    ],
    tabTarget: 'tools',
    icon: Wrench,
  },
  {
    title: 'විශ්ලේෂණ හා ආරක්ෂිත වාර්තා',
    subtitle: 'පැහැදිලි අවධාන ඇගයීම්, මතක ප්‍රතිසාධනය සහ උපස්ථ',
    body: 'සෑම අවධාන ප්‍රතිශතයක්ම කැමරා නිරීක්ෂණයෙන් හෝ දෛනික රටාවෙන් ලබාගත් බව පැහැදිලිව සඳහන් කරයි.',
    highlights: [
      'ඉක්මන් ප්‍රවේශය: සෙවුම් කවුළුව මඟින් ඕනෑම මෙවලමක් ක්ෂණිකව විවෘත කරන්න',
      'සැකසුම් තුළ භාෂාව, තේමා, පසුබිම් සහ ක්‍රියාකාරී සටහන් අඩංගු වේ',
      'දේශීය උපස්ථ ගොනු මඟින් ඔබගේ දත්ත ආරක්ෂිතව සුරැකේ',
    ],
    tabTarget: 'progress',
    icon: Cpu,
  },
];

export const FeatureTourModal: React.FC<FeatureTourModalProps> = ({
  animations = 'smooth',
  onComplete,
  onNavigateTab,
}) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const steps = isSi ? TOUR_STEPS_SI : TOUR_STEPS_EN;
  const [stepIdx, setStepIdx] = useState(0);
  const step = steps[stepIdx];
  const Icon = step.icon;
  const isReduced = animations === 'reduced';

  const goToStep = (next: number) => {
    setStepIdx(next);
    const target = steps[next]?.tabTarget;
    if (target && onNavigateTab) {
      onNavigateTab(target);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feature-tour-title"
    >
      <motion.div
        initial={isReduced ? false : { opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={isReduced ? undefined : { opacity: 0, scale: 0.97, y: 6 }}
        transition={{ duration: isReduced ? 0.01 : 0.18 }}
        className="glass-overlay w-full max-w-lg rounded-2xl p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] accent-text">
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wider accent-text">
                <Sparkles className="h-3 w-3 shrink-0" />
                <span>
                  {isSi
                    ? `ඉක්මන් මාර්ගෝපදේශය · පියවර ${stepIdx + 1} / ${steps.length}`
                    : `Quick Tour · Step ${stepIdx + 1} of ${steps.length}`}
                </span>
              </div>
              <h2
                id="feature-tour-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                {step.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onComplete}
            aria-label={t('common.skip')}
            className="glass-subtle rounded-lg p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs font-medium text-slate-600 dark:text-slate-300">
          {step.subtitle}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
          {step.body}
        </p>

        <ul className="mt-4 space-y-2">
          {step.highlights.map((item) => (
            <li
              key={item}
              className="glass-subtle flex items-start gap-2 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
            >
              <CheckCircle2 className="accent-text mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0">{item}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/60 pt-4 dark:border-white/10">
          <div className="flex items-center gap-1.5">
            {steps.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                aria-label={isSi ? `පියවර ${idx + 1} වෙත යන්න` : `Go to step ${idx + 1}`}
                onClick={() => goToStep(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIdx
                    ? 'w-6 bg-[var(--accent-primary)]'
                    : 'w-2 bg-slate-300 dark:bg-white/20'
                }`}
              />
            ))}
          </div>

          <div className="row-wrap">
            <button
              type="button"
              onClick={onComplete}
              className="glass-subtle rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:brightness-110 dark:text-slate-300 whitespace-nowrap"
            >
              {t('common.skip')}
            </button>
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => goToStep(stepIdx - 1)}
                className="glass-subtle inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                {t('common.back')}
              </button>
            )}
            {stepIdx < steps.length - 1 ? (
              <button
                type="button"
                onClick={() => goToStep(stepIdx + 1)}
                className="accent-btn inline-flex items-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap"
              >
                {t('common.next')}
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onComplete}
                className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5" />
                {isSi ? 'මාර්ගෝපදේශය අවසන් කරන්න' : 'Finish Tour'}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};

