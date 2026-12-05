import React, { useEffect, useRef, useState } from 'react';
import { Film, Palette, RotateCcw, Sliders, X } from 'lucide-react';
import { motion } from 'motion/react';
import type {
  FocusMode,
  IntensityMode,
  PlanConfig,
  UiAppearanceSettings,
  UserProfile,
  WorklogDB,
} from '../types.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { SettingsWallpapersSection } from './settings/SettingsWallpapersSection.tsx';
import { SettingsThemesPaletteSection } from './settings/SettingsThemesPaletteSection.tsx';
import { SettingsInteractionSection } from './settings/SettingsInteractionSection.tsx';
import { SettingsWorkspaceSection } from './settings/SettingsWorkspaceSection.tsx';
import { SettingsDataSection } from './settings/SettingsDataSection.tsx';

interface SettingsDrawerProps {
  appearance: UiAppearanceSettings;
  db: WorklogDB;
  plan?: PlanConfig;
  syllabusRaw?: unknown;
  hasCustomPlan?: boolean;
  hasCustomSyllabus?: boolean;
  hasUnsavedChanges?: boolean;
  isSavingWorkspace?: boolean;
  onToggleAutosave?: (enabled: boolean) => void;
  onToggleExperimentalFeatures?: (enabled: boolean) => void;
  onTriggerDoomEasterEgg?: () => void;
  blockEscapeClose?: boolean;
  onSaveWorkspaceNow?: () => Promise<boolean> | void;
  onImportSeparateFile?: (
    kind: 'data' | 'plan' | 'syllabus',
    raw: unknown
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateAppearance: (patch: Partial<UiAppearanceSettings>) => void;
  onResetAppearance: () => void;
  onResetLogs: () => void;
  onResetPlans: () => void;
  onResetSeed: () => void;
  onUpdateWorkspaceDefaults: (patch: {
    soundMuted?: boolean;
    intensity?: IntensityMode;
    focus?: FocusMode;
    breakMin?: number;
    sleepCutoffMin?: number;
  }) => void;
  onUpdateUserProfile: (patch: UserProfile | null) => void;
  onReplayTour: () => void;
  onOpenSetupModal: () => void;
  onClose: () => void;
  initialSection?: SettingsSection;
  highlightExperimentalNonce?: number;
}

export type SettingsSection = 'wallpapers' | 'themes' | 'workspace';

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  appearance,
  db,
  plan,
  syllabusRaw,
  hasCustomPlan,
  hasCustomSyllabus,
  hasUnsavedChanges,
  isSavingWorkspace,
  onToggleAutosave,
  onToggleExperimentalFeatures,
  onTriggerDoomEasterEgg,
  blockEscapeClose = false,
  onSaveWorkspaceNow,
  onImportSeparateFile,
  onUpdateAppearance,
  onResetAppearance,
  onResetLogs,
  onResetPlans,
  onResetSeed,
  onUpdateWorkspaceDefaults,
  onUpdateUserProfile,
  onReplayTour,
  onOpenSetupModal,
  onClose,
  initialSection,
  highlightExperimentalNonce = 0,
}) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const [section, setSection] = useState<SettingsSection>(initialSection || 'wallpapers');
  useEffect(() => {
    if (initialSection) setSection(initialSection);
  }, [initialSection]);

  const backdropRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blockEscapeClose) return;
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [blockEscapeClose, onClose]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';

    const backdropEl = backdropRef.current;
    const canAncestorScroll = (start: HTMLElement | null, deltaY: number): boolean => {
      let node: HTMLElement | null = start;
      while (node && node !== backdropEl) {
        if (node.scrollHeight > node.clientHeight + 1) {
          const overflowY = window.getComputedStyle(node).overflowY;
          if (overflowY === 'auto' || overflowY === 'scroll') {
            if (deltaY < 0 && node.scrollTop > 0) return true;
            if (deltaY > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1) return true;
          }
        }
        node = node.parentElement;
      }
      return false;
    };

    const onBackdropWheel = (e: WheelEvent) => {
      const scrollEl = scrollBodyRef.current;
      const target = e.target as Node | null;
      if (!scrollEl || !target || !scrollEl.contains(target)) {
        e.preventDefault();
        return;
      }
      const targetEl = target instanceof HTMLElement ? target : target.parentElement;
      if (!canAncestorScroll(targetEl, e.deltaY)) {
        e.preventDefault();
      }
    };

    const onBackdropTouchMove = (e: TouchEvent) => {
      const scrollEl = scrollBodyRef.current;
      const target = e.target as Node | null;
      if (!scrollEl || !target || !scrollEl.contains(target)) {
        e.preventDefault();
      }
    };

    backdropEl?.addEventListener('wheel', onBackdropWheel, { passive: false });
    backdropEl?.addEventListener('touchmove', onBackdropTouchMove, { passive: false });

    return () => {
      backdropEl?.removeEventListener('wheel', onBackdropWheel);
      backdropEl?.removeEventListener('touchmove', onBackdropTouchMove);
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, []);

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex justify-end overscroll-none bg-slate-950/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <motion.aside
        role="dialog"
        aria-modal="true"
        data-testid="settings-drawer"
        initial={appearance.animations === 'reduced' ? false : { x: '100%' }}
        animate={{ x: 0 }}
        exit={appearance.animations === 'reduced' ? undefined : { x: '100%' }}
        transition={{ type: 'spring', stiffness: 360, damping: 34 }}
        onClick={(e) => e.stopPropagation()}
        className="glass-overlay flex h-full w-full max-w-2xl flex-col rounded-none border-l border-y-0 border-r-0 shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200/60 px-6 py-4 dark:border-white/10">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {isSi ? `${t('brand.full')} සැකසුම්` : `${t('brand.full')} Settings`}
            </h2>
            <p className="muted-xs">
              {isSi
                ? 'පසුබිම, පෙනුම, කර්සරය, ඩොක් හා වැඩබිම'
                : 'Backdrop, appearance, cursor, dock & workspace'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResetAppearance}
              className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isSi ? 'පෙනුම යළි සකසන්න' : 'Reset UI'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="glass-subtle rounded-lg p-2 text-slate-600 hover:brightness-110 dark:text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Settings Navigation Tabs */}
        <div className="border-b border-slate-200/60 px-6 py-3 dark:border-white/10">
          <div className="glass-subtle grid grid-cols-3 gap-1 rounded-xl p-1">
            {(
              [
                ['wallpapers', isSi ? 'පසුබිම' : 'Backdrop', Film],
                ['themes', isSi ? 'පෙනුම' : 'Appearance', Palette],
                ['workspace', isSi ? 'වැඩබිම' : 'Workspace', Sliders],
              ] as Array<[SettingsSection, string, React.ComponentType<{ className?: string }>]>
            ).map(([id, label, Icon]) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSection(id)}
                  className={`relative inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus:outline-none whitespace-nowrap ${
                    active
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={appearance.animations === 'reduced' ? undefined : 'settings-nav-pill'}
                      className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-white/15"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          ref={scrollBodyRef}
          className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-6 py-5"
        >
          {section === 'wallpapers' && (
            <SettingsWallpapersSection
              appearance={appearance}
              onUpdateAppearance={onUpdateAppearance}
            />
          )}

          {section === 'themes' && (
            <>
              <SettingsThemesPaletteSection
                appearance={appearance}
                onUpdateAppearance={onUpdateAppearance}
              />
              <SettingsInteractionSection
                appearance={appearance}
                db={db}
                onUpdateAppearance={onUpdateAppearance}
              />
            </>
          )}

          {section === 'workspace' && (
            <div className="space-y-5">
              <SettingsWorkspaceSection
                appearance={appearance}
                db={db}
                hasUnsavedChanges={hasUnsavedChanges}
                isSavingWorkspace={isSavingWorkspace}
                highlightExperimentalNonce={highlightExperimentalNonce}
                onToggleAutosave={onToggleAutosave}
                onToggleExperimentalFeatures={onToggleExperimentalFeatures}
                onTriggerDoomEasterEgg={onTriggerDoomEasterEgg}
                onSaveWorkspaceNow={onSaveWorkspaceNow}
                onUpdateAppearance={onUpdateAppearance}
                onUpdateWorkspaceDefaults={onUpdateWorkspaceDefaults}
                onUpdateUserProfile={onUpdateUserProfile}
                onReplayTour={onReplayTour}
                onOpenSetupModal={onOpenSetupModal}
                onClose={onClose}
              />
              <SettingsDataSection
                db={db}
                plan={plan}
                syllabusRaw={syllabusRaw}
                hasCustomPlan={hasCustomPlan}
                hasCustomSyllabus={hasCustomSyllabus}
                onImportSeparateFile={onImportSeparateFile}
                onResetLogs={onResetLogs}
                onResetPlans={onResetPlans}
                onResetSeed={onResetSeed}
              />
            </div>
          )}
        </div>
      </motion.aside>
    </div>
  );
};
