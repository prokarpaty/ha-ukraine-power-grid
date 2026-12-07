import sys
import unittest
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"custom_components"/"ukraine_grid"))
import provider
import lviv

class ProviderTests(unittest.TestCase):
    def test_regions(self):
        self.assertEqual(len(provider.REGIONS),27)
        self.assertEqual(len(provider.REGION_IDS),27)
    def test_unknown(self):
        self.assertEqual(provider.status({"stale":True}),"unknown")
        self.assertEqual(provider.status({}),"unknown")
    def test_intervals(self):
        today=datetime.now(ZoneInfo("Europe/Kyiv")).date()
        self.assertEqual(provider._intervals({"today":[{"start":"12:00","end":"15:30","kind":"off"}]},today),[(720,930)])
    def test_official_reject_missing(self):
        with self.assertRaises(ValueError):
            lviv.parse_schedule([],datetime.now().date())
    def test_official_complete(self):
        today=datetime.now().date()
        html="Графік погодинних відключень на "+today.strftime("%d.%m.%Y")
        html+="".join(f"<p>Група {g}. 12:00 до 15:30</p>" for g in sorted(lviv.SCHEDULE_GROUPS))
        result=lviv.parse_schedule([{"type":"photo-grafic","menuItems":[{"name":"Today","rawHtml":html}]}],today)
        self.assertEqual(result["groups"]["5.2"],[[720,930]])

    def test_hydra_collection(self):
        today=datetime.now().date()
        html="Графік погодинних відключень на "+today.strftime("%d.%m.%Y")
        html+="".join(f"<p>Група {g}. 12:00 до 15:30</p>" for g in sorted(lviv.SCHEDULE_GROUPS))
        payload={"hydra:member":[{"type":"photo-grafic","menuItems":[{"name":"Today","rawHtml":html}]}]}
        self.assertEqual(lviv.parse_schedule(payload,today)["groups"]["5.2"],[[720,930]])

    def test_invalid_collection(self):
        with self.assertRaises(ValueError):
            lviv.parse_schedule({"unexpected":[]},datetime.now().date())
