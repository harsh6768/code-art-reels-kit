# Code-art Reels

Make 15-second looping Reels where code types at the bottom and a detailed scene, drawn entirely in text characters, plays on top. The scenes have camera moves, colour and one short line. Ask your AI tool for an idea, and it plans the shots, writes the scene, checks it and renders a 1080x1920 MP4.

Everything is drawn by code. There is no footage, no stock images and no AI video, so there is nothing to license and nothing to pay for.

![Three example Reels: a close-up of eyes with a heart in the pupil, a kid under a tree by a frozen waterfall with aurora, a steel tumbler of chai with steam shaped like a heart](docs/examples.webp)

![The eyes Reel playing](docs/eyes-preview.gif)

## What you need for a fresh start

- **Node.js 18 or newer.** Get the LTS version from [nodejs.org](https://nodejs.org). Check with `node -v`.
- **An AI tool that can run commands**: Claude Code, Cursor, GitHub Copilot (agent mode), Codex, Gemini CLI, Windsurf or OpenCode. You can also use the kit by hand without one.
- **Internet the first time.** The first render downloads Remotion's own headless Chrome (about 100 MB), and the fonts load from Google Fonts.
- **About 600 MB of disk** for `node_modules` and the browser.

You do not need Chrome, ffmpeg or Python installed. The kit uses the browser and ffmpeg that come with Remotion.

## Install

**1. Get the kit**, in the folder your AI tool reads skills from.

For Claude Code:

```
git clone https://github.com/harsh6768/code-art-reels-kit ~/.claude/skills/code-art-reel
cd ~/.claude/skills/code-art-reel && npm install
```

For Cursor, GitHub Copilot, Codex, Gemini CLI, Windsurf and OpenCode:

```
git clone https://github.com/harsh6768/code-art-reels-kit ~/.agents/skills/code-art-reel
cd ~/.agents/skills/code-art-reel && npm install
```

**2. Put your handle in** `src/config.ts` (it shows under the picture). The AI asks for it the first time if you skip this.

**3. Start a new chat in agent mode and ask for a Reel:**

| Tool | What to type |
|---|---|
| Claude Code, Cursor, GitHub Copilot, Windsurf | `/code-art-reel a lighthouse in a storm, line: "I'll keep the light on."` |
| Codex | `$code-art-reel a lighthouse in a storm, line: "I'll keep the light on."` |
| Gemini CLI, OpenCode | `Use the code-art-reel skill: a lighthouse in a storm` |
| Another tool that can run commands | `Read ~/.agents/skills/code-art-reel/SKILL.md and follow it: a lighthouse in a storm` |

When the tool asks to run `npx remotion` or `node`, allow it. That is how the video is drawn.

## What happens when you ask

1. It plans five shots (camera, detail, colours, the line, how it loops) and **shows you the plan first**. Say "go", or ask for changes.
2. It writes the scene, renders one still from each shot, reviews them and fixes what is unclear.
3. It renders the video, checks every frame for glitches and fixes any it finds.
4. It gives you `out/<name>.mp4` (silent) and a cover image. Add music in Instagram, or with the command below.

## Example prompts

These made the three Reels above, and they are included as examples you can render:

```
/code-art-reel eyes only, a grown woman, natural cute eyes, the camera slides across
them and zooms into one eye where the light makes a heart. Line: "I'd know these eyes
in any language."
```

```
/code-art-reel solitude: a kid alone under a bare tree on a snowy night, a frozen
waterfall and river, aurora above the waterfall, a lantern. Wide, push-in, low angle
from behind, close-up of a snowflake landing on a mitten. Line: "Some nights, the
quiet is enough."
```

```
/code-art-reel good morning chai: a kettle whistles, a sunrise window with rooftops and
a marigold, chai poured from high into a steel tumbler, the steam curls into a heart,
a sparrow sips and flies off. Line: "Good morning, you."
```

More ideas to try:

```
/code-art-reel rain on a café window at night, a finger draws a heart in the fog
/code-art-reel two fireflies cross a dark field and meet, line: "Tag the one you'd cross the screen for."
/code-art-reel a single candle in a power cut, an old house, a sleeping cat
/code-art-reel a bouquet of roses and tulips in kraft paper, each flower opens, line: "For no reason. Just you."
/code-art-reel a Christmas tree in a small flat, the lights come on one by one, snow outside
/code-art-reel city rooftop on New Year's Eve, 3, 2, 1, fireworks over the skyline
```

The more you say about the camera, the detail and the colours, the closer the first version gets.

## Commands

Run these in the kit folder.

| Command | What it does |
|---|---|
| `npm run studio` | Opens Remotion Studio in your browser to watch and scrub the Reels live |
| `npx remotion render src/index.ts Eyes out/eyes.mp4` | Renders a Reel (the names are in `src/Root.tsx`) |
| `npx remotion still src/index.ts Eyes out/f300.png --frame=300` | Renders one frame (frame = seconds x 30) |
| `node tools/check.mjs out/eyes.mp4` | Checks every frame for glitches |
| `node tools/check.mjs out/eyes.mp4 --fix Eyes` | Re-draws any glitched frames and writes `out/eyes-fixed.mp4` |
| `npm run typecheck` | Checks the code for mistakes |

Included Reels: `Eyes`, `Solitude`, `MorningChai`, `OneFlower`, `OfAllTheStars`.

**Add your own music** (a file you have the right to use):

```
npx remotion ffmpeg -i out/eyes.mp4 -i song.mp3 -c:v copy -c:a aac -b:a 192k -shortest out/eyes-music.mp4
```

## How it works

- `src/template/AsciiPanel.tsx` paints the scene with the canvas 2D API into a small grid, one pixel per character, and turns each pixel into a coloured glyph from `" .:-=+*#%@"`. A sharp, soft copy of the scene sits under the glyphs so shapes read clearly on a phone.
- `src/template/CodePanel.tsx` types the code with line numbers, colours and a cursor.
- `src/template/CodeArtLayout.tsx` is the frame: picture on top, status lines, the code strip.
- `src/reels/*.tsx` are the Reels. Each one has shot functions, a camera, the line and the code it shows.
- `SKILL.md` is the step-by-step the AI follows, and `PROMPTS.md` has the three prompts it uses to plan, write and review.

## Licence

The kit is MIT licensed. It is built on [Remotion](https://www.remotion.dev), which has its own licence: it is free for individuals, non-profits and companies of up to three people, and larger companies need a company licence. See [remotion.dev/license](https://www.remotion.dev/license).

Made by [Behind the Tap](https://www.instagram.com/behind.thetap/).
