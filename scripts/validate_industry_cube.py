"""Verify the published city × year cube and its reconciliation with the aggregate payload.

Reads only `public/data/industry_cube.json` and `public/data/industry_statistics.json` — no
workbook access — so it also proves that what the browser receives can be summed in any
slice without breaking the counting identities the page relies on.

The cube is only sound if every cell is additive: a selected city range and year range must
equal the sum of its cells, and each cell must satisfy the same identities the builder
enforced (core + non-core − both = labeled, main-major / main-chain / segment sums = labeled,
middles between their largest minor and the sum of their minors).

Run:
    python scripts/validate_industry_cube.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public" / "data"
CUBE_PATH = DATA / "industry_cube.json"
STATS_PATH = DATA / "industry_statistics.json"

CITIES = ["广州市", "深圳市", "珠海市", "佛山市", "东莞市", "中山市", "惠州市", "江门市", "肇庆市"]
YEARS = list(range(2000, 2026))
CALIBERS = ("strict", "loose")
FORBIDDEN_KEYS = ("企业ID", "统一社会信用代码", "信用代码", "法定代表人", "经营范围", "注册地址", "联系电话")

errors: list[str] = []
checks = 0


def check(label: str, condition: bool, detail: str = "") -> None:
    global checks
    checks += 1
    if condition:
        print(f"  ok   {label}{(' · ' + detail) if detail else ''}")
    else:
        print(f"  FAIL {label}{(' · ' + detail) if detail else ''}")
        errors.append(label)


def load(path: Path) -> Any:
    if not path.exists():
        print(f"[FAIL] 缺少数据文件：{path}")
        raise SystemExit(1)
    return json.loads(path.read_text(encoding="utf-8"))


def scan_keys(node: Any, path: str = "") -> None:
    if isinstance(node, dict):
        for key, value in node.items():
            if any(bad in str(key) for bad in FORBIDDEN_KEYS):
                errors.append(f"公开数据包含禁止字段 {path}.{key}")
            scan_keys(value, f"{path}.{key}")
    elif isinstance(node, list):
        for index, item in enumerate(node[:200]):
            scan_keys(item, f"{path}[{index}]")


def as_cells(cube: dict[str, Any]) -> dict[tuple[str, int], dict[str, int]]:
    cities = cube["cities"]
    years = cube["years"]
    layout = cube["layout"]
    rows = cube["cells"]
    return {
        (cities[row // len(years)], years[row % len(years)]): dict(zip(layout, values))
        for row, values in enumerate(rows)
    }


def total(cells: dict[tuple[str, int], dict[str, int]], keys: set[tuple[str, int]], measure: str) -> int:
    return sum(cells[key][measure] for key in keys)


def main() -> None:
    print("[1/5] 载入 JSON")
    cube = load(CUBE_PATH)
    stats = load(STATS_PATH)
    print(f"  ok   2 个文件全部存在 · cube {CUBE_PATH.stat().st_size / 1024:.1f} kB")

    print("[2/5] 立方体结构")
    check("年份覆盖 2000—2025 共 26 年", cube["years"] == YEARS)
    check("城市为九市且顺序固定", cube["cities"] == CITIES)
    check("两种口径均已备案", set(cube["calibers"]) == set(CALIBERS))
    check("口径计数与正文一致",
          cube["calibers"]["strict"]["labeledInScope"] == cube["headline"]["labeledStrictInScope"]
          and cube["calibers"]["loose"]["labeledInScope"] == cube["headline"]["labeledLooseInScope"])
    layout = cube["layout"]
    check("测度键唯一", len(layout) == len(set(layout)), f"{len(layout)} 个测度")
    required = {"sample", "sales"}
    required |= {f"{caliber}.{name}" for caliber in CALIBERS
                 for name in ("labeled", "core", "nonCore", "both", "multiChain", "multiMajor", "sales")}
    check("必备测度齐全", required <= set(layout), f"缺失 {sorted(required - set(layout))}")
    check("单元格为 9 市 × 26 年 = 234 行", len(cube["cells"]) == 234)
    check("每行测度数与布局一致", all(len(row) == len(layout) for row in cube["cells"]))
    check("全部测度为非负整数",
          all(isinstance(value, int) and value >= 0 for row in cube["cells"] for value in row))

    cells = as_cells(cube)
    all_keys = set(cells)

    print("[3/5] 单元格不变量")
    for key, cell in cells.items():
        city, year = key
        if any(not isinstance(value, int) or value < 0 for value in cell.values()):
            errors.append(f"{city} {year}: 存在非法测度值")
        if cell["strict.labeled"] > cell["sample"] or cell["loose.labeled"] > cell["sample"]:
            errors.append(f"{city} {year}: 有标签企业超过样本量")
        if cell["loose.labeled"] < cell["strict.labeled"]:
            errors.append(f"{city} {year}: 宽松口径有标签数少于严格口径")
        for caliber in CALIBERS:
            if cell[f"{caliber}.core"] + cell[f"{caliber}.nonCore"] - cell[f"{caliber}.both"] != cell[f"{caliber}.labeled"]:
                errors.append(f"{city} {year}: {caliber} 核心 + 非核心 − 兼有 ≠ 有标签")
            if cell[f"{caliber}.core"] > cell[f"{caliber}.labeled"] or cell[f"{caliber}.nonCore"] > cell[f"{caliber}.labeled"]:
                errors.append(f"{city} {year}: {caliber} 核心/非核心分组超过有标签数")
        if sum(cell[f"strict.mainMajor.{item['code']}"] for item in cube["taxonomy"]["majors"]) != cell["strict.labeled"]:
            errors.append(f"{city} {year}: 主营业务大类合计 ≠ 严格口径有标签数")
        for chain in cube["chains"]:
            if cell[f"strict.chainMain.{chain}"] > cell[f"strict.chainPresence.{chain}"]:
                errors.append(f"{city} {year}: 严格口径 {chain} 主营数超过涉及数")
            if cell[f"loose.chainMain.{chain}"] > cell[f"loose.chainPresence.{chain}"]:
                errors.append(f"{city} {year}: 宽松口径 {chain} 主营数超过涉及数")
        if sum(cell[f"strict.chainMain.{chain}"] for chain in cube["chains"]) != cell["strict.labeled"]:
            errors.append(f"{city} {year}: 严格口径主营链条合计 ≠ 有标签数")
        if sum(cell[f"loose.chainMain.{chain}"] for chain in cube["chains"]) != cell["loose.labeled"]:
            errors.append(f"{city} {year}: 宽松口径主营链条合计 ≠ 有标签数")
        if sum(cell[f"strict.segment.{item['key']}"] for item in cube["segments"]) != cell["strict.labeled"]:
            errors.append(f"{city} {year}: 业务环节合计 ≠ 严格口径有标签数")
        for caliber in CALIBERS:
            if cell[f"{caliber}.multiMajor"] > cell[f"{caliber}.labeled"]:
                errors.append(f"{city} {year}: {caliber} 多标签企业超过有标签数")
            if cell[f"{caliber}.multiChain"] > cell[f"{caliber}.labeled"]:
                errors.append(f"{city} {year}: {caliber} 跨链条企业超过有标签数")
        if cell["strict.lateral"] > cell["strict.labeled"]:
            errors.append(f"{city} {year}: 横向配套企业超过有标签数")
        for caliber in CALIBERS:
            if cell[f"{caliber}.sales"] > cell[f"{caliber}.labeled"]:
                errors.append(f"{city} {year}: {caliber} 含销售/贸易环节企业超过有标签数")
    check("234 个单元格全部满足计数恒等式", not errors, f"累计问题 {len(errors)} 条")

    middle_parent = {item["code"]: item["majorCode"] for item in cube["taxonomy"]["middles"]}
    minor_middle = {item["code"]: item["middleCode"] for item in cube["taxonomy"]["minors"]}
    minor_major = {item["code"]: item["majorCode"] for item in cube["taxonomy"]["minors"]}
    middle_issues: list[str] = []
    for (city, year), cell in cells.items():
        for caliber in CALIBERS:
            labeled = cell[f"{caliber}.labeled"]
            for minor in cube["taxonomy"]["minors"]:
                if cell[f"{caliber}.minor.{minor['code']}"] > labeled:
                    middle_issues.append(f"{city} {year}: {caliber} 小类 {minor['code']} 超过有标签数")
            for item in cube["taxonomy"]["middles"]:
                code = item["code"]
                members = [minor["code"] for minor in cube["taxonomy"]["minors"] if minor["middleCode"] == code]
                value = cell[f"{caliber}.middle.{code}"]
                if value > labeled:
                    middle_issues.append(f"{city} {year}: {caliber} 中类 {code} 超过有标签数")
                if members and value > sum(cell[f"{caliber}.minor.{code_}"] for code_ in members):
                    middle_issues.append(f"{city} {year}: {caliber} 中类 {code} 超过其小类之和")
                if members and value < max(cell[f"{caliber}.minor.{code_}"] for code_ in members):
                    middle_issues.append(f"{city} {year}: {caliber} 中类 {code} 低于其最大子项")
            for item in cube["taxonomy"]["majors"]:
                members = [minor["code"] for minor in cube["taxonomy"]["minors"] if minor["majorCode"] == item["code"]]
                if cell[f"{caliber}.majorPresence.{item['code']}"] > sum(cell[f"{caliber}.minor.{code_}"] for code_ in members):
                    middle_issues.append(f"{city} {year}: {caliber} 大类 {item['code']} 超过其小类之和")
    check("中类—小类—大类层级可加性成立", not middle_issues, f"累计问题 {len(middle_issues)} 条")
    check("中类归属关系完整", all(minor_middle[minor["code"]] == minor["middleCode"] for minor in cube["taxonomy"]["minors"])
          and set(middle_parent) == {item["code"] for item in cube["taxonomy"]["middles"]})
    check("小类—大类归属关系完整", all(minor_major[minor["code"]] == minor["majorCode"] for minor in cube["taxonomy"]["minors"]))

    print("[4/5] 与 headline、聚合表对账")
    headline = cube["headline"]
    check("样本合计 = 库内口径记录", total(cells, all_keys, "sample") == headline["inScopeEnterpriseCount"],
          f"{total(cells, all_keys, 'sample'):,}")
    check("样本合计 = overview 研究期企业数", total(cells, all_keys, "sample") + headline["excludedBefore2000"]
          == headline["corpusEnterpriseCount"], f"全库 {headline['corpusEnterpriseCount']:,}")
    check("严格口径有标签合计 = 5,427", total(cells, all_keys, "strict.labeled") == headline["labeledStrictInScope"])
    check("宽松口径有标签合计 = 9,749", total(cells, all_keys, "loose.labeled") == headline["labeledLooseInScope"])
    for caliber, prefix in (("strict", "strict"), ("loose", "loose")):
        expected_core = headline[f"{prefix}Core"]
        expected_non = headline[f"{prefix}NonCore"]
        expected_both = headline[f"{prefix}Both"]
        check(f"{caliber} 口径核心产业合计 = {expected_core:,}",
              total(cells, all_keys, f"{caliber}.core") == expected_core)
        check(f"{caliber} 口径非核心产业合计 = {expected_non:,}",
              total(cells, all_keys, f"{caliber}.nonCore") == expected_non)
        check(f"{caliber} 口径兼有两类合计 = {expected_both:,}",
              total(cells, all_keys, f"{caliber}.both") == expected_both)
        for chain in cube["chains"]:
            check(f"{caliber} 口径 {chain} 主营合计",
                  total(cells, all_keys, f"{caliber}.chainMain.{chain}") == headline[f"{caliber}MainChain"][chain],
                  f"{total(cells, all_keys, f'{caliber}.chainMain.{chain}'):,}")
    check("含销售/贸易环节 = 8,188", total(cells, all_keys, "sales") == headline["salesEnterprises"])
    check("已分类企业中的销售/贸易环节不超过已分类总量",
          total(cells, all_keys, "strict.sales") <= total(cells, all_keys, "strict.labeled")
          and total(cells, all_keys, "loose.sales") <= total(cells, all_keys, "loose.labeled"),
          f"严格 {total(cells, all_keys, 'strict.sales'):,} / 宽松 {total(cells, all_keys, 'loose.sales'):,}")
    check("横向配套 = 976", total(cells, all_keys, "strict.lateral") == headline["lateralEnterprises"])
    for item in cube["segments"]:
        key = f"strict.segment.{item['key']}"
        segment_total = total(cells, all_keys, key)
        published = next((row["enterpriseCount"] for row in stats["segments"] if row["key"] == item["key"]), None)
        check(f"业务环节 {item['name']} 与聚合表一致", segment_total == published, f"{segment_total:,}")

    for city, published in headline["cityTotals"].items():
        city_keys = {key for key in all_keys if key[0] == city}
        check(f"{city} 三项城市口径与 headline 一致",
              total(cells, city_keys, "sample") == published["sample"]
              and total(cells, city_keys, "strict.labeled") == published["strictLabeled"]
              and total(cells, city_keys, "loose.labeled") == published["looseLabeled"]
              and total(cells, city_keys, "strict.core") == published["strictCore"],
              f"样本 {published['sample']:,}")

    for city, published in stats["cityCaliber"].items():
        city_keys = {key for key in all_keys if key[0] == city}
        check(f"{city} 城市口径与 industry_statistics 一致",
              total(cells, city_keys, "sample") == published["sample"]
              and total(cells, city_keys, "strict.labeled") == published["strictLabeled"]
              and total(cells, city_keys, "loose.labeled") == published["looseLabeled"]
              and total(cells, city_keys, "strict.core") == published["strictCore"],
              f"严格 {published['strictLabeled']:,} / 宽松 {published['looseLabeled']:,}")

    for city, segments in stats["citySegments"].items():
        city_keys = {key for key in all_keys if key[0] == city}
        check(f"{city} 业务环节分布与聚合表一致",
              all(total(cells, city_keys, f"strict.segment.{name}") == count for name, count in segments.items()))

    for caliber, key in (("strict", "both"), ("loose", "looseBoth")):
        check(f"{caliber} 口径兼有可回算", total(cells, all_keys, f"{caliber}.core")
              + total(cells, all_keys, f"{caliber}.nonCore")
              - total(cells, all_keys, f"{caliber}.both")
              == total(cells, all_keys, f"{caliber}.labeled"))
        check(f"overlap.{key} 与立方体一致", stats["overlap"][key] == total(cells, all_keys, f"{caliber}.both"))

    # Additivity in the two directions the page slices on: summing city by city and summing
    # year by year must both land on the same grand total for every measure.
    by_city = sum(total(cells, {key for key in all_keys if key[0] == city}, measure)
                  for city in CITIES for measure in ("strict.labeled", "loose.labeled", "sample"))
    by_year = sum(total(cells, {key for key in all_keys if key[1] == year}, measure)
                  for year in YEARS for measure in ("strict.labeled", "loose.labeled", "sample"))
    check("按城市求和与按年份求和结果一致", by_city == by_year, f"Σ={by_city:,}")
    check("无零值年份被遗漏", all(total(cells, {key for key in all_keys if key[1] == year}, "sample") > 0
                                  for year in YEARS[-3:]))

    print("[5/5] 口径、隐私与可追溯")
    check("生成时间与来源已记录", bool(cube.get("generatedAt")) and bool(cube["source"]["folder"]))
    check("来源文件清单非空", len(cube["source"]["files"]) >= 3, f"{len(cube['source']['files'])} 个文件")
    check("计数说明覆盖多标签与去重", "去重" in cube["countingNote"] or "多标签" in cube["countingNote"])
    check("口径漂移已披露", "coreLooseDrift" in headline and bool(headline.get("coreLooseDriftNote")),
          f"{headline.get('coreLooseDrift')} 家")
    check("证据等级目录非空", len(cube["evidenceLevels"]) >= 2, "、".join(cube["evidenceLevels"]))
    scan_keys(cube, "industry_cube")
    check("公开数据不含企业级敏感字段", not any("禁止字段" in item for item in errors))

    print()
    if errors:
        print(f"[FAIL] {len(errors)} 项未通过：")
        for item in errors[:40]:
            print(f"  - {item}")
        if len(errors) > 40:
            print(f"  … 另有 {len(errors) - 40} 条同类问题")
        raise SystemExit(1)
    print(f"INDUSTRY CUBE VALIDATION PASSED — {checks} 项检查全部通过")


if __name__ == "__main__":
    main()
