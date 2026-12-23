import React from "react";
import { WATERMARK } from "../config";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadSerif } from "@remotion/google-fonts/InstrumentSerif";
import { AsciiPanel, DrawFn, VisibilityFn, countGlyphs, gridSize } from "../template/AsciiPanel";
import { CodePanel, typedChars } from "../template/CodePanel";
import { CodeArtLayout, STATUS_H, TAB_H } from "../template/CodeArtLayout";
import { Beats, beat, easeIn, easeInOut, easeOut, lerp, prog, rng } from "../template/timeline";

const mono = loadMono("normal", { weights: ["400", "700"] }).fontFamily;
const serif = loadSerif("italic").fontFamily;

// ---------------------------------------------------------------- timing (seconds)
export const DURATION = 15;
const B: Beats = {
  drop: [0.0, 0.85],
  land: [0.85, 1.25],
  rain: [1.0, 3.1],
  sprout: [2.0, 4.0],
  leaves: [3.2, 4.1],
  bud: [3.9, 4.6],
  bloom: [4.6, 6.1],
  message: [6.1, 9.6],
  petals: [9.6, 13.0],
  dissolve: [12.8, 14.1],
  rise: [14.1, 15.0],
};

// ---------------------------------------------------------------- layout
const W = 1080;
const H = 1920;
const SPLIT = 0.69;
const ART_H = Math.round(H * SPLIT);
const COLS = 108;
const ASPECT = 1.75;
const { rows: ROWS } = gridSize(W, ART_H, COLS, ASPECT);
const WH = ROWS * ASPECT; // world height in square units
const loop = (t: number) => (2 * Math.PI * t) / DURATION;

const CX = COLS / 2;
const POT_TOP = WH * 0.8;
const POT_BOT = WH * 0.94;
const SOIL = POT_TOP + 1.5;
const STEM_LEN = WH * 0.37;
const SEED_TOP = WH * 0.06;
const ROSE_R = 23;

// ---------------------------------------------------------------- scene data
const r = rng(1221);
const DUST = Array.from({ length: 90 }, () => ({
  x: r() * COLS,
  y: r() * WH * 0.78,
  b: 0.12 + r() * 0.3,
  k: 1 + Math.floor(r() * 3),
  p: r() * Math.PI * 2,
}));
const DROPS = Array.from({ length: 70 }, () => ({
  x: CX - 26 + r() * 52,
  off: r(),
  len: 3 + Math.floor(r() * 4),
}));
const PETALS = Array.from({ length: 7 }, (_, k) => ({
  a: (k / 7) * Math.PI * 2 + 0.4,
  t0: B.petals[0] + k * 0.42,
  sway: 2 + r() * 3,
  ph: r() * 6,
  x: -10 + r() * 20,
}));
// rose layers: outer to inner
const LAYERS = [
  { r: 1.0, m: 5, ph: 0.2, col: "#8e1430" },
  { r: 0.84, m: 5, ph: 0.9, col: "#c41d44" },
  { r: 0.68, m: 4, ph: 0.3, col: "#e8355c" },
  { r: 0.52, m: 4, ph: 1.2, col: "#ff5c7f" },
  { r: 0.36, m: 3, ph: 0.6, col: "#ff8aa3" },
  { r: 0.2, m: 3, ph: 1.5, col: "#ffc2cf" },
];

const SPARKLES = Array.from({ length: 60 }, () => ({
  a: r() * Math.PI * 2,
  rr: 1.15 + r() * 0.9,
  w: (r() < 0.5 ? -1 : 1) * (0.25 + r() * 0.5),
  k: 1 + Math.floor(r() * 4),
  p: r() * 6,
  hue: r(),
}));

// ---------------------------------------------------------------- helpers
const dot = (ctx: CanvasRenderingContext2D, x: number, y: number, c: string, a: number) => {
  if (a <= 0.01) return;
  ctx.globalAlpha = Math.min(1, a);
  ctx.fillStyle = c;
  ctx.fillRect(Math.floor(x), Math.floor(y / ASPECT), 1, 1);
};
const stemX = (y: number) => CX + 2.2 * Math.sin((SOIL - y) * 0.07);
const stemTop = (t: number) => SOIL - STEM_LEN * easeInOut(beat(B, "sprout", t));
const roseCentre = (t: number) => {
  const y = stemTop(t) - 2;
  return { x: stemX(y), y };
};
const sway = (t: number) => Math.sin(t * 1.6) * 0.6;

