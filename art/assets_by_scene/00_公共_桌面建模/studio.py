"""Room 11. A painter's studio over the bay. Units are metres, Z up.
Built with the same components as the original desks. Run via build.py.
"""
R=random.Random(531)
uniform=R.uniform
cam=shot((0,-3.38,1.23),(0,0,.879),3.78,0,2.9,(-.5,-.06,1.01))
cam.data.dof.aperture_blades=7
if final:
    S.render.resolution_x=2816;S.render.resolution_y=1232
    S.cycles.samples=68;S.cycles.adaptive_threshold=.011
else:
    S.render.resolution_x=1344;S.render.resolution_y=588;S.cycles.samples=9
S.cycles.transparent_max_bounces=8
S.cycles.sample_clamp_indirect=4
def beam(name,a,b,w,d,m,P=None):
    v=Vector(b)-Vector(a)
    return B(name,(Vector(a)+Vector(b))*.5,(w,d,v.length),m,min(w*.18,.004),P,v.to_track_quat('Z','Y').to_euler(),swap=True)
def cloth(name,col):
    m=grain(mat(name,col,.83),640,.00085)
    bs(m).inputs['Sheen Weight'].default_value=.22
    return m
def glow(name,col,k=1):
    m=mat(name,col,1,0,k)
    bs(m).inputs['Base Color'].default_value=(0,0,0,1)
    bs(m).inputs['Specular IOR Level'].default_value=0
    return m
def flatmesh(name,verts,faces,m):
    o=geo(name,verts,faces,(0,0,0),m)
    o.visible_shadow=False
    return o
# A horizontally stretched bank of rainclouds over several headlands.
group('01 / Across the sound')
sky=glow('Low cloud / dusk','7ea5d4',.87)
def weather(m,scale,rangeZ,colors,strength):
    t=m.node_tree
    def node(code,x,y):
        a=t.nodes.new('ShaderNode'+code);a.location=(x,y);return a
    def connect(f,o,to,i):t.links.new(f.outputs[o],to.inputs[i])
    tc=node('TexCoord',-1550,70)
    sep=node('SeparateXYZ',-1340,380);connect(tc,'Generated',sep,0)
    vec=node('VectorMath',-1330,10);vec.operation='MULTIPLY';vec.inputs[1].default_value=scale;connect(tc,'Object',vec,0)
    noi=node('TexNoise',-1100,12)
    for k,v in [('Scale',1.5),('Detail',7.),('Roughness',.62),('Distortion',.54)]:noi.inputs[k].default_value=v
    connect(vec,0,noi,0)
    mul=node('Math',-875,55);mul.operation='MULTIPLY_ADD'
    mul.inputs[1].default_value=strength;mul.inputs[2].default_value=-strength*.5
    connect(noi,0,mul,0)
    add=node('Math',-691,279);add.operation='ADD'
    connect(sep,rangeZ,add,0);connect(mul,0,add,1)
    ramp=node('ValToRGB',-466,300)
    cr=ramp.color_ramp;cr.interpolation='B_SPLINE'
    cr.elements.remove(cr.elements[-1])
    for i,(pos,col) in enumerate(colors):
        e=cr.elements.new(pos) if i else cr.elements[0]
        e.position=pos;e.color=(*rgb(col),1)
    connect(add,0,ramp,0);connect(ramp,0,bs(m),'Emission Color')
weather(sky,(.58,1,2.35),2,[(0,'829eaf'),(.28,'afc6ca'),(.345,'c3abb7'),(.42,'8da7c5'),(.5,'4a709c'),(.62,'2f5181'),(.83,'142748'),(1,'071932')],.185)
back=flatmesh('The far sky',[(-15,11.75,-1),(15,11.75,-1),(15,11.75,6.5),(-15,11.75,6.5)],[(0,1,2,3)],sky)
sea=glow('Rain over water','4477a2',.64)
weather(sea,(.68,14,1),1,[(0,'0c234b'),(.29,'173069'),(.77,'4978a3'),(.99,'93b1ca')],.45)
flatmesh('The water',[(-13,2.8,-1.96),(13,2.8,-1.96),(13,10,.91),(-13,10,.91)],[(0,1,2,3)],sea)
def ridge(layer,y,tone,hgt,scale,offset):
    m=glow('Haze / '+str(layer),tone)
    vs=[];fs=[]
    for i in range(700):
        x=i/30-11.7
        z=.91+hgt*(.48+.42*math.cos(x*scale+offset)+.19*sin(2.26*x+offset*3)+.071*sin(6*x+offset)+.047*cos(13*x)+uniform(-.026,.03))
        vs.extend([(x,y,.79),(x,y,z)])
        if i:fs.append((2*i-2,2*i,2*i+1,2*i-1))
    flatmesh('Headland '+str(layer),vs,fs,m)
