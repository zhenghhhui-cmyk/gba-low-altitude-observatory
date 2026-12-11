"""Guards the published city × year cube and the caliber payload the Industry page reads.

The heavy reconciliation against the three 二次分类 workbooks lives in
scripts/build_industry_cube.py and scripts/validate_industry_cube.py. These tests only use the
committed JSON plus the pure helpers, so they run without the workbooks and fail fast when a
regenerated cube breaks the additivity the slice bar depends on.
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
        required = {"sample", "sales", "strict.labeled", "loose.labeled", "strict.core", "strict.nonCore", "strict.both"}
        self.assertTrue(required <= set(self.layout), sorted(required - set(self.layout)))
        self.assertEqual(self.cube["cells"][0].__len__(), len(self.layout))

    def test_every_cell_is_internally_consistent(self) -> None:
        majors = [item["code"] for item in self.cube["taxonomy"]["majors"]]
        chains = self.cube["chains"]
        segments = [item["key"] for item in self.cube["segments"]]
        for cell in self.cells:
            self.assertLessEqual(cell["strict.labeled"], cell["sample"])
            self.assertGreaterEqual(cell["loose.labeled"], cell["strict.labeled"])
            for caliber in ("strict", "loose"):
                self.assertEqual(
                    cell[f"{caliber}.core"] + cell[f"{caliber}.nonCore"] - cell[f"{caliber}.both"],
                    cell[f"{caliber}.labeled"],
                    caliber,
                )
                self.assertEqual(sum(cell[f"{caliber}.chainMain.{chain}"] for chain in chains), cell[f"{caliber}.labeled"])
            self.assertEqual(sum(cell[f"strict.mainMajor.{code}"] for code in majors), cell["strict.labeled"])
            self.assertEqual(sum(cell[f"strict.segment.{key}"] for key in segments), cell["strict.labeled"])
            for caliber in ("strict", "loose"):
                self.assertLessEqual(cell[f"{caliber}.sales"], cell[f"{caliber}.labeled"], caliber)

    def test_slice_totals_match_headline(self) -> None:
        total = lambda measure: sum(cell[measure] for cell in self.cells)  # noqa: E731
        headline = self.cube["headline"]
        self.assertEqual(total("sample"), headline["inScopeEnterpriseCount"])
        self.assertEqual(total("strict.labeled"), headline["labeledStrictInScope"])
        self.assertEqual(total("loose.labeled"), headline["labeledLooseInScope"])
        self.assertEqual(total("strict.core"), headline["strictCore"])
        self.assertEqual(total("strict.nonCore"), headline["strictNonCore"])
        self.assertEqual(total("strict.both"), headline["strictBoth"])
        self.assertEqual(total("sales"), headline["salesEnterprises"])

    def test_cube_agrees_with_aggregate_payload(self) -> None:
        stats = load("industry_statistics.json")
        cube = self.cube["headline"]
        self.assertEqual(stats["calibers"]["strict"]["labeled"], cube["labeledStrictInScope"])
        self.assertEqual(stats["calibers"]["loose"]["labeled"], cube["labeledLooseInScope"])
        self.assertEqual(stats["overlap"]["both"], cube["strictBoth"])
        self.assertEqual(stats["overlap"]["looseBoth"], cube["looseBoth"])
        self.assertEqual(sum(item["sample"] for item in stats["cityCaliber"].values()), cube["inScopeEnterpriseCount"])
        self.assertEqual(
            sum(item["strictLabeled"] for item in stats["cityCaliber"].values()),
            cube["labeledStrictInScope"],
        )
        self.assertEqual(
            sum(item["enterpriseCount"] for item in stats["segments"]),
            cube["labeledStrictInScope"],
        )
        self.assertEqual(
            sum(value for counts in stats["citySegments"].values() for value in counts.values()),
            cube["labeledStrictInScope"],
        )

    def test_payload_caliber_blocks_reconcile(self) -> None:
        stats = load("industry_statistics.json")
        for name, block in stats["calibers"].items():
            self.assertEqual(block["core"] + block["nonCore"] - block["both"], block["labeled"], name)
            self.assertEqual(sum(block["chainMain"].values()), block["labeled"], name)
            self.assertGreaterEqual(sum(block["chainPresence"].values()), block["labeled"], name)
        self.assertLess(stats["calibers"]["strict"]["labeled"], stats["calibers"]["loose"]["labeled"])


if __name__ == "__main__":
    unittest.main()
