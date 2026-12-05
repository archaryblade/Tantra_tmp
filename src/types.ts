export type SubjectKey =
  | 'maths'
  | 'physics'
  | 'chemistry'
  | 'vtaper'
  | 'recall'
  | 'english'
  | 'class'
  | 'buffer'
  | 'hobby'
  | 'free_time';

export type CategoryId =
  | 'maths_theory'
  | 'maths_practice'
  | 'physics_theory'
  | 'physics_practice'
  | 'chem_theory'
  | 'chem_practice'
  | 'special_study'
  | 'vtaper'
  | 'english'
  | 'recall'
  | 'class_session'
  | 'adaptive_buffer'
  | 'walk'
  | 'hobby'
  | 'free_time';

export type IntensityMode = 'light' | 'normal' | 'hard';
export type FocusMode = 'deep_focus' | 'balanced' | 'theory' | 'paper' | 'workout';
export type TrackType = 'class' | 'home';
export type BlockStatus =
  | 'pending'
  | 'running'
  | 'paused'
  | 'completed'
  | 'missed'
  | 'unscheduled';

export interface ScheduleBlock {
  id: string;
  start: number;
  end: number;
  orig: [number, number];
  ideal: number;
  baseIdeal?: number;
  cat: CategoryId;
  unit: string | null;
  stage: number | null;
  pin?: boolean;
  fixed?: boolean;
  custom?: boolean;
  order?: number;
  floorMin?: number;
  status: BlockStatus;
  elapsedSec: number;
  lastStartedAt?: number;
  loggedMin?: number;
  completedAt?: string;
  skippedAt?: number;
  undoneAt?: number;
  expired?: boolean;
  needsTrade?: boolean;
  traded?: boolean;
  reason?: string;
  was?: [number, number];
  brk?: [number, number];
  brkStartAt?: number;
  brkEndAt?: number;
  title: string;
  campaignId?: string;
  complexityPct?: number;
  customSubject?: string;
  blueprintId?: string;
  estimatedMin?: number;
  startedAtMs?: number;
  startLatencyMin?: number;
  paperHubId?: string;
  isPaper?: boolean;
  whyThisTopic?: string;
  whyThisTopicSi?: string;
  runwayPhase?: RunwayPhaseId;
  ifCue?: string;
  ignited2m?: boolean;
  ignitedAtMs?: number;
  ignitionMode?: boolean;
  speedDrillSourceId?: string;
  mistakeIds?: string[];
  paperGate?: {
    skipped?: boolean;
    got?: number;
    total?: number;
    speedRatio?: number;
    mistakeLogged?: boolean;
    rootCause?: MistakeRootCause;
  };
  retrievalCheck?: {
    required?: boolean;
    verified?: boolean;
    prompt?: string;
    response?: string;
    verifiedAt?: number;
    withheldXp?: number;
  };
}

export type RunwayPhaseId = 'learn' | 'practice' | 'simulation' | 'taper';

export interface RunwayWeights {
  learn: number;
  practice: number;
  simulation: number;
  taper: number;
}

export interface RunwayPhaseSlice {
  id: RunwayPhaseId;
  pct: number;
  days: number;
  startDayOffset: number;
  endDayOffset: number;
}

export interface RunwayPlan {
  daysLeft: number;
  targetDate: string | null;
  triageHighYield: boolean;
  theoryBehindPace?: boolean;
  activePhase: RunwayPhaseId;
  weights: RunwayWeights;
  phases: RunwayPhaseSlice[];
  summaryEn: string;
  summarySi: string;
}

export interface TopicRankEntry {
  unitId: string;
  code: string;
  subject: string;
  title: string;
  score: number;
  marksPerHour: number;
  syllabusWeight: number;
  roomToImprove: number;
  hoursNeeded: number;
  currentPct: number | null;
  dueFsrsCount: number;
  mistakeCount: number;
  unresolvedMistakeCount?: number;
  errorDensity?: number;
  isWeak20?: boolean;
  paperWeightMarks?: number;
  examRole?: 'compulsory_core' | 'essay_choice' | 'mixed';
  isPractical?: boolean;
  subjectFloorBoostApplied?: boolean;
  daysSinceStudied: number | null;
  isUntestedOrStale: boolean;
  theoryDone: boolean;
  whyEn: string;
  whySi: string;
}

