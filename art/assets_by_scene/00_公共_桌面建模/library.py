"""Read-only studio renders & independent GLB exports. Run via Blender in background."""
import bpy, json, re, sys, struct, runpy
from mathutils import Vector,Matrix
from pathlib import Path
from math import sin,cos,radians
from collections import defaultdict
here=Path(__file__).resolve().parent
cord_shape=runpy.run_path(str(here/'interaction_pivots.py'))['cord_shape']
root=here.parents[2]
dest=root/'web/desk3d/public/library'
dest.mkdir(exist_ok=True)
exec(compile((here/'catalog.py').read_text(encoding='utf-8-sig'),'catalog.py','exec'))
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
assert bpy.app.background and not bpy.data.filepath,'Run in a separate factory process'
ids=[i['id'] for i in items]
assert len(ids)==len(set(ids)) and all(re.fullmatch(r'M-\d{3,}',x) for x in ids)
targets={i for i in args if not i.startswith('--')}
assert targets.issubset(ids),targets.difference(ids)
def srcpath(src):
    if type(src)==int:
        if src in (13,14,15):
            return here.parent/'幕0_场景11_Lab'/'Lab.blend'
        if src in (1,12):
            return here.parent/'幕0_场景10_Room'/'Room.blend'
        return next(here.parent.glob(f'幕0_场景*/{src:02d}.blend'))
    if '/' in src:
        return root/src
    matches=list(here.parent.rglob('*_'+src))
    assert len(matches)==1,src
    return matches[0]
def camera(scene):
    scene.render.engine='CYCLES'
    prefs=bpy.context.preferences.addons['cycles'].preferences
    for api in ['OPTIX','CUDA']:
        try:
            prefs.compute_device_type=api
            ds=prefs.get_devices_for_type(api)
            if not any(d.type==api for d in ds):continue
            for d in ds:d.use=d.type==api
            scene.cycles.device='GPU';break
        except (TypeError,RuntimeError):pass
    scene.render.use_compositing=False
    scene.render.film_transparent=True
    scene.render.resolution_x=768;scene.render.resolution_y=544
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='WEBP'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.image_settings.quality=95
    scene.cycles.samples=13;scene.cycles.use_denoising=True
    scene.cycles.max_bounces=4;scene.cycles.diffuse_bounces=2
    scene.cycles.sample_clamp_indirect=3
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=0
    w=bpy.data.worlds.new('Archive environment')
    w.color=(.24,.275,.34);scene.world=w
    cam=bpy.data.objects.new('Asset lens',bpy.data.cameras.new('Asset lens'))
    cam.data.type='ORTHO'
    cam.data.clip_start=.001;cam.data.clip_end=200
    scene.collection.objects.link(cam);scene.camera=cam
    lights=[]
    for pos,col,energy,size in [
        ((-1.2,-1.8,2.5),(1,.865,.722),112,1.82),
        ((2.0,-.76,1.05),(.59,.75,1),57,1.59),
        ((.34,1.67,2.28),(.82,.88,1),131,1.17),
        ((-1.37,.54,.58),(1,.53,.29),23,.72)]:
        l=bpy.data.lights.new('Softbox','AREA');l.color=col
        lamp=bpy.data.objects.new('Softbox',l)
        scene.collection.objects.link(lamp)
        lights.append((lamp,Vector(pos),energy,size))
    return cam,lights
def render(scene,cam,lights,vertices,size,record):
    # Project the actual surface vertices to centre thin, long and asymmetric props.
    yaw=radians(record['yaw']);rise=radians(record['rise'])
    axis=Vector((sin(yaw)*cos(rise),-cos(yaw)*cos(rise),sin(rise)))
    rot=(-axis).to_track_quat('-Z','Y');inv=rot.inverted()
    lo,hi=bounds([inv@x for x in vertices])
    center=rot@((lo+hi)*.5)
    cam.data.ortho_scale=max((hi.x-lo.x)/.87,(hi.y-lo.y)*768/544/.88)
    cam.location=center+axis*size*3
    cam.rotation_euler=rot.to_euler()
    for lamp,v,power,r in lights:
        lamp.location=center+v*size
        lamp.rotation_euler=(-v).to_track_quat('-Z','Y').to_euler()
        lamp.data.energy=power*size**2;lamp.data.size=size*r
    scene.render.filepath=str(dest/(record['id']+'.webp'))
    bpy.ops.render.render(write_still=True)
