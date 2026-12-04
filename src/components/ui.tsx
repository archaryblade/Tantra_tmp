import React, { useEffect, useId, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Dialog, Popover, Select, Switch, Tabs } from 'radix-ui';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Flame,
  GraduationCap,
  Languages,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types.ts';
import type { Language } from '../lib/i18n.ts';
import { processAvatarImageFile } from '../lib/avatar.ts';

// -----------------------------------------------------------------------------
// Radix UI Primitives (AppDialog, AppPopover, AppSelect, AppSwitch, AppTabs)
// -----------------------------------------------------------------------------

interface AppDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  maxWidthClass?: string;
  alignTop?: boolean;
  hideHeader?: boolean;
  children: React.ReactNode;
}

export const AppDialog: React.FC<AppDialogProps> = ({
  open,
  onOpenChange,
  title,
  description,
  maxWidthClass = 'max-w-lg',
  alignTop = false,
  hideHeader = false,
  children,
}) => {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out" />
        <Dialog.Content
          aria-describedby={description ? undefined : undefined}
          className={`fixed left-1/2 z-50 w-[calc(100%-2rem)] ${maxWidthClass} -translate-x-1/2 ${
            alignTop ? 'top-14 sm:top-16' : 'top-1/2 -translate-y-1/2'
          } glass-overlay max-h-[90vh] overflow-y-auto rounded-2xl p-6 shadow-2xl focus:outline-none`}
        >
          {hideHeader ? (
            title ? (
              <Dialog.Title className="sr-only">{title}</Dialog.Title>
            ) : null
          ) : (
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/60 pb-4 dark:border-white/10">
              <div className="min-w-0">
                {description && (
                  <Dialog.Description className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {description}
                  </Dialog.Description>
                )}
                {title && (
                  <Dialog.Title className="mt-0.5 text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {title}
                  </Dialog.Title>
                )}
              </div>
              <Dialog.Close
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-200/50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100 shrink-0"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
          )}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

interface AppPopoverProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger: React.ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  sideOffset?: number;
  widthClass?: string;
  children: React.ReactNode;
}

export const AppPopover: React.FC<AppPopoverProps> = ({
  open,
  onOpenChange,
  trigger,
  side = 'bottom',
  align = 'end',
  sideOffset = 8,
  widthClass = 'w-80',
  children,
}) => {
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side={side}
          align={align}
          sideOffset={sideOffset}
          collisionPadding={12}
          className={`z-50 ${widthClass} glass-overlay rounded-2xl p-4 shadow-2xl focus:outline-none`}
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};

export interface AppSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface AppSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: AppSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
  prefix?: React.ReactNode;
  variant?: 'subtle' | 'panel' | 'inline';
  size?: 'xs' | 'sm' | 'md';
  align?: 'start' | 'center' | 'end';
  className?: string;
  contentClassName?: string;
}

const EMPTY_SELECT_SENTINEL = '__tantra_empty_opt__';

