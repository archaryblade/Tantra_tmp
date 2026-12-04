import React, { useState } from 'react';
import {
  Check,
  Layers,
  LayoutTemplate,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import { motion } from 'motion/react';
import type {
  AccentId,
  AnimationLevel,
  CornerRadiusPreset,
  CustomGlowItem,
  FontPresetId,
  InterfaceStyleId,
  ThemeId,
  UiAppearanceSettings,
  UiDensityPreset,
} from '../../types.ts';
import {
  ACCENTS,
  INTERFACE_STYLES,
  THEMES,
  getAccentMetaI18n,
  getInterfaceStyleMetaI18n,
  getThemeMetaI18n,
} from '../../lib/themes.ts';
import { useI18n } from '../../hooks/useI18n.ts';

interface SettingsThemesPaletteSectionProps {
  appearance: UiAppearanceSettings;
  onUpdateAppearance: (patch: Partial<UiAppearanceSettings>) => void;
}

export const SettingsThemesPaletteSection: React.FC<SettingsThemesPaletteSectionProps> = ({
  appearance,
  onUpdateAppearance,
}) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';

  const [themeFilter, setThemeFilter] = useState<'all' | 'dark' | 'light'>('all');
  const [newGlowColor, setNewGlowColor] = useState('#3b82f6');

  const allThemes = Object.values(THEMES);
  const themeList = allThemes.filter((tm) =>
    themeFilter === 'all' ? true : themeFilter === 'dark' ? tm.isDark : !tm.isDark
  );
  const accentList = Object.values(ACCENTS);

  return (
    <>
      {/* Visual Style Selector */}
      <div>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="section-heading">
            <LayoutTemplate className="h-4 w-4 accent-text" />
            <span>{isSi ? 'දෘශ්‍ය ශෛලිය' : 'Visual Style'}</span>
          </div>
          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
            {INTERFACE_STYLES.length} {isSi ? 'විකල්ප' : 'styles'}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {INTERFACE_STYLES.map((styleMeta) => {
            const active = (appearance.interfaceStyle || 'notebook_sheet') === styleMeta.id;
            const meta = getInterfaceStyleMetaI18n(styleMeta.id, lang);
            return (
              <button
                key={styleMeta.id}
                type="button"
                onClick={() =>
                  onUpdateAppearance({ interfaceStyle: styleMeta.id as InterfaceStyleId })
                }
                className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-all focus:outline-none ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                    : 'glass-subtle hover:brightness-110'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {meta.name}
                  </span>
                  {active && <Check className="accent-text h-3.5 w-3.5 shrink-0" />}
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  {meta.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Manual Ambient Color Glows Builder */}
        {(() => {
          const glows = appearance.customGlows || [];
          const maxGlows = 8;
          const presetColors = [
            '#3b82f6',
            '#10b981',
            '#8b5cf6',
            '#f43f5e',
            '#f59e0b',
            '#06b6d4',
            '#ec4899',
            '#84cc16',
          ];
          const addGlow = (color: string) => {
            if (glows.length >= maxGlows) return;
            const idx = glows.length;
            const defaultSpots = [
              { x: 18, y: 22, size: 54 },
              { x: 82, y: 28, size: 52 },
              { x: 52, y: 78, size: 58 },
              { x: 24, y: 74, size: 48 },
              { x: 76, y: 76, size: 50 },
              { x: 50, y: 20, size: 46 },
              { x: 12, y: 50, size: 48 },
              { x: 88, y: 52, size: 48 },
            ];
            const spot = defaultSpots[idx % defaultSpots.length];
            const next: CustomGlowItem = {
              id: `glow_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
              color,
              opacity: 42,
              size: spot.size,
              x: spot.x,
              y: spot.y,
            };
            onUpdateAppearance({ customGlows: [...glows, next] });
          };
          const updateGlow = (id: string, patch: Partial<CustomGlowItem>) => {
            onUpdateAppearance({
              customGlows: glows.map((g) => (g.id === id ? { ...g, ...patch } : g)),
            });
          };
          const removeGlow = (id: string) => {
            onUpdateAppearance({
              customGlows: glows.filter((g) => g.id !== id),
            });
          };
          const addTrio = () => {
            onUpdateAppearance({
              customGlows: [
                { id: `glow_${Date.now().toString(36)}_1`, color: '#3b82f6', opacity: 42, size: 56, x: 18, y: 20 },
                { id: `glow_${Date.now().toString(36)}_2`, color: '#8b5cf6', opacity: 38, size: 54, x: 82, y: 26 },
                { id: `glow_${Date.now().toString(36)}_3`, color: '#06b6d4', opacity: 34, size: 58, x: 52, y: 80 },
              ],
            });
          };

          return (
            <div className="glass-subtle mt-3 rounded-xl border p-3.5 space-y-3">
              <div className="row-between">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <Sparkles className="h-3.5 w-3.5 accent-text" />
                    <span>{isSi ? 'පසුබිම් වර්ණ දීප්ති (Ambient Glows)' : 'Ambient Color Glows'}</span>
                    <span className="font-mono text-[10px] font-normal text-slate-500 dark:text-slate-400">
                      {glows.length}/{maxGlows}
                    </span>
                  </div>
                  <p className="muted-2xs mt-0.5">
                    {isSi
                      ? 'ඕනෑම දෘශ්‍ය ශෛලියක් පිටුපසින් අභිරුචි වර්ණ දීප්ති බෝල එක් කර පිහිටීම හා ප්‍රමාණය සකසන්න.'
                      : 'Add manual colored glow blobs behind panels in any visual style and tune position, size, and intensity.'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={addTrio}
                    className="glass-panel rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
                  >
                    {isSi ? 'ත්‍රිත්ව පෙරසැකසුම' : 'Add Trio'}
                  </button>
                  {glows.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateAppearance({ customGlows: [] })}
                      className="glass-panel rounded-lg px-2.5 py-1 text-[11px] font-medium text-rose-500 hover:brightness-110 whitespace-nowrap"
                    >
                      {t('common.clear')}
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Color Palette + Custom Picker */}
              <div className="row-wrap">
                <div className="flex flex-wrap items-center gap-1.5">
                  {presetColors.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      disabled={glows.length >= maxGlows}
                      onClick={() => addGlow(hex)}
                      title={isSi ? `${hex} දීප්තිය එක් කරන්න` : `Add ${hex} glow`}
                      aria-label={`Add ${hex} glow`}
                      className="h-6 w-6 rounded-full border border-white/40 shadow-xs transition-transform hover:scale-110 disabled:cursor-not-allowed disabled:opacity-40"
                      style={{
                        background: hex,
                        boxShadow: `0 0 10px ${hex}66`,
                      }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5 pl-1">
                  <input
                    type="color"
                    value={newGlowColor}
                    onChange={(e) => setNewGlowColor(e.target.value)}
                    aria-label={isSi ? 'අභිරුචි දීප්ති වර්ණය' : 'Custom glow color'}
                    className="h-7 w-8 cursor-pointer rounded border border-slate-300/60 bg-transparent p-0.5 dark:border-white/15"
                  />
                  <button
                    type="button"
                    disabled={glows.length >= maxGlows}
                    onClick={() => addGlow(newGlowColor)}
                    className="accent-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{isSi ? 'දීප්තියක් එක් කරන්න' : 'Add Glow'}</span>
                  </button>
                </div>
              </div>

              {/* Active Glows List */}
              {glows.length > 0 && (
                <div className="space-y-2 pt-1">
                  {glows.map((glow, idx) => (
                    <div
                      key={glow.id}
                      className="rounded-xl border border-slate-200/60 bg-white/40 p-2.5 dark:border-white/10 dark:bg-black/20"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={glow.color}
                            onChange={(e) => updateGlow(glow.id, { color: e.target.value })}
                            aria-label={isSi ? `දීප්තිය ${idx + 1} වර්ණය` : `Glow ${idx + 1} color`}
                            className="h-6 w-7 cursor-pointer rounded border border-slate-300/60 bg-transparent p-0.5 dark:border-white/15"
                          />
                          <span className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                            #{idx + 1} · {glow.color.toUpperCase()}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeGlow(glow.id)}
                          aria-label={isSi ? `දීප්තිය ${idx + 1} ඉවත් කරන්න` : `Remove glow ${idx + 1}`}
                          className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
                        <label className="text-[10px] text-slate-600 dark:text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isSi ? 'තීව්‍රතාව' : 'Opacity'}</span>
                            <span>{glow.opacity}%</span>
                          </div>
                          <input
                            type="range"
                            min={10}
                            max={80}
                            value={glow.opacity}
                            onChange={(e) =>
                              updateGlow(glow.id, { opacity: Number(e.target.value) })
                            }
                            className="mt-1 w-full"
                          />
                        </label>
                        <label className="text-[10px] text-slate-600 dark:text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isSi ? 'ප්‍රමාණය' : 'Size'}</span>
                            <span>{glow.size}%</span>
                          </div>
                          <input
                            type="range"
                            min={25}
                            max={90}
                            value={glow.size}
                            onChange={(e) =>
                              updateGlow(glow.id, { size: Number(e.target.value) })
                            }
                            className="mt-1 w-full"
                          />
                        </label>
                        <label className="text-[10px] text-slate-600 dark:text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>X</span>
                            <span>{glow.x}%</span>
                          </div>
                          <input
                            type="range"
                            min={5}
                            max={95}
                            value={glow.x}
                            onChange={(e) =>
                              updateGlow(glow.id, { x: Number(e.target.value) })
                            }
                            className="mt-1 w-full"
                          />
                        </label>
                        <label className="text-[10px] text-slate-600 dark:text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>Y</span>
                            <span>{glow.y}%</span>
                          </div>
                          <input
                            type="range"
                            min={5}
                            max={95}
                            value={glow.y}
                            onChange={(e) =>
                              updateGlow(glow.id, { y: Number(e.target.value) })
                            }
                            className="mt-1 w-full"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* One-Click Mood Presets */}
      <div className="border-t border-slate-200/60 pt-4 dark:border-white/10">
        <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <Sparkles className="h-4 w-4 accent-text" />
          <span>{isSi ? 'පෙරසැකසුම්' : 'Presets'}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              {
                id: 'matte_sidebar',
                label: isSi ? 'මැට් පාඨක' : 'Matte Reader',
                sub: isSi ? 'මැට් ස්ලේට් · වම් පැති තීරුව' : 'Matte Slate · Left sidebar',
                patch: {
                  interfaceStyle: 'matte_sidebar' as InterfaceStyleId,
                  themeId: 'matte_slate' as ThemeId,
                  accentId: 'slate' as AccentId,
                  customAccentHex: '',
                  solidMode: false,
                  glassBlur: 0,
                  cardOpacity: 96,
                  overlayOpacity: 98,
                  borderStrength: 30,
                  specularRim: false,
                  fontPreset: 'outfit' as FontPresetId,
                },
              },
              {
                id: 'notebook_sheet',
                label: isSi ? 'දිනපොත් පත්‍රය' : 'Notebook Sheet',
                sub: isSi ? 'තීරු 3 · 10මි කාල ජාලය' : '3-Col · 10-min grid',
                patch: {
                  interfaceStyle: 'notebook_sheet' as InterfaceStyleId,
                  themeId: 'matte_slate' as ThemeId,
                  accentId: 'violet' as AccentId,
                  customAccentHex: '',
                  solidMode: true,
                  glassBlur: 0,
                  cardOpacity: 98,
                  overlayOpacity: 98,
                  borderStrength: 35,
                  specularRim: false,
                  fontPreset: 'jakarta' as FontPresetId,
                },
              },
              {
                id: 'bento_telemetry',
                label: isSi ? 'බෙන්ටෝ ටෙලිමෙට්‍රි' : 'Telemetry Bento',
                sub: isSi ? '#0b0c0e · කොටස් මීටර' : '#0b0c0e · Segmented meters',
                patch: {
                  interfaceStyle: 'bento_telemetry' as InterfaceStyleId,
                  themeId: 'obsidian' as ThemeId,
                  accentId: 'cyan' as AccentId,
                  customAccentHex: '',
                  solidMode: false,
                  glassBlur: 10,
                  cardOpacity: 90,
                  overlayOpacity: 96,
                  borderStrength: 45,
                  specularRim: true,
                  fontPreset: 'outfit' as FontPresetId,
                },
              },
              {
                id: 'swiss_editorial',
                label: isSi ? 'ස්විස් සංස්කරණ' : 'Swiss Editorial',
                sub: isSi ? 'Fraunces සෙරිෆ් · රේඛා' : 'Fraunces · Hairlines only',
                patch: {
                  interfaceStyle: 'swiss_editorial' as InterfaceStyleId,
                  themeId: 'daylight' as ThemeId,
                  accentId: 'slate' as AccentId,
                  customAccentHex: '',
                  solidMode: true,
                  glassBlur: 0,
                  cardOpacity: 98,
                  overlayOpacity: 100,
                  borderStrength: 35,
                  specularRim: false,
                  fontPreset: 'editorial' as FontPresetId,
                },
              },
            ]
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onUpdateAppearance(p.patch)}
              className="glass-subtle rounded-xl border p-2.5 text-left transition-all hover:brightness-110"
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {p.label}
              </div>
              <div className="muted-2xs mt-0.5">
                {p.sub}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Compact Color Themes */}
      <div className="border-t border-slate-200/60 pt-4 dark:border-white/10">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="section-heading">
            <Palette className="h-4 w-4 accent-text" />
            <span>
              {isSi ? `තේමා (${allThemes.length})` : `Themes (${allThemes.length})`}
            </span>
          </div>
          <div className="glass-subtle flex items-center gap-1 rounded-lg p-1 text-xs">
            {(
              [
                ['all', isSi ? `සියල්ල (${allThemes.length})` : `All (${allThemes.length})`],
                [
                  'dark',
                  isSi
                    ? `අඳුරු (${allThemes.filter((x) => x.isDark).length})`
                    : `Dark (${allThemes.filter((x) => x.isDark).length})`,
                ],
                [
                  'light',
                  isSi
                    ? `ආලෝක (${allThemes.filter((x) => !x.isDark).length})`
                    : `Light (${allThemes.filter((x) => !x.isDark).length})`,
                ],
              ] as const
            ).map(([k, lbl]) => {
              const active = themeFilter === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setThemeFilter(k)}
                  className={`relative rounded-md px-2.5 py-1 font-medium transition-colors focus:outline-none whitespace-nowrap ${
                    active
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={appearance.animations === 'reduced' ? undefined : 'settings-theme-filter-pill'}
                      className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-white/15"
                    />
                  )}
                  <span className="relative z-10">{lbl}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {themeList.map((tm) => {
            const active = appearance.themeId === tm.id;
            const meta = getThemeMetaI18n(tm.id as ThemeId, lang);
            return (
              <button
                key={tm.id}
                type="button"
                title={meta.subtitle}
                onClick={() =>
                  onUpdateAppearance({
                    themeId: tm.id as ThemeId,
                    accentId: tm.defaultAccent,
                  })
                }
                className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-all focus:outline-none ${
                  active
                    ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]'
                    : 'border-slate-300/60 hover:brightness-110 dark:border-white/10'
                }`}
                style={{
                  backgroundColor: `rgba(${tm.surfaceRgb}, 0.88)`,
                  color: tm.isDark ? '#f8fafc' : '#0f172a',
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold">{meta.name}</div>
                  <div className="mt-1 flex items-center gap-1">
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-white/20 shrink-0"
                      style={{ backgroundColor: tm.bgHex }}
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-white/20 shrink-0"
                      style={{ background: tm.wp1 }}
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-white/20 shrink-0"
                      style={{ background: tm.wp2 }}
                    />
                    <span className="ml-1 font-mono text-[10px] opacity-65">
                      {tm.isDark ? (isSi ? 'අඳුරු' : 'Dark') : isSi ? 'ආලෝක' : 'Light'}
                    </span>
                  </div>
                </div>
                {active && <Check className="accent-text h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Accent Colors */}
      <div className="border-t border-slate-200/60 pt-4 dark:border-white/10">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="section-heading">
            <Sparkles className="h-4 w-4 accent-text" />
            <span>{t('settings.accent')}</span>
          </div>
          {appearance.customAccentHex && (
            <button
              type="button"
              onClick={() => onUpdateAppearance({ customAccentHex: '' })}
              className="text-xs font-medium text-slate-500 hover:underline dark:text-slate-400"
            >
              {isSi
                ? `අභිරුචි වර්ණය ඉවත් කරන්න (${appearance.customAccentHex})`
                : `Reset Custom (${appearance.customAccentHex})`}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {accentList.map((a) => {
            const active = !appearance.customAccentHex && appearance.accentId === a.id;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() =>
                  onUpdateAppearance({ accentId: a.id as AccentId, customAccentHex: '' })
                }
                className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                    : 'glass-subtle text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: a.hoverHex }}
                  />
                  <span className="truncate">{getAccentMetaI18n(a.id as AccentId, lang)}</span>
                </span>
                {active && <Check className="accent-text h-3 w-3 shrink-0" />}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-slate-200/50 px-3 py-2.5 dark:border-white/10">
          <div>
            <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
              {isSi ? 'අභිරුචි උප වර්ණය' : 'Custom Accent Hex Color'}
            </div>
            <div className="muted-2xs">
              {isSi
                ? 'බොත්තම්, වළලු හා ප්‍රගති තීරු සඳහා ඕනෑම වර්ණයක් තෝරන්න'
                : 'Pick any custom highlight hue across buttons, rings & bars'}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label={isSi ? 'අභිරුචි උප වර්ණය' : 'Custom accent color'}
              value={
                appearance.customAccentHex ||
                ACCENTS[appearance.accentId]?.hex ||
                '#2563eb'
              }
              onChange={(e) => onUpdateAppearance({ customAccentHex: e.target.value })}
              className="h-8 w-11 cursor-pointer rounded border border-slate-300/60 bg-transparent p-0.5 dark:border-white/15"
            />
          </div>
        </div>
      </div>

      {/* Typography & Font Style */}
      <div className="border-t border-slate-200/60 pt-5 dark:border-white/10">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <Type className="h-4 w-4 accent-text" />
          <span>{isSi ? 'අකුරු විලාසය' : 'Typography'}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              [
                'outfit',
                isSi ? 'නවීන ජ්‍යාමිතික' : 'Outfit Modern',
                isSi ? 'පිරිසිදු නවීන සංදර්ශන අකුරු' : 'Clean geometric display',
              ],
              [
                'jakarta',
                isSi ? 'ස්ටුඩියෝ පැහැදිලි' : 'Jakarta Studio',
                isSi ? 'තියුණු පැහැදිලි අතුරුමුහුණත' : 'Tight crisp SaaS UI',
              ],
              [
                'editorial',
                isSi ? 'සම්භාව්‍ය සිරස්තල' : 'Fraunces Serif',
                isSi ? 'පුවත්පත් ශෛලියේ මාතෘකා' : 'Editorial headings',
              ],
              [
                'mono',
                isSi ? 'ඒක-පළල යතුරු' : 'JetBrains Mono',
                isSi ? 'පර්යන්ත පෙනුම සහිත අකුරු' : 'Full terminal look',
              ],
            ] as Array<[FontPresetId, string, string]>
          ).map(([val, lbl, sub]) => (
            <button
              key={val}
              type="button"
              onClick={() => onUpdateAppearance({ fontPreset: val })}
              className={`rounded-xl border p-2.5 text-left transition-colors ${
                (appearance.fontPreset || 'outfit') === val
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                  : 'glass-subtle text-slate-700 dark:text-slate-200'
              }`}
            >
              <div className="text-xs font-semibold">{lbl}</div>
              <div className="muted-2xs mt-0.5">
                {sub}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Glass & Surface Controls */}
      <div className="space-y-4 border-t border-slate-200/60 pt-5 dark:border-white/10">
        <div className="flex items-center justify-between gap-2">
          <div className="section-heading">
            <Layers className="h-4 w-4 accent-text" />
            <span>{isSi ? 'වීදුරු හා මතුපිට' : 'Glass & Surface'}</span>
          </div>
          <div className="glass-subtle flex items-center gap-1 rounded-lg p-1 shrink-0">
            {(
              [
                [false, isSi ? 'වීදුරු' : 'Glass'],
                [true, isSi ? 'ඝන' : 'Solid'],
              ] as const
            ).map(([solidVal, lbl]) => {
              const active = Boolean(appearance.solidMode) === solidVal;
              return (
                <button
                  key={String(solidVal)}
                  type="button"
                  onClick={() => onUpdateAppearance({ solidMode: solidVal })}
                  className={`relative rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none whitespace-nowrap ${
                    active
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={appearance.animations === 'reduced' ? undefined : 'settings-solid-pill'}
                      className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-white/15"
                    />
                  )}
                  <span className="relative z-10">{lbl}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
              <span>{isSi ? 'වීදුරු බොඳවීම' : 'Glass Blur'}</span>
              <span className="font-mono font-semibold tabular-nums">
                {appearance.solidMode
                  ? isSi
                    ? '0 පික්සල්'
                    : '0px'
                  : isSi
                    ? `${appearance.glassBlur} පික්සල්`
                    : `${appearance.glassBlur}px`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={28}
              step={2}
              disabled={appearance.solidMode}
              value={appearance.glassBlur}
              onChange={(e) => onUpdateAppearance({ glassBlur: Number(e.target.value) })}
              className="mt-2 w-full accent-[var(--accent-primary)] disabled:opacity-40"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
              <span>{isSi ? 'කාඩ්පත් පාරාන්ධතාව' : 'Card Opacity'}</span>
              <span className="font-mono font-semibold tabular-nums">
                {appearance.solidMode ? '98%' : `${appearance.cardOpacity}%`}
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={96}
              step={2}
              disabled={appearance.solidMode}
              value={appearance.cardOpacity}
              onChange={(e) => onUpdateAppearance({ cardOpacity: Number(e.target.value) })}
              className="mt-2 w-full accent-[var(--accent-primary)] disabled:opacity-40"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
              <span>{isSi ? 'උත්පතන සහ ආවරණ පාරාන්ධතාව' : 'Popup & Overlay Opacity'}</span>
              <span className="font-mono font-semibold tabular-nums">
                {appearance.solidMode ? '100%' : `${appearance.overlayOpacity ?? 96}%`}
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={100}
              step={2}
              disabled={appearance.solidMode}
              value={appearance.overlayOpacity ?? 96}
              onChange={(e) => onUpdateAppearance({ overlayOpacity: Number(e.target.value) })}
              className="mt-2 w-full accent-[var(--accent-primary)] disabled:opacity-40"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
              <span>{isSi ? 'පසුබිම් දීප්තිය' : 'Backdrop Brightness'}</span>
              <span className="font-mono font-semibold tabular-nums">
                {appearance.wallpaperOpacity}%
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={100}
              step={5}
              value={appearance.wallpaperOpacity}
              onChange={(e) =>
                onUpdateAppearance({ wallpaperOpacity: Number(e.target.value) })
              }
              className="mt-2 w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
              <span>{isSi ? 'අකුරු ප්‍රමාණය' : 'Text Scale'}</span>
              <span className="font-mono font-semibold tabular-nums">
                {appearance.fontScale || 100}%
              </span>
            </div>
            <input
              type="range"
              min={88}
              max={112}
              step={2}
              value={appearance.fontScale || 100}
              onChange={(e) => onUpdateAppearance({ fontScale: Number(e.target.value) })}
              className="mt-2 w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
              <span>{isSi ? 'වීදුරු දාර පැහැදිලි බව' : 'Glass Border Contrast'}</span>
              <span className="font-mono font-semibold tabular-nums">
                {appearance.borderStrength ?? 50}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={appearance.borderStrength ?? 50}
              onChange={(e) =>
                onUpdateAppearance({ borderStrength: Number(e.target.value) })
              }
              className="mt-2 w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200/50 px-3 py-2 dark:border-white/10 sm:col-span-2">
            <div>
              <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                {isSi ? 'ඉහළ දාර දිලිසීම' : 'Specular Edge Rim'}
              </div>
              <div className="muted-2xs">
                {isSi ? 'වීදුරු ඉහළ දාරයේ ආලෝක රේඛාව' : 'Top-edge frosted highlight'}
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateAppearance({ specularRim: !(appearance.specularRim !== false) })
              }
              className={`rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                appearance.specularRim !== false
                  ? 'accent-btn'
                  : 'glass-subtle text-slate-600 dark:text-slate-300'
              }`}
            >
              {appearance.specularRim !== false ? t('common.on') : t('common.off')}
            </button>
          </div>
        </div>

        {/* Corner Radius, Density & Animations */}
        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-3">
          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              {isSi ? 'කෙළවර වක්‍රතාව' : 'Corner Radius'}
            </div>
            <div className="glass-subtle grid grid-cols-3 gap-1 rounded-lg p-1">
              {(
                [
                  ['sharp', isSi ? 'තියුණු' : 'Sharp'],
                  ['balanced', isSi ? 'මැද' : 'Mid'],
                  ['soft', isSi ? 'මෘදු' : 'Soft'],
                ] as Array<[CornerRadiusPreset, string]>
              ).map(([val, lbl]) => {
                const active = (appearance.cornerRadius || 'balanced') === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onUpdateAppearance({ cornerRadius: val })}
                    className={`relative rounded py-1 text-xs font-medium transition-colors focus:outline-none whitespace-nowrap ${
                      active
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={appearance.animations === 'reduced' ? undefined : 'settings-radius-pill'}
                        className="absolute inset-0 rounded bg-white shadow-xs dark:bg-white/15"
                      />
                    )}
                    <span className="relative z-10">{lbl}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              {isSi ? 'කාඩ්පත් ඝනත්වය' : 'Card Density'}
            </div>
            <div className="glass-subtle grid grid-cols-2 gap-1 rounded-lg p-1">
              {(
                [
                  ['comfortable', isSi ? 'සුවපහසු' : 'Comfy'],
                  ['compact', isSi ? 'සංයුක්ත' : 'Compact'],
                ] as Array<[UiDensityPreset, string]>
              ).map(([val, lbl]) => {
                const active = (appearance.uiDensity || 'comfortable') === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onUpdateAppearance({ uiDensity: val })}
                    className={`relative rounded py-1 text-xs font-medium transition-colors focus:outline-none whitespace-nowrap ${
                      active
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={appearance.animations === 'reduced' ? undefined : 'settings-density-pill'}
                        className="absolute inset-0 rounded bg-white shadow-xs dark:bg-white/15"
                      />
                    )}
                    <span className="relative z-10">{lbl}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              {isSi ? 'චලන ස්වභාවය' : 'Motion Feel'}
            </div>
            <div className="glass-subtle grid grid-cols-3 gap-1 rounded-lg p-1">
              {(
                [
                  ['expressive', isSi ? 'සජීවී' : 'Pop'],
                  ['smooth', isSi ? 'සුමට' : 'Smooth'],
                  ['reduced', t('common.off')],
                ] as Array<[AnimationLevel, string]>
              ).map(([val, lbl]) => {
                const active = appearance.animations === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onUpdateAppearance({ animations: val })}
                    className={`relative rounded py-1 text-xs font-medium transition-colors focus:outline-none whitespace-nowrap ${
                      active
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={appearance.animations === 'reduced' ? undefined : 'settings-anim-pill'}
                        className="absolute inset-0 rounded bg-white shadow-xs dark:bg-white/15"
                      />
                    )}
                    <span className="relative z-10">{lbl}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
