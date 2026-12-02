#!/usr/bin/env python3
"""電影級鏡頭自動指標。
用法：
  python3 tools/cine/metrics.py out/shots/H1.png                 # 自動找同名 _mask.png / _meta.json
  python3 tools/cine/metrics.py out/shots/H1.png --mask m.png --meta m.json --json r.json
  python3 tools/cine/metrics.py out/shots                         # 整個資料夾（H*.png），輸出 metrics.json＋摘要
遮罩（shots.js 產生）：R>127＝船、G>127＝甲板材質、B＝(N·L)*.5+.5（N 世界法線、L 太陽方向）。
沒有遮罩時只算整張圖的指標。亮度比一律用線性亮度 Y（sRGB 解碼後 .2126R+.7152G+.0722B）。
"""
import sys, os, json, argparse, glob
import numpy as np
from PIL import Image

TARGET = {
    'shadow_ratio': (4.0, 8.0),       # 受光面／背光面（線性亮度中位數比）
    'clip_hi_max': 0.01,              # 過曝比例上限（整張）
    'crush_lo_max': 0.01,             # 暗部壓死比例上限（整張）
    'deck_rgb': ((145, 160), (142, 155), (134, 146)),   # 2026-12-01 改：日曬海水風化的檜木（無塗裝），銀灰帶極淡暖調（舊：150–165/135–145/115–125）
}

def srgb2lin(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

def lum(rgb):
    l = srgb2lin(rgb.astype(np.float64))
    return l[..., 0] * .2126 + l[..., 1] * .7152 + l[..., 2] * .0722

def lstar(Y):
    f = np.where(Y > 216 / 24389, np.cbrt(Y), (24389 / 27 * Y + 16) / 116)
    return 116 * f - 16

def hsv_s(rgb):
    x = rgb.astype(np.float64)
    mx, mn = x.max(-1), x.min(-1)
    return np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-9), 0)

def stats(v):
    if v.size == 0:
        return None
    p = np.percentile(v, [5, 25, 50, 75, 95])
    return {'n': int(v.size), 'mean': float(v.mean()), 'p5': float(p[0]), 'p25': float(p[1]), 'p50': float(p[2]), 'p75': float(p[3]), 'p95': float(p[4])}

def region(rgb, Y, L, m):
    n = int(m.sum())
    if n < 30:
        return {'n': n}
    px = rgb[m].astype(np.float64)
    y = Y[m]; l = L[m]
    return {'n': n, 'srgb_mean': [round(float(a), 1) for a in px.mean(0)], 'srgb_median': [float(a) for a in np.median(px, 0)],
            'Y_median': float(np.median(y)), 'Y_mean': float(y.mean()), 'Lstar_mean': float(l.mean()), 'Lstar_std': float(l.std()),
            'michelson_p5_p95': float((np.percentile(y, 95) - np.percentile(y, 5)) / max(1e-6, np.percentile(y, 95) + np.percentile(y, 5)))}

