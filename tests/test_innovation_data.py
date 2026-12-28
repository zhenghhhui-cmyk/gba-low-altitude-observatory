"""Guards the published innovation payloads (2026-12-28-V2 口径).

The heavy reconciliation against the workbooks lives in
scripts/build_innovation_data.py and scripts/validate_innovation_data.py.
These tests assert the invariants that the front-end relies on, using only the
committed JSON, so they run without the workbooks.
"""

from __future__ import annotations

import json
import re
import unittest
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public" / "data" / "innovation"
REPORT = ROOT / "reports" / "INNOVATION_DATA_CHECK.md"

CITIES = ["广州", "深圳", "珠海", "佛山", "东莞", "中山", "惠州", "江门", "肇庆"]
CITY_LOW = {
    "深圳": 2738,
    "广州": 1196,
    "珠海": 311,
    "佛山": 160,
    "东莞": 107,
    "中山": 68,
    "惠州": 44,
    "江门": 17,
    "肇庆": 2,
}
OBSOLETE_FILES = ("screening.json", "patent_types.json", "technology_domains.json")
PAYLOAD_FILES = (
    "overview.json",
    "annual.json",
    "city_summary.json",
    "city_annual.json",
    "technology.json",
    "enterprises.json",
    "patent_enterprises.json",
    "enterprise_patents.json",
    "collaboration.json",
    "patents.json",
)


def load(name: str):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def walk_strings(node, path=()):
    if isinstance(node, dict):
        for key, value in node.items():
            yield from walk_strings(value, path + (key,))
    elif isinstance(node, list):
        for index, item in enumerate(node):
            yield from walk_strings(item, path + (index,))
    elif isinstance(node, str):
        yield path, node


def walk_keys(node):
    if isinstance(node, dict):
        for key, value in node.items():
            yield key
            yield from walk_keys(value)
    elif isinstance(node, list):
        for item in node:
            yield from walk_keys(item)


class InnovationDataTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.overview = load("overview.json")
        cls.patents_payload = load("patents.json")
        cls.patents = cls.patents_payload["patents"]
        cls.tech = load("technology.json")
        cls.enterprises = load("enterprises.json")
        cls.patent_enterprises = load("patent_enterprises.json")

    # ---- 口径与总量 ---------------------------------------------------------
    def test_scope_reconciles_nine_plus_non_nine(self) -> None:
        scope = self.overview["scope"]
        nine, full, non_nine = scope["nine"], scope["full"], scope["nonNine"]
        self.assertEqual(scope["primary"], "珠三角九市")
        self.assertEqual(scope["cities"], CITIES)
        for key in ("enterprises", "patentEnterprises", "allPatents", "allLinks", "lowPatents", "lowLinks", "lowEnterprises"):
            self.assertEqual(nine[key] + non_nine[key], full[key], key)
        self.assertEqual(full["lowPatents"], 4672)
        self.assertEqual(full["lowLinks"], 4685)
        self.assertEqual(full["lowEnterprises"], 643)
        self.assertEqual(full["allPatents"], 65093)
        self.assertEqual(full["allLinks"], 65135)
        self.assertEqual(full["patentEnterprises"], 2094)
        self.assertEqual(nine["lowPatents"], 4643)
        self.assertEqual(nine["lowLinks"], 4656)
        self.assertEqual(non_nine["lowPatents"], 29)
        self.assertEqual(nine["allPatents"], 65012)
        self.assertEqual(nine["lowEnterprises"], 641)
        self.assertEqual(nine["patentEnterprises"], 2090)

    def test_non_nine_cities_and_disclosure(self) -> None:
        non_nine = self.overview["scope"]["nonNine"]
        cities = {item["city"]: item for item in non_nine["cities"]}
        self.assertEqual(sorted(cities), sorted(["杭州", "合肥", "韶关", "湘潭", "武汉", "云浮", "清远"]))
        self.assertEqual(cities["杭州"]["lowPatents"], 28)
        self.assertEqual(cities["合肥"]["lowPatents"], 1)
        self.assertEqual(sum(item["enterprises"] for item in cities.values()), 7)
        self.assertEqual(sum(item["allPatents"] for item in cities.values()), 81)
        self.assertEqual(non_nine["enterprises"], 7)

    def test_kpis_match_scope(self) -> None:
        kpis = self.overview["kpis"]
        scope = self.overview["scope"]
        for key, value in kpis["nine"].items():
            self.assertEqual(value, scope["nine"][key], key)
        for key, value in kpis["full"].items():
            self.assertEqual(value, scope["full"][key], key)
        self.assertEqual(kpis["nine"]["lowPatents"], 4643)
        self.assertEqual(kpis["nine"]["corePatents"], 2899)
        self.assertEqual(kpis["nine"]["supportPatents"], 1744)
        self.assertEqual(kpis["full"]["corePatents"], 2904)
        self.assertEqual(kpis["full"]["supportPatents"], 1768)
        self.assertEqual(kpis["full"]["lowPatents"], 4672)
        self.assertEqual(kpis["full"]["lowLinks"], 4685)

    def test_metadata(self) -> None:
        meta = self.overview["meta"]
        self.assertEqual(meta["dataVersion"], "2026-12-28-V2")
        self.assertEqual(meta["scriptVersion"], "2.0.0")
        self.assertEqual(meta["techRuleVersion"], "LOWALT-TECH-1.0")
        self.assertEqual(meta["identificationMethod"], "组合文本证据及IPC/CPC候选辅助")
        self.assertEqual(meta["verificationStatus"], "规则分级")
        self.assertEqual((meta["studyPeriod"]["startYear"], meta["studyPeriod"]["endYear"]), (2000, 2025))
        self.assertEqual((meta["observedRange"]["low"]["startYear"], meta["observedRange"]["low"]["endYear"]), (2009, 2025))
        self.assertEqual(len(meta["sourceFiles"]), 4)
        self.assertEqual({item["key"] for item in meta["sourceFiles"]}, {"lowPatents", "lowEnterprises", "allPatents", "allEnterprises"})

    def test_excluded_counts(self) -> None:
        excluded = self.overview["excluded"]
        self.assertEqual(excluded["bPendingLowLinks"], 569)
        self.assertEqual(excluded["bPendingAllLinks"], 16147)
        self.assertEqual(excluded["techCPendingPatents"], 12925)
        self.assertTrue(all(isinstance(note, str) and note for note in excluded["notes"]))

    # ---- 组成恒等式 ---------------------------------------------------------
    def test_composition_identities(self) -> None:
        comp = self.overview["composition"]
        level = comp["level"]
        self.assertEqual((level["patent"]["core"], level["patent"]["support"], level["link"]["core"], level["link"]["support"]), (2904, 1768, 2908, 1777))
        self.assertEqual(level["patent"]["core"] + level["patent"]["support"], 4672)
        self.assertEqual(level["link"]["core"] + level["link"]["support"], 4685)
        self.assertEqual(level["link"]["core"] + level["link"]["support"] - 4672, 13)
        self.assertEqual(level["link"]["core"] - level["patent"]["core"], 4)
        self.assertEqual(level["link"]["support"] - level["patent"]["support"], 9)

        types = comp["type"]
        self.assertEqual(sum(types["patent"].values()), 4672)
        self.assertEqual(sum(types["link"].values()), 4685)
        self.assertEqual((types["patent"]["inventionApply"], types["patent"]["inventionGrant"], types["patent"]["utility"], types["patent"]["design"]), (1509, 854, 2309, 0))
        self.assertEqual((types["link"]["inventionApply"], types["link"]["inventionGrant"], types["link"]["utility"], types["link"]["design"]), (1509, 867, 2309, 0))

        granted = comp["granted"]
        self.assertEqual(granted["patent"]["yes"] + granted["patent"]["no"], 4672)
        self.assertEqual(granted["patent"]["yes"], 3260)
        self.assertEqual(granted["link"]["yes"], 3273)
        self.assertEqual(granted["link"]["yes"] + granted["link"]["no"], 4685)

        ipc = comp["ipcHit"]
        self.assertEqual(ipc["patent"]["yes"] + ipc["patent"]["no"], 4672)
        self.assertEqual(ipc["patent"]["yes"], 3704)
        self.assertEqual(ipc["link"]["yes"], 3714)
        self.assertEqual(ipc["link"]["yes"] + ipc["link"]["no"], 4685)

        major = comp["major"]
        self.assertEqual(major["patent"], {"飞行器技术": 2904, "运行与支撑技术": 953, "任务应用技术": 815})
        self.assertEqual(major["link"], {"飞行器技术": 2908, "运行与支撑技术": 958, "任务应用技术": 819})

        all_patents = comp["allPatents"]["patent"]
        self.assertEqual(all_patents["total"], 65093)
        self.assertEqual(
            all_patents["inventionApply"] + all_patents["inventionGrant"] + all_patents["utility"] + all_patents["design"],
            all_patents["total"],
        )
        self.assertEqual((all_patents["inventionApply"], all_patents["inventionGrant"], all_patents["utility"], all_patents["design"]), (19026, 10124, 25190, 10753))

    def test_other_tags(self) -> None:
        tags = self.tech["otherTags"]
        self.assertEqual(tags["patents"], 2082)
        self.assertEqual(tags["labels"], 2827)
        self.assertEqual(len(tags["rows"]), 13)
        self.assertEqual(len({row["code"] for row in tags["rows"]}), 13)
        self.assertEqual(sum(row["count"] for row in tags["rows"]), 2827)
        self.assertEqual(tags["rows"][0], {"code": "01.02.01", "name": "飞行推进", "major": "飞行器技术", "count": 682})

    # ---- 年度与城市 ---------------------------------------------------------
    def test_annual_series_sums_to_headline(self) -> None:
        payload = load("annual.json")
        years = payload["years"]
        self.assertEqual(len(years), 26)
        self.assertEqual((years[0]["year"], years[-1]["year"]), (2000, 2025))
        sums = {key: sum(row[key] for row in years) for key in years[0] if key != "year"}
        self.assertEqual(sums["all"], 65012)
        self.assertEqual((sums["allInventionApply"], sums["allInventionGrant"], sums["allUtility"], sums["allDesign"]), (19007, 10111, 25144, 10750))
        self.assertEqual(sums["low"], 4643)
        self.assertEqual((sums["core"], sums["support"]), (2899, 1744))
        self.assertEqual((sums["inventionApply"], sums["inventionGrant"], sums["utility"]), (1502, 848, 2293))
        self.assertEqual((sums["invention"], sums["granted"], sums["ipcHit"]), (2350, 3238, 3683))
        self.assertEqual(years[-1]["cumulativeLow"], 4643)
        self.assertEqual(years[-1]["cumulativeAll"], 65012)
        self.assertTrue(all(row["all"] == row["allInvention"] + row["allUtility"] + row["allDesign"] for row in years))
        self.assertTrue(all(row["low"] == row["core"] + row["support"] for row in years))
        self.assertTrue(all(row["invention"] == row["inventionApply"] + row["inventionGrant"] for row in years))
        self.assertTrue(all(row["low"] <= row["all"] for row in years))

    def test_city_summary(self) -> None:
        payload = load("city_summary.json")
        cities = payload["cities"]
        self.assertEqual([item["city"] for item in cities], CITIES)
        self.assertEqual({item["city"]: item["low"] for item in cities}, CITY_LOW)
        for key, expected in (("low", 4643), ("core", 2899), ("support", 1744), ("links", 4656), ("all", 65012), ("granted", 3238), ("ipcHit", 3683), ("lowEnterprises", 641), ("allEnterprises", 2090)):
            self.assertEqual(sum(item[key] for item in cities), expected, key)
        for item in cities:
            self.assertEqual(item["low"], item["core"] + item["support"], item["city"])
            self.assertEqual(item["invention"], item["inventionApply"] + item["inventionGrant"], item["city"])
            self.assertEqual(item["low"], item["invention"] + item["utility"], item["city"])
        by_city = {item["city"]: item for item in cities}
        self.assertEqual(by_city["深圳"]["links"] - by_city["深圳"]["low"], 12)
        self.assertEqual(by_city["佛山"]["links"] - by_city["佛山"]["low"], 1)
        self.assertTrue(all(item["links"] == item["low"] for item in cities if item["city"] not in ("深圳", "佛山")))
        non_nine = payload["nonNine"]
        self.assertEqual((non_nine["enterprises"], non_nine["lowPatents"], non_nine["allPatents"]), (7, 29, 81))

    def test_city_annual(self) -> None:
        payload = load("city_annual.json")
        city_summary = {item["city"]: item for item in load("city_summary.json")["cities"]}
        years = payload["years"]
        self.assertEqual(len(years), 26)
        self.assertEqual(list(payload["cities"]), CITIES)
        for city, rows in payload["cities"].items():
            self.assertEqual(len(rows), 26)
            self.assertEqual([row["year"] for row in rows], years)
            self.assertEqual(sum(row["low"] for row in rows), city_summary[city]["low"], city)
            self.assertEqual(sum(row["all"] for row in rows), city_summary[city]["all"], city)
            self.assertEqual(sum(row["core"] for row in rows), city_summary[city]["core"], city)
            self.assertEqual(sum(row["support"] for row in rows), city_summary[city]["support"], city)
            self.assertTrue(all(row["low"] == row["core"] + row["support"] for row in rows), city)
        for index in range(26):
            self.assertEqual(sum(payload["cities"][city][index]["low"] for city in CITIES), load("annual.json")["years"][index]["low"])

    # ---- 技术分类 -----------------------------------------------------------
    def test_technology_taxonomy(self) -> None:
        major = self.tech["major"]
        mid = self.tech["mid"]
        minor = self.tech["minor"]
        catalog = self.tech["catalog"]
        self.assertEqual([item["name"] for item in major], ["飞行器技术", "运行与支撑技术", "任务应用技术"])
        self.assertEqual([item["patent"] for item in major], [2904, 953, 815])
        self.assertEqual(sum(item["patent"] for item in major), 4672)
        self.assertEqual(sum(item["links"] for item in major), 4685)
        self.assertEqual((major[0]["core"], major[0]["support"]), (2904, 0))
        self.assertTrue(all(item["core"] == 0 and item["support"] == item["patent"] for item in major[1:]))
        self.assertEqual(len(mid), 11)
        self.assertEqual(sum(item["patent"] for item in mid), 4672)
        self.assertEqual(len(minor), 13)
        self.assertEqual(sum(item["patent"] for item in minor), 4672)
        self.assertEqual(sum(item["links"] for item in minor), 4685)
        self.assertEqual((sum(item["core"] for item in minor), sum(item["support"] for item in minor)), (2904, 1768))
        self.assertEqual(len(catalog), 13)
        code_map = {item["code"]: (item["major"], item["mid"], item["minor"]) for item in catalog}
        for item in minor:
            self.assertEqual(code_map[item["code"]], (item["major"], item["mid"], item["name"]))
        self.assertEqual(Counter(item["major"] for item in minor), Counter({"飞行器技术": 6, "运行与支撑技术": 5, "任务应用技术": 2}))
        self.assertEqual(sum(row["count"] for row in self.tech["otherTags"]["rows"]), 2827)

    def test_city_major_matrix(self) -> None:
        matrix = self.tech["cityMajor"]
        city_summary = {item["city"]: item for item in load("city_summary.json")["cities"]}
        self.assertEqual(set(matrix), set(CITIES))
        majors = {"飞行器技术", "运行与支撑技术", "任务应用技术"}
        for city, row in matrix.items():
            self.assertTrue(set(row) <= majors and row, city)
            self.assertTrue(all(value > 0 for value in row.values()), city)
            self.assertEqual(sum(row.values()), city_summary[city]["low"], city)
        # cityMajor 为九市口径（专利级）：飞行器 = 九市核心 2,899，运行 930 + 任务 814 = 九市支撑 1,744。
        for name, expected in (("飞行器技术", 2899), ("运行与支撑技术", 930), ("任务应用技术", 814)):
            self.assertEqual(sum(matrix[city].get(name, 0) for city in CITIES), expected, name)
        self.assertEqual(sum(sum(row.values()) for row in matrix.values()), 4643)

    # ---- 企业 ---------------------------------------------------------------
    def test_enterprise_ranking(self) -> None:
        rows = self.enterprises["enterprises"]
        self.assertEqual(self.enterprises["count"], 643)
        self.assertEqual(self.enterprises["nineCount"], 641)
        self.assertEqual(self.enterprises["withCore"], 475)
        self.assertEqual(len(rows), 643)
        self.assertEqual(sum(row["low"] for row in rows), 4685)
        self.assertEqual(sum(row["all"] for row in rows), 41350)
        self.assertEqual((sum(row["core"] for row in rows), sum(row["support"] for row in rows)), (2908, 1777))
        self.assertEqual(sum(1 for row in rows if row["core"] > 0), 475)
        self.assertEqual(sum(row["bPending"] for row in rows), 389)
        self.assertEqual(sum(1 for row in rows if row["nine"]), 641)
        self.assertEqual(len({row["name"] for row in rows}), 643)
        top = rows[0]
        self.assertEqual(top["name"], "深圳市大疆创新科技有限公司")
        self.assertEqual((top["city"], top["low"], top["all"], top["core"], top["support"]), ("深圳", 682, 7410, 456, 226))
        self.assertEqual(rows[1]["low"], 389)
        self.assertTrue(all(rows[i]["low"] >= rows[i + 1]["low"] for i in range(len(rows) - 1)))
        for row in rows:
            self.assertEqual(row["low"], row["core"] + row["support"], row["name"])
            self.assertEqual(row["low"], row["lowInvention"] + row["lowUtility"], row["name"])

    def test_attribute_distributions(self) -> None:
        attributes = self.enterprises["attributes"]
        self.assertEqual(attributes["populations"]["low"]["count"], 643)
        self.assertEqual(attributes["populations"]["all"]["count"], 15742)
        for population, total in (("low", 643), ("all", 15742)):
            for field in ("scale", "status", "four", "chain"):
                rows = attributes[population][field]
                self.assertEqual(sum(item["count"] for item in rows), total, f"{population}.{field}")
                self.assertEqual(len({item["name"] for item in rows}), len(rows))
        low_scale = {item["name"]: item["count"] for item in attributes["low"]["scale"]}
        self.assertEqual(low_scale, {"大型": 14, "中型": 65, "小型": 295, "微型": 268, "未标注": 1})
        all_scale = {item["name"]: item["count"] for item in attributes["all"]["scale"]}
        self.assertEqual(all_scale["未标注"], 363)
        self.assertEqual(all_scale["微型"], 10086)
        low_four = {item["name"]: item["count"] for item in attributes["low"]["four"]}
        self.assertEqual(low_four["低空制造业"], 309)
        self.assertEqual(low_four["待判定"], 201)

    def test_all_patent_enterprises(self) -> None:
        payload = load("patent_enterprises.json")
        rows = payload["enterprises"]
        self.assertEqual((payload["count"], payload["nineCount"], len(rows)), (2094, 2090, 2094))
        self.assertEqual(sum(row["all"] for row in rows), 65135)
        self.assertEqual((sum(row["invention"] for row in rows), sum(row["utility"] for row in rows), sum(row["design"] for row in rows)), (29192, 25190, 10753))
        self.assertEqual(sum(row["bPending"] for row in rows), 6089)
        self.assertEqual(len({row["name"] for row in rows}), 2094)
        self.assertEqual(rows[0]["all"], 7410)
        self.assertTrue(all(rows[i]["all"] >= rows[i + 1]["all"] for i in range(len(rows) - 1)))
        self.assertTrue(all(row["invention"] + row["utility"] + row["design"] == row["all"] for row in rows))
        self.assertTrue(all(0 <= row["invGranted"] <= row["invention"] for row in rows))

    def test_enterprise_patent_index(self) -> None:
        payload = load("enterprise_patents.json")
        index = payload["byEnterprise"]
        names = {row["name"] for row in self.enterprises["enterprises"]}
        self.assertEqual((payload["count"], payload["links"]), (643, 4685))
        self.assertEqual(set(index), names)
        self.assertEqual(sum(len(ids) for ids in index.values()), 4685)
        patent_ids = {row["id"] for row in self.patents}
        self.assertTrue(all(pid in patent_ids for ids in index.values() for pid in ids))
        for name, ids in index.items():
            self.assertEqual(len(ids), len(set(ids)), name)
        self.assertEqual(len(index["深圳市大疆创新科技有限公司"]), 682)

    # ---- 共同申请 -----------------------------------------------------------
    def test_collaboration(self) -> None:
        collab = load("collaboration.json")
        low, every = collab["low"], collab["all"]
        self.assertEqual((low["doublePatents"], low["extraLinks"], low["crossCityPatents"], low["sameCityPatents"]), (13, 13, 0, 13))
        self.assertEqual((low["patentLevel"], low["linkLevel"]), (4672, 4685))
        self.assertEqual((every["doublePatents"], every["extraLinks"], every["crossCityPatents"], every["sameCityPatents"]), (42, 42, 0, 42))
        self.assertEqual((every["patentLevel"], every["linkLevel"]), (65093, 65135))
        self.assertEqual(len(low["patents"]), 13)
        self.assertEqual(len(every["patents"]), 42)
        self.assertTrue(all(len(item["enterprises"]) == 2 for item in low["patents"]))
        self.assertTrue(all(len(item["enterprises"]) == 2 for item in every["patents"]))
        self.assertEqual(len({item["id"] for item in low["patents"]}), 13)
        self.assertEqual(len({item["id"] for item in every["patents"]}), 42)
        low_patent_ids = {row["id"] for row in self.patents if len(row["enterprises"]) == 2}
        self.assertEqual({item["id"] for item in low["patents"]}, low_patent_ids)
        self.assertEqual({item["level"] for item in low["patents"]}, {"核心", "支撑"})
        self.assertTrue(all("level" not in item for item in every["patents"]))
        self.assertEqual(sum(item["patents"] for item in low["cityCombos"]), 13)
        self.assertEqual({item["city"]: item["patents"] for item in low["cityCombos"]}, {"深圳": 12, "佛山": 1})
        self.assertEqual({item["city"]: item["patents"] for item in every["cityCombos"]}, {"深圳": 40, "佛山": 1, "广州": 1})
        self.assertEqual(sum(item["patents"] for item in low["enterpriseEdges"]), 13)
        self.assertEqual(sum(item["patents"] for item in every["enterpriseEdges"]), 42)
        self.assertEqual(len(low["enterpriseEdges"]), 3)
        self.assertEqual(len(every["enterpriseEdges"]), 4)
        self.assertEqual((low["enterpriseEdges"][0]["patents"], low["enterpriseEdges"][0]["city"]), (11, "深圳"))

    # ---- 专利列表与详情分片 -------------------------------------------------
    def test_patent_list_invariants(self) -> None:
        payload = self.patents_payload
        patents = self.patents
        self.assertEqual((payload["count"], payload["nineCount"], len(patents)), (4672, 4643, 4672))
        self.assertEqual(len({item["id"] for item in patents}), 4672)
        self.assertEqual({item["level"] for item in patents}, {"核心", "支撑"})
        self.assertEqual(Counter(item["level"] for item in patents), Counter({"核心": 2904, "支撑": 1768}))
        self.assertEqual(Counter(item["type"] for item in patents), Counter({"实用新型": 2309, "发明申请": 1509, "发明授权": 854}))
        self.assertEqual(sum(len(item["enterprises"]) for item in patents), 4685)
        self.assertEqual(sum(1 for item in patents if len(item["enterprises"]) == 2), 13)
        self.assertNotIn("外观设计", {item["type"] for item in patents})
        cities = Counter(item["city"] for item in patents)
        self.assertEqual({city: cities[city] for city in CITIES}, CITY_LOW)
        self.assertEqual((cities["杭州"], cities["合肥"], cities["武汉"]), (28, 1, 0))
        self.assertEqual(sum(1 for item in patents if item["nine"]), 4643)
        self.assertTrue(all(item["nine"] == (item["city"] in CITIES) for item in patents))
        self.assertEqual((min(item["year"] for item in patents), max(item["year"] for item in patents)), (2009, 2025))
        self.assertEqual(sum(1 for item in patents if item["granted"]), 3260)
        self.assertEqual(sum(1 for item in patents if item["ipcHit"]), 3704)
        catalog = {row["code"]: row for row in payload["catalog"]}
        self.assertEqual(len(catalog), 13)
        self.assertTrue(all(item["code"] in catalog for item in patents))
        self.assertEqual(Counter(catalog[item["code"]]["major"] for item in patents), Counter({"飞行器技术": 2904, "运行与支撑技术": 953, "任务应用技术": 815}))
        self.assertTrue(all(0 <= item["shard"] < payload["detail"]["shards"] for item in patents))
        self.assertEqual(payload["detail"]["itemCount"], 4672)

    def test_detail_shards(self) -> None:
        payload = self.patents_payload
        shard_files = sorted((DATA / "patent_details").glob("*.json"))
        self.assertEqual(len(shard_files), payload["detail"]["shards"])
        self.assertEqual([path.name for path in shard_files], [f"{index:02d}.json" for index in range(len(shard_files))])
        keys = {"id", "applyDate", "pubNo", "pubDate", "grantNo", "grantDate", "ipcAll", "applicant", "owner", "inventors", "abstract", "claims", "reason", "evidence", "otherTags"}
        details = {}
        for path in shard_files:
            self.assertLessEqual(path.stat().st_size, 1_000_000, path.name)
            items = json.loads(path.read_text(encoding="utf-8"))["items"]
            for item in items:
                self.assertEqual(set(item), keys, item["id"])
                self.assertNotIn(item["id"], details)
                details[item["id"]] = item
        self.assertEqual(set(details), {item["id"] for item in self.patents})
        for item in details.values():
            self.assertTrue(item["abstract"] and item["claims"] and item["reason"] and item["evidence"], item["id"])
            self.assertIsInstance(item["otherTags"], list, item["id"])
            self.assertTrue(all(re.fullmatch(r"\d{2}\.\d{2}\.\d{2}", tag) for tag in item["otherTags"]), item["id"])
        self.assertEqual(sum(1 for item in details.values() if item["otherTags"]), 2082)
        for item in self.patents[:5]:
            self.assertIn(item["id"], details)

    # ---- 体积、遗留文件、敏感字段与旧口径 -----------------------------------
    def test_payload_sizes_and_legacy_files(self) -> None:
        for name in OBSOLETE_FILES:
            self.assertFalse((DATA / name).exists(), name)
        for name in PAYLOAD_FILES:
            self.assertTrue((DATA / name).exists(), name)
            self.assertLessEqual((DATA / name).stat().st_size, 2_000_000, name)
        self.assertLessEqual((DATA / "patents.json").stat().st_size, 1_500_000)
        for path in sorted((DATA / "patent_details").glob("*.json")):
            self.assertLessEqual(path.stat().st_size, 1_000_000, path.name)

    def test_no_restricted_fields_or_credit_codes(self) -> None:
        forbidden_keys = ("统一社会信用代码", "法定代表人", "目标企业ID", "企业ID")
        credit_code = re.compile(r"^[0-9A-Z]{18}$")
        files = list(PAYLOAD_FILES) + [f"patent_details/{index:02d}.json" for index in range(self.patents_payload["detail"]["shards"])]
        for name in files:
            payload = load(name)
            for key in walk_keys(payload):
                for bad in forbidden_keys:
                    self.assertNotIn(bad, str(key), name)
            for path, value in walk_strings(payload):
                self.assertIsNone(credit_code.match(value), f"{name}:{path} looks like a credit code")
                self.assertNotIn("统一社会信用代码", value, f"{name}:{path}")

    def test_no_legacy_wording_or_numbers(self) -> None:
        forbidden_terms = ("初筛", "候选专利", "高置信", "筛选候选", "技术主题", "待复核专利", "A 类技术", "B 类技术")
        files = list(PAYLOAD_FILES) + [f"patent_details/{index:02d}.json" for index in range(self.patents_payload["detail"]["shards"])]
        for name in files:
            payload = load(name)
            for path, value in walk_strings(payload):
                for term in forbidden_terms:
                    self.assertNotIn(term, value, f"{name}@{path}: {term}")
        # 数字类旧口径只在说明性字段里扫描，避免误伤申请号。
        legacy_numbers = ("21,538", "21538", "769 件", "576 件", "120 件", "73 件", "68 家", "820 条", "17,538")
        descriptive = [self.overview["meta"], load("annual.json")["notes"], load("city_summary.json")["notes"], load("collaboration.json")["notes"], load("patents.json")["meta"]]
        for index in range(self.patents_payload["detail"]["shards"]):
            items = load(f"patent_details/{index:02d}.json")["items"]
            descriptive.extend({"reason": item["reason"], "evidence": item["evidence"]} for item in items[:20])
        for node in descriptive:
            for path, value in walk_strings(node):
                for token in legacy_numbers:
                    self.assertNotIn(token, value, f"{path}: {token}")

    def test_validation_report_present(self) -> None:
        self.assertTrue(REPORT.exists())
        text = REPORT.read_text(encoding="utf-8")
        self.assertIn("2026-12-28-V2", text)
        self.assertIn("4,672", text)
        self.assertIn("珠三角九市", text)


if __name__ == "__main__":
    unittest.main()
