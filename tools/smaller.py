"""Makes the light copies of skies and textures.

    python3 tools/smaller.py <folder with the original .hdr and .webp skies>

- sky/<name>.hdr: 512 wide, sky/<name>.small.hdr: 256 wide. Values are capped at
  24, which takes the sun out: the game has a light of its own for that. SUNS in
  src/world.js says where it stood in the originals.
- *.small.webp: half-size pictures for the Low setting.
Needs opencv-python and numpy.
"""
import glob
import os
import sys

import cv2
import numpy as np

game = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public/game/")


def half(source, target):
    a = cv2.imread(source, -1)
    h, w = a.shape[:2]
    b = cv2.resize(a, (w // 2, h // 2), interpolation=cv2.INTER_AREA)
    cv2.imwrite(target, b, [cv2.IMWRITE_WEBP_QUALITY, 84])


for f in glob.glob(os.path.join(sys.argv[1], "*.hdr")) if len(sys.argv) > 1 else []:
    name = os.path.basename(f)[:-4]
    a = np.minimum(cv2.imread(f, cv2.IMREAD_UNCHANGED), 24)
    for w, end in ((512, ".hdr"), (256, ".small.hdr")):
        b = a if a.shape[1] == w else cv2.resize(a, (w, w // 2), interpolation=cv2.INTER_AREA)
        cv2.imwrite(game + "sky/" + name + end, b.astype(np.float32))
    half(f[:-4] + ".webp", game + "sky/" + name + ".small.webp")
for f in glob.glob(game + "tex/*.webp"):
    if ".small" in f or cv2.imread(f, -1).shape[0] < 1024:
        continue
    if f.endswith("_diff.webp") or "straw" in f or f.endswith(("concrete_floor_worn_001_nor.webp", "rocky_terrain_02_nor.webp")):
        half(f, f[:-5] + ".small.webp")
