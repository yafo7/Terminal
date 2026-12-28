"""Refresh the offline Room, Lab and Studio index. No manuscript writes."""
import json
import re
from urllib.parse import quote
from catalog import HOME, build



def refresh_archive(data, entries, address):
    def file_row(key):
        r=entries[key]
        text=r["body"]
        title=r["title"]
        data["lookup"][key]=dict(title=title,tier=r["tier"],
            url="http://127.0.0.1:5216/?section=all&view=list&id="+quote(key,safe=""))
        name=r["source"].rsplit("/",1)[-1]
        return dict(key=key,name=name,title=title,full=r["detail"],body=text,
                    size=len(text),need="正文尚空" if not text else "",empty=not text)

    labels={
        "cb1-1":"档案室索引与调查结论","cb1-2":"调查笔记与钥匙去向","cb1-3":"考古社与家庭证物",
        "cb1-4":"调查员的文件纪要","cb1-5":"调查员的原始资料",
        "cb2-1":"前代文明的结论","cb2-2":"调查员互通柜","cb2-3":"前代笔记与证物",
        "cb2-4":"前代文件纪要","cb2-5":"前代原始档案与四篇手稿",
        "cb3-1":"画家文明与删除指令","cb3-2":"上锁的日记与笔记","cb3-2/diary":"六篇画家日记残页",
        "cb3-3":"高级文明的证物","cb3-4":"高级文明的文件纪要","cb3-5":"高级文明的原始档案",
        "cb4-1":"画册与拓图板","cb4-2":"广播频段与笔记","cb4-3":"不明时代的证物",
        "cb4-4":"不明时代的文件纪要","cb4-5":"不明时代的原始档案"
    }
    tips={
        "cb1-1":"readme.txt 说明四列时代、五行资料类型。",
        "cb1-2":"note060808.txt 交代钥匙，note060914.txt 指向画册。",
        "cb1-3":"考古社证件按交付稿使用文字抄件。",
        "cb2-2":"只接收物品，不预放文字。对应 Lab:/bookshelf/x02-y02/cb2-2。",
        "cb2-5":"02、03、05、08 四篇原作从 cb2-1 迁到这里，正文未改。",
        "cb3-1":"061225 给出删除的理由，061228 解释 sudo 和权限机。",
        "cb3-2":"解锁后可以进入 diary。钥匙和锁沿用游戏内的状态。",
        "cb3-2/diary":"061223 提到 FM 97.5，061225 提到广播，061231 留下 draw ur dream。",
        "cb3-3":"case_adv_04_kernel.txt 记录完整命令和地址格式。",
        "cb4-1":"conclusion050220.txt 给出透光和手机扫码，sketchbook 内为画作。",
        "cb4-2":"20c_broadcast.txt 与残页中的频段相同。",
    }
    total=0
    for d in data["data"]:
        where=d["rel"]
        if d["chapter"]=="02" and where in labels:
            row=entries[d["id"]]
            pages=[file_row(k) for k in row["pages"]]
            contents=[p["name"] for p in pages]
            if where=="cb3-2":
                contents=["diary/","lock.obj"]+contents
            if where=="cb4-1":
                contents.insert(0,"sketchbook/")
            total+=len(pages)
            d.update(label=labels[where],files=pages,contents=contents,free=False,
                     empty=sum(p["empty"] for p in pages),tag=str(len(pages))+" 份" if pages else "互通柜",
                     summary=labels[where]+"，"+str(len(pages))+" 份正文。" if pages else "开局留空，用于在两个房间之间传递物品。",
                     state="已有" if pages else "互通柜",todo=tips.get(where,"点击文件名核对原文。"))
            if where=="cb3-2":
                d["summary"]+="另有 diary 下的 6 篇残页。"
            d.pop("due",None)
        elif d["chapter"]=="04" and where=="DVD":
            d.update(summary="正式影片待交付，未设置测试画面。")
        elif d["chapter"]=="05" and where in ("x02-y02/folder1","x02-y02/box"):
            d.update(files=[file_row(p["key"]) for p in d["files"]],state="已有",empty=0,free=False)
            if where.endswith("/folder1"):
                d.update(summary="播音原句和研究员的异常抽屉记录。",todo="lab_log_01.txt 说明那把旧钥匙被放进蓝色文件盒。",tag="2 份")
            else:
                d.update(summary="蓝色文件盒里有钥匙和互通柜笔记。",todo="对照 cb1-2/note060808.txt 和 lab_log_01.txt。")
            d.pop("due",None)
    if total!=122:
        raise ValueError(f"档案柜清单应有 122 篇，实际 {total}")
    data["extra"]=["画06","画07","画08","画09","话06","话07"]
    data["need"]={f["key"]:f["need"] for d in data["data"] for f in d["files"] if f["empty"]}
    data["add"]=[]
    updates={
        "弄懂 cb2-2 的两端":("note060808.txt 交代钥匙的来历，lab_log_01.txt 交代蓝盒和同号抽屉。",["引02","线03","引10","柜11","柜12"]),
        "寻找广播频道":("cb4-2 的 20c_broadcast.txt 和锁柜中的 061223.txt 都给出 FM 97.5。",["线05","引03"]),
        "选择播音内容":("061231.txt 与 draw_your_dream.txt 给出 draw ur dream。频道正确即可进入画室。",["线04","线06","话08","话12"]),
        "把画带到拓图板":("cb4-1 记录了检验方法。取出画，经 cb2-2 送回研究员，再放上工作台的拓图板。",["档/cb4-1/conclusion040807.txt","档/cb4-1/conclusion050220.txt","图01"]),
        "从纸背找到第 4 本":("conclusion050220.txt 提到手机扫码。07-03-4 对应第 7 列、第 3 层、第 4 本。",["档/cb4-1/conclusion050220.txt","图03","终01"]),
        "用地址结束这一局":("第 4 本给出 "+address+"。cb3-1 的两篇结论说明删除、权限机与 sudo。",["终01","终02","档/cb3-3/case_adv_04_kernel.txt","终04"])
    }
    for row in data["guide"]:
        if row[1] in updates:
            row[2],row[4]=updates[row[1]]
    for key in data["extra"]:
        data["lookup"][key]["title"]=entries[key]["title"]


