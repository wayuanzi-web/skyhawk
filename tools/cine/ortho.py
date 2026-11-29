#!/usr/bin/env python3
"""線圖正交比對：模型正交剪影（test/cine/ortho.js 產生）vs 1945 線圖。
用法：
  python3 tools/cine/ortho.py out/ortho                       # 用 tools/cine/landmarks_ref.json，所有 lod × 線圖
  python3 tools/cine/ortho.py out/ortho --ref my.json --lod cine --draw alexpl_side
輸出（寫在模型剪影資料夾）：ortho_result.json、ortho_result.txt、overlay_<lod>_<圖id>.png（線圖半透明疊模型剪影輪廓＋地標）
作法：
  1. 線圖剪影：非背景像素 → 開運算去細線（索具）→ 最大連通塊 → 補洞；水線＝紅色船底最上緣（wl:"red"）或手給 wl_px。
  2. 對位：線圖長度用公開全長 263 m 定比例（--scale bar 可改用 bar_px_per_m），艏艉中點對齊模型艏艉中點；側面 y 以水線為 0；平面以左右舷中線為 0。
  3. 線圖轉到模型像素格（每公尺 ppm 像素）後，兩邊用同一個開運算核，算 IoU（全部／水線以上）與地標。
"""
import sys, os, json, argparse
import numpy as np, cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

def fill_holes(m):
    m = m.astype(np.uint8)
    h, w = m.shape
    ff = np.pad(m, 1, constant_values=0).copy()
    mask = np.zeros((h + 4, w + 4), np.uint8)
    cv2.floodFill(ff, mask, (0, 0), 2)
    return (ff[1:-1, 1:-1] != 2)

def largest(m):
    n, lab, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), connectivity=8)
    if n <= 1:
        return m.astype(bool)
    i = 1 + int(np.argmax(st[1:, 4]))
    return lab == i

class Grid:
    """模型正交網格：side → (z,y)；top → (z,x)"""
    def __init__(self, v):
        self.view = v['view']; self.ppm = v['ppm']; self.w = v['w']; self.h = v['h']; self.cz = v['cz']; self.cy = v.get('cy', 0)
    def z2u(self, z): return self.w / 2 + (self.cz - np.asarray(z, float)) * self.ppm
    def u2z(self, u): return self.cz - (np.asarray(u, float) - self.w / 2) / self.ppm
    def y2v(self, y):  # side: y 上；top: x 右舷（往下）
        y = np.asarray(y, float)
        return self.h / 2 - (y - self.cy) * self.ppm if self.view == 'side' else self.h / 2 + y * self.ppm
    def v2y(self, v):
        v = np.asarray(v, float)
        return self.cy + (self.h / 2 - v) / self.ppm if self.view == 'side' else (v - self.h / 2) / self.ppm

# ---------- 規則（在網格上；M＝布林剪影） ----------
def top_profile(M, g):
    has = M.any(0); first = np.argmax(M, 0)
    t = np.where(has, g.v2y(first), np.nan)
    return t

def zcols(g, a, b):
    u0, u1 = sorted([g.z2u(a), g.z2u(b)]); u0 = int(max(0, np.floor(u0))); u1 = int(min(g.w - 1, np.ceil(u1)))
    return np.arange(u0, u1 + 1)

