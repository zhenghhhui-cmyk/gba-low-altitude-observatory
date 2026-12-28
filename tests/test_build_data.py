import sys
import tempfile
import unittest
from pathlib import Path

from openpyxl import Workbook

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build_data import (  # noqa: E402
    BuildError,
    capital_tier,
    excluded_reason_rows,
    load_taxonomy,
    normalize_city,
    normalize_status,
    parse_capital_to_10k_yuan,
    parse_year,
    resolve_classification_workbook,
)


class BuildDataTests(unittest.TestCase):
    def test_registration_year_parsing(self):
        self.assertEqual(parse_year("2025-12-01"), 2025)
        self.assertEqual(parse_year("1984"), 1984)
        self.assertIsNone(parse_year("无日期"))

    def test_city_normalization(self):
        self.assertEqual(normalize_city("深圳"), "深圳市")
        self.assertEqual(normalize_city("广州市"), "广州市")
        self.assertIsNone(normalize_city("上海市"))

    def test_status_normalization(self):
        self.assertEqual(normalize_status("吊销（2025-09-03）"), "吊销")
        self.assertEqual(normalize_status("在业"), "在业")
        self.assertEqual(normalize_status(""), "待核实")

    def test_capital_units_and_existing_ladder_boundaries(self):
        self.assertEqual(parse_capital_to_10k_yuan("500万元"), 500)
        self.assertEqual(parse_capital_to_10k_yuan("1亿元"), 10000)
        self.assertEqual(parse_capital_to_10k_yuan("50000元"), 5)
        self.assertIsNone(parse_capital_to_10k_yuan("500万美元"))
        self.assertEqual(capital_tier(10), "0–10万元")
        self.assertEqual(capital_tier(10.01), "10–50万元")
        self.assertEqual(capital_tier(None), "缺失/无法解析")


class ClassificationTests(unittest.TestCase):
    """Taxonomy wiring only; per-enterprise labels now come from the V3 企业分类成果3 workbook."""

    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.root = Path(self.directory.name)
        self.taxonomy_path = self.root / "taxonomy.xlsx"
        taxonomy = Workbook()
        sheet = taxonomy.active
        sheet.append(["大类代码", "大类名称", "中类代码", "中类名称", "小类代码", "小类名称", "核心产业小类", "国家文件核心标记"])
        sheet.append(["01", "低空制造业", "0101", "整机制造", "010101", "无人驾驶低空航空器制造", "是", "★"])
        sheet.append(["01", "低空制造业", "0101", "整机制造", "010102", "有人驾驶低空航空器制造", "否", ""])
        taxonomy.save(self.taxonomy_path)

        self.chain_path = self.root / "chain.xlsx"
        chain = Workbook()
        sheet = chain.active
        sheet.append(["小类代码", "产业链位置", "横向支撑属性", "横向支撑类型"])
        sheet.append(["010101", "中游", "否", ""])
        sheet.append(["010102", "中游", "是", "检测"])
        chain.save(self.chain_path)

    def tearDown(self):
        self.directory.cleanup()

    def taxonomy(self):
        return load_taxonomy(self.taxonomy_path, self.chain_path)

    def test_new_standard_headers_feed_core_flag_and_chain(self):
        taxonomy = self.taxonomy()
        self.assertTrue(taxonomy["available"])
        self.assertEqual(len(taxonomy["minor"]), 2)
        core = {item["code"]: item["isCore"] for item in taxonomy["minor"]}
        self.assertEqual(core, {"010101": True, "010102": False})
        chain = {item["code"]: item["chain"] for item in taxonomy["minor"]}
        self.assertEqual(chain, {"010101": "中游", "010102": "中游"})
        self.assertEqual(taxonomy["validation"]["lateralMinorCount"], 1)
        self.assertEqual(taxonomy["chainSource"], "chain.xlsx")

    def test_missing_taxonomy_degrades_instead_of_raising(self):
        taxonomy = load_taxonomy(self.root / "absent.xlsx", self.root / "absent-chain.xlsx")
        self.assertFalse(taxonomy["available"])
        self.assertEqual(taxonomy["minor"], [])


class ClassificationWorkbookTests(unittest.TestCase):
    def test_resolve_accepts_workbook_or_folder_and_rejects_missing(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            workbook = root / "企业分类结果.xlsx"
            workbook.write_bytes(b"placeholder")
            self.assertEqual(resolve_classification_workbook(workbook), workbook)
            self.assertEqual(resolve_classification_workbook(root), workbook)
            with self.assertRaises(BuildError):
                resolve_classification_workbook(root / "missing.xlsx")

    def test_excluded_reason_rows_map_labels_and_sort_desc(self):
        rows = excluded_reason_rows({
            "excludedReasons": {
                "分支机构": 339,
                "已核实不属于研究范围（反低空/玩具模型）": 38,
                "城市不在九市": 7,
            }
        })
        self.assertEqual([(row["label"], row["count"]) for row in rows],
                         [("分支机构", 339), ("反低空/玩具模型", 38), ("非九市", 7)])


if __name__ == "__main__":
    unittest.main()
