"""Build the two views in one coordinate system. Run in Blender MCP or in a factory process."""
from pathlib import Path
import bpy, json, math, sys
from math import sin, cos, pi, radians as rad
from mathutils import Vector, Matrix

R=Path(__file__).resolve().parent
H=R.parent/'00_公共_桌面建模'
D=bpy.data
if bpy.app.background:
    assert not D.filepath
    bpy.ops.wm.open_mainfile(filepath=str(R.parent/'幕0_场景1_3D桌面/Desk.blend'),load_ui=False,use_scripts=False)
S=bpy.context.scene
assert S.get('desk_study') and not S.get('investigator')
S.name='Room · 01 + 12'
S['investigator']=True

def read(script):
    return (H/script).read_text(encoding='utf-8-sig')
# Reuse the room's existing timber and the fabrication tools used by the recording studio.
forms=read('forms.py')
exec(forms[:forms.index('walnut=wood(')]+forms[forms.index('def geo('):])
exec(read('gear.py').split('iron=enamel(')[0])
lighting=read('web_lighting.py')
exec(lighting[lighting.index('def desk_lamp('):lighting.index('def lights(')])
walnut,veneer,wallmat,oak=[D.materials[key] for key in ('Varnished desk','Dark walnut casing','Honey ash • panelling','Edges • aged wood')]
desk_lamp(S)
front=S.camera
# Original fixed desktop camera, same sensor, same origin, only heading changes.
assert (front.location-Vector((0,-2.6,.435))).length<.00001
G=front.users_collection[0]
right=link('Archive camera',front.data.copy(),front.location.copy(),None,(pi/2,0,-pi/2))
S['desk_camera']=front.name
S['archive_camera']=right.name
S['turn_right_degrees']=90
def still_texture(name,source,power):
    m=mat(name,'ffffff',.49)
    tx=inode(m,R/source,-510,170)
    tx.image.pack()
    n=bs(m)
    for k in ('Base Color','Emission Color'):
        m.node_tree.links.new(tx.outputs[0],n.inputs[k])
    n.inputs['Emission Strength'].default_value=power
    n.inputs['Specular IOR Level'].default_value=.16
    return m
# Make both prints face the lens. Keep source aspect, letting the mat crop only excess paper.
for i,(src,x,y,w,h,sx,sz,power) in enumerate([
        ('snow.jpg',.990,.607,1259,861,1.16,1.34,.235),
        ('flowers.jpg',1.338,.600,1080,1920,.967,1.288,.48)]):
    p=S.objects['Portrait '+str(i)]
    p.location=(x,y,.007)
    p.rotation_euler=(-.222,0,-.24 if not i else -.32)
    p.scale=(sx,1,sz)
    o=next(a for a in p.children if a.name.startswith('Family print'))
    o.active_material=still_texture('Photo / '+src,src,power)
    o['artwork']='photo-'+str(i+1)
    r=(o.dimensions.x*sx)/(o.dimensions.z*sz)/(w/h)
    du,dv=min(1,r)*.5,min(1,1/r)*.5
    for loop in o.data.loops:
        v=o.data.vertices[loop.vertex_index].co
        o.data.uv_layers.active.data[loop.index].uv=(.5+math.copysign(du,v.x),.5+math.copysign(dv,v.z))
S.objects['Mug'].location.x=.583

# Cotton fibre, slight set in the corners, laminated edge. One paper mesh, no lettering geometry.
group('10 / Calling card')
card=part('Sakura calling card',(-.077,-.220,.00026),rot=(0,0,rad(9)))
design=json.loads((R/'card.json').read_text(encoding='utf-8-sig'))
for k,v in design.items():card[k]=v
stock=grain(mat('Cotton / cut edge','b98f65',.8),1350,.000048)
paper=grain(mat('Cotton / Sakura','f6ddbd',.79),3100,.000056)
paper['portable_tint']=[.934,.772,.598,1.]
t=paper.node_tree
ink=inode(paper,R/'impression.png',-1110,590)
ink.image.pack()
ink.label='Editable letterpress / card.json'
uv=next(n for n in t.nodes if n.type=='TEX_COORD')
def node(kind,x,y):
    o=t.nodes.new('ShaderNode'+kind)
    o.location=(x,y)
    return o
