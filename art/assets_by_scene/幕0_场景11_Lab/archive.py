"""X02 Y02. Keep the archive stack independent of the metal drawer's moving tray."""

def stack_files(center,base_z,ceiling):
    from random import Random
    rng=Random(1427)
    group('43 / X02 Y02 archive')
    bluecloth=enamel('Midnight blue buckram','265995',.04,.51)
    edge=mat('Indigo / folded edge','132946',.57)
    blueinner=mat('Archival lining','253850',.73)
    alloy=mat('Eyelet / nickel','d3c9b3',.26,.77)
    kraft=[enamel('Kraft '+str(i),c,0,.78) for i,c in enumerate(
        ['a25c30','ba7c46','8a502f','c18a57','965937','ad693b','a96d47'])]
    leaves=[mat('Pulp '+str(i),c,.86) for i,c in enumerate(
        ['e4ceaa','d6b791','eee2cb','ceb491','ddcbae','e4d8b8'])]
    dark=mat('Raw edge','65371f',.83)
    scale=.70
    weights=[.89,1.15,.86,1.04,.69]
    total=.058
    def mount(name,code,level,depth):
        root=asset(name,code,at(center,depth,base_z+level*scale),yaw)
        root.scale=(scale,)*3
        root['column'],root['row']=drawer_bay
        return root
    # A positive quarter turn lays the original spine down with its foot at the left.
    binder=mount('Blue archive binder',85,total,-.043)
    bw=.063
    height=.39
    bind=part('Indigo spine',(-height/2,0,bw/2),binder,(0,pi/2,0))
    lid=part('Binder lid',(0,.002,bw-.002),binder)
    lid['axis']='X'
    lid['interaction']='hinge'
    lid['open_radians']=2.18
    B('Laminated board',(0,.149,.002),(height,.294,.004),bluecloth,.0018,binder)
    B('Cover lining',(0,.149,.0044),(.381,.281,.0008),blueinner,.0003,binder)
    B('Laminated lid',(0,.147,0),(height,.294,.004),bluecloth,.0018,lid)
    B('Lid lining',(0,.148,-.0024),(.381,.281,.0008),blueinner,.0003,lid)
    for side in (-1,1):
        B('End flap',(side*.191,.149,.0314),(.002,.293,.0532),blueinner,.0008,binder)
        B('Hinge groove',(side*(bw/2-.005),-.0032,height/2),(.0015,.0007,height-.005),edge,.00032,bind)
        x=side*.053
        B('Lever slot',(x,.044,.0021),(.009,.035,.001),alloy,.00048,lid)
        B('Lever slot insert',(x,.044,.00265),(.005,.029,.001),gasket,.00045,lid)
    B('Back flap',(0,.294,.0314),(.38,.003,.0532),blueinner,.0009,binder)
    h=.075
    r=.019
    angles=[2*pi*i/80 for i in range(80)]
    angles+= [math.atan2(z,x)%(2*pi) for x in (-bw/2,bw/2) for z in (-h,height-h)]
    angles.sort()
    verts=[]
    for y in (-.003,.002):
        for inner in (False,True):
            for a in angles:
                x=cos(a);z=sin(a)
                d=r if inner else min(bw/2/max(abs(x),1e-8),(height-h if z>0 else h)/max(abs(z),1e-8))
                verts.append((x*d,y,h+z*d))
    fs=[];n=len(angles)
    for i in range(n):
        k=(i+1)%n
        fs.extend([(i,k,k+n,i+n),(2*n+i,3*n+i,3*n+k,2*n+k),
                   (i,i+2*n,k+2*n,k),(n+i,n+k,3*n+k,3*n+i)])
    bevel(geo('Unlabelled spine',verts,fs,(0,0,0),bluecloth,bind),.0009)
    lathe('Rolled eyelet',(0,-.003,h),[(.017,-.007),(.019,-.006),(.022,-.0006),(.022,.0009),
          (.021,.002),(.018,.0022),(.0168,.0008),(.017,-.007)],alloy,bind,F,64)
    lathe('Inner eyelet',(0,.002,h),[(.017,-.002),(.021,-.001),(.021,0),(.017,.001),
          (.017,-.002)],alloy,bind,F,64)
    for z in (.009,height-.009):
        B('Turned seam',(0,-.0033,z),(.055,.0007,.0011),edge,.0003,bind)
    B('Lever rail',(0,.043,.007),(.17,.038,.004),alloy,.0015,binder)
    for x in (-.053,.053):
        lathe('Lever hoop',(x,.043,.031),[(.021,-.001),(.025,-.001),(.025,.001),(.021,.001),(.021,-.001)],alloy,binder,(0,pi/2,0))
    contents=part('Binder contents',(0,0,.0048),binder)
    z=0
    for i,(offset,length,depth,thickness,angle) in enumerate([
        (-.003,.354,.207,.006,-.012),(.004,.348,.210,.005,.018),
        (-.005,.327,.198,.004,-.035),(.006,.316,.195,.0015,.014)]):
        B('Archive document',(offset,.181,z+thickness/2),(length,depth,thickness),
          leaves[[1,2,0,2][i]],.00038,contents,(0,0,angle))
        z+=thickness
    key=build_small_key(contents,(.019,.172,z))
    key['column'],key['row']=drawer_bay
    # Same five leftmost files, with thinner inserts for the available shelf height.
    files=mount('Stacked kraft files',86,0,-.036)
    level=0
    for i,wt in enumerate(weights):
        w=wt*total/sum(weights)
        h=rng.uniform(.306,.351)
        d=rng.uniform(.237,.272)
        tone=kraft[[1,2,4,3,5][i]]
        x=-h/2+rng.uniform(-.012,.011)
        f=part('Kraft file',(x,rng.uniform(-.006,.011),level+w/2),files,(0,pi/2,rng.uniform(-.028,.028)))
        level+=w
        open_edge=i in (1,4)
        for sign in (-1,1):
            B('Pressboard',(sign*(w/2-.0006),d/2,h/2),(.0012,d,h),tone,.0005,f)
        n=5
        thick=(w-.0025)/n
        for j in range(n):
            dz=rng.uniform(.003,.015)
            y=rng.uniform(.002,.011)
            B('Stationery',((j-2)*thick,d*.5+y*.5,(h-dz)/2+.00045),
                (thick-.00024,d-y-.003,h-dz),rng.choice(leaves),.00032,f)
        fy=d if open_edge else 0
        side=1 if open_edge else -1
        B('Fold',(0,fy,h*.5),(w-.001,.0038,h),tone,.00165,f)
        for sign in (-1,1):
            B('Scored spine',(sign*(w*.5-.0015),fy+side*.00196,h*.5),
              (.0008,.00044,h-.003),dark,.00019,f)
        if i in (0,2,3):
            B('Folded tab',(-w/2+.001,d*(.23+.22*(i%3)),h+.0055),(.002,.07,.014),tone,.00085,f)
        if i==2:
            B('Kraft index tab',(0,-.003,.7*h),(.72*w,.003,.038),leaves[(i+3)%6],.00064,f)
            B('Tab stripe',(0,-.0046,.7*h+.012),(.58*w,.0004,.003),tone,0,f)
        if not open_edge:
            for z in (.013,h-.009):
                B('Fold crease',(0,-.00195,z),(w-.004,.00032,.0009),dark,.00014,f)
    bpy.context.view_layer.update()
    for root in (files,binder):
        bounds=[local@ob.matrix_world@Vector(c) for ob in root.children_recursive
                if ob.type in ('MESH','CURVE') for c in ob.bound_box]
        assert all(abs(v.x-center)<.337*drawer_scale and -.053<v.y<.174 for v in bounds)
        assert min(v.z for v in bounds)>=base_z-.00001
        margin=ceiling-max(v.z for v in bounds)
        assert margin>.003
        print(root.name,'clearance (mm)',round(margin*1000,2),flush=True)