/** Camera: push in on the rose as it blooms, pull back before the loop. */
const camera = (t: number) => {
  const k = easeInOut(prog(t, 3.6, 5.6)) * (1 - easeInOut(prog(t, 10.4, 12.6)));
  const rc = roseCentre(t);
  return {
    z: 1 + 0.62 * k,
    fx: lerp(CX, rc.x, k),
    fy: lerp(WH * 0.56, rc.y + 4, k),
  };
};
const sparkCol = (h: number) => (h < 0.45 ? "#ffd98a" : h < 0.8 ? "#ff9ab5" : "#ffffff");

const petalPath = (ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number, m: number, ph: number) => {
  ctx.beginPath();
  for (let k = 0; k <= 90; k++) {
    const th = (k / 90) * Math.PI * 2;
    const e = R * (1 + 0.14 * Math.cos(m * th + ph));
    const x = cx + Math.cos(th) * e;
    const y = cy + Math.sin(th) * e * 0.82;
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
};

// ---------------------------------------------------------------- drawing
const drawScene: DrawFn = (ctx, cols, rows, t) => {
  // 0. faint dust in the air (whole-number cycles keep the loop seamless)
  DUST.forEach((d) => dot(ctx, d.x, d.y, "#8fa6c8", d.b * (0.6 + 0.4 * Math.sin(loop(t) * d.k + d.p))));

  // everything below moves with the camera
  const cam = camera(t);
  ctx.save();
  ctx.translate(cols / 2, (WH * 0.56) / ASPECT);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-cam.fx, -cam.fy / ASPECT);

  ctx.save();
  ctx.scale(1, 1 / ASPECT);

  // 1. pot and soil
  ctx.globalAlpha = 1;
  const pg = ctx.createLinearGradient(CX - 16, 0, CX + 16, 0);
  pg.addColorStop(0, "#7a3418");
  pg.addColorStop(0.45, "#d0703f");
  pg.addColorStop(1, "#6a2c14");
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.moveTo(CX - 15, POT_TOP + 3);
  ctx.lineTo(CX + 15, POT_TOP + 3);
  ctx.lineTo(CX + 11, POT_BOT);
  ctx.lineTo(CX - 11, POT_BOT);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#e08a55";
  ctx.fillRect(CX - 17, POT_TOP, 34, 3.6); // rim
  ctx.fillStyle = "#3a2216";
  ctx.fillRect(CX - 15, POT_TOP - 0.5, 30, 1.4); // soil line
  ctx.restore();

  // 2. the seed falls (t=0 shows it at the top, which is also where the loop ends)
  const drop = easeIn(beat(B, "drop", t));
  const land = beat(B, "land", t);
  const rise = beat(B, "rise", t);
  if (t < B.land[1] || rise > 0) {
    const y = rise > 0 ? lerp(SOIL, SEED_TOP, easeOut(rise)) : lerp(SEED_TOP, SOIL, drop);
    const a = rise > 0 ? rise : 1 - land;
    // a bigger, brighter seed so the first frame has something to look at
    for (const [dx, dy, f] of [[0, 0, 1], [1, 0, 0.9], [-1, 0, 0.6], [0, -ASPECT, 0.5], [0, ASPECT, 0.5], [2, 0, 0.3], [-2, 0, 0.3]] as const)
      dot(ctx, CX + dx, y + dy, f > 0.8 ? "#fff2b8" : "#ffcf5a", a * f);
    for (let k = 1; k < 7; k++) dot(ctx, CX, y + (rise > 0 ? k : -k) * ASPECT * 0.8, "#ffcf5a", a * (1 - k / 7) * 0.7);
  }
  if (land > 0 && land < 1) {
    // a small splash where it lands
    for (let k = 0; k < 8; k++) {
      const ang = Math.PI + (k / 7) * Math.PI;
      const rr = 2 + 6 * easeOut(land);
      dot(ctx, CX + Math.cos(ang) * rr, SOIL + Math.sin(ang) * rr * 0.6, "#ffe08a", 1 - land);
    }
  }

  // 3. code rain waters it
  const rain = beat(B, "rain", t);
  if (rain > 0 && rain < 1) {
    const env = Math.sin(rain * Math.PI);
    DROPS.forEach((d) => {
      const span = POT_TOP - 4;
      const y = ((d.off + t * 1.4) % 1) * span;
      for (let k = 0; k < d.len; k++) dot(ctx, d.x, y - k * ASPECT, "#7ee8c4", env * (1 - k / d.len) * 0.9);
    });
  }

  // 4. stem, leaves, bud, rose
  const fade = 1; // the dissolve is done per cell in `visibility`
  const sp = beat(B, "sprout", t);
  if (sp > 0 && t < B.dissolve[1]) {
    const top = stemTop(t);
    ctx.save();
    ctx.scale(1, 1 / ASPECT);
    ctx.globalAlpha = fade;
    ctx.strokeStyle = "#3fbf5a";
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let y = SOIL; y >= top; y -= 1) {
      const x = stemX(y) + sway(t) * ((SOIL - y) / STEM_LEN);
      if (y === SOIL) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // leaves
    const lv = easeOut(beat(B, "leaves", t));
    if (lv > 0) {
      ([
        [0.35, -1],
        [0.55, 1],
      ] as const).forEach(([f, side]) => {
        const y = SOIL - STEM_LEN * f;
        const x = stemX(y);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(side * -0.6);
        ctx.fillStyle = side < 0 ? "#2f9e4a" : "#45c463";
        ctx.beginPath();
        ctx.ellipse(side * 6 * lv, 0, 7 * lv, 2.6 * lv, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }
    // bud, then the rose opens layer by layer
    const bud = easeOut(beat(B, "bud", t));
    const bloom = beat(B, "bloom", t);
    const c = roseCentre(t);
    const cx = c.x + sway(t);
    if (bud > 0 && bloom <= 0) {
      ctx.fillStyle = "#c41d44";
      ctx.beginPath();
      ctx.ellipse(cx, c.y, 5 * bud, 7 * bud, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (bloom > 0) {
      // a soft burst of light behind the rose as it opens, then a steady halo
      const burst = Math.exp(-Math.pow((bloom - 0.35) / 0.18, 2));
      const halo = ctx.createRadialGradient(cx, c.y, ROSE_R * 0.3, cx, c.y, ROSE_R * (1.6 + burst * 0.8));
      halo.addColorStop(0, "rgba(255,120,160,0.55)");
      halo.addColorStop(1, "rgba(255,120,160,0)");
      ctx.globalAlpha = fade * (0.35 * easeOut(bloom) + 0.65 * burst);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, c.y, ROSE_R * 2.6, 0, Math.PI * 2);
      ctx.fill();
      LAYERS.forEach((L, k) => {
        const local = easeOut(prog(bloom, k * 0.09, 0.45 + k * 0.09));
        const R = ROSE_R * L.r * (0.25 + 0.75 * local);
        petalPath(ctx, cx, c.y, R, L.m, L.ph + t * 0.15 * (k % 2 ? 1 : -1));
        // each layer: dark at its base, bright at its edge, lit from the top left
        const pg2 = ctx.createRadialGradient(cx - R * 0.35, c.y - R * 0.4, R * 0.1, cx, c.y, R * 1.15);
        pg2.addColorStop(0, "#ffb3c4");
        pg2.addColorStop(0.45, L.col);
        pg2.addColorStop(0.9, L.col);
        pg2.addColorStop(1, "#2a030c");
        ctx.fillStyle = pg2;
        ctx.globalAlpha = fade * Math.min(1, 0.3 + local);
        ctx.fill();
        ctx.strokeStyle = "#3a0410";
        ctx.lineWidth = 1.3;
        ctx.stroke();
      });
      // a soft glow in the heart of the rose
      const g = ctx.createRadialGradient(cx, c.y, 0, cx, c.y, ROSE_R * 0.4);
      g.addColorStop(0, "rgba(255,230,235,0.9)");
      g.addColorStop(1, "rgba(255,230,235,0)");
      ctx.globalAlpha = fade * easeOut(bloom) * 0.4;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, c.y, ROSE_R * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 5. sparkles circle the open rose
  const sparkA = prog(t, B.bloom[0] + 0.6, B.bloom[1] + 0.4) * (1 - prog(t, B.dissolve[0] - 0.4, B.dissolve[0] + 0.4));
  if (sparkA > 0) {
    const rc = roseCentre(t);
    SPARKLES.forEach((sp2) => {
      const a = sp2.a + t * sp2.w;
      const rr = ROSE_R * sp2.rr;
      const tw = 0.5 + 0.5 * Math.sin(loop(t) * sp2.k * 3 + sp2.p);
      const x = rc.x + Math.cos(a) * rr;
      const y = rc.y + Math.sin(a) * rr * 0.8 - (t - B.bloom[0]) * 0.6;
      dot(ctx, x, y, sparkCol(sp2.hue), sparkA * tw);
    });
  }

  // 6. petals fall one by one
  const c = roseCentre(t);
  PETALS.forEach((p, k) => {
    const pt = prog(t, p.t0, p.t0 + 2.6);
    if (pt <= 0 || pt >= 1) return;
    const sx = c.x + Math.cos(p.a) * ROSE_R * 0.8;
    const sy = c.y + Math.sin(p.a) * ROSE_R * 0.6;
    const y = lerp(sy, SOIL - 1, easeIn(pt));
    const x = sx + p.x * pt + Math.sin(t * 2.4 + p.ph) * p.sway * pt;
    const a = 1 - Math.max(0, (pt - 0.85) / 0.15);
    ctx.save();
    ctx.scale(1, 1 / ASPECT);
    ctx.globalAlpha = a;
    ctx.fillStyle = k % 2 ? "#e8355c" : "#ff6b8b";
    ctx.beginPath();
    ctx.ellipse(x, y, 3.6, 2.2, t * 2 + k, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  ctx.restore(); // camera
  ctx.globalAlpha = 1;
  void cols;
  void rows;
};

// the plant breaks up into characters, cell by cell, before the loop restarts
const visibility: VisibilityFn = (i, j, rand, t) => {
  const d = beat(B, "dissolve", t);
  if (d <= 0) return 1;
  if (t >= B.dissolve[1]) {
    return j * ASPECT < POT_TOP - 2 ? 1 : 1; // plant already gone (not drawn)
  }
  const y = j * ASPECT;
  const inPlant = y < POT_TOP - 1 && Math.abs(i - CX) < ROSE_R * 1.5 && y > WH * 0.25;
  // top of the plant goes first
  const order = rand * 0.6 + (1 - (y - WH * 0.25) / (POT_TOP - WH * 0.25)) * 0.4;
  return inPlant && order < d * 1.05 ? 0 : 1;
};

// ---------------------------------------------------------------- code shown
export const CODE = `def seed(t):
    """One seed, planted at frame 0."""
    y = lerp(sky_top, soil, ease_in(t / 0.85))
    glow(cx, y, colour=GOLD)

def rain(t):
    for d in drops:
        d.y = (d.offset + 1.4 * t) % 1 * soil
        trail(d.x, d.y, length=d.len, colour=MINT)

def grow(t):
    top = soil - 0.4 * height * ease(t, 2.0, 4.0)
    stem(from_y=soil, to_y=top, curve=sin)
    leaf(at=0.35, side=LEFT); leaf(at=0.55, side=RIGHT)

def bloom(t):
    for k, layer in enumerate(rose):
        open = ease_out(t - 0.09 * k)
        r = layer.r * (0.25 + 0.75 * open)
        edge = r * (1 + 0.14 * cos(layer.m * theta))
        fill(petal(edge), layer.colour)

def let_go(t):
    for k, p in enumerate(petals):
        fall(p, start=9.6 + 0.42 * k, sway=p.sway)

for frame in range(450):
    t = frame / 30
    draw(seed(t), rain(t), grow(t), bloom(t), let_go(t))
    write(to_ascii(frame, ramp=" .:-=+*#%@"))
`;
const CODE_START = 0.25;
const CPS = CODE.length / (DURATION - 1.2 - CODE_START);
const START_LINE = 1;

const stateWord = (t: number) => {
  if (t < B.rain[0]) return "seed planted";
  if (t < B.sprout[0] + 0.6) return "watering";
  if (t < B.bloom[0]) return "growing";
  if (t < B.message[0]) return "blooming";
  if (t < B.dissolve[0]) return "for you";
  return "replanting";
};

// ---------------------------------------------------------------- message overlay
const Message: React.FC<{ t: number }> = ({ t }) => {
  const a = prog(t, B.message[0], B.message[0] + 0.6) * (1 - prog(t, B.message[1] - 0.5, B.message[1]));
  if (a <= 0) return null;
  const lines = ["Grown slowly,", "just for you."];
  return (
    <div
      style={{
        position: "absolute",
        top: ART_H * 0.06,
        left: 0,
        right: 0,
        textAlign: "center",
        fontFamily: serif,
        fontStyle: "italic",
        fontSize: 100,
        lineHeight: "112px",
        color: "#fff6ee",
        opacity: a,
        transform: `translateY(${(1 - a) * 18}px)`,
        textShadow: "0 0 24px rgba(255,120,150,0.55), 0 0 4px rgba(255,255,255,0.6)",
      }}
    >
      {lines.map((l) => (
        <div key={l}>{l}</div>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------- composition
export const OneFlower: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const glyphs = countGlyphs(drawScene, COLS, ROWS, t, visibility);
  const typed = CODE.slice(0, typedChars(t, CODE_START, CPS)).split("\n").length;
  const codeH = H - ART_H - STATUS_H - TAB_H;

  return (
    <CodeArtLayout
      split={SPLIT}
      fontFamily={mono}
      fileName="one_flower.py"
      status={[
        WATERMARK,
        `flower  ${stateWord(t)}`,
        `glyphs  ${glyphs.toLocaleString("en-US")}   line ${START_LINE + typed - 1}`,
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
          glow={0.7}
          glowRadius={14}
          shimmer={0.12}
          threshold={0.05}
        />
      }
      overlay={<Message t={t} />}
      code={
        <CodePanel code={CODE} width={W} height={codeH} fontFamily={mono} fontSize={25} start={CODE_START} cps={CPS} startLine={START_LINE} />
      }
    />
  );
};
