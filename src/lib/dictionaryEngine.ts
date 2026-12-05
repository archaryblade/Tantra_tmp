import { readJSON, writeJSON } from './safeStorage.ts';

export interface DictDefinition {
  definition: string;
  example?: string;
  synonyms?: string[];
  antonyms?: string[];
}

export interface DictMeaning {
  partOfSpeech: string;
  definitions: DictDefinition[];
  synonyms?: string[];
  antonyms?: string[];
}

export interface DictEntry {
  word: string;
  phonetic?: string;
  audioUrl?: string;
  origin?: string;
  source: 'dictionaryapi' | 'datamuse' | 'offline_glossary' | 'not_found';
  meanings: DictMeaning[];
  suggestions?: string[];
  error?: string;
}

const DICT_CACHE_STORAGE_KEY = 'tantra_dict_cache_v1';
const MAX_LOCAL_DICT_ENTRIES = 120;

const OFFLINE_STUDY_GLOSSARY: Record<string, DictEntry> = {
  parakeet: {
    word: 'parakeet',
    phonetic: '/ˈpær.ə.kiːt/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition:
              'Any of numerous small-to-medium-sized parrots with long pointed tails; also the name of NVIDIA’s fast FastConformer-TDT automatic speech recognition model family.',
            example: 'The English-only Parakeet speech model transcribes dictation locally on device.',
          },
        ],
        synonyms: ['parroquet', 'budgerigar'],
      },
    ],
  },
  murmur: {
    word: 'murmur',
    phonetic: '/ˈmɜː.mər/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition: 'A low, continuous, soft sound or quiet utterance.',
            example: 'He dictated quick study notes in a quiet murmur.',
          },
        ],
        synonyms: ['whisper', 'hum', 'mutter'],
      },
      {
        partOfSpeech: 'verb',
        definitions: [
          {
            definition: 'To speak softly or indistinctly in a low voice.',
          },
        ],
      },
    ],
  },
  entropy: {
    word: 'entropy',
    phonetic: '/ˈɛn.trə.pi/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition:
              'A thermodynamic quantity representing the unavailability of a system’s thermal energy for conversion into mechanical work, often interpreted as the degree of disorder or number of accessible microstates.',
            example: 'Spontaneous processes in an isolated system increase total entropy.',
          },
          {
            definition:
              'In information theory, the average rate of uncertainty or surprise inherent in a variable’s possible outcomes.',
          },
        ],
        synonyms: ['disorder', 'randomness', 'uncertainty'],
      },
    ],
  },
  enthalpy: {
    word: 'enthalpy',
    phonetic: '/ˈɛn.θəl.pi/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition:
              'A thermodynamic state function (H = U + pV) equal to internal energy plus the product of pressure and volume; change in enthalpy equals heat transferred at constant pressure.',
            example: 'Exothermic reactions exhibit a negative standard enthalpy change.',
          },
        ],
      },
    ],
  },
  stoichiometry: {
    word: 'stoichiometry',
    phonetic: '/ˌstɔɪ.kiˈɒm.ɪ.tri/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition:
              'The calculation of quantitative relationships between reactants and products in balanced chemical reactions.',
            example: 'Check mole-ratio stoichiometry before identifying the limiting reagent.',
          },
        ],
      },
    ],
  },
  resonance: {
    word: 'resonance',
    phonetic: '/ˈrɛz.ən.əns/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition:
              'The reinforcement or prolongation of oscillation amplitude when a periodic driving frequency matches a system’s natural frequency.',
          },
          {
            definition:
              'In chemistry, delocalization of electrons across multiple contributing Lewis structures.',
          },
        ],
        synonyms: ['vibration', 'harmonics', 'delocalization'],
      },
    ],
  },
  derivative: {
    word: 'derivative',
    phonetic: '/dɪˈrɪv.ə.tɪv/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition:
              'In calculus, the instantaneous rate of change of a function with respect to an independent variable, equal to the slope of the tangent line.',
          },
        ],
        synonyms: ['gradient', 'differential'],
      },
    ],
  },
  integral: {
    word: 'integral',
    phonetic: '/ˈɪn.tɪ.ɡrəl/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition:
              'A mathematical object representing the signed area under a curve or the accumulation of a quantity over an interval.',
          },
        ],
        synonyms: ['antiderivative'],
      },
      {
        partOfSpeech: 'adjective',
        definitions: [
          {
            definition: 'Necessary to make a whole complete; essential or fundamental.',
          },
        ],
        synonyms: ['essential', 'fundamental'],
      },
    ],
  },
  vector: {
    word: 'vector',
    phonetic: '/ˈvɛk.tər/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition:
              'A quantity having both magnitude and direction, represented geometrically by a directed line segment.',
            example: 'Resolve velocity into horizontal and vertical vector components.',
          },
        ],
      },
    ],
  },
  catalyst: {
    word: 'catalyst',
    phonetic: '/ˈkæt.əl.ɪst/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition:
              'A substance that increases the rate of a chemical reaction by providing an alternative pathway with lower activation energy without being consumed.',
          },
        ],
        synonyms: ['accelerator', 'enzyme'],
      },
    ],
  },
  equilibrium: {
    word: 'equilibrium',
    phonetic: '/ˌiː.kwɪˈlɪb.ri.əm/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition:
              'A state in which opposing forces, influences, or forward and reverse reaction rates are balanced so there is no net macroscopic change.',
          },
        ],
        synonyms: ['balance', 'stability', 'poise'],
        antonyms: ['imbalance', 'instability'],
      },
    ],
  },
  synthesis: {
    word: 'synthesis',
    phonetic: '/ˈsɪn.θə.sɪs/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition:
              'The combination of ideas, components, or simpler chemical substances to form a connected whole or complex compound.',
          },
        ],
        synonyms: ['combination', 'integration'],
        antonyms: ['analysis', 'decomposition'],
      },
    ],
  },
  hypothesis: {
    word: 'hypothesis',
    phonetic: '/haɪˈpɒθ.ə.sɪs/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition:
              'A proposed, testable explanation made on the basis of limited evidence as a starting point for further scientific investigation.',
          },
        ],
        synonyms: ['proposition', 'conjecture', 'postulate'],
      },
    ],
  },
  heuristic: {
    word: 'heuristic',
    phonetic: '/hjʊəˈrɪs.tɪk/',
    source: 'offline_glossary',
    meanings: [
      {
        partOfSpeech: 'adjective',
        definitions: [
          {
            definition:
              'Enabling someone to discover or learn something for themselves using practical rules of thumb.',
          },
        ],
      },
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition:
              'A practical problem-solving shortcut that produces a good solution quickly when exhaustive search is impractical.',
          },
        ],
      },
    ],
  },
};

