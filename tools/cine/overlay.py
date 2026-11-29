#!/usr/bin/env python3
"""照片疊圖：手標 4–8 個「照片像素 ↔ 大和船座標 3D 點」→ 解相機（OpenCV solvePnP，掃描焦距估 FOV）→ 輸出 shots.js 可用的相機 JSON；
遊戲依此重拍後，產生左右並排與半透明疊圖。
用法：
  python3 tools/cine/overlay.py solve tools/cine/overlay_points_sukumo.json out/overlay       # → out/overlay/cam.json、reproj.png
  SHOTS=out/overlay/cam.json node test/cine/shots.js out/overlay                              # 遊戲用同一相機重拍（OV.png、OV_mask.png）
  python3 tools/cine/overlay.py compose tools/cine/overlay_points_sukumo.json out/overlay      # → side_by_side.png、blend.png、outline.png
點檔格式：{"photo": 路徑, "fov": 可選（固定垂直視角，度）, "horizon": 可選 [[x,y],[x,y]...] 地平線像素（遠景／側面照強烈建議：只靠船上的點，近乎共面，俯仰與滾轉會解錯）, "points": [{"name":..., "px":[x,y], "xyz":[x,y,z]}...]}
船座標：x 右舷、y 上（0＝水線）、z 往艦艉（艦艏 -z），公尺；可從 landmarks_ref.json 的 design 值或 tools/yamato.json 取。
"""
import sys, os, json
import numpy as np, cv2

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))

def load(pf):
    P = json.load(open(pf)); ph = P['photo'] if os.path.isabs(P['photo']) else os.path.join(ROOT, P['photo'])
    img = cv2.imread(ph); return P, ph, img

def solve_f(obj, img_pts, f, w, h):
    K = np.array([[f, 0, w / 2], [0, f, h / 2], [0, 0, 1]], float)
    ok, rv, tv = cv2.solvePnP(obj, img_pts, K, None, flags=cv2.SOLVEPNP_SQPNP if len(obj) >= 3 else cv2.SOLVEPNP_ITERATIVE)
    if not ok: return None
    rv, tv = cv2.solvePnPRefineLM(obj, img_pts, K, None, rv, tv)
    pr, _ = cv2.projectPoints(obj, rv, tv, K, None); e = np.linalg.norm(pr.reshape(-1, 2) - img_pts, axis=1)
    R, _ = cv2.Rodrigues(rv); C = (-R.T @ tv).ravel()
    if (R @ (obj.T) + tv)[2].min() <= 0: return None  # 點要在相機前方
    return {'f': f, 'K': K, 'rv': rv, 'tv': tv, 'R': R, 'C': C, 'rms': float(np.sqrt((e ** 2).mean())), 'err': e, 'proj': pr.reshape(-1, 2)}

def basis(psi, p, rho):
    fwd = np.array([np.cos(p) * np.sin(psi), np.sin(p), np.cos(p) * np.cos(psi)])
    r0 = np.cross(fwd, [0, 1.0, 0]); r0 /= np.linalg.norm(r0); d0 = np.cross(fwd, r0)
    right = np.cos(rho) * r0 + np.sin(rho) * d0; down = -np.sin(rho) * r0 + np.cos(rho) * d0
    return np.array([right, down, fwd])

def solve_horizon(obj, ip, hz, w, h, init, fix_f=None, wh=2.0):
    """有地平線時：參數 偏航ψ、俯仰p、滾轉ρ、相機位置 C、焦距 f；殘差＝點的重投影 + 地平線像素反投影後的垂直分量（理想地平線，不計地球曲率）"""
    from scipy.optimize import least_squares
    cx, cy = w / 2, h / 2
    hz = np.array(hz, float)
    def unpack(q):
        f = fix_f if fix_f else np.exp(q[6]); return q[0], q[1], q[2], q[3:6], f
    def res(q):
        psi, p, rho, C, f = unpack(q); R = basis(psi, p, rho); Xc = (R @ (obj - C).T)
        r = np.concatenate([(f * Xc[0] / Xc[2] + cx - ip[:, 0]), (f * Xc[1] / Xc[2] + cy - ip[:, 1])])
        d = R.T @ np.stack([(hz[:, 0] - cx) / f, (hz[:, 1] - cy) / f, np.ones(len(hz))]); d /= np.linalg.norm(d, axis=0)
        return np.concatenate([r, wh * f * d[1]])
    C0, f0, fwd0 = init
    rho0 = -np.arctan2(hz[-1, 1] - hz[0, 1], hz[-1, 0] - hz[0, 0])
    q0 = [np.arctan2(fwd0[0], fwd0[2]), 0.0, rho0, *C0, np.log(f0)]
    best = None
    for s in (1, -1):
        q = np.array(q0, float); q[2] = s * rho0
        r = least_squares(res, q, method='lm', max_nfev=20000)
        if best is None or r.cost < best.cost: best = r
    psi, p, rho, C, f = unpack(best.x); R = basis(psi, p, rho)
    Xc = R @ (obj - C).T; pr = np.stack([f * Xc[0] / Xc[2] + cx, f * Xc[1] / Xc[2] + cy], 1); e = np.linalg.norm(pr - ip, axis=1)
    return {'f': f, 'R': R, 'C': C, 'rms': float(np.sqrt((e ** 2).mean())), 'err': e, 'proj': pr, 'horizon_res_px': float(np.abs(res(best.x)[2 * len(obj):] / wh).max())}

