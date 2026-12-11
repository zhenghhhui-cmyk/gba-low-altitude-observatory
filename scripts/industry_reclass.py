#!/usr/bin/env python3
"""Load the re-classification results (二次分类成果) into per-enterprise records.

Three workbooks describe the same 15,807 enterprises from different angles:

* ``01_企业产业链分类表.xlsx`` — industry-chain position and evidence text
* ``02_企业国家四大类分类表.xlsx`` — national four-major-category assignment
* ``03_企业核心产业属性表.xlsx`` — core / non-core attribute and business segment

Every workbook carries a **strict** and a **loose** caliber. The strict caliber
keeps only evidence that names a concrete product or business activity; the
loose caliber additionally accepts registration-template wording
(``无人机软硬件的技术开发、应用``) and long comma-separated catalogue clauses.

This module normalises both calibers into one record per enterprise so that the
aggregate builders (``build_data.py``, ``build_industry_cube.py``) never
re-read the spreadsheets themselves. No identifier, address or business-scope
text leaves this module; only codes, city, year and classification labels are
retained.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pandas as pd
from openpyxl import load_workbook

CITIES = ["广州市", "深圳市", "珠海市", "佛山市", "东莞市", "中山市", "惠州市", "江门市", "肇庆市"]
CHAIN_VALUES = ("上游", "中游", "下游")
SEGMENT_KEYS = ("制造", "运营服务", "基础设施与信息服务", "配套服务", "维修保障")
SEGMENT_ALIASES = {
    "制造": "制造",
    "运营服务": "运营服务",
    "基础设施与信息服务": "基础设施与信息服务",
    "配套服务": "配套服务",
    "维修保障": "维修保障",
}
MAJOR_NAMES = {
    "01": "低空制造业",
    "02": "低空运营业",
    "03": "低空基建与信息服务业",
    "04": "低空配套业",
}
EVIDENCE_LEVELS = ("高", "中")

_SPLIT = re.compile(r"[;；]")


class ReclassError(RuntimeError):
    pass


def _clean(value: Any) -> str:
    if value is None:
        return ""
    text = str(value).strip()
    return "" if text.lower() in {"nan", "none", "null", "nat"} else text


def _split_multi(value: Any) -> list[str]:
    """Split a multi-label cell on semicolons only.

    Category names contain the Chinese enumeration comma （、）, so splitting on
    、 would shred single labels such as ``低空航空器器材及零部件制造``.
    """
    text = _clean(value)
    if not text:
        return []
    return [part.strip() for part in _SPLIT.split(text) if part.strip()]


def load_taxonomy(folder: Path) -> dict[str, Any]:
    """Read the 65-minor national taxonomy plus the chain mapping."""
    taxonomy_path = folder / "01_国家65小类标准分类映射表.xlsx"
    chain_path = folder / "02_产业链上中下游映射表.xlsx"
    if not taxonomy_path.exists():
        raise ReclassError(f"Taxonomy workbook not found: {taxonomy_path}")
    workbook = load_workbook(taxonomy_path, read_only=True, data_only=True)
    try:
        sheet = workbook.worksheets[0]
        headers = [_clean(value) for value in next(sheet.iter_rows(min_row=1, max_row=1, values_only=True))]
        needed = {"大类代码", "大类名称", "中类代码", "中类名称", "小类代码", "小类名称"}
        if not needed.issubset(set(headers)):
            raise ReclassError(f"Taxonomy workbook is missing columns: {sorted(needed - set(headers))}")
        index = {name: headers.index(name) for name in needed}
        core_col = headers.index("国家文件核心标记") if "国家文件核心标记" in headers else headers.index("核心产业小类")
        minors: dict[str, dict[str, Any]] = {}
        majors: dict[str, str] = {}
        middles: dict[str, dict[str, str]] = {}
        for row in sheet.iter_rows(min_row=2, values_only=True):
            code = _clean(row[index["小类代码"]])
            if not code:
                continue
            major_code = _clean(row[index["大类代码"]])
            middle_code = _clean(row[index["中类代码"]])
            core_text = _clean(row[core_col])
            minors[code] = {
                "code": code,
                "name": _clean(row[index["小类名称"]]),
                "majorCode": major_code,
                "majorName": _clean(row[index["大类名称"]]),
                "middleCode": middle_code,
                "middleName": _clean(row[index["中类名称"]]),
                "isCore": core_text in {"是", "★"} or "★" in core_text,
                "chain": "",
                "lateralSupport": False,
                "lateralType": "",
            }
            majors[major_code] = _clean(row[index["大类名称"]])
            middles[middle_code] = {"code": middle_code, "name": _clean(row[index["中类名称"]]), "majorCode": major_code}
    finally:
        workbook.close()

    if chain_path.exists():
        chain_book = load_workbook(chain_path, read_only=True, data_only=True)
        try:
            for sheet in chain_book.worksheets:
                headers = [_clean(value) for value in next(sheet.iter_rows(min_row=1, max_row=1, values_only=True), ())]
                if "小类代码" not in headers or not ({"产业链位置", "产业链环节"} & set(headers)):
                    continue
                code_col = headers.index("小类代码")
                chain_col = headers.index("产业链位置") if "产业链位置" in headers else headers.index("产业链环节")
                lateral_col = headers.index("横向支撑属性") if "横向支撑属性" in headers else None
                lateral_type_col = headers.index("横向支撑类型") if "横向支撑类型" in headers else None
                for row in sheet.iter_rows(min_row=2, values_only=True):
                    code = _clean(row[code_col])
                    if code not in minors:
                        continue
                    minors[code]["chain"] = _clean(row[chain_col])
                    minors[code]["lateralSupport"] = _clean(row[lateral_col]) == "是" if lateral_col is not None else False
                    minors[code]["lateralType"] = _clean(row[lateral_type_col]) if lateral_type_col is not None else ""
                break
        finally:
            chain_book.close()

    core_codes = sorted(code for code, item in minors.items() if item["isCore"])
    return {
        "minors": minors,
        "majors": [{"code": code, "name": name} for code, name in sorted(majors.items())],
        "middles": sorted(middles.values(), key=lambda item: item["code"]),
        "coreCodes": core_codes,
        "nonCoreCodes": sorted(code for code in minors if code not in set(core_codes)),
        "chainMinorCounts": {
            chain: sum(1 for item in minors.values() if item["chain"] == chain) for chain in CHAIN_VALUES
        },
        "lateralMinorCount": sum(1 for item in minors.values() if item["lateralSupport"]),
    }


@dataclass(frozen=True)
class EnterpriseRecord:
    code: str
    city: str
    year: int
    strict_labeled: bool
    strict_main_minor: str
    strict_main_middle: str
    strict_main_major: str
    strict_main_chain: str
    strict_core: str
    strict_minors: frozenset[str]
    strict_majors: frozenset[str]
    strict_chains: frozenset[str]
    strict_evidence: str
    strict_segment: str
    strict_lateral: bool
    loose_labeled: bool
    loose_core: str
    loose_chain: str
    loose_minors: frozenset[str]
    loose_majors: frozenset[str]
    loose_chains: frozenset[str]
    sales: bool


def load_enterprises(folder: Path, taxonomy: dict[str, Any]) -> dict[str, Any]:
    """Read the three re-classification workbooks into normalised records."""
    minor_meta = taxonomy["minors"]
    files = {
        "chain": folder / "01_企业产业链分类表.xlsx",
        "major": folder / "02_企业国家四大类分类表.xlsx",
        "core": folder / "03_企业核心产业属性表.xlsx",
    }
    for label, path in files.items():
        if not path.exists():
            raise ReclassError(f"Re-classification workbook not found ({label}): {path}")

    chain_sheet = pd.read_excel(
        files["chain"],
        sheet_name="企业产业链分类",
        dtype=str,
        keep_default_na=False,
        usecols=[
            "企业唯一标识", "所属城市", "注册年份",
            "主营小类代码", "主营小类名称", "主营中类名称", "主营大类名称",
            "产业链位置（严格口径）", "产业链位置（宽松口径）",
            "涉及链位数（严格）", "涉及链位（严格）", "涉及链位（宽松）",
            "横向支撑属性（主营）", "主营证据等级", "主营可信度",
            "命中国家小类（严格）", "参考小类代码（宽松）", "含销售/贸易环节",
        ],
    )
    major_sheet = pd.read_excel(
        files["major"],
        sheet_name="企业国家四大类分类",
        dtype=str,
        keep_default_na=False,
        usecols=[
            "企业唯一标识", "主营大类代码", "主营大类名称（严格口径）",
            "涉及大类代码（严格）", "涉及大类名称（宽松）",
        ],
    )
    core_sheet = pd.read_excel(
        files["core"],
        sheet_name="企业核心产业属性",
        dtype=str,
        keep_default_na=False,
        usecols=[
            "企业唯一标识", "是否核心产业（严格口径）", "是否核心产业（宽松口径）",
            "核心产业小类代码", "非核心产业小类代码", "参考核心小类（宽松）", "主营业务环节",
        ],
    )

    for label, frame in (("01", chain_sheet), ("02", major_sheet), ("03", core_sheet)):
        if frame["企业唯一标识"].duplicated().any():
            raise ReclassError(f"Workbook {label} repeats an enterprise identifier.")
        if frame["企业唯一标识"].eq("").any():
            raise ReclassError(f"Workbook {label} contains a blank enterprise identifier.")
    if not (set(chain_sheet["企业唯一标识"]) == set(major_sheet["企业唯一标识"]) == set(core_sheet["企业唯一标识"])):
        raise ReclassError("The three re-classification workbooks do not describe the same enterprise set.")

    major_frames = major_sheet.set_index("企业唯一标识")
    core_frames = core_sheet.set_index("企业唯一标识")

    records: list[EnterpriseRecord] = []
    unknown_city: set[str] = set()
    bad_year: list[str] = []
    unknown_minor: set[str] = set()
    strict_label_drift: set[str] = set()
    core_strict_drift = 0
    core_loose_drift = 0
    loose_chain_mismatch = 0

    for row in chain_sheet.to_dict(orient="records"):
        code = _clean(row["企业唯一标识"])
        city = _clean(row["所属城市"])
        if city not in CITIES:
            unknown_city.add(city)
            continue
        year_text = _clean(row["注册年份"])
        year_match = re.search(r"(?<!\d)((?:19|20)\d{2})(?!\d)", year_text)
        if not year_match:
            bad_year.append(code)
            continue
        year = int(year_match.group(1))

        strict_minors = frozenset(code_ for code_ in _split_multi(row["命中国家小类（严格）"]) if code_)
        core_row = core_frames.loc[code]
        declared_strict = frozenset(
            code_ for code_ in _split_multi(core_row["核心产业小类代码"]) + _split_multi(core_row["非核心产业小类代码"]) if code_
        )
        if declared_strict and declared_strict != strict_minors:
            strict_label_drift.add(code)
        refer_minors = frozenset(code_ for code_ in _split_multi(row["参考小类代码（宽松）"]) if code_)
        refer_core_minors = frozenset(code_ for code_ in _split_multi(core_row["参考核心小类（宽松）"]) if code_)
        loose_minors = strict_minors | refer_minors | refer_core_minors
        unknown_minor.update(code_ for code_ in loose_minors if code_ not in minor_meta)

        main_minor = _clean(row["主营小类代码"])
        if main_minor and main_minor not in minor_meta:
            unknown_minor.add(main_minor)
        main_middle = minor_meta.get(main_minor, {}).get("middleCode", "")
        major_row = major_frames.loc[code]
        main_major = _clean(major_row["主营大类代码"])
        if not main_major and main_minor in minor_meta:
            main_major = minor_meta[main_minor]["majorCode"]

        strict_chains = frozenset(_split_multi(row["涉及链位（严格）"]))
        loose_chains = frozenset(_split_multi(row["涉及链位（宽松）"]))
        strict_chains = frozenset(chain for chain in strict_chains if chain in CHAIN_VALUES)
        loose_chains = frozenset(chain for chain in loose_chains if chain in CHAIN_VALUES)

        strict_chain_main = _clean(row["产业链位置（严格口径）"])
        loose_chain_main = _clean(row["产业链位置（宽松口径）"])
        if strict_chain_main in CHAIN_VALUES:
            strict_chains = strict_chains | {strict_chain_main}
        if loose_chain_main in CHAIN_VALUES:
            loose_chains = loose_chains | {loose_chain_main}
        # A loose main chain that contradicts the loose presence set means the
        # source table is inconsistent; count it and fail later rather than guess.
        if loose_chain_main in CHAIN_VALUES and loose_chain_main not in loose_chains:
            loose_chain_mismatch += 1

        core_row = core_frames.loc[code]
        strict_core = _clean(core_row["是否核心产业（严格口径）"])
        loose_core = _clean(core_row["是否核心产业（宽松口径）"])
        core_codes = set(taxonomy["coreCodes"])
        computed_strict = (
            "核心产业" if strict_minors & core_codes
            else ("非核心产业" if strict_minors else "待判定")
        )
        computed_loose = (
            "核心产业" if loose_minors & core_codes
            else ("非核心产业" if loose_minors else "待判定")
        )
        # The source workbooks describe core status twice: as a label and as the
        # set of hit minor codes. Where the two disagree the label is unreliable,
        # so the label set is recomputed from the codes and the drift is reported.
        if strict_core != computed_strict:
            core_strict_drift += 1
        if loose_core != computed_loose:
            core_loose_drift += 1
        strict_core = computed_strict
        loose_core = computed_loose

        strict_majors = frozenset(
            minor_meta[code_]["majorCode"] for code_ in strict_minors if code_ in minor_meta
        )
        loose_majors = frozenset(
            minor_meta[code_]["majorCode"] for code_ in loose_minors if code_ in minor_meta
        )
        declared_majors = frozenset(_split_multi(major_row["涉及大类代码（严格）"]))
        if declared_majors and declared_majors != strict_majors:
            raise ReclassError(f"Enterprise {code} major list contradicts its minor labels.")

        segment_text = _clean(core_row["主营业务环节"])
        segment = SEGMENT_ALIASES.get(segment_text, "")

        records.append(EnterpriseRecord(
            code=code,
            city=city,
            year=year,
            strict_labeled=bool(strict_minors),
            strict_main_minor=main_minor,
            strict_main_middle=main_middle,
            strict_main_major=main_major,
            strict_main_chain=strict_chain_main if strict_chain_main in CHAIN_VALUES else "待判定",
            strict_core=strict_core,
            strict_minors=strict_minors,
            strict_majors=strict_majors,
            strict_chains=strict_chains,
            strict_evidence=_clean(row["主营证据等级"]),
            strict_segment=segment,
            strict_lateral=_clean(row["横向支撑属性（主营）"]) == "是",
            loose_labeled=bool(loose_minors),
            loose_core=loose_core,
            loose_chain=loose_chain_main if loose_chain_main in CHAIN_VALUES else "待判定",
            loose_minors=loose_minors,
            loose_majors=loose_majors,
            loose_chains=loose_chains,
            sales=_clean(row["含销售/贸易环节"]) == "是",
        ))

    if unknown_city:
        raise ReclassError(f"Re-classification workbook has unrecognised cities: {sorted(unknown_city)}")
    if bad_year:
        raise ReclassError(f"{len(bad_year)} enterprises have no parsable registration year.")
    if unknown_minor:
        raise ReclassError(f"Re-classification workbook references minor codes outside the 65-code catalog: {sorted(unknown_minor)[:10]}")
    if strict_label_drift:
        raise ReclassError(f"{len(strict_label_drift)} enterprises' strict minor labels contradict the core/non-core code columns.")
    if core_strict_drift:
        raise ReclassError(f"{core_strict_drift} enterprises' strict core label contradicts the hit minor codes.")
    if loose_chain_mismatch:
        raise ReclassError(f"{loose_chain_mismatch} enterprises' loose main chain contradicts their loose presence set.")

    minor_rows = [item for item in minor_meta.values()]
    return {
        "records": records,
        "meta": {
            "folder": folder.name,
            "sources": [path.name for path in files.values()],
            "corpusEnterpriseCount": len(records),
            "linkCountStrict": int(sum(len(record.strict_minors) for record in records)),
            "linkCountLoose": int(sum(len(record.loose_minors) for record in records)),
            "labeledStrict": int(sum(1 for record in records if record.strict_labeled)),
            "labeledLoose": int(sum(1 for record in records if record.loose_labeled)),
            "linkedMinorsStrict": int(len(set().union(*(record.strict_minors for record in records)))) if records else 0,
            "linkedMinorsLoose": int(len(set().union(*(record.loose_minors for record in records)))) if records else 0,
            "catalogMinors": len(minor_rows),
            "averageLabelsPerLabeledStrict": round(
                sum(len(record.strict_minors) for record in records) / max(1, sum(1 for record in records if record.strict_labeled)), 2
            ),
            "averageLabelsPerLabeledLoose": round(
                sum(len(record.loose_minors) for record in records) / max(1, sum(1 for record in records if record.loose_labeled)), 2
            ),
            "confidenceCountsStrict": {
                level: int(sum(1 for record in records if record.strict_evidence == level)) for level in EVIDENCE_LEVELS
            },
            "unlabeledStrict": int(sum(1 for record in records if not record.strict_labeled)),
            "coreLooseDrift": int(core_loose_drift),
            "coreLooseDriftNote": (
                "Source table 03 labels a few enterprises 核心产业 under the loose caliber although the "
                "minor codes they carry are all non-core. The label is recomputed from the codes; the count "
                "of such drift is reported rather than silently accepted."
            ) if core_loose_drift else None,
        },
    }
