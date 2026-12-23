#!/usr/bin/env node
// Finds frames where Chrome dropped a tile (a black square) and fixes them.
//
//   node tools/check.mjs out/my-reel.mp4                 -> lists bad frames
//   node tools/check.mjs out/my-reel.mp4 --fix MyReel    -> re-draws those frames
//                                                           and writes out/my-reel-fixed.mp4
//
// How it looks: the video is shrunk to a coarse grid of blocks. A block that is
// far darker than the same block one frame before AND one frame after is a
// dropped tile. The code strip is also checked against its plain background.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { inflateSync } from "node:zlib";

// Splits a stream of 8-bit grey PNGs and returns all their pixels, frame after frame.
function decodePngStream(data, w, h) {
  const out = [];
  let p = 0;
  while (p + 8 <= data.length) {
    p += 8; // signature
    const idat = [];
    for (;;) {
      const len = data.readUInt32BE(p);
      const type = data.toString("ascii", p + 4, p + 8);
      if (type === "IDAT") idat.push(data.subarray(p + 8, p + 8 + len));
      p += 12 + len;
      if (type === "IEND") break;
    }
    const px = inflateSync(Buffer.concat(idat));
    const frame = Buffer.alloc(w * h);
    let prev = Buffer.alloc(w);
    for (let y = 0; y < h; y++) {
      const f = px[y * (w + 1)];
      const row = Buffer.from(px.subarray(y * (w + 1) + 1, y * (w + 1) + 1 + w));
      for (let x = 0; x < w; x++) {
        const a = x ? row[x - 1] : 0;
        const b = prev[x];
        const c = x ? prev[x - 1] : 0;
        let add = 0;
        if (f === 1) add = a;
        else if (f === 2) add = b;
        else if (f === 3) add = (a + b) >> 1;
        else if (f === 4) {
          const q = a + b - c;
          const pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
          add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
        row[x] = (row[x] + add) & 255;
      }
      row.copy(frame, y * w);
      prev = row;
    }
    out.push(frame);
  }
  return Buffer.concat(out);
}

const args = process.argv.slice(2);
const file = args[0];
const fixAt = args.indexOf("--fix");
const comp = fixAt >= 0 ? args[fixAt + 1] : null;
if (!file || !existsSync(file)) {
  console.error("Usage: node tools/check.mjs <video.mp4> [--fix <CompositionId>]");
  process.exit(1);
}
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const run = (cmd, a, opts = {}) => spawnSync(cmd, a, { maxBuffer: 1 << 30, shell: process.platform === "win32", ...opts });

const GW = 8;
const GH = 14;
// Remotion's own ffmpeg has no raw output, so each tiny frame comes out as a PNG
const raw = run(npx, ["remotion", "ffmpeg", "-loglevel", "error", "-i", file, "-vf", `scale=${GW}:${GH}:flags=area,format=gray`, "-f", "image2pipe", "-c:v", "png", "-"]);
if (raw.status !== 0) {
  console.error(raw.stderr?.toString() || "ffmpeg failed");
  process.exit(1);
}
const N = GW * GH;
const buf = decodePngStream(raw.stdout, GW, GH);
const frames = Math.floor(buf.length / N);
const px = (f, i) => buf[f * N + i];
const bad = [];
for (let f = 0; f < frames; f++) {
  let hit = false;
  for (let i = 0; i < N && !hit; i++) {
    const v = px(f, i);
    const row = Math.floor(i / GW);
    if (f > 0 && f < frames - 1) {
      const a = px(f - 1, i);
      const b = px(f + 1, i);
      if (a > 30 && b > 30 && v < 0.55 * a && v < 0.55 * b) hit = true;
    }
  }
  if (hit) bad.push(f);
}
// the code strip: its background is never pure black, so any black block there is a dropped tile
const CW = 16;
const CH = 6;
const rawC = run(npx, ["remotion", "ffmpeg", "-loglevel", "error", "-i", file, "-vf", `crop=iw*0.95:ih*0.2:0:ih*0.79,scale=${CW}:${CH}:flags=area,format=gray`, "-f", "image2pipe", "-c:v", "png", "-"]);
const code = decodePngStream(rawC.stdout, CW, CH);
for (let f = 0; f < frames; f++) {
  let m = 255;
  for (let i = 0; i < CW * CH; i++) m = Math.min(m, code[f * CW * CH + i]);
  if (m < 9 && !bad.includes(f)) bad.push(f);
}
bad.sort((a, b) => a - b);
console.log(`${frames} frames checked. Bad frames: ${bad.length ? bad.join(", ") : "none"}`);
if (!bad.length || !comp) process.exit(bad.length && !comp ? 2 : 0);

// --fix: unpack the video into frames, draw each bad frame again, pack it back.
// Only Remotion's own ffmpeg is used, so nothing else has to be installed.
const dir = path.join(path.dirname(file), "fix-frames");
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
console.log("Unpacking frames...");
let r = run(npx, ["remotion", "ffmpeg", "-loglevel", "error", "-i", file, "-q:v", "1", "-start_number", "0", path.join(dir, "%05d.jpg")], { stdio: "inherit" });
if (r.status !== 0) process.exit(1);
for (const f of bad) {
  const name = path.join(dir, `${String(f).padStart(5, "0")}.jpg`);
  console.log(`Re-drawing frame ${f}...`);
  r = run(npx, ["remotion", "still", "src/index.ts", comp, name, `--frame=${f}`, "--image-format=jpeg", "--jpeg-quality=100", "--log=error"], { stdio: "inherit" });
  if (r.status !== 0) process.exit(1);
}
const outFile = file.replace(/\.mp4$/i, "") + "-fixed.mp4";
console.log("Packing the video again...");
r = run(npx, ["remotion", "ffmpeg", "-y", "-loglevel", "error", "-framerate", "30", "-start_number", "0", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=out_range=tv,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-movflags", "+faststart", outFile], { stdio: "inherit" });
if (r.status !== 0) process.exit(1);
rmSync(dir, { recursive: true, force: true });
console.log(`Fixed video: ${outFile}. Run the check on it once more.`);
