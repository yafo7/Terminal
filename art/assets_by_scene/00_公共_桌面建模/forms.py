# Geometry & material helpers adapted from the project's original Desk study.
def group(name):
    global G
    G=D.collections.new(name)
    S.collection.children.link(G)
def link(name,data,loc=(0,0,0),parent=None,rot=None):
    o=D.objects.new(name,data)
    G.objects.link(o)
    if parent:o.parent=parent
    o.location=loc
    if data is None:o.empty_display_size=.07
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
    def tex(tag,y):return inode(m,base/'maps'/(key+'_'+tag+'_2k.jpg'),-960,y,tag in ('rough','nor_gl'))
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
    if m in (walnut,veneer,wallmat,oak) or m.get('woodUV'):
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
    c=D.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=2;c.resolution_u=10
    if smooth:
        s=c.splines.new('BEZIER');s.bezier_points.add(len(points)-1)
        for p,v in zip(s.bezier_points,points):
            p.co=v;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
    else:
        s=c.splines.new('POLY');s.points.add(len(points)-1)
        for p,v in zip(s.points,points):p.co=(*v,1)
    c.materials.append(m);return link(name,c,(0,0,0),P)
font=D.curves.new('Default Bfont','FONT').font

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
