"""Right wall. All furniture axes local to its own front face (-Y)."""
ID='15'
group('40 / Library optics')
# Same seated eye point, pointed right. The shelves have a separate UV-lit CRT.
eye=mainCam.location.copy()
dist=4.93
wallCam=shot(eye,eye+Vector((dist,0,0)),4.72)
origin=eye+Vector((dist,0,-.979))
yaw=(0,0,-pi/2)
def at(x,y,z):
    return tuple(origin+Vector((y,-x,z)))
group('41 / Walnut bays')
wall=asset('Book wall',79,origin,yaw)
random.seed(241216)
u=random.uniform
choose=random.choice
wal=wood('Library / fumed walnut','american_walnut_veneer','af8469',.43,.28)
wal['woodUV']=True
rail=wood('Library / cherry','wood_table_001','b69177',.36,.19)
rail['woodUV']=True
bronze=mat('Patinated bronze','795938',.39,.75)
gilt=mat('Gilt leaf','d0a665',.42,.44)
cloth=[grain(mat('Buckram '+c,c,.62),390,.00085) for c in (
 '69443b','3a3031','b19161','6c352a','515147','38494a','866446','6e4630',
 '243941','745043','855738','9f8860','423138','53634f','473021','384043','394043','394354',
 '927354','484135','355255','584c41','8a453a','995e35','67777a','a48b6e','3c473f','543831')]
pages=[mat('Leaf '+c,c,.7) for c in ('ad9268','c1a579','998467','b6ac97','dac49d')]
foils=[gilt,mat('Pale gilt','dec49a',.47,.24),mat('Engraving','998055',.51,.38),brass]
# Pale rubbing and mottled dye build up differently on each cloth binding.
def faded(m):
    nodes=m.node_tree.nodes; wire=m.node_tree.links.new
    tex=next(n for n in nodes if n.type=='TEX_COORD')
    patina=nodes.new('ShaderNodeTexNoise')
    patina.inputs['Scale'].default_value=48
    patina.inputs['Detail'].default_value=5
    patina.inputs['Roughness'].default_value=.76
    wire(tex.outputs['Object'],patina.inputs['Vector'])
    dye=nodes.new('ShaderNodeValToRGB')
    a,b=dye.color_ramp.elements
    a.position=.26;b.position=.75
    col=m.diffuse_color
    a.color=tuple(c*.44 for c in col[:3])+(1,)
    b.color=tuple(c*1.35+t for c,t in zip(col,(.044,.022,.009)))+(1,)
    wire(patina.outputs['Fac'],dye.inputs[0])
    wire(dye.outputs[0],bs(m).inputs['Base Color'])
    bs(m).inputs['Specular IOR Level'].default_value=.24
    bs(m).inputs['Roughness'].default_value=.51
for m in cloth:faded(m)

