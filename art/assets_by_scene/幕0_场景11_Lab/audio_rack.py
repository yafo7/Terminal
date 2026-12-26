"""Lab 14. Independent rack, turntable, motor control and media on the shared bench."""

def optical_display():
    # A single removable face, including the preview digits. No fixed segments behind it.
    pixels=np.zeros((112,384,4),dtype='f')
    pixels[:]=(.004,.014,.019,1)
    cyan=(.105,.78,1,1)
    for x in (68,136,246,314):
        for y in (16,94):pixels[y-4:y+4,x-18:x+18]=cyan
        for dx in (-21,21):pixels[20:91,x+dx-4:x+dx+4]=cyan
    for y in (38,72):pixels[y-5:y+5,187:197]=cyan
    im=D.images.new('CD / idle',width=384,height=112)
    im.pixels.foreach_set(pixels.ravel());im.update();im.pack()
    m=mat('CD / cyan VFD','091316',.33)
    n=bs(m);t=m.node_tree
    tx=t.nodes.new('ShaderNodeTexImage');tx.image=im
    t.links.new(tx.outputs[0],n.inputs['Emission Color'])
    n.inputs['Emission Strength'].default_value=1.8
    surface('CD remaining',(.197,.057),(.215,-.054,.149),cd,m,'cd_remaining')

def deck_link():
    # Rear DIN plug, over the open back of the shelf, down to the CRT's left panel.
    port=part('DVD power outlet',(.291,.481,.114),cd,(-pi/2,0,0))
    computer=S.objects['CRT terminal']
    socket=part('Computer peripheral outlet',(-.464,.22,.126),computer,(0,-pi/2,0))
    for plug in (port,socket):
        C('Insulating ring',(0,0,.002),.028,.008,black,plug)
        C('Socket rim',(0,0,.009),.022,.009,lightmetal,plug)
        C('Plug boot',(0,0,.034),.018,.044,gasket,plug)
        for i in range(5):
            C('Strain relief',(0,0,.058+.005*i),.015-.0009*i,.003,iron,plug,N=20)
    bpy.context.view_layer.update()
    a,b=[o.matrix_world@Vector((0,0,.05)) for o in (port,socket)]
    wire=L('DVD to computer',[a,a+Vector((0,.054,0)),(-1.455,.596,.106),
        (-1.354,.627,.057),(-1.233,.532,.016),(-1.203,.324,.012),
        (-1.171,.242,.047),b-Vector((.062,.003,0)),b],.009,gasket,None,True)
    wire['from_device']='M-075'
    wire['to_device']='M-025'

def rack_frame(x):
    group('28 / Audio rack')
    r=asset('Audio A-frame',88,(x,rack_y,0))
    paint=enamel('Rack / satin black','16191c',.43,.36)
    steel=enamel('Rack / powder coat','24272b',.62,.31)
    def cheek(name,at,width,low,high,front,top,back,m):
        v=[(at+dx,y,z) for dx in (-width/2,width/2)
           for y,z in ((front,low),(back,low),(back,high),(top,high))]
        return bevel(geo(name,v,cubeF,(0,0,0),m,r),.002,2)
    for side in (-1,1):
        X=side*.384
        for y in (-.31,.264):
            C('Level foot',(X,y,.008),.024,.016,gasket,r)
            C('Foot adjuster',(X,y,.016),.018,.005,silver,r)
        B('Base rail',(X,-.024,.031),(.039,.647,.031),steel,.004,r)
        B('Back leg',(X,.262,.23),(.035,.041,.421),steel,.004,r)
        B('Raked leg',(X,-.282,.23),(.039,.038,.435),steel,.004,r,(-.205,0,0))
        B('Brace',(X,.018,.426),(.036,.551,.039),steel,.004,r)
        cheek('Sloped cheek',.355*side,.02,.257,.835,-.283,-.163,.29,paint)
        for z,y in ((.061,-.335),(.407,-.264)):
            screw(X,y,z,r,.007)
        for z in (.302,.393,.815):
            C('Shelf pin',(side*.365,.216,z),.009,.006,iron,r,(0,pi/2,0))
    B('Optical shelf',(0,-.014,.036),(.732,.604,.020),paint,.004,r)
    B('Motor shelf',(0,.003,.267),(.696,.572,.02),paint,.003,r)
    B('Record shelf',(0,.025,.412),(.692,.532,.018),steel,.002,r)
    B('Isolation platform',(0,.053,.845),(.744,.503,.022),paint,.004,r)
    B('Cabinet back',(0,.28,.625),(.7,.019,.423),paint,.002,r)
    for at in (-.176,0,.176):
        cheek('LP divider',at,.008,.421,.834,-.234,-.149,.275,steel)
    for z,y in ((.045,-.316),(.276,-.283),(.42,-.241),(.854,-.199)):
        B('Rolled edge',(0,y,z),(.69,.003,.0025),iron,.0008,r)

