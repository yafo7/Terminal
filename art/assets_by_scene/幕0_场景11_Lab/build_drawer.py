"""M-083. One independently movable filing drawer, with the Room M-072 hardware."""
import bpy, math, sys
from math import pi, sin, cos, radians as rad
from mathutils import Vector
from pathlib import Path

assert bpy.app.background and not bpy.data.filepath
here=Path(__file__).resolve().parent
common=here.parent/'00_公共_桌面建模'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
D=bpy.data
S=bpy.context.scene
S.name='M-083'
forms=(common/'forms.py').read_text(encoding='utf-8-sig')
exec(forms[:forms.index('walnut=wood(')]+forms[forms.index('def geo('):])
walnut=veneer=wallmat=oak=None
group('43 / M-083')
case=link('Filing drawer unit',None)
case['library_id']='M-083'
case.scale=(.58,)*3

# Use just one of the original drawer fronts, including the pressed field,
# label, folded lips, mounting feet, screws, curved bail and nickel grip.
room=here.parent/'幕0_场景10_Room'/'Room.blend'
with D.libraries.load(str(room),link=False) as (src,dst):
    dst.collections=['12.1 / Metal filing cabinet']
source=dst.collections[0]
tray=source.objects['Drawer 1.3']
for ob in (tray,*tray.children_recursive):
    # M-083 has its own, shorter sliding tray below.
    if ob.name.startswith('Drawer basket'):continue
    G.objects.link(ob)
for key in ('part','slot','travel_local'):
    if key in tray:del tray[key]
tray.parent=case
tray.name='Sliding drawer'
tray.location=(0,0,.199)
tray['travel_axis']='-Y'
tray['travel_m']=.36*case.scale.x
holder=next(o for o in tray.children if o.name.startswith('Label holder'))
holder.name='Label holder'
D.collections.remove(source)
steel=D.materials['Gunmetal powder coat']
rim=D.materials['Lacquered steel']
bright=D.materials['Brushed nickel']
inner=grain(mat('Enamel / tray','384245',.47,.39),510,.00045)
track=mat('Slide / zinc','777d80',.32,.75)
gap=mat('Shadow joint','121516',.69,.22)

# The sleeve is hollow. All coordinates are in the same local units as
# M-072; the finished insert fits a 235 mm high, 324 mm deep opening.
for z in (.009,.389):
    box('Folded steel cap',(0,.247,z),(.674,.514,.018),steel,.004,case)
    box('Rolled edge',(0,-.008,z),(.664,.009,.013),steel,.0025,case)
box('Cabinet back',(0,.495,.199),(.65,.013,.366),rim,.003,case)
box('Tray bottom',(0,.239,-.143),(.550,.449,.012),inner,.002,tray)
box('Tray end',(0,.459,-.012),(.548,.010,.258),inner,.002,tray)
box('Rear hem',(0,.458,.118),(.551,.017,.009),steel,.002,tray)
for s in (-1,1):
    box('Shell',(s*.328,.249,.199),(.016,.497,.362),steel,.003,case)
    box('Folded stile',(s*.321,.001,.199),(.026,.022,.362),steel,.004,case)
    box('Channel shelf',(s*.307,.241,.054),(.026,.45,.024),rim,.002,case)
    box('Outer slide',(s*.306,.25,.122),(.027,.446,.035),track,.002,case)
    box('Slide liner',(s*.292,.25,.122),(.002,.430,.020),gap,.0006,case)
    box('Tray cheek',(s*.270,.238,-.012),(.010,.447,.254),inner,.002,tray)
    box('Folded hem',(s*.271,.237,.116),(.016,.442,.009),steel,.002,tray)
    box('Runner',(s*.282,.239,-.077),(.014,.428,.018),track,.002,tray)
    for y in (.05,.238,.425):
        cyl('Runner rivet',(s*.2895,y,-.077),.005,.002,bright,tray,(0,pi/2,0),N=20)
    box('Back stop',(s*.262,.476,.12),(.043,.021,.027),gap,.003,case)

# Author a reusable, front-facing source and glTF before placing it in the room.
S.world=D.worlds.new('Studio')
S.world.color=(.05,.055,.07)
bpy.context.view_layer.update()
for a in bpy.context.screen.areas if bpy.context.screen else []:
    if a.type=='VIEW_3D':
        space=a.spaces.active
        space.overlay.show_overlays=False
        space.shading.color_type='MATERIAL'
        reg=space.region_3d
        reg.view_location=(0,.115,.11)
        reg.view_distance=.72
        reg.view_rotation=Vector((-.35,1,-.34)).to_track_quat('-Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=str(here/'M-083.blend'),compress=True)
# glTF does not evaluate the procedural enamel. Export its underlying paint
# colour and keep the Cycles grain for the source and the pulled-out proof.
links=[]
for finish in {m for ob in case.children_recursive for m in getattr(ob.data,'materials',[]) if m}:
    tree=finish.node_tree
    for socket in ('Base Color','Normal','Roughness'):
        for wire in list(bs(finish).inputs[socket].links):
            links.append((tree,wire.from_socket,wire.to_socket))
            tree.links.remove(wire)
bpy.ops.export_scene.gltf(filepath=str(here/'M-083.glb'),use_active_scene=True,
    export_extras=True,export_apply=True,export_yup=True,export_animations=False,
    export_cameras=False,export_lights=False,export_materials='EXPORT')
for tree,src,dst in links:tree.links.new(src,dst)

# Optional product proof. Do not save this pulled-out position in the source.
if '--proof' in sys.argv:
    tray.location.y=-.295
    group('Studio proof')
    box('Ground',(0,0,-.016),(7,7,.032),mat('Graphite','252b2e',.6))
    target=(0,.026,.096)
    cam=link('Proof camera',D.cameras.new('Proof camera'),(.666,-1.25,.717))
    cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=73
    S.camera=cam
    area('Softbox',(-.5,-.55,.78),target,18,'ffdfc5',.51,.66)
    area('Edge',(.4,.52,.76),target,27,'8ad9ff',.22,.44)
    area('Fill',(.57,-.48,.21),target,5,'bfd9ec',.21,.43)
    area('Strip',(-.56,.21,.52),target,7,'fff8e7',.12,.48)
    S.render.engine='CYCLES'
    S.cycles.samples=24
    S.cycles.use_denoising=True
    S.render.resolution_x=1152
    S.render.resolution_y=768
    S.render.resolution_percentage=100
    S.view_settings.view_transform='AgX'
    S.view_settings.look='AgX - Medium High Contrast'
    S.render.filepath=str(here/'M-083.png')
    bpy.ops.render.render(write_still=True)
