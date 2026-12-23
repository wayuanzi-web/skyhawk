# -*- coding: utf-8 -*-
"""大和沉沒殘骸 yamato_wreck.glb（內部模型＋斷裂＋進水 階段 3）。

由 build_ship.py 在 WRECK=1（且 CINE=1）時於「合併 hull 之前」exec 進來，沿用同一個命名空間：
statics（靜態網格物件）、nodes（砲塔／fine／機砲原型）、mounts、hb()、deckY()、halfDeck()、FW()、FK()、MB／box／cyl／crew／wdoor／vladder…。
所以外形＝近景 yamato_cine.glb 同一套參數、同一批網格，切割後接縫必定對齊。

用法：
  export GLTF_TRANSFORM=/home/claude/sk_air/node_modules/.bin/gltf-transform
  WRECK=1 CINE=1 python3 tools/build_ship.py tools/yamato.json out/build/yamato_wreck.glb
參數：tools/wreck.json（切面、破口、窗口、甲板高、隔壁、裝甲、彈藥庫、機關）；進水區：tools/zones.json（＝sk_int/zones.json 副本）。
節點命名見 out/wreck_nodes.md。
"""
import bmesh, math, json, os, sys, random, subprocess, time
from mathutils import Vector, Matrix

T0 = time.time()
WK = json.load(open(os.path.join(HERE, "wreck.json"), encoding="utf8"))
ZONES = json.load(open(os.path.join(HERE, "zones.json"), encoding="utf8"))
SEGS = WK["segs"]; CUTS = WK["cuts"]
RNG = random.Random(7)
def log(*a): print("WRECK %.1fs" % (time.time() - T0), *a, flush=True)
def fr(x): return x - math.floor(x)
def hsh(k, s): return fr(math.sin(k * 12.9898 + s * 78.233 + 0.123) * 43758.5453)
G = lambda co: (co.x, co.z, -co.y)          # Blender → 遊戲座標
CAM = H["camber"]
def deck_c(z, x=0.0):
    d = halfDeck(z); return deckY(z) + CAM * max(0.0, 1 - (x / max(d, 0.5)) ** 2)

# ---------------- 新顏色（頂點色，走 vc 材質）與新材質 ----------------
P["colors"].update({
    "armor": [0.40, 0.19, 0.11], "armorC": [0.30, 0.15, 0.09], "plate": [0.40, 0.42, 0.43], "inner": [0.62, 0.63, 0.60],
    "paintW": [0.70, 0.70, 0.66], "floor": [0.30, 0.27, 0.24], "linol": [0.36, 0.25, 0.18], "grate": [0.20, 0.20, 0.20],
    "fire": [0.55, 0.07, 0.06], "steam": [0.78, 0.77, 0.72], "seaw": [0.18, 0.36, 0.22], "duct": [0.74, 0.74, 0.70],
    "cable": [0.06, 0.06, 0.06], "tray": [0.30, 0.31, 0.31], "bunk": [0.30, 0.33, 0.30], "matt": [0.62, 0.58, 0.48],
    "blanket": [0.30, 0.30, 0.24], "wood": [0.45, 0.31, 0.18], "locker": [0.42, 0.45, 0.40], "boiler": [0.33, 0.34, 0.33],
    "brick": [0.50, 0.30, 0.20], "copper": [0.55, 0.33, 0.18], "brass": [0.62, 0.50, 0.22], "shell": [0.22, 0.23, 0.22],
    "shellN": [0.55, 0.45, 0.20], "can": [0.62, 0.63, 0.64], "turb": [0.42, 0.45, 0.47], "gear": [0.36, 0.40, 0.42],
    "char": [0.05, 0.045, 0.04], "burnt": [0.12, 0.10, 0.09], "void": [0.015, 0.015, 0.016], "oil": [0.03, 0.03, 0.025],
    "torn": [0.20, 0.20, 0.19], "lampW": [1.0, 0.95, 0.8], "rust": [0.38, 0.20, 0.10], "console": [0.25, 0.30, 0.28],
    "dial": [0.85, 0.85, 0.78], "table": [0.50, 0.40, 0.28], "hamm": [0.66, 0.63, 0.55],
})
TEXM = TEXM + ("wk_char", "wk_lamp", "wk_water")
for m_ in mats.values(): m_.use_backface_culling = False     # 殘骸：外板／甲板雙面（斷口與破口往內看時，看得到外板內面）

def _ember_png(path, N=256, seed=3):
    rs = np.random.RandomState(seed)
    col = np.zeros((N, N, 3), np.float32); em = np.zeros((N, N, 3), np.float32)
    yy, xx = np.mgrid[0:N, 0:N]
    base = _noise(N, 12, seed) * 0.6 + _noise(N, 40, seed + 1) * 0.4
    col[...] = (0.025 + 0.05 * base)[..., None] * np.array([1.0, 0.85, 0.7])
    for _ in range(90):
        cx, cy, r = rs.rand() * N, rs.rand() * N, 3 + rs.rand() * 14
        d = np.sqrt(np.minimum(np.abs(xx - cx), N - np.abs(xx - cx)) ** 2 + np.minimum(np.abs(yy - cy), N - np.abs(yy - cy)) ** 2)
        g = np.clip(1 - d / r, 0, 1) ** 1.6
        em += g[..., None] * np.array([1.0, 0.42, 0.08]) * (0.5 + rs.rand() * 0.5)
    em = np.clip(em, 0, 1)
    Image.fromarray((col * 255).astype(np.uint8)).save(path.replace(".png", "_col.png"))
    Image.fromarray((em * 255).astype(np.uint8)).save(path.replace(".png", "_em.png"))
    return path.replace(".png", "_col.png"), path.replace(".png", "_em.png")
EMB_COL, EMB_EM = _ember_png(os.path.join(TEXD, "_wreck_ember.png"))
def mk_mats():
    m = bpy.data.materials.new("wk_char"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    t = _img(nt, EMB_COL, "UVMap"); nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    e = _img(nt, EMB_EM, "UVMap"); nt.links.new(e.outputs["Color"], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = 1.0
    b.inputs["Roughness"].default_value = 0.92; b.inputs["Metallic"].default_value = 0.2; m.use_backface_culling = False; mats["wk_char"] = m
    m = bpy.data.materials.new("wk_lamp"); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (1, 0.93, 0.75, 1); b.inputs["Emission Color"].default_value = (1.0, 0.85, 0.55, 1); b.inputs["Emission Strength"].default_value = 2.0
    b.inputs["Roughness"].default_value = 0.4; mats["wk_lamp"] = m
    m = bpy.data.materials.new("wk_water"); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0.05, 0.16, 0.17, 1); b.inputs["Alpha"].default_value = 0.6; b.inputs["Roughness"].default_value = 0.08
    try: m.surface_render_method = 'BLENDED'
    except Exception: pass
    try: m.blend_method = 'BLEND'
    except Exception: pass
    m.use_backface_culling = False; mats["wk_water"] = m
mk_mats()

def world_uv(ob, mname, scale=3.0):
    """wk_char 面：依法線主軸投影的世界座標 UV（餘燼貼圖平鋪 scale m）。"""
    me = ob.data; idx = [i for i, m_ in enumerate(me.materials) if m_ and m_.name == mname]
    if not idx: return
    uv = me.uv_layers["UVMap"].data
    for p in me.polygons:
        if p.material_index not in idx: continue
        n = p.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co + ob.location
            q = (co.y, co.z) if ax == 0 else (co.x, co.z) if ax == 1 else (co.x, co.y)
            uv[li].uv = (q[0] / scale, q[1] / scale)

# ---------------- 1 外形：合併（hull 靜態＋fine＋機砲／高角砲實例烘焙） ----------------
def world_copy(ob):
    mw = ob.matrix_world.copy(); d = ob.copy(); d.data = ob.data.copy(); bpy.context.collection.objects.link(d)
    d.parent = None
    if d.data.shape_keys: d.shape_key_clear()
    d.data.transform(mw); d.matrix_world = Matrix.Identity(4)
    for k in list(d.keys()): del d[k]
    return d
def join_list(obs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); obs[0].name = name; obs[0].data.name = name; return obs[0]
bpy.context.view_layer.update()
ext_parts = [world_copy(o) for o in statics] + [world_copy(nodes["fine"])]
HAPO_ = nodes.get("HA127o")
def place(proto, x, y, z, r):
    d = world_copy(proto); M = Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(r, 4, 'Z'); d.data.transform(M); return d
# v0.50：機砲、高角砲不再烘進殘骸（否則斷裂瞬間會跳回原方位），改由遊戲端用同一批實例擺在各段上（p3_play.js 的 wreckMounts）；WRECK_AA=1 可恢復舊法
if os.environ.get("WRECK_AA") != "1": mounts = {"aa": [], "ha": []}
for x, y, z, r, zn, ty in mounts["aa"]: ext_parts.append(place(AA_PROTO[ty], x, y, z, r))
for x, y, z, r, sd, ty in mounts["ha"]: ext_parts.append(place(HAPO_ if (ty == "o" and HAPO_) else HAP, x, y, z, r))
EXT = join_list(ext_parts, "ext_all")
log("ext joined tris", sum(len(p.vertices) - 2 for p in EXT.data.polygons))

# ---------------- 2 切割：鋸齒狀共用邊界（兩段互補）＋破口 ----------------
def jag(c, x, y):
    s = y + 0.9 * abs(x) + (37.0 if x < 0 else 0.0); t = s / c["lam"] + hsh(c["seed"], 9); k = math.floor(t); f = t - k
    amp = c["A"] * (0.45 + 0.55 * hsh(k, c["seed"]))
    return amp * (1 - 4 * abs(f - 0.5)) + 0.22 * c["A"] * math.sin(1.7 * s + c["seed"])
def zb(c, x, y): return c["z"] + c["sy"] * y + c["sx"] * x + jag(c, x, y)
def zb0(c, x, y): return c["z"] + c["sy"] * y + c["sx"] * x
def seg_of(x, y, z):
    i = 0
    for c in CUTS:
        if z > zb(c, x, y): i += 1
    return i
bm = bmesh.new(); bm.from_mesh(EXT.data)
def gz(v): return -v.co.y
for ci, c in enumerate(CUTS):
    samp = [zb0(c, x, y) for x in (-20, 0, 20) for y in (-10.5, 2, 16)]
    lo, hi = min(samp) - c["A"] * 1.25 - 0.3, max(samp) + c["A"] * 1.25 + 0.3
    step = 0.5 if c["A"] < 1.5 else 0.6
    cand = [f for f in bm.faces if min(gz(v) for v in f.verts) < hi and max(gz(v) for v in f.verts) > lo]
    zp = lo
    while zp <= hi:
        geom = list({v for f in cand for v in f.verts}) + list({e for f in cand for e in f.edges}) + cand
        res = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=B(0, 0, zp), plane_no=Vector((0, 1, 0)))
        cand = [g for g in res["geom"] if isinstance(g, bmesh.types.BMFace)]
        zp += step
    log("cut", c["name"], "planes", round(lo, 1), round(hi, 1))
