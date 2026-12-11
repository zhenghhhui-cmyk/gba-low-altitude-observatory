#!/usr/bin/env python3
"""Build aggregate-only observatory data from the local enterprise source.

No source workbook, identifier, address, contact or business-scope field is
written to the public data directory. A reduced enterprise list is produced in
.local-data for Vite development preview only.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_DATA = ROOT / "public" / "data"
LOCAL_DATA = ROOT / ".local-data"
REPORTS = ROOT / "reports"
YEARS = list(range(2000, 2026))
CITIES = ["广州市", "深圳市", "珠海市", "佛山市", "东莞市", "中山市", "惠州市", "江门市", "肇庆市"]
CITY_SHORT = {city: city[:-1] for city in CITIES}
CITY_ALIASES = {alias: city for city in CITIES for alias in (city, city[:-1])}
MAJOR_COLORS = {"01": "#2F80ED", "02": "#12A889", "03": "#8B70D6", "04": "#E7973D"}
CAPITAL_BANDS = [
    ("0–10万元", 10),
    ("10–50万元", 50),
    ("50–100万元", 100),
    ("100–200万元", 200),
    ("200–500万元", 500),
    ("500–1,000万元", 1000),
    ("1,000–5,000万元", 5000),
    ("5,000万元–1亿元", 10000),
    ("1亿元以上", math.inf),
]
CAPITAL_TIER_NAMES = [label for label, _ in CAPITAL_BANDS] + ["缺失/无法解析"]

FIELD_ALIASES = {
    "code": ["统一信用代码", "统一社会信用代码", "企业统一社会信用代码"],
    "name": ["公司名称", "企业名称", "名称"],
    "city": ["所属城市", "城市"],
    "county": ["县区", "所属区县", "区县"],
    "year": ["注册年份", "成立年份", "成立日期", "注册时间"],
    "status": ["企业状态", "登记状态", "当前状态"],
    "capital": ["注册资本", "认缴注册资本"],
    "industry_1": ["一级行业", "国民经济行业一级", "国民经济行业分类一级"],
    "industry_2": ["二级行业", "国民经济行业二级", "国民经济行业分类二级"],
    "industry_3": ["三级行业", "国民经济行业三级", "国民经济行业分类三级"],
}


class BuildError(RuntimeError):
    pass


def clean_text(value: Any) -> str:
    if value is None or (isinstance(value, float) and math.isnan(value)):
        return ""
    if isinstance(value, (pd.Timestamp, datetime, date)):
        return value.isoformat()
    text = str(value).strip()
    return "" if text.lower() in {"nan", "nat", "none", "null"} else text


def parse_year(value: Any) -> int | None:
    text = clean_text(value)
    if not text:
        return None
    match = re.search(r"(?<!\d)((?:19|20)\d{2})(?!\d)", text)
    if match:
        return int(match.group(1))
    return None


def normalize_city(value: Any) -> str | None:
    text = clean_text(value).replace(" ", "")
    return CITY_ALIASES.get(text)


def normalize_status(value: Any) -> str:
    text = clean_text(value)
    if not text:
        return "待核实"
    for needle, label in [
        ("存续", "存续"),
        ("在业", "在业"),
        ("开业", "开业"),
        ("正常", "正常"),
        ("注销", "注销"),
        ("吊销", "吊销"),
        ("撤销", "撤销"),
        ("迁出", "迁出"),
        ("清算", "清算/停业"),
        ("停业", "清算/停业"),
    ]:
        if needle in text:
            return label
    return "其他/待核实"


def parse_capital_to_10k_yuan(value: Any) -> float | None:
    """Parse explicit RMB amount units into 10,000 yuan; never infer a unit."""
    text = clean_text(value).replace(",", "").replace("，", "").replace(" ", "")
    if not text or any(token in text.upper() for token in ("USD", "HKD", "EUR", "美元", "港元", "欧元")):
        return None
    match = re.search(r"[-+]?(?:\d+\.?\d*|\.\d+)", text)
    if not match:
        return None
    amount = float(match.group(0))
    if not math.isfinite(amount) or amount < 0:
        return None
    if "亿元" in text or re.search(r"亿(?!美元|港元|欧元)", text):
        return amount * 10000
    if "万元" in text or re.search(r"万(?!美元|港元|欧元)", text):
        return amount
    if "元" in text or "人民币" in text or "CNY" in text.upper() or "RMB" in text.upper():
        return amount / 10000
    return None


def capital_tier(amount_10k: float | None) -> str:
    if amount_10k is None:
        return "缺失/无法解析"
    for label, upper in CAPITAL_BANDS:
        if amount_10k <= upper:
            return label
    return "缺失/无法解析"


def find_column(columns: list[str], key: str, required: bool = True) -> str | None:
    normalized = {str(column).strip(): str(column) for column in columns}
    for alias in FIELD_ALIASES[key]:
        if alias in normalized:
            return normalized[alias]
    if required:
        raise BuildError(f"Required field for {key!r} not found. Available headers: {columns}")
    return None


def read_chain_mapping(path: Path) -> dict[str, dict[str, Any]]:
    """Read the 65-minor industry-chain positions from a mapping workbook."""
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        selected = None
        for worksheet in workbook.worksheets:
            first = next(worksheet.iter_rows(min_row=1, max_row=1, values_only=True), ())
            headers = {clean_text(value) for value in first if value is not None}
            if "小类代码" in headers and ({"产业链位置", "产业链环节"} & headers):
                selected = worksheet
                break
        if selected is None:
            raise BuildError("Chain mapping workbook has no sheet with 小类代码 and 产业链位置 columns.")
        headers = [clean_text(value) for value in next(selected.iter_rows(min_row=1, max_row=1, values_only=True))]
        code_col = headers.index("小类代码")
        chain_col = headers.index("产业链位置") if "产业链位置" in headers else headers.index("产业链环节")
        lateral_col = headers.index("横向支撑属性") if "横向支撑属性" in headers else None
        lateral_type_col = headers.index("横向支撑类型") if "横向支撑类型" in headers else None
        mapping: dict[str, dict[str, Any]] = {}
        for row in selected.iter_rows(min_row=2, values_only=True):
            code = clean_text(row[code_col])
            if not code:
                continue
            mapping[code] = {
                "chain": clean_text(row[chain_col]),
                "lateralSupport": clean_text(row[lateral_col]) == "是" if lateral_col is not None else False,
                "lateralType": clean_text(row[lateral_type_col]) if lateral_type_col is not None else "",
            }
        if not mapping:
            raise BuildError("Chain mapping workbook contains no minor-category rows.")
        return mapping
    finally:
        workbook.close()


def load_taxonomy(path: Path | None, chain_path: Path | None = None) -> dict[str, Any]:
    if not path or not path.exists():
        return {"available": False, "source": None, "major": [], "middle": [], "minor": [], "validation": {}}
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        selected = None
        required_headers = {"小类代码", "小类名称", "中类代码", "中类名称", "大类代码", "大类名称"}
        for worksheet in workbook.worksheets:
            first = next(worksheet.iter_rows(min_row=1, max_row=1, values_only=True), ())
            headers = {clean_text(value) for value in first if value is not None}
            if required_headers.issubset(headers):
                selected = worksheet
                break
        if selected is None:
            raise BuildError("Taxonomy workbook has no sheet with the expected 65-minor-category columns.")
        headers = [clean_text(value) for value in next(selected.iter_rows(min_row=1, max_row=1, values_only=True))]
        index = {name: headers.index(name) for name in required_headers}
        core_col = next((headers.index(name) for name in ("核心产业小类", "核心产业", "国家文件核心标记") if name in headers), None)
        chain_col = next((headers.index(name) for name in ("产业链环节", "产业链位置") if name in headers), None)
        chain_mapping = read_chain_mapping(chain_path) if chain_path and chain_path.exists() else {}
        minor_rows = []
        for row in selected.iter_rows(min_row=2, values_only=True):
            code = clean_text(row[index["小类代码"]])
            if not code:
                continue
            major_code = clean_text(row[index["大类代码"]])
            core_text = clean_text(row[core_col]) if core_col is not None else ""
            chain_text = clean_text(row[chain_col]) if chain_col is not None else ""
            lateral = chain_mapping.get(code, {})
            minor_rows.append({
                "code": code,
                "name": clean_text(row[index["小类名称"]]),
                "middleCode": clean_text(row[index["中类代码"]]),
                "middleName": clean_text(row[index["中类名称"]]),
                "majorCode": major_code,
                "majorName": clean_text(row[index["大类名称"]]),
                "isCore": core_text in {"是", "★"} or "★" in core_text,
                "chain": chain_text or lateral.get("chain", ""),
                "lateralSupport": bool(lateral.get("lateralSupport", False)),
                "lateralType": lateral.get("lateralType", ""),
            })
        major_by_code: dict[str, dict[str, Any]] = {}
        middle_by_code: dict[str, dict[str, Any]] = {}
        for item in minor_rows:
            major_by_code[item["majorCode"]] = {
                "code": item["majorCode"], "name": item["majorName"],
                "color": MAJOR_COLORS.get(item["majorCode"], "#6986A6"),
            }
            middle_by_code[item["middleCode"]] = {
                "code": item["middleCode"], "name": item["middleName"],
                "majorCode": item["majorCode"],
            }
        chain_counts = Counter(item["chain"] for item in minor_rows if item["chain"])
        core_count = sum(1 for item in minor_rows if item["isCore"])
        lateral_count = sum(1 for item in minor_rows if item["lateralSupport"])
        validation = {
            "majorCount": len(major_by_code),
            "middleCount": len(middle_by_code),
            "minorCount": len(minor_rows),
            "coreMinorCount": core_count,
            "chainMinorCounts": dict(chain_counts),
            "lateralMinorCount": lateral_count,
            "matchesExpected": (
                len(major_by_code) == 4 and len(middle_by_code) == 23 and len(minor_rows) == 65
                and core_count == 36
                and chain_counts.get("上游") == 20
                and chain_counts.get("中游") == 20
                and chain_counts.get("下游") == 25
            ),
        }
        return {
            "available": True,
            "source": path.name,
            "chainSource": chain_path.name if chain_path and chain_mapping else None,
            "sourceType": "国家发展改革委《低空经济及其核心产业统计分类（试行）》（发改低空〔2025〕1676号）标准分类表；产业链位置为研究分析映射",
            "major": sorted(major_by_code.values(), key=lambda item: item["code"]),
            "middle": sorted(middle_by_code.values(), key=lambda item: item["code"]),
            "minor": sorted(minor_rows, key=lambda item: item["code"]),
            "validation": validation,
        }
    finally:
        workbook.close()


def load_associations(path: Path | None, source_codes: set[str], taxonomy: dict[str, Any]) -> tuple[pd.DataFrame | None, dict[str, Any]]:
    if not path:
        return None, {"available": False, "source": None, "rowCount": None, "matchedCompanies": 0}
    if not path.exists():
        raise BuildError(f"Association file not found: {path}")
    if path.suffix.lower() in {".xlsx", ".xls"}:
        assoc = pd.read_excel(path, dtype=str, keep_default_na=False)
    else:
        assoc = pd.read_csv(path, dtype=str, keep_default_na=False, encoding="utf-8-sig")
    code_col = find_column(list(assoc.columns), "code")
    minor_code_col = next((column for column in ("小类代码", "minor_code") if column in assoc.columns), None)
    if not minor_code_col:
        raise BuildError("Association file requires a 小类代码 column.")
    assoc = assoc[[code_col, minor_code_col]].copy()
    assoc.columns = ["code", "minorCode"]
    assoc["code"] = assoc["code"].map(clean_text)
    assoc["minorCode"] = assoc["minorCode"].map(clean_text)
    assoc = assoc[(assoc["code"] != "") & (assoc["minorCode"] != "")].drop_duplicates()
    catalog_codes = {item["code"] for item in taxonomy["minor"]}
    unknown_codes = sorted(set(assoc["minorCode"]) - catalog_codes)
    orphan_count = int((~assoc["code"].isin(source_codes)).sum())
    if unknown_codes:
        raise BuildError(f"Association file contains unmapped minor codes: {unknown_codes[:10]}")
    assoc = assoc[assoc["code"].isin(source_codes)]
    return assoc, {
        "available": True,
        "source": path.name,
        "rowCount": int(len(assoc)),
        "matchedCompanies": int(assoc["code"].nunique()),
        "orphanAssociationRows": orphan_count,
    }


def load_classification(path: Path | None, source_codes: set[str], taxonomy: dict[str, Any]) -> tuple[pd.DataFrame | None, pd.DataFrame | None, dict[str, Any]]:
    """Read the enterprise-level classification master table (one row per enterprise).

    Returns the enterprise-to-minor association pairs, the per-enterprise
    confidence/core attributes, and a reconciliation record. The workbook is
    never published: only the aggregates derived from it leave this function.
    """
    if not path:
        return None, None, {"available": False, "source": None, "rowCount": None, "matchedCompanies": 0}
    if not path.exists():
        raise BuildError(f"Classification workbook not found: {path}")
    needed = ["企业唯一标识", "全部国家小类代码列表", "整体分类置信度", "核心产业属性"]
    header = pd.read_excel(path, nrows=0).columns.tolist()
    missing = [name for name in needed if name not in header]
    if missing:
        raise BuildError(f"Classification workbook is missing required columns: {missing}")
    keep = needed + [name for name in ("国家小类关联数", "主营分类代码") if name in header]
    frame = pd.read_excel(path, dtype=str, keep_default_na=False, usecols=keep)
    frame["code"] = frame["企业唯一标识"].map(clean_text)
    frame = frame[frame["code"] != ""]
    if frame["code"].duplicated().any():
        raise BuildError("Classification workbook has duplicate enterprise identifiers.")
    catalog_codes = {item["code"] for item in taxonomy["minor"]}
    core_codes = {item["code"] for item in taxonomy["minor"] if item["isCore"]}

    pairs: list[dict[str, str]] = []
    per_enterprise: list[dict[str, Any]] = []
    unknown: set[str] = set()
    for row in frame.to_dict(orient="records"):
        raw = clean_text(row.get("全部国家小类代码列表"))
        codes = [code.strip() for code in re.split(r"[;；,，、\s]+", raw) if code.strip()]
        unknown.update(code for code in codes if code not in catalog_codes)
        per_enterprise.append({
            "code": row["code"],
            "minorCount": len(codes),
            "confidence": clean_text(row.get("整体分类置信度")),
            "coreAttr": clean_text(row.get("核心产业属性")),
            "declaredMinorCount": clean_text(row.get("国家小类关联数", "")),
        })
        for code in codes:
            pairs.append({"code": row["code"], "minorCode": code})
    if unknown:
        raise BuildError(f"Classification workbook contains minor codes outside the 65-category catalog: {sorted(unknown)[:10]}")

    assoc = pd.DataFrame(pairs, columns=["code", "minorCode"]).drop_duplicates()
    duplicate_pairs = len(pairs) - len(assoc)
    if duplicate_pairs:
        raise BuildError(f"Classification workbook repeats {duplicate_pairs} enterprise-minor pairs.")

    per = pd.DataFrame(per_enterprise)
    allowed_confidence = {"高", "中", "低", "待判定"}
    bad_confidence = sorted(set(per["confidence"]) - allowed_confidence)
    if bad_confidence:
        raise BuildError(f"Unexpected confidence labels in classification workbook: {bad_confidence}")
    declared = pd.to_numeric(per["declaredMinorCount"].replace("", "0"), errors="coerce")
    if declared.notna().any() and int(declared.fillna(0).sum()) != len(pairs):
        raise BuildError("Classification workbook's 国家小类关联数 does not reconcile with the parsed code lists.")

    labeled_codes = set(assoc["code"])
    core_labeled = set(assoc.loc[assoc["minorCode"].isin(core_codes), "code"])
    computed_attr = per["code"].map(
        lambda code: "核心产业" if code in core_labeled else ("非核心产业" if code in labeled_codes else "待判定"),
    )
    mismatched = int((computed_attr != per["coreAttr"]).sum())
    if mismatched:
        raise BuildError(f"{mismatched} enterprises' 核心产业属性 does not reconcile with their mapped minor categories.")

    orphan_rows = int((~assoc["code"].isin(source_codes)).sum())
    assoc = assoc[assoc["code"].isin(source_codes)]
    per = per[per["code"].isin(source_codes)]
    linked_minors = int(assoc["minorCode"].nunique()) if not assoc.empty else 0
    labeled = int(assoc["code"].nunique()) if not assoc.empty else 0
    return assoc, per, {
        "available": True,
        "source": path.name,
        "rowCount": int(len(assoc)),
        "matchedCompanies": labeled,
        "labeledEnterprises": labeled,
        "pendingEnterprises": int(len(per) - labeled),
        "links": int(len(assoc)),
        "linkedMinors": linked_minors,
        "unlinkedMinors": int(len(catalog_codes) - linked_minors),
        "averageLabelsPerLabeled": round(len(assoc) / labeled, 2) if labeled else None,
        "confidenceCounts": {label: int(per["confidence"].eq(label).sum()) for label in ("高", "中", "低", "待判定")},
        "coreAttributeCounts": {label: int(per["coreAttr"].eq(label).sum()) for label in ("核心产业", "非核心产业", "待判定")},
        "orphanAssociationRows": orphan_rows,
        "reconciles": {"minorCodesInsideCatalog": True, "coreAttributeDerivable": True, "declaredLinkCountMatches": True},
    }


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(path.name + ".tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")
    temp.replace(path)


def as_records(df: pd.DataFrame) -> list[dict[str, Any]]:
    return df.where(pd.notna(df), None).to_dict(orient="records")


def build(source: Path, taxonomy_source: Path | None, chain_source: Path | None, classification_source: Path | None, association_source: Path | None, allow_public_enterprises: bool) -> dict[str, Any]:
    if not source.exists():
        raise BuildError(f"Enterprise source file not found: {source}")
    raw = pd.read_excel(source, dtype=object, keep_default_na=False)
    cols = {key: find_column(list(raw.columns), key, required=(key in {"code", "name", "city", "year"})) for key in FIELD_ALIASES}
    records = pd.DataFrame()
    for key, column in cols.items():
        records[key] = raw[column].map(clean_text) if column else ""
    records["code"] = records["code"].str.strip()
    records["name"] = records["name"].str.strip()
    records["city"] = records["city"].map(normalize_city)
    records["county"] = records["county"].map(clean_text) if cols["county"] else ""
    records["year"] = records["year"].map(parse_year)
    records["status"] = records["status"].map(normalize_status) if cols["status"] else "待核实"
    records["capitalRaw"] = records["capital"].map(clean_text) if cols["capital"] else ""
    records["capital10k"] = records["capital"].map(parse_capital_to_10k_yuan) if cols["capital"] else None
    records["capitalTier"] = records["capital10k"].map(capital_tier) if cols["capital"] else "缺失/无法解析"
    records["industry1"] = records["industry_1"].map(clean_text) if cols["industry_1"] else ""
    records["industry2"] = records["industry_2"].map(clean_text) if cols["industry_2"] else ""
    records["industry3"] = records["industry_3"].map(clean_text) if cols["industry_3"] else ""

    source_rows = int(len(records))
    duplicate_code_rows = int(records["code"].duplicated(keep=False).sum())
    missing_code_rows = int((records["code"] == "").sum())
    missing_name_rows = int((records["name"] == "").sum())
    invalid_city_rows = int(records["city"].isna().sum())
    missing_year_rows = int(records["year"].isna().sum())
    duplicate_name_rows = int(records.loc[records["name"] != "", "name"].duplicated(keep=False).sum())
    code_format_anomaly_rows = int((~records["code"].str.fullmatch(r"[0-9A-HJ-NPQRTUWXY]{18}", case=False)).sum())
    out_of_period_rows = int((records["year"].notna() & ~records["year"].between(2000, 2025)).sum())
    in_scope = records[records["year"].between(2000, 2025, inclusive="both") & records["city"].notna()].copy()
    scope_count = int(len(in_scope))
    taxonomy = load_taxonomy(taxonomy_source, chain_source)
    classification_pairs, classification_entities, association_meta = load_classification(
        classification_source, set(records["code"]), taxonomy,
    )
    if classification_pairs is not None:
        associations = classification_pairs
    else:
        associations, association_meta = load_associations(association_source, set(records["code"]), taxonomy)

    hard_errors = []
    warnings = []
    if duplicate_code_rows:
        hard_errors.append(f"{duplicate_code_rows} rows share a duplicate enterprise code.")
    if missing_code_rows:
        hard_errors.append(f"{missing_code_rows} rows have no enterprise code.")
    if missing_name_rows:
        warnings.append(f"{missing_name_rows} rows have no company name.")
    if invalid_city_rows:
        hard_errors.append(f"{invalid_city_rows} rows have an unrecognized city.")
    if missing_year_rows:
        warnings.append(f"{missing_year_rows} rows have an unparseable registration year and are outside annual analysis.")
    if out_of_period_rows:
        warnings.append(f"{out_of_period_rows} records fall outside the 2000–2025 research window and are excluded from study statistics.")
    if duplicate_name_rows:
        warnings.append(f"{duplicate_name_rows} rows share a company name; distinct unique codes are retained as separate legal-entity records.")
    if code_format_anomaly_rows:
        warnings.append(f"{code_format_anomaly_rows} enterprise codes do not match the expected 18-character format; source values were not changed.")
    if cols["capital"]:
        parse_failures = int(in_scope["capitalTier"].eq("缺失/无法解析").sum())
        if parse_failures:
            warnings.append(f"{parse_failures} in-scope registration-capital values have no supported unit or could not be parsed; they remain unclassified.")
    else:
        parse_failures = scope_count
        warnings.append("Registration capital is unavailable; capital structure is not calculated.")
    if not taxonomy["available"]:
        warnings.append("The 4/23/65 taxonomy extract is unavailable; national low-altitude classification views remain pending.")
    elif not taxonomy["validation"].get("matchesExpected"):
        hard_errors.append("The supplied taxonomy does not reconcile to 4 major, 23 middle, 65 minor, 36 core minor, and chain counts 20/20/25.")
    if not association_meta["available"]:
        warnings.append("No enterprise-level classification workbook was supplied; category, core/non-core, and chain counts remain unavailable rather than zero.")
    if not any(column and any(token in column for token in ("从业人员", "营业收入", "资产总额", "企业规模")) for column in raw.columns):
        warnings.append("Headcount, operating revenue, total assets, and an official size result are absent; official large/medium/small/micro classification is undetermined for all in-scope records.")
    if association_meta.get("orphanAssociationRows", 0):
        warnings.append(f"{association_meta['orphanAssociationRows']} association rows do not match the selected enterprise source and were excluded.")

    city_counts = {city: int((in_scope["city"] == city).sum()) for city in CITIES}
    annual_counts = {year: int((in_scope["year"] == year).sum()) for year in YEARS}
    if sum(city_counts.values()) != scope_count:
        hard_errors.append("Nine-city study-period counts do not sum to the in-scope entity total.")
    if sum(annual_counts.values()) != scope_count:
        hard_errors.append("Annual study-period counts do not sum to the in-scope entity total.")

    status_counts = {status: int(count) for status, count in in_scope["status"].value_counts().items()}
    active_statuses = {"存续", "在业", "开业", "正常"}
    active_count = sum(count for status, count in status_counts.items() if status in active_statuses)
    capital_counts = {tier: int(in_scope["capitalTier"].eq(tier).sum()) for tier in CAPITAL_TIER_NAMES}
    capital_total = sum(capital_counts.values())
    capital_stats = [{"label": tier, "count": capital_counts[tier], "share": capital_counts[tier] / capital_total if capital_total else 0} for tier in CAPITAL_TIER_NAMES]

    national_industry: dict[str, list[dict[str, Any]]] = {}
    for level in ("industry1", "industry2", "industry3"):
        counts = in_scope[level].replace("", np.nan).dropna().value_counts()
        national_industry[level] = [
            {"name": str(name), "count": int(count), "share": float(count / scope_count) if scope_count else 0}
            for name, count in counts.items()
        ]

    year_growth = {}
    for year in YEARS:
        previous = annual_counts.get(year - 1, 0)
        current = annual_counts[year]
        year_growth[year] = (current - previous) / previous if previous else None
    annual_payload = {
        "years": [
            {"year": year, "count": annual_counts[year], "cumulativeSampleRecords": sum(annual_counts[y] for y in YEARS if y <= year), "yearOverYearGrowth": year_growth[year]}
            for year in YEARS
        ],
        "byCity": {
            city: [{"year": year, "count": int(((in_scope["city"] == city) & (in_scope["year"] == year)).sum())} for year in YEARS]
            for city in CITIES
        },
        "breakdown": [
            {"year": int(row.year), "city": row.city, "industry1": row.industry1 or "未提供/无法判定", "status": row.status, "capitalTier": row.capitalTier, "count": int(row.count)}
            for row in in_scope.assign(industry1=in_scope["industry1"].replace("", "未提供/无法判定"))
            .groupby(["year", "city", "industry1", "status", "capitalTier"], dropna=False)
            .size().reset_index(name="count").itertuples(index=False)
        ],
        "meaning": "Counts are registration-year cohorts observed in the current enterprise candidate database, not a complete census of annual registrations or historical active stock.",
    }

    city_payload = []
    for city in CITIES:
        sub = in_scope[in_scope["city"] == city]
        city_status = {status: int(count) for status, count in sub["status"].value_counts().items()}
        city_capital = {tier: int(sub["capitalTier"].eq(tier).sum()) for tier in CAPITAL_TIER_NAMES}
        city_industry = {}
        for level in national_industry:
            counts = sub[level].replace("", np.nan).dropna().value_counts()
            city_industry[level] = [
                {"name": str(name), "count": int(count), "share": float(count / len(sub)) if len(sub) else 0}
                for name, count in counts.items()
            ]
        city_payload.append({
            "name": city,
            "shortName": CITY_SHORT[city],
            "count": int(len(sub)),
            "share": float(len(sub) / scope_count) if scope_count else 0,
            "annual": {str(year): int(((sub["year"] == year)).sum()) for year in YEARS},
            "currentStatus": city_status,
            "capitalTiers": city_capital,
            "nationalIndustry": city_industry,
        })

    association_statistics = None
    if associations is not None:
        class_lookup = {item["code"]: item for item in taxonomy["minor"]}
        joined = associations.merge(in_scope[["code", "city", "year"]], on="code", how="inner").copy()
        joined = joined.join(joined["minorCode"].map(class_lookup).apply(pd.Series).add_prefix("meta_"))
        if not joined.empty:
            joined["majorCode"] = joined["meta_majorCode"]
            joined["middleCode"] = joined["meta_middleCode"]
            joined["chain"] = joined["meta_chain"]
            joined["isCore"] = joined["meta_isCore"].fillna(False).astype(bool)
        major_counts = {}
        for major in taxonomy["major"]:
            pair_count = int(joined.loc[joined["majorCode"] == major["code"], "code"].nunique()) if not joined.empty else 0
            major_counts[major["code"]] = pair_count
        total_major_pairs = sum(major_counts.values())
        minor_counts = {}
        for item in taxonomy["minor"]:
            minor_counts[item["code"]] = int(joined.loc[joined["minorCode"] == item["code"], "code"].nunique()) if not joined.empty else 0
        chain_counts = {chain: int(joined.loc[joined["chain"] == chain, "code"].nunique()) if not joined.empty else 0 for chain in ("上游", "中游", "下游")}
        core_codes = {item["code"] for item in taxonomy["minor"] if item["isCore"]}
        core_set = set(joined.loc[joined["minorCode"].isin(core_codes), "code"]) if not joined.empty else set()
        noncore_codes = {item["code"] for item in taxonomy["minor"] if not item["isCore"]}
        noncore_set = set(joined.loc[joined["minorCode"].isin(noncore_codes), "code"]) if not joined.empty else set()
        labeled_count = int(joined["code"].nunique()) if not joined.empty else 0
        annual_labeled = [
            {
                "year": year,
                "labeled": int(joined.loc[joined["year"] == year, "code"].nunique()) if not joined.empty else 0,
                "total": int(in_scope["year"].eq(year).sum()),
            }
            for year in YEARS
        ]
        annual_core: dict[str, list[dict[str, int]]] = {"core": [], "nonCore": [], "both": []}
        for year in YEARS:
            year_rows = joined[joined["year"] == year] if not joined.empty else joined
            year_core = set(year_rows.loc[year_rows["minorCode"].isin(core_codes), "code"]) if not joined.empty else set()
            year_noncore = set(year_rows.loc[year_rows["minorCode"].isin(noncore_codes), "code"]) if not joined.empty else set()
            annual_core["core"].append({"year": year, "count": len(year_core)})
            annual_core["nonCore"].append({"year": year, "count": len(year_noncore)})
            annual_core["both"].append({"year": year, "count": len(year_core & year_noncore)})
        annual_chain = {
            chain: [
                {"year": year, "count": int(joined.loc[(joined["chain"] == chain) & (joined["year"] == year), "code"].nunique()) if not joined.empty else 0}
                for year in YEARS
            ]
            for chain in ("上游", "中游", "下游")
        }
        city_year_labeled = {}
        for city in CITIES:
            city_rows = joined[joined["city"] == city] if not joined.empty else joined
            city_scope = in_scope[in_scope["city"] == city]
            city_year_labeled[city] = [
                {
                    "year": year,
                    "labeled": int(city_rows.loc[city_rows["year"] == year, "code"].nunique()) if not joined.empty else 0,
                    "total": int(city_scope["year"].eq(year).sum()),
                }
                for year in YEARS
            ]
        scoped_confidence = None
        if classification_entities is not None:
            scoped_entities = classification_entities[classification_entities["code"].isin(set(in_scope["code"]))]
            scoped_confidence = {label: int(scoped_entities["confidence"].eq(label).sum()) for label in ("高", "中", "低", "待判定")}
        association_statistics = {
            "matchedEntities": labeled_count,
            "coverage": float(labeled_count / scope_count) if scope_count else 0,
            "major": [{**major, "enterpriseCategoryPairs": major_counts[major["code"]], "shareOfMajorCategoryPairs": major_counts[major["code"]] / total_major_pairs if total_major_pairs else 0, "shareOfLabeled": major_counts[major["code"]] / labeled_count if labeled_count else 0} for major in taxonomy["major"]],
            "middle": [{**middle, "enterpriseCount": int(joined.loc[joined["middleCode"] == middle["code"], "code"].nunique()) if not joined.empty else 0} for middle in taxonomy["middle"]],
            "minor": [{**minor, "enterpriseCount": minor_counts[minor["code"]], "shareOfLabeled": minor_counts[minor["code"]] / labeled_count if labeled_count else 0} for minor in taxonomy["minor"]],
            "core": {"enterpriseCount": len(core_set), "coverage": len(core_set) / scope_count if scope_count else 0, "shareOfLabeled": len(core_set) / labeled_count if labeled_count else 0},
            "nonCore": {"enterpriseCount": len(noncore_set), "coverage": len(noncore_set) / scope_count if scope_count else 0, "shareOfLabeled": len(noncore_set) / labeled_count if labeled_count else 0},
            "chain": [{"name": chain, "enterpriseCount": chain_counts[chain], "minorCount": taxonomy["validation"]["chainMinorCounts"].get(chain, 0), "shareOfLabeled": chain_counts[chain] / labeled_count if labeled_count else 0} for chain in ("上游", "中游", "下游")],
            "labelCoverage": {
                "labeledEnterprises": labeled_count,
                "pendingEnterprises": int(scope_count - labeled_count),
                "coverage": float(labeled_count / scope_count) if scope_count else 0,
                "links": int(len(joined)),
                "linkedMinors": int(joined["minorCode"].nunique()) if not joined.empty else 0,
                "catalogMinors": len(taxonomy["minor"]),
                "averageLabelsPerLabeled": round(len(joined) / labeled_count, 2) if labeled_count else None,
                "confidence": scoped_confidence,
            },
            "annualMajor": {
                major["code"]: [{"year": year, "count": int(joined.loc[(joined["majorCode"] == major["code"]) & (joined["year"] == year), "code"].nunique()) if not joined.empty else 0} for year in YEARS]
                for major in taxonomy["major"]
            },
            "cityMajor": {
                city: {major["code"]: int(joined.loc[(joined["city"] == city) & (joined["majorCode"] == major["code"]), "code"].nunique()) if not joined.empty else 0 for major in taxonomy["major"]}
                for city in CITIES
            },
            "cityChain": {
                city: {chain: int(joined.loc[(joined["city"] == city) & (joined["chain"] == chain), "code"].nunique()) if not joined.empty else 0 for chain in ("上游", "中游", "下游")}
                for city in CITIES
            },
            "annualLabeled": annual_labeled,
            "annualCore": annual_core,
            "annualChain": annual_chain,
            "cityYearLabeled": city_year_labeled,
            "countingNote": "One company can be linked to multiple minor categories, major categories, core/non-core groups, and chain segments. Category enterprise counts therefore overlap; category-pair shares are separately labeled.",
        }
        if classification_entities is not None:
            coverage = association_statistics["labelCoverage"]
            warnings.append(
                f"{coverage['pendingEnterprises']:,} in-scope enterprises carry no minor-category label and remain pending; "
                f"category counts describe {coverage['labeledEnterprises']:,} labeled enterprises only.",
            )
            if coverage["linkedMinors"] < coverage["catalogMinors"]:
                warnings.append(
                    f"{coverage['catalogMinors'] - coverage['linkedMinors']} of {coverage['catalogMinors']} minor categories "
                    "have no matched enterprise in the current sample; their counts are zero, not unknown.",
                )

    category_available = association_statistics is not None
    unknown_classification = {
        "status": "available" if category_available else "待接入",
        "reason": None if category_available else "企业分类映射成果（企业—65小类关联）未接入。",
        "taxonomySource": taxonomy.get("source"),
    }
    chain_payload = {
        "mappingAvailable": bool(taxonomy["available"]),
        "associationDataAvailable": category_available,
        "segments": association_statistics["chain"] if category_available else [
            {"name": chain, "minorCount": taxonomy.get("validation", {}).get("chainMinorCounts", {}).get(chain), "enterpriseCount": None, "share": None}
            for chain in ("上游", "中游", "下游")
        ],
        "byCity": association_statistics["cityChain"] if category_available else None,
        "annual": None,
        "note": unknown_classification["reason"] or "产业链企业数量来自企业—小类关联表，按现有研究映射统计。多标签主体在各环节分别计数，因此三段之和大于有标签企业数。",
    }
    industry_payload = {
        "taxonomy": taxonomy,
        "taxonomyAssignmentsAvailable": category_available,
        "taxonomyStatus": unknown_classification,
        "major": association_statistics["major"] if category_available else [{**major, "enterpriseCategoryPairs": None, "shareOfMajorCategoryPairs": None} for major in taxonomy["major"]],
        "middle": association_statistics["middle"] if category_available else [{**middle, "enterpriseCount": None} for middle in taxonomy["middle"]],
        "minor": association_statistics["minor"] if category_available else [{**minor, "enterpriseCount": None} for minor in taxonomy["minor"]],
        "core": association_statistics["core"] if category_available else {"enterpriseCount": None, "coverage": None},
        "nonCore": association_statistics["nonCore"] if category_available else {"enterpriseCount": None, "coverage": None},
        "annualMajor": association_statistics["annualMajor"] if category_available else None,
        "cityMajor": association_statistics["cityMajor"] if category_available else None,
        "annualLabeled": association_statistics["annualLabeled"] if category_available else None,
        "annualCore": association_statistics["annualCore"] if category_available else None,
        "annualChain": association_statistics["annualChain"] if category_available else None,
        "cityYearLabeled": association_statistics["cityYearLabeled"] if category_available else None,
        "classification": {
            "available": classification_entities is not None,
            "source": association_meta.get("source"),
            "sourceFolder": classification_source.parent.name if classification_source else None,
            "standard": taxonomy.get("source"),
            "standardReference": "国家发展改革委《低空经济及其核心产业统计分类（试行）》（发改低空〔2025〕1676号）",
            "ruleBasis": "仅使用原始经营范围中可识别的具体产品或业务活动作为证据；企业名称、第三方关键词字段与工商行业分类不作为分类依据。",
            "confidenceMeaning": "置信度反映经营范围文本到国家小类的匹配强度，不代表经营规模、产品低空用途或运营状态已经核实。",
            "labelCoverage": association_statistics["labelCoverage"] if category_available else None,
            "countingNote": "同一企业可命中多个小类、多个大类、核心与非核心、多个产业链环节，各类别企业数会重叠；未命中任何小类的企业计入待判定，不默认归入非核心产业。",
        },
        "nationalEconomy": national_industry,
        "note": "国民经济行业分类来自原数据库一级/二级/三级行业字段；它与国家低空经济四大类、23中类、65小类分类是两套体系。",
    }

    missing_official_size = scope_count
    overview = {
        "sourceRecordCount": source_rows,
        "studyPeriodCount": scope_count,
        "currentActiveCount": active_count,
        "currentStatusDistribution": status_counts,
        "cityCoverage": int(sum(1 for value in city_counts.values() if value > 0)),
        "cityCount": city_counts,
        "annualCount": annual_counts,
        "capitalTiers": capital_stats,
        "officialSize": {"determinedCount": 0, "undeterminedCount": missing_official_size, "coverage": 0, "reason": "缺少从业人员、营业收入、资产总额或正式划型结果；注册资本不用于官方企业规模划型。"},
        "lowAltitudeTaxonomy": {"majorCount": len(taxonomy["major"]), "middleCount": len(taxonomy["middle"]), "minorCount": len(taxonomy["minor"]), "assignmentCoverage": association_statistics["coverage"] if category_available else None},
        "coreCount": association_statistics["core"]["enterpriseCount"] if category_available else None,
        "nonCoreCount": association_statistics["nonCore"]["enterpriseCount"] if category_available else None,
        "chainCounts": {item["name"]: item["enterpriseCount"] for item in chain_payload["segments"]},
        "dataMeaning": "Counts describe unique enterprises in the selected candidate database with registration years in 2000–2025; they are not an official census of all low-altitude-economy businesses.",
    }

    source_mtime = datetime.fromtimestamp(source.stat().st_mtime).astimezone().isoformat(timespec="seconds")
    metadata = {
        "project": "GBA Low-Altitude Economy Observatory",
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "sourceFileName": source.name,
        "sourceFileLastModified": source_mtime,
        "sourceRecordCount": source_rows,
        "studyPeriod": {"startYear": 2000, "endYear": 2025},
        "cityCount": len(CITIES),
        "aggregateOnly": True,
        "enterpriseListPublic": bool(allow_public_enterprises),
        "taxonomyAssignmentsAvailable": category_available,
        "officialSizeClassificationAvailable": False,
        "mapBoundaryAvailable": True,
        "evidenceLabel": "候选企业数据库记录（当前数据库是否低空经济企业字段在本次表中为统一单值；尚无逐家业务证据核验表）",
    }
    methodology = {
        "entityGrain": "One enterprise legal-entity record, de-duplicated by the source unified credit code; source codes are never published.",
        "population": "The selected GBA nine-city enterprise candidate database. It is a screening dataset, not independently verified low-altitude-economy business activity.",
        "studyPeriod": "2000–2025, based on registration year.",
        "annualCounts": "Counts of records in the current candidate database by registration year. They do not establish complete annual registrations or historical active stock.",
        "currentStatus": "Current registry status at the source snapshot. It is not reconstructed for historic years and does not change when the year filter changes.",
        "activeStatus": "Current statuses normalized to 存续、在业、开业、正常 are included in the current active-status KPI.",
        "city": "Source registration city; no inference from exact address is made.",
        "capital": "Registration capital only, not actual investment or official enterprise size. Existing research workbook capital bands are used; amounts are converted to ten-thousand RMB only when the source string gives a supported RMB unit.",
        "officialEnterpriseSize": "Undetermined because the selected source has no headcount, operating revenue, total assets, or official size result. Registration capital is not substituted.",
        "lowAltitudeTaxonomy": "The 4/23/65 taxonomy, 36 core minor flags and 20/20/25 chain mapping come from the NDRC standard classification (发改低空〔2025〕1676号) and the research chain mapping, loaded as a taxonomy extract. Its old sample counts are not reused.",
        "classification": "Enterprise labels come from the rule-based classification master table (企业分类映射成果) that matches only specific products or business activities written in the registered business scope. Only 3,164 of 15,807 source subjects received at least one minor label; the rest stay 待判定 rather than being assigned to a residual category. Confidence reflects text-match strength, not verified operating activity.",
        "categoryCounting": "One enterprise may hold several minor labels, so category counts overlap. Major-level, core/non-core and chain counts are de-duplicated by enterprise within each group; minor counts are enterprise counts per minor code. Shares of labeled enterprises therefore do not sum to 100%.",
        "nationalEconomyClassification": "Source fields 一级行业、二级行业、三级行业 are kept separate from the low-altitude taxonomy.",
        "map": "The nine-city boundary layer is the Tianditu (national geographic information public service platform) administrative boundary export in EPSG:4490 (CGCS2000), obtained 2026-12-11. Areas are computed on the WGS84 sphere and cross-checked against published municipal land areas (deviation within ±5% per city). Enterprises are assigned to the city centroid through their registered city only; no address-level geocoding is performed, so the map shows city-scale pattern rather than park-level location.",
        "publicData": "Public output contains aggregates and category labels only. Enterprise detail is available only through the local Vite development preview unless an explicit public-list build option is used after review.",
    }

    quality = {
        "sourceFileName": source.name,
        "sourceLastModified": source_mtime,
        "sourceRows": source_rows,
        "inStudyPeriodRows": scope_count,
        "fieldCount": int(len(raw.columns)),
        "sourceFieldCount": int(len(raw.columns)),
        "uniqueEnterpriseCodes": int(records["code"].nunique()),
        "duplicateEnterpriseCodeRows": duplicate_code_rows,
        "missingEnterpriseCodeRows": missing_code_rows,
        "duplicateCompanyNameRows": duplicate_name_rows,
        "invalidEnterpriseCodeFormatRows": code_format_anomaly_rows,
        "missingCompanyNameRows": missing_name_rows,
        "unrecognizedCityRows": invalid_city_rows,
        "missingRegistrationYearRows": missing_year_rows,
        "outsideStudyPeriodRows": out_of_period_rows,
        "cities": city_counts,
        "cityCountSumMatches": sum(city_counts.values()) == scope_count,
        "annualCountSumMatches": sum(annual_counts.values()) == scope_count,
        "currentStatus": status_counts,
        "capitalParseFailureRows": parse_failures,
        "capitalTierCountSumMatches": capital_total == scope_count,
        "taxonomy": taxonomy.get("validation", {}),
        "associationData": association_meta,
        "officialEnterpriseSize": {"coverage": 0, "undeterminedRows": missing_official_size, "requiredFieldsPresent": False},
        "hardErrors": hard_errors,
        "warnings": warnings,
        "publishAllowed": not hard_errors,
    }
    REPORTS.mkdir(parents=True, exist_ok=True)
    write_json(REPORTS / "data_quality_report.json", quality)
    write_json(PUBLIC_DATA / "data_quality_report.json", quality)
    report_lines = [
        "# Data Quality Report",
        "",
        f"- Source file: `{source.name}`",
        f"- Source modified: {source_mtime}",
        f"- Source rows: {source_rows:,}",
        f"- Rows in 2000–2025 scope: {scope_count:,}",
        f"- Fields: {len(raw.columns)}",
        f"- Unique unified credit codes: {records['code'].nunique():,}",
        f"- Duplicate code rows: {duplicate_code_rows}",
        f"- Nine-city sum reconciles: {'yes' if quality['cityCountSumMatches'] else 'no'}",
        f"- Annual sum reconciles: {'yes' if quality['annualCountSumMatches'] else 'no'}",
        f"- Capital values not classified: {parse_failures:,}",
        f"- Official enterprise size coverage: 0 / {scope_count:,}",
        f"- Current enterprise-to-taxonomy association file: {'available' if association_meta['available'] else 'missing'}",
        "",
        "## Warnings",
        "",
        *(([f"- {warning}" for warning in warnings]) if warnings else ["- None."]),
        "",
        "## Release gate",
        "",
        ("Aggregate files are ready." if not hard_errors else "Aggregate generation was blocked by hard errors; previous aggregate files were not replaced."),
    ]
    (REPORTS / "data_quality_report.md").write_text("\n".join(report_lines) + "\n", encoding="utf-8")
    if hard_errors:
        raise BuildError("Data validation failed; see reports/data_quality_report.md. Public aggregate data was not replaced.")

    city_by_year: dict[str, dict[str, int]] = {city: {str(year): int(((in_scope["city"] == city) & (in_scope["year"] == year)).sum()) for year in YEARS} for city in CITIES}
    city_stats = {"cities": city_payload, "cityOrder": CITIES, "byYear": city_by_year, "studyPeriodCount": scope_count}
    chain_payload["annual"] = None
    write_json(PUBLIC_DATA / "metadata.json", metadata)
    write_json(PUBLIC_DATA / "overview.json", overview)
    write_json(PUBLIC_DATA / "annual_statistics.json", annual_payload)
    write_json(PUBLIC_DATA / "city_statistics.json", city_stats)
    write_json(PUBLIC_DATA / "industry_statistics.json", industry_payload)
    write_json(PUBLIC_DATA / "chain_statistics.json", chain_payload)
    write_json(PUBLIC_DATA / "methodology.json", methodology)

    local_records = []
    for row_key, row in enumerate(in_scope.itertuples(index=False)):
        local_records.append({
            "rowKey": row_key,
            "name": row.name,
            "city": row.city,
            "county": row.county,
            "year": int(row.year),
            "capitalTier": row.capitalTier,
            "capital10k": float(row.capital10k) if pd.notna(row.capital10k) else None,
            "status": row.status,
            "industry1": row.industry1,
            "industry2": row.industry2,
            "industry3": row.industry3,
        })
    write_json(LOCAL_DATA / "enterprise_master.json", {"records": local_records, "publicSafeFields": ["name", "city", "county", "year", "capitalTier", "status", "industry1", "industry2", "industry3"], "generatedAt": metadata["generatedAt"]})
    if allow_public_enterprises:
        public_records = [{key: row[key] for key in ("name", "city", "county", "year", "capitalTier", "status", "industry1", "industry2", "industry3")} for row in local_records]
        write_json(PUBLIC_DATA / "enterprise_master.json", {"records": public_records, "releaseNote": "Public list enabled by explicit local build option; field review remains the publisher's responsibility."})
        metadata["enterpriseListPublic"] = True
        write_json(PUBLIC_DATA / "metadata.json", metadata)
    return quality


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=None, help="Local enterprise workbook path. Also read from LOW_ALTITUDE_SOURCE_XLSX.")
    parser.add_argument("--taxonomy-workbook", type=Path, default=None, help="Workbook containing the official 65-minor taxonomy (01_国家65小类标准分类映射表.xlsx).")
    parser.add_argument("--chain-mapping", type=Path, default=None, help="Optional workbook mapping the 65 minors to 上游/中游/下游 (02_产业链上中下游映射表.xlsx).")
    parser.add_argument("--classification-workbook", type=Path, default=None, help="Enterprise-level classification master table (03_珠三角九市企业国标分类总表.xlsx) with minor labels and confidence.")
    parser.add_argument("--association-file", type=Path, default=None, help="Optional enterprise-to-65-minor-category association CSV/XLSX instead of a classification master table.")
    parser.add_argument("--enable-public-enterprise-list", action="store_true", help="Explicitly write an allowlisted enterprise list to public/data after manual disclosure review.")
    args = parser.parse_args()
    source = args.source or (Path(__import__("os").environ["LOW_ALTITUDE_SOURCE_XLSX"]) if __import__("os").environ.get("LOW_ALTITUDE_SOURCE_XLSX") else None)
    if source is None:
        print("ERROR: set LOW_ALTITUDE_SOURCE_XLSX or pass --source.", file=sys.stderr)
        return 2
    try:
        quality = build(
            source.resolve(),
            args.taxonomy_workbook.resolve() if args.taxonomy_workbook else None,
            args.chain_mapping.resolve() if args.chain_mapping else None,
            args.classification_workbook.resolve() if args.classification_workbook else None,
            args.association_file.resolve() if args.association_file else None,
            args.enable_public_enterprise_list,
        )
    except BuildError as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 2
    print(f"Built aggregate data: {quality['inStudyPeriodRows']:,} in-scope records from {quality['sourceRows']:,} source rows.")
    print(f"Nine-city sum={sum(quality['cities'].values()):,}; annual sum reconciled={quality['annualCountSumMatches']}.")
    print(f"Warnings={len(quality['warnings'])}; enterprise list public={args.enable_public_enterprise_list}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