def analyse(img_path, mask_path=None, meta_path=None):
    rgb = np.asarray(Image.open(img_path).convert('RGB'))
    H, W = rgb.shape[:2]
    Y = lum(rgb); L = lstar(Y); S = hsv_s(rgb)
    out = {'image': img_path, 'size': [W, H]}
    hi = (rgb >= 250).any(-1); lo = (rgb <= 6).all(-1)
    out['clip_hi'] = float(hi.mean()); out['crush_lo'] = float(lo.mean())
    out['contrast'] = {'Lstar_std': float(L.std()), 'Lstar_p5': float(np.percentile(L, 5)), 'Lstar_p95': float(np.percentile(L, 95)),
                       'Lstar_range_p5_p95': float(np.percentile(L, 95) - np.percentile(L, 5))}
    out['saturation'] = {'all': stats(S.ravel())}
    out['saturation']['hist10'] = [round(float(a), 4) for a in np.histogram(S, bins=10, range=(0, 1))[0] / S.size]
    res = {'pass': {}}
    if mask_path and os.path.exists(mask_path):
        mk = np.asarray(Image.open(mask_path).convert('RGB')).astype(np.int32)
        if mk.shape[:2] != (H, W):
            mk = np.asarray(Image.open(mask_path).convert('RGB').resize((W, H), Image.NEAREST)).astype(np.int32)
        ship = mk[..., 0] > 127; deck = ship & (mk[..., 1] > 127); paint = ship & ~deck
        ndl = (mk[..., 2] / 255.0) * 2 - 1
        # 邊緣 1 px 去掉（反鋸齒混色）
        try:
            import cv2
            er = cv2.erode(ship.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
            paint &= er; deck &= cv2.erode(deck.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
        except ImportError:
            pass
        lit = paint & (ndl > 0.3); back = paint & (ndl < -0.1)
        out['coverage'] = {'ship': float(ship.mean()), 'deck': float(deck.mean()), 'lit': int(lit.sum()), 'back': int(back.sum())}
        out['ship'] = region(rgb, Y, L, ship); out['paint'] = region(rgb, Y, L, paint)
        out['lit'] = region(rgb, Y, L, lit); out['back'] = region(rgb, Y, L, back)
        out['deck'] = region(rgb, Y, L, deck); out['background'] = region(rgb, Y, L, ~ship)
        out['ship']['clip_hi'] = float(hi[ship].mean()) if ship.any() else None
        out['ship']['crush_lo'] = float(lo[ship].mean()) if ship.any() else None
        out['saturation']['ship'] = stats(S[ship]); out['saturation']['background'] = stats(S[~ship])
        if out['lit'].get('n', 0) >= 30 and out['back'].get('n', 0) >= 30:
            out['shadow_ratio'] = out['lit']['Y_median'] / max(1e-6, out['back']['Y_median'])
        # 亮度排序（線性亮度中位數，大到小）
        rk = [(k, out[k]['Y_median']) for k in ('lit', 'back', 'deck', 'background') if out[k].get('n', 0) >= 30]
        out['brightness_order'] = [k for k, _ in sorted(rk, key=lambda a: -a[1])]
        # 艏艉霧差：沿影像上「艦艏→艦艉」投影軸把船分前 1/3、後 1/3
        meta = None
        if meta_path and os.path.exists(meta_path):
            meta = json.load(open(meta_path))
        if meta and 'proj' in meta and 'bow' in meta['proj'] and 'stern' in meta['proj']:
            b = np.array(meta['proj']['bow'][:2]); s = np.array(meta['proj']['stern'][:2]); d = s - b
            if np.linalg.norm(d) > 20:
                yy, xx = np.mgrid[0:H, 0:W]
                t = ((xx - b[0]) * d[0] + (yy - b[1]) * d[1]) / (d @ d)
                fore = paint & (t < 1 / 3); aft = paint & (t > 2 / 3)
                F = region(rgb, Y, L, fore); A = region(rgb, Y, L, aft)
                out['fore'] = F; out['aft'] = A
                if F.get('n', 0) >= 30 and A.get('n', 0) >= 30:
                    out['fog_diff'] = {'Lstar_mean_fore_minus_aft': F['Lstar_mean'] - A['Lstar_mean'],
                                       'Lstar_std_fore_minus_aft': F['Lstar_std'] - A['Lstar_std'],
                                       'michelson_fore_minus_aft': F['michelson_p5_p95'] - A['michelson_p5_p95'],
                                       'bow_px': b.round(1).tolist(), 'stern_px': s.round(1).tolist()}
            else:
                out['fog_diff'] = {'note': '艦艏艦艉在畫面上太接近（正對或俯視），不算'}
    # 判定
    res['pass']['clip_hi<1%'] = out['clip_hi'] < TARGET['clip_hi_max']
    res['pass']['crush_lo<1%'] = out['crush_lo'] < TARGET['crush_lo_max']
    if 'shadow_ratio' in out:
        a, b2 = TARGET['shadow_ratio']; res['pass']['shadow 4–8:1'] = a <= out['shadow_ratio'] <= b2
    if out.get('deck', {}).get('n', 0) >= 30:
        m = out['deck']['srgb_mean']; res['pass']['deck rgb in range'] = all(lo_ <= v <= hi_ for v, (lo_, hi_) in zip(m, TARGET['deck_rgb']))
    out['checks'] = res['pass']
    return out

def summary(o):
    f = lambda v, n=1: '—' if v is None else (f'{v:.{n}f}' if isinstance(v, (int, float)) else str(v))
    s = [f"■ {os.path.basename(o['image'])}  {o['size'][0]}x{o['size'][1]}"]
    s.append(f"  過曝 {o['clip_hi']*100:.2f}%  壓死 {o['crush_lo']*100:.2f}%  整體對比 L*std {o['contrast']['Lstar_std']:.1f}（p5–p95 {o['contrast']['Lstar_range_p5_p95']:.1f}）  飽和度中位 {o['saturation']['all']['p50']:.3f}")
    if 'ship' in o and o['ship'].get('n', 0) >= 30:
        s.append(f"  船佔 {o['coverage']['ship']*100:.1f}%  船平均 sRGB {o['ship']['srgb_mean']}  船飽和度中位 {f(o['saturation']['ship']['p50'],3)}")
        s.append(f"  陰影對比 受光/背光 = {f(o.get('shadow_ratio'),2)}:1（受光 {o['lit'].get('n',0)} px sRGB {o['lit'].get('srgb_mean')}，背光 {o['back'].get('n',0)} px sRGB {o['back'].get('srgb_mean')}）")
        if o['deck'].get('n', 0) >= 30:
            s.append(f"  甲板 sRGB 平均 {o['deck']['srgb_mean']}（目標 145–160/142–155/134–146，{o['deck']['n']} px）")
        else:
            s.append(f"  甲板 可見像素不足（{o['deck'].get('n',0)} px）")
        if 'fog_diff' in o:
            fd = o['fog_diff']
            if 'note' in fd:
                s.append('  艏艉霧差 ' + fd['note'])
            else:
                s.append(f"  艏艉霧差 L* 前−後 {fd['Lstar_mean_fore_minus_aft']:+.1f}、L*std 前−後 {fd['Lstar_std_fore_minus_aft']:+.1f}、Michelson 前−後 {fd['michelson_fore_minus_aft']:+.3f}")
        s.append(f"  亮度排序 {' > '.join(o.get('brightness_order', []))}")
    s.append('  判定 ' + '  '.join(f"{k}:{'OK' if v else 'X'}" for k, v in o['checks'].items()))
    return '\n'.join(s)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('img'); ap.add_argument('--mask'); ap.add_argument('--meta'); ap.add_argument('--json')
    a = ap.parse_args()
    if os.path.isdir(a.img):
        files = sorted(f for f in glob.glob(os.path.join(a.img, '*.png')) if not f.endswith('_mask.png'))
    else:
        files = [a.img]
    res = []
    for f in files:
        base = f[:-4]
        mk = a.mask if (a.mask and len(files) == 1) else (base + '_mask.png')
        mt = a.meta if (a.meta and len(files) == 1) else (base + '_meta.json')
        o = analyse(f, mk if os.path.exists(mk) else None, mt if os.path.exists(mt) else None)
        res.append(o); print(summary(o))
    js = a.json or (os.path.join(a.img, 'metrics.json') if os.path.isdir(a.img) else None)
    if js:
        json.dump(res if len(res) > 1 else res[0], open(js, 'w'), ensure_ascii=False, indent=1)
        with open(os.path.splitext(js)[0] + '.txt', 'w') as fh:
            fh.write('\n'.join(summary(o) for o in res) + '\n')
        print('→', js)

if __name__ == '__main__':
    main()