# 破口範圍內加密（每 1.2 m 一刀），輪廓才不會是 2.4 m 的大台階
for br in WK["breaches"]:
    z0_, z1_ = br["z"]
    cand = [f for f in bm.faces if min(gz(v) for v in f.verts) < z1_ + 1 and max(gz(v) for v in f.verts) > z0_ - 1 and min(v.co.z for v in f.verts) < br["y"][1] + 1.5]
    zp = z0_ + 0.6
    while zp < z1_:
        res = bmesh.ops.bisect_plane(bm, geom=list({v for f in cand for v in f.verts}) + list({e for f in cand for e in f.edges}) + cand, plane_co=B(0, 0, zp), plane_no=Vector((0, 1, 0)))
        cand = [g for g in res["geom"] if isinstance(g, bmesh.types.BMFace)]
        zp += 1.2
bm.faces.ensure_lookup_table()
LAB = bm.faces.layers.int.new("wk_lab")
SI = {s: i for i, s in enumerate(SEGS)}
def is_shell(x, y, z, tol=0.4):
    if y < -10.1: return True
    yd = deckY(z)
    if y > yd + CAM + 0.2: return False
    if abs(x) > hb(z, min(max(y, -10.4), yd)) - tol: return True
    return y > yd - 0.05 and abs(y - deck_c(z, x)) < 0.15
def in_breach(br, x, y, z):
    j = 0.9 * math.sin(0.9 * z + 1.3 * y) + 0.6 * math.sin(2.3 * z - 0.7 * x)
    if not (br["z"][0] + j < z < br["z"][1] - (j if br["seg"] != "D" else -j)): return False
    if not (br["y"][0] < y < br["y"][1] + 0.8 * j): return False
    if not (br["x"][0] - 0.8 * j < x < br["x"][1] + 0.8 * j): return False
    return (not br["shell"]) or is_shell(x, y, z, 0.6)
BR_LAB = {}
for f in bm.faces:
    x, y, z = G(f.calc_center_median()); s = seg_of(x, y, z); lab = s * 10
    for bi, br in enumerate(WK["breaches"]):
        if SI[br["seg"]] == s and br["z"][0] - 2 < z < br["z"][1] + 2 and in_breach(br, x, y, z):
            lab = s * 10 + 1 + bi; BR_LAB[lab] = br; break
    f[LAB] = lab
# 鋸齒齒尖：段界頂點沿 z 吸到邊界函數（只移動 ≤0.32 m，兩段共用頂點 → 組合時無縫）
nsnap = 0
for v in bm.verts:
    labs = {f[LAB] // 10 for f in v.link_faces}
    if len(labs) < 2: continue
    x, y, z = G(v.co); a = min(labs)
    c = CUTS[a] if a < len(CUTS) else None
    if c is None: continue
    zt = zb(c, x, y)
    if abs(zt - z) < 0.32: v.co.y = -zt; nsnap += 1
log("labelled; snapped", nsnap)
# 主砲塔座下的甲板開孔（砲塔＋砲塔座拋出後露出砲塔座井；組合時被砲塔座圓柱蓋住）
for t in P["main"]:
    R = M_S["barbR"] - 0.12; kill = []
    for f in bm.faces:
        f.normal_update(); x, y, z = G(f.calc_center_median())
        if all((G(v.co)[0] ** 2 + (G(v.co)[2] - t["z"]) ** 2) < R * R for v in f.verts) and t["y"] - t.get("barbH", 2.6) - 2.5 < y < t["y"] + 0.5 and Gm(f.normal)[1] > 0.6: kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES'); log("deck hole", t["name"], len(kill))
bm.faces.ensure_lookup_table()

# 段界與破口邊界邊（給撕裂外翻鋼板、焦黑帶、鋼板厚度）
BEDGES = []   # (p1, p2, labA, labB, nA, nB, shell)
for e in bm.edges:
    if len(e.link_faces) != 2: continue
    fa, fb = e.link_faces
    if fa[LAB] == fb[LAB]: continue
    p1, p2 = Vector(G(e.verts[0].co)), Vector(G(e.verts[1].co))
    if (p2 - p1).length < 0.1: continue
    m_ = (p1 + p2) / 2
    BEDGES.append((p1, p2, fa[LAB], fb[LAB], Vector(Gm(fa.normal)), Vector(Gm(fb.normal)), is_shell(m_.x, m_.y, m_.z, 0.5)))
# 焦黑帶：段界兩環內的外殼面（往外偏 2 cm，wk_char，放在 tear 節點；組合狀態不顯示）
ring1 = {}
for e in bm.edges:
    if len(e.link_faces) == 2 and e.link_faces[0][LAB] != e.link_faces[1][LAB]:
        for v in e.verts:
            for f in v.link_faces: ring1.setdefault(f[LAB], set()).add(f)
CHAR_STRIP = {}
for lab, fs in ring1.items():
    s2 = set(fs)
    CHAR_STRIP[lab] = [[Vector(G(v.co)) + Vector(Gm(v.normal)) * 0.025 for v in f.verts] for f in s2 if f[LAB] == lab and len(f.verts) <= 8 and f.calc_area() < 5.0]

# 分割成各段網格
def split_by(pred, name):
    b2 = bm.copy(); L2 = b2.faces.layers.int["wk_lab"]
    bmesh.ops.delete(b2, geom=[f for f in b2.faces if not pred(f[L2])], context='FACES')
    me = EXT.data.copy(); me.name = name; b2.to_mesh(me); b2.free()
    if "wk_lab" in me.attributes: me.attributes.remove(me.attributes["wk_lab"])
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob
SEG_EXT, SEG_BR = {}, {}
for s in SEGS:
    i = SI[s]; SEG_EXT[s] = split_by(lambda L, i=i: L == i * 10, "wreck_%s_hull" % s)
for lab, br in BR_LAB.items():
    SEG_BR[lab] = split_by(lambda L, lab=lab: L == lab, "wreck_%s_%s" % (br["seg"], br["name"]))
bm.free()
log("split done")

# ---------------- 3 砲塔（可脫落；名稱同近景：T1…T3、S1、S2，網格合併為 <名>m） ----------------
TUR = {}
for t in P["main"] + P["sec"]:
    nm = t["name"]; piv = bpy.data.objects[nm]
    meshes = [o for o in piv.children_recursive if o.type == 'MESH']
    parts = [world_copy(o) for o in meshes]
    j = join_list(parts, nm + "m_w")
    TUR[nm] = (t, j)
    piv.name = "_old_" + nm
    for o in piv.children_recursive: o.name = "_old_" + o.name

# ---------------- 4 內部（艙室級） ----------------
INT = {s: MB() for s in SEGS}; TEAR = {s: MB() for s in SEGS}; TRUNK = {}
def hw(z, y, inset=0.08):
    yd = deckY(z); return max(0.0, hb(z, min(max(y, FK(z) + 0.01), yd)) - inset)
def ylow(z, x):
    """截面在 |x| 處的最低 y（艦底曲面）。"""
    for k in range(60):
        y = -10.4 + k * 0.25
        if hw(z, y, 0.1) >= abs(x): return y
    return 5.0
def bx(mb, x0, x1, y0, y1, z0, z1, col):
    if x1 - x0 < 1e-3 or y1 - y0 < 1e-3 or z1 - z0 < 1e-3: return
    box(mb, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), col)
def quad(mb, pts, col, two=False):
    vs = [mb.v(*p) for p in pts]; mb.f(vs, col)
    if two: mb.f([mb.v(*p) for p in pts[::-1]], col)
def tooth(i, s, a=1.4, b=0.4):   # 斷裂端的亂數縮進（撕裂）
    return -a * hsh(i * 3.1 + s, 17) + b * hsh(i * 7.3 + s, 5)

class Win:
    """一個內部窗口：段 s、z 範圍 [z0,z1]，斷口在 cut 側（'hi'＝z1 端、'lo'＝z0 端、'both'）。"""
    def __init__(s, seg, z0, z1, side, char=False):
        s.seg, s.z0, s.z1, s.side, s.char = seg, z0, z1, side, char; s.mb = INT[seg]
    def zend(s, i, x=0.0, y=0.0):
        """沿 z 的兩端（斷口端加撕裂縮進）。"""
        a, b = s.z0, s.z1
        if s.side in ("hi", "both"): b = b + tooth(i, s.z1)
        if s.side in ("lo", "both"): a = a - tooth(i, s.z0 + 1)
        return a, b

def deck_slab(w, y, t, col, xa=-99, xb=99, nx=10, under=None, zr=None):
    """甲板：沿 x 分 nx 條，每條依船體寬裁切，斷口端撕裂。"""
    z0, z1 = zr or (w.z0, w.z1); zm = (z0 + z1) / 2
    W_ = min(hw(z0, y), hw(z1, y), hw(zm, y)); xa = max(xa, -W_); xb = min(xb, W_)
    if xb - xa < 0.3: return
    for i in range(nx):
        x0 = xa + (xb - xa) * i / nx; x1 = xa + (xb - xa) * (i + 1) / nx
        a, b = w.zend(i + int(y * 7))
        a = max(a, z0) if w.side not in ("lo", "both") else a; b = min(b, z1) if w.side not in ("hi", "both") else b
        if zr: a, b = max(a, zr[0]), min(b, zr[1])
        bx(w.mb, x0, x1, y - t, y, a, b, col)
        if under: bx(w.mb, x0 + 0.05, x1 - 0.05, y - t - 0.3, y - t, a, b, under)   # 甲板樑（縱向）
