import React, { useCallback, useEffect, useState } from 'react';
import {
  BookA,
  Bookmark,
  BookmarkCheck,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { useI18n } from '../hooks/useI18n.ts';
import { practice } from '../commands/index.ts';
import {
  QUICK_STUDY_WORDS,
  cleanDictionaryQuery,
  lookupDictionaryWord,
  speakWordPronunciation,
  type DictEntry,
} from '../lib/dictionaryEngine.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';

const DictionaryToolPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';

  const [query, setQuery] = useState<string>('entropy');
  const [entry, setEntry] = useState<DictEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [recentWords, setRecentWords] = useState<string[]>([]);
  const [quizHideDefs, setQuizHideDefs] = useState(false);

  const savedWords: string[] = Array.isArray(ctx.db.dictionarySavedWords)
    ? ctx.db.dictionarySavedWords
    : [];

  const runLookup = useCallback(async (rawWord: string) => {
    const cleaned = cleanDictionaryQuery(rawWord);
    if (!cleaned) return;
    setQuery(cleaned);
    setLoading(true);
    const result = await lookupDictionaryWord(cleaned);
    setEntry(result);
    setLoading(false);
    if (result.meanings.length > 0) {
      const normalized = result.word.toLowerCase();
      setRecentWords((prev) => [normalized, ...prev.filter((w) => w !== normalized)].slice(0, 14));
    }
  }, []);

  useEffect(() => {
    if (ctx.requestedDictionaryWord) {
      const target = ctx.requestedDictionaryWord;
      ctx.onClearRequestedDictionaryWord?.();
      void runLookup(target);
      return;
    }
    if (!entry) {
      void runLookup('entropy');
    }
  }, [ctx, entry, runLookup]);

  const isSavedWord = (word: string) =>
    savedWords.includes(word.trim().toLowerCase());

  const toggleSaveWord = (word: string) => {
    const norm = word.trim().toLowerCase();
    if (!norm) return;
    ctx.mutateDb((draft) => practice.toggleSavedDictionaryWord(draft, { word: norm }));
  };

  return (
    <div className="space-y-4">
      {/* Search Header */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="row-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {isSi ? 'ඉංග්‍රීසි ශබ්දකෝෂය හා වචන බැංකුව' : 'English Dictionary & Wordbank'}
            </h2>
            <p className="muted-xs mt-0.5">
              <span>{isSi ? 'අර්ථ දැක්වීම් · ශබ්ද උච්චාරණය · සමාන පද' : 'Definitions · Phonetics · Pronunciation · Synonyms'}</span>
            </p>
          </div>
          {savedWords.length > 0 && (
            <button
              type="button"
              onClick={() => setQuizHideDefs((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                quizHideDefs
                  ? 'accent-btn'
                  : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
              }`}
            >
              {quizHideDefs ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{quizHideDefs ? (isSi ? 'අර්ථ පෙන්වන්න' : 'Show Definitions') : isSi ? 'මතක පරීක්ෂාව' : 'Recall Mode'}</span>
            </button>
          )}
        </div>

        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            void runLookup(query);
          }}
          className="row-wrap"
        >
          <div className="relative flex-1 min-w-[210px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(ev) => setQuery(ev.target.value)}
              placeholder={isSi ? 'ඉංග්‍රීසි වචනයක් සොයන්න (උදා: synthesis)...' : 'Look up any English word (e.g., synthesis, entropy, paradigm)...'}
              className="w-full rounded-xl border border-slate-200/70 bg-white/80 py-2.5 pl-9 pr-9 text-sm text-slate-900 outline-none focus:border-[var(--accent-primary)] dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-100"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            <span>{isSi ? 'සොයන්න' : 'Define'}</span>
          </button>
        </form>

        {/* Quick Study Terms Strip */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
            {isSi ? 'ඉක්මන් වචන:' : 'Quick terms:'}
          </span>
          {QUICK_STUDY_WORDS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => void runLookup(w)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                entry?.word.toLowerCase() === w
                  ? 'bg-[var(--accent-soft)] text-slate-900 dark:text-white font-semibold'
                  : 'glass-subtle text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {w}
            </button>
          ))}
        </div>
      </div>

      {/* Main Entry + Saved Vocabulary Split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Definition Stage */}
        <div className="glass-panel rounded-2xl p-5 lg:col-span-8">
          {loading ? (
            <div className="flex items-center gap-2.5 py-10 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin accent-text" />
              <span>{isSi ? 'අර්ථ දැක්වීම් සොයමින්...' : 'Looking up definition...'}</span>
            </div>
          ) : !entry ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {isSi ? 'වචනයක් ඇතුළත් කර සොයන්න.' : 'Type any English word above to inspect definitions and phonetics.'}
            </div>
          ) : entry.meanings.length === 0 ? (
            <div className="space-y-3 py-4">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {isSi ? `"${entry.word}" සඳහා අර්ථ හමු නොවීය` : `No definition found for "${entry.word}"`}
              </div>
              {entry.error && (
                <p className="muted-xs">{entry.error}</p>
              )}
              {entry.suggestions && entry.suggestions.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {isSi ? 'ඔබ අදහස් කළේ:' : 'Did you mean:'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {entry.suggestions.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => void runLookup(sug)}
                        className="glass-subtle rounded-lg px-2.5 py-1 text-xs font-medium text-slate-800 hover:brightness-110 dark:text-slate-100"
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Word Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/60 pb-4 dark:border-white/10">
                <div>
                  <div className="flex flex-wrap items-baseline gap-3">
                    <h3 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
                      {entry.word}
                    </h3>
                    {entry.phonetic && (
                      <span className="font-mono text-sm text-slate-500 dark:text-slate-400">
                        {entry.phonetic}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      {entry.meanings.map((m) => m.partOfSpeech).join(' · ')}
                    </span>
                    {entry.source === 'offline_glossary' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{isSi ? 'නොබැඳි වචන කෝෂය' : 'Built-in study glossary'}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="row-wrap">
                  <button
                    type="button"
                    onClick={() => speakWordPronunciation(entry.word, entry.audioUrl, Boolean(ctx.globalMuted))}
                    className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
                  >
                    <Volume2 className="h-3.5 w-3.5 accent-text" />
                    <span>{isSi ? 'උච්චාරණය' : 'Pronounce'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleSaveWord(entry.word)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      isSavedWord(entry.word)
                        ? 'accent-btn'
                        : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
                    }`}
                  >
                    {isSavedWord(entry.word) ? (
                      <BookmarkCheck className="h-3.5 w-3.5" />
                    ) : (
                      <Bookmark className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isSavedWord(entry.word)
                        ? isSi
                          ? 'සුරැකිණි'
                          : 'Saved'
                        : isSi
                          ? 'සුරකින්න'
                          : 'Save Word'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      ctx.onQuickAddStudyBlock(`Vocabulary review: ${entry.word}`, 20);
                      ctx.showToast(
                        isSi ? `"${entry.word}" සඳහා සැසියක් එක් කළා.` : `Added 20m review block for "${entry.word}".`
                      );
                    }}
                    className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isSi ? 'සැසියට එක් කරන්න' : 'Study Block'}</span>
                  </button>
                </div>
              </div>

              {entry.origin && (
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">Origin: </span>
                  {entry.origin}
                </p>
              )}

              {/* Meanings */}
              <div className="space-y-5">
                {entry.meanings.map((meaning, mIdx) => (
                  <div key={`${meaning.partOfSpeech}-${mIdx}`} className="space-y-2.5">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold italic text-[var(--accent-primary)]">
                        {meaning.partOfSpeech}
                      </span>
                      <span className="h-px flex-1 bg-slate-200/70 dark:bg-white/10" aria-hidden="true" />
                    </div>

                    {quizHideDefs ? (
                      <button
                        type="button"
                        onClick={() => setQuizHideDefs(false)}
                        className="w-full rounded-xl border border-dashed border-slate-300/70 px-4 py-4 text-left text-xs text-slate-500 hover:border-[var(--accent-primary)] dark:border-white/15 dark:text-slate-400"
                      >
                        {isSi
                          ? 'අර්ථය මතකයෙන් කියා පරීක්ෂා කර බැලීමට ක්ලික් කරන්න...'
                          : 'Recall mode active — click here to reveal definitions.'}
                      </button>
                    ) : (
                      <ol className="space-y-2.5">
                        {meaning.definitions.map((def, dIdx) => (
                          <li key={dIdx} className="flex gap-3 text-sm leading-relaxed">
                            <span className="mt-0.5 w-5 shrink-0 font-mono text-xs tabular-nums text-slate-400">
                              {dIdx + 1}.
                            </span>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="text-slate-800 dark:text-slate-100">{def.definition}</div>
                              {def.example && (
                                <div className="text-xs italic text-slate-500 dark:text-slate-400">
                                  “{def.example}”
                                </div>
                              )}
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}

                    {meaning.synonyms && meaning.synonyms.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {isSi ? 'සමාන පද:' : 'Synonyms:'}
                        </span>
                        {meaning.synonyms.map((syn) => (
                          <button
                            key={syn}
                            type="button"
                            onClick={() => void runLookup(syn)}
                            className="rounded-md border border-slate-200/60 px-2 py-0.5 text-[11px] text-slate-700 hover:border-[var(--accent-primary)] hover:text-slate-950 dark:border-white/10 dark:text-slate-300 dark:hover:text-white"
                          >
                            {syn}
                          </button>
                        ))}
                      </div>
                    )}

                    {meaning.antonyms && meaning.antonyms.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {isSi ? 'විරුද්ධ පද:' : 'Antonyms:'}
                        </span>
                        {meaning.antonyms.map((ant) => (
                          <button
                            key={ant}
                            type="button"
                            onClick={() => void runLookup(ant)}
                            className="rounded-md border border-slate-200/60 px-2 py-0.5 text-[11px] text-slate-700 hover:border-[var(--accent-primary)] hover:text-slate-950 dark:border-white/10 dark:text-slate-300 dark:hover:text-white"
                          >
                            {ant}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Saved Wordbank & Recent Lookups Sidebar */}
        <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-5 lg:col-span-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
              <span>{isSi ? 'සුරැකි වචන බැංකුව' : 'Saved Wordbank'}</span>
              <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {savedWords.length}
              </span>
            </div>
            {savedWords.length === 0 ? (
              <p className="muted-xs">
                {isSi
                  ? 'වචන සුරැකීමට ඉහළ "සුරකින්න" බොත්තම ඔබන්න.'
                  : 'Bookmark unfamiliar academic words to review them quickly later.'}
              </p>
            ) : (
              <div className="learnos-scroll max-h-56 space-y-1 overflow-y-auto pr-1">
                {savedWords.map((w) => (
                  <div
                    key={w}
                    className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-200/40 dark:hover:bg-white/[0.05]"
                  >
                    <button
                      type="button"
                      onClick={() => void runLookup(w)}
                      className="min-w-0 flex-1 truncate text-left font-medium text-slate-800 dark:text-slate-200"
                    >
                      {w}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSaveWord(w)}
                      title="Remove saved word"
                      className="rounded p-1 text-slate-400 hover:text-rose-500"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-slate-200/60 pt-4 dark:border-white/10 space-y-2">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {isSi ? 'මෑත සෙවුම්' : 'Recent Lookups'}
            </div>
            {recentWords.length === 0 ? (
              <p className="muted-xs">
                {isSi ? 'සෙවුම් ඉතිහාසය මෙහි දිස්වේ.' : 'Looked-up words appear here for quick jumping.'}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {recentWords.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => void runLookup(w)}
                    className="glass-subtle rounded-md px-2 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
                  >
                    {w}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const dictionaryToolPlugin: ToolPlugin = {
  id: 'dictionary',
  name: 'Dictionary',
  shortName: 'Dictionary',
  subtitle: 'English definitions, phonetics, pronunciation & wordbank',
  description:
    'Look up English definitions, IPA phonetics, audio pronunciation, synonyms, and save academic terms to your wordbank.',
  category: 'reference',
  icon: BookA,
  defaultEnabled: true,
  getStatus: (ctx) => {
    const count = ctx.db.dictionarySavedWords?.length || 0;
    return {
      label: count > 0 ? `${count} saved` : 'Ready',
      active: false,
    };
  },
  render: (ctx) => <DictionaryToolPanel ctx={ctx} />,
};
