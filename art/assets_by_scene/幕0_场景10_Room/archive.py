"""Build archive stool M-073 from M-037 and mount the M-024 monitor."""
from pathlib import Path
import bpy
from math import atan2, radians
from mathutils import Vector

def high_stool(root, height):
    """Keep the seat and apron intact. Cut tapered legs with flat feet."""
    seat=next(o for o in root.children if o.name.startswith('Seat'))
    apron=next(o for o in root.children if o.name.startswith('Underseat'))
    # Only the archive copy omits the studio stool's brass footrest.
    assert root.get('library_id')=='M-073'
    for ob in root.children:
        if ob.name.split('.')[0]=='Footrest':
            bpy.data.objects.remove(ob,do_unlink=True)
    legs=[o for o in root.children if o.name.startswith('Spindle')]
    assert len(legs)==4
    seat.location.z=height-seat.dimensions.z/2
    apron.location.z=height-seat.dimensions.z-apron.dimensions.z/2
    rise=height-.036
    top_radius,foot_radius=.149,.238
    spread=foot_radius-top_radius
    for leg in legs:
        angle=atan2(leg.location.y,leg.location.x)
        direction=leg.location.xy.normalized()
        leg.location.xy=direction*((foot_radius+top_radius)*.5)
        leg.location.z=rise*.5
        leg.rotation_euler=(0,0,angle)
        mesh=leg.data
        # Keep the existing bevel and use the actual length for the wood grain.
        for v in mesh.vertices:
            upper=v.index>=4
            half=.021 if upper else .016
            dx=half if v.index%4 in (1,2) else -half
            dy=half if v.index%4 in (2,3) else -half
            v.co=(dx+(-spread if upper else spread)*.5,dy,(.5 if upper else -.5)*rise)
        uv=mesh.uv_layers.active
        for face in mesh.polygons:
            for idx in face.loop_indices:
                x,y,z=mesh.vertices[mesh.loops[idx].vertex_index].co
                u,v=(x,y) if face.index<2 else (z, y if face.index%2 else x+z*spread/rise)
                uv.data[idx].uv=(u+.5,v+.5)
        mesh.update()

def archive(room):
    data=bpy.data
    scene=bpy.context.scene
    assert scene.get('investigator')
    wall=scene.objects['Right wall']
    camera=scene.objects['Archive camera'].data
    camera.lens=scene.objects['Desk camera'].data.lens
    camera.shift_y=0
    for name in ('Frame','Mat','Painting'):
        ob=scene.objects.get('Archive / '+name)
        if ob and ob.parent==wall:
            data.objects.remove(ob,do_unlink=True)
    for i,x in enumerate((-1.637,-.949,.949,1.637),1):
        scene.objects[f'Cabinet {i}'].location.x=x
    for ob in wall.children:
        if ob.name.startswith('Archive / Wall trim') and abs(ob.location.x)<1:
            ob.location.x=.596 if ob.location.x>0 else -.596

    def fixture(number,collection,name,code):
        existing=next((o for o in wall.children if o.get('library_id')==code),None)
        if existing:return existing
        path=next(room.parent.glob(f'幕0_场景*/{number}.blend'))
        with data.libraries.load(str(path)) as (src,dst):
            assert collection in src.collections
            dst.collections=[collection]
        source=dst.collections[0]
        root=source.objects[name]
        target=data.collections.new('15 / '+code+' · '+name)
        scene.collection.children.link(target)
        def add(obj):
            if obj.name.startswith(('Water jar','Paint tube')):return
            target.objects.link(obj)
            for child in obj.children:add(child)
        add(root)
        data.collections.remove(source)
        root['library_id']=code
        root.parent=wall
        root.rotation_euler=(0,0,0)
        return root

    stool=scene.objects.get('Archive stool') or fixture('11','08 / Brushes & oils','Painter stool','M-037')
    tube=fixture('06','10 / Display • serviceable','CRT terminal','M-024')
    for obj in stool.children:
        if obj.name not in scene.objects and obj.name.startswith(('Water jar','Paint tube')):
            obj.parent=None
    stool.name='Archive stool'
    stool['library_id']='M-073'
    stool.users_collection[0].name='15 / M-073 · Archive stool'
    stool.rotation_euler.z=radians(-15)
    stool.scale=(1,1,1)
    bpy.context.view_layer.update()
    def z_range(part):
        return [(part.matrix_world@Vector(corner)).z for corner in part.bound_box]
    floor_top=max(z_range(scene.objects['Archive / Floor']))
    # Centre the entire terminal, including the foot, on the locked camera axis.
    scale=.54
    tube.scale=(scale,)*3
    base=next(o for o in tube.children if o.name.startswith('Pedestal'))
    case=next(o for o in tube.children if o.name.startswith('ABS housing'))
    cap=case.location.z+max(v[2] for v in case.bound_box)
    eye=wall.matrix_world.inverted()@scene.objects['Archive camera'].matrix_world.translation
    top=eye.z-scale*cap*.5
    # Move the assembly along the viewing axis. The case fits between
    # the two inner drawer fronts at the fixed 36.5625 mm lens.
    seat_depth=eye.y+2.90
    tube.location=(eye.x-case.location.x*scale,seat_depth-base.location.y*scale,top)
    stool.location=(tube.location.x+base.location.x*scale,seat_depth,floor_top)
    high_stool(stool,top-floor_top)
    display=next(ob for ob in tube.children if ob.get('screen'))
    display['surface']='symbol'
    for node in display.active_material.node_tree.nodes:
        if node.type=='TEX_IMAGE' and not node.image.packed_file:node.image.pack()
    # Warm reflected light picks up the turned wood below the cooler monitor.
    name='Archive / stool bounce'
    light=scene.objects.get(name)
    if not light:
        light=data.objects.new(name,data.lights.new(name,'AREA'))
        scene.objects['Desk reflection'].users_collection[0].objects.link(light)
        light.parent=wall
    light.location=(-.75,seat_depth-.84,.075)
    light.rotation_euler=(Vector((0,seat_depth,-.07))-light.location).to_track_quat('-Z','Y').to_euler()
    light.data.energy=7.5
    light.data.color=(1,.582,.327)
    light.data.size=.57
    # Keep the cool reflection fixed to the terminal as the stool moves.
    name='Archive / terminal reflection'
    fill=scene.objects.get(name)
    if not fill:
        fill=light.copy()
        fill.data=light.data.copy()
        fill.name=fill.data.name=name
        light.users_collection[0].objects.link(fill)
    fill.location=(.66,seat_depth-.84,.81)
    focus=Vector((0,seat_depth-.12,.43))
    fill.rotation_euler=(focus-fill.location).to_track_quat('-Z','Y').to_euler()
    fill.data.energy=8
    fill.data.size=.86
    fill.data.color=(.51,.79,1.)
    bpy.context.view_layer.update()
    assert abs(top-min(z_range(base)))<.0001
    assert abs(top-max(z_range(next(o for o in stool.children if o.name.startswith('Seat')))))<.0001
    print('Archive seat',round(top,4),'base',round(min(z_range(base)),4))

archive(Path(__file__).resolve().parent)
