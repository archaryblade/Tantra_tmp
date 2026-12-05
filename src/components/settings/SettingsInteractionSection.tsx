import React from 'react';
import {
  Check,
  Crosshair,
  MousePointer,
  PanelBottom,
  Sliders,
} from 'lucide-react';
import { motion } from 'motion/react';
import type {
  ClickSparkColorId,
  CursorStyleId,
  DockScope,
  MenuBarConfig,
  UiAppearanceSettings,
  WorklogDB,
} from '../../types.ts';
import { DEFAULT_APPEARANCE } from '../../lib/themes.ts';
import { getVisibleToolPlugins } from '../../tools/index.ts';
import { type I18nKey } from '../../lib/i18n.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { AppSwitch } from '../ui.tsx';

interface SettingsInteractionSectionProps {
  appearance: UiAppearanceSettings;
  db: WorklogDB;
  onUpdateAppearance: (patch: Partial<UiAppearanceSettings>) => void;
}

export const SettingsInteractionSection: React.FC<SettingsInteractionSectionProps> = ({
  appearance,
  db,
  onUpdateAppearance,
}) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';

  return (
    <>
      {/* Cursor Style Selector + Smart Snap Options */}
      {(() => {
        const activeCursor: CursorStyleId =
          appearance.cursorStyle ||
          (appearance.snapCursor?.enabled ? 'snap' : 'system');
        const sc = {
          ...(DEFAULT_APPEARANCE.snapCursor!),
          ...appearance.snapCursor,
          enabled: activeCursor === 'snap',
        };
        const cursorOptions: Array<{
          id: CursorStyleId;
          name: string;
          desc: string;
        }> = [
          {
            id: 'system',
            name: isSi ? 'පද්ධති කර්සරය' : 'System Default',
            desc: isSi
              ? 'මෙහෙයුම් පද්ධතියේ සාමාන්‍ය කර්සරය'
              : 'Native OS pointer with zero overlay',
          },
          {
            id: 'pointer',
            name: isSi ? 'මැජික් කර්සරය' : 'Magic Pointer',
            desc: isSi
              ? 'වර්ණ දිලිසෙන වෙක්ටර් කර්සරය'
              : 'Crisp accent vector arrow with active glow',
          },
          {
            id: 'target',
            name: isSi ? 'ඉලක්ක දර්ශකය' : 'Target Reticle',
            desc: isSi
              ? 'බොත්තම් මත ස්වයංක්‍රීයව ස්නැප් වන කොන් හතර'
              : 'Rotating corner brackets that lock onto controls',
          },
          {
            id: 'ring',
            name: isSi ? 'වළලු කර්සරය' : 'Halo Ring',
            desc: isSi
              ? 'සුමට ප්‍රත්‍යාස්ථ වළල්ල සහ මැද තිත'
              : 'Smooth damped orbital ring with center dot',
          },
          {
            id: 'snap',
            name: isSi ? 'ස්මාර්ට් ස්නැප්' : 'Smart Snap',
            desc: isSi
              ? 'RBush සිතියම මඟින් පාලන වෙත ඇදී යයි'
              : 'RBush spatial reticle with magnetic attraction',
          },
        ];
        return (
          <div className="space-y-3 border-t border-slate-200/60 pt-5 dark:border-white/10">
            <div className="section-heading">
              <MousePointer className="accent-text h-4 w-4 shrink-0" />
              <span>{isSi ? 'කර්සරය' : 'Cursor'}</span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {cursorOptions.map((opt) => {
                const active = activeCursor === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateAppearance({
                        cursorStyle: opt.id,
                        snapCursor: { ...sc, enabled: opt.id === 'snap' },
                      })
                    }
                    className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'glass-subtle hover:brightness-110'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {opt.name}
                      </span>
                      {active && <Check className="accent-text h-3.5 w-3.5 shrink-0" />}
                    </div>
                    <p className="muted-xs mt-1">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {activeCursor === 'snap' && (
              <div className="glass-subtle subcard-pad">
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>{isSi ? 'ස්නැප් පරාසය' : 'Snap Range'}</span>
                    <span className="font-mono tabular-nums">{sc.snapRangePx} px</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={24}
                    step={1}
                    value={sc.snapRangePx}
                    onChange={(e) =>
                      onUpdateAppearance({
                        snapCursor: { ...sc, snapRangePx: Number(e.target.value) },
                      })
                    }
                    className="w-full cursor-pointer accent-[var(--accent-primary)]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {isSi ? 'සක්‍රීය ආකාරය' : 'Trigger'}
                    </div>
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900/[0.06] p-1 dark:bg-white/[0.06]">
                      {(
                        [
                          ['always', isSi ? 'චලනය + ඇදීම' : 'Glide & Drag'],
                          ['drag', isSi ? 'ඇදීම පමණි' : 'Drag Only'],
                        ] as const
                      ).map(([val, lbl]) => {
                        const active = sc.mode === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              onUpdateAppearance({ snapCursor: { ...sc, mode: val } })
                            }
                            className={`relative rounded-md py-1 text-xs font-medium transition-colors focus:outline-none whitespace-nowrap ${
                              active
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId={appearance.animations === 'reduced' ? undefined : 'settings-snap-trigger-pill'}
                                className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-white/15"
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
                      {isSi ? 'ආකර්ෂණ බලය' : 'Strength'}
                    </div>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900/[0.06] p-1 dark:bg-white/[0.06]">
                      {(
                        [
                          ['subtle', isSi ? 'මෘදු' : 'Subtle'],
                          ['balanced', isSi ? 'මධ්‍යම' : 'Balanced'],
                          ['magnetic', isSi ? 'ප්‍රබල' : 'Magnetic'],
                        ] as const
                      ).map(([val, lbl]) => {
                        const active = sc.strength === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              onUpdateAppearance({ snapCursor: { ...sc, strength: val } })
                            }
                            className={`relative rounded-md py-1 text-xs font-medium transition-colors focus:outline-none whitespace-nowrap ${
                              active
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId={appearance.animations === 'reduced' ? undefined : 'settings-snap-strength-pill'}
                                className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-white/15"
                              />
                            )}
                            <span className="relative z-10">{lbl}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/40 px-2.5 py-1.5 dark:border-white/10">
                    <span className="text-xs text-slate-700 dark:text-slate-300">
                      {isSi ? 'කොටු දාරය' : 'Outline'}
                    </span>
                    <AppSwitch
                      checked={sc.showOutline}
                      onCheckedChange={(checked) =>
                        onUpdateAppearance({ snapCursor: { ...sc, showOutline: checked } })
                      }
                      ariaLabel={isSi ? 'කොටු දාරය' : 'Outline'}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/40 px-2.5 py-1.5 dark:border-white/10">
                    <span className="text-xs text-slate-700 dark:text-slate-300">
                      {isSi ? 'ස්නැප් තිත' : 'Anchor Dot'}
                    </span>
                    <AppSwitch
                      checked={sc.showDot}
                      onCheckedChange={(checked) =>
                        onUpdateAppearance({ snapCursor: { ...sc, showDot: checked } })
                      }
                      ariaLabel={isSi ? 'ස්නැප් තිත' : 'Anchor Dot'}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/40 px-2.5 py-1.5 dark:border-white/10">
                    <span className="text-xs text-slate-700 dark:text-slate-300">
                      {isSi ? 'දිශා රේඛාව' : 'Guide'}
                    </span>
                    <AppSwitch
                      checked={sc.showGuide}
                      onCheckedChange={(checked) =>
                        onUpdateAppearance({ snapCursor: { ...sc, showGuide: checked } })
                      }
                      ariaLabel={isSi ? 'දිශා රේඛාව' : 'Guide'}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Click Sparks Controls */}
      {(() => {
        const spark = {
          ...(DEFAULT_APPEARANCE.clickSpark!),
          ...appearance.clickSpark,
        };
        const colorChoices: Array<{ id: ClickSparkColorId; label: string; dot: string }> = [
          { id: 'accent', label: isSi ? 'උප වර්ණය' : 'Accent', dot: 'var(--accent-hover)' },
          {
            id: 'rainbow',
            label: isSi ? 'දේදුනු' : 'Rainbow',
            dot: 'conic-gradient(from 0deg, #ef4444, #f59e0b, #10b981, #3b82f6, #a855f7, #ef4444)',
          },
          { id: 'cyan', label: isSi ? 'නිල්' : 'Cyan', dot: '#22d3ee' },
          { id: 'emerald', label: isSi ? 'මරකත' : 'Emerald', dot: '#10b981' },
          { id: 'teal', label: isSi ? 'ටීල්' : 'Teal', dot: '#14b8a6' },
          { id: 'indigo', label: isSi ? 'ඉන්ඩිගෝ' : 'Indigo', dot: '#6366f1' },
          { id: 'violet', label: isSi ? 'දම්' : 'Violet', dot: '#8b5cf6' },
          { id: 'fuchsia', label: isSi ? 'දිලිසෙන රෝස' : 'Fuchsia', dot: '#e879f9' },
          { id: 'coral', label: isSi ? 'කොරල්' : 'Coral', dot: '#f97316' },
          { id: 'rose', label: isSi ? 'රෝස' : 'Rose', dot: '#fb7185' },
          { id: 'gold', label: isSi ? 'රන්' : 'Gold', dot: '#fbbf24' },
          { id: 'white', label: isSi ? 'සුදු' : 'White', dot: '#f8fafc' },
          { id: 'custom', label: isSi ? 'අභිරුචි' : 'Custom', dot: spark.customHex || '#38bdf8' },
        ];
        return (
          <div className="glass-subtle subcard-pad">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="section-heading">
                  <Crosshair className="accent-text h-4 w-4 shrink-0" />
                  <span>{isSi ? 'ක්ලික් ප්‍රයෝග' : 'Click Sparks'}</span>
                </div>
                <p className="muted-xs mt-0.5">
                  {isSi
                    ? 'ක්ලික් කරන විට දිස්වන විදුලි පුපුරු විලාසය පාලනය කරන්න'
                    : 'Control when and how micro spark bursts fire on clicks'}
                </p>
              </div>
              <AppSwitch
                checked={spark.enabled}
                onCheckedChange={(checked) =>
                  onUpdateAppearance({ clickSpark: { ...spark, enabled: checked } })
                }
                ariaLabel={isSi ? 'ක්ලික් ප්‍රයෝග' : 'Click Sparks'}
              />
            </div>

            {spark.enabled && (
              <div className="space-y-3 border-t border-slate-200/50 pt-3 dark:border-white/10">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {isSi ? 'ක්‍රියාත්මක වන ස්ථාන' : 'Trigger Scope'}
                    </div>
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900/[0.06] p-1 dark:bg-white/[0.06]">
                      {(
                        [
                          ['controls', isSi ? 'පාලන මත පමණි' : 'Controls Only'],
                          ['anywhere', isSi ? 'ඕනෑම තැනක' : 'Anywhere'],
                        ] as const
                      ).map(([val, lbl]) => {
                        const active = spark.trigger === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              onUpdateAppearance({ clickSpark: { ...spark, trigger: val } })
                            }
                            className={`relative rounded-md py-1 text-xs font-medium transition-colors focus:outline-none whitespace-nowrap ${
                              active
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId={appearance.animations === 'reduced' ? undefined : 'settings-spark-trigger-pill'}
                                className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-white/15"
                              />
                            )}
                            <span className="relative z-10">{lbl}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                      <span>{isSi ? 'පුපුරු වර්ණය' : 'Color'}</span>
                      {spark.color === 'custom' && (
                        <label className="inline-flex items-center gap-1.5 font-mono text-[11px] cursor-pointer">
                          <span>{spark.customHex || '#38bdf8'}</span>
                          <input
                            type="color"
                            value={spark.customHex || '#38bdf8'}
                            onChange={(e) =>
                              onUpdateAppearance({
                                clickSpark: {
                                  ...spark,
                                  color: 'custom',
                                  customHex: e.target.value,
                                },
                              })
                            }
                            className="h-5 w-7 cursor-pointer rounded border border-slate-300/60 bg-transparent p-0 dark:border-white/20"
                          />
                        </label>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {colorChoices.map((c) => {
                        const active = spark.color === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              onUpdateAppearance({ clickSpark: { ...spark, color: c.id } })
                            }
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                              active
                                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                                : 'border-slate-300/60 text-slate-600 dark:border-white/10 dark:text-slate-300'
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-black/15"
                              style={{ background: c.dot }}
                            />
                            <span>{c.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                      <span>{isSi ? 'ගණන' : 'Count'}</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {spark.count}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={14}
                      step={1}
                      value={spark.count}
                      onChange={(e) =>
                        onUpdateAppearance({
                          clickSpark: { ...spark, count: Number(e.target.value) },
                        })
                      }
                      className="mt-1.5 w-full accent-[var(--accent-primary)]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                      <span>{isSi ? 'පරාසය' : 'Radius'}</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {spark.radius}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={40}
                      step={2}
                      value={spark.radius}
                      onChange={(e) =>
                        onUpdateAppearance({
                          clickSpark: { ...spark, radius: Number(e.target.value) },
                        })
                      }
                      className="mt-1.5 w-full accent-[var(--accent-primary)]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                      <span>{isSi ? 'කාලය' : 'Duration'}</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {spark.duration}ms
                      </span>
                    </div>
                    <input
                      type="range"
                      min={160}
                      max={700}
                      step={20}
                      value={spark.duration}
                      onChange={(e) =>
                        onUpdateAppearance({
                          clickSpark: { ...spark, duration: Number(e.target.value) },
                        })
                      }
                      className="mt-1.5 w-full accent-[var(--accent-primary)]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Top Menu Bar Editor */}
      {(() => {
        const menuBar: MenuBarConfig = {
          ...DEFAULT_APPEARANCE.menuBar!,
          ...appearance.menuBar,
        };
        const updateMenuBar = (patch: Partial<MenuBarConfig>) =>
          onUpdateAppearance({ menuBar: { ...menuBar, ...patch } });
        const itemToggles: Array<{ key: keyof MenuBarConfig; label: string }> = [
          { key: 'showBrandLogo', label: isSi ? 'සන්නාම ලාංඡනය' : 'Brand Logo' },
          { key: 'showBrandText', label: isSi ? 'සන්නාම නාමය' : 'Brand Name' },
          { key: 'showNavTabs', label: isSi ? 'මූලික පිටු පටි' : 'Navigation Tabs' },
          { key: 'showClock', label: isSi ? 'සජීවී ඔරලෝසුව' : 'Live Clock' },
          { key: 'showEndDay', label: isSi ? 'දිනය අවසන් බොත්තම' : 'End Day Button' },
          { key: 'showSearch', label: isSi ? 'විධාන සෙවුම (⌘K)' : 'Search (⌘K)' },
          { key: 'showDictionary', label: isSi ? 'ශබ්දකෝෂ අයිකනය' : 'Dictionary Icon' },
          { key: 'showSound', label: isSi ? 'ශබ්ද බොත්තම' : 'Sound Mute' },
          { key: 'showThemeToggle', label: isSi ? 'ආලෝක/අඳුරු මාරුව' : 'Theme Switch' },
          { key: 'showLanguage', label: isSi ? 'භාෂා බොත්තම' : 'Language' },
          { key: 'showAccount', label: isSi ? 'ගිණුම හා පැතිකඩ' : 'Account Menu' },
        ];
        return (
          <div className="glass-subtle subcard-pad">
            <div>
              <div className="section-heading">
                <Sliders className="accent-text h-4 w-4 shrink-0" />
                <span>{isSi ? 'ඉහළ මෙනු තීරුව' : 'Menu Bar'}</span>
              </div>
              <p className="muted-xs mt-0.5">
                {isSi
                  ? 'ස්වයං සැඟවීම, ඝනත්වය හා ඉහළ තීරුවේ දර්ශනය වන සියලු අයිතම පාලනය කරන්න'
                  : 'Configure auto-hide, compact density, and toggle every item in the top bar'}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/40 px-3 py-2 dark:border-white/10">
                <span className="field-label">
                  {isSi ? 'ස්වයංක්‍රීයව සඟවන්න' : 'Auto-Hide Menu Bar'}
                </span>
                <AppSwitch
                  checked={menuBar.autoHide}
                  onCheckedChange={(checked) => updateMenuBar({ autoHide: checked })}
                  ariaLabel={isSi ? 'ස්වයංක්‍රීයව සඟවන්න' : 'Auto-Hide Menu Bar'}
                />
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/40 px-3 py-2 dark:border-white/10">
                <span className="field-label">
                  {isSi ? 'සංයුක්ත උස' : 'Compact Height'}
                </span>
                <AppSwitch
                  checked={menuBar.compact}
                  onCheckedChange={(checked) => updateMenuBar({ compact: checked })}
                  ariaLabel={isSi ? 'සංයුක්ත උස' : 'Compact Height'}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 border-t border-slate-200/50 pt-3 dark:border-white/10">
              {itemToggles.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/35 px-2.5 py-1.5 dark:border-white/10"
                >
                  <span className="truncate text-xs text-slate-700 dark:text-slate-300">
                    {item.label}
                  </span>
                  <AppSwitch
                    checked={Boolean(menuBar[item.key])}
                    onCheckedChange={(checked) => updateMenuBar({ [item.key]: checked })}
                    ariaLabel={item.label}
                  />
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Scrolling & Navigation Controls */}
      {(() => {
        const scrollBehavior = appearance.scrollBehavior === 'instant' ? 'instant' : 'smooth';
        const rememberScroll = appearance.rememberScrollPosition !== false;
        const showScrollTop = appearance.showScrollTopButton !== false;
        return (
          <div className="glass-subtle subcard-pad">
            <div>
              <div className="section-heading">
                <Sliders className="accent-text h-4 w-4 shrink-0" />
                <span>{isSi ? 'අනුචලනය සහ සංචාලනය' : 'Scrolling & Navigation'}</span>
              </div>
              <p className="muted-xs mt-0.5">
                {isSi
                  ? 'පිටු අනුචලන වේගය, පිටු මාරු වීමේදී පිහිටීම මතක තබා ගැනීම හා ඉහළට යන බොත්තම සකසන්න'
                  : 'Customize scroll animation style, tab scroll memory, and the floating Back-to-Top button'}
              </p>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                {isSi ? 'අනුචලන විලාසය' : 'Scroll Behavior'}
              </div>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900/[0.06] p-1 dark:bg-white/[0.06]">
                {(
                  [
                    ['smooth', isSi ? 'මෘදු අනුචලනය' : 'Smooth Scroll'],
                    ['instant', isSi ? 'ක්ෂණික (සජීවිකරණ රහිත)' : 'Instant Jump'],
                  ] as const
                ).map(([val, lbl]) => {
                  const active = scrollBehavior === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onUpdateAppearance({ scrollBehavior: val })}
                      className={`relative rounded-md py-1.5 text-xs font-medium transition-colors focus:outline-none whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/40 px-3 py-2 dark:border-white/10">
                <span className="field-label">
                  {isSi ? 'පිටු අනුචලන ස්ථානය සුරකින්න' : 'Remember Tab Scroll Position'}
                </span>
                <AppSwitch
                  checked={rememberScroll}
                  onCheckedChange={(checked) =>
                    onUpdateAppearance({ rememberScrollPosition: checked })
                  }
                  ariaLabel={isSi ? 'පිටු අනුචලන ස්ථානය සුරකින්න' : 'Remember Tab Scroll Position'}
                />
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/40 px-3 py-2 dark:border-white/10">
                <span className="field-label">
                  {isSi ? 'ඉහළට යන බොත්තම පෙන්වන්න' : 'Show Scroll-to-Top Button'}
                </span>
                <AppSwitch
                  checked={showScrollTop}
                  onCheckedChange={(checked) =>
                    onUpdateAppearance({ showScrollTopButton: checked })
                  }
                  ariaLabel={isSi ? 'ඉහළට යන බොත්තම පෙන්වන්න' : 'Show Scroll-to-Top Button'}
                />
              </div>
            </div>
          </div>
        );
      })()}

      {/* Dock Behavior Controls */}
      {(() => {
        const dock = {
          ...(DEFAULT_APPEARANCE.dock!),
          ...appearance.dock,
        };
        const pinnedSet = new Set(dock.pinnedToolIds || []);
        const togglePinned = (toolId: string) => {
          const next = new Set(pinnedSet);
          if (next.has(toolId)) next.delete(toolId);
          else next.add(toolId);
          onUpdateAppearance({
            dock: { ...dock, pinnedToolIds: Array.from(next) },
          });
        };
        return (
          <div className="glass-subtle subcard-pad">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="section-heading">
                  <PanelBottom className="accent-text h-4 w-4 shrink-0" />
                  <span>{isSi ? 'ඩොක් තීරුව' : 'Dock'}</span>
                </div>
                <p className="muted-xs mt-0.5">
                  {isSi
                    ? 'පහළ ඉක්මන් ඩොක් තීරුවේ දර්ශනය වන මෙවලම් හා විශාලනය සකසන්න'
                    : 'Configure tools shown, auto-hide & hover zoom on the bottom dock'}
                </p>
              </div>
              <AppSwitch
                checked={dock.enabled}
                onCheckedChange={(checked) =>
                  onUpdateAppearance({ dock: { ...dock, enabled: checked } })
                }
                ariaLabel={isSi ? 'ඩොක් තීරුව' : 'Dock'}
              />
            </div>

            {dock.enabled && (
              <div className="space-y-3 border-t border-slate-200/50 pt-3 dark:border-white/10">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/40 px-3 py-2 dark:border-white/10">
                    <span className="field-label">
                      {isSi ? 'ස්වයංක්‍රීයව සඟවන්න' : 'Auto-Hide'}
                    </span>
                    <AppSwitch
                      checked={dock.autoHide}
                      onCheckedChange={(checked) =>
                        onUpdateAppearance({ dock: { ...dock, autoHide: checked } })
                      }
                      ariaLabel={isSi ? 'ස්වයංක්‍රීයව සඟවන්න' : 'Auto-Hide'}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/40 px-3 py-2 dark:border-white/10">
                    <span className="field-label">
                      {isSi ? 'පිටු පටිත්ත පෙන්වන්න' : 'Show Page Views'}
                    </span>
                    <AppSwitch
                      checked={dock.showViews}
                      onCheckedChange={(checked) =>
                        onUpdateAppearance({ dock: { ...dock, showViews: checked } })
                      }
                      ariaLabel={isSi ? 'පිටු පටිත්ත පෙන්වන්න' : 'Show Page Views'}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    {isSi ? 'පෙන්වන මෙවලම්' : 'Tools Shown'}
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900/[0.06] p-1 dark:bg-white/[0.06]">
                    {(
                      [
                        ['all', isSi ? 'සියලු මෙවලම්' : 'All Tools'],
                        ['enabled', isSi ? 'සක්‍රීය පමණි' : 'Enabled Only'],
                        ['pinned', isSi ? 'ඇමුණු පමණි' : 'Pinned'],
                      ] as Array<[DockScope, string]>
                    ).map(([val, lbl]) => {
                      const active = dock.scope === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            onUpdateAppearance({ dock: { ...dock, scope: val } })
                          }
                          className={`relative rounded-md py-1 text-xs font-medium transition-colors focus:outline-none whitespace-nowrap ${
                            active
                              ? 'text-slate-900 dark:text-white'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId={appearance.animations === 'reduced' ? undefined : 'settings-dock-scope-pill'}
                              className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-white/15"
                            />
                          )}
                          <span className="relative z-10">{lbl}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {dock.scope === 'pinned' && (
                  <div className="grid grid-cols-2 gap-1.5 pt-1 sm:grid-cols-3">
                    {getVisibleToolPlugins(db).map((plugin) => {
                      const checked = pinnedSet.has(plugin.id);
                      const titleKey = `tool.${plugin.id}.title` as I18nKey;
                      const translated = t(titleKey);
                      const label =
                        translated === String(titleKey) ? plugin.shortName : translated;
                      return (
                        <button
                          key={plugin.id}
                          type="button"
                          onClick={() => togglePinned(plugin.id)}
                          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                            checked
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                              : 'border-slate-300/50 text-slate-600 dark:border-white/10 dark:text-slate-300'
                          }`}
                        >
                          <span className="truncate flex-1">{label}</span>
                          {checked && <Check className="accent-text h-3 w-3 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                      <span>{isSi ? 'අයිකන ප්‍රමාණය' : 'Icon Size'}</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {dock.iconSize}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={28}
                      max={42}
                      step={2}
                      value={dock.iconSize}
                      onChange={(e) =>
                        onUpdateAppearance({
                          dock: { ...dock, iconSize: Number(e.target.value) },
                        })
                      }
                      className="mt-1.5 w-full accent-[var(--accent-primary)]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                      <span>{isSi ? 'විශාලන ප්‍රමාණය' : 'Hover Zoom'}</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {dock.magnification}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={28}
                      max={72}
                      step={2}
                      value={dock.magnification}
                      onChange={(e) =>
                        onUpdateAppearance({
                          dock: { ...dock, magnification: Number(e.target.value) },
                        })
                      }
                      className="mt-1.5 w-full accent-[var(--accent-primary)]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </>
  );
};
