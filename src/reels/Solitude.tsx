import React from "react";
import { WATERMARK } from "../config";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadSerif } from "@remotion/google-fonts/InstrumentSerif";
import { AsciiPanel, DrawFn, gridSize } from "../template/AsciiPanel";
import { CodePanel, typedChars } from "../template/CodePanel";
import { CodeArtLayout, STATUS_H, TAB_H } from "../template/CodeArtLayout";
import { easeInOut, easeOut, lerp, prog, rng } from "../template/timeline";

const mono = loadMono("normal", { weights: ["400", "700"] }).fontFamily;
const serif = loadSerif("italic").fontFamily;

/*
 * "Some nights, the quiet is enough."  15 s, loops.
 * Shots: 1 wide valley (0-3.5) -> 2 push-in on the kid (3.5-7) -> 3 low angle
 * from behind, aurora (7-10.5) -> 4 close-up, a snowflake lands on a mitten
 * (10.5-13) -> 5 wide again, snow thickens back to frame 0 (13-15).
 */
export const DURATION = 15;
const CUT_BEHIND = [6.75, 7.35] as const; // cross-fades between shots
const CUT_MACRO = [10.25, 10.85] as const;
const CUT_WIDE = [12.75, 13.35] as const;
const MESSAGE = [7.5, 10.3] as const;
const FLAKE_FALL = [10.55, 11.75] as const;

// ---------------------------------------------------------------- layout
const W = 1080;
const H = 1920;
const SPLIT = 0.7;
const ART_H = Math.round(H * SPLIT);
const COLS = 168;
const ASPECT = 1.75;
const { rows: ROWS } = gridSize(W, ART_H, COLS, ASPECT);
const WH = ROWS * ASPECT; // world height in square units
const loop = (t: number) => (2 * Math.PI * t) / DURATION;
const CX = COLS / 2;
const TAU = Math.PI * 2;

// wide-shot geography
const HZ = WH * 0.47; // far shore
const FIELD_B = WH * 0.73; // where the near snow bank starts
const GROUND = WH * 0.8;
const TREE_X = COLS * 0.27;
const KX = COLS * 0.47;
const KY = GROUND + 0.5;
const KS = 1.75; // the kid is drawn at this scale around (KX, KY)
const LX = KX + 11;
const MOON = { x: COLS * 0.8, y: WH * 0.2, r: 7 };
const FALL_X = COLS * 0.62; // the frozen waterfall

// ---------------------------------------------------------------- seeded scene data
const r = rng(2212);
const STARS = Array.from({ length: 140 }, () => ({
  x: r() * COLS,
  y: r() * WH * 0.62,
  b: 0.12 + r() * 0.5,
  k: 1 + Math.floor(r() * 4),
  p: r() * TAU,
  warm: r() < 0.15,
}));
const mkFlake = () => ({
  x: r() * COLS,
  y: r() * WH,
  k: 1 + Math.floor(r() * 3), // whole falls per loop: frame 450 == frame 0
  near: r() < 0.12,
  sw: 1 + r() * 2.5,
  p: r() * TAU,
  b: 0.3 + r() * 0.5,
});
const SNOW = Array.from({ length: 150 }, mkFlake);
const STORM = Array.from({ length: 420 }, mkFlake);
const GLINTS = Array.from({ length: 70 }, () => ({
  x: r() * COLS,
  y: FIELD_B + 3 + r() * (WH - FIELD_B),
  k: 2 + Math.floor(r() * 5),
  p: r() * TAU,
}));
const PINES = Array.from({ length: 34 }, (_, k) => ({
  x: (k / 33) * COLS + (r() - 0.5) * 3,
  h: 5 + r() * 7,
  w: 2 + r() * 1.6,
}));
// a soft ridgeline: a few layered waves instead of sharp zigzags
const MOUNTS = Array.from({ length: 90 }, (_, k) => {
  const x = (k / 89) * (COLS + 40) - 20;
  const y =
    HZ - 10 -
    9 * Math.sin(x * 0.045 + 1.3) -
    5 * Math.sin(x * 0.11 + 0.4) -
    2 * Math.sin(x * 0.31) -
    6 * Math.exp(-Math.pow((x - COLS * 0.3) / 14, 2));
  return { x, y };
});
const ICICLES = Array.from({ length: 30 }, (_, k) => ({
  dx: -6 + (k / 15) * 12 + (r() - 0.5) * 0.6,
  len: 8 + r() * 12,
  b: 0.6 + r() * 0.4,
}));
const TRICKLE = Array.from({ length: 18 }, () => ({ off: r(), dx: (r() - 0.5) * 1.2 }));
type Branch = { x0: number; y0: number; x1: number; y1: number; w: number; d: number };
const BRANCHES: Branch[] = [];
const grow = (x: number, y: number, ang: number, len: number, w: number, d: number) => {
  const x1 = x + Math.cos(ang) * len;
  const y1 = y + Math.sin(ang) * len;
  BRANCHES.push({ x0: x, y0: y, x1, y1, w, d });
  if (d >= 6) return;
  const n = d < 2 ? 2 : 2 + (r() < 0.35 ? 1 : 0);
  for (let k = 0; k < n; k++) {
    const a2 = ang + (k - (n - 1) / 2) * (0.45 + r() * 0.35) + (r() - 0.5) * 0.3;
    grow(x1, y1, a2, len * (0.68 + r() * 0.12), w * 0.66, d + 1);
  }
};
grow(TREE_X, GROUND + 1, -Math.PI / 2 - 0.06, WH * 0.11, 3.6, 0);
const FOOTPRINTS = Array.from({ length: 11 }, (_, k) => {
  const f = k / 10;
  return { x: lerp(-4, KX - 12, f) + (k % 2 ? 1.2 : -1.2), y: lerp(WH * 0.97, KY + 2.5, Math.pow(f, 0.8)), s: lerp(1.5, 0.9, f) };
});
const BOKEH = Array.from({ length: 16 }, (_, k) => ({
  x: r() * COLS,
  y: r() * WH * 0.75,
  rr: 4 + r() * 9,
  warm: k < 6,
  a: 0.25 + r() * 0.35,
  vx: (r() - 0.5) * 1.5,
}));

