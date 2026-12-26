# Tilted console and floating probe. Reuse our editable cabinet from study 01.
shot((0,-2.156,.563),(.044,.015,.464),2.69,12,3.2,(-.521,-.012,.377))
group('10 / Broken receiver')
with D.libraries.load(str(base/'Desk.blend'),link=False) as (src,dst):
    dst.collections=[n for n in src.collections if n.startswith('03 / Walnut')]
unit=dst.collections[0]
S.collection.children.link(unit)
tv=next(o for o in unit.objects if o.name.startswith('Television'))
tv.location=(-.09,.194,.08)
tv.rotation_euler=(-.035,.058,.253)
crt=next(o for o in unit.objects if o.name.startswith('CRT_Display'))
crt.data.materials[0]=glassmat('Accident / CRT','10',2.31)
a,b,c,d=[Vector((x/1645,1-y/926)) for x,y in [(135,116),(620,213),(511,609),(46,476)]]
uv=crt.data.uv_layers[0].data
for loop in crt.data.loops:
    x,y,z=crt.data.vertices[loop.vertex_index].co
    uv[loop.index].uv=d.lerp(c,x/.792+.5).lerp(a.lerp(b,x/.792+.5),z/.586+.5)
group('15 / Impact field')
frost=mat('Laminated safety glass','406e7f',.145,.473)
bs(frost).inputs['Coat Weight'].default_value=.36
for i in range(148):
    x=random.uniform(-1.39,.881);y=random.uniform(-.64,.66);z=random.uniform(-.32,1.26)
    if x<-.27 and .14<z<.949 or x>.43 and .19<z<.74:continue
    r=random.uniform(.005,.043)
    v=[(-.34*r,.6*r,0),(0,-.79*r,0),(1.24*r,.175*r,0),(.46*r,.224*r,r*.25)]
    o=geo('Fragment',v,[(2,1,0),(0,1,3),(1,2,3),(2,0,3)],(x,y,z),random.choice([iron,frost,black,frost,nickel]),rot=[random.random()*pi for k in range(3)])
    bevel(o,.00062,1)
for i in range(5):
    L('Loose loom',[(.006,-.204,.53),(.069,-.078,.438),(.055+i*.041,.043,.126),(.186+i*.067,.022,-.103),(.3+i*.096,-.236,-.66)],.005+i*.002,black,None,True)
B('Bulkhead',(0,1.49,.33),(6,.13,4),iron,.013)
for i in range(20):B('Rib',(i*.23-2,1.35,.24),(.134,.226,3.55),iron,.014)
probe=ball((.712,-.06,.51),.176,True)
probe.rotation_euler=(-.02,.01,-.31)
group('91 / Cold haze')
area('Flash',(.986,.897,.647),(-.416,-.62,.312),12,'00edff',1.18,.801)
area('Reflected red',(-1.074,-.49,.134),(-.353,-.079,.29),3,'ff2b14',.41,.21)
point('Blue source',(.751,-.30,.535),16,'1adeff',.21)
point('Horizon',(.917,.41,.38),14,'00eaff',.438)
area('Glass rim',(-1.63,.362,1.26),(-.603,-.189,.568),11,'28eaff',.856,.041)
# Bounded participating medium for the Cycles shot. Exclude volume bounds from portable geometry.
vol=mat('Atmosphere','12515e')
t=vol.node_tree
sink=next(n for n in t.nodes if n.type=='OUTPUT_MATERIAL')
t.links.remove(sink.inputs['Surface'].links[0])
v=t.nodes.new('ShaderNodeVolumeScatter')
v.inputs['Density'].default_value=.34
v.inputs['Color'].default_value=(.41,.861,.893,1)
v.inputs['Anisotropy'].default_value=.29
t.links.new(v.outputs[0],sink.inputs['Volume'])
B('Atmosphere bounds',(0,-.46,.418),(4.9,3.26,3.78),vol).display_type='WIRE'
S.cycles.volume_bounces=1
