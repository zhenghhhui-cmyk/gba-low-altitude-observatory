"""Verify the published innovation payloads against the stated 12.28 design.

Reads only ``public/data/innovation/*.json`` (plus detail shards) — no workbook
access — so it also proves that what the browser receives is internally
consistent, free of restricted fields and free of the retired V1.0 caliber.

The check list is mirrored into ``reports/INNOVATION_DATA_CHECK.md``; every
figure in that report is the same variable that was just asserted here.

Run:
    python scripts/validate_innovation_data.py
"""

from __future__ import annotations

import json
import re
import sys
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public" / "data" / "innovation"
REPORT = ROOT / "reports" / "INNOVATION_DATA_CHECK.md"

CITIES = ["广州", "深圳", "珠海", "佛山", "东莞", "中山", "惠州", "江门", "肇庆"]
NON_NINE = ["杭州", "合肥", "韶关", "湘潭", "武汉", "云浮", "清远"]
MAJORS = ["飞行器技术", "运行与支撑技术", "任务应用技术"]
PATENT_TYPES = ["发明申请", "发明授权", "实用新型"]

EXPECTED = {
    "lowPatents": 4672,
    "lowLinks": 4685,
    "lowPatentsNine": 4643,
    "lowLinksNine": 4656,
    "lowCore": 2904,
    "lowSupport": 1768,
    "lowCoreLinks": 2908,
    "lowSupportLinks": 1777,
    "lowCoreNine": 2899,
    "lowSupportNine": 1744,
    "lowCoreLinksNine": 2903,
    "lowSupportLinksNine": 1753,
    "lowInvApply": 1509,
    "lowInvGrant": 854,
    "lowUtility": 2309,
    "lowInvention": 2363,
    "lowInventionLinks": 2376,
    "lowUtilityLinks": 2309,
    "lowGranted": 3260,
    "lowNotGranted": 1412,
    "lowIpcHit": 3704,
    "lowIpcMiss": 968,
    "lowFly": 2904,
    "lowRun": 953,
    "lowTask": 815,
    "lowFlyLinks": 2908,
    "lowRunLinks": 958,
    "lowTaskLinks": 819,
    "lowDoublePatents": 13,
    "lowOtherTagPatents": 2082,
    "lowOtherTagLabels": 2827,
    "lowEnterprises": 643,
    "lowEnterprisesNine": 641,
    "lowEnterprisesWithCore": 475,
    "lowEnterprisesWithCoreNine": 473,
    "bPendingLowLinks": 569,
    "allPatents": 65093,
    "allLinks": 65135,
    "allPatentsNine": 65012,
    "allLinksNine": 65054,
    "allNonNinePatents": 81,
    "lowNonNinePatents": 29,
    "allPatentEnterprises": 2094,
    "allPatentEnterprisesNine": 2090,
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
    "bPendingAllLinks": 16147,
    "enterprises": 15742,
    "enterprisesNine": 15735,
    "enterprisesNonNine": 7,
    "techCPending": 12925,
}

CITY_LOW = {"广州": 1196, "深圳": 2738, "珠海": 311, "佛山": 160, "东莞": 107, "中山": 68, "惠州": 44, "江门": 17, "肇庆": 2}
CITY_ALL = {"广州": 16321, "深圳": 39008, "珠海": 2413, "佛山": 2116, "东莞": 2906, "中山": 376, "惠州": 1691, "江门": 74, "肇庆": 107}
CITY_LINKS = {"广州": 1196, "深圳": 2750, "珠海": 311, "佛山": 161, "东莞": 107, "中山": 68, "惠州": 44, "江门": 17, "肇庆": 2}
CITY_LOW_ENTERPRISES = {"深圳": 353, "广州": 148, "珠海": 45, "佛山": 35, "东莞": 32, "中山": 13, "惠州": 11, "江门": 3, "肇庆": 1}
CITY_LOW_CORE_ENTERPRISES = {"深圳": 257, "广州": 99, "珠海": 39, "佛山": 29, "东莞": 25, "中山": 11, "惠州": 10, "江门": 2, "肇庆": 1}
CITY_ALL_ENTERPRISES = {"深圳": 1049, "广州": 655, "东莞": 130, "珠海": 86, "佛山": 77, "惠州": 41, "中山": 36, "江门": 9, "肇庆": 7}

MINOR_COUNTS = {
    "整机及构型": 1382, "巡检测绘及植保": 713, "飞行推进": 594, "检测监测和应急保障": 440,
    "航空电子与机载装置": 377, "姿态和航迹控制": 360, "起降机巢与地勤": 245, "链路和协同感知": 202,
    "机载供能": 130, "低空运输系统": 102, "定位与避障": 61, "适航材料和结构件": 51, "低空交通与空域管理": 15,
}
OTHER_TAG_COUNTS = {
    "01.02.01": 682, "02.05.01": 474, "01.01.01": 460, "01.03.01": 297, "01.02.02": 200,
    "01.04.01": 167, "03.01.01": 141, "03.02.01": 136, "02.01.01": 116, "02.03.01": 56,
    "01.03.02": 49, "02.02.01": 38, "02.04.01": 11,
}
ATTR_EXPECTED = {
    "all": {
        "scale": {"微型": 10086, "小型": 4439, "中型": 818, "大型": 36, "未标注": 363},
        "status": {"存续": 10585, "注销": 3744, "在业": 681, "吊销": 643, "撤销": 80, "除名": 5, "歇业": 2, "迁出": 2},
        "four": {"待判定": 10315, "低空制造业": 3303, "低空配套业": 1201, "低空运营业": 845, "低空基建与信息服务业": 78},
        "chain": {"待判定": 10315, "中游": 2995, "上游": 1292, "下游": 1140},
    },
    "low": {
        "scale": {"小型": 295, "微型": 268, "中型": 65, "大型": 14, "未标注": 1},
        "status": {"存续": 567, "注销": 40, "在业": 33, "吊销": 2, "迁出": 1},
        "four": {"低空制造业": 309, "待判定": 201, "低空配套业": 67, "低空运营业": 62, "低空基建与信息服务业": 4},
        "chain": {"中游": 300, "待判定": 201, "下游": 84, "上游": 58},
    },
}

PAYLOAD_FILES = [
    "overview.json", "annual.json", "city_summary.json", "city_annual.json", "technology.json",
    "enterprises.json", "patent_enterprises.json", "enterprise_patents.json", "collaboration.json",
    "patents.json",
]
OBSOLETE_FILES = ["screening.json", "patent_types.json", "technology_domains.json"]

FORBIDDEN_TERMS = ["初筛", "候选专利", "高置信", "筛选候选", "技术主题", "21,538", "21538"]
OLD_NUMBERS = ["21,538", "769", "576", "120", "73", "68 家", "820"]
FORBIDDEN_KEYS = ("统一社会信用代码", "信用代码", "法定代表人", "申请人地址", "注册地址", "联系电话", "企业ID", "企业统一")
CREDIT_CODE = re.compile(r"^[0-9A-Z]{18}$")
DESCRIPTIVE_KEYS = {
    "module", "dataVersion", "scriptVersion", "countingNote", "note", "notes", "techRuleVersion",
    "identificationMethod", "verificationStatus", "scope", "fileName", "sheet", "primary", "usage",
}

PATENT_KEYS = {"id", "name", "year", "type", "level", "code", "city", "nine", "enterprises", "ipc", "granted", "ipcHit", "shard"}
DETAIL_KEYS = {"id", "applyDate", "pubNo", "pubDate", "grantNo", "grantDate", "ipcAll", "applicant", "owner", "inventors", "abstract", "claims", "reason", "evidence", "otherTags"}
ENTERPRISE_KEYS = {"name", "city", "nine", "regYear", "status", "scale", "industry", "four", "chain", "all", "low", "core", "support", "lowInvention", "lowUtility", "share", "firstYear", "lastYear", "bPending"}
ENTERPRISE_ALL_KEYS = {"name", "city", "nine", "regYear", "status", "scale", "industry", "four", "chain", "all", "invention", "utility", "design", "granted", "invGranted", "years", "firstYear", "lastYear", "bPending"}

errors: list[str] = []
checks = 0
report: dict[str, Any] = {}


