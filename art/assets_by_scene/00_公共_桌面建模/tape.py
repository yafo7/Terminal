# Portable cassette recorder and interview room.
shot((.014,-1.78,.613),(0,.01,.216),2.19,-.23,2.3,(-.238,-.19,.071))
group('01 / Mahogany table')
desk=wood('Mahogany','wood_table_001','f6d5ae',.333,.16)
desk['woodUV']=True
B('Table',(0, .225,-.054),(3.34,1.33,.108),desk,.018,swap=True,uvs=.7)
B('Edge band',(0,-.436,-.066),(3.31,.018,.009),nickel,.003)
B('Apron',(0,-.356,-.211),(3.218,.086,.312),veneer,.007,swap=True)
group('05 / Observation room')
wall=enamel('Institutional paint','64736f',0,.83)
cloth=enamel('Vinyl','934a29',.04,.62)
steel=enamel('Brushed tubing','313136',.76,.31)
B('Wall',(0,2.18,.34),(6,.132,3.5),wall)
B('Floor',(0,.9,-.92),(7,5,.105),dull,.007)
for x in [-1.347,.515,1.558]:B('Wall trim',(x,2.106,.37),(.022,.058,2.824),iron,.004)
for x in [-1.33,-.74,1.68]:
    B('Filing cabinet',(x,1.768,.133),(.584,.566,1.987),iron,.018)
    for i in range(5):
        z=i*.385-.622
        face('File drawer',(x,1.463,z),.55,.362,dull,None,.01)
        face('Label holder',(x,1.46,z+.035),.15,.059,nickel,None,.002)
        face('Card',(x,1.455,z+.035),.133,.04,typeink,None,.001)
        L('Bail',[(x-.079,1.464,z-.061),(x-.079,1.415,z-.061),(x+.079,1.415,z-.061),(x+.079,1.464,z-.061)],.008,steel)
face('Frame',(-.086,2.052,.91),1.13,.724,veneer,None)
face('Mat',(-.086,2.043,.91),1.087,.682,creme,None)
face('Painting',(-.086,2.039,.91),.937,.547,oak,None)
a=part('Vacant chair',(-.336,1.162,-.054))
B('Back cushion',(0,.036,.262),(.651,.114,.611),cloth,.044,a,(-.095,0,0),seg=6)
B('Seat cushion',(0,-.256,-.16),(.686,.614,.114),cloth,.044,a,seg=6)
for side in [-1,1]:
    x=side*.296
    L('Chrome arm',[(x,-.433,-.815),(x,-.433,-.06),(x,-.397,.105),(x+.056*side,-.262,.142),(x+.056*side,-.049,.142),(x,.028,.139),(x,.066,.006),(x,.066,-.807)],.021,steel,a,True)
    B('Rest',(x+.043*side,-.196,.159),(.083,.347,.05),iron,.019,a)
group('07 / Projector')
q=part('16 mm projector',(.894,1.126,.522),None,(0,0,-.164))
B('Case',(0,.149,.0),(.361,.452,.264),iron,.027,q)
for x in [-.106,.106]:C('Spool',(x,.14,.147),.113,.091,gasket,q,F)
for i in range(13):B('Air intake',(-.12+i*.02,-.078,-.079),(.01,.008,.048),black,.001,q)
for r,y,m in [(.089,-.079,black),(.073,-.11,nickel),(.066,-.136,gasket),(.059,-.158,black),(.028,-.181,mat('Projector beam','d6fdff',.28,0,26))]:
    C('Barrel',(0,y,.046),r,.036,m,q,F,.004)
C('Collar',(0,.11,-.158),.089,.099,black,q)
for k in range(3):
    t=2*pi*k/3
    L('Tripod',[(0,.114,-.166),(.448*sin(t),.12+.448*cos(t),-1.39)],.023,steel,q)
    L('Stay',[(0,.114,-.436),(.14*sin(t),.12+.14*cos(t),-.552)],.009,nickel,q)
C('Post',(0,.11,-.277),.019,.493,steel,q)
group('10 / Recorder')
p=part('Cassette recorder',(-.253,-.137,.003),None,(0,0,.49))
housing=enamel('Charcoal injection moulding','242730',.24)
satin=enamel('Speaker grid','8e9290',.53,.28)
for side in [-1,1]:
    for j in [-1,1]:C('Rubber foot',(.094*side,.174*j,.004),.011,.009,gasket,p)