def refresh():
    page = HOME / "场景与文件夹写作清单.html"
    html = page.read_text("utf-8-sig")
    region = re.search(r'<script type="application/json" id="inventory">(.*?)</script>',html,re.S)
    if not region:
        raise ValueError("没有找到工作台的离线目录")
    data = json.loads(region[1])
    catalogue, _, _ = build()
    entries={r["id"]:r for r in catalogue["items"]}
    # The main-route checklist shares dates and artwork filenames with the
    # authoring application. Old workbook slots must not reappear as blanks.
    for key in ("引11","引12","稿06","稿09"):
        data["need"].pop(key,None)
        data["lookup"].pop(key,None)
    data["add"]=[item for item in data["add"] if item[0]!="画01"]
    for key in ("画06","画07","画08","画09"):
        data["lookup"][key]["title"]=entries[key]["title"]
    diary=next(d for d in data["data"] if d["path"]=="Studio:/diary")
    dates=[]
    for key in reversed(entries["画14"]["pages"]):
        row=entries[key]
        name=row["source"].rsplit("/",1)[1]
        data["lookup"][key]=dict(title=row["title"],tier=row["tier"],
                                url="http://127.0.0.1:5216/?section=all&view=list&id="+quote(key,safe=""))
        dates.append(dict(key=key,name=name,title=row["title"],full=diary["path"]+"/"+name,
                          body=row["body"],size=len(row["body"]),need="",empty=False))
    diary.update(files=dates,contents=[f["name"] for f in dates],summary="13 篇日记均有正文，061223 与 061231 对应 hometown.png。",
                 todo="这两个日期分别记录梦境与作画。",empty=0,state="已有",tag="13 篇")
    next(c for c in data["chapters"] if c["id"]=="06")["intro"]="画室有 13 篇日记和 3 张初始藏画。家乡画作归档后，调查员可以查阅副本。"
    for d in data["data"]:
        for field in ("summary","todo"):
            d[field]=d[field].replace("dream.png","hometown.png").replace("street.png","road.png")
        d["contents"]=[name.replace("street.png","road.png") for name in d["contents"]]
        if d["path"]=="Studio:/easel":
            d["summary"]="用 061223 或 061231 两篇日记中的任一篇作画，可得到 hometown.png。"
        if d["path"]=="Studio:/sketchbook":
            d["todo"]="四幅画的说明均已接入，见「画06」至「画09」。"
    for step in data["guide"]:
        step[2]=step[2].replace("dream.png","hometown.png")
        if step[1]=="选日记作画":
            step[2:]=["画架询问日记文件名，061223 和 061231 都能画出 hometown.png。",
                      "从广播和梦境记录中，能否找到对应的作画日期？",["画02","引11","画01"]]
    books = {}
    for r in catalogue["items"]:
        part = re.fullmatch(r"docs/example/Lab/bookshelf/(x\d\d-y\d\d)/(\d+)\.txt",r["source"])
        if part:
            books.setdefault(part[1],{})[int(part[2])] = r
    if len(books) != 54 or sum(map(len,books.values())) != 1336:
        raise ValueError("编号书数量不符合已交付的书目，请核对图书墙")
    for d in data["data"]:
        if d["chapter"] != "05":
            continue
        bay = d["rel"]
        if bay == "/":
            d["todo"] = "54 格共 1,336 本。x04-y01 为电脑格，x02-y02 为档案格。"
        if bay not in books:
            continue
        visible = []
        for n,row in sorted(books[bay].items()):
            key = row["id"]
            name = str(n)+".txt"
            text = row["body"]
            if not text:
                raise ValueError("正文为空 "+row["source"])
            title = row["title"].removeprefix(bay+"/"+name+" · ")
            url = "http://127.0.0.1:5216/?section=all&view=list&id="+quote(key,safe="")
            data["lookup"][key] = dict(title=title,url=url,tier=row["tier"])
            data["need"].pop(key,None)
            visible.append(dict(key=key,name=name,full=d["path"]+"/"+name,title=title,body=text,empty=False,
                                volume=n,special=row["type"]=="特藏",need="",size=len(text)))
        special = sum(f["special"] for f in visible)
        d.pop("due",None)
        d.update(contents=[f["name"] for f in visible],files=visible,free=False,empty=0,
                 state="已有",tag=f"{len(visible)} 本",label="书格 "+bay,
                 summary=f"{len(visible)} 本，含 {special} 本特藏。" if special else f"{len(visible)} 本。",
                 todo="点篇名可展开全文。游戏中用 Ctrl+U 和 Ctrl+D 翻页。")
        if bay == "x07-y03":
            d["todo"] = "07-03-4 对应 4.txt。首行是 noscience061225.txt，起始物理地址为 "+catalogue["params"]["finalDeleteAddress"]+"。"
        if bay in ("x03-y02","x06-y03"):
            d["todo"] = "第 1 本保留作者原作《"+visible[0]["title"]+"》。"
    refresh_archive(data, entries, catalogue["params"]["finalDeleteAddress"])
    payload = json.dumps(data,ensure_ascii=False,separators=(",",":")).replace("<",r"\u003c")
    if payload != region[1]:
        page.write_text(html[:region.start(1)]+payload+html[region.end(1):],encoding="utf-8",newline="")
    print(f"档案室 122 份，图书墙已同步，{len(books)} 格，{sum(map(len,books.values()))} 本，{len(data['need'])} 处空正文")


if __name__=="__main__":
    refresh()
