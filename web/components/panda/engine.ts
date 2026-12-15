// Procedural Canvas 2D Pixel-Art Panda Engine for PALOMBA ("Palo").
// Zero external image sprites: crisp integer pixels, expressive eyes/mouths, Pacil red-blue bandana,
// and rich student-life pixel activities (coding laptop, coffee break, napping, dancing, stretching, trophy).

export type EyeMood = "normal" | "blink" | "happy" | "focused" | "star" | "confused" | "wink" | "sleepy";
export type MouthMood = "smile" | "grin" | "open" | "tiny" | "wavy" | "determined" | "o";
export type PandaAction =
  | "idle"
  | "wave"
  | "hop"
  | "stroll"
  | "trophy"
  | "focus"
  | "confused"
  | "cheer"
  | "walkLeft"
  | "walkRight"
  | "nap"
  | "code"
  | "coffee"
  | "dance"
  | "stretch";

export type FxKind = "sparks" | "gold" | "question" | "zzz" | "notes" | "steam";
export type PropKind = "none" | "trophy" | "laptop" | "mug";

export interface PandaPose {
  dx: number;
  lift: number;
  sink: number;
  tilt: number;
  gx: number;
  gy: number;
  eyes: EyeMood;
  mouth: MouthMood;
  armL: "down" | "up" | "wave" | "out" | "type1" | "type2";
  armR: "down" | "up" | "wave" | "trophy" | "out" | "mug" | "type1" | "type2";
  feet: "stand" | "walk1" | "walk2" | "up" | "spread" | "sit";
  blush: boolean;
  prop: PropKind;
  fx: FxKind | null;
}

const BASE_POSE: PandaPose = {
  dx: 0,
  lift: 0,
  sink: 0,
  tilt: 0,
  gx: 0,
  gy: 0,
  eyes: "normal",
  mouth: "smile",
  armL: "down",
  armR: "down",
  feet: "stand",
  blush: false,
  prop: "none",
  fx: null,
};

type Keyframe = [number, Partial<PandaPose>];

interface ActionScript {
  length: number;
  frames: Keyframe[];
}

function buildWalk(from: number, to: number, startMs: number, stepMs = 170): Keyframe[] {
  const dir = to > from ? 1 : -1;
  const steps = Math.abs(to - from);
  const frames: Keyframe[] = [];
  for (let i = 1; i <= steps; i++) {
    frames.push([
      startMs + (i - 1) * stepMs,
      {
        dx: from + dir * i,
        tilt: dir * 5,
        feet: i % 2 ? "walk1" : "walk2",
        armL: i % 2 ? "out" : "down",
        armR: i % 2 ? "down" : "out",
        gx: dir * 0.9,
      },
    ]);
  }
  frames.push([startMs + steps * stepMs, { tilt: 0, feet: "stand", armL: "down", armR: "down", gx: 0 }]);
  return frames;
}

type ScriptedAction = Exclude<PandaAction, "idle" | "focus" | "confused" | "walkLeft" | "walkRight">;

