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
        groups = {
            "size": ("large", "medium", "small", "micro", "unknown"),
            "insured": ("zero", "1_9", "10_99", "100_299", "300plus", "missing"),
            "age": ("0_3", "4_5", "6_10", "11plus"),
            "status": ("active", "dereg", "revoked", "cancelled", "other"),
        }
        group_required = {
            f"{caliber}.{group}.{key}"
            for caliber in ("broad", "exact") for group, keys in groups.items() for key in keys
        }
        self.assertTrue(group_required <= set(self.layout), sorted(group_required - set(self.layout)))
        self.assertEqual(len(self.layout), 274)

    def test_subject_attribute_groups_close_to_labeled(self) -> None:
        groups = {
            "size": ("large", "medium", "small", "micro", "unknown"),
            "insured": ("zero", "1_9", "10_99", "100_299", "300plus", "missing"),
            "age": ("0_3", "4_5", "6_10", "11plus"),
            "status": ("active", "dereg", "revoked", "cancelled", "other"),
        }
        for cell in self.cells:
            for caliber in ("broad", "exact"):
                for group, keys in groups.items():
                    self.assertEqual(
                        sum(cell[f"{caliber}.{group}.{key}"] for key in keys),
                        cell[f"{caliber}.labeled"],
                        f"{caliber}.{group}",
                    )
        total = lambda measure: sum(cell[measure] for cell in self.cells)  # noqa: E731
        headline = self.cube["headline"]
        self.assertEqual([total(f"broad.size.{key}") for key in groups["size"]], [36, 818, 4431, 10049, 24])
        self.assertEqual([total(f"broad.insured.{key}") for key in groups["insured"]],
                         [6281, 3863, 910, 135, 61, 4108])
        self.assertEqual([total(f"broad.age.{key}") for key in groups["age"]], [3222, 2367, 8178, 1591])
        self.assertEqual([total(f"broad.status.{key}") for key in groups["status"]], [11031, 3603, 637, 79, 8])
        self.assertEqual([total(f"exact.size.{key}") for key in groups["size"]], [32, 488, 2190, 4184, 4])
        self.assertEqual([total(f"exact.status.{key}") for key in groups["status"]], [5231, 1443, 204, 17, 3])
        self.assertEqual(headline["broadSize"],
                         {"大型": 36, "中型": 818, "小型": 4431, "微型": 10049, "未标注": 24})
        self.assertEqual(headline["broadAge"], {"0—3年": 3222, "4—5年": 2367, "6—10年": 8178, "11年及以上": 1591})
        self.assertEqual(headline["broadStatus"],
                         {"存续/在业": 11031, "注销": 3603, "吊销": 637, "撤销": 79, "其他或未知": 8})
        self.assertEqual(headline["exactInsured"]["数据缺失"], 1735)
        self.assertEqual(sum(headline["broadInsured"].values()), 15358)
        self.assertEqual(sum(headline["exactSize"].values()), 6898)

    def test_lifecycle_exit_records_reconcile(self) -> None:
        lifecycle = self.cube["lifecycle"]
        self.assertEqual(lifecycle["baseDate"], "2025-12-31")
        self.assertEqual(lifecycle["exitTypes"], ["注销", "吊销", "撤销"])
        self.assertEqual(lifecycle["byCaliber"]["broad"]["withExitDate"], 4018)
        self.assertEqual(lifecycle["byCaliber"]["broad"]["nonActive"], 4327)
        self.assertEqual(lifecycle["byCaliber"]["broad"]["withoutExitDate"], 309)
        self.assertEqual(lifecycle["byCaliber"]["exact"]["withExitDate"], 1510)
        self.assertEqual(lifecycle["byCaliber"]["exact"]["nonActive"], 1667)
        self.assertEqual(lifecycle["byCaliber"]["exact"]["withoutExitDate"], 157)
        for caliber, block in lifecycle["byCaliber"].items():
            year_total = sum(sum(row.values()) for row in block["exitsByYear"].values())
            city_total = sum(sum(sum(row.values()) for row in years.values()) for years in block["exitsByCity"].values())
            duration_total = sum(item["count"] for item in block["durationByYear"])
            city_duration = sum(item["count"] for counts in block["durationByCity"].values() for item in counts)
            self.assertEqual(year_total, block["withExitDate"], caliber)
            self.assertEqual(city_total, block["withExitDate"], caliber)
            self.assertEqual(duration_total, block["withExitDate"], caliber)
            self.assertEqual(city_duration, block["withExitDate"], caliber)
            self.assertEqual(block["nonActive"] - block["withExitDate"], block["withoutExitDate"], caliber)
            self.assertEqual(len(block["durationByYear"]), 22, caliber)
        broad = lifecycle["byCaliber"]["broad"]
        self.assertEqual(sum(broad["exitsByYear"]["2021"].values()), 853)
        self.assertEqual(max(broad["durationByYear"], key=lambda item: item["count"]), {"years": 2, "count": 881})
        self.assertEqual(self.cube["headline"]["lifecycleSummary"]["broad"]["withExitDate"], 4018)
        self.assertEqual(self.cube["headline"]["lifecycleSummary"]["exact"]["withExitDate"], 1510)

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
