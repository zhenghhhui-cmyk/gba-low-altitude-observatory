#!/usr/bin/env python3
"""Build the pre-aggregated city × year industry-structure cube.

The Industry page lets a reader pick a caliber (broad / exact), a city and a
registration-year window. Every chart on that page must follow the selection, so
the aggregation cannot happen in the browser: a browser-side sum of per-city
counts cannot de-duplicate enterprises inside a category group.

Because every enterprise belongs to exactly one city and one registration year,
a city × year cross-tab is additive: summing cells never double-counts an
enterprise, and per-cell de-duplication inside each category group is preserved.
The cube therefore stores one measure vector per city-year cell and nothing is
computed at render time beyond adding cells.

Calibers (V3): the site's default is the **broad** caliber (宽口径), which
classifies every in-scope enterprise (15,358). The **exact** caliber (官方精确
对应) is the broad subset whose official-catalog match is confirmed (6,898).

Output: ``public/data/industry_cube.json`` plus a human-readable check report.
All checks are hard failures: the payload is never written when they fail.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))

from industry_reclass import (  # noqa: E402
    AGE_GROUP_ORDER,
    CHAIN_VALUES,
    CITIES,
    INSURED_GROUP_ORDER,
    SEGMENT_KEYS,
    SIZE_GROUP_ORDER,
    STATUS_GROUP_ORDER,
    ReclassError,
    load_enterprises,
    load_taxonomy,
)

# Chinese labels used as keys in headline / lifecycle blocks.
SIZE_LABELS = {"large": "大型", "medium": "中型", "small": "小型", "micro": "微型", "unknown": "未标注"}
INSURED_LABELS = {
    "zero": "0人", "1_9": "1—9人", "10_99": "10—99人",
    "100_299": "100—299人", "300plus": "300人及以上", "missing": "数据缺失",
}
AGE_LABELS = {"0_3": "0—3年", "4_5": "4—5年", "6_10": "6—10年", "11plus": "11年及以上"}
STATUS_LABELS = {"active": "存续/在业", "dereg": "注销", "revoked": "吊销", "cancelled": "撤销", "other": "其他或未知"}
EXIT_TYPE_GROUPS = {"dereg": "注销", "revoked": "吊销", "cancelled": "撤销"}
EXIT_TYPES = ("注销", "吊销", "撤销")
EXIT_DURATION_MAX = 21
LIFECYCLE_BASE_DATE = "2025-12-31"

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_DATA = ROOT / "public" / "data"
REPORTS = ROOT / "reports"
YEARS = list(range(2000, 2026))
MAJOR_COLORS = {
    "01": "#2F80ED",
    "02": "#12A889",
    "03": "#8B70D6",
    "04": "#E7973D",
}


class CubeError(RuntimeError):
    pass


def measure_layout(taxonomy: dict[str, Any]) -> list[str]:
    majors = [item["code"] for item in taxonomy["majors"]]
    middles = [item["code"] for item in taxonomy["middles"]]
    minors = sorted(taxonomy["minors"])
    layout = ["sample"]
    layout += [
        "broad.labeled", "broad.core", "broad.nonCore", "broad.both",
        "broad.multiChain", "broad.multiMajor", "broad.lateral", "broad.exact",
    ]
    layout += [f"broad.mainMajor.{code}" for code in majors]
    layout += [f"broad.majorPresence.{code}" for code in majors]
    layout += [f"broad.chainMain.{chain}" for chain in CHAIN_VALUES]
    layout += [f"broad.chainPresence.{chain}" for chain in CHAIN_VALUES]
    layout += [f"broad.middle.{code}" for code in middles]
    layout += [f"broad.minor.{code}" for code in minors]
    layout += [f"broad.segment.{name}" for name in SEGMENT_KEYS]
    layout += [f"broad.size.{key}" for key in SIZE_GROUP_ORDER]
    layout += [f"broad.insured.{key}" for key in INSURED_GROUP_ORDER]
    layout += [f"broad.age.{key}" for key in AGE_GROUP_ORDER]
    layout += [f"broad.status.{key}" for key in STATUS_GROUP_ORDER]
    layout += [
        "exact.labeled", "exact.core", "exact.nonCore", "exact.both",
        "exact.multiChain", "exact.multiMajor", "exact.lateral",
    ]
    layout += [f"exact.mainMajor.{code}" for code in majors]
    layout += [f"exact.majorPresence.{code}" for code in majors]
    layout += [f"exact.chainMain.{chain}" for chain in CHAIN_VALUES]
    layout += [f"exact.chainPresence.{chain}" for chain in CHAIN_VALUES]
    layout += [f"exact.middle.{code}" for code in middles]
    layout += [f"exact.minor.{code}" for code in minors]
    layout += [f"exact.segment.{name}" for name in SEGMENT_KEYS]
    layout += [f"exact.size.{key}" for key in SIZE_GROUP_ORDER]
    layout += [f"exact.insured.{key}" for key in INSURED_GROUP_ORDER]
    layout += [f"exact.age.{key}" for key in AGE_GROUP_ORDER]
    layout += [f"exact.status.{key}" for key in STATUS_GROUP_ORDER]
    return layout


def empty_cell(layout: list[str]) -> dict[str, int]:
    return {key: 0 for key in layout}


def _add_for_caliber(
    cell: dict[str, int],
    prefix: str,
    *,
    labeled: bool,
    core: str,
    main_major: str,
    main_chain: str,
    minors: frozenset[str],
    majors: frozenset[str],
    chains: frozenset[str],
    lateral: bool,
    segment: str,
    minor_middle: dict[str, str],
    size_group: str,
    insured_group: str,
    age_group: str,
    status_group: str,
) -> None:
    if not labeled:
        return
    cell[f"{prefix}.labeled"] += 1
    # core / non-core are read from the record's label (宽口径_核心属性), not
    # recomputed from the minor set: the V3 workbook distinguishes a main minor
    # (which drives the 核心属性 label) from the multi-label 次小类 set, and a
    # share of 核心属性=否 enterprises still carry a core minor among their
    # secondary labels. Using the label keeps core/non-core/both consistent with
    # the V3 documentation (10,412 core / 4,946 non-core).
    if core == "核心产业":
        cell[f"{prefix}.core"] += 1
    if core == "非核心产业":
        cell[f"{prefix}.nonCore"] += 1
    # `both` is meaningless under the label caliber (core/non-core are mutually
    # exclusive), so it stays 0; the core+nonCore = labeled identity holds
    # without a both adjustment.
    if len(chains) >= 2:
        cell[f"{prefix}.multiChain"] += 1
    if len(majors) >= 2:
        cell[f"{prefix}.multiMajor"] += 1
    if lateral:
        cell[f"{prefix}.lateral"] += 1
    if main_major:
        cell[f"{prefix}.mainMajor.{main_major}"] += 1
    for major in majors:
        cell[f"{prefix}.majorPresence.{major}"] += 1
    if main_chain in CHAIN_VALUES:
        cell[f"{prefix}.chainMain.{main_chain}"] += 1
    for chain in chains:
        cell[f"{prefix}.chainPresence.{chain}"] += 1
    for minor in minors:
        cell[f"{prefix}.minor.{minor}"] += 1
    for middle in {minor_middle[minor] for minor in minors if minor in minor_middle}:
        cell[f"{prefix}.middle.{middle}"] += 1
    if segment:
        cell[f"{prefix}.segment.{segment}"] += 1
    # Subject-attribute dimensions (2025 snapshot): each group closes to labeled.
    cell[f"{prefix}.size.{size_group}"] += 1
    cell[f"{prefix}.insured.{insured_group}"] += 1
    cell[f"{prefix}.age.{age_group}"] += 1
    cell[f"{prefix}.status.{status_group}"] += 1


def add_record(cell: dict[str, int], record: Any, minor_middle: dict[str, str]) -> None:
    cell["sample"] += 1
    if record.broad_exact:
        cell["broad.exact"] += 1

    _add_for_caliber(
        cell, "broad",
        labeled=record.broad_labeled,
        core=record.broad_core,
        main_major=record.broad_main_major,
        main_chain=record.broad_chain,
        minors=record.broad_minors,
        majors=record.broad_majors,
        chains=record.broad_chains,
        lateral=record.broad_lateral,
        segment=record.broad_segment,
        minor_middle=minor_middle,
        size_group=record.size_group,
        insured_group=record.insured_group,
        age_group=record.age_group,
        status_group=record.status_group,
    )
    _add_for_caliber(
        cell, "exact",
        labeled=record.exact_labeled,
        core=record.exact_core,
        main_major=record.broad_main_major,
        main_chain=record.exact_chain,
        minors=record.exact_minors,
        majors=record.exact_majors,
        chains=record.exact_chains,
        lateral=record.exact_lateral,
        segment=record.broad_segment,
        minor_middle=minor_middle,
        size_group=record.size_group,
        insured_group=record.insured_group,
        age_group=record.age_group,
        status_group=record.status_group,
    )


def aggregate(records: list[Any], layout: list[str], taxonomy: dict[str, Any]) -> dict[str, Any]:
    minor_middle = {code: item["middleCode"] for code, item in taxonomy["minors"].items()}
    cells: dict[tuple[str, int], dict[str, int]] = {
        (city, year): empty_cell(layout) for city in CITIES for year in YEARS
    }
    for record in records:
        add_record(cells[(record.city, record.year)], record, minor_middle)
    return cells


def sum_cells(cells: list[dict[str, int]], layout: list[str]) -> dict[str, int]:
    total = {key: 0 for key in layout}
    for cell in cells:
        for key in layout:
            total[key] += cell[key]
    return total


def check_cubes(cells: dict[tuple[str, int], dict[str, int]], layout: list[str], taxonomy: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    majors = [item["code"] for item in taxonomy["majors"]]
    middles = [item["code"] for item in taxonomy["middles"]]
    minors = sorted(taxonomy["minors"])
    minor_middle = {code: item["middleCode"] for code, item in taxonomy["minors"].items()}
    minor_major = {code: item["majorCode"] for code, item in taxonomy["minors"].items()}

    for key, cell in cells.items():
        city, year = key
        for name, value in cell.items():
            if not isinstance(value, int) or value < 0:
                errors.append(f"{city} {year}: measure {name} is not a non-negative integer ({value!r}).")
        if cell["broad.labeled"] > cell["sample"] or cell["exact.labeled"] > cell["sample"]:
            errors.append(f"{city} {year}: labeled enterprises exceed the sample.")
        if cell["exact.labeled"] > cell["broad.labeled"]:
            errors.append(f"{city} {year}: exact caliber has more labeled enterprises than broad.")
        if cell["broad.exact"] != cell["exact.labeled"]:
            errors.append(f"{city} {year}: broad.exact count differs from exact.labeled.")
        for prefix in ("broad", "exact"):
            if cell[f"{prefix}.core"] + cell[f"{prefix}.nonCore"] != cell[f"{prefix}.labeled"]:
                errors.append(f"{city} {year}: {prefix} core + non-core does not equal labeled.")
            if cell[f"{prefix}.both"] != 0:
                errors.append(f"{city} {year}: {prefix} both should be 0 under the label caliber.")
            if sum(cell[f"{prefix}.mainMajor.{code}"] for code in majors) != cell[f"{prefix}.labeled"]:
                errors.append(f"{city} {year}: {prefix} main-major counts do not sum to labeled enterprises.")
            for chain in CHAIN_VALUES:
                if cell[f"{prefix}.chainMain.{chain}"] > cell[f"{prefix}.chainPresence.{chain}"]:
                    errors.append(f"{city} {year}: {prefix} main chain {chain} exceeds its presence count.")
            if sum(cell[f"{prefix}.chainMain.{chain}"] for chain in CHAIN_VALUES) != cell[f"{prefix}.labeled"]:
                errors.append(f"{city} {year}: {prefix} main-chain counts do not sum to labeled enterprises.")
            if cell[f"{prefix}.core"] > cell[f"{prefix}.labeled"] or cell[f"{prefix}.nonCore"] > cell[f"{prefix}.labeled"]:
                errors.append(f"{city} {year}: a {prefix} core group exceeds labeled enterprises.")
            if cell[f"{prefix}.multiMajor"] > cell[f"{prefix}.labeled"] or cell[f"{prefix}.multiChain"] > cell[f"{prefix}.labeled"]:
                errors.append(f"{city} {year}: multi-major/chain count exceeds labeled enterprises.")
            if cell[f"{prefix}.lateral"] > cell[f"{prefix}.labeled"]:
                errors.append(f"{city} {year}: lateral-support count exceeds labeled enterprises.")
            for group, keys in (
                ("size", SIZE_GROUP_ORDER), ("insured", INSURED_GROUP_ORDER),
                ("age", AGE_GROUP_ORDER), ("status", STATUS_GROUP_ORDER),
            ):
                if sum(cell[f"{prefix}.{group}.{key}"] for key in keys) != cell[f"{prefix}.labeled"]:
                    errors.append(f"{city} {year}: {prefix}.{group} groups do not sum to labeled enterprises.")
            for code in minors:
                if cell[f"{prefix}.minor.{code}"] > cell[f"{prefix}.labeled"]:
                    errors.append(f"{city} {year}: {prefix} minor {code} exceeds labeled enterprises.")
            for code in middles:
                value = cell[f"{prefix}.middle.{code}"]
                if value > cell[f"{prefix}.labeled"]:
                    errors.append(f"{city} {year}: {prefix} middle {code} exceeds labeled enterprises.")
                members = [minor for minor in minors if minor_middle[minor] == code]
                if members and value > sum(cell[f"{prefix}.minor.{minor}"] for minor in members):
                    errors.append(f"{city} {year}: {prefix} middle {code} exceeds the sum of its minors.")
                if members and value < max(cell[f"{prefix}.minor.{minor}"] for minor in members):
                    errors.append(f"{city} {year}: {prefix} middle {code} is below its largest minor.")
            for major in majors:
                members = [minor for minor in minors if minor_major[minor] == major]
                if cell[f"{prefix}.majorPresence.{major}"] > sum(cell[f"{prefix}.minor.{minor}"] for minor in members):
                    errors.append(f"{city} {year}: {prefix} major {major} exceeds the sum of its minors.")
    return errors


def build_lifecycle(in_scope: list[Any]) -> dict[str, Any]:
    """Exit records (registration-date resolvable) per caliber, outside the cells.

    Kept out of the city × year cells because exit year is a second time axis;
    registering it would turn the additive cube into a 城市 × 注册年 × 退出年 table.
    """
    exit_year_values = sorted({r.exit_year for r in in_scope if r.exit_year is not None})
    if not exit_year_values or exit_year_values[0] < 2013 or exit_year_values[-1] > 2025:
        raise CubeError(f"Unexpected exit-year range: {exit_year_values[:1]}…{exit_year_values[-1:]}")

    by_caliber: dict[str, Any] = {}
    for caliber, flag in (("broad", "broad_labeled"), ("exact", "exact_labeled")):
        records = [r for r in in_scope if getattr(r, flag)]
        with_exit = [r for r in records if r.exit_year is not None]
        non_active = sum(1 for r in records if r.status_group != "active")

        exits_by_year = {str(year): {name: 0 for name in EXIT_TYPES} for year in range(2013, 2026)}
        exits_by_city: dict[str, dict[str, dict[str, int]]] = {city: {} for city in CITIES}
        duration_year = [0] * (EXIT_DURATION_MAX + 1)
        duration_city = {city: [0] * (EXIT_DURATION_MAX + 1) for city in CITIES}
        for record in with_exit:
            label = EXIT_TYPE_GROUPS.get(record.status_group)
            if label is None:
                raise CubeError(f"Exit year on a record with status {record.status_group!r}.")
            year_key = str(record.exit_year)
            exits_by_year[year_key][label] += 1
            per_city = exits_by_city[record.city]
            per_city.setdefault(year_key, {name: 0 for name in EXIT_TYPES})[label] += 1
            years = record.exit_year - record.year
            if years > EXIT_DURATION_MAX:
                raise CubeError(f"Exit duration {years} years exceeds {EXIT_DURATION_MAX}: {record.city} {record.year}.")
            bucket = max(0, years)
            duration_year[bucket] += 1
            duration_city[record.city][bucket] += 1

        if sum(sum(row.values()) for row in exits_by_year.values()) != len(with_exit):
            raise CubeError(f"{caliber}: exitsByYear does not sum to withExitDate.")
        if sum(sum(sum(row.values()) for row in years.values()) for years in exits_by_city.values()) != len(with_exit):
            raise CubeError(f"{caliber}: exitsByCity does not sum to withExitDate.")
        if sum(duration_year) != len(with_exit):
            raise CubeError(f"{caliber}: durationByYear does not sum to withExitDate.")
        if sum(sum(counts) for counts in duration_city.values()) != len(with_exit):
            raise CubeError(f"{caliber}: durationByCity does not sum to withExitDate.")
        if non_active < len(with_exit):
            raise CubeError(f"{caliber}: exit-dated enterprises exceed non-active enterprises.")

        by_caliber[caliber] = {
            "withExitDate": len(with_exit),
            "nonActive": non_active,
            "withoutExitDate": non_active - len(with_exit),
            "exitsByYear": exits_by_year,
            "exitsByCity": {city: years for city, years in exits_by_city.items() if years},
            "durationByYear": [{"years": index, "count": count} for index, count in enumerate(duration_year)],
            "durationByCity": {
                city: [{"years": index, "count": count} for index, count in enumerate(counts)]
                for city, counts in duration_city.items()
            },
        }

    return {
        "baseDate": LIFECYCLE_BASE_DATE,
        "exitTypes": list(EXIT_TYPES),
        "byCaliber": by_caliber,
        "note": "退出记录仅含可从登记状态解析出日期的退出企业（注销/吊销/撤销）；早期退出存在名录覆盖不足，不作为存活分析。",
    }


def build(workbook_path: Path, output: Path, report: Path) -> dict[str, Any]:
    taxonomy = load_taxonomy(workbook_path)
    if len(taxonomy["coreCodes"]) != 36 or len(taxonomy["minors"]) != 65:
        raise CubeError("Taxonomy does not reconcile to 65 minors and 36 core minors.")
    loaded = load_enterprises(workbook_path, taxonomy)
    records = loaded["records"]
    meta = loaded["meta"]

    in_scope = [record for record in records if record.year in YEARS]
    excluded = len(records) - len(in_scope)
    layout = measure_layout(taxonomy)
    cells = aggregate(in_scope, layout, taxonomy)

    errors = check_cubes(cells, layout, taxonomy)
    if errors:
        raise CubeError("Cube self-checks failed:\n" + "\n".join(errors[:20]))

    ordered_cells = [cells[(city, year)] for city in CITIES for year in YEARS]
    total = sum_cells(ordered_cells, layout)

    # Independent recomputation from the enterprise records.
    expected = {
        "sample": len(in_scope),
        "broad.labeled": sum(1 for record in in_scope if record.broad_labeled),
        "exact.labeled": sum(1 for record in in_scope if record.exact_labeled),
        "broad.core": sum(1 for record in in_scope if record.broad_core == "核心产业"),
        "broad.nonCore": sum(1 for record in in_scope if record.broad_core == "非核心产业"),
        "exact.core": sum(1 for record in in_scope if record.exact_core == "核心产业"),
        "exact.nonCore": sum(1 for record in in_scope if record.exact_core == "非核心产业"),
        "broad.exact": sum(1 for record in in_scope if record.broad_exact),
    }
    for key, value in expected.items():
        if total[key] != value:
            raise CubeError(f"Cube total for {key} is {total[key]}, direct recomputation gives {value}.")

    # Subject-attribute groups (2025 snapshot): hard figures from the V3 wide table.
    documented_groups: dict[str, dict[str, dict[str, int]]] = {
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
    for prefix, groups in documented_groups.items():
        for group, expected_groups in groups.items():
            for key, expected_value in expected_groups.items():
                actual = total[f"{prefix}.{group}.{key}"]
                if actual != expected_value:
                    raise CubeError(f"{prefix}.{group}.{key} = {actual}, the wide table gives {expected_value}.")

    def labeled_map(prefix: str, group: str, keys: tuple[str, ...], labels: dict[str, str]) -> dict[str, int]:
        return {labels[key]: total[f"{prefix}.{group}.{key}"] for key in keys}

    lifecycle = build_lifecycle(in_scope)
    for prefix in ("broad", "exact"):
        block = lifecycle["byCaliber"][prefix]
        expected_non_active = total[f"{prefix}.labeled"] - total[f"{prefix}.status.active"]
        if block["nonActive"] != expected_non_active:
            raise CubeError(f"{prefix}: lifecycle.nonActive {block['nonActive']} != labeled - active {expected_non_active}.")
        if block["withExitDate"] > block["nonActive"]:
            raise CubeError(f"{prefix}: exit-dated records exceed non-active records.")

    for city in CITIES:
        city_records = [record for record in in_scope if record.city == city]
        direct = sum(1 for record in city_records if record.broad_labeled)
        from_cube = sum(cells[(city, year)]["broad.labeled"] for year in YEARS)
        if direct != from_cube:
            raise CubeError(f"{city}: broad labeled count {from_cube} differs from direct count {direct}.")
        if sum(cells[(city, year)]["sample"] for year in YEARS) != len(city_records):
            raise CubeError(f"{city}: sample count does not reconcile with the direct record count.")
    for year in YEARS:
        direct = sum(1 for record in in_scope if record.year == year)
        from_cube = sum(cells[(city, year)]["sample"] for city in CITIES)
        if direct != from_cube:
            raise CubeError(f"{year}: annual sample count {from_cube} differs from direct count {direct}.")

    # Documented figures from 企业分类说明.md (V3).
    documented = {
        "enterpriseCount": 15358,
        "labeledBroad": 15358,
        "labeledExact": 6898,
        "broadCore": 10412,
        "broadNonCore": 4946,
        "broadChainMain": {"上游": 8637, "中游": 1286, "下游": 706, "横向支撑": 4729},
        "broadMainMajor": {"01": 8920, "02": 706, "03": 1703, "04": 4029},
        "broadLateral": 4729,
    }
    corpus = {
        "enterpriseCount": len(records),
        "labeledBroad": sum(1 for record in records if record.broad_labeled),
        "labeledExact": sum(1 for record in records if record.exact_labeled),
        "broadCore": sum(1 for record in records if record.broad_core == "核心产业"),
        "broadNonCore": sum(1 for record in records if record.broad_core == "非核心产业"),
        "broadChainMain": {chain: sum(1 for record in records if record.broad_chain == chain) for chain in CHAIN_VALUES},
        "broadMainMajor": {
            major["code"]: sum(1 for record in records if record.broad_main_major == major["code"])
            for major in taxonomy["majors"]
        },
        "broadLateral": sum(1 for record in records if record.broad_lateral),
    }
    for key, value in documented.items():
        if corpus[key] != value:
            raise CubeError(f"Corpus {key} is {corpus[key]!r}, the V3 documentation states {value!r}.")

    check_against_documentation = {
        "corpusEnterpriseCount": corpus["enterpriseCount"],
        "inScopeEnterpriseCount": len(in_scope),
        "excludedBefore2000": excluded,
        "labeledBroadCorpus": corpus["labeledBroad"],
        "labeledExactCorpus": corpus["labeledExact"],
        "labeledBroadInScope": total["broad.labeled"],
        "labeledExactInScope": total["exact.labeled"],
        "broadMainChain": {chain: total[f"broad.chainMain.{chain}"] for chain in CHAIN_VALUES},
        "exactMainChain": {chain: total[f"exact.chainMain.{chain}"] for chain in CHAIN_VALUES},
        "broadMainMajor": {major["code"]: total[f"broad.mainMajor.{major['code']}"] for major in taxonomy["majors"]},
        "broadCore": total["broad.core"],
        "broadNonCore": total["broad.nonCore"],
        "broadBoth": total["broad.both"],
        "exactCore": total["exact.core"],
        "exactNonCore": total["exact.nonCore"],
        "exactBoth": total["exact.both"],
        "lateralEnterprises": total["broad.lateral"],
        "exactEnterprises": total["broad.exact"],
    }

    city_totals = {
        city: {
            "sample": sum(cells[(city, year)]["sample"] for year in YEARS),
            "broadLabeled": sum(cells[(city, year)]["broad.labeled"] for year in YEARS),
            "exactLabeled": sum(cells[(city, year)]["exact.labeled"] for year in YEARS),
            "broadCore": sum(cells[(city, year)]["broad.core"] for year in YEARS),
        }
        for city in CITIES
    }
    if sum(item["sample"] for item in city_totals.values()) != len(in_scope):
        raise CubeError("City totals do not sum to the in-scope total.")

    payload = {
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "source": {
            "folder": meta["folder"],
            "files": meta["sources"],
            "taxonomy": "低空65小类字典",
            "chainMapping": "chain_by_code_v3.json（源自 V3 broad_rules.py CHAIN_BY_CODE）",
            "note": "Cube built from the V3 four-dimension classification workbook (企业分类成果3). Each enterprise belongs to exactly one city and one registration year, so city × year cells are additive. The broad caliber classifies every in-scope enterprise; the exact caliber is its official-exact-match subset.",
        },
        "years": YEARS,
        "cities": CITIES,
        "calibers": {
            "broad": {
                "label": "宽口径",
                "definition": "全样本描述性分类：按官方 65 小类为每家企业归类（含产品归属、登记模板表述、行业与名称兜底），共 15,358 家。",
                "labeledInScope": total["broad.labeled"],
                "labeledCorpus": meta["labeledBroad"],
                "averageLabelsPerLabeled": meta["averageLabelsPerLabeledBroad"],
                "linkedMinors": meta["linkedMinorsBroad"],
                "note": "宽口径为描述性归类，官方精确对应率 44.9%；销售经销类企业按产品归属归入制造小类并显式标记，不能解读为实际制造活动。",
            },
            "exact": {
                "label": "官方精确对应",
                "definition": "宽口径中「官方精确对应=是」的子集：业务表述与官方 65 小类直接对应，共 6,898 家。",
                "labeledInScope": total["exact.labeled"],
                "labeledCorpus": meta["labeledExact"],
                "averageLabelsPerLabeled": meta["averageLabelsPerLabeledExact"],
                "linkedMinors": meta["linkedMinorsExact"],
                "note": "官方精确对应是宽口径的高可信子集，用于观察剔除兜底归类后的结构。",
            },
        },
        "taxonomy": {
            "majors": [{**item, "color": MAJOR_COLORS.get(item["code"], "#6986A6")} for item in taxonomy["majors"]],
            "middles": taxonomy["middles"],
            "minors": [
                {
                    **item,
                    "color": MAJOR_COLORS.get(item["majorCode"], "#6986A6"),
                }
                for item in sorted(taxonomy["minors"].values(), key=lambda node: node["code"])
            ],
            "chainMinorCounts": taxonomy["chainMinorCounts"],
            "lateralMinorCount": taxonomy["lateralMinorCount"],
        },
        "segments": [{"key": name, "name": name} for name in SEGMENT_KEYS],
        "chains": list(CHAIN_VALUES),
        "evidenceLevels": [],
        "layout": layout,
        "cells": [[cell[key] for key in layout] for cell in ordered_cells],
        "headline": {
            **check_against_documentation,
            "cityTotals": city_totals,
            "broadSize": labeled_map("broad", "size", SIZE_GROUP_ORDER, SIZE_LABELS),
            "exactSize": labeled_map("exact", "size", SIZE_GROUP_ORDER, SIZE_LABELS),
            "broadInsured": labeled_map("broad", "insured", INSURED_GROUP_ORDER, INSURED_LABELS),
            "exactInsured": labeled_map("exact", "insured", INSURED_GROUP_ORDER, INSURED_LABELS),
            "broadAge": labeled_map("broad", "age", AGE_GROUP_ORDER, AGE_LABELS),
            "exactAge": labeled_map("exact", "age", AGE_GROUP_ORDER, AGE_LABELS),
            "broadStatus": labeled_map("broad", "status", STATUS_GROUP_ORDER, STATUS_LABELS),
            "exactStatus": labeled_map("exact", "status", STATUS_GROUP_ORDER, STATUS_LABELS),
            "lifecycleSummary": {
                prefix: {
                    "withExitDate": lifecycle["byCaliber"][prefix]["withExitDate"],
                    "nonActive": lifecycle["byCaliber"][prefix]["nonActive"],
                    "withoutExitDate": lifecycle["byCaliber"][prefix]["withoutExitDate"],
                }
                for prefix in ("broad", "exact")
            },
        },
        "lifecycle": lifecycle,
        "countingNote": (
            "同一企业可命中多个小类、多个大类、多个产业链环节，因此小类/中类/大类/链位计数会重叠；"
            "本立方体按城市 × 年份预聚合，每个企业内部按类别去重，城市与年份之间可加。"
            "宽口径为全样本描述性分类（含兜底与产品归属推断），官方精确对应为其高可信子集。"
            "企业主体属性（规模、参保人数、登记年龄、当前状态）为 2025 年快照：规模分组是数据提供方原始标签，"
            "不是统计口径划型；参保人数分组仅作人员规模代理（年份不一、缺失约 26.7%）；"
            "登记年龄 = 2025 − 注册年份，不是低空业务年限；退出记录只含可解析退出日期的企业，不作为存活分析。"
        ),
    }

    output.parent.mkdir(parents=True, exist_ok=True)
    temp = output.with_name(output.name + ".tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    temp.replace(output)

    report.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "# Industry Cube Check (V3)",
        "",
        f"- Generated: {payload['generatedAt']}",
        f"- Source folder: `{meta['folder']}`",
        f"- Corpus enterprises: {meta['corpusEnterpriseCount']:,} (excluded: {meta['excludedCount']})",
        f"- In-scope enterprises (2000–2025): {len(in_scope):,} (excluded: {excluded})",
        f"- Cube cells: {len(ordered_cells)} (9 cities × 26 years)",
        f"- Measures per cell: {len(layout)}",
        f"- Payload size: {output.stat().st_size / 1024:.1f} kB",
        "",
        "## Caliber totals",
        "",
        "| 口径 | 有标签（全库） | 有标签（研究期） | 平均标签数 | 命中/65 小类 |",
        "|---|---|---|---|---|",
        f"| 宽口径 | {meta['labeledBroad']:,} | {total['broad.labeled']:,} | {meta['averageLabelsPerLabeledBroad']} | {meta['linkedMinorsBroad']} |",
        f"| 官方精确对应 | {meta['labeledExact']:,} | {total['exact.labeled']:,} | {meta['averageLabelsPerLabeledExact']} | {meta['linkedMinorsExact']} |",
        "",
        "## Recomputed aggregates",
        "",
        "Core / non-core are read from the V3 label (`宽口径_核心属性`), which follows the",
        "main minor only; `core + nonCore = labeled` holds and `both` is always 0.",
        "",
        "| 指标 | 宽口径 | 官方精确对应 |",
        "|---|---|---|",
        f"| 核心产业 | {total['broad.core']:,} | {total['exact.core']:,} |",
        f"| 非核心产业 | {total['broad.nonCore']:,} | {total['exact.nonCore']:,} |",
        f"| 上游（主营） | {total['broad.chainMain.上游']:,} | {total['exact.chainMain.上游']:,} |",
        f"| 中游（主营） | {total['broad.chainMain.中游']:,} | {total['exact.chainMain.中游']:,} |",
        f"| 下游（主营） | {total['broad.chainMain.下游']:,} | {total['exact.chainMain.下游']:,} |",
        f"| 横向支撑（主营） | {total['broad.chainMain.横向支撑']:,} | {total['exact.chainMain.横向支撑']:,} |",
        f"| 跨链位企业 | {total['broad.multiChain']:,} | {total['exact.multiChain']:,} |",
        "",
        "## Subject attributes (2025 snapshot)",
        "",
        "| 分组 | 类别 | 宽口径 | 官方精确对应 |",
        "|---|---|---|---|",
    ]
    for group, group_name, keys, labels in (
        ("size", "规模分组（提供方原始标签）", SIZE_GROUP_ORDER, SIZE_LABELS),
        ("insured", "参保人数分组（人员规模代理）", INSURED_GROUP_ORDER, INSURED_LABELS),
        ("age", "登记年龄（2025 − 注册年份）", AGE_GROUP_ORDER, AGE_LABELS),
        ("status", "当前登记状态（2025 快照）", STATUS_GROUP_ORDER, STATUS_LABELS),
    ):
        for key in keys:
            lines.append(
                f"| {group_name} | {labels[key]} | {total[f'broad.{group}.{key}']:,} | {total[f'exact.{group}.{key}']:,} |"
            )
    broad_lifecycle = lifecycle["byCaliber"]["broad"]
    exact_lifecycle = lifecycle["byCaliber"]["exact"]
    lines += [
        "",
        "## Exit records (lifecycle)",
        "",
        "| 指标 | 宽口径 | 官方精确对应 |",
        "|---|---|---|",
        f"| 有退出日期 | {broad_lifecycle['withExitDate']:,} | {exact_lifecycle['withExitDate']:,} |",
        f"| 非存续 | {broad_lifecycle['nonActive']:,} | {exact_lifecycle['nonActive']:,} |",
        f"| 非存续但无日期 | {broad_lifecycle['withoutExitDate']:,} | {exact_lifecycle['withoutExitDate']:,} |",
        "",
        "退出年份分布（宽口径，注销 / 吊销 / 撤销）：",
        "",
        "| 退出年份 | 注销 | 吊销 | 撤销 | 合计 |",
        "|---|---|---|---|---|",
    ]
    for year, exit_row in broad_lifecycle["exitsByYear"].items():
        if sum(exit_row.values()) == 0:
            continue
        lines.append(
            f"| {year} | {exit_row['注销']:,} | {exit_row['吊销']:,} | {exit_row['撤销']:,} | {sum(exit_row.values()):,} |"
        )
    peak = max(broad_lifecycle["durationByYear"], key=lambda item: item["count"])
    lines += ["", f"退出时存续时长峰值：{peak['years']} 年（{peak['count']:,} 家，宽口径）。", ""]
    lines += [
        "## City totals (broad)",
        "",
        "| 城市 | 样本 | 有标签 | 官方精确对应 | 核心产业 |",
        "|---|---|---|---|---|",
    ]
    for city in CITIES:
        item = city_totals[city]
        lines.append(f"| {city} | {item['sample']:,} | {item['broadLabeled']:,} | {item['exactLabeled']:,} | {item['broadCore']:,} |")
    lines += [
        "",
        "## Checks passed",
        "",
        "- Every measure is a non-negative integer; labeled ≤ sample; exact labeled ≤ broad labeled.",
        "- Per cell: core + non-core = labeled (label caliber); main-major and main-chain counts sum to labeled.",
        "- Cube totals equal an independent per-record recomputation for sample, labeled, core, non-core and exact.",
        "- Every city and every year reconciles with the direct record count.",
        "- Headline figures equal the figures published in `企业分类说明.md` (V3):",
        "  15,358 / 6,898 / 10,412 / 4,946 / 8,637 / 1,286 / 706 / 4,729 / 8,920 / 706 / 1,703 / 4,029.",
        "",
    ]
    report.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return payload


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--workbook",
        type=Path,
        default=Path(r"D:/huihui/Documents/低空经济产业研究/低空数据库/企业分类成果3/企业分类结果.xlsx"),
    )
    parser.add_argument("--output", type=Path, default=PUBLIC_DATA / "industry_cube.json")
    parser.add_argument("--report", type=Path, default=REPORTS / "INDUSTRY_CUBE_CHECK.md")
    args = parser.parse_args()
    try:
        payload = build(args.workbook, args.output, args.report)
    except (CubeError, ReclassError) as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 2
    headline = payload["headline"]
    print(f"Built industry cube: {len(payload['cells'])} cells × {len(payload['layout'])} measures")
    print(f"In-scope {headline['inScopeEnterpriseCount']:,}; broad labeled {headline['labeledBroadInScope']:,}; exact labeled {headline['labeledExactInScope']:,}")
    print(f"Report: {args.report}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