def rule(M, g, r):
    t = r['t']
    if t == 'zext':
        if 'y' in r:
            v0, v1 = sorted([g.y2v(r['y'][0]), g.y2v(r['y'][1])]); band = M[int(max(0, v0)):int(min(g.h, v1 + 1))]
        else:
            band = M
        cols = np.where(band.any(0))[0]
        if not len(cols): return None
        u = cols.max() if r['end'] == 'bow' else cols.min()  # 艦艏在畫面右（u 大＝z 小）
        return float(g.u2z(u + (0.5 if r['end'] == 'bow' else -0.5)))
    if t == 'yext':
        c = zcols(g, *r['z']); sub = M[:, c]; rows = np.where(sub.any(1))[0]
        if not len(rows): return None
        return float(g.v2y(rows.max() + 0.5)) if r['end'] == 'min' else float(g.v2y(rows.min() - 0.5))
    tp = top_profile(M, g)
    if t == 'topat':
        u = int(round(float(g.z2u(r['z'])))); seg = tp[max(0, u - 2):u + 3]
        return float(np.nanmedian(seg)) + 0.5 / g.ppm if np.isfinite(seg).any() else None
    if t in ('top', 'topmin', 'topmed'):
        seg = tp[zcols(g, *r['z'])]
        if not np.isfinite(seg).any(): return None
        f = {'top': np.nanmax, 'topmin': np.nanmin, 'topmed': np.nanmedian}[t]
        return float(f(seg)) + 0.5 / g.ppm
    if t == 'edge':
        if 'h' in r: h = r['h']
        elif 'ref' in r:   # 2B：參考高度改用指定窗口的頂線（中位數／最大），避免砲塔頂機砲座、索具成為「最高點」
            seg = tp[zcols(g, *r['ref']['z'])]; h = float({'med': np.nanmedian, 'max': np.nanmax}[r['ref'].get('agg', 'med')](seg)) + r['dh']
        else: h = float(np.nanmax(tp[zcols(g, *r['z'])])) + r['dh']   # dh：相對該窗口最高點（兩邊各自的頂），不受整體高度偏移影響
        v = int(round(float(g.y2v(h)))); c = zcols(g, *r['z']); row = M[v, c]
        if not row.any(): return None
        cs = c[row]
        u = cs.max() if r['side'] == 'bow' else cs.min()
        return float(g.u2z(u + (0.5 if r['side'] == 'bow' else -0.5)))
    if t == 'width':
        c = zcols(g, *r['z']); ws = []
        for u in c:
            rows = np.where(M[:, u])[0]
            if len(rows): ws.append((rows.max() - rows.min() + 1) / g.ppm)
        if not ws: return None
        return float(np.max(ws) if r.get('agg') == 'max' else np.median(ws))
    raise ValueError(t)

# ---------- 線圖 ----------
def drawing_masks(d, ppm_hint=None):
    img = np.asarray(Image.open(d['file'] if os.path.isabs(d['file']) else os.path.join(ROOT, d['file'])).convert('RGB')).astype(np.int32)
    off = (0, 0)
    if d.get('crop'):
        x0, y0, x1, y1 = d['crop']; img = img[y0:y1, x0:x1]; off = (x0, y0)
    bg = d.get('bg', 'white')
    nb = (img.min(-1) < d.get('thr', 215)) if bg == 'white' else (img.max(-1) > d.get('thr', 40))
    thin = (img.max(-1) < d.get('thin_thr', 150)) if bg == 'white' else (img.max(-1) > d.get('thin_thr', 90))
    return img, nb, thin, off

def register(d, img, nb, loa, scale_mode):
    """回傳 (k, 抓到的資訊)：k 把線圖像素 (x,y) 轉成船座標 (z, y或x)"""
    W = img.shape[1]
    k0 = max(3, int(round(W / 263 * 0.25)) | 1)  # 開運算核約 0.25 m
    op = cv2.morphologyEx(nb.astype(np.uint8), cv2.MORPH_OPEN, np.ones((k0, k0), np.uint8)).astype(bool)
    sil = fill_holes(largest(op))
    info = {'kernel_px': k0}
    f = 1 if d.get('bow', 'right') == 'right' else -1
    if d['view'] == 'side':
        if 'wl_px' in d:
            wl = float(d['wl_px'])
        else:
            red = (img[..., 0] > 110) & (img[..., 0] - img[..., 1] > 45) & (img[..., 0] - img[..., 2] > 45)
            cols = np.where(sil.any(0))[0]; c0, c1 = cols.min(), cols.max(); mid = slice(int(c0 + (c1 - c0) * .3), int(c0 + (c1 - c0) * .7))
            fr = red[:, mid].mean(1); rows = np.where(fr > 0.5)[0]
            wl = float(rows.min()) if len(rows) else float(np.where(sil.any(1))[0].max())
        info['wl_px'] = wl
        s0 = (np.ptp(np.where(sil.any(0))[0]) + 1) / loa
        band = sil[int(max(0, wl - 9 * s0)):int(wl + 1)]
        cols = np.where(band.any(0))[0]
    else:
        cols = np.where(sil.any(0))[0]
        rows = np.where(sil.any(1))[0]
        info['center_px'] = float(rows.min() + rows.max() + 1) / 2
    xa, xb = float(cols.min()), float(cols.max() + 1)
    s = (xb - xa) / loa if scale_mode == 'loa' else float(d['bar_px_per_m'])
    info.update({'x_ext': [xa, xb], 'px_per_m': s, 'loa_px': xb - xa, 'loa_m_at_scale': (xb - xa) / s})
    xm = (xa + xb) / 2
    def k(x, y, zmid):
        z = zmid - f * (np.asarray(x, float) - xm) / s
        if d['view'] == 'side':
            yy = (info['wl_px'] - np.asarray(y, float)) / s
        else:
            g = 1 if d.get('port', 'up') == 'up' else -1
            yy = g * (np.asarray(y, float) - info['center_px']) / s
        return z, yy
    return k, s, f, xm, sil, info

