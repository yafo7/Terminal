"""Render Room.blend in a separate Blender process, preserving editable source data."""
from pathlib import Path
from mathutils import Vector
import sys, bpy, math, tempfile
from math import pi, radians
R=Path(__file__).resolve().parent
H=R.parent/'00_公共_桌面建模'
assert bpy.app.background and not bpy.data.filepath
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
test='--test' in args
bpy.ops.wm.open_mainfile(filepath=str(R/'Room.blend'),load_ui=False,use_scripts=False)
S=bpy.context.scene
D=bpy.data
print(S.name,len(S.objects),flush=True)
prefs=bpy.context.preferences.addons['cycles'].preferences
for api in ('OPTIX','CUDA'):
    try:
        prefs.compute_device_type=api
        ds=prefs.get_devices_for_type(api)
        if not any(d.type==api for d in ds):continue
        for d in ds:d.use=d.type==api
        S.cycles.device='GPU'
        break
    except (TypeError,RuntimeError):pass
S.cycles.samples=6 if test else 52
S.cycles.adaptive_threshold=.06 if test else .013
S.cycles.use_denoising=True
S.render.image_settings.file_format='PNG'
S.render.image_settings.color_mode='RGB'
S.render.resolution_percentage=100
dest=Path(tempfile.gettempdir()) if test else R
def snap(name,w,h,cam):
    S.render.resolution_x=w
    S.render.resolution_y=h
    S.camera=cam
    S.render.filepath=str(dest/('room-'+name+'.png' if test else name+'.png'))
    bpy.ops.render.render(write_still=True)
front=S.objects['Desk camera']
right=S.objects['Archive camera']
def detail(pos,target,lens):
    cam=D.objects.new('Proof',front.data.copy())
    S.collection.objects.link(cam)
    cam.data.lens=lens
    cam.location=pos
    cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler()
    return cam
if '01' in args:snap('01',1280 if test else 2880,570 if test else 1282,front)
if '12' in args:snap('12',1280 if test else 2880,570 if test else 1282,right)
if 'card' in args:
    card=S.objects['Sakura calling card']
    p=card.location.copy()
    cam=detail(p+Vector((.026,-.17,.428)),p,42)
    snap('card',980 if test else 1840,588 if test else 1104,cam)
if 'photos' in args:
    cam=detail((.77,-.47,.54),(1.083,.61,.193),42)
    snap('photos',900 if test else 1650,480 if test else 880,cam)
if 'turn' in args:
    cam=detail(front.location,front.location+Vector((1,1,0)),18)
    snap('turn',880 if test else 2336,440 if test else 1168,cam)