def sleeves(x):
    group('29 / Physical media')
    p=asset('Record sleeves and discs',91,(x,rack_y,.421))
    rng=random.Random(809)
    colors=[mat('Uncoated spine',c,.59) for c in
            ['9bafa7','3f545d','ae5738','262c33','717e80','d1c5ab','363b41','55787b','6f3131']]
    jewel=mat('Jewel case / moulded edge','556068',.19,.28)
    # Per bay: count, supporting edge, lean in radians. Only bay 3 holds CDs.
    bays=[(3,-.345,-.072),(2,-.004,.165),(3,.004,-.025),(2,.345,.091)]
    for col,(count,edge,angle) in enumerate(bays):
        cd_case=col==2
        inward=1 if angle<0 else -1
        for i in range(count):
            if (col,i)==(1,1):
                # A shorter slate sleeve, leaving the other bays' seeded variations intact.
                w,height,y,color=.016,.363,-.164,colors[1]
            else:
                w=.023 if cd_case else rng.uniform(.012,.019)
                height=.204 if cd_case else rng.uniform(.356,.382)
                y=(-.199 if cd_case else -.154)+rng.uniform(-.013,.019)
                color=colors[rng.randrange(len(colors))]
            depth=.227 if cd_case else height
            # Rest the first top corner against the divider and the bottom edge on the shelf.
            if i==0:start=edge-height*sin(angle)
            center=start+inward*w/(2*cos(angle))
            lift=w*abs(sin(angle))/2
            root=part('Jewel case' if cd_case else 'LP sleeve',(center,y,lift),p,(0,angle,0))
            B('Slipcase',(0,depth/2,height/2),(w,depth,height),color,.0016,root)
            B('Fold',(0,0,height/2),(w*.94,.004,height),jewel if cd_case else color,.001,root)
            if cd_case:
                B('Hinge',(0,-.002,height/2),(w*.72,.002,height-.011),color,.0005,root)
                for z in (.01,height-.01):
                    B('Clasp',(0,-.003,z),(w*.81,.002,.005),lightmetal,.0004,root)
            trim=colors[(i+col+3)%len(colors)]
            B('Spine stripe',(0,-.0035,height*.87),(w*.96,.001,.015 if i%2 else .035),trim,0,root)
            for j in range(3+i%4):
                B('Spine imprint',(0,-.0036,.023+j*.006),(w*.55,.0008,.0025),typeink if i%3 else iron,0,root)
            if not cd_case:
                C('Pressed LP',(0,depth*.49,height*.5),height*.469,.003,black,root,(0,pi/2,0),N=64)
            start+=inward*(w+.0015)/cos(angle)

def motor(x):
    group('30 / Turntable motor control')
    p=asset('Turntable motor controller',90,(x,rack_y-.221,.277))
    p['controls']='M-089'
    alloy=mat('Horizontal satin aluminium','d6d8d7',.33,.52)
    tree=alloy.node_tree
    tex=tree.nodes.new('ShaderNodeTexCoord')
    stretch=tree.nodes.new('ShaderNodeVectorMath')
    stretch.operation='MULTIPLY'
    stretch.inputs[1].default_value=(8,1024,2600)
    grain_tex=tree.nodes.new('ShaderNodeTexNoise')
    grain_tex.inputs['Scale'].default_value=1
    bump=tree.nodes.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value=.00013
    bump.inputs['Strength'].default_value=.24
    tree.links.new(tex.outputs['Object'],stretch.inputs[0])
    tree.links.new(stretch.outputs[0],grain_tex.inputs['Vector'])
    tree.links.new(grain_tex.outputs['Fac'],bump.inputs['Height'])
    tree.links.new(bump.outputs[0],bs(alloy).inputs['Normal'])
    chrome=mat('Polished button rim','d4d9db',.18,.84)
    keycap=mat('Pearl silver caps','ebedec',.28,.38)
    shell=enamel('Pale aluminium sleeve','a3aaaf',.54,.39)
    for side in (-1,1):
        for y in (.048,.335):
            C('Controller foot',(side*.245,y,.008),.024,.016,gasket,p)
            C('Foot collar',(side*.245,y,.015),.025,.006,chrome,p)
    B('Folded sleeve',(0,.185,.051),(.619,.38,.07),shell,.009,p)
    B('Recessed base',(0,.177,.016),(.583,.35,.01),iron,.003,p)
    B('Faceplate seam',(0,-.005,.051),(.617,.006,.066),gasket,.002,p)
    B('Satin silver fascia',(0,-.012,.051),(.623,.014,.069),alloy,.005,p)['control']='motor'
    B('Machined lip',(0,-.019,.079),(.607,.001,.002),chrome,.0004,p)
    B('Lower bevel',(0,-.019,.026),(.607,.001,.002),lightmetal,.0004,p)
    # Flush status jewel and stamped bars leave the left third clear.
    C('Pilot recess',(-.279,-.020,.052),.009,.004,iron,p,F)
    C('Motor pilot',(-.279,-.022,.052),.006,.003,ruby,p,F)['surface']='motor_led'
    for i in range(3):
        B('Badge stroke',(-.261+i*.005,-.0195,.052),(.002,.001,.013),iron,0,p,(0,.41,0))
    for bank in (-.114,.012):
        face('Twin key recess',(bank,-.021,.051),.103,.024,iron,p,.002,.005)
        for sign in (-1,1):
            k=part('Rectangular key',(bank+sign*.0246,-.021,.051),p)
            k['axis']='Y'
            B('Key bevel',(0,-.002,0),(.046,.007,.019),chrome,.002,k)
            B('Key face',(0,-.005,0),(.043,.004,.015),keycap,.0016,k)
    for centre,count in ((.117,2),(.18,2),(.254,3)):
        for j in range(count):
            u=centre+.029*(j-(count-1)/2)
            C('Button inset',(u,-.0195,.051),.0115,.004,iron,p,F)
            key=part('Round key',(u,-.022,.051),p)
            key['axis']='Y'
            C('Button shoulder',(0,-.001,0),.0094,.006,chrome,key,F,b=.0015)
            C('Button face',(0,-.004,0),.0075,.003,keycap,key,F,b=.001)