# Individual bindings with inset signatures, curved backs and rubbed tooling.
def volume(parent,x,y,z,w,d,h,rot,cover,style,reverse=False):
    vs=[];fs=[];ms=[]
    def quad(a,b,c,d,k):
        fs.append((a,b,c,d));ms.append(k)
    def brick(x,y,z,w,d,h,k):
        a=len(vs)
        vs.extend((x+sx*w*.5,y+sy*d*.5,z+sz*h*.5) for sz in (-1,1) for sx,sy in [(-1,-1),(1,-1),(1,1),(-1,1)])
        for face in cubeF:quad(*(a+i for i in face),k)
    def strip(z1,z2,k,dr=0,extent=.5):
        n=len(vs)
        count=4 if not dr else (2 if extent>.23 else 1)
        for i in range(count+1):
            t=(i*2/count-1)*extent
            yy=(t*t*4-1)*w*.086-dr
            vs.extend([(w*t,yy,z1*h),(w*t,yy,z2*h)])
            if i:
                a=n+2*i
                quad(a-2,a,a+1,a-1,k)
    board=min(.00165,w*.12)
    brick(0,d/2,h/2,w-board*2,d-.004,h-.004,1)
    for sign in (-1,1):brick(sign*(w-board)*.5,d/2,h/2,board,d,h,0)
    strip(.0,1,0)
    if reverse:
        # A few horizontal stacks show the cut edges of pages instead of the back.
        for j in range(4):
            sx=w*u(-.31,.31)
            brick(sx,d-.0019,.5*h,.00031,.0004,h*u(.76,.97),3)
        rot=(rot[0],rot[1],rot[2]+pi)
        x-=h;y+=d
    else:
        if style in (0,1,3,6,9):
            for a in ([.055,.143,.392,.64,.84,.943] if style in (1,9) else [.05,.887,.939]):
                strip(a,a+.015,0,.00077)
                strip(a+.008,a+.014,2,.00092,.48)
                if style in (0,3,9):strip(a-.009,a-.006,2,.0005,.46)
        if style in (2,3,5,7):
            strip(.578,.86,3,.00035,.43)
            for a in (.585,.844):strip(a,a+.008,2,.00068,.427)
        if style in (0,8):
            for sign in (-1,1):brick(sign*w*.359,-.049*w,.49*h,.00055,.0005,h*.77,2)
        for j in range(choose([2,3,4,5])):
            r=.798-.031*j if style!=4 else .681-.053*j
            strip(r,r+u(.005,.016),2,.0009,u(.15,.35))
        if style in (1,3,6,9):
            for v in ([.258,.5] if style==9 else [.335]):
                a=len(vs)
                vs.extend([(w*t,-w*.086-.0004,h*(v+k)) for t,k in [(0,-.037),(.206,0),(0,.037),(-.206,0)]])
                quad(a,a+1,a+2,a+3,2)
                for q in (v-.043,v+.04):strip(q,q+.004,2,.00059,.3)
        if style in (0,2,5,8):
            for j in range(4):
                k=.226+j*.031
                strip(k,k+.014,2,.00055,[.085,.166,.237,.123][j])
            strip(.078,.088,2,.00056,.41)
        if style in (4,7) and random.random()<.55:
            strip(.099,.193,1,.00063,.414)
            strip(.135,.146,0,.00082,.24)
    me=D.meshes.new('Binding')
    me.from_pydata(vs,[],fs)
    for m in (cover,choose(pages),choose(foils),choose([gasket,oxblood,gunmetal])):me.materials.append(m)
    me.polygons.foreach_set('material_index',ms)
    me.update()
    ob=link('Volume',me,(x,y,z),parent,rot)
    ob['column']=parent['column']
    ob['row']=parent['row']
    return ob

spacing=.633
maxx=spacing*3.5
# The tallest standing volume in the former top row measured 306.7 mm.
# Drop only the cornice and its fittings, leaving all lower shelf datums fixed.
top_clear=.312
top_trim=.081
zdiv=[0,.200,.376,.546,.707,.877,1.136,1.424]
zdiv.append(zdiv[-1]+top_clear+top_trim)
top_z=zdiv[-1]
tiers=len(zdiv)-1
wall['rows']=tiers
wall['columns']=7
B('Walnut field',(0,.299,.987),(5.92,.075,2.95),wal,.006,wall,swap=True)
B('Back lining',(0,.267,(top_z-.017)/2),(4.44,.022,top_z),veneer,.001,wall)
B('Skirting',(0,.112,-.19),(4.638,.378,.352),wal,.017,wall)
for n,z in enumerate(zdiv):
    depth=.35 if n not in (0,tiers) else .398
    size=.022 if n not in (0,tiers) else .059
    B('Shelf %02d'%n,(0,.107,z-size*.5),(maxx*2+.119,depth,size),rail,.003,wall,uvs=.81,off=(.11*n,.23*n))
    y=.107-depth/2
    B('Gilt quirk',(0,y-.003,z-size+.009),(2*maxx+.1,.006,.003),bronze,.001,wall)
    B('Bead',(0,y-.003,z-.007),(2*maxx+.12,.009,.009),oak,.0035,wall)
    if n in (0,tiers):
        B('Cornice',(0,y,z-.063),(4.628,.111,.032),wal,.009,wall)
for i in range(8):
    x=spacing*(i-3.5)
    for z0,z1 in zip(zdiv,zdiv[1:]):
        top=z1-(.059 if z1==zdiv[-1] else .022)
        B('Divider',(x,.108,(z0+top)*.5),(.022,.31,top-z0),wal,.003,wall,swap=True,off=(.2*i,.4*z0))
    if i in (0,7):
        shaft=top_z-.057
        B('Pilaster',(x,-.067,shaft/2),(.098,.056,shaft),wal,.008,wall,swap=True)
        for j in range(4):B('Fluting',(x-.029+j*.019,-.099,shaft/2-.010),(.009,.012,shaft-.082),rail,.004,wall,swap=True)
        for z in (.033,shaft-.040):B('Capital',(x,-.071,z),(.124,.071,.062),rail,.008,wall)
    else:
        for z0,z1 in zip(zdiv,zdiv[1:]):
            top=z1-(.059 if z1==zdiv[-1] else .022)
            B('Bullnose',(x,-.044,(z0+top)*.5),(.027,.021,top-z0),rail,.004,wall,swap=True)
