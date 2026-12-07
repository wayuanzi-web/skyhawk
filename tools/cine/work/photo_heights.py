#!/usr/bin/env python3
"""宿毛灣 1941 試航照（80-G-704702）重新解相機並三角量測高度。
與 overlay.py 不同：不把爭議高度（艦艏甲板、砲塔頂、艦艉）當已知，只用
  - 水平位置（z：Alexpl 線圖量得，水平比例可信）
  - 地平線
  - 錨點高度：艦橋測距儀罩頂 40.5±0.6（Alexpl 40.3 / NH111711 41.2 交集）、煙囪頂 31.2±0.4（Alexpl 31.2 / 模型 31.3）
  - 水線點（y=0±1.0：高速航行波形）
解出相機後，把其他點的 y 當未知數一起解（每點 2 觀測、1–2 未知），輸出高度與 1σ（掃錨點值做敏感度）。
"""
import json, sys, numpy as np
from scipy.optimize import least_squares
W, H = 1040, 841; cx, cy = W / 2, H / 2
hz = np.array([[10, 456], [40, 456], [70, 456], [1000, 451.5], [1030, 452]], float)

def half_wl(z):   # 水線半寬（模型 hull stations 近似）
    zs = [-127.7, -120, -100, -74, -52, -24, 12, 54, 77, 96, 113, 123, 130.6]
    hw = [0, 2.0, 7.3, 12.7, 16.7, 18.6, 18.72, 18.3, 16.9, 13.8, 8.6, 4.0, 0.2]
    return np.interp(z, zs, hw)
def half_deck(z):
    zs = [-131.5, -126.8, -120, -108, -92, -74, -52, -40, -24, 54, 77, 96, 108, 118, 127.5, 131.5]
    hw = [0.3, 5.8, 6.8, 8.8, 11.2, 13.8, 17.2, 18.6, 19.25, 19.3, 19.0, 17.2, 14.6, 10.0, 4.8, 0.8]
    return np.interp(z, zs, hw)

# 觀測：name, px, x, y(None=未知), z(None=未知，沿曲線), sigma_y
anch = dict(bridge=40.5, funnel=31.2)
def build(anch):
    P = []
    P.append(('bow_top', (108.5, 427.5), 0.0, None, -131.4, None))
    P.append(('stern_top', (893.0, 437.0), 0.0, None, 131.4, None))
    P.append(('bridge_hood', (585.0, 313.5), 0.0, anch['bridge'], 3.6, 0.6))
    P.append(('funnel_top_f', (630.5, 354.5), -3.0, anch['funnel'], 21.0, 0.4))
    P.append(('funnel_top_r', (651.0, 356.0), -3.0, anch['funnel'] - 0.2, 29.5, 0.5))
    P.append(('T1_roof', (400.0, 430.0), -6.8, None, -50.0, None))
    P.append(('T2_roof', (480.0, 417.5), -6.8, None, -30.0, None))
    # 水線點（左舷）z 未知、x=-half_wl(z)、y=0
    for px in [(860, 463.5), (820, 464.0), (780, 464.5), (740, 466.0)]:
        P.append(('wl', px, 'wl', 0.0, None, 1.0))
    # 甲板緣（左舷）z 未知、y 未知
    for px in [(150, 433.0), (200, 438.0), (240, 441.0), (280, 442.0), (340, 445.0), (400, 445.5), (450, 446.0), (520, 446.5)]:
        P.append(('deck', px, 'deck', None, None, None))
    return P

def basis(psi, p, rho):
    fwd = np.array([np.cos(p) * np.sin(psi), np.sin(p), np.cos(p) * np.cos(psi)])
    r0 = np.cross(fwd, [0, 1.0, 0]); r0 /= np.linalg.norm(r0); d0 = np.cross(fwd, r0)
    return np.array([np.cos(rho) * r0 + np.sin(rho) * d0, -np.sin(rho) * r0 + np.cos(rho) * d0, fwd])

