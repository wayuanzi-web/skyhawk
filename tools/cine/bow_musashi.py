#!/usr/bin/env python3
"""武藏艦首照（1942，由艦橋俯視艦首；Commons "Bow of Battleship Musashi.jpg"，PD）疊圖量測。
解相機：兩舷甲板緣描線（照片像素）到模型甲板緣投影折線的距離＋艏柱頭舷牆頂中點＋2 番砲塔 3 支砲口（假設仰角 0、朝正前方，權重低）。
相機先驗：在艦橋上（z −12…+6、y 22…45）。解出後量獨立檢查點：導索孔、舷牆兩端、中線繫纜樁、旗桿頂。
用法：python3 tools/cine/bow_musashi.py [--model tools/yamato.json] [--out out/overlay/musashi]
"""
import sys, os, json, math
import numpy as np, cv2
from scipy.optimize import least_squares
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE); from bow_overlay import pchip   # noqa
a = sys.argv[1:]; model = os.path.join(ROOT, 'tools/yamato.json'); od = os.path.join(ROOT, 'out/overlay/musashi')
if '--model' in a: model = a[a.index('--model') + 1]
if '--out' in a: od = a[a.index('--out') + 1]
os.makedirs(od, exist_ok=True)
PH = '/home/claude/cine_refs/photos/a_musashi_bow_from_bridge.png'
P = json.load(open(model)); ST = P['hull']['stations']; zs = [s[0] for s in ST]
FD = pchip(zs, [s[1] for s in ST]); FY = pchip(zs, [s[3] for s in ST]); cam_ = P['hull']['camber']
BW = P.get('bow', {}); bwk = BW.get('bulwark', {'h0': 0.0, 'h1': 0.0, 'xEnd': 0.0, 'chockX': 0.0, 'chockDy': 0.0})
# 照片描線（門檻法：海面 >215、甲板緣 <200，逐列取；y 334 以後左舷被舷外的吊桿與人群擋住）
EL = [(388,202),(382,208),(379,214),(376,220),(372,226),(368,232),(358,238),(357,244),(357,250),(353,256),(348,262),(338,268),(336,274),(334,280),(327,286),(326,292),(315,304),(310,310),(301,316),(299,322),(293,328)]
ER = [(564,202),(569,208),(574,214),(575,220),(579,226),(583,232),(593,238),(593,244),(597,256),(602,262),(611,268),(612,274),(618,286),(627,298),(633,304),(636,310),(644,316),(655,328),(666,340),(679,352)]
PTS = {'bw_top_c': ((476.0, 175.5), None), 'T2g0': ((338.0, 548.0), None), 'T2g1': ((470.0, 546.0), None), 'T2g2': ((606.0, 550.0), None)}
CHECK = {'chock_L': (443.0, 186.5), 'chock_R': (512.0, 186.5), 'bw_end_L': (423.0, 189.0), 'bw_end_R': (527.0, 189.0), 'bitt_L': (456.0, 210.0), 'bitt_R': (495.0, 210.0)}
zt = ST[0][0]; BITX = next((b[1] for b in BW.get('bitts', []) if b[2] == 'c'), 1.5)
def zAtHalf(x):
    z = zt
    while FD(z) < x and z < zt + 10: z += 0.01
    return z
zE = zAtHalf(bwk['xEnd']) if bwk['xEnd'] else zt; zC = zAtHalf(bwk['chockX']) if bwk['chockX'] else zt
X3 = {'bw_top_c': [0, FY(zt) - 0.06 + bwk['h0'], zt - 0.05],
      'T2g0': [-3.0, 9.8 + 2.0, -27.2 - 3.2 - 1.0 - 17.4], 'T2g1': [0.0, 11.8, -48.8], 'T2g2': [3.0, 11.8, -48.8],
      'chock_L': [-bwk['chockX'], FY(zC) - 0.06 + bwk['chockDy'] + 0.06, zC], 'chock_R': [bwk['chockX'], FY(zC) + bwk['chockDy'], zC],
      'bw_end_L': [-bwk['xEnd'], FY(zE) + 0.3, zE], 'bw_end_R': [bwk['xEnd'], FY(zE) + 0.3, zE],
      'bitt_L': [-BITX, FY(-122.1) + cam_ + 0.4, -122.1], 'bitt_R': [BITX, FY(-122.1) + cam_ + 0.4, -122.1]}
