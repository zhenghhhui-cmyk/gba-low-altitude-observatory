#!/usr/bin/env python3
"""Aggregate the re-classification records into the published industry payload.

The Industry page itself is driven by the pre-aggregated cube
(``build_industry_cube.py``). This module produces the smaller, full-sample
aggregates that the rest of the site reads (home KPIs, evolution page, city
pages) plus the loose-caliber comparison block, so that every page quotes the
same numbers.

Both calibers are computed from the same records:

* **strict** — only concrete product/business-activity evidence
* **loose** — strict evidence plus registration-template and catalogue wording

Counting follows one rule everywhere: an enterprise is counted once per group
(major / middle / chain segment / core group), so group counts overlap and the
shares do not add to 100% across groups.
"""
from __future__ import annotations

from typing import Any, Iterable

from industry_reclass import CHAIN_VALUES, SEGMENT_KEYS, EnterpriseRecord

CALIBER_LABELS = {"strict": "严格口径", "loose": "宽松口径"}
CALIBER_DEFINITIONS = {
    "strict": "只采信经营范围中写明具体产品或业务活动的证据，排除登记模板表述与目录式罗列。",
    "loose": "在严格口径之上，同时采信登记模板表述（如「无人机软硬件的技术开发、应用」）与目录式罗列中的低空条目。",
}


