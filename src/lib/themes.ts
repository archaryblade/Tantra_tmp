import type {
  AccentId,
  AnimationLevel,
  ClickSparkColorId,
  CustomGlowItem,
  CustomVisualTokensConfig,
  InterfaceStyleId,
  ThemeId,
  UiAppearanceSettings,
  WallpaperId,
} from '../types.ts';
import { clamp } from './math.ts';
import { nowMs } from './time.ts';

export const DEFAULT_APPEARANCE: UiAppearanceSettings = {
  themeId: 'matte_slate',
  accentId: 'slate',
  customAccentHex: '',
  interfaceStyle: 'notebook_sheet',
  customGlows: [],
  wallpaperId: 'aurora_mesh',
  glassBlur: 12,
  cardOpacity: 88,
  overlayOpacity: 96,
  wallpaperOpacity: 60,
  borderStrength: 55,
  specularRim: true,
  animations: 'expressive',
  solidMode: false,
  customWallpaperUrl: '',
  cornerRadius: 'balanced',
  uiDensity: 'comfortable',
  fontScale: 100,
  fontPreset: 'outfit',
  clockFormat: '12h',
  showClockSeconds: true,
  showKpiStrip: true,
  hideCompletedBlocks: false,
  videoPlaylist: [],
  videoMode: 'rotate',
  activeVideoId: '',
  videoRotateSec: 45,
  videoRotateOnEnd: false,
  videoShuffle: false,
  videoMuted: true,
  videoVolume: 50,
  videoPlaybackRate: 1,
  videoDimming: 35,
  videoBlur: 0,
  snapCursor: {
    enabled: false,
    mode: 'always',
    strength: 'balanced',
    snapRangePx: 2,
    showOutline: false,
    showDot: false,
    showGuide: false,
  },
  cursorStyle: 'system',
  clickSpark: {
    enabled: true,
    trigger: 'controls',
    color: 'accent',
    customHex: '#60a5fa',
    count: 7,
    size: 8,
    radius: 16,
    duration: 320,
  },
  dock: {
    enabled: true,
    autoHide: false,
    showViews: true,
    scope: 'enabled',
    pinnedToolIds: [
      'paper_hub',
      'omr_sheet',
      'sleep_detector',
      'body_doubling',
      'ambient_mixer',
      'mini_tools',
      'extra_tools',
    ],
    iconSize: 36,
    magnification: 60,
  },
  menuBar: {
    autoHide: false,
    compact: true,
    showBrandLogo: true,
    showBrandText: true,
    showNavTabs: true,
    showClock: true,
    showEndDay: true,
    showSearch: true,
    showLanguage: true,
    showSound: false,
    showThemeToggle: false,
    showAccount: true,
    showDictionary: true,
  },
  scrollBehavior: 'smooth',
  rememberScrollPosition: true,
  showScrollTopButton: true,
};

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  subtitle: string;
  isDark: boolean;
  bgHex: string;
  surfaceRgb: string;
  surface2Rgb: string;
  borderRgba: string;
  borderHiRgba: string;
  wp1: string;
  wp2: string;
  wp3: string;
  defaultAccent: AccentId;
}

export const THEMES: Record<ThemeId, ThemeMeta> = {
  matte_slate: {
    id: 'matte_slate',
    name: 'Matte Slate',
    subtitle: 'Matte charcoal #161618 canvas, #1c1c1e cards, and quiet monochrome contrast',
    isDark: true,
    bgHex: '#161618',
    surfaceRgb: '28, 28, 30',
    surface2Rgb: '38, 38, 40',
    borderRgba: 'rgba(255, 255, 255, 0.08)',
    borderHiRgba: 'rgba(255, 255, 255, 0.12)',
    wp1: 'rgba(255, 255, 255, 0.025)',
    wp2: 'rgba(161, 161, 170, 0.025)',
    wp3: 'rgba(113, 113, 122, 0.02)',
    defaultAccent: 'slate',
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Glass',
    subtitle: 'Deep midnight slate with crisp cobalt specular glass',
    isDark: true,
    bgHex: '#060913',
    surfaceRgb: '14, 19, 32',
    surface2Rgb: '22, 30, 50',
    borderRgba: 'rgba(255, 255, 255, 0.11)',
    borderHiRgba: 'rgba(255, 255, 255, 0.22)',
    wp1: 'rgba(59, 130, 246, 0.30)',
    wp2: 'rgba(16, 185, 129, 0.22)',
    wp3: 'rgba(99, 102, 241, 0.20)',
    defaultAccent: 'blue',
  },
  nord: {
    id: 'nord',
    name: 'Nordic Dark',
    subtitle: 'Arctic Polar Night slate with frosted glacier blue & aurora',
    isDark: true,
    bgHex: '#2e3440',
    surfaceRgb: '59, 66, 82',
    surface2Rgb: '67, 76, 94',
    borderRgba: 'rgba(216, 222, 233, 0.16)',
    borderHiRgba: 'rgba(136, 192, 208, 0.34)',
    wp1: 'rgba(136, 192, 208, 0.30)',
    wp2: 'rgba(94, 129, 172, 0.28)',
    wp3: 'rgba(163, 190, 140, 0.20)',
    defaultAccent: 'cyan',
  },
  gruvbox: {
    id: 'gruvbox',
    name: 'Gruvbox Dark',
    subtitle: 'Warm retro charcoal with golden amber, terracotta & aqua',
    isDark: true,
    bgHex: '#1d2021',
    surfaceRgb: '40, 40, 40',
    surface2Rgb: '60, 56, 54',
    borderRgba: 'rgba(235, 219, 178, 0.14)',
    borderHiRgba: 'rgba(250, 189, 47, 0.30)',
    wp1: 'rgba(215, 153, 33, 0.30)',
    wp2: 'rgba(254, 128, 25, 0.24)',
    wp3: 'rgba(142, 192, 124, 0.20)',
    defaultAccent: 'amber',
  },
  catppuccin: {
    id: 'catppuccin',
    name: 'Catppuccin Mocha',
    subtitle: 'Velvet mocha base with pastel lavender, mauve & sapphire',
    isDark: true,
    bgHex: '#1e1e2e',
    surfaceRgb: '36, 39, 58',
    surface2Rgb: '49, 50, 68',
    borderRgba: 'rgba(205, 214, 244, 0.14)',
    borderHiRgba: 'rgba(180, 190, 254, 0.30)',
    wp1: 'rgba(203, 166, 247, 0.28)',
    wp2: 'rgba(116, 199, 236, 0.24)',
    wp3: 'rgba(245, 194, 231, 0.18)',
    defaultAccent: 'violet',
  },
  dracula: {
    id: 'dracula',
    name: 'Dracula',
    subtitle: 'Classic midnight plum with vivid orchid, pink & frost cyan',
    isDark: true,
    bgHex: '#191a26',
    surfaceRgb: '40, 42, 54',
    surface2Rgb: '52, 55, 70',
    borderRgba: 'rgba(248, 248, 242, 0.13)',
    borderHiRgba: 'rgba(189, 147, 249, 0.32)',
    wp1: 'rgba(189, 147, 249, 0.32)',
    wp2: 'rgba(255, 121, 198, 0.22)',
    wp3: 'rgba(139, 233, 253, 0.20)',
    defaultAccent: 'violet',
  },
  tokyo: {
    id: 'tokyo',
    name: 'Tokyo Midnight',
    subtitle: 'Velvet indigo night with electric violet and rose rim',
    isDark: true,
    bgHex: '#090716',
    surfaceRgb: '19, 15, 38',
    surface2Rgb: '30, 24, 58',
    borderRgba: 'rgba(196, 181, 253, 0.14)',
    borderHiRgba: 'rgba(167, 139, 250, 0.28)',
    wp1: 'rgba(139, 92, 246, 0.34)',
    wp2: 'rgba(244, 63, 94, 0.22)',
    wp3: 'rgba(59, 130, 246, 0.20)',
    defaultAccent: 'violet',
  },
  monokai: {
    id: 'monokai',
    name: 'Monokai Pro',
    subtitle: 'Smoked obsidian studio with warm gold, coral & mint glass',
    isDark: true,
    bgHex: '#1e1d22',
    surfaceRgb: '45, 42, 46',
    surface2Rgb: '64, 60, 66',
    borderRgba: 'rgba(252, 252, 250, 0.13)',
    borderHiRgba: 'rgba(255, 216, 102, 0.30)',
    wp1: 'rgba(255, 216, 102, 0.26)',
    wp2: 'rgba(255, 97, 136, 0.22)',
    wp3: 'rgba(169, 220, 118, 0.18)',
    defaultAccent: 'amber',
  },
  rosepine: {
    id: 'rosepine',
    name: 'Rosé Pine',
    subtitle: 'Soho dusk velvet with muted rose, iris & coastal foam',
    isDark: true,
    bgHex: '#191724',
    surfaceRgb: '31, 29, 46',
    surface2Rgb: '38, 35, 58',
    borderRgba: 'rgba(224, 222, 244, 0.13)',
    borderHiRgba: 'rgba(235, 188, 186, 0.30)',
    wp1: 'rgba(196, 167, 231, 0.28)',
    wp2: 'rgba(235, 111, 146, 0.22)',
    wp3: 'rgba(156, 207, 216, 0.20)',
    defaultAccent: 'rose',
  },
  solarized: {
    id: 'solarized',
    name: 'Solarized Dark',
    subtitle: 'Precision deep oceanic teal with cyan, cobalt & ochre',
    isDark: true,
    bgHex: '#002b36',
    surfaceRgb: '7, 54, 66',
    surface2Rgb: '14, 70, 84',
    borderRgba: 'rgba(147, 161, 161, 0.18)',
    borderHiRgba: 'rgba(42, 161, 152, 0.35)',
    wp1: 'rgba(42, 161, 152, 0.30)',
    wp2: 'rgba(38, 139, 210, 0.26)',
    wp3: 'rgba(181, 137, 0, 0.18)',
    defaultAccent: 'cyan',
  },
  everforest: {
    id: 'everforest',
    name: 'Everforest Dark',
    subtitle: 'Soft slate-moss green tuned for long zero-glare sessions',
    isDark: true,
    bgHex: '#232a2e',
    surfaceRgb: '45, 53, 59',
    surface2Rgb: '55, 65, 72',
    borderRgba: 'rgba(211, 198, 170, 0.14)',
    borderHiRgba: 'rgba(167, 192, 128, 0.32)',
    wp1: 'rgba(167, 192, 128, 0.28)',
    wp2: 'rgba(131, 192, 146, 0.24)',
    wp3: 'rgba(219, 188, 127, 0.18)',
    defaultAccent: 'emerald',
  },
  aurora: {
    id: 'aurora',
    name: 'Aurora Borealis',
    subtitle: 'Deep arctic teal with glowing cyan & emerald drift',
    isDark: true,
    bgHex: '#041016',
    surfaceRgb: '10, 24, 32',
    surface2Rgb: '16, 38, 48',
    borderRgba: 'rgba(165, 243, 252, 0.13)',
    borderHiRgba: 'rgba(103, 232, 249, 0.28)',
    wp1: 'rgba(6, 182, 212, 0.34)',
    wp2: 'rgba(16, 185, 129, 0.28)',
    wp3: 'rgba(56, 189, 248, 0.20)',
    defaultAccent: 'cyan',
  },
  forest: {
    id: 'forest',
    name: 'Forest Sanctuary',
    subtitle: 'Deep botanical moss with calm emerald & amber light',
    isDark: true,
    bgHex: '#05100b',
    surfaceRgb: '11, 24, 18',
    surface2Rgb: '18, 38, 28',
    borderRgba: 'rgba(167, 243, 208, 0.13)',
    borderHiRgba: 'rgba(52, 211, 153, 0.26)',
    wp1: 'rgba(16, 185, 129, 0.32)',
    wp2: 'rgba(245, 158, 11, 0.18)',
    wp3: 'rgba(20, 184, 166, 0.22)',
    defaultAccent: 'emerald',
  },
  crimson: {
    id: 'crimson',
    name: 'Crimson Velocity',
    subtitle: 'Carbon charcoal surface tuned for hardcore sprints',
    isDark: true,
    bgHex: '#10070a',
    surfaceRgb: '26, 13, 18',
    surface2Rgb: '40, 20, 28',
    borderRgba: 'rgba(253, 164, 175, 0.14)',
    borderHiRgba: 'rgba(251, 113, 133, 0.28)',
    wp1: 'rgba(244, 63, 94, 0.30)',
    wp2: 'rgba(245, 158, 11, 0.20)',
    wp3: 'rgba(168, 85, 247, 0.18)',
    defaultAccent: 'rose',
  },
  daylight: {
    id: 'daylight',
    name: 'Nordic Daylight',
    subtitle: 'Frosted alabaster glass over soft sapphire air',
    isDark: false,
    bgHex: '#eaf0f8',
    surfaceRgb: '255, 255, 255',
    surface2Rgb: '241, 245, 252',
    borderRgba: 'rgba(15, 23, 42, 0.10)',
    borderHiRgba: 'rgba(15, 23, 42, 0.20)',
    wp1: 'rgba(59, 130, 246, 0.22)',
    wp2: 'rgba(16, 185, 129, 0.18)',
    wp3: 'rgba(139, 92, 246, 0.16)',
    defaultAccent: 'blue',
  },
  gruvbox_light: {
    id: 'gruvbox_light',
    name: 'Gruvbox Light',
    subtitle: 'Warm vintage parchment glass with amber & sage ink',
    isDark: false,
    bgHex: '#fbf1c7',
    surfaceRgb: '253, 246, 215',
    surface2Rgb: '242, 229, 188',
    borderRgba: 'rgba(60, 56, 54, 0.14)',
    borderHiRgba: 'rgba(181, 118, 20, 0.28)',
    wp1: 'rgba(215, 153, 33, 0.22)',
    wp2: 'rgba(152, 151, 26, 0.16)',
    wp3: 'rgba(214, 93, 14, 0.16)',
    defaultAccent: 'amber',
  },
  catppuccin_latte: {
    id: 'catppuccin_latte',
    name: 'Catppuccin Latte',
    subtitle: 'Crisp warm studio paper with lavender & sky glass',
    isDark: false,
    bgHex: '#eff1f5',
    surfaceRgb: '255, 255, 255',
    surface2Rgb: '230, 233, 239',
    borderRgba: 'rgba(76, 79, 105, 0.12)',
    borderHiRgba: 'rgba(136, 57, 239, 0.26)',
    wp1: 'rgba(136, 57, 239, 0.18)',
    wp2: 'rgba(30, 102, 245, 0.16)',
    wp3: 'rgba(23, 146, 153, 0.16)',
    defaultAccent: 'violet',
  },
};

