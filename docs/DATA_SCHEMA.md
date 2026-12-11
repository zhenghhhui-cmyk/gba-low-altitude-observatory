# Data schema

The Python pipeline owns aggregation and validation. React reads the generated JSON; it does not repeatedly aggregate the enterprise-level source workbook.

## Generated public files

| File | Grain | Contents |
|---|---|---|
| `metadata.json` | One snapshot | Source filename and modified time, row count, study window, release gates, data availability flags. No source path or enterprise identifiers. |
| `overview.json` | One snapshot | Study-period totals, city totals, registration-year totals, current status, registration-capital tiers, official-size coverage, and taxonomy availability. |
| `annual_statistics.json` | Year and available dimensions | 2000–2025 annual sample counts, cumulative sample records, growth rates, and pre-aggregated combinations of city, national-economy industry level 1, current status, and capital tier. |
| `city_statistics.json` | City | Nine-city counts, shares, annual profiles, current status, national-economy industry profile, and capital tiers. |
| `industry_statistics.json` | Taxonomy node or national-economy industry label | 4/23/65 directory with core and chain attributes. `classification.labelCoverage` records labeled vs pending enterprises, matched minors, link count and confidence mix; `major` / `middle` / `minor` carry enterprise counts (deduplicated per node), and `annualMajor` / `cityMajor` carry year and city splits. `annualLabeled` holds labeled enterprises and in-scope records per registration year, `annualCore` and `annualChain` split core/non-core/both and upstream/midstream/downstream by year, and `cityYearLabeled` holds a city × year matrix of labeled and in-scope counts. Every annual and city slice is full-sample and does not follow the top-bar filters. National-economy categories are aggregated separately from the source's industry fields. |
| `chain_statistics.json` | Chain segment | Upstream/midstream/downstream mapping with enterprise counts, `shareOfLabeled` and a city split (`byCity`). Counts are deduplicated by enterprise within a segment, so the three segments can exceed the labeled total. |
| `methodology.json` | One snapshot | Grain, time meanings, city assignment, classification source, limitations, and publication policy. |
| `data_quality_report.json` | One build | Reconciliation checks, warning counts, source metadata, and release status; no raw enterprise values. |

## Boundary payload (`public/maps/`)

Built by `scripts/build_maps.py`, not by the enterprise aggregation pipeline. Geometry is never derived from statistics.

| File | Grain | Contents |
|---|---|---|
| `gba-nine-cities.geojson` | City polygon | Nine MultiPolygon features. `properties`: `name` (matches `cities.cityOrder` and `CITIES`), `adcode` (440100–441900), `areaKm2`. Coordinates rounded to 6 decimals, EPSG:4490. |
| `city_geometry.json` | City | `areaKm2`, area-weighted `centroid`, `bbox`, `polygons`; plus `checks[]` recording the geometric area, the published municipal land area, the deviation and the source of that reference value. |
| `sources.json` | One release | Provider, acquisition route, CRS, licence, file list with SHA-256, generation time and the area cross-check conclusion. |

The province outline is not published by default. Enterprises carry a registered city, never a coordinate: `city_geometry.json` centroids are analysis anchors, not enterprise locations.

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
- Low-altitude taxonomy and chain counts use enterprise-to-category associations; one enterprise may hold several labels, so node counts overlap. `major`, `core` and `nonCore` counts are deduplicated by enterprise inside each group; `minor` counts are enterprises per minor code. Shares of labeled enterprises therefore do not sum to 100%.
- A minor code with no matched enterprise is `0`, which is a measured zero for the current sample, not a missing value. A missing association is unknown and is reported as `null` only when no classification workbook is supplied.
- Confidence counts describe text-match strength from the registered business scope. They are not evidence of actual low-altitude operations and do not change any enterprise count.
