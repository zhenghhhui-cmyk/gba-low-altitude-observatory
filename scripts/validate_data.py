#!/usr/bin/env python3
"""Validate generated aggregate data and prevent private enterprise fields leaking."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public" / "data"
FORBIDDEN_KEYS = re.compile(r"信用代码|统一社会|法定代表人|电话|手机|邮箱|地址|经营范围|联系人|email|phone|address|(?<![a-zA-Z])scope(?![a-zA-Z])|businessScope|legal.?rep", re.I)
REQUIRED = ["metadata.json", "overview.json", "annual_statistics.json", "city_statistics.json", "industry_statistics.json", "chain_statistics.json", "methodology.json", "data_quality_report.json", "industry_cube.json"]


def main() -> int:
    errors: list[str] = []
    data: dict[str, object] = {}
    def has_forbidden_key(payload: object) -> bool:
        if isinstance(payload, dict):
            return any(FORBIDDEN_KEYS.search(str(key)) or has_forbidden_key(value) for key, value in payload.items())
        if isinstance(payload, list):
            return any(has_forbidden_key(item) for item in payload)
        return False

    for filename in REQUIRED:
        path = DATA / filename
        if not path.exists():
            errors.append(f"Missing {filename}")
            continue
        try:
            data[filename] = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as error:
            errors.append(f"Invalid JSON in {filename}: {error}")
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    meta = data["metadata.json"]
    overview = data["overview.json"]
    annual = data["annual_statistics.json"]
    cities = data["city_statistics.json"]
    quality = data["data_quality_report.json"]
    assert isinstance(meta, dict) and isinstance(overview, dict) and isinstance(annual, dict) and isinstance(cities, dict) and isinstance(quality, dict)
    if meta.get("enterpriseListPublic") is False and (DATA / "enterprise_master.json").exists():
        errors.append("Public enterprise detail exists while enterpriseListPublic is false.")
    if overview.get("cityCoverage") != 9:
        errors.append(f"Expected nine covered cities, got {overview.get('cityCoverage')}.")
    city_counts = overview.get("cityCount", {})
    if not isinstance(city_counts, dict) or sum(city_counts.values()) != overview.get("studyPeriodCount"):
        errors.append("City totals do not reconcile to the study-period total.")
    annual_rows = annual.get("years", [])
    if sum(int(row.get("count", 0)) for row in annual_rows) != overview.get("studyPeriodCount"):
        errors.append("Annual counts do not reconcile to the study-period total.")
    if len(annual_rows) != 26 or [row.get("year") for row in annual_rows] != list(range(2000, 2026)):
        errors.append("Annual series must include every year from 2000 through 2025.")
    if sum(item.get("count", 0) for item in overview.get("capitalTiers", [])) != overview.get("studyPeriodCount"):
        errors.append("Registration-capital tier counts do not reconcile.")
    excluded_block = overview.get("excludedInScope") or {}
    raw_study = overview.get("rawStudyPeriodCount", overview.get("studyPeriodCount"))
    if int(overview.get("studyPeriodCount") or 0) + int(excluded_block.get("count") or 0) != raw_study:
        errors.append("Study-period count plus structurally excluded subjects does not equal the raw study-period total.")
    if sum(int(row.get("count") or 0) for row in excluded_block.get("breakdown", [])) != int(excluded_block.get("count") or 0):
        errors.append("Excluded-subject breakdown does not sum to the excluded count.")
    if overview.get("officialSize", {}).get("coverage") != 0:
        errors.append("Official enterprise size coverage must remain zero until official inputs exist.")
    if quality.get("hardErrors"):
        errors.append("Data quality report contains hard errors.")
    industry = data["industry_statistics.json"]
    if isinstance(industry, dict) and industry.get("taxonomyAssignmentsAvailable"):
        coverage = industry.get("classification", {}).get("labelCoverage") or {}
        labeled = coverage.get("labeledEnterprises", 0)
        pending = coverage.get("pendingEnterprises", 0)
        if labeled + pending != overview.get("studyPeriodCount"):
            errors.append("Labeled and pending enterprises do not reconcile to the study-period total.")
        exact_labeled = int(coverage.get("looseLabeledEnterprises") or 0)
        if exact_labeled > labeled:
            errors.append("Official-exact labeled enterprises exceed broad-caliber labeled enterprises.")
        if coverage.get("linkedMinors", 0) > coverage.get("catalogMinors", 0):
            errors.append("Linked minor categories exceed the catalog size.")
        minor_sum = sum(int(node.get("enterpriseCount") or 0) for node in industry.get("minor", []))
        if minor_sum != coverage.get("links"):
            errors.append("Minor-category enterprise counts do not reconcile to the enterprise-minor link total.")
        major_sum = sum(int(node.get("enterpriseCategoryPairs") or 0) for node in industry.get("major", []))
        if major_sum < labeled:
            errors.append("Major-category counts are lower than the labeled enterprise total, which is impossible with multi-label counting.")
        core = int((industry.get("core") or {}).get("enterpriseCount") or 0)
        non_core = int((industry.get("nonCore") or {}).get("enterpriseCount") or 0)
        if core + non_core != labeled:
            errors.append("Core and non-core counts must sum exactly to the labeled enterprise total (mutually exclusive labels).")
        chain = data["chain_statistics.json"]
        chain_segments = chain.get("segments", []) if isinstance(chain, dict) else []
        chain_sum = sum(int(segment.get("enterpriseCount") or 0) for segment in chain_segments)
        if chain_sum != labeled:
            errors.append("Main-chain segment counts must sum exactly to the labeled enterprise total.")
        if any(int(segment.get("presenceEnterpriseCount") or 0) < int(segment.get("enterpriseCount") or 0) for segment in chain_segments):
            errors.append("Chain presence counts cannot fall below main-chain counts.")
        annual_labeled = industry.get("annualLabeled") or []
        if annual_labeled:
            if sum(int(row.get("labeled") or 0) for row in annual_labeled) != labeled:
                errors.append("Annual labeled counts do not sum to the labeled enterprise total.")
            if sum(int(row.get("total") or 0) for row in annual_labeled) != overview.get("studyPeriodCount"):
                errors.append("Annual in-scope totals do not sum to the study-period total.")
            annual_core = industry.get("annualCore") or {}
            for core_row, non_core_row, both_row, labeled_row in zip(
                annual_core.get("core") or [], annual_core.get("nonCore") or [],
                annual_core.get("both") or [], annual_labeled,
            ):
                # both is always 0 under the mutually exclusive core-attribute label.
                if int(core_row.get("count") or 0) + int(non_core_row.get("count") or 0) - int(both_row.get("count") or 0) != int(labeled_row.get("labeled") or 0):
                    errors.append(f"Annual core/non-core counts do not reconcile for {labeled_row.get('year')}.")
                if int(both_row.get("count") or 0) != 0:
                    errors.append(f"Annual core/non-core overlap must be zero for {labeled_row.get('year')}.")
            annual_chain = industry.get("annualChain") or {}
            for index, labeled_row in enumerate(annual_labeled):
                segment_sum = sum(int((values or [])[index].get("count") or 0) for values in annual_chain.values() if len(values or []) > index)
                if segment_sum < int(labeled_row.get("labeled") or 0):
                    errors.append(f"Annual chain counts fall below labeled enterprises for {labeled_row.get('year')}.")
        city_year = industry.get("cityYearLabeled") or {}
        if city_year:
            city_labeled_sum = sum(int(row.get("labeled") or 0) for rows in city_year.values() for row in rows)
            if city_labeled_sum != labeled:
                errors.append("City-by-year labeled counts do not sum to the labeled enterprise total.")
            if sum(int(row.get("total") or 0) for rows in city_year.values() for row in rows) != overview.get("studyPeriodCount"):
                errors.append("City-by-year in-scope totals do not sum to the study-period total.")
        calibers = industry.get("calibers") or {}
        city_caliber = industry.get("cityCaliber") or {}
        if calibers:
            if set(calibers) != {"broad", "exact"}:
                errors.append("Caliber block must publish exactly the broad and exact calibers.")
            for name, block in calibers.items():
                if int(block.get("core") or 0) + int(block.get("nonCore") or 0) != int(block.get("labeled") or 0):
                    errors.append(f"{name} caliber core + non-core does not equal labeled.")
                if int(block.get("both") or 0) != 0:
                    errors.append(f"{name} caliber core/non-core overlap must be zero.")
                if int(block.get("labeled") or 0) > overview.get("studyPeriodCount", 0):
                    errors.append(f"{name} caliber labeled count exceeds the study-period total.")
                if sum((block.get("chainMain") or {}).values()) != int(block.get("labeled") or 0):
                    errors.append(f"{name} caliber main-chain counts do not sum to labeled enterprises.")
                # `major` is the presence count (an enterprise may touch several majors), so it
                # must be at least the labeled total; the exclusive main-major split is checked
                # inside the cube, where it has to sum exactly.
                if sum((block.get("major") or {}).values()) < int(block.get("labeled") or 0):
                    errors.append(f"{name} caliber major-presence counts fall below labeled enterprises.")
                if sum((block.get("chainPresence") or {}).values()) < int(block.get("labeled") or 0):
                    errors.append(f"{name} caliber chain presence falls below labeled enterprises.")
            broad_labeled = int(calibers["broad"].get("labeled") or 0)
            if int(calibers["exact"].get("labeled") or 0) > broad_labeled:
                errors.append("The exact caliber labels more enterprises than the broad caliber.")
            overlap = industry.get("overlap") or {}
            if overlap.get("both") != calibers["broad"].get("both") or overlap.get("looseBoth") != calibers["exact"].get("both"):
                errors.append("Overlap block does not match the caliber core/non-core intersection.")
            if int((industry.get("classification", {}).get("labelCoverage") or {}).get("looseLabeledEnterprises") or 0) != int(calibers["exact"].get("labeled") or 0):
                errors.append("Official-exact label coverage does not match the exact caliber labeled count.")
        if city_caliber:
            if sum(int(item.get("sample") or 0) for item in city_caliber.values()) != overview.get("studyPeriodCount"):
                errors.append("City caliber samples do not sum to the study-period total.")
            if calibers:
                for key, field in (("broadLabeled", ("broad", "labeled")), ("exactLabeled", ("exact", "labeled")), ("broadCore", ("broad", "core"))):
                    published = sum(int(item.get(key) or 0) for item in city_caliber.values())
                    expected = int((calibers.get(field[0]) or {}).get(field[1]) or 0)
                    if published != expected:
                        errors.append(f"City-level {key} ({published}) does not reconcile to the national {field[0]} caliber figure ({expected}).")
        city_segments = industry.get("citySegments") or {}
        if city_segments and calibers:
            segment_total = sum(int(value or 0) for counts in city_segments.values() for value in counts.values())
            if segment_total != int(calibers["broad"].get("labeled") or 0):
                errors.append("City business-segment counts do not sum to the broad labeled total.")
            totals = {}
            for counts in city_segments.values():
                for key, value in counts.items():
                    totals[key] = totals.get(key, 0) + int(value or 0)
            published = {row.get("key"): int(row.get("enterpriseCount") or 0) for row in industry.get("segments") or []}
            for key, value in totals.items():
                if key in published and published[key] != value:
                    errors.append(f"Segment {key} does not reconcile between the national and city breakdowns.")
    for filename in REQUIRED:
        payload = data.get(filename)
        if isinstance(payload, (dict, list)) and has_forbidden_key(payload):
            errors.append(f"Forbidden private field key found in {filename}.")
    public_enterprise = DATA / "enterprise_master.json"
    if public_enterprise.exists():
        payload = json.loads(public_enterprise.read_text(encoding="utf-8"))
        if not meta.get("enterpriseListPublic"):
            errors.append("Public enterprise list is not enabled in metadata.")
        if has_forbidden_key(payload):
            errors.append("Forbidden private field key found in enterprise_master.json.")
    if errors:
        print("DATA VALIDATION FAILED")
        for error in errors:
            print(f"- {error}")
        return 1
    print("DATA VALIDATION PASSED")
    print(f"Study-period entities: {overview['studyPeriodCount']:,}; nine-city and annual totals reconcile.")
    print("Public outputs contain aggregate data only; official size classification remains undetermined.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
