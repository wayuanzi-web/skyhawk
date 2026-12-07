"""艦首截面前後對比圖（遊戲資料，非照片）：python3 sections.py out/compare/sections.png"""
import json, math, sys
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
fp = fm.FontProperties(fname='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc')
P = json.load(open('/home/claude/sk_r5m/tools/yamato.json')); ST = P['hull']['stations']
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
ZS = [s[0] for s in ST]; FD, FW, FY, FK = [pchip(ZS, [s[i] for s in ST]) for i in (1, 2, 3, 4)]
SP = 1.0 + 0.9 * 0.94
def old(z):
    D, W, Yd, K = FD(z), FW(z), FY(z), FK(z); p = 1.0 + 0.9 * max(0.0, (D - W) / max(D, 0.5) - 0.06)
    ys = [K + (Yd - K) * i / 40 for i in range(41)]; return [(0, K)] + [(W + (D - W) * (y / Yd) ** p, y) for y in ys]
def new(z):
    D, W, Yd, K = FD(z), FW(z), FY(z), FK(z); q = (min(K, .995 * Yd) / Yd) ** SP; Wv = -D * q / (1 - q)
    s = min(1.0, max(0.0, (K - 4.5) / 4.5)); rho = 0.5 * s * s * (3 - 2 * s); out = []
    for i in range(61):
        y = K + (Yd - K) * (i / 60) ** 1.3; r = max(0.0, Wv + (D - Wv) * (y / Yd) ** SP)
        if rho > 1e-3 and r > 0:
            g = lambda v: 2 * rho * math.sqrt((v / (2 * rho)) ** 2 + (v / (2 * rho)) * math.exp(-v / (2 * rho))); r = g(r) * D / g(D)
        out.append((r, y))
    return out
fig, ax = plt.subplots(1, 2, figsize=(14, 7.0), sharey=True)
zs = [-131.0, -130.6, -129.6, -128.5, -127.4, -126.5, -125.8, -125.3]
cm = plt.get_cmap('viridis')
for k, (fn, t) in enumerate(((old, '前（v0.42）：截面在艏柱高 K 處截斷 → 底部一條水平線'), (new, '後：由艏柱點平滑外飄到甲板緣（上段 U 形圓角）'))):
    a = ax[k]
    for i, z in enumerate(zs):
        pts = fn(z); c = cm(i / len(zs))
        a.plot([x for x, y in pts], [y for x, y in pts], color=c, lw=2, label='z %.1f' % z); a.plot([-x for x, y in pts], [y for x, y in pts], color=c, lw=2)
    a.axhline(0, color='#4a90c0', lw=1); a.set_aspect('equal'); a.set_xlim(-7, 7); a.set_ylim(-0.5, 11); a.grid(alpha=.3)
    a.set_title(t, fontproperties=fp, fontsize=12); a.set_xlabel('x（m，右舷＋）', fontproperties=fp)
ax[0].set_ylabel('y（m，0＝水線）', fontproperties=fp); ax[1].legend(loc='lower right', fontsize=8)
fig.suptitle('大和艦首 FP 前各站橫截面（正面看；資料＝tools/yamato.json 站位表＋build_ship.py 截面公式）', fontproperties=fp, fontsize=13)
fig.tight_layout(rect=(0, 0.03, 1, 0.97)); fig.savefig(sys.argv[1], dpi=110); print('→', sys.argv[1])