def bounds(verts):
    return (Vector(fn(p[i] for p in verts) for i in range(3)) for fn in (min,max))
def match(pat,src):
    nodes=set()
    for key in filter(None,pat.split('|')):
        if key.startswith('@'):
            hit=[o for o in src if any(c.name.startswith(key[1:]+' /') for c in o.users_collection)]
        elif key.startswith('='):
            hit=[o for o in src if re.sub(r'\.\d{3,}$','',o.name)==key[1:]]
        else:hit=[o for o in src if o.name==key]
        assert hit,'Object selector not found: '+key
        for n in hit:nodes.update([n,*n.children_recursive])
    return nodes
def portable(m):
    if not m.use_nodes:return m
    copy=m.copy()
    t=copy.node_tree
    for n in t.nodes:
        if n.type!='BSDF_PRINCIPLED':continue
        if m.get('emission_bake'):
            tx=t.nodes[m['emission_bake']]
            t.links.new(tx.outputs['Color'],n.inputs['Emission Color'])
        for name in ('Base Color','Normal','Roughness'):
            ip=n.inputs[name]
            if not ip.is_linked or ip.links[0].from_node.type in ('TEX_IMAGE','NORMAL_MAP'):continue
            t.links.remove(ip.links[0])
            if name=='Base Color':
                tex=next((a for a in t.nodes if a.type=='TEX_IMAGE' and a.image and a.image.colorspace_settings.name=='sRGB'),None)
                if tex:
                    t.links.new(tex.outputs[0],ip)
                    if m.get('portable_tint'):
                        mix=t.nodes.new('ShaderNodeMixRGB')
                        mix.blend_type='MULTIPLY'
                        mix.inputs[0].default_value=1
                        mix.inputs[2].default_value=m['portable_tint']
                        t.links.new(tex.outputs[0],mix.inputs[1])
                        t.links.new(mix.outputs[0],ip)
    return copy