Z = np.linspace(zt, -100, 160)
EDGE = {'L': np.array([[-FD(z), FY(z), z] for z in Z]), 'R': np.array([[FD(z), FY(z), z] for z in Z])}
img = cv2.imread(PH); h, w = img.shape[:2]
def basis(psi, p, rho):
    fwd = np.array([np.cos(p) * np.sin(psi), np.sin(p), np.cos(p) * np.cos(psi)]); r0 = np.cross(fwd, [0, 1.0, 0]); r0 /= np.linalg.norm(r0); d0 = np.cross(fwd, r0)
    return np.array([np.cos(rho) * r0 + np.sin(rho) * d0, -np.sin(rho) * r0 + np.cos(rho) * d0, fwd])
def proj(q, X):
    psi, p, rho, cx, cy, cz, lf = q; R = basis(psi, p, rho); f = np.exp(lf); Xc = R @ (np.asarray(X, float) - [cx, cy, cz]).T
    return np.stack([f * Xc[0] / Xc[2] + w / 2, f * Xc[1] / Xc[2] + h / 2], 1)
def edge_res(q, side, pts):
    pr = proj(q, EDGE[side]); A = pr[:-1]; AB = pr[1:] - pr[:-1]; Q = np.asarray(pts, float)   # 到投影折線的最近距離（像素，向量化）
    t = np.clip(((Q[:, None, :] - A[None]) * AB[None]).sum(2) / np.maximum(1e-9, (AB * AB).sum(1))[None], 0, 1)
    return np.linalg.norm(A[None] + AB[None] * t[..., None] - Q[:, None, :], axis=2).min(1)
WG = 0.35
def res(q):
    r = list(edge_res(q, 'L', EL)) + list(edge_res(q, 'R', ER))
    for k, (px, _) in PTS.items():
        e = proj(q, [X3[k]])[0] - px; wgt = WG if k.startswith('T2') else 1.0; r += list(e * wgt)
    cx, cy, cz = q[3:6]; r += [max(0, cz - 6) * 5, max(0, -12 - cz) * 5, max(0, 22 - cy) * 5, max(0, cy - 45) * 5]
    return np.array(r)
best = None
for cz0 in (-8.0, -2.0, 4.0):
    for cy0 in (28.0, 36.0):
        for fov0 in (30.0, 45.0, 60.0):
            f0 = h / 2 / math.tan(math.radians(fov0) / 2); fwd = np.array([0, -16, -125.0 - cz0]); fwd /= np.linalg.norm(fwd)
            q0 = [math.atan2(fwd[0], fwd[2]), math.asin(fwd[1]), 0.0, 0.0, cy0, cz0, math.log(f0)]
            r = least_squares(res, q0, method='trf', max_nfev=3000)
            if best is None or r.cost < best.cost: best = r
q = best.x; f = math.exp(q[6]); fov = 2 * math.degrees(math.atan(h / 2 / f)); R = basis(*q[:3]); C = q[3:6]
def mpp(X): Xc = R @ (np.asarray(X) - C); return Xc[2] / f
eL, eR = edge_res(q, 'L', EL), edge_res(q, 'R', ER)
out = {'photo': PH, 'model': model, 'cam_pos_ship': [round(v, 2) for v in C], 'fov_v_deg': round(fov, 2),
       'edge_rms_px': {'L': round(float(np.sqrt((eL ** 2).mean())), 2), 'R': round(float(np.sqrt((eR ** 2).mean())), 2)},
       'edge_rms_m': {'L': round(float(np.sqrt((eL ** 2).mean())) * mpp([0, 9.5, -122]), 3), 'R': round(float(np.sqrt((eR ** 2).mean())) * mpp([0, 9.5, -122]), 3)},
       'points': {}, 'checks': {}, 'note': '點誤差＝模型投影−照片（像素）；m＝換算到該點深度的公尺；x_m／y_m＝在船寬（x）與高度方向拆開'}
