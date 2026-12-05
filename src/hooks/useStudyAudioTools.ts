import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clamp } from '../lib/math.ts';
import { readJSON, writeJSON } from '../lib/safeStorage.ts';
import type {
  AmbientLayerKey,
  AmbientLayerVolumes,
  BinauralPresetId,
  BinauralPresetMeta,
  MoodistCategoryId,
  MoodistSoundId,
  MoodistSoundMeta,
  MoodistSoundVolumes,
  StudyAudioToolsController,
} from '../lib/controllerTypes.ts';

export type {
  AmbientLayerKey,
  AmbientLayerVolumes,
  BinauralPresetId,
  BinauralPresetMeta,
  MoodistCategoryId,
  MoodistSoundId,
  MoodistSoundMeta,
  MoodistSoundVolumes,
  StudyAudioToolsController,
};

export const MOODIST_CATEGORIES: Array<{
  id: MoodistCategoryId;
  label: string;
  labelSi: string;
}> = [
  { id: 'nature', label: 'Nature', labelSi: 'ස්වභාවධර්මය' },
  { id: 'water', label: 'Water', labelSi: 'ජලය' },
  { id: 'places', label: 'Places', labelSi: 'ස්ථාන' },
  { id: 'transport', label: 'Transport', labelSi: 'ගමනාගමනය' },
  { id: 'animals', label: 'Animals', labelSi: 'සතුන්' },
  { id: 'noise', label: 'Noise & Tones', labelSi: 'ඝෝෂා හා නාද' },
];

export const MOODIST_SOUNDS: MoodistSoundMeta[] = [
  // Nature
  {
    id: 'rain',
    category: 'nature',
    label: 'Light Rain',
    labelSi: 'සැහැල්ලු වැසි',
    desc: 'Soft steady rainfall with gentle breeze',
    descSi: 'මෘදු සුළඟ සමඟ සැහැල්ලු වැසි හඬ',
    gainScale: 0.5,
  },
  {
    id: 'heavy_rain',
    category: 'nature',
    label: 'Heavy Rain',
    labelSi: 'තද වැසි',
    desc: 'Dense monsoon downpour over roof canopy',
    descSi: 'වහල මත ඇදහැලෙන ධාරානිපාත වැසි හඬ',
    gainScale: 0.48,
  },
  {
    id: 'thunder',
    category: 'nature',
    label: 'Distant Thunder',
    labelSi: 'දුර ගිගුරුම්',
    desc: 'Deep rolling low-frequency storm swells',
    descSi: 'දුරින් ඇසෙන ගැඹුරු ගිගුරුම් රැළි',
    gainScale: 0.52,
  },
  {
    id: 'wind',
    category: 'nature',
    label: 'Mountain Wind',
    labelSi: 'සුළං ප්‍රවාහය',
    desc: 'Sweeping highland gust with resonant air drift',
    descSi: 'කඳුකර සුළං හමන ගැඹුරු හඬ',
    gainScale: 0.44,
  },
  {
    id: 'forest',
    category: 'nature',
    label: 'Forest Leaves',
    labelSi: 'වනාන්තර පත්‍ර',
    desc: 'Rustling canopy leaves in slow woodland air',
    descSi: 'වන පත්‍ර සෙලවෙන සන්සුන් හඬ',
    gainScale: 0.46,
  },
  {
    id: 'fireplace',
    category: 'nature',
    label: 'Campfire & Hearth',
    labelSi: 'ගිනි උදුන',
    desc: 'Deep ember warmth & soft wood crackles',
    descSi: 'උණුසුම් ගිනි පුපුරු ශබ්දය',
    gainScale: 0.5,
  },

  // Water
  {
    id: 'river',
    category: 'water',
    label: 'Forest Stream',
    labelSi: 'දිය පහර',
    desc: 'Clear bubbling creek over river stones',
    descSi: 'ගල් මතින් ගලා යන සිසිල් දිය පහර',
    gainScale: 0.48,
  },
  {
    id: 'waves',
    category: 'water',
    label: 'Ocean Waves',
    labelSi: 'සාගර රළ',
    desc: 'Slow tidal surf rolling onto calm sand',
    descSi: 'වෙරළට ගසන සන්සුන් මුහුදු රළ',
    gainScale: 0.48,
  },
  {
    id: 'underwater',
    category: 'water',
    label: 'Deep Underwater',
    labelSi: 'දිය යට නිහඬතාව',
    desc: 'Submerged pressure hum & soft hydro drift',
    descSi: 'ජලය යට ඇසෙන ගැඹුරු සන්සුන් තරංගය',
    gainScale: 0.46,
  },

  // Places
  {
    id: 'cafe',
    category: 'places',
    label: 'Warm Cafe',
    labelSi: 'උණුසුම් කැෆේ',
    desc: 'Muffled espresso room murmur & ambience',
    descSi: 'දුරින් ඇසෙන උණුසුම් කාමර පරිසර හඬ',
    gainScale: 0.42,
  },
  {
    id: 'library',
    category: 'places',
    label: 'Quiet Library',
    labelSi: 'නිහඬ පුස්තකාලය',
    desc: 'Soft air room-tone with faint page rustles',
    descSi: 'පිටු පෙරළෙන හඬ සමඟ නිහඬ කාමර පරිසරය',
    gainScale: 0.4,
  },
  {
    id: 'keyboard',
    category: 'places',
    label: 'Mechanical Keys',
    labelSi: 'යතුරුපුවරු රිද්මය',
    desc: 'Crisp distant typing cadence for co-working feel',
    descSi: 'සමාන්තර අධ්‍යයන හැඟීම දෙන මෘදු ටයිප් හඬ',
    gainScale: 0.42,
  },
  {
    id: 'clock',
    category: 'places',
    label: 'Analogue Clock',
    labelSi: 'ඔරලෝසු ටික් නාදය',
    desc: 'Measured 60 BPM studio pendulum pulse',
    descSi: 'තත්පර 1 පරතරයෙන් ඒකාකාර ඔරලෝසු නාදය',
    gainScale: 0.36,
  },

  // Transport
  {
    id: 'train',
    category: 'transport',
    label: 'Night Train',
    labelSi: 'රාත්‍රී දුම්රිය',
    desc: 'Rhythmic rail clack & smooth cabin rumble',
    descSi: 'දුම්රිය පීලි රිද්මය හා ගැඹුරු මැදිරි හඬ',
    gainScale: 0.45,
  },
  {
    id: 'airplane',
    category: 'transport',
    label: 'Airplane Cabin',
    labelSi: 'ගුවන් යානා මැදිරිය',
    desc: 'Steady cruising jet cabin pressure white drone',
    descSi: 'ඒකාකාරී ගුවන් මැදිරි සුළං හඬ',
    gainScale: 0.4,
  },
  {
    id: 'fan',
    category: 'transport',
    label: 'Desk Fan',
    labelSi: 'විදුලි පංකාව',
    desc: 'Balanced low-pass airflow & gentle 58Hz hum',
    descSi: 'ඒකාකාරී සුමට වායු ප්‍රවාහ හඬ',
    gainScale: 0.36,
  },

  // Animals
  {
    id: 'crickets',
    category: 'animals',
    label: 'Night Crickets',
    labelSi: 'රාත්‍රී රැහැයියන්',
    desc: 'Warm twilight meadow cricket chorus',
    descSi: 'රාත්‍රී තණබිම් රැහැයියන්ගේ රිද්මයානුකූල හඬ',
    gainScale: 0.34,
  },
  {
    id: 'birds',
    category: 'animals',
    label: 'Morning Birds',
    labelSi: 'උදෑසන කුරුල්ලන්',
    desc: 'Gentle dawn songbirds across sunlit trees',
    descSi: 'හිමිදිරි උදෑසන කුරුළු නාද',
    gainScale: 0.34,
  },
  {
    id: 'frogs',
    category: 'animals',
    label: 'Pond Frogs',
    labelSi: 'වැව් මැඩියන්',
    desc: 'Calm dusk pond chorus after tropical rain',
    descSi: 'වැස්සෙන් පසු සැඳෑ වැව් ඉවුරේ මැඩි හඬ',
    gainScale: 0.36,
  },

  // Noise & Tones
  {
    id: 'white_noise',
    category: 'noise',
    label: 'White Noise',
    labelSi: 'සුදු ඝෝෂාව',
    desc: 'Uniform full-spectrum masking noise floor',
    descSi: 'බාහිර ශබ්ද වසා දමන සම ඝෝෂාව',
    gainScale: 0.28,
  },
  {
    id: 'pink_noise',
    category: 'noise',
    label: 'Pink Noise',
    labelSi: 'රෝස ඝෝෂාව',
    desc: 'Balanced natural -3dB/octave focus blanket',
    descSi: 'සවන්ට සුවදායක ස්වභාවික ඝෝෂා තරංගය',
    gainScale: 0.36,
  },
  {
    id: 'brown_noise',
    category: 'noise',
    label: 'Brown Noise',
    labelSi: 'දුඹුරු ඝෝෂාව',
    desc: 'Deep velvety bass waterfall rumble for ADHD focus',
    descSi: 'ගැඹුරු අවධානය සඳහා බර මෘදු ඝෝෂා තරංගය',
    gainScale: 0.45,
  },
  {
    id: 'wind_chimes',
    category: 'noise',
    label: 'Wind Chimes',
    labelSi: 'සුළං සීනු',
    desc: 'Soft harmonic pentatonic metallic shimmer',
    descSi: 'මෘදු සුළඟින් නැගෙන සංගීත සීනු නාද',
    gainScale: 0.35,
  },
  {
    id: 'singing_bowl',
    category: 'noise',
    label: 'Tibetan Bowl',
    labelSi: 'භාවනා පාත්‍ර නාදය',
    desc: 'Warm resonant meditation drone overtones',
    descSi: 'සිත සන්සුන් කරන ගැඹුරු අනුනාද තරංගය',
    gainScale: 0.34,
  },
];

