"""Verify the published innovation payloads against the stated research design.

Reads only public/data/innovation/*.json — no workbook access — so it also proves
that what the browser receives is internally consistent and free of fields that
must not be published.

Run:
    python scripts/validate_innovation_data.py
"""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public" / "data" / "innovation"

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

CITIES = ["广州市", "深圳市", "珠海市", "佛山市", "东莞市", "中山市", "惠州市", "江门市", "肇庆市"]
FORBIDDEN_KEYS = (
    "企业ID", "目标企业ID", "统一社会信用代码", "信用代码", "法定代表人",
    "摘要文本", "主权项内容", "经营范围", "注册地址", "联系电话",
)

errors: list[str] = []
checks = 0


def check(label: str, condition: bool, detail: str = "") -> None:
    global checks
    checks += 1
    if condition:
        print(f"  ok   {label}{(' · ' + detail) if detail else ''}")
    else:
        print(f"  FAIL {label}{(' · ' + detail) if detail else ''}")
        errors.append(label)


def load(name: str) -> Any:
    path = DATA / name
    if not path.exists():
        print(f"[FAIL] 缺少数据文件：{path}")
        raise SystemExit(1)
    return json.loads(path.read_text(encoding="utf-8"))


def scan_keys(node: Any, path: str = "") -> None:
    if isinstance(node, dict):
        for key, value in node.items():
            if any(bad in str(key) for bad in FORBIDDEN_KEYS):
                errors.append(f"公开数据包含禁止字段 {path}.{key}")
            scan_keys(value, f"{path}.{key}")
    elif isinstance(node, list):
        for index, item in enumerate(node[:200]):
            scan_keys(item, f"{path}[{index}]")


