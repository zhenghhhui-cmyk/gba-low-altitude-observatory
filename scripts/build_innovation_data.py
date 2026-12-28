"""Build public/data/innovation/*.json from the 2026-12-28 patent extraction workbook set.

Four workbooks in ``专利提取文件12.28`` are the single source of truth for the
Innovation Output module:

* 企业低空相关专利信息表（2000-2025）.xlsx   — 4,672 low-altitude patents (patent level)
* 企业低空相关创新产出总表（2000-2025）.xlsx — 15,742 enterprises, low-altitude columns
* 企业全部专利信息表（2000-2025）.xlsx       — 65,093 patents, all fields of the first stage
* 企业创新产出总表（2000-2025）.xlsx         — 15,742 enterprises, all-patent columns

Every headline number is recomputed from the detail sheets and reconciled against the
two enterprise tables before anything is written. A single mismatch stops the build
without touching the existing payloads.

Calibers (do not mix them on the page):

* 专利级 — one row per unique application number (4,672 low / 65,093 all).
* 关联级 — one row per (enterprise, patent) link (4,685 low / 65,135 all); the 13 low
  and 42 all-patent co-applied patents are counted once per associated enterprise.
* 发布主口径 = 珠三角九市 (4,643 low / 65,012 all); the 7 non-nine-city enterprises
  (29 low patents: 杭州 28, 合肥 1) stay in the payloads but are excluded from the
  nine-city charts and rankings.

Run:
    python scripts/build_innovation_data.py
    python scripts/build_innovation_data.py --source-dir "D:/path/to/专利提取文件12.28"
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_DIR = ROOT / "public" / "data" / "innovation"

DEFAULT_SOURCE_DIR = Path(
    "D:/huihui/Documents/低空经济产业研究/低空数据库/专利提取文件12.28"
)

SCRIPT_VERSION = "2.0.0"
DATA_VERSION = "2026-12-28-V2"

FILES = {
    "lowPatents": "企业低空相关专利信息表（2000-2025）.xlsx",
    "lowEnterprises": "企业低空相关创新产出总表（2000-2025）.xlsx",
    "allPatents": "企业全部专利信息表（2000-2025）.xlsx",
    "allEnterprises": "企业创新产出总表（2000-2025）.xlsx",
}

# Short city names are used everywhere in the payloads; the map page appends 市.
CITIES = ["广州", "深圳", "珠海", "佛山", "东莞", "中山", "惠州", "江门", "肇庆"]
NON_NINE_CITIES = ["杭州", "合肥", "韶关", "湘潭", "武汉", "云浮", "清远"]

LEVELS = {"核心低空技术": "核心", "低空支撑技术": "支撑"}
PATENT_TYPES = ["发明申请", "发明授权", "实用新型"]
MAJORS = ["飞行器技术", "运行与支撑技术", "任务应用技术"]
TECH_RULE_VERSION = "LOWALT-TECH-1.0"
IDENTIFICATION_METHOD = "组合文本证据及IPC/CPC候选辅助"
VERIFICATION_STATUS = "规则分级"

# Hard reconciliation figures (the stated research design for the 12.28 extract).
EXPECTED = {
    # low-altitude patents, full scope, patent level
    "lowPatents": 4672,
    "lowCore": 2904,
    "lowSupport": 1768,
    "lowInvApply": 1509,
    "lowInvGrant": 854,
    "lowUtility": 2309,
    "lowInvention": 2363,
    "lowGranted": 3260,
    "lowNotGranted": 1412,
    "lowIpcHit": 3704,
    "lowIpcMiss": 968,
    "lowFly": 2904,
    "lowRun": 953,
    "lowTask": 815,
    "lowDoublePatents": 13,
    "lowOtherTagPatents": 2082,
    "lowOtherTagLabels": 2827,
    # low-altitude links, full scope
    "lowLinks": 4685,
    "lowCoreLinks": 2908,
    "lowSupportLinks": 1777,
    "lowInventionLinks": 2376,
    "lowUtilityLinks": 2309,
    "lowFlyLinks": 2908,
    "lowRunLinks": 958,
    "lowTaskLinks": 819,
    "lowEnterprises": 643,
    "lowEnterprisesWithCore": 475,
    # nine-city scope
    "lowPatentsNine": 4643,
    "lowCoreNine": 2899,
    "lowSupportNine": 1744,
    "lowInvApplyNine": 1502,
    "lowInvGrantNine": 848,
    "lowUtilityNine": 2293,
    "lowGrantedNine": 3238,
    "lowIpcHitNine": 3683,
    "lowLinksNine": 4656,
    "lowCoreLinksNine": 2903,
    "lowSupportLinksNine": 1753,
    "lowEnterprisesNine": 641,
    "lowEnterprisesWithCoreNine": 473,
    # all patents, full scope
    "allPatents": 65093,
    "allLinks": 65135,
    "allPatentEnterprises": 2094,
    "allDoublePatents": 42,
    "allInvApply": 19026,
    "allInvGrant": 10124,
    "allUtility": 25190,
    "allDesign": 10753,
    "allInvention": 29150,
    "allGranted": 47593,
    "allInventionLinks": 29192,
    "allGrantedLinks": 47635,
    "allInvGrantedLinks": 11709,
    # nine-city all patents
    "allPatentsNine": 65012,
    "allLinksNine": 65054,
    "allInvApplyNine": 19007,
    "allInvGrantNine": 10111,
    "allUtilityNine": 25144,
    "allDesignNine": 10750,
    "allGrantedNine": 47572,
    "allInventionLinksNine": 29160,
    "allInvGrantedLinksNine": 11695,
    "allPatentEnterprisesNine": 2090,
    # enterprise roster
    "enterprises": 15742,
    "enterprisesNine": 15735,
    "enterprisesNonNine": 7,
    "allNonNinePatents": 81,
    "lowNonNinePatents": 29,
    # excluded / pending counts (documented in the 说明 sheets, never added to totals)
    "bPendingLowLinks": 569,
    "bPendingAllLinks": 16147,
    "techCPending": 12925,
}

CITY_LOW = {"深圳": 2738, "广州": 1196, "珠海": 311, "佛山": 160, "东莞": 107, "中山": 68, "惠州": 44, "江门": 17, "肇庆": 2}
CITY_ALL = {"广州": 16321, "深圳": 39008, "珠海": 2413, "佛山": 2116, "东莞": 2906, "中山": 376, "惠州": 1691, "江门": 74, "肇庆": 107}

MINOR_COUNTS = {
    "整机及构型": 1382,
    "巡检测绘及植保": 713,
    "飞行推进": 594,
    "检测监测和应急保障": 440,
    "航空电子与机载装置": 377,
    "姿态和航迹控制": 360,
    "起降机巢与地勤": 245,
    "链路和协同感知": 202,
    "机载供能": 130,
    "低空运输系统": 102,
    "定位与避障": 61,
    "适航材料和结构件": 51,
    "低空交通与空域管理": 15,
}

OTHER_TAG_COUNTS = {
    "01.02.01": 682,
    "02.05.01": 474,
    "01.01.01": 460,
    "01.03.01": 297,
    "01.02.02": 200,
    "01.04.01": 167,
    "03.01.01": 141,
    "03.02.01": 136,
    "02.01.01": 116,
    "02.03.01": 56,
    "01.03.02": 49,
    "02.02.01": 38,
    "02.04.01": 11,
}

CITY_PAIR_TOTALS_ALL = {"深圳": 40, "广州": 1, "佛山": 1}
CITY_PAIR_TOTALS_LOW = {"深圳": 12, "佛山": 1}

ATTR_ORDER = {
    "scale": ["大型", "中型", "小型", "微型"],
    "status": ["存续", "在业", "注销", "吊销", "撤销", "除名", "歇业", "迁出"],
    "four": ["低空制造业", "低空运营业", "低空配套业", "低空基建与信息服务业"],
    "chain": ["上游", "中游", "下游"],
}
MISSING_LABELS = {"未标注", "待判定"}

# Columns read from each sheet. Long text columns are only read for low patents.
LOW_PATENT_COLUMNS = [
    "专利名称", "申请号", "专利类型", "申请日", "申请年份", "公开公告号", "公开公告日",
    "授权公告号", "授权公告日", "是否已授权", "当前权利人", "申请人", "申请人城市", "发明人",
    "IPC分类号", "IPC主分类号", "摘要", "主权项", "关联企业", "关联企业所属城市", "关联企业数",
    "低空技术等级", "技术大类", "技术中类", "技术小类", "主技术类别编号", "其他低空技术标签",
    "IPC命中标识", "识别方法", "核验状态", "分类理由", "低空识别依据", "技术规则版本",
]
ALL_PATENT_COLUMNS = [
    "专利名称", "申请号", "申请年份", "专利类型", "是否已授权", "IPC主分类号",
    "关联企业", "关联企业所属城市", "关联企业数",
]
LOW_ENTERPRISE_COLUMNS = [
    "企业名称", "所属城市", "是否珠三角九市", "注册年份", "企业状态", "一级行业",
    "产业链环节", "四大产业分类", "全部专利数", "低空相关专利数", "核心低空技术专利数",
    "低空支撑技术专利数", "低空发明专利数", "低空实用新型专利数", "飞行器技术专利数",
    "运行与支撑技术专利数", "任务应用技术专利数", "最早低空专利申请年份", "最近低空专利申请年份",
    "B类待复核低空专利数", "统一社会信用代码",
]
ALL_ENTERPRISE_COLUMNS = [
    "企业名称", "所属城市", "是否珠三角九市", "注册年份", "企业状态", "一级行业", "企业规模",
    "产业链环节", "四大产业分类", "专利申请总量", "发明专利申请量", "实用新型专利申请量",
    "外观设计专利申请量", "已获授权专利数", "发明专利授权数", "有专利申请的年份数",
    "最早申请年份", "最近申请年份", "B类待复核专利数", "统一社会信用代码",
]

SHARD_TARGET_BYTES = 900_000
SHARD_MAX_BYTES = 1_000_000
PATENTS_MAX_BYTES = 1_500_000
JSON_MAX_BYTES = 2_000_000

CHECKS: list[tuple[str, Any]] = []


class BuildError(RuntimeError):
    """Raised when the workbooks contradict the stated research design."""


def fail(message: str) -> None:
    print(f"[FAIL] {message}", file=sys.stderr)
    raise SystemExit(1)


def cell(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def integer(value: Any, field: str, default: int | None = 0) -> int:
    text = cell(value)
    if not text:
        if default is None:
            raise BuildError(f"字段 {field} 为空，不能作为整数")
        return default
    try:
        return int(round(float(text)))
    except ValueError as error:
        raise BuildError(f"字段 {field} 无法解析为整数：{text!r}") from error


def decimal(value: Any, field: str) -> float:
    text = cell(value)
    if not text:
        return 0.0
    try:
        return float(text)
    except ValueError as error:
        raise BuildError(f"字段 {field} 无法解析为数值：{text!r}") from error


def split_multi(value: Any) -> list[str]:
    """Split on half/full-width semicolons only; never on commas or 、."""
    text = cell(value)
    if not text:
        return []
    return [part.strip() for part in re.split(r"[;；]", text) if part.strip()]


def norm_city(value: Any) -> str:
    name = cell(value)
    return name[:-1] if name.endswith("市") else name


def check(label: str, actual: Any, expected: Any) -> None:
    if actual != expected:
        raise BuildError(f"{label} 实际 {actual!r}，与口径应得 {expected!r} 不一致")
    CHECKS.append((label, actual))
    print(f"  ok  {label}: {actual}")


def confirm(label: str, condition: bool, detail: str = "") -> None:
    if not condition:
        raise BuildError(f"{label} 未通过{('：' + detail) if detail else ''}")
    CHECKS.append((label, True))
    print(f"  ok  {label}{(' · ' + detail) if detail else ''}")


def stream_table(path: Path, keep: list[str]) -> Iterator[dict[str, Any]]:
    workbook = openpyxl.load_workbook(path, read_only=True, data_only=True)
    try:
        if len(workbook.worksheets) < 2:
            raise BuildError(f"{path.name} 缺少说明工作表")
        sheet = workbook.worksheets[0]
        rows = sheet.iter_rows(values_only=True)
        header = next(rows, None)
        if header is None:
            raise BuildError(f"{path.name} 第一个工作表为空")
        header_cells = [cell(value) for value in header]
        missing = [column for column in keep if column not in header_cells]
        if missing:
            raise BuildError(f"{path.name} 缺少列：{'、'.join(missing)}")
        indexes = [header_cells.index(column) for column in keep]
        for row in rows:
            record = {column: (row[index] if index < len(row) else None) for column, index in zip(keep, indexes)}
            if not any(cell(value) for value in record.values()):
                continue
            yield record
    finally:
        workbook.close()


def read_table(path: Path, keep: list[str]) -> list[dict[str, Any]]:
    return list(stream_table(path, keep))


def read_sheet_row_count(path: Path) -> tuple[int, str]:
    workbook = openpyxl.load_workbook(path, read_only=True, data_only=True)
    try:
        sheet = workbook.worksheets[0]
        return max(sheet.max_row - 1, 0), sheet.title
    finally:
        workbook.close()


def file_meta(key: str, path: Path, rows: int, sheet: str) -> dict[str, Any]:
    return {
        "key": key,
        "fileName": path.name,
        "sheet": sheet,
        "rows": rows,
        "bytes": path.stat().st_size,
        "lastModified": datetime.fromtimestamp(path.stat().st_mtime).astimezone().isoformat(timespec="seconds"),
    }


def sorted_counter(counter: Counter, order: list[str] | None = None) -> list[dict[str, Any]]:
    """Counts as [{name, count}], missing labels last; optional fixed display order."""
    keys = [key for key in (order or []) if key in counter]
    keys += [key for key in counter if key not in keys]
    if order is None:
        keys.sort(key=lambda key: (key in MISSING_LABELS, -counter[key], key))
    elif not order:
        keys.sort(key=lambda key: -counter[key])
    return [{"name": key, "count": counter[key]} for key in keys]


def build_low_patents(raw_rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Normalise the low-altitude patent sheet and build the technology catalogue."""
    print("[2/5] 解析低空技术专利明细并建立技术分类字典")
    code_map: dict[str, dict[str, str]] = {}
    records: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for raw in raw_rows:
        app_no = cell(raw["申请号"])
        if not app_no:
            raise BuildError("低空专利明细存在空申请号")
        if app_no in seen_ids:
            raise BuildError(f"低空专利明细出现重复申请号：{app_no}")
        seen_ids.add(app_no)

        level_raw = cell(raw["低空技术等级"])
        level = LEVELS.get(level_raw)
        if level is None:
            raise BuildError(f"{app_no} 出现未知低空技术等级：{level_raw}")
        patent_type = cell(raw["专利类型"])
        if patent_type not in PATENT_TYPES:
            raise BuildError(f"{app_no} 出现未预期专利类型：{patent_type}")
        year = integer(raw["申请年份"], "申请年份")
        if not 2000 <= year <= 2025:
            raise BuildError(f"{app_no} 申请年份越界：{year}")

        city_parts = [norm_city(part) for part in split_multi(raw["关联企业所属城市"])]
        if not city_parts:
            raise BuildError(f"{app_no} 没有关联企业所属城市")
        if len(set(city_parts)) != 1:
            raise BuildError(f"{app_no} 关联企业跨城市：{city_parts}")
        city = city_parts[0]

        enterprises = split_multi(raw["关联企业"])
        link_count = integer(raw["关联企业数"], "关联企业数")
        if link_count not in (1, 2) or link_count != len(enterprises):
            raise BuildError(f"{app_no} 关联企业数与关联企业列表不一致：{link_count} / {enterprises}")
        if len(city_parts) != link_count:
            raise BuildError(f"{app_no} 关联企业所属城市数量与关联企业数不一致")

        code = cell(raw["主技术类别编号"])
        major = cell(raw["技术大类"])
        mid = cell(raw["技术中类"])
        minor = cell(raw["技术小类"])
        combo = {"major": major, "mid": mid, "minor": minor}
        if code in code_map and code_map[code] != combo:
            raise BuildError(f"技术分类编号 {code} 对应了多个口径：{code_map[code]} / {combo}")
        code_map[code] = combo
        if major not in MAJORS:
            raise BuildError(f"{app_no} 技术大类未预期：{major}")

        other_codes: list[str] = []
        other_names: list[tuple[str, str]] = []
        for part in split_multi(raw["其他低空技术标签"]):
            match = re.match(r"^(\d{2}\.\d{2}\.\d{2})\s+(.+)$", part)
            if not match:
                raise BuildError(f"{app_no} 其他低空技术标签无法解析：{part!r}")
            tag_code, tag_name = match.group(1), match.group(2).strip()
            other_codes.append(tag_code)
            other_names.append((tag_code, tag_name))

        records.append({
            "id": app_no,
            "name": cell(raw["专利名称"]),
            "type": patent_type,
            "applyDate": cell(raw["申请日"]),
            "year": year,
            "pubNo": cell(raw["公开公告号"]),
            "pubDate": cell(raw["公开公告日"]),
            "grantNo": cell(raw["授权公告号"]),
            "grantDate": cell(raw["授权公告日"]),
            "granted": cell(raw["是否已授权"]) == "是",
            "owner": cell(raw["当前权利人"]),
            "applicant": cell(raw["申请人"]),
            "applicantCity": cell(raw["申请人城市"]),
            "inventors": cell(raw["发明人"]),
            "ipcAll": cell(raw["IPC分类号"]),
            "ipcPrimary": cell(raw["IPC主分类号"]),
            "abstract": cell(raw["摘要"]),
            "claims": cell(raw["主权项"]),
            "enterprises": enterprises,
            "links": link_count,
            "city": city,
            "nine": city in CITIES,
            "level": level,
            "code": code,
            "major": major,
            "mid": mid,
            "minor": minor,
            "otherCodes": other_codes,
            "otherNames": other_names,
            "ipcHit": cell(raw["IPC命中标识"]) == "是",
            "method": cell(raw["识别方法"]),
            "verification": cell(raw["核验状态"]),
            "ruleVersion": cell(raw["技术规则版本"]),
            "reason": cell(raw["分类理由"]),
            "evidence": cell(raw["低空识别依据"]),
        })

    confirm("低空专利申请号唯一", len(records) == len(seen_ids))
    check("低空专利（专利级）", len(records), EXPECTED["lowPatents"])
    confirm("低空专利无外观设计", all(item["type"] != "外观设计" for item in records))
    confirm("低空技术方法/核验/规则版本一致",
            {item["method"] for item in records} == {IDENTIFICATION_METHOD}
            and {item["verification"] for item in records} == {VERIFICATION_STATUS}
            and {item["ruleVersion"] for item in records} == {TECH_RULE_VERSION})

    check("技术大类 3 个", sorted({item["major"] for item in records}), sorted(MAJORS))
    check("技术中类 11 个", len({item["mid"] for item in records}), 11)
    check("技术小类 13 个", len({item["minor"] for item in records}), 13)
    check("技术分类编号 13 个", len(code_map), 13)
    minor_counts = Counter(item["minor"] for item in records)
    for minor, expected in MINOR_COUNTS.items():
        check(f"小类 {minor}", minor_counts[minor], expected)
    check("小类合计", sum(minor_counts.values()), EXPECTED["lowPatents"])
    mid_to_major: dict[str, set[str]] = defaultdict(set)
    for combo in code_map.values():
        mid_to_major[combo["mid"]].add(combo["major"])
    confirm("每个技术中类只归属一个技术大类", all(len(value) == 1 for value in mid_to_major.values()))

    # Validate other tags against the main catalogue.
    other_counter: Counter[str] = Counter()
    tag_row = 0
    for record in records:
        if record["otherCodes"]:
            tag_row += 1
        for (tag_code, tag_name) in record["otherNames"]:
            if tag_code not in code_map:
                raise BuildError(f"{record['id']} 其他标签编号不在目录：{tag_code}")
            if code_map[tag_code]["minor"] != tag_name:
                raise BuildError(f"{record['id']} 其他标签名称与目录不符：{tag_code} {tag_name}")
            other_counter[tag_code] += 1
    check("含其他低空技术标签的专利", tag_row, EXPECTED["lowOtherTagPatents"])
    check("其他低空技术标签条数", sum(other_counter.values()), EXPECTED["lowOtherTagLabels"])
    for tag_code, expected in OTHER_TAG_COUNTS.items():
        check(f"其他标签 {tag_code} {code_map[tag_code]['minor']}", other_counter[tag_code], expected)

    # Patent-level identities.
    level_counts = Counter(item["level"] for item in records)
    check("低空等级 核心（专利级）", level_counts["核心"], EXPECTED["lowCore"])
    check("低空等级 支撑（专利级）", level_counts["支撑"], EXPECTED["lowSupport"])
    type_counts = Counter(item["type"] for item in records)
    check("低空类型 发明申请（专利级）", type_counts["发明申请"], EXPECTED["lowInvApply"])
    check("低空类型 发明授权（专利级）", type_counts["发明授权"], EXPECTED["lowInvGrant"])
    check("低空类型 实用新型（专利级）", type_counts["实用新型"], EXPECTED["lowUtility"])
    check("低空类型 外观设计（专利级）", type_counts["外观设计"], 0)
    check("低空类型合计", sum(type_counts.values()), EXPECTED["lowPatents"])
    granted_counts = Counter("是" if item["granted"] else "否" for item in records)
    check("低空已授权（专利级）", granted_counts["是"], EXPECTED["lowGranted"])
    check("低空未授权（专利级）", granted_counts["否"], EXPECTED["lowNotGranted"])
    ipc_counts = Counter("是" if item["ipcHit"] else "否" for item in records)
    check("低空 IPC 命中（专利级）", ipc_counts["是"], EXPECTED["lowIpcHit"])
    check("低空 IPC 未命中（专利级）", ipc_counts["否"], EXPECTED["lowIpcMiss"])
    major_counts = Counter(item["major"] for item in records)
    check("飞行器技术（专利级）", major_counts["飞行器技术"], EXPECTED["lowFly"])
    check("运行与支撑技术（专利级）", major_counts["运行与支撑技术"], EXPECTED["lowRun"])
    check("任务应用技术（专利级）", major_counts["任务应用技术"], EXPECTED["lowTask"])
    check("低空专利年份起点", min(item["year"] for item in records), 2009)
    check("低空专利年份终点", max(item["year"] for item in records), 2025)

    # Link-level expansion (a co-applied patent counts once per associated enterprise).
    link_level = Counter()
    link_type = Counter()
    link_major = Counter()
    link_granted = Counter()
    link_ipc = Counter()
    for item in records:
        for _ in range(item["links"]):
            link_level[item["level"]] += 1
            link_type[item["type"]] += 1
            link_major[item["major"]] += 1
            link_granted["是" if item["granted"] else "否"] += 1
            link_ipc["是" if item["ipcHit"] else "否"] += 1
    check("企业—专利关联（低空，关联级）", sum(link_type.values()), EXPECTED["lowLinks"])
    check("核心（关联级）", link_level["核心"], EXPECTED["lowCoreLinks"])
    check("支撑（关联级）", link_level["支撑"], EXPECTED["lowSupportLinks"])
    check("发明（关联级）", link_type["发明申请"] + link_type["发明授权"], EXPECTED["lowInventionLinks"])
    check("实用新型（关联级）", link_type["实用新型"], EXPECTED["lowUtilityLinks"])
    check("飞行器技术（关联级）", link_major["飞行器技术"], EXPECTED["lowFlyLinks"])
    check("运行与支撑技术（关联级）", link_major["运行与支撑技术"], EXPECTED["lowRunLinks"])
    check("任务应用技术（关联级）", link_major["任务应用技术"], EXPECTED["lowTaskLinks"])

    double_patents = [item for item in records if item["links"] == 2]
    check("双企业共同关联低空专利", len(double_patents), EXPECTED["lowDoublePatents"])
    check("双企业专利差额 = 关联 - 专利", EXPECTED["lowLinks"] - EXPECTED["lowPatents"], EXPECTED["lowDoublePatents"])
    check("核心 + 支撑 = 低空（专利级）", EXPECTED["lowCore"] + EXPECTED["lowSupport"], EXPECTED["lowPatents"])
    check("核心 + 支撑 = 低空（关联级）", EXPECTED["lowCoreLinks"] + EXPECTED["lowSupportLinks"], EXPECTED["lowLinks"])
    check("三类专利之和 = 低空（专利级）", sum(type_counts.values()), EXPECTED["lowPatents"])
    check("三大技术大类之和 = 低空（专利级）", sum(major_counts.values()), EXPECTED["lowPatents"])

    city_counter = Counter(item["city"] for item in records)
    for city in CITIES:
        check(f"{city} 低空专利（专利级）", city_counter[city], CITY_LOW[city])
    nine_total = sum(city_counter[city] for city in CITIES)
    check("九市低空专利合计", nine_total, EXPECTED["lowPatentsNine"])
    non_nine_cities = sorted(set(city_counter) - set(CITIES))
    confirm("非九市低空专利城市仅为杭州、合肥", non_nine_cities == ["合肥", "杭州"], "、".join(non_nine_cities))
    check("杭州低空专利", city_counter["杭州"], 28)
    check("合肥低空专利", city_counter["合肥"], 1)
    check("非九市低空专利合计", city_counter["杭州"] + city_counter["合肥"], EXPECTED["lowNonNinePatents"])

    return {
        "records": records,
        "code_map": code_map,
        "otherCounter": other_counter,
        "link_type": link_type,
        "link_level": link_level,
        "link_major": link_major,
        "link_granted": link_granted,
        "link_ipc": link_ipc,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the Innovation Output JSON payloads.")
    parser.add_argument("--source-dir", default=str(DEFAULT_SOURCE_DIR), help="Directory with the four 12.28 workbooks.")
    parser.add_argument("--output", default=str(PUBLIC_DIR), help="Output directory for the JSON payloads.")
    args = parser.parse_args()

    source_dir = Path(args.source_dir)
    output_dir = Path(args.output)
    paths = {key: source_dir / name for key, name in FILES.items()}
    for path in paths.values():
        if not path.exists():
            fail(f"数据源文件不存在：{path}")

    print("[1/5] 读取四个源工作簿")
    sheet_info = {}
    for key, path in paths.items():
        rows, title = read_sheet_row_count(path)
        sheet_info[key] = (rows, title)
        print(f"  {key}: {path.name} · {rows} 行 · sheet「{title}」")

    low_raw = read_table(paths["lowPatents"], LOW_PATENT_COLUMNS)
    low_ent_raw = read_table(paths["lowEnterprises"], LOW_ENTERPRISE_COLUMNS)
    all_ent_raw = read_table(paths["allEnterprises"], ALL_ENTERPRISE_COLUMNS)
    check("低空专利明细工作表行数", len(low_raw), EXPECTED["lowPatents"])
    check("企业低空产出总表行数", len(low_ent_raw), EXPECTED["enterprises"])
    check("企业创新产出总表行数", len(all_ent_raw), EXPECTED["enterprises"])

    low_data = build_low_patents(low_raw)
    records = low_data["records"]
    code_map = low_data["code_map"]

    # ---- stream the full-patent sheet and reconcile the subset -------------
    print("[3/5] 读取全部专利明细（65,093 行）并核对低空子集与逐家口径")
    low_by_id = {item["id"]: item for item in records}
    all_ids: set[str] = set()
    all_city_counter: Counter[str] = Counter()
    all_year_type_nine: dict[int, Counter[str]] = defaultdict(Counter)
    all_city_year_nine: dict[str, Counter[int]] = {city: Counter() for city in CITIES}
    per_name_all: dict[str, Counter[str]] = defaultdict(Counter)
    all_double_rows: list[dict[str, Any]] = []
    all_double_city_counter: Counter[str] = Counter()
    subset_checked = 0
    all_links_total = 0
    all_type_total: Counter[str] = Counter()
    all_granted_total = Counter()

    for raw in stream_table(paths["allPatents"], ALL_PATENT_COLUMNS):
        app_no = cell(raw["申请号"])
        if not app_no:
            raise BuildError("全部专利明细存在空申请号")
        if app_no in all_ids:
            raise BuildError(f"全部专利明细出现重复申请号：{app_no}")
        all_ids.add(app_no)

        patent_type = cell(raw["专利类型"])
        year = integer(raw["申请年份"], "申请年份")
        if year < 2000 or year > 2025:
            raise BuildError(f"{app_no} 申请年份越界：{year}")
        granted = cell(raw["是否已授权"]) == "是"
        ipc_primary = cell(raw["IPC主分类号"])
        enterprises = split_multi(raw["关联企业"])
        link_count = integer(raw["关联企业数"], "关联企业数")
        if link_count != len(enterprises) or link_count not in (1, 2):
            raise BuildError(f"{app_no} 关联企业数与列表不一致：{link_count} / {enterprises}")
        city_parts = [norm_city(part) for part in split_multi(raw["关联企业所属城市"])]
        if len(city_parts) != link_count or len(set(city_parts)) != 1:
            raise BuildError(f"{app_no} 关联企业所属城市异常：{city_parts}")
        city = city_parts[0]
        nine = city in CITIES

        all_type_total[patent_type] += 1
        all_granted_total["是" if granted else "否"] += 1
        all_city_counter[city] += 1
        all_links_total += link_count
        if nine:
            all_year_type_nine[year][patent_type] += 1
            all_city_year_nine[city][year] += 1

        for name in enterprises:
            bucket = per_name_all[name]
            bucket["total"] += 1
            bucket["type:" + patent_type] += 1
            if granted:
                bucket["granted"] += 1
                if patent_type in ("发明申请", "发明授权"):
                    bucket["invGranted"] += 1

        if link_count == 2:
            all_double_rows.append({
                "id": app_no, "name": cell(raw["专利名称"]), "year": year, "city": city,
                "enterprises": enterprises,
            })
            all_double_city_counter[city] += 1

        if app_no in low_by_id:
            low_item = low_by_id[app_no]
            if (low_item["year"], low_item["type"], low_item["granted"], low_item["enterprises"], low_item["city"], low_item["ipcPrimary"]) != (
                year, patent_type, granted, enterprises, city, ipc_primary
            ):
                raise BuildError(f"{app_no} 在低空专利表与全部专利表中的著录项不一致")
            subset_checked += 1

    check("全部专利唯一申请号", len(all_ids), EXPECTED["allPatents"])
    check("低空专利全部包含于全部专利表", subset_checked, EXPECTED["lowPatents"])
    check("全部专利—企业关联（关联级）", all_links_total, EXPECTED["allLinks"])
    check("全部专利 发明申请", all_type_total["发明申请"], EXPECTED["allInvApply"])
    check("全部专利 发明授权", all_type_total["发明授权"], EXPECTED["allInvGrant"])
    check("全部专利 实用新型", all_type_total["实用新型"], EXPECTED["allUtility"])
    check("全部专利 外观设计", all_type_total["外观设计"], EXPECTED["allDesign"])
    check("全部专利 发明合计", all_type_total["发明申请"] + all_type_total["发明授权"], EXPECTED["allInvention"])
    check("全部专利 已授权", all_granted_total["是"], EXPECTED["allGranted"])
    check("全部专利 未授权", all_granted_total["否"], EXPECTED["allPatents"] - EXPECTED["allGranted"])
    check("双企业共同关联全部专利", len(all_double_rows), EXPECTED["allDoublePatents"])
    check("双企业专利差额 = 关联 - 专利", EXPECTED["allLinks"] - EXPECTED["allPatents"], EXPECTED["allDoublePatents"])
    for city in CITIES:
        check(f"{city} 全部专利（专利级）", all_city_counter[city], CITY_ALL[city])
    check("九市全部专利合计", sum(all_city_counter[city] for city in CITIES), EXPECTED["allPatentsNine"])
    check("非九市全部专利合计", sum(all_city_counter[city] for city in all_city_counter if city not in CITIES), EXPECTED["allNonNinePatents"])
    confirm("非九市全部专利城市仅为杭州、韶关、合肥、湘潭",
            {city: all_city_counter[city] for city in all_city_counter if city not in CITIES} == {"杭州": 69, "韶关": 6, "合肥": 5, "湘潭": 1})

    # ---- enterprise tables --------------------------------------------------
    print("[4/5] 核对两张企业总表并逐家对账")
    check("低空产出表企业数", len(low_ent_raw), EXPECTED["enterprises"])
    check("创新产出表企业数", len(all_ent_raw), EXPECTED["enterprises"])
    all_by_code = {}
    for row in all_ent_raw:
        code = cell(row["统一社会信用代码"])
        if not code:
            raise BuildError("企业创新产出总表存在空统一社会信用代码")
        if code in all_by_code:
            raise BuildError(f"企业创新产出总表统一社会信用代码重复：{code}")
        all_by_code[code] = row
    check("企业信用代码唯一", len(all_by_code), EXPECTED["enterprises"])

    name_to_codes: dict[str, list[str]] = defaultdict(list)
    code_to_name: dict[str, str] = {}
    for row in low_ent_raw:
        code = cell(row["统一社会信用代码"])
        name = cell(row["企业名称"])
        counterpart = all_by_code.get(code)
        if counterpart is None:
            raise BuildError(f"低空产出表企业不在创新产出表：{name}")
        if cell(counterpart["企业名称"]) != name:
            raise BuildError(f"两张企业表企业名称不一致：{code} {name} / {cell(counterpart['企业名称'])}")
        for field in ("所属城市", "是否珠三角九市", "注册年份", "企业状态", "一级行业", "产业链环节", "四大产业分类"):
            if cell(row[field]) != cell(counterpart[field]):
                raise BuildError(f"两张企业表 {field} 不一致：{name} {cell(row[field])} / {cell(counterpart[field])}")
        name_to_codes[name].append(code)
        code_to_name[code] = name
    confirm("两张企业表逐行属性一致（15,742 家 × 7 字段）", True)

    low_ent_by_code = {cell(row["统一社会信用代码"]): row for row in low_ent_raw}
    confirm("两张企业表信用代码集合一致", set(low_ent_by_code) == set(all_by_code))

    # Per-firm reconciliation against the two detail sheets.
    per_name_low: dict[str, Counter[str]] = defaultdict(Counter)
    for item in records:
        for name in item["enterprises"]:
            bucket = per_name_low[name]
            bucket["low"] += 1
            bucket[item["level"]] += 1
            bucket["type:" + item["type"]] += 1
            bucket["major:" + item["major"]] += 1

    for name, codes in name_to_codes.items():
        low_bucket = per_name_low.get(name, Counter())
        all_bucket = per_name_all.get(name, Counter())
        if len(codes) > 1:
            if sum(all_bucket.values()) > 0 or low_bucket["low"] > 0:
                raise BuildError(f"重名企业出现专利记录，无法按名称对账：{name}")
            continue
        code = codes[0]
        low_row = low_ent_by_code[code]
        all_row = all_by_code[code]
        pairs_low = [
            (name, "低空相关专利数", integer(low_row["低空相关专利数"], "低空相关专利数"), low_bucket["low"]),
            (name, "核心低空技术专利数", integer(low_row["核心低空技术专利数"], "核心低空技术专利数"), low_bucket["核心"]),
            (name, "低空支撑技术专利数", integer(low_row["低空支撑技术专利数"], "低空支撑技术专利数"), low_bucket["支撑"]),
            (name, "低空发明专利数", integer(low_row["低空发明专利数"], "低空发明专利数"), low_bucket["type:发明申请"] + low_bucket["type:发明授权"]),
            (name, "低空实用新型专利数", integer(low_row["低空实用新型专利数"], "低空实用新型专利数"), low_bucket["type:实用新型"]),
            (name, "飞行器技术专利数", integer(low_row["飞行器技术专利数"], "飞行器技术专利数"), low_bucket["major:飞行器技术"]),
            (name, "运行与支撑技术专利数", integer(low_row["运行与支撑技术专利数"], "运行与支撑技术专利数"), low_bucket["major:运行与支撑技术"]),
            (name, "任务应用技术专利数", integer(low_row["任务应用技术专利数"], "任务应用技术专利数"), low_bucket["major:任务应用技术"]),
        ]
        pairs_all = [
            (name, "全部专利数", integer(low_row["全部专利数"], "全部专利数"), all_bucket["total"]),
            (name, "专利申请总量", integer(all_row["专利申请总量"], "专利申请总量"), all_bucket["total"]),
            (name, "发明专利申请量", integer(all_row["发明专利申请量"], "发明专利申请量"), all_bucket["type:发明申请"] + all_bucket["type:发明授权"]),
            (name, "实用新型专利申请量", integer(all_row["实用新型专利申请量"], "实用新型专利申请量"), all_bucket["type:实用新型"]),
            (name, "外观设计专利申请量", integer(all_row["外观设计专利申请量"], "外观设计专利申请量"), all_bucket["type:外观设计"]),
            (name, "已获授权专利数", integer(all_row["已获授权专利数"], "已获授权专利数"), all_bucket["granted"]),
            (name, "发明专利授权数", integer(all_row["发明专利授权数"], "发明专利授权数"), all_bucket["invGranted"]),
        ]
        for name_, field, expected, actual in pairs_low + pairs_all:
            if expected != actual:
                raise BuildError(f"逐家对账不一致：{name_} · {field} 表 {expected} / 明细 {actual}")

    CHECKS.append(("逐家对账（低空 8 指标 + 全部 7 指标 × 15,739 家）", True))
    print("  ok  逐家对账：15,739 家（低空 8 指标 + 全部 7 指标）与两张总表完全一致")
    confirm("专利关联中的企业全部在企业总表中", set(per_name_low) <= set(name_to_codes) and set(per_name_all) <= set(name_to_codes))

    # ---- enterprise table totals -------------------------------------------
    def sum_field(rows: list[dict[str, Any]], field: str) -> int:
        return sum(integer(row[field], field) for row in rows)

    check("低空产出表 全部专利数合计", sum_field(low_ent_raw, "全部专利数"), EXPECTED["allLinks"])
    check("低空产出表 低空相关专利数合计", sum_field(low_ent_raw, "低空相关专利数"), EXPECTED["lowLinks"])
    check("低空产出表 核心合计", sum_field(low_ent_raw, "核心低空技术专利数"), EXPECTED["lowCoreLinks"])
    check("低空产出表 支撑合计", sum_field(low_ent_raw, "低空支撑技术专利数"), EXPECTED["lowSupportLinks"])
    check("低空产出表 低空发明合计", sum_field(low_ent_raw, "低空发明专利数"), EXPECTED["lowInventionLinks"])
    check("低空产出表 低空实用新型合计", sum_field(low_ent_raw, "低空实用新型专利数"), EXPECTED["lowUtilityLinks"])
    check("低空产出表 飞行器技术合计", sum_field(low_ent_raw, "飞行器技术专利数"), EXPECTED["lowFlyLinks"])
    check("低空产出表 运行与支撑合计", sum_field(low_ent_raw, "运行与支撑技术专利数"), EXPECTED["lowRunLinks"])
    check("低空产出表 任务应用合计", sum_field(low_ent_raw, "任务应用技术专利数"), EXPECTED["lowTaskLinks"])
    check("低空产出表 B类待复核低空专利", sum_field(low_ent_raw, "B类待复核低空专利数"), EXPECTED["bPendingLowLinks"])
    check("创新产出表 专利申请总量", sum_field(all_ent_raw, "专利申请总量"), EXPECTED["allLinks"])
    check("创新产出表 发明申请", sum_field(all_ent_raw, "发明专利申请量"), EXPECTED["allInventionLinks"])
    check("创新产出表 实用新型", sum_field(all_ent_raw, "实用新型专利申请量"), EXPECTED["allUtility"])
    check("创新产出表 外观设计", sum_field(all_ent_raw, "外观设计专利申请量"), EXPECTED["allDesign"])
    check("创新产出表 已授权", sum_field(all_ent_raw, "已获授权专利数"), EXPECTED["allGrantedLinks"])
    check("创新产出表 发明授权", sum_field(all_ent_raw, "发明专利授权数"), EXPECTED["allInvGrantedLinks"])
    check("创新产出表 B类待复核专利", sum_field(all_ent_raw, "B类待复核专利数"), EXPECTED["bPendingAllLinks"])

    for row in low_ent_raw:
        name = cell(row["企业名称"])
        low = integer(row["低空相关专利数"], "低空相关专利数")
        core = integer(row["核心低空技术专利数"], "核心低空技术专利数")
        support = integer(row["低空支撑技术专利数"], "低空支撑技术专利数")
        inv = integer(row["低空发明专利数"], "低空发明专利数")
        util = integer(row["低空实用新型专利数"], "低空实用新型专利数")
        fly = integer(row["飞行器技术专利数"], "飞行器技术专利数")
        run = integer(row["运行与支撑技术专利数"], "运行与支撑技术专利数")
        task = integer(row["任务应用技术专利数"], "任务应用技术专利数")
        if core + support != low or inv + util != low or fly + run + task != low:
            raise BuildError(f"{name} 低空内部口径不一致：{low} / {core}+{support} / {inv}+{util} / {fly}+{run}+{task}")
        if integer(row["全部专利数"], "全部专利数") != integer(all_by_code[cell(row["统一社会信用代码"])]["专利申请总量"], "专利申请总量"):
            raise BuildError(f"{name} 两张表的全部专利数不一致")
    confirm("逐家内部恒等式：低空 = 核心+支撑 = 发明+实用新型 = 三大技术大类", True)
    for row in all_ent_raw:
        if integer(row["专利申请总量"], "专利申请总量") != (
            integer(row["发明专利申请量"], "发明专利申请量")
            + integer(row["实用新型专利申请量"], "实用新型专利申请量")
            + integer(row["外观设计专利申请量"], "外观设计专利申请量")
        ):
            raise BuildError(f"{cell(row['企业名称'])} 全部专利 ≠ 发明 + 实用新型 + 外观")
    confirm("逐家内部恒等式：全部专利 = 发明 + 实用新型 + 外观", True)

    low_flagged = [row for row in low_ent_raw if integer(row["低空相关专利数"], "低空相关专利数") > 0]
    low_core_flagged = [row for row in low_flagged if integer(row["核心低空技术专利数"], "核心低空技术专利数") > 0]
    all_flagged = [row for row in all_ent_raw if integer(row["专利申请总量"], "专利申请总量") > 0]
    check("有低空专利企业数", len(low_flagged), EXPECTED["lowEnterprises"])
    check("有核心低空技术企业数", len(low_core_flagged), EXPECTED["lowEnterprisesWithCore"])
    check("有专利申请企业数", len(all_flagged), EXPECTED["allPatentEnterprises"])

    low_flagged_nine = [row for row in low_flagged if cell(row["是否珠三角九市"]) == "是"]
    low_core_nine = [row for row in low_core_flagged if cell(row["是否珠三角九市"]) == "是"]
    all_flagged_nine = [row for row in all_flagged if cell(row["是否珠三角九市"]) == "是"]
    check("九市有低空专利企业数", len(low_flagged_nine), EXPECTED["lowEnterprisesNine"])
    check("九市有核心低空技术企业数", len(low_core_nine), EXPECTED["lowEnterprisesWithCoreNine"])
    check("九市有专利申请企业数", len(all_flagged_nine), EXPECTED["allPatentEnterprisesNine"])

    non_nine_rows = [row for row in low_ent_raw if cell(row["是否珠三角九市"]) != "是"]
    check("非九市企业数", len(non_nine_rows), EXPECTED["enterprisesNonNine"])
    confirm("非九市企业城市清单", sorted(cell(row["所属城市"]) for row in non_nine_rows) == sorted(NON_NINE_CITIES),
            "、".join(cell(row["所属城市"]) for row in non_nine_rows))
    non_nine_low_sum = sum(integer(row["低空相关专利数"], "低空相关专利数") for row in non_nine_rows)
    non_nine_all_sum = sum(integer(row["全部专利数"], "全部专利数") for row in non_nine_rows)
    check("非九市低空专利（关联级）", non_nine_low_sum, EXPECTED["lowNonNinePatents"])
    check("非九市全部专利（关联级）", non_nine_all_sum, EXPECTED["allNonNinePatents"])
    check("九市低空专利（关联级）", EXPECTED["lowLinks"] - non_nine_low_sum, EXPECTED["lowLinksNine"])
    check("九市全部专利（关联级）", EXPECTED["allLinks"] - non_nine_all_sum, EXPECTED["allLinksNine"])

    nine_low_links = sum(integer(row["低空相关专利数"], "低空相关专利数") for row in low_ent_raw if cell(row["是否珠三角九市"]) == "是")
    nine_core_links = sum(integer(row["核心低空技术专利数"], "核心低空技术专利数") for row in low_ent_raw if cell(row["是否珠三角九市"]) == "是")
    nine_support_links = sum(integer(row["低空支撑技术专利数"], "低空支撑技术专利数") for row in low_ent_raw if cell(row["是否珠三角九市"]) == "是")
    check("九市低空（关联级）", nine_low_links, EXPECTED["lowLinksNine"])
    check("九市核心（关联级）", nine_core_links, EXPECTED["lowCoreLinksNine"])
    check("九市支撑（关联级）", nine_support_links, EXPECTED["lowSupportLinksNine"])

    # ---- assemble payloads --------------------------------------------------
    print("[5/5] 组装并校验发布 payload")
    now = datetime.now().astimezone().isoformat(timespec="seconds")
    sources = []
    for key, path in paths.items():
        rows, title = sheet_info[key]
        if key == "lowPatents":
            rows = len(low_raw)
        elif key == "lowEnterprises":
            rows = len(low_ent_raw)
        elif key == "allEnterprises":
            rows = len(all_ent_raw)
        sources.append(file_meta(key, path, rows, title))
    latest_mtime = max(datetime.fromisoformat(item["lastModified"]) for item in sources).isoformat(timespec="seconds")
    meta = {
        "module": "Innovation Output",
        "dataVersion": DATA_VERSION,
        "scriptVersion": SCRIPT_VERSION,
        "generatedAt": now,
        "sourceFileLastModified": latest_mtime,
        "studyPeriod": {"startYear": 2000, "endYear": 2025},
        "observedRange": {"all": {"startYear": 2000, "endYear": 2025}, "low": {"startYear": 2009, "endYear": 2025}},
        "sourceFiles": sources,
        "techRuleVersion": TECH_RULE_VERSION,
        "identificationMethod": IDENTIFICATION_METHOD,
        "verificationStatus": VERIFICATION_STATUS,
        "countingNote": "低空技术专利按唯一申请号计数（专利级）；企业—专利关联按（企业, 专利）对计数，同一专利由多家企业共同关联时在各企业分别计数（关联级）。主口径为珠三角九市；全量口径含 7 家非九市企业（29 件低空专利）仅用于披露差额，不进入九市图表与排行。",
    }

    # ----- annual (nine cities) -----
    low_year_data: dict[int, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    city_annual_data: dict[str, dict[int, dict[str, int]]] = {
        city: defaultdict(lambda: {"all": 0, "low": 0, "core": 0, "support": 0}) for city in CITIES
    }
    city_major: dict[str, Counter[str]] = {city: Counter() for city in CITIES}
    for item in records:
        if not item["nine"]:
            continue
        bucket = low_year_data[item["year"]]
        bucket["low"] += 1
        bucket[item["level"]] += 1
        bucket["granted"] += 1 if item["granted"] else 0
        bucket["ipcHit"] += 1 if item["ipcHit"] else 0
        bucket[item["type"]] += 1
        city_bucket = city_annual_data[item["city"]][item["year"]]
        city_bucket["low"] += 1
        city_bucket["core" if item["level"] == "核心" else "support"] += 1
        city_major[item["city"]][item["major"]] += 1

    years_payload = []
    cumulative_low = 0
    cumulative_all = 0
    for year in range(2000, 2026):
        all_types = all_year_type_nine.get(year, Counter())
        low_bucket = low_year_data.get(year, {})
        low_count = low_bucket.get("low", 0)
        all_count = sum(all_types.values())
        cumulative_low += low_count
        cumulative_all += all_count
        years_payload.append({
            "year": year,
            "all": all_count,
            "allInventionApply": all_types["发明申请"],
            "allInventionGrant": all_types["发明授权"],
            "allInvention": all_types["发明申请"] + all_types["发明授权"],
            "allUtility": all_types["实用新型"],
            "allDesign": all_types["外观设计"],
            "low": low_count,
            "core": low_bucket.get("核心", 0),
            "support": low_bucket.get("支撑", 0),
            "inventionApply": low_bucket.get("发明申请", 0),
            "inventionGrant": low_bucket.get("发明授权", 0),
            "invention": low_bucket.get("发明申请", 0) + low_bucket.get("发明授权", 0),
            "utility": low_bucket.get("实用新型", 0),
            "granted": low_bucket.get("granted", 0),
            "ipcHit": low_bucket.get("ipcHit", 0),
            "cumulativeLow": cumulative_low,
            "cumulativeAll": cumulative_all,
        })
    check("年度 低空合计（九市）", sum(row["low"] for row in years_payload), EXPECTED["lowPatentsNine"])
    check("年度 核心合计（九市）", sum(row["core"] for row in years_payload), EXPECTED["lowCoreNine"])
    check("年度 支撑合计（九市）", sum(row["support"] for row in years_payload), EXPECTED["lowSupportNine"])
    check("年度 发明申请合计（九市）", sum(row["inventionApply"] for row in years_payload), EXPECTED["lowInvApplyNine"])
    check("年度 发明授权合计（九市）", sum(row["inventionGrant"] for row in years_payload), EXPECTED["lowInvGrantNine"])
    check("年度 实用新型合计（九市）", sum(row["utility"] for row in years_payload), EXPECTED["lowUtilityNine"])
    check("年度 已授权合计（九市）", sum(row["granted"] for row in years_payload), EXPECTED["lowGrantedNine"])
    check("年度 IPC 命中合计（九市）", sum(row["ipcHit"] for row in years_payload), EXPECTED["lowIpcHitNine"])
    check("年度 全部专利合计（九市）", sum(row["all"] for row in years_payload), EXPECTED["allPatentsNine"])
    check("年度 全部发明申请（九市）", sum(row["allInventionApply"] for row in years_payload), EXPECTED["allInvApplyNine"])
    check("年度 全部发明授权（九市）", sum(row["allInventionGrant"] for row in years_payload), EXPECTED["allInvGrantNine"])
    check("年度 全部实用新型（九市）", sum(row["allUtility"] for row in years_payload), EXPECTED["allUtilityNine"])
    check("年度 全部外观设计（九市）", sum(row["allDesign"] for row in years_payload), EXPECTED["allDesignNine"])
    check("年度累计低空终值", years_payload[-1]["cumulativeLow"], EXPECTED["lowPatentsNine"])
    check("年度累计全部终值", years_payload[-1]["cumulativeAll"], EXPECTED["allPatentsNine"])
    check("2009 年前低空为 0", sum(row["low"] for row in years_payload if row["year"] < 2009), 0)
    confirm("低空观测起点 2009", next(row["year"] for row in years_payload if row["low"] > 0) == 2009)

    annual_payload = {
        "meta": meta,
        "scope": "珠三角九市",
        "years": years_payload,
        "observedRange": {"all": {"startYear": 2000, "endYear": 2025}, "low": {"startYear": 2009, "endYear": 2025}},
        "notes": {
            "all": "全部专利 = 第一阶段 A 类企业关联的 2000—2025 年申请专利（九市口径，专利级）。",
            "low": "低空技术专利 = 第二阶段识别为核心或支撑技术（九市口径，专利级）。",
            "scale": "两类专利量级相差约 14 倍；同图双轴仅为观察走势，柱高不可直接比较。",
            "tail": "2025 年申请专利的公开存在滞后，年末数值偏低，不宜单独解读为下降。",
        },
    }

    # ----- city summary & city annual -----
    city_rows = []
    for index, city in enumerate(CITIES):
        low_count = CITY_LOW[city]
        city_records = [item for item in records if item["nine"] and item["city"] == city]
        if len(city_records) != low_count:
            raise BuildError(f"{city} 低空专利数不一致：{len(city_records)} / {low_count}")
        level_counter = Counter(item["level"] for item in city_records)
        type_counter = Counter(item["type"] for item in city_records)
        city_ent_low = [row for row in low_flagged_nine if cell(row["所属城市"]) == city]
        city_ent_all = [row for row in all_flagged_nine if cell(row["所属城市"]) == city]
        city_links = sum(integer(row["低空相关专利数"], "低空相关专利数") for row in city_ent_low)
        double_in_city = sum(1 for item in records if item["nine"] and item["city"] == city and item["links"] == 2)
        if city_links != low_count + double_in_city:
            raise BuildError(f"{city} 关联级 {city_links} ≠ 专利级 {low_count} + 双企业 {double_in_city}")
        city_rows.append({
            "city": city,
            "low": low_count,
            "core": level_counter["核心"],
            "support": level_counter["支撑"],
            "inventionApply": type_counter["发明申请"],
            "inventionGrant": type_counter["发明授权"],
            "invention": type_counter["发明申请"] + type_counter["发明授权"],
            "utility": type_counter["实用新型"],
            "granted": sum(1 for item in city_records if item["granted"]),
            "ipcHit": sum(1 for item in city_records if item["ipcHit"]),
            "links": city_links,
            "all": CITY_ALL[city],
            "lowEnterprises": len(city_ent_low),
            "lowCoreEnterprises": sum(1 for row in city_ent_low if integer(row["核心低空技术专利数"], "核心低空技术专利数") > 0),
            "allEnterprises": len(city_ent_all),
            "share": round(low_count / EXPECTED["lowPatentsNine"], 6),
            "lowShareOfAll": round(low_count / CITY_ALL[city], 6),
            "allShare": round(CITY_ALL[city] / EXPECTED["allPatentsNine"], 6),
        })
    check("九市低空合计（城市表）", sum(row["low"] for row in city_rows), EXPECTED["lowPatentsNine"])
    check("九市关联合计（城市表）", sum(row["links"] for row in city_rows), EXPECTED["lowLinksNine"])
    check("九市全部专利合计（城市表）", sum(row["all"] for row in city_rows), EXPECTED["allPatentsNine"])
    check("九市有低空专利企业合计", sum(row["lowEnterprises"] for row in city_rows), EXPECTED["lowEnterprisesNine"])
    check("九市有核心低空专利企业合计", sum(row["lowCoreEnterprises"] for row in city_rows), EXPECTED["lowEnterprisesWithCoreNine"])
    check("九市有专利企业合计", sum(row["allEnterprises"] for row in city_rows), EXPECTED["allPatentEnterprisesNine"])
    check("九市核心合计（城市表）", sum(row["core"] for row in city_rows), EXPECTED["lowCoreNine"])
    check("九市支撑合计（城市表）", sum(row["support"] for row in city_rows), EXPECTED["lowSupportNine"])

    city_summary_payload = {
        "meta": meta,
        "scope": "珠三角九市",
        "cities": city_rows,
        "nonNine": {
            "enterprises": EXPECTED["enterprisesNonNine"],
            "lowPatents": EXPECTED["lowNonNinePatents"],
            "allPatents": EXPECTED["allNonNinePatents"],
            "note": "非九市 7 家企业（低空专利 29 件：杭州 28、合肥 1）不进入九市图表与排行；全量口径见 A / H 板块。",
        },
        "notes": {
            "city": "城市归属按「关联企业所属城市」归一化（去掉“市”后缀、拆分多企业）；13 件双企业低空专利均为同城，城市专利数之和 = 九市专利级总量。",
            "links": "links 为关联级（企业—专利关联），与专利级 city.low 之差等于该市双企业共同关联专利数（深圳 12、佛山 1）。",
        },
    }

    print("[5/5] 城市 × 年度与城市 × 技术大类")
    city_annual_cities: dict[str, list[dict[str, int]]] = {}
    for city in CITIES:
        rows = []
        for year in range(2000, 2026):
            bucket = city_annual_data[city][year]
            rows.append({
                "year": year,
                "all": all_city_year_nine[city][year],
                "low": bucket.get("low", 0),
                "core": bucket.get("core", 0),
                "support": bucket.get("support", 0),
            })
        if sum(row["all"] for row in rows) != CITY_ALL[city]:
            raise BuildError(f"{city} 年度全部专利合计 {sum(row['all'] for row in rows)} ≠ {CITY_ALL[city]}")
        if sum(row["low"] for row in rows) != CITY_LOW[city]:
            raise BuildError(f"{city} 年度低空专利合计与城市表不一致")
        if sum(row["core"] + row["support"] for row in rows) != CITY_LOW[city]:
            raise BuildError(f"{city} 年度核心+支撑 与低空不一致")
        city_annual_cities[city] = rows
    CHECKS.append(("城市 × 年度：九市 × 26 年，全部/低空/核心/支撑逐市合计一致", True))
    print("  ok  城市 × 年度：九市 × 26 年，全部/低空/核心/支撑逐市合计一致")

    city_annual_payload = {
        "meta": meta,
        "scope": "珠三角九市",
        "years": list(range(2000, 2026)),
        "cities": city_annual_cities,
        "notes": {
            "all": "城市内全部专利（专利级）。",
            "low": "城市内低空技术专利（专利级，核心 + 支撑 = 低空）。",
        },
    }

    # ----- technology -----
    major_patent = Counter(item["major"] for item in records)
    major_core = Counter(item["major"] for item in records if item["level"] == "核心")
    major_support = Counter(item["major"] for item in records if item["level"] == "支撑")
    major_link = low_data["link_major"]
    mid_counts = Counter(item["mid"] for item in records)
    mid_major: dict[str, str] = {}
    for combo in code_map.values():
        mid_major[combo["mid"]] = combo["major"]
    minor_rows = []
    minor_rollup: dict[tuple[str, str, str], Counter[str]] = defaultdict(Counter)
    for item in records:
        key = (item["code"], item["minor"], item["major"], item["mid"])  # type: ignore[misc]
        roll = minor_rollup[key]
        roll["patent"] += 1
        roll[item["level"]] += 1
        roll["links"] += item["links"]
    for (code, minor, major, mid), roll in sorted(minor_rollup.items(), key=lambda pair: (-pair[1]["patent"], pair[0][0])):
        minor_rows.append({
            "code": code,
            "name": minor,
            "major": major,
            "mid": mid,
            "patent": roll["patent"],
            "core": roll["核心"],
            "support": roll["支撑"],
            "links": roll["links"],
            "share": round(roll["patent"] / EXPECTED["lowPatents"], 6),
        })
    tech_payload = {
        "meta": meta,
        "scope": "全量 4,672 件低空技术专利（单值主技术小类口径）",
        "major": [
            {
                "name": name,
                "patent": major_patent[name],
                "links": major_link[name],
                "core": major_core[name],
                "support": major_support[name],
                "share": round(major_patent[name] / EXPECTED["lowPatents"], 6),
            }
            for name in sorted(MAJORS, key=lambda name: -major_patent[name])
        ],
        "mid": [
            {
                "name": name,
                "major": mid_major[name],
                "patent": count,
                "share": round(count / EXPECTED["lowPatents"], 6),
            }
            for name, count in sorted(mid_counts.items(), key=lambda pair: (-pair[1], pair[0]))
        ],
        "minor": minor_rows,
        "catalog": [
            {"code": code, "major": combo["major"], "mid": combo["mid"], "minor": combo["minor"]}
            for code, combo in sorted(code_map.items())
        ],
        "otherTags": {
            "patents": EXPECTED["lowOtherTagPatents"],
            "labels": EXPECTED["lowOtherTagLabels"],
            "rows": [
                {
                    "code": code,
                    "name": code_map[code]["minor"],
                    "major": code_map[code]["major"],
                    "count": count,
                }
                for code, count in sorted(low_data["otherCounter"].items(), key=lambda pair: (-pair[1], pair[0]))
            ],
            "note": "「其他低空技术标签」是同一专利额外命中的其他技术小类（多标签），与主技术小类不可相加，也不计入 4,672 件总量。",
        },
        "cityMajor": {
            city: {name: city_major[city][name] for name in MAJORS if city_major[city][name] > 0}
            for city in CITIES
        },
        "notes": {
            "main": "每件专利只有 1 个主技术小类（13 个），三大类、11 个中类均由主技术小类汇总，互斥且可加总到 4,672。",
            "cityMajor": "九市 × 技术大类（专利级）；城市间不可与全量直接相加之外的口径混用。",
        },
    }
    check("技术大类专利级合计", sum(item["patent"] for item in tech_payload["major"]), EXPECTED["lowPatents"])
    check("技术中类专利级合计", sum(item["patent"] for item in tech_payload["mid"]), EXPECTED["lowPatents"])
    check("技术小类专利级合计", sum(item["patent"] for item in tech_payload["minor"]), EXPECTED["lowPatents"])
    check("技术大类关联级合计", sum(item["links"] for item in tech_payload["major"]), EXPECTED["lowLinks"])
    for city in CITIES:
        if sum(city_major[city].values()) != CITY_LOW[city]:
            raise BuildError(f"{city} 技术大类合计 ≠ 低空专利数")
    CHECKS.append(("城市 × 技术大类逐市合计一致", True))
    print("  ok  城市 × 技术大类逐市合计一致")

    # ----- enterprise lists -----
    def normalize_scale(value: Any) -> str:
        text = cell(value)
        return "未标注" if text in ("", "-") else text

    low_enterprises = []
    for row in low_flagged:
        code = cell(row["统一社会信用代码"])
        all_row = all_by_code[code]
        low = integer(row["低空相关专利数"], "低空相关专利数")
        core = integer(row["核心低空技术专利数"], "核心低空技术专利数")
        support = integer(row["低空支撑技术专利数"], "低空支撑技术专利数")
        all_count = integer(row["全部专利数"], "全部专利数")
        low_inv = integer(row["低空发明专利数"], "低空发明专利数")
        low_util = integer(row["低空实用新型专利数"], "低空实用新型专利数")
        if low != core + support or low != low_inv + low_util or all_count <= 0:
            raise BuildError(f"{cell(row['企业名称'])} 企业低空口径异常")
        low_enterprises.append({
            "name": cell(row["企业名称"]),
            "city": cell(row["所属城市"]),
            "nine": cell(row["是否珠三角九市"]) == "是",
            "regYear": integer(row["注册年份"], "注册年份"),
            "status": cell(row["企业状态"]),
            "scale": normalize_scale(all_row["企业规模"]),
            "industry": cell(row["一级行业"]) or "未标注",
            "four": cell(row["四大产业分类"]) or "待判定",
            "chain": cell(row["产业链环节"]) or "待判定",
            "all": all_count,
            "low": low,
            "core": core,
            "support": support,
            "lowInvention": low_inv,
            "lowUtility": low_util,
            "share": round(low / all_count, 4),
            "firstYear": integer(row["最早低空专利申请年份"], "最早低空专利申请年份"),
            "lastYear": integer(row["最近低空专利申请年份"], "最近低空专利申请年份"),
            "bPending": integer(row["B类待复核低空专利数"], "B类待复核低空专利数"),
        })
    low_enterprises.sort(key=lambda item: (-item["low"], -item["core"], item["name"]))
    check("企业榜单行数（有低空专利）", len(low_enterprises), EXPECTED["lowEnterprises"])
    check("榜单 低空专利合计（关联级）", sum(item["low"] for item in low_enterprises), EXPECTED["lowLinks"])
    check("榜单 核心合计", sum(item["core"] for item in low_enterprises), EXPECTED["lowCoreLinks"])
    check("榜单 支撑合计", sum(item["support"] for item in low_enterprises), EXPECTED["lowSupportLinks"])
    check("榜单 全部专利合计", sum(item["all"] for item in low_enterprises), 41350)
    confirm("榜单企业名称唯一", len({item["name"] for item in low_enterprises}) == len(low_enterprises))
    confirm("榜单每家企业 低空 = 核心 + 支撑", all(item["low"] == item["core"] + item["support"] for item in low_enterprises))
    check("榜单含非九市企业", sum(1 for item in low_enterprises if not item["nine"]), 2)

    enterprise_all_rows = []
    for row in all_flagged:
        enterprise_all_rows.append({
            "name": cell(row["企业名称"]),
            "city": cell(row["所属城市"]),
            "nine": cell(row["是否珠三角九市"]) == "是",
            "regYear": integer(row["注册年份"], "注册年份"),
            "status": cell(row["企业状态"]),
            "scale": normalize_scale(row["企业规模"]),
            "industry": cell(row["一级行业"]) or "未标注",
            "four": cell(row["四大产业分类"]) or "待判定",
            "chain": cell(row["产业链环节"]) or "待判定",
            "all": integer(row["专利申请总量"], "专利申请总量"),
            "invention": integer(row["发明专利申请量"], "发明专利申请量"),
            "utility": integer(row["实用新型专利申请量"], "实用新型专利申请量"),
            "design": integer(row["外观设计专利申请量"], "外观设计专利申请量"),
            "granted": integer(row["已获授权专利数"], "已获授权专利数"),
            "invGranted": integer(row["发明专利授权数"], "发明专利授权数"),
            "years": integer(row["有专利申请的年份数"], "有专利申请的年份数"),
            "firstYear": integer(row["最早申请年份"], "最早申请年份"),
            "lastYear": integer(row["最近申请年份"], "最近申请年份"),
            "bPending": integer(row["B类待复核专利数"], "B类待复核专利数"),
        })
    enterprise_all_rows.sort(key=lambda item: (-item["all"], item["name"]))
    check("企业榜单行数（有全部专利）", len(enterprise_all_rows), EXPECTED["allPatentEnterprises"])
    check("全部专利榜单合计", sum(item["all"] for item in enterprise_all_rows), EXPECTED["allLinks"])
    check("全部专利榜单发明合计", sum(item["invention"] for item in enterprise_all_rows), EXPECTED["allInventionLinks"])
    check("全部专利榜单授权合计", sum(item["granted"] for item in enterprise_all_rows), EXPECTED["allGrantedLinks"])
    confirm("全部专利榜单企业名称唯一", len({item["name"] for item in enterprise_all_rows}) == len(enterprise_all_rows))
    confirm("全部专利榜单每行 全部 = 发明 + 实用新型 + 外观",
            all(item["all"] == item["invention"] + item["utility"] + item["design"] for item in enterprise_all_rows))

    # Attribute distributions: with-low-patents (643) vs all enterprises (15,742).
    def attribute_counts(rows: list[dict[str, Any]], field: str, order: list[str]) -> list[dict[str, Any]]:
        counter = Counter()
        for row in rows:
            value = cell(row[field])
            if not value or value == "-":
                value = "未标注"
            counter[value] += 1
        result = sorted_counter(counter, order)
        if sum(item["count"] for item in result) != len(rows):
            raise BuildError(f"属性分布 {field} 合计 ≠ 样本数")
        return result

    low_codes = {cell(row["统一社会信用代码"]) for row in low_flagged}
    low_all_rows = [all_by_code[code] for code in low_codes]
    attributes = {
        "populations": {
            "low": {"label": "有低空专利企业", "count": len(low_flagged)},
            "all": {"label": "全部企业", "count": len(all_ent_raw)},
        },
        "low": {
            "scale": attribute_counts(low_all_rows, "企业规模", ATTR_ORDER["scale"]),
            "status": attribute_counts(low_all_rows, "企业状态", ATTR_ORDER["status"]),
            "four": attribute_counts(low_all_rows, "四大产业分类", ATTR_ORDER["four"]),
            "chain": attribute_counts(low_all_rows, "产业链环节", ATTR_ORDER["chain"]),
        },
        "all": {
            "scale": attribute_counts(all_ent_raw, "企业规模", ATTR_ORDER["scale"]),
            "status": attribute_counts(all_ent_raw, "企业状态", ATTR_ORDER["status"]),
            "four": attribute_counts(all_ent_raw, "四大产业分类", ATTR_ORDER["four"]),
            "chain": attribute_counts(all_ent_raw, "产业链环节", ATTR_ORDER["chain"]),
        },
        "notes": {
            "missing": "企业规模缺失（源表“-”）单列为「未标注」；四大产业分类与产业链环节缺失（源表“待判定”）单列为「待判定」。",
        },
    }
    check("全部企业 规模 未标注", next(item["count"] for item in attributes["all"]["scale"] if item["name"] == "未标注"), 363)
    check("全部企业 规模 微型", next(item["count"] for item in attributes["all"]["scale"] if item["name"] == "微型"), 10086)
    check("全部企业 状态 存续", next(item["count"] for item in attributes["all"]["status"] if item["name"] == "存续"), 10585)
    check("全部企业 状态 注销", next(item["count"] for item in attributes["all"]["status"] if item["name"] == "注销"), 3744)
    check("全部企业 四大 待判定", next(item["count"] for item in attributes["all"]["four"] if item["name"] == "待判定"), 10315)
    check("有低空专利企业 四大 低空制造业", next(item["count"] for item in attributes["low"]["four"] if item["name"] == "低空制造业"), 309)
    check("有低空专利企业 规模 未标注", next(item["count"] for item in attributes["low"]["scale"] if item["name"] == "未标注"), 1)

    enterprises_payload = {
        "meta": meta,
        "scope": "全量 643 家有低空专利企业（含非九市 2 家）；九市 641 家",
        "count": len(low_enterprises),
        "nineCount": sum(1 for item in low_enterprises if item["nine"]),
        "withCore": sum(1 for item in low_enterprises if item["core"] > 0),
        "sumLow": sum(item["low"] for item in low_enterprises),
        "sumAll": sum(item["all"] for item in low_enterprises),
        "enterprises": low_enterprises,
        "attributes": attributes,
        "notes": {
            "level": "榜单各列为关联级（企业—专利关联）：同一件共同申请专利会在各关联企业分别计数，因此 643 家合计 4,685 条 > 专利级 4,672 件。",
            "share": "低空占比 = 企业低空相关专利数 ÷ 企业全部专利数。",
            "join": "企业规模取自《企业创新产出总表》，其余属性与两张总表一致；缺失值单列。",
        },
    }

    patent_enterprises_payload = {
        "meta": meta,
        "scope": "全量 2,094 家有专利申请企业（含非九市 4 家）；九市 2,090 家",
        "count": len(enterprise_all_rows),
        "nineCount": sum(1 for item in enterprise_all_rows if item["nine"]),
        "sumAll": sum(item["all"] for item in enterprise_all_rows),
        "enterprises": enterprise_all_rows,
        "notes": {
            "level": "专利申请总量为关联级（企业—专利关联），与 65,093 件专利级相差 42 条双企业关联。",
            "usage": "按需加载，用于 E 板块切换「全部有专利企业」排行。",
        },
    }

    # enterprise -> patent index (low patents only)
    by_enterprise: dict[str, list[str]] = defaultdict(list)
    for item in sorted(records, key=lambda record: (-record["year"], record["id"])):
        for name in item["enterprises"]:
            by_enterprise[name].append(item["id"])
    check("企业—专利索引条数（低空）", sum(len(ids) for ids in by_enterprise.values()), EXPECTED["lowLinks"])
    confirm("索引企业集合 = 643 家榜单", set(by_enterprise) == {item["name"] for item in low_enterprises})
    for item in low_enterprises:
        if len(by_enterprise[item["name"]]) != item["low"]:
            raise BuildError(f"{item['name']} 索引条数 ≠ 榜单低空专利数")
    CHECKS.append(("企业—专利索引与 643 家榜单逐家一致", True))
    print("  ok  企业—专利索引与 643 家榜单逐家一致")
    enterprise_patents_payload = {
        "meta": meta,
        "count": len(by_enterprise),
        "links": sum(len(ids) for ids in by_enterprise.values()),
        "byEnterprise": {name: by_enterprise[name] for name in sorted(by_enterprise)},
    }

    # ----- collaboration -----
    def build_collab(rows: list[dict[str, Any]], level_field: str | None) -> dict[str, Any]:
        edge_map: dict[tuple[str, str], dict[str, Any]] = {}
        city_counter: Counter[str] = Counter()
        for row in rows:
            enterprises = row["enterprises"]
            if len(enterprises) != 2:
                raise BuildError("共同申请记录必须为双企业")
            if enterprises[0] == enterprises[1]:
                raise BuildError("共同申请记录出现相同企业")
            key = tuple(sorted(enterprises))
            city_counter[row["city"]] += 1
            edge = edge_map.get(key)
            if edge is None:
                edge = {
                    "source": enterprises[0], "target": enterprises[1], "city": row["city"],
                    "patents": 0, "firstYear": row["year"], "lastYear": row["year"],
                }
                edge_map[key] = edge
            edge["patents"] += 1
            edge["firstYear"] = min(edge["firstYear"], row["year"])
            edge["lastYear"] = max(edge["lastYear"], row["year"])
        edges = sorted(edge_map.values(), key=lambda edge: (-edge["patents"], edge["source"]))
        patents = [{
            "id": row["id"], "name": row["name"], "year": row["year"], "city": row["city"],
            "enterprises": row["enterprises"],
            **({"level": row["level"]} if level_field else {}),
        } for row in sorted(rows, key=lambda row: (-row["year"], row["id"]))]
        return {
            "doublePatents": len(rows),
            "extraLinks": len(rows),
            "crossCityPatents": 0,
            "sameCityPatents": len(rows),
            "cityCombos": [{"city": city, "patents": count} for city, count in city_counter.most_common()],
            "enterpriseEdges": edges,
            "patents": patents,
        }

    low_double_records = []
    for item in records:
        if item["links"] == 2:
            low_double_records.append({
                "id": item["id"], "name": item["name"], "year": item["year"], "city": item["city"],
                "level": item["level"], "enterprises": item["enterprises"],
            })
    low_collab = build_collab(low_double_records, "level")
    low_collab.update({"patentLevel": EXPECTED["lowPatents"], "linkLevel": EXPECTED["lowLinks"]})
    all_collab = build_collab(all_double_rows, None)
    all_collab.update({"patentLevel": EXPECTED["allPatents"], "linkLevel": EXPECTED["allLinks"]})
    check("低空双企业专利", low_collab["doublePatents"], EXPECTED["lowDoublePatents"])
    check("全部双企业专利", all_collab["doublePatents"], EXPECTED["allDoublePatents"])
    check("低空共同申请城市组合", {item["city"]: item["patents"] for item in low_collab["cityCombos"]}, CITY_PAIR_TOTALS_LOW)
    check("全部共同申请城市组合", {item["city"]: item["patents"] for item in all_collab["cityCombos"]}, CITY_PAIR_TOTALS_ALL)
    check("低空共同申请企业对", len(low_collab["enterpriseEdges"]), 3)
    check("全部共同申请企业对", len(all_collab["enterpriseEdges"]), 4)
    low_double_ids = {item["id"] for item in low_double_records}
    all_double_ids = {row["id"] for row in all_double_rows}
    confirm("低空双企业专利全部包含于全部专利双企业清单", low_double_ids <= all_double_ids)
    confirm("低空共同申请城市组合合计 = 双企业专利且无跨市",
            sum(item["patents"] for item in low_collab["cityCombos"]) == low_collab["doublePatents"] and low_collab["crossCityPatents"] == 0)
    confirm("全部专利共同申请城市组合合计 = 双企业专利且无跨市",
            sum(item["patents"] for item in all_collab["cityCombos"]) == all_collab["doublePatents"] and all_collab["crossCityPatents"] == 0)
    collaboration_payload = {
        "meta": meta,
        "low": low_collab,
        "all": all_collab,
        "notes": {
            "scope": "共同申请仅指当前口径下同一专利由 2 家关联企业共同拥有；13 件低空与 42 件全部专利双企业记录均为同城，无跨市共同申请。",
            "edge": "企业对按归一化企业名称聚合；共同申请仅覆盖当前专利数据中的共同关联关系，不代表企业间全部技术合作。",
            "noNetwork": "样本量很小（低空 3 对企业、13 件专利），不绘制网络图，也不构造任何未观测到的合作边。",
        },
    }

    # ----- overview -----
    non_nine_detail = []
    for city in NON_NINE_CITIES:
        city_low_ent = [row for row in non_nine_rows if cell(row["所属城市"]) == city]
        city_low_patents = sum(1 for item in records if item["city"] == city)
        city_all_patents = all_city_counter[city]
        if sum(integer(row["低空相关专利数"], "低空相关专利数") for row in city_low_ent) != city_low_patents:
            raise BuildError(f"非九市 {city} 企业表与专利表低空数不一致")
        if sum(integer(row["全部专利数"], "全部专利数") for row in city_low_ent) != city_all_patents:
            raise BuildError(f"非九市 {city} 企业表与专利表全部专利数不一致")
        non_nine_detail.append({
            "city": city,
            "enterprises": len(city_low_ent),
            "lowEnterprises": sum(1 for row in city_low_ent if integer(row["低空相关专利数"], "低空相关专利数") > 0),
            "allPatentEnterprises": sum(1 for row in city_low_ent if integer(row["全部专利数"], "全部专利数") > 0),
            "lowPatents": city_low_patents,
            "allPatents": city_all_patents,
        })
    check("非九市明细低空合计", sum(item["lowPatents"] for item in non_nine_detail), EXPECTED["lowNonNinePatents"])
    check("非九市明细全部专利合计", sum(item["allPatents"] for item in non_nine_detail), EXPECTED["allNonNinePatents"])
    check("非九市明细企业合计", sum(item["enterprises"] for item in non_nine_detail), EXPECTED["enterprisesNonNine"])

    scope_payload = {
        "primary": "珠三角九市",
        "cities": CITIES,
        "full": {
            "enterprises": EXPECTED["enterprises"],
            "patentEnterprises": EXPECTED["allPatentEnterprises"],
            "allPatents": EXPECTED["allPatents"],
            "allLinks": EXPECTED["allLinks"],
            "lowPatents": EXPECTED["lowPatents"],
            "lowLinks": EXPECTED["lowLinks"],
            "lowEnterprises": EXPECTED["lowEnterprises"],
            "corePatents": EXPECTED["lowCore"],
            "supportPatents": EXPECTED["lowSupport"],
            "coreLinks": EXPECTED["lowCoreLinks"],
            "supportLinks": EXPECTED["lowSupportLinks"],
        },
        "nine": {
            "enterprises": EXPECTED["enterprisesNine"],
            "patentEnterprises": EXPECTED["allPatentEnterprisesNine"],
            "allPatents": EXPECTED["allPatentsNine"],
            "allLinks": EXPECTED["allLinksNine"],
            "lowPatents": EXPECTED["lowPatentsNine"],
            "lowLinks": EXPECTED["lowLinksNine"],
            "lowEnterprises": EXPECTED["lowEnterprisesNine"],
            "corePatents": EXPECTED["lowCoreNine"],
            "supportPatents": EXPECTED["lowSupportNine"],
            "coreLinks": EXPECTED["lowCoreLinksNine"],
            "supportLinks": EXPECTED["lowSupportLinksNine"],
        },
        "nonNine": {
            "enterprises": EXPECTED["enterprisesNonNine"],
            "patentEnterprises": sum(item["allPatentEnterprises"] for item in non_nine_detail),
            "allPatents": EXPECTED["allNonNinePatents"],
            "allLinks": EXPECTED["allNonNinePatents"],
            "lowPatents": EXPECTED["lowNonNinePatents"],
            "lowLinks": EXPECTED["lowNonNinePatents"],
            "lowEnterprises": sum(item["lowEnterprises"] for item in non_nine_detail),
            "cities": non_nine_detail,
        },
    }
    check("非九市有专利企业", scope_payload["nonNine"]["patentEnterprises"], 4)
    check("非九市有低空专利企业", scope_payload["nonNine"]["lowEnterprises"], 2)
    for key in ("enterprises", "patentEnterprises", "allPatents", "allLinks", "lowPatents", "lowLinks", "lowEnterprises"):
        check(f"全量 = 九市 + 非九市（{key}）", scope_payload["nine"][key] + scope_payload["nonNine"][key], scope_payload["full"][key])

    overview_payload = {
        "meta": meta,
        "scope": scope_payload,
        "kpis": {
            "nine": {
                "lowPatents": EXPECTED["lowPatentsNine"],
                "lowLinks": EXPECTED["lowLinksNine"],
                "corePatents": EXPECTED["lowCoreNine"],
                "supportPatents": EXPECTED["lowSupportNine"],
                "lowEnterprises": EXPECTED["lowEnterprisesNine"],
                "allPatents": EXPECTED["allPatentsNine"],
                "allLinks": EXPECTED["allLinksNine"],
                "patentEnterprises": EXPECTED["allPatentEnterprisesNine"],
            },
            "full": {
                "lowPatents": EXPECTED["lowPatents"],
                "lowLinks": EXPECTED["lowLinks"],
                "corePatents": EXPECTED["lowCore"],
                "supportPatents": EXPECTED["lowSupport"],
                "lowEnterprises": EXPECTED["lowEnterprises"],
                "allPatents": EXPECTED["allPatents"],
                "allLinks": EXPECTED["allLinks"],
                "patentEnterprises": EXPECTED["allPatentEnterprises"],
            },
        },
        "composition": {
            "level": {
                "patent": {"core": EXPECTED["lowCore"], "support": EXPECTED["lowSupport"]},
                "link": {"core": EXPECTED["lowCoreLinks"], "support": EXPECTED["lowSupportLinks"]},
            },
            "type": {
                "patent": {
                    "inventionApply": EXPECTED["lowInvApply"],
                    "inventionGrant": EXPECTED["lowInvGrant"],
                    "utility": EXPECTED["lowUtility"],
                    "design": 0,
                },
                "link": {
                    "inventionApply": low_data["link_type"]["发明申请"],
                    "inventionGrant": low_data["link_type"]["发明授权"],
                    "utility": low_data["link_type"]["实用新型"],
                    "design": 0,
                },
            },
            "granted": {
                "patent": {"yes": EXPECTED["lowGranted"], "no": EXPECTED["lowNotGranted"]},
                "link": {"yes": low_data["link_granted"]["是"], "no": low_data["link_granted"]["否"]},
            },
            "ipcHit": {
                "patent": {"yes": EXPECTED["lowIpcHit"], "no": EXPECTED["lowIpcMiss"]},
                "link": {"yes": low_data["link_ipc"]["是"], "no": low_data["link_ipc"]["否"]},
            },
            "major": {
                "patent": {
                    "飞行器技术": EXPECTED["lowFly"],
                    "运行与支撑技术": EXPECTED["lowRun"],
                    "任务应用技术": EXPECTED["lowTask"],
                },
                "link": {
                    "飞行器技术": EXPECTED["lowFlyLinks"],
                    "运行与支撑技术": EXPECTED["lowRunLinks"],
                    "任务应用技术": EXPECTED["lowTaskLinks"],
                },
            },
            "allPatents": {
                "patent": {
                    "inventionApply": EXPECTED["allInvApply"],
                    "inventionGrant": EXPECTED["allInvGrant"],
                    "utility": EXPECTED["allUtility"],
                    "design": EXPECTED["allDesign"],
                    "total": EXPECTED["allPatents"],
                },
            },
        },
        "otherTags": {
            "patents": EXPECTED["lowOtherTagPatents"],
            "labels": EXPECTED["lowOtherTagLabels"],
            "distinct": len(low_data["otherCounter"]),
        },
        "excluded": {
            "bPendingLowLinks": EXPECTED["bPendingLowLinks"],
            "bPendingAllLinks": EXPECTED["bPendingAllLinks"],
            "techCPendingPatents": EXPECTED["techCPending"],
            "notes": [
                "B 类待复核低空专利（企业关联 569 条）主体证据不足，未计入任何合计，仅作上限参考。",
                "技术 C 类待核验专利 12,925 件（源表说明）未纳入统计。",
            ],
        },
    }
    confirm("关联级类型合计 = 关联级低空",
            sum(overview_payload["composition"]["type"]["link"].values()) == EXPECTED["lowLinks"])
    confirm("关联级类型发明 = 2,376",
            overview_payload["composition"]["type"]["link"]["inventionApply"]
            + overview_payload["composition"]["type"]["link"]["inventionGrant"] == EXPECTED["lowInventionLinks"])
    confirm("关联级授权 是+否 = 关联级低空",
            sum(overview_payload["composition"]["granted"]["link"].values()) == EXPECTED["lowLinks"])
    confirm("关联级 IPC 是+否 = 关联级低空",
            sum(overview_payload["composition"]["ipcHit"]["link"].values()) == EXPECTED["lowLinks"])

    # ----- patents list + detail shards -----
    print("[5/5] 生成专利检索列表与详情分片")
    ordered = sorted(records, key=lambda item: (-item["year"], item["id"]))
    shards: list[list[dict[str, Any]]] = []
    current: list[dict[str, Any]] = []
    current_size = 0
    id_to_shard: dict[str, int] = {}
    for item in ordered:
        detail = {
            "id": item["id"],
            "applyDate": item["applyDate"],
            "pubNo": item["pubNo"],
            "pubDate": item["pubDate"],
            "grantNo": item["grantNo"],
            "grantDate": item["grantDate"],
            "ipcAll": item["ipcAll"],
            "applicant": item["applicant"],
            "owner": item["owner"],
            "inventors": item["inventors"],
            "abstract": item["abstract"],
            "claims": item["claims"],
            "reason": item["reason"],
            "evidence": item["evidence"],
            "otherTags": item["otherCodes"],
        }
        size = len(json.dumps(detail, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        if current and current_size + size > SHARD_TARGET_BYTES:
            shards.append(current)
            current = []
            current_size = 0
        id_to_shard[item["id"]] = len(shards)
        current.append(detail)
        current_size += size
    if current:
        shards.append(current)

    detail_files: dict[str, bytes] = {}
    for index, items in enumerate(shards):
        blob = json.dumps({"items": items}, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        if len(blob) > SHARD_MAX_BYTES:
            raise BuildError(f"详情分片 {index:02d} 体积 {len(blob):,} 字节超过 1,000,000 字节上限")
        if sum(1 for _ in items) == 0:
            raise BuildError("详情分片为空")
        detail_files[f"patent_details/{index:02d}.json"] = blob
    shard_total = sum(len(items) for items in shards)
    check("详情分片覆盖全部低空专利", shard_total, EXPECTED["lowPatents"])
    check("详情分片覆盖全部低空专利（按 id 去重）", len(id_to_shard), EXPECTED["lowPatents"])
    print(f"  ok  详情分片 {len(shards)} 个，最大 {max(len(blob) for blob in detail_files.values()):,} 字节")

    patent_rows = [{
        "id": item["id"],
        "name": item["name"],
        "year": item["year"],
        "type": item["type"],
        "level": item["level"],
        "code": item["code"],
        "city": item["city"],
        "nine": item["nine"],
        "enterprises": item["enterprises"],
        "ipc": item["ipcPrimary"],
        "granted": item["granted"],
        "ipcHit": item["ipcHit"],
        "shard": id_to_shard[item["id"]],
    } for item in ordered]
    patents_payload = {
        "meta": meta,
        "count": len(patent_rows),
        "nineCount": sum(1 for row in patent_rows if row["nine"]),
        "catalog": tech_payload["catalog"],
        "patents": patent_rows,
        "detail": {"shards": len(shards), "path": "patent_details/{shard}.json", "itemCount": len(patent_rows)},
    }
    check("检索列表低空专利数", patents_payload["count"], EXPECTED["lowPatents"])
    check("检索列表九市专利数", patents_payload["nineCount"], EXPECTED["lowPatentsNine"])
    confirm("检索列表单值主技术小类均可在目录中解析", all(row["code"] in code_map for row in patent_rows))
    confirm("检索列表城市仅为九市 + 杭州 + 合肥", {row["city"] for row in patent_rows} == set(CITIES) | {"杭州", "合肥"})

    # ----- write all payloads (only after every assertion above passed) -----
    print("[5/5] 写入 JSON")
    files: dict[str, bytes] = {
        "overview.json": (overview_payload, False),
        "annual.json": (annual_payload, False),
        "city_summary.json": (city_summary_payload, False),
        "city_annual.json": (city_annual_payload, False),
        "technology.json": (tech_payload, False),
        "enterprises.json": (enterprises_payload, False),
        "patent_enterprises.json": (patent_enterprises_payload, False),
        "enterprise_patents.json": (enterprise_patents_payload, False),
        "collaboration.json": (collaboration_payload, False),
        "patents.json": (patents_payload, True),
    }
    writes: dict[str, bytes] = {}
    for name, (payload, compact) in files.items():
        if compact:
            blob = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
        else:
            blob = json.dumps(payload, ensure_ascii=False, indent=2, allow_nan=False).encode("utf-8")
        writes[name] = blob
    writes.update(detail_files)
    for name, blob in writes.items():
        limit = PATENTS_MAX_BYTES if name == "patents.json" else (SHARD_MAX_BYTES if name.startswith("patent_details/") else JSON_MAX_BYTES)
        if len(blob) > limit:
            raise BuildError(f"{name} 体积 {len(blob):,} 字节超过上限 {limit:,}")
    confirm("patents.json 体积 ≤ 1.5 MB", len(writes["patents.json"]) <= PATENTS_MAX_BYTES, f"{len(writes['patents.json']):,} 字节")

    output_dir.mkdir(parents=True, exist_ok=True)
    expected_names = {name for name in writes if "/" not in name}
    for existing in output_dir.glob("*.json"):
        if existing.name not in expected_names:
            existing.unlink()
            print(f"  removed obsolete payload: {existing.name}")
    detail_dir = output_dir / "patent_details"
    if detail_dir.exists():
        shutil.rmtree(detail_dir)
    detail_dir.mkdir(parents=True, exist_ok=True)
    total_bytes = 0
    for name, blob in writes.items():
        target = output_dir / name
        target.parent.mkdir(parents=True, exist_ok=True)
        temp = target.with_suffix(target.suffix + ".tmp")
        temp.write_bytes(blob)
        temp.replace(target)
        total_bytes += len(blob)
        if not name.startswith("patent_details/"):
            print(f"  {name}: {len(blob):,} 字节")
    print(f"  patent_details/: {len(detail_files)} 个分片，{sum(len(blob) for blob in detail_files.values()):,} 字节")
    print(f"[DONE] {len(writes)} 个文件，共 {total_bytes:,} 字节；通过 {len(CHECKS)} 项硬对账 → {output_dir}")


if __name__ == "__main__":
    try:
        main()
    except BuildError as error:
        fail(str(error))