const SCRIPTS: Record<ScriptedAction, ActionScript> = {
  wave: {
    length: 1700,
    frames: [
      [0, { armR: "up", eyes: "happy", mouth: "grin", tilt: -4, blush: true }],
      [280, { armR: "wave", tilt: 3 }],
      [560, { armR: "up", tilt: -4 }],
      [840, { armR: "wave", tilt: 3 }],
      [1120, { armR: "up", tilt: -2 }],
      [1400, { armR: "down", eyes: "normal", mouth: "smile", tilt: 0, blush: false }],
    ],
  },
  hop: {
    length: 1250,
    frames: [
      [0, { sink: 1.1, armL: "out", armR: "out", feet: "spread", gy: 0.6 }],
      [220, { sink: 0, lift: 4.2, armL: "up", armR: "up", feet: "up", eyes: "happy", mouth: "grin", fx: "sparks", blush: true }],
      [620, { lift: 0, sink: 1.0, armL: "out", armR: "out", feet: "spread", fx: "sparks" }],
      [840, { sink: 0, lift: 0.7, armL: "down", armR: "down", feet: "stand", fx: null }],
      [1050, { lift: 0, eyes: "normal", mouth: "smile", blush: false }],
    ],
  },
  trophy: {
    length: 2300,
    frames: [
      [0, { sink: 0.7, eyes: "focused", mouth: "determined" }],
      [220, { sink: 0, lift: 2.0, armL: "out", armR: "trophy", prop: "trophy", eyes: "star", mouth: "open", fx: "gold", blush: true, tilt: -4 }],
      [600, { lift: 0, tilt: 3, armR: "trophy", prop: "trophy", fx: "gold" }],
      [1100, { lift: 1.0, tilt: -3, armR: "trophy", prop: "trophy", fx: "gold" }],
      [1550, { lift: 0, tilt: 0, armR: "trophy", prop: "trophy", eyes: "happy", mouth: "grin", fx: null }],
      [2000, { armL: "down", armR: "down", prop: "none", eyes: "normal", mouth: "smile", blush: false }],
    ],
  },
  cheer: {
    length: 1900,
    frames: [
      [0, { sink: 0.9, armL: "out", armR: "out" }],
      [200, { sink: 0, lift: 3.1, armL: "up", armR: "trophy", prop: "trophy", feet: "up", eyes: "star", mouth: "open", fx: "gold", blush: true, tilt: -6 }],
      [580, { lift: 0, sink: 0.6, feet: "stand", tilt: 6, armL: "up", armR: "trophy", prop: "trophy", fx: "sparks" }],
      [920, { sink: 0, lift: 2.5, feet: "up", tilt: -5, armL: "up", armR: "trophy", prop: "trophy", fx: "gold" }],
      [1300, { lift: 0, feet: "stand", tilt: 0, eyes: "happy", mouth: "grin", armR: "trophy", prop: "trophy", fx: null }],
      [1680, { armL: "down", armR: "down", prop: "none", eyes: "normal", mouth: "smile", blush: false }],
    ],
  },
  stroll: {
    length: 4400,
    frames: [
      ...buildWalk(0, -4, 0, 175),
      [950, { gx: -1, gy: -0.4, tilt: -4, eyes: "normal" }],
      [1500, { gx: 1, gy: -0.3, tilt: 4, eyes: "wink", mouth: "grin" }],
      [2100, { gx: 0, gy: 0, tilt: 0, eyes: "normal", mouth: "smile" }],
      ...buildWalk(-4, 0, 2350, 175),
      [3300, { lift: 0.8, eyes: "happy", mouth: "grin" }],
      [3700, { lift: 0, eyes: "normal", mouth: "smile" }],
    ],
  },
  nap: {
    length: 4400,
    frames: [
      [0, { sink: 0.8, feet: "spread", eyes: "sleepy", mouth: "o" }],
      [450, { sink: 1.5, feet: "sit", armL: "down", armR: "down", eyes: "sleepy", mouth: "tiny", tilt: 5, fx: "zzz" }],
      [1600, { sink: 1.8, tilt: 7, fx: "zzz" }],
      [2700, { sink: 1.5, tilt: 4, fx: "zzz" }],
      [3650, { sink: 0.8, feet: "spread", tilt: -2, eyes: "blink", mouth: "o", fx: null }],
      [4050, { sink: 0, lift: 0.6, feet: "stand", tilt: 0, eyes: "normal", mouth: "smile" }],
    ],
  },
  code: {
    length: 4200,
    frames: [
      [0, { sink: 1.0, feet: "sit", prop: "laptop", eyes: "focused", mouth: "determined", armL: "type1", armR: "type2" }],
      ...Array.from({ length: 12 }, (_, i): Keyframe => [
        260 + i * 240,
        {
          sink: 1.1,
          feet: "sit",
          prop: "laptop",
          eyes: "focused",
          mouth: i % 4 === 0 ? "tiny" : "determined",
          armL: i % 2 ? "type2" : "type1",
          armR: i % 2 ? "type1" : "type2",
          tilt: i % 2 ? -2 : 2,
          fx: i === 10 ? "sparks" : null,
        },
      ]),
      [3300, { sink: 0.6, feet: "sit", prop: "laptop", eyes: "happy", mouth: "grin", armL: "up", armR: "up", tilt: 0, blush: true, fx: "sparks" }],
      [3850, { sink: 0, feet: "stand", prop: "none", eyes: "normal", mouth: "smile", armL: "down", armR: "down", blush: false, fx: null }],
    ],
  },
  coffee: {
    length: 3600,
    frames: [
      [0, { armR: "mug", prop: "mug", fx: "steam", eyes: "normal", mouth: "smile" }],
      [750, { armR: "mug", prop: "mug", fx: "steam", tilt: -4, eyes: "happy", mouth: "o" }],
      [1550, { armR: "mug", prop: "mug", fx: "steam", tilt: 2, eyes: "happy", mouth: "grin", blush: true }],
      [2350, { armR: "mug", prop: "mug", fx: "sparks", lift: 1.0, eyes: "star", mouth: "grin", blush: true }],
      [3100, { lift: 0, armR: "down", prop: "none", fx: null, eyes: "normal", mouth: "smile", blush: false, tilt: 0 }],
    ],
  },
  dance: {
    length: 3400,
    frames: [
      [0, { fx: "notes", eyes: "happy", mouth: "grin", blush: true }],
      ...Array.from({ length: 9 }, (_, i): Keyframe => [
        140 + i * 310,
        {
          tilt: i % 2 ? 10 : -10,
          lift: i % 2 ? 0.2 : 1.5,
          feet: i % 2 ? "walk2" : "walk1",
          armL: i % 2 ? "up" : "out",
          armR: i % 2 ? "out" : "up",
          fx: "notes",
          eyes: i % 3 === 0 ? "wink" : "happy",
          mouth: "grin",
          blush: true,
        },
      ]),
      [3000, { tilt: 0, lift: 0, feet: "stand", armL: "down", armR: "down", fx: null, eyes: "normal", mouth: "smile", blush: false }],
    ],
  },
  stretch: {
    length: 3000,
    frames: [
      [0, { armL: "up", armR: "up", lift: 0.9, eyes: "sleepy", mouth: "o", gy: -0.6 }],
      [1150, { armL: "down", armR: "down", lift: 0, sink: 1.1, feet: "spread", eyes: "happy", mouth: "tiny", gy: 0.5 }],
      [1850, { sink: 0, feet: "stand", tilt: -7, eyes: "normal", mouth: "smile" }],
      [2100, { tilt: 7 }],
      [2350, { tilt: -4, blush: true, fx: "sparks" }],
      [2680, { tilt: 0, blush: false, fx: null }],
    ],
  },
};

