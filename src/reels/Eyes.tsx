import React from "react";
import { WATERMARK } from "../config";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadSerif } from "@remotion/google-fonts/InstrumentSerif";
import { AsciiPanel, DrawFn, gridSize } from "../template/AsciiPanel";
import { CodePanel, typedChars } from "../template/CodePanel";
import { CodeArtLayout, STATUS_H, TAB_H } from "../template/CodeArtLayout";
import { easeInOut, lerp, prog, rng } from "../template/timeline";

const mono = loadMono("normal", { weights: ["400", "700"] }).fontFamily;
const serif = loadSerif("italic").fontFamily;

/*
 * "I'd know these eyes in any language."  15 s, loops.
 * 1 wide rooftop at night, fairy lights, she stands in profile (0-3)
 * 2 medium, she turns to us (3-6) -> 3 close-up, the line (6-9.3)
 * 4 one continuous zoom into her eye: the fairy lights reflect as a heart (9.3-12.4)
 * 5 wide rooftop again, back to frame 0 (12.4-15)
 */
export const DURATION = 15;
const CUT_FACE = [2.6, 3.3] as const;
const CUT_WIDE = [12.3, 13.0] as const;
const MESSAGE = [6.4, 9.3] as const;
const BLINKS: [number, number][] = [
  [2.2, 0.3],
  [7.8, 0.28],
  [11.6, 0.36],
];

// ---------------------------------------------------------------- layout
const W = 1080;
const H = 1920;
const SPLIT = 0.7;
const ART_H = Math.round(H * SPLIT);
const COLS = 168;
const ASPECT = 1.75;
const { rows: ROWS } = gridSize(W, ART_H, COLS, ASPECT);
const WH = ROWS * ASPECT;
const loop = (t: number) => (2 * Math.PI * t) / DURATION;
const CX = COLS / 2;
const TAU = Math.PI * 2;
const frac = (x: number) => x - Math.floor(x);

// ---------------------------------------------------------------- palette
const SKIN = { hi: "#f6c9a0", mid: "#d0915f", low: "#8a4e30", deep: "#4a2416" };
const HAIR = { base: "#2a1a1a", sheen: "#8a5a3a", rim: "#7fe0e8", warm: "#e0a060" };
const KURTI = { base: "#8e1f4a", hi: "#e0507a", gold: "#ffd27a" };
const DUPATTA = "255,140,180";

