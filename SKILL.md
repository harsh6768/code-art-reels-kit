---
name: code-art-reel
description: Make a 15-second looping code-art Reel (1080x1920 MP4) where code types at the bottom and a detailed scene drawn in text characters plays on top, with camera moves and one short line. Use when asked for a code-art Reel, an ASCII art video, a "code makes art" video, or a looping aesthetic Reel about a feeling, a person or a place.
argument-hint: "<idea or feeling> [, line: \"text on screen\"]"
---

# Code-art Reel

Request: $ARGUMENTS

If the line above is empty or shows only a name with a dollar sign, take the request from the person's message.

`KIT` below means the folder this file is in. Any AI tool that can run commands and read and write files can follow these steps.

Every Reel is a Remotion composition: a scene drawn with the normal canvas 2D API, turned into coloured characters by `AsciiPanel`, above a strip where `CodePanel` types the code. The scene is drawn by code only: no footage, no images, no AI video.

## 0. Set up (first time only)

1. Run `node -v`. It must be 18 or newer. If Node is missing, tell the person to install the LTS version from https://nodejs.org and stop.
2. In `KIT`, run `npm install` if `KIT/node_modules` does not exist.
3. Ask the person once for their handle (for example `@yourname`) if `KIT/src/config.ts` still says `@yourhandle`, and write it there. It shows under the picture.

The first render downloads Remotion's own headless Chrome (about 100 MB), and fonts load from Google Fonts, so the first render needs the internet. If your tool blocks commands or the network, ask the person to allow them, and do not draw the video another way.

## 1. Plan the shots, and wait

Read `KIT/PROMPTS.md` and write the plan with Prompt 1: the line on screen, five shots with times, camera moves, what is in each shot in detail, the colours, and how the last frame loops into the first. Show the plan to the person and wait for their go before you write code. If they change something, change the plan and show it again.

## 2. Build it

1. Copy the example closest to the idea from `KIT/src/reels/` into a new file, such as `KIT/src/reels/MyReel.tsx`, and rename the exported component:
   - `Eyes.tsx`: one subject in close-up, a continuous camera zoom, blinks and gaze.
   - `Solitude.tsx`: a wide landscape, five shots with cross-fades, weather, a small figure.
   - `MorningChai.tsx`: objects and a place in warm light, a pour, steam, a bird.
   - `OneFlower.tsx` and `OfAllTheStars.tsx`: simpler, good to learn from.
2. Register it at the bottom of `KIT/src/Root.tsx` with the same `{...reel}` settings.
3. Write the scene with Prompt 2 in `KIT/PROMPTS.md`. Keep its rules, mainly: whole numbers of cycles per 15 s so the loop is seamless, bright rims on dark shapes, and real detail on whatever the camera gets close to.
4. Change the `CODE` text so it reads like the program that draws this scene, and change the status lines and the file name.
5. Run `npm run typecheck` and fix any errors.

## 3. Check stills before the full render

Render one frame from each shot, one command at a time (parallel stills can hang):

```
npx remotion still src/index.ts MyReel out/f60.png --frame=60
```

Frame number = seconds x 30. Look at every still with Prompt 3. Fix and look again until each shot is clear, detailed and correct. This is where most of the quality comes from.

## 4. Render, check every frame, deliver

1. `npx remotion render src/index.ts MyReel out/my-reel.mp4` (about 1-2 minutes).
2. `node tools/check.mjs out/my-reel.mp4`. If it lists bad frames (Chrome sometimes drops a square tile in one frame), run `node tools/check.mjs out/my-reel.mp4 --fix MyReel` and check the `-fixed.mp4` once more.
3. Make a cover from the best moment: `npx remotion still src/index.ts MyReel out/cover.jpg --frame=<frame> --image-format=jpeg`.
4. Give the person the video and the cover. The video is silent: tell them to add music in Instagram, or give the command in `KIT/README.md` to add their own music file. Do not post it anywhere without their go-ahead.

## Changes after delivery

Make each change in the same Reel file, render again, run the check, and send the new version with its number (v2, v3). Say in one line what changed.