def solve(anch, verbose=False):
    P = build(anch)
    # 參數：psi,p,rho,Cx,Cy,Cz,logf, 然後每點未知
    idx = []; q0 = [np.arctan2(0.777, 0.629), 0.019, 0.0, -350.9, 5.2, -301.7, np.log(1767)]
    for nm, px, x, y, z, s in P:
        u = {}
        if y is None: u['y'] = len(q0); q0.append(10.0)
        if z is None: u['z'] = len(q0); q0.append(0.0)
        idx.append(u)
    # 初始 z：依像素 x 線性猜
    for (nm, px, x, y, z, s), u in zip(P, idx):
        if 'z' in u: q0[u['z']] = -131.4 + (px[0] - 108.5) / (893 - 108.5) * 262.8
    def pts(q):
        out = []
        for (nm, px, x, y, z, s), u in zip(P, idx):
            zz = q[u['z']] if 'z' in u else z
            yy = q[u['y']] if 'y' in u else y
            xx = -half_wl(zz) if x == 'wl' else (-half_deck(zz) if x == 'deck' else x)
            out.append((xx, yy, zz))
        return np.array(out)
    def res(q):
        R = basis(q[0], q[1], q[2]); C = q[3:6]; f = np.exp(q[6]); X = pts(q)
        Xc = R @ (X - C).T; u = f * Xc[0] / Xc[2] + cx; v = f * Xc[1] / Xc[2] + cy
        ip = np.array([p[1] for p in P])
        r = [(u - ip[:, 0]) / 1.0, (v - ip[:, 1]) / 1.0]
        # 已知高度的先驗（以公尺→換成像素尺度權重 ~ 每公尺約 4 px）
        pri = []
        d = R.T @ np.stack([(hz[:, 0] - cx) / f, (hz[:, 1] - cy) / f, np.ones(len(hz))]); d /= np.linalg.norm(d, axis=0)
        r.append(2.0 * f * d[1])
        return np.concatenate([np.ravel(a) for a in r])
    # 已知 y 的點在 pts() 內固定；其 sigma 用敏感度掃描處理
    q0 = np.array(q0, float)
    r = least_squares(res, q0, method='lm', max_nfev=50000)
    q = r.x; X = pts(q); R = basis(q[0], q[1], q[2]); C = q[3:6]; f = np.exp(q[6])
    rr = res(q)[:2 * len(P)].reshape(2, -1)
    out = {'C': C.round(2).tolist(), 'fov_v': float(2 * np.degrees(np.arctan(H / 2 / f))), 'rms_px': float(np.sqrt((rr ** 2).mean())),
           'yaw_deg': float(np.degrees(q[0])), 'pts': []}
    for (nm, px, x, y, z, s), Xi, e in zip(P, X, rr.T):
        out['pts'].append({'name': nm, 'px': px, 'x': round(float(Xi[0]), 2), 'y': round(float(Xi[1]), 2), 'z': round(float(Xi[2]), 2), 'res_px': [round(float(e[0]), 2), round(float(e[1]), 2)]})
    return out

if __name__ == '__main__':
    base = solve(anch)
    print(json.dumps({k: v for k, v in base.items() if k != 'pts'}, ensure_ascii=False))
    for p in base['pts']: print(f"  {p['name']:<13} px {p['px']}  → z {p['z']:8.2f}  y {p['y']:6.2f}  x {p['x']:6.2f}  res {p['res_px']}")
    # 敏感度：錨點 ±σ
    print('敏感度（錨點高度變動）：')
    for b, fn in [(40.5, 31.2), (39.9, 31.2), (41.1, 31.2), (40.5, 30.8), (40.5, 31.6), (41.2, 31.6), (39.9, 30.8)]:
        o = solve(dict(bridge=b, funnel=fn)); d = {p['name']: p['y'] for p in o['pts'] if p['name'] in ('bow_top', 'stern_top', 'T1_roof', 'T2_roof')}
        dk = [p for p in o['pts'] if p['name'] == 'deck']
        print(f"  bridge {b} funnel {fn}: rms {o['rms_px']:.2f}  C {o['C']}  bow {d['bow_top']:.2f} stern {d['stern_top']:.2f} T1 {d['T1_roof']:.2f} T2 {d['T2_roof']:.2f}  deck(z,y) " + ' '.join(f"({p['z']:.0f},{p['y']:.2f})" for p in dk))
    json.dump(base, open(sys.argv[1] if len(sys.argv) > 1 else '/dev/null', 'w'), ensure_ascii=False, indent=1)
