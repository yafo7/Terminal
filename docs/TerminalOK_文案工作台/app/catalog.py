"""Read-only catalogue for the Terminal OK author's desk. No Excel installation required."""
from pathlib import Path
from xml.etree import ElementTree as XML
from zipfile import ZipFile
import json
import re
import wave
import workshop

HOME = Path(__file__).resolve().parents[1]
ROOT = HOME.parents[1]
WEB = ROOT / "web/desk3d"
SCENES = {"01":"电脑桌", "02":"档案柜", "03":"无线电台", "04":"工作台", "05":"图书墙", "06":"画室"}
SETS = dict(zip(SCENES, ("01", "12", "13", "14", "15", "16")))
DONE = ("已定稿", "沿用现稿", "决定留空", "已验收")
STATES = ("待核定", "待决定", "待写", "构思中", "写作中", "待审听", "待选材", "自动生成", "已备料") + DONE
FIELDS = ("body", "state", "note", "license", "duration", "segment", "place")
# These are editorial links, never game logic. Shared IDs point to the same draft.
LINKS = [
    "教00 教01 引01 教02 教03 引04", "教04 教05 物04 猫03", "教06 照01 教07 导05",
    "教08 话01 话02 话03", "话01 声01", "话02 声13", "话03 声14",
    "线01 电01 电02 电03 错01 错02", "线03 引10 引02 柜01 柜02 柜03 柜04 错03",
    "话06 话07 话08 字话08", "线04 线05 引03 播01 播02 声02", "线06 播03 播04 播05 声03 声04 错07",
    "线04 画01 画02 画03 画04", "档/cb4-1/conclusion050220.txt 图01 终01 终02 终03 终04 错15",
    "物01 物09 物02 物12", "物04 物08", "物07 猫04", "物03 猫05", "画03 画04 画05",
    "电01 电04 话04 话05 电02 电03", "话04 声15", "话05 声16", "柜05 柜03 柜06 柜04 错17",
    "导02 导03 导05 导07 导08", "系20 系26 柜02 柜08", "引04 柜03 柜07 柜06 导07",
    "终02 终03 终05 错15 终04 档/cb3-1/conclusion061225.txt 档/cb3-3/case_adv_04_kernel.txt 档/cb4-4/event_unk_04_permission.txt", "画03 画06 画07 画08 画09",
    "媒01 媒02 媒03 媒04 媒05 媒06 媒09 声05", "媒07 媒08 媒10 系11",
    "引11 画01", "界01 界02 界03 页03",
    "引05 照03 照04 物13 物14", "贴03 系07 系08 错05", "播01 播02 播06 错06 播03 播07",
    "播03 播07 播04 播05", "电05 话09 话10 话11 电03", "话09 声17", "话11 声18",
    "媒07 媒08 媒10 媒11 系11", "媒12 媒05 媒06 媒09 系10",
    "播04 播05 话08 话12", "话08 声20", "话12 声21", "柜01 柜11 柜12 柜09 物15 物17", "盒01 盒02 盒03 盒04 物16 导13",
    "画02 画10 画11 错09", "画12 画03 错11 错12 画04", "画13 画14 画15 画16 画17 画01 引11",
    "画18 画19 画20 画21 画22 画05", "图01 图02 图03 错13 错14", "架01 引06 架02 架03 错04", "架04 架05 架06 盒01 盒02 柜01 柜09"
]
# Refer to the original image plane so markers stay attached at all window sizes.
PINS = {
    "01":[("电脑",19,53,"教00 教01 教02 引01 终03 终04 错15 物06 系08"),
          ("电子钟",31,20,"物05"), ("台灯",50,37,"教04 教05 物04 物08 猫03"),
          ("电话",89,22,"教08 话01 话02 话03 电01 电04 话04 话10 话11 电03 错01 错02"),
          ("名片",46,90,"线01"), ("键盘",63,82,"物03 猫05"), ("杯子",69,64,"物01 物09 物02 物12"),
          ("合照",80,67,"教06 教07 照01 导05"), ("竖版照片",93,64,"照02")],
    "02":[("一号柜",20,39,"引09 引02 柜03"),("二号柜",32,24,"柜02 柜04 柜01 柜11 柜12 物17 稿02 稿03 稿05 稿08"),
          ("终端",50,50,"教03 引04 柜05 柜03 柜07 柜06 导07 错03 错17"), ("三号柜",67,38,"线04 引03 终02 柜04 错03 错17"),
          ("四号柜",81,32,"线05 画04 画06 画07 画08 画09")],
    "03":[("麦克风",7,45,"播03 播07 播04 播05 错07"), ("电脑",29,50,"引05 电02 错16 物13 导10"),
          ("便签",50,39,"贴03"), ("电话",90,22,"电05 话05 电02 错01 错02 话09"),
          ("收音机",75,64,"播01 播02 播06 错06 错07"), ("键盘",45,87,"物14 猫05"),
          ("拍立得",71,26,"照03 照04")],
    "04":[("拓图板",22,48,"图02 图01 图03 错13 错14 柜10"), ("唱机",50,27,"媒12 媒05 媒06 媒09 系10"),
          ("光盘架",50,46,"媒13 盘01 盘02 盘03 盘04 盘05 盘06 盘07 盘08 盘09 盘10"),
          ("控制器",50,63,"媒01 媒02 媒03 媒04"), ("DVD",50,78,"媒07 媒08 媒10 媒11 系11 系15"),
          ("电脑",82,55,"导09 引08 物13"), ("便签",96,51,"贴03")],
    "05":[("书格 01 · 01",10,20,"架04 架05 书01 书02"), ("档案盒与互通柜",21,36,"架06 盒01 盒02 盒03 盒04 物15 物16 线03 柜06 线06 柜01 柜09 柜11 柜12 柜10 引10"),
          ("终端",50,21,"架01 引06 架02 架03 错04 错05"), ("书格 03 · 02",37,36,"稿07"),
          ("书格 06 · 03",76,49,"稿10"), ("书格 07 · 03",90,49,"终01 书03 书04 书05"),
          ("书墙便签",50,74,"线02")],
    "06":[("画架",42,55,"画12 画02 画10 画11 错09 画03 错11 错12 画05"), ("收音机",67,71,"播04 播05 话08 话12 播01 播02 播06 错06"),
          ("画册",76,58,"画18 画19 画20 画21 画22 画05 画06 画07 画08 画09"),
          ("日记",73,80,"画13 画14 画15 画16 画17 画01 引11"), ("电脑",86,59,"引07 错16 物11 系08"),
          ("键盘",85,80,"物10 猫05")],
}
TITLES = {
    "线01":"Sakura 名片",
    "线02":"书墙便签 · note67", "线03":"互通柜线索", "线04":"调查员日记 · 12/25", "线05":"广播频道档案",
    "线06":"播报文件 · draw_your_dream", "电01":"外拨电话", "电02":"研究员回拨号码", "电03":"返回调查员房间",
    "播04":"跨房间广播 · 口播", "播05":"广播转场", "画01":"画室日记",
    "引02":"柜中来信 · note21", "引03":"调查员日记 · 12/20", "引09":"历史资料 · history_01",
    "引10":"实验记录 · lab_log_01", "引11":"画室日记 · 12/23",
    "终02":"删除指令的出处", "终03":"输入物理地址", "终04":"结局白屏", "照01":"横版合照", "照02":"竖版照片",
    "导01":"帮助翻页", "导04":"空便签提示",
}
EXTRA = [
    ("画05","06","画作放入画册","画作已加入画册，可使用 cat easel 或 cat 画作阅读。","scene-props.ts","P1"),
    ("页01","通用","主菜单","开始游戏\n设置\n退出","menu-words.json","P3"),
    ("页02","通用","暂停菜单","暂停\n继续游戏\n设置\n回到主页面","menu-words.json","P3"),
    ("页03","通用","设置菜单","设置\n声音\n显示\n全屏\n减少动态效果\n返回","game-menu.ts","P3"),
]
TUTORIAL = "教00 教01 教02 教03 教04 教05 教06 教07 教08 话01 话02 话03".split()
ROOM = ("引01 物04 物08 物03 物01 物09 物06 物05 柜04 物02 物12 照01 照02 线01 电01 错01 错02 "
        "电04 话04 话05 电02 柜05 柜03 柜06 柜01 柜11 柜12 物17 错05 话10 话11 "
        "系01 系19 系02 系20 错03 系21 系22 系23 系24 系03 系04 系06 系25 "
        "导02 导03 导05 导07 电03 引04 柜07 错17 柜02 系26 系05 系07 系08 物07 导01 导06 "
        "画04 终05 终03 错15 终04 猫01 猫02 猫03 猫04 猫05 猫06 猫07").split()