noise=node('TexNoise',-1150,1000)
noise.inputs['Scale'].default_value=203
noise.inputs['Detail'].default_value=7
t.links.new(uv.outputs['UV'],noise.inputs[0])
hue=node('ValToRGB',-890,1000)
for e,x,c in zip(hue.color_ramp.elements,(.27,.73),('e5c9a6','fff1d8')):
    e.position=x
    e.color=(*rgb(c),1)
t.links.new(noise.outputs[0],hue.inputs[0])
edge=node('Attribute',-1060,1320)
edge.attribute_name='Patina'
tint=node('MixRGB',-560,1080)
t.links.new(edge.outputs[2],tint.inputs[0])
t.links.new(hue.outputs[0],tint.inputs[1])
tint.inputs[2].default_value=(*rgb('ad7642'),1)
mix=node('MixRGB',-260,610)
mix.blend_type='MULTIPLY'
mix.inputs[0].default_value=1
t.links.new(tint.outputs[0],mix.inputs[1])
t.links.new(ink.outputs[0],mix.inputs[2])
t.links.new(mix.outputs[0],bs(paper).inputs['Base Color'])
bs(paper).inputs['Specular IOR Level'].default_value=.21
# Slight debossing in the ink and separate unprinted back.
imprint=node('Bump',-215,-390)
imprint.inputs['Strength'].default_value=.23
imprint.inputs['Distance'].default_value=.000058
normal=bs(paper).inputs['Normal']
t.links.new(normal.links[0].from_socket,imprint.inputs['Normal'])
t.links.new(ink.outputs[0],imprint.inputs['Height'])
t.links.new(imprint.outputs[0],normal)
def samples(n):
    return [0,.002,.006,.012]+[i/n for i in range(1,n)]+[.988,.994,.998,1]
xs=samples(36)
ys=samples(24)
v=[];q=[];f=[];density=[]
for j,b in enumerate(ys):
    for i,a in enumerate(xs):
        l=len(v)
        z=.00185*(1-b)**5*a**4+.00049*(2*b-1)**4+.00027*(2*a-1)**4
        v.append(((a-.5)*.298,(b-.5)*.172,z+.00168))
        q.append((a,b))
        density.append(.46*math.exp(-min(a,1-a,b,1-b)*203)*(.85+.15*sin(l*8.33)))
        if i*j:f.append((l-1-len(xs),l-len(xs),l,l-1))
sheet=geo('Printed vellum',v,f,(0,0,0),paper,card,q,smooth=True)
sheet['artwork']='calling-card'
sheet.data.materials.append(stock)
attr=sheet.data.attributes.new('Patina','FLOAT','POINT')
for a,val in zip(attr.data,density):a.value=val
solid=sheet.modifiers.new('Board thickness','SOLIDIFY')
solid.thickness=.00168
solid.material_offset=1
solid.material_offset_rim=1
bevel(sheet,.00026,3)


# RIGHT WALL
group('11 / Recording room • shell')
wallroot=part('Right wall',(0,-2.6,0),rot=(0,0,-pi/2))
# Reuse the recording room finishes without its framed print.
names=['Wall','Floor','Wall trim']
with D.libraries.load(str(R.parent/'幕0_场景6_录音室/08.blend')) as (a,b):
    b.objects=names[:]
for k,o in zip(names,b.objects):
    G.objects.link(o)
    o.parent=wallroot
    o.name='Archive / '+k
    if k=='Wall':
        o.location=(1.44,6.32,.636)
        o.dimensions=(10.06,.132,3.5)
        plaster=o.active_material
    elif k=='Floor':
        o.location=(1.397,2.2,-.7025)
        o.dimensions=(10.54,9.4,.105)
        floor=o
    elif k=='Wall trim':
        trim=o
        o.location=(-2.50,6.23,.68)
for xx in [-1.86,-.596,.596,1.86,2.5,3.8]:
    t=trim.copy()
    G.objects.link(t)
    t.location.x=xx
shadow=mat('Archive / seam','101317',.61)
skirt=enamel('Archive / skirting','263133',.27,.54)
B('Black baseboard',(1.44,6.21,-.576),(10.05,.056,.143),skirt,.005,wallroot)
B('Moulding',(1.44,6.204,-.493),(10.05,.072,.019),skirt,.003,wallroot)
# Complete the corner in the sweep between the two views.
B('Corner wall',(-3.589,4.12,.7),(.11,4.39,3.7),plaster,.004,wallroot)
B('Corner skirting',(-3.51,4.12,-.576),(.06,4.4,.143),skirt,.003,wallroot)
for j in range(7):
    B('Return trim',(-3.516,2.185+.648*j,.65),(.042,.021,2.95),skirt,.003,wallroot)