export interface StrengthTarget {
  id: string;
  title: string;
  metric?: string;
  currentValue: number;
  targetValue: number;
  unit: string;
  targetDate: string;
  updatedAt?: number;
}

export interface StrengthLogEntry {
  id: string;
  targetId: string;
  value: number;
  date: string;
  note?: string;
  ts?: number;
}

export interface SleepNightRecord {
  date: string;
  plannedCutoffMin: number;
  wakeMin: number;
  bedtimeMin: number;
  sleepHours: number;
  overrunMin: number;
  shortNight: boolean;
}

export interface SleepConsistencyStats {
  nightsTracked: number;
  minSleepHours: number;
  avgSleepHours: number | null;
  onTimeNights: number;
  shortNights: number;
  overrunNights: number;
  consistencyPct: number;
  latestNight: SleepNightRecord | null;
  needsRecoveryLoadCut: boolean;
  recoveryCutPct: number;
  consecutiveShortWeekdays: number;
  weekdaySleepGuardActive: boolean;
}

export type FeasibilityStatus = 'on_track' | 'at_risk' | 'unrealistic';

export interface FeasibilityOption {
  action: 'cut_scope_high_yield' | 'move_deadline' | 'add_hours_within_sleep';
  labelEn: string;
  labelSi: string;
  detailEn: string;
  detailSi: string;
  suggestedDate?: string;
  extraDailyMin?: number;
}

export interface FeasibilityReport {
  status: FeasibilityStatus;
  daysLeft: number;
  hoursNeeded: number;
  hoursAvailable: number;
  dailyAvailableAvgHours: number;
  loadRatio: number;
  headroomHoursBeforeSleep: number;
  summaryEn: string;
  summarySi: string;
  options: FeasibilityOption[];
}

export interface SubjectMarkForecast {
  subject: string;
  labelEn: string;
  labelSi: string;
  currentPct: number | null;
  targetPct: number;
  projectedLow: number;
  projectedHigh: number;
  projectedExpected: number;
  gapToTarget: number;
  hoursAvailableToDeadline: number;
  adherencePct: number;
  sleepConsistencyPct: number;
  sampleCount: number;
  confidence: 'sparse' | 'moderate' | 'solid';
  noteEn: string;
  noteSi: string;
}

export type CoachReplanTrigger =
  | 'new_day'
  | 'day_end'
  | 'block_missed'
  | 'deadline_changed'
  | 'mark_logged'
  | 'sleep_overrun'
  | 'weekly_review'
  | 'goal_updated'
  | 'manual';

export interface CoachReplanSnapshot {
  days: Record<string, DayRecord>;
  routineBlueprint?: RoutineBlueprint;
  sleepCutoffMin?: number;
  hardcoreHours?: number;
  minSleepHours?: number;
}

export interface CoachReplanRecord {
  id: string;
  at: number;
  dayKey: string;
  trigger: CoachReplanTrigger;
  reasonEn: string;
  reasonSi: string;
  undone?: boolean;
  prevSnapshot: CoachReplanSnapshot;
}

export interface PaperSectionLog {
  papers: number;
  got: number;
  total: number;
  unitId?: string;
  year?: string;
}

export interface DailyPaperSections {
  mcq: PaperSectionLog;
  structured: PaperSectionLog;
  essay: PaperSectionLog;
}

export interface DailyBodyCheckIn {
  calorieDeficitHit?: boolean;
  proteinGrams?: number;
  weightKg?: number;
  overloadBeatLast?: boolean;
  updatedAt?: number;
}

export interface DayRecord {
  track: TrackType;
  intensity?: IntensityMode;
  focus?: FocusMode;
  cutoff?: number;
  breakMin?: number;
  hardcoreHours?: number;
  extraFullPapers?: number;
  questionsDone?: number;
  paperSections?: DailyPaperSections;
  bodyCheckIn?: DailyBodyCheckIn;
  fitnessLog?: DailyBodyCheckIn;
  notes?: string;
  class?: ScheduleBlock[];
  home?: ScheduleBlock[];
}

