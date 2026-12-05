import json
from pathlib import Path
import sys
import threading
import time
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"host"))
import coach


class FollowUps(unittest.TestCase):
    def test_provider_contract(self):
        from io import BytesIO
        sent=[]
        class Client:
            def open(self,req,timeout):
                sent.append((req.full_url,json.loads(req.data)))
                result={"question":"Which cost survives a mandate?","topics":[0]}
                return BytesIO(json.dumps({"choices":[{"message":{"content":json.dumps(result)}}]}).encode())
        topic=[dict(id=0,theme="First mover",count=4)]
        with patch.object(coach,"build_opener",return_value=Client()),patch.object(coach,"key_for",return_value="test"):
            self.assertEqual(coach.ask_provider("tokenplus","Compare incentives.",topic)[1],[0])
        url,body=sent[0]
        self.assertEqual(url,"https://api.tokenplus.cn/v1/chat/completions")
        self.assertEqual(body["model"],coach.MODEL)
        self.assertEqual(body["reasoning_effort"],"none")
        self.assertNotIn("enable_thinking",body)
        self.assertEqual(json.loads(body["messages"][1]["content"])["observed_patterns"],topic)

    def test_fenced_json_is_accepted(self):
        from io import BytesIO
        class Client:
            def open(self,req,timeout):
                fenced="```json\n"+json.dumps({"question":"Which cost survives a mandate?","topics":[0]})+"\n```"
                return BytesIO(json.dumps({"choices":[{"message":{"content":fenced}}]}).encode())
        with patch.object(coach,"build_opener",return_value=Client()),patch.object(coach,"key_for",return_value="test"):
            self.assertEqual(coach.ask_provider("tokenplus","Compare incentives.",[dict(id=0,theme="First mover",count=4)])[0],
                             "Which cost survives a mandate?")

    def test_deduplication_and_round_change(self):
        entered=threading.Event()
        release=threading.Event()
        requests=[]
        def slow(provider,goal,topics):
            requests.append(topics)
            entered.set()
            release.wait(2)
            return "Which cost disappears?",[0]
        model=coach.Coach("tokenplus",slow)
        rid="jetblue-rule"
        model.reset(rid)
        self.assertFalse(model.command(rid,"update",[2,1,0],3)["enabled"])
        self.assertTrue(model.command(rid,"start",[2,1,0],3)["pending"])
        self.assertTrue(entered.wait(1))
        model.command(rid,"update",[2,1,0],3)
        self.assertEqual(len(requests),1)
        self.assertEqual(set(requests[0][0]),{"id","theme","count","teaching_probe"})
        model.reset("blackrock-open")
        release.set()
        for _ in range(100):
            if not model.running:break
            time.sleep(.003)
        self.assertFalse(model.status("blackrock-open")["enabled"])
        self.assertEqual(model.status("blackrock-open")["question"],"")

    def test_retry_and_validation(self):
        def fail(*args):
            raise coach.CoachError("Unavailable.")
        model=coach.Coach("tokenplus",fail)
        rid="jetblue-rule"
        for bad in ([1,0,"some student text"],[4,1,0],[-1,0,2],[True,0,0],{"name":"test"}):
            with self.assertRaises(coach.CoachError):model.command(rid,"start",bad,3)
        model.command(rid,"start",[1,0,0],2)
        for _ in range(100):
            if not model.running:break
            time.sleep(.003)
        self.assertEqual(model.status(rid)["error"],"Unavailable.")
        self.assertFalse(model.command(rid,"pause",[1,0,0],2)["enabled"])
