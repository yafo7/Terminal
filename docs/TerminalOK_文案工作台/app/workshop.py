"""1228 script in playback order. The game owns all text and media paths."""
import json

# Existing identifiers preserve the author's independent drafts. New lines
# have stable keys, unaffected by inserting a line earlier in the call.
EXISTING = {
    "opening1":("话01","声01"), "opening2":("话02","声13"), "opening3":("话03","声14"),
    "hello":("话04","声15"), "whereKey":("话05","声16"), "done":("话09","声17"),
    "hurry":("话11","声18"), "echo":("话08","声20"), "puzzled":("话12","声21")
}
ROLES = {"f":"fyy", "i":"调查员", "r":"研究员", "p":"画家"}
GROUPS = [
    ("01", "开场来电，前三次按顺序，之后随机", "opening1 opening2 opening3"),
    ("01", "开场电话挂断后，help 复听最近一次 fyy 的话", "@导01 @引01"),
    ("02", "进入档案室", "@途01 drawer @引04"),
    ("02", "第一次拉开 cb2-2", "foundCard takeCard"),
    ("01", "带名片回到电脑桌", "placeCard @线01"),
    ("01", "拨通研究员电话，切到 Lab 之前", "hello otherSide seven askKey agree"),
    ("03", "第一次抵达无线电台", "whereKey @引05"),
    ("05", "进入图书墙和 x02-y02", "@引06 @架06"),
    ("05", "打开装有钥匙的 box", "inBox"),
    ("05", "把钥匙传到 cb2-2", "keySent"),
    ("03", "回拨调查员，切回 Room 之前", "done thanks"),
    ("01", "回到调查员房间", "hurry"),
    ("02", "在 cb2-2 找到钥匙", "useKey"),
    ("02", "未读到 061231 就合上日记", "keepReading"),
    ("02", "读完 061231 后合上日记", "memoir"),
    ("01", "接听日记之后的来电", "folio broadcast"),
    ("02", "还没看遍画册里的三张画就要退出", "keepAlbum"),
    ("02", "三幅画都查看后，再等 3 秒", "missing readAgain"),
    ("02", "重读时未看完两篇就要退出", "keepJournal"),
    ("02", "逆序先读 061231，3 秒后", "radioFirst"),
    ("02", "重读 061223，逆序时跳过 delivery，接 callBack", "fm delivery"),
    ("02", "正序重读 061231，逆序时只在 061223 后播放 callBack", "stranger callBack"),
    ("01", "电话请求研究员帮忙播音", "askRadio haveRadio request whatFor urgent"),
    ("03", "切到研究员", "tune"),
    ("03", "调到正确频道", "microphone"),
    ("03", "发出广播前", "ahem @字播04"),
    ("06", "收音机收到广播", "@字播05"),
    ("06", "广播内容与约定相符", "echo"),
    ("06", "同一频道的其他内容", "puzzled"),
    ("06", "画家回应之后", "dream @引07"),
    ("06", "没读到 061225 或 061231 就要合上日记", "diary"),
    ("06", "读到对应日期后合上日记", "paint"),
    ("06", "落笔完成", "finished"),
    ("02", "画作穿越后，按键让画右移，移完 3 秒后", "marks @画题01"),
    ("02", "把画放进 cb2-2", "tell"),
    ("01", "调查员致电传画", "sent okay"),
    ("03", "研究员接手", "fetch"),
    ("05", "拉开存有画作的 cb2-2", "lift"),
    ("05", "拿起画作", "board"),
    ("04", "携画来到工作台", "@引08 placePaper"),
    ("04", "在工作台放下画作", "light"),
    ("04", "纪念画被照亮 5 秒后", "pattern"),
    ("04", "研究员观察条形码后接电话", "scan"),
    ("05", "阅读 x07-y03/4.txt 满 5 秒", "address really"),
    ("03", "告诉调查员物理地址，切回 Room 之前", "virtual knew paper"),
    ("01", "回到电脑桌后接听 fyy 的电话", "finish act"),
    ("01", "通关后再次打开游戏", "@猫08"),
]
# The original workbook and sound masters remain available for comparison.
RETIRED = set("系07 系08 话10 错12 错13".split())


def active(keys):
    return [key for key in keys if key not in RETIRED]


