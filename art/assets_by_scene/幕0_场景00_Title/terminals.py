"""Bare hardware for the dark-room Web study. Run in a separate Blender process.

blender -b --factory-startup --python-exit-code 1 -P terminals.py
"""
import bpy, math, sys
from mathutils import Matrix, Vector
from pathlib import Path

HERE=Path(__file__).resolve().parent
WEB=HERE.parents[2]/'web'
TEST='--proof' in sys.argv
assert bpy.app.background and not bpy.data.filepath
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.name='terminalOk / suspended'
scene.render.engine='CYCLES'
scene.render.resolution_x=1920
scene.render.resolution_y=1080
scene.render.resolution_percentage=100
scene.render.film_transparent=False
scene.world=bpy.data.worlds.new('Black')
scene.world.color=(0,0,0)
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.cycles.samples=16
scene.cycles.use_denoising=False
prefs=bpy.context.preferences.addons['cycles'].preferences
for api in ['OPTIX','CUDA']:
    try:
        prefs.compute_device_type=api
        devices=prefs.get_devices_for_type(api)
        if not any(d.type==api for d in devices):continue
        for dev in devices:dev.use=dev.type==api
        scene.cycles.device='GPU'
        break
    except (TypeError,RuntimeError):pass

# The catalogue already has the correct portable walnut, enamel and display
# materials. Preserve the same colour maps. Drop every reference screen.
lib=(HERE.parent/'00_公共_桌面建模'/'library.py').read_text(encoding='utf-8-sig')
exec(lib[lib.index('def portable('):lib.index('def extract(')])
glass=bpy.data.materials.new('Live phosphor')
glass.diffuse_color=(.01,.016,.023,1)
glass.use_fake_user=True
pivots={}
def copy_set(key,file,root,screen):
    with bpy.data.libraries.load(str(HERE.parent/file),link=False) as (src,dst):
        dst.scenes=[next(s for s in src.scenes if s.startswith(key.title()))]
    source=dst.scenes[0]
    meshes=[]
    with bpy.context.temp_override(scene=source,view_layer=source.view_layers[0]):
        bpy.context.view_layer.update()
        deps=bpy.context.evaluated_depsgraph_get()
        terminal=source.objects[root]
        parts=[terminal,*terminal.children_recursive]
        turn=Matrix.Rotation(-terminal.matrix_world.to_euler().z,4,'Z')
        # The desk clock is a separate root. Leave that and both adhesive
        # leaves in their original scenes, before fitting or baking the case.
        if key=='lab':
            tabs=[o for o in terminal.children if o.name.startswith('Adhesive tab')]
            assert len(tabs)==2
            skip={o for tab in tabs for o in (tab,*tab.children_recursive)}
            parts=[o for o in parts if o not in skip]
        for ob in sorted(parts,key=lambda o:o.name):
            if ob.hide_render or ob.type not in ('MESH','FONT','CURVE'):continue
            me=bpy.data.meshes.new_from_object(ob.evaluated_get(deps),depsgraph=deps)
            if not me or not me.polygons:continue
            me.transform(turn@ob.matrix_world)
            role='glass' if ob.name==screen else 'case'
            if role=='glass':
                me.materials.clear()
                me.materials.append(glass)
            meshes.append((role,ob.name,me))
    # Use each panel's actual local X,Y limits as the raster. In glTF the Y
    # coordinate becomes Z and Z becomes Y. Keep Studio's original tilt.
    points=[v.co for _,_,me in meshes for v in me.vertices]
    lo,hi=(Vector(fn(p[i] for p in points) for i in range(3)) for fn in (min,max))
    center=(hi+lo)*.5
    pivot=bpy.data.objects.new(key,None)
    pivot['desk']=key
    pivot['extent']=[round(q,7) for q in (hi.x-lo.x,hi.z-lo.z,hi.y-lo.y)]
    scene.collection.objects.link(pivot)
    pivots[key]=pivot
    case=[]
    for role,name,me in meshes:
        me.transform(Matrix.Translation(-center))
        if me.uv_layers:me.uv_layers.active.name='UVMap'
        obj=bpy.data.objects.new(key+' / '+name,me)
        obj.parent=pivot
        scene.collection.objects.link(obj)
        if role=='case':case.append(obj)
        else:obj['panel']=role
        if role=='glass':
            coords=[v.co for v in me.vertices]
            a,b=(Vector(fn(p[i] for p in coords) for i in range(3)) for fn in (min,max))
            pivot['raster']=[round(q,7) for q in (a.x,a.z,-a.y,b.x,b.z,-b.y)]
            print(key,name,'glass',list(pivot['raster']),'case',list(pivot['extent']),flush=True)
    assert 'raster' in pivot
    bpy.data.scenes.remove(source)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    for ob in case:ob.select_set(True)
    bpy.context.view_layer.objects.active=case[0]
    bpy.ops.object.join()
    case[0].name=key+' / housing'
    case[0]['panel']='housing'
    bpy.data.orphans_purge(do_recursive=True)

