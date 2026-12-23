# Prompts for code-art Reels

These three prompts are what the skill follows. You can also paste them into any AI tool yourself.

## Prompt 1: plan the Reel

```
Plan a 15-second looping code-art Reel (1080x1920) about: <idea>.
Give me:
- One line for the screen, at most 8 words, that people want to send to someone.
- Five shots with times (about 0-3, 3-6, 6-9, 9-12.5, 12.5-15 s). For each: the camera
  (wide, medium, close-up, macro, low angle, push-in, pan, zoom), what is in the frame
  in real detail (materials, light, small objects, how things move), and the main colours.
- A hook in the first second: something moves or lights up on frame 1.
- When the line appears, and where (over an empty part of the picture).
- How the last frame flows back into the first frame so the loop has no jump.
- The file name and three status lines for the code strip, for example
  "chai 72%   sugar 2 spoons   for you".
Keep the subject clear. No text inside the picture except the one line.
```

## Prompt 2: rules for writing the scene

```
Write the scene in a copy of an example Reel. Follow these rules:
- Draw in world units: COLS wide, WH = ROWS * ASPECT high, inside withAspect(ctx, ...),
  so circles stay round.
- Each shot is its own function (ctx, cols, t). Cross-fade shots with the buffer
  helper in drawScene. A camera move is translate + scale around a focus point.
- Seamless loop: every repeating motion uses loop(t) = 2*PI*t/15 times a whole number,
  and anything that falls or rises moves a whole number of times per 15 s.
  Check that frame 450 would equal frame 0.
- Characters show brightness, so dark shapes disappear. Give every dark object a bright
  rim, a highlight or a lit edge, and keep backgrounds a little lighter than black.
- Detail where the camera is close: layers of gradient, highlights, small parts
  (stitches, rivets, lashes, ribs, reflections), and soft glows with glowDisc.
- Set ctx.globalAlpha back to 1 after loops that change it.
- Keep these AsciiPanel settings unless there is a reason: cols 168, backdrop 0.8,
  backdropScale 6, glow 0.4, threshold 0.07, a grade such as
  "saturate(1.3) contrast(1.12) brightness(1.05)".
- Seeded random only (rng from template/timeline.ts), never Math.random, so every
  render is the same.
```

## Prompt 3: review a still

```
Look at this still as someone scrolling Instagram on a phone.
1. Can you tell what the subject is in one second? If not, what is unclear?
2. Is anything too dark, faded, or lost in the characters?
3. Does anything look wrong or strange (a shape that reads as something else, a gap,
   a hard edge, a part floating, a person who looks odd)?
4. Is there enough detail on what the camera is close to?
5. Is the line readable and away from the subject?
List the problems in order of how much they hurt the Reel, then fix them.
```
