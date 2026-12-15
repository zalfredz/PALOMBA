"use client";

import { useEffect, useRef } from "react";

export interface ArenaTransitionProps {
  /** Monotonic counter: bump whenever triggering a diagonal Pacil sweep transition. */
  triggerKey: number;
  /** Callback fired right when the diagonal slash covers the viewport. */
  onMidpoint: () => void;
}

/** Smooth diagonal Pacil blue-red sweep transition (~640ms).
 *  Bypasses animation cleanly under prefers-reduced-motion. */
export function ArenaTransition({ triggerKey, onMidpoint }: ArenaTransitionProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const midpointRef = useRef(onMidpoint);
  const lastHandledRef = useRef(0);

  useEffect(() => {
    midpointRef.current = onMidpoint;
  }, [onMidpoint]);

  useEffect(() => {
    if (triggerKey === 0 || triggerKey === lastHandledRef.current) return;
    lastHandledRef.current = triggerKey;

    const el = layerRef.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!el || reduced) {
      midpointRef.current();
      return;
    }

    el.style.display = "block";
    const anim = el.animate(
      [
        { transform: "translateX(-115%) skewX(-12deg)" },
        { transform: "translateX(0%) skewX(-12deg)", offset: 0.42 },
        { transform: "translateX(0%) skewX(-12deg)", offset: 0.58 },
        { transform: "translateX(115%) skewX(-12deg)" },
      ],
      { duration: 640, easing: "cubic-bezier(0.76, 0, 0.24, 1)", fill: "both" },
    );

    const midTimer = window.setTimeout(() => {
      midpointRef.current();
    }, 310);

    anim.finished
      .then(() => {
        el.style.display = "none";
      })
      .catch(() => {
        el.style.display = "none";
      });

    return () => {
      window.clearTimeout(midTimer);
      anim.cancel();
      el.style.display = "none";
    };
  }, [triggerKey]);

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      className="arena-slash pointer-events-none fixed inset-y-0 -inset-x-[15%] z-50 hidden"
    />
  );
}
