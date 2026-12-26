"""In Room.blend: select Sakura calling card, edit Custom Properties, then run this text.
Refresh the letterpress image without altering any geometry or the lighting rig.
"""
from pathlib import Path
import bpy, json, subprocess
directory=Path(bpy.path.abspath('//'))
card=bpy.context.scene.objects['Sakura calling card']
cfg={k:card[k] for k in ('name','number','script','figures')}
path=directory/'card.json'
path.write_text(json.dumps(cfg,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
subprocess.run(['powershell.exe','-NoProfile','-File',str(directory/'print-card.ps1')],cwd=directory,
               check=True,creationflags=subprocess.CREATE_NO_WINDOW)
m=bpy.data.materials['Cotton / Sakura']
n=next(i for i in m.node_tree.nodes if i.type=='TEX_IMAGE')
old=n.image
n.image=bpy.data.images.load(str(directory/'impression.png'),check_existing=False)
n.image.pack()
if not old.users:bpy.data.images.remove(old)

