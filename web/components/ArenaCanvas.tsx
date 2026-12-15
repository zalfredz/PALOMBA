"use client";

import { useEffect, useRef } from "react";

// 4x4 ordered Bayer dithering matrix normalized to [0..1)
const BAYER4 = [
  0 / 16, 8 / 16, 2 / 16, 10 / 16,
  12 / 16, 4 / 16, 14 / 16, 6 / 16,
  3 / 16, 11 / 16, 1 / 16, 9 / 16,
  15 / 16, 7 / 16, 13 / 16, 5 / 16,
];

function bayer(x: number, y: number): number {
  return BAYER4[((y & 3) << 2) | (x & 3)];
}

function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number): number {
  return smoothNoise(x, y) * 0.65 + smoothNoise(x * 2.1, y * 2.1) * 0.35;
}

type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

const DEEP_BLUE: RGB = [26, 54, 148];
const PACIL_BLUE: RGB = [59, 130, 246];
const CYAN_HI: RGB = [125, 211, 252];
const PACIL_RED: RGB = [225, 29, 72];
const ROSE_HI: RGB = [251, 113, 133];
const WHITE_HI: RGB = [248, 250, 252];

const SPECKS = Array.from({ length: 48 }, (_, i) => ({
  x: hash(i, 1),
  y: hash(i, 2),
  speed: 0.45 + hash(i, 3) * 1.15,
  phase: hash(i, 4) * Math.PI * 2,
  color: i % 3 === 0 ? ROSE_HI : i % 3 === 1 ? CYAN_HI : WHITE_HI,
}));

const CELL = 6;

/** Centered Pacil Blue-Red Bayer-dithered orbital halo canvas.
 *  Pauses off-screen & when hidden; renders 1 static frame under prefers-reduced-motion. */
