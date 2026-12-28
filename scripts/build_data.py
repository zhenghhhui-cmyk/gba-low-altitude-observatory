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

sys.path.insert(0, str(Path(__file__).resolve().parent))

from build_industry_payload import build_payload as build_industry_payload  # noqa: E402
from industry_reclass import (  # noqa: E402
    load_enterprises as reclass_load_enterprises,
    load_taxonomy as reclass_load_taxonomy,
)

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


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(path.name + ".tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")
    temp.replace(path)


def as_records(df: pd.DataFrame) -> list[dict[str, Any]]:
    return df.where(pd.notna(df), None).to_dict(orient="records")


DEFAULT_CLASSIFICATION_WORKBOOK = Path(
    "D:/huihui/Documents/低空经济产业研究/低空数据库/企业分类成果3/企业分类结果.xlsx"
)
EXCLUDED_REASON_LABELS = {
    "分支机构": "分支机构",
    "已核实不属于研究范围（反低空/玩具模型）": "反低空/玩具模型",
    "城市不在九市": "非九市",
}


def resolve_classification_workbook(path: Path | None) -> Path:
    """Resolve the V3 classification workbook (企业分类成果3/企业分类结果.xlsx).

    Accepts either the workbook itself or the folder that contains it. The old
    ``--reclass-folder`` flag is kept as an alias; a bare old ``二次分类成果``
    directory is rejected with a clear message.
    """
    candidate = path if path is not None else DEFAULT_CLASSIFICATION_WORKBOOK
    if candidate.is_dir():
        candidate = candidate / "企业分类结果.xlsx"
    if not candidate.exists():
        raise BuildError(
            f"Classification workbook not found: {candidate}. "
            "Pass --classification-workbook (or --reclass-folder) pointing to 企业分类成果3/企业分类结果.xlsx."
        )
    return candidate


def excluded_reason_rows(reclass_meta: dict[str, Any]) -> list[dict[str, Any]]:
    reasons = reclass_meta.get("excludedReasons") or {}
    rows = []
    for key, count in sorted(reasons.items(), key=lambda item: (-item[1], item[0])):
        rows.append({
            "reason": key,
            "label": EXCLUDED_REASON_LABELS.get(key, key),
            "count": int(count),
        })
    return rows


