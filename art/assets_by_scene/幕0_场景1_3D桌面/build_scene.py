"""Terminal Seven / fixed-camera study. Run in Blender's scripting tab or via MCP.
The scene is isolated, and the working file is never overwritten unless it belongs to this study.
"""
import bpy, math, random, os
from pathlib import Path
from math import pi,sin,cos,radians as rad
from mathutils import Vector,Quaternion
R=Path(__file__).resolve().parent
root=R.parents[2]
out=root/'web/desk3d/public'
ref=root/'docs/design/references/stories-untold/01-home-terminal.png'
random.seed(22)
D=bpy.data
S=bpy.context.scene
if D.filepath and Path(D.filepath).resolve()!=R/'Desk.blend':
    raise RuntimeError('Use a new blank Blender file')
if not S.get('desk_study') and not all(o.name in ['Camera','Cube','Light'] for o in S.objects):
    raise RuntimeError('Use a new blank Blender file')
S['desk_study']=1
S.name='Terminal Seven • 22.05'
for o in list(S.objects):D.objects.remove(o,do_unlink=True)
for c in list(S.collection.children): D.collections.remove(c)
for lib in [D.meshes,D.curves,D.lights,D.cameras,D.materials]:
    for dat in list(lib):
        if not dat.users:lib.remove(dat)
def group(name):
    global G
    G=D.collections.new(name)
    S.collection.children.link(G)
def link(name,data,loc=(0,0,0),parent=None,rot=None):
    o=D.objects.new(name,data)
    G.objects.link(o)
    if parent:o.parent=parent
    o.location=loc
    if rot is not None:o.rotation_euler=rot
    return o
