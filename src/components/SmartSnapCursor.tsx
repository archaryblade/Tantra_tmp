import React, { useEffect, useRef } from 'react';
import RBush from 'rbush';
import knn from 'rbush-knn';
import { clamp } from '../lib/math.ts';
import type { SnapCursorConfig } from '../types.ts';

interface SpatialSnapItem {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  cx: number;
  cy: number;
  el: HTMLElement;
  area: number;
}

const INTERACTIVE_SELECTOR = [
  'button:not(:disabled):not([aria-disabled="true"])',
  'a[href]',
  'input:not(:disabled):not([type="hidden"])',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  'summary',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="tab"]:not([aria-disabled="true"])',
  '[role="switch"]:not([aria-disabled="true"])',
  '[role="menuitem"]:not([aria-disabled="true"])',
  '[role="option"]:not([aria-disabled="true"])',
  '[role="checkbox"]:not([aria-disabled="true"])',
  '[role="radio"]:not([aria-disabled="true"])',
  '[role="slider"]:not([aria-disabled="true"])',
  '[role="combobox"]:not([aria-disabled="true"])',
  '[tabindex]:not([tabindex="-1"])',
  'label[for]',
  '[data-snap-target]',
].join(',');

function isTopMostExposed(el: HTMLElement, probeX: number, probeY: number): boolean {
  const clampedX = clamp(Math.round(probeX), 0, window.innerWidth - 1);
  const clampedY = clamp(Math.round(probeY), 0, window.innerHeight - 1);
  const hit = document.elementFromPoint(clampedX, clampedY);
  if (!hit) return false;
  return el === hit || el.contains(hit) || hit.contains(el);
}

function getStrengthConfig(strength: SnapCursorConfig['strength']): {
  pullFactor: number;
  velGain: number;
  stiffness: number;
  damping: number;
} {
  if (strength === 'subtle') return { pullFactor: 0.45, velGain: 6, stiffness: 0.36, damping: 0.72 };
  if (strength === 'magnetic') return { pullFactor: 0.92, velGain: 16, stiffness: 0.28, damping: 0.68 };
  return { pullFactor: 0.7, velGain: 10, stiffness: 0.32, damping: 0.7 };
}

/**
 * Experimental Spatial R-Tree (mourner/rbush + mourner/rbush-knn) Cursor Snap.
 * Uses direct DOM refs + critically damped spring interpolation at 60/120fps (zero per-frame React re-renders)
 * to glide smoothly toward and release from interactive elements within the configured snap range.
 */
