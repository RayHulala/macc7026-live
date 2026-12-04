import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1] / "host"))
from room import Invalid, action, aggregate, init
from casework import ROLES


class CaseRounds(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        database, _ = init(Path(work.name))
        self.db = sqlite3.connect(database)
        self.addCleanup(self.db.close)

    def call(self, path, body=None, person=1):
        with self.db:
            return action(self.db, path, body or {}, path.startswith("staff/"), format(person, "048x"))

    def vote(self, rid, person, **values):
        return self.call("submit", {"round":rid, "values":values, "name":"Private student"}, person)

    def open(self, rid):
        self.call("staff/open", {"round":rid})

    def test_one_ballot_per_role_and_group(self):
        ranks = {"rank"+str(i):role for i,role in enumerate(ROLES,1)}
        self.open("mlf-rank")
        with self.assertRaises(Invalid):
            self.vote("mlf-rank", 5, team="A", reason="Reason", **{**ranks,"rank5":ROLES[0]})
        self.vote("mlf-rank", 1, team="A", reason="Reason", **ranks)
        with self.assertRaises(Invalid):
            self.vote("mlf-rank", 2, team="a", reason="Reason", **ranks)
        self.open("mlf-vote")
        ballot = dict(team="a", role=ROLES[0], decision="Retain", reason="Concession")
        with self.assertRaises(Invalid):
            self.vote("mlf-vote", 1, **ballot)
        self.vote("mlf-vote", 2, **ballot)
        self.vote("mlf-vote", 2, **ballot)
        with self.assertRaises(Invalid):
            self.vote("mlf-vote", 3, **ballot)
        result = aggregate(self.db,"mlf-vote")
        self.assertEqual(result["case"]["tables"][0]["rows"], [["A",ROLES[0],1,0,4]])
        self.assertEqual(result["case"]["value"],"1 / 1")

    def test_green_bond_with_linked_manual_and_missing_scores(self):
        self.open("apple-rating")
        self.vote("apple-rating", 1, facility="5", supply="2", weight="40", reason="Scope", limit="Boundary")
        self.assertEqual(self.call("mine")["ownRating"]["score"], 3.2)
        self.open("apple-bond")
        self.assertEqual(self.call("mine")["priorRating"]["score"], 3.2)
        self.assertNotIn("priorRating",self.call("mine", person=2))
        data = dict(benchmark="Benchmark", conventional="3.125", reason="Reason", alternative="Term")
        for person,green,reported in [(1,"3.100","5"),(2,"3.140","4.20"),(3,"3.125","")]:
            self.vote("apple-bond",person,green=green,reportedScore=reported,**data)
        rows = self.call("staff/view")["rows"]
        self.assertEqual([r["rating"] for r in rows],[3.2,4.2,None])
        self.assertEqual([r["spread"] for r in rows],[2.5,-1.5,0])
        self.call("staff/close")
        self.call("staff/release",{"round":"apple-bond","quotes":["Reason"]})
        result = self.call("display")
        self.assertEqual(result["n"],3)
        self.assertEqual(result["case"]["tables"][0]["rows"],[["1 to <3",0,"—"],["3 to <4",1,2.5],["4 to 5",1,-1.5]])
        self.assertNotIn("Private student",str(result))
