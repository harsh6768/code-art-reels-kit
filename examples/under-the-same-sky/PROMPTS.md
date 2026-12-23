# Under the same sky: the prompts behind each version

A couple kiss Reel under the aurora, 34 seconds, silent. Like the aurora sky, this was **not** made with the Remotion template. The people are free MakeHuman 3D models (CC0), rendered with Blender's Python module and composited over the aurora from [aurora-sky](../aurora-sky). The code is in `code/`.

**Final prompt, if you want this result in one go:**
```
Make a 34-second vertical Reel (1080x1920), no dialogue, "Under the same sky".
Two people with lanterns start far apart in the snow under the aurora
("Some people feel like home."), walk towards each other while the aurora grows,
stand face to face with breath in the cold air, hold hands, and kiss as the sky
brightens. Then the camera pulls back wide ("Send this to your person.").
Real detailed faces and bodies, not silhouettes: use real 3D human models.
Keep the same camera angle. She wears a red knit hat, scarf and mittens; he wears
a puffer jacket. Lantern glow, footprints, falling snow.
```

The order that worked: make **one still of the kiss first**, get it approved, and only then animate.

| Step | What was asked | Result |
|---|---|---|
| Still v1 | the couple story above | `stills/kiss-still-v1.jpg`: dark silhouettes with rim light |
| Still v2 | `detail on bodies, faces and the kiss, maintain the camera angle` | `stills/kiss-still-v2.jpg`: lit, sculpted 2D faces |
| Still v3 | `better beautiful faces` | `stills/kiss-still-v3.jpg`: finer profiles (code: `code/couple_2d_v3.py`) |
| Still v4 | `face structure doesn't look good` | `stills/kiss-still-v4.jpg`: real 3D human models instead of drawn faces |
| final.mp4 | `let's create a video now` | the full Reel |

Lesson: drawn 2D faces don't pass for real people. For realistic people, use 3D models.

## Render it yourself (advanced)

This needs Python 3.13 with `bpy==5.3.1 scipy opencv-python-headless numpy numba pillow`, the MakeHuman assets from the npm package `ara3d-data`, and `examples/aurora-sky/code/aurora.py` (save a copy as `aurora2.py`). The full render takes about 3 hours on 4 CPU cores. Steps are in [code/README.md](code/README.md).

The scripts were written for one machine, so the folder paths inside them (`/home/user/k3`, `/home/user/aurora`, `/home/user/ara3d-data`) must be changed to your own folders first.
