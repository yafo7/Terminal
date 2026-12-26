"""Bake the desk lighting and the surfaces revealed under lifted objects.

Run in a fresh background Blender with Room.blend loaded. Never save the
working scene. The camera data and the GLB retain their original layout.
"""
from pathlib import Path
import bpy
from mathutils import Matrix, Vector
import sys
import tempfile

assert bpy.app.background
source = Path(bpy.data.filepath)
assert source.name == 'Room.blend'
test = '--proof' in sys.argv
night = '--night' in sys.argv
out = Path(tempfile.gettempdir()) if test else source.parents[3]/'web/desk3d/public/sets/01'
assert out.is_dir()
s = bpy.context.scene
o = s.objects
s.camera = cam = o['Desk camera']
initial = cam.matrix_world.copy()
prefs = bpy.context.preferences.addons['cycles'].preferences
for api in ('OPTIX','CUDA'):
    try:
        prefs.compute_device_type = api
        devices = prefs.get_devices_for_type(api)
        if not any(d.type==api for d in devices):
            continue
        for device in devices:
            device.use = device.type==api
        s.cycles.device = 'GPU'
        break
    except (TypeError,RuntimeError):
        continue

# Keep the pool's leading edge distinct against the vertical timber stripes.
wash = o['Amber wall splash']
wash.data.energy = 161
wash.data.color = (1., .314, .065)
wash.data.spot_blend = .19
wash.data.spot_size = 1.59
wash.rotation_euler = Vector((.84,.68,-.24)).to_track_quat('-Z','Y').to_euler()
wash.data.shadow_soft_size=.041
o['Bounce on ash'].data.energy*=.48
o['Tape rim'].data.energy*=1.65
for name, gain in {'Light on the desk':1.18, 'Television spill':1.55,
                   'Window return':1.75, 'CRT cool':1.55, 'Key caps':1.5,
                   'Cool top light':.86, 'Room fill':.72, 'Veneer highlight':1.45,
                   'Phone catch':1.45, 'Softbox • warm desk rim':.82}.items():
    o[name].data.energy *= gain
for name,rough in [('Mug · stoneware',.215),('Tea',.12),('Receiver',.29)]:
    surface = next(n for n in o[name].active_material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    socket = surface.inputs['Roughness']
    if not socket.is_linked:
        socket.default_value = rough

# The cord is now a moving spring. Paper ink and the clock are live textures.
o['Retractile cord'].hide_render = True
o['Radio LED'].hide_render = True
paper = o['Printed vellum'].data.materials[0]
for n in paper.node_tree.nodes:
    if n.type=='MIX_RGB' and n.blend_type=='MULTIPLY':
        n.inputs[0].default_value=0
    if n.type=='BUMP' and any(l.from_node.type=='TEX_IMAGE' for l in n.inputs['Height'].links):
        n.inputs['Strength'].default_value=0
if night:
    # Keep only the tube and its two area proxies. Even the shade and the
    # picture prints had their own baked emission in the daytime scene.
    spill = {'Television spill': 2.0, 'CRT cool': 1.25}
    for obj in s.objects:
        if obj.type == 'LIGHT':
            obj.hide_render = obj.name not in spill
            if not obj.hide_render:
                obj.data.energy = spill[obj.name]
    # Broad, diffuse-only proxy for the room's indirect return in the
    # adapted exposure. No additional specular highlights or rim sources.
    ambient = o['Room fill']
    ambient.hide_render = False
    ambient.visible_glossy = False
    ambient.data.specular_factor = 0
    ambient.data.size = 4.8
    ambient.data.size_y = 3.6
    ambient.data.color = (.31,.52,.85)
    ambient.data.energy = 35
    for mat in bpy.data.materials:
        if not mat.node_tree:
            continue
        for node in mat.node_tree.nodes:
            if node.type == 'BSDF_PRINCIPLED':
                strength = node.inputs['Emission Strength']
                for link in list(strength.links):
                    mat.node_tree.links.remove(link)
                strength.default_value = .42 if mat.name == 'Phosphor' else 0.
    sky = next(n for n in s.world.node_tree.nodes if n.type == 'BACKGROUND')
    sky.inputs['Color'].default_value = (.038,.058,.096,1.)
    sky.inputs['Strength'].default_value = .18
formats = {item.identifier for item in bpy.types.ImageFormatSettings.bl_rna.properties['file_format'].enum_items}
fmt = 'PNG' if test else 'WEBP'
assert fmt in formats
s.render.image_settings.file_format = fmt
s.render.image_settings.color_mode = 'RGB'
s.render.image_settings.quality = 97
s.render.resolution_percentage = 100
s.cycles.use_denoising = True

def snap(name, width, samples):
    s.render.resolution_x=width
    s.render.resolution_y=round(width*1282/2880)
    s.cycles.samples=samples
    s.cycles.adaptive_threshold=.015 if samples>=32 else .035
    if night:
        name = name.replace('desk-', 'night-')
    s.render.filepath=str(out/(name+('.png' if test else '.webp')))
    bpy.ops.render.render(write_still=True)

snap('desk-lit',1280 if test else 2880,8 if test else 48)
if not test:
    # A texture of the actual wall, cradle and desktop, with no baked ghosts.
    for name in ('Portrait 0','Portrait 1','Mug','Sakura calling card','Receiver pivot'):
        for child in o[name].children_recursive:
            child.hide_render=True
    snap('desk-clear',2304,36)
    cam.data.lens/=1.19
    cam.data.dof.use_dof=False
    center=Matrix.Translation((0,0,-2.6))
    for sign,name in [(-1,'desk-left'),(1,'desk-right')]:
        rot=Matrix.Rotation(sign*.154,4,'Y') @ Matrix.Rotation(-.075,4,'X')
        cam.matrix_world=initial @ center @ rot @ center.inverted()
        bpy.context.view_layer.update()
        snap(name,1536,18)
