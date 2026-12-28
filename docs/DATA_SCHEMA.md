# Data schema

The Python pipeline owns aggregation and validation. React reads the generated JSON; it does not repeatedly aggregate the enterprise-level source workbook.

## Generated public files

| File | Grain | Contents |
|---|---|---|
| `metadata.json` | One snapshot | Source filename and modified time, row count, study window, release gates, data availability flags. No source path or enterprise identifiers. |
| `overview.json` | One snapshot | Study-period totals: `studyPeriodCount = 15,358` (included nine-city subjects), `rawStudyPeriodCount = 15,742`, and `excludedInScope = { count: 384, breakdown: [{ reason, label, count }] }` (branches 339, anti-low-altitude/toy models 38, non-GBA 7). Also city totals, registration-year totals, current status, registration-capital tiers, official-size coverage, and taxonomy availability. |
| `annual_statistics.json` | Year and available dimensions | 2000–2025 annual sample counts, cumulative sample records, growth rates, and pre-aggregated combinations of city, national-economy industry level 1, current status, and capital tier. |
| `city_statistics.json` | City | Nine-city counts, shares, annual profiles, current status, national-economy industry profile, and capital tiers. |
| `industry_statistics.json` | Taxonomy node or national-economy industry label | 4/23/65 directory with core and chain attributes (V3 chain: 上游24 / 中游12 / 下游12 / 横向支撑17). `calibers.broad` / `calibers.exact` hold the two V3 calibers (definition, in-scope vs corpus labeled counts, core/non-core/both group counts with `both = 0`, main and presence chain counts, major presence counts, average labels, linked minors; `confidence` and `sales` are kept as zero placeholders only). `cityCaliber` gives each city's `sample`, `broadLabeled`, `exactLabeled`, `broadCore`; `overlap` repeats the core/non-core intersection (`both = 0`, `looseBoth = 0`). `major` / `middle` / `minor` carry enterprise counts; `major` and `minor` also carry `looseEnterpriseCount` as the exact-caliber alias. `annualMajor` / `cityMajor` / `annualLabeled` / `annualCore` / `annualChain` / `cityYearLabeled` are full-sample slices that do not follow the slice bar. `classification.labelCoverage` publishes `labeledEnterprises = 15,358`, `pendingEnterprises = 0`, and the exact aliases `looseLabeledEnterprises = 6,898` / `looseCoverage ≈ 0.4491`. National-economy categories are aggregated separately from the source's industry fields. |
| `industry_cube.json` | City × registration year (234 cells) | Pre-aggregated slice cube for the Industry page. `layout` lists **274** measure keys, `cells` is a row-major `number[][]` (26 years per city, cities in `cities` order) so a slice is a plain sum; `taxonomy`, `segments`, `chains` and `calibers` (`broad` / `exact`) describe the measures; `headline` reconciles the cube against the aggregate payload and carries the subject-attribute headline maps + `lifecycleSummary`; `lifecycle` holds the exit-record tables (2025 snapshot, not in cells); `countingNote` states the multi-label rule and the snapshot boundaries. |
| `chain_statistics.json` | Chain segment | Four V3 chain segments (`上游` 24 minors / `中游` 12 / `下游` 12 / `横向支撑` 17). `enterpriseCount` = `mainEnterpriseCount` = enterprises whose main chain (`宽口径_产业链位置`) is that segment; the four are mutually exclusive and sum to `15,358`. `presenceEnterpriseCount` counts enterprises touching the segment through any minor label (multi-label, may sum above the total). Also `shareOfLabeled`, exact-caliber counts (`looseEnterpriseCount`, `loosePresenceEnterpriseCount`) and `byCity`. |
| `methodology.json` | One snapshot | Grain, time meanings, city assignment, classification source, limitations, and publication policy. |
| `data_quality_report.json` | One build | Reconciliation checks, warning counts, source metadata, and release status; no raw enterprise values. |

## Industry slice cube (`industry_cube.json`)

Built by `scripts/build_industry_cube.py` from the V3 企业分类成果3 workbook (`企业四维分类宽表` + `低空65小类字典`) plus `scripts/chain_by_code_v3.json`; verified by `scripts/validate_industry_cube.py` (105 checks) and `tests/test_industry_cube.py`.

Why a cube rather than front-end aggregation: each enterprise belongs to exactly one city and one registration year, so cells are additive. Summing the selected cells reproduces every figure the page shows, while per-cell de-duplication keeps the counting rules intact inside each category group. Aggregating in the browser instead would require shipping 15,358 enterprise rows.

