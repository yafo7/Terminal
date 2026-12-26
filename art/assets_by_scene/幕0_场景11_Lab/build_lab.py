"""Isolated Blender builder. -- 13 14 15 for small proofs, -- save to write Lab.blend."""
import bpy, random, math, sys, tempfile
from math import pi,sin,cos,radians as rad
from mathutils import Matrix,Vector,Quaternion
from pathlib import Path
import numpy as np

here=Path(__file__).resolve().parent
shared=here.parent/'00_公共_桌面建模'
base=here.parent/'幕0_场景1_3D桌面'
refs=here.parents[2]/'docs/design/references/stories-untold'
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
assert bpy.app.background and not bpy.data.filepath
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
D=bpy.data
S=bpy.context.scene
S.name='Lab · 13 / 14 / 15'
S.render.engine='CYCLES'
S.render.resolution_percentage=100
S.render.image_settings.color_mode='RGB'
S.cycles.max_bounces=5
S.cycles.glossy_bounces=2
S.cycles.diffuse_bounces=3
S.cycles.sample_clamp_indirect=3
S.cycles.use_denoising=True
S.view_settings.view_transform='AgX'
S.view_settings.look='AgX - Medium High Contrast'
S.world=D.worlds.new('Lab dusk')
S.world.color=(.011,.019,.029)
random.seed(7419)
def run(path):
    exec(compile(path.read_text(encoding='utf8'),str(path),'exec'),globals())

ID='07'
run(shared/'forms.py')
run(shared/'gear.py')
run(shared/'radio.py')
mainCam=S.camera
mainCam.name='CAM 13'
mainCam.location=(-.012,-2.705,.739)
mainCam.rotation_euler=(Vector((-.012,0,.416))-mainCam.location).to_track_quat('-Z','Y').to_euler()
mainCam.data.dof.use_dof=False
def asset(name,code,pos=(0,0,0),rot=None,parent=None):
    root=part(name,pos,parent,rot)
    root['library_id']='M-%03d'%code
    return root

def pad(name,col,glow):
    m=mat(name,col,.44)
    bs(m).inputs['Emission Color'].default_value=(*rgb(col),1)
    bs(m).inputs['Emission Strength'].default_value=glow
    return m

def surface(name,size,loc,p,m,tag):
    w,h=size
    ob=geo(name,[(-w/2,0,-h/2),(w/2,0,-h/2),(w/2,0,h/2),(-w/2,0,h/2)],[(0,1,2,3)],loc,m,p,[(0,0),(1,0),(1,1),(0,1)])
    ob['surface']=tag
    return ob

def optics():
    nt=D.node_groups.new('Lab / halation','CompositorNodeTree')
    S.compositing_node_group=nt
    nt.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    ip=nt.nodes.new('CompositorNodeRLayers')
    gl=nt.nodes.new('CompositorNodeGlare')
    for key,val in [('Type','Fog Glow'),('Quality','High'),('Threshold',.78),('Size',.50),('Strength',.23),('Saturation',1.05)]:
        gl.inputs[key].default_value=val
    op=nt.nodes.new('NodeGroupOutput')
    nt.links.new(ip.outputs['Image'],gl.inputs['Image'])
    nt.links.new(gl.outputs['Image'],op.inputs['Image'])
    S.render.use_compositing=True
optics()
run(here/'bench.py')
ID='14'
# Level lens shift keeps the sheet square while retaining a view of the keys and desk.
workCam=shot((-1.734,-3.85,1.01),(-1.734,0,1.01),3.69)
workCam.data.lens=mainCam.data.lens
workCam.data.shift_y=(.565-workCam.location.z)*workCam.data.lens/(-workCam.location.y*workCam.data.sensor_width)
bpy.context.view_layer.update()
if 'save' in args or '15' in args:
    run(here/'shelves.py')
S.camera=mainCam
S['lab']=True
for o in S.objects:
    if o.type=='CAMERA':
        o['set']=int(o.name[-2:])
        o.data.lens=mainCam.data.lens
        o.data.dof.use_dof=False
sides=[13,14,15]
S.render.resolution_x=2688
S.render.resolution_y=1176
S.cycles.samples=32
S.cycles.adaptive_threshold=.018
S.render.filepath='//13.png'
bpy.context.view_layer.update()
print('Lab',len(S.objects),'objects',flush=True)
import runpy
runpy.run_path(str(here.parent/'00_公共_桌面建模'/'interaction_pivots.py'))['prepare'](S)
if 'save' in args:
    for im in D.images:
        if im.users and not im.packed_file and im.type=='IMAGE':im.pack()
    for a in bpy.context.screen.areas if bpy.context.screen else []:
        if a.type=='VIEW_3D':
            space=a.spaces.active;space.region_3d.view_perspective='CAMERA'
            space.overlay.show_overlays=False;space.shading.color_type='MATERIAL'
    bpy.ops.wm.save_as_mainfile(filepath=str(here/'Lab.blend'),compress=True,relative_remap=True)
if any(i.isdigit() for i in args):
    cy=bpy.context.preferences.addons['cycles'].preferences
    for api in ['OPTIX','CUDA']:
        try:
            cy.compute_device_type=api
            ds=cy.get_devices_for_type(api)
            if not any(d.type==api for d in ds):continue
            for d in ds:d.use=d.type==api
            S.cycles.device='GPU';break
        except (TypeError,RuntimeError):pass
    S.render.resolution_x=1344;S.render.resolution_y=588
    S.cycles.samples=5;S.cycles.adaptive_threshold=.075
    for i in args:
        if not i.isdigit():continue
        S.camera=S.objects['CAM '+i]
        S.render.filepath=str(Path(tempfile.gettempdir())/('lab-'+i+'.png'))
        bpy.ops.render.render(write_still=True)
