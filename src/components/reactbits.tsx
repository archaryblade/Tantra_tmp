import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useInView } from 'motion/react';

// -----------------------------------------------------------------------------
// React Bits (DavidHDev/react-bits) Components
// -----------------------------------------------------------------------------

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
}

export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = '',
  spotlightColor = 'rgba(59, 130, 246, 0.14)',
  onMouseMove,
  onMouseEnter,
  onMouseLeave,
  ...rest
}) => {
  const divRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [opacity, setOpacity] = useState(0);

  const handleMouseMove: React.MouseEventHandler<HTMLDivElement> = (e) => {
    if (divRef.current) {
      const rect = divRef.current.getBoundingClientRect();
      setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }
    onMouseMove?.(e);
  };

  return (
    <div
      ref={divRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={(e) => {
        setOpacity(1);
        onMouseEnter?.(e);
      }}
      onMouseLeave={(e) => {
        setOpacity(0);
        onMouseLeave?.(e);
      }}
      className={`relative overflow-hidden rounded-[var(--glass-radius)] glass-panel ${className}`}
      {...rest}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out"
        style={{
          opacity,
          background: `radial-gradient(280px circle at ${pos.x}px ${pos.y}px, ${spotlightColor}, transparent 76%)`,
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
};

interface BlurTextProps {
  text: string;
  delay?: number;
  className?: string;
  animateBy?: 'words' | 'letters';
  direction?: 'top' | 'bottom';
  reducedMotion?: boolean;
}

export const BlurText: React.FC<BlurTextProps> = ({
  text,
  delay = 45,
  className = '',
  animateBy = 'words',
  direction = 'top',
  reducedMotion = false,
}) => {
  const ref = useRef<HTMLParagraphElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.2 });

  const elements = useMemo(
    () => (animateBy === 'words' ? text.split(' ') : text.split('')),
    [text, animateBy]
  );

  if (reducedMotion) {
    return <span className={className}>{text}</span>;
  }

  const yOffset = direction === 'top' ? -8 : 8;

  return (
    <span ref={ref} className={`inline-flex flex-wrap ${className}`}>
      {elements.map((segment, idx) => (
        <motion.span
          key={`${segment}-${idx}`}
          initial={{ filter: 'blur(6px)', opacity: 0, y: yOffset }}
          animate={
            inView
              ? { filter: 'blur(0px)', opacity: 1, y: 0 }
              : { filter: 'blur(6px)', opacity: 0, y: yOffset }
          }
          transition={{
            duration: 0.34,
            delay: Math.min(idx * (delay / 1000), 0.35),
            ease: [0.16, 1, 0.3, 1],
          }}
          className="inline-block will-change-[transform,filter,opacity]"
        >
          {segment === ' ' ? '\u00A0' : segment}
          {animateBy === 'words' && idx < elements.length - 1 ? '\u00A0' : ''}
        </motion.span>
      ))}
    </span>
  );
};

interface ClickSparkProps {
  sparkColor?: string;
  sparkSize?: number;
  sparkRadius?: number;
  sparkCount?: number;
  duration?: number;
  trigger?: 'controls' | 'anywhere';
  disabled?: boolean;
  children: React.ReactNode;
}

const RAINBOW_SPARK_PALETTE = [
  '#38bdf8',
  '#34d399',
  '#fbbf24',
  '#fb7185',
  '#a78bfa',
  '#fb923c',
  '#e879f9',
];

interface Spark {
  x: number;
  y: number;
  angle: number;
  startTime: number;
  color: string;
}

export const ClickSpark: React.FC<ClickSparkProps> = ({
  sparkColor = '#60a5fa',
  sparkSize = 9,
  sparkRadius = 18,
  sparkCount = 8,
  duration = 360,
  trigger = 'controls',
  disabled = false,
  children,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sparksRef = useRef<Spark[]>([]);
  const rafRef = useRef<number>(0);

  const drawSparks = useCallback(
    (timestamp: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafRef.current = 0;
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafRef.current = 0;
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      sparksRef.current = sparksRef.current.filter((spark) => {
        const elapsed = timestamp - spark.startTime;
        if (elapsed >= duration) return false;
        const progress = elapsed / duration;
        const eased = 1 - Math.pow(1 - progress, 2.2);
        const distance = eased * sparkRadius;
        const lineLength = sparkSize * (1 - eased);
        const x1 = spark.x + distance * Math.cos(spark.angle);
        const y1 = spark.y + distance * Math.sin(spark.angle);
        const x2 = spark.x + (distance + lineLength) * Math.cos(spark.angle);
        const y2 = spark.y + (distance + lineLength) * Math.sin(spark.angle);

        ctx.strokeStyle = spark.color || (sparkColor === 'rainbow' ? '#38bdf8' : sparkColor);
        ctx.globalAlpha = Math.max(0, 1 - eased);
        ctx.lineWidth = 1.75;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        return true;
      });
      ctx.globalAlpha = 1;

      if (sparksRef.current.length > 0) {
        rafRef.current = window.requestAnimationFrame(drawSparks);
      } else {
        rafRef.current = 0;
      }
    },
    [duration, sparkColor, sparkRadius, sparkSize]
  );

  useEffect(() => {
    const syncSize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
    };
    syncSize();
    window.addEventListener('resize', syncSize);
    return () => {
      window.removeEventListener('resize', syncSize);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (
      trigger === 'controls' &&
      !target.closest('button, a, [role="button"], [role="switch"], [role="tab"]')
    ) {
      return;
    }

    const now = performance.now();
    const newSparks: Spark[] = Array.from({ length: sparkCount }, (_, i) => ({
      x: e.clientX,
      y: e.clientY,
      angle: (2 * Math.PI * i) / sparkCount,
      startTime: now,
      color:
        sparkColor === 'rainbow'
          ? RAINBOW_SPARK_PALETTE[i % RAINBOW_SPARK_PALETTE.length]
          : sparkColor,
    }));
    sparksRef.current.push(...newSparks);
    if (!rafRef.current) {
      rafRef.current = window.requestAnimationFrame(drawSparks);
    }
  };

  return (
    <div onPointerDown={handlePointerDown} className="relative min-h-screen w-full">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[9998] h-full w-full"
      />
      {children}
    </div>
  );
};

interface StarBorderProps<T extends React.ElementType = 'div'> {
  as?: T;
  className?: string;
  color?: string;
  speed?: string;
  thickness?: number;
  children: React.ReactNode;
}

export function StarBorder<T extends React.ElementType = 'div'>({
  as,
  className = '',
  color = 'var(--accent-primary)',
  speed = '5.5s',
  thickness = 1,
  children,
  ...rest
}: StarBorderProps<T> & Omit<React.ComponentPropsWithoutRef<T>, keyof StarBorderProps<T>>) {
  const Component = as || 'div';
  return (
    <Component
      className={`relative inline-block overflow-hidden rounded-xl ${className}`}
      style={{ padding: `${thickness}px` }}
      {...rest}
    >
      <div
        aria-hidden="true"
        className="animate-star-movement-bottom pointer-events-none absolute -bottom-2.5 right-[-250%] z-0 h-[55%] w-[300%] rounded-full opacity-70"
        style={{
          background: `radial-gradient(circle, ${color}, transparent 14%)`,
          animationDuration: speed,
        }}
      />
      <div
        aria-hidden="true"
        className="animate-star-movement-top pointer-events-none absolute -top-2.5 left-[-250%] z-0 h-[55%] w-[300%] rounded-full opacity-70"
        style={{
          background: `radial-gradient(circle, ${color}, transparent 14%)`,
          animationDuration: speed,
        }}
      />
      <div className="relative z-10 rounded-[inherit]">{children}</div>
    </Component>
  );
}

interface MagnetProps {
  children: React.ReactNode;
  padding?: number;
  disabled?: boolean;
  magnetStrength?: number;
  className?: string;
}

export const Magnet: React.FC<MagnetProps> = ({
  children,
  padding = 40,
  disabled = false,
  magnetStrength = 4,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (disabled) {
      setPos({ x: 0, y: 0 });
      return;
    }
    const handleMove = (e: MouseEvent) => {
      const el = ref.current;
      if (!el) return;
      const { left, top, width, height } = el.getBoundingClientRect();
      const cx = left + width / 2;
      const cy = top + height / 2;
      const dx = Math.abs(cx - e.clientX);
      const dy = Math.abs(cy - e.clientY);
      if (dx < width / 2 + padding && dy < height / 2 + padding) {
        setActive(true);
        setPos({
          x: (e.clientX - cx) / magnetStrength,
          y: (e.clientY - cy) / magnetStrength,
        });
      } else if (active) {
        setActive(false);
        setPos({ x: 0, y: 0 });
      }
    };
    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMove);
  }, [disabled, padding, magnetStrength, active]);

  return (
    <div ref={ref} className={`inline-block ${className}`}>
      <div
        style={{
          transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
          transition: active
            ? 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
            : 'transform 0.45s cubic-bezier(0.16, 1, 0.3, 1)',
          willChange: 'transform',
        }}
      >
        {children}
      </div>
    </div>
  );
};

interface AnimatedContentProps {
  children: React.ReactNode;
  distance?: number;
  direction?: 'vertical' | 'horizontal';
  delay?: number;
  duration?: number;
  reducedMotion?: boolean;
  className?: string;
}

export const AnimatedContent: React.FC<AnimatedContentProps> = ({
  children,
  distance = 16,
  direction = 'vertical',
  delay = 0,
  duration = 0.35,
  reducedMotion = false,
  className = '',
}) => {
  if (reducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const initialPos =
    direction === 'vertical' ? { y: distance, x: 0 } : { x: distance, y: 0 };

  return (
    <motion.div
      initial={{ opacity: 0, ...initialPos }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ duration, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};