const AUTONOMOUS_PICKS: ScriptedAction[] = ["stroll", "code", "coffee", "dance", "stretch", "hop", "trophy", "wave", "nap"];

export class PandaBrain {
  private action: PandaAction = "idle";
  private actionStart = 0;
  private nextBlink = 2400;
  private blinkEnd = 0;
  private nextIdlePlay = 5600;
  private lastPickIdx = -1;
  private pointerX = 0;
  private pointerY = 0;
  private hasPointer = false;
  private persistentMode: "none" | "focus" | "confused" | "walkLeft" | "walkRight" = "none";

  private curDx = 0;
  private curLift = 0;
  private curSink = 0;
  private curTilt = 0;

  trigger(action: PandaAction, now: number) {
    if (action === "focus" || action === "confused" || action === "walkLeft" || action === "walkRight") {
      this.persistentMode = action;
      this.action = action;
      this.actionStart = now;
      return;
    }
    if (action === "idle") {
      this.persistentMode = "none";
      this.action = "idle";
      return;
    }
    this.action = action;
    this.actionStart = now;
  }

  setPersistent(mode: "none" | "focus" | "confused" | "walkLeft" | "walkRight", now: number) {
    if (this.persistentMode === mode) return;
    this.persistentMode = mode;
    if (mode !== "none") {
      this.action = mode;
      this.actionStart = now;
    } else if (
      this.action === "focus" ||
      this.action === "confused" ||
      this.action === "walkLeft" ||
      this.action === "walkRight"
    ) {
      this.action = "idle";
    }
  }