LAB = ("引05 物13 物14 贴03 照03 照04 播01 播02 播06 错06 播03 播07 播04 错07 播05 "
       "导09 引08 媒07 媒08 系11 媒10 媒11 媒09 系10 媒12 媒05 媒06 媒01 媒02 媒03 媒04 系15 媒13 "
       "图02 图01 图03 错14 错13 架01 引06 架02 架03 错04 架04 架05 架06 柜06 物16 盒01 盒02 柜01 柜09 "
       "物15 柜10 盒03 盒04 柜11 柜12 导11 导12 导13 错05 导10 电05 错01 错02 话09 话10 话11 电03").split()
STUDIO = ("播05 话08 话12 引07 物11 物10 播01 播02 播06 错06 "
          "画12 画02 错09 画10 画11 画03 错11 错12 画04 "
          "画13 画14 画15 画16 画17 画18 画19 画20 画21 画22 画05 导08 柜08 错05").split()
CAPTIONS = {"call":"话01","call2":"话02","call3":"话03","investigator":"话04","researcher":"话05",
            "researcher-return":"话09","investigator-return":"话11","send":"播04","receive":"播05",
            "painter-echo":"话08","painter-puzzled":"话12"}
CALLS = [("话01","声01","call.wav"),("话02","声13","call2.wav"),("话03","声14","call3.wav")]

def read(path):
    return path.read_text(encoding="utf-8-sig")

def inside(path, parent):
    path = path.resolve()
    if not path.is_relative_to(parent.resolve()):
        raise ValueError("文件超出工作区")
    return path

def paper(text):
    text = re.split(r"^---\s*$|^【交互备忘】|^【待作者补|^【待作者扩|^核心信息[：:]|^（注[：:]",text,maxsplit=1,flags=re.M)[0]
    text = re.sub(r"^【待作者填写[^】]*】.*$|^(\[既有作品占位\]|【既有作品占位】).*$","",text,flags=re.M)
    return re.sub(r"【待填[：:]\s*([^（】]+)[^】]*】",r"\1",text).strip()

def sheets(filename):
    with ZipFile(filename) as z:
        def strings(cell):
            return "".join(t.text or "" for t in cell.iterfind(".//{*}t"))
        ss = [strings(c) for c in XML.fromstring(z.read("xl/sharedStrings.xml"))] if "xl/sharedStrings.xml" in z.namelist() else []
        def value(cell):
            t = cell.get("t")
            raw = cell.findtext("{*}v","")
            if t == "s":
                return ss[int(raw)]
            return strings(cell) if t == "inlineStr" else raw
        result={}
        for n in (1,3,4,5,7,8):
            result[n]=[]
            for row in XML.fromstring(z.read(f"xl/worksheets/sheet{n}.xml")).iterfind(".//{*}row"):
                if int(row.get("r")) < 7:
                    continue
                cells=dict.fromkeys("ABCDEFGHIJKLMNOPQRS","")
                for c in row.iterfind("{*}c"):
                    col = re.sub(r"\d+", "", c.get("r"))
                    cells[col] = value(c)
                    f = c.findtext("{*}f","")
                    if "HYPERLINK(" in f:
                        cells[col+"-link"] = True
                if cells["B"]:
                    result[n].append(cells)
        return result

def make(key,kind,category,scene,title,trigger,body,source,tier,**kw):
    return dict(id=key,kind=kind,category=category,scene=scene,scenes=re.findall(r"0[1-6]",scene),
                title=title,trigger=trigger,body=body,source=source,tier=tier,**kw)

def values():
    config=read(WEB/"puzzleConfig.ts")
    params=dict(re.findall(r"^\s*(\w+):\s*'([^'\n]*)'",config,re.M))
    # The game also exports the painting filename through a shorthand property.
    name=re.search(r"^const\s+dreamPaintingFile\s*=\s*'([^'\n]+)'",config,re.M)
    if name:
        params.setdefault("dreamPaintingFile",name[1])
    return params

def opening_rows(rows, files, destinations):
    # Keep the existing desk IDs while sourcing this section from the shipped script.
    source="web/desk3d/opening-script.json"
    script=json.loads(read(ROOT/source))
    for i,lesson in enumerate([*script["lessons"],script["phone"]]):
        key=f"教{i:02}"
        body="\n".join(filter(None,(lesson["title"],lesson.get("info"))))
        rows.append(make(key,"copy","操作系统","02 档案柜" if key=="教03" else "01 电脑桌",
                         lesson["title"] if i else "打开电脑","合照归位 3 秒后" if key=="教08" else "开场教学",
                         body,source,"P0",type="系统教学",detail=lesson.get("hint",lesson["command"]),
                         state="沿用现稿",check="正式探索的合照说明见「照01」。" if key=="教07" else ""))
    for i,((key,sound,name),text) in enumerate(zip(CALLS,script["calls"],strict=True),1):
        trigger=f"第 {i} 次接听，第四次起随机"
        ref=HOME/"音视频/现版试听"/name
        dest=HOME/"音视频/交付/人声与电台"/name
        files["listen/"+sound]=ref
        destinations[sound]=dest
        with wave.open(str(ref),"rb") as wav:
            seconds=f"{wav.getnframes()/wav.getframerate():g}"
        title=f"开场电话 {i}"
        rows.append(make(key,"copy","配音","01 电脑桌",title,trigger,text,source,"P0",type="来电配音",
                         detail="接听与挂断后的字幕",state="沿用现稿",
                         voice=[dict(label=title,file=name,seconds=seconds)]))
        rows.append(make(sound,"media","人声与电台","01 电脑桌",title+" · "+name,trigger,"",
                         "web/desk3d/public/audio/"+name,"P0",type="电话人声",state="待审听",seconds=seconds,
                         file=name,listen=name,dest=dest.relative_to(HOME).as_posix(),related=key,
                         detail="英文试配",check="核对对应字幕与挂断时机。",template=""))

