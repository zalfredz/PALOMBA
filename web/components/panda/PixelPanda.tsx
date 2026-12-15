"use client";

import { useEffect, useRef } from "react";
import { drawPixelPanda, PandaBrain, type PandaAction } from "./engine";

export interface PixelPandaProps {
  /** Current one-shot or persistent action to trigger. */
  action?: PandaAction;
  /** Increment to re-trigger the same one-shot action (e.g. clicking repeatedly). */
  actionNonce?: number;
  /** Persistent mood when idle ("focus" while typing, "confused" on empty/error, or walking). */
  persistent?: "none" | "focus" | "confused" | "walkLeft" | "walkRight";
  /** Allow autonomous idle behaviors (stroll/hop/trophy/wave). */
  autoIdle?: boolean;
  /** Track mouse pointer gaze across the window. */
  trackPointer?: boolean;
  /** Canvas CSS width in px. */
  width?: number;
  /** Canvas CSS height in px. */
  height?: number;
  /** Virtual pixel cell size in CSS px. */
  cellSize?: number;
  /** Tighter vertical ground margin for mini companion. */
  compact?: boolean;
  className?: string;
}

export function PixelPanda({
  action = "idle",
  actionNonce = 0,
  persistent = "none",
  autoIdle = true,
  trackPointer = true,
  width = 160,
  height = 104,
  cellSize = 5,
  compact = false,
  className = "",
}: PixelPandaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const brainRef = useRef<PandaBrain | null>(null);
  const autoIdleRef = useRef(autoIdle);

  useEffect(() => {
    autoIdleRef.current = autoIdle;
  }, [autoIdle]);

  // Trigger one-shot action changes
  useEffect(() => {
    if (!brainRef.current) return;
    if (action !== "idle") {
      brainRef.current.trigger(action, performance.now());
    }
  }, [action, actionNonce]);

  // Sync persistent state
  useEffect(() => {
    if (!brainRef.current) return;
    brainRef.current.setPersistent(persistent, performance.now());
  }, [persistent]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const brain = brainRef.current ?? new PandaBrain();
    brainRef.current = brain;
    brain.setPersistent(persistent, performance.now());
    if (action !== "idle") brain.trigger(action, performance.now());

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = mq.matches;
    let visible = true;
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const renderFrame = (now: number) => {
      const pose = brain.sample(now, autoIdleRef.current && !reduced);
      drawPixelPanda(ctx, width, height, pose, now, cellSize, compact);
    };

    const tick = (now: number) => {
      rafId = 0;
      if (reduced || !visible || document.hidden) return;
      renderFrame(now);
      rafId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (reduced) {
        renderFrame(performance.now());
        return;
      }
      if (!rafId && visible && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVisibility = () => (document.hidden ? stop() : start());
    const onMotionChange = () => {
      reduced = mq.matches;
      if (reduced) {
        stop();
        renderFrame(performance.now());
      } else {
        start();
      }
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) start();
        else stop();
      },
      { rootMargin: "80px" },
    );
    io.observe(canvas);

    const onPointerMove = (e: PointerEvent) => {
      if (!trackPointer || reduced || !visible) return;
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      brain.setPointer((e.clientX - cx) / 260, (e.clientY - cy) / 220, true);
    };
    const onPointerLeave = () => brain.setPointer(0, 0, false);

    document.addEventListener("visibilitychange", onVisibility);
    mq.addEventListener("change", onMotionChange);
    if (trackPointer) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerleave", onPointerLeave);
    }

    start();

    return () => {
      stop();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      mq.removeEventListener("change", onMotionChange);
      if (trackPointer) {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerleave", onPointerLeave);
      }
    };
    // Initial mount setup for dimensions & reduced-motion loop; reactive props are handled in effects above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, cellSize, compact, trackPointer]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height, imageRendering: "pixelated" }}
      aria-hidden="true"
      className={`pointer-events-none block select-none ${className}`}
    />
  );
}
