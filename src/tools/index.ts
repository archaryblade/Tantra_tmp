import type { WorklogDB } from '../types.ts';
import { ambientMixerToolPlugin } from './ambientMixerTool.tsx';
import { bodyDoublingToolPlugin } from './bodyDoublingTool.tsx';
import { dictionaryToolPlugin } from './dictionaryTool.tsx';
import { extraToolsPlugin } from './extraTools.tsx';
import { formulaSheetToolPlugin } from './formulaSheetTool.tsx';
import { insightsLabToolPlugin } from './insightsLabTool.tsx';
import { leaderboardToolPlugin } from './leaderboardTool.tsx';
import { miniToolsToolPlugin } from './miniToolsTool.tsx';
import { mockExamToolPlugin } from './mockExamTool.tsx';
import { omrSheetToolPlugin } from './omrSheetTool.tsx';
import { paperHubToolPlugin } from './paperHubTool.tsx';
import { practiceLabToolPlugin } from './practiceLabTool.tsx';
import { screenPortalToolPlugin } from './screenPortalTool.tsx';
import { sleepDetectorToolPlugin } from './sleepDetectorTool.tsx';
import type { ToolPlugin } from './types.ts';
import { whiteboardToolPlugin } from './whiteboardTool.tsx';

/**
 * Self-registering Study Tools registry.
 * Experimental plugins (`whiteboard`, `extra_tools`, `screen_portal`) are
 * hidden until `db.experimentalFeaturesEnabled` is enabled in Settings.
 */
export const TOOL_PLUGINS: ToolPlugin[] = [
  sleepDetectorToolPlugin,
  dictionaryToolPlugin,
  ambientMixerToolPlugin,
  formulaSheetToolPlugin,
  practiceLabToolPlugin,
  paperHubToolPlugin,
  omrSheetToolPlugin,
  miniToolsToolPlugin,
  mockExamToolPlugin,
  bodyDoublingToolPlugin,
  leaderboardToolPlugin,
  insightsLabToolPlugin,
  whiteboardToolPlugin,
  extraToolsPlugin,
  screenPortalToolPlugin,
];

export function isExperimentalEnabled(db?: Partial<WorklogDB> | null): boolean {
  return Boolean(db?.experimentalFeaturesEnabled);
}

export function getStandardToolPlugins(): ToolPlugin[] {
  return TOOL_PLUGINS.filter((p) => !p.experimental);
}

export function getExperimentalToolPlugins(): ToolPlugin[] {
  return TOOL_PLUGINS.filter((p) => Boolean(p.experimental));
}

export function getVisibleToolPlugins(db?: Partial<WorklogDB> | null): ToolPlugin[] {
  return isExperimentalEnabled(db) ? TOOL_PLUGINS : getStandardToolPlugins();
}

export function getDefaultEnabledToolIds(): string[] {
  return TOOL_PLUGINS.filter((p) => p.defaultEnabled && !p.experimental).map((p) => p.id);
}

export function resolveEnabledToolIds(db?: Partial<WorklogDB> | null): string[] {
  const visibleIds = new Set(getVisibleToolPlugins(db).map((p) => p.id));
  if (db && Array.isArray(db.enabledTools)) {
    return db.enabledTools.filter((id) => visibleIds.has(id));
  }
  return getDefaultEnabledToolIds().filter((id) => visibleIds.has(id));
}

export function getToolPlugin(id: string): ToolPlugin | undefined {
  return TOOL_PLUGINS.find((p) => p.id === id);
}

export type { ToolPlugin, ToolPluginContext } from './types.ts';
