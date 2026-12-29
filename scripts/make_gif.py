"""Assemble README screenshots (docs/screens/*.png) into an animated GIF.

Usage: python scripts/make_gif.py docs/screens docs/measure-lab.gif
"""

import sys
from pathlib import Path

from PIL import Image

src, out = Path(sys.argv[1]), Path(sys.argv[2])
frames = []
for p in sorted(src.glob("*.png")):
    im = Image.open(p).convert("RGB")
    im = im.resize((960, int(im.height * 960 / im.width)), Image.LANCZOS)
    frames.append(im.quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE))
frames[0].save(out, save_all=True, append_images=frames[1:], duration=2600, loop=0, optimize=True)
print(f"{out}: {len(frames)} frames, {out.stat().st_size / 1024:.0f} KB")