export const MOODIST_SOUND_FILES: Record<MoodistSoundId, string> = {
  rain: 'rain.mp3',
  heavy_rain: 'heavy_rain.mp3',
  thunder: 'thunder.mp3',
  wind: 'wind.mp3',
  forest: 'forest.mp3',
  fireplace: 'fireplace.mp3',
  river: 'river.mp3',
  waves: 'waves.mp3',
  underwater: 'underwater.mp3',
  cafe: 'cafe.mp3',
  library: 'library.mp3',
  keyboard: 'keyboard.mp3',
  clock: 'clock.mp3',
  train: 'train.mp3',
  airplane: 'airplane.mp3',
  fan: 'fan.mp3',
  crickets: 'crickets.mp3',
  birds: 'birds.mp3',
  frogs: 'frogs.mp3',
  white_noise: 'white_noise.mp3',
  pink_noise: 'pink_noise.mp3',
  brown_noise: 'brown_noise.mp3',
  wind_chimes: 'wind_chimes.mp3',
  singing_bowl: 'singing_bowl.mp3',
};

export const DEFAULT_SOUND_VOLUMES: MoodistSoundVolumes = MOODIST_SOUNDS.reduce(
  (acc, s) => {
    acc[s.id] = 0;
    return acc;
  },
  {} as MoodistSoundVolumes
);

export const BINAURAL_PRESETS: BinauralPresetMeta[] = [
  {
    id: 'off',
    label: 'Off',
    hzLabel: 'Bypass',
    beatHz: 0,
    carrierHz: 0,
    desc: 'Pure ambient mix without binaural entrainment',
  },
  {
    id: 'deep_work',
    label: 'Deep Work (Experimental)',
    hzLabel: '40 Hz Gamma',
    beatHz: 40,
    carrierHz: 200,
    desc: 'Experimental 40Hz stereo binaural + subtle isochronic pulse; test in N-of-1 trials below',
  },
  {
    id: 'reading',
    label: 'Reading (Experimental)',
    hzLabel: '14 Hz Beta',
    beatHz: 14,
    carrierHz: 190,
    desc: 'Experimental calm alert beta rhythm for textbook theory & reading',
  },
  {
    id: 'wind_down',
    label: 'Wind Down (Experimental)',
    hzLabel: '4 Hz Theta',
    beatHz: 4,
    carrierHz: 150,
    desc: 'Experimental gentle theta wave for power naps & post-sprint recovery',
  },
];

export const DEFAULT_LAYER_VOLUMES: AmbientLayerVolumes = {
  rain: 0,
  cafe: 0,
  fan: 0,
  fireplace: 0,
};

/**
 * Computes smooth gain multiplier (0..1) for the fade-out sleep timer.
 * Keeps full volume until the final fade window (at most 120s or half total time),
 * then eases smoothly down to 0 so power-nap audio never jolts awake.
 */
export function computeSleepFadeMultiplier(remainingSec: number, totalSec: number): number {
  if (totalSec <= 0 || remainingSec <= 0) return 1;
  const fadeWindowSec = clamp(Math.round(totalSec * 0.4), 20, 120);
  if (remainingSec >= fadeWindowSec) return 1;
  const ratio = clamp(remainingSec / fadeWindowSec, 0, 1);
  return Number((ratio * ratio).toFixed(4));
}

interface LayerNodes {
  gain: GainNode;
  cleanup: () => void;
}