# Small physical coordinate labels on the rails. The preview doesn't impose a command scheme.
def plate(x,y,z,value):
    B('Index frame',(x,y,z),(.069,.008,.024),brass,.002,wall)
    B('Recess',(x,y-.004,z),(.052,.002,.019),gasket,.001,wall)
    T('Reference',value,(x,y-.0056,z),.018,ivory,wall)
for x in range(7):plate((x-3)*spacing,-.098,top_z-.029,'X %02d'%(x+1))
for j in range(tiers):plate(-maxx,-.11,(zdiv[j]+zdiv[j+1])*.5,'Y %02d'%(tiers-j))
group('42 / Stacks')
# Each run is supported by its neighbours. Maps and slim folios lie on top
# of shorter runs, with front edges extending past the neighbouring bindings.
def pile(p,lo,hi,base,headroom,front):
    # A few bundles of old volumes cinched together with linen tape.
    tied=(p['column'],p['row']) in {(1,6),(7,6),(4,1),(5,3),(6,4)} and abs(lo+hi)<.093 and not base
    z=base
    count=max(1,round(headroom/u(.017,.029)))
    weights=[u(.61,1.43) for k in range(count)]
    scale=headroom/sum(weights)
    for j,a in enumerate(weights):
        thick=a*scale
        length=(hi-lo)*u(.803,.944)
        depth=min(.167,length*u(.59,.78))
        slip=min(.008,(hi-lo-length)*.35)
        x=(lo+hi+length)/2+u(-slip,slip)
        jitter=u(-.018,.018)
        if tied:
            jitter*=.2
            depth=.122
        volume(p,x,front+jitter,z+thick*.5,thick-.00009,depth,length,
               (0,-pi/2,u(-.038,.038)),choose(cloth),random.randrange(10),random.random()<.23)
        z+=thick
    if tied:
        c=(lo+hi)*.5
        for offset in (-.038,.038):
            B('Linen tape',(c+offset,front-.009,z/2),(.0068,.002,z),pages[1],.0007,p,(0,offset*.81,0))
            B('Linen tape',(c+offset*(1+z*.405),front+.057,z+.001),(.0068,.133,.002),pages[1],.0007,p)
            B('Linen tape',(c+offset,front+.128,z/2),(.0068,.002,z),pages[1],.0007,p,(0,offset*.81,0))
        for sign in (-1,1):
            L('Cotton knot',[(c-.038,front-.011,z*.48),(c-.038+sign*.022,front-.015,z*.53),
              (c-.038+sign*.018,front-.017,z*.61),(c-.038,front-.014,z*.48),
              (c-.038+sign*.011,front-.012,z*.36),(c-.038+sign*.025,front-.016,z*.29)],.0018,pages[1],p,True)

def upright(p,lo,hi,height,front,allow_cap=True):
    span=hi-lo
    if span<.011:return
    cap=0
    if allow_cap and span>.143 and (height>.30 or random.random()<.22):
        cap=height*u(.16,.34)
        if height>.4:cap=max(cap,height-u(.25,.316))
    # Short leaning groups, with enough headroom under the rail.
    lean=span>.125 and not cap and random.random()<.47
    gap=u(.019,.046) if lean else 0
    width=span-gap
    count=max(1,round(width/u(.016,.029)))
    factors=[u(.6,1.38) for _ in range(count)]
    scale=width/sum(factors)
    mirror=(p['column']*3+p['row']+round(lo*19))%2==0
    angle=math.asin(gap/height) if lean else 0
    slope=count-random.randint(1,min(count,5))
    x=lo
    hmax=height-cap-.005
    tallest=0
    for i,weight in enumerate(factors):
        w=weight*scale
        if not i or random.random()<.55:
            style=random.randrange(10);series=choose(cloth)
            tall=u(.78,.99)*hmax
            pos=front+u(-.014,.031)
        h=min(hmax,tall*u(.936,1.06))
        if cap:
            h=hmax if i in (1,count-2) else .74*hmax+.26*h
        a=angle if i>=slope else 0
        tilt=sin(a)*w*.5
        d=min(u(.109,.165),h*.83,.253-pos-.008)
        mid=lo+hi-(x+w/2) if mirror else x+w/2
        volume(p,mid,pos+u(-.008,.008),tilt,w-.00072,d,h,(0,-a if mirror else a,0),series,style)
        tallest=max(tallest,h*cos(a)+tilt*2)
        x+=w
    if cap:pile(p,lo,hi,tallest,cap,front+.006)

