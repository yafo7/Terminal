# Common workshop components. Front faces point toward -Y, table surface at Z=0.
F=(pi/2,0,0);flat=(0,0,0)
B=box;C=cyl;L=line;T=label
def part(name,pos=(0,0,0),P=None,rot=None):return link(name,None,pos,P,rot)
def enamel(name,col,metal=.14,rough=.39):
    m=grain(mat(name,col,rough,metal),530,.00058)
    t=m.node_tree;n=bs(m)
    tc=next(a for a in t.nodes if a.type=='TEX_COORD')
    dust=t.nodes.new('ShaderNodeTexNoise');dust.location=(-870,-250)
    dust.inputs['Scale'].default_value=17;dust.inputs['Detail'].default_value=6
    t.links.new(tc.outputs['Object'],dust.inputs[0])
    ramp=t.nodes.new('ShaderNodeValToRGB');ramp.location=(-490,-160)
    for e,x,k in zip(ramp.color_ramp.elements,[.23,.77],[.78,1.09]):
        e.position=x;e.color=tuple(v*k for v in rgb(col))+(1,)
    t.links.new(dust.outputs[0],ramp.inputs[0]);t.links.new(ramp.outputs[0],n.inputs['Base Color'])
    return m
iron=enamel('Anodized iron','363a40',.56)
panel=enamel('Stove enamel','969d99',.28)
mint=enamel('Patina','547477',.4)
gasket=mat('Bakelite','171820',.34)
dull=mat('Silk / slate','2c3034',.62)
typeink=mat('Letterpress','c3bdab',.57)
ruby=mat('Ruby','cb2814',.26,.28)
led=mat('Amber indicator','ff4c12',.2,.1,5)
green=mat('Green indicator','75fa95',.2,.16,2.4)
blue=mat('Blue indicator','3cd0f9',.25,.1,2.2)
screen=mat('Smoked glass','142123',.24,.16)
knmat=enamel('Key caps','39383b',.03)
def shot(pos,tgt,width,roll=0,fstop=0,focus=None):
    group('00 / Lens & lights')
    c=link('CAM '+ID,D.cameras.new('Study camera'),pos)
    d=Vector(tgt)-c.location
    c.rotation_euler=(d.to_track_quat('-Z','Y')@Quaternion((0,0,1),rad(roll))).to_euler()
    c.data.lens=36*d.length/width;c.data.sensor_width=36;c.data.sensor_fit='HORIZONTAL'
    c.data.clip_start=.007;c.data.clip_end=80
    if fstop:
        c.data.dof.use_dof=True;c.data.dof.aperture_fstop=fstop
        c.data.dof.focus_distance=(Vector(focus or tgt)-c.location).length
    S.camera=c
    return c
def glassmat(name,num,illum=1,coat=.02):
    m=mat(name,'121d21',.37)
    tex=inode(m,next(refs.glob(num+'-*.png')),-580,360)
    n=bs(m);n.inputs['Coat Weight'].default_value=coat;n.inputs['Coat Roughness'].default_value=.34
    n.inputs['Specular IOR Level'].default_value=.12
    if illum:
        m.node_tree.links.new(tex.outputs[0],n.inputs['Emission Color']);n.inputs['Emission Strength'].default_value=illum
    else:m.node_tree.links.new(tex.outputs[0],n.inputs['Base Color'])
    return m
def film(name,p,w,h,src,corners,P,illum=1.25,sag=.014,rot=None,coat=.02):
    # The image is used solely for the print / luminous face. Corners TL,TR,BR,BL.
    m=glassmat(name,src,illum,coat);tx=next(i for i in m.node_tree.nodes if i.type=='TEX_IMAGE')
    iw,ih=tx.image.size
    a,b,c,d=[Vector((x/iw,1-y/ih)) for x,y in corners]
    v=[];f=[];uv=[];N=40 if sag else 12;M=28 if sag else 12
    for j in range(M+1):
        t=j/M
        for i in range(N+1):
            s=i/N;v.append(((s-.5)*w,-sag*(1-(2*s-1)**2)*(1-(2*t-1)**2),(t-.5)*h))
            uv.append(tuple(d.lerp(c,s).lerp(a.lerp(b,s),t)))
            if j and i:
                k=j*(N+1)+i;f.append((k-N-2,k-N-1,k,k-1))
    o=geo(name,v,f,p,m,P,uv,rot,True);o['screen' if illum else 'print']=name
    return o
