"""Standalone Studio set 16. Run in a fresh Blender document, or via Blender MCP."""
import bpy, math, random, sys
from pathlib import Path
from math import pi,sin,cos,radians as rad
from mathutils import Vector,Quaternion

out=Path(__file__).resolve().parent
here=out.parent/'00_公共_桌面建模'
base=out.parent/'幕0_场景1_3D桌面'
D=bpy.data
S=bpy.context.scene
ID='16'
R=random.Random(126)
def run(path):
    exec(compile(path.read_text(encoding='utf-8-sig'),str(path),'exec'),globals())

def prepare():
    if S.get('atelier_source')!=str(out):
        if D.filepath or D.is_dirty or set(D.objects.keys())-{'Camera','Cube','Light'}:
            raise RuntimeError('Start in an empty Blender document')
    elif D.is_dirty or any(not o.get('atelier_owned') for o in S.objects):
        raise RuntimeError('Studio has additional objects. Use a fresh document.')
    for obj in list(S.objects): D.objects.remove(obj,do_unlink=True)
    for c in list(S.collection.children):D.collections.remove(c)
    D.orphans_purge(do_recursive=True)
    S.name='Studio | Rain on the glass'
    S['atelier_source']=str(out)
    S.render.engine='CYCLES'
    prefs=bpy.context.preferences.addons['cycles'].preferences
    for api in ['OPTIX','CUDA']:
        try:
            prefs.compute_device_type=api
            devices=prefs.get_devices_for_type(api)
            if any(d.type==api for d in devices):
                for d in devices:d.use=d.type==api
                S.cycles.device='GPU'
                break
        except (TypeError,RuntimeError):pass
    S.render.resolution_x=2688;S.render.resolution_y=1512
    S.render.resolution_percentage=100
    S.render.image_settings.file_format='PNG'
    S.render.image_settings.color_mode='RGB'
    S.cycles.samples=64;S.cycles.use_denoising=True
    S.cycles.max_bounces=6;S.cycles.transparent_max_bounces=8
    S.cycles.sample_clamp_indirect=4;S.cycles.adaptive_threshold=.012
    S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast'
    S.world=D.worlds.new('Rain light')
    S.world.use_nodes=True
    n=next(v for v in S.world.node_tree.nodes if v.type=='BACKGROUND')
    n.inputs[0].default_value=(.47,.61,.77,1);n.inputs[1].default_value=.22
    S.render.fps=24;S.frame_start=1;S.frame_end=289;S.frame_set(1)

def beam(name,a,b,w,d,m,P=None,r=.003):
    v=Vector(b)-Vector(a)
    return B(name,(Vector(a)+Vector(b))*.5,(w,d,v.length),m,r,P,v.to_track_quat('Z','Y').to_euler(),swap=True)
def asset(name,index,pos=(0,0,0),parent=None,rot=None):
    obj=part(name,pos,parent,rot)
    obj['library_id']=f'M-{index:03}'
    return obj
def fabric(name,hue,sheen=.11):
    m=grain(mat(name,hue,.84),530,.0012)
    bs(m).inputs['Sheen Weight'].default_value=sheen
    return m
def timber(name,kind,tint,rough=.48):
    m=wood(name,kind,tint,rough,.34)
    m['woodUV']=True
    bs(m).inputs['Coat Weight'].default_value=.045
    return m
def swatch(name,key,rough,strength):
    m=mat(name,'ffffff',rough)
    color=inode(m,out/'maps'/(key+'_color.png'),-740,320)
    normal=inode(m,out/'maps'/(key+'_normal.png'),-740,-110,True)
    t=m.node_tree
    nm=t.nodes.new('ShaderNodeNormalMap');nm.location=(-330,-110)
    nm.inputs['Strength'].default_value=strength
    t.links.new(color.outputs[0],bs(m).inputs['Base Color'])
    t.links.new(normal.outputs[0],nm.inputs['Color'])
    t.links.new(nm.outputs[0],bs(m).inputs['Normal'])
    return m
def noise_field(m,scale,scale2,octaves,warp,knots,gradient=None,emit=False):
    """A continuous field in object coordinates with an optional height ramp."""
    t=m.node_tree
    def node(kind,x,y):
        n=t.nodes.new('ShaderNode'+kind);n.location=(x,y);return n
    tc=node('TexCoord',-1560,550)
    vec=node('VectorMath',-1320,510);vec.operation='MULTIPLY'
    vec.inputs[1].default_value=scale
    t.links.new(tc.outputs['Object'],vec.inputs[0])
    field=node('TexNoise',-1090,540)
    for k,v in [('Scale',scale2),('Detail',octaves),('Roughness',.64),('Distortion',warp)]:
        field.inputs[k].default_value=v
    t.links.new(vec.outputs[0],field.inputs[0])
    signal=field.outputs[0]
    if gradient:
        z=node('SeparateXYZ',-1120,875)
        t.links.new(tc.outputs['Generated'],z.inputs[0])
        add=node('Math',-832,800);add.operation='MULTIPLY_ADD'
        t.links.new(z.outputs['Z'],add.inputs[0]);add.inputs[1].default_value=gradient
        t.links.new(signal,add.inputs[2]);signal=add.outputs[0]
    ramp=node('ValToRGB',-515,620);cr=ramp.color_ramp;cr.interpolation='EASE'
    cr.elements.remove(cr.elements[-1])
    for j,(pos,c) in enumerate(knots):
        k=cr.elements.new(pos) if j else cr.elements[0]
        k.position=pos;k.color=(*rgb(c),1)
    t.links.new(signal,ramp.inputs[0])
    n=bs(m)
    t.links.new(ramp.outputs[0],n.inputs['Emission Color' if emit else 'Base Color'])
    if emit:
        n.inputs['Base Color'].default_value=(0,0,0,1)
        n.inputs['Specular IOR Level'].default_value=0
        n.inputs['Emission Strength'].default_value=emit
    return ramp.outputs[0]

def save_master():
    for a in bpy.context.screen.areas if bpy.context.screen else []:
        if a.type=='VIEW_3D':
            sp=a.spaces.active;sp.overlay.show_overlays=False
            sp.region_3d.view_perspective='CAMERA';sp.shading.color_type='MATERIAL'
    for im in D.images:
        if im.source=='FILE' and im.users and not im.packed_file:im.pack()
    S.render.filepath='//16.png'
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'16.blend'),compress=True,relative_remap=True)

prepare()
run(here/'forms.py')
run(here/'gear.py')
cam=shot((0,-3.6,1.08),(0,0,1.40),5.11,0,6.3,(-.4,.15,1.17))
cam.data.dof.aperture_blades=8
try:
    run(out/'window.py')
    run(out/'furniture.py')
    run(out/'equipment.py')
    import runpy
    runpy.run_path(str(out/'interaction.py'))['prepare_studio'](S)
finally:
    for obj in S.objects:obj['atelier_owned']=True
    S.frame_set(1);bpy.context.view_layer.update()
save_master()
print('Studio',len(S.objects),'objects',S.cycles.device)
