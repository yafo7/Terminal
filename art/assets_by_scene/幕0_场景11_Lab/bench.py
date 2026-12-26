"""The long desk. Coordinates match the radio workstation; Z=0 is the laminate."""
for name,number in [('CRT terminal',25),('101 keyboard',13),('Digital transceiver',7),('Intercom',26)]:
    S.objects[name]['library_id']='M-%03d'%number
S.objects['CRT / 07']['surface']='lab_crt'
S.objects['Waterfall']['surface']='lab_radio'
S.objects['VFO']['axis']='Y'
S.objects['CRT terminal'].rotation_euler.z=.044
S.objects['Intercom'].location=(-1.083,-.191,0)
S.objects['Intercom'].scale=(.89,)*3
S.objects['Trim stripe'].scale=(.969,.954,1)
S.objects['Intercom'].rotation_euler.z=.08
S.objects['Digital transceiver'].location.x=.638
# Keep radio.py's 07 keyboard transform. Route only its lead around the Lab CRT.
lead=S.objects['Keyboard lead'].data.splines[0].bezier_points
lead[1].co=(.05,.28,.015)
lead[2].co=(.134,.39,.010)
lead[3].co=(.069,.71,.011)

def faded_print(photo,source,fade):
    # Keep the original resolution and UVs. Only the ink colour changes.
    material=photo.active_material
    iw,ih=source.image.size
    ink=D.images.new(source.image.name.split('.')[0]+'-ink',width=iw,height=ih,alpha=False)
    temp=material.copy()
    tree=temp.node_tree
    node=tree.nodes.new
    bind=tree.links.new
    dye=node('ShaderNodeHueSaturation')
    dye.inputs['Saturation'].default_value=.52
    dye.inputs['Value'].default_value=.68
    bind(tree.nodes[source.name].outputs['Color'],dye.inputs['Color'])
    wash=node('ShaderNodeMixRGB')
    wash.inputs[0].default_value=fade
    bind(dye.outputs[0],wash.inputs[1])
    wash.inputs[2].default_value=(*rgb('817e76'),1)
    emission=node('ShaderNodeEmission')
    bind(wash.outputs[0],emission.inputs[0])
    bind(emission.outputs[0],next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL').inputs['Surface'])
    target=node('ShaderNodeTexImage')
    target.image=ink
    tree.nodes.active=target
    bpy.ops.object.select_all(action='DESELECT')
    photo.select_set(True)
    bpy.context.view_layer.objects.active=photo
    photo.active_material=temp
    samples=S.cycles.samples
    try:
        S.cycles.samples=1
        bpy.ops.object.bake(type='EMIT',margin=4)
        ink.pack()
    finally:
        S.cycles.samples=samples
        photo.active_material=material
        photo.select_set(False)
        D.materials.remove(temp)
    source.label='Original'
    source.location.y=-90
    printed=material.node_tree.nodes.new('ShaderNodeTexImage')
    printed.image=ink
    printed.label='Faded ink'
    printed.location=(-580,360)
    printed.extension='EXTEND'
    material.node_tree.links.new(printed.outputs[0],bs(material).inputs['Base Color'])

def lab_photo(frame,filename,fade):
    photo=next(o for o in frame.children if o.get('print')=='Print')
    tex=next(n for n in photo.active_material.node_tree.nodes if n.type=='TEX_IMAGE')
    tex.image=D.images.load(str(here/filename),check_existing=True)
    tex.extension='EXTEND'
    # The print is centred on local X/Z. Crop in UV space to keep the original JPEG.
    iw,ih=tex.image.size
    w,_,h=photo.dimensions
    scale=min(iw/w,ih/h)
    mesh=photo.data
    uv=mesh.uv_layers.active.data
    for loop in mesh.loops:
        x,_,z=mesh.vertices[loop.vertex_index].co
        uv[loop.index].uv=(.5+x*scale/iw,.5+z*scale/ih)
    mesh.update()
    faded_print(photo,tex,fade)

bpy.context.view_layer.update()
lower,upper=sorted((o for o in S.objects if o.name.startswith('Field print')),key=lambda o:o.location.z)
# Stack the lower print over the upper one so their 5 mm borders don't intersect.
lower.location.y-=.006
lab_photo(upper,'13-photo-upper.jpg',fade=.27)
lab_photo(lower,'13-photo-lower.jpg',fade=.36)
run(here/'memo.py')
for name in ('Worktop','Edge'):
    ob=S.objects[name];ob.location.x=-1.30;ob.dimensions.x+=2.80
S.objects['Frosted glass'].dimensions.x=6.84
S.objects['Frosted glass'].location.x=-1.10
group('23 / Wall handset')
with D.libraries.load(str(here.parent/'幕0_场景10_Room'/'Room.blend')) as (src,dst):
    dst.objects=['Wall intercom','Receiver','Receiver cup','Receiver cup.001','Intercom housing','Retractile cord','Setting','Cradle','Badge','Contact','Contact.001','Contact.002','Dial seat','Indicator','Indicator.001','Indicator.002','Paddle','Paddle.001','Paddle.002']
    if 'Receiver pivot' in src.objects:
        dst.objects.append('Receiver pivot')
ph=dst.objects[0]
assert len(ph.children_recursive)==len(dst.objects)-1
for o in dst.objects:G.objects.link(o)
ph.location=(1.262,.706,.734)
ph['library_id']='M-008'
bpy.context.view_layer.update()
group('24 / Long bench')
smoke=enamel('Marine enamel','354e59',.52,.33)
putty=enamel('Stone enamel','9ba8a3',.32,.38)
gunmetal=enamel('Cast zinc','1a2b35',.43,.41)
cork=grain(mat('Manila stock','b8864e',.65),210,.001)

oxblood=mat('Waxed cover','943628',.5)

gold=mat('Stamped brass','edb357',.26,.78)
lightmetal=mat('Bead blasted aluminum','bcc9c7',.39,.69)
B('Window return',(-2.583,.788,.55),(2.858,.111,2.44),smoke,.012)
for i in range(22):
    B('Blind',(-2.529,.694,.59+.034*i),(2.712,.079,.012),gunmetal,.002,None,(-.38,0,0))
for i in range(11):
    for j in range(4):
        B('Ceramic',(-1.296-i*.258,.708,.473-.254*j),(.255,.033,.252),mint,.004)
for x in [-1.147,-3.911]:
    B('Steel window channel',(x,.754,.69),(.062,.134,1.76),mint,.006)
B('Upright',(-3.97,.1,.42),(.12,1.4,2.5),gunmetal,.011)
for x in [-3.82,1.54]:
    B('Pedestal',(x,.115,-.66),(.146,1.125,1.23),smoke,.021)
B('Edge cap',(-1.30,-.529,-.052),(6.28,.008,.008),nickel,.002)
L('Microphone cable',[(-1.1,.012,.066),(-1.078,.165,.045),(-1.018,.397,.106),(-.88,.55,.097),(-.45,.62,.01)],.007,gasket,None,True)

B('Underbench apron',(-1.30,-.442,-.203),(6.23,.022,.24),gunmetal,.005)
# The original file compartment is archived separately in M-076.blend.


group('26 / Optical deck')
rack_y=.285
cd=asset('Compact disc player',75,(-1.734,rack_y-.236,.046))
deck_scale=.809
cd.scale=(deck_scale,)*3

for x in [-.33,.33]:
    for y in [.06,.45]:C('Foot',(x,y,.015),.029,.03,gasket,cd)
B('Deck case',(0,.232,.118),(.787,.497,.188),gunmetal,.012,cd)
B('Fascia',(0,-.025,.119),(.789,.044,.177),putty,.005,cd)
B('Bottom lip',(0,-.044,.044),(.781,.013,.024),iron,.002,cd)
for x in [-.378,.378]:
    for z in [.061,.189]:screw(x,-.048,z,cd,.004)
tray=part('Disc tray',(0,0,0),cd)
tray['axis']='-Y'
tray['interaction']='slide'
tray['travel_m']=.22
face('Slot',(-.112,-.053,.146),.421,.068,gasket,cd,.004,.011)
face('Eject face',(-.112,-.058,.146),.405,.056,mint,tray,.003,.013)
face('Inset line',(-.112,-.059,.13),.347,.003,black,tray,.0005,.002)
# Open/close triangle, push buttons and a recessed blue seven segment display.
face('Smoked acrylic',(.215,-.053,.149),.209,.065,gasket,cd,.003,.012)
C('Power',(-.349,-.056,.131),.022,.028,iron,cd,F)
ledpin(-.35,-.05,.176,led,cd,.004)
C('Jack',(-.3,-.051,.08),.012,.012,black,cd,F)
dial('Headphone volume',(.322,-.05,.094),.028,iron,cd)
for j in range(7):
    x=-.214+j*.065
    face('Transport detent',(x,-.052,.084),.056,.03,black,cd,.002,.009)
    face('Transport key',(x,-.061,.084),.051,.024,orange if j==6 else iron,cd,.002,.014)
    for k in range(j%3+1):B('Transport marks',(x-.004*(j%3)+k*.008,-.0616,.084),(.003,.001,.01),typeink,0,cd)
for j in range(10):
    B('Meter',(.186+j*.011,-.053,.079),(.007,.004,.009+.013*j/10),blue if j<4 else mint,0,cd)
for k in range(26):B('Deck vent',(.108+k*.009,.29,.212),(.004,.163,.002),black,0,cd)

run(here/'audio_rack.py')

group('27 / Survey lightbox')
board=asset('Tracing board',74,(-2.684,-.390,0))
board['interaction']='lightbox'
board.scale=(1.49,)*3
B('Rest',(0,.085,.021),(.593,.166,.028),gunmetal,.006,board)
B('Plinth / brushed rim',(0,.085,.034),(.59,.162,.004),nickel,.001,board)
for x in (-.235,.235):
    for y in (.034,.135):C('Isolator',(x,y,.0035),.028,.007,gasket,board)
bp=part('Tilt',(0,.021,.041),board)
bp['interaction']='tilt'
bp['open_radians']=.14
B('Annealed housing',(0,.05,.395),(.638,.093,.79),putty,.018,bp)
B('Shadow reveal',(0,-.001,.396),(.607,.023,.755),gunmetal,.009,bp)
B('Aluminium surround',(0,-.013,.396),(.596,.016,.743),lightmetal,.006,bp)
B('Gasket',(0,-.022,.396),(.586,.011,.731),gasket,.004,bp)
plate=pad('Opaline margin','e1f8ff',3.7)
# The 3:4 sheet overlaps the lit area slightly so no bare strip shows at an angle.
sheet_width=.531
sheet_height=sheet_width*4/3
sheet_z=.403
B('Diffuser',(0,-.028,sheet_z),(sheet_width-.002,.006,sheet_height-.004),plate,.003,bp)
run(here/'lightbox.py')
clip_x=-sheet_width/2
for sign in [-1,1]:
    z=sheet_z+(.246 if sign>0 else -.211)
    B('Spring clip',(clip_x,-.044,z),(.058,.022,.089),iron,.005,bp)
    C('Roller',(clip_x-.029,-.058,z),.011,.105,lightmetal,bp)
    for d in [-.033,.033]:screw(clip_x,-.056,z+d,bp,.005)
    for z in [.038,.75]:screw(.298*sign,-.008,z,bp,.006)
for i in range(47):
    B('Rule',(-.23+.01*i,-.029,.056),(.001,.002,.012 if i%5==0 else .005),silver,0,bp)
ledpin(.253,-.03,.040,led,bp,.005)
B('Rocker',(.19,-.036,.040),(.061,.025,.016),iron,.004,bp)
# Side plates on the tilting panel, and a fixed yoke supporting the pivots.
for sign in (-1,1):
    B('Lamp rail',(sign*.319,.056,.396),(.005,.069,.727),smoke,.002,bp)
    for i in range(24):
        B('Lightbox slot',(sign*.3214,.057,.489+i*.009),(.0018,.046,.0037),gasket,.0008,bp)
    B('Bearing shoe',(sign*.307,.086,.044),(.048,.141,.018),iron,.003,board)
    B('Trunnion',(sign*.325,.097,.121),(.011,.08,.164),gunmetal,.005,board,taper=.7)
    C('Friction washer',(sign*.325,.097,.199),.031,.012,nickel,board,(0,pi/2,0))
    C('Spindle',(sign*.32,.097,.199),.018,.024,iron,board,(0,pi/2,0))
    knob=dial('Tilt lock',(sign*.331,.097,.199),.023,gasket,board,True,24)
    knob.scale.y=.54
    knob.rotation_euler.z=sign*pi/2
    knob['axis']='X'
    for z in (.065,.387,.74):
        C('Side fastener',(sign*.322,.055,z),.005,.002,lightmetal,bp,(0,pi/2,0))
    B('Plinth toe',(sign*.274,.075,.02),(.031,.123,.021),smoke,.002,board)
    for z in (.093,.7):
        screw(.306*sign,-.002,z,bp,.004)
# A worn measurement bar and short metallic rails break up the lower silhouette.
B('Scale inlay',(0,-.023,.056),(.506,.005,.017),gunmetal,.0018,bp)
B('Brush guard',(0,-.024,.019),(.55,.014,.007),nickel,.0018,bp)
# Centre the tilt control on the axle.
pivot=Vector((0,.097,.199))
displacement=bp.rotation_euler.to_matrix().inverted()@(pivot-bp.location)
for child in bp.children:
    child.location-=displacement
bp.location=pivot
bp['axis']='X'
group('91 / Lab lighting')
area('Vellum spill',(-2.67,-.448,.48),(-2.72,-.504,.012),6.8,'ffefd5',.79,.16)
area('Drafting rim',(-2.18,-.263,1.386),(-2.35,-.36,.55),14,'94efff',.196,.52)
area('Clouds',(-2.58,-.86,1.65),(-2.48,-.277,.18),32,'78d9ff',1.22,.5)
area('Record spines',(-1.31,-.41,.81),(-1.88,.14,.38),3.4,'d1ebfa',.31,.49)
area('Shelf wash',(-2.44,-1.13,.99),(-1.77,.08,.363),10,'e7f4ff',.45,.27)
area('Handset rim',(1.03,.176,1.187),(1.24,.676,.764),4,'a1e0ff',.46,.23)