interface BinauralNodes {
  gain: GainNode;
  cleanup: () => void;
}

function createNoiseBuffer(
  ctx: AudioContext,
  seconds: number,
  generator: (i: number, sampleRate: number) => number
): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = clamp(generator(i, ctx.sampleRate), -1, 1);
  }
  return buf;
}

function createPinkSampleState() {
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  return () => {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const out = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
    b6 = white * 0.115926;
    return out;
  };
}

function buildMoodistSoundNode(
  ctx: AudioContext,
  key: MoodistSoundId,
  dest: AudioNode
): LayerNodes {
  const layerGain = ctx.createGain();
  layerGain.gain.value = 0;
  layerGain.connect(dest);

  const stops: Array<() => void> = [];
  const registerNodeStop = (node: AudioScheduledSourceNode) => {
    stops.push(() => {
      try {
        node.stop();
      } catch {
        // ignore
      }
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    });
  };
  const registerDisconnect = (node: AudioNode) => {
    stops.push(() => {
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    });
  };

  if (key === 'rain' || key === 'heavy_rain') {
    const pink = createPinkSampleState();
    const isHeavy = key === 'heavy_rain';
    const buf = createNoiseBuffer(ctx, isHeavy ? 6 : 5, () => {
      const p = pink();
      const drop = isHeavy && Math.random() < 0.0025 ? (Math.random() - 0.5) * 0.45 : 0;
      return p * (isHeavy ? 1.25 : 1.0) + drop;
    });
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = isHeavy ? 260 : 420;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isHeavy ? 4800 : 3400;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = isHeavy ? 0.22 : 0.14;
    lfoGain.gain.value = isHeavy ? 750 : 550;
    lfo.connect(lfoGain).connect(lp.frequency);

    src.connect(hp).connect(lp).connect(layerGain);
    src.start();
    lfo.start();
    registerNodeStop(src);
    registerNodeStop(lfo);
    registerDisconnect(lfoGain);
    registerDisconnect(hp);
    registerDisconnect(lp);
  } else if (key === 'thunder') {
    let last = 0;
    let rumbleEnv = 0;
    const buf = createNoiseBuffer(ctx, 10, (i, sr) => {
      const white = Math.random() * 2 - 1;
      last = (last + 0.015 * white) / 1.015;
      const cycle = Math.sin((i / sr) * Math.PI * 0.2);
      if (Math.random() < 0.00018) rumbleEnv = 0.8 + Math.random() * 0.4;
      rumbleEnv *= 0.9994;
      return last * (1.8 + 1.6 * Math.max(0, cycle) + rumbleEnv * 2.4);
    });
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 175;
    lp.Q.value = 1.4;

    src.connect(lp).connect(layerGain);
    src.start();
    registerNodeStop(src);
    registerDisconnect(lp);
  } else if (key === 'wind' || key === 'forest') {
    const pink = createPinkSampleState();
    const isForest = key === 'forest';
    const buf = createNoiseBuffer(ctx, 7, () => pink() * (isForest ? 0.95 : 1.1));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isForest ? 1150 : 520;
    bp.Q.value = isForest ? 0.75 : 2.1;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = isForest ? 0.16 : 0.11;
    lfoGain.gain.value = isForest ? 420 : 280;
    lfo.connect(lfoGain).connect(bp.frequency);

    src.connect(bp).connect(layerGain);
    src.start();
    lfo.start();
    registerNodeStop(src);
    registerNodeStop(lfo);
    registerDisconnect(lfoGain);
    registerDisconnect(bp);
  } else if (key === 'fireplace') {
    let last = 0;
    let crackleEnv = 0;
    const buf = createNoiseBuffer(ctx, 5, () => {
      const white = Math.random() * 2 - 1;
      last = (last + 0.018 * white) / 1.018;
      if (Math.random() < 0.0014) {
        crackleEnv = 0.45 + Math.random() * 0.55;
      } else {
        crackleEnv *= 0.965;
      }
      const crackle = crackleEnv > 0.01 ? (Math.random() * 2 - 1) * crackleEnv * 0.42 : 0;
      return last * 2.6 + crackle;
    });
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;

    const warmBoost = ctx.createBiquadFilter();
    warmBoost.type = 'lowshelf';
    warmBoost.frequency.value = 180;
    warmBoost.gain.value = 6;

    src.connect(warmBoost).connect(lp).connect(layerGain);
    src.start();
    registerNodeStop(src);
    registerDisconnect(warmBoost);
    registerDisconnect(lp);
  } else if (key === 'river' || key === 'waves' || key === 'underwater') {
    const pink = createPinkSampleState();
    const buf = createNoiseBuffer(ctx, 8, (i, sr) => {
      const p = pink();
      if (key === 'river') {
        const bubble = Math.sin(i * 0.09) * (Math.random() < 0.02 ? 0.16 : 0.02);
        return p * 1.15 + bubble;
      }
      if (key === 'waves') {
        const surf = 0.45 + 0.55 * Math.pow((Math.sin((i / sr) * Math.PI * 0.25) + 1) / 2, 1.8);
        return p * 1.55 * surf;
      }
      return p * 1.25;
    });
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = key === 'river' ? 'bandpass' : 'lowpass';
    filter.frequency.value = key === 'river' ? 980 : key === 'waves' ? 950 : 210;
    filter.Q.value = key === 'river' ? 0.6 : 1.0;

    src.connect(filter).connect(layerGain);
    src.start();
    registerNodeStop(src);
    registerDisconnect(filter);
  } else if (key === 'cafe' || key === 'library') {
    let last = 0;
    const isLibrary = key === 'library';
    const buf = createNoiseBuffer(ctx, 6, () => {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      const murmurMod = isLibrary
        ? Math.random() < 0.0005 ? (Math.random() - 0.5) * 0.18 : 0
        : Math.random() < 0.002 ? (Math.random() - 0.5) * 0.35 : 0;
      return last * (isLibrary ? 1.5 : 2.5) + murmurMod;
    });
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.value = isLibrary ? 360 : 460;
    bp1.Q.value = 0.9;

    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'peaking';
    bp2.frequency.value = 1050;
    bp2.gain.value = isLibrary ? 1.2 : 3;

    const swell = ctx.createOscillator();
    const swellGain = ctx.createGain();
    swell.frequency.value = isLibrary ? 0.1 : 0.19;
    swellGain.gain.value = 0.12;
    const swellStage = ctx.createGain();
    swellStage.gain.value = 0.95;
    swell.connect(swellGain).connect(swellStage.gain);

    src.connect(bp1).connect(bp2).connect(swellStage).connect(layerGain);
    src.start();
    swell.start();
    registerNodeStop(src);
    registerNodeStop(swell);
    registerDisconnect(swellGain);
    registerDisconnect(bp1);
    registerDisconnect(bp2);
    registerDisconnect(swellStage);
  } else if (key === 'keyboard' || key === 'clock') {
    const isClock = key === 'clock';
    let env = 0;
    const buf = createNoiseBuffer(ctx, 4, (i, sr) => {
      if (isClock) {
        const beatPos = i % sr;
        if (beatPos === 0) env = 0.85;
        env *= 0.962;
        const clickTone = Math.sin((i / sr) * Math.PI * 2 * (Math.floor(i / sr) % 2 === 0 ? 1150 : 920));
        return clickTone * env * 0.55;
      }
      if (Math.random() < 0.00055) env = 0.4 + Math.random() * 0.45;
      env *= 0.975;
      return (Math.random() * 2 - 1) * env * 0.55;
    });
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isClock ? 1200 : 1850;
    bp.Q.value = 1.4;

    src.connect(bp).connect(layerGain);
    src.start();
    registerNodeStop(src);
    registerDisconnect(bp);
  } else if (key === 'train' || key === 'airplane' || key === 'fan') {
    let last = 0;
    const buf = createNoiseBuffer(ctx, 4, (i, sr) => {
      const white = Math.random() * 2 - 1;
      last = (last + 0.025 * white) / 1.025;
      if (key === 'train') {
        const beat = (i % Math.floor(sr * 1.15)) / sr;
        const clack = (beat < 0.04 || (beat > 0.16 && beat < 0.2)) ? 0.38 : 0;
        return last * 2.5 + clack * (Math.random() * 2 - 1) * 0.35;
      }
      return last * 2.8;
    });
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = key === 'airplane' ? 420 : key === 'train' ? 350 : 280;
    lp.Q.value = 0.7;

    const hum = ctx.createOscillator();
    hum.type = 'sine';
    hum.frequency.value = key === 'airplane' ? 92 : key === 'train' ? 66 : 58;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.03;

    src.connect(lp).connect(layerGain);
    hum.connect(humGain).connect(layerGain);
    src.start();
    hum.start();
    registerNodeStop(src);
    registerNodeStop(hum);
    registerDisconnect(lp);
    registerDisconnect(humGain);
  } else if (key === 'crickets' || key === 'birds' || key === 'frogs') {
    const intervalSec = key === 'crickets' ? 4 : 8;
    let phaseEnv = 0;
    let nextTriggerAt = 400;
    let chirpFreq = key === 'crickets' ? 4150 : key === 'birds' ? 2550 : 420;
    const buf = createNoiseBuffer(ctx, intervalSec, (i, sr) => {
      if (i >= nextTriggerAt) {
        phaseEnv = 0.55;
        chirpFreq =
          key === 'crickets'
            ? 3950 + Math.random() * 350
            : key === 'birds'
              ? 2100 + Math.random() * 1400
              : 340 + Math.random() * 120;
        const stepMs =
          key === 'crickets'
            ? 85 + Math.random() * 75
            : key === 'birds'
              ? 280 + Math.random() * 750
              : 320 + Math.random() * 680;
        nextTriggerAt = i + Math.floor((sr * stepMs) / 1000);
      }
      phaseEnv *= key === 'crickets' ? 0.994 : 0.9965;
      const carrier = Math.sin((i / sr) * Math.PI * 2 * chirpFreq);
      const pulse = key === 'crickets' ? (0.5 + 0.5 * Math.sin((i / sr) * Math.PI * 36)) : 1;
      return carrier * pulse * phaseEnv * 0.42;
    });
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = key === 'crickets' ? 4100 : key === 'birds' ? 2700 : 480;
    bp.Q.value = 1.6;

    src.connect(bp).connect(layerGain);
    src.start();
    registerNodeStop(src);
    registerDisconnect(bp);
  } else if (key === 'wind_chimes' || key === 'singing_bowl') {
    const notes =
      key === 'wind_chimes' ? [523.25, 659.25, 783.99, 987.77, 1046.5] : [174, 261, 348];
    const oscs = notes.map((f, idx) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = key === 'wind_chimes' ? 0.11 + idx * 0.043 : 0.08 + idx * 0.03;

      const noteGain = ctx.createGain();
      noteGain.gain.value = key === 'wind_chimes' ? 0.035 : 0.06 / (idx + 1);
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = key === 'wind_chimes' ? 0.035 : 0.025;

      lfo.connect(lfoGain).connect(noteGain.gain);
      o.connect(noteGain).connect(layerGain);
      o.start();
      lfo.start();
      registerNodeStop(o);
      registerNodeStop(lfo);
      registerDisconnect(noteGain);
      registerDisconnect(lfoGain);
      return o;
    });
    void oscs;
  } else {
    // white_noise | pink_noise | brown_noise
    const pink = createPinkSampleState();
    let brownLast = 0;
    const buf = createNoiseBuffer(ctx, 6, () => {
      if (key === 'white_noise') return (Math.random() * 2 - 1) * 0.35;
      if (key === 'pink_noise') return pink();
      const white = Math.random() * 2 - 1;
      brownLast = (brownLast + 0.02 * white) / 1.02;
      return brownLast * 3.0;
    });
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = key === 'brown_noise' ? 480 : key === 'pink_noise' ? 5200 : 12000;

    src.connect(filter).connect(layerGain);
    src.start();
    registerNodeStop(src);
    registerDisconnect(filter);
  }

  return {
    gain: layerGain,
    cleanup: () => {
      stops.forEach((fn) => {
        try {
          fn();
        } catch {
          // ignore
        }
      });
      try {
        layerGain.disconnect();
      } catch {
        // ignore
      }
    },
  };
}

