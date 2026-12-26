"""Non-destructive export pass for the 56 close-up cameras of Lab 15.
Run on the working scene in memory, before both stage and library exports.
Blender local axes: the front of each volume is -Y, the head is +Z.
"""
import bpy
from math import sin,cos,pi

def rebind(ob,number):
    old=ob.data
    # Keep the text block and both boards first: M-079 extracts its front
    # board by these indices and supplies an independent hinge in the viewer.
    vs=[tuple(old.vertices[i].co) for i in range(24)]
    fs=[tuple(old.polygons[i].vertices) for i in range(18)]
    mats=[old.polygons[i].material_index for i in range(18)]
    w=2*max(v[0] for v in vs)
    h=max(v[2] for v in vs)
    d=max(v[1] for v in vs)
    assert min(w,h,d)>0 and len(old.materials)==4
    # A series gets related tooling, but a different dye and wear seed.
    style=(ob['column']*13+ob['row']*29+number//3)%8
    if w<.013:style=0
    def curve(x):
        return -.102*w*(1.-(x*2)**2)
    def strip(prev,now,material):
        for a,b,c,e in zip(prev,prev[1:],now,now[1:]):
            fs.append((a,b,e,c));mats.append(material)
    def row(fraction,raised=0.,extent=.5,n=8):
        start=len(vs)
        for i in range(n+1):
            x=(2*i/n-1)*extent
            vs.append((w*x,curve(x)-raised,fraction*h))
        return list(range(start,len(vs)))
    cap=min(.011,.0014/h)
    sections=[(0.,-.00036),(cap,.00023),(2*cap,0.)]
    levels=[.087,.911] if style in (1,3,4,6,7) else []
    if style in (3,6):levels.extend([.316,.664])
    for t in sorted(levels):
        s=min(.008,.00096/h)
        sections.extend([(t-s,0.),(t,.00063),(t+s,0.)])
    sections.extend([(1-2*cap,0.),(1-cap,.00023),(1.,-.00036)])
    last=None
    for z,r in sections:
        edge=row(z,r)
        if last:strip(last,edge,0)
        else:
            fs.append(tuple(reversed(edge)));mats.append(0)
        last=edge
    fs.append(tuple(last));mats.append(0)
    def band(a,b,material,offset=.00022,extent=.455):
        strip(row(a,offset,extent,6),row(b,offset,extent,6),material)
    if style in (2,3,4,7):
        band(.683,.868,3,.00012,.427)
        for t in (.690,.856):band(t,t+.005,2,.00029,.414)
    if style in (0,1,3,5,6,7):
        for t in (.051,.940):band(t,t+.006,2)
    if style in (3,5,6):
        for t in (.065,.929):band(t,t+.0025,2)
    # Small four-sided ornaments in real metal leaf. No invented titles.
    if style in (1,2,3,5,7):
        z=.412 if style%2 else .242
        for k in range(4):
            a=k*pi/2;b=a+pi/2
            i=len(vs)
            for r,t in ((.238,a),(.238,b),(.152,b),(.152,a)):
                x=r*cos(t)
                vs.append((x*w,curve(x)-.00047,z*h+r*w*sin(t)*1.38))
            fs.append((i,i+1,i+2,i+3));mats.append(2)
    mesh=bpy.data.meshes.new('Rounded binding')
    mesh.from_pydata(vs,[],fs)
    for mat in old.materials:mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index',mats)
    for poly in list(mesh.polygons)[18:]:
        if len(poly.vertices)==4:poly.use_smooth=True
    # Preserve a local, unrotated frame even in the merged web batches.
    # Offsets are integral, so wrapping never joins neighbouring spines.
    uv=mesh.uv_layers.new(name='Book coordinates')
    values=[]
    for loop in mesh.loops:
        x,y,z=vs[loop.vertex_index]
        values.extend((.5+x/w+style*2,z/h+(number%91)*2))
    uv.data.foreach_set('uv',values)
    mesh.update()
    ob.data=mesh
    if not old.users:bpy.data.meshes.remove(old)

def millwork(wall,bays):
    # Continuous hardwood beads and inset brass moulding, with real shadow
    # gaps and slotted screw heads. Batch by material, in wall coordinates.
    detail=bpy.data.meshes.new('Reeded edges and hardware')
    vs=[];fs=[];ms=[]
    def rail(x,z,y,length,vertical,profile,metal):
        start=len(vs)
        for dx,dy in profile:
            for end in (-length/2,length/2):
                vs.append((x+(dx if vertical else end),y+dy,z+(end if vertical else dx)))
        for i in range(1,len(profile)):
            j=start+2*i
            face=(j-2,j-1,j+1,j)
            fs.append(tuple(reversed(face)) if vertical else face);ms.append(metal)
    def screw(x,y,z,angle):
        # A turned bevel, a flat crown and the machined slot.
        n=12
        for r,depth in ((.0034,0),(.00265,.00098)):
            start=len(vs)
            for k in range(n):
                a=k*2*pi/n
                vs.append((x+r*cos(a),y-depth,z+r*sin(a)))
        for k in range(n):
            j=(k+1)%n
            fs.append((start-n+k,start-n+j,start+j,start+k));ms.append(1)
        fs.append(tuple(range(start,start+n)));ms.append(1)
        start=len(vs)
        for u,v in ((-1,-1),(1,-1),(1,1),(-1,1)):
            vs.append((x+.0021*u*cos(angle)-.00036*v*sin(angle),y-.0011,z+.0021*u*sin(angle)+.00036*v*cos(angle)))
        fs.append((start,start+1,start+2,start+3));ms.append(2)
    bead=[(-.003,0),(-.002,-.0014),(0,-.002),(.002,-.0014),(.003,0)]
    trim=[(-.0011,0),(-.0007,-.0006),(.0007,-.0006),(.0011,0)]
    for (col,row),bay in bays.items():
        x,_,z=bay.location
        h=bay['clear_height']
        if row!=8:
            rail(x,z-.018,-.068,.626,False,trim,1)
        if col>1:
            dx=x-.3165
            for side in (-1,1):rail(dx+side*.0076,z+h/2,-.0544,h-.005,True,bead,0)
            for j in (-1,1):
                screw(dx,-.0546,z+h/2+j*(h/2-.018),col*row+j)
        # Rear fillets above and below each shelf, visible in deep openings.
        for dz in (.004,h-.005):
            rail(x,z+dz,.254,.61,False,bead,0)
    detail.from_pydata(vs,[],fs)
    for name in ('Library / cherry','Patinated bronze','Shadow joint'):
        detail.materials.append(bpy.data.materials[name])
    detail.polygons.foreach_set('material_index',ms)
    detail.update()
    ob=bpy.data.objects.new('Close shelf joinery',detail)
    wall.users_collection[0].objects.link(ob)
    ob.parent=wall

def dress_flex(scene):
    # Fix existing .blend instances too. The original pleat loop overwrote
    # the lamp scale and sent the cable back through the front of its base.
    rear=scene.objects['Book wall'].location.x+.256
    for name in ('Pleated lamp','Student lamp'):
        lamp=scene.objects[name]
        flex=next(o for o in lamp.children if o.name.startswith('Flex'))
        back=(rear-lamp.location.x)/lamp.scale.y
        points=[(0,.051,.013),(.011,.089,.006),(.036,back-.037,.006),(.044,back,.019)]
        spline=flex.data.splines[0]
        if spline.type=='BEZIER':
            assert len(spline.bezier_points)==len(points)
            for point,xyz in zip(spline.bezier_points,points):
                point.co=xyz
                point.handle_left_type=point.handle_right_type='AUTO'
            # Keep the cable tangent to the shelf, above the wood.
            for point in spline.bezier_points[1:3]:
                point.handle_left_type=point.handle_right_type='FREE'
                point.handle_left.z=point.co.z
                point.handle_right.z=point.co.z
        else:
            assert len(spline.points)==len(points)
            for point,xyz in zip(spline.points,points):point.co=(*xyz,1.)
    bpy.context.view_layer.update()

def apply(scene):
    wall=scene.objects['Book wall']
    if wall.get('close_shelves'):return
    wall['close_shelves']=True
    dress_flex(scene)
    bays={(o['column'],o['row']):o for o in wall.children if o.get('clear_width')}
    assert len(bays)==56
    volumes=[o for o in scene.objects if o.name.startswith('Volume') and 'column' in o]
    for i,o in enumerate(volumes):rebind(o,i)
    millwork(wall,bays)
    head=next(o for o in scene.objects if o.get('library_id')=='M-024' and o.get('column')==4)
    head.location.y+=.105
    # Match the soft reflection of the relocated glass on the surrounding wood.
    for o in scene.objects:
        if o.name.startswith('CRT bounce') and o.location.x>3:o.location.y+=.105
    bpy.context.view_layer.update()
    print('CLOSE SHELVES',len(bays),'bays',len(volumes),'books',flush=True)

