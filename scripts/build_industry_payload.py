#!/usr/bin/env python3
"""Aggregate the V3 re-classification records into the published industry payload.

The Industry page itself is driven by the pre-aggregated cube
(``build_industry_cube.py``). This module produces the smaller, full-sample
aggregates that the rest of the site reads (home KPIs, evolution page, city
pages) plus the exact-match comparison block, so that every page quotes the
same numbers.

Two calibers are computed from the same records:

* **broad (宽口径)** — the site default: every in-scope enterprise is classified
  against the official 65-minor catalog (including product-affiliation,
  registration-template wording and industry/name fallbacks).
* **exact (官方精确对应)** — the broad subset whose official-catalog match is
  confirmed (``宽口径_官方精确对应 = 是``).

Counting follows one rule everywhere: an enterprise is counted once per group
(major / middle / chain segment), and core/non-core are mutually exclusive
labels read from the V3 ``宽口径_核心属性`` field.
"""
from __future__ import annotations

from typing import Any, Iterable

from industry_reclass import CHAIN_VALUES, EnterpriseRecord

CALIBER_LABELS = {"broad": "宽口径", "exact": "官方精确对应"}
CALIBER_DEFINITIONS = {
    "broad": "全样本描述性分类：按官方 65 小类为每家企业归类（含产品归属、登记模板表述与行业/名称兜底）。",
    "exact": "宽口径中「官方精确对应=是」的子集：业务表述与官方 65 小类直接对应。",
}


def _count_by(values: Iterable[str]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for value in values:
        counts[value] = counts.get(value, 0) + 1
    return counts


def _labels(record: EnterpriseRecord, caliber: str) -> frozenset[str]:
    return record.broad_minors if caliber == "broad" else record.exact_minors


def _majors(record: EnterpriseRecord, caliber: str) -> frozenset[str]:
    return record.broad_majors if caliber == "broad" else record.exact_majors


def _chains(record: EnterpriseRecord, caliber: str) -> frozenset[str]:
    return record.broad_chains if caliber == "broad" else record.exact_chains


def _chain_main(record: EnterpriseRecord, caliber: str) -> str:
    return record.broad_chain if caliber == "broad" else record.exact_chain


def _labeled(record: EnterpriseRecord, caliber: str) -> bool:
    return record.broad_labeled if caliber == "broad" else record.exact_labeled


def _core_label(record: EnterpriseRecord, caliber: str) -> str:
    return record.broad_core if caliber == "broad" else record.exact_core


def summarize(records: list[EnterpriseRecord], taxonomy: dict[str, Any], caliber: str) -> dict[str, Any]:
    """Full-sample summary for one caliber."""
    minor_meta = taxonomy["minors"]
    labeled_records = [record for record in records if _labeled(record, caliber)]
    labeled = len(labeled_records)
    major_counts = _count_by(code for record in labeled_records for code in _majors(record, caliber))
    middle_counts = _count_by(
        minor_meta[code]["middleCode"] for record in labeled_records for code in _labels(record, caliber) if code in minor_meta
    )
    minor_counts = _count_by(code for record in labeled_records for code in _labels(record, caliber))
    core = sum(1 for record in labeled_records if _core_label(record, caliber) == "核心产业")
    non_core = sum(1 for record in labeled_records if _core_label(record, caliber) == "非核心产业")
    chain_main = {chain: sum(1 for record in labeled_records if _chain_main(record, caliber) == chain) for chain in CHAIN_VALUES}
    chain_presence = {
        chain: sum(1 for record in labeled_records if chain in _chains(record, caliber)) for chain in CHAIN_VALUES
    }
    links = sum(len(_labels(record, caliber)) for record in labeled_records)
    exact = sum(1 for record in labeled_records if record.broad_exact)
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
        "both": 0,
        "chainMain": chain_main,
        "chainPresence": chain_presence,
        "segments": {},
        "confidence": {"高": 0, "中": 0, "低": 0, "待判定": 0},
        "sales": 0,
        "lateral": sum(1 for record in labeled_records if record.broad_lateral),
        "exact": exact,
    }


