"""Build the web study's per-view lighting. Run with Blender in background.
Doesn't save over master .blend files. Select individual views with -- 04 07.
"""
import bpy, json, math, shutil, sys
from pathlib import Path
from mathutils import Matrix, Vector

base = Path(__file__).resolve().parent.parent
public = base.parents[1] / 'web/desk3d/public'
args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
distances = (2.60, 3.34, 2.14, 2.835, 2.036, 2.036, 2.617, 1.835, 2.228, 2.175, 3.398, 5.516, 2.724, 3.85, 4.93)
y_up = Matrix.Rotation(-math.pi/2, 4, 'X')

def select_device(s):
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for api in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = api
            devices = prefs.get_devices_for_type(api)
            if not any(dev.type==api for dev in devices):
                continue
            for dev in devices:
                dev.use = dev.type==api
            s.cycles.device = 'GPU'
            return
        except (TypeError, RuntimeError):
            continue
    s.cycles.device = 'CPU'

def desk_lamp(s):
    # Seat the practical and wall bounce at the shade lip. The beam now travels
    # from the lamp to the tabletop, without the old rectangular flag on the wall.
    shade = s.objects['Lamp tilt'].matrix_world
    front = shade.to_quaternion() @ Vector((0,0,1))
    rim = shade.translation
    s.objects['Shade flag'].hide_render=True
    key=s.objects['Light on the desk']
    key.location = rim + front*.042
    key.rotation_euler = front.to_track_quat('-Z','Y').to_euler()
    key.data.energy=36
    key.data.spot_size=math.radians(113)
    key.data.spot_blend=.66
    key.data.shadow_soft_size=.044
    bounce=s.objects['Amber wall splash']
    bounce.location = rim + front*.107
    bounce.rotation_euler = (Vector((.866,.925,.356))-bounce.location).to_track_quat('-Z','Y').to_euler()
    bounce.data.spot_size=math.radians(101)
    bounce.data.spot_blend=.75
    bounce.data.energy=144
    s.objects['Bounce on ash'].data.energy=1.9
    s.objects['Apron light'].data.energy=5
    s.objects['Softbox • warm desk rim'].data.energy=8.5
    s.objects['Room fill'].data.energy=14
    bpy.context.view_layer.update()

def lights(s):
    for o in s.objects:
        if o.type!='LIGHT' or o.hide_render: continue
        m=y_up @ o.matrix_world
        light=o.data
        yield dict(type=light.type, position=list(m.translation), color=list(light.color),
                   direction=list(m.to_quaternion() @ Vector((0,0,-1))),
                   power=light.energy, angle=getattr(light,'spot_size',None),
                   feather=getattr(light,'spot_blend',None),
                   size=getattr(light,'size',0), height=getattr(light,'size_y',0))

def camera(c):
    m=y_up @ c.matrix_world
    q=m.to_quaternion()
    return dict(position=list(m.translation), rotation=[q.x,q.y,q.z,q.w],
                lens=c.data.lens, width=c.data.sensor_width, shiftY=c.data.shift_y)

def lacquer(s,i):
    # Match the broad skylight reflected on the sleeve and the softer interview
    # table. Change only the in-memory materials used to capture the Web views.
    wood=bpy.data.materials['Varnished desk' if i==2 else 'Mahogany']
    t=wood.node_tree
    n=next(a for a in t.nodes if a.type=='BSDF_PRINCIPLED')
    grain=n.inputs['Base Color'].links[0].from_socket
    lift=t.nodes.new('ShaderNodeMixRGB')
    lift.inputs[0].default_value=.37 if i==2 else .068
    lift.inputs[2].default_value=(.31,.163,.159,1) if i==2 else (.183,.072,.052,1)
    t.links.new(grain,lift.inputs[1])
    t.links.new(lift.outputs[0],n.inputs['Base Color'])
    n.inputs['Coat Weight'].default_value=.063
    remap=next(a for a in t.nodes if a.type=='MAP_RANGE')
    remap.inputs[3].default_value=.35 if i==2 else .29
    remap.inputs[4].default_value=.62 if i==2 else .49
    if i==2:
        s.objects['Raking strip'].data.energy=15
        s.objects['Cool sky'].data.energy=51
        s.objects['Bounce'].data.energy=105
        s.objects['Flare'].data.energy=29
        s.objects['Flare'].location=(.05,1.375,1.91)
        s.objects['Flare'].data.shadow_soft_size=.19
        s.objects['Box assembly'].scale=(1.022,1.022,1.022)
        s.objects['Box assembly'].location.x=-.447
        s.objects['Box assembly'].location.y=.074
    else:
        s.objects['Edge glint'].data.energy=.63
        s.objects['Edge glint'].data.size_y=.185
        s.objects['Desk pool'].data.energy=119
        s.objects['Desk pool'].data.spot_size=math.radians(67)
        s.objects['Desk pool'].data.color=(1,.755,.63)
        s.objects['Softbox'].data.energy=47
        s.objects['Frosted window'].data.energy=28
    bpy.context.view_layer.update()