ridge(1,10.6,'758aaf',1.06,.79,2)
ridge(2,10.4,'56739a',.7,.81,-.92)
ridge(3,10.1,'3b5678',.37,1.25,.7)
# Breakwater and a slender light at the left edge of the view
town=glow('Quayside silhouettes','324a68')
lightgold=glow('Harbour sodium','ffb978',3.7)
lightwhite=glow('Navigation lights','d2eeff',3.1)
lightred=glow('Navigation red','ff6455',3.3)
B('Mole',(-6.97,9.75,.86),(4.22,.14,.124),town)
B('Breakwater end',(-4.94,9.73,.945),(.78,.13,.094),town)
C('Tower pedestal',(-4.91,9.73,1.01),.159,.078,town)
lathe('Tower',(-4.91,9.73,1.02),[(.122,0),(.074,.59),(.117,.61),(.117,.64)],glow('Pale concrete','445c71'))
C('Beacon gallery',(-4.91,9.73,1.675),.147,.037,town)
C('Lens',(-4.91,9.73,1.749),.062,.096,glow('Fresnel light','ffe1a5',13))
lathe('Cupola',(-4.91,9.73,1.799),[(.103,0),(.103,.026),(.016,.077),(.006,.168)],town)
for x in [-4.98,-4.84]:C('Lens frame',(x,9.73,1.748),.01,.128,town)
B('Quay wall',(0,9.844,.876),(19,.082,.124),town)
for i in range(193):
    x=uniform(-9,8)
    if -5.34<x<-4.5:continue
    B('Town', (x,9.89,.91), (uniform(.033,.22),.06,uniform(.075,.225)),town)
# One mesh per kind of glint, including the dim broken reflections.
def glints(name,quads,m):
    v=[];f=[]
    for x,y,z,w,h in quads:
        a=len(v);v.extend([(x-w,y,z-h),(x+w,y,z-h),(x+w,y,z+h),(x-w,y,z+h)])
        f.append((a,a+1,a+2,a+3))
    flatmesh(name,v,f,m)
for i,m in enumerate([lightgold,lightwhite,lightred]):
    vs=[];ref=[]
    for j in range([75,28,5][i]):
        x=uniform(-8,7)
        if -5.32<x<-4.71:continue
        w=uniform(.004,.019)
        vs.append((x,9.65,uniform(.901,1.02),w,uniform(.005,.014)))
        if i==0 and j==0:x=-4.91
        for k in range(R.choice([1,2,5,10,15])):
            d=uniform(.35,1.9)
            ref.append((x*(1-d/13.38)+uniform(-.042,.042),10-d,.92-.399*d,uniform(.002,.038),uniform(.001,.007)))
    glints('Distant points',vs,m)
    glints('Broken light',ref,glow('Broken light '+str(i),['d8a68b','97c4d8','c07979'][i],.76))
# Glazed doors, old sliding track and polished parquet.
group('02 / Window and joinery')
sash=enamel('Indigo steel','18232d',.43,.32)
plaster=grain(mat('Limewash','485061',.77),38,.008)
planks=wood('Old oiled boards','wood_table_001','a89890',.31,.21);planks['woodUV']=1
for i in range(34):
    x=-3.3+i*.2
    B('Long board',(x,-.65,-.018),(.199,4.5,.036),planks,.0017,uvs=.52,swap=True,off=(uniform(0,1),uniform(0,1)))
B('Right partition',(2.51,1.132,1.496),(2.69,.142,3.1),plaster,.003)
B('Side wall',(2.307,-.58,1.5),(.11,3.4,3),plaster)
for j in range(14):
    x=1.21+j*.092
    B('Dado',(x,1.041,.531),(.09,.056,1.06),veneer,.003,swap=True,off=(uniform(0,1),uniform(0,1)))
