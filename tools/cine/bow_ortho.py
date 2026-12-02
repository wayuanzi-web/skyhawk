#!/usr/bin/env python3
"""艦首段正交地標（側面＋俯視）：模型正交剪影（test/cine/ortho.js）vs Alexpl 1945 線圖，同一規則量兩邊。
Alexpl 艦體比官方乾舷低 1.3–2.2 m（baseline_decision.md §1），所以艦首的高度地標一律「相對該處甲板頂」量，不比絕對高度。
用法：python3 tools/cine/bow_ortho.py out/after/ortho   → bow_ortho.json／bow_ortho.txt
地標：
  bow_tip、bow_wl(FP)、bulb_fwd、T1_front、deck_fwd_low、plan_bow：沿用 ortho_result.json（ortho.py 同規則）
  jack_from_tip  旗桿 z 減艏端 z（艏端＝水線以上剪影最前緣；兩邊各自量，不受線圖對位平移影響）。旗桿 z（細線遮罩，甲板上 3.2–4.8 m 帶、最靠艦首的一段連續欄的中心；斜撐在 2.9 m 以下、旗桿頂往艦橋的天線往後下斜，都避開）
  jack_top_rel   旗桿頂 − 甲板頂（z −128.8）
  bow_top_rel    艏柱頭頂（z −131.4…−130.9 最高）− 甲板頂（z −128.8）
  hawse_z、hawse_dy 舷側錨鏈孔中心 z、相對舷側甲板高（線圖手量：放大 5 倍格線圖；模型＝設計值）
  width_m126     俯視寬 @ z −126（艦首外飄的平面寬）
"""
import sys, os, json, importlib.util
import numpy as np, cv2
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
spec = importlib.util.spec_from_file_location('ortho', os.path.join(HERE, 'ortho.py')); O = importlib.util.module_from_spec(spec); spec.loader.exec_module(O)
od = sys.argv[1]; MJ = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'tools/yamato.json'); ref = json.load(open(os.path.join(HERE, 'landmarks_ref.json'))); meta = json.load(open(os.path.join(od, 'ortho_meta.json')))
P = json.load(open(MJ))   # 錨鏈孔用設計值（第 2 個參數＝被量模型的參數檔；v0.40／階段 3 沒有 bow，錨鏈孔＝FP+1.6、甲板下 2.4）
DR = {d['id']: d for d in ref['drawings']}
HAWSE_DRAW = {'z': -124.6, 'dy': -2.0, 'how': 'Alexpl 側面放大 5 倍格線圖手量：孔中心 z −124.6、y 6.3；同 z 線圖舷側甲板頂 8.3'}
def deck_top(M, g, z, w=0.4):
    c = O.zcols(g, z - w, z + w); tp = O.top_profile(M, g)[c]; return float(np.nanmedian(tp)) + 0.5 / g.ppm
def measure(M, T, g):
    r = {}
    d0 = deck_top(M, g, -128.8)
    c = O.zcols(g, -131.4, -130.9); tp = O.top_profile(M, g)[c]; r['bow_top_rel'] = float(np.nanmax(tp)) + 0.5 / g.ppm - d0
    c = O.zcols(g, -131.5, -127.5); v0, v1 = int(g.y2v(d0 + 4.8)), int(g.y2v(d0 + 3.2)); band = T[v0:v1, c]
    cols = np.sort(c[band.any(0)])[::-1]   # u 大＝艦首
    if len(cols):
        grp = [cols[0]]
        for u in cols[1:]:
            if grp[-1] - u <= 1: grp.append(u)
            else: break
        cols = np.array(grp); r['jack_z'] = float(np.mean(g.u2z(cols)))
        up_ = np.where(M[:int(g.y2v(0))].any(0))[0]; r['tip_z'] = float(g.u2z(up_.max() + 0.5)); r['jack_from_tip'] = r['jack_z'] - r['tip_z']   # 旗桿到艏端（水線以上最前緣，含艏柱頭與紋章）的距離
        sub = T[:, cols]; rows = np.where(sub.any(1))[0]; r['jack_top_rel'] = float(g.v2y(rows.min() - 0.5)) - d0
    return r
