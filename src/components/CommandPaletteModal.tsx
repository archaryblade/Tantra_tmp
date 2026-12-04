import React, { useMemo, useState } from 'react';
import { Command as Cmdk } from 'cmdk';
import {
  BookOpen,
  Calendar,
  Coffee,
  Command,
  Compass,
  CornerDownLeft,
  Download,
  Inbox,
  ListChecks,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Wand2,
  Wrench,
  X,
} from 'lucide-react';
import type { WorklogDB } from '../types.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { getVisibleToolPlugins, resolveEnabledToolIds } from '../tools/index.ts';
import { BUILTIN_FORMULAS } from '../tools/formulaSheetTool.tsx';
import { getSessionPresetsLocalized, type SessionPresetId } from '../lib/studyEngine.ts';
import { AppDialog } from './ui.tsx';

export interface PaletteItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  run: () => void;
}

interface CommandPaletteModalProps {
  db: WorklogDB;
  isDark: boolean;
  onClose: () => void;
  onNavigateTab: (tab: 'planner' | 'syllabus' | 'progress' | 'tools') => void;
  onOpenTool: (toolId: string) => void;
  onRunPreset: (presetId: SessionPresetId) => void;
  onOpenWizard: () => void;
  onOpenAddBlock: () => void;
  onTakeBreak: (mins: number) => void;
  onPackNow: () => void;
  onToggleTheme: () => void;
  onOpenSetup: () => void;
  onOpenSettings: () => void;
  onExportIcs: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  db,
  isDark,
  onClose,
  onNavigateTab,
  onOpenTool,
  onRunPreset,
  onOpenWizard,
  onOpenAddBlock,
  onTakeBreak,
  onPackNow,
  onToggleTheme,
  onOpenSetup,
  onOpenSettings,
  onExportIcs,
}) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const [query, setQuery] = useState('');

  const enabledIds = useMemo(() => new Set(resolveEnabledToolIds(db)), [db]);

  const groupedItems = useMemo(() => {
    const items: PaletteItem[] = [];
    const grpPresets = isSi ? 'පෙරසැකසුම්' : 'Presets';
    const grpTools = isSi ? 'මෙවලම්' : 'Tools';
    const grpActions = isSi ? 'ක්‍රියාමාර්ග' : 'Actions';
    const grpNav = isSi ? 'පිටු' : 'Navigate';
    const grpFormulas = isSi ? 'සූත්‍ර' : 'Formulas';
    const grpNotes = isSi ? 'සටහන්' : 'Notes';

    for (const preset of getSessionPresetsLocalized(lang)) {
      items.push({
        id: `preset_${preset.id}`,
        group: grpPresets,
        title: preset.name,
        subtitle: preset.summary,
        keywords: `preset session ${preset.name} ${preset.summary}`,
        icon: Sparkles,
        badge: isSi ? 'පෙරසැකසුම' : 'Preset',
        run: () => {
          onRunPreset(preset.id);
          onClose();
        },
      });
    }

    const visibleTools = getVisibleToolPlugins(db);
    for (const plugin of visibleTools) {
      const enabled = enabledIds.has(plugin.id);
      const tTitleKey = `tool.${plugin.id}.title` as Parameters<typeof t>[0];
      const tShortKey = `tool.${plugin.id}.short` as Parameters<typeof t>[0];
      const title = t(tTitleKey) !== tTitleKey ? t(tTitleKey) : plugin.name;
      const subtitle = t(tShortKey) !== tShortKey ? t(tShortKey) : plugin.subtitle;
      items.push({
        id: `tool_${plugin.id}`,
        group: grpTools,
        title,
        subtitle,
        keywords: `tool plugin ${plugin.name} ${title} ${plugin.subtitle} ${subtitle} ${plugin.category}`,
        icon: plugin.icon,
        badge: enabled ? (isSi ? 'සක්‍රීය' : 'Enabled') : isSi ? 'විවෘත කරන්න' : 'Add & Open',
        run: () => {
          onOpenTool(plugin.id);
          onClose();
        },
      });
    }

    items.push(
      {
        id: 'act_guided',
        group: grpActions,
        title: isSi ? 'මඟපෙන්වන කාර්යය අරඹන්න' : 'Start Guided Task',
        subtitle: isSi ? 'ස්මාර්ට් කාර්ය මඟපෙන්වන්නා විවෘත කරන්න' : 'Open smart task wizard & sprint launcher',
        keywords: 'guided task wizard action sprint',
        icon: ListChecks,
        run: () => {
          onNavigateTab('planner');
          onOpenWizard();
          onClose();
        },
      },
      {
        id: 'act_add_block',
        group: grpActions,
        title: t('planner.addBlock'),
        subtitle: isSi ? 'අද දිනයේ කාල සටහනට නව සැසියක් එක් කරන්න' : 'Schedule a custom block into today’s timeline',
        keywords: 'add block schedule task create',
        icon: Plus,
        run: () => {
          onNavigateTab('planner');
          onOpenAddBlock();
          onClose();
        },
      },
      {
        id: 'act_break_15',
        group: grpActions,
        title: isSi ? 'මිනිත්තු 15 ක විවේකයක් ගන්න' : 'Take 15m Recovery Break',
        subtitle: isSi ? 'මිනිත්තු 15 ක සජීවී විවේක කාල ගණකයක් අරඹන්න' : 'Start a live 15-minute break countdown',
        keywords: 'break rest pause timer 15m',
        icon: Coffee,
        run: () => {
          onTakeBreak(15);
          onClose();
        },
      },
      {
        id: 'act_pack',
        group: grpActions,
        title: isSi ? 'දිනයේ කාල සටහන දැන් සකසන්න' : 'Pack Day Schedule Now',
        subtitle: isSi ? 'ඉතිරි සැසි පවතින හිස් කාලවලට පිළිවෙළට සකසයි' : 'Reflow remaining tasks cleanly into open slots',
        keywords: 'pack reflow schedule optimize',
        icon: Wand2,
        run: () => {
          onNavigateTab('planner');
          onPackNow();
          onClose();
        },
      },
      {
        id: 'act_theme',
        group: grpActions,
        title: isDark
          ? isSi
            ? 'ආලෝක ප්‍රකාරයට මාරු වන්න'
            : 'Switch to Light Mode'
          : isSi
            ? 'අඳුරු ප්‍රකාරයට මාරු වන්න'
            : 'Switch to Dark Mode',
        subtitle: t('nav.toggleTheme'),
        keywords: 'theme light dark mode appearance',
        icon: Moon,
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: 'act_setup',
        group: grpActions,
        title: t('setup.title'),
        subtitle: isSi ? 'විභාග දිනය, ප්‍රශ්න පත්‍ර වර්ෂ, පන්ති හා පුහුණුව වෙනස් කරන්න' : 'Change exam date, paper year range, classes & training',
        keywords: 'setup onboarding exam year classes school',
        icon: Compass,
        run: () => {
          onOpenSetup();
          onClose();
        },
      },
      {
        id: 'act_settings',
        group: grpActions,
        title: t('settings.title'),
        subtitle: isSi ? 'තේමා, පසුබිම්, භාෂාව සහ දත්ත යළි සැකසුම්' : 'Themes, wallpaper engine, density & resets',
        keywords: 'settings preferences wallpaper',
        icon: Settings,
        run: () => {
          onOpenSettings();
          onClose();
        },
      },
      {
        id: 'act_export_ics',
        group: grpActions,
        title: isSi ? 'දින දර්ශනය නිර්යාත කරන්න' : 'Export Calendar (.ics)',
        subtitle: isSi ? 'දින 7ක අධ්‍යයන කාල සටහන බාගත කරන්න' : 'Download 7-day study schedule for external calendars',
        keywords: 'export ics calendar download schedule',
        icon: Download,
        run: () => {
          onExportIcs();
          onClose();
        },
      }
    );

    items.push(
      {
        id: 'nav_planner',
        group: grpNav,
        title: t('nav.planner'),
        subtitle: isSi ? 'දෛනික කාල සටහන, සජීවී කාල ගණක සහ සමතුලිතතා සටහන' : 'Daily schedule, live timers & balance log',
        keywords: 'planner schedule home timeline',
        icon: Calendar,
        run: () => {
          onNavigateTab('planner');
          onClose();
        },
      },
      {
        id: 'nav_syllabus',
        group: grpNav,
        title: t('syllabus.title'),
        subtitle: isSi ? 'ඒකක ප්‍රගතිය සහ 1970–2026 පසුගිය ප්‍රශ්න පත්‍ර ලකුණු' : 'Unit mastery checklist & past-paper score tracker',
        keywords: 'syllabus units past papers marks',
        icon: BookOpen,
        run: () => {
          onNavigateTab('syllabus');
          onClose();
        },
      },
      {
        id: 'nav_progress',
        group: grpNav,
        title: t('progress.title'),
        subtitle: isSi ? 'ශ්‍රේණි, අඛණ්ඩ දින, ප්‍රශ්න පත්‍ර පන්ති සහ වාර්තා' : 'XP rank, streaks, paper classes & logs',
        keywords: 'progress analytics xp stats',
        icon: Wrench,
        run: () => {
          onNavigateTab('progress');
          onClose();
        },
      }
    );

    const customFormulas = db.formulaCards || [];
    const seenIds = new Set(customFormulas.map((f) => f.id));
    const mergedFormulas = [
      ...customFormulas,
      ...BUILTIN_FORMULAS.filter((b) => !seenIds.has(b.id)),
    ];
    for (const f of mergedFormulas) {
      items.push({
        id: `formula_${f.id}`,
        group: grpFormulas,
        title: f.title,
        subtitle: f.formula,
        keywords: `formula equation ${f.subject} ${f.title} ${f.formula}`,
        icon: BookOpen,
        badge: f.pinned ? (isSi ? 'ස්ථිර' : 'Pinned') : f.subject,
        run: () => {
          onOpenTool('formula_sheet');
          onClose();
        },
      });
    }

    for (const d of (db.distractions || []).filter((x) => !x.resolved)) {
      items.push({
        id: `note_${d.id}`,
        group: grpNotes,
        title: d.text,
        subtitle: isSi ? 'අවධාන බඳුන තුළ විවෘත කරන්න' : 'Open in Distraction Jar',
        keywords: `note distraction thought ${d.text}`,
        icon: Inbox,
        badge: isSi ? 'සටහන' : 'Thought',
        run: () => {
          onOpenTool('mini_tools');
          onClose();
        },
      });
    }

    const groups = new Map<string, PaletteItem[]>();
    for (const item of items) {
      const list = groups.get(item.group) || [];
      list.push(item);
      groups.set(item.group, list);
    }
    return Array.from(groups.entries());
  }, [
    db,
    enabledIds,
    isDark,
    isSi,
    lang,
    t,
    onClose,
    onNavigateTab,
    onOpenAddBlock,
    onOpenSettings,
    onOpenSetup,
    onOpenTool,
    onOpenWizard,
    onPackNow,
    onRunPreset,
    onTakeBreak,
    onToggleTheme,
    onExportIcs,
  ]);

  return (
    <AppDialog
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title={t('cmd.title')}
      maxWidthClass="max-w-xl !p-0 overflow-hidden"
      alignTop
      hideHeader
    >
      <Cmdk label={t('cmd.title')} shouldFilter className="flex flex-col">
        <div className="flex items-center gap-3 border-b border-slate-200/60 px-4 py-3 dark:border-white/10">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <Cmdk.Input
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={
              isSi
                ? 'මෙවලම්, සූත්‍ර, සටහන්, පෙරසැකසුම් හෝ ක්‍රියාමාර්ග සොයන්න...'
                : 'Jump to any tool, formula, distraction note, preset, or action...'
            }
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded-lg p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <Cmdk.List className="max-h-[60vh] overflow-y-auto p-2">
          <Cmdk.Empty className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {isSi
              ? 'ගැලපෙන විධාන, මෙවලම් හෝ සූත්‍ර හමු නොවීය.'
              : 'No matching commands, tools, or formulas.'}
          </Cmdk.Empty>
          {groupedItems.map(([groupName, groupList]) => (
            <Cmdk.Group
              key={groupName}
              heading={groupName}
              className="mb-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-slate-400"
            >
              {groupList.map((item) => {
                const Icon = item.icon;
                return (
                  <Cmdk.Item
                    key={item.id}
                    value={`${item.title} ${item.subtitle} ${item.keywords} ${item.group}`}
                    onSelect={() => item.run()}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-slate-700 transition-colors aria-selected:bg-[var(--accent-soft)] aria-selected:text-slate-900 dark:text-slate-200 dark:aria-selected:text-white"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0 text-slate-400 [[aria-selected=true]_&]:text-[var(--accent-primary)]" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold">{item.title}</div>
                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.badge && (
                        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {item.badge}
                        </span>
                      )}
                      <CornerDownLeft className="hidden h-3.5 w-3.5 text-slate-400 [[aria-selected=true]_&]:block" />
                    </div>
                  </Cmdk.Item>
                );
              })}
            </Cmdk.Group>
          ))}
        </Cmdk.List>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 px-4 py-2 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Command className="h-3 w-3 shrink-0" />
            <span>
              {isSi
                ? '↑↓ තේරීම · විවෘත කිරීමට යතුර ඔබන්න'
                : 'K to toggle · ↑↓ navigate · Enter launch'}
            </span>
          </span>
          <span className="font-mono">
            {isSi
              ? `මෙවලම් ${getVisibleToolPlugins(db).length} ක් සූදානම්`
              : `${getVisibleToolPlugins(db).length} plugins registered`}
          </span>
        </div>
      </Cmdk>
    </AppDialog>
  );
};