  setPointer(nx: number, ny: number, active: boolean) {
    this.pointerX = Math.max(-1, Math.min(1, nx));
    this.pointerY = Math.max(-1, Math.min(1, ny));
    this.hasPointer = active;
  }

  sample(now: number, allowAutoIdle: boolean): PandaPose {
    if (allowAutoIdle && this.action === "idle" && this.persistentMode === "none" && now >= this.nextIdlePlay) {
      let idx = Math.floor(Math.random() * AUTONOMOUS_PICKS.length);
      if (idx === this.lastPickIdx) idx = (idx + 1) % AUTONOMOUS_PICKS.length;
      this.lastPickIdx = idx;
      this.action = AUTONOMOUS_PICKS[idx];
      this.actionStart = now;
      this.nextIdlePlay = now + 6800 + Math.random() * 4200;
    }

    let target: PandaPose = { ...BASE_POSE };

    if (this.action === "focus") {
      target = {
        ...BASE_POSE,
        sink: 0.45,
        tilt: -4,
        eyes: "focused",
        mouth: "determined",
        armL: "out",
        armR: "out",
        gx: this.hasPointer ? this.pointerX : -0.7,
        gy: this.hasPointer ? this.pointerY : 0.3,
      };
    } else if (this.action === "confused") {
      const sway = Math.sin(now * 0.0024) * 6;
      target = {
        ...BASE_POSE,
        tilt: sway,
        eyes: "confused",
        mouth: "wavy",
        armL: "out",
        armR: "down",
        fx: "question",
      };
    } else if (this.action === "walkLeft" || this.action === "walkRight") {
      const dir = this.action === "walkRight" ? 1 : -1;
      const step = Math.floor(now / 170) % 2;
      target = {
        ...BASE_POSE,
        tilt: dir * 5,
        lift: step === 0 ? 0.55 : 0,
        feet: step === 0 ? "walk1" : "walk2",
        armL: step === 0 ? "out" : "down",
        armR: step === 0 ? "down" : "out",
        gx: dir,
        eyes: "normal",
        mouth: "smile",
      };
    } else if (this.action !== "idle") {
      const script = SCRIPTS[this.action];
      const elapsed = now - this.actionStart;
      if (elapsed >= script.length) {
        this.action = this.persistentMode !== "none" ? this.persistentMode : "idle";
      } else {
        for (const [ms, patch] of script.frames) {
          if (elapsed >= ms) target = { ...target, ...patch };
        }
      }
    }

    if (this.action === "idle") {
      const breath = Math.sin(now * 0.0032);
      target.sink = breath > 0 ? breath * 0.25 : 0;
      target.lift = breath < 0 ? -breath * 0.15 : 0;
      if (this.hasPointer) {
        target.gx = this.pointerX;
        target.gy = this.pointerY;
        target.tilt = this.pointerX * 3.5;
      }
      if (now >= this.nextBlink) {
        this.blinkEnd = now + 145;
        this.nextBlink = now + 2600 + ((now * 31) % 3200);
      }
      if (now < this.blinkEnd) {
        target.eyes = "blink";
      }
    }

    const lerp = (cur: number, dst: number, k = 0.26) => cur + (dst - cur) * k;
    this.curDx = lerp(this.curDx, target.dx, 0.22);
    this.curLift = lerp(this.curLift, target.lift, 0.3);
    this.curSink = lerp(this.curSink, target.sink, 0.3);
    this.curTilt = lerp(this.curTilt, target.tilt, 0.24);

    return {
      ...target,
      dx: this.curDx,
      lift: this.curLift,
      sink: this.curSink,
      tilt: this.curTilt,
    };
  }
}