export interface AccentMeta {
  id: AccentId;
  name: string;
  hex: string;
  hoverHex: string;
  softRgba: string;
}

export const ACCENTS: Record<AccentId, AccentMeta> = {
  blue: {
    id: 'blue',
    name: 'Cobalt Blue',
    hex: '#2563eb',
    hoverHex: '#3b82f6',
    softRgba: 'rgba(59, 130, 246, 0.16)',
  },
  indigo: {
    id: 'indigo',
    name: 'Deep Indigo',
    hex: '#4f46e5',
    hoverHex: '#6366f1',
    softRgba: 'rgba(99, 102, 241, 0.17)',
  },
  cyan: {
    id: 'cyan',
    name: 'Electric Cyan',
    hex: '#0891b2',
    hoverHex: '#06b6d4',
    softRgba: 'rgba(6, 182, 212, 0.16)',
  },
  teal: {
    id: 'teal',
    name: 'Arctic Teal',
    hex: '#0d9488',
    hoverHex: '#14b8a6',
    softRgba: 'rgba(20, 184, 166, 0.16)',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald',
    hex: '#059669',
    hoverHex: '#10b981',
    softRgba: 'rgba(16, 185, 129, 0.16)',
  },
  lime: {
    id: 'lime',
    name: 'Citrus Lime',
    hex: '#65a30d',
    hoverHex: '#84cc16',
    softRgba: 'rgba(132, 204, 22, 0.16)',
  },
  amber: {
    id: 'amber',
    name: 'Solar Amber',
    hex: '#d97706',
    hoverHex: '#f59e0b',
    softRgba: 'rgba(245, 158, 11, 0.16)',
  },
  coral: {
    id: 'coral',
    name: 'Warm Coral',
    hex: '#ea580c',
    hoverHex: '#f97316',
    softRgba: 'rgba(249, 115, 22, 0.16)',
  },
  rose: {
    id: 'rose',
    name: 'Crimson Rose',
    hex: '#e11d48',
    hoverHex: '#f43f5e',
    softRgba: 'rgba(244, 63, 94, 0.16)',
  },
  fuchsia: {
    id: 'fuchsia',
    name: 'Neon Fuchsia',
    hex: '#c026d3',
    hoverHex: '#e879f9',
    softRgba: 'rgba(217, 70, 239, 0.17)',
  },
  violet: {
    id: 'violet',
    name: 'Royal Violet',
    hex: '#7c3aed',
    hoverHex: '#8b5cf6',
    softRgba: 'rgba(139, 92, 246, 0.18)',
  },
  slate: {
    id: 'slate',
    name: 'Graphite Mono',
    hex: '#475569',
    hoverHex: '#64748b',
    softRgba: 'rgba(100, 116, 139, 0.18)',
  },
};

export interface InterfaceStyleMeta {
  id: InterfaceStyleId;
  name: string;
  description: string;
}

export const INTERFACE_STYLES: InterfaceStyleMeta[] = [
  {
    id: 'matte_sidebar',
    name: 'Matte Reader',
    description: 'Collapsible left sidebar, matte charcoal #161618 cards, raised active pill, zero chrome.',
  },
  {
    id: 'notebook_sheet',
    name: 'Notebook Sheet',
    description: 'Single-line top icon bar, 3-column daily sheet, and Hour × 10-Min precision grid.',
  },
  {
    id: 'bento_telemetry',
    name: 'Telemetry Bento',
    description: 'Pill top bar + slim left icon rail, 12-col #0b0c0e bento grid, segmented tick meters.',
  },
  {
    id: 'swiss_editorial',
    name: 'Swiss Editorial',
    description: 'Clean editorial top bar, Fraunces typography, borderless 1px hairlines, zero card boxes.',
  },
];

export interface WallpaperMeta {
  id: WallpaperId;
  name: string;
  description: string;
}

export const WALLPAPERS: WallpaperMeta[] = [
  {
    id: 'video',
    name: 'Live Video',
    description: 'Play one video on loop or rotate smoothly across your personal video playlist',
  },
  {
    id: 'aurora_mesh',
    name: 'Aurora Mesh',
    description: 'Slow drifting atmospheric ribbons glowing smoothly under frosted glass',
  },
  {
    id: 'starfield',
    name: 'Starfield Drift',
    description: 'Deep space parallax particles & gentle orbital motion on 60fps canvas',
  },
  {
    id: 'nebula_waves',
    name: 'Cosmic Nebula',
    description: 'Layered flowing wave contours with volumetric depth',
  },
  {
    id: 'constellation',
    name: 'Constellation Grid',
    description: 'Connected geometric nodes drifting softly in the background',
  },
  {
    id: 'minimal_gradient',
    name: 'Minimal Breathing',
    description: 'Calm subtle studio gradient with ultra-gentle luminance pulse',
  },
  {
    id: 'solid',
    name: 'Clean Solid',
    description: 'Pure distraction-free solid canvas without animated layers',
  },
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const r = parseInt(full.slice(0, 2), 16) || 59;
  const g = parseInt(full.slice(2, 4), 16) || 130;
  const b = parseInt(full.slice(4, 6), 16) || 246;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const VALID_SPARK_COLORS = new Set<ClickSparkColorId>([
  'accent',
  'white',
  'cyan',
  'emerald',
  'teal',
  'indigo',
  'violet',
  'fuchsia',
  'coral',
  'rose',
  'gold',
  'rainbow',
  'custom',
]);

const VALID_INTERFACES = new Set<InterfaceStyleId>([
  'matte_sidebar',
  'notebook_sheet',
  'bento_telemetry',
  'swiss_editorial',
]);

const LEGACY_INTERFACE_STYLE_MAP: Record<string, InterfaceStyleId> = {
  swiss_grid: 'swiss_editorial',
  glitch_hairline: 'swiss_editorial',
  zen_ink: 'swiss_editorial',
  bento_soft: 'bento_telemetry',
  paper_white: 'notebook_sheet',
  aurora_glow: 'matte_sidebar',
  default: 'notebook_sheet',
  liquid_crystal: 'matte_sidebar',
  frosted_mist: 'matte_sidebar',
  soft_clay: 'matte_sidebar',
  neumorphic_calm: 'matte_sidebar',
  mono_ink: 'matte_sidebar',
  blueprint: 'matte_sidebar',
  terminal_hud: 'matte_sidebar',
  custom: 'matte_sidebar',
};

function sanitizeCustomGlows(raw: unknown): CustomGlowItem[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomGlowItem[] = [];
  for (let i = 0; i < raw.length && out.length < 8; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawColor = typeof obj.color === 'string' ? obj.color.trim() : '';
    const color = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#3b82f6';
    const clamp = (v: unknown, min: number, max: number, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v)
        ? Math.max(min, Math.min(max, Math.round(v)))
        : fallback;
    out.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 64)
          : `glow_${i + 1}`,
      color,
      opacity: clamp(obj.opacity, 10, 80, 34),
      size: clamp(obj.size, 25, 90, 56),
      x: clamp(obj.x, 0, 100, 25),
      y: clamp(obj.y, 0, 100, 25),
    });
  }
  return out;
}