export const AppSelect: React.FC<AppSelectProps> = ({
  value,
  onValueChange,
  options,
  placeholder,
  ariaLabel,
  title,
  disabled = false,
  prefix,
  variant = 'subtle',
  size = 'sm',
  align = 'start',
  className = '',
  contentClassName = '',
}) => {
  const encodeVal = (v: string) => (v === '' ? EMPTY_SELECT_SENTINEL : v);
  const decodeVal = (v: string) => (v === EMPTY_SELECT_SENTINEL ? '' : v);

  const sizeCls =
    size === 'xs'
      ? 'h-7 px-2 text-[11px] gap-1'
      : size === 'md'
        ? 'min-h-9 px-3 py-2 text-sm gap-2'
        : 'h-8 px-2.5 text-xs gap-1.5';

  const variantCls =
    variant === 'panel'
      ? 'glass-panel text-slate-900 dark:text-slate-100'
      : variant === 'inline'
        ? 'bg-slate-900/[0.06] dark:bg-white/[0.06] border border-transparent text-slate-800 dark:text-slate-100 hover:bg-slate-900/[0.09] dark:hover:bg-white/[0.10]'
        : 'glass-subtle text-slate-900 dark:text-slate-100';

  return (
    <Select.Root
      value={encodeVal(value)}
      onValueChange={(next) => onValueChange(decodeVal(next))}
      disabled={disabled}
    >
      <Select.Trigger
        aria-label={ariaLabel}
        title={title}
        className={`app-select-trigger inline-flex items-center justify-between rounded-lg font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-50 ${sizeCls} ${variantCls} ${className}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-left">
          {prefix && (
            <span className="shrink-0 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {prefix}
            </span>
          )}
          <span className="min-w-0 truncate">
            <Select.Value placeholder={placeholder} />
          </span>
        </span>
        <Select.Icon className="shrink-0 text-slate-500 dark:text-slate-400">
          <ChevronDown className="h-3.5 w-3.5" />
        </Select.Icon>
      </Select.Trigger>

      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={6}
          align={align}
          collisionPadding={12}
          className={`app-select-content glass-overlay z-[140] max-h-72 min-w-[var(--radix-select-trigger-width)] max-w-[min(92vw,360px)] overflow-hidden rounded-xl p-1 shadow-2xl ${contentClassName}`}
        >
          <Select.ScrollUpButton className="flex h-5 cursor-default items-center justify-center text-slate-500 dark:text-slate-400">
            <ChevronUp className="h-3.5 w-3.5" />
          </Select.ScrollUpButton>
          <Select.Viewport className="max-h-64 overflow-y-auto p-0.5">
            {options.map((opt) => (
              <Select.Item
                key={opt.value === '' ? EMPTY_SELECT_SENTINEL : opt.value}
                value={encodeVal(opt.value)}
                disabled={opt.disabled}
                className="app-select-item relative flex cursor-pointer select-none items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-40 dark:text-slate-100"
              >
                <Select.ItemText>{opt.label}</Select.ItemText>
                <Select.ItemIndicator className="accent-text shrink-0">
                  <Check className="h-3.5 w-3.5" />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
          <Select.ScrollDownButton className="flex h-5 cursor-default items-center justify-center text-slate-500 dark:text-slate-400">
            <ChevronDown className="h-3.5 w-3.5" />
          </Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
};

interface AppSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}

export const AppSwitch: React.FC<AppSwitchProps> = ({
  checked,
  onCheckedChange,
  ariaLabel,
  disabled = false,
}) => {
  return (
    <Switch.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-50 ${
        checked
          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]'
          : 'border-slate-300 bg-slate-300/70 dark:border-white/20 dark:bg-white/15'
      }`}
    >
      <Switch.Thumb
        className={`pointer-events-none block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
        }`}
      />
    </Switch.Root>
  );
};

export interface AppTabItem {
  value: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
}

interface AppTabsProps {
  value: string;
  onValueChange: (val: string) => void;
  items: AppTabItem[];
  className?: string;
}

export const AppTabs: React.FC<AppTabsProps> = ({
  value,
  onValueChange,
  items,
  className = '',
}) => {
  const layoutId = useId();
  return (
    <Tabs.Root value={value} onValueChange={onValueChange} className={className}>
      <Tabs.List className="glass-subtle inline-flex items-center gap-1 rounded-xl p-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = value === item.value;
          return (
            <Tabs.Trigger
              key={item.value}
              value={item.value}
              className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors focus:outline-none whitespace-nowrap ${
                active
                  ? 'font-semibold text-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={`app-tabs-${layoutId}`}
                  className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-white/15"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                <span>{item.label}</span>
              </span>
            </Tabs.Trigger>
          );
        })}
      </Tabs.List>
    </Tabs.Root>
  );
};

// -----------------------------------------------------------------------------
// Local Account Bar (No email/login — pure local profile + integrated Settings)
// -----------------------------------------------------------------------------