# Spines only, with standing runs and horizontal stacks.
stacking={(0,0):'psp',(1,0):'ssp',(3,0):'ppp',(4,0):'pss',(6,0):'sps',
          (1,1):'sps',(2,1):'pps',(4,1):'ssp',(6,1):'pps',
          (0,2):'pps',(2,2):'ssp',(3,2):'psp',(5,2):'spp',(6,2):'ppp',
          (0,3):'ssp',(1,3):'pss',(4,3):'sps',(5,3):'pss',
          (2,4):'pss',(3,4):'sps',(5,4):'ssp',(6,4):'sps',
          (1,5):'sps',(4,5):'pss',(5,5):'ssp',
          (2,6):'ssp',(6,6):'pss',(0,7):'pss',(4,7):'sps',(6,7):'ssp'}
# (column, row from top) -> (x relative to bay, depth, uniform scale, shade radius).
# Nothing is shelved behind the lights. The entire shade must clear the front lip.
lamp_bays={(2,2):(.146,.091,.943,.129),(7,3):(.126,.074,.812,.076)}
drawer_bay=(2,2)
col,row=drawer_bay
# Keep the independent sleeve and sliding tray outside the M-079 subtree.
with D.libraries.load(str(here/'M-083.blend'),link=False) as (src,dst):
    dst.collections=['43 / M-083']
insert=dst.collections[0]
S.collection.children.link(insert)
unit=insert.objects['Filing drawer unit']
# Centre the drawer in the free span between the left stile and M-081's shade.
# Scale only this instance, leaving the library model and the lamp untouched.
lamp_x,_,lamp_scale,shade_radius=lamp_bays[drawer_bay]
left_edge=-(spacing-.027)/2
shade_edge=lamp_x-lamp_scale*shade_radius
drawer_x=(left_edge+shade_edge)/2
tray=insert.objects['Sliding drawer']
drawer_scale=.44
tray['travel_m']*=drawer_scale/unit.scale.x
unit.scale=(drawer_scale,)*3
unit.location=at((col-4)*spacing+drawer_x,-.048,zdiv[-1-row])
unit.rotation_euler=yaw
unit['column']=col;unit['row']=row
bpy.context.view_layer.update()
local=wall.matrix_world.inverted()
corners=[local@ob.matrix_world@Vector(c) for ob in insert.objects
         if ob.type in ('MESH','CURVE') for c in ob.bound_box]
assert all(left_edge+.015<v.x-(col-4)*spacing<shade_edge-.015 for v in corners)
assert max(v.y for v in corners)<.256 and max(v.z for v in corners)<zdiv[-row]-.022
assert abs(min(v.z for v in corners)-zdiv[-row-1])<.0001
run(here/'small_key.py')
run(here/'archive.py')
stack_files((col-4)*spacing+drawer_x, max(v.z for v in corners), zdiv[-row]-.022)
group('42 / Stacks')
for j in range(tiers):
    height=top_clear if j==tiers-1 else zdiv[j+1]-zdiv[j]-.024
    for i in range(7):
        xc=(i-3)*spacing
        bay=part('Bay %02d.%02d'%(i+1,tiers-j),(xc,0,zdiv[j]),wall)
        bay['column']=i+1;bay['row']=tiers-j
        bay['clear_width']=spacing-.027
        bay['clear_height']=height
        cell=(i+1,tiers-j)
        if cell==(4,1):
            crt_bay=bay
            continue
        if cell==drawer_bay:continue
        # Keep later edits to one compartment from reshuffling the others.
        random.seed(24121600+10*cell[0]+cell[1])
        lo=-.291 if i else -.264
        hi=.291 if i<6 else .264
        if cell in lamp_bays:
            dx,depth,k,radius=lamp_bays[cell]
            gap=radius*k+.039
            upright(bay,lo,dx-gap,height,-.024,False)
            continue
        key=(i,j)
        pattern=stacking.get(key,'sss')
        width=hi-lo
        x0=lo+u(.283,.383)*width;x1=hi-u(.286,.385)*width
        for mode,left,right in zip(pattern,[lo,x0,x1],[x0,x1,hi]):
            if mode=='p':
                pile(bay,left+.004,right-.004,0,height*u(.873,.987),-.045)
            else:
                upright(bay,left,right,height,u(-.039,-.01),allow_cap=j!=tiers-1)
