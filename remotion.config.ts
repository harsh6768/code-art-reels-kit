import { Config } from "@remotion/cli/config";

// Remotion downloads its own headless Chrome the first time you render.
// To use a Chrome you already have instead, set CODEART_CHROME to its path.
if (process.env.CODEART_CHROME) {
  Config.setBrowserExecutable(process.env.CODEART_CHROME);
  Config.setChromeMode("chrome-for-testing");
}
// One frame at a time: big canvases rendered in parallel sometimes come out
// with a black square in one frame. tools/check.mjs finds and fixes any left.
Config.setConcurrency(1);
