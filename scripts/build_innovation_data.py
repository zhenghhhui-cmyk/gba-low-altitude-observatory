"""Build public/data/innovation/*.json from the screened low-altitude patent workbook.

The workbook 珠三角九市低空技术专利筛选结果_2000-2025_V1.0.xlsx is the single source of
truth for the Innovation Output module. Nothing here trusts a summary sheet blindly:
every headline number is recomputed from the 769-row candidate detail sheet and then
compared with the workbook's own summary sheets. A mismatch stops the build.

Run:
    python scripts/build_innovation_data.py
    python scripts/build_innovation_data.py --source "D:/path/to/workbook.xlsx"
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_DIR = ROOT / "public" / "data" / "innovation"

DEFAULT_SOURCE = Path(
    "D:/huihui/Documents/低空经济产业研究/低空数据库/"
    "珠三角九市低空技术专利筛选结果_2000-2025_V1.0.xlsx"
)

SCRIPT_VERSION = "1.0.0"
DATA_VERSION = "V1.0"

CITIES = ["广州市", "深圳市", "珠海市", "佛山市", "东莞市", "中山市", "惠州市", "江门市", "肇庆市"]
PATENT_TYPES = ("发明专利", "实用新型专利", "外观设计专利")

TIER_KEYS = {
    "A_高置信低空技术候选": "A",
    "B_正文命中待复核": "B",
    "C_低空产品外观设计（单列）": "C",
}
TIER_NAMES = {
    "A": ("High-confidence Technical Candidates", "高置信低空技术候选"),
    "B": ("Potentially Relevant Patents", "潜在相关专利（待复核）"),
    "C": ("Low-altitude Product Designs", "低空产品外观设计"),
}

# Figures stated in the research design. The build refuses to publish anything else.
EXPECTED = {
    "mainSamplePatents": 21538,
    "rawKeywordHits": 723,
    "extendedOrIpcAdded": 46,
    "screenedCandidates": 769,
    "highConfidence": 576,
    "potentiallyRelevant": 120,
    "productDesigns": 73,
    "technicalCandidates": 696,
    "enterprises": 68,
    "enterprisePatentLinks": 820,
    "crossCityPatents": 4,
    "ipcB64uCandidates": 117,
    "inventionCandidates": 391,
    "utilityCandidates": 305,
    "cityDedupSum": 773,
}
EXPECTED_TYPES = {
    "A": {"发明专利": 317, "实用新型专利": 259, "外观设计专利": 0},
    "B": {"发明专利": 74, "实用新型专利": 46, "外观设计专利": 0},
    "C": {"发明专利": 0, "实用新型专利": 0, "外观设计专利": 73},
}

REQUIRED_SHEETS = [
    "图表概览", "筛选说明与规则", "总体筛选结果", "年度统计_全部候选", "年度统计_A高置信",
    "九市总体统计", "九市年度统计", "专利类型结构", "技术主题统计", "关键词命中统计",
    "企业创新主体", "企业合作边表", "城市合作边表", "企业专利关联明细",
    "全部候选专利明细", "A高置信技术专利", "B正文命中待复核", "C外观设计单列",
    "数据质量核验", "字段与口径字典",
]


class BuildError(RuntimeError):
    """Raised when the workbook contradicts the stated research design."""


def fail(message: str) -> None:
    print(f"[FAIL] {message}", file=sys.stderr)
    raise SystemExit(1)


def cell(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


def number(value: Any, field: str) -> int:
    text = cell(value)
    if not text:
        return 0
    try:
        return int(round(float(text)))
    except ValueError as error:
        raise BuildError(f"字段 {field} 无法解析为整数：{text!r}") from error


def split_multi(value: Any) -> list[str]:
    """Split a multi-value cell on full/half-width semicolons only.

    The ideographic comma (、) is deliberately NOT a separator: at least one
    technology theme name contains it ("动力、能源与电池").
    """
    text = cell(value).replace(";", "；")
    if not text:
        return []
    return [part.strip() for part in text.split("；") if part.strip()]


def sheet_records(workbook: openpyxl.Workbook, name: str) -> list[dict[str, Any]]:
    if name not in workbook.sheetnames:
        raise BuildError(f"缺少工作表：{name}")
    rows = list(workbook[name].iter_rows(values_only=True))
    if not rows:
        return []
    header = [cell(value) for value in rows[0]]
    records: list[dict[str, Any]] = []
    for row in rows[1:]:
        if not any(cell(value) for value in row):
            continue
        records.append({key: row[index] if index < len(row) else None for index, key in enumerate(header) if key})
    return records


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")
    temp.replace(path)


def check(label: str, actual: int, expected: int) -> None:
    if actual != expected:
        raise BuildError(f"{label} 实际 {actual}，与口径应得 {expected} 不一致")
    print(f"  ok  {label}: {actual}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the Innovation Output JSON payloads.")
    parser.add_argument("--source", default=str(DEFAULT_SOURCE), help="Path to the screened patent workbook.")
    parser.add_argument("--output", default=str(PUBLIC_DIR), help="Output directory for the JSON payloads.")
    args = parser.parse_args()

    source = Path(args.source)
    if not source.exists():
        fail(f"数据源文件不存在：{source}")
    output = Path(args.output)

    print(f"[1/4] 读取 {source.name}")
    workbook = openpyxl.load_workbook(source, read_only=True, data_only=True)
    missing = [name for name in REQUIRED_SHEETS if name not in workbook.sheetnames]
    if missing:
        fail(f"工作簿缺少工作表：{'、'.join(missing)}")
    print(f"  ok  {len(workbook.sheetnames)} 个工作表全部存在")

    generated_at = datetime.now().astimezone().isoformat(timespec="seconds")
    source_mtime = datetime.fromtimestamp(source.stat().st_mtime).astimezone().isoformat(timespec="seconds")
    meta = {
        "module": "Innovation Output",
        "sourceFileName": source.name,
        "dataVersion": DATA_VERSION,
        "scriptVersion": SCRIPT_VERSION,
        "generatedAt": generated_at,
        "sourceFileLastModified": source_mtime,
        "studyPeriod": {"startYear": 2000, "endYear": 2025},
        "observedRange": {"startYear": 2014, "endYear": 2025},
        "countingNote": "区域按专利唯一ID去重；城市按城市内部专利唯一ID去重；企业关联按企业—专利组合计数。",
    }

    # ---- headline figures -------------------------------------------------
    print("[2/4] 校验总体指标")
    summary_rows = sheet_records(workbook, "总体筛选结果")
    summary = {cell(row.get("指标")): row for row in summary_rows}
    overview_kpis = {
        "mainSamplePatents": number(summary["主样本专利总量"].get("数值"), "主样本专利总量"),
        "rawKeywordHits": number(summary["截图原始关键词命中"].get("数值"), "截图原始关键词命中"),
        "extendedOrIpcAdded": number(summary["扩展词/IPC补充召回"].get("数值"), "扩展词/IPC补充召回"),
        "screenedCandidates": number(summary["初筛候选专利总量"].get("数值"), "初筛候选专利总量"),
        "highConfidence": number(summary["A类：高置信低空技术候选"].get("数值"), "A类"),
        "potentiallyRelevant": number(summary["B类：正文命中待复核"].get("数值"), "B类"),
        "technicalCandidates": number(summary["发明/实用新型技术候选合计"].get("数值"), "A+B"),
        "productDesigns": number(summary["C类：低空产品外观设计"].get("数值"), "C类"),
        "enterprises": number(summary["关联目标企业数"].get("数值"), "关联目标企业数"),
        "enterprisePatentLinks": number(summary["企业—专利关联数量"].get("数值"), "企业—专利关联数量"),
        "crossCityPatents": number(summary["跨城市共同申请候选专利"].get("数值"), "跨城市共同申请"),
        "ipcB64uCandidates": 0,
        "inventionCandidates": 0,
        "utilityCandidates": 0,
    }
    for key, expected in EXPECTED.items():
        if key in ("ipcB64uCandidates", "inventionCandidates", "utilityCandidates", "cityDedupSum"):
            continue
        check(key, overview_kpis[key], expected)
    if overview_kpis["highConfidence"] + overview_kpis["potentiallyRelevant"] != overview_kpis["technicalCandidates"]:
        raise BuildError("A 类与 B 类之和应等于发明/实用新型技术候选合计")
    if overview_kpis["highConfidence"] + overview_kpis["potentiallyRelevant"] + overview_kpis["productDesigns"] != overview_kpis["screenedCandidates"]:
        raise BuildError("A + B + C 应等于初筛候选总量")

    # ---- annual sheet -----------------------------------------------------
    annual_rows = sheet_records(workbook, "年度统计_全部候选")
    years = [number(row.get("申请年份"), "申请年份") for row in annual_rows]
    if years != list(range(2000, 2026)):
        raise BuildError("年度统计表的年份序列不是 2000—2025")
    annual = []
    for row in annual_rows:
        annual.append({
            "year": number(row.get("申请年份"), "申请年份"),
            "candidates": number(row.get("初筛候选专利唯一数"), "初筛候选专利唯一数"),
            "a": number(row.get("A_高置信技术候选"), "A_高置信技术候选"),
            "b": number(row.get("B_正文命中待复核"), "B_正文命中待复核"),
            "c": number(row.get("C_外观设计单列"), "C_外观设计单列"),
            "invention": number(row.get("发明专利"), "发明专利"),
            "utility": number(row.get("实用新型专利"), "实用新型专利"),
            "design": number(row.get("外观设计专利"), "外观设计专利"),
        })
    for field, expected in (("candidates", EXPECTED["screenedCandidates"]), ("a", EXPECTED["highConfidence"]),
                            ("b", EXPECTED["potentiallyRelevant"]), ("c", EXPECTED["productDesigns"])):
        check(f"年度 {field} 合计", sum(item[field] for item in annual), expected)
    check("年度发明合计", sum(item["invention"] for item in annual), EXPECTED["inventionCandidates"])
    check("年度实用新型合计", sum(item["utility"] for item in annual), EXPECTED["utilityCandidates"])
    check("年度外观设计合计", sum(item["design"] for item in annual), EXPECTED["productDesigns"])
    observed = [item["year"] for item in annual if item["candidates"] > 0]
    if observed and (min(observed), max(observed)) != (2014, 2025):
        raise BuildError(f"观测年份应为 2014—2025，实际为 {min(observed)}—{max(observed)}")
    if any(item["year"] < 2014 and item["candidates"] != 0 for item in annual):
        raise BuildError("2014 年前的年度统计存在非零候选，与筛选结果不符")
    if any(item["a"] + item["b"] + item["c"] != item["candidates"] for item in annual):
        raise BuildError("逐年 A+B+C 与候选总数不一致")

    # ---- city sheets ------------------------------------------------------
    city_rows = sheet_records(workbook, "九市总体统计")
    city_summary = {}
    for row in city_rows:
        city = cell(row.get("城市"))
        if city not in CITIES:
            raise BuildError(f"城市名称不在九市范围内：{city}")
        city_summary[city] = {
            "city": city,
            "candidates": number(row.get("候选专利唯一数_市内去重"), "候选专利唯一数_市内去重"),
            "a": number(row.get("A_高置信候选_市内去重"), "A_高置信候选_市内去重"),
            "b": number(row.get("B_待复核_市内去重"), "B_待复核_市内去重"),
            "c": number(row.get("C_外观设计_市内去重"), "C_外观设计_市内去重"),
            "enterprises": number(row.get("关联企业数"), "关联企业数"),
            "links": number(row.get("企业—专利关联数量"), "企业—专利关联数量"),
        }
    if sorted(city_summary) != sorted(CITIES):
        raise BuildError("九市总体统计未覆盖全部九市")
    city_dedup_sum = sum(item["candidates"] for item in city_summary.values())
    check("九市市内去重合计", city_dedup_sum, EXPECTED["cityDedupSum"])
    if city_dedup_sum - EXPECTED["screenedCandidates"] != EXPECTED["crossCityPatents"]:
        raise BuildError("九市合计与区域唯一数之差应等于跨城市共同申请专利数")

    city_annual_rows = sheet_records(workbook, "九市年度统计")
    city_annual: dict[str, list[dict[str, int]]] = {city: [] for city in CITIES}
    for row in city_annual_rows:
        city = cell(row.get("城市"))
        if city not in city_annual:
            raise BuildError(f"九市年度统计出现未登记城市：{city}")
        city_annual[city].append({
            "year": number(row.get("申请年份"), "申请年份"),
            "candidates": number(row.get("候选专利唯一数_市内去重"), "候选专利唯一数_市内去重"),
            "a": number(row.get("A_高置信候选"), "A_高置信候选"),
            "b": number(row.get("B_正文命中待复核"), "B_正文命中待复核"),
            "c": number(row.get("C_外观设计"), "C_外观设计"),
        })
    for city in CITIES:
        rows = sorted(city_annual[city], key=lambda item: item["year"])
        if [item["year"] for item in rows] != list(range(2000, 2026)):
            raise BuildError(f"{city} 年度统计年份不完整")
        city_annual[city] = rows
        if sum(item["candidates"] for item in rows) != city_summary[city]["candidates"]:
            raise BuildError(f"{city} 年度合计与九市总体统计不一致")
        for field in ("a", "b", "c"):
            if sum(item[field] for item in rows) != city_summary[city][field]:
                raise BuildError(f"{city} 年度 {field} 合计与总体统计不一致")
    print("  ok  九市年度合计与九市总体统计逐市一致")

    # ---- type structure ---------------------------------------------------
    type_rows = sheet_records(workbook, "专利类型结构")
    patent_types: dict[str, dict[str, int]] = {key: {name: 0 for name in PATENT_TYPES} for key in ("A", "B", "C")}
    for row in type_rows:
        tier = TIER_KEYS.get(cell(row.get("筛选层级")))
        patent_type = cell(row.get("专利类型"))
        if tier is None or patent_type not in PATENT_TYPES:
            raise BuildError(f"专利类型结构出现未知组合：{cell(row.get('筛选层级'))} / {patent_type}")
        patent_types[tier][patent_type] = number(row.get("专利唯一数量"), "专利唯一数量")
    for tier, expected in EXPECTED_TYPES.items():
        if patent_types[tier] != expected:
            raise BuildError(f"{tier} 类专利类型结构为 {patent_types[tier]}，应为 {expected}")
    check("A 类发明", patent_types["A"]["发明专利"], EXPECTED_TYPES["A"]["发明专利"])
    check("C 类外观设计", patent_types["C"]["外观设计专利"], EXPECTED_TYPES["C"]["外观设计专利"])

    # ---- technology domains ----------------------------------------------
    domain_rows = sheet_records(workbook, "技术主题统计")
    domains = [{
        "name": cell(row.get("技术/应用主题")),
        "all": number(row.get("全部候选专利数"), "全部候选专利数"),
        "a": number(row.get("A类高置信候选数"), "A类高置信候选数"),
        "b": number(row.get("B类待复核数"), "B类待复核数"),
        "share": float(row.get("占全部候选比例") or 0),
        "note": cell(row.get("说明")),
    } for row in domain_rows]
    if len(domains) != 11:
        raise BuildError(f"技术主题应为 11 个，实际 {len(domains)}")

    # ---- keywords ---------------------------------------------------------
    keyword_rows = sheet_records(workbook, "关键词命中统计")
    keywords = []
    for row in keyword_rows:
        keyword = cell(row.get("关键词"))
        if keyword.lower().startswith("ipc"):
            overview_kpis["ipcB64uCandidates"] = number(row.get("命中专利唯一数"), "IPC命中")
            keywords.append({"keyword": keyword, "source": "IPC分类补充", "patents": number(row.get("命中专利唯一数"), "IPC命中"), "title": None, "abstract": None, "claims": None})
            continue
        keywords.append({
            "keyword": keyword,
            "source": cell(row.get("词表来源")),
            "patents": number(row.get("命中专利唯一数"), "命中专利唯一数"),
            "title": number(row.get("标题命中数"), "标题命中数"),
            "abstract": number(row.get("摘要命中数"), "摘要命中数"),
            "claims": number(row.get("主权项命中数"), "主权项命中数"),
        })
    check("IPC B64U 命中", overview_kpis["ipcB64uCandidates"], EXPECTED["ipcB64uCandidates"])

    # ---- enterprises ------------------------------------------------------
    enterprise_rows = sheet_records(workbook, "企业创新主体")
    enterprises = [{
        "name": cell(row.get("目标企业名称")),
        "city": cell(row.get("所属城市")),
        "registrationYear": number(row.get("注册年份"), "注册年份"),
        "candidates": number(row.get("候选专利唯一数"), "候选专利唯一数"),
        "links": number(row.get("企业—专利关联数量"), "企业—专利关联数量"),
        "a": number(row.get("A类高置信专利数"), "A类高置信专利数"),
        "b": number(row.get("B类待复核专利数"), "B类待复核专利数"),
        "c": number(row.get("C类外观设计专利数"), "C类外观设计专利数"),
    } for row in enterprise_rows]
    if len(enterprises) != EXPECTED["enterprises"]:
        raise BuildError(f"企业数实际 {len(enterprises)}，应为 {EXPECTED['enterprises']}")
    if any(not item["name"] or item["city"] not in CITIES for item in enterprises):
        raise BuildError("企业表存在空名称或城市越界的记录")
    if len({item["name"] for item in enterprises}) != len(enterprises):
        raise BuildError("企业表存在重名记录，无法作为唯一主体展示")
    check("企业—专利关联合计", sum(item["links"] for item in enterprises), EXPECTED["enterprisePatentLinks"])
    for item in enterprises:
        if item["a"] + item["b"] + item["c"] != item["candidates"]:
            raise BuildError(f"{item['name']} 的 A+B+C 与候选专利数不一致")

    # ---- candidate detail (independent recomputation) ---------------------
    print("[3/4] 从候选明细重新聚合并对账")
    detail_rows = sheet_records(workbook, "全部候选专利明细")
    patents: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    recomputed_city = {city: Counter() for city in CITIES}
    recomputed_year = Counter()
    recomputed_tier_year: dict[str, Counter[int]] = {key: Counter() for key in ("A", "B", "C")}
    recomputed_type: dict[str, Counter[str]] = {key: Counter() for key in ("A", "B", "C")}
    recomputed_domain: Counter[str] = Counter()
    recomputed_domain_a: Counter[str] = Counter()
    recomputed_domain_b: Counter[str] = Counter()
    recomputed_enterprise: Counter[str] = Counter()
    recomputed_links = 0
    cross_city: list[dict[str, Any]] = []

    for row in detail_rows:
        patent_id = cell(row.get("专利唯一ID"))
        tier_label = cell(row.get("筛选层级"))
        if patent_id in seen_ids:
            raise BuildError(f"候选明细出现重复专利ID：{patent_id}")
        seen_ids.add(patent_id)
        tier = TIER_KEYS.get(tier_label)
        if tier is None:
            raise BuildError(f"未知筛选层级：{tier_label}")
        year = number(row.get("申请年份_标准化"), "申请年份_标准化")
        patent_type = cell(row.get("专利类型_标准化"))
        cities = [city for city in split_multi(row.get("匹配城市")) if city in CITIES]
        names = split_multi(row.get("匹配企业名称"))
        themes = split_multi(row.get("技术主题标签"))
        if not cities:
            raise BuildError(f"{patent_id} 没有可识别的匹配城市")
        if not names:
            raise BuildError(f"{patent_id} 没有可识别的匹配企业")
        recomputed_links += len(names)
        for city in cities:
            recomputed_city[city]["candidates"] += 1
            recomputed_city[city][tier] += 1
            recomputed_city[city][patent_type] += 1
        recomputed_year[year] += 1
        recomputed_tier_year[tier][year] += 1
        recomputed_type[tier][patent_type] += 1
        for theme in themes:
            recomputed_domain[theme] += 1
            if tier == "A":
                recomputed_domain_a[theme] += 1
            elif tier == "B":
                recomputed_domain_b[theme] += 1
        for name in names:
            recomputed_enterprise[name] += 1
        record = {
            "id": patent_id,
            "applicationNo": cell(row.get("申请号")),
            "name": cell(row.get("专利名称")),
            "year": year,
            "type": patent_type,
            "tier": tier,
            "ipcPrimary": cell(row.get("IPC主分类号")),
            "ipcAll": cell(row.get("IPC分类号")),
            "keywords": split_multi(row.get("命中关键词")),
            "hitFields": [part.strip() for part in cell(row.get("命中字段")).replace("；", ";").split(";") if part.strip()],
            "reason": cell(row.get("分类理由")),
            "evidence": cell(row.get("原文证据片段")),
            "cities": cities,
            "enterprises": names,
            "themes": themes,
            "coapplied": cell(row.get("共同申请标记")) == "是",
            "coApplicants": number(row.get("共同申请人数"), "共同申请人数"),
            "hasGrant": cell(row.get("是否有授权公告信息")) == "是",
            "reviewStatus": cell(row.get("人工复核状态")),
        }
        patents.append(record)
        if len(cities) > 1:
            cross_city.append(record)

    check("候选明细专利数", len(patents), EXPECTED["screenedCandidates"])
    check("明细重算的企业—专利关联", recomputed_links, EXPECTED["enterprisePatentLinks"])
    check("明细重算的跨城市专利", len(cross_city), EXPECTED["crossCityPatents"])
    check("明细 A 类", recomputed_tier_year["A"].total(), EXPECTED["highConfidence"])
    check("明细 B 类", recomputed_tier_year["B"].total(), EXPECTED["potentiallyRelevant"])
    check("明细 C 类", recomputed_tier_year["C"].total(), EXPECTED["productDesigns"])

    for city in CITIES:
        if recomputed_city[city]["candidates"] != city_summary[city]["candidates"]:
            raise BuildError(f"{city} 明细重算候选数 {recomputed_city[city]['candidates']} 与汇总表 {city_summary[city]['candidates']} 不一致")
        for tier in ("A", "B", "C"):
            if recomputed_city[city][tier] != city_summary[city][tier.lower()]:
                raise BuildError(f"{city} {tier} 类明细重算与汇总表不一致")
        for patent_type in PATENT_TYPES:
            city_summary[city][{"发明专利": "invention", "实用新型专利": "utility", "外观设计专利": "design"}[patent_type]] = recomputed_city[city][patent_type]
        if city_summary[city]["invention"] + city_summary[city]["utility"] + city_summary[city]["design"] != city_summary[city]["candidates"]:
            raise BuildError(f"{city} 专利类型合计与候选数不一致")
    print("  ok  九市 × 四指标明细重算与汇总表一致（并补齐城市专利类型结构）")

    for row in annual:
        if recomputed_year[row["year"]] != row["candidates"]:
            raise BuildError(f"{row['year']} 年明细重算 {recomputed_year[row['year']]} 与年度表 {row['candidates']} 不一致")
        for tier in ("A", "B", "C"):
            if recomputed_tier_year[tier][row["year"]] != row[tier.lower()]:
                raise BuildError(f"{row['year']} 年 {tier} 类明细重算与年度表不一致")
    print("  ok  逐年 × 四指标明细重算与年度表一致")

    for tier in ("A", "B", "C"):
        for patent_type in PATENT_TYPES:
            if recomputed_type[tier][patent_type] != patent_types[tier][patent_type]:
                raise BuildError(f"{tier} 类 {patent_type} 明细重算与专利类型结构表不一致")
    print("  ok  层级 × 专利类型明细重算与结构表一致")

    for domain in domains:
        if recomputed_domain[domain["name"]] != domain["all"]:
            raise BuildError(f"技术主题 {domain['name']} 明细重算 {recomputed_domain[domain['name']]} 与统计表 {domain['all']} 不一致")
        if recomputed_domain_a[domain["name"]] != domain["a"]:
            raise BuildError(f"技术主题 {domain['name']} 的 A 类明细重算与统计表不一致")
        if recomputed_domain_b[domain["name"]] != domain["b"]:
            raise BuildError(f"技术主题 {domain['name']} 的 B 类明细重算与统计表不一致")
    print("  ok  11 个技术主题明细重算与统计表一致")

    for item in enterprises:
        if recomputed_enterprise[item["name"]] != item["candidates"]:
            raise BuildError(f"{item['name']} 明细重算 {recomputed_enterprise[item['name']]} 与企业表 {item['candidates']} 不一致")
    print("  ok  68 家企业明细重算与企业表一致")

    if set(recomputed_enterprise) != {item["name"] for item in enterprises}:
        raise BuildError("明细中的企业集合与企业表不一致")

    # ---- collaboration ----------------------------------------------------
    edge_rows = sheet_records(workbook, "企业合作边表")
    enterprise_edges = []
    for row in edge_rows:
        name_a, name_b = cell(row.get("企业名称_A")), cell(row.get("企业名称_B"))
        city_a, city_b = cell(row.get("城市_A")), cell(row.get("城市_B"))
        if name_a not in recomputed_enterprise or name_b not in recomputed_enterprise:
            raise BuildError(f"合作边引用了不在企业表中的主体：{name_a} / {name_b}")
        enterprise_edges.append({
            "source": name_a, "target": name_b,
            "sourceCity": city_a, "targetCity": city_b,
            "patents": number(row.get("共同申请候选专利数"), "共同申请候选专利数"),
            "firstYear": number(row.get("首次合作年份"), "首次合作年份"),
            "lastYear": number(row.get("末次合作年份"), "末次合作年份"),
            "sameCity": city_a == city_b,
        })
    city_edge_rows = sheet_records(workbook, "城市合作边表")
    city_edges = [{
        "source": cell(row.get("城市A")),
        "target": cell(row.get("城市B")),
        "patents": number(row.get("跨城市共同申请候选专利数"), "跨城市共同申请候选专利数"),
        "firstYear": number(row.get("首次合作年份"), "首次合作年份"),
        "lastYear": number(row.get("末次合作年份"), "末次合作年份"),
    } for row in city_edge_rows]
    if sum(edge["patents"] for edge in city_edges) != EXPECTED["crossCityPatents"]:
        raise BuildError("城市合作边专利数之和应等于跨城市共同申请专利数")
    check("企业合作边", len(enterprise_edges), 7)
    check("城市合作边", len(city_edges), 2)

    # ---- enterprise → patent index ---------------------------------------
    enterprise_patents: dict[str, list[str]] = defaultdict(list)
    for record in patents:
        for name in record["enterprises"]:
            enterprise_patents[name].append(record["id"])
    for item in enterprises:
        if len(enterprise_patents[item["name"]]) != item["candidates"]:
            raise BuildError(f"{item['name']} 的专利索引条数与企业表不一致")
    print("  ok  企业—专利索引与企业表一致")

    # ---- screening rules --------------------------------------------------
    rule_rows = sheet_records(workbook, "筛选说明与规则")
    rules = [{"item": cell(row.get("项目")), "rule": cell(row.get("规则/定义")), "note": cell(row.get("说明"))} for row in rule_rows]
    if not rules:
        raise BuildError("筛选说明与规则表为空")

    # ---- compose payloads -------------------------------------------------
    print("[4/4] 写出 JSON")
    overview_kpis["inventionCandidates"] = sum(patent_types[key]["发明专利"] for key in ("A", "B"))
    overview_kpis["utilityCandidates"] = sum(patent_types[key]["实用新型专利"] for key in ("A", "B"))
    overview_kpis["cityDedupSum"] = city_dedup_sum
    for key, expected in EXPECTED.items():
        check(key, overview_kpis[key], expected)

    tiers = [{
        "key": tier,
        "name": TIER_NAMES[tier][0],
        "nameZh": TIER_NAMES[tier][1],
        "count": {"A": EXPECTED["highConfidence"], "B": EXPECTED["potentiallyRelevant"], "C": EXPECTED["productDesigns"]}[tier],
        "types": patent_types[tier],
        "inConservativeCount": tier == "A",
    } for tier in ("A", "B", "C")]
    definitions = {
        "A": "发明/实用新型，标题直接命中对象词或 IPC 含 B64U；属规则筛选的高置信候选，仍建议抽样核验。",
        "B": "发明/实用新型，仅摘要或主权项命中，标题与 IPC 均无直接证据；待逐项复核，不并入保守口径。",
        "C": "低空产品外观设计单列，不计入发明与实用新型的技术专利统计。",
    }
    for item in tiers:
        item["definition"] = definitions[item["key"]]

    write_json(output / "overview.json", {
        "meta": meta,
        "kpis": overview_kpis,
        "tiers": tiers,
        "counters": {
            "regionUnique": EXPECTED["screenedCandidates"],
            "cityDedupSum": city_dedup_sum,
            "crossCityPatents": EXPECTED["crossCityPatents"],
            "cityOvercount": city_dedup_sum - EXPECTED["screenedCandidates"],
        },
        "observedRange": {"startYear": 2014, "endYear": 2025},
        "preObservedNote": "2000—2013 年在当前筛选结果中没有候选记录；这反映词表与检索范围的观察起点，不表示珠三角当时没有低空技术创新。",
    })

    write_json(output / "screening.json", {
        "meta": meta,
        "tiers": tiers,
        "matches": {
            "rawKeywordHits": overview_kpis["rawKeywordHits"],
            "extendedOrIpcAdded": overview_kpis["extendedOrIpcAdded"],
            "screenedCandidates": overview_kpis["screenedCandidates"],
            "ipcB64uCandidates": overview_kpis["ipcB64uCandidates"],
        },
        "keywords": keywords,
        "rules": rules,
        "multiLabelWarning": "关键词之间存在重叠，命中数不能直接相加；技术主题为多标签识别。",
    })

    cumulative = 0
    annual_payload = []
    for row in annual:
        cumulative += row["a"]
        annual_payload.append({**row, "cumulativeA": cumulative})
    if cumulative != EXPECTED["highConfidence"]:
        raise BuildError("累计 A 类终值应等于 A 类总数")
    write_json(output / "annual.json", {
        "meta": meta,
        "years": annual_payload,
        "observedRange": {"startYear": min(observed), "endYear": max(observed)},
        "preObservedNote": "2014 年之前未检索到候选记录；时间轴保留 2000—2025 完整区间，且不补齐、不模拟任何年度数值。",
        "annualSource": "以专利申请年份为时间口径。",
    })

    write_json(output / "city_summary.json", {
        "meta": meta,
        "regionTotal": EXPECTED["screenedCandidates"],
        "cityDedupSum": city_dedup_sum,
        "crossCityPatents": EXPECTED["crossCityPatents"],
        "cities": [city_summary[city] for city in CITIES],
        "zeroNote": "No matched records in the current screened dataset — 当前筛选结果中无匹配记录，不代表当地不存在低空技术创新。",
    })

    write_json(output / "city_annual.json", {"meta": meta, "cities": city_annual})

    write_json(output / "patent_types.json", {
        "meta": meta,
        "tiers": [{
            "key": tier,
            "nameZh": TIER_NAMES[tier][1],
            "rows": [{
                "type": patent_type,
                "count": patent_types[tier][patent_type],
                "share": (patent_types[tier][patent_type] / {"A": EXPECTED["highConfidence"], "B": EXPECTED["potentiallyRelevant"], "C": EXPECTED["productDesigns"]}[tier]),
            } for patent_type in PATENT_TYPES],
        } for tier in ("A", "B", "C")],
        "totals": {"发明": overview_kpis["inventionCandidates"], "实用新型": overview_kpis["utilityCandidates"], "外观设计": EXPECTED["productDesigns"]},
    })

    write_json(output / "technology_domains.json", {
        "meta": meta,
        "domains": domains,
        "overlapSum": sum(domain["all"] for domain in domains),
        "multiLabel": True,
        "note": "Multi-label classification. Categories are not mutually exclusive.",
    })

    write_json(output / "enterprises.json", {
        "meta": meta,
        "enterprises": sorted(enterprises, key=lambda item: (-item["a"], -item["candidates"], item["name"])),
        "count": len(enterprises),
        "sumCandidates": sum(item["candidates"] for item in enterprises),
        "sumLinks": overview_kpis["enterprisePatentLinks"],
        "note": "同一项共同申请专利可关联多家目标企业，因此 68 家企业专利数之和大于区域专利唯一数；企业—专利关联数量与企业专利数不是同一指标。",
    })

    write_json(output / "enterprise_patents.json", {"meta": meta, "byEnterprise": {name: sorted(ids) for name, ids in enterprise_patents.items()}})

    write_json(output / "collaboration.json", {
        "meta": meta,
        "enterpriseEdges": enterprise_edges,
        "cityEdges": city_edges,
        "crossCityPatents": [{
            "id": record["id"], "name": record["name"], "year": record["year"],
            "tier": record["tier"], "cities": record["cities"], "enterprises": record["enterprises"],
        } for record in sorted(cross_city, key=lambda item: (-item["year"], item["id"]))],
        "summary": {
            "enterpriseEdges": len(enterprise_edges),
            "cityEdges": len(city_edges),
            "crossCityPatents": len(cross_city),
            "intraCityEdges": sum(1 for edge in enterprise_edges if edge["sameCity"]),
            "linkedEnterprises": len({edge["source"] for edge in enterprise_edges} | {edge["target"] for edge in enterprise_edges}),
        },
        "note": "合作边仅覆盖当前候选专利中的共同申请关系，不代表城市或企业间全部技术合作。",
    })

    write_json(output / "patents.json", {
        "meta": meta,
        "count": len(patents),
        "patents": sorted(patents, key=lambda item: (-item["year"], item["id"])),
        "excludedFields": "摘要全文、主权项全文、企业统一社会信用代码与内部企业 ID 不进入公开数据；仅保留原文证据片段。",
    })

    print(f"[DONE] {len(patents)} 项专利、{len(enterprises)} 家企业、{len(domains)} 个技术主题已写入 {output}")


if __name__ == "__main__":
    try:
        main()
    except BuildError as error:
        fail(str(error))