interface AccountBarProps {
  lang: Language;
  profile?: UserProfile;
  level: number;
  xp: number;
  streak: number;
  goalTitle?: string;
  isDark?: boolean;
  soundMuted?: boolean;
  onToggleLanguage?: () => void;
  onToggleTheme?: () => void;
  onToggleMute?: () => void;
  onUpdateProfile: (profile: UserProfile | null) => void;
  onOpenSetup: () => void;
  onOpenSettings: () => void;
  settingsLabel: string;
  trigger?: React.ReactNode;
  popoverSide?: 'top' | 'right' | 'bottom' | 'left';
  popoverAlign?: 'start' | 'center' | 'end';
  hideSettingsGear?: boolean;
  setupIncomplete?: boolean;
  workspaceStatusText?: string;
}

function getInitials(name?: string, fallback = 'S'): string {
  const clean = (name || '').trim();
  if (!clean) return fallback;
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const AccountBar: React.FC<AccountBarProps> = ({
  lang,
  profile,
  level,
  xp,
  streak,
  goalTitle,
  isDark = true,
  soundMuted = false,
  onToggleLanguage,
  onToggleTheme,
  onToggleMute,
  onUpdateProfile,
  onOpenSetup,
  onOpenSettings,
  settingsLabel,
  trigger,
  popoverSide = 'bottom',
  popoverAlign = 'end',
  hideSettingsGear = false,
  setupIncomplete = false,
  workspaceStatusText,
}) => {
  const isSi = lang === 'si';
  const [open, setOpen] = useState(false);
  const [draftName, setDraftName] = useState(profile?.displayName || '');
  const [draftTrack, setDraftTrack] = useState(profile?.targetTrackNote || '');
  const [draftBio, setDraftBio] = useState(profile?.bio || '');
  const [draftWeight, setDraftWeight] = useState(
    profile?.bodyWeightKg ? String(profile.bodyWeightKg) : ''
  );
  const [draftAvatar, setDraftAvatar] = useState<string | undefined>(profile?.avatarDataUrl);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setDraftName(profile?.displayName || '');
      setDraftTrack(profile?.targetTrackNote || '');
      setDraftBio(profile?.bio || '');
      setDraftWeight(profile?.bodyWeightKg ? String(profile.bodyWeightKg) : '');
      setDraftAvatar(profile?.avatarDataUrl);
      setAvatarError(null);
    }
  }, [
    open,
    profile?.displayName,
    profile?.targetTrackNote,
    profile?.bio,
    profile?.bodyWeightKg,
    profile?.avatarDataUrl,
  ]);

  const displayName = profile?.displayName?.trim() || (isSi ? 'ශිෂ්‍යයා' : 'Scholar');
  const initials = getInitials(profile?.displayName, isSi ? 'ශි' : 'S');

  const commitProfileFields = (nextAvatar: string | undefined) => {
    const cleanName = draftName.trim().slice(0, 40);
    const cleanTrack = draftTrack.trim().slice(0, 80);
    const cleanBio = draftBio.trim().slice(0, 140);
    const rawW = Number(draftWeight.trim());
    const cleanWeight =
      draftWeight.trim() !== '' && Number.isFinite(rawW) && rawW >= 25 && rawW <= 250
        ? Math.round(rawW * 10) / 10
        : undefined;
    if (!cleanName && !cleanTrack && !cleanBio && cleanWeight === undefined && !nextAvatar) {
      onUpdateProfile(null);
    } else {
      onUpdateProfile({
        displayName: cleanName || undefined,
        targetTrackNote: cleanTrack || undefined,
        bio: cleanBio || undefined,
        bodyWeightKg: cleanWeight,
        avatarDataUrl: nextAvatar || undefined,
      });
    }
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      const nextUrl = await processAvatarImageFile(file);
      setDraftAvatar(nextUrl);
      commitProfileFields(nextUrl);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Unable to load photo.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = () => {
    setDraftAvatar(undefined);
    setAvatarError(null);
    commitProfileFields(undefined);
  };

  const commitDraft = () => {
    commitProfileFields(draftAvatar);
    setOpen(false);
  };

  const defaultTrigger = (
    <button
      type="button"
      data-testid="btn-account-menu"
      className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-slate-700 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white transition-colors whitespace-nowrap"
      title={isSi ? 'ගිණුම හා ඉක්මන් පාලන' : 'Account & Profile'}
    >
      {profile?.avatarDataUrl ? (
        <img
          src={profile.avatarDataUrl}
          alt={displayName}
          className="h-5 w-5 rounded-full object-cover ring-1 ring-white/25 shrink-0"
        />
      ) : (
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-primary)] font-mono text-[10px] font-bold text-white shrink-0">
          {initials}
        </span>
      )}
      <span className="hidden max-w-[92px] truncate sm:inline">{displayName}</span>
      <ChevronDown className="h-3 w-3 text-slate-400 shrink-0" />
    </button>
  );

  return (
    <div className={trigger ? 'w-full' : 'inline-flex items-center gap-0.5 shrink-0'}>
      <AppPopover
        open={open}
        onOpenChange={setOpen}
        side={popoverSide}
        align={popoverAlign}
        widthClass="w-80 sm:w-96"
        trigger={trigger || defaultTrigger}
      >
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200/60 pb-3 dark:border-white/10">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                {draftAvatar ? (
                  <img
                    src={draftAvatar}
                    alt={displayName}
                    className="h-12 w-12 rounded-full object-cover ring-2 ring-[var(--accent-primary)]/50"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-primary)] font-mono text-sm font-bold text-white">
                    {initials}
                  </div>
                )}
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={() => fileInputRef.current?.click()}
                  title={isSi ? 'පැතිකඩ ඡායාරූපය එක් කරන්න' : 'Upload profile photo'}
                  aria-label={isSi ? 'පැතිකඩ ඡායාරූපය එක් කරන්න' : 'Upload profile photo'}
                  className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-white/80 bg-slate-900 text-white shadow-md hover:bg-[var(--accent-primary)] dark:border-slate-900"
                >
                  <Camera className="h-2.5 w-2.5" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleAvatarSelected}
                  className="hidden"
                />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  {displayName}
                </div>
                <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {profile?.targetTrackNote || goalTitle || (isSi ? 'පෞද්ගලික අධ්‍යයන ගිණුම' : 'Local Study Workspace')}
                </div>
                <div className="mt-1 flex items-center gap-2 text-[10px]">
                  <button
                    type="button"
                    disabled={avatarBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="accent-text font-medium hover:underline"
                  >
                    {avatarBusy
                      ? isSi ? 'සැකසෙමින්...' : 'Processing...'
                      : draftAvatar
                        ? isSi ? 'ඡායාරූපය වෙනස් කරන්න' : 'Change photo'
                        : isSi ? 'ඡායාරූපයක් එක් කරන්න' : 'Add photo'}
                  </button>
                  {draftAvatar && (
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      className="inline-flex items-center gap-0.5 text-rose-500 hover:underline"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                      {isSi ? 'ඉවත්' : 'Remove'}
                    </button>
                  )}
                </div>
              </div>
            </div>
            <span
              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0"
              title={isSi ? 'මෙම උපාංගයේ පමණක් සුරැකේ' : 'Stored strictly on this device'}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {workspaceStatusText || (isSi ? 'පෞද්ගලික' : 'Local')}
            </span>
          </div>
          {avatarError && (
            <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-400">
              {avatarError}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="glass-subtle rounded-lg px-2 py-1.5">
              <div className="flex items-center justify-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                <GraduationCap className="h-3 w-3" />
                <span>{isSi ? 'මට්ටම' : 'Level'}</span>
              </div>
              <div className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                Lv {level}
              </div>
            </div>
            <div className="glass-subtle rounded-lg px-2 py-1.5">
              <div className="flex items-center justify-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                <Trophy className="h-3 w-3" />
                <span>XP</span>
              </div>
              <div className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                {xp.toLocaleString()}
              </div>
            </div>
            <div className="glass-subtle rounded-lg px-2 py-1.5">
              <div className="flex items-center justify-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                <Flame className="h-3 w-3 text-amber-500" />
                <span>{isSi ? 'අඛණ්ඩ' : 'Streak'}</span>
              </div>
              <div className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                {streak}{isSi ? 'දි' : 'd'}
              </div>
            </div>
          </div>

          {(onToggleLanguage || onToggleTheme || onToggleMute) && (
            <div className="grid grid-cols-3 gap-1.5 border-y border-slate-200/60 py-2.5 dark:border-white/10">
              {onToggleLanguage && (
                <button
                  type="button"
                  onClick={onToggleLanguage}
                  className="glass-subtle inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
                >
                  <Languages className="h-3.5 w-3.5" />
                  <span>{isSi ? 'English' : 'සිංහල'}</span>
                </button>
              )}
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="glass-subtle inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
                >
                  {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                  <span>{isDark ? (isSi ? 'ආලෝක' : 'Light') : (isSi ? 'අඳුරු' : 'Dark')}</span>
                </button>
              )}
              {onToggleMute && (
                <button
                  type="button"
                  onClick={onToggleMute}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                    soundMuted
                      ? 'bg-amber-500/15 text-amber-500'
                      : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
                  }`}
                >
                  {soundMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  <span>{soundMuted ? (isSi ? 'නිහඬයි' : 'Muted') : (isSi ? 'ශබ්දය' : 'Sound')}</span>
                </button>
              )}
            </div>
          )}

          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-[1fr_92px] gap-2">
              <label className="block font-medium text-slate-700 dark:text-slate-300">
                {isSi ? 'ඔබේ නම' : 'Display Name'}
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder={isSi ? 'උදා: කසුන් පෙරේරා' : 'e.g., Kasun Perera'}
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/85 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/70 dark:text-slate-100"
                />
              </label>
              <label className="block font-medium text-slate-700 dark:text-slate-300">
                {isSi ? 'බර (kg)' : 'Weight (kg)'}
                <input
                  type="number"
                  min={25}
                  max={250}
                  step="0.5"
                  value={draftWeight}
                  onChange={(e) => setDraftWeight(e.target.value)}
                  placeholder="68"
                  className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/85 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/70 dark:text-slate-100"
                />
              </label>
            </div>
            <label className="block font-medium text-slate-700 dark:text-slate-300">
              {isSi ? 'ඉලක්ක විභාග සටහන' : 'Exam / Track Target'}
              <input
                type="text"
                value={draftTrack}
                onChange={(e) => setDraftTrack(e.target.value)}
                placeholder={isSi ? 'උදා: 2027 භෞතික විද්‍යා අංශය' : 'e.g., 2027 Physical Science'}
                className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/85 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/70 dark:text-slate-100"
              />
            </label>
            <label className="block font-medium text-slate-700 dark:text-slate-300">
              {isSi ? 'පෞද්ගලික අධ්‍යයන සටහන' : 'Bio / Study Note'}
              <input
                type="text"
                value={draftBio}
                onChange={(e) => setDraftBio(e.target.value)}
                placeholder={isSi ? 'උදා: දිනපතා පසුගිය ප්‍රශ්න පත්‍ර 2ක්...' : 'e.g., Daily past paper discipline...'}
                className="mt-1 w-full rounded-lg border border-slate-300/70 bg-white/85 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/70 dark:text-slate-100"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-3 dark:border-white/10">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="btn-open-setup"
                onClick={() => {
                  setOpen(false);
                  onOpenSetup();
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                  setupIncomplete
                    ? 'border border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
                }`}
              >
                <Compass className="h-3 w-3" />
                {setupIncomplete
                  ? isSi ? 'සැකසුම සම්පූර්ණ කරන්න' : 'Academic Setup'
                  : isSi ? 'අධ්‍යයන සැකසීම' : 'Academic Setup'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenSettings();
                }}
                className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
              >
                <Settings className="h-3 w-3" />
                {isSi ? 'සැකසුම්' : 'Settings'}
              </button>
            </div>
            <button
              type="button"
              onClick={commitDraft}
              className="accent-btn rounded-lg px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap"
            >
              {isSi ? 'සුරකින්න' : 'Save'}
            </button>
          </div>
        </div>
      </AppPopover>

      {!hideSettingsGear && (
        <button
          type="button"
          data-testid="btn-settings"
          onClick={onOpenSettings}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white transition-colors"
          aria-label={settingsLabel}
          title={settingsLabel}
        >
          <Settings className="h-4 w-4" />
        </button>
      )}
    </div>
  );
};
