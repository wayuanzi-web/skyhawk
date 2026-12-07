"""平面寬（正交俯視剪影）在 z＝Z 的寬度近似：所有三角形與 z=Z 平面的交線的 |x| 最大值 ×2。python3 zwidth.py in.raw.glb Z [LOD 根名=LOD0]"""
import bpy, sys, numpy as np
src, Z = sys.argv[1], float(sys.argv[2]); root = sys.argv[3] if len(sys.argv) > 3 else None
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
dg = bpy.context.evaluated_depsgraph_get(); best = 0.0; who = ''
for o in bpy.data.objects:
    if o.type != 'MESH' or o.name in ('LOD1', 'LOD2', 'AA25', 'AA25s', 'AA25t', 'HA127', 'HA127o'): continue
    me = o.evaluated_get(dg).to_mesh(); M = np.array(o.matrix_world)
    V = np.array([v.co for v in me.vertices]); V = (np.c_[V, np.ones(len(V))] @ M.T)[:, :3]
    gx, gz = V[:, 0], -V[:, 1]   # Blender (x, y, z) → 遊戲 x＝x、z＝−y
    for p in me.polygons:
        idx = list(p.vertices); zz = gz[idx]
        if zz.min() <= Z <= zz.max():
            xs = []
            for i in range(len(idx)):
                a, b = idx[i], idx[(i + 1) % len(idx)]
                if (gz[a] - Z) * (gz[b] - Z) <= 0 and gz[a] != gz[b]: t = (Z - gz[a]) / (gz[b] - gz[a]); xs.append(abs(gx[a] + (gx[b] - gx[a]) * t))
            if xs and max(xs) > best: best = max(xs); who = o.name
print('ZWIDTH', Z, round(2 * best, 3), who)
