"use client";

import { useEffect, useRef, useState } from "react";
import type { PandaAction } from "./panda/engine";
import { PixelPanda } from "./panda/PixelPanda";

type IdleActivity = "code" | "coffee" | "dance" | "nap" | "stretch" | "trophy" | "hop" | "wave";

const ACTIVITY_DURATION: Record<IdleActivity, number> = {
  code: 4300,
  coffee: 3700,
  dance: 3500,
  nap: 4500,
  stretch: 3100,
  trophy: 2400,
  hop: 1350,
  wave: 1800,
};

const ACTIVITY_POOL: IdleActivity[] = ["code", "coffee", "dance", "nap", "stretch", "trophy", "hop", "wave"];

const CHEER_MESSAGES = [
  "Semangat lomba!",
  "AYO LOMBA!!",
  "GAS LAPERR!!",
  "Cek yang gratis!",
  "Jangan wacana!",
  "Sikat pialanya!",
];

const CONTEXT_REACTIONS: Partial<Record<IdleActivity, [string, PandaAction]>> = {
  nap: ["Eh ketiduran! Gas!", "hop"],
  code: ["No bug, gas daftar!", "trophy"],
  coffee: ["Ngopi biar fokus!", "cheer"],
  dance: ["Vibe juara nih!!", "cheer"],
  stretch: ["Siap tempur lagi!", "hop"],
};

/** Truly organic, unpredictable free-roaming Pixel-Panda along the bottom edge in Results view.
 *  Randomizes walk distance (tiny shuffles to long dashes), variable stroll speeds, occasional
 *  mid-walk stops/turns, and random activity chaining (coding, coffee, napping, dancing, etc.). */