function sanitizeCustomVisualTokens(
  raw: unknown
): CustomVisualTokensConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.fileName !== 'string' || !obj.fileName.trim()) return undefined;
  const strOrUndef = (v: unknown) =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, 180) : undefined;
  return {
    fileName: obj.fileName.trim().slice(0, 120),
    uploadedAt: typeof obj.uploadedAt === 'number' ? obj.uploadedAt : nowMs(),
    tokenCount: typeof obj.tokenCount === 'number' ? Math.max(0, Math.round(obj.tokenCount)) : 0,
    isDark: typeof obj.isDark === 'boolean' ? obj.isDark : undefined,
    bgCanvas: strOrUndef(obj.bgCanvas),
    glassSurface: strOrUndef(obj.glassSurface),
    glassSurface2: strOrUndef(obj.glassSurface2),
    glassBorder: strOrUndef(obj.glassBorder),
    glassBorderHi: strOrUndef(obj.glassBorderHi),
    accentPrimary: strOrUndef(obj.accentPrimary),
    accentHover: strOrUndef(obj.accentHover),
    glassRadius: strOrUndef(obj.glassRadius),
    glassBlur: strOrUndef(obj.glassBlur),
    glassShadow: strOrUndef(obj.glassShadow),
    fontSans: strOrUndef(obj.fontSans),
    fontDisplay: strOrUndef(obj.fontDisplay),
    fontMono: strOrUndef(obj.fontMono),
    panelPadding: strOrUndef(obj.panelPadding),
  };
}

function resolveInterfaceStyleId(rawStyle: unknown): InterfaceStyleId {
  if (typeof rawStyle === 'string') {
    if (VALID_INTERFACES.has(rawStyle as InterfaceStyleId)) {
      return rawStyle as InterfaceStyleId;
    }
    if (rawStyle in LEGACY_INTERFACE_STYLE_MAP) {
      return LEGACY_INTERFACE_STYLE_MAP[rawStyle];
    }
  }
  return DEFAULT_APPEARANCE.interfaceStyle!;
}

export function resolveAppearance(raw?: Partial<UiAppearanceSettings> | null): UiAppearanceSettings {
  const cleanCustomHex =
    typeof raw?.customAccentHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.customAccentHex.trim())
      ? raw.customAccentHex.trim()
      : '';
  const cleanSparkCustomHex =
    typeof raw?.clickSpark?.customHex === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(raw.clickSpark.customHex.trim())
      ? raw.clickSpark.customHex.trim()
      : DEFAULT_APPEARANCE.clickSpark!.customHex;
  const defaultMenuBar = DEFAULT_APPEARANCE.menuBar!;
  return {
    themeId: raw?.themeId && THEMES[raw.themeId] ? raw.themeId : DEFAULT_APPEARANCE.themeId,
    accentId: raw?.accentId && ACCENTS[raw.accentId] ? raw.accentId : DEFAULT_APPEARANCE.accentId,
    customAccentHex: cleanCustomHex,
    interfaceStyle: resolveInterfaceStyleId(raw?.interfaceStyle),
    customVisualTokens: sanitizeCustomVisualTokens(raw?.customVisualTokens),
    customGlows: sanitizeCustomGlows(raw?.customGlows),
    wallpaperId:
      raw?.wallpaperId && WALLPAPERS.some((w) => w.id === raw.wallpaperId)
        ? raw.wallpaperId
        : DEFAULT_APPEARANCE.wallpaperId,
    glassBlur:
      typeof raw?.glassBlur === 'number'
        ? clamp(Math.round(raw.glassBlur), 0, 28)
        : DEFAULT_APPEARANCE.glassBlur,
    cardOpacity:
      typeof raw?.cardOpacity === 'number'
        ? clamp(Math.round(raw.cardOpacity), 50, 96)
        : DEFAULT_APPEARANCE.cardOpacity,
    overlayOpacity:
      typeof raw?.overlayOpacity === 'number'
        ? clamp(Math.round(raw.overlayOpacity), 50, 100)
        : DEFAULT_APPEARANCE.overlayOpacity,
    wallpaperOpacity:
      typeof raw?.wallpaperOpacity === 'number'
        ? clamp(Math.round(raw.wallpaperOpacity), 15, 100)
        : DEFAULT_APPEARANCE.wallpaperOpacity,
    borderStrength:
      typeof raw?.borderStrength === 'number'
        ? clamp(Math.round(raw.borderStrength), 0, 100)
        : DEFAULT_APPEARANCE.borderStrength,
    specularRim: raw?.specularRim !== undefined ? Boolean(raw.specularRim) : true,
    animations:
      raw?.animations === 'expressive' || raw?.animations === 'smooth' || raw?.animations === 'reduced'
        ? raw.animations
        : DEFAULT_APPEARANCE.animations,
    solidMode: Boolean(raw?.solidMode),
    customWallpaperUrl: raw?.customWallpaperUrl || '',
    cornerRadius:
      raw?.cornerRadius === 'sharp' || raw?.cornerRadius === 'balanced' || raw?.cornerRadius === 'soft'
        ? raw.cornerRadius
        : DEFAULT_APPEARANCE.cornerRadius,
    uiDensity:
      raw?.uiDensity === 'compact' || raw?.uiDensity === 'comfortable'
        ? raw.uiDensity
        : DEFAULT_APPEARANCE.uiDensity,
    fontScale:
      typeof raw?.fontScale === 'number'
        ? clamp(Math.round(raw.fontScale), 88, 115)
        : DEFAULT_APPEARANCE.fontScale,
    fontPreset:
      raw?.fontPreset === 'outfit' ||
      raw?.fontPreset === 'jakarta' ||
      raw?.fontPreset === 'editorial' ||
      raw?.fontPreset === 'mono'
        ? raw.fontPreset
        : DEFAULT_APPEARANCE.fontPreset,
    clockFormat: raw?.clockFormat === '24h' ? '24h' : '12h',
    showClockSeconds: raw?.showClockSeconds !== undefined ? Boolean(raw.showClockSeconds) : true,
    showKpiStrip: raw?.showKpiStrip !== undefined ? Boolean(raw.showKpiStrip) : true,
    hideCompletedBlocks: Boolean(raw?.hideCompletedBlocks),
    videoPlaylist: Array.isArray(raw?.videoPlaylist) ? raw.videoPlaylist : [],
    videoMode: raw?.videoMode === 'single' ? 'single' : 'rotate',
    activeVideoId: raw?.activeVideoId || '',
    videoRotateSec:
      typeof raw?.videoRotateSec === 'number'
        ? clamp(Math.round(raw.videoRotateSec), 5, 600)
        : DEFAULT_APPEARANCE.videoRotateSec,
    videoRotateOnEnd: Boolean(raw?.videoRotateOnEnd),
    videoShuffle: Boolean(raw?.videoShuffle),
    videoMuted: raw?.videoMuted !== undefined ? Boolean(raw.videoMuted) : true,
    videoVolume:
      typeof raw?.videoVolume === 'number'
        ? clamp(Math.round(raw.videoVolume), 0, 100)
        : DEFAULT_APPEARANCE.videoVolume,
    videoPlaybackRate:
      typeof raw?.videoPlaybackRate === 'number'
        ? clamp(raw.videoPlaybackRate, 0.5, 2)
        : DEFAULT_APPEARANCE.videoPlaybackRate,
    videoDimming:
      typeof raw?.videoDimming === 'number'
        ? clamp(Math.round(raw.videoDimming), 0, 85)
        : DEFAULT_APPEARANCE.videoDimming,
    videoBlur:
      typeof raw?.videoBlur === 'number'
        ? clamp(Math.round(raw.videoBlur), 0, 16)
        : DEFAULT_APPEARANCE.videoBlur,
    snapCursor: {
      enabled: raw?.cursorStyle
        ? raw.cursorStyle === 'snap'
        : Boolean(raw?.snapCursor?.enabled),
      mode: raw?.snapCursor?.mode === 'drag' ? 'drag' : 'always',
      strength:
        raw?.snapCursor?.strength === 'subtle' || raw?.snapCursor?.strength === 'magnetic'
          ? raw.snapCursor.strength
          : 'balanced',
      snapRangePx:
        typeof raw?.snapCursor?.snapRangePx === 'number'
          ? clamp(Math.round(raw.snapCursor.snapRangePx), 1, 24)
          : 2,
      showOutline: Boolean(raw?.snapCursor?.showOutline),
      showDot: Boolean(raw?.snapCursor?.showDot),
      showGuide: Boolean(raw?.snapCursor?.showGuide),
    },
    cursorStyle:
      raw?.cursorStyle === 'snap' ||
      raw?.cursorStyle === 'pointer' ||
      raw?.cursorStyle === 'target' ||
      raw?.cursorStyle === 'ring' ||
      raw?.cursorStyle === 'system'
        ? raw.cursorStyle
        : raw?.snapCursor?.enabled
          ? 'snap'
          : 'system',
    clickSpark: {
      enabled: raw?.clickSpark?.enabled !== undefined ? Boolean(raw.clickSpark.enabled) : true,
      trigger: raw?.clickSpark?.trigger === 'anywhere' ? 'anywhere' : 'controls',
      color:
        raw?.clickSpark?.color && VALID_SPARK_COLORS.has(raw.clickSpark.color)
          ? raw.clickSpark.color
          : 'accent',
      customHex: cleanSparkCustomHex,
      count:
        typeof raw?.clickSpark?.count === 'number'
          ? clamp(Math.round(raw.clickSpark.count), 4, 14)
          : 7,
      size:
        typeof raw?.clickSpark?.size === 'number'
          ? clamp(Math.round(raw.clickSpark.size), 4, 18)
          : 8,
      radius:
        typeof raw?.clickSpark?.radius === 'number'
          ? clamp(Math.round(raw.clickSpark.radius), 8, 40)
          : 16,
      duration:
        typeof raw?.clickSpark?.duration === 'number'
          ? clamp(Math.round(raw.clickSpark.duration), 160, 700)
          : 320,
    },
    dock: {
      enabled: raw?.dock?.enabled !== undefined ? Boolean(raw.dock.enabled) : true,
      autoHide: Boolean(raw?.dock?.autoHide),
      showViews: raw?.dock?.showViews !== undefined ? Boolean(raw.dock.showViews) : true,
      scope:
        raw?.dock?.scope === 'enabled' || raw?.dock?.scope === 'pinned' || raw?.dock?.scope === 'all'
          ? raw.dock.scope
          : 'enabled',
      pinnedToolIds: Array.isArray(raw?.dock?.pinnedToolIds)
        ? raw.dock.pinnedToolIds.filter((id): id is string => typeof id === 'string')
        : DEFAULT_APPEARANCE.dock!.pinnedToolIds,
      iconSize:
        typeof raw?.dock?.iconSize === 'number'
          ? clamp(Math.round(raw.dock.iconSize), 28, 44)
          : 36,
      magnification:
        typeof raw?.dock?.magnification === 'number'
          ? clamp(Math.round(raw.dock.magnification), 28, 76)
          : 60,
    },
    menuBar: {
      autoHide: raw?.menuBar?.autoHide ?? defaultMenuBar.autoHide,
      compact: raw?.menuBar?.compact ?? defaultMenuBar.compact,
      showBrandLogo: raw?.menuBar?.showBrandLogo ?? defaultMenuBar.showBrandLogo,
      showBrandText: raw?.menuBar?.showBrandText ?? defaultMenuBar.showBrandText,
      showNavTabs: raw?.menuBar?.showNavTabs ?? defaultMenuBar.showNavTabs,
      showClock: raw?.menuBar?.showClock ?? defaultMenuBar.showClock,
      showEndDay: raw?.menuBar?.showEndDay ?? defaultMenuBar.showEndDay,
      showSearch: raw?.menuBar?.showSearch ?? defaultMenuBar.showSearch,
      showLanguage: raw?.menuBar?.showLanguage ?? defaultMenuBar.showLanguage,
      showSound: raw?.menuBar?.showSound ?? defaultMenuBar.showSound,
      showThemeToggle: raw?.menuBar?.showThemeToggle ?? defaultMenuBar.showThemeToggle,
      showAccount: raw?.menuBar?.showAccount ?? defaultMenuBar.showAccount,
      showDictionary: raw?.menuBar?.showDictionary ?? defaultMenuBar.showDictionary,
    },
    scrollBehavior: raw?.scrollBehavior === 'instant' ? 'instant' : 'smooth',
    rememberScrollPosition: raw?.rememberScrollPosition ?? true,
    showScrollTopButton: raw?.showScrollTopButton ?? true,
  };
}

