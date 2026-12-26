"""Period hardware on the diagonal work surface."""
def on_table(name,index,x,y,heading):
    return asset(name,index,(x,y,deck),table,(0,0,heading))
group('08 / Computer')
abs1=enamel('Putty ABS','cecab9',.018,.43)
abs2=enamel('Pumice ABS','a4a192',.03,.48)
abs3=enamel('Smoked brown surround','393132',.16,.36)
pc=on_table('Ivory workstation',97,1.746,.324,.189)
# Keep the book a separate library asset, leaning on the monitor's left cheek.
bpy.context.view_layer.update()
folio.location=pc.matrix_world @ Vector((-.32342,.195,.00386))
folio.rotation_euler=(.07,0,pc.matrix_world.to_euler().z+pi/2-.05)
folio.scale=(.64,)*3
for x in [-.203,.203]:
    for y in [.03,.356]:C('Foot',(x,y,.006),.018,.012,gasket,pc)
B('Chassis',(0,.217,.082),(.558,.434,.14),abs1,.009,pc)
B('Front bezel',(0,.003,.082),(.55,.032,.137),abs1,.007,pc)
B('Cover seam',(0,.03,.081),(.559,.002,.133),abs2,.001,pc)
for j in range(18):
    for z in [.049,.107]:
        B('Intake',(-.218+.009*j,-.0136,z),(.0038,.002,.051),dull,.0009,pc)
for j,z in enumerate([.051,.11]):
    B('Bay lip',(.127,-.015,z),(.237,.012,.062 if j else .042),abs2,.002,pc)
    B('Drive',(.127,-.021,z),(.223,.009,.055 if j else .032),abs3,.002,pc)
    B('Slot',(.125,-.026,z),(.204,.003,.007),black,.001,pc)
    B('Eject',(.086+j*.073,-.03,z),(.017,.013,.047 if j else .022),dark,.002,pc)
    ledpin(.214,-.027,z-.009,green if j else black,pc,.0015)
C('Lock pin',(-.02,-.016,.054),.009,.012,nickel,pc,F)
C('Swivel',(0,.19,.158),.167,.015,dark,pc,b=.002)
B('Cradle',(0,.181,.17),(.381,.331,.019),abs2,.005,pc)
crt=part('Tilting monitor',(0,.015,.179),pc,(-.038,0,0))
B('Deep shell',(0,.167,.239),(.522,.286,.466),abs1,.011,crt,seg=4)
B('Tapered neck',(0,.33,.238),(.421,.178,.353),abs1,.019,crt,seg=6)
B('Shoulder shadow',(0,.048,.24),(.527,.011,.471),abs2,.005,crt)
B('Face surround',(0,.018,.24),(.532,.055,.476),abs1,.009,crt,seg=5)
bezel('Bezel',(0,-.012,.269),[(.515,.403,.006,.005),(.512,.402,.006,-.004),
    (.497,.389,.009,-.006),(.473,.366,.016,.001),(.466,.355,.023,.001)],abs3,crt)
bezel('Cushion',(0,-.014,.269),[(.469,.36,.021,-.002),(.446,.339,.026,-.003),
    (.438,.331,.032,.002)],gasket,crt)
panelmat=mat('Anti-glare LCD','101920',.43,.02,.55)
bs(panelmat).inputs['Specular IOR Level'].default_value=.12
# The still uses a snapshot of the same terminal canvas that drives the live panel.
if (out/'lcd.png').exists():
    tx=inode(panelmat,out/'lcd.png',-480,320)
    panelmat.node_tree.links.new(tx.outputs[0],bs(panelmat).inputs['Emission Color'])
    bs(panelmat).inputs['Emission Strength'].default_value=1.15
w,h=.2256,.1692
glass=geo('LCD active area',[(-w,0,-h),(w,0,-h),(w,0,h),(-w,0,h)],[(0,1,2,3)],
          (0,-.0114,.269),panelmat,crt,[(0,0),(1,0),(1,1),(0,1)])
glass['screen']='Studio';glass['surface']='studio_lcd'
B('Fascia',(0,-.012,.033),(.511,.011,.053),abs2,.002,crt)
for j in range(19):
    B('Speaker slot',(-.222+j*.007,-.018,.033),(.003,.003,.039),dull,.0009,crt)