B('Dado rail',(1.86,.995,1.062),(1.39,.076,.034),walnut,.005)
B('Door sill',(-.66,1.07,.049),(3.74,.223,.092),sash,.004)
for k in range(3):
    B('Slider track',(-.66,.964+k*.06,.098),(3.74,.009,.012),silver,.001)
for k,x in enumerate([-2.49,-1.841,-.139,1.148]):
    w=.054 if k!=2 else .086
    B('Mullion',(x,1.084,1.48),(w,.132,2.96),sash,.004)
    for side in [-1,1]:
        B('Channel',(x+side*(w*.5+.003),1.095,1.48),(.009,.061,2.96),iron,.002)
        B('Bead',(x+side*(w*.5-.004),1.014,1.48),(.006,.011,2.96),nickel,.002)
for x in [-1.84,-.139]:
    B('Escutcheon',(x,1.003,.958),(.037,.018,.19),iron,.005)
    L('Door pull',[(x,1,.882),(x,.956,.91),(x,.953,1.034),(x,1,1.055)],.009,nickel,None,True)
B('Lower window rail',(-.66,1.087,.145),(3.74,.128,.093),sash,.004)
B('Top light rail',(-.66,1.087,1.929),(3.74,.097,.039),sash,.003)
# Thin rain on the glazing. The glass and drops are baked into the window view,
# never an opaque depth layer in the WebGL model.
def wetpane():
    m=mat('Blue window reflections','182d48',.174,.55)
    t=m.node_tree;mix=t.nodes.new('ShaderNodeMixShader');mix.location=(370,0)
    mix.inputs[0].default_value=.071
    tr=t.nodes.new('ShaderNodeBsdfTransparent');tr.location=(45,480)
    t.links.new(tr.outputs[0],mix.inputs[1]);t.links.new(bs(m).outputs[0],mix.inputs[2])
    t.links.new(mix.outputs[0],next(a for a in t.nodes if a.type=='OUTPUT_MATERIAL').inputs[0])
    o=flatmesh('Glass',[(-2.5,1.1,.16),(1.14,1.1,.16),(1.14,1.1,2.8),(-2.5,1.1,2.8)],[(0,1,2,3)],m);o['bake_only']=1
    drops=mat('Rain beads','adc8de',.235,.03)
    bs(drops).inputs['Transmission Weight'].default_value=.79;bs(drops).inputs['IOR'].default_value=1.334
    v=[];fs=[]
    for i in range(3350):
        x=uniform(-2.44,1.15);z=uniform(.175,2.02)
        r=.00053+.0037*R.random()**4
        h=r*uniform(1.,1.78)
        if i%57==0:h=uniform(.018,.106);r=.0017
        a=len(v);v.append((x,1.091-r,z))
        for k in range(8):
            p=k*pi/4
            v.append((x+r*cos(p)*(1-.28*sin(p))+.027*h*sin(p),1.091,z+h*sin(p)))
            fs.append((a,a+k+1,a+(k+1)%8+1))
    o=geo('Condensation',v,fs,(0,0,0),drops,smooth=True);o.visible_shadow=False;o['bake_only']=1
wetpane()
def curtain(side,start,w,hue):
    v=[];f=[];nx=105
    for j in range(43):
        z=j*.067
        for i in range(nx+1):
            u=i/nx
            drape=.075*sin(z*2.58+.63)+.018*cos(6*z)
            x=start+side*(u*w*(1+.024*sin(z*3.12))+(1-u*.67)*drape)
            t=u*43.+sin(u*15.+z*.52)*.5+.53*sin(z*1.82)*u
            y=.851+.055*cos(t)+.014*sin(2*t)+.008*cos(21*u+z*3.8)
            v.append((x,y,z+.027+.013*sin(u*39)+.023*cos(17*u)))
            if i*j:
                a=len(v)-1;f.append((a-nx-2,a-nx-1,a,a-1))
    m=cloth('Linen / midnight',hue)
    geo('Gathered drape',v,f,(0,0,0),m,smooth=True)
curtain(-1,-1.918,.758,'444763')
curtain(1,.904,.463,'36374a')

