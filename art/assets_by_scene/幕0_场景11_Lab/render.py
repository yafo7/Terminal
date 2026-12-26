"""Run with Blender --background --factory-startup --python render.py -- 13 14 15."""
import bpy,sys
from pathlib import Path
here=Path(__file__).resolve().parent
assert bpy.app.background and not bpy.data.filepath
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['13','14','15']
bpy.ops.wm.open_mainfile(filepath=str(here/'Lab.blend'),load_ui=False,use_scripts=False)
s=bpy.context.scene
assert s.get('lab')
prefs=bpy.context.preferences.addons['cycles'].preferences
for api in ('OPTIX','CUDA'):
    try:
        prefs.compute_device_type=api
        devices=prefs.get_devices_for_type(api)
        if not any(d.type==api for d in devices):continue
        for d in devices:d.use=d.type==api
        s.cycles.device='GPU';break
    except TypeError:pass
s.cycles.samples=40
s.cycles.adaptive_threshold=.014
s.render.image_settings.file_format='PNG'
for key in args:
    assert key in ('13','14','15')
    s.camera=s.objects['CAM '+key]
    s.render.filepath=str(here/(key+'.png'))
    bpy.ops.render.render(write_still=True)