function formatW3cColorValue(val: unknown): string | undefined {
  if (typeof val === 'string') {
    const clean = val.trim();
    if (/^(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\)|oklch\([^)]+\)|color\([^)]+\))$/.test(clean)) {
      return clean;
    }
    return undefined;
  }
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj.hex === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(obj.hex.trim())) {
      const alpha = typeof obj.alpha === 'number' ? clamp(obj.alpha, 0, 1) : 1;
      if (alpha < 1) return hexToRgba(obj.hex.trim().slice(0, 7), alpha);
      return obj.hex.trim();
    }
    if (Array.isArray(obj.components) && obj.components.length >= 3) {
      const comps = obj.components.slice(0, 3).map((n) => Number(n));
      if (comps.every((n) => Number.isFinite(n))) {
        // W3C sRGB components are 0..1 floats
        const scale = comps.every((n) => n >= 0 && n <= 1) ? 255 : 1;
        const [r, g, b] = comps.map((n) => clamp(Math.round(n * scale), 0, 255));
        const alpha = typeof obj.alpha === 'number' ? clamp(obj.alpha, 0, 1) : 1;
        return alpha < 1 ? `rgba(${r}, ${g}, ${b}, ${alpha})` : `rgb(${r}, ${g}, ${b})`;
      }
    }
  }
  return undefined;
}

function formatW3cDimensionValue(val: unknown): string | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return `${val}px`;
  if (typeof val === 'string') {
    const clean = val.trim();
    if (/^-?\d+(\.\d+)?(px|rem|em|%)?$/.test(clean)) {
      return /^\d+(\.\d+)?$/.test(clean) ? `${clean}px` : clean;
    }
    return undefined;
  }
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj.value === 'number' && Number.isFinite(obj.value)) {
      const unit = typeof obj.unit === 'string' && /^(px|rem|em|%)$/.test(obj.unit) ? obj.unit : 'px';
      return `${obj.value}${unit}`;
    }
  }
  return undefined;
}

function formatW3cFontValue(val: unknown): string | undefined {
  if (typeof val === 'string' && val.trim()) return val.trim();
  if (Array.isArray(val)) {
    const parts = val
      .filter((x): x is string => typeof x === 'string' && Boolean(x.trim()))
      .map((f) => (f.includes(' ') && !f.startsWith('"') && !f.startsWith("'") ? `"${f}"` : f));
    if (parts.length > 0) return parts.join(', ');
  }
  return undefined;
}

function formatW3cShadowValue(val: unknown): string | undefined {
  if (typeof val === 'string' && val.trim()) return val.trim();
  const formatOne = (item: unknown): string | undefined => {
    if (!item || typeof item !== 'object') return undefined;
    const o = item as Record<string, unknown>;
    const x = formatW3cDimensionValue(o.offsetX) || '0px';
    const y = formatW3cDimensionValue(o.offsetY) || '8px';
    const blur = formatW3cDimensionValue(o.blur) || '24px';
    const spread = formatW3cDimensionValue(o.spread) || '0px';
    const color = formatW3cColorValue(o.color) || 'rgba(0, 0, 0, 0.35)';
    const inset = o.inset ? 'inset ' : '';
    return `${inset}${x} ${y} ${blur} ${spread} ${color}`;
  };
  if (Array.isArray(val)) {
    const list = val.map(formatOne).filter((s): s is string => Boolean(s));
    return list.length > 0 ? list.join(', ') : undefined;
  }
  return formatOne(val);
}

function inferIsDarkColor(colorStr?: string): boolean | undefined {
  if (!colorStr) return undefined;
  const s = colorStr.trim();
  let r = 0;
  let g = 0;
  let b = 0;
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex.slice(0, 6);
    if (full.length !== 6) return undefined;
    r = parseInt(full.slice(0, 2), 16);
    g = parseInt(full.slice(2, 4), 16);
    b = parseInt(full.slice(4, 6), 16);
  } else {
    const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (!m) return undefined;
    r = Number(m[1]);
    g = Number(m[2]);
    b = Number(m[3]);
  }
  if (![r, g, b].every(Number.isFinite)) return undefined;
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance < 0.5;
}

