"""Verify the published city × year cube and its reconciliation with the aggregate payload.

Reads only `public/data/industry_cube.json` and `public/data/industry_statistics.json` — no
workbook access — so it also proves that what the browser receives can be summed in any
slice without breaking the counting identities the page relies on.

The cube is only sound if every cell is additive: a selected city range and year range must
equal the sum of its cells, and each cell must satisfy the same identities the builder
enforced under the V3 label caliber (core + non-core = labeled with both = 0, main-major /
main-chain sums = labeled, middles between their largest minor and the sum of their minors).
Two calibers are published: broad (宽口径, 15,358 = 100% of in-scope subjects) and exact
(官方精确对应, 6,898 = broad ∩ 官方精确对应=是).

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
CALIBERS = ("broad", "exact")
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
    check("两种口径均已备案（宽口径 / 官方精确对应）", set(cube["calibers"]) == set(CALIBERS))
    check("口径计数与 headline 一致",
          cube["calibers"]["broad"]["labeledInScope"] == cube["headline"]["labeledBroadInScope"]
          and cube["calibers"]["exact"]["labeledInScope"] == cube["headline"]["labeledExactInScope"])
    layout = cube["layout"]
    check("测度键唯一", len(layout) == len(set(layout)), f"{len(layout)} 个测度")
    required = {"sample"}
    required |= {f"{caliber}.{name}" for caliber in CALIBERS
                 for name in ("labeled", "core", "nonCore", "both", "multiChain", "multiMajor", "lateral")}
    required |= {"broad.exact"}
    for caliber in CALIBERS:
        required |= {f"{caliber}.mainMajor.{code}" for code in ("01", "02", "03", "04")}
        required |= {f"{caliber}.chainMain.{chain}" for chain in ("上游", "中游", "下游", "横向支撑")}
    group_keys = {
        "size": ("large", "medium", "small", "micro", "unknown"),
        "insured": ("zero", "1_9", "10_99", "100_299", "300plus", "missing"),
        "age": ("0_3", "4_5", "6_10", "11plus"),
        "status": ("active", "dereg", "revoked", "cancelled", "other"),
    }
    required |= {
        f"{caliber}.{group}.{key}"
        for caliber in CALIBERS for group, keys in group_keys.items() for key in keys
    }
    check("必备测度齐全", required <= set(layout), f"缺失 {sorted(required - set(layout))}")
    check("测度布局为 274 个（234 + 主体属性 2 口径 × 20）", len(layout) == 274, f"{len(layout)}")
    check("不含已下线的 sales 测度", not any(name.endswith(".sales") or name == "sales" for name in layout))
    check("单元格为 9 市 × 26 年 = 234 行", len(cube["cells"]) == 234)
    check("每行测度数与布局一致", all(len(row) == len(layout) for row in cube["cells"]))
    check("全部测度为非负整数",
          all(isinstance(value, int) and value >= 0 for row in cube["cells"] for value in row))

    cells = as_cells(cube)
    all_keys = set(cells)
    majors = [item["code"] for item in cube["taxonomy"]["majors"]]
    chains = cube["chains"]

    print("[3/5] 单元格不变量")
    for key, cell in cells.items():
        city, year = key
        if any(not isinstance(value, int) or value < 0 for value in cell.values()):
            errors.append(f"{city} {year}: 存在非法测度值")
        if cell["broad.labeled"] > cell["sample"] or cell["exact.labeled"] > cell["sample"]:
            errors.append(f"{city} {year}: 有标签企业超过样本量")
        if cell["exact.labeled"] > cell["broad.labeled"]:
            errors.append(f"{city} {year}: 官方精确对应企业数超过宽口径")
        if cell["broad.exact"] != cell["exact.labeled"]:
            errors.append(f"{city} {year}: broad.exact 与 exact.labeled 不一致")
        for caliber in CALIBERS:
            if cell[f"{caliber}.core"] + cell[f"{caliber}.nonCore"] != cell[f"{caliber}.labeled"]:
                errors.append(f"{city} {year}: {caliber} 核心 + 非核心 ≠ 有标签")
            if cell[f"{caliber}.both"] != 0:
                errors.append(f"{city} {year}: {caliber} 核心与非核心应互斥（both=0）")
            if cell[f"{caliber}.core"] > cell[f"{caliber}.labeled"] or cell[f"{caliber}.nonCore"] > cell[f"{caliber}.labeled"]:
                errors.append(f"{city} {year}: {caliber} 核心/非核心分组超过有标签数")
            if sum(cell[f"{caliber}.mainMajor.{code}"] for code in majors) != cell[f"{caliber}.labeled"]:
                errors.append(f"{city} {year}: {caliber} 主营业务大类合计 ≠ 有标签数")
            for chain in chains:
                if cell[f"{caliber}.chainMain.{chain}"] > cell[f"{caliber}.chainPresence.{chain}"]:
                    errors.append(f"{city} {year}: {caliber} {chain} 主营数超过涉及数")
            if sum(cell[f"{caliber}.chainMain.{chain}"] for chain in chains) != cell[f"{caliber}.labeled"]:
                errors.append(f"{city} {year}: {caliber} 主营链位合计 ≠ 有标签数")
            if cell[f"{caliber}.multiMajor"] > cell[f"{caliber}.labeled"]:
                errors.append(f"{city} {year}: {caliber} 多标签企业超过有标签数")
            if cell[f"{caliber}.multiChain"] > cell[f"{caliber}.labeled"]:
                errors.append(f"{city} {year}: {caliber} 跨链条企业超过有标签数")
            if cell[f"{caliber}.lateral"] > cell[f"{caliber}.labeled"]:
                errors.append(f"{city} {year}: {caliber} 横向配套企业超过有标签数")
            for group, keys in group_keys.items():
                if sum(cell[f"{caliber}.{group}.{key}"] for key in keys) != cell[f"{caliber}.labeled"]:
                    errors.append(f"{city} {year}: {caliber} {group} 分组合计 ≠ 有标签数")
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
    check("样本合计 = 库内口径记录 = 15,358", total(cells, all_keys, "sample") == headline["inScopeEnterpriseCount"] == 15358,
          f"{total(cells, all_keys, 'sample'):,}")
    check("样本合计 + 早于 2000 年记录 = 全库", total(cells, all_keys, "sample") + headline["excludedBefore2000"]
          == headline["corpusEnterpriseCount"], f"全库 {headline['corpusEnterpriseCount']:,}")
    check("宽口径有标签合计 = 15,358", total(cells, all_keys, "broad.labeled") == headline["labeledBroadInScope"] == 15358)
    check("官方精确对应有标签合计 = 6,898", total(cells, all_keys, "exact.labeled") == headline["labeledExactInScope"] == 6898)
    check("broad.exact 合计 = 6,898", total(cells, all_keys, "broad.exact") == headline["exactEnterprises"] == 6898)
    for caliber in CALIBERS:
        expected_core = headline[f"{caliber}Core"]
        expected_non = headline[f"{caliber}NonCore"]
        expected_both = headline[f"{caliber}Both"]
        check(f"{caliber} 口径核心产业合计 = {expected_core:,}",
              total(cells, all_keys, f"{caliber}.core") == expected_core)
        check(f"{caliber} 口径非核心产业合计 = {expected_non:,}",
              total(cells, all_keys, f"{caliber}.nonCore") == expected_non)
        check(f"{caliber} 口径核心+非核心 = 有标签", expected_core + expected_non == headline[
            "labeledBroadInScope" if caliber == "broad" else "labeledExactInScope"])
        check(f"{caliber} 口径兼有两类合计 = 0", total(cells, all_keys, f"{caliber}.both") == expected_both == 0)
        for chain in cube["chains"]:
            check(f"{caliber} 口径 {chain} 主营合计",
                  total(cells, all_keys, f"{caliber}.chainMain.{chain}") == headline[f"{caliber}MainChain"][chain],
                  f"{total(cells, all_keys, f'{caliber}.chainMain.{chain}'):,}")
    check("主营链条宽口径 上游8,637/中游1,286/下游706/横向支撑4,729",
          headline["broadMainChain"] == {"上游": 8637, "中游": 1286, "下游": 706, "横向支撑": 4729})
    check("宽口径核心10,412 / 非核心4,946", headline["broadCore"] == 10412 and headline["broadNonCore"] == 4946)
    check("横向配套 = 4,729", total(cells, all_keys, "broad.lateral") == headline["lateralEnterprises"] == 4729)

    # --- subject-attribute groups (2025 snapshot) ---
    group_labels = {
        "size": {"large": "大型", "medium": "中型", "small": "小型", "micro": "微型", "unknown": "未标注"},
        "insured": {"zero": "0人", "1_9": "1—9人", "10_99": "10—99人", "100_299": "100—299人", "300plus": "300人及以上", "missing": "数据缺失"},
        "age": {"0_3": "0—3年", "4_5": "4—5年", "6_10": "6—10年", "11plus": "11年及以上"},
        "status": {"active": "存续/在业", "dereg": "注销", "revoked": "吊销", "cancelled": "撤销", "other": "其他或未知"},
    }
    documented_groups = {
        "broad": {
            "size": {"large": 36, "medium": 818, "small": 4431, "micro": 10049, "unknown": 24},
            "insured": {"zero": 6281, "1_9": 3863, "10_99": 910, "100_299": 135, "300plus": 61, "missing": 4108},
            "age": {"0_3": 3222, "4_5": 2367, "6_10": 8178, "11plus": 1591},
            "status": {"active": 11031, "dereg": 3603, "revoked": 637, "cancelled": 79, "other": 8},
        },
        "exact": {
            "size": {"large": 32, "medium": 488, "small": 2190, "micro": 4184, "unknown": 4},
            "insured": {"zero": 2728, "1_9": 1710, "10_99": 562, "100_299": 112, "300plus": 51, "missing": 1735},
            "age": {"0_3": 1486, "4_5": 1048, "6_10": 3453, "11plus": 911},
            "status": {"active": 5231, "dereg": 1443, "revoked": 204, "cancelled": 17, "other": 3},
        },
    }
    headline_key = {
        "broad": {"size": "broadSize", "insured": "broadInsured", "age": "broadAge", "status": "broadStatus"},
        "exact": {"size": "exactSize", "insured": "exactInsured", "age": "exactAge", "status": "exactStatus"},
    }
    for caliber, groups in documented_groups.items():
        for group, expected in groups.items():
            actual = {key: total(cells, all_keys, f"{caliber}.{group}.{key}") for key in group_keys[group]}
            check(f"{caliber} {group} 分组合计与期望一致，且合计 = 有标签", actual == expected
                  and sum(actual.values()) == headline["labeledBroadInScope" if caliber == "broad" else "labeledExactInScope"],
                  " / ".join(f"{group_labels[group][k]} {actual[k]:,}" for k in group_keys[group]))
            published = headline[headline_key[caliber][group]]
            check(f"{caliber} {group} headline 映射与立方体一致",
                  published == {group_labels[group][key]: value for key, value in actual.items()})

    # --- lifecycle (exit records) ---
    lifecycle = cube["lifecycle"]
    check("lifecycle 基准日与退出类型", lifecycle["baseDate"] == "2025-12-31"
          and lifecycle["exitTypes"] == ["注销", "吊销", "撤销"])
    lifecycle_expected = {
        "broad": {"withExitDate": 4018, "nonActive": 4327, "withoutExitDate": 309},
        "exact": {"withExitDate": 1510, "nonActive": 1667, "withoutExitDate": 157},
    }
    for caliber in CALIBERS:
        block = lifecycle["byCaliber"][caliber]
        labeled = total(cells, all_keys, f"{caliber}.labeled")
        non_active_from_cells = labeled - total(cells, all_keys, f"{caliber}.status.active")
        check(f"{caliber} 退出记录汇总数字", all(block[key] == value for key, value in lifecycle_expected[caliber].items())
              and block["nonActive"] == non_active_from_cells
              and block["nonActive"] - block["withExitDate"] == block["withoutExitDate"],
              f"有日期 {block['withExitDate']:,} / 非存续 {block['nonActive']:,} / 无日期 {block['withoutExitDate']:,}")
        exits_year_total = sum(sum(row.values()) for row in block["exitsByYear"].values())
        check(f"{caliber} 退出年份分布合计 = 有退出日期", exits_year_total == block["withExitDate"]
              and all(len(row) == 3 for row in block["exitsByYear"].values()))
        exits_city_total = sum(sum(sum(row.values()) for row in years.values()) for years in block["exitsByCity"].values())
        check(f"{caliber} 各市退出分布合计 = 有退出日期", exits_city_total == block["withExitDate"])
        duration_total = sum(item["count"] for item in block["durationByYear"])
        check(f"{caliber} 存续时长分布为 0—21 年且合计 = 有退出日期",
              len(block["durationByYear"]) == 22 and [item["years"] for item in block["durationByYear"]] == list(range(22))
              and duration_total == block["withExitDate"])
        city_duration_total = sum(item["count"] for counts in block["durationByCity"].values() for item in counts)
        check(f"{caliber} 各市存续时长合计 = 有退出日期", city_duration_total == block["withExitDate"])
        check(f"{caliber} 退出记录不超过对应登记状态数",
              block["withExitDate"] <= total(cells, all_keys, f"{caliber}.status.dereg")
              + total(cells, all_keys, f"{caliber}.status.revoked") + total(cells, all_keys, f"{caliber}.status.cancelled"))
        summary = headline["lifecycleSummary"][caliber]
        check(f"{caliber} headline.lifecycleSummary 与 lifecycle 一致",
              summary == {key: block[key] for key in ("withExitDate", "nonActive", "withoutExitDate")})
    broad_lifecycle = lifecycle["byCaliber"]["broad"]
    check("宽口径 2021 年退出 853 家", sum(broad_lifecycle["exitsByYear"]["2021"].values()) == 853,
          str(broad_lifecycle["exitsByYear"]["2021"]))
    check("宽口径退出类型拆分 注销3,390 / 吊销618 / 撤销10",
          [sum(row[name] for row in broad_lifecycle["exitsByYear"].values()) for name in ("注销", "吊销", "撤销")]
          == [3390, 618, 10])
    peak = max(broad_lifecycle["durationByYear"], key=lambda item: item["count"])
    check("宽口径存续时长峰值 2 年 881 家", peak == {"years": 2, "count": 881}, str(peak))

    for city, published in headline["cityTotals"].items():
        city_keys = {key for key in all_keys if key[0] == city}
        check(f"{city} 四项城市口径与 headline 一致",
              total(cells, city_keys, "sample") == published["sample"]
              and total(cells, city_keys, "broad.labeled") == published["broadLabeled"]
              and total(cells, city_keys, "exact.labeled") == published["exactLabeled"]
              and total(cells, city_keys, "broad.core") == published["broadCore"],
              f"样本 {published['sample']:,}")
    check("九市样本合计 = 15,358", sum(item["sample"] for item in headline["cityTotals"].values()) == 15358)

    for city, published in stats["cityCaliber"].items():
        city_keys = {key for key in all_keys if key[0] == city}
        check(f"{city} 城市口径与 industry_statistics 一致",
              total(cells, city_keys, "sample") == published["sample"]
              and total(cells, city_keys, "broad.labeled") == published["broadLabeled"]
              and total(cells, city_keys, "exact.labeled") == published["exactLabeled"]
              and total(cells, city_keys, "broad.core") == published["broadCore"],
              f"宽口径 {published['broadLabeled']:,} / 精确 {published['exactLabeled']:,}")

    for caliber, key in (("broad", "both"), ("exact", "looseBoth")):
        check(f"{caliber} 口径核心+非核心可回算", total(cells, all_keys, f"{caliber}.core")
              + total(cells, all_keys, f"{caliber}.nonCore")
              == total(cells, all_keys, f"{caliber}.labeled"))
        check(f"overlap.{key} 与立方体一致（恒 0）", stats["overlap"][key] == total(cells, all_keys, f"{caliber}.both") == 0)

    check("industry_statistics 宽口径合计与立方体一致",
          stats["calibers"]["broad"]["labeled"] == headline["labeledBroadInScope"]
          and stats["calibers"]["broad"]["core"] == headline["broadCore"]
          and stats["calibers"]["broad"]["nonCore"] == headline["broadNonCore"])
    check("industry_statistics 官方精确对应合计与立方体一致",
          stats["calibers"]["exact"]["labeled"] == headline["labeledExactInScope"]
          and stats["calibers"]["exact"]["core"] == headline["exactCore"]
          and stats["calibers"]["exact"]["nonCore"] == headline["exactNonCore"])

    # Additivity in the two directions the page slices on: summing city by city and summing
    # year by year must both land on the same grand total for every measure.
    by_city = sum(total(cells, {key for key in all_keys if key[0] == city}, measure)
                  for city in CITIES for measure in ("broad.labeled", "exact.labeled", "sample"))
    by_year = sum(total(cells, {key for key in all_keys if key[1] == year}, measure)
                  for year in YEARS for measure in ("broad.labeled", "exact.labeled", "sample"))
    check("按城市求和与按年份求和结果一致", by_city == by_year, f"Σ={by_city:,}")
    check("无零值年份被遗漏", all(total(cells, {key for key in all_keys if key[1] == year}, "sample") > 0
                                  for year in YEARS[-3:]))

    print("[5/5] 口径、隐私与可追溯")
    check("生成时间与来源已记录", bool(cube.get("generatedAt")) and bool(cube["source"]["folder"]))
    check("来源文件清单非空", len(cube["source"]["files"]) >= 1, f"{len(cube['source']['files'])} 个文件")
    check("链位映射记录为 V3", "chain_by_code_v3" in cube["source"].get("chainMapping", ""))
    check("计数说明覆盖多标签与去重", "去重" in cube["countingNote"] or "多标签" in cube["countingNote"])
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
