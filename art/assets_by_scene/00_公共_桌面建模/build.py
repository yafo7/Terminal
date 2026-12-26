"""Blender 5.3 / Terminal OK. Run with --factory-startup --background.
-- 03 04 ... [--final] [--replace]   See README. No Steam data needed.
"""
import bpy, math, sys, random, os, json, time
from pathlib import Path
from math import pi,sin,cos,radians as rad
from mathutils import Vector,Quaternion
here=Path(__file__).resolve().parent
base=here.parent/'幕0_场景1_3D桌面'
refs=here.parents[2]/'docs/design/references/stories-untold'
folders={"10":"幕0_场景8_蓝光终端","01":"幕0_场景1_3D桌面","02":"幕0_场景2_录像带","03":"幕0_场景3_实验终端","04":"幕0_场景4_实验舱","05":"幕0_场景3_实验终端","06":"幕0_场景3_实验终端","07":"幕0_场景5_无线电台","08":"幕0_场景6_录音室","09":"幕0_场景7_缩微阅读器"}
folders['11']='幕0_场景9_蓝调画室'
args=sys.argv[sys.argv.index('--')+1:]
if not bpy.app.background or bpy.data.filepath: raise RuntimeError('Use background factory startup only')
final='--final' in args
ids=[i for i in args if i in folders and i!='01']
def run(name):exec(compile((here/name).read_text(encoding='utf-8-sig'),name,'exec'),globals())
def init():
    global D,S
    bpy.ops.wm.read_factory_settings(use_empty=True)
    D=bpy.data;S=bpy.context.scene
    bpy.context.preferences.filepaths.save_version=0
    S.name=folders[ID]+'  ·  '+ID
    random.seed(375)
    S.render.engine='CYCLES'
    cy=bpy.context.preferences.addons['cycles'].preferences
    for api in ['OPTIX','CUDA']:
        try:
            cy.compute_device_type=api
            dev=cy.get_devices_for_type(api)
            if not any(d.type==api for d in dev):continue
            for d in dev:d.use=d.type==api
            S.cycles.device='GPU';break
        except (TypeError,RuntimeError):pass
    try:S.render.compositor_device='GPU'
    except (AttributeError,TypeError): pass
    S.render.resolution_x=2304 if final else 960
    S.render.resolution_y=1008 if final else 420
    S.render.resolution_percentage=100
    S.render.image_settings.color_mode='RGB';S.render.image_settings.compression=26
    S.cycles.samples=40 if final else 6;S.cycles.use_denoising=True
    S.cycles.max_bounces=5;S.cycles.diffuse_bounces=3;S.cycles.glossy_bounces=2
    S.cycles.sample_clamp_indirect=3;S.cycles.adaptive_threshold=.017
    S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast'
    S.world=D.worlds.new('Night');S.world.use_nodes=True
    bg=next(n for n in S.world.node_tree.nodes if n.type=='BACKGROUND')
    bg.inputs[0].default_value=(.028,.038,.057,1);bg.inputs[1].default_value=.43
    S['reference']='Terminal OK / studio' if ID=='11' else next(refs.glob(ID+'-*.png')).name
    S['asset_study']='Terminal OK / fixed viewpoint study'
def optics():
    nt=D.node_groups.new('Optical diffusion','CompositorNodeTree')
    S.compositing_node_group=nt
    nt.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    ip=nt.nodes.new('CompositorNodeRLayers')
    gl=nt.nodes.new('CompositorNodeGlare');gl.location=(260,120)
    for key,val in [('Type','Fog Glow'),('Quality','High'),('Threshold',.65),('Size',.49),('Strength',.28 if ID not in ['10','05','06'] else .52),('Saturation',1.07)]:
        gl.inputs[key].default_value=val
    op=nt.nodes.new('NodeGroupOutput');op.location=(560,120)
    nt.links.new(ip.outputs['Image'],gl.inputs['Image']);nt.links.new(gl.outputs['Image'],op.inputs['Image'])
    S.render.use_compositing=True
def save():
    for a in bpy.context.screen.areas if bpy.context.screen else []:
        if a.type=='VIEW_3D':
            space=a.spaces.active;space.region_3d.view_perspective='CAMERA'
            space.overlay.show_overlays=False;space.shading.color_type='MATERIAL'
    for im in D.images:
        if im.source=='FILE' and im.users and not im.packed_file:im.pack()
    S.render.filepath='//'+ID+'.png'
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(ID+'.blend')),compress=True,relative_remap=True)
def export():
    # Supply portable PBR fallbacks for procedural relief. The Cycles lighting rig stays in Blender.
    if ID=='10':D.objects.remove(D.objects['Atmosphere bounds'],do_unlink=True)
    if ID=='11':
        for o in list(S.objects):
            if o.get('bake_only'):D.objects.remove(o,do_unlink=True)
    for m in D.materials:
        if not m.use_nodes:continue
        n=bs(m);t=m.node_tree
        if n.inputs['Base Color'].is_linked and n.inputs['Base Color'].links[0].from_node.type!='TEX_IMAGE':
            img=next((i for i in t.nodes if i.type=='TEX_IMAGE' and i.image.colorspace_settings.name=='sRGB'),None)
            if img:t.links.new(img.outputs[0],n.inputs['Base Color'])
            else:t.links.remove(n.inputs['Base Color'].links[0])
        for a in ('Normal','Roughness'):
            if n.inputs[a].is_linked and n.inputs[a].links[0].from_node.type!='NORMAL_MAP':t.links.remove(n.inputs[a].links[0])
    bpy.ops.export_scene.gltf(filepath=str(out/(ID+'.glb')),export_cameras=True,export_extras=True,export_apply=True,export_yup=True,export_image_format='AUTO',export_animations=False,export_lights=False,export_materials='EXPORT',export_texcoords=True,export_normals=True,export_draco_mesh_compression_enable=False)
    print('OK exported',ID,flush=True)
for ID in ids:
    out=here.parent/folders[ID]
    out.mkdir(exist_ok=True)
    if final and '--replace' not in args and any((out/(ID+ext)).exists() for ext in ['.blend','.glb','.png']):
        raise FileExistsError('Refusing to overwrite '+ID)
    print('MODELLING',ID,flush=True)
    init();run('forms.py');run('gear.py')
    run({'02':'cassette.py','03':'lab.py','04':'chamber.py','05':'lab.py','06':'lab.py','07':'radio.py','08':'tape.py','09':'reader.py','10':'blue.py','11':'studio.py'}[ID])
    optics()
    if final:save()
    print('OBJECTS',len(S.objects),S.cycles.device,flush=True)
    S.render.filepath=str(out/((ID if final else 'preview-'+ID)+'.png'))
    bpy.ops.render.render(write_still=True)
    if final:export()
