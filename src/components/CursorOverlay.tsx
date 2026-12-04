import React, { useEffect, useRef } from 'react';
import { clamp } from '../lib/math.ts';
import type { CursorStyleId, SnapCursorConfig } from '../types.ts';
import { SmartSnapCursor } from './SmartSnapCursor.tsx';

const INTERACTIVE_QUERY = [
  'button:not(:disabled):not([aria-disabled="true"])',
  'a[href]',
  'input:not(:disabled):not([type="hidden"])',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="tab"]:not([aria-disabled="true"])',
  '[role="switch"]:not([aria-disabled="true"])',
  '[data-cursor-target]',
].join(',');

interface CursorOverlayProps {
  cursorStyle: CursorStyleId;
  snapConfig?: SnapCursorConfig;
  reducedMotion?: boolean;
}

export const CursorOverlay: React.FC<CursorOverlayProps> = ({
  cursorStyle,
  snapConfig,
  reducedMotion = false,
}) => {
  const pointerElRef = useRef<HTMLDivElement | null>(null);
  const ringOuterRef = useRef<HTMLDivElement | null>(null);
  const ringDotRef = useRef<HTMLDivElement | null>(null);
  const targetBoxRef = useRef<HTMLDivElement | null>(null);
  const targetCenterRef = useRef<HTMLDivElement | null>(null);

  const isCoarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  const customMode =
    !isCoarsePointer &&
    (cursorStyle === 'pointer' || cursorStyle === 'target' || cursorStyle === 'ring')
      ? cursorStyle
      : null;

  useEffect(() => {
    if (!customMode || typeof window === 'undefined' || typeof document === 'undefined') {
      if (cursorStyle !== 'snap') {
        document.documentElement.classList.remove('tantra-cursor-none');
      }
      return;
    }

    document.documentElement.classList.add('tantra-cursor-none');

    let rawX = -200;
    let rawY = -200;
    let curX = -200;
    let curY = -200;
    let boxX = -200;
    let boxY = -200;
    let boxW = 22;
    let boxH = 22;
    let rot = 0;
    let hasMoved = false;
    let pressed = false;
    let hoveredRect: DOMRect | null = null;
    let rafId = 0;

    const updateHoverRect = (clientX: number, clientY: number) => {
      const hit = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
      const target = hit ? (hit.closest(INTERACTIVE_QUERY) as HTMLElement | null) : null;
      hoveredRect = target ? target.getBoundingClientRect() : null;
    };

    const tick = () => {
      rafId = 0;
      if (!hasMoved) return;

      const ease = reducedMotion ? 1 : customMode === 'pointer' ? 0.55 : 0.24;
      curX += (rawX - curX) * ease;
      curY += (rawY - curY) * ease;

      if (customMode === 'pointer' && pointerElRef.current) {
        const scale = pressed ? 0.88 : hoveredRect ? 1.12 : 1;
        pointerElRef.current.style.opacity = '1';
        pointerElRef.current.style.transform = `translate3d(${rawX - 2}px, ${rawY - 2}px, 0) scale(${scale})`;
      } else if (customMode === 'ring') {
        if (ringDotRef.current) {
          ringDotRef.current.style.opacity = '1';
          ringDotRef.current.style.transform = `translate3d(${rawX - 3}px, ${rawY - 3}px, 0) scale(${pressed ? 0.7 : 1})`;
        }
        if (ringOuterRef.current) {
          const size = pressed ? 24 : hoveredRect ? 40 : 30;
          ringOuterRef.current.style.opacity = hoveredRect ? '0.95' : '0.68';
          ringOuterRef.current.style.width = `${size}px`;
          ringOuterRef.current.style.height = `${size}px`;
          ringOuterRef.current.style.transform = `translate3d(${curX - size / 2}px, ${curY - size / 2}px, 0)`;
        }
      } else if (customMode === 'target') {
        if (targetCenterRef.current) {
          targetCenterRef.current.style.opacity = '1';
          targetCenterRef.current.style.transform = `translate3d(${rawX - 2.5}px, ${rawY - 2.5}px, 0) scale(${pressed ? 0.75 : 1})`;
        }
        if (targetBoxRef.current) {
          const destW = hoveredRect ? clamp(hoveredRect.width + 8, 24, 340) : pressed ? 16 : 22;
          const destH = hoveredRect ? clamp(hoveredRect.height + 8, 24, 180) : pressed ? 16 : 22;
          const destX = hoveredRect ? hoveredRect.left - 4 : rawX - destW / 2;
          const destY = hoveredRect ? hoveredRect.top - 4 : rawY - destH / 2;
          const bEase = reducedMotion ? 1 : 0.28;
          boxX += (destX - boxX) * bEase;
          boxY += (destY - boxY) * bEase;
          boxW += (destW - boxW) * bEase;
          boxH += (destH - boxH) * bEase;
          rot = hoveredRect || reducedMotion ? 0 : (rot + 1.1) % 360;

          targetBoxRef.current.style.opacity = '1';
          targetBoxRef.current.style.width = `${boxW}px`;
          targetBoxRef.current.style.height = `${boxH}px`;
          targetBoxRef.current.style.transform = `translate3d(${boxX}px, ${boxY}px, 0) rotate(${rot}deg)`;
        }
      }

      const settled =
        Math.abs(rawX - curX) < 0.15 &&
        Math.abs(rawY - curY) < 0.15 &&
        (customMode !== 'target' || hoveredRect !== null || reducedMotion);
      if (!settled) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (!rafId) rafId = window.requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      rawX = e.clientX;
      rawY = e.clientY;
      if (!hasMoved) {
        curX = rawX;
        curY = rawY;
        boxX = rawX - 11;
        boxY = rawY - 11;
        hasMoved = true;
      }
      updateHoverRect(e.clientX, e.clientY);
      scheduleTick();
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      pressed = true;
      updateHoverRect(e.clientX, e.clientY);
      scheduleTick();
    };

    const onUp = () => {
      pressed = false;
      scheduleTick();
    };

    const onHide = () => {
      hasMoved = false;
      hoveredRect = null;
      if (pointerElRef.current) pointerElRef.current.style.opacity = '0';
      if (ringOuterRef.current) ringOuterRef.current.style.opacity = '0';
      if (ringDotRef.current) ringDotRef.current.style.opacity = '0';
      if (targetBoxRef.current) targetBoxRef.current.style.opacity = '0';
      if (targetCenterRef.current) targetCenterRef.current.style.opacity = '0';
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('mouseleave', onHide);
    window.addEventListener('blur', onHide);

    return () => {
      document.documentElement.classList.remove('tantra-cursor-none');
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('mouseleave', onHide);
      window.removeEventListener('blur', onHide);
    };
  }, [customMode, cursorStyle, reducedMotion]);

  if (cursorStyle === 'snap' && !isCoarsePointer) {
    return (
      <SmartSnapCursor
        config={{
          enabled: true,
          mode: snapConfig?.mode || 'always',
          strength: snapConfig?.strength || 'balanced',
          snapRangePx: snapConfig?.snapRangePx ?? 2,
          showOutline: Boolean(snapConfig?.showOutline),
          showDot: Boolean(snapConfig?.showDot),
          showGuide: Boolean(snapConfig?.showGuide),
        }}
        reducedMotion={reducedMotion}
      />
    );
  }

  if (!customMode) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden" aria-hidden="true">
      {customMode === 'pointer' && (
        <div
          ref={pointerElRef}
          style={{ opacity: 0, willChange: 'transform', transition: 'opacity 120ms ease-out' }}
          className="fixed left-0 top-0"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            style={{ filter: 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.45))' }}
          >
            <path
              d="M4.2 2.5L20 11.4L12.3 13.5L9.4 21.1L4.2 2.5Z"
              fill="var(--accent-primary)"
              stroke="#ffffff"
              strokeWidth="1.65"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}

      {customMode === 'ring' && (
        <>
          <div
            ref={ringOuterRef}
            style={{
              opacity: 0,
              borderColor: 'var(--accent-primary)',
              backgroundColor: 'var(--accent-soft)',
              willChange: 'transform, width, height',
            }}
            className="fixed left-0 top-0 rounded-full border-[1.5px] transition-[width,height,opacity] duration-150 ease-out"
          />
          <div
            ref={ringDotRef}
            style={{
              opacity: 0,
              backgroundColor: 'var(--accent-hover)',
              willChange: 'transform',
            }}
            className="fixed left-0 top-0 h-1.5 w-1.5 rounded-full ring-2 ring-white/80"
          />
        </>
      )}

      {customMode === 'target' && (
        <>
          <div
            ref={targetBoxRef}
            style={{ opacity: 0, willChange: 'transform, width, height' }}
            className="fixed left-0 top-0"
          >
            <span
              className="absolute left-0 top-0 h-2.5 w-2.5 border-l-2 border-t-2"
              style={{ borderColor: 'var(--accent-hover)' }}
            />
            <span
              className="absolute right-0 top-0 h-2.5 w-2.5 border-r-2 border-t-2"
              style={{ borderColor: 'var(--accent-hover)' }}
            />
            <span
              className="absolute bottom-0 left-0 h-2.5 w-2.5 border-b-2 border-l-2"
              style={{ borderColor: 'var(--accent-hover)' }}
            />
            <span
              className="absolute bottom-0 right-0 h-2.5 w-2.5 border-b-2 border-r-2"
              style={{ borderColor: 'var(--accent-hover)' }}
            />
          </div>
          <div
            ref={targetCenterRef}
            style={{
              opacity: 0,
              backgroundColor: 'var(--accent-primary)',
              willChange: 'transform',
            }}
            className="fixed left-0 top-0 h-[5px] w-[5px] rounded-full ring-1 ring-white/90"
          />
        </>
      )}
    </div>
  );
};
