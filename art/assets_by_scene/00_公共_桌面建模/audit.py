"""Read back the saved studies, check render dependencies, then round-trip their GLBs."""
from pathlib import Path
import bpy, sys, json, struct
root=Path(__file__).resolve().parent.parent
items=sorted(p for p in root.glob('幕0_场景*/*.blend') if p.stem in {'Desk',*(f'{i:02}' for i in range(2,12))})
assert bpy.app.background and not bpy.data.filepath
expected=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if not expected:assert len(items)==11
for p in items:
    id='01' if p.stem=='Desk' else p.stem
    if expected and id not in expected:continue
    bpy.ops.wm.open_mainfile(filepath=str(p),load_ui=False,use_scripts=False)
    s=bpy.context.scene
    assert s.camera and s.camera.type=='CAMERA'
    lights=sum(o.type=='LIGHT' for o in s.objects)
    assert lights>=3
    missing=[im.name for im in bpy.data.images if im.users and im.source=='FILE' and not im.packed_file]
    assert not missing, missing
    png=p.with_name('beauty.png' if id=='01' else id+'.png')
    width,height=struct.unpack('>II',png.read_bytes()[16:24])
    assert width==s.render.resolution_x and height==s.render.resolution_y
    glb=p.with_suffix('.glb')
    if id=='01' and not glb.exists():glb=root.parents[1]/'web/desk3d/public/desk.glb'
    b=glb.read_bytes();magic,version,length,size=struct.unpack_from('<4sIII',b)
    assert magic==b'glTF' and version==2 and length==len(b)
    js=json.loads(b[20:20+size])
    if id=='11':
        board,=[n for n in js['nodes'] if n.get('extras',{}).get('artwork')=='painting']
        assert 'TEXCOORD_0' in js['meshes'][board['mesh']]['primitives'][0]['attributes']
        assert any(n.get('extras',{}).get('screen')=='Studio CRT' for n in js['nodes'])
    assert js['cameras'] and js['images'] and all('bufferView' in i for i in js['images'])
    tri=sum(js['accessors'][pr['indices']]['count']//3 for m in js['meshes'] for pr in m['primitives'])
    count=len(s.objects)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(glb))
    assert len([o for o in bpy.context.scene.objects if o.type=='MESH'])>=len(js['meshes'])
    assert any(o.type=='CAMERA' for o in bpy.context.scene.objects)
    print('STUDY',id,'ok',count,'objects',lights,'lights',len(js['meshes']),'meshes',tri,'triangles',len(js['images']),'textures',width,height,flush=True)
