"""Optional private teaching follow-ups. The provider sees authored topics and counts."""
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener, HTTPRedirectHandler

RUBRICS = json.loads((Path(__file__).resolve().parents[1]/"docs/probes.json").read_text())
PROVIDERS = {"tokenplus":"https://api.tokenplus.cn/v1/chat/completions"}
SETTINGS = Path.home()/"Library/Application Support/MACC7026/model-provider"
SERVICE = "MACC7026 TokenPlus"
MODEL = "deepseek/deepseek-v4.1-flash-1017"


class CoachError(Exception):
    pass


def configured_provider():
    if os.environ.get("TOKENPLUS_API_KEY"):
        return "tokenplus"
    try:
        provider=SETTINGS.read_text().strip()
    except OSError:
        return None
    return provider if provider in PROVIDERS else None


def key_for(provider):
    if os.environ.get("TOKENPLUS_API_KEY"):
        return os.environ["TOKENPLUS_API_KEY"]
    try:
        result=subprocess.run(["/usr/bin/security","find-generic-password","-a",provider,"-s",SERVICE,"-w"],
                              capture_output=True,text=True,timeout=15,check=True)
    except (OSError,subprocess.SubprocessError):
        raise CoachError("Keychain access failed. Run Configure-AI-Followups.command on the teaching Mac.") from None
    return result.stdout.strip()


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None


def ask_provider(provider,goal,topics):
    # All strings in goal and topics originate in the bundled teaching rubric.
    task={"teaching_goal":goal,"observed_patterns":topics}
    instruction=("You coach a university ESG case discussion. Ask one short, neutral, concrete follow-up "
                 "that tests an economic mechanism, changes one assumption, or compares two observed patterns. "
                 "Help the teacher elicit the reasoning. Use no names, invented facts, statistics, or quotations. "
                 "Respond in JSON only with question and topics, a list of one or two integer IDs supplied below.")
    # reasoning_effort "none" is TokenPlus's switch for turning reasoning off, so a reply stays short.
    payload={"model":MODEL,"reasoning_effort":"none","temperature":0.3,"max_tokens":170,
             "response_format":{"type":"json_object"},
             "messages":[{"role":"system","content":instruction},{"role":"user","content":json.dumps(task)}]}
    req=Request(PROVIDERS[provider],data=json.dumps(payload).encode(),headers={
        "Authorization":"Bearer "+key_for(provider),"Content-Type":"application/json"})
    try:
        with build_opener(NoRedirect()).open(req,timeout=12) as response:
            raw=json.loads(response.read(65536))
        content=raw["choices"][0]["message"]["content"]
        try:result=json.loads(content)
        except ValueError:result=json.loads(content[content.find("{"):content.rfind("}")+1])  # a model may fence its JSON
        question=result["question"]
        ids=result["topics"]
        allowed={t["id"] for t in topics}
        if not (isinstance(question,str) and 5<=len(question.strip())<=320 and
                isinstance(ids,list) and 1<=len(ids)<=2 and all(type(i) is int and i in allowed for i in ids)):
            raise ValueError()
        return question.strip(),list(dict.fromkeys(ids))
    except HTTPError as e:
        errors={401:"Check the Keychain key.",402:"The TokenPlus account has no credit.",403:"Check API or model access.",429:"The provider rate limit was reached."}
        raise CoachError(f"TokenPlus HTTP {e.code}. "+errors.get(e.code,"Check the model and account status.")) from None
    except (URLError,TimeoutError,OSError):
        raise CoachError("TokenPlus could not be reached in time.") from None
    except (ValueError,KeyError,TypeError,IndexError):
        raise CoachError("The provider returned an unusable question.") from None