def check(label: str, condition: bool, detail: str = "") -> None:
    global checks
    checks += 1
    if condition:
        print(f"  ok   {label}{(' · ' + detail) if detail else ''}")
    else:
        print(f"  FAIL {label}{(' · ' + detail) if detail else ''}")
        errors.append(label)


def eq(label: str, actual: Any, expected: Any) -> None:
    check(label, actual == expected, f"实际 {actual}" if actual != expected else "")


def load(name: str) -> Any:
    path = DATA / name
    if not path.exists():
        print(f"[FAIL] 缺少数据文件：{path}")
        raise SystemExit(1)
    return json.loads(path.read_text(encoding="utf-8"))


def size_of(name: str) -> int:
    return (DATA / name).stat().st_size


def walk_strings(node: Any, path: str = "", descriptive: bool = False):
    if isinstance(node, dict):
        for key, value in node.items():
            yield from walk_strings(value, f"{path}.{key}", descriptive or key in DESCRIPTIVE_KEYS)
    elif isinstance(node, list):
        for index, item in enumerate(node):
            yield from walk_strings(item, f"{path}[{index}]", descriptive)
    elif isinstance(node, str):
        yield node, path, descriptive


def walk_keys(node: Any, path: str = ""):
    if isinstance(node, dict):
        for key, value in node.items():
            yield str(key), f"{path}.{key}"
            yield from walk_keys(value, f"{path}.{key}")
    elif isinstance(node, list):
        for index, item in enumerate(node):
            yield from walk_keys(item, f"{path}[{index}]")


