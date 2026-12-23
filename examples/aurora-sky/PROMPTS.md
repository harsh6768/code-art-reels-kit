# Aurora sky: the prompts behind each version

This Reel was **not** made with the Remotion template. It is a realistic sky, drawn by a Python renderer in `code/` (numpy, numba, OpenCV and Pillow, with no GPU). It is here as an example of the same idea, a sky written in code, taken further.

**Final prompt, if you want this result in one go:**
```
Make a 24-second vertical Reel (1080x1920) of realistic aurora lights flowing in the
night sky, several ribbons in different colours arriving one by one. One continuous
camera move: start on a quiet starry cabin in the snow, tilt up into the aurora
overhead, then come back down to the cabin. Real detail: pine forest with snow,
chimney smoke, footprints, a meteor or two. Open with a 3-second title card
"A night sky, written in Python" with code typing. End line:
"Send this sky to someone who needs a quiet night."
```

| Version | What was asked |
|---|---|
| v1 | `aurora light flowing in the sky, with multiple` · take care of the camera angle, quality and detailing |
| v2-final | `let's build it`: one continuous shot with a build-up, after studying two reference Reels (art fills the frame, one camera move, a change to wait for) |

## Render it yourself

```
pip install numpy numba opencv-python pillow
cd examples/aurora-sky/code && mkdir -p frames
HANDLE=@yourhandle FONT_DIR=/path/to/fonts/ python3 aurora.py still 12 test.jpg 0.5   # one quick still
HANDLE=@yourhandle FONT_DIR=/path/to/fonts/ python3 aurora.py render 0 720 frames/   # all 720 frames
ffmpeg -framerate 30 -i frames/f%04d.jpg -c:v libx264 -crf 18 -pix_fmt yuv420p aurora.mp4
```
`FONT_DIR` must contain `jetbrains-mono/` and `liberation/` font folders. A full render takes about 45 minutes on 4 CPU cores. `aurora_v1.py` is the first version (three separate shots).
