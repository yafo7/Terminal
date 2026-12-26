"""Local +Z is the outside of a closed front cover. Both hinges turn about Y."""
wax=swatch('Waxed kraft','wax',.57,.84)
bs(wax).inputs['Coat Weight'].default_value=.13
bs(wax).inputs['Coat Roughness'].default_value=.46
leather=swatch('Oxblood hide','hide',.58,.56)
raw=grain(mat('Skived leather','663c29',.74),460,.0008)
thread=fabric('Flax thread','c6a475')
binding=fabric('Brown book linen','654531')
cord=fabric('Braided elastic','231c19')
antique=mat('Old gilt','d6a24a',.37,.71)
parchment=fabric('Buff endpaper','dbc49a')
edge=fabric('Paper edge','b2946a')
def skin(name,pos,size,m,r,parent):
    o=B(name,pos,size,m,r,parent,seg=4)
    uv=o.data.uv_layers.new()
    for p in o.data.polygons:
        for i in p.loop_indices:
            x,y,z=[a/b+.5 for a,b in zip(o.data.vertices[o.data.loops[i].vertex_index].co,size)]
            uv.data[i].uv=(x,y) if p.index<2 else (x,z) if p.index in (2,4) else (z,y)
    return o
def hinge(parent,x,z):
    o=part('Cover hinge',(-x,0,z),parent)
    o['book_part']='cover';o['open_radians']=pi
    return part('Front cover',(x,0,0),o)
def wrap_group(parent):
    o=part('Removable fastening',(0,0,0),parent)
    o['book_part']='fastening'
    return o
def seam(parent,x,y,z,step,width,material):
    verts=[];faces=[]
    for sign in (-1,1):
        for a,b in [((-x,sign*y),(x,sign*y)),((sign*x,-y),(sign*x,y))]:
            count=round((x if a[0]!=b[0] else y)*2/step)
            direction=Vector(b)-Vector(a)
            normal=Vector((-direction.y,direction.x)).normalized()*width
            for i in range(count):
                v=len(verts)
                for k in (.1,.82):
                    xy=Vector(a)+direction*((i+k)/count)
                    for j in range(5):
                        lin=xy+normal*cos(j*pi*.4)
                        verts.append((lin.x,lin.y,z+width*sin(j*pi*.4)))
                for j in range(5):
                    q=v+(j+1)%5;faces.append((v+j,q,q+5,v+j+5))
    geo('Saddle stitching',verts,faces,(0,0,0),material,parent,smooth=True)

def portfolio(p):
    # Rigid boards converge on the tied edge. Keep this cant below the hinge
    # so opening the cover cannot reset the angle or detach its fittings.
    width,spine,mouth,board=.77,.060,.030,.0046
    slope=(spine-mouth)/(2*width)
    pitch=math.atan(slope)
    def outside(x):return spine/2-slope*(x+width/2)
    center=outside(0)-board/2
    cover=hinge(p,width/2,(spine-board)/2)
    cover.location.z=-slope*width/2
    cover.rotation_euler.y=pitch
    back=part('Back board',(0,0,-center),p,(0,-pitch,0))
    skin('Wax paper front',(0,0,0),(width,1.124,board),wax,.002,cover)
    skin('Wax paper back',(0,0,0),(width,1.124,board),wax,.002,back)
    B('Inner paste-down',(0,0,-.0027),(.74,1.096,.0009),parchment,.0003,cover)
    B('Spine cloth',(-.386,0,0),(.012,1.124,spine),binding,.003,p)
    for sign,parent in [(1,cover),(-1,back)]:
        B('Linen reinforcement',(-.362,0,sign*.0024),(.047,1.123,.0012),binding,.0005,parent)
        B('Pressed fold',(-.332,0,sign*.0023),(.002,1.118,.0005),raw,.0002,parent)
    seam(cover,.369,.546,.0024,.011,.0008,raw)
    seam(cover,.361,.538,.0024,.011,.0006,thread)
    # Individual sheets retain their gauge, with more space at the rigid fold.
    for i in range(15):
        f=(i-7)/7
        B('Drawing paper',(.001,0,f*(center-.0044)),(.736+R.uniform(-.002,.002),1.094,.0011),
          paper if i%4 else parchment,.00035,p,(0,math.atan(f*slope),.0015*sin(i)))
    x=.266
    for s in (-1,1):
        C('Leather keeper',(x,s*.095,.0094),.035,.004,raw,cover,b=.0015,N=56)
        C('Underlay',(x,s*.095,.0049),.014,.0052,binding,cover)
        C('Brass eyelet',(x,s*.095,.0124),.010,.0024,antique,cover,b=.001)
        C('Eyelet opening',(x,s*.095,.0137),.004,.0006,cord,cover)
    ties=wrap_group(p)
    for s in (-1,1):
        h=outside(x+s*.005)+.00245
        L('Elastic',[(x+s*a,s*b,c) for a,b,c in [
            (.018,.095,outside(x+s*.018)+.00245),(.005,.553,h),(.005,.560,h),
            (.005,.563,h-.001),(.005,.5645,h-.004),(.005,.5645,-h+.004),
            (.005,.563,-h+.001),(.005,.560,-h),(.005,.551,-h),(0,0,-outside(x)-.00245)
        ]],.00245,cord,ties)
        L('Elastic',[(x+a,s*b,outside(x+a)+lift) for a,b,lift in [
            (.018,.095,.00245),(.015,.11,.00245),(0,.115,.00245),(-.015,.11,.00245),
            (-.019,.095,.00245),(-.019,.068,.00245),(0,0,.0076 if s>0 else .00245),
            (.019,-.068,.00245),(.018,-.095,.00245)
        ]],.00245,cord,ties)

