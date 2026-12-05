import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CustomGlowItem, UiAppearanceSettings } from '../types.ts';
import { clamp } from '../lib/math.ts';
import { THEMES } from '../lib/themes.ts';
import { getLocalVideoBlob } from '../lib/videoStore.ts';
import { DotPattern } from './magicui.tsx';

function hexToRgbTuple(hex: string): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const r = parseInt(full.slice(0, 2), 16) || 59;
  const g = parseInt(full.slice(2, 4), 16) || 130;
  const b = parseInt(full.slice(4, 6), 16) || 246;
  return `${r}, ${g}, ${b}`;
}

const CustomGlowsLayer: React.FC<{ glows?: CustomGlowItem[] }> = ({ glows }) => {
  if (!glows || glows.length === 0) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {glows.map((g) => {
        const rgb = hexToRgbTuple(g.color);
        const alpha = clamp((g.opacity ?? 34) / 100, 0.08, 0.85);
        const size = clamp(g.size ?? 56, 25, 90);
        return (
          <div
            key={g.id}
            className="will-change-transform absolute rounded-full transition-all duration-500"
            style={{
              left: `${g.x}%`,
              top: `${g.y}%`,
              width: `${size}vmax`,
              height: `${size}vmax`,
              transform: 'translate(-50%, -50%)',
              background: `radial-gradient(circle, rgba(${rgb}, ${alpha.toFixed(2)}) 0%, rgba(${rgb}, ${(alpha * 0.45).toFixed(2)}) 32%, rgba(${rgb}, ${(alpha * 0.14).toFixed(2)}) 56%, transparent 74%)`,
            }}
          />
        );
      })}
    </div>
  );
};

interface WallpaperBackdropProps {
  appearance: UiAppearanceSettings;
  onActiveVideoChange?: (videoId: string) => void;
}

