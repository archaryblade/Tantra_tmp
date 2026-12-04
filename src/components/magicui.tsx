import React, { useEffect, useId, useRef, useState } from 'react';
import {
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
  type Transition,
} from 'motion/react';
import { clamp } from '../lib/math.ts';

// -----------------------------------------------------------------------------
// Magic UI (magicuidesign/magicui) Components
// -----------------------------------------------------------------------------

interface BorderBeamProps {
  className?: string;
  size?: number;
  duration?: number;
  delay?: number;
  colorFrom?: string;
  colorTo?: string;
  transition?: Transition;
  borderWidth?: number;
}

export const BorderBeam: React.FC<BorderBeamProps> = ({
  className = '',
  size = 64,
  duration = 6,
  delay = 0,
  colorFrom = 'var(--accent-primary)',
  colorTo = 'var(--accent-hover)',
  transition,
  borderWidth = 1.5,
}) => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-[inherit] border border-transparent [mask-clip:padding-box,border-box] [mask-composite:intersect] [mask-image:linear-gradient(transparent,transparent),linear-gradient(#000,#000)]"
      style={{ borderWidth: `${borderWidth}px` }}
    >
      <motion.div
        className={`absolute aspect-square bg-gradient-to-l from-[var(--color-from)] via-[var(--color-to)] to-transparent ${className}`}
        style={
          {
            width: size,
            offsetPath: `rect(0 auto auto 0 round ${size}px)`,
            '--color-from': colorFrom,
            '--color-to': colorTo,
          } as React.CSSProperties
        }
        initial={{ offsetDistance: '0%' }}
        animate={{ offsetDistance: '100%' }}
        transition={{
          repeat: Infinity,
          ease: 'linear',
          duration,
          delay: -delay,
          ...transition,
        }}
      />
    </div>
  );
};

interface MagicCardProps {
  children?: React.ReactNode;
  className?: string;
  gradientSize?: number;
  gradientColor?: string;
  gradientOpacity?: number;
  gradientFrom?: string;
  gradientTo?: string;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
}

export const MagicCard: React.FC<MagicCardProps> = ({
  children,
  className = '',
  gradientSize = 220,
  gradientColor = 'var(--accent-soft)',
  gradientOpacity = 0.65,
  gradientFrom = 'var(--accent-primary)',
  gradientTo = 'var(--accent-hover)',
  onClick,
}) => {
  const mouseX = useMotionValue(-gradientSize);
  const mouseY = useMotionValue(-gradientSize);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const handlePointerLeave = () => {
    mouseX.set(-gradientSize);
    mouseY.set(-gradientSize);
  };

  const borderBg = useMotionTemplate`radial-gradient(${gradientSize}px circle at ${mouseX}px ${mouseY}px, ${gradientFrom}, ${gradientTo}, transparent 80%)`;
  const innerSpotlight = useMotionTemplate`radial-gradient(${gradientSize}px circle at ${mouseX}px ${mouseY}px, ${gradientColor}, transparent 78%)`;

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={onClick}
      className={`group relative overflow-hidden rounded-[var(--glass-radius)] glass-panel ${className}`}
    >
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-60"
        style={{
          background: borderBg,
          mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          maskComposite: 'exclude',
          WebkitMaskComposite: 'xor',
          padding: '1px',
        }}
      />
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: innerSpotlight,
          opacity: gradientOpacity,
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};

interface NumberTickerProps {
  value: number;
  direction?: 'up' | 'down';
  delay?: number;
  decimalPlaces?: number;
  className?: string;
  suffix?: string;
  prefix?: string;
}

