# B1 艦橋玻璃窗：取代 build_ship.py 原本「塔身稜柱＋一圈外凸玻璃帶」。由 build_ship.py exec（共用命名空間：mb、T、tbody、tring、prism、box、cyl、revolve、slab、crew、CINE、P）。
# 做法：塔身在每條窗帶處切開，外牆往內折成「窗台→室內牆→地板→核心牆→天花板→室內牆→窗楣」的一圈淺房間（近景深 D＝2.2–2.4 m；遊戲只內凹 0.1 m）。
# 窗帶依 tower.glaze（tools/yamato.json）：每條 [id, 窗台 ys, 窗頂 yt, 地板 yf, 天花板 yc, 房深 D, 牆厚 t, 形式 strip|spaced|slit, 開窗的環段, 側面開窗的 z 上限, 窗格寬, 遊戲是否做]
# 環段編號（oct_ring 順序）：0 右前斜、1 右舷、2 右後斜、3 後、4 左後斜、5 左舷、6 左前斜、7 正面。
GZ = T["glaze"]
WIN_M = "glassW" if CINE else "glass"
def tring_in(y, d):
    w, zf, za = tbody(y); return tring(w - 2 * d, zf + d, za - d, max(0.05, 0.3 * w - 0.4142 * d))
def _segp(ring, k, s):
    a, b = ring[k], ring[(k + 1) % len(ring)]; return (a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s)
def wpt(y, d, k, s):
    x, z = _segp(tring_in(y, d), k, s); return (x, y, z)
def _ang(k, y):
    r = tring_in(y, 0); a, b = r[k], r[(k + 1) % 8]; return math.atan2(b[0] - a[0], b[1] - a[1]), math.hypot(b[0] - a[0], b[1] - a[1])
def _quad(pa, pb, pc, pd, m): mb.f([mb.v(*pa), mb.v(*pb), mb.v(*pc), mb.v(*pd)], m)
bands = [b for b in GZ if CINE or b[11]]
# 1 塔身外牆：窗帶之間分段（最下段封底、最上段封頂）
knots = [(y, tring(w, zf, za)) for y, w, zf, za in T["body"]]
ycuts = sorted((b[1], b[2]) for b in bands)
edges = [T["body"][0][0]] + [v for c in ycuts for v in c] + [T["body"][-1][0]]
for i in range(0, len(edges), 2):
    a, b_ = edges[i], edges[i + 1]
    rr = [(a, tring_in(a, 0) if a != T["body"][0][0] else knots[0][1])] + [kn for kn in knots if a < kn[0] < b_] + [(b_, tring_in(b_, 0) if b_ != T["body"][-1][0] else knots[-1][1])]
    prism(mb, (0, 0, 0), rr, "steel", 0, i == 0, i == len(edges) - 2)