export interface UnitMarkYear {
  mg: number;
  mt: number;
  sg: number;
  st: number;
  eg: number;
  et: number;
}

export type MathsPartFilter = 'pure' | 'applied' | 'all';

export interface ExamCampaign {
  id: string;
  subject: 'maths' | 'physics' | 'chemistry' | 'all' | string;
  customSubject?: string;
  part?: MathsPartFilter;
  targetDate: string;
  startDate: string;
  complexityPct: number;
  includeTheory: boolean;
  targetPapers: number;
  createdAt: string;
  unitIds: string[];
}

export type ThemeId =
  | 'matte_slate'
  | 'obsidian'
  | 'nord'
  | 'gruvbox'
  | 'catppuccin'
  | 'dracula'
  | 'tokyo'
  | 'monokai'
  | 'rosepine'
  | 'solarized'
  | 'everforest'
  | 'aurora'
  | 'forest'
  | 'crimson'
  | 'daylight'
  | 'gruvbox_light'
  | 'catppuccin_latte';
export type AccentId =
  | 'blue'
  | 'emerald'
  | 'cyan'
  | 'violet'
  | 'rose'
  | 'amber'
  | 'indigo'
  | 'teal'
  | 'coral'
  | 'lime'
  | 'fuchsia'
  | 'slate';
export type InterfaceStyleId =
  | 'matte_sidebar'
  | 'notebook_sheet'
  | 'bento_telemetry'
  | 'swiss_editorial';

export interface CustomGlowItem {
  id: string;
  color: string;
  opacity: number;
  size: number;
  x: number;
  y: number;
}

export interface CustomVisualTokensConfig {
  fileName: string;
  uploadedAt: number;
  tokenCount: number;
  isDark?: boolean;
  bgCanvas?: string;
  glassSurface?: string;
  glassSurface2?: string;
  glassBorder?: string;
  glassBorderHi?: string;
  accentPrimary?: string;
  accentHover?: string;
  glassRadius?: string;
  glassBlur?: string;
  glassShadow?: string;
  fontSans?: string;
  fontDisplay?: string;
  fontMono?: string;
  panelPadding?: string;
}
export type WallpaperId =
  | 'aurora_mesh'
  | 'starfield'
  | 'nebula_waves'
  | 'constellation'
  | 'minimal_gradient'
  | 'video'
  | 'solid';
export type AnimationLevel = 'expressive' | 'smooth' | 'reduced';
export type CornerRadiusPreset = 'sharp' | 'balanced' | 'soft';
export type UiDensityPreset = 'comfortable' | 'compact';

export interface VideoWallpaperItem {
  id: string;
  name: string;
  source: 'local' | 'url';
  url?: string;
  filePath?: string;
  addedAt?: number;
}

export type FontPresetId = 'outfit' | 'jakarta' | 'editorial' | 'mono';
export type ClockFormatPreset = '12h' | '24h';

export type EducationLevelId = 'ol' | 'al' | 'university' | 'phd' | 'custom';
export type AlStreamId =
  | 'physical_science'
  | 'bio_science'
  | 'commerce'
  | 'technology'
  | 'arts'
  | 'custom';

export interface CustomSubjectItem {
  id: string;
  name: string;
  weeklyTargetHours?: number;
}

export interface RecurringClassSlot {
  id: string;
  title: string;
  subject: string;
  days: number[]; // 0=Sun..6=Sat
  startMin: number;
  durationMin: number;
}

export interface FreeTimeSlot {
  id: string;
  label: string;
  days: number[];
  startMin: number;
  durationMin: number;
}

export type HobbyWindow = 'morning' | 'afternoon' | 'evening' | 'any';

export interface HobbySlot {
  id: string;
  title: string;
  days: number[];
  durationMin: number;
  preferredWindow: HobbyWindow;
  startMin?: number;
}