print('Shelf volumes',sum(ob.name.startswith('Volume') for ob in S.objects),flush=True)
# Only two bookmarks. Keep their original positions, colours and tilt.
for col,row,offset,tilt,fabric in [(3,6,-.13,.09396515,cork),(6,2,-.12,-.07604523,oxblood)]:
    x=(col-4)*spacing+offset
    p=part('Ribbon',(x,-.041,zdiv[-1-row]),wall,(0,tilt,0))
    p['column']=col;p['row']=row
    # Tuck each tie into the book instead of ending it in front of the spine.
    L('Bookmark tie',[(0,.054,.007),(0,-.034,.004),(0,-.048,-.035)],.0024,fabric,p,True)
    B('Ribbon end',(0,-.049,-.059),(.024,.002,.058),fabric,.0006,p)
    B('Hem',(0,-.05,-.081),(.025,.001,.004),gilt,.0002,p)
for j in range(1,tiers):
    for i in (1,3,4,6):
        x=(i-3.5)*spacing
        B('Angle iron',(x,-.076,zdiv[j]-.011),(.078,.007,.016),bronze,.002,wall)
        for d in [-.031,.031]:C('Stud',(x+d,-.081,zdiv[j]-.011),.0037,.002,brass,wall,F,0,12)
group('43 / Catalogue receiver')
# Use the source of library M-024 directly, including its original glass UVs.
with D.libraries.load(str(next(here.parent.glob('幕0_场景*/06.blend'))),link=False) as (src,dst):
    dst.collections=['10 / Display • serviceable']
source=dst.collections[0]
head=next(o for o in source.objects if o.name.startswith('CRT terminal') and not o.parent)
tube=next(o for o in head.children if o.get('screen')=='CRT / 06')
case=next(o for o in head.children if o.name.startswith('ABS housing'))
for ob in (head,*head.children_recursive):G.objects.link(ob)
D.collections.remove(source)
head.name='M-024 / Catalogue CRT'
head['library_id']='M-024'
head['column']=4;head['row']=1
head.rotation_euler=yaw
# Fit the complete M-024 from the bottom of the pedestal to the top of the case.
# The chassis is asymmetric about the screen. Centre the housing, not the glass.
base=next(o for o in head.children if o.name.startswith('Pedestal'))
bottom=min((base.matrix_basis@Vector(c)).z for c in base.bound_box)
top=max((case.matrix_basis@Vector(c)).z for c in case.bound_box)
factor=(crt_bay['clear_height']-.006)/(top-bottom)
head.scale=(factor,)*3
head.location=at(crt_bay.location.x-case.location.x*factor,-.031,crt_bay.location.z-bottom*factor)
tube['surface']='catalogue'
# Keep the material's source UV on channel 0 and a full 0..1 surface for future live text.
uv=tube.data.uv_layers
live=uv.new(name='Catalogue')
for loop in tube.data.loops:
    x,_,z=tube.data.vertices[loop.vertex_index].co
    live.data[loop.index].uv=(x/.755+.5,z/.595+.5)