# 2 每條窗帶：凹槽（近景是房間）＋窗格
GLZ_INFO = {}
for b in bands:
    bid, ys, yt, yf, yc, D, t, form, segs, zmax, cellw, _g = b[:12]
    if not CINE: t = D = 0.1; yf, yc = ys, yt
    prof = [(ys, 0, None), (ys, t, "steel"), (yf, t, "winIn"), (yf, D, "winFl"), (yc, D, "winIn"), (yc, t, "winCe"), (yt, t, "winIn"), (yt, 0, "winIn" if False else "steel")] if CINE else [(ys, 0, None), (ys, t, "steel")]
    for (y0, d0, _), (y1, d1, m) in zip(prof, prof[1:]):
        prism(mb, (0, 0, 0), [(y0, tring_in(y0, d0)), (y1, tring_in(y1, d1))], m, 0, False, False)
    if not CINE: prism(mb, (0, 0, 0), [(yt, tring_in(yt, t)), (yt, tring_in(yt, 0))], "steel", 0, False, False)
    ym = (ys + yt) / 2; hh = yt - ys; mullions = set(); nwin = 0
    for k in range(8):
        ang, Lk = _ang(k, ym); n = max(1, int(round(Lk / cellw)))
        for i in range(n):
            s0, s1 = i / n, (i + 1) / n; cx, cz = _segp(tring_in(ym, 0), k, (s0 + s1) / 2)
            on = k in segs or (zmax is not None and k in (1, 5) and cz < zmax)
            if form == "spaced" and on:
                ww = 0.55 / Lk; sa, sb = (s0 + s1) / 2 - ww / 2, (s0 + s1) / 2 + ww / 2
                for u0, u1 in ((s0, sa), (sb, s1)): _quad(wpt(ys, 0, k, u0), wpt(ys, 0, k, u1), wpt(yt, 0, k, u1), wpt(yt, 0, k, u0), "steel")
            else: sa, sb = s0, s1
            if not on:
                _quad(wpt(ys, 0, k, s0), wpt(ys, 0, k, s1), wpt(yt, 0, k, s1), wpt(yt, 0, k, s0), "steel"); continue
            nwin += 1
            if form == "slit" and CINE: continue   # 司令塔觀測縫：沒有玻璃（開放縫，裝甲蓋板見下）
            dg = 0.06 if CINE else t
            _quad(wpt(ys, dg, k, sa), wpt(ys, dg, k, sb), wpt(yt, dg, k, sb), wpt(yt, dg, k, sa), WIN_M)
            for s_ in (sa, sb):
                key = (k, round(s_, 4))
                if key in mullions: continue
                mullions.add(key)
                if CINE or (_g == 2 and form == "strip"):   # 窗櫺：只做看得到的 3 面（正面＋兩側；上下貼窗台／窗楣、背面貼玻璃）
                    mw = 0.035 if CINE else 0.04; mm_ = "winFr" if "winFr" in P["colors"] else ("steel2" if CINE else "dark")   # 審核輪：淺色窗框（遊戲 0.03→0.04 m）
                    A_ = [wpt(yy, dd, k, s_ + sg_ * mw / Lk) for yy in (ys, yt) for dd in (0, t) for sg_ in (-1, 1)]   # 索引：(y,d,±) → i = yi*4 + di*2 + si
                    q_ = lambda i0, i1, i2, i3: _quad(A_[i0], A_[i1], A_[i2], A_[i3], mm_)
                    q_(0, 1, 5, 4); q_(0, 2, 6, 4); q_(1, 3, 7, 5)
                elif not CINE:   # 遊戲：窗側邊（窗與實牆交界、窗與窗之間）只補一片側壁
                    _quad(wpt(ys, 0, k, s_), wpt(ys, t, k, s_), wpt(yt, t, k, s_), wpt(yt, 0, k, s_), "steel")
    GLZ_INFO[bid] = {"ys": ys, "yt": yt, "yf": yf, "yc": yc, "D": D, "t": t, "windows": nwin}
    if CINE and b[0] in ("fb", "b2", "ops"):   # 窗楣外遮陽簷（往外下斜）＋三角托架＋窗台下雨水溝（沿用階段 3）
        w, zf, za = tbody(ym); g2 = tring(w + 0.02, zf - 0.01, za + 0.01)
        for k, ((xa_, za_), (xb_, zb_)) in enumerate(zip(g2, g2[1:] + g2[:1])):
            if not (k in segs or (zmax is not None and k in (1, 5))): continue
            Le = math.hypot(xb_ - xa_, zb_ - za_); ang = math.atan2(xb_ - xa_, zb_ - za_); cm_ = ((xa_ + xb_) / 2, 0, (za_ + zb_) / 2)
            ex, ez = (xb_ - xa_) / max(Le, 1e-6), (zb_ - za_) / max(Le, 1e-6); nx, nz = ez, -ex
            if nx * cm_[0] + nz * (cm_[2] - (zf + za) / 2) < 0: nx, nz = -nx, -nz
            dv = 0.55 if bid == "fb" else 0.42; y_ = yt + 0.1
            slab(mb, [(xa_, y_, za_), (xb_, y_, zb_), (xb_ + nx * dv, y_ - 0.16, zb_ + nz * dv), (xa_ + nx * dv, y_ - 0.16, za_ + nz * dv)], 0.035, "steel")
            for i in range(1, max(2, int(Le / 1.6))):
                tt = i / max(2, int(Le / 1.6)); px_, pz_ = xa_ + (xb_ - xa_) * tt, za_ + (zb_ - za_) * tt
                cyl(mb, (px_, y_ - 0.3, pz_), (px_ + nx * dv * 0.8, y_ - 0.12, pz_ + nz * dv * 0.8), 0.02, "steel", 3, False)
            box(mb, (cm_[0] + nx * 0.06, ys - 0.04, cm_[2] + nz * 0.06), (0.1, 0.06, Le), "steel", ang)
    if CINE and form == "slit":   # 司令塔觀測縫：上方裝甲眉板（外伸 0.25 m）
        w, zf, za = tbody(ym); g2 = tring(w + 0.02, zf - 0.01, za + 0.01)
        for k, ((xa_, za_), (xb_, zb_)) in enumerate(zip(g2, g2[1:] + g2[:1])):
            if not (k in segs or k in (1, 5)): continue
            Le = math.hypot(xb_ - xa_, zb_ - za_); ang = math.atan2(xb_ - xa_, zb_ - za_); cm_ = ((xa_ + xb_) / 2, 0, (za_ + zb_) / 2)
            ex, ez = (xb_ - xa_) / max(Le, 1e-6), (zb_ - za_) / max(Le, 1e-6); nx, nz = ez, -ex
            if nx * cm_[0] + nz * (cm_[2] - (zf + za) / 2) < 0: nx, nz = -nx, -nz
            if k in (1, 5): continue
            slab(mb, [(xa_, yt + 0.06, za_), (xb_, yt + 0.06, zb_), (xb_ + nx * 0.25, yt + 0.02, zb_ + nz * 0.25), (xa_ + nx * 0.25, yt + 0.02, za_ + nz * 0.25)], 0.06, "steel")