| Element | Contents |
|---|---|
| `years` / `cities` | `2000–2025` and the nine cities in display order. `cells[row]` belongs to `cities[row // 26]` at `years[row % 26]`. |
| `layout` | 274 measure keys; `cells` rows follow this order. |
| `calibers` | `broad` / `exact` with `label`, `definition`, `labeledInScope` (15,358 / 6,898), `labeledCorpus`, `averageLabelsPerLabeled`, `linkedMinors`, and an optional `note`. |
| `taxonomy` | `majors` (4), `middles` (23), `minors` (65, with `isCore`, `chain`, `lateralSupport`), `chainMinorCounts` (24/12/12/17), `lateralMinorCount` (17). |
| `segments` / `chains` / `evidenceLevels` | Business segment keys (`制造` / `运营服务` / `基础设施与信息服务` / `配套服务` / `维修保障`, currently zero-valued placeholders), chains (`上游` / `中游` / `下游` / `横向支撑`), `evidenceLevels` is empty. |
| `headline` | `corpusEnterpriseCount = inScopeEnterpriseCount = 15,358`, `excludedBefore2000 = 0`, `labeledBroadInScope = 15,358`, `labeledExactInScope = 6,898`, `broadCore = 10,412`, `broadNonCore = 4,946`, `broadBoth = 0`, `exactCore = 3,578`, `exactNonCore = 3,320`, `exactBoth = 0`, `broadMainChain`, `exactMainChain`, `broadMainMajor`, `lateralEnterprises = 4,729`, `exactEnterprises = 6,898`, `cityTotals` (`sample`, `broadLabeled`, `exactLabeled`, `broadCore`), plus the subject-attribute maps keyed by Chinese label: `broadSize` / `exactSize` (`大型/中型/小型/微型/未标注`), `broadInsured` / `exactInsured` (`0人/1—9人/10—99人/100—299人/300人及以上/数据缺失`), `broadAge` / `exactAge` (`0—3年/4—5年/6—10年/11年及以上`), `broadStatus` / `exactStatus` (`存续/在业/注销/吊销/撤销/其他或未知`), and `lifecycleSummary` (`{broad|exact}: {withExitDate, nonActive, withoutExitDate}`). |
| `lifecycle` | Top-level block, **not** part of `cells` (exit records are dated by exit year, not registration year, so they are not additive across the registration-year slice). `baseDate = "2025-12-31"`, `exitTypes = ["注销","吊销","撤销"]`, `note`, and `byCaliber.{broad,exact}`: `withExitDate` / `nonActive` / `withoutExitDate` (4,018 / 4,327 / 309 broad; 1,510 / 1,667 / 157 exact), `exitsByYear` (`{year: {注销, 吊销, 撤销}}`, 2013–2025, 2021 peak 853 = 569 + 279 + 5), `exitsByCity` (`{city: {year: {type: count}}}`), `durationByYear` (list of 22 `{years, count}` objects, years 0–21, peak 2 years = 881) and `durationByCity` (`{city: [{years, count}]}`). |
| `countingNote` | One-paragraph statement of the multi-label rule, the additivity of cells, and the 2025-snapshot boundaries of the subject-attribute measures (provider size label, insured proxy, registration age, current status, dated exits). |

Measure keys:

- `sample` (in-scope nine-city subjects = 15,358);
- `broad.{labeled,core,nonCore,both,multiChain,multiMajor,lateral,exact}` and `exact.{labeled,core,nonCore,both,multiChain,multiMajor,lateral}` — `labeled` is the set the page calls 已分类企业 (`broad.labeled = 15,358`, `exact.labeled = 6,898`); `core + nonCore = labeled` with `both = 0` because core/non-core come from the mutually exclusive V3 `宽口径_核心属性` label; `broad.exact` counts `宽口径_官方精确对应=是` and equals `exact.labeled`;
- `{broad|exact}.minor.<code>` (65), `.middle.<code>` (23), `.majorPresence.<code>` (4);
- `{broad|exact}.mainMajor.<code>` (4, exclusive split summing to `labeled`);
- `{broad|exact}.chainMain.<chain>` (4, exclusive, sums to `labeled`) and `.chainPresence.<chain>`;
- `{broad|exact}.segment.<name>` (5, zero-valued placeholder keys; excluded from the sum-to-labeled check);
- `{broad|exact}.size.{large,medium,small,micro,unknown}` (5), `.{insured}.{zero,1_9,10_99,100_299,300plus,missing}` (6), `.{age}.{0_3,4_5,6_10,11plus}` (4), `.{status}.{active,dereg,revoked,cancelled,other}` (5) — the 2025 subject-attribute snapshot; each group closes to `{caliber}.labeled`.

Invariants enforced per cell: every classified count ≤ `labeled`; `broad.labeled ≤ sample`; `exact.labeled ≤ broad.labeled`; `core + nonCore = labeled` and `both = 0`; main-major and main-chain sums equal `labeled`; a middle is between its largest minor and the sum of its minors; presence counts are ≥ main counts; each subject-attribute group (size 5, insured 6, age 4, status 5) sums to `labeled`; every count ≤ `sample`. The builder also checks the published totals against hard-coded reference figures, and the validator checks `lifecycle` internally (`withExitDate + withoutExitDate = nonActive`, duration 22 buckets 0–21, 2021 exits 853, exit types 3,390 / 618 / 10, duration peak 881) and against `headline.lifecycleSummary`.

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

