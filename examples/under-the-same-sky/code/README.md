3D kiss still (v4). Human models: MakeHuman data, CC0, from npm package `ara3d-data` (unpack to /home/user/ara3d-data).
Setup: python3.13 venv in /home/user/h3d/v with `bpy==5.3.1 scipy opencv-python-headless`; scripts in /home/user/k3; couple.py + aurora2.py in /home/user/aurora.
Render: `v/bin/python -I scene.py <scale> <samples> out.png [zoom] [bare] [nohair]` then `python3 comp.py out.png still.jpg`. Full size, 40 samples: ~80 s on 4 cores.
mh.py reads the model packs; people.py builds the faces; rig.py poses; scene.py dresses, adds hair, lights and renders; comp.py puts it over the aurora.

## Full Reel (815 frames, 24 fps)
1. `python -I shots.py walk 0 289 1 1 10 F/walk`, `... close 0 337 2 .75 14 F/close`, `... end 0 217 2 1 10 F/end` (Blender `bpy` Python; about 3 hours on 4 cores, can be split by first/last/step)
2. `python3 bgs.py walk 0 289 1`, `close 0 337 2`, `end 0 217 1` (aurora plates into bg/, needs aurora2.py)
3. `python3 final.py out 0 815` joins figures, sky, light, snow and text, then encode with ffmpeg.
Paths inside the scripts point to /home/user/k3.
