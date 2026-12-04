"""Start a private classroom host, announce the endpoint and open instructor controls."""
import base64
import contextlib
import fcntl
import ipaddress
import json
import os
from pathlib import Path
import platform
import re
import shutil
import signal
import subprocess
import sys
import tarfile
import tempfile
import time
from urllib.request import urlopen
import webbrowser

HERE=Path(__file__).resolve().parent
DATA=Path(os.environ.get("MACC_ROOM_DATA",str(Path.home()/"Library/Application Support/MACC7026/classroom")))
REPO="repos/RayHulala/macc7026-live/contents/docs/room.json"
LOCAL="http://127.0.0.1:17026"

def publish(config):
    old=json.loads(subprocess.check_output(["gh","api",REPO],timeout=45))
    payload={"message":"Update classroom connection","sha":old["sha"],"content":base64.b64encode(json.dumps(config).encode()).decode()}
    subprocess.run(["gh","api","--method","PUT",REPO,"--input","-"],input=json.dumps(payload).encode(),stdout=subprocess.DEVNULL,check=True,timeout=50)

def binary():
    installed=shutil.which("cloudflared")
    if installed:return installed
    path=DATA/"cloudflared"
    if path.exists():return str(path)
    arch="arm64" if platform.machine()=="arm64" else "amd64"
    with tempfile.TemporaryDirectory() as tmp:
        package=Path(tmp)/"cloudflared.tgz"
        subprocess.run(["curl","--fail","--location","--silent","--show-error","--max-time","150",
                        "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-"+arch+".tgz","-o",str(package)],check=True)
        with tarfile.open(package) as tar:
            member=next(m for m in tar if Path(m.name).name=="cloudflared" and m.isfile())
            with tar.extractfile(member) as source, (DATA/"cloudflared.new").open("wb") as dest:shutil.copyfileobj(source,dest)
        (DATA/"cloudflared.new").chmod(0o700)
        (DATA/"cloudflared.new").replace(path)
    return str(path)

def probe(url):
    try:
        with urlopen(url+"/api/state",timeout=3) as res:return "open" in json.load(res)
    except Exception:return False

def lan_endpoint():
    for device in ("en0","en1","en2"):
        result=subprocess.run(["ipconfig","getifaddr",device],capture_output=True,text=True)
        ip=result.stdout.strip()
        try:
            if ipaddress.ip_address(ip).is_private:return "http://"+ip+":17026"
        except ValueError:pass
    return ""

def main():
    os.umask(0o077)
    DATA.mkdir(mode=0o700,parents=True,exist_ok=True)
    lock=(DATA/"running.lock").open("w")
    try:fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError:raise SystemExit("The classroom host is already running.")
    use_lan="--lan" in sys.argv
    bind="0.0.0.0" if use_lan else "127.0.0.1"
    host=subprocess.Popen([sys.executable,str(HERE/"room.py"),"--bind",bind,"--data",str(DATA)])
    tunnel=None
    announced=False
    def stop(*_):raise KeyboardInterrupt()
    signal.signal(signal.SIGTERM,stop)
    try:
        for _ in range(50):
            if host.poll() is not None:raise RuntimeError("Could not start the room on port 17026.")
            if probe(LOCAL):break
            time.sleep(.2)
        else:raise RuntimeError("The classroom service did not start.")
        # Begin each class with voting closed and the projector cleared. Past responses stay on disk.
        from urllib.request import Request
        key=(DATA/"staff.secret").read_text().strip()
        for action in ("close","hide"):
            req=Request(LOCAL+"/api/staff/"+action,data=b"{}",headers={"Content-Type":"application/json","X-Staff":key})
            with urlopen(req,timeout=5):pass
        webbrowser.open(LOCAL+"/?view=staff#key="+key)
        if use_lan:
            endpoint=lan_endpoint()
            if not endpoint:raise RuntimeError("Connect the Mac to classroom Wi-Fi and relaunch.")
            print("Same-Wi-Fi student address:",endpoint,"(direct local HTTP).",flush=True)
        else:
            log=DATA/"connection.log"
            with log.open("w") as out:
                tunnel=subprocess.Popen([binary(),"tunnel","--no-autoupdate","--protocol","http2","--url",LOCAL],stdout=out,stderr=out)
            endpoint=""
            for _ in range(70):
                if tunnel.poll() is not None:break
                match=re.search(r"https://[a-z0-9-]+\.trycloudflare\.com",log.read_text())
                if match and probe(match[0]):
                    endpoint=match[0];break
                time.sleep(1)
            if not endpoint:raise RuntimeError("The internet connection to the classroom could not be established. Try Start-on-Class-WiFi.command on a network that permits devices to reach each other.")
            print("Student connection is reachable:",endpoint,flush=True)
        config={"endpoint":endpoint,"expires":int(time.time())+12*3600}
        try:
            publish(config);announced=True
            print("The fixed slide QR codes will connect after GitHub Pages updates. The direct address above works immediately.",flush=True)
        except Exception as e:print("Could not update the slide QR destination. Use the direct student address above.",type(e).__name__,flush=True)
        print("Keep this Mac awake and this window open. Press Control-C after class.",flush=True)
        while host.poll() is None and (tunnel is None or tunnel.poll() is None):time.sleep(2)
    except KeyboardInterrupt:pass
    finally:
        for p in (tunnel,host):
            if p and p.poll() is None:p.terminate()
        if announced:
            with contextlib.suppress(Exception):publish({"endpoint":""})

if __name__=="__main__":
    try:main()
    except Exception as e:sys.exit(str(e))