def bulkhead(w, z, t, y0, y1, col, xa=-99, xb=99, door=None, nx=8):
    zc_ = z
    for i in range(nx):
        y0i = y0; xm = None
        W_ = hw(z, (y0 + y1) / 2)
        x0 = max(xa, -W_) + (min(xb, W_) - max(xa, -W_)) * i / nx; x1 = max(xa, -W_) + (min(xb, W_) - max(xa, -W_)) * (i + 1) / nx
        xm = max(abs(x0), abs(x1)) if x0 * x1 > 0 else 0.0
        y0i = max(y0, ylow(z, xm) + 0.05)
        ytop = min(y1, deck_c(z, xm) - 0.05)
        # 頂端依 x 收在該處船體寬內
        while ytop > y0i and hw(z, ytop) < max(abs(x0), abs(x1)): ytop -= 0.3
        bx(w.mb, x0, x1, y0i, ytop, zc_ - t / 2, zc_ + t / 2, col)
    if door:
        for dx, dy, nz in door: wdoor(w.mb, (dx, dy, z + nz * t / 2), (0, nz) if False else (0, nz), 1.6, 0.7)
def ribs(w, step=2.4, col="plate", y0=-10.4, y1=None):
    """肋骨：沿外板內面的 L 形框（每 step m），斷口外露處明顯。"""
    z = math.ceil(w.z0 / step) * step
    while z < w.z1:
        top = (y1 if y1 is not None else deckY(z)) - 0.1; ys = [y0 + (top - y0) * k / 9 for k in range(10)]
        for sg in (-1, 1):
            pts = [(sg * hw(z, y, 0.1), y) for y in ys if hw(z, y, 0.1) > 0.5]
            for (xa_, ya_), (xb_, yb_) in zip(pts, pts[1:]):
                c = ((xa_ + xb_) / 2 - sg * 0.12, (ya_ + yb_) / 2, z); L_ = math.hypot(xb_ - xa_, yb_ - ya_)
                ang = math.atan2(yb_ - ya_, xb_ - xa_)
                v = [w.mb.v(*p) for p in [(xa_, ya_, z - 0.06), (xb_, yb_, z - 0.06), (xb_ - sg * 0.25 * abs(math.sin(ang)) - sg * 0.02, yb_ + 0.0, z - 0.06), (xa_ - sg * 0.25, ya_, z - 0.06)]]
                v2 = [w.mb.v(*p) for p in [(xa_, ya_, z + 0.06), (xb_, yb_, z + 0.06), (xb_ - sg * 0.25 * abs(math.sin(ang)) - sg * 0.02, yb_, z + 0.06), (xa_ - sg * 0.25, ya_, z + 0.06)]]
                w.mb.f(v, col); w.mb.f(v2[::-1], col); w.mb.f((v[3], v[2], v2[2], v2[3]), col)
        z += step
def armor_side(w, vp=True):
    """舷側防禦：410 mm 外傾 20° 主帶、下部帶（防雷縱壁，往下漸薄）、內側縱壁 2 道、空所水平隔板、突出部。"""
    A_ = WK["armor"]; (xt, yt), (xbb, ybb), (xl, yl) = A_["beltTop"], A_["beltBot"], A_["lowerBot"]
    for i, sg in enumerate((-1, 1)):
        a, b = w.zend(40 + i)
        a, b = max(a, w.z0 - 0.6), b
        def slabq(p0, p1, t0, t1, col, zz=(a, b)):
            # 斷面四邊形沿 z 擠出（p＝(|x|, y) 外側點；往內 t）
            n = Vector((p1[1] - p0[1], -(p1[0] - p0[0]))).normalized()   # 往內法線（x 減少）
            if n.x > 0: n = -n
            q = [(p0[0], p0[1]), (p1[0], p1[1]), (p1[0] + n.x * t1, p1[1] + n.y * t1), (p0[0] + n.x * t0, p0[1] + n.y * t0)]
            r0 = [w.mb.v(sg * x_, y_, zz[0]) for x_, y_ in q]; r1 = [w.mb.v(sg * x_, y_, zz[1]) for x_, y_ in q]
            if sg < 0: r0, r1 = r0[::-1], r1[::-1]
            loft(w.mb, [r0, r1], col)
        zm = (a + b) / 2; sc = min(1.0, hw(zm, 0.0, 0.0) / 18.45)
        slabq((xt * sc - 0.05, yt), (xbb * sc - 0.05, ybb), 0.41, 0.41, "armor")
        slabq((xbb * sc - 0.05, ybb), (xl * sc, yl), 0.2, 0.075, "armor")
        h1 = A_["holding"] * sc; h2 = A_["holding2"] * sc
        for hx, th in ((h1, 0.05), (h2, 0.035)): bx(w.mb, sg * hx - th / 2, sg * hx + th / 2, -8.85, 3.1, a, b, "plate") if sg > 0 else bx(w.mb, sg * hx - th / 2, sg * hx + th / 2, -8.85, 3.1, a, b, "plate")
        for yy in (0.0, -4.5):   # 空所水平隔板（裝甲縱壁～外殼）
            x0_ = xt * sc + (xbb * sc - xt * sc) * (yt - yy) / (yt - ybb) if yy > ybb else xbb * sc + (xl * sc - xbb * sc) * (ybb - yy) / (ybb - yl)
            x1_ = hw(zm, yy, 0.06)
            if x1_ > x0_: bx(w.mb, min(sg * x0_, sg * x1_), max(sg * x0_, sg * x1_), yy - 0.03, yy, a, b, "plate")
        # 1944 改裝：內側縱壁上角 45° 斜板
        q0 = [w.mb.v(sg * h2, 2.0, z_) for z_ in (a, b)]; q1 = [w.mb.v(sg * (h2 - 1.1), 3.1, z_) for z_ in (a, b)]
        w.mb.f((q0[0], q0[1], q1[1], q1[0]) if sg > 0 else (q0[1], q0[0], q1[0], q1[1]), "plate")
def armor_deck(w):
    """中甲板＝主裝甲甲板：中線平段 +3.85（200 mm）、兩側斜段降到裝甲帶頂 +3.1（230 mm）。紅褐剖面。"""
    xt = WK["armor"]["beltTop"][0]
    deck_slab(w, 3.85, 0.2, "armor", -13.5, 13.5, 8, under="plate")
    for sg in (-1, 1):
        for i in range(3):
            a, b = w.zend(60 + i + (sg > 0) * 3); z0_, z1_ = a + (b - a) * 0, b
            zz = (w.z0 + (w.z1 - w.z0) * i / 3, w.z0 + (w.z1 - w.z0) * (i + 1) / 3)
            if w.side in ("hi", "both") and i == 2: zz = (zz[0], b)
            if w.side in ("lo", "both") and i == 0: zz = (a, zz[1])
            sc = min(1.0, hw((zz[0] + zz[1]) / 2, 3.0, 0.0) / 18.45)
            p = [(sg * 13.5, 3.85), (sg * xt * sc - sg * 0.3, 3.1), (sg * xt * sc - sg * 0.3, 3.1 - 0.23), (sg * 13.5, 3.85 - 0.23)]
            r0 = [w.mb.v(x_, y_, zz[0]) for x_, y_ in p]; r1 = [w.mb.v(x_, y_, zz[1]) for x_, y_ in p]
            if sg < 0: r0, r1 = r0[::-1], r1[::-1]
            loft(w.mb, [r0, r1], "armor")
def triple_bottom(w, mag=True, xa=-13.4, xb=13.4):
    for y_, t_ in ((-9.2, 0.03), (-7.65, 0.03)) + (((-5.9, 0.13),) if mag else ((-8.85, 0.04),)):
        deck_slab(w, y_, t_, "armor" if y_ == -5.9 else "plate", xa, xb, 6)
    x = -12.0
    while x <= 12.01:   # 底部縱桁
        a, b = w.zend(int(x * 3) + 90)
        bx(w.mb, x - 0.02, x + 0.02, -10.2, (-5.9 if mag else -8.85), max(a, w.z0), b, "plate"); x += 2.4
def utilities(w, y_ceil, xs=(-9.0, 9.0), lamps=3.0, col_lamp=True):
    """天花板管線：消防主管（紅）、蒸汽管（灰白保溫）、通風管（白）、電纜托架＋黑電纜；吊架；燈（wk_lamp）。"""
    a, b = w.zend(int(y_ceil * 13) + 7)
    for sx in xs:
        sg = 1 if sx > 0 else -1
        cyl(w.mb, (sx, y_ceil - 0.35, a), (sx, y_ceil - 0.35, b), 0.1, "fire", 6)
        cyl(w.mb, (sx - sg * 0.5, y_ceil - 0.3, a + 0.4), (sx - sg * 0.5, y_ceil - 0.3, b - 0.2), 0.09, "steam", 6)
        bx(w.mb, sx - sg * 1.6 - 0.3, sx - sg * 1.6 + 0.3, y_ceil - 0.5, y_ceil - 0.1, a + 0.8, b - 0.5, "duct")
        bx(w.mb, sx + sg * 0.6 - 0.15, sx + sg * 0.6 + 0.15, y_ceil - 0.28, y_ceil - 0.24, a, b, "tray")
        for k in range(4): cyl(w.mb, (sx + sg * 0.6 - 0.1 + k * 0.065, y_ceil - 0.21, a), (sx + sg * 0.6 - 0.1 + k * 0.065, y_ceil - 0.21, b), 0.03, "cable", 4, False)
        z = a + 1.0
        while z < b - 0.3:
            bx(w.mb, sx - 0.03, sx + 0.03, y_ceil - 0.45, y_ceil, z - 0.03, z + 0.03, "dark"); z += 2.5
    z = a + 1.5
    while z < b and col_lamp:
        for sx in xs:
            bx(w.mb, sx * 0.55 - 0.12, sx * 0.55 + 0.12, y_ceil - 0.2, y_ceil - 0.04, z - 0.12, z + 0.12, "wk_lamp")
            bx(w.mb, sx * 0.55 - 0.15, sx * 0.55 + 0.15, y_ceil - 0.25, y_ceil - 0.2, z - 0.15, z + 0.15, "dark")
        z += lamps
