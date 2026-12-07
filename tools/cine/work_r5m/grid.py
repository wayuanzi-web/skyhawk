"""把預覽圖拼成格：python3 grid.py out.png 欄數 縮放寬 圖..."""
import sys
from PIL import Image
out, nc, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); fs = sys.argv[4:]
ims = [Image.open(f) for f in fs]; h = int(w * ims[0].height / ims[0].width)
W = Image.new('RGB', (nc * w, ((len(ims) + nc - 1) // nc) * h), 'white')
for k, im in enumerate(ims): W.paste(im.resize((w, h)), ((k % nc) * w, (k // nc) * h))
W.save(out)