function buildMoodistAudioLayer(
  ctx: AudioContext,
  key: MoodistSoundId,
  dest: AudioNode
): LayerNodes {
  const layerGain = ctx.createGain();
  layerGain.gain.value = 0;
  layerGain.connect(dest);

  let disposed = false;
  let fallbackNode: LayerNodes | null = null;
  let audio: HTMLAudioElement | null = null;
  let mediaSource: MediaElementAudioSourceNode | null = null;

  const activateFallback = () => {
    if (disposed || fallbackNode) return;
    try {
      audio?.pause();
    } catch {
      // ignore
    }
    try {
      mediaSource?.disconnect();
    } catch {
      // ignore
    }
    fallbackNode = buildMoodistSoundNode(ctx, key, layerGain);
    fallbackNode.gain.gain.value = 1;
  };

  const fileName = MOODIST_SOUND_FILES[key];
  if (
    typeof Audio !== 'undefined' &&
    fileName &&
    typeof ctx.createMediaElementSource === 'function'
  ) {
    try {
      const el = new Audio();
      el.loop = true;
      el.preload = 'none';
      el.src = `./sounds/${fileName}`;
      el.addEventListener('error', activateFallback, { once: true });

      const source = ctx.createMediaElementSource(el);
      source.connect(layerGain);
      audio = el;
      mediaSource = source;

      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        void playPromise.catch((err: unknown) => {
          if (disposed) return;
          const errName = (err as { name?: string } | null)?.name;
          if (errName === 'AbortError') return;
          activateFallback();
        });
      }
    } catch {
      activateFallback();
    }
  } else {
    activateFallback();
  }

  return {
    gain: layerGain,
    cleanup: () => {
      disposed = true;
      if (fallbackNode) {
        fallbackNode.cleanup();
        fallbackNode = null;
      }
      if (mediaSource) {
        try {
          mediaSource.disconnect();
        } catch {
          // ignore
        }
        mediaSource = null;
      }
      if (audio) {
        try {
          audio.removeEventListener('error', activateFallback);
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        } catch {
          // ignore
        }
        audio = null;
      }
      try {
        layerGain.disconnect();
      } catch {
        // ignore
      }
    },
  };
}

