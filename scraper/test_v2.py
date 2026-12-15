"""Pengujian pipeline scraper V2 secara offline (tanpa kredensial atau trafik ke provider)."""
from datetime import date
from decimal import Decimal
import os
from unittest.mock import patch

import config
import extractor
import quota

today = date(2026, 12, 15)
post = {"images": ["a", "b"], "link_ig": "https://www.instagram.com/p/test/"}
item = dict(
    is_open_competition=True,
    nama_lomba="UXathon",
    penyelenggara="Pacil",
    kategori="IT & Tech",
    peserta=["Mahasiswa"],
    poster_slide=2,
    poster_title="UXathon",
    poster_matches=True,
    major_event=True,
    deadline_evidence="5 Januari 2027",
    deadline="2027-01-05",
    details={"penyisihan": "Online", "final": "Offline", "lokasi_final": "Surabaya"},
)


def test_branch():
    with patch.object(config, "PIPELINE_V2", True), patch.dict(os.environ, AUTO_PUBLISH="1"), \
            patch.object(extractor, "_call_vision", return_value=({"lomba": [item]}, "mock")) as vision:
        child = extractor.candidates(post, today)[0][0]
        assert child["issue"] is None and child["data"]["poster_slide"] == 2
        assert child["data"]["details"]["mode"] == "Hybrid"
        assert child["data"]["biaya"] == "Belum diketahui"
        assert child["data"]["details"]["relevance"] == 85
        for bad in (
            {"poster_slide": 0},
            {"poster_slide": 3},
            {"poster_matches": False},
            {"deadline": None},
            {"poster_title": "Acara lain"},
        ):
            vision.return_value = ({"lomba": [{**item, **bad}]}, "mock")
            assert extractor.candidates(post, today)[0][0]["issue"]
        assert extractor.candidates({**post, "incomplete_carousel": True}, today)[2]


def test_allowance():
    with patch.object(quota, "_allowance", return_value=({"startAt": "2026-12-13", "endAt": "2027-01-13"}, Decimal("5"))), \
            patch.object(config, "today_wib", return_value=today), patch.object(quota, "reserve", return_value=True) as reserve, \
            patch.object(config, "CURATED_ACCOUNTS", ["a"]), patch.object(config, "SERPER_API_KEY", "fake"):
        caps = quota.discovery_budget()
        assert sum(caps.values()) == Decimal("0.20")
        assert quota.discovery_budget({"akun", "hashtag"}) == {"serper": caps["serper"]}
        reserve.return_value = False
        assert not quota.discovery_budget()
        try:
            quota.manual_budget(2)
        except RuntimeError:
            pass
        else:
            raise AssertionError("Anggaran terlewati")


if __name__ == "__main__":
    test_branch()
    test_allowance()
    print("V2 offline OK")
