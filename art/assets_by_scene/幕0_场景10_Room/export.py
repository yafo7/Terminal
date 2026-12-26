"""Room export. Keep the four drawer hierarchies and independent paper printing."""
from pathlib import Path
import bpy,runpy
R=Path(__file__).resolve().parent
assert bpy.app.background and not bpy.data.filepath
bpy.ops.wm.open_mainfile(filepath=str(R/'Room.blend'),load_ui=False,use_scripts=False)
s=bpy.context.scene
assert s.get('investigator')
runpy.run_path(str(R.parent/'00_公共_桌面建模'/'interaction_pivots.py'))['scene_cord'](s)
# One GLB for both viewpoints. Retain each original local axis and each movable handle.
lib=(R.parent/'00_公共_桌面建模'/'library.py').read_text(encoding='utf-8-sig')
exec(lib[lib.index('def portable('):lib.index('def extract(')])
mats={}
bpy.ops.object.select_all(action='DESELECT')
for o in s.objects:
    if o.type in ('LIGHT',) or o.get('helper'):continue
    o.select_set(True)
    if not o.data or not hasattr(o.data,'materials'):continue
    for i,m in enumerate(o.data.materials):
        if m is None:continue
        if m not in mats:mats[m]=portable(m)
        o.data.materials[i]=mats[m]
bpy.ops.export_scene.gltf(filepath=str(R/'Room.glb'),use_selection=True,use_active_scene=True,export_cameras=True,
    export_extras=True,export_apply=True,export_yup=True,export_animations=False,
    export_lights=False,export_image_format='AUTO',export_materials='EXPORT')

