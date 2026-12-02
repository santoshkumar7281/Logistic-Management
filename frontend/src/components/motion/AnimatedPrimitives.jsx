import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

/**
 * Smooth route transition container preventing white flashes and
 * giving Login, Register, Landing, and Portal transitions cinematic depth.
 */
export function PageTransitionWrapper({ children, className = '' }) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={`min-h-screen ${className}`}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.994 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className={`min-h-screen ${className}`}
    >
      {children}
    </motion.div>
  );
}

/**
 * Interactive mouse-tracked 3D tilt card with cyan specular glow.
 * Respects `prefers-reduced-motion` and touch devices cleanly.
 */
export function Tilt3DCard({
  children,
  className = '',
  maxTilt = 7,
  glowColor = 'rgba(56, 189, 248, 0.16)',
}) {
  const cardRef = useRef(null);
  const reduceMotion = useReducedMotion();
  const [transformStyle, setTransformStyle] = useState(
    'perspective(1000px) rotateX(0deg) rotateY(0deg) translateZ(0px)'
  );
  const [spot, setSpot] = useState({ x: 50, y: 50, active: false });

  const handleMouseMove = (e) => {
    if (reduceMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const rotY = (relX - 0.5) * (maxTilt * 2);
    const rotX = (0.5 - relY) * (maxTilt * 2);

    setTransformStyle(
      `perspective(1000px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-4px) scale3d(1.015, 1.015, 1.015)`
    );
    setSpot({ x: relX * 100, y: relY * 100, active: true });
  };

  const handleMouseLeave = () => {
    setTransformStyle('perspective(1000px) rotateX(0deg) rotateY(0deg) translateZ(0px)');
    setSpot((prev) => ({ ...prev, active: false }));
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: reduceMotion ? undefined : transformStyle,
        transition: spot.active ? 'transform 90ms ease-out' : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className={`lt-tilt-card relative overflow-hidden ${className}`}
    >
      {!reduceMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: spot.active ? 1 : 0,
            background: `radial-gradient(280px circle at ${spot.x}% ${spot.y}%, ${glowColor}, transparent 72%)`,
          }}
        />
      )}
      {children}
    </div>
  );
}

/**
 * Scroll-triggered counter that animates smoothly from 0 -> numeric target when visible.
 * Falls back immediately to final formatted value in reduced-motion or non-observer environments (e.g., jsdom).
 */
export function AnimatedCounter({
  value,
  suffix = '',
  prefix = '',
  decimals = 0,
  durationMs = 1100,
}) {
  const targetNum = Number(value);
  const validNumber = Number.isFinite(targetNum);
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(validNumber ? targetNum : value);
  const elRef = useRef(null);
  const animatedOnceRef = useRef(false);

  useEffect(() => {
    if (!validNumber) {
      setDisplay(value);
      return undefined;
    }
    if (reduceMotion || typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      setDisplay(targetNum);
      return undefined;
    }

    const node = elRef.current;
    if (!node) return undefined;

    let rafId;
    const runCountUp = () => {
      if (animatedOnceRef.current) return;
      animatedOnceRef.current = true;
      const startTime = performance.now();

      const step = (now) => {
        const progress = Math.min((now - startTime) / durationMs, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = targetNum * eased;
        setDisplay(current);
        if (progress < 1) {
          rafId = requestAnimationFrame(step);
        } else {
          setDisplay(targetNum);
        }
      };
      rafId = requestAnimationFrame(step);
    };

    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          runCountUp();
          obs.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    obs.observe(node);

    return () => {
      obs.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [value, targetNum, validNumber, reduceMotion, durationMs]);

  const formatted = validNumber
    ? Number(display).toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
    : value;

  return (
    <span ref={elRef}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * Subtle view transition wrapper for nested dashboard routes.
 */
export function DashboardViewMotion({ children, routeKey, className = '' }) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
