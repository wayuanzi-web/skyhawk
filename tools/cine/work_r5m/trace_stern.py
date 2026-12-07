"""艦艉飛機甲板：由 Alexpl 1945 平面線圖（CC BY-SA 3.0）描出搬運軌道（黑色雙線）、紅褐色長條、轉車台（圓），轉成船座標。
用法：python3 trace_stern.py [out.json] [debug.png]
對位同 tools/cine/ortho.py（線圖長度＝公開全長 263 m、艏艉中點對齊；17.829 px/m，中線 py 394.5）。"""
import sys, json, math
import numpy as np, cv2
SRC = '/home/claude/sk_s0/refs/drawings/yamato_1945_plan_alexpl.png'
S, CX, CY = 17.8289, 2344.5, 394.5
im = cv2.imread(SRC); H, W = im.shape[:2]
z2px = lambda z: CX - z * S; x2py = lambda x: CY + x * S
px2z = lambda px: float((CX - px) / S); py2x = lambda py: float((py - CY) / S)
Z0, Z1, XM = 64.0, 113.0, 13.5
c0, c1 = int(z2px(Z1)), int(z2px(Z0)); r0, r1 = int(x2py(-XM)), int(x2py(XM))
roi = im[r0:r1, c0:c1].astype(int)
b, g, r = roi[..., 0], roi[..., 1], roi[..., 2]
gray = (b + g + r) / 3
# 紅褐色長條
red = ((r - g) > 35) & ((r - b) > 40) & (r > 110)
red = cv2.morphologyEx(red.astype(np.uint8) * 255, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
cs, _ = cv2.findContours(red, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
strips = []
for c in cs:
    if cv2.contourArea(c) < 300: continue
    rect = cv2.minAreaRect(c); box = cv2.boxPoints(rect)
    strips.append([[round(px2z(p[0] + c0), 2), round(py2x(p[1] + r0), 2)] for p in box])
# 黑色軌道（細線）：灰度 < 70、且不是大塊深色
dark = (gray < 72).astype(np.uint8) * 255
big = cv2.morphologyEx(dark, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))   # 大塊深色（陰影、機砲座細部）
thin = cv2.subtract(dark, cv2.dilate(big, np.ones((5, 5), np.uint8)))
ls = cv2.HoughLinesP(thin, 1, np.pi / 720, threshold=60, minLineLength=int(3.0 * S), maxLineGap=6)
segs = []
for l in (ls.reshape(-1, 4) if ls is not None else []):
    x1, y1, x2, y2 = [int(v) for v in l]
    segs.append([round(px2z(x1 + c0), 2), round(py2x(y1 + r0), 2), round(px2z(x2 + c0), 2), round(py2x(y2 + r0), 2)])
# 轉車台：圓（HoughCircles，半徑 1.0–1.5 m）
gb = cv2.GaussianBlur(cv2.cvtColor(im[r0:r1, c0:c1], cv2.COLOR_BGR2GRAY), (5, 5), 1.2)
cir = cv2.HoughCircles(gb, cv2.HOUGH_GRADIENT, dp=1, minDist=int(3 * S), param1=80, param2=22, minRadius=int(1.0 * S), maxRadius=int(1.6 * S))
tts = [[round(px2z(c[0] + c0), 2), round(py2x(c[1] + r0), 2), round(float(c[2]) / S, 2)] for c in (cir[0] if cir is not None else [])]
out = {"src": "Alexpl Yamato1945.png plan (CC BY-SA 3.0)", "strips": strips, "segs": segs, "circles": tts}
json.dump(out, open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/stern_trace.json', 'w'), indent=0)
print(len(strips), 'strips', len(segs), 'segs', len(tts), 'circles')
if len(sys.argv) > 2:
    dbg = im[r0:r1, c0:c1].copy()
    for z0, x0, z1, x1 in segs: cv2.line(dbg, (int(z2px(z0) - c0), int(x2py(x0) - r0)), (int(z2px(z1) - c0), int(x2py(x1) - r0)), (0, 255, 0), 1)
    for st in strips: cv2.polylines(dbg, [np.array([[int(z2px(z) - c0), int(x2py(x) - r0)] for z, x in st])], True, (255, 0, 255), 1)
    for z, x, rr in tts: cv2.circle(dbg, (int(z2px(z) - c0), int(x2py(x) - r0)), int(rr * S), (0, 0, 255), 1)
    cv2.imwrite(sys.argv[2], cv2.resize(dbg, None, fx=2, fy=2))
# ---- 整理：去掉砲管／砲塔／彈射器／甲板緣的誤抓，共線段合併（角度 1°、法向 0.12 m 內），只留 ≥4 m 的軌道線 ----
def keep(z0, x0, z1, x1):
    zm, xm = (z0 + z1) / 2, (x0 + x1) / 2
    if zm < 76 and abs(xm) < 9: return False             # 3 番砲塔砲管與砲塔
    if max(z0, z1) > 106 and min(abs(x0), abs(x1)) > 9: return False   # 彈射器邊
    if abs(x0 - x1) < 0.05 and abs(z0 - z1) > 3 and abs(xm) > 12.5: return False
    return True
cl = []
for sgm in segs:
    if not keep(*sgm): continue
    z0, x0, z1, x1 = sgm; th = math.atan2(x1 - x0, z1 - z0) % math.pi; rho = -math.sin(th) * z0 + math.cos(th) * x0
    for c in cl:
        if abs(c['th'] - th) < math.radians(1.0) and abs(c['rho'] - rho) < 0.12: c['s'].append(sgm); break
    else: cl.append({'th': th, 'rho': rho, 's': [sgm]})
rails = []
for c in cl:
    th = c['th']; d = (math.cos(th), math.sin(th)); ts = []
    for z0, x0, z1, x1 in c['s']: ts += [z0 * d[0] + x0 * d[1], z1 * d[0] + x1 * d[1]]
    t0, t1 = min(ts), max(ts)
    if t1 - t0 < 4.0: continue
    n = (-d[1], d[0]); rho = sum(-math.sin(th) * s[0] + math.cos(th) * s[1] for s in c['s']) / len(c['s'])
    rails.append([round(t0 * d[0] + rho * n[0], 2), round(t0 * d[1] + rho * n[1], 2), round(t1 * d[0] + rho * n[0], 2), round(t1 * d[1] + rho * n[1], 2)])
tt = [c for c in tts if 1.0 <= c[2] <= 1.45 and c[0] > 80]
out.update(rails=rails, turntables=tt)
json.dump(out, open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/stern_trace.json', 'w'), indent=0)
print(len(rails), 'rails', tt)
for r_ in rails: print(r_)
for st in strips: print('strip', st)