def room_rows(rows,files,destinations):
    source="web/desk3d/room-script.json"
    script=json.loads(read(ROOT/source))
    byid={r["id"]:r for r in rows}
    # The same props outside Room still use the earlier copy.
    for key,other,where in (("物03","物10","03 / 06"),("物06","物11","03 / 04 / 06"),("电01","电05","03 无线电台"),
                            ("导05","导08","03 / 04 / 05 / 06"),("柜02","柜08","03 / 04 / 05 / 06")):
        byid[other]=dict(byid[key],id=other,scene=where,scenes=re.findall(r"0[1-6]",where))
        rows.append(byid[other])
    byid["导08"].update(trigger="研究员或画家放回手里的物品")
    byid["柜08"].update(trigger="研究员或画家用 mv 移动文件",check="显示实际输入的起点和终点。")
    def item(key,scene,title,trigger,text,category="操作系统",kind="交互反馈",check=""):
        row=make(key,"copy",category,scene,title,trigger,text,source,"P0",type=kind,
                 detail=trigger,state="沿用现稿",check=check)
        if key in byid:
            byid[key].update(row)
        else:
            byid[key]=row
            rows.append(row)
        return byid[key]
    for key in ("引01","照01","照02","电02","线01","引04"):
        byid[key].update(state="沿用现稿",tier="P0",check="")
    byid["线01"].update(trigger="cat card · 看名片，屏幕上显示三行",check="第三行随研究员的电话号码变化。")
    item("导05","01 / 02","放回物品","看完照片、名片等，按 q、quit 或 Esc",script["putBack"])
    item("导07","01 / 02","合上文件","读完文件，按 q、quit 或 Esc",script["closeFile"])
    item("柜02","01 / 02","移动成功","mv xx yy · xx 是移动的东西，yy 是要放去的地方",script["move"])
    item("柜07","02 档案柜","抽屉里 · ls","拉开抽屉后输入 ls，20 个抽屉共用这一句",script["drawerListing"],"场景说明","位置说明")
    byid["照01"]["check"]="探索时显示。教学中的「合影」见教07。"
    byid["电02"]["check"]="切到研究员房间时保留号码，人声译文见中文字幕。"
    for key,prop,title,command in [
        ("物04","lampOff","台灯 · 熄灭","run light"),
        ("物08","lampOn","台灯 · 点亮","run light"),
        ("物03","keyboard","键盘","run keyboard"),
        ("物01","cupLift","举杯","run cup"),
        ("物09","cupReturn","杯子归位","run cup · 倾斜保持 2 秒后放回"),
        ("物06","computer","电脑 · 扫描刷新","run computer"),
        ("物05","clock","电子钟 · 报时","run clock"),
        ("柜04","key","钥匙 · 打开柜锁","run key"),
        ("物02","cupInspect","查看杯子","cat cup"),
        ("物12","cupThought","查看杯子 · 1 秒后","cat cup · 1 秒后"),
        ("电01","phone","外拨电话","run phone"),
        ("电04","connected","电话接通","拨打 {{labPhone}} · 2 秒后"),
        ("柜05","fileRoom","前往档案室","cd fileroom"),
        ("柜03","drawer","拉开档案柜","cd cbx-y"),
    ]:
        item(key,"02 档案柜" if key.startswith("柜") else "01 电脑桌",title,command,script[prop])
    item("柜06","02 / 05","查阅文件夹、日记本或画册","cd folder1 / cd diary / cd sketchbook",script["book"],
         check="档案柜和书墙共用。ls 的三句说明见各自目录，画室使用画13、画14、画18、画19。")
    byid["物05"]["check"]="两个 <xx> 依次取当前剩余的分钟和秒。"
    for key,title in (("错01","电话输入非数字"),("错02","号码未接通")):
        item(key,"01 / 03",title,"run phone · "+title,script["unanswered"],check="保持摘机，直接重输号码。")
    for key,field,title in [
        ("系01","unknown","未识别的指令"),("系19","missingFile","cat 找不到文件"),
        ("系02","missingDirectory","cd 找不到目录"),("系20","missingSource","mv 找不到源文件"),
        ("错03","lockedDirectory","用 cd 进入上锁的抽屉"),("系21","lockedFile","cat 无权限"),
        ("系22","isDirectory","cat 读取目录"),("系23","notDirectory","cd 进入文件"),
        ("系25","missingDestination","mv 缺少目标"),
    ]:
        item(key,"02 档案柜" if key=="错03" else "三间房",title,title,script["errors"][field],kind="命令反馈")
    for key,cmd in (("系24","cd"),("系03","cat"),("系04","run"),("系06","mv")):
        title=cmd+" 缺少参数"
        item(key,"三间房",title,title,script["errors"]["missingOperand"].replace("<command>",cmd),kind="命令反馈")
    for key,sound,role,scene,title,trigger,direction in (
        ("话04","声15","investigator","01 电脑桌","调查员","接通后 · 切换到 Lab 前","沧桑的男声美国口音"),
        ("话05","声16","researcher","03 无线电台","研究员","切换到 Lab 后","瘦弱的文雅男音伦敦口音"),
    ):
        name=role+".wav"
        ref=HOME/"音视频/现版试听"/name
        dest=HOME/"音视频/交付/人声与电台"/name
        files["listen/"+sound]=ref
        destinations[sound]=dest
        with wave.open(str(ref),"rb") as wav:
            seconds=f"{wav.getnframes()/wav.getframerate():.2f}"
        row=item(key,scene,title,trigger,script[role],"配音","电话配音",direction)
        row["voice"]=[dict(label=title,file=name,seconds=seconds)]
        rows.append(make(sound,"media","人声与电台",scene,title+" · "+name,trigger,"",
                         "web/desk3d/public/audio/"+name,"P0",type="电话人声",state="待审听",seconds=seconds,
                         file=name,listen=name,dest=dest.relative_to(HOME).as_posix(),related=key,
                         detail="英文试配",check=direction,template=""))
    for number,language in enumerate(("法语","中文","英文"),6):
        item(f"话{number:02}","06 画室","画家 · "+language,"试音","","配音","试音","忧郁").update(state="待写",source="待作者提供")

    # Show the text the player sees, with one source for shared responses.
    errors=script["errors"]
    for key,scene,title,trigger,body in [
        ("导02","三间房","手里还有物品","拿着照片，又想拿杯子",script["putBackFirst"]),
        ("导03","三间房","物品还没放好","上一件物品还在放回去，就要拿下一件",script["putBackFirst"]),
        ("电03","01 电脑桌","返回调查员房间","在研究员房间拨 {{roomPhone}}，回到调查员的电脑桌",script["returnCall"]),
        ("画04","02 档案柜","从画室回来","在画室看画时选 y 或 yes，回到档案室再看到那幅画",script["returnPainting"]),
        ("错17","01 / 02","没有钥匙或抽屉上锁","没有钥匙就用 run key，或用 mv 往锁着的抽屉里放东西",errors["lockedDirectory"]),
        ("系05","三间房","设备不存在","输入 run abc，但房间里没有叫 abc 的设备",errors["missingDevice"]),
        ("系26","三间房","要放去的地方不存在","mv card.txt abc · 找到了名片，但没有叫 abc 的文件夹",errors["missingTarget"]),
        ("系08","01 / 06","没有便签","在调查员房间或画室正确输入 echo 123 > note",script["noNote"]),
        ("错15","01 / 02","地址不匹配","输入的物理地址不对",script["wrongAddress"]),
    ]:
        item(key,scene,title,trigger,body,kind="系统回显")
    for key,cmd,title,trigger in [
        ("系07","echo","便签命令写错","输入 echo 时写错格式，例如 echo 123"),
        ("终05","del","单独输入 del","只输入 del"),
        ("终03","del","输入 del all","输入 del all，不提示地址"),
    ]:
        item(key,"三间房",title,trigger,errors["unknown"].replace("<command>",cmd),kind="命令反馈")
    sudo="web/src/tok/sudo.ts"
    item("物07","三间房","sudo","输入 sudo",re.search(r"sudoReply\s*=\s*'([^']+)'",read(ROOT/sudo)).group(1)).update(source=sudo)
    item("导06","三间房","等待操作结束","动画还没播完，暂时不能打字时，输入框显示这行","<< WAIT >>").update(
        source="web/desk3d/terminal-screen.ts",tier="P1")
    byid["错14"].update(scene="04 工作台",scenes=["04"],title="图纸不存在",trigger="拓图板找不到图纸",
                       check="普通文件和移动命令的提示见系19、系20、系26。")
    byid["终02"].update(trigger="玩家从哪里知道要输入 sudo del all？",check="如果要在某篇文字里提到这条指令，记下放在哪一篇。")
    byid["引04"].update(title="档案室 · ls",trigger="走进档案室，还没拉开抽屉时输入 ls")
    byid["导01"].update(trigger="输入 help，最后一行告诉玩家怎么翻页",state="沿用现稿",
                        check="先保留现有帮助。后续由作者改为过关指引。")
    byid["终04"].update(trigger="地址匹配后白屏")
    config=read(WEB/"puzzleConfig.ts")
    portfolio=re.findall(r"'([^']+)'",re.search(r"portfolio:\s*\[([^\]]*)\]",config).group(1))
    for number,name in enumerate([*portfolio,values()["dreamPaintingFile"]],6):
        item(f"画{number:02}","02 / 06","画作描述 · "+name,"cat "+name,"","文本","画作描述").update(
            state="待写",source="待作者提供",check="只留描述位置，画作随玩家操作移动。")
    return script["bookListings"]