function buildBinauralNodes(
  ctx: AudioContext,
  preset: BinauralPresetMeta,
  dest: AudioNode
): BinauralNodes {
  const bGain = ctx.createGain();
  bGain.gain.value = 0.16;
  bGain.connect(dest);

  const merger = ctx.createChannelMerger(2);
  const oscL = ctx.createOscillator();
  const oscR = ctx.createOscillator();
  oscL.type = 'sine';
  oscR.type = 'sine';
  oscL.frequency.value = preset.carrierHz;
  oscR.frequency.value = preset.carrierHz + preset.beatHz;

  const pulseStage = ctx.createGain();
  pulseStage.gain.value = 0.88;
  const mod = ctx.createOscillator();
  const modGain = ctx.createGain();
  mod.frequency.value = preset.beatHz;
  modGain.gain.value = 0.08;
  mod.connect(modGain).connect(pulseStage.gain);

  oscL.connect(merger, 0, 0);
  oscR.connect(merger, 0, 1);
  merger.connect(pulseStage).connect(bGain);

  oscL.start();
  oscR.start();
  mod.start();

  return {
    gain: bGain,
    cleanup: () => {
      try {
        oscL.stop();
        oscR.stop();
        mod.stop();
        oscL.disconnect();
        oscR.disconnect();
        mod.disconnect();
        modGain.disconnect();
        merger.disconnect();
        pulseStage.disconnect();
        bGain.disconnect();
      } catch {
        // ignore
      }
    },
  };
}

const AUDIO_TIMER_STORAGE_KEY = 'learnos_audio_timers_v1';

interface PersistedAudioTimers {
  chimeIntervalMin: number;
  chimeActive: boolean;
  chimeEndAt: number | null;
  sleepTimerTotalMin: number;
  sleepTimerEndAt: number | null;
}

function readPersistedAudioTimers(): PersistedAudioTimers | null {
  const parsed = readJSON<Partial<PersistedAudioTimers> | null>(AUDIO_TIMER_STORAGE_KEY, null);
  if (!parsed) return null;
  return {
    chimeIntervalMin: clamp(Math.round(Number(parsed.chimeIntervalMin) || 25), 5, 180),
    chimeActive: Boolean(parsed.chimeActive),
    chimeEndAt: typeof parsed.chimeEndAt === 'number' ? parsed.chimeEndAt : null,
    sleepTimerTotalMin: clamp(Math.round(Number(parsed.sleepTimerTotalMin) || 0), 0, 180),
    sleepTimerEndAt: typeof parsed.sleepTimerEndAt === 'number' ? parsed.sleepTimerEndAt : null,
  };
}

function writePersistedAudioTimers(state: PersistedAudioTimers): void {
  writeJSON(AUDIO_TIMER_STORAGE_KEY, state);
}

const AUDIO_PREFS_STORAGE_KEY = 'learnos_audio_prefs_v1';

interface PersistedAudioPrefs {
  autoStartChimeOnLaunch: boolean;
}

function readPersistedAudioPrefs(): PersistedAudioPrefs {
  const parsed = readJSON<Partial<PersistedAudioPrefs> | null>(AUDIO_PREFS_STORAGE_KEY, null);
  return {
    autoStartChimeOnLaunch: Boolean(parsed?.autoStartChimeOnLaunch),
  };
}

function writePersistedAudioPrefs(prefs: PersistedAudioPrefs): void {
  writeJSON(AUDIO_PREFS_STORAGE_KEY, prefs);
}

const TEMPTATION_BUNDLE_STORAGE_KEY = 'learnos_temptation_bundle_v1';

