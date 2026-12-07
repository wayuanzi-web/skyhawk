#!/usr/bin/env python3
"""gridcrop.py img x0 y0 x1 y1 scale out.png [step]：裁切放大並畫像素格線（標原圖座標）"""
import sys
from PIL import Image, ImageDraw
f, x0, y0, x1, y1, s, out = sys.argv[1], *map(int, sys.argv[2:7]), sys.argv[7]
step = int(sys.argv[8]) if len(sys.argv) > 8 else 10
im = Image.open(f).convert('RGB').crop((x0, y0, x1, y1))
im = im.resize((im.width * s, im.height * s), Image.NEAREST)
d = ImageDraw.Draw(im)
for x in range((x0 // step + 1) * step, x1, step):
    X = (x - x0) * s; d.line([(X, 0), (X, im.height)], fill=(255, 0, 0) if x % (step * 5) == 0 else (0, 170, 255)); d.text((X + 2, 2), str(x), fill=(255, 0, 0))
for y in range((y0 // step + 1) * step, y1, step):
    Y = (y - y0) * s; d.line([(0, Y), (im.width, Y)], fill=(255, 0, 0) if y % (step * 5) == 0 else (0, 170, 255)); d.text((2, Y + 2), str(y), fill=(255, 0, 0))
im.save(out); print(out, im.size)
