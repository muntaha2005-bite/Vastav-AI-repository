import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useSpring, useTransform } from 'motion/react';

export type PanelEntrance = 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right' | 'none';

const ENTRANCE_OFFSETS: Record<Exclude<PanelEntrance, 'none'>, { x: number; y: number }> = {
  'bottom-left': { x: -72, y: 52 },
  'bottom-right': { x: 72, y: 52 },
  'top-left': { x: -72, y: -44 },
  'top-right': { x: 72, y: -44 },
};

/**
 * Navy Blue Liquid-Glass Container Panel on Ivory White with frosted translucency,
 * smooth rounded corners, glossy luminous navy border, soft navy glow, and
 * diagonal slide-into-frame entrance motion.
 */
export function HudPanel({
  children,
  className = '',
  interactive = false,
  withScanLine = false,
  title,
  variant = 'default',
  entrance = 'bottom-left',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
  withScanLine?: boolean;
  title?: string;
  variant?: 'default' | 'alert';
  entrance?: PanelEntrance;
  delay?: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const variantClass = variant === 'alert' ? 'liquid-glass-alert' : 'liquid-glass';
  const offset = entrance !== 'none' ? ENTRANCE_OFFSETS[entrance] : null;

  return (
    <motion.div
      initial={
        prefersReducedMotion || !offset
          ? false
          : { opacity: 0, x: offset.x, y: offset.y, scale: 0.96 }
      }
      whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{
        duration: 0.65,
        delay,
        ease: [0.16, 1, 0.3, 1],
      }}
      whileHover={interactive && !prefersReducedMotion ? { y: -3 } : undefined}
      className={`rounded-3xl overflow-hidden ${variantClass} ${
        interactive ? 'liquid-glass-interactive' : ''
      } ${className}`}
    >
      {/* Top Glossy Specular Edge Rim */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-8 h-px bg-gradient-to-r from-transparent via-white to-transparent z-10"
      />

      {/* Bottom Navy Refraction Rim */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 inset-x-10 h-px bg-gradient-to-r from-transparent via-[#16468A]/50 to-transparent z-10"
      />

      {title && (
        <div className="relative z-10 px-6 pt-5 pb-3.5 border-b border-[#16468A]/18 flex items-center justify-between bg-gradient-to-r from-[#16468A]/[0.06] via-transparent to-transparent">
          <h3 className="text-xs font-heading font-semibold uppercase tracking-[0.18em] text-[#0F2D59]">
            {title}
          </h3>
          <span
            aria-hidden="true"
            className="h-[2px] w-10 rounded-full bg-gradient-to-r from-[#16468A] to-transparent shadow-[0_0_8px_rgba(22,70,138,0.48)]"
          />
        </div>
      )}

      {withScanLine && <div className="hud-scan-line" />}

      <div className="relative z-10 h-full flex flex-col">{children}</div>
    </motion.div>
  );
}

/**
 * Navy Blue Circular Radar HUD calibrated for crisp visibility over Ivory White liquid glass.
 */
export function NavyRadarHud({
  size = 320,
  scanning = false,
  className = '',
  children,
}: {
  size?: number;
  scanning?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const ticks = Array.from({ length: 72 }, (_, i) => i * 5);

  return (
    <div
      className={`relative flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size, maxWidth: '100%', aspectRatio: '1 / 1' }}
    >
      {/* Frosted liquid glass inner lens backdrop */}
      <div
        aria-hidden="true"
        className="absolute inset-5 rounded-full pointer-events-none border border-[#16468A]/25"
        style={{
          background:
            'radial-gradient(circle at 35% 28%, rgba(255, 255, 255, 0.88) 0%, rgba(224, 236, 252, 0.48) 58%, rgba(22, 70, 138, 0.14) 100%)',
          boxShadow:
            'inset 0 2px 18px rgba(255, 255, 255, 0.92), 0 0 32px rgba(22, 70, 138, 0.14)',
        }}
      />

      <svg
        viewBox="0 0 400 400"
        className="w-full h-full overflow-visible relative z-10"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="navyRadarGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#16468A" stopOpacity="0.16" />
            <stop offset="70%" stopColor="#0B2545" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#FAF8F2" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="radarSweepGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#16468A" stopOpacity="0.42" />
            <stop offset="65%" stopColor="#0B2545" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#16468A" stopOpacity="0" />
          </linearGradient>
          <filter id="neonNavyFilter" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <circle cx="200" cy="200" r="180" fill="url(#navyRadarGlow)" />

        {/* Crosshair Axes */}
        <g stroke="#123A73" strokeOpacity="0.28" strokeWidth="1">
          <line x1="200" y1="14" x2="200" y2="386" />
          <line x1="14" y1="200" x2="386" y2="200" />
          <line x1="68" y1="68" x2="332" y2="332" strokeDasharray="3 7" />
          <line x1="332" y1="68" x2="68" y2="332" strokeDasharray="3 7" />
        </g>

        {/* Concentric Calibrated Rings */}
        <circle cx="200" cy="200" r="184" fill="none" stroke="#123A73" strokeOpacity="0.45" strokeWidth="1.2" />
        <circle cx="200" cy="200" r="160" fill="none" stroke="#16468A" strokeOpacity="0.26" strokeWidth="1" strokeDasharray="6 6" />
        <circle cx="200" cy="200" r="126" fill="none" stroke="#123A73" strokeOpacity="0.38" strokeWidth="1" />
        <circle cx="200" cy="200" r="88" fill="none" stroke="#0B2545" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="2 5" />

        {/* Degree Compass Tick Marks */}
        <g>
          {ticks.map((deg) => {
            const isMajor = deg % 30 === 0;
            const isMid = deg % 15 === 0;
            const r1 = isMajor ? 171 : isMid ? 176 : 179;
            const r2 = 184;
            const rad = (deg * Math.PI) / 180;
            const x1 = 200 + Math.cos(rad) * r1;
            const y1 = 200 + Math.sin(rad) * r1;
            const x2 = 200 + Math.cos(rad) * r2;
            const y2 = 200 + Math.sin(rad) * r2;
            return (
              <line
                key={deg}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={isMajor ? '#16468A' : '#123A73'}
                strokeOpacity={isMajor ? 0.88 : 0.4}
                strokeWidth={isMajor ? 1.8 : 1}
              />
            );
          })}
        </g>

        {/* Outer Rotating Luminous Navy Arcs */}
        <g className="hud-spin-slow" filter="url(#neonNavyFilter)">
          <circle
            cx="200"
            cy="200"
            r="150"
            fill="none"
            stroke="#16468A"
            strokeWidth="2.4"
            strokeDasharray="68 48 22 96 42 54"
            strokeOpacity="0.82"
          />
          <circle cx="350" cy="200" r="3.5" fill="#1D56A8" />
          <circle cx="50" cy="200" r="3" fill="#0B2545" />
        </g>

        {/* Inner Counter-Rotating Navy Segments */}
        <g className="hud-spin-reverse">
          <circle
            cx="200"
            cy="200"
            r="112"
            fill="none"
            stroke="#123A73"
            strokeWidth="2"
            strokeDasharray="40 30 14 70"
            strokeOpacity="0.72"
          />
          <circle
            cx="200"
            cy="200"
            r="136"
            fill="none"
            stroke="#0B2545"
            strokeWidth="1.5"
            strokeDasharray="12 18"
            strokeOpacity="0.58"
          />
        </g>

        {/* Sweeping Navy Scanner Cone */}
        <g className={scanning ? 'hud-spin-sweep' : 'hud-spin-slow'}>
          <path
            d="M 200 200 L 200 22 A 178 178 0 0 1 326 74 Z"
            fill="url(#radarSweepGrad)"
          />
          <line
            x1="200"
            y1="200"
            x2="200"
            y2="22"
            stroke="#16468A"
            strokeWidth="1.8"
            filter="url(#neonNavyFilter)"
          />
        </g>
      </svg>

      {children && (
        <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-auto">
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * Ivory White Canvas with Soft Drifting Navy Light Pools & Subtle Navy PCB Traces
 * providing translucent depth for all Navy Blue Liquid-Glass panels above.
 */
export function CircuitBackground({ animated = true }: { animated?: boolean }) {
  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#FAF8F2]">
      {/* Subtle warm ivory & navy top ambient gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 55% at 50% 0%, rgba(27, 77, 150, 0.1) 0%, rgba(250, 248, 242, 0.96) 72%)',
        }}
      />

      {/* Soft Drifting Navy Light Orbs for Liquid Glass Refraction */}
      <div
        className={`absolute -top-24 -left-24 w-[520px] h-[520px] rounded-full opacity-25 blur-[120px] ${
          animated ? 'liquid-orb-float' : ''
        }`}
        style={{ background: 'radial-gradient(circle, #2563B8 0%, #123A73 50%, transparent 74%)' }}
      />
      <div
        className={`absolute top-1/3 -right-28 w-[560px] h-[560px] rounded-full opacity-20 blur-[130px] ${
          animated ? 'liquid-orb-float-alt' : ''
        }`}
        style={{ background: 'radial-gradient(circle, #16468A 0%, #0B2545 52%, transparent 76%)' }}
      />
      <div
        className={`absolute -bottom-36 left-1/3 w-[520px] h-[400px] rounded-full opacity-20 blur-[120px] ${
          animated ? 'liquid-orb-float' : ''
        }`}
        style={{ background: 'radial-gradient(circle, #1D56A8 0%, #0B2545 48%, transparent 74%)' }}
      />

      {/* Fine navy technical grid on ivory */}
      <div className="absolute inset-0 hud-grid-bg opacity-80" />

      {/* Subtle Navy Circuit Pathways */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full opacity-45"
        aria-hidden="true"
      >
        <defs>
          <filter id="pcbGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g fill="none" stroke="#123A73" strokeOpacity="0.22" strokeWidth="1.2">
          <path d="M 0 120 H 130 L 175 165 H 310 L 345 130 H 460" />
          <path d="M 1440 110 H 1290 L 1235 165 H 1090 L 1050 125 H 960" />
          <path d="M 0 740 H 150 L 210 680 H 360 L 405 725 H 520" />
          <path d="M 1440 730 H 1275 L 1210 665 H 1060 L 1015 710 H 900" />
        </g>

        {animated && (
          <g fill="none" stroke="#1D56A8" strokeWidth="1.8" filter="url(#pcbGlow)">
            <path className="hud-circuit-flow" d="M 0 120 H 130 L 175 165 H 310 L 345 130 H 460" />
            <path className="hud-circuit-flow-slow" d="M 1440 110 H 1290 L 1235 165 H 1090 L 1050 125 H 960" />
            <path className="hud-circuit-flow-slow" d="M 0 740 H 150 L 210 680 H 360 L 405 725 H 520" />
            <path className="hud-circuit-flow" d="M 1440 730 H 1275 L 1210 665 H 1060 L 1015 710 H 900" />
          </g>
        )}

        <g fill="#FAF8F2" stroke="#16468A" strokeWidth="1.5">
          {[
            [460, 130],
            [960, 125],
            [520, 725],
            [900, 710],
          ].map(([cx, cy], idx) => (
            <g key={idx}>
              <circle cx={cx} cy={cy} r="4" />
              <circle cx={cx} cy={cy} r="1.6" fill="#16468A" stroke="none" />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

/**
 * Luminous Liquid Navy Section Divider on Ivory
 */
export function HudDivider({ className = '' }: { className?: string }) {
  return (
    <div className={`w-full flex items-center gap-4 select-none ${className}`} aria-hidden="true">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#16468A]/35 to-[#16468A]/65" />
      <div className="w-2.5 h-2.5 rounded-full bg-[#16468A] border border-white shadow-[0_0_10px_rgba(22,70,138,0.55)]" />
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#16468A]/35 to-[#16468A]/65" />
    </div>
  );
}

/**
 * 3D Liquid Glass Tilt Card with soft navy cursor refraction.
 */
export function Card3D({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);

  const x = useSpring(0, { damping: 24, stiffness: 140 });
  const y = useSpring(0, { damping: 24, stiffness: 140 });

  const rotateX = useTransform(y, [-0.5, 0.5], [5, -5]);
  const rotateY = useTransform(x, [-0.5, 0.5], [-5, 5]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    x.set((e.clientX - rect.left) / rect.width - 0.5);
    y.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
    setIsHovered(false);
  };

  const background = useTransform(
    [x, y],
    ([latestX, latestY]: number[]) =>
      `radial-gradient(380px circle at ${(latestX + 0.5) * 100}% ${
        (latestY + 0.5) * 100
      }%, rgba(22, 70, 138, 0.12), transparent 68%)`
  );

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={handleMouseLeave}
      style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
      className={`relative rounded-3xl ${className}`}
    >
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 rounded-3xl pointer-events-none z-20 transition-opacity duration-200"
        style={{ background, opacity: isHovered ? 1 : 0 }}
      />
      {children}
    </motion.div>
  );
}

/**
 * Navy Blue Biometric Targeting Reticle Overlay for image previews.
 */
export function FacialOverlay({ className = '' }: { className?: string }) {
  return (
    <div className={`absolute inset-0 pointer-events-none ${className}`} aria-hidden="true">
      <svg viewBox="0 0 200 200" className="w-full h-full">
        <g stroke="#2B6BC4" strokeWidth="2" fill="none" strokeLinecap="round">
          <path d="M 18 42 V 22 Q 18 18 22 18 H 42" />
          <path d="M 158 18 H 178 Q 182 18 182 22 V 42" />
          <path d="M 18 158 V 178 Q 18 182 22 182 H 42" />
          <path d="M 158 182 H 178 Q 182 182 182 178 V 158" />
        </g>
        <circle
          cx="100"
          cy="100"
          r="54"
          fill="none"
          stroke="#2B6BC4"
          strokeWidth="1"
          strokeDasharray="6 6"
          strokeOpacity="0.72"
        />
        <g stroke="#2B6BC4" strokeWidth="0.8" strokeOpacity="0.65">
          <line x1="100" y1="32" x2="100" y2="54" />
          <line x1="100" y1="146" x2="100" y2="168" />
          <line x1="32" y1="100" x2="54" y2="100" />
          <line x1="146" y1="100" x2="168" y2="100" />
        </g>
        <g fill="#7FB3FF">
          <circle cx="76" cy="84" r="2.2" />
          <circle cx="124" cy="84" r="2.2" />
          <circle cx="100" cy="102" r="2.2" />
          <circle cx="86" cy="128" r="2" />
          <circle cx="114" cy="128" r="2" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Lightweight, non-intrusive luminous navy pointer halo ring.
 */
export function HudCursorReticle({ enabled = true }: { enabled?: boolean }) {
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;

    let mouseX = -100;
    let mouseY = -100;
    let curX = -100;
    let curY = -100;
    let frameId = 0;

    const handleMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
    };

    const tick = () => {
      curX += (mouseX - curX) * 0.22;
      curY += (mouseY - curY) * 0.22;
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${curX - 16}px, ${curY - 16}px, 0)`;
      }
      frameId = requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    frameId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('mousemove', handleMove);
      cancelAnimationFrame(frameId);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div
      ref={ringRef}
      aria-hidden="true"
      className="fixed top-0 left-0 w-8 h-8 rounded-full border border-[#16468A]/50 shadow-[0_0_14px_rgba(22,70,138,0.3)] pointer-events-none z-[9999] hidden lg:block"
      style={{ transform: 'translate3d(-100px, -100px, 0)' }}
    />
  );
}