export const NumberTicker: React.FC<NumberTickerProps> = ({
  value,
  direction = 'up',
  delay = 0,
  decimalPlaces = 0,
  className = '',
  prefix = '',
  suffix = '',
}) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const motionValue = useMotionValue(direction === 'down' ? value : 0);
  const springValue = useSpring(motionValue, {
    damping: 42,
    stiffness: 220,
    mass: 0.8,
  });
  const isInView = useInView(ref, { once: true, margin: '0px' });

  useEffect(() => {
    if (!isInView) return;
    const id = window.setTimeout(() => {
      motionValue.set(direction === 'down' ? 0 : value);
    }, delay * 1000);
    return () => window.clearTimeout(id);
  }, [motionValue, isInView, delay, value, direction]);

  useEffect(() => {
    const formatNum = (latest: number) =>
      `${prefix}${Intl.NumberFormat('en-US', {
        minimumFractionDigits: decimalPlaces,
        maximumFractionDigits: decimalPlaces,
      }).format(Number(latest.toFixed(decimalPlaces)))}${suffix}`;

    if (ref.current) {
      ref.current.textContent = formatNum(value === 0 ? 0 : springValue.get());
    }
    return springValue.on('change', (latest) => {
      if (ref.current) {
        ref.current.textContent = formatNum(latest);
      }
    });
  }, [springValue, decimalPlaces, prefix, suffix, value]);

  return (
    <span ref={ref} className={`inline-block tabular-nums tracking-tight ${className}`}>
      {prefix}
      {Intl.NumberFormat('en-US', {
        minimumFractionDigits: decimalPlaces,
        maximumFractionDigits: decimalPlaces,
      }).format(value)}
      {suffix}
    </span>
  );
};

interface ShimmerButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  shimmerColor?: string;
  shimmerDuration?: string;
  borderRadius?: string;
  background?: string;
  className?: string;
  children: React.ReactNode;
}

export const ShimmerButton: React.FC<ShimmerButtonProps> = ({
  shimmerColor = 'rgba(255, 255, 255, 0.72)',
  shimmerDuration = '3.2s',
  borderRadius = '10px',
  background = 'var(--accent-primary)',
  className = '',
  children,
  ...props
}) => {
  return (
    <button
      style={
        {
          '--spread': '90deg',
          '--shimmer-color': shimmerColor,
          '--radius': borderRadius,
          '--speed': shimmerDuration,
          '--cut': '1.5px',
          '--bg': background,
        } as React.CSSProperties
      }
      className={`group relative z-0 inline-flex cursor-pointer items-center justify-center overflow-hidden whitespace-nowrap rounded-[var(--radius)] border border-white/20 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-transform duration-200 active:translate-y-px [background:var(--bg)] ${className}`}
      {...props}
    >
      <div
        aria-hidden="true"
        className="-z-30 blur-[2px] absolute inset-0 overflow-visible [container-type:size]"
      >
        <div className="animate-shimmer-slide absolute inset-0 h-[100cqh] [aspect-ratio:1] [border-radius:0] [mask:none]">
          <div className="animate-spin-around absolute -inset-full w-auto rotate-0 [background:conic-gradient(from_calc(270deg-(var(--spread)*0.5)),transparent_0,var(--shimmer-color)_var(--spread),transparent_var(--spread))]" />
        </div>
      </div>
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_-6px_12px_rgba(255,255,255,0.14)] transition-all duration-300 group-hover:shadow-[inset_0_-6px_14px_rgba(255,255,255,0.28)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -z-20 [background:var(--bg)] [border-radius:var(--radius)] [inset:var(--cut)]"
      />
    </button>
  );
};

interface DotPatternProps {
  width?: number;
  height?: number;
  cx?: number;
  cy?: number;
  cr?: number;
  className?: string;
}

export const DotPattern: React.FC<DotPatternProps> = ({
  width = 20,
  height = 20,
  cx = 1,
  cy = 1,
  cr = 1,
  className = '',
}) => {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full fill-slate-500/25 dark:fill-slate-400/20 ${className}`}
    >
      <defs>
        <pattern
          id={id}
          width={width}
          height={height}
          patternUnits="userSpaceOnUse"
          patternContentUnits="userSpaceOnUse"
        >
          <circle cx={cx} cy={cy} r={cr} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" strokeWidth={0} fill={`url(#${id})`} />
    </svg>
  );
};