out = {'results': []}; lines = []
std = json.load(open(os.path.join(od, 'ortho_result.json')))
for key, v in meta['views'].items():
    g = O.Grid(v); raw = np.asarray(Image.open(os.path.join(od, v['file'])).convert('RGB'))[..., 0] > 127
    kg = max(3, int(round(g.ppm * 0.25)) | 1); M = cv2.morphologyEx(raw.astype(np.uint8), cv2.MORPH_OPEN, np.ones((kg, kg), np.uint8)).astype(bool)
    cols = np.where(M[int(g.y2v(9)):int(g.y2v(0)) + 1].any(0))[0] if g.view == 'side' else np.where(M.any(0))[0]
    zmid = (float(g.u2z(cols.max() + 0.5)) + float(g.u2z(cols.min() - 0.5))) / 2
    for did in (('alexpl_side',) if g.view == 'side' else ('alexpl_plan',)):
        d = DR[did]; img, nb, thin, off = O.drawing_masks(d); k, s, f, xm, sil, info = O.register(d, img, nb, ref['public']['LOA'], 'loa')
        A = O.to_grid_affine(g, d, s, f, xm, info, zmid, (0, 0)); warp = lambda m: cv2.warpAffine(m.astype(np.uint8), A, (g.w, g.h), flags=cv2.INTER_NEAREST, borderValue=0).astype(bool)
        Dm = cv2.morphologyEx(warp(sil).astype(np.uint8), cv2.MORPH_OPEN, np.ones((kg, kg), np.uint8)).astype(bool); Dt = warp(thin | sil)
        res = {'lod': v['lod'], 'view': g.view, 'drawing': did, 'lm': {}}
        if g.view == 'side':
            mm, dd = measure(M, raw, g), measure(Dm, Dt, g)
            for kk in ('bow_top_rel', 'jack_from_tip', 'jack_top_rel'):
                if kk in mm and kk in dd: res['lm'][kk] = {'model': round(mm[kk], 2), 'drawing': round(dd[kk], 2), 'err': round(mm[kk] - dd[kk], 2)}
            H = P['bow']['hawse'] if 'bow' in P else {'z': P['hull'].get('fp', {}).get('zWL', -127.0) + 1.6, 'dy': -2.4}; res['lm']['hawse_z'] = {'model': H['z'], 'drawing': HAWSE_DRAW['z'], 'err': round(H['z'] - HAWSE_DRAW['z'], 2), 'how': HAWSE_DRAW['how'] + '；模型＝設計值'}
            res['lm']['hawse_dy'] = {'model': H['dy'], 'drawing': HAWSE_DRAW['dy'], 'err': round(H['dy'] - HAWSE_DRAW['dy'], 2)}
        else:
            c = O.zcols(g, -126.5, -125.5)
            wm = [(np.ptp(np.where(M[:, u])[0]) + 1) / g.ppm for u in c if M[:, u].any()]; wd = [(np.ptp(np.where(Dm[:, u])[0]) + 1) / g.ppm for u in c if Dm[:, u].any()]
            res['lm']['width_m126'] = {'model': round(float(np.median(wm)), 2), 'drawing': round(float(np.median(wd)), 2), 'err': round(float(np.median(wm) - np.median(wd)), 2)}
        for r0 in std['results']:   # 沿用 ortho.py 的同規則結果
            if str(r0['lod']) == str(v['lod']) and r0['drawing'] == did:
                for L in r0['landmarks']:
                    if L['id'] in ('bow_tip', 'bow_wl', 'bulb_fwd', 'T1_front', 'deck_fwd_low', 'deck_bow', 'plan_bow', 'width_m120', 'width_m100') and L.get('err_m') is not None:
                        res['lm'][L['id']] = {'model': round(L['model'], 2), 'drawing': round(L['drawing'], 2), 'err': round(L['err_m'], 2)}
        errs = [abs(x['err']) for x in res['lm'].values() if isinstance(x, dict) and 'err' in x]
        res['n'] = len(errs); res['mean_abs'] = round(float(np.mean(errs)), 3); res['max_abs'] = round(float(np.max(errs)), 2); res['le_0.3'] = int(sum(e <= 0.3 for e in errs))
        out['results'].append(res)
        lines.append(f"■ {v['lod']} {g.view} × {did}：艦首段地標 {res['n']} 個，平均 |誤差| {res['mean_abs']:.2f} m、最大 {res['max_abs']:.2f} m、≤0.3 m 的 {res['le_0.3']} 個")
        for kk, x in res['lm'].items():
            lines.append(f"    {kk:14s} 模型 {x['model']:8.2f}  線圖 {x['drawing']:8.2f}  誤差 {x['err']:+.2f}" + (f"  （{x['how']}）" if 'how' in x else ''))
json.dump(out, open(os.path.join(od, 'bow_ortho.json'), 'w'), ensure_ascii=False, indent=1); open(os.path.join(od, 'bow_ortho.txt'), 'w').write('\n'.join(lines) + '\n'); print('\n'.join(lines))
