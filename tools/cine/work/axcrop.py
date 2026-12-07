#!/usr/bin/env python3
"""axcrop.py name z0 z1 h0 h1 [width] [img]：Alexpl 側面線圖按船座標裁切並畫 1 m 格（z 綠、h 紅/藍）"""
import sys
from PIL import Image, ImageDraw
name, z0, z1, h0, h1 = sys.argv[1], *map(float, sys.argv[2:6]); W = int(sys.argv[6]) if len(sys.argv) > 6 else 1600
im = Image.open(sys.argv[7] if len(sys.argv) > 7 else '/home/claude/cine_refs/drawings/yamato_1945_side_alexpl.png').convert('RGB')
wl, s, xm = 783, 17.745, (12 + 4679) / 2
X = lambda z: xm - z * s; Y = lambda h: wl - h * s
x0, x1, y0, y1 = int(X(z1)), int(X(z0)), int(Y(h1)), int(Y(h0))
c = im.crop((x0, y0, x1, y1)); f = W / c.width; c = c.resize((W, int(c.height * f)), Image.LANCZOS); d = ImageDraw.Draw(c)
for h in range(int(h0), int(h1) + 1):
    r = (Y(h) - y0) * f; d.line([(0, r), (c.width, r)], fill=(255, 0, 0) if h % 5 == 0 else (120, 190, 255)); d.text((2, r - 11), str(h), fill=(255, 0, 0))
for zz in range(int(z0), int(z1) + 1):
    x = (X(zz) - x0) * f; d.line([(x, 0), (x, c.height)], fill=(0, 170, 0) if zz % 5 == 0 else (170, 230, 170)); 
    if zz % 5 == 0: d.text((x + 2, 2), str(zz), fill=(0, 110, 0))
c.save(name); print(name, c.size)