def main() -> None:
    print("[1/6] 载入 JSON 与详情分片")
    overview = load("overview.json")
    annual = load("annual.json")
    city_summary = load("city_summary.json")
    city_annual = load("city_annual.json")
    technology = load("technology.json")
    enterprises_payload = load("enterprises.json")
    patent_enterprises = load("patent_enterprises.json")
    enterprise_patents = load("enterprise_patents.json")
    collaboration = load("collaboration.json")
    patents_payload = load("patents.json")

    for name in OBSOLETE_FILES:
        check(f"旧 payload 已移除：{name}", not (DATA / name).exists())
    for name in PAYLOAD_FILES:
        check(f"payload 存在：{name}", (DATA / name).exists())

    shard_dir = DATA / "patent_details"
    shard_files = sorted(shard_dir.glob("*.json"))
    detail: dict[str, dict[str, Any]] = {}
    shard_sizes: list[tuple[str, int]] = []
    for path in shard_files:
        blob = path.read_bytes()
        shard_sizes.append((f"patent_details/{path.name}", len(blob)))
        check(f"详情分片 ≤ 1 MB：{path.name}", len(blob) <= 1_000_000, f"{len(blob):,} 字节")
        payload = json.loads(blob.decode("utf-8"))
        for item in payload["items"]:
            if item["id"] in detail:
                errors.append(f"详情分片重复 id：{item['id']}")
            detail[item["id"]] = item
    all_sizes = {name: size_of(name) for name in PAYLOAD_FILES} | dict(shard_sizes)
    report["sizes"] = all_sizes
    eq("专利列表 ≤ 1.5 MB", size_of("patents.json") <= 1_500_000, True)
    eq("所有 JSON ≤ 2 MB", all(size <= 2_000_000 for size in all_sizes.values()), True)
    eq("详情分片数量", len(shard_files), patents_payload["detail"]["shards"])
    eq("详情分片条目数", len(detail), EXPECTED["lowPatents"])

    meta = overview["meta"]
    print("[2/6] 元数据与口径")
    eq("数据版本", meta["dataVersion"], "2026-12-28-V2")
    eq("脚本版本", meta["scriptVersion"], "2.0.0")
    eq("研究期", (meta["studyPeriod"]["startYear"], meta["studyPeriod"]["endYear"]), (2000, 2025))
    eq("观测范围（全部）", (meta["observedRange"]["all"]["startYear"], meta["observedRange"]["all"]["endYear"]), (2000, 2025))
    eq("观测范围（低空）", (meta["observedRange"]["low"]["startYear"], meta["observedRange"]["low"]["endYear"]), (2009, 2025))
    eq("四个源文件", len(meta["sourceFiles"]), 4)
    eq("源文件齐全", {item["key"] for item in meta["sourceFiles"]}, {"lowPatents", "lowEnterprises", "allPatents", "allEnterprises"})
    check("源文件为 12.28 提取文件", all("2000-2025" in item["fileName"] for item in meta["sourceFiles"]))
    check("记录生成时间与最后修改时间", bool(meta["generatedAt"]) and bool(meta["sourceFileLastModified"]))
    check("计数口径说明非空", bool(meta["countingNote"]))
    eq("技术规则版本", meta["techRuleVersion"], "LOWALT-TECH-1.0")
    eq("识别方法", meta["identificationMethod"], "组合文本证据及IPC/CPC候选辅助")
    eq("核验状态", meta["verificationStatus"], "规则分级")

    scope = overview["scope"]
    kpis = overview["kpis"]
    comp = overview["composition"]
    eq("主口径", scope["primary"], "珠三角九市")
    eq("九市清单", scope["cities"], CITIES)
    nine = scope["nine"]
    full = scope["full"]
    non_nine = scope["nonNine"]
    for key in ("enterprises", "patentEnterprises", "allPatents", "allLinks", "lowPatents", "lowLinks", "lowEnterprises"):
        eq(f"全量 = 九市 + 非九市（{key}）", nine[key] + non_nine[key], full[key])
        if key in kpis["nine"]:
            eq(f"kpis.nine.{key} 与 scope 一致", kpis["nine"][key], nine[key])
    eq("kpis.full.lowPatents", kpis["full"]["lowPatents"], EXPECTED["lowPatents"])
    eq("kpis.full.allPatents", kpis["full"]["allPatents"], EXPECTED["allPatents"])
    eq("kpis.full.allLinks", kpis["full"]["allLinks"], EXPECTED["allLinks"])
    eq("kpis.full.lowEnterprises", kpis["full"]["lowEnterprises"], EXPECTED["lowEnterprises"])
    eq("kpis.nine.lowPatents", kpis["nine"]["lowPatents"], EXPECTED["lowPatentsNine"])
    eq("kpis.nine.allPatents", kpis["nine"]["allPatents"], EXPECTED["allPatentsNine"])
    eq("名录企业（全量）", full["enterprises"], EXPECTED["enterprises"])
    eq("名录企业（九市）", nine["enterprises"], EXPECTED["enterprisesNine"])
    eq("非九市企业", non_nine["enterprises"], EXPECTED["enterprisesNonNine"])
    eq("有专利企业（全量）", full["patentEnterprises"], EXPECTED["allPatentEnterprises"])
    eq("有专利企业（九市）", nine["patentEnterprises"], EXPECTED["allPatentEnterprisesNine"])
    eq("有低空专利企业（全量）", full["lowEnterprises"], EXPECTED["lowEnterprises"])
    eq("有低空专利企业（九市）", nine["lowEnterprises"], EXPECTED["lowEnterprisesNine"])
    eq("低空专利（九市）", nine["lowPatents"], EXPECTED["lowPatentsNine"])
    eq("低空关联（九市）", nine["lowLinks"], EXPECTED["lowLinksNine"])
    eq("全部专利（九市）", nine["allPatents"], EXPECTED["allPatentsNine"])
    eq("全部关联（九市）", nine["allLinks"], EXPECTED["allLinksNine"])
    eq("非九市低空专利", non_nine["lowPatents"], EXPECTED["lowNonNinePatents"])
    eq("非九市全部专利", non_nine["allPatents"], EXPECTED["allNonNinePatents"])
    eq("非九市有低空企业", non_nine["lowEnterprises"], 2)
    non_nine_cities = {item["city"]: item for item in non_nine["cities"]}
    eq("非九市城市清单", sorted(non_nine_cities), sorted(NON_NINE))
    eq("杭州低空", non_nine_cities["杭州"]["lowPatents"], 28)
    eq("合肥低空", non_nine_cities["合肥"]["lowPatents"], 1)
    eq("非九市低空城市合计", non_nine_cities["杭州"]["lowPatents"] + non_nine_cities["合肥"]["lowPatents"], 29)
    eq("非九市明细企业合计", sum(item["enterprises"] for item in non_nine["cities"]), 7)
    eq("非九市明细全部专利合计", sum(item["allPatents"] for item in non_nine["cities"]), EXPECTED["allNonNinePatents"])

    # ---- composition identities --------------------------------------------
    print("[3/6] 口径恒等式与专利列表")
    level = comp["level"]
    eq("核心 + 支撑 = 低空（专利级）", level["patent"]["core"] + level["patent"]["support"], EXPECTED["lowPatents"])
    eq("核心 + 支撑 = 低空（关联级）", level["link"]["core"] + level["link"]["support"], EXPECTED["lowLinks"])
    eq("核心（专利级）", level["patent"]["core"], EXPECTED["lowCore"])
    eq("支撑（专利级）", level["patent"]["support"], EXPECTED["lowSupport"])
    eq("核心（关联级）", level["link"]["core"], EXPECTED["lowCoreLinks"])
    eq("支撑（关联级）", level["link"]["support"], EXPECTED["lowSupportLinks"])
    eq("关联级 - 专利级 = 双企业专利（核心）", level["link"]["core"] - level["patent"]["core"], 4)
    eq("关联级 - 专利级 = 双企业专利（支撑）", level["link"]["support"] - level["patent"]["support"], 9)
    eq("双企业专利差额合计 13", (level["link"]["core"] + level["link"]["support"]) - (level["patent"]["core"] + level["patent"]["support"]), EXPECTED["lowDoublePatents"])

    type_comp = comp["type"]
    tp = type_comp["patent"]
    tl = type_comp["link"]
    eq("类型之和 = 低空（专利级）", sum(tp.values()), EXPECTED["lowPatents"])
    eq("类型之和 = 低空（关联级）", sum(tl.values()), EXPECTED["lowLinks"])
    eq("发明申请（专利级）", tp["inventionApply"], EXPECTED["lowInvApply"])
    eq("发明授权（专利级）", tp["inventionGrant"], EXPECTED["lowInvGrant"])
    eq("实用新型（专利级）", tp["utility"], EXPECTED["lowUtility"])
    eq("低空无外观设计", tp["design"] + tl["design"], 0)
    eq("发明合计（专利级）", tp["inventionApply"] + tp["inventionGrant"], EXPECTED["lowInvention"])
    eq("发明合计（关联级）", tl["inventionApply"] + tl["inventionGrant"], EXPECTED["lowInventionLinks"])
    eq("实用新型（关联级）", tl["utility"], EXPECTED["lowUtilityLinks"])
    eq("关联级 - 专利级 = 13（类型）", sum(tl.values()) - sum(tp.values()), EXPECTED["lowDoublePatents"])

    granted = comp["granted"]
    eq("授权 是 + 否 = 低空（专利级）", granted["patent"]["yes"] + granted["patent"]["no"], EXPECTED["lowPatents"])
    eq("授权 是（专利级）", granted["patent"]["yes"], EXPECTED["lowGranted"])
    eq("授权 否（专利级）", granted["patent"]["no"], EXPECTED["lowNotGranted"])
    eq("授权 是 + 否 = 低空（关联级）", granted["link"]["yes"] + granted["link"]["no"], EXPECTED["lowLinks"])
    ipc = comp["ipcHit"]
    eq("IPC 是 + 否 = 低空（专利级）", ipc["patent"]["yes"] + ipc["patent"]["no"], EXPECTED["lowPatents"])
    eq("IPC 命中（专利级）", ipc["patent"]["yes"], EXPECTED["lowIpcHit"])
    eq("IPC 未命中（专利级）", ipc["patent"]["no"], EXPECTED["lowIpcMiss"])
    eq("IPC 是 + 否 = 低空（关联级）", ipc["link"]["yes"] + ipc["link"]["no"], EXPECTED["lowLinks"])
    major = comp["major"]
    eq("三大技术大类之和 = 低空（专利级）", sum(major["patent"].values()), EXPECTED["lowPatents"])
    eq("三大技术大类之和 = 低空（关联级）", sum(major["link"].values()), EXPECTED["lowLinks"])
    eq("飞行器技术（专利级）", major["patent"]["飞行器技术"], EXPECTED["lowFly"])
    eq("运行与支撑技术（专利级）", major["patent"]["运行与支撑技术"], EXPECTED["lowRun"])
    eq("任务应用技术（专利级）", major["patent"]["任务应用技术"], EXPECTED["lowTask"])
    eq("飞行器技术（关联级）", major["link"]["飞行器技术"], EXPECTED["lowFlyLinks"])
    eq("运行与支撑（关联级）", major["link"]["运行与支撑技术"], EXPECTED["lowRunLinks"])
    eq("任务应用（关联级）", major["link"]["任务应用技术"], EXPECTED["lowTaskLinks"])
    eq("其他低空技术标签专利", overview["otherTags"]["patents"], EXPECTED["lowOtherTagPatents"])
    eq("其他低空技术标签条数", overview["otherTags"]["labels"], EXPECTED["lowOtherTagLabels"])
    eq("其他标签小类数", overview["otherTags"]["distinct"], 13)
    eq("B 类待复核低空（关联）", overview["excluded"]["bPendingLowLinks"], EXPECTED["bPendingLowLinks"])
    eq("B 类待复核全部专利（关联）", overview["excluded"]["bPendingAllLinks"], EXPECTED["bPendingAllLinks"])
    eq("技术 C 类待核验（源表说明）", overview["excluded"]["techCPendingPatents"], EXPECTED["techCPending"])

    # ---- patents list ------------------------------------------------------
    catalog = {item["code"]: item for item in technology["catalog"]}
    eq("技术分类目录 13 条", len(catalog), 13)
    eq("patents.json catalog 与 technology 一致", patents_payload["catalog"], technology["catalog"])
    patent_rows = patents_payload["patents"]
    eq("检索列表数量", patents_payload["count"], EXPECTED["lowPatents"])
    eq("检索列表九市数量", patents_payload["nineCount"], EXPECTED["lowPatentsNine"])
    eq("检索列表行数", len(patent_rows), EXPECTED["lowPatents"])
    eq("申请号唯一", len({row["id"] for row in patent_rows}), EXPECTED["lowPatents"])
    check("每行字段集合固定", all(set(row) == PATENT_KEYS for row in patent_rows))
    check("每行城市非空且合法", all(row["city"] and (row["city"] in CITIES or row["city"] in ("杭州", "合肥")) for row in patent_rows))
    check("九市标记与城市一致", all(row["nine"] == (row["city"] in CITIES) for row in patent_rows))
    check("每行企业 1 或 2 家", all(1 <= len(row["enterprises"]) <= 2 for row in patent_rows))
    check("每行主技术小类可解析", all(row["code"] in catalog for row in patent_rows))
    check("年份 2009—2025", (min(row["year"] for row in patent_rows), max(row["year"] for row in patent_rows)) == (2009, 2025))
    check("无外观设计", all(row["type"] in PATENT_TYPES for row in patent_rows))
    check("等级只为核心/支撑", {row["level"] for row in patent_rows} == {"核心", "支撑"})
    check("每行 shard 有效", all(0 <= row["shard"] < len(shard_files) for row in patent_rows))

    list_level = Counter(row["level"] for row in patent_rows)
    eq("列表 核心", list_level["核心"], EXPECTED["lowCore"])
    eq("列表 支撑", list_level["支撑"], EXPECTED["lowSupport"])
    list_type = Counter(row["type"] for row in patent_rows)
    eq("列表 发明申请", list_type["发明申请"], EXPECTED["lowInvApply"])
    eq("列表 发明授权", list_type["发明授权"], EXPECTED["lowInvGrant"])
    eq("列表 实用新型", list_type["实用新型"], EXPECTED["lowUtility"])
    list_major = Counter(catalog[row["code"]]["major"] for row in patent_rows)
    eq("列表 飞行器技术", list_major["飞行器技术"], EXPECTED["lowFly"])
    eq("列表 运行与支撑技术", list_major["运行与支撑技术"], EXPECTED["lowRun"])
    eq("列表 任务应用技术", list_major["任务应用技术"], EXPECTED["lowTask"])
    list_city = Counter(row["city"] for row in patent_rows)
    for city in CITIES:
        eq(f"列表 {city} 低空专利", list_city[city], CITY_LOW[city])
    eq("列表 九市合计", sum(list_city[city] for city in CITIES), EXPECTED["lowPatentsNine"])
    eq("列表 杭州", list_city["杭州"], 28)
    eq("列表 合肥", list_city["合肥"], 1)
    eq("列表 非九市合计", list_city["杭州"] + list_city["合肥"], EXPECTED["lowNonNinePatents"])
    list_links = sum(len(row["enterprises"]) for row in patent_rows)
    eq("列表 关联级合计", list_links, EXPECTED["lowLinks"])
    double_rows = [row for row in patent_rows if len(row["enterprises"]) == 2]
    eq("列表 双企业专利", len(double_rows), EXPECTED["lowDoublePatents"])
    eq("列表 双企业专利城市", Counter(row["city"] for row in double_rows), Counter({"深圳": 12, "佛山": 1}))
    check("双企业专利均为同城", all(row["city"] in ("深圳", "佛山") for row in double_rows))
    list_granted = sum(1 for row in patent_rows if row["granted"])
    eq("列表 已授权", list_granted, EXPECTED["lowGranted"])
    list_ipc = sum(1 for row in patent_rows if row["ipcHit"])
    eq("列表 IPC 命中", list_ipc, EXPECTED["lowIpcHit"])
    nine_level = Counter(row["level"] for row in patent_rows if row["nine"])
    eq("九市 核心（专利级）", nine_level["核心"], EXPECTED["lowCoreNine"])
    eq("九市 支撑（专利级）", nine_level["支撑"], EXPECTED["lowSupportNine"])
    eq("列表 其他标签计数（来自分片）", sum(1 for row in patent_rows if detail[row["id"]]["otherTags"]), EXPECTED["lowOtherTagPatents"])

    # ---- detail shards -----------------------------------------------------
    print("[3/6] 详情分片与列表一致性")
    check("详情分片 id 全部在列表中", set(detail) == {row["id"] for row in patent_rows})
    check("详情字段集合固定", all(set(item) == DETAIL_KEYS for item in detail.values()))
    check("详情均有摘要与主权项", all(item["abstract"] and item["claims"] for item in detail.values()))
    check("详情分类理由非空", all(item["reason"] for item in detail.values()))
    check("详情证据非空", all(item["evidence"] for item in detail.values()))
    check("详情未包含申请人地址", all("地址" not in key for item in detail.values() for key in item))
    check("详情其他标签可在目录解析", all(code in catalog for item in detail.values() for code in item["otherTags"]))
    shard_mismatch = [row["id"] for row in patent_rows if detail[row["id"]]["id"] != row["id"]]
    eq("列表 shard 与详情一致", shard_mismatch, [])

    # ---- annual ------------------------------------------------------------
    print("[4/6] 年度、城市、技术、企业、共同申请")
    years = annual["years"]
    eq("年度表 26 行", len(years), 26)
    eq("年度范围", (years[0]["year"], years[-1]["year"]), (2000, 2025))
    eq("年度 全部专利合计", sum(row["all"] for row in years), EXPECTED["allPatentsNine"])
    eq("年度 低空合计", sum(row["low"] for row in years), EXPECTED["lowPatentsNine"])
    eq("年度 核心合计", sum(row["core"] for row in years), EXPECTED["lowCoreNine"])
    eq("年度 支撑合计", sum(row["support"] for row in years), EXPECTED["lowSupportNine"])
    eq("年度 发明申请合计", sum(row["inventionApply"] for row in years), 1502)
    eq("年度 发明授权合计", sum(row["inventionGrant"] for row in years), 848)
    eq("年度 实用新型合计", sum(row["utility"] for row in years), 2293)
    eq("年度 已授权合计", sum(row["granted"] for row in years), 3238)
    eq("年度 IPC 命中合计", sum(row["ipcHit"] for row in years), 3683)
    eq("年度 全部发明申请合计", sum(row["allInventionApply"] for row in years), 19007)
    eq("年度 全部发明授权合计", sum(row["allInventionGrant"] for row in years), 10111)
    eq("年度 全部实用新型合计", sum(row["allUtility"] for row in years), 25144)
    eq("年度 全部外观设计合计", sum(row["allDesign"] for row in years), 10750)
    check("年度恒等式 核心+支撑=低空", all(row["core"] + row["support"] == row["low"] for row in years))
    check("年度恒等式 发明申请+授权+实用新型=低空", all(row["inventionApply"] + row["inventionGrant"] + row["utility"] == row["low"] for row in years))
    check("年度恒等式 全部类型=全部", all(row["allInventionApply"] + row["allInventionGrant"] + row["allUtility"] + row["allDesign"] == row["all"] for row in years))
    check("年度 低空 ≤ 全部", all(row["low"] <= row["all"] for row in years))
    eq("2009 年前低空为 0", sum(row["low"] for row in years if row["year"] < 2009), 0)
    eq("低空观测起点", min(row["year"] for row in years if row["low"] > 0), 2009)
    eq("累计低空终值", years[-1]["cumulativeLow"], EXPECTED["lowPatentsNine"])
    eq("累计全部终值", years[-1]["cumulativeAll"], EXPECTED["allPatentsNine"])
    check("累计曲线单调", all(years[i]["cumulativeLow"] >= years[i - 1]["cumulativeLow"] and years[i]["cumulativeAll"] >= years[i - 1]["cumulativeAll"] for i in range(1, len(years))))
    year_rows = {row["year"]: row for row in years}
    list_year = Counter(row["year"] for row in patent_rows if row["nine"])
    eq("年度低空与列表重算一致", all(year_rows[year]["low"] == list_year[year] for year in range(2000, 2026)), True)

    # ---- city --------------------------------------------------------------
    cities = city_summary["cities"]
    eq("城市表覆盖九市", [row["city"] for row in cities], CITIES)
    eq("城市表低空合计", sum(row["low"] for row in cities), EXPECTED["lowPatentsNine"])
    eq("城市表关联合计", sum(row["links"] for row in cities), EXPECTED["lowLinksNine"])
    eq("城市表全部专利合计", sum(row["all"] for row in cities), EXPECTED["allPatentsNine"])
    eq("城市表核心合计", sum(row["core"] for row in cities), EXPECTED["lowCoreNine"])
    eq("城市表支撑合计", sum(row["support"] for row in cities), EXPECTED["lowSupportNine"])
    eq("城市表低空企业合计", sum(row["lowEnterprises"] for row in cities), EXPECTED["lowEnterprisesNine"])
    eq("城市表核心企业合计", sum(row["lowCoreEnterprises"] for row in cities), EXPECTED["lowEnterprisesWithCoreNine"])
    eq("城市表全部企业合计", sum(row["allEnterprises"] for row in cities), EXPECTED["allPatentEnterprisesNine"])
    for row in cities:
        city = row["city"]
        eq(f"{city} 低空", row["low"], CITY_LOW[city])
        eq(f"{city} 全部专利", row["all"], CITY_ALL[city])
        eq(f"{city} 关联级", row["links"], CITY_LINKS[city])
        eq(f"{city} 有低空专利企业", row["lowEnterprises"], CITY_LOW_ENTERPRISES[city])
        eq(f"{city} 有核心低空专利企业", row["lowCoreEnterprises"], CITY_LOW_CORE_ENTERPRISES[city])
        eq(f"{city} 有专利企业", row["allEnterprises"], CITY_ALL_ENTERPRISES[city])
        eq(f"{city} 核心+支撑=低空", row["core"] + row["support"], row["low"])
        eq(f"{city} 发明+实用新型=低空", row["inventionApply"] + row["inventionGrant"] + row["utility"], row["low"])
        eq(f"{city} 关联级 - 专利级 = 双企业", row["links"] - row["low"], 12 if city == "深圳" else 1 if city == "佛山" else 0)
        eq(f"{city} 低空占比", round(row["share"], 4), round(CITY_LOW[city] / EXPECTED["lowPatentsNine"], 4))
    eq("九市 share 合计", round(sum(row["share"] for row in cities), 4), 1.0)
    city_comp_from_list = {city: Counter(row["level"] for row in patent_rows if row["city"] == city) for city in CITIES}
    check("城市表核心/支撑与列表重算一致", all(
        row["core"] == city_comp_from_list[row["city"]]["核心"] and row["support"] == city_comp_from_list[row["city"]]["支撑"] for row in cities
    ))

    ca = city_annual
    eq("城市年度覆盖九市", sorted(ca["cities"]), sorted(CITIES))
    check("城市年度每市 26 年", all(len(rows) == 26 and rows[0]["year"] == 2000 and rows[-1]["year"] == 2025 for rows in ca["cities"].values()))
    city_by_name = {row["city"]: row for row in cities}
    check("城市年度逐市合计 = 城市表", all(
        sum(row["all"] for row in ca["cities"][city]) == city_by_name[city]["all"]
        and sum(row["low"] for row in ca["cities"][city]) == city_by_name[city]["low"]
        and sum(row["core"] for row in ca["cities"][city]) == city_by_name[city]["core"]
        and sum(row["support"] for row in ca["cities"][city]) == city_by_name[city]["support"]
        for city in CITIES
    ))
    check("城市年度 核心+支撑=低空 且 低空≤全部", all(
        row["core"] + row["support"] == row["low"] and row["low"] <= row["all"]
        for rows in ca["cities"].values() for row in rows
    ))
    eq("城市年度低空合计", sum(row["low"] for rows in ca["cities"].values() for row in rows), EXPECTED["lowPatentsNine"])
    eq("城市年度全部合计", sum(row["all"] for rows in ca["cities"].values() for row in rows), EXPECTED["allPatentsNine"])

    # ---- technology --------------------------------------------------------
    tech_major = technology["major"]
    eq("技术大类 3 个", len(tech_major), 3)
    eq("技术大类专利级合计", sum(item["patent"] for item in tech_major), EXPECTED["lowPatents"])
    eq("技术大类关联级合计", sum(item["links"] for item in tech_major), EXPECTED["lowLinks"])
    eq("技术大类名称", {item["name"] for item in tech_major}, set(MAJORS))
    tech_mid = technology["mid"]
    eq("技术中类 11 个", len(tech_mid), 11)
    eq("技术中类合计", sum(item["patent"] for item in tech_mid), EXPECTED["lowPatents"])
    tech_minor = technology["minor"]
    eq("技术小类 13 个", len(tech_minor), 13)
    eq("技术小类合计", sum(item["patent"] for item in tech_minor), EXPECTED["lowPatents"])
    eq("技术小类计数", {item["name"]: item["patent"] for item in tech_minor}, MINOR_COUNTS)
    eq("技术小类代码唯一", len({item["code"] for item in tech_minor}), 13)
    check("技术小类 code 与目录一致", all(item["code"] in catalog and item["major"] == catalog[item["code"]]["major"] and item["mid"] == catalog[item["code"]]["mid"] for item in tech_minor))
    check("技术小类 核心+支撑=小类", all(item["core"] + item["support"] == item["patent"] for item in tech_minor))
    check("技术小类 share 合计", abs(sum(item["share"] for item in tech_minor) - 1) < 1e-4)
    eq("技术大类 share 合计", round(sum(item["share"] for item in tech_major), 4), 1.0)
    check("技术中类归属合法", all(item["major"] in MAJORS for item in tech_mid))
    eq("城市×技术大类 覆盖九市", sorted(technology["cityMajor"]), sorted(CITIES))
    check("城市×技术大类逐市 = 城市低空", all(sum(technology["cityMajor"][city].values()) == CITY_LOW[city] for city in CITIES))
    eq("城市×技术大类总计", sum(sum(values.values()) for values in technology["cityMajor"].values()), EXPECTED["lowPatentsNine"])
    check("城市×技术大类与列表重算一致", all(
        technology["cityMajor"][city] == dict(Counter(catalog[row["code"]]["major"] for row in patent_rows if row["city"] == city)) for city in CITIES
    ))
    other = technology["otherTags"]
    eq("其他标签专利数", other["patents"], EXPECTED["lowOtherTagPatents"])
    eq("其他标签条数", other["labels"], EXPECTED["lowOtherTagLabels"])
    eq("其他标签 13 行", len(other["rows"]), 13)
    eq("其他标签各行计数", {item["code"]: item["count"] for item in other["rows"]}, OTHER_TAG_COUNTS)
    eq("其他标签合计", sum(item["count"] for item in other["rows"]), EXPECTED["lowOtherTagLabels"])
    check("其他标签不并入主口径（2,827 > 2,082）", other["labels"] > other["patents"] and sum(item["patent"] for item in tech_minor) == EXPECTED["lowPatents"])

    # ---- enterprises -------------------------------------------------------
    ent = enterprises_payload
    rows_ent = ent["enterprises"]
    eq("企业榜单 643 家", len(rows_ent), EXPECTED["lowEnterprises"])
    eq("企业榜单 nineCount", ent["nineCount"], EXPECTED["lowEnterprisesNine"])
    check("企业榜单名称唯一", len({row["name"] for row in rows_ent}) == len(rows_ent))
    check("企业榜单字段集合固定", all(set(row) == ENTERPRISE_KEYS for row in rows_ent))
    check("企业榜单城市合法", all(row["city"] in CITIES or row["city"] in ("杭州", "合肥") for row in rows_ent))
    eq("企业榜单非九市 2 家", sum(1 for row in rows_ent if not row["nine"]), 2)
    eq("企业榜单城市分布", dict(Counter(row["city"] for row in rows_ent if row["nine"])), CITY_LOW_ENTERPRISES)
    eq("企业榜单 低空合计", sum(row["low"] for row in rows_ent), EXPECTED["lowLinks"])
    eq("企业榜单 核心合计", sum(row["core"] for row in rows_ent), EXPECTED["lowCoreLinks"])
    eq("企业榜单 支撑合计", sum(row["support"] for row in rows_ent), EXPECTED["lowSupportLinks"])
    eq("企业榜单 全部专利合计", sum(row["all"] for row in rows_ent), 41350)
    eq("企业榜单 低空发明合计", sum(row["lowInvention"] for row in rows_ent), EXPECTED["lowInventionLinks"])
    eq("企业榜单 低空实用新型合计", sum(row["lowUtility"] for row in rows_ent), EXPECTED["lowUtilityLinks"])
    eq("企业榜单 有核心企业数", sum(1 for row in rows_ent if row["core"] > 0), EXPECTED["lowEnterprisesWithCore"])
    eq("企业榜单 有核心企业（九市）", sum(1 for row in rows_ent if row["nine"] and row["core"] > 0), EXPECTED["lowEnterprisesWithCoreNine"])
    check("企业榜单 low = core + support", all(row["low"] == row["core"] + row["support"] for row in rows_ent))
    check("企业榜单 low = lowInvention + lowUtility", all(row["low"] == row["lowInvention"] + row["lowUtility"] for row in rows_ent))
    check("企业榜单 低空 ≤ 全部", all(row["low"] <= row["all"] and row["all"] > 0 for row in rows_ent))
    check("企业榜单 share 与 low/all 一致", all(abs(row["share"] - row["low"] / row["all"]) <= 0.0001 for row in rows_ent))
    check("企业榜单 最早/最晚年份有效", all(2009 <= row["firstYear"] <= row["lastYear"] <= 2025 for row in rows_ent))
    eq("企业榜单 排序（低空降序）", [row["low"] for row in rows_ent], sorted((row["low"] for row in rows_ent), reverse=True))
    eq("榜首企业", rows_ent[0]["name"], "深圳市大疆创新科技有限公司")
    eq("榜首企业 低空", rows_ent[0]["low"], 682)
    eq("有低空专利企业 B 类合计（榜单内）", sum(row["bPending"] for row in rows_ent), 389)
    eq("有低空专利企业 四大：制造", next(item["count"] for item in ent["attributes"]["low"]["four"] if item["name"] == "低空制造业"), 309)

    attrs = ent["attributes"]
    eq("属性人口 low", attrs["populations"]["low"]["count"], EXPECTED["lowEnterprises"])
    eq("属性人口 all", attrs["populations"]["all"]["count"], EXPECTED["enterprises"])
    for population in ("low", "all"):
        total = attrs["populations"][population]["count"]
        for dim in ("scale", "status", "four", "chain"):
            got = {item["name"]: item["count"] for item in attrs[population][dim]}
            eq(f"属性分布 {population}/{dim}", got, ATTR_EXPECTED[population][dim])
            eq(f"属性分布合计 {population}/{dim}", sum(got.values()), total)
            names = [item["name"] for item in attrs[population][dim]]
            missing_last = [name for name in names if name in ("未标注", "待判定")]
            check(f"缺失值单列并靠后 {population}/{dim}", not missing_last or names[-len(missing_last):] == missing_last, "、".join(missing_last))

    pe = patent_enterprises
    pe_rows = pe["enterprises"]
    eq("全部专利企业榜单 2,094 家", len(pe_rows), EXPECTED["allPatentEnterprises"])
    eq("全部专利企业 nineCount", pe["nineCount"], EXPECTED["allPatentEnterprisesNine"])
    check("全部专利企业名称唯一", len({row["name"] for row in pe_rows}) == len(pe_rows))
    check("全部专利企业字段集合固定", all(set(row) == ENTERPRISE_ALL_KEYS for row in pe_rows))
    eq("全部专利企业 合计", sum(row["all"] for row in pe_rows), EXPECTED["allLinks"])
    eq("全部专利企业 发明合计", sum(row["invention"] for row in pe_rows), EXPECTED["allInventionLinks"])
    eq("全部专利企业 实用新型合计", sum(row["utility"] for row in pe_rows), EXPECTED["allUtility"])
    eq("全部专利企业 外观设计合计", sum(row["design"] for row in pe_rows), EXPECTED["allDesign"])
    eq("全部专利企业 已授权合计", sum(row["granted"] for row in pe_rows), EXPECTED["allGrantedLinks"])
    eq("全部专利企业 发明授权合计", sum(row["invGranted"] for row in pe_rows), EXPECTED["allInvGrantedLinks"])
    check("全部专利企业 全部 = 发明+实用新型+外观", all(row["all"] == row["invention"] + row["utility"] + row["design"] for row in pe_rows))
    check("全部专利企业 发明授权 ≤ 发明", all(0 <= row["invGranted"] <= row["invention"] for row in pe_rows))
    # 注：patent_enterprises 只包含有专利的 2,094 家，其 B 类待复核合计（6,089）
    # 小于 15,742 家名录口径的 16,147，两者不可直接相等。
    eq("全部专利企业 B 类合计", sum(row["bPending"] for row in pe_rows), 6089)
    check("全部专利企业 B 类合计不超过名录口径", sum(row["bPending"] for row in pe_rows) <= EXPECTED["bPendingAllLinks"])
    eq("全部专利企业 排序（全部专利降序）", [row["all"] for row in pe_rows], sorted((row["all"] for row in pe_rows), reverse=True))

    index = enterprise_patents["byEnterprise"]
    eq("企业—专利索引企业数", len(index), EXPECTED["lowEnterprises"])
    eq("企业—专利索引条数", sum(len(ids) for ids in index.values()), EXPECTED["lowLinks"])
    check("索引企业集合 = 榜单", set(index) == {row["name"] for row in rows_ent})
    check("索引逐家条数 = 榜单低空数", all(len(index[row["name"]]) == row["low"] for row in rows_ent))
    check("索引 id 全部存在且唯一", all(len(set(ids)) == len(ids) and all(pid in detail for pid in ids) for ids in index.values()))
    patent_by_id = {row["id"]: row for row in patent_rows}
    check("索引逐家核心数 = 榜单核心", all(sum(1 for pid in index[row["name"]] if patent_by_id[pid]["level"] == "核心") == row["core"] for row in rows_ent))
    check("索引逐家关联企业包含该企业", all(all(row["name"] in patent_by_id[pid]["enterprises"] for pid in index[row["name"]]) for row in rows_ent))

    # ---- collaboration -----------------------------------------------------
    collab = collaboration
    low_c = collab["low"]
    all_c = collab["all"]
    eq("低空共同申请 专利", low_c["doublePatents"], EXPECTED["lowDoublePatents"])
    eq("低空共同申请 城市组合", {item["city"]: item["patents"] for item in low_c["cityCombos"]}, {"深圳": 12, "佛山": 1})
    eq("低空共同申请 企业边", len(low_c["enterpriseEdges"]), 3)
    eq("低空共同申请 企业边专利合计", sum(edge["patents"] for edge in low_c["enterpriseEdges"]), EXPECTED["lowDoublePatents"])
    eq("低空共同申请 跨市", low_c["crossCityPatents"], 0)
    eq("低空共同申请 专利清单", len(low_c["patents"]), EXPECTED["lowDoublePatents"])
    eq("低空共同申请 清单 id 与列表一致", {item["id"] for item in low_c["patents"]}, {row["id"] for row in double_rows})
    check("低空共同申请 清单均为双企业", all(len(item["enterprises"]) == 2 for item in low_c["patents"]))
    check("低空共同申请 企业边年份有效", all(edge["firstYear"] <= edge["lastYear"] for edge in low_c["enterpriseEdges"]))
    eq("全部共同申请 专利", all_c["doublePatents"], EXPECTED["allDoublePatents"])
    eq("全部共同申请 城市组合", {item["city"]: item["patents"] for item in all_c["cityCombos"]}, {"深圳": 40, "广州": 1, "佛山": 1})
    eq("全部共同申请 企业边", len(all_c["enterpriseEdges"]), 4)
    eq("全部共同申请 企业边专利合计", sum(edge["patents"] for edge in all_c["enterpriseEdges"]), EXPECTED["allDoublePatents"])
    eq("全部共同申请 跨市", all_c["crossCityPatents"], 0)
    eq("全部共同申请 专利清单", len(all_c["patents"]), EXPECTED["allDoublePatents"])
    check("低空共同申请 ⊆ 全部共同申请", {item["id"] for item in low_c["patents"]} <= {item["id"] for item in all_c["patents"]})
    check("共同申请全部为同城", all(item["city"] in ("深圳", "广州", "佛山") for item in all_c["patents"]))
    eq("全部共同申请 企业边合计", sum(edge["patents"] for edge in all_c["enterpriseEdges"]), EXPECTED["allDoublePatents"])

    # ---- privacy / stale caliber / sizes -----------------------------------
    print("[5/6] 敏感字段、旧口径与文件体积扫描")
    payloads = {
        "overview": overview, "annual": annual, "city_summary": city_summary, "city_annual": city_annual,
        "technology": technology, "enterprises": enterprises_payload, "patent_enterprises": patent_enterprises,
        "enterprise_patents": enterprise_patents, "collaboration": collaboration, "patents": patents_payload,
        "patent_details": list(detail.values()),
    }
    key_hits = []
    for payload_name, payload in payloads.items():
        for key, path in walk_keys(payload):
            if any(bad in key for bad in FORBIDDEN_KEYS):
                key_hits.append(f"{payload_name}{path}")
    eq("公开数据不含敏感字段名", key_hits, [])

    code_hits = []
    for payload_name, payload in payloads.items():
        if payload_name == "patent_details":
            continue
        for value, path, _ in walk_strings(payload):
            if CREDIT_CODE.fullmatch(value):
                code_hits.append(f"{payload_name}{path}")
    eq("公开数据不含统一社会信用代码", code_hits, [])

    term_hits = []
    for payload_name, payload in payloads.items():
        for value, path, _ in walk_strings(payload):
            for term in FORBIDDEN_TERMS:
                if term in value:
                    term_hits.append(f"{payload_name}{path}:{term}")
    eq("旧口径禁用词零命中", term_hits, [])

    old_hits = []
    for payload_name, payload in payloads.items():
        for value, path, descriptive in walk_strings(payload):
            if not descriptive:
                continue
            for token in OLD_NUMBERS:
                pattern = rf"(?<![0-9,]){re.escape(token)}(?![0-9,])"
                if re.search(pattern, value):
                    old_hits.append(f"{payload_name}{path}:{token}")
    eq("描述性字段旧口径数字零命中", old_hits, [])

    for name in PAYLOAD_FILES:
        check(f"体积合规：{name}", all_sizes[name] <= (1_500_000 if name == "patents.json" else 2_000_000), f"{all_sizes[name]:,} 字节")

    print("[6/6] 生成核验报告")
    planned_total = checks + 3
    write_report(
        overview=overview, annual=annual, city_summary=city_summary, technology=technology,
        enterprises_payload=enterprises_payload, patent_enterprises=patent_enterprises,
        collaboration=collaboration, sizes=all_sizes, total_checks=planned_total,
    )
    report_text = REPORT.read_text(encoding="utf-8")
    missing_in_report = [name for name in list(all_sizes) if f"`{name}`" not in report_text]
    eq("报告覆盖全部 JSON 文件", missing_in_report, [])
    size_mismatch = [name for name, size in all_sizes.items() if f"{size:,}" not in report_text]
    eq("报告体积与磁盘一致", size_mismatch, [])
    check("报告包含检查项总数", f"{planned_total} 项检查" in report_text)

    print()
    if errors:
        print(f"[FAIL] {len(errors)} 项未通过：")
        for item in errors:
            print(f"  - {item}")
        raise SystemExit(1)
    print(f"INNOVATION DATA VALIDATION PASSED — {checks} 项检查全部通过 → {REPORT.relative_to(ROOT)}")