export function parseW3cTokensJson(
  raw: unknown,
  fileName = 'custom.tokens.json'
): { ok: true; tokens: CustomVisualTokensConfig } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Token file must be a JSON object in W3C Design Tokens format.' };
  }

  const flat = new Map<string, { value: unknown; type?: string }>();
  const walk = (node: Record<string, unknown>, prefix: string[], inheritedType?: string) => {
    const groupType = typeof node.$type === 'string' ? node.$type : inheritedType;
    if ('$value' in node) {
      flat.set(prefix.join('.'), { value: node.$value, type: groupType });
      return;
    }
    if ('value' in node && Object.keys(node).every((k) => k === 'value' || k === 'type' || k === 'description' || k.startsWith('$'))) {
      const t = typeof node.type === 'string' ? node.type : groupType;
      flat.set(prefix.join('.'), { value: node.value, type: t });
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith('$')) continue;
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        walk(v as Record<string, unknown>, [...prefix, k], groupType);
      }
    }
  };
  walk(raw as Record<string, unknown>, []);

  if (flat.size === 0) {
    return {
      ok: false,
      error: 'No W3C design tokens ($value) found. Expected keys like color.surface.$value.',
    };
  }

  const resolveRef = (val: unknown, seen = new Set<string>()): unknown => {
    if (typeof val === 'string') {
      const m = val.trim().match(/^\{([^{}]+)\}$/);
      if (m) {
        const refPath = m[1].trim();
        if (seen.has(refPath)) return val;
        const target = flat.get(refPath);
        if (target) {
          seen.add(refPath);
          return resolveRef(target.value, seen);
        }
      }
    }
    return val;
  };

  const entries = Array.from(flat.entries()).map(([pathKey, meta]) => ({
    path: pathKey,
    lower: pathKey.toLowerCase(),
    type: (meta.type || '').toLowerCase(),
    value: resolveRef(meta.value),
  }));

  const pickByPatterns = (
    patterns: RegExp[],
    formatter: (v: unknown) => string | undefined,
    expectedTypes?: string[]
  ): string | undefined => {
    for (const rx of patterns) {
      for (const entry of entries) {
        if (expectedTypes && entry.type && !expectedTypes.includes(entry.type)) continue;
        if (rx.test(entry.lower)) {
          const formatted = formatter(entry.value);
          if (formatted) return formatted;
        }
      }
    }
    return undefined;
  };

  const bgCanvas = pickByPatterns(
    [/(^|\.)(bg|background|canvas|backdrop|bgcanvas|bg-canvas)$/i, /(canvas|background)/i],
    formatW3cColorValue,
    ['color']
  );
  const glassSurface = pickByPatterns(
    [/(^|\.)(surface|card|panel|glasssurface|glass-surface)$/i, /(surface|card|panel)/i],
    formatW3cColorValue,
    ['color']
  );
  const glassSurface2 = pickByPatterns(
    [/(^|\.)(surface2|surfacealt|surface-alt|subtle|elevated|surface_2)$/i],
    formatW3cColorValue,
    ['color']
  );
  const glassBorder = pickByPatterns(
    [/(^|\.)(border|stroke|divider|hairline|glassborder)$/i, /(border|divider|stroke)/i],
    formatW3cColorValue,
    ['color']
  );
  const accentPrimary = pickByPatterns(
    [/(^|\.)(accent|primary|brand|accentprimary)$/i, /(accent|primary)/i],
    formatW3cColorValue,
    ['color']
  );
  const accentHover = pickByPatterns(
    [/(^|\.)(accenthover|accent-hover|primaryhover|primary-hover)$/i],
    formatW3cColorValue,
    ['color']
  );
  const glassRadius = pickByPatterns(
    [/(^|\.)(radius|cornerradius|border-radius|glassradius)$/i, /(radius)/i],
    formatW3cDimensionValue,
    ['dimension', 'borderRadius', 'number']
  );
  const glassBlur = pickByPatterns(
    [/(^|\.)(blur|glassblur|backdropblur|glass-blur)$/i, /(blur)/i],
    formatW3cDimensionValue,
    ['dimension', 'number']
  );
  const panelPadding = pickByPatterns(
    [/(^|\.)(padding|panelpadding|cardpadding|spacing\.panel)$/i],
    formatW3cDimensionValue,
    ['dimension', 'spacing', 'number']
  );
  const glassShadow = pickByPatterns(
    [/(^|\.)(shadow|card|elevation|glassshadow)$/i, /(shadow|elevation)/i],
    formatW3cShadowValue,
    ['shadow']
  );
  const fontSans = pickByPatterns(
    [/(^|\.)(font\.sans|fontfamily\.sans|typography\.sans|sans)$/i],
    formatW3cFontValue,
    ['fontFamily', 'font']
  );
  const fontDisplay = pickByPatterns(
    [/(^|\.)(font\.display|fontfamily\.display|typography\.display|display|heading)$/i],
    formatW3cFontValue,
    ['fontFamily', 'font']
  );
  const fontMono = pickByPatterns(
    [/(^|\.)(font\.mono|fontfamily\.mono|typography\.mono|mono|code)$/i],
    formatW3cFontValue,
    ['fontFamily', 'font']
  );

  let isDark: boolean | undefined;
  const rawObj = raw as Record<string, unknown>;
  const ext = (rawObj.$extensions as Record<string, unknown> | undefined) || {};
  const modeEntry = entries.find((e) => /(^|\.)(mode|colorscheme|theme\.mode)$/i.test(e.lower));
  if (typeof ext.mode === 'string') {
    isDark = ext.mode.toLowerCase() === 'dark';
  } else if (typeof modeEntry?.value === 'string') {
    isDark = modeEntry.value.toLowerCase() === 'dark';
  } else {
    isDark = inferIsDarkColor(bgCanvas) ?? inferIsDarkColor(glassSurface);
  }

  return {
    ok: true,
    tokens: {
      fileName: fileName || 'custom.tokens.json',
      uploadedAt: nowMs(),
      tokenCount: flat.size,
      isDark,
      bgCanvas,
      glassSurface,
      glassSurface2,
      glassBorder,
      accentPrimary,
      accentHover: accentHover || accentPrimary,
      glassRadius,
      glassBlur,
      glassShadow,
      fontSans,
      fontDisplay,
      fontMono,
      panelPadding,
    },
  };
}

export function buildStarterW3cTokensJson(): string {
  return JSON.stringify(
    {
      $schema: 'https://tr.designtokens.org/format/',
      $extensions: { mode: 'dark' },
      color: {
        canvas: { $type: 'color', $value: '#0b1120', $description: 'Page canvas background' },
        surface: { $type: 'color', $value: 'rgba(17, 24, 39, 0.82)', $description: 'Primary card surface' },
        surfaceAlt: { $type: 'color', $value: 'rgba(30, 41, 59, 0.88)', $description: 'Nested subtle surface' },
        border: { $type: 'color', $value: 'rgba(148, 163, 184, 0.22)', $description: 'Panel divider border' },
        accent: { $type: 'color', $value: '#14b8a6', $description: 'Primary interactive accent' },
        accentHover: { $type: 'color', $value: '#2dd4bf' },
      },
      dimension: {
        radius: { $type: 'dimension', $value: '18px' },
        blur: { $type: 'dimension', $value: '20px' },
        padding: { $type: 'dimension', $value: '20px' },
      },
      shadow: {
        card: {
          $type: 'shadow',
          $value: '0 14px 34px -12px rgba(0, 0, 0, 0.55)',
        },
      },
      fontFamily: {
        sans: { $type: 'fontFamily', $value: '"Plus Jakarta Sans", sans-serif' },
        display: { $type: 'fontFamily', $value: '"Outfit", sans-serif' },
        mono: { $type: 'fontFamily', $value: '"JetBrains Mono", monospace' },
      },
    },
    null,
    2
  );
}

