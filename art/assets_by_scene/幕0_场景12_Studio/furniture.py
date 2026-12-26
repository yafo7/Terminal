"""A floor easel, a kraft portfolio and a diagonal plank table."""
group('04 / Easel')
woodwork=timber('Old stained oak','fine_grained_wood','c49278')
endgrain=timber('End grain','wood_table_001','98796c')
birch=timber('Birch plywood','fine_grained_wood','dab597',.67)
for timber_mat in (woodwork,endgrain,birch):
    timber_mat['portable_tint']=list(timber_mat.diffuse_color)
canvas=fabric('Canvas edge','b8b5a8')
e=asset('Floor easel',92,(-.48,.765,.002),None,(0,0,.295))
tilt=part('Rake',(0,.023,0),e,(-.065,0,0))
hole=mat('Recess in oak','241815',.78)
for s in (-1,1):
    leg=part('Splayed front leg',(s*.418,0,.007),tilt,(0,-s*.177,0))
    B('Oak upright',(0,0,.891),(.061,.053,1.782),woodwork,.004,leg,swap=True,off=(.09*s,.21*s))
    for i in range(12):
        C('Height bore',(0,-.0266,.282+i*.082),.0058,.0009,hole,leg,F,N=14)
    beam('Folding stay',(s*.20,.024,1.214),(s*.026,.393,.944),.026,.024,woodwork,tilt)
    C('Axle cap',(s*.206,-.028,1.21),.011,.009,silver,tilt,F)
B('Upper stretcher',(0,.048,1.477),(.405,.047,.068),woodwork,.003,tilt)
B('Lower stretcher',(0,.047,.552),(.705,.047,.061),woodwork,.003,tilt)
beam('Rear leg',(0,.862,.009),(0,.213,1.489),.065,.061,woodwork,e,.004)
C('Rear leg pivot',(0,.102,1.448),.014,.126,silver,tilt,(0,pi/2,0))
for side in (-1,1):B('Hinge cheek',(side*.044,.092,1.461),(.019,.092,.096),woodwork,.003,tilt)
B('Sliding mast',(0,0,1.304),(.073,.055,1.815),woodwork,.004,tilt,swap=True)
W,H=.72,1.08
z0=.792
margin=.084
lo,hi=z0-margin,z0+H+margin
wide=W+2*margin
for z in (lo-.075,lo-.037):
    B('Slotted crossbar',(0,-.046,z),(wide+.019,.035,.017),woodwork,.003,tilt)
B('Slider web',(0,-.046,lo-.056),(.352,.035,.022),woodwork,.001,tilt)
for side in (-1,1):
    B('Slot end',(side*.436,-.046,lo-.056),(.035,.035,.022),woodwork,.002,tilt)
    C('Runner washer',(side*.302,-.067,lo-.056),.018,.005,silver,tilt,F)
    screw(side*.302,-.071,lo-.056,tilt,.011)
B('Ledge',(0,-.072,lo-.014),(wide+.047,.11,.031),woodwork,.004,tilt)
B('Paint stop',(0,-.124,lo+.001),(wide+.033,.014,.024),endgrain,.002,tilt)
board=B('Plywood drawing board',(0,-.073,(lo+hi)/2),(wide,.028,hi-lo),birch,.0025,tilt,swap=True,uvs=.78)
for i in range(3):
    B('Exposed ply',(0,-.065-.006*i,(lo+hi)/2),(wide+.0005,.0015,hi-lo+.0005),endgrain,.0003,tilt)
B('Rag paper',(0,-.088,z0+H*.5),(W+.008,.002,H+.008),canvas,.0006,tilt)
ink=grain(mat('Storm study | replaceable pigment','3c5767',.79),412,.0016)
noise_field(ink,(4,1,2.7),1.1,7,.61,
            [(.24,'212e38'),(.47,'293f4c'),(.62,'485d6a'),(.74,'618190'),(.86,'8a9fa5'),(1.1,'bbc7cd')],.31)
picture=geo('Canvas artwork',[(-W/2,0,0),(W/2,0,0),(W/2,0,H),(-W/2,0,H)],[(0,1,2,3)],
            (0,-.0894,z0),ink,tilt,[(0,0),(1,0),(1,1),(0,1)])
picture['artwork']='painting';picture['frame_aspect']=W/H
B('Clamp block',(0,-.044,hi+.034),(.114,.082,.068),woodwork,.006,tilt)
B('Upper jaw',(0,-.092,hi+.005),(.186,.031,.035),woodwork,.004,tilt)
screw(0,-.087,hi+.048,tilt,.012)
for s in [-1,1]:
    C('Clamp washer',(s*.06,-.109,hi+.004),.012,.004,silver,tilt,F)
    screw(s*.06,-.112,hi+.004,tilt,.007)