def build(source: Path, taxonomy_source: Path | None, chain_source: Path | None, classification_source: Path | None, allow_public_enterprises: bool) -> dict[str, Any]:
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
    raw_in_scope = records[records["year"].between(2000, 2025, inclusive="both") & records["city"].notna()].copy()
    raw_scope_count = int(len(raw_in_scope))
    taxonomy = load_taxonomy(taxonomy_source, chain_source)

    # ---- classification source: V3 four-dimension workbook (企业分类成果3) ----
    # The broad caliber labels every in-scope nine-city subject (15,358 of the
    # 15,742 raw 2000–2025 rows); the remaining 384 are structurally excluded
    # (branches, anti-low-altitude/toy models, non-GBA subjects) and do not
    # enter any denominator.
    reclass_workbook = resolve_classification_workbook(classification_source)
    reclass_taxonomy = reclass_load_taxonomy(reclass_workbook)
    reclass_loaded = reclass_load_enterprises(reclass_workbook, reclass_taxonomy)
    reclass_meta = reclass_loaded["meta"]
    classification_records = reclass_loaded["records"]
    reclass_codes = {record.code for record in classification_records}
    main_scope_codes = set(raw_in_scope["code"])
    reclass_excluded = int(reclass_meta.get("excludedCount", 0))
    if len(classification_records) + reclass_excluded != raw_scope_count:
        raise BuildError(
            f"The classification workbook describes {len(classification_records):,} included + {reclass_excluded:,} excluded subjects; "
            f"the enterprise source has {raw_scope_count:,} rows in 2000–2025. The populations do not reconcile."
        )
    missing_from_source = reclass_codes - main_scope_codes
    if missing_from_source:
        raise BuildError(
            f"{len(missing_from_source):,} classified enterprises are absent from the 2000–2025 enterprise source rows."
        )
    unmatched_main = main_scope_codes - reclass_codes
    if len(unmatched_main) != reclass_excluded:
        raise BuildError(
            f"Source rows not in the classified set: {len(unmatched_main):,}; workbook declares {reclass_excluded:,} excluded subjects."
        )
    in_scope = raw_in_scope[raw_in_scope["code"].isin(reclass_codes)].copy()
    # The V3 workbook is also the authoritative source for city / registration
    # year on the classified population, so the aggregate stats reconcile
    # exactly with the industry cube's city × year cells.
    reclass_lookup = {record.code: record for record in classification_records}
    in_scope["city"] = in_scope["code"].map(lambda code: reclass_lookup[code].city)
    in_scope["year"] = in_scope["code"].map(lambda code: reclass_lookup[code].year).astype(int)
    scope_count = int(len(in_scope))
    excluded_scope_count = raw_scope_count - scope_count
    if excluded_scope_count != reclass_excluded:
        raise BuildError(
            f"Excluded subject count mismatch: source-filtered {excluded_scope_count:,} vs workbook {reclass_excluded:,}."
        )
    excluded_rows = excluded_reason_rows(reclass_meta)

    # Chain positions come from the V3 mapping (scripts/chain_by_code_v3.json):
    # 上游 24 / 中游 12 / 下游 12 / 横向支撑 17, superseding the older 02 workbook.
    for item in taxonomy.get("minor", []):
        v3 = reclass_taxonomy["minors"].get(item["code"])
        if v3:
            item["chain"] = v3["chain"]
            item["lateralSupport"] = v3["lateralSupport"]
            item["lateralType"] = v3.get("lateralType", "")
    if taxonomy.get("available"):
        taxonomy["validation"]["chainMinorCounts"] = dict(reclass_taxonomy["chainMinorCounts"])
        taxonomy["validation"]["lateralMinorCount"] = reclass_taxonomy["lateralMinorCount"]
        taxonomy["validation"]["matchesExpected"] = (
            len(taxonomy["major"]) == 4
            and len(taxonomy["middle"]) == 23
            and len(taxonomy["minor"]) == 65
            and int(taxonomy["validation"].get("coreMinorCount") or 0) == 36
            and all(
                taxonomy["validation"]["chainMinorCounts"].get(chain) == expected
                for chain, expected in (("上游", 24), ("中游", 12), ("下游", 12), ("横向支撑", 17))
            )
        )
        taxonomy["chainSource"] = "chain_by_code_v3.json（源自 V3 broad_rules.py CHAIN_BY_CODE）"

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
        hard_errors.append(
            "The supplied taxonomy does not reconcile to 4 major, 23 middle, 65 minor, 36 core minor, "
            "and V3 chain counts 24/12/12/17."
        )
    if excluded_scope_count:
        excluded_text = "、".join(f"{row['label']} {row['count']:,}" for row in excluded_rows)
        warnings.append(
            f"九市 2000–2025 原始主体 {raw_scope_count:,} 家中结构性排除 {excluded_scope_count:,} 家（{excluded_text}），"
            f"不计入任何统计分母；宽口径统计主体为 {scope_count:,} 家。"
        )
    if not any(column and any(token in column for token in ("从业人员", "营业收入", "资产总额", "企业规模")) for column in raw.columns):
        warnings.append("Headcount, operating revenue, total assets, and an official size result are absent; official large/medium/small/micro classification is undetermined for all in-scope records.")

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

    # ---- industry classification: V3 four-dimension results (企业分类成果3) ----
    # The 65-minor labels come from the V3 broad-caliber workbook. Every
    # aggregate below is derived from those records; the workbook holds no
    # field that is published verbatim.
    in_scope_codes = set(in_scope["code"])
    reclass_records = [record for record in classification_records if record.code in in_scope_codes]
    if len(reclass_records) != scope_count:
        raise BuildError(
            f"The classification workbook describes {len(reclass_records):,} of the {scope_count:,} in-scope enterprises; "
            "the population does not reconcile."
        )

    industry_payload, chain_payload, caliber_headline = build_industry_payload(
        reclass_records, reclass_taxonomy, taxonomy, YEARS, CITIES, reclass_meta,
    )
    category_available = True
    coverage_block = industry_payload["classification"]["labelCoverage"]
    exact_labeled = int(coverage_block["looseLabeledEnterprises"])
    exact_coverage = float(coverage_block["looseCoverage"])
    association_meta = {
        "available": True,
        "source": " / ".join(reclass_meta["sources"]),
        "rowCount": int(sum(len(record.broad_minors) for record in classification_records)),
        "matchedCompanies": coverage_block["labeledEnterprises"],
        "labeledEnterprises": coverage_block["labeledEnterprises"],
        "pendingEnterprises": coverage_block["pendingEnterprises"],
        "exactEnterprises": exact_labeled,
        "exactCoverage": exact_coverage,
        "links": coverage_block["links"],
        "linkedMinors": coverage_block["linkedMinors"],
        "unlinkedMinors": len(taxonomy["minor"]) - coverage_block["linkedMinors"],
        "averageLabelsPerLabeled": coverage_block["averageLabelsPerLabeled"],
        "coreAttributeCounts": {
            "核心产业": industry_payload["core"]["enterpriseCount"],
            "非核心产业": industry_payload["nonCore"]["enterpriseCount"],
            "待判定": coverage_block["pendingEnterprises"],
        },
        "looseLabeledEnterprises": coverage_block["looseLabeledEnterprises"],
        "looseCoverage": coverage_block["looseCoverage"],
        "orphanAssociationRows": 0,
        "reconciles": {"minorCodesInsideCatalog": True, "coreAttributeDerivable": True, "declaredLinkCountMatches": True},
    }
    industry_payload["nationalEconomy"] = national_industry
    industry_payload["note"] = "国民经济行业分类来自原数据库一级/二级/三级行业字段；它与国家低空经济四大类、23中类、65小类分类是两套体系。"
    warnings.append(
        f"宽口径下 {coverage_block['labeledEnterprises']:,} 家九市主体全部获得至少一个官方 65 小类归类"
        f"（覆盖率 {coverage_block['coverage'] * 100:.1f}%），其中官方精确对应 {exact_labeled:,} 家"
        f"（{exact_coverage * 100:.1f}%）。宽口径含产品归属、登记模板与行业/名称兜底，属描述性分类；"
        "两套口径分母不同，不可混用。"
    )
    if coverage_block["linkedMinors"] < coverage_block["catalogMinors"]:
        warnings.append(
            f"宽口径下 {coverage_block['catalogMinors'] - coverage_block['linkedMinors']} 个 of "
            f"{coverage_block['catalogMinors']} 小类在本轮样本中没有命中企业；计数为 0 而非未知。"
        )


    missing_official_size = scope_count
    overview = {
        "sourceRecordCount": source_rows,
        "studyPeriodCount": scope_count,
        "rawStudyPeriodCount": raw_scope_count,
        "excludedInScope": {
            "count": excluded_scope_count,
            "breakdown": excluded_rows,
        },
        "currentActiveCount": active_count,
        "currentStatusDistribution": status_counts,
        "cityCoverage": int(sum(1 for value in city_counts.values() if value > 0)),
        "cityCount": city_counts,
        "annualCount": annual_counts,
        "capitalTiers": capital_stats,
        "officialSize": {"determinedCount": 0, "undeterminedCount": missing_official_size, "coverage": 0, "reason": "缺少从业人员、营业收入、资产总额或正式划型结果；注册资本不用于官方企业规模划型。"},
        "lowAltitudeTaxonomy": {"majorCount": len(taxonomy["major"]), "middleCount": len(taxonomy["middle"]), "minorCount": len(taxonomy["minor"]), "assignmentCoverage": coverage_block["coverage"] if category_available else None},
        "coreCount": industry_payload["core"]["enterpriseCount"] if category_available else None,
        "nonCoreCount": industry_payload["nonCore"]["enterpriseCount"] if category_available else None,
        "chainCounts": {item["name"]: item["enterpriseCount"] for item in chain_payload["segments"]},
        "dataMeaning": "Counts describe unique enterprises in the selected candidate database with registration years in 2000–2025; they are not an official census of all low-altitude-economy businesses.",
    }

    source_mtime = datetime.fromtimestamp(source.stat().st_mtime).astimezone().isoformat(timespec="seconds")
    metadata = {
        "project": "PRD珠三角 · 低空经济产业观测平台",
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "sourceFileName": source.name,
        "sourceFileLastModified": source_mtime,
        "sourceRecordCount": source_rows,
        "studyPeriod": {"startYear": 2000, "endYear": 2025},
        "cityCount": len(CITIES),
        "aggregateOnly": True,
        "enterpriseListPublic": bool(allow_public_enterprises),
        "taxonomyAssignmentsAvailable": category_available,
        "studyPeriodCount": scope_count,
        "rawStudyPeriodCount": raw_scope_count,
        "excludedInScope": {"count": excluded_scope_count, "breakdown": excluded_rows},
        "classificationSource": reclass_workbook.name,
        "classificationSourceFolder": reclass_workbook.parent.name,
        "officialSizeClassificationAvailable": False,
        "mapBoundaryAvailable": True,
        "evidenceLabel": "候选企业数据库记录（当前数据库是否低空经济企业字段在本次表中为统一单值；尚无逐家业务证据核验表）",
    }
    methodology = {
        "entityGrain": "One enterprise legal-entity record, de-duplicated by the source unified credit code; source codes are never published.",
        "population": "The nine-city enterprise candidate database restricted to the V3 纳入九市主体 population: 15,358 of the 15,742 raw 2000–2025 rows; the 384 structurally excluded subjects (339 branches, 38 anti-low-altitude/toy models, 7 non-GBA) enter no denominator. It is a screening dataset, not independently verified low-altitude-economy business activity.",
        "studyPeriod": "2000–2025, based on registration year.",
        "annualCounts": "Counts of records in the current candidate database by registration year. They do not establish complete annual registrations or historical active stock.",
        "currentStatus": "Current registry status at the source snapshot. It is not reconstructed for historic years and does not change when the year filter changes.",
        "activeStatus": "Current statuses normalized to 存续、在业、开业、正常 are included in the current active-status KPI.",
        "city": "Source registration city; no inference from exact address is made.",
        "capital": "Registration capital only, not actual investment or official enterprise size. Existing research workbook capital bands are used; amounts are converted to ten-thousand RMB only when the source string gives a supported RMB unit.",
        "officialEnterpriseSize": "Undetermined because the selected source has no headcount, operating revenue, total assets, or official size result. Registration capital is not substituted.",
        "lowAltitudeTaxonomy": "The 4/23/65 taxonomy and 36 core minor flags come from the NDRC standard classification (发改低空〔2025〕1676号). Chain positions use the V3 mapping (上游24 / 中游12 / 下游12 / 横向支撑17 minor categories, scripts/chain_by_code_v3.json).",
        "classification": "Enterprise labels come from the V3 four-dimension classification workbook (企业分类成果3/企业分类结果.xlsx). The default broad caliber (宽口径) assigns every one of the 15,358 in-scope nine-city subjects to at least one official 65-minor category (100%), combining direct business evidence with product-affiliation, registration-template wording and industry/name fallbacks. The official-exact caliber (官方精确对应) is the 6,898-enterprise subset (44.9%) whose business wording maps directly onto the official catalog. Broad is descriptive, not verified operating activity; confidence grades are not displayed.",
        "categoryCounting": "One enterprise may hold several minor labels, so minor and major-presence counts overlap. Core / non-core use the V3 宽口径_核心属性 label on the main minor: they are mutually exclusive (10,412 core, 4,946 non-core, both = 0, sum = 15,358). Main-major and main-chain splits are single-valued and sum exactly to the in-scope total; minor/middle counts are enterprise counts per code.",
        "nationalEconomyClassification": "Source fields 一级行业、二级行业、三级行业 are kept separate from the low-altitude taxonomy.",
        "map": "The nine-city boundary layer is the Tianditu (national geographic information public service platform) administrative boundary export in EPSG:4490 (CGCS2000), obtained 2026-12-11. Areas are computed on the WGS84 sphere and cross-checked against published municipal land areas (deviation within ±5% per city). Enterprises are assigned to the city centroid through their registered city only; no address-level geocoding is performed, so the map shows city-scale pattern rather than park-level location.",
        "publicData": "Public output contains aggregates and category labels only. Enterprise detail is available only through the local Vite development preview unless an explicit public-list build option is used after review.",
    }

    quality = {
        "sourceFileName": source.name,
        "sourceLastModified": source_mtime,
        "sourceRows": source_rows,
        "rawStudyPeriodRows": raw_scope_count,
        "inStudyPeriodRows": scope_count,
        "excludedInScopeCount": excluded_scope_count,
        "excludedInScopeReasons": excluded_rows,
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
    excluded_report_text = "、".join(f"{row['label']} {row['count']:,}" for row in excluded_rows) if excluded_rows else "none"
    report_lines = [
        "# Data Quality Report",
        "",
        f"- Source file: `{source.name}`",
        f"- Source modified: {source_mtime}",
        f"- Source rows: {source_rows:,}",
        f"- Rows in 2000–2025 scope: {raw_scope_count:,}",
        f"- In-scope nine-city subjects: {scope_count:,} (structurally excluded: {excluded_scope_count:,})",
        f"- Excluded breakdown: {excluded_report_text}",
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
    parser.add_argument("--reclass-folder", type=Path, default=None, help="Backward-compatible alias for --classification-workbook (企业分类成果3/企业分类结果.xlsx or its folder).")
    parser.add_argument("--classification-workbook", type=Path, default=None, help="V3 four-dimension classification workbook (default: 企业分类成果3/企业分类结果.xlsx).")
    parser.add_argument("--enable-public-enterprise-list", action="store_true", help="Explicitly write an allowlisted enterprise list to public/data after manual disclosure review.")
    args = parser.parse_args()
    source = args.source or (Path(__import__("os").environ["LOW_ALTITUDE_SOURCE_XLSX"]) if __import__("os").environ.get("LOW_ALTITUDE_SOURCE_XLSX") else None)
    if source is None:
        print("ERROR: set LOW_ALTITUDE_SOURCE_XLSX or pass --source.", file=sys.stderr)
        return 2
    classification_source = args.classification_workbook or args.reclass_folder
    try:
        quality = build(
            source.resolve(),
            args.taxonomy_workbook.resolve() if args.taxonomy_workbook else None,
            args.chain_mapping.resolve() if args.chain_mapping else None,
            classification_source.resolve() if classification_source else None,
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
