"""MACC7026 classroom host. All identifiable records live in a local SQLite file."""
from outcomes import summarize, staff_context, quote_labels
import casework
from coach import Coach, CoachError, configured_provider
import argparse
import contextlib
import hmac
import json
import math
import os
from pathlib import Path
import re
import secrets
import sqlite3
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

DOCS = Path(__file__).resolve().parents[1] / "docs"
ROUNDS = {r["id"]: r for r in json.loads((DOCS / "activities.json").read_text())}
ORIGINS = {"https://rayhulala.github.io", "https://ruishenzhang.com", "https://www.ruishenzhang.com"}
PUBLIC_FILES = {"index.html", "classroom.css", "classroom.js", "demo.js", "coldcalls.js", "probes.json", "activities.json", "room.json", "results.js", "rehearsal.json"}
class Invalid(Exception): pass

def require(condition, msg):
    if not condition: raise Invalid(msg)

def clean(value, limit):
    require(isinstance(value, str) and 0 < len(value.strip()) <= limit, "Please complete each field within its length limit.")
    return value.strip()

def init(directory):
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    db = directory / "class.sqlite"
    with sqlite3.connect(db) as c:
        c.executescript("""
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS control(id INTEGER PRIMARY KEY CHECK(id=1), active TEXT, opened INTEGER, release TEXT);
        INSERT OR IGNORE INTO control VALUES (1,'',0,'{}');
        CREATE TABLE IF NOT EXISTS response(round TEXT, student TEXT, name TEXT, data TEXT, PRIMARY KEY(round,student));
        CREATE TABLE IF NOT EXISTS role_ballot(round TEXT,team TEXT,role TEXT,PRIMARY KEY(round,team,role));
        CREATE TABLE IF NOT EXISTS branch(student TEXT PRIMARY KEY, info TEXT, version INTEGER);
        """)
    keyfile = directory / "staff.secret"
    if not keyfile.exists(): keyfile.write_text(secrets.token_urlsafe(32))
    keyfile.chmod(0o600)
    return db, keyfile.read_text().strip()

def records(c, rid):
    return [dict(student=s, name=n, **json.loads(d)) for s,n,d in c.execute(
        "SELECT student,name,data FROM response WHERE round=? ORDER BY rowid", (rid,))]

def aggregate(c, rid):
    rows = records(c, rid)
    result = {"round":rid, "n":len(rows), "charts":[]}
    if ROUNDS[rid].get("session"):
        prior=casework.EARLIER.get(rid)
        result["case"]=casework.summarize(ROUNDS[rid],rows,records(c,prior) if prior else [])
        return result
    def chart(label, counts): result["charts"].append({"title":label, "counts":counts})
    if rid in ("blackrock-open","blackrock-return"):
        for title, r in [("Opening vote","blackrock-open"),("Return vote","blackrock-return")]:
            if r=="blackrock-return" and rid!=r: continue
            votes=records(c,r)
            chart(title+" · A / B",{a+" / "+b:sum(x["a"]==a and x["b"]==b for x in votes) for a in ("Yes","No") for b in ("Yes","No")})
        if rid=="blackrock-return":
            before={x["student"]:(x["a"],x["b"]) for x in records(c,"blackrock-open")}
            matched=[before[x["student"]]!=(x["a"],x["b"]) for x in rows if x["student"] in before]
            result["note"]=f"{sum(matched)} of {len(matched)} matched students changed at least one vote."
    elif rid.startswith("bid-"):
        for title,r in [("Unconditional gift","bid-one"),("Conditional gift","bid-two")]:
            if r=="bid-two" and rid!=r: continue
            bids=[round(x["bid"]*100) for x in records(c,r)]
            bounds=[(0,59),(60,60),(61,99),(100,100),(101,math.inf)]
            chart(title,dict(zip(["Below $0.60","$0.60","$0.61–0.99","$1.00","Above $1.00"],
                                 [sum(lo<=v<=hi for v in bids) for lo,hi in bounds])))
    else:
        for field,label,kind,*options in ROUNDS[rid]["fields"]:
            if kind=="choice": chart(label,{v:sum(x[field]==v for x in rows) for v in options})
    prev_id = {"blackrock-return":"blackrock-open","bid-two":"bid-one"}.get(rid)
    earlier = records(c,prev_id) if prev_id else []
    versions = dict(c.execute("SELECT student,version FROM branch")) if rid=="game-two" else {}
    result["outcomes"] = summarize(rid,rows,earlier,versions)
    return result

def branch_view(info, version):
    data={"info":info}
    if info=="Reveal payoffs":
        data["payoffs"]=("$60 for you gives the other player $10. $50 for you gives them $50." if version==1 else
                         "$60 for you gives the other player $50. $50 for you gives them $10.")
    return data