group('03 / Studio easel')
ash=wood('Paint-stained beech','fine_grained_wood','e3b582',.4,.22);ash['woodUV']=1
canvas=cloth('Stretcher / unbleached linen','ded2b7')
e=part('Lyre easel',(-.664,.257,0),None,(-.075,0,.147))
for i in [-1,1]:
    beam('Leg / beech',(i*.414,0,.006),(i*.094,0,1.52),.056,.046,ash,e)
    B('Foot',(i*.413,0,.019),(.061,.052,.035),iron,.003,e)
    for h in [.41,.58,.71,.83,1.46]:
        screw(i*(.414-.32*h/1.52),-.024,h,e,.007)
beam('Folding prop',(0,.746,.06),(0,.024,1.42),.064,.055,ash,e)
B('Mast',(0,.003,.98),(.087,.051,1.347),ash,.003,e,swap=True)
B('Rack',(0,-.024,.98),(.021,.001,1.286),iron,.0002,e)
for k in range(65):
    B('Tooth',(0,-.025,.356+k*.0194),(.018,.002,.004),brass,.0003,e,seg=1)
for z,w in [(.367,.712),(.628,.608),(1.423,.29)]:
    B('Brace',(0,.042,z),(w,.038,.064),oak,.004,e)
    C('Joint',(0,-.034,z),.018,.022,brass,e,F)
L('Travel stop',[(.004,.033,.369),(.01,.243,.299),(.015,.598,.37)],.0025,nickel,e,True)
B('Canvas ledge',(0,-.073,.685),(1.197,.145,.044),ash,.004,e)
B('Stop',(0,-.144,.712),(1.193,.016,.035),ash,.002,e)
B('Roll edge',(0,-.151,.698),(1.18,.003,.005),brass,.0006,e)
for side in [-1,1]:
    B('Ledge support',(side*.243,-.045,.624),(.058,.056,.084),oak,.004,e)
    C('Lock bolt',(side*.243,-.084,.629),.015,.029,brass,e,F)
    B('Wing key',(side*.243,-.104,.629),(.062,.012,.014),nickel,.005,e,(0,side*.45,0))
W=1.096;H=W*941/1672
cz=.709+H/2
B('Stretched linen',(0,-.057,cz),(W+.003,.054,H+.003),canvas,.003,e)
paint=grain(mat('Artwork | gesso','f3e9db',.78),920,.00046)
bs(paint).inputs['Specular IOR Level'].default_value=.18
path=here.parents[2]/'web/desk3d/public/sets/11/painting.png'
# Editable front, single 0-1 UV rectangle independent of the stretcher.
tex=inode(paint,path,-580,600);tex.name='Painting';tex.label='REPLACE IMAGE / 16:9'
paint.node_tree.links.new(tex.outputs[0],bs(paint).inputs['Base Color'])
obj=geo('Canvas artwork',[(-W/2,0,-H/2),(W/2,0,-H/2),(W/2,0,H/2),(-W/2,0,H/2)],[(0,1,2,3)],(0,-.0843,cz),paint,e,[(0,0),(1,0),(1,1),(0,1)])
obj['artwork']='painting';obj['frame_aspect']=W/H
cap=.711+H
B('Top clamp',(0,-.033,cap+.035),(.202,.114,.066),ash,.004,e)
B('Overhang',(0,-.095,cap+.013),(.218,.016,.055),ash,.003,e)
B('Felt strip',(0,-.0858,cap-.003),(.208,.003,.02),felt,.001,e)
C('Handle bolt',(0,-.121,cap+.024),.023,.043,nickel,e,F)
C('Lock',(0,-.148,cap+.024),.018,.011,brass,e,F)
B('Wing nut',(0,-.152,cap+.024),(.086,.014,.021),brass,.005,e,(0,.27,0))
for i in [-1,1]:screw(.082*i,-.103,cap+.019,e,.006)
# Layered canvases left to dry
for j in range(3):
    p=part('Spare panel',(-1.719+j*.075,.495-j*.187,.037+.011*j),None,(-.14-.027*j,-.094-.07*j,.29-j*.115))
    w=.54-j*.055;h=.909-j*.142
    if j==0:rawlinen=cloth('Raw canvas','ada394')
    B('Back of canvas',(0,0,h*.5),(w,.024,h),rawlinen,.003,p)
    for side in [-1,1]:
        B('Stretcher rail',(side*(w/2-.027),-.023,h*.5),(.038,.023,h-.015),ash,.002,p,swap=True)
        B('Stretcher brace',(0,-.023,h*.5+side*(h/2-.026)),(w-.087,.023,.036),ash,.002,p)
