"""Replace the clock's fixed mesh digits with one UV-addressed LED display."""
import bpy
import numpy as np

def led_atlas():
    # Three strips. Top and bottom are the ten glyphs. The middle is the
    # unanimated 07:00 proof for Blender and ordinary glTF viewers.
    pixels=np.zeros((600,600,4),dtype=np.float32)
    pixels[:,:,3]=1
    rows='abcdef bc abdeg abcdg bcfg acdfg acdefg abc abcdefg abcdfg'.split()
    y,x=np.mgrid[-100:100,-60:60]+.5
    x=x-.084*y
    strokes={}
    for key,(cx,cy) in zip('abcdefg',[(0,70),(37,35),(37,-35),(0,-70),(-37,-35),(-37,35),(0,0)]):
        u,v=abs(x-cx),abs(y-cy)
        if cx:u,v=v,u
        strokes[key]=np.maximum(v-9.2,u+v-(33 if cx else 35))
    dot=np.hypot(x,abs(y)-33)-10
    def write(j,i,d):
        core=np.clip(1-d,0,1)
        glow=np.exp(-np.maximum(0,d)*.094)
        color=pixels[j:j+200,i:i+d.shape[1]]
        color[:,:,0]=.046+.84*core+.11*glow
        color[:,:,1]=.001+.040*core+.006*glow
        color[:,:,2]=.002+.009*core
    write(200,0,np.full((200,600),200))
    for n,parts in enumerate(rows):
        distance=np.minimum.reduce([strokes[p] for p in parts])
        write(400 if n<5 else 0,n%5*120,distance)
        for offset,digit in zip([36,156,324,444],[0,7,0,0]):
            if digit==n:write(200,offset,distance)
    write(200,276,dot[:,36:84])
    image=bpy.data.images.new('Radio LED atlas',width=600,height=600,alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    return image

def clock_panel():
    data=bpy.data
    scene=bpy.context.scene
    assert scene.get('investigator')
    clock=scene.objects['Clock radio']
    lens=scene.objects['Tint filter']
    for ob in clock.children:
        if ob.name.split('.')[0] in ('Segment','Colon','Radio LED'):
            data.objects.remove(ob,do_unlink=True)
    # Retain the bevel around the existing red glass. Only the face emits.
    mesh=data.meshes.new('Radio display UV')
    mesh.from_pydata([(x*.072,-.01565,z*.024) for x,z in [(-1,-1),(1,-1),(1,1),(-1,1)]],[],[(0,1,2,3)])
    uv=mesh.uv_layers.new()
    for loop in mesh.loops:
        x,_,z=mesh.vertices[loop.vertex_index].co
        uv.data[loop.index].uv=(float(x>0),2/3 if z>0 else 1/3)
    ob=data.objects.new('Radio LED',mesh)
    lens.users_collection[0].objects.link(ob)
    ob.parent=clock
    ob.location=(lens.location.x,0,lens.location.z)
    ob['surface']='countdown'
    ob['seconds']=420
    mat=data.materials.new('Ruby LED display')
    mesh.materials.append(mat)
    mat.use_nodes=True
    tree=mat.node_tree
    driver=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    tx=tree.nodes.new('ShaderNodeTexImage')
    tx.location=(-485,175)
    tx.image=led_atlas()
    driver.inputs['Base Color'].default_value=(.012,.001,.002,1)
    driver.inputs['Roughness'].default_value=.34
    driver.inputs['Specular IOR Level'].default_value=.13
    driver.inputs['Emission Strength'].default_value=2.45
    tree.links.new(tx.outputs[0],driver.inputs['Emission Color'])
    bpy.context.view_layer.update()

clock_panel()