B('Badge',(-.012,-.019,.033),(.032,.004,.032),abs3,.001,crt)
for j in range(5):B('Badge inlay',(-.012,-.0215,.026+j*.0036),(.021,.001,.0012),silver,0,crt)
for x in [.078,.111]:
    C('Trim',(x,-.019,.032),.009,.005,abs1,crt,F)
    B('Index',(x,-.022,.032),(.001,.001,.006),dark,0,crt)
B('Power socket',(.194,-.018,.033),(.034,.004,.034),abs3,.002,crt)
B('Switch',(.194,-.022,.033),(.029,.006,.029),abs1,.003,crt)
ledpin(.157,-.019,.035,green,crt,.002)
for i in range(24):
    for s in [-1,1]:
        B('Exhaust',(s*.261,.109+.0075*i,.206),(.0015,.003,.11),dull,.0005,crt)
    B('Exhaust roof',((i-12)*.01,.222,.472),(.004,.132,.0014),dull,0,crt)
L('Display cord',[(.12,.417,.343),(.14,.463,.148),(.19,.439,.085)],.005,dark,pc,True)

group('09 / Input')
knmat=enamel('Pale keys','c9c6bc',.02,.53)
panel=abs1;iron=abs2;typeink=dull
kb=keys((1.717,.134,deck),.108,.536)
kb.parent=table;kb['library_id']='M-098'
mouse=on_table('Two-button mouse',99,2.112,.207,.34)
mouse.scale=(.82,1.26,1)
lathe('Mouse case',(0,0,0),[(0,0),(.047,0),(.051,.007),(.049,.021),(.044,.032),(.039,.035),(0,.036)],abs1,mouse)
C('Mouse band',(0,0,.022),.049,.0019,abs3,mouse)
B('Split',(0,.022,.036),(.0014,.037,.0007),abs3,0,mouse)
L('Mouse cable',[(0,.046,.015),(.058,.121,.006),(.09,.274,.004),(-.05,.335,.004),(-.146,.35,.006)],.002,gasket,mouse,True)

group('10 / Radio')
r=on_table('Pocket receiver',101,.46,.516,.842)
r.scale=(1.17,)*3
case=enamel('Portable charcoal','302f31',.23,.44)
rim=enamel('Brushed aluminium','9c948b',.62,.35)
for x in [-.137,.137]:B('Pad',(x,0,.004),(.034,.063,.008),gasket,.001,r)
B('Radio shell',(0,0,.08),(.346,.079,.146),case,.008,r)
B('Face trim',(0,-.04,.08),(.335,.004,.136),rim,.004,r)
B('Radio face',(0,-.043,.08),(.33,.004,.131),dark,.003,r)
B('Loudspeaker',(-.061,-.046,.061),(.189,.004,.08),felt,.002,r)
for k in range(14):
    B('Speaker bar',(-.061,-.049,.021+k*.006),(.188,.003,.0017),rim,.0005,r)
dial('Tuning',(.118,-.046,.066),.03,rim,r,True,38)
dial('Volume',(.065,-.046,.06),.014,rim,r,True)
dial_light=mat('Warm tuning strip','f3a566',.42,.06,1.40)
scale=B('Scale',(0,-.046,.124),(.308,.002,.025),dial_light,.001,r)
scale['surface']='studio_tuner'
for j in range(51):
    B('Scale tick',(-.145+j*.0058,-.0473,.132),(.0006,.0006,.007 if j%5==0 else .003),dark,0,r)
    if not j%10:T('Band',str(88+int(j*.4)),(-.145+j*.0058,-.0477,.119),.006,case,r)
B('Needle',(.064,-.048,.124),(.001,.001,.021),ruby,.00015,r)
for j in range(6):B('Preset',(.054+j*.018,-.049,.021),(.015,.006,.008),red if j==0 else abs2,.001,r)
for s in [-1,1]:C('Bail',(s*.133,0,.167),.0034,.033,rim,r)
B('Grip',(0,0,.182),(.272,.011,.009),case,.003,r)
C('Mount',(-.153,.02,.154),.007,.011,nickel,r)
beam('Whip',(-.153,.02,.159),(-.233,.02,.379),.003,.003,rim,r,.0007)
C('Tip',(-.233,.02,.379),.003,.006,case,r)

group('12 / Pocket book')
book=on_table('Pocket notebook',102,1.062,.286,.61)
diary(book)
