"""Publish one shared desk mesh for 13/14, plus the book wall for 15."""
from pathlib import Path
import bpy,sys,runpy
here=Path(__file__).resolve().parent
assert bpy.app.background and not bpy.data.filepath
bpy.ops.wm.open_mainfile(filepath=str(here/'Lab.blend'),load_ui=False,use_scripts=False)
s=bpy.context.scene
assert s.get('lab')
if '--' not in sys.argv or '15' in sys.argv[sys.argv.index('--')+1:]:
    runpy.run_path(str(here/'close_shelves.py'))['apply'](s)
runpy.run_path(str(here.parent/'00_公共_桌面建模'/'interaction_pivots.py'))['scene_cord'](s)
lib=(here.parent/'00_公共_桌面建模'/'library.py').read_text(encoding='utf-8-sig')
exec(lib[lib.index('def portable('):lib.index('def extract(')])
mats={}
for o in s.objects:
    if o.type not in ('MESH','CURVE','FONT'):continue
    for i,m in enumerate(o.data.materials):
        if not m:continue
        if m not in mats:mats[m]=portable(m)
        o.data.materials[i]=mats[m]
targets=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
assert all(v in ('13','15') for v in targets),targets
for id in (13,15):
    if targets and str(id) not in targets:continue
    bpy.ops.object.select_all(action='DESELECT')
    for ob in s.objects:
        if ob.type=='LIGHT':continue
        is_library=ob.name=='CAM 15' if ob.type=='CAMERA' else any(c.name.startswith(('40 /','41 /','42 /','43 /','44 /')) for c in ob.users_collection)
        if is_library==(id==15):ob.select_set(True)
    s.camera=s.objects['CAM '+str(id)]
    bpy.ops.export_scene.gltf(filepath=str(here/(str(id)+'.glb')),use_selection=True,use_active_scene=True,export_cameras=True,
        export_extras=True,export_apply=True,export_yup=True,export_animations=False,
        export_lights=False,export_image_format='AUTO',export_materials='EXPORT')
    print('EXPORTED',id,len(bpy.context.selected_objects),flush=True)
