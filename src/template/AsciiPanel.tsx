import React, { useLayoutEffect, useRef } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { hash2 } from "./timeline";

/**
 * Draws a picture out of monospace characters.
 *
 * Source: `draw` paints the scene with the normal canvas 2D API onto a tiny
 * canvas of cols x rows pixels (one pixel = one character cell). That makes
 * any source possible: shapes drawn from maths, a still image (ctx.drawImage),
 * or video frames (drawImage of a frame from an image sequence).
 *
 * Each cell then becomes one glyph: brightness picks the character from
 * `ramp`, the pixel colour tints it. `visibility` can hide cells one by one
 * (assemble / dissolve effects), using the per-cell random value it receives.
 */
export type DrawFn = (ctx: CanvasRenderingContext2D, cols: number, rows: number, t: number) => void;
export type VisibilityFn = (i: number, j: number, rand: number, t: number) => number;

export type AsciiPanelProps = {
  width: number;
  height: number;
  cols: number;
  /** cell height / cell width; monospace glyphs are about 1.6-1.9 */
  cellAspect?: number;
  ramp?: string;
  draw: DrawFn;
  visibility?: VisibilityFn;
  /** 0 = one ink colour for all glyphs, 1 = full per-cell colour */
  colour?: number;
  ink?: [number, number, number];
  /** lift dark colours so tinted glyphs stay readable (0..1) */
  colourBoost?: number;
  /** glow strength 0..1 (blurred copy added on top) */
  glow?: number;
  glowRadius?: number;
  /** cells darker than this are left empty */
  threshold?: number;
  /** paint the scene itself, softly, under the characters (0 = glyphs only). Makes shapes read clearly. */
  backdrop?: number;
  /** colour grade for the whole panel, e.g. "saturate(1.4) contrast(1.2)" */
  grade?: string;
  /** draw the backdrop at this many pixels per cell for sharp edges (1 = same as the glyph grid) */
  backdropScale?: number;
  /** frame-to-frame character shimmer, 0..1 */
  shimmer?: number;
  fontFamily: string;
  fontWeight?: number;
};

export const DEFAULT_RAMP = " .:-=+*#%@";

/** Paints the scene onto a cols x rows canvas and returns its RGBA pixels. */
export const rasterize = (draw: DrawFn, cols: number, rows: number, t: number) => {
  const src = document.createElement("canvas");
  src.width = cols;
  src.height = rows;
  const sctx = src.getContext("2d", { willReadFrequently: true })!;
  sctx.fillStyle = "#000";
  sctx.fillRect(0, 0, cols, rows);
  sctx.save();
  draw(sctx, cols, rows, t);
  sctx.restore();
  return sctx.getImageData(0, 0, cols, rows).data;
};

/** Number of glyphs a frame will show (for live counters in the status block). */
export const countGlyphs = (
  draw: DrawFn,
  cols: number,
  rows: number,
  t: number,
  visibility?: VisibilityFn,
  threshold = 0.06,
) => {
  const px = rasterize(draw, cols, rows, t);
  let n = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const k = (j * cols + i) * 4;
      let lum = Math.max(px[k], px[k + 1], px[k + 2]) / 255;
      if (visibility) lum *= visibility(i, j, hash2(i, j, 7), t);
      if (lum >= threshold) n++;
    }
  return n;
};

/** Rows the panel will have for a given size (handy for scene maths). */
export const gridSize = (width: number, height: number, cols: number, cellAspect = 1.75) => {
  const cellW = width / cols;
  return { cols, rows: Math.floor(height / (cellW * cellAspect)), cellW, cellH: cellW * cellAspect };
};