// ---------------------------------------------------------------- seeded data
const r = rng(4242);
const STARS = Array.from({ length: 120 }, () => ({ x: r() * COLS, y: r() * WH * 0.5, b: 0.15 + r() * 0.5, k: 1 + Math.floor(r() * 4), p: r() * TAU }));
const TOWERS = Array.from({ length: 30 }, (_, k) => ({
  x: (k / 29) * (COLS + 30) - 15 + (r() - 0.5) * 4,
  w: 5 + r() * 8,
  h: 18 + r() * 42,
  far: k % 2 === 0,
  win: Array.from({ length: 40 }, () => r()),
  red: r() < 0.25,
}));
const BOKEH = Array.from({ length: 34 }, () => ({
  x: r() * (COLS + 40) - 20,
  y: r() * WH,
  rr: 4 + r() * 13,
  hue: Math.floor(r() * 4),
  a: 0.2 + r() * 0.4,
  p: r() * TAU,
}));
const BULBS = 22;
const STRANDS = Array.from({ length: 16 }, (_, k) => ({ side: k % 2 ? 1 : -1, off: r(), len: 0.5 + r() * 0.6, p: r() * TAU, w: 0.006 + r() * 0.008 }));
const FIBRES = Array.from({ length: 120 }, () => ({ a: r() * TAU, r0: 0.38 + r() * 0.15, r1: 0.7 + r() * 0.28, light: r() < 0.55 }));
const UPPER_LASHES = Array.from({ length: 36 }, (_, k) => ({ f: 0.12 + (k / 35) * 0.86 + (r() - 0.5) * 0.01, len: 0.75 + r() * 0.4, curl: 0.6 + r() * 0.5 }));
const LOWER_LASHES = Array.from({ length: 16 }, (_, k) => ({ f: 0.3 + (k / 15) * 0.62, len: 0.4 + r() * 0.35 }));
const BROW = Array.from({ length: 90 }, () => ({ f: Math.pow(r(), 0.9), off: r() - 0.5, len: 0.6 + r() * 0.6 }));
const FLY = Array.from({ length: 14 }, () => ({ x: (r() - 0.5) * 1.1, p: r() * TAU, len: 0.12 + r() * 0.2 }));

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
  ctx.arc(x, y, Math.max(0.0001, rr), 0, TAU);
  ctx.fill();
};
const ell = (ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, a = 1, rot = 0) => {
  ctx.globalAlpha = a;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.0001, rx), Math.max(0.0001, ry), rot, 0, TAU);
  ctx.fill();
};
const glowDisc = (ctx: CanvasRenderingContext2D, x: number, y: number, rr: number, rgb: string, a: number) => {
  if (a <= 0.01) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
  g.addColorStop(0, `rgba(${rgb},1)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  disc(ctx, x, y, rr, g, a);
};
const stroke = (ctx: CanvasRenderingContext2D, c: string, w: number, a = 1) => {
  ctx.globalAlpha = a;
  ctx.strokeStyle = c;
  ctx.lineWidth = w;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
};
const vgrad = (ctx: CanvasRenderingContext2D, y0: number, y1: number, stops: [number, string][]) => {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
};
const withAspect = (ctx: CanvasRenderingContext2D, fn: () => void) => {
  ctx.save();
  ctx.scale(1, 1 / ASPECT);
  fn();
  ctx.restore();
};
const heartPt = (s: number) => ({ x: 16 * Math.pow(Math.sin(s), 3) / 16, y: -(13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s)) / 16 });
const twinkle = (t: number, i: number) => 0.7 + 0.3 * Math.sin(loop(t) * (2 + (i % 3)) + i * 1.9);

// ---------------------------------------------------------------- motion
const blink = (t: number) => {
  let c = 1 - easeInOut(prog(t, 0.5, 1.5)) + easeInOut(prog(t, 14.2, 15));
  for (const [s, d] of BLINKS) {
    const p = prog(t, s, s + d);
    if (p > 0 && p < 1) c = Math.max(c, Math.sin(p * Math.PI));
  }
  return c;
};
const KEYS = (t: number, keys: [number, number][]) => {
  for (let k = 0; k < keys.length - 1; k++) {
    const [t0, v0] = keys[k];
    const [t1, v1] = keys[k + 1];
    if (t >= t0 && t <= t1) return lerp(v0, v1, easeInOut((t - t0) / (t1 - t0)));
  }
  return keys[keys.length - 1][1];
};
// head turn: -1 looking far to screen-left .. 0 facing us
const turnAt = (t: number) => 0.04 * Math.sin(loop(t));
const gazeAt = (t: number) => ({
  x: KEYS(t, [[0, -0.3], [1.5, -0.3], [2.6, -0.3], [3.1, 0], [8.4, 0], [8.7, -0.35], [9.3, -0.35], [9.7, 0], [15, 0]]) + 0.03 * Math.sin(t * 6.1) * Math.sin(t * 1.3),
  y: KEYS(t, [[0, 0.6], [1.5, 0.6], [2.6, 0.3], [3.1, 0], [5.9, 0], [6.3, -0.55], [6.9, -0.55], [7.3, 0], [8.4, 0], [8.7, 0.7], [9.3, 0.7], [9.7, 0], [15, 0]]) + 0.03 * Math.sin(t * 4.7),
});
const dilate = (t: number) => easeInOut(prog(t, 10.2, 11.0)) * (1 - easeInOut(prog(t, 12.4, 13.4)));
const wind = (t: number, p = 0) => Math.sin(loop(t) * 3 + p) * 0.6 + Math.sin(loop(t) * 7 + p * 2) * 0.4;

let HEART_A = 0;
// ---------------------------------------------------------------- the eye (local face units)
// side -1: her right eye (left on screen). Inner corner faces the nose.
const eye = (ctx: CanvasRenderingContext2D, t: number, ex: number, ey: number, ew: number, eh: number, side: number, detail: number) => {
  const o = 1 - blink(t);
  const g = gazeAt(t);
  const inner = { x: ex - side * ew, y: ey + eh * 0.12 };
  const outer = { x: ex + side * ew, y: ey - eh * 0.22 };
  const L = side < 0 ? outer : inner;
  const R = side < 0 ? inner : outer;
  const lowC = ey + eh * 1.05;
  const upOpen = ey - eh * 2.0;
  const upC = lerp(lowC - eh * 0.05, upOpen, o);
  const ux = ex + side * ew * 0.12;

  // eyeshadow: bronze-rose, shimmering gold near the lash line
  const es = ctx.createRadialGradient(ex + side * ew * 0.3, ey - eh * 0.9, 0, ex, ey - eh * 0.6, ew * 1.35);
  es.addColorStop(0, "rgba(160,90,70,0.45)");
  es.addColorStop(0.55, "rgba(160,90,70,0.2)");
  es.addColorStop(1, "rgba(150,70,60,0)");
  ell(ctx, ex, ey - eh * 0.8, ew * 1.4, eh * 1.9, es);
  const sh = ctx.createRadialGradient(ex, ey - eh * 1.0, 0, ex, ey - eh * 1.0, ew * 0.7);
  sh.addColorStop(0, "rgba(255,215,150,0.55)");
  sh.addColorStop(1, "rgba(255,215,150,0)");
  ell(ctx, ex, ey - eh * 1.05, ew * 0.8, eh * 0.7, sh, 0.6 + 0.4 * twinkle(t, 3));
  // crease
  ctx.beginPath();
  ctx.moveTo(L.x + side * 0, L.y - eh * 0.4);
  ctx.quadraticCurveTo(ux, lerp(ey - eh * 0.9, ey - eh * 2.7, 0.35 + 0.65 * o), R.x, R.y - eh * 0.4);
  stroke(ctx, "#4a1e14", ew * 0.03, 0.75);

  if (o > 0.03) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(L.x, L.y);
    ctx.quadraticCurveTo(ux, upC, R.x, R.y);
    ctx.quadraticCurveTo(ex, lowC, L.x, L.y);
    ctx.closePath();
    ctx.clip();
    // sclera, warm and shaded
    const sc = ctx.createRadialGradient(ex, ey, eh * 0.2, ex, ey, ew * 1.05);
    sc.addColorStop(0, "#fbf3ee");
    sc.addColorStop(0.6, "#e2d2cc");
    sc.addColorStop(1, "#8a6660");
    ell(ctx, ex, ey, ew * 1.2, eh * 2.4, sc);
    ell(ctx, inner.x + side * ew * 0.1, inner.y, ew * 0.12, eh * 0.35, "#d77d80", 0.95);
    // iris
    const IR = eh * 0.98;
    const ix = ex + g.x * ew * 0.42;
    const iy = ey + g.y * eh * 0.35 - eh * 0.12;
    const ig = ctx.createRadialGradient(ix, iy, 0, ix, iy, IR);
    ig.addColorStop(0, "#3a1a08");
    ig.addColorStop(0.3, "#b8682a");
    ig.addColorStop(0.5, "#e8a050");
    ig.addColorStop(0.78, "#7a3c14");
    ig.addColorStop(0.93, "#2a1004");
    ig.addColorStop(1, "#0c0502");
    disc(ctx, ix, iy, IR, ig);
    if (detail > 0.05) {
      FIBRES.forEach((f, k) => {
        ctx.beginPath();
        ctx.moveTo(ix + Math.cos(f.a) * IR * f.r0, iy + Math.sin(f.a) * IR * f.r0);
        const mid = (f.r0 + f.r1) / 2;
        ctx.quadraticCurveTo(ix + Math.cos(f.a + 0.06) * IR * mid, iy + Math.sin(f.a + 0.06) * IR * mid, ix + Math.cos(f.a + 0.03) * IR * f.r1, iy + Math.sin(f.a + 0.03) * IR * f.r1);
        stroke(ctx, f.light ? "#ffd08a" : "#2a1004", IR * (f.light ? 0.022 : 0.018), detail * (f.light ? 0.6 : 0.55) * (k % 3 ? 1 : 0.7));
      });
      // collarette: the zigzag ring around the pupil
      ctx.beginPath();
      for (let k = 0; k <= 48; k++) {
        const a = (k / 48) * TAU;
        const rr = IR * (0.5 + 0.04 * (k % 2 ? 1 : -1));
        k ? ctx.lineTo(ix + Math.cos(a) * rr, iy + Math.sin(a) * rr) : ctx.moveTo(ix + Math.cos(a) * rr, iy + Math.sin(a) * rr);
      }
      stroke(ctx, "#ffc070", IR * 0.03, 0.6 * detail);
    }
    // limbal ring + pupil
    ctx.beginPath();
    ctx.arc(ix, iy, IR * 0.97, 0, TAU);
    stroke(ctx, "#0a0402", IR * 0.08, 0.9);
    const pr = IR * (0.36 + 0.1 * dilate(t));
    disc(ctx, ix, iy, pr, "#050202");
    // reflection: the fairy lights curved across the cornea, as a heart when close
    if (HEART_A > 0.02) {
      for (let k = 0; k < 26; k++) {
        const s = (k / 26) * TAU;
        const h = heartPt(s);
        const hx = ix - IR * 0.05 + h.x * IR * 0.42;
        const hy = iy + IR * 0.02 + h.y * IR * 0.42;
        glowDisc(ctx, hx, hy, IR * 0.07, "255,200,120", HEART_A * 0.9 * twinkle(t, k));
        disc(ctx, hx, hy, IR * 0.018, "#fff6dc", HEART_A);
      }
    }
    // main catch-light (a window of light, top-left) + a small one
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(ix - IR * 0.42, iy - IR * 0.45, IR * 0.2, IR * 0.14, -0.5, 0, TAU);
    ctx.fill();
    disc(ctx, ix + IR * 0.38, iy + IR * 0.36, IR * 0.06, "#ffffff", 0.85);
    // shadow of the upper lid + lashes on the eyeball
    ctx.globalAlpha = 1;
    ctx.fillStyle = vgrad(ctx, upC, upC + eh * 1.0, [[0, "rgba(40,10,5,0.75)"], [1, "rgba(40,10,5,0)"]]);
    ctx.fillRect(ex - ew * 1.2, upC - eh, ew * 2.4, eh * 2.2);
    ctx.restore();
  }
  // wet lower waterline + kajal
  ctx.beginPath();
  ctx.moveTo(L.x, L.y);
  ctx.quadraticCurveTo(ex, lowC, R.x, R.y);
  stroke(ctx, "#3a1a10", ew * 0.03, 0.7);
  ctx.beginPath();
  ctx.moveTo(L.x + (R.x - L.x) * 0.2, L.y + eh * 0.35);
  ctx.quadraticCurveTo(ex, lowC + eh * 0.16, R.x - (R.x - L.x) * 0.2, R.y + eh * 0.35);
  stroke(ctx, "#ffe8dc", ew * 0.018, 0.7);
  // upper lid line, thick kajal with a wing at the outer corner
  ctx.beginPath();
  ctx.moveTo(L.x, L.y);
  ctx.quadraticCurveTo(ux, upC, R.x, R.y);
  stroke(ctx, "#1a0c08", ew * 0.05, 1);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#0e0606";
  ctx.beginPath();
  ctx.moveTo(outer.x - side * ew * 0.12, outer.y - eh * 0.05);
  ctx.lineTo(outer.x + side * ew * 0.1, outer.y - eh * 0.3);
  ctx.lineTo(outer.x - side * ew * 0.02, outer.y + eh * 0.12);
  ctx.fill();
  // lashes
  UPPER_LASHES.forEach((l) => {
    const f = side < 0 ? 1 - l.f : l.f; // thicker toward the outer corner
    const u = 1 - f;
    const px = u * u * L.x + 2 * u * f * ux + f * f * R.x;
    const py = u * u * L.y + 2 * u * f * upC + f * f * R.y;
    const outw = (f - 0.5) * 2; // -1..1 across the lid
    const len = eh * 0.75 * l.len * (0.6 + 0.6 * (side < 0 ? 1 - l.f : l.f)) * (0.35 + 0.65 * o);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + outw * len * 0.3, py - len * 0.8, px + outw * len * 0.7 + side * len * 0.25, py - len * (0.7 + 0.3 * l.curl));
    stroke(ctx, "#120808", ew * 0.018, 0.95);
  });
  LOWER_LASHES.forEach((l) => {
    const f = side < 0 ? 1 - l.f : l.f;
    const u = 1 - f;
    const px = u * u * L.x + 2 * u * f * ex + f * f * R.x;
    const py = u * u * L.y + 2 * u * f * lowC + f * f * R.y;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + (f - 0.5) * eh * 0.4, py + eh * 0.35 * l.len);
    stroke(ctx, "#2a1410", ew * 0.012, 0.75);
  });
};

// ---------------------------------------------------------------- her, front / three-quarter (local units: face width 1)
const hairStrand = (ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, bend: number, w: number, c: string, a: number) => {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.bezierCurveTo(x0 + bend, lerp(y0, y1, 0.35), x1 - bend * 0.6, lerp(y0, y1, 0.7), x1, y1);
  stroke(ctx, c, w, a);
};
const face = (ctx: CanvasRenderingContext2D, t: number, cx: number, cy: number, S: number, detail: number) => {
  const turn = turnAt(t);
  const tx = turn * 0.12; // features slide toward where she looks
  const g = gazeAt(t);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(S, S);
  // ---- back hair: long, falling past the shoulders, moving in the wind
  const wv = wind(t);
  ctx.globalAlpha = 1;
  ctx.fillStyle = vgrad(ctx, -0.8, 1.8, [[0, "#3a2420"], [0.5, HAIR.base], [1, "#1c1010"]]);
  ctx.beginPath();
  ctx.moveTo(-0.05, -0.8);
  ctx.bezierCurveTo(-0.75, -0.78, -0.72, 0.4, -0.78 - wv * 0.03, 1.15);
  ctx.bezierCurveTo(-0.8, 1.5, -0.55 + wv * 0.05, 1.75, -0.35, 1.7);
  ctx.lineTo(0.35, 1.7);
  ctx.bezierCurveTo(0.6 + wv * 0.06, 1.75, 0.85 + wv * 0.05, 1.4, 0.8 + wv * 0.04, 1.1);
  ctx.bezierCurveTo(0.75, 0.4, 0.75, -0.78, -0.05, -0.8);
  ctx.fill();
  // sheen lines in the back hair (dark shapes need light in them to read)
  for (let k = 0; k < 18; k++) {
    const side = k % 2 ? 1 : -1;
    const x0 = side * (0.2 + (k / 18) * 0.45);
    hairStrand(ctx, x0 * 0.6, -0.55, side * (0.55 + (k % 5) * 0.05) + wv * 0.04, 1.2 + (k % 4) * 0.12, side * 0.18, 0.012, k % 3 ? HAIR.sheen : HAIR.warm, 0.55);
  }
  // ---- neck + shoulders + kurti
  ctx.fillStyle = vgrad(ctx, 0.5, 1.05, [[0, SKIN.low], [0.4, SKIN.mid], [1, SKIN.mid]]);
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(-0.15 + tx * 0.3, 0.5);
  ctx.lineTo(-0.17 + tx * 0.3, 1.0);
  ctx.lineTo(0.17 + tx * 0.3, 1.0);
  ctx.lineTo(0.15 + tx * 0.3, 0.5);
  ctx.fill();
  ell(ctx, tx * 0.3, 0.62, 0.17, 0.08, SKIN.deep, 0.5); // jaw shadow on the neck
  // collarbones
  ctx.beginPath();
  ctx.moveTo(-0.38, 1.12);
  ctx.quadraticCurveTo(-0.2, 1.04, -0.05, 1.1);
  ctx.moveTo(0.38, 1.12);
  ctx.quadraticCurveTo(0.2, 1.04, 0.05, 1.1);
  stroke(ctx, SKIN.hi, 0.012, 0.6);
  // kurti with a gold neckline
  ctx.fillStyle = vgrad(ctx, 1.0, 1.9, [[0, KURTI.hi], [0.4, KURTI.base], [1, "#4a0c24"]]);
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(-1.15, 1.95);
  ctx.bezierCurveTo(-1.1, 1.45, -0.75, 1.2, -0.32, 1.02);
  ctx.quadraticCurveTo(0, 1.32, 0.32, 1.02);
  ctx.bezierCurveTo(0.75, 1.2, 1.1, 1.45, 1.15, 1.95);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-0.32, 1.02);
  ctx.quadraticCurveTo(0, 1.32, 0.32, 1.02);
  stroke(ctx, KURTI.gold, 0.03, 1);
  for (let k = 0; k <= 12; k++) {
    const f = k / 12;
    const u = 1 - f;
    const px = u * u * -0.32 + 2 * u * f * 0 + f * f * 0.32;
    const py = u * u * 1.02 + 2 * u * f * 1.32 + f * f * 1.02;
    disc(ctx, px, py + 0.05, 0.012, "#fff2c0", 0.9 * twinkle(t, k));
  }
  // ---- dupatta: sheer pink over her left shoulder, gold border, fluttering
  const dw = wind(t, 1.3);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = `rgba(${DUPATTA},1)`;
  ctx.beginPath();
  ctx.moveTo(0.25, 1.0);
  ctx.bezierCurveTo(0.6, 0.95, 0.95, 1.05, 1.1 + dw * 0.08, 1.4);
  ctx.lineTo(1.25 + dw * 0.1, 1.95);
  ctx.lineTo(0.55, 1.95);
  ctx.bezierCurveTo(0.5, 1.5, 0.35, 1.2, 0.25, 1.0);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0.55, 1.95);
  ctx.bezierCurveTo(0.5, 1.5, 0.35, 1.2, 0.25, 1.0);
  stroke(ctx, KURTI.gold, 0.025, 0.95);
  for (let k = 0; k < 6; k++) {
    ctx.beginPath();
    ctx.moveTo(0.35 + k * 0.12, 1.05 + k * 0.02);
    ctx.quadraticCurveTo(0.45 + k * 0.13 + dw * 0.04, 1.45, 0.6 + k * 0.12 + dw * 0.06, 1.95);
    stroke(ctx, "#ffd0e0", 0.008, 0.5);
  }
  // ---- ears + jhumkas
  [-1, 1].forEach((s) => {
    const exr = s * 0.49 + tx * 0.5 * (s < 0 ? 1.2 : 0.6);
    ell(ctx, exr, 0.06, 0.06, 0.12, SKIN.low);
    ell(ctx, exr - s * 0.01, 0.06, 0.035, 0.08, SKIN.mid, 0.8);
    // jhumka: a gold bell with a fringe of pearls, swinging
    const sw = Math.sin(loop(t) * 4 + s) * 0.08 + wind(t, s) * 0.05;
    ctx.save();
    ctx.translate(exr, 0.17);
    ctx.rotate(sw);
    disc(ctx, 0, 0, 0.018, KURTI.gold);
    ctx.beginPath();
    ctx.moveTo(0, 0.02);
    ctx.lineTo(0, 0.07);
    stroke(ctx, KURTI.gold, 0.008, 1);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#e0a030";
    ctx.beginPath();
    ctx.arc(0, 0.13, 0.065, Math.PI, TAU);
    ctx.lineTo(0.065, 0.13);
    ctx.fill();
    ell(ctx, -0.02, 0.1, 0.02, 0.03, "#fff0b0", 0.9);
    for (let k = -3; k <= 3; k++) disc(ctx, k * 0.02, 0.15, 0.011, "#fff8ec", 0.95);
    disc(ctx, 0, 0.1, 0.12, "rgba(255,200,100,0.15)");
    ctx.restore();
  });
  // ---- face shape with warm key light from the fairy lights (screen-left) and teal rim (right)
  const fg = ctx.createLinearGradient(-0.5, -0.3, 0.55, 0.3);
  fg.addColorStop(0, SKIN.hi);
  fg.addColorStop(0.45, SKIN.mid);
  fg.addColorStop(0.85, SKIN.low);
  fg.addColorStop(1, "#5a6a70");
  ctx.globalAlpha = 1;
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0 + tx * 0.2, -0.72);
  ctx.bezierCurveTo(-0.3, -0.72, -0.49, -0.5, -0.48 + tx * 0.25, -0.15);
  ctx.bezierCurveTo(-0.47 + tx * 0.25, 0.15, -0.42 + tx * 0.3, 0.38, -0.26 + tx * 0.6, 0.56);
  ctx.bezierCurveTo(-0.16 + tx * 0.8, 0.66, -0.05 + tx, 0.69, 0.02 + tx, 0.69);
  ctx.bezierCurveTo(0.1 + tx, 0.69, 0.2 + tx * 0.8, 0.64, 0.28 + tx * 0.6, 0.55);
  ctx.bezierCurveTo(0.43 + tx * 0.3, 0.38, 0.47 + tx * 0.25, 0.15, 0.48 + tx * 0.25, -0.15);
  ctx.bezierCurveTo(0.49, -0.5, 0.3, -0.72, 0 + tx * 0.2, -0.72);
  ctx.fill();
  // teal rim light down the right jaw
  ctx.beginPath();
  ctx.moveTo(0.48 + tx * 0.25, -0.2);
  ctx.bezierCurveTo(0.47 + tx * 0.25, 0.15, 0.43 + tx * 0.3, 0.38, 0.28 + tx * 0.6, 0.55);
  stroke(ctx, HAIR.rim, 0.02, 0.7);
  // soft cheekbone light, cheek blush, temple shading
  glowDisc(ctx, -0.26 + tx, 0.08, 0.22, "255,214,180", 0.45);
  glowDisc(ctx, -0.36 + tx, 0.3, 0.14, "90,40,25", 0.25);
  glowDisc(ctx, 0.36 + tx, 0.3, 0.14, "90,40,25", 0.3);
  glowDisc(ctx, -0.25 + tx, 0.2, 0.15, "235,110,110", 0.35);
  glowDisc(ctx, 0.27 + tx, 0.2, 0.13, "220,100,100", 0.28);
  glowDisc(ctx, 0.4 + tx * 0.3, 0.1, 0.2, "70,30,20", 0.35);
  glowDisc(ctx, tx * 0.9, 0.62, 0.12, "255,220,190", 0.35); // chin highlight
  // ---- brows
  [-1, 1].forEach((s) => {
    const far = (s > 0) === turn < 0 ? 1 : 0; // the eye on the far side shrinks when she turns
    const k = 1 - Math.abs(turn) * 0.25 * far;
    const bx = s * 0.2 * k + tx;
    const by = -0.16 - (g.y < 0 ? -g.y * 0.03 : 0);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = "#3a1e14";
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const f = i / 20;
      const x = bx + s * (f - 0.45) * 0.24 * k;
      const y = by - Math.sin(f * Math.PI * 0.85) * 0.04 - 0.012 * (1 - f * 0.8);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    for (let i = 20; i >= 0; i--) {
      const f = i / 20;
      const x = bx + s * (f - 0.45) * 0.24 * k;
      const y = by - Math.sin(f * Math.PI * 0.85) * 0.04 + 0.012 * (1 - f * 0.8);
      ctx.lineTo(x, y);
    }
    ctx.fill();
    BROW.forEach((b) => {
      const f = b.f;
      const x = bx + s * (f - 0.45) * 0.24 * k;
      const y = by - Math.sin(f * Math.PI * 0.85) * 0.04 + b.off * 0.02 + (1 - f) * 0.01;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + s * 0.02 * b.len, y - 0.012 * b.len * (1 - f));
      stroke(ctx, "#2a1610", 0.004, 0.8);
    });
  });
  // ---- eyes
  [-1, 1].forEach((s) => {
    const far = (s > 0) === turn < 0 ? 1 : 0;
    const k = 1 - Math.abs(turn) * 0.25 * far;
    eye(ctx, t, s * 0.2 * k + tx, -0.02, 0.105 * k, 0.056, s, detail);
    // soft under-eye crease and the fold of the lower lid: natural, grown-up detail
    ctx.beginPath();
    ctx.moveTo(s * 0.2 - 0.07, 0.065);
    ctx.quadraticCurveTo(s * 0.2 + s * 0.01, 0.1, s * 0.2 + 0.08, 0.055);
    stroke(ctx, SKIN.low, 0.004, 0.18);
  });
  // ---- nose: bridge light, side shadow, soft tip, nostrils, a tiny stud
  const nx = tx * 1.35;
  for (let k = 0; k < 8; k++) {
    const f = k / 7;
    glowDisc(ctx, nx - 0.05 - f * 0.02, -0.04 + f * 0.26, 0.05, "120,60,35", 0.12);
    glowDisc(ctx, nx + 0.015, -0.04 + f * 0.22, 0.035, "255,220,190", 0.14);
  }
  glowDisc(ctx, nx + 0.005, 0.24, 0.06, "255,215,185", 0.55);
  ell(ctx, nx - 0.05, 0.275, 0.022, 0.012, "#4a1e14", 0.8, 0.3);
  ell(ctx, nx + 0.05, 0.275, 0.022, 0.012, "#4a1e14", 0.8, -0.3);
  ctx.beginPath();
  ctx.moveTo(nx - 0.08, 0.26);
  ctx.quadraticCurveTo(nx, 0.31, nx + 0.08, 0.26);
  stroke(ctx, SKIN.low, 0.012, 0.6);
  disc(ctx, nx - 0.065, 0.245, 0.01, "#ffffff", 0.95 * twinkle(t, 9));
  glowDisc(ctx, nx - 0.065, 0.245, 0.03, "255,240,200", 0.4 * twinkle(t, 9));
  // ---- lips: cupid's bow, fuller lower lip, gloss
  const lx = tx * 1.2;
  const ly = 0.42;
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#b8404c";
  ctx.beginPath();
  ctx.moveTo(lx - 0.13, ly);
  ctx.quadraticCurveTo(lx - 0.06, ly - 0.055, lx - 0.015, ly - 0.035);
  ctx.quadraticCurveTo(lx, ly - 0.025, lx + 0.015, ly - 0.035);
  ctx.quadraticCurveTo(lx + 0.06, ly - 0.055, lx + 0.13, ly);
  ctx.quadraticCurveTo(lx, ly + 0.012, lx - 0.13, ly);
  ctx.fill();
  ctx.fillStyle = "#d85a64";
  ctx.beginPath();
  ctx.moveTo(lx - 0.125, ly + 0.002);
  ctx.quadraticCurveTo(lx, ly + 0.012, lx + 0.125, ly + 0.002);
  ctx.quadraticCurveTo(lx + 0.06, ly + 0.085, lx, ly + 0.085);
  ctx.quadraticCurveTo(lx - 0.06, ly + 0.085, lx - 0.125, ly + 0.002);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(lx - 0.13, ly);
  ctx.quadraticCurveTo(lx, ly + 0.014, lx + 0.13, ly);
  stroke(ctx, "#5a1018", 0.012, 0.9);
  ell(ctx, lx - 0.03, ly + 0.045, 0.035, 0.012, "#ffd0d4", 0.75);
  ell(ctx, lx + 0.04, ly - 0.03, 0.02, 0.007, "#ffc8cc", 0.5);
  // a soft smile at the corners once she sees us
  const smile = easeInOut(prog(t, 5.0, 5.8));
  [-1, 1].forEach((s) => {
    ctx.beginPath();
    ctx.moveTo(lx + s * 0.13, ly);
    ctx.quadraticCurveTo(lx + s * 0.145, ly - 0.01 * smile, lx + s * 0.155, ly - 0.025 * smile);
    stroke(ctx, "#6a2020", 0.01, 0.6 * smile);
  });
  // ---- bindi
  disc(ctx, tx * 1.05, -0.27, 0.022, "#c8102e");
  disc(ctx, tx * 1.05 - 0.006, -0.276, 0.007, "#ff8a8a", 0.9);
  // ---- front hair: crown with a soft hairline and a middle parting
  ctx.globalAlpha = 1;
  ctx.fillStyle = vgrad(ctx, -0.95, -0.3, [[0, "#3a2420"], [1, HAIR.base]]);
  ctx.beginPath();
  ctx.moveTo(-0.52 + tx * 0.2, -0.1);
  ctx.bezierCurveTo(-0.6, -0.75, -0.25, -0.95, tx * 0.3, -0.93);
  ctx.bezierCurveTo(0.25, -0.95, 0.6, -0.75, 0.52 + tx * 0.2, -0.1);
  ctx.bezierCurveTo(0.47, -0.3, 0.4, -0.5, tx * 0.3 + 0.05, -0.54);
  ctx.quadraticCurveTo(tx * 0.3, -0.5, tx * 0.3 - 0.05, -0.54);
  ctx.bezierCurveTo(-0.4, -0.5, -0.47, -0.3, -0.52 + tx * 0.2, -0.1);
  ctx.fill();
  // combed strands from the parting, warm on the lit side, teal on the other
  for (let k = 0; k < 14; k++) {
    const sd = k % 2 ? 1 : -1;
    const f = Math.floor(k / 2) / 7;
    ctx.beginPath();
    ctx.moveTo(tx * 0.3 + sd * 0.01, -0.9);
    ctx.bezierCurveTo(sd * (0.15 + f * 0.25), -0.92 + f * 0.05, sd * (0.35 + f * 0.15), -0.7 + f * 0.1, sd * (0.45 + f * 0.04) + tx * 0.2, -0.3 + f * 0.15);
    stroke(ctx, sd < 0 ? (k % 4 === 1 ? HAIR.sheen : HAIR.warm) : k % 4 === 0 ? HAIR.rim : HAIR.sheen, 0.009, 0.6);
  }
  ctx.beginPath();
  ctx.moveTo(tx * 0.3, -0.93);
  ctx.lineTo(tx * 0.3, -0.56);
  stroke(ctx, SKIN.low, 0.01, 0.7);
  // two curtains framing the face, falling over the shoulders
  ctx.fillStyle = HAIR.base;
  [-1, 1].forEach((s) => {
    ctx.beginPath();
    ctx.moveTo(tx * 0.3, -0.74);
    ctx.bezierCurveTo(s * 0.35, -0.8, s * 0.56, -0.5, s * 0.5 + tx * 0.2, -0.05);
    ctx.bezierCurveTo(s * 0.5, 0.25, s * 0.52, 0.8, s * 0.6 + wv * 0.02, 1.35);
    ctx.quadraticCurveTo(s * 0.66 + wv * 0.03, 1.6, s * 0.72 + wv * 0.04, 1.68);
    ctx.quadraticCurveTo(s * 0.76 + wv * 0.03, 1.5, s * 0.78 + wv * 0.03, 1.35);
    ctx.bezierCurveTo(s * 0.74, 0.5, s * 0.68, -0.6, s * 0.1, -0.83);
    ctx.closePath();
    ctx.fill();
    // strand lines with warm and teal sheen
    for (let k = 0; k < 9; k++) {
      const f = k / 9;
      hairStrand(ctx, s * (0.42 + f * 0.05), -0.4, s * (0.6 + f * 0.17) + wv * 0.02, 0.5 + f * 1.0, s * 0.1, 0.008, s < 0 ? (k % 2 ? HAIR.warm : HAIR.sheen) : k % 2 ? HAIR.rim : HAIR.sheen, s < 0 ? 0.6 : 0.45);
    }
  });
  ctx.beginPath();
  ctx.moveTo(tx * 0.3, -0.83);
  ctx.lineTo(tx * 0.3 + 0.005, -0.7);
  stroke(ctx, SKIN.mid, 0.012, 0.8);
  // loose strands lifting in the wind at the sides, one wisp across the cheek
  STRANDS.forEach((st, k) => {
    const w = wind(t, st.p);
    const x0 = st.side * (0.44 + st.off * 0.08);
    const y0 = -0.45 + st.off * 0.3;
    hairStrand(ctx, x0, y0, x0 + st.side * (0.1 + 0.12 * st.len) + w * 0.06, y0 + 0.5 + st.len * 0.4, st.side * 0.06 + w * 0.04, st.w * 0.45, k % 3 ? HAIR.sheen : HAIR.warm, 0.55);
  });
  const cw = wind(t, 0.7);
  void cw;
  // flyaways lit at the top of her head
  FLY.forEach((f) => {
    const w = wind(t, f.p);
    ctx.beginPath();
    ctx.moveTo(f.x * 0.7, -0.9);
    ctx.quadraticCurveTo(f.x * 0.75 + w * 0.03, -0.93 - f.len * 0.2, f.x * 0.85 + w * 0.05, -0.9 - f.len * 0.35);
    stroke(ctx, "#ffd6a0", 0.003, 0.45);
  });
  ctx.restore();
};

// ---------------------------------------------------------------- her, in profile (wide shot)
const profile = (ctx: CanvasRenderingContext2D, t: number, cx: number, cy: number, S: number) => {
  const wv = wind(t);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(S, S);
  // long hair streaming behind her (to the right)
  ctx.globalAlpha = 1;
  ctx.fillStyle = HAIR.base;
  ctx.beginPath();
  ctx.moveTo(-0.15, -0.75);
  ctx.bezierCurveTo(0.45, -0.85, 0.65, -0.3, 0.7 + wv * 0.08, 0.3);
  ctx.bezierCurveTo(0.9 + wv * 0.15, 0.9, 1.3 + wv * 0.2, 1.4, 1.45 + wv * 0.25, 1.6);
  ctx.bezierCurveTo(1.0, 1.55, 0.5, 1.2, 0.25, 0.7);
  ctx.lineTo(0.05, 0.2);
  ctx.closePath();
  ctx.fill();
  for (let k = 0; k < 10; k++) {
    const f = k / 10;
    hairStrand(ctx, -0.05 + f * 0.3, -0.7 + f * 0.1, 0.9 + f * 0.6 + wv * 0.2, 0.6 + f * 1.0, 0.3, 0.02, k % 2 ? HAIR.warm : HAIR.rim, 0.6);
  }
  // shoulders + kurti, dupatta trailing in the wind
  ctx.fillStyle = vgrad(ctx, 0.8, 2.2, [[0, KURTI.hi], [1, "#4a0c24"]]);
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(-0.35, 2.3);
  ctx.bezierCurveTo(-0.4, 1.3, -0.25, 1.0, 0.05, 0.95);
  ctx.bezierCurveTo(0.45, 0.98, 0.6, 1.3, 0.62, 2.3);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-0.25, 1.05);
  ctx.bezierCurveTo(-0.2, 1.4, -0.3, 1.9, -0.32, 2.3);
  stroke(ctx, KURTI.gold, 0.03, 0.9);
  const dw = wind(t, 1.3);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = `rgba(${DUPATTA},1)`;
  ctx.beginPath();
  ctx.moveTo(0.1, 0.95);
  ctx.bezierCurveTo(0.7, 1.0, 1.3 + dw * 0.2, 0.9, 1.9 + dw * 0.3, 1.1);
  ctx.lineTo(1.8 + dw * 0.3, 1.5);
  ctx.bezierCurveTo(1.2, 1.4, 0.7, 1.5, 0.4, 1.6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1.9 + dw * 0.3, 1.1);
  ctx.lineTo(1.8 + dw * 0.3, 1.5);
  stroke(ctx, KURTI.gold, 0.04, 0.9);
  // neck
  ctx.fillStyle = SKIN.mid;
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(-0.12, 0.45);
  ctx.lineTo(-0.05, 1.0);
  ctx.lineTo(0.22, 1.0);
  ctx.lineTo(0.2, 0.4);
  ctx.fill();
  // face in profile, looking left: forehead, nose, lips, chin
  const fgr = ctx.createLinearGradient(-0.5, 0, 0.3, 0);
  fgr.addColorStop(0, SKIN.hi);
  fgr.addColorStop(0.5, SKIN.mid);
  fgr.addColorStop(1, SKIN.low);
  ctx.fillStyle = fgr;
  ctx.beginPath();
  ctx.moveTo(0.1, -0.75);
  ctx.bezierCurveTo(-0.25, -0.76, -0.38, -0.5, -0.36, -0.2); // forehead
  ctx.quadraticCurveTo(-0.37, -0.1, -0.4, -0.05); // brow to bridge
  ctx.lineTo(-0.5, 0.18); // nose
  ctx.quadraticCurveTo(-0.5, 0.22, -0.42, 0.23);
  ctx.quadraticCurveTo(-0.4, 0.27, -0.43, 0.3); // upper lip
  ctx.quadraticCurveTo(-0.4, 0.34, -0.43, 0.38); // lower lip
  ctx.quadraticCurveTo(-0.37, 0.43, -0.36, 0.47);
  ctx.quadraticCurveTo(-0.37, 0.56, -0.28, 0.6); // chin
  ctx.quadraticCurveTo(-0.1, 0.6, 0.05, 0.5); // jaw
  ctx.lineTo(0.25, 0.1);
  ctx.lineTo(0.3, -0.5);
  ctx.closePath();
  ctx.fill();
  // warm rim on her profile edge from the fairy lights
  ctx.beginPath();
  ctx.moveTo(-0.33, -0.55);
  ctx.bezierCurveTo(-0.38, -0.4, -0.36, -0.2, -0.4, -0.05);
  ctx.lineTo(-0.5, 0.18);
  ctx.quadraticCurveTo(-0.5, 0.22, -0.42, 0.23);
  ctx.quadraticCurveTo(-0.4, 0.27, -0.43, 0.3);
  ctx.quadraticCurveTo(-0.4, 0.34, -0.43, 0.38);
  ctx.quadraticCurveTo(-0.37, 0.43, -0.36, 0.47);
  ctx.quadraticCurveTo(-0.37, 0.56, -0.28, 0.6);
  stroke(ctx, "#ffd6a0", 0.035, 0.9);
  // lips colour, eye with lashes, brow, blush, ear + jhumka
  ell(ctx, -0.41, 0.33, 0.035, 0.05, "#c8485a", 0.9);
  ell(ctx, -0.27, -0.03, 0.06, 0.03, "#f6eee8", 1);
  disc(ctx, -0.3, -0.03, 0.025, "#3a1808");
  disc(ctx, -0.31, -0.04, 0.008, "#ffffff");
  ctx.beginPath();
  ctx.moveTo(-0.22, -0.07);
  ctx.quadraticCurveTo(-0.28, -0.08, -0.34, -0.04);
  stroke(ctx, "#0e0606", 0.02, 1);
  for (let k = 0; k < 6; k++) {
    ctx.beginPath();
    ctx.moveTo(-0.33 + k * 0.016, -0.05);
    ctx.lineTo(-0.37 + k * 0.012, -0.11);
    stroke(ctx, "#0e0606", 0.008, 0.9);
  }
  ctx.beginPath();
  ctx.moveTo(-0.18, -0.17);
  ctx.quadraticCurveTo(-0.27, -0.2, -0.36, -0.16);
  stroke(ctx, "#2a1610", 0.025, 0.9);
  glowDisc(ctx, -0.22, 0.15, 0.12, "235,110,110", 0.35);
  ell(ctx, 0.1, 0.03, 0.06, 0.1, SKIN.low);
  const sw = Math.sin(loop(t) * 4) * 0.1;
  ctx.save();
  ctx.translate(0.1, 0.14);
  ctx.rotate(sw);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#e0a030";
  ctx.beginPath();
  ctx.arc(0, 0.1, 0.06, Math.PI, TAU);
  ctx.fill();
  for (let k = -2; k <= 2; k++) disc(ctx, k * 0.022, 0.12, 0.012, "#fff8ec");
  glowDisc(ctx, 0, 0.08, 0.12, "255,200,100", 0.3);
  ctx.restore();
  // hair over the top of the head, with flyaways
  ctx.fillStyle = HAIR.base;
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(-0.3, -0.5);
  ctx.bezierCurveTo(-0.25, -0.85, 0.3, -0.9, 0.45, -0.5);
  ctx.bezierCurveTo(0.3, -0.3, 0.2, -0.1, 0.12, 0.0);
  ctx.bezierCurveTo(0.05, -0.3, -0.1, -0.55, -0.3, -0.5);
  ctx.fill();
  hairStrand(ctx, -0.25, -0.6, 0.4, -0.45, 0.1, 0.02, HAIR.warm, 0.8);
  hairStrand(ctx, -0.2, -0.72, 0.45, -0.6, 0.05, 0.015, HAIR.rim, 0.7);
  FLY.forEach((f, k) => {
    if (k > 7) return;
    const w = wind(t, f.p);
    ctx.beginPath();
    ctx.moveTo(f.x * 0.4, -0.76);
    ctx.quadraticCurveTo(f.x * 0.4 + 0.1, -0.88, f.x * 0.4 + 0.3 + w * 0.05, -0.8 - f.len * 0.4);
    stroke(ctx, "#ffd6a0", 0.01, 0.7);
  });
  ctx.restore();
};

// ---------------------------------------------------------------- fairy lights
const fairyString = (ctx: CanvasRenderingContext2D, t: number, x0: number, y0: number, x1: number, y1: number, sag: number, n: number, s: number, seed: number) => {
  const sway = Math.sin(loop(t) * 2 + seed) * sag * 0.06;
  const at = (f: number) => ({ x: lerp(x0, x1, f), y: lerp(y0, y1, f) + Math.sin(f * Math.PI) * (sag + sway) });
  ctx.beginPath();
  for (let k = 0; k <= 30; k++) {
    const p = at(k / 30);
    k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
  }
  stroke(ctx, "#3a3a2a", 0.35 * s, 0.9);
  for (let k = 0; k < n; k++) {
    const p = at((k + 0.5) / n);
    const tw = twinkle(t, k + seed * 7);
    glowDisc(ctx, p.x, p.y + 1.2 * s, 6 * s, "255,180,80", 0.5 * tw);
    ell(ctx, p.x, p.y + 1.2 * s, 0.8 * s, 1.1 * s, "#fff3c8", tw);
    disc(ctx, p.x - 0.2 * s, p.y + 0.8 * s, 0.3 * s, "#ffffff", tw);
  }
};

// ---------------------------------------------------------------- shot 1/5: the rooftop
const HZ = WH * 0.56;
const RAIL = WH * 0.74;
const GIRL = { x: COLS * 0.64, y: WH * 0.45, s: 26 };
const wideCam = (t: number) => {
  // slow push-in at the start, the same move in reverse at the end: frame 450 == frame 0
  const p = t < 7 ? easeInOut(prog(t, 0, 3.0)) : 1 - easeInOut(prog(t, 12.3, 15));
  return { z: 1 + 0.35 * p, fx: lerp(CX, GIRL.x - 10, p), fy: lerp(WH * 0.5, GIRL.y + 6, p) };
};
const sceneWide = (ctx: CanvasRenderingContext2D, cols: number, t: number) => {
  const cam = wideCam(t);
  ctx.save();
  ctx.translate(cols / 2, (WH * 0.5) / ASPECT);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-cam.fx, -cam.fy / ASPECT);
  withAspect(ctx, () => {
    // night sky: deep teal to violet, warm city glow at the horizon
    ctx.globalAlpha = 1;
    ctx.fillStyle = vgrad(ctx, -40, HZ + 10, [[0, "#03101e"], [0.45, "#0c2a44"], [0.75, "#3a2a6a"], [1, "#b0507a"]]);
    ctx.fillRect(-60, -40, COLS + 120, WH + 80);
    STARS.forEach((s) => dot(ctx, s.x, s.y, "#dfe8ff", s.b * (0.55 + 0.45 * Math.sin(loop(t) * s.k + s.p))));
    ctx.globalAlpha = 1;
    // crescent moon
    glowDisc(ctx, COLS * 0.2, WH * 0.14, 24, "200,220,255", 0.4);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#f4f2e6";
    ctx.beginPath();
    ctx.arc(COLS * 0.2, WH * 0.14, 6.5, 0, TAU);
    ctx.arc(COLS * 0.2 + 2.6, WH * 0.14 - 1.4, 6.0, 0, TAU, true);
    ctx.fill("evenodd");
    // city: far towers with lit windows, aviation lights
    TOWERS.forEach((tw, k) => {
      const top = HZ - tw.h * (tw.far ? 0.7 : 1);
      const base = tw.far ? "#2a2550" : "#1c1838";
      ctx.globalAlpha = 1;
      ctx.fillStyle = base;
      ctx.fillRect(tw.x, top, tw.w, RAIL - top + 10);
      ctx.fillStyle = tw.far ? "#4a3a78" : "#3a3070";
      ctx.fillRect(tw.x + tw.w * 0.75, top, tw.w * 0.25, RAIL - top + 10);
      let i = 0;
      for (let yy = top + 2; yy < RAIL; yy += 3.2)
        for (let xx = tw.x + 1; xx < tw.x + tw.w - 1.4; xx += 2.4) {
          const v = tw.win[i++ % tw.win.length];
          if (v > 0.55) {
            const flick = v > 0.97 ? 0.5 + 0.5 * Math.sin(loop(t) * 5 + k) : 1;
            ctx.globalAlpha = (tw.far ? 0.6 : 0.9) * flick;
            ctx.fillStyle = v > 0.85 ? "#ffd890" : v > 0.7 ? "#ffaa60" : "#9ad8ff";
            ctx.fillRect(xx, yy, 1.2, 1.5);
          }
        }
      if (tw.red && !tw.far) glowDisc(ctx, tw.x + tw.w / 2, top - 1, 3, "255,60,60", 0.5 + 0.5 * Math.sin(loop(t) * 4 + k));
    });
    // haze over the city
    ctx.globalAlpha = 1;
    ctx.fillStyle = vgrad(ctx, HZ - 20, RAIL, [[0, "rgba(176,80,122,0)"], [1, "rgba(176,80,122,0.35)"]]);
    ctx.fillRect(-60, HZ - 20, COLS + 120, RAIL - HZ + 20);
    // the girl, behind the railing
    profile(ctx, t, GIRL.x, GIRL.y, GIRL.s);
    // railing: posts and two rails, lit from the fairy lights
    ctx.globalAlpha = 1;
    ctx.fillStyle = vgrad(ctx, RAIL, WH + 20, [[0, "#5a3a3a"], [0.2, "#3a2428"], [1, "#160c10"]]);
    ctx.fillRect(-60, RAIL + 6, COLS + 120, WH);
    for (let x = -10; x < COLS + 10; x += 9) {
      ctx.fillStyle = "#2a2a34";
      ctx.fillRect(x, RAIL - 14, 1.6, 20);
      ctx.fillStyle = "#c8a070";
      ctx.fillRect(x, RAIL - 14, 0.5, 20);
    }
    [RAIL - 14, RAIL - 4].forEach((y) => {
      ctx.fillStyle = "#3a3a44";
      ctx.fillRect(-60, y, COLS + 120, 1.6);
      ctx.fillStyle = "#ffcf90";
      ctx.globalAlpha = 0.8;
      ctx.fillRect(-60, y, COLS + 120, 0.5);
      ctx.globalAlpha = 1;
    });
    // terracotta floor tiles in perspective
    for (let k = 0; k < 9; k++) {
      ctx.beginPath();
      ctx.moveTo(CX + (k - 4) * 8, RAIL + 6);
      ctx.lineTo(CX + (k - 4) * 40, WH + 20);
      stroke(ctx, "#7a4a3a", 0.4, 0.5);
    }
    [RAIL + 14, RAIL + 26, RAIL + 44].forEach((y) => {
      ctx.beginPath();
      ctx.moveTo(-60, y);
      ctx.lineTo(COLS + 60, y);
      stroke(ctx, "#7a4a3a", 0.4, 0.5);
    });
    // potted plant at the left corner
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#9a4a2a";
    ctx.fillRect(8, RAIL + 2, 16, 14);
    ctx.fillStyle = "#d07a4a";
    ctx.fillRect(7, RAIL, 18, 3);
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI / 2 + (k - 4) * 0.25 + Math.sin(loop(t) * 2 + k) * 0.04;
      ctx.beginPath();
      ctx.moveTo(16, RAIL);
      ctx.quadraticCurveTo(16 + Math.cos(a) * 8, RAIL + Math.sin(a) * 12, 16 + Math.cos(a) * 14, RAIL + Math.sin(a) * 20);
      stroke(ctx, k % 2 ? "#4a9a4a" : "#7ac06a", 1.2, 0.95);
    }
    // warm light pooled on the floor
    glowDisc(ctx, GIRL.x - 20, RAIL + 20, 50, "255,170,90", 0.25);
    // fairy lights: two strings across the top, one along the railing
    fairyString(ctx, t, -20, 10, COLS + 20, 24, 22, BULBS, 1.1, 0);
    fairyString(ctx, t, -20, 46, COLS * 0.55, 30, 10, 11, 0.9, 1);
    fairyString(ctx, t, -10, RAIL - 15, COLS + 10, RAIL - 15, 4, 16, 0.9, 2);
  });
  ctx.restore();
};

// ---------------------------------------------------------------- shots 2-4: her face, one camera
// S = face width on screen. f = the point of her face kept at screen (sx, sy).
const faceCam = (t: number) => {
  // eyes only: a slow slide across both eyes, then into one
  const S = KEYS(t, [[0, 290], [2.8, 300], [4.2, 340], [5.6, 340], [6.4, 290], [9.3, 300], [10.4, 640], [12.2, 700], [13.6, 290], [15, 290]]);
  const zIn = easeInOut(prog(t, 9.3, 10.4)) * (1 - easeInOut(prog(t, 12.2, 13.6)));
  const full = 0;
  const slide = KEYS(t, [[0, 0], [2.8, 0], [4.2, 0.09], [5.6, -0.09], [6.4, 0], [15, 0]]);
  const fx = lerp(slide, -0.2, zIn);
  const fy = lerp(lerp(-0.02, 0.12, full), -0.02, zIn);
  return { S, fx, fy, sx: CX, sy: lerp(WH * 0.56, WH * 0.5, full), zIn };
};
const sceneFace = (ctx: CanvasRenderingContext2D, cols: number, t: number) => {
  const cam = faceCam(t);
  ctx.save();
  withAspect(ctx, () => {
    // plain dark background, one warm soft light from the left
    ctx.globalAlpha = 1;
    ctx.fillStyle = vgrad(ctx, -20, WH + 20, [[0, "#140a10"], [1, "#0a0608"]]);
    ctx.fillRect(-60, -20, COLS + 120, WH + 60);
    glowDisc(ctx, CX - 30, WH * 0.45, 120, "120,60,40", 0.35);
    const detail = Math.min(1, prog(cam.S, 80, 260) + 0.3 * prog(cam.S, 50, 100));
    HEART_A = prog(cam.S, 380, 620);
    face(ctx, t, cam.sx - cam.fx * cam.S, cam.sy - cam.fy * cam.S, cam.S, detail);
  });
  ctx.restore();
};
const drawScene: DrawFn = (ctx, cols, rows, t) => {
  sceneFace(ctx, cols, t);
  ctx.globalAlpha = 1;
};
// ---------------------------------------------------------------- code shown
export const CODE = `LIGHT = dict(key=WARM, side="left", background=None)

def her(t, turn):
    face(width=1, key=AMBER, rim=TEAL)
    jhumkas(swing=sin(t)); bindi(); kajal(soft=True)
    hair.part(middle=True); strands(16, blow=wind(t))
    return look_at(you, at=3.1)

def eye(cx, open):
    lids(almond=True); lashes(upper=36, lower=16)
    iris(colour=HONEY, fibres=120, collarette=True)
    pupil(dilate=at(10.2))   # when she sees you
    reflect(light, shape=HEART)

camera = [eyes(0), slide(3), eyes(6), into_eye(9.3), eyes(13.6)]
for frame in range(450):
    t = frame / 30
    draw(camera(t), blink(t), look_up(6.3))
    write(to_ascii(frame, ramp=" .:-=+*#%@"))
`;
const CODE_START = 0.25;
const CPS = CODE.length / (DURATION - 1.0 - CODE_START);
const stateWord = (t: number) => {
  if (t < 1.5) return "opening";
  if (t < 3.1) return "shy";
  if (t < 6.3) return "found you";
  if (t < 9.3) return "looking up";
  if (t < 13.6) return "a heart in her eye";
  return "closing";
};

const Message: React.FC<{ t: number }> = ({ t }) => {
  const a = prog(t, MESSAGE[0], MESSAGE[0] + 0.7) * (1 - prog(t, MESSAGE[1] - 0.5, MESSAGE[1]));
  if (a <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        top: ART_H * 0.035,
        left: 0,
        right: 0,
        textAlign: "center",
        fontFamily: serif,
        fontStyle: "italic",
        fontSize: 88,
        lineHeight: "96px",
        color: "#fff4ea",
        opacity: a,
        transform: `translateY(${(1 - a) * 14}px)`,
        textShadow: "0 0 30px rgba(0,0,0,0.95), 0 0 24px rgba(255,170,90,0.55), 0 0 4px rgba(255,255,255,0.6)",
      }}
    >
      <div>I'd know these eyes</div>
      <div>in any language.</div>
    </div>
  );
};

export const Eyes: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const typed = CODE.slice(0, typedChars(t, CODE_START, CPS)).split("\n").length;
  const codeH = H - ART_H - STATUS_H - TAB_H;
  return (
    <CodeArtLayout
      split={SPLIT}
      fontFamily={mono}
      fileName="her_eyes.py"
      status={[WATERMARK, `eyes  ${stateWord(t)}   light warm   background none`, `blinks  ${BLINKS.filter(([s]) => t > s).length}   heartbeat  ${Math.round(72 + 18 * prog(t, 4.6, 6.0) * (1 - prog(t, 12.5, 14.5)))} bpm   line ${typed}`]}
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
          backdrop={0.82}
          backdropScale={6}
          colourBoost={0.5}
          grade="saturate(1.3) contrast(1.12) brightness(1.05)"
        />
      }
      overlay={<Message t={t} />}
      code={<CodePanel code={CODE} width={W} height={codeH} fontFamily={mono} fontSize={23} start={CODE_START} cps={CPS} startLine={1} />}
    />
  );
};