def bunks(w, z0, z1, yf, yc, xa, xb, crew_n=2, seed=0):
    """兵員寢台：3 段鐵床（2.0×0.7 m、段距 0.6）沿 z 縱向，背對背成列，列距 1.2 m；捆起的吊床掛天花板。"""
    rs = random.Random(seed); x = xa + 0.2
    while x + 1.4 < xb:
        z = z0 + 0.3
        while z + 2.0 < z1:
            for dx in (0.0, 0.72):
                x0_ = x + dx
                for k in range(3):
                    yk = yf + 0.35 + k * 0.6
                    bx(w.mb, x0_ + 0.03, x0_ + 0.67, yk, yk + 0.16, z + 0.03, z + 1.97, "matt" if rs.random() < 0.6 else "blanket")
                for zz in (z, z + 1.96): bx(w.mb, x0_, x0_ + 0.7, yf, yf + 1.9, zz, zz + 0.04, "bunk")   # 鐵床端框
            z += 2.3
        cyl(w.mb, (x + 1.8, yc - 0.25, z0 + 0.5), (x + 1.8, yc - 0.25, z0 + 2.1), 0.13, "hamm", 6)   # 吊床捆（1945 超員）
        x += 1.44 + 1.2
    for i in range(crew_n):
        crew(w.mb, (xa + 1.0 + rs.random() * (xb - xa - 2), yf, z0 + 1 + rs.random() * (z1 - z0 - 2)), rs.random() * 6.3, rs.choice((0, 0, 1)))
def mess(w, z0, z1, yf, xa, xb):
    z = z0 + 0.6
    while z + 1 < z1:
        bx(w.mb, xa, xb, yf + 0.72, yf + 0.77, z, z + 0.8, "table")
        for zz in (z - 0.35, z + 0.95): bx(w.mb, xa, xb, yf + 0.42, yf + 0.46, zz, zz + 0.3, "wood")
        for xx in (xa + 0.2, xb - 0.2): bx(w.mb, xx - 0.03, xx + 0.03, yf, yf + 0.72, z + 0.37, z + 0.43, "dark")
        z += 2.2
def lockers(w, z0, z1, yf, x, sg):
    z = z0
    while z + 0.5 < z1: bx(w.mb, x - (0.45 if sg > 0 else 0), x + (0 if sg > 0 else 0.45), yf, yf + 1.7, z, z + 0.48, "locker"); z += 0.5
def cabins(w, z0, z1, yf, yc, xa, xb, seed=1):
    """士官寢室：2.5×3 m 隔間（床＋桌＋衣櫃），中央通道。"""
    rs = random.Random(seed)
    for sg in (-1, 1):
        x0 = 1.2 * sg; x1 = (xb if sg > 0 else xa)
        z = z0
        while z + 2.5 < z1:
            bx(w.mb, min(x0, x1), max(x0, x1), yf, yc - 0.05, z, z + 0.05, "paintW")                 # 隔壁
            xi = x0 + sg * 0.1
            bx(w.mb, min(xi, xi + sg * 2.0), max(xi, xi + sg * 2.0), yf + 0.35, yf + 0.55, z + 0.15, z + 0.95, "wood")   # 床
            bx(w.mb, min(xi, xi + sg * 2.0), max(xi, xi + sg * 2.0), yf + 0.55, yf + 0.68, z + 0.18, z + 0.92, "matt")
            bx(w.mb, min(xi + sg * 2.2, xi + sg * 3.0), max(xi + sg * 2.2, xi + sg * 3.0), yf, yf + 0.75, z + 1.6, z + 2.4, "wood")   # 桌
            bx(w.mb, min(xi + sg * 0.1, xi + sg * 0.7), max(xi + sg * 0.1, xi + sg * 0.7), yf, yf + 1.9, z + 1.7, z + 2.4, "wood")   # 衣櫃
            if rs.random() < 0.3: crew(w.mb, (xi + sg * 1.5, yf, z + 1.3), rs.random() * 6.3, 0)
            z += 2.5
        bx(w.mb, x0 - 0.03, x0 + 0.03, yf, yc - 0.05, z0, z1, "paintW")   # 通道壁
def radio(w, z0, z1, yf, xa, xb):
    z = z0 + 0.3
    while z + 1 < z1:
        for sg in (-1, 1):
            x = (xb - 0.6) if sg > 0 else (xa + 0.6)
            bx(w.mb, x - 0.3, x + 0.3, yf, yf + 1.8, z, z + 0.9, "console")
            for k in range(3): bx(w.mb, x - sg * 0.31 - 0.01, x - sg * 0.31 + 0.01, yf + 0.8 + k * 0.3, yf + 0.95 + k * 0.3, z + 0.2, z + 0.7, "dial")
            crew(w.mb, (x - sg * 0.9, yf, z + 0.45), -sg * math.pi / 2, 1)
        z += 1.4
def corridor_walls(w, yf, yc, xs=(9.0, 11.6)):
    a, b = w.zend(int(yf * 11) + 3)
    for sg in (-1, 1):
        for x in xs: bx(w.mb, sg * x - 0.025, sg * x + 0.025, yf, yc - 0.05, a, b, "paintW")
        bx(w.mb, sg * xs[0], sg * xs[1], yf, yf + 0.02, a, b, "linol") if sg > 0 else bx(w.mb, sg * xs[1], sg * xs[0], yf, yf + 0.02, a, b, "linol")
def hatch_ladder(w, x, z, y0, y1):
    bx(w.mb, x - 0.45, x + 0.45, y1 - 0.02, y1 + 0.15, z - 0.55, z - 0.45, "steel2"); bx(w.mb, x - 0.45, x + 0.45, y1 - 0.02, y1 + 0.15, z + 0.45, z + 0.55, "steel2")
    vladder(w.mb, (x, y0, z + 0.4), (x, y1 + 0.1, z + 0.4), (0, 0, -1))

def shells_ring(mb, cx, cz, r0, r1, y0, zlim, nring=4, keep=None):
    """46 cm 砲彈（長 1.95、Ø0.46）直立排在環形架上（S2 副長證詞）。"""
    n = 0
    for k in range(nring):
        r = r0 + (r1 - r0) * k / max(1, nring - 1); m = int(2 * math.pi * r / 0.56)
        for i in range(m):
            a = 2 * math.pi * (i + 0.5 * k) / m; x, z = cx + r * math.cos(a), cz + r * math.sin(a)
            if not (zlim[0] < z < zlim[1]) or abs(x) > 12.6: continue
            if keep and not keep(x, z): continue
            revolve(mb, [(0, 0.22), (1.3, 0.23), (1.95, 0.02)], (x, y0, z), (0, 1, 0), "shell", 5, False)
            n += 1
        for yy in (y0 + 1.0,):   # 環形架
            for i in range(0, m, 3):
                a0, a1 = 2 * math.pi * i / m, 2 * math.pi * (i + 3) / m
                p0 = (cx + (r + 0.28) * math.cos(a0), yy, cz + (r + 0.28) * math.sin(a0)); p1 = (cx + (r + 0.28) * math.cos(a1), yy, cz + (r + 0.28) * math.sin(a1))
                if zlim[0] < p0[2] < zlim[1] and zlim[0] < p1[2] < zlim[1] and abs(p0[0]) < 12.6: cyl(mb, p0, p1, 0.03, "dark", 4, False)
    return n
def charges(mb, z0, z1, y0, y1, xa, xb, front, sgn):
    """裝藥罐 Ø0.5×0.9 鋁罐橫放在架上：靠斷口兩排做出罐，後面是架上整排的罐（簡化箱）。"""
    yy = y0 + 0.15
    while yy + 0.55 < y1:
        bx(mb, xa, xb, yy - 0.05, yy, z0, z1, "dark")   # 架板
        for row in range(1):
            z = front - sgn * (0.3 + row * 0.56)
            if not (z0 < z < z1): continue
            x = xa + 0.1
            while x + 0.9 < xb:
                cyl(mb, (x, yy + 0.25, z), (x + 0.88, yy + 0.25, z), 0.24, "can", 5); x += 0.95
        zb_ = (z0, front - sgn * 1.2) if sgn > 0 else (front - sgn * 1.2, z1)
        if zb_[1] - zb_[0] > 0.3: bx(mb, xa + 0.1, xb - 0.1, yy, yy + 0.5, zb_[0], zb_[1], "can")
        yy += 0.62

def magazine(w, mag, tur_z, front, sgn):
    """主砲彈藥庫（§2.4）：砲塔座（甲板→中甲板，490–380 mm）、砲彈庫（+3.65→−0.6，直立砲彈環形排架）、
    上部火藥庫（−0.6→−3.0）、下部火藥庫（−3.0→−5.9）、給藥室、電纜井、三重底。"""
    mb = w.mb; z0, z1 = max(w.z0, mag["z"][0]), min(w.z1, mag["z"][1])
    R = M_S["barbR"]
    # 砲塔座（固定）：甲板下到中甲板的裝甲環（內外兩面）
    ytop = deck_c(tur_z) - 0.1; n = 36
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        for rr, inside in ((R, False), (R - 0.49, True)):
            p = [(rr * math.cos(a0), 3.85, tur_z + rr * math.sin(a0)), (rr * math.cos(a1), 3.85, tur_z + rr * math.sin(a1)), (rr * math.cos(a1), ytop, tur_z + rr * math.sin(a1)), (rr * math.cos(a0), ytop, tur_z + rr * math.sin(a0))]
            zc_ = tur_z + rr * math.sin((a0 + a1) / 2)
            if not (w.z0 - 1.5 < zc_ < w.z1 + 1.5): continue
            quad(mb, p if inside else p[::-1], "armor")
    # 給藥室／砲彈庫隔壁、電纜井
    for sg in (-1, 1):
        bx(mb, sg * 11.0 - 0.03, sg * 11.0 + 0.03, -0.6, 3.65, z0, z1, "inner")
        for k in range(6): cyl(mb, (sg * 12.2 + k * 0.09 * sg, 0.6 - (k % 3) * 0.12, z0), (sg * 12.2 + k * 0.09 * sg, 0.6 - (k % 3) * 0.12, z1), 0.045, "cable", 4, False)
    deck_slab(w, -0.6, 0.05, "plate", -13.0, 13.0, 6, zr=(z0, z1)); deck_slab(w, -3.0, 0.05, "plate", -13.0, 13.0, 6, zr=(z0, z1))
    keep = (lambda x, z: (z - front) * sgn > -7.5)
    ns = shells_ring(mb, 0.0, tur_z, 6.3, 8.7, -0.55, (z0, z1), 3, keep)
    for (ya, yb) in ((-3.0, -0.6), (-5.9, -3.0)):
        for sg in (-1, 1):
            xa, xb = (1.0, 10.8) if sg > 0 else (-10.8, -1.0)
            zz = (max(z0, front - 6), front) if sgn > 0 else (front, min(z1, front + 6))
            if zz[1] > zz[0]: charges(mb, zz[0], zz[1], ya, yb, xa, xb, front, sgn)
        wdoor(mb, (0, ya, front - sgn * 6.3), (0, sgn), 1.5, 0.7)
    triple_bottom(w, True)
    return ns
