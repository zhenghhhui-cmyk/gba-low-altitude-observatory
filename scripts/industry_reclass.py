#!/usr/bin/env python3
"""Load the V3 four-dimension classification results (企业分类成果3) into
per-enterprise records.

The V3 workbook ``企业分类结果.xlsx`` supersedes the earlier ``二次分类成果``
three workbooks. It describes the same 15,742 unique enterprises from four
angles (业态 / 产业关联 / 产业链 / 主体属性) and publishes two calibers side by
side:

* **宽口径 (broad)** — every in-scope enterprise is classified (15,358 = 100%),
  using the official 65-minor catalog. This is the site's default display
  caliber. It is a *descriptive* classification: besides direct business
  evidence it also accepts product-affiliation, registration-template wording
  and industry/name fallbacks, so it must be read with the
  ``宽口径_官方精确对应`` (official-exact match) flag.

* **官方精确对应 (exact)** — the subset of the broad caliber whose
  ``宽口径_官方精确对应`` is ``是`` (6,898 = 44.9%). It is exposed as the
  site's second switchable caliber.

The aggregate builders never re-read the spreadsheet; only codes, city, year and
classification labels leave this module. No identifier, address or business-scope
text is retained.
"""
from __future__ import annotations

import json
import re
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from openpyxl import load_workbook

CITIES = ["广州市", "深圳市", "珠海市", "佛山市", "东莞市", "中山市", "惠州市", "江门市", "肇庆市"]
CHAIN_VALUES = ("上游", "中游", "下游", "横向支撑")
SEGMENT_KEYS = ("制造", "运营服务", "基础设施与信息服务", "配套服务", "维修保障")

# --- subject-attribute dimension (企业主体属性维度, 2025 snapshot) ---
# Provider labels are normalised to stable English keys so the cube builder can
# map them without touching the workbook text again. Values that are not in
# these tables raise ReclassError (never silently treated as 0 / unknown).
SIZE_GROUP_KEYS = {
    "大型": "large", "中型": "medium", "小型": "small", "微型": "micro",
    "-": "unknown", "数据缺失": "unknown", "": "unknown",
}
INSURED_GROUP_KEYS = {
    "0人": "zero", "1—9人": "1_9", "10—99人": "10_99",
    "100—299人": "100_299", "300人及以上": "300plus",
    "数据缺失": "missing", "-": "missing", "": "missing",
}
AGE_GROUP_KEYS = {
    "0—3年": "0_3", "4—5年": "4_5", "6—10年": "6_10", "11年及以上": "11plus",
}
STATUS_GROUP_KEYS = {
    "存续": "active", "在业": "active", "注销": "dereg", "吊销": "revoked",
    "撤销": "cancelled", "其他或未知": "other", "迁出": "other",
}
EXIT_STATUS_GROUPS = {"注销", "吊销", "撤销"}
SIZE_GROUP_ORDER = ("large", "medium", "small", "micro", "unknown")
INSURED_GROUP_ORDER = ("zero", "1_9", "10_99", "100_299", "300plus", "missing")
AGE_GROUP_ORDER = ("0_3", "4_5", "6_10", "11plus")
STATUS_GROUP_ORDER = ("active", "dereg", "revoked", "cancelled", "other")
MAJOR_NAMES = {
    "01": "低空制造业",
    "02": "低空运营业",
    "03": "低空基建与信息服务业",
    "04": "低空配套业",
}

_SPLIT = re.compile(r"[;；]")


class ReclassError(RuntimeError):
    pass


def _clean(value: Any) -> str:
    if value is None:
        return ""
    text = str(value).strip()
    return "" if text.lower() in {"nan", "none", "null", "nat"} else text


def _split_multi(value: Any) -> list[str]:
    """Split a multi-label cell on semicolons only (顿号 is part of names)."""
    text = _clean(value)
    if not text:
        return []
    return [part.strip() for part in _SPLIT.split(text) if part.strip()]


def _group_key(value: Any, table: dict[str, str], field: str, code: str) -> str:
    """Map a provider label to its normalised key; unknown labels are fatal."""
    text = _clean(value).replace("–", "—").replace("−", "—")
    key = table.get(text)
    if key is None:
        raise ReclassError(f"Enterprise {code}: unrecognised {field} label {value!r}.")
    return key