def diary(p):
    rng=random.Random(2310)
    ivory_page=fabric('Rag stock','e4d4ad')
    russet=fabric('Weathered stock','bc8959')
    grey_page=fabric('Faded ledger','c0b79b')
    atlas=swatch('Aged stationery','paper',.88,.52)
    stocks={ivory_page:(0,1),parchment:(1,1),grey_page:(0,0),russet:(1,0)}
    ink=mat('Faded ruling','765339',.82)
    lace=fabric('Raw muslin','d8c9aa')
    string=fabric('Dyed thong','2e1713')
    seal=mat('Vermilion sealing wax','9f2d1d',.36)
    relief=mat('Polished sealing wax','ca5530',.29)
    p['surface']='diary'
    skin('Back hide',(0,0,.006),(.184,.248,.006),leather,.0028,p)
    skin('Round back',(-.09,0,.025),(.012,.247,.044),leather,.005,p)
    cover=hinge(p,.089,.047)
    skin('Front hide',(0,0,0),(.184,.248,.005),leather,.0024,cover)
    seam(cover,.087,.119,.0026,.004,.00038,thread)
    for i in range(16):
        B('Signature',(-.001,0,.0102+.00192*i),
          (.171+rng.uniform(-.004,.003),.231+rng.uniform(-.004,.004),.00183),
          rng.choice([ivory_page,parchment,grey_page,edge]),.00055,p,(0,0,rng.uniform(-.013,.013)))
    for i in range(5):
        B('Page tab',(.083,.087-.041*i,.016+i*.004),(.022,.024,.0009),
          [raw,thread,ivory_page,binding,russet][i],.00035,p,(0,0,.07*cos(i)))
    for i in range(3):
        B('Ribbon marker',(-.061+i*.053,-.116,.014+i*.007),(.008,.039,.00085),
          [binding,thread,raw][i],.00033,p,(0,0,.25*cos(i)))
    def scrap(parent,loc,w,h,material,angle=0,fray=.00075):
        card=part('Paper slip',loc,parent,(0,0,angle))
        vs=[(0,0,0)]
        coords=[(0,0)]
        for k in range(4):
            for j in range(33):
                a=j/33-.5
                x,y=[(a,-.5),(.5,a),(-a,.5),(-.5,-a)][k]
                lift=.00024*(4*x*y)**6 if min(w,h)>.08 else 0
                vs.append((x*w+rng.uniform(-fray,fray),y*h+rng.uniform(-fray,fray),
                           rng.uniform(0,.00017)+lift))
                coords.append((x,y))
        u,v=stocks[material]
        uv=[((u+.5+.987*x)/2,(v+.5+.987*y)/2) for x,y in coords]
        geo('Deckled edge',vs,[(0,i,1+i%132) for i in range(1,133)],(0,0,0),atlas,card,uv)
        return card
    def clip(parent,loc,angle):
        L('Bent brass wire',[(.007,-.012,0),(.007,.013,0),(.004,.018,0),(-.003,.018,0),
          (-.007,.014,0),(-.007,-.016,0),(-.004,-.02,0),(.002,-.02,0),(.004,-.016,0),
          (.004,.009,0),(.002,.012,0),(-.001,.012,0),(-.003,.009,0),(-.003,-.009,0)],
          .00068,nickel,part('Paper clip',loc,parent,(0,0,angle)),True)
    def ruled(parent,x,y,w,h,z,n):
        for j in range(n):
            B('Ruling',(x,y+h*(j/(n-1)-.5),z),(w,.00032,.00009),ink,0,parent)
    # Inside the left cover, all elements face down when the journal is shut.
    left=part('Inside front board',(0,0,-.0027),cover,(0,pi,0))
    scrap(left,(0,0,0),.168,.229,grey_page)
    ledger=scrap(left,(.003,.003,.0004),.148,.207,ivory_page,-.024)
    ruled(ledger,0,0,.14,.19,.0004,19)
    for x in (-.051,.04,.061):B('Ledger column',(x,0,.00045),(.00038,.19,.00008),russet,0,ledger)
    scrap(left,(-.008,-.033,.001),.147,.103,russet,-.064,.0016)
    card=scrap(left,(-.009,-.036,.00143),.139,.092,parchment,-.064)
    ruled(card,.022,-.018,.069,.026,.00038,4)
    clip(left,(-.068,-.029,.0024),1.42)
    scrap(p,(0,0,.0404),.166,.227,parchment)
    scrap(p,(.041,.016,.041),.088,.123,ivory_page,.1)
    scrap(p,(-.003,0,.0415),.161,.222,russet,-.018)
    fold=scrap(p,(-.011,.001,.042),.14,.219,parchment,-.021)
    for y in (-.05,.05):
        for sign in (-1,1):
            B('Form edge',(.057*sign,y,.0005),(.00062,.096,.0001),ink,0,fold)
            B('Form edge',(0,y+sign*.048,.0005),(.115,.00062,.0001),ink,0,fold)
        for x in (.047,.05):
            B('Header line',(x,y,.0006),(.00048,.096,.0001),ink,0,fold)
    # Muslin and paper label, held down by a narrow ribbon at both ends.
    label=part('Frayed muslin',(.015,.071,.00291),cover,(0,0,.059))
    # Leave gaps between warp and weft so the leather shows through the cloth.
    strands=[];faces=[]
    for across in (False,True):
        for j in range(-15 if across else -35,16 if across else 36):
            y=j*.00168+rng.uniform(-.00012,.00012)
            length=.060 if across else .026
            a=-length+rng.uniform(-.002,.002)
            b=length+rng.uniform(-.002,.002)
            i=len(strands)
            for t in range(9):
                x=a+(b-a)*t/8
                line=y+.00028*sin(j*.28+t*1.17)
                z=.00018 if across else 0
                for side in [-.00055,.00055]:
                    strands.append((x,line+side,z) if across else (line-side,x,z))
                if t:
                    k=i+t*2
                    faces.append((k-2,k,k+1,k-1))
    geo('Loose linen weave',strands,faces,(0,0,0),lace,label)
    for j in range(40):
        x=rng.uniform(-.059,.059);s=rng.choice([-1,1])
        L('Fray',[(x,.021*s,.00017),(x+.001,.026*s,.00032),
          (x+rng.uniform(-.004,.004),s*rng.uniform(.028,.033),.00062)],.00018,lace,label)
    scrap(label,(-.004,0,.0006),.098,.034,ivory_page,-.043)
    for sign in (-1,1):
        L('Tie ribbon',[(sign*.052,-.009,.001),(sign*.043,.016,.002),
          (sign*.032,.018,.001),(sign*.025,.014,.001)],.0014,thread,label,True)
    scrap(cover,(0,-.098,.0029),.181,.032,grey_page,.02)
    slip=scrap(cover,(-.045,-.081,.0033),.07,.047,ivory_page,.056)
    ruled(slip,.009,.004,.04,.017,.00042,3)
    scrap(cover,(0,-.103,.0038),.176,.011,parchment,.028)
    clip(cover,(.065,-.091,.0048),-.78)
    stamp=part('Wax seal',(-.006,-.084,.004),cover)
    C('Seal',(0,0,.0016),.0158,.0032,seal,stamp,b=.0015,N=52)
    lathe('Wax rim',(0,0,.003),[(.013+.0012*cos(i*pi/8),.0012*sin(i*pi/8))
          for i in range(17)],relief,stamp,N=54)
    L('Pressed flower',[(.009*cos(t)*(.78+.22*cos(5*t)),.009*sin(t)*(.78+.22*cos(5*t)),.00335)
      for t in [j*pi/48 for j in range(97)]],.00068,relief,stamp)
    C('Seal centre',(0,0,.0035),.0021,.0009,relief,stamp)
    ties=wrap_group(p)
    for s in (-1,1):
        k=s*.002
        L('Leather tie',[(0,.011+k,.052),(.09,.012+k,.052),(.095,.012+k,.049),
          (.096,.012+k,.006),(.091,.012+k,.0019),(-.091,.011+k,.0019),
          (-.098,.011+k,.006),(-.098,.011+k,.048),(-.094,.011+k,.052),
          (-.008,.011+k,.052),(0,.011-k,.055),(.006,.011+k,.052)],.0018,string,ties)
        L('Loose ends',[(.003,.012,.054),(-.022,-.012,.054),(-.055+k,-.098,.055),
          (-.049+k,-.117,.053),(-.036+k,-.128,.033),(-.023+s*.014,-.137,.006)],.00145,string,ties,True)
    tag=part('Brass pendant',(.055,-.012,.052),ties,(0,0,.30))
    outline=[(-11,-19),(-8,-16),(-10,-12),(-9,-7),(-11,-3),(-10,5),(-12,12),
             (-9,17),(-4,18),(1,17),(10,19),(9,14),(11,8),(9,1),(11,-8),
             (9,-12),(11,-17),(4,-16),(-2,-18)]
    n=len(outline)
    sides=[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    medal=geo('Hammered tag',[(x*.001,y*.001,z) for z in (-.0011,.0011) for x,y in outline],
              [tuple(range(n)),tuple(reversed(range(n,2*n))),*sides],(0,0,0),antique,tag)
    bevel(medal,.00048)
    C('Hole',(0,.014,.0013),.0023,.0006,string,tag)
    lathe('Split ring',(0,.02,.003),[(.007+.0008*cos(i*pi/6),.0008*sin(i*pi/6))
          for i in range(13)],antique,tag,(.72,0,0))
