import React from "react";
import { WATERMARK } from "../config";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadSerif } from "@remotion/google-fonts/InstrumentSerif";
import { AsciiPanel, DrawFn, VisibilityFn, countGlyphs, gridSize } from "../template/AsciiPanel";
import { CodePanel, typedChars } from "../template/CodePanel";
import { CodeArtLayout, STATUS_H, TAB_H } from "../template/CodeArtLayout";
import { Beats, activeBeat, beat, easeInOut, easeOut, lerp, prog, rng } from "../template/timeline";

const mono = loadMono("normal", { weights: ["400", "700"] }).fontFamily;
const serif = loadSerif("italic").fontFamily;

// ---------------------------------------------------------------- timing
export const DURATION = 15; // seconds; loops back to the opening sky
const B: Beats = {
  shoot: [0.15, 1.05],
  gather: [0.9, 2.6],
  connect: [2.3, 3.4],
  fill: [3.1, 4.1],
  message: [4.2, 8.0],
  dissolve: [8.0, 8.9],
  rise: [8.4, 9.7],
  burst: [9.7, 12.6],
  settle: [12.2, 15.0],
};

// ---------------------------------------------------------------- layout
const W = 1080;
const H = 1920;
const SPLIT = 0.69;
const ART_H = Math.round(H * SPLIT);
const COLS = 108;
const ASPECT = 1.75;
const { rows: ROWS } = gridSize(W, ART_H, COLS, ASPECT);
// "world" space: square units, x 0..COLS, y 0..ROWS*ASPECT
const WH = ROWS * ASPECT;
const loop = (t: number) => (2 * Math.PI * t) / DURATION;

// ---------------------------------------------------------------- scene data
const r = rng(2026);
const STARS = Array.from({ length: 170 }, () => ({
  x: r() * COLS,
  y: r() * WH,
  b: 0.25 + r() * 0.6,
  k: 1 + Math.floor(r() * 4), // twinkle cycles per loop (whole number keeps the loop seamless)
  p: r() * Math.PI * 2,
  hue: r(),
}));

const HEART_C = { x: COLS / 2, y: WH * 0.6 };
const HEART_S = 2.35;
const heartPt = (a: number) => ({
  x: HEART_C.x + HEART_S * 16 * Math.pow(Math.sin(a), 3),
  y:
    HEART_C.y -
    HEART_S * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)),
});
const NODES = 16;
const NODE_PTS = Array.from({ length: NODES }, (_, k) => heartPt((k / NODES) * Math.PI * 2));
// the stars that travel to become the constellation
const MOVERS = NODE_PTS.map((_, k) => STARS[(k * 7 + 3) % STARS.length]);

const SPARKS = Array.from({ length: 140 }, () => {
  const a = r() * Math.PI * 2;
  return { a, s: 0.55 + r() * 0.5, hue: r(), d: r() };
});
const LAUNCH = { x: COLS / 2, y: WH * 0.25 };

// ---------------------------------------------------------------- drawing
const dot = (ctx: CanvasRenderingContext2D, x: number, y: number, c: string, a: number) => {
  if (a <= 0.01) return;
  ctx.globalAlpha = Math.min(1, a);
  ctx.fillStyle = c;
  ctx.fillRect(Math.floor(x), Math.floor(y / ASPECT), 1, 1);
};

const starCol = (h: number) => (h < 0.6 ? "#cfe3ff" : h < 0.85 ? "#ffe6b0" : "#ffc4dd");
const sparkCol = (h: number) => (h < 0.4 ? "#ffd36b" : h < 0.7 ? "#ff6b9a" : h < 0.9 ? "#8fe3ff" : "#ffffff");