export function applyAppearanceToDocument(cfg: UiAppearanceSettings): void {
  const theme = THEMES[cfg.themeId] || THEMES.matte_slate;
  const accent = ACCENTS[cfg.accentId] || ACCENTS.slate;
  const root = document.documentElement;
  const styleId = resolveInterfaceStyleId(cfg.interfaceStyle);

  const isDark = theme.isDark;

  root.classList.toggle('dark', isDark);
  root.classList.toggle('reduced-motion', cfg.animations === 'reduced');
  root.dataset.theme = theme.id;
  root.dataset.interface = styleId;
  root.dataset.visualStyle = styleId;
  root.dataset.solid = cfg.solidMode ? '1' : '0';
  root.dataset.density = cfg.uiDensity || 'comfortable';
  root.style.fontSize = `${cfg.fontScale || 100}%`;

  const preset = cfg.fontPreset || 'outfit';
  if (preset === 'jakarta') {
    root.style.setProperty('--font-sans', '"Noto Sans Sinhala", "Plus Jakarta Sans", -apple-system, sans-serif');
    root.style.setProperty('--font-display', '"Plus Jakarta Sans", "Noto Sans Sinhala", sans-serif');
  } else if (preset === 'editorial') {
    root.style.setProperty('--font-sans', '"Noto Sans Sinhala", "Plus Jakarta Sans", -apple-system, sans-serif');
    root.style.setProperty('--font-display', '"Fraunces", "Noto Sans Sinhala", Georgia, serif');
  } else if (preset === 'mono') {
    root.style.setProperty('--font-sans', '"JetBrains Mono", "Noto Sans Sinhala", monospace');
    root.style.setProperty('--font-display', '"JetBrains Mono", "Noto Sans Sinhala", monospace');
  } else if (styleId === 'swiss_editorial') {
    root.style.setProperty('--font-sans', '"Noto Sans Sinhala", "Outfit", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif');
    root.style.setProperty('--font-display', '"Fraunces", "Noto Sans Sinhala", Georgia, serif');
  } else {
    root.style.setProperty('--font-sans', '"Noto Sans Sinhala", "Outfit", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif');
    root.style.setProperty('--font-display', '"Outfit", "Noto Sans Sinhala", sans-serif');
  }
  root.style.setProperty('--font-mono', '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace');

  const cardAlpha = cfg.solidMode ? 0.98 : cfg.cardOpacity / 100;
  const subAlpha = cfg.solidMode ? 0.96 : Math.min(0.95, cardAlpha + 0.08);
  const blurPx = cfg.solidMode ? 0 : cfg.glassBlur;
  const radiusPx =
    cfg.cornerRadius === 'sharp' ? 10 : cfg.cornerRadius === 'soft' ? 22 : 16;

  const strength = cfg.borderStrength ?? 50;
  const borderAlpha = Number((0.03 + (strength / 100) * 0.24).toFixed(3));
  const computedBorder = isDark
    ? `rgba(255, 255, 255, ${borderAlpha})`
    : `rgba(15, 23, 42, ${borderAlpha})`;

  let bgCanvas = theme.bgHex;
  let glassSurface = `rgba(${theme.surfaceRgb}, ${cardAlpha.toFixed(2)})`;
  let glassSurface2 = `rgba(${theme.surface2Rgb}, ${subAlpha.toFixed(2)})`;
  let glassBorder = computedBorder;
  let glassBorderHi = theme.borderHiRgba;
  let glassBlur = `${blurPx}px`;
  let glassRadius = `${radiusPx}px`;
  let glassSpec =
    cfg.specularRim === false
      ? 'none'
      : isDark
        ? 'inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 0 -1px 0 rgba(255, 255, 255, 0.04)'
        : 'inset 0 1px 0 rgba(255, 255, 255, 0.85), inset 0 -1px 0 rgba(15, 23, 42, 0.04)';
  let glassShadow = isDark
    ? '0 12px 30px -10px rgba(0, 0, 0, 0.55), 0 1px 3px rgba(0, 0, 0, 0.25)'
    : '0 10px 26px -10px rgba(15, 23, 42, 0.12), 0 1px 3px rgba(15, 23, 42, 0.05)';

  if (styleId === 'matte_sidebar') {
    bgCanvas = theme.id === 'matte_slate' ? '#161618' : theme.bgHex;
    glassSurface =
      theme.id === 'matte_slate'
        ? '#1c1c1e'
        : isDark
          ? `rgba(${theme.surfaceRgb}, 0.98)`
          : `rgba(${theme.surfaceRgb}, 0.96)`;
    glassSurface2 =
      theme.id === 'matte_slate'
        ? '#232326'
        : isDark
          ? `rgba(${theme.surface2Rgb}, 0.98)`
          : `rgba(${theme.surface2Rgb}, 0.94)`;
    glassBorder = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.09)';
    glassBorderHi = isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(15, 23, 42, 0.16)';
    glassBlur = '0px';
    glassRadius = `${cfg.cornerRadius === 'sharp' ? 8 : cfg.cornerRadius === 'soft' ? 16 : 12}px`;
    glassSpec = 'none';
    glassShadow = isDark
      ? '0 1px 2px rgba(0, 0, 0, 0.28)'
      : '0 1px 3px rgba(15, 23, 42, 0.06)';
  } else if (styleId === 'notebook_sheet') {
    bgCanvas = isDark
      ? theme.id === 'matte_slate'
        ? '#141416'
        : `color-mix(in srgb, ${theme.bgHex} 78%, #141416 22%)`
      : theme.id === 'daylight'
        ? '#faf8f2'
        : `color-mix(in srgb, ${theme.bgHex} 45%, #faf8f2 55%)`;
    glassSurface = isDark
      ? theme.id === 'matte_slate'
        ? '#1a1a1d'
        : `color-mix(in srgb, rgba(${theme.surfaceRgb}, 0.98) 84%, #1a1a1d 16%)`
      : '#fffdf8';
    glassSurface2 = isDark
      ? theme.id === 'matte_slate'
        ? '#222226'
        : `color-mix(in srgb, rgba(${theme.surface2Rgb}, 0.98) 84%, #222226 16%)`
      : '#f6f3ea';
    glassBorder = isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.13)';
    glassBorderHi = isDark ? 'rgba(167, 139, 250, 0.35)' : 'rgba(15, 23, 42, 0.25)';
    glassBlur = '0px';
    glassRadius = '8px';
    glassSpec = 'none';
    glassShadow = 'none';
  } else if (styleId === 'bento_telemetry') {
    bgCanvas = isDark
      ? theme.id === 'matte_slate' || theme.id === 'obsidian'
        ? '#0b0c0e'
        : `color-mix(in srgb, ${theme.bgHex} 55%, #0b0c0e 45%)`
      : theme.bgHex;
    glassSurface = isDark
      ? theme.id === 'matte_slate' || theme.id === 'obsidian'
        ? 'rgba(20, 22, 27, 0.94)'
        : `rgba(${theme.surfaceRgb}, ${Math.max(0.88, cardAlpha).toFixed(2)})`
      : `rgba(${theme.surfaceRgb}, 0.96)`;
    glassSurface2 = isDark
      ? theme.id === 'matte_slate' || theme.id === 'obsidian'
        ? 'rgba(28, 31, 38, 0.96)'
        : `rgba(${theme.surface2Rgb}, ${Math.max(0.90, subAlpha).toFixed(2)})`
      : `rgba(${theme.surface2Rgb}, 0.96)`;
    glassBorder = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.10)';
    glassBorderHi = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(15, 23, 42, 0.20)';
    glassBlur = `${Math.min(10, blurPx)}px`;
    glassRadius = '16px';
    glassSpec = isDark
      ? 'inset 0 1px 0 rgba(255, 255, 255, 0.14)'
      : 'inset 0 1px 0 rgba(255, 255, 255, 0.9)';
    glassShadow = isDark
      ? '0 10px 24px -14px rgba(0, 0, 0, 0.65)'
      : '0 8px 20px -12px rgba(15, 23, 42, 0.10)';
  } else if (styleId === 'swiss_editorial') {
    glassSurface = isDark ? `rgba(${theme.surfaceRgb}, 0.96)` : '#ffffff';
    glassSurface2 = isDark ? `rgba(${theme.surface2Rgb}, 0.96)` : '#f8fafc';
    glassBorder = isDark ? 'rgba(255, 255, 255, 0.13)' : 'rgba(15, 23, 42, 0.13)';
    glassBorderHi = isDark ? 'rgba(255, 255, 255, 0.26)' : 'rgba(15, 23, 42, 0.28)';
    glassBlur = '0px';
    glassRadius = '0px';
    glassSpec = 'none';
    glassShadow = 'none';
  }

  let activeHex = cfg.customAccentHex || accent.hex;
  let activeHoverHex = cfg.customAccentHex || accent.hoverHex;
  const activeSoft = cfg.customAccentHex ? hexToRgba(cfg.customAccentHex, 0.18) : accent.softRgba;

  if (styleId === 'matte_sidebar' && cfg.accentId === 'slate' && !cfg.customAccentHex) {
    activeHex = isDark ? '#3f3f46' : '#27272a';
    activeHoverHex = isDark ? '#e4e4e7' : '#18181b';
  }

  root.style.removeProperty('--custom-panel-padding');

  // Global form field & control surface tokens (--field-*)
  let fieldBg = isDark ? 'rgba(9, 13, 24, 0.72)' : 'rgba(255, 255, 255, 0.88)';
  let fieldBgHover = isDark ? 'rgba(14, 20, 36, 0.84)' : 'rgba(255, 255, 255, 0.96)';
  let fieldBgFocus = isDark ? 'rgba(16, 23, 41, 0.94)' : '#ffffff';
  let fieldBorder = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.16)';
  let fieldRadius = `${Math.max(6, Math.round(radiusPx * 0.62))}px`;
  let fieldShadow = isDark
    ? 'inset 0 1px 2px rgba(0, 0, 0, 0.36), inset 0 -1px 0 rgba(255, 255, 255, 0.05)'
    : 'inset 0 1px 2px rgba(15, 23, 42, 0.06), 0 1px 0 rgba(255, 255, 255, 0.85)';
  let fieldBlur = `${Math.min(12, blurPx)}px`;
  let fieldText = isDark ? '#f1f5f9' : '#0f172a';

  // Global action button tokens (--btn-*) with dimensional gradients & visual-style craft
  let btnRadius = `${Math.max(6, Math.round(radiusPx * 0.62))}px`;
  let btnPrimaryBg = `linear-gradient(135deg, color-mix(in srgb, ${activeHoverHex} 82%, #ffffff 18%) 0%, ${activeHex} 55%, color-mix(in srgb, ${activeHex} 78%, #000000 22%) 100%)`;
  let btnPrimaryHoverBg = `linear-gradient(135deg, color-mix(in srgb, ${activeHoverHex} 72%, #ffffff 28%) 0%, ${activeHoverHex} 52%, ${activeHex} 100%)`;
  let btnPrimaryBorder = isDark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(15, 23, 42, 0.12)';
  let btnPrimaryShadow = `inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 6px 16px -6px color-mix(in srgb, ${activeHex} 58%, transparent)`;
  let btnPrimaryText = '#ffffff';

  let btnSecondaryBg = isDark
    ? `linear-gradient(180deg, rgba(255, 255, 255, 0.09) 0%, ${glassSurface2} 100%)`
    : `linear-gradient(180deg, rgba(255, 255, 255, 0.96) 0%, ${glassSurface2} 100%)`;
  let btnSecondaryHoverBg = isDark
    ? `linear-gradient(180deg, rgba(255, 255, 255, 0.15) 0%, ${glassSurface2} 100%)`
    : `linear-gradient(180deg, #ffffff 0%, rgba(241, 245, 249, 0.96) 100%)`;
  let btnSecondaryBorder = glassBorder;
  let btnSecondaryShadow = isDark
    ? 'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 3px 10px -4px rgba(0, 0, 0, 0.45)'
    : 'inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 2px 6px -2px rgba(15, 23, 42, 0.09)';

  let btnEmeraldBg = 'linear-gradient(135deg, #34d399 0%, #10b981 52%, #059669 100%)';
  let btnEmeraldHoverBg = 'linear-gradient(135deg, #6ee7b7 0%, #10b981 55%, #047857 100%)';
  let btnEmeraldBorder = 'rgba(255, 255, 255, 0.24)';
  let btnEmeraldShadow = 'inset 0 1px 0 rgba(255, 255, 255, 0.34), 0 6px 16px -6px rgba(16, 185, 129, 0.55)';

  let btnAmberBg = 'linear-gradient(135deg, #fbbf24 0%, #d97706 55%, #b45309 100%)';
  let btnAmberHoverBg = 'linear-gradient(135deg, #fcd34d 0%, #f59e0b 52%, #d97706 100%)';
  let btnAmberBorder = 'rgba(255, 255, 255, 0.26)';
  let btnAmberShadow = 'inset 0 1px 0 rgba(255, 255, 255, 0.36), 0 6px 16px -6px rgba(245, 158, 11, 0.50)';

  let btnRoseBg = 'linear-gradient(135deg, #fb7185 0%, #e11d48 55%, #be123c 100%)';
  let btnRoseHoverBg = 'linear-gradient(135deg, #fda4af 0%, #f43f5e 52%, #e11d48 100%)';
  let btnRoseBorder = 'rgba(255, 255, 255, 0.24)';
  let btnRoseShadow = 'inset 0 1px 0 rgba(255, 255, 255, 0.30), 0 6px 16px -6px rgba(244, 63, 94, 0.52)';

  const btnOutlineRoseBg = isDark
    ? 'linear-gradient(180deg, rgba(244, 63, 94, 0.14) 0%, rgba(244, 63, 94, 0.05) 100%)'
    : 'linear-gradient(180deg, rgba(254, 226, 226, 0.72) 0%, rgba(254, 242, 242, 0.45) 100%)';
  const btnOutlineRoseHoverBg = isDark
    ? 'linear-gradient(180deg, rgba(244, 63, 94, 0.24) 0%, rgba(244, 63, 94, 0.11) 100%)'
    : 'linear-gradient(180deg, rgba(254, 205, 211, 0.85) 0%, rgba(254, 226, 226, 0.65) 100%)';
  const btnOutlineRoseBorder = isDark ? 'rgba(251, 113, 133, 0.40)' : 'rgba(225, 29, 72, 0.32)';
  const btnOutlineRoseShadow = 'inset 0 1px 0 rgba(255, 255, 255, 0.14)';

  if (styleId === 'swiss_editorial') {
    fieldBg = isDark ? `rgba(${theme.surface2Rgb}, 0.96)` : '#f8fafc';
    fieldBgHover = isDark ? `rgba(${theme.surface2Rgb}, 1)` : '#ffffff';
    fieldBgFocus = isDark ? `rgba(${theme.surfaceRgb}, 1)` : '#ffffff';
    fieldBorder = glassBorderHi;
    fieldRadius = '0px';
    fieldShadow = 'none';
    fieldBlur = '0px';

    btnRadius = '0px';
    btnPrimaryBg = `linear-gradient(180deg, color-mix(in srgb, ${activeHoverHex} 88%, #ffffff 12%) 0%, ${activeHex} 100%)`;
    btnPrimaryBorder = isDark ? 'rgba(255, 255, 255, 0.34)' : 'rgba(15, 23, 42, 0.30)';
    btnPrimaryShadow = 'none';
    btnSecondaryBg = 'transparent';
    btnSecondaryHoverBg = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.04)';
    btnSecondaryBorder = glassBorderHi;
    btnSecondaryShadow = 'none';
    btnEmeraldBg = 'linear-gradient(180deg, #10b981 0%, #059669 100%)';
    btnEmeraldBorder = isDark ? 'rgba(167, 243, 208, 0.42)' : 'rgba(15, 23, 42, 0.28)';
    btnEmeraldShadow = 'none';
    btnAmberBg = 'linear-gradient(180deg, #f59e0b 0%, #d97706 100%)';
    btnAmberBorder = isDark ? 'rgba(253, 230, 138, 0.42)' : 'rgba(15, 23, 42, 0.28)';
    btnAmberShadow = 'none';
    btnRoseBg = 'linear-gradient(180deg, #f43f5e 0%, #e11d48 100%)';
    btnRoseBorder = isDark ? 'rgba(254, 205, 211, 0.42)' : 'rgba(15, 23, 42, 0.28)';
    btnRoseShadow = 'none';
  } else if (styleId === 'matte_sidebar') {
    fieldBg = isDark ? '#18181b' : '#ffffff';
    fieldBgHover = isDark ? '#202024' : '#f8fafc';
    fieldBgFocus = isDark ? '#26262a' : '#ffffff';
    fieldBorder = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.14)';
    fieldRadius = '8px';
    fieldShadow = 'none';
    fieldBlur = '0px';

    btnRadius = '8px';
    if (cfg.accentId === 'slate' && !cfg.customAccentHex && isDark) {
      btnPrimaryBg = 'linear-gradient(180deg, #323236 0%, #262628 100%)';
      btnPrimaryHoverBg = 'linear-gradient(180deg, #3f3f44 0%, #2e2e32 100%)';
      btnPrimaryBorder = 'rgba(255, 255, 255, 0.14)';
      btnPrimaryShadow = 'inset 0 1px 0 rgba(255, 255, 255, 0.08)';
      btnPrimaryText = '#f4f4f5';
    } else {
      btnPrimaryBg = activeHex;
      btnPrimaryHoverBg = activeHoverHex;
      btnPrimaryBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.12)';
      btnPrimaryShadow = 'none';
    }
    btnSecondaryBg = isDark ? '#222225' : '#f8fafc';
    btnSecondaryHoverBg = isDark ? '#2a2a2e' : '#f1f5f9';
    btnSecondaryBorder = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.12)';
    btnSecondaryShadow = 'none';
  } else if (styleId === 'notebook_sheet') {
    fieldBg = isDark ? '#1b1b20' : '#ffffff';
    fieldBgHover = isDark ? '#23232a' : '#fafaf8';
    fieldBgFocus = isDark ? '#282830' : '#ffffff';
    fieldBorder = glassBorderHi;
    fieldRadius = '6px';
    fieldShadow = 'none';
    fieldBlur = '0px';

    btnRadius = '6px';
    btnPrimaryBg = activeHex;
    btnPrimaryHoverBg = activeHoverHex;
    btnPrimaryBorder = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.16)';
    btnPrimaryShadow = 'none';
    btnSecondaryBg = isDark ? '#232329' : '#f5f2ea';
    btnSecondaryHoverBg = isDark ? '#2c2c34' : '#ece7db';
    btnSecondaryBorder = glassBorder;
    btnSecondaryShadow = 'none';
  } else if (styleId === 'bento_telemetry') {
    fieldBg = isDark ? `rgba(${theme.surface2Rgb}, 0.92)` : '#f8fafc';
    fieldBgHover = isDark ? `rgba(${theme.surface2Rgb}, 1)` : '#ffffff';
    fieldBgFocus = isDark ? `rgba(${theme.surfaceRgb}, 1)` : '#ffffff';
    fieldBorder = glassBorderHi;
    fieldRadius = '10px';
    fieldShadow = 'none';
    fieldBlur = '6px';
    btnRadius = '10px';
  }

  // High-opacity floating overlay surfaces & nested form fields so underlying dashboard content never bleeds through popovers/modals
  const overlayAlphaNum = cfg.solidMode
    ? 1
    : clamp(cfg.overlayOpacity ?? DEFAULT_APPEARANCE.overlayOpacity ?? 96, 94, 100) / 100;
  const overlayAlpha = overlayAlphaNum.toFixed(2);
  const overlaySubAlpha = Math.min(1, overlayAlphaNum + 0.02).toFixed(2);
  const popoverAlpha = cfg.solidMode ? '1.00' : Math.max(0.98, overlayAlphaNum).toFixed(2);
  const overlayBlurPx = cfg.solidMode ? 0 : Math.min(40, blurPx + 10);

  const overlaySurface = `rgba(${theme.surfaceRgb}, ${overlayAlpha})`;
  const popoverSurface = `rgba(${theme.surfaceRgb}, ${popoverAlpha})`;
  const overlaySurface2 = `rgba(${theme.surface2Rgb}, ${overlaySubAlpha})`;
  const overlayBorder = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.14)';
  const overlayShadow = isDark
    ? '0 24px 56px -12px rgba(0, 0, 0, 0.78), 0 4px 16px rgba(0, 0, 0, 0.48)'
    : '0 22px 50px -12px rgba(15, 23, 42, 0.24), 0 4px 14px rgba(15, 23, 42, 0.10)';
  const overlayFieldBg = isDark
    ? `color-mix(in srgb, ${bgCanvas} 82%, rgba(${theme.surface2Rgb}, 1) 18%)`
    : '#f8fafc';
  const overlayFieldBgHover = isDark
    ? `color-mix(in srgb, ${bgCanvas} 68%, rgba(${theme.surface2Rgb}, 1) 32%)`
    : '#ffffff';
  const overlayFieldBgFocus = isDark
    ? `color-mix(in srgb, ${bgCanvas} 56%, rgba(${theme.surface2Rgb}, 1) 44%)`
    : '#ffffff';

  root.style.setProperty('--bg-canvas', bgCanvas);
  root.style.setProperty('--glass-surface', glassSurface);
  root.style.setProperty('--glass-surface-2', glassSurface2);
  root.style.setProperty('--glass-border', glassBorder);
  root.style.setProperty('--glass-border-hi', glassBorderHi);
  root.style.setProperty('--glass-blur', glassBlur);
  root.style.setProperty('--glass-radius', glassRadius);
  root.style.setProperty('--glass-spec', glassSpec);
  root.style.setProperty('--glass-shadow', glassShadow);

  root.style.setProperty('--overlay-surface', overlaySurface);
  root.style.setProperty('--popover-surface', popoverSurface);
  root.style.setProperty('--overlay-surface-2', overlaySurface2);
  root.style.setProperty('--overlay-border', overlayBorder);
  root.style.setProperty('--overlay-blur', `${overlayBlurPx}px`);
  root.style.setProperty('--overlay-shadow', overlayShadow);
  root.style.setProperty('--overlay-field-bg', overlayFieldBg);
  root.style.setProperty('--overlay-field-bg-hover', overlayFieldBgHover);
  root.style.setProperty('--overlay-field-bg-focus', overlayFieldBgFocus);

  root.style.setProperty('--field-bg', fieldBg);
  root.style.setProperty('--field-bg-hover', fieldBgHover);
  root.style.setProperty('--field-bg-focus', fieldBgFocus);
  root.style.setProperty('--field-border', fieldBorder);
  root.style.setProperty('--field-radius', fieldRadius);
  root.style.setProperty('--field-shadow', fieldShadow);
  root.style.setProperty('--field-blur', fieldBlur);
  root.style.setProperty('--field-text', fieldText);

  root.style.setProperty('--btn-radius', btnRadius);
  root.style.setProperty('--btn-primary-bg', btnPrimaryBg);
  root.style.setProperty('--btn-primary-hover-bg', btnPrimaryHoverBg);
  root.style.setProperty('--btn-primary-border', btnPrimaryBorder);
  root.style.setProperty('--btn-primary-shadow', btnPrimaryShadow);
  root.style.setProperty('--btn-primary-text', btnPrimaryText);
  root.style.setProperty('--btn-secondary-bg', btnSecondaryBg);
  root.style.setProperty('--btn-secondary-hover-bg', btnSecondaryHoverBg);
  root.style.setProperty('--btn-secondary-border', btnSecondaryBorder);
  root.style.setProperty('--btn-secondary-shadow', btnSecondaryShadow);
  root.style.setProperty('--btn-emerald-bg', btnEmeraldBg);
  root.style.setProperty('--btn-emerald-hover-bg', btnEmeraldHoverBg);
  root.style.setProperty('--btn-emerald-border', btnEmeraldBorder);
  root.style.setProperty('--btn-emerald-shadow', btnEmeraldShadow);
  root.style.setProperty('--btn-amber-bg', btnAmberBg);
  root.style.setProperty('--btn-amber-hover-bg', btnAmberHoverBg);
  root.style.setProperty('--btn-amber-border', btnAmberBorder);
  root.style.setProperty('--btn-amber-shadow', btnAmberShadow);
  root.style.setProperty('--btn-rose-bg', btnRoseBg);
  root.style.setProperty('--btn-rose-hover-bg', btnRoseHoverBg);
  root.style.setProperty('--btn-rose-border', btnRoseBorder);
  root.style.setProperty('--btn-rose-shadow', btnRoseShadow);
  root.style.setProperty('--btn-outline-rose-bg', btnOutlineRoseBg);
  root.style.setProperty('--btn-outline-rose-hover-bg', btnOutlineRoseHoverBg);
  root.style.setProperty('--btn-outline-rose-border', btnOutlineRoseBorder);
  root.style.setProperty('--btn-outline-rose-shadow', btnOutlineRoseShadow);

  root.style.setProperty('--accent-primary', activeHex);
  root.style.setProperty('--accent-hover', activeHoverHex);
  root.style.setProperty('--accent-soft', activeSoft);
  root.style.setProperty('--wp-1', theme.wp1);
  root.style.setProperty('--wp-2', theme.wp2);
  root.style.setProperty('--wp-3', theme.wp3);
  root.style.setProperty('--wp-opacity', String(cfg.wallpaperOpacity / 100));
}