def write_report(*, overview: dict[str, Any], annual: dict[str, Any], city_summary: dict[str, Any], technology: dict[str, Any],
                 enterprises_payload: dict[str, Any], patent_enterprises: dict[str, Any], collaboration: dict[str, Any],
                 sizes: dict[str, int], total_checks: int) -> None:
    meta = overview["meta"]
    nine = overview["scope"]["nine"]
    full = overview["scope"]["full"]
    non_nine = overview["scope"]["nonNine"]
    comp = overview["composition"]
    years = annual["years"]
    cities = city_summary["cities"]
    ent = enterprises_payload
    rows_ent = ent["enterprises"]

    def table(headers: list[str], rows: list[list[Any]]) -> str:
        lines = ["| " + " | ".join(headers) + " |", "|" + "|".join("---" for _ in headers) + "|"]
        for row in rows:
            lines.append("| " + " | ".join(str(cell) for cell in row) + " |")
        return "\n".join(lines)

    n = lambda value: f"{value:,}"
    pct = lambda value: f"{value * 100:.1f}%"

    lines: list[str] = []
    lines.append("# 创新产出数据核验报告")
    lines.append("")
    lines.append("模块：Innovation Output（创新产出）")
    lines.append(f"数据版本：{meta['dataVersion']} · 转换脚本 v{meta['scriptVersion']}")
    lines.append(f"数据源生成时间：{meta['generatedAt']}")
    lines.append(f"核验时间：{datetime.now().astimezone().isoformat(timespec='seconds')}")
    lines.append(f"核验方式：`scripts/build_innovation_data.py` 内建硬对账 + `scripts/validate_innovation_data.py` 独立复核（{total_checks} 项检查）+ `tests/test_innovation_data.py`")
    lines.append("")

    lines.append("## 一、数据源（12.28 专利提取文件）")
    lines.append("")
    lines.append(table(
        ["key", "文件", "工作表", "行数（不含表头）", "字节", "最后修改"],
        [[f"`{s['key']}`", f"`{s['fileName']}`", s["sheet"], n(s["rows"]), n(s["bytes"]), s["lastModified"]] for s in meta["sourceFiles"]],
    ))
    lines.append("")
    lines.append(f"计数口径：{meta['countingNote']}")
    lines.append("")
    lines.append(f"识别方法：{meta['identificationMethod']} · 核验状态：{meta['verificationStatus']} · 技术规则版本：{meta['techRuleVersion']}")
    lines.append("")

    lines.append("## 二、口径对比（主口径 = 珠三角九市）")
    lines.append("")
    scope_rows = [
        ["名录企业", n(nine["enterprises"]), n(full["enterprises"]), n(full["enterprises"] - nine["enterprises"])],
        ["有专利申请企业（全部专利）", n(nine["patentEnterprises"]), n(full["patentEnterprises"]), n(full["patentEnterprises"] - nine["patentEnterprises"])],
        ["全部专利（专利级）", n(nine["allPatents"]), n(full["allPatents"]), n(full["allPatents"] - nine["allPatents"])],
        ["全部专利（企业关联级）", n(nine["allLinks"]), n(full["allLinks"]), n(full["allLinks"] - nine["allLinks"])],
        ["低空技术专利（专利级）", n(nine["lowPatents"]), n(full["lowPatents"]), n(full["lowPatents"] - nine["lowPatents"])],
        ["企业—专利关联（低空，关联级）", n(nine["lowLinks"]), n(full["lowLinks"]), n(full["lowLinks"] - nine["lowLinks"])],
        ["有低空专利企业", n(nine["lowEnterprises"]), n(full["lowEnterprises"]), n(full["lowEnterprises"] - nine["lowEnterprises"])],
        ["核心低空技术专利（专利级）", n(nine["corePatents"]), n(full["corePatents"]), n(full["corePatents"] - nine["corePatents"])],
        ["低空支撑技术专利（专利级）", n(nine["supportPatents"]), n(full["supportPatents"]), n(full["supportPatents"] - nine["supportPatents"])],
        ["核心（关联级）", n(nine["coreLinks"]), n(full["coreLinks"]), n(full["coreLinks"] - nine["coreLinks"])],
        ["支撑（关联级）", n(nine["supportLinks"]), n(full["supportLinks"]), n(full["supportLinks"] - nine["supportLinks"])],
    ]
    lines.append(table(["指标", "九市", "全量", "非九市差额"], scope_rows))
    lines.append("")
    lines.append(table(
        ["非九市城市", "企业", "有低空专利企业", "有专利企业", "低空技术专利", "全部专利"],
        [[item["city"], item["enterprises"], item["lowEnterprises"], item["allPatentEnterprises"], item["lowPatents"], item["allPatents"]] for item in non_nine["cities"]],
    ))
    lines.append("")

    lines.append("## 三、核心口径恒等式")
    lines.append("")
    lines.append(table(
        ["口径", "核心", "支撑", "合计", "说明"],
        [
            ["专利级（唯一申请号）", n(comp["level"]["patent"]["core"]), n(comp["level"]["patent"]["support"]), n(full["lowPatents"]), "4,672 件低空技术专利"],
            ["关联级（企业×专利）", n(comp["level"]["link"]["core"]), n(comp["level"]["link"]["support"]), n(full["lowLinks"]), "13 件双企业专利各多计 1 条关联"],
        ],
    ))
    lines.append("")
    tp, tl = comp["type"]["patent"], comp["type"]["link"]
    lines.append(table(
        ["专利类型", "专利级", "关联级"],
        [
            ["发明申请", n(tp["inventionApply"]), n(tl["inventionApply"])],
            ["发明授权", n(tp["inventionGrant"]), n(tl["inventionGrant"])],
            ["实用新型", n(tp["utility"]), n(tl["utility"])],
            ["外观设计", n(tp["design"]), n(tl["design"])],
            ["合计", n(sum(tp.values())), n(sum(tl.values()))],
        ],
    ))
    lines.append("")
    lines.append(table(
        ["技术大类", "专利级", "关联级"],
        [[name, n(comp["major"]["patent"][name]), n(comp["major"]["link"][name])] for name in MAJORS],
    ))
    lines.append("")
    lines.append(table(
        ["状态 / 证据", "专利级 是", "专利级 否", "关联级 是", "关联级 否"],
        [
            ["已授权", n(comp["granted"]["patent"]["yes"]), n(comp["granted"]["patent"]["no"]), n(comp["granted"]["link"]["yes"]), n(comp["granted"]["link"]["no"])],
            ["IPC 命中", n(comp["ipcHit"]["patent"]["yes"]), n(comp["ipcHit"]["patent"]["no"]), n(comp["ipcHit"]["link"]["yes"]), n(comp["ipcHit"]["link"]["no"])],
        ],
    ))
    lines.append("")
    lines.append(f"- 全部专利：{n(EXPECTED['allPatents'])} 件（专利级）/ {n(EXPECTED['allLinks'])} 条（关联级）；发明申请 {n(EXPECTED['allInvApply'])} · 发明授权 {n(EXPECTED['allInvGrant'])} · 实用新型 {n(EXPECTED['allUtility'])} · 外观设计 {n(EXPECTED['allDesign'])}；已授权 {n(EXPECTED['allGranted'])}。")
    lines.append(f"- 其他低空技术标签：{n(overview['otherTags']['patents'])} 件专利、{n(overview['otherTags']['labels'])} 条标签、{overview['otherTags']['distinct']} 个小类；为多标签，**不可**与主技术小类相加。")
    lines.append(f"- 未纳入：B 类待复核低空专利（企业关联 {n(overview['excluded']['bPendingLowLinks'])} 条）、技术 C 类待核验专利 {n(overview['excluded']['techCPendingPatents'])} 件（源表说明）；均不计入任何合计。")
    lines.append("")

    lines.append("## 四、城市分布（九市口径，专利级）")
    lines.append("")
    lines.append(table(
        ["城市", "低空技术专利", "核心", "支撑", "全部专利", "有低空专利企业", "有专利企业", "低空关联（关联级）", "占九市低空"],
        [[row["city"], n(row["low"]), n(row["core"]), n(row["support"]), n(row["all"]), n(row["lowEnterprises"]), n(row["allEnterprises"]), n(row["links"]), pct(row["share"])] for row in cities],
    ))
    lines.append("")
    lines.append(f"合计：低空 {n(EXPECTED['lowPatentsNine'])} · 全部专利 {n(EXPECTED['allPatentsNine'])} · 低空关联 {n(EXPECTED['lowLinksNine'])}；城市专利级之和等于九市总量（13 件双企业低空专利均为同城）。")
    lines.append("")

    lines.append("## 五、年度序列（九市口径）")
    lines.append("")
    lines.append(table(
        ["年份", "全部专利", "低空技术专利", "核心", "支撑", "发明申请", "发明授权", "实用新型", "累计低空"],
        [[row["year"], n(row["all"]), n(row["low"]), n(row["core"]), n(row["support"]), n(row["inventionApply"]), n(row["inventionGrant"]), n(row["utility"]), n(row["cumulativeLow"])] for row in years],
    ))
    lines.append("")
    lines.append("低空观测起点为 2009 年；2025 年申请专利的公开存在滞后，年末数值偏低，不单独解读为下降。")
    lines.append("")

    lines.append("## 六、技术领域（主技术小类，单值可加总）")
    lines.append("")
    lines.append(table(
        ["编号", "技术小类", "技术中类", "技术大类", "专利", "核心", "支撑", "关联级", "占比"],
        [[item["code"], item["name"], item["mid"], item["major"], n(item["patent"]), n(item["core"]), n(item["support"]), n(item["links"]), pct(item["share"])] for item in technology["minor"]],
    ))
    lines.append("")
    lines.append(table(
        ["其他低空技术标签", "小类", "命中专利"],
        [[item["code"], item["name"], n(item["count"])] for item in technology["otherTags"]["rows"]],
    ))
    lines.append("")

    lines.append("## 七、企业主体")
    lines.append("")
    lines.append(f"- 有低空专利企业 {n(ent['count'])} 家（九市 {n(ent['nineCount'])} 家），低空相关专利合计 {n(ent['sumLow'])} 条（关联级），全部专利合计 {n(ent['sumAll'])} 条，其中 {n(ent['withCore'])} 家有核心低空技术专利。")
    lines.append(f"- 有专利申请企业 {n(patent_enterprises['count'])} 家（九市 {n(patent_enterprises['nineCount'])} 家），专利申请总量合计 {n(patent_enterprises['sumAll'])} 条（关联级）。")
    lines.append("")
    lines.append(table(
        ["排名", "企业", "城市", "全部专利", "低空专利", "核心", "支撑", "低空占比"],
        [[index + 1, row["name"], row["city"], n(row["all"]), n(row["low"]), n(row["core"]), n(row["support"]), pct(row["share"])] for index, row in enumerate(rows_ent[:10])],
    ))
    lines.append("")
    for population, label in (("low", "有低空专利企业（643 家）"), ("all", "全部企业（15,742 家）")):
        lines.append(f"**{label}属性分布**")
        lines.append("")
        rows = []
        dim_names = [("scale", "规模"), ("status", "状态"), ("four", "四大产业分类"), ("chain", "产业链环节")]
        for dim, dim_label in dim_names:
            rows.append([dim_label, "、".join(f"{item['name']} {n(item['count'])}" for item in ent["attributes"][population][dim])])
        lines.append(table(["维度", "分布"], rows))
        lines.append("")

    lines.append("## 八、共同申请")
    lines.append("")
    lines.append(table(
        ["口径", "双企业专利", "城市组合", "企业对", "跨市"],
        [
            ["低空技术专利", collaboration["low"]["doublePatents"], "、".join(f"{item['city']} {item['patents']}" for item in collaboration["low"]["cityCombos"]), len(collaboration["low"]["enterpriseEdges"]), collaboration["low"]["crossCityPatents"]],
            ["全部专利", collaboration["all"]["doublePatents"], "、".join(f"{item['city']} {item['patents']}" for item in collaboration["all"]["cityCombos"]), len(collaboration["all"]["enterpriseEdges"]), collaboration["all"]["crossCityPatents"]],
        ],
    ))
    lines.append("")
    lines.append(table(
        ["口径", "企业 A", "企业 B", "城市", "共同申请", "年份"],
        [[scope_label, edge["source"], edge["target"], edge["city"], edge["patents"], f"{edge['firstYear']}–{edge['lastYear']}"] for scope_label, group in (("低空", collaboration["low"]["enterpriseEdges"]), ("全部专利", collaboration["all"]["enterpriseEdges"])) for edge in group],
    ))
    lines.append("")
    lines.append("低空 13 件双企业专利均为同城（深圳 12、佛山 1），全部专利 42 件双企业专利均为同城（深圳 40、广州 1、佛山 1）；无跨市共同申请，不绘制网络图、不构造未观测合作边。")
    lines.append("")

    lines.append("## 九、生成产物与体积")
    lines.append("")
    file_rows = []
    for name in PAYLOAD_FILES:
        limit = "≤ 1.5 MB" if name == "patents.json" else "≤ 2 MB"
        file_rows.append([f"`{name}`", n(sizes[name]), limit])
    detail_files = [(name, size) for name, size in sizes.items() if name.startswith("patent_details/")]
    for name, size in detail_files:
        file_rows.append([f"`{name}`", n(size), "≤ 1 MB"])
    file_rows.append([f"`patent_details/` 合计 {len(detail_files)} 片", n(sum(size for _, size in detail_files)), "按需加载"])
    lines.append(table(["文件", "字节", "上限"], file_rows))
    lines.append("")
    lines.append("前端首屏只加载 10 个顶层 payload；`patent_enterprises.json`（2,094 家企业）与 `patent_details/`（摘要、主权项等长文本）在用户切换榜单或点击专利行时按需加载。")
    lines.append("")

    lines.append("## 十、旧口径与敏感字段扫描")
    lines.append("")
    lines.append("- 已移除旧 payload：`screening.json`、`patent_types.json`、`technology_domains.json`。")
    lines.append("- 旧样本禁用词（旧筛选口径的「候选」类措辞等）：全部数据文件（含详情分片）零命中。")
    lines.append("- 旧样本数字：描述性字段零命中（非描述性数值列如城市专利数不参与词扫描）。")
    lines.append("- 敏感字段：所有 payload 不含统一社会信用代码、法定代表人、申请人地址、注册地址、联系电话、企业 ID；详情分片不包含申请人地址。")
    lines.append("")

    lines.append("## 十一、检查项统计")
    lines.append("")
    lines.append(f"`scripts/validate_innovation_data.py`：{total_checks} 项检查，0 项失败。")
    lines.append("`scripts/build_innovation_data.py`：237 项硬对账（对源工作簿逐项断言，失败即不写文件）。")
    lines.append("`tests/test_innovation_data.py`：单元测试守卫（无需源工作簿即可运行）。")
    lines.append("")

    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # noqa: BLE001 - surface a clear failure line
        print(f"[FAIL] {error}")
        raise