def cmd_solve(pf, od):
    os.makedirs(od, exist_ok=True); P, ph, img = load(pf); h, w = img.shape[:2]
    obj = np.array([p['xyz'] for p in P['points']], float); ip = np.array([p['px'] for p in P['points']], float)
    if P.get('fov'):
        fs = [h / 2 / np.tan(np.radians(P['fov']) / 2)]
    else:
        fovs = np.geomspace(1.0, 60.0, 160); fs = h / 2 / np.tan(np.radians(fovs) / 2)
    best = None; curve = []
    for f in fs:
        r = solve_f(obj, ip, f, w, h)
        if r is None: continue
        curve.append((float(2 * np.degrees(np.arctan(h / 2 / f))), r['rms']))
        if best is None or r['rms'] < best['rms']: best = r
    if best is None: sys.exit('解不出相機')
    if P.get('horizon'):
        hb = solve_horizon(obj, ip, P['horizon'], w, h, (best['C'], best['f'], best['R'].T @ np.array([0, 0, 1.0])),
                           fix_f=(h / 2 / np.tan(np.radians(P['fov']) / 2)) if P.get('fov') else None)
        print(f"地平線約束：RMS {hb['rms']:.2f} px（純 PnP {best['rms']:.2f} px），地平線殘差最大 {hb['horizon_res_px']:.2f} px")
        best = hb; curve = []
    R, C = best['R'], best['C']; fwd = R.T @ np.array([0, 0, 1.0]); up = -(R.T @ np.array([0, 1.0, 0]))
    fov = 2 * np.degrees(np.arctan(h / 2 / best['f']))
    # FOV 判定度：RMS 在最小值 +0.5 px 以內的 FOV 範圍
    near = [c[0] for c in curve if c[1] <= best['rms'] + 0.5]
    hzinfo = {'horizon_used': bool(P.get('horizon'))}
    cam = {'comment': f'overlay.py solve {os.path.basename(pf)}：solvePnP，{len(obj)} 點，RMS {best["rms"]:.2f} px',
           'size': [w, h], 'seaT': 100, 'seed': 12345,
           'shots': [{'id': 'OV', 'name': 'photo match ' + os.path.basename(ph), 'p': C.round(3).tolist(), 'l': (C + fwd * 500).round(3).tolist(),
                      'up': up.round(5).tolist(), 'fov': round(float(fov), 4), 'lod': 'auto', 'size': [w, h]}],
           'landmarks3d': {'bow': [0, 10.6, -131.5], 'stern': [0, 7.0, 131.5]},
           'solve': {'rms_px': best['rms'], 'per_point_px': [round(float(e), 2) for e in best['err']], 'fov_v_deg': fov,
                     'fov_range_within_0.5px': [min(near), max(near)] if near else None, 'distance_m': float(np.linalg.norm(C)),
                     'cam_pos_ship': C.round(2).tolist(), 'elev_deg': float(np.degrees(np.arcsin(fwd[1]))), **hzinfo}}
    json.dump(cam, open(os.path.join(od, 'cam.json'), 'w'), ensure_ascii=False, indent=1)
    vis = img.copy()
    for p, q, e in zip(P['points'], best['proj'], best['err']):
        a = tuple(int(v) for v in p['px']); b = tuple(int(v) for v in q)
        cv2.circle(vis, a, 5, (0, 255, 0), 1); cv2.drawMarker(vis, b, (0, 0, 255), cv2.MARKER_CROSS, 10, 1); cv2.putText(vis, f"{p['name']} {e:.1f}", (a[0] + 6, a[1] - 6), cv2.FONT_HERSHEY_SIMPLEX, .4, (0, 200, 255), 1)
    cv2.imwrite(os.path.join(od, 'reproj.png'), vis)
    print(json.dumps(cam['solve'], ensure_ascii=False, indent=1)); print('→', os.path.join(od, 'cam.json'))

def cmd_compose(pf, od, rid='OV'):
    P, ph, img = load(pf); h, w = img.shape[:2]
    rn = cv2.imread(os.path.join(od, rid + '.png')); mk = cv2.imread(os.path.join(od, rid + '_mask.png'))
    rn = cv2.resize(rn, (w, h)); mk = cv2.resize(mk, (w, h), interpolation=cv2.INTER_NEAREST)
    gray = len(img.shape) == 2 or np.allclose(img[..., 0], img[..., 2], atol=6)
    rv = cv2.cvtColor(cv2.cvtColor(rn, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR) if gray else rn
    sbs = np.concatenate([img, rv], 1); cv2.putText(sbs, 'photo', (10, 24), cv2.FONT_HERSHEY_SIMPLEX, .7, (0, 0, 255), 2); cv2.putText(sbs, os.environ.get('OV_LABEL', 'game v0.36'), (w + 10, 24), cv2.FONT_HERSHEY_SIMPLEX, .7, (0, 0, 255), 2)
    cv2.imwrite(os.path.join(od, 'side_by_side.png'), sbs)
    cv2.imwrite(os.path.join(od, 'blend.png'), cv2.addWeighted(img, .5, rv, .5, 0))
    ship = mk[..., 2] > 127; ol = img.copy(); cnt, _ = cv2.findContours(ship.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(ol, cnt, -1, (0, 0, 255), 1); cv2.imwrite(os.path.join(od, 'outline.png'), ol)
    print('→', od, 'side_by_side.png blend.png outline.png（照片上畫遊戲船遮罩輪廓）')

if __name__ == '__main__':
    if len(sys.argv) < 4 or sys.argv[1] not in ('solve', 'compose'): sys.exit(__doc__)
    (cmd_solve if sys.argv[1] == 'solve' else cmd_compose)(sys.argv[2], sys.argv[3])