def _annual_series(records: list[EnterpriseRecord], years: list[int], taxonomy: dict[str, Any], caliber: str) -> dict[str, Any]:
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
        core = sum(1 for record in by_year[year] if _labeled(record, caliber) and _core_label(record, caliber) == "核心产业")
        non_core = sum(1 for record in by_year[year] if _labeled(record, caliber) and _core_label(record, caliber) == "非核心产业")
        annual_core["core"].append({"year": year, "count": core})
        annual_core["nonCore"].append({"year": year, "count": non_core})
        annual_core["both"].append({"year": year, "count": 0})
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
    broad = summarize(records, taxonomy, "broad")
    exact = summarize(records, taxonomy, "exact")
    broad_series = _annual_series(records, years, taxonomy, "broad")
    exact_series = _annual_series(records, years, taxonomy, "exact")

    major_entries = []
    for major in taxonomy_payload["major"]:
        count = broad["major"].get(major["code"], 0)
        exact_count = exact["major"].get(major["code"], 0)
        major_entries.append({
            **major,
            "enterpriseCount": count,
            "enterpriseCategoryPairs": count,
            "shareOfLabeled": count / broad["labeled"] if broad["labeled"] else 0,
            "looseEnterpriseCount": exact_count,
            "looseShareOfLabeled": exact_count / exact["labeled"] if exact["labeled"] else 0,
        })
    middle_entries = [
        {**middle, "enterpriseCount": broad["middle"].get(middle["code"], 0), "looseEnterpriseCount": exact["middle"].get(middle["code"], 0)}
        for middle in taxonomy_payload["middle"]
    ]
    minor_entries = [
        {
            **minor,
            "enterpriseCount": broad["minor"].get(minor["code"], 0),
            "shareOfLabeled": broad["minor"].get(minor["code"], 0) / broad["labeled"] if broad["labeled"] else 0,
            "looseEnterpriseCount": exact["minor"].get(minor["code"], 0),
        }
        for minor in taxonomy_payload["minor"]
    ]

    city_year_labeled: dict[str, list[dict[str, int]]] = {}
    city_major: dict[str, dict[str, int]] = {}
    city_chain: dict[str, dict[str, int]] = {}
    city_caliber: dict[str, dict[str, Any]] = {}
    for city in cities:
        city_records = [record for record in records if record.city == city]
        city_year_labeled[city] = [
            {
                "year": year,
                "labeled": sum(1 for record in city_records if record.year == year and _labeled(record, "broad")),
                "total": sum(1 for record in city_records if record.year == year),
            }
            for year in years
        ]
        city_major[city] = {
            major["code"]: sum(1 for record in city_records if _labeled(record, "broad") and major["code"] in _majors(record, "broad"))
            for major in taxonomy_payload["major"]
        }
        city_chain[city] = {
            chain: sum(1 for record in city_records if _labeled(record, "broad") and chain in _chains(record, "broad"))
            for chain in CHAIN_VALUES
        }
        city_caliber[city] = {
            "sample": len(city_records),
            "broadLabeled": sum(1 for record in city_records if _labeled(record, "broad")),
            "exactLabeled": sum(1 for record in city_records if _labeled(record, "exact")),
            "broadCore": sum(1 for record in city_records if _labeled(record, "broad") and _core_label(record, "broad") == "核心产业"),
        }

    industry_payload = {
        "taxonomy": taxonomy_payload,
        "taxonomyAssignmentsAvailable": True,
        "taxonomyStatus": {"status": "available", "reason": None, "taxonomySource": taxonomy_payload.get("source")},
        "caliber": "broad",
        "major": major_entries,
        "middle": middle_entries,
        "minor": minor_entries,
        "core": {
            "enterpriseCount": broad["core"],
            "coverage": broad["core"] / len(records) if records else 0,
            "shareOfLabeled": broad["core"] / broad["labeled"] if broad["labeled"] else 0,
            "looseEnterpriseCount": exact["core"],
        },
        "nonCore": {
            "enterpriseCount": broad["nonCore"],
            "coverage": broad["nonCore"] / len(records) if records else 0,
            "shareOfLabeled": broad["nonCore"] / broad["labeled"] if broad["labeled"] else 0,
            "looseEnterpriseCount": exact["nonCore"],
        },
        "overlap": {"both": 0, "looseBoth": 0},
        "segments": [],
        "annualMajor": broad_series["annualMajor"],
        "cityMajor": city_major,
        "annualLabeled": broad_series["annualLabeled"],
        "annualCore": broad_series["annualCore"],
        "annualChain": broad_series["annualChain"],
        "cityYearLabeled": city_year_labeled,
        "calibers": {
            "broad": {
                "label": CALIBER_LABELS["broad"],
                "definition": CALIBER_DEFINITIONS["broad"],
                "labeled": broad["labeled"],
                "labeledCorpus": reclass_meta["labeledBroad"],
                "coverage": broad["coverage"],
                "core": broad["core"],
                "nonCore": broad["nonCore"],
                "both": broad["both"],
                "chainMain": broad["chainMain"],
                "chainPresence": broad["chainPresence"],
                "major": broad["major"],
                "averageLabelsPerLabeled": broad["averageLabelsPerLabeled"],
                "linkedMinors": broad["linkedMinors"],
                "confidence": broad["confidence"],
                "sales": broad["sales"],
                "lateral": broad["lateral"],
                "exact": broad["exact"],
            },
            "exact": {
                "label": CALIBER_LABELS["exact"],
                "definition": CALIBER_DEFINITIONS["exact"],
                "labeled": exact["labeled"],
                "labeledCorpus": reclass_meta["labeledExact"],
                "coverage": exact["coverage"],
                "core": exact["core"],
                "nonCore": exact["nonCore"],
                "both": exact["both"],
                "chainMain": exact["chainMain"],
                "chainPresence": exact["chainPresence"],
                "major": exact["major"],
                "averageLabelsPerLabeled": exact["averageLabelsPerLabeled"],
                "linkedMinors": exact["linkedMinors"],
                "confidence": exact["confidence"],
                "sales": exact["sales"],
                "lateral": exact["lateral"],
                "exact": exact["exact"],
            },
        },
        "cityCaliber": city_caliber,
        "citySegments": {},
        "classification": {
            "available": True,
            "source": " / ".join(reclass_meta["sources"]),
            "sourceFolder": reclass_meta["folder"],
            "standard": taxonomy_payload.get("source"),
            "standardReference": "国家发展改革委《低空经济及其核心产业统计分类（试行）》（发改低空〔2025〕1676号）",
            "ruleBasis": "宽口径按官方 65 小类对全样本做描述性归类，含产品归属、登记模板表述与行业/名称兜底；官方精确对应是其高可信子集。",
            "confidenceMeaning": "宽口径归类为描述性，官方精确对应率 44.9%；销售经销类企业按产品归属归类并显式标记，不代表实际制造活动。",
            "labelCoverage": {
                "labeledEnterprises": broad["labeled"],
                "pendingEnterprises": broad["pending"],
                "coverage": broad["coverage"],
                "links": broad["links"],
                "linkedMinors": broad["linkedMinors"],
                "catalogMinors": len(taxonomy_payload["minor"]),
                "averageLabelsPerLabeled": broad["averageLabelsPerLabeled"],
                "confidence": broad["confidence"],
                "looseLabeledEnterprises": exact["labeled"],
                "looseCoverage": exact["coverage"],
            },
            "coreLooseDrift": 0,
        },
        "note": "宽口径为全样本描述性分类，官方精确对应为其高可信子集（44.9%）。两个口径分母不同，不可混用。国民经济行业分类是另一套体系。",
    }

    chain_payload = {
        "mappingAvailable": True,
        "associationDataAvailable": True,
        "caliber": "broad",
        "segments": [
            {
                "name": chain,
                "key": chain,
                "minorCount": taxonomy_payload["validation"]["chainMinorCounts"].get(chain, 0),
                "enterpriseCount": broad["chainMain"][chain],
                "mainEnterpriseCount": broad["chainMain"][chain],
                "presenceEnterpriseCount": broad["chainPresence"][chain],
                "shareOfLabeled": broad["chainMain"][chain] / broad["labeled"] if broad["labeled"] else 0,
                "looseEnterpriseCount": exact["chainMain"][chain],
                "loosePresenceEnterpriseCount": exact["chainPresence"][chain],
            }
            for chain in CHAIN_VALUES
        ],
        "byCity": city_chain,
        "annual": broad_series["annualChain"],
        "byCityLoose": None,
        "note": "产业链企业数按主营链位（宽口径_产业链位置）唯一归属：上游/中游/下游/横向支撑四段互斥，合计等于已分类企业数（15,358）；涉及链位（多标签）另见 presenceEnterpriseCount。宽口径与官方精确对应不可混用。",
    }
    caliber_headline = {
        "broad": {key: broad[key] for key in ("labeled", "pending", "coverage", "core", "nonCore", "both", "chainMain", "chainPresence")},
        "exact": {key: exact[key] for key in ("labeled", "pending", "coverage", "core", "nonCore", "both", "chainMain", "chainPresence")},
    }
    return industry_payload, chain_payload, caliber_headline