export function getSpringForLevel(level: AnimationLevel) {
  if (level === 'reduced') return { duration: 0.05 };
  if (level === 'smooth') return { type: 'spring' as const, stiffness: 320, damping: 32, mass: 0.9 };
  return { type: 'spring' as const, stiffness: 460, damping: 32, mass: 0.78 };
}

const THEME_SI: Record<ThemeId, { name: string; subtitle: string }> = {
  matte_slate: {
    name: 'මැට් ස්ලේට් (Matte Slate)',
    subtitle: 'සන්සුන් #161618 අඟුරු පසුබිම, #1c1c1e කාඩ්පත් සහ ඒකවර්ණ පැහැදිලි බව',
  },
  obsidian: {
    name: 'ඔබ්සිඩියන් වීදුරු',
    subtitle: 'ගැඹුරු මධ්‍යම රාත්‍රී පසුබිම හා නිල් වීදුරු දීප්තිය',
  },
  nord: {
    name: 'නෝර්ඩික් අඳුරු',
    subtitle: 'උතුරු ධ්‍රැව රාත්‍රී පසුබිම හා හිම නිල් ආලෝකය',
  },
  gruvbox: {
    name: 'ගෘව්බොක්ස් අඳුරු',
    subtitle: 'උණුසුම් රන්වන් කහ, තඹ හා සාම්ප්‍රදායික අඳුරු වර්ණ',
  },
  catppuccin: {
    name: 'මෝකා වෙල්වට්',
    subtitle: 'මෘදු කෝපි අඳුරු පසුබිම හා දම්-නිල් පැහැයන්',
  },
  dracula: {
    name: 'ඩ්‍රැකියුලා රාත්‍රී',
    subtitle: 'දීප්තිමත් දම්, රෝස හා සිසිල් නිල් පසුබිම',
  },
  tokyo: {
    name: 'ටෝකියෝ මධ්‍යම රාත්‍රිය',
    subtitle: 'ගැඹුරු ඉන්ඩිගෝ රාත්‍රිය හා විදුලි දම් ආලෝකය',
  },
  monokai: {
    name: 'මොනොකායි ස්ටුඩියෝ',
    subtitle: 'උණුසුම් රන්, කොරල් හා මින්ට් වීදුරු පෙනුම',
  },
  rosepine: {
    name: 'රෝස් පයින් සැඳෑව',
    subtitle: 'මෘදු සැඳෑ දම්, රෝස හා වෙරළ නිල් වර්ණ',
  },
  solarized: {
    name: 'සාගර අඳුරු',
    subtitle: 'ගැඹුරු සාගර කොළ-නිල් පසුබිම හා පැහැදිලි වර්ණ',
  },
  everforest: {
    name: 'වන අඳුරු',
    subtitle: 'දිගු කාලීන අධ්‍යයනයට සුදුසු සෞම්‍ය කොළ පැහැය',
  },
  aurora: {
    name: 'අවුරෝරා ආලෝකය',
    subtitle: 'ගැඹුරු ආක්ටික් නිල් හා දිදුලන කොළ රැළි',
  },
  forest: {
    name: 'වන අභයභූමිය',
    subtitle: 'ශාන්ත හරිත වනාන්තර හා උණුසුම් රන් ආලෝකය',
  },
  crimson: {
    name: 'රක්ත වේගය',
    subtitle: 'දැඩි අධ්‍යයන වේගය සඳහා කාබන් අඟුරු පසුබිම',
  },
  daylight: {
    name: 'දිවා ආලෝකය',
    subtitle: 'පැහැදිලි සුදු වීදුරු හා මෘදු නිල් අහස',
  },
  gruvbox_light: {
    name: 'උණුසුම් පත්‍රිකා ආලෝකය',
    subtitle: 'පැරණි පත්‍රිකා පැහැය හා උණුසුම් තඹ අකුරු',
  },
  catppuccin_latte: {
    name: 'ලාටේ දිවා පත්‍රය',
    subtitle: 'පිරිසිදු සුදු කඩදාසි පසුබිම හා දම්-නිල් වීදුරු',
  },
};