// ---------------------------------------------------------------- helpers
const dot = (ctx: CanvasRenderingContext2D, x: number, y: number, c: string, a: number) => {
  if (a <= 0.01) return;
  ctx.globalAlpha = Math.min(1, a);
  ctx.fillStyle = c;
  ctx.fillRect(x - 0.4, y / ASPECT - 0.4, 0.8, 0.8);
};
const disc = (ctx: CanvasRenderingContext2D, x: number, y: number, rr: number, fill: string | CanvasGradient, a = 1) => {
  ctx.globalAlpha = a;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, rr, 0, TAU);
  ctx.fill();
};
const glowDisc = (ctx: CanvasRenderingContext2D, x: number, y: number, rr: number, rgb: string, a: number) => {
  if (a <= 0.01) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
  g.addColorStop(0, `rgba(${rgb},1)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  disc(ctx, x, y, rr, g, a);
};
const gauss = (t: number, c: number, w: number) => Math.exp(-Math.pow((t - c) / w, 2));
const stormEnv = (t: number) => gauss(Math.min(t, DURATION - t), 0, 0.9);
const flurry = (t: number) =>
  Math.max(gauss(t, (CUT_BEHIND[0] + CUT_BEHIND[1]) / 2, 0.35), gauss(t, (CUT_MACRO[0] + CUT_MACRO[1]) / 2, 0.35), gauss(t, (CUT_WIDE[0] + CUT_WIDE[1]) / 2, 0.35));
const auroraA = (t: number) => easeInOut(prog(t, 4.6, 6.6)) * (1 - easeInOut(prog(t, 11.5, 13.0)));
const flick = (t: number) => 0.86 + 0.09 * Math.sin(loop(t) * 9) + 0.05 * Math.sin(loop(t) * 23);
const withAspect = (ctx: CanvasRenderingContext2D, fn: () => void) => {
  ctx.save();
  ctx.scale(1, 1 / ASPECT);
  fn();
  ctx.restore();
};
const applyCamera = (ctx: CanvasRenderingContext2D, cols: number, z: number, fx: number, fy: number) => {
  ctx.translate(cols / 2, (WH * 0.5) / ASPECT);
  ctx.scale(z, z);
  ctx.translate(-fx, -fy / ASPECT);
};

// aurora curtains, shared by the wide and the low-angle shot
const aurora = (
  ctx: CanvasRenderingContext2D,
  t: number,
  base: number,
  len: number,
  alpha: number,
  mirrorAt?: number,
  focusX?: number, // optional: keep the curtain over one spot (e.g. the waterfall)
  focusW = 20,
) => {
  if (alpha <= 0.01) return;
  ctx.lineWidth = 0.75;
  for (let x = -12; x < COLS + 12; x += 0.55) {
    const env = focusX === undefined ? 1 : Math.exp(-Math.pow((x - focusX) / focusW, 2));
    if (env < 0.02) continue;
    const b = base + 7 * Math.sin(x * 0.045 + t * 0.35) + 3 * Math.sin(x * 0.13 - t * 0.6);
    const L = len * (0.7 + 0.3 * Math.sin(x * 0.07 + t * 0.5));
    const fl = 0.55 + 0.45 * Math.sin(x * 0.31 + t * 2.1);
    const y0 = mirrorAt !== undefined ? 2 * mirrorAt - b : b;
    const y1 = mirrorAt !== undefined ? 2 * mirrorAt - (b + L) : b + L;
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, "rgba(170,90,255,0)");
    g.addColorStop(0.3, "rgba(150,110,255,0.55)");
    g.addColorStop(0.75, "rgba(70,240,190,0.9)");
    g.addColorStop(1, "rgba(120,255,160,1)");
    ctx.globalAlpha = alpha * fl * env;
    ctx.strokeStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y1);
    ctx.stroke();
  }
};

const moon = (ctx: CanvasRenderingContext2D, x: number, y: number, rr: number) => {
  glowDisc(ctx, x, y, rr * 4.2, "180,205,255", 0.35);
  const mg = ctx.createRadialGradient(x - rr * 0.3, y - rr * 0.3, 1, x, y, rr);
  mg.addColorStop(0, "#ffffff");
  mg.addColorStop(0.7, "#e3ebff");
  mg.addColorStop(1, "#9db0d8");
  disc(ctx, x, y, rr, mg);
  [[0.28, -0.18, 0.2], [-0.32, 0.22, 0.15], [0.08, 0.4, 0.1]].forEach(([dx, dy, k]) =>
    disc(ctx, x + dx * rr, y + dy * rr, rr * k, "rgba(120,140,185,0.5)"),
  );
};

const stars = (ctx: CanvasRenderingContext2D, t: number, maxY: number) =>
  STARS.forEach((s) => {
    if (s.y > maxY) return;
    dot(ctx, s.x, s.y, s.warm ? "#ffe2b8" : "#cfdcff", s.b * (0.55 + 0.45 * Math.sin(loop(t) * s.k + s.p)));
  });

// the frozen waterfall: a rocky cliff, a wide curtain of ice and one thin live stream
const waterfall = (ctx: CanvasRenderingContext2D, t: number, x: number, top: number, bot: number, s: number) => {
  const h = bot - top;
  // cliff face with snow on its ledges
  ctx.globalAlpha = 1;
  const rock = ctx.createLinearGradient(x - 30 * s, 0, x + 30 * s, 0);
  rock.addColorStop(0, "#1e2a3e");
  rock.addColorStop(0.5, "#34465f");
  rock.addColorStop(1, "#18222f");
  ctx.fillStyle = rock;
  ctx.beginPath();
  ctx.moveTo(x - 32 * s, bot);
  ctx.lineTo(x - 27 * s, top + h * 0.35);
  ctx.lineTo(x - 22 * s, top + h * 0.1);
  ctx.lineTo(x - 13 * s, top - 2 * s);
  ctx.lineTo(x - 4 * s, top - 4 * s);
  ctx.lineTo(x + 7 * s, top - 3 * s);
  ctx.lineTo(x + 16 * s, top);
  ctx.lineTo(x + 24 * s, top + h * 0.2);
  ctx.lineTo(x + 31 * s, top + h * 0.5);
  ctx.lineTo(x + 34 * s, bot);
  ctx.closePath();
  ctx.fill();
  // the ice curtain, widening as it falls
  ICICLES.forEach((c, i) => {
    const u = i / (ICICLES.length - 1);
    const len = h * (0.35 + 0.65 * ((c.len - 8) / 12)) * (i % 4 === 1 ? 0.6 : 1);
    if (i % 7 === 3) return; // gaps between the frozen columns
    const x0 = x + lerp(-8, 8, u) * s;
    const x1 = x + lerp(-11, 11, u) * s;
    const g = ctx.createLinearGradient(0, top, 0, top + len);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.5, i % 2 ? "#bfe6fb" : "#8fcdf2");
    g.addColorStop(1, "rgba(110,180,230,0.3)");
    ctx.globalAlpha = c.b;
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.moveTo(x0, top);
    ctx.lineTo(lerp(x0, x1, 0.9), top + len);
    ctx.stroke();
  });
  // frozen splash mound at the foot
  const mound = ctx.createRadialGradient(x, bot, 1, x, bot, 15 * s);
  mound.addColorStop(0, "#f4fbff");
  mound.addColorStop(1, "rgba(170,215,245,0)");
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = mound;
  ctx.beginPath();
  ctx.ellipse(x, bot, 15 * s, 3.2 * s, 0, Math.PI, TAU);
  ctx.fill();
  // the one stream still running: bright drops sliding down (whole cycles per loop)
  TRICKLE.forEach((d) => {
    const f = (d.off + (t * 4) / DURATION * 3) % 1;
    const y = lerp(top, bot, f);
    ctx.globalAlpha = 0.95 * (1 - f * 0.3);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x + 1.5 * s + d.dx * s, y, 0.9 * s, 2.4 * s);
  });
  glowDisc(ctx, x + 1.5 * s, (top + bot) / 2, 10 * s, "170,225,255", 0.35);
};

// the frozen river from the waterfall to the foreground
const riverAt = (f: number) => ({ x: lerp(FALL_X, COLS * 0.08, f) + 9 * Math.sin(f * 4.2 + 0.6), w: lerp(4, 30, Math.pow(f, 1.3)) });
const river = (ctx: CanvasRenderingContext2D, t: number, y0: number, y1: number, aa: number) => {
  const N = 60;
  ctx.globalAlpha = 1;
  ctx.beginPath();
  for (let k = 0; k <= N; k++) {
    const f = k / N;
    const p = riverAt(f);
    const y = lerp(y0, y1, f);
    if (k === 0) ctx.moveTo(p.x - p.w / 2, y);
    else ctx.lineTo(p.x - p.w / 2, y);
  }
  for (let k = N; k >= 0; k--) {
    const f = k / N;
    const p = riverAt(f);
    ctx.lineTo(p.x + p.w / 2, lerp(y0, y1, f));
  }
  ctx.closePath();
  const ice = ctx.createLinearGradient(0, y0, 0, y1);
  ice.addColorStop(0, "#5f9cc4");
  ice.addColorStop(0.5, "#2f6a92");
  ice.addColorStop(1, "#1d4a70");
  ctx.fillStyle = ice;
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let k = 0; k < 26; k++) {
    const f = (k + 0.5) / 26;
    const p = riverAt(f);
    const y = lerp(y0, y1, f);
    const sh = 0.35 + 0.25 * Math.sin(k * 1.7 + t * 0.8);
    ctx.globalAlpha = sh;
    ctx.fillStyle = k % 3 === 0 ? "#f0f8ff" : "#a6d2f0";
    ctx.fillRect(p.x - p.w * 0.3 + Math.sin(k) * p.w * 0.15, y, p.w * (0.2 + 0.15 * Math.sin(k * 2.3)), 0.6);
    if (aa > 0.02) {
      ctx.globalAlpha = aa * 0.45 * sh;
      ctx.fillStyle = k % 2 ? "#5ef0b8" : "#9b8cff";
      ctx.fillRect(p.x - p.w * 0.1, y + 0.4, p.w * 0.35, 0.6);
    }
  }
  ctx.restore();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = "#e8f1ff";
  ctx.lineWidth = 0.6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let k = 0; k <= N; k++) {
      const f = k / N;
      const p = riverAt(f);
      const y = lerp(y0, y1, f);
      if (k === 0) ctx.moveTo(p.x + (side * p.w) / 2, y);
      else ctx.lineTo(p.x + (side * p.w) / 2, y);
    }
    ctx.stroke();
  }
};

// ---------------------------------------------------------------- the kid (wide shot, side view)
const lookUp = (t: number) => easeInOut(prog(t, 5.2, 6.2));
const breath = (ctx: CanvasRenderingContext2D, t: number, x: number, y: number, s: number, up: number) => {
  const ph = (t % 2.5) / 2.5; // 6 puffs per loop
  if (ph >= 0.62) return;
  const q = ph / 0.62;
  for (let k = 0; k < 3; k++) {
    const qq = Math.max(0, q - k * 0.12);
    if (qq <= 0) continue;
    ctx.globalAlpha = (1 - qq) * 0.55;
    ctx.fillStyle = "#e9f0fb";
    ctx.beginPath();
    ctx.ellipse(x + (qq * 5 + k * 0.8) * s, y - (qq * (2.5 + up * 3) + k * 0.5) * s, (0.8 + qq * 2.4) * s, (0.6 + qq * 1.6) * s, 0, 0, TAU);
    ctx.fill();
  }
};
const kidSide = (ctx: CanvasRenderingContext2D, t: number) => {
  const up = lookUp(t);
  const hx = KX - 0.4;
  const hy = KY - 18.2 - up * 0.9;
  const ink = "#0a0d16";
  const line = (w: number, c = ink, a = 1) => {
    ctx.globalAlpha = a;
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  };
  const fill = (f: string | CanvasGradient, a = 1) => {
    ctx.globalAlpha = a;
    ctx.fillStyle = f;
    ctx.fill();
  };
  // lantern light pooled on the snow + the kid's soft shadow
  glowDisc(ctx, LX, KY - 2, 22, "255,180,95", 0.7 * flick(t));
  ctx.beginPath();
  ctx.ellipse(KX - 1, KY + 0.6, 10.5, 1.7, 0, 0, TAU);
  fill("rgba(25,35,62,0.8)");

  // --- hood bunched behind the neck, fur trim
  ctx.beginPath();
  ctx.ellipse(hx - 3.2, hy + 4.6, 3.4, 2.6, -0.3, 0, TAU);
  fill("#36507f");
  line(0.45);
  ctx.beginPath();
  ctx.ellipse(hx - 3.2, hy + 4.6, 3.3, 2.5, -0.3, Math.PI * 0.55, Math.PI * 1.45);
  line(1.0, "#e6dccb");
  line(0.35, "#fffaf0", 0.8);

  // --- puffer jacket body (back curve, hip, front)
  const coat = ctx.createLinearGradient(KX - 7, 0, KX + 4, 0);
  coat.addColorStop(0, "#a9c3f0"); // moonlit back
  coat.addColorStop(0.18, "#3b5a92");
  coat.addColorStop(0.75, "#2f4a7c");
  coat.addColorStop(1, "#d39a66"); // lantern side
  ctx.beginPath();
  ctx.moveTo(hx - 1.5, hy + 4.8);
  ctx.bezierCurveTo(KX - 6.5, KY - 13, KX - 7.8, KY - 6, KX - 6.2, KY - 0.4);
  ctx.lineTo(KX + 1.5, KY - 0.2);
  ctx.bezierCurveTo(KX + 2.2, KY - 6, KX + 2.4, KY - 11, hx + 2.2, hy + 5.2);
  ctx.closePath();
  fill(coat);
  line(0.55);
  // quilted puffer lines
  ctx.save();
  ctx.clip();
  for (let k = 0; k < 4; k++) {
    const yy = hy + 8.5 + k * 3.1;
    ctx.beginPath();
    ctx.moveTo(KX - 8, yy + 0.6);
    ctx.quadraticCurveTo(KX - 2.5, yy - 0.6, KX + 3, yy + 0.4);
    line(0.35, "#1c2c4d", 0.8);
  }
  ctx.restore();
  // zip down the front with a pull tab
  ctx.beginPath();
  ctx.moveTo(hx + 1.8, hy + 5.6);
  ctx.bezierCurveTo(KX + 1.9, KY - 11, KX + 1.6, KY - 6, KX + 1.2, KY - 1);
  line(0.3, "#c9d6ea", 0.9);
  disc(ctx, hx + 2.1, hy + 6.6, 0.35, "#e8eef8");
  // hem band
  ctx.beginPath();
  ctx.moveTo(KX - 6.2, KY - 1.2);
  ctx.lineTo(KX + 1.5, KY - 1);
  line(0.7, "#22365c");

  // --- legs: thigh up to the knee, shin down to the boot (trousers)
  const knee = { x: KX + 4.4, y: KY - 10.4 };
  ctx.beginPath();
  ctx.moveTo(KX - 2.5, KY - 1.8);
  ctx.quadraticCurveTo(KX + 1, KY - 9.5, knee.x, knee.y);
  line(4.4, ink);
  line(3.6, "#46506b");
  ctx.beginPath();
  ctx.moveTo(knee.x, knee.y);
  ctx.quadraticCurveTo(KX + 6.4, KY - 6, KX + 6.6, KY - 2.4);
  line(4.0, ink);
  line(3.2, "#3d4761");
  // trouser folds + lantern-lit knee
  ctx.beginPath();
  ctx.moveTo(KX + 4.8, KY - 7);
  ctx.lineTo(KX + 6.2, KY - 6.4);
  ctx.moveTo(KX + 5, KY - 5);
  ctx.lineTo(KX + 6.4, KY - 4.6);
  line(0.25, "#232a3d", 0.8);
  disc(ctx, knee.x + 0.9, knee.y + 0.2, 1.3, "rgba(255,170,100,0.35)");

  // --- boot: upper, sole, laces, snow on the toe
  ctx.beginPath();
  ctx.moveTo(KX + 4.9, KY - 3.2);
  ctx.lineTo(KX + 8.1, KY - 3.0);
  ctx.quadraticCurveTo(KX + 10.2, KY - 1.6, KX + 9.6, KY - 0.4);
  ctx.lineTo(KX + 4.6, KY - 0.4);
  ctx.closePath();
  fill("#6b4129");
  line(0.45);
  ctx.beginPath();
  ctx.rect(KX + 4.5, KY - 0.7, 5.3, 0.8);
  fill("#24160e");
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(KX + 5.8 + i * 0.7, KY - 2.9);
    ctx.lineTo(KX + 6.4 + i * 0.7, KY - 2.2);
    line(0.2, "#e9d9b8");
  }
  ctx.beginPath();
  ctx.ellipse(KX + 8.6, KY - 2.1, 1.2, 0.45, -0.3, 0, TAU);
  fill("#f2f7ff");

  // --- arm hugging the knees: sleeve, cuff, mitten with thumb
  ctx.beginPath();
  ctx.moveTo(KX - 0.6, KY - 13);
  ctx.bezierCurveTo(KX + 2.5, KY - 13.5, KX + 6.2, KY - 12.2, KX + 5.6, KY - 9);
  line(3.0, ink);
  line(2.3, "#4a6aa4");
  ctx.beginPath();
  ctx.moveTo(KX + 1.4, KY - 13.6);
  ctx.quadraticCurveTo(KX + 4.2, KY - 13.4, KX + 5.4, KY - 11.6);
  line(0.4, "#9db8e6", 0.8); // moonlit top edge of the sleeve
  disc(ctx, KX + 5.5, KY - 9.6, 1.25, "#e6dccb"); // knitted cuff
  ctx.beginPath();
  ctx.ellipse(KX + 5.4, KY - 8.1, 1.7, 1.4, 0.2, 0, TAU);
  fill("#d8443c");
  line(0.35);
  ctx.beginPath();
  ctx.ellipse(KX + 6.9, KY - 8.9, 0.6, 0.9, -0.5, 0, TAU);
  fill("#c33a33");
  line(0.3);
  ctx.beginPath();
  ctx.moveTo(KX + 4.1, KY - 7.9);
  ctx.lineTo(KX + 6.6, KY - 7.6);
  line(0.3, "#f3ede4");

  // --- scarf: wrapped, striped, tail blowing with a fringe
  ctx.beginPath();
  ctx.ellipse(hx + 0.2, hy + 4.6, 4.1, 1.6, 0, 0, TAU);
  fill("#d8443c");
  line(0.4);
  ctx.save();
  ctx.clip();
  [-2.4, -0.4, 1.6].forEach((dx) => {
    ctx.beginPath();
    ctx.moveTo(hx + dx, hy + 3);
    ctx.lineTo(hx + dx + 0.6, hy + 6.3);
    line(0.45, "#f3ede4", 0.9);
  });
  ctx.restore();
  const wave = Math.sin(loop(t) * 6) * 0.8;
  ctx.beginPath();
  ctx.moveTo(hx - 3, hy + 4.9);
  ctx.quadraticCurveTo(hx - 6, hy + 6.2 + wave, hx - 7.6 + wave, hy + 8.8);
  ctx.lineTo(hx - 6.1 + wave, hy + 9.5);
  ctx.quadraticCurveTo(hx - 4.4, hy + 6.8, hx - 1.8, hy + 5.6);
  ctx.closePath();
  fill("#b8352f");
  line(0.35);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(hx - 7.4 + wave + i * 0.45, hy + 9 + i * 0.18);
    ctx.lineTo(hx - 7.7 + wave + i * 0.45, hy + 10 + i * 0.18);
    line(0.22, "#f3ede4");
  }

  // --- head: face in profile, looking right
  const R = 4.3;
  const skin = ctx.createRadialGradient(hx + 1.8, hy + 0.8, 0.3, hx, hy, R + 0.4);
  skin.addColorStop(0, "#ffe1c4");
  skin.addColorStop(0.55, "#e2a881");
  skin.addColorStop(1, "#8a5238");
  ctx.beginPath();
  ctx.arc(hx, hy, R, 0, TAU);
  fill(skin);
  line(0.5);
  // hair peeking out at the back of the neck and the forehead
  ctx.beginPath();
  ctx.moveTo(hx - R + 0.1, hy - 1.2);
  ctx.quadraticCurveTo(hx - R - 0.3, hy + 1.6, hx - 3.0, hy + 3.0);
  ctx.quadraticCurveTo(hx - 3.0, hy + 1.0, hx - 2.4, hy - 1.2);
  ctx.closePath();
  fill("#4a2c1c");
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(hx + 0.8 + i * 0.8, hy - 2.4);
    ctx.quadraticCurveTo(hx + 1.3 + i * 0.8, hy - 1.7, hx + 1.0 + i * 0.8, hy - 1.3);
    line(0.4, "#4a2c1c");
  }
  // ear, red with cold
  ctx.beginPath();
  ctx.ellipse(hx - 1.2, hy + 0.7, 0.7, 0.95, 0, 0, TAU);
  fill("#d99073");
  line(0.2, "#8a4a38");
  // nose bump, rosy tip
  ctx.beginPath();
  ctx.arc(hx + R - 0.1, hy + 0.7 - up * 0.3, 0.75, -1.2, 1.6);
  fill("#eaa684");
  disc(ctx, hx + R + 0.2, hy + 0.9 - up * 0.3, 0.35, "#ff8f7c", 0.8);
  // eye: dark with a catch-light, lashes; eyebrow
  const ex = hx + 2.3;
  const ey = hy + 0.2 - up * 0.35;
  ctx.beginPath();
  ctx.ellipse(ex, ey, 0.5, 0.65, 0, 0, TAU);
  fill("#160b06");
  disc(ctx, ex + 0.15, ey - 0.2, 0.15, "#ffffff");
  ctx.beginPath();
  ctx.moveTo(ex - 0.5, ey - 0.6);
  ctx.lineTo(ex + 0.6, ey - 0.75);
  line(0.22, "#160b06");
  ctx.beginPath();
  ctx.moveTo(ex - 0.6, ey - 1.25 - up * 0.2);
  ctx.quadraticCurveTo(ex + 0.2, ey - 1.6 - up * 0.2, ex + 0.9, ey - 1.35 - up * 0.2);
  line(0.3, "#4a2c1c");
  // small mouth, cheek
  ctx.beginPath();
  ctx.moveTo(hx + 2.6, hy + 2.3);
  ctx.quadraticCurveTo(hx + 3.1, hy + 2.6, hx + 3.5, hy + 2.3);
  line(0.25, "#8a3f31");
  disc(ctx, hx + 1.7, hy + 1.7, 0.85, "rgba(255,105,95,0.45)");

  // --- beanie: red knit body, folded cream brim, ribs, fluffy pom
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy - 1.4, R + 0.3, Math.PI * 1.0, Math.PI * 2.0);
  ctx.closePath();
  ctx.clip();
  const bg = ctx.createLinearGradient(hx - R, 0, hx + R, 0);
  bg.addColorStop(0, "#ff8b7c");
  bg.addColorStop(0.3, "#c9423a");
  bg.addColorStop(1, "#e88a5a");
  ctx.globalAlpha = 1;
  ctx.fillStyle = bg;
  ctx.fillRect(hx - 6, hy - 6, 12, 6);
  for (let x = hx - 5; x < hx + 5; x += 0.8) {
    ctx.beginPath();
    ctx.moveTo(x, hy - 6);
    ctx.lineTo(x, hy - 0.5);
    line(0.18, "#7a1f1a", 0.7);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.rect(hx - R - 0.4, hy - 2.7, 2 * R + 0.8, 1.4);
  fill("#efe6d6");
  line(0.3, "#8f8574");
  for (let x = hx - R; x < hx + R; x += 0.7) {
    ctx.beginPath();
    ctx.moveTo(x, hy - 2.6);
    ctx.lineTo(x, hy - 1.4);
    line(0.15, "#b9ae9b");
  }
  ctx.beginPath();
  ctx.arc(hx, hy - 1.4, R + 0.3, Math.PI * 1.0, Math.PI * 2.0);
  line(0.45);
  disc(ctx, hx - 0.4, hy - R - 2.1, 1.5, "#f6f2ec");
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    disc(ctx, hx - 0.4 + Math.cos(a) * 1.5, hy - R - 2.1 + Math.sin(a) * 1.5, 0.35, "#ffffff");
  }

  // --- lantern: base, cap, handle, glass with flickering flame
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#2b2119";
  ctx.fillRect(LX - 1.8, KY - 6.9, 3.6, 1.0);
  ctx.fillRect(LX - 2.0, KY - 1.0, 4.0, 1.0);
  ctx.beginPath();
  ctx.arc(LX, KY - 7.2, 1.4, Math.PI, 0);
  line(0.45, "#2b2119");
  ctx.beginPath();
  ctx.rect(LX - 1.5, KY - 5.9, 3.0, 4.9);
  const glass = ctx.createRadialGradient(LX, KY - 3.4, 0.2, LX, KY - 3.4, 2.8);
  glass.addColorStop(0, "#fff7dc");
  glass.addColorStop(0.45, "#ffc25a");
  glass.addColorStop(1, "#c8661f");
  fill(glass, flick(t));
  line(0.4, "#2b2119");
  ctx.beginPath();
  ctx.moveTo(LX, KY - 4.9 - 0.3 * Math.sin(loop(t) * 17));
  ctx.quadraticCurveTo(LX + 0.7, KY - 3.4, LX, KY - 2.6);
  ctx.quadraticCurveTo(LX - 0.7, KY - 3.4, LX, KY - 4.9 - 0.3 * Math.sin(loop(t) * 17));
  fill("#ffffff");
  breath(ctx, t, hx + R + 0.2, hy + 1.8, 1, up);
};

// ---------------------------------------------------------------- shot 1+2+5: the valley
const wideCam = (t: number) => {
  const push = t < 9 ? easeInOut(prog(t, 3.3, 6.9)) : 0;
  const drift = Math.sin(loop(t)) * 2.5;
  return {
    z: 1 + 0.62 * push,
    fx: lerp(CX + drift, KX + 4, push),
    fy: lerp(WH * 0.5, KY - 17, push),
  };
};
const sceneWide = (ctx: CanvasRenderingContext2D, cols: number, t: number) => {
  const cam = wideCam(t);
  const aa = auroraA(t);
  ctx.save();
  applyCamera(ctx, cols, cam.z, cam.fx, cam.fy);
  withAspect(ctx, () => {
    const sky = ctx.createLinearGradient(0, -30, 0, HZ);
    sky.addColorStop(0, "#000000");
    sky.addColorStop(0.7, "#060c18");
    sky.addColorStop(1, "#14223b");
    ctx.globalAlpha = 1;
    ctx.fillStyle = sky;
    ctx.fillRect(-60, -60, COLS + 120, HZ + 61);
  });
  stars(ctx, t, HZ - 10);
  withAspect(ctx, () => {
    moon(ctx, MOON.x, MOON.y, MOON.r);
    aurora(ctx, t, WH * 0.06, 26, aa * 0.75);
    // curtains hanging right above the waterfall, there from the first frame
    const aw = 0.65 + 0.35 * aa;
    aurora(ctx, t + 1.7, HZ - 60, 36, aw, undefined, FALL_X, 24);
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(-60, HZ + 1);
    MOUNTS.forEach((m) => ctx.lineTo(m.x, m.y));
    ctx.lineTo(COLS + 60, HZ + 1);
    ctx.closePath();
    const mt = ctx.createLinearGradient(0, HZ - 30, 0, HZ);
    mt.addColorStop(0, "#b3c6e4");
    mt.addColorStop(0.35, "#5d7397");
    mt.addColorStop(1, "#24324c");
    ctx.fillStyle = mt;
    ctx.fill();
    const field = ctx.createLinearGradient(0, HZ, 0, FIELD_B);
    field.addColorStop(0, "#3a4d6e");
    field.addColorStop(1, "#7f95ba");
    ctx.fillStyle = field;
    ctx.fillRect(-60, HZ, COLS + 120, FIELD_B - HZ + 3);
    waterfall(ctx, t, FALL_X, HZ - 22, HZ + 1, 1);
    glowDisc(ctx, FALL_X, HZ - 14, 18, "90,255,180", 0.28 * aw); // aurora light on the ice
    river(ctx, t, HZ + 0.5, FIELD_B + 6, Math.max(aa, 0.6));
    PINES.forEach((p) => {
      if (Math.abs(p.x - FALL_X) < 36) return;
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#0d1626";
      ctx.beginPath();
      ctx.moveTo(p.x, HZ - p.h);
      ctx.lineTo(p.x + p.w, HZ + 0.5);
      ctx.lineTo(p.x - p.w, HZ + 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#c8d8ee";
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.moveTo(p.x, HZ - p.h);
      ctx.lineTo(p.x + p.w * 0.35, HZ - p.h * 0.6);
      ctx.lineTo(p.x - p.w * 0.35, HZ - p.h * 0.6);
      ctx.closePath();
      ctx.fill();
    });
    const bankY = (x: number) => FIELD_B + 1 - 7 * Math.exp(-Math.pow((x - (TREE_X + KX) / 2) / 26, 2)) + 1.2 * Math.sin(x * 0.12);
    ctx.globalAlpha = 1;
    const bank = ctx.createLinearGradient(0, FIELD_B - 6, 0, WH + 10);
    bank.addColorStop(0, "#c3d3ea");
    bank.addColorStop(0.45, "#8ea4c6");
    bank.addColorStop(1, "#43567a");
    ctx.fillStyle = bank;
    ctx.beginPath();
    ctx.moveTo(-60, bankY(-60));
    for (let x = -60; x <= COLS + 60; x += 2) ctx.lineTo(x, bankY(x));
    ctx.lineTo(COLS + 60, WH + 60);
    ctx.lineTo(-60, WH + 60);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#f4f8ff";
    ctx.lineWidth = 0.9;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    for (let x = -60; x <= COLS + 60; x += 2) {
      if (x === -60) ctx.moveTo(x, bankY(x));
      else ctx.lineTo(x, bankY(x));
    }
    ctx.stroke();
    FOOTPRINTS.forEach((f) => {
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = "#4d6288";
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, 1.3 * f.s, 0.55 * f.s, 0.25, 0, TAU);
      ctx.fill();
    });
    BRANCHES.forEach((b) => {
      const sw = (d: number) => Math.sin(t * 0.9 + d) * 0.1 * d;
      ctx.globalAlpha = 1;
      ctx.strokeStyle = b.d < 2 ? "#8193b2" : "#a2b3d0";
      ctx.lineWidth = Math.max(0.45, b.w);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(b.x0 + sw(b.d - 1), b.y0);
      ctx.lineTo(b.x1 + sw(b.d), b.y1);
      ctx.stroke();
      if (b.d <= 4) {
        ctx.strokeStyle = "#f2f7ff";
        ctx.lineWidth = Math.max(0.35, b.w * 0.38);
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.moveTo(b.x0 + sw(b.d - 1), b.y0 - b.w * 0.45);
        ctx.lineTo(b.x1 + sw(b.d), b.y1 - b.w * 0.45);
        ctx.stroke();
      }
    });
    ctx.save();
    ctx.translate(KX, KY);
    ctx.scale(KS, KS);
    ctx.translate(-KX, -KY);
    kidSide(ctx, t);
    ctx.restore();
  });
  GLINTS.forEach((g) => {
    const tw = Math.pow(Math.max(0, Math.sin(loop(t) * g.k + g.p)), 12);
    dot(ctx, g.x, g.y, "#ffffff", tw);
  });
  ctx.restore();
};

// ---------------------------------------------------------------- shot 3: low angle, from behind
const sceneBehind = (ctx: CanvasRenderingContext2D, cols: number, t: number) => {
  const k = prog(t, CUT_BEHIND[0], CUT_MACRO[1]);
  const z = lerp(1.08, 1.0, easeInOut(k));
  const fy = lerp(WH * 0.56, WH * 0.47, easeInOut(k)); // slow tilt up to the sky
  const aa = auroraA(t);
  const HB = WH * 0.8;
  const kx = COLS * 0.43;
  const ky = WH * 0.9;
  ctx.save();
  applyCamera(ctx, cols, z, CX, fy);
  withAspect(ctx, () => {
    const sky = ctx.createLinearGradient(0, -40, 0, HB);
    sky.addColorStop(0, "#000000");
    sky.addColorStop(0.6, "#071020");
    sky.addColorStop(1, "#1b2f4c");
    ctx.globalAlpha = 1;
    ctx.fillStyle = sky;
    ctx.fillRect(-60, -60, COLS + 120, HB + 61);
  });
  stars(ctx, t, HB - 12);
  withAspect(ctx, () => {
    moon(ctx, COLS * 0.82, WH * 0.12, 9);
    aurora(ctx, t, -WH * 0.02, 50, aa);
    aurora(ctx, t + 3, WH * 0.12, 30, aa * 0.55);
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(-60, HB + 1);
    MOUNTS.forEach((m, i) => ctx.lineTo(m.x, HB - (HZ - m.y) * 0.75 + (i % 2) * 2));
    ctx.lineTo(COLS + 60, HB + 1);
    ctx.closePath();
    const mt = ctx.createLinearGradient(0, HB - 26, 0, HB);
    mt.addColorStop(0, "#b8cae6");
    mt.addColorStop(0.35, "#5a7096");
    mt.addColorStop(1, "#22304a");
    ctx.fillStyle = mt;
    ctx.fill();
    aurora(ctx, t + 1.7, HB - 72, 42, Math.max(aa, 0.7), undefined, COLS * 0.75, 20);
    waterfall(ctx, t, COLS * 0.75, HB - 20, HB + 1, 0.95);
    glowDisc(ctx, COLS * 0.75, HB - 12, 16, "90,255,180", 0.3);
    const ice = ctx.createLinearGradient(0, HB, 0, ky);
    ice.addColorStop(0, "#2e4c74");
    ice.addColorStop(1, "#4d6f9c");
    ctx.globalAlpha = 1;
    ctx.fillStyle = ice;
    ctx.fillRect(-60, HB, COLS + 120, ky - HB + 2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-60, HB, COLS + 120, ky - HB);
    ctx.clip();
    aurora(ctx, t, HB - 40, 40, aa * 0.3, HB);
    ctx.restore();
    const bank = ctx.createLinearGradient(0, ky - 3, 0, WH + 10);
    bank.addColorStop(0, "#d5e2f4");
    bank.addColorStop(1, "#6a7fa4");
    ctx.globalAlpha = 1;
    ctx.fillStyle = bank;
    ctx.beginPath();
    ctx.moveTo(-60, ky);
    for (let x = -60; x <= COLS + 60; x += 2) ctx.lineTo(x, ky - 2 * Math.sin(x * 0.05) - 1);
    ctx.lineTo(COLS + 60, WH + 60);
    ctx.lineTo(-60, WH + 60);
    ctx.closePath();
    ctx.fill();
    glowDisc(ctx, COLS * 0.82, WH * 0.97, 30, "255,175,90", 0.8 * flick(t));
    // the kid from behind: puffer jacket, hood with fur, scarf, hair, striped beanie, head tilted up
    const up = 0.6 + 0.4 * easeInOut(prog(t, CUT_BEHIND[0], 8.6));
    const hx = kx + 0.8;
    const hy = WH * 0.58 - up * 2.2;
    const HR = 8.6;
    const ink = "#070a12";
    const stroke = (w: number, c = ink, a = 1) => {
      ctx.globalAlpha = a;
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    };
    const coat = ctx.createLinearGradient(kx - 18, 0, kx + 18, 0);
    coat.addColorStop(0, "#b4cbf2");
    coat.addColorStop(0.14, "#5576b0");
    coat.addColorStop(0.8, "#3e5d96");
    coat.addColorStop(1, "#d8a06e");
    const coatPath = () => {
      ctx.beginPath();
      ctx.moveTo(kx - 6, hy + HR + 0.5);
      ctx.bezierCurveTo(kx - 12, hy + HR + 1.5, kx - 16.5, hy + HR + 5, kx - 17, hy + HR + 13);
      ctx.lineTo(kx - 19, WH + 20);
      ctx.lineTo(kx + 19, WH + 20);
      ctx.lineTo(kx + 17, hy + HR + 13);
      ctx.bezierCurveTo(kx + 16.5, hy + HR + 5, kx + 12, hy + HR + 1.5, kx + 6, hy + HR + 0.5);
      ctx.closePath();
    };
    coatPath();
    ctx.globalAlpha = 1;
    ctx.fillStyle = coat;
    ctx.fill();
    stroke(0.8);
    ctx.save();
    coatPath();
    ctx.clip();
    // quilted puffer channels across the back
    for (let k = 0; k < 6; k++) {
      const yy = hy + HR + 9 + k * 4.2;
      ctx.beginPath();
      ctx.moveTo(kx - 20, yy + 1.2);
      ctx.quadraticCurveTo(kx, yy - 1.2, kx + 20, yy + 1.2);
      stroke(0.45, "#22396a", 0.85);
      ctx.beginPath();
      ctx.moveTo(kx - 20, yy + 2.4);
      ctx.quadraticCurveTo(kx, yy + 0.2, kx + 20, yy + 2.4);
      stroke(0.35, "#7f9fd6", 0.5); // soft highlight on each puff
    }
    // sleeves: seams where the arms hang at the sides
    ctx.beginPath();
    ctx.moveTo(kx - 11.5, hy + HR + 3.5);
    ctx.quadraticCurveTo(kx - 10.5, hy + HR + 14, kx - 11.8, WH);
    ctx.moveTo(kx + 11.5, hy + HR + 3.5);
    ctx.quadraticCurveTo(kx + 10.5, hy + HR + 14, kx + 11.8, WH);
    stroke(0.55, "#1b2d55", 0.9);
    ctx.restore();
    // hood lying on the back, with a fur trim
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#34518a";
    ctx.beginPath();
    ctx.ellipse(kx + 0.4, hy + HR + 5.5, 8.5, 5.2, 0, 0, TAU);
    ctx.fill();
    stroke(0.5);
    ctx.beginPath();
    ctx.ellipse(kx + 0.4, hy + HR + 5.5, 4.6, 2.4, 0, 0, TAU);
    ctx.fillStyle = "#1d2f58";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(kx + 0.4, hy + HR + 5.5, 8.5, 5.2, 0, Math.PI * 1.02, Math.PI * 1.98);
    stroke(1.6, "#e3d8c4");
    stroke(0.6, "#fffaf0", 0.8);
    // scarf: wrapped round the neck, knot tail on the right, stripes + fringe
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#d8443c";
    ctx.beginPath();
    ctx.ellipse(hx, hy + HR + 0.4, 7.2, 2.4, 0, 0, TAU);
    ctx.fill();
    stroke(0.5);
    const wv = Math.sin(t * 3.2) * 1.2;
    ctx.beginPath();
    ctx.moveTo(hx + 4, hy + HR + 1);
    ctx.quadraticCurveTo(hx + 8.5 + wv, hy + HR + 5, hx + 10 + wv, hy + HR + 11);
    ctx.lineTo(hx + 7.2 + wv, hy + HR + 11.5);
    ctx.quadraticCurveTo(hx + 6.4, hy + HR + 6, hx + 2, hy + HR + 2);
    ctx.closePath();
    ctx.fillStyle = "#b8352f";
    ctx.fill();
    stroke(0.45);
    [0.35, 0.65].forEach((f) => {
      ctx.beginPath();
      ctx.moveTo(hx + lerp(4, 10, f) + wv * f - 1.4, hy + HR + lerp(1.5, 11, f));
      ctx.lineTo(hx + lerp(4, 10, f) + wv * f + 1.2, hy + HR + lerp(1.5, 11, f) - 0.2);
      stroke(0.55, "#f3ede4");
    });
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(hx + 7.4 + wv + i * 0.6, hy + HR + 11.4);
      ctx.lineTo(hx + 7.3 + wv + i * 0.6, hy + HR + 12.6);
      stroke(0.3, "#f3ede4");
    }
    // back of the head: hair, ears pink with cold
    ctx.globalAlpha = 1;
    const hair = ctx.createRadialGradient(hx - 2, hy - 1, 1, hx, hy, HR);
    hair.addColorStop(0, "#8a5a3c");
    hair.addColorStop(1, "#4a2c1c");
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(hx, hy + 0.6, HR, 0, TAU);
    ctx.fill();
    stroke(0.6);
    for (let i = 0; i < 9; i++) {
      const x0 = hx - HR + 1.5 + i * 1.75;
      ctx.beginPath();
      ctx.moveTo(x0, hy + 1);
      ctx.quadraticCurveTo(x0 + 0.6, hy + HR * 0.6, x0 + (i % 2 ? 0.8 : -0.4), hy + HR - 0.2);
      stroke(0.35, i % 3 ? "#2e1a10" : "#a06e4a", 0.8);
    }
    [[-1, "#e59a86"], [1, "#f0a888"]].forEach(([sd, c]) => {
      ctx.globalAlpha = 1;
      ctx.fillStyle = c as string;
      ctx.beginPath();
      ctx.ellipse(hx + (sd as number) * (HR - 0.2), hy + 2.2, 1.3, 1.9, 0, 0, TAU);
      ctx.fill();
      stroke(0.35, "#7a3a2c");
    });
    // beanie: knit body with stripes and ribs, folded brim, fluffy pom
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx, hy - 0.4, HR + 0.5, Math.PI * 0.98, Math.PI * 2.02);
    ctx.closePath();
    ctx.clip();
    const bg = ctx.createLinearGradient(hx - HR, 0, hx + HR, 0);
    bg.addColorStop(0, "#ff8f80");
    bg.addColorStop(0.25, "#c63f37");
    bg.addColorStop(0.8, "#a8322c");
    bg.addColorStop(1, "#ffb070");
    ctx.globalAlpha = 1;
    ctx.fillStyle = bg;
    ctx.fillRect(hx - HR - 1, hy - HR - 1.5, 2 * HR + 2, HR + 1.5);
    ctx.fillStyle = "#f3ede4";
    [-6.2, -3.6].forEach((dy) => ctx.fillRect(hx - HR - 1, hy + dy, 2 * HR + 2, 1.0));
    for (let x = hx - HR; x < hx + HR; x += 1.1) {
      ctx.beginPath();
      ctx.moveTo(x, hy - HR - 1);
      ctx.lineTo(x, hy);
      stroke(0.28, "#5e1612", 0.55);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(hx, hy - 0.4, HR + 0.5, Math.PI * 0.98, Math.PI * 2.02);
    stroke(0.6);
    // folded brim band
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#e9dfcd";
    ctx.beginPath();
    ctx.rect(hx - HR - 0.6, hy - 1.6, 2 * HR + 1.2, 2.4);
    ctx.fill();
    stroke(0.4, "#8f8574");
    for (let x = hx - HR; x < hx + HR; x += 0.9) {
      ctx.beginPath();
      ctx.moveTo(x, hy - 1.4);
      ctx.lineTo(x, hy + 0.6);
      stroke(0.18, "#a99e8a", 0.8);
    }
    disc(ctx, hx - 0.3, hy - HR - 2.2, 2.6, "#f6f2ec");
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      disc(ctx, hx - 0.3 + Math.cos(a) * 2.5, hy - HR - 2.2 + Math.sin(a) * 2.5, 0.55, "#ffffff");
    }
    glowDisc(ctx, hx - 1.2, hy - HR - 3, 2.2, "255,255,255", 0.6);
    breath(ctx, t, hx + 3, hy - HR - 1, 1.6, 1);
    // snow drift in front of the kid, hiding where they sit
    const drift = (x: number) => WH * 0.8 + 3 * Math.sin(x * 0.07 + 1) + 2 * Math.sin(x * 0.19);
    const dg = ctx.createLinearGradient(0, WH * 0.84, 0, WH);
    dg.addColorStop(0, "#e8f0fb");
    dg.addColorStop(1, "#8193b6");
    ctx.globalAlpha = 1;
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.moveTo(-60, drift(-60));
    for (let x = -60; x <= COLS + 60; x += 2) ctx.lineTo(x, drift(x));
    ctx.lineTo(COLS + 60, WH + 60);
    ctx.lineTo(-60, WH + 60);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let x = -60; x <= COLS + 60; x += 2) {
      if (x === -60) ctx.moveTo(x, drift(x));
      else ctx.lineTo(x, drift(x));
    }
    ctx.stroke();
    glowDisc(ctx, COLS * 0.82, WH * 0.95, 26, "255,175,90", 0.6 * flick(t));
    // bare branches reaching in from the top left, snow on top
    ctx.lineCap = "round";
    const twig = (pts: number[][], w: number) => {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#56647e";
      ctx.lineWidth = w;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.strokeStyle = "#e9f1ff";
      ctx.lineWidth = w * 0.35;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y - w * 0.45) : ctx.moveTo(x, y - w * 0.45)));
      ctx.stroke();
    };
    const sw = Math.sin(t * 0.8) * 0.6;
    twig([[-8, -10], [10, 8 + sw], [26, 14 + sw], [40, 15 + sw]], 3.2);
    twig([[10, 8 + sw], [16, 24 + sw], [20, 34 + sw]], 1.8);
    twig([[26, 14 + sw], [34, 6 + sw], [44, 3 + sw]], 1.4);
    twig([[-8, 30], [6, 34 + sw], [14, 44 + sw]], 2.2);
  });
  ctx.restore();
};

// ---------------------------------------------------------------- shot 4: close-up, one snowflake
const snowflake = (ctx: CanvasRenderingContext2D, x: number, y: number, L: number, rot: number, a: number) => {
  ctx.globalAlpha = a;
  ctx.strokeStyle = "#f2fdff";
  ctx.lineCap = "round";
  for (let k = 0; k < 6; k++) {
    const ang = rot + (k / 6) * TAU;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ca * L, y + sa * L);
    ctx.stroke();
    [[0.35, 0.36], [0.6, 0.27], [0.82, 0.15]].forEach(([f, bl]) => {
      const bx = x + ca * L * f;
      const by = y + sa * L * f;
      for (const side of [-1, 1]) {
        const ba = ang + side * (Math.PI / 3);
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ba) * L * bl, by + Math.sin(ba) * L * bl);
        ctx.stroke();
      }
    });
  }
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (let k = 0; k <= 6; k++) {
    const ang = rot + (k / 6) * TAU;
    const px = x + Math.cos(ang) * L * 0.2;
    const py = y + Math.sin(ang) * L * 0.2;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
};
const sceneMacro = (ctx: CanvasRenderingContext2D, cols: number, t: number) => {
  const k = prog(t, CUT_MACRO[0], CUT_WIDE[1]);
  const z = lerp(1.0, 1.14, easeInOut(k));
  const mx = CX - 4;
  const my = WH * 0.8;
  ctx.save();
  applyCamera(ctx, cols, z, CX, WH * 0.55);
  withAspect(ctx, () => {
    const bg = ctx.createLinearGradient(0, 0, 0, WH);
    bg.addColorStop(0, "#02040a");
    bg.addColorStop(1, "#0c1526");
    ctx.globalAlpha = 1;
    ctx.fillStyle = bg;
    ctx.fillRect(-60, -60, COLS + 120, WH + 120);
    BOKEH.forEach((b) => {
      const x = b.x + b.vx * (t - CUT_MACRO[0]);
      glowDisc(ctx, x, b.y, b.rr, b.warm ? "255,170,90" : "150,190,255", b.a * 1.6);
    });
    glowDisc(ctx, COLS * 0.9, WH * 0.7, 40, "255,160,80", 0.55 * flick(t));
    const shape = () => {
      ctx.beginPath();
      ctx.ellipse(mx, my, 30, 19, -0.08, 0, TAU);
    };
    const knit = ctx.createLinearGradient(mx - 32, my - 17, mx + 32, my + 17);
    knit.addColorStop(0, "#ff9a86");
    knit.addColorStop(0.2, "#d4433b");
    knit.addColorStop(0.7, "#a7302a");
    knit.addColorStop(1, "#ffb067");
    ctx.globalAlpha = 1;
    ctx.fillStyle = knit;
    shape();
    ctx.fill();
    ctx.save();
    shape();
    ctx.clip();
    ctx.strokeStyle = "#4a0c0a";
    ctx.lineWidth = 0.75;
    ctx.globalAlpha = 0.85;
    for (let yy = my - 18; yy < my + 18; yy += 2.6) {
      for (let xx = mx - 34; xx < mx + 34; xx += 2.4) {
        ctx.beginPath();
        ctx.moveTo(xx, yy);
        ctx.lineTo(xx + 1.2, yy + 1.8);
        ctx.lineTo(xx + 2.4, yy);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = "#efe6da";
    ctx.fillRect(mx - 34, my + 3, 68, 2.4);
    ctx.fillRect(mx - 34, my + 7, 68, 1.2);
    ctx.restore();
    shape();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#1a0605";
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = "#c13b34";
    ctx.beginPath();
    ctx.ellipse(mx - 24, my - 15, 6.5, 11, -0.45, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#e9e0d2";
    ctx.beginPath();
    ctx.ellipse(mx + 30, my + 8, 8, 14, -0.25, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = "#9c9282";
    ctx.lineWidth = 0.5;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(mx + 30 + i * 2.2, my - 5);
      ctx.lineTo(mx + 30 + i * 2.2 + 1.5, my + 21);
      ctx.stroke();
    }
    [[-14, -6], [8, -9], [18, 2], [-4, 6]].forEach(([dx, dy]) => glowDisc(ctx, mx + dx, my + dy, 1.4, "230,245,255", 0.8));
    const fp = prog(t, FLAKE_FALL[0], FLAKE_FALL[1]);
    const e = easeOut(fp);
    const fx = lerp(mx + 22, mx + 2, e) + Math.sin(t * 4) * 5 * (1 - e);
    const fyy = lerp(WH * 0.05, my - 11, e);
    const landed = fp >= 1;
    const glow = landed ? gauss(t, FLAKE_FALL[1] + 0.35, 0.5) * 0.9 + 0.25 : 0;
    const melt = landed ? 1 - 0.18 * prog(t, FLAKE_FALL[1] + 0.6, CUT_WIDE[1]) : 1;
    if (t >= FLAKE_FALL[0] - 0.2) {
      if (glow > 0) {
        glowDisc(ctx, fx, fyy, 22, "150,230,255", glow * 0.8);
        ctx.globalAlpha = glow * 0.7;
        ctx.strokeStyle = "#dff7ff";
        ctx.lineWidth = 0.5;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + 0.2;
          ctx.beginPath();
          ctx.moveTo(fx + Math.cos(a) * 14, fyy + Math.sin(a) * 14);
          ctx.lineTo(fx + Math.cos(a) * (18 + glow * 8), fyy + Math.sin(a) * (18 + glow * 8));
          ctx.stroke();
        }
      }
      const rot = landed ? 0.3 + (t - FLAKE_FALL[1]) * 0.05 : t * 1.4;
      snowflake(ctx, fx, fyy, 18 * melt, rot, 1);
      glowDisc(ctx, fx, fyy, 2.4, "255,255,255", 0.9);
    }
  });
  ctx.restore();
};

// ---------------------------------------------------------------- compositing the shots
const bufs: Record<string, HTMLCanvasElement> = {};
const buffer = (key: string, cols: number, rows: number) => {
  let c = bufs[key];
  if (!c || c.width !== cols || c.height !== rows) {
    c = document.createElement("canvas");
    c.width = cols;
    c.height = rows;
    bufs[key] = c;
  }
  const x = c.getContext("2d")!;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalAlpha = 1;
  x.fillStyle = "#000";
  x.fillRect(0, 0, cols, rows);
  return { c, x };
};
type Scene = (ctx: CanvasRenderingContext2D, cols: number, t: number) => void;
const shotAt = (t: number): { a: Scene; b?: Scene; m: number } => {
  if (t < CUT_BEHIND[0]) return { a: sceneWide, m: 0 };
  if (t < CUT_BEHIND[1]) return { a: sceneWide, b: sceneBehind, m: easeInOut(prog(t, CUT_BEHIND[0], CUT_BEHIND[1])) };
  if (t < CUT_MACRO[0]) return { a: sceneBehind, m: 0 };
  if (t < CUT_MACRO[1]) return { a: sceneBehind, b: sceneMacro, m: easeInOut(prog(t, CUT_MACRO[0], CUT_MACRO[1])) };
  if (t < CUT_WIDE[0]) return { a: sceneMacro, m: 0 };
  if (t < CUT_WIDE[1]) return { a: sceneMacro, b: sceneWide, m: easeInOut(prog(t, CUT_WIDE[0], CUT_WIDE[1])) };
  return { a: sceneWide, m: 0 };
};

const drawScene: DrawFn = (ctx, cols, rows, t) => {
  const s = shotAt(t);
  if (!s.b) {
    s.a(ctx, cols, t);
  } else {
    // buffers match the real canvas, so the 6x backdrop stays sharp during cross-fades
    const tf = ctx.getTransform();
    const A = buffer("a", ctx.canvas.width, ctx.canvas.height);
    const Bf = buffer("b", ctx.canvas.width, ctx.canvas.height);
    A.x.setTransform(tf);
    Bf.x.setTransform(tf);
    s.a(A.x, cols, t);
    s.b(Bf.x, cols, t);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(A.c, 0, 0);
    ctx.globalAlpha = s.m;
    ctx.drawImage(Bf.c, 0, 0);
    ctx.restore();
  }
  // falling snow over every shot; thicker at the loop point and on each cut
  const env = Math.max(stormEnv(t), 0.55 * flurry(t));
  const macro = t > CUT_MACRO[0] && t < CUT_WIDE[1] ? 0.5 : 1;
  const flakes = (list: typeof SNOW, alpha: number) => {
    if (alpha <= 0.01) return;
    list.forEach((f) => {
      const y = (f.y + (f.k * WH * t) / DURATION) % WH;
      const x = f.x + Math.sin(loop(t) * 2 + f.p + y * 0.05) * f.sw;
      const b = f.b * alpha * (f.near ? 1.5 : 0.8);
      dot(ctx, x, y, f.near ? "#ffffff" : "#b9cdee", b);
      if (f.near) {
        dot(ctx, x + 1, y, "#eef4ff", b * 0.6);
        dot(ctx, x, y + ASPECT, "#eef4ff", b * 0.5);
      }
    });
  };
  flakes(SNOW, macro);
  flakes(STORM, env);
  if (env > 0.02) {
    ctx.globalAlpha = env * 0.18;
    ctx.fillStyle = "#c8d6ea";
    ctx.fillRect(0, 0, cols, rows);
  }
  ctx.globalAlpha = 1;
};

const flakeCount = (t: number) => {
  const env = Math.max(stormEnv(t), 0.55 * flurry(t));
  return SNOW.length + Math.round(STORM.length * env) + (t > FLAKE_FALL[0] ? 1 : 0);
};

// ---------------------------------------------------------------- code shown
export const CODE = `NIGHT = dict(temp=-12, wind=0.2, company=None)

def valley(t):
    sky(top=INK, horizon=FROST); moon(halo=4.2)
    waterfall(cliff, frozen=0.95, still_running=1)
    river(from_=waterfall, to=shore, ice=GLOSS)
    pines(along=shore); footprints(count=11)

def tree(x, y, angle, length, depth=0):
    branch(x, y, angle, length, snow=depth <= 4)
    if depth < 6:
        for a in split(angle, spread=0.6):
            tree(*tip, a, length * 0.7, depth + 1)

def kid(t):
    sit(under=tree, hugging=KNEES)
    breathe(every=2.5)
    lantern(warm=True)

def from_behind(t):
    camera(low=True, tilt_up=0.09)
    aurora(curtains=2, reflect_on=ice)
    kid.look_up()

def one_snowflake(t):
    arms = [branch(60 * k, sides=3) for k in range(6)]
    fall(to=mitten, at=10.55); glow(for_s=1.4)

shots = [wide(0), push(3.3), behind(7), close(10.5), wide(13)]
for frame in range(450):
    t = frame / 30
    draw(shot(t, shots), snow(t))
    write(to_ascii(frame, ramp=" .:-=+*#%@"))
`;
const CODE_START = 0.25;
const CPS = CODE.length / (DURATION - 1.0 - CODE_START);

const stateWord = (t: number) => {
  if (t < 1.6) return "snowing";
  if (t < 5.2) return "settling";
  if (t < CUT_BEHIND[1]) return "looking up";
  if (t < CUT_MACRO[1]) return "the quiet";
  if (t < CUT_WIDE[0]) return "one snowflake";
  return "snowing";
};

// ---------------------------------------------------------------- message overlay
const Message: React.FC<{ t: number }> = ({ t }) => {
  const a = prog(t, MESSAGE[0], MESSAGE[0] + 0.8) * (1 - prog(t, MESSAGE[1] - 0.6, MESSAGE[1]));
  if (a <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        top: ART_H * 0.24,
        left: 0,
        right: 0,
        textAlign: "center",
        fontFamily: serif,
        fontStyle: "italic",
        fontSize: 96,
        lineHeight: "108px",
        color: "#f3f7ff",
        opacity: a,
        transform: `translateY(${(1 - a) * 14}px)`,
        textShadow: "0 0 30px rgba(0,0,0,0.9), 0 0 26px rgba(120,200,255,0.55), 0 0 4px rgba(255,255,255,0.6)",
      }}
    >
      <div>Some nights,</div>
      <div>the quiet is enough.</div>
    </div>
  );
};

// ---------------------------------------------------------------- composition
export const Solitude: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const typed = CODE.slice(0, typedChars(t, CODE_START, CPS)).split("\n").length;
  const codeH = H - ART_H - STATUS_H - TAB_H;

  return (
    <CodeArtLayout
      split={SPLIT}
      fontFamily={mono}
      fileName="solitude.py"
      status={[
        WATERMARK,
        `night  ${stateWord(t)}   temp -12°C`,
        `snowflakes  ${flakeCount(t).toLocaleString("en-US")}   company  just me   line ${typed}`,
      ]}
      art={
        <AsciiPanel
          width={W}
          height={ART_H}
          cols={COLS}
          cellAspect={ASPECT}
          draw={drawScene}
          fontFamily={mono}
          fontWeight={700}
          ramp={" .:-=+*#%@"}
          glow={0.45}
          glowRadius={12}
          shimmer={0}
          threshold={0.07}
          backdrop={0.78}
          backdropScale={6}
          colourBoost={0.55}
          grade="saturate(1.45) contrast(1.18) brightness(1.06)"
        />
      }
      overlay={<Message t={t} />}
      code={<CodePanel code={CODE} width={W} height={codeH} fontFamily={mono} fontSize={23} start={CODE_START} cps={CPS} startLine={1} />}
    />
  );
};