def to_grid_affine(g, d, s, f, xm, info, zmid, off):
    """線圖像素（未裁切前）→ 網格像素 的 2x3 仿射"""
    a = f * g.ppm / s  # du/dx
    # u = w/2 + (cz - z)*ppm, z = zmid - f (x - xm)/s  → u = w/2 + (cz - zmid)*ppm + f*ppm/s*(x - xm)
    bu = g.w / 2 + (g.cz - zmid) * g.ppm - a * xm
    if d['view'] == 'side':
        # v = h/2 - (y - cy) ppm, y = (wl - yp)/s → v = h/2 + cy ppm - ppm/s (wl - yp)
        c = g.ppm / s; bv = g.h / 2 + g.cy * g.ppm - c * info['wl_px']
    else:
        gg = 1 if d.get('port', 'up') == 'up' else -1
        c = gg * g.ppm / s; bv = g.h / 2 - c * info['center_px']
    return np.array([[a, 0, bu], [0, c, bv]], float)  # 輸入為裁切後的線圖座標

def run(odir, ref_path, lods, draws, scale_mode):
    ref = json.load(open(ref_path)); meta = json.load(open(os.path.join(odir, 'ortho_meta.json')))
    LOA = ref['public']['LOA']; out = {'ref': ref_path, 'loa_m': LOA, 'scale': scale_mode, 'results': []}
    lines = []
    for key, v in meta['views'].items():
        if lods and str(v['lod']) not in lods: continue
        g = Grid(v)
        mm = np.asarray(Image.open(os.path.join(odir, v['file'])).convert('RGB'))[..., 0] > 127
        kg = max(3, int(round(g.ppm * 0.25)) | 1)
        Mm = cv2.morphologyEx(mm.astype(np.uint8), cv2.MORPH_OPEN, np.ones((kg, kg), np.uint8)).astype(bool)
        Mm_thin = mm
        cols = np.where(Mm[:int(g.y2v(0)) if g.view == 'side' else None].any(0))[0] if g.view == 'side' else np.where(Mm.any(0))[0]
        if g.view == 'side':
            v0 = int(g.y2v(9)); v1 = int(g.y2v(0)); cols = np.where(Mm[v0:v1 + 1].any(0))[0]
        zb, zs = float(g.u2z(cols.max() + 0.5)), float(g.u2z(cols.min() - 0.5)); zmid = (zb + zs) / 2
        model_loa = zs - zb
        for d in ref['drawings']:
            if d['view'] != g.view or (draws and d['id'] not in draws): continue
            path = d['file'] if os.path.isabs(d['file']) else os.path.join(ROOT, d['file'])
            if not os.path.exists(path):
                lines.append(f"（略過 {d['id']}：找不到 {path}）"); continue
            img, nb, thin, off = drawing_masks(d)
            k, s, f, xm, sil, info = register(d, img, nb, LOA, scale_mode)
            A = to_grid_affine(g, d, s, f, xm, info, zmid, (0, 0))
            warp = lambda m, interp=cv2.INTER_NEAREST: cv2.warpAffine(m.astype(np.uint8), A, (g.w, g.h), flags=interp, borderValue=0)
            Dm = warp(sil).astype(bool)
            Dm = cv2.morphologyEx(Dm.astype(np.uint8), cv2.MORPH_OPEN, np.ones((kg, kg), np.uint8)).astype(bool)
            Dthin = warp(thin | sil).astype(bool)
            inter = (Mm & Dm).sum(); uni = (Mm | Dm).sum(); iou = inter / max(1, uni)
            res = {'lod': v['lod'], 'view': g.view, 'drawing': d['id'], 'license': d.get('license'), 'registration': info, 'model_loa_m': model_loa,
                   'iou': float(iou)}
            if g.view == 'side':
                vw = int(round(float(g.y2v(0))))
                a, b = Mm[:vw], Dm[:vw]; res['iou_above_wl'] = float((a & b).sum() / max(1, (a | b).sum()))
                a, b = Mm[vw:], Dm[vw:]; res['iou_below_wl'] = float((a & b).sum() / max(1, (a | b).sum()))
            res['model_only_px'] = int((Mm & ~Dm).sum()); res['drawing_only_px'] = int((Dm & ~Mm).sum())
            L = []
            for lm in ref['landmarks']:
                if lm['view'] != g.view: continue
                r = lm['rule']; mv = rule(Mm_thin if r.get('thin') else Mm, g, r); dv = rule(Dthin if r.get('thin') else Dm, g, r)
                src = 'auto'; why = None
                if lm.get('ref_px', {}).get(d['id']):
                    x, y = lm['ref_px'][d['id']]; zz, yy = k(x - off[0], y - off[1], zmid); dv = float(zz if lm['axis'] == 'z' else yy); src = 'manual'
                bm = lm.get('ref_m', {}); bm = bm.get(d['id'], bm.get('*'))
                if bm:   # 2B：線圖在此項與公開資料矛盾 → 改用 baseline_decision.md 的基準值（原線圖值另記）
                    res.setdefault('raw_drawing', {})[lm['id']] = dv; dv = float(bm['v']); src = 'baseline'; why = bm.get('why')
                na = lm.get('na', {}); na = na.get(d['id'], na.get('*'))
                if na: src = 'na'; why = na
                e = None if (mv is None or dv is None or src == 'na') else mv - dv
                L.append({'id': lm['id'], 'name': lm['name'], 'axis': lm['axis'], 'model': mv, 'drawing': dv, 'err_m': e, 'design': lm.get('design'),
                          'design_minus_drawing': (lm['design'] - dv) if (lm.get('design') is not None and dv is not None) else None, 'src': src, 'why': why})
            res['landmarks'] = L
            errs = [abs(x['err_m']) for x in L if x['err_m'] is not None]
            res['lm_n'] = len(errs); res['lm_mean_abs'] = float(np.mean(errs)) if errs else None; res['lm_max_abs'] = float(np.max(errs)) if errs else None
            res['lm_le_0.5'] = int(sum(e <= 0.5 for e in errs)); res['lm_na'] = sum(x['src'] == 'na' for x in L); res['lm_baseline'] = sum(x['src'] == 'baseline' for x in L)
            # 疊圖
            col = cv2.warpAffine(img.astype(np.uint8)[..., ::-1], A, (g.w, g.h), flags=cv2.INTER_AREA, borderValue=(255, 255, 255) if d.get('bg', 'white') == 'white' else (0, 0, 0))
            base = np.zeros((g.h, g.w, 3), np.uint8); base[Mm] = (90, 90, 90)
            ov = cv2.addWeighted(col, 0.55, base, 0.45, 0)
            cnt, _ = cv2.findContours(Mm.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.drawContours(ov, cnt, -1, (0, 0, 255), 1)
            cnt, _ = cv2.findContours(Dm.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.drawContours(ov, cnt, -1, (255, 160, 0), 1)
            if g.view == 'side':
                cv2.line(ov, (0, int(g.y2v(0))), (g.w, int(g.y2v(0))), (0, 200, 0), 1)
            for x in L:
                for val, c in ((x['model'], (0, 0, 255)), (x['drawing'], (255, 160, 0))):
                    if val is None: continue
                    r = next(l for l in ref['landmarks'] if l['id'] == x['id'])['rule']
                    if x['axis'] == 'z':
                        u = int(g.z2u(val)); vv = int(g.y2v(r['h'] if 'h' in r else (np.mean(r['y']) if 'y' in r else 5))) if g.view == 'side' else g.h // 2
                        cv2.drawMarker(ov, (u, vv), c, cv2.MARKER_TILTED_CROSS, 9, 1)
                    elif x['axis'] == 'y':
                        zz = np.mean(r.get('z', [0, 0])) if isinstance(r.get('z'), list) else r.get('z', 0)
                        cv2.drawMarker(ov, (int(g.z2u(zz)), int(g.y2v(val))), c, cv2.MARKER_CROSS, 9, 1)
            cv2.putText(ov, f"{d['id']} vs model lod {v['lod']}  IoU {iou:.3f}  red=model  orange=drawing", (8, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 0), 1)
            fn = os.path.join(odir, f"overlay_{v['lod']}_{d['id']}.png"); cv2.imwrite(fn, ov); res['overlay'] = fn
            out['results'].append(res)
            # 文字
            lines.append(f"■ 模型 lod {v['lod']} {g.view}  ×  {d['id']}（{s:.2f} px/m，線圖長 {info['loa_px']:.0f} px；模型量得全長 {model_loa:.2f} m）")
            t = f"  IoU {iou:.4f}"
            if g.view == 'side': t += f"（水線上 {res['iou_above_wl']:.4f}、水線下 {res['iou_below_wl']:.4f}）"
            lines.append(t + f"  地標 {res['lm_n']} 個：平均 |誤差| {res['lm_mean_abs']:.2f} m、最大 {res['lm_max_abs']:.2f} m、≤0.5 m 的 {res['lm_le_0.5']} 個" + (f"（其中 {res['lm_baseline']} 個用基準值；另 {res['lm_na']} 個不適用）" if res['lm_baseline'] or res['lm_na'] else ''))
            for x in sorted([x for x in L if x['err_m'] is not None], key=lambda x: -abs(x['err_m'])):
                ds = '' if x['design_minus_drawing'] is None else f"  設計−線圖 {x['design_minus_drawing']:+.2f}"
                tag = '  〔基準值，線圖原值 %.2f〕' % res['raw_drawing'][x['id']] if x['src'] == 'baseline' and res.get('raw_drawing', {}).get(x['id']) is not None else ('  〔基準值〕' if x['src'] == 'baseline' else '')
                lines.append(f"    {x['id']:<18}{x['name']:<26} 模型 {x['model']:8.2f}  線圖 {x['drawing']:8.2f}  誤差 {x['err_m']:+6.2f} m{ds}{tag}")
            for x in L:
                if x['src'] == 'na': lines.append(f"    不適用 {x['id']:<14} 模型 {x['model'] if x['model'] is None else round(x['model'], 2)}  線圖 {x['drawing'] if x['drawing'] is None else round(x['drawing'], 2)}：{x['why']}")
            miss = [x['id'] for x in L if x['err_m'] is None and x['src'] != 'na']
            if miss: lines.append('    量不到：' + ', '.join(miss))
    json.dump(out, open(os.path.join(odir, 'ortho_result.json'), 'w'), ensure_ascii=False, indent=1)
    open(os.path.join(odir, 'ortho_result.txt'), 'w').write('\n'.join(lines) + '\n')
    print('\n'.join(lines)); print('→', os.path.join(odir, 'ortho_result.json'))

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('odir'); ap.add_argument('--ref', default=os.path.join(HERE, 'landmarks_ref.json'))
    ap.add_argument('--lod', nargs='*'); ap.add_argument('--draw', nargs='*'); ap.add_argument('--scale', default='loa', choices=['loa', 'bar'])
    a = ap.parse_args(); run(a.odir, a.ref, a.lod, a.draw, a.scale)
