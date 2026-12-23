// Timing helpers shared by every code-art Reel.
// Times are in seconds so beats can be pinned to music timestamps.

export type Beats = Record<string, [number, number]>;

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** 0 before `a`, 1 after `b`, linear in between. */
export const prog = (t: number, a: number, b: number) =>
  b <= a ? (t >= a ? 1 : 0) : clamp01((t - a) / (b - a));

/** Progress through a named beat. */
export const beat = (beats: Beats, name: string, t: number) => {
  const b = beats[name];
  if (!b) throw new Error(`Unknown beat "${name}"`);
  return prog(t, b[0], b[1]);
};

/** Name of the beat that contains `t` (last match wins), or null. */
export const activeBeat = (beats: Beats, t: number) => {
  let found: string | null = null;
  for (const [name, [a, b]] of Object.entries(beats)) {
    if (t >= a && t < b) found = name;
  }
  return found;
};

export const easeInOut = (x: number) =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
export const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
export const easeIn = (x: number) => x * x * x;
export const lerp = (a: number, b: number, x: number) => a + (b - a) * x;

/** Deterministic 0..1 hash of two integers (same value every render). */
export const hash2 = (i: number, j: number, seed = 0) => {
  let h = (i * 374761393 + j * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
};

/** Seeded random generator, for particles and star fields. */
export const rng = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = s;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
};
