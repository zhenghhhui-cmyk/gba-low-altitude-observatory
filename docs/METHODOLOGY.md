# Methodology and data limitations

## Population

The current working population is the latest available nine-city enterprise candidate workbook (`广东珠三角九市-低空经济企业数据库1966-2025年.xlsx`, 15,807 rows). Study-period rows (registration years 2000–2025) number 15,742. The V3 four-dimension classification workbook (`企业分类成果3/企业分类结果.xlsx`) marks 15,358 of these as 纳入九市主体; the remaining 384 are structurally excluded (339 branches, 38 anti-low-altitude/toy models, 7 non-GBA) and enter no numerator or denominator (`overview.excludedInScope` publishes the breakdown). The source also labels every record with the same low-altitude-economy flag and contains keyword screening fields; no company-by-company business-evidence table supports a verified census, so results describe the observed candidate database.

## Geography and time

City is taken from the source registration city field and, on the classified population, from the V3 workbook's 城市 field so the aggregate statistics reconcile exactly with the cube's city × year cells. It is not inferred from a precise address. The main study window is 2000–2025, based on registration year. Sixty-five source records have registration years before 2000 and are excluded from study-period figures.

Annual counts show registration-year cohorts observed in the current candidate database. They do not establish complete annual registrations. A cumulative line is labeled cumulative sample records; it is not historical active stock. Current status is a source snapshot and is not backcast to earlier years.

## Industrial classifications

The low-altitude-economy national statistical classification is the standard table issued with 发改低空〔2025〕1676号: 4 major, 23 middle and 65 minor categories, with 36 core minor categories marked "★". It is distinct from the source workbook's national-economy industry levels 1–3, which are reported separately and never mapped onto it.

Enterprise labels come from the V3 four-dimension classification workbook `企业分类成果3/企业分类结果.xlsx` (sheet `企业四维分类宽表`, one row per enterprise; 15,742 raw rows = 15,358 included + 384 excluded):

- **Two published calibers.** The **broad** caliber (宽口径, site default) assigns every one of the 15,358 in-scope nine-city subjects at least one official 65-minor category (100%, 63 of 65 minors matched, 1.80 labels per enterprise). It combines direct business evidence with product-affiliation, registration-template wording and industry/name fallbacks, so it is a descriptive classification, not proof of operating activity. The **exact** caliber (官方精确对应) is the subset whose `宽口径_官方精确对应 = 是`: 6,898 enterprises (44.91%, 2.18 labels each). The former strict caliber is no longer published. Readers must state which caliber they quote; their denominators differ.
- **Core / non-core labels.** Core and non-core come directly from the V3 `宽口径_核心属性` label, which follows the main minor only: 10,412 core / 4,946 non-core, mutually exclusive with `both ≡ 0` and summing exactly to 15,358. Recomputing the flag from the union of main and secondary minors would add 1,607 enterprises (12,019 / 8,788) and is not used.
- **Label structure.** Each enterprise has one main minor (`宽口径_主小类`) plus a semicolon-separated secondary list (`宽口径_次小类`). Minor and major-presence counts aggregate all assigned minor codes, so they overlap across categories.
- **Coverage.** Broad caliber labels 15,358 of 15,358 in-scope subjects (100%); two of the 65 minors have no matched enterprise, reported as a measured zero rather than missing. `pendingEnterprises` is 0 because the broad caliber assigns every included subject. Exact caliber labels 6,898 (44.91%).
- **Confidence.** The V3 workbook carries 高/中/低/待判定 and 归类路径 fields, but the site does not display confidence grades. Broad caliber labels remain descriptive and require review before being read as confirmed business activity.
- **Overlap.** Minor, middle and major-presence counts are deduplicated by enterprise inside each node but one enterprise can touch several categories, so they overlap. Main-major (`宽口径_大类代码`), main-chain (`宽口径_产业链位置`), and core/non-core are single-valued and each partitions the 15,358 labeled enterprises exactly.
- **Chain.** V3 chain positions come from `scripts/chain_by_code_v3.json` (exported from V3 `broad_rules.py` `CHAIN_BY_CODE`): 24 upstream, 12 midstream, 12 downstream and 17 horizontal-support minor categories. The horizontal-support segment is a fourth exclusive main-chain position (`横向支撑`), not an overlay on the other three. Main-chain counts are 上游 8,637 / 中游 1,286 / 下游 706 / 横向支撑 4,729 (sum 15,358); presence counts (enterprises touching a chain through any label) are published alongside.
- **Business segments.** The V3 workbook does not provide the old one-per-enterprise `主营业务环节` field, so the Industry page no longer publishes a business-segment chart; cube `.segment.*` keys remain zero-valued placeholders.
- **Time dimension.** The classification was performed once on the current database. Annual series attribute classified enterprises to their registration year; they are not a re-classification of each cohort. Every chart on the Industry page follows the slice bar (caliber, city, year range) and covers every year inside the range, without skipping or interpolating; a year with no classified enterprise is a measured zero. Series come from summing pre-aggregated city-year cells, not from re-aggregating records in the browser.
- **Composite city score.** The five dimensions (规模体量 log10 of sample size, 核心集聚 core share, 链条完整 chain presence, 制造强度 manufacturing share, 成长动能 recent-five-year share) are each scaled to the strongest city in the same slice (=100) and averaged with equal weights. The scores are relative within one slice, not absolute quality measures, and a small-base city can rank high on a ratio dimension. The composite is a single cross-section per slice (no yearly breakdown).

## Enterprise attributes

- Registration capital is analyzed only as registration capital. The existing capital ladder is retained: 0–10, 10–50, 50–100, 100–200, 200–500, 500–1,000, 1,000–5,000, 5,000–10,000, and over 10,000 ten-thousand RMB, plus unparsed. The builder converts only explicit supported RMB units.
- Official large/medium/small/micro classification is undetermined because the current source lacks headcount, operating revenue, total assets, and an official classification result. Registration capital is not used to infer enterprise size.
- The source has many dated variants of registration status. The display normalizes them to a small set of current-status categories and retains the raw detail only nowhere in the public output.
- The existing research outputs do not provide a confirmed founding-year ladder for this source. The site uses annual registration-year data rather than inventing additional cohort cut points.

## Space

The boundary layer is the nine-city administrative vector exported from Tianditu (national geographic information public service platform), EPSG:4490 / CGCS2000, supplied by the research team on 2026-12-11 and merged by `scripts/build_maps.py`.

- **Coverage check.** A missing city file aborts the build; every feature name must match the site's city list and every `gb` value must match the expected adcode.
- **Area check.** Areas are computed on the WGS84 sphere and compared with published municipal land areas. Deviations run from −4.5% (Zhuhai, where offshore islands and coastal water accounting differ) to +0.6% (Zhaoqing); the nine-city sum is −0.8%. The geometry is not adjusted to force agreement.
- **Assignment.** Enterprises keep their registered city only. The map colours a city by its count, its records per 100 km², or its current-active share, and the enterprise barycentre is the count-weighted mean of city centroids. No address-level geocoding is performed, so a dark patch means a city with many registered enterprises, not a specific park.
- **Barycentre drift.** The yearly displacement series measures the great-circle distance between a year's barycentre and the first observed year's barycentre. A falling line means the barycentre moved back toward its starting position; it is not cumulative path length.
- **Concentration.** CR3 and HHI are computed from city shares of the filtered sample and describe sample concentration, not market concentration.