const ACCENT_SI: Record<AccentId, string> = {
  blue: 'කොබෝල්ට් නිල්',
  indigo: 'ගැඹුරු ඉන්ඩිගෝ',
  cyan: 'විදුලි නිල්',
  teal: 'ආක්ටික් තද නිල්',
  emerald: 'මරකත කොළ',
  lime: 'පැහැදිලි ලයිම් කොළ',
  amber: 'සූර්ය රන්වන්',
  coral: 'උණුසුම් කොරල්',
  rose: 'රක්ත රෝස',
  fuchsia: 'දිලිසෙන දම් රෝස',
  violet: 'රාජකීය දම්',
  slate: 'මිනිරන් අළු',
};

const INTERFACE_STYLE_SI: Record<InterfaceStyleId, { name: string; description: string }> = {
  matte_sidebar: {
    name: 'මැට් පාඨක (Matte Reader)',
    description: 'හකුළා ගත හැකි වම් පැති තීරුව, #161618 මැට් අඟුරු මතුපිට සහ ඒකවර්ණ පෙනුම.',
  },
  notebook_sheet: {
    name: 'දිනපොත් පත්‍රය (Notebook Sheet)',
    description: 'තනි ඉහළ අයිකන තීරුව, තීරු 3ක දෛනික පත්‍රය සහ පැය × මිනිත්තු 10 කාල ජාලය.',
  },
  bento_telemetry: {
    name: 'බෙන්ටෝ ටෙලිමෙට්‍රි (Telemetry Bento)',
    description: 'ඉහළ පෙති තීරුව + වම් අයිකන තීරුව, තීරු 12ක #0b0c0e බෙන්ටෝ ජාලය සහ කොටස් ප්‍රගති තීරු.',
  },
  swiss_editorial: {
    name: 'ස්විස් සංස්කරණ (Swiss Editorial)',
    description: 'පෙළ පමණක් ඇති ඉහළ තීරුව, Fraunces සෙරිෆ් ශීර්ෂ, කොටු රහිත 1px රේඛා පිරිසැලසුම.',
  },
};

const WALLPAPER_SI: Record<WallpaperId, { name: string; description: string }> = {
  video: {
    name: 'සජීවී වීඩියෝ',
    description: 'එක් වීඩියෝවක් නැවත වාදනය කරන්න හෝ ඔබේ වීඩියෝ ලැයිස්තුව අතර මාරු වන්න',
  },
  aurora_mesh: {
    name: 'අවුරෝරා රැළි',
    description: 'වීදුරු පසුබිම යටින් සෙමින් ගලන වර්ණවත් ආලෝක රැළි',
  },
  starfield: {
    name: 'තරු අභ්‍යවකාශ ගමන',
    description: 'ගැඹුරු අභ්‍යවකාශයේ සුමටව චලනය වන තරු අංශු පසුබිම',
  },
  nebula_waves: {
    name: 'විශ්ව නෙබියුලා',
    description: 'බහු ස්ථර ගැඹුරකින් ගලන ආලෝක තරංග රටා',
  },
  constellation: {
    name: 'තාරකා රටා ජාලය',
    description: 'පසුබිමේ සුමටව සම්බන්ධ වී චලනය වන ජ්‍යාමිතික තරු ලක්ෂ්‍ය',
  },
  minimal_gradient: {
    name: 'සෞම්‍ය හුස්ම ගැනීම',
    description: 'මෘදු ආලෝක ස්පන්දනයක් සහිත සරල ශාන්ත පසුබිම',
  },
  solid: {
    name: 'පිරිසිදු ඒකවර්ණ',
    description: 'සජීවී චලනයන් නොමැති අවධානය බිඳ නොදමන ඒකවර්ණ පසුබිම',
  },
};

export function getThemeMetaI18n(id: ThemeId, lang: 'en' | 'si'): { name: string; subtitle: string } {
  const base = THEMES[id] || THEMES.obsidian;
  if (lang === 'si') return THEME_SI[id] || { name: base.name, subtitle: base.subtitle };
  return { name: base.name, subtitle: base.subtitle };
}

export function getAccentMetaI18n(id: AccentId, lang: 'en' | 'si'): string {
  const base = ACCENTS[id] || ACCENTS.blue;
  if (lang === 'si') return ACCENT_SI[id] || base.name;
  return base.name;
}

export function getInterfaceStyleMetaI18n(
  id: InterfaceStyleId,
  lang: 'en' | 'si'
): { name: string; description: string } {
  const base = INTERFACE_STYLES.find((s) => s.id === id) || INTERFACE_STYLES[0];
  if (lang === 'si') return INTERFACE_STYLE_SI[id] || { name: base.name, description: base.description };
  return { name: base.name, description: base.description };
}

export function getWallpaperMetaI18n(id: WallpaperId, lang: 'en' | 'si'): { name: string; description: string } {
  const base = WALLPAPERS.find((w) => w.id === id) || WALLPAPERS[0];
  if (lang === 'si') return WALLPAPER_SI[id] || { name: base.name, description: base.description };
  return { name: base.name, description: base.description };
}

