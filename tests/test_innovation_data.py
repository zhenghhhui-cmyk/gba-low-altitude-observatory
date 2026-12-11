"""Guards the published innovation payloads.

The heavy reconciliation against the workbook lives in scripts/build_innovation_data.py
and scripts/validate_innovation_data.py. These tests assert the invariants that the
front-end relies on, using only the committed JSON, so they run without the workbook.
"""

from __future__ import annotations

import json
import unittest
from collections import Counter
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "public" / "data" / "innovation"


def load(name: str):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


class InnovationDataTests(unittest.TestCase):
    def test_headline_counts_reconcile(self) -> None:
        kpis = load("overview.json")["kpis"]
        self.assertEqual(kpis["screenedCandidates"], 769)
        self.assertEqual(kpis["highConfidence"], 576)
        self.assertEqual(kpis["potentiallyRelevant"], 120)
        self.assertEqual(kpis["productDesigns"], 73)
        self.assertEqual(kpis["highConfidence"] + kpis["potentiallyRelevant"] + kpis["productDesigns"], kpis["screenedCandidates"])
        self.assertEqual(kpis["cityDedupSum"] - kpis["screenedCandidates"], kpis["crossCityPatents"])

    def test_annual_series_sums_to_headline(self) -> None:
        years = load("annual.json")["years"]
        self.assertEqual(len(years), 26)
        self.assertEqual(sum(row["candidates"] for row in years), 769)
        self.assertEqual(sum(row["a"] for row in years), 576)
        self.assertEqual(sum(row["invention"] for row in years), 391)
        self.assertEqual(sum(row["utility"] for row in years), 305)
        self.assertTrue(all(row["a"] + row["b"] + row["c"] == row["candidates"] for row in years))
        self.assertEqual(years[-1]["cumulativeA"], 576)
        self.assertTrue(all(row["candidates"] == 0 for row in years if row["year"] < 2014))

    def test_city_and_enterprise_counts(self) -> None:
        cities = load("city_summary.json")["cities"]
        self.assertEqual(len(cities), 9)
        self.assertEqual(sum(item["candidates"] for item in cities), 773)
        enterprises = load("enterprises.json")["enterprises"]
        self.assertEqual(len(enterprises), 68)
        self.assertEqual(sum(item["links"] for item in enterprises), 820)

    def test_patents_are_unique_and_tiered(self) -> None:
        patents = load("patents.json")["patents"]
        self.assertEqual(len(patents), 769)
        self.assertEqual(len({item["id"] for item in patents}), 769)
        tiers = Counter(item["tier"] for item in patents)
        self.assertEqual((tiers["A"], tiers["B"], tiers["C"]), (576, 120, 73))
        self.assertEqual(sum(len(item["enterprises"]) for item in patents), 820)
        self.assertEqual(sum(1 for item in patents if len(item["cities"]) > 1), 4)

    def test_no_restricted_fields_are_published(self) -> None:
        # Keys only: the payloads legitimately *describe* which fields stay private,
        # so a raw substring scan would flag its own disclosure note.
        forbidden = ("统一社会信用代码", "法定代表人", "摘要文本", "主权项内容", "目标企业ID", "企业ID")

        def walk(node) -> None:
            if isinstance(node, dict):
                for key, value in node.items():
                    for bad in forbidden:
                        self.assertNotIn(bad, str(key))
                    walk(value)
            elif isinstance(node, list):
                for item in node[:50]:
                    walk(item)

        for name in ("patents.json", "enterprises.json", "enterprise_patents.json", "collaboration.json"):
            walk(load(name))


if __name__ == "__main__":
    unittest.main()
