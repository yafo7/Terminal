"""Room and Lab moving parts. Run in a factory background process only."""
from pathlib import Path
import sys
import bpy
from math import sin,cos,pi
from mathutils import Matrix,Vector
from mathutils.kdtree import KDTree


def mount(child, parent):
    world = child.matrix_world.copy()
    child.parent = parent
    child.matrix_parent_inverse = Matrix.Identity(4)
    child.matrix_basis = parent.matrix_world.inverted() @ world


def pivot(parent, name, location, role):
    node = next((o for o in parent.children if o.name == name), None)
    if not node:
        node = bpy.data.objects.new(name, None)
        parent.users_collection[0].objects.link(node)
        node.parent = parent
        node.location = location
        bpy.context.view_layer.update()
    node["part"] = role
    return node


def panels(parent, name, material, boxes):
    if any(o.name.startswith(name) for o in parent.children):
        return
    vertices, faces = [], []
    for x, y, z, width, depth, height in boxes:
        start = len(vertices)
        vertices.extend((x+i*width/2, y+j*depth/2, z+k*height/2)
                        for k in (-1, 1) for i, j in ((-1,-1),(1,-1),(1,1),(-1,1)))
        for indices in ((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):
            faces.append(tuple(start+i for i in indices))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    parent.users_collection[0].objects.link(obj)
    obj.parent = parent
    bevel = obj.modifiers.new("Folded edge", "BEVEL")
    bevel.width, bevel.segments = .0014, 3


def phone_rig(objects):
    phone = objects["Wall intercom"]
    phone["library_id"] = "M-008"
    phone["interaction"] = "receiver"
    handle = pivot(phone, "Receiver pivot", (-.046, -.159, 0), "receiver")
    handle["detach_axis"] = "-Y"
    handle["detach_distance"], handle["detach_lift"], handle["detach_side"] = .212, .068, -.118
    handle["detach_roll"],handle["detach_yaw"] = -.28, -.55
    handle["cord_anchor"] = (0.,-.17,-.034)
    for name in ("Receiver", "Receiver cup", "Receiver cup.001"):
        mount(objects[name], handle)
    objects["Retractile cord"]["part"] = "cord"


def cord_shape(curve, mesh):
    # The two ends are very close in space. Weight by distance along the coil.
    spline = curve.data.splines[0]
    points = spline.bezier_points or spline.points
    path = KDTree(len(points))
    for i, pt in enumerate(points):
        path.insert(curve.matrix_local @ pt.co.to_3d(), i)
    path.balance()
    handle=next(o for o in curve.parent.children if o.get('part')=='receiver')
    mesh.shape_key_add(name="Rest")
    for name,delta in [('Off hook',(handle['detach_side'],-handle['detach_distance'],handle['detach_lift'])),
                       ('Clear cradle',(0,-.055,.034))]:
        key=mesh.shape_key_add(name=name,from_mix=False)
        key.value=0.
        for vertex in key.data:
            _,index,_=path.find(vertex.co)
            t=index/(len(points)-1)
            weight=1-t*t*(3-2*t)
            vertex.co+=Vector(delta)*weight


def scene_cord(scene):
    """Use the same coil and morph targets in the scene and single-item GLBs."""
    curve=scene.objects['Retractile cord']
    graph=bpy.context.evaluated_depsgraph_get()
    data=bpy.data.meshes.new_from_object(curve.evaluated_get(graph),depsgraph=graph)
    data.transform(curve.matrix_local)
    mesh=bpy.data.objects.new('Cord mesh',data)
    curve.users_collection[0].objects.link(mesh)
    mesh.parent=curve.parent
    mesh['part']='cord'
    cord_shape(curve,mesh)
    bpy.data.objects.remove(curve,do_unlink=True)
    mesh.name='Retractile cord'
    bpy.context.view_layer.update()


def flat_player(objects):
    from mathutils import Quaternion
    drive=objects['Platter']
    if drive.get('flush_drive'):return
    arm=objects['Pickup arm']
    record=next(o for o in drive.children if o.get('part')=='vinyl')
    metal=objects['Counterweight band'].active_material
    black=objects['Headshell'].active_material
    pin=objects['Spindle tip']
    steel=pin.active_material
    for o in list(drive.children_recursive)+list(arm.children):
        if o.name.startswith(('Flywheel','Beaded rim','Strobe markings','Rubber mat',
                              'Spindle cap','Label bar','Cartridge')):
            bpy.data.objects.remove(o,do_unlink=True)
    drive.location.z=.089
    record.location.z=-.038
    pin.location.z=.006
    pin.scale=(.57,.57,.75)
    drive['flush_drive']=True
    arm.rotation_euler=(.1,0,-.26)
    arm['open_radians']=.55
    arm['cue_lift']=.145
    def solid(parent,name,verts,faces,mat,bevel=0):
        data=bpy.data.meshes.new(name)
        data.from_pydata(verts,[],faces)
        data.materials.append(mat)
        o=bpy.data.objects.new(name,data)
        parent.users_collection[0].objects.link(o)
        o.parent=parent
        if bevel:
            mod=o.modifiers.new('Edge','BEVEL')
            mod.width=bevel;mod.segments=3
        return o
    def rod(parent,name,start,end,r0,r1,mat):
        a,b=Vector(start),Vector(end)
        rot=Vector((0,0,1)).rotation_difference(b-a)
        count=24
        verts=[p+rot@Vector((r*cos(2*pi*i/count),r*sin(2*pi*i/count),0))
               for p,r in ((a,r0),(b,r1)) for i in range(count)]
        faces=[(i,(i+1)%count,count+(i+1)%count,count+i) for i in range(count)]
        faces.extend([tuple(reversed(range(count))),tuple(range(count,2*count))])
        return solid(parent,name,verts,faces,mat)
    # A tapered cartridge below the existing headshell, with exposed cantilever.
    center=Vector((-.111,-.267,0))
    turn=Quaternion((0,0,1),-.76)
    corners=[(-1,-1),(1,-1),(1,1),(-1,1)]
    verts=[center+turn@Vector((x*w,y*d+shift,z))
           for z,w,d,shift in [(-.033,.009,.012,.003),(-.021,.014,.018,0)]
           for x,y in corners]
    solid(arm,'Moving magnet housing',verts,[(3,2,1,0),(4,5,6,7),
          (0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],black,.0018)
    for sign in (-1,1):
        p=center+turn@Vector((sign*.008,0,-.0054))
        rod(arm,'Headshell screw',p,p+Vector((0,0,.0015)),.0024,.0024,metal)
    y=-.289
    z=(.093-.166-y*sin(.10))/cos(.10)
    tip=Vector((-.132,y,z))
    knee=tip+Vector((0,0,.0065))
    rod(arm,'Cantilever',(-.112,-.268,-.030),knee,.0026,.00145,metal)
    needle=rod(arm,'Diamond stylus',knee,tip,.0021,.00008,steel)
    needle['part']='stylus'
    # Flat ink on the label makes rotation visible without a raised marker.
    ink=objects['Headshell'].active_material
    for x,r in ((.027,.004),(.038,.0025),(.046,.0014)):
        rod(record,'Label ink',(x,.016,.04280),(x,.016,.04284),r,r,ink)
    bpy.context.view_layer.update()
    point=drive.matrix_world.inverted()@arm.matrix_world@tip
    assert .1<point.xy.length<.2 and abs(point.z-.004)<.00001,point
    print('Stylus contact radius and height',point.xy.length,point.z,flush=True)


def low_platter(objects):
    drive=objects['Platter']
    height=.010
    if drive.get('platter_height')==height:return
    vinyl=next(o for o in drive.children if o.get('part')=='vinyl')
    # Profile from the underside to the playing surface, with a slim polished bevel.
    profile=[(.212,0),(.214,.001),(.214,.002),(.216,.003),
             (.216,height-.0015),(.2145,height),(.211,height)]
    count=160
    vertices=[(r*cos(2*pi*i/count),r*sin(2*pi*i/count),z)
              for r,z in profile for i in range(count)]
    faces=[]
    for j in range(len(profile)-1):
        for i in range(count):
            a,b=j*count+i,j*count+(i+1)%count
            faces.append((a,b,b+count,a+count))
    faces.extend([tuple(reversed(range(count))),tuple(range(len(vertices)-count,len(vertices)))])
    data=bpy.data.meshes.new('Low platter')
    data.from_pydata(vertices,[],faces)
    data.materials.append(objects['Counterweight'].active_material)
    data.materials.append(objects['Counterweight band'].active_material)
    for p in data.polygons:
        p.material_index=int(p.index//count==4)
        p.use_smooth=p.index//count in (1,3)
    platter=bpy.data.objects.new('Low platter',data)
    drive.users_collection[0].objects.link(platter)
    platter.parent=drive
    platter['part']='platter_base'
    drive['platter_height']=height
    vinyl.location.z=height-.038
    objects['Spindle tip'].location.z=height+.006
    # Keep the pivot seated, solve the pitch at the actual tip of the cantilever.
    arm=objects['Pickup arm']
    needle=next(o for o in arm.children if o.get('part')=='stylus')
    tip=sum((v.co for v in list(needle.data.vertices)[-24:]),Vector())/24
    lo,hi=0.,.1
    for _ in range(24):
        pitch=(lo+hi)*.5
        if .166+tip.y*sin(pitch)+tip.z*cos(pitch)>.093+height:lo=pitch
        else:hi=pitch
    arm.rotation_euler.x=(lo+hi)*.5
    bpy.context.view_layer.update()
    pos=drive.matrix_world.inverted()@arm.matrix_world@tip
    assert abs(pos.z-height-.004)<.00001 and .15<pos.xy.length<.19,pos
    print('Platter / needle contact',height,pos.z,pos.xy.length,flush=True)


def room_rig(objects):
    for drawer in list(objects):
        if not drawer.name.startswith("Drawer ") or not drawer.get("travel_axis"):
            continue
        drawer["part"] = "drawer"
        drawer["slot"] = int(drawer.name.split(".")[-1])
        drawer["travel_local"] = .43
        panels(drawer, "Drawer basket", objects["Folded stile"].active_material, [
            (0,.305,-.146,.556,.58,.012), (0,.59,-.024,.556,.01,.234),
            *[(s*.273,.3,-.025,.01,.57,.241) for s in (-1,1)],
            *[(s*.281,.3,-.058,.008,.568,.024) for s in (-1,1)]])


def optical_drive(tray, black):
    if any(o.get('part')=='cd_motor' for o in tray.children):return
    def finish(name, rgb, metal, rough):
        mat=bpy.data.materials.new('Optical / '+name)
        mat.use_nodes=True
        bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        bs.inputs['Base Color'].default_value=(*rgb,1)
        bs.inputs['Metallic'].default_value=metal
        bs.inputs['Roughness'].default_value=rough
        mat.diffuse_color=(*rgb,1)
        return mat
    graphite=finish('graphite',(.041,.047,.056),.21,.4)
    hub=finish('spindle steel',(.32,.36,.40),.84,.22)
    disc=finish('pearl label',(.85,.826,.753),.23,.31)
    foil=finish('silver',(.57,.64,.76),.79,.17)
    index=finish('slate',(.095,.13,.16),.42,.29)
    center=(-.112,.108,.1385)
    well=pivot(tray,'Optical well',center,'cd_well')
    motor=pivot(tray,'Optical spindle',center,'cd_motor')
    motor['preview_rpm']=34.
    disk=pivot(motor,'Removable CD',(0,0,.006),'cd_disc')
    def mesh(parent,name,verts,faces,mat):
        data=bpy.data.meshes.new(name)
        data.from_pydata(verts,[],faces)
        data.materials.append(mat)
        ob=bpy.data.objects.new(name,data)
        tray.users_collection[0].objects.link(ob)
        ob.parent=parent
    def ring(parent,name,mat,profile,start=0,arc=2*pi,n=128):
        verts=[(r*cos(start+i*arc/n),r*sin(start+i*arc/n),z)
               for r,z in profile for i in range(n+1)]
        faces=[]
        for j in range(len(profile)-1):
            for i in range(n):
                a=j*(n+1)+i
                faces.append((a,a+1,a+n+2,a+n+1))
        mesh(parent,name,verts,faces,mat)
    # Join the rectangular sled to a circular recess at the four exact corners.
    from math import atan2
    angles=[i*2*pi/128-pi for i in range(128)]
    angles=sorted(angles+[atan2(y,x) for x in (-.174,.174) for y in (-.152,.176)])
    count=len(angles)
    verts=[]
    for r,z in [(0,0),(0,.011),(.151,.011),(.148,.008),(.148,0)]:
        for a in angles:
            x,y=cos(a),sin(a)
            d=r or 1/max(abs(x)/.174,y/.176,-y/.152)
            verts.append((x*d,y*d,z))
    faces=[(j*count+i,j*count+(i+1)%count,(j+1)*count+(i+1)%count,(j+1)*count+i)
           for j in range(4) for i in range(count)]
    mesh(well,'Recessed CD surround',verts,faces,graphite)
    ring(well,'Guide ring',hub,[(.1506,.0108),(.15,.0102),(.149,.0092)])
    for r in (.138,.122,.055):
        ring(well,'Moulded channel',graphite,[(r,0),(r,.001),(r-.002,.001),(r-.002,0)])
    ring(motor,'Drive collar',black,[(.041,.0002),(.041,.004),(.039,.006),(.015,.006)])
    ring(motor,'Spindle barrel',hub,[(.0177,.005),(.0177,.016),(.0157,.019),(.011,.019),(.010,.017)])
    ring(motor,'Spindle cap',graphite,[(.010,.017),(.00001,.017)])
    for j in range(6):
        ring(motor,'Retaining tooth',black,[(.018,.008),(.018,.014),(.015,.018),(.014,.018)],
             j*pi/3,.34,10)
    ring(motor,'Hub index',foil,[(.009,.0171),(.004,.0171)],0,.32,6)
    ring(disk,'CD reflective edge',foil,[(.0184,0),(.144,0),(.145,.0006),(.145,.0025),
                                         (.144,.003),(.141,.003)])
    ring(disk,'CD label',disc,[(.141,.003),(.043,.003)])
    ring(disk,'Clear hub ring',hub,[(.043,.003),(.039,.003)])
    ring(disk,'CD inner foil',foil,[(.039,.003),(.029,.003)])
    ring(disk,'Matrix band',index,[(.029,.003),(.028,.003)])
    ring(disk,'CD bore',foil,[(.028,.003),(.0184,.003),(.0184,0)])
    for j in range(3):
        r=.133-j*.004
        ring(disk,'Printed arc',index if not j else foil,[(r,.0035),(r-.0016,.0035)],.4,.57-j*.12,30)
    assert center[1]+.151-tray['travel_local'] < -.053


def lab_rig(objects):
    objects["Binder lid"]["interaction"] = "hinge"
    objects["Binder lid"]["open_radians"] = 2.18
    objects["Tracing board"]["interaction"] = "lightbox"
    objects["Tilt"]["interaction"] = "tilt"
    objects["Tilt"]["open_radians"] = .14
    objects["VFO"]["part"] = "tuning"
    tray = objects["Disc tray"]
    tray["interaction"], tray["travel_axis"] = "slide", "-Y"
    tray["travel_local"] = .313
    tray["travel_m"] = tray["travel_local"]*tray.parent.scale.x
    panels(tray, "Optical sled", objects["Slot"].active_material, [
        (-.112,.123,.133,.37,.35,.011),
        *[(-.112+s*.18,.123,.144,.01,.35,.012) for s in (-1,1)],
        (-.112,.292,.144,.35,.012,.012)])
    optical_drive(tray, objects['Slot'].active_material)
    drive = objects["Platter"]
    drive["interaction"] = "spin"
    record = pivot(drive, "Removable vinyl", (0,0,0), "vinyl")
    for child in list(drive.children):
        if child.name.startswith(("Groove", "Label", "Record")):
            mount(child, record)
    objects["Pickup arm"]["interaction"] = "tonearm"
    flat_player(objects)
    low_platter(objects)
    motor = objects["Turntable motor controller"]
    motor["interaction"] = "controller"
    for button in motor.children:
        if button.name.startswith(("Rectangular key", "Round key")):
            button["interaction"],button["press_distance"] = "press", .0035
    for sleeve in objects["Record sleeves and discs"].children:
        sleeve["part"] = "cd" if sleeve.name.startswith("Jewel") else "lp"
    for folder in list(objects["Stacked kraft files"].children):
        folder["part"] = "folder"
        if any(o.get("part")=="folder_lid" for o in folder.children):
            continue
        top = min((o for o in folder.children if o.name.startswith("Pressboard")),key=lambda o:o.location.x)
        seam = next(o for o in folder.children if o.name.startswith("Fold.") or o.name=="Fold")
        end = seam.location.y > .05
        hinge = pivot(folder, "Kraft hinge "+folder.name, (top.location.x,seam.location.y,0), "folder_lid")
        hinge["open_radians"] = -2.92 if end else 2.92
        mount(top, hinge)
        for child in list(folder.children):
            if child.name.startswith("Folded tab"):
                mount(child, hinge)


def prepare(scene):
    assert bpy.app.background and (scene.get("investigator") or scene.get("lab"))
    bpy.context.view_layer.update()
    player=scene.objects.get('Direct drive turntable')
    internal=set(player.children_recursive) if player else set()
    before = {o:o.matrix_world.copy() for o in scene.objects if o not in internal}
    phone_rig(scene.objects)
    (room_rig if scene.get("investigator") else lab_rig)(scene.objects)
    bpy.context.view_layer.update()
    for o, matrix in before.items():
        assert max(abs(v) for row in o.matrix_world-matrix for v in row) < .00001, o.name
    print("Unchanged world transforms:",len(before),flush=True)


if __name__ == "__main__":
    assert bpy.app.background and not bpy.data.filepath
    base = Path(__file__).resolve().parents[1]
    for name in sys.argv[sys.argv.index("--")+1:]:
        folder = {"room":"幕0_场景10_Room", "lab":"幕0_场景11_Lab"}[name]
        path = base / folder / (name.capitalize()+".blend")
        bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
        prepare(bpy.context.scene)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
