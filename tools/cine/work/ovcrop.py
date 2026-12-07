#!/usr/bin/env python3
"""ovcrop.py overlay.png out.png z0 z1 h0 h1 [scale]：從 ortho 疊圖（8 px/m，cz 0、cy 22.5、2200x600）按船座標裁切放大並畫 1 m 格"""
import sys
from PIL import Image, ImageDraw
src, out, z0, z1, h0, h1 = sys.argv[1], sys.argv[2], *map(float, sys.argv[3:7]); k = int(sys.argv[7]) if len(sys.argv) > 7 else 4
im = Image.open(src).convert('RGB'); ppm, W, H, cy = 8, 2200, 600, 22.5
U = lambda z: W / 2 - z * ppm; V = lambda y: H / 2 - (y - cy) * ppm
x0, x1, y0, y1 = int(U(z1)), int(U(z0)), int(V(h1)), int(V(h0))
c = im.crop((x0, y0, x1, y1)).resize(((x1 - x0) * k, (y1 - y0) * k), Image.NEAREST); d = ImageDraw.Draw(c)
for h in range(int(h0), int(h1) + 1):
    r = (V(h) - y0) * k; d.line([(0, r), (c.width, r)], fill=(255, 0, 255) if h % 5 == 0 else (200, 200, 255)); d.text((2, r - 11), str(h), fill=(255, 0, 255))
for zz in range(int(z0), int(z1) + 1):
    x = (U(zz) - x0) * k; d.line([(x, 0), (x, c.height)], fill=(0, 150, 0) if zz % 5 == 0 else (190, 235, 190))
    if zz % 5 == 0: d.text((x + 2, 2), str(zz), fill=(0, 100, 0))
c.save(out); print(out, c.size)