def extract(scene,src,cam,lights,record):
    code=record['id']
    keep=match(record['include'],src)-match(record['exclude'],src) if record['include'] else set(src)
    # Three cabinets share object names. Curve handles have their origins
    # at the room origin, so use the centre of each world-space box.
    if code=='M-043':
        keep={o for o in keep if (o.matrix_world@((Vector(o.bound_box[0])+Vector(o.bound_box[6]))*.5)).x < -1.15}
        assert sum(o.name.startswith('Bail') for o in keep)==5
    if code=='M-051':keep={o for o in keep if o.users_collection[0].name.startswith('02 /')}
    # A standalone item keeps its pitch and scale but sheds its in-room heading.
    parent=next((o for o in src if o.name==record['include'] and o.type=='EMPTY'),None)
    turn=Matrix.Rotation(-parent.matrix_world.to_euler().z if parent else 0,4,'Z')
    if code=='M-096':
        # The desk instance is reduced. Keep the standalone folio at sheet scale.
        turn=Matrix.Scale(1/parent.scale.x,4)@turn
    graph=bpy.context.evaluated_depsgraph_get()
    copies=[];points=[]
    volumes={}
    for o in sorted(keep,key=lambda o:o.name):
        if o.type not in ('MESH','CURVE','FONT') or o.get('helper'):continue
        me=bpy.data.meshes.new_from_object(o.evaluated_get(graph),depsgraph=graph)
        if not me or not len(me.polygons):continue
        if code=='M-079' and o.name.startswith('Volume') and 'column' in o:
            # shelves.volume builds the paper block, front board and back board
            # as three consecutive bricks. Split only this export, never the wall.
            assert all(8<=i<16 for p in me.polygons[6:12] for i in p.vertices)
            import bmesh
            hinge=Vector(((me.vertices[8].co.x+me.vertices[9].co.x)*.5,0,0))
            lid=bpy.data.meshes.new('Front board')
            lid.from_pydata([v.co-hinge for v in me.vertices[8:16]],[],
                            [[i-8 for i in p.vertices] for p in me.polygons[6:12]])
            lid.materials.append(me.materials[0])
            bm=bmesh.new();bm.from_mesh(me)
            bmesh.ops.delete(bm,geom=list(bm.verts)[8:16],context='VERTS')
            bm.to_mesh(me);bm.free()
            volumes[o]=(lid,hinge)
        me.transform(turn@o.matrix_world)
        points.extend(v.co.copy() for v in me.vertices)
        copies.append((o,me))
    assert points,code
    lo,hi=bounds(points)
    base=Vector(((hi.x+lo.x)/2,(hi.y+lo.y)/2,lo.z))
    objs=[]
    for o,me in copies:
        me.transform(Matrix.Translation(-base))
        ob=bpy.data.objects.new(o.name,me)
        for k in (
            'artwork','screen','surface','frame_aspect','seconds','control',
            'interaction','part','detach_axis','detach_distance','detach_lift',
            'press_distance','column','row','slot','travel_local','tape_edge','drape',
        ):
            if k in o:ob[k]=o[k]
        if code=='M-103':
            # new_from_object is a single evaluated frame. Restore the original
            # fabric basis and both travelling waves at the new local origin.
            source=o.data.shape_keys
            local=Matrix.Translation(-base)@turn@o.matrix_world
            for key in source.key_blocks:
                dst=ob.shape_key_add(name=key.name,from_mix=False)
                dst.slider_min=key.slider_min
                dst.value=key.value
                assert len(dst.data)==len(key.data)
                for a,b in zip(dst.data,key.data):a.co=local@b.co
            track=ob.data.shape_keys.animation_data_create()
            track.action=source.animation_data.action
            track.action_slot=source.animation_data.action_slot
        if code=='M-007' and o.name=='VFO':ob['part']='tuning'
        scene.collection.objects.link(ob);objs.append(ob)
    for ob,(o,me) in zip(list(objs),copies):
        if o not in volumes:continue
        local=Matrix.Translation(-base)@turn@o.matrix_world
        me.transform(local.inverted())
        ob.matrix_world=local
        ob['part']='volume'
        lid,hinge=volumes[o]
        cover=bpy.data.objects.new('Volume cover',lid)
        cover.parent=ob;cover.location=hinge
        cover['part']='volume_lid'
        scene.collection.objects.link(cover);objs.append(cover)
    pivots={}
    if code in (
        'M-007','M-008','M-072','M-074','M-075','M-085','M-086','M-089','M-090','M-091',
        'M-092','M-096','M-097','M-098','M-101','M-102',
    ):
        # Put the centred geometry back in its local frame for the movable parts.
        for o in keep:
            if o.type!='EMPTY':continue
            pivot=bpy.data.objects.new(o.name,None)
            scene.collection.objects.link(pivot)
            for k in (
                'axis','library_id','controls','rpm','book_part','open_radians',
                'surface','page_size','travel_axis','travel_m','interaction',
                'part','detach_axis','detach_distance','detach_lift','press_distance',
                'slot','travel_local','column','row',
                'detach_side','detach_roll','detach_yaw','cord_anchor','cue_lift','platter_height',
                'preview_rpm','turn_lift','release_axis','release_distance','tuning_bounds',
            ):
                if k in o:pivot[k]=o[k]
            if code=='M-007' and o.name=='VFO':pivot['part']='tuning'
            pivots[o]=pivot
        def ancestor(o):
            p=o.parent
            while p and p not in pivots:p=p.parent
            return p
        for o,pivot in pivots.items():
            p=ancestor(o)
            if p:
                pivot.parent=pivots[p]
                pivot.matrix_basis=p.matrix_world.inverted()@o.matrix_world
            else:pivot.matrix_world=Matrix.Translation(-base)@turn@o.matrix_world
        for ob,(o,me) in zip(objs,copies):
            p=ancestor(o)
            if not p:continue
            ob.parent=pivots[p]
            me.transform((Matrix.Translation(-base)@turn@p.matrix_world).inverted())
            if o.get('part')=='cord':cord_shape(o,ob)
    if '--mesh-only' not in args:
        render(scene,cam,lights,[p-base for p in points],max(hi-lo),record)
    if code=='M-083' and '--thumb-only' not in args:
        # Keep the sliding tray hierarchy in the library as well as in the room.
        import shutil
        shutil.copyfile(here.parent/'幕0_场景11_Lab'/'M-083.glb',dest/'M-083.glb')
    elif '--thumb-only' not in args:
        bpy.ops.object.select_all(action='DESELECT')
        for pivot in pivots.values():pivot.select_set(True)
        used={}
        for obj in objs:
            obj.select_set(True)
            for i,m in enumerate(obj.data.materials):
                if not m:continue
                if m not in used:used[m]=portable(m)
                obj.data.materials[i]=used[m]
        bpy.ops.export_scene.gltf(filepath=str(dest/(code+'.glb')),use_selection=True,use_active_scene=True,
                export_cameras=False,export_lights=False,export_animations=code=='M-103',export_extras=True,
                export_animation_mode='ACTIVE_ACTIONS',export_morph=True,export_frame_step=3,
                export_yup=True,export_image_format='AUTO',export_materials='EXPORT')
    for ob in objs:
        mesh=ob.data;bpy.data.objects.remove(ob,do_unlink=True);bpy.data.meshes.remove(mesh)
    for pivot in pivots.values():bpy.data.objects.remove(pivot,do_unlink=True)
    print('ASSET OK',code,len(objs),flush=True)
