"""
Share-image renders: one organ view from the built (raw) meshes, transparent
background, for pipeline/share.mjs to lay out into 1200x630 link previews.

    blender -b --factory-startup -P share.py -- <raw dir> <structures.json> <out.png> '<options json>'

Options: colors {tissue: "#rrggbb"}, tissues {mesh id: tissue} (overrides
structures.json, so tissue edits in src/data show without a rebuild),
layers [layer ids to include],
hide [mesh ids], dir [x, y, z] (glTF axes: +X left, +Y up, +Z anterior),
w, h (pixels), fill (fraction of the frame height the organ fills).
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
raw_dir, structures_path, out_path = argv[0], argv[1], argv[2]
opts = json.loads(argv[3]) if len(argv) > 3 else {}

bpy.ops.wm.read_factory_settings(use_empty=True)
structures = {s['id']: s for s in json.load(open(structures_path))}
layers = opts.get('layers')
hide = set(opts.get('hide', []))
tissue_of = opts.get('tissues', {})


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def color_of(tissue):
    hx = opts.get('colors', {}).get(tissue, '#b0a0a0').lstrip('#')
    return tuple(srgb_to_linear(int(hx[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


# soft, slightly translucent tissue under a wet sheen; no cartoon gloss
LOOK = {
    'myocardium': (0.5, 0.3), 'atrial-wall': (0.5, 0.3), 'papillary': (0.5, 0.3),
    'fat': (0.32, 0.5), 'artery': (0.35, 0.1), 'vein': (0.35, 0.1),
    'great-artery': (0.42, 0.2), 'pulmonary-artery': (0.42, 0.2), 'pulmonary-vein': (0.35, 0.1),
    'cortex': (0.6, 0.3), 'cerebellar-cortex': (0.6, 0.3), 'white-matter': (0.55, 0.25),
    'nerve': (0.5, 0.2), 'retina': (0.45, 0.2), 'valve': (0.3, 0.3), 'sinus': (0.35, 0.1),
}
materials = {}


def material(tissue):
    if tissue in materials:
        return materials[tissue]
    rough, sss = LOOK.get(tissue, (0.5, 0.15))
    m = bpy.data.materials.new(tissue)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    col = color_of(tissue)
    bsdf.inputs['Base Color'].default_value = col
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Subsurface Weight'].default_value = sss
    bsdf.inputs['Subsurface Radius'].default_value = (1.0, 0.35, 0.25)
    bsdf.inputs['Subsurface Scale'].default_value = 0.002
    if tissue == 'fat':
        bsdf.inputs['Coat Weight'].default_value = 1.0
        bsdf.inputs['Coat Roughness'].default_value = 0.06
    elif tissue in ('myocardium', 'atrial-wall', 'cortex', 'cerebellar-cortex'):
        bsdf.inputs['Coat Weight'].default_value = 0.3
        bsdf.inputs['Coat Roughness'].default_value = 0.3
    elif tissue.endswith('artery') or tissue.endswith('vein') or tissue == 'sinus':
        bsdf.inputs['Coat Weight'].default_value = 0.25
        bsdf.inputs['Coat Roughness'].default_value = 0.3
    materials[tissue] = m
    return m


for name in sorted(os.listdir(raw_dir)):
    if not name.endswith('.glb'):
        continue
    if layers and name[:-4] not in layers:
        continue
    bpy.ops.import_scene.gltf(filepath=os.path.join(raw_dir, name))

meshes = []
for o in list(bpy.data.objects):
    if o.type != 'MESH':
        continue
    s = structures.get(o.name)
    if s is None or o.name in hide:
        bpy.data.objects.remove(o)
        continue
    if o.data.shape_keys:
        o.shape_key_clear()
    o.data.materials.clear()
    o.data.materials.append(material(tissue_of.get(o.name, s['tissue'])))
    for p in o.data.polygons:
        p.use_smooth = True
    meshes.append(o)

# bounds (world space; Blender's importer maps glTF +Y up to +Z up, +Z anterior to -Y)
mn = Vector((1e9,) * 3)
mx = Vector((-1e9,) * 3)
for o in meshes:
    for v in o.bound_box:
        w = o.matrix_world @ Vector(v)
        mn = Vector(map(min, mn, w))
        mx = Vector(map(max, mx, w))
centre = (mn + mx) / 2
radius = (mx - mn).length / 2

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = opts.get('samples', 96)
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = opts.get('w', 900)
scene.render.resolution_y = opts.get('h', 900)
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Punchy'
scene.view_settings.exposure = -1.0  # deep red-brown muscle, like the app's ACES grade
world = bpy.data.worlds.new('world')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.08, 0.05, 0.04, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
scene.world = world

d = opts.get('dir', [0, 0, 1])
view = Vector((d[0], -d[2], d[1])).normalized()  # glTF -> Blender axes
cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 85
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
fov = 2 * math.atan(cam_data.sensor_width / 2 / cam_data.lens)
aspect = scene.render.resolution_x / scene.render.resolution_y
vfov = fov if aspect <= 1 else 2 * math.atan(math.tan(fov / 2) / aspect)
dist = radius / math.tan(vfov / 2) / opts.get('fill', 0.92)
cam.location = centre + view * dist
cam.rotation_euler = (-view).to_track_quat('-Z', 'Y').to_euler()
cam_data.clip_end = dist * 4


def light(name, energy, direction, size, color=(1, 1, 1)):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.energy = energy * radius * radius * 30
    ld.size = radius * size
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(lo)
    dv = Vector(direction).normalized()
    lo.location = centre + dv * radius * 5
    lo.rotation_euler = (-dv).to_track_quat('-Z', 'Y').to_euler()


# the app's lighting: warm key upper left front, soft warm fill, warm rim from behind
right = view.cross(Vector((0, 0, 1))).normalized() if abs(view.z) < 0.9 else Vector((1, 0, 0))
light('key', 64, view + right * -0.8 + Vector((0, 0, 0.9)), 3.0, (1.0, 0.9, 0.82))
light('fill', 14, view + right * 1.0 + Vector((0, 0, -0.2)), 4.0, (0.95, 0.86, 0.84))
light('rim', 55, -view + Vector((0, 0, 0.6)) + right * 0.4, 2.0, (1.0, 0.88, 0.8))

scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = out_path
bpy.ops.render.render(write_still=True)
print(f'[lamina] share render {os.path.basename(out_path)}: {len(meshes)} meshes')
