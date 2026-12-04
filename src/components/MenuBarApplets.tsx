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
  Mic,
  Search,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Language } from '../lib/i18n.ts';
import type { ParakeetVoiceController } from '../lib/parakeetVoiceEngine.ts';
import {
  QUICK_STUDY_WORDS,
  cleanDictionaryQuery,
  lookupDictionaryWord,
  speakWordPronunciation,
  type DictEntry,
} from '../lib/dictionaryEngine.ts';
import { MurmurWaveformHud, ParakeetDownloadGateCard } from '../tools/voiceInputTool.tsx';

export const VoiceInputMenuBarApplet: React.FC<{
  lang: Language;
  voice: ParakeetVoiceController;
  onOpenVoiceTool: () => void;
  onLookupWord: (word: string) => void;
  onToast: (msg: string) => void;
}> = ({ lang, voice, onOpenVoiceTool, onLookupWord, onToast }) => {
  const isSi = lang === 'si';
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const isListening = voice.phase === 'listening';
  const isDownloading = voice.phase === 'downloading';
  const isTranscribing = voice.phase === 'transcribing' || voice.phase === 'initializing';
  const modelReady =
    voice.phase === 'ready' || voice.phase === 'listening' || voice.phase === 'transcribing';

  const lastWord = (() => {
    const words = voice.lastTranscript
      .trim()
      .split(/\s+/)
      .map((w) => w.replace(/[^a-zA-Z'-]/g, ''))
      .filter(Boolean);
    return words[words.length - 1] || '';
  })();

  return (
    <div ref={containerRef} className="relative shrink-0" data-voice-applet-ui="true">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={isSi ? 'Parakeet හඬ ආදානය' : 'Parakeet Voice Input'}
        title={isSi ? 'Parakeet හඬ ආදානය (ඉංග්‍රීසි)' : 'Voice Input · Parakeet (English)'}
        className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs transition-colors whitespace-nowrap shrink-0 ${
          isListening
            ? 'bg-emerald-500/20 text-emerald-500 dark:text-emerald-300 font-semibold'
            : open
              ? 'bg-slate-900/10 text-slate-900 dark:bg-white/15 dark:text-white'
              : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
        }`}
      >
        <Mic className={`h-3.5 w-3.5 shrink-0 ${isListening ? 'animate-pulse' : ''}`} />
        {/* Mini Murmur Menu Bar Visualizer Bars */}
        <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
          {[0, 1, 2].map((idx) => {
            const level = isListening
              ? Math.max(0.28, voice.spectrumBars[idx * 5 + 3] || 0.35)
              : isTranscribing || isDownloading
                ? 0.6
                : modelReady
                  ? 0.35
                  : 0.2;
            return (
              <span
                key={idx}
                style={{ height: `${Math.round(level * 100)}%` }}
                className={`w-[2px] rounded-full transition-all duration-75 ${
                  isListening
                    ? 'bg-emerald-400'
                    : isTranscribing || isDownloading
                      ? 'bg-amber-400'
                      : 'bg-current opacity-65'
                }`}
              />
            );
          })}
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="glass-popover fixed right-3 top-14 z-50 w-[min(24rem,calc(100vw-1.5rem))] rounded-2xl p-3.5 shadow-2xl sm:absolute sm:right-0 sm:top-full sm:mt-2"
          >
            {/* Header */}
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Mic className="accent-text h-4 w-4 shrink-0" />
                <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {isSi ? 'Parakeet හඬ ආදානය' : 'Voice Input · Parakeet'}
                </span>
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  EN
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenVoiceTool();
                  }}
                  title={isSi ? 'සම්පූර්ණ මෙවලම විවෘත කරන්න' : 'Open Voice Studio'}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium accent-text hover:bg-slate-900/5 dark:hover:bg-white/10"
                >
                  <span>{isSi ? 'මැදිරිය' : 'Studio'}</span>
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

            {!modelReady ? (
              <div className="space-y-2.5">
                <MurmurWaveformHud voice={voice} compact isSi={isSi} />
                <ParakeetDownloadGateCard voice={voice} compact isSi={isSi} />
              </div>
            ) : (
              <div className="space-y-3">
                <MurmurWaveformHud voice={voice} compact isSi={isSi} />

                <div className="flex items-center justify-between gap-2">
                  {!isListening ? (
                    <button
                      type="button"
                      disabled={isTranscribing}
                      onClick={() => void voice.startListening()}
                      className="accent-btn inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
                    >
                      {isTranscribing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Mic className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isTranscribing
                          ? isSi
                            ? 'පරිවර්තනය වෙමින්...'
                            : 'Transcribing...'
                          : isSi
                            ? 'කථනය අරඹන්න (English)'
                            : 'Start Dictating (English)'}
                      </span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void voice.stopListeningAndTranscribe()}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        <span>{isSi ? 'නවතා පරිවර්තනය' : 'Stop & Transcribe'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => voice.cancelListening()}
                        className="glass-subtle rounded-xl px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
                      >
                        {isSi ? 'අවලංගු' : 'Cancel'}
                      </button>
                    </>
                  )}
                </div>

                <textarea
                  value={voice.lastTranscript}
                  onChange={(ev) => voice.setLastTranscript(ev.target.value)}
                  rows={3}
                  placeholder={
                    isSi
                      ? 'ඉංග්‍රීසි පෙළ මෙහි දිස්වේ...'
                      : 'English transcript appears here...'
                  }
                  className="w-full rounded-xl border border-slate-200/70 px-2.5 py-2 text-xs leading-relaxed text-slate-900 outline-none focus:border-[var(--accent-primary)] dark:border-white/12 dark:text-slate-100"
                />

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!voice.lastTranscript.trim()}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(voice.lastTranscript);
                        setCopied(true);
                        onToast(isSi ? 'පිටපත් කළා.' : 'Copied transcript.');
                        window.setTimeout(() => setCopied(false), 1400);
                      } catch {
                        onToast(isSi ? 'පිටපත් අවහිරයි.' : 'Clipboard copy blocked.');
                      }
                    }}
                    className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-700 disabled:opacity-40 dark:text-slate-200"
                  >
                    {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    <span>{isSi ? 'පිටපත්' : 'Copy'}</span>
                  </button>

                  {voice.hasLastFocusedEditable && (
                    <button
                      type="button"
                      disabled={!voice.lastTranscript.trim()}
                      onClick={() => {
                        if (voice.insertTextIntoLastTarget(voice.lastTranscript)) {
                          onToast(isSi ? 'ආදානයට ඇතුළු කළා.' : 'Inserted into active input.');
                          setOpen(false);
                        }
                      }}
                      className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-700 disabled:opacity-40 dark:text-slate-200"
                    >
                      <CornerDownLeft className="h-3 w-3" />
                      <span>{isSi ? 'ඇතුළු කරන්න' : 'Insert'}</span>
                    </button>
                  )}

                  {lastWord && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onLookupWord(lastWord);
                      }}
                      className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                    >
                      <BookA className="h-3 w-3" />
                      <span>{isSi ? 'අර්ථය' : `Define "${lastWord}"`}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    const onPointerDown = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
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

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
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

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="glass-popover fixed right-3 top-14 z-50 w-[min(24rem,calc(100vw-1.5rem))] rounded-2xl p-3.5 shadow-2xl sm:absolute sm:right-0 sm:top-full sm:mt-2"
          >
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
                className="accent-btn inline-flex h-8 items-center justify-center rounded-xl px-3 text-xs font-semibold disabled:opacity-50"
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