# The long edges are cut, the short ones torn. The top and bottom strips
# overlap the two uprights. Each lip casts its own thin contact shadow.
mask=grain(mat('Creped paper tape','f6efda',.86),630,.0017)
noise_field(mask,(1,1,1),122,5,.24,[(.23,'deceb0'),(.51,'f6efda'),(.77,'fffdf6')])
def tape(label,vertical,side,start,end,skew,seed):
    rng=random.Random(seed)
    n,m=128,20
    vs=[];fs=[];uv=[]
    torn=[[rng.uniform(-.002,.002) for j in range(m+1)] for k in range(2)]
    for i in range(n+1):
        u=i/n
        wave=.0009*sin(18*u+seed)+.00045*sin(54*u)
        for j in range(m+1):
            v=j/m
            cut=torn[0][j] if i==0 else torn[1][j] if i==n else 0
            along=start+(end-start)*u+cut+(v-.5)*(.011*u-.004)
            cross=(v-.5)*.037+wave+skew*(u-.5)+rng.uniform(-.00045,.00045)
            lip=(2*v-1)**8*(.00036+.00065*sin(53*u+seed)**6)
            curl=(1-u)**46*(.001+v**3*.004)+u**44*(1-v)**2*.0028
            y=(-.0902 if vertical else -.092)-lip-curl-.00026*sin(122*u+v*3)
            x,z=(side*(W/2+.01)+cross,along) if vertical else (along,side*(H/2+.01)+cross)
            vs.append((x,y,z));uv.append((u,v))
            if i*j:
                a=len(vs)-1
                face=(a-m-2,a-1,a,a-m-1)
                fs.append(face[::-1] if vertical else face)
    o=geo('Masking tape '+label,vs,fs,(0,0,z0+H/2),mask,tilt,uv,smooth=True)
    o['tape_edge']=label
    o.data.materials[0].use_backface_culling=False
tape('left',True,-1,-.59,.572,.003,243)
tape('right',True,1,-.568,.583,-.005,525)
tape('bottom',False,-1,-.392,.41,-.004,714)
tape('top',False,1,-.415,.382,.003,911)

group('05 / Brush stool')
st=asset('Painters stool',93,(-1.163,.348,0))
st.scale.z=1.124
C('Saddle',(0,0,.465),.197,.043,woodwork,st,b=.008,N=80)
C('Rim',(0,0,.437),.151,.023,endgrain,st,b=.003)
for a in [.62,.62+pi/2,.62+pi,.62+3*pi/2]:
    post=part('Splayed spindle',(.21*cos(a),.21*sin(a),.004),st,(0,-.164,a))
    lathe('Turned leg',(0,0,0),[(0,0),(.018,0),(.019,.018),(.015,.096),(.016,.27),(.021,.414),(.02,.444),(0,.444)],woodwork,post)
lathe('Footring',(0,0,.216),[(.174+.009*cos(i*pi/8),.01*sin(i*pi/8)) for i in range(17)],woodwork,st,N=76)
jar=asset('Brush pot',94,(-.039,.035,.487),st)
ceramic=grain(mat('Salt glaze','536675',.27),150,.002)
lathe('Stoneware',(0,0,0),[(0,0),(.048,0),(.052,.009),(.061,.123),(.061,.132),(.056,.134),(.055,.13),(.046,.012),(0,.012)],ceramic,jar)
C('Rim detail',(0,0,.122),.0615,.002,ivory,jar)
C('Wash',(0,0,.063),.052,.002,dull,jar)
for j in range(14):
    h=R.uniform(.216,.323);a=R.random()*2*pi
    b=part('Brush',(0,0,.013),jar,(R.uniform(.106,.372),0,a))
    r=R.uniform(.003,.005)
    C('Painted stem',(0,0,h*.421),r,h*.84,R.choice([woodwork,red,brass,dull,ivory]),b,N=12)
    C('Ferrule',(0,0,h*.915),r*1.3,h*.15,silver,b,N=14)
    hue=R.choice([oak,ivory,black,orange])
    if j%3:lathe('Point',(0,0,h*.984),[(r,0),(r*1.35,.011),(.0004,.033)],hue,b,N=12)
    else:B('Flat bristles',(0,0,h+.012),(.016,.007,.03),hue,.002,b)
for k in range(3):
    tube=part('Pigment tube',(.046+k*.021,-.093+.052*k,.502),st,(0,pi/2,.22*k-.63))
    C('Tin',(0,0,0),.013,.096,typeink,tube)
    C('Ink',(0,0,.009),.0133,.025,[ivory,orange,dull][k],tube)
    C('Lid',(0,0,.053),.008,.014,dark,tube)
    B('Crimp',(0,0,-.048),(.003,.036,.01),silver,.001,tube)

group('06 / Long table')
deck=.68
table=asset('Trestle table',95,(.33,.74,0),None,(0,0,-1.029))
boards=timber('Weathered workbench','fine_grained_wood','d6bba5',.47)
for j in range(5):
    B('Table plank',(1.22,.09+j*.18,deck-.032),(2.44,.179,.064),boards,.004,table,
      uvs=.58,off=(.174*j,.207*j))
for x in [.138,2.302]:
    for y in [.111,.789]:
        beam('Leg',(x+(-.061 if x<1 else .061),y,.003),(x,y,deck-.064),.074,.082,boards,table,.004)
    B('End batten',(x,.45,.566),(.064,.73,.107),boards,.004,table)
    B('Brace',(x,.45,.164),(.057,.72,.058),boards,.004,table)
for y in [.112,.788]:B('Apron',(1.22,y,.558),(2.13,.069,.115),boards,.004,table)
B('Stretcher',(1.22,.45,.163),(2.24,.061,.079),boards,.004,table)

group('07 / Portfolio')
folio=asset('Sketchbook',96)
folio['surface']='sketchbook';folio['page_size']=[.736,1.094]
paper=fabric('Cotton rag','e5e1d5')
run(out/'bindings.py')
portfolio(part('Folio binding',(0,0,.562),folio,F))
