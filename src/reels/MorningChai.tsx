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
 * "Good morning, you."  15 s, loops.
 * 1 kettle close-up, steam whistles (0-2.3) -> 2 wide sunrise window, a sparrow
 * hops onto the sill (2.3-5.3) -> 3 close-up, chai poured from height into the
 * tumbler, froth rises (5.3-9.3) -> 4 macro, the steam curls into a heart
 * (9.3-12.6) -> 5 wide, the sparrow sips and flies off (12.6-14.3) -> kettle.
 */
export const DURATION = 15;
const CUT_WIDE1 = [2.0, 2.6] as const;
const CUT_POUR = [5.0, 5.6] as const;
const CUT_MACRO = [9.0, 9.6] as const;
const CUT_WIDE2 = [12.4, 13.0] as const;
const CUT_KETTLE = [14.25, 15.0] as const;
const POUR = [5.7, 8.4] as const;
const HEART = [9.9, 11.0] as const; // steam gathers into the heart
const HEART_OUT = [12.0, 12.7] as const;
const MESSAGE = [10.4, 12.55] as const;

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
const frac = (x: number) => x - Math.floor(x);

// wide-shot geography
const WIN = { x0: 13, x1: 155, y0: 9, y1: WH * 0.83 }; // window opening
const SILL = WIN.y1; // top face of the stone sill
const SKYLINE = WH * 0.56;
const SUN_X = COLS * 0.66;
const TUM_X = COLS * 0.6; // the steel tumbler on the sill
const POT_X = COLS * 0.15;
const DIYA_X = COLS * 0.33;
const SPARROW_X = COLS * 0.44;