group('04 / Writing desk')
deck=.689
B('Writing surface',(1.017,.065,deck-.033),(1.714,.826,.066),walnut,.008,uvs=.68)
B('Front bullnose',(1.017,-.351,deck-.033),(1.715,.022,.062),veneer,.007)
B('Inlay',(1.017,-.362,deck-.021),(1.707,.002,.0025),brass,.0005)
B('Skirt',(.996,.393,.551),(1.655,.038,.16),veneer,.003)
for x in [.235,1.785]:
    for y in [-.266,.39]:
        B('Desk leg',(x,y,.321),(.053,.068,.642),oak,.004,swap=True,taper=1.32)
        B('Ferrule',(x,y,.042),(.056,.071,.084),brass,.004)
for x,w in [(.766,.992),(1.509,.468)]:
    B('Drawer interior',(x,-.015,.551),(w,.58,.127),oak,.006)
    B('Drawer face',(x,-.314,.553),(w-.008,.047,.125),veneer,.006,off=(x*.141,0))
    for k in [-1,1]:C('Handle spacer',(x+k*.064,-.352,.552),.009,.028,brass,None,F)
    B('Handle',(x,-.368,.552),(.153,.014,.014),brass,.005)
for i in range(3):
    z=.439-.137*i
    B('Drawer',(1.51,.044,z-.032),(.48,.716,.134),oak,.003)
    B('Slim drawer front',(1.51,-.334,z-.032),(.465,.042,.126),veneer,.004,off=(0,.18*i))
    C('Knob',(1.51,-.369,z-.032),.022,.031,brass,None,F)
B('Carcase edge',(1.26,.026,.337),(.022,.699,.571),oak,.005,swap=True)
group('90 / Blue hour light')
area('Window light',(-1.23,.876,1.562),(-.433,-.557,.41),97,'7bbcff',1.88,1.49)
area('North light',(.412,.777,1.482),(.631,-.466,.644),42,'88b9ff',.83,1.55)
area('Sidelight',(-1.937,-.367,1.968),(-.416,-.018,.872),47,'88b7ff',1.25,1.37)
area('Blue room bounce',(.126,-1.713,1.621),(-.35,.016,.846),23,'a1bdff',1.86,.886)
area('Easel edge',(-1.518,-1.072,1.282),(-.637,-.01,1.04),6,'ffe1c0',1.04,1.022)
area('Floor bounce',(-.484,-1.674,.44),(.446,.06,.45),9,'969cd2',2.13,.81)
area('Warm desk edge',(1.622,-.919,1.842),(.923,-.075,.702),8,'ffb68d',.631,.935)

# A 1980s personal computer, compact double floppy plinth and glass phosphor.
group('05 / Desktop computer')
absGrey=enamel('Putty / thermoplastic','aeaaa0',.04,.44)
absDark=enamel('Trim / warm stone','77736a',.05,.46)
p=part('Personal computer',(.596,.019,deck),None,(0,0,-.167))
for x in [-.191,.191]:
    for y in [.057,.33]:C('Foot',(x,y,.007),.021,.014,gasket,p)
