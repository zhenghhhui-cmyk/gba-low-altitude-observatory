"""Guards the published city × year cube and the caliber payload the Industry page reads.

The heavy reconciliation against the V3 four-dimension workbook (企业分类成果3) lives in
scripts/build_industry_cube.py and scripts/validate_industry_cube.py. These tests only use
the committed JSON plus the pure helpers, so they run without the workbooks and fail fast
when a regenerated cube breaks the additivity the slice bar depends on.
"""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public" / "data"
sys.path.insert(0, str(ROOT / "scripts"))

from industry_reclass import _split_multi  # noqa: E402


def load(name: str):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


class SplitRuleTests(unittest.TestCase):
    def test_semicolons_split_but_enumeration_commas_do_not(self) -> None:
        self.assertEqual(_split_multi("低空航空器器材及零部件制造"), ["低空航空器器材及零部件制造"])
        self.assertEqual(_split_multi("010101；010102"), ["010101", "010102"])
        self.assertEqual(_split_multi("010101;010102"), ["010101", "010102"])
        self.assertEqual(_split_multi(""), [])
        self.assertEqual(_split_multi("nan"), [])

    def test_single_label_with_middle_dot_survives(self) -> None:
        self.assertEqual(_split_multi("低空飞行服务保障网、通用机场及配套制造"), ["低空飞行服务保障网、通用机场及配套制造"])


class CubeShapeTests(unittest.TestCase):
    def setUp(self) -> None:
        self.cube = load("industry_cube.json")
        self.layout = self.cube["layout"]
        self.cells = [
            dict(zip(self.layout, values))
            for values in self.cube["cells"]
        ]

    def test_years_cities_and_layout(self) -> None:
        self.assertEqual(self.cube["years"], list(range(2000, 2026)))
        self.assertEqual(len(self.cube["cities"]), 9)
        self.assertEqual(len(self.cube["cells"]), 9 * 26)
        self.assertEqual(len(self.layout), len(set(self.layout)))
        self.assertEqual(set(self.cube["calibers"]), {"broad", "exact"})
        required = {
            "sample", "broad.labeled", "broad.exact", "broad.core", "broad.nonCore", "broad.both",
            "exact.labeled", "exact.core", "exact.nonCore", "exact.both",
        }
        self.assertTrue(required <= set(self.layout), sorted(required - set(self.layout)))
        self.assertFalse(any(name.endswith(".sales") or name == "sales" for name in self.layout))
        self.assertEqual(self.cube["cells"][0].__len__(), len(self.layout))

    def test_every_cell_is_internally_consistent(self) -> None:
        majors = [item["code"] for item in self.cube["taxonomy"]["majors"]]
        chains = self.cube["chains"]
        for cell in self.cells:
            self.assertLessEqual(cell["broad.labeled"], cell["sample"])
            self.assertLessEqual(cell["exact.labeled"], cell["broad.labeled"])
            self.assertEqual(cell["broad.exact"], cell["exact.labeled"])
            for caliber in ("broad", "exact"):
                self.assertEqual(cell[f"{caliber}.core"] + cell[f"{caliber}.nonCore"], cell[f"{caliber}.labeled"], caliber)
                self.assertEqual(cell[f"{caliber}.both"], 0, caliber)
                self.assertEqual(sum(cell[f"{caliber}.chainMain.{chain}"] for chain in chains), cell[f"{caliber}.labeled"])
                self.assertEqual(sum(cell[f"{caliber}.mainMajor.{code}"] for code in majors), cell[f"{caliber}.labeled"])
                self.assertLessEqual(cell[f"{caliber}.lateral"], cell[f"{caliber}.labeled"], caliber)

    def test_slice_totals_match_headline(self) -> None:
        total = lambda measure: sum(cell[measure] for cell in self.cells)  # noqa: E731
        headline = self.cube["headline"]
        self.assertEqual(total("sample"), headline["inScopeEnterpriseCount"])
        self.assertEqual(headline["inScopeEnterpriseCount"], 15358)
        self.assertEqual(total("broad.labeled"), headline["labeledBroadInScope"])
        self.assertEqual(headline["labeledBroadInScope"], 15358)
        self.assertEqual(total("exact.labeled"), headline["labeledExactInScope"])
        self.assertEqual(headline["labeledExactInScope"], 6898)
        self.assertEqual(total("broad.exact"), headline["exactEnterprises"])
        self.assertEqual(headline["exactEnterprises"], 6898)
        self.assertEqual(total("broad.core"), headline["broadCore"])
        self.assertEqual(total("broad.nonCore"), headline["broadNonCore"])
        self.assertEqual(total("broad.both"), headline["broadBoth"])
        self.assertEqual(headline["broadCore"], 10412)
        self.assertEqual(headline["broadNonCore"], 4946)
        self.assertEqual(
            headline["broadMainChain"],
            {"上游": 8637, "中游": 1286, "下游": 706, "横向支撑": 4729},
        )

    def test_cube_agrees_with_aggregate_payload(self) -> None:
        stats = load("industry_statistics.json")
        cube = self.cube["headline"]
        self.assertEqual(set(stats["calibers"]), {"broad", "exact"})
        self.assertEqual(stats["calibers"]["broad"]["labeled"], cube["labeledBroadInScope"])
        self.assertEqual(stats["calibers"]["exact"]["labeled"], cube["labeledExactInScope"])
        self.assertEqual(stats["overlap"]["both"], cube["broadBoth"])
        self.assertEqual(stats["overlap"]["looseBoth"], cube["exactBoth"])
        self.assertEqual(stats["overlap"]["both"], 0)
        self.assertEqual(sum(item["sample"] for item in stats["cityCaliber"].values()), cube["inScopeEnterpriseCount"])
        self.assertEqual(
            sum(item["broadLabeled"] for item in stats["cityCaliber"].values()),
            cube["labeledBroadInScope"],
        )
        self.assertEqual(
            sum(item["exactLabeled"] for item in stats["cityCaliber"].values()),
            cube["labeledExactInScope"],
        )
        self.assertEqual(stats["cityCaliber"]["广州市"]["broadCore"], cube["cityTotals"]["广州市"]["broadCore"])

    def test_payload_caliber_blocks_reconcile(self) -> None:
        stats = load("industry_statistics.json")
        for name, block in stats["calibers"].items():
            self.assertEqual(block["core"] + block["nonCore"], block["labeled"], name)
            self.assertEqual(block["both"], 0, name)
            self.assertEqual(sum(block["chainMain"].values()), block["labeled"], name)
            self.assertGreaterEqual(sum(block["chainPresence"].values()), block["labeled"], name)
        self.assertLess(stats["calibers"]["exact"]["labeled"], stats["calibers"]["broad"]["labeled"])
        self.assertEqual(stats["calibers"]["broad"]["labeled"], 15358)
        self.assertEqual(stats["calibers"]["exact"]["labeled"], 6898)
        self.assertEqual(stats["calibers"]["broad"]["core"], 10412)
        self.assertEqual(stats["calibers"]["broad"]["nonCore"], 4946)

    def test_chain_payload_uses_v3_positions(self) -> None:
        chain = load("chain_statistics.json")
        segments = {item["name"]: item for item in chain["segments"]}
        self.assertEqual(set(segments), {"上游", "中游", "下游", "横向支撑"})
        self.assertEqual({name: item["minorCount"] for name, item in segments.items()},
                         {"上游": 24, "中游": 12, "下游": 12, "横向支撑": 17})
        self.assertEqual({name: item["enterpriseCount"] for name, item in segments.items()},
                         {"上游": 8637, "中游": 1286, "下游": 706, "横向支撑": 4729})
        self.assertEqual(sum(item["enterpriseCount"] for item in chain["segments"]), 15358)