def supplement(rows, files, destinations, captions, make, scenes, web, home, read):
    source="web/desk3d/workshop-script.json"
    content=json.loads(read(web/"workshop-script.json"))
    lengths=json.loads(read(web/"workshop-tracks.json"))
    byid={r["id"]:r for r in rows}
    flow=[]
    captions.clear()

    def upsert(key, *args, **options):
        item=make(key,*args,**options)
        if key in byid:
            byid[key].clear()
            byid[key].update(item)
        else:
            byid[key]=item
            rows.append(item)

    room=json.loads(read(web/"room-script.json"))
    title=json.loads(read(web/"studio-works.json"))["hometown.png"]["title"]
    for key,label,trigger,text in [
        ("途01","同一房间转场","视角移动中，抵达后才显示目标目录",room["travelling"]),
        ("猫08","通关后的小猫房间","下次启动或按 Esc 返回欢迎语",room["catsWelcome"]),
    ]:
        upsert(key,"copy","操作系统","通用",label,trigger,text,"web/desk3d/room-script.json","P0",
               type="终端显示",detail=label,state="沿用现稿")
    upsert("画题01","copy","操作系统","02 04 05 06","纪念画题名","cat hometown.png 的描述出现 1 秒后",
           title,"web/desk3d/studio-works.json","P0",type="终端显示",detail="画名另起一行",state="沿用现稿")
    for name,label,seconds in [
        ("cats.mp3","小猫房间循环配乐",32),("cats-tap.wav","按键",.23),("cats-bat.wav","拨毛线球",.27),
        ("cats-hop.wav","扑跳落地",.36),("cats-kiss.wav","两只猫碰鼻子",.48),
    ]:
        ident="猫声-"+name.split(".")[0]
        files["listen/"+ident]=web/"public/audio"/name
        dest=home/"音视频/交付/小猫房间"/name
        destinations[ident]=dest
        upsert(ident,"media","小猫房间","01 电脑桌",label,"通关后 · "+label,"","web/desk3d/public/audio/"+name,
               "P2",type="配乐" if name.endswith(".mp3") else "音效",detail="小猫房间",state="待审听",seconds=f"{seconds:.2f}",
               file=name,listen=name,dest=dest.relative_to(home).as_posix(),related="猫08",paired=["猫08"],template="")
        byid["猫08"].setdefault("paired",[]).append(ident)
    byid["导01"].update(title="开场来电后",trigger="help · 复听最近一通 fyy 的话",body=content["intro"],
                      type="操作指引",source=source,state="沿用现稿",check="",detail="保留当前阅读和输入状态。")
    byid["贴03"].update(title="回拨便签",trigger="抵达研究员房间，显示在电脑上",body="{{roomPhone}}",
                      source="docs/example/Lab/note.txt",state="沿用现稿",detail="固定显示调查员号码",check="")
    byid["引01"]["listing"]="\n".join(s for s in byid["引01"]["listing"].splitlines() if "card.txt" not in s)
    byid["线01"].update(scene="02 / 01",scenes=["02","01"],title="抽屉里的名片",detail="Room:/fileroom/cb2-2/card.txt",
                      trigger="cb2-2 · mount card.txt，带回 Room 后 umount card.txt")
    byid["图01"].update(body=byid["图03"]["body"],title="打开背光",trigger="run board",
                      detail="照亮已经放好的图纸，重复 run board 关灯，离开时保留开关状态",check="",state="沿用现稿")
    byid["画03"].update(check="观察 5 秒后穿越。可按 q、quit 或 Esc 放回。")
    byid["终04"].update(title="旧版结尾留档",type="历史版本",trigger="1228 已停用",
                      detail="保留原稿",check="工作坊版在图像定格后渐暗，画面无字。")
    byid["电03"].update(trigger="调查员收到回拨",check="最后一通回拨单独显示物理地址。")
    for scene,trigger,names in GROUPS:
        where=scene+" "+scenes[scene]
        for ident in names.split():
            if ident.startswith("@"):
                flow.append(ident[1:])
                if ident.startswith("@字"):
                    captions.append(ident[1:])
                continue
            line=content["lines"].get(ident)
            if line:
                voice,track=EXISTING.get(ident,("声稿-"+ident,"录音-"+ident))
                key="字"+voice
                role=ROLES[line["role"]]
                lang="日语" if line["role"]=="f" else "英语"
                name=ident+".mp3"
                title=role+" · "+line["zh"][:16]
                seconds=f"{lengths[ident]/1000:.2f}"
                files["listen/"+track]=web/"public/audio/workshop"/name
                dest=home/"音视频/交付/人声与电台/1228"/name
                destinations[track]=dest
                clip=[dict(label=role,file=name,seconds=seconds)]
                upsert(voice,"copy","配音",where,title,trigger,line["speech"],source,"P0",
                       type=lang+"配音",detail=ident,state="沿用现稿",voice=clip,paired=[key,track])
                upsert(key,"copy","配音",where,title,trigger,line["zh"],source,"P0",type="中文字幕",
                       related=voice,detail=role+" · "+lang,state="沿用现稿",voice=clip,paired=[voice,track])
                upsert(track,"media","人声与电台",where,title,trigger,"","web/desk3d/public/audio/workshop/"+name,
                       "P0",type=lang+"配音",detail=ident,state="待审听",seconds=seconds,file=name,listen=name,
                       dest=dest.relative_to(home).as_posix(),related=voice,paired=[voice,key],template="")
                flow.append(key)
                captions.append(key)
            if ident in content["hints"]:
                hint="图03" if ident=="placePaper" else "提示-"+ident
                upsert(hint,"copy","引导",where,"操作提示",trigger,content["hints"][ident],source,
                       "P0",type="屏幕下方",detail=ident,state="沿用现稿",paired=[key] if line else [])
                if line:
                    byid[key]["paired"].append(hint)
                flow.append(hint)
    assert {k for _,_,ids in GROUPS for k in ids.split() if not k.startswith("@")}==set(content["lines"])|set(content["hints"])
    assert set(lengths)==set(content["lines"])
    rows[:]=[r for r in rows if r["id"] not in RETIRED]
    return flow