export const SmartSnapCursor: React.FC<{
  config?: SnapCursorConfig;
  reducedMotion?: boolean;
}> = ({ config, reducedMotion = false }) => {
  const enabled = Boolean(config?.enabled);
  const mode = config?.mode === 'drag' ? 'drag' : 'always';
  const strength = config?.strength || 'balanced';
  const snapRange = clamp(config?.snapRangePx ?? 2, 1, 24);
  const showOutline = Boolean(config?.showOutline);
  const showDot = Boolean(config?.showDot);
  const showGuide = Boolean(config?.showGuide);

  const cursorRef = useRef<SVGSVGElement | null>(null);
  const outlineRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);
  const lineRef = useRef<SVGLineElement | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof document === 'undefined') {
      document.documentElement.classList.remove('tantra-cursor-none');
      return;
    }

    const tree = new RBush<SpatialSnapItem>(9);
    let dirtyIndex = true;
    let lastIndexBuildAt = 0;

    const state = {
      hasPointer: false,
      rawX: -100,
      rawY: -100,
      rawVx: 0,
      rawVy: 0,
      lastPointerTs: 0,
      curX: -100,
      curY: -100,
      springVx: 0,
      springVy: 0,
      targetX: -100,
      targetY: -100,
      dragging: false,
      snappedItem: null as SpatialSnapItem | null,
      rafId: 0,
    };

    document.documentElement.classList.add('tantra-cursor-none');

    const rebuildSpatialIndex = () => {
      const now = performance.now();
      if (!dirtyIndex && now - lastIndexBuildAt < 500) return;
      dirtyIndex = false;
      lastIndexBuildAt = now;

      const openDialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));
      const activeDialog = openDialogs.length > 0 ? openDialogs[openDialogs.length - 1] : null;
      const scopeRoot = activeDialog || document;
      const nodes = Array.from(scopeRoot.querySelectorAll<HTMLElement>(INTERACTIVE_SELECTOR));
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const items: SpatialSnapItem[] = [];
      const seen = new Set<HTMLElement>();

      for (const el of nodes) {
        if (seen.has(el)) continue;
        seen.add(el);
        if (el.dataset.snapIgnore === 'true') continue;
        if (el.offsetWidth < 12 || el.offsetHeight < 12) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 12 || r.height < 12) continue;
        if (r.width > vw * 0.94 && r.height > vh * 0.85) continue;
        if (r.bottom < -20 || r.top > vh + 20 || r.right < -20 || r.left > vw + 20) continue;

        items.push({
          minX: r.left,
          minY: r.top,
          maxX: r.right,
          maxY: r.bottom,
          cx: (r.left + r.right) * 0.5,
          cy: (r.top + r.bottom) * 0.5,
          el,
          area: r.width * r.height,
        });
      }

      tree.clear();
      tree.load(items);
    };

    const findBestTarget = (): { item: SpatialSnapItem; snapX: number; snapY: number } | null => {
      const shouldSnap = mode === 'always' || state.dragging;
      if (!shouldSnap || !state.hasPointer) return null;

      const { pullFactor, velGain } = getStrengthConfig(strength);
      const speed = Math.hypot(state.rawVx, state.rawVy);
      const hasDir = speed > 0.03;
      const activeRange = state.dragging ? snapRange + 2 : snapRange;

      const projX = state.rawX + (hasDir ? state.rawVx * velGain : 0);
      const projY = state.rawY + (hasDir ? state.rawVy * velGain : 0);

      const candidates = knn(tree, projX, projY, 10, undefined, activeRange + 14);
      if (!candidates.length) return null;

      let best: { item: SpatialSnapItem; snapX: number; snapY: number; score: number } | null = null;

      for (const cand of candidates) {
        // Compute nearest point inside/on bounding box (no top-edge forcing)
        const clampedX = clamp(state.rawX, cand.minX, cand.maxX);
        const clampedY = clamp(state.rawY, cand.minY, cand.maxY);
        const edgeDist = Math.hypot(clampedX - state.rawX, clampedY - state.rawY);
        if (edgeDist > activeRange) continue;

        // Smooth blend toward the element's center magnet when hovering/approaching
        const magnetX = clampedX + (cand.cx - clampedX) * (0.28 * pullFactor);
        const magnetY = clampedY + (cand.cy - clampedY) * (0.35 * pullFactor);
        const score = edgeDist + Math.sqrt(cand.area) * 0.025;

        if (!best || score < best.score) {
          best = { item: cand, snapX: magnetX, snapY: magnetY, score };
        }
      }

      if (!best) return null;
      if (!isTopMostExposed(best.item.el, best.item.cx, best.item.cy)) return null;
      return { item: best.item, snapX: best.snapX, snapY: best.snapY };
    };

    const renderFrame = () => {
      state.rafId = 0;
      if (!state.hasPointer) return;

      rebuildSpatialIndex();
      const match = findBestTarget();
      state.snappedItem = match ? match.item : null;

      if (match) {
        state.targetX = match.snapX;
        state.targetY = match.snapY;
      } else {
        state.targetX = state.rawX;
        state.targetY = state.rawY;
      }

      if (reducedMotion) {
        state.curX = state.targetX;
        state.curY = state.targetY;
        state.springVx = 0;
        state.springVy = 0;
      } else {
        const { stiffness, damping } = getStrengthConfig(strength);
        const fx = (state.targetX - state.curX) * stiffness;
        const fy = (state.targetY - state.curY) * stiffness;
        state.springVx = (state.springVx + fx) * damping;
        state.springVy = (state.springVy + fy) * damping;
        state.curX += state.springVx;
        state.curY += state.springVy;
      }

      if (cursorRef.current) {
        cursorRef.current.style.opacity = '1';
        cursorRef.current.style.transform = `translate3d(${state.curX - 3}px, ${state.curY - 2}px, 0)`;
      }

      if (outlineRef.current) {
        if (showOutline && match) {
          outlineRef.current.style.opacity = '0.72';
          outlineRef.current.style.transform = `translate3d(${match.item.minX}px, ${match.item.minY}px, 0)`;
          outlineRef.current.style.width = `${match.item.maxX - match.item.minX}px`;
          outlineRef.current.style.height = `${match.item.maxY - match.item.minY}px`;
        } else {
          outlineRef.current.style.opacity = '0';
        }
      }

      if (dotRef.current) {
        if (showDot && match) {
          dotRef.current.style.opacity = '1';
          dotRef.current.style.transform = `translate3d(${match.snapX - 5}px, ${match.snapY - 5}px, 0)`;
        } else {
          dotRef.current.style.opacity = '0';
        }
      }

      if (lineRef.current) {
        const dist = Math.hypot(state.curX - state.rawX, state.curY - state.rawY);
        if (showGuide && match && dist > 1) {
          lineRef.current.style.opacity = '0.55';
          lineRef.current.setAttribute('x1', state.rawX.toFixed(1));
          lineRef.current.setAttribute('y1', state.rawY.toFixed(1));
          lineRef.current.setAttribute('x2', state.curX.toFixed(1));
          lineRef.current.setAttribute('y2', state.curY.toFixed(1));
        } else {
          lineRef.current.style.opacity = '0';
        }
      }

      // Continue spring loop until settled within 0.08px
      const delta = Math.hypot(state.targetX - state.curX, state.targetY - state.curY);
      const vel = Math.hypot(state.springVx, state.springVy);
      if (!reducedMotion && (delta > 0.08 || vel > 0.08)) {
        state.rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const requestTick = () => {
      if (!state.rafId) {
        state.rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const hideOverlay = () => {
      state.hasPointer = false;
      state.dragging = false;
      if (state.rafId) {
        window.cancelAnimationFrame(state.rafId);
        state.rafId = 0;
      }
      if (cursorRef.current) cursorRef.current.style.opacity = '0';
      if (outlineRef.current) outlineRef.current.style.opacity = '0';
      if (dotRef.current) dotRef.current.style.opacity = '0';
      if (lineRef.current) lineRef.current.style.opacity = '0';
    };

    const onPointerDown = (e: PointerEvent) => {
      state.dragging = e.button === 0;
      state.rawX = e.clientX;
      state.rawY = e.clientY;
      if (!state.hasPointer) {
        state.curX = e.clientX;
        state.curY = e.clientY;
        state.hasPointer = true;
      }
      dirtyIndex = true;
      requestTick();
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      const dt = Math.max(4, now - (state.lastPointerTs || now - 16));
      if (!state.hasPointer) {
        state.curX = e.clientX;
        state.curY = e.clientY;
        state.hasPointer = true;
      }
      const vx = (e.clientX - state.rawX) / dt;
      const vy = (e.clientY - state.rawY) / dt;
      state.rawVx = state.lastPointerTs ? state.rawVx * 0.65 + vx * 0.35 : vx;
      state.rawVy = state.lastPointerTs ? state.rawVy * 0.65 + vy * 0.35 : vy;
      state.rawX = e.clientX;
      state.rawY = e.clientY;
      state.lastPointerTs = now;
      requestTick();
    };

    const onPointerUp = () => {
      state.dragging = false;
      requestTick();
    };

    const onInvalidate = () => {
      dirtyIndex = true;
      requestTick();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key === 'Enter' && state.snappedItem) {
        const el = state.snappedItem.el;
        el.focus?.();
        if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') {
          el.click();
        }
      }
    };

    const mo = new MutationObserver(() => {
      dirtyIndex = true;
    });
    mo.observe(document.body, { childList: true, subtree: true });

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    document.addEventListener('mouseleave', hideOverlay);
    window.addEventListener('blur', hideOverlay);
    window.addEventListener('scroll', onInvalidate, { passive: true, capture: true });
    window.addEventListener('resize', onInvalidate, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.documentElement.classList.remove('tantra-cursor-none');
      mo.disconnect();
      if (state.rafId) window.cancelAnimationFrame(state.rafId);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('mouseleave', hideOverlay);
      window.removeEventListener('blur', hideOverlay);
      window.removeEventListener('scroll', onInvalidate, { capture: true });
      window.removeEventListener('resize', onInvalidate);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [enabled, mode, strength, snapRange, showOutline, showDot, showGuide, reducedMotion]);

  if (!enabled) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden" aria-hidden="true">
      {showOutline && (
        <div
          ref={outlineRef}
          style={{
            opacity: 0,
            borderColor: 'var(--accent-primary)',
            transition: reducedMotion ? 'none' : 'opacity 120ms ease-out',
          }}
          className="fixed left-0 top-0 rounded-xl border border-dashed"
        />
      )}

      {showDot && (
        <div
          ref={dotRef}
          style={{
            opacity: 0,
            borderColor: 'var(--accent-primary)',
            backgroundColor: 'var(--accent-primary)',
            transition: reducedMotion ? 'none' : 'opacity 120ms ease-out',
          }}
          className="fixed left-0 top-0 h-2.5 w-2.5 rounded-full border border-white shadow-sm"
        />
      )}

      {showGuide && (
        <svg className="fixed inset-0 h-full w-full">
          <line
            ref={lineRef}
            style={{ opacity: 0, transition: reducedMotion ? 'none' : 'opacity 120ms ease-out' }}
            stroke="var(--accent-primary)"
            strokeWidth={1.25}
            strokeDasharray="3 3"
          />
        </svg>
      )}

      <svg
        ref={cursorRef}
        width="20"
        height="20"
        viewBox="0 0 24 24"
        style={{
          opacity: 0,
          filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.45))',
          willChange: 'transform',
        }}
        className="fixed left-0 top-0"
      >
        <path
          d="M3 2L19 11L11.5 13L8.5 20.5L3 2Z"
          fill="#0f172a"
          stroke="#ffffff"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
