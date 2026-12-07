"""原型單獨預覽：python3 protoprev.py in.raw.glb 物件名 out.png [eng]"""
import bpy, sys, math
from mathutils import Vector
src, name, out = sys.argv[1:4]; eng = sys.argv[4] if len(sys.argv) > 4 else 'cycles'
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
keep = set(name.split(','))
for o in list(bpy.data.objects):
    if o.name not in keep: bpy.data.objects.remove(o, do_unlink=True)
for i, o in enumerate(bpy.data.objects): o.parent = None; o.location = (i * 7.0, 0, 0)
sc = bpy.context.scene; sc.render.resolution_x, sc.render.resolution_y = 1100, 620
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.65, 0.8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.2; sc.collection.objects.link(sun); sun.rotation_euler = (math.radians(50), 0, math.radians(-140))
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.02))
if eng == 'cycles': sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True
else: sc.render.engine = 'BLENDER_WORKBENCH'
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
n = len(bpy.data.objects) - 3; cx = (n - 1) * 3.5
p, l = Vector((cx - 6.5, 7.5, 3.6)), Vector((cx, 0.3, 0.9)); cam.location = p; cam.rotation_euler = (l - p).to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(48)
sc.render.filepath = out; bpy.ops.render.render(write_still=True)