copy_set('room','幕0_场景10_Room/Room.blend','Television','CRT_Display')
copy_set('lab','幕0_场景11_Lab/Lab.blend','CRT terminal','CRT / 07')
copy_set('studio','幕0_场景12_Studio/16.blend','Ivory workstation','LCD active area')
for k,pos,r,size in [
    ('room',(0,0,.0),(2,1,4),1),
    ('lab',(-1.176,.24,.01),(5,-5,29),.86),
    ('studio',(1.18,.24,-.01),(-2,6,-28),1.32)
]:
    ob=pivots[k]
    ob.location=pos
    ob.rotation_euler=tuple(math.radians(i) for i in r)
    ob.scale=(size,)*3
bpy.context.view_layer.update()
cases=[o for o in scene.objects if o.get('panel')=='housing']
assert len(cases)==3
if not TEST:
    # Only the contact darkening is baked, so all key lights, highlights and
    # reflections can follow a selected, rotating terminal in the browser.
    bpy.ops.object.select_all(action='DESELECT')
    for ob in cases:
        ob.select_set(True)
        attrs=ob.data.color_attributes
        attrs.new(name='Occlusion',type='BYTE_COLOR',domain='CORNER')
        attrs.active_color_index=attrs.find('Occlusion')
        attrs.render_color_index=attrs.find('Occlusion')
    bpy.context.view_layer.objects.active=cases[0]
    scene.render.bake.target='VERTEX_COLORS'
    bpy.ops.object.bake(type='AO')
    for ob in cases:
        colors=ob.data.color_attributes['Occlusion'].data
        values=[p.color[0] for p in colors]
        print('AO',ob.name,len(values),sum(values)/len(values),flush=True)
        assert max(values)>.12
        for p,value in zip(colors,values):
            factor=.22+.78*min(1.,value*1.18)**.68
            p.color=(factor,factor,factor,1)
bpy.ops.object.select_all(action='DESELECT')
for ob in scene.objects:ob.select_set(True)
def area(name,loc,target,energy,size,color):
    light=bpy.data.lights.new(name,'AREA')
    light.energy=energy;light.size=size;light.color=color
    obj=bpy.data.objects.new(name,light)
    scene.collection.objects.link(obj)
    obj.location=loc
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
area('Cold rim',(-2.5,.67,1.2),(-.77,.2,.12),162,1,(.08,.81,1))
area('Warm key',(.15,-1.64,1.32),(0,0,0),54,1,(1,.65,.41))
area('Ivory rim',(2.25,.72,.91),(.74,0,0),86,1,(1,.77,.51))
camera=bpy.data.objects.new('Title',bpy.data.cameras.new('Title'))
camera.location=(0,-4.76,.187)
camera.rotation_euler=(math.pi/2,0,0)
camera.data.lens=43
scene.collection.objects.link(camera)
scene.camera=camera
if not TEST:
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Terminals.blend'),compress=True)
mats={}
for ob in scene.objects:
    if ob.type!='MESH': continue
    for i,m in enumerate(ob.data.materials):
        if not m or m==glass:continue
        if m not in mats:mats[m]=portable(m)
        ob.data.materials[i]=mats[m]
# Limit the GPU atlas footprint in the runtime copy only. The saved Blender
# asset keeps its full-resolution maps.
for tex in bpy.data.images:
    if 'wood' in tex.name.lower() and tuple(tex.size)==(2048,2048):
        tex.scale(1024,1024)
dest=WEB/('.build/qa/title-tide' if TEST else 'desk3d/title')
dest.mkdir(parents=True,exist_ok=True)
# Keep vertex buffers native. The offline desktop renderer uses script-src
# 'self' and does not compile the Meshopt WebAssembly decoder.
bpy.ops.export_scene.gltf(filepath=str(dest/'terminals.glb'),use_selection=True,use_active_scene=True,
    export_cameras=False,export_lights=False,export_extras=True,export_yup=True,export_animations=False,
    export_materials='EXPORT',export_image_format='WEBP',export_image_quality=91,
    export_meshopt_compression_enable=False,export_vertex_color='ACTIVE')
