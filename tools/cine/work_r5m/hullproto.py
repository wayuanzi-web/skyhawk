"""艦首細節第三輪：艦首曲面快速原型（只建艦首 z<-100 的艦體＋球鼻，Workbench 打光看折線）。
python3 hullproto.py <variant> <out_prefix> [ids]   variant：old＝現行公式；new＝本輪 hb_stem3（從 build_ship.py 同名函式複製）
"""
import bpy, bmesh, sys, math, json, os
from mathutils import Vector
VAR, PRE = sys.argv[1], sys.argv[2]; WHICH = sys.argv[3].split(',') if len(sys.argv) > 3 else None
P = json.load(open('/home/claude/sk_r5m/tools/yamato.json')); H = P['hull']; ST = H['stations']
B = lambda x, y, z: Vector((x, -z, y))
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
ZS = [s[0] for s in ST]
FD, FW, FY, FK, FF, FN = [pchip(ZS, [s[i] for s in ST]) for i in range(1, 7)]
STEM_P = 1.0 + 0.9 * (1.0 - 0.06)
exec(open('/home/claude/sk_r5m/tools/cine/work_r5m/stemform.py').read())
def hb0(z, y):
    D, W, Yd, K, F, n = FD(z), FW(z), FY(z), FK(z), FF(z), FN(z)
    if y >= 0 and K > 0:
        return hb_stem_old(D, Yd, K, y) if VAR == 'old' else hb_stem3(D, Yd, K, y, z)
    if y >= 0:
        if VAR != 'old': return hb_aft3(D, W, Yd, K, y, z)
        t = min(1.0, y / max(Yd, 0.1)); p = 1.0 + 0.9 * max(0.0, (D - W) / max(D, 0.5) - 0.06)
        return W + (D - W) * t ** p
    s = min(1.0, (-y) / max(-K, 0.1)) if K < 0 else 1.0
    return F + (W - F) * max(0.0, 1 - s ** n) ** (1 / n)
def hb(z, y):
    if VAR == 'old': return hb0(z, y)
    return hb_sm(hb0, z, y)
if VAR == 'bs':   # build_ship.py 現行艦體截面（含 bowForm）
    _src = open('/home/claude/sk_r5m/tools/build_ship.py').read(); _a = _src.index('H = P["hull"]; ST = H["stations"]'); _b = _src.index('# 舷窗列（相對舷側甲板高 dy')
    _g = {'P': P, 'math': math}; exec(_src[_a:_b], _g); hb = _g['hb']
CINE = True
zl = []
for a, b in zip(ZS, ZS[1:]):
    if a > -95: break
    k = max(1, int(round((b - a) / (0.35 if a < -118 else 0.7))))
    if b - a < 1.5 and not (a < -118): k = 1
    zl += [a + (b - a) * i / k for i in range(k)]
NA_ = 20
def yset(K, Yd):
    if VAR not in ('old', 'bs'): return yset3(K, Yd)
    if K > 0: gm = 1.0 + 0.35 * min(1.0, K / 2.0); return [K] * 12 + [K + (Yd - K) * (i / NA_) ** gm for i in range(1, NA_ + 1)]
    ys = [K * (0.5 + 0.5 * math.cos(math.pi * i / 11)) for i in range(12)]
    return ys + [Yd * (i / NA_) for i in range(1, NA_ + 1)]
bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new(); rings = []
for z in zl:
    K, Yd = FK(z), FY(z); ys = yset(K, Yd); side = [(hb(z, y), y) for y in ys]; D = side[-1][0]
    deck = [(D * (1 - i / 4), Yd + 0.35 * (1 - (1 - i / 4) ** 2)) for i in range(1, 4)]
    pts = [(0.0, ys[0])] + side + deck + [(0.0, Yd + 0.35)]
    full = pts + [(-x, y) for x, y in pts[-2:0:-1]]
    rings.append([bm.verts.new(B(x, y, z)) for x, y in full])
for a, b in zip(rings, rings[1:]):
    for k in range(len(a)):
        try: bm.faces.new((a[k], a[(k + 1) % len(a)], b[(k + 1) % len(a)], b[k]))
        except ValueError: pass
try: bm.faces.new(rings[0][::-1])
except ValueError: pass
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
se = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(55)]; bmesh.ops.split_edges(bm, edges=se)
for f in bm.faces: f.smooth = True
me = bpy.data.meshes.new('h'); bm.to_mesh(me); ob = bpy.data.objects.new('h', me); bpy.context.collection.objects.link(ob)
sc = bpy.context.scene; sc.render.resolution_x, sc.render.resolution_y = 960, 720
if os.environ.get('ENG') == 'cycles':
    sc.render.engine = 'CYCLES'; sc.cycles.samples = int(os.environ.get('SPP', 24)); sc.cycles.use_denoising = True
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.65, 0.8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.0; sc.collection.objects.link(sun); sun.rotation_euler = (math.radians(55), 0, math.radians(-150))
    m = bpy.data.materials.new('g'); m.use_nodes = True; bs = m.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = (0.22, 0.24, 0.26, 1); bs.inputs['Roughness'].default_value = 0.55; ob.data.materials.append(m)
    sc.view_settings.view_transform = 'Standard'
else:
    sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'SINGLE'; sh.single_color = (0.6, 0.62, 0.65); sh.show_specular_highlight = True
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
G = lambda p: Vector((p[0], -p[2], p[1]))
CAMS = [{"id": "F", "p": [0, 11.5, -168], "l": [0, 5, -126], "fov": 26}, {"id": "L", "p": [0, 6.5, -150], "l": [0, 8.0, -128], "fov": 30},
        {"id": "Q", "p": [-21, 3.0, -150], "l": [-2, 5.0, -121], "fov": 48}, {"id": "S", "p": [-40, 5, -126], "l": [0, 5, -126], "fov": 30},
        {"id": "T", "p": [-14, 22, -142], "l": [0, 6, -126], "fov": 40}]
for s in CAMS:
    if WHICH and s['id'] not in WHICH: continue
    p, l = G(s['p']), G(s['l']); cam.location = p; cam.rotation_euler = (l - p).to_track_quat('-Z', 'Y').to_euler()
    cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(s['fov']); cam.data.clip_start = 0.1
    sc.render.filepath = PRE + s['id'] + '.png'; bpy.ops.render.render(write_still=True)
