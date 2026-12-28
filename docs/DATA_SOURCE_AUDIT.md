# Data source and version audit

Audit date: 2026-12-28 (updated for the 企业分类成果3 migration and the 专利提取文件12.28 innovation migration). The files were inspected in place. No source workbook was modified or copied into this repository.

## Enterprise database versions

| File | Modified | Records | Fields | Audit result |
|---|---:|---:|---:|---|
| `广东珠三角九市-低空经济企业数据库1966-2025年.xlsx` | 2026-12-10 19:16 | 15,807 | 21 | Nine-city scope; selected as the current working source because it is the latest region-specific file. Unified credit codes are unique. |
| `低空经济企业数据库1966-2025年.xlsx` | 2026-11-24 21:45 | 88,133 | 21 | National file. All 15,807 nine-city codes are present; all 20 other fields match on those records. |
| `低空经济企业数据库1966-2025年.dta` | 2026-11-14 19:43 | 88,133 | 21 | National Stata copy; unique codes. Older than the Excel version. |

The 21 fields in the selected workbook are: unified credit code, company name, low-altitude-economy flag, low-altitude keywords, current enterprise status, legal representative, registration year, registration date, province, city, county/district, registered capital, national-economy industry levels 1–3, business-term start and end, registration authority, registered address, business scope, and source update date.

The newest nine-city workbook is an exact field-level subset of the November national Excel workbook. The user has confirmed this file, `广东珠三角九市-低空经济企业数据库1966-2025年.xlsx`, as the controlling enterprise analysis source. The older nationwide files are used only for version comparison, not as the site's statistical base.

## Related research outputs

