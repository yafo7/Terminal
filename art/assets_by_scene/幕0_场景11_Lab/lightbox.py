"""Editable ink and transmission shader for the 3:4 sheet on M-074."""
def crane_sheet():
    m=mat('Vellum / iron oxide','31312e',.78)
    tree=m.node_tree
    def node(kind,x,y):
        n=tree.nodes.new('ShaderNode'+kind)
        n.location=(x,y)
        return n
    bind=tree.links.new
    uv=node('TexCoord',-1510,180)
    print_map=inode(m,here.parents[2]/'examples'/'LE CONTAINER_ dav_.jpg',-1300,390)
    print_map.extension='EXTEND'
    bind(uv.outputs['UV'],print_map.inputs[0])
    # Red ink has little green or blue. Cancel the smaller red bias of the stock.
    channels=node('SeparateColor',-1010,200)
    bind(print_map.outputs['Color'],channels.inputs[0])
    difference=node('Math',-820,180)
    difference.operation='SUBTRACT'
    bind(channels.outputs[0],difference.inputs[0])
    bind(channels.outputs[1],difference.inputs[1])
    mask=node('MapRange',-635,170)
    mask.inputs[1].default_value=.16
    mask.inputs[2].default_value=.68
    bind(difference.outputs[0],mask.inputs[0])
    pigment=node('MixRGB',-435,380)
    pigment.label='Red ochre / spot ink'
    bind(mask.outputs[0],pigment.inputs[0])
    bind(print_map.outputs[0],pigment.inputs[1])
    pigment.inputs[2].default_value=(*rgb('702d12'),1)
    radius=node('VectorMath',-1020,-165)
    radius.operation='DISTANCE'
    bind(uv.outputs['UV'],radius.inputs[0])
    radius.inputs[1].default_value=(.49,.53,0)
    transmission=node('MapRange',-805,-165)
    transmission.interpolation_type='SMOOTHSTEP'
    for i,v in enumerate((.13,.72,1,.31),1):transmission.inputs[i].default_value=v
    bind(radius.outputs['Value'],transmission.inputs[0])
    tooth=node('TexNoise',-1010,-460)
    tooth.inputs['Scale'].default_value=186
    tooth.inputs['Detail'].default_value=3
    bind(uv.outputs['UV'],tooth.inputs[0])
    fibre=node('Math',-780,-445)
    fibre.operation='MULTIPLY_ADD'
    fibre.inputs[1].default_value=.20
    fibre.inputs[2].default_value=.90
    bind(tooth.outputs[0],fibre.inputs[0])
    field=node('Math',-560,-160)
    field.operation='MULTIPLY'
    bind(transmission.outputs[0],field.inputs[0])
    bind(fibre.outputs[0],field.inputs[1])
    # Edge contact with the frame attenuates the transfer over the last few mm.
    offset=node('VectorMath',-1430,-730)
    offset.operation='SUBTRACT'
    bind(uv.outputs['UV'],offset.inputs[0])
    offset.inputs[1].default_value=(.5,.5,0)
    absolute=node('VectorMath',-1200,-730)
    absolute.operation='ABSOLUTE'
    bind(offset.outputs[0],absolute.inputs[0])
    coords=node('SeparateXYZ',-1010,-730)
    bind(absolute.outputs[0],coords.inputs[0])
    distance=node('Math',-800,-730)
    distance.operation='MAXIMUM'
    for i in range(2):bind(coords.outputs[i],distance.inputs[i])
    edge=node('MapRange',-575,-670)
    edge.interpolation_type='SMOOTHSTEP'
    for i,v in enumerate((.469,.5,1,.66),1):edge.inputs[i].default_value=v
    bind(distance.outputs[0],edge.inputs[0])
    flux=node('Math',-365,-100)
    flux.operation='MULTIPLY'
    bind(field.outputs[0],flux.inputs[0])
    bind(edge.outputs[0],flux.inputs[1])
    light=node('VectorMath',-220,290)
    light.operation='SCALE'
    bind(pigment.outputs[0],light.inputs[0])
    bind(flux.outputs[0],light.inputs['Scale'])
    shader=bs(m)
    shader.location=(40,290)
    next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL').location=(410,290)
    bind(light.outputs[0],shader.inputs['Emission Color'])
    shader.inputs['Specular IOR Level'].default_value=.12
    power=shader.inputs['Emission Strength']
    power.default_value=2.44
    sheet=surface('Replaceable vellum',(sheet_width,sheet_height),(0,-.032,sheet_z),bp,m,'tracing')
    sheet['frame_aspect']=sheet_width/sheet_height
    if 'save' not in args:return
    # glTF cannot carry the node graph. Bake only the material response, keeping
    # emissive power independent and the live shader editable in the .blend.
    target=node('TexImage',-180,-210)
    target.name='Portable transmission'
    target.image=D.images.new('M-074 / transmission',width=900,height=1200,alpha=False)
    tree.nodes.active=target
    bpy.ops.object.select_all(action='DESELECT')
    sheet.select_set(True)
    bpy.context.view_layer.objects.active=sheet
    samples=S.cycles.samples
    strength=power.default_value
    try:
        power.default_value=1
        S.cycles.samples=2
        bpy.ops.object.bake(type='EMIT',margin=0)
        target.image.pack()
        m['emission_bake']=target.name
    finally:
        power.default_value=strength
        S.cycles.samples=samples
        sheet.select_set(False)

crane_sheet()