for k, (px, _) in PTS.items():
    e = proj(q, [X3[k]])[0] - px; out['points'][k] = {'px': [round(float(v), 1) for v in e], 'm': round(float(np.linalg.norm(e)) * mpp(X3[k]), 3)}
for k, px in CHECK.items():
    if not bwk['xEnd'] and k.startswith(('chock', 'bw_end')): out['checks'][k] = '模型沒有此件'; continue
    e = proj(q, [X3[k]])[0] - np.array(px); m = mpp(X3[k])
    # 把像素誤差換回船寬方向：數值求 ∂u/∂x
    du = (proj(q, [np.array(X3[k]) + [0.1, 0, 0]])[0] - proj(q, [X3[k]])[0]) / 0.1
    out['checks'][k] = {'px': [round(float(v), 1) for v in e], 'm': round(float(np.linalg.norm(e)) * m, 3), 'x_m': round(float(e @ du / (du @ du)), 3)}
vis = img.copy()
for side, col in (('L', (0, 0, 255)), ('R', (0, 140, 255))):
    pr = proj(q, EDGE[side])
    for a_, b_ in zip(pr, pr[1:]): cv2.line(vis, tuple(int(v) for v in a_), tuple(int(v) for v in b_), col, 1)
for x, y in EL + ER: cv2.circle(vis, (x, y), 1, (0, 255, 255), -1)
for k in list(PTS) + list(CHECK):
    if k not in X3 or (not bwk['xEnd'] and k.startswith(('chock', 'bw_end'))): continue
    a_ = PTS[k][0] if k in PTS else CHECK[k]; b_ = proj(q, [X3[k]])[0]
    cv2.circle(vis, (int(a_[0]), int(a_[1])), 4, (0, 255, 0), 1); cv2.drawMarker(vis, (int(b_[0]), int(b_[1])), (0, 0, 255), cv2.MARKER_CROSS, 8, 1)
if bwk['xEnd']:   # 舷牆頂投影
    zz = np.linspace(zt, zE, 25); pts = [[FD(z) * s, FY(z) - 0.06 + bwk['h1'] + (bwk['h0'] - bwk['h1']) * math.cos(math.pi / 2 * min(1, FD(z) / bwk['xEnd'])) ** 2, z] for s in (-1, 1) for z in zz]
    for p_ in proj(q, pts): cv2.circle(vis, (int(p_[0]), int(p_[1])), 1, (255, 0, 255), -1)
cv2.imwrite(os.path.join(od, 'musashi_overlay.png'), vis)
fwd = R.T @ np.array([0, 0, 1.0]); up = -(R.T @ np.array([0, 1.0, 0]))
json.dump({'size': [w, h], 'seaT': 100, 'seed': 12345, 'shots': [{'id': 'OVM', 'name': 'Musashi bow photo match', 'p': [round(v, 3) for v in C], 'l': [round(v, 3) for v in (C + fwd * 200)], 'up': [round(v, 5) for v in up], 'fov': round(fov, 3), 'lod': 'cine', 'size': [w, h]}], 'landmarks3d': {'bow': [0, 10.45, -131.5]}},
          open(os.path.join(od, 'cam.json'), 'w'), indent=1)
json.dump(out, open(os.path.join(od, 'musashi_overlay.json'), 'w'), ensure_ascii=False, indent=1); print(json.dumps(out, ensure_ascii=False, indent=1))