export function ArenaCanvas({ className = "" }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = mq.matches;
    let visible = true;
    let timerId = 0;
    let w = 0;
    let h = 0;
    let pointer: { x: number; y: number } | null = null;

    const size = () => {
      w = Math.max(1, Math.ceil(host.clientWidth / CELL));
      h = Math.max(1, Math.ceil(host.clientHeight / CELL));
      canvas.width = w;
      canvas.height = h;
    };

    const draw = (sec: number) => {
      if (!w || !h) return;
      const img = ctx.createImageData(w, h);
      const data = img.data;
      const put = (x: number, y: number, col: RGB, alpha: number) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const idx = (y * w + x) * 4;
        data[idx] = col[0] | 0;
        data[idx + 1] = col[1] | 0;
        data[idx + 2] = col[2] | 0;
        data[idx + 3] = alpha | 0;
      };

      const isWide = w > h * 1.15;
      // Centered blue-red orbital halo framing the hero cleanly
      const cx = w * 0.5;
      const cy = h * (isWide ? 0.54 : 0.44);
      const rad = isWide ? Math.min(w * 0.34, h * 0.68) : Math.min(w * 0.46, h * 0.42);

      const rect = host.getBoundingClientRect();
      const px = pointer ? (pointer.x - rect.left) / CELL : -99;
      const py = pointer ? (pointer.y - rect.top) / CELL : -99;

      for (let y = 0; y < h; y++) {
        const bottomFade = Math.max(0, (y / h - 0.6) / 0.4);
        for (let x = 0; x < w; x++) {
          const dx = x + 0.5 - cx;
          const dy = y + 0.5 - cy;
          const d = Math.hypot(dx, dy) / rad;
          const threshold = bayer(x, y);

          // Split Pacil Blue (left) -> Pacil Red (right) with gentle breathing shift
          const sideMix = Math.max(0, Math.min(1, 0.5 + (dx / (rad * 1.35)) * 0.65 + Math.sin(sec * 0.35) * 0.08));
          const ringColor = mix(PACIL_BLUE, PACIL_RED, sideMix);

          let intensity = 0;
          let color: RGB = ringColor;
          let alpha = 115;

          if (d > 0.955 && d < 1.035) {
            // Luminous orbital rim
            const shimmer = 0.64 + 0.24 * Math.sin(Math.atan2(dy, dx) * 5 + sec * 1.3);
            intensity = shimmer;
            color = d > 1.0 ? (dx < 0 ? CYAN_HI : ROSE_HI) : mix(CYAN_HI, ROSE_HI, sideMix);
            alpha = 205;
          } else if (d <= 0.955) {
            // Stepped glass interior glow
            intensity = Math.round(0.48 * Math.pow(d, 3.2) * 8) / 8;
            color = mix(DEEP_BLUE, ringColor, d);
            alpha = 100;
          } else {
            // Soft outer halo + subtle bottom mist
            const outer = Math.max(0, 0.28 - (d - 1.035) * 0.62);
            const mist = bottomFade > 0 ? bottomFade * 0.55 * fbm(x / 18 + sec * 0.05, y / 10) : 0;
            intensity = Math.max(outer, mist);
            color = mist > outer ? mix(DEEP_BLUE, PACIL_RED, 0.35 + 0.25 * Math.sin(x * 0.05)) : ringColor;
            alpha = 95;
          }

          if (px > -50) {
            const cDist = 1 - Math.hypot(x - px, y - py) / 10;
            if (cDist > 0) {
              intensity += cDist * cDist * 0.55;
              color = mix(color, WHITE_HI, cDist * 0.55);
              alpha = Math.max(alpha, 165);
            }
          }

          if (intensity > threshold) {
            put(x, y, color, alpha);
          }
        }
      }

      // Floating pixel specks
      for (const s of SPECKS) {
        const pulse = Math.sin(sec * 2.1 + s.phase);
        if (pulse < -0.15) continue;
        const sx = Math.round(s.x * w + Math.sin(sec * 0.35 + s.phase) * 1.8);
        const sy = Math.round((((s.y * h - sec * s.speed) % h) + h) % h);
        put(sx, sy, s.color, 95 + Math.round(pulse * 80));
      }

      ctx.putImageData(img, 0, 0);
      canvas.classList.add("opacity-100");
    };

    const start = () => {
      if (reduced) {
        draw(0);
        return;
      }
      if (!timerId && visible && !document.hidden) {
        draw(performance.now() / 1000);
        timerId = window.setInterval(() => {
          if (!document.hidden && visible) draw(performance.now() / 1000);
        }, 105);
      }
    };

    const stop = () => {
      if (timerId) {
        window.clearInterval(timerId);
        timerId = 0;
      }
    };

    let resizeTimeout = 0;
    const ro = new ResizeObserver(() => {
      window.clearTimeout(resizeTimeout);
      resizeTimeout = window.setTimeout(() => {
        size();
        draw(performance.now() / 1000);
      }, 100);
    });
    ro.observe(host);

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) start();
        else stop();
      },
      { rootMargin: "100px" },
    );
    io.observe(host);

    const onVisibility = () => (document.hidden ? stop() : start());
    const onMotion = () => {
      reduced = mq.matches;
      if (reduced) {
        stop();
        draw(0);
      } else {
        start();
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointer = { x: e.clientX, y: e.clientY };
    };
    const onPointerLeave = () => {
      pointer = null;
    };

    size();
    start();

    document.addEventListener("visibilitychange", onVisibility);
    mq.addEventListener("change", onMotion);
    host.addEventListener("pointermove", onPointerMove, { passive: true });
    host.addEventListener("pointerleave", onPointerLeave);

    return () => {
      stop();
      window.clearTimeout(resizeTimeout);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      mq.removeEventListener("change", onMotion);
      host.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  return (
    <div ref={hostRef} aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      <canvas
        ref={canvasRef}
        className="h-full w-full opacity-0 transition-opacity duration-700 [mask-image:linear-gradient(to_bottom,#000_0%,#000_78%,transparent_100%)]"
        style={{ imageRendering: "pixelated" }}
      />
    </div>
  );
}