B('Main board',(0,.191,.063),(.531,.394,.104),absGrey,.008,p)
B('Seam',(0,.191,.037),(.532,.393,.004),absDark,.001,p)
B('Faceplate',(0,-.013,.066),(.519,.022,.087),absGrey,.005,p)
face('Drive recess',(.121,-.029,.065),.248,.071,absDark,p,.004)
face('Drive slot',(.123,-.030,.07),.214,.007,black,p,.002)
face('Eject',(.193,-.036,.052),.044,.011,absGrey,p,.001)
ledpin(.043,-.031,.051,led,p,.002)
for i in range(27):face('Drive vent',(-.218+i*.0066,-.025,.058),.002,.041,dull,p,.0004)
face('Main switch',(-.028,-.029,.062),.026,.041,gasket,p,.003)
B('Monitor plinth',(0,.161,.127),(.367,.308,.03),absDark,.008,p)
B('Rotating plinth',(0,.161,.148),(.409,.324,.019),absGrey,.006,p)
mp=part('Tilting display',(0,.038,.167),p,(-.049,0,0))
B('Body',(0,.204,.216),(.531,.344,.419),absGrey,.029,mp,seg=6)
B('Seam',(0,.051,.217),(.551,.018,.443),absDark,.008,mp)
B('Moulding',(0,.014,.217),(.555,.077,.448),absGrey,.015,mp,seg=6)
bezel('Flared surround',(0,-.025,.238),[(.518,.39,.011,.007),(.519,.39,.011,-.004),(.511,.382,.015,-.01),(.484,.358,.025,-.024),(.461,.338,.037,-.022)],absDark,mp)
bezel('Cathode seal',(0,-.025,.238),[(.476,.348,.032,-.021),(.464,.338,.033,-.024),(.452,.327,.039,-.027),(.439,.316,.042,-.018)],gasket,mp)
phos=mat('Night phosphor','0e1c21',.364,.006)
tubePart=part('Glass tube',(0,-.035,.238),mp)
t=phos.node_tree;n=bs(phos);n.inputs['Coat Weight'].default_value=.046
n.inputs['Specular IOR Level'].default_value=.16
n.inputs['Coat Roughness'].default_value=.23
n.inputs['Emission Strength'].default_value=.59
tc=t.nodes.new('ShaderNodeTexCoord');tc.location=(-1140,20)
def radius():
    dist=t.nodes.new('ShaderNodeVectorMath');dist.operation='DISTANCE';dist.location=(-828,401)
    dist.inputs[1].default_value=(.41,.52,0)
    t.links.new(tc.outputs['UV'],dist.inputs[0])
    a=t.nodes.new('ShaderNodeValToRGB');a.location=(-591,484)
    for key,cn,pos in zip(a.color_ramp.elements,['376c76','09192c'],[0,.62]):
        key.position=pos;key.color=(*rgb(cn),1)
    t.links.new(dist.outputs[1],a.inputs[0])
    t.links.new(a.outputs[0],n.inputs['Emission Color'])
radius()
v=[];f=[];coords=[]
def sag(u,v):return -.028*(1-(2*u-1)**2)*(1-(2*v-1)**2)
for j in range(25):
    for i in range(33):
        u=i/32;r=j/24
        v.append(((u-.5)*.458,sag(u,r),(r-.5)*.333));coords.append((u,r))
        if i*j:
            a=len(v)-1;f.append((a-34,a-33,a,a-1))
obj=geo('Studio CRT',v,f,(0,0,0),phos,tubePart,coords,smooth=True);obj['screen']='Studio CRT'
# No story text, only a small idle cursor.
B('Block cursor',(-.176,sag(.116,.834)-.001,.111),(.009,.001,.015),glow('Cursor','a6fcef',2.45),.0003,tubePart)
face('Badge recess',(-.196,-.026,.026),.094,.023,absDark,mp,.002)
for i,m in enumerate([accent,orange,red]):B('Mark',(-.227+.008*i,-.028,.026),(.006,.002,.013),m,.0003,mp,(0,.17,0))
for i in range(3):face('Adjuster',(.139+.032*i,-.032,.023),.027,.014,absDark,mp,.001)
ledpin(.237,-.026,.023,green,mp,.003)
for i in range(20):
    for x in [-.266,.266]:
        B('Air slot',(x,.113+.011*i,.283),(.001,.0047,.115),dull,.0004,mp)
    B('Top vent',(.024+i*.0095,.237,.426),(.0048,.157,.001),dull,0,mp)
for i in range(2):
    L('Power lead',[(.141-i*.072,.373,.054),(.206,.421,.035),(.286+i*.075,.458,.002),(.318,.49,-.165),(.345,.485,-.51),(.609,.468,-.655)],.005,gasket,p,True)
keys((.595,-.194,deck),-.129,.542)
# Analog portable radio with bright tuner, grille, pushbuttons and aerial.
group('06 / Waveband receiver')
r=part('Portable receiver',(1.252,-.125,deck),None,(0,0,-.252))
rim=enamel('Satin champagne','d8c7a7',.63,.38)
for x in [-.178,.178]:
    for y in [.026,.133]:C('Rubber foot',(x,y,.007),.013,.014,gasket,r)
B('Oiled cabinet',(0,.08,.159),(.478,.18,.291),veneer,.016,r,uvs=1.6)
B('End trim',(0,-.011,.159),(.461,.009,.274),rim,.006,r)
face('Dial and grille',(0,-.018,.157),.449,.262,dark,r,.005)
face('Speaker',(-.088,-.02,.128),.256,.179,felt,r)
for i in range(38):
    x=-.213+i*.00661
    B('Wire cloth',(x,-.021,.127),(.0013,.001,.17),nickel,0,r)
