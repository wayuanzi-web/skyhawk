"""艦首水平截面（x 對 z，各高度 y）：看 FP 前後與艏柱圓角是否有折點。python3 hsec.py out.png [variant...]"""
import sys, math, json, os
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
FP_ = fm.FontProperties(fname='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc')
P = json.load(open('/home/claude/sk_r5m/tools/yamato.json')); H = P['hull']; ST = H['stations']
src = open('/home/claude/sk_r5m/tools/cine/work_r5m/hullproto.py').read()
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
ZS = [s[0] for s in ST]; FD, FW, FY, FK, FF, FN = [pchip(ZS, [s[i] for s in ST]) for i in range(1, 7)]
STEM_P = 1.0 + 0.9 * (1.0 - 0.06); NA_ = 20
exec(open('/home/claude/sk_r5m/tools/cine/work_r5m/stemform.py').read())
def mk(var):
    def hb(z, y):
        D, W, Yd, K, F, n = FD(z), FW(z), FY(z), FK(z), FF(z), FN(z)
        if y > Yd + 1e-6: return float('nan') if var == 'old' else D
        if y >= 0 and K > 0:
            if y < K: return float('nan') if var == 'old' else 0.0
            return hb_stem_old(D, Yd, K, y) if var == 'old' else hb_stem3(D, Yd, K, y, z)
        if y >= 0:
            if var != 'old': return hb_aft3(D, W, Yd, K, y, z)
            t = min(1.0, y / max(Yd, 0.1)); p = 1.0 + 0.9 * max(0.0, (D - W) / max(D, 0.5) - 0.06); return W + (D - W) * t ** p
        return float('nan')
    if var == 'old': return hb
    return lambda z, y: (float('nan') if (y > FY(z) or (FK(z) > 0 and y < FK(z))) else hb_sm(hb, z, y))
_src = open('/home/claude/sk_r5m/tools/build_ship.py').read(); _a = _src.index('H = P["hull"]; ST = H["stations"]'); _b = _src.index('# 舷窗列（相對舷側甲板高 dy')
_gb = {'P': P, 'math': math, 'zl': [-124.9, -124.55]}; exec(_src[_a:_b], _gb)
_mk0 = mk
def mk(var):
    if var != 'bs': return _mk0(var)
    def h(z, y):
        if y > _gb['FY'](z) + 1e-6 or (_gb['FK'](z) > 0 and y < _gb['FK'](z)): return float('nan')
        return _gb['hb'](z, y)
    return h
vs = sys.argv[2:] or ['old', 'new']
fig, axs = plt.subplots(1, len(vs), figsize=(8 * len(vs), 7), sharey=True)
zs = [-131.5 + 0.02 * i for i in range(int(16.5 / 0.02))]
for ax, v in zip(axs if len(vs) > 1 else [axs], vs):
    hb = mk(v)
    for y in [0.3, 1, 2, 3, 4, 5, 6, 7, 8, 8.8, 9.4, 10.0]:
        ax.plot(zs, [hb(z, y) for z in zs], label='y %.1f' % y)
    ax.axvline(-125.1, color='k', lw=0.5); ax.set_title({'old': '前（v0.43）：FP（細線）處斜率斷層＝正面看的倒 V 稜', 'bs': '後（本輪）：艏柱上段圓鈍、FP 前後平順'}.get(v, v), fontproperties=FP_); ax.grid(alpha=.3); ax.set_aspect('equal'); ax.set_xlim(-131.6, -115); ax.set_ylim(0, 8)
axs[0].legend(fontsize=7) if len(vs) > 1 else axs.legend()
fig.suptitle('大和艦首水平截面（各高度 y 的半寬 x 對 z；遊戲資料＝tools/yamato.json＋build_ship.py 截面公式，非照片）', fontproperties=FP_)
plt.tight_layout(); plt.savefig(sys.argv[1], dpi=80)
