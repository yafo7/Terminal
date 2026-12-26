"""Bake the studio's portable materials on a UV swatch in background Blender."""
import bpy,runpy,sys
from pathlib import Path
assert bpy.app.background and not bpy.data.filepath
folder=Path(__file__).resolve().parent
maps=folder/'maps'
maps.mkdir(exist_ok=True)
s=bpy.context.scene
try:s.render.engine='CYCLES'
except TypeError:raise
runpy.run_path(str(folder.parent/'00_公共_桌面建模/web_lighting.py'))['select_device'](s)
s.cycles.samples=2
s.render.bake.margin=0
bpy.ops.mesh.primitive_plane_add(size=1)
swatch=bpy.context.object
swatch.data.materials.append(bpy.data.materials.new('Swatch'))

def node(kind):return tree.nodes.new('ShaderNode'+kind)
def plug(target,value):
    if isinstance(value,bpy.types.NodeSocket):tree.links.new(value,target)
    else:target.default_value=value
def op(kind,a,b):
    n=node('Math');n.operation=kind
    plug(n.inputs[0],a);plug(n.inputs[1],b)
    return n.outputs[0]
def add(*args):
    result=args[0]
    for a in args[1:]:result=op('ADD',result,a)
    return result
def gain(x,k):return op('MULTIPLY',x,k)
def noise(scale,d=5,warp=.12,p=None):
    n=node('TexNoise')
    plug(n.inputs[0],uv if p is None else p)
    for k,v in [('Detail',d),('Scale',scale),('Distortion',warp),('Roughness',.63)]:plug(n.inputs[k],v)
    return n.outputs[0]
def ramp(x,points):
    n=node('ValToRGB');r=n.color_ramp;r.elements.remove(r.elements[1])
    for j,(pos,col) in enumerate(points):
        e=r.elements.new(pos) if j else r.elements[0]
        e.position=pos
        e.color=tuple(((int(col[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1,)
    plug(n.inputs[0],x)
    return n.outputs[0]
def cracks(scale,amount):
    v=node('TexVoronoi');v.feature='DISTANCE_TO_EDGE'
    plug(v.inputs[0],distorted);plug(v.inputs['Scale'],scale)
    return op('MAXIMUM',0,add(1,gain(v.outputs['Distance'],-amount)))
def bake(name,w,h,color,height,depth):
    shader=node('BsdfPrincipled')
    b=node('Bump')
    plug(b.inputs['Height'],height);plug(b.inputs['Distance'],depth)
    plug(shader.inputs['Normal'],b.outputs[0])
    light=node('Emission');plug(light.inputs[0],color)
    output=node('OutputMaterial')
    tx=node('TexImage')
    tree.nodes.active=tx
    for suffix,source,kind in [('color',light,'EMIT'),('normal',shader,'NORMAL')]:
        img=bpy.data.images.new(name+'_'+suffix,width=w,height=h,alpha=False)
        if kind=='NORMAL':img.colorspace_settings.name='Non-Color'
        tx.image=img
        plug(output.inputs[0],source.outputs[0])
        bpy.ops.object.bake(type=kind)
        img.filepath_raw=str(maps/(name+'_'+suffix+'.png'))
        img.save()
        print('Baked',img.filepath_raw,flush=True)

for label in (('paper',) if '--paper' in sys.argv else ('wax','ash','hide','paper')):
    mat=swatch.data.materials[0]
    mat.use_nodes=True
    tree=mat.node_tree;tree.nodes.clear()
    uv=node('TexCoord').outputs['UV']
    xy=node('SeparateXYZ');plug(xy.inputs[0],uv)
    grain=node('VectorMath');grain.operation='MULTIPLY'
    plug(grain.inputs[0],uv);plug(grain.inputs[1],(.062,1,1))
    warp=node('TexNoise');plug(warp.inputs[0],uv);plug(warp.inputs['Scale'],13)
    distort=node('VectorMath');distort.operation='SCALE'
    plug(distort.inputs[0],warp.outputs['Color']);plug(distort.inputs['Scale'],.014)
    plus=node('VectorMath');plus.operation='ADD'
    plug(plus.inputs[0],uv);plug(plus.inputs[1],distort.outputs[0])
    distorted=plus.outputs[0]
    if label=='paper':
        # One atlas for the four stocks. Edge browning follows each scrap's UVs.
        x,y=xy.outputs[:2]
        margins=[]
        for pos in (x,y):
            q=op('FRACT',gain(pos,2),0)
            margins.append(op('MINIMUM',q,add(1,gain(q,-1))))
        d=op('MINIMUM',*margins)
        irregular=add(d,gain(noise(25,4,.7),.105),-.0525)
        aged=op('MAXIMUM',0,add(1,gain(irregular,-8.5)))
        worn=op('MAXIMUM',0,add(1,gain(d,-46)))
        spots=op('MAXIMUM',0,add(noise(139,2),-.70))
        pulp=add(gain(noise(9,5,.7),.43),gain(noise(37),.26),gain(noise(340,2),.31))
        base=add(.045,gain(op('GREATER_THAN',x,.5),-.102),gain(op('GREATER_THAN',y,.5),.19))
        tone=add(pulp,base,gain(aged,-.138),gain(worn,-.128),gain(spots,-.82))
        color=ramp(tone,[(.08,'623323'),(.285,'98603c'),(.43,'bf905f'),(.54,'dcb585'),
                         (.64,'e4cfa9'),(.74,'eee0c5'),(.91,'f5eedf')])
        height=add(gain(noise(16),.56),gain(noise(340,2),.047),gain(aged,.18),gain(worn,-.067))
        bake(label,768,1024,color,height,.0024)
    elif label=='wax':
        rim=0
        for channel in xy.outputs[:2]:
            dist=op('MINIMUM',channel,add(1,gain(channel,-1)))
            rim=add(rim,op('MAXIMUM',0,add(1,gain(dist,-25))))
        crease=add(gain(cracks(6,31),.68),gain(cracks(17,18),.32))
        pulp=add(gain(noise(4.6),.28),gain(noise(21),.33),gain(noise(82),.22),gain(noise(440,2),.17))
        signal=add(pulp,gain(rim,-.10),gain(crease,.065),gain(noise(9,4,.9),.1),-.05)
        color=ramp(signal,[(.28,'754928'),(.405,'946235'),(.50,'ad7944'),(.59,'bc8b55'),(.71,'d0a671')])
        height=add(gain(noise(12),.86),gain(noise(72),.27),gain(noise(460),.043),gain(crease,-.064))
        bake(label,1024,1536,color,height,.0037)
    elif label=='ash':
        fibre=add(gain(noise(39,4,.09,grain.outputs[0]),.52),gain(noise(163,3,.15,grain.outputs[0]),.36),
                  gain(noise(380,2),.12))
        color=ramp(fibre,[(.28,'b78e64'),(.42,'dfbd8c'),(.52,'edd3a7'),(.67,'f8e6c5')])
        bake(label,1024,512,color,fibre,.00062)
    else:
        pores=cracks(95,6)
        hide=add(gain(noise(4),.39),gain(noise(19),.27),gain(noise(226,3),.34),gain(pores,-.094))
        color=ramp(hide,[(.25,'291714'),(.42,'43241b'),(.53,'593327'),(.68,'875740')])
        bake(label,768,1024,color,add(hide,gain(pores,-.43)),.0017)