for i in range(15):
    z=.046+i*.0115
    B('Horizontal grille',(-.089,-.024,z),(.247,.008,.0045),rim,.001,r)
face('Badge',(-.174,-.031,.18),.057,.026,brass,r,.002)
for k in range(3):C('Stud',(-.185+k*.012,-.032,.18),.003,.003,black,r,F)
tuner=mat('Tuner glow','f4912e',.61,.08,.61)
face('Illuminated tuning scale',(-.002,-.021,.249),.416,.047,tuner,r,.002)
for i in range(61):
    x=-.198+i*.00654
    B('Frequency tick',(x,-.022,.262),(.00095,.0007,.018 if i%5==0 else .007),dull,0,r)
    if i%10==0:T('Band marking',str(88+int(i/3)),(x,-.023,.24),.0107,dark,r)
B('Needle',(.078,-.025,.249),(.003,.002,.045),ruby,.0002,r)
for a in [-1,1]:
    dial('Tuning' if a>0 else 'Volume',(.131,-.024,.164 if a>0 else .078),.049 if a>0 else .019,brass,r,True,46)
for i in range(5):
    face('Station key',(.061+i*.032,-.033,.043),.029,.019,absGrey if i else ruby,r,.002)
for s in [-1,1]:
    C('Shoulder',(s*.18,.084,.309),.014,.015,brass,r)
    B('Handle mount',(s*.18,.084,.33),(.015,.027,.052),nickel,.005,r)
B('Carrying handle',(0,.084,.356),(.375,.031,.021),dark,.006,r)
C('Socket',(-.199,.144,.312),.019,.025,nickel,r)
for i in range(3):
    L('Antenna',[(-.199-.057*i,.144,.312+.165*i),(-.199-.057*(i+1),.144,.312+.165*(i+1))],.0042-.001*i,silver,r)
C('Aerial tip',(-.37,.144,.807),.005,.014,brass,r,(0,-.33,0))
point('Tuning spill',(1.299,-.21,.934),.116,'ffa03c',.047)
# A single down-facing shaded worklight.
group('07 / Counterweighted lamp')
lamp=enamel('Petrol enamel','1c3a40',.44,.31)
socket=(1.64,.173,deck)
lathe('Lamp base',socket,[(0,0),(.129,0),(.131,.008),(.124,.022),(.11,.034),(.045,.043),(0,.043)],lamp)
C('Edge band',(1.64,.173,deck+.013),.13,.004,brass)
C('Stem',(1.64,.173,1.101),.012,.776,brass)
C('Foot',(1.64,.173,deck+.088),.027,.094,lamp)
for z in [.749,.824,1.457,1.49]:C('Knurl',(1.64,.173,z),.019,.016,brass)
for i in [-1,1]:
    beam('Arm',(1.64,.173+i*.013,1.45),(1.238,.038+i*.013,1.565),.017,.009,lamp)
for x,y,z in [(1.64,.173,1.451),(1.238,.038,1.565)]:
    C('Pivot',(x,y,z),.034,.058,lamp,None,F)
    C('Pivot screw',(x,y-.032,z),.013,.016,brass,None,F)