class Coach:
    def __init__(self,provider=None,request=ask_provider):
        self.provider=provider
        self.request=request
        self.lock=threading.RLock()
        self.generation=0
        self.running=False
        self.reset("")

    def reset(self,rid):
        with self.lock:
            self.generation+=1
            self.round=rid
            self.enabled=False
            self.signature=""
            self.cache={}
            self.question=""
            self.topics=[]
            self.seconds=None
            self.error=""
            self.last_start=-float("inf")

    def status(self,rid):
        with self.lock:
            same=self.round==rid
            return dict(available=bool(self.provider),enabled=same and self.enabled,pending=same and self.enabled and self.running,
                        signature=self.signature if same else "",question=self.question if same else "",
                        topics=self.topics if same else [],seconds=self.seconds if same else None,error=self.error if same else "")

    def command(self,rid,op,counts,n):
        rubric=RUBRICS.get(rid)
        if not rubric or op not in ("start","pause","retry","update"):
            raise CoachError("Choose a current teaching round.")
        if not isinstance(counts,list) or len(counts)!=len(rubric["rules"]) or any(type(v) is not int or not 0<=v<=n for v in counts):
            raise CoachError("Refresh the teaching patterns.")
        with self.lock:
            if not self.provider:raise CoachError("Run Configure-AI-Followups.command on the teaching Mac first.")
            if self.round!=rid:
                self.reset(rid)
            if op=="pause":
                self.reset(rid)
                return self.status(rid)
            if op=="start":self.enabled=True
            if op=="retry" and self.enabled:self.error="";self.signature=""
            if self.enabled and any(counts) and not self.error:
                self.schedule(rid,rubric,counts)
            return self.status(rid)

    def schedule(self,rid,rubric,counts):
        signature=",".join(str(n if n<3 else 3+int(math.log2(n/3))) for n in counts)
        if signature==self.signature:return
        if signature in self.cache:
            self.signature=signature
            self.question,self.topics,self.seconds=self.cache[signature]
            return
        if self.running or time.monotonic()-self.last_start<10:return
        self.last_start=time.monotonic()
        self.running=True
        self.signature=signature
        # No request-controlled strings or individual records can reach the provider.
        data=[{"id":i,"theme":rule["label"],"count":counts[i],"teaching_probe":rule["question"]}
              for i,rule in enumerate(rubric["rules"]) if counts[i]]
        thread=threading.Thread(target=self.finish,args=(self.generation,signature,rubric["goal"],data),daemon=True)
        thread.start()

    def finish(self,generation,signature,goal,data):
        start=time.monotonic()
        try:
            question,topics=self.request(self.provider,goal,data)
            result=(question,topics,round(time.monotonic()-start,1))
            error=""
        except Exception as e:
            result=None
            error=str(e) if isinstance(e,CoachError) else "The model request failed."
        with self.lock:
            self.running=False
            if generation!=self.generation:return
            if result:self.cache[signature]=result
            if signature==self.signature:
                self.error=error
                if result:self.question,self.topics,self.seconds=result


def configure():
    provider="tokenplus"
    print("TokenPlus for MACC7026 · teaching Mac setup")
    print("Model:",MODEL)
    if not os.environ.get("TOKENPLUS_API_KEY"):
        print("Enter the TokenPlus API key at the hidden Keychain password prompt.",flush=True)
        subprocess.run(["/usr/bin/security","add-generic-password","-U","-a",provider,"-s",SERVICE,"-w"],check=True)
    print("Testing a follow-up with fictional class counts…",flush=True)
    start=time.monotonic()
    rubric=RUBRICS["blackrock-open"]
    question,_=ask_provider(provider,rubric["goal"],[{"id":i,"theme":r["label"],"count":4,"teaching_probe":r["question"]}
                                                    for i,r in enumerate(rubric["rules"][:2])])
    SETTINGS.parent.mkdir(parents=True,exist_ok=True)
    SETTINGS.write_text(provider)
    print(f"Ready · model replied in {time.monotonic()-start:.1f} s.\n{question}\nStart or restart the classroom, then choose Start AI follow-ups.")

if __name__=="__main__":
    try:configure()
    except (CoachError,subprocess.SubprocessError,OSError,KeyboardInterrupt) as e:
        sys.exit(str(e) or "Setup interrupted.")