export const QUICK_STUDY_WORDS = [
  'entropy',
  'enthalpy',
  'resonance',
  'equilibrium',
  'stoichiometry',
  'synthesis',
  'heuristic',
  'derivative',
];

export function cleanDictionaryQuery(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 64);
}

export function isValidDictionaryQuery(word: string): boolean {
  const cleaned = cleanDictionaryQuery(word);
  return /^[a-zA-Z][a-zA-Z\s'-]{0,63}$/.test(cleaned);
}

const memoryDictCache = new Map<string, DictEntry>();

function readLocalStorageDictCache(): Record<string, DictEntry> {
  const parsed = readJSON<unknown>(DICT_CACHE_STORAGE_KEY, null);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  return parsed as Record<string, DictEntry>;
}

function writeLocalStorageDictCache(key: string, entry: DictEntry): void {
  if (!entry.meanings || entry.meanings.length === 0) return;
  const map = readLocalStorageDictCache();
  delete map[key];
  map[key] = entry;
  const keys = Object.keys(map);
  if (keys.length > MAX_LOCAL_DICT_ENTRIES) {
    for (const oldKey of keys.slice(0, keys.length - MAX_LOCAL_DICT_ENTRIES)) {
      delete map[oldKey];
    }
  }
  writeJSON(DICT_CACHE_STORAGE_KEY, map);
}

export async function lookupDictionaryWord(rawWord: string): Promise<DictEntry> {
  const cleaned = cleanDictionaryQuery(rawWord);
  if (!isValidDictionaryQuery(cleaned)) {
    return {
      word: cleaned,
      source: 'not_found',
      meanings: [],
      error: 'Enter an English word using letters, spaces, hyphens, or apostrophes.',
    };
  }
  const key = cleaned.toLowerCase();

  const mem = memoryDictCache.get(key);
  if (mem) return mem;

  const localMap = readLocalStorageDictCache();
  if (localMap[key]) {
    memoryDictCache.set(key, localMap[key]);
    return localMap[key];
  }

  try {
    const res = await fetch(`/api/dictionary?word=${encodeURIComponent(cleaned)}`);
    if (res.ok) {
      const data = (await res.json()) as DictEntry;
      if (data && Array.isArray(data.meanings) && data.meanings.length > 0) {
        memoryDictCache.set(key, data);
        writeLocalStorageDictCache(key, data);
        return data;
      }
      if (OFFLINE_STUDY_GLOSSARY[key]) {
        return OFFLINE_STUDY_GLOSSARY[key];
      }
      return {
        word: data?.word || cleaned,
        source: data?.source || 'not_found',
        meanings: [],
        suggestions: Array.isArray(data?.suggestions) ? data.suggestions : [],
      };
    }
  } catch {
    // Server unreachable — fall through to direct upstream fallbacks
  }

  // Fallback 2: direct dictionaryapi.dev lookup (browser-only / server unavailable)
  try {
    const directRes = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(key)}`,
      { signal: AbortSignal.timeout(4500), headers: { Accept: 'application/json' } }
    );
    if (directRes.ok) {
      const payload = (await directRes.json()) as Array<{
        word?: string;
        phonetic?: string;
        origin?: string;
        phonetics?: Array<{ text?: string; audio?: string }>;
        meanings?: Array<{
          partOfSpeech?: string;
          definitions?: Array<{
            definition?: string;
            example?: string;
            synonyms?: string[];
            antonyms?: string[];
          }>;
          synonyms?: string[];
          antonyms?: string[];
        }>;
      }>;
      const first = Array.isArray(payload) ? payload[0] : undefined;
      if (first && Array.isArray(first.meanings) && first.meanings.length > 0) {
        const phoneticText =
          first.phonetic ||
          first.phonetics?.find((p) => typeof p?.text === 'string' && p.text.trim())?.text;
        const audioRaw = first.phonetics?.find((p) => typeof p?.audio === 'string' && p.audio.trim())?.audio;
        const audioUrl = audioRaw
          ? audioRaw.trim().startsWith('//')
            ? `https:${audioRaw.trim()}`
            : audioRaw.trim().startsWith('https:')
              ? audioRaw.trim()
              : undefined
          : undefined;
        const directEntry: DictEntry = {
          word: String(first.word || cleaned).slice(0, 80),
          ...(phoneticText ? { phonetic: phoneticText.slice(0, 80) } : {}),
          ...(audioUrl ? { audioUrl } : {}),
          ...(typeof first.origin === 'string' && first.origin.trim()
            ? { origin: first.origin.trim().slice(0, 400) }
            : {}),
          source: 'dictionaryapi',
          meanings: first.meanings.slice(0, 8).map((m) => ({
            partOfSpeech: String(m.partOfSpeech || 'term').slice(0, 32),
            definitions: (m.definitions || [])
              .filter((d) => typeof d?.definition === 'string' && d.definition.trim())
              .slice(0, 8)
              .map((d) => ({
                definition: String(d.definition).trim().slice(0, 500),
                ...(typeof d.example === 'string' && d.example.trim()
                  ? { example: d.example.trim().slice(0, 300) }
                  : {}),
                ...(Array.isArray(d.synonyms) && d.synonyms.length > 0
                  ? { synonyms: d.synonyms.slice(0, 8).map((s) => String(s).slice(0, 40)) }
                  : {}),
                ...(Array.isArray(d.antonyms) && d.antonyms.length > 0
                  ? { antonyms: d.antonyms.slice(0, 8).map((s) => String(s).slice(0, 40)) }
                  : {}),
              })),
          })),
        };
        if (directEntry.meanings.length > 0) {
          memoryDictCache.set(key, directEntry);
          writeLocalStorageDictCache(key, directEntry);
          return directEntry;
        }
      }
    }
  } catch {
    // Direct dictionaryapi.dev blocked or timed out — try Datamuse
  }

  // Fallback 3: direct Datamuse word definitions / spelling suggestions
  try {
    const dmRes = await fetch(
      `https://api.datamuse.com/words?sp=${encodeURIComponent(key)}&md=dp&max=6`,
      { signal: AbortSignal.timeout(4000), headers: { Accept: 'application/json' } }
    );
    if (dmRes.ok) {
      const dmData = (await dmRes.json()) as Array<{
        word?: string;
        defs?: string[];
      }>;
      const exact = Array.isArray(dmData)
        ? dmData.find((d) => d?.word?.toLowerCase() === key && Array.isArray(d.defs) && d.defs.length > 0)
        : undefined;
      if (exact && Array.isArray(exact.defs)) {
        const grouped = new Map<string, DictDefinition[]>();
        for (const rawDef of exact.defs.slice(0, 8)) {
          const [posRaw, ...rest] = String(rawDef).split('\t');
          const defText = rest.join(' ').trim();
          if (!defText) continue;
          const pos =
            posRaw === 'n' ? 'noun' : posRaw === 'v' ? 'verb' : posRaw === 'adj' ? 'adjective' : posRaw === 'adv' ? 'adverb' : 'term';
          const list = grouped.get(pos) || [];
          list.push({ definition: defText.slice(0, 500) });
          grouped.set(pos, list);
        }
        const meanings: DictMeaning[] = Array.from(grouped.entries()).map(([partOfSpeech, definitions]) => ({
          partOfSpeech,
          definitions,
        }));
        if (meanings.length > 0) {
          const dmEntry: DictEntry = { word: exact.word || cleaned, source: 'datamuse', meanings };
          memoryDictCache.set(key, dmEntry);
          writeLocalStorageDictCache(key, dmEntry);
          return dmEntry;
        }
      }
      const dmSuggestions = Array.isArray(dmData)
        ? dmData.map((d) => d?.word).filter((w): w is string => Boolean(w)).slice(0, 5)
        : [];
      if (dmSuggestions.length > 0 && !OFFLINE_STUDY_GLOSSARY[key]) {
        return {
          word: cleaned,
          source: 'not_found',
          meanings: [],
          suggestions: dmSuggestions,
        };
      }
    }
  } catch {
    // Offline fallback below
  }

  if (OFFLINE_STUDY_GLOSSARY[key]) {
    return OFFLINE_STUDY_GLOSSARY[key];
  }

  // Fuzzy prefix suggestions from built-in glossary when offline
  const offlineSuggestions = Object.keys(OFFLINE_STUDY_GLOSSARY)
    .filter((w) => w.startsWith(key.slice(0, 3)) || w.includes(key))
    .slice(0, 5);

  return {
    word: cleaned,
    source: 'not_found',
    meanings: [],
    suggestions: offlineSuggestions,
    error: 'Offline or dictionary server unreachable. Built-in academic terms remain available.',
  };
}

export function speakWordPronunciation(word: string, audioUrl?: string, muted = false): void {
  if (muted || typeof window === 'undefined') return;
  if (audioUrl) {
    try {
      const parsed = new URL(audioUrl);
      if (parsed.protocol === 'https:') {
        const audio = new Audio(parsed.toString());
        void audio.play().catch(() => {
          speakViaSpeechSynthesis(word);
        });
        return;
      }
    } catch {
      // Fall back to browser speech synthesis
    }
  }
  speakViaSpeechSynthesis(word);
}

function speakViaSpeechSynthesis(word: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(word);
    utter.lang = 'en-US';
    utter.rate = 0.94;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore synthesis unavailability
  }
}
