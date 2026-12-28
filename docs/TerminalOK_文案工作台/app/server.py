"""Local, dependency-free editor. Only its own drafts, handoffs and media bin are writable."""
import csv
import io
import json
import os
import re
import sys
import time
import mimetypes
import secrets
import socket
import tempfile
import webbrowser
from datetime import datetime
from pathlib import Path
from threading import RLock
from argparse import ArgumentParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, unquote, quote
from http.client import HTTPConnection, HTTPException
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED

sys.dont_write_bytecode = True
from catalog import HOME, FIELDS, STATES, DONE, build, inside, make

APP=Path(__file__).resolve().parent
APP_ID="terminalok-copy-desk-v1"
TYPES={".webp":"image/webp",".mp3":"audio/mpeg",".mp4":"video/mp4",".wav":"audio/wav",
       ".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".html":"text/html; charset=utf-8"}
def stamp():
    return datetime.now().astimezone().isoformat(timespec="seconds")
def filename_time():
    return datetime.now().strftime("%Y%m%d-%H%M%S-%f")
def serialize(obj):
    return json.dumps(obj,ensure_ascii=False,indent=2).encode("utf-8")
def write_atomic(path, data):
    path.parent.mkdir(exist_ok=True,parents=True)
    temp=path.with_name("."+path.name+"."+secrets.token_hex(5)+".tmp")
    try:
        with temp.open("xb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.replace(temp,path)
    finally:
        temp.unlink(missing_ok=True)

def safe_cell(value):
    text=str(value or "")
    return "'"+text if text.lstrip().startswith(("=","+","-","@")) else text
def safe_name(value):
    return re.sub(r'[\\/:*?"<>|\x00-\x1f]',"_",value).strip(" .")[:85]

class Desk:
    def __init__(self,home=HOME):
        self.home=home.resolve()
        self.lock=RLock()
        self.catalog,self.resources,targets=build()
        self.targets={k:inside(self.home/p.relative_to(HOME),self.home) for k,p in targets.items()}
        self.index={r["id"]:r for r in self.catalog["items"]}
        self.data=inside(self.home/"工作台数据",self.home)
        self.file=self.data/"文案.json"
        self.drafts=json.loads(self.file.read_text("utf-8-sig")) if self.file.exists() else {}
        if not isinstance(self.drafts,dict) or not all(isinstance(v,dict) and "rev" in v and "fields" in v for v in self.drafts.values()):
            raise ValueError("文案.json 结构错误，保留原文件并停止写入")
        self.last_backup=0
        self.exports={}
        self.token=secrets.token_urlsafe(24)
        for key,record in self.drafts.items():
            if "slot" in record:
                self.add_slot(key,record["slot"])
    def add_slot(self,key,slot):
        item=make(key,"copy",slot["category"],slot["scene"],slot["title"],slot["trigger"],
                  "","作者新增 · 未接入游戏",slot["tier"],state="待写",type=slot["category"],
                  detail=slot["detail"],links=[],custom=True)
        self.index[key]=item
        self.catalog["items"].append(item)
        return item
    def new_slot(self,obj):
        with self.lock:
            names=("title","tier","category","scene","detail","trigger")
            slot={k:obj[k].strip() for k in names if isinstance(obj.get(k),str)}
            if len(slot)!=len(names) or any(len(v)>256 for v in slot.values()) or not slot["title"]:
                raise ValueError("请输入标题，单项最长 256 字")
            if slot["tier"] not in ("P0","P1","P2","P3") or slot["category"] not in ("操作系统","引导","场景说明","文本","配音","彩蛋","媒体"):
                raise ValueError("请选择层级和类别")
            if slot["scene"] not in ["通用","待定",*(s+" "+n for s,n in self.catalog["scenes"].items())]:
                raise ValueError("请选择场景")
            key="自"+str(1+max((int(k[1:]) for k in self.index if re.fullmatch(r"自\d+",k)),default=0)).zfill(2)
            record={"slot":slot,"fields":{},"rev":1,"updated":stamp()}
            self.commit({**self.drafts,key:record})
            return {"item":self.add_slot(key,slot),"record":record}
    def info(self,key):
        path=self.targets[key]
        if not path.is_file():
            return None
        s=path.stat()
        return {"bytes":s.st_size,"version":str(s.st_mtime_ns),"name":path.name}
    def status(self):
        with self.lock:
            return dict(drafts=self.drafts.copy(),delivery={k:self.info(k) for k in self.targets},token=self.token)
    def save(self,obj):
        key,fields=obj.get("id"),obj.get("fields")
        if not isinstance(key,str) or key not in self.index or not isinstance(fields,dict):
            raise ValueError("无效的文案编号")
        if any(k not in FIELDS or not isinstance(v,str) for k,v in fields.items()):
            raise ValueError("无效的文案字段")
        if fields.get("state",self.index[key]["state"]) not in STATES:
            raise ValueError("无效的进度")
        with self.lock:
            before=self.drafts.get(key,{"rev":0,"fields":{}})
            if before["fields"]==fields:
                return 200,before
            if obj.get("rev")!=before["rev"]:
                return 409,before
            update={**before,"rev":before["rev"]+1,"updated":stamp(),"fields":fields}
            self.commit({**self.drafts,key:update})
            return 200,update
    def commit(self,merged):
        if self.file.is_file():
            # Keep the previous document plus periodic copies for recovering old work.
            prev=self.file.read_bytes()
            try:
                existing=json.loads(prev.decode("utf-8-sig"))
            except ValueError:
                raise ValueError("文案.json 读取失败，保留原文件")
            if existing!=self.drafts:
                raise ValueError("磁盘草稿已在其他程序更改，请保留本页内容并重新启动工作台")
            write_atomic(self.data/"上一次.json",prev)
            if time.monotonic()-self.last_backup>300 or not self.last_backup:
                backup_dir=self.data/"自动备份"
                write_atomic(backup_dir/(filename_time()+".json"),prev)
                for old in sorted(backup_dir.glob("????????-??????-??????.json"))[:-40]:
                    old.unlink(missing_ok=True)
                self.last_backup=time.monotonic()
        write_atomic(self.file,serialize(merged))
        self.drafts=merged

    def upload(self,key,ext,version,stream,length):
        if key not in self.targets:
            raise ValueError("未知的媒体位置")
        path=self.targets[key]
        if ext.lower()!=path.suffix.lower() or not 12<=length<=8*1024**3:
            raise ValueError("请选择同格式的非空文件，单个文件最大 8 GB")
        path.parent.mkdir(parents=True,exist_ok=True)
        temp=path.with_name("."+secrets.token_hex(12)+".partial")
        try:
            with temp.open("xb") as f:
                first=stream.read(min(20,length))
                if not ((ext==".mp4" and first[4:8] in (b"ftyp",b"moov",b"mdat",b"free")) or
                        (ext==".wav" and first[:4] in (b"RIFF",b"RF64") and first[8:12]==b"WAVE") or
                        (ext==".mp3" and (first[:3]==b"ID3" or (len(first)>=2 and first[0]==255 and (first[1]&224)==224)))):
                    raise ValueError("文件内容与要求的媒体格式不符")
                f.write(first)
                left=length-len(first)
                while left:
                    chunk=stream.read(min(left,1024*1024))
                    if not chunk:
                        raise ValueError("上传未完成")
                    left-=len(chunk)
                    f.write(chunk)
                f.flush()
                os.fsync(f.fileno())
            with self.lock:
                info=self.info(key)
                if (info or {}).get("version","")!=version:
                    raise ValueError("交付文件已变化，请刷新确认最新版本")
                if info:
                    backup=self.data/"旧媒体"/filename_time()/path.name
                    backup.parent.mkdir(parents=True,exist_ok=True)
                    os.replace(path,backup)
                try:
                    os.replace(temp,path)
                except Exception:
                    if info and not path.exists():
                        os.replace(backup,path)
                    raise
                return self.info(key)
        finally:
            temp.unlink(missing_ok=True)

    def export(self, include_media):
        with self.lock:
            drafts=self.drafts.copy()
        when=filename_time()
        folder=inside(self.home/"交付包",self.home)
        folder.mkdir(exist_ok=True)
        path=folder/("TerminalOK-"+when+".zip")
        temp=path.with_suffix(".part")
        manifest=[]
        output=io.StringIO(newline="")
        writer=csv.writer(output)
        writer.writerow(["编号","层级","场景","分类","标题","触发","位置","状态","文案或制作稿","构思与备注","分段","时长","来源或授权","媒体交付","工程位置"])
        try:
            with ZipFile(temp,"x",compression=ZIP_DEFLATED,allowZip64=True) as z:
                z.writestr("工作台数据/文案.json",serialize(drafts))
                for k,initial in self.index.items():
                    changes=drafts.get(k,{}).get("fields",{})
                    row={**initial,**changes}
                    body=row["body"]
                    if row["state"]=="决定留空":
                        body=""
                    elif row["state"]=="沿用现稿":
                        body=initial["body"]
                    media=self.targets.get(k)
                    delivered=media is not None and media.is_file()
                    final=row["state"] in DONE
                    result=dict(row,body=body,base=initial["body"],edited=bool(changes),confirmed=final,delivered=delivered)
                    manifest.append(result)
                    writer.writerow([safe_cell(val) for val in (k,row["tier"],row["scene"],row["type"],row["title"],
                        row["trigger"],row.get("place") or row.get("detail"),row["state"],body,row.get("note"),
                        row.get("segment"),row.get("duration"),row.get("license"),row.get("dest") if delivered else "",row["source"])])
                    if final or changes:
                        prefix="已确认/" if final else "工作稿/"
                        if row.get("template"):
                            name="分段稿/"+row["template"]
                        elif row["source"].startswith("docs/example/") and row["source"].endswith(".txt"):
                            name="正文/"+row["source"][13:]
                        else:
                            name="条目/"+safe_name(k+"_"+row["title"])+".txt"
                        z.writestr(prefix+name,body.encode("utf-8"))
                    if delivered and include_media:
                        z.write(media,row["dest"],compress_type=ZIP_STORED)
                z.writestr("全部条目.csv",output.getvalue().encode("utf-8-sig"))
                z.writestr("交接.json",serialize({"time":stamp(),"rows":manifest,"params":self.catalog["params"]}))
            os.replace(temp,path)
        finally:
            temp.unlink(missing_ok=True)
        self.exports[when]=path
        return {"name":path.name,"url":"/handoff/"+when,"size":path.stat().st_size}

class Handler(BaseHTTPRequestHandler):
    server_version="TerminalOK/1"
    def log_message(self,*args):
        return
    @property
    def desk(self):
        return self.server.desk
    def end_headers(self):
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Security-Policy","default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Cache-Control","no-store")
        super().end_headers()
    def reply(self,data,status=200):
        body=serialize(data)
        self.send_response(status)
        self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        if self.command!="HEAD":
            self.wfile.write(body)
    def send_file(self,path,download=False):
        if not path or not path.is_file():
            return self.reply({"error":"找不到此文件"},404)
        with path.open("rb") as f:
            size=os.fstat(f.fileno()).st_size
            first,last=0,size-1
            part=self.headers.get("Range")
            if part:
                span=re.fullmatch(r"bytes=(\d*)-(\d*)",part)
                if not span or not any(span.groups()):
                    first=size
                elif not span[1]:
                    first=max(0,size-int(span[2]))
                else:
                    first=int(span[1])
                    if span[2]:
                        last=min(int(span[2]),last)
                if first>last:
                    self.send_response(416)
                    self.send_header("Content-Range","bytes */"+str(size))
                    self.end_headers()
                    return
            self.send_response(206 if part else 200)
            self.send_header("Content-Type",TYPES.get(path.suffix.lower()) or mimetypes.guess_type(path.name)[0] or "application/octet-stream")
            self.send_header("Accept-Ranges","bytes")
            self.send_header("Content-Length",str(last-first+1))
            if download:
                self.send_header("Content-Disposition","attachment; filename*=UTF-8''"+quote(path.name))
            if part:
                self.send_header("Content-Range",f"bytes {first}-{last}/{size}")
            self.end_headers()
            if self.command=="HEAD":
                return
            f.seek(first)
            left=last-first+1
            while left>0:
                data=f.read(min(262144,left))
                if not data:
                    return
                self.wfile.write(data)
                left-=len(data)
    def local(self):
        return self.headers.get("Host") in ("127.0.0.1:"+str(self.server.server_port),"localhost:"+str(self.server.server_port))
    def do_HEAD(self):
        self.do_GET()
    def do_GET(self):
        try:
            if not self.local():
                return self.reply({},403)
            route=unquote(urlsplit(self.path).path)
            if route=="/api/ping":
                return self.reply({"id":APP_ID,"project":str(self.desk.home),"build":self.server.build})
            if route=="/api/catalog":
                return self.reply({**self.desk.catalog,**self.desk.status()})
            if route=="/api/status":
                return self.reply(self.desk.status())
            if route in ("/","/desk.js","/proof.js","/style.css","/mark.svg"):
                return self.send_file(APP/("index.html" if route=="/" else route[1:]))
            if route.startswith("/asset/"):
                return self.send_file(self.desk.resources.get(route[7:]))
            if route.startswith("/delivery/"):
                return self.send_file(self.desk.targets.get(route[10:]))
            if route.startswith("/handoff/"):
                return self.send_file(self.desk.exports.get(route[9:]),True)
            return self.reply({},404)
        except (ConnectionError,TimeoutError):
            pass
    def do_POST(self):
        if not self.local() or self.headers.get("Origin") not in (None,"http://"+self.headers.get("Host","")) or self.headers.get("X-Desk")!=self.desk.token:
            return self.reply({"error":"工作台已重启，请刷新页面以继续保存"},403)
        try:
            route=unquote(urlsplit(self.path).path)
            length=int(self.headers.get("Content-Length","0"))
            if route.startswith("/api/media/"):
                result=self.desk.upload(route[11:],self.headers.get("X-Ext",""),self.headers.get("X-Version",""),self.rfile,length)
                return self.reply(result)
            if not 1<=length<=5*1024*1024:
                raise ValueError("单条文案最大 5 MB")
            obj=json.loads(self.rfile.read(length))
            if not isinstance(obj,dict):
                raise ValueError("无效数据")
            if route=="/api/save":
                code,result=self.desk.save(obj)
                return self.reply(result,code)
            if route=="/api/new":
                return self.reply(self.desk.new_slot(obj),201)
            if route=="/api/export":
                return self.reply(self.desk.export(obj.get("media") is True))
            return self.reply({},404)
        except (ConnectionError,TimeoutError):
            pass
        except (OSError, ValueError, TypeError) as e:
            self.reply({"error":str(e)},400)

class LocalHTTPServer(ThreadingHTTPServer):
    # CPython's stock Windows HTTPServer may bind the same port twice.
    allow_reuse_address=(os.name!="nt")
    def server_bind(self):
        if os.name=="nt":
            self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        super().server_bind()

def same_desk(port,home):
    connection=HTTPConnection("127.0.0.1",port,timeout=1)
    try:
        connection.request("GET","/api/ping")
        response=connection.getresponse()
        if response.status!=200:
            return False
        data=json.loads(response.read(4096))
        return data.get("id")==APP_ID and Path(data.get("project",""))==home
    except (HTTPException,OSError,ValueError,AttributeError,TypeError):
        return False
    finally:
        connection.close()

def serve(port=5216,open_tab=False,home=HOME):
    for p in range(port,port+10):
        url=f"http://127.0.0.1:{p}/"
        try:
            httpd=LocalHTTPServer(("127.0.0.1",p),Handler)
            break
        except OSError:
            if same_desk(p,home):
                if open_tab:
                    webbrowser.open(url)
                return
    else:
        raise OSError("未找到可用的本地端口")
    with httpd:
        httpd.desk=Desk(home)
        httpd.build=filename_time()
        if sys.stdout:
            print(url,flush=True)
        if open_tab:
            webbrowser.open(url)
        httpd.serve_forever()

if __name__=="__main__":
    parser=ArgumentParser()
    parser.add_argument("--port",type=int,default=5216)
    parser.add_argument("--open",action="store_true")
    args=parser.parse_args()
    try:
        serve(args.port,args.open)
    except KeyboardInterrupt:
        pass
    except Exception as e:
        if args.open and os.name=="nt":
            import ctypes
            ctypes.windll.user32.MessageBoxW(0,"工作台未启动。\n"+str(e),"Terminal OK",16)
        else:
            raise