export function useStudyAudioTools(options?: { bundleTimerActive?: boolean }): StudyAudioToolsController {
  const initialAutoStartChime = useMemo(() => readPersistedAudioPrefs().autoStartChimeOnLaunch, []);
  const initialTimers = useMemo(() => {
    const saved = readPersistedAudioTimers();
    const now = Date.now();
    const chimeInt = saved?.chimeIntervalMin ?? 25;
    let chimeAct = initialAutoStartChime && Boolean(saved?.chimeActive);
    let chimeRem = chimeInt * 60;
    let chimeEnd = saved?.chimeEndAt ?? null;
    if (chimeAct && chimeEnd) {
      const rem = Math.ceil((chimeEnd - now) / 1000);
      if (rem > 0) {
        chimeRem = rem;
      } else {
        const intervalMs = chimeInt * 60_000;
        const missedCycles = Math.floor((now - chimeEnd) / intervalMs) + 1;
        chimeEnd = chimeEnd + missedCycles * intervalMs;
        chimeRem = Math.max(1, Math.ceil((chimeEnd - now) / 1000));
      }
    } else {
      chimeAct = false;
      chimeEnd = null;
    }

    return {
      chimeInt,
      chimeAct,
      chimeRem,
      chimeEnd,
      sleepTot: 0,
      sleepRem: 0,
      sleepEnd: null as number | null,
    };
  }, [initialAutoStartChime]);

  const [soundVolumes, setSoundVolumes] = useState<MoodistSoundVolumes>({
    ...DEFAULT_SOUND_VOLUMES,
  });
  const [masterVol, setMasterVol] = useState<number>(60);
  const [globalMuted, setGlobalMutedState] = useState<boolean>(false);
  const [binauralPreset, setBinauralPresetState] = useState<BinauralPresetId>('off');

  // Sleep fade-out timer state
  const [sleepTimerTotalMin, setSleepTimerTotalMin] = useState<number>(initialTimers.sleepTot);
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState<number>(initialTimers.sleepRem);

  // Interval chime state
  const [chimeIntervalMin, setChimeIntervalMin] = useState<number>(initialTimers.chimeInt);
  const [chimeActive, setChimeActive] = useState<boolean>(initialTimers.chimeAct);
  const [chimeRemainingSec, setChimeRemainingSec] = useState<number>(initialTimers.chimeRem);
  const [chimesTriggered, setChimesTriggered] = useState<number>(0);
  const [autoStartChimeOnLaunch, setAutoStartChimeOnLaunchState] = useState<boolean>(initialAutoStartChime);

  const setAutoStartChimeOnLaunch = useCallback((enabled: boolean) => {
    setAutoStartChimeOnLaunchState(enabled);
    writePersistedAudioPrefs({ autoStartChimeOnLaunch: enabled });
  }, []);

  // Temptation Bundling — lock reward YouTube / audio to active paper or workout timer
  const [temptationBundlingEnabled, setTemptationBundlingEnabledState] = useState<boolean>(() =>
    readJSON<boolean>(TEMPTATION_BUNDLE_STORAGE_KEY, false)
  );
  const [rewardYtInput, setRewardYtInput] = useState<string>(
    'https://www.youtube.com/watch?v=jfKfPfyJRdk'
  );
  const [rewardYtTitle, setRewardYtTitle] = useState<string>('Lofi Girl — Study Beats');
  const [rewardYtPlaying, setRewardYtPlayingState] = useState<boolean>(false);
  const bundleTimerActive = Boolean(options?.bundleTimerActive);
  const temptationBundleUnlocked = !temptationBundlingEnabled || bundleTimerActive;

  const ctxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const soundNodesRef = useRef<Partial<Record<MoodistSoundId, LayerNodes>>>({});
  const binauralNodesRef = useRef<BinauralNodes | null>(null);

  const masterVolRef = useRef(masterVol);
  masterVolRef.current = masterVol;
  const globalMutedRef = useRef(globalMuted);
  globalMutedRef.current = globalMuted;
  const sleepRemainingRef = useRef(sleepTimerRemainingSec);
  sleepRemainingRef.current = sleepTimerRemainingSec;
  const sleepTotalSecRef = useRef(sleepTimerTotalMin * 60);
  sleepTotalSecRef.current = sleepTimerTotalMin * 60;
  const sleepEndAtRef = useRef<number | null>(initialTimers.sleepEnd);
  const chimeRemainingRef = useRef(chimeRemainingSec);
  chimeRemainingRef.current = chimeRemainingSec;
  const chimeEndAtRef = useRef<number | null>(initialTimers.chimeEnd);

  const syncTimerStorage = useCallback(
    (patch?: Partial<PersistedAudioTimers>) => {
      writePersistedAudioTimers({
        chimeIntervalMin: patch?.chimeIntervalMin ?? chimeIntervalMin,
        chimeActive: patch?.chimeActive ?? chimeActive,
        chimeEndAt: patch?.chimeEndAt !== undefined ? patch.chimeEndAt : chimeEndAtRef.current,
        sleepTimerTotalMin: patch?.sleepTimerTotalMin ?? sleepTimerTotalMin,
        sleepTimerEndAt:
          patch?.sleepTimerEndAt !== undefined ? patch.sleepTimerEndAt : sleepEndAtRef.current,
      });
    },
    [chimeActive, chimeIntervalMin, sleepTimerTotalMin]
  );

  const ensureCtxAndMaster = useCallback(() => {
    if (!ctxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctxRef.current = new Ctx();
    }
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (!masterGainRef.current) {
      const mg = ctx.createGain();
      mg.gain.value = globalMutedRef.current ? 0.0001 : (masterVolRef.current / 100) * 0.6;
      mg.connect(ctx.destination);
      masterGainRef.current = mg;
    }
    return { ctx, master: masterGainRef.current };
  }, []);

  const syncMasterGain = useCallback(
    (volPct: number, remSec: number, totSec: number, isMuted = globalMutedRef.current) => {
      if (!masterGainRef.current || !ctxRef.current) return;
      const mult = computeSleepFadeMultiplier(remSec, totSec);
      const target = isMuted ? 0.0001 : Math.max(0.0001, (volPct / 100) * 0.6 * mult);
      masterGainRef.current.gain.setTargetAtTime(target, ctxRef.current.currentTime, 0.05);
    },
    []
  );

  const setGlobalMuted = useCallback(
    (muted: boolean) => {
      globalMutedRef.current = muted;
      setGlobalMutedState(muted);
      syncMasterGain(masterVolRef.current, sleepRemainingRef.current, sleepTotalSecRef.current, muted);
    },
    [syncMasterGain]
  );

  const setSoundVolume = useCallback(
    (key: MoodistSoundId, rawVol: number) => {
      const vol = clamp(Math.round(rawVol), 0, 100);
      setSoundVolumes((prev) => ({ ...prev, [key]: vol }));

      if (vol === 0) {
        const existing = soundNodesRef.current[key];
        if (existing) {
          existing.cleanup();
          delete soundNodesRef.current[key];
        }
        return;
      }

      const { ctx, master } = ensureCtxAndMaster();
      syncMasterGain(masterVolRef.current, sleepRemainingRef.current, sleepTotalSecRef.current);
      let node = soundNodesRef.current[key];
      if (!node) {
        node = buildMoodistAudioLayer(ctx, key, master);
        soundNodesRef.current[key] = node;
      }
      const meta = MOODIST_SOUNDS.find((m) => m.id === key);
      const scale = meta?.gainScale ?? 0.45;
      node.gain.gain.setTargetAtTime((vol / 100) * scale, ctx.currentTime, 0.08);
    },
    [ensureCtxAndMaster, syncMasterGain]
  );

  const applySoundMix = useCallback(
    (mix: Partial<Record<MoodistSoundId, number>>) => {
      (Object.keys(DEFAULT_SOUND_VOLUMES) as MoodistSoundId[]).forEach((id) => {
        const target = mix[id] ?? 0;
        setSoundVolume(id, target);
      });
    },
    [setSoundVolume]
  );

  const resetAllSounds = useCallback(() => {
    (Object.keys(soundNodesRef.current) as MoodistSoundId[]).forEach((k) => {
      soundNodesRef.current[k]?.cleanup();
      delete soundNodesRef.current[k];
    });
    setSoundVolumes({ ...DEFAULT_SOUND_VOLUMES });
  }, []);

  const randomizeSoundMix = useCallback(
    (
      category: MoodistCategoryId | 'all' | 'favorites' = 'all',
      favorites: MoodistSoundId[] = []
    ): MoodistSoundId[] => {
      const pool = MOODIST_SOUNDS.filter((s) => {
        if (category === 'favorites') return favorites.includes(s.id);
        if (category === 'all') return true;
        return s.category === category;
      });
      const sourcePool = pool.length > 0 ? pool : MOODIST_SOUNDS;
      const count = Math.min(sourcePool.length, 2 + Math.floor(Math.random() * 3));
      const shuffled = [...sourcePool].sort(() => Math.random() - 0.5).slice(0, count);
      const mix: Partial<Record<MoodistSoundId, number>> = {};
      shuffled.forEach((item, idx) => {
        mix[item.id] = idx === 0 ? 55 : Math.round((25 + Math.random() * 40) / 5) * 5;
      });
      applySoundMix(mix);
      return shuffled.map((s) => s.id);
    },
    [applySoundMix]
  );

  // Backward-compatible 4-layer getters/setters
  const layers = useMemo<AmbientLayerVolumes>(
    () => ({
      rain: soundVolumes.rain,
      cafe: soundVolumes.cafe,
      fan: soundVolumes.fan,
      fireplace: soundVolumes.fireplace,
    }),
    [soundVolumes.cafe, soundVolumes.fan, soundVolumes.fireplace, soundVolumes.rain]
  );

  const setLayerVolume = useCallback(
    (key: AmbientLayerKey, rawVol: number) => {
      setSoundVolume(key, rawVol);
    },
    [setSoundVolume]
  );

  const setAllLayers = useCallback(
    (next: Partial<AmbientLayerVolumes>) => {
      (Object.keys(DEFAULT_LAYER_VOLUMES) as AmbientLayerKey[]).forEach((k) => {
        if (next[k] !== undefined) {
          setSoundVolume(k, next[k]!);
        }
      });
    },
    [setSoundVolume]
  );

  const setBinauralPreset = useCallback(
    (presetId: BinauralPresetId) => {
      setBinauralPresetState(presetId);
      if (binauralNodesRef.current) {
        binauralNodesRef.current.cleanup();
        binauralNodesRef.current = null;
      }
      if (presetId === 'off') return;
      const meta = BINAURAL_PRESETS.find((p) => p.id === presetId);
      if (!meta || meta.beatHz <= 0) return;
      const { ctx, master } = ensureCtxAndMaster();
      syncMasterGain(masterVolRef.current, sleepRemainingRef.current, sleepTotalSecRef.current);
      binauralNodesRef.current = buildBinauralNodes(ctx, meta, master);
    },
    [ensureCtxAndMaster, syncMasterGain]
  );

  const stopAmbientAudio = useCallback(() => {
    resetAllSounds();
    if (binauralNodesRef.current) {
      binauralNodesRef.current.cleanup();
      binauralNodesRef.current = null;
    }
    setBinauralPresetState('off');
    sleepEndAtRef.current = null;
    setSleepTimerTotalMin(0);
    setSleepTimerRemainingSec(0);
    sleepRemainingRef.current = 0;
    syncTimerStorage({ sleepTimerTotalMin: 0, sleepTimerEndAt: null });
  }, [resetAllSounds, syncTimerStorage]);

  useEffect(() => {
    syncMasterGain(masterVol, sleepTimerRemainingSec, sleepTimerTotalMin * 60, globalMuted);
  }, [masterVol, sleepTimerRemainingSec, sleepTimerTotalMin, globalMuted, syncMasterGain]);

  const startSleepTimer = useCallback(
    (minutes: number) => {
      const cleanMin = clamp(Math.round(minutes), 0, 180);
      setSleepTimerTotalMin(cleanMin);
      const secs = cleanMin * 60;
      const endAt = cleanMin > 0 ? Date.now() + secs * 1000 : null;
      sleepEndAtRef.current = endAt;
      sleepRemainingRef.current = secs;
      setSleepTimerRemainingSec(secs);
      syncTimerStorage({ sleepTimerTotalMin: cleanMin, sleepTimerEndAt: endAt });
    },
    [syncTimerStorage]
  );

  const stopSleepTimer = useCallback(() => {
    startSleepTimer(0);
  }, [startSleepTimer]);

  useEffect(() => {
    if (sleepTimerTotalMin <= 0) return;
    const id = window.setInterval(() => {
      const endAt = sleepEndAtRef.current;
      const next = endAt ? Math.ceil((endAt - Date.now()) / 1000) : sleepRemainingRef.current - 1;
      if (next <= 0) {
        sleepRemainingRef.current = 0;
        stopAmbientAudio();
      } else {
        sleepRemainingRef.current = next;
        setSleepTimerRemainingSec(next);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerTotalMin, stopAmbientAudio]);

  const playChimeBell = useCallback(() => {
    if (globalMutedRef.current) return;
    const { ctx } = ensureCtxAndMaster();
    const now = ctx.currentTime;
    const freqs = [528, 792, 1056];
    freqs.forEach((f, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, now + idx * 0.06);
      g.gain.setValueAtTime(0.0001, now + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.18 / (idx + 1), now + idx * 0.06 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.06 + 1.45);
      o.connect(g).connect(ctx.destination);
      o.start(now + idx * 0.06);
      o.stop(now + idx * 0.06 + 1.5);
    });
  }, [ensureCtxAndMaster]);

  useEffect(() => {
    if (!chimeActive) return;
    const id = window.setInterval(() => {
      const endAt = chimeEndAtRef.current;
      const next = endAt ? Math.ceil((endAt - Date.now()) / 1000) : chimeRemainingRef.current - 1;
      if (next <= 0) {
        const resetSec = chimeIntervalMin * 60;
        const nextEnd = Date.now() + resetSec * 1000;
        chimeEndAtRef.current = nextEnd;
        chimeRemainingRef.current = resetSec;
        setChimeRemainingSec(resetSec);
        syncTimerStorage({ chimeActive: true, chimeEndAt: nextEnd });
        playChimeBell();
        setChimesTriggered((c) => c + 1);
      } else {
        chimeRemainingRef.current = next;
        setChimeRemainingSec(next);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [chimeActive, chimeIntervalMin, playChimeBell, syncTimerStorage]);

  const startChime = useCallback(
    (intervalMin?: number) => {
      void ensureCtxAndMaster();
      const targetMin = intervalMin ?? chimeIntervalMin;
      if (intervalMin !== undefined) {
        setChimeIntervalMin(intervalMin);
      }
      const secs = targetMin * 60;
      const nextEnd = Date.now() + secs * 1000;
      chimeEndAtRef.current = nextEnd;
      chimeRemainingRef.current = secs;
      setChimeRemainingSec(secs);
      setChimeActive(true);
      syncTimerStorage({ chimeIntervalMin: targetMin, chimeActive: true, chimeEndAt: nextEnd });
    },
    [chimeIntervalMin, ensureCtxAndMaster, syncTimerStorage]
  );

  const stopChime = useCallback(() => {
    chimeEndAtRef.current = null;
    setChimeActive(false);
    const secs = chimeIntervalMin * 60;
    chimeRemainingRef.current = secs;
    setChimeRemainingSec(secs);
    syncTimerStorage({ chimeActive: false, chimeEndAt: null });
  }, [chimeIntervalMin, syncTimerStorage]);

  const toggleChime = useCallback(() => {
    if (!chimeActive) startChime();
    else stopChime();
  }, [chimeActive, startChime, stopChime]);

  const updateChimeInterval = useCallback(
    (mins: number) => {
      setChimeIntervalMin(mins);
      if (!chimeActive) {
        const secs = mins * 60;
        chimeRemainingRef.current = secs;
        setChimeRemainingSec(secs);
        syncTimerStorage({ chimeIntervalMin: mins, chimeActive: false, chimeEndAt: null });
      } else {
        const secs = mins * 60;
        const nextEnd = Date.now() + secs * 1000;
        chimeEndAtRef.current = nextEnd;
        chimeRemainingRef.current = secs;
        setChimeRemainingSec(secs);
        syncTimerStorage({ chimeIntervalMin: mins, chimeActive: true, chimeEndAt: nextEnd });
      }
    },
    [chimeActive, syncTimerStorage]
  );

  useEffect(() => {
    return () => {
      (Object.keys(soundNodesRef.current) as MoodistSoundId[]).forEach((k) => {
        soundNodesRef.current[k]?.cleanup();
      });
      binauralNodesRef.current?.cleanup();
      if (ctxRef.current && ctxRef.current.state !== 'closed') {
        void ctxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const activeSoundIds = useMemo<MoodistSoundId[]>(
    () =>
      (Object.entries(soundVolumes) as Array<[MoodistSoundId, number]>)
        .filter(([, v]) => v > 0)
        .map(([k]) => k),
    [soundVolumes]
  );

  const hasAmbientPlaying = useMemo(
    () => activeSoundIds.length > 0 || binauralPreset !== 'off',
    [activeSoundIds.length, binauralPreset]
  );

  const activeLayerNames = useMemo(
    () => activeSoundIds as string[],
    [activeSoundIds]
  );

  const setTemptationBundlingEnabled = useCallback((enabled: boolean) => {
    setTemptationBundlingEnabledState(enabled);
    writeJSON(TEMPTATION_BUNDLE_STORAGE_KEY, enabled);
    if (enabled && !bundleTimerActive) {
      setRewardYtPlayingState(false);
    }
  }, [bundleTimerActive]);

  const setRewardYtTrack = useCallback((input: string, title?: string) => {
    const clean = input.trim();
    if (!clean) return;
    setRewardYtInput(clean);
    setRewardYtTitle((title && title.trim()) || clean);
  }, []);

  const wasAutoPausedByBundleRef = useRef(false);

  const setRewardYtPlaying = useCallback(
    (playing: boolean) => {
      if (!playing) {
        wasAutoPausedByBundleRef.current = false;
      }
      if (playing && (!temptationBundleUnlocked || globalMutedRef.current)) {
        setRewardYtPlayingState(false);
        return;
      }
      setRewardYtPlayingState(playing);
    },
    [temptationBundleUnlocked]
  );

  useEffect(() => {
    if ((!temptationBundleUnlocked || globalMuted) && rewardYtPlaying) {
      wasAutoPausedByBundleRef.current = true;
      setRewardYtPlayingState(false);
    } else if (temptationBundleUnlocked && !globalMuted && !rewardYtPlaying && wasAutoPausedByBundleRef.current) {
      wasAutoPausedByBundleRef.current = false;
      setRewardYtPlayingState(true);
    }
  }, [globalMuted, rewardYtPlaying, temptationBundleUnlocked]);

  return {
    soundVolumes,
    setSoundVolume,
    applySoundMix,
    randomizeSoundMix,
    resetAllSounds,
    activeSoundIds,
    layers,
    masterVol,
    setMasterVol,
    globalMuted,
    setGlobalMuted,
    setLayerVolume,
    setAllLayers,
    binauralPreset,
    setBinauralPreset,
    sleepTimerTotalMin,
    sleepTimerRemainingSec,
    startSleepTimer,
    stopSleepTimer,
    stopAmbientAudio,
    hasAmbientPlaying,
    activeLayerNames,
    chimeIntervalMin,
    updateChimeInterval,
    chimeActive,
    chimeRemainingSec,
    chimesTriggered,
    autoStartChimeOnLaunch,
    setAutoStartChimeOnLaunch,
    startChime,
    stopChime,
    toggleChime,
    playChimeBell,
    temptationBundlingEnabled,
    setTemptationBundlingEnabled,
    temptationBundleUnlocked,
    rewardYtInput,
    rewardYtTitle,
    rewardYtPlaying,
    setRewardYtTrack,
    setRewardYtPlaying,
  };
}

let sharedCueMuted = false;
let sharedCueCtx: AudioContext | null = null;

export function setAudioMuted(next: boolean): void {
  sharedCueMuted = next;
}

function getSharedCueAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedCueCtx && sharedCueCtx.state !== 'closed') {
    return sharedCueCtx;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  sharedCueCtx = new AudioCtx();
  return sharedCueCtx;
}

function playToneSequence(
  notes: Array<[number, number, number?]>,
  type: OscillatorType = 'sine',
  peakGain = 0.13
): void {
  if (sharedCueMuted || typeof window === 'undefined') return;
  try {
    const ctx = getSharedCueAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    let offset = 0;
    for (const [freq, dur, gap = 0.04] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      const tStart = ctx.currentTime + offset;
      osc.frequency.setValueAtTime(freq, tStart);
      gain.gain.setValueAtTime(0.0001, tStart);
      gain.gain.exponentialRampToValueAtTime(peakGain, tStart + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, tStart + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(tStart);
      osc.stop(tStart + dur + 0.02);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      offset += dur + gap;
    }
  } catch {
    // Ignore audio context autoplay blocks
  }
}

export function playStartTone(): void {
  playToneSequence(
    [
      [440, 0.1, 0.03],
      [587.33, 0.15, 0.02],
    ],
    'triangle',
    0.12
  );
}

export function playCompleteTone(): void {
  playToneSequence(
    [
      [523.25, 0.11, 0.02],
      [659.25, 0.11, 0.02],
      [783.99, 0.13, 0.02],
      [1046.5, 0.25, 0.02],
    ],
    'sine',
    0.14
  );
}

export function playErrorTone(): void {
  playToneSequence(
    [
      [230, 0.14, 0.05],
      [180, 0.22, 0.02],
    ],
    'sawtooth',
    0.09
  );
}