const C = {
  outline: "#06070c",
  furDark: "#191c2a",
  furHi: "#282e45",
  white: "#f8fafc",
  cream: "#e2e8f0",
  patch: "#11131d",
  red: "#e11d48",
  redHi: "#fb7185",
  blue: "#2563eb",
  blueHi: "#60a5fa",
  cyan: "#7dd3fc",
  gold: "#fbbf24",
  goldHi: "#fef08a",
  goldDark: "#b45309",
  laptopBody: "#334155",
  laptopDark: "#1e293b",
  coffee: "#92400e",
  blush: "rgba(251, 113, 133, 0.52)",
  shadow: "rgba(0, 0, 0, 0.42)",
};

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function drawPixelPanda(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  pose: PandaPose,
  now: number,
  cellSize: number,
  compact = false,
) {
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;

  const s = Math.max(2, Math.floor(cellSize));
  const cx = Math.round(width / 2 + pose.dx * s);
  const groundY = Math.round(height - (compact ? s * 1.4 : s * 2.1));

  const shadowScale = Math.max(0.45, 1 - pose.lift * 0.09);
  const shadowW = Math.round(10 * s * shadowScale);
  px(ctx, cx - shadowW / 2, groundY - Math.round(s * 0.25), shadowW, Math.max(2, Math.round(s * 0.6)), C.shadow);

  const bodyY = Math.round(groundY - pose.lift * s + pose.sink * s * 0.6);

  ctx.save();
  ctx.translate(cx, bodyY);
  if (Math.abs(pose.tilt) > 0.2) {
    ctx.rotate((pose.tilt * Math.PI) / 180);
  }

  const p = (gx: number, gy: number, gw: number, gh: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(gx * s), Math.round(gy * s), Math.round(gw * s), Math.round(gh * s));
  };

  // --- FEET ---
  if (pose.feet === "stand") {
    p(-4, -2, 3, 2, C.furDark);
    p(1, -2, 3, 2, C.furDark);
    p(-3, -1, 1, 1, C.furHi);
    p(2, -1, 1, 1, C.furHi);
  } else if (pose.feet === "walk1") {
    p(-5, -2, 3, 2, C.furDark);
    p(2, -3, 3, 2, C.furDark);
  } else if (pose.feet === "walk2") {
    p(-5, -3, 3, 2, C.furDark);
    p(2, -2, 3, 2, C.furDark);
  } else if (pose.feet === "spread") {
    p(-5, -2, 3, 2, C.furDark);
    p(2, -2, 3, 2, C.furDark);
  } else if (pose.feet === "sit") {
    p(-6, -2, 4, 2, C.furDark);
    p(2, -2, 4, 2, C.furDark);
    p(-5, -1, 1, 1, C.furHi);
    p(4, -1, 1, 1, C.furHi);
  } else if (pose.feet === "up") {
    p(-4, -3, 3, 2, C.furDark);
    p(1, -3, 3, 2, C.furDark);
  }

  // --- TORSO ---
  p(-5, -7, 10, 5, C.outline);
  p(-4, -7, 8, 2, C.furDark);
  p(-4, -3, 8, 1, C.furDark);
  p(-3, -6, 6, 3, C.white);
  p(-3, -4, 6, 1, C.cream);

  // --- PACIL RED-BLUE SCARF ---
  p(-4, -7, 4, 1, C.blue);
  p(0, -7, 4, 1, C.red);
  const flutter = pose.lift > 1 || pose.feet === "walk1" ? -1 : 0;
  p(-1, -6, 1, 1, C.blueHi);
  p(0, -6, 1, 1, C.redHi);
  p(3, -6 + flutter, 2, 1, C.red);
  p(4, -5 + flutter, 1, 1, C.redHi);

  // --- ARMS ---
  if (pose.armL === "down") {
    p(-6, -6, 2, 3, C.furDark);
    p(-6, -6, 1, 1, C.furHi);
  } else if (pose.armL === "out") {
    p(-7, -7, 3, 2, C.furDark);
    p(-7, -7, 1, 1, C.furHi);
  } else if (pose.armL === "up" || pose.armL === "wave") {
    p(-7, -10, 2, 4, C.furDark);
    p(-7, -10, 1, 1, C.furHi);
  } else if (pose.armL === "type1") {
    p(-5, -5, 2, 2, C.furDark);
  } else if (pose.armL === "type2") {
    p(-5, -6, 2, 2, C.furDark);
  }

  if (pose.armR === "down") {
    p(4, -6, 2, 3, C.furDark);
    p(5, -6, 1, 1, C.furHi);
  } else if (pose.armR === "out") {
    p(4, -7, 3, 2, C.furDark);
    p(6, -7, 1, 1, C.furHi);
  } else if (pose.armR === "up" || pose.armR === "trophy") {
    p(5, -10, 2, 4, C.furDark);
    p(6, -10, 1, 1, C.furHi);
  } else if (pose.armR === "wave") {
    p(5, -11, 2, 4, C.furDark);
    p(6, -11, 1, 1, C.furHi);
    p(7, -11, 1, 2, C.furDark);
  } else if (pose.armR === "mug") {
    p(4, -7, 3, 2, C.furDark);
  } else if (pose.armR === "type1") {
    p(3, -5, 2, 2, C.furDark);
  } else if (pose.armR === "type2") {
    p(3, -6, 2, 2, C.furDark);
  }

  // --- PROPS (Trophy / Coffee Mug) ---
  if (pose.prop === "trophy") {
    const tx = 5;
    const ty = -15;
    p(tx - 1, ty + 1, 1, 2, C.goldDark);
    p(tx + 4, ty + 1, 1, 2, C.goldDark);
    p(tx, ty, 4, 3, C.gold);
    p(tx + 1, ty, 1, 2, C.goldHi);
    p(tx + 1, ty + 3, 2, 1, C.goldDark);
    p(tx, ty + 4, 4, 1, C.gold);
  } else if (pose.prop === "mug") {
    const mx = 6;
    const my = -8;
    p(mx, my, 3, 3, C.white);
    p(mx, my, 3, 1, C.coffee);
    p(mx + 3, my + 1, 1, 1, C.cream);
    p(mx + 1, my + 1, 1, 1, C.red);
  }

  // --- HEAD ---
  const headDrop = pose.sink > 0.5 ? 1 : 0;
  const hy = -15 + headDrop;

  // Ears
  p(-7, hy - 1, 3, 3, C.outline);
  p(-6, hy - 1, 2, 2, C.furDark);
  p(-6, hy - 1, 1, 1, C.furHi);

  p(4, hy - 1, 3, 3, C.outline);
  p(4, hy - 1, 2, 2, C.furDark);
  p(5, hy - 1, 1, 1, C.furHi);

  // Head silhouette
  p(-6, hy + 1, 12, 6, C.outline);
  p(-5, hy, 10, 8, C.outline);
  p(-5, hy + 1, 10, 6, C.white);
  p(-5, hy + 6, 10, 1, C.cream);

  // Forehead Pacil accent
  p(-2, hy + 1, 2, 1, C.blue);
  p(0, hy + 1, 2, 1, C.red);

  // Eye patches
  p(-4, hy + 3, 3, 2, C.patch);
  p(1, hy + 3, 3, 2, C.patch);

  if (pose.blush) {
    p(-5, hy + 5, 1, 1, C.blush);
    p(4, hy + 5, 1, 1, C.blush);
  }

  // --- EYES ---
  const gazeX = pose.gx > 0.35 ? 1 : pose.gx < -0.35 ? -1 : 0;

  if (pose.eyes === "normal") {
    const lx = -3 + (gazeX > 0 ? 1 : 0);
    const rx = 2 + (gazeX < 0 ? -1 : 0);
    p(lx, hy + 3, 1, 1, C.white);
    p(rx, hy + 3, 1, 1, C.white);
  } else if (pose.eyes === "blink" || pose.eyes === "sleepy") {
    p(-4, hy + 4, 3, 1, C.furHi);
    p(1, hy + 4, 3, 1, C.furHi);
  } else if (pose.eyes === "happy") {
    p(-3, hy + 3, 1, 1, C.white);
    p(-4, hy + 4, 1, 1, C.white);
    p(-2, hy + 4, 1, 1, C.white);
    p(2, hy + 3, 1, 1, C.white);
    p(1, hy + 4, 1, 1, C.white);
    p(3, hy + 4, 1, 1, C.white);
  } else if (pose.eyes === "focused") {
    p(-3, hy + 3, 2, 1, C.blueHi);
    p(1, hy + 3, 2, 1, C.redHi);
  } else if (pose.eyes === "star") {
    p(-3, hy + 3, 1, 1, C.goldHi);
    p(-4, hy + 4, 1, 1, C.gold);
    p(-2, hy + 4, 1, 1, C.gold);
    p(2, hy + 3, 1, 1, C.goldHi);
    p(1, hy + 4, 1, 1, C.gold);
    p(3, hy + 4, 1, 1, C.gold);
  } else if (pose.eyes === "wink") {
    p(-3, hy + 3, 1, 1, C.white);
    p(1, hy + 4, 3, 1, C.white);
  } else if (pose.eyes === "confused") {
    p(-3, hy + 3, 1, 1, C.white);
    p(2, hy + 4, 1, 1, C.white);
  }

  // Nose
  p(-1, hy + 5, 2, 1, C.patch);

  // --- MOUTH ---
  if (pose.mouth === "smile") {
    p(-1, hy + 6, 2, 1, C.furHi);
  } else if (pose.mouth === "grin" || pose.mouth === "open") {
    p(-2, hy + 6, 4, 1, C.red);
    if (pose.mouth === "open") p(-1, hy + 6, 2, 1, C.redHi);
  } else if (pose.mouth === "determined") {
    p(-1, hy + 6, 3, 1, C.patch);
  } else if (pose.mouth === "wavy") {
    p(-2, hy + 6, 1, 1, C.furHi);
    p(0, hy + 6, 1, 1, C.furHi);
    p(2, hy + 6, 1, 1, C.furHi);
  } else if (pose.mouth === "o") {
    p(-1, hy + 6, 2, 1, C.redHi);
  } else {
    p(0, hy + 6, 1, 1, C.furHi);
  }

  // --- FOREGROUND PROP: PIXEL LAPTOP (drawn in front of belly while coding) ---
  if (pose.prop === "laptop") {
    const glow = Math.floor(now / 180) % 2;
    // Laptop lid back (facing viewer) + Pacil glowing logo dot
    p(-4, -5, 8, 4, C.laptopDark);
    p(-3, -4, 6, 3, C.laptopBody);
    p(-1, -3, 1, 1, glow ? C.cyan : C.blueHi);
    p(0, -3, 1, 1, glow ? C.redHi : C.red);
    // Base keyboard edge
    p(-5, -1, 10, 1, C.outline);
  }

  // --- PIXEL FX PARTICLES ---
  if (pose.fx === "sparks" || pose.fx === "gold") {
    const phase = Math.floor(now / 140) % 2;
    const c1 = pose.fx === "gold" ? C.goldHi : C.blueHi;
    const c2 = pose.fx === "gold" ? C.gold : C.redHi;
    p(-9, hy + 1 - phase, 1, 1, c1);
    p(-8, hy + 2 - phase, 1, 1, c2);
    p(8, hy + phase, 1, 1, c2);
    p(9, hy - 2 + phase, 1, 1, c1);
  } else if (pose.fx === "question") {
    const bob = Math.round(Math.sin(now * 0.006));
    const qx = 7;
    const qy = hy - 2 + bob;
    p(qx, qy, 2, 1, C.redHi);
    p(qx + 1, qy + 1, 1, 1, C.redHi);
    p(qx, qy + 2, 1, 1, C.redHi);
    p(qx, qy + 4, 1, 1, C.redHi);
  } else if (pose.fx === "zzz") {
    const lift = Math.floor(now / 360) % 3;
    const zx = 6 + lift;
    const zy = hy - 1 - lift;
    p(zx, zy, 2, 1, C.cyan);
    p(zx + 1, zy + 1, 1, 1, C.cyan);
    p(zx, zy + 2, 2, 1, C.cyan);
    if (lift > 0) {
      p(zx - 3, zy + 3, 1, 1, C.blueHi);
    }
  } else if (pose.fx === "notes") {
    const step = Math.floor(now / 220) % 2;
    p(-9, hy - 1 - step, 1, 2, C.blueHi);
    p(-8, hy - 1 - step, 1, 1, C.blueHi);
    p(8, hy - 2 + step, 1, 2, C.redHi);
    p(9, hy - 2 + step, 1, 1, C.redHi);
  } else if (pose.fx === "steam") {
    const rise = Math.floor(now / 260) % 2;
    p(7, -10 - rise, 1, 1, C.cream);
    p(8, -11 - rise, 1, 1, C.cyan);
  }

  ctx.restore();
}
