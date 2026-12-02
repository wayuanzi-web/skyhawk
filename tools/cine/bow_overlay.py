#!/usr/bin/env python3
"""艦首疊圖量測（用 overlay.py 的解相機）：
  python3 tools/cine/bow_overlay.py <點檔.json> <輸出資料夾> [--model tools/yamato.json]
點檔格式同 overlay.py，另可加：
  "solve_exclude": [點名…]   解相機時不用的點（拿來當獨立檢查點）
  "check": [{"name":…, "px":[x,y], "xyz":[x,y,z]}…]   只量不參與解的點
  "trace": {"名稱": {"px":[[x,y]…], "curve": 曲線名}}   照片上描的輪廓線 → 到模型曲線投影的像素距離與換算公尺
曲線名：deck_port／deck_stbd（舷側甲板緣，z −131.5…−50）、deck_top（剪影頂：兩舷甲板緣與中線取畫面最高）、bulwark_top（艏柱頭舷牆頂）
輸出：bow_overlay.json（每點／每線誤差）、bow_overlay.png（照片上畫模型曲線與點）
"""
import sys, os, json, math, importlib.util
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
spec = importlib.util.spec_from_file_location('ov', os.path.join(HERE, 'overlay.py')); ov = importlib.util.module_from_spec(spec); spec.loader.exec_module(ov)

def pchip(xs, ys):
    n = len(xs); h = [xs[i + 1] - xs[i] for i in range(n - 1)]; dl = [(ys[i + 1] - ys[i]) / h[i] for i in range(n - 1)]
    m = [0.0] * n; m[0] = dl[0]; m[-1] = dl[-1]
    for i in range(1, n - 1):
        if dl[i - 1] * dl[i] <= 0: m[i] = 0
        else: w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / dl[i - 1] + w2 / dl[i])
    def f(x):
        if x <= xs[0]: return ys[0]
        if x >= xs[-1]: return ys[-1]
        i = max(k for k in range(n - 1) if xs[k] <= x); t = (x - xs[i]) / h[i]
        return ys[i] * (2 * t ** 3 - 3 * t * t + 1) + h[i] * m[i] * (t ** 3 - 2 * t * t + t) + ys[i + 1] * (-2 * t ** 3 + 3 * t * t) + h[i] * m[i + 1] * (t ** 3 - t * t)
    return f

def curves(model):
    P = json.load(open(model)); ST = P['hull']['stations']; zs = [s[0] for s in ST]
    FD = pchip(zs, [s[1] for s in ST]); FY = pchip(zs, [s[3] for s in ST]); cam = P['hull']['camber']
    Z = np.linspace(-131.5, -50, 400)
    C = {'deck_port': np.array([[-FD(z), FY(z), z] for z in Z]), 'deck_stbd': np.array([[FD(z), FY(z), z] for z in Z]),
         'deck_ctr': np.array([[0, FY(z) + cam, z] for z in Z])}
    bw = P.get('bow', {}).get('bulwark')
    if bw:   # 舷牆頂（近似：沿甲板緣，高度由中央 h0 到末端 h1）
        pts = []
        for z in np.linspace(-131.5, -130.2, 30):
            x = FD(z); s = min(1.0, x / bw['xEnd']); h = bw['h1'] + (bw['h0'] - bw['h1']) * math.cos(math.pi / 2 * s) ** 2
            pts += [[x, FY(z) - 0.06 + h, z], [-x, FY(z) - 0.06 + h, z]]
        C['bulwark_top'] = np.array(pts)
    return C, P

def project(cam, X):
    R, C, f, w, h = cam['R'], cam['C'], cam['f'], cam['w'], cam['h']
    Xc = (R @ (np.asarray(X, float) - C).T); return np.stack([f * Xc[0] / Xc[2] + w / 2, f * Xc[1] / Xc[2] + h / 2], 1), Xc[2]