export type BodyTrainingStyle =
  | 'vtaper_calisthenics'
  | 'gym_weights'
  | 'cardio_run'
  | 'sports_martial'
  | 'mobility_yoga'
  | 'custom'
  | 'none';

export interface BodyTrainingConfig {
  enabled: boolean;
  style: BodyTrainingStyle;
  title: string;
  days: number[];
  durationMin: number;
  preferredStartMin: number;
  exercises: VTaperExercise[];
}

export interface RoutineBlueprint {
  wakeUpClassMin: number;
  wakeUpHomeMin: number;
  goalTitle: string;
  examYear?: number;
  targetExamDate: string;
  paperYearStart?: number;
  paperYearEnd?: number;
  paperGoal: number;
  studyBlockMin: 45 | 60 | 90;
  hasSchool: boolean;
  schoolLabel: string;
  schoolDays: number[];
  schoolStartMin: number;
  schoolEndMin: number;
  recurringClasses: RecurringClassSlot[];
  freeTimes: FreeTimeSlot[];
  hobbies: HobbySlot[];
  bodyTraining: BodyTrainingConfig;
  autoAdaptEnabled: boolean;
  subjectTargetMarks?: Record<string, number>;
  runwayWeights?: RunwayWeights;
  minSleepHours?: number;
  highYieldOnly?: boolean;
  weeklySubjectHours?: Partial<Record<'maths' | 'physics' | 'chemistry', number>>;
}

export type AdaptiveWindowKey = 'morning' | 'afternoon' | 'evening';

export interface AdaptiveInsights {
  sampleSize: number;
  bestWindow: AdaptiveWindowKey | null;
  windowRates: Record<AdaptiveWindowKey, { completed: number; missed: number; rate: number }>;
  categoryMultipliers: Record<string, number>;
  categoryMissRates: Record<string, number>;
  focusBoosts: Record<string, number>;
  deepFocusTargetMin?: number;
  deepFocusAdaptiveNoteEn?: string;
  deepFocusAdaptiveNoteSi?: string;
  lowBalanceSubjects?: string[];
  summaryLines: string[];
  runway?: RunwayPlan;
  topicRanks?: TopicRankEntry[];
  feasibility?: FeasibilityReport;
  subjectForecasts?: SubjectMarkForecast[];
  sleepConsistency?: SleepConsistencyStats;
}

export type SyllabusEditionChoice = 'latest' | 'nie-2017' | 'custom';

export interface AcademicProfile {
  setupCompleted: boolean;
  educationLevel: EducationLevelId;
  streamId?: AlStreamId;
  streamOrProgram?: string;
  mathsPart?: MathsPartFilter;
  subjects: string[];
  customSubjects?: CustomSubjectItem[];
  syllabusChoice?: SyllabusEditionChoice;
  syllabusAppliedVersion?: string;
  updatedAt?: number;
}

export interface UiAppearanceSettings {
  themeId: ThemeId;
  accentId: AccentId;
  customAccentHex?: string;
  wallpaperId: WallpaperId;
  glassBlur: number;
  cardOpacity: number;
  overlayOpacity?: number;
  wallpaperOpacity: number;
  borderStrength?: number;
  specularRim?: boolean;
  animations: AnimationLevel;
  solidMode: boolean;
  customWallpaperUrl?: string;
  cornerRadius?: CornerRadiusPreset;
  uiDensity?: UiDensityPreset;
  fontScale?: number;
  fontPreset?: FontPresetId;
  clockFormat?: ClockFormatPreset;
  showClockSeconds?: boolean;
  showKpiStrip?: boolean;
  hideCompletedBlocks?: boolean;
  videoPlaylist?: VideoWallpaperItem[];
  videoMode?: 'rotate' | 'single';
  activeVideoId?: string;
  videoRotateSec?: number;
  videoRotateOnEnd?: boolean;
  videoShuffle?: boolean;
  videoMuted?: boolean;
  videoVolume?: number;
  videoPlaybackRate?: number;
  videoDimming?: number;
  videoBlur?: number;
  snapCursor?: SnapCursorConfig;
  cursorStyle?: CursorStyleId;
  clickSpark?: ClickSparkConfig;
  dock?: DockConfig;
  interfaceStyle?: InterfaceStyleId;
  customVisualTokens?: CustomVisualTokensConfig;
  customGlows?: CustomGlowItem[];
  menuBar?: MenuBarConfig;
  scrollBehavior?: 'smooth' | 'instant';
  rememberScrollPosition?: boolean;
  showScrollTopButton?: boolean;
}

