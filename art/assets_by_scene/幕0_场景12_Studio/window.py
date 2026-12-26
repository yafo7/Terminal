"""Open water and a tall steel-framed bay. All distances are metres."""
group('01 / Rain offshore')
def outside(name,y,low,high,m):
    o=geo(name,[(-13,y,low),(13,y,low),(13,y,high),(-13,y,high)],[(0,1,2,3)],(0,0,0),m)
    o.visible_shadow=False
    o.visible_diffuse=False
    return o
sky=mat('Stratus','b7cad7',1)
noise_field(sky,(.61,1,.71),.65,6,.28,[(.23,'6e869c'),(.49,'98b2c7'),(.72,'c7e1f5'),(.87,'e0efff')],.24,1.10)
outside('Cloud layer',9.8,.76,10,sky)
sea=mat('Rain on the sea','7991a2',1)
noise_field(sea,(1.45,1,25),2.2,6,.32,[(.28,'334e62'),(.66,'647e94'),(.85,'819cb3'),(1.15,'a3bcd0')],.51,1.00)
water=outside('Sea',9.6,-2.1,1.03,sea)
water['surface']='studio_sea'
# Keep the horizon stationary while the noise rolls through the water.
field=next(n for n in sea.node_tree.nodes if n.type=='TEX_NOISE')
flow=sea.node_tree.nodes.new('ShaderNodeVectorMath')
flow.operation='ADD'
flow.location=(-1180,210)
sea.node_tree.links.new(field.inputs[0].links[0].from_socket,flow.inputs[0])
sea.node_tree.links.new(flow.outputs[0],field.inputs[0])
for frame in range(1,290,6):
    angle=2*pi*(frame-1)/144
    flow.inputs[1].default_value=(.14*sin(angle),.21*(1-cos(angle)),.24*sin(angle))
    flow.inputs[1].keyframe_insert('default_value',frame=frame)
# A bank of mist softens the horizon. Rain is much finer than the window bars.
def veil(name,color,amount):
    m=mat(name,color,1,0,1.75)
    t=m.node_tree
    mix=t.nodes.new('ShaderNodeMixShader')
    tr=t.nodes.new('ShaderNodeBsdfTransparent')
    mix.inputs[0].default_value=amount
    t.links.new(tr.outputs[0],mix.inputs[1])
    t.links.new(bs(m).outputs[0],mix.inputs[2])
    t.links.new(mix.outputs[0],next(n for n in t.nodes if n.type=='OUTPUT_MATERIAL').inputs[0])
    return m,mix
mist,mix=veil('Salt mist','c3d2de',.3)
t=mist.node_tree
tc=t.nodes.new('ShaderNodeTexCoord')
sep=t.nodes.new('ShaderNodeSeparateXYZ')
t.links.new(tc.outputs['Generated'],sep.inputs[0])
ramp=t.nodes.new('ShaderNodeValToRGB')
cr=ramp.color_ramp;cr.interpolation='B_SPLINE'
cr.elements[0].color=(0,0,0,1);cr.elements[1].color=(0,0,0,1)
cr.elements.new(.5).color=(.165,.165,.165,1)
t.links.new(sep.outputs['Z'],ramp.inputs[0]);t.links.new(ramp.outputs[0],mix.inputs[0])
outside('Mist',9.4,-.02,2.08,mist)['bake_only']=1
for k,count in enumerate([1150,320,86]):
    rain,_=veil('Rain streaks '+str(k),'d3e7f2',[.15,.28,.38][k])
    vs=[];fs=[];uv=[]
    for i in range(count):
        x=R.uniform(-3.04,3.04);z=R.uniform(.09,4.95)
        x+=.33*(z-2.52)
        h=.019+R.random()**3*.48
        w=R.uniform(.0015,.006)
        dx=h*(.33+.035*sin(x*7+z)+R.uniform(-.071,.05))
        a=len(vs)
        vs.extend([(x,0,z),(x+w,0,z),(x+dx+w*.38,0,z+h),(x+dx,0,z+h)])
        # Per-drop seed and height above the tail survive the glTF conversion.
        uv.extend([(i/count,0),(i/count,0),(i/count,h),(i/count,h)])
        fs.append((a,a+1,a+2,a+3))
    o=geo('Fine rain',vs,fs,(0,3.68+k*.1,0),rain,None,uv)
    o['rain_layer']=k+1;o.visible_shadow=False
    # Repeated sheets for Cycles playback. The Web vertex shader wraps each
    # drop independently, so it only needs the original mesh.
    for n in (0,1):
        sheet=o if not n else o.copy()
        if n:
            G.objects.link(sheet)
            sheet.animation_data_clear()
            sheet['bake_only']=1
        period=[48,36,32][k]
        for f in range(289):
            dz=4.86*(n-(f%period)/period)
            sheet.location=(.33*dz,3.68+k*.1,dz)
            sheet.keyframe_insert('location',frame=1+f)

