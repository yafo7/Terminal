"""Publish Studio from the MCP master, in a background Blender process."""
import bpy, sys, runpy, shutil, json, math
from pathlib import Path
from mathutils import Matrix
assert bpy.app.background and not bpy.data.filepath
out=Path(__file__).resolve().parent
dest=out.parents[2]/'web/desk3d/public/sets/16'
dest.mkdir(parents=True,exist_ok=True)
helpers=runpy.run_path(str(out.parent/'00_公共_桌面建模/web_lighting.py'))
bpy.ops.wm.open_mainfile(filepath=str(out/'16.blend'),load_ui=False)
s=bpy.context.scene
helpers['select_device'](s)
c=s.camera
s.frame_set(1)
def render(path,samples,width):
    s.render.filepath=str(path)
    s.render.resolution_x=width
    s.render.resolution_y=width*9//16
    s.cycles.samples=samples
    bpy.ops.render.render(write_still=True)

def capture(lining_only=False):
    initial=c.matrix_world.copy()
    depth=4.1
    cfg=dict(views=[helpers['camera'](c)],distance=depth,lights=list(helpers['lights'](s)))
    if not lining_only:render(out/'16.png',64,2688)
    s.render.image_settings.file_format='WEBP'
    s.render.image_settings.quality=97
    if not lining_only:
        bpy.data.images['Render Result'].save_render(filepath=str(dest/'main.webp'),scene=s)
        helpers['thumbnail'](dest)
    for o in s.objects:
        if o.get('rain_layer'):o.hide_render=True
    # A clean plate keeps moving highlights from picking up the easel or bars.
    if not lining_only:
        hidden=[o for o in s.objects if o.type not in ('CAMERA','LIGHT') and
                not o.users_collection[0].name.startswith('01 /') and o.visible_camera]
        for o in hidden:o.visible_camera=False
        render(dest/'water.webp',12,2304)
        for o in hidden:o.visible_camera=True
    # Capture unobstructed folds. Keep the furniture's light contribution.
    foreground=[o for o in s.objects if o.type not in ('CAMERA','LIGHT') and
                o.users_collection[0].name[:2] not in ('01','02','03')]
    for o in foreground:o.visible_camera=False
    for layer in ['velvet','voile']:
        if lining_only and layer=='velvet':continue
        for o in s.objects:
            if o.get('drape'):
                o.visible_camera=o.name.endswith(layer)
                o.hide_render=layer=='voile' and o.name.endswith('velvet')
        render(dest/(layer+'.webp'),22,2112)
    if lining_only:return
    for o in foreground:o.visible_camera=True
    for o in s.objects:
        if o.get('drape'):
            o.hide_render=False
            o.visible_camera=False
    render(dest/'room.webp',48,2688)
    c.data.dof.use_dof=False
    c.data.lens/=1.19
    origin=Matrix.Translation((0,0,-depth))
    for sign,label in [(-1,'left'),(1,'right')]:
        rotation=Matrix.Rotation(sign*.154,4,'Y')@Matrix.Rotation(-.075,4,'X')
        c.matrix_world=initial@origin@rotation@origin.inverted()
        bpy.context.view_layer.update()
        cfg['views'].append(helpers['camera'](c))
        render(dest/(label+'.webp'),18,1536)
    (dest/'rig.json').write_text(json.dumps(cfg),encoding='utf-8')

def export():
    runpy.run_path(str(out/'interaction.py'))['bake_picture'](s)
    for obj in list(s.objects):
        if obj.get('bake_only'):bpy.data.objects.remove(obj,do_unlink=True)
        elif obj.get('rain_layer'):obj.animation_data_clear()
    for m in bpy.data.materials:
        if not m.use_nodes:continue
        for n in m.node_tree.nodes:
            if n.type!='BSDF_PRINCIPLED':continue
            for k in ['Base Color','Normal','Roughness','Emission Color']:
                socket=n.inputs[k]
                if not socket.is_linked or socket.links[0].from_node.type in ('TEX_IMAGE','NORMAL_MAP'):continue
                m.node_tree.links.remove(socket.links[0])
                if k=='Base Color':
                    tx=next((a for a in m.node_tree.nodes if a.type=='TEX_IMAGE'
                             and a.image.colorspace_settings.name=='sRGB'),None)
                    if tx:m.node_tree.links.new(tx.outputs[0],socket)
    bpy.ops.export_scene.gltf(filepath=str(out/'16.glb'),export_cameras=True,export_lights=False,
        export_extras=True,export_apply=True,export_animations=True,export_animation_mode='ACTIVE_ACTIONS',
        export_morph=True,export_frame_range=True,export_frame_step=3,export_force_sampling=True)
    shutil.copyfile(out/'16.glb',dest/'stage.glb')

# Keep the saved Studio scene intact. The portable books must not leave
# shadows, reflections or silhouettes on the desk when lifted.
if '--clear' in sys.argv:
    for ob in s.objects:
        if ob.get('rain_layer'):ob.hide_render=True
        if ob.get('drape'):ob.visible_camera=False
        if ob.get('library_id') in ('M-096','M-102'):
            for o in (ob,*ob.children_recursive):o.hide_render=True
    s.render.image_settings.file_format='WEBP'
    s.render.image_settings.quality=97
    render(dest/'desk-clear.webp',48,2688)
elif '--mesh' not in sys.argv:capture('--lining' in sys.argv)
if not any(arg in sys.argv for arg in ('--maps','--lining','--clear')):
    bpy.ops.wm.open_mainfile(filepath=str(out/'16.blend'),load_ui=False)
    s=bpy.context.scene
    export()