export const WallpaperBackdrop: React.FC<WallpaperBackdropProps> = ({
  appearance,
  onActiveVideoChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeObjectUrlRef = useRef<{ id: string; url: string } | null>(null);
  const stepTimeoutRef = useRef<number | null>(null);
  const [activeLocalSrc, setActiveLocalSrc] = useState<{ id: string; url: string } | null>(null);
  const [playingId, setPlayingId] = useState<string>(appearance.activeVideoId || '');
  const [videoFade, setVideoFade] = useState<boolean>(true);
  const [tabVisible, setTabVisible] = useState<boolean>(
    typeof document === 'undefined' ? true : !document.hidden
  );

  const theme = THEMES[appearance.themeId] || THEMES.matte_slate;
  const playlist = appearance.videoPlaylist || [];
  const isVideoMode = !appearance.solidMode && appearance.wallpaperId === 'video';
  const isCanvasMode =
    !appearance.solidMode &&
    (appearance.wallpaperId === 'starfield' || appearance.wallpaperId === 'constellation');

  // Track tab visibility to pause heavy background video/canvas work
  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Resolve target active video ID without hydrating every local blob in IndexedDB
  const targetVideoItem = useMemo(() => {
    if (!isVideoMode || playlist.length === 0) return null;
    const preferredId = playingId || appearance.activeVideoId;
    return playlist.find((v) => v.id === preferredId) || playlist[0];
  }, [isVideoMode, playlist, playingId, appearance.activeVideoId]);

  useEffect(() => {
    if (appearance.activeVideoId) {
      setPlayingId(appearance.activeVideoId);
    } else if (playlist.length > 0 && !playlist.some((v) => v.id === playingId)) {
      setPlayingId(playlist[0].id);
    }
  }, [appearance.activeVideoId, playlist, playingId]);

  // Lazy-load ONLY the currently active IndexedDB blob (skip for disk-streamed URLs) and revoke any previous URL
  useEffect(() => {
    let cancelled = false;
    const revokePrevious = () => {
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current.url);
        activeObjectUrlRef.current = null;
      }
    };

    const usesDirectStream =
      Boolean(targetVideoItem?.url && targetVideoItem.url.startsWith('/api/wallpapers/stream'));

    if (!isVideoMode || !targetVideoItem || targetVideoItem.source !== 'local' || usesDirectStream) {
      revokePrevious();
      setActiveLocalSrc(null);
      return;
    }

    if (activeObjectUrlRef.current?.id === targetVideoItem.id) {
      setActiveLocalSrc(activeObjectUrlRef.current);
      return;
    }

    getLocalVideoBlob(targetVideoItem.id).then((blob) => {
      if (cancelled) return;
      revokePrevious();
      if (blob) {
        const url = URL.createObjectURL(blob);
        const entry = { id: targetVideoItem.id, url };
        activeObjectUrlRef.current = entry;
        setActiveLocalSrc(entry);
      } else {
        setActiveLocalSrc(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isVideoMode, targetVideoItem]);

  // Cleanup active object URL and pending transition timer on unmount
  useEffect(() => {
    return () => {
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current.url);
        activeObjectUrlRef.current = null;
      }
      if (stepTimeoutRef.current !== null) {
        window.clearTimeout(stepTimeoutRef.current);
        stepTimeoutRef.current = null;
      }
    };
  }, []);

  const currentSrc = useMemo(() => {
    if (!targetVideoItem) return '';
    if (targetVideoItem.source === 'url') return targetVideoItem.url || '';
    if (targetVideoItem.url && targetVideoItem.url.startsWith('/api/wallpapers/stream')) {
      return targetVideoItem.url;
    }
    return activeLocalSrc?.id === targetVideoItem.id ? activeLocalSrc.url : '';
  }, [targetVideoItem, activeLocalSrc]);

  const currentIndex = useMemo(() => {
    if (!targetVideoItem) return -1;
    return playlist.findIndex((x) => x.id === targetVideoItem.id);
  }, [playlist, targetVideoItem]);

  const stepVideo = useCallback(
    (dir: 1 | -1) => {
      if (playlist.length <= 1) return;
      const baseIdx = currentIndex >= 0 ? currentIndex : 0;
      let nextIdx = (baseIdx + dir + playlist.length) % playlist.length;
      if (appearance.videoShuffle && playlist.length > 2) {
        let rand = Math.floor(Math.random() * playlist.length);
        if (rand === baseIdx) rand = (baseIdx + 1) % playlist.length;
        nextIdx = rand;
      }
      const nextId = playlist[nextIdx].id;
      setVideoFade(false);
      if (stepTimeoutRef.current !== null) {
        window.clearTimeout(stepTimeoutRef.current);
      }
      stepTimeoutRef.current = window.setTimeout(() => {
        stepTimeoutRef.current = null;
        setPlayingId(nextId);
        onActiveVideoChange?.(nextId);
        setVideoFade(true);
      }, 140);
    },
    [playlist, currentIndex, appearance.videoShuffle, onActiveVideoChange]
  );

  // Listen to manual Next / Prev events from Settings Drawer
  useEffect(() => {
    const onNext = () => stepVideo(1);
    const onPrev = () => stepVideo(-1);
    window.addEventListener('learnos:video-next', onNext);
    window.addEventListener('learnos:video-prev', onPrev);
    return () => {
      window.removeEventListener('learnos:video-next', onNext);
      window.removeEventListener('learnos:video-prev', onPrev);
    };
  }, [stepVideo]);

  // Timed playlist rotation when videoMode === 'rotate' and !videoRotateOnEnd
  useEffect(() => {
    if (
      !tabVisible ||
      !isVideoMode ||
      appearance.videoMode !== 'rotate' ||
      appearance.videoRotateOnEnd ||
      playlist.length <= 1
    ) {
      return;
    }
    const ms = Math.max(5, appearance.videoRotateSec || 45) * 1000;
    const timer = window.setInterval(() => stepVideo(1), ms);
    return () => window.clearInterval(timer);
  }, [
    tabVisible,
    isVideoMode,
    appearance.videoMode,
    appearance.videoRotateOnEnd,
    appearance.videoRotateSec,
    playlist.length,
    stepVideo,
  ]);

  // Sync live video element properties and pause/resume on tab visibility
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = appearance.videoMuted !== false;
    el.volume = clamp((appearance.videoVolume ?? 50) / 100, 0, 1);
    el.playbackRate = clamp(appearance.videoPlaybackRate || 1, 0.5, 2);
    if (!tabVisible) {
      el.pause();
    } else if (el.paused && currentSrc) {
      void el.play().catch(() => {});
    }
  }, [
    tabVisible,
    currentSrc,
    appearance.videoMuted,
    appearance.videoVolume,
    appearance.videoPlaybackRate,
  ]);

  // Starfield / Constellation Canvas — throttled to ~30fps, capped DPR 1.5, paused when hidden
  useEffect(() => {
    if (!isCanvasMode) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let rafId = 0;
    let lastDrawTime = 0;
    const FRAME_INTERVAL_MS = 33; // ~30fps keeps GPU & battery lean over hours
    const reduced =
      appearance.animations === 'reduced' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const speedMult = appearance.animations === 'expressive' ? 1.8 : 0.85;

    let viewportW = window.innerWidth;
    let viewportH = window.innerHeight;

    const resize = () => {
      viewportW = window.innerWidth;
      viewportH = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(viewportW * dpr);
      canvas.height = Math.floor(viewportH * dpr);
      canvas.style.width = `${viewportW}px`;
      canvas.style.height = `${viewportH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const isStarfield = appearance.wallpaperId === 'starfield';
    const count = isStarfield ? 85 : 38;
    const nodes = Array.from({ length: count }, (_, i) => ({
      x: (((i * 7919) % 1000) / 1000) * viewportW,
      y: (((i * 6271) % 1000) / 1000) * viewportH,
      vx: (((i % 7) - 3) * 0.08 || 0.06) * speedMult,
      vy: (((i % 5) - 2) * 0.06 || -0.05) * speedMult,
      r: isStarfield ? 0.8 + (i % 3) * 0.7 : 2.1,
      fill: `rgba(${theme.isDark ? '226, 232, 240' : '37, 99, 235'}, ${(
        0.28 +
        ((i * 17) % 60) / 100
      ).toFixed(2)})`,
    }));

    const linkStroke = theme.isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(59, 130, 246, 0.14)';

    const renderOnce = () => {
      ctx.clearRect(0, 0, viewportW, viewportH);

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!reduced) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < -10) n.x = viewportW + 10;
          if (n.x > viewportW + 10) n.x = -10;
          if (n.y < -10) n.y = viewportH + 10;
          if (n.y > viewportH + 10) n.y = -10;
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = n.fill;
        ctx.fill();
      }

      if (!isStarfield) {
        ctx.beginPath();
        ctx.strokeStyle = linkStroke;
        ctx.lineWidth = 1;
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          for (let j = i + 1; j < nodes.length; j++) {
            const m = nodes[j];
            const dx = n.x - m.x;
            const dy = n.y - m.y;
            if (dx * dx + dy * dy < 150 * 150) {
              ctx.moveTo(n.x, n.y);
              ctx.lineTo(m.x, m.y);
            }
          }
        }
        ctx.stroke();
      }
    };

    const drawLoop = (now: number) => {
      if (!tabVisible) {
        rafId = 0;
        return;
      }
      if (now - lastDrawTime >= FRAME_INTERVAL_MS) {
        lastDrawTime = now;
        renderOnce();
      }
      if (!reduced) {
        rafId = window.requestAnimationFrame(drawLoop);
      }
    };

    renderOnce();
    if (!reduced && tabVisible) {
      rafId = window.requestAnimationFrame(drawLoop);
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isCanvasMode, appearance.wallpaperId, appearance.animations, theme.isDark, tabVisible]);

  const styleId = appearance.interfaceStyle || 'notebook_sheet';
  const customGlows = appearance.customGlows || [];

  if (
    styleId === 'matte_sidebar' &&
    !appearance.customWallpaperUrl &&
    !isVideoMode &&
    !isCanvasMode &&
    (appearance.themeId === 'matte_slate' || appearance.solidMode)
  ) {
    return (
      <div
        data-testid="wallpaper-backdrop"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
        aria-hidden="true"
      >
        <CustomGlowsLayer glows={customGlows} />
      </div>
    );
  }

  if (styleId === 'notebook_sheet' && !appearance.customWallpaperUrl && !isVideoMode && !isCanvasMode) {
    return (
      <div
        data-testid="wallpaper-backdrop"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          backgroundImage: theme.isDark
            ? 'linear-gradient(to bottom, rgba(255,255,255,0.024) 1px, transparent 1px)'
            : 'linear-gradient(to bottom, rgba(15,23,42,0.04) 1px, transparent 1px)',
          backgroundSize: '100% 32px',
        }}
        aria-hidden="true"
      >
        <CustomGlowsLayer glows={customGlows} />
      </div>
    );
  }

  if (styleId === 'swiss_editorial' && !appearance.customWallpaperUrl && !isVideoMode && !isCanvasMode) {
    return (
      <div
        data-testid="wallpaper-backdrop"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
        aria-hidden="true"
      >
        <CustomGlowsLayer glows={customGlows} />
      </div>
    );
  }

  if (styleId === 'bento_telemetry' && !appearance.customWallpaperUrl && !isVideoMode && !isCanvasMode) {
    return (
      <div
        data-testid="wallpaper-backdrop"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
        aria-hidden="true"
      >
        <DotPattern
          width={24}
          height={24}
          cx={1}
          cy={1}
          cr={1}
          className="opacity-45 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_18%,#000_25%,transparent_85%)]"
        />
        <CustomGlowsLayer glows={customGlows} />
      </div>
    );
  }

  if (appearance.solidMode || appearance.wallpaperId === 'solid') {
    return (
      <div
        data-testid="wallpaper-backdrop"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
        aria-hidden="true"
      >
        <CustomGlowsLayer glows={customGlows} />
      </div>
    );
  }

  const shouldLoopVideo =
    appearance.videoMode === 'single' ||
    playlist.length <= 1 ||
    !appearance.videoRotateOnEnd;

  const showFallbackAurora =
    appearance.wallpaperId === 'aurora_mesh' ||
    appearance.wallpaperId === 'starfield' ||
    appearance.wallpaperId === 'constellation' ||
    (isVideoMode && !currentSrc);

  return (
    <div
      data-testid="wallpaper-backdrop"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
      aria-hidden="true"
    >
      <CustomGlowsLayer glows={customGlows} />
      {/* Live Video Wallpaper Layer */}
      {isVideoMode && targetVideoItem && currentSrc && (
        <video
          ref={videoRef}
          key={targetVideoItem.id}
          src={currentSrc}
          autoPlay={tabVisible}
          playsInline
          muted={appearance.videoMuted !== false}
          loop={shouldLoopVideo}
          onEnded={() => {
            if (appearance.videoMode === 'rotate' && appearance.videoRotateOnEnd && playlist.length > 1) {
              stepVideo(1);
            }
          }}
          onError={() => {
            if (playlist.length > 1) {
              stepVideo(1);
            }
          }}
          className="absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
          style={{
            opacity: videoFade ? appearance.wallpaperOpacity / 100 : 0.15,
            filter: appearance.videoBlur ? `blur(${appearance.videoBlur}px)` : undefined,
            transform: appearance.videoBlur ? 'scale(1.04)' : undefined,
          }}
        />
      )}

      {/* Optional custom image backdrop */}
      {!isVideoMode && appearance.customWallpaperUrl && (
        <img
          src={appearance.customWallpaperUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500"
          style={{ opacity: (appearance.wallpaperOpacity / 100) * 0.6 }}
        />
      )}

      {/* Animated CSS Wallpaper Layers (GPU-promoted to avoid continuous repainting) */}
      {!isVideoMode && (
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{ opacity: appearance.wallpaperOpacity / 100 }}
        >
          {showFallbackAurora && (
            <>
              <div
                className="animate-aurora-a will-change-transform absolute -left-1/4 -top-1/4 h-[75vh] w-[75vw] rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, var(--wp-1) 0%, color-mix(in srgb, var(--wp-1) 42%, transparent) 38%, transparent 72%)',
                }}
              />
              <div
                className="animate-aurora-b will-change-transform absolute -bottom-1/4 -right-1/4 h-[78vh] w-[78vw] rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, var(--wp-2) 0%, color-mix(in srgb, var(--wp-2) 42%, transparent) 38%, transparent 72%)',
                }}
              />
              <div
                className="animate-minimal will-change-transform absolute left-1/3 top-1/4 h-[52vh] w-[52vw] rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, var(--wp-3) 0%, color-mix(in srgb, var(--wp-3) 40%, transparent) 40%, transparent 74%)',
                }}
              />
            </>
          )}

          {appearance.wallpaperId === 'nebula_waves' && (
            <>
              <div
                className="animate-nebula will-change-transform absolute -left-1/3 -top-1/3 h-[95vh] w-[95vw] rounded-full"
                style={{
                  background:
                    'radial-gradient(circle at 35% 35%, var(--wp-1) 0%, transparent 58%), radial-gradient(circle at 68% 62%, var(--wp-2) 0%, transparent 58%), radial-gradient(circle at 50% 50%, var(--wp-3) 0%, transparent 66%)',
                  opacity: 0.78,
                }}
              />
              <div
                className="animate-aurora-b will-change-transform absolute -bottom-1/3 -right-1/4 h-[70vh] w-[70vw] rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, var(--wp-2) 0%, color-mix(in srgb, var(--wp-2) 40%, transparent) 40%, transparent 74%)',
                }}
              />
            </>
          )}

          {appearance.wallpaperId === 'minimal_gradient' && (
            <div
              className="animate-minimal will-change-transform absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 20% 20%, var(--wp-1), transparent 55%), radial-gradient(circle at 80% 80%, var(--wp-2), transparent 55%)',
              }}
            />
          )}
        </div>
      )}

      {/* Fallback glowing mesh if Video mode selected before user adds videos */}
      {isVideoMode && !currentSrc && (
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{ opacity: appearance.wallpaperOpacity / 100 }}
        >
          <div
            className="animate-aurora-a will-change-transform absolute -left-1/4 -top-1/4 h-[75vh] w-[75vw] rounded-full"
            style={{
              background:
                'radial-gradient(circle, var(--wp-1) 0%, color-mix(in srgb, var(--wp-1) 42%, transparent) 38%, transparent 72%)',
            }}
          />
          <div
            className="animate-aurora-b will-change-transform absolute -bottom-1/4 -right-1/4 h-[78vh] w-[78vw] rounded-full"
            style={{
              background:
                'radial-gradient(circle, var(--wp-2) 0%, color-mix(in srgb, var(--wp-2) 42%, transparent) 38%, transparent 72%)',
            }}
          />
        </div>
      )}

      {/* Starfield / Constellation Canvas Layer */}
      {isCanvasMode && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
          style={{ opacity: Math.min(1, (appearance.wallpaperOpacity / 100) * 1.1) }}
        />
      )}

      {/* Architectural DotPattern surface grid (Magic UI) */}
      {!isVideoMode && (
        <DotPattern
          width={22}
          height={22}
          cx={1}
          cy={1}
          cr={1}
          className="opacity-65 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_20%,#000_25%,transparent_85%)]"
        />
      )}

      {/* Contrast / Dimming Scrim */}
      <div
        className="absolute inset-0 transition-colors duration-300"
        style={{
          background: isVideoMode
            ? theme.isDark
              ? `rgba(6, 9, 19, ${((appearance.videoDimming ?? 35) / 100).toFixed(2)})`
              : `rgba(241, 245, 252, ${((appearance.videoDimming ?? 35) / 100).toFixed(2)})`
            : theme.isDark
              ? 'radial-gradient(circle at 50% 15%, rgba(6, 9, 19, 0.25), rgba(6, 9, 19, 0.72))'
              : 'radial-gradient(circle at 50% 15%, rgba(255, 255, 255, 0.22), rgba(234, 240, 248, 0.56))',
        }}
      />
    </div>
  );
};
