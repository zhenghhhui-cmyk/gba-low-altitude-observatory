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

## Innovation output payload (`public/data/innovation/`)

Built by `scripts/build_innovation_data.py` from the screened patent workbook only; the enterprise pipeline never writes these files. Verified by `scripts/validate_innovation_data.py`.

| File | Grain | Contents |
|---|---|---|
| `overview.json` | One snapshot | `kpis` (21,538 main sample / 723 raw keyword hits / 46 extended+IPC additions / 769 candidates / 576 A / 120 B / 73 C / 696 technical / 68 enterprises / 820 links / 4 cross-city / 117 IPC B64U / 391 invention / 305 utility / 773 city-dedup sum), the three tier definitions, and `counters` recording region-unique vs city-dedup. |
| `screening.json` | Tier / keyword / rule | A/B/C definitions with patent-type splits, 24 keyword hit counts plus IPC B64U, and the 15 screening rules copied from the workbook. |
| `annual.json` | Application year | 2000–2025 rows with `candidates`, `a`, `b`, `c`, `invention`, `utility`, `design`, `cumulativeA`. Years before 2014 are all zero and kept, not imputed. |
| `city_summary.json` | City | Nine cities with `candidates`, `a`, `b`, `c`, `invention`, `utility`, `design`, `enterprises`, `links`; plus `regionTotal` (769), `cityDedupSum` (773), `crossCityPatents` (4) and the zero-value note. |
| `city_annual.json` | City × year | `cities[city]` holds 26 rows of `candidates` / `a` / `b` / `c`. |
| `patent_types.json` | Tier × patent type | A (317/259/0), B (74/46/0), C (0/0/73) with within-tier shares. |
| `technology_domains.json` | Technology theme | 11 multi-label themes with `all` / `a` / `b` counts and share; `overlapSum` (1,346) documents that themes overlap. |
| `enterprises.json` | Enterprise | 68 patent-matched enterprises: `name`, `city`, `registrationYear`, `candidates`, `links`, `a`, `b`, `c`. No credit code or internal ID. |
| `enterprise_patents.json` | Enterprise → patent | `byEnterprise[name]` lists patent IDs; 820 entries in total. |
| `collaboration.json` | Edge | 7 enterprise edges, 2 city edges, 4 cross-city patents, and summary counts. |
| `patents.json` | Patent | 769 candidates: `id`, `applicationNo`, `name`, `year`, `type`, `tier`, IPC fields, hit keywords/fields, `reason`, `evidence`, `cities`, `enterprises`, `themes`, co-application flags, `reviewStatus`. Abstract and claim text are excluded. |

Counting rules for this payload: region counts dedupe by patent unique ID (769); city counts dedupe within city (sum 773, the 4 extra are cross-city co-applications counted in each city); enterprise links count enterprise ID × patent ID (820). The three figures are not interchangeable.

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
