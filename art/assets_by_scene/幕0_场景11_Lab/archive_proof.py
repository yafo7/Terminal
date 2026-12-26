"""Render the actual shelf and an open M-085 for inspection. Never save either pose."""
import bpy
from math import radians
from mathutils import Vector
from pathlib import Path

here=Path(__file__).resolve().parent
assert bpy.app.background and not bpy.data.filepath
bpy.ops.wm.open_mainfile(filepath=str(here/'Lab.blend'),load_ui=False,use_scripts=False)
s=bpy.context.scene
prefs=bpy.context.preferences.addons['cycles'].preferences
for api in ('OPTIX','CUDA'):
    try:
        prefs.compute_device_type=api
        devices=prefs.get_devices_for_type(api)
        if not any(d.type==api for d in devices):continue
        for d in devices:d.use=d.type==api
        s.cycles.device='GPU'
        break
    except (TypeError,RuntimeError):pass
s.cycles.samples=32
s.render.resolution_x=1440
s.render.resolution_y=900
s.camera=cam=s.objects['CAM 15']
def proof(name,eye,focus,lens):
    cam.location=eye
    cam.rotation_euler=(Vector(focus)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=lens
    s.render.filepath=str(here/(name+'.png'))
    bpy.ops.render.render(write_still=True)

bay=s.objects['Bay 02.02'].matrix_world
proof('15-X02-Y02',bay@Vector((0,-1.57,.177)),bay@Vector((0,0,.14)),76)

binder=s.objects['Blue archive binder']
for ob in s.objects:
    ob.hide_render=ob.name not in {'Worktop',cam.name,binder.name} and ob not in binder.children_recursive
binder.location=(0,0,0)
binder.rotation_euler=(0,0,0)
s.objects['Binder lid'].rotation_euler.x=radians(124)
focus=Vector((0,.058,.045))
for pos,tint,power,width in [
    ((-.28,.18,.49),(1,.81,.59),5,.35),
    ((.37,-.14,.26),(.4,.74,1),3,.28),
    ((.03,.42,.22),(.66,.88,1),1.1,.24)]:
    light=bpy.data.lights.new('Proof light','AREA')
    light.color=tint
    light.energy=power
    light.size=width
    lamp=bpy.data.objects.new('Softbox',light)
    s.collection.objects.link(lamp)
    lamp.location=pos
    lamp.rotation_euler=(focus-lamp.location).to_track_quat('-Z','Y').to_euler()
proof('M-085-open',(.204,.727,.71),focus,59)