group('02 / Plaster and ash')
plaster=grain(mat('Blue grey limewash','8795a3',.94),32,.0075)
noise_field(plaster,(1,1,1),1.6,7,.15,[(.21,'737c84'),(.76,'848c92')])
trim=enamel('Skirting','697c8e',.02,.57)
floor=timber('Brushed grey boards','fine_grained_wood','a7b7cd',.42)
for i in range(33):
    x=(i-16)*.206
    B('Long floorboards',(x,0,-.021),(.205,7.4,.042),floor,.0018,swap=True,
      uvs=.67,off=(R.random(),R.random()))
for s in [-1,1]:
    B('Window reveal',(s*2.69,3.58,2.65),(1.38,.22,5.3),plaster,.004)
    B('Side wall',(s*3.26,.02,2.65),(.16,7.22,5.3),plaster,.002)
    B('Skirting',(s*3.155,0,.072),(.055,6.93,.144),trim,.005)
    B('Skirting return',(s*2.59,3.44,.072),(1.18,.055,.144),trim,.004)
B('Ceiling',(0,0,5.34),(6.5,7.2,.1),plaster)
frame=asset('Picture window',100)
steel=enamel('Blued steel','1e2b36',.56,.39)
for x in [-2,-.393,.846,2]:
    B('Glazing bar',(x,3.51,2.62),(.063,.132,5.24),steel,.004,frame)
    for s in [-1,1]:
        B('Seal',(x+.034*s,3.49,2.62),(.009,.051,5.24),gasket,.003,frame)
B('Threshold',(0,3.486,.072),(4,.212,.144),steel,.009,frame)
for y in [3.415,3.479,3.541]:B('Track',(0,y,.15),(4,.014,.016),nickel,.002,frame)

group('03 / Drapery')
def curtain(side,lining):
    nx,nz=76,58
    verts=[];uv=[];faces=[];motion=[]
    for j in range(nz+1):
        h=j/nz
        for i in range(nx+1):
            u=i/nx
            phase=u*27+sin(u*12+h*3)*.73+sin(h*4+side)*.47
            fold=.084*cos(phase)+.018*sin(phase*2)+.012*sin(u*52+h*5)
            inner=1.34+(.98 if not lining else .52)*(1-h)**1.66
            outer=2.19+.70*(1-h)**1.28
            x=side*(inner+(outer-inner)*u+.022*sin(phase+.6))
            y=(3.185 if lining else 2.935)+fold*(1.18-.28*h)+.042*cos(h*7+u*3)
            z=.037+h*4.92+(.019*sin(phase)+.008*cos(u*11))*(1-h)**2
            verts.append((x,y,z));uv.append((u,h))
            motion.append(((1-h)**1.32*(1-.55*u),h*3.4+u*.93+side*.48+lining*.34,phase))
            if i*j:
                k=len(verts)-1
                f=(k-nx-2,k-nx-1,k,k-1)
                faces.append(f if side==1 else f[::-1])
    label=('West' if side<0 else 'East')+(' voile' if lining else ' velvet')
    m=fabric(label,'98a5b8' if lining else '33485b',.07 if lining else .052)
    o=geo(label,verts,faces,(0,0,0),m,None,uv,smooth=True)
    o['drape']=label
    o.shape_key_add(name='Basis')
    # Two travelling waves, resolved into sine and cosine shape keys. The upper
    # selvage stays fixed and the phase lag grows towards the hem.
    for n in range(4):
        key=o.shape_key_add(name='Breeze '+str(n))
        key.slider_min=-1
        for v,(a,p,t) in zip(key.data,motion):
            q=p*(1 if n<2 else 2.16)+n%2*pi/2
            amp=a*(.092 if n<2 else .031)*(.84 if lining else 1)
            v.co.x+=amp*cos(q)
            v.co.y+=amp*(.66*sin(q)+.24*cos(t+q))
            v.co.z+=amp*.087*sin(q+t*.11)
        for f in range(0,289,6):
            key.value=sin(2*pi*f/288*(2 if n<2 else 3)+n%2*pi/2+side*.21)
            key.keyframe_insert(data_path='value',frame=f+1)
    o.data.shape_keys.animation_data.action.name=label+' / 12s'
for s in [-1,1]:
    curtain(s,False);curtain(s,True)
group('90 / Overcast bounce')
area('Sky through the glass',(0,3.84,2.6),(0,0,2.6),326,'d0e4ff',3.92,4.98)
area('Skylight on the floor',(0,2.01,4.72),(0,.4,0),78,'e1efff',3.65,1.12)
area('Side bounce',(-2.88,-.74,2.47),(-.35,.7,1.57),37,'dbeafa',2.2,1.95)
area('Reflected light',(0,-2.99,2.43),(0,1.44,1.31),86,'e0edff',4.12,2.7)
area('Right reveal',(2.98,.89,2.81),(1.41,.89,2.81),17,'e2eeff',1.75,2.5)
point('Easel wash',(-.76,-.49,3.32),116,'ffda75',.14,(-.545,.76,1.71),35,.96)