B('Wood end post',(-3.485,2.19,.51),(.162,.121,2.91),veneer,.003,wallroot)
for x in [-1.746,1.746]:
    for y in [.678,-.26]:
        B('Desk post',(x,y,-.361),(.101,.104,.574),veneer,.008)
# Match the five drawers of the recording room, with folded steel fronts and formed pulls.
steel=enamel('Gunmetal powder coat','444e50',.46,.39)
faceMat=enamel('Baked enamel / graphite','4a5458',.38,.391)
rim=enamel('Lacquered steel','32393e',.52,.31)
bright=mat('Brushed nickel','b5b3a1',.268,.81)
brass=mat('Tarnished brass','aa835a',.312,.79)
chrome=mat('Bent steel','837f73',.28,.86)
linen=grain(mat('Index / untouched','c5b594',.78),1180,.00009)
cool=grain(mat('Index / unfaded','aeb8b6',.8),1050,.00009)
frontward=(pi/2,0,0)
for index,x in enumerate((-1.637,-.949,.949,1.637),1):
    group('12.'+str(index)+' / Metal filing cabinet')
    cabinet=part('Cabinet '+str(index),(x,5.866,-.65),wallroot)
    cabinet['bank']=1 if index<3 else 2
    B('Recessed plinth',(0,.018,.049),(.61,.628,.098),rim,.008,cabinet)
    B('Welded steel carcass',(0,0,1.026),(.674,.681,1.924),steel,.013,cabinet,seg=5)
    B('Cabinet crown',(0,0,1.99),(.682,.688,.039),steel,.008,cabinet)
    B('Dark reveal',(0,-.34,1.019),(.622,.008,1.841),shadow,.005,cabinet)
    for side in [-1,1]:
        B('Folded stile',(.32*side,-.341,1.024),(.025,.023,1.874),steel,.006,cabinet)
        B('Side seam',(.337*side,.289,1.026),(.003,.006,1.863),rim,.001,cabinet)
    C('Lock bezel',(.257,-.348,1.956),.021,.012,bright,cabinet,frontward)
    C('Cylinder',(.257,-.355,1.956),.015,.003,brass,cabinet,frontward)
    B('Keyway',(.257,-.357,1.956),(.004,.002,.016),shadow,.0004,cabinet)
    for i in range(5):
        z=.287+.365*i
        drawer=part('Drawer %d.%d'%(index,5-i),(0,-.35,z),cabinet)
        drawer['travel_axis']='-Y'
        B('Drawer front',(0,0,0),(.605,.031,.353),faceMat,.009,drawer,seg=4)
        B('Formed reveal',(0,-.015,.003),(.577,.006,.326),steel,.003,drawer)
        B('Inset field',(0,-.017,.003),(.559,.006,.312),faceMat,.003,drawer)
        # Four folded lips, independent insert and two peened studs.
        tag=part('Label holder %d.%d'%(index,5-i),(0,-.022,.065),drawer)
        B('Label recess',(0,0,0),(.213,.006,.079),rim,.002,tag)
        B('Blank slip',(0,-.004,0),(.185,.002,.056),linen if index<=2 else cool,.0008,tag)
        for sign in (-1,1):
            B('Bead',(0,-.008,.032*sign),(.198,.012,.008),chrome,.002,tag)
            B('Punched rim',(.099*sign,-.006,0),(.017,.009,.074),chrome,.002,tag)
            C('Rivet',(.099*sign,-.011,0),.0042,.004,bright,tag,frontward,N=16)
            xx=.10*sign
            B('Handle foot',(xx,-.026,-.052),(.037,.012,.057),rim,.003,drawer)
            B('Pull flange',(xx,-.035,-.052),(.033,.019,.049),chrome,.005,drawer)
            C('Boss',(xx,-.054,-.052),.013,.036,bright,drawer,frontward,N=24)
            C('Screw head',(xx,-.046,-.036),.004,.004,brass,drawer,frontward,N=16)
        # Smooth corners and straight grip on the handle.
        points=[]
        for j in range(9):
            a=pi*j/16
            points.append((-.083-.017*cos(a),-.063-.017*sin(a),-.052))
        points+= [(-a,b,c) for a,b,c in reversed(points)]
        L('Bail',points,.0105,bright,drawer)
        C('Grip',(0,-.08,-.052),.012,.139,chrome,drawer,(0,pi/2,0),N=24)
