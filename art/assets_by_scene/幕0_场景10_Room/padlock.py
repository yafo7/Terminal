"""Rebuild the independent M-104 prop with Blender --background --factory-startup.
Coordinates here are mm, front view, positive depth towards the viewer.
Do not open or write Room.blend, Studio or their baked sets.
"""
from pathlib import Path
from math import pi, sin, cos, acos, hypot
import bpy
import bmesh
import numpy as np
from mathutils import Vector

here = Path(__file__).resolve().parent
library = here.parents[2] / 'web/desk3d/public/library'
dest = library / 'M-104'
if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError('Use a separate Blender --background --factory-startup process')
scene = bpy.context.scene
for ob in list(scene.objects):
    bpy.data.objects.remove(ob, do_unlink=True)
bpy.context.preferences.filepaths.save_version = 0
scene.unit_settings.system = 'METRIC'


def coord(p):
    return p[0]*.001, -p[2]*.001, p[1]*.001


def empty(name, parent=None, pos=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = coord(pos)
    obj.empty_display_size = .009
    return obj


# Dimensions are measured in the same front-view frame as the cb3-2 runner.
body = empty('Long shackle cabinet padlock')
body['library_id'] = 'M-104'
body['half_height_m'] = .04
bolt = empty('Sliding bow', body, (-30, 0, 0))
bolt['part'] = 'shackle'
bolt['rise_m'] = .030
bolt['swing_rad'] = -1.03
bolt['seat_m'] = .17965
plug = empty('Front cylinder', body, (0, 3.5, 0))
plug['part'] = 'core'
plug['mouth_m'] = .021
plug['seat_m'] = -.003

# Directional polishing marks. Two independent packed maps keep the silver
# shackle clean while the brass picks up hairline marks and patches of oxide.
size = 512
rand = np.random.default_rng(322)
v, u = np.mgrid[:size, :size]/size


def noise(sx, sy=None):
    sy = sy or sx
    values = rand.normal(0., 1., (sy, sx))
    x, y = u*sx, v*sy
    i, j = x.astype(int), y.astype(int)
    a, b = x-i, y-j
    a, b = a*a*(3-2*a), b*b*(3-2*b)
    return ((1-b)*((1-a)*values[j, i]+a*values[j, (i+1)%sx])
            + b*((1-a)*values[(j+1)%sy, i]+a*values[(j+1)%sy, (i+1)%sx]))


def packed(name, rgb):
    image = bpy.data.images.new(name, width=size, height=size, alpha=False)
    image.pixels.foreach_set(np.dstack([np.clip(rgb, .025, 1), np.ones_like(u)]).astype(np.float32).ravel())
    image.update()
    image.pack()
    return image


brush = .073*noise(7,512)+.04*noise(29,302)+.026*noise(4,146)
dings = np.clip(-noise(132)-1.82, 0, 1)*.22
wear = noise(5)*.055 + noise(22)*.027 + noise(90)*.022 + noise(512)*.021
tarnish = np.maximum(-.11-wear, 0)
satin = packed('Drawn brass | fine horizontal grain',
               (.815+brush+wear-dings)[...,None] * [1.,.992,.968] - tarnish[...,None]*[1.9,.82,.43])
nickel = packed('Polished steel | hairline grain',
                (.91+.29*brush.T+.65*wear-.74*dings)[...,None] * [.986,.995,1.])


def metal(name, color, metallic, rough, image=satin):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bs = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Metallic'].default_value = metallic
    bs.inputs['Roughness'].default_value = rough
    mat.diffuse_color = (*color, 1.)
    bs.inputs['Base Color'].default_value = (*color, 1.)
    if image:
        texture = nodes.new('ShaderNodeTexImage')
        texture.image = image
        texture.location = (-760, 170)
        # The Blender 5 glTF exporter recognises the RGBA Mix node as
        # baseColorFactor * baseColorTexture. Legacy MixRGB loses the tint.
        multiply = nodes.new('ShaderNodeMix')
        multiply.data_type = 'RGBA'
        multiply.blend_type = 'MULTIPLY'
        multiply.location = (-440, 170)
        multiply.inputs['Factor'].default_value = 1.
        a, b = [s for s in multiply.inputs if s.type == 'RGBA']
        a.default_value = (*color, 1.)
        links.new(texture.outputs['Color'], b)
        links.new(next(s for s in multiply.outputs if s.type == 'RGBA'), bs.inputs['Base Color'])
    return mat


brass = metal('Brushed cabinet brass', (.54, .31, .099), .73, .39)
lip = metal('Burnished bevels', (.8, .52, .212), .8, .29)
oxide = metal('Darkened brass', (.143, .066, .024), .66, .53)
steel = metal('Polished shackle steel', (.46, .525, .602), .94, .21, nickel)
cut = metal('Turned steel', (.228, .26, .283), .82, .32, nickel)
black = metal('Keyway interior', (.006, .004, .002), .08, .91, None)


class Casting:
    def __init__(self, parent, origin=(0, 0, 0)):
        self.verts, self.faces, self.mats = [], [], []
        self.parent, self.origin = parent, origin

    def skin(self, rows, mat):
        n = len(rows[0])
        base = len(self.verts)
        for j, row in enumerate(rows):
            self.verts.extend(row)
            if not j:
                continue
            a = base+(j-1)*n
            for i in range(n):
                b = (i+1) % n
                self.faces.append((a+i, a+b, a+n+b, a+n+i))
                self.mats.append(mat[j-1] if isinstance(mat, list) else mat)

    def turn(self, profile, mat, x=0, y=0, steps=80):
        angles = [2*pi*i/steps for i in range(steps)]
        self.skin([[(x+r*cos(a), y+r*sin(a), z) for a in angles]
                   for r, z in profile], mat)

    def cap(self, n, material):
        self.faces.extend([tuple(reversed(range(n))), tuple(range(len(self.verts)-n,len(self.verts)))])
        self.mats.extend([material,material])

    def finish(self, name):
        mesh = bpy.data.meshes.new(name)
        xyz = [coord([p[i]-self.origin[i] for i in range(3)]) for p in self.verts]
        mesh.from_pydata(xyz, [], self.faces)
        mesh.update()
        mats = list(dict.fromkeys(self.mats))
        for mat in mats:
            mesh.materials.append(mat)
        for p, mat in zip(mesh.polygons, self.mats):
            p.material_index = mats.index(mat)
            p.use_smooth = len(p.vertices) <= 4
        ob = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(ob)
        ob.parent = self.parent
        return ob


def mill(ob, tool):
    bpy.context.view_layer.objects.active = ob
    mod = ob.modifiers.new('Milled pocket', 'BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.solver = 'EXACT'
    mod.object = tool
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(tool,do_unlink=True)


def drill(ob, center, radius, length, front=False):
    bpy.ops.mesh.primitive_cylinder_add(vertices=80, radius=radius/1000, depth=length/1000,
        location=coord(center), rotation=(pi/2 if front else 0,0,0))
    mill(ob, bpy.context.object)


# Broad planar faces, radiused side walls, a rolled top and a relieved base.
# A second, smaller edge radius catches the light on both end faces.
def perimeter(height, inset):
    for k in range(4):
        u, v = (35 if k in (0,3) else -35), (10 if k<2 else -10)
        for j in range(13):
            a = pi/2*(k+j/12)
            yield (u+(8-inset)*cos(a), height, -v-(8-inset)*sin(a))


case = Casting(body)
rim = [(-40,1.6),(-39.86,.99),(-39.53,.47),(-39,.13),(-38.4,0),
       (38.4,0),(39,.13),(39.53,.47),(39.86,.99),(40,1.6)]
case.skin([list(perimeter(y,r)) for y,r in rim],
          [brass,lip,brass,brass,brass,brass,brass,lip,brass])
case.cap(52,brass)
shell = case.finish('Brass housing | radiused cheeks')
# Two genuine wells. The retaining leg is longer and stays inside its bore.
drill(shell,(-30,15,0),6.86,58)
drill(shell,(30,33,0),6.86,26)
drill(shell,(0,3.5,6),20.85,34,True)


def capsule(z, radius):
    return [(c+radius*cos(a),-26.3+radius*sin(a),z)
            for c,start in [(18,-pi/2),(-18,pi/2)]
            for a in [start+pi*j/24 for j in range(25)]]


# A shallow, blank stamped panel like the one on the reference, below the plug.
stamp = Casting(body)
stamp.skin([capsule(17.45,4.45),capsule(19,5.8)],brass)
stamp.cap(50,brass)
mill(shell,stamp.finish('Stamp tool'))
stamp = Casting(body)
stamp.skin([capsule(17.99,4.97),capsule(17.47,4.45),
            capsule(17.47,4.08),capsule(17.77,3.82)], [oxide,oxide,lip])
stamp.faces.append(tuple(range(150,200)))
stamp.mats.append(brass)
stamp.finish('Recessed blank maker panel')

# The cylinder fits directly into a bored recess. The rotating face is an
# annulus extruded down a profiled keyway; no face crosses the opening.
bezel = Casting(body)
bezel.turn([(20.8,15),(20.8,18.04),(20.30,18.71),(19.63,19.07),
            (18.33,19.07),(18.03,18.89),(17.42,18.89),(17.04,19.20),
            (16.48,19.20),(16.12,18.74),(16.12,-7)],
           [oxide,lip,brass,lip,brass,oxide,brass,lip,oxide,black],0,3.5,96)
bezel.finish('Fixed brass cylinder collar')


def slot(radius, half, bottom):
    first = -acos(half/radius)
    arc = [(radius*cos(a),radius*sin(a)) for a in
           [first+(pi-2*first)*j/65 for j in range(66)]]
    left = [(-half,-6),(-half,-10),(-half-.49,bottom+1.03),(-half-.49,bottom+.33),
            (-half-.20,bottom),(-half*.5,bottom)]
    return arc+left+[(0,bottom)]+[(-x,y) for x,y in reversed(left)]


outer = slot(5.46,3.88,-14.37)
def circle(radius,z):
    return [(radius*x/hypot(x,y),radius*y/hypot(x,y),z) for x,y in outer]


def profile(points,z):
    return [(x,y,z) for x,y in points]


core = Casting(plug)
keyway = slot(4.84,3.33,-13.67)
core.skin([circle(15.91,-9),circle(15.91,19.21),circle(15.54,19.96),
           circle(14.95,20.34),circle(14.45,20.34),circle(14.06,20.18),
           profile(outer,20.18),profile(keyway,19.57),profile(keyway,18.31),
           profile(keyway,-8.5)],
          [black,oxide,lip,lip,brass,brass,oxide,black,black])
core.cap(len(outer),black)
core.finish('Front keyway | deep milled bit channel')
# Long U-bend, continuous from the captive heel to the grooved, free toe.
# Both ends are capped, including the face seen when the toe swings forward.
bow = Casting(bolt, (-30, 0, 0))
path = [(-30,y,pi,r,steel) for y,r in
        [(-6,5.8),(-5.4,6.35),(32,6.35),(43,6.35),(88,6.35),(156,6.35)]]
for j in range(1,65):
    a = pi*(1-j/64)
    path.append((30*cos(a),156+30*sin(a),a,6.35,steel))
path.extend((30,y,0,r,mat) for y,r,mat in [
    (88,6.35,steel),(44,6.35,steel),(37,6.35,steel),(36.6,6.17,steel),
    (35.5,4.91,cut),(35.13,4.78,cut),(32,4.78,cut),(31.1,6.12,steel),
    (30.72,6.35,steel),(26.25,6.35,steel),(25.7,6.21,steel),(25,5.5,cut)])
bow.skin([[(x+cos(t)*r*cos(a),y+sin(t)*r*cos(a),r*sin(a))
           for a in (j*pi/20 for j in range(40))] for x,y,t,r,_ in path],
         [p[4] for p in path[1:]])
bow.cap(40,cut)
bow.finish('Hardened steel | long shackle and locking notch')

for sx in (-30,30):
    socket = Casting(body)
    profile = [(6.79,20.12 if sx>0 else -13.95),(6.79,39.7),(7.36,40.15),
               (7.55,40.37),(8.10,40.37),(8.45,40.02)]
    socket.skin([[(sx+r*cos(a),y,-r*sin(a)) for a in (j*pi/32 for j in range(64))]
                 for r,y in profile], [black,oxide,lip,brass,oxide])
    socket.finish('Hardened socket '+('heel' if sx<0 else 'toe'))


# Keep hard edges at the floor of the bores; the drawn cheeks stay smooth.
# Project in object space so horizontal polishing lines run around the corners.
for ob in tuple(scene.objects):
    if ob.type != 'MESH':
        continue
    mesh = ob.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    for f in bm.faces:
        f.smooth = True
    for edge in bm.edges:
        if edge.is_manifold and edge.calc_face_angle() > .52:
            edge.smooth = False
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    uv = mesh.uv_layers.new()
    for loop in mesh.loops:
        x,z,y = mesh.vertices[loop.vertex_index].co
        uv.data[loop.index].uv=((x-z*.76)/.096+.467,(y+z*.078)/.09+.501)
    print('LOCK',ob.name,len(mesh.vertices),len(mesh.polygons),flush=True)

bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=str(dest.with_suffix('.glb')), export_extras=True,
                          export_animations=False, export_cameras=False, export_lights=False)

# A transparent catalogue thumbnail. These studio fixtures never enter the GLB.
def look(obj):
    obj.rotation_euler = (Vector((0,0,.075))-obj.location).to_track_quat('-Z','Y').to_euler()


def light(name, pos, energy, color, width):
    b = bpy.data.lights.new(name, 'AREA')
    b.energy, b.color, b.size = energy, color, width
    ob = bpy.data.objects.new(name, b)
    scene.collection.objects.link(ob)
    ob.location = pos
    look(ob)


light('Broadbox', (-.23,-.15,.31), 2.12, (1,.949,.836), .23)
light('Edge', (.18,.08,.26), 3.6, (.69,.851,1), .18)
light('Fill', (.15,-.30,.01), .86, (1,.852,.68), .13)
camera = bpy.data.objects.new('Product camera', bpy.data.cameras.new('Catalogue'))
scene.collection.objects.link(camera)
camera.location = (-.143,-.495,.163)
camera.data.type = 'ORTHO'
camera.data.ortho_scale = .275
look(camera)
scene.camera = camera
scene.world.use_nodes = True
bg = next(n for n in scene.world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs['Color'].default_value = (.48,.50,.56,1)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 28
scene.cycles.use_denoising = True
scene.render.resolution_x = scene.render.resolution_y = 512
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 93
scene.render.filepath = str(dest.with_suffix('.webp'))
bpy.ops.wm.save_as_mainfile(filepath=str(here/'Padlock.blend'), compress=True)
bpy.ops.render.render(write_still=True)