def main() -> None:
    print("[1/4] 载入 JSON")
    overview = load("overview.json")
    screening = load("screening.json")
    annual = load("annual.json")
    city_summary = load("city_summary.json")
    city_annual = load("city_annual.json")
    patent_types = load("patent_types.json")
    domains = load("technology_domains.json")
    enterprises = load("enterprises.json")
    enterprise_patents = load("enterprise_patents.json")
    collaboration = load("collaboration.json")
    patents = load("patents.json")
    print(f"  ok   11 个文件全部存在")

    print("[2/4] 总体指标")
    kpis = overview["kpis"]
    for key, expected in EXPECTED.items():
        check(f"{key} = {expected}", kpis.get(key) == expected, f"实际 {kpis.get(key)}")
    check("A + B + C = 候选总量",
          kpis["highConfidence"] + kpis["potentiallyRelevant"] + kpis["productDesigns"] == kpis["screenedCandidates"])
    check("A + B = 技术候选合计", kpis["highConfidence"] + kpis["potentiallyRelevant"] == kpis["technicalCandidates"])
    check("发明 + 实用新型 + 外观 = 769",
          kpis["inventionCandidates"] + kpis["utilityCandidates"] + kpis["productDesigns"] == kpis["screenedCandidates"])
    check("九市合计 - 区域唯一 = 跨城市专利",
          kpis["cityDedupSum"] - kpis["screenedCandidates"] == kpis["crossCityPatents"])

    print("[3/4] 分表对账")
    rows = annual["years"]
    check("年度表为 2000—2025 共 26 行", len(rows) == 26 and rows[0]["year"] == 2000 and rows[-1]["year"] == 2025)
    check("逐年候选合计 = 769", sum(row["candidates"] for row in rows) == EXPECTED["screenedCandidates"])
    check("逐年 A 合计 = 576", sum(row["a"] for row in rows) == EXPECTED["highConfidence"])
    check("逐年 B 合计 = 120", sum(row["b"] for row in rows) == EXPECTED["potentiallyRelevant"])
    check("逐年 C 合计 = 73", sum(row["c"] for row in rows) == EXPECTED["productDesigns"])
    check("逐年 发明 合计 = 391", sum(row["invention"] for row in rows) == EXPECTED["inventionCandidates"])
    check("逐年 实用新型 合计 = 305", sum(row["utility"] for row in rows) == EXPECTED["utilityCandidates"])
    check("逐年 A+B+C = 候选", all(row["a"] + row["b"] + row["c"] == row["candidates"] for row in rows))
    check("累计 A 终值 = 576", rows[-1]["cumulativeA"] == EXPECTED["highConfidence"])
    nonzero = [row["year"] for row in rows if row["candidates"] > 0]
    check("观测范围 2014—2025", (min(nonzero), max(nonzero)) == (2014, 2025), f"{min(nonzero)}—{max(nonzero)}")
    check("2014 年前全部为零", all(row["candidates"] == 0 for row in rows if row["year"] < 2014))

    cities = city_summary["cities"]
    check("九市齐全", [item["city"] for item in cities] == CITIES)
    check("九市候选合计 = 773", sum(item["candidates"] for item in cities) == EXPECTED["cityDedupSum"])
    zero_cities = [item["city"] for item in cities if item["candidates"] == 0]
    check("零值城市为 3 个且带说明", len(zero_cities) == 3 and bool(city_summary["zeroNote"]), "、".join(zero_cities))
    check("各市类型合计 = 该市候选",
          all(item["invention"] + item["utility"] + item["design"] == item["candidates"] for item in cities))
    check("城市年度表覆盖九市 × 26 年",
          all(len(rows) == 26 for rows in city_annual["cities"].values()) and len(city_annual["cities"]) == 9)
    check("城市年度合计与总体一致",
          all(sum(row["candidates"] for row in city_annual["cities"][item["city"]]) == item["candidates"] for item in cities))

    tiers = {tier["key"]: tier for tier in patent_types["tiers"]}
    check("A 类发明 317 / 实用新型 259", tiers["A"]["rows"][0]["count"] == 317 and tiers["A"]["rows"][1]["count"] == 259)
    check("B 类发明 74 / 实用新型 46", tiers["B"]["rows"][0]["count"] == 74 and tiers["B"]["rows"][1]["count"] == 46)
    check("C 类全部为外观设计", tiers["C"]["rows"][2]["count"] == 73 and tiers["C"]["rows"][0]["count"] == 0)

    domain_rows = domains["domains"]
    check("技术主题 11 个", len(domain_rows) == 11)
    check("主题合计 = overlapSum", sum(item["all"] for item in domain_rows) == domains["overlapSum"])
    check("主题合计 > 候选总量（多标签）", domains["overlapSum"] > EXPECTED["screenedCandidates"], f"Σ={domains['overlapSum']}")
    check("主题 A + B ≤ 全部候选", all(item["a"] + item["b"] <= item["all"] for item in domain_rows))

    enterprise_rows = enterprises["enterprises"]
    check("企业数 68", len(enterprise_rows) == EXPECTED["enterprises"])
    check("企业关联合计 = 820", sum(item["links"] for item in enterprise_rows) == EXPECTED["enterprisePatentLinks"])
    check("企业专利数之和 > 区域唯一数", enterprises["sumCandidates"] > EXPECTED["screenedCandidates"], f"Σ={enterprises['sumCandidates']}")
    check("企业 A+B+C = 该企业候选", all(item["a"] + item["b"] + item["c"] == item["candidates"] for item in enterprise_rows))
    index_total = sum(len(ids) for ids in enterprise_patents["byEnterprise"].values())
    check("企业—专利索引条数 = 820", index_total == EXPECTED["enterprisePatentLinks"], f"{index_total}")
    check("索引覆盖全部企业", set(enterprise_patents["byEnterprise"]) == {item["name"] for item in enterprise_rows})

    patent_rows = patents["patents"]
    check("候选专利 769 项", len(patent_rows) == EXPECTED["screenedCandidates"])
    check("专利 ID 唯一", len({item["id"] for item in patent_rows}) == len(patent_rows))
    tier_counts = Counter(item["tier"] for item in patent_rows)
    check("层级分布 576/120/73", (tier_counts["A"], tier_counts["B"], tier_counts["C"]) == (576, 120, 73))
    type_counts = Counter(item["type"] for item in patent_rows)
    check("类型分布 391/305/73", (type_counts["发明专利"], type_counts["实用新型专利"], type_counts["外观设计专利"]) == (391, 305, 73))
    check("每项专利都有城市与企业", all(item["cities"] and item["enterprises"] for item in patent_rows))
    check("跨城市专利 4 项", sum(1 for item in patent_rows if len(item["cities"]) > 1) == EXPECTED["crossCityPatents"])
    link_total = sum(len(item["enterprises"]) for item in patent_rows)
    check("专利侧企业关联合计 = 820", link_total == EXPECTED["enterprisePatentLinks"], f"{link_total}")
    check("年份范围 2014—2025", (min(item["year"] for item in patent_rows), max(item["year"] for item in patent_rows)) == (2014, 2025))
    check("每项专利都有分类理由", all(item["reason"] for item in patent_rows))

    collab = collaboration
    check("企业合作边 7 条", len(collab["enterpriseEdges"]) == 7)
    check("城市合作边 2 条", len(collab["cityEdges"]) == 2)
    check("城市合作边专利合计 = 4", sum(edge["patents"] for edge in collab["cityEdges"]) == EXPECTED["crossCityPatents"])
    check("跨城市专利清单 4 项", len(collab["crossCityPatents"]) == EXPECTED["crossCityPatents"])
    check("合作边主体均在企业表内",
          {edge["source"] for edge in collab["enterpriseEdges"]} | {edge["target"] for edge in collab["enterpriseEdges"]}
          <= {item["name"] for item in enterprise_rows})

    print("[4/4] 口径与隐私")
    meta = overview["meta"]
    check("数据源文件名已记录", meta["sourceFileName"].endswith("_V1.0.xlsx"))
    check("数据版本 V1.0", meta["dataVersion"] == "V1.0")
    check("记录生成时间与脚本版本", bool(meta["generatedAt"]) and bool(meta["scriptVersion"]))
    tier_defs = {tier["key"]: tier["definition"] for tier in screening["tiers"]}
    check("三档定义齐全", set(tier_defs) == {"A", "B", "C"})
    check("A 类定义保留待核验措辞", "待" in tier_defs["A"] or "抽样" in tier_defs["A"], tier_defs["A"])
    check("筛选说明含限制条款", any("专家" in rule["note"] + rule["rule"] for rule in screening["rules"]))

    payloads = {
        "overview": overview, "screening": screening, "annual": annual, "city_summary": city_summary,
        "city_annual": city_annual, "patent_types": patent_types, "technology_domains": domains,
        "enterprises": enterprises, "enterprise_patents": enterprise_patents,
        "collaboration": collab, "patents": patents,
    }
    for name, payload in payloads.items():
        scan_keys(payload, name)
    check("公开数据不含企业 ID / 信用代码 / 摘要全文等字段", not any("禁止字段" in item for item in errors))

    print()
    if errors:
        print(f"[FAIL] {len(errors)} 项未通过：")
        for item in errors:
            print(f"  - {item}")
        raise SystemExit(1)
    print(f"INNOVATION DATA VALIDATION PASSED — {checks} 项检查全部通过")


if __name__ == "__main__":
    main()
