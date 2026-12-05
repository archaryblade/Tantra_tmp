import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, GraduationCap, X } from 'lucide-react';
import { motion } from 'motion/react';
import type {
  AcademicProfile,
  AlStreamId,
  CustomSubjectItem,
  EducationLevelId,
  MathsPartFilter,
  RoutineBlueprint,
  SyllabusEditionChoice,
} from '../types.ts';
import { getSyllabusEditionInfo } from '../lib/builtinSyllabus.ts';
import {
  BUILTIN_AL_SUBJECT_IDS,
  SUBJECT_PRESETS_BY_TRACK,
  createDefaultBlueprint,
  normalizeSubjectId,
} from '../lib/studyEngine.ts';
import type { SetupImportBundle } from '../lib/storageApi.ts';
import { clamp } from '../lib/math.ts';
import { useI18n } from '../hooks/useI18n.ts';
import {
  defaultStreamLabel,
  getPresetsKey,
} from './setup/setupConstants.ts';
import { SetupImportPanel } from './setup/SetupImportPanel.tsx';
import { SetupStepTrack } from './setup/SetupStepTrack.tsx';
import { SetupStepClasses } from './setup/SetupStepClasses.tsx';
import { SetupStepHobbies } from './setup/SetupStepHobbies.tsx';
import { SetupStepTraining } from './setup/SetupStepTraining.tsx';

interface AcademicSetupModalProps {
  initialProfile?: AcademicProfile;
  initialBlueprint?: RoutineBlueprint;
  initialSleepCutoffMin: number;
  initialAutosaveEnabled?: boolean;
  canClose: boolean;
  hasCustomPlan?: boolean;
  hasCustomSyllabus?: boolean;
  onImportFiles?: (bundle: SetupImportBundle, finishSetup: boolean) => Promise<void> | void;
  onSave: (
    profile: AcademicProfile,
    sleepCutoffMin: number,
    blueprint: RoutineBlueprint,
    autosaveEnabled: boolean
  ) => void;
  onClose: () => void;
}

