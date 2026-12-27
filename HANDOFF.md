# Handoff: PRD珠三角 · 低空经济产业观测平台

Updated: 2026-12-28 (0.5.0: 产业结构页拆 5 板块；新增 F 规模与生命周期板块与企业主体属性立方体 274 测度 + lifecycle 块)

## Project and sources

- Workspace: `D:\ChatGPTspace\GBA-Low-Altitude-Observatory`
- Enterprise source (controlling): `D:\huihui\Documents\低空经济产业研究\低空数据库\广东珠三角九市-低空经济企业数据库1966-2025年.xlsx` (15,807 rows, 21 fields)
- Classification source (V3): `D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类成果3\企业分类结果.xlsx` (13 sheets, 35 MB). Labels come from `企业四维分类宽表` (+ `排除及原因`), taxonomy from `低空65小类字典`.
- Taxonomy directory / chain: `企业分类映射成果\01_国家65小类标准分类映射表.xlsx` still provides the 4/23/65 directory; chain positions come from `scripts/chain_by_code_v3.json` (V3 `broad_rules.py` `CHAIN_BY_CODE`: 24/12/12/17). `02_产业链上中下游映射表.xlsx` is kept only as a historical reference.
- Retired: `企业分类映射成果\二次分类成果\` three workbooks and the strict/loose calibers.
- Original Excel/Stata files are not copied into the repo; `.gitignore` excludes spreadsheets/Stata, `.local-data/`, `.netlify/`, `dist/`, `node_modules/`.

## Final caliber decisions (do not change without a new decision)

| Item | Decision |
|---|---|
| Default caliber | 宽口径 **broad**: all 15,358 included nine-city subjects labeled (100%, 63/65 minors, 1.80 labels each) |
| Switchable caliber | 官方精确对应 **exact**: `宽口径_官方精确对应=是` → 6,898 (44.91%, 2.18 labels each) |
| Strict caliber | Retired, not published |
| Confidence | Kept in source/placeholder only; never displayed on the site |
| Core / non-core | Read V3 `宽口径_核心属性` label directly: 10,412 / 4,946, mutually exclusive, `both ≡ 0`, `core + nonCore = labeled` |
| Population | 15,742 raw 2000–2025 = 15,358 included + 384 excluded (branches 339, anti-low-altitude/toy models 38, non-GBA 7) |
| Report denominator | `overview.studyPeriodCount = 15,358`; `overview.rawStudyPeriodCount = 15,742`; `overview.excludedInScope = { count: 384, breakdown }` |
| Chain positions | `scripts/chain_by_code_v3.json`: 上游 24 / 中游 12 / 下游 12 / 横向支撑 17 minors; main-chain counts 8,637 / 1,286 / 706 / 4,729 (sum 15,358) |
| Main major | 01 = 8,920 / 02 = 706 / 03 = 1,703 / 04 = 4,029 (sum 15,358) |
| Cube | 234 cells (9 × 26) × 274 measures, prefixes `broad.*` / `exact.*`; plus top-level `lifecycle` block (exit records by exit year, not additive over registration years) |
| Subject attributes (2025 snapshot) | Provider size label `size.*` (36 / 818 / 4,431 / 10,049 / 24 broad), insured proxy `insured.*` (6,281 / 3,863 / 910 / 135 / 61 / 4,108), registration age `age.*` (3,222 / 2,367 / 8,178 / 1,591), current status `status.*` (11,031 / 3,603 / 637 / 79 / 8); each group closes to `labeled`. NOT statutory size 划型 |
| Exit records | 4,018 of 4,327 non-active firms dated (309 without date; 58 dated ≤2017); 注销 3,390 / 吊销 618 / 撤销 10; 2021 peak 853; exit-year − registration-year peak 2 years = 881; no survival/lifespan analysis |

## Implemented

- React + TypeScript + Vite + React Router + Apache ECharts frontend. Eight sections: Home, Evolution, Spatial, Industry, Innovation, Cities, Enterprises, Methodology. City detail routes use `/cities/:city`.
- Python ETL and validation: `scripts/build_data.py` (accepts `--classification-workbook`, with `--reclass-folder` as a backward-compatible alias; default resolution points at `企业分类成果3/企业分类结果.xlsx`), `scripts/industry_reclass.py` (V3 loader: `load_taxonomy(workbook)` / `load_enterprises(workbook, taxonomy)`, records expose `broad_*` / `exact_*`, meta exposes `excludedReasons`), `scripts/build_industry_payload.py`, `scripts/build_industry_cube.py`, `scripts/validate_data.py`, `scripts/validate_industry_cube.py`, `scripts/build_maps.py`, `scripts/build_innovation_data.py`, `scripts/validate_innovation_data.py`.
- `build_data.py` reconciles 15,358 included + 384 excluded = 15,742 raw; filters all aggregates (annual, city, capital, status, national-economy industry, local preview) to the 15,358 population and takes city/year on that population from the V3 workbook so city totals reconcile exactly with the cube.
- Chain payload (`chain_statistics.json`) publishes four exclusive main-chain segments (24/12/12/17 minors, 8,637/1,286/706/4,729 enterprises, sum = labeled) plus `presenceEnterpriseCount` for the multi-label presence view; `overview.chainCounts` uses the main-chain counts.
- Industry page: driven by the pre-aggregated cube with switchable `broad` / `exact` calibers, city and year range in the URL. Sections A–H, five-dimension city radar, 65-minor catalog, national-economy source field, limitations. Core/non-core cards, main-major / main-chain splits and all shares follow the cube; unclassified copy removed.
- Home / Evolution / Cities / Methodology copy synced: 15,358 included, 384 excluded, 6,898 exact (44.91%), 10,412 / 4,946 mutually exclusive, chain 24/12/12/17; no retired caliber wording remains in `src/`.
- `public/data/industry_cube.json`: rebuilt from V3 (`broad` / `exact` prefixes, `sales` and confidence measures removed); 0.4.x cube was 234 × 234, the 0.5.0 cube is 234 × 274 plus the `lifecycle` block. `CityProfile`, `CityStructure`, `CityRadar`, `IndustrySliceBar` updated; `CoreSmallMultiples` removed and replaced by `CityCoreSplit`.
- **0.4.0 annual dual views.** `cumulativeYearTotals()` in `src/services/industryCube.ts` derives `C(y) = Σ_{t=from..y} Add(t)` per slice (registration-cohort accumulation, not a historical stock; final year = slice total). `AnnualPair` renders 逐年新增 / 累计总量 side by side (default), each panel with its own title, **independent y-axis** (note states bar heights are not comparable across panels) and units; `IndustrySliceBar` has a global three-state control 并排对比 / 仅逐年新增 (`mode=add`) / 仅累计总量 (`mode=cum`) kept in the URL; reset returns to paired default. Applies to all annual blocks A/B/C/D/E/H (Industry) and the Evolution A labels. Cross-section charts (structure mix, radar, catalog, ranking) carry a 截面（当前切片） badge and do not follow the switch.
- **0.4.0 radar nine-city overlay.** `CityRadar` tabs 单市对比 / 九市叠加 (`radar=overlay`): one radar series per city in the nine-city palette (legend can hide/show cities), selected slice city emphasised with 0.14 area fill, others outline only; same within-slice normalisation (九市最优=100, equal weights). Mini radars and ranked table kept.
- **0.4.0 city core / non-core chart.** `CityCoreSplit` (new): horizontal 100% stacked bar per city (核心 + 非核心 = 100% of that city's classified enterprises), segments labelled with count and share when wide enough, sorted by core share descending; companion table with counts/shares and click-to-select city. `CoreSmallMultiples.tsx` (middle-category Top 6 with dark/light = contains a core minor) deleted because it was read as a city-level core/non-core chart.
- **0.4.0 ambiguity fixes.** Chain annual and nine-city charts stack the exclusive main-chain position (`chainMain`, sums to classified enterprises) instead of the overlapping multi-label presence count; national-economy annual stack adds 其他行业（其余合计） so the stack closes to all sample records; all Industry charts have axis titles/units (horizontal bars: category `nameLocation:'start', nameGap:14`; value axis `企业数（家）` etc.), complete legends at ≥10px, tooltips carrying both 当年新增 and 截至该年累计, and scope-prefixed notes (`城市 · 年份 · 口径`); `CityDetailPage` stale placeholder replaced by a link to `/industry?city=…`.
- URL parameters on `/industry`: `city`, `from`, `to`, `caliber=broad|exact`, `mode=both|add|cum` (default `both` omitted), `radar=overlay` (default single omitted), `tab=major|core|chain|scale` (omitted = overview). Documented in `docs/DATA_SCHEMA.md`; conventions in `docs/METHODOLOGY.md`; design decisions in `docs/UPGRADE_PROMPT_V2.md` (0.4.x) and `docs/UPGRADE_PROMPT_V3.md` (0.5.0).
- **0.5.0 Industry page split into 5 boards.** Default 总览 (A 概览 → B 城市内部结构 → G 五维评价 → H 分类目录 → I 来源字段 → ! 口径与局限, `.subnav` six anchors) + four standalone boards `?tab=major|core|chain|scale` (C 四大业态 / D 核心与非核心 / E 产业链 / F 规模与生命周期, new). `src/pages/Industry/sectionTabs.ts` (`SECTION_TABS`, `parseTab`: hash > tab > overview; `#overview|#city|#radar|#taxonomy|#source|#notes` → overview, `#major|#core|#chain` → boards, `#scale|#lifecycle` → scale; `?radar=overlay` with no tab/hash → overview + scroll to #radar; unknown tab → overview), `IndustryTabs.tsx` (`SectionTabs` role=tablist sticky at 74px desktop, ← → Home End keyboard, `n / 5` counter; `SectionPager` prev/next), `IndustryPage.tsx` renders only the active board (`.sectionBoard#panel-<key>`), notice banner folded by default (展开全文 / 查看口径与局限 →), board clicks push history + clear hash and land on the new board top when the tab bar is stuck, slice-bar changes replace and keep `tab`, reset clears only the six slice keys, subnav anchors set hash and drop `tab`. URLs verified: `/industry` (overview), `?tab=major|core|chain|scale`, `?tab=foo` → overview, `?tab=chain#core` → core, `#lifecycle` → scale, `?city=…` stays overview.
- **0.5.0 F 规模与生命周期 board (new data).** `scripts/industry_reclass.py` now reads `原始规模`, `参保人数分组`, `年龄组_2025`, `状态归组`, `退出状态日期` (and `宽口径_规模分组` alternative) with strict group validation; `build_industry_cube.py` adds 20 attribute measures per caliber (size 5, insured 6, age 4, status 5), hard-codes the published totals, builds the `lifecycle` block (`withExitDate/nonActive/withoutExitDate`, `exitsByYear`, `exitsByCity`, `durationByYear` 22 buckets, `durationByCity`), extends `headline` with the 8 attribute maps + `lifecycleSummary`, and appends the snapshot boundary note to `countingNote`. Cube `234 × 274`, `public/data/industry_cube.json` 183,174 bytes. Front-end `EnterpriseScale.tsx` (F1: summary strip follows active view, nine-city 100% stack with 规模分组（原始规模）/ 参保人数分组 switch, matching table with click-to-select city, 规模分组年度构成 paired annual charts following `?mode`) and `EnterpriseLifecycle.tsx` (F2: status + registration-age summaries, nine-city age 100% stack, registration-cohort status 100% stack, exit-year and exit-duration charts that follow city & caliber but not the registration-year slice). `CityDetailPage` placeholder → `/industry?tab=scale&city=…`; `MethodologyPage` and `EnterprisesPage` copy updated (statistical-caliber size vs provider label; no `官方大中小微` wording).
- **0.4.1 city core / non-core annual dual views.** Section D now has two paired annual charts on top of the cross-section: `各市核心占比年度对比` (nine city lines of 核心 ÷ 已分类; left 当年新增核心 ÷ 当年新增已分类, right 累计核心 ÷ 累计已分类, y 0–100%, tooltip sorted by share, selected city emphasised) and `核心与非核心企业年度结构` (stacked bars 核心 #0B9F92 / 非核心 #8794A8 with 堆叠合计 = 已分类, plus a core-share line on a right-hand 0–100% axis, for the slice scope = nine-city total or the selected city) which replaces the old two-line 年度走势 chart. Both go through `AnnualPair` (new optional `addHint` / `cumHint` props) and follow `?mode=both|add|cum`. City-year rows with < 5 classified enterprises in the share denominator are drawn as faint scatter dots and excluded from the connecting line (`SMALL_DENOM = 5` in `IndustryPage.tsx`), while tooltips still show the share, numerator, denominator and a 小样本 flag; `cityCoreSeries` is derived in the browser from `yearTotals` + `cumulativeYearTotals` per city. Checked identity: final cumulative share = `CityCoreSplit` share (珠海 81.9% … 广州 64.3%); no data, cube or URL change.
- Innovation module unchanged (independent patent sample; 11 JSON payloads under `public/data/innovation/`).
- Netlify config in `netlify.toml` uses `pnpm build`, publishes `dist`, pins Node 24.22.3, SPA fallback.
- Chinese README, DATA_SCHEMA, METHODOLOGY, DATA_SOURCE_AUDIT, CHANGELOG, DEPLOYMENT and TEST_REPORT updated.

## Data findings and limits

- `studyPeriodCount` 15,358; raw study-period rows 15,742. City totals sum to 15,358: 广州 6,919, 深圳 6,133, 珠海 431, 佛山 308, 东莞 888, 中山 180, 惠州 324, 江门 86, 肇庆 89 (matches cube `cityTotals`).
- Source rows 15,807; 65 records precede 2000; 15,742 in 2000–2025. Six same-name cases with distinct codes kept separately.
- Current active/operating snapshot: 11,031 (status is a snapshot, never backcast).
- Broad 15,358 (100%) / exact 6,898 (44.91%); 63/65 minors matched; average labels 1.80 broad / 2.18 exact.
- Core 10,412 (67.8%) / non-core 4,946 (32.2%), mutually exclusive. Exact caliber: core 3,578 / non-core 3,320.
- Broad main major: 01 8,920 / 02 706 / 03 1,703 / 04 4,029. Broad main chain: 上游 8,637 / 中游 1,286 / 下游 706 / 横向支撑 4,729.
- Broad presence chain (multi-label): 上游 10,579 / 中游 3,388 / 下游 1,068 / 横向支撑 8,267 — not additive, kept as `presenceEnterpriseCount`.
- Broad lateral-support enterprises 4,729. 58 in-scope registration-capital values unparseable.
- The V3 workbook's confidence grades (高/中/低/待判定) and evidence paths are not displayed; broad caliber is descriptive, A-grade verified activity is only 18 subjects (see DATA_SOURCE_AUDIT).
- Statutory (国统字〔2017〕213号) size remains undetermined: no same-year headcount/revenue/assets, 0 classifiable; capital is not a substitute. The F board publishes the **provider's** `原始规模` label instead (大型 36 / 中型 818 / 小型 4,431 / 微型 10,049 / 未标注 24 broad; 32 / 488 / 2,190 / 4,184 / 4 exact) and labels it as such everywhere.
- Insured-persons proxy (broad): 0 人 6,281 / 1—9 人 3,863 / 10—99 人 910 / 100—299 人 135 / 300 人及以上 61 / 缺失 4,108 (26.7%); coverage years 2025 8,745, 2024 1,516, 2023 507, 2022 445, 2021 32, 2026 5; exact: 2,728 / 1,710 / 562 / 112 / 51 / 1,735.
- Registration age (2025 − registration year, broad): 0—3 年 3,222 / 4—5 年 2,367 / 6—10 年 8,178 / 11 年及以上 1,591 (exact 1,486 / 1,048 / 3,453 / 911); a registration-year difference, not low-altitude business age.
- 2025 status snapshot (broad): 存续/在业 11,031 / 注销 3,603 / 吊销 637 / 撤销 79 / 其他或未知 8 (exact 5,231 / 1,443 / 204 / 17 / 3).
- Exit records (broad): 4,018 dated of 4,327 non-active (92.9%), 309 without date; 注销 3,390 / 吊销 618 / 撤销 10; 2021 peak 853 (569 + 279 + 5); only 58 dated 2017 or earlier (no 2000–2012 dated exits); duration peak 2 years = 881. Exact caliber: 1,510 / 1,667 / 157. No survival rate / lifespan / mortality figures are published; validator and tests forbid those words plus 低空业务年限 / 低空经营年限 / 官方划型.
- Boundary layer: Tianditu nine-city vector, EPSG:4490, geometric area 54,724.6 km², per-city deviation −4.5%～+0.6%; enterprises assigned to city centroids only.
- Innovation sample: 21,538 main-sample patents, 769 candidates = 576 A + 120 B + 73 C; 68 enterprises, 820 links, 4 cross-city co-applications; region 769 vs city sum 773 vs enterprise links 820 must not be mixed.

## Validation already run (2026-12-28)

- `python scripts/validate_data.py`: DATA VALIDATION PASSED (15,358 study-period entities; nine-city / annual / capital / labeled reconciliation; broad/exact calibers and excluded-subject breakdown).
- `python scripts/validate_industry_cube.py`: INDUSTRY CUBE VALIDATION PASSED — 105 checks (274 measures, attribute-group closure per cell, hard-coded group totals, lifecycle reconciliation, forbidden-word scan).
- `python scripts/validate_innovation_data.py`: 70 checks passed.
- `python -m unittest discover -s tests -v`: 32 tests passed (new `test_subject_attribute_groups_close_to_labeled`, `test_lifecycle_exit_records_reconcile`).
- `npx tsc -b`: clean. `pnpm build`: clean (0.5.0 entry `assets/index-B-zFSx68.js` 270.27 kB / gzip 86.67 kB, CSS `index-n0wPLt1D.css` 64.47 kB / gzip 14.14 kB, `IndustryPage-Ciae4ntn.js` 103.76 kB / gzip 27.66 kB, `Chart-Jz1kNGR3.js` 355.55 kB, `ChartCard-NWlRY2c5.js` 328.05 kB / gzip 112.19 kB, `EvolutionPage-CzfcCGjd.js`, `CityDetailPage-CL7NwM5Y.js`, `MethodologyPage-apEkWifP.js`, `EnterprisesPage-B5Uat55Y.js`).
- 0.5.0 browser E2E (headless Chrome via CDP against `pnpm preview`, 75 checks, 0 failed): single mounted panel on every route (`/industry`, `?tab=major|core|chain|scale`, `?tab=foo`→overview, `?tab=chain#core`→core, `#lifecycle`→scale, `?city=…`→overview, `?radar=overlay`→overview + radar in view + overlay active); default notice folded, toggle expands/collapses; subnav and notice-jump anchors scroll and set hash without `tab`; board clicks push history (router idx grows), back/forward restore boards; sticky tab bar at 74px and board switch lands on the new board top; pager prev/next; keyboard ← → Home End with focus; F1 size view numbers (36/818/4,431/10,049/24, 5.6% 大中型) and 参保人数分组 switch (summary strip + table headers → 6 groups, 6,281/3,863/910/135/61/4,108, 4,969 家 32.4%) surviving a board round-trip; F1 annual pair follows `?mode=add`; F2 summary numbers (11,031/3,603/637/87; 3,222/2,367/8,178/1,591), exit annotations (4,018/881/2017/309), exit charts independent of `from/to`; table row click selects city (珠海 432) and keeps `tab`; reset → `?tab=scale` only; exact caliber deep link (6,898 / 32 / 520 / 1,510); no JS errors; 390px mobile and 1440px desktop have no horizontal page overflow, mobile tab row scrolls horizontally.
- 0.4.1 browser checks (headless Chrome, local preview): `/industry` default paired view (A: 左逐年新增 右累计总量, independent y-axes), `?mode=cum&radar=overlay` (single cumulative chart + nine-city overlay radar with 9 coloured outlines and nine-city legend), B mix + nine-city annual, C four majors, D `CityCoreSplit` 100% stacked bars (珠海 81.9% top, 广州 64.3% bottom) + table, E main-chain annual/nine-city, H 其他行业（其余合计） stack closes to sample total, 截面 badges and axis titles visible; 390px mobile screenshot shows single-column stacking without horizontal overflow.
- Copy scans: `grep -rnE "严格\|宽松\|未分类\|未获识别\|核心与非核心存在重叠\|二次分类成果\|二次分类" src public/data/*.json` no hits; `grep -rn "CoreSmallMultiples\|smallMultiple" src` no hits.
- `scripts/build_data.py` run with `--source` nine-city workbook, `--taxonomy-workbook` 01, `--chain-mapping` 02, `--reclass-folder` 企业分类成果3/企业分类结果.xlsx: exit 0, 7 non-fatal warnings, outputs regenerated.
- `scripts/build_industry_cube.py`: run on 2026-12-28 for 0.5.0 — `Built industry cube: 234 cells × 274 measures`, `public/data/industry_cube.json` 183,174 bytes, `reports/INDUSTRY_CUBE_CHECK.md` regenerated (with Subject attributes and Exit records sections); `scripts/industry_reclass.py` re-run inside it. Re-run if the classification workbook changes.

Re-run locally:

```powershell
python scripts/build_data.py --source "D:\huihui\Documents\低空经济产业研究\低空数据库\广东珠三角九市-低空经济企业数据库1966-2025年.xlsx" --taxonomy-workbook "D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类映射成果\01_国家65小类标准分类映射表.xlsx" --chain-mapping "D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类映射成果\02_产业链上中下游映射表.xlsx" --reclass-folder "D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类成果3\企业分类结果.xlsx"
python scripts/build_industry_cube.py
python scripts/build_maps.py --source "D:\huihui\Documents\低空经济产业研究\低空数据库\边界文件"
python scripts/build_innovation_data.py --source "D:\huihui\Documents\低空经济产业研究\低空数据库\珠三角九市低空技术专利筛选结果_2000-2025_V1.0.xlsx"
python scripts/validate_data.py
python scripts/validate_industry_cube.py
python scripts/validate_innovation_data.py
python -m unittest discover -s tests -v
pnpm build
```

Environment note: on this machine the default `python` lacks numpy/pandas; the project environment is `C:\Users\huihui\.workbuddy\binaries\python\envs\lowalt\Scripts\python.exe`. Bash needs PortableGit on `PATH`. Use Windows paths (`D:/...`) for Python arguments.

## GitHub state

- Repository: `https://github.com/zhenghhhui-cmyk/gba-low-altitude-observatory` (public, `main`).
- V3 migration commit `a5296f9` pushed to `main` (2026-12-28) as `zhenghhhui-cmyk`; Git Credential Manager stores the credential, so pushes need no new login. `github.com` HTTPS through the session proxy can be intermittent; retry if needed.
- **0.4.0 published as `6128279` (2026-12-28).** On this run `github.com:443` answered `CONNECT tunnel failed, response 502` through the session proxy while `api.github.com` worked, so the local commit was published through the GitHub Git Data API (blobs → tree with `base_tree` → commit → `PATCH /git/refs/heads/main`); the resulting tree `792c949` is byte-identical to the local commit and the commit object was written back locally, so `main` and `origin/main` both point at `6128279` and no manual sync is needed. If `git push` fails again with 502, either retry or reuse the same API route (`D:\WorkBuddyspace\2026-12-28-11-58-53\push_via_api.py` was a one-off outside the repo).
- **0.4.1 published as `c7077de` (2026-12-28)** the same way (`github.com:443` still 502; Python `urllib` to `api.github.com` hit `SSL: UNEXPECTED_EOF_WHILE_READING`, `curl` worked, so the publisher calls `curl`). Blobs → tree `base_tree` → commit → ref; GitHub stores the message without the trailing newline, so the returned commit object was reconstructed and written locally, aligning `main` and `origin/main` to `c7077de`. The follow-up 发布记录 commit points at the same route.
- Do not upload `.local-data/`, original workbooks or the enterprise list. The V3 workbook is read at build time only.

## Netlify state

- Site: `https://gba-low-altitude-observatory.netlify.app`; site ID `4023e5a4-e1db-462f-99b1-82bd5f8572ec`; account `huihui-zheng`.
- Linked to the GitHub repo, branch `main`; build command and publish dir come from `netlify.toml`. Pushing `main` triggers a build automatically.
- Deploy of `c7077de` (0.4.1) verified 2026-12-28: live `index.html` serves `assets/index-FNdL7Awb.js` + `assets/index-CUvqmPBA.css`; `/assets/IndustryPage-BGe_ZwVe.js` (72,659 B) matches the local build; `/`, `/industry`, `/industry?mode=cum`, `/industry?city=珠海市`, `/data/industry_cube.json` return HTTP 200 and the cube is still 142,099 bytes.
- Deploy of `6128279` (0.4.0) verified 2026-12-28: live `index.html` serves `assets/index-Bf1Zvs_4.js` + `assets/index-CUvqmPBA.css`, and `/assets/IndustryPage-D1xO1Vml.js` (67,678 B), `/assets/EvolutionPage-B-PDjzKV.js` (9,707 B) match the local build byte-for-byte; `/`, `/industry`, `/industry?mode=cum&radar=overlay`, `/methodology`, `/cities`, `/evolution`, `/data/industry_cube.json`, `/data/industry_statistics.json` all return HTTP 200; live `/data/industry_cube.json` is 142,099 bytes, `calibers` keys only `broad` / `exact`, `headline.labeledBroadInScope = 15358`, `labeledExactInScope = 6898`, `broadCore = 10412`, `broadNonCore = 4946`, `broadBoth = 0`.
- Deploy of `a5296f9` verified 2026-12-28: live entry `assets/index-CUPEdg72.js` matches local build; `/`, `/industry`, `/methodology`, `/cities`, `/evolution`, `/data/industry_statistics.json` return HTTP 200; live `/data/industry_cube.json` is 142,099 bytes with 234 measures, `calibers` keys only `broad` / `exact`, `headline.labeledBroadInScope = 15358`, `labeledExactInScope = 6898`; live `/data/overview.json` has `studyPeriodCount = 15358`, `rawStudyPeriodCount = 15742`, `excludedInScope.count = 384`, `coreCount = 10412`, `chainCounts` 8,637 / 1,286 / 706 / 4,729.

## Remaining work

- Out of scope so far (idea backlog, no commitment): applying the 逐年新增/累计总量 switch to the Innovation and Spatial/Evolution pages beyond the label changes done in 0.4.0; export (CSV/PNG) of charts; English localisation.
- Keep the enterprise-list publication gate closed.
- If the classification workbook changes, re-run `build_data.py`, `build_industry_cube.py`, all validators and rebuild.
- Note: the headless Chrome screenshots from the workspace folder (`D:\WorkBuddyspace\2026-12-28-11-58-53\*.png`) and the background `pnpm preview` task are development aids only and are not part of the repository.