## Industry page URL parameters and derived views

All Industry-page state lives in the query string and is shareable: `city` (city name; omitted = 九市合计), `from` / `to` (2000–2025 registration years), `caliber=broad|exact` (omitted = `broad`), `mode=both|add|cum` (omitted = `both`, side-by-side 逐年新增 and 累计总量 panels; `add` / `cum` show a single panel), `radar=single` (single-city profile against the nine-city average; omitted or `radar=overlay` = the default nine-city overlay, where a page-local chip row chooses which cities are overlaid, at least one, all nine by default), and `tab=major|core|chain|scale` (standalone board; omitted = the 总览 scrolling board, `overview` is never written).

Board resolution (hash > `tab` > default): `#overview|#city|#radar|#taxonomy|#source|#notes` → 总览, `#major` → 四大业态, `#core` → 核心与非核心, `#chain` → 产业链, `#scale|#lifecycle` → 规模与生命周期. An unknown hash or `tab` falls back to 总览. A `radar` parameter (`overlay` or `single`) with neither `tab` nor hash keeps 总览 and scrolls to `#radar`. Switching boards pushes a history entry and clears the hash; slice-bar changes (`caliber/city/from/to/mode/radar`) replace and keep `tab`; 重置 clears only those six slice keys; subnav anchors set the hash and drop `tab`. Board state is navigation only — all five boards read the same cube slice, so no count changes with `tab`.

`逐年新增` is the per-year sum of the cube's city-year cells for the selected cities. `累计总量` is derived in the browser as a prefix sum over the same cells from the slice's `from` year (`C(y) = Σ_{t=from..y} Add(t)`), so no extra JSON field is added; the final cumulative row equals the slice total. It is a registration-cohort accumulation, not a historical stock of active enterprises.

## Counting rules

- One row is one source enterprise record. Unified credit code is the entity key; the builder blocks duplicate or blank keys.
- The research cohort is registration years 2000–2025 inclusive and the nine specified cities.
- Annual counts are counts of cohort records by source registration year, not a complete annual registry census.
- Current status is a present-time field and is never converted into historical status.
- Registration-capital bands follow the existing research output workbook and use ten-thousand RMB as the common unit only when the source value contains an explicit supported RMB unit.
- Registration-capital bands are not official enterprise-size categories.
- Low-altitude taxonomy and chain counts use enterprise-to-category associations; one enterprise may hold several labels, so node counts overlap. `major`, `core` and `nonCore` counts are deduplicated by enterprise inside each group; `minor` counts are enterprises per minor code. Shares of labeled enterprises therefore do not sum to 100%. Main-major, main-chain, core and non-core are single-valued and sum exactly to the labeled total.
- A minor code with no matched enterprise is `0`, which is a measured zero for the current sample, not a missing value (63 of 65 minors are matched in the V3 broad caliber).
- Confidence grades exist in the V3 workbook but are not published or displayed (the payload keeps a zero-valued placeholder object for schema compatibility). They are not evidence of actual low-altitude operations and do not change any enterprise count.
- The **broad** caliber labels every one of the 15,358 in-scope nine-city subjects against the official 65-minor catalog, including product-affiliation, registration-template wording and industry/name fallbacks; it is a descriptive classification. The **exact** caliber (`官方精确对应`) is the 6,898-enterprise subset whose business wording maps directly onto the official catalog. Both are published side by side; neither is a correction of the other, and their denominators must not be mixed.
- `studyPeriodCount = 15,358` covers the included nine-city subjects; the 384 structurally excluded 2000–2025 subjects are published separately in `overview.excludedInScope` (339 branches, 38 anti-low-altitude/toy models, 7 non-GBA), so `15,358 + 384 = 15,742` reconciles to the raw study-period rows. 
- **Provider size label vs statutory size.** `{caliber}.size.*` uses the provider's `原始规模` label from the V3 workbook (no documented threshold or year). It is not the 国统字〔2017〕213号 statistical size class; statutory size remains 0 classifiable (no same-year headcount, revenue or assets). `{caliber}.insured.*` is a social-insurance snapshot (mixed years, 26.7% missing, 0 人 kept) used as a headcount proxy only.
- **Snapshot attributes.** Registration age = 2025 − registration year (bucketed 0—3 / 4—5 / 6—10 / 11+ 年), not low-altitude business experience; current status (`状态归组`) is a 2025 snapshot, never backcast. Exit records in `lifecycle` cover only the 4,018 non-active firms with a parseable exit date (309 missing; 58 dated 2017 or earlier) and support no survival or lifespan statement.
- Annual cumulative values (`累计总量`) are **registration-cohort cumulatives** summed from the slice's start year to the given year; they do not represent historical active/存续 stock and do not deduct later deregistration, revocation or relocation, even though the workbook carries exit dates for 4,018 of the 4,327 non-active firms (published separately in the `lifecycle` block).

