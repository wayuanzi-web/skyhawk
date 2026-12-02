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
TILE = {"hull": 9.6, "deck": 5.76, "vc": 6.0}   # 近景平鋪貼圖對應的公尺數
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
    elif name in ("hull", "deck"):
        tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = bpy.data.images.new(name, 8, 8)
        nt.links.new(tex.outputs["Color"], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = 0.85 if name == "deck" else 0.7
        b.inputs["Metallic"].default_value = 0.0 if name == "deck" else 0.15
        if CINE: cine_maps(nt, b, name)
    else:
        c = P["colors"][name]; b.inputs["Base Color"].default_value = (*[srgb(v) for v in c], 1)
        b.inputs["Roughness"].default_value = {"gold": 0.35, "glass": 0.06 if CINE else 0.15, "lens": 0.2, "canvas": 0.95}.get(name, 0.7)
        b.inputs["Metallic"].default_value = {"gold": 0.9, "dark": 0.3, "steel": 0.15, "steel2": 0.15, "glass": 0.6 if CINE else 0.0}.get(name, 0.05)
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
    for k, im in out.items():
        pth = os.path.join(TEXD, "_yamato_c_%s.png" % k); im.save(pth); CT[k] = pth
if CINE: cine_tiles()

# ---------------- 幾何工具 ----------------
TEXM = ("hull", "deck", "gold") + (("glass",) if CINE else ())   # 有貼圖或特殊金屬感的獨立材質；其餘顏色全部走頂點色（同一個材質＝一次繪製）
class MB:
    """一個網格的累積器：faces 帶材質名，最後一次建成 bmesh。非 TEXM 的顏色寫進頂點色層 col。"""
    def __init__(s): s.bm = bmesh.new(); s.ml = []; s.col = s.bm.loops.layers.float_color.new("Color")
    def mi(s, name):
        name = name if name in TEXM else "vc"
        if name not in s.ml: s.ml.append(name)
        return s.ml.index(name)
    def v(s, x, y, z): return s.bm.verts.new(B(x, y, z))
    def f(s, vs, m):
        try: fc = s.bm.faces.new(vs)
        except ValueError: return None
        fc.material_index = s.mi(m)
        c = (1, 1, 1) if m in TEXM else tuple(srgb(v) for v in P["colors"][m])
        for l in fc.loops: l[s.col] = (*c, 1)
        return fc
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
                else: q = ((g[2], g[1]) if ax == 0 else (g[0], g[2]) if ax == 1 else (g[0], g[1]))
                k1 = 6.0 if (mn == "vc" and ax == 1) else 1.0   # 3：朝上／朝下的面放大髒污貼圖（流痕變成大塊斑駁）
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
def hb(z, y):
    """截面半寬（z 站、y 高）。"""
    D, W, Yd, K, F, n = FD(z), FW(z), FY(z), FK(z), FF(z), FN(z)
    if y >= 0:
        t = min(1.0, y / max(Yd, 0.1)); p = 1.0 + 0.9 * max(0.0, (D - W) / max(D, 0.5) - 0.06)
        r = W + (D - W) * t ** p
    else:
        s = min(1.0, (-y) / max(-K, 0.1)) if K < 0 else 1.0
        r = F + (W - F) * max(0.0, 1 - s ** n) ** (1 / n)
    Bt = H["belt"]
    if Bt["z0"] < z < Bt["z1"] and Bt["y0"] < y < Bt["y1"]:
        e = min(1.0, (z - Bt["z0"]) / 8, (Bt["z1"] - z) / 8); tt = (y - Bt["y0"]) / (Bt["y1"] - Bt["y0"])
        r -= Bt["depth"] * e * math.sin(math.pi * tt) ** 0.5
    # 防雷突出部（水線下舷側的微凸＋下緣折角；艦舯 ±72 m）
    if -78 < z < 78 and -8.6 < y < -0.6:
        e = min(1.0, (z + 78) / 14, (78 - z) / 14); tt = (y + 8.6) / 8.0
        r += 0.55 * e * math.sin(math.pi * tt) ** 0.7
    return max(r, 0.0)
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
    k = max(1, int(round((b - a) / (1.4 if (a < -95 or a > 100) else 2.4))))
    if b - a < 1.5: k = 1
    zl += [a + (b - a) * i / k for i in range(k)]
zl.append(ZS[-1])
def yset(K, Yd):
    if K > 0: return [K + (Yd - K) * i / 21 for i in range(22)]
    ys = [K * (0.5 + 0.5 * math.cos(math.pi * i / 11)) for i in range(12)]
    return ys + [Yd * (i / 10) for i in range(1, 11)]
mb = MB(); rings = []
for z in zl:
    K, Yd = FK(z), FY(z); cam = H["camber"]
    ys = yset(K, Yd)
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
# 甲板段落差的垂直面改鋼材（不貼木紋）
for f in mb.bm.faces:
    f.normal_update()
    if mb.ml[f.material_index] == "deck" and abs(Gm(f.normal)[1]) < 0.5:
        f.material_index = mb.mi("steel")
        for l in f.loops: l[mb.col] = (*[srgb(v) for v in P["colors"]["steel"]], 1)
finish(mb, "hull_body", sharp=55)
# 球鼻艏
Bb = H["bulb"]; mb = MB()
Lb_ = Bb["z1"] - Bb["z0"]
prof = [(0, 0.0)] + [(Lb_ * (i / 24) ** 1.6, Bb["r"] * (math.sin(min(1.0, (i / 24) ** 1.6 * Lb_ / 5.5) * math.pi / 2) ** 0.55) * (1 - 0.92 * max(0.0, ((i / 24) ** 1.6 * Lb_ - 5.5) / (Lb_ - 5.5)) ** 1.4)) for i in range(1, 25)]
revolve(mb, prof, (0, Bb["y"], Bb["z0"]), (0, 0, 1), "hull", 24)
for v in mb.bm.verts:   # 截面上下略扁、往上收進艦艏
    g = Gm(v.co); dy = g[1] - Bb["y"]; v.co = B(g[0] * 0.9, Bb["y"] + dy * (1.45 if dy > 0 else 1.0 + 0.62 * (0.5 - 0.5 * math.cos(math.pi * min(1.0, max(0.0, (g[2] - Bb["z0"] - 0.5) / 8.0))))), g[2])   # 上緣併入艏柱（線圖：球鼻與艏柱平順相接）
finish(mb, "bulb")

# ---------------- 甲板配件：錨、錨鏈、繫纜樁、菊花紋章、艦艏旗桿 ----------------
ZA = H.get("fp", {}).get("zWL", -127.0) + 1.6; YA = deckY(ZA) - 2.4   # 錨鏈孔（2B：隨艏柱與舷弧；v0.36 固定 z −123、y 7.7）
mb = MB()
for sg in (-1, 1):
    za = ZA; ya = YA; xa = hb(za, ya) + 0.05                                                     # 線圖：錨鏈孔在艏柱水線點附近、甲板下約 2.4 m
    cyl(mb, (sg * (xa - 0.1), ya, za), (sg * (xa + 0.12), ya, za), 1.0, "dark", 12)              # 錨鏈孔
    if not CINE:
        box(mb, (sg * (xa + 0.3), ya - 1.2, za), (0.45, 2.5, 0.55), "dark")                         # 錨柄
        box(mb, (sg * (xa + 0.3), ya - 2.3, za), (0.5, 0.55, 2.5), "dark")                          # 錨爪
        for sz in (-1, 1): box(mb, (sg * (xa + 0.3), ya - 2.0, za + sz * 1.25), (0.5, 0.9, 0.4), "dark")
    # 錨鏈：甲板上從錨鏈孔到起錨機，鏈環交錯
    x0, z0, x1, z1 = sg * 3.4, -121.0, sg * 1.6, -101.5
    for i in range(22):
        t = i / 21; x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t; y = deckY(z) + 0.28 + 0.04 * math.sin(math.pi * t)
        box(mb, (x, y, z), (0.16 if i % 2 else 0.5, 0.5 if i % 2 else 0.16, 0.72), "dark")
    blk(mb, (sg * 1.6, deckY(-100.0), -100.0), 1.8, 1.1, 2.4, "steel2", 0.4)                   # 起錨機
    for z in (-108.0, -86.0, -40.0, -2.0, 34.5, 70.0, 92.0, 116.0):                            # 繫纜樁
        x = sg * (halfDeck(z) - 1.0); y = deckY(z)
        for dz in (-0.45, 0.45): cyl(mb, (x, y, z + dz), (x, y + 0.7, z + dz), 0.22, "dark", 8)
# 菊花紋章：艦艏前緣金色十六瓣圓盤
yc = deckY(ST[0][0]) - 1.05; zc = stem_z(yc) - 0.02; nP = 16; ctr = mb.v(0, yc, zc - 0.25); outer = []   # 艏柱面上、甲板下約 1 m
for k in range(nP * 2):
    a = 2 * math.pi * k / (nP * 2); r = 0.78 if k % 2 == 0 else 0.6
    outer.append(mb.v(r * math.cos(a), yc + r * math.sin(a), zc - 0.12))
for k in range(len(outer)): mb.f((ctr, outer[k], outer[(k + 1) % len(outer)]), "gold")
back = [mb.v(0.8 * math.cos(2 * math.pi * k / 16), yc + 0.8 * math.sin(2 * math.pi * k / 16), zc + 0.3) for k in range(16)]
ring2 = [mb.v(0.8 * math.cos(2 * math.pi * k / 16), yc + 0.8 * math.sin(2 * math.pi * k / 16), zc - 0.1) for k in range(16)]
loft(mb, [ring2, back], "gold", False, True)
cyl(mb, (0, deckY(-130.0), -130.0), (0, deckY(-130.0) + 7.5, -130.6), 0.1, "dark", 6)          # 艦艏旗桿
for z in (-110.0, -60.0, 60.0, 100.0):                                                         # 通風口（菇形頂）
    for sg in (-1, 1):
        cyl(mb, (sg * 4.0, deckY(z), z), (sg * 4.0, deckY(z) + 1.2, z), 0.45, "steel2", 10)
        revolve(mb, [(0, 0.5), (0.25, 0.75), (0.5, 0.62), (0.62, 0.05)], (sg * 4.0, deckY(z) + 1.15, z), (0, 1, 0), "steel2", 10)
# 制鏈器（錨鏈中段）、錨鏈管（甲板孔）
for sg in (-1, 1):
    for t in (0.35, 0.7):
        x, z = sg * (3.4 + (1.6 - 3.4) * t), -121.0 + 19.5 * t
        box(mb, (x, deckY(z) + 0.3, z), (1.0, 0.6, 0.9), "steel2")
    cyl(mb, (sg * 1.6, deckY(-98.4) - 0.1, -98.4), (sg * 1.6, deckY(-98.4) + 0.12, -98.4), 0.5, "dark", 10)
# 導纜器（甲板邊緣，繫纜樁外側）、艙口蓋、天窗
for sg in (-1, 1):
    for z in (-112.0, -84.0, -42.0, 0.0, 33.5, 68.0, 90.0, 114.0, 126.0):
        x = sg * (halfDeck(z) - 0.35); y = deckY(z)
        box(mb, (x, y + 0.3, z), (0.5, 0.6, 1.4), "steel2"); box(mb, (x, y + 0.36, z), (0.52, 0.3, 0.7), "dark")
for x, z, w, l in ((5.5, -66, 1.8, 2.4), (-5.5, -66, 1.8, 2.4), (9.0, -40, 1.6, 2.0), (-9.0, -40, 1.6, 2.0), (6.0, 66, 1.8, 2.4), (-6.0, 66, 1.8, 2.4),
                   (3.0, -88, 1.4, 1.8), (-3.0, -88, 1.4, 1.8), (14.0, 56, 1.6, 2.0), (-14.0, 56, 1.6, 2.0), (2.5, 84, 1.6, 2.2), (-2.5, 84, 1.6, 2.2)):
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
        for z in (-116.0, -104.0, -92.0, -78.0, -56.0, -48.0, 46.0, 58.0, 76.0, 86.0, 98.0, 108.0, 120.0):
            x = sg * (halfDeck(z) - 2.2); y = deckY(z)
            if z in (-116.0, -92.0, -56.0, 58.0, 86.0, 108.0):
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
    # 錨鏈：橢圓鏈環交錯（取代甲板上的方塊鏈）、錨鏈孔唇口
    def clink(c, ax, w, a=0.42, b=0.26, r=0.055):
        c = Vector(c); ax = Vector(ax).normalized(); w = Vector(w).normalized(); pts = [c + ax * (a * math.cos(2 * math.pi * k / 10)) + w * (b * math.sin(2 * math.pi * k / 10)) for k in range(10)]
        for k in range(10): cyl(mb, tuple(pts[k]), tuple(pts[(k + 1) % 10]), r, "dark", 4, False)
    for sg in (-1, 1):
        x0, z0, x1, z1 = sg * 3.4, -121.0, sg * 1.6, -101.5; ax = Vector((x1 - x0, 0, z1 - z0)).normalized(); side = Vector((ax.z, 0, -ax.x))
        n = 30
        for i in range(n):
            t = i / (n - 1); x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t; y = deckY(z) + 0.3 + 0.04 * math.sin(math.pi * t)
            clink((x, y, z), ax, (0, 1, 0) if i % 2 else side)
        za = ZA; xa = hb(za, YA) + 0.05
        revolve(mb, [(0, 1.0), (0.12, 1.18), (0.2, 1.05)], (sg * (xa - 0.05), YA, za), (sg, 0, 0), "steel2", 14, False)
        # 無桿錨（霍爾式，收在錨鏈孔）：錨柄插進孔內、錨冠在下、兩爪往上貼著艦體外張（各環依艦體外飄調 x）
        def ring_at(y, pts, out=0.0):
            xo = sg * (hb(za, y) + out); return (y, [(xo + sg * px_, pz_) for px_, pz_ in pts])
        sh0 = [(0.0, -0.24), (0.42, -0.24), (0.42, 0.24), (0.0, 0.24)]; sh1 = [(0.0, -0.18), (0.34, -0.18), (0.34, 0.18), (0.0, 0.18)]
        dA = YA - 7.7   # 錨整組隨錨鏈孔高度平移（v0.36 錨鏈孔 y 7.7）
        prism(mb, (0, 0, za), [ring_at(4.6 + dA, sh0, 0.05), ring_at(7.3 + dA, sh1, 0.05)], "dark")                          # 錨柄
        prism(mb, (0, 0, za), [ring_at(4.0 + dA, [(0.0, -0.75), (0.6, -0.75), (0.6, 0.75), (0.0, 0.75)], 0.05), ring_at(4.75 + dA, [(0.0, -0.55), (0.55, -0.55), (0.55, 0.55), (0.0, 0.55)], 0.05)], "dark")   # 錨冠
        for sz in (-1, 1):
            r0_ = [(0.0, sz * 0.35), (0.5, sz * 0.35), (0.5, sz * 1.25), (0.0, sz * 1.25)]; r1_ = [(0.0, sz * 0.95), (0.26, sz * 0.95), (0.26, sz * 1.18), (0.0, sz * 1.18)]
            prism(mb, (0, 0, za), [ring_at(4.1 + dA, r0_ if sz > 0 else r0_[::-1], 0.05), ring_at(6.1 + dA, r1_ if sz > 0 else r1_[::-1], 0.05)], "dark")   # 錨爪
        ax0 = sg * (hb(za, 7.3 + dA) + 0.25)
        clink((ax0, 7.25 + dA, za), (0, 1, 0), (0, 0, 1), 0.3, 0.2, 0.07)
    # 3：繫纜樁（雙柱）加底座板與帽緣、另補 6 處；絞盤（艦艏兩舷，帶齒爪）；起錨機頂的鏈輪罩與剎車手輪；菇形通風口補 10 具；艙口蓋扣件
    for sg in (-1, 1):
        for z in (-108.0, -86.0, -40.0, -2.0, 34.5, 70.0, 92.0, 116.0, -118.0, -96.0, -70.0, -28.0, 52.0, 80.0):
            x = sg * (halfDeck(z) - 1.0); y = deckY(z)
            box(mb, (x, y + 0.04, z), (0.75, 0.08, 1.55), "steel2")
            for dz in (-0.45, 0.45):
                if z in (-118.0, -96.0, -70.0, -28.0, 52.0, 80.0): cyl(mb, (x, y, z + dz), (x, y + 0.7, z + dz), 0.22, "dark", 8)
                cyl(mb, (x, y + 0.7, z + dz), (x, y + 0.78, z + dz), 0.29, "dark", 10); cyl(mb, (x, y + 0.3, z + dz), (x, y + 0.36, z + dz), 0.25, "dark", 10)
        xc_, zc_ = sg * 4.8, -96.5; yc_ = deckY(zc_)
        cyl(mb, (xc_, yc_, zc_), (xc_, yc_ + 0.06, zc_), 1.0, "steel2", 16)
        revolve(mb, [(0, 0.85), (0.18, 0.85), (0.24, 0.58), (0.68, 0.52), (0.8, 0.68), (0.95, 0.68), (1.0, 0.4), (1.05, 0.05)], (xc_, yc_ + 0.06, zc_), (0, 1, 0), "steel2", 16)
        for k in range(8): a_ = 2 * math.pi * k / 8; box(mb, (xc_ + 0.58 * math.cos(a_), yc_ + 0.5, zc_ + 0.58 * math.sin(a_)), (0.08, 0.5, 0.08), "steel2", a_)
        xw_, zw_, yw_ = sg * 1.6, -100.0, deckY(-100.0) + 1.1
        revolve(mb, [(0, 0.75), (0.2, 0.75), (0.45, 0.5), (0.55, 0.05)], (xw_, yw_, zw_), (0, 1, 0), "steel2", 14)
        cx_ = xw_ + sg * 0.95; pts_ = [(cx_, yw_ - 0.5 + 0.38 * math.cos(2 * math.pi * k / 12), zw_ + 0.38 * math.sin(2 * math.pi * k / 12)) for k in range(12)]
        for k in range(12): cyl(mb, pts_[k], pts_[(k + 1) % 12], 0.03, "dark", 4, False)
        cyl(mb, (cx_ - sg * 0.05, yw_ - 0.5, zw_), (cx_ - sg * 0.3, yw_ - 0.5, zw_), 0.05, "dark", 5)
    for x, z in ((7.5, -106.0), (10.0, -83.0), (4.5, -70.0), (6.0, 78.0), (9.0, 86.0)):
        for sg in (-1, 1):
            y = deckY(z); cyl(mb, (sg * x, y, z), (sg * x, y + 0.9, z), 0.32, "steel2", 10)
            revolve(mb, [(0, 0.36), (0.2, 0.55), (0.4, 0.46), (0.5, 0.04)], (sg * x, y + 0.85, z), (0, 1, 0), "steel2", 10)
            box(mb, (sg * x, y + 0.05, z), (0.9, 0.1, 0.9), "steel2")
    for x, z, w, l in ((5.5, -66, 1.8, 2.4), (-5.5, -66, 1.8, 2.4), (9.0, -40, 1.6, 2.0), (-9.0, -40, 1.6, 2.0), (6.0, 66, 1.8, 2.4), (-6.0, 66, 1.8, 2.4),
                       (3.0, -88, 1.4, 1.8), (-3.0, -88, 1.4, 1.8), (14.0, 56, 1.6, 2.0), (-14.0, 56, 1.6, 2.0), (2.5, 84, 1.6, 2.2), (-2.5, 84, 1.6, 2.2)):
        y = deckY(z) + 0.4
        for dx, dz in ((-1, -0.3), (-1, 0.3), (1, -0.3), (1, 0.3), (0, -1), (0, 1)):
            box(mb, (x + dx * (w / 2 + 0.02), y - 0.05, z + (dz * (l / 2 + 0.02) if dx == 0 else dz * l)), (0.1 if dx else 0.18, 0.08, 0.18 if dx else 0.1), "dark")
        cyl(mb, (x - 0.2, y + 0.02, z), (x + 0.2, y + 0.02, z), 0.04, "dark", 4)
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
prism(mb, (0, 0, 0), [(y, tring(w, zf, za)) for y, w, zf, za in T["body"]], "steel")
for y in (22.6, 25.4, 29.6):   # 塔周圍的走道平台
    w, zf, za = tbody(y - 0.01)
    gp = tring(w + 1.6, zf - 0.8, za + 0.8 + (T.get("rearPlat", {}).get("extra", 0.0) if abs(y - T.get("rearPlat", {}).get("y", -1)) < 0.05 else 0.0))
    prism(mb, (0, 0, 0), [(y - 0.2, gp), (y, gp)], "steel2"); rail_loop(gp, y)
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
for k in range(10):
    a_ = 2 * math.pi * k / 10; x, z = (cw / 2 - 0.7) * math.sin(a_), (c0 + c1) / 2 + ((c1 - c0) / 2 - 0.7) * math.cos(a_)
    cyl(mb, (x, cy, z), (x, cy + 1.2, z), 0.08, "dark", 5); cyl(mb, (x - 0.25 * math.cos(a_), cy + 1.35, z + 0.25 * math.sin(a_)), (x + 0.25 * math.cos(a_), cy + 1.35, z - 0.25 * math.sin(a_)), 0.14, "dark", 6)
box(mb, (0, T["bridgeY"] + 0.1, c0 + 1.8), (T["wing"], 0.25, 2.4), "steel2")                       # 艦橋兩翼
for sg in (-1, 1):
    box(mb, (sg * T["wing"] / 2, T["bridgeY"] + 0.6, c0 + 1.8), (0.06, 0.9, 2.4), "dark")
    cyl(mb, (sg * (T["wing"] / 2 - 0.8), T["bridgeY"] + 0.25, c0 + 1.5), (sg * (T["wing"] / 2 - 0.8), T["bridgeY"] + 1.45, c0 + 1.5), 0.45, "dark", 8)
box(mb, (0, cy + 0.6, c1 - 0.3), (9.0, 0.16, 0.16), "dark")                                        # 信號桁
if CINE:   # 3：艦橋兩翼的 60 cm 信號燈（橫置燈筒＋鏡面＋百葉）、信號旗箱（格櫃）、信號桁兩端的桁端燈、兩翼欄杆
    for sg in (-1, 1):
        xl = sg * (T["wing"] / 2 - 0.8); zl = c0 + 1.5; yl = T["bridgeY"] + 1.62
        cyl(mb, (xl, yl, zl + 0.4), (xl, yl, zl - 0.35), 0.34, "steel2", 12); cyl(mb, (xl, yl, zl - 0.35), (xl, yl, zl - 0.38), 0.29, "lens", 12)
        for k in range(-2, 3): box(mb, (xl + k * 0.11, yl, zl - 0.4), (0.025, 0.5, 0.02), "dark")
        box(mb, (xl, yl - 0.22, zl), (0.5, 0.06, 0.5), "dark")
        xb = sg * (T["wing"] / 2 - 2.4); blk(mb, (xb, T["bridgeY"] + 0.22, c0 + 2.6), 1.1, 0.75, 1.6, "steel2", 0.05)
        for i in range(1, 4): box(mb, (xb, T["bridgeY"] + 0.22 + 0.75 * i / 4, c0 + 2.6 - 0.81), (1.0, 0.025, 0.02), "dark")
        for i in range(1, 6): box(mb, (xb - 0.55 + 1.1 * i / 6, T["bridgeY"] + 0.6, c0 + 2.6 - 0.81), (0.02, 0.7, 0.02), "dark")
        box(mb, (sg * 4.5, cy + 0.6, c1 - 0.3), (0.2, 0.26, 0.2), "white"); box(mb, (sg * 4.5, cy + 0.42, c1 - 0.3), (0.12, 0.12, 0.12), "lens")
# 主射擊指揮所（底座＋頂罩）、15 m 測距儀（橫貫兩舷）、21 號電探
d0, d1, df, da, dw = T["dir"]
prism(mb, (0, 0, 0), [(d0, tring(dw, df, da, 1.4)), (d1, tring(dw * 0.94, df + 0.2, da - 0.2, 1.3))], "steel")
h0, h1, hf, ha_, hw = T["hood"]
prism(mb, (0, 0, 0), [(h0, tring(hw, hf, ha_, 1.2)), (h0 + 1.5, tring(hw, hf - 0.3, ha_, 1.2)), (h1, tring(hw * 0.82, hf + 0.4, ha_ - 0.2, 0.9))], "steel")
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
cyl(mb, (0, yR, rz + 1.2), (0, yR + 3.0, rz + 1.2), 0.1, "dark", 6)                                 # 頂桿
box(mb, (0, yR + 2.2, rz + 1.2), (6.4, 0.1, 0.1), "dark")                                         # 3：頂桿橫桁（天線與揚索的起點）
if CINE:   # 3：15 m 測距儀（補強環、兩端裝甲罩＋前向鏡窗與遮板、頂部扶手）、射擊指揮所（側面觀測縫、頂部潛望鏡罩、頂緣扶手、後門）
    R_ = T["rf"] / 2
    for xk in (-5.0, -2.6, 2.6, 5.0): cyl(mb, (xk - 0.07, ry, rz), (xk + 0.07, ry, rz), 0.7, "steel2", 14)
    for sg in (-1, 1):
        xe = sg * (R_ - 0.35)
        slab(mb, [(xe - 0.5, ry + 0.8, rz - 0.95), (xe + 0.5, ry + 0.8, rz - 0.95), (xe + 0.5, ry + 0.95, rz + 0.75), (xe - 0.5, ry + 0.95, rz + 0.75)], 0.06, "steel2")   # 罩頂（前低後高）
        box(mb, (xe, ry + 0.05, rz - 0.86), (0.62, 0.48, 0.04), "dark"); box(mb, (xe, ry + 0.05, rz - 0.875), (0.5, 0.36, 0.02), "glass")       # 前向鏡窗
        slab(mb, [(xe - 0.38, ry + 0.34, rz - 0.88), (xe + 0.38, ry + 0.34, rz - 0.88), (xe + 0.38, ry + 0.52, rz - 1.25), (xe - 0.38, ry + 0.52, rz - 1.25)], 0.03, "steel2")   # 遮板（半開）
        box(mb, (sg * (R_ + 0.05), ry - 0.45, rz), (0.06, 0.5, 0.9), "steel")                        # 端部檢修蓋
        for dz in (-0.3, 0.3): box(mb, (sg * (R_ + 0.09), ry - 0.45, rz + dz), (0.04, 0.08, 0.08), "dark")
    for i in range(9):
        x_ = -5.6 + i * 1.4; cyl(mb, (x_, ry + 0.6, rz), (x_, ry + 1.05, rz), 0.022, "dark", 4)
    cyl(mb, (-5.6, ry + 1.05, rz), (5.6, ry + 1.05, rz), 0.022, "dark", 4)
    hw2 = hw / 2
    for sg in (-1, 1):
        box(mb, (sg * (hw2 + 0.005), h0 + 1.0, (hf + ha_) / 2), (0.04, 0.22, 1.6), "glass"); box(mb, (sg * (hw2 + 0.04), h0 + 1.16, (hf + ha_) / 2), (0.1, 0.05, 1.8), "steel")   # 側面觀測縫＋眉板
        revolve(mb, [(0, 0.42), (0.28, 0.42), (0.48, 0.3), (0.56, 0.02)], (sg * 1.25, h1, (hf + ha_) / 2 + 0.6), (0, 1, 0), "steel2", 10)   # 潛望鏡罩
        box(mb, (sg * 1.25, h1 + 0.25, (hf + ha_) / 2 + 0.18), (0.36, 0.1, 0.06), "glass")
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
    cyl(mb, (x, 29.6, z), (x, 30.4, z), 0.25, "dark", 6)
    for dx in (-0.18, 0.18): cyl(mb, (x + dx, 30.6, z + 0.2), (x + dx, 30.75, z - 1.8), 0.05, "dark", 5)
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
for i in range(7): box(mb, (-tw_ / 2 * 0.8 + i * tw_ * 0.8 / 3, ty + 0.12, tzf), (0.12, 0.2, tl_ * 0.88), "dark")
for i in range(5): box(mb, (0, ty + 0.25, tzf - tl_ * 0.4 + i * tl_ * 0.2), (tw_ * 0.86, 0.12, 0.12), "dark")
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
    vladder(mb, pl_[0], pl_[1], (-1, 0, 0))
    wz0 = z_ - l_ / 2 - 0.9; rail_loop([(1.5, wz0 + 0.3), (1.5, wz0 - 0.8), (-1.5, wz0 - 0.8), (-1.5, wz0 + 0.3)], y_ + 0.2, False)
    for sg in (-1, 1): cyl(mb, (sg * 0.7, y_ + 0.2, z_ - l_ / 2 - 0.9), (sg * 0.7, y_ - 2.6, z_ - l_ / 2 + 0.1), 0.06, "steel2", 5)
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
        cyl(mb, (x, yP + 1.3, z - 0.2), (x + sg * 0.6, yP + 1.3, z - 0.2), 0.78, "steel2", 12)
        cyl(mb, (x + sg * 0.6, yP + 1.3, z - 0.2), (x + sg * 0.66, yP + 1.3, z - 0.2), 0.7, "lens", 12)
        if CINE:
            for k in range(-3, 4): box(mb, (x + sg * 0.7, yP + 1.3, z - 0.2 + k * 0.19), (0.04, 1.3 * math.sqrt(max(0.05, 1 - (k / 3.6) ** 2)), 0.025), "dark")
            for dz in (-0.85, 0.85): box(mb, (x + sg * 0.2, yP + 1.0, z - 0.2 + dz), (0.12, 0.9, 0.1), "steel2")   # 耳軸架
            cyl(mb, (x - sg * 0.1, yP + 1.3, z - 0.2), (x - sg * 0.35, yP + 1.3, z - 0.2), 0.5, "steel2", 10)       # 後蓋
        box(mb, (x, yP + 0.75, z - 0.2), (0.6, 0.6, 0.6), "steel")
# 主桅：往後上傾的主柱＋兩支前腳、雷達台、信號桁、斜桁；吊桿（短艇揚收）
Mt = P["mast"]; mz = Mt["z"]; MY0, MY1, MZT = Mt["y0"], Mt["y1"], Mt["zt"]
mpt = lambda y: (0, y, mz + (y - MY0) / (MY1 - MY0) * (MZT - mz))
cyl(mb, mpt(MY0), mpt(MY1 - 5), 0.55, "steel", 10, True, 0.4)
cyl(mb, mpt(MY1 - 5), mpt(MY1), 0.22, "steel", 8)                                                   # 頂桅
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
        cyl(mb, (x, q[1] - 0.6, q[2] + 1.05), (x, q[1] + 4.8, q[2] + 1.05), 0.035, "dark", 4)
        for i in range(10):
            yy_ = q[1] + 0.2 + i * 0.48; hw_ = (0.86 - i * 0.03) / 2
            for s2 in (-1, 1): box(mb, (x + s2 * hw_, yy_, q[2] + 0.9), (0.05, 0.09, 0.09), "white")
        box(mb, (sg * 5.0, qy[1] - 0.12, qy[2]), (0.16, 0.2, 0.16), "white")
    for t in (0.4, 1.0):
        a_ = [B0_[i] + (B1_[i] - B0_[i]) * t for i in range(3)]; box(mb, (a_[0], a_[1] - 0.35, a_[2]), (0.25, 0.5, 0.18), "dark")
# 後部艦橋（後部主砲射擊指揮所）：八角塔＋10 m 測距儀
Af = P["aft"]; az = Af["z"]
prism(mb, (0, 0, az), [(Af["y0"], oct_ring(5.4, 5.6, 1.5)), (Af["y1"] - 3.0, oct_ring(4.6, 4.8, 1.3)), (Af["y1"] - 3.0, oct_ring(6.0, 6.0, 1.6)), (Af["y1"] - 1.6, oct_ring(6.0, 6.0, 1.6)), (Af["y1"] - 1.6, oct_ring(3.6, 3.6, 1.0))], "steel", 0, True, True)
blk(mb, (0, Af["y1"] - 1.6, az), 3.6, 1.8, 3.4, "steel", 0.8, 0.2)
cyl(mb, (-Af["rf"] / 2, Af["y1"] + 0.7, az + 0.4), (Af["rf"] / 2, Af["y1"] + 0.7, az + 0.4), 0.45, "steel", 12)
for sg in (-1, 1):
    box(mb, (sg * Af["rf"] / 2, Af["y1"] + 0.7, az + 0.4), (0.6, 1.1, 1.2), "steel2"); box(mb, (sg * (Af["rf"] / 2 + 0.31), Af["y1"] + 0.7, az + 0.4), (0.04, 0.5, 0.5), "lens")
for k in range(6):
    a_ = -0.9 + k * 0.36; box(mb, (2.95 * math.sin(a_), Af["y1"] - 2.3, az - 2.95 * math.cos(a_)), (0.8, 0.35, 0.06), "glass", a_)
box(mb, (0, Af["y1"] - 2.55, az), (6.4, 0.06, 6.2), "steel2")
# 94 式高射裝置（艦橋兩側；圓頂罩＋4.5 m 測距儀臂）
for hx, hy, hz in Af["had"]:
    for sg in (-1, 1):
        x = sg * hx
        blk(mb, (x, hy - 0.3, hz), 4.0, 0.3, 4.0, "steel2", 1.3)
        cyl(mb, (x - sg * 0.6, hy - 2.6, hz), (x, hy - 0.3, hz), 0.9, "steel", 10)
        revolve(mb, [(0, 1.5), (1.2, 1.5), (1.9, 1.15), (2.3, 0.4), (2.35, 0.05)], (x, hy, hz), (0, 1, 0), "steel", 14)
        cyl(mb, (x - 2.3, hy + 1.3, hz), (x + 2.3, hy + 1.3, hz), 0.24, "steel2", 8)
        for s2 in (-1, 1): box(mb, (x + s2 * 2.3, hy + 1.3, hz), (0.4, 0.6, 0.6), "steel2"); box(mb, (x + s2 * 2.52, hy + 1.3, hz), (0.04, 0.3, 0.3), "lens")
        box(mb, (x, hy + 1.2, hz - 1.35), (1.4, 0.35, 0.1), "glass")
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

# ---------------- 艦艉：彈射器、起重機、水上機 ----------------
Sn = P["stern"]; mb = MB()
for sg in (-1, 1):
    cz = Sn["catZ"]; cx = sg * Sn["catX"]; y = deckY(cz); a = sg * Sn["catAng"]
    cyl(mb, (cx, y, cz), (cx, y + 0.8, cz), 1.6, "steel2", 14)
    for s_ in (-0.55, 0.55): box(mb, xf((s_, 1.3, 0), (cx, y, cz), a), (0.18, 0.5, Sn["catLen"]), "dark", a)   # 桁架兩側主樑
    for i in range(10): box(mb, xf((0, 1.2, (-0.5 + i / 9) * Sn["catLen"]), (cx, y, cz), a), (1.3, 0.12, 0.12), "dark", a)
    box(mb, xf((0, 1.65, 0), (cx, y, cz), a), (1.0, 0.25, Sn["catLen"]), "steel2", a)
    if CINE:   # 桁架斜撐
        for i in range(12):
            z0_ = (-0.5 + i / 12) * Sn["catLen"]; z1_ = (-0.5 + (i + 1) / 12) * Sn["catLen"]
            for s_ in (-0.55, 0.55): cyl(mb, xf((s_, 1.05, z0_), (cx, y, cz), a), xf((s_, 1.5, z1_), (cx, y, cz), a), 0.03, "dark", 4)
        for s_ in (-0.55, 0.55): cyl(mb, xf((s_, 1.05, -0.5 * Sn["catLen"]), (cx, y, cz), a), xf((s_, 1.05, 0.5 * Sn["catLen"]), (cx, y, cz), a), 0.06, "dark", 6)
# 起重機
cz = Sn["craneZ"]; y = deckY(cz); CH = Sn.get("craneH", 7.5); CJ = Sn.get("craneJib", 21.0); CR = Sn.get("craneRise", 2.0)
cyl(mb, (0, y, cz), (0, y + CH, cz), 0.7, "steel", 10)
box(mb, (0, y + CH + 0.3, cz), (2.0, 1.2, 2.2), "steel")
B0, B1 = Vector((0, y + CH + 0.1, cz + 0.3)), Vector((0, y + CH + 0.1 + CR, cz - CJ))   # 1945 線圖：吊臂幾乎水平收置、往前伸到彈射器之間
for dx, dy in ((-0.45, 0.3), (0.45, 0.3), (0, -0.35)): cyl(mb, (dx, B0.y + dy, B0.z), (dx * 0.4, B1.y + dy * 0.4, B1.z), 0.1, "steel", 5)   # 桁架弦材
for i in range(18):
    t0, t1 = i / 18, (i + 1) / 18; q0, q1 = B0 + (B1 - B0) * t0, B0 + (B1 - B0) * t1; k0, k1 = 1 - 0.6 * t0, 1 - 0.6 * t1
    for dx in (-0.45, 0.45): cyl(mb, (dx * k0, q0.y + 0.3 * k0, q0.z), (0, q1.y - 0.35 * k1, q1.z), 0.05, "steel", 4)
cyl(mb, (0, y + CH + 0.9, cz + 0.6), (0, y + CH + 0.2 + CR, cz - CJ + 0.2), 0.05, "dark", 4)        # 變幅索
blk(mb, (0, y + CH - 0.3, cz), 2.6, 0.3, 2.6, "steel2", 0.8)
box(mb, (0, y + min(4.0, CH - 1.0), cz - 1.0), (1.2, 1.0, 1.0), "steel2")
# 艦艉甲板軌道（水上機搬運）在貼圖上；水上機：零式觀測機（雙翼、中央浮筒、翼端浮筒）
def floatplane(c, rot):
    revolve(mb, [(0, 0.1), (0.5, 0.55), (2.0, 0.6), (5.5, 0.35), (8.6, 0.08)], xf((0, 1.9, -4.3), c, rot), xf((0, 0, 1), (0, 0, 0), rot), "plane", 8)
    box(mb, xf((0, 2.9, -1.6), c, rot), (11.0, 0.14, 1.6), "plane", rot)        # 上翼
    box(mb, xf((0, 1.5, -1.3), c, rot), (10.0, 0.12, 1.5), "plane", rot)        # 下翼
    for s in (-1.6, 1.6): box(mb, xf((s, 2.2, -1.5), c, rot), (0.08, 1.4, 0.08), "dark", rot)
    box(mb, xf((0, 2.4, 3.8), c, rot), (3.6, 0.1, 1.0), "plane", rot)           # 水平尾翼
    box(mb, xf((0, 3.1, 4.0), c, rot), (0.1, 1.3, 1.2), "plane", rot)           # 垂直尾翼
    revolve(mb, [(0, 0.05), (0.8, 0.42), (3.0, 0.45), (5.4, 0.12)], xf((0, 0.45, -3.4), c, rot), xf((0, 0, 1), (0, 0, 0), rot), "plane", 8)   # 中央浮筒
    for s in (-4.4, 4.4): revolve(mb, [(0, 0.03), (0.4, 0.2), (1.4, 0.18), (1.8, 0.05)], xf((s, 1.0, -2.2), c, rot), xf((0, 0, 1), (0, 0, 0), rot), "plane", 6)
    box(mb, xf((0, 1.1, -2.2), c, rot), (0.15, 1.2, 0.2), "dark", rot)
    cyl(mb, xf((0, 1.9, -4.35), c, rot), xf((0, 1.9, -4.5), c, rot), 0.75, "dark", 8)   # 螺旋槳盤
def e13a(c, rot):
    """零式水上偵察機（E13A）：低單翼、長座艙罩、雙浮筒、星型發動機。原點＝浮筒底。"""
    P_ = lambda p: xf(p, c, rot); D_ = xf((0, 0, 1), (0, 0, 0), rot)
    revolve(mb, [(0, 0.15), (0.3, 0.62), (1.2, 0.68), (3.0, 0.62), (6.0, 0.42), (9.4, 0.12)], P_((0, 2.9, -4.2)), D_, "plane", 10)   # 機身
    cyl(mb, P_((0, 2.9, -4.25)), P_((0, 2.9, -4.0)), 0.66, "dark", 10)                                # 發動機罩前緣
    box(mb, P_((0, 3.55, -0.6)), (0.62, 0.42, 4.6), "glass", rot)                                     # 長座艙罩
    for k in range(5): box(mb, P_((0, 3.58, -2.6 + k * 1.0)), (0.66, 0.46, 0.06), "plane", rot)
    wing = [(-7.25, 0.9), (-2.0, 2.0), (2.0, 2.0), (7.25, 0.9)]
    for (x0, c0), (x1, c1) in zip(wing, wing[1:]):                                                     # 主翼（梯形）
        zc0, zc1 = -1.4 + (2.0 - c0) * 0.35, -1.4 + (2.0 - c1) * 0.35
        v_ = [mb.v(*P_((x0, 2.45, zc0 - c0 / 2))), mb.v(*P_((x1, 2.45, zc1 - c1 / 2))), mb.v(*P_((x1, 2.45, zc1 + c1 / 2))), mb.v(*P_((x0, 2.45, zc0 + c0 / 2)))]
        w_ = [mb.v(*P_((x0, 2.6, zc0 - c0 / 2))), mb.v(*P_((x1, 2.6, zc1 - c1 / 2))), mb.v(*P_((x1, 2.6, zc1 + c1 / 2))), mb.v(*P_((x0, 2.6, zc0 + c0 / 2)))]
        mb.f(v_[::-1], "plane"); mb.f(w_, "plane"); mb.f((v_[0], v_[1], w_[1], w_[0]), "plane"); mb.f((v_[2], v_[3], w_[3], w_[2]), "plane")
    for s_ in (-1, 1):
        cyl(mb, P_((s_ * 4.2, 2.48, -1.6)), P_((s_ * 4.24, 2.48, -1.62)), 0.36, "red", 10)              # 日之丸（翼上）
    box(mb, P_((0, 3.0, 4.6)), (4.4, 0.1, 1.2), "plane", rot)                                         # 水平尾翼
    box(mb, P_((0, 3.8, 4.8)), (0.1, 1.7, 1.5), "plane", rot)                                         # 垂直尾翼
    for s_ in (-1, 1):
        revolve(mb, [(0, 0.05), (0.7, 0.4), (2.6, 0.46), (5.6, 0.12)], P_((s_ * 1.7, 0.45, -3.6)), D_, "plane", 8)   # 浮筒
        for dz in (-2.2, -0.4): cyl(mb, P_((s_ * 1.7, 0.85, dz)), P_((s_ * 0.6, 2.45, dz + 0.2)), 0.06, "dark", 5)
    if not CINE: cyl(mb, P_((0, 2.9, -4.4)), P_((0, 2.9, -4.5)), 1.4, "dark", 10)                     # 螺旋槳盤（遠看＝轉動中；近景改實體槳葉）
    if CINE:
        for k in range(14): a_ = 2 * math.pi * k / 14; cyl(mb, P_((0.52 * math.cos(a_), 2.9 + 0.52 * math.sin(a_), -4.1)), P_((0.6 * math.cos(a_), 2.9 + 0.6 * math.sin(a_), -4.15)), 0.1, "dark", 6)   # 汽缸頭
        revolve(mb, [(0, 0.02), (0.15, 0.2), (0.4, 0.22)], P_((0, 2.9, -4.85)), D_, "dark", 10)   # 槳轂
        for k in range(3):
            a_ = 2 * math.pi * k / 3 + 0.3; d_ = (math.cos(a_), math.sin(a_))
            for rr_, ww_ in ((0.25, 0.18), (0.8, 0.22), (1.35, 0.12)):
                box(mb, P_((d_[0] * rr_, 2.9 + d_[1] * rr_, -4.5)), (0.12 + 0.3 * abs(d_[1]) * 0 + ww_, 0.04, 0.08), "dark", rot)
            cyl(mb, P_((d_[0] * 0.15, 2.9 + d_[1] * 0.15, -4.5)), P_((d_[0] * 1.4, 2.9 + d_[1] * 1.4, -4.5)), 0.06, "dark", 4)
for sg in (-1, 1):
    a = sg * Sn["catAng"]; c = (sg * Sn["catX"], deckY(Sn["catZ"]) + 1.8, Sn["catZ"]); e13a(xf((0, 0, 2.0), c, a), a)
for zp_ in Sn.get("planeZ", [100.0, 116.0]): floatplane((0, deckY(zp_) + 0.1, zp_), 0.0)
# 飛機甲板：昇降口（機庫入口）、轉盤、台車；起重機鋼索與吊鉤、操縱室
blk(mb, (0, deckY(92.0) + 0.02, 92.0), 9.0, 0.12, 9.0, "steel2", 0.2)
for sg in (-1, 1): box(mb, (sg * 4.5, deckY(92.0) + 0.16, 92.0), (0.12, 0.08, 9.0), "dark"); box(mb, (0, deckY(92.0) + 0.16, 92.0 + sg * 4.5), (9.0, 0.08, 0.12), "dark")
for x, z in ((0, 104.0), (0, 84.0), (-6.5, 112.0), (6.5, 112.0)):
    cyl(mb, (x, deckY(z), z), (x, deckY(z) + 0.1, z), 2.0, "steel2", 16)
cz = Sn["craneZ"]; y = deckY(cz)
cyl(mb, (0, y + CH + 0.1 + CR, cz - CJ), (0, y + CH - 1.0 + CR, cz - CJ), 0.04, "dark", 4)   # 吊鉤索
box(mb, (0, y + CH - 1.2 + CR, cz - CJ), (0.4, 0.5, 0.3), "dark")
box(mb, (0, y + CH - 1.0, cz + 1.4), (1.6, 1.6, 1.4), "steel2"); box(mb, (0, y + CH - 0.7, cz + 0.65), (1.2, 0.5, 0.06), "glass")
finish(mb, "stern")

# ---------------- 主砲塔、副砲塔（可動節點） ----------------
LOD0 = empty("CINE" if CINE else "LOD0", (0, 0, 0))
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
        box(mb, (sg * (rf / 2 + 0.25), ry, rz), (0.05, 0.45, 0.45), "lens")
    # 砲眼（正面深色開口）、頂部艙口與潛望鏡罩
    for k in range(3):
        x = (k - 1) * Sh["gap"]; yp = Sh["trunY"] + 0.1; zp = -lf + sl * (yp / h) + 0.02
        box(mb, (x, yp, zp), (Sh["gap"] * 0.42, 1.15 * k_, 0.5), "dark", 0, -math.atan2(sl, h))         # 砲眼（貼在前斜面上）
    for sg in (-1, 1):
        box(mb, (sg * a * 0.45, h + 0.25, -lf + sl + 1.6), (0.9, 0.5, 1.1), "steel2")
        cyl(mb, (sg * a * 0.25, h, lr - 2.5), (sg * a * 0.25, h + 0.4, lr - 2.5), 0.45, "steel2", 8)
    # 正面裝甲接縫、側面艙門、後部出入門、頂部通風罩、側面踏梯、頂部欄杆座、測距儀罩窗
    for x in (-a * 0.3, a * 0.3): box(mb, (x, h * 0.5 + 0.2, -lf + sl * 0.5), (0.05, h * 0.9, 0.05), "steel2", 0, -math.atan2(sl, h))
    for sg in (-1, 1):
        box(mb, (sg * (a * 0.96), h * 0.42, lr - 3.6), (0.1, 1.6 * k_, 1.0 * k_), "steel2")
        for i in range(5): box(mb, (sg * (a * 0.93 + 0.05), 0.5 + i * 0.75 * k_, lr - 1.2), (0.08, 0.06, 0.6 * k_), "dark")
        box(mb, (sg * a * 0.45, h + 0.05, lr - 4.6 * k_), (1.6 * k_, 0.25, 1.0 * k_), "steel2")
        box(mb, (sg * a * 0.7, h + 0.1, -lf + sl + 3.0 * k_), (0.6 * k_, 0.35, 0.6 * k_), "steel2")
    box(mb, (0, h * 0.45, lr + 0.02), (1.4 * k_, 2.0 * k_, 0.12), "steel2")
    box(mb, (0, h * 0.45, lr + 0.06), (1.0 * k_, 1.6 * k_, 0.06), "dark")
    box(mb, (0, ry + 0.55 * k_, rz), (rf * 0.6, 0.12, 0.6 * k_), "steel2")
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
        for k in range(3):
            x = (k - 1) * Sh["gap"]; yp = Sh["trunY"] + 0.1; zp = -lf + sl * (yp / h) - 0.05
            box(mb, (x, yp + 0.62 * k_, zp - 0.05), (Sh["gap"] * 0.5, 0.18, 0.25), "canvas", 0, -math.atan2(sl, h))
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
                xo_ = sg * (a + 0.01); box(mb, (xo_, h * 0.72, zo), (0.04, 0.14, 0.42), "dark"); box(mb, (xo_ + sg * 0.05, h * 0.72 + 0.12, zo), (0.12, 0.04, 0.55), "steel")
            for zo in (-1.5 * k_, 2.5 * k_): revolve(mb, [(0, 0.1), (0.12, 0.1), (0.2, 0.06)], (sg * a * 0.75, h, zo), (0, 1, 0), "dark", 6)   # 吊環座
            for zo in (-lf + 6.2 * k_, lr - 5.2 * k_):   # 側面裝甲板接縫（縱向凸條）
                box(mb, (sg * (a * 0.95 + 0.02), h * 0.5, zo), (0.05, h * 0.92, 0.07), "steel2", 0)
        tb_ = [(x_ * 0.93, z_ + (0.25 if z_ < 0 else -0.25)) for x_, z_ in top]   # 頂板周緣螺栓列（每 0.5 m）
        for (xa_, za_), (xb_, zb_) in zip(tb_, tb_[1:] + tb_[:1]):
            Le = math.hypot(xb_ - xa_, zb_ - za_); nb_ = max(1, int(Le / 0.5))
            for i in range(nb_): t = (i + 0.5) / nb_; box(mb, (xa_ + (xb_ - xa_) * t, h + 0.02, za_ + (zb_ - za_) * t), (0.09, 0.05, 0.09), "steel2")
    hm = finish(mb, name + "m", (0, 0, 0), static=False)
    attach(hm, piv); hm.location = Vector((0, 0, 0))
    # 砲管（各自一個樞紐）：防水砲衣（布）＋砲管錐度＋砲口加厚
    BL = Sh["barrel"]; r0 = 0.62 * w / 14.6
    for k in range(3):
        x = (k - 1) * Sh["gap"]; tp = (x, Sh["trunY"], Sh["trunZ"])
        gp = empty(name + "g%d" % k, (x, cy + Sh["trunY"], cz + Sh["trunZ"]), None, {"gun": 1})
        gp.parent = piv; gp.location = B(x, Sh["trunY"], Sh["trunZ"])
        mb = MB()
        dp = lf - sl * (Sh["trunY"] + 0.1) / h + Sh["trunZ"]                                          # 樞紐到砲眼的距離
        kb_ = Sh.get("bag", 1.5) / 1.5
        if CINE:   # 3：防水砲衣（砲身根部帆布罩）：9 道縱摺＋鬆垂、3 道綁索、前端束口夾在砲管上
            pleat(mb, [(dp - 0.8, r0 * 1.5 * kb_, 0.3), (dp - 0.2, r0 * 1.5 * kb_, 1.0), (dp + 0.5, r0 * 1.4 * kb_, 1.0), (dp + 1.0, r0 * 1.28 * kb_, 0.9), (dp + 1.5, r0 * 1.08 * kb_, 0.7), (dp + 1.9, r0 * 0.93 * kb_, 0.25), (dp + 2.05, r0 * 0.9, 0.0)], (0, 0, 0), (0, 0, -1), "canvas", 28, 9, 0.07)
            for tb, rb in ((dp + 0.15, 1.47), (dp + 1.15, 1.22)):
                revolve(mb, [(tb - 0.05, r0 * rb * kb_ * 1.02), (tb + 0.05, r0 * rb * kb_ * 1.02)], (0, 0, 0), (0, 0, -1), "rope", 20, False)
            revolve(mb, [(dp + 1.9, r0 * 0.96), (dp + 2.08, r0 * 0.96)], (0, 0, 0), (0, 0, -1), "steel2", 16, False)
        else: revolve(mb, [(dp - 0.8, r0 * 1.5 * kb_), (dp + 0.5, r0 * 1.42 * kb_), (dp + 1.3, r0 * 1.2 * kb_), (dp + 1.9, r0 * 0.9 * kb_)], (0, 0, 0), (0, 0, -1), "canvas", 14)   # 防水砲衣
        revolve(mb, [(1.0, r0 * 0.9), (1.0 + BL * 0.25, r0 * 0.78), (1.0 + BL * 0.92, r0 * 0.56), (1.0 + BL * 0.95, r0 * 0.64), (1.0 + BL, r0 * 0.62), (1.01 + BL, r0 * 0.36)], (0, 0, 0), (0, 0, -1), "steel", 16)
        cyl(mb, (0, 0, -1.0 - BL), (0, 0, -1.02 - BL), r0 * 0.38, "dark", 10)
        if CINE:
            revolve(mb, [(1.0 + BL - 1.4, r0 * 0.3), (1.0 + BL + 0.01, r0 * 0.3)], (0, 0, 0), (0, 0, -1), "dark", 12, False)   # 砲膛
            for t in (0.18, 0.42, 0.7): revolve(mb, [(1.0 + BL * t - 0.06, r0 * (0.9 - 0.36 * t) + 0.015), (1.0 + BL * t + 0.06, r0 * (0.9 - 0.36 * t) + 0.015)], (0, 0, 0), (0, 0, -1), "steel2", 14)   # 砲管箍
            # 3：砲口蓋（木製塞子＋鋼蓋，內凹 0.12 m）：蓋面、中心握把、四道放射肋
            tq = 1.0 + BL - 0.12; rq = r0 * 0.3 * 0.97
            cyl(mb, (0, 0, -tq), (0, 0, -tq - 0.04), rq, "steel2", 14)
            box(mb, (0, 0, -tq - 0.07), (rq * 1.1, 0.06, 0.06), "dark"); cyl(mb, (0, 0, -tq - 0.04), (0, 0, -tq - 0.1), rq * 0.22, "dark", 8)
            for k2 in range(4): a2 = math.pi / 4 + k2 * math.pi / 2; cyl(mb, (math.cos(a2) * rq * 0.25, math.sin(a2) * rq * 0.25, -tq - 0.045), (math.cos(a2) * rq * 0.9, math.sin(a2) * rq * 0.9, -tq - 0.045), 0.018, "dark", 3, False)
        gm = finish(mb, name + "g%dm" % k, (0, 0, 0), static=False)
        gm.parent = gp; gm.location = Vector((0, 0, 0))
    return piv
def mount25(mb, c, rot, scale=1.0):
    """九六式 25 mm 三聯裝機砲：底座、旋轉座、搖架、三管、消焰器、射手座、小防盾。"""
    s = scale
    cyl(mb, xf((0, 0, 0), c, rot), xf((0, 0.55 * s, 0), c, rot), 0.7 * s, "steel2", 8)
    box(mb, xf((0, 0.95 * s, 0.1 * s), c, rot), (1.25 * s, 0.75 * s, 1.5 * s), "steel", rot)
    for k in (-1, 0, 1):
        cyl(mb, xf((k * 0.32 * s, 1.15 * s, -0.3 * s), c, rot), xf((k * 0.32 * s, 1.35 * s, -3.0 * s), c, rot), 0.07 * s, "dark", 5)
        cyl(mb, xf((k * 0.32 * s, 1.35 * s, -3.0 * s), c, rot), xf((k * 0.32 * s, 1.37 * s, -3.3 * s), c, rot), 0.12 * s, "dark", 5)
    for sg in (-1, 1):
        box(mb, xf((sg * 0.95 * s, 0.75 * s, 0.6 * s), c, rot), (0.45 * s, 0.12 * s, 0.6 * s), "dark", rot)                    # 射手座
        box(mb, xf((sg * 0.72 * s, 1.15 * s, 0.35 * s), c, rot), (0.08 * s, 0.4 * s, 0.25 * s), "dark", rot)                    # 照準器
        box(mb, xf((sg * 1.05 * s, 1.0 * s, -0.35 * s), c, rot + sg * 0.5), (0.05 * s, 0.85 * s, 0.9 * s), "steel2", rot + sg * 0.5)   # 側防盾
    box(mb, xf((0, 1.0 * s, -0.75 * s), c, rot), (1.6 * s, 0.9 * s, 0.06 * s), "steel2", rot)                                  # 正面防盾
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
zs_ = []; z = -127.0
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
def wire(p0, p1, sag=0.6, n=6):
    if CINE: n *= 2
    p0, p1 = Vector(p0), Vector(p1); pts = [p0 + (p1 - p0) * (i / n) - Vector((0, sag * math.sin(math.pi * i / n), 0)) for i in range(n + 1)]
    WIRES.append([[round(c, 2) for c in q] for q in pts])
    if CINE:
        for a, b in zip(pts, pts[1:]): cyl(mb, tuple(a), tuple(b), 0.025, "rope", 4, False)
        for q in (pts[0], pts[-1]): box(mb, tuple(q), (0.12, 0.3, 0.12), "white")   # 礙子
for sg in (-1, 1):
    wire((sg * 4.4, TY, TZ), (sg * 4.9, qy[1], qy[2]), 0.5)
    wire((sg * 4.9, qy[1], qy[2]), (sg * 9.0, deckY(124.0) + 1.0, 124.0), 1.4, 10)
wire(mpt(MT["y1"]), (0, P["tower"]["hood"][1] + 3.0, P["tower"]["rfZ"] + 1.2), 0.4)
for sg in (-1, 1): wire((sg * 2.2, q2[1], q2[2]), (sg * 4.0, 26.5, 56.0), 0.3, 6)
# 3：主桅支索、信號旗揚索改成遊戲與近景都有（遊戲端畫成隨距離淡出的細線）；另加艦橋信號桁揚索、艦艏旗桿→塔頂的長天線、塔頂桁→主桅的平行天線
for sg in (-1, 1):
    wire(mpt(MT["y1"] - 4.8), (sg * 8.6, 19.6, 30.5), 0.05, 3); wire(mpt(MT["y1"] - 11.2), (sg * 5.0, 19.6, 33.5), 0.05, 3)
    for i in range(3): wire((sg * (1.2 + i * 1.6), qy[1], qy[2]), (sg * (4.0 + i * 1.2), 19.6, 27.0 + i * 1.5), 0.15, 3)
    for i in range(3): wire((sg * (2.0 + i * 1.2), TY, TZ), (sg * (5.0 + i * 0.6), 19.75, 13.0 + i * 1.8), 0.1, 3)   # 艦橋信號桁 → 探照燈台前緣
    wire((sg * 3.0, P["tower"]["hood"][1] + 2.2, P["tower"]["rfZ"] + 1.2), (sg * 2.2, q2[1], q2[2]), 0.35, 6)        # 塔頂桁 → 主桅上桁（平行兩條）
wire((0, deckY(-130.0) + 7.5, -130.6), (0, P["tower"]["hood"][1] + 2.2, P["tower"]["rfZ"] + 1.2), 2.2, 16)              # 艦艏旗桿頂 → 塔頂（線圖）
for sg in (-1, 1):   # 塔頂桁 → 煙囪頂前緣兩側（天線引入線）、主桅中段平台 → 後部艦橋頂
    wire((sg * 3.0, P["tower"]["hood"][1] + 2.2, P["tower"]["rfZ"] + 1.2), (sg * 2.4, P["funnel"]["y1"] - 0.3, P["funnel"]["z"] + 4.2), 0.25, 6)
    wire(mpt(MT["y1"] - 11.2), (sg * 1.8, P["aft"]["y1"], P["aft"]["z"]), 0.1, 3)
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
FZ0, FY0 = GAFF[2] + 0.2, GAFF[1] - 0.1; FW_, FH_ = 4.2, 2.8
def flagpt(u, v, side):   # u 沿旗長（0＝旗桿側）、v 由上往下；旗面微微飄動
    return (side * 0.012 + 0.25 * math.sin(u * 2.4) * u / FW_, FY0 - v - u * 0.18, FZ0 + u)
for side in (-1, 1):
    def poly_(pp, col):
        vs = [mb.v(*flagpt(u, v, side)) for u, v in pp]
        if len(vs) >= 3: mb.f(vs if side > 0 else vs[::-1], col)
    # 白底切成條帶，讓飄動彎曲
    for i in range(6):
        u0, u1 = FW_ * i / 6, FW_ * (i + 1) / 6
        poly_([(u0, 0), (u1, 0), (u1, FH_), (u0, FH_)], "white")
    cu, cv, R = FW_ * 0.43, FH_ / 2, FH_ * 0.3
    for k in range(16):
        a0 = 2 * math.pi * (k - 0.25) / 16; a1 = 2 * math.pi * (k + 0.25) / 16
        tri_ = clip_rect([(cu, cv), (cu + 9 * math.cos(a0), cv + 9 * math.sin(a0)), (cu + 9 * math.cos(a1), cv + 9 * math.sin(a1))], 0, FW_, 0, FH_)
        vs = [mb.v(side * 0.02 + 0.25 * math.sin(u * 2.4) * u / FW_, FY0 - v - u * 0.18, FZ0 + u) for u, v in tri_]
        if len(vs) >= 3: mb.f(vs if side > 0 else vs[::-1], "red")
    vs = [mb.v(side * 0.028 + 0.25 * math.sin((cu + R * math.cos(2 * math.pi * k / 20)) * 2.4) * (cu + R * math.cos(2 * math.pi * k / 20)) / FW_, FY0 - (cv + R * math.sin(2 * math.pi * k / 20)) - (cu + R * math.cos(2 * math.pi * k / 20)) * 0.18, FZ0 + cu + R * math.cos(2 * math.pi * k / 20)) for k in range(20)]
    mb.f(vs if side > 0 else vs[::-1], "red")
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
        box(mb, (x, y + 0.5, z + 0.5), (0.4, 0.08, 0.4), "dark")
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
        crew(mb, (sg * 5.6, Tw["bridgeY"] + 0.22, Tw["cmd"][0] + 2.3), -sg * math.pi / 4, 2)                     # 艦橋兩翼瞭望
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
        za_ = -121.5; ya_ = deckY(za_); cyl(mb, (sg * 3.4, ya_ - 0.05, za_), (sg * 3.4, ya_ + 0.05, za_), 0.62, "dark", 12); revolve(mb, [(0, 0.62), (0.15, 0.62), (0.15, 0.8), (0.05, 0.85)], (sg * 3.4, ya_, za_), (0, 1, 0), "steel2", 14, False)
fine = finish(mb, "fine", static=False, sharp=0); fine.parent = LOD0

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
        box(mb, xf((0, 0.35, AR + 0.25), (0, 0, 0), a_), (0.6, 0.06, 0.3), "dark", a_); box(mb, xf((0, 0.75, AR + 0.05), (0, 0, 0), a_), (0.5, 0.05, 0.12), "dark", a_)
    # 3（劇照比對 #10）：防彈吊床捆（白灰帆布，沿防彈圍頂緣、避開砲口正前方 ±27°）、機砲員 3 名（射手 2 蹲、裝填手 1 站）
    for f0, f1 in ((0.5, 0.85), (1.15, 1.5)):
        mattress(mb, [((AR - 0.1) * math.sin(math.pi * f), (AR - 0.1) * math.cos(math.pi * f)) for f in np.linspace(f0, f1, 5)], 1.15, 0.17, 1, "hammock")
    crew(mb, (-0.95, 0.05, 0.75), 0.0, 1); crew(mb, (0.95, 0.05, 0.75), 0.0, 1); crew(mb, (0.3, 0.05, 1.95), 0.4, 0)
AAP = finish(mb, "AA25", static=False)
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
        cyl(mb, xf((k, 2.15, -2.2), c, rot), xf((k, 2.2, -3.4), c, rot), 0.1, "steel2", 6)           # 駐退機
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
        cyl(mb, xf((sg * 1.3, 2.25, -0.2), c, rot), xf((sg * 1.3, 2.3, -1.1), c, rot), 0.08, "dark", 6)   # 照準望遠鏡
        box(mb, xf((sg * 2.2, 0.5, 1.6), c, rot), (0.8, 1.0, 1.4), "steel2", rot)                     # 待用彈藥箱
    box(mb, xf((0, 1.95, 0.0), c, rot), (1.7, 0.8, 1.6), "steel", rot)                               # 搖架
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
for x, y, z, r, zn in P["aa25"]["mirror"]:
    y = snapY(z, y)
    mounts["aa"].append([x, y, z, -r, zn + "R" if zn == "M" else zn]); mounts["aa"].append([-x, y, z, r, zn + "L" if zn == "M" else zn])
for x, y, z, r, zn in P["aa25"]["center"]:
    y = snapY(z, y) + H["camber"]; mounts["aa"].append([x, y, z, r, zn])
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
TUR_MESH = [o for n_, o in nodes.items() if n_ not in ("fine", "AA25", "HA127", "HA127o") and o.type == 'MESH']
for o in statics + TUR_MESH: add_occ(o)
for proto, lst in ((AAP, mounts["aa"]), (HAP, mounts["ha"])):
    for x, y, z, r, *_ in lst: add_occ(proto, Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(r, 4, 'Z'))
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
        BLx = (M_S if o.name[0] == "T" else S_S)["barrel"]
        bake_ao(o, BVH, k=0.5, post=lambda g, lc, BLx=BLx: 1.0 - 0.6 * max(0.0, min(1.0, (lc.y - (BLx - 1.5)) / 2.4)))
    else: bake_ao(o, BVH)
for proto in (AAP, HAP, HAPO):   # 機砲原型：只算自身遮蔽＋地面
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
    zz = [Z0 + i * 0.5 for i in range(0, 91)]   # 艦艏鋼甲板到 z≈-86（線圖）
    dr.polygon([px(z, halfDeck(z) + 0.5) for z in zz] + [px(z, -halfDeck(z) - 0.5) for z in zz[::-1]], fill=steel)
    for sg in (-1, 1):   # 錨鏈走道（鋼板帶，往起錨機延伸）
        dr.polygon([px(-122.0, sg * 4.6), px(-122.0, sg * 2.2), px(-97.0, sg * 0.6), px(-97.0, sg * 2.8)], fill=steel2)
    for z in range(-128, -86, 2): dr.line([px(z, -halfDeck(z)), px(z, halfDeck(z))], fill=(92, 96, 98), width=1)   # 鋼板接縫
    for t in P["main"] + P["sec"]:
        r = (M_S if t in P["main"] else S_S)["barbR"] + 1.2; a, b = px(t["z"] - r, -r), px(t["z"] + r, r)
        dr.ellipse([a[0], b[1], b[0], a[1]], fill=steel2)
    zz = [69.4 + i * 0.5 for i in range(int((-Z0 - 69.4) * 2))]   # 三號砲塔後方起為鋼甲板（線圖）
    dr.polygon([px(z, halfDeck(z) + 0.5) for z in zz] + [px(z, -halfDeck(z) - 0.5) for z in zz[::-1]], fill=steel)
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
            if abs(x) < halfDeck(z) - 0.6 and rn.random() < 0.8:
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
    for zm in (-127.5, 125.5):
        for yy in range(-10, 1):
            y = py(yy); x = pz(zm); dr.rectangle([x - 3, y - 2, x + 3, y + 2], fill=(205, 205, 200))
            if yy % 2 == 0: dr.rectangle([x + 5, y - 2, x + 9, y + 2], fill=(205, 205, 200))
    # 舷側排水口（甲板下緣）、舷窗上方雨眉
    for i in range(int(L / 6)):
        z = Z0 + 4 + i * 6; dr.rectangle([pz(z) - 2, py(deckY(z) - 0.4), pz(z) + 2, py(deckY(z) - 0.7)], fill=(40, 42, 44))   # 隨舷弧
    for dy_, z0, z1, stp in PROWS:
        dr.line([(pz(z), py(deckY(z) + dy_ + 0.35)) for z in [z0 + (z1 - z0) * k / 24 for k in range(25)]], fill=(109, 115, 119), width=1)
    ov = Image.new("RGBA", (W, Hh), (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    for z in (-123.0,):   # 錨鏈孔下方鏽痕
        for k in range(6): od.line([(pz(z) + k * 2 - 5, py(6.8)), (pz(z) + k * 2 - 5 + rnd.uniform(-2, 2), py(rnd.uniform(2.0, 4.0)))], fill=(90, 58, 38, 90), width=2)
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
        for zc in (-123.0,):
            for k in range(14): od.line([(pz(zc) + rnd.uniform(-9, 9), py(6.6)), (pz(zc) + rnd.uniform(-12, 12), py(rnd.uniform(0.5, 3.0)))], fill=(96, 56, 34, 110), width=rnd.randint(2, 4))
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
hull = join(statics, "hull"); hull.parent = LOD0
layout = {"main": [[t["name"], t["z"], t["y"], t["rot"]] for t in P["main"]], "sec": [[t["name"], t["z"], t["y"], t["rot"]] for t in P["sec"]],
          "bridge": [0, 31.0, P["tower"]["z"]], "funnel": [0, 27.0, P["funnel"]["z"] + 3.5], "mast": [0, 30.0, P["mast"]["z"] + 3],
          "mainBarrel": M_S["barrel"], "secBarrel": S_S["barrel"], "deck": [[round(z, 1), round(deckY(z), 2), round(halfDeck(z), 2), round(FW(z), 2)] for z in range(-130, 132, 4)]}
LOD0["layout"] = json.dumps(layout, separators=(",", ":")); LOD0["mounts"] = json.dumps(mounts, separators=(",", ":")); LOD0["wires"] = json.dumps(WIRES, separators=(",", ":"))
bpy.context.view_layer.update()
mesh_nodes = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in ("AA25", "HA127", "HA127o", "fine")]
FINE = bpy.data.objects["fine"]
n_aa, n_ha = len(mounts["aa"]), len(mounts["ha"])
stats = {"hull": tri(hull), "fine": tri(FINE), "nodes": sum(tri(o) for o in mesh_nodes if o is not hull), "AA25": tri(AAP), "HA127": tri(HAP), "HA127o": tri(HAPO), "aaN": n_aa, "haN": n_ha}
stats["LOD0"] = stats["hull"] + stats["fine"] + stats["nodes"] + stats["AA25"] * n_aa + stats["HA127"] * n_ha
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
        d = o.copy(); d.data = o.data.copy(); d.parent = None; d.matrix_world = o.matrix_world.copy()
        for k in list(d.keys()): del d[k]
        bpy.context.collection.objects.link(d); dup.append(d)
    if name == "LOD1": dup += place_copies(AAP, mounts["aa"]) + place_copies(HAP, mounts["ha"])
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
subprocess.run([TOOL, "meshopt", RAW, OUT + ".m.glb"], check=True, capture_output=True)
subprocess.run([TOOL, "webp", OUT + ".m.glb", OUT, "--quality", "80"], check=True, capture_output=True)
for f in (RAW, OUT + ".m.glb"): os.remove(f)
ref = P["dims"]
rep = {"file": OUT, "bytes": os.path.getsize(OUT), "triangles": stats, "dims": {k: round(v, 3) for k, v in dims.items()},
       "dimsErrorPct": {k: round(100 * (dims[k] - ref[k]) / ref[k], 2) for k in ("length", "beam", "wlBeam", "draft")}}
print("REPORT " + json.dumps(rep, ensure_ascii=False))
BG = {"lod0Tris": 400000, "bytes": 14000000} if CINE else P["budget"]   # 3：近景預算放寬到 40 萬面、14 MB
print("BUDGET LOD0 %d/%d %s  bytes %d/%d %s" % (stats["LOD0"], BG["lod0Tris"], "ok" if stats["LOD0"] <= BG["lod0Tris"] else "OVER", rep["bytes"], BG["bytes"], "ok" if rep["bytes"] <= BG["bytes"] else "OVER"))
bad = [k for k, v in rep["dimsErrorPct"].items() if abs(v) >= 2]
print("CHECK dims " + ("ok" if not bad else "OFF " + ",".join(bad)))
