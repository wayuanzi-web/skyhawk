"""殘骸離線預覽（bpy Workbench，不開 Chrome）：python3 tools/wreck_prev.py in.raw.glb out_prefix cams.json [ids]
cams：[{id,p,l,fov,(explode:分段位移倍數),(tear:1 顯示撕裂),(water:1),(hide:[節點名前綴])}]；船座標。"""
import bpy, sys, math, json, os
from mathutils import Vector
src, pre, cj = sys.argv[1], sys.argv[2], sys.argv[3]; which = sys.argv[4].split(',') if len(sys.argv) > 4 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene; sc.render.resolution_x, sc.render.resolution_y = int(os.environ.get('W', 1280)), int(os.environ.get('H', 720))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.65, 0.8, 1)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
G = lambda p: Vector((p[0], -p[2], p[1]))
OFF = {"wreck_A": (0, 0, -24), "wreck_B1": (-6, 4, -10), "wreck_B2": (6, 8, 0), "wreck_B3": (-4, 4, 10), "wreck_C": (0, 0, 22), "wreck_hingeCD": (0, 0, 12)}
base = {o.name: o.location.copy() for o in bpy.data.objects}
for s in json.load(open(cj)):
    if which and s['id'] not in which: continue
    ex = s.get('explode', 0)
    for o in bpy.data.objects:
        if o.name in base: o.location = base[o.name].copy()
        if o.name in OFF: o.location = base[o.name] + G(OFF[o.name]) * ex
        hid = (('tear' in o.name) and not s.get('tear', 1)) or (o.name.startswith('water_') and not s.get('water')) or (o.name.startswith('tpl_') and not s.get('tpl')) \
            or ('_br' in o.name and s.get('breachOpen', 1)) or any(o.name.startswith(h) for h in s.get('hide', [])) or (o.name.startswith('wreck_Bdebris') and not ex)
        o.hide_render = hid
    sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = os.environ.get('WBC', 'VERTEX'); sh.show_cavity = True; sh.cavity_type = 'WORLD'
    sh.show_shadows = bool(s.get('shadow', 0))
    p, l = G(s['p']), G(s['l']); cam.location = p; cam.rotation_euler = (l - p).to_track_quat('-Z', 'Y').to_euler()
    cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(s['fov']); cam.data.clip_start = 0.1; cam.data.clip_end = 3000
    sc.render.filepath = pre + s['id'] + '.png'; bpy.ops.render.render(write_still=True); print('rendered', s['id'])