B('Shell',(0,0,.021),(.249,.405,.039),housing,.009,p,seg=4)
B('Bright piping',(0,0,.036),(.248,.405,.004),nickel,.002,p)
B('Upper half',(0,0,.046),(.247,.404,.018),gasket,.005,p)
for k in range(5):B('Grip',(-.124,-.134+.031*k,.022),(.006,.015,.012),nickel,.002,p)
B('Deck mask',(0,.027,.056),(.226,.332,.014),satin,.003,p)
B('Grille surround',(0,.117,.064),(.217,.144,.009),iron,.003,p)
B('Shadow',(0,.117,.069),(.203,.133,.002),black,.001,p)
for j in range(34):
    B('Speaker slot',(0,.054+j*.00381,.071),(.201,.0023,.0018),satin,.00058,p,seg=2)
for i in range(44):
    B('Mesh',(-.098+i*.00456,.117,.071),(.0017,.13,.0019),satin,.00044,p,seg=1)
B('Door seam',(0,-.038,.064),(.217,.159,.007),gasket,.003,p)
B('Cassette tray',(0,-.039,.067),(.207,.147,.009),nickel,.002,p)
B('Tape',(0,-.023,.071),(.17,.088,.003),screen,.002,p)
B('Label',(0,-.025,.073),(.161,.045,.002),creme,.001,p)
B('Window',(0,-.023,.074),(.089,.021,.002),black,.001,p)
for x in [-.04,.04]:
    for r,z,m in [(.019,.074,gasket),(.014,.075,iron),(.009,.076,black)]:
        C('Reel',(x,-.023,z),r,.003,m,p,b=.0003,N=36)
    for j in range(6):
        t=j*pi/3
        B('Spindle',(x+.009*cos(t),-.023+.009*sin(t),.077),(.003,.002,.002),typeink,.0003,p,(0,0,t))
for i in range(2):B('Stripe',(0,.003+i*.005,.074),(.161,.003,.001),[red,orange][i],0,p)
T('Brand','C A S S E T T E    /    R E C O R D E R',(0,-.087,.072),.007,gasket,p,flat)
T('Track','A',(-.067,-.025,.074),.014,black,p,flat)
B('Control bed',(0,-.153,.05),(.218,.075,.018),black,.002,p)
for i,c in enumerate(['REC','PLAY','REW','F.FWD','STOP','II']):
    x=-.088+i*.0352
    a=part('Paddle '+c,(x,-.154,.055),p,(.14,0,0))
    B('Rocker',(0,0,.005),(.032,.056,.02),housing if i==0 else satin,.002,a)
    T('Legend',c,(0,.017,.0154),.006,ivory if i==0 else black,a,flat)
    for j in range(3):B('Embossing',(0,-.021+j*.004,.015),(.029,.001,.001),iron,.0002,a)
    if i==0:C('Record',(0,-.002,.016),.007,.002,ruby,a)
for i in range(2):
    x=-.105 if i==0 else .105
    for z in [.18,-.106]:C('Screw',(x,z,.066),.003,.002,nickel,p)
C('Socket',(-.125,.099,.021),.01,.004,black,p,(0,pi/2,0))
C('Recording LED',(-.125,.064,.021),.003,.004,led,p,(0,pi/2,0))
group('90 / Room rig')
area('Softbox',(-.085,-.82,1.48),(-.366,1.0,.275),23,'afa2b8',.714,.619)
point('Desk pool',(-.283,.361,1.12),162,'ffc997',.1,(-.248,-.146,.02),62,.9)
area('Projector',(-.41,.42,.54),(-.232,-.171,.051),4.5,'b4faff',.147,.083)
area('Fill',(-1.278,-.274,.651),(-.192,.044,.453),7,'cb7967',1.12,.787)
area('Frosted window',(.03,1.15,1.364),(.41,2,.38),14,'82b3c6',1, .384)
area('Edge glint',(-.27,.78,.297),(-.098,.07,0),3.7,'ff9465',1.12,.033)
point('Lens',(.865,.852,.578),1.21,'86ceee',.04)