def dial(name,pos,r,m,P,mark=True,flutes=24):
    a=part(name,pos,P)
    for rad_,y,h,material in [(1.15,0,.16,black),(1.08,-.09,.12,nickel),(.98,-.39,.58,m),(.91,-.7,.055,m)]:
        C(name+' / hub',(0,r*y,0),r*rad_,h*r,material,a,F,b=.044*r,N=48)
    for i in range(flutes):
        t=2*pi*i/flutes
        B('Grip',(.96*r*sin(t),-.395*r,.96*r*cos(t)),(.063*r,.53*r,.075*r),m,.02*r,a,(0,t,0),seg=1)
    if mark:B('Dial index',(-.22*r,-.738*r,.63*r),(.069*r,.021*r,.52*r),ivory,.0001,a,(0,-.33,0))
    return a
def screw(x,y,z,P,r=.005):
    C('Cross head',(x,y,z),r,.38*r,nickel,P,F,.1*r,16)
    for i in [0,1]:B('Phillips',(x,y-r*.19,z),(.23*r,.012*r,1.35*r),black,0,P,(0,.64+pi/2*i,0))
def face(name,p,w,h,m,P,r=.006,depth=.03):
    return B(name,(p[0],p[1]+depth/2,p[2]),(w,depth,h),m,r,P)
def ledpin(x,y,z,m,P,r=.009):
    C('Ferrule',(x,y,z),r*1.39,r*.66,nickel,P,F)
    C('Pilot jewel',(x,y-r*.45,z),r,r*.84,m,P,F,r*.3)
def posframe(name,p,w,h,m,P,lip=.025):
    return bezel(name,p,[(w,h,.013,.034),(w,h,.013,0),(w-.006,h-.006,.012,-.003),(w-lip,h-lip,.01,-.003),(w-lip-.016,h-lip-.016,.011,.008)],m,P)
def monitor(pos,theta,num,uv,light=1.25):
    group('10 / Display • serviceable')
    p=part('CRT terminal',pos,None,(0,0,theta))
    B('Pedestal',(.018,.228,.022),(.88,.394,.044),iron,.012,p)
    B('Rear housing',(.024,.278,.421),(.976,.445,.779),panel,.037,p,seg=6)
    B('Service gap',(.03,.091,.424),(1.003,.024,.797),iron,.009,p)
    B('ABS housing',(.03,.04,.424),(1.012,.081,.812),panel,.015,p,seg=6)
    B('Tube recess',(-.026,-.002,.422),(.842,.028,.730),black,.013,p)
    bezel('Moulded shroud',(-.026,0,.422),[(.88,.75,.013,.02),(.88,.75,.015,-.009),(.87,.74,.015,-.017),(.85,.72,.016,-.017),(.84,.71,.017,-.013)],iron,p)
    bezel('Rubber sleeve',(-.026,0,.422),[(.841,.711,.014,-.012),(.812,.678,.022,-.043),(.792,.656,.029,-.044),(.746,.586,.047,-.034),(.724,.565,.052,-.015)],gasket,p)
    film('CRT / '+num,(-.026,-.018,.422),.755,.595,num,uv,p,light,.041)
    for z in [.216,.30]:dial('Brightness',(.468,-.008,z),.021,iron,p,False,14)
    ledpin(.468,-.002,.435,green,p,.004)
    face('Power switch',(.47,-.007,.133),.049,.031,iron,p,.002,.016)
    for side in [-1,1]:
        for i in range(16):B('Exhaust louvre',(.024+side*.488,.142+i*.019,.566),(.003,.007,.178),dull,.001,p)
    for i in range(18):B('Chassis cooling',(.21+i*.012,.29,.811),(.006,.29,.002),iron,0,p)
    return p
