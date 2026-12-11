#!/usr/bin/env python3
"""Build the pre-aggregated city × year industry-structure cube.

The Industry page lets a reader pick a caliber (strict / loose), a city and a
registration-year window. Every chart on that page must follow the selection, so
the aggregation cannot happen in the browser: a browser-side sum of per-city
counts cannot de-duplicate enterprises inside a category group.

Because every enterprise belongs to exactly one city and one registration year,
a city × year cross-tab is additive: summing cells never double-counts an
enterprise, and per-cell de-duplication inside each category group is preserved.
The cube therefore stores one measure vector per city-year cell and nothing is
computed at render time beyond adding cells.

Output: ``public/data/industry_cube.json`` plus a human-readable check report.
All checks are hard failures: the payload is never written when they fail.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))

from industry_reclass import (  # noqa: E402
    CHAIN_VALUES,
    CITIES,
    SEGMENT_KEYS,
    ReclassError,
    load_enterprises,
    load_taxonomy,
)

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
EVIDENCE_LEVELS = ("高", "中")


class CubeError(RuntimeError):
    pass


def measure_layout(taxonomy: dict[str, Any]) -> list[str]:
    majors = [item["code"] for item in taxonomy["majors"]]
    middles = [item["code"] for item in taxonomy["middles"]]
    minors = sorted(taxonomy["minors"])
    layout = ["sample", "sales"]
    layout += [
        "strict.labeled", "strict.core", "strict.nonCore", "strict.both",
        "strict.multiChain", "strict.multiMajor", "strict.sales",
    ]
    layout += [f"strict.mainMajor.{code}" for code in majors]
    layout += [f"strict.majorPresence.{code}" for code in majors]
    layout += [f"strict.chainMain.{chain}" for chain in CHAIN_VALUES]
    layout += [f"strict.chainPresence.{chain}" for chain in CHAIN_VALUES]
    layout += [f"strict.middle.{code}" for code in middles]
    layout += [f"strict.minor.{code}" for code in minors]
    layout += [f"strict.segment.{name}" for name in SEGMENT_KEYS]
    layout += [f"strict.confidence.{level}" for level in EVIDENCE_LEVELS]
    layout += ["strict.lateral"]
    layout += [
        "loose.labeled", "loose.core", "loose.nonCore", "loose.both",
        "loose.multiChain", "loose.multiMajor", "loose.sales",
    ]
    layout += [f"loose.majorPresence.{code}" for code in majors]
    layout += [f"loose.chainMain.{chain}" for chain in CHAIN_VALUES]
    layout += [f"loose.chainPresence.{chain}" for chain in CHAIN_VALUES]
    layout += [f"loose.middle.{code}" for code in middles]
    layout += [f"loose.minor.{code}" for code in minors]
    return layout


def empty_cell(layout: list[str]) -> dict[str, int]:
    return {key: 0 for key in layout}


def add_record(cell: dict[str, int], record: Any, core_codes: set[str], non_core_codes: set[str], minor_middle: dict[str, str]) -> None:
    cell["sample"] += 1
    if record.sales:
        cell["sales"] += 1

    # ---- strict caliber ----
    if record.strict_labeled:
        cell["strict.labeled"] += 1
        if record.strict_minors & core_codes:
            cell["strict.core"] += 1
        if record.strict_minors & non_core_codes:
            cell["strict.nonCore"] += 1
        if record.strict_minors & core_codes and record.strict_minors & non_core_codes:
            cell["strict.both"] += 1
        if len(record.strict_chains) >= 2:
            cell["strict.multiChain"] += 1
        if len(record.strict_majors) >= 2:
            cell["strict.multiMajor"] += 1
        if record.strict_main_major:
            cell[f"strict.mainMajor.{record.strict_main_major}"] += 1
        for major in record.strict_majors:
            cell[f"strict.majorPresence.{major}"] += 1
        if record.strict_main_chain in CHAIN_VALUES:
            cell[f"strict.chainMain.{record.strict_main_chain}"] += 1
        for chain in record.strict_chains:
            cell[f"strict.chainPresence.{chain}"] += 1
        for minor in record.strict_minors:
            cell[f"strict.minor.{minor}"] += 1
        for middle in {minor_middle[minor] for minor in record.strict_minors if minor in minor_middle}:
            cell[f"strict.middle.{middle}"] += 1
        if record.strict_segment:
            cell[f"strict.segment.{record.strict_segment}"] += 1
        if record.strict_evidence in EVIDENCE_LEVELS:
            cell[f"strict.confidence.{record.strict_evidence}"] += 1
        if record.strict_lateral:
            cell["strict.lateral"] += 1
        if record.sales:
            cell["strict.sales"] += 1

    # ---- loose caliber ----
    if record.loose_labeled:
        cell["loose.labeled"] += 1
        if record.loose_minors & core_codes:
            cell["loose.core"] += 1
        if record.loose_minors & non_core_codes:
            cell["loose.nonCore"] += 1
        if record.loose_minors & core_codes and record.loose_minors & non_core_codes:
            cell["loose.both"] += 1
        if len(record.loose_chains) >= 2:
            cell["loose.multiChain"] += 1
        if len(record.loose_majors) >= 2:
            cell["loose.multiMajor"] += 1
        for major in record.loose_majors:
            cell[f"loose.majorPresence.{major}"] += 1
        if record.loose_chain in CHAIN_VALUES:
            cell[f"loose.chainMain.{record.loose_chain}"] += 1
        for chain in record.loose_chains:
            cell[f"loose.chainPresence.{chain}"] += 1
        for minor in record.loose_minors:
            cell[f"loose.minor.{minor}"] += 1
        for middle in {minor_middle[minor] for minor in record.loose_minors if minor in minor_middle}:
            cell[f"loose.middle.{middle}"] += 1
        if record.sales:
            cell["loose.sales"] += 1


def aggregate(records: list[Any], layout: list[str], taxonomy: dict[str, Any]) -> dict[str, Any]:
    core_codes = set(taxonomy["coreCodes"])
    non_core_codes = set(taxonomy["nonCoreCodes"])
    minor_middle = {code: item["middleCode"] for code, item in taxonomy["minors"].items()}
    cells: dict[tuple[str, int], dict[str, int]] = {
        (city, year): empty_cell(layout) for city in CITIES for year in YEARS
    }
    for record in records:
        add_record(cells[(record.city, record.year)], record, core_codes, non_core_codes, minor_middle)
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
        if cell["strict.labeled"] > cell["sample"] or cell["loose.labeled"] > cell["sample"]:
            errors.append(f"{city} {year}: labeled enterprises exceed the sample.")
        if cell["loose.labeled"] < cell["strict.labeled"]:
            errors.append(f"{city} {year}: loose caliber has fewer labeled enterprises than strict.")
        if cell["strict.core"] + cell["strict.nonCore"] - cell["strict.both"] != cell["strict.labeled"]:
            errors.append(f"{city} {year}: strict core + non-core - both does not equal labeled.")
        if cell["loose.core"] + cell["loose.nonCore"] - cell["loose.both"] != cell["loose.labeled"]:
            errors.append(f"{city} {year}: loose core + non-core - both does not equal labeled.")
        if sum(cell[f"strict.mainMajor.{code}"] for code in majors) != cell["strict.labeled"]:
            errors.append(f"{city} {year}: strict main-major counts do not sum to labeled enterprises.")
        for chain in CHAIN_VALUES:
            if cell[f"strict.chainMain.{chain}"] > cell[f"strict.chainPresence.{chain}"]:
                errors.append(f"{city} {year}: strict main chain {chain} exceeds its presence count.")
            if cell[f"loose.chainMain.{chain}"] > cell[f"loose.chainPresence.{chain}"]:
                errors.append(f"{city} {year}: loose main chain {chain} exceeds its presence count.")
        if sum(cell[f"strict.chainMain.{chain}"] for chain in CHAIN_VALUES) != cell["strict.labeled"]:
            errors.append(f"{city} {year}: strict main-chain counts do not sum to labeled enterprises.")
        if sum(cell[f"loose.chainMain.{chain}"] for chain in CHAIN_VALUES) != cell["loose.labeled"]:
            errors.append(f"{city} {year}: loose main-chain counts do not sum to labeled enterprises.")
        if sum(cell[f"strict.segment.{name}"] for name in SEGMENT_KEYS) != cell["strict.labeled"]:
            errors.append(f"{city} {year}: strict business-segment counts do not sum to labeled enterprises.")
        if cell["strict.core"] > cell["strict.labeled"] or cell["strict.nonCore"] > cell["strict.labeled"]:
            errors.append(f"{city} {year}: a strict core group exceeds labeled enterprises.")
        if cell["strict.multiMajor"] > cell["strict.labeled"] or cell["loose.multiMajor"] > cell["loose.labeled"]:
            errors.append(f"{city} {year}: multi-major count exceeds labeled enterprises.")
        if cell["strict.multiChain"] > cell["strict.labeled"] or cell["loose.multiChain"] > cell["loose.labeled"]:
            errors.append(f"{city} {year}: multi-chain count exceeds labeled enterprises.")
        if cell["strict.lateral"] > cell["strict.labeled"]:
            errors.append(f"{city} {year}: lateral-support count exceeds labeled enterprises.")
        for caliber in ("strict", "loose"):
            labeled = cell[f"{caliber}.labeled"]
            for code in minors:
                if cell[f"{caliber}.minor.{code}"] > labeled:
                    errors.append(f"{city} {year}: {caliber} minor {code} exceeds labeled enterprises.")
            for code in middles:
                value = cell[f"{caliber}.middle.{code}"]
                if value > labeled:
                    errors.append(f"{city} {year}: {caliber} middle {code} exceeds labeled enterprises.")
                members = [minor for minor in minors if minor_middle[minor] == code]
                if members and value > sum(cell[f"{caliber}.minor.{minor}"] for minor in members):
                    errors.append(f"{city} {year}: {caliber} middle {code} exceeds the sum of its minors.")
                if members and cell[f"{caliber}.middle.{code}"] < max(cell[f"{caliber}.minor.{minor}"] for minor in members):
                    errors.append(f"{city} {year}: {caliber} middle {code} is below its largest minor.")
            for major in majors:
                members = [minor for minor in minors if minor_major[minor] == major]
                if cell[f"{caliber}.majorPresence.{major}"] > sum(cell[f"{caliber}.minor.{minor}"] for minor in members):
                    errors.append(f"{city} {year}: {caliber} major {major} exceeds the sum of its minors.")
    return errors


def build(folder: Path, taxonomy_folder: Path, output: Path, report: Path) -> dict[str, Any]:
    taxonomy = load_taxonomy(taxonomy_folder)
    if taxonomy["chainMinorCounts"] != {"上游": 20, "中游": 20, "下游": 25} or len(taxonomy["coreCodes"]) != 36:
        raise CubeError(f"Taxonomy does not reconcile to 20/20/25 chain minors and 36 core minors: {taxonomy['chainMinorCounts']}")
    loaded = load_enterprises(folder, taxonomy)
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

    # Independent recomputation from the enterprise records, used to prove that
    # the additive cube equals a direct group-by aggregation.
    core_codes = set(taxonomy["coreCodes"])
    non_core_codes = set(taxonomy["nonCoreCodes"])
    expected = {
        "sample": len(in_scope),
        "strict.labeled": sum(1 for record in in_scope if record.strict_labeled),
        "loose.labeled": sum(1 for record in in_scope if record.loose_labeled),
        "strict.core": sum(1 for record in in_scope if record.strict_minors & core_codes),
        "strict.nonCore": sum(1 for record in in_scope if record.strict_minors & non_core_codes),
        "loose.core": sum(1 for record in in_scope if record.loose_minors & core_codes),
        "loose.nonCore": sum(1 for record in in_scope if record.loose_minors & non_core_codes),
        "sales": sum(1 for record in in_scope if record.sales),
    }
    for key, value in expected.items():
        if total[key] != value:
            raise CubeError(f"Cube total for {key} is {total[key]}, direct recomputation gives {value}.")

    for city in CITIES:
        city_records = [record for record in in_scope if record.city == city]
        direct = sum(1 for record in city_records if record.strict_labeled)
        from_cube = sum(cells[(city, year)]["strict.labeled"] for year in YEARS)
        if direct != from_cube:
            raise CubeError(f"{city}: strict labeled count {from_cube} differs from direct count {direct}.")
        if sum(cells[(city, year)]["sample"] for year in YEARS) != len(city_records):
            raise CubeError(f"{city}: sample count does not reconcile with the direct record count.")
    for year in YEARS:
        direct = sum(1 for record in in_scope if record.year == year)
        from_cube = sum(cells[(city, year)]["sample"] for city in CITIES)
        if direct != from_cube:
            raise CubeError(f"{year}: annual sample count {from_cube} differs from direct count {direct}.")

    corpus = {
        "enterpriseCount": len(records),
        "labeledStrict": sum(1 for record in records if record.strict_labeled),
        "labeledLoose": sum(1 for record in records if record.loose_labeled),
        "strictCoreLabel": sum(1 for record in records if record.strict_core == "核心产业"),
        "strictNonCoreLabel": sum(1 for record in records if record.strict_core == "非核心产业"),
        "strictMainChain": {chain: sum(1 for record in records if record.strict_main_chain == chain) for chain in CHAIN_VALUES},
        "looseMainChain": {chain: sum(1 for record in records if record.loose_chain == chain) for chain in CHAIN_VALUES},
        "strictMainMajor": {
            major["code"]: sum(1 for record in records if record.strict_main_major == major["code"])
            for major in taxonomy["majors"]
        },
        "sales": sum(1 for record in records if record.sales),
        "lateral": sum(1 for record in records if record.strict_labeled and record.strict_lateral),
        "looseCoreLabel": sum(1 for record in records if record.loose_core == "核心产业"),
        "looseNonCoreLabel": sum(1 for record in records if record.loose_core == "非核心产业"),
    }
    documented = {
        "enterpriseCount": 15807,
        "labeledStrict": 5463,
        "labeledLoose": 9790,
        "strictCoreLabel": 4202,
        "strictNonCoreLabel": 1261,
        "strictMainChain": {"上游": 1298, "中游": 3011, "下游": 1154},
        "looseMainChain": {"上游": 5192, "中游": 3338, "下游": 1260},
        "strictMainMajor": {"01": 3321, "02": 858, "03": 78, "04": 1206},
        "sales": 8217,
        "lateral": 980,
    }
    for key, value in documented.items():
        if corpus[key] != value:
            raise CubeError(f"Corpus {key} is {corpus[key]!r}, the source documentation states {value!r}.")

    check_against_documentation = {
        "corpusEnterpriseCount": corpus["enterpriseCount"],
        "inScopeEnterpriseCount": len(in_scope),
        "excludedBefore2000": excluded,
        "labeledStrictCorpus": corpus["labeledStrict"],
        "labeledLooseCorpus": corpus["labeledLoose"],
        "labeledStrictInScope": total["strict.labeled"],
        "labeledLooseInScope": total["loose.labeled"],
        "strictMainChain": {chain: total[f"strict.chainMain.{chain}"] for chain in CHAIN_VALUES},
        "looseMainChain": {chain: total[f"loose.chainMain.{chain}"] for chain in CHAIN_VALUES},
        "strictMainMajor": {major["code"]: total[f"strict.mainMajor.{major['code']}"] for major in taxonomy["majors"]},
        "strictCore": total["strict.core"],
        "strictNonCore": total["strict.nonCore"],
        "strictBoth": total["strict.both"],
        "looseCore": total["loose.core"],
        "looseNonCore": total["loose.nonCore"],
        "looseBoth": total["loose.both"],
        "salesEnterprises": total["sales"],
        "lateralEnterprises": total["strict.lateral"],
    }
    for chain in CHAIN_VALUES:
        if total[f"strict.chainMain.{chain}"] != sum(1 for record in in_scope if record.strict_main_chain == chain):
            raise CubeError(f"In-scope strict main-chain {chain} does not reconcile with the direct record count.")
        if total[f"loose.chainMain.{chain}"] != sum(1 for record in in_scope if record.loose_chain == chain):
            raise CubeError(f"In-scope loose main-chain {chain} does not reconcile with the direct record count.")
    for major in taxonomy["majors"]:
        direct = sum(1 for record in in_scope if record.strict_main_major == major["code"])
        if total[f"strict.mainMajor.{major['code']}"] != direct:
            raise CubeError(f"In-scope strict main-major {major['code']} does not reconcile with the direct record count.")
    # core / non-core / both are group counts, not exclusive labels: an
    # enterprise that carries a core minor and a non-core minor is counted in
    # both groups and subtracted once in `both`. check_cubes() verifies
    # core + nonCore − both = labeled for every cell, so no extra identity is
    # asserted here.

    city_totals = {
        city: {
            "sample": sum(cells[(city, year)]["sample"] for year in YEARS),
            "strictLabeled": sum(cells[(city, year)]["strict.labeled"] for year in YEARS),
            "looseLabeled": sum(cells[(city, year)]["loose.labeled"] for year in YEARS),
            "strictCore": sum(cells[(city, year)]["strict.core"] for year in YEARS),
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
            "taxonomy": "01_国家65小类标准分类映射表.xlsx",
            "chainMapping": "02_产业链上中下游映射表.xlsx",
            "note": "Cube built from the re-classification workbooks (二次分类成果). Each enterprise belongs to exactly one city and one registration year, so city × year cells are additive.",
        },
        "years": YEARS,
        "cities": CITIES,
        "calibers": {
            "strict": {
                "label": "严格口径",
                "definition": "只采信经营范围中写明具体产品或业务活动的证据，排除登记模板表述与目录式罗列。",
                "labeledInScope": total["strict.labeled"],
                "labeledCorpus": meta["labeledStrict"],
                "averageLabelsPerLabeled": meta["averageLabelsPerLabeledStrict"],
                "linkedMinors": meta["linkedMinorsStrict"],
            },
            "loose": {
                "label": "宽松口径",
                "definition": "在严格口径之上，同时采信登记模板表述（如「无人机软硬件的技术开发、应用」）与目录式罗列中的低空条目。",
                "labeledInScope": total["loose.labeled"],
                "labeledCorpus": meta["labeledLoose"],
                "averageLabelsPerLabeled": meta["averageLabelsPerLabeledLoose"],
                "linkedMinors": meta["linkedMinorsLoose"],
                "note": "宽松口径新增的标签高度集中于「040102 低空工程技术研究和试验」，该小类同时是上游与横向支撑类，会把研发类登记模板计入上游。",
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
        "evidenceLevels": list(EVIDENCE_LEVELS),
        "layout": layout,
        "cells": [[cell[key] for key in layout] for cell in ordered_cells],
        "headline": {
            **check_against_documentation,
            "strictConfidence": {level: total[f"strict.confidence.{level}"] for level in EVIDENCE_LEVELS},
            "cityTotals": city_totals,
            "coreLooseDrift": meta["coreLooseDrift"],
            "coreLooseDriftNote": meta["coreLooseDriftNote"],
        },
        "countingNote": (
            "同一企业可命中多个小类、多个大类、多个产业链环节，因此小类/中类/大类/链位计数会重叠；"
            "本立方体按城市 × 年份预聚合，每个企业内部按类别去重，城市与年份之间可加。"
        ),
    }

    output.parent.mkdir(parents=True, exist_ok=True)
    temp = output.with_name(output.name + ".tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    temp.replace(output)

    report.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "# Industry Cube Check",
        "",
        f"- Generated: {payload['generatedAt']}",
        f"- Source folder: `{meta['folder']}`",
        f"- Corpus enterprises: {meta['corpusEnterpriseCount']:,}",
        f"- In-scope enterprises (2000–2025): {len(in_scope):,} (excluded: {excluded})",
        f"- Cube cells: {len(ordered_cells)} (9 cities × 26 years)",
        f"- Measures per cell: {len(layout)}",
        f"- Payload size: {output.stat().st_size / 1024:.1f} kB",
        "",
        "## Caliber totals",
        "",
        "| 口径 | 有标签（全库） | 有标签（研究期） | 平均标签数 | 命中/65 小类 |",
        "|---|---|---|---|---|",
        f"| 严格 | {meta['labeledStrict']:,} | {total['strict.labeled']:,} | {meta['averageLabelsPerLabeledStrict']} | {meta['linkedMinorsStrict']} |",
        f"| 宽松 | {meta['labeledLoose']:,} | {total['loose.labeled']:,} | {meta['averageLabelsPerLabeledLoose']} | {meta['linkedMinorsLoose']} |",
        "",
        "## Recomputed aggregates",
        "",
        "Group counts overlap (an enterprise can carry a core and a non-core minor), so the group counts",
        "are not exclusive labels. `core + nonCore − both = labeled` for every cell.",
        "",
        "| 指标 | 严格口径 | 宽松口径 |",
        "|---|---|---|",
        f"| 核心产业（组计数，含两类都命中） | {total['strict.core']:,} | {total['loose.core']:,} |",
        f"| 非核心产业（组计数，含两类都命中） | {total['strict.nonCore']:,} | {total['loose.nonCore']:,} |",
        f"| 两类都命中 | {total['strict.both']:,} | {total['loose.both']:,} |",
        f"| 核心产业（核心优先口径，含两类都命中） | {total['strict.labeled'] - (total['strict.nonCore'] - total['strict.both']):,} | {corpus['looseCoreLabel']:,} |",
        f"| 非核心产业（不含两类都命中） | {total['strict.nonCore'] - total['strict.both']:,} | {corpus['looseNonCoreLabel']:,} |",
        f"| 上游（主营） | {total['strict.chainMain.上游']:,} | {total['loose.chainMain.上游']:,} |",
        f"| 中游（主营） | {total['strict.chainMain.中游']:,} | {total['loose.chainMain.中游']:,} |",
        f"| 下游（主营） | {total['strict.chainMain.下游']:,} | {total['loose.chainMain.下游']:,} |",
        f"| 跨链位企业 | {total['strict.multiChain']:,} | {total['loose.multiChain']:,} |",
        "",
        "## City totals (strict)",
        "",
        "| 城市 | 样本 | 有标签 | 有标签率 | 核心产业 | 核心占有标签 |",
        "|---|---|---|---|---|---|",
    ]
    for city in CITIES:
        item = city_totals[city]
        rate = item["strictLabeled"] / item["sample"] if item["sample"] else 0
        core_rate = item["strictCore"] / item["strictLabeled"] if item["strictLabeled"] else 0
        lines.append(f"| {city} | {item['sample']:,} | {item['strictLabeled']:,} | {rate * 100:.1f}% | {item['strictCore']:,} | {core_rate * 100:.1f}% |")
    lines += [
        "",
        "## Checks passed",
        "",
        "- Every measure is a non-negative integer; labeled ≤ sample; loose labeled ≥ strict labeled.",
        "- Per cell: core + non-core − both = labeled; main-major and main-chain counts sum to labeled;",
        "  business-segment counts sum to strict labeled; middle counts sit between their largest minor and the sum of minors.",
        "- Cube totals equal an independent per-record recomputation for sample, labeled, core, non-core and sales.",
        "- Every city and every year reconciles with the direct record count.",
        "- Headline figures equal the figures published in `00_二次分类说明.md` (5,463 / 9,790 / 1,298 / 3,011 / 1,154 / 3,321 / 858 / 78 / 1,206 / 4,202 / 1,261 / 8,217).",
        "",
        f"- Loose-caliber core label drift corrected from the source table: {meta['coreLooseDrift']} enterprises.",
        "  The workbook labels them 核心产业 while every minor code they carry is non-core; the label is",
        "  recomputed from the codes. Corpus exclusive labels move from the source's 4,523 核心 / 5,267 非核心",
        f"  to the recomputed {corpus['looseCoreLabel']:,} / {corpus['looseNonCoreLabel']:,} (sum unchanged at 9,790).",
    ]
    report.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return payload


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--reclass-folder",
        type=Path,
        default=Path(r"D:/huihui/Documents/低空经济产业研究/低空数据库/企业分类映射成果/二次分类成果"),
    )
    parser.add_argument(
        "--taxonomy-folder",
        type=Path,
        default=Path(r"D:/huihui/Documents/低空经济产业研究/低空数据库/企业分类映射成果"),
    )
    parser.add_argument("--output", type=Path, default=PUBLIC_DATA / "industry_cube.json")
    parser.add_argument("--report", type=Path, default=REPORTS / "INDUSTRY_CUBE_CHECK.md")
    args = parser.parse_args()
    try:
        payload = build(args.reclass_folder, args.taxonomy_folder, args.output, args.report)
    except (CubeError, ReclassError) as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 2
    headline = payload["headline"]
    print(f"Built industry cube: {len(payload['cells'])} cells × {len(payload['layout'])} measures")
    print(f"In-scope {headline['inScopeEnterpriseCount']:,}; strict labeled {headline['labeledStrictInScope']:,}; loose labeled {headline['labeledLooseInScope']:,}")
    print(f"Report: {args.report}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