uv.active_index=0
uv[0].active_render=True
group('44 / Reading lamps')
shade=pad('Amber silk','ffc76a',1.42)
silk=pad('Ivory silk','ffe6ab',2.08)
opal=pad('Hot filament','ffb455',3.5)
lamps=[]
for i,((col,row),(dx,depth,k,radius)) in enumerate(lamp_bays.items()):
    xx=(col-4)*spacing+dx
    zz=zdiv[-row-1]
    Lp=asset(['Pleated lamp','Student lamp'][i],81+i,at(xx,depth,zz),yaw)
    lamps.append((xx,depth,zz,k))
    Lp.scale=(k,)*3
    Lp['column']=col;Lp['row']=row
    lathe('Stepped brass foot',(0,0,.0),[(0,0),(.074,0),(.074,.008),(.07,.012),(.065,.012),(.062,.017),(.056,.021),(.035,.024),(.029,.03),(.032,.037),(.024,.039),(.02,.048),(.015,.051),(.011,.07),(.011,.139),(.019,.145),(.022,.149),(.022,.158),(.011,.161),(0,.161)],bronze,Lp)
    for z,r in [(.012,.068),(.032,.032),(.069,.014),(.131,.015),(.159,.028)]:C('Brass turning',(0,0,z),r,.004,gold,Lp)
    lathe('Stem',(0,0,.078),[(.01,0),(.019,.009),(.019,.016),(.012,.023),(.011,.043)],brass,Lp)
    if not i:
        N=96;verts=[];faces=[]
        for radius,z in [(.128,.151),(.124,.163),(.091,.209),(.062,.238),(.054,.244)]:
            for k in range(N):
                a=k*pi*2/N
                r=radius*(1 if k%2 else .94)
                verts.append((r*sin(a),r*cos(a),z))
                if len(verts)>N:
                    b=len(verts)-1;end=b+1 if k<N-1 else b+1-N
                    faces.append((b-N,b,end,end-N))
        sh=geo('Box pleats',verts,faces,(0,0,0),shade,Lp)
        sh.data.materials.append(silk)
        for f in sh.data.polygons:f.material_index=f.index%2
        for z,r in [(.151,.129),(.243,.055)]:
            lathe('Braid',(0,0,z),[(r-.001,0),(r,.002),(r-.002,.006)],brass,Lp,N=96)
        C('Cap',(0,0,.244),.054,.006,bronze,Lp)
        lathe('Finial',(0,0,.246),[(.012,0),(.005,.008),(.009,.014),(.008,.02),(0,.023)],gold,Lp)
        L('Pull',[(.076,0,.192),(.079,0,.122),(.079,0,.095)],.00125,bronze,Lp)
        C('Pull weight',(.079,0,.091),.005,.014,brass,Lp)
    else:
        lathe('Lantern cup',(0,0,.104),[(.01,0),(.046,.01),(.049,.016),(.047,.022),(.038,.026),(.037,.037),(.047,.043),(.055,.045)],brass,Lp)
        profile=[(.043,.143),(.058,.157),(.071,.179),(.073,.201),(.067,.222),(.056,.239),(.035,.253),(.026,.258)]
        lathe('Opaline flame',(0,0,0),profile,opal,Lp)
        for j in range(7):
            a=2*pi*j/7
            L('Basket rib',[((r+.0016)*cos(a),(r+.0016)*sin(a),z) for r,z in profile],.0022,bronze,Lp,True)
        for z,r in [(.15,.055),(.192,.076),(.246,.049)]:
            lathe('Keeper',(0,0,z),[(r-.002,0),(r,.002),(r-.002,.005)],brass,Lp)
        lathe('Crown',(0,0,.246),[(.057,0),(.059,.004),(.048,.007),(.035,.013),(.028,.024),(.014,.025),(.009,.03),(0,.031)],bronze,Lp)
    # The pleat loop also uses k. Read the actual instance scale.
    back=(.256-depth)/Lp.scale.y
    L('Flex',[(0,.051,.013),(.011,.089,.006),(.036,back-.037,.006),(.044,back,.019)],.0035,gasket,Lp,True)
group('94 / Archive illumination')
for i,(x,depth,z,k) in enumerate(lamps):
    point('Shade down',at(x,depth-.019,z+.127*k),1.18 if not i else .79,'ff9b3e',.043)
    for sign in (-1,1):
        point('Shelf glow',at(x+sign*(.129 if not i else .083)*k,depth-.038,z+.207*k),.54 if not i else .69,'ffb654',.045)
    area('Warm bounce',at(x,-.46,z+.15*k),at(x,depth,z+.15*k),5.6,'ff9c3e',.54,.43)
area('Sidelight',at(-1.76,-1.23,2.38),at(-.32,.06,.65),71,'76dbf5',1.43,.86)
area('Diffuse skylight',at(1.53,-1.73,2.59),at(.92,0,.46),59,'63b9f2',1.16,.67)
area('Library fill',at(.14,-2.28,1.19),at(0,0,.93),32,'ccd9ee',3.23,1.39)
area('Light across bindings',at(-1.88,-1.4,.72),at(.53,-.06,.77),22,'ffcc98',.45,.67)
screen_z=crt_bay.location.z+(tube.location.z-bottom)*factor
area('CRT bounce',at(-.04,-.39,screen_z),at(-.04,.2,screen_z+.02),2.6*(factor/.54)**2,'39cbe5',.56*factor/.54,.18*factor/.54)