def _exit_year(value: Any, status_group: str, code: str) -> int | None:
    """Year of the exit registration date, only for 注销 / 吊销 / 撤销."""
    if status_group not in {"dereg", "revoked", "cancelled"}:
        return None
    text = _clean(value)
    if not text:
        return None
    match = re.search(r"((?:19|20)\d{2})", text)
    if not match:
        raise ReclassError(f"Enterprise {code}: unparsable exit date {value!r}.")
    year = int(match.group(1))
    if not 1990 <= year <= 2026:
        raise ReclassError(f"Enterprise {code}: exit year {year} out of range.")
    return year


def load_taxonomy(workbook_path: Path) -> dict[str, Any]:
    """Read the 65-minor taxonomy and the V3 chain mapping.

    The taxonomy comes from the ``低空65小类字典`` sheet of the V3 workbook;
    the chain position (上/中/下游 + 横向支撑) comes from the V3 rules
    ``CHAIN_BY_CODE``, exported to ``scripts/chain_by_code_v3.json`` because the
    V3 chain mapping is authoritative and differs from the older 02 workbook.
    """
    if not workbook_path.exists():
        raise ReclassError(f"Classification workbook not found: {workbook_path}")
    chain_map_path = Path(__file__).resolve().parent / "chain_by_code_v3.json"
    if not chain_map_path.exists():
        raise ReclassError(f"Chain mapping not found: {chain_map_path}")
    chain_map = json.loads(chain_map_path.read_text(encoding="utf-8"))

    workbook = load_workbook(workbook_path, read_only=True, data_only=True)
    try:
        sheet = workbook["低空65小类字典"]
        headers = [_clean(value) for value in next(sheet.iter_rows(min_row=1, max_row=1, values_only=True))]
        needed = {"大类代码", "大类名称", "中类代码", "中类名称", "小类代码", "小类名称", "国家文件核心标记"}
        if not needed.issubset(set(headers)):
            raise ReclassError(f"Taxonomy sheet is missing columns: {sorted(needed - set(headers))}")
        index = {name: headers.index(name) for name in needed}

        minors: dict[str, dict[str, Any]] = {}
        majors: dict[str, str] = {}
        middles: dict[str, dict[str, str]] = {}
        for row in sheet.iter_rows(min_row=2, values_only=True):
            code = _clean(row[index["小类代码"]])
            if not code:
                continue
            major_code = _clean(row[index["大类代码"]])
            middle_code = _clean(row[index["中类代码"]])
            core_text = _clean(row[index["国家文件核心标记"]])
            chain = chain_map.get(code, {}).get("chain", "")
            lateral = chain_map.get(code, {}).get("lateral", "否") == "是"
            minors[code] = {
                "code": code,
                "name": _clean(row[index["小类名称"]]),
                "majorCode": major_code,
                "majorName": _clean(row[index["大类名称"]]),
                "middleCode": middle_code,
                "middleName": _clean(row[index["中类名称"]]),
                "isCore": core_text in {"是", "★"} or "★" in core_text,
                "chain": chain,
                "lateralSupport": lateral,
                "lateralType": "",
            }
            majors[major_code] = _clean(row[index["大类名称"]])
            middles[middle_code] = {"code": middle_code, "name": _clean(row[index["中类名称"]]), "majorCode": major_code}
    finally:
        workbook.close()

    if len(minors) != 65:
        raise ReclassError(f"Taxonomy has {len(minors)} minors, expected 65.")

    core_codes = sorted(code for code, item in minors.items() if item["isCore"])
    if len(core_codes) != 36:
        raise ReclassError(f"Taxonomy has {len(core_codes)} core minors, expected 36.")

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
    # --- broad caliber (site default) ---
    broad_labeled: bool
    broad_main_minor: str
    broad_main_major: str
    broad_core: str
    broad_chain: str
    broad_minors: frozenset[str]
    broad_majors: frozenset[str]
    broad_chains: frozenset[str]
    broad_lateral: bool
    broad_exact: bool
    broad_path: str
    broad_role: str
    broad_middle: str
    broad_segment: str
    # --- exact-match caliber (broad ∩ 官方精确对应=是) ---
    exact_labeled: bool
    exact_core: str
    exact_chain: str
    exact_minors: frozenset[str]
    exact_majors: frozenset[str]
    exact_chains: frozenset[str]
    exact_lateral: bool
    exact_path: str
    # --- subject attributes (2025 snapshot; same for both calibers) ---
    size_group: str
    insured_group: str
    age_group: str
    status_group: str
    exit_year: int | None


