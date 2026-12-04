export interface ParsedYouTubeTarget {
  kind: 'video' | 'playlist';
  id: string;
  embedUrl: string;
  displayLabel: string;
}

export interface StudyMusicTrack {
  title: string;
  subtitle: string;
  input: string;
  category: string;
}

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{12,64}$/;

const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
  'youtube-nocookie.com',
]);

/**
 * Strictly parses a user-supplied YouTube URL or raw video ID and produces
 * an allowlisted privacy-enhanced embed URL (`youtube-nocookie.com`).
 * Returns null for invalid or unsafe inputs (e.g. javascript:, arbitrary domains).
 */
export function parseYouTubeInput(rawInput: string): ParsedYouTubeTarget | null {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 500) return null;

  if (VIDEO_ID_RE.test(trimmed)) {
    return {
      kind: 'video',
      id: trimmed,
      embedUrl: `https://www.youtube-nocookie.com/embed/${trimmed}?rel=0&modestbranding=1`,
      displayLabel: `Video (${trimmed})`,
    };
  }

  let url: URL;
  try {
    url = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  if (!ALLOWED_YT_HOSTS.has(host)) return null;

  if (host === 'youtu.be') {
    const seg = url.pathname.replace(/^\/+/, '').split('/')[0] || '';
    if (VIDEO_ID_RE.test(seg)) {
      return {
        kind: 'video',
        id: seg,
        embedUrl: `https://www.youtube-nocookie.com/embed/${seg}?rel=0&modestbranding=1`,
        displayLabel: `Video (${seg})`,
      };
    }
    return null;
  }

  const vParam = url.searchParams.get('v') || '';
  if (VIDEO_ID_RE.test(vParam)) {
    return {
      kind: 'video',
      id: vParam,
      embedUrl: `https://www.youtube-nocookie.com/embed/${vParam}?rel=0&modestbranding=1`,
      displayLabel: `Video (${vParam})`,
    };
  }

  const listParam = url.searchParams.get('list') || '';
  if (PLAYLIST_ID_RE.test(listParam)) {
    return {
      kind: 'playlist',
      id: listParam,
      embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(listParam)}&rel=0&modestbranding=1`,
      displayLabel: `Playlist (${listParam.slice(0, 12)}…)`,
    };
  }

  const pathMatch = url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
  if (pathMatch && VIDEO_ID_RE.test(pathMatch[1])) {
    const id = pathMatch[1];
    return {
      kind: 'video',
      id,
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`,
      displayLabel: `Video (${id})`,
    };
  }

  return null;
}

export const CURATED_STUDY_MUSIC_TRACKS: StudyMusicTrack[] = [
  {
    title: 'Lofi Hip Hop Radio (Beats to Relax/Study)',
    subtitle: 'Lofi Girl · Instrumental chill stream',
    input: 'jfKfPfyJRdk',
    category: 'Lofi',
  },
  {
    title: 'Synthwave / Ambient Deep Focus',
    subtitle: 'Lofi Girl Synthwave · Electronic flow',
    input: '4xDzrJKXOOY',
    category: 'Synthwave',
  },
  {
    title: '1 A.M. Study Session (Lofi Beats)',
    subtitle: 'Late night calm study mix',
    input: 'lTRiuFIWV54',
    category: 'Lofi',
  },
  {
    title: 'Classical Study Piano & Strings',
    subtitle: 'Mozart / Chopin calm acoustic focus',
    input: '4Tr0otuiQuU',
    category: 'Classical',
  },
  {
    title: 'Soft Rainy Jazz Coffee Shop',
    subtitle: 'Warm piano jazz & subtle rain',
    input: 'Dx5qFachd3A',
    category: 'Jazz',
  },
  {
    title: 'Dark Academia Classical Instrumental',
    subtitle: 'Violin & solo piano library session',
    input: '36YnV9STBqc',
    category: 'Classical',
  },
  {
    title: 'Deep Ambient Space Focus Drone',
    subtitle: 'Zero-percussion pure concentration',
    input: '5qap5aO4i9A',
    category: 'Ambient',
  },
  {
    title: 'Solo Felt Piano for Reading',
    subtitle: 'Minimalist acoustic instrumentals',
    input: 'XULUBg_ZcAU',
    category: 'Piano',
  },
  {
    title: 'Gentle Kyoto Rain & Flute Soundscape',
    subtitle: 'Soft ambient rain instrumental',
    input: 'mPZkdNFkNps',
    category: 'Nature',
  },
  {
    title: 'Deep Brown Noise Focus Blanket',
    subtitle: 'Smooth low-frequency masking',
    input: 'RqzGzwTY-6w',
    category: 'Noise',
  },
  {
    title: 'Asian Lofi / Bamboo Study Mix',
    subtitle: 'Lofi Girl · Calm late afternoon beats',
    input: 'Na0w3Mz46GA',
    category: 'Lofi',
  },
  {
    title: 'Binaural Beta Deep Problem Solving',
    subtitle: 'Instrumental ambient rhythm',
    input: 'WPni755-Krg',
    category: 'Ambient',
  },
];

export const YOUTUBE_MUSIC_SUGGESTION_CHIPS = [
  'Lofi study beats',
  'Classical piano',
  'Synthwave focus',
  'Rainy jazz cafe',
  'Ambient deep focus',
  'Brown noise',
];

export function searchCuratedStudyMusic(query: string): StudyMusicTrack[] {
  const q = query.trim().toLowerCase();
  if (!q) return CURATED_STUDY_MUSIC_TRACKS;
  const terms = q.split(/\s+/).filter(Boolean);
  const scored = CURATED_STUDY_MUSIC_TRACKS.map((track) => {
    const hay = `${track.title} ${track.subtitle} ${track.category}`.toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (track.category.toLowerCase() === term) score += 4;
      if (track.title.toLowerCase().includes(term)) score += 3;
      if (hay.includes(term)) score += 1;
    }
    return { track, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.length > 0 ? scored.map((s) => s.track) : CURATED_STUDY_MUSIC_TRACKS.slice(0, 6);
}