def lab_rows(rows, files, destinations):
    byid={r["id"]:r for r in rows}
    sources={name:json.loads(read(WEB/(name+"-script.json"))) for name in ("lab","room","radio","controller","studio")}
    desk,bench,shelf="03 无线电台","04 工作台","05 图书墙"
    def item(key,scene,title,trigger,field,check="",script="lab",category="操作系统"):
        if field.endswith(".txt"):
            src="docs/example/Lab/"+field
            text=paper(read(ROOT/src))
        elif script:
            src="web/desk3d/"+script+"-script.json"
            text=sources[script][field]
        else:
            src="web/desk3d/scene-command-bus.ts"
            text=field
        row=make(key,"copy",category,scene,title,trigger,text,src,"P0",type="交互反馈",
                 detail=trigger,state="沿用现稿",check=check)
        if key in byid:
            byid[key].update(row)
        else:
            byid[key]=row
            rows.append(row)
        return byid[key]
    def only(key,scene,**fields):
        byid[key].update(scene=scene,scenes=re.findall(r"0[1-6]",scene),**fields)
    for k,scene,title,trigger,prop in (
        ("物13","03 / 04","电脑","run computer","computer"),
        ("物14",desk,"键盘","run keyboard","keyboard"),
        ("电05",desk,"外拨电话","run phone","phone"),
        ("柜10","03 / 04 / 05","移动成功","mv xx yy · board 和 drafting-board 指向同一处","move"),
        ("导11",shelf,"翻开本子","进入本子或文件夹","book"),
        ("导12","03 / 04 / 05","合上文件","阅读文件后按 q","closeFile"),
        ("导13","03 / 04 / 05","放回物品","查看物品后按 q","putBack"),
    ):
        item(k,scene,title,trigger,prop,script="room")
    item("引05",desk,"无线电台 · ls","ls","_ls.txt",category="场景说明")
    item("贴03","03 / 04","写便签","echo <数字> > note","note","保留前导 0。不能清空、读取或移动。")
    item("照03",desk,"上方拍立得","cat photo3.png","photo3.txt",category="文本")
    item("照04",desk,"下方拍立得","cat photo4.png","photo4.txt",category="文本")
    for k,title,cmd,field in (
        ("播01","打开电台","run radio","prompt"),("播02","切换频道","输入有效频道，转动旋钮 1 秒","switching"),
        ("播06","播放电台","直到下一条指令。空白频道持续播放沙沙声","playing"),("错06","频道格式错误","输错后重新调频","invalid"),
    ):
        item(k,"03 / 06",title,cmd,field,script="radio")
    item("播03",desk,"按下播音键","run mic","micChannel","显示正在使用的一个频道，没调过时是 fm106.1。")
    item("播07",desk,"等玩家说话","按下播音键 1 秒后，追加一行","micPrompt")
    item("播04","03 / 06","研究员播音","按回车后说出玩家输入的整句","<玩家输入的内容>",
         "研究员先说完。进入画室后，收音机再播一遍。",script=None,category="配音")
    item("播05","03 / 06","画室收音机重播","先重播研究员说的话，再听画家回答","<玩家输入的内容>",
         "回应后终端留空，等下一条指令。",script=None,category="配音")
    item("错07",desk,"画家没听到这条广播","频道不对时播音","offChannel")
    item("错05","三间房","不能移动的物品","用 mv 移动固定物品","immovable",script="room")
    item("系15","03 / 04 / 05","看不到播放器时播放 DVD","在看不到 DVD 的位置输入 run dvd","wrongView").update(state="待核定")
    item("导09",bench,"移到工作台","cd workbench","toWorkbench")
    item("引08",bench,"工作台 · ls","ls","workbench/_ls.txt",category="场景说明")
    for k,title,cmd,field in (
        ("媒07","查看 DVD","cd dvd 或 ls dvd · 取出后用默认盘","dvdLoaded"),
        ("媒08","放入 DVD","mv xxx.MP4 dvd","dvdInsert"),
        ("系11","放错文件","把非视频放进 DVD","dvdFormat"),
        ("媒10","读取光盘","run dvd · 显示 2 秒","dvdReading"),
        ("媒11","读完光盘","显示 1 秒后消失，开始播放","dvdReady"),
        ("媒09","放上唱片","mv xxx.MP3 player","playerInsert"),
        ("系10","放错文件","把非音频放到唱机上","playerFormat"),
        ("媒12","查看唱机","cd player 或 ls player · 取出后用默认唱片","playerLoaded"),
        ("媒05","启动唱机","run player","playerStart"),("媒06","停止唱机","再次 run player","playerStop"),
        ("媒13","唱片架","cd cd-rack 或 ls cd-rack","workbench/cd-rack/_ls.txt"),
        ("图02","查看拓图板","cd drafting-board 或 ls drafting-board","workbench/drafting-board/_ls.txt"),
        ("图01","选择图纸","run board","boardPrompt"),
        ("图03","放上图纸","输入拓图板目录下的文件名","boardPlaced"),
        ("错14","输入错误","图纸名或格式错误","boardInvalid"),("错13","没有选择","未输入文件名直接回车","boardEmpty"),
    ):
        item(k,bench,title,cmd,field)
    for k in ("媒08","媒09"):
        byid[k].update(check="放第二张时直接替换，上一张回到架上。")
    byid["图01"].update(check="按 q 退出选择，回到拓图板目录。")
    for k,title,cmd,field in (
        ("媒01","唱片功放","run controller","prompt"),("媒02","播放","play","play"),
        ("媒03","停止","stop","stop"),("媒04","倒放","reverse","reverse"),
    ):
        item(k,bench,title,cmd,field,script="controller")
    byid["媒01"].update(check="输入其他内容直接退出，不追加提示。")
    for k,title,cmd,field in (
        ("架01","来到图书墙","cd bookshelf","toShelf"),("引06","查看图书墙","ls","bookshelf/_ls.txt"),
        ("架02","拿起终端","mount computer","mount"),("架03","放回终端","umount computer","unmount"),
        ("架04","进入书格","cd x01-y01 · 跟随实际坐标","toBay"),("架05","普通书格","ls x01-y01 等","bay"),
        ("架06","有档案柜的书格","ls x02-y02","bookshelf/x02-y02/_ls.txt"),
        ("盒01","打开文件盒","cd box","openBox"),("盒02","查看文件盒","ls box","bookshelf/x02-y02/box/_ls.txt"),
        ("柜01","拉开空档案柜","cd cb2-2","openDrawer"),("柜09","查看抽屉","ls cb2-2","bookshelf/x02-y02/cb2-2/_ls.txt"),
    ):
        item(k,shelf,title,cmd,field)
    item("错04",shelf,"挂载或卸下时找不到设备","mount / umount / unmount · 首词随命令变化",
         "mount: No such device",script=None)
    item("导10",desk,"回到桌前","cd / 或用 cd .. 退回 Lab 根目录","toDesk")
    item("物16",shelf,"拿起整个文件盒或一叠档案","cat box 或 cat papers","heldArchive",
         "拿在手上查看时的提示。打开文件盒见盒01，放回物品见导13。")
    for k,title,cmd,field in (
        ("盒03","钥匙已经送走，再打开文件盒","cd box","openBoxNoKey"),
        ("盒04","钥匙已经送走，再查看文件盒","ls box","boxNoKey"),
        ("柜11","收到物品后拉开档案柜","cd cb2-2","openDrawerWithFiles"),
        ("柜12","送走物品后再拉开档案柜","cd cb2-2","openDrawerSent"),
        ("物15","单独拿起钥匙查看","cat key.obj","inspectKey"),
    ):
        item(k,shelf,title,cmd,field)
    for k in ("柜01","柜11","柜12"):
        only(k,"02 / 05",check="互通柜两端共用。xxx 随实际传送的文件名变化。" if k!="柜01" else "互通柜两端共用。")
    item("物17","01 / 02","从另一边送来的钥匙","cat key.obj","inspectKey",script="room")
    item("话09",desk,"研究员回拨","拨打 {{roomPhone}} · 切换前","researcherReturn",category="配音")
    item("话10","01 电脑桌","回拨后屏幕第一行","切回 Room，下一行接电03","receivedCall","研究员只在切换前说一次。")
    item("话11","01 电脑桌","调查员回答","收到研究员的话后","investigatorReturn",category="配音")
    studio="06 画室"
    for k,title,cmd,field in (
        ("物11","电脑","run computer","computer"),("物10","键盘","run keyboard","keyboard"),
        ("导08","放回物品","q / quit / Esc","putBack"),("柜08","移动文件","mv xx yy","move"),
    ):
        item(k,studio,title,cmd,field,script="room")
    item("引07",studio,"画室 · ls","ls",paper(read(ROOT/"docs/example/Studio/_ls.txt")),
         "下一行晚 0.5 秒出现。",script=None,category="场景说明").update(source="docs/example/Studio/_ls.txt")
    for k,title,cmd,field in (
        ("画12","看向画架","cd easel / ls easel","easel"),("画02","准备作画","run easel","prepare"),
        ("错09","日记文件名不对","输入为空或找不到日记","noIdea"),("画10","开始作画","选择已有的日记","painting"),
        ("画11","完成作画","5 秒后恢复输入","finished"),("画03","触碰画作","cat easel","touch"),
        ("错11","留在画室","观察画作的 5 秒内按 q / quit / Esc","stay"),
        ("画13","拿起日记本","cd diary","openDiary"),("画14","看日记本","ls diary","diary"),
        ("画15","读日记","cat 日记文件名 · xxx 是日期","page"),("画16","换一天","cat 另一篇日记","nextPage"),
        ("画17","合上日记本","cd .. / cd /","closeDiary"),("画18","拿起画册","cd sketchbook","openFolio"),
        ("画19","看画册","ls sketchbook","folio"),("画20","看画","cat 画作文件名","picture"),
        ("画21","换一张画","cat 另一张画","nextPicture"),("画22","合上画册","cd .. / cd /","closeFolio"),
        ("画05","把画收进画册","mv xxx sketchbook","filePicture"),
    ):
        item(k,studio,title,cmd,field,script="studio")
    item("话08",studio,"画家低声重复","频道正确，听到指定句子","echo",script="studio",category="配音")
    item("话12",studio,"画家听到其他内容","频道正确，听到其他句子","puzzled",script="studio",category="配音")
    for key,sound,file,role in (("话09","声17","researcher-return.wav","研究员"),
                                ("话08","声20","painter-echo.wav","画家低声重复"),
                                ("话12","声21","painter-puzzled.wav","画家回应"),
                                ("话11","声18","investigator-return.wav","调查员")):
        row=byid[key]
        ref=HOME/"音视频/现版试听"/file
        dest=HOME/"音视频/交付/人声与电台"/file
        destinations[sound]=dest
        seconds=""
        if ref.is_file():
            files["listen/"+sound]=ref
            with wave.open(str(ref),"rb") as wav:
                seconds=f"{wav.getnframes()/wav.getframerate():.2f}"
            row["voice"]=[dict(label=role,file=file,seconds=seconds)]
        rows.append(make(sound,"media","人声与电台",row["scene"],role+" · "+file,row["trigger"],"",
                         "web/desk3d/public/audio/"+file,"P0",type="画室人声" if key in ("话08","话12") else "电话人声",state="待审听" if seconds else "待选材",
                         seconds=seconds,file=file,listen=file if seconds else "",dest=dest.relative_to(HOME).as_posix(),
                         related=key,detail="英文试配",check=row["body"],template=""))