def _count_by(values: Iterable[str]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for value in values:
        counts[value] = counts.get(value, 0) + 1
    return counts


def _labels(record: EnterpriseRecord, caliber: str) -> frozenset[str]:
    return record.strict_minors if caliber == "strict" else record.loose_minors


def _majors(record: EnterpriseRecord, caliber: str) -> frozenset[str]:
    return record.strict_majors if caliber == "strict" else record.loose_majors


def _chains(record: EnterpriseRecord, caliber: str) -> frozenset[str]:
    return record.strict_chains if caliber == "strict" else record.loose_chains


def _chain_main(record: EnterpriseRecord, caliber: str) -> str:
    return record.strict_main_chain if caliber == "strict" else record.loose_chain


def _labeled(record: EnterpriseRecord, caliber: str) -> bool:
    return bool(_labels(record, caliber))


def _core_group(record: EnterpriseRecord, caliber: str, core_codes: set[str], non_core_codes: set[str]) -> str:
    labels = _labels(record, caliber)
    has_core = bool(labels & core_codes)
    has_non_core = bool(labels & non_core_codes)
    if has_core and has_non_core:
        return "both"
    if has_core:
        return "core"
    if has_non_core:
        return "nonCore"
    return "pending"


def _confidence(record: EnterpriseRecord, caliber: str) -> str:
    if caliber == "strict":
        return record.strict_evidence if record.strict_evidence else "待判定"
    if not record.loose_labeled:
        return "待判定"
    return record.strict_evidence if record.strict_evidence else "低"


def summarize(records: list[EnterpriseRecord], taxonomy: dict[str, Any], caliber: str) -> dict[str, Any]:
    """Full-sample summary for one caliber."""
    core_codes = set(taxonomy["coreCodes"])
    non_core_codes = set(taxonomy["nonCoreCodes"])
    minor_meta = taxonomy["minors"]
    labeled_records = [record for record in records if _labeled(record, caliber)]
    labeled = len(labeled_records)
    major_counts = _count_by(code for record in labeled_records for code in _majors(record, caliber))
    middle_counts = _count_by(
        minor_meta[code]["middleCode"] for record in labeled_records for code in _labels(record, caliber) if code in minor_meta
    )
    minor_counts = _count_by(code for record in labeled_records for code in _labels(record, caliber))
    core = sum(1 for record in labeled_records if _core_group(record, caliber, core_codes, non_core_codes) in {"core", "both"})
    non_core = sum(1 for record in labeled_records if _core_group(record, caliber, core_codes, non_core_codes) in {"nonCore", "both"})
    both = sum(1 for record in labeled_records if _core_group(record, caliber, core_codes, non_core_codes) == "both")
    chain_main = {chain: sum(1 for record in labeled_records if _chain_main(record, caliber) == chain) for chain in CHAIN_VALUES}
    chain_presence = {
        chain: sum(1 for record in labeled_records if chain in _chains(record, caliber)) for chain in CHAIN_VALUES
    }
    segment_counts = (
        _count_by(record.strict_segment for record in labeled_records if record.strict_segment)
        if caliber == "strict" else {}
    )
    confidence = _count_by(_confidence(record, caliber) for record in records)
    links = sum(len(_labels(record, caliber)) for record in labeled_records)
    return {
        "labeled": labeled,
        "pending": len(records) - labeled,
        "coverage": labeled / len(records) if records else 0,
        "links": links,
        "linkedMinors": sum(1 for value in minor_counts.values() if value > 0),
        "averageLabelsPerLabeled": round(links / labeled, 2) if labeled else None,
        "major": major_counts,
        "middle": middle_counts,
        "minor": minor_counts,
        "core": core,
        "nonCore": non_core,
        "both": both,
        "chainMain": chain_main,
        "chainPresence": chain_presence,
        "segments": segment_counts,
        "confidence": {label: confidence.get(label, 0) for label in ("高", "中", "低", "待判定")},
        "sales": sum(1 for record in records if record.sales),
        "lateral": sum(1 for record in labeled_records if record.strict_lateral),
    }


def _annual_series(records: list[EnterpriseRecord], years: list[int], taxonomy: dict[str, Any], caliber: str) -> dict[str, Any]:
    core_codes = set(taxonomy["coreCodes"])
    non_core_codes = set(taxonomy["nonCoreCodes"])
    by_year: dict[int, list[EnterpriseRecord]] = {year: [] for year in years}
    for record in records:
        if record.year in by_year:
            by_year[record.year].append(record)
    annual_major = {
        major["code"]: [
            {"year": year, "count": sum(1 for record in by_year[year] if _labeled(record, caliber) and major["code"] in _majors(record, caliber))}
            for year in years
        ]
        for major in taxonomy["majors"]
    }
    annual_labeled = [
        {
            "year": year,
            "labeled": sum(1 for record in by_year[year] if _labeled(record, caliber)),
            "total": len(by_year[year]),
        }
        for year in years
    ]
    annual_core: dict[str, list[dict[str, int]]] = {"core": [], "nonCore": [], "both": []}
    for year in years:
        groups = _count_by(_core_group(record, caliber, core_codes, non_core_codes) for record in by_year[year])
        annual_core["core"].append({"year": year, "count": groups.get("core", 0) + groups.get("both", 0)})
        annual_core["nonCore"].append({"year": year, "count": groups.get("nonCore", 0) + groups.get("both", 0)})
        annual_core["both"].append({"year": year, "count": groups.get("both", 0)})
    annual_chain = {
        chain: [
            {"year": year, "count": sum(1 for record in by_year[year] if _labeled(record, caliber) and chain in _chains(record, caliber))}
            for year in years
        ]
        for chain in CHAIN_VALUES
    }
    return {"annualMajor": annual_major, "annualLabeled": annual_labeled, "annualCore": annual_core, "annualChain": annual_chain, "byYear": by_year}


def build_payload(
    records: list[EnterpriseRecord],
    taxonomy: dict[str, Any],
    taxonomy_payload: dict[str, Any],
    years: list[int],
    cities: list[str],
    reclass_meta: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    """Return (industry payload, chain payload, caliber headline block)."""
    strict = summarize(records, taxonomy, "strict")
    loose = summarize(records, taxonomy, "loose")
    strict_series = _annual_series(records, years, taxonomy, "strict")
    loose_series = _annual_series(records, years, taxonomy, "loose")

    major_entries = []
    for major in taxonomy_payload["major"]:
        count = strict["major"].get(major["code"], 0)
        loose_count = loose["major"].get(major["code"], 0)
        major_entries.append({
            **major,
            "enterpriseCount": count,
            "enterpriseCategoryPairs": count,
            "shareOfLabeled": count / strict["labeled"] if strict["labeled"] else 0,
            "looseEnterpriseCount": loose_count,
            "looseShareOfLabeled": loose_count / loose["labeled"] if loose["labeled"] else 0,
        })
    middle_entries = [
        {**middle, "enterpriseCount": strict["middle"].get(middle["code"], 0), "looseEnterpriseCount": loose["middle"].get(middle["code"], 0)}
        for middle in taxonomy_payload["middle"]
    ]
    minor_entries = [
        {
            **minor,
            "enterpriseCount": strict["minor"].get(minor["code"], 0),
            "shareOfLabeled": strict["minor"].get(minor["code"], 0) / strict["labeled"] if strict["labeled"] else 0,
            "looseEnterpriseCount": loose["minor"].get(minor["code"], 0),
        }
        for minor in taxonomy_payload["minor"]
    ]

    city_year_labeled: dict[str, list[dict[str, int]]] = {}
    city_major: dict[str, dict[str, int]] = {}
    city_chain: dict[str, dict[str, int]] = {}
    city_segments: dict[str, dict[str, int]] = {}
    city_caliber: dict[str, dict[str, Any]] = {}
    for city in cities:
        city_records = [record for record in records if record.city == city]
        city_year_labeled[city] = [
            {
                "year": year,
                "labeled": sum(1 for record in city_records if record.year == year and _labeled(record, "strict")),
                "total": sum(1 for record in city_records if record.year == year),
            }
            for year in years
        ]
        city_major[city] = {
            major["code"]: sum(1 for record in city_records if _labeled(record, "strict") and major["code"] in _majors(record, "strict"))
            for major in taxonomy_payload["major"]
        }
        city_chain[city] = {
            chain: sum(1 for record in city_records if _labeled(record, "strict") and chain in _chains(record, "strict"))
            for chain in CHAIN_VALUES
        }
        city_segments[city] = _count_by(record.strict_segment for record in city_records if record.strict_segment)
        city_caliber[city] = {
            "sample": len(city_records),
            "strictLabeled": sum(1 for record in city_records if _labeled(record, "strict")),
            "looseLabeled": sum(1 for record in city_records if _labeled(record, "loose")),
            "strictCore": sum(
                1 for record in city_records
                if _core_group(record, "strict", set(taxonomy["coreCodes"]), set(taxonomy["nonCoreCodes"])) in {"core", "both"}
            ),
        }

    industry_payload = {
        "taxonomy": taxonomy_payload,
        "taxonomyAssignmentsAvailable": True,
        "taxonomyStatus": {"status": "available", "reason": None, "taxonomySource": taxonomy_payload.get("source")},
        "caliber": "strict",
        "major": major_entries,
        "middle": middle_entries,
        "minor": minor_entries,
        "core": {
            "enterpriseCount": strict["core"],
            "coverage": strict["core"] / len(records) if records else 0,
            "shareOfLabeled": strict["core"] / strict["labeled"] if strict["labeled"] else 0,
            "looseEnterpriseCount": loose["core"],
        },
        "nonCore": {
            "enterpriseCount": strict["nonCore"],
            "coverage": strict["nonCore"] / len(records) if records else 0,
            "shareOfLabeled": strict["nonCore"] / strict["labeled"] if strict["labeled"] else 0,
            "looseEnterpriseCount": loose["nonCore"],
        },
        "overlap": {"both": strict["both"], "looseBoth": loose["both"]},
        "segments": [
            {"key": name, "name": name, "enterpriseCount": strict["segments"].get(name, 0), "looseEnterpriseCount": loose["segments"].get(name, 0)}
            for name in SEGMENT_KEYS
        ],
        "annualMajor": strict_series["annualMajor"],
        "cityMajor": city_major,
        "annualLabeled": strict_series["annualLabeled"],
        "annualCore": strict_series["annualCore"],
        "annualChain": strict_series["annualChain"],
        "cityYearLabeled": city_year_labeled,
        "calibers": {
            "strict": {
                "label": CALIBER_LABELS["strict"],
                "definition": CALIBER_DEFINITIONS["strict"],
                "labeled": strict["labeled"],
                "labeledCorpus": reclass_meta["labeledStrict"],
                "coverage": strict["coverage"],
                "core": strict["core"],
                "nonCore": strict["nonCore"],
                "both": strict["both"],
                "chainMain": strict["chainMain"],
                "chainPresence": strict["chainPresence"],
                "major": strict["major"],
                "averageLabelsPerLabeled": strict["averageLabelsPerLabeled"],
                "linkedMinors": strict["linkedMinors"],
                "confidence": strict["confidence"],
                "sales": strict["sales"],
                "lateral": strict["lateral"],
            },
            "loose": {
                "label": CALIBER_LABELS["loose"],
                "definition": CALIBER_DEFINITIONS["loose"],
                "labeled": loose["labeled"],
                "labeledCorpus": reclass_meta["labeledLoose"],
                "coverage": loose["coverage"],
                "core": loose["core"],
                "nonCore": loose["nonCore"],
                "both": loose["both"],
                "chainMain": loose["chainMain"],
                "chainPresence": loose["chainPresence"],
                "major": loose["major"],
                "averageLabelsPerLabeled": loose["averageLabelsPerLabeled"],
                "linkedMinors": loose["linkedMinors"],
                "confidence": loose["confidence"],
                "sales": loose["sales"],
                "lateral": loose["lateral"],
            },
        },
        "cityCaliber": city_caliber,
        "citySegments": city_segments,
        "classification": {
            "available": True,
            "source": " / ".join(reclass_meta["sources"]),
            "sourceFolder": reclass_meta["folder"],
            "standard": taxonomy_payload.get("source"),
            "standardReference": "国家发展改革委《低空经济及其核心产业统计分类（试行）》（发改低空〔2025〕1676号）",
            "ruleBasis": "仅使用原始经营范围中可识别的具体产品或业务活动作为证据；企业名称、第三方关键词字段与工商行业分类不作为分类依据。",
            "confidenceMeaning": "证据等级反映经营范围文本到国家小类的匹配强度，不代表经营规模、产品低空用途或运营状态已经核实。",
            "labelCoverage": {
                "labeledEnterprises": strict["labeled"],
                "pendingEnterprises": strict["pending"],
                "coverage": strict["coverage"],
                "links": strict["links"],
                "linkedMinors": strict["linkedMinors"],
                "catalogMinors": len(taxonomy_payload["minor"]),
                "averageLabelsPerLabeled": strict["averageLabelsPerLabeled"],
                "confidence": strict["confidence"],
                "looseLabeledEnterprises": loose["labeled"],
                "looseCoverage": loose["coverage"],
            },
            "countingNote": "同一企业可命中多个小类、多个大类、核心与非核心、多个产业链环节，各类别企业数会重叠；未命中任何小类的企业计入待判定，不默认归入非核心产业。",
            "coreLooseDrift": reclass_meta.get("coreLooseDrift", 0),
        },
        "note": "严格口径只描述有具体业务证据的企业；宽松口径把登记模板表述计入，两个口径不能混用。国民经济行业分类是另一套体系。",
    }

    chain_payload = {
        "mappingAvailable": True,
        "associationDataAvailable": True,
        "caliber": "strict",
        "segments": [
            {
                "name": chain,
                "minorCount": taxonomy_payload["validation"]["chainMinorCounts"].get(chain, 0),
                "enterpriseCount": strict["chainPresence"][chain],
                "mainEnterpriseCount": strict["chainMain"][chain],
                "shareOfLabeled": strict["chainPresence"][chain] / strict["labeled"] if strict["labeled"] else 0,
                "looseEnterpriseCount": loose["chainPresence"][chain],
                "looseMainEnterpriseCount": loose["chainMain"][chain],
            }
            for chain in CHAIN_VALUES
        ],
        "byCity": city_chain,
        "annual": strict_series["annualChain"],
        "byCityLoose": None,
        "note": "产业链企业数按企业去重：同一企业跨环节时在各段分别计入，三段之和大于有标签企业数。严格口径与宽松口径不可混用。",
    }
    caliber_headline = {
        "strict": {key: strict[key] for key in ("labeled", "pending", "coverage", "core", "nonCore", "both", "chainMain", "chainPresence")},
        "loose": {key: loose[key] for key in ("labeled", "pending", "coverage", "core", "nonCore", "both", "chainMain", "chainPresence")},
    }
    return industry_payload, chain_payload, caliber_headline
