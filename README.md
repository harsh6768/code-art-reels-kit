# Code-art Reels

Make 15-second looping Reels where code types at the bottom and a detailed scene, drawn entirely in text characters, plays on top. The scenes have camera moves, colour and one short line. Ask your AI tool for an idea, and it plans the shots, writes the scene, checks it and renders a 1080x1920 MP4.

Everything is drawn by code. There is no footage, no stock images and no AI video, so there is nothing to license and nothing to pay for.

| Eyes | Solitude | Good morning chai |
|---|---|---|
| ![Eyes Reel: both eyes open, the camera zooms into one eye and the light makes a heart in the pupil](docs/eyes.gif) | ![Solitude Reel: a kid alone under a bare tree by a frozen waterfall, aurora above](docs/solitude.gif) | ![Good morning chai Reel: a kettle, a sunrise window, chai poured into a steel tumbler, steam shaped like a heart](docs/good-morning-chai.gif) |

| One flower | Of all the stars | Aurora sky (Python, bonus) | Under the same sky (3D, bonus) |
|---|---|---|---|
| ![One flower Reel: a seed drops into a pot and a rose blooms](docs/one-flower.gif) | ![Of all the stars Reel: stars gather into a heart and burst](docs/of-all-the-stars.gif) | ![Aurora sky Reel: realistic aurora ribbons over a snowy cabin, the camera tilts up into the sky](docs/aurora-sky.gif) | ![Under the same sky Reel: two people with lanterns meet in the snow and kiss under the aurora](docs/under-the-same-sky.gif) |

Every video we made with this kit, including the early versions, is in [`examples/`](examples), one folder per Reel. Two bonus Reels were made without the Remotion template: the aurora sky, drawn by a Python renderer ([examples/aurora-sky](examples/aurora-sky/PROMPTS.md)), and the couple kiss "Under the same sky", with 3D people rendered in Blender over that sky ([examples/under-the-same-sky](examples/under-the-same-sky/PROMPTS.md)). Their code and steps are in their folders. The previews above show only the picture; the full videos also show the code typing below it.

## What you need for a fresh start

Nothing installed yet? Follow **[Start from zero](docs/START-FROM-ZERO.md)**, which covers installing Node.js, git, an AI tool and Remotion on Mac, Windows and Linux.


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

Each of these made the Reel in the same row, and each Reel is included in the kit, so you can render it yourself and compare.

| Prompt | Result | Render it |
|---|---|---|
| `/code-art-reel eyes only, a grown woman, natural cute eyes, the camera slides across them and zooms into one eye where the light makes a heart. Line: "I'd know these eyes in any language."` | [examples/eyes/v5-final.mp4](examples/eyes/v5-final.mp4) | `npx remotion render src/index.ts Eyes out/eyes.mp4` |
| `/code-art-reel solitude: a kid alone under a bare tree on a snowy night, a frozen waterfall and river, aurora above the waterfall, a lantern. Wide, push-in, low angle from behind, a snowflake landing on a mitten. Line: "Some nights, the quiet is enough."` | [examples/solitude/v4-final.mp4](examples/solitude/v4-final.mp4) | `npx remotion render src/index.ts Solitude out/solitude.mp4` |
| `/code-art-reel good morning chai: a kettle whistles, a sunrise window with rooftops and a marigold, chai poured from high into a steel tumbler, the steam curls into a heart, a sparrow sips and flies off. Line: "Good morning, you."` | [examples/good-morning-chai/v1-final.mp4](examples/good-morning-chai/v1-final.mp4) | `npx remotion render src/index.ts MorningChai out/chai.mp4` |
| `/code-art-reel one flower for you: a seed drops into a pot, code rain waters it, a rose blooms` | [examples/one-flower/v2-final.mp4](examples/one-flower/v2-final.mp4) | `npx remotion render src/index.ts OneFlower out/flower.mp4` |
| `/code-art-reel of all the stars: a shooting star, then stars gather into a heart and burst` | [examples/of-all-the-stars/v1-final.mp4](examples/of-all-the-stars/v1-final.mp4) | `npx remotion render src/index.ts OfAllTheStars out/stars.mp4` |

The requests and every round of feedback behind each Reel are in its folder as `PROMPTS.md`, for example [examples/eyes/PROMPTS.md](examples/eyes/PROMPTS.md).

Feedback works too. These are the changes we asked for on the way to the final versions, and the earlier versions are in each example folder:

```
the visuals look faded, the scene should be visible clearly
the boy doesn't have detailing, make changes again
can we have aurora lights above the waterfall
I want only eyes, no background, a grown woman's face, natural cute eyes
let's focus on the eyes only now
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
