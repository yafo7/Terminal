"""Run python -B -X utf8 app/test_desk.py. All test writes use an isolated temporary desk."""
import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from catalog import ROOT, HOME, STATES, numbered_pages, REUSED_1228, sync_reviewed_copy
from server import APP, Desk, Handler, LocalHTTPServer, serialize, same_desk

class Workbench(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory(dir=APP,prefix="desk-test-")
        self.addCleanup(tmp.cleanup)
        self.home=Path(tmp.name)
        self.desk=Desk(self.home)

    def test_room_shared_feedback(self):
        rows=self.desk.index
        done=self.desk.catalog["done"]
        for ids,text in [
            ("导02 导03","请放回当前物品"),("错03 错17","上锁了..."),
            ("电03","欢迎回来，看看还剩多少时间"),("画04","刚才的画，但是好像已经过去，很多年了"),
            ("系05","run: <device>: No such device"),
            ("系26","mv: cannot move '<file>' to '<directory>': No such file or directory"),
            ("贴03","{{roomPhone}}"),
            ("导06","<< WAIT >>"),("物07","sudo并非万能的，你才是呀^-^"),
            ("终03 终05","bash: del: command not found"),("错15","似乎什么也没有发生"),
        ]:
            for k in ids.split():
                self.assertEqual(rows[k]["body"],text,k)
                self.assertIn(rows[k]["state"],done,k)
        self.assertIn(rows["导01"]["state"],done)
        self.assertIn("输入help",rows["导01"]["body"])
        self.assertIn("sudo del all <世界的物理地址>",rows["终02"]["body"])

    def test_catalog(self):
        d=self.desk
        c=d.catalog
        self.assertEqual(len(c["directories"]),94)
        self.assertEqual(len([r for r in d.index.values() if r["kind"]=="fx"]),46)
        self.assertEqual(len(d.targets),88)
        self.assertEqual(d.index["途01"]["body"],"正在前往...")
        self.assertEqual(d.index["猫08"]["body"],"welcome to cats world！")
        self.assertEqual(d.index["画题01"]["body"],"《世界毁灭的纪念画》")
        self.assertEqual(len(d.index["猫08"]["links"]),5)
        self.assertEqual(len(c["sources"]),74)
        self.assertTrue(all(s["body"] for s in c["sources"]))
        self.assertTrue(all(p.exists() for p in d.resources.values()))
        self.assertEqual(sum(bool(r.get("template")) for r in d.index.values()),11)
        self.assertEqual({r["id"] for r in d.index.values() if r["kind"]=="copy" and not r["body"]},
                         set())
        archive=[r for r in d.index.values() if r["source"].startswith("docs/example/Room/fileroom/")
                 and r["source"].endswith(".txt") and not r["source"].endswith("_ls.txt")]
        self.assertEqual(len({r["source"] for r in archive}),123)
        self.assertEqual(len(archive),123)
        self.assertTrue(all(r["body"] for r in archive))
        self.assertIn("Phrolova",d.index["引02"]["body"])
        self.assertIn("FM 97.5",d.index["引03"]["body"])
        self.assertIn("draw ur dream",d.index["线04"]["body"])
        self.assertIn("cb2-2",d.index["引10"]["body"])
        self.assertEqual(len(d.index["目录/Room:/fileroom/cb3-2/diary/"]["pages"]),6)
        self.assertEqual(d.index["目录/Room:/fileroom/cb2-2/"]["pages"],["线01"])
        self.assertEqual(len(d.index["目录/Room:/fileroom/cb2-5/"]["pages"]),9)
        books=[r for r in d.index.values() if r["source"].startswith("docs/example/Lab/bookshelf/x")
               and r["source"].count("/")==5 and Path(r["source"]).stem.isdigit()]
        self.assertEqual(len({r["source"] for r in books}),1336)
        self.assertEqual(sum(r["type"]=="特藏" for r in books),227)
        self.assertTrue(all(r["body"] for r in books))
        self.assertIn(c["params"]["finalDeleteAddress"],d.index["终01"]["body"])
        self.assertEqual(d.index["终01"]["body"].splitlines()[0],"noscience061225.txt")
        self.assertIn("论文声称",d.index["终01"]["body"])
        for k in ("书01","书02","书03","书04","书05","终01"):
            self.assertIn(d.index[k]["state"],c["done"])
        bays={r["directory"].rstrip("/"):r for r in d.index.values() if r.get("directory","").startswith("Lab:/bookshelf/x")}
        for book in books:
            folder=bays[book["detail"].rsplit("/",1)[0]]
            self.assertIn(book["id"],folder["links"])
            self.assertIn(book["id"],folder["listing"])
        self.assertFalse({"贴01","贴02"}.intersection(d.index))
        self.assertIn("58 项",d.index["引06"]["listing"])
        self.assertIn("note67.txt",d.index["引06"]["listing"])
        self.assertEqual([p[3] for p in c["pins"]["05"] if p[0]=="书墙便签"],["线02"])
        for k in ["物15","盒03","盒04","柜11","柜12"]:
            self.assertIn(k,c["lab"])
            self.assertIn(d.index[k]["state"],c["done"])
            self.assertTrue(d.index[k]["body"])
        self.assertFalse(set(d.index)&{"导04","系09","系12","系13","错08","错10","声19"})
        for group in ("studio","captions"):
            self.assertEqual(len(c[group]),len(set(c[group])))
            self.assertTrue(all(d.index[k]["body"] for k in c[group]))
        self.assertEqual(len(c["captions"]),64)
        self.assertEqual(d.index["话12"]["body"],"What fuck it is?")
        self.assertEqual(d.index["话11"]["body"],"Time's running out. Let's go look.")
        self.assertEqual(d.index["字话11"]["body"],"时间不多了，快去看看")
        self.assertIn("话11",d.index["字话11"]["links"])
        self.assertNotIn("话10",d.index)
        self.assertEqual(d.index["画12"]["directory"],"Studio:/easel/")
        self.assertEqual(d.index["引07"]["body"],"桌子上摆着一本精致的日记本，一本画册；\n在窗边有一个巨大的画架，run easel的时候仔细观摩好像能穿越时间。\n静谧的画室，巨大的落地窗外是一色的海与天空；\n在下雨。")
        self.assertEqual(d.index[c["tutorial"][0]]["detail"],"run computer")
        self.assertEqual(d.index["教03"]["body"],"回到桌子前吧")
        self.assertEqual(d.index["教07"]["body"],"放回合照\n和最爱之人的合影")
        self.assertEqual(d.index["教08"]["body"],"接听电话")
        self.assertEqual(d.index["照01"]["body"],"和最爱之人的合照")
        self.assertEqual(d.index["电01"]["body"],"拿起电话，请输入号码")
        self.assertEqual(d.index["物05"]["body"],"时间还剩下<xx>min,<xx>s\n加油")
        self.assertEqual(d.index["物12"]["body"],"现在还不渴")
        self.assertEqual(d.index["错01"]["body"],d.index["错02"]["body"])
        self.assertEqual(d.index["错02"]["body"],"无人接听，请重新拨号")
        self.assertEqual(len(set(c["room"])),len(c["room"]))
        self.assertTrue(all(k in d.index for k in c["room"]))
        self.assertEqual(len(set(c["lab"])),len(c["lab"]))
        self.assertTrue(all(k in d.index for k in c["lab"]))
        self.assertEqual(d.index["照03"]["body"],"今年圣诞旅游的照片")
        self.assertEqual(d.index["照04"]["body"],"自拍ing")
        self.assertIn("photo4.png",d.index["引05"]["listing"])
        self.assertEqual(d.index["媒01"]["body"],"唱片功放\nplay：播放\nstop：停止\nreverse：倒放")
        self.assertEqual(d.index["图01"]["body"],"将图纸放上去，并打开灯光")
        self.assertIn("物16",c["lab"])
        self.assertEqual(d.index["物16"]["body"],"输入 q、quit 或按 Esc 放回。")
        self.assertEqual(d.index["物16"]["state"],"沿用现稿")
        self.assertEqual(len(REUSED_1228),38)
        self.assertEqual([key for key in REUSED_1228 if d.index[key]["state"]!="沿用现稿"],[])
        self.assertTrue(d.index["界01"]["source"].endswith("/sound-mix.ts"))
        menus=json.loads((ROOT/"web/desk3d/menu-words.json").read_text("utf-8"))
        for page,key in (("页01","title"),("页02","sleep")):
            heading=[menus["pauseHeading"]] if key=="sleep" else []
            self.assertEqual(d.index[page]["body"].splitlines(),heading+[menus[key][m] for m in ("room","lab","studio")])
            self.assertEqual(d.index[page]["source"],"web/desk3d/menu-words.json")
        for key in ("话06","话07"):
            self.assertEqual(d.index[key]["state"],"待审听")
        changed=dict(d.index["界01"],body="not-a-shipped-label",state="待核定")
        sync_reviewed_copy([changed])
        self.assertEqual(changed["state"],"待核定")
        self.assertEqual(d.index["柜10"]["body"],d.index["柜02"]["body"])
        self.assertEqual(len(set(c["workshop"])),90)
        page=(HOME/"场景与文件夹写作清单.html").read_text("utf-8-sig")
        payload=json.loads(page.split('<script type="application/json" id="inventory">',1)[1].split('</script>',1)[0])
        dirs=payload["data"]
        self.assertEqual(sum(len(r["files"]) for r in dirs if r["chapter"]=="02"),123)
        self.assertEqual([f["full"] for r in dirs for f in r["files"] if f["key"]=="线01"],
                         ["Room:/fileroom/cb2-2/card.txt"])
        for key in ("引01","引04","引05","引06","引07","引08","架06"):
            self.assertEqual(next(r for r in dirs if r["id"]==key)["listing"],d.index[key]["body"])
        voice=json.loads((ROOT/"web/desk3d/workshop-script.json").read_text("utf-8"))
        self.assertEqual(len(voice["lines"]),62)
        for ident,data in voice["lines"].items():
            media=next(r for r in d.index.values() if r.get("file")==ident+".mp3")
            lid=media["related"]
            self.assertEqual(d.index[lid]["body"],data["speech"])
            self.assertEqual(d.index["字"+lid]["body"],data["zh"])
            self.assertIn("字"+lid,c["workshop"])
        self.assertFalse({"系07","系08","话10","错12","错13"}.intersection(d.index))
        for text in voice["hints"].values():
            self.assertIn(text,[d.index[key]["body"] for key in c["workshop"]])
        for key,sound in [("话09","声17"),("话08","声20"),("话12","声21"),("话11","声18")]:
            self.assertEqual(d.index[key]["voice"][0]["file"],d.index[sound]["listen"])
            self.assertIn(sound,d.index[key]["links"])
        self.assertEqual(d.index["架06"]["directory"],"Lab:/bookshelf/x02-y02/")
        self.assertEqual(d.index["柜09"]["directory"],"Lab:/bookshelf/x02-y02/cb2-2/")
        bays=[d.index[k] for k in c["directories"] if d.index[k]["directory"].rstrip("/").split("/")[-1].startswith("x0")]
        self.assertEqual(sum(r["body"]==d.index["架05"]["body"] for r in bays),55)
        self.assertEqual(d.index["柜06"]["body"],"翻开查阅")
        self.assertIn("柜06",c["lab"])
        for path,line in (("Lab:/bookshelf/x02-y02/folder1","这里放着许多资料"),
                          ("Room:/fileroom/cb4-1/sketchbook","这里放着许多画作"),
                          ("Room:/fileroom/cb3-2/diary","这里有许多随笔日记")):
            item=d.index["目录/"+path+"/"]
            self.assertEqual(item["body"],line)
            self.assertEqual(item["source"],d.index["柜06"]["source"])
        self.assertTrue({"导05","错17","系26","终05","导06"}.issubset(c["room"]))
        works=json.loads((ROOT/"web/desk3d/studio-works.json").read_text("utf-8-sig"))
        for k in ["画06","画07","画08","画09"]:
            self.assertEqual(d.index[k]["body"],works[d.index[k]["trigger"].split()[-1]]["caption"])
        self.assertEqual(len(d.index["画14"]["pages"]),13)
        self.assertTrue(all(d.index[k]["body"] for k in d.index["画14"]["pages"]))
        self.assertEqual(d.index["画01"]["detail"],"Studio:/diary/061231.txt")
        self.assertEqual(d.index["引11"]["detail"],"Studio:/diary/061223.txt")
        self.assertEqual(c["room"][c["room"].index("电04"):][:4],["电04","话04","话05","电02"])
        self.assertTrue(all(d.index[k]["body"] and d.index[k]["state"]=="待审听" for k in ["话06","话07"]))
        for key in c["tutorial"]:
            self.assertNotRegex(d.index[key]["body"]+d.index[key]["trigger"],r"【|】|//|\d+ / \d+")
        for key,sound in (("话01","声01"),("话02","声13"),("话03","声14"),("话04","声15"),("话05","声16")):
            self.assertEqual(d.index[key]["voice"][0]["file"],d.index[sound]["file"])
            self.assertIn(sound,d.index[key]["links"])
        self.assertTrue(all(r["state"] in STATES for r in d.index.values()))
        self.assertTrue(all(k in d.index for k in c["tutorial"]+c["directories"]))
        for sc,pins in c["pins"].items():
            for name,x,y,ids in pins:
                for key in ids.split():
                    self.assertTrue(not d.index[key]["scenes"] or sc in d.index[key]["scenes"],(sc,key))
                self.assertTrue(0<x<100 and 0<y<100)
        folders=[d.index[k]["directory"].rstrip("/").split("/")[-1] for k in c["directories"]]
        self.assertEqual(sum(k.startswith("cb") for k in folders),21)
        self.assertEqual(sum(k.startswith("x") for k in folders),56)
        self.assertEqual(d.index["线01"]["body"].splitlines(),["这是谁的名片？研究员？","Sakura Selected Repetitive","{{labPhone}}"])
        self.assertEqual(d.index["引04"]["body"],"面前有四个金属档案柜，金属抽屉上各自贴着编号标签；\nreadme.txt放在cb1-1，cb2-2是特殊的抽屉；\n而cb3-2则挂着一把锁，看来必须找到钥匙\n中间是控制终端。")
        for key in ["线01","导05","导07","引04","柜02","柜04","柜07"]:
            self.assertIn(key,c["room"])
            self.assertIn(d.index[key]["state"],c["done"])
        self.assertEqual(d.index["柜02"]["body"],"把xx移动到了yy")
        self.assertEqual(d.index["柜04"]["body"],"拿起钥匙，打开了cb3-2的锁")
        self.assertEqual(d.index["导05"]["body"],"放回原位")
        self.assertEqual(d.index["导07"]["body"],"合上")
        self.assertEqual(d.index["柜08"]["body"],d.index["柜02"]["body"])
        self.assertEqual(d.index["导08"]["body"],d.index["导05"]["body"])
        self.assertEqual(d.index["柜07"]["body"],"在抽屉中翻找资料")
        drawers={f"目录/Room:/fileroom/cb{cabinet}-{slot}/" for cabinet in range(1,5) for slot in range(1,6)}
        self.assertEqual({k for k in c["directories"] if d.index[k]["body"]==d.index["柜07"]["body"]},drawers)
        self.assertEqual(d.index["线06"]["body"],"{{targetMicPhrase}}")
        self.assertGreater(len(d.index["稿02"]["body"]),10000)
        for path in (HOME/"正文").rglob("*.txt"):
            source="docs/example/"+path.relative_to(HOME/"正文").as_posix()
            if (ROOT/source).with_name("_旧稿").joinpath(path.name).is_file():
                self.assertFalse(any(r["source"]==source for r in d.index.values()))
                continue
            row=next(r for r in d.index.values() if r["source"]==source)
            self.assertEqual(row["body"],path.read_text("utf-8-sig").rstrip("\n"))
        for room in ("Room","Lab","Studio"):
            for path in (ROOT/"docs/example"/room).rglob("*.txt"):
                # Match the game importer, which skips hidden/archive directories too.
                if any(s.startswith(("_",".")) for s in path.relative_to(ROOT/"docs/example").parts):
                    continue
                if path.name.endswith(("说明.txt",".meta.txt")) or path.name=="note.txt":
                    continue
                self.assertTrue(any(r["source"]==path.relative_to(ROOT).as_posix() for r in d.index.values()),path)

    def test_numbered_books_after_handoff(self):
        folder=self.home/"Lab/bookshelf/x01-y01"
        folder.mkdir(parents=True)
        for name in ("1.txt","3.txt","12.txt","_ls.txt","book.txt"):
            (folder/name).write_text(name,encoding="utf-8")
        rows=[dict(directory="Lab:/bookshelf/x01-y01/",source="",scene="05 图书墙",listing="1.txt  书01"),
              dict(source="docs/example/Lab/bookshelf/x01-y01/1.txt")]
        numbered_pages(rows,self.home)
        numbered_pages(rows,self.home)
        self.assertEqual([r["body"] for r in rows[2:]],["3.txt","12.txt"])
        self.assertEqual(rows[0]["pages"],[r["id"] for r in rows[2:]])
        self.assertTrue(all(r["id"] in rows[0]["listing"] for r in rows[2:]))

    def test_atomic_and_conflict(self):
        a={"id":"照01","rev":0,"fields":{"body":"测试\n<&> e\u0301 🌊","note":"QA","state":"写作中"}}
        self.assertEqual(self.desk.save(a)[0],200)
        self.assertEqual(self.desk.save(a)[1]["rev"],1)
        self.assertEqual(self.desk.save({**a,"fields":{"body":"stale"}})[0],409)
        d2=Desk(self.home)
        self.assertEqual(d2.drafts["照01"]["fields"],a["fields"])
        self.desk.save({**a,"rev":1,"fields":{"state":"决定留空"}})
        self.assertEqual(json.loads((self.desk.data/"上一次.json").read_text("utf-8"))["照01"]["fields"],a["fields"])
        self.assertRaises(ValueError,d2.save,{**a,"rev":1,"fields":{"body":"other"}})
        self.assertRaises(ValueError,self.desk.save,{**a,"id":"../../invalid"})
        self.assertRaises(ValueError,self.desk.save,{**a,"fields":{"title":"bad"}})

    def test_custom_and_handoff(self):
        d=self.desk
        o=d.new_slot(dict(title="QA",scene="05 图书墙",category="文本",tier="P2",trigger="",detail="Lab:/bookshelf/x04-y02/"))
        key=o["item"]["id"]
        d.save({"id":key,"rev":1,"fields":{"body":"A\nB\n","state":"写作中"}})
        d.save({"id":"线01","rev":0,"fields":{"state":"沿用现稿","body":"discard"}})
        d.save({"id":"照01","rev":0,"fields":{"state":"决定留空","body":"not exported"}})
        d.save({"id":"音盘08","rev":0,"fields":{"state":"已定稿","body":"00:00"}})
        d=Desk(self.home)
        self.assertEqual(d.index[key]["detail"],o["item"]["detail"])
        package=d.export(False)
        with ZipFile(self.home/"交付包"/package["name"]) as z:
            self.assertIsNone(z.testzip())
            self.assertEqual(len(z.namelist()),len(set(z.namelist())))
            self.assertIn(b"{{labPhone}}",z.read("已确认/正文/Room/fileroom/cb2-2/card.txt"))
            self.assertEqual(z.read("已确认/正文/Room/photo1.txt"),b"")
            self.assertEqual(z.read("工作稿/条目/"+key+"_QA.txt"),b"A\nB\n")
            self.assertEqual(z.read("已确认/分段稿/盘08_seaside_1998.txt"),b"00:00")
            self.assertEqual(json.loads(z.read("工作台数据/文案.json")),d.drafts)
            self.assertEqual(len(json.loads(z.read("交接.json"))["rows"]),len(d.index))

    def test_http(self):
        d=self.desk
        httpd=LocalHTTPServer(("127.0.0.1",0),Handler)
        httpd.desk=d
        httpd.build="test"
        worker=threading.Thread(target=httpd.serve_forever,daemon=True)
        worker.start()
        self.addCleanup(httpd.server_close)
        self.addCleanup(httpd.shutdown)
        self.assertTrue(same_desk(httpd.server_port,self.home))
        self.assertFalse(same_desk(httpd.server_port,HOME))
        self.assertRaises(OSError,LocalHTTPServer,("127.0.0.1",httpd.server_port),Handler)
        def call(route,headers=None,data=None):
            req=urllib.request.Request("http://127.0.0.1:"+str(httpd.server_port)+route,data=data,headers=headers or {})
            try:
                with urllib.request.urlopen(req,timeout=5) as r:
                    return r.status,r.read()
            except urllib.error.HTTPError as e:
                with e:
                    return e.code,e.read()
        for r in ("/","/desk.js","/proof.js","/style.css","/api/catalog","/asset/scene/05/main"):
            self.assertEqual(call(r)[0],200)
        self.assertEqual(call("/asset/../server.py")[0],404)
        self.assertEqual(call("/",{"Host":"external.invalid"})[0],403)
        self.assertEqual(call("/api/save",{},b"{}")[0],403)
        self.assertEqual(call("/api/save",{"X-Desk":d.token,"Origin":"https://example.org"},b"{}")[0],403)
        self.assertEqual(call("/api/save",{"X-Desk":d.token},serialize(dict(id="照02",rev=0,fields={"body":"QA"})))[0],200)
        audio=d.resources["listen/声02"].read_bytes()
        path="/api/media/"+urllib.parse.quote("声02")
        self.assertEqual(call(path,{"X-Desk":d.token,"X-Ext":".mp3"},audio)[0],200)
        self.assertEqual(call("/delivery/"+urllib.parse.quote("声02"),{"Range":"bytes=42-78"}),(206,audio[42:79]))
        self.assertEqual(call(path,{"X-Desk":d.token,"X-Ext":".mp3"},audio)[0],400)
        self.assertRaises(ValueError,d.upload,"音盘08",".mp4","",BytesIO(audio),len(audio))
        self.assertRaises(ValueError,d.upload,"音盘08",".mp3","",BytesIO(audio),len(audio))
        info=d.info("声02")
        d.upload("声02",".mp3",info["version"],BytesIO(audio),len(audio))
        self.assertEqual(next((d.data/"旧媒体").rglob("station.mp3")).read_bytes(),audio)
        package=d.export(True)
        with ZipFile(self.home/"交付包"/package["name"]) as z:
            self.assertEqual(z.read(d.index["声02"]["dest"]),audio)
        self.assertEqual(call(package["url"])[0],200)

if __name__=="__main__":
    unittest.main(verbosity=2)