LAB_DIRS={
    "Studio:/diary":"画14","Studio:/easel":"画12","Studio:/sketchbook":"画19",
    "Lab:/workbench/DVD":"媒07","Lab:/workbench/player":"媒12","Lab:/workbench/cd-rack":"媒13",
    "Lab:/workbench/drafting-board":"图02","Lab:/bookshelf/x02-y02":"架06",
    "Lab:/bookshelf/x02-y02/box":"盒02","Lab:/bookshelf/x02-y02/cb2-2":"柜09",
}

def numbered_pages(rows, examples):
    """Index numbered pages supplied after the original workbook, without creating files."""
    known={r["source"] for r in rows}
    added=[]
    for folder in rows:
        location=folder.get("directory","").rstrip("/")
        if not location or not (location=="Studio:/diary" or re.fullmatch(r"Lab:/bookshelf/x\d{2}-y\d{2}",location)
                                or re.search(r"^\d+\.txt\b",folder["listing"],re.M)):
            continue
        directory=inside(examples/location.replace(":/","/"),examples)
        pages=[p for p in directory.glob("*.txt") if re.fullmatch(r"[0-9]+",p.stem)
               and p.is_file() and not p.is_symlink()]
        for p in sorted(pages,key=lambda f:int(f.stem)):
            rel=p.relative_to(examples.resolve()).as_posix()
            src="docs/example/"+rel
            if src in known:
                continue
            known.add(src)
            key="页/"+rel
            body=paper(read(p))
            added.append(make(key,"copy","文本",folder["scene"],"/".join(p.parts[-2:]),
                              "cat "+p.name,body,src,"P3",type="编号正文",
                              state="沿用现稿" if body else "待写",detail=location+"/"+p.name))
            folder.setdefault("pages",[]).append(key)
            listing=folder["listing"]
            folder["listing"]=("" if listing=="初始为空" else listing+"\n")+p.name+"  "+key
    rows.extend(added)

