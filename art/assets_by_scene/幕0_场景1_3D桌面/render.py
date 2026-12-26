# Use the saved scene with blender -b Desk.blend -P render.py
import bpy
from pathlib import Path
r=Path(__file__).resolve().parent
s=bpy.context.scene
cy=bpy.context.preferences.addons['cycles'].preferences
for api in ('OPTIX','CUDA'):
    try:
        cy.compute_device_type=api
        dev=cy.get_devices_for_type(api)
        if not any(d.type==api for d in dev):continue
        for d in dev:d.use=d.type==api
        s.cycles.device='GPU'
        break
    except (TypeError, RuntimeError):
        pass
else:s.cycles.device='CPU'
print('Render device',s.cycles.device,cy.compute_device_type,flush=True)
s.render.filepath=str(r/'beauty.png')
s.render.image_settings.file_format='PNG'
s.render.image_settings.color_mode='RGB'
s.render.image_settings.compression=20
bpy.ops.render.render(write_still=True)
s.render.image_settings.file_format='WEBP'
s.render.image_settings.quality=97
bpy.data.images['Render Result'].save_render(str(r.parents[2]/'web/desk3d/public/lighting.webp'),scene=s)