def thumbnail(dest,source=None):
    preview=bpy.data.images.load(str(source or dest/'main.webp'),check_existing=False)
    w,h=preview.size
    preview.scale(576,round(576*h/w))
    preview.file_format='WEBP'
    preview.save(filepath=str(dest/'thumb.webp'),quality=88)
    bpy.data.images.remove(preview)

def studio_window(s,dest):
    # One unobstructed, wide view of the bay fills disocclusions behind the
    # easel, frames and equipment as the observer turns in the Web preview.
    for o in s.objects:
        if o.type not in ('CAMERA','LIGHT') and not o.get('bake_only'):
            o.hide_render=not any(a.name=='01 / Across the sound' for a in o.users_collection)
    s.camera.data.lens/=1.6
    s.cycles.samples=16
    s.render.resolution_x=2560
    s.render.resolution_y=1120
    s.render.image_settings.quality=95
    s.render.filepath=str(dest/'bay.webp')
    bpy.ops.render.render(write_still=True)

def view(i,depth):
    label=f'{i:02d}'
    room=i in (1,12)
    lab=i in (13,14,15)
    if room:src=base/'幕0_场景10_Room'/'Room.blend'
    elif lab:src=base/'幕0_场景11_Lab'/'Lab.blend'
    else:src=next(base.glob('幕0_场景*/'+label+'.blend'))
    dest=public/'sets'/label
    dest.mkdir(parents=True,exist_ok=True)
    if '--thumbs' in args:
        thumbnail(dest,src.with_name('14.png') if i==14 else None)
        return
    bpy.ops.wm.open_mainfile(filepath=str(src),load_ui=False)
    s=bpy.context.scene
    select_device(s)
    if room:
        s.camera=s.objects[s['desk_camera' if i==1 else 'archive_camera']]
        if '--test' not in args:
            shutil.copyfile(src.with_suffix('.glb'),public/'desk.glb')
            shutil.copyfile(src.parent/'card.json',public/'sets'/'01'/'card.json')
    if lab:
        s.camera=s.objects['CAM '+label]
        # Both desk views use the very same terminal and keyboard.
        mesh='13' if i==14 else label
        if '--test' not in args:
            (public/'sets'/mesh).mkdir(exist_ok=True)
            shutil.copyfile(src.with_name(mesh+'.glb'),public/'sets'/mesh/'stage.glb')
    if i in (2,8): lacquer(s,i)
    if not room and not lab and '--test' not in args:
        shutil.copyfile(src.with_suffix('.glb'), dest/'stage.glb')
    c=s.camera
    initial=c.matrix_world.copy()
    lens=c.data.lens
    width,height=s.render.resolution_x,s.render.resolution_y
    config=dict(distance=depth,lights=list(lights(s)),views=[camera(c)])
    s.render.image_settings.file_format='WEBP'
    s.render.image_settings.color_mode='RGB'
    s.render.image_settings.quality=97
    if i==11 and '--bay' in args:
        studio_window(s,dest)
        return
    if i==2:
        box=s.objects['Box assembly']
        config['box']={'scale':box.scale.x,'position':list(y_up @ box.location)}
    if i==14:
        # The GLB's pickup arm starts on the groove. Leave the bearing in
        # the plate but light the movable assembly in real time in the viewer.
        arm=next(o for o in s.objects if o.get('interaction')=='tonearm')
        for o in arm.children_recursive:
            o.hide_render=True
        s.cycles.samples=40
        s.cycles.adaptive_threshold=.014
        s.render.filepath=str(dest/'main.webp')
        bpy.ops.render.render(write_still=True)
    elif (i in (2,8) or room and '--test' in args) and '--sides' not in args:
        s.cycles.samples=48 if i==1 else 32
        s.cycles.adaptive_threshold=.015
        if '--test' in args:
            s.render.resolution_x=960
            s.render.resolution_y=round(960*height/width)
            s.cycles.samples=6
            s.render.image_settings.file_format='PNG'
            import tempfile
            s.render.filepath=str(Path(tempfile.gettempdir())/f'ts_lamp_test_{i}.png')
        else:
            s.render.filepath=str(dest/'main.webp')
        bpy.ops.render.render(write_still=True)
        if '--test' in args: return
    elif i not in (2,8):
        # Already display-referred, so no second AgX transform on the master.
        im=bpy.data.images.load(str(src.with_name(label+'.png')))
        _=im.pixels[0]
        im.file_format='WEBP'
        im.save(filepath=str(dest/'main.webp'),quality=97)
    # A still has no real-time arm. Keep the original full proof for the gallery.
    thumbnail(dest,src.with_name('14.png') if i==14 else None)
    if i==1:
        # Keep the LED proof out of all three live lighting captures.
        s.objects['Radio LED'].hide_render=True
        # Keep the card's raw paper in the light captures. The material gets its
        # own UV-aligned, replaceable ink mask in the viewer and in Blender.
        paper=bpy.data.materials['Cotton / Sakura']
        mix=next(a for a in paper.node_tree.nodes if a.type=='MIX_RGB' and a.blend_type=='MULTIPLY')
        mix.inputs[0].default_value=0
        press=next(a for a in paper.node_tree.nodes if a.type=='BUMP' and a.inputs['Height'].is_linked
                   and a.inputs['Height'].links[0].from_node.type=='TEX_IMAGE')
        press.inputs['Strength'].default_value=0
        s.cycles.samples=40
        s.render.filepath=str(dest/'paper.webp')
        bpy.ops.render.render(write_still=True)
    # The turn is shared. Refresh it even when only the archive is republished.
    if i==1 or (i==12 and '12' in args and '01' not in args):
        im=bpy.data.images.load(str(src.with_name('turn.png')))
        _=im.pixels[0]
        im.file_format='WEBP'
        im.save(filepath=str(public/'sets/01/corner.webp'),quality=96)
    if i==11:
        # Separate the pigment from the three lighting captures. Keep all
        # contact shadows on the cloth, including the upper clamp and ledge.
        m=s.objects['Canvas artwork'].active_material
        n=next(a for a in m.node_tree.nodes if a.type=='BSDF_PRINCIPLED')
        base_input=n.inputs['Base Color']
        m.node_tree.links.remove(base_input.links[0])
        base_input.default_value=(.93,.93,.93,1)
        s.cycles.samples=44
        s.render.filepath=str(dest/'canvas-light.webp')
        bpy.ops.render.render(write_still=True)
    s.render.resolution_x=1536
    s.render.resolution_y=round(1536*height/width)
    s.render.image_settings.quality=92
    s.cycles.samples=14 if i!=10 else 9
    s.cycles.adaptive_threshold=.033
    c.data.dof.use_dof=False
    c.data.lens=lens/1.19
    for sign in (-1,1):
        # Orbit around the optical axis' subject, preserving the camera's roll.
        view_rotation=Matrix.Rotation(sign*.154,4,'Y') @ Matrix.Rotation(-.075,4,'X')
        center=Matrix.Translation((0,0,-depth))
        c.matrix_world=initial @ center @ view_rotation @ center.inverted()
        bpy.context.view_layer.update()
        config['views'].append(camera(c))
        s.render.filepath=str(dest/('left.webp' if sign<0 else 'right.webp'))
        bpy.ops.render.render(write_still=True)
    (dest/'rig.json').write_text(json.dumps(config,ensure_ascii=False),encoding='utf-8')
    if i==11:
        c.matrix_world=initial
        c.data.lens=lens
        c.data.dof.use_dof=True
        bpy.context.view_layer.update()
        studio_window(s,dest)
    print('READY',label,flush=True)

if __name__=='__main__':
    if not bpy.app.background or bpy.data.filepath: raise RuntimeError('Run --background --factory-startup')
    for i,depth in enumerate(distances,1):
        if not any(arg.isdigit() for arg in args) or f'{i:02d}' in args: view(i,depth)