def load_enterprises(workbook_path: Path, taxonomy: dict[str, Any]) -> dict[str, Any]:
    """Read the V3 four-dimension wide table into normalised records."""
    minor_meta = taxonomy["minors"]
    if not workbook_path.exists():
        raise ReclassError(f"Classification workbook not found: {workbook_path}")

    workbook = load_workbook(workbook_path, read_only=True, data_only=True)
    try:
        sheet = workbook["企业四维分类宽表"]
        header = [_clean(value) for value in next(sheet.iter_rows(min_row=1, max_row=1, values_only=True))]
        needed = [
            "企业ID", "城市", "注册年份", "纳入九市主体", "排除原因",
            "宽口径_主小类", "宽口径_大类代码", "宽口径_核心属性", "宽口径_产业链位置",
            "宽口径_横向支撑", "宽口径_官方精确对应", "宽口径_归类路径", "宽口径_业务角色", "宽口径_次小类",
            # subject-attribute dimension (企业主体属性)
            "参保人数分组", "年龄组_2025", "状态归组", "退出状态日期",
        ]
        # 原始规模 is the provider's own size label; 宽口径_规模分组 carries the same
        # values with 数据缺失 instead of "-". Accept either, require at least one.
        size_col = "原始规模" if "原始规模" in header else ("宽口径_规模分组" if "宽口径_规模分组" in header else None)
        if size_col is None:
            raise ReclassError("Wide table is missing columns: ['原始规模' / '宽口径_规模分组']")
        missing = [name for name in needed if name not in header]
        if missing:
            raise ReclassError(f"Wide table is missing columns: {missing}")
        idx = {name: header.index(name) for name in needed}
        idx["_size"] = header.index(size_col)

        records: list[EnterpriseRecord] = []
        unknown_city: set[str] = set()
        bad_year: list[str] = []
        unknown_minor: set[str] = set()
        excluded_count = 0
        excluded_reasons: dict[str, int] = {}
        group_counts: dict[str, Counter[str]] = {
            "size": Counter(), "insured": Counter(), "age": Counter(), "status": Counter(),
        }

        core_codes = set(taxonomy["coreCodes"])

        for row in sheet.iter_rows(min_row=2, values_only=True):
            code = _clean(row[idx["企业ID"]])
            if not code:
                continue

            in_scope = _clean(row[idx["纳入九市主体"]]) == "是"
            if not in_scope:
                excluded_count += 1
                reason = _clean(row[idx["排除原因"]]) or "未注明"
                excluded_reasons[reason] = excluded_reasons.get(reason, 0) + 1
                continue

            city = _clean(row[idx["城市"]])
            if city not in CITIES:
                unknown_city.add(city)
                continue

            year_text = _clean(row[idx["注册年份"]])
            year_match = re.search(r"(?<!\d)((?:19|20)\d{2})(?!\d)", year_text)
            if not year_match:
                bad_year.append(code)
                continue
            year = int(year_match.group(1))

            main_minor = _clean(row[idx["宽口径_主小类"]])
            if main_minor and main_minor not in minor_meta:
                unknown_minor.add(main_minor)

            broad_minors = frozenset(code_ for code_ in _split_multi(row[idx["宽口径_次小类"]]) if code_)
            broad_minors = broad_minors | ({main_minor} if main_minor else frozenset())
            unknown_minor.update(code_ for code_ in broad_minors if code_ not in minor_meta)

            exact_flag = _clean(row[idx["宽口径_官方精确对应"]]) == "是"
            chain = _clean(row[idx["宽口径_产业链位置"]])
            lateral_flag = _clean(row[idx["宽口径_横向支撑"]]) == "是"
            path = _clean(row[idx["宽口径_归类路径"]])

            broad_majors = frozenset(
                minor_meta[code_]["majorCode"] for code_ in broad_minors if code_ in minor_meta
            )
            broad_chains = frozenset(
                minor_meta[code_]["chain"] for code_ in broad_minors
                if code_ in minor_meta and minor_meta[code_]["chain"] in CHAIN_VALUES
            )

            core_label = _clean(row[idx["宽口径_核心属性"]])
            if core_label == "是":
                broad_core = "核心产业"
            elif core_label == "否":
                broad_core = "非核心产业"
            else:
                broad_core = "待判定"

            main_middle = minor_meta.get(main_minor, {}).get("middleCode", "")
            main_major = _clean(row[idx["宽口径_大类代码"]]).split(" ")[0] if row[idx["宽口径_大类代码"]] else ""
            if not main_major and main_minor in minor_meta:
                main_major = minor_meta[main_minor]["majorCode"]
            if main_major not in MAJOR_NAMES:
                # 兜底：从主小类反推
                main_major = minor_meta.get(main_minor, {}).get("majorCode", "")

            size_group = _group_key(row[idx["_size"]], SIZE_GROUP_KEYS, "原始规模", code)
            insured_group = _group_key(row[idx["参保人数分组"]], INSURED_GROUP_KEYS, "参保人数分组", code)
            age_group = _group_key(row[idx["年龄组_2025"]], AGE_GROUP_KEYS, "年龄组_2025", code)
            raw_status = _clean(row[idx["状态归组"]])
            status_group = _group_key(raw_status, STATUS_GROUP_KEYS, "状态归组", code)
            exit_year = _exit_year(row[idx["退出状态日期"]], status_group, code)
            group_counts["size"][size_group] += 1
            group_counts["insured"][insured_group] += 1
            group_counts["age"][age_group] += 1
            group_counts["status"][status_group] += 1

            records.append(EnterpriseRecord(
                code=code,
                city=city,
                year=year,
                broad_labeled=True,
                broad_main_minor=main_minor,
                broad_main_major=main_major,
                broad_core=broad_core,
                broad_chain=chain if chain in CHAIN_VALUES else "待判定",
                broad_minors=broad_minors,
                broad_majors=broad_majors,
                broad_chains=broad_chains,
                broad_lateral=lateral_flag,
                broad_exact=exact_flag,
                broad_path=path,
                broad_role=_clean(row[idx["宽口径_业务角色"]]),
                broad_middle=main_middle,
                broad_segment="",
                exact_labeled=exact_flag,
                exact_core=broad_core if exact_flag else "待判定",
                exact_chain=chain if exact_flag and chain in CHAIN_VALUES else "待判定",
                exact_minors=broad_minors if exact_flag else frozenset(),
                exact_majors=broad_majors if exact_flag else frozenset(),
                exact_chains=broad_chains if exact_flag else frozenset(),
                exact_lateral=lateral_flag if exact_flag else False,
                exact_path=path if exact_flag else "",
                size_group=size_group,
                insured_group=insured_group,
                age_group=age_group,
                status_group=status_group,
                exit_year=exit_year,
            ))
    finally:
        workbook.close()

    if unknown_city:
        raise ReclassError(f"Wide table has unrecognised cities: {sorted(unknown_city)}")
    if bad_year:
        raise ReclassError(f"{len(bad_year)} enterprises have no parsable registration year.")
    if unknown_minor:
        raise ReclassError(f"Wide table references minor codes outside the 65-code catalog: {sorted(unknown_minor)[:10]}")
    for field, allowed in (
        ("size", SIZE_GROUP_ORDER), ("insured", INSURED_GROUP_ORDER),
        ("age", AGE_GROUP_ORDER), ("status", STATUS_GROUP_ORDER),
    ):
        unexpected = set(group_counts[field]) - set(allowed)
        if unexpected:
            raise ReclassError(f"Subject-attribute field {field} has unexpected groups: {sorted(unexpected)}")
        if sum(group_counts[field].values()) != len(records):
            raise ReclassError(f"Subject-attribute field {field} does not sum to the in-scope count.")
        if sum(group_counts[field][key] for key in allowed) != len(records):
            raise ReclassError(f"Subject-attribute field {field} is not closed over its groups.")

    exact_count = sum(1 for record in records if record.exact_labeled)
    meta = {
        "folder": workbook_path.parent.name,
        "sources": [workbook_path.name],
        "corpusEnterpriseCount": len(records),
        "corpusAllRows": len(records) + excluded_count,
        "excludedCount": excluded_count,
        "excludedReasons": excluded_reasons,
        "labeledBroad": len(records),
        "labeledExact": exact_count,
        "linkedMinorsBroad": int(len(set().union(*(record.broad_minors for record in records)))) if records else 0,
        "linkedMinorsExact": int(len(set().union(*(record.exact_minors for record in records)))) if records else 0,
        "catalogMinors": len(minor_meta),
        "averageLabelsPerLabeledBroad": round(
            sum(len(record.broad_minors) for record in records) / max(1, len(records)), 2
        ),
        "averageLabelsPerLabeledExact": round(
            sum(len(record.exact_minors) for record in records) / max(1, exact_count), 2
        ),
        "exactRatio": round(exact_count / max(1, len(records)), 4),
    }
    return {"records": records, "meta": meta}