export function PandaCompanion() {
  const [action, setAction] = useState<PandaAction>("wave");
  const [nonce, setNonce] = useState(0);
  const [walkDir, setWalkDir] = useState<"none" | "walkLeft" | "walkRight">("none");
  const [message, setMessage] = useState<string | null>(null);
  const [alignLeft, setAlignLeft] = useState(false);

  const wrapRef = useRef<HTMLDivElement>(null);
  const posXRef = useRef(0);
  const currentActivityRef = useRef<IdleActivity | null>(null);
  const lastActivityRef = useRef<IdleActivity | null>(null);
  const tapRef = useRef(0);
  const recentTapsRef = useRef<number[]>([]);
  const msgTimerRef = useRef(0);
  const pauseUntilRef = useRef(0);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) return;

    let x = 0; // px offset from right anchor (-maxRange .. 0)
    let targetX = -80;
    let speed = 52;
    let state: "pause" | "walk" | "activity" = "pause";
    let stateUntil = performance.now() + 900 + Math.random() * 1200;
    let midWalkDecisionAt = Infinity;
    let lastNow = performance.now();
    let rafId = 0;

    const getMaxRange = () => Math.max(80, window.innerWidth - 116);
    const clampX = (v: number) => Math.max(-getMaxRange(), Math.min(0, v));

    /** Pick an organic random destination: sometimes a tiny shuffle, sometimes medium, sometimes a far dash. */
    const pickOrganicTarget = (cur: number): { dest: number; spd: number } => {
      const range = getMaxRange();
      const roll = Math.random();
      const dir = cur <= -range + 24 ? 1 : cur >= -24 ? -1 : Math.random() < 0.5 ? -1 : 1;

      let dist: number;
      let spd: number;
      if (roll < 0.35) {
        // Short playful shuffle (28..95px)
        dist = 28 + Math.random() * 67;
        spd = 32 + Math.random() * 20;
      } else if (roll < 0.78) {
        // Medium casual wander (95..290px)
        dist = 95 + Math.random() * Math.min(195, range * 0.45);
        spd = 48 + Math.random() * 24;
      } else {
        // Spontaneous sprint across a wider stretch
        dist = 220 + Math.random() * Math.max(120, range * 0.65);
        spd = 72 + Math.random() * 32;
      }

      let dest = clampX(cur + dir * dist);
      // If we hit a wall too close to cur, flip direction
      if (Math.abs(dest - cur) < 24) {
        dest = clampX(cur - dir * dist);
      }
      return { dest: Math.round(dest), spd };
    };

    const pickRandomActivity = (): IdleActivity => {
      const choices = ACTIVITY_POOL.filter((a) => a !== lastActivityRef.current);
      const picked = choices[Math.floor(Math.random() * choices.length)];
      lastActivityRef.current = picked;
      return picked;
    };

    const startActivity = (now: number) => {
      const act = pickRandomActivity();
      currentActivityRef.current = act;
      state = "activity";
      stateUntil = now + ACTIVITY_DURATION[act] + 250 + Math.random() * 450;
      setWalkDir("none");
      setAction(act);
      setNonce((n) => n + 1);
    };

    const startWalk = (now: number) => {
      const { dest, spd } = pickOrganicTarget(x);
      targetX = dest;
      speed = spd;
      state = "walk";
      currentActivityRef.current = null;
      // 25% chance to spontaneously stop or change mind mid-walk
      midWalkDecisionAt = Math.random() < 0.25 ? now + 900 + Math.random() * 1400 : Infinity;
      setWalkDir(targetX < x ? "walkLeft" : "walkRight");
    };

    const applyTransform = (px: number) => {
      posXRef.current = px;
      if (wrapRef.current) {
        wrapRef.current.style.transform = `translate3d(${px.toFixed(1)}px, 0, 0)`;
      }
    };

    const onResize = () => {
      const clamped = clampX(x);
      if (clamped !== x) {
        x = clamped;
        applyTransform(x);
      }
      targetX = clampX(targetX);
    };

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (document.hidden) {
        lastNow = now;
        return;
      }

      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;

      if (now < pauseUntilRef.current) {
        setWalkDir((cur) => (cur === "none" ? cur : "none"));
        return;
      }

      if (state === "pause") {
        if (now >= stateUntil) {
          const r = Math.random();
          if (r < 0.62) {
            startWalk(now);
          } else {
            startActivity(now);
          }
        }
      } else if (state === "walk") {
        // Spontaneous mid-walk mind change (stop to do an activity, or turn around!)
        if (now >= midWalkDecisionAt) {
          midWalkDecisionAt = Infinity;
          if (Math.random() < 0.55) {
            startActivity(now);
            return;
          }
          startWalk(now);
          return;
        }

        const diff = targetX - x;
        if (Math.abs(diff) <= speed * dt + 1) {
          x = targetX;
          applyTransform(x);
          setWalkDir("none");
          // Randomly either do an activity immediately (65%), pause briefly (25%), or immediately wander elsewhere (10%)
          const nextRoll = Math.random();
          if (nextRoll < 0.65) {
            startActivity(now);
          } else if (nextRoll < 0.9) {
            state = "pause";
            stateUntil = now + 700 + Math.random() * 1900;
          } else {
            startWalk(now);
          }
        } else {
          x += Math.sign(diff) * speed * dt;
          applyTransform(x);
        }
      } else {
        if (now >= stateUntil) {
          currentActivityRef.current = null;
          // 25% chance to chain another random activity back-to-back, else brief pause / walk
          const r = Math.random();
          if (r < 0.25) {
            startActivity(now);
          } else if (r < 0.65) {
            startWalk(now);
          } else {
            state = "pause";
            stateUntil = now + 600 + Math.random() * 1600;
          }
        }
      }
    };

    window.addEventListener("resize", onResize, { passive: true });
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("resize", onResize);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    return () => window.clearTimeout(msgTimerRef.current);
  }, []);

  const handleTap = () => {
    const now = performance.now();
    const screenX = window.innerWidth - 56 + posXRef.current;
    setAlignLeft(screenX < 210);

    const recent = [...recentTapsRef.current.filter((t) => now - t < 1400), now];
    recentTapsRef.current = recent;

    let msg: string;
    let nextAction: PandaAction;

    if (recent.length >= 3) {
      recentTapsRef.current = [];
      msg = "WOOHOO JUARA 1!!";
      nextAction = "dance";
    } else {
      const activeAct = currentActivityRef.current;
      const contextual = activeAct ? CONTEXT_REACTIONS[activeAct] : undefined;
      if (contextual && tapRef.current > 0) {
        [msg, nextAction] = contextual;
      } else {
        const idx = tapRef.current;
        msg = CHEER_MESSAGES[idx % CHEER_MESSAGES.length];
        nextAction = idx % 2 === 0 ? "cheer" : "trophy";
      }
      tapRef.current++;
    }

    currentActivityRef.current = null;
    pauseUntilRef.current = now + 2800;
    setWalkDir("none");
    setAction(nextAction);
    setNonce((n) => n + 1);
    setMessage(msg);
    window.clearTimeout(msgTimerRef.current);
    msgTimerRef.current = window.setTimeout(() => setMessage(null), 2600);
  };

  return (
    <div
      ref={wrapRef}
      className={`pointer-events-none fixed right-4 bottom-2 z-30 flex flex-col gap-1 will-change-transform sm:right-6 sm:bottom-3 ${
        alignLeft ? "items-start" : "items-end"
      }`}
    >
      {message && (
        <div
          role="status"
          aria-live="polite"
          className={`speech-pop pointer-events-auto relative rounded-2xl border border-line-strong bg-surface/95 px-3 py-1.5 font-mono text-[11px] font-semibold whitespace-nowrap text-text shadow-[0_14px_34px_-12px_rgb(0_0_0/0.85)] backdrop-blur-md ${
            alignLeft ? "rounded-bl-sm" : "rounded-br-sm"
          }`}
        >
          <span className="mr-1.5 inline-block size-1.5 rounded-full bg-red align-middle" aria-hidden="true" />
          {message}
        </div>
      )}

      <button
        type="button"
        onClick={handleTap}
        aria-label="Sapa maskot Palo"
        title="Klik Palo!"
        className="group pointer-events-auto relative cursor-pointer rounded-2xl p-0.5 transition-transform duration-200 hover:scale-110 active:scale-95 focus-visible:outline-2"
      >
        <PixelPanda
          action={action}
          actionNonce={nonce}
          persistent={walkDir}
          autoIdle={false}
          trackPointer
          width={84}
          height={64}
          cellSize={3}
          compact
        />
      </button>
    </div>
  );
}
