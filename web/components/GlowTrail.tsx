"use client";

import { useEffect, useRef } from "react";

interface Point {
  x: number;
  y: number;
}

/** Build a smooth Catmull-Rom cubic Bezier SVG path through trail points. */
function buildSmoothPath(pts: Point[]): string {
  if (pts.length < 3) return "";
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

/** Dynamic glowing comet-trail pointer inspired by bemftui2026.com:
 *  follows the cursor with smooth inertia & scroll kick, and gently drifts organically when idle.
 *  Runs only on fine-pointer devices (mouse/trackpad) and respects prefers-reduced-motion. */
export function GlowTrail() {
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const gradRef = useRef<SVGLinearGradientElement>(null);
  const orbRef = useRef<SVGCircleElement>(null);
  const haloRef = useRef<SVGCircleElement>(null);

  useEffect(() => {
    const finePointer = window.matchMedia("(pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const shouldRun = () => finePointer.matches && !reducedMotion.matches;

    let rafId = 0;
    let active = false;
    let hasMoved = false;

    const getScrollY = () => window.scrollY || document.documentElement.scrollTop || 0;

    // Physics state
    const target = { x: window.innerWidth * 0.65, y: window.innerHeight * 0.35 };
    const mouseLag = { x: target.x, y: target.y };
    const pos = { x: target.x, y: target.y };
    let lastScroll = getScrollY();
    let scrollVel = 0;
    let scrollOffset = 0;
    let lastMoveSec = performance.now() * 0.001;
    let idleBlend = 1;
    const trail: Point[] = [];

    // Organic wander phase seeds
    const seed = {
      x1: Math.random() * 100,
      x2: Math.random() * 100,
      y1: Math.random() * 100,
      y2: Math.random() * 100,
      ax: Math.random() * 100,
      ay: Math.random() * 100,
    };

    const TRAIL_LENGTH = 20;
    const MOUSE_INFLUENCE = 0.88;
    const LAG_FACTOR = 0.16;
    const FOLLOW_EASE = 0.18;
    const IDLE_DELAY = 1.4;
    const WANDER_SPEED = 1.15;

    const setVisible = (show: boolean) => {
      if (svgRef.current) svgRef.current.style.opacity = show ? "1" : "0";
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      target.x = e.clientX;
      target.y = e.clientY;
      lastMoveSec = performance.now() * 0.001;
      if (!hasMoved) {
        hasMoved = true;
        mouseLag.x = e.clientX;
        mouseLag.y = e.clientY;
        pos.x = e.clientX;
        pos.y = e.clientY;
        trail.length = 0;
        setVisible(true);
      }
    };

    const onPointerLeave = () => {
      // Let it gently drift away into idle mode when cursor exits window
      lastMoveSec = 0;
    };

    const tick = () => {
      rafId = 0;
      if (!active || document.hidden) return;

      const t = performance.now() * 0.001;

      // Smoothly chase pointer
      mouseLag.x += (target.x - mouseLag.x) * LAG_FACTOR;
      mouseLag.y += (target.y - mouseLag.y) * LAG_FACTOR;

      // Scroll inertia kick
      const curScroll = getScrollY();
      const dy = curScroll - lastScroll;
      lastScroll = curScroll;
      scrollVel += -dy * 0.25;
      scrollVel *= 0.72;
      scrollOffset += scrollVel;
      scrollOffset += (0 - scrollOffset) * 0.06;

      // Smooth blend between active cursor tracking and organic idle drift
      const isIdle = t - lastMoveSec > IDLE_DELAY ? 1 : 0;
      idleBlend += (isIdle - idleBlend) * 0.015;

      const rangeMul = 0.14 + 0.52 * idleBlend;
      const wx = Math.sin(t * WANDER_SPEED * 0.55 + seed.x1) * 0.6 + Math.sin(t * WANDER_SPEED * 1.35 + seed.x2) * 0.4;
      const wy = Math.sin(t * WANDER_SPEED * 0.48 + seed.y1) * 0.6 + Math.sin(t * WANDER_SPEED * 1.2 + seed.y2) * 0.4;
      const ampX = 0.5 + Math.sin(t * 0.12 + seed.ax) * 0.5;
      const ampY = 0.5 + Math.sin(t * 0.09 + seed.ay) * 0.5;

      const wanderX = Math.min(window.innerWidth * 0.16, 180) * rangeMul * (0.45 + ampX);
      const wanderY = Math.min(window.innerHeight * 0.14, 140) * rangeMul * (0.45 + ampY);

      const anchorX = mouseLag.x * MOUSE_INFLUENCE + (window.innerWidth / 2) * (1 - MOUSE_INFLUENCE) * idleBlend + mouseLag.x * (1 - MOUSE_INFLUENCE) * (1 - idleBlend);
      const anchorY = mouseLag.y * MOUSE_INFLUENCE + (window.innerHeight / 2) * (1 - MOUSE_INFLUENCE) * idleBlend + mouseLag.y * (1 - MOUSE_INFLUENCE) * (1 - idleBlend);

      const desiredX = anchorX + wx * wanderX;
      const desiredY = anchorY + wy * wanderY + scrollOffset;

      pos.x += (desiredX - pos.x) * FOLLOW_EASE;
      pos.y += (desiredY - pos.y) * FOLLOW_EASE;

      if (Math.abs(scrollVel) > 28) {
        trail.length = 0;
      } else {
        trail.push({ x: pos.x, y: pos.y });
        if (trail.length > TRAIL_LENGTH) trail.shift();
      }

      if (pathRef.current) {
        pathRef.current.setAttribute("d", buildSmoothPath(trail));
      }

      if (gradRef.current && trail.length > 1) {
        const first = trail[0];
        const last = trail[trail.length - 1];
        gradRef.current.setAttribute("x1", first.x.toFixed(1));
        gradRef.current.setAttribute("y1", first.y.toFixed(1));
        gradRef.current.setAttribute("x2", last.x.toFixed(1));
        gradRef.current.setAttribute("y2", last.y.toFixed(1));
      }

      const pulse = 0.72 + Math.sin(t * 5.2) * 0.22;
      if (orbRef.current) {
        orbRef.current.setAttribute("cx", pos.x.toFixed(1));
        orbRef.current.setAttribute("cy", pos.y.toFixed(1));
        orbRef.current.style.opacity = pulse.toFixed(3);
      }
      if (haloRef.current) {
        haloRef.current.setAttribute("cx", pos.x.toFixed(1));
        haloRef.current.setAttribute("cy", pos.y.toFixed(1));
        haloRef.current.style.opacity = (pulse * 0.34).toFixed(3);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (!shouldRun()) {
        stop();
        setVisible(false);
        return;
      }
      if (active) return;
      active = true;
      if (hasMoved) setVisible(true);
      rafId = window.requestAnimationFrame(tick);
    };

    const stop = () => {
      active = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };

    const onMediaChange = () => {
      if (shouldRun()) start();
      else {
        stop();
        setVisible(false);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibility);
    finePointer.addEventListener("change", onMediaChange);
    reducedMotion.addEventListener("change", onMediaChange);

    start();

    return () => {
      stop();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      finePointer.removeEventListener("change", onMediaChange);
      reducedMotion.removeEventListener("change", onMediaChange);
    };
  }, []);

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-screen w-screen opacity-0 transition-opacity duration-500"
    >
      <defs>
        <linearGradient ref={gradRef} id="palomba-trail-grad" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" stopOpacity="0" />
          <stop offset="55%" stopColor="#60A5FA" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#FB7185" stopOpacity="0.95" />
        </linearGradient>
        <filter id="palomba-trail-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="4.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <path
        ref={pathRef}
        fill="none"
        stroke="url(#palomba-trail-grad)"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#palomba-trail-glow)"
      />
      <circle ref={haloRef} r={14} fill="#60A5FA" filter="url(#palomba-trail-glow)" />
      <circle ref={orbRef} r={5.5} fill="#F8FAFC" filter="url(#palomba-trail-glow)" />
    </svg>
  );
}