interface AnimatedCircularProgressBarProps {
  max?: number;
  min?: number;
  value: number;
  gaugePrimaryColor?: string;
  gaugeSecondaryColor?: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
  showValue?: boolean;
  labelClassName?: string;
}

export const AnimatedCircularProgressBar: React.FC<AnimatedCircularProgressBarProps> = ({
  max = 100,
  min = 0,
  value,
  gaugePrimaryColor = 'var(--accent-primary)',
  gaugeSecondaryColor = 'rgba(148, 163, 184, 0.2)',
  size = 44,
  strokeWidth = 8,
  className = '',
  showValue = true,
  labelClassName = 'text-[10px]',
}) => {
  const circumference = 2 * Math.PI * 45;
  const percentPx = circumference / 100;
  const clamped = clamp(value, min, max);
  const currentPercent = Math.round(((clamped - min) / Math.max(1, max - min)) * 100);

  return (
    <div
      className={`relative inline-flex items-center justify-center font-mono font-bold tabular-nums ${className}`}
      style={
        {
          width: size,
          height: size,
          '--circle-size': '100px',
          '--circumference': circumference,
          '--percent-to-px': `${percentPx}px`,
          '--gap-percent': 5,
          '--offset-factor': 0,
          '--transition-length': '0.8s',
          '--transition-step': '120ms',
          '--delay': '0s',
          '--percent-to-deg': '3.6deg',
          transform: 'translateZ(0)',
        } as React.CSSProperties
      }
    >
      <svg fill="none" className="h-full w-full" strokeWidth="2" viewBox="0 0 100 100">
        {currentPercent <= 90 && currentPercent >= 0 && (
          <circle
            cx="50"
            cy="50"
            r="45"
            strokeWidth={strokeWidth}
            strokeDashoffset="0"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="opacity-100"
            style={
              {
                stroke: gaugeSecondaryColor,
                '--stroke-percent': 90 - currentPercent,
                '--offset-factor-secondary': 'calc(1 - var(--offset-factor))',
                strokeDasharray:
                  'calc(var(--stroke-percent) * var(--percent-to-px)) var(--circumference)',
                transform:
                  'rotate(calc(1turn - 90deg - (var(--gap-percent) * var(--percent-to-deg) * var(--offset-factor-secondary)))) scaleY(-1)',
                transition: 'all var(--transition-length) ease var(--delay)',
                transformOrigin: 'calc(var(--circle-size) / 2) calc(var(--circle-size) / 2)',
              } as React.CSSProperties
            }
          />
        )}
        <circle
          cx="50"
          cy="50"
          r="45"
          strokeWidth={strokeWidth}
          strokeDashoffset="0"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="opacity-100"
          style={
            {
              stroke: gaugePrimaryColor,
              '--stroke-percent': currentPercent,
              strokeDasharray:
                'calc(var(--stroke-percent) * var(--percent-to-px)) var(--circumference)',
              transition:
                'var(--transition-length) ease var(--delay), stroke var(--transition-length) ease var(--delay)',
              transitionProperty: 'stroke-dasharray,transform',
              transform:
                'rotate(calc(-90deg + var(--gap-percent) * var(--offset-factor) * var(--percent-to-deg)))',
              transformOrigin: 'calc(var(--circle-size) / 2) calc(var(--circle-size) / 2)',
            } as React.CSSProperties
          }
        />
      </svg>
      {showValue && (
        <span className={`absolute inset-0 flex items-center justify-center ${labelClassName}`}>
          {currentPercent}%
        </span>
      )}
    </div>
  );
};

interface DockProps {
  children: React.ReactNode;
  className?: string;
  iconSize?: number;
  iconMagnification?: number;
  iconDistance?: number;
}