group('13 / Archive lighting')
# Constrain illumination to the right wall. From this camera the desk is on the left.
def soft(label,loc,aim,power,col,w,h):
    lamp=area(label,loc,aim,power,col,w,h)
    lamp.parent=wallroot
    return lamp
soft('Frosted ceiling',(-.36,4.90,1.798),(.12,5.64,.31),32,'a5cddd',2.23,.36)
soft('Window through blinds',(2.53,4.46,1.42),(.85,5.64,.42),42,'96c6db',.38,1.25)
soft('Desk reflection',(-2.645,4.2,.61),(-1.12,5.62,.34),27,'ffab76',.51,1.25)
soft('Bounce from floor',(.16,3.105,.163),(0,5.56,.216),14,'abc3d3',2.71,1.37)
soft('Wall wash',(0,5.8,1.592),(0,6.244,.64),11,'92bfcd',1.15,.204)
soft('Dusk on return',(-2.75,3.57,1.75),(-3.5,4.40,.2),5,'779db0',1.39,.426)
S.render.resolution_x=2880
S.render.resolution_y=1282
S.render.resolution_percentage=100
S.cycles.samples=52
S.cycles.adaptive_threshold=.013
S.render.filepath='//01.png'
S.camera=front
bpy.context.view_layer.update()
assert len([o for o in S.objects if o.get('bank')])==4
assert len([o for o in S.objects if o.get('travel_axis')])==20
assert (right.matrix_world.translation-front.matrix_world.translation).length<.0001
assert abs((front.matrix_world.to_3x3()@Vector((0,0,-1))).dot(right.matrix_world.to_3x3()@Vector((0,0,-1))))<.00001
# Finish the corner and set the display's offline proof to the same terminal as the web page.
group('14 / Cornice')
B('Ceiling',(2.2,-2.6,1.904),(9,11,.094),plaster,.003)
B('Ceiling rail',(4.23,.865,1.814),(4.1,.112,.088),skirt,.005)
B('Ceiling return',(6.16,-2.6,1.814),(.103,7.01,.088),skirt,.005)
crt=S.objects['CRT_Display']
phosphor=crt.active_material
tx=next(n for n in phosphor.node_tree.nodes if n.type=='TEX_IMAGE')
tx.image=D.images.load(str(R/'terminal.png'),check_existing=True)
tx.image.pack()
bs(phosphor).inputs['Emission Strength'].default_value=1.82
for loop in crt.data.loops:
    pos=crt.data.vertices[loop.vertex_index].co
    u,v=pos.x/.792,pos.z/.586
    d=1+.104*(u*u+v*v)
    crt.data.uv_layers.active.data[loop.index].uv=(.5+d*u,.5+d*v)
front.data.clip_end=right.data.clip_end=60
exec(compile((R/'archive.py').read_text(encoding='utf-8'), 'archive.py', 'exec'))
exec(compile((R/'clock.py').read_text(encoding='utf-8'), 'clock.py', 'exec'))
editor=D.texts.new('Card Typography.py')
editor.write((R/'typography.py').read_text(encoding='utf-8-sig'))
for area_ui in bpy.context.screen.areas if bpy.context.screen else []:
    if area_ui.type=='VIEW_3D':
        area_ui.spaces.active.region_3d.view_perspective='CAMERA'
        area_ui.spaces.active.overlay.show_overlays=False
    if area_ui.type=='TEXT_EDITOR':area_ui.spaces.active.text=editor
S.render.filepath='//01.png'
bpy.context.view_layer.update()
# Write a regular editable .blend with a camera viewport, not a library-only .blend.
def save_room():
    import runpy
    runpy.run_path(str(R.parent/'00_公共_桌面建模'/'interaction_pivots.py'))['prepare'](S)
    prev=bpy.context.preferences.filepaths.save_version
    bpy.context.preferences.filepaths.save_version=0
    try:
        bpy.ops.wm.save_as_mainfile(filepath=str(R/'Room.blend'),copy=True,compress=True,relative_remap=True)
    finally:
        bpy.context.preferences.filepaths.save_version=prev
save_room()
print('ROOM SAVED',len(S.objects))