def rgb(h):
    return tuple(((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))
def mat(name,col,rough=.45,metal=0,emit=0):
    m=D.materials.new(name)
    m.use_nodes=True
    n=next(a for a in m.node_tree.nodes if a.type=='BSDF_PRINCIPLED')
    color=(*rgb(col),1)
    n.inputs['Base Color'].default_value=color
    n.inputs['Metallic'].default_value=metal
    n.inputs['Roughness'].default_value=rough
    m.diffuse_color=color
    if emit:
        n.inputs['Emission Color'].default_value=color
        n.inputs['Emission Strength'].default_value=emit
    return m
def bs(m):return next(a for a in m.node_tree.nodes if a.type=='BSDF_PRINCIPLED')
def inode(m,path,x,y,linear=False):
    t=m.node_tree
    n=t.nodes.new('ShaderNodeTexImage');n.location=(x,y)
    n.image=D.images.load(str(path),check_existing=True)
    if linear:n.image.colorspace_settings.name='Non-Color'
    return n
def wood(name,key,tint,rough=.34,strength=.25):
    m=mat(name,tint,rough)
    t=m.node_tree;n=bs(m)
    def tex(tag,y):return inode(m,R/'maps'/(key+'_'+tag+'_2k.jpg'),-960,y,tag in ('rough','nor_gl'))
    diff=tex('col' if key=='fine_grained_wood' else 'diff',440);r=tex('rough',80);normal=tex('nor_gl',-290)
    # Preserve the natural grain and adjust varnish using separate roughness / normal maps
    mix=t.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1;mix.inputs[2].default_value=(*rgb(tint),1);mix.location=(-475,445)
    t.links.new(diff.outputs[0],mix.inputs[1]);t.links.new(mix.outputs[0],n.inputs['Base Color'])
    remap=t.nodes.new('ShaderNodeMapRange');remap.location=(-465,70)
    remap.inputs[3].default_value=rough-.13;remap.inputs[4].default_value=rough+.16
    t.links.new(r.outputs[0],remap.inputs[0]);t.links.new(remap.outputs[0],n.inputs['Roughness'])
    nm=t.nodes.new('ShaderNodeNormalMap');nm.location=(-420,-275);nm.inputs[0].default_value=strength
    t.links.new(normal.outputs[0],nm.inputs['Color']);t.links.new(nm.outputs[0],n.inputs['Normal'])
    n.inputs['Coat Weight'].default_value=.16
    n.inputs['Coat Roughness'].default_value=rough
    return m
def grain(m,scale=350,amp=.006):
    t=m.node_tree
    tc=t.nodes.new('ShaderNodeTexCoord');tc.location=(-1040,200)
    n=t.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=scale;n.location=(-800,200)
    b=t.nodes.new('ShaderNodeBump');b.location=(-450,200)
    b.inputs['Strength'].default_value=.22;b.inputs['Distance'].default_value=amp
    t.links.new(tc.outputs['Object'],n.inputs[0]);t.links.new(n.outputs[0],b.inputs['Height']);t.links.new(b.outputs[0],bs(m).inputs['Normal'])
    return m
def printed(name,glow=0):
    m=mat(name,'ffffff',.48)
    tx=inode(m,ref,-690,300)
    b=bs(m)
    m.node_tree.links.new(tx.outputs[0],b.inputs['Base Color'])
    if glow:
        m.node_tree.links.new(tx.outputs[0],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=glow
    return m
walnut=wood('Varnished desk','wood_table_001','fff3de',.305,.08)
veneer=wood('Dark walnut casing','wood_table_001','c48971',.42,.23)
wallmat=wood('Honey ash • panelling','american_walnut_veneer','e0b9a6',.61,.18)
oak=wood('Edges • aged wood','fine_grained_wood','b59082',.47,.16)
creme=grain(mat('Bone ABS','b9a47f',.50),230,.001)
dark=grain(mat('Graphite ABS','241f20',.49),460,.0006)
grey=grain(mat('Warm grey ABS','31292c',.58),460,.0007)
keymat=mat('Keycap charcoal','242126',.55)
black=mat('Deep gaps','0b090b',.68)
felt=mat('Speaker fabric','130e13',.82)
silver=mat('Aluminium','a8a499',.32,.85)
brass=mat('Brushed champagne','ae8360',.33,.72)
nickel=mat('Oxidised metal','504a45',.36,.64)
red=mat('Paint • cinnabar','de4826',.49)
ivory=mat('Printed type','f3e5ca',.51)
orange=mat('Accent ochre','eaac4e')
accent=mat('Accent turquoise','399a94')
photo=printed('Family photographs',.22)
glass=printed('Phosphor',1.02)
bs(glass).inputs['Roughness'].default_value=.345
bs(glass).inputs['Coat Weight'].default_value=.06
bs(glass).inputs['Specular IOR Level'].default_value=.05
bs(glass).inputs['Coat Roughness'].default_value=.205
def geo(name,verts,faces,loc,m,parent=None,uv=None,rot=None,smooth=False):
    mesh=D.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.materials.append(m)
    if uv:
        lay=mesh.uv_layers.new()
        for p in mesh.polygons:
            for i in p.loop_indices:lay.data[i].uv=uv[mesh.loops[i].vertex_index]
    if smooth:
        for p in mesh.polygons:p.use_smooth=True
    mesh.update()
    return link(name,mesh,loc,parent,rot)
def bevel(o,w,seg=3):
    if not w:return o
    b=o.modifiers.new('Edge radius','BEVEL')
    b.width=w;b.segments=seg;b.limit_method='ANGLE';b.angle_limit=.41;b.harden_normals=True
    for p in o.data.polygons:p.use_smooth=True
    wn=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL');wn.keep_sharp=True
    return o
cubeF=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
def box(name,loc,size,m,be=.0,P=None,rot=None,uvs=1.0,swap=False,off=(0,0),seg=3,taper=1):
    x,y,z=[v/2 for v in size]
    v=[(a*i,b*i,c) for c,i in ((-z,1),(z,taper)) for a,b in ((-x,-y),(x,-y),(x,y),(-x,y))]
    o=geo(name,v,cubeF,loc,m,P,None,rot)
    if m in (walnut,veneer,wallmat,oak):
        uv=o.data.uv_layers.new()
        for p in o.data.polygons:
            for i in p.loop_indices:
                X,Y,Z=v[o.data.loops[i].vertex_index]
                u,r=[(X,Y),(X,Y),(X,Z),(Y,Z),(X,Z),(Y,Z)][p.index]
                if swap:u,r=r,u
                uv.data[i].uv=(u*uvs+.5+off[0],r*uvs+.5+off[1])
    return bevel(o,be,seg)
def lathe(name,loc,profile,m,P=None,rot=None,N=48):
    v=[];f=[];uv=[]
    for j,(r,z) in enumerate(profile):
        for i in range(N):
            a=2*pi*i/N
            v.append((r*cos(a),r*sin(a),z));uv.append((i/N,j/len(profile)))
            if j:
                a=(j-1)*N+i;b=(j-1)*N+(i+1)%N
                f.append((a,b,b+N,a+N))
    return geo(name,v,f,loc,m,P,uv,rot,True)
def cyl(name,loc,r,h,m,P=None,rot=None,b=.001,N=40):
    w=min(b,h*.42,r*.4)
    return lathe(name,loc,[(0,-h/2),(r-w,-h/2),(r,-h/2+w),(r,h/2-w),(r-w,h/2),(0,h/2)],m,P,rot,N)
def line(name,points,r,m,P=None,smooth=False):
    c=D.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=3;c.resolution_u=10
    if smooth:
        s=c.splines.new('BEZIER');s.bezier_points.add(len(points)-1)
        for p,v in zip(s.bezier_points,points):
            p.co=v;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
    else:
        s=c.splines.new('POLY');s.points.add(len(points)-1)
        for p,v in zip(s.points,points):p.co=(*v,1)
    c.materials.append(m);return link(name,c,(0,0,0),P)
font=D.fonts.get('Consolas Bold') or D.fonts.load('C:/Windows/Fonts/consolab.ttf',check_existing=True)
font.name='Consolas Bold'
def label(name,txt,loc,size,m,P=None,rot=(pi/2,0,0),scl=1):
    c=D.curves.new(name,'FONT');c.body=txt;c.font=font;c.size=size;c.align_x='CENTER';c.align_y='CENTER'
    c.materials.append(m);o=link(name,c,loc,P,rot);o.scale.x=scl;return o
def imagequad(name,loc,w,h,corners,m,P):
    uv=[(x/2560,1-y/1600) for x,y in corners]
    return geo(name,[(-w/2,0,-h/2),(w/2,0,-h/2),(w/2,0,h/2),(-w/2,0,h/2)],[(0,1,2,3)],loc,m,P,uv)
def ringpts(w,h,r,n=10):
    a=[]
    for i,(x,z) in enumerate([(w/2-r,h/2-r),(-w/2+r,h/2-r),(-w/2+r,-h/2+r),(w/2-r,-h/2+r)]):
        for j in range(n+1):
            t=(i+j/n)*pi*.5
            a.append((x+r*cos(t),z+r*sin(t)))
    return a
def bezel(name,loc,rings,m,P):
    pts=[];f=[]
    for j,(w,h,r,y) in enumerate(rings):
        row=ringpts(w,h,r);N=len(row)
        for i,(x,z) in enumerate(row):
            pts.append((x,y,z))
            if j:
                a=(j-1)*N+i;b=(j-1)*N+(i+1)%N
                f.append((a,b,b+N,a+N))
    return geo(name,pts,f,loc,m,P,None,None,True)
def facebox(name,loc,sz,m,b,P):return box(name,loc,sz,m,b,P)
def point(name,loc,power,color,r,target=None,angle=90,blend=.6):
    l=D.lights.new(name,'SPOT' if target else 'POINT');l.energy=power;l.color=rgb(color);l.shadow_soft_size=r
    if target:l.spot_size=rad(angle);l.spot_blend=blend
    o=link(name,l,loc)
    if target:o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    return o
def area(name,loc,target,power,col,w,h):
    l=D.lights.new(name,'AREA');l.color=rgb(col);l.energy=power;l.shape='RECTANGLE';l.size=w;l.size_y=h
    o=link(name,l,loc);o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    return o

group('01 / Room • joinery')
box('Table top',(0,.19,-.043),(3.72,1.25,.086),walnut,.012,swap=True,uvs=.74,seg=6)
box('Front apron',(0,-.345,-.201),(3.61,.092,.25),veneer,.011,swap=True)
box('Apron inlay',(0,-.402,-.094),(3.66,.009,.012),oak,.004,swap=True)
box('Back wall',(0,.995,.55),(5,.10,3.1),oak,.003,swap=True)
for i in range(-32,33):
    x=i*.0675
    box('Ash batten',(x,.927,.47),(.066,.037,2.9),wallmat,.004,uvs=.78,swap=True,off=(random.random(),random.random()),seg=3)
    for dx in [-.020,.008,.019]:
        box('Reed',(x+dx,.908,.47),(.003,.003,2.9),wallmat,.0011,swap=True,off=(random.random(),random.random()),seg=2)
group('02 / Camera')
cam=link('Desk camera',D.cameras.new('50mm • locked'),(0,-2.60,.435),None,(pi/2,0,0))
cam.data.lens=36*2600/2560;cam.data.sensor_width=36;cam.data.sensor_fit='HORIZONTAL';cam.data.clip_start=.02
S.camera=cam
S.render.resolution_x=2560;S.render.resolution_y=1140;S.render.resolution_percentage=100
S.render.image_settings.file_format='PNG';S.render.film_transparent=False
S.render.engine='CYCLES';S.cycles.samples=24;S.cycles.use_denoising=True
S.cycles.max_bounces=6;S.cycles.diffuse_bounces=3;S.cycles.glossy_bounces=3;S.cycles.sample_clamp_indirect=4
S.view_settings.view_transform='AgX'
S.view_settings.look='AgX - Medium High Contrast'
S.world=D.worlds.get('Dusk') or D.worlds.new('Dusk')
S.world.use_nodes=True
bg=next(n for n in S.world.node_tree.nodes if n.type=='BACKGROUND')
bg.inputs[0].default_value=(.063,.039,.056,1);bg.inputs[1].default_value=.55

group('03 / Walnut television')
tv=link('Television',None,(-.17,.145,-.007),None,(0,0,.416))
tv.scale=(1,1,1.017)
box('Lower skirt',(-.575,.205,.036),(1.113,.397,.058),dark,.018,tv)
box('Cabinet',(-.575,.213,.379),(1.15,.43,.690),veneer,.017,tv,swap=True,seg=6)
box('Reveal',(-.575,-.003,.375),(1.134,.010,.670),black,.004,tv)
box('Top veneer',(-.575,.193,.722),(1.16,.453,.021),walnut,.006,tv,swap=True)
box('Top trim',(-.575,-.023,.704),(1.143,.018,.012),oak,.004,tv,swap=True)
box('Base trim',(-.575,-.016,.044),(1.148,.016,.022),veneer,.005,tv,swap=True)
for x in (-1.137,-.012,-.196):box('Fascia', (x,-.013,.373),(.024,.044,.649),oak,.005,tv)
front=(-.632,-.019,.374)
bezel('Moulded shroud',front,[(.919,.659,.013,.022),(.914,.656,.014,-.016),(.907,.650,.02,-.022),(.838,.616,.047,-.021),(.807,.602,.058,-.013),(.792,.590,.060,.005)],dark,tv)
bezel('Chrome reveal',front,[(.911,.653,.015,-.020),(.909,.651,.016,-.0225),(.906,.649,.017,-.022)],nickel,tv)
bezel('Screen gasket',front,[(.819,.606,.049,-.018),(.792,.588,.057,-.013),(.772,.572,.061,-.004)],black,tv)
# Quad lattice with a rounded aperture, genuine compound curvature and local screen UVs
v=[];f=[];uv=[];nx,nz=84,60
for j in range(nz+1):
    t=j/nz;z=(t-.5)*.586
    cut=max(0,abs(z)-.225)
    half=.396-.068+math.sqrt(max(.00001,.068**2-cut**2))
    for i in range(nx+1):
        u=i/nx;x=half*(2*u-1)
        y=-.048+.029*(x/.396)**2+.018*(z/.293)**2
        v.append((x,y,z))
        k=len(v)-1
        if i*j:f.append((k-nx-2,k-nx-1,k,k-1))
        a=.5+x/.792
        U=76+802*a
        V=(1162-50*a-21*a*a)*(1-t)+(475+19*a+25*a*a)*t
        uv.append((U/2560,1-V/1600))
crt=geo('CRT_Display',v,f,front,glass,tv,uv,None,True)
crt['surface']='screen'
box('Channel panel',(-.103,-.022,.382),(.183,.022,.641),veneer,.006,tv,swap=True)
box('Glass channel window',(-.079,-.036,.484),(.094,.011,.396),black,.008,tv)
box('Channel runner',(-.106,-.042,.484),(.024,.003,.386),grey,.001,tv)
for i in range(12):
    z=.659-i*.0317
    label('Channel',str(i+1),(-.106,-.044,z),.0165,ivory,tv)
    box('Index',(-.084,-.042,z),(.009,.001,.0015),nickel,0,tv)
box('Channel selector',(-.054,-.044,.66),(.034,.004,.021),grey,.001,tv)
cyl('Power collar',(-.157,-.038,.655),.021,.014,black,tv,(pi/2,0,0))
cyl('Power button',(-.157,-.046,.655),.017,.009,grey,tv,(pi/2,0,0))
line('Power', [(-.157+.010*sin(a),-.051,.655+.010*cos(a)) for a in [.56+i*.17 for i in range(31)]],.0016,black,tv)
box('Switch',(-.157,-.052,.663),(.003,.002,.014),black,.001,tv)
box('Grille cloth',(-.104,-.034,.158),(.166,.008,.207),felt,.002,tv)
for i in range(16):
    box('Speaker louvre',(-.104,-.042,.063+.01265*i),(.167,.013,.0065),walnut,.0017,tv,swap=True,off=(.02*i,.02))
for o in list(G.objects):
    if o.name in ('CRT_Display','Moulded shroud','Chrome reveal','Screen gasket'):o.scale.x=.926
box('Left cheek',(-1.118,-.013,.371),(.087,.022,.65),veneer,.006,tv,swap=True)
group('04 / Clock radio')
clk=link('Clock radio',None,(-.205,.22,.737),None,(0,0,.29))
clockmat=mat('Clock black resin','1c1c21',.26,.12)
box('Clock shell',(-.225,.082,.051),(.50,.165,.101),clockmat,.014,clk,seg=6)
box('Clock rim',(-.225,-.001,.052),(.493,.012,.09),nickel,.005,clk)
box('Smoked clock glass',(-.225,-.008,.052),(.488,.005,.083),black,.0024,clk)
box('Tint filter',(-.373,-.013,.052),(.147,.005,.049),mat('Crimson lens','801d0c',.24,.12,.48),.002,clk)
digit=mat('Amber LED','ff4f13',.4,0,1.9)
for i,num in enumerate([2,2,0,5]):
    x=-.418+i*.026+(.011 if i>1 else 0)
    for k in ({2:'abdeg',0:'abcdef',5:'acdfg'}[num]):
        dx,dz,vert={'a':(0,1,0),'b':(1,.5,1),'c':(1,-.5,1),'d':(0,-1,0),'e':(-1,-.5,1),'f':(-1,.5,1),'g':(0,0,0)}[k]
        box('Segment',(x+.009*dx+.002*dz,-.0162,.052+.015*dz),(.003,.001,.0125) if vert else (.015,.001,.003),digit,.0004,clk,(0,.115 if vert else 0,0))
for z in [.045,.059]:cyl('Colon',(-.373,-.016,z),.0017,.002,digit,clk,(pi/2,0,0))
pale=mat('Pale teal print','72c8c5',.42,0,.38)
for i in range(28):
    x=-.216+i*.0061
    box('Tuning hash',(x,-.012,.052),(.0014,.001,.035 if not i%4 else .009),pale,0,clk)
    if not i%4:box('FM mark',(x,-.013,.059),(.011,.001,.0035),pale,0,clk)
for x,z,s in [(-.37,.018,'AM / FM  CLOCK RADIO'),(-.265,.056,'AM'),(-.233,.061,'FM'),(-.149,.025,'WAKE TIMER'),(-.012,.06,'HR  MIN'),(-.009,.036,'SNOOZE')]:
    label('Radio print',s,(x,-.014,z),.0087,pale,clk)
for i in range(6):box('Radio switch',(-.422+i*.052,.046,.105),(.042,.024,.008),grey,.003,clk)

group('05 / Desk light')
enamel=grain(mat('Enamel • eggshell','807465',.39,.46),500,.00022)
inner=mat('Inner shade','ffeed0',.34,0,.35)
bulb=mat('Diffuser','ffebd9',.35,0,6.3)
lx=-.13;ly=.471
cyl('Rubber sole',(lx,ly,.009),.147,.018,black,b=.004)
lathe('Plinth',(lx,ly,.013),[(.14,0),(.15,.006),(.147,.022),(.14,.032),(.132,.038),(.063,.042),(.04,.05),(0,.05)],enamel,N=72)
cyl('Rocker collar',(lx+.071,ly-.057,.054),.023,.005,silver)
box('Lamp switch',(lx+.071,ly-.057,.06),(.034,.027,.014),dark,.004,rot=(0,-.3,0))
cyl('Stem',(lx,ly,.227),.017,.355,nickel)
for z in [.075,.396]:cyl('Ferrule',(lx,ly,z),.022,.04,black)
line('Gooseneck',[(lx,ly,.402),(lx+.01,ly,.502),(lx+.042,ly,.606),(lx+.096,ly,.674)],.019,dark,None,True)
for i in range(23):
    t=i/22
    cyl('Flexible rib',(lx+.093*t*t,ly,.402+.273*t),.0209,.006,nickel,None,(0,.58*t,0),.001,24)
head=link('Lamp tilt',None,(.087,.29,.561))
head.rotation_euler=Vector((.817,-.326,-.564)).to_track_quat('Z','Y').to_euler()
lathe('Pressed shade',(0,0,0),[(.002,-.34),(.058,-.34),(.07,-.331),(.072,-.315),(.066,-.196),(.069,-.181),(.076,-.158),(.137,-.015),(.14,-.005),(.137,0),(.132,.002)],enamel,head,N=80)
lathe('Shade return',(0,0,0),[(.132,.002),(.063,-.17),(.008,-.25)],inner,head,N=80)
cyl('Lamp luminous face',(0,0,-.004),.133,.003,bulb,head,N=80)
lathe('Rolled edge',(0,0,0),[(.132,.001),(.133,.003),(.137,.005),(.14,.002),(.14,-.003)],brass,head,N=80)
line('Power cable',[(lx,ly+.08,.017),(-.043,.687,.015),(.254,.659,.012),(.334,.94,-.012)],.006,dark,None,True)
for i,m in enumerate([dark,grey]):
    line('Keyboard lead',[(-.292,.22,.21+i*.014),(-.106,.20,.17+i*.015),(.036,.182,.13+i*.007),(.16,.223,.100),(.231,.24,.049),(.28,.17,.04)],.006,m,None,True)
group('06 / Intercom')
phone=link('Wall intercom',None,(1.349,.888,.843))
phone.scale=(.97,1,1.075)
box('Shadow mount',(0,0,0),(.258,.039,.41),grey,.019,phone)
box('Intercom housing',(0,-.045,0),(.241,.083,.399),creme,.021,phone,seg=6)
box('Cradle',(-.046,-.094,0),(.11,.03,.352),dark,.014,phone)
for z in [.114,-.114]:box('Receiver cup',(-.046,-.126,z),(.111,.091,.135),creme,.031,phone,seg=6)
box('Receiver',(-.046,-.159,0),(.104,.063,.338),creme,.028,phone,seg=8)
box('Badge',(.064,-.088,.168),(.054,.005,.01),accent,.002,phone)
for i in range(3):
    box('Contact',(.084,-.092,.046-.039*i),(.039,.013,.02),dark,.003,phone)
    box('Paddle',(.084,-.102,.046-.039*i),(.026,.009,.009),accent if i<2 else grey,.002,phone)
    cyl('Indicator',(.04,-.089,.046-.039*i),.0057,.006,dark,phone,(pi/2,0,0))
for i in range(6):box('Vent',(.065,-.088,.091+i*.007),(.062,.003,.002),grey,0,phone)
cyl('Dial seat',(.059,-.089,-.107),.037,.015,grey,phone,(pi/2,0,0))
cyl('Volume',(.059,-.101,-.107),.032,.021,creme,phone,(pi/2,0,0))
line('Setting',[(.059,-.113,-.107),(.06,-.113,-.132)],.0015,nickel,phone)
line('Retractile cord',[(-.046,-.125,-.17),(-.048,-.122,-.205)]+[(-.047+.085*t+.009*cos(72*pi*t),-.13+.010*sin(72*pi*t)+.067*t,-.211-.288*sin(pi*t)) for t in [j/540 for j in range(541)]]+[(.041,-.051,-.187)],.0042,creme,phone)
group('07 / Still life')
cup=link('Mug',None,(.655,.435,0),None,(0,0,-.18))
ceramic=mat('Fired glaze','e2d8b9',.245,.075)
bs(ceramic).inputs['Coat Weight'].default_value=.35
lathe('Mug · stoneware',(0,0,0),[(0,.004),(.082,.002),(.091,.004),(.096,.014),(.101,.239),(.1,.244),(.097,.246),(.094,.243),(.091,.021),(.08,.016),(0,.016)],ceramic,cup,N=80)
cyl('Tea',(0,0,.206),.092,.009,mat('Tea','211009',.126),cup)
line('Handle',[(.087,0,.189),(.152,0,.197),(.168,0,.144),(.15,0,.075),(.09,0,.044)],.014,ceramic,cup,True)
for i,m in enumerate([accent,red,brass]):
    line('Transfer',[(.100*sin(-.55+(.40-.08*i)*cos(a)),-.100*cos(-.55+(.40-.08*i)*cos(a)),.139+(.069-i*.011)*sin(a)) for a in [2*pi*j/56 for j in range(57)]],.003,m,cup)
for i,(x,y,w,h,tex) in enumerate([(1.022,.527,.366,.254,[(2013,1016),(2286,1027),(2300,919),(2062,913)]),(1.415,.45,.277,.312,[(2378,1031),(2537,1039),(2558,861),(2440,850)])]):
    p=link('Portrait %d'%i,None,(x,y,.007),None,(-.26,.085 if i else .019,-.12 if i else -.09))
    box('Frame',(0,0,h/2),(w,.034,h),dark,.008,p)
    box('Mahogany fillet',(0,-.019,h/2),(w-.024,.009,h-.024),walnut,.003,p)
    box('Mat board',(0,-.025,h/2),(w-.042,.004,h-.042),creme,.002,p)
    imagequad('Family print',(0,-.0276,h/2),w-.08,h-.074,tex,photo,p)
    box('Easel',(0,.065,h*.4),(.068,.013,h*.85),dark,.003,p,(.69,0,0))

group('08 / Microcomputer')
kbd=link('Microcomputer',None,(.008,-.070,.005),None,(0,0,-.205))
box('Lower ABS shell',(.69,.263,.020),(1.38,.53,.041),dark,.012,kbd)
box('Case seam',(.69,.263,.044),(1.379,.529,.009),black,.003,kbd)
box('Upper ABS shell',(.69,.263,.061),(1.38,.531,.040),grey,.008,kbd)
deck=link('Raked deck',None,(0,0,.072),kbd,(.079,0,0))
box('Keyboard wedge',(.69,.262,-.017),(1.38,.526,.046),dark,.006,deck)
for i in range(3):box('Mould seam',(.69,-.003,.024+.006*i),(1.364,.004,.0023),black,.0009,kbd)
box('Keybed surround',(.443,.234,.008),(.839,.367,.009),nickel,.004,deck)
box('Key wells',(.443,.234,.012),(.833,.363,.008),black,.004,deck)
flat=(0,0,0)
rows=[
 [('SHIFT',1.4),(' ',1),(' ',7.7),(' ',1),('<',1),('>',1),('^',1),('v',1)],
 [('CAPS',1.65)]+[(a,1) for a in 'ZXCVBNM,./']+[('SHIFT',2.45)],
 [('CTRL',1.6)]+[(a,1) for a in "ASDFGHJKL;'"]+[('ENTER',1.5)],
 [('TAB',1.45)]+[(a,1) for a in 'QWERTYUIOP[]']+[('+',.65)],
 [('ESC',1)]+[(a,1) for a in "1234567890-="]+[('DEL',1.1)]]
for i,row in enumerate(rows):
    total=sum(x for _,x in row);un=.819/total;x=.034
    for k,(char,u) in enumerate(row):
        w=u*un-.004
        y=.086+.071*i
        box('Skirt', (x+w/2,y,.021),(w+.002,.068,.016),black,.003,deck,seg=2)
        box('Key '+char,(x+w/2,y,.032),(w,.063,.022),keymat if len(char)==1 else grey,.0032,deck,seg=3,taper=.9 if u<2 else .96)
        if char!=' ':
            label('Legend',char,(x+w*.43,y+.004,.0432),.022 if len(char)==1 else .016,ivory,deck,flat)
            if i>=2 and len(char)==1:
                box('Function ink',(x+w*.70,y-.014,.0433),(.012,.002,.0002),accent if i%2 else red,0,deck)
        x+=un*u
for k in range(21):box('Heat slit',(.341+k*.024,.475,.006),(.008,.054,.002),black,.0009,deck)
label('Memory legend','128K',(.83,.47,.0069),.046,red,deck,flat,1.45)
for i in range(3):box('Plate stripe',(.065+.021*i,.47,.0066),(.014,.04,.001),[red,orange,accent][i],0,deck,(0,0,-.24))
label('Case type','FUTURO',(.182,.47,.0069),.048,red,deck,flat,1.05)
# Integrated cassette mechanism under a recessed frame
box('Deck surround',(1.115,.288,.008),(.464,.365,.010),grey,.004,deck)
box('Inset',(1.115,.304,.016),(.443,.299,.010),black,.004,deck)
box('Cassette shell',(1.112,.31,.023),(.395,.242,.014),nickel,.005,deck)
box('Paper label',(1.112,.318,.032),(.37,.182,.004),creme,.002,deck)
box('Ferric tape',(1.112,.309,.036),(.285,.078,.004),grey,.002,deck)
for x in (1.018,1.206):
    cyl('Reel',(x,.31,.0385),.033,.005,black,deck)
    cyl('Spindle',(x,.31,.041),.018,.004,creme,deck)
    cyl('Hub',(x,.31,.043),.011,.005,grey,deck)
    for j in range(6):
        a=j*pi/3
        box('Reel tooth',(x+.012*cos(a),.31+.012*sin(a),.046),(.008,.005,.002),creme,0,deck,(0,0,a))
for x in (.932,1.292):
    for y in (.203,.410):cyl('Cassette screw',(x,y,.035),.006,.002,dark,deck,N=12)
for i,m in enumerate([accent,orange,red]):
    box('Colour band',(1.111,.23+i*.01,.035),(.363,.01,.003),m,0,deck)
for i in range(6):
    x=.935+i*.071
    box('Transport button',(x,.082,.023),(.068,.093,.030),keymat,.003,deck)
    if i==0:cyl('Record mark',(x,.08,.039),.011,.001,red,deck)
    else:label('Control symbol',['','<<','>','>>','#','II'][i],(x,.08,.039),.02,ivory,deck,flat)
for i in range(4):box('Slot',(.458,.441+i*.009,.006),(.702,.003,.001),black,0,deck)

group('09 / Practical lights')
point('Light on the desk',(.205,.272,.468),20,'ffb37a',.086,(.34,.133,0),122,.55)
point('Amber wall splash',(.201,.15,.493),119,'ffae61',.041,(.65,.922,.469),97,.68)
point('Bounce on ash',(.51,.615,.42),1.38,'ffa266',.14)
area('Television spill',(-.56,-.42,.255),(-.50,-.25,0),2.7,'1dacae',.55,.08)
area('Window return',(-.28,-.42,1.06),(-.17,.28,.16),6,'35e0db',.41,.47)
area('Cool top light',(.2,-.32,1.6),(.4,.06,.05),6,'a4d4da',1,.65)
area('Room fill',(1.32,-1.22,.60),(-.65,.19,.3),11,'d09d96',1.2,.82)
area('Phone catch',(.66,.286,.375),(1.39,.88,.766),0.86,'ffe0da',.29,.23)
area('Softbox • warm desk rim',(.14,-.721,.48),(.14,-.14,0),5,'ffb288',.69,.21)
area('Grade • walnut',(-1.45,-.86,.55),(-.32,.12,.29),6.0,'f17957',.84,.84)
area('Contact pool',(-.74,-.233,.085),(-.69,-.26,0),1.0,'189690',.52,.086)
area('Key return',(.49,.50,.61),(.071,-.16,0),1.1,'e5a572',.48,.2)
area('CRT cool',(-.37,.58,.41),(-.55,-.18,0),4.6,'16bace',.65,.4)
area('Key caps',(.121,-.25,.86),(.356,.12,.126),1.8,'5af6f2',.37,.14)
area('Apron light',(.355,-.415,.185),(.045,-.211,0),2.3,'ffaf76',.68,.144)
area('Tape rim',(.88,.75,.61),(.52,.074,.05),3.0,'4cc5ca',.58,.25)
area('Veneer highlight',(.11,.577,.15),(.012,-.16,0),1.1,'ffcc84',.20,.25)
# small studio flag shaping the diagonal light cast behind the lamp
flag=geo('Shade flag',[(-.58,.546,.168),(.072,.546,.168),(.6,.546,.971),(-.58,.546,.971)],[(0,1,2,3)],(0,0,0),black)
flag.visible_camera=False;flag.visible_diffuse=False;flag.visible_glossy=False;flag.visible_transmission=False
flag['helper']=True
for o in S.objects:
    if o.type=='LIGHT' and hasattr(o.data,'visible_camera'):o.data.visible_camera=False
if bpy.context.screen:
    for a in bpy.context.screen.areas:
        if a.type=='VIEW_3D':
            a.spaces.active.region_3d.view_perspective='CAMERA'
            a.spaces.active.overlay.show_overlays=False
S.render.filepath=str(R/'beauty.png')
bpy.context.view_layer.update()

# Optical diffusion is computed from scene-linear highlights before the display transform.
nt=D.node_groups.get('Desk optics') or D.node_groups.new('Desk optics','CompositorNodeTree')
nt.nodes.clear();nt.interface.clear()
S.compositing_node_group=nt
nt.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
ip=nt.nodes.new('CompositorNodeRLayers')
gl=nt.nodes.new('CompositorNodeGlare');gl.location=(260,120)
for key,val in [('Type','Fog Glow'),('Quality','High'),('Threshold',.62),('Size',.42),('Strength',.21),('Saturation',1.05)]:
    gl.inputs[key].default_value=val
op=nt.nodes.new('NodeGroupOutput');op.location=(560,120)
nt.links.new(ip.outputs['Image'],gl.inputs['Image']);nt.links.new(gl.outputs['Image'],op.inputs['Image'])
S.render.use_compositing=True


# Master keeps curves, type and all modelling modifiers. Only the export is evaluated.
for image in D.images:
    if image.source=='FILE' and image.users and not image.packed_file and image.filepath:
        image.pack()
S.cycles.samples=72;S.cycles.adaptive_threshold=.013
S.render.resolution_x=3584;S.render.resolution_y=1596
S.render.filepath='//beauty.png'
bpy.ops.wm.save_as_mainfile(filepath=str(R/'Desk.blend'),compress=True,relative_remap=True)
# For GLB, supply simple metallic/roughness fallbacks in place of the Cycles node graphs.
def export_glb():
    graph=bpy.context.evaluated_depsgraph_get()
    temps=[];exportmats=[]
    woodmap={}
    for m in (walnut,veneer,wallmat,oak):
        m2=m.copy();m2.name='RT '+m.name;woodmap[m.name]=m2;exportmats.append(m2)
        n=bs(m2);t=m2.node_tree
        img=next(n for n in t.nodes if n.type=='TEX_IMAGE' and n.image.colorspace_settings.name=='sRGB')
        t.links.new(img.outputs[0],n.inputs['Base Color'])
        for l in list(n.inputs['Roughness'].links):t.links.remove(l)
        n.inputs['Coat Weight'].default_value=0
    bpy.ops.object.select_all(action='DESELECT')
    try:
        for src in list(S.objects):
            if src.type not in ('MESH','CURVE','FONT') or src.get('helper'):continue
            me=D.meshes.new_from_object(src.evaluated_get(graph),depsgraph=graph)
            if not me or not len(me.polygons):continue
            ob=D.objects.new('RT_'+src.name,me)
            src.users_collection[0].objects.link(ob);temps.append(ob);ob.matrix_world=src.matrix_world
            section=src.users_collection[0].name[:2]
            ob['bakeLayer']=0 if section=='01' else 2 if section in ('03','08') else 1
            if src.get('surface'):ob['surface']=src['surface']
            for j,m in enumerate(me.materials):
                if m and m.name in woodmap:me.materials[j]=woodmap[m.name]
            ob.select_set(True)
        cam.select_set(True)
        bpy.context.view_layer.update()
        bpy.ops.export_scene.gltf(filepath=str(out/'desk.glb'),use_selection=True,export_cameras=True,export_extras=True,export_apply=False,export_yup=True,export_image_format='AUTO')
    finally:
        for o in temps:
            me=o.data;D.objects.remove(o,do_unlink=True)
            if not me.users:D.meshes.remove(me)
        for m in exportmats:
            if not m.users:D.materials.remove(m)
        cam.select_set(False)
export_glb()