def action(c, path, body, staff, student):
    rid,opened,published=c.execute("SELECT active,opened,release FROM control WHERE id=1").fetchone()
    if path=="state": return {"round":rid,"open":bool(opened)}
    if path=="display": return json.loads(published)
    if path.startswith("staff/"):
        if not staff: raise PermissionError()
        cmd=path[6:]
        if cmd=="view":
            rows=records(c,rid) if rid else []
            if rid=="blackrock-return":
                before={x["student"]:x for x in records(c,"blackrock-open")}
                for x in rows:
                    old=before.get(x["student"])
                    x["movement"]=("Unmatched" if not old else ("Switched" if (old["a"],old["b"])!=(x["a"],x["b"]) else "Held"))
            if rid in ("blackrock-return","bid-two"):
                prior = "blackrock-open" if rid=="blackrock-return" else "bid-one"
                staff_context(rid,rows,records(c,prior))
            if rid in casework.EARLIER:
                casework.contextualize(rid,rows,records(c,casework.EARLIER[rid]))
            # Student bearer credentials never leave the API.
            for x in rows: x.pop("student")
            return {"round":rid,"open":bool(opened),"rows":rows,"summary":aggregate(c,rid) if rid else {},"display":json.loads(published)}
        if cmd=="open":
            new=body.get("round")
            require(new in ROUNDS,"Select an activity.")
            c.execute("UPDATE control SET active=?,opened=1,release='{}' WHERE id=1",(new,))
        elif cmd=="close": c.execute("UPDATE control SET opened=0 WHERE id=1")
        elif cmd=="hide": c.execute("UPDATE control SET release='{}' WHERE id=1")
        elif cmd=="release":
            require(rid and not opened,"Close the round first.")
            require(body.get("round")==rid,"The round changed. Refresh and try again.")
            display=aggregate(c,rid)
            quotes=body.get("quotes",[])
            require(isinstance(quotes,list) and len(quotes)<=2,"Choose up to two excerpts.")
            display["quotes"]=[clean(q,800) for q in quotes]
            if rid.startswith("game-"): display["quotes"]=[]
            earlier = records(c,"bid-one") if rid=="bid-two" else []
            display["quoteLabels"] = quote_labels(rid,records(c,rid),earlier,display["quotes"])
            if ROUNDS[rid].get("session"):
                r=ROUNDS[rid]
                texts=[f[0] for f in r["fields"] if f[2]=="text"]
                rows=records(c,rid)
                labels=[]
                def label_for(row):
                    label=str(row[r["primary"]])
                    if rid=="hkex-comment": return row["role"]+" · "+label
                    if rid=="mlf-vote": return row["role"]+" · "+label
                    if rid=="mlf-rank": return "First priority · "+label
                    return label
                for q in display["quotes"]:
                    contexts={label_for(row) for row in rows if any(row[k]==q for k in texts)}
                    require(contexts,"Select an excerpt from this round.")
                    label=next(iter(contexts)) if len(contexts)==1 else ""
                    if label and rid=="apple-rating":label+=" / 5"
                    if label and rid=="apple-bond":label+=" bp"
                    labels.append(label)
                display["quoteLabels"]=labels
            c.execute("UPDATE control SET release=? WHERE id=1",(json.dumps(display),))
        else: raise Invalid("Unknown command.")
        return {"ok":True}
    require(re.fullmatch(r"[a-f0-9]{48}",student or ""),"Please join from the classroom page.")
    if path=="mine":
        old=c.execute("SELECT data FROM response WHERE round=? AND student=?",(rid,student)).fetchone()
        branch=c.execute("SELECT info,version FROM branch WHERE student=?",(student,)).fetchone() if rid=="game-two" else None
        state={"round":rid,"open":bool(opened),"received":bool(old),"branch":branch_view(*branch) if branch else None}
        if rid=="apple-rating" and old:
            rating=json.loads(old[0])
            state["ownRating"]={k:rating[k] for k in ("score","facility","supply","weight")}
        if rid=="apple-bond":
            previous=c.execute("SELECT data FROM response WHERE round='apple-rating' AND student=?",(student,)).fetchone()
            if previous:
                rating=json.loads(previous[0])
                state["priorRating"]={k:rating[k] for k in ("score","facility","supply","weight")}
        return state
    require(path in ("branch","submit") and rid and body.get("round")==rid,"The activity has changed. Refresh the page.")
    old=c.execute("SELECT 1 FROM response WHERE round=? AND student=?",(rid,student)).fetchone()
    if old and path=="submit": return {"received":True}
    require(opened,"This round is closed.")
    if path=="branch":
        info=body.get("info")
        require(rid=="game-two" and info in ROUNDS[rid]["fields"][0][3:],"Choose an information option.")
        c.execute("INSERT OR IGNORE INTO branch VALUES (?,?,?)",(student,info,1+secrets.randbelow(2)))
        saved=c.execute("SELECT info,version FROM branch WHERE student=?",(student,)).fetchone()
        return branch_view(*saved)
    name=clean(body.get("name"),80)
    values=body.get("values")
    require(isinstance(values,dict),"Enter a response.")
    data={}
    for field,label,kind,*options in ROUNDS[rid]["fields"]:
        value=values.get(field)
        if field=="info" and rid=="game-two":
            b=c.execute("SELECT info FROM branch WHERE student=?",(student,)).fetchone()
            require(b,"Commit your information choice first.")
            value=b[0]
        if kind=="choice": require(value in options,"Select a listed option.")
        elif kind=="number":
            require(isinstance(value,str) and re.fullmatch(r"\d{1,9}(?:\.\d{1,2})?",value),"Enter a nonnegative dollar amount with up to two decimal places.")
            value=float(value)
        elif kind=="text": value=clean(value,800)
        else:
            try: value=casework.field_value([field,label,kind,*options],value)
            except ValueError as e: raise Invalid(str(e)) from e
        data[field]=value
    try: casework.finalize(c,rid,student,data)
    except ValueError as e: raise Invalid(str(e)) from e
    c.execute("INSERT INTO response VALUES(?,?,?,?)",(rid,student,name,json.dumps(data)))
    return {"received":True}

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def send(self,status,data,mime="application/json"):
        if mime=="application/json": data=json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        origin=self.headers.get("Origin","")
        if origin in ORIGINS: self.send_header("Access-Control-Allow-Origin",origin)
        self.send_header("Vary","Origin")
        self.send_header("Access-Control-Allow-Headers","Content-Type, X-Staff, X-Participant")
        self.send_header("Access-Control-Allow-Methods","GET, POST, OPTIONS")
        self.end_headers()
        with contextlib.suppress(BrokenPipeError,ConnectionResetError): self.wfile.write(data)
    def do_OPTIONS(self): self.send(200,{})
    def do_GET(self):
        path=urlsplit(self.path).path.strip("/") or "index.html"
        if path in PUBLIC_FILES:
            mime={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".json":"application/json; charset=utf-8"}[Path(path).suffix]
            return self.send(200,(DOCS/path).read_bytes(),mime)
        if path not in ("api/state","api/display","api/mine","api/staff/view"): return self.send(404,{"error":"Unknown page."})
        self.handle_api(path[4:],{})
    def do_POST(self):
        try:
            size=int(self.headers.get("Content-Length","0"))
            require(0<size<=10000 and self.headers.get_content_type()=="application/json","Invalid request.")
            body=json.loads(self.rfile.read(size))
            require(isinstance(body,dict),"Invalid request.")
        except (ValueError,Invalid): return self.send(400,{"error":"Invalid request."})
        path=urlsplit(self.path).path
        if path not in ("/api/submit","/api/branch","/api/staff/open","/api/staff/close","/api/staff/hide","/api/staff/release","/api/staff/coach"):
            return self.send(404,{"error":"Unknown action."})
        self.handle_api(path[5:],body)
    def handle_api(self,path,body):
        staff=hmac.compare_digest(self.headers.get("X-Staff","").encode(), self.server.secret.encode())
        try:
            with contextlib.closing(sqlite3.connect(self.server.db,timeout=15)) as c, c:
                c.execute("BEGIN IMMEDIATE" if self.command=="POST" else "BEGIN")
                if path=="staff/coach":
                    if not staff:raise PermissionError()
                    rid=c.execute("SELECT active FROM control WHERE id=1").fetchone()[0]
                    require(rid and body.get("round")==rid,"The round changed.")
                    n=c.execute("SELECT count(*) FROM response WHERE round=?",(rid,)).fetchone()[0]
                    result=self.server.coach.command(rid,body.get("op"),body.get("counts"),n)
                else:
                    result=action(c,path,body,staff,self.headers.get("X-Participant",""))
                    if path=="staff/open":self.server.coach.reset(body["round"])
                    if path=="staff/view":result["ai"]=self.server.coach.status(result["round"])
            self.send(200,result)
        except PermissionError: self.send(403,{"error":"Enter the staff key from your launcher."})
        except (Invalid,CoachError) as e: self.send(409,{"error":str(e)})
        except sqlite3.Error: self.send(503,{"error":"Room is busy. Please retry."})

class RoomServer(ThreadingHTTPServer):
    request_queue_size=160
    daemon_threads=True

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--data",type=Path,default=Path.home()/"Library/Application Support/MACC7026/classroom")
    parser.add_argument("--bind",default="127.0.0.1")
    parser.add_argument("--port",type=int,default=17026)
    args=parser.parse_args()
    os.umask(0o077)
    db,key=init(args.data)
    server=RoomServer((args.bind,args.port),Handler)
    server.db,server.secret=db,key
    server.coach=Coach(configured_provider())
    server.serve_forever()