def trunk(tn):
    """旋轉筒（砲塔轉盤以下，Ø約 11 m，到下部火藥庫的給藥室 y −5.5）＋揚彈筒 3 組＋防焰門：掛在砲塔節點下（連砲塔座一起拋出）。"""
    t, _ = TUR[tn]; mb = MB(); y0 = -5.5; ytop = t["y"] - t.get("barbH", 2.6); r = 5.5
    cyl(mb, (0, y0, t["z"]), (0, ytop, t["z"]), r, "steel2", 28)
    for k in range(3):
        a = (k - 1) * 0.55; x, z = r * math.sin(a), t["z"] - r * math.cos(a)
        bx(mb, x - 0.45, x + 0.45, y0, ytop - 0.2, z - 0.35, z + 0.15, "plate")             # 揚彈筒外殼
        for yy in (-4.2, -1.5): bx(mb, x - 0.4, x + 0.4, yy, yy + 1.3, z - 0.42, z - 0.35, "dark")   # 防焰門
    for yy in (-0.55, -4.8):   # 砲彈旋轉環／給藥環
        cyl(mb, (0, yy, t["z"]), (0, yy + 0.25, t["z"]), r + 0.7, "steel", 28)
    n = 0
    for i in range(18):   # 旋轉環上待揚的砲彈
        a = 2 * math.pi * i / 18; revolve(mb, [(0, 0.2), (1.25, 0.23), (1.55, 0.2), (1.85, 0.08), (1.95, 0.01)], (math.cos(a) * (r + 0.35), -0.3, t["z"] + math.sin(a) * (r + 0.35)), (0, 1, 0), "shell", 6)
    for k in range(12): cyl(mb, (math.cos(k * 0.52) * r * 0.98, y0, t["z"] + math.sin(k * 0.52) * r * 0.98), (math.cos(k * 0.52) * r * 0.98, ytop, t["z"] + math.sin(k * 0.52) * r * 0.98), 0.06, "dark", 4, False)
    TRUNK[tn] = finish(mb, tn + "trunk", static=False)

def boiler_room(w, z0, z1, x0, x1):
    """缶室（§3：每座獨立水密缶室 9.5×7.1 m，床 −8.85、頂 +1.2）：艦本式ロ號缶（箱體＋汽包＋水包）、燃燒器板、操縱台、格柵、梯、煙路。"""
    mb = w.mb; xc = (x0 + x1) / 2; sg = 1 if xc > 0 else -1
    zc = (z0 + z1) / 2 + 0.4
    bx(mb, xc - 2.7, xc + 2.7, -8.85, -2.2, zc - 2.6, zc + 2.2, "boiler")                       # 缶體（耐火磚外殼）
    bx(mb, xc - 2.75, xc + 2.75, -8.85, -8.0, zc - 2.65, zc + 2.25, "brick")
    cyl(mb, (xc, -1.4, zc - 2.9), (xc, -1.4, zc + 2.5), 0.75, "steel", 12)                    # 汽包
    for dx in (-1.9, 1.9): cyl(mb, (xc + dx, -8.1, zc - 2.7), (xc + dx, -8.1, zc + 2.3), 0.45, "steel", 10)   # 水包
    for dx in (-1.5, -0.5, 0.5, 1.5): cyl(mb, (xc + dx, -7.9, zc - 2.5), (xc + dx * 0.4, -1.9, zc - 2.5), 0.08, "steel2", 4, False)   # 下降管
    fz = zc - 2.6 if w.side == "lo" else zc + 2.2; fs = -1 if w.side == "lo" else 1   # 燃燒器板朝斷口
    bx(mb, xc - 2.5, xc + 2.5, -7.6, -3.4, fz + fs * 0.0, fz + fs * 0.12, "dark") if fs > 0 else bx(mb, xc - 2.5, xc + 2.5, -7.6, -3.4, fz - 0.12, fz, "dark")
    for i in range(4):
        for j in range(2):
            revolve(mb, [(0, 0.25), (0.15, 0.25), (0.15, 0.12), (0.45, 0.1)], (xc - 1.65 + i * 1.1, -6.6 + j * 1.6, fz + fs * 0.12), (0, 0, fs), "brass", 8)
    bx(mb, xc - 2.9, xc + 2.9, -4.2, -4.12, fz + fs * 0.2, fz + fs * 1.8, "grate") if fs > 0 else bx(mb, xc - 2.9, xc + 2.9, -4.2, -4.12, fz - 1.8, fz - 0.2, "grate")   # 操作格柵
    cz = fz + fs * 2.2
    bx(mb, x0 + 0.3 if sg > 0 else x1 - 1.3, x0 + 1.3 if sg > 0 else x1 - 0.3, -8.85, -7.2, cz - 0.4, cz + 0.4, "console")   # 操縱台
    for k in range(3): cyl(mb, ((x0 + 0.8) if sg > 0 else (x1 - 0.8), -7.4 + 0.02, cz - 0.3 + k * 0.3), ((x0 + 0.8) if sg > 0 else (x1 - 0.8), -7.1, cz - 0.3 + k * 0.3), 0.09, "dial", 8)
    crew(mb, (xc + sg * 1.0, -8.85, cz), 0.0 if fs > 0 else math.pi, 0); crew(mb, (xc - sg * 1.6, -4.12, fz + fs * 1.0), 0.0 if fs > 0 else math.pi, 1)
    vladder(mb, (x1 - 0.4 if sg > 0 else x0 + 0.4, -8.85, zc), (x1 - 0.4 if sg > 0 else x0 + 0.4, 1.2, zc), (-sg, 0, 0))
    cyl(mb, (xc, -2.2, zc - 0.3), (xc * 0.6, 1.1, zc + 0.5), 1.3, "steel2", 10)                 # 往上的煙路
    cyl(mb, (x0 + 0.5, 0.6, z0), (x0 + 0.5, 0.6, z1), 0.18, "steam", 6)                        # 主蒸汽管
    for k in range(2): cyl(mb, (xc - 1 + k * 2, 0.9, z0), (xc - 1 + k * 2, 0.9, z1), 0.07, "oil", 4, False)   # 重油管
    bx(mb, xc - 0.15, xc + 0.15, 0.9, 1.05, zc - 0.15, zc + 0.15, "wk_lamp")
def boiler_rooms(w, row):
    mb = w.mb; z0, z1 = row
    for sg in (-1, 1):
        cols = WK["boilers"]["cols"]
        for c0, c1 in zip(cols, cols[1:]):
            x0, x1 = (c0, c1) if sg > 0 else (-c1, -c0)
            boiler_room(w, max(z0, w.z0 - 0.5), min(z1, w.z1), x0 + 0.05, x1 - 0.05)
        for x in cols[:-1]:   # 縱壁
            a, b = w.zend(int(x * 5) + 31 + sg)
            bx(mb, sg * x - 0.03, sg * x + 0.03, -8.85, 1.2, max(a, z0), min(b, z1) if w.side != "hi" else b, "inner")
    deck_slab(w, -8.85, 0.04, "grate", -13.4, 13.4, 6, zr=(z0, z1))
def turbine_room(w, z0, z1, x0, x1, inner):
    mb = w.mb; xc = (x0 + x1) / 2; yA = -5.6 if inner else -5.2
    cyl(mb, (xc, yA, z0 + 1.0), (xc, yA, z0 + 4.2), 1.25, "turb", 14)            # 高壓渦輪
    cyl(mb, (xc, yA + 0.3, z0 + 4.8), (xc, yA + 0.3, z0 + 9.8), 2.1, "turb", 16)  # 低壓渦輪
    bx(mb, xc - 2.6, xc + 2.6, -8.85, yA - 2.2, z0 + 4.4, z0 + 10.2, "gear")      # 主冷凝器
    bx(mb, xc - 2.4, xc + 2.4, -8.85, yA - 0.9, z1 - 3.4, z1 - 0.3, "gear")       # 減速齒輪箱（大齒輪罩）
    cyl(mb, (xc - 2.0, yA - 0.9, z1 - 1.85), (xc + 2.0, yA - 0.9, z1 - 1.85), 1.5, "gear", 14)
    cyl(mb, (xc, yA - 1.0, z1 - 0.3), (xc, yA - 1.0, z1 + 0.5), 0.5, "steel", 12)  # 軸起點
    bx(mb, xc - 0.8, xc + 0.8, -8.85, yA - 1.5, z1 - 0.1, z1 + 0.6, "dark")         # 軸承座
    cyl(mb, (xc + 1.6, -0.4, z0 + 0.5), (xc + 0.8, yA + 1.2, z0 + 2.6), 0.35, "steam", 8)   # 主蒸汽管
    cyl(mb, (xc - 1.6, -1.0, z0 + 2.0), (xc - 1.6, -1.0, z1 - 1.0), 0.22, "steam", 8)
    bx(mb, x0 + 0.2, x1 - 0.2, -3.9, -3.82, z0 + 0.5, z1 - 0.5, "grate")             # 上部操作層格柵
    bx(mb, xc - 0.4, xc + 0.4, -8.85, -7.0, z0 + 0.4, z0 + 1.2, "console")
    crew(mb, (xc + 1.2, -3.82, z0 + 3.0), math.pi / 2, 0); crew(mb, (xc - 1.4, -8.85, z1 - 4.5), 0.0, 1)
    vladder(mb, (x0 + 0.4, -8.85, z0 + 0.6), (x0 + 0.4, 1.2, z0 + 0.6), (0, 0, 1))
    bx(mb, xc - 0.15, xc + 0.15, 0.95, 1.1, (z0 + z1) / 2 - 0.15, (z0 + z1) / 2 + 0.15, "wk_lamp")
    for yy in (-3.0,):   # 1944 機關區上方 H 型重樑（S2）
        bx(mb, x0, x1, yy - 0.4, yy, z1 - 1.2, z1 - 0.8, "plate")
