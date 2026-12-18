"""艦船參數檔 → Blender（無介面）建模 → 貼圖 → .glb（LOD0–2）→ meshopt／webp 壓縮。比照 build_aircraft.py。

用法：python3 tools/build_ship.py tools/yamato.json assets/yamato.glb
座標：參數用遊戲座標（x 右舷、y 上、0＝水線、z 往艦艉，艦艏在 -z）；Blender 內是 (x, -z, y)，輸出 glTF 時 Y 朝上，回到遊戲座標。
節點：
  LOD0／hull        靜態艦體與上層結構（合併，數種材質）
  LOD0／T1…T3、S1、S2   砲塔旋轉樞紐（空節點，原點＝旋轉中心，繞 y 轉）→ 子節點 ＊m（砲塔殼）＋ ＊g0..2（砲管樞紐，繞 x 轉仰角）→ ＊g0m…
  AA25、HA127       機砲座／高角砲座原型（遊戲端用 InstancedMesh 依 LOD0 extras「mounts」擺放，可個別擊毀）
  LOD1、LOD2        遠距用的合併減面版（含機砲座）
LOD0 的 extras「layout」帶損傷分區要用的位置（JSON 字串）。
"""
import bpy, bmesh, json, math, sys, os, random, subprocess
import numpy as np
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
P = json.load(open(SRC))
HERE = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
B = lambda x, y, z: Vector((x, -z, y))
Gm = lambda v: (v.x, v.z, -v.y)
random.seed(11)
L, BEAM = P["dims"]["length"], P["dims"]["beam"]
Z0 = -L / 2

# ---------------- 材質 ----------------
TEXD = os.path.dirname(os.path.abspath(OUT))
srgb = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
CINE = os.environ.get("CINE") == "1"   # 近景（電影級）模式：輸出 CINE 根節點（同 LOD0 結構）＋高細機砲原型，不出 LOD1／LOD2
TILE = {"hull": 9.6, "deck": 5.76, "vc": 6.0, "deckS": (6.4, 2.4), "canvasB": 1.2}   # 近景平鋪貼圖對應的公尺數（deckS：沿 z 6.4 m × 沿 x 2.4 m＝一塊甲板鋼板）
SEGK = 1.75 if CINE else 1.0            # 近景：圓柱／旋轉體分段加密
mats = {}
CT = {}   # 近景貼圖路徑（tex_* 產生後填入）：hull/deck 的 col、各材質的 nrm（法線）、orm（G＝粗糙度、B＝金屬度）、vc 的 grime
def _img(nt, path, uvname=None, noncolor=False):
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path)
    if noncolor: t.image.colorspace_settings.name = "Non-Color"
    if uvname:
        u = nt.nodes.new("ShaderNodeUVMap"); u.uv_map = uvname; nt.links.new(u.outputs["UV"], t.inputs["Vector"])
    return t
def cine_maps(nt, b, key):
    """近景材質：法線（UV1 平鋪）、粗糙度／金屬度（UV1 平鋪）。"""
    if key + "_nrm" in CT:
        t = _img(nt, CT[key + "_nrm"], "UV1", True); nm = nt.nodes.new("ShaderNodeNormalMap"); nm.uv_map = "UV1"; nm.inputs["Strength"].default_value = 1.0
        nt.links.new(t.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    if key + "_orm" in CT:
        t = _img(nt, CT[key + "_orm"], "UV1", True); sp = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(t.outputs["Color"], sp.inputs["Color"]); nt.links.new(sp.outputs["Green"], b.inputs["Roughness"]); nt.links.new(sp.outputs["Blue"], b.inputs["Metallic"])
def mat(name):
    if name in mats: return mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    if name == "vc":
        if CINE and "vc_grime" in CT:   # 頂點色 × 平鋪髒污貼圖（three.js：map × vertexColors）
            t = _img(nt, CT["vc_grime"], "UV1"); nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
        else:
            a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"; nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
        b.inputs["Roughness"].default_value = 0.72; b.inputs["Metallic"].default_value = 0.15
        if CINE: cine_maps(nt, b, "vc")
    elif name == "deckS":   # 艦首：近景艦艏鋼甲板（防滑紋鋼板）＝頂點色（鋼灰×AO）× 平鋪色貼圖（UV1）＋防滑紋法線＋粗糙度
        t = _img(nt, CT["deckS_col"], "UV1"); nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
        b.inputs["Roughness"].default_value = 0.62; b.inputs["Metallic"].default_value = 0.0
        cine_maps(nt, b, "deckS")
    elif name == "canvasB":   # 砲衣帆布（1/10 模型：米黃帆布）＝頂點色（米黃×摺痕明暗）＋帆布紋法線＋粗糙度 0.9、金屬 0
        a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"; nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
        b.inputs["Roughness"].default_value = 0.9; b.inputs["Metallic"].default_value = 0.0
        cine_maps(nt, b, "canvasB")
    elif name == "glassW":   # B1 艦橋窗玻璃（近景）：深色、低粗糙、金屬 0、半透明（glTF alphaMode BLEND）；index_suggest.diff 再加菲涅耳、環境反射、省電畫質退化成不透明
        c = P["colors"]["glassW"]; b.inputs["Base Color"].default_value = (*[srgb(v) for v in c], 1)
        b.inputs["Roughness"].default_value = 0.05; b.inputs["Metallic"].default_value = 0.0; b.inputs["Alpha"].default_value = P["tower"].get("glassAlpha", 0.32)
        for k_, v_ in (("surface_render_method", 'BLENDED'), ("blend_method", 'BLEND')):
            try: setattr(m, k_, v_)
            except Exception: pass
    elif name == "glassLamp":   # B1 室內燈（燈罩）：暖白自發光；index_suggest.diff 依光照預設調亮度（白天暗、黃昏亮、停電熄）
        c = P["colors"]["glassLamp"]; b.inputs["Base Color"].default_value = (*[srgb(v) for v in c], 1)
        b.inputs["Emission Color"].default_value = (1.0, 0.78, 0.48, 1); b.inputs["Emission Strength"].default_value = 1.0
        b.inputs["Roughness"].default_value = 0.4; b.inputs["Metallic"].default_value = 0.0
    elif name in ("hull", "deck"):
        tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = bpy.data.images.new(name, 8, 8)
        nt.links.new(tex.outputs["Color"], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = 0.85 if name == "deck" else 0.7
        b.inputs["Metallic"].default_value = 0.0 if name == "deck" else 0.15
        if CINE: cine_maps(nt, b, name)
    else:
        c = P["colors"][name]; b.inputs["Base Color"].default_value = (*[srgb(v) for v in c], 1)
        b.inputs["Roughness"].default_value = {"gold": 0.38, "glass": 0.06 if CINE else 0.15, "lens": 0.2, "canvas": 0.95}.get(name, 0.7)   # 艦首：gold＝紋章金箔（風化），粗糙 0.38
        b.inputs["Metallic"].default_value = {"gold": 1.0, "dark": 0.3, "steel": 0.15, "steel2": 0.15, "glass": 0.6 if CINE else 0.0}.get(name, 0.05)   # 金箔金屬 1（明暗與鏽污走頂點色）
    mats[name] = m; return m


# ---------------- 近景平鋪貼圖（法線、粗糙度、髒污；numpy 產生，不依賴幾何） ----------------
def _nrm_from_h(h, s):
    gy, gx = np.gradient(h)
    n = np.dstack((-gx * s, gy * s, np.ones_like(h))); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8))
def _orm(rough, metal):
    r = np.clip(rough, 0, 1); return Image.fromarray(np.dstack((np.full_like(r, 255), r * 255, np.full_like(r, metal * 255))).astype(np.uint8))
def _blur(a, r):
    from scipy.ndimage import gaussian_filter
    return gaussian_filter(a.astype(np.float32), r, mode="wrap")
def _noise(n, k, seed):
    rs = np.random.RandomState(seed); a = rs.rand(k, k).astype(np.float32)
    return np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC)).astype(np.float32) / 255.0
def _rivets(h, mask_rows, mask_cols, N, m_per_px, pitch=0.11, r=0.016, amp=0.5):
    """沿指定的列（橫線）與欄（縱線）打鉚釘（半球凸點）。"""
    rp = max(1, int(round(r / m_per_px))); st = max(2, int(round(pitch / m_per_px)))
    yy, xx = np.mgrid[-rp:rp + 1, -rp:rp + 1]; dome = np.clip(1 - (xx ** 2 + yy ** 2) / (rp * rp + 1e-6), 0, 1) ** 0.5 * amp
    def stamp(cy, cx):
        y0, x0 = cy - rp, cx - rp
        if y0 < 0 or x0 < 0 or y0 + dome.shape[0] > N or x0 + dome.shape[1] > N: return
        h[y0:y0 + dome.shape[0], x0:x0 + dome.shape[1]] = np.maximum(h[y0:y0 + dome.shape[0], x0:x0 + dome.shape[1]], dome)
    for row in mask_rows:
        for cx in range(st // 2, N, st): stamp(int(row), cx)
    for col in mask_cols:
        for cy in range(st // 2, N, st): stamp(cy, int(col))
def cine_tiles():
    N = 1024; out = {}
    # 艦體：9.6 m 見方；縱向對接縫每 2.4 m、橫向列板縫每 1.6 m（搭接：一側高一階）、縫兩側雙排鉚釘、板面微凹（瘦馬）
    mpp = TILE["hull"] / N; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    u = xx * mpp; v = (N - yy) * mpp
    h = np.zeros((N, N), np.float32)
    # 3：列板高 2.4 m（v）、板長 9.6 m、相鄰列板的對接縫錯開 4.8 m；肋骨間距 1.2 m 的板面微凹（瘦馬）；內外列板交錯段差；縫兩側雙排鉚釘（對接縫只在該列板內）
    #    （v0.40：板長 2.4、列板 1.6 m 的方格，近看像格子布）
    sk = np.floor(v / 2.4).astype(np.int32); fv = (v % 2.4) / 2.4; fu = (u % 1.2) / 1.2
    h -= 0.2 * np.sin(np.pi * fu) * np.sin(np.pi * fv)                         # 板面微凹（肋骨間）
    h += 0.14 * (sk % 2)                                                         # 內外列板段差
    h -= np.where((v % 2.4) < 1.5 * mpp, 0.3, 0.0)                               # 列板縫
    ub = (u - (sk % 2) * 4.8) % 9.6; h -= np.where((ub < 1.5 * mpp) | (ub > 9.6 - 1.5 * mpp), 0.25, 0.0)   # 對接縫（錯開）
    seamr = [int(N - k * 2.4 / mpp) for k in range(5)]
    _rivets(h, [r_ + d for r_ in seamr for d in (-6, 6)], [], N, mpp, amp=0.6)
    rp = max(1, int(round(0.016 / mpp))); st = max(2, int(round(0.11 / mpp))); yy_, xx_ = np.mgrid[-rp:rp + 1, -rp:rp + 1]; dome = np.clip(1 - (xx_ ** 2 + yy_ ** 2) / (rp * rp + 1e-6), 0, 1) ** 0.5 * 0.6
    for k in range(4):
        c0 = int(((k % 2) * 4.8) / mpp); rows_ = range(int(N - (k + 1) * 2.4 / mpp) + 8, int(N - k * 2.4 / mpp) - 8, st)
        for cc in (c0 - 6, c0 + 6):
            for cy_ in rows_:
                for cx_ in ((cc % N),):
                    if rp <= cx_ < N - rp - 1 and rp <= cy_ < N - rp - 1: h[cy_ - rp:cy_ + rp + 1, cx_ - rp:cx_ + rp + 1] = np.maximum(h[cy_ - rp:cy_ + rp + 1, cx_ - rp:cx_ + rp + 1], dome)
    h += 0.05 * _noise(N, 64, 1)
    out["hull_nrm"] = _nrm_from_h(_blur(h, 0.7), 2.2)
    out["hull_orm"] = _orm(0.62 + 0.16 * _noise(512, 24, 2) + 0.06 * np.where(_noise(512, 128, 3) > 0.6, 1, 0), 0.12)
    # 木甲板：5.76 m 見方；木條寬 0.36 m（16 條，對齊色貼圖），條間填縫凹槽、端接縫、木紋
    mpp = TILE["deck"] / N; xm = (N - yy) * mpp; zm = xx * mpp
    fx = ((xm + 20.0) % 0.36) / 0.36; pl = np.floor((xm + 20.0) / 0.36)
    h = np.zeros((N, N), np.float32)
    h -= np.where((fx < 0.035) | (fx > 0.965), 1.0, 0.0)
    off = (np.sin(pl * 12.9898) * 43758.5453) % 1.0 * 5.76
    h -= np.where(np.abs(((zm + off) % 5.76) - 0.02) < 0.02, 0.8, 0.0)
    grain = np.asarray(Image.fromarray((np.random.RandomState(4).rand(N // 32, N) * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC)).astype(np.float32) / 255.0
    h += 0.12 * grain + 0.08 * np.sin(pl * 3.1)[...]
    out["deck_nrm"] = _nrm_from_h(_blur(h, 0.7), 2.2)
    pr = (np.sin(np.floor(((N - np.mgrid[0:512, 0:512][0]) * (TILE["deck"] / 512) + 20.0) / 0.36) * 7.1) * 0.5 + 0.5)
    out["deck_orm"] = _orm(0.78 + 0.1 * pr + 0.06 * _noise(512, 32, 5), 0.0)
    # 上層結構鋼板：6 m 見方；2 m×1.5 m 焊接板（焊道凸起）、少量鉚釘列、輕微凹痕
    mpp = TILE["vc"] / N; u = xx * mpp; v = (N - yy) * mpp
    h = np.zeros((N, N), np.float32); fu, fv = (u % 2.0) / 2.0, (v % 1.5) / 1.5
    h -= 0.18 * np.sin(np.pi * fu) * np.sin(np.pi * fv)
    for c_ in [int(k * 2.0 / mpp) for k in range(3)]: h[:, max(0, c_ - 2):c_ + 2] += 0.35
    for r_ in [int(N - k * 1.5 / mpp) for k in range(4)]: h[max(0, r_ - 2):r_ + 2, :] += 0.35
    _rivets(h, [int(N - 0.75 / mpp)], [], N, mpp, pitch=0.12, amp=0.6)
    h += 0.06 * _noise(N, 48, 6)
    out["vc_nrm"] = _nrm_from_h(_blur(h, 0.7), 2.5)
    out["vc_orm"] = _orm(0.6 + 0.2 * _noise(512, 20, 7), 0.15)
    # 髒污（乘在頂點色上）——3：電影劇照比對後加重（v0.40 平均 241、標準差 4.5，看不出來）：乘法範圍 0.55–1.0（yamato.json grime.vcMin）。
    #   垂直流痕 240 條（長 0.4–3.3 m、寬 0.05–0.2 m，帶鏽的約 2 成）、底部 1 m 往下漸暗（甲板積水線）、低頻斑駁、鏽點 sRGB 118,66,35 約 2%。
    #   這張平鋪在 6 m 上；朝上的面（UV1 放大 6 倍）只剩柔和的大塊斑駁，不會出現直條。
    vmin = P.get("grime", {}).get("vcMin", 0.55); g = np.ones((N, N, 3), np.float32); rs = np.random.RandomState(8)
    Sx = np.zeros((N, N), np.float32); Rx = np.zeros((N, N), np.float32)
    for _ in range(240):
        x0 = rs.randint(0, N); y0 = rs.randint(0, N); ln = rs.randint(60, 560); w = rs.randint(2, 18); a = rs.uniform(0.1, 0.42)
        ys = np.arange(y0, y0 + ln) % N; t = (np.arange(ln) / ln); fall = (1 - t) ** 1.4 * (0.65 + 0.35 * np.sin(t * 11 + rs.rand() * 6) ** 2)
        prof = np.hanning(2 * w + 3)[1:-1]; xs = (np.arange(x0 - w, x0 + w + 1)) % N
        tgt = Rx if rs.rand() < 0.18 else Sx
        tgt[np.ix_(ys, xs)] = np.maximum(tgt[np.ix_(ys, xs)], a * fall[:, None] * prof[None, :])
    Sx, Rx = _blur(Sx, 1.5), _blur(Rx, 1.5)
    blot = _noise(N, 12, 9) * 0.6 + _noise(N, 40, 10) * 0.4
    base = 1.0 - (1 - vmin) * 0.35 * np.clip((blot - 0.35) / 0.65, 0, 1)                      # 斑駁（最多 −16%）
    base *= 1.0 - 0.12 * np.clip(1 - (N - np.arange(N)[:, None]) / (N / 6.0), 0, 1)           # 平鋪底部（每 6 m 一次，牆腳）略暗
    m_ = np.clip(base * (1 - Sx) * (1 - 0.5 * Rx), vmin, 1.0)
    rc = np.array([118, 66, 35], np.float32) / 255 / 0.47                                          # 鏽色（相對灰漆 0.47）
    rr = np.clip(Rx * 0.9, 0, 0.45)[..., None]
    g = m_[..., None] * ((1 - rr) + rr * rc[None, None, :])
    sp = (_noise(N, 256, 11) > 0.95) & (_noise(N, 64, 12) > 0.6)                                   # 鏽點
    g[sp] = g[sp] * 0.5 + 0.5 * rc * 0.75
    g = np.clip(g, vmin * 0.9, 1.0)
    out["vc_grime"] = Image.fromarray(np.clip(g * 255, 0, 255).astype(np.uint8))
    deckS_tiles(out); canvas_tiles(out)
    for k, im in out.items():
        pth = os.path.join(TEXD, "_yamato_c_%s.png" % k); im.save(pth); CT[k] = pth
def deckS_tiles(out):
    """艦首：近景艦艏鋼甲板（大和ミュージアム 1/10 模型與 1942 武藏照片：錨甲板是菱形防滑紋鋼板，不是木甲板）。
    一塊平鋪＝沿 z 6.4 m × 沿 x 2.4 m（Alexpl 平面圖的甲板鋼板縫：橫縫約每 6.3 m、縱縫約每 2.4 m）。
    法線：防滑紋＝每 32 mm 一個長 26 mm、寬 8 mm 的凸粒，±45° 交錯（菱形花紋鋼板）；板縫焊道；少量凹痕。
    色：灰漆磨耗（凸粒頂磨亮、凹處積污）、板塊色差 ±5%、鏽點；粗糙度：凸粒頂 0.45、凹處 0.75。"""
    Lz, Lx = TILE["deckS"]; NZ, NX = 2048, 768; mpp = Lz / NZ                      # 3.125 mm/px（兩向相同）
    yy, xx = np.mgrid[0:NX, 0:NZ].astype(np.float32); u = xx * mpp; v = (NX - yy) * mpp   # u 沿 z、v 沿 x（公尺）
    pt = 0.032; iu = np.floor(u / pt); iv = np.floor(v / pt); fu = (u / pt - iu) - 0.5; fv = (v / pt - iv) - 0.5
    sgn = np.where((iu + iv) % 2 == 0, 1.0, -1.0); c45 = 0.7071
    a_ = (fu + sgn * fv) * c45; b_ = (fu - sgn * fv) * c45                      # 旋轉 ±45°
    lug = np.clip(1 - ((a_ / 0.41) ** 2 + (b_ / 0.125) ** 2), 0, 1) ** 0.6     # 凸粒（長 26 mm、寬 8 mm）
    h = 0.55 * lug
    sz = (u % Lz); sx = (v % 1.2)                                               # 板縫：橫縫每 6.4 m（平鋪邊）、縱縫每 1.2 m（平鋪內再分一道）
    dz_ = np.minimum(sz, Lz - sz); dx_ = np.minimum(sx, 1.2 - sx)
    weld = np.clip(1 - np.minimum(dz_, dx_) / 0.009, 0, 1)
    h = np.where(np.minimum(dz_, dx_) < 0.02, 0.0, h) + 0.35 * weld              # 焊道兩側 2 cm 沒有凸粒
    rs = np.random.RandomState(21); dent = np.zeros_like(h)
    for _ in range(40):                                                          # 凹痕（錨鏈拖過、落物）
        cz, cx, r = rs.uniform(0, Lz), rs.uniform(0, Lx), rs.uniform(0.05, 0.25)
        dent += 0.25 * np.exp(-(((u - cz) ** 2 + (v - cx) ** 2) / (r * r)))
    h -= dent
    out["deckS_nrm"] = _nrm_from_h(_blur(h, 0.6), 3.0)
    # 色（乘在頂點色上，1.0＝原色）：凸粒頂磨亮、凹處積污、板塊色差、錨鏈走道（x 約 ±5）磨亮與鏽、鏽點
    pid = np.floor(u / Lz) + 7 * np.floor(v / 1.2); hsh = (np.sin(pid * 12.9898) * 43758.5453) % 1.0
    m = 0.92 + 0.05 * (hsh - 0.5) + 0.12 * (lug - 0.35)
    blot = np.asarray(Image.fromarray((rs.rand(12, 32) * 255).astype(np.uint8)).resize((NZ, NX), Image.BICUBIC)).astype(np.float32) / 255
    m *= 0.96 + 0.06 * blot
    col = np.dstack([m, m, m * 1.01])
    rc = np.array([118, 66, 35], np.float32) / 255 / 0.41
    sp = (rs.rand(NX, NZ) > 0.9993); sp = _blur(sp.astype(np.float32), 2.5) > 0.02
    col[sp] = col[sp] * 0.45 + 0.55 * rc * 0.8
    col = np.clip(col, 0.5, 1.15) / 1.15
    out["deckS_col"] = Image.fromarray((col * 255).astype(np.uint8)).resize((1024, 384), Image.LANCZOS)
    r_ = 0.74 - 0.28 * lug + 0.05 * blot
    out["deckS_orm"] = _orm(np.asarray(Image.fromarray((np.clip(r_, 0, 1) * 255).astype(np.uint8)).resize((1024, 384), Image.BILINEAR)).astype(np.float32) / 255, 0.0)
def canvas_tiles(out):
    """砲衣帆布平鋪（1.2 m 見方）：帆布織紋（約 4 mm 經緯）＋細皺褶（低頻斜向）＋少量污點；粗糙度 0.86–0.95。"""
    N = 1024; mpp = TILE["canvasB"] / N; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); u = xx * mpp; v = yy * mpp
    wv = 0.25 * (np.sin(2 * np.pi * u / 0.004) * np.sign(np.sin(2 * np.pi * v / 0.008)) + np.sin(2 * np.pi * v / 0.004) * np.sign(np.sin(2 * np.pi * u / 0.008)))
    cr = 0.0
    rs = np.random.RandomState(7)
    for k in range(9):   # 斜向細皺褶（可平鋪：整數週期）
        a_, b_ = rs.randint(1, 5), rs.randint(-4, 5); ph = rs.uniform(0, 6.28)
        cr = cr + (0.9 / (k + 1)) * np.sin(2 * np.pi * (a_ * u + b_ * v) / TILE["canvasB"] + ph) ** 3
    h = 0.35 * wv + 1.6 * cr + 0.6 * _blur(_noise(N, 24, 3), 2)
    out["canvasB_nrm"] = _nrm_from_h(h, 0.9)
    r_ = 0.9 + 0.04 * (_noise(N, 16, 5) - 0.5)
    out["canvasB_orm"] = _orm(np.asarray(Image.fromarray((np.clip(r_, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.BILINEAR)).astype(np.float32) / 255, 0.0)
if CINE: cine_tiles()

# ---------------- 幾何工具 ----------------
TEXM = ("hull", "deck", "gold", "glass") + (("deckS", "canvasB", "glassW", "glassLamp") if CINE else ())   # B1：遊戲版 glass 也獨立成材質（index 覆寫成深色反射玻璃；原本走 vc 頂點色＝粗糙 0.63、沒有反射）；近景加 glassW（艦橋窗玻璃，半透明）、glassLamp（室內燈，自發光）   # canvasB：近景砲衣帆布（粗糙 0.9、金屬 0；砲管網格的 vc 在 index.html 會被改成粗糙 0.45，帆布不能共用）   # 有貼圖或特殊金屬感的獨立材質；其餘顏色全部走頂點色（同一個材質＝一次繪製）
AUDIT = os.environ.get("AUDIT") == "1"   # 合理性稽核：每個面記下呼叫來源行號（src1＝最內層非幾何工具的呼叫行、src0＝模組層的行），tools/cine/audit_parts.py 依此列零件
_PRIM = {"f", "tint", "loft", "box", "prism", "blk", "cyl", "revolve", "slab", "horn", "pleat", "vladder", "mattress", "wdoor", "obox", "sweep", "ring", "poly_", "plate", "inner", "stamp"}
def _src():
    fr = sys._getframe(2); a1 = a0 = 0
    while fr is not None:
        if fr.f_code.co_filename.endswith(("build_ship.py", "wreck_build.py")):
            if not a1 and fr.f_code.co_name not in _PRIM: a1 = fr.f_lineno
            a0 = fr.f_lineno if fr.f_code.co_name == "<module>" else a0
        fr = fr.f_back
    return a1, a0
class MB:
    """一個網格的累積器：faces 帶材質名，最後一次建成 bmesh。非 TEXM 的顏色寫進頂點色層 col。"""
    def __init__(s):
        s.bm = bmesh.new(); s.ml = []; s.col = s.bm.loops.layers.float_color.new("Color")
        if AUDIT: s.s1 = s.bm.faces.layers.int.new("src1"); s.s0 = s.bm.faces.layers.int.new("src0")
    def mi(s, name):
        name = name if name in TEXM else "vc"
        if name not in s.ml: s.ml.append(name)
        return s.ml.index(name)
    def v(s, x, y, z): return s.bm.verts.new(B(x, y, z))
    def f(s, vs, m):
        try: fc = s.bm.faces.new(vs)
        except ValueError: return None
        fc.material_index = s.mi(m)
        if AUDIT: a1, a0 = _src(); fc[s.s1] = a1; fc[s.s0] = a0
        c = tuple(srgb(v) for v in P["colors"][m]) if (m not in TEXM or m in ("deckS", "canvasB")) else (1, 1, 1)
        for l in fc.loops: l[s.col] = (*c, 1)
        return fc
    def tint(s, fc, k):
        """艦首：把面上的頂點色乘上 k（單值或 RGB）——金箔紋章的凹處暗、鏽污。"""
        if fc is None: return
        k = (k, k, k) if isinstance(k, (int, float)) else k
        for l in fc.loops: c = l[s.col]; l[s.col] = (c[0] * k[0], c[1] * k[1], c[2] * k[2], 1)
def loft(mb, rings, m, cap0=True, cap1=True, closed=True):
    for a, b in zip(rings, rings[1:]):
        n = len(a)
        for k in range(n if closed else n - 1):
            mb.f((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]), m)
    if cap0: mb.f(rings[0][::-1], m)
    if cap1: mb.f(rings[-1], m)
def xf(p, c, rot):
    """局部 (x,y,z) 繞 y 轉 rot 後平移到 c。"""
    x, y, z = p; co, si = math.cos(rot), math.sin(rot)
    return (c[0] + x * co + z * si, c[1] + y, c[2] - x * si + z * co)
def box(mb, c, s, m, rot=0.0, rx=0.0):
    sx, sy, sz = s; vs = []
    for dz in (-1, 1):
        for dy in (-1, 1):
            for dx in (-1, 1):
                x, y, z = dx * sx / 2, dy * sy / 2, dz * sz / 2
                if rx: y, z = y * math.cos(rx) - z * math.sin(rx), y * math.sin(rx) + z * math.cos(rx)
                vs.append(mb.v(*xf((x, y, z), c, rot)))
    for q in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)):
        mb.f([vs[i] for i in q], m)
def oct_ring(w, d, ch):
    a, b = w / 2, d / 2; C = max(0.0, min(ch, a * 0.48, b * 0.48))
    return [(a - C, -b), (a, -b + C), (a, b - C), (a - C, b), (-a + C, b), (-a, b - C), (-a, -b + C), (-a + C, -b)]
def prism(mb, c, rings, m, rot=0.0, cap0=True, cap1=True):
    """rings = [(y, [(x,z)...]), ...]（局部座標，同點數），往上堆疊的稜柱。"""
    rr = [[mb.v(*xf((x, y, z), c, rot)) for x, z in pts] for y, pts in rings]
    loft(mb, rr, m, cap0, cap1)
def blk(mb, c, w, h, d, m, ch=0.0, tp=0.0, rot=0.0, cap0=True):
    r0 = oct_ring(w, d, ch); r1 = oct_ring(w - 2 * tp, d - 2 * tp, max(0, ch - tp))
    prism(mb, c, [(0, r0), (h, r1)], m, rot, cap0)
def cyl(mb, p0, p1, r, m, seg=10, cap=True, r1=None):
    seg = max(seg, int(round(seg * SEGK))) if seg >= 6 else seg
    p0, p1 = Vector(p0), Vector(p1); ax = (p1 - p0).normalized()
    u = ax.orthogonal().normalized(); v = ax.cross(u); r1 = r if r1 is None else r1
    rs = [[mb.v(*(p + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * rr)) for k in range(seg)] for p, rr in ((p0, r), (p1, r1))]
    loft(mb, rs, m, cap, cap)
def revolve(mb, prof, p0, d, m, seg=12, cap=True):
    """沿方向 d 的旋轉體。prof=[(沿軸距離, 半徑)]。"""
    seg = max(seg, int(round(seg * SEGK))) if seg >= 6 else seg
    p0, d = Vector(p0), Vector(d).normalized(); u = d.orthogonal().normalized(); v = d.cross(u)
    rs = [[mb.v(*(p0 + d * t + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * max(r, 0.003))) for k in range(seg)] for t, r in prof]
    loft(mb, rs, m, cap, cap)
# ---- 階段 3：近景零件用的小工具 ----
def slab(mb, pts, t, m):
    """四點平板（遊戲座標）沿面法線加厚 t：遮陽簷、遮板、蓋板。"""
    P_ = [Vector(p) for p in pts]; n = (P_[1] - P_[0]).cross(P_[3] - P_[0]).normalized() * t
    a = [mb.v(*p) for p in P_]; b = [mb.v(*(p + n)) for p in P_]
    mb.f(a[::-1], m); mb.f(b, m)
    for i in range(4): j = (i + 1) % 4; mb.f((a[i], a[j], b[j], b[i]), m)
def horn(mb, p0, d, wh0, wh1, Ln, m="steel2", mouth="dark"):
    """角錐形喇叭天線（22 號電探）：喉部 p0、軸向 d、喉部／口部 (寬, 高)、長 Ln；口部內凹深色。"""
    p0 = Vector(p0); d = Vector(d).normalized(); r_ = d.cross(Vector((0, 1, 0))).normalized(); u_ = r_.cross(d).normalized()
    def ring(c, w_, h_): return [mb.v(*(c + r_ * (sx * w_ / 2) + u_ * (sy * h_ / 2))) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    r0 = ring(p0, *wh0); r1 = ring(p0 + d * Ln, *wh1); r2 = ring(p0 + d * (Ln - 0.08), wh1[0] - 0.1, wh1[1] - 0.1)
    loft(mb, [r0, r1], m, True, False)
    for i in range(4): j = (i + 1) % 4; mb.f((r1[i], r1[j], r2[j], r2[i]), m)
    mb.f(r2, mouth)
def pleat(mb, prof, p0, d, m, seg=28, nf=9, amp=0.06):
    """有摺痕的帆布（砲衣）：旋轉體，半徑隨角度起伏（nf 道摺），起伏量隨 prof 的第三欄（0–1）。"""
    p0, d = Vector(p0), Vector(d).normalized(); u = d.orthogonal().normalized(); v = d.cross(u)
    rs = []
    for t, r, a_ in prof:
        rs.append([mb.v(*(p0 + d * t + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * r * (1 + amp * a_ * (math.sin(nf * 2 * math.pi * k / seg + 1.7 * t) * 0.8 + 0.2 * math.sin(23 * k / seg))))) for k in range(seg)])
    loft(mb, rs, m, True, True)
def vladder(mb, p0, p1, out, wdt=0.45, step=0.3, m="dark", off=0.18):
    """直梯（貼牆）：p0→p1、out＝離牆方向；兩支扶手、踏棍、上中下三組固定腳。"""
    p0, p1, out = Vector(p0), Vector(p1), Vector(out).normalized(); d = p1 - p0; sd = d.cross(out).normalized() * wdt / 2
    for s in (-1, 1): cyl(mb, tuple(p0 + sd * s + out * off), tuple(p1 + sd * s + out * off), 0.025, m, 4)
    n = max(2, int(d.length / step))
    for i in range(1, n): q = p0 + d * (i / n) + out * off; cyl(mb, tuple(q - sd), tuple(q + sd), 0.017, m, 3, False)
    for t in (0.08, 0.5, 0.92):
        q = p0 + d * t
        for s in (-1, 1): cyl(mb, tuple(q + sd * s), tuple(q + sd * s + out * off), 0.02, m, 3, False)
def mattress(mb, pts, y, r=0.2, rows=2, m="sand"):
    """防彈マントレット（捲起的吊床／帆布捆，繫在欄杆內側）：沿折線放一節節橫躺的圓捆，疊 rows 層。"""
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        Lr = math.hypot(x1 - x0, z1 - z0); n = max(1, int(Lr / 1.15))
        for i in range(n):
            a_ = (x0 + (x1 - x0) * (i + 0.04) / n, z0 + (z1 - z0) * (i + 0.04) / n); b_ = (x0 + (x1 - x0) * (i + 0.96) / n, z0 + (z1 - z0) * (i + 0.96) / n)
            for k in range(rows): cyl(mb, (a_[0], y + r + k * r * 1.75, a_[1]), (b_[0], y + r + k * r * 1.75, b_[1]), r * (1 - 0.06 * k), m, 6)
def wdoor(mb, c, nrm, h=1.8, wd=0.8, m="steel2"):
    """水密門（牆面）：門板、門框、把手、扣件；c＝門底中心（牆面上），nrm＝牆外法線（xz）。"""
    n = Vector((nrm[0], 0, nrm[1])).normalized(); t = Vector((n.z, 0, -n.x)); c = Vector(c); ang = math.atan2(t.x, t.z)
    box(mb, tuple(c + n * 0.04 + Vector((0, h / 2, 0))), (0.08, h, wd), m, ang)
    for s in (-1, 1): box(mb, tuple(c + n * 0.07 + t * (s * (wd / 2 + 0.04)) + Vector((0, h / 2, 0))), (0.06, h + 0.1, 0.08), "steel", ang)
    box(mb, tuple(c + n * 0.07 + Vector((0, h + 0.06, 0))), (0.06, 0.08, wd + 0.16), "steel", ang)
    for dy in (0.35, 0.9, 1.45): box(mb, tuple(c + n * 0.1 + t * (wd * 0.42) + Vector((0, dy, 0))), (0.07, 0.06, 0.12), "dark", ang)
    cyl(mb, tuple(c + n * 0.1 + t * (-wd * 0.25) + Vector((0, 1.0, 0))), tuple(c + n * 0.1 + t * (wd * 0.05) + Vector((0, 1.0, 0))), 0.022, "dark", 4)

def crew(mb, c, rot, pose=0):
    """3：近景人員（低多邊形，約 110 面）：1945 第三種軍裝（褐綠）、鐵帽。rot＝面向（0＝朝 −z）；pose 0 站、1 蹲（機砲射手）、2 舉雙眼望遠鏡。"""
    k = 0.62 if pose == 1 else 1.0; P_ = lambda p: xf(p, c, rot)
    for sx in (-0.1, 0.1): box(mb, P_((sx, 0.42 * k, 0.0)), (0.13, 0.84 * k, 0.16), "crew", rot)                       # 腿
    box(mb, P_((0, 0.84 * k + 0.3, 0.0)), (0.38, 0.6, 0.24), "crew", rot)                                              # 軀幹
    for sx in (-0.24, 0.24):
        if pose == 2: cyl(mb, P_((sx * 0.9, 0.84 * k + 0.55, 0.0)), P_((sx * 0.35, 0.84 * k + 0.75, -0.3)), 0.055, "crew", 4)   # 手臂（舉起）
        else: box(mb, P_((sx, 0.84 * k + 0.26, -0.04 if pose == 1 else 0.0)), (0.1, 0.55, 0.12), "crew", rot)
    box(mb, P_((0, 0.84 * k + 0.72, 0.0)), (0.18, 0.22, 0.2), "skin", rot)                                            # 頭
    revolve(mb, [(0, 0.15), (0.06, 0.15), (0.16, 0.1), (0.2, 0.02)], P_((0, 0.84 * k + 0.78, 0.0)), (0, 1, 0), "crewH", 6)   # 鐵帽
    if pose == 2: box(mb, P_((0, 0.84 * k + 0.74, -0.16)), (0.2, 0.08, 0.14), "dark", rot)                            # 雙眼望遠鏡
def binoc(mb, c, yaw, big=True, cine=False):
    """稽核／瞭望：大型雙眼望遠鏡（big＝20 cm、否則 12 cm）＋台座。c＝台座底（甲板上）、yaw＝視線方向（0＝朝 −z）。
    台座柱＋底板 → 叉架頭 → 兩支鏡筒（前端物鏡框＋鏡面）→ 後端兩個 45° 上斜接眼筒＋眼罩、兩側握把、上方遮雨簷。眼高約甲板上 1.45 m。
    依據：ja.wikipedia〈大和型戦艦〉防空指揮所「周囲に 20 cm 双眼望遠鏡 8 基」；接眼部上斜、台座固定是日本海軍大型雙眼鏡通例（中）。"""
    k = 1.0 if big else 0.72; yT = 1.3; L1, L0 = 0.95 * k, 0.5 * k; R = 0.13 * k; dx = 0.21 * k
    P_ = lambda p: xf(p, c, yaw)
    blk(mb, c, 0.5, 0.04, 0.5, "steel2", 0.15)
    cyl(mb, P_((0, 0.04, 0)), P_((0, yT - 0.16, 0)), 0.09, "steel2", 8 if cine else 5)
    box(mb, P_((0, yT - 0.1, 0.05)), (2 * dx + 0.1, 0.14, 0.32), "steel2", yaw)                            # 叉架頭
    for sx in (-dx, dx):
        cyl(mb, P_((sx, yT, L0)), P_((sx, yT, -L1)), R, "dark", 10 if cine else 6)                           # 鏡筒
        cyl(mb, P_((sx, yT, -L1)), P_((sx, yT, -L1 - 0.12 * k)), R * 1.18, "dark", 10 if cine else 6)          # 物鏡框（遮光筒）
        cyl(mb, P_((sx, yT, -L1 - 0.1 * k)), P_((sx, yT, -L1 - 0.11 * k)), R * 0.95, "lensB" if cine else "lens", 10 if cine else 6, True)   # 物鏡
        cyl(mb, P_((sx * 0.8, yT + 0.02, L0 - 0.02)), P_((sx * 0.8, yT + 0.17 * k, L0 + 0.15 * k)), 0.04 * k + 0.01, "dark", 6 if cine else 4)   # 接眼筒（45° 上斜）
        if cine: cyl(mb, P_((sx * 0.8, yT + 0.17 * k, L0 + 0.15 * k)), P_((sx * 0.8, yT + 0.2 * k, L0 + 0.18 * k)), 0.055 * k + 0.01, "dark", 8)   # 眼罩
    box(mb, P_((0, yT, (L0 - L1) / 2)), (2 * dx, 0.06, 0.4 * k), "dark", yaw)                                # 兩筒間連結板
    for sx in (-1, 1): cyl(mb, P_((sx * (dx + R), yT - 0.02, L0 - 0.08)), P_((sx * (dx + R + 0.22), yT - 0.05, L0 - 0.08)), 0.025, "dark", 4)   # 握把
    if cine: slab(mb, [P_((-dx - R - 0.05, yT + R + 0.06, L0 - 0.1)), P_((dx + R + 0.05, yT + R + 0.06, L0 - 0.1)), P_((dx + R + 0.05, yT + R + 0.02, -L1 - 0.1)), P_((-dx - R - 0.05, yT + R + 0.02, -L1 - 0.1))], 0.02, "steel2")   # 遮雨簷
def compass(mb, c, cine=False):
    """稽核／瞭望：羅針儀（方位盤）＝台座柱＋黃銅碗＋方位環＋照準器（兩支立耳）。依據：ja.wikipedia〈大和型戦艦〉防空指揮所「中央に羅針儀」。"""
    x, y, z = c
    cyl(mb, (x, y, z), (x, y + 1.0, z), 0.22, "steel2", 10 if cine else 6, True, 0.16)
    revolve(mb, [(0, 0.16), (0.12, 0.3), (0.22, 0.3), (0.26, 0.0)], (x, y + 1.0, z), (0, 1, 0), "brassW", 14 if cine else 8)
    cyl(mb, (x, y + 1.2, z), (x, y + 1.24, z), 0.36, "brassW", 16 if cine else 8, True)                           # 方位環
    for sz in (-1, 1): box(mb, (x, y + 1.36, z + sz * 0.3), (0.04, 0.24, 0.04), "dark")                         # 照準器立耳
def lifebuoy(mb, c, nrm, r=0.36):
    """3：救生圈（白底四道紅帶），掛在牆或欄杆外側；nrm＝朝外的水平方向。"""
    n = Vector((nrm[0], 0, nrm[1])).normalized(); t = Vector((n.z, 0, -n.x)); up = Vector((0, 1, 0)); c = Vector(c) + n * 0.08
    pts_ = [c + (t * math.cos(2 * math.pi * k / 12) + up * math.sin(2 * math.pi * k / 12)) * r for k in range(12)]
    for k in range(12): cyl(mb, tuple(pts_[k]), tuple(pts_[(k + 1) % 12]), 0.07, "red" if k % 3 == 0 else "white", 5, False)
# ---------------- 物件 ----------------
statics, nodes, CHECK = [], {}, []
def uv_of(mname, n, p):
    x, y, z = p
    if mname == "deck": return ((z - Z0) / L, (x + 20) / 40)
    if mname == "hull": return ((z - Z0) / L, (y + 11) / 23 * 0.5 + (0.5 if n[0] < 0 else 0.0)) if CINE else ((z - Z0) / L, (y + 11) / 23)   # 3：近景貼圖上下兩半＝左右舷
    return (0.5, 0.5)
def finish(mb, name, origin=(0, 0, 0), parent=None, static=True, extras=None, sharp=40):
    bm = mb.bm
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.new("UVMap"); uv1 = bm.loops.layers.uv.new("UV1") if CINE else None
    for f in bm.faces:
        f.normal_update(); mn = mb.ml[f.material_index]; n = Gm(f.normal)
        for l in f.loops: l[uv].uv = uv_of(mn, n, Gm(l.vert.co))
        if CINE:   # 平鋪細節（法線／粗糙度／髒污）用的第二組 UV：依面法線主軸投影，單位＝公尺／平鋪尺寸
            ax = max(range(3), key=lambda i: abs(n[i])); ts = TILE.get(mn, 4.0)
            for l in f.loops:
                g = Gm(l.vert.co)
                if mn == "hull": q = (g[2], g[1])
                elif mn == "deck": q = (g[2], g[0])
                elif mn == "deckS": q = (g[2] * TILE["deckS"][1] / TILE["deckS"][0], g[0])   # 非正方平鋪：u＝z/6.4、v＝x/2.4
                else: q = ((g[2], g[1]) if ax == 0 else (g[0], g[2]) if ax == 1 else (g[0], g[1]))
                k1 = 6.0 if (mn == "vc" and ax == 1) else 1.0
                if mn == "deckS": ts = TILE["deckS"][1]   # 3：朝上／朝下的面放大髒污貼圖（流痕變成大塊斑駁）
                l[uv1].uv = (q[0] / ts / k1, q[1] / ts / k1)
            if mn == "vc":   # 海軍灰色差：以 3 m 格為單位的面板明暗（只動鋼材色，不動深色件）
                c0 = f.loops[0][mb.col]
                if c0[0] > 0.05 and abs(c0[0] - c0[2]) < 0.06:
                    ce = Gm(f.calc_center_median()); h = math.sin(math.floor(ce[0] / 3) * 12.9898 + math.floor(ce[1] / 3) * 78.233 + math.floor(ce[2] / 3) * 37.719) * 43758.5453
                    k = 1 + 0.07 * ((h - math.floor(h)) - 0.5)
                    for l in f.loops: c = l[mb.col]; l[mb.col] = (c[0] * k, c[1] * k, c[2] * k * 1.004, 1)
    o = B(*origin)
    for v in bm.verts: v.co -= o
    if sharp:
        se = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(sharp)]
        bmesh.ops.split_edges(bm, edges=se)
    for f in bm.faces: f.smooth = True
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if "Color" in me.color_attributes: me.color_attributes.active_color = me.color_attributes["Color"]; me.color_attributes.render_color_index = me.color_attributes.find("Color")
    for m in mb.ml: me.materials.append(mat(m))
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    ob.location = o
    if extras:
        for k, val in extras.items(): ob[k] = val
    (statics.append(ob) if static else nodes.__setitem__(name, ob))
    return ob
def empty(name, pos, parent=None, extras=None):
    e = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(e)
    e.location = B(*pos)
    if parent is not None:
        e.parent = parent; e.location = B(*pos) - parent_world(parent)
    if extras:
        for k, val in extras.items(): e[k] = val
    return e
def parent_world(p):
    t = Vector((0, 0, 0)); q = p
    while q is not None: t += q.location; q = q.parent
    return t
def attach(ob, parent):
    """把世界位置 ob 掛到 parent 下（只有平移，沒有旋轉）。"""
    w = ob.location.copy(); ob.parent = parent; ob.location = w - parent_world(parent)

# ---------------- 艦體放樣 ----------------
H = P["hull"]; ST = H["stations"]
def pchip(xs, ys):
    n = len(xs); h = [xs[i + 1] - xs[i] for i in range(n - 1)]; dl = [(ys[i + 1] - ys[i]) / h[i] for i in range(n - 1)]
    m = [0.0] * n; m[0] = dl[0]; m[-1] = dl[-1]
    for i in range(1, n - 1):
        if dl[i - 1] * dl[i] <= 0: m[i] = 0
        else:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / dl[i - 1] + w2 / dl[i])
    def f(x):
        if x <= xs[0]: return ys[0]
        if x >= xs[-1]: return ys[-1]
        i = max(k for k in range(n - 1) if xs[k] <= x); t = (x - xs[i]) / h[i]
        return (ys[i] * (2 * t ** 3 - 3 * t * t + 1) + h[i] * m[i] * (t ** 3 - 2 * t * t + t) + ys[i + 1] * (-2 * t ** 3 + 3 * t * t) + h[i] * m[i + 1] * (t ** 3 - t * t))
    return f
ZS = [s[0] for s in ST]
FD, FW, FY, FK, FF, FN = [pchip(ZS, [s[i] for s in ST]) for i in range(1, 7)]
deckY = FY; halfDeck = FD
STEM_P = 1.0 + 0.9 * (1.0 - 0.06)   # 艏柱在水線上的站（W＝0）的外飄指數＝FP 後一站的極限值（兩邊在 FP 連續）
# 艦首細節第三輪（使用者：U5 正面看仍有倒 V 稜線與兩片平面感，照 u3/u5 讓正面更圓潤）。查出三個來源：
#  1) FP 前後兩套截面公式在 FP 接成 C0 但斜率不連續：同一高度的水平截面在 FP 處由每公尺 0.6–0.9 驟降到 0.2–0.5（tools/cine/work_bow3/hsec.py）
#     → 正面看就是從甲板角落斜下到艏柱的兩道稜（倒 V），稜與艏柱之間是兩片近乎平面的外飄面。
#  2) 上段 U 形圓角只在 K＞4.5 的前三站，半徑 0.5 m、逐站跳變 → 圓角區邊緣也是一道稜。
#  3) 水線寬資料 z −124.9 的小凸點（0.05 → 0.12，make_yamato_json.py）。
# 現在：
#  a) 外飄指數加成 BF["dp"]（FP 以前全量、往後到 BF["zf1"] 平滑歸零）：FP 附近中段截面收細、近甲板才外飄（照片的強外飄），FP 前後的水平截面斜率接近。
#  b) 水平圓角：截面半寬 r 依高度 y 用 g_ρ(r)（r≪ρ 時 ≈√(2ρr)、r≫ρ 時 ≈r）放圓，ρ 由水線上 BF["ry0"] 的 0 漸增到艏柱頂 BF["ry"] 的 BF["rt"]；
#     每個高度用同一個 ρ 正規化，所以甲板緣仍是 D（平面地標不動）、ρ＝0 的高度完全不變。上段艏柱成為有寬度的圓鈍面，往下才收成艏柱線。
#  c) 沿 z 的高斯平滑（寬度在艏柱處為 0、往後 BF["sl"] m 漸增到 BF["sg"]）：抹掉剩下的資料折點，艏柱位置不動（側面輪廓不變）。
# 只動水線以上、z＜−98 的艦體；水線下與其餘艦體不變。
BF = H.get("bowForm", {"dp": 0.0, "rt": 0.0, "re": 1.0, "ry0": 1.0, "ry": 9.3, "sg": 0.0, "sl": 1.6, "zf1": -104.0})
def _pz(z):
    f = min(1.0, max(0.0, (BF["zf1"] - z) / (BF["zf1"] + 125.1))); return BF["dp"] * f * f * (3 - 2 * f)
def _rho(y):
    s = min(1.0, max(0.0, (y - BF["ry0"]) / (BF["ry"] - BF["ry0"]))); return BF["rt"] * (s * s * (3 - 2 * s)) ** BF["re"]
def _gr(v, rho):
    if rho < 1e-3 or v <= 0: return max(v, 0.0)
    u = v / (2 * rho); return 2 * rho * math.sqrt(u * u + u * math.exp(-u))
def _round(r, D, y, z):
    """水平圓角（同一高度 y 的 ρ 正規化：甲板緣 r＝D 不變）；z＞zf1 後 12 m 內淡出。"""
    f = min(1.0, max(0.0, (BF["zf1"] + 6 - z) / 12.0)); f = f * f * (3 - 2 * f); rr = _rho(y)
    if f <= 0 or rr < 1e-3: return r
    return r + f * (_gr(r, rr) * D / _gr(D, rr) - r)
def hb_stem(D, Yd, K, y, z):
    """FP 前（艏柱在水線上，K＞0）的截面：同一條外飄曲線 r＝W'+(D−W')·(y/Yd)^p，W'＜0 取到 r(K)＝0（「虛擬負水線寬」，K→0 時 W'→0、與 FP 後連續）；
    p＝FP 後極限值＋外飄加成 _pz；再做水平圓角 _round。"""
    p = STEM_P + _pz(z)
    q = (min(K, 0.995 * Yd) / Yd) ** p; Wv = -D * q / (1.0 - q)
    r = max(0.0, Wv + (D - Wv) * min(1.0, y / max(Yd, 0.1)) ** p)
    return _round(r, D, y, z)
def _zfp():
    lo, hi = ZS[0], -110.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if FK(mid) > 0: lo = mid
        else: hi = mid
    return (lo + hi) / 2
Z_FP = _zfp(); W_FP = FW(Z_FP)   # 艏柱水線點（FK＝0）與該處水線寬的內插值（pchip 在 FP 不是 0，約 2 cm）
# ---- 球鼻（參數與頸部曲線；艦首細節第三輪：移到艦體放樣前，FP 後的艦體截面與球鼻做平滑聯集）----
Bb = H["bulb"]; Lb_ = Bb["z1"] - Bb["z0"]
def _rb(d):
    return Bb["r"] * (math.sin(min(1.0, d / 5.5) * math.pi / 2) ** 0.55) * (1 - 0.92 * max(0.0, (d - 5.5) / (Lb_ - 5.5)) ** 1.4)
def _ytop(z): return Bb["y"] + 1.45 * _rb(z - Bb["z0"])
ZA_N, ZB_N, ZC_N, YB_N = -127.4, -125.0, -116.0, -0.15
_sa = (_ytop(ZA_N + 0.05) - _ytop(ZA_N - 0.05)) / 0.1
def _neck_top(z):
    if z <= ZA_N or z >= ZC_N: return None
    if z <= ZB_N:   # Hermite：球鼻上緣（同斜率）→ 艏柱水線下（斜率 6，近垂直）
        h_ = ZB_N - ZA_N; t = (z - ZA_N) / h_; y0, y1 = _ytop(ZA_N), YB_N
        return (2 * t ** 3 - 3 * t * t + 1) * y0 + (t ** 3 - 2 * t * t + t) * h_ * _sa + (-2 * t ** 3 + 3 * t * t) * y1 + (t ** 3 - t * t) * h_ * 6.0
    f_ = (z - ZB_N) / (ZC_N - ZB_N); f_ = 1 - f_ * f_ * (3 - 2 * f_)
    return _ytop(z) + (YB_N - _ytop(z)) * f_
def _sb(z): return 1.0 + 0.62 * (0.5 - 0.5 * math.cos(math.pi * min(1.0, max(0.0, (z - Bb["z0"] - 0.5) / 8.0))))
def bulb_bot(z): return Bb["y"] - _rb(z - Bb["z0"]) * _sb(z)
def bulb_hw(z, y):
    """球鼻在 (z, y) 的半寬（與下方球鼻網格同一個參數化：截面 x 0.9 倍、上半 1.45 倍、下半 _sb 倍，上緣頸部往上抬、往中線收）。"""
    if not (Bb["z0"] < z < Bb["z1"]): return 0.0
    rb = _rb(z - Bb["z0"]); yc = Bb["y"]
    if rb < 1e-4: return 0.0
    if y <= yc:
        s_ = (yc - y) / (rb * _sb(z))
        return 0.9 * rb * math.sqrt(1 - s_ * s_) if s_ < 1 else 0.0
    T_ = _neck_top(z); L_ = max(0.0, (T_ - _ytop(z)) if T_ is not None else 0.0)
    def yx(s_):
        w_ = s_ * s_ * (3 - 2 * s_); return yc + 1.45 * rb * s_ + L_ * w_ ** 1.5, 0.9 * rb * math.sqrt(max(0.0, 1 - s_ * s_)) * (1 - 0.55 * w_ * L_ / (L_ + rb))
    if y >= yx(1.0)[0]: return 0.0
    lo, hi = 0.0, 1.0
    for _ in range(26):
        mid = (lo + hi) / 2
        if yx(mid)[0] < y: lo = mid
        else: hi = mid
    return yx((lo + hi) / 2)[1]
def _smax(a, b, k):
    if k <= 1e-4: return max(a, b)
    h_ = max(k - abs(a - b), 0.0) / k; return max(a, b) + h_ * h_ * k / 4
def hb0(z, y):
    """截面半寬（z 站、y 高），未平滑。"""
    D, W, Yd, K, F, n = FD(z), FW(z), FY(z), FK(z), FF(z), FN(z)
    if Z_FP <= z < Z_FP + 1.5: f_ = 1 - (z - Z_FP) / 1.5; W = max(0.0, W - W_FP * f_ * f_)   # 艦首細節第三輪：FP 處水線寬歸零（和 FP 前「虛擬負水線寬→0」的截面接上，C0）
    if y >= 0 and K > 0:
        return hb_stem(D, Yd, K, y, z) if y >= K else 0.0
    if y >= 0:
        t = min(1.0, y / max(Yd, 0.1)); p = 1.0 + 0.9 * max(0.0, (D - W) / max(D, 0.5) - 0.06) + _pz(z)
        r = _round(W + (D - W) * t ** p, D, y, z)
    else:
        s = min(1.0, (-y) / max(-K, 0.1)) if K < 0 else 1.0
        r = F + (W - F) * max(0.0, 1 - s ** n) ** (1 / n) if y >= K else 0.0
        if ZJ_U - 1e-6 <= z < Bb["z1"]:   # 艦首細節第三輪：球鼻併入艦體（平滑聯集，圓角寬 0.4 m；接縫站往後 2 m 漸增、水線下 0.6 m 內淡出）
            kk = 0.4 * min(1.0, (z - ZJ_U) / 2.0); t_ = min(1.0, -y / 0.6); kk *= t_ * t_ * (3 - 2 * t_)
            r = _smax(r, bulb_hw(z, y), kk)
    Bt = H["belt"]
    if Bt["z0"] < z < Bt["z1"] and Bt["y0"] < y < Bt["y1"]:
        e = min(1.0, (z - Bt["z0"]) / 8, (Bt["z1"] - z) / 8); tt = (y - Bt["y0"]) / (Bt["y1"] - Bt["y0"])
        r -= Bt["depth"] * e * math.sin(math.pi * tt) ** 0.5
    # 防雷突出部（水線下舷側的微凸＋下緣折角；艦舯 ±72 m）
    if -78 < z < 78 and -8.6 < y < -0.6:
        e = min(1.0, (z + 78) / 14, (78 - z) / 14); tt = (y + 8.6) / 8.0
        r += 0.55 * e * math.sin(math.pi * tt) ** 0.7
    return max(r, 0.0)
_GH = ((-2.0201828704560856, 0.019953242059045913), (-0.9585724646138185, 0.39361932315224116), (0.0, 0.9453087204829419), (0.9585724646138185, 0.39361932315224116), (2.0201828704560856, 0.019953242059045913))
_GHW = sum(w for _, w in _GH)
def stem_zf(y):
    """艏柱（FK）在高度 y 的 z（二分法；高於艏端艏柱時回艏端）。"""
    if y >= FK(ZS[0]): return ZS[0]
    lo, hi = ZS[0], -110.0
    for _ in range(36):
        mid = (lo + hi) / 2
        if FK(mid) > y: lo = mid
        else: hi = mid
    return (lo + hi) / 2
def hb(z, y):
    """截面半寬。艦首（z＜−98、水線以上）沿 z 做高斯平滑：寬度在艏柱處為 0、往後 BF["sl"] m 漸增到 BF["sg"]（5 點 Gauss–Hermite），甲板緣上下淡出。"""
    if z > -98.0 or y < 0 or BF["sg"] <= 0: return hb0(z, y)
    zs = stem_zf(y); d = z - zs
    if d <= 0: return hb0(z, y)
    f = min(1.0, d / BF["sl"]); sg = BF["sg"] * f * f * (3 - 2 * f) * min(1.0, (-98.0 - z) / 6.0)
    t_ = min(1.0, max(0.0, (y / max(FY(z), 0.1) - 0.72) / 0.28)); sg *= 1.0 - t_ * t_ * (3 - 2 * t_)   # 近甲板緣淡出：甲板緣半寬仍是 D（平面形狀不動）
    if sg < 1e-3: return hb0(z, y)
    acc = 0.0
    for u, w in _GH:
        zk = max(zs, z + sg * u); acc += w * hb0(zk, min(y, FY(zk)))
    return acc / _GHW
# 舷窗列（相對舷側甲板高 dy、z 範圍、間距）：隨舷弧，幾何（近景）與艦體貼圖共用
PROWS = [(-2.0, -112, -70, 2.4), (-3.85, -112, -66, 2.4), (-3.6, -66, 64, 2.4), (-2.0, 64, 111, 2.4), (-3.85, 68, 111, 2.4), (-1.8, 114, 124, 2.4), (-3.6, 114, 122, 2.4)]
def stem_z(y):
    """艏柱輪廓（站位龍骨高欄）在高度 y 的 z（由艦艏往後找第一個 K ≤ y 的位置）。"""
    z = ST[0][0]
    while z < ST[0][0] + 12 and FK(z) > y: z += 0.02
    return z
# 站位：端部加密
zl = []
for a, b in zip(ZS, ZS[1:]):
    k = max(1, int(round((b - a) / ((0.35 if a < -118 else 0.7 if a < -75 else 1.4 if a > 100 else 2.4) if CINE else (1.4 if (a < -95 or a > 100) else 2.4)))))   # 艦首：近景 z<−75（艦首外飄區）站距 0.7 m；艦首曲面：近景 z<−118 再加密到 0.35 m
    if b - a < 1.5 and not (CINE and a < -118): k = 1
    zl += [a + (b - a) * i / k for i in range(k)]
zl.append(ZS[-1])
NA_ = 20 if CINE else 10   # 艦首：近景水線以上每舷 16 點（外飄曲面平滑；遊戲 10 點不變）；艦首曲面：近景 16→20
NB_ = 20 if CINE else 14   # 艦首細節第三輪：水線下每舷 12→20／14 點（球鼻併入艦體後截面要畫出圓的球鼻）
ZJ_U = min(z for z in zl if z > -124.9 + 1e-6)   # 球鼻併入艦體的第一站（前一站 −124.9 是 FP 後第一個只有艦體 V 形的站）
def keel_u(z):
    """水線下截面最低點：艦體龍骨與球鼻底取低者（球鼻併入的站）。"""
    K = FK(z); return min(K, bulb_bot(z)) if ZJ_U - 1e-6 <= z < Bb["z1"] else K
def yset(K, Yd, z=None):
    # 艦首曲面：FP 前（K>0）的 NB_ 個「水線下」點全部收在艏柱點（合併掉），水線上 NA_ 點由 K 到甲板、底部略密（U 形圓角）。
    # 和 FP 後的站同樣是「NB_ 點水線下＋NA_ 點水線上」，K→0 時兩邊的點位連續（v0.42：K>0 時 22 點由 K 均分到甲板，接到 FP 後的站時點位錯開，面被拉斜）。
    if K > 0: gm = 1.0 + 0.35 * min(1.0, K / 2.0); return [K] * NB_ + [K + (Yd - K) * (i / NA_) ** gm for i in range(1, NA_ + 1)]
    ys = [K * (0.5 + 0.5 * math.cos(math.pi * i / (NB_ - 1))) for i in range(NB_)]
    if z is not None and ZJ_U - 1e-6 <= z < -98.0:   # 艦首細節第三輪：球鼻併入的站依截面弧長取點（球鼻圓周均勻），−104→−98 漸回餘弦分布
        Ku = keel_u(z); M_ = 64; yy = [Ku * (1 - j / (M_ - 1)) for j in range(M_)]; xx = [hb0(z, y_) for y_ in yy]
        S_ = [0.0]
        for j in range(1, M_): S_.append(S_[-1] + math.hypot(xx[j] - xx[j - 1], yy[j] - yy[j - 1]))
        ya = []
        for i in range(NB_):
            u = i / (NB_ - 1); u = 0.75 * u + 0.25 * (0.5 - 0.5 * math.cos(math.pi * u)); st = u * S_[-1]
            j = max(1, min(M_ - 1, next((j for j in range(1, M_) if S_[j] >= st), M_ - 1))); f_ = (st - S_[j - 1]) / max(1e-9, S_[j] - S_[j - 1])
            ya.append(yy[j - 1] + (yy[j] - yy[j - 1]) * f_)
        ya[0], ya[-1] = Ku, 0.0
        b_ = min(1.0, max(0.0, (-98.0 - z) / 6.0)); ys = [ya[i] * b_ + ys[i] * (1 - b_) for i in range(NB_)]
    return ys + [Yd * (i / NA_) for i in range(1, NA_ + 1)]
mb = MB(); rings = []
for z in zl:
    K, Yd = FK(z), FY(z); cam = H["camber"]
    ys = yset(K, Yd, z)
    side = [(hb(z, y), y) for y in ys]
    D = side[-1][0]
    deck = [(D * (1 - i / 4), Yd + cam * (1 - (1 - i / 4) ** 2)) for i in range(1, 4)]
    pts = [(0.0, ys[0])] + side + deck + [(0.0, Yd + cam)]
    full = pts + [(-x, y) for x, y in pts[-2:0:-1]]
    rings.append([mb.v(x, y, z) for x, y in full])
ns = len(side)
for a, b in zip(rings, rings[1:]):
    n = len(a)
    for k in range(n):
        mb.f((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]), "deck" if ns <= k <= ns + 7 else "hull")
mb.f(rings[0][::-1], "hull"); mb.f(rings[-1], "hull")
if CINE:   # 艦首：近景艦艏鋼甲板（deckS）。沿鋼／木甲板分界切開甲板面：舷側 z −84.5、中線 −86.5 的 V 形（Alexpl 平面；1/10 模型為中線往前凸的弧）
    zE_, zC_ = P["bow"]["steelZ"]; XW_ = 14.0
    for sg in (-1, 1):
        dfs = [f for f in mb.bm.faces if mb.ml[f.material_index] == "deck" and Gm(f.calc_center_median())[2] < -70 and Gm(f.calc_center_median())[0] * sg > 0]
        es = list({e for f in dfs for e in f.edges}); vs = list({v for f in dfs for v in f.verts})
        nx_, nz_ = -(zE_ - zC_), sg * XW_; nn = math.hypot(nx_, nz_)
        bmesh.ops.bisect_plane(mb.bm, geom=dfs + es + vs, plane_co=B(0, 0, zC_), plane_no=Vector((nx_ / nn, -nz_ / nn, 0)))
    cS = (*[srgb(v) for v in P["colors"]["deckS"]], 1)
    for f in mb.bm.faces:
        if mb.ml[f.material_index] != "deck": continue
        ce = Gm(f.calc_center_median())
        if ce[2] < zC_ + (zE_ - zC_) * min(1.0, abs(ce[0]) / XW_):
            f.material_index = mb.mi("deckS")
            for l in f.loops: l[mb.col] = cS
# 甲板段落差的垂直面改鋼材（不貼木紋）
for f in mb.bm.faces:
    f.normal_update()
    if mb.ml[f.material_index] == "deck" and abs(Gm(f.normal)[1]) < 0.5:
        f.material_index = mb.mi("steel")
        for l in f.loops: l[mb.col] = (*[srgb(v) for v in P["colors"]["steel"]], 1)
finish(mb, "hull_body", sharp=55)
# 球鼻艏
mb = MB()
NBP = 40 if CINE else 24   # 艦首曲面：近景球鼻沿軸 24→40 環（頸部圓順）
prof = [(0, 0.0)] + [(Lb_ * (i / NBP) ** 1.6, Bb["r"] * (math.sin(min(1.0, (i / NBP) ** 1.6 * Lb_ / 5.5) * math.pi / 2) ** 0.55) * (1 - 0.92 * max(0.0, ((i / NBP) ** 1.6 * Lb_ - 5.5) / (Lb_ - 5.5)) ** 1.4)) for i in range(1, NBP + 1)]
revolve(mb, prof, (0, Bb["y"], Bb["z0"]), (0, 0, 1), "hull", 24)
for v in mb.bm.verts:   # 截面上下略扁、往上收進艦艏
    g = Gm(v.co); dy = g[1] - Bb["y"]; v.co = B(g[0] * 0.9, Bb["y"] + dy * (1.45 if dy > 0 else 1.0 + 0.62 * (0.5 - 0.5 * math.cos(math.pi * min(1.0, max(0.0, (g[2] - Bb["z0"] - 0.5) / 8.0))))), g[2])   # 上緣併入艏柱（線圖：球鼻與艏柱平順相接）
# 艦首曲面：球鼻上緣「頸部」——上半部往上抬、靠中線收窄，接到水線處的艏柱（1/10 模型 3/4、Alexpl 側面：艏柱過水線後以大弧度內凹接到球鼻前緣，沒有 v0.42 那個凹角）。
# 只動球鼻網格上半部（θ＜約 70°），z −127.4…−116；球鼻前緣（y −7…−5）、FP 水線點不動。
for v in mb.bm.verts:
    g = Gm(v.co); dy = g[1] - Bb["y"]; T_ = _neck_top(g[2])
    if dy <= 0 or T_ is None: continue
    yt = _ytop(g[2]); L_ = T_ - yt
    if L_ <= 0: continue
    rr = math.hypot(g[0] / 0.9, dy / 1.45)
    if rr < 1e-4: continue
    c_ = max(0.0, (dy / 1.45) / rr); w_ = c_ * c_ * (3 - 2 * c_)   # 越靠頂越多（θ＝0 → 1），θ 90° → 0
    v.co = B(g[0] * (1 - 0.55 * w_ * L_ / (L_ + rr)), g[1] + L_ * w_ ** 1.5, g[2])
# 艦首細節第三輪：球鼻網格只留 ZJ_U 以前（往後由艦體截面的平滑聯集接手，同一個參數化 → 接縫處外形一致、沒有交線）
bmesh.ops.bisect_plane(mb.bm, geom=list(mb.bm.verts) + list(mb.bm.edges) + list(mb.bm.faces), plane_co=B(0, 0, ZJ_U), plane_no=Vector((0, 1, 0)), clear_inner=True)
finish(mb, "bulb")

# ---------------- 艦首（完美復刻）：艏柱頭舷牆＋導索孔、菊花紋章、錨鏈孔＋外凸緣、收妥的主錨、錨鏈管甲板口、錨鏈、制鎖器、揚錨機、錨鎖管、絞盤、繫纜樁、旗桿 ----------------
# 依據 tools/cine/bow_refs.md：水平位置＝Alexpl 1945 線圖（平面／側面）；配置＝大和ミュージアム 1/10 模型、1942 武藏艦首照片；紋章直徑 1.0 m＝2016 呉市潜水調査；
# 主錨 15 t、全高 5.47 m、全幅 2.83 m＝呉市複製錨；錨鏈管甲板口凸出甲板＝大和ミュージアム館長ノート。參數：yamato.json「bow」。
BW = P["bow"]; BWK = BW["bulwark"]; HW = BW["hawse"]
ZA = HW["z"]; YA = deckY(ZA) + HW["dy"]   # 舷側錨鏈孔中心（Alexpl 側面：z −124.6、甲板下約 2.0 m；v0.40 為 z −123.5、甲板下 2.4 m）
def deckH(x, z):
    """甲板面高（含拱度）。"""
    hd = max(halfDeck(z), 0.05); return deckY(z) + H["camber"] * (1 - min(1.0, (x / hd) ** 2))
def hull_pt(sg, z, y, off=0.0):
    """艦體表面點（sg 舷、站 z、高 y）與外法線；off＝沿外法線離開艦體的距離。"""
    e = 0.02; gy = (hb(z, y + e) - hb(z, y - e)) / (2 * e); gz = (hb(z + e, y) - hb(z - e, y)) / (2 * e)
    n = Vector((sg * 1.0, -gy, -gz)).normalized()
    return Vector((sg * hb(z, y), y, z)) + n * off, n
def obox(mb, c, ax, s, m):
    """任意方向的長方體：c 中心、ax＝三個單位向量、s＝三向尺寸。"""
    c = Vector(c); a0, a1, a2 = [Vector(a).normalized() for a in ax]; vs = []
    for d2 in (-1, 1):
        for d1 in (-1, 1):
            for d0 in (-1, 1): vs.append(mb.v(*(c + a0 * (d0 * s[0] / 2) + a1 * (d1 * s[1] / 2) + a2 * (d2 * s[2] / 2))))
    for q in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)): mb.f([vs[i] for i in q], m)
def sweep(mb, path, prof, m, cap=True, up=Vector((0, 1, 0))):
    """沿折線 path 掃掠截面 prof（[(橫, 縱)]，局部：橫＝路徑法向、縱＝up 方向）。"""
    path = [Vector(p) for p in path]; rings = []
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized(); sd = t.cross(up).normalized(); uu = sd.cross(t).normalized()
        rings.append([mb.v(*(p + sd * a + uu * b)) for a, b in prof])
    loft(mb, rings, m, cap, cap)

# ---- 艏柱頭舷牆（1942 武藏照片、1/10 模型、Alexpl 側面：艏端一圈短舷牆，左右各一個橢圓導索孔；高度取 Alexpl 1.0 m 與 1/10 模型 1.5–2.0 m 之間）----
def bw_path(step=0.02):
    zt = ST[0][0]; pts = [(0.0, zt)]; z = zt
    while halfDeck(z) < BWK["xEnd"]: pts.append((halfDeck(z), z)); z += step
    pts.append((BWK["xEnd"], z))
    full = [(-x, z_) for x, z_ in pts[::-1]] + pts[1:]
    S = [0.0]
    for a, b in zip(full, full[1:]): S.append(S[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    return full, S, S[len(pts) - 1]
BWP, BWS, BWC = bw_path(); BWL = BWS[-1]
def bw_at(u):
    """舷牆路徑上弧長 u 處：(x, z, 外法線 nx, nz)。"""
    u = min(max(u, 0.0), BWL); i = max(0, min(len(BWS) - 2, next((k for k in range(len(BWS) - 1) if BWS[k + 1] >= u), len(BWS) - 2)))
    a, b = BWP[i], BWP[i + 1]; L_ = max(1e-6, BWS[i + 1] - BWS[i]); t = (u - BWS[i]) / L_
    tx, tz = (b[0] - a[0]) / L_, (b[1] - a[1]) / L_
    return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, tz, -tx
def bw_h(u):
    if "gable" not in BWK:
        s = (u - BWC) / (BWL - BWC) if u >= BWC else (u - BWC) / BWC; a = abs(s)
        h = BWK["h1"] + (BWK["h0"] - BWK["h1"]) * math.cos(math.pi / 2 * min(1.0, a)) ** 2
        if a > 0.8: f_ = (a - 0.8) / 0.2; h *= 1 - 0.85 * (f_ * f_ * (3 - 2 * f_))   # 末端圓順收到甲板
        return h
    # 照片（尾道佈景特寫、1/10 模型正面）：頂緣中央山形（紋章上方尖頂、兩側直線斜下）→ 導索器上方圓拱 → 末端圓順收到甲板
    hc, hv, hr = BWK["gable"]; x = abs(bw_at(u)[0]); xr = BWK["chockX"]; xe = BWK["xEnd"]
    h = hc - (hc - hv) * min(1.0, math.sqrt(x * x + 0.02) / 1.3)
    d_ = (x - xr) / 0.78
    if abs(d_) < 1.0: h = max(h, hv + (hr - hv) * math.cos(math.pi / 2 * d_) ** 2)
    x0 = xr + 0.42
    if x > x0: f_ = min(1.0, (x - x0) / (xe - x0)); h *= 1 - 0.85 * (f_ * f_ * (3 - 2 * f_))
    return h
def bw_pt(u, v, inner=False):
    x, z, nx, nz = bw_at(u); lean = BWK["lean"] * v / BWK["h0"]; t = BWK["t"] if inner else 0.0
    return Vector((x + nx * (lean - t), deckY(z) - 0.06 + v, z + nz * (lean - t)))
CHK = []   # 導索孔：(弧長中心, 高度中心)
for sgx in (-1, 1):
    tgt = sgx * BWK["chockX"]; uu_ = min(range(len(BWP)), key=lambda k: abs(BWP[k][0] - tgt)); CHK.append((BWS[uu_], BWK["chockDy"] + 0.06))
def bulwark(mb, cine):
    a_, b_ = BWK["chockW"] / 2, BWK["chockH"] / 2
    us = [0.0]; st_ = 0.2 if cine else 0.42
    while us[-1] < BWL: us.append(min(BWL, us[-1] + st_))
    if cine:
        for uc, _ in CHK: us = [u for u in us if abs(u - uc) > 0.43] + [uc + d * 0.06 for d in range(-7, 8)]
    us = sorted(set(round(u, 4) for u in us))
    fr = [0, 0.12, 0.24, 0.32, 0.37, 0.42, 0.47, 0.52, 0.57, 0.62, 0.67, 0.72, 0.78, 0.86, 1.0] if cine else [0, 1.0]
    def inside(u, v): return any(((u - uc) / a_) ** 2 + ((v - vc) / b_) ** 2 < 1.0 for uc, vc in CHK)
    for inner in (False, True):
        G_ = [[mb.v(*bw_pt(u, f * bw_h(u), inner)) for f in fr] for u in us]
        for i in range(len(us) - 1):
            for j in range(len(fr) - 1):
                if cine and inside((us[i] + us[i + 1]) / 2, (fr[j] + fr[j + 1]) / 2 * bw_h((us[i] + us[i + 1]) / 2)): continue
                q = (G_[i][j], G_[i + 1][j], G_[i + 1][j + 1], G_[i][j + 1])
                mb.f(q[::-1] if inner else q, "steel")   # 外面也用鋼板（vc）：hull 材質的貼圖座標依 z 展開，在朝前的艏柱頭正面會拉成條紋
        if not inner: OUT_ = G_
        else: IN_ = G_
    for i in range(len(us) - 1): mb.f((OUT_[i][-1], OUT_[i + 1][-1], IN_[i + 1][-1], IN_[i][-1]), "steel")   # 頂面
    for i, sgn in ((0, 1), (len(us) - 1, -1)):                                                                  # 兩端
        for j in range(len(fr) - 1):
            q = (OUT_[i][j], OUT_[i][j + 1], IN_[i][j + 1], IN_[i][j]); mb.f(q if sgn > 0 else q[::-1], "steel")
    if cine:   # 頂緣圓管扶手、導索孔鑄造唇口（橢圓環，蓋住切口）
        top = [bw_pt(u, bw_h(u) + 0.03) * 0.5 + bw_pt(u, bw_h(u) + 0.03, True) * 0.5 for u in us[::2] + [us[-1]]]
        for p0, p1 in zip(top, top[1:]): cyl(mb, tuple(p0), tuple(p1), 0.065, "steel", 6, False)
        for uc, vc in CHK:
            K = 18; ring = []
            for k in range(K + 1):
                ph = 2 * math.pi * k / K; u = uc + (a_ + 0.015) * math.cos(ph); v = vc + (b_ + 0.015) * math.sin(ph)
                ring.append((bw_pt(u, v) + bw_pt(u, v, True)) * 0.5)
            cen = (bw_pt(uc, vc) + bw_pt(uc, vc, True)) * 0.5; nrm = (bw_pt(uc, vc) - bw_pt(uc, vc, True)).normalized()
            rings = []
            for k in range(K):
                p = ring[k]; rd = (p - cen); rd = (rd - nrm * rd.dot(nrm)).normalized()
                rings.append([mb.v(*(p + rd * (0.07 * math.cos(2 * math.pi * j / 6)) + nrm * (0.085 * math.sin(2 * math.pi * j / 6)))) for j in range(6)])
            for k in range(K):
                ra, rb = rings[k], rings[(k + 1) % K]
                for j in range(6): mb.f((ra[j], ra[(j + 1) % 6], rb[(j + 1) % 6], rb[j]), "steel2")
    if "ringTube" in BWK:   # 照片（尾道佈景、1/10 模型）：導索器＝從舷牆外凸、厚實圓滾的管狀圓環（內孔＝導索孔，可穿纜）
        for uc, vc in CHK: fairlead_ring(mb, uc, vc, cine)
    if not cine:      # 遊戲：導索孔畫成內外兩面的深色橢圓
        for uc, vc in CHK:
            for inner, off in ((False, 0.012), (True, -0.012)):
                c0 = bw_pt(uc, vc, inner); x, z, nx, nz = bw_at(uc); nv = Vector((nx, 0, nz)) * off
                ring = [mb.v(*(bw_pt(uc + a_ * math.cos(2 * math.pi * k / 12), vc + b_ * math.sin(2 * math.pi * k / 12), inner) + nv)) for k in range(12)]
                ce = mb.v(*(c0 + nv))
                for k in range(12): mb.f((ce, ring[(k + 1) % 12], ring[k]) if not inner else (ce, ring[k], ring[(k + 1) % 12]), "dark")

def fairlead_ring(mb, uc, vc, cine):
    """導索器圓環：內孔 chockW×chockH（橢圓），管半徑 ringTube；環心在舷牆板厚中面往外 ringOut，環軸＝舷牆法線。"""
    a_, b_, tr = BWK["chockW"] / 2, BWK["chockH"] / 2, BWK["ringTube"]
    mid = (bw_pt(uc, vc) + bw_pt(uc, vc, True)) * 0.5; n_ = (bw_pt(uc, vc) - bw_pt(uc, vc, True)).normalized()
    td = (bw_pt(uc + 0.05, vc) - bw_pt(uc - 0.05, vc)); td = (td - n_ * td.dot(n_)).normalized(); up_ = n_.cross(td).normalized()
    if up_.y < 0: up_ = -up_
    cen = mid + n_ * BWK["ringOut"]; K, J = (30, 12) if cine else (12, 6)
    rings = []
    for k in range(K):
        ph = 2 * math.pi * k / K; c_ = cen + td * ((a_ + tr) * math.cos(ph)) + up_ * ((b_ + tr) * math.sin(ph))
        rd = (td * ((a_ + tr) * math.cos(ph)) + up_ * ((b_ + tr) * math.sin(ph))).normalized()
        # 鑄件：外側（朝外的半圈）略厚，頂部略高——照片上像從舷牆鼓出的「眼睛」
        sc = 1.0 + (0.12 * max(0.0, math.sin(ph)) if cine else 0.0)
        rings.append([mb.v(*(c_ + (rd * math.cos(2 * math.pi * j / J) + n_ * math.sin(2 * math.pi * j / J)) * tr * sc)) for j in range(J)])
    for k in range(K):
        ra, rb = rings[k], rings[(k + 1) % K]
        for j in range(J): mb.f((ra[j], rb[j], rb[(j + 1) % J], ra[(j + 1) % J]), "steel2")

def stem_hole(mb, cine):
    """艏柱正面中線圓孔（1/10 模型艦首正面：舷牆下方中線一個帶唇緣的圓孔；用途未查證，見 bow_refs.md §5）。"""
    SH = BW["stemHole"]; yh = deckY(ST[0][0]) + SH["dy"]; zh = stem_z(yh)
    e = 0.05; a_ = Vector((0, yh + e, stem_z(yh + e))); b_ = Vector((0, yh - e, stem_z(yh - e)))
    tg = (a_ - b_).normalized(); n_ = Vector((1, 0, 0)).cross(tg).normalized()   # 艏柱線的法線（朝前下）
    if n_.z > 0: n_ = -n_
    c0 = Vector((0, yh, zh)); K = 28 if cine else 12
    r0, rr = SH["r"], SH["rim"]
    prof = ([(-0.55, r0), (0.06, r0), (0.12, r0 + 0.04), (0.14, (r0 + rr) / 2), (0.1, rr - 0.02), (-0.25, rr)] if cine else [(-0.35, r0), (0.1, r0), (0.12, rr - 0.05), (-0.2, rr)])
    u_ = Vector((1, 0, 0)); v_ = n_.cross(u_).normalized()
    R_ = [[mb.v(*(c0 + n_ * t + (u_ * math.cos(2 * math.pi * k / K) + v_ * math.sin(2 * math.pi * k / K)) * r)) for k in range(K)] for t, r in prof]
    for i in range(len(R_) - 1):
        for k in range(K):
            k1 = (k + 1) % K; mb.f((R_[i][k], R_[i][k1], R_[i + 1][k1], R_[i + 1][k]), "steel2" if i else "dark")
    cc = mb.v(*(c0 + n_ * -0.55))
    for k in range(K): mb.f((cc, R_[0][(k + 1) % K], R_[0][k]), "dark")

def deck_bead(mb, cine):
    """甲板緣舷縁材（1/10 模型：艦首舷牆底下一道凸緣，沿甲板緣往後）。圓截面（半徑 r）一半埋進外板；艏端正面兩舷在中線接起來，一條連續掃掠。"""
    BD = BW["bead"]; r_ = BD["r"]; J = 8 if cine else 4
    zs = []; z = ST[0][0] + 0.05
    while z < BD["z1"]: zs.append(z); z += (0.25 if z < -126 else 0.6) if cine else (0.6 if z < -126 else 2.0)
    zt = ST[0][0]; yt = deckY(zt) + BD["dy"]; hw = hb(zt + 0.05, yt)
    for sg in (-1, 1):
        path = [Vector((sg * hw * k / 5, yt, zt - 0.035 - 0.04 * (1 - (k / 5) ** 2))) for k in range(5)]
        for z in zs:
            yb = deckY(z) + BD["dy"]; p0, nn = hull_pt(sg, z, yb)
            f_ = min(1.0, (BD["z1"] - z) / 4.0); path.append(p0 + nn * (0.03 * f_ - 0.04))
        sweep(mb, path, [(r_ * math.cos(2 * math.pi * j / J), r_ * math.sin(2 * math.pi * j / J)) for j in range(J)], "steel2", True)

# ---- 菊花紋章（十六八重表菊：表 16 瓣＋裏 16 瓣＋中心圓；直徑 1.0 m＝2016 呉市潜水調査雷射量測；位置＝艏柱頭舷牆正面中央，Alexpl 平面圖艏端凸出約 0.15 m 的金色件）----
# 材質 gold（金屬 1、粗糙 0.38）；凹處、瓣側、下半部鏽污用頂點色（乘法）
def kiku(mb, cine):
    R = BW["crest"]["d"] / 2; yc = deckY(ST[0][0]) + BW["crest"]["dy"]
    zf = ST[0][0] - BWK["lean"] * BW["crest"]["dy"] / BWK["h0"] - 0.01            # 舷牆外面（紋章背面）
    P_ = lambda r, th, h: (r * math.cos(th), yc + r * math.sin(th), zf - h)          # 局部：半徑、角度、離背面的高度（往 −z）
    TAR = lambda y: (0.93, 0.89, 0.8) if y < yc - 0.25 * R else (1.0, 1.0, 1.0)       # 下半部：雨水鏽污（偏綠褐）
    def tint(fc, k, y=yc):
        t_ = TAR(y); mb.tint(fc, (k * t_[0], k * t_[1], k * t_[2]))
    if not cine:   # 遊戲：扇形圓盤＋花瓣起伏（約 250 面）
        N = 48; ctr = mb.v(*P_(0, 0, 0.14)); ou = []; mid = []; bk = []
        for k in range(N):
            th = math.pi / 2 + 2 * math.pi * k / N; f_ = ((th - math.pi / 2) * 16 / (2 * math.pi)) % 1.0; f_ = min(f_, 1 - f_)   # 0＝表瓣中線
            ro = R * (0.9 + 0.1 * math.sqrt(max(0.0, 1 - (2 * f_ / 0.7) ** 2)))
            ou.append(mb.v(*P_(ro, th, 0.09))); bk.append(mb.v(*P_(R * 0.98, th, 0.0))); mid.append(mb.v(*P_(R * 0.55, th, 0.12 if f_ < 0.25 else 0.095)))
        for k in range(N):
            k1 = (k + 1) % N; y_ = yc + R * math.sin(math.pi / 2 + 2 * math.pi * k / N)
            tint(mb.f((bk[k], bk[k1], ou[k1], ou[k]), "gold"), 0.62, y_)
            f_ = (k % 3); tint(mb.f((ou[k], ou[k1], mid[k1], mid[k]), "gold"), 0.95 if f_ == 0 else 0.8, y_)
            tint(mb.f((mid[k], mid[k1], ctr), "gold"), 1.0, y_)
        return
    ground = []; Ng = 64
    for k in range(Ng): ground.append(mb.v(*P_(R, 2 * math.pi * k / Ng, 0.045)))
    gc = mb.v(*P_(0, 0, 0.045)); back_ = [mb.v(*P_(R, 2 * math.pi * k / Ng, 0.0)) for k in range(Ng)]
    for k in range(Ng):
        y_ = yc + R * math.sin(2 * math.pi * k / Ng)
        tint(mb.f((ground[(k + 1) % Ng], ground[k], gc), "gold"), 0.5, y_)                       # 瓣間底面（暗）
        tint(mb.f((back_[k], back_[(k + 1) % Ng], ground[(k + 1) % Ng], ground[k]), "gold"), 0.6, y_)   # 外緣側面
    def petal(th, r0, r1, w0, h0, hr, kt, nr, ns):
        sw = math.sin(w0); rho = r1 * sw / (1 + sw); d = Vector((math.cos(th), math.sin(th))); p = Vector((-math.sin(th), math.cos(th)))
        def hw(r): return r * sw if r < r1 - rho else min(r * sw, math.sqrt(max(0.0, rho * rho - (r - (r1 - rho)) ** 2)))
        ts = [1 - (1 - i / nr) ** 1.35 for i in range(nr + 1)]
        G_ = []
        for t in ts:
            r = r0 + (r1 - r0) * t; row = []
            for j in range(ns + 1):
                s = -1 + 2 * j / ns; q = d * r + p * (s * hw(r) * 0.98)
                h = h0 + hr * (1 - s * s) ** 0.8 - 0.012 * t
                row.append((mb.v(q.x, yc + q.y, zf - h), s, t, q.y))
            G_.append(row)
        for i in range(nr):
            for j in range(ns):
                a, b, c, e = G_[i][j], G_[i][j + 1], G_[i + 1][j + 1], G_[i + 1][j]
                s_ = (a[1] + b[1]) / 2; t_ = (a[2] + e[2]) / 2
                tint(mb.f((a[0], e[0], c[0], b[0]), "gold"), kt * (0.86 + 0.14 * (1 - s_ * s_)) * (1 - 0.06 * t_), yc + a[3])
        edge = [G_[i][0] for i in range(nr + 1)] + [G_[nr][j] for j in range(1, ns + 1)] + [G_[i][ns] for i in range(nr - 1, -1, -1)]
        lo = []
        for e_ in edge: g = Gm(e_[0].co); lo.append(mb.v(g[0], g[1], zf - 0.045))   # 瓣側壁底緣（落到瓣間底面）
        for k in range(len(edge) - 1): tint(mb.f((edge[k][0], edge[k + 1][0], lo[k + 1], lo[k]), "gold"), 0.68, yc + edge[k][3])
    for k in range(16):   # 裏瓣（夾在表瓣之間，只露出瓣尖）
        petal(math.pi / 2 + 2 * math.pi * (k + 0.5) / 16, 0.32 * R, 0.975 * R, math.pi / 16 * 0.93, 0.07, 0.012, 0.74, 5, 4)
    for k in range(16):   # 表瓣
        petal(math.pi / 2 + 2 * math.pi * k / 16, 0.2 * R, 0.995 * R, math.pi / 16 * 0.97, 0.10, 0.03, 1.0, 9, 6)
    revolve(mb, [(0, 0.2 * R), (0.03, 0.2 * R), (0.05, 0.17 * R), (0.065, 0.1 * R), (0.072, 0.003)], (0, yc, zf - 0.1), (0, 0, -1), "gold", 16)   # 中心圓（略凸）
    revolve(mb, [(0.0, R + 0.035), (0.03, R + 0.035), (0.035, R + 0.005)], (0, yc, zf + 0.012), (0, 0, -1), "steel2", 24, False)   # 紋章座（略大一圈的底板）

# ---- 錨鏈孔（舷側）＋外凸緣、錨鏈管、收妥的主錨（霍爾型無桿錨：錨柄進錨鏈管、錨冠在孔下、兩爪貼艦體外張）----
BOL = BW.get("bolster")   # 錨唇／錨床（照片：錨冠與錨爪靠在錨鏈孔外的鑄造凸台上）
BT = BOL["t"] if BOL else 0.0
def hawse_side(mb, sg, cine):
    K = 24 if cine else 12; az, ay = 0.5, 0.85   # 孔：斜交艦體的錨鏈管（內徑約 0.96 m）在外板上的橢圓
    def ring(sc, off): return [hull_pt(sg, ZA + az * sc * math.cos(2 * math.pi * k / K), YA + ay * sc * math.sin(2 * math.pi * k / K), off)[0] for k in range(K)]
    # 鑄造外唇（艦首細節第三輪：加厚加寬——厚 0.13→0.24 m、外緣 1.36→1.5 倍孔徑，唇頂圓弧）
    prof = [(1.0, 0.03), (1.03, 0.16), (1.1, 0.23), (1.2, 0.245), (1.32, 0.2), (1.42, 0.09), (1.5, 0.0)] if cine else [(1.0, 0.1), (1.18, 0.2), (1.45, 0.0)]
    if HW.get("bell"):   # 第 5 輪：喇叭狀外唇（外伸姿態的錨柄斜著進孔）：唇口往外翻、內緣圓弧擴大，孔口有效徑 ×bell
        b_ = HW["bell"]
        prof = ([(1.0, -0.05), (1.04, 0.1), (1.0 + 0.25 * b_, 0.24), (1.0 + 0.45 * b_, 0.3), (1.0 + 0.62 * b_, 0.27), (1.0 + 0.76 * b_, 0.15), (1.0 + 0.86 * b_, 0.04), (1.0 + 0.9 * b_, 0.0)] if cine
                else [(1.0, 0.05), (1.0 + 0.4 * b_, 0.28), (1.0 + 0.9 * b_, 0.0)])
    if BOL:   # 錨唇／錨床：孔周圍的鑄造凸台（下方延伸成錨床），外緣斜角收到外板；錨鏈孔外唇坐在凸台上
        a0, bt_, bb_ = BOL["w"] / 2, BOL["h"] * BOL.get("up", 0.38), BOL["h"] * (1 - BOL.get("up", 0.38))
        def pad_ring(sc, off, inner=False):
            pts = []
            for k in range(K):
                ph = 2 * math.pi * k / K; c, s_ = math.cos(ph), math.sin(ph)
                ce, se = math.copysign(abs(c) ** 0.6, c), math.copysign(abs(s_) ** 0.6, s_)   # 圓角方形
                if inner: dz, dy = az * 1.5 * c, ay * 1.5 * s_
                else: dz, dy = a0 * sc * ce, (bt_ if s_ > 0 else bb_) * sc * se
                pts.append(hull_pt(sg, ZA + dz, YA + dy, off)[0])
            return pts
        PR = [pad_ring(1.0, -0.03), pad_ring(0.985, BT * 0.55), pad_ring(0.955, BT * 0.88), pad_ring(0.9, BT), pad_ring(0, BT, True)] if cine else [pad_ring(1.0, -0.03), pad_ring(0.92, BT), pad_ring(0, BT, True)]
        pr = [[mb.v(*p) for p in r_] for r_ in PR]
        for a, b in zip(pr, pr[1:]):
            for k in range(K):
                q = (a[k], a[(k + 1) % K], b[(k + 1) % K], b[k]); mb.f(q if sg > 0 else q[::-1], "steel")   # 錨床與外板同色（v0.43 淺灰 steel2 太搶眼）
        prof = [(sc, off + BT) for sc, off in prof]; prof[-1] = (prof[-1][0], BT)
    rr = [[mb.v(*p) for p in ring(sc, off)] for sc, off in prof]
    for a, b in zip(rr, rr[1:]):
        for k in range(K):
            q = (a[k], a[(k + 1) % K], b[(k + 1) % K], b[k]); mb.f(q if sg > 0 else q[::-1], "steel")
    c0 = mb.v(*hull_pt(sg, ZA, YA, 0.02 + BT)[0]); r0 = rr[0]
    if BOL:   # 錨鏈管內壁（往內退 0.6 m 才是深色底）
        r1 = [mb.v(*p) for p in ring(1.0, BT - 0.6)]
        for k in range(K): q = (r0[k], r0[(k + 1) % K], r1[(k + 1) % K], r1[k]); mb.f(q if sg > 0 else q[::-1], "dark")
        c0 = mb.v(*hull_pt(sg, ZA, YA, BT - 0.6)[0]); r0 = r1
    for k in range(K): q = (c0, r0[(k + 1) % K], r0[k]); mb.f(q if sg > 0 else q[::-1], "dark")
def _sect(c, ax, ay, w, t, n=8, e=0.35):
    """斷面環：中心 c、寬向 ax（寬 w）、厚向 ay（厚 t），超橢圓（e 越小越方）。"""
    out = []
    for k in range(n):
        ph = 2 * math.pi * (k + 0.5) / n; cc, ss = math.cos(ph), math.sin(ph)
        out.append(c + ax * (w / 2 * math.copysign(abs(cc) ** e, cc)) + ay * (t / 2 * math.copysign(abs(ss) ** e, ss)))
    return out
def anchor(mb, sg, cine):
    """主錨（15 t 霍爾型無桿錨，全高 5.47 m、全幅 2.83 m＝呉市複製錨；外形依 Bsyamato 主錨圖）收妥在錨鏈孔：
    錨柄（方截面）沿錨鏈管軸伸出孔外 AN["out"] m 到錨冠，錨冠＋兩爪是一體鑄件，繞錨冠銷軸轉 AN["fluke"]° 讓爪尖靠上錨床。
    局部座標：X＝銷軸（沿艦體表面、垂直錨柄）、Y＝錨冠→爪尖、Z＝外法線。最後把所有頂點推出錨床表面外（不吃進艦體）。
    v0.43：錨冠 1.6×0.48×0.55 m 的扁盒、爪厚 0.14–0.3、錨柄 0.36×0.3，貼著艦體很薄，照片上的「大而外凸、錨冠與兩爪清楚」沒有出來。"""
    AN = BW["anchor"]; v0 = len(mb.bm.verts)
    H0, nH = hull_pt(sg, ZA, YA); H0 = H0 + nH * BT; DM = Vector((sg * HW["deckX"], deckH(sg * HW["deckX"], HW["deckZ"]) + 0.25, HW["deckZ"]))
    us = (DM - H0).normalized()                                        # 錨鏈管軸（孔口 → 艦內，往上、往內、往後）
    us0 = us.copy()
    if AN.get("pose") == "ext":   # 第 5 輪：外伸姿態（1/10 模型 u3／u5／u6）——錨柄不沿錨鏈管軸：先在艦體切面內往前轉 yaw（錨冠往艦首、正面看在孔的內下方），
        #                           再繞銷軸往外擺 swing（錨冠離開艦體、爪尖離開錨床，正面看得到爪與錨柄之間的空隙）；錨柄進孔的偏角由喇叭狀外唇吃掉
        d_ = -us; c_ = d_.dot(nH); t_ = d_ - nH * c_; al_ = math.atan2(t_.length, c_); t_ = t_.normalized()   # 錨柄（孔→錨冠）與艦體法線的夾角 al_
        w_ = nH.cross(t_).normalized()
        if w_.z > 0: w_ = -w_                                             # 切面內朝艦首的方向
        ya_ = math.radians(AN.get("yaw", 0.0)); t2 = (t_ * math.cos(ya_) + w_ * math.sin(ya_)).normalized()
        al2 = max(0.05, al_ - math.radians(AN.get("swing", 0.0)))          # swing：錨冠再往艦體法線方向擺（離艦體更遠）
        us = -(nH * math.cos(al2) + t2 * math.sin(al2)).normalized()
    bx = nH.cross(us).normalized()                                      # 錨冠銷軸（在艦體切面上、垂直錨柄）
    ps = math.radians(AN.get("roll", 0.0)); bx = (bx * math.cos(ps) + us.cross(bx) * math.sin(ps)).normalized()   # 繞錨柄轉 ψ：一爪靠錨床、一爪離開艦體（照片上錨明顯外凸、有立體感）
    if AN.get("pin"):   # 第 5 輪外伸姿態：銷軸（錨冠長向）指定方向（外舷為正）——1/10 模型正面看錨的長向由外上到內下約 30°、錨面大致朝前，看得到爪與錨柄之間的空隙
        tg_ = Vector((sg * AN["pin"][0], AN["pin"][1], AN["pin"][2])); bx = (tg_ - us * tg_.dot(us)).normalized()
    ph = math.radians(AN.get("fluke", 16.0)); ny = bx.cross(us).normalized()
    if ny.dot(nH) < 0: ny = -ny
    fy = (us * math.cos(ph) + ny * math.sin(ph)).normalized()          # 爪的方向：錨柄方向往外轉 φ（爪尖落在錨床上）
    fz = bx.cross(fy).normalized()
    if fz.dot(nH) < 0: fz = -fz
    C = H0 - us * AN.get("out", 1.3)                                    # 錨冠中心
    if os.environ.get("ANC_DBG"): print("ANCDBG", sg, [round(v, 3) for v in H0], "nH", [round(v, 3) for v in nH], "us", [round(v, 3) for v in us], "us0", [round(v, 3) for v in us0], "bx", [round(v, 3) for v in bx], "fz", [round(v, 3) for v in fz])
    L = lambda x, y, z: C + bx * x + fy * y + fz * z
    m = "anchor" if "anchor" in P["colors"] else "chain"
    NS = 10 if cine else 4
    # 錨冠：一塊倒角方塊（沿銷軸 2.3、沿爪 0.72、厚 0.84 m），兩端收窄；底緣較寬（Bsyamato 圖的冠底）；兩面各一對翻轉掌（tripping palm）
    cr = [(-0.5, oct_ring(1.8, 0.74, 0.26 if cine else 0.0)), (-0.38, oct_ring(2.05, 0.94, 0.3 if cine else 0.0)), (0.3, oct_ring(2.0, 0.94, 0.3 if cine else 0.0)), (0.44, oct_ring(1.6, 0.78, 0.24 if cine else 0.0))]
    loft(mb, [[mb.v(*L(x_, y, z_)) for x_, z_ in pts] for y, pts in cr], m)
    if cine:   # 銷軸端（錨冠兩面圓凸）、翻轉掌、錨冠兩面加強筋
        for s_ in (-1, 1): cyl(mb, tuple(L(0, 0.02, s_ * 0.47)), tuple(L(0, 0.02, s_ * 0.55)), 0.21, m, 14)
        for s_ in (-1, 1):
            for xx in (-0.68, 0.68):
                loft(mb, [[mb.v(*L(xx + dx_, y_, s_ * (0.47 + dz_))) for dx_, dz_ in ((-0.15, 0), (0.15, 0), (0.11, h_), (-0.11, h_))] for y_, h_ in ((-0.36, 0.2), (0.12, 0.04))], m)
            for xx in (-0.36, 0.36): obox(mb, L(xx, -0.04, s_ * 0.48), (bx, fy, fz), (0.08, 0.7, 0.06), m)
    # 兩爪：沿 Y 放樣，寬（X）、厚（Z）沿長度變化；爪面向外張 12°（外緣低）、整片略外移
    TT = [0.0, 0.12, 0.3, 0.5, 0.66, 0.8, 0.9, 0.97, 1.0] if cine else [0.0, 0.45, 0.85, 1.0]
    W_ = lambda t: 0.55 + 0.27 * math.sin(math.pi * t / 0.72) if t < 0.72 else max(0.04, 0.55 * ((1 - t) / 0.28) ** 0.8)   # 爪寬：根部 0.55 → 爪掌 0.82 → 爪尖（爪外緣全幅約 2.6 m）
    TH = lambda t: 0.48 - 0.32 * t
    for s_ in (-1, 1):
        rings = []
        for t in TT:
            y = 0.38 + 1.75 * t; cx = s_ * (0.86 + 0.06 * t); tl = math.radians(12) * s_
            ax_ = bx * math.cos(tl) - fz * math.sin(tl); az_ = fz * math.cos(tl) + bx * math.sin(tl)
            c_ = L(cx, y, -0.05 * t)
            rings.append([mb.v(*p) for p in _sect(c_, ax_, az_, W_(t), max(0.06, TH(t)), NS, 0.3 if cine else 1.0)])
        loft(mb, rings, m)
        if cine:   # 爪背中脊（鑄件稜）
            sweep(mb, [L(s_ * (0.86 + 0.06 * t), 0.38 + 1.75 * t, (TH(t) / 2 + 0.02) * 1.0 - 0.05 * t) for t in (0.05, 0.35, 0.65, 0.88)], [(-0.05, 0), (0.05, 0), (0, 0.05)], m, True, fz)
    # 推出錨床：每個頂點與艦體表面（＋錨床厚＋2 cm）比，吃進去就沿 x 推出
    mb.bm.verts.ensure_lookup_table()
    for v in mb.bm.verts[v0:]:
        g = Gm(v.co); hx = hb(g[2], g[1]); nx_ = hull_pt(sg, g[2], g[1])[1]
        lim = hx + (BT + 0.02) / max(0.3, abs(nx_.x))
        if g[0] * sg < lim: v.co = B(sg * lim, g[1], g[2])
    # 錨柄（推出步驟之後建，才能伸進錨鏈管）：方截面（倒角），自錨冠沿錨鏈管軸伸進孔內 1.2 m
    sx_ = bx; sz_ = us.cross(bx).normalized()
    if sz_.dot(nH) < 0: sz_ = -sz_
    sh = [C + us * d for d in (-0.1, AN.get("out", 1.3) + (1.2 if us.dot(us0) > 0.995 else AN.get("inPipe", 0.75)))]   # 外伸姿態：錨柄與管軸有偏角，只伸進孔內 0.75 m（不穿出管壁）
    loft(mb, [[mb.v(*p) for p in _sect(c_, sx_, sz_, 0.4, 0.4, 8, 0.25 if cine else 1.0)] for c_ in sh], m)
    if cine:   # 錨柄進錨冠處的頸圈
        revolve(mb, [(0, 0.29), (0.12, 0.29), (0.16, 0.25)], tuple(C + us * 0.3), tuple(us), m, 12, False)
def deck_mouth(mb, sg, cine):
    """錨鏈管甲板口：凸出甲板的橢圓鑄造口（大和ミュージアム：大和的錨鏈管上端凸出甲板；Alexpl 平面 z −120.5…−124.5、x ±3.3…±6.5）。"""
    K = 32 if cine else 12; cx, cz = sg * HW["deckX"], HW["deckZ"]; Lz, Lx, Hh = HW["lensL"] / 2, HW["lensW"] / 2, HW["lensH"]
    def ring(sc, h, dz=0.0): return [mb.v(cx + Lx * sc * math.sin(2 * math.pi * k / K), deckH(cx + Lx * sc * math.sin(2 * math.pi * k / K), cz + dz + Lz * sc * math.cos(2 * math.pi * k / K)) + h, cz + dz + Lz * sc * math.cos(2 * math.pi * k / K)) for k in range(K)]
    prof = ([(1.0, -0.03), (0.97, 0.1), (0.86, 0.28), (0.7, Hh * 0.97), (0.6, Hh), (0.53, Hh - 0.04)] if cine else [(1.0, -0.03), (0.75, Hh * 0.9), (0.56, Hh)])
    rr = [ring(sc, h) for sc, h in prof]
    for a, b in zip(rr, rr[1:]):
        for k in range(K): mb.f((a[k], a[(k + 1) % K], b[(k + 1) % K], b[k]) if sg > 0 else (b[k], b[(k + 1) % K], a[(k + 1) % K], a[k]), "steel2")
    fl = ring(0.5, 0.12, 0.15); c_ = mb.v(cx, deckH(cx, cz) + 0.08, cz + 0.15)
    for k in range(K):
        mb.f((rr[-1][k], rr[-1][(k + 1) % K], fl[(k + 1) % K], fl[k]) if sg > 0 else (fl[k], fl[(k + 1) % K], rr[-1][(k + 1) % K], rr[-1][k]), "dark")
        mb.f((fl[k], fl[(k + 1) % K], c_) if sg > 0 else (c_, fl[(k + 1) % K], fl[k]), "dark")

# ---- 錨鏈（甲板口 → 制鎖器 → 揚錨機鏈輪繞半圈 → 錨鎖管）：Alexpl 平面的鏈道 x ±4.6…5.4、揚錨機 z −88.7、錨鎖管 z −92.6；1/10 模型同配置 ----
def chain_path(sg):
    G = BW["gypsy"]; NV = BW["navel"]; gz, gx, rg = G[0], sg * G[1], G[2]
    p = [Vector((sg * HW["deckX"], deckH(sg * HW["deckX"], HW["deckZ"]) + 0.22, HW["deckZ"] + 0.35))]
    for z, x in BW["chain"][1:]:
        p.append(Vector((sg * x, deckH(sg * x, z) + 0.17, z)))
    for k in range(13):                                       # 鏈輪（垂直軸）外側進、繞艦艉側半圈、內側出
        a = math.pi * k / 12; x = gx + sg * rg * math.cos(a); z = gz + rg * math.sin(a)
        p.append(Vector((x, deckY(z) + 0.8, z)))
    p.append(Vector((sg * (NV[1] + 0.25), deckY(NV[0] + 1.2) + 0.55, NV[0] + 1.2)))
    p.append(Vector((sg * NV[1], deckY(NV[0]) + 0.3, NV[0])))
    p.append(Vector((sg * NV[1], deckY(NV[0]) - 0.6, NV[0])))
    # 往鏈輪的爬升：最後一個甲板點到鏈輪入口之間補兩點
    i0 = len(BW["chain"]); a0, b0 = p[i0 - 1], p[i0]
    p[i0:i0] = [a0 + (b0 - a0) * 0.45 + Vector((0, 0.1, 0)), a0 + (b0 - a0) * 0.8 + Vector((0, 0.45, 0))]
    return p
def resample(path, step):
    out = [(path[0], (path[1] - path[0]).normalized())]; d = 0.0; i = 0; cur = path[0].copy()
    acc = 0.0
    seg = [(path[k], path[k + 1]) for k in range(len(path) - 1)]; Ltot = sum((b - a).length for a, b in seg)
    s = step
    while s < Ltot:
        r = s
        for a, b in seg:
            l_ = (b - a).length
            if r <= l_: out.append((a + (b - a) * (r / l_), (b - a).normalized())); break
            r -= l_
        s += step
    return out
def chain(mb, sg, cine):
    pts = resample(chain_path(sg), 0.4 if cine else 0.6)   # 稽核：遊戲版鏈環間距 0.8→0.6（0.72 m 長的鏈環原本彼此不相接，鏈條斷成一節一節）
    for i, (c, t) in enumerate(pts):
        side = t.cross(Vector((0, 1, 0))); side = side.normalized() if side.length > 1e-3 else Vector((1, 0, 0)); upv = side.cross(t).normalized()
        w = upv if i % 2 else side   # 平放／立放交錯
        if cine:   # 有檔錨鏈（d≈0.1 m：長 0.6、寬 0.36、鏈條半徑 0.05、中間橫檔）
            K = 8; ring = [c + t * (0.25 * math.cos(2 * math.pi * k / K)) + w * (0.13 * math.sin(2 * math.pi * k / K)) for k in range(K)]
            for k in range(K):
                a, b = ring[k], ring[(k + 1) % K]; ax = (b - a).normalized(); n1 = ax.cross(w).normalized()
                tri_a = [mb.v(*(a + (n1 * math.cos(2 * math.pi * j / 3) + w * math.sin(2 * math.pi * j / 3)) * 0.05)) for j in range(3)]
                tri_b = [mb.v(*(b + (n1 * math.cos(2 * math.pi * j / 3) + w * math.sin(2 * math.pi * j / 3)) * 0.05)) for j in range(3)]
                for j in range(3): mb.f((tri_a[j], tri_a[(j + 1) % 3], tri_b[(j + 1) % 3], tri_b[j]), "chain")
            obox(mb, c, (w, t, w.cross(t)), (0.2, 0.05, 0.05), "chain")
        else:
            obox(mb, c + Vector((0, 0.02, 0)), (side, upv, t), (0.5, 0.16, 0.72) if i % 2 == 0 else (0.16, 0.5, 0.72), "chain")
def stopper(mb, sg, cine):
    z = BW["stopperZ"]; x = sg * next(x_ for z_, x_ in BW["chain"] if z_ == z); y = deckH(x, z)
    if not cine: box(mb, (x, y + 0.25, z), (0.95, 0.5, 1.5), "steel2"); return
    blk(mb, (x, y, z), 1.1, 0.12, 1.9, "steel2", 0.1)                                   # 底座
    for s_ in (-1, 1): box(mb, (x + s_ * 0.33, y + 0.38, z), (0.14, 0.55, 1.6), "steel2")  # 兩側頰板
    cyl(mb, (x - 0.42, y + 0.62, z - 0.45), (x + 0.42, y + 0.62, z - 0.45), 0.07, "dark", 8)   # 鉸軸
    cyl(mb, (x, y + 0.62, z - 0.45), (x, y + 0.3, z + 0.25), 0.07, "dark", 6)                  # 壓鏈桿（扣住鏈環）
    box(mb, (x, y + 0.27, z + 0.3), (0.42, 0.12, 0.18), "dark")
    a = Vector((x, deckH(x, -119.3) + 0.25, -119.3))
    for ex, zz in ((6.7, -112.5), (3.5, -115.5)):   # 錨固定索（鋼索＋螺旋扣 → 甲板眼板；Alexpl 平面兩條細線）
        ex *= sg; ey = deckH(ex, zz); b = Vector((ex, ey + 0.08, zz))
        m_ = (a + b) / 2; cyl(mb, tuple(a), tuple(b), 0.03, "dark", 4, False); cyl(mb, tuple(m_ - (b - a).normalized() * 0.3), tuple(m_ + (b - a).normalized() * 0.3), 0.07, "dark", 6)
        cyl(mb, (ex, ey, zz), (ex, ey + 0.1, zz), 0.14, "steel2", 8)
def gypsy(mb, sg, cine):
    gz, gx = BW["gypsy"][0], sg * BW["gypsy"][1]; y = deckY(gz); S = 1.75 if cine else 1.0
    cyl(mb, (gx, y - 0.05, gz), (gx, y + 0.08, gz), 1.25, "steel2", 16)
    revolve(mb, [(0, 0.95), (0.35, 0.95), (0.42, 0.72), (0.62, 0.72), (0.68, 1.0), (0.76, 1.0), (0.8, 0.7), (0.92, 0.7), (0.96, 1.0), (1.04, 1.0), (1.1, 0.6), (1.32, 0.5), (1.4, 0.05)] if cine else
            [(0, 0.95), (0.42, 0.72), (0.7, 1.0), (1.04, 1.0), (1.4, 0.05)], (gx, y + 0.08, gz), (0, 1, 0), "steel2", 18)
    if cine:
        for k in range(10): a = 2 * math.pi * k / 10; box(mb, (gx + 0.86 * math.cos(a), y + 0.88, gz + 0.86 * math.sin(a)), (0.16, 0.2, 0.16), "dark", -a)   # 鏈輪齒（whelps）
        revolve(mb, [(0, 1.02), (0.13, 1.02)], (gx, y + 0.3, gz), (0, 1, 0), "dark", 18, False)        # 煞車帶
        ax_ = Vector((-sg * 0.55, 0, -0.85)).normalized(); p0 = Vector((gx, y + 0.37, gz)) + ax_ * 1.0
        cyl(mb, tuple(p0), tuple(p0 + ax_ * 1.3), 0.06, "dark", 6)                                         # 煞車桿
        q = p0 + ax_ * 1.3; cyl(mb, (q.x, y, q.z), (q.x, y + 0.95, q.z), 0.07, "steel2", 6)                  # 手輪柱
        pts_ = [(q.x + 0.35 * math.cos(2 * math.pi * k / 12), y + 1.0, q.z + 0.35 * math.sin(2 * math.pi * k / 12)) for k in range(12)]
        for k in range(12): cyl(mb, pts_[k], pts_[(k + 1) % 12], 0.025, "dark", 4, False)
def navel(mb, sg, cine):
    nz, nx = BW["navel"][0], sg * BW["navel"][1]; y = deckY(nz)
    revolve(mb, [(0, 0.62), (0.06, 0.62), (0.1, 0.46), (0.38, 0.44), (0.44, 0.52), (0.48, 0.5)] if cine else [(0, 0.62), (0.08, 0.5), (0.45, 0.5)], (nx, y - 0.02, nz), (0, 1, 0), "steel2", 16, False)
    cyl(mb, (nx, y + 0.3, nz), (nx, y + 0.31, nz), 0.44, "dark", 14)
def capstan(mb, cine):
    cz, cx = BW["capstan"]; y = deckY(cz)
    if cine: blk(mb, (cx, y, cz + 0.4), 3.4, 0.04, 4.2, "steel2", 0.3)          # 1/10 模型：絞盤下一片稍高的鋼板
    revolve(mb, ([(0, 1.0), (0.08, 1.0), (0.12, 0.62), (0.45, 0.5), (0.8, 0.56), (0.9, 0.7), (1.0, 0.7), (1.08, 0.3), (1.12, 0.03)] if cine else
                 [(0, 1.0), (0.12, 0.6), (0.8, 0.55), (1.0, 0.7), (1.12, 0.03)]), (cx, y + 0.04, cz), (0, 1, 0), "steel2", 16)
    if cine:
        for k in range(8): a = 2 * math.pi * k / 8; box(mb, (cx + 0.55 * math.cos(a), y + 0.5, cz + 0.55 * math.sin(a)), (0.1, 0.62, 0.1), "steel2", -a)   # 絞纜齒
        for k in range(8): a = 2 * math.pi * (k + 0.5) / 8; box(mb, (cx + 0.6 * math.cos(a), y + 1.0, cz + 0.6 * math.sin(a)), (0.16, 0.12, 0.16), "dark", -a)   # 絞桿插孔
def bitt(mb, x, z, cine):
    y = deckH(x, z)
    if cine: box(mb, (x, y + 0.04, z), (0.75, 0.08, 1.55), "steel2")
    for dz in (-0.45, 0.45):
        cyl(mb, (x, y, z + dz), (x, y + 0.7, z + dz), 0.22, "dark", 8)
        if cine: cyl(mb, (x, y + 0.7, z + dz), (x, y + 0.78, z + dz), 0.29, "dark", 10); cyl(mb, (x, y + 0.3, z + dz), (x, y + 0.36, z + dz), 0.25, "dark", 10)
def jackstaff(mb, cine):
    J = BW["jack"]; z = J["z"]; y = deckH(0, z)
    cyl(mb, (0, y - 0.05, z), (0, y + 0.3, z), 0.16, "steel2", 8)
    cyl(mb, (0, y, z), (0, y + J["h"], z), 0.085, "dark", 8, True, 0.045)       # 旗桿（Alexpl：艏端後 1.6 m、甲板上約 5.4 m、垂直）
    cyl(mb, (0, y + J["h"], z), (0, y + J["h"] + 0.12, z), 0.07, "dark", 6)
    for s_ in (-1, 1):   # V 形斜撐：舷牆頂（x ±1.9）→ 旗桿 2.9 m 處（Alexpl 平面 V 字、側面斜撐）
        u = min(range(len(BWP)), key=lambda k: abs(BWP[k][0] - s_ * J["strutX"])); uu = BWS[u]
        a = bw_pt(uu, bw_h(uu) - 0.05) * 0.5 + bw_pt(uu, bw_h(uu) - 0.05, True) * 0.5
        cyl(mb, tuple(a), (0, y + J["strutDy"], z), 0.04, "dark", 5)
JACK_TOP = (0, deckH(0, BW["jack"]["z"]) + BW["jack"]["h"], BW["jack"]["z"])
BOW_BITTS = []
for z_, x_, kind in BW["bitts"]:
    for sg in (-1, 1): BOW_BITTS.append((sg * (x_ if kind == "c" else halfDeck(z_) - 0.9), z_))
def rope_coil(mb, c, r0=0.42, turns=5, d=0.045, m="rope"):
    """捲纜（平放的繩圈，平面螺旋往外繞＋最上一圈略高）。"""
    x0, y0, z0 = c; K = 14; pts = []
    for i in range(turns * K + 1):
        a = 2 * math.pi * i / K; r = r0 * (0.55 + 0.45 * i / (turns * K)); pts.append((x0 + r * math.cos(a), y0 + d + 0.6 * d * (i // K), z0 + r * math.sin(a)))
    for p0, p1 in zip(pts, pts[1:]): cyl(mb, p0, p1, d, m, 4, False)
def deck_items(mb, cine):
    """艦首細節第三輪（u7、Alexpl 平面）：艦首甲板的小物——艙口帆布罩（Alexpl 艙口畫成褐色方塊）、左舷小天窗、繫纜樁旁的捲纜。"""
    hz, hx = -86.6, 0.0; y = deckY(hz) + 0.4
    if cine:   # 帆布罩：比艙口大一圈、四邊垂下、頂面微鼓、四邊各兩道綁繩
        W_, L_ = 2.9, 2.5; N_ = 6
        top = [[mb.v(hx - W_ / 2 + W_ * i / N_, y + 0.06 + 0.06 * math.sin(math.pi * i / N_) * math.sin(math.pi * j / N_), hz - L_ / 2 + L_ * j / N_) for j in range(N_ + 1)] for i in range(N_ + 1)]
        for i in range(N_):
            for j in range(N_): mb.f((top[i][j], top[i][j + 1], top[i + 1][j + 1], top[i + 1][j]), "canvas")
        ring = [top[i][0] for i in range(N_ + 1)] + [top[N_][j] for j in range(1, N_ + 1)] + [top[i][N_] for i in range(N_ - 1, -1, -1)] + [top[0][j] for j in range(N_ - 1, 0, -1)]
        low = []
        for v in ring:
            g = Gm(v.co); dx, dz = g[0] - hx, g[2] - hz; f_ = 1.07; low.append(mb.v(hx + dx * f_, deckY(hz) + 0.12, hz + dz * f_))
        for k in range(len(ring)): k1 = (k + 1) % len(ring); mb.f((ring[k], ring[k1], low[k1], low[k]), "canvas")
        for sx in (-0.7, 0.7):
            for sz in (-1, 1): cyl(mb, (hx + sx, y + 0.1, hz + sz * L_ / 2 * 1.02), (hx + sx * 1.05, deckY(hz) + 0.03, hz + sz * (L_ / 2 * 1.07 + 0.25)), 0.02, "rope", 3, False)
            for sz in (-1, 1): cyl(mb, (hx + sz * W_ / 2 * 1.02, y + 0.1, hz + sx * 0.8), (hx + sz * (W_ / 2 * 1.07 + 0.25), deckY(hz) + 0.03, hz + sx * 0.82), 0.02, "rope", 3, False)
    sx_, sz_ = -4.96, -85.5; ys = deckH(sx_, sz_)                       # 左舷小天窗（Alexpl 平面：鋼／木甲板分界前左舷一個圓角長方形）
    blk(mb, (sx_, ys, sz_), 1.0, 0.5, 1.6, "steel2", 0.35, 0.06)
    if cine:
        box(mb, (sx_, ys + 0.52, sz_), (0.7, 0.03, 1.2), "glass"); box(mb, (sx_ + 0.42, ys + 0.45, sz_), (0.06, 0.08, 1.0), "dark")
        for x_, z_, rr_ in ((1.0, -120.6, 0.42), (-1.0, -120.6, 0.42), (6.2, -100.4, 0.48), (-6.2, -100.4, 0.48), (7.0, -62.0, 0.45), (-7.0, -62.0, 0.45)):   # 捲纜：中線繫纜樁後、舷側繫纜樁內側
            rope_coil(mb, (x_ if abs(x_) < 3 else math.copysign(halfDeck(z_) - 2.4, x_), deckH(x_, z_), z_), rr_)
def bow_parts(mb, cine):
    bulwark(mb, cine); kiku(mb, cine); jackstaff(mb, cine); capstan(mb, cine); deck_items(mb, cine)
    if "stemHole" in BW: stem_hole(mb, cine)
    if "bead" in BW: deck_bead(mb, cine)
    for sg in (-1, 1):
        hawse_side(mb, sg, cine); anchor(mb, sg, cine); deck_mouth(mb, sg, cine); chain(mb, sg, cine); stopper(mb, sg, cine); gypsy(mb, sg, cine); navel(mb, sg, cine)
    for x, z in BOW_BITTS: bitt(mb, x, z, cine)

# ---------------- 甲板配件：繫纜樁、通風口、導纜器、艙口蓋（艦首的舷牆、紋章、錨、錨鏈、揚錨機、絞盤、旗桿見上 bow_parts） ----------------
mb = MB()
bow_parts(mb, CINE)
for sg in (-1, 1):
    for z in (-40.0, -2.0, 34.5, 70.0, 92.0, 116.0):                            # 繫纜樁（艦首段改在 bow_parts：Alexpl z −122.1 中線兩側、−102、−63.5 舷側；v0.40 的 −108、−86 移除）
        x = sg * (halfDeck(z) - 1.0); y = deckY(z)
        for dz in (-0.45, 0.45): cyl(mb, (x, y, z + dz), (x, y + 0.7, z + dz), 0.22, "dark", 8)
for z in (-110.0, -60.0, 60.0, 100.0):                                                         # 通風口（菇形頂）
    for sg in (-1, 1):
        xv = 6.6 if z == -110.0 else 4.0   # 艦首：−110 那對移到錨鏈道外側 x ±6.6（v0.40 的 x ±4 壓在錨鏈道上；1/10 模型兩條錨鏈之間沒有通風筒）
        cyl(mb, (sg * xv, deckY(z), z), (sg * xv, deckY(z) + 1.2, z), 0.45, "steel2", 10)
        revolve(mb, [(0, 0.5), (0.25, 0.75), (0.5, 0.62), (0.62, 0.05)], (sg * xv, deckY(z) + 1.15, z), (0, 1, 0), "steel2", 10)
# 導纜器（甲板邊緣，繫纜樁外側）、艙口蓋、天窗
for sg in (-1, 1):
    for z in (-111.8, -103.7, -42.0, 0.0, 33.5, 68.0, 90.0, 114.0, 126.0):   # 艦首：Alexpl 舷邊導索器 z −111.8、−103.7（v0.40 −112、−84）
        x = sg * (halfDeck(z) - 0.35); y = deckY(z)
        box(mb, (x, y + 0.3, z), (0.5, 0.6, 1.4), "steel2"); box(mb, (x, y + 0.36, z), (0.52, 0.3, 0.7), "dark")
for x, z, w, l in ((5.5, -66, 1.8, 2.4), (-5.5, -66, 1.8, 2.4), (9.0, -40, 1.6, 2.0), (-9.0, -40, 1.6, 2.0), (6.0, 66, 1.8, 2.4), (-6.0, 66, 1.8, 2.4),
                   (0.0, -86.6, 2.6, 2.2), (14.0, 56, 1.6, 2.0), (-14.0, 56, 1.6, 2.0), (2.5, 84, 1.6, 2.2), (-2.5, 84, 1.6, 2.2)):   # 艦首：鋼／木甲板分界中央的艙口（Alexpl、1/10 模型；v0.40 在 x ±3、z −88，與揚錨機重疊）
    blk(mb, (x, deckY(z) + 0.05, z), w, 0.35, l, "steel2", 0.2, 0.08)
    box(mb, (x + (w / 2 - 0.15) * (1 if x > 0 else -1), deckY(z) + 0.42, z), (0.08, 0.1, l * 0.6), "dark")   # 鉸鏈
# 舷梯（收起，靠舷側斜放）
for sg in (-1, 1):
    for z in (-8.0, 40.0):
        x = sg * (FW(z) + (halfDeck(z) - FW(z)) * 0.5 + 0.2)
        box(mb, (x, 5.2, z), (0.25, 0.35, 9.0), "steel2", 0, 0.32)
        box(mb, (x, deckY(z) - 0.3, z - 3.6), (0.3, 1.0, 0.8), "steel2")
# 艦艉旗桿（航行中收倒）、艉燈
box(mb, (0, deckY(129.0) + 0.3, 128.6), (0.2, 0.2, 4.6), "dark")
box(mb, (0, deckY(130.6) + 0.15, 130.8), (0.6, 0.3, 0.4), "steel2")
# 4 軸推進器（直徑 5 m 三葉）、軸、軸支架、主舵＋副舵
PROPS = [(-10.8, -7.6, 100.0), (10.8, -7.6, 100.0), (-3.4, -6.4, 121.0), (3.4, -6.4, 121.0)]
for px_, py_, pz_ in PROPS:
    sg = 1 if px_ > 0 else -1
    cyl(mb, (px_ * 0.55, py_ + 2.2, pz_ - 30), (px_, py_, pz_ - 1.2), 0.42, "steel2", 8)                 # 軸
    revolve(mb, [(0, 0.05), (0.3, 0.55), (1.6, 0.75), (2.4, 0.3)], (px_, py_, pz_ - 1.6), (0, 0, 1), "gold", 10)   # 轂（青銅）
    for k in range(3):   # 葉片：沿半徑 4 段、節距角往葉尖遞減、葉寬中段最寬
        a = 2 * math.pi * k / 3 + 0.4; d = Vector((math.cos(a), math.sin(a), 0)); pp = Vector((-math.sin(a), math.cos(a), 0)); zz = Vector((0, 0, 1)); hub = Vector((px_, py_, pz_ - 0.7))
        top, bot = [], []
        for j, (rr, wd, pit) in enumerate(((0.6, 0.9, 0.9), (1.3, 1.25, 0.75), (1.9, 1.15, 0.6), (2.5, 0.35, 0.5))):
            c = hub + d * rr; t_ = (pp * math.cos(pit) * sg + zz * math.sin(pit)) * wd / 2
            for lst, off in ((top, 0.05), (bot, -0.05)):
                n_ = zz * math.cos(pit) - pp * math.sin(pit) * sg
                lst.append((mb.v(*(c + t_ + n_ * off)), mb.v(*(c - t_ + n_ * off))))
        for (a0, b0), (a1, b1) in zip(top, top[1:]): mb.f((a0, a1, b1, b0), "gold")
        for (a0, b0), (a1, b1) in zip(bot, bot[1:]): mb.f((b0, b1, a1, a0), "gold")
    S0, S1 = Vector((px_ * 0.55, py_ + 2.2, pz_ - 30)), Vector((px_, py_, pz_ - 1.2))
    for f_ in (0.55, 0.92):   # 軸支架（V 字兩腳）
        q = S0 + (S1 - S0) * f_
        for dx in (-0.9, 0.9): cyl(mb, tuple(q), (q.x * 0.8 + dx, q.y + 3.2, q.z), 0.16, "steel2", 6)
        cyl(mb, tuple(q - Vector((0, 0, 0.7))), tuple(q + Vector((0, 0, 0.7))), 0.55, "steel2", 8)
for zr, y0, y1, ch in ((124.5, -2.4, -8.6, 5.6), (110.5, -6.6, -9.6, 4.0)):   # 主舵、副舵
    blk(mb, (0, y1, zr), 0.7, y0 - y1, ch, "hull", 0.3)
if CINE:
    # 甲板雜件：鵝頸通風管、甲板儲物箱、纜繩捲盤、消防栓（艦艏與艦艉甲板、避開砲塔）
    for sg in (-1, 1):
        for z in (-104.0, -92.0, -78.0, -56.0, -48.0, 46.0, 58.0, 76.0, 86.0, 98.0, 108.0, 120.0):   # 艦首：−116 的鵝頸通風管移除（壓在錨鏈道上）
            x = sg * (halfDeck(z) - 2.2); y = deckY(z)
            if z in (-92.0, -56.0, 58.0, 86.0, 108.0):
                cyl(mb, (x, y, z), (x, y + 0.9, z), 0.16, "steel2", 8); cyl(mb, (x, y + 0.9, z), (x + sg * 0.25, y + 1.15, z), 0.16, "steel2", 8); cyl(mb, (x + sg * 0.25, y + 1.15, z), (x + sg * 0.45, y + 1.05, z), 0.17, "steel2", 8, True, 0.2)
            elif z in (-104.0, -48.0, 76.0, 120.0):
                for dz in (-0.35, 0.35): cyl(mb, (x - sg * 0.6, y + 0.6, z + dz), (x + sg * 0.6, y + 0.6, z + dz), 0.06, "steel2", 6)
                cyl(mb, (x, y + 0.6, z - 0.42), (x, y + 0.6, z + 0.42), 0.55, "dark", 12); cyl(mb, (x, y, z - 0.38), (x, y + 0.4, z - 0.38), 0.06, "steel2", 4); cyl(mb, (x, y, z + 0.38), (x, y + 0.4, z + 0.38), 0.06, "steel2", 4)
            else:
                blk(mb, (x, y, z), 1.0, 0.7, 1.6, "steel2", 0.08); box(mb, (x + sg * 0.51, y + 0.45, z), (0.04, 0.08, 0.3), "dark")
            cyl(mb, (sg * (halfDeck(z) - 3.4), y, z + 1.8), (sg * (halfDeck(z) - 3.4), y + 0.7, z + 1.8), 0.08, "red" if z < 0 else "steel2", 6)
    # 舷窗（實體：外框＋玻璃＋上方眉板），位置同 2D 貼圖的舷窗列
    rr = random.Random(5)
    for dy_, z0, z1, stp in PROWS:
        z = z0
        while z < z1:
            row_y = deckY(z) + dy_
            if rr.random() > 0.12:
                for sg in (-1, 1):
                    x = hb(z, row_y)
                    cyl(mb, (sg * (x - 0.04), row_y, z), (sg * (x + 0.045), row_y, z), 0.21, "steel2", 8)
                    cyl(mb, (sg * (x + 0.045), row_y, z), (sg * (x + 0.05), row_y, z), 0.16, "glass", 8)
                    box(mb, (sg * (x + 0.07), row_y + 0.3, z), (0.12, 0.04, 0.6), "steel")
                    box(mb, (sg * (x + 0.06), row_y + 0.25, z - 0.32), (0.1, 0.12, 0.04), "steel"); box(mb, (sg * (x + 0.06), row_y + 0.25, z + 0.32), (0.1, 0.12, 0.04), "steel")
            z += stp
    # 3：繫纜樁（雙柱）加底座板與帽緣、另補 6 處；菇形通風口補 10 具；艙口蓋扣件（艦首的絞盤、揚錨機改在 bow_parts）
    for sg in (-1, 1):
        for z in (-40.0, -2.0, 34.5, 70.0, 92.0, 116.0, -28.0, 52.0, 80.0):   # 艦首段的繫纜樁改在 bow_parts
            x = sg * (halfDeck(z) - 1.0); y = deckY(z)
            box(mb, (x, y + 0.04, z), (0.75, 0.08, 1.55), "steel2")
            for dz in (-0.45, 0.45):
                if z in (-28.0, 52.0, 80.0): cyl(mb, (x, y, z + dz), (x, y + 0.7, z + dz), 0.22, "dark", 8)
                cyl(mb, (x, y + 0.7, z + dz), (x, y + 0.78, z + dz), 0.29, "dark", 10); cyl(mb, (x, y + 0.3, z + dz), (x, y + 0.36, z + dz), 0.25, "dark", 10)
        pass   # 艦首：v0.40 兩舷絞盤（±4.8, −96.5）與起錨機鏈輪罩（±1.6, −100）移除，改在 bow_parts（Alexpl：中線絞盤 z −101、揚錨機 z −88.7 x ±3.1）
    for x, z in ((7.5, -106.0), (10.0, -83.0), (4.5, -70.0), (6.0, 78.0), (9.0, 86.0)):
        for sg in (-1, 1):
            y = deckY(z); cyl(mb, (sg * x, y, z), (sg * x, y + 0.9, z), 0.32, "steel2", 10)
            revolve(mb, [(0, 0.36), (0.2, 0.55), (0.4, 0.46), (0.5, 0.04)], (sg * x, y + 0.85, z), (0, 1, 0), "steel2", 10)
            box(mb, (sg * x, y + 0.05, z), (0.9, 0.1, 0.9), "steel2")
    for x, z, w, l in ((5.5, -66, 1.8, 2.4), (-5.5, -66, 1.8, 2.4), (9.0, -40, 1.6, 2.0), (-9.0, -40, 1.6, 2.0), (6.0, 66, 1.8, 2.4), (-6.0, 66, 1.8, 2.4),
                       (0.0, -86.6, 2.6, 2.2), (14.0, 56, 1.6, 2.0), (-14.0, 56, 1.6, 2.0), (2.5, 84, 1.6, 2.2), (-2.5, 84, 1.6, 2.2)):   # 艦首：鋼／木甲板分界中央的艙口（Alexpl、1/10 模型；v0.40 在 x ±3、z −88，與揚錨機重疊）
        y = deckY(z) + 0.4
        for dx, dz in ((-1, -0.3), (-1, 0.3), (1, -0.3), (1, 0.3), (0, -1), (0, 1)):
            box(mb, (x + dx * (w / 2 + 0.02), y - 0.05, z + (dz * (l / 2 + 0.02) if dx == 0 else dz * l)), (0.1 if dx else 0.18, 0.08, 0.18 if dx else 0.1), "dark")
        cyl(mb, (x - 0.2, y + 0.02, z), (x + 0.2, y + 0.02, z), 0.04, "dark", 4)
for f_ in mb.bm.faces:   # 艦首：gold 改成紋章金箔色後，推進器（青銅，z > 90）用頂點色乘回 v0.40 的青銅色（線性 0.71/0.39/0.033 ÷ 新金色 0.81/0.59/0.23）
    if mb.ml[f_.material_index] == "gold" and Gm(f_.calc_center_median())[2] > 90: mb.tint(f_, (0.88, 0.66, 0.14))
finish(mb, "fittings")

# ---------------- 上層結構（依 Yamato1945 線圖：三層甲板室＋方塊漸收的塔型艦橋＋後傾大煙囪＋後傾主桅／吊桿＋後部艦橋） ----------------
S = P["super"]; mb = MB()
def mirror_pts(pts, grow=0.0):
    """右舷 [x,z]（前→後）→ 封閉凸多邊形；grow＝往外擴（甲板外伸、欄杆用）。"""
    R = [(x + grow, z) for x, z in pts]
    R[0] = (R[0][0], R[0][1] - grow); R[-1] = (R[-1][0], R[-1][1] + grow)
    return R + [(-x, z) for x, z in R[::-1]]
def rail_loop(pts, y, closed=True, m="dark"):
    seq = pts + (pts[:1] if closed else [])
    for (x0, z0), (x1, z1) in zip(seq, seq[1:]):
        Lr = math.hypot(x1 - x0, z1 - z0)
        if Lr < 0.05: continue
        ang = math.atan2(x1 - x0, z1 - z0); c = ((x0 + x1) / 2, 0, (z0 + z1) / 2)
        n = max(1, int(Lr / 2.0))
        if CINE:   # 近景：圓管支柱（頂端球頭）＋兩道微垂的扶手索
            for i in range(n + 1):
                t = i / n; px_, pz_ = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
                cyl(mb, (px_, y, pz_), (px_, y + 1.0, pz_), 0.028, m, 5); box(mb, (px_, y + 1.0, pz_), (0.07, 0.06, 0.07), m)
            for hh, sg_ in ((0.97, 0.025), (0.52, 0.035)):
                for i in range(n):
                    a_ = (x0 + (x1 - x0) * i / n, y + hh, z0 + (z1 - z0) * i / n); b_ = (x0 + (x1 - x0) * (i + 1) / n, y + hh, z0 + (z1 - z0) * (i + 1) / n)
                    mid = ((a_[0] + b_[0]) / 2, y + hh - sg_, (a_[2] + b_[2]) / 2)
                    cyl(mb, a_, mid, 0.016, m, 4, False); cyl(mb, mid, b_, 0.016, m, 4, False)
            continue
        box(mb, (c[0], y + 0.95, c[2]), (0.05, 0.05, Lr), m, ang); box(mb, (c[0], y + 0.5, c[2]), (0.04, 0.04, Lr), m, ang)
        for i in range(n + 1):
            t = i / n; box(mb, (x0 + (x1 - x0) * t, y + 0.48, z0 + (z1 - z0) * t), (0.05, 0.96, 0.05), m)
for li, lv_ in enumerate(S["levels"]):
    y0, y1 = lv_["y0"], lv_["y1"]; pts = mirror_pts(lv_["pts"])
    prism(mb, (0, 0, 0), [(y0 - 0.3, pts), (y1 - 0.2, pts)], "steel")
    gp = mirror_pts(lv_["pts"], 0.35)
    prism(mb, (0, 0, 0), [(y1 - 0.2, gp), (y1, gp)], "steel2")                                   # 甲板外伸
    rail_loop(gp, y1)
    for sg in (-1, 1):   # 側壁：舷窗、水密門、補強
        for (x0, z0), (x1, z1) in zip(lv_["pts"], lv_["pts"][1:]):
            if abs(x1 - x0) > 0.05 or z1 - z0 < 4: continue
            n = int((z1 - z0 - 2) / 2.4)
            for i in range(n):
                z = z0 + 1.6 + i * 2.4
                if random.random() < 0.3: continue
                if CINE:   # 圓形舷窗（外框＋玻璃＋眉板）
                    yw = y0 + (y1 - y0) * 0.62
                    cyl(mb, (sg * (x0 - 0.02), yw, z), (sg * (x0 + 0.05), yw, z), 0.21, "steel2", 8); cyl(mb, (sg * (x0 + 0.05), yw, z), (sg * (x0 + 0.055), yw, z), 0.16, "glass", 8)
                    box(mb, (sg * (x0 + 0.07), yw + 0.3, z), (0.12, 0.04, 0.55), "steel")
                else: box(mb, (sg * (x0 + 0.02), y0 + (y1 - y0) * 0.62, z), (0.08, 0.42, 0.42), "dark")
            for i in range(int((z1 - z0) / 9)):
                z = z0 + 4.5 + i * 9; box(mb, (sg * (x0 + 0.03), y0 + 1.0, z), (0.08, 1.9, 0.85), "steel2")
                if CINE:   # 水密門：門框、把手、扣件（dogs）、門前踏板；旁邊垂直電纜管
                    for dz in (-0.48, 0.48): box(mb, (sg * (x0 + 0.06), y0 + 1.0, z + dz), (0.06, 2.0, 0.08), "steel")
                    box(mb, (sg * (x0 + 0.06), y0 + 2.02, z), (0.06, 0.08, 1.04), "steel")
                    for dy in (0.45, 1.0, 1.55): box(mb, (sg * (x0 + 0.1), y0 + dy, z + 0.36), (0.08, 0.06, 0.12), "dark")
                    cyl(mb, (sg * (x0 + 0.12), y0 + 1.05, z - 0.3), (sg * (x0 + 0.12), y0 + 1.05, z - 0.05), 0.025, "dark", 4)
                    cyl(mb, (sg * (x0 + 0.1), y0, z + 1.4), (sg * (x0 + 0.1), y1 - 0.25, z + 1.4), 0.07, "steel2", 6)
                    box(mb, (sg * (x0 + 0.1), y0 + 0.3, z + 2.4), (0.2, 0.6, 0.9), "steel2")   # 消防水帶箱
            if CINE:   # 3：門與門之間的百葉通風口（5 道葉片）＋上方電纜托架
                for i in range(int((z1 - z0 - 3) / 9)):
                    z = z0 + 8.6 + i * 9
                    if z > z1 - 1.0: continue
                    yv = y0 + (y1 - y0) * 0.3; box(mb, (sg * (x0 + 0.08), yv, z), (0.16, 0.8, 1.2), "steel2")
                    for k in range(5): box(mb, (sg * (x0 + 0.17), yv - 0.3 + k * 0.15, z), (0.03, 0.05, 1.05), "dark")
                    box(mb, (sg * (x0 + 0.1), y1 - 0.55, z), (0.2, 0.06, 2.2), "steel")
for pl in S["plats"]:   # 探照燈台／機砲台（立柱撐起的開放平台）
    gp = mirror_pts(pl["pts"]); y = pl["y"]
    prism(mb, (0, 0, 0), [(y - 0.25, gp), (y, gp)], "steel2"); rail_loop(gp, y)
    for x, z in pl["pts"][1:-1]:
        for sg in (-1, 1): cyl(mb, (sg * (x - 0.6), y - 2.3, z), (sg * (x - 0.6), y - 0.2, z), 0.18, "steel", 6)
# 高角砲座：圓形防盾圍（砲本體是 HA127 原型）
HA = P["ha"]
for x, y, z in HA["pos"]:
    for sg in (-1, 1):
        revolve(mb, [(0, 3.0), (1.2, 3.0)], (sg * x, y, z), (0, 1, 0), "steel2", 20, False)
        revolve(mb, [(0, 2.85), (1.2, 2.85)], (sg * x, y, z), (0, 1, 0), "steel2", 20, False)
        revolve(mb, [(1.2, 2.85), (1.2, 3.08)], (sg * x, y, z), (0, 1, 0), "steel", 20, False)          # 頂緣（俯視才看得到圓筒：線圖的大圓）
        cyl(mb, (sg * x, y, z), (sg * x, y + 0.05, z), 2.95, "steel2", 20)
        cyl(mb, (sg * x, y - 1.0, z), (sg * x, y - 0.02, z), 2.0, "steel", 16, False, 3.0)                 # 下方托座
# 塔型艦橋：方塊漸收兩段＋圓角
T = P["tower"]; tz = T["z"]
def tring(w, zf, za, ch=None):
    ch = w * 0.3 if ch is None else ch; zc = (zf + za) / 2
    return [(x, z + zc) for x, z in oct_ring(w, za - zf, ch)]
def tbody(y):
    bd = T["body"]
    for (ya, wa, fa, aa), (yb, wb, fb, ab) in zip(bd, bd[1:]):
        if ya <= y <= yb and yb > ya:
            t = (y - ya) / (yb - ya); return wa + (wb - wa) * t, fa + (fb - fa) * t, aa + (ab - aa) * t
    return bd[-1][1], bd[-1][2], bd[-1][3]
if "glaze" in T:   # B1 艦橋玻璃窗：塔身在窗帶處切開成真的窗（窗框、內縮玻璃、淺室內）；見 tools/cine/work_glass/tower_glaze.py
    exec(compile(open(os.path.join(HERE, "cine", "work_glass", "tower_glaze.py"), encoding="utf8").read(), "tower_glaze.py", "exec"))
else:
    prism(mb, (0, 0, 0), [(y, tring(w, zf, za)) for y, w, zf, za in T["body"]], "steel")
for y in (22.6, 25.4, 29.6):   # 塔周圍的走道平台
    w, zf, za = tbody(y - 0.01)
    gp = tring(w + 1.6, zf - 0.8, za + 0.8 + (T.get("rearPlat", {}).get("extra", 0.0) if abs(y - T.get("rearPlat", {}).get("y", -1)) < 0.05 else 0.0))
    prism(mb, (0, 0, 0), [(y - 0.2, gp), (y, gp)], "steel2"); rail_loop(gp, y)
if "glaze" not in T:
    for y, h in ((T["bridgeY"], 0.75), (24.0, 0.6), (27.0, 0.5)):   # 窗帶：第一艦橋、第二艦橋、作戰室
        w, zf, za = tbody(y + h / 2)
        g = tring(w + 0.08, zf - 0.04, za + 0.04); prism(mb, (0, 0, 0), [(y, g), (y + h, g)], "glass", 0, False, False)
        if CINE:   # 窗框：直櫺每 0.8 m、上下窗台、上方遮陽簷
            g2 = tring(w + 0.16, zf - 0.08, za + 0.08)
            for (xa_, za_), (xb_, zb_) in zip(g2, g2[1:] + g2[:1]):
                Le = math.hypot(xb_ - xa_, zb_ - za_); ang = math.atan2(xb_ - xa_, zb_ - za_); nm_ = max(1, int(Le / 0.8))
                for i in range(nm_ + 1): t = i / nm_; box(mb, (xa_ + (xb_ - xa_) * t, y + h / 2, za_ + (zb_ - za_) * t), (0.07, h, 0.07), "steel2", ang)
                cm_ = ((xa_ + xb_) / 2, 0, (za_ + zb_) / 2)
                box(mb, (cm_[0], y + 0.03, cm_[2]), (0.14, 0.06, Le), "steel2", ang)
                # 3：遮陽簷改成往外下斜的板（每面一片，0.55 m 深），下方每 1.6 m 一支三角托架；窗台下一道雨水溝
                ex, ez = (xb_ - xa_) / max(Le, 1e-6), (zb_ - za_) / max(Le, 1e-6); nx, nz = ez, -ex
                if nx * cm_[0] + nz * (cm_[2] - (zf + za) / 2) < 0: nx, nz = -nx, -nz
                dv = 0.55 if y == T["bridgeY"] else 0.42; y_ = y + h + 0.1
                slab(mb, [(xa_, y_, za_), (xb_, y_, zb_), (xb_ + nx * dv, y_ - 0.16, zb_ + nz * dv), (xa_ + nx * dv, y_ - 0.16, za_ + nz * dv)], 0.035, "steel")
                for i in range(1, max(2, int(Le / 1.6))):
                    t = i / max(2, int(Le / 1.6)); px_, pz_ = xa_ + (xb_ - xa_) * t, za_ + (zb_ - za_) * t
                    cyl(mb, (px_, y_ - 0.3, pz_), (px_ + nx * dv * 0.8, y_ - 0.12, pz_ + nz * dv * 0.8), 0.02, "steel", 3, False)
                box(mb, (cm_[0] + nx * 0.12, y - 0.04, cm_[2] + nz * 0.12), (0.1, 0.06, Le), "steel", ang)
# 第一艦橋頂：防空指揮所（開放平台、帆布防風幕、雙眼望遠鏡）、兩翼
cy = T["cmdY"]; c0, c1, cw = T["cmd"]
gp = tring(cw, c0, c1, 2.6); prism(mb, (0, 0, 0), [(cy - 0.35, gp), (cy, gp)], "steel2")
prism(mb, (0, 0, 0), [(cy, gp), (cy + 1.15, gp)], "canvas", 0, False, False)
# 稽核／瞭望：原本 10 支柱＋柱頂上方 0.01 m 懸空、橫向（沿防風幕切線）擺的一截圓柱——看不出是望遠鏡、也不能用。
# 改成 wiki 記載的「中央羅針儀＋周圍 20 cm 雙眼望遠鏡 8 具」：台座在防風幕內 0.75 m，鏡筒徑向朝外、物鏡越過防風幕頂（cy+1.15）往外看。
for k in range(8):
    a_ = 2 * math.pi * (k + 0.5) / 8; ex_ = (cw / 2 - 0.75); ez_ = ((c1 - c0) / 2 - 0.75)
    x, z = ex_ * math.sin(a_), (c0 + c1) / 2 + ez_ * math.cos(a_)
    binoc(mb, (x, cy, z), math.atan2(-x, -(z - (c0 + c1) / 2)), True, CINE)
compass(mb, (0, cy, (c0 + c1) / 2 - 0.6), CINE)
WY = T.get("wingY", T["bridgeY"])   # B1：兩翼甲板＝第一艦橋地板高（原本在 bridgeY，翼板穿過窗帶中段）
if "glaze" in T:   # 翼板只在塔外（原本一塊橫貫塔身，從窗看進去會看到）
    wt_ = tbody(WY + 0.1)[0] / 2 - 0.05
    for sg in (-1, 1): box(mb, (sg * (wt_ + T["wing"] / 2) / 2, WY + 0.1, c0 + 1.8), (T["wing"] / 2 - wt_, 0.25, 2.4), "steel2")
else: box(mb, (0, WY + 0.1, c0 + 1.8), (T["wing"], 0.25, 2.4), "steel2")                       # 艦橋兩翼
for sg in (-1, 1):   # 稽核／瞭望：兩翼見張所＝12 cm 雙眼望遠鏡 2 具（翼端前緣、朝前外 30°／側 75°）；原本兩翼上沒有瞭望設備
    for dz_, a_ in ((0.85, 0.5), (-0.1, 1.3)): binoc(mb, (sg * (T["wing"] / 2 - 1.9), WY + 0.225, c0 + 1.8 + dz_ - 0.6), -sg * a_, False, CINE)
for sg in (-1, 1):
    box(mb, (sg * T["wing"] / 2, WY + 0.6, c0 + 1.8), (0.06, 0.9, 2.4), "dark")
    cyl(mb, (sg * (T["wing"] / 2 - 0.8), WY + 0.25, c0 + 1.5), (sg * (T["wing"] / 2 - 0.8), WY + 1.45, c0 + 1.5), 0.45, "dark", 8)
box(mb, (0, cy + 0.6, c1 - 0.3), (9.0, 0.16, 0.16), "dark")                                        # 信號桁
ZYARD = (T.get("zflagX", 4.15), cy + 0.6 - 0.08, c1 - 0.3)   # 旗幟：Z 旗揚索在艦橋信號桁右舷端（Alexpl 1945-04-07）
if CINE:   # 3：艦橋兩翼的 60 cm 信號燈（橫置燈筒＋鏡面＋百葉）、信號旗箱（格櫃）、信號桁兩端的桁端燈、兩翼欄杆
    for sg in (-1, 1):
        xl = sg * (T["wing"] / 2 - 0.8); zl = c0 + 1.5; yl = WY + 1.62
        cyl(mb, (xl, yl, zl + 0.4), (xl, yl, zl - 0.38), 0.34, "steel2", 12, False); cyl(mb, (xl, yl, zl + 0.4), (xl, yl, zl + 0.39), 0.34, "steel2", 12)   # B1：燈筒前端開口
        revolve(mb, [(0.0, 0.05), (0.15, 0.24), (0.32, 0.33)], (xl, yl, zl + 0.36), (0, 0, -1), "refl", 8, False)
        mb.f([mb.v(*(xl + 0.32 * math.cos(2 * math.pi * k / 12), yl + 0.32 * math.sin(2 * math.pi * k / 12), zl - 0.33)) for k in range(12)], "glassW")
        for k in range(-2, 3): box(mb, (xl + k * 0.11, yl, zl - 0.4), (0.025, 0.5, 0.02), "dark")
        box(mb, (xl, yl - 0.22, zl), (0.5, 0.06, 0.5), "dark")
        xb = sg * (T["wing"] / 2 - 2.4); blk(mb, (xb, WY + 0.22, c0 + 2.6), 1.1, 0.75, 1.6, "steel2", 0.05)
        for i in range(1, 4): box(mb, (xb, WY + 0.22 + 0.75 * i / 4, c0 + 2.6 - 0.81), (1.0, 0.025, 0.02), "dark")
        for i in range(1, 6): box(mb, (xb - 0.55 + 1.1 * i / 6, WY + 0.6, c0 + 2.6 - 0.81), (0.02, 0.7, 0.02), "dark")
        box(mb, (sg * 4.5, cy + 0.6, c1 - 0.3), (0.2, 0.26, 0.2), "white"); box(mb, (sg * 4.5, cy + 0.42, c1 - 0.3), (0.12, 0.12, 0.12), "lens")
# 主射擊指揮所（底座＋頂罩）、15 m 測距儀（橫貫兩舷）、21 號電探
d0, d1, df, da, dw = T["dir"]
prism(mb, (0, 0, 0), [(d0, tring(dw, df, da, 1.4)), (d1, tring(dw * 0.94, df + 0.2, da - 0.2, 1.3))], "steel")
h0, h1, hf, ha_, hw = T["hood"]
prism(mb, (0, 0, 0), [(h0, tring(hw, hf, ha_, 1.2)), (h0 + 1.5, tring(hw, hf - 0.3, ha_, 1.2)), (h1, tring(hw * 0.82, hf + 0.4, ha_ - 0.2, 0.9))], "steel")
if CINE and "glaze" in T:   # B1：射擊指揮所前窗 4 面＝外框（窗櫺 4 支）＋內縮玻璃 glassW＋窗後深色內壁＋眉板（頂罩前面往後傾：y 高 1.5 m 內後退 0.3 m）
    for k in range(4):
        xw_, yw_ = (k - 1.5) * 1.1, h0 + 1.05; zw_ = hf - 0.3 * (yw_ - h0) / 1.5 - 0.02
        for dx_, dy_, sx_, sy_ in ((-0.38, 0, 0.07, 0.46), (0.38, 0, 0.07, 0.46), (0, 0.2, 0.83, 0.07), (0, -0.2, 0.83, 0.07)): box(mb, (xw_ + dx_, yw_ + dy_, zw_ - 0.06), (sx_, sy_, 0.14), "steel2")
        box(mb, (xw_, yw_, zw_ + 0.005), (0.7, 0.34, 0.02), "dark"); box(mb, (xw_, yw_, zw_ - 0.1), (0.7, 0.34, 0.012), "glassW")
        box(mb, (xw_, yw_ - 0.03, zw_ - 0.04), (0.14, 0.16, 0.08), "winIn")                                   # 窗後：照準望遠鏡接眼部（剪影）
        slab(mb, [(xw_ - 0.45, yw_ + 0.25, zw_ - 0.02), (xw_ + 0.45, yw_ + 0.25, zw_ - 0.02), (xw_ + 0.45, yw_ + 0.2, zw_ - 0.3), (xw_ - 0.45, yw_ + 0.2, zw_ - 0.3)], 0.03, "steel")
else:
    for k in range(4): box(mb, ((k - 1.5) * 1.1, h0 + 1.05, hf - 0.32), (0.7, 0.32, 0.06), "glass")
ry, rz = T["rfY"], T["rfZ"]
cyl(mb, (-T["rf"] / 2, ry, rz), (T["rf"] / 2, ry, rz), 0.62, "steel", 14)
for sg in (-1, 1):
    box(mb, (sg * (T["rf"] / 2 - 0.35), ry, rz), (0.9, 1.6, 1.7), "steel2"); box(mb, (sg * (T["rf"] / 2 + 0.12), ry, rz), (0.05, 0.6, 0.6), "lens")
    box(mb, (sg * (T["rf"] / 2 * 0.55), ry - 0.75, rz), (0.3, 0.9, 0.3), "steel2")                 # 測距儀支架
yR = h1
box(mb, (0, yR + 0.15, rz - 0.2), (4.2, 0.12, 0.3), "dark"); box(mb, (0, yR + 1.35, rz - 0.2), (4.2, 0.12, 0.3), "dark")
for i in range(7): box(mb, (-2.0 + i * 4.0 / 6, yR + 0.75, rz - 0.2), (0.08, 1.2, 0.25), "dark")
if CINE:
    for i in range(13): box(mb, (-2.0 + i * 4.0 / 12, yR + 0.75, rz - 0.28), (0.025, 1.2, 0.025), "dark")
    for j in range(7): box(mb, (0, yR + 0.2 + j * 1.1 / 6, rz - 0.28), (4.2, 0.025, 0.025), "dark")
box(mb, (0, yR + 0.75, rz - 0.2), (4.2, 0.08, 0.25), "dark")
cyl(mb, (0, yR - 0.1, rz + 0.3), (0, yR + 3.0, rz + 0.3), 0.1, "dark", 6)                                 # 頂桿
box(mb, (0, yR + 2.2, rz + 0.3), (6.4, 0.1, 0.1), "dark")                                         # 3：頂桿橫桁（天線與揚索的起點）
if CINE:   # 3：15 m 測距儀（補強環、兩端裝甲罩＋前向鏡窗與遮板、頂部扶手）、射擊指揮所（側面觀測縫、頂部潛望鏡罩、頂緣扶手、後門）
    R_ = T["rf"] / 2
    for xk in (-5.0, -2.6, 2.6, 5.0): cyl(mb, (xk - 0.07, ry, rz), (xk + 0.07, ry, rz), 0.7, "steel2", 14)
    for sg in (-1, 1):
        xe = sg * (R_ - 0.35)
        slab(mb, [(xe - 0.5, ry + 0.8, rz - 0.95), (xe + 0.5, ry + 0.8, rz - 0.95), (xe + 0.5, ry + 0.95, rz + 0.75), (xe - 0.5, ry + 0.95, rz + 0.75)], 0.06, "steel2")   # 罩頂（前低後高）
        box(mb, (xe, ry + 0.05, rz - 0.86), (0.62, 0.48, 0.04), "dark")                                      # 前向鏡窗（B1：窗框外伸 0.1、玻璃 glassW 內縮、後方物鏡）
        for dx_, dy_, sx_, sy_ in ((-0.28, 0, 0.06, 0.48), (0.28, 0, 0.06, 0.48), (0, 0.21, 0.62, 0.06), (0, -0.21, 0.62, 0.06)): box(mb, (xe + dx_, ry + 0.05 + dy_, rz - 0.93), (sx_, sy_, 0.1), "steel2")
        box(mb, (xe, ry + 0.05, rz - 0.95), (0.5, 0.36, 0.012), "glassW")
        cyl(mb, (xe, ry + 0.05, rz - 0.88), (xe, ry + 0.05, rz - 0.895), 0.2, "dark", 12); cyl(mb, (xe, ry + 0.05, rz - 0.895), (xe, ry + 0.05, rz - 0.9), 0.14, "lensB", 12)
        slab(mb, [(xe - 0.38, ry + 0.34, rz - 0.88), (xe + 0.38, ry + 0.34, rz - 0.88), (xe + 0.38, ry + 0.52, rz - 1.25), (xe - 0.38, ry + 0.52, rz - 1.25)], 0.03, "steel2")   # 遮板（半開）
        box(mb, (sg * (R_ + 0.05), ry - 0.45, rz), (0.06, 0.5, 0.9), "steel")                        # 端部檢修蓋
        for dz in (-0.3, 0.3): box(mb, (sg * (R_ + 0.09), ry - 0.45, rz + dz), (0.04, 0.08, 0.08), "dark")
    for i in range(9):
        x_ = -5.6 + i * 1.4; cyl(mb, (x_, ry + 0.6, rz), (x_, ry + 1.05, rz), 0.022, "dark", 4)
    cyl(mb, (-5.6, ry + 1.05, rz), (5.6, ry + 1.05, rz), 0.022, "dark", 4)
    hw2 = hw / 2
    for sg in (-1, 1):
        box(mb, (sg * (hw2 + 0.005), h0 + 1.0, (hf + ha_) / 2), (0.04, 0.22, 1.6), "dark"); box(mb, (sg * (hw2 + 0.06), h0 + 1.0, (hf + ha_) / 2), (0.012, 0.2, 1.56), "glassW")   # 側面觀測縫（B1：深色縫底＋外框＋玻璃）＋眉板
        for dy_ in (-0.12, 0.12): box(mb, (sg * (hw2 + 0.04), h0 + 1.0 + dy_, (hf + ha_) / 2), (0.08, 0.04, 1.66), "steel2")
        box(mb, (sg * (hw2 + 0.04), h0 + 1.16, (hf + ha_) / 2), (0.1, 0.05, 1.8), "steel")
        revolve(mb, [(0, 0.42), (0.28, 0.42), (0.48, 0.3), (0.56, 0.02)], (sg * 1.25, h1, (hf + ha_) / 2 + 0.6), (0, 1, 0), "steel2", 10)   # 潛望鏡罩
        box(mb, (sg * 1.25, h1 + 0.25, (hf + ha_) / 2 + 0.18), (0.36, 0.1, 0.06), "glassW")
    rail_loop(tring(hw * 0.8, hf + 0.5, ha_ - 0.3, 0.8), h1, True)
    wdoor(mb, (0, d0, da + 0.02), (0, 1), 1.7, 0.7)
    vladder(mb, (1.6, d0, da), (1.6, h1 + 0.9, ha_ - 0.25), (0, 0, 1))
# 22 號電探：塔兩側兩組喇叭
for sg in (-1, 1):
    for dy in (0.0, 1.5):
        y = 31.4 + dy; w, zf, za = tbody(y); x = sg * (w / 2 + 0.35)
        box(mb, (x, y, zf + 2.4), (0.9, 0.9, 0.9), "steel2")
        # 3：22 號電探是角錐形電磁喇叭（矩形口），原本的圓錐改成矩形截面；近景加波導管與托架
        horn(mb, (x + sg * 0.3, y, zf + 2.0), (sg * 0.5, 0, -1), (0.26, 0.2), (1.05, 0.78), 1.7)
        if CINE:
            cyl(mb, (x, y - 0.3, zf + 2.4), (x, y - 0.3, zf + 3.6), 0.07, "steel2", 6); box(mb, (x, y - 0.55, zf + 2.0), (0.1, 0.5, 0.1), "steel")
            box(mb, (x + sg * 0.47, y, zf + 2.4), (0.04, 0.6, 0.5), "steel")   # 機箱檢修蓋
# 塔側的機砲台（圓筒防彈圍）、塔前斜梯、側面通風筒（線圖：塔正面與兩側有多層半圓突出台）
def tub(c, r, h=1.0):
    x, y, z = c
    revolve(mb, [(0, r), (h, r)], (x, y, z), (0, 1, 0), "steel2", 16, False); revolve(mb, [(0, r - 0.12), (h, r - 0.12)], (x, y, z), (0, 1, 0), "steel2", 16, False)
    revolve(mb, [(h, r - 0.12), (h, r)], (x, y, z), (0, 1, 0), "steel2", 16, False); cyl(mb, (x, y - 0.25, z), (x, y, z), r, "steel2", 16)
    cyl(mb, (x, y - 1.6, z), (x, y - 0.25, z), r * 0.7, "steel", 12, False, r)                       # 下方漏斗形托座
for sg in (-1, 1):
    w, zf, za = tbody(25.4); tub((sg * (w / 2 + 0.9), 25.4, T.get("tubZ", -3.6)), 2.0)
    w, zf, za = tbody(28.0); tub((sg * (w / 2 + 0.4), 28.0, za - 1.8), 1.6)
    w, zf, za = tbody(22.6)
    for zz_ in (zf + 3.0, za - 2.5): box(mb, (sg * (w / 2 + 0.35), 24.5, zz_), (0.7, 7.0, 1.4), "steel")   # 側面通風筒／電纜管
w, zf, za = tbody(30.0)
for sgx in (-1, 1):
    for y0_, y1_ in ((19.5, 22.6), (22.6, 25.4), (25.4, 29.6)):
        cyl(mb, (sgx * 0.45, y0_, zf - 1.9), (sgx * 0.45, y1_, zf - 0.6), 0.05, "dark", 4)
for y0_, y1_ in ((19.5, 22.6), (22.6, 25.4), (25.4, 29.6)):
    n = int((y1_ - y0_) / 0.32)
    for i in range(1, n): t = i / n; cyl(mb, (-0.45, y0_ + (y1_ - y0_) * t, zf - 1.9 + 1.3 * t), (0.45, y0_ + (y1_ - y0_) * t, zf - 1.9 + 1.3 * t), 0.03, "dark", 3, False)
if CINE:   # 3：塔身細部——塔側機砲台的欄杆與防彈マントレット、各層側面直梯、水密門、外露電纜管、塔後上段直梯、小舷窗
    for sg in (-1, 1):
        for yt, r_, zc_, xo in ((25.4, 2.0, T.get("tubZ", -3.6), 0.9), (28.0, 1.6, None, 0.4)):
            w_, zf_, za_ = tbody(yt); zc_ = za_ - 1.8 if zc_ is None else zc_; cx = sg * (w_ / 2 + xo)
            ring_ = [(cx + (r_ - 0.06) * math.cos(a), zc_ + (r_ - 0.06) * math.sin(a)) for a in [math.radians(d) for d in range(0, 361, 30)] if sg * math.cos(a) > -0.55]
            mattress(mb, ring_, yt + 1.0, 0.17, 1); rail_loop(ring_, yt + 1.0, False)
        for y0_, y1_, zl in ((19.5, 22.6, 5.0), (22.6, 25.4, -0.8), (25.4, 29.6, 5.4)):
            wa, _, _ = tbody(y0_ + 0.01); wb, _, _ = tbody(y1_ - 0.01)
            vladder(mb, (sg * wa / 2, y0_, zl), (sg * wb / 2, y1_ + 0.9, zl), (sg, 0, 0))
        for yd, zd in ((19.5, 2.4), (22.6, 4.0), (25.4, 3.0)):
            wa, _, _ = tbody(yd + 0.9); wdoor(mb, (sg * wa / 2, yd, zd), (sg, 0))
        for zp, rp in ((-0.6, 0.09), (-0.2, 0.06), (6.4, 0.08)):   # 外露電纜管（塔側，由底到頂）
            pts_ = [(sg * (tbody(y)[0] / 2 + 0.12), y, zp) for y in (19.6, 24.0, 29.5)]
            for p_a, p_b in zip(pts_, pts_[1:]): cyl(mb, p_a, p_b, rp, "steel2", 5)
            for p_ in pts_[:-1]: box(mb, (p_[0], p_[1] + 0.6, zp), (0.26, 0.08, 0.3), "steel")
        for yw in (20.8, 23.4):   # 小舷窗（塔側下段）
            for zw in (0.8, 2.0, 3.2):
                xw = sg * (tbody(yw)[0] / 2 + 0.02); cyl(mb, (xw, yw, zw), (xw + sg * 0.05, yw, zw), 0.18, "steel2", 8); cyl(mb, (xw + sg * 0.05, yw, zw), (xw + sg * 0.055, yw, zw), 0.13, "glass", 8)
    for sx in (-1.6, 1.6):
        vladder(mb, (sx, 29.6, tbody(29.7)[2]), (sx, T["bridgeY"], tbody(T["bridgeY"])[2]), (0, 0, 1))
    w_, zf_, za_ = tbody(29.7); mattress(mb, [(-w_ / 2 - 0.5, zf_ - 0.5), (w_ / 2 + 0.5, zf_ - 0.5)], 29.6, 0.16, 2)   # 第二艦橋前の防弾マントレット
# 探照燈管制器、信號燈、13 mm 機銃（艦橋前方台）
for sg in (-1, 1):
    w, zf, za = tbody(30.6)
    cyl(mb, (sg * (w / 2 - 0.5), 29.6, za - 1.2), (sg * (w / 2 - 0.5), 30.8, za - 1.2), 0.6, "steel2", 10); cyl(mb, (sg * (w / 2 - 0.5), 30.8, za - 1.2), (sg * (w / 2 - 0.5), 31.0, za - 1.2), 0.45, "dark", 10)
    x = sg * 2.6; z = -2.6
    binoc(mb, (x, 29.6, z), -sg * 0.35, False, CINE)   # 稽核：原本柱頂上方 0.2 m 懸空兩支細管 → 12 cm 雙眼望遠鏡（台座＋鏡筒＋接眼）
    cyl(mb, (sg * 4.4, 30.6, -2.4), (sg * 4.4, 30.6, -3.6), 0.75, "steel2", 12)                     # 小型探照燈
# 煙囪：後傾大煙囪，基座外擴、頂部雨蓋＋格柵
F = P["funnel"]
def fsec(t):
    y = F["y0"] + (F["y1"] - F["y0"]) * t; zz = F["z"] + (y - F["y0"]) * F["rake"]
    fl = F.get("flare", 2.0); w = F["w0"] + (F["w1"] - F["w0"]) * t + (0.8 * fl * (1 - t) ** 3); l = F["l0"] + (F["l1"] - F["l0"]) * t + (fl * (1 - t) ** 3)
    return y, zz, w, l
def fring(t, k=1.0):
    y, zz, w, l = fsec(t); return [mb.v(k * w / 2 * math.cos(2 * math.pi * i / 32), y, zz + k * l / 2 * math.sin(2 * math.pi * i / 32)) for i in range(32)]
F_NV0 = len(mb.bm.verts)   # 煙囪頂斜切：之後建立的頂點（煙囪本體、頂罩、格柵、蒸汽管、汽笛）上段依 z 往後降低
rs = [fring(i / 14) for i in range(15)]
loft(mb, rs, "steel", False, False)
loft(mb, [fring(0.84, 1.035), fring(1.0, 1.035)], "steel2", False, False)                          # 頂部外罩
ty, tzf, tw_, tl_ = fsec(1.0)
inner = [mb.v(tw_ / 2 * 0.9 * math.cos(2 * math.pi * k / 32), ty - 0.3, tzf + tl_ / 2 * 0.9 * math.sin(2 * math.pi * k / 32)) for k in range(32)]
loft(mb, [fring(1.0, 1.035), inner], "steel2", False, True)
for f in mb.bm.faces:
    if f.verts[0] in inner and len(f.verts) == 32: f.material_index = mb.mi("dark")
for i in range(7):   # 稽核：原本間距 tw×0.8/3，7 支裡有 3 支落在煙囪外的空中
    xg_ = -tw_ / 2 * 0.8 + i * tw_ * 0.8 / 6; box(mb, (xg_, ty + 0.02, tzf), (0.12, 0.2, tl_ * 1.02 * math.sqrt(max(0.05, 1 - (xg_ / (tw_ / 2 * 1.02)) ** 2))), "dark")   # 稽核：格柵縱條伸到頂罩緣（原本兩端懸空）
for i in range(5): zg_ = -tl_ * 0.4 + i * tl_ * 0.2; box(mb, (0, ty + 0.14, tzf + zg_), (tw_ * 1.02 * math.sqrt(max(0.05, 1 - (zg_ / (tl_ / 2 * 1.02)) ** 2)), 0.12, 0.12), "dark")
for sx in (-1.3, 0.0, 1.3):   # 蒸汽管（煙囪後緣，貼著往上，頂端略高出頂罩）
    pts = []
    for i in range(8):
        t = 0.1 + i * 0.13; y, zc, wt, lt = fsec(min(t, 1.0))
        pts.append((sx, y, zc + lt / 2 * 1.035 * math.sqrt(max(0.0, 1 - (sx / (wt / 2)) ** 2)) + 0.25))
    pts[-1] = (sx, F["y1"] + 0.5, pts[-1][2])
    for p0, p1 in zip(pts, pts[1:]): cyl(mb, p0, p1, 0.24 if sx == 0 else 0.18, "steel2", 6)
y_, z_, w_, l_ = fsec(F.get("whistleT", 0.72)); blk(mb, (0, y_, z_ - l_ / 2 - 0.9), 3.0, 0.2, 1.6, "steel2", 0.4)
for sg in (-1, 1): revolve(mb, [(0, 0.15), (0.9, 0.15), (1.3, 0.3)], (sg * 0.7, y_ + 0.2, z_ - l_ / 2 - 0.9), (0, 1, 0), "gold", 8)   # 汽笛
if CINE:   # 3：煙囪頂細格柵（0.45×0.6 m 格）、三道加強環、左舷直梯、汽笛台欄杆與汽笛蒸汽管
    ex_, ez_ = tw_ / 2 * 0.9, tl_ / 2 * 0.9
    for i in range(1, int(2 * ex_ / 0.45)):
        x_ = -ex_ + i * 0.45; hz_ = ez_ * math.sqrt(max(0.0, 1 - (x_ / ex_) ** 2))
        if hz_ > 0.2: box(mb, (x_, ty + 0.04, tzf), (0.05, 0.14, 2 * hz_), "dark")
    for i in range(1, int(2 * ez_ / 0.6)):
        z_g = -ez_ + i * 0.6; hx_ = ex_ * math.sqrt(max(0.0, 1 - (z_g / ez_) ** 2))
        if hx_ > 0.2: box(mb, (0, ty + 0.1, tzf + z_g), (2 * hx_, 0.06, 0.05), "dark")
    for tb in (0.3, 0.52, 0.72):
        loft(mb, [fring(tb - 0.005, 1.0), fring(tb - 0.005, 1.02), fring(tb + 0.005, 1.02), fring(tb + 0.005, 1.0)], "steel2", False, False)
    pl_ = []
    for tb in (0.1, 0.96):
        yb, zb, wb, lb = fsec(tb); zo = 0.8; pl_.append((-(wb / 2) * math.sqrt(max(0.0, 1 - (zo / (lb / 2)) ** 2)), yb, zb + zo))
    # 稽核：直梯改成沿煙囪外殼分 3 段（原本一條直線，中段離外殼 0.3 m 以上、固定腳懸空）
    pl_ = []
    for tb in (0.1, 0.38, 0.67, 0.96):
        yb, zb, wb, lb = fsec(tb); zo = 0.8; pl_.append((-(wb / 2) * math.sqrt(max(0.0, 1 - (zo / (lb / 2)) ** 2)), yb, zb + zo))
    for a_, b_ in zip(pl_, pl_[1:]): vladder(mb, a_, b_, (-1, 0, 0))
    wz0 = z_ - l_ / 2 - 0.9; rail_loop([(1.5, wz0 + 0.3), (1.5, wz0 - 0.8), (-1.5, wz0 - 0.8), (-1.5, wz0 + 0.3)], y_ + 0.2, False)
    for sg in (-1, 1): cyl(mb, (sg * 0.7, y_ + 0.2, z_ - l_ / 2 - 0.9), (sg * 0.7, y_ - 2.6, z_ - l_ / 2 + 0.1), 0.06, "steel2", 5)
if CINE:   # 第 5 輪：煙囪頂後部格柵（Alexpl 平面：頂罩後端半圓形護罩＋同心弧格條；u1 由艦艉看是黑色頂罩後緣的格柵）
    yR_, zR_, wR_, lR_ = fsec(1.0)
    for k in range(5):
        rr_ = 0.6 + k * 0.33; pts_ = [(rr_ * math.cos(math.pi * (0.15 + 0.7 * i / 8)), zR_ + lR_ / 2 * 0.5 + rr_ * math.sin(math.pi * (0.15 + 0.7 * i / 8)) * 0.8) for i in range(9)]
        for (xa_, za_), (xb_, zb_) in zip(pts_, pts_[1:]): cyl(mb, (xa_, yR_ + 0.28, za_), (xb_, yR_ + 0.28, zb_), 0.05, "dark", 4, False)
    for i in range(-3, 4): cyl(mb, (i * 0.3, yR_ + 0.28, zR_ + lR_ / 2 * 0.5), (i * 0.55, yR_ + 0.28, zR_ + lR_ / 2 * 0.5 + 1.9 * 0.8), 0.05, "dark", 4, False)
    hood_ = [(2.1 * math.cos(math.pi * i / 10), zR_ + lR_ / 2 * 0.5 + 2.1 * math.sin(math.pi * i / 10) * 0.8) for i in range(11)]
    for (xa_, za_), (xb_, zb_) in zip(hood_, hood_[1:]):
        Le_ = math.hypot(xb_ - xa_, zb_ - za_); box(mb, ((xa_ + xb_) / 2, yR_ + 0.15, (za_ + zb_) / 2), (0.06, 0.6, Le_ + 0.03), "steel2", math.atan2(xb_ - xa_, zb_ - za_))
if F.get("capSlope"):   # 2B：線圖煙囪頂前緣 31.2、後緣約 29.5（頂部前高後低）；只動 y0+60% 以上，往上漸增
    ty_, tz_, tw__, tl__ = fsec(1.0); zf0 = tz_ - tl__ / 2; ys0 = F["y0"] + 0.6 * (F["y1"] - F["y0"])
    mb.bm.verts.ensure_lookup_table()
    for v in [mb.bm.verts[i] for i in range(F_NV0, len(mb.bm.verts))]:
        g = Gm(v.co)
        if g[1] > ys0:
            k = min(1.0, (g[1] - ys0) / (F["y1"] - ys0)); v.co = B(g[0], g[1] - F["capSlope"] * max(0.0, g[2] - zf0) * k, g[2])
# 煙囪兩側探照燈（150 cm，每舷 4 具）
yP = S["plats"][0]["y"]
for sg in (-1, 1):
    for z in S.get("slZ", (11.5, 16.0, 20.5, 25.0)):
        x = sg * 7.6; cyl(mb, (x, yP, z), (x, yP + 0.6, z), 0.5, "steel2", 8)
        if CINE and "glaze" in P["tower"]:   # B1：燈筒前端開口、內有拋物面反射鏡（refl）＋中央電弧燈座、前玻璃 glassW 內縮 4 cm、前緣圓唇
            cyl(mb, (x, yP + 1.3, z - 0.2), (x + sg * 0.66, yP + 1.3, z - 0.2), 0.78, "steel2", 12, False)
            mb.f([mb.v(*(x, yP + 1.3 + 0.78 * math.sin(2 * math.pi * k / 21), z - 0.2 + 0.78 * math.cos(2 * math.pi * k / 21))) for k in range(21)][::sg], "steel2")   # 燈筒底（後蓋另有）
            revolve(mb, [(0.0, 0.1), (0.5, 0.76)], (x + sg * 0.04, yP + 1.3, z - 0.2), (sg, 0, 0), "refl", 12, False)
            box(mb, (x + sg * 0.22, yP + 1.3, z - 0.2), (0.24, 0.1, 0.1), "dialW")                                   # 電弧燈座
            mb.f([mb.v(*(x + sg * 0.62, yP + 1.3 + 0.76 * math.sin(2 * math.pi * k / 16), z - 0.2 + 0.76 * math.cos(2 * math.pi * k / 16))) for k in range(16)], "glassW")
            revolve(mb, [(0.06, 0.8), (0.06, 0.7)], (x + sg * 0.62, yP + 1.3, z - 0.2), (sg, 0, 0), "steel2", 12, False)   # 前緣唇（平環）
        else:
            cyl(mb, (x, yP + 1.3, z - 0.2), (x + sg * 0.6, yP + 1.3, z - 0.2), 0.78, "steel2", 12)
            cyl(mb, (x + sg * 0.6, yP + 1.3, z - 0.2), (x + sg * 0.66, yP + 1.3, z - 0.2), 0.7, "lens", 12)
        if CINE:
            for k in range(-3, 4): box(mb, (x + sg * 0.7, yP + 1.3, z - 0.2 + k * 0.19), (0.04, 1.3 * math.sqrt(max(0.05, 1 - (k / 3.6) ** 2)), 0.025), "dark")
            for dz in (-0.85, 0.85): box(mb, (x + sg * 0.2, yP + 1.0, z - 0.2 + dz), (0.12, 0.9, 0.1), "steel2")   # 耳軸架
            cyl(mb, (x - sg * 0.1, yP + 1.3, z - 0.2), (x - sg * 0.35, yP + 1.3, z - 0.2), 0.5, "steel2", 10)       # 後蓋
        box(mb, (x, yP + 0.75, z - 0.2), (0.6, 0.6, 0.6), "steel")
        if CINE:   # 第 5 輪（u1、Alexpl 平面）：探照燈周圍的半圓防風圍（開口朝舷外）＋頂緣圓條、平台下的斜撐肘板
            rs_ = 1.45; a0_ = math.pi * 0.5 if sg > 0 else -math.pi * 0.5
            ring_ = [(x - sg * 0.1 + rs_ * math.sin(a0_ + math.pi * (0.25 + 1.5 * k / 12)), z - 0.2 + rs_ * math.cos(a0_ + math.pi * (0.25 + 1.5 * k / 12))) for k in range(13)]
            for (xa_, za_), (xb_, zb_) in zip(ring_, ring_[1:]):
                Le_ = math.hypot(xb_ - xa_, zb_ - za_); box(mb, ((xa_ + xb_) / 2, yP + 0.5, (za_ + zb_) / 2), (0.04, 1.0, Le_ + 0.02), "steel2", math.atan2(xb_ - xa_, zb_ - za_))
                cyl(mb, (xa_, yP + 1.02, za_), (xb_, yP + 1.02, zb_), 0.03, "steel", 4, False)
            for dz in (-0.9, 0.9): slab(mb, [(sg * 5.6, yP - 0.25, z + dz), (sg * 8.8, yP - 0.25, z + dz), (sg * 8.5, yP - 0.55, z + dz), (sg * 5.6, yP - 2.0, z + dz)], 0.06, "steel2")
# 主桅：往後上傾的主柱＋兩支前腳、雷達台、信號桁、斜桁；吊桿（短艇揚收）
Mt = P["mast"]; mz = Mt["z"]; MY0, MY1, MZT = Mt["y0"], Mt["y1"], Mt["zt"]
mpt = lambda y: (0, y, mz + (y - MY0) / (MY1 - MY0) * (MZT - mz))
if "mastB" in P["colors"]:   # u1（1/10 模型由艦艉望主桅）：主桅上段（煙囪頂 y 31.3 以上）與頂桅黑色
    yB_ = P["funnel"]["y1"]; fB_ = (yB_ - MY0) / (MY1 - 5 - MY0)
    cyl(mb, mpt(MY0), mpt(yB_), 0.55, "steel", 10, True, 0.55 - 0.15 * fB_); cyl(mb, mpt(yB_), mpt(MY1 - 5), 0.55 - 0.15 * fB_, "mastB", 10, True, 0.4)
    cyl(mb, mpt(MY1 - 5), mpt(MY1), 0.22, "mastB", 8)                                                # 頂桅
else:
    cyl(mb, mpt(MY0), mpt(MY1 - 5), 0.55, "steel", 10, True, 0.4)
    cyl(mb, mpt(MY1 - 5), mpt(MY1), 0.22, "steel", 8)                                               # 頂桅
for sg in (-1, 1): q = mpt(MY1 - 11); cyl(mb, (sg * 3.4, MY0, mz - 2.4), (sg * 0.35, q[1], q[2]), 0.3, "steel", 8)
q = mpt(MY1 - 11.2); blk(mb, (0, q[1], q[2] + 0.3), 4.4, 0.25, 3.6, "steel2", 0.8)                  # 中段平台
q = mpt(MY1 - 8.0); blk(mb, (0, q[1], q[2] + 0.2), 2.8, 0.22, 2.4, "steel2", 0.6)                   # 雷達平台
qy = mpt(MY1 - 4.8); box(mb, (0, qy[1], qy[2]), (10.0, 0.22, 0.22), "dark")                         # 信號桁
q2 = mpt(MY1 - 2.0); box(mb, (0, q2[1], q2[2]), (5.0, 0.16, 0.16), "dark")
for sg in (-1, 1):
    for i in range(4): box(mb, (sg * (1.2 + i * 1.1), qy[1] + 0.15 - 0.25 * (i % 2), qy[2]), (0.1, 0.25, 0.1), "dark")
ga_ = Mt.get("gaff", [7.2, 3.4, 6.0]); q = mpt(MY1 - ga_[0]); cyl(mb, q, (0, q[1] + ga_[1], q[2] + ga_[2]), 0.13, "dark", 6)   # 斜桁（往後上）
GAFF = (0, q[1] + ga_[1], q[2] + ga_[2])
for sg in (-1, 1):                                                                                 # 13 號雷達（兩舷，梯形格子天線）
    x = sg * 2.0; q = mpt(MY1 - 7.8)
    for dx in (-0.4, 0.4): box(mb, (x + dx, q[1] + 2.4, q[2] + 0.9), (0.07, 4.8, 0.07), "dark")
    for i in range(10): box(mb, (x, q[1] + 0.2 + i * 0.48, q[2] + 0.9), (0.86 - i * 0.03, 0.05, 0.05), "dark")
    box(mb, (x, q[1] + 2.4, q[2] + 0.9), (0.04, 4.6, 0.04), "dark")
if "struts" in Mt:   # 第 5 輪：主桅後方兩支黑色斜桿＝往後上、往兩舷張開的支柱（Alexpl 平面：由主桅腳 z 32 往後外伸到 z 43.2、x ±6.75；側面頂端 y 37.7；
    #                 1/10 模型 u1 由艦艉看是倒梯形：兩桿黑色、桿上有直梯、頂端一道橫桁、與主柱之間有斜撐、左紅右綠燈）。不是吊桿（沒有變幅索、不能放倒；桿上有梯）。
    SB_, STP_ = Mt["struts"]; mc_ = "mastB" if "mastB" in P["colors"] else "steel"
    for sg in (-1, 1):
        b_ = Vector((sg * SB_[0], SB_[1], SB_[2])); t_ = Vector((sg * STP_[0], STP_[1], STP_[2]))
        cyl(mb, tuple(b_), tuple(t_), 0.3, mc_, 8, True, 0.17)
        for f_, yq in ((0.45, 30.6), (0.78, 34.6)): cyl(mb, mpt(yq), tuple(b_ + (t_ - b_) * f_), 0.09, mc_, 5)   # 主柱 → 斜桿 斜撐
        cyl(mb, tuple(t_), mpt(MY1 - 1.5), 0.04, "dark", 4)                                           # 頂索
        q_ = b_ + (t_ - b_) * 0.42; box(mb, tuple(q_ + Vector((sg * 0.32, 0, 0))), (0.22, 0.3, 0.22), "red" if sg < 0 else "green")   # 舷燈（左紅右綠）
    yw_ = Mt.get("strutYard", 7.4); cyl(mb, (-yw_, STP_[1] + 0.12, STP_[2]), (yw_, STP_[1] + 0.12, STP_[2]), 0.13, mc_, 6)   # 斜桿頂橫桁（空中線展張）
    for sg in (-1, 1): cyl(mb, (sg * (yw_ - 0.6), STP_[1] + 0.12, STP_[2]), (sg * yw_, STP_[1] + 0.55, STP_[2] + 0.2), 0.06, mc_, 4)
    B1_ = (0, STP_[1], STP_[2]); B0_ = (0, SB_[1], SB_[2])
else:
    B0_, B1_ = Mt["boom"]
    cyl(mb, B0_, B1_, 0.34, "steel", 8, True, 0.2)                                                       # 吊桿
    for t in (0.35, 0.65):
        a_ = [B0_[i] + (B1_[i] - B0_[i]) * t for i in range(3)]; q = mpt(a_[1] + 3.5); cyl(mb, a_, q, 0.1, "dark", 5)
    cyl(mb, B1_, mpt(MY1 - 1.5), 0.05, "dark", 4)                                                         # 頂索
if CINE:   # 3：主桅前面直梯、兩層平台欄杆、13 號電探饋線與偶極子端、桁端燈、吊桿滑車
    vladder(mb, Vector(mpt(MY0 + 1.0)) + Vector((0, 0, -0.5)), Vector(mpt(MY1 - 11.4)) + Vector((0, 0, -0.42)), (0, 0, -1), 0.4)
    for dy_, ww, dd, dz in ((11.2, 4.4, 3.6, 0.3), (8.0, 2.8, 2.4, 0.2)):
        q = mpt(MY1 - dy_); y_p = q[1] + 0.12; rp_ = [(x_, z_ + q[2] + dz) for x_, z_ in oct_ring(ww - 0.15, dd - 0.15, 0.5)]
        rail_loop(rp_, y_p, True)
    for sg in (-1, 1):
        x = sg * 2.0; q = mpt(MY1 - 7.8)
        pass   # 稽核：原本天線後方 0.15 m 一支細桿（上下兩端都沒接東西、看不出用途）——刪除
        for i in range(10):
            yy_ = q[1] + 0.2 + i * 0.48; hw_ = (0.86 - i * 0.03) / 2
            for s2 in (-1, 1): box(mb, (x + s2 * hw_, yy_, q[2] + 0.9), (0.05, 0.09, 0.09), "white")
        box(mb, (sg * 5.0, qy[1] - 0.12, qy[2]), (0.16, 0.2, 0.16), "white")
    if "struts" in Mt:   # 斜桿直梯（朝艦艉面）、桁端燈、斜撐節點板
        for sg in (-1, 1):
            b_ = Vector((sg * SB_[0], SB_[1], SB_[2])); t_ = Vector((sg * STP_[0], STP_[1], STP_[2])); d_ = (t_ - b_).normalized()
            o_ = Vector((0, 0, 1)) - d_ * d_.z; o_.normalize()
            vladder(mb, b_ + d_ * 1.0, t_ - d_ * 0.6, tuple(o_), 0.36, 0.3, "dark", 0.3)
            box(mb, (sg * yw_, STP_[1] + 0.0, STP_[2]), (0.16, 0.22, 0.16), "white")
    else:
        for t in (0.4, 1.0):
            a_ = [B0_[i] + (B1_[i] - B0_[i]) * t for i in range(3)]; box(mb, (a_[0], a_[1] - 0.35, a_[2]), (0.25, 0.5, 0.18), "dark")
# 後部艦橋（後部主砲射擊指揮所）：八角塔＋10 m 測距儀
Af = P["aft"]; az = Af["z"]
if CINE and "glaze" in P["tower"]:   # B1：後部艦橋窗帶＝真的窗（前方 3 面 10 格；窗台 y1−2.55、窗頂 y1−2.05；後方 1.2 m 淺室內＋燈）
    ar_ = lambda d: [(x_, z_) for x_, z_ in oct_ring(6.0 - 2 * d, 6.0 - 2 * d, max(0.05, 1.6 - 0.4142 * d))]
    ys_a, yt_a, yf_a, yc_a, Da, ta = Af["y1"] - 2.55, Af["y1"] - 2.05, Af["y1"] - 2.95, Af["y1"] - 1.65, 1.2, 0.1
    prism(mb, (0, 0, az), [(Af["y0"], oct_ring(5.4, 5.6, 1.5)), (Af["y1"] - 3.0, oct_ring(4.6, 4.8, 1.3)), (Af["y1"] - 3.0, ar_(0)), (ys_a, ar_(0))], "steel", 0, True, False)
    for (y0_, d0_), (y1_, d1_), m_ in (((ys_a, 0), (ys_a, ta), "steel"), ((ys_a, ta), (yf_a, ta), "winIn"), ((yf_a, ta), (yf_a, Da), "winFl"), ((yf_a, Da), (yc_a, Da), "winIn"),
                                       ((yc_a, Da), (yc_a, ta), "winCe"), ((yc_a, ta), (yt_a, ta), "winIn"), ((yt_a, ta), (yt_a, 0), "steel")):
        prism(mb, (0, 0, az), [(y0_, ar_(d0_)), (y1_, ar_(d1_))], m_, 0, False, False)
    prism(mb, (0, 0, az), [(yt_a, ar_(0)), (Af["y1"] - 1.6, ar_(0)), (Af["y1"] - 1.6, oct_ring(3.6, 3.6, 1.0))], "steel", 0, False, True)
    for k in range(8):
        r0_, rt_, rg_ = ar_(0), ar_(ta / 2), ar_(0.05); a_, b_ = r0_[k], r0_[(k + 1) % 8]; Lk_ = math.hypot(b_[0] - a_[0], b_[1] - a_[1]); ang_ = math.atan2(b_[0] - a_[0], b_[1] - a_[1])
        n_ = max(1, int(round(Lk_ / 0.75))); on_ = k in (7, 0, 6)
        P_ = lambda r, s_, y_: (r[k][0] + (r[(k + 1) % 8][0] - r[k][0]) * s_, y_, az + r[k][1] + (r[(k + 1) % 8][1] - r[k][1]) * s_)
        for i in range(n_):
            s0_, s1_ = i / n_, (i + 1) / n_
            if not on_: mb.f([mb.v(*P_(r0_, s0_, ys_a)), mb.v(*P_(r0_, s1_, ys_a)), mb.v(*P_(r0_, s1_, yt_a)), mb.v(*P_(r0_, s0_, yt_a))], "steel"); continue
            mb.f([mb.v(*P_(rg_, s0_, ys_a)), mb.v(*P_(rg_, s1_, ys_a)), mb.v(*P_(rg_, s1_, yt_a)), mb.v(*P_(rg_, s0_, yt_a))], "glassW")
            for s_ in ((s0_, s1_) if i == 0 else (s1_,)): box(mb, P_(rt_, s_, (ys_a + yt_a) / 2), (ta, yt_a - ys_a, 0.07), "steel2", ang_)
    for p_ in ((0, -2.2), (-1.8, -1.2), (1.8, -1.2)): box(mb, (p_[0], yc_a - 0.05, az + p_[1]), (0.26, 0.06, 0.26), "glassLamp")
    binn_z = az - 2.3; cyl(mb, (0, yf_a, binn_z), (0, yf_a + 0.7, binn_z), 0.16, "brassW", 8); revolve(mb, [(0, 0.22), (0.1, 0.22), (0.25, 0.08)], (0, yf_a + 0.7, binn_z), (0, 1, 0), "brassW", 10)
else:
    prism(mb, (0, 0, az), [(Af["y0"], oct_ring(5.4, 5.6, 1.5)), (Af["y1"] - 3.0, oct_ring(4.6, 4.8, 1.3)), (Af["y1"] - 3.0, oct_ring(6.0, 6.0, 1.6)), (Af["y1"] - 1.6, oct_ring(6.0, 6.0, 1.6)), (Af["y1"] - 1.6, oct_ring(3.6, 3.6, 1.0))], "steel", 0, True, True)
blk(mb, (0, Af["y1"] - 1.6, az), 3.6, 1.8, 3.4, "steel", 0.8, 0.2)
cyl(mb, (-Af["rf"] / 2, Af["y1"] + 0.7, az + 0.4), (Af["rf"] / 2, Af["y1"] + 0.7, az + 0.4), 0.45, "steel", 12)
for sg in (-1, 1):
    box(mb, (sg * Af["rf"] / 2, Af["y1"] + 0.7, az + 0.4), (0.6, 1.1, 1.2), "steel2"); box(mb, (sg * (Af["rf"] / 2 + 0.31), Af["y1"] + 0.7, az + 0.4), (0.04, 0.5, 0.5), "lens")
for k in range(0 if (CINE and "glaze" in P["tower"]) else 6):
    a_ = -0.9 + k * 0.36; box(mb, (2.95 * math.sin(a_), Af["y1"] - 2.3, az - 2.95 * math.cos(a_)), (0.8, 0.35, 0.06), "glass", a_)
if CINE and "glaze" in P["tower"]:   # B1：窗台外的走道板改成環形（原本整片穿過室內）
    yp_, ro_ = Af["y1"] - 2.55, [(x_, z_) for x_, z_ in oct_ring(6.4, 6.2, 1.7)]
    prism(mb, (0, 0, az), [(yp_ - 0.03, ar_(0.0)), (yp_ - 0.03, ro_), (yp_ + 0.03, ro_), (yp_ + 0.03, ar_(0.0))], "steel2", 0, False, False)
else: box(mb, (0, Af["y1"] - 2.55, az), (6.4, 0.06, 6.2), "steel2")
if CINE:   # u1（由艦艉望後部艦橋）：10 m 測距儀兩端方形鏡箱＋朝艉 2×2 方窗（框＋玻璃色＋眉板）、鏡筒 3 道補強環；塔基一圈縱向肋板
    yR_, zR_ = Af["y1"] + 0.7, az + 0.4
    for sg in (-1, 1):
        xe_ = sg * (Af["rf"] / 2 + 0.05); box(mb, (xe_, yR_, zR_), (1.05, 1.2, 1.3), "steel2")
        box(mb, (xe_, yR_ + 0.64, zR_), (1.12, 0.08, 1.38), "steel")
        for fz in (1, -1):
            for gx in (-0.22, 0.22):
                for gy in (-0.2, 0.2):
                    box(mb, (xe_ + gx, yR_ + gy, zR_ + fz * 0.66), (0.3, 0.3, 0.03), "dark"); box(mb, (xe_ + gx, yR_ + gy, zR_ + fz * 0.69), (0.22, 0.22, 0.012), "glassW"); cyl(mb, (xe_ + gx, yR_ + gy, zR_ + fz * 0.675), (xe_ + gx, yR_ + gy, zR_ + fz * 0.68), 0.07, "lensB", 8)
            box(mb, (xe_, yR_ + 0.47, zR_ + fz * 0.72), (0.95, 0.04, 0.14), "steel")
        for t_ in (0.25, 0.5, 0.75): xr_ = sg * Af["rf"] / 2 * t_; cyl(mb, (xr_ - 0.05, yR_, zR_), (xr_ + 0.05, yR_, zR_), 0.49, "steel2", 12)
    for k in range(20):
        a_ = 2 * math.pi * k / 20; rx_, rz_ = 2.75 * math.sin(a_), 2.85 * math.cos(a_)
        box(mb, (rx_, Af["y0"] + 1.1, az + rz_), (0.07, 2.2, 0.35), "steel2", a_)
    # u1：甲板室前後端牆面直梯（第一、二層；副砲塔兩側）
    LV_ = P["super"]["levels"]
    for sg in (-1, 1):
        for (x_, z_, y0_, y1_, oz) in ((5.6, LV_[0]["pts"][-1][1], LV_[0]["y0"], LV_[0]["y1"], 1), (3.4, LV_[1]["pts"][-1][1] - 0.4, LV_[1]["y0"], LV_[1]["y1"], 1),
                                       (5.0, LV_[0]["pts"][0][1], LV_[0]["y0"], LV_[0]["y1"], -1), (4.2, LV_[1]["pts"][0][1], LV_[1]["y0"], LV_[1]["y1"], -1)):
            vladder(mb, (sg * x_, y0_ + 0.05, z_), (sg * x_, y1_ + 0.9, z_), (0, 0, oz), 0.45)
# 94 式高射裝置（艦橋兩側；圓頂罩＋4.5 m 測距儀臂）
for hx, hy, hz in Af["had"]:
    for sg in (-1, 1):
        x = sg * hx
        blk(mb, (x, hy - 0.3, hz), 4.0, 0.3, 4.0, "steel2", 1.3)
        cyl(mb, (x - sg * 0.6, hy - 2.6, hz), (x, hy - 0.3, hz), 0.9, "steel", 10)
        revolve(mb, [(0, 1.5), (1.2, 1.5), (1.9, 1.15), (2.3, 0.4), (2.35, 0.05)], (x, hy, hz), (0, 1, 0), "steel", 14)
        cyl(mb, (x - 2.3, hy + 1.3, hz), (x + 2.3, hy + 1.3, hz), 0.24, "steel2", 8)
        for s2 in (-1, 1): box(mb, (x + s2 * 2.3, hy + 1.3, hz), (0.4, 0.6, 0.6), "steel2"); box(mb, (x + s2 * 2.52, hy + 1.3, hz), (0.04, 0.3, 0.3), "lens")
        box(mb, (x, hy + 1.2, hz - 1.35), (1.4, 0.35, 0.1), "glassW" if CINE else "glass")
# 艇庫（第一層後段兩舷的開口，內有內火艇）
def boat(c, Lb, Bb, col="canvas", cab=True):
    x, y, z = c
    prof = [(0, 0.05), (Lb * 0.07, Bb * 0.33), (Lb * 0.22, Bb * 0.48), (Lb * 0.7, Bb * 0.5), (Lb * 0.92, Bb * 0.42), (Lb, Bb * 0.25)]
    revolve(mb, prof, (x, y, z - Lb / 2), (0, 0, 1), "steel", 12)
    box(mb, (x, y + Bb * 0.42, z), (Bb * 0.92, 0.12, Lb * 0.72), "deckwood")
    if cab: blk(mb, (x, y + Bb * 0.42, z - Lb * 0.08), Bb * 0.6, Bb * 0.42, Lb * 0.28, col, 0.3, 0.05)
for sg in (-1, 1):
    for z0, z1 in ((24.5, 29.5), (30.0, 35.0)):
        x = sg * 15.02; zc = (z0 + z1) / 2
        box(mb, (x, 9.9, zc), (0.06, 2.9, z1 - z0), "dark")
        for dz in (-1, 1): box(mb, (x + sg * 0.08, 9.9, zc + dz * (z1 - z0) / 2), (0.16, 3.1, 0.2), "steel2")
        box(mb, (x + sg * 0.08, 11.4, zc), (0.16, 0.2, z1 - z0 + 0.2), "steel2")
        boat((sg * 14.6, 8.6, zc), z1 - z0 - 0.6, 2.2, "steel2", z0 < 30)
finish(mb, "super")

# ---------------- 艦艉：彈射器、起重機、飛機甲板（軌道、轉車台、紅褐長條）、艦艉繫纜裝置、旗桿；水上機另成節點 planes ----------------
# 第 5 輪（依 Alexpl 1945 平面／側面線圖逐項量測＋1/10 模型 u1／u7；查證見 tools/cine/bow_refs.md §7）：
#  彈射器＝呉式二號五型（火藥式）：平時沿艦軸收置、射出端朝艦艉；旋轉台（旋回盤）在前端算起 1/3 處（線圖 z 114.3、x ±9.85、樑長 17.8 m）；
#  台座是倒圓錐（線圖側面：上寬下窄），桁架樑高 1.25 m（Warren 斜撐）、頂部兩條滑走軌道＋滑走車；射出端有緩衝架。
#  起重機（揚收用）＝中線柱座＋迴轉室（線圖 z 121.6–125.2）、格子吊臂往前收置（吊臂端 z 104.8，仰角很小）、後方斜撐架＋變幅索。
#  飛機甲板：搬運軌道（黑色雙軌，軌距約 0.95 m）、轉車台 5 座（z 100 四座、z 87 中線一座）、紅褐色長條 2 道（中有一條軌）——位置由線圖描出（tools/cine/work_r5m/trace_stern.py）。
Sn = P["stern"]; mb = MB()
CATP, CATL, CATX = Sn.get("catP", Sn["catZ"]), Sn["catLen"], Sn["catX"]; CATF = Sn.get("catFwd", CATL / 3.0)   # 旋轉台、樑長、x、旋轉台到前端
CH0 = Sn.get("catH", 2.45)   # 甲板到桁架底
def catapult(mb, sg, cine):
    cx = sg * CATX; y0 = deckY(CATP); a = sg * Sn["catAng"]; c0 = (cx, y0, CATP)
    P_ = lambda x, y, z: xf((x, y, z), c0, a)                         # 局部：z＝沿樑往艦艉（射出端）、原點＝旋轉台中心、y＝甲板起算
    zf, za = -CATF, CATL - CATF; yb, yt, hw = CH0 + 0.12, CH0 + 1.37, 0.62
    # 台座：倒圓錐（線圖側面上寬下窄）＋旋轉台
    revolve(mb, [(0, 0.95), (0.4, 0.98), (CH0 - 0.35, 1.75), (CH0 - 0.12, 1.95), (CH0, 1.95)], c0, (0, 1, 0), "steel2", 16 if cine else 10)
    cyl(mb, P_(0, CH0 - 0.12, 0), P_(0, CH0 + 0.12, 0), 2.0, "steel", 20 if cine else 12)
    # 桁架：兩側各上下弦材＋Warren 斜撐、橫材；頂板＋兩條滑走軌道
    nb = 14 if cine else 7
    for s_ in (-hw, hw):
        for yy in (yb, yt): box(mb, P_(s_, yy, (zf + za) / 2), (0.16, 0.16, CATL), "steel2", a)
        for i in range(nb):
            z0_, z1_ = zf + CATL * i / nb, zf + CATL * (i + 1) / nb; ya_, yb_ = (yb, yt) if i % 2 == 0 else (yt, yb)
            if cine: cyl(mb, P_(s_, ya_, z0_), P_(s_, yb_, z1_), 0.055, "steel2", 4)
            else: box(mb, P_(s_, (yb + yt) / 2, (z0_ + z1_) / 2), (0.08, math.hypot(CATL / nb, 1.25), 0.1), "steel2", a, (1 if i % 2 else -1) * math.atan2(CATL / nb, 1.25))
        if cine:
            for i in range(nb + 1): box(mb, P_(s_, (yb + yt) / 2, zf + CATL * i / nb), (0.1, 1.25, 0.1), "steel2", a)   # 豎材
    for i in range(nb + 1 if cine else 4):
        z_ = zf + CATL * i / (nb if cine else 3); box(mb, P_(0, yb, z_), (2 * hw, 0.1, 0.1), "steel2", a)
    box(mb, P_(0, yt + 0.1, (zf + za) / 2), (1.05, 0.06, CATL), "steel2", a)                    # 頂板
    for s_ in (-0.3, 0.3): box(mb, P_(s_, yt + 0.19, (zf + za) / 2), (0.1, 0.12, CATL - 0.3), "dark", a)   # 滑走軌道
    box(mb, P_(0, yt + 0.36, zf + 1.6), (1.2, 0.34, 1.9), "dark", a)                              # 滑走車（射出位置＝前端）
    if cine:
        for i in range(0, nb, 2):   # 下弦 X 形水平斜撐
            z0_, z1_ = zf + CATL * i / nb, zf + CATL * (i + 2) / nb
            cyl(mb, P_(-hw, yb, z0_), P_(hw, yb, z1_), 0.035, "steel2", 4); cyl(mb, P_(hw, yb, z0_), P_(-hw, yb, z1_), 0.035, "steel2", 4)
        for s_ in (-1, 1):   # 滑走車：叉形托架＋夾具
            box(mb, P_(s_ * 0.42, yt + 0.75, zf + 2.2), (0.12, 0.5, 0.25), "dark", a); box(mb, P_(s_ * 0.42, yt + 0.68, zf + 0.9), (0.12, 0.35, 0.2), "dark", a)
        cyl(mb, P_(0, yb - 0.25, zf + 1.0), P_(0, yb - 0.25, zf + 5.5), 0.28, "steel", 10)          # 火藥射出筒（樑下）
        for s_ in (-1, 1):   # 射出端緩衝架（線圖平面的叉形端）、旋轉台扶手
            box(mb, P_(s_ * 0.45, yt + 0.25, za - 0.35), (0.14, 0.55, 0.7), "steel", a)
            cyl(mb, P_(s_ * 1.85, CH0 + 0.12, -0.6), P_(s_ * 1.85, CH0 + 1.05, -0.6), 0.03, "dark", 4); cyl(mb, P_(s_ * 1.85, CH0 + 1.05, -0.6), P_(s_ * 1.85, CH0 + 1.05, 0.9), 0.03, "dark", 4)
            cyl(mb, P_(s_ * 1.85, CH0 + 0.12, 0.9), P_(s_ * 1.85, CH0 + 1.05, 0.9), 0.03, "dark", 4)
        for k in range(10):   # 台座加強肋
            t_ = 2 * math.pi * k / 10; ca, sa = math.cos(t_), math.sin(t_)
            slab(mb, [(cx + 0.97 * ca, y0 + 0.4, CATP + 0.97 * sa), (cx + 1.88 * ca, y0 + CH0 - 0.2, CATP + 1.88 * sa), (cx + 1.6 * ca, y0 + CH0 - 0.2, CATP + 1.6 * sa), (cx + 0.9 * ca, y0 + 0.4, CATP + 0.9 * sa)], 0.05, "steel2")
        vladder(mb, (cx - sg * 1.3, y0, CATP + 1.2), (cx - sg * 1.3, y0 + CH0 + 0.1, CATP + 1.2), (-sg, 0, 0), 0.45)
for sg in (-1, 1): catapult(mb, sg, CINE)
# 起重機（線圖：柱座＋迴轉室 z 121.6–125.2、格子吊臂往前收置到 z 104.8、吊臂端高約 y 11.0；迴轉室後方一道斜撐架）
cz = Sn["craneZ"]; y = deckY(cz); CH = Sn.get("craneH", 1.4); CJ = Sn.get("craneJib", 18.6); CR = Sn.get("craneRise", 2.5)
cyl(mb, (0, y, cz), (0, y + CH, cz), 1.15, "steel", 14 if CINE else 10)
blk(mb, (0, y + CH, cz + 0.3), 2.7, 2.1, 3.3, "steel", 0.5)                                      # 迴轉室
J0 = Vector((0, y + CH + 0.9, cz - 1.2));   # 稽核：吊臂根由迴轉室前 0.15 m 的空中移進迴轉室（原本吊臂懸空）
J1 = Vector((0, y + CH + 0.9 + CR, cz - CJ))            # 吊臂根（迴轉室前）→ 吊臂端
jw = lambda t: 0.62 * (1 - t) + 0.28 * t; jh = lambda t: 0.75 * (1 - t) + 0.32 * t                 # 吊臂斷面半寬、半高（往端漸細）
NJ = 16 if CINE else 6
for dx, dy in ((-1, 1), (1, 1), (-1, -1), (1, -1)):                                                # 四根弦材
    p0 = J0 + Vector((dx * jw(0), dy * jh(0), 0)); p1 = J1 + Vector((dx * jw(1), dy * jh(1), 0))
    cyl(mb, tuple(p0), tuple(p1), 0.075 if CINE else 0.07, "steel", 4)   # 稽核：遊戲版原本用只繞 x 轉的方塊，忽略斷面漸細的 x 偏移，兩端離開迴轉室與滑輪箱
for i in range(NJ):
    t0, t1 = i / NJ, (i + 1) / NJ; q0, q1 = J0 + (J1 - J0) * t0, J0 + (J1 - J0) * t1
    for dx in (-1, 1):   # 側面斜撐（Warren）
        a_ = q0 + Vector((dx * jw(t0), (1 if i % 2 else -1) * jh(t0), 0)); b_ = q1 + Vector((dx * jw(t1), (-1 if i % 2 else 1) * jh(t1), 0))
        if CINE: cyl(mb, tuple(a_), tuple(b_), 0.04, "steel", 4)
        elif i % 2 == 0: box(mb, tuple((a_ + b_) / 2), (0.08, 0.08, (b_ - a_).length), "steel", 0, -math.atan2(b_.y - a_.y, -(b_.z - a_.z)))
    if CINE:   # 上下面斜撐
        for dy in (-1, 1): cyl(mb, tuple(q0 + Vector((-jw(t0), dy * jh(t0), 0))), tuple(q1 + Vector((jw(t1), dy * jh(t1), 0))), 0.035, "steel", 4)
blk(mb, tuple(J1 + Vector((0, -0.55, -0.3))), 0.9, 1.1, 1.2, "steel2", 0.2)                         # 吊臂端滑輪箱
cyl(mb, tuple(J1 + Vector((-0.5, 0, -0.45))), tuple(J1 + Vector((0.5, 0, -0.45))), 0.45, "steel2", 12)
cyl(mb, tuple(J1 + Vector((0, -0.4, -0.5))), tuple(J1 + Vector((0, -2.2, -0.5))), 0.03, "dark", 4)   # 吊鉤索
box(mb, tuple(J1 + Vector((0, -2.45, -0.5))), (0.35, 0.5, 0.3), "dark")
AF0 = Vector((0, y + CH + 2.1, cz + 1.4)); AF1 = Vector((0, Sn.get("craneBackY", 11.0), Sn.get("craneBackZ", 127.6)))   # 後方斜撐架（線圖側面：迴轉室頂 → 艦艉上方）
for dx in (-0.55, 0.55):
    p0 = AF0 + Vector((dx, 0, 0)); p1 = AF1 + Vector((dx * 0.4, 0, 0))
    cyl(mb, tuple(p0), tuple(p1), 0.09 if CINE else 0.08, "steel", 6 if CINE else 4)
cyl(mb, tuple(AF1 + Vector((-0.4, 0, 0))), tuple(AF1 + Vector((0.4, 0, 0))), 0.18, "steel2", 8)
for dx in (-1, 1):   # 稽核：斜撐架頂原本懸在空中（只靠變幅索）；Alexpl 側面的格子吊臂由艦艉端連續到前端 → 加吊臂尾段上弦（斜撐架頂 → 吊臂根上弦）
    p0 = AF1 + Vector((dx * 0.4, 0, 0)); p1 = J0 + Vector((dx * jw(0), jh(0), 0))
    cyl(mb, tuple(p0), tuple(p1), 0.075 if CINE else 0.07, "steel", 4)
for t_ in ((0.33, 0.66) if CINE else ()):
    q = AF0 + (AF1 - AF0) * t_; cyl(mb, tuple(q + Vector((-0.5, 0, 0))), tuple(q + Vector((0.5, 0, 0))), 0.05, "steel", 4)
for dx in (-0.25, 0.25): cyl(mb, tuple(AF1 + Vector((dx, 0, 0))), tuple(J1 + Vector((dx, 0.2, 0))), 0.03, "dark", 4)   # 變幅索（斜撐架頂 → 吊臂端）
box(mb, (0, y + CH + 1.2, cz - 1.25), (1.6, 0.7, 0.06), "glass")                                    # 迴轉室前窗
blk(mb, (0, y + CH - 0.25, cz), 3.0, 0.25, 3.0, "steel2", 0.8)
if CINE:
    for k in range(3): box(mb, (1.36, y + CH + 0.6 + 0.4 * k, cz + 0.3), (0.04, 0.06, 2.8), "steel2")   # 迴轉室側面通風百葉
    vladder(mb, (0, y, cz + 1.2), (0, y + CH + 2.1, cz + 1.95), (0, 0, 1), 0.45)
# 飛機甲板：轉車台（甲板上的圓盤＋十字軌）；軌道與紅褐長條畫在甲板貼圖（tex_deck），近景另做凸起的實體軌道
for z_, x_, r_ in Sn.get("turntables", []):
    yy = deckY(z_); cyl(mb, (x_, yy - 0.02, z_), (x_, yy + 0.05, z_), r_, "steel2", 20 if CINE else 12)
    if CINE:
        revolve(mb, [(0.05, r_ + 0.06), (0.07, r_ + 0.06), (0.07, r_), (0.05, r_)], (x_, yy, z_), (0, 1, 0), "dark", 24, False)
        cyl(mb, (x_, yy + 0.05, z_), (x_, yy + 0.09, z_), 0.18, "dark", 8)
        for s_ in (-0.47, 0.47): box(mb, (x_ + s_, yy + 0.09, z_), (0.08, 0.06, 2 * r_ - 0.1), "dark")
if CINE:
    def rail_seg(z0, x0, z1, x1, w=0.08, h=0.06, m="dark"):
        L_ = math.hypot(z1 - z0, x1 - x0); n_ = max(1, int(L_ / 3.0)); a_ = math.atan2(x1 - x0, z1 - z0)
        for i in range(n_):
            za_, xa_ = z0 + (z1 - z0) * (i + 0.5) / n_, x0 + (x1 - x0) * (i + 0.5) / n_
            box(mb, (xa_, deckY(za_) + h / 2, za_), (w, h, L_ / n_ + 0.01), m, a_)
    for z0, x0, z1, x1 in Sn.get("rails", []): rail_seg(z0, x0, z1, x1)
    for st in Sn.get("strips", []):   # 紅褐長條：薄板（每 3 m 一段貼甲板）＋中央一條軌
        (za_, xa_), (zb_, xb_), wd_ = st[0], st[1], st[2]
        L_ = math.hypot(zb_ - za_, xb_ - xa_); n_ = max(1, int(L_ / 3.0)); a_ = math.atan2(xb_ - xa_, zb_ - za_)
        for i in range(n_):
            zc_, xc_ = za_ + (zb_ - za_) * (i + 0.5) / n_, xa_ + (xb_ - xa_) * (i + 0.5) / n_
            box(mb, (xc_, deckY(zc_) + 0.015, zc_), (wd_, 0.03, L_ / n_ + 0.01), "redS", a_)
        rail_seg(za_, xa_, zb_, xb_, 0.1, 0.07)
# 艦艉繫纜裝置（線圖平面：雙柱繫纜樁 4 組、舷邊導索器）、舵機室艙口（橢圓艙口蓋）、圓形艙口、通風筒
for z_, x_ in Sn.get("bitts", []):
    yy = deckY(z_)
    for dz in (-0.42, 0.42): cyl(mb, (x_, yy, z_ + dz), (x_, yy + 0.65, z_ + dz), 0.21, "dark", 8); cyl(mb, (x_, yy + 0.65, z_ + dz), (x_, yy + 0.72, z_ + dz), 0.27, "dark", 10)
    box(mb, (x_, yy + 0.03, z_), (0.7, 0.06, 1.5), "steel2")
for z_, x_ in Sn.get("chocks", []):
    yy = deckY(z_); xe = math.copysign(halfDeck(z_) - 0.35, x_)
    for dz in (-0.35, 0.35): box(mb, (xe, yy + 0.25, z_ + dz), (0.3, 0.5, 0.2), "steel2")
    box(mb, (xe, yy + 0.47, z_), (0.3, 0.08, 0.9), "steel2")
if "hangar" in Sn:   # 格納庫昇降口蓋（線圖平面：起重機吊臂下的深色梯形，z 104.8–112.9、前寬後窄）
    (zA_, wA_), (zB_, wB_) = Sn["hangar"]; yh_ = deckY((zA_ + zB_) / 2)
    hp_ = [(-wA_, zA_), (wA_, zA_), (wB_, zB_), (-wB_, zB_)]
    prism(mb, (0, 0, 0), [(yh_ - 0.05, hp_), (yh_ + 0.12, [(x_ * 0.985, z_ + (0.08 if z_ < (zA_ + zB_) / 2 else -0.08)) for x_, z_ in hp_])], "steel2")
    if CINE:
        for k in range(1, 4): zq_ = zA_ + (zB_ - zA_) * k / 4; wq_ = wA_ + (wB_ - wA_) * k / 4; box(mb, (0, yh_ + 0.13, zq_), (2 * wq_ - 0.2, 0.02, 0.05), "dark")
        box(mb, (0, yh_ + 0.13, (zA_ + zB_) / 2), (0.05, 0.02, abs(zB_ - zA_) - 0.2), "dark")
hz_, hx_, hl_, hw_ = Sn.get("steerHatch", [118.0, 3.05, 2.2, 1.0])
yy = deckY(hz_); blk(mb, (hx_, yy, hz_), hw_ + 0.2, 0.42, hl_ + 0.2, "steel2", 0.45)                  # 舵機室艙口（橢圓圍緣＋蓋）
blk(mb, (hx_, yy + 0.42, hz_), hw_ + 0.05, 0.06, hl_ + 0.05, "steel", 0.4)
if CINE:
    for dz in (-0.6, 0.6): box(mb, (hx_ + 0.62, yy + 0.3, hz_ + dz), (0.08, 0.12, 0.2), "dark")   # 鉸鏈
    for k in range(6): a_ = 2 * math.pi * k / 6; box(mb, (hx_ + 0.62 * math.cos(a_), yy + 0.46, hz_ + 1.15 * math.sin(a_)), (0.1, 0.05, 0.1), "dark")   # 扣具
mz_, mx_ = Sn.get("manhole", [120.3, -2.8]); yy = deckY(mz_)
cyl(mb, (mx_, yy, mz_), (mx_, yy + 0.25, mz_), 0.6, "steel2", 14 if CINE else 8); cyl(mb, (mx_, yy + 0.25, mz_), (mx_, yy + 0.3, mz_), 0.52, "steel", 14 if CINE else 8)
vz_, vx_ = Sn.get("vent", [120.9, 3.05]); yy = deckY(vz_)
cyl(mb, (vx_, yy, vz_), (vx_, yy + 0.9, vz_), 0.22, "steel2", 8); revolve(mb, [(0, 0.26), (0.15, 0.4), (0.3, 0.33), (0.38, 0.03)], (vx_, yy + 0.85, vz_), (0, 1, 0), "steel2", 8)
# 艦艉旗桿（線圖 1945-04-07：直立、甲板上約 10 m、頂端略後傾，前方一支斜撐；航行中軍艦旗掛在主桅斜桁，旗桿上不掛旗——旗桿頂兼天線引線端）
FS = Sn.get("flagstaff", {"z": 130.4, "h": 10.0, "rake": 0.8, "brace": [129.0, 5.2]})
yF = deckY(FS["z"]); FST = (0, yF + FS["h"], FS["z"] + FS["rake"])
cyl(mb, (0, yF, FS["z"]), FST, 0.11, "dark", 8, True, 0.05)
cyl(mb, (0, yF, FS["brace"][0]), (0, yF + FS["brace"][1], FS["z"] + FS["rake"] * FS["brace"][1] / FS["h"]), 0.06, "dark", 6)
blk(mb, (0, yF, FS["z"]), 0.7, 0.18, 0.7, "steel2", 0.2)
box(mb, (0, deckY(130.6) + 0.15, 130.9), (0.6, 0.3, 0.3), "steel2")                                   # 艉燈座
if CINE:
    cyl(mb, (0, yF + 0.9, FS["z"] + 0.07), (0, yF + 0.9, FS["z"] + 0.42), 0.04, "dark", 4); box(mb, (0, yF + 0.9, FS["z"] + 0.45), (0.12, 0.2, 0.06), "dark")   # 揚旗索栓
    revolve(mb, [(0, 0.1), (0.12, 0.13), (0.22, 0.03)], FST, (0, 1, 0), "dark", 8)                   # 旗桿頂球
finish(mb, "stern")
# 水上機（另成節點 planes，掛在 LOD0／CINE 下；index.html 可整個隱藏）：1945-04-07 06:00 大和唯一搭載的零式水上偵察機已發進、往指宿基地（ja.wikipedia〈坊ノ岬沖海戦〉），
# 所以戰鬥時（12:30 起）艦上沒有飛機；這裡只放「出擊前（4/6 德山出港〜4/7 06:00）」的 1 架零式水偵（E13A）在右舷彈射器上，機首朝射出端（艦艉）
pmb = MB(); mb = pmb
def e13a(c, rot):
    """零式水上偵察機（E13A，低多邊形）：低單翼、長座艙罩、雙浮筒、星型發動機。原點＝浮筒底；rot＝0 時機首朝 −z。"""
    P_ = lambda p: xf(p, c, rot); D_ = xf((0, 0, 1), (0, 0, 0), rot)
    revolve(mb, [(0, 0.15), (0.3, 0.62), (1.2, 0.68), (3.0, 0.62), (6.0, 0.42), (9.4, 0.12)], P_((0, 2.9, -4.2)), D_, "plane", 10 if CINE else 8)   # 機身
    cyl(mb, P_((0, 2.9, -4.25)), P_((0, 2.9, -4.0)), 0.66, "dark", 10)                                # 發動機罩前緣
    box(mb, P_((0, 3.55, -0.6)), (0.62, 0.42, 4.6), "glass", rot)                                     # 長座艙罩
    if CINE:
        for k in range(5): box(mb, P_((0, 3.58, -2.6 + k * 1.0)), (0.66, 0.46, 0.06), "plane", rot)
    wing = [(-7.25, 0.9), (-2.0, 2.0), (2.0, 2.0), (7.25, 0.9)]
    for (x0, c0), (x1, c1) in zip(wing, wing[1:]):                                                     # 主翼（梯形）
        zc0, zc1 = -1.4 + (2.0 - c0) * 0.35, -1.4 + (2.0 - c1) * 0.35
        v_ = [mb.v(*P_((x0, 2.45, zc0 - c0 / 2))), mb.v(*P_((x1, 2.45, zc1 - c1 / 2))), mb.v(*P_((x1, 2.45, zc1 + c1 / 2))), mb.v(*P_((x0, 2.45, zc0 + c0 / 2)))]
        w_ = [mb.v(*P_((x0, 2.6, zc0 - c0 / 2))), mb.v(*P_((x1, 2.6, zc1 - c1 / 2))), mb.v(*P_((x1, 2.6, zc1 + c1 / 2))), mb.v(*P_((x0, 2.6, zc0 + c0 / 2)))]
        mb.f(v_[::-1], "plane"); mb.f(w_, "plane"); mb.f((v_[0], v_[1], w_[1], w_[0]), "plane"); mb.f((v_[2], v_[3], w_[3], w_[2]), "plane")
    for s_ in (-1, 1):
        cyl(mb, P_((s_ * 4.2, 2.62, -1.6)), P_((s_ * 4.2, 2.63, -1.6)), 0.36, "red", 10)              # 日之丸（翼上）
    box(mb, P_((0, 3.0, 4.6)), (4.4, 0.1, 1.2), "plane", rot)                                         # 水平尾翼
    box(mb, P_((0, 3.8, 4.8)), (0.1, 1.7, 1.5), "plane", rot)                                         # 垂直尾翼
    for s_ in (-1, 1):
        revolve(mb, [(0, 0.05), (0.7, 0.4), (2.6, 0.46), (5.6, 0.12)], P_((s_ * 1.7, 0.45, -3.6)), D_, "plane", 8 if CINE else 6)   # 浮筒
        for dz in (-2.2, -0.4): cyl(mb, P_((s_ * 1.7, 0.85, dz)), P_((s_ * 0.6, 2.45, dz + 0.2)), 0.06, "dark", 4)
    if not CINE:   # 螺旋槳（停放中：三片槳葉；原本的轉動盤在近景距離看是一塊黑圓板——近景模式也沿用 LOD0 的 planes 節點）
        for k in range(3): a_ = 2 * math.pi * k / 3 + 0.3; cyl(mb, P_((0.12 * math.cos(a_), 2.9 + 0.12 * math.sin(a_), -4.5)), P_((1.4 * math.cos(a_), 2.9 + 1.4 * math.sin(a_), -4.5)), 0.08, "dark", 4)
        cyl(mb, P_((0, 2.9, -4.4)), P_((0, 2.9, -4.75)), 0.2, "dark", 6, True, 0.05)
    if CINE:
        for k in range(14): a_ = 2 * math.pi * k / 14; cyl(mb, P_((0.52 * math.cos(a_), 2.9 + 0.52 * math.sin(a_), -4.1)), P_((0.6 * math.cos(a_), 2.9 + 0.6 * math.sin(a_), -4.15)), 0.1, "dark", 4)   # 汽缸頭
        revolve(mb, [(0, 0.02), (0.15, 0.2), (0.4, 0.22)], P_((0, 2.9, -4.85)), D_, "dark", 10)   # 槳轂
        for k in range(3):
            a_ = 2 * math.pi * k / 3 + 0.3; d_ = (math.cos(a_), math.sin(a_))
            cyl(mb, P_((d_[0] * 0.15, 2.9 + d_[1] * 0.15, -4.5)), P_((d_[0] * 1.4, 2.9 + d_[1] * 1.4, -4.5)), 0.07, "dark", 4)
for sg, zl_ in Sn.get("planesOn", [[1, 2.4]]):   # [舷, 機身中心距旋轉台（沿樑往射出端）]
    a = sg * Sn["catAng"]; c = xf((0, CH0 + 1.37 + 0.55, zl_), (sg * CATX, deckY(CATP), CATP), a); e13a(c, a + math.pi)
mb = MB()   # 之後的程式另開

# ---------------- 主砲塔、副砲塔（可動節點） ----------------
LOD0 = empty("CINE" if CINE else "LOD0", (0, 0, 0))
if len(pmb.bm.faces): PLN = finish(pmb, "planes", static=False); PLN.parent = LOD0   # 第 5 輪：水上機另成節點（index.html 依時段整個隱藏／顯示）
# 艦首細節第三輪：砲衣仰角穿模修正。
#  v0.43：整個砲衣（框＋袋）掛在砲管樞紐上跟著俯仰；砲耳在砲塔正面後 4.4 m（主砲），仰角 26° 以上砲管就從砲塔頂穿出，砲衣根部也離開正面。
#  現在：(1) 砲耳往前移到正面後約 1.5 m（主砲 trunZ −3.2→−6.05、副砲 −1.6→−2.85），砲管網格往後平移同樣距離，0° 時砲口與砲管外形的位置不變；
#        (2) 框（圓角長方形＋扣件）改掛在砲塔殼上（跟砲塔轉、不跟砲管俯仰），框頂加高到 bagFrame[1]，0°～45°（副砲 54°）砲管都從框內出來；
#        (3) 袋身（canvasB）是砲管網格的子網格 <砲>g<k>b，帶 4 個變形目標 el15／el30／el45／el60：根部頂點固定在砲塔（以砲管座標看是反向旋轉），
#            前段漸變到跟砲管走；每個目標再推出砲管外、推到砲塔正面之前。index.html 依砲管樞紐的仰角設定權重（out/index_suggest.diff）；沒套時權重 0＝舊行為。
BAG_EL = (15, 30, 45, 60)
def bag_dims(Sh, r0):
    k2 = r0 / 0.578; bf = Sh.get("bagFrame")
    fw, ft, fb = (bf[0], bf[1], bf[2]) if bf else (0.86 * k2, 0.95 * k2, 1.45 * k2)
    return k2, fw, ft, fb, 1.25 * k2
def bag_frame_pt(fw, ft, fb, ph, sc=1.0):   # 圓角長方形（超橢圓 n＝4），上下不對稱
    c, s_ = math.cos(ph), math.sin(ph); e = 0.5
    return (fw * sc * math.copysign(abs(c) ** e, c), (ft if s_ > 0 else fb) * sc * math.copysign(abs(s_) ** e, s_))
def bag_frame(mb, Sh, h, lf, sl, x, r0):
    """砲衣框（砲塔殼上，砲塔局部座標）：扁鋼框條＋扣件（每約 0.2 m）。"""
    k2, fw, ft, fb, Lg = bag_dims(Sh, r0); trY, trZ = Sh["trunY"], Sh["trunZ"]
    zt = lambda yl: -lf + sl * ((yl + trY) / h) - 0.03                    # 砲塔正面（砲塔局部 z）
    NF = 32; fr = [bag_frame_pt(fw, ft, fb, 2 * math.pi * kk / NF) for kk in range(NF)]
    for kk in range(NF):
        a_, b_ = fr[kk], fr[(kk + 1) % NF]
        cyl(mb, (x + a_[0], trY + a_[1], zt(a_[1]) - 0.01), (x + b_[0], trY + b_[1], zt(b_[1]) - 0.01), 0.035 * k2, "steel2", 4, False)
    per = sum(math.hypot(fr[(kk + 1) % NF][0] - fr[kk][0], fr[(kk + 1) % NF][1] - fr[kk][1]) for kk in range(NF)); nb = max(12, int(per / 0.2))
    for j in range(nb):
        fx, fy = bag_frame_pt(fw, ft, fb, 2 * math.pi * j / nb); box(mb, (x + fx, trY + fy, zt(fy) - 0.045), (0.06 * k2, 0.06 * k2, 0.04), "dark")
def blast_bag(mb, Sh, h, lf, sl, x, r0, gi):
    """砲衣袋身（近景）：砲管樞紐局部座標（原點＝耳軸、砲管朝 −z）。根部＝框（bag_frame，在砲塔殼上）；
    袋身往前 Lg 收束到砲身（兩道綁索＋0.3 m 布套），鬆垂（下半往下墜）、外鼓，斜向不規則摺痕（摺谷頂點色暗）。"""
    k2, fw, ft, fb, Lg = bag_dims(Sh, r0); trY, trZ = Sh["trunY"], Sh["trunZ"]
    zf = lambda yl: -lf + sl * ((yl + trY) / h) - trZ - 0.03        # 砲塔正面（局部 z）
    rnd = random.Random(31 + gi * 7 + int(abs(x) * 10) + int(k2 * 100))
    K, NR = 40, 11; rb_ = r0 * 0.9 + 0.035; zg = zf(0) - Lg
    UPK = min(1.0, max(0.0, (ft - rb_ - 0.3) / 0.5))                    # 框頂離砲管上緣 0.3 m 以下＝0（v0.42 式上段外鼓）、0.8 m 以上＝1（v0.44 式上段順正面下垂）
    ph0 = [rnd.uniform(0, 6.28) for _ in range(4)]; tw = rnd.uniform(0.35, 0.7) * rnd.choice((-1, 1))
    rings = []; cols = []
    for i in range(NR + 1):
        t = i / NR; row = []; crow = []
        for kk in range(K):
            ph = 2 * math.pi * kk / K; fx, fy = bag_frame_pt(fw, ft, fb, ph); gx, gy = rb_ * math.cos(ph), rb_ * math.sin(ph)
            up_ = max(0.0, math.sin(ph)) * UPK                              # 上半（框頂加高後）：帆布先順著砲塔正面往下垂到砲身，再往前收束——0° 時上段貼著正面，不往前鼓（側面剪影的 1／2 番砲塔前緣不變）；第 5 輪框頂降回砲管上緣上 0.4 m，UPK 隨框頂高度遞減
            e_ = t ** (1.5 - 0.75 * up_)                                    # 靠框處寬、近砲身才收（上半收得早）
            px, py = fx + (gx - fx) * e_, fy + (gy - fy) * e_
            z0 = zf(fy) + (zf(py) - zf(fy)) * up_; z1 = zg; wz = 1 - (1 - t) ** 1.3; wz += (t ** 2.2 - wz) * up_
            pz = z0 + (z1 - z0) * wz
            bul = math.sin(math.pi * t) ** 0.8 * (1 - 0.65 * up_)
            rr = math.hypot(px, py) + 1e-6; nx_, ny_ = px / rr, py / rr
            f_ = (math.sin(7 * (ph + tw * t) + ph0[0]) * 0.55 + math.sin(11 * (ph - 0.6 * tw * t) + ph0[1]) * 0.35 + math.sin(3 * ph + ph0[2]) * 0.3
                  + math.sin(17 * ph + 4.0 * t + ph0[3]) * 0.18 + math.sin(5 * ph - 7.0 * t + ph0[0] * 1.7) * 0.22)
            fold = math.copysign(abs(f_) ** 0.75, f_) * (1.0 if f_ > 0 else 1.25)                  # 摺谷比摺峰尖
            amp = 0.12 * k2 * bul * (0.65 + 0.35 * math.sin(2 * ph + ph0[3]))
            out = 0.07 * k2 * bul + amp * fold
            sag = 0.3 * k2 * bul * (0.3 + 0.7 * max(0.0, -math.sin(ph)))   # 下半往下墜
            row.append(mb.v(px + nx_ * out, py + ny_ * out - sag, pz)); crow.append(0.8 + 0.3 * max(-1.0, min(1.0, fold)) * bul - 0.12 * (1 - bul) * (1 if i else 0))
        rings.append(row); cols.append(crow)
    cB = [srgb(v) for v in P["colors"]["canvasB"]]
    for i in range(NR):
        for kk in range(K):
            k1 = (kk + 1) % K; fc = mb.f((rings[i][kk], rings[i + 1][kk], rings[i + 1][k1], rings[i][k1]), "canvasB")
            if fc is not None:
                for l, cc in zip(fc.loops, (cols[i][kk], cols[i + 1][kk], cols[i + 1][k1], cols[i][k1])):
                    l[mb.col] = (cB[0] * cc, cB[1] * cc, cB[2] * cc * 0.98, 1)
    # 布套（收束處往前 0.3 m 包在砲身上）
    revolve(mb, [(-zg - 0.02, rb_ + 0.02), (-zg + 0.12, rb_), (-zg + 0.32, r0 * 0.88 + 0.02), (-zg + 0.36, r0 * 0.88)], (0, 0, 0), (0, 0, -1), "canvasB", 20, False)
    return zg
def bag_morph(ob, Sh, h, lf, sl, r0):
    """砲衣袋身的仰角變形目標（Blender shape keys → glTF morph targets el15…el60）。頂點位置以砲管局部座標（仰角 0）表示：
    權重 w＝離砲塔正面的距離／袋長（0＝根部固定在砲塔，1＝收束處跟砲管）。仰角 θ 時：q＝w·p＋(1−w)·Rx(−θ)p，
    再推出砲管外（半徑＋5 cm）、推到砲塔正面（與頂板前緣）之前 3 cm。"""
    k2, fw, ft, fb, Lg = bag_dims(Sh, r0); trY, trZ = Sh["trunY"], Sh["trunZ"]
    zface = lambda yl: -lf + sl * ((yl + trY) / h) - trZ                 # 砲管局部（仰角 0）＝砲塔座標減去樞紐
    yroof = h - trY; zroof = zface(yroof); rmin = r0 * 0.9 + 0.05
    ob.shape_key_add(name="Basis", from_mix=False)
    G_ = [Gm(v.co) for v in ob.data.vertices]
    W_ = []
    for g in G_:
        s_ = (zface(g[1]) - g[2]) / Lg; s_ = min(1.0, max(0.0, s_)); W_.append(s_ * s_ * (3 - 2 * s_))
    for el in BAG_EL:
        th = math.radians(el); c_, s_ = math.cos(th), math.sin(th); sk = ob.shape_key_add(name="el%d" % el, from_mix=False)
        for i, (g, w) in enumerate(zip(G_, W_)):
            x, y, z = g
            ty, tz = y * c_ + z * s_, -y * s_ + z * c_                     # Rx(−θ)：砲塔上的固定點在砲管座標的位置
            qy, qz = w * y + (1 - w) * ty, w * z + (1 - w) * tz
            rr = math.hypot(x, qy)
            if rr < rmin and qz < 0.5:                                      # 不進砲管
                if rr < 1e-6: qy = rmin
                else: x, qy = x * rmin / rr, qy * rmin / rr
            Py, Pz = qy * c_ - qz * s_, qy * s_ + qz * c_                   # Rx(θ)：回到砲塔座標
            lim = (zface(Py) if Py <= yroof else zroof) - 0.03
            if Pz > lim: Pz = lim
            qy, qz = Py * c_ + Pz * s_, -Py * s_ + Pz * c_
            sk.data[i].co = B(x, qy, qz)
def turret(t, Sh, roof_aa):
    name = t["name"]; cy = t["y"]; cz = t["z"]; rot = t["rot"]
    piv = empty(name, (0, cy, cz), LOD0, {"turret": 1, "base": rot})
    if rot: piv.rotation_euler = (0, 0, rot)   # Blender z 軸＝遊戲 y 軸
    mb = MB(); w, lf, lr, h, sl = Sh["w"], Sh["lf"], Sh["lr"], Sh["h"], Sh["slope"]
    a = w / 2; k_ = w / 14.6; rs_ = Sh.get("rs", 1.0)
    # 砲塔殼：低而寬，前面大斜面、前角斜切、側面微內傾、後面略後傾（線圖：長 17.8、高 4.0、寬 13.6）
    bot = [(-a * 0.6, -lf), (a * 0.6, -lf), (a, -lf + 3.0 * k_), (a, lr - 1.2 * k_), (a * 0.92, lr), (-a * 0.92, lr), (-a, lr - 1.2 * k_), (-a, -lf + 3.0 * k_)]
    top = [(-a * 0.52, -lf + sl), (a * 0.52, -lf + sl), (a * 0.9, -lf + sl + 1.6 * k_), (a * 0.9, lr - rs_ - 1.0 * k_), (a * 0.84, lr - rs_), (-a * 0.84, lr - rs_), (-a * 0.9, lr - rs_ - 1.0 * k_), (-a * 0.9, -lf + sl + 1.6 * k_)]
    prism(mb, (0, 0, 0), [(0, bot), (h, top)], "steel")
    cyl(mb, (0, -t.get("barbH", 2.6), 0), (0, 0.05, 0), Sh["barbR"], "steel", 36)                  # 砲座（露出甲板的部分）
    cyl(mb, (0, -0.05, 0), (0, 0.12, 0), Sh["barbR"] + 0.12, "steel2", 36)                          # 旋轉部下緣
    # 測距儀耳（砲塔後部兩側）
    rf = Sh["rf"]; ry = h * 0.6; rz = lr - 3.1 * k_
    cyl(mb, (-rf / 2, ry, rz), (rf / 2, ry, rz), 0.48 * (w / 14.6), "steel2", 10)
    for sg in (-1, 1):
        box(mb, (sg * (rf / 2 - 0.2), ry, rz), (0.9 * w / 14.6, 1.25 * w / 14.6, 1.4 * w / 14.6), "steel2")
        box(mb, (sg * (rf / 2 - 0.2 + 0.45 * w / 14.6 + 0.02), ry, rz), (0.05, 0.45, 0.45), "lens")   # 稽核：貼在鏡箱端面（副砲塔較小時原本離開 0.1 m）
    # 砲眼（正面深色開口）、頂部艙口與潛望鏡罩
    for k in range(3):
        x = (k - 1) * Sh["gap"]; yp = Sh["trunY"] + 0.1; zp = -lf + sl * (yp / h) + 0.02
        box(mb, (x, yp, zp), (Sh["gap"] * 0.42, 1.15 * k_, 0.5), "dark", 0, -math.atan2(sl, h))         # 砲眼（貼在前斜面上）
    for sg in (-1, 1):
        box(mb, (sg * a * 0.45, h + 0.25, -lf + sl + 1.6), (0.9, 0.5, 1.1), "steel2")
        cyl(mb, (sg * a * 0.25, h, lr - 2.5), (sg * a * 0.25, h + 0.4, lr - 2.5), 0.45, "steel2", 8)
    # 正面裝甲接縫、側面艙門、後部出入門、頂部通風罩、側面踏梯、頂部欄杆座、測距儀罩窗
    for x in (-a * 0.3, a * 0.3): box(mb, (x, h * 0.48, -lf + sl * 0.48 - 0.01), (0.05, h * 0.92, 0.05), "steel2", 0, -math.atan2(sl, h))   # 稽核：貼齊前斜面（原本上移 0.2 m、上端離面）
    for sg in (-1, 1):
        box(mb, (sg * (a * 0.96), h * 0.42, lr - 3.6), (0.1, 1.6 * k_, 1.0 * k_), "steel2")
        for i in range(5): yq_ = 0.5 + i * 0.75 * k_; box(mb, (sg * (a * (1 - 0.1 * yq_ / h) + 0.03), yq_, lr - 1.2 * k_ - 0.45), (0.08, 0.06, 0.6 * k_), "dark")   # 稽核：踏梯橫檔貼著內傾側壁（原本下段離壁 0.1 m 懸空）
        box(mb, (sg * a * 0.45, h + 0.05, lr - 4.6 * k_), (1.6 * k_, 0.25, 1.0 * k_), "steel2")
        box(mb, (sg * a * 0.7, h + 0.1, -lf + sl + 3.0 * k_), (0.6 * k_, 0.35, 0.6 * k_), "steel2")
    box(mb, (0, h * 0.45, lr + 0.02), (1.4 * k_, 2.0 * k_, 0.12), "steel2")
    box(mb, (0, h * 0.45, lr + 0.06), (1.0 * k_, 1.6 * k_, 0.06), "dark")
    box(mb, (0, ry + 0.48 * k_ + 0.05, rz), (rf * 0.6, 0.12, 0.6 * k_), "steel2")   # 稽核：貼在測距儀筒頂（原本懸空 0.01–0.04 m）
    blk(mb, (0, h, (lr - lf + sl) / 2), w * 0.5, 0.18, (lr + lf - sl) * 0.5, "steel2", 0.6)
    for aa in roof_aa:   # 砲塔頂機砲（跟砲塔一起轉）
        mount25(mb, (aa[0], h, aa[1]), aa[2])
    if CINE:   # 近景：頂部扶手、通風蓋、艙口鉸鏈、鞭狀天線、測距儀鏡窗蓋、側面踏梯扶手、砲眼防水布
        tp_ = [(x_ * 0.96, z_) for x_, z_ in top]
        for (xa_, za_), (xb_, zb_) in zip(tp_, tp_[1:] + tp_[:1]):
            Le = math.hypot(xb_ - xa_, zb_ - za_)
            if Le < 1.0 or (za_ < -lf + sl + 0.5 and zb_ < -lf + sl + 0.5): continue
            nn_ = max(1, int(Le / 1.6))
            for i in range(nn_ + 1): t = i / nn_; cyl(mb, (xa_ + (xb_ - xa_) * t, h, za_ + (zb_ - za_) * t), (xa_ + (xb_ - xa_) * t, h + 0.55, za_ + (zb_ - za_) * t), 0.025, "dark", 4)
            cyl(mb, (xa_, h + 0.55, za_), (xb_, h + 0.55, zb_), 0.022, "dark", 4)
        for sg in (-1, 1):
            revolve(mb, [(0, 0.32), (0.45, 0.32), (0.5, 0.48), (0.62, 0.05)], (sg * a * 0.62, h, lr - 1.6 * k_), (0, 1, 0), "steel2", 10)
            for dz in (-0.35, 0.35): box(mb, (sg * a * 0.45 + sg * 0.47, h + 0.3, -lf + sl + 1.6 + dz), (0.1, 0.12, 0.2), "dark")
            box(mb, (sg * (rf / 2 + 0.29), ry, rz), (0.06, 0.55, 0.55), "steel2")
            for i in range(5): cyl(mb, (sg * (a * 0.93 + 0.12), 0.5 + i * 0.75 * k_, lr - 1.5), (sg * (a * 0.93 + 0.12), 0.5 + i * 0.75 * k_, lr - 0.9), 0.03, "dark", 4)
        cyl(mb, (a * 0.3, h, lr - 1.2), (a * 0.3, h + 4.2, lr - 1.0), 0.03, "dark", 4)
        for k in range(3):   # u1：砲衣框下方的擋水簷（砲塔正面，跟砲塔轉、不跟砲管俯仰）；艦首細節第三輪：砲衣框也改在砲塔殼上
            x = (k - 1) * Sh["gap"]; k2, fw_, ft_, fb_, Lg_ = bag_dims(Sh, 0.62 * w / 14.6); yb_ = Sh["trunY"] - fb_ - 0.12
            bag_frame(mb, Sh, h, lf, sl, x, 0.62 * w / 14.6)
            zb_ = -lf + sl * (yb_ / h)
            slab(mb, [(x - (fw_ + 0.09 * k2), yb_, zb_ + 0.02), (x + (fw_ + 0.09 * k2), yb_, zb_ + 0.02), (x + (fw_ + 0.09 * k2), yb_ - 0.05, zb_ - 0.42 * k2), (x - (fw_ + 0.09 * k2), yb_ - 0.05, zb_ - 0.42 * k2)], 0.05, "steel2")
            for sx_ in (-1, 1): slab(mb, [(x + sx_ * (fw_ + 0.09 * k2), yb_, zb_ + 0.02), (x + sx_ * (fw_ + 0.09 * k2), yb_, zb_ - 0.42 * k2), (x + sx_ * (fw_ + 0.09 * k2), yb_ + 0.35 * k2, zb_ - 0.12), (x + sx_ * (fw_ + 0.09 * k2), yb_ + 0.35 * k2, zb_ + 0.02)], 0.04, "steel2")
        # 3（砲塔網格不用 glass 材質：多一個材質＝每座砲塔多一次繪製；鏡窗用 lens 頂點色）
        # 3：頂板接縫（橫向每 ~2.2 m、縱向中線兩側）、照準潛望鏡罩的觀測窗與裝甲蓋、測距儀兩端前向鏡窗＋遮板、側面觀測口、頂部吊環
        zr0, zr1 = -lf + sl + 0.4, lr - rs_ - 0.4; nz_ = max(2, int((zr1 - zr0) / 2.2))
        for i in range(1, nz_):
            zq = zr0 + (zr1 - zr0) * i / nz_; f_ = min(1.0, (zq - (-lf + sl)) / (1.6 * k_)); xh = a * (0.52 + (0.9 - 0.52) * f_) - 0.2
            box(mb, (0, h + 0.015, zq), (2 * xh, 0.03, 0.07), "steel2")
        for xs_ in (-a * 0.28, a * 0.28): box(mb, (xs_, h + 0.015, (zr0 + zr1) / 2 + 0.5), (0.07, 0.03, zr1 - zr0 - 1.2), "steel2")
        for sg in (-1, 1):
            hx_ = sg * a * 0.45; hz_ = -lf + sl + 1.6
            box(mb, (hx_, h + 0.3, hz_ - 0.56), (0.62, 0.14, 0.03), "lens"); box(mb, (hx_, h + 0.42, hz_ - 0.62), (0.8, 0.05, 0.16), "steel")
            slab(mb, [(hx_ - 0.42, h + 0.5, hz_ - 0.5), (hx_ + 0.42, h + 0.5, hz_ - 0.5), (hx_ + 0.42, h + 0.56, hz_ + 0.5), (hx_ - 0.42, h + 0.56, hz_ + 0.5)], 0.05, "steel2")
            xe = sg * (rf / 2 - 0.2); dz_ = 0.7 * w / 14.6
            box(mb, (xe, ry + 0.1 * k_, rz - dz_ - 0.02), (0.5 * k_, 0.4 * k_, 0.04), "dark"); box(mb, (xe, ry + 0.1 * k_, rz - dz_ - 0.035), (0.4 * k_, 0.3 * k_, 0.02), "lens")
            slab(mb, [(xe - 0.32 * k_, ry + 0.36 * k_, rz - dz_ - 0.03), (xe + 0.32 * k_, ry + 0.36 * k_, rz - dz_ - 0.03), (xe + 0.32 * k_, ry + 0.5 * k_, rz - dz_ - 0.38 * k_), (xe - 0.32 * k_, ry + 0.5 * k_, rz - dz_ - 0.38 * k_)], 0.025, "steel2")
            for zo in (-lf + 3.4 * k_, -lf + 4.4 * k_):   # 側面觀測口（帶眉板）
                xo_ = sg * (a * (1 - 0.1 * 0.72) + 0.01); box(mb, (xo_, h * 0.72, zo), (0.04, 0.14, 0.42), "dark"); box(mb, (xo_ + sg * 0.05, h * 0.72 + 0.12, zo), (0.12, 0.04, 0.55), "steel")
            for zo in (-1.5 * k_, 2.5 * k_): revolve(mb, [(0, 0.1), (0.12, 0.1), (0.2, 0.06)], (sg * a * 0.75, h, zo), (0, 1, 0), "dark", 6)   # 吊環座
            for zo in (-lf + 6.2 * k_, lr - 5.2 * k_):   # 側面裝甲板接縫（縱向凸條）
                cyl(mb, (sg * (a * (1 - 0.1 * 0.04) + 0.02), h * 0.04, zo), (sg * (a * (1 - 0.1 * 0.96) + 0.02), h * 0.96, zo), 0.03, "steel2", 4)   # 稽核：縱向補強條改成沿內傾側壁（原本直立、上端離壁 0.3 m）
        def stud(c, sgx):   # 鉚釘頭：四角錐（4 面，無底），朝 ±x
            cx, cy, cz = c; tip = mb.v(cx + sgx * 0.045, cy, cz); q = [mb.v(cx, cy + dy_, cz + dz_) for dy_, dz_ in ((-0.03, -0.03), (-0.03, 0.03), (0.03, 0.03), (0.03, -0.03))]
            for i in range(4): mb.f((q[i], q[(i + 1) % 4], tip) if sgx > 0 else (q[(i + 1) % 4], q[i], tip), "steel2")
        for sg in (-1, 1):   # u1：砲塔側面板的鉚釘列（上下兩道橫列＋板縫兩側縱列，每 0.32 m）
            zs0, zs1 = -lf + 3.0 * k_ + 0.3, lr - 1.2 * k_ - 0.3; nr_ = max(2, int((zs1 - zs0) / 0.32))
            for yy_ in (h * 0.12, h * 0.86):
                f_ = yy_ / h; xw = a * (1 - f_) + a * 0.9 * f_
                for i in range(nr_ + 1): stud((sg * (xw + 0.005), yy_, zs0 + (zs1 - zs0) * i / nr_), sg)
            for zo in (-lf + 6.2 * k_ - 0.18, -lf + 6.2 * k_ + 0.18, lr - 5.2 * k_ - 0.18, lr - 5.2 * k_ + 0.18):
                nv_ = max(2, int(h * 0.8 / 0.32))
                for i in range(nv_ + 1):
                    yy_ = h * 0.12 + h * 0.74 * i / nv_; f_ = yy_ / h; xw = a * (1 - f_) + a * 0.9 * f_
                    stud((sg * (xw + 0.005), yy_, zo), sg)
        tb_ = [(x_ * 0.93, z_ + (0.25 if z_ < 0 else -0.25)) for x_, z_ in top]   # 頂板周緣螺栓列（每 0.5 m）
        for (xa_, za_), (xb_, zb_) in zip(tb_, tb_[1:] + tb_[:1]):
            Le = math.hypot(xb_ - xa_, zb_ - za_); nb_ = max(1, int(Le / 0.5))
            for i in range(nb_): t = (i + 0.5) / nb_; box(mb, (xa_ + (xb_ - xa_) * t, h + 0.02, za_ + (zb_ - za_) * t), (0.09, 0.05, 0.09), "steel2")
    hm = finish(mb, name + "m", (0, 0, 0), static=False)
    attach(hm, piv); hm.location = Vector((0, 0, 0))
    # 砲管（各自一個樞紐）：防水砲衣（布）＋砲管錐度＋砲口加厚
    BL = Sh["barrel"]; r0 = 0.62 * w / 14.6
    t0 = 1.0 - (Sh.get("trunZ0", Sh["trunZ"]) - Sh["trunZ"])   # 艦首細節第三輪：砲耳前移 → 砲管網格往後平移同樣距離（0° 時砲口與外形位置不變）
    for k in range(3):
        x = (k - 1) * Sh["gap"]; tp = (x, Sh["trunY"], Sh["trunZ"])
        gp = empty(name + "g%d" % k, (x, cy + Sh["trunY"], cz + Sh["trunZ"]), None, {"gun": 1})
        gp.parent = piv; gp.location = B(x, Sh["trunY"], Sh["trunZ"])
        mb = MB()
        dp = lf - sl * (Sh["trunY"] + 0.1) / h + Sh["trunZ"]                                          # 樞紐到砲眼的距離
        kb_ = Sh.get("bag", 1.5) / 1.5
        if CINE:   # 使用者照片 u1：砲衣＝米黃帆布袋（袋身另成子網格 <砲>g<k>b，帶仰角變形目標；框在砲塔殼上）；這裡只留兩道綁索（跟砲管）
            bmb = MB(); zg_ = blast_bag(bmb, Sh, h, lf, sl, x, r0, k); rb_ = r0 * 0.9 + 0.035
            for tb in (-zg_ + 0.06, -zg_ + 0.22):
                revolve(mb, [(tb - 0.025, rb_ + 0.035), (tb + 0.025, rb_ + 0.03)], (0, 0, 0), (0, 0, -1), "rope", 16, False)
        else: revolve(mb, [(dp - 0.8, r0 * 1.5 * kb_), (dp + 0.5, r0 * 1.42 * kb_), (dp + 1.3, r0 * 1.2 * kb_), (dp + 1.9, r0 * 0.9 * kb_)], (0, 0, 0), (0, 0, -1), "canvasB" if "canvasB" in P["colors"] else "canvas", 14)   # 防水砲衣
        if CINE:   # u1：砲身錐度＋砲口圓唇（砲口外緣倒圓、砲口面略內斜到砲膛）
            rl_ = r0 * 0.62
            revolve(mb, [(t0, r0 * 0.9), (t0 + BL * 0.25, r0 * 0.78), (t0 + BL * 0.6, r0 * 0.66), (t0 + BL * 0.9, r0 * 0.565), (t0 + BL * 0.935, r0 * 0.6), (t0 + BL - 0.12, rl_), (t0 + BL - 0.05, rl_ * 0.985), (t0 + BL - 0.015, rl_ * 0.95),
                         (t0 + BL, rl_ * 0.88), (t0 + BL + 0.008, rl_ * 0.78), (t0 + BL + 0.004, r0 * 0.38), (t0 + BL - 0.02, r0 * 0.33)], (0, 0, 0), (0, 0, -1), "steel", 22)
        else: revolve(mb, [(t0, r0 * 0.9), (t0 + BL * 0.25, r0 * 0.78), (t0 + BL * 0.92, r0 * 0.56), (t0 + BL * 0.95, r0 * 0.64), (t0 + BL, r0 * 0.62), (t0 + 0.01 + BL, r0 * 0.36)], (0, 0, 0), (0, 0, -1), "steel", 16)
        cyl(mb, (0, 0, -t0 - BL), (0, 0, -t0 - 0.02 - BL), r0 * 0.38, "dark", 10)
        if CINE:
            revolve(mb, [(t0 + BL - 1.4, r0 * 0.3), (t0 + BL + 0.01, r0 * 0.3)], (0, 0, 0), (0, 0, -1), "dark", 12, False)   # 砲膛
            for t in (0.18, 0.42, 0.7): revolve(mb, [(t0 + BL * t - 0.06, r0 * (0.9 - 0.36 * t) + 0.015), (t0 + BL * t + 0.06, r0 * (0.9 - 0.36 * t) + 0.015)], (0, 0, 0), (0, 0, -1), "steel2", 14)   # 砲管箍
            # 3：砲口蓋（木製塞子＋鋼蓋，內凹 0.12 m）：蓋面、中心握把、四道放射肋
            tq = t0 + BL - 0.12; rq = r0 * 0.3 * 0.97
            cyl(mb, (0, 0, -tq), (0, 0, -tq - 0.04), rq, "steel2", 14)
            box(mb, (0, 0, -tq - 0.07), (rq * 1.1, 0.06, 0.06), "dark"); cyl(mb, (0, 0, -tq - 0.04), (0, 0, -tq - 0.1), rq * 0.22, "dark", 8)
            for k2 in range(4): a2 = math.pi / 4 + k2 * math.pi / 2; cyl(mb, (math.cos(a2) * rq * 0.25, math.sin(a2) * rq * 0.25, -tq - 0.045), (math.cos(a2) * rq * 0.9, math.sin(a2) * rq * 0.9, -tq - 0.045), 0.018, "dark", 3, False)
        gm = finish(mb, name + "g%dm" % k, (0, 0, 0), static=False)
        gm.parent = gp; gm.location = Vector((0, 0, 0))
        if CINE:
            bo = finish(bmb, name + "g%db" % k, (0, 0, 0), static=False, sharp=0); bag_morph(bo, Sh, h, lf, sl, r0)
            bo.parent = gm; bo.location = Vector((0, 0, 0))
    return piv
def mount25(mb, c, rot, scale=1.0, small=True):
    """九六式 25 mm 三聯裝機砲：底座、旋轉座、搖架、三管、消焰器、射手座、小防盾（small＝False：箱形防盾型，不做小防盾）。"""
    s = scale
    cyl(mb, xf((0, 0, 0), c, rot), xf((0, 0.55 * s, 0), c, rot), 0.7 * s, "steel2", 8)
    box(mb, xf((0, 0.95 * s, 0.1 * s), c, rot), (1.25 * s, 0.75 * s, 1.5 * s), "steel", rot)
    for k in (-1, 0, 1):
        cyl(mb, xf((k * 0.32 * s, 1.15 * s, -0.3 * s), c, rot), xf((k * 0.32 * s, 1.35 * s, -3.0 * s), c, rot), 0.07 * s, "dark", 5)
        cyl(mb, xf((k * 0.32 * s, 1.35 * s, -3.0 * s), c, rot), xf((k * 0.32 * s, 1.37 * s, -3.3 * s), c, rot), 0.12 * s, "dark", 5)
    for sg in (-1, 1):
        box(mb, xf((sg * 0.95 * s, 0.75 * s, 0.6 * s), c, rot), (0.45 * s, 0.12 * s, 0.6 * s), "dark", rot)                    # 射手座
        box(mb, xf((sg * 0.7 * s, 0.72 * s, 0.6 * s), c, rot), (0.3 * s, 0.08 * s, 0.14 * s), "dark", rot)                     # 稽核：射手座支臂（座椅接到搖架；原本懸空）
        box(mb, xf((sg * 0.72 * s, 1.15 * s, 0.35 * s), c, rot), (0.08 * s, 0.4 * s, 0.25 * s), "dark", rot)                    # 照準器
        # 稽核：原本 small 型有「側防盾」小板（懸空、無依據：九六式三連裝本身沒有砲盾，無防盾型靠圓形防彈圍）——刪除
    # 稽核：正面小防盾同上刪除
    for k in (-1, 0, 1): box(mb, xf((k * 0.32 * s, 1.15 * s, 0.55 * s), c, rot), (0.18 * s, 0.32 * s, 0.4 * s), "dark", rot)   # 彈匣
    box(mb, xf((0, 0.3 * s, 1.55 * s), c, rot), (1.3 * s, 0.6 * s, 0.55 * s), "steel2", rot)                                   # 待用彈藥箱
    box(mb, xf((0, 0.62 * s, 1.55 * s), c, rot), (1.34 * s, 0.05 * s, 0.6 * s), "dark", rot)
    if CINE:   # 近景：槍管散熱套、錐形消焰器、手輪、環形照準器、射手座椅背、彈匣斜置
        for k in (-1, 0, 1):
            cyl(mb, xf((k * 0.32 * s, 1.17 * s, -0.4 * s), c, rot), xf((k * 0.32 * s, 1.23 * s, -1.3 * s), c, rot), 0.1 * s, "dark", 8)
            cyl(mb, xf((k * 0.32 * s, 1.37 * s, -3.3 * s), c, rot), xf((k * 0.32 * s, 1.39 * s, -3.55 * s), c, rot), 0.09 * s, "dark", 8, False, 0.13 * s)
            box(mb, xf((k * 0.32 * s, 1.42 * s, 0.45 * s), c, rot), (0.2 * s, 0.38 * s, 0.32 * s), "dark", rot)
        for sg in (-1, 1):
            cen = Vector(xf((sg * 0.78 * s, 0.85 * s, 0.25 * s), c, rot)); ax_ = Vector(xf((1, 0, 0), (0, 0, 0), rot)).normalized(); up_ = Vector((0, 1, 0)); fw_ = ax_.cross(up_)
            pts_ = [cen + (up_ * math.cos(2 * math.pi * k / 10) + fw_ * math.sin(2 * math.pi * k / 10)) * 0.22 * s for k in range(10)]
            for k in range(10): cyl(mb, tuple(pts_[k]), tuple(pts_[(k + 1) % 10]), 0.025 * s, "dark", 4, False)
            box(mb, xf((sg * 0.95 * s, 1.05 * s, 0.85 * s), c, rot), (0.42 * s, 0.5 * s, 0.06 * s), "dark", rot)
        cen = Vector(xf((0.55 * s, 1.75 * s, -0.2 * s), c, rot)); ax_ = Vector(xf((1, 0, 0), (0, 0, 0), rot)).normalized(); up_ = Vector((0, 1, 0))
        pts_ = [cen + (ax_ * math.cos(2 * math.pi * k / 12) + up_ * math.sin(2 * math.pi * k / 12)) * 0.2 * s for k in range(12)]
        for k in range(12): cyl(mb, tuple(pts_[k]), tuple(pts_[(k + 1) % 12]), 0.012 * s, "dark", 3, False)
        cyl(mb, xf((0.55 * s, 1.3 * s, -0.2 * s), c, rot), tuple(cen - up_ * 0.2 * s), 0.02 * s, "dark", 4)
M_S = P["mainShape"]; S_S = P["secShape"]
for t in P["main"]: turret(t, M_S, [(-3.9, 2.8, math.pi), (3.9, 2.8, math.pi)] if t["name"] != "T1" else [])
for t in P["sec"]: turret(t, S_S, [])

# ---------------- 細件（只在 LOD0：欄杆、救命浮器、天線、軍艦旗、單裝機砲＋沙包、機銃射擊裝置、斜梯） ----------------
mb = MB()
# 甲板邊緣欄杆（支柱每 2.4 m、上下兩道索）
zs_ = []; z = BWP[-1][1] + 0.35   # 艦首：欄杆從艏柱頭舷牆末端開始（v0.40 從 z −127）
while z < 129.5: zs_.append(z); z += 2.4
for sg in (-1, 1):
    pts_ = [(sg * (halfDeck(z) - 0.12), deckY(z), z) for z in zs_]
    for x, y, z in pts_:
        if CINE: cyl(mb, (x, y, z), (x, y + 1.0, z), 0.03, "dark", 5); box(mb, (x, y + 1.0, z), (0.07, 0.06, 0.07), "dark"); box(mb, (x - sg * 0.06, y + 0.04, z), (0.2, 0.08, 0.16), "dark")
        else: box(mb, (x, y + 0.5, z), (0.06, 1.0, 0.06), "dark")
    for (x0, y0, z0), (x1, y1, z1) in zip(pts_, pts_[1:]):
        if abs(y1 - y0) > 0.6: continue
        Lr = math.hypot(x1 - x0, z1 - z0); ang = math.atan2(x1 - x0, z1 - z0)
        for hh in (0.98, 0.5):
            if CINE:   # 扶手索微垂（鍊／鋼索）
                ya, yb = y0 + hh, y1 + hh; mid = ((x0 + x1) / 2, (ya + yb) / 2 - 0.05, (z0 + z1) / 2)
                cyl(mb, (x0, ya, z0), mid, 0.016, "dark", 4, False); cyl(mb, mid, (x1, yb, z1), 0.016, "dark", 4, False)
            else: box(mb, ((x0 + x1) / 2, (y0 + y1) / 2 + hh, (z0 + z1) / 2), (0.04, 0.04, Lr), "dark", ang)
# 救命浮器（上層結構側壁，木製方形，疊放）
for sg in (-1, 1):
    for z in (3.5, 29.5):
        for k in range(2): box(mb, (sg * (11.0 + 0.25 + k * 0.42), 13.6, z), (0.38, 1.3, 2.6), "deckwood")
    for z in (9.0, 21.0): box(mb, (sg * (15.0 + 0.25), 10.2, z), (0.4, 1.3, 2.6), "deckwood")
# 天線線纜：艦橋信號桁 → 主桅信號桁；主桅斜桁 → 艦艉；主桅頂 → 艦橋頂
MT = P["mast"]; tz0 = P["tower"]["z"]; TY = P["tower"]["cmdY"] + 0.6; TZ = P["tower"]["cmd"][1] - 0.3
WIRES = []   # 天線線纜折線（遊戲座標）：LOD0 不做網格（細圓柱 300 m 外會閃成虛線），改寫進 extras「wires」由遊戲畫成隨距離淡出的抗鋸齒細線；近景模型才有實體線纜
_WBVH = []; WSNAP = []
def _wsnap(p):
    """稽核：天線／揚索端點吸附到最近的結構面（原本 22 條端點離結構 0.15–10.6 m，線頭掛在空中）。距離 >3 m 的不吸附（回報）。"""
    if not _WBVH:
        from mathutils.bvhtree import BVHTree
        Vs, Fs = [], []
        for o in bpy.data.objects:
            if o.type != 'MESH' or o.name in ("AA25", "AA25s", "AA25t", "HA127", "HA127o"): continue
            M = o.matrix_world; b0 = len(Vs); Vs += [M @ v.co for v in o.data.vertices]; Fs += [[b0 + i for i in f.vertices] for f in o.data.polygons]
        _WBVH.append(BVHTree.FromPolygons(Vs, Fs))
    q = B(*p); hit = _WBVH[0].find_nearest(q)
    if hit[0] is None or hit[3] < 0.05 or hit[3] > 3.0: return p
    WSNAP.append(round(hit[3], 2)); g = hit[0] + hit[1] * 0.03; return Vector(Gm(g))
def wire(p0, p1, sag=0.6, n=6):
    if CINE: n *= 2
    p0, p1 = _wsnap(Vector(p0)), _wsnap(Vector(p1)); pts = [p0 + (p1 - p0) * (i / n) - Vector((0, sag * math.sin(math.pi * i / n), 0)) for i in range(n + 1)]
    WIRES.append([[round(c, 2) for c in q] for q in pts])
    if CINE:
        for a, b in zip(pts, pts[1:]): cyl(mb, tuple(a), tuple(b), 0.025, "rope", 4, False)
        for q in (pts[0], pts[-1]): box(mb, tuple(q), (0.12, 0.3, 0.12), "white")   # 礙子
for sg in (-1, 1):
    wire((sg * 4.4, TY, TZ), (sg * 4.9, qy[1], qy[2]), 0.5)
    if "struts" in MT: wire((sg * MT["struts"][1][0], MT["struts"][1][1] + 0.1, MT["struts"][1][2]), FST, 1.6, 10)   # 第 5 輪：斜桿頂 → 艦艉旗桿頂（Alexpl 側面那條長線＝空中線）
    else: wire((sg * 4.9, qy[1], qy[2]), (sg * 9.0, deckY(124.0) + 1.0, 124.0), 1.4, 10)
wire(mpt(MT["y1"]), (0, P["tower"]["hood"][1] + 3.0, P["tower"]["rfZ"] + 1.2), 0.4)
# 稽核：原本「主桅上桁 → (±4, 26.5, 56)」兩條線，終點在 3 番砲塔前上方 10 m 的空中（無任何結構），刪除
# 3：主桅支索、信號旗揚索改成遊戲與近景都有（遊戲端畫成隨距離淡出的細線）；另加艦橋信號桁揚索、艦艏旗桿→塔頂的長天線、塔頂桁→主桅的平行天線
for sg in (-1, 1):
    wire(mpt(MT["y1"] - 4.8), (sg * 8.6, 19.6, 30.5), 0.05, 3); wire(mpt(MT["y1"] - 11.2), (sg * 5.0, 19.6, 33.5), 0.05, 3)
    for i in range(3): wire((sg * (1.2 + i * 1.6), qy[1], qy[2]), (sg * (4.0 + i * 1.2), 19.6, 27.0 + i * 1.5), 0.15, 3)
    for i in range(3): wire((sg * (2.0 + i * 1.2), TY, TZ), (sg * (5.0 + i * 0.6), 19.75, 13.0 + i * 1.8), 0.1, 3)   # 艦橋信號桁 → 探照燈台前緣
    wire((sg * 3.0, P["tower"]["hood"][1] + 2.2, P["tower"]["rfZ"] + 1.2), (sg * 2.2, q2[1], q2[2]), 0.35, 6)        # 塔頂桁 → 主桅上桁（平行兩條）
wire(JACK_TOP, (0, P["tower"]["hood"][1] + 2.2, P["tower"]["rfZ"] + 1.2), 2.2, 16)              # 艦艏旗桿頂 → 塔頂（線圖；艦首：旗桿改 5.5 m、z −130）
for sg in (-1, 1):   # 塔頂桁 → 煙囪頂前緣兩側（天線引入線）、主桅中段平台 → 後部艦橋頂
    wire((sg * 3.0, P["tower"]["hood"][1] + 2.2, P["tower"]["rfZ"] + 1.2), (sg * 2.4, P["funnel"]["y1"] - 0.3, P["funnel"]["z"] + 4.2), 0.25, 6)
    wire(mpt(MT["y1"] - 11.2), (sg * 1.8, P["aft"]["y1"], P["aft"]["z"]), 0.1, 3)
# u1（1/10 模型：主桅與艦橋信號桁垂下大量信號揚索與支索）：補揚索與支索（遊戲＝隨距離淡出的細線，近景＝細圓柱＋礙子）
for sg in (-1, 1):
    for i, (dst, sag) in enumerate(((( sg * 6.5, 15.9, 38.6), 0.12), ((sg * 9.0, 12.4, 42.0), 0.15), ((sg * 11.5, 12.4, 36.0), 0.2), ((sg * 13.5, deckY(48.0) + 1.1, 48.0), 0.3))):
        wire((sg * (0.8 + i * 1.05), qy[1], qy[2]), dst, sag, 4)                                          # 主桅信號桁 → 後部艦橋／甲板室邊
    wire(mpt(MY1 - 1.0), (sg * 12.8, deckY(44.0) + 1.1, 44.0), 0.35, 8)                                  # 主桅頂支索（左右）
    wire(mpt(MY1 - 6.5), (sg * 14.0, 12.4, 24.0), 0.3, 8)
    for i in range(3): wire((sg * (1.0 + i * 1.1), TY, TZ), (sg * (7.2 + i * 0.9), 22.7, -3.0 + i * 1.6), 0.12, 4)   # 艦橋信號桁 → 第二艦橋兩翼
    wire((sg * 4.4, TY, TZ), (sg * 9.6, 15.9, -4.6), 0.2, 6)                                              # 艦橋信號桁端 → 前部甲板室
# 軍艦旗（戰鬥旗，掛在主桅斜桁端：白底、紅日偏旗桿側、16 道光芒）
def clip_rect(poly, x0, x1, y0, y1):
    def clip(poly, inside, inter):
        out = []
        for i in range(len(poly)):
            a, b = poly[i - 1], poly[i]
            if inside(b):
                if not inside(a): out.append(inter(a, b))
                out.append(b)
            elif inside(a): out.append(inter(a, b))
        return out
    for ax, val, keep in ((0, x0, 1), (0, x1, -1), (1, y0, 1), (1, y1, -1)):
        inside = lambda p, ax=ax, val=val, keep=keep: (p[ax] - val) * keep >= 0
        def inter(a, b, ax=ax, val=val):
            t = (val - a[ax]) / (b[ax] - a[ax]); return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        poly = clip(poly, inside, inter)
        if not poly: break
    return poly
# 旗幟：原本軍艦旗是烤死在 fine 網格裡的固定形狀（不會飄），改成獨立節點 flags（見下方 make_flags，index.html FLAG 區塊用頂點著色器飄動）
# 單裝 25 mm 機砲（甲板上，沙包圍）
def single25(c, rot):
    x, y, z = c
    revolve(mb, [(0, 1.75), (0.85, 1.55)], (x, y, z), (0, 1, 0), "sand", 14, False)
    revolve(mb, [(0, 1.25), (0.85, 1.25)], (x, y, z), (0, 1, 0), "sand", 14, False)
    for k in range(14):   # 沙包頂（一圈小凸塊）
        a_ = 2 * math.pi * k / 14; box(mb, (x + 1.5 * math.cos(a_), y + 0.92, z + 1.5 * math.sin(a_)), (0.55, 0.18, 0.4), "sand", -a_)
    cyl(mb, (x, y, z), (x, y + 0.9, z), 0.18, "steel2", 8)
    box(mb, xf((0, 1.1, 0.1), c, rot), (0.45, 0.4, 0.9), "steel", rot)
    cyl(mb, xf((0, 1.2, -0.3), c, rot), xf((0, 1.32, -2.6), c, rot), 0.06, "dark", 5)
    box(mb, xf((0, 1.25, -0.5), c, rot), (0.9, 0.7, 0.05), "steel2", rot)
    box(mb, xf((0, 1.42, 0.2), c, rot), (0.18, 0.3, 0.4), "dark", rot)
for x, z in P["single25"]:
    for sg in (-1, 1): single25((sg * x, deckY(z), z), (0.9 if z < 0 else 2.4) * -sg)
# 九五式機銃射擊裝置（上層甲板四角）
for sg in (-1, 1):
    for x, y, z in ((8.4, 15.8, -2.6), (9.0, 15.8, 36.0)):
        x *= sg; cyl(mb, (x, y, z), (x, y + 1.0, z), 0.2, "steel2", 6)
        box(mb, (x, y + 1.2, z), (1.4, 0.3, 0.4), "steel"); box(mb, (x, y + 1.25, z - 0.21), (0.9, 0.18, 0.04), "lens")
        box(mb, (x, y + 0.04, z + 0.5), (0.6, 0.08, 0.5), "dark")   # 稽核：原本懸在柱旁 0.5 m 空中的小板 → 射手腳踏台（貼甲板）
# 斜梯（上層結構各層之間）
def ladder(p0, p1, wdt=0.7):
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0; n = max(2, int(d.length / 0.3))
    side = Vector((0, 1, 0)).cross(d).normalized() * wdt / 2 if abs(d.x) + abs(d.z) > 0.01 else Vector((wdt / 2, 0, 0))
    for sgn in (-1, 1): cyl(mb, tuple(p0 + side * sgn), tuple(p1 + side * sgn), 0.05, "dark", 4)
    for i in range(1, n): q = p0 + d * (i / n); cyl(mb, tuple(q - side), tuple(q + side), 0.03, "dark", 3, False)
for sg in (-1, 1):
    ladder((sg * 13.4, 12.2, -0.4), (sg * 11.2, 15.8, 2.2))
    ladder((sg * 9.6, 15.8, 34.8), (sg * 5.5, 19.5, 31.8))
    ladder((sg * 16.2, 8.3, 41.5), (sg * 15.2, 12.2, 38.6))
if CINE:   # 3（劇照比對 #10）：近景人員（瞭望員、單裝機砲員、甲板應急班）、救生圈、錨鏈甲板管口
    Tw = P["tower"]
    for sg in (-1, 1):
        crew(mb, (sg * 5.6, Tw.get("wingY", Tw["bridgeY"]) + 0.225, Tw["cmd"][0] + 2.3), -sg * math.pi / 4, 2)                     # 艦橋兩翼瞭望
        for k in (4, 5, 6):
            a_ = 2 * math.pi * k / 10 * (1 if sg > 0 else -1); c0_, c1_, cw_ = Tw["cmd"]
            x, z = (cw_ / 2 - 1.2) * math.sin(a_), (c0_ + c1_) / 2 + ((c1_ - c0_) / 2 - 1.2) * math.cos(a_)
            if sg < 0 and k == 5: continue
            crew(mb, (x, Tw["cmdY"], z), math.atan2(-x, -(z - (c0_ + c1_) / 2) - 1e-6), 2)   # 防空指揮所（面向外）
        for x, z in P["single25"]:
            crew(mb, (sg * x + 0.0, deckY(z) + 0.05, z + 0.6), (0.9 if z < 0 else 2.4) * -sg, 1)
        for gx, gz, n_ in ((6.5, -64.0, 3), (12.5, -36.0, 2), (6.0, 80.0, 3), (13.0, 60.0, 2)):                 # 甲板應急班
            for i in range(n_): crew(mb, (sg * (gx + 0.7 * i), deckY(gz + 0.5 * i) + 0.02, gz + 0.5 * i), sg * (0.6 + 0.9 * i), 0)
        for z in (13.0, 26.0): lifebuoy(mb, (sg * 15.0, 9.2, z), (sg, 0))
        wt_ = tbody(25.39)[0]; lifebuoy(mb, (sg * ((wt_ + 1.6) / 2 + 0.02), 25.95, 6.5), (sg, 0))
        for z in (-60.0, 100.0): lifebuoy(mb, (sg * (halfDeck(z) - 0.05), deckY(z) + 0.55, z), (sg, 0))
fine = finish(mb, "fine", static=False, sharp=0); fine.parent = LOD0
# ---------------- 旗幟（會飄的旗：獨立節點 flags，index.html 的 FLAG 區塊以頂點著色器依視風飄動） ----------------
# 查證（tools/cine/bow_refs.md §9、docs/audit_yamato.md）：1945-04-07 出擊時
#   主桅斜桁＝軍艦旗（航海中常時掲揚於斜桁；出擊戰鬥時掲於後部マスト的軍艦旗即「戦闘旗」）——ja.wikipedia〈軍艦旗〉、Alexpl 線圖
#   主桅頂（頂桅頂）＝中將旗（第二艦隊司令長官 伊藤整一中將座乗）：白地八條旭日、上緣紅帶——Alexpl 線圖在主桅頂畫一面旭日系旗；意匠依 RMG 少將旗（上下紅邊）類推（中）
#   艦橋信號桁右舷端＝Z 旗（Alexpl 線圖；文字史料未找到，低～中）；艦首旗：航行中不掲（停泊時才掲），不做
# 網格：每面旗一個格子（遊戲 10×6、近景 24×14），靜止形狀＝由旗桿側（hoist）往 +z（艦艉，順艦速視風）平展；
# UV0＝圖集（1536×512，三格）、UV1＝(u 沿旗長 0–1, 旗長 m)：著色器用 hoist＝position − (0,0,u·L) 還原旗桿點再依風向轉、加波動。
FLAGS = [   # [名稱, hoist 頂點 (x,y,z), 旗長 L, 旗高 Hh, 圖集格]
    ["ensign", (GAFF[0], GAFF[1] - 0.15, GAFF[2] + 0.15), 4.32, 2.88, 0],      # 八幅（一幅 36 cm，縱橫 2:3）
    ["vadm", (0, MY1 - 0.25, mpt(MY1)[2] + 0.12), 2.7, 1.8, 1],                # 中將旗（約五幅）
    ["zflag", ZYARD, 1.25, 1.0, 2]]
def flag_tex(path):
    from PIL import Image as _I, ImageDraw as _D
    W, H = 768, 512; out = _I.new("RGB", (1536, 512), (255, 255, 255))
    def sun(cx, cy_, r, rays, ray_r):
        im = _I.new("RGB", (W, H), (250, 250, 246)); d = _D.Draw(im)
        for k in range(rays):
            a0 = 2 * math.pi * (k - 0.25) / rays; a1 = 2 * math.pi * (k + 0.25) / rays
            d.polygon([(cx, cy_), (cx + ray_r * math.cos(a0), cy_ + ray_r * math.sin(a0)), (cx + ray_r * math.cos(a1), cy_ + ray_r * math.sin(a1))], fill=(190, 0, 28))
        d.ellipse([cx - r, cy_ - r, cx + r, cy_ + r], fill=(190, 0, 28)); return im, d
    im, d = sun(W / 3, H / 2, H / 4, 16, 2000)                 # 軍艦旗：日章直徑＝旗高 1/2、中心偏旗竿側 旗長 1/6、16 條光芒
    out.paste(im.resize((512, 512), _I.LANCZOS), (0, 0))
    im, d = sun(W / 2, H / 2 + H / 16, H / 4.4, 8, 2000)      # 中將旗：八條旭日置中、上緣紅帶（旗高 1/8）
    d.rectangle([0, 0, W, H / 8], fill=(190, 0, 28)); out.paste(im.resize((512, 512), _I.LANCZOS), (512, 0))
    im = _I.new("RGB", (W, H)); d = _D.Draw(im); c_ = (W / 2, H / 2)   # Z 旗：上黃、旗竿側黑、下紅、外側藍
    d.polygon([(0, 0), (W, 0), c_], fill=(245, 200, 0)); d.polygon([(0, 0), (0, H), c_], fill=(18, 18, 20)); d.polygon([(0, H), (W, H), c_], fill=(200, 16, 30)); d.polygon([(W, 0), (W, H), c_], fill=(20, 50, 160))
    out.paste(im.resize((512, 512), _I.LANCZOS), (1024, 0))
    out = out.filter(ImageFilter.GaussianBlur(0.6)); out.save(path); return path
def make_flags():
    path = flag_tex(os.path.join(TEXD, "_flag_atlas.png"))
    m = bpy.data.materials.new("flag"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path); nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.92; b.inputs["Metallic"].default_value = 0.0; m.use_backface_culling = False
    bm = bmesh.new(); uv0 = bm.loops.layers.uv.new("UVMap"); uv1 = bm.loops.layers.uv.new("UVFlag")
    NU, NV = (24, 14) if CINE else (10, 6)
    for name, (hx, hy, hz), Lf, Hf, slot in FLAGS:
        g = [[bm.verts.new(B(hx, hy - Hf * j / NV, hz + Lf * i / NU)) for j in range(NV + 1)] for i in range(NU + 1)]
        for i in range(NU):
            for j in range(NV):
                f = bm.faces.new((g[i][j], g[i][j + 1], g[i + 1][j + 1], g[i + 1][j]))
                for l in f.loops:
                    co = Gm(l.vert.co); u = (co[2] - hz) / Lf; v = (hy - co[1]) / Hf
                    l[uv0].uv = ((slot + u) / 3.0, 1.0 - v); l[uv1].uv = (u, Lf)
    me = bpy.data.meshes.new("flags"); bm.to_mesh(me); bm.free()
    for p_ in me.polygons: p_.use_smooth = True
    me.materials.append(m); ob = bpy.data.objects.new("flags", me); bpy.context.collection.objects.link(ob); ob.parent = LOD0
    ob["flags"] = json.dumps([[n, [round(c, 3) for c in h], L_, H_] for n, h, L_, H_, _ in FLAGS], ensure_ascii=False)
    nodes["flags"] = ob; return ob
FLAGN = make_flags()

# ---------------- 機砲座、高角砲座原型 ----------------
mb = MB(); mount25(mb, (0, 0, 0), 0.0)
# 圓形防彈圍（1945 線圖俯視：機砲座是直徑約 5 m 的大圓筒，舷邊的會伸出甲板外；遠看上層結構的「毛茸茸」輪廓主要來自這些圓筒）
AR = 2.5
revolve(mb, [(0, AR), (1.15, AR)], (0, 0, 0), (0, 1, 0), "steel2", 18, False)
revolve(mb, [(0, AR - 0.13), (1.15, AR - 0.13)], (0, 0, 0), (0, 1, 0), "steel2", 18, False)
revolve(mb, [(1.15, AR - 0.13), (1.15, AR)], (0, 0, 0), (0, 1, 0), "steel2", 18, False)
cyl(mb, (0, -0.02, 0), (0, 0.04, 0), AR, "steel2", 18)                                              # 台面
cyl(mb, (0, -0.9, 0), (0, -0.02, 0), AR * 0.55, "steel2", 12, False, AR)                           # 下方漏斗形托座（伸出甲板外的不懸空）
if CINE:   # 3：機砲座內的待用彈藥櫃（沿防彈圍內壁、砲後半圈 4 個，蓋縫＋扣環）、防彈圍頂緣捲邊、圍外踏階
    for a_ in (-1.35, -0.6, 0.6, 1.35):
        c_ = (1.95 * math.sin(a_), 0.0, 1.95 * math.cos(a_))
        box(mb, xf((0, 0.42, 0), c_, a_), (1.0, 0.8, 0.45), "steel2", a_)
        box(mb, xf((0, 0.7, -0.235), c_, a_), (0.98, 0.025, 0.02), "dark", a_)
        for sx in (-0.3, 0.3): box(mb, xf((sx, 0.55, -0.24), c_, a_), (0.08, 0.1, 0.03), "dark", a_)
    revolve(mb, [(1.12, AR + 0.03), (1.2, AR + 0.03), (1.2, AR - 0.16)], (0, 0, 0), (0, 1, 0), "steel", 18, False)
    for a_ in (2.6, 3.68):
        box(mb, xf((0, 0.35, AR + 0.15), (0, 0, 0), a_), (0.6, 0.06, 0.3), "dark", a_); box(mb, xf((0, 0.75, AR + 0.05), (0, 0, 0), a_), (0.5, 0.05, 0.12), "dark", a_)
    # 3（劇照比對 #10）：防彈吊床捆（白灰帆布，沿防彈圍頂緣、避開砲口正前方 ±27°）、機砲員 3 名（射手 2 蹲、裝填手 1 站）
    for f0, f1 in ((0.5, 0.85), (1.15, 1.5)):
        mattress(mb, [((AR - 0.1) * math.sin(math.pi * f), (AR - 0.1) * math.cos(math.pi * f)) for f in np.linspace(f0, f1, 5)], 1.15, 0.17, 1, "hammock")
    crew(mb, (-0.95, 0.05, 0.75), 0.0, 1); crew(mb, (0.95, 0.05, 0.75), 0.0, 1); crew(mb, (0.3, 0.05, 1.95), 0.4, 0)
AAP = finish(mb, "AA25", static=False)
# 艦首細節第三輪：箱形防盾（爆風避盾）型三連裝 AA25s。大和型的機砲防盾是非防彈的爆風避盾（主砲發砲爆風），竣工時 8 基全部有；
# 1944 增設於遮蔽甲板的有背較高的另一型；1944-11 以後舷側 5 基是天井外周有邊緣的簡易型（tools/cine/bow_refs.md §6）。這裡做成一型：
# 寬 2.9、高 2.0、深 2.75 m 的箱，正面略後傾、開一道橫向槍口（三管由此伸出）＋兩側照準窗，天井外周一圈邊緣，背面開放；坐在低台座上（沒有無防盾型那圈 1.15 m 高的防彈圍）。
def shield25(mb, cine, tall=False):
    X, Y0, Y1, R, Zf, Zr, lean, t = 1.42, 0.12, 1.98, 0.42, -1.2, 1.5, 0.2, 0.05   # 半寬、底、頂、頂角圓弧半徑、正面（底）、背面、正面頂部後退、板厚
    if tall: Y1, R, Zr = 2.36, 0.5, 1.6   # 第 5 輪：遮蔽甲板型（1944 增設，背較高）：箱高 +0.38 m、深 +0.1 m，背面上半封閉（見下）
    zf = lambda y: Zf + lean * (y - Y0) / (Y1 - Y0)
    yb = lambda y: y - 0.1 * (y - Y0) / (Y1 - Y0)                        # 背緣：頂部略低（天井微向後傾）
    NA = 5 if cine else 2
    prof = [(-X, Y0), (-X, Y1 - R)] + [(-X + R - R * math.cos(math.pi / 2 * i / NA), Y1 - R + R * math.sin(math.pi / 2 * i / NA)) for i in range(1, NA + 1)]
    prof += [(-x_, y_) for x_, y_ in prof[::-1]]                          # ∩ 形斷面（正面看）：兩側直立、頂角圓弧、天井
    def inner(i):   # 往內偏移 t
        x_, y_ = prof[i]; a_ = prof[max(0, i - 1)]; b_ = prof[min(len(prof) - 1, i + 1)]; tx, ty = b_[0] - a_[0], b_[1] - a_[1]; L_ = math.hypot(tx, ty) or 1
        nx_, ny_ = ty / L_, -tx / L_                                       # 右手法線（∩ 由左下到右下走：朝外）
        if nx_ * x_ + ny_ * (y_ - (Y0 + Y1) / 2) < 0: nx_, ny_ = -nx_, -ny_
        return (x_ - nx_ * t, y_ - ny_ * t)
    PI = [inner(i) for i in range(len(prof))]
    OF = [mb.v(x_, y_, zf(y_)) for x_, y_ in prof]; OB = [mb.v(x_, yb(y_), Zr) for x_, y_ in prof]
    IF = [mb.v(x_, y_, zf(y_) + t) for x_, y_ in PI]; IB = [mb.v(x_, yb(y_), Zr) for x_, y_ in PI]
    for i in range(len(prof) - 1):
        mb.f((OF[i], OF[i + 1], OB[i + 1], OB[i]), "steel2"); mb.f((IF[i + 1], IF[i], IB[i], IB[i + 1]), "steel2"); mb.f((OB[i], OB[i + 1], IB[i + 1], IB[i]), "steel2")
    for i in (0, len(prof) - 1): mb.f((OF[i], OB[i], IB[i], IF[i]), "steel2")
    # 正面板（槍口橫向開口＋兩側照準窗以外的部分）：下段、兩側、上段（沿 ∩ 外形），各為封閉薄板
    sy0, sy1, sx = 0.9, 1.52, 1.0
    def plate(pts2):
        fr = [mb.v(x_, y_, zf(y_) - 0.002) for x_, y_ in pts2]; bk = [mb.v(x_, y_, zf(y_) + t) for x_, y_ in pts2]
        mb.f(fr, "steel2"); mb.f(bk[::-1], "steel2")
        for i in range(len(pts2)): j = (i + 1) % len(pts2); mb.f((fr[j], fr[i], bk[i], bk[j]), "steel2")
    plate([(-X, Y0), (X, Y0), (X, sy0), (-X, sy0)])
    for sg in (-1, 1): plate([(sg * sx, sy0), (sg * X, sy0), (sg * X, sy1), (sg * sx, sy1)][::sg])
    plate([(-X, sy1), (X, sy1)] + [p_ for p_ in prof[::-1] if p_[1] > sy1 + 1e-3])
    if cine:   # 天井外周邊緣（簡易型的特徵：前、後緣一道圓條）、照準窗遮簷、側面觀測窗、槍口下緣擋板、背面上緣補強
        for zz, yf_ in ((None, 0), (Zr, 1)):
            pts_ = [(x_, (yb(y_) if yf_ else y_) + 0.02, (Zr if yf_ else zf(y_)) - (0 if yf_ else 0.02)) for x_, y_ in prof[1:-1]]
            for p0, p1 in zip(pts_, pts_[1:]): cyl(mb, p0, p1, 0.035, "steel", 4, False)
        for sg in (-1, 1):
            xw = sg * 0.6; yw = 1.66
            slab(mb, [(xw - 0.22, yw + 0.12, zf(yw + 0.12) - 0.02), (xw + 0.22, yw + 0.12, zf(yw + 0.12) - 0.02), (xw + 0.22, yw + 0.12, zf(yw + 0.12) - 0.24), (xw - 0.22, yw + 0.12, zf(yw + 0.12) - 0.24)], 0.03, "steel2")
            box(mb, (sg * (X + 0.01), 1.45, 0.2), (0.03, 0.15, 0.48), "dark")
            for zz in (-0.4, 0.6): box(mb, (sg * (X + 0.025), 0.9, zz), (0.03, 1.5, 0.06), "steel2")
        slab(mb, [(-sx, sy0 - 0.04, zf(sy0) - 0.02), (sx, sy0 - 0.04, zf(sy0) - 0.02), (sx, sy0 - 0.04, zf(sy0) - 0.28), (-sx, sy0 - 0.04, zf(sy0) - 0.28)], 0.03, "steel2")
        box(mb, (0, yb(Y1) - 0.1, Zr - 0.03), (2 * X - 0.3, 0.1, 0.06), "steel2")
    if tall:   # 背面上半封閉（後方主砲／高角砲爆風）：上段板＋兩側窄板，中間留 1.1 m 寬的出入口；背板外側兩道補強
        yc_ = 1.35; bp_ = [p_ for p_ in prof if p_[1] > yc_ + 1e-3]
        bq_ = [(x_, yb(y_) if y_ > yc_ else y_) for x_, y_ in [(-X, yc_)] + bp_ + [(X, yc_)]]
        fr = [mb.v(x_, y_, Zr - 0.002) for x_, y_ in bq_]; bk = [mb.v(x_, y_, Zr - t) for x_, y_ in bq_]
        mb.f(fr, "steel2"); mb.f(bk[::-1], "steel2")
        for sg in (-1, 1): box(mb, (sg * (X - 0.35), (Y0 + yc_) / 2, Zr - t / 2), (0.62, yc_ - Y0, t), "steel2")
        if cine:
            for sg in (-1, 1): box(mb, (sg * 0.62, (yc_ + Y1) / 2, Zr + 0.03), (0.08, Y1 - yc_ - 0.2, 0.06), "steel2")
            box(mb, (0, yc_ - 0.03, Zr + 0.03), (2 * X - 0.1, 0.08, 0.08), "steel")
    cyl(mb, (0, -0.02, 0), (0, 0.06, 0), 2.5, "steel2", 18)                                        # 台座（與無防盾型同徑 5 m：Alexpl 平面上防盾型也是同大的圓）
    revolve(mb, [(0, 2.5), (0.32, 2.5), (0.32, 2.38), (0.06, 2.38)], (0, 0, 0), (0, 1, 0), "steel2", 18, False)   # 低圍緣
    cyl(mb, (0, -0.9, 0), (0, -0.02, 0), 2.5 * 0.55, "steel2", 12, False, 2.5)                     # 托座（伸出甲板外的不懸空）
mb = MB(); mount25(mb, (0, 0, 0), 0.0, small=False); shield25(mb, CINE)
if CINE:   # 背後的待用彈藥櫃 2 個、射手 2 名（從開放的背面看得到）、裝填手 1 名
    for a_ in (-0.75, 0.75):
        c_ = (2.0 * math.sin(a_), 0.0, 0.15 + 2.0 * math.cos(a_)); box(mb, xf((0, 0.42, 0), c_, a_), (1.0, 0.8, 0.45), "steel2", a_); box(mb, xf((0, 0.7, -0.235), c_, a_), (0.98, 0.025, 0.02), "dark", a_)
    crew(mb, (-0.95, 0.05, 0.75), 0.0, 1); crew(mb, (0.95, 0.05, 0.75), 0.0, 1); crew(mb, (0.4, 0.05, 2.0), 0.3, 0)
AAPS = finish(mb, "AA25s", static=False)
mb = MB(); mount25(mb, (0, 0, 0), 0.0, small=False); shield25(mb, CINE, tall=True)   # 第 5 輪：遮蔽甲板型（背高）AA25t
if CINE:
    for a_ in (-0.75, 0.75):
        c_ = (2.0 * math.sin(a_), 0.0, 0.15 + 2.0 * math.cos(a_)); box(mb, xf((0, 0.42, 0), c_, a_), (1.0, 0.8, 0.45), "steel2", a_); box(mb, xf((0, 0.7, -0.235), c_, a_), (0.98, 0.025, 0.02), "dark", a_)
    crew(mb, (-0.95, 0.05, 0.75), 0.0, 1); crew(mb, (0.95, 0.05, 0.75), 0.0, 1); crew(mb, (0.4, 0.05, 2.0), 0.3, 0)
AAPT = finish(mb, "AA25t", static=False)
AA_PROTO = {"o": AAP, "s": AAPS, "t": AAPT}
def ha127(mb, c, rot):
    """八九式 12.7 cm 連裝高角砲（A1 型防盾）：圓頂防盾、雙管、旋轉座。"""
    cyl(mb, xf((0, 0, 0), c, rot), xf((0, 0.6, 0), c, rot), 1.5, "steel2", 12)
    prism(mb, c, [(0.6, oct_ring(3.6, 4.6, 1.2)), (2.5, oct_ring(3.3, 4.0, 1.2)), (3.0, oct_ring(2.4, 2.8, 0.9))], "steel", rot)
    for k in (-0.55, 0.55):
        cyl(mb, xf((k, 1.7, -1.9), c, rot), xf((k, 1.95, -6.6), c, rot), 0.14, "dark", 8)
        cyl(mb, xf((k, 1.7, -1.9), c, rot), xf((k, 1.75, -2.8), c, rot), 0.26, "steel2", 8)
    box(mb, xf((0, 1.6, 2.2), c, rot), (1.2, 1.2, 0.3), "dark", rot)
    for k in (-0.55, 0.55):
        cyl(mb, xf((k, 1.95, -6.6), c, rot), xf((k, 1.96, -6.75), c, rot), 0.19, "dark", 8)         # 砲口
        box(mb, xf((k * 1.8, 1.7, -2.36), c, rot), (0.5, 0.6, 0.06), "dark", rot)                   # 防盾砲眼
        cyl(mb, xf((k, 1.93, -2.2), c, rot), xf((k, 1.98, -3.4), c, rot), 0.1, "steel2", 6)           # 駐退機（稽核：原本離砲管頂 0.2 m 懸空，改貼在砲管上方）
    for sg in (-1, 1):
        box(mb, xf((sg * 1.82, 1.6, 0.4), c, rot), (0.06, 1.0, 0.8), "dark", rot)                   # 側門
        box(mb, xf((sg * 0.9, 3.05, 0.2), c, rot), (0.35, 0.3, 0.35), "steel2", rot)                # 頂部照準口
    box(mb, xf((0, 1.0, 2.6), c, rot), (2.2, 0.8, 0.8), "steel2", rot)                              # 信管測合機／彈藥台
    for sg in (-1, 1): box(mb, xf((sg * 2.2, 0.5, 1.6), c, rot), (0.8, 1.0, 1.4), "steel2", rot)     # 待用彈藥箱
    if CINE:   # 近景：防盾頂吊環、側面通風口、照準望遠鏡、尾栓、扶手、砲管箍
        for sg in (-1, 1):
            cyl(mb, xf((sg * 1.2, 3.0, -0.6), c, rot), xf((sg * 1.2, 3.35, -0.6), c, rot), 0.12, "dark", 6)
            for k in range(3): box(mb, xf((sg * 1.75, 1.2 + k * 0.28, -0.6), c, rot), (0.06, 0.12, 0.8), "dark", rot)
            cyl(mb, xf((sg * 0.9, 3.05, 0.0), c, rot), xf((sg * 0.9, 3.05, -0.9), c, rot), 0.08, "dark", 6)
            box(mb, xf((sg * 0.55, 1.75, 0.9), c, rot), (0.45, 0.45, 0.6), "dark", rot)
            cyl(mb, xf((sg * 1.85, 1.0, 1.3), c, rot), xf((sg * 1.85, 2.3, 1.3), c, rot), 0.03, "dark", 4)
        for k in (-0.55, 0.55):
            for t in (0.35, 0.7): cyl(mb, xf((k, 1.7 + 0.25 * t, -1.9 - 4.7 * t), c, rot), xf((k, 1.71 + 0.25 * t, -2.0 - 4.7 * t), c, rot), 0.18, "steel2", 8)
mb = MB(); ha127(mb, (0, 0, 0), 0.0); HAP = finish(mb, "HA127", static=False)
def ha127o(mb, c, rot):
    """3：八九式 12.7 cm 連裝高角砲 露天型（1944 增設的 6 座無防盾）：基座、旋轉台、兩側砲架、搖架、雙管、射手座與手輪、信管測合機、待用彈藥箱。"""
    cyl(mb, xf((0, 0, 0), c, rot), xf((0, 0.6, 0), c, rot), 1.2, "steel2", 12)
    cyl(mb, xf((0, 0.6, 0), c, rot), xf((0, 0.72, 0), c, rot), 2.0, "steel2", 16)                    # 旋轉台
    for sg in (-1, 1):
        prism(mb, c, [(0.72, [(sg * 0.95, -1.0), (sg * 1.15, -1.0), (sg * 1.15, 1.2), (sg * 0.95, 1.2)]), (2.1, [(sg * 0.95, -0.5), (sg * 1.15, -0.5), (sg * 1.15, 0.5), (sg * 0.95, 0.5)])], "steel", rot)   # 砲架側板
        box(mb, xf((sg * 1.75, 1.2, 0.5), c, rot), (0.45, 0.1, 0.5), "dark", rot); box(mb, xf((sg * 1.75, 1.45, 0.75), c, rot), (0.4, 0.5, 0.06), "dark", rot)   # 射手座
        cen = Vector(xf((sg * 1.3, 1.75, 0.1), c, rot)); ax_ = Vector(xf((1, 0, 0), (0, 0, 0), rot)).normalized(); up_ = Vector((0, 1, 0)); fw_ = ax_.cross(up_)
        pts_ = [cen + (up_ * math.cos(2 * math.pi * k / 10) + fw_ * math.sin(2 * math.pi * k / 10)) * 0.25 for k in range(10)]
        for k in range(10): cyl(mb, tuple(pts_[k]), tuple(pts_[(k + 1) % 10]), 0.025, "dark", 4, False)   # 手輪
        cyl(mb, xf((sg * 1.07, 2.18, -0.2), c, rot), xf((sg * 1.07, 2.23, -1.1), c, rot), 0.08, "dark", 6)   # 照準望遠鏡（稽核：原本在砲架側板外 0.15 m 懸空，移到側板頂）
        box(mb, xf((sg * 2.2, 0.5, 1.6), c, rot), (0.8, 1.0, 1.4), "steel2", rot)                     # 待用彈藥箱
    box(mb, xf((0, 1.95, 0.0), c, rot), (1.7, 0.8, 1.6), "steel", rot)                               # 搖架
    cyl(mb, xf((-1.2, 1.95, 0.0), c, rot), xf((1.2, 1.95, 0.0), c, rot), 0.16, "steel2", 8)           # 稽核：砲耳軸（搖架原本懸在兩側板之間，沒有東西撐）
    for k in (-0.55, 0.55):
        cyl(mb, xf((k, 1.95, -0.6), c, rot), xf((k, 2.15, -6.6), c, rot), 0.14, "dark", 8)
        cyl(mb, xf((k, 1.95, -0.6), c, rot), xf((k, 2.0, -2.4), c, rot), 0.26, "steel2", 8)            # 砲身根部
        cyl(mb, xf((k, 2.15, -6.6), c, rot), xf((k, 2.16, -6.75), c, rot), 0.19, "dark", 8)
        cyl(mb, xf((k, 2.4, -0.4), c, rot), xf((k, 2.45, -2.6), c, rot), 0.1, "steel2", 6)            # 駐退機
        box(mb, xf((k, 1.95, 1.0), c, rot), (0.45, 0.55, 0.7), "dark", rot)                           # 尾栓
        box(mb, xf((k, 1.75, 1.75), c, rot), (0.3, 0.08, 0.9), "steel2", rot)                         # 裝填盤
    box(mb, xf((0, 1.0, 2.6), c, rot), (2.2, 0.8, 0.8), "steel2", rot)                               # 信管測合機
    if CINE:
        for k in (-0.55, 0.55):
            for t in (0.35, 0.7): cyl(mb, xf((k, 1.95 + 0.2 * t, -0.6 - 6.0 * t), c, rot), xf((k, 1.96 + 0.2 * t, -0.7 - 6.0 * t), c, rot), 0.18, "steel2", 8)
        for a_ in range(0, 360, 30):
            r_ = math.radians(a_); cyl(mb, xf((1.95 * math.sin(r_), 0.72, 1.95 * math.cos(r_)), c, rot), xf((1.95 * math.sin(r_), 0.8, 1.95 * math.cos(r_)), c, rot), 0.05, "dark", 4)
        for p_, r_, ps in (((-1.75, 0.72, 0.5), 0.0, 1), ((1.75, 0.72, 0.5), 0.0, 1), ((0.0, 0.72, 2.0), 3.1, 0), ((-0.9, 0.72, 2.3), 2.6, 0)): crew(mb, xf(p_, c, rot), rot + r_, ps)
mb = MB(); ha127o(mb, (0, 0, 0), 0.0); HAPO = finish(mb, "HA127o", static=False)

mounts = {"aa": [], "ha": []}
snapY = lambda z, y: deckY(z) + 0.05 if y < 10.5 else y
for x, y, z, r, zn, *ty in P["aa25"]["mirror"]:   # 第 6 欄＝型式（o 無防盾／s 箱形防盾；艦首細節第三輪）；遊戲端舊版只用前 5 欄
    y = snapY(z, y); ty = ty[0] if ty else "o"
    mounts["aa"].append([x, y, z, -r, zn + "R" if zn == "M" else zn, ty]); mounts["aa"].append([-x, y, z, r, zn + "L" if zn == "M" else zn, ty])
for x, y, z, r, zn, *ty in P["aa25"]["center"]:
    y = snapY(z, y) + H["camber"]; mounts["aa"].append([x, y, z, r, zn, ty[0] if ty else "o"])
for x, y, z in HA["pos"]:   # 3：第 6 欄＝型式（s＝防盾型；o＝露天型，1944 增設、位於第一層甲板室頂 y 12.2）；遊戲端目前只用前 5 欄
    ty_ = "o" if y < HA.get("openBelow", 13.0) else "s"
    mounts["ha"].append([x, y, z, -math.pi / 2, "R", ty_]); mounts["ha"].append([-x, y, z, math.pi / 2, "L", ty_])
mounts["aa"] = [[round(v, 3) if isinstance(v, float) else v for v in m] for m in mounts["aa"]]
mounts["ha"] = [[round(v, 3) if isinstance(v, float) else v for v in m] for m in mounts["ha"]]

# ---------------- 環境遮蔽（頂點 AO 烘焙）＋位置性髒污（煙囪頂煤煙、砲口燻黑） ----------------
from mathutils.bvhtree import BVHTree
import numpy as np, time
bpy.context.view_layer.update()
_t0 = time.time()
OCC_V, OCC_F = [], []
def add_occ(o, M=None):
    M = o.matrix_world if M is None else M; b = len(OCC_V)
    OCC_V.extend(M @ v.co for v in o.data.vertices); OCC_F.extend(tuple(i + b for i in p.vertices) for p in o.data.polygons)
TUR_MESH = [o for n_, o in nodes.items() if n_ not in ("fine", "flags", "AA25", "AA25s", "AA25t", "HA127", "HA127o") and o.type == 'MESH']
for o in statics + TUR_MESH: add_occ(o)
for x, y, z, r, zn, ty in mounts["aa"]: add_occ(AA_PROTO[ty], Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(r, 4, 'Z'))
for x, y, z, r, *_ in mounts["ha"]: add_occ(HAP, Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(r, 4, 'Z'))
BVH = BVHTree.FromPolygons(OCC_V, OCC_F)
def hemi(n):   # 餘弦加權半球方向（Fibonacci）
    out = []
    for i in range(n):
        u = (i + 0.5) / n; r = math.sqrt(u); a = i * 2.39996323
        out.append((r * math.cos(a), r * math.sin(a), math.sqrt(max(0.0, 1 - u))))
    return out
DIRS = hemi(12 if CINE else 10)
def ao_at(bvh, p, n, dist):
    t = n.orthogonal().normalized(); bb = n.cross(t); o_ = p + n * 0.05; occ = 0.0
    for dx, dy, dz in DIRS:
        h = bvh.ray_cast(o_, t * dx + bb * dy + n * dz, dist)
        if h[0] is not None: occ += 1.0 - h[3] / dist
    return occ / len(DIRS)
def bake_ao(o, bvh, dist=6.0 if CINE else 4.5, k=0.75 if CINE else 0.62, M=None, post=None):
    me = o.data; M = o.matrix_world if M is None else M; R = M.to_3x3(); col = me.color_attributes.get("Color")
    if col is None: return
    aos = []
    for v in me.vertices:
        p = M @ v.co; n = (R @ v.normal).normalized()
        a = max(0.42, 1.0 - k * (0.45 if n.z > 0.7 else 1.0) * ao_at(bvh, p, n, dist))   # 朝上的大面（頂點只在角落）減弱，避免整片變黑
        if post: a *= post(Gm(p), v.co)
        aos.append(a)
    cd = col.data
    for l in me.loops:
        c = cd[l.index].color; a = aos[l.vertex_index]; cd[l.index].color = (c[0] * a, c[1] * a, c[2] * a, c[3])
F_ = P["funnel"]
def soot(g, lc):   # 煙囪頂部煤煙：頂罩以上 3 m 內往上漸黑
    y, z = g[1], g[2]
    if y > F_["y1"] - 3.2 and abs(g[0]) < F_["w1"] / 2 + 1.5 and F_["z"] - 2 < z < F_["z"] + (y - F_["y0"]) * F_["rake"] + F_["l1"] / 2 + 3:
        return 1.0 - 0.62 * min(1.0, (y - (F_["y1"] - 3.2)) / 3.4)
    return 1.0
for o in statics: bake_ao(o, BVH, post=soot if o.name == "super" else None)
for o in TUR_MESH:
    if "g" in o.name[1:]:   # 砲管：砲口 2.5 m 燻黑
        Shx = (M_S if o.name[0] == "T" else S_S); BLx = Shx["barrel"] - (Shx.get("trunZ0", Shx["trunZ"]) - Shx["trunZ"])   # 艦首細節第三輪：砲耳前移後砲口在局部 t＝1−dT＋BL
        bake_ao(o, BVH, k=0.5, post=lambda g, lc, BLx=BLx: 1.0 - 0.6 * max(0.0, min(1.0, (lc.y - (BLx - 1.5)) / 2.4)))
    else: bake_ao(o, BVH)
for proto in (AAP, AAPS, AAPT, HAP, HAPO):   # 機砲原型：只算自身遮蔽＋地面
    vv = [v.co.copy() for v in proto.data.vertices]; ff = [tuple(p.vertices) for p in proto.data.polygons]; b0 = len(vv)
    vv += [Vector((-9, -9, -0.03)), Vector((9, -9, -0.03)), Vector((9, 9, -0.03)), Vector((-9, 9, -0.03))]; ff.append((b0, b0 + 1, b0 + 2, b0 + 3))
    bake_ao(proto, BVHTree.FromPolygons(vv, ff), dist=3.0, k=0.7)
# 甲板 AO：俯視格點往上半球打光線（貼圖 1024×256，之後放大乘進甲板木紋）
def deck_ao(W=1024, Hh=256, dist=10.0):
    A = np.ones((Hh, W), np.float32); cam = P["hull"]["camber"]
    for j in range(Hh):
        x = (1 - (j + 0.5) / Hh) * 40 - 20
        for i in range(W):
            z = Z0 + (i + 0.5) / W * L; hd = halfDeck(z)
            if abs(x) > hd - 0.05: continue
            y = deckY(z) + cam * (1 - (x / hd) ** 2) + 0.08
            A[j, i] = max(0.3, 1.0 - 0.9 * ao_at(BVH, B(x, y, z), Vector((0, 0, 1)), dist))
    return A
DECK_AO = deck_ao()
print("AO baked %.1fs" % (time.time() - _t0))

# ---------------- 貼圖 ----------------
DK0, DK1, DK2 = (150, 141, 114), (96, 88, 68), (108, 99, 78)   # 1945 狀態：偏灰暗的卡其木甲板（線圖俯視取樣約 154,146,120）
def tex_deck(path, W=4096, Hh=1024):
    img = Image.new("RGB", (W, Hh), DK0); dr = ImageDraw.Draw(img); rnd = random.Random(3)
    px = lambda z, x: ((z - Z0) / L * W, (1 - (x + 20) / 40) * Hh)
    pw = 0.36; n = int(40 / pw)
    for i in range(n):   # 木條：每條色差、錯開的端接縫
        x0 = -20 + i * pw; base = rnd.uniform(0.9, 1.08)
        z = Z0; off = rnd.uniform(0, 8)
        while z < -Z0:
            ln = rnd.uniform(6.0, 9.0); k = base * rnd.uniform(0.95, 1.05)
            c = tuple(int(v * k) for v in DK0)
            a, b = px(z + off * 0, x0), px(z + ln, x0 + pw)
            dr.rectangle([a[0], b[1], b[0], a[1]], fill=c)
            dr.line([px(z, x0), px(z, x0 + pw)], fill=DK1, width=1)
            z += ln
        dr.line([px(Z0, x0), px(-Z0, x0)], fill=DK2, width=1)
    steel = (104, 108, 110); steel2 = (88, 92, 94)
    # 鋼質區：艦艏錨甲板、主砲座周圍、艦艉飛機甲板（含軌道）
    def poly_steel(zs, xs_):
        dr.polygon([px(z, x) for z, x in zip(zs, xs_)], fill=steel)
    zE_, zC_ = P["bow"]["steelZ"]   # 艦首：艦艏鋼甲板與木甲板分界＝舷側 z −84.5、中線 −86.5 的 V 形（Alexpl 平面；1/10 模型中線往前凸）
    xs_ = [-20 + i * 0.5 for i in range(81)]
    dr.polygon([px(Z0 - 1, -20), px(Z0 - 1, 20)] + [px(zC_ + (zE_ - zC_) * min(1.0, abs(x) / 14.0), x) for x in xs_[::-1]], fill=steel)
    for sg in (-1, 1):   # 艦首：錨鏈走道（錨鏈拖磨的鋼板帶）：甲板口 → 制鎖器 → 揚錨機（Alexpl 鏈道 x ±4.6…5.4）
        ch = P["bow"]["chain"] + [[P["bow"]["gypsy"][0], P["bow"]["gypsy"][1] + 0.8]]
        dr.polygon([px(z, sg * (x + 0.6)) for z, x in ch] + [px(z, sg * (x - 0.6)) for z, x in ch[::-1]], fill=steel2)
    for z in [-128.5 + 6.35 * k for k in range(8)]:   # 鋼板接縫：橫縫約每 6.35 m、縱縫每 2.4 m（Alexpl 平面）
        if z < zE_: dr.line([px(z, -halfDeck(z)), px(z, halfDeck(z))], fill=(92, 96, 98), width=1)
    for x in [-14.4 + 2.4 * k for k in range(13)]:
        dr.line([px(Z0 + 0.5, x), px(zC_ + (zE_ - zC_) * min(1.0, abs(x) / 14.0), x)], fill=(94, 98, 100), width=1)
    for t in P["main"] + P["sec"]:
        r = (M_S if t in P["main"] else S_S)["barbR"] + 1.2; a, b = px(t["z"] - r, -r), px(t["z"] + r, r)
        dr.ellipse([a[0], b[1], b[0], a[1]], fill=steel2)
    zz = [69.4 + i * 0.5 for i in range(int((-Z0 - 69.4) * 2))]   # 三號砲塔後方起為鋼甲板（線圖）
    dr.polygon([px(z, halfDeck(z) + 0.5) for z in zz] + [px(z, -halfDeck(z) - 0.5) for z in zz[::-1]], fill=steel)
    if Sn.get("rails"):   # 第 5 輪：飛機甲板依 Alexpl 平面描線——紅褐色長條（中有一條軌）、搬運軌道（黑色雙軌）、轉車台
        for (za_, xa_), (zb_, xb_), wd_ in Sn.get("strips", []):
            a_ = math.atan2(xb_ - xa_, zb_ - za_); nx_, nz_ = math.cos(a_) * wd_ / 2, -math.sin(a_) * wd_ / 2
            dr.polygon([px(za_ + nz_, xa_ + nx_), px(zb_ + nz_, xb_ + nx_), px(zb_ - nz_, xb_ - nx_), px(za_ - nz_, xa_ - nx_)], fill=(112, 72, 58))
            dr.line([px(za_, xa_), px(zb_, xb_)], fill=(46, 40, 38), width=3)
        for z0_, x0_, z1_, x1_ in Sn["rails"]: dr.line([px(z0_, x0_), px(z1_, x1_)], fill=(36, 37, 38), width=3)
        for z_, x_, r_ in Sn.get("turntables", []):
            a, b = px(z_ - r_ - 0.1, x_ - r_ - 0.1), px(z_ + r_ + 0.1, x_ + r_ + 0.1); dr.ellipse([a[0], b[1], b[0], a[1]], fill=(70, 72, 74))
        for z in range(70, 128, 4): dr.line([px(z, -halfDeck(z) + 0.6), px(z, halfDeck(z) - 0.6)], fill=(92, 96, 98), width=1)   # 鋼板橫縫
        for x in range(-12, 13, 2): dr.line([px(70, x), px(-Z0 - 1, x)], fill=(94, 98, 100), width=1)                              # 鋼板縱縫
    else:
        for x in (-1.2, 1.2):   # 飛機搬運軌道
            dr.line([px(P["hull"].get("railZ0", P["hull"]["stepZ"]) + 2, x), px(-Z0 - 4, x)], fill=(40, 40, 42), width=3)
        for sg in (-1, 1):
            dr.line([px(96, sg * 1.2), px(110, sg * Sn["catX"])], fill=(40, 40, 42), width=3)
        for z in range(80, 128, 4): dr.line([px(z, -8), px(z, 8)], fill=(80, 84, 86), width=1)
    # 甲板邊緣排水溝（深色細線）
    for sg in (-1, 1):
        dr.line([px(z, sg * (halfDeck(z) - 0.25)) for z in [Z0 + i for i in range(int(L) + 1)]], fill=(70, 70, 70), width=3)
    rn = random.Random(9)   # 木甲板釘孔列（每 1.2 m 一排橫樑位置的小黑點）、上層結構周圍的污漬
    for z in [Z0 + 30 + i * 1.2 for i in range(int((L - 60) / 1.2))]:
        if P["hull"].get("railZ0", P["hull"]["stepZ"]) < z: break
        for x in [-19 + k * 0.36 for k in range(106)]:
            if abs(x) < halfDeck(z) - 0.6 and rn.random() < 0.8 and z > zC_ + (zE_ - zC_) * min(1.0, abs(x) / 14.0):   # 艦首：鋼甲板區不畫木釘孔
                a = px(z, x + 0.18); dr.point((a[0], a[1]), fill=DK2)
    ov = Image.new("RGBA", (W, Hh), (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    for _ in range(260):
        z = rn.uniform(-60, 75); x = rn.uniform(-15, 15); r = rn.uniform(0.6, 2.5); a, b = px(z - r, x - r), px(z + r, x + r)
        od.ellipse([a[0], b[1], b[0], a[1]], fill=(70, 60, 50, rn.randint(10, 35)))
    img = Image.alpha_composite(img.convert("RGBA"), ov.filter(ImageFilter.GaussianBlur(3))).convert("RGB"); dr = ImageDraw.Draw(img)
    img = img.filter(ImageFilter.GaussianBlur(0.5))
    noise = Image.effect_noise((W // 2, Hh // 2), 30).resize((W, Hh)).convert("RGB")
    img = Image.blend(img, noise, 0.05)
    # 低頻明暗（磨損走道、日曬不均）＋烘焙的甲板 AO（砲塔、上層結構、機砲座周圍的接觸陰影）
    a = np.asarray(img).astype(np.float32)
    lf = np.asarray(Image.effect_noise((64, 16), 60).resize((W, Hh), Image.BICUBIC)).astype(np.float32) / 255.0
    a *= (0.94 + 0.12 * lf)[..., None]
    ao_ = np.asarray(Image.fromarray((DECK_AO * 255).astype(np.uint8)).resize((W, Hh), Image.BILINEAR).filter(ImageFilter.GaussianBlur(2))).astype(np.float32) / 255.0
    a *= ao_[..., None]
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(path)
def hull_side(W=4096, Hh=512, cine=False, seed=5):
    img = Image.new("RGB", (W, Hh)); dr = ImageDraw.Draw(img); rnd = random.Random(seed)
    py = lambda y: (1 - (y + 11) / 23) * Hh; pz = lambda z: (z - Z0) / L * W
    grey = (122, 128, 132)
    dr.rectangle([0, 0, W, py(0.9)], fill=grey)
    RT = P.get("grime", {}).get("redTop", -0.7)   # 3：紅色船底上緣（v0.40 −0.7；劇照比對：水線露出粉紅帶 → 下移到水面下 2.6 m（浪谷也不露），中間是黑色水線帶）
    dr.rectangle([0, py(0.9), W, py(RT)], fill=(30, 30, 32))               # 水線帶（黑）
    dr.rectangle([0, py(RT), W, Hh], fill=(118, 44, 38))                    # 水線下防污漆（紅）
    if cine:   # 3：近景：列板縫每 2.4 m、對接縫每 9.6 m 且相鄰列板錯開 4.8 m（與法線貼圖一致；淡色線，只補遠一點時法線看不到的部分）
        for k in range(6):
            y0_, y1_ = 2.4 * k, 2.4 * (k + 1)
            for i in range(int(L / 9.6) + 2):
                z = (k % 2) * 4.8 + i * 9.6 + (Z0 // 9.6) * 9.6; dr.line([(pz(z), py(min(y1_, 13))), (pz(z), py(max(y0_, 1.2)))], fill=(116, 122, 126), width=1)
            if 1.2 < y1_ < 13: dr.line([(0, py(y1_)), (W, py(y1_))], fill=(115, 121, 125), width=1)
    else:
        for i in range(int(L / 2.2)):   # 船殼板接縫
            z = Z0 + i * 2.2; dr.line([(pz(z), py(13)), (pz(z), py(1.2))], fill=(113, 119, 123), width=1)
        for y in (3.2, 6.0): dr.line([(0, py(y)), (W, py(y))], fill=(113, 119, 123), width=1)
    B_ = P["hull"]["belt"]   # 舷側裝甲帶：稍深的一條
    dr.rectangle([pz(B_["z0"]), py(B_["y1"]), pz(B_["z1"]), py(0.9)], fill=(115, 121, 125))
    for dy_, z0, z1, stp in PROWS:
        z = z0
        while z < z1:
            if rnd.random() > 0.12 and not cine:   # 近景模型的舷窗是實體幾何（含眉板），貼圖不畫
                x, y = pz(z), py(deckY(z) + dy_); dr.ellipse([x - 3.2, y - 3.2, x + 3.2, y + 3.2], fill=(80, 86, 90)); dr.ellipse([x - 2.2, y - 2.2, x + 2.2, y + 2.2], fill=(28, 30, 32))
            z += stp
    # 吃水標記（艦艏、艦艉，白色刻度：每 1 m 一格）
    for zm in (P["bow"]["draftZ"], 125.5):   # 艦首：艏吃水標移到 z −121（Alexpl；v0.40 在 −127.5＝艏柱前方，水線下沒有船體）
        for yy in range(-10, 1):
            y = py(yy); x = pz(zm); dr.rectangle([x - 3, y - 2, x + 3, y + 2], fill=(205, 205, 200))
            if yy % 2 == 0: dr.rectangle([x + 5, y - 2, x + 9, y + 2], fill=(205, 205, 200))
    # 舷側排水口（甲板下緣）、舷窗上方雨眉
    for i in range(int(L / 6)):
        z = Z0 + 4 + i * 6; dr.rectangle([pz(z) - 2, py(deckY(z) - 0.4), pz(z) + 2, py(deckY(z) - 0.7)], fill=(40, 42, 44))   # 隨舷弧
    for dy_, z0, z1, stp in PROWS:
        dr.line([(pz(z), py(deckY(z) + dy_ + 0.35)) for z in [z0 + (z1 - z0) * k / 24 for k in range(25)]], fill=(109, 115, 119), width=1)
    ov = Image.new("RGBA", (W, Hh), (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    for z in (ZA,):   # 錨鏈孔下方鏽痕（艦首：隨新錨鏈孔位置）
        for k in range(6): od.line([(pz(z) + k * 2 - 5, py(YA - 1.0)), (pz(z) + k * 2 - 5 + rnd.uniform(-2, 2), py(rnd.uniform(YA - 5.5, YA - 3.5)))], fill=(90, 58, 38, 90), width=2)
    for i in range(int(L / 6)):   # 排水口下方水漬
        z = Z0 + 4 + i * 6; od.line([(pz(z), py(deckY(z) - 0.7)), (pz(z), py(deckY(z) - rnd.uniform(2.3, 4.6)))], fill=(60, 58, 52, 40), width=2)
    for _ in range(160):   # 鏽痕與水漬
        z = rnd.uniform(Z0, -Z0); y = rnd.uniform(2, 9); od.line([(pz(z), py(y)), (pz(z) + rnd.uniform(-2, 2), py(y - rnd.uniform(1, 4)))], fill=(70, 55, 45, rnd.randint(20, 60)), width=rnd.randint(1, 3))
    if cine:   # 近景：水線汙漬帶、藤壺／海藻帶（水線下 0.2–1.6 m）、錨鏈孔與排水口較長的鏽流、艦艏浪花磨損
        for _ in range(900):
            z = rnd.uniform(Z0, -Z0); y = rnd.uniform(-1.8, -0.5); r = rnd.uniform(0.8, 3.0)
            od.ellipse([pz(z) - r, py(y) - r * 0.6, pz(z) + r, py(y) + r * 0.6], fill=(rnd.randint(40, 70), rnd.randint(52, 70), rnd.randint(30, 44), rnd.randint(40, 110)))
        for _ in range(500):
            z = rnd.uniform(Z0, -Z0); od.line([(pz(z), py(1.6)), (pz(z) + rnd.uniform(-1, 1), py(rnd.uniform(0.4, 1.0)))], fill=(70, 66, 58, rnd.randint(30, 80)), width=rnd.randint(1, 3))
        for i in range(int(L / 6)):
            z = Z0 + 4 + i * 6
            if rnd.random() < 0.5: od.line([(pz(z) + 1, py(deckY(z) - 0.7)), (pz(z) + rnd.uniform(-2, 2), py(deckY(z) - rnd.uniform(3.1, 6.1)))], fill=(104, 64, 40, rnd.randint(40, 90)), width=2)
        for zc in (ZA,):
            for k in range(14): od.line([(pz(zc) + rnd.uniform(-9, 9), py(YA - 1.0)), (pz(zc) + rnd.uniform(-12, 12), py(rnd.uniform(YA - 7.0, YA - 4.5)))], fill=(96, 56, 34, 110), width=rnd.randint(2, 4))
    img = Image.alpha_composite(img.convert("RGBA"), ov.filter(ImageFilter.GaussianBlur(1))).convert("RGB")
    if cine: img = hull_grime(img, W, Hh, py, pz, seed)
    return img
def hull_grime(img, W, Hh, py, pz, seed):
    """3：近景舷側髒污（乘法 0.55–1.0）：水線上方深色帶、板塊色差 ±6%、舷窗／排水口／錨鏈孔／舷梯下方垂直流痕（長 2–6 m、寬 0.2–0.6 m）、
    鏽點與鏽流（sRGB 118,66,35，約 2%）。左右舷用不同亂數種子。電影劇照比對：陰面 p90/p10 目標 ≥2.5。"""
    G = P.get("grime", {}); rs = np.random.RandomState(seed + 100); a = np.asarray(img).astype(np.float32)
    ppm_z, ppm_y = W / L, Hh / 23.0; rows = np.arange(Hh)[:, None]; yv = 12 - (rows + 0.5) / Hh * 23   # 每列的 y（公尺）
    M = np.ones((Hh, W), np.float32)
    db0, db1, dk = G.get("darkBand", [0.9, 2.4, 0.72])            # 水線上方深色帶（往上漸淡）
    M *= np.where((yv > db0) & (yv < db1), dk + (1 - dk) * np.clip((yv - db0) / (db1 - db0), 0, 1) ** 1.5, 1.0)
    zz = Z0 + (np.arange(W)[None, :] + 0.5) / W * L                # 每欄的 z
    sk = np.floor(np.clip(yv, 0, 20) / 2.4); pid = np.floor((zz - (sk % 2) * 4.8) / 9.6)   # 板塊色差
    hsh = np.sin(pid * 12.9898 + sk * 78.233 + seed * 3.1) * 43758.5453; M *= np.where(yv > 0.9, 1 + 0.12 * ((hsh - np.floor(hsh)) - 0.5), 1.0)
    mot = np.asarray(Image.fromarray((rs.rand(12, 96) * 255).astype(np.uint8)).resize((W, Hh), Image.BICUBIC)).astype(np.float32) / 255   # 大塊斑駁（日曬／補漆不均）
    M *= np.where(yv > 0.9, 0.84 + 0.2 * mot, 1.0)
    S = np.zeros((Hh, W), np.float32); R = np.zeros((Hh, W), np.float32)
    def streak(z, ytop, ln, wd, k, rust=False):
        x0 = int(pz(z)); w2 = max(1, int(wd * ppm_z / 2)); r0, r1 = int(py(ytop)), int(py(ytop - ln))
        r0, r1 = max(0, r0), min(Hh, r1)
        if r1 <= r0 or x0 < 0 or x0 >= W: return
        t = (np.arange(r0, r1) - r0) / max(1, r1 - r0); f = (1 - t) ** 1.3 * (0.6 + 0.4 * np.sin(t * 9 + rs.rand() * 6) ** 2)
        xs = slice(max(0, x0 - w2), min(W, x0 + w2 + 1)); prof = np.hanning(xs.stop - xs.start + 2)[1:-1]
        (R if rust else S)[r0:r1, xs] = np.maximum((R if rust else S)[r0:r1, xs], (1 - k) * f[:, None] * prof[None, :])
    for dy_, z0, z1, stp in PROWS:                                 # 舷窗下方
        z = z0
        while z < z1:
            if rs.rand() < 0.55: streak(z + rs.uniform(-0.1, 0.1), deckY(z) + dy_ - 0.25, rs.uniform(1.5, 5.0), rs.uniform(0.15, 0.4), rs.uniform(0.55, 0.8), rs.rand() < 0.25)
            z += stp
    for i in range(int(L / 6)):                                    # 排水口下方（長、多半帶鏽）
        z = Z0 + 4 + i * 6; streak(z, deckY(z) - 0.7, rs.uniform(2.5, 6.0), rs.uniform(0.25, 0.6), rs.uniform(0.55, 0.8), rs.rand() < 0.6)
    for _ in range(G.get("streaks", 1400)):                        # 一般水痕（細、淡）
        z = rs.uniform(Z0 + 3, -Z0 - 3); yt = rs.uniform(2.0, deckY(z) - 0.3); streak(z, yt, rs.uniform(1.0, 4.0), rs.uniform(0.08, 0.3), rs.uniform(0.75, 0.92), rs.rand() < 0.15)
    for dz in np.linspace(-1.6, 1.6, 9): streak(ZA + dz, YA - 0.9, rs.uniform(3.0, 6.5), 0.4, 0.55, True)   # 錨鏈孔下方鏽流
    for zl in (-8.0, 40.0):                                        # 舷梯收置處
        for dz in np.linspace(-4.5, 4.5, 7): streak(zl + dz, 5.0, rs.uniform(1.5, 3.5), 0.3, 0.7, True)
    S = gaussian_blur_np(S, 1.2); R = gaussian_blur_np(R, 1.2)
    M *= 1 - S
    a *= M[..., None]
    rc = np.array([118, 66, 35], np.float32); rr = np.clip(R * 1.6, 0, 0.85)[..., None]; a = a * (1 - rr) + rc * (0.55 + 0.45 * (1 - rr)) * rr
    nsp = int(G.get("rust", 0.02) * W * Hh / 60)                     # 鏽點（甲板邊、水線附近較多）
    for _ in range(nsp):
        yy = rs.choice([rs.uniform(0.9, 3.0), rs.uniform(3, 12)], p=None); z = rs.uniform(Z0, -Z0)
        cy_, cx_ = int(py(yy)), int(pz(z)); r_ = rs.randint(1, 4)
        if 0 <= cy_ < Hh and 0 <= cx_ < W and yy < deckY(z): a[max(0, cy_ - r_):cy_ + r_, max(0, cx_ - r_):cx_ + r_] = a[max(0, cy_ - r_):cy_ + r_, max(0, cx_ - r_):cx_ + r_] * 0.4 + rc * 0.6
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
def gaussian_blur_np(a, r):
    from scipy.ndimage import gaussian_filter
    return gaussian_filter(a, r)
def tex_hull(path, W=4096, Hh=512, cine=False):
    if cine:   # 3：近景：左右舷各一半（上半＝左舷、下半＝右舷；uv_of 依面法線分）
        im = Image.new("RGB", (W, Hh * 2)); im.paste(hull_side(W, Hh, True, 7), (0, 0)); im.paste(hull_side(W, Hh, True, 5), (0, Hh)); im.save(path)
    else: hull_side(W, Hh, False).save(path)
TP_D = os.path.join(TEXD, "_yamato_deck.png"); TP_H = os.path.join(TEXD, "_yamato_c_hull.png" if CINE else "_yamato_hull.png")
tex_deck(TP_D); tex_hull(TP_H, Hh=1024 if CINE else 512, cine=CINE)
for nm, pth in (("deck", TP_D), ("hull", TP_H)):
    mat(nm); bi = bpy.data.images[nm]; bi.filepath = pth; bi.source = "FILE"; bi.reload()

# ---------------- 組合、LOD、輸出 ----------------
def join(obs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); obs[0].name = name; obs[0].data.name = name; return obs[0]
tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
if AUDIT:   # 合理性稽核：列零件（孤立、懸空、斷頭）後結束，不輸出 glb
    exec(compile(open(os.path.join(HERE, "cine", "audit_parts.py"), encoding="utf8").read(), "audit_parts.py", "exec")); sys.exit(0)
if os.environ.get("WRECK") == "1":   # 大和內部＋斷裂階段 3：沉沒用分段殘骸 yamato_wreck.glb（需 CINE=1；接手組合與輸出，見 tools/wreck_build.py）
    exec(compile(open(os.path.join(HERE, "wreck_build.py"), encoding="utf8").read(), "wreck_build.py", "exec")); sys.exit(0)
hull = join(statics, "hull"); hull.parent = LOD0
layout = {"main": [[t["name"], t["z"], t["y"], t["rot"]] for t in P["main"]], "sec": [[t["name"], t["z"], t["y"], t["rot"]] for t in P["sec"]],
          "bridge": [0, 31.0, P["tower"]["z"]], "funnel": [0, 27.0, P["funnel"]["z"] + 3.5], "mast": [0, 30.0, P["mast"]["z"] + 3],
          "mainBarrel": M_S["barrel"], "secBarrel": S_S["barrel"], "deck": [[round(z, 1), round(deckY(z), 2), round(halfDeck(z), 2), round(FW(z), 2)] for z in range(-130, 132, 4)]}
LOD0["layout"] = json.dumps(layout, separators=(",", ":")); LOD0["mounts"] = json.dumps(mounts, separators=(",", ":")); LOD0["wires"] = json.dumps(WIRES, separators=(",", ":"))
bpy.context.view_layer.update()
mesh_nodes = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in ("AA25", "AA25s", "AA25t", "HA127", "HA127o", "fine")]
FINE = bpy.data.objects["fine"]
n_aa, n_ha = len(mounts["aa"]), len(mounts["ha"])
n_aas = sum(1 for m in mounts["aa"] if m[5] == "s"); n_aat = sum(1 for m in mounts["aa"] if m[5] == "t")
stats = {"hull": tri(hull), "fine": tri(FINE), "nodes": sum(tri(o) for o in mesh_nodes if o is not hull), "AA25": tri(AAP), "AA25s": tri(AAPS), "AA25t": tri(AAPT), "HA127": tri(HAP), "HA127o": tri(HAPO), "aaN": n_aa, "aaS": n_aas, "aaT": n_aat, "haN": n_ha}
stats["LOD0"] = stats["hull"] + stats["fine"] + stats["nodes"] + stats["AA25"] * (n_aa - n_aas - n_aat) + stats["AA25s"] * n_aas + stats["AA25t"] * n_aat + stats["HA127"] * n_ha
# LOD1／LOD2：全部（含機砲座擺好）合併、減面
def place_copies(proto, lst):
    out = []
    for x, y, z, r, *_ in lst:
        d = proto.copy(); d.data = proto.data.copy(); d.parent = None
        d.matrix_world = Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(r, 4, 'Z'); bpy.context.collection.objects.link(d); out.append(d)
    return out
for name, target in ({} if CINE else P["lods"]).items():
    dup = []
    for o in mesh_nodes:
        if o.name in ("planes", "flags"): continue   # 旗幟：LOD1／LOD2 不放旗（1.6 km 外旗不到 2 px；遠處降級＝不畫）。第 5 輪：水上機節點不併進 LOD1／LOD2（戰鬥時無機，index 預設隱藏 LOD0 的 planes）
        d = o.copy(); d.data = o.data.copy(); d.parent = None; d.matrix_world = o.matrix_world.copy()
        for k in list(d.keys()): del d[k]
        bpy.context.collection.objects.link(d); dup.append(d)
    if name == "LOD1": dup += sum((place_copies(AA_PROTO[t_], [m for m in mounts["aa"] if m[5] == t_]) for t_ in AA_PROTO), []) + place_copies(HAP, mounts["ha"])
    else: dup += place_copies(HAP, mounts["ha"])
    j = join(dup, name)
    bpy.context.view_layer.objects.active = j; bpy.ops.object.select_all(action='DESELECT'); j.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bm = bmesh.new(); bm.from_mesh(j.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.02)
    if name == "LOD2":
        # 6 km 外：先丟掉小零件（欄杆段、線纜、小箱子等對角線 < 2.5 m 的獨立塊），再平面溶解，最後才塌縮減面。
        # 原本整艘直接塌縮到 7%，艦體被吃出大洞、上層結構碎成片（修前 LOD2 破面）。
        bm.verts.ensure_lookup_table(); seen = set(); kill = []
        for v0 in bm.verts:
            if v0.index in seen: continue
            isl = [v0]; seen.add(v0.index); k = 0
            while k < len(isl):
                for e in isl[k].link_edges:
                    w = e.other_vert(isl[k])
                    if w.index not in seen: seen.add(w.index); isl.append(w)
                k += 1
            xs_ = [v.co.x for v in isl]; ys_ = [v.co.y for v in isl]; zs_ = [v.co.z for v in isl]
            if math.dist((min(xs_), min(ys_), min(zs_)), (max(xs_), max(ys_), max(zs_))) < 2.5: kill += isl
        bmesh.ops.delete(bm, geom=kill, context='VERTS')
    bm.to_mesh(j.data); bm.free()
    if name == "LOD2":
        m = j.modifiers.new("pl", "DECIMATE"); m.decimate_type = 'DISSOLVE'; m.angle_limit = math.radians(4); bpy.ops.object.modifier_apply(modifier="pl")
        m = j.modifiers.new("tr", "TRIANGULATE"); bpy.ops.object.modifier_apply(modifier="tr")
    m = j.modifiers.new("dec", "DECIMATE"); m.ratio = min(1.0, target / max(1, tri(j)))
    bpy.ops.object.modifier_apply(modifier="dec")
    # 減面後重算法線並依角度切硬邊（否則整片平滑法線會讓砲塔、甲板室變成圓鼓鼓的，1.6 km 切 LOD 時明暗跳動）
    bm = bmesh.new(); bm.from_mesh(j.data); bm.normal_update()
    se = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(40)]
    bmesh.ops.split_edges(bm, edges=se)
    for f in bm.faces: f.smooth = True
    bm.to_mesh(j.data); bm.free(); stats[name] = tri(j)
bpy.context.view_layer.update()
pts = [o.matrix_world @ v.co for o in mesh_nodes for v in o.data.vertices]
xs = [p.x for p in pts]; ys = [p.y for p in pts]; zs = [p.z for p in pts]
dims = {"length": max(ys) - min(ys), "beam": max(xs) - min(xs), "draft": -min(zs), "height": max(zs)}
# 水線寬：取 |y|<0.3 的艦體頂點
hv = [hull.matrix_world @ v.co for v in hull.data.vertices]
wl = [abs(p.x) for p in hv if abs(p.z) < 0.4]; dims["wlBeam"] = 2 * max(wl) if wl else 0
RAW = OUT + ".raw.glb"
bpy.ops.export_scene.gltf(filepath=RAW, export_format='GLB', export_yup=True, export_extras=True, export_image_format='JPEG', export_vertex_color='ACTIVE', export_all_vertex_colors=False)
TOOL = os.environ.get("GLTF_TRANSFORM") or os.path.join(HERE, "..", "node_modules", ".bin", "gltf-transform")   # 2B：本機 node_modules 不完整時可指到別處的 gltf-transform
subprocess.run([TOOL, "webp", RAW, OUT + ".w.glb", "--quality", "80"], check=True, capture_output=True)   # 先 webp 再 meshopt（反過來 meshopt 壓縮會在 webp 步驟被解掉）
subprocess.run([TOOL, "meshopt", OUT + ".w.glb", OUT], check=True, capture_output=True)
for f in ((OUT + ".w.glb",) if os.environ.get("KEEP_RAW") else (RAW, OUT + ".w.glb")):   # B1：中間檔改名 .w.glb（webp→meshopt 後原本刪 .m.glb 會找不到檔而中斷、REPORT 印不出來）
    if os.path.exists(f): os.remove(f)   # KEEP_RAW=1：留下未壓縮的 .raw.glb（離線預覽用）
ref = P["dims"]
rep = {"file": OUT, "bytes": os.path.getsize(OUT), "triangles": stats, "dims": {k: round(v, 3) for k, v in dims.items()},
       "dimsErrorPct": {k: round(100 * (dims[k] - ref[k]) / ref[k], 2) for k in ("length", "beam", "wlBeam", "draft")}}
print("REPORT " + json.dumps(rep, ensure_ascii=False))
BG = {"lod0Tris": 500000, "bytes": 17000000} if CINE else P["budget"]   # 3：近景預算放寬到 40 萬面、14 MB；依使用者照片做細節：45 萬面、15 MB；艦首細節第三輪：48 萬面、16 MB
print("BUDGET LOD0 %d/%d %s  bytes %d/%d %s" % (stats["LOD0"], BG["lod0Tris"], "ok" if stats["LOD0"] <= BG["lod0Tris"] else "OVER", rep["bytes"], BG["bytes"], "ok" if rep["bytes"] <= BG["bytes"] else "OVER"))
bad = [k for k, v in rep["dimsErrorPct"].items() if abs(v) >= 2]
print("CHECK dims " + ("ok" if not bad else "OFF " + ",".join(bad)))