class AggregatePayloadTests(unittest.TestCase):
    def test_overview_population_reconciles(self) -> None:
        overview = load("overview.json")
        self.assertEqual(overview["studyPeriodCount"], 15358)
        self.assertEqual(overview["rawStudyPeriodCount"], 15742)
        excluded = overview["excludedInScope"]
        self.assertEqual(excluded["count"], 384)
        self.assertEqual(sum(row["count"] for row in excluded["breakdown"]), 384)
        self.assertEqual({row["label"]: row["count"] for row in excluded["breakdown"]},
                         {"分支机构": 339, "反低空/玩具模型": 38, "非九市": 7})
        self.assertEqual(sum(overview["cityCount"].values()), 15358)
        self.assertEqual(overview["coreCount"], 10412)
        self.assertEqual(overview["nonCoreCount"], 4946)
        self.assertEqual(overview["chainCounts"],
                         {"上游": 8637, "中游": 1286, "下游": 706, "横向支撑": 4729})

    def test_classification_coverage_block(self) -> None:
        stats = load("industry_statistics.json")
        coverage = stats["classification"]["labelCoverage"]
        self.assertEqual(coverage["labeledEnterprises"], 15358)
        self.assertEqual(coverage["pendingEnterprises"], 0)
        self.assertEqual(coverage["looseLabeledEnterprises"], 6898)
        self.assertAlmostEqual(coverage["looseCoverage"], 0.4491, places=3)
        self.assertEqual(stats["core"]["enterpriseCount"], 10412)
        self.assertEqual(stats["nonCore"]["enterpriseCount"], 4946)


if __name__ == "__main__":
    unittest.main()
