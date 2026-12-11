# Methodology and data limitations

## Population

The current working population is the latest available nine-city enterprise candidate workbook. The source labels every record with the same low-altitude-economy flag and contains keyword screening fields. No company-by-company business-evidence table was supplied for this version. Results should therefore be read as the structure of the observed candidate database, not as a verified census of firms whose principal business is low-altitude economy.

## Geography and time

City is taken from the source registration city field. It is not inferred from a precise address. The main study window is 2000–2025, based on registration year. Sixty-five source records have registration years before 2000 and are excluded from study-period figures.

Annual counts show registration-year cohorts observed in the current candidate database. They do not establish complete annual registrations. A cumulative line is labeled cumulative sample records; it is not historical active stock. Current status is a source snapshot and is not backcast to earlier years.

## Industrial classifications

The low-altitude-economy national statistical classification is the standard table issued with 发改低空〔2025〕1676号: 4 major, 23 middle and 65 minor categories, with 36 core minor categories marked "★". It is distinct from the source workbook's national-economy industry levels 1–3, which are reported separately and never mapped onto it.

Enterprise labels come from the second-round classification workbooks in `企业分类映射成果/二次分类成果/` (three tables joined on the enterprise identifier):

- **Two calibers, both published.** The **strict** caliber accepts only specific products or business activities written in the registered business scope. The **loose** caliber additionally accepts registration-template phrasing (e.g. "无人机软硬件的技术开发、应用") and catalogue-style enumeration of low-altitude items. Neither caliber is a correction of the other: strict gives a lower bound on core-industry scale, loose gives an upper bound on sector coverage. Readers must state which one they use.
- **Evidence rule.** Company names, the source's low-altitude keyword field and the registry industry code are not evidence in either caliber.
- **Label structure.** Each enterprise may receive a primary minor category plus secondary ones; the site aggregates all assigned minor codes, not just the primary.
- **Coverage.** Strict: 5,463 of 15,807 source subjects (5,427 within 2000–2025) carry at least one minor label, 41 of 65 minor categories are matched. Loose: 9,790 (9,749 in scope) across 51 minors. The Industry page counts only these classified enterprises: a record without a label never enters a numerator, a denominator or a share, and is never assigned to a residual or non-core group. The 24 unmatched minors are reported as zero for this sample, not as missing.
- **Confidence.** 高 / 中 / 低 / 待判定 reflect how strongly the business-scope text supports the label. They do not confirm that the enterprise actually operates in low-altitude activity, and all labels still require manual review before publication as findings.
- **Overlap.** Major, core/non-core and chain counts are deduplicated by enterprise inside each group. Because one enterprise can hold labels in several majors or chain segments, group counts overlap and their shares do not sum to 100%. Core and non-core overlap where an enterprise holds both a core and a non-core minor label; the identity core + non-core − both = labeled holds in every city-year cell of the slice cube.
- **Known inconsistency.** In the loose caliber, source table 03 labels 24 enterprises 核心产业 although all of their hit minors are non-core. The site recomputes the flag from the minor codes and publishes the original figure alongside (corpus 4,523 / 5,267 → 4,499 / 5,291) rather than choosing silently. The strict caliber shows no such drift.
- **Chain.** The 20/20/25 upstream/midstream/downstream mapping is a research mapping, not part of the official classification. The 12 horizontal-support categories (insurance, testing, exhibition, etc.) are marked in addition to a chain position, not as a fourth exclusive stage.
- **Business segments.** 制造 / 运营服务 / 基础设施与信息服务 / 配套服务 / 维修保障 is taken from the source's `主营业务环节` field, assigned once per enterprise, so the five segments sum exactly to the labeled total.
- **Time dimension.** The classification was performed once on the current database. Annual series attribute classified enterprises to their registration year; they are not a re-classification of each cohort. Every chart on the Industry page follows the slice bar (caliber, city, year range) and covers every year inside the range, without skipping or interpolating; a year with no classified enterprise is a measured zero. Series come from summing pre-aggregated city-year cells, not from re-aggregating records in the browser.
- **Composite city score.** The five dimensions (规模体量 log10 of sample size, 核心集聚 core share, 链条完整 chain presence, 制造强度 manufacturing share, 成长动能 recent-five-year share) are each scaled to the strongest city in the same slice (=100) and averaged with equal weights. The scores are relative within one slice, not absolute quality measures, and a small-base city can rank high on a ratio dimension. The yearly composite curve re-scores each year inside a rolling five-year window ending at that year, so 成长动能 stays meaningful instead of collapsing to a constant; that is why the curve is not pixel-identical to the single-snapshot radar.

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
