import type {
  DistractionItem,
  NOf1Trial,
  PlanConfig,
  WorklogDB,
} from '../types.ts';
import type { AmbientLayerVolumes, BinauralPresetId } from '../lib/controllerTypes.ts';
import { nowMs } from '../lib/time.ts';
import { computeStats, getLevelModifiers } from '../lib/xp.ts';

type PortalBookmarkItem = NonNullable<WorklogDB['portalBookmarks']>[number];

export function logAutoPilotDecision(
  draft: WorklogDB,
  args: {
    ts: number;
    actionTitle: string;
    reason: string;
    prevSnapshot: {
      layers: AmbientLayerVolumes;
      binauralPreset: BinauralPresetId;
    };
  }
): void {
  draft.autoPilotLog = [
    ...(draft.autoPilotLog || []).slice(-29),
    {
      id: `ap_${args.ts.toString(36)}`,
      ts: args.ts,
      actionTitle: args.actionTitle,
      reason: args.reason,
      prevSnapshot: args.prevSnapshot,
    },
  ];
}

export function undoAutoPilotDecision(draft: WorklogDB, args: { decisionId: string }): void {
  draft.autoPilotLog = (draft.autoPilotLog || []).map((d) =>
    d.id === args.decisionId ? { ...d, undone: true } : d
  );
}

export function toggleCognitiveAutoPilot(draft: WorklogDB): void {
  draft.cognitiveAutoPilot = !draft.cognitiveAutoPilot;
}

export function recordTabSwitchPenalty(
  draft: WorklogDB,
  plan: PlanConfig,
  args: {
    rawPenalty: number;
    awaySec: number;
    activeGuardLabel: string;
  }
): number {
  const mods = getLevelModifiers(computeStats(draft, plan).level);
  const appliedPenalty = Math.round(args.rawPenalty * mods.penaltyMult);
  draft.xpPenalty = (draft.xpPenalty || 0) + appliedPenalty;
  draft.antiCheatLog = [
    ...(draft.antiCheatLog || []).slice(-49),
    {
      at: nowMs(),
      reason: `Left tab/app during ${args.activeGuardLabel} (${args.awaySec}s · ${mods.penaltyMult}x Lv.${mods.level})`,
      xpDelta: -appliedPenalty,
    },
  ];
  return appliedPenalty;
}

export function addDistraction(draft: WorklogDB, args: { item: DistractionItem }): void {
  draft.distractions = [args.item, ...(draft.distractions || [])];
}

export function toggleDistractionResolved(draft: WorklogDB, args: { id: string }): void {
  draft.distractions = (draft.distractions || []).map((x) =>
    x.id === args.id ? { ...x, resolved: !x.resolved } : x
  );
}

export function deleteDistraction(draft: WorklogDB, args: { id: string }): void {
  draft.distractions = (draft.distractions || []).filter((x) => x.id !== args.id);
}

export function addNOf1Trial(draft: WorklogDB, args: { entry: NOf1Trial }): void {
  draft.nOf1Trials = [args.entry, ...(draft.nOf1Trials || [])].slice(0, 120);
}

export function clearNOf1Trials(draft: WorklogDB): void {
  draft.nOf1Trials = [];
}

export function addPortalBookmark(draft: WorklogDB, args: { item: PortalBookmarkItem }): void {
  draft.portalBookmarks = [...(draft.portalBookmarks || []).slice(-23), args.item];
}

export function removePortalBookmark(draft: WorklogDB, args: { id: string }): void {
  draft.portalBookmarks = (draft.portalBookmarks || []).filter((b) => b.id !== args.id);
}