The existing `企业总体特征统计结果.xlsx` was modified 2026-11-24 and describes a different sample of 100,750 enterprises, with 191,406 enterprise-to-minor-category associations. Its accompanying methodology says the underlying final-library source was stored under `E:\企业数据提取\低空经济企业识别成果_最终版\`; that path is not present on this machine. Those statistics do not reconcile to the current 15,807-row nine-city workbook and are not used as current counts.

The prior statistics workbook does contain a taxonomy extract with 4 major classes, 23 middle classes, 65 minor classes and 36 core minor classes. The site reuses those labels and assignments as a directory. It does not reuse counts from the old sample.

## Classification source (企业分类成果3, V3)

The controlling classification source is now `D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类成果3\企业分类结果.xlsx` (modified 2026-12-28, 13 sheets, 35 MB):

- `企业四维分类宽表`: one row per enterprise (15,742 raw rows), including `纳入九市主体`, `排除原因`, `宽口径_*` labels and `宽口径_官方精确对应`.
- `低空65小类字典`: official 4/23/65 taxonomy with 36 core minor flags.
- `排除及原因`: 384 structurally excluded subjects = 339 branches (`分支机构`) + 38 verified out-of-scope models (`已核实不属于研究范围（反低空/玩具模型）`) + 7 non-GBA (`城市不在九市`).
- Chain positions: `scripts/chain_by_code_v3.json`, extracted from V3 `work_class3/broad_rules.py` `CHAIN_BY_CODE` (上游 24 / 中游 12 / 下游 12 / 横向支撑 17 minor categories). The older `02_产业链上中下游映射表.xlsx` (20/20/25 + 12 lateral types) is kept only as a historical reference and no longer drives the site.
- The former `企业分类映射成果/二次分类成果/` three workbooks and the strict/loose calibers are retired; strict had only 18 A-grade verified subjects and is no longer published.

Reconciled V3 figures used by the site: 15,742 raw = 15,358 included (100% broad-labeled) + 384 excluded; broad 15,358 / exact 6,898 (44.91%); core 10,412 / non-core 4,946 (mutually exclusive, both = 0); main chain 8,637 / 1,286 / 706 / 4,729; 63 of 65 minors matched.

Subject-attribute columns in the same sheet (2025 snapshot, first published in 0.5.0): `原始规模` (provider size label: 大型 36 / 中型 818 / 小型 4,431 / 微型 10,049 / 未标注 24 broad), `参保人数分组` (0 人 6,281 / 1—9 人 3,863 / 10—99 人 910 / 100—299 人 135 / 300 人及以上 61 / 缺失 4,108; coverage years 2025 8,745, 2024 1,516, 2023 507, 2022 445, 2021 32, 2026 5), `年龄组_2025` (0—3 年 3,222 / 4—5 年 2,367 / 6—10 年 8,178 / 11 年及以上 1,591) and `状态归组` (存续/在业 11,031 / 注销 3,603 / 吊销 637 / 撤销 79 / 其他或未知 8). `退出状态日期` parses to an exit year for 4,018 of the 4,327 non-active firms (92.9%; 309 without a parseable date; only 58 dated 2017 or earlier): 注销 3,390 / 吊销 618 / 撤销 10, 2021 peak 853, exit-year minus registration-year peak 2 years (881).

### Three material limitations of the classification source

1. **Public business evidence is thin.** Only 18 subjects (0.12%) reach A-grade verified activity; the broad caliber's 100% coverage is a descriptive classification built from registered business scope, product affiliation, registration templates and industry/name fallbacks. The official-exact subset (6,898, 44.91%) is the high-confidence view; 175 enterprises still have unconfirmed identity and 252 have scope wording inconsistent with the latest registry text.
2. **Official size classification is unavailable.** The source lacks same-year headcount, operating revenue and total assets in usable form; statistical size is undetermined for all 15,358 subjects. Registered capital (58 in-scope values unparseable) is not a substitute.
3. **Historical dimensions are incomplete.** Low-altitude business start year, historical city attribution, year-by-year registration status and subcontracting roles are not evidenced, so annual cohorts and cumulative lines carry survivor bias and are not a historical stock series. The 0.5.0 subject-attribute fields are **2025 snapshots only**: provider size label (`原始规模`), insured-persons group (`参保人数分组`, mixed coverage years, 4,108 missing = 26.7%), registration-age group (`年龄组_2025` = 2025 − registration year) and current status group (`状态归组`). Exit dates (`退出状态日期`) exist for 4,018 of the 4,327 non-active firms (309 missing, only 58 dated 2017 or earlier), so exit charts describe the dated exit records only and support no survival or lifespan analysis.

## Selected scope and quality observations

- Selected source rows: 15,807; unique unified credit codes: 15,807; duplicate code rows: 0.
- Duplicate company-name rows: 6. These have different unified credit codes and are retained separately.
- Registration years: 1984–2025; 65 records precede the 2000–2025 study window. No record with a valid year is later than 2025.
- Study-period rows: 15,742 (nine cities, both totals reconcile). After the V3 纳入九市主体 filter: 15,358 included; 384 excluded (branches 339, anti-low-altitude/toy models 38, non-GBA 7). The nine-city and 26 annual totals both reconcile to 15,358.
- The source's low-altitude-economy flag has a single value across the workbook. It is treated as a source screening label, not individual business verification.
- Registration capital can be parsed only when its unit is explicit and supported. Other values remain in `缺失/无法解析` (58 in-scope rows).
- Current registration status is a snapshot field. It is not reconstructed as a historical status series.
- Official enterprise-size inputs and a reliable city-boundary GeoJSON were supplied separately: official size remains unavailable, while the boundary layer comes from the Tianditu nine-city export (see `public/maps/sources.json`).

## Patent and innovation output source (专利提取文件12.28, V2)

The Innovation page was migrated on 2026-12-28 to the latest patent dataset in `D:\huihui\Documents\低空经济产业研究\低空数据库\专利提取文件12.28\`. The folder was read-only during the build; none of the four workbooks is copied into the repository or into `public/`. The retired V1.0 sample workbook (`珠三角九市低空技术专利筛选结果_2000-2025_V1.0.xlsx`) is no longer read.

| File | Modified | Data rows | Fields | Sheets used | Audit result |
|---|---:|---:|---:|---|---|
| `企业低空相关专利信息表（2000-2025）.xlsx` | 2026-12-28 13:44 | 4,672 | 38 | `企业低空相关专利信息表` (+ `说明`) | Unique application numbers 4,672; 4,685 enterprise links (13 patents have 2 enterprises, all same-city); 643 enterprises; strict subset of the all-patent table (4,672 / 65,093); no 外观设计; technology level only 核心 / 支撑; rule version `LOWALT-TECH-1.0`, verification status `规则分级`. |
| `企业低空相关创新产出总表（2000-2025）.xlsx` | 2026-12-28 13:14 | 15,742 | 23 | `企业低空相关创新产出总表` (+ `说明`) | One row per directory enterprise, same order and credit codes as the all-patent enterprise table; 643 enterprises with low-altitude patents (九市 641), low patents sum 4,685 (core 2,908 + support 1,777), low invention 2,376, utility 2,309, majors 2,908 / 958 / 819, B-class pending 569 excluded; non-nine rows 7 (2 with low-altitude patents). |
| `企业全部专利信息表（2000-2025）.xlsx` | 2026-12-28 13:44 | 65,093 | 26 | `企业全部专利信息表` (+ `说明`) | Unique application numbers 65,093; 65,135 links (42 patents have 2 enterprises); 2,094 enterprises; types 发明申请 19,026 / 发明授权 10,124 / 实用新型 25,190 / 外观设计 10,753 (Σ 65,093); granted flag 47,593 at patent level; 13,458 same-name different-application-number patents kept separately; no duplicate application numbers. |
| `企业创新产出总表（2000-2025）.xlsx` | 2026-12-28 13:14 | 15,742 | 22 | `企业创新产出总表` (+ `说明`) | One row per directory enterprise; credit codes unique (15,742), 3 duplicate enterprise names (different codes, retained separately); total patent applications 65,135, invention 29,192, utility 25,190, design 10,753, granted 47,635, invention grants 11,709, B-class pending 16,147; 2,094 enterprises with any patent (13.3%); non-nine rows 7 (4 with patents). |

Reconciliation used by the site: 4,672 patents × 4,685 links × 643 enterprises; 65,093 all patents × 65,135 links × 2,094 enterprises; 4,672 is a strict subset of 65,093; nine-city totals 4,643 / 4,656 / 641 / 65,012 / 2,090 plus non-nine 29 / 29 / 2 / 81 / 4 = full 4,672 / 4,685 / 643 / 65,093 / 2,094. Non-nine-city enterprises (7): 杭州 1, 合肥 1, 韶关 1, 湘潭 1, 武汉 1, 云浮 1, 清远 1; only 杭州 (28 low patents) and 合肥 (1) have low-altitude patents. Nine-city directory counts: 广州 6,993 / 深圳 6,304 / 东莞 918 / 珠海 447 / 惠州 350 / 佛山 347 / 中山 185 / 肇庆 99 / 江门 92 = 15,735.

Source notes that differ by counting level and are kept distinct: the all-patent summary sheet gives link-level types (invention 29,192 + utility 25,190 + design 10,753 = 65,135), granted 47,635 and invention grants 11,709; at patent level the same table yields 19,026 / 10,124 / 25,190 / 10,753 = 65,093, granted 47,593 and invention-grant flag 11,667. The low-altitude summary sheet gives link-level core 2,908 / support 1,777 / invention 2,376 / majors 2,908 · 958 · 819 and patent-level 4,672 / 2,904 / 1,768 / 2,363 / 2,904 · 953 · 815. Its 「专利级（去重后）5,174 件（A 3,177 + B 1,997）」 and 「A+B 扩展上限 5,254 条关联」 describe a sensitivity upper bound that includes B-class pending items; the site publishes only the strict A-class result (4,672 patents / 4,685 links), with B-class pending 569 and technical C-class pending 12,925 disclosed as excluded.

Limitations of this source: the technical level is the product of a rule-graded second-stage classifier (combined text evidence plus IPC/CPC auxiliary candidates, `LOWALT-TECH-1.0`), not patent-by-patent manual verification; IPC/CPC hit covers 3,704 of 4,672. The A-class enterprise–patent links cover only the 15,742-enterprise directory. The low-altitude set has no 外观设计. The 643 / 2,094 enterprise attribute fields (provider size label, status, level-1 industry, four-major classification, chain position) are carried over from the existing enterprise classification mapping and contain 待判定 / 未标注 values; they are descriptive labels, not re-classified for the innovation module.

## Publication choice

Public aggregates are generated from the selected nine-city workbook. The full enterprise list is kept in the ignored `.local-data/` folder for local preview and is not written to the public JSON directory unless the explicit publication option is enabled after review. Innovation payloads publish enterprise names and patent bibliographic text from the 12.28 source tables (see DATA_SCHEMA); applicant address, unified social credit code and internal enterprise IDs are excluded and scanned by the validator.