def keys(pos,theta=0,factor=1):
    group('11 / Key matrix')
    P=part('101 keyboard',pos,None,(0,0,theta));P.scale=(factor,)*3
    B('Case undertray',(0,0,.022),(.96,.363,.044),iron,.012,P)
    a=part('Inclined tray',(0,0,.047),P,(.095,0,0))
    B('Keyboard shell',(0,0,-.006),(.967,.372,.049),panel,.009,a)
    B('Matrix',(0,.005,.019),(.918,.297,.009),gasket,.005,a)
    rows=['CTRL||ALT| |ALT||CTRL|<|v|>|0|.|+','SHIFT|Z|X|C|V|B|N|M|,|.|/|SHIFT|^|1|2|3|+','CAPS|A|S|D|F|G|H|J|K|L|:|;|ENTER|4|5|6|-','TAB|Q|W|E|R|T|Y|U|I|O|P|[|]|7|8|9|*','ESC|1|2|3|4|5|6|7|8|9|0|-|=|DEL|NUM|/|*|-']
    for j,row in enumerate(rows):
        ks=row.split('|');us=[5.4 if k==' ' else 1.67 if len(k)>1 else 1 for k in ks]
        u=.904/sum(us);x=-.452
        for i,(k,t) in enumerate(zip(ks,us)):
            w=t*u;y=(j-2)*.057+.004;x+=w*.5
            B('Key '+k,(x,y,.038),(w-.0035,.053,.029),knmat if len(k)<2 else iron,.0034,a,seg=2,taper=.85 if t<2 else .967)
            if k.strip():T('Print',k,(x-.002,y+.005,.0526),.015 if len(k)<2 else .011,typeink,a,flat)
            x+=w*.5
    for i in range(3):B('Lock LED',(.393+.018*i,.166,.019),(.011,.004,.002),[green,iron,iron][i],0,a)
    L('Keyboard lead',[(0,.17,.043),(-.05,.31,.026),(-.27,.421,.01),(-.42,.67,.019),(-.29,.91,.034)],.006,gasket,P,True)
    return P
def handset(x,y,z,P):
    C('Socket',(x,y,z),.019,.012,black,P,F)
    C('Socket ring',(x,y-.008,z),.014,.014,silver,P,F)
    C('Jack',(x,y-.024,z),.011,.033,orange,P,F)
    C('Collar',(x,y-.05,z),.009,.03,gasket,P,F)
    L('Patch lead',[(x,y-.052,z),(x+.045,y-.113,z-.031),(x+.12,y-.115,z-.04),(x+.2,y-.064,z-.014),(x+.23,y+.08,z-.09)],.006,black,P,True)
def worktop(m=panel):
    group('01 / Work surface')
    B('Worktop',(0,.13,-.043),(3.56,1.32,.085),m,.012,swap=True,uvs=.70)
    B('Edge',(0,-.51,-.075),(3.54,.034,.017),iron,.004)
def blind():
    group('02 / Laboratory partition')
    B('Backing wall',(0,1.03,1),(5,.05,3),dull)
    for i in range(35):B('Venetian slat',(0,.812,.59+.034*i),(4.2,.08,.009),iron,.002,None,(-.32,0,0))
    for i in range(-10,11):
        for j in range(4):
            B('Glazed tile',(i*.241,.873,.469-.241*j),(.239,.054,.239),panel,.003)
    for x in [-1.43,1.35]:B('Partition rail',(x,.795,.66),(.066,.12,2),iron,.007)
def ball(pos,rad_,blueish=False):
    group('50 / Optical interface')
    p=part('Spherical probe',pos,None,(-.15,0,.15))
    v=mat('Probe white','84edff' if blueish else 'fff1dc',.24,.21,3.9 if not blueish else 3.5)
    body=enamel('Graphite body','18434a' if blueish else '514445',.81,.26)
    scale=rad_;p.scale=(scale,)*3
    prof=[(sin(i*pi/120),-cos(i*pi/120)) for i in range(86)]
    lathe('Orb shell',(0,0,0),prof+[(.78,.628),(.74,.637),(0,.64)],body,p,F,96)
    for i,(r,d,m) in enumerate([(.76,.633,nickel),(.715,.674,v),(.697,.693,iron),(.667,.745,v),(.535,.751,panel),(.48,.776,v)]):
        C('Aperture '+str(i),(0,-d,0),r,.066,m,p,F,.021,96)
    for j in range(12):
        t=j*pi/6
        C('Retaining pin',(.731*cos(t),-.677,.731*sin(t)),.014,.022,black,p,F,.003,14)
    for i in range(3):B('Connector',(0,-.572,-.823+i*.034),(.166,.05,.031),nickel if i!=1 else black,.009,p)
    point('Corona',(pos[0],pos[1]-rad_*1.19,pos[2]),3.8,'0efbff' if blueish else 'fff1d9',.13)
    return p
