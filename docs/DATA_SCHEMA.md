# Data schema

The Python pipeline owns aggregation and validation. React reads the generated JSON; it does not repeatedly aggregate the enterprise-level source workbook.

## Generated public files

| File | Grain | Contents |
|---|---|---|
| `metadata.json` | One snapshot | Source filename and modified time, row count, study window, release gates, data availability flags. No source path or enterprise identifiers. |
| `overview.json` | One snapshot | Study-period totals, city totals, registration-year totals, current status, registration-capital tiers, official-size coverage, and taxonomy availability. |
| `annual_statistics.json` | Year and available dimensions | 2000–2025 annual sample counts, cumulative sample records, growth rates, and pre-aggregated combinations of city, national-economy industry level 1, current status, and capital tier. |
| `city_statistics.json` | City | Nine-city counts, shares, annual profiles, current status, national-economy industry profile, and capital tiers. |
| `industry_statistics.json` | Existing taxonomy node or national-economy industry label | 4/23/65 taxonomy directory and core/chain attributes; current low-altitude-class counts are `null` until a matching association table is supplied. National-economy categories are separately aggregated from the source's industry fields. |
| `chain_statistics.json` | Chain segment | Existing upstream/midstream/downstream mapping and counts only when entity associations are available. Otherwise counts are `null`, not zero. |
| `methodology.json` | One snapshot | Grain, time meanings, city assignment, classification source, limitations, and publication policy. |
| `data_quality_report.json` | One build | Reconciliation checks, warning counts, source metadata, and release status; no raw enterprise values. |

## Local-only records

`.local-data/enterprise_master.json` is generated only for the local preview. It contains company name, city, county/district, registration year, registration-capital tier, normalized current status, and national-economy industry labels. It excludes unified credit code, legal representative, exact address, registration authority, business scope, phone, and email. The Vite development middleware supports search, filtering, sorting, pagination, and CSV export over this reduced list.

The file is ignored by Git. It is not part of `dist/` unless a public-list release is explicitly enabled.

## Counting rules

- One row is one source enterprise record. Unified credit code is the entity key; the builder blocks duplicate or blank keys.
- The research cohort is registration years 2000–2025 inclusive and the nine specified cities.
- Annual counts are counts of cohort records by source registration year, not a complete annual registry census.
- Current status is a present-time field and is never converted into historical status.
- Registration-capital bands follow the existing research output workbook and use ten-thousand RMB as the common unit only when the source value contains an explicit supported RMB unit.
- Registration-capital bands are not official enterprise-size categories.
- Low-altitude taxonomy and chain counts use enterprise-to-category associations; they may overlap. A missing association is unknown and is not reported as zero.