export const Dock: React.FC<DockProps> = ({
  children,
  className = '',
  iconSize = 36,
  iconMagnification = 60,
  iconDistance = 115,
}) => {
  const mouseX = useMotionValue(Infinity);

  const flattenAndEnhance = (nodes: React.ReactNode): React.ReactNode =>
    React.Children.map(nodes, (child) => {
      if (React.isValidElement<{ children?: React.ReactNode }>(child) && child.type === React.Fragment) {
        return flattenAndEnhance(child.props.children);
      }
      if (React.isValidElement<DockIconProps>(child) && child.type === DockIcon) {
        return React.cloneElement(child, {
          mouseX,
          size: child.props.size ?? iconSize,
          magnification: child.props.magnification ?? iconMagnification,
          distance: child.props.distance ?? iconDistance,
        });
      }
      return child;
    });

  const enhancedChildren = flattenAndEnhance(children);

  return (
    <motion.div
      data-slot="dock"
      onMouseMove={(e) => mouseX.set(e.clientX)}
      onMouseLeave={() => mouseX.set(Infinity)}
      className={`glass-panel no-scrollbar mx-auto flex min-h-[52px] w-max max-w-[calc(100vw-1rem)] items-end gap-1 overflow-x-auto rounded-2xl !px-2.5 !py-2 shadow-[0_18px_46px_-8px_rgba(0,0,0,0.65)] sm:gap-1.5 md:overflow-visible ${className}`}
    >
      {enhancedChildren}
    </motion.div>
  );
};

interface DockIconProps {
  size?: number;
  magnification?: number;
  distance?: number;
  mouseX?: MotionValue<number>;
  className?: string;
  children?: React.ReactNode;
  onClick?: () => void;
  title?: string;
  active?: boolean;
  statusDot?: 'emerald' | 'rose' | 'amber' | null;
}

export const DockIcon: React.FC<DockIconProps> = ({
  size = 36,
  magnification = 60,
  distance = 115,
  mouseX,
  className = '',
  children,
  onClick,
  title,
  active = false,
  statusDot = null,
}) => {
  const ref = useRef<HTMLButtonElement | null>(null);
  const fallbackMouseX = useMotionValue(Infinity);
  const activeMouseX = mouseX || fallbackMouseX;
  const maxMag = Math.max(size, magnification);

  const distanceCalc = useTransform(activeMouseX, (val: number) => {
    const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
    return val - bounds.x - bounds.width / 2;
  });

  const widthSync = useTransform(
    distanceCalc,
    [-distance, 0, distance],
    [size, maxMag, size]
  );

  const width = useSpring(widthSync, {
    mass: 0.1,
    stiffness: 190,
    damping: 14,
  });

  const maxIconScale =
    maxMag > size ? clamp((maxMag / Math.max(1, size)) * 1.15, 1.42, 2.1) : 1;
  const iconScale = useTransform(width, [size, maxMag], [1, maxIconScale]);

  const [hovered, setHovered] = useState(false);

  const dotClass =
    statusDot === 'rose'
      ? 'bg-rose-500'
      : statusDot === 'amber'
        ? 'bg-amber-500'
        : statusDot === 'emerald'
          ? 'bg-emerald-500'
          : 'bg-[var(--accent-primary)]';

  return (
    <motion.button
      ref={ref}
      type="button"
      data-slot="dock-icon"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      aria-label={title}
      style={{ width, height: width }}
      className={`relative flex aspect-square shrink-0 cursor-pointer items-center justify-center rounded-xl transition-colors ${
        active
          ? 'bg-[var(--accent-soft)] accent-text ring-1 ring-[var(--accent-primary)]/40'
          : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
      } ${className}`}
    >
      {hovered && title && (
        <span className="pointer-events-none absolute -top-9 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-md border border-slate-200/70 bg-white/95 px-2 py-0.5 text-[11px] font-medium text-slate-800 shadow-md dark:border-white/15 dark:bg-slate-900/95 dark:text-slate-100">
          {title}
        </span>
      )}
      <motion.span
        style={{ scale: iconScale }}
        className="inline-flex items-center justify-center origin-center will-change-transform"
      >
        {children}
      </motion.span>
      {(active || statusDot) && (
        <span
          aria-hidden="true"
          className={`absolute -bottom-1 h-1 w-1 rounded-full ${dotClass}`}
        />
      )}
    </motion.button>
  );
};