def shelf_catalog(rows):
    """Use the packaged manuscript even for the six old worksheet slots."""
    special=set(re.findall(r"bookshelf_delivery/(x\d\d-y\d\d/\d+\.txt)",read(ROOT/"docs/bookshelf_special_index.md")))
    for row in rows:
        match=re.fullmatch(r"docs/example/Lab/bookshelf/(x\d\d-y\d\d/(\d+)\.txt)",row["source"])
        if not match:
            continue
        book,number=match.groups()
        key=row["id"]
        if not key.startswith("页/"):
            row["body"]=paper(read(inside(ROOT/row["source"],ROOT/"docs/example")))
        if key.startswith("稿"):
            continue
        row.update(state="沿用现稿" if row["body"] else "待写",volume=int(number))
        if key=="终01":
            row.update(title="目标书格第 4 本 · noscience061225.txt",state="已定稿",
                       check="保留文件名 4.txt 和正文首行。删除指令的出处见「终02」。")
        else:
            title=row["body"].split("\n",1)[0][:64]
            row.update(title=book+" · "+title if title else book,
                       type="特藏" if book in special else "藏书",check="")

# Reading copies in the dated delivery supersede the launch workbook.
# Keep old writing IDs so bookmarks and authored drafts still resolve.
CABINET_IDS = {
    "cb1-1/readme.txt": ("引09","档案室索引"),
    "cb1-2/note060808.txt": ("引02","钥匙去向 · 060808"),
    "cb3-2/diary/061223.txt": ("引03","画家日记残页 · 061223"),
    "cb3-2/diary/061231.txt": ("线04","画家日记残页 · 061231"),
    "cb4-2/20c_broadcast.txt": ("线05","广播频道档案"),
    "cb3-1/conclusion061228.txt": ("终02","删除指令与权限机 · 061228"),
    **{"cb2-5/"+n+".txt":("稿"+n,None) for n in ("02","03","05","08")},
}
CABINET_FOCUS = {"cb3-1/conclusion061225.txt", "cb3-3/case_adv_04_kernel.txt",
                 "cb4-4/event_unk_04_permission.txt","cb1-2/note060914.txt",
                 "cb4-1/conclusion050220.txt", "cb4-1/conclusion040807.txt",
                 "cb4-1/conclusion060920.txt","cb3-2/diary/061225.txt"}
def archive_catalog(rows, examples):
    bykey={r["id"]:r for r in rows}
    root=inside(examples/"Room/fileroom",examples)
    for folder in list(rows):
        location=folder.get("directory","").rstrip("/")
        if not re.fullmatch(r"Room:/fileroom/cb[1-4]-[1-5](?:/diary)?",location):
            continue
        directory=inside(examples/location.replace(":/","/"),root)
        if location.endswith("/cb2-2"):
            bykey["线01"].update(source="docs/example/Room/fileroom/cb2-2/card.txt",
                body=paper(read(directory/"card.txt")))
            folder.update(listing="card.txt  线01",pages=["线01"])
            continue
        lines=[]
        pages=[]
        for name in ("diary","sketchbook"):
            if (directory/name).is_dir():
                lines.append(name+"/")
        if (directory/"lock.obj").is_file():
            lines.append("lock.obj")
        for path in sorted(directory.glob("*.txt"),key=lambda p:p.name):
            if path.name.startswith(("_",".")) or path.name.endswith(("说明.txt",".meta.txt")) or path.is_symlink():
                continue
            item=path.relative_to(root).as_posix()
            source="docs/example/Room/fileroom/"+item
            body=paper(read(inside(path,root)))
            key,title=CABINET_IDS.get(item,("档/"+item,""))
            focus=item in CABINET_FOCUS or key in ("线04","引03","终02","引02","线05","引09")
            typ="日记残页" if "/diary/" in item else "手稿" if key.startswith("稿") else "档案"
            short=body.split("\n",1)[0].strip("[]")[:26]
            if title is None:
                title=bykey[key]["title"]
            if not title:
                title=item+" · "+short
            placement=location+"/"+path.name
            entry=make(key,"copy","引导" if key=="终02" else "文本","02 档案柜",title,
                       "cat "+path.name,body,source,"P0" if focus else "P2" if typ=="手稿" else "P1",
                       type=typ,state="沿用现稿" if body else "待写",detail=placement,
                       check="",place=placement if key=="终02" else "")
            if key in bykey:
                bykey[key].update(entry)
            else:
                rows.append(entry)
            pages.append(key)
            lines.append(path.name+("  "+key if not key.startswith("档/") else ""))
        folder.update(listing="\n".join(lines),pages=pages)
    for key in ("引10","线03"):
        row=bykey[key]
        row.update(body=paper(read(inside(ROOT/row["source"],examples))),state="沿用现稿",
                   trigger="cat "+Path(row["source"]).name,check="对照 cb1-2/note060808.txt 和 cb2-2。")
    bykey["引10"].update(title="实验记录 · lab_log_01",tier="P0")
    # Voice direction only. Neither audition changes the spoken line in play.
    echo=json.loads(read(WEB/"voice-subtitles.json"))["painter-echo"][0]["text"]
    for key,text in [("话06","Dessine ton rêve."),("话07",echo)]:
        bykey[key].update(body=text,source="话08 · "+bykey["话08"]["body"],state="待审听",
                          check="同一句画家回声的试音译文，游戏保持英文。",detail="画家低声重复 · 试音")

