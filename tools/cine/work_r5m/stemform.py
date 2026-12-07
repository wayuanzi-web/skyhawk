def hb_stem_old(D, Yd, K, y):
    q = (min(K, 0.995 * Yd) / Yd) ** STEM_P; Wv = -D * q / (1.0 - q)
    r = max(0.0, Wv + (D - Wv) * min(1.0, y / max(Yd, 0.1)) ** STEM_P)
    s = min(1.0, max(0.0, (K - 4.5) / 4.5)); rho = 0.5 * s * s * (3 - 2 * s)
    if rho > 1e-3 and r > 0.0:
        g = lambda v: 2 * rho * math.sqrt((v / (2 * rho)) ** 2 + (v / (2 * rho)) * math.exp(-v / (2 * rho)))
        r = g(r) * D / g(D)
    return r
RT = float(os.environ.get('RT', 1.4)); RE = float(os.environ.get('RE', 1.3)); DP = float(os.environ.get('DP', 0.0)); RY = float(os.environ.get('RY', 9.3))
RY0 = float(os.environ.get('RY0', 1.0))
def _rho(y):
    s = min(1.0, max(0.0, (y - RY0) / (RY - RY0))); return RT * (s * s * (3 - 2 * s)) ** RE
def _g(v, rho):
    if rho < 1e-3 or v <= 0: return max(v, 0.0)
    u = v / (2 * rho); return 2 * rho * math.sqrt(u * u + u * math.exp(-u))
ZF0, ZF1 = -125.1, float(os.environ.get('ZF1', -104.0))
def _pz(z):   # 外飄指數加成：FP 以前全量，往後到 ZF1 平滑歸零
    f = min(1.0, max(0.0, (ZF1 - z) / (ZF1 - ZF0))); return DP * f * f * (3 - 2 * f)
def hb_stem3(D, Yd, K, y, z):
    p = STEM_P + _pz(z)
    q = (min(K, 0.995 * Yd) / Yd) ** p; Wv = -D * q / (1.0 - q)
    r = max(0.0, Wv + (D - Wv) * min(1.0, y / max(Yd, 0.1)) ** p)
    rr = _rho(y); return _g(r, rr) * D / _g(D, rr)
def hb_aft3(D, W, Yd, K, y, z):
    t = min(1.0, y / max(Yd, 0.1)); p = 1.0 + 0.9 * max(0.0, (D - W) / max(D, 0.5) - 0.06) + _pz(z)
    r = W + (D - W) * t ** p
    if z > ZF1 + 6: return r
    f = min(1.0, max(0.0, (ZF1 + 6 - z) / 12.0)); f = f * f * (3 - 2 * f)
    rr = _rho(y); return r + f * (_g(r, rr) * D / _g(D, rr) - r)
def yset3(K, Yd):
    if K > 0: gm = 1.0 + 0.35 * min(1.0, K / 2.0); return [K] * 12 + [K + (Yd - K) * (i / NA_) ** gm for i in range(1, NA_ + 1)]
    ys = [K * (0.5 + 0.5 * math.cos(math.pi * i / 11)) for i in range(12)]
    return ys + [Yd * (i / NA_) for i in range(1, NA_ + 1)]
SG0 = float(os.environ.get('SG0', 0.9)); SL0 = float(os.environ.get('SL0', 1.6)); WFIX = float(os.environ.get('WFIX', 0.0))
GH = [(-2.0201828704560856, 0.019953242059045913), (-0.9585724646138185, 0.39361932315224116), (0.0, 0.9453087204829419), (0.9585724646138185, 0.39361932315224116), (2.0201828704560856, 0.019953242059045913)]
GHW = sum(w for _, w in GH)
def stem_zf(y):
    """艏柱在高度 y 的 z（FK 反解；y 高於艏端艏柱時回艏端）。"""
    if y >= FK(ZS[0]): return ZS[0]
    lo, hi = ZS[0], -110.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if FK(mid) > y: lo = mid
        else: hi = mid
    return (lo + hi) / 2
def hb_sm(base, z, y):
    """沿 z 方向的高斯平滑（艏柱處寬度 0 → 往後 SL0 m 漸增到 SG0）：消掉 FP 與水線寬資料的折點，艏柱位置不動。"""
    if z > -100.0 or y < 0: return base(z, y)
    zs = stem_zf(y); d = z - zs
    if d <= 0: return base(z, y)
    f = min(1.0, d / SL0); sg = SG0 * f * f * (3 - 2 * f) * min(1.0, (-100.0 - z) / 6.0)
    if sg < 1e-3: return base(z, y)
    acc = 0.0
    for u, w in GH:
        zk = max(zs, z + sg * u); yk = min(y, FY(zk)); acc += w * base(zk, yk)
    return acc / GHW