def info(r):
    code=r['id'];src=r['source']
    f=dest/(code+'.glb')
    assert (dest/(code+'.webp')).is_file()
    with f.open('rb') as fp:
        head=struct.unpack('<4sIIII',fp.read(20))
        assert head[0]==b'glTF' and head[2]==f.stat().st_size
        js=json.loads(fp.read(head[3]))
    assert js['meshes'] and all('bufferView' in i for i in js.get('images',[]))
    tris=sum(js['accessors'][p['indices']]['count']//3 for m in js['meshes'] for p in m['primitives'])
    return {**{k:r[k] for k in ('id','name','category','yaw','rise','tags')},
            'scenes':([src]+list(r['also'])) if type(src)==int else [],'triangles':tris,'bytes':head[2]}
if '--index-only' not in args:
    batches=defaultdict(list)
    for rec in items:
        if not targets or rec['id'] in targets:
            # The lock uses physical drawer coordinates and two moving pivots.
            # Build it before any source scene is opened, without rebasing it.
            if rec['id']=='M-104':
                runpy.run_path(str(here.parent/'幕0_场景10_Room'/'padlock.py'))
                continue
            source=13 if rec['id']=='M-067' else rec['source']
            batches[source].append(rec)
    for src,records in batches.items():
        path=srcpath(src)
        if path.suffix=='.glb':
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(path))
        else:bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)
        s=bpy.context.scene
        if src==15:
            targets15={r['id'] for r in records}
            if targets15.intersection({'M-079','M-081','M-082'}):
                decorate=runpy.run_path(str(path.with_name('close_shelves.py')))
                decorate['apply' if 'M-079' in targets15 else 'dress_flex'](s)
        if src==16 and any(r['id']=='M-092' for r in records):
            runpy.run_path(str(path.with_name('interaction.py')))['bake_picture'](s)
        original=list(s.objects)
        for obj in original:obj.hide_render=True
        cam,lamps=camera(s)
        bpy.context.view_layer.update()
        for rec in records:
            print('PROCESS',rec['id'],flush=True)
            extract(s,original,cam,lamps,rec)
if '--partial' not in args:
    index=dest/'index.json'
    if targets and index.exists():
        changed={r['id']:info(r) for r in items if r['id'] in targets}
        data=[changed.pop(r['id'],r) for r in json.loads(index.read_text(encoding='utf-8'))]
        data.extend(changed.values())
    else:data=[info(r) for r in items]
    temp=index.with_suffix('.tmp')
    temp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    temp.replace(index)
    if not targets or 'M-102' in targets:
        entries=[]
        for f in sorted((root/'docs/example/Studio/diary').glob('*.txt'),reverse=True):
            if len(f.stem)!=6 or not f.stem.isdigit():continue
            text=f.read_text(encoding='utf-8-sig').split('【待作者')[0].strip()
            entries.append(dict(date=f.stem,text=text))
        (dest/'diary.json').write_text(json.dumps(entries,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('PUBLISHED',len(data),flush=True)