# Defaults from the older spreadsheet can lag the shipped script. Keep this
# list explicit so new rows and the author's saved decisions stay independent.
REUSED_1228 = frozenset((
    "线02 线06 错16 稿07 稿10 系14 系15 系16 系17 系18 "
    "字话01 字话02 字话03 字话04 字话05 字话09 字话11 字播04 字播05 字话08 字话12 "
    "猫01 猫02 猫03 猫04 猫05 猫06 猫07 界01 界02 界03 界04 界05 界06 界07 页01 页02 页03"
).split())

def sync_reviewed_copy(rows):
    sources={}
    for r in rows:
        if r["id"] not in REUSED_1228 or r["state"]!="待核定":
            continue
        if r["id"]=="界01":
            r["source"]="web/desk3d/sound-mix.ts"
        path=inside(ROOT/r["source"],ROOT)
        if not path.is_file():
            continue
        if path not in sources:
            sources[path]=read(path)
        lines=r["body"].replace("${编号}","${number(requested)}").splitlines()
        if lines and all(line in sources[path] for line in lines):
            r["state"]="沿用现稿"

def build():
    table = sheets(HOME/"00_文案总表.xlsx")
    rows=[]
    sources=[]
    files={}
    destinations={}
    params=values()
    works=json.loads(read(WEB/"studio-works.json"))
    dates=works[params["dreamPaintingFile"]]["dates"]
    diary_ids={"引11":dates[0],"画01":dates[-1]}
    opening_rows(rows,files,destinations)
    for r in table[1]:
        key,src=r["B"],r["L"]
        if key in TUTORIAL or key in {"导04","系09","系12","系13","错08","错10","贴01","贴02","引12","稿06","稿09"}:
            continue
        scene,trigger,*rest=r["E"].splitlines()
        detail="\n".join(rest)
        title=TITLES.get(key,trigger)
        base,check=r["F"],r["J"]
        initial=r["I"]
        if key.startswith("盘"):
            title=r["D"]+" · "+base
            check="此处填写显示名。分段、配音和交付文件在关联的音视频条目里。"
        if key.startswith("书"):
            title="/".join(src.split("/")[-2:])
        if r["D"]=="位置说明":
            title=scene[3:]+" · 目录说明"
        if src.startswith("docs/example/") and src.endswith(".txt"):
            local=inside(HOME/"正文"/src[13:],HOME/"正文")
            if local.is_file():
                base=read(local).rstrip("\n")
            elif (ROOT/src).is_file():
                base=paper(read(inside(ROOT/src,ROOT/"docs/example")))
        if key=="电02":
            base=base.replace(params["roomPhone"],"{{roomPhone}}")
        if key=="播03":
            check="当前话筒只接收直接输入的播音内容。"
            base="请输入播音内容。"
        if key=="线06":
            trigger="查看播报文件"
            check="可阅读，话筒需手动输入。保留 {{targetMicPhrase}}。"
        if key=="播04":
            check="正文是整句口播。可在下方分别记录发出、接收两段的切分。"
        if r["G"] and not r.get("G-link"):
            base=r["G"]
        item=make(key,"copy",r["M"],scene,title,trigger,base,src,r["C"],type=r["D"],detail=detail,
                  state=r["H"],check=check,note=initial)
        if key in diary_ids:
            date=diary_ids[key]
            source=f"docs/example/Studio/diary/{date}.txt"
            item.update(title="画室日记 · "+date,source=source,trigger="cat "+date+".txt",
                        body=paper(read(inside(ROOT/source,ROOT/"docs/example"))),state="沿用现稿",
                        detail="Studio:/diary/"+date+".txt",check=params["dreamPaintingFile"])
        if key in ("照01","照02"):
            item["detail"]=detail.replace(".txt",".png")
        if key=="照01":
            item.update(state="沿用现稿",tier="P0",check="查看合照后显示。")
        rows.append(item)

    for key,scene,title,body,filename,tier in EXTRA:
        where=scene+" "+SCENES[scene] if scene in SCENES else scene
        rows.append(make(key,"copy","操作系统",where,title,title,body,"web/desk3d/"+filename,
                         tier,type="游戏界面" if key.startswith("页") else "系统回显",state="待核定"))
    book_listings=room_rows(rows,files,destinations)
    lab_rows(rows,files,destinations)
    for row in rows:
        if row["id"] in ("画06","画07","画08","画09"):
            filename=row["trigger"].split()[-1]
            row.update(body=works[filename]["caption"],source="web/desk3d/studio-works.json",
                       state="沿用现稿",check="作画日期 "+" / ".join(works[filename]["dates"]))
    spoken={r["id"]:r for r in rows}
    cues=json.loads(read(WEB/"voice-subtitles.json"))
    captions=[]
    for track,key in CAPTIONS.items():
        row=spoken[key]
        ident="字"+key
        captions.append(ident)
        rows.append(make(ident,"copy","配音",row["scene"],row["title"]+" · 中文字幕",row["trigger"],
                         "\n".join(cue["text"] for cue in cues[track]),"web/desk3d/voice-subtitles.json","P0",
                         type="中文字幕",state="待核定",related=key,detail=track+".wav",
                         check="按行出现，起点为 "+" / ".join(str(cue["ms"])+" ms" for cue in cues[track])))
    rows.sort(key=lambda item:item["tier"])
    byid={r["id"]:r for r in rows}
    for v in table[3]:
        if v["B"] in TUTORIAL:
            continue
        label={"send.wav":"03 研究员播音","receive.wav":"06 画室重播"}.get(v["H"],v["C"])
        seconds=v["I"]
        if v["H"] in ("send.wav","receive.wav"):
            with wave.open(str(HOME/"音视频/现版试听"/v["H"]),"rb") as wav:
                seconds=f"{wav.getnframes()/wav.getframerate():.2f}"
        byid[v["B"]].setdefault("voice",[]).append(dict(label=label,file=v["H"],seconds=seconds))
    # Link each existing _ls text to its original copy row instead of creating duplicates.
    directories=[]
    book_copy=byid["柜06"]["source"]
    for r in table[4]:
        key=LAB_DIRS.get(r["C"].rstrip("/"),r["D"]) if not r["G"] else r["D"]
        if key=="自动生成":
            key="目录/"+r["C"]
            item=make(key,"dir","场景说明",r["B"],r["C"],"ls",r["G"] or r["E"],r["H"],"",
                      type="目录说明",state="写作中" if r["G"] else "自动生成",detail="目录说明可单独改写")
            if re.fullmatch(r"Room:/fileroom/cb[1-4]-[1-5]/?",r["C"]) and not r["G"]:
                shared=byid["柜07"]
                item.update(body=shared["body"],source=shared["source"],state=shared["state"],detail="抽屉共用，见柜07。")
            if re.fullmatch(r"Lab:/bookshelf/x\d{2}-y\d{2}/?",r["C"]) and not r["G"]:
                shared=byid["架05"]
                item.update(body=shared["body"],source=shared["source"],detail="普通书格共用，见架05。")
            book=re.fullmatch(r"(?:Room:/fileroom|Lab:/bookshelf)/(?:.+/)?(diary|sketchbook|folder\d*)/?",r["C"],re.I)
            if book and not r["G"]:
                kind=book[1].lower().rstrip("0123456789")
                item.update(body=book_listings[kind],source=book_copy,state="沿用现稿",
                            trigger="ls 或 ls "+book[1],detail="查看本子里的内容。翻开时的文案见柜06。")
            rows.append(item)
        else:
            item=byid[key]
        item.update(directory=r["C"],listing=r["F"])
        if key=="画14":
            item["listing"]="初始为空"
        if "street.png" in item["listing"]:
            item["listing"]=item["listing"].replace("street.png","road.png")
        if key=="引06":
            item["listing"]="58 项，含 computer、note67.txt 与 56 个书格，逐项见下方"
        if key=="引05":
            item["listing"]="\n".join(sorted(set(item["listing"].splitlines()+["photo3.png","photo4.png"])))
        if key=="引01":
            item["listing"]=re.sub(r"(photo[12])\.txt",r"\1.png",item["listing"])
        directories.append(key)
    archive_catalog(rows,ROOT/"docs/example")
    numbered_pages(rows,ROOT/"docs/example")
    shelf_catalog(rows)
    # Only dates currently playable count. The original sheet and the five
    # files in _旧稿 remain available for archival comparison.
    diary=byid["画14"]
    entries=sorted((r["source"].rsplit("/",1)[-1],r["id"]) for r in rows
                   if re.fullmatch(r"docs/example/Studio/diary/\d{6}\.txt",r["source"]))
    diary["listing"]="\n".join(f"{file}  {key}" for file,key in entries)
    diary["pages"]=[key for _,key in entries]
    for r in table[5]:
        path=inside(ROOT/r["I"],ROOT/"docs/world_texts")
        raw=read(path) if path.is_file() else ""
        sources.append(dict(id=r["B"],origin=r["C"],group=r["D"],title=r["E"],match=r["G"],path=r["I"],
                            body=re.split(r"^---\s*$",raw,flags=re.M)[0].strip()))
    for r in table[7]:
        file=r["F"]
        ident=r["B"]
        if ident=="声01":
            continue
        key="音"+ident if ident.startswith("盘") else ident
        scene,trigger=r["E"].split("\n",1)
        template=inside(HOME/"音视频/分段稿"/(ident+"_"+Path(file).stem+".txt"),HOME/"音视频/分段稿")
        if template.exists():
            body=read(template).strip()
        else:
            body=""
        ref=inside(HOME/"音视频/现版试听"/file,HOME/"音视频/现版试听")
        if not ref.is_file() and file.endswith(".mp3"):
            ref=HOME/"音视频/现版试听/record.mp3"
        if ref.is_file():
            files["listen/"+key]=ref
        dest=inside(HOME/"音视频/交付"/r["K"]/file,HOME/"音视频/交付")
        destinations[key]=dest
        item=make(key,"media",r["K"],scene,r["D"]+" · "+file,trigger,body,r["Q"],r["C"],
            type=r["D"],state=r["I"],note=r["J"],license=r["M"],duration=r["L"],seconds=r["N"],
            check=r["R"],detail=r["O"],file=file,listen=ref.name if ref.is_file() else "",
            dest=dest.relative_to(HOME).as_posix(),related=r["P"],template=template.name if template.exists() else "")
        if key=="声12":
            item["scenes"]=list(SCENES)
        if key in ("声03","声04"):
            title="研究员播音" if key=="声03" else "画室收音机重播"
            with wave.open(str(ref),"rb") as wav:
                seconds=f"{wav.getnframes()/wav.getframerate():.2f}"
            item.update(title=title+" · "+file,trigger=title,seconds=seconds,detail="完整播音试音",check="核对整句话与收音机效果。")
        rows.append(item)
    for r in table[8]:
        key=r["B"]
        file=key+"_"+r["E"]+".wav"
        path=inside(HOME/"音视频/现版试听/单条音效"/file,HOME/"音视频/现版试听/单条音效")
        if path.is_file():
            files["listen/"+key]=path
        rows.append(make(key,"fx",r["C"],"通用",r["D"],r["E"],r["I"],"foley.wav","",type="音效片段",
                         state="待审听",listen=file,seconds=r["H"],detail="起点 "+r["G"]+" s"))
    sync_reviewed_copy(rows)
    flow=workshop.supplement(rows,files,destinations,captions,make,SCENES,WEB,HOME,read)
    byid={r["id"]:r for r in rows}
    assert len(byid)==len(rows)
    for r in rows:
        key=r["id"]
        links=list(r.pop('paired',[]))
        for group in LINKS:
            if key in group.split():
                links+=group.split()
        if key in captions:
            links.append(r["related"])
        if "字"+key in captions:
            links.append("字"+key)
        if key.startswith("盘"):
            links.append("音"+key)
        if key.startswith("音盘"):
            links+=[key[1:]]+(["媒07","媒08","媒10"] if r["file"].endswith(".mp4") else ["媒01","媒05","媒09","声05"])
        if r["kind"]=="fx":
            links.append("声12")
        if r.get("directory"):
            links+=re.findall(r"[\u4e00-\u9fff]\d{2}",r["listing"])
            links+=r.get("pages",[])
        r["links"]=[v for v in dict.fromkeys(links) if v in byid and v!=key]
    for scene,number in SETS.items():
        for size in ("main","thumb"):
            files["scene/"+scene+"/"+size]=WEB/"public/sets"/number/(size+".webp")
    pins={sid:[(name,x,y," ".join(workshop.active(keys.split()))) for name,x,y,keys in group]
          for sid,group in PINS.items()}
    return dict(items=rows,sources=sources,pins=pins,scenes=SCENES,params=params,
                directories=directories,tutorial=TUTORIAL,workshop=flow,room=workshop.active(ROOM),lab=workshop.active(LAB),studio=workshop.active(STUDIO),captions=captions,states=STATES,done=DONE),files,destinations