export interface MenuBarConfig {
  autoHide: boolean;
  compact: boolean;
  showBrandLogo: boolean;
  showBrandText: boolean;
  showNavTabs: boolean;
  showClock: boolean;
  showEndDay: boolean;
  showSearch: boolean;
  showLanguage: boolean;
  showSound: boolean;
  showThemeToggle: boolean;
  showAccount: boolean;
  showDictionary?: boolean;
}

export type CursorStyleId = 'system' | 'snap' | 'pointer' | 'target' | 'ring';

export type ClickSparkColorId =
  | 'accent'
  | 'white'
  | 'cyan'
  | 'emerald'
  | 'teal'
  | 'indigo'
  | 'violet'
  | 'fuchsia'
  | 'coral'
  | 'rose'
  | 'gold'
  | 'rainbow'
  | 'custom';

export interface ClickSparkConfig {
  enabled: boolean;
  trigger: 'controls' | 'anywhere';
  color: ClickSparkColorId;
  customHex?: string;
  count: number;
  size: number;
  radius: number;
  duration: number;
}

export type DockScope = 'enabled' | 'all' | 'pinned';

export interface DockConfig {
  enabled: boolean;
  autoHide: boolean;
  showViews: boolean;
  scope: DockScope;
  pinnedToolIds: string[];
  iconSize: number;
  magnification: number;
}

export interface SnapCursorConfig {
  enabled: boolean;
  mode: 'drag' | 'always';
  strength: 'subtle' | 'balanced' | 'magnetic';
  snapRangePx: number;
  showOutline: boolean;
  showDot: boolean;
  showGuide: boolean;
}

export interface PaperClassEntry {
  id: string;
  paperName: string;
  date: string;
  got: number;
  total: number;
  mcqGot?: number;
  mcqTotal?: number;
  structuredGot?: number;
  structuredTotal?: number;
  essayGot?: number;
  essayTotal?: number;
  notes?: string;
}

export interface PaperClassGroup {
  id: string;
  name: string;
  subject: 'maths' | 'physics' | 'chemistry' | 'custom';
  customSubject?: string;
  entries: PaperClassEntry[];
}

export interface TermTestSubjectMark {
  got: number;
  total: number;
}

export interface TermTestCustomSubject {
  id: string;
  name: string;
  got: number;
  total: number;
}

export interface TermTestRecord {
  term: 1 | 2 | 3 | 4 | 5 | 6;
  label: string;
  date?: string;
  maths?: TermTestSubjectMark;
  physics?: TermTestSubjectMark;
  chemistry?: TermTestSubjectMark;
  customSubjects?: TermTestCustomSubject[];
  notes?: string;
}

export interface AntiCheatEvent {
  at: number;
  reason: string;
  xpDelta: number;
}

export interface FormulaCard {
  id: string;
  subject: string;
  tags?: string[];
  educationLevels?: EducationLevelId[];
  title: string;
  formula: string;
  latex?: string;
  equationKey?: string;
  note?: string;
  pinned?: boolean;
  custom?: boolean;
  updatedAt?: number;
}

export interface DistractionItem {
  id: string;
  text: string;
  createdAt: number;
  resolved?: boolean;
}

export interface MockExamQuestion {
  id: string;
  topic: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
}

export interface MockExamSet {
  id: string;
  title: string;
  subject: string;
  educationLevels?: EducationLevelId[];
  durationMin: number;
  questions: MockExamQuestion[];
  custom?: boolean;
}

export interface MockExamTopicScore {
  topic: string;
  correct: number;
  total: number;
}