# 3 近景室內（低多邊形）：羅針儀、速力通信器、傳聲管、雙眼望遠鏡台、艦長席、海圖台、舵角指示器、電話箱、人員剪影、天花板燈（glassLamp）
if CINE:
    mb.bm.faces.ensure_lookup_table(); NF0_ = len(mb.bm.faces)   # 室內道具與人員的面：最後統一乘暗（室內只靠窗光，比甲板上暗）
    def binnacle(c):
        x, y, z = c; cyl(mb, (x, y, z), (x, y + 0.95, z), 0.19, "brassW", 5, True, 0.15)
        revolve(mb, [(0, 0.27), (0.2, 0.25), (0.34, 0.04)], (x, y + 0.95, z), (0, 1, 0), "brassW", 5)
        for s_ in (-1, 1): box(mb, (x + s_ * 0.36, y + 1.05, z), (0.16, 0.16, 0.16), "dark")   # 補正球
    def telegraph(c, face=-1):
        x, y, z = c; box(mb, (x, y + 0.45, z), (0.12, 0.9, 0.12), "steel2")
        cyl(mb, (x, y + 1.08, z - face * 0.05), (x, y + 1.08, z + face * 0.06), 0.23, "brassW", 5)
        cyl(mb, (x, y + 1.08, z + face * 0.06), (x, y + 1.08, z + face * 0.065), 0.19, "dialW", 5)
        box(mb, (x + 0.12, y + 1.25, z + face * 0.08), (0.04, 0.22, 0.04), "dark")
    def vtube(c, dz=1):
        x, y, z = c; cyl(mb, (x, y, z), (x, y + 1.32, z), 0.045, "brassW", 4, False)
        revolve(mb, [(0, 0.05), (0.16, 0.11)], (x, y + 1.32, z), (0, 0.4, dz), "brassW", 5, False)
    def pbino(c, rot=0.0):
        x, y, z = c; cyl(mb, (x, y, z), (x, y + 1.2, z), 0.07, "dark", 4, False)
        for s_ in (-0.08, 0.08): cyl(mb, xf((s_, 1.32, 0.25), (x, y, z), rot), xf((s_, 1.32, -0.3), (x, y, z), rot), 0.065, "dark", 5)
        box(mb, xf((0, 1.25, 0), (x, y, z), rot), (0.3, 0.14, 0.2), "dark", rot)
    def chair(c, rot=0.0):
        x, y, z = c; cyl(mb, (x, y, z), (x, y + 0.55, z), 0.05, "steel2", 4, False)
        box(mb, xf((0, 0.58, 0), (x, y, z), rot), (0.48, 0.07, 0.46), "chartW", rot); box(mb, xf((0, 0.88, 0.22), (x, y, z), rot), (0.48, 0.55, 0.06), "chartW", rot)
    def ctable(c, sx, sz, rot=0.0):
        x, y, z = c; box(mb, xf((0, 0.92, 0), (x, y, z), rot), (sx, 0.06, sz), "chartW", rot)
        box(mb, xf((0, 0.46, 0), (x, y, z), rot), (sx - 0.1, 0.86, sz - 0.1), "steel2", rot)
        box(mb, xf((0.05, 0.955, -0.05), (x, y, z), rot), (sx * 0.7, 0.01, sz * 0.6), "dialW", rot)   # 海圖
    def helm(c):
        x, y, z = c; box(mb, (x, y + 0.5, z + 0.12), (0.34, 1.0, 0.3), "steel2")
        cyl(mb, (x, y + 1.05, z + 0.0), (x, y + 1.05, z - 0.16), 0.07, "brassW", 5)
        R = 0.46; pts = [(x + R * math.cos(2 * math.pi * k / 12), y + 1.05 + R * math.sin(2 * math.pi * k / 12), z - 0.12) for k in range(12)]
        for k in range(12): cyl(mb, pts[k], pts[(k + 1) % 12], 0.03, "chartW", 4, False)
        for k in range(8):
            a_ = 2 * math.pi * k / 8; cyl(mb, (x, y + 1.05, z - 0.12), (x + (R + 0.14) * math.cos(a_), y + 1.05 + (R + 0.14) * math.sin(a_), z - 0.12), 0.022, "chartW", 4, False)
    def dialbox(c, nz):
        x, y, z = c; box(mb, (x, y, z), (0.5, 0.5, 0.12), "dark"); cyl(mb, (x, y, z + nz * 0.06), (x, y, z + nz * 0.07), 0.19, "dialW", 5)
    def lamp(c):
        x, y, z = c; box(mb, (x, y - 0.05, z), (0.28, 0.08, 0.28), "glassLamp")
    def room(bid):
        g = GLZ_INFO[bid]; y = g["yf"]; w, zf, za = tbody(g["ys"]); return y, w, zf, za, g
    # 第一艦橋（羅針艦橋）
    y, w, zf, za, g = room("fb"); zF = zf + 0.12
    binnacle((0, y, zF + 0.95))
    for sx in (-0.85, 0.85): telegraph((sx, y, zF + 1.25))
    for i in range(5): vtube((-1.0 + i * 0.5, y, zF + 0.2), 1)
    for sx in (-1, 1): pbino((sx * 1.85, y, zF + 0.95), 0.0)
    chair((2.2, y, zF + 1.7), 0.0)
    ctable((-2.45, y, zF + 3.9), 0.9, 1.5)
    for sx in (-0.33, 0.33): dialbox((sx, y + 1.62, zf + g["D"] - 0.06), -1)   # 舵角指示器・時計（核心牆正面）
    crew(mb, (-1.85, y, zF + 1.35), 0.0, 2); crew(mb, (0.3, y, zF + 1.55), 0.15, 0); crew(mb, (1.85, y, zF + 1.35), 0.0, 2)
    crew(mb, (-2.45, y, zF + 2.85), math.pi, 0)
    for p_ in ((0, zF + 0.8), (-2.3, zF + 0.9), (2.3, zF + 0.9), (-2.35, zF + 3.9), (2.35, zF + 3.9)): lamp((p_[0], g["yc"], p_[1]))
    # 第二艦橋（夜戰艦橋）
    y, w, zf, za, g = room("b2"); zF = zf + 0.12
    binnacle((0, y, zF + 1.0)); telegraph((0.9, y, zF + 1.2))
    for i in range(3): vtube((-0.5 + i * 0.5, y, zF + 0.2), 1)
    for sx in (-1, 1): pbino((sx * 2.2, y, zF + 0.9), 0.0)
    crew(mb, (-2.2, y, zF + 1.3), 0.0, 2)
    for p_ in ((0, zF + 0.9), (-2.6, zF + 1.2), (2.6, zF + 1.2)): lamp((p_[0], g["yc"], p_[1]))
    # 作戰室（海圖台 2、人員）
    y, w, zf, za, g = room("ops"); xs_ = w / 2 - 1.15
    for sx in (-1, 1): ctable((sx * xs_, y, 1.6), 0.95, 1.8)
    ctable((0, y, zf + 0.95), 1.6, 0.9); crew(mb, (0.5, y, zf + 1.75), math.pi, 0)
    for p_ in ((0, zf + 1.0), (-xs_, 1.6), (xs_, 1.6), (-xs_, 5.0), (xs_, 5.0)): lamp((p_[0], g["yc"], p_[1]))
    # 司令塔（操舵室：舵輪、羅針儀、操舵員；ja.wikipedia〈大和型戦艦〉：司令塔＝操舵室・防禦指揮所・主砲司令塔射擊所）
    y, w, zf, za, g = room("ct"); zF = zf + g["t"]
    helm((0, y, zF + 0.75)); binnacle((1.1, y, zF + 0.55)); lamp((0, g["yc"], zF + 0.7))   # 觀測縫只有 0.2 m 高：只放舵輪、羅針儀、一盞燈（不放人員）
    mb.bm.faces.ensure_lookup_table()
    for f_ in list(mb.bm.faces)[NF0_:]:
        if mb.ml[f_.material_index] == "vc": mb.tint(f_, T.get("glazeShade", 0.55))
print("GLAZE " + json.dumps(GLZ_INFO))