export const AsciiPanel: React.FC<AsciiPanelProps> = ({
  width,
  height,
  cols,
  cellAspect = 1.75,
  ramp = DEFAULT_RAMP,
  draw,
  visibility,
  colour = 1,
  ink = [240, 225, 205],
  colourBoost = 0.35,
  glow = 0.6,
  glowRadius = 10,
  threshold = 0.06,
  shimmer = 0.15,
  backdrop = 0,
  grade,
  backdropScale = 1,
  fontFamily,
  fontWeight = 600,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const main = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLCanvasElement | null>(null); // reused every frame (no per-frame canvas allocation)

  const cellW = width / cols;
  const cellH = cellW * cellAspect;
  const rows = Math.floor(height / cellH);

  useLayoutEffect(() => {
    // 1. paint the scene small
    const px = rasterize(draw, cols, rows, t);

    // 2. one glyph per cell
    const c = main.current!;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (backdrop > 0) {
      const S = Math.max(1, backdropScale);
      if (!backRef.current) backRef.current = document.createElement("canvas");
      const big = backRef.current;
      if (big.width !== cols * S) big.width = cols * S;
      if (big.height !== rows * S) big.height = rows * S;
      const bctx = big.getContext("2d")!;
      bctx.fillStyle = "#000";
      bctx.fillRect(0, 0, big.width, big.height);
      if (S > 1) {
        bctx.save();
        bctx.scale(S, S);
        draw(bctx, cols, rows, t);
        bctx.restore();
      } else {
        bctx.putImageData(new ImageData(new Uint8ClampedArray(px), cols, rows), 0, 0);
      }
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.globalAlpha = backdrop;
      ctx.drawImage(big, 0, 0, cols * cellW, rows * cellH);
      ctx.restore();
    }
    ctx.font = `${fontWeight} ${Math.round(cellH * 0.86)}px ${fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const n = ramp.length - 1;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = (j * cols + i) * 4;
        const r = px[k], g = px[k + 1], b = px[k + 2];
        let lum = Math.max(r, g, b) / 255;
        if (visibility) lum *= visibility(i, j, hash2(i, j, 7), t);
        if (lum < threshold) continue;
        const sh = shimmer > 0 ? (hash2(i, j, frame) - 0.5) * shimmer : 0;
        const idx = Math.max(1, Math.min(n, Math.round((lum + sh) * n)));
        const ch = ramp[idx];
        if (ch === " ") continue;
        // colour: normalise towards full brightness, then blend with ink
        const m = Math.max(r, g, b, 1);
        const boost = (v: number) => {
          const norm = (v / m) * 255;
          return norm * (1 - colourBoost) * lum + norm * colourBoost;
        };
        const cr = boost(r) * colour + ink[0] * lum * (1 - colour);
        const cg = boost(g) * colour + ink[1] * lum * (1 - colour);
        const cb = boost(b) * colour + ink[2] * lum * (1 - colour);
        ctx.globalAlpha = Math.min(1, (backdrop > 0 ? 0.6 : 0.35) + lum);
        ctx.fillStyle = `rgb(${cr | 0},${cg | 0},${cb | 0})`;
        ctx.fillText(ch, i * cellW + cellW / 2, j * cellH + cellH / 2);
      }
    }
    ctx.globalAlpha = 1;

    // 3. glow: blurred copy drawn at quarter size, scaled back up by CSS
    if (glow > 0 && glowRef.current) {
      const gc = glowRef.current;
      const gctx = gc.getContext("2d")!;
      gctx.clearRect(0, 0, gc.width, gc.height);
      gctx.filter = `blur(${glowRadius / 4}px)`;
      gctx.drawImage(c, 0, 0, gc.width, gc.height);
      gctx.filter = "none";
    }
  });

  return (
    <div style={{ position: "relative", width, height, filter: grade }}>
      <canvas ref={main} width={width} height={height} style={{ position: "absolute", inset: 0 }} />
      {glow > 0 ? (
        <canvas
          ref={glowRef}
          width={Math.round(width / 4)}
          height={Math.round(height / 4)}
          style={{
            position: "absolute",
            inset: 0,
            width,
            height,
            opacity: glow,
            mixBlendMode: "screen",
          }}
        />
      ) : null}
    </div>
  );
};
