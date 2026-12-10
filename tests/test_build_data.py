import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build_data import capital_tier, normalize_city, normalize_status, parse_capital_to_10k_yuan, parse_year  # noqa: E402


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


if __name__ == "__main__":
    unittest.main()
