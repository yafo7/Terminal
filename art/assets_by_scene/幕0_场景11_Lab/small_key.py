"""A short brass bit key. One local unit is a millimetre on the physical key."""
def build_small_key(parent,position):
    key=asset('Exchange key',78,position,(0,0,-.46),parent)
    key.scale=(.001,)*3
    bronze=enamel('Key / aged brass','b67c31',.72,.34)
    gleam=mat('Key / worn edge','edbc67',.26,.76)
    patina=mat('Key / recess','785023',.48,.63)
    spindle=(0,pi/2,0)
    # Turned shaft with a narrow stem and raised rings at the shoulder.
    profile=[(0,-11),(1.95,-11),(2.21,-10.45),(2.21,-10),(1.74,-9.75),
        (1.56,-8.3),(2.02,-8.1),(2.28,-7.87),(2.28,-7.05),(2.02,-6.78),
        (1.64,-6.68),(1.38,-6.2),(1.38,-4.86),(1.74,-4.54),(1.78,-4.24),
        (1.78,-3.86),(1.42,-3.56),(1.38,23.6),(1.32,24.35),(1.05,24.7),(0,24.7)]
    shaft=lathe('Turned key stem',(0,0,2.28),profile,bronze,key,spindle,64)
    shaft.data.materials.append(gleam)
    for poly in shaft.data.polygons:
        if poly.index//64 in (2,6,8,12,14,16):poly.material_index=1
    for x,rad in [(-9.92,1.99),(-6.72,1.8),(-4.7,1.55)]:
        C('Recessed collar',(x,0,2.28),rad,.15,patina,key,spindle,.04)
    # The paired lobes, pierced crown and inner tracery form an open bow.
    def raised(name,pts,r,metal,z=2.28,closed=False):
        ob=L(name,[(x,y,z) for x,y in pts],r,metal,key,True)
        ob.data.splines[0].use_cyclic_u=closed
        ob.data.use_fill_caps=True
        return ob
    outline=[(-10.2,0),(-11.4,2.9),(-11.15,6.25),(-12.4,8.72),(-15,9.84),
        (-18.12,9.32),(-20.32,7.22),(-21.7,4.31),(-22.4,3.38),(-25.3,1.83),(-26.15,0)]
    outer=outline+[(x,-y) for x,y in reversed(outline[1:-1])]
    raised('Trefoil bow',outer,1.26,bronze,closed=True)
    raised('Beaded rim',outer,.23,gleam,3.47,True)
    raised('Pierced crown',[(-19.8,0),(-21.7,2.85),(-24.8,2.05),(-25.46,0),
        (-24.8,-2.05),(-21.7,-2.85)],.75,bronze,closed=True)
    for side in (-1,1):
        arc=[(-11,0),(-12.65,2.3),(-14.1,3.77),(-14.85,5.61),(-13.75,6.5),(-13.44,5.65)]
        scroll=[(-14.6,4.7),(-16.8,3.9),(-18.05,4.83),(-18.5,6.05),(-17.63,6.64),(-17,6.04)]
        for pts in [arc,scroll,[(-16.65,3.88),(-18.8,2.67),(-19.8,0)]]:
            xy=[(x,y*side) for x,y in pts]
            raised('Cast scroll',xy,.8,bronze)
            raised('Polished crest',xy,.18,gleam,3.02)
        for x,y in [(-13.44,5.65),(-17,6.04)]:
            C('Scroll end',(x,y*side,2.28),1.0,1.92,gleam,key,b=.38)
    # One continuous stepped bit with true negative spaces between the teeth.
    shape=[(16,-.8),(23,-.8),(23,-6.25),(21.5,-6.25),(21.5,-4.8),
           (20.3,-4.8),(20.3,-6.25),(19.2,-6.25),(19.2,-3.22),
           (18.25,-3.22),(18.25,-5.6),(16.85,-5.6),(16.85,-4.2),(16,-4.2)]
    n=len(shape)
    vs=[(x,y,z) for z in (1.07,3.49) for x,y in shape]
    fs=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
    fs.extend((i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n))
    bevel(geo('Ward cuts',vs,fs,(0,0,0),bronze,key),.18)
    return key