// ---------------------------------------------------------------- seeded scene data
const r = rng(2212 + 7);
const MOTES = Array.from({ length: 120 }, () => ({
  x: r() * COLS,
  y: r() * WH,
  k: 1 + Math.floor(r() * 2),
  p: r() * TAU,
  b: 0.25 + r() * 0.5,
  big: r() < 0.15,
}));
const FAR = Array.from({ length: 26 }, (_, k) => ({
  x: (k / 25) * (COLS + 20) - 10 + (r() - 0.5) * 3,
  w: 5 + r() * 6,
  h: 14 + r() * 26,
}));
const MID = Array.from({ length: 16 }, (_, k) => ({
  x: (k / 15) * (COLS + 24) - 12 + (r() - 0.5) * 4,
  w: 8 + r() * 8,
  h: 10 + r() * 16,
  lit: Array.from({ length: 24 }, () => r()),
}));
const ROOFS = [
  { x: 6, w: 46, y: SKYLINE + 30, tank: [20, 38] as number[], line: true },
  { x: 50, w: 40, y: SKYLINE + 22, tank: [66] as number[], line: false },
  { x: 88, w: 38, y: SKYLINE + 33, tank: [112] as number[], line: true },
  { x: 124, w: 46, y: SKYLINE + 25, tank: [134, 152] as number[], line: false },
];
const CLOTHES = [
  { u: 0.12, w: 4, h: 6, c: "#e5383b" },
  { u: 0.3, w: 5, h: 4, c: "#ffd23f" },
  { u: 0.5, w: 3.5, h: 7, c: "#3a86ff" },
  { u: 0.68, w: 6, h: 5, c: "#ff7aa2" },
  { u: 0.86, w: 3.5, h: 5, c: "#f1f1f1" },
];
const BIRDS = Array.from({ length: 7 }, (_, k) => ({ dx: (k % 4) * 5 + r() * 2, dy: Math.floor(k / 2) * 3 + r() * 1.5, p: r() * TAU }));
const MARIGOLDS = [
  { x: -7, y: -30, rr: 4.6 },
  { x: 2, y: -37, rr: 5.2 },
  { x: 9, y: -28, rr: 4.2 },
  { x: -2, y: -22, rr: 3.6 },
  { x: 13, y: -36, rr: 3.4 },
  { x: -11, y: -40, rr: 3.2 },
];
const BOKEH = Array.from({ length: 22 }, (_, k) => ({
  x: r() * COLS,
  y: r() * WH * 0.8,
  rr: 5 + r() * 12,
  hue: k % 3,
  a: 0.22 + r() * 0.35,
  vx: (r() - 0.5) * 1.6,
}));
const TILES = 9;
const BUBBLES = Array.from({ length: 60 }, () => ({ a: r() * TAU, d: Math.sqrt(r()), rr: 0.4 + r() * 1.3, p: r() * TAU }));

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
  ctx.arc(x, y, Math.max(0.01, rr), 0, TAU);
  ctx.fill();
};
const ell = (ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, a = 1, rot = 0) => {
  ctx.globalAlpha = a;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU);
  ctx.fill();
};
const glowDisc = (ctx: CanvasRenderingContext2D, x: number, y: number, rr: number, rgb: string, a: number) => {
  if (a <= 0.01) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
  g.addColorStop(0, `rgba(${rgb},1)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  disc(ctx, x, y, rr, g, a);
};
const rect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string | CanvasGradient, a = 1) => {
  ctx.globalAlpha = a;
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
};
const line = (ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, c: string, w: number, a = 1) => {
  ctx.globalAlpha = a;
  ctx.strokeStyle = c;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
};
const hgrad = (ctx: CanvasRenderingContext2D, x0: number, x1: number, stops: [number, string][]) => {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
};
const vgrad = (ctx: CanvasRenderingContext2D, y0: number, y1: number, stops: [number, string][]) => {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
};
const gauss = (t: number, c: number, w: number) => Math.exp(-Math.pow((t - c) / w, 2));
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
const flick = (t: number, k = 0) => 0.85 + 0.09 * Math.sin(loop(t) * 11 + k) + 0.06 * Math.sin(loop(t) * 29 + k * 2);

// polished steel: bright and dark bands so the metal reads in characters
const STEEL: [number, string][] = [
  [0, "#4f5a68"],
  [0.12, "#a9b6c6"],
  [0.24, "#f4f8fc"],
  [0.33, "#7d8a9a"],
  [0.55, "#c7d2de"],
  [0.72, "#5f6b7a"],
  [0.86, "#ffd9a8"], // sunrise caught on the right edge
  [1, "#6d5a4e"],
];
const BRASS: [number, string][] = [
  [0, "#6b4510"],
  [0.25, "#e0a53a"],
  [0.45, "#fff0b0"],
  [0.6, "#c88a26"],
  [1, "#5a3a0c"],
];

// a soft steam plume: puffs that rise, drift and fade; whole cycles per loop
const steam = (
  ctx: CanvasRenderingContext2D,
  t: number,
  x: number,
  y: number,
  opt: { n: number; rate: number; rise: number; drift: number; r0: number; r1: number; a: number; rgb?: string; sway?: number; dirX?: number },
) => {
  const rgb = opt.rgb ?? "255,250,240";
  for (let i = 0; i < opt.n; i++) {
    const u = frac((opt.rate * t) / DURATION + i / opt.n);
    const sw = Math.sin(u * 5 + i * 1.7 + loop(t) * 2) * (opt.sway ?? 3) * u;
    const px = x + (opt.dirX ?? 0) * u * opt.rise + opt.drift * u * u + sw;
    const py = y - opt.rise * u;
    const rr = lerp(opt.r0, opt.r1, u);
    const a = opt.a * Math.sin(Math.PI * Math.min(1, u * 1.25)) * (1 - u * 0.4);
    glowDisc(ctx, px, py, rr, rgb, a);
  }
};

// ---------------------------------------------------------------- the steel tumbler + davara
const tumbler = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  base: number, // bottom of the tumbler, sits inside the davara
  h: number,
  topW: number,
  fill: number, // 0 empty .. 1 brim, >1 froth dome
  t: number,
  view = 0.18, // how much of the rim ellipse we see (camera height)
) => {
  const botW = topW * 0.82;
  const top = base - h;
  const ry = topW * view;
  // body
  ctx.globalAlpha = 1;
  ctx.fillStyle = hgrad(ctx, cx - topW / 2, cx + topW / 2, STEEL);
  ctx.beginPath();
  ctx.moveTo(cx - topW / 2, top);
  ctx.lineTo(cx + topW / 2, top);
  ctx.lineTo(cx + botW / 2, base);
  ctx.ellipse(cx, base, botW / 2, ry * 0.8, 0, 0, Math.PI);
  ctx.lineTo(cx - topW / 2, top);
  ctx.fill();
  // rolled rim band and two ribs
  [0.0, 0.07, 0.58].forEach((f, k) => {
    const y = top + h * f + (k === 0 ? 0 : 0);
    const w = lerp(topW, botW, f);
    ctx.globalAlpha = k === 0 ? 0.9 : 0.55;
    ctx.strokeStyle = k === 1 ? "#3c4552" : "#ffffff";
    ctx.lineWidth = k === 0 ? Math.max(0.6, topW * 0.05) : Math.max(0.35, topW * 0.025);
    ctx.beginPath();
    ctx.ellipse(cx, y, w / 2, ry * (1 - f * 0.3), 0, 0, Math.PI);
    ctx.stroke();
  });
  // a long vertical highlight and the window reflected in the steel
  rect(ctx, cx - topW * 0.26, top + h * 0.08, topW * 0.07, h * 0.86, "rgba(255,255,255,0.75)");
  rect(ctx, cx + topW * 0.18, top + h * 0.12, topW * 0.1, h * 0.3, "rgba(255,190,120,0.7)");
  rect(ctx, cx + topW * 0.18, top + h * 0.47, topW * 0.1, h * 0.12, "rgba(255,150,90,0.5)");
  // the mouth: chai inside, seen from slightly above
  ell(ctx, cx, top, topW / 2, ry, "#2c2622");
  ell(ctx, cx, top, topW / 2 - topW * 0.03, ry * 0.86, "#5a3a24");
  if (fill > 0.05) {
    const lvl = Math.min(1, fill);
    const sy = top + (1 - lvl) * ry * 0.9;
    const sw = topW / 2 - topW * 0.04;
    const cg = ctx.createRadialGradient(cx - sw * 0.3, sy - ry * 0.2, 0, cx, sy, sw);
    cg.addColorStop(0, "#f3c48c");
    cg.addColorStop(0.6, "#c98a52");
    cg.addColorStop(1, "#8a5530");
    ell(ctx, cx, sy, sw * (0.85 + 0.15 * lvl), ry * 0.78 * (0.85 + 0.15 * lvl), cg);
    // froth: tiny bubbles over the surface
    BUBBLES.forEach((b) => {
      const bx = cx + Math.cos(b.a + t * 0.3) * b.d * sw * 0.85;
      const by = sy + Math.sin(b.a + t * 0.3) * b.d * ry * 0.7;
      disc(ctx, bx, by, b.rr * topW * 0.012, "#fff3dc", 0.55 * lvl * (0.6 + 0.4 * Math.sin(loop(t) * 3 + b.p)));
    });
  }
  if (fill > 1) {
    // froth dome rising above the rim
    const d = Math.min(1, fill - 1);
    const fg = ctx.createRadialGradient(cx - topW * 0.15, top - ry * 1.2 * d, 0, cx, top, topW * 0.6);
    fg.addColorStop(0, "#fffaf0");
    fg.addColorStop(0.55, "#f4dcb8");
    fg.addColorStop(1, "#c99a6a");
    ctx.globalAlpha = 1;
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(cx, top, topW / 2 - topW * 0.02, ry * 0.9 + topW * 0.22 * d, 0, Math.PI, TAU);
    ctx.ellipse(cx, top, topW / 2 - topW * 0.02, ry * 0.9, 0, 0, Math.PI);
    ctx.fill();
    BUBBLES.forEach((b, k) => {
      if (k % 2) return;
      const bx = cx + Math.cos(b.a) * b.d * topW * 0.42;
      const by = top - Math.abs(Math.sin(b.a)) * b.d * topW * 0.2 * d - ry * 0.3;
      disc(ctx, bx, by, b.rr * topW * 0.02, "#ffffff", 0.7);
      disc(ctx, bx + 0.2, by + 0.2, b.rr * topW * 0.012, "#b98a5c", 0.4);
    });
  }
};

const davara = (ctx: CanvasRenderingContext2D, cx: number, y: number, w: number, view = 0.2) => {
  // a wide shallow steel bowl with a flared lip
  const ry = w * view * 0.5;
  const dh = w * 0.3;
  ctx.globalAlpha = 1;
  ctx.fillStyle = hgrad(ctx, cx - w / 2, cx + w / 2, STEEL);
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, y);
  ctx.bezierCurveTo(cx - w / 2, y + dh * 0.9, cx - w * 0.3, y + dh, cx, y + dh);
  ctx.bezierCurveTo(cx + w * 0.3, y + dh, cx + w / 2, y + dh * 0.9, cx + w / 2, y);
  ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(0.6, w * 0.035);
  ctx.beginPath();
  ctx.ellipse(cx, y, w / 2, ry, 0, 0, Math.PI);
  ctx.stroke();
  ell(ctx, cx, y, w / 2 - w * 0.02, ry * 0.85, "#6b5040", 1);
  ell(ctx, cx, y + ry * 0.15, w / 2 - w * 0.07, ry * 0.6, "#b98250", 0.85);
  rect(ctx, cx - w * 0.38, y + dh * 0.2, w * 0.05, dh * 0.45, "rgba(255,255,255,0.65)");
};

const biscuit = (ctx: CanvasRenderingContext2D, x: number, y: number, rr: number, tilt = 0.45) => {
  ell(ctx, x, y + rr * 0.18, rr, rr * tilt, "#8a5a24");
  const g = ctx.createRadialGradient(x - rr * 0.3, y - rr * 0.2, 0, x, y, rr);
  g.addColorStop(0, "#ffe3a0");
  g.addColorStop(0.7, "#e7aa52");
  g.addColorStop(1, "#b97a2e");
  ell(ctx, x, y, rr, rr * tilt, g);
  ctx.globalAlpha = 0.75;
  ctx.strokeStyle = "#a86a26";
  ctx.lineWidth = rr * 0.06;
  ctx.beginPath();
  ctx.ellipse(x, y, rr * 0.82, rr * tilt * 0.82, 0, 0, TAU);
  ctx.stroke();
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) disc(ctx, x + i * rr * 0.32, y + j * rr * tilt * 0.36, rr * 0.06, "#8a531c", 0.8);
};

const cardamom = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number) => {
  ell(ctx, x, y, 1.6 * s, 0.85 * s, "#7fae4a", 1, rot);
  ell(ctx, x - 0.3 * s, y - 0.25 * s, 0.9 * s, 0.35 * s, "#c4e58a", 0.8, rot);
  line(ctx, x - 1.4 * s * Math.cos(rot), y - 1.4 * s * Math.sin(rot), x + 1.4 * s * Math.cos(rot), y + 1.4 * s * Math.sin(rot), "#55802e", 0.18 * s, 0.6);
};

// ---------------------------------------------------------------- marigold plant, diya, sparrow
const marigoldFlower = (ctx: CanvasRenderingContext2D, x: number, y: number, rr: number, t: number, k: number) => {
  const sway = Math.sin(loop(t) * 2 + k) * 0.25;
  ell(ctx, x + 0.4, y + 0.6, rr * 1.02, rr * 0.9, "#9a3c00");
  // ruffled layers, outside in
  [
    [1.0, "#ff7a00"],
    [0.8, "#ff9500"],
    [0.6, "#ffb020"],
    [0.4, "#ffc93c"],
  ].forEach(([f, c], layer) => {
    const n = 14 - layer * 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + layer * 0.4 + sway;
      const pr = rr * (f as number);
      ell(ctx, x + Math.cos(a) * pr * 0.55, y + Math.sin(a) * pr * 0.5, pr * 0.42, pr * 0.3, c as string, 1, a);
    }
  });
  disc(ctx, x - rr * 0.25, y - rr * 0.25, rr * 0.25, "#fff1a8", 0.9);
  disc(ctx, x, y, rr * 0.12, "#b85a00", 0.9);
};
const marigoldPot = (ctx: CanvasRenderingContext2D, x: number, y: number, t: number, s: number) => {
  // terracotta pot
  ctx.globalAlpha = 1;
  ctx.fillStyle = hgrad(ctx, x - 11 * s, x + 11 * s, [
    [0, "#6e2a12"],
    [0.3, "#c8562a"],
    [0.5, "#e8794a"],
    [0.85, "#ffb07a"],
    [1, "#7a3014"],
  ]);
  ctx.beginPath();
  ctx.moveTo(x - 11 * s, y - 16 * s);
  ctx.lineTo(x + 11 * s, y - 16 * s);
  ctx.lineTo(x + 8 * s, y);
  ctx.lineTo(x - 8 * s, y);
  ctx.fill();
  rect(ctx, x - 12.5 * s, y - 19 * s, 25 * s, 3.4 * s, hgrad(ctx, x - 12 * s, x + 12 * s, [[0, "#8a3616"], [0.5, "#f08a58"], [0.85, "#ffc090"], [1, "#8a3616"]]));
  line(ctx, x - 9.5 * s, y - 11 * s, x + 9.5 * s, y - 11 * s, "#8a3616", 0.5 * s, 0.7);
  ell(ctx, x, y - 19 * s, 11.5 * s, 1.4 * s, "#3a2214");
  // stems + leaves
  MARIGOLDS.forEach((m, k) => {
    const fx = x + m.x * s + Math.sin(loop(t) * 2 + k) * 0.4;
    const fy = y - 19 * s + m.y * s * 0.62;
    line(ctx, x + m.x * s * 0.3, y - 19 * s, fx, fy, "#3d7a2a", 0.8 * s);
    [0.35, 0.65].forEach((f, j) => {
      const lx = lerp(x + m.x * s * 0.3, fx, f);
      const ly = lerp(y - 19 * s, fy, f);
      const side = (k + j) % 2 ? 1 : -1;
      ell(ctx, lx + side * 2.6 * s, ly - 0.6 * s, 3 * s, 1.1 * s, "#4f9a34", 1, side * 0.5);
      ell(ctx, lx + side * 2.3 * s, ly - 0.9 * s, 2 * s, 0.4 * s, "#a6dc6e", 0.8, side * 0.5);
    });
  });
  MARIGOLDS.forEach((m, k) => {
    const fx = x + m.x * s + Math.sin(loop(t) * 2 + k) * 0.4;
    const fy = y - 19 * s + m.y * s * 0.62;
    marigoldFlower(ctx, fx, fy, m.rr * s, t, k);
  });
};

const diya = (ctx: CanvasRenderingContext2D, x: number, y: number, t: number, s: number) => {
  const f = flick(t, 1.3);
  glowDisc(ctx, x, y - 7 * s, 16 * s, "255,170,60", 0.45 * f);
  // brass bowl with a pinched spout
  ctx.globalAlpha = 1;
  ctx.fillStyle = hgrad(ctx, x - 6 * s, x + 6 * s, BRASS);
  ctx.beginPath();
  ctx.moveTo(x - 6 * s, y - 3 * s);
  ctx.quadraticCurveTo(x - 5 * s, y, x, y);
  ctx.quadraticCurveTo(x + 5 * s, y, x + 6.5 * s, y - 3.4 * s);
  ctx.lineTo(x + 3 * s, y - 3.2 * s);
  ctx.closePath();
  ctx.fill();
  ell(ctx, x - 0.5 * s, y - 3.1 * s, 5.6 * s, 0.9 * s, "#5a3a0c");
  ell(ctx, x - 0.5 * s, y - 3.1 * s, 4.6 * s, 0.55 * s, "#e0a53a");
  // brass stand
  rect(ctx, x - 1.2 * s, y, 2.4 * s, 1.6 * s, "#b17a22");
  ell(ctx, x, y + 1.8 * s, 3.8 * s, 0.8 * s, hgrad(ctx, x - 4 * s, x + 4 * s, BRASS));
  // wick and flame
  line(ctx, x + 4.6 * s, y - 3.4 * s, x + 5.2 * s, y - 4.6 * s, "#2a1a0a", 0.4 * s);
  const fx = x + 5.2 * s + Math.sin(loop(t) * 13) * 0.25 * s;
  const fy = y - 4.4 * s;
  const fh = 5.2 * s * f;
  const fg = ctx.createRadialGradient(fx, fy - fh * 0.3, 0, fx, fy - fh * 0.3, fh);
  fg.addColorStop(0, "#ffffff");
  fg.addColorStop(0.35, "#fff1a0");
  fg.addColorStop(0.7, "#ff9a1f");
  fg.addColorStop(1, "rgba(255,80,0,0)");
  ctx.globalAlpha = 1;
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(fx, fy - fh);
  ctx.quadraticCurveTo(fx + 1.6 * s, fy - fh * 0.3, fx, fy + 0.4 * s);
  ctx.quadraticCurveTo(fx - 1.6 * s, fy - fh * 0.3, fx, fy - fh);
  ctx.fill();
  disc(ctx, fx, fy - 0.4 * s, 0.6 * s, "#7ab8ff", 0.8);
};

type SparrowPose = { x: number; y: number; s: number; hop: number; peck: number; fly: number; face: 1 | -1 };
const sparrow = (ctx: CanvasRenderingContext2D, t: number, p: SparrowPose) => {
  const { s } = p;
  ctx.save();
  ctx.translate(p.x, p.y - p.hop);
  ctx.scale(p.face * s, s);
  // shadow on the sill when standing
  if (p.fly < 0.2) ell(ctx, 0, p.hop / s + 0.3, 4.2, 0.7, "#3a2418", 0.35 * (1 - p.hop / 6));
  const body = -3.4;
  const tilt = p.peck * 0.5 - p.fly * 0.25;
  ctx.rotate(tilt);
  // tail
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#5a3a22";
  ctx.beginPath();
  ctx.moveTo(-3.4, body - 0.2);
  ctx.lineTo(-7.6, body - 2.2);
  ctx.lineTo(-7.2, body - 0.6);
  ctx.lineTo(-3.2, body + 0.9);
  ctx.fill();
  line(ctx, -4.5, body - 0.4, -7.2, body - 1.6, "#a27a52", 0.25);
  // legs
  if (p.fly < 0.5) {
    line(ctx, -0.4, body + 2.4, -0.8, 0, "#c79a7a", 0.35);
    line(ctx, 0.9, body + 2.4, 0.9, 0, "#c79a7a", 0.35);
    line(ctx, -1.6, 0, 0.4, 0, "#c79a7a", 0.3);
    line(ctx, 0.1, 0, 1.9, 0, "#c79a7a", 0.3);
  }
  // body: warm brown back, pale grey belly
  ell(ctx, 0, body, 4.1, 2.9, "#8b5a34");
  ell(ctx, 0.6, body + 1.1, 3.4, 1.8, "#d9cfc2");
  ell(ctx, 1.4, body + 0.6, 1.8, 1.2, "#f2ebe0", 0.8);
  // wing with dark streaks and a white bar
  const flap = p.fly > 0 ? Math.sin(t * 40) : 0;
  ctx.save();
  ctx.translate(-0.6, body - 0.8);
  ctx.rotate(-0.15 - flap * 0.9 * p.fly);
  ell(ctx, -0.6, flap * -1.5 * p.fly, 3.4, 1.7 + Math.abs(flap) * 1.2 * p.fly, "#6e4426");
  [-1.8, -0.6, 0.6].forEach((dx) => line(ctx, dx, -0.9, dx - 1.2, 0.9, "#2e1a0c", 0.35, 0.9));
  line(ctx, -2.4, 0.1, 1.2, -0.2, "#f4efe6", 0.35, 0.9);
  ell(ctx, 0.3, -0.8, 1.6, 0.5, "#c08452", 0.8);
  ctx.restore();
  // head: grey crown, chestnut nape, pale cheek, black bib, eye with catch-light
  const hx = 3.6 + p.peck * 0.8;
  const hy = body - 2.2 + p.peck * 2.4;
  ell(ctx, hx - 0.8, hy + 0.6, 1.6, 1.3, "#9a6a3c");
  disc(ctx, hx, hy, 1.95, "#8a5a32");
  ell(ctx, hx - 0.2, hy - 1.0, 1.6, 0.9, "#8d8f94");
  ell(ctx, hx - 1.3, hy - 0.1, 0.9, 1.3, "#a5582a");
  ell(ctx, hx + 0.5, hy + 0.5, 1.1, 0.8, "#e9e4dc");
  ell(ctx, hx + 0.6, hy + 1.6, 0.9, 1.0, "#1f1a18");
  disc(ctx, hx + 0.7, hy - 0.4, 0.42, "#0c0a0a");
  disc(ctx, hx + 0.85, hy - 0.55, 0.14, "#ffffff");
  // beak
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#3a2a22";
  ctx.beginPath();
  ctx.moveTo(hx + 1.6, hy - 0.2);
  ctx.lineTo(hx + 3.0, hy + 0.3);
  ctx.lineTo(hx + 1.6, hy + 0.7);
  ctx.fill();
  // rim light from the sun behind
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = "#ffcf8a";
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.arc(hx, hy, 2.0, -1.9, -0.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, body, 4.1, 2.9, 0, -2.6, -0.6);
  ctx.stroke();
  ctx.restore();
};

// where the sparrow is at time t (both wide shots share one timeline)
const sparrowPose = (t: number): SparrowPose | null => {
  const base = { s: 1.9, y: SILL + 1.2, peck: 0, fly: 0, face: -1 as 1 | -1, hop: 0 };
  if (t < 3.0) return null;
  if (t < 4.3) {
    // three hops in from the right edge of the sill
    const u = prog(t, 3.0, 4.3);
    const x = lerp(WIN.x1 + 10, SPARROW_X + 10, easeOut(u));
    const hop = Math.abs(Math.sin(u * Math.PI * 3)) * 7 * (1 - u * 0.4);
    return { ...base, x, hop };
  }
  if (t < 9.5) {
    const tw = Math.max(0, Math.sin((t - 4.3) * 4)) * gauss(t, 4.8, 0.3);
    return { ...base, x: SPARROW_X + 10, peck: tw * 0.3 };
  }
  if (t < 13.0) return { ...base, x: SPARROW_X + 4, face: 1 };
  if (t < 13.7) {
    // dips its beak into the davara twice
    const u = prog(t, 13.0, 13.7);
    return { ...base, x: SPARROW_X + 4, face: 1, peck: Math.pow(Math.sin(u * Math.PI * 2), 2) };
  }
  if (t < 14.6) {
    const u = prog(t, 13.75, 14.6);
    return {
      ...base,
      x: SPARROW_X + 4 - 70 * u * u,
      y: SILL + 1.2 - 90 * Math.pow(u, 1.4),
      face: -1,
      fly: Math.min(1, u * 4),
      hop: 0,
    };
  }
  return null;
};

// ---------------------------------------------------------------- shot 2/5: the wide window
const wideCam = (t: number) => {
  const push = t > 3.6 && t < 9 ? easeInOut(prog(t, 3.8, 5.6)) : 0;
  const drift = Math.sin(loop(t)) * 1.5;
  return {
    z: 1.1 + 1.05 * push,
    fx: lerp(CX + drift, TUM_X, push),
    fy: lerp(WH * 0.5, SILL - 16, push),
  };
};
const sunY = (t: number) => lerp(SKYLINE - 12, SKYLINE - 30, easeOut(prog(t, 0, DURATION)));

const sceneWide = (ctx: CanvasRenderingContext2D, cols: number, t: number) => {
  const cam = wideCam(t);
  ctx.save();
  applyCamera(ctx, cols, cam.z, cam.fx, cam.fy);
  withAspect(ctx, () => {
    const sy = sunY(t);
    // ---- sky: navy to violet to pink to orange
    ctx.globalAlpha = 1;
    ctx.fillStyle = vgrad(ctx, WIN.y0, SKYLINE + 10, [
      [0, "#1c2a5e"],
      [0.3, "#5b3f86"],
      [0.55, "#c4558a"],
      [0.78, "#ff8a4c"],
      [1, "#ffd27a"],
    ]);
    ctx.fillRect(WIN.x0 - 2, WIN.y0 - 2, WIN.x1 - WIN.x0 + 4, SILL - WIN.y0 + 4);
    // the sun, low and huge, with a hazy halo
    glowDisc(ctx, SUN_X, sy, 70, "255,170,90", 0.5);
    glowDisc(ctx, SUN_X, sy, 32, "255,215,140", 0.7);
    disc(ctx, SUN_X, sy, 10, "#fff6d8");
    disc(ctx, SUN_X, sy, 8.6, "#ffffff");
    // thin streaks of cloud lit from below
    [
      [WIN.y0 + 24, 40, 70, 0.55],
      [WIN.y0 + 38, 90, 60, 0.5],
      [WIN.y0 + 52, 20, 50, 0.45],
      [SKYLINE - 22, 110, 46, 0.5],
    ].forEach(([y, x, w, a], k) => {
      const xx = x + Math.sin(loop(t) + k) * 2;
      const cg = hgrad(ctx, xx, xx + w, [
        [0, "rgba(255,170,150,0)"],
        [0.3, "rgba(255,190,160,1)"],
        [0.7, "rgba(255,140,120,1)"],
        [1, "rgba(255,140,120,0)"],
      ]);
      ell(ctx, xx + w / 2, y, w / 2, 1.6, cg, a);
      ell(ctx, xx + w / 2 + 3, y + 1.1, w / 2.6, 0.7, "#ffe0b0", a * 0.8);
    });
    // a flock of birds crossing far away
    const bu = frac(t / DURATION + 0.1);
    BIRDS.forEach((b) => {
      const bx = lerp(WIN.x0 - 10, WIN.x1 + 10, bu) + b.dx;
      const by = WIN.y0 + 40 + b.dy - bu * 12;
      const w = Math.sin(t * 14 + b.p) * 0.9;
      line(ctx, bx - 1.6, by - w, bx, by, "#3a1e3c", 0.45, 0.9);
      line(ctx, bx, by, bx + 1.6, by - w, "#3a1e3c", 0.45, 0.9);
    });
    // ---- far towers, hazy pink
    FAR.forEach((f) => {
      const top = SKYLINE - f.h * 0.6;
      rect(ctx, f.x, top, f.w, SKYLINE + 20 - top, "#b8668a", 0.9);
      rect(ctx, f.x + f.w * 0.75, top, f.w * 0.25, SKYLINE + 20 - top, "#e79a8e", 0.6);
    });
    rect(ctx, WIN.x0, SKYLINE - 2, WIN.x1 - WIN.x0, 22, vgrad(ctx, SKYLINE - 2, SKYLINE + 20, [[0, "rgba(255,170,130,0.55)"], [1, "rgba(255,170,130,0)"]]));
    // ---- mid buildings, violet with lit windows and sun on their right faces
    MID.forEach((m) => {
      const top = SKYLINE + 4 - m.h;
      rect(ctx, m.x, top, m.w, 40, "#6a3a64");
      rect(ctx, m.x + m.w * 0.8, top, m.w * 0.2, 40, "#d9795a", 0.85);
      line(ctx, m.x, top, m.x + m.w, top, "#ffb27a", 0.5, 0.9);
      let k = 0;
      for (let yy = top + 2.5; yy < SKYLINE + 22; yy += 3.5)
        for (let xx = m.x + 1.5; xx < m.x + m.w * 0.78 - 1; xx += 3) {
          const v = m.lit[k++ % m.lit.length];
          if (v > 0.62) rect(ctx, xx, yy, 1.4, 1.6, v > 0.85 ? "#ffe08a" : "#ffb35c", 0.9);
        }
    });
    // ---- a coconut palm on the left
    const px = WIN.x0 + 22;
    const ptop = SKYLINE - 6;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#5a3020";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px - 4, SKYLINE + 34);
    ctx.quadraticCurveTo(px - 4, SKYLINE + 10, px, ptop);
    ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI + (i / 8) * Math.PI + Math.sin(loop(t) * 2 + i) * 0.05;
      const L = 13 + (i % 3) * 2;
      const ex = px + Math.cos(a) * L;
      const ey = ptop + Math.sin(a) * L * 0.55 + 6;
      ctx.strokeStyle = i % 2 ? "#2f5a34" : "#3f7240";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(px, ptop);
      ctx.quadraticCurveTo(px + Math.cos(a) * L * 0.5, ptop + Math.sin(a) * L * 0.5 - 2, ex, ey);
      ctx.stroke();
      for (let j = 1; j < 7; j++) {
        const f = j / 7;
        const lx = lerp(px, ex, f);
        const ly = lerp(ptop, ey, f) - 1.6 * Math.sin(f * Math.PI);
        line(ctx, lx, ly, lx + 0.8, ly + 2.2, "#5e9a54", 0.35, 0.9);
      }
    }
    disc(ctx, px + 0.6, ptop + 1.6, 1.2, "#6a4a20");
    disc(ctx, px - 1.2, ptop + 1.9, 1.1, "#7a5a28");
    // ---- near rooftops: parapets, water tanks, a dish, a clothesline
    ROOFS.forEach((R, k) => {
      ctx.globalAlpha = 1;
      ctx.fillStyle = vgrad(ctx, R.y, SILL, [[0, k % 2 ? "#a2645a" : "#8a5a60"], [1, "#4a2c3a"]]);
      ctx.fillRect(R.x, R.y, R.w, SILL - R.y);
      rect(ctx, R.x, R.y - 1.6, R.w, 1.6, "#ffc08a", 0.95);
      rect(ctx, R.x + R.w - 4, R.y, 4, SILL - R.y, "#e8876a", 0.6);
      // windows on the near facades
      for (let yy = R.y + 5; yy < SILL - 3; yy += 7)
        for (let xx = R.x + 3; xx < R.x + R.w - 6; xx += 8) {
          rect(ctx, xx, yy, 4, 4.4, "#3a2030");
          rect(ctx, xx + 0.5, yy + 0.5, 1.4, 3.4, (xx + yy) % 3 < 1 ? "#ffd27a" : "#ff9a5c", 0.75);
          line(ctx, xx - 0.4, yy + 4.6, xx + 4.4, yy + 4.6, "#ffc8a0", 0.5, 0.7);
        }
      R.tank.forEach((tx) => {
        // black plastic water tank with ribs, lit on the sun side
        const ty = R.y - 10;
        ctx.globalAlpha = 1;
        ctx.fillStyle = hgrad(ctx, tx - 5, tx + 5, [[0, "#1e2430"], [0.55, "#3a4458"], [0.85, "#ffb070"], [1, "#2a2a36"]]);
        ctx.fillRect(tx - 5, ty, 10, 8.4);
        ell(ctx, tx, ty, 5, 1.4, "#5a6478");
        ell(ctx, tx, ty - 0.8, 1.6, 0.6, "#2a3040");
        [2.4, 5.2].forEach((dy) => line(ctx, tx - 5, ty + dy, tx + 5, ty + dy, "#7a869a", 0.35, 0.8));
        rect(ctx, tx - 5.5, ty + 8.4, 11, 1.6, "#6a4a40");
      });
      if (R.line) {
        const lx0 = R.x + 4;
        const lx1 = R.x + R.w - 6;
        const ly = R.y - 6;
        line(ctx, lx0, ly - 5, lx0, R.y, "#4a3030", 0.5);
        line(ctx, lx1, ly - 5, lx1, R.y, "#4a3030", 0.5);
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = "#f0d0b0";
        ctx.lineWidth = 0.25;
        ctx.beginPath();
        ctx.moveTo(lx0, ly - 5);
        ctx.quadraticCurveTo((lx0 + lx1) / 2, ly - 2, lx1, ly - 5);
        ctx.stroke();
        CLOTHES.forEach((c, j) => {
          const cx = lerp(lx0, lx1, c.u);
          const sag = 3 * Math.sin(Math.PI * c.u);
          const cy = ly - 5 + sag * 1.0;
          const sw = Math.sin(loop(t) * 3 + j + k) * 0.5;
          ctx.globalAlpha = 1;
          ctx.fillStyle = c.c;
          ctx.beginPath();
          ctx.moveTo(cx - c.w / 2, cy);
          ctx.lineTo(cx + c.w / 2, cy);
          ctx.lineTo(cx + c.w / 2 + sw, cy + c.h);
          ctx.lineTo(cx - c.w / 2 + sw, cy + c.h);
          ctx.fill();
          rect(ctx, cx + c.w / 4, cy, c.w / 4, c.h, "rgba(255,230,190,0.45)");
        });
      }
    });
    // satellite dish
    const dx = 100;
    const dy = SKYLINE + 22;
    line(ctx, dx, dy, dx, dy - 7, "#5a5a6a", 0.6);
    ell(ctx, dx - 1, dy - 9, 3.4, 2.2, "#d8d8e0", 1, -0.6);
    ell(ctx, dx - 0.6, dy - 9.2, 2.6, 1.4, "#9aa0b0", 1, -0.6);
    line(ctx, dx - 1, dy - 9, dx + 2.4, dy - 11, "#5a5a6a", 0.3);
    // ---- light rays from the sun into the room
    for (let k = 0; k < 6; k++) {
      const a0 = 1.95 + k * 0.12 + Math.sin(loop(t) + k) * 0.01;
      const L = 260;
      const g = ctx.createLinearGradient(SUN_X, sy, SUN_X + Math.cos(a0) * L, sy + Math.sin(a0) * L);
      g.addColorStop(0, "rgba(255,210,140,0.0)");
      g.addColorStop(0.2, "rgba(255,210,140,0.35)");
      g.addColorStop(1, "rgba(255,190,120,0)");
      ctx.globalAlpha = 0.28 + 0.08 * Math.sin(loop(t) * 2 + k * 1.3);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(SUN_X, sy);
      ctx.lineTo(SUN_X + Math.cos(a0 - 0.03) * L, sy + Math.sin(a0 - 0.03) * L);
      ctx.lineTo(SUN_X + Math.cos(a0 + 0.03) * L, sy + Math.sin(a0 + 0.03) * L);
      ctx.fill();
    }
    // ---- the room: warm plaster wall around the window
    ctx.globalAlpha = 1;
    const wall = vgrad(ctx, -10, WH + 10, [[0, "#7a3e2c"], [0.5, "#b0603e"], [1, "#6a3424"]]);
    ctx.fillStyle = wall;
    ctx.fillRect(-60, -10, WIN.x0 + 60, WH + 20);
    ctx.fillRect(WIN.x1, -10, COLS + 60 - WIN.x1, WH + 20);
    ctx.fillRect(WIN.x0, -10, WIN.x1 - WIN.x0, WIN.y0 + 10);
    ctx.fillRect(WIN.x0, SILL, WIN.x1 - WIN.x0, WH - SILL + 10);
    // sunlight patch falling on the wall below the sill
    ctx.fillStyle = vgrad(ctx, SILL + 8, WH, [[0, "rgba(255,190,120,0.5)"], [1, "rgba(255,170,110,0.1)"]]);
    ctx.beginPath();
    ctx.moveTo(WIN.x0 + 30, SILL + 8);
    ctx.lineTo(WIN.x1 - 10, SILL + 8);
    ctx.lineTo(WIN.x1 - 34, WH);
    ctx.lineTo(WIN.x0 + 4, WH);
    ctx.fill();
    // plaster texture: a few soft cracks and stains
    [
      [4, 40, 8, 60],
      [160, 90, 163, 120],
      [30, SILL + 30, 44, SILL + 36],
    ].forEach(([a, b, c, d]) => line(ctx, a, b, c, d, "#5a2a1c", 0.35, 0.6));
    // teal window frame + open louvred shutters
    const fw = 3.2;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#2b8f8a";
    ctx.lineWidth = fw;
    ctx.strokeRect(WIN.x0 - fw / 2, WIN.y0 - fw / 2, WIN.x1 - WIN.x0 + fw, SILL - WIN.y0 + fw);
    line(ctx, WIN.x0 - fw, WIN.y0 - fw + 0.4, WIN.x1 + fw, WIN.y0 - fw + 0.4, "#7fe0d4", 0.6, 0.9);
    line(ctx, WIN.x1 + fw * 0.5, WIN.y0, WIN.x1 + fw * 0.5, SILL, "#ffd0a0", 0.6, 0.9);
    [
      [WIN.x0 - fw - 9, 1],
      [WIN.x1 + fw, -1],
    ].forEach(([sx, side]) => {
      const sw = 9;
      rect(ctx, sx, WIN.y0 - 2, sw, SILL - WIN.y0 + 2, side > 0 ? "#1f6e6a" : "#2f9e98");
      for (let yy = WIN.y0 + 2; yy < SILL - 2; yy += 3.2) {
        line(ctx, sx + 1, yy, sx + sw - 1, yy + 1.2, side > 0 ? "#4fb8b0" : "#a8f0e6", 0.8, 0.9);
        line(ctx, sx + 1, yy + 1.4, sx + sw - 1, yy + 2.4, "#145452", 0.4, 0.8);
      }
      rect(ctx, sx + (side > 0 ? 0.6 : sw - 1.8), WIN.y0 + 40, 1.2, 4, "#e0b050");
    });
    // a sheer curtain on the left, lit through, breathing in the breeze
    for (let i = 0; i < 7; i++) {
      const x0 = WIN.x0 + 2 + i * 2.6;
      ctx.globalAlpha = 0.22 + (i % 2) * 0.12;
      ctx.strokeStyle = "#fff0dc";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x0, WIN.y0);
      for (let y = WIN.y0; y < SILL - 4; y += 4) {
        const b = Math.sin(y * 0.05 + loop(t) * 2 + i * 0.6) * (1 + (y - WIN.y0) * 0.03) * 1.4;
        ctx.lineTo(x0 + b + (y - WIN.y0) * 0.03 * (i - 3), y);
      }
      ctx.stroke();
    }
    rect(ctx, WIN.x0 - 4, WIN.y0 - 6, WIN.x1 - WIN.x0 + 8, 1.4, "#b88a3a");
    // ---- stone sill
    ctx.globalAlpha = 1;
    ctx.fillStyle = vgrad(ctx, SILL - 1, SILL + 4, [[0, "#f6d8b8"], [1, "#c69472"]]);
    ctx.fillRect(WIN.x0 - 14, SILL - 1, WIN.x1 - WIN.x0 + 28, 4.5);
    ctx.fillStyle = vgrad(ctx, SILL + 3.5, SILL + 9, [[0, "#8c5a42"], [1, "#5a3426"]]);
    ctx.fillRect(WIN.x0 - 14, SILL + 3.5, WIN.x1 - WIN.x0 + 28, 5.5);
    line(ctx, WIN.x0 - 14, SILL - 1, WIN.x1 + 14, SILL - 1, "#fff2dc", 0.5, 0.95);
    rect(ctx, WIN.x0 - 14, SILL + 9, WIN.x1 - WIN.x0 + 28, 2, "rgba(40,16,10,0.5)");
    // ---- things on the sill
    marigoldPot(ctx, POT_X, SILL + 0.2, t, 1.45);
    // the pot's shadow cast toward the room
    ell(ctx, POT_X + 8, SILL + 1.6, 16, 1.2, "#5a2e1e", 0.45);
    diya(ctx, DIYA_X, SILL - 1.4, t, 1.8);
    // chai set: davara, tumbler, steam
    davara(ctx, TUM_X, SILL - 2.6, 28, 0.24);
    tumbler(ctx, TUM_X, SILL - 4.4, 23, 15, 0.9, t, 0.2);
    steam(ctx, t, TUM_X, SILL - 30, { n: 12, rate: 30, rise: 34, drift: -8, r0: 2.6, r1: 8.5, a: 0.4, sway: 4 });
    // saucer with biscuits and two cardamom pods
    const SX = TUM_X + 31;
    ell(ctx, SX, SILL - 0.6, 13, 2.4, hgrad(ctx, SX - 13, SX + 13, [[0, "#c9cfd8"], [0.4, "#ffffff"], [1, "#a8b0bc"]]));
    ell(ctx, SX, SILL - 1.0, 9, 1.4, "#e8ecf2");
    biscuit(ctx, SX - 4, SILL - 3.0, 5.4, 0.38);
    biscuit(ctx, SX + 4, SILL - 4.2, 5.4, 0.38);
    biscuit(ctx, SX, SILL - 5.8, 5.4, 0.38);
    cardamom(ctx, TUM_X + 17, SILL - 0.8, 1.2, 0.3);
    cardamom(ctx, TUM_X + 20.5, SILL - 0.6, 1.2, -0.4);
    // the sparrow
    const sp = sparrowPose(t);
    if (sp) sparrow(ctx, t, sp);
  });
  ctx.restore();
};

// ---------------------------------------------------------------- shot 1: the kettle
const KET = { x: CX - 6, y: WH * 0.69, w: 76 }; // y = bottom of the kettle body
const whistle = (t: number) => 0.75 + 0.25 * Math.sin(loop(t) * 6); // loops cleanly
const sceneKettle = (ctx: CanvasRenderingContext2D, cols: number, t: number) => {
  const z = 1.06 + 0.04 * Math.sin(loop(t));
  ctx.save();
  applyCamera(ctx, cols, z, CX + Math.sin(loop(t)) * 1.5, WH * 0.5);
  withAspect(ctx, () => {
    const { x, y, w } = KET;
    const h = w * 0.55;
    const wh = whistle(t);
    // ---- kitchen wall: white tiles, cool dawn on the left, flame-blue below
    ctx.globalAlpha = 1;
    ctx.fillStyle = hgrad(ctx, -20, COLS + 20, [[0, "#4a5a86"], [0.45, "#2a3048"], [1, "#1a1c2a"]]);
    ctx.fillRect(-40, -20, COLS + 80, WH + 40);
    const ts = COLS / TILES;
    for (let i = -1; i <= TILES + 1; i++)
      for (let j = 0; j < 12; j++) {
        const tx = i * ts;
        const ty = j * ts * 0.9 - 8;
        if (ty > y + 6) continue;
        const lit = Math.max(0, 1 - Math.hypot(tx - 10, ty - 30) / 120);
        rect(ctx, tx + 0.6, ty + 0.6, ts - 1.2, ts * 0.9 - 1.2, `rgba(${Math.round(120 + 110 * lit)},${Math.round(130 + 90 * lit)},${Math.round(170 + 60 * lit)},1)`, 0.55);
        line(ctx, tx + 1.5, ty + 1.6, tx + ts * 0.4, ty + 1.6, "#ffffff", 0.35, 0.25 + 0.5 * lit);
      }
    // ---- a small window, top left: first light at its edge
    const wx = 6;
    const wy = 8;
    const ww = 46;
    const whh = 54;
    ctx.fillStyle = vgrad(ctx, wy, wy + whh, [[0, "#0e1838"], [0.6, "#3b3470"], [0.85, "#c0588a"], [1, "#ff9a5a"]]);
    ctx.fillRect(wx, wy, ww, whh);
    glowDisc(ctx, wx + ww * 0.75, wy + whh, 30, "255,140,90", 0.55);
    // a far skyline in the window
    for (let k = 0; k < 7; k++) rect(ctx, wx + k * 7, wy + whh - 6 - (k * 37) % 9, 6, 12, "#1a1430", 0.95);
    disc(ctx, wx + 34, wy + 12, 0.6, "#ffffff", 0.9);
    disc(ctx, wx + 12, wy + 20, 0.5, "#cfdcff", 0.7);
    ctx.strokeStyle = "#d8dde8";
    ctx.lineWidth = 2.4;
    ctx.globalAlpha = 1;
    ctx.strokeRect(wx, wy, ww, whh);
    line(ctx, wx + ww / 2, wy, wx + ww / 2, wy + whh, "#d8dde8", 1.4);
    line(ctx, wx, wy + whh * 0.45, wx + ww, wy + whh * 0.45, "#d8dde8", 1.4);
    // ---- counter + stove
    ctx.fillStyle = vgrad(ctx, y + 4, WH + 10, [[0, "#2a2a30"], [1, "#0c0c10"]]);
    ctx.fillRect(-40, y + 6, COLS + 80, WH);
    line(ctx, -40, y + 6, COLS + 40, y + 6, "#8a90a0", 0.7, 0.9);
    ctx.fillStyle = hgrad(ctx, x - 52, x + 52, [[0, "#2c2c34"], [0.5, "#5a5c68"], [1, "#2a2a32"]]);
    ctx.fillRect(x - 52, y + 6.5, 104, 14);
    rect(ctx, x - 52, y + 6.5, 104, 1.2, "#b8bcc8");
    // knobs
    [x - 38, x + 38].forEach((kx, k) => {
      disc(ctx, kx, y + 14, 3.4, "#1a1a1e");
      disc(ctx, kx, y + 14, 2.6, "#c8ccd6");
      line(ctx, kx, y + 14, kx + 2 * Math.cos(-1 + k), y + 14 + 2 * Math.sin(-1 + k), "#2a2a30", 0.6);
    });
    // the blue flame ring under the kettle
    const fg = 1;
    glowDisc(ctx, x, y + 3, 40, "80,140,255", 0.45 * fg);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI;
      const fx = x + Math.cos(a) * 22;
      const fh = (3.4 + 1.6 * Math.sin(loop(t) * 9 + i * 1.7)) * fg;
      const g = ctx.createLinearGradient(0, y + 6, 0, y + 6 - fh);
      g.addColorStop(0, "#d8ecff");
      g.addColorStop(0.4, "#4c8dff");
      g.addColorStop(1, "rgba(40,80,255,0)");
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(fx - 1.4, y + 6);
      ctx.quadraticCurveTo(fx, y + 6 - fh * 1.3, fx + 1.4, y + 6);
      ctx.fill();
    }
    // pan support (grate)
    [-30, -14, 14, 30].forEach((dx) => line(ctx, x + dx, y + 2, x + dx * 1.15, y + 7, "#3a3a44", 1.2));
    // ---- the kettle: dome body, spout, lid, black handle
    const bodyG = hgrad(ctx, x - w / 2, x + w / 2, [
      [0, "#3a4250"],
      [0.08, "#8a9aae"],
      [0.18, "#e8f0fa"],
      [0.26, "#9aa8ba"],
      [0.45, "#566274"],
      [0.62, "#c9d4e2"],
      [0.76, "#ffb8d0"], // window light caught in the steel
      [0.84, "#7c8698"],
      [1, "#2c3240"],
    ]);
    // spout first (behind the body edge)
    const sx0 = x + w * 0.36;
    const sy0 = y - h * 0.35;
    const tipX = x + w * 0.66;
    const tipY = y - h * 1.18;
    ctx.globalAlpha = 1;
    ctx.fillStyle = hgrad(ctx, sx0, tipX, [[0, "#6a7686"], [0.4, "#e6eef8"], [1, "#7c8898"]]);
    ctx.beginPath();
    ctx.moveTo(sx0, sy0 - 5);
    ctx.quadraticCurveTo(x + w * 0.56, y - h * 0.6, tipX - 1.6, tipY);
    ctx.lineTo(tipX + 2.2, tipY + 1.2);
    ctx.quadraticCurveTo(x + w * 0.62, y - h * 0.45, sx0 + 1, sy0 + 6);
    ctx.fill();
    // whistle cap on the spout, trembling
    const jit = Math.sin(t * 70) * 0.35 * wh;
    ctx.save();
    ctx.translate(tipX + 0.3, tipY + 0.2 + jit);
    ctx.rotate(-0.6);
    rect(ctx, -2.8, -2.2, 5.6, 4.4, "#2a2a30");
    rect(ctx, -2.2, -1.6, 1.6, 3.2, "#8a8a96");
    ctx.restore();
    // body
    ctx.globalAlpha = 1;
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.bezierCurveTo(x - w / 2, y - h * 0.9, x - w * 0.22, y - h * 1.05, x - w * 0.14, y - h * 1.02);
    ctx.lineTo(x + w * 0.14, y - h * 1.02);
    ctx.bezierCurveTo(x + w * 0.22, y - h * 1.05, x + w / 2, y - h * 0.9, x + w / 2, y);
    ctx.closePath();
    ctx.fill();
    // base band
    rect(ctx, x - w / 2, y - 2.4, w, 2.4, hgrad(ctx, x - w / 2, x + w / 2, [[0, "#2a3040"], [0.2, "#c8d2e0"], [0.6, "#6a7688"], [1, "#2a3040"]]));
    // blue flame reflected low on the body
    ell(ctx, x, y - 4, w * 0.36, 2.4, "#6aa8ff", 0.55);
    // window reflection: a bright curved patch top left
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(x - w * 0.24, y - h * 0.6, w * 0.06, h * 0.22, 0.5, 0, TAU);
    ctx.fill();
    ell(ctx, x - w * 0.16, y - h * 0.78, w * 0.03, h * 0.08, "#ffffff", 0.9, 0.6);
    // lid + knob
    ell(ctx, x, y - h * 1.02, w * 0.17, 2.2, hgrad(ctx, x - w * 0.17, x + w * 0.17, [[0, "#5a6676"], [0.35, "#f0f6fc"], [1, "#4a5464"]]));
    ell(ctx, x, y - h * 1.05, w * 0.13, 1.3, "#9aa6b6");
    rect(ctx, x - 2, y - h * 1.05 - 4.4, 4, 4, "#1c1c22");
    ell(ctx, x, y - h * 1.05 - 4.6, 3.4, 1.4, "#2a2a32");
    ell(ctx, x - 1, y - h * 1.05 - 4.9, 1.4, 0.5, "#9a9aa8", 0.9);
    // handle: a black arc from back to front, with a highlight
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#16161c";
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.3, y - h * 0.82);
    ctx.bezierCurveTo(x - w * 0.36, y - h * 1.9, x + w * 0.28, y - h * 1.9, x + w * 0.22, y - h * 0.9);
    ctx.stroke();
    ctx.strokeStyle = "#7a7e90";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.27, y - h * 1.1);
    ctx.bezierCurveTo(x - w * 0.3, y - h * 1.82, x + w * 0.2, y - h * 1.84, x + w * 0.2, y - h * 1.2);
    ctx.stroke();
    // rivets
    [x - w * 0.29, x + w * 0.21].forEach((rx) => disc(ctx, rx, y - h * 0.86, 1.2, "#c8d0dc"));
    // ---- the whistle: a hard jet of steam out of the spout, then billows
    const jet = wh;
    for (let i = 0; i < 26; i++) {
      const u = frac((45 * t) / DURATION + i / 26);
      const d = u * 60 * jet;
      const px = tipX + 3 + d * 0.78 + Math.sin(u * 7 + i) * u * 4;
      const py = tipY - 2 - d * 0.62 - u * u * 18;
      glowDisc(ctx, px, py, 1.5 + u * 11, "245,250,255", (0.75 - u * 0.65) * jet);
    }
    disc(ctx, tipX + 4, tipY - 2.4, 2.2, "#ffffff", 0.9 * jet);
    // sound rings: the whistle, drawn
    for (let i = 0; i < 3; i++) {
      const u = frac((30 * t) / DURATION + i / 3);
      ctx.globalAlpha = (1 - u) * 0.75 * jet;
      ctx.strokeStyle = "#ffe9a8";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(tipX + 2, tipY - 1, 6 + u * 22, -1.5, 0.2);
      ctx.stroke();
    }
    // steam rising off the lid
    steam(ctx, t, x, y - h * 1.1 - 6, { n: 8, rate: 15, rise: 30, drift: 6, r0: 2.5, r1: 9, a: 0.25 });
  });
  ctx.restore();
};

// ---------------------------------------------------------------- shot 3: the pour
const POUR_T = { x: CX + 2, base: WH * 0.83, h: 66, w: 46 };
const pourFill = (t: number) => {
  const u = prog(t, POUR[0], POUR[1]);
  return 0.35 + 0.85 * easeInOut(u); // ends at 1.2 = froth above the rim
};
const scenePour = (ctx: CanvasRenderingContext2D, cols: number, t: number) => {
  const u = prog(t, CUT_POUR[0], CUT_MACRO[1]);
  const z = 1.0 + 0.18 * easeInOut(u);
  ctx.save();
  applyCamera(ctx, cols, z, CX + 2, WH * (0.52 - 0.04 * u));
  withAspect(ctx, () => {
    const { x, base, h, w } = POUR_T;
    const top = base - h;
    // ---- background: the window behind, out of focus
    ctx.globalAlpha = 1;
    ctx.fillStyle = vgrad(ctx, -20, WH * 0.75, [
      [0, "#3a2a5a"],
      [0.35, "#b0507a"],
      [0.7, "#ff8a4a"],
      [1, "#ffc070"],
    ]);
    ctx.fillRect(-60, -20, COLS + 120, WH);
    glowDisc(ctx, COLS * 0.78, WH * 0.42, 60, "255,220,150", 0.75);
    glowDisc(ctx, COLS * 0.78, WH * 0.42, 18, "255,250,230", 0.9);
    BOKEH.forEach((b, k) => {
      const bx = b.x + Math.sin(loop(t) + k) * b.vx * 3;
      const rgb = b.hue === 0 ? "255,200,120" : b.hue === 1 ? "255,140,110" : "255,235,190";
      glowDisc(ctx, bx, b.y, b.rr, rgb, b.a * 0.8);
      ctx.globalAlpha = b.a * 0.5;
      ctx.strokeStyle = `rgb(${rgb})`;
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      ctx.arc(bx, b.y, b.rr * 0.7, 0, TAU);
      ctx.stroke();
    });
    // blurred window frame bars (teal) + a soft marigold blob
    rect(ctx, COLS * 0.08, -20, 7, WH * 0.8, "#2b8f8a", 0.55);
    rect(ctx, -60, WH * 0.08, COLS + 120, 4, "#2b8f8a", 0.35);
    glowDisc(ctx, COLS * 0.1, WH * 0.62, 18, "255,140,0", 0.65);
    glowDisc(ctx, COLS * 0.16, WH * 0.58, 12, "255,190,40", 0.6);
    // ---- the sill surface (stone), lit from behind
    ctx.fillStyle = vgrad(ctx, WH * 0.74, WH + 10, [[0, "#f2cfa8"], [0.25, "#c48c68"], [1, "#5a3020"]]);
    ctx.fillRect(-60, WH * 0.74, COLS + 120, WH);
    line(ctx, -60, WH * 0.74, COLS + 60, WH * 0.74, "#fff0d8", 0.6, 0.9);
    // ---- saucer of biscuits on the right, cardamom on the stone
    ell(ctx, x + 52, WH * 0.86, 22, 4.6, hgrad(ctx, x + 30, x + 74, [[0, "#b0b8c4"], [0.4, "#ffffff"], [1, "#9aa2ae"]]));
    ell(ctx, x + 52, WH * 0.855, 16, 2.8, "#e9edf3");
    biscuit(ctx, x + 45, WH * 0.84, 9, 0.36);
    biscuit(ctx, x + 59, WH * 0.835, 9, 0.36);
    biscuit(ctx, x + 52, WH * 0.815, 9, 0.36);
    cardamom(ctx, x - 40, WH * 0.88, 2.2, 0.4);
    cardamom(ctx, x - 33, WH * 0.9, 2.2, -0.3);
    cardamom(ctx, x - 46, WH * 0.91, 2.0, 1.1);
    // a little brass spoon with sugar grains
    ctx.save();
    ctx.translate(x - 50, WH * 0.82);
    ctx.rotate(-0.25);
    rect(ctx, 0, -0.6, 18, 1.2, hgrad(ctx, 0, 18, BRASS));
    ell(ctx, -3, 0, 4.2, 2.4, hgrad(ctx, -7, 1, BRASS));
    ell(ctx, -3, -0.4, 3.2, 1.4, "#fffaf0");
    ctx.restore();
    // ---- davara + tumbler, big
    davara(ctx, x, base - 2, w * 1.9, 0.26);
    const fill = pourFill(t);
    tumbler(ctx, x, base - 4, h, w, fill, t, 0.22);
    // ---- the stream, from high above (a vessel just out of frame)
    const pourOn = prog(t, POUR[0] - 0.25, POUR[0]) * (1 - prog(t, POUR[1] - 0.2, POUR[1] + 0.15));
    if (pourOn > 0.01) {
      const sx = x + 2;
      const y0 = -30;
      const y1 = top - 2 - (fill > 1 ? (fill - 1) * w * 0.22 : 0);
      const sw = 2.6 * pourOn;
      for (let k = 0; k < 3; k++) {
        const wdt = [sw * 2.4, sw, sw * 0.35][k];
        const col = ["rgba(201,138,82,0.45)", "#d99a5c", "#ffe4b8"][k];
        ctx.globalAlpha = 1;
        ctx.strokeStyle = col;
        ctx.lineWidth = wdt;
        ctx.beginPath();
        for (let yy = y0; yy <= y1; yy += 2) {
          const wob = Math.sin(yy * 0.25 + t * 18) * 0.35 * (yy - y0) / (y1 - y0);
          const xx = sx + wob + (k === 2 ? -sw * 0.25 : 0);
          if (yy === y0) ctx.moveTo(xx, yy);
          else ctx.lineTo(xx, yy);
        }
        ctx.stroke();
      }
      // splash + froth where it lands
      for (let i = 0; i < 16; i++) {
        const uu = frac((60 * t) / DURATION + i / 16);
        const a = -Math.PI / 2 + (i % 2 ? 1 : -1) * (0.4 + (i / 16) * 0.9);
        const d = uu * 9;
        disc(ctx, sx + Math.cos(a) * d * 1.4, y1 + Math.sin(a) * d * 0.9 + uu * uu * 8, 0.7 + (1 - uu) * 0.8, i % 3 ? "#fff1d6" : "#e0a868", (1 - uu) * pourOn);
      }
      glowDisc(ctx, sx, y1, 10, "255,240,210", 0.5 * pourOn);
    }
    // steam once it is full
    const stA = prog(t, 6.8, 8.4);
    steam(ctx, t, x, top - 10, { n: 12, rate: 30, rise: 70, drift: -10, r0: 4, r1: 18, a: 0.32 * stA, sway: 6 });
  });
  ctx.restore();
};

// ---------------------------------------------------------------- shot 4: steam becomes a heart
const heartPt = (s: number) => ({ x: 16 * Math.pow(Math.sin(s), 3), y: -(13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s)) });
const sceneMacro = (ctx: CanvasRenderingContext2D, cols: number, t: number) => {
  const u = prog(t, CUT_MACRO[0], CUT_WIDE2[1]);
  const z = 1.0 + 0.08 * u;
  ctx.save();
  applyCamera(ctx, cols, z, CX, WH * 0.5 - 4 * u);
  withAspect(ctx, () => {
    // dark warm room, sun flaring from the top right
    ctx.globalAlpha = 1;
    ctx.fillStyle = vgrad(ctx, -20, WH + 20, [[0, "#2a1420"], [0.6, "#4a2418"], [1, "#1a0c08"]]);
    ctx.fillRect(-60, -20, COLS + 120, WH + 40);
    glowDisc(ctx, COLS * 0.92, WH * 0.08, 90, "255,150,70", 0.55);
    glowDisc(ctx, COLS * 0.92, WH * 0.08, 30, "255,230,170", 0.8);
    BOKEH.forEach((b, k) => {
      if (k % 2) return;
      const bx = (b.x * 1.2 + t * b.vx * 2) % (COLS + 20);
      glowDisc(ctx, bx, b.y * 0.7, b.rr * 0.8, b.hue ? "255,170,90" : "255,220,160", b.a * 0.55);
    });
    // a beam across the steam
    const bg = ctx.createLinearGradient(COLS, 0, 0, WH * 0.8);
    bg.addColorStop(0, "rgba(255,200,130,0.35)");
    bg.addColorStop(1, "rgba(255,200,130,0)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(COLS + 20, -10);
    ctx.lineTo(COLS + 20, 30);
    ctx.lineTo(-10, WH * 0.75);
    ctx.lineTo(-10, WH * 0.5);
    ctx.fill();
    // the tumbler, huge, its rim at the bottom of the frame
    const rimY = WH * 0.8;
    tumbler(ctx, CX, rimY + 120, 120, 132, 1.0, t, 0.17);
    // ---- the steam
    const form = easeInOut(prog(t, HEART[0], HEART[1])) * (1 - easeInOut(prog(t, HEART_OUT[0], HEART_OUT[1])));
    const hcx = CX;
    const hcy = WH * 0.4;
    const S = 2.3 + 0.08 * Math.sin(loop(t) * 4) * form; // the heart breathes a little
    const N = 150;
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= N; i++) {
      const s = (i / N) * TAU;
      const hp = heartPt(s);
      // loose strands: two curls rising from the rim
      const side = s < Math.PI ? 1 : -1;
      const f = side > 0 ? s / Math.PI : (TAU - s) / Math.PI; // 0 at the top dip .. 1 at the tip
      const ry = rimY - 6 - (1 - f) * 92;
      const rx = CX + side * (6 + 10 * Math.sin((1 - f) * 5 + loop(t) * 2 + side)) + Math.sin(ry * 0.08 + t * 1.5) * 4;
      pts.push({ x: lerp(rx, hcx + hp.x * S, form), y: lerp(ry, hcy + hp.y * S, form) });
    }
    [
      [9, "rgba(255,225,190,1)", 0.12],
      [5, "rgba(255,235,210,1)", 0.22],
      [2.4, "rgba(255,245,230,1)", 0.55],
      [0.9, "#ffffff", 0.75],
    ].forEach(([lw, c, a]) => {
      ctx.globalAlpha = (a as number) * (0.55 + 0.45 * form);
      ctx.strokeStyle = c as string;
      ctx.lineWidth = lw as number;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    });
    // soft puffs along the line so it reads as steam, not neon
    for (let i = 0; i < pts.length; i += 3) {
      const p = pts[i];
      const wob = Math.sin(i * 1.7 + loop(t) * 3);
      glowDisc(ctx, p.x + wob * 1.6, p.y + Math.cos(i * 2.3 + loop(t) * 2) * 1.6, 4 + 2.5 * (0.5 + 0.5 * wob), "255,236,214", 0.16 + 0.1 * form);
    }
    // wisps around the heart
    steam(ctx, t, CX - 10, rimY - 4, { n: 9, rate: 30, rise: 80, drift: -14, r0: 3, r1: 14, a: 0.22, sway: 7 });
    steam(ctx, t, CX + 12, rimY - 4, { n: 9, rate: 15, rise: 70, drift: 16, r0: 3, r1: 12, a: 0.18, sway: 6 });
    // gold glow inside once it closes
    glowDisc(ctx, hcx, hcy - 4, 34, "255,170,90", 0.35 * form);
  });
  ctx.restore();
};

// ---------------------------------------------------------------- compositing the shots
const bufs: Record<string, HTMLCanvasElement> = {};
const buffer = (key: string, w: number, h: number) => {
  let c = bufs[key];
  if (!c || c.width !== w || c.height !== h) {
    c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    bufs[key] = c;
  }
  const x = c.getContext("2d")!;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalAlpha = 1;
  x.fillStyle = "#000";
  x.fillRect(0, 0, w, h);
  return { c, x };
};
type Scene = (ctx: CanvasRenderingContext2D, cols: number, t: number) => void;
const shotAt = (t: number): { a: Scene; b?: Scene; m: number } => {
  const cut = (c: readonly [number, number]) => easeInOut(prog(t, c[0], c[1]));
  if (t < CUT_WIDE1[0]) return { a: sceneKettle, m: 0 };
  if (t < CUT_WIDE1[1]) return { a: sceneKettle, b: sceneWide, m: cut(CUT_WIDE1) };
  if (t < CUT_POUR[0]) return { a: sceneWide, m: 0 };
  if (t < CUT_POUR[1]) return { a: sceneWide, b: scenePour, m: cut(CUT_POUR) };
  if (t < CUT_MACRO[0]) return { a: scenePour, m: 0 };
  if (t < CUT_MACRO[1]) return { a: scenePour, b: sceneMacro, m: cut(CUT_MACRO) };
  if (t < CUT_WIDE2[0]) return { a: sceneMacro, m: 0 };
  if (t < CUT_WIDE2[1]) return { a: sceneMacro, b: sceneWide, m: cut(CUT_WIDE2) };
  if (t < CUT_KETTLE[0]) return { a: sceneWide, m: 0 };
  return { a: sceneWide, b: sceneKettle, m: cut(CUT_KETTLE) };
};

const drawScene: DrawFn = (ctx, cols, rows, t) => {
  const s = shotAt(t);
  if (!s.b || s.m >= 0.999) {
    (s.m >= 0.999 && s.b ? s.b : s.a)(ctx, cols, t);
  } else {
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
  // dust motes drifting in the sunlight, over every shot
  const kettle = shotAt(t).a === sceneKettle && !shotAt(t).b ? 0.35 : 1;
  MOTES.forEach((m) => {
    const y = (m.y - (m.k * WH * 0.25 * t) / DURATION + WH * 4) % WH;
    const x = m.x + Math.sin(loop(t) * m.k + m.p) * 3;
    const tw = 0.5 + 0.5 * Math.sin(loop(t) * 3 * m.k + m.p);
    dot(ctx, x, y, kettle < 1 ? "#cfe0ff" : "#ffe6b0", m.b * tw * kettle * (m.big ? 1.4 : 0.8));
  });
  ctx.globalAlpha = 1;
};

// ---------------------------------------------------------------- code shown
export const CODE = `MORNING = dict(time="6:04", temp=22, sugar=2, for_="you")

def kettle(t):
    flame(ring=26, colour=BLUE)
    if boiling(t):
        whistle(); steam(jet=0.75 + 0.25 * sin(t))

def window(t):
    sky(navy, violet, pink, orange)
    sun.rise(by=20); rooftops(tanks=5, clothesline=True)
    sill(marigold, diya(lit=True), chai)

def sparrow(t):
    hop(times=3, onto=sill)
    if t > 13:
        sip(from_=davara); fly(away=True)

def pour(t):
    tumbler(steel=True).fill(from_=high)
    froth(above=rim); cardamom(pods=3)

def steam(t):
    curl = rise(from_=rim)
    return heart(curl) if t > 9.9 else curl

shots = [kettle(0), window(2.3), pour(5.3), heart(9.3), window(12.6)]
for frame in range(450):
    t = frame / 30
    draw(shot(t, shots), dust(t))
    write(to_ascii(frame, ramp=" .:-=+*#%@"))
`;
const CODE_START = 0.25;
const CPS = CODE.length / (DURATION - 1.0 - CODE_START);

const stateWord = (t: number) => {
  if (t < CUT_WIDE1[1]) return "boiling";
  if (t < CUT_POUR[0]) return "sunrise";
  if (t < CUT_MACRO[0]) return "pouring";
  if (t < CUT_WIDE2[0]) return "for you";
  if (t < CUT_KETTLE[0]) return "sparrow";
  return "boiling";
};

// ---------------------------------------------------------------- message overlay
const Message: React.FC<{ t: number }> = ({ t }) => {
  const a = prog(t, MESSAGE[0], MESSAGE[0] + 0.7) * (1 - prog(t, MESSAGE[1] - 0.5, MESSAGE[1]));
  if (a <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        top: ART_H * 0.07,
        left: 0,
        right: 0,
        textAlign: "center",
        fontFamily: serif,
        fontStyle: "italic",
        fontSize: 104,
        lineHeight: "112px",
        color: "#fff6e8",
        opacity: a,
        transform: `translateY(${(1 - a) * 14}px)`,
        textShadow: "0 0 30px rgba(0,0,0,0.9), 0 0 26px rgba(255,170,90,0.6), 0 0 4px rgba(255,255,255,0.6)",
      }}
    >
      Good morning, you.
    </div>
  );
};

// ---------------------------------------------------------------- composition
export const MorningChai: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const typed = CODE.slice(0, typedChars(t, CODE_START, CPS)).split("\n").length;
  const codeH = H - ART_H - STATUS_H - TAB_H;
  const clock = `6:0${Math.min(9, 4 + Math.floor(t / 3))} AM`;

  return (
    <CodeArtLayout
      split={SPLIT}
      fontFamily={mono}
      fileName="good_morning.py"
      status={[
        WATERMARK,
        `morning  ${stateWord(t)}   ${clock}   temp 22°C`,
        `chai  ${Math.round(Math.min(1, pourFill(t)) * 100)}%   sugar  2 spoons   for  you   line ${typed}`,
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
          glow={0.4}
          glowRadius={12}
          shimmer={0}
          threshold={0.07}
          backdrop={0.8}
          backdropScale={6}
          colourBoost={0.5}
          grade="saturate(1.3) contrast(1.12) brightness(1.04)"
        />
      }
      overlay={<Message t={t} />}
      code={<CodePanel code={CODE} width={W} height={codeH} fontFamily={mono} fontSize={23} start={CODE_START} cps={CPS} startLine={1} />}
    />
  );
};
