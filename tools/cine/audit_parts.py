# 合理性稽核：由 build_ship.py 在 AUDIT=1 時 exec（組合前）。不要單獨執行。
# 每個網格先合併重複點，再依面連通切成「島」（＝一個零件或零件的一塊）；每個面帶 src1（最內層非幾何工具的呼叫行）、src0（模組層行號）。
# 對每個島：外框、主軸長、細長比；在「其他島」的幾何上找 6 cm 內的接觸點（BVH find_nearest_range）→
#   floating＝整個島沒碰到任何東西；細長件（桿）另查兩端：both_free＝兩端都懸空（孤立的杆子）、one_free＝一端懸空（旗桿、天線屬正常，其他要看）。
# 遊戲的天線線纜 WIRES（不是網格）也查兩端。輸出 AUDIT_OUT（預設 out/audit/parts_<模式>.json）。
import json as _json, math as _m, os as _os, time as _t
from mathutils.bvhtree import BVHTree as _BVH
_t0 = _t.time()
_mode = "cine" if CINE else "game"
_out = _os.environ.get("AUDIT_OUT") or _os.path.join(HERE, "..", "out", "audit", "parts_%s.json" % _mode)
_os.makedirs(_os.path.dirname(_out), exist_ok=True)
_src_lines = open(_os.path.join(HERE, "build_ship.py"), encoding="utf8").read().split("\n")
_PROTOS = {"AA25", "AA25s", "AA25t", "HA127", "HA127o"}
bpy.context.view_layer.update()
V, F, FI = [], [], []          # 全部世界座標頂點、面（索引）、面所屬島號
ISL = []                       # 島資料
def _gm(v): return (v.x, v.z, -v.y)   # Blender → 遊戲座標
def _add_obj(ob, M, label, audit=True):
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.transform(M)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-3)
    s1 = bm.faces.layers.int.get("src1"); s0 = bm.faces.layers.int.get("src0")
    bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
    seen = set(); base = len(V)
    for v in bm.verts: V.append(v.co.copy())
    for f0 in bm.faces:
        if f0.index in seen: continue
        comp = [f0]; seen.add(f0.index); k = 0
        while k < len(comp):
            for e in comp[k].edges:
                for g in e.link_faces:
                    if g.index not in seen: seen.add(g.index); comp.append(g)
            k += 1
        iid = len(ISL); vs = sorted({v.index for f in comp for v in f.verts})
        from collections import Counter as _C
        c1 = _C(f[s1] for f in comp).most_common(1)[0][0] if s1 else 0
        c0 = _C(f[s0] for f in comp).most_common(1)[0][0] if s0 else 0
        mi = _C(f.material_index for f in comp).most_common(1)[0][0]
        mn = ob.data.materials[mi].name if mi < len(ob.data.materials) and ob.data.materials[mi] else "?"
        col = None
        cl = bm.loops.layers.float_color.get("Color")
        if cl: c = comp[0].loops[0][cl]; col = [round(c[0], 3), round(c[1], 3), round(c[2], 3)]
        ISL.append({"id": iid, "obj": label, "src1": c1, "src0": c0, "mat": mn, "col": col, "nf": len(comp), "v": [base + i for i in vs], "audit": audit})
        ISL[-1]["f0"] = len(F)
        for f in comp:
            F.append([base + v.index for v in f.verts]); FI.append(iid)
        ISL[-1]["f1"] = len(F)
    bm.free()
for ob in list(bpy.data.objects):
    if ob.type != 'MESH' or ob.name in _PROTOS: continue
    _add_obj(ob, ob.matrix_world.copy(), ob.name)
_PM = {"AA25": "o", "AA25s": "s", "AA25t": "t"}
for pn, ty in _PM.items():
    pr = bpy.data.objects.get(pn)
    if pr is None: continue
    for x, y, z, r, zn, ty_ in mounts["aa"]:
        if ty_ == ty: _add_obj(pr, Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(r, 4, 'Z'), pn + "@%.1f,%.1f" % (x, z))
for x, y, z, r, sd, ty_ in mounts["ha"]:
    pn = "HA127o" if ty_ == "o" else "HA127"; pr = bpy.data.objects.get(pn)
    if pr is not None: _add_obj(pr, Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(r, 4, 'Z'), pn + "@%.1f,%.1f" % (x, z))
print("AUDIT islands %d faces %d verts %d (%.1fs)" % (len(ISL), len(F), len(V), _t.time() - _t0))
bvh = _BVH.FromPolygons(V, F, epsilon=0.0)
EPS = float(_os.environ.get("AUDIT_EPS", "0.06"))
_DIRS = [Vector((0.577, 0.571, 0.583)).normalized(), Vector((-0.31, 0.9, -0.3)).normalized()]
def _inside(p, iid):   # p 在別的封閉零件裡面（射線穿越次數奇數；兩個方向都要奇數才算）
    res_ = []
    for d in _DIRS:
        cnt = {}; o = p.copy()
        for _ in range(300):
            hit = bvh.ray_cast(o, d, 80.0)
            if hit[0] is None: break
            j = FI[hit[2]]
            if j != iid: cnt[j] = cnt.get(j, 0) + 1
            o = hit[0] + d * 1e-4
        res_.append({j for j, k in cnt.items() if k % 2})
    return bool(res_[0] & res_[1])
def _touch(p, iid):
    for (loc, nrm, fi, d) in bvh.find_nearest_range(p, EPS):
        if FI[fi] != iid: return True
    return False
