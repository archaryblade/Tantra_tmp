import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookA,
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  CornerDownLeft,
  Loader2,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import type { Language } from '../lib/i18n.ts';
import {
  QUICK_STUDY_WORDS,
  cleanDictionaryQuery,
  lookupDictionaryWord,
  speakWordPronunciation,
  type DictEntry,
} from '../lib/dictionaryEngine.ts';
import { AppPopover } from './ui.tsx';

export const DictionaryMenuBarApplet: React.FC<{
  lang: Language;
  savedWords: string[];
  globalMuted?: boolean;
  onToggleSaveWord: (word: string) => void;
  onOpenDictionaryTool: (word?: string) => void;
}> = ({ lang, savedWords, globalMuted = false, onToggleSaveWord, onOpenDictionaryTool }) => {
  const isSi = lang === 'si';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [entry, setEntry] = useState<DictEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(t);
  }, [open]);

  const runSearch = useCallback(async (raw: string) => {
    const cleaned = cleanDictionaryQuery(raw);
    if (!cleaned) return;
    setQuery(cleaned);
    setLoading(true);
    const res = await lookupDictionaryWord(cleaned);
    setEntry(res);
    setLoading(false);
  }, []);

  const isSaved = entry ? savedWords.includes(entry.word.toLowerCase()) : false;

  const triggerBtn = (
    <button
      type="button"
      aria-expanded={open}
      aria-label={isSi ? 'ඉංග්‍රීසි ශබ්දකෝෂය' : 'English Dictionary'}
      title={isSi ? 'ඉංග්‍රීසි ශබ්දකෝෂය' : 'Dictionary'}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors shrink-0 ${
        open
          ? 'bg-slate-900/10 text-slate-900 dark:bg-white/15 dark:text-white'
          : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
      }`}
    >
      <BookA className="h-3.5 w-3.5" />
    </button>
  );

  return (
    <div className="relative shrink-0">
      <AppPopover
        open={open}
        onOpenChange={setOpen}
        side="bottom"
        align="end"
        sideOffset={8}
        widthClass="w-[min(24rem,calc(100vw-1.5rem))]"
        trigger={triggerBtn}
      >
        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookA className="accent-text h-4 w-4 shrink-0" />
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                {isSi ? 'ඉක්මන් ශබ්දකෝෂය' : 'Quick Dictionary'}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenDictionaryTool(entry?.word || query || undefined);
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium accent-text hover:bg-slate-900/5 dark:hover:bg-white/10"
              >
                <span>{isSi ? 'සම්පූර්ණ' : 'Full Tool'}</span>
                <ArrowUpRight className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              void runSearch(query);
            }}
            className="flex items-center gap-1.5"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(ev) => setQuery(ev.target.value)}
                placeholder={isSi ? 'වචනයක් සොයන්න...' : 'Define an English word...'}
                className="w-full rounded-xl border border-slate-200/70 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 outline-none focus:border-[var(--accent-primary)] dark:border-white/12 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="accent-btn inline-flex h-8 items-center justify-center rounded-xl px-3 text-xs font-semibold disabled:opacity-50 shrink-0"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : isSi ? 'සොයන්න' : 'Go'}
            </button>
          </form>

          {!entry && !loading && (
            <div className="mt-3 space-y-2">
              <div className="muted-2xs">
                {isSi ? 'නියැදි අධ්‍යයන වචන:' : 'Quick study terms:'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_STUDY_WORDS.slice(0, 6).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => void runSearch(w)}
                    className="glass-subtle rounded-md px-2 py-1 text-[11px] font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          )}

          {entry && !loading && (
            <div className="learnos-scroll mt-3 max-h-72 space-y-3 overflow-y-auto pr-1">
              {entry.meanings.length === 0 ? (
                <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <div>
                    {isSi ? `"${entry.word}" හමු නොවීය.` : `No exact entry for "${entry.word}".`}
                  </div>
                  {entry.suggestions && entry.suggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {entry.suggestions.map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => void runSearch(sug)}
                          className="glass-subtle rounded-md px-2 py-0.5 text-[11px] font-medium"
                        >
                          {sug}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2 border-b border-slate-200/50 pb-2 dark:border-white/10">
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {entry.word}
                        </span>
                        {entry.phonetic && (
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {entry.phonetic}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          speakWordPronunciation(entry.word, entry.audioUrl, globalMuted)
                        }
                        title={isSi ? 'උච්චාරණය' : 'Pronounce'}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSaveWord(entry.word)}
                        title={isSaved ? 'Remove from wordbank' : 'Save word'}
                        className={`rounded-md p-1.5 ${
                          isSaved
                            ? 'accent-text'
                            : 'text-slate-500 hover:bg-slate-200/50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10'
                        }`}
                      >
                        {isSaved ? (
                          <BookmarkCheck className="h-3.5 w-3.5" />
                        ) : (
                          <Bookmark className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {entry.meanings.slice(0, 3).map((m, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="text-[11px] font-semibold italic text-[var(--accent-primary)]">
                        {m.partOfSpeech}
                      </div>
                      <ol className="space-y-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        {m.definitions.slice(0, 2).map((d, dIdx) => (
                          <li key={dIdx} className="flex gap-1.5">
                            <span className="font-mono text-[11px] tabular-nums text-slate-400">
                              {dIdx + 1}.
                            </span>
                            <span>{d.definition}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      </AppPopover>
    </div>
  );
};