def upper_rooms(w, kind, xin=13.0):
    """中甲板以上的層（中→上甲板、上→最上甲板）：依 kind 放房間。"""
    zm = (w.z0 + w.z1) / 2; levels = [3.85]
    if deckY(zm) >= WK["decks"]["upperMinDeck"]: levels.append(6.35)
    tops = levels[1:] + [deckY(zm) - 0.05]
    for li, (yf, yc) in enumerate(zip(levels, tops)):
        if li > 0: deck_slab(w, yf, 0.03, "plate", nx=8, under="plate")
        W_ = min(hw(w.z0, yf + 0.5), hw(w.z1, yf + 0.5)) - 0.4
        utilities(w, yc, xs=(-min(W_ - 1.5, 9.0), min(W_ - 1.5, 9.0)))
        z0, z1 = (w.z0, w.z1)
        zz = (z1 - 8.0, z1) if w.side == "hi" else (z0, z0 + 8.0) if w.side == "lo" else (z0, z1)
        zz = (max(zz[0], z0), min(zz[1], z1))
        k = kind[li] if isinstance(kind, (list, tuple)) else kind
        if k == "crew":
            bunks(w, zz[0], zz[1], yf, yc, -W_, -1.6, 2, int(zm + li)); bunks(w, zz[0], zz[1], yf, yc, 1.6, W_, 2, int(zm + li + 9))
            lockers(w, zz[0], zz[1], yf, W_, 1); lockers(w, zz[0], zz[1], yf, -W_, -1)
        elif k == "mess":
            mess(w, zz[0], zz[1], yf, -W_ + 0.6, -1.4); mess(w, zz[0], zz[1], yf, 1.4, W_ - 0.6)
            bunks(w, zz[0], zz[0] + 4.8, yf, yc, -W_, -W_ + 3.0, 1, int(zm)); lockers(w, zz[0], zz[1], yf, W_, 1)
        elif k == "officer": cabins(w, zz[0], zz[1], yf, yc, -W_, W_, int(zm))
        elif k == "radio":
            radio(w, zz[0], zz[1], yf, -W_ * 0.6, W_ * 0.6)
        floor = "linol" if k in ("officer", "radio") else "floor"
        deck_slab(w, yf + 0.02, 0.02, floor, -W_, W_, 4, zr=zz)
        hatch_ladder(w, 2.0, (zz[0] + zz[1]) / 2, yf, yc)
    return levels
def closure(w, z, y0=-10.4, y1=None, col="inner"):
    """窗口內端的封閉隔壁（其餘內部不建模：從斷口往內看到一道完整的水密隔壁）。"""
    yt = deckY(z) + 0.3 if y1 is None else y1
    bulkhead(w, z, 0.04, y0, yt, col, nx=10)
    wdoor(w.mb, (5.0, 3.85, z + (0.03 if w.side == "lo" else -0.03) * -1), (0, -1 if w.side == "hi" else 1), 1.6, 0.7)
    wdoor(w.mb, (-9.6, 6.35 if deckY(z) >= 8.3 else 3.85, z), (0, -1 if w.side == "hi" else 1), 1.6, 0.7)
def common(w, mag=False, mach=False):
    armor_deck(w) if WK["armor"]["vp"][0] - 1 < (w.z0 + w.z1) / 2 < WK["armor"]["vp"][1] + 1 else deck_slab(w, 3.85, 0.05, "plate", nx=8)
    if WK["armor"]["vp"][0] - 1 < (w.z0 + w.z1) / 2 < WK["armor"]["vp"][1] + 1: armor_side(w)
    ribs(w)
    deck_slab(w, 1.2, 0.03, "plate", -13.0, 13.0, 6) if not mach else None
    deck_slab(w, -0.7, 0.03, "plate", -13.0, 13.0, 6) if not (mach or mag) else None
    corridor_walls(w, 1.2 if not mach else 1.25, 3.65)
    utilities(w, 3.65, xs=(-10.3, 10.3), lamps=3.0)

# ---- 各段內部 ----
log("interior")
SEGK = 1.0   # 內部零件不加密圓柱分段（近景 1.75 倍會讓砲彈、管線面數翻倍）
NS = 0
# A：1 番砲塔彈藥庫後半（砲彈庫、上下火藥庫、三重底）、W4 裝甲橫隔壁、士官室與士官寢室、右舷破口
w = Win("A", -60.0, -41.5, "hi"); common(w, mag=True)
NS += magazine(w, WK["mags"][0], -49.8, -41.5, 1)
bulkhead(w, -58.0, 0.34, -9.2, 3.85, "armor", -13.4, 13.4); closure(w, -60.0)
upper_rooms(w, "officer")
crew(w.mb, (-6, 3.85, -45), 0.5, 0)
# B1–B3：前部彈藥庫粉碎段（2 番砲彈庫／火藥庫、前部副砲庫、無線電室；全部焦黑）
for s, (z0, z1) in (("B1", (-41.5, -31.0)), ("B2", (-31.0, -21.0)), ("B3", (-21.0, -11.0))):
    w = Win(s, z0, z1, "both", char=True); common(w, mag=True)
    if s != "B3": NS += magazine(w, WK["mags"][1], -27.2, z1 if s == "B1" else z0, 1 if s == "B1" else -1)
    else:
        mb = w.mb   # 前部副砲（S1）彈藥庫：小砲彈庫＋副砲裝藥
        for sg in (-1, 1): charges(mb, -15.0, -11.6, -3.0, -0.6, sg * 1.0 if sg > 0 else -9.0, 9.0 if sg > 0 else -1.0, -11.6, 1)
        shells_ring(mb, 0, -12.7, 2.4, 3.4, -0.55, (-16.5, -11.2), 2)
        triple_bottom(w, True)
        cyl(mb, (0, -0.6, -16.5), (0, deck_c(-16.5), -16.5), 1.0, "armor", 14)   # 司令塔交通筒（Ø約 2 m、300 mm）
    if s == "B1": bulkhead(w, -38.0, 0.04, -9.2, 3.85, "inner", -13.4, 13.4)
    if s == "B3": bulkhead(w, -11.4, 0.05, -9.2, 3.85, "inner", -13.4, 13.4)
    upper_rooms(w, ["crew", "radio"] if s == "B3" else ["crew", "mess"])
# C 前緣：第 1 排缶室 4 間並排、煙路 380 mm 蜂巢裝甲、無線電室後段、司令塔交通筒
w = Win("C", -11.0, 1.5, "lo"); common(w, mach=True)
boiler_rooms(w, WK["boilers"]["rows"][0])
bulkhead(w, -1.8, 0.04, -8.85, 1.2, "inner", -13.4, 13.4, nx=8)
for i in range(14):   # 煙路上方蜂巢裝甲（380 mm）
    x = -6.5 + i; bx(w.mb, x - 0.07, x + 0.07, 3.47, 3.85, -9.5, 0.5, "armor")
for i in range(10):
    z = -9.5 + i * 1.1; bx(w.mb, -6.5, 6.5, 3.47, 3.85, z - 0.07, z + 0.07, "armor")
cyl(w.mb, (0, -0.6, -3.0), (0, deck_c(-3.0), -3.0), 1.0, "armor", 14)
closure(w, 1.5); upper_rooms(w, ["radio", "officer"])
triple_bottom(w, False)
# C 後緣（鉸鏈）：內外側機械室後段（高低壓渦輪、減速齒輪、主冷凝器、軸起點）、兵員區；底部破口
w = Win("C", 33.0, 46.0, "hi"); common(w, mach=True)
for sg in (-1, 1):
    for (c0, c1), inner in (((0.05, 7.05), True), ((7.15, 13.3), False)):
        x0, x1 = (c0, c1) if sg > 0 else (-c1, -c0); turbine_room(w, 34.5, 46.0, x0, x1, inner)
    a, b = w.zend(77 + sg); bx(w.mb, sg * 7.1 - 0.03, sg * 7.1 + 0.03, -8.85, 1.2, 33.0, b, "inner")
a, b = w.zend(80); bx(w.mb, -0.03, 0.03, -8.85, 1.2, 33.0, b, "inner")
deck_slab(w, -8.85, 0.04, "grate", -13.4, 13.4, 6); triple_bottom(w, False)
closure(w, 33.0); upper_rooms(w, ["crew", "mess"])
# D 前緣：W11（機械室後壁＝3 番彈藥庫前壁）、3 番砲彈庫／火藥庫、軸隧、後部副砲庫、兵員區
w = Win("D", 46.0, 62.0, "lo"); common(w, mag=True)
NS += magazine(w, WK["mags"][2], 63.0, 46.0, -1)
bulkhead(w, 47.4, 0.05, -9.2, -6.8, "inner", -13.4, 13.4)   # W11 被斷裂撕掉：只剩下緣（露出 3 番彈藥庫）
for sg in (-1, 1): bx(w.mb, sg * 13.4 - 1.2, sg * 13.4 + 1.2, -6.8, 3.6, 47.38, 47.43, "inner") if False else bx(w.mb, min(sg * 12.2, sg * 13.4), max(sg * 12.2, sg * 13.4), -6.8, 3.6, 47.38, 47.43, "inner")
for x_, y0_, y1_, zend_ in WK["shafts"]:
    for sg in (-1, 1):
        cyl(w.mb, (sg * x_, y0_, 46.0), (sg * x_, y0_ - (y0_ - y1_) * 16 / (zend_ - 46), 62.0), 0.36, "steel", 10)   # 軸
        bx(w.mb, sg * x_ - 1.1, sg * x_ + 1.1, y0_ - 1.2, y0_ + 1.3, 46.5, 62.0, "inner") if False else None
        for k in range(2):   # 軸隧壁
            xs_ = sg * x_ + (k * 2 - 1) * 1.1
            bx(w.mb, xs_ - 0.025, xs_ + 0.025, y0_ - 1.2, y0_ + 1.3, 47.4, 62.0, "inner")
        bx(w.mb, sg * x_ - 1.1, sg * x_ + 1.1, y0_ + 1.27, y0_ + 1.32, 47.4, 62.0, "inner")
        bx(w.mb, sg * x_ - 0.12, sg * x_ + 0.12, y0_ - 1.1, y0_ - 0.4, 48 + (sg > 0) * 3.0, 49 + (sg > 0) * 3.0, "dark")   # 軸承
closure(w, 62.0); upper_rooms(w, ["crew", "crew"])
for tn in ("T1", "T2", "T3"): trunk(tn)
log("interior done shells", NS)

