# Changelog

## 0.4.1 — 2026-12-28

- **各市核心 / 非核心补上「逐年新增 + 累计总量」视图（D 段）.** New paired chart 各市核心占比年度对比: nine city lines of 核心 ÷ 已分类 — left 逐年新增 (the year's own core / the year's own classified), right 累计总量 (running core / running classified) — 0–100% axis, tooltip sorted by share descending, selected city emphasised when the slice is a single city. New paired chart 核心与非核心企业年度结构 replaces the former two-line 年度走势: stacked bars (核心 #0B9F92 / 非核心 #8794A8, sum = classified enterprises) plus a core-share line on the right axis, drawn for the slice scope (nine-city total or the selected city). Both follow the page-level `?mode=both|add|cum` switch through `AnnualPair`, which now accepts optional `addHint` / `cumHint` panel labels.
- **Small-denominator rule.** City-year rows whose share denominator (当年新增 or 累计已分类) is below 5 are drawn as faint scatter dots and left out of the connecting line; the tooltip still shows the share, numerator and denominator and marks the row 小样本. This stops 0% / 100% swings from 1–4 firms from bending the early-year lines.
- Identity kept and checked: the last cumulative point of each city equals its `CityCoreSplit` cross-section share (珠海 81.9% … 广州 64.3%); a cumulative share is a cohort share (累计核心 ÷ 累计已分类), not a sum of yearly shares. No data, cube or URL-parameter change.

## 0.4.0 — 2026-12-28

- **Every annual dimension now has two views: 逐年新增 and 累计总量.** Added `cumulativeYearTotals()` to `src/services/industryCube.ts` (prefix sums over the slice's city-year cells; `C(y) = Σ_{t=from..y} Add(t)`, final cumulative row = slice total). Cumulative is labelled as a registration-cohort accumulation, not a historical stock of active enterprises.
- **Industry page annual view switch.** `IndustrySliceBar` has a top-level three-state control: 并排对比 (default; left 逐年新增, right 累计总量 for every annual block), 仅逐年新增 (`?mode=add`), 仅累计总量 (`?mode=cum`). State is kept in the URL with `caliber/city/from/to`; reset returns to the paired default. A/B/C/D/E/H annual charts all follow the switch; each panel has its own label, axis titles and units, and notes state that the two panels use independent y-axes and cannot be compared by bar height.
- **Radar nine-city overlay.** `CityRadar` gained tabs 单市对比 / 九市叠加 (`?radar=overlay`): nine closed profiles in the nine-city palette, one radar series per city so the legend can hide/show a city, selected slice city emphasised; mini radars and the ranked table stay. Same within-slice normalisation (九市最优=100, equal weights).
- **City core / non-core chart redone.** Removed `CoreSmallMultiples` (middle-category Top 6 bars with dark/light = contains a core minor) because it read like a city-level core/non-core enterprise chart. New `CityCoreSplit` is a 100% stacked horizontal bar per city (核心 + 非核心 = 100% of that city's classified enterprises), with counts and shares labelled in segments and repeated in a table below; the 截面 badge marks it as cross-sectional.
- **Ambiguity fixes.** Chain annual and nine-city charts now stack the exclusive main-chain position (`chainMain`, sums to classified enterprises) instead of the overlapping multi-label presence count; the national-economy annual stack adds an 其他行业（其余合计） bucket so the stack closes to all sample records; all Industry charts have axis titles/units, complete ≥10px legends, tooltips carrying both 当年新增 and 截至该年累计 values, and scope-prefixed notes; cross-section charts carry a 截面（当前切片） badge. `CityDetailPage` stale "no classification association" placeholder replaced by a link to `/industry?city=…`. Evolution A labels aligned to 逐年新增 / 累计总量 and B/C/D link to the Industry anchors.
- Docs updated: README, METHODOLOGY (two views, chart conventions, radar overlay), DATA_SCHEMA (URL parameters), HANDOFF, TEST_REPORT; `docs/UPGRADE_PROMPT_V2.md` records the confirmed design decisions.

## 0.3.0 — 2026-12-28

- **Whole site migrated to 企业分类成果3 (V3 four-dimension classification).** Data source is now `企业分类成果3/企业分类结果.xlsx` (13 sheets, 35 MB): `企业四维分类宽表` for labels, `低空65小类字典` for the 4/23/65 taxonomy, `scripts/chain_by_code_v3.json` (exported from V3 `CHAIN_BY_CODE`) for chain positions. The old `二次分类成果` three workbooks and the old strict/loose calibers are retired.
- **Population and denominators.** Raw 2000–2025 nine-city subjects are 15,742; 15,358 are 纳入九市主体 and enter every statistic (100% labeled under the broad caliber), while 384 are structurally excluded (339 branches, 38 anti-low-altitude/toy models, 7 non-GBA) and published in `overview.excludedInScope` with the breakdown. `overview.studyPeriodCount` is now 15,358, `rawStudyPeriodCount` 15,742, and all city / annual / capital / status / national-economy slices follow the 15,358 population.
- **Two published calibers.** `broad` (宽口径) covers all 15,358 in-scope subjects (63/65 minors, 1.80 labels each); `exact` (官方精确对应, `宽口径_官方精确对应=是`) is the 6,898-enterprise subset (44.91%, 2.18 labels each). Cube layout prefixes are `broad.*` / `exact.*`; `sales` and confidence measures were removed. Core / non-core read the V3 `宽口径_核心属性` label directly: 10,412 / 4,946, mutually exclusive (`both ≡ 0`, `core + nonCore = labeled`). Chain positions: 上游 24 / 中游 12 / 下游 12 / 横向支撑 17 minors; main-chain counts 8,637 / 1,286 / 706 / 4,729 sum exactly to 15,358.
- `scripts/build_data.py`: `--classification-workbook` (with `--reclass-folder` kept as alias, defaulting to `企业分类成果3/企业分类结果.xlsx`) replaces the old folder semantics; calls the new `reclass_load_taxonomy(workbook)` / `reclass_load_enterprises(workbook, taxonomy)`; removes `strict_minors`, `confidenceCounts` and `coreLooseDrift` references; rewrites warnings around broad/exact reconciliation and excluded subjects; chain payload segments become the exclusive main-chain split with `presenceEnterpriseCount` alongside.
- Validation and tests aligned: `validate_data.py` checks `{broad, exact}` calibers, `core + nonCore = labeled` with `both = 0`, `exact ≤ broad`, broad-chain sums, and excluded-subject reconciliation; `validate_industry_cube.py` rewritten to the new cube (70 checks); `tests/test_industry_cube.py` and `tests/test_build_data.py` updated (30 tests pass).
- Front-end copy cleanup: Home, Evolution, Cities, Methodology and Industry no longer mention the retired calibers, unclassified records, overlapping core/non-core or the old classification tables; chain copy uses 24/12/12/17 minor counts and the 15,358 + 384 = 15,742 identity.
- Docs updated: README, DATA_SCHEMA, METHODOLOGY, DATA_SOURCE_AUDIT, HANDOFF and TEST_REPORT.

## 0.2.2 — 2026-12-11

- **The five-dimension city evaluation no longer has a yearly variant.** Removed the "综合得分逐年走势" chart from section F on request: a yearly composite had to re-score each year inside a rolling five-year window, so the curve was not the same thing as the snapshot radar and invited comparisons between two different normalisations on one section. Section F now presents one cross-section only — the radar for the selected city against the nine-city average, the nine mini radars, and the ranked table — all scored inside the current 「城市 × 年份区间」 slice.
- Dropped `cityScoreTrend` / `ScoreTrendPoint` / `SCORE_MAX` from `src/services/industryCube.ts`; nothing else imported them. Section notes and the 「逐年口径」 limitation card now state that the five-dimension score is a cross-section, is **not** broken down by year, and that scores from different slices are not directly comparable.
- All other year-by-year blocks are unchanged: A 逐年已分类与核心占比, B 九市逐年堆叠, C 四大业态与业务环节逐年, D 核心/非核心逐年, E 链条逐年, H 国民经济一级行业逐年.

## 0.2.1 — 2026-12-11

- **Renamed the site to PRD珠三角** (`PRD珠三角 · 低空经济产业观测平台`). Updated the document title, header brand, footer, home hero (`PRD 珠三角 / Pearl River Delta`), the coverage card label (`PRD · 9 CITIES`), `metadata.project` and the docs. Repository and Netlify site ids are unchanged.
- **The Industry page now counts only classified enterprises.** "有标签 / 待判定 / 有标签率 / 覆盖率" are gone from every section: the base unit is 已分类企业, and records without a label enter neither a numerator nor a denominator and are never treated as non-core. KPIs are 已分类 5,427 / 核心 4,172 / 主营制造 3,303 / 主营中游 2,995 / 含销售·贸易 3,609; the nine-city table, four-major cards, core cards, chain cards, catalog table, evidence level and limitation notes all follow the same base.
- Added `strict.sales` / `loose.sales` to the cube (sales/trade flag intersected with the classified set), because the sample-wide flag (8,188) would have produced a 150.9% share against 5,427. Cube is now 234 cells × 224 measures; `validate_industry_cube.py` gained an upper-bound check (76 checks).
- **Every industry analysis now carries a year-by-year series.** A 逐年已分类企业与核心占比, B 九市逐年堆叠（柱高即当年九市合计）, C 四大业态逐年 + 主营业务环节逐年（五段互斥）, D 核心/非核心逐年, E 产业链逐年, F 综合得分逐年（rolling five-year window, 实线城市 vs 虚线九市均值）, H 国民经济一级行业逐年堆叠. Each year inside the slice is present; no skipping, no interpolation, zero is a measured zero.
- Added `cityScoreTrend` to `src/services/industryCube.ts`. The yearly composite re-scores each year inside a rolling five-year window so 成长动能 remains meaningful; this is why the curve is not identical to the single-snapshot radar.
- Removed the duplicated city-profile annual chart (section A already shows the slice-wide series) and switched the nine-city yearly chart from nine overlapping lines to stacked bars, which reads far better when one city dominates.
- Terminology aligned on Home, Evolution, Cities and Methodology (已分类 / 未分类, 占已分类企业) so the site no longer mixes two framing vocabularies.

## 0.2.0 — 2026-12-11

- Replaced the single classification master table with the 二次分类成果 workbooks (`01_企业产业链分类表` / `02_企业国家四大类分类表` / `03_企业核心产业属性表`). `scripts/build_data.py` now takes `--reclass-folder` instead of `--classification-workbook` / `--association-file`; `load_classification` and `load_associations` were removed.
- New loader `scripts/industry_reclass.py` normalises 15,807 enterprises into one record per company and publishes two calibers side by side: **strict** (only concrete business-activity evidence) labels 5,427 in-scope enterprises (34.5%) across 41 minors; **loose** (also accepts registration-template phrasing and catalogue-style enumeration) labels 9,749 (61.9%) across 51 minors. The previous figure of 3,142 labeled / 29 minors came from the older master table and is superseded.
- Hard gates kept: unknown city or minor, unparsable year, duplicate or blank enterprise ID, mismatched enterprise sets across the three workbooks, and strict-label drift versus the core/non-core code columns all abort the build. Loose-caliber core labels that contradict their hit minors (24 enterprises) are recomputed from the codes and disclosed on the page rather than silently rewritten: corpus 4,523 / 5,267 → 4,499 / 5,291.
- New builder `scripts/build_industry_cube.py` pre-aggregates `public/data/industry_cube.json` (234 city × year cells × 222 measures, 129 kB) in the data layer, so the Industry page slices by city and year range without any client-side aggregation. Cells are additive because each enterprise belongs to exactly one city and one year, while per-cell de-duplication keeps core + non-core − both = labeled, and each of the main-major / main-chain / segment splits summing to labeled.
- Industry page rewritten around a linked slice bar (caliber / city / year range, presets 全期·近十年·近五年·近三年, state in the URL). Sections: 切片概览, 城市内部结构 (nine-city 100% stacked major mix, coverage vs core rate, sortable 11-column table), 单城市画像 (middle Top 8, business segments, chain position, annual labeled), 四大业态, 核心与非核心 (with a 3×3 city small-multiple panel that switches the whole page to a city on click), 产业链, 城市五维雷达, 分类目录, 国民经济来源字段, 口径说明与已知局限.
- Added the five-dimension city evaluation (`CityRadar`): 规模体量 / 核心集聚 / 链条完整 / 制造强度 / 成长动能, each normalised to the strongest city in the same slice (=100), composite as an equal-weight mean, grades ≥85 领先 / ≥70 较强 / ≥55 中等 / <55 起步. A main radar compares the selected city with the nine-city average, nine mini radars switch cities, and a ranked table lists raw values behind each score.
- Added `scripts/validate_industry_cube.py` (75 read-only checks: cell identities, hierarchy additivity, reconciliation with `headline` and `industry_statistics.json`, privacy scan) and `tests/test_industry_cube.py` (11 tests, including the semicolon-only split rule and the published-cube invariants). `validate_data.py` gained caliber/city-caliber/segment reconciliation and now also scans `industry_cube.json` for private fields. 25 tests pass.
- Fixed the anchor navigation: deep links such as `/industry#radar` now re-scroll on `hashchange` and after charts mount, instead of only once on first cube load.
- New `ErrorBoundary` around routed pages so a render failure shows a message with the error instead of a blank white page (it is what surfaced a hook-order bug during development).

## 0.1.5 — 2026-12-11

- Added the Innovation Output module (`/innovation`), built from `珠三角九市低空技术专利筛选结果_2000-2025_V1.0.xlsx`. The site previously had no innovation page and had never read any patent workbook, so this is a new module rather than a data swap; the old patent summary workbook remains unused on disk.
- New builder `scripts/build_innovation_data.py` reads 12 of the 20 sheets and writes 11 payloads to `public/data/innovation/` (951 kB). It recomputes every headline figure from the 769-row candidate detail sheet and cross-checks the summary sheets, aborting on any mismatch instead of publishing a discrepancy.
- Three counting tiers are kept apart: A 576 high-confidence technical candidates (317 invention + 259 utility), B 120 potentially relevant patents awaiting review (74 + 46), C 73 product designs. `769` is labelled as screened candidates, never as confirmed low-altitude patents.
- Region counts dedupe by patent ID (769); city counts dedupe within city (773, the 4 extra being cross-city co-applications); enterprise links count enterprise × patent (820). All three are shown side by side with notes, so 773 and 820 cannot be mistaken for the region total.
- Page sections: overview KPIs with hover definitions, annual stacked candidates with a pre-2014 mark-area (no imputed years), invention/utility composition, cumulative A, a city choropleth with A/B/C/candidate switching and click-through linkage, city ranking and type structure, city annual trend, technology-domain bars and treemap (multi-label), enterprise ranking (Top 10/20/50) and a searchable/filterable enterprise table with associated patents, a co-application network plus edge tables, and a candidate-patent explorer with evidence snippets.
- 2000–2013 stay on the axis at zero and are annotated as "no candidates in the current screening"; the observed range is stated as 2014–2025 everywhere it appears.
- Added `scripts/validate_innovation_data.py` (70 read-only checks, including cross-file reconciliation, zero-city notes and a privacy field scan) and `tests/test_innovation_data.py` (5 tests). 20 tests pass.
- Privacy: 68 patent-matched enterprise names are published as required by the research design, but credit codes, internal enterprise IDs, abstracts and claim texts stay out of the payloads.

## 0.1.4 — 2026-12-11

- Added the year and city slices the industry module was missing. `build_data.py` now emits `annualLabeled` (labeled enterprises and in-scope records per registration year), `annualCore` (core / non-core / both-count by year), `annualChain` (upstream / midstream / downstream by year) and `cityYearLabeled` (a nine-city × 26-year matrix of labeled and in-scope counts). All slices are computed from the same enterprise-minor joins, so they reconcile with the existing totals.
- Industry page gained four charts: 四大业态年度构成 (stacked label counts per year with the unique labeled-enterprise count as a dashed reference line), 核心与非核心年度走势, 产业链环节年度走势, and a 九市与年度 section with a nine-city annual line chart plus a city × year heatmap. Section F is now 「九市与年度分布」.
- The heatmap uses a piecewise colour scale (0 / 1–9 / 10–49 / 50–99 / 100–199 / 200+) because labelled counts are heavily skewed; a linear scale made every cell but Shenzhen look empty.
- The 待判定 series is deliberately excluded from the core trend chart: at 12,600 it is an order of magnitude above the core/non-core lines and flattened them. The note states how to derive it per year instead.
- `validate_data.py` now asserts that annual labeled counts sum to the labeled total, annual in-scope totals sum to the study-period count, core + non-core − both reconciles per year, annual chain counts never fall below the labeled count, and the city × year matrix sums to both totals.
- Registered `HeatmapChart` and `VisualMapComponent`; the shared charts chunk grows from 263 kB to 301 kB.
- 15 tests pass; `tsc -b` and `vite build` clean.

## 0.1.3 — 2026-12-11

- Connected the enterprise classification results (`企业分类映射成果/`) to the builder. New inputs: the official 65-minor standard table, the 20/20/25 chain mapping and the one-row-per-enterprise classification master table.
- `build_data.py` now validates the classification before writing anything: every minor code must exist in the 65-category catalog, enterprise-minor pairs must be unique, the declared link count must reconcile, and each enterprise's core attribute must be reproducible from its mapped minor codes.
- Industry structure page carries real counts: 3,142 labeled enterprises (20.0% of the study period), 12,600 pending, 29 of 65 minor categories matched, 1.75 average labels per labeled enterprise. Four major categories, core/non-core split (2,943 / 900 with 701 overlapping), 20/20/25 chain structure and per-minor counts are now populated instead of "待接入".
- Added coverage KPIs, a drill-down treemap (major → middle → minor), a top-10 minor ranking, core/non-core composition bar, city × chain and city × major stacked charts, a confidence distribution, and a per-minor share column. Empty categories show `0`, distinct from a missing association.
- Home, cities, evolution and methodology pages no longer claim the association data is missing; evolution gained a four-major annual line chart and current core/non-core and chain counts.
- `validate_data.py` now reconciles labeled + pending to the study-period total, confidence counts, minor counts to the link total, and the major/core/chain floor.
- Added four classification tests (header variants, label parsing, unknown code rejection, core-attribute reconciliation); 15 tests pass.

## 0.1.2 — 2026-12-11

- Integrated the nine-city administrative boundaries exported from Tianditu (EPSG:4490 / CGCS2000) and supplied by the research team. New builder `scripts/build_maps.py` merges the nine per-city files, checks the `gb` code against each city, computes spherical area and an area-weighted centroid, and cross-checks the result against published municipal land areas (max deviation 4.5%, Zhuhai).
- Added the published payload under `public/maps/`: `gba-nine-cities.geojson` (52 KB), `city_geometry.json` and `sources.json` (provider, acquisition route, CRS, licence, area check).
- Spatial page now renders a real choropleth: metric switch between record counts, records per 100 km² and current-active share; hover read-out; click-through to the city page with filters preserved. The province outline is intentionally not published, so the nine cities keep the full canvas.
- Added city-scale spatial analysis: total area, regional density, density leader, enterprise barycentre, CR3 concentration and HHI, year-by-year barycentre displacement, plus area, density and distance-to-centre columns in the comparison matrix.
- Replaced the "boundary pending" placeholder and limitation text; methodology page now carries a boundary provenance card with a per-city area reconciliation table and marks the check as passed.
- Added `tests/test_build_maps.py` (geometry maths plus published-payload consistency); 11 tests pass.

## 0.1.1 — 2026-12-10

- Published the code base to the public repository `zhenghhhui-cmyk/gba-low-altitude-observatory` (`main` at `f20cfa1`, 6 commits, 59 files). Local history author/committer identity normalized to `zhenghhhui-cmyk`; no force push, because the remote branch had been empty.
- Recorded the release state, network path and credential handling in `docs/DEPLOYMENT.md`, `README.md` and `reports/TEST_REPORT.md`.
- Restored anonymous access on the Netlify site after `sso_login` had been enabled and returned HTTP 401 on every route.
- Enabled Netlify continuous deployment: the project is linked to the GitHub repository (`main`, GitHub App installation `191336881`), and commit `908e782` was built with `pnpm build` and published as deploy `6b1ace16ad782863072f39a8`.

## 0.1.0 — 2026-12-10

- Created the React/TypeScript/Vite/React Router/ECharts platform shell and seven research sections.
- Connected the data builder to the latest nine-city workbook as the documented working source.
- Added aggregate-only public JSON generation, local enterprise preview, data-quality reconciliation, and an enterprise-list publication gate.
- Added the existing 4/23/65 taxonomy directory and core/chain labels without reusing old-sample counts.
- Marked current classification counts, official enterprise size, and the city-boundary map as pending where source inputs are missing.