res = []
for I in ISL:
    if not I["audit"]: continue
    P_ = [V[i] for i in I["v"]]
    n = len(P_); c = sum((p for p in P_), Vector((0, 0, 0))) / n
    # 主軸（共變異矩陣最大特徵向量；用 numpy）
    A = np.array([[p.x - c.x, p.y - c.y, p.z - c.z] for p in P_]); w_, U = np.linalg.eigh(A.T @ A + 1e-9 * np.eye(3))
    ax = Vector(U[:, 2]); pr = A @ U; ext = pr.max(0) - pr.min(0)   # ext[2]＝主軸長、ext[1]、ext[0]
    Lm, W1 = float(ext[2]), float(max(ext[1], 1e-3))
    step = max(1, n // 80); samp = P_[::step]
    nt = sum(1 for p in samp if _touch(p, I["id"]))
    if nt == 0:   # 頂點都離別人 6 cm 以上：再查面相交（零件插進別的零件裡也算接上）
        fl = [fi for fi in range(I["f0"], I["f1"])]; vm = {}; lv = []; lf = []
        for fi in fl:
            q = []
            for vi in F[fi]:
                if vi not in vm: vm[vi] = len(lv); lv.append(V[vi])
                q.append(vm[vi])
            lf.append(q)
        tb = _BVH.FromPolygons(lv, lf, epsilon=0.0)
        if any(FI[j] != I["id"] for _, j in tb.overlap(bvh)) or _inside(c, I["id"]): nt = 1
    rec = {k: I[k] for k in ("id", "obj", "src1", "src0", "mat", "col", "nf")}
    lo = [_gm(Vector(A.min(0)) + c), _gm(Vector(A.max(0)) + c)]
    rec["c"] = [round(v, 2) for v in _gm(c)]; rec["L"] = round(Lm, 2); rec["W"] = round(W1, 2)
    rec["bb"] = [[round(min(a, b), 2) for a, b in zip(*lo)], [round(max(a, b), 2) for a, b in zip(*lo)]]
    rec["touch"] = round(nt / max(1, len(samp)), 2); rec["floating"] = nt == 0
    if Lm > 1.2 and Lm / W1 > 7:   # 細長件：兩端各取主軸 8% 內的點
        t = pr[:, 2]; t0, t1 = t.min(), t.max(); band = 0.08 * (t1 - t0)
        e0 = [P_[i] for i in range(n) if t[i] < t0 + band]; e1 = [P_[i] for i in range(n) if t[i] > t1 - band]
        cc = Vector(pr.mean(0) @ U.T) + c if False else c
        def _endfree(sgn):   # 沿主軸由端點往內 15% 取 5 點，半徑＝半寬＋8 cm 內有沒有別人的面
            for k in range(6):
                tt = (t1 if sgn > 0 else t0) - sgn * (0.15 * (t1 - t0)) * k / 5
                q = c + ax * float(tt)
                for (loc, nrm, fi, d) in bvh.find_nearest_range(q, W1 / 2 + 0.08):
                    if FI[fi] != I["id"]: return False
            q = c + ax * float(t1 if sgn > 0 else t0)
            return not _inside(q, I["id"])
        f0 = _endfree(-1); f1 = _endfree(1)
        rec["rod"] = 1; rec["ends"] = [[round(v, 2) for v in _gm(sum(e0, Vector()) / len(e0))], [round(v, 2) for v in _gm(sum(e1, Vector()) / len(e1))]]
        rec["free"] = int(f0) + int(f1)
        if f0 != f1: rec["freeEnd"] = rec["ends"][0] if f0 else rec["ends"][1]
    res.append(rec)
# 遊戲天線線纜（extras wires）：兩端接觸
wres = []
for k, wpts in enumerate(WIRES):
    e = []
    for q in (wpts[0], wpts[-1]):
        p = B(*q); hit = bvh.find_nearest(p); e.append(round(hit[3], 2) if hit[0] is not None else 99)
    wres.append({"k": k, "p0": wpts[0], "p1": wpts[-1], "d0": e[0], "d1": e[1]})
# 依來源行彙總
agg = {}
for r in res:
    a = agg.setdefault(r["src1"], {"src1": r["src1"], "code": _src_lines[r["src1"] - 1].strip()[:160] if r["src1"] else "", "n": 0, "floating": 0, "rods": 0, "bothFree": 0, "oneFree": 0, "objs": set(), "mats": set(), "ex": []})
    a["n"] += 1; a["floating"] += r["floating"]; a["objs"].add(r["obj"].split("@")[0]); a["mats"].add(r["mat"])
    if r.get("rod"): a["rods"] += 1; a["bothFree"] += r["free"] == 2; a["oneFree"] += r["free"] == 1
    if (r["floating"] or r.get("free")) and len(a["ex"]) < 6: a["ex"].append({k: r[k] for k in ("c", "L", "W", "obj") if k in r} | ({"freeEnd": r["freeEnd"]} if "freeEnd" in r else {}) | {"floating": r["floating"], "free": r.get("free", 0)})
for a in agg.values(): a["objs"] = sorted(a["objs"]); a["mats"] = sorted(a["mats"])
_json.dump({"mode": _mode, "islands": res, "wires": wres, "bySrc": sorted(agg.values(), key=lambda a: a["src1"])}, open(_out, "w"), ensure_ascii=False)
print("AUDIT wrote %s islands %d floating %d rods %d bothFree %d (%.1fs)" % (_out, len(res), sum(r["floating"] for r in res), sum(1 for r in res if r.get("rod")), sum(1 for r in res if r.get("free") == 2), _t.time() - _t0))
