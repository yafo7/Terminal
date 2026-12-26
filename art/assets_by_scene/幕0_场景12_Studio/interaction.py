"""Keep the existing Studio geometry and add local frames for the prop viewer."""
import bpy
from pathlib import Path
from math import pi
from mathutils import Vector


def mount(parent, name, role, location, children):
    obj = bpy.data.objects.new(name, None)
    parent.users_collection[0].objects.link(obj)
    obj.parent = parent
    obj.location = location
    obj['part'] = role
    for child in children:
        assert child.parent == parent
        child.parent = obj
        child.location -= Vector(location)
    return obj


def bake_picture(scene):
    """Convert the existing procedural paint to sRGB in the export process only."""
    picture = scene.objects['Canvas artwork']
    tree = picture.active_material.node_tree
    shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    output = next(n for n in tree.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
    pigment = shader.inputs['Base Color'].links[0].from_socket
    if pigment.node.type == 'TEX_IMAGE':
        return
    tx = tree.nodes.new('ShaderNodeTexImage')
    tx.image = bpy.data.images.new('Storm study', width=768, height=1152, alpha=False)
    tree.nodes.active = tx
    emission = tree.nodes.new('ShaderNodeEmission')
    tree.links.new(pigment, emission.inputs[0])
    tree.links.new(emission.outputs[0], output.inputs[0])
    bpy.ops.object.select_all(action='DESELECT')
    picture.select_set(True)
    bpy.context.view_layer.objects.active = picture
    scene.cycles.samples = 1
    bpy.ops.object.bake(type='EMIT')
    tx.image.pack()
    tree.nodes.remove(emission)
    tree.links.new(shader.outputs[0], output.inputs[0])
    tree.links.new(tx.outputs['Color'], shader.inputs['Base Color'])
    print('Baked Studio pigment', flush=True)


def prepare_studio(scene):
    objects = scene.objects
    bpy.context.view_layer.update()
    before = {o: o.matrix_world.copy() for o in objects}
    picture = objects['Canvas artwork']
    if picture.parent.get('part') != 'easel_sheet':
        center = picture.location + Vector((0, 0, .54))
        mount(picture.parent, 'Easel print', 'easel_sheet', center, [picture])
    picture['interaction'] = 'painting'

    binding = objects['Folio binding']
    if not any(o.get('part') == 'folio_sheet' for o in binding.children):
        sheet = max((o for o in binding.children if o.name.startswith('Drawing paper')),
                    key=lambda o: o.location.z)
        pivot = mount(binding, 'Portfolio print', 'folio_sheet', sheet.location.copy(), [sheet])
        pivot['page_size'] = [.736, 1.094]
        sheet['surface'] = 'folio_paper'
        # A planar UV on the existing uppermost leaf retains the stock and bevel.
        uv = sheet.data.uv_layers.active or sheet.data.uv_layers.new()
        for loop in sheet.data.loops:
            x, y, _ = sheet.data.vertices[loop.vertex_index].co
            uv.data[loop.index].uv = (.5+x/.736, .5+y/1.094)

    diary = objects['Pocket notebook']
    if not any(o.get('part') == 'diary_page' for o in diary.children):
        leaves = sorted((o for o in diary.children if o.name.startswith('Paper slip')),
                        key=lambda o: -o.location.z)
        assert len(leaves) == 4
        for index, stack in enumerate(([leaves[0]], leaves[1:3], [leaves[3]])):
            leaf = mount(diary, 'Diary leaf', 'diary_page', (-.084, 0, stack[0].location.z), stack)
            leaf['slot'] = index
            leaf['open_radians'] = pi
            leaf['turn_lift'] = .013 + index*.002
            stack[0]['part'] = 'entry'
    for title, role in [('Pocket notebook', 'diary'), ('Sketchbook', 'sketchbook')]:
        book = objects[title]
        book['interaction'] = role
        strap = next(o for o in book.children_recursive if o.get('book_part') == 'fastening')
        strap['release_axis'] = 'Y' if role == 'diary' else 'X'
        strap['release_distance'] = .16 if role == 'diary' else .162
    radio = objects['Pocket receiver']
    dial = next(o for o in radio.children if o.name == 'Tuning')
    dial['part'] = 'tuning'
    dial['open_radians'] = -5.6
    needle = next(o for o in radio.children_recursive if o.name == 'Needle')
    ticks = [o.location.x for o in radio.children if o.name.startswith('Scale tick')]
    if not needle.parent.get('part') == 'tuner_pointer':
        mount(radio, 'Tuning slide', 'tuner_pointer', needle.location.copy(), [needle])
    needle.parent['tuning_bounds'] = [min(ticks), max(ticks)]
    objects['LCD active area']['interaction'] = 'refresh'
    objects['101 keyboard']['interaction'] = 'keyboard'
    bpy.context.view_layer.update()
    for o, matrix in before.items():
        assert max(abs(v) for row in o.matrix_world-matrix for v in row) < .00001, o.name
    print('Studio transforms unchanged:', len(before), 'Objects:', len(objects), flush=True)


if __name__ == '__main__':
    assert bpy.app.background and not bpy.data.filepath
    path = Path(__file__).resolve().with_name('16.blend')
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    prepare_studio(bpy.context.scene)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
