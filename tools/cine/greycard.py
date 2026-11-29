#!/usr/bin/env python3
"""灰卡分析（test/cine/greycard.js 會自動呼叫）：python3 tools/cine/greycard.py out/greycard
讀各板中心區 sRGB、各曝光下 18% 灰直立板的值 → 內插出讓灰卡＝sRGB 118 的曝光；用遮罩取樣大和左舷受光直立灰漆與甲板。"""
import sys, os, json, numpy as np
from PIL import Image
od = sys.argv[1]; M = json.load(open(os.path.join(od, 'greycard_meta.json')))
def samp(a, c):
    x, y = c['px']; r = max(2, int(c['r'])); x, y = int(round(x)), int(round(y))
    p = a[y - r:y + r + 1, x - r:x + r + 1].reshape(-1, 3); return np.median(p, 0)
img = np.asarray(Image.open(os.path.join(od, 'greycard.png')).convert('RGB')).astype(float)
res = {'exposure_now': M['exposure'], 'cards': {}}
for c in M['cards']:
    v = samp(img, c); res['cards'][c['name']] = {'srgb': v.round(1).tolist(), 'target_srgb_if_exposed_right': {'grey': 118, 'white': 243, 'black': 52}[c['name'].split('_')[0]]}
curve = []
for e in sorted(M['exposures']):
    a = np.asarray(Image.open(os.path.join(od, f'exp_{e:.2f}.png')).convert('RGB')).astype(float)
    g = samp(a, next(c for c in M['cards'] if c['name'] == 'grey_v')).mean(); w = samp(a, next(c for c in M['cards'] if c['name'] == 'white_sun')).mean()
    curve.append((e, g, w))
res['curve_exposure_grey_v_white_sun'] = [[e, round(g, 1), round(w, 1)] for e, g, w in curve]
curve.sort(); es, gs = np.array([c[0] for c in curve]), np.array([c[1] for c in curve])
res['exposure_for_grey_118'] = float(np.exp(np.interp(118, gs, np.log(es)))) if gs.min() <= 118 <= gs.max() else None
res['exposure_for_grey_118_sun_facing'] = None
gsun = []
for e in sorted(M['exposures']):
    a = np.asarray(Image.open(os.path.join(od, f'exp_{e:.2f}.png')).convert('RGB')).astype(float); gsun.append(samp(a, next(c for c in M['cards'] if c['name'] == 'grey_sun')).mean())
gsun = np.array(gsun)
if gsun.min() <= 118 <= gsun.max(): res['exposure_for_grey_118_sun_facing'] = float(np.exp(np.interp(118, gsun, np.log(es))))
# 大和灰漆與甲板（不含卡片的那張＋遮罩）
im0 = np.asarray(Image.open(os.path.join(od, 'greycard_nocards.png')).convert('RGB')).astype(float)
mk = np.asarray(Image.open(os.path.join(od, 'greycard_mask.png')).convert('RGB')).astype(int)
ship = mk[..., 0] > 127; deck = ship & (mk[..., 1] > 127); ndl = mk[..., 2] / 255 * 2 - 1
# 左舷直立面：與直立灰卡同法線（N·L 與卡片相同 ±0.05）
sun = np.array(M['sun']); 
paint = ship & ~deck
res['yamato_paint_all_median'] = np.median(im0[paint], 0).round(1).tolist() if paint.any() else None
lit = paint & (ndl > 0.3)
res['yamato_paint_lit_median'] = np.median(im0[lit], 0).round(1).tolist() if lit.any() else None
res['yamato_deck_median'] = np.median(im0[deck], 0).round(1).tolist() if deck.any() else None
res['yamato_deck_mean'] = im0[deck].mean(0).round(1).tolist() if deck.any() else None
res['deck_px'] = int(deck.sum()); res['paint_lit_px'] = int(lit.sum())
g = res['cards']['grey_v']['srgb']
res['advice'] = (f"直立 18% 灰卡目前 sRGB {np.mean(g):.0f}（目標 118）。" +
                 (f"若以直立灰卡為準，曝光乘 {res['exposure_for_grey_118']/M['exposure']:.2f}（toneMappingExposure ≈ {res['exposure_for_grey_118']:.2f}）。" if res['exposure_for_grey_118'] else '曝光掃描範圍內到不了 118。') +
                 (f"若以正對太陽的灰卡為準（攝影測光常用入射光），toneMappingExposure ≈ {res['exposure_for_grey_118_sun_facing']:.2f}。" if res['exposure_for_grey_118_sun_facing'] else ''))
json.dump(res, open(os.path.join(od, 'greycard_result.json'), 'w'), ensure_ascii=False, indent=1)
print(json.dumps(res, ensure_ascii=False, indent=1))
