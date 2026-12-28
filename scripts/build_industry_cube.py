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
        },
        "countingNote": (
            "同一企业可命中多个小类、多个大类、多个产业链环节，因此小类/中类/大类/链位计数会重叠；"
            "本立方体按城市 × 年份预聚合，每个企业内部按类别去重，城市与年份之间可加。"
            "宽口径为全样本描述性分类（含兜底与产品归属推断），官方精确对应为其高可信子集。"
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