export const AcademicSetupModal: React.FC<AcademicSetupModalProps> = ({
  initialProfile,
  initialBlueprint,
  initialSleepCutoffMin,
  initialAutosaveEnabled,
  canClose,
  hasCustomPlan,
  hasCustomSyllabus,
  onImportFiles,
  onSave,
  onClose,
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const initLevel: EducationLevelId = initialProfile?.educationLevel || 'al';
  const initStream: AlStreamId = initialProfile?.streamId || 'physical_science';

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [level, setLevel] = useState<EducationLevelId>(initLevel);
  const [streamId, setStreamId] = useState<AlStreamId>(initStream);
  const [streamOrProgram, setStreamOrProgram] = useState<string>(
    initialProfile?.streamOrProgram || defaultStreamLabel(initLevel, initStream)
  );
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(() => {
    const raw = initialProfile?.subjects;
    if (Array.isArray(raw) && raw.length > 0) {
      const normalized = Array.from(new Set(raw.map((s) => normalizeSubjectId(s)).filter(Boolean)));
      return normalized.length === 1 && normalized[0] === 'maths' && !initialProfile?.streamId
        ? ['maths', 'physics', 'chemistry']
        : normalized;
    }
    return ['maths', 'physics', 'chemistry'];
  });
  const [customSubjects, setCustomSubjects] = useState<CustomSubjectItem[]>(
    () => initialProfile?.customSubjects || []
  );
  const [mathsPart, setMathsPart] = useState<MathsPartFilter>(
    initialProfile?.mathsPart || 'all'
  );
  const [sleepMin, setSleepMin] = useState<number>(
    clamp(initialSleepCutoffMin || 1380, 1200, 1680)
  );
  const [autosaveEnabled, setAutosaveEnabled] = useState<boolean>(
    initialAutosaveEnabled !== false
  );
  const [syllabusChoice, setSyllabusChoice] = useState<SyllabusEditionChoice>(
    () => initialProfile?.syllabusChoice ?? 'latest'
  );

  const [blueprint, setBlueprint] = useState<RoutineBlueprint>(() => {
    if (initialBlueprint) {
      return structuredClone(initialBlueprint);
    }
    return createDefaultBlueprint({
      level: initLevel,
      streamId: initStream,
      subjects: initialProfile?.subjects,
      customSubjects: initialProfile?.customSubjects,
    });
  });

  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && canClose) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canClose, onClose]);

  const trackPresets = useMemo(
    () => SUBJECT_PRESETS_BY_TRACK[getPresetsKey(level, streamId)] || SUBJECT_PRESETS_BY_TRACK.custom,
    [level, streamId]
  );

  const allSubjectChoices = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; name: string; isCustom: boolean; optional?: boolean }> = [];
    for (const p of trackPresets) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        list.push({ id: p.id, name: p.name, isCustom: false, optional: p.optional });
      }
    }
    for (const c of customSubjects) {
      const normId = normalizeSubjectId(c.id);
      if (!seen.has(normId)) {
        seen.add(normId);
        list.push({ id: normId, name: c.name, isCustom: !BUILTIN_AL_SUBJECT_IDS.has(normId) });
      }
    }
    for (const s of selectedSubjects) {
      const normId = normalizeSubjectId(s);
      if (!seen.has(normId)) {
        seen.add(normId);
        list.push({ id: normId, name: s, isCustom: !BUILTIN_AL_SUBJECT_IDS.has(normId) });
      }
    }
    return list;
  }, [trackPresets, customSubjects, selectedSubjects]);

  const handleSelectLevel = (nextLevel: EducationLevelId) => {
    setNotice(null);
    setLevel(nextLevel);
    const nextStream: AlStreamId = nextLevel === 'al' ? streamId : 'custom';
    const nextPresets = SUBJECT_PRESETS_BY_TRACK[getPresetsKey(nextLevel, nextStream)] || SUBJECT_PRESETS_BY_TRACK.custom;
    const corePresets = nextPresets.filter((x) => !x.optional);
    setSelectedSubjects((corePresets.length > 0 ? corePresets : nextPresets.slice(0, 3)).map((x) => x.id));
    setStreamOrProgram(defaultStreamLabel(nextLevel, nextStream));
    const defaults = createDefaultBlueprint({ level: nextLevel, streamId: nextStream });
    setBlueprint((prev) => ({
      ...prev,
      goalTitle: defaults.goalTitle,
      paperGoal: defaults.paperGoal,
      hasSchool: nextLevel === 'ol' || nextLevel === 'al',
      schoolLabel: defaults.schoolLabel,
      wakeUpClassMin: defaults.wakeUpClassMin,
    }));
  };

  const handleSelectAlStream = (nextStream: AlStreamId) => {
    setNotice(null);
    setStreamId(nextStream);
    const nextPresets =
      SUBJECT_PRESETS_BY_TRACK[getPresetsKey('al', nextStream)] ||
      SUBJECT_PRESETS_BY_TRACK.al_physical_science;
    const corePresets = nextPresets.filter((x) => !x.optional);
    setSelectedSubjects((corePresets.length > 0 ? corePresets : nextPresets.slice(0, 3)).map((x) => x.id));
    setStreamOrProgram(defaultStreamLabel('al', nextStream));
  };

  const toggleSubject = (id: string) => {
    setNotice(null);
    setSelectedSubjects((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) {
          setNotice(
            isSi
              ? 'අවම වශයෙන් එක් සක්‍රීය විෂයයක් හෝ ඉලක්ක මාතෘකාවක් තබා ගන්න.'
              : 'Keep at least one active subject or goal topic.'
          );
          return prev;
        }
        return prev.filter((x) => x !== id);
      }
      return [...prev, id];
    });
  };

  const handleAddCustomSubject = (clean: string) => {
    setNotice(null);
    const existing = allSubjectChoices.find(
      (c) => c.id.toLowerCase() === clean.toLowerCase() || c.name.toLowerCase() === clean.toLowerCase()
    );
    if (existing) {
      if (!selectedSubjects.includes(existing.id)) {
        setSelectedSubjects((prev) => [...prev, existing.id]);
      }
    } else {
      const id = clean;
      setCustomSubjects((prev) => [...prev, { id, name: clean }]);
      setSelectedSubjects((prev) => [...prev, id]);
    }
  };

  const handleComplete = () => {
    const finalSubjects = selectedSubjects.length > 0 ? selectedSubjects : ['Deep Work'];
    const mergedCustom = [...customSubjects];
    for (const s of finalSubjects) {
      const norm = normalizeSubjectId(s);
      if (
        !BUILTIN_AL_SUBJECT_IDS.has(norm) &&
        !mergedCustom.some((c) => normalizeSubjectId(c.id) === norm)
      ) {
        mergedCustom.push({ id: norm, name: s });
      }
    }

    const editionInfo = getSyllabusEditionInfo(syllabusChoice);
    onSave(
      {
        setupCompleted: true,
        educationLevel: level,
        streamId: level === 'al' ? streamId : undefined,
        streamOrProgram: streamOrProgram.trim() || defaultStreamLabel(level, streamId, lang),
        mathsPart: level === 'al' && finalSubjects.includes('maths') ? mathsPart : 'all',
        subjects: finalSubjects,
        customSubjects: mergedCustom.length > 0 ? mergedCustom : undefined,
        ...(level === 'al'
          ? {
              syllabusChoice,
              syllabusAppliedVersion: editionInfo.version,
            }
          : {}),
        updatedAt: Date.now(),
      },
      sleepMin,
      blueprint,
      autosaveEnabled
    );
  };

  const isSchoolLevel = level === 'ol' || level === 'al';
  const stepMeta: Array<{ num: 1 | 2 | 3 | 4; label: string }> = [
    { num: 1, label: isSi ? 'විෂය ධාරාව හා විෂයයන්' : 'Track & Subjects' },
    {
      num: 2,
      label: isSi
        ? isSchoolLevel ? 'පාසල හා පන්ති' : 'සතිපතා පන්ති'
        : isSchoolLevel ? 'School & Classes' : 'Weekly Classes',
    },
    { num: 3, label: isSi ? 'නිදහස් කාලය හා විනෝදාංශ' : 'Free Time & Hobbies' },
    { num: 4, label: isSi ? 'පුහුණුව හා සාරාංශය' : 'Body & Auto-Adapt' },
  ];

  const stepHeading =
    step === 1
      ? isSi ? 'ඔබේ අධ්‍යයන ධාරාව, විෂයයන් සහ දෛනික කාල රාමුව සකසන්න' : 'Design Your Study Track, Subjects & Daily Window'
      : step === 2
        ? isSchoolLevel
          ? isSi ? 'පාසල් වේලාවන් සහ සතිපතා පන්ති' : 'School Hours & Recurring Weekly Classes'
          : isSi ? 'දේශන, විද්‍යාගාර හා සතිපතා පන්ති' : 'Lectures, Labs & Recurring Weekly Classes'
        : step === 3
          ? isSi ? 'සුරැකි නිදහස් වේලාවන් හා විනෝදාංශ' : 'Protected Free Times & Personal Hobbies'
          : isSi ? 'ශරීර පුහුණුව, ස්වයං-අනුගත හා සැලසුම් සාරාංශය' : 'Body Training, Auto-Adapt & Plan Summary';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={isSi ? 'පෞද්ගලික කාලසටහන් හා සැලසුම් නිර්මාපකය' : 'Personal Routine & Plan Designer'}
    >
      <motion.div
        data-testid="academic-setup-modal"
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="glass-overlay flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl shadow-2xl"
      >
        {/* Header */}
        <div className="border-b border-slate-200/60 px-6 py-4 dark:border-white/10">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="accent-text flex items-center gap-2 text-xs font-semibold">
                <GraduationCap className="h-4 w-4" />
                <span>
                  {isSi
                    ? `පෞද්ගලික දිනචරියා හා සැලසුම් නිර්මාපකය · පියවර ${step} / 4`
                    : `Personal Routine & Study Plan Designer · Step ${step} of 4`}
                </span>
              </div>
              <h2 className="font-display mt-1 text-lg font-bold text-slate-900 dark:text-white">
                {stepHeading}
              </h2>
              <p className="muted-xs mt-0.5">
                {isSi
                  ? 'ඔබේ ජීවන රටාවට ගැළපෙන පරිදි පාසල්/පන්ති වේලා, නිදහස් කාලය, විනෝදාංශ, ව්‍යායාම හා ස්වයං-අනුගත වේගය සකසන්න.'
                  : 'Tailor school/class anchors, free time, hobbies, workouts, and auto-adaptive pacing to fit your life.'}
              </p>
            </div>
            {canClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label={isSi ? 'සැකසුම වසන්න' : 'Close setup'}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/50 dark:text-slate-400 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Clickable 4-Step Tabs */}
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {stepMeta.map((s) => (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                className={`rounded-lg px-2 py-1.5 text-left text-[11px] font-medium transition-colors whitespace-nowrap truncate ${
                  step === s.num
                    ? 'accent-btn'
                    : s.num < step
                      ? 'glass-subtle text-emerald-600 dark:text-emerald-400'
                      : 'glass-subtle text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <span className="font-mono mr-1.5">{s.num}.</span>
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {notice && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="font-semibold underline shrink-0"
              >
                {isSi ? 'ඉවත් කරන්න' : 'Dismiss'}
              </button>
            </div>
          )}

          {step === 1 && (
            <SetupStepTrack
              importSlot={
                onImportFiles ? (
                  <SetupImportPanel
                    hasCustomPlan={hasCustomPlan}
                    hasCustomSyllabus={hasCustomSyllabus}
                    onImportFiles={onImportFiles}
                    onLoadedIntoSteps={(imported) => {
                      if (imported.profile) {
                        if (imported.profile.educationLevel) setLevel(imported.profile.educationLevel);
                        if (imported.profile.streamId) setStreamId(imported.profile.streamId);
                        if (imported.profile.streamOrProgram) {
                          setStreamOrProgram(imported.profile.streamOrProgram);
                        }
                        if (Array.isArray(imported.profile.subjects) && imported.profile.subjects.length > 0) {
                          setSelectedSubjects(
                            Array.from(
                              new Set(imported.profile.subjects.map((s) => normalizeSubjectId(s)).filter(Boolean))
                            )
                          );
                        }
                        if (Array.isArray(imported.profile.customSubjects)) {
                          setCustomSubjects(imported.profile.customSubjects);
                        }
                        if (imported.profile.mathsPart) setMathsPart(imported.profile.mathsPart);
                        if (imported.profile.syllabusChoice) {
                          setSyllabusChoice(imported.profile.syllabusChoice);
                        }
                      }
                      if (typeof imported.sleepCutoffMin === 'number') {
                        setSleepMin(imported.sleepCutoffMin);
                      }
                      if (typeof imported.autosaveEnabled === 'boolean') {
                        setAutosaveEnabled(imported.autosaveEnabled);
                      }
                      if (imported.blueprint) {
                        setBlueprint(structuredClone(imported.blueprint));
                      }
                      setNotice(
                        isSi
                          ? 'තෝරාගත් ගොනු සාර්ථකව ආයාත කළා. පහත සැකසුම් පරීක්ෂා කර ඉදිරියට යන්න.'
                          : 'Imported files into workspace. Review your track settings below or continue to Step 2.'
                      );
                    }}
                  />
                ) : undefined
              }
              level={level}
              streamId={streamId}
              streamOrProgram={streamOrProgram}
              selectedSubjects={selectedSubjects}
              allSubjectChoices={allSubjectChoices}
              mathsPart={mathsPart}
              sleepMin={sleepMin}
              autosaveEnabled={autosaveEnabled}
              blueprint={blueprint}
              syllabusChoice={syllabusChoice}
              hasCustomSyllabus={hasCustomSyllabus}
              onSelectLevel={handleSelectLevel}
              onSelectAlStream={handleSelectAlStream}
              onChangeStreamOrProgram={setStreamOrProgram}
              onToggleSubject={toggleSubject}
              onAddCustomSubject={handleAddCustomSubject}
              onChangeMathsPart={setMathsPart}
              onChangeSleepMin={setSleepMin}
              onChangeAutosaveEnabled={setAutosaveEnabled}
              onChangeSyllabusChoice={setSyllabusChoice}
              onUpdateBlueprint={setBlueprint}
            />
          )}

          {step === 2 && (
            <SetupStepClasses
              isSchoolLevel={isSchoolLevel}
              blueprint={blueprint}
              selectedSubjects={selectedSubjects}
              allSubjectChoices={allSubjectChoices}
              onUpdateBlueprint={setBlueprint}
            />
          )}

          {step === 3 && (
            <SetupStepHobbies blueprint={blueprint} onUpdateBlueprint={setBlueprint} />
          )}

          {step === 4 && (
            <SetupStepTraining
              level={level}
              streamId={streamId}
              streamOrProgram={streamOrProgram}
              selectedSubjects={selectedSubjects}
              sleepMin={sleepMin}
              autosaveEnabled={autosaveEnabled}
              blueprint={blueprint}
              onChangeAutosaveEnabled={setAutosaveEnabled}
              onUpdateBlueprint={setBlueprint}
            />
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/60 px-6 py-4 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1))}
                className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {isSi ? 'ආපසු' : 'Back'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleComplete}
                className="glass-subtle rounded-lg px-3.5 py-2 text-xs font-medium text-slate-600 hover:brightness-110 dark:text-slate-300 whitespace-nowrap"
              >
                {autosaveEnabled
                  ? isSi ? 'දැනට පවතින සැලසුම ඉක්මනින් සුරකින්න' : 'Quick Save Current Plan'
                  : isSi ? 'මෙම සැසියට පමණක් යොදන්න' : 'Apply Without Saving'}
              </button>
            )}
            {canClose && !initialProfile?.setupCompleted && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-200/50 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100 whitespace-nowrap"
              >
                {isSi ? 'පසුව සකසන්න (ගවේෂණය කරන්න)' : 'Skip for now'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : 4))}
                className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {isSi ? `${stepMeta[step]?.label || 'ඊළඟ'} වෙත යන්න` : `Continue to ${stepMeta[step]?.label || 'Next'}`}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleComplete}
                className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <Check className="h-3.5 w-3.5" />
                {autosaveEnabled
                  ? isSi ? 'සුරැක සැලසුම සාදන්න' : 'Save & Generate Plan'
                  : isSi ? 'සැලසුම සාදන්න (ස්වයං-සුරැකුම අක්‍රීයයි)' : 'Generate Plan (No Autosave)'}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