shade=part('Angled shade',(1.238,.038,1.565),None,(.017,.484,0))
C('Spindle',(0,0,-.053),.043,.094,lamp,shade)
lathe('Shade', (0,0,0),[(.171,-.214),(.17,-.201),(.125,-.121),(.096,-.094),(.075,-.084),(.042,-.079)],lamp,shade)
lathe('Brass lip',(0,0,0),[(.169,-.203),(.174,-.209),(.172,-.217),(.162,-.217)],brass,shade)
porcelain=mat('Reflector','fce4bd',.63,.12,2.14)
lathe('Reflecting shell',(0,0,0),[(.162,-.215),(.163,-.203),(.089,-.104),(0,-.1)],porcelain,shade)
C('Frosted diffuser',(0,0,-.189),.148,.005,glow('Diffuser','ffe3ae',7),shade)
L('Lamp flex',[(1.64,.168,.71),(1.718,.268,.699),(1.801,.491,.657),(1.865,.509,.27)],.0045,black,None,True)
point('Tungsten',(1.133,.041,1.358),26,'ffbb73',.079,(.885,-.046,.671),97,.72)
point('Return off the desk',(1.151,-.14,.996),1.8,'ffbd80',.223)
point('On the plaster',(1.676,.38,1.297),14,'ffac69',.132,(1.852,1.01,1.246),89,.95)
group('08 / Brushes & oils')
teal=enamel('Glazed stoneware','466366',.05,.24)
bisque=mat('Biscuit','908270',.8)
oils=[mat('Oil / '+c,c,.315) for c in ['cadadb','c75233','104d76','ebb34e','386e69','273d66']]
# Rubber collar and chisel tips on brushes leaning into the rim of a jar.
st=part('Painter stool',(-1.144,-.258,0))
C('Seat',(0,0,.404),.246,.046,veneer,st,b=.008,N=80)
C('Underseat',(0,0,.375),.207,.024,oak,st,b=.004)
for k in range(4):
    a=.417+k*pi*.5
    beam('Spindle',(.202*sin(a),.202*cos(a),0),(.149*sin(a),.149*cos(a),.394),.037,.037,oak,st)
lathe('Footrest',(0,0,.154),[(.181+.008*cos(k*pi/6),.008*sin(k*pi/6)) for k in range(13)],brass,st)
jar=part('Water jar',(-.073,.038,.427),st)
lathe('Pot',(0,0,0),[(0,0),(.046,0),(.056,.009),(.064,.119),(.069,.135),(.068,.144),(.065,.146),(.062,.143),(.062,.135),(.051,.01),(0,.01)],teal,jar)
C('Slip',(0,0,.017),.0575,.019,bisque,jar)
C('Band',(0,0,.123),.0656,.009,ivory,jar)
C('Wash',(0,0,.086),.053,.003,dull,jar)
for k in range(14):
    a=2*pi*k/14
    h=uniform(.214,.38)
    tilt=uniform(.142,.316)
    b=part('Brush '+str(k),(0,0,.013),jar,(tilt,0,a))
    rad=uniform(.0028,.0058)
    C('Handle',(0,0,h*.42),rad,h*.84,R.choice([oak,brass,red,accent,gasket]),b,N=14)
    C('Ferrule',(0,0,h*.86),rad*1.35,h*.168,silver,b,N=16)
    if k%3:
        lathe('Round tip',(0,0,h*.94),[(rad*1.3,0),(rad*1.6,.011),(rad*1.22,.018),(.00021,.035)],R.choice([oak,bisque,oils[1],oils[0],gasket]),b,N=14)
    else:
        B('Flat ferrule',(0,0,h*.91),(rad*5,.007,.038),nickel,.001,b,(0,0,-a))
        B('Bristles',(0,0,h*.965+.018),(rad*5,.006,.032),oils[k%5],.002,b,(0,0,-a))
for i in range(4):
    a=part('Paint tube',(.043+i*.034,-.083+i*.049,.442),st,(0,pi/2,uniform(-.71,.52)))
    C('Crimped tube',(0,0,0),.014,.094,typeink,a,N=22)
    B('Crimp',(0,0,-.05),(.005,.037,.009),silver,.001,a)
    C('Colour',(0,0,.012),.0142,.027,oils[i],a,N=22)
    C('Cap',(0,0,.052),.008,.014,dull,a,N=18)
for i in range(165):
    s=R.random()**3*.007+.0006
    x=uniform(-.577,.577)
    C('Pigment',(x,-.1528,uniform(.689,.723)),s,.0011,R.choice(oils),e,F,N=8).scale.y=uniform(.2,.81)
for i in range(3):
    L('Resting brush',[(-.514+i*.018,-.126+.01*i,.716),(-.214,-.13+.009*i,.713)],.004,[teal,red,oak][i],e)
    L('Bristle',[(-.231,-.13+.009*i,.713),(-.174,-.129+.009*i,.712)],.005,nickel,e)
# A small, uneven stack of drawing paper on the walnut surface.
for i in range(3):
    a=part('Studies',(1.031,.129,deck+.001+i*.0015),None,(0,0,-.20+i*.084))
    B('Paper',(0,0,0),(.154,.219,.0012),canvas,.00015,a)
L('Pencil',[(.99,.034,deck+.009),(1.115,.175,deck+.009)],.004,orange)