export interface MockExamResult {
  id: string;
  setId: string;
  title: string;
  subject: string;
  score: number;
  total: number;
  pct: number;
  durationSec: number;
  takenAt: number;
  byTopic: MockExamTopicScore[];
}

export type MistakeRootCause =
  | 'concept_gap'
  | 'speed_timeout'
  | 'careless_slip'
  | 'marking_keyword';

export type MistakeErrorType =
  | 'unit_slip'
  | 'sign_error'
  | 'transcription_error'
  | 'skipped_step'
  | 'concept_gap'
  | MistakeRootCause;

export interface MistakeEntry {
  id: string;
  subject: string;
  topic: string;
  unitId?: string;
  prompt: string;
  userAns: string;
  expectedAns: string;
  errorType: MistakeErrorType;
  rootCause?: MistakeRootCause;
  reason: string;
  fixRule?: string;
  resolved?: boolean;
  resolvedAt?: number;
  seed?: number;
  createdAt: number;
}

export type FsrsCardState = 'new' | 'learning' | 'review' | 'relearning';

export interface FsrsCard {
  id: string;
  subject: string;
  tags?: string[];
  front: string;
  back: string;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  state: FsrsCardState;
  dueAt: number;
  lastReviewedAt?: number;
}

export interface MentalMathElo {
  arithmetic: number;
  squares: number;
  logs: number;
  units: number;
}

export interface ConfidenceSample {
  id: string;
  domain: 'practice' | 'mock_exam' | 'fsrs';
  confidencePct: number;
  correct: boolean;
  ts: number;
}

export interface AuditChainEntry {
  idx: number;
  ts: number;
  kind: 'block_done' | 'mock_exam' | 'fsrs_review' | 'practice';
  summary: string;
  prevHash: string;
  hash: string;
  sig?: string;
  pubKey?: string;
  alg?: 'Ed25519' | 'ECDSA-P256';
}

export interface AutoPilotDecision {
  id: string;
  ts: number;
  actionTitle: string;
  reason: string;
  prevSnapshot: {
    layers: Record<'rain' | 'cafe' | 'fan' | 'fireplace', number>;
    binauralPreset: 'off' | 'deep_work' | 'reading' | 'wind_down';
  };
  undone?: boolean;
}

export interface NOf1Trial {
  id: string;
  arm: 'binaural_40hz' | 'control';
  scorePct: number;
  durationMin: number;
  note?: string;
  ts: number;
}

export interface UserProfile {
  displayName?: string;
  targetTrackNote?: string;
  bio?: string;
  avatarDataUrl?: string;
  bodyWeightKg?: number;
}

export interface LeaderboardPrivacyPrefs {
  shareStudyTime: boolean;
  shareExercises: boolean;
  sharePapersXp: boolean;
  shareInsights: boolean;
  shareStudyRoom: boolean;
}

export interface PaperQuestionLog {
  qNum: number;
  topic: string;
  got: number;
  max: number;
  note?: string;
}

export interface PaperAttemptRecord {
  id: string;
  paperId: string;
  paperTitle: string;
  subject: string;
  unitId?: string;
  year: number;
  kind: 'full-paper' | 'marking-scheme' | 'paper-and-ms' | 'mcq' | 'structured' | 'essay';
  examType?: 'al' | 'provincial' | 'school' | 'mock';
  term?: 1 | 2 | 3;
  durationSec: number;
  speedRatio?: number;
  questions: PaperQuestionLog[];
  totalGot: number;
  totalMax: number;
  takenAt: number;
}

export interface OmrMarkingScheme {
  correctMarks: number;
  wrongMarks: number; // e.g. 0 or -0.25
  blankMarks: number;
  choiceCount: 4 | 5;
}

export interface OmrQuestionRecord {
  qNum: number;
  selected: number | null; // 1..5 or null
  firstSelected?: number | null; // original bubble before 1-change revision
  revisionLocked?: boolean;
  eliminated: number[];
  flagged: boolean;
  confidencePct: number | null; // null unless explicitly selected
  timeSpentSec: number;
  topic?: string;
  correctOption?: number | null;
}

