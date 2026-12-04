import type React from 'react';
import type { AnimationLevel, PlanConfig, ScheduleBlock, WorklogDB } from '../types.ts';
import type {
  BodyDoublingController,
  StudyAudioToolsController,
  WakefulController,
} from '../lib/controllerTypes.ts';
import type { LiveCognitiveState } from '../lib/studyEngine.ts';
import type { ParakeetVoiceController } from '../lib/parakeetVoiceEngine.ts';

export type ToolPluginCategory =
  | 'focus'
  | 'audio'
  | 'reference'
  | 'wellbeing'
  | 'creative'
  | 'exam'
  | 'social'
  | 'analytics'
  | 'experimental';

export interface ToolPluginContext {
  db: WorklogDB;
  plan: PlanConfig;
  selectedDate: string;
  animations: AnimationLevel;
  wakeful: WakefulController;
  audioTools: StudyAudioToolsController;
  bodyDoubling: BodyDoublingController;
  cognitiveState: LiveCognitiveState;
  mutateDb: (mutator: (draft: WorklogDB, plan: PlanConfig) => void) => void;
  showToast: (msg: string) => void;
  onQuickAddStudyBlock: (title: string, durMin?: number) => void;
  onTakeBreak: (minutes: number) => void;
  onOpenCommandPalette?: () => void;
  globalMuted?: boolean;
  onUndoAutoPilot?: (decisionId: string) => void;
  onNavigateTool?: (toolId: string) => void;
  parakeetVoice?: ParakeetVoiceController;
  requestedDictionaryWord?: string | null;
  onClearRequestedDictionaryWord?: () => void;
  onLookupDictionaryWord?: (word: string) => void;
  paperHubGuardActive?: boolean;
  temptationBundleActive?: boolean;
  onSetPaperHubGuardActive?: (active: boolean, paperTitle?: string) => void;
  activePaperBlock?: ScheduleBlock | null;
  onStartPaperHubSession?: (paper: {
    paperId: string;
    title: string;
    subject: string;
    durationMin: number;
  }) => void;
  onPausePaperHubSession?: (paperId: string) => void;
  onDonePaperHubSession?: (paperId: string) => boolean;
}

export interface ToolPlugin {
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  description: string;
  category: ToolPluginCategory;
  icon: React.ComponentType<{ className?: string }>;
  defaultEnabled: boolean;
  experimental?: boolean;
  getStatus: (ctx: ToolPluginContext) => {
    label: string;
    active: boolean;
    alert?: boolean;
  };
  render: (ctx: ToolPluginContext) => React.ReactNode;
}