def phono(x):
    group('31 / Phonograph')
    p=asset('Direct drive turntable',89,(x,rack_y+.044,.856))
    lacquer=enamel('Piano black','101215',.24,.24)
    bs(lacquer).inputs['Coat Weight'].default_value=.46
    alloy=mat('Bright aluminium','c8d0ce',.22,.79)
    pvc=mat('LP / vinyl','141319',.21,.16)
    for side in (-1,1):
        for y in (-.176,.174):
            C('Damper',(side*.284,y,.009),.033,.018,gasket,p)
            C('Damper rim',(side*.284,y,.014),.034,.004,alloy,p)
    B('Gloss black plinth',(0,0,.051),(.69,.464,.07),lacquer,.008,p)
    B('Motor plate',(0,0,.086),(.675,.453,.006),iron,.003,p)
    face('Maker plate',(-.263,-.233,.054),.078,.018,lightmetal,p,.001,.002)
    for i in range(4):
        B('Maker etch',(-.29+i*.008,-.234,.054),(.004,.001,.01),iron,0,p,(0,.24,0))
    drive=part('Platter',(-.077,0,.09),p)
    drive['axis']='Z'
    drive['rpm']=100/3
    # interaction_pivots.flat_player seats this assembly and builds the stylus.
    C('Record',(0,0,.04),.211,.004,pvc,drive,N=128)
    for i in range(9):
        r=.084+i*.0147
        lathe('Groove',(0,0,.042),[(r,0),(r+.0009,.00024),(r+.002,0)],gasket,drive,N=96)
    C('Label',(0,0,.0424),.069,.0008,orange,drive,N=72)
    C('Spindle tip',(0,0,.064),.006,.016,lightmetal,drive)
    pivot=part('Tonearm bearing',(.24,.118,.088),p)
    for z,r,h,m in ((.009,.054,.018,black),(.023,.047,.012,alloy),(.05,.036,.048,iron),(.08,.028,.019,alloy)):
        C('Gimbal',(0,0,z),r,h,m,pivot)
    arm=part('Pickup arm',(0,0,.078),pivot)
    arm['axis']='Z'
    arm['interaction']='tonearm'
    C('Counterweight',(0,.061,0),.03,.053,iron,arm,F)
    C('Counterweight band',(0,.067,0),.031,.005,alloy,arm,F)
    L('Tonearm tube',[(0,.06,0),(0,-.105,0),(-.036,-.20,-.003),(-.084,-.24,-.012)],.007,alloy,arm,True)
    B('Headshell',(-.098,-.254,-.014),(.034,.07,.018),gasket,.003,arm,(0,0,-.76))
    L('Finger lift',[(-.091,-.254,0),(-.05,-.279,.002),(-.026,-.28,.019)],.003,alloy,arm)
    for at in (.254,.298):
        C('Cue control',(at,-.171,.099),.017,.023,alloy,p)

optical_display()
deck_link()
rack_frame(cd.location.x)
sleeves(cd.location.x)
motor(cd.location.x)
phono(cd.location.x)