export interface OmrAttemptRecord {
  id: string;
  title: string;
  subject: string;
  paperId?: string;
  questionCount: number;
  scheme: OmrMarkingScheme;
  questions: OmrQuestionRecord[];
  score: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  durationSec: number;
  takenAt: number;
}

export interface WorklogDB {
  schemaVersion?: number;
  language?: 'en' | 'si';
  tourCompleted?: boolean;
  userProfile?: UserProfile;
  days: Record<string, DayRecord>;
  theoryUnits: Record<string, boolean>;
  lessonChecks: Record<string, boolean>;
  unitMarks: Record<string, Record<string, UnitMarkYear>>;
  units: Record<string, boolean>;
  intensity: IntensityMode;
  focus: FocusMode;
  track?: TrackType;
  breakMin?: number;
  hardcoreHours?: number;
  sleepCutoffMin?: number;
  soundMuted?: boolean;
  autosaveEnabled?: boolean;
  experimentalFeaturesEnabled?: boolean;
  easterEggSeen?: boolean;
  portalBookmarks?: Array<{
    id: string;
    label: string;
    url: string;
    mode?: 'capture' | 'embed';
  }>;
  dictionarySavedWords?: string[];
  leaderboardPrivacy?: LeaderboardPrivacyPrefs;
  leaderboardRoomCode?: string;
  trustedPeerKeys?: string[];
  leaderboardTrustedOnly?: boolean;
  appearance?: UiAppearanceSettings;
  rev: number;
  updated: number;
  xpSpent: number;
  xpPenalty?: number;
  antiCheatLog?: AntiCheatEvent[];
  cutoffSeen?: number;
  paperLog: Record<string, unknown>;
  pastPapers: Record<string, unknown>;
  paperClasses?: PaperClassGroup[];
  termTests?: TermTestRecord[];
  sprint: {
    tags: Record<string, unknown>;
  };
  examCampaigns?: ExamCampaign[];
  academicProfile?: AcademicProfile;
  routineBlueprint?: RoutineBlueprint;
  enabledTools?: string[];
  formulaCards?: FormulaCard[];
  distractions?: DistractionItem[];
  mockExamSets?: MockExamSet[];
  mockExamResults?: MockExamResult[];
  mistakeNotebook?: MistakeEntry[];
  fsrsCards?: FsrsCard[];
  mentalMathElo?: MentalMathElo;
  confidenceSamples?: ConfidenceSample[];
  auditChain?: AuditChainEntry[];
  cognitiveAutoPilot?: boolean;
  autoPilotLog?: AutoPilotDecision[];
  nOf1Trials?: NOf1Trial[];
  paperAttempts?: PaperAttemptRecord[];
  omrAttempts?: OmrAttemptRecord[];
  minSleepHours?: number;
  strengthTargets?: StrengthTarget[];
  strengthLogs?: StrengthLogEntry[];
  sleepLogs?: Record<string, SleepNightRecord>;
  lastCoachReplan?: CoachReplanRecord;
  lastCoachDayKey?: string;
  lastWeeklyReviewAt?: number;
  recoveryQuests?: {
    claimedIds?: Record<string, number>;
    xpOffset?: number;
  };
  temptationBundlingEnabled?: boolean;
  selectedEssayUnitIds?: string[];
  weightLogs?: Array<{ date: string; kg: number }>;
}

export interface ModelWeekSlot {
  id: string;
  dayKey: string;
  startMin: number;
  endMin: number;
  title: string;
  subject: 'maths' | 'physics' | 'chemistry' | 'general';
  kind: 'class' | 'own_work';
  cat: CategoryId;
  classStyle?: 'theory' | 'revision' | 'discussion';
  pairedFollowUpEn?: string;
  pairedFollowUpSi?: string;
  isTimedPaper?: boolean;
  blockId?: string;
}

export interface ModelWeekSubjectBudget {
  subject: 'maths' | 'physics' | 'chemistry';
  weeklyTargetHours: number;
  classHours: number;
  ownWorkNeededHours: number;
  ownWorkPlannedHours: number;
  fullPapersCount: number;
}