def main(pf, od, model):
    os.makedirs(od, exist_ok=True); P = json.load(open(pf)); ph = P['photo']; img = cv2.imread(ph); h, w = img.shape[:2]
    ex = set(P.get('solve_exclude', [])); pts = [p for p in P['points'] if p['name'] not in ex]
    obj = np.array([p['xyz'] for p in pts], float); ip = np.array([p['px'] for p in pts], float)
    if P.get('fov'): fs = [h / 2 / np.tan(np.radians(P['fov']) / 2)]
    else: fs = h / 2 / np.tan(np.radians(np.geomspace(1.0, 70.0, 200)) / 2)
    best = None
    for f in fs:
        r = ov.solve_f(obj, ip, f, w, h)
        if r is not None and (best is None or r['rms'] < best['rms']): best = r
    if P.get('horizon'):
        best = ov.solve_horizon(obj, ip, P['horizon'], w, h, (best['C'], best['f'], best['R'].T @ np.array([0, 0, 1.0])), fix_f=fs[0] if P.get('fov') else None)
    cam = {'R': best['R'], 'C': best['C'], 'f': best['f'], 'w': w, 'h': h}
    fwd = best['R'].T @ np.array([0, 0, 1.0]); up = -(best['R'].T @ np.array([0, 1.0, 0])); fov = 2 * math.degrees(math.atan(h / 2 / best['f']))
    res = {'photo': ph, 'solve_rms_px': best['rms'], 'solve_points': [p['name'] for p in pts], 'per_point_px': dict(zip([p['name'] for p in pts], [round(float(e), 2) for e in best['err']])),
           'fov_v_deg': fov, 'cam_pos_ship': best['C'].round(2).tolist(), 'checks': {}, 'traces': {}}
    def mpp(X):   # 該深度每像素幾公尺
        _, d = project(cam, [X]); return float(d[0]) / best['f']
    for p in P['points'] + P.get('check', []):
        if p['name'] in ex or p in P.get('check', []):
            q, _ = project(cam, [p['xyz']]); e = q[0] - np.array(p['px']); m = mpp(p['xyz'])
            res['checks'][p['name']] = {'px_err': [round(float(e[0]), 2), round(float(e[1]), 2)], 'px': round(float(np.linalg.norm(e)), 2), 'm': round(float(np.linalg.norm(e)) * m, 3), 'dy_m': round(float(-e[1]) * m, 3), 'm_per_px': round(m, 3)}
    C, Pm = curves(model); vis = img.copy()
    col = {'deck_port': (0, 0, 255), 'deck_stbd': (0, 160, 255), 'deck_ctr': (0, 255, 0), 'bulwark_top': (255, 0, 255)}
    proj = {k: project(cam, v)[0] for k, v in C.items()}
    for k, q in proj.items():
        for a, b in zip(q, q[1:]):
            if np.all(np.isfinite(a)) and np.all(np.isfinite(b)) and abs(a[0] - b[0]) < w: cv2.line(vis, tuple(int(v) for v in a), tuple(int(v) for v in b), col.get(k, (255, 255, 0)), 1)
    for name, T in P.get('trace', {}).items():
        tp = np.array(T['px'], float)
        if T['curve'] == 'deck_top':   # 剪影頂：每個 x 取所有甲板曲線（含舷牆）投影裡最高（y 最小）的
            allq = np.concatenate([proj[k] for k in proj]); allX = np.concatenate([C[k] for k in C])
            d = []; dm = []
            for x, y in tp:
                sel = np.abs(allq[:, 0] - x) < 1.0
                if not sel.any(): continue
                i = np.argmin(np.where(sel, allq[:, 1], np.inf)); d.append(allq[i, 1] - y); dm.append((allq[i, 1] - y) * mpp(allX[i]))
        else:
            q = proj[T['curve']]; X = C[T['curve']]; d = []; dm = []
            for x, y in tp:
                k = np.argmin(np.abs(q[:, 0] - x)); d.append(q[k, 1] - y); dm.append((q[k, 1] - y) * mpp(X[k]))
        d = np.array(d); dm = np.array(dm)
        res['traces'][name] = {'n': int(len(d)), 'mean_px': round(float(d.mean()), 2), 'mean_abs_px': round(float(np.abs(d).mean()), 2), 'max_abs_px': round(float(np.abs(d).max()), 2),
                               'mean_m': round(float(-dm.mean()), 3), 'mean_abs_m': round(float(np.abs(dm).mean()), 3),
                               'shape_rms_px': round(float(np.sqrt(((d - d.mean()) ** 2).mean())), 2), 'shape_rms_m': round(float(np.sqrt(((dm - dm.mean()) ** 2).mean())), 3),
                               'per_point_m': [round(float(-v), 2) for v in dm], 'note': '正＝模型比照片高（公尺）；shape＝扣掉平均差後的形狀誤差'}
        for x, y in tp: cv2.circle(vis, (int(x), int(y)), 1, (0, 255, 255), -1)
    for p in P['points'] + P.get('check', []):
        q, _ = project(cam, [p['xyz']]); a = tuple(int(v) for v in p['px']); b = tuple(int(v) for v in q[0])
        cv2.circle(vis, a, 4, (0, 255, 0), 1); cv2.drawMarker(vis, b, (0, 0, 255), cv2.MARKER_CROSS, 8, 1)
    cv2.imwrite(os.path.join(od, 'bow_overlay.png'), vis)
    camj = {'comment': 'bow_overlay.py ' + os.path.basename(pf), 'size': [w, h], 'seaT': 100, 'seed': 12345,
            'shots': [{'id': 'OV', 'name': 'photo match ' + os.path.basename(ph), 'p': best['C'].round(3).tolist(), 'l': (best['C'] + fwd * 500).round(3).tolist(), 'up': up.round(5).tolist(), 'fov': round(fov, 4), 'lod': 'cine', 'size': [w, h]}],
            'landmarks3d': {'bow': [0, 10.45, -131.5]}}
    json.dump(camj, open(os.path.join(od, 'cam.json'), 'w'), ensure_ascii=False, indent=1)
    json.dump(res, open(os.path.join(od, 'bow_overlay.json'), 'w'), ensure_ascii=False, indent=1); print(json.dumps(res, ensure_ascii=False, indent=1))

if __name__ == '__main__':
    a = sys.argv[1:]; model = os.path.join(ROOT, 'tools/yamato.json')
    if '--model' in a: i = a.index('--model'); model = a[i + 1]; a = a[:i] + a[i + 2:]
    main(a[0], a[1], model)
