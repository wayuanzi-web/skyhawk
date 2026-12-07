#!/usr/bin/env python3
"""IoU 拆解：把「Alexpl 艦體甲板線 ↔ 基準甲板線」之間的帶狀區（刻意不跟線圖的部分）排除後再算 IoU，並分水線下／艦體帶／上層（y>11）三段。
用法：python3 tools/cine/work/iou_band.py out/ortho [lod=0]"""
import sys, os, json, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import ortho as O
odir = sys.argv[1]; lod = sys.argv[2] if len(sys.argv) > 2 else '0'
ROOT = O.ROOT; ref = json.load(open(os.path.join(O.HERE, 'landmarks_ref.json'))); meta = json.load(open(os.path.join(odir, 'ortho_meta.json')))
P = json.load(open(os.path.join(ROOT, 'tools/yamato.json'))); ST = P['hull']['stations']; cam = P['hull']['camber']
zs = [s[0] for s in ST]; yd = [s[3] for s in ST]
base = lambda z: np.interp(z, zs, yd) + cam
AZ = [-131.5, -125, -119, -113, -107, -101, -95, -89, -83, -77, -74, -45, -25, -10, 0, 112.4, 112.6, 131.5]
AY = [8.9, 7.85, 7.44, 7.1, 6.76, 6.6, 6.4, 6.3, 6.26, 6.14, 6.0, 6.0, 6.6, 7.2, 7.3, 7.4, 5.3, 5.4]   # Alexpl 線圖舷側甲板線（目測量讀，見 baseline_decision.md）
alex = lambda z: np.interp(z, AZ, AY)
v = meta['views'][f'{lod}_side']; g = O.Grid(v)
mm = np.asarray(Image.open(os.path.join(odir, v['file'])).convert('RGB'))[..., 0] > 127
kg = max(3, int(round(g.ppm * 0.25)) | 1); K = np.ones((kg, kg), np.uint8)
Mm = cv2.morphologyEx(mm.astype(np.uint8), cv2.MORPH_OPEN, K).astype(bool)
out = {}
for d in ref['drawings']:
    if d['view'] != 'side' or not d['id'].startswith('alexpl'): continue
    img, nb, thin, off = O.drawing_masks(d); k, s, f, xm, sil, info = O.register(d, img, nb, ref['public']['LOA'], 'loa')
    cols = np.where(Mm[int(g.y2v(9)):int(g.y2v(0)) + 1].any(0))[0]; zmid = (float(g.u2z(cols.max() + .5)) + float(g.u2z(cols.min() - .5))) / 2
    A = O.to_grid_affine(g, d, s, f, xm, info, zmid, (0, 0))
    Dm = cv2.warpAffine(sil.astype(np.uint8), A, (g.w, g.h), flags=cv2.INTER_NEAREST).astype(bool); Dm = cv2.morphologyEx(Dm.astype(np.uint8), cv2.MORPH_OPEN, K).astype(bool)
    U = np.arange(g.w); Z = g.u2z(U); Vv = np.arange(g.h)[:, None]; Y = g.v2y(Vv)
    lo = np.minimum(alex(Z), base(Z))[None, :] - 0.25; hi = np.maximum(alex(Z), base(Z))[None, :] + 0.25
    band = (Y >= lo) & (Y <= hi)
    def iou(mask):
        a, b = Mm & mask, Dm & mask; return float((a & b).sum() / max(1, (a | b).sum()))
    allm = np.ones_like(band)
    out[d['id']] = {'iou_all': iou(allm), 'iou_excl_band': iou(~band), 'below_wl': iou(Y < 0), 'hull_band_0_to_11': iou((Y >= 0) & (Y <= 11) & ~band), 'above_11': iou(Y > 11),
                    'band_share_of_union': float(((Mm | Dm) & band).sum() / max(1, (Mm | Dm).sum()))}
print(json.dumps(out, indent=1)); json.dump(out, open(os.path.join(odir, f'iou_band_{lod}.json'), 'w'), indent=1)