# ---------------- 5 撕裂外翻鋼板、彎折肋骨、焦黑帶、外板厚度（tear 節點；組合狀態隱藏） ----------------
seg_lab = lambda L: SEGS[L // 10]
for i, (p1, p2, la, lb, na, nb, shell) in enumerate(BEDGES):
    if not shell: continue
    for (L, n_, Lo) in ((la, na, lb), (lb, nb, la)):
        s = seg_lab(L); mb = TEAR[s]
        if hsh(i, L) > 0.45: continue
        if L % 10: continue   # 破口板（brXxx）本身不加
        if Lo // 10 == L // 10:   # 破口邊：外翻（往破口中心、往外）
            br = BR_LAB.get(Lo); cz = sum(br["z"]) / 2; d = Vector((0, 0, 1 if cz > (p1.z + p2.z) / 2 else -1))
        else: d = Vector((0, 0, 1 if Lo // 10 > L // 10 else -1))
        n_ = n_.normalized(); Lp = 0.25 + 0.95 * hsh(i, 3.3)
        m1 = p1 + d * Lp * 0.5 + n_ * Lp * 0.18; m2 = p2 + d * Lp * 0.45 + n_ * Lp * 0.2
        tip = (p1 + p2) / 2 + d * Lp + n_ * Lp * (0.35 + 0.5 * hsh(i, 7))
        for pts in ((p1, p2, m2, m1), (m1, m2, tip)):
            vs = [mb.v(*p) for p in pts]; mb.f(vs, "wk_char"); mb.f([mb.v(*p) for p in pts[::-1]], "wk_char")
        if hsh(i, 11) < 0.12 and Lo // 10 != L // 10:   # 彎折肋骨
            q0 = (p1 + p2) / 2 - n_ * 0.15; q1 = q0 + d * (0.8 + hsh(i, 13)) - n_ * 0.2; q2 = q1 + d * 0.6 + n_ * (0.5 + hsh(i, 17))
            cyl(mb, tuple(q0), tuple(q1), 0.07, "torn", 4); cyl(mb, tuple(q1), tuple(q2), 0.06, "torn", 4)
    for L in (la, lb):   # 外板厚度（斷口邊緣往內 6 cm 的板厚面；放 int，組合時在外殼內）
        if L % 10: continue
        s = seg_lab(L); n_ = (na if L == la else nb).normalized()
        quad(INT[s], (p1, p2, p2 - n_ * 0.06, p1 - n_ * 0.06), "torn", True)
for L, polys in CHAR_STRIP.items():
    if L % 10: continue
    s = seg_lab(L); mb = TEAR[s]
    for pts in polys:
        vs = [mb.v(*p) for p in pts]; mb.f(vs, "wk_char")
# 各段內部：斷口附近的面改 wk_char（焦黑＋餘燼），B 段整體燻黑
def char_mb(mb, s, near=0.9, all_dark=False):
    mb.bm.faces.index_update(); ci = mb.mi("wk_char"); cuts_ = [c for k, c in enumerate(CUTS) if SEGS[k] == s or SEGS[k + 1] == s]
    for f in mb.bm.faces:
        if all_dark: mb.tint(f, 0.22 + 0.25 * hsh(f.index, 2))
        x, y, z = G(f.calc_center_median())
        if any(abs(z - zb(c, x, y)) < near for c in cuts_) and hsh(f.index, 5) < (0.7 if all_dark else 0.4) and f.calc_area() < 6.0: f.material_index = ci
def clamp_in(mb):
    """內部頂點一律收進船體包絡內（組合狀態不得穿出外板／甲板）。"""
    n = 0
    for v in mb.bm.verts:
        x, y, z = G(v.co)
        if abs(x) < 11.0 and y < 2.5: continue
        yd = deck_c(z, x) - 0.06
        if y > yd and y < yd + 1.5: y = yd; n += 1
        W_ = hw(z, min(y, deckY(z) - 0.02), 0.05)
        if abs(x) > W_: x = math.copysign(W_, x); n += 1
        v.co = B(x, y, z)
    return n
for s in SEGS: log("clamp", s, clamp_in(INT[s])); char_mb(INT[s], s, 0.45, s.startswith("B"))

# ---------------- 6 B 段碎片（殉爆拋出；12 個網格，wk_char） ----------------
DEB = []
for k in range(12):
    rs = random.Random(100 + k); mb = MB()
    c = Vector((rs.uniform(-12, 12), rs.uniform(-6, 8), rs.uniform(-39, -13)))
    if k < 7:   # 揉皺的鋼板
        nu, nv = 5, 4; su, sv = rs.uniform(2, 6), rs.uniform(1.5, 4)
        grid = [[c + Vector(((i / (nu - 1) - 0.5) * su, rs.uniform(-0.35, 0.35) + 0.25 * math.sin(i * 1.7 + j), (j / (nv - 1) - 0.5) * sv)) for j in range(nv)] for i in range(nu)]
        for i in range(nu - 1):
            for j in range(nv - 1):
                q = (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]); mb.f([mb.v(*p) for p in q], "wk_char"); mb.f([mb.v(*p) for p in q[::-1]], "wk_char")
    elif k < 10:   # 彎曲的樑
        q = c
        for j in range(3):
            q2 = q + Vector((rs.uniform(-1.5, 1.5), rs.uniform(-0.6, 0.6), rs.uniform(1.0, 2.2)))
            cyl(mb, tuple(q), tuple(q2), 0.14, "wk_char", 4); q = q2
    else:   # 裝甲板塊
        box(mb, tuple(c), (rs.uniform(1.5, 3), rs.uniform(0.2, 0.41), rs.uniform(1.5, 3)), "wk_char", rs.uniform(0, 3))
    o = finish(mb, "wreck_Bdebris%02d" % (k + 1), static=False); world_uv(o, "wk_char", 2.0); DEB.append((o, tuple(c)))

# ---------------- 7 破洞模板（模板節點，遊戲端依命中位置放置）：局部 XY＝外板面、+Z＝外法線、原點＝破口中心 ----------------
TPL = []
def tpl_hole(name, rx, ry, petal_in, depth, ncut=22, seed=1, kind="torp"):
    rs = random.Random(seed); mb = MB()
    ring_in = []; ring_out = []
    for i in range(ncut):
        a = 2 * math.pi * i / ncut; j = 0.75 + 0.5 * rs.random()
        ring_in.append(Vector((rx * j * math.cos(a), ry * j * math.sin(a), 0.03)))
        ring_out.append(Vector(((rx * 1.65 + 0.6) * math.cos(a), (ry * 1.65 + 0.6) * math.sin(a), 0.03)))
    for i in range(ncut):   # 外圈：焦黑／油污（貼在外板外 3 cm）
        k = (i + 1) % ncut; mb.f([mb.v(*p) for p in (ring_out[i], ring_out[k], ring_in[k], ring_in[i])], "oil" if kind == "torp" else "char")
    for i in range(ncut):   # 花瓣：魚雷＝往內捲（−Z）、炸彈出口＝往外翻（+Z）
        k = (i + 1) % ncut; a = ring_in[i]; b = ring_in[k]; c_ = (a + b) / 2
        L_ = rs.uniform(0.4, 1.2) * min(rx, ry) * 0.6; dirc = -c_.normalized() * 0.4
        tip = c_ + Vector((dirc.x * L_, dirc.y * L_, petal_in * L_ * rs.uniform(0.7, 1.3)))
        for pts in ((a, b, tip),): mb.f([mb.v(*p) for p in pts], "wk_char"); mb.f([mb.v(*p) for p in pts[::-1]], "wk_char")
    # 破口內：深色凹腔（貼花式；有剖開的外板時看得到裡面被炸毀的空所格）
    cav = [Vector((p.x * 0.97, p.y * 0.97, 0.035)) for p in ring_in]; ctr = Vector((0, 0, -depth))
    for i in range(ncut):
        k = (i + 1) % ncut; mb.f([mb.v(*p) for p in (cav[i], cav[k], ctr)], "void")
    mb.f([mb.v(*p) for p in cav[::-1]], "void")
    return mb
for k in range(3):   # 魚雷：水線下 4–6 × 8–15 m（Skate 5×25 m 為同格第 2 發擴大版）
    mb = tpl_hole("tpl_torp_%d" % (k + 1), (4.0, 6.0, 9.0)[k], (2.2, 2.6, 2.8)[k], -1.0, 2.5, 26, 10 + k, "torp")
    TPL.append((finish(mb, "tpl_torp_%d" % (k + 1), static=False), {"kind": "torpedo", "size": [(8, 4.4), (12, 5.2), (18, 5.6)][k], "use": "水線下 y −1…−4.5；+Z 對準外法線；第 3 型＝同格第 2 發擴大（Skate 25 m 級）"}))
for k in range(3):   # 炸彈：AP 進口 1.2 m（花瓣向下）／GP 5.5–6.7 m（外翻）／AP 出口 12 m（上甲板層往上掀）
    r_, pin, dep = ((0.65, -1.0, 2.0), (3.1, 1.0, 1.5), (6.0, 1.0, 2.5))[k]
    mb = tpl_hole("", r_, r_ * (0.9 if k else 1.0), pin, dep, 18 if k == 0 else 26, 20 + k, "bomb")
    TPL.append((finish(mb, "tpl_bomb_%d" % (k + 1), static=False), {"kind": "bomb", "size": [1.3, 6.2, 12.0][k], "use": ["AP 穿甲彈進口（甲板，花瓣向下）", "通常彈觸發（甲板破口 5.5–6.7 m，外翻）", "AP 在上甲板層爆炸的掀起破口（TROM 18 m 級可放大 1.5 倍）"][k]}))
for k in range(3):   # 近失彈凹陷：2–5 m 盤形內凹 0.1–0.3 m（貼在外板外，覆蓋原外板）
    rs = random.Random(30 + k); mb = MB(); R = (2.0, 3.5, 5.0)[k]; dep = (0.12, 0.2, 0.3)[k]; nr, na = 6, 20
    rings_ = []
    for i in range(nr + 1):
        rr = R * i / nr; rings_.append([mb.v(rr * math.cos(2 * math.pi * j / na), rr * math.sin(2 * math.pi * j / na) * 0.8, 0.02 - dep * (1 - (i / nr) ** 2) + rs.uniform(-0.02, 0.02) * (i < nr)) for j in range(na)])
    for i in range(nr):
        for j in range(na):
            jj = (j + 1) % na; mb.f((rings_[i][j], rings_[i][jj], rings_[i + 1][jj], rings_[i + 1][j]), "rust" if (i == nr - 1 and j % 3 == 0) else "steel")
    TPL.append((finish(mb, "tpl_near_%d" % (k + 1), static=False), {"kind": "nearmiss", "size": R * 2, "use": "舷側凹陷（覆蓋原外板；鉚釘鬆脫細流滲水用粒子）"}))
for o, _ in TPL: world_uv(o, "wk_char", 1.5)

# ---------------- 8 進水可見水面（24 區 × 所在段；多邊形斷面沿 z 擠出的封閉體） ----------------
XR = {"C": None, "P": (-99, 0), "S": (0, 99)}
def zone_x(zn):
    i = zn["id"]
    if i in ("M1", "M2", "M3"): return (-13.3, 13.3)
    if i in ("VFP", "VAP"): return (-99, -13.45)
    if i in ("VFS", "VAS"): return (13.45, 99)
    if i in ("BOP", "EOP"): return (-13.35, -7.12)
    if i in ("BIP", "EIP"): return (-7.08, -0.03)
    if i in ("BIS", "EIS"): return (0.03, 7.08)
    if i in ("BOS", "EOS"): return (7.12, 13.35)
    return XR[zn["side"]] or (-99, 99)
SEGZ = {"A": (-131.5, -41.5), "B1": (-41.5, -31.0), "B2": (-31.0, -21.0), "B3": (-21.0, -11.0), "C": (-11.0, 46.0), "D": (46.0, 131.5)}
WATER = []; WMB = {}; WZI = {}
for zi, zn in enumerate(ZONES):
    xa, xb = zone_x(zn)
    for s in SEGS:
        z0 = max(zn["z0"], SEGZ[s][0]) + 0.05; z1 = min(zn["z1"], SEGZ[s][1]) - 0.05
        if z1 - z0 < 0.5: continue
        nz = max(2, int((z1 - z0) / 8) + 1); zs = [z0 + (z1 - z0) * k / (nz - 1) for k in range(nz)]
        ys = [zn["y0"] + (zn["y1"] - zn["y0"]) * k / 4 for k in range(5)]
        rings_ = []; ok = True
        for z in zs:
            L_, R_ = [], []
            for y in ys:
                W_ = hw(z, y, 0.12)
                L_.append((max(xa, -W_), y)); R_.append((min(xb, W_), y))
            pts = [(x, y) for x, y in L_] + [(x, y) for x, y in R_[::-1]]
            if max(r[0] for r in R_) - min(l[0] for l in L_) < 0.3: ok = False; break
            rings_.append(pts)
        if not ok: continue
        mb = MB(); rr = [[mb.v(x, y, z) for x, y in pts] for pts, z in zip(rings_, zs)]
        loft(mb, rr, "wk_water")
        WMB.setdefault(s, MB()); rr2 = [[WMB[s].v(x, y, z) for x, y in pts] for pts, z in zip(rings_, zs)]; loft(WMB[s], rr2, "wk_water")
        o = finish(mb, "water_%s_%s" % (zn["id"], s), static=False)
        WATER.append((o, s, {"zone": zn["id"], "zi": zi, "seg": s, "z0": round(z0, 2), "z1": round(z1, 2), "y0": zn["y0"], "y1": zn["y1"], "x0": max(xa, -20), "x1": min(xb, 20), "eff_t": zn["eff_t"], "V": zn["V"]}))
# 合併版（每段一個網格，畫水只要 6 次）：UV1.x＝區序號（zones.json 順序 0–23），遊戲端可用 uniform 陣列逐區設水位
WSEG = {}
for s, mb in WMB.items():
    o = finish(mb, "waterSeg_" + s, static=False)
    me = o.data; uv1 = me.uv_layers["UV1"].data
    for p_ in me.polygons:
        x_, y_, z_ = Gm(p_.center); zi_ = None
        for zi, zn in enumerate(ZONES):
            xa, xb = zone_x(zn)
            if zn["z0"] - 0.1 <= z_ <= zn["z1"] + 0.1 and zn["y0"] - 0.1 <= y_ <= zn["y1"] + 0.1 and xa - 0.2 <= x_ <= xb + 0.2: zi_ = zi; break
        for li in p_.loop_indices: uv1[li].uv = ((zi_ if zi_ is not None else -1) + 0.5, 0.5)
    WSEG[s] = o
log("water pieces", len(WATER), "merged", len(WSEG))

# ---------------- 9 組裝節點樹、輸出 ----------------
for nm in ("LOD0",):
    if nm in bpy.data.objects: bpy.data.objects[nm].name = "_old_LOD0"
ROOT = empty("WRECK", (0, 0, 0))
SEGN = {}
for s in SEGS: SEGN[s] = empty("wreck_" + s, (0, 0, 0), ROOT)
HINGE = empty("wreck_hingeCD", (0, deckY(46.0), 46.0), SEGN["C"], {"axis": "x", "maxDeg": WK["hingeCD"]["maxDeg"]})
bpy.context.view_layer.update()
SEGN["D"].parent = HINGE; SEGN["D"].location = -HINGE.location
def put(ob, par):
    bpy.context.view_layer.update()
    mw = ob.matrix_world.copy(); ob.parent = par; ob.matrix_parent_inverse = par.matrix_world.inverted(); ob.matrix_world = mw
KEEP = {ROOT, HINGE} | set(SEGN.values())
REP = {"seg": {}}
def tri_(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
for s in SEGS:
    put(SEG_EXT[s], SEGN[s]); KEEP.add(SEG_EXT[s])
    oi = finish(INT[s], "wreck_%s_int" % s, static=False); world_uv(oi, "wk_char", 2.5); put(oi, SEGN[s]); KEEP.add(oi)
    if len(TEAR[s].bm.faces):
        ot = finish(TEAR[s], "wreck_%s_tear" % s, static=False, sharp=0); world_uv(ot, "wk_char", 2.0); ot["wkHide"] = 1; put(ot, SEGN[s]); KEEP.add(ot)
for lab, o in SEG_BR.items():
    s = SEGS[lab // 10]; o["breach"] = 1; put(o, SEGN[s]); KEEP.add(o)
for tn, (t, j) in TUR.items():
    s = WK["turretSeg"][tn]; piv = empty(tn, (0, t["y"], t["z"]), None, {"turret": 1, "base": t["rot"], "seg": s})
    bpy.context.view_layer.update()
    j.name = tn + "m"; j.data.name = tn + "m"; j.data.transform(Matrix.Translation(-B(0, t["y"], t["z"]))); j.location = B(0, t["y"], t["z"])
    put(j, piv); KEEP |= {piv, j}
    if tn in TRUNK: put(TRUNK[tn], piv); KEEP.add(TRUNK[tn])
    put(piv, SEGN[s])
if "flags" in nodes:   # 旗幟：主桅斜桁軍艦旗、主桅頂中將旗、艦橋信號桁 Z 旗都在 C 段（z −11…+46），跟著 C 段傾斜（index.html FLAG 區塊照樣飄）
    put(nodes["flags"], SEGN["C"]); KEEP.add(nodes["flags"])
DEBN = empty("wreck_Bdebris", (0, 0, 0), ROOT, {"note": "B 段殉爆碎片 12 塊（原點＝船座標；c＝初始中心）", "wkHide": 1})
for o, c in DEB: o["c"] = [round(v, 2) for v in c]; put(o, DEBN); KEEP.add(o)
TPLN = empty("templates", (0, 0, 0), ROOT, {"wkHide": 1, "frame": "局部 XY＝外板面（X 沿艦長、Y 往上）、+Z＝外法線、原點＝破口中心"})
for i, (o, ex) in enumerate(TPL):
    o["tpl"] = json.dumps(ex, ensure_ascii=False); put(o, TPLN); KEEP.add(o)
for o, s, ex in WATER:
    o["water"] = json.dumps(ex); o["wkHide"] = 1; put(o, SEGN[s]); KEEP.add(o)
for s, o in WSEG.items():
    o["waterSeg"] = json.dumps({"seg": s, "zones": sorted({e["zone"] for _, s2, e in WATER if s2 == s}), "uv1x": "zone index + 0.5（zones.json 順序）"}); o["wkHide"] = 1; put(o, SEGN[s]); KEEP.add(o)
KEEP.add(DEBN); KEEP.add(TPLN)
segx = {s: {"z": SEGZ[s]} for s in SEGS}
ROOT["wreck"] = json.dumps({"ver": 1, "segs": segx, "cuts": [{k: c[k] for k in ("name", "z", "sy", "sx", "A")} for c in CUTS], "hingeCD": [0, round(deckY(46.0), 3), 46.0],
                            "turretSeg": WK["turretSeg"], "breaches": [{"seg": b["seg"], "node": "wreck_%s_%s" % (b["seg"], b["name"]), "z": b["z"]} for b in WK["breaches"]],
                            "zones": [z["id"] for z in ZONES], "mats": {"char": "wk_char", "lamp": "wk_lamp", "water": "wk_water"}}, ensure_ascii=False)
ROOT["layout"] = json.dumps({"main": [[t["name"], t["z"], t["y"], t["rot"]] for t in P["main"]], "sec": [[t["name"], t["z"], t["y"], t["rot"]] for t in P["sec"]],
                             "deck": [[round(z, 1), round(deckY(z), 2), round(halfDeck(z), 2), round(FW(z), 2)] for z in range(-130, 132, 4)]}, separators=(",", ":"))
for o in list(bpy.data.objects):
    if o not in KEEP: bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.update()
# 統計
stat = {}
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    used = sorted({o.data.materials[p.material_index].name for p in o.data.polygons if o.data.materials})
    stat[o.name] = {"tris": tri_(o), "mats": used}
RAW = OUT + ".raw.glb"
bpy.ops.export_scene.gltf(filepath=RAW, export_format='GLB', export_yup=True, export_extras=True, export_image_format='JPEG', export_vertex_color='ACTIVE', export_all_vertex_colors=False)
TOOL = os.environ.get("GLTF_TRANSFORM") or os.path.join(HERE, "..", "node_modules", ".bin", "gltf-transform")
subprocess.run([TOOL, "webp", RAW, OUT + ".w.glb", "--quality", "80"], check=True, capture_output=True)   # 順序：先 webp 再 meshopt（反過來 meshopt 壓縮會在 webp 步驟被解掉）
subprocess.run([TOOL, "meshopt", OUT + ".w.glb", OUT], check=True, capture_output=True)
for f in ((OUT + ".w.glb",) if os.environ.get("KEEP_RAW") else (RAW, OUT + ".w.glb")): os.remove(f)
tot = sum(v["tris"] for v in stat.values()); draws = sum(len(v["mats"]) for v in stat.values())
rep = {"file": OUT, "bytes": os.path.getsize(OUT), "tris": tot, "drawsAll": draws, "nodes": stat}
json.dump(rep, open(OUT + ".report.json", "w"), ensure_ascii=False, indent=1)
B_ = WK["budget"]
print("WRECK REPORT tris %d/%d bytes %d/%d meshes*mats(all) %d" % (tot, B_["tris"], rep["bytes"], B_["bytes"], draws))
log("done")