const drawScene: DrawFn = (ctx, cols, rows, t) => {
  const gather = easeInOut(beat(B, "gather", t));
  const dissolve = beat(B, "dissolve", t);
  const settle = beat(B, "settle", t);

  // 1. sky: every star twinkles on a whole-number cycle so frame 450 == frame 0
  STARS.forEach((s, k) => {
    const mover = MOVERS.indexOf(s);
    let a = s.b * (0.65 + 0.35 * Math.sin(loop(t) * s.k + s.p));
    if (mover >= 0) {
      // the travelling stars leave the sky while they are part of the heart
      const away = Math.max(gather, 0) * (1 - settle);
      if (away > 0.001) return;
    }
    dot(ctx, s.x, s.y, starCol(s.hue), a);
    if (k % 9 === 0) {
      // a few big stars get a small cross so the sky has depth
      dot(ctx, s.x - 1, s.y, starCol(s.hue), a * 0.45);
      dot(ctx, s.x + 1, s.y, starCol(s.hue), a * 0.45);
    }
  });

  // 2. shooting star
  const sp = beat(B, "shoot", t);
  if (sp > 0 && sp < 1) {
    const x0 = lerp(-10, COLS + 10, easeOut(sp));
    const y0 = lerp(WH * 0.08, WH * 0.32, easeOut(sp));
    const env = Math.min(1, Math.sin(sp * Math.PI) * 1.6);
    for (let k = 0; k < 34; k++) {
      const a = (1 - k / 34) * env;
      dot(ctx, x0 - k * 1.25, y0 - k * 0.38, k < 4 ? "#ffffff" : "#bfe0ff", a);
      if (k < 14) dot(ctx, x0 - k * 1.25, y0 - k * 0.38 + ASPECT, "#9fc8ff", a * 0.6);
    }
    // bright head
    dot(ctx, x0 + 1, y0, "#ffffff", env);
    dot(ctx, x0, y0 - ASPECT, "#ffffff", env * 0.7);
  }

  // 3. stars travel to the heart and link up
  const heartA = 1 - dissolve;
  if (gather > 0 && dissolve < 1) {
    MOVERS.forEach((s, k) => {
      const p = NODE_PTS[k];
      const x = lerp(s.x, p.x, gather);
      const y = lerp(s.y, p.y, gather);
      ctx.globalAlpha = heartA;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(Math.floor(x) - 0, Math.floor(y / ASPECT), 1, 1);
    });
    const c = beat(B, "connect", t);
    if (c > 0) {
      ctx.save();
      ctx.scale(1, 1 / ASPECT);
      ctx.strokeStyle = "#9fc4ff";
      ctx.lineWidth = 0.9;
      ctx.globalAlpha = 0.75 * heartA;
      const segs = c * NODES;
      ctx.beginPath();
      for (let k = 0; k < Math.ceil(segs); k++) {
        const a = NODE_PTS[k];
        const b = NODE_PTS[(k + 1) % NODES];
        const f = Math.min(1, segs - k);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(lerp(a.x, b.x, f), lerp(a.y, b.y, f));
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // 4. heart fills with a pulsing red glow
  const fill = easeOut(beat(B, "fill", t));
  if (fill > 0 && dissolve < 1) {
    const pulse = 0.85 + 0.15 * Math.sin(t * 5.2);
    ctx.save();
    ctx.scale(1, 1 / ASPECT);
    ctx.beginPath();
    for (let k = 0; k <= 120; k++) {
      const p = heartPt((k / 120) * Math.PI * 2);
      if (k === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    const g = ctx.createRadialGradient(HEART_C.x, HEART_C.y - 8, 2, HEART_C.x, HEART_C.y, HEART_S * 19);
    g.addColorStop(0, "#ff8fb0");
    g.addColorStop(0.55, "#e8264d");
    g.addColorStop(1, "#5a0a1e");
    ctx.fillStyle = g;
    ctx.globalAlpha = fill * pulse * heartA;
    ctx.fill();
    ctx.restore();
  }

  // 5. the heart's sparks gather into one rising light, then burst
  const rise = beat(B, "rise", t);
  if (rise > 0 && rise < 1) {
    SPARKS.forEach((s, k) => {
      const from = heartPt(s.a);
      const e = easeInOut(Math.min(1, rise * (1.1 + s.d * 0.4)));
      const x = lerp(from.x, LAUNCH.x, e) + Math.sin(t * 9 + k) * (1 - e) * 1.5;
      const y = lerp(from.y, LAUNCH.y, e);
      dot(ctx, x, y, sparkCol(s.hue), 0.9);
    });
    // the rising light leaves a trail
    if (rise > 0.6) {
      const h = (rise - 0.6) / 0.4;
      for (let k = 0; k < 12; k++) dot(ctx, LAUNCH.x, LAUNCH.y + k * ASPECT * 0.9 * (1 - h * 0.5), "#ffe2a0", (1 - k / 12) * 0.9);
    }
  }
  const burst = beat(B, "burst", t);
  if (burst > 0) {
    const fade = 1 - settle;
    SPARKS.forEach((s) => {
      const R = 34 * s.s * easeOut(Math.min(1, burst * 1.6));
      const fall = 26 * Math.pow(burst, 2) * (0.6 + s.d);
      const x = LAUNCH.x + Math.cos(s.a) * R;
      const y = LAUNCH.y + Math.sin(s.a) * R * 1.0 + fall;
      // short trail
      for (let k = 0; k < 3; k++) {
        dot(ctx, x - Math.cos(s.a) * k * 1.1, y - Math.sin(s.a) * k * 1.1 - k * 0.6, sparkCol(s.hue), (1 - k / 3) * fade * (1 - burst * 0.35));
      }
    });
  }
  // 6. embers drift down and become sky again
  if (settle > 0) {
    MOVERS.forEach((s, k) => {
      const e = easeInOut(settle);
      const sx = LAUNCH.x + Math.cos(SPARKS[k].a) * 30;
      const sy = LAUNCH.y + 30;
      const a = s.b * (0.65 + 0.35 * Math.sin(loop(t) * s.k + s.p));
      dot(ctx, lerp(sx, s.x, e), lerp(sy, s.y, e), starCol(s.hue), a * (0.4 + 0.6 * e));
    });
  }
  ctx.globalAlpha = 1;
  void cols;
  void rows;
};

// cells of the heart break up one by one during the dissolve
const visibility: VisibilityFn = (i, j, rand, t) => {
  const d = beat(B, "dissolve", t);
  if (d <= 0 || d >= 1) return 1;
  const y = j * ASPECT;
  const inHeart = Math.abs(i - HEART_C.x) < 42 && y > HEART_C.y - 34 && y < HEART_C.y + 46;
  return inHeart && rand < d ? 0 : 1;
};

// ---------------------------------------------------------------- code shown
export const CODE = `def sky(t):
    """A night sky that loops every 15 seconds."""
    for s in stars:
        s.glow = s.base * (0.65 + 0.35 * sin(TAU * t / 15 * s.k))
    comet(t, start=0.15, end=1.05)

def heart(a, size=2.35):
    x = 16 * sin(a) ** 3
    y = 13 * cos(a) - 5 * cos(2*a) - 2 * cos(3*a) - cos(4*a)
    return cx + size * x, cy - size * y

def find_you(t):
    k = ease(t, 0.9, 2.6)
    for i, s in enumerate(chosen):
        s.pos = lerp(s.home, heart(TAU * i / 16), k)
    link(chosen, upto=ease(t, 2.3, 3.4))

def firework(t):
    for p in sparks:
        r = 34 * p.speed * ease_out(t)
        p.x = launch.x + cos(p.angle) * r
        p.y = launch.y + sin(p.angle) * r + 26 * t ** 2

for frame in range(450):
    t = frame / 30
    draw(sky(t), find_you(t), firework(t - 9.7))
    write(to_ascii(frame, ramp=" .:-=+*#%@"))
`;
const CODE_START = 0.3;
const CPS = CODE.length / (DURATION - 1.3 - CODE_START);

const stateWord = (t: number) => {
  const b = activeBeat(B, t);
  if (t < B.gather[0]) return "scanning";
  if (t < B.fill[0]) return "connecting";
  if (t < B.rise[0]) return "found you";
  if (t < B.burst[0]) return "launching";
  if (t < B.settle[0] + 1.5) return "wish made";
  void b;
  return "scanning";
};

// ---------------------------------------------------------------- message overlay
const Message: React.FC<{ t: number }> = ({ t }) => {
  const a = prog(t, B.message[0], B.message[0] + 0.6) * (1 - prog(t, B.message[1] - 0.5, B.message[1]));
  if (a <= 0) return null;
  const lines = ["Out of a billion stars,", "I'd still", "pick you."];
  return (
    <div
      style={{
        position: "absolute",
        top: ART_H * 0.1,
        left: 0,
        right: 0,
        textAlign: "center",
        fontFamily: serif,
        fontStyle: "italic",
        fontSize: 92,
        lineHeight: "104px",
        color: "#fff6ee",
        opacity: a,
        transform: `translateY(${(1 - a) * 18}px)`,
        textShadow: "0 0 24px rgba(255,140,180,0.55), 0 0 4px rgba(255,255,255,0.6)",
      }}
    >
      {lines.map((l) => (
        <div key={l}>{l}</div>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------- composition
export const OfAllTheStars: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const stars = countGlyphs(drawScene, COLS, ROWS, t, visibility);
  const lines = CODE.slice(0, typedChars(t, CODE_START, CPS)).split("\n").length;
  const codeH = H - ART_H - STATUS_H - TAB_H;

  return (
    <CodeArtLayout
      split={SPLIT}
      fontFamily={mono}
      fileName="of_all_the_stars.py"
      status={[
        WATERMARK,
        `sky    ${stateWord(t)}`,
        `glyphs ${stars.toLocaleString("en-US")}   line ${lines}`,
      ]}
      art={
        <AsciiPanel
          width={W}
          height={ART_H}
          cols={COLS}
          cellAspect={ASPECT}
          draw={drawScene}
          visibility={visibility}
          fontFamily={mono}
          fontWeight={700}
          ramp={" .:-=+*#%@"}
          glow={0.75}
          glowRadius={14}
          shimmer={0.12}
          threshold={0.05}
        />
      }
      overlay={<Message t={t} />}
      code={<CodePanel code={CODE} width={W} height={codeH} fontFamily={mono} fontSize={25} start={CODE_START} cps={CPS} startLine={12} />}
    />
  );
};