export interface ModelWeekDay {
  dayKey: string;
  dayOfWeek: number;
  totalHours: number;
  classHours: number;
  ownWorkHours: number;
  classSubjects: Array<'maths' | 'physics' | 'chemistry'>;
  paperSubjects: Array<'maths' | 'physics' | 'chemistry'>;
  eveningSubject: 'maths' | 'physics' | 'chemistry';
  slots: ModelWeekSlot[];
}

export interface ModelWeekPlan {
  weekStartKey: string;
  weekEndKey: string;
  days: ModelWeekDay[];
  budgets: ModelWeekSubjectBudget[];
}

export interface SyllabusLevel {
  level: string;
  lesson: string;
  periods: number | null;
  topics: string[];
}

export interface UnifiedUnit {
  id: string;
  code: string;
  subject: string;
  part?: 'pure' | 'applied';
  title: string;
  periods: number;
  allocMin: number;
  paperWeightMarks?: number;
  examRole?: 'compulsory_core' | 'essay_choice' | 'mixed';
  isPractical?: boolean;
  nieIds: string[];
  levels: SyllabusLevel[];
}

export interface VTaperExercise {
  name: string;
  prescription: string;
  cue: string;
}

export interface VTaperStage {
  stage: number;
  label: string;
  short: string;
  exercises: VTaperExercise[];
}

export interface TemplateSlot {
  time: string;
  cat: CategoryId;
  title: string;
  unit?: 'm' | 'p' | 'c';
  pin?: boolean;
}

export interface PlanConfig {
  meta: {
    title: string;
    start: string;
    theoryDeadline: string;
    termTest: string;
    examDate: string;
    paperGoal: number;
    base: {
      term: number;
      vtaper: number;
      al: number;
    };
    focus: FocusMode;
  };
  categories: Record<
    CategoryId,
    {
      label: string;
      subj: SubjectKey;
      isPaper?: boolean;
    }
  >;
  units: UnifiedUnit[];
  vtaper: VTaperStage[];
  week: {
    class: Record<string, TemplateSlot[]>;
    home: TemplateSlot[];
    homeDays: Record<string, TemplateSlot[]>;
  };
  special: Record<
    string,
    {
      class?: TemplateSlot[];
      home?: TemplateSlot[];
    }
  >;
  scheduler: {
    cutoff: number;
    buffer: number;
    modeBreaks: Record<IntensityMode, number>;
    presence: number;
    cats: Record<
      string,
      {
        rigid?: boolean;
        window?: [number, number];
        softWindow?: boolean;
        latePenalty?: number;
        minFrac?: number;
      }
    >;
    tradeCost: number;
  };
}

export interface ScheduleWarning {
  code: 'late_night' | 'overload' | 'short_sleep' | 'unscheduled_items' | 'sleep_recovery';
  severity: 'warn' | 'danger';
  message: string;
}

export interface PlannerAction {
  do:
    | 'add'
    | 'remove'
    | 'move'
    | 'reorder'
    | 'resize'
    | 'rename'
    | 'start'
    | 'pause'
    | 'done'
    | 'skip'
    | 'replan'
    | 'mode'
    | 'focus'
    | 'day_type'
    | 'breaklen'
    | 'break'
    | 'cutoff'
    | 'hardcore_hours'
    | 'exam_prep'
    | 'rollover';
  id?: string;
  title?: string;
  direction?: 'up' | 'down';
  cat?: CategoryId;
  unit?: string | null;
  minutes?: number;
  start?: string;
  after?: string;
  before?: string;
  pin?: boolean;
  mode?: IntensityMode;
  focus?: FocusMode;
  track?: TrackType;
  cutoff?: string;
  hours?: number;
  subject?: string;
  customSubject?: string;
  part?: MathsPartFilter;
  startDate?: string;
  targetDate?: string;
  daysFromNow?: number;
  complexityPct?: number;
  includeTheory?: boolean;
  targetPapers?: number;
  selectedUnitIds?: string[];
  customSubjectSpec?: { id: string; name: string };
  ifCue?: string;
}
