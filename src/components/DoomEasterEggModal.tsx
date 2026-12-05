import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { motion } from 'motion/react';
import {
  isDoomEasterEggDisabledClient,
  markDoomEasterEggSeenClient,
  purgeBrowserDoomCache,
} from '../lib/doomEasterEgg.ts';
import { completeDoomEasterEgg, type StorageBackendMode } from '../lib/storageApi.ts';

interface DoomEasterEggModalProps {
  open: boolean;
  displayName?: string;
  storageMode: StorageBackendMode;
  onPersistSeen: (serverStamp?: { rev?: number; updated?: number }) => void;
  onClose: () => void;
}

type ModalPhase = 'playing' | 'farewell';

export const DoomEasterEggModal: React.FC<DoomEasterEggModalProps> = ({
  open,
  displayName,
  storageMode,
  onPersistSeen,
  onClose,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const exitingRef = useRef(false);
  const teardownResolverRef = useRef<(() => void) | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const [phase, setPhase] = useState<ModalPhase>('playing');
  const [frameMounted, setFrameMounted] = useState(true);
  const [muted, setMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const resolvedName = displayName?.trim() || 'Scholar';

  const sendToFrame = useCallback((payload: Record<string, unknown>) => {
    try {
      const win = iframeRef.current?.contentWindow;
      if (win && typeof window !== 'undefined') {
        win.postMessage(payload, window.location.origin);
      }
    } catch {
      // Ignore postMessage failure if frame already unmounted
    }
  }, []);

  const initiateExit = useCallback(async () => {
    if (exitingRef.current) return;
    exitingRef.current = true;

    try {
      if (typeof document !== 'undefined' && document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore pointer lock release errors
    }

    // Request iframe to close AudioContexts, stop Emscripten main loop, unlink MEMFS & wipe IDB
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        teardownResolverRef.current = null;
        resolve();
      };
      teardownResolverRef.current = done;
      sendToFrame({ type: 'tantra-doom-teardown' });
      window.setTimeout(done, 200);
    });

    // Unmount iframe immediately to guarantee zero leftover audio/RAF/listeners
    if (iframeRef.current) {
      try {
        iframeRef.current.src = 'about:blank';
      } catch {
        // Ignore
      }
    }
    setFrameMounted(false);
    setPhase('farewell');

    markDoomEasterEggSeenClient();
    await purgeBrowserDoomCache();
    const serverStamp = await completeDoomEasterEgg(storageMode);
    onPersistSeen(serverStamp);

    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 2000);
  }, [onClose, onPersistSeen, sendToFrame, storageMode]);

  useEffect(() => {
    if (!open) return;
    exitingRef.current = false;
    setPhase('playing');
    setReady(false);
    setMuted(false);

    if (isDoomEasterEggDisabledClient()) {
      setErrorMsg('This one-time secret has already been claimed.');
      setFrameMounted(false);
    } else {
      setErrorMsg(null);
      setFrameMounted(true);
    }

    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin || !ev.data || typeof ev.data !== 'object') {
        return;
      }
      const msg = ev.data as { type?: string; message?: string };
      if (msg.type === 'tantra-doom-ready') {
        setReady(true);
      } else if (msg.type === 'tantra-doom-escape') {
        void initiateExit();
      } else if (msg.type === 'tantra-doom-teardown-complete') {
        teardownResolverRef.current?.();
      } else if (msg.type === 'tantra-doom-error') {
        setErrorMsg(msg.message || 'Could not start offline Freedoom runtime.');
      }
    };

    const onKeyDownCapture = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (phase === 'playing') {
          void initiateExit();
        }
      }
    };

    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', onKeyDownCapture, true);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('keydown', onKeyDownCapture, true);
    };
  }, [initiateExit, open, phase]);

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    sendToFrame({ type: 'tantra-doom-mute', muted: nextMuted });
    sendToFrame({ type: 'tantra-doom-focus' });
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Secret Freedoom Easter Egg"
      data-testid="doom-easter-egg-modal"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-md sm:p-6"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}
        className="glass-overlay flex w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-amber-400/30 shadow-2xl"
      >
        {/* Top Discovery Explanation Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/25 bg-gradient-to-r from-amber-500/15 via-rose-500/10 to-slate-900/60 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/35">
              <Flame className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                You found the secret middle notch of the Experimental toggle!
              </div>
              <p className="truncate text-[11px] text-slate-600 dark:text-amber-200/80">
                One-time offline Freedoom Phase 1 (BSD) · Click stage for mouse look · WASD / Arrows · Ctrl or Click fire · Space open · Esc exit
              </p>
            </div>
          </div>

          {phase === 'playing' && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute Doom audio' : 'Mute Doom audio'}
                className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                <span>{muted ? 'Muted' : 'Audio'}</span>
              </button>
              <button
                type="button"
                onClick={() => void initiateExit()}
                data-testid="doom-close-btn"
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-rose-500"
              >
                <X className="h-3.5 w-3.5" />
                <span>Close</span>
              </button>
            </div>
          )}
        </div>

        {/* Main Viewport */}
        {phase === 'playing' ? (
          <div className="relative aspect-[4/3] max-h-[76vh] w-full bg-black">
            {frameMounted && !errorMsg ? (
              <iframe
                ref={iframeRef}
                src="/api/easter-egg/frame"
                title="Freedoom Phase 1 — Offline WASM"
                className="h-full w-full border-0 bg-black"
                allow="pointer-lock"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-slate-200">
                <p className="text-sm font-semibold text-rose-300">
                  {errorMsg || 'Freedoom session unavailable.'}
                </p>
                <button
                  type="button"
                  onClick={() => void initiateExit()}
                  className="rounded-lg bg-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/25"
                >
                  Close
                </button>
              </div>
            )}
            {!ready && !errorMsg && frameMounted && (
              <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-slate-950/75 px-3 py-1.5 font-mono text-[11px] text-amber-200 ring-1 ring-white/10">
                Preparing offline Freedoom Phase 1 WASM runtime...
              </div>
            )}
          </div>
        ) : (
          <div
            data-testid="doom-farewell-banner"
            className="flex min-h-[320px] flex-col items-center justify-center gap-4 bg-gradient-to-b from-slate-900/95 to-slate-950 px-6 py-12 text-center"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/35">
              <Sparkles className="h-6 w-6" />
            </div>
            <h3 className="font-display text-2xl font-bold tracking-tight text-white">
              Goodbye, {resolvedName}
            </h3>
            <p className="max-w-md text-sm leading-relaxed text-slate-300">
              Back to deep work — every focused hour compounds into mastery. Your Tantra Nous study workspace is ready.
            </p>
            <button
              type="button"
              onClick={() => {
                if (closeTimerRef.current !== null) {
                  window.clearTimeout(closeTimerRef.current);
                  closeTimerRef.current = null;
                }
                onClose();
              }}
              className="mt-1 rounded-lg bg-white/10 px-4 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/20"
            >
              Return to Settings
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
};
