"""快速離線預覽（bpy Workbench 或 Cycles）：python3 prev.py in.raw.glb out_prefix cams.json [ids] 
cams.json：[{id,p,l,fov,(sea),(eng)}]，船座標（x 右舷、y 上、z 往艦艉）。Workbench＝看幾何與法線（快），eng=cycles＝看材質。"""
import bpy, sys, math, json, os
from mathutils import Vector
src, pre, cj = sys.argv[1], sys.argv[2], sys.argv[3]; which = sys.argv[4].split(',') if len(sys.argv) > 4 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in list(bpy.data.objects):
    if o.name in ('LOD1', 'LOD2'): bpy.data.objects.remove(o, do_unlink=True)
sc = bpy.context.scene
sc.render.resolution_x, sc.render.resolution_y = int(os.environ.get('W', 1280)), int(os.environ.get('H', 720))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.65, 0.8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.7
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.5; sc.collection.objects.link(sun); sun.rotation_euler = (math.radians(50), 0, math.radians(-140))
bpy.ops.mesh.primitive_plane_add(size=3000, location=(0, 0, 0)); sea = bpy.context.object; m = bpy.data.materials.new('sea'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.05, 0.09, 0.12, 1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.3; sea.data.materials.append(m)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
G = lambda p: Vector((p[0], -p[2], p[1]))
for s in json.load(open(cj)):
    if which and s['id'] not in which: continue
    eng = s.get('eng', os.environ.get('ENG', 'wb'))
    if eng == 'cycles':
        sc.render.engine = 'CYCLES'; sc.cycles.samples = int(os.environ.get('SPP', 16)); sc.cycles.use_denoising = False
    else:
        sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = os.environ.get('WBC', 'MATERIAL'); sh.show_cavity = False; sh.show_specular_highlight = True
        sh.studio_light = 'paint.sl' if 'paint.sl' in [l.name for l in bpy.context.preferences.studio_lights] else sh.studio_light
    sea.hide_render = not s.get('sea', False)
    p, l = G(s['p']), G(s['l']); cam.location = p; d = (l - p); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(s['fov']); cam.data.clip_start = 0.1; cam.data.clip_end = 5000
    sc.render.filepath = pre + s['id'] + '.png'; bpy.ops.render.render(write_still=True); print('rendered', s['id'])
