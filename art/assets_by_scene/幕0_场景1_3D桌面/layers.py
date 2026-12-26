"""Additional projected light caches of the surfaces hidden in the primary view."""
from pathlib import Path
import bpy,math
R=Path(__file__).resolve().parent
S=bpy.context.scene
exec((R/'render.py').read_text(encoding='utf-8').split('s.render.filepath=')[0])
S.cycles.samples=20
S.cycles.adaptive_threshold=.032
S.render.resolution_x=2304
S.render.resolution_y=1026
S.render.image_settings.file_format='WEBP'
S.render.image_settings.color_mode='RGBA'
S.render.image_settings.quality=96
S.render.film_transparent=True
S.render.use_compositing=False
c=S.camera
c.data.lens=36*2600/2560/1.40
for ix,cols in enumerate([('01',),('04','05','06','07'),('03','08')]):
    phi=.24 if ix==2 else 0.
    c.location=(0,-2.60*math.cos(phi),.435+2.60*math.sin(phi))
    c.rotation_euler=(math.pi/2-phi,0,0)
    for o in S.objects:
        if o.type in ('MESH','CURVE','FONT') and not o.get('helper'):
            o.visible_camera=o.users_collection[0].name[:2] in cols
    S.render.filepath=str(R.parents[2]/f'web/desk3d/public/layer{ix}.webp')
    print('Rendering layer',ix,flush=True)
    bpy.ops.render.render(write_still=True)

