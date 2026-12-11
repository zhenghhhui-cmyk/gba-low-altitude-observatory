# Handoff: PRD珠三角 · 低空经济产业观测平台

Updated: 2026-12-11 (after the 二次分类 rebuild, the city × year cube and the city radar)

This document describes the current state of the project.

## Project and source

- Workspace: `D:\ChatGPTspace\GBA-Low-Altitude-Observatory`
- User-confirmed analysis source: `D:\huihui\Documents\低空经济产业研究\低空数据库\广东珠三角九市-低空经济企业数据库1966-2025年.xlsx`
- Classification results: `D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类映射成果` — `01_国家65小类标准分类映射表.xlsx` (taxonomy), `02_产业链上中下游映射表.xlsx` (chain), and `二次分类成果\` with `01_企业产业链分类表.xlsx`, `02_企业国家四大类分类表.xlsx`, `03_企业核心产业属性表.xlsx` (one row per enterprise, two calibers). The older `03_珠三角九市企业国标分类总表.xlsx` is no longer read.
- Original Excel/Stata files were not copied into this project. `.gitignore` excludes spreadsheet/Stata files, `.local-data/`, `.netlify/`, `dist/`, and `node_modules/`.

## Implemented

- React + TypeScript + Vite + React Router + Apache ECharts frontend.
- Eight sections: Home, Evolution, Spatial, Industry, Innovation, Cities, Enterprises, Methodology. City detail routes use `/cities/:city`. There was no Innovation page in any earlier commit.
- Python ETL and validation: `scripts/build_data.py`, `scripts/industry_reclass.py` (二次分类 loader), `scripts/build_industry_payload.py`, `scripts/build_industry_cube.py`, `scripts/validate_data.py`, `scripts/validate_industry_cube.py`, `scripts/build_maps.py` (boundary merge, area/centroid computation, area cross-check), `scripts/build_innovation_data.py` and `scripts/validate_innovation_data.py`.
- Boundary payload in `public/maps/`: `gba-nine-cities.geojson`, `city_geometry.json`, `sources.json`.
- Spatial page: ECharts choropleth with a record-count / density / active-share switch, hover read-out, click-through to city pages, enterprise barycentre and yearly displacement, plus area / density / distance columns in the city matrix.
- Industry page: counts **only classified enterprises** — no "有标签 / 待判定 / 覆盖率" framing, and an unlabeled record enters no numerator or denominator. Rebuilt around a linked slice bar (caliber / city / year range, presets, state in the URL), and every section except the five-dimension evaluation carries a year-by-year series. Sections A–H: 切片概览 (5 KPIs), 城市内部结构 (nine-city 100% stacked major mix, coverage vs core rate, sortable 11-column table), 四大业态 (treemap, minor Top 10, annual stacked), 核心与非核心 (triple cards, split bar, 3×3 city small multiples, annual lines), 产业链 (main vs presence cards, annual, city stacked), 城市五维雷达 (single cross-section: main radar vs nine-city average, nine mini radars, ranked table), 分类目录 (filter + search), 国民经济来源字段与证据等级, plus a 口径说明与已知局限 grid. Yearly coverage: A 已分类与核心占比, B 九市逐年堆叠, C 四大业态与业务环节逐年, D 核心/非核心逐年, E 链条逐年, H 国民经济一级行业逐年. Section F is deliberately **not** yearly — the composite is scored inside one 「city × year range」 slice and is not broken down by year (the rolling-window trend chart was removed on request).
- `public/data/industry_cube.json`: 234 city × year cells × 224 measures (130 kB), pre-aggregated by `scripts/build_industry_cube.py`, so every slice-driven chart is a plain sum in the browser. `CityProfile`, `CityStructure`, `CoreSmallMultiples`, `CityRadar` and `IndustrySliceBar` are the new components.
- City radar: 规模体量 / 核心集聚 / 链条完整 / 制造强度 / 成长动能, each normalised to the strongest city in the same slice, composite = equal-weight mean, grades 领先 / 较强 / 中等 / 起步. Main radar compares the selected city with the nine-city average; nine mini radars switch cities; a ranked table exposes the raw values.
- `ErrorBoundary` wraps routed pages so a render error shows a message instead of a blank page.
- Evolution page: four-major annual labeled-enterprise lines plus current core/non-core and chain counts.
- Methodology page: boundary provenance card with a per-city area reconciliation table; classification limitation text updated.
- Innovation page: KPI overview with hover definitions, annual stacked candidates (A/B/C toggle, pre-2014 mark area), invention/utility composition, cumulative A, city choropleth with A/B/C/candidate switching and click linkage, city ranking and patent-type structure, city annual trend, technology-domain bars and treemap, enterprise ranking (Top 10/20/50) and a searchable enterprise table with associated patents, co-application network with edge tables, and a candidate-patent explorer with evidence snippets.
- Innovation payloads in `public/data/innovation/` (11 files, 951 kB), loaded only on `/innovation`. The page hides the enterprise filter bar because it runs on an independent patent sample.
- Public aggregate JSON under `public/data/`; private local enterprise preview under `.local-data/enterprise_master.json`.
- Local enterprise preview supports search, filters, pagination, sorting, safe-field detail and CSV export. Public enterprise-list release remains disabled.
- Shared filters persist in URL parameters; default window 2000–2025.
- Netlify config in `netlify.toml` uses `pnpm build`, publishes `dist`, pins Node 24.22.3 and includes the SPA route fallback.
- Chinese README, schema, source audit, methodology, deployment guide, data-quality and test reports are present.

## Data findings and limits

- The selected nine-city workbook has 15,807 rows and 21 fields. The research cohort includes 15,742 records registered in 2000–2025; 65 earlier records are excluded from study-period totals.
- Nine-city counts sum to 15,742: Guangzhou 7,001; Shenzhen 6,303; Dongguan 919; Zhuhai 447; Huizhou 351; Foshan 344; Zhongshan 185; Zhaoqing 100; Jiangmen 92.
- Annual totals sum to 15,742. Source unified credit codes are unique; six same-name cases with distinct codes are retained.
- Current active/operating snapshot count: 11,266. Current status is not backcast to historical years.
- 398 registered-capital values could not be parsed under the supported explicit-unit rules.
- Enterprise classification now comes from the 二次分类成果 workbooks and is published in two calibers. **Strict** (concrete business activity only): 5,427 in-scope enterprises (34.5%) labeled, 41 of 65 minors matched, 1.61 labels per labeled enterprise. **Loose** (also accepts registration-template phrasing and catalogue enumeration): 9,749 labeled (61.9%), 51 minors matched, 1.35 labels each. 10,315 enterprises remain 待判定 under the strict caliber and are never assigned to a residual or non-core group. Confidence (strict): 高 3,144 / 中 2,283.
- Strict main-major counts are exclusive and sum to 5,427: 低空制造业 3,303; 低空配套业 1,201; 低空运营业 845; 低空基建与信息服务业 78. Presence counts (an enterprise may touch several majors) total 7,519 for the same 5,427 enterprises.
- Core group 4,172 / non-core group 2,734, overlapping by 1,479 (both) inside 5,427 labeled. Loose caliber: core 4,469 / non-core 6,788 / both 1,508 inside 9,749.
- Chain, strict main position: 上游 1,292 / 中游 2,995 / 下游 1,140 (sums to 5,427). Presence: 2,284 / 3,197 / 1,801. Business segments: 制造 3,125 / 配套服务 1,201 / 运营服务 845 / 维修保障 178 / 基础设施与信息服务 78. Also published: 8,188 enterprises with a sales/trade component and 976 with lateral-support attributes.
- Known drift: 24 enterprises are labeled 核心产业 in the loose caliber of source table 03 although every minor they hit is non-core. The site recomputes the flag from the codes and discloses both versions (corpus 4,523 / 5,267 → 4,499 / 5,291) instead of silently accepting or hiding it. Strict-caliber labels show no drift.
- Every industry chart now follows the slice bar (caliber / city / year range). The older full-sample matrices (`annualLabeled`, `annualCore`, `annualChain`, `cityYearLabeled`) are still published for comparison, but the page itself is slice-driven; only the national-economy chart remains on the global filter bar.
- Innovation sample: 21,538 main-sample patents, 723 raw keyword hits, 46 additions from extended terms/IPC B64U, 769 screened candidates = 576 A (317 invention + 259 utility) + 120 B (74 + 46) + 73 C product designs. 68 enterprises, 820 enterprise-patent links, 4 cross-city co-applications, 117 IPC-B64U candidates.
- Innovation counting: region 769 (patent-ID dedupe) vs city sum 773 (city-internal dedupe, +4 cross-city counted twice) vs enterprise links 820 (enterprise × patent). The three overlap by design and must not be summed or substituted.
- Candidate application years run 2014–2025 only. 2000–2013 stay on the axis at zero with an explicit "no candidates in the current screening" note; nothing is imputed. This is the observation window of the keyword/IPC screen, not the coverage of the enterprise database.
- The 11 technology themes are multi-label and total 1,346 hits against 769 patents; theme counts cannot be added.
- A-class is a rule-screened high-confidence set (title hit or IPC B64U), not expert-confirmed; B is abstract/claim-only hits awaiting review; C is designs held separately.
- The source lacks headcount, operating revenue, total assets and official enterprise-size labels. Official size classification is undetermined; capital is not used as a substitute.
- Boundary layer: nine-city administrative vector from Tianditu, EPSG:4490 / CGCS2000, supplied by the research team on 2026-12-11 in `D:\huihui\Documents\低空经济产业研究\低空数据库\边界文件`. Geometric area totals 54,724.6 km²; per-city deviation from published land area runs −4.5% (Zhuhai) to +0.6% (Zhaoqing). The province outline exists in the source but is not published on purpose.
- Enterprises carry a registered city only; the map assigns them to city centroids, so density and barycentre are city-scale measures, not park-level locations.
- The source low-altitude flag is uniform across the workbook. The observed database is a candidate sample, not a verified census.

## Validation already run

- `scripts/validate_data.py`: passed; nine-city and annual totals reconcile; caliber, city-caliber and business-segment figures reconcile to each other; public JSON is aggregate-only (the scan now covers `industry_cube.json`, and the `scope` pattern was tightened so `labeledInScope` is not a false positive).
- `scripts/validate_industry_cube.py`: passed; 75 read-only checks on cell identities, hierarchy additivity, reconciliation with `headline` and `industry_statistics.json`, and the privacy scan.
- `scripts/build_industry_cube.py`: per-cell invariants and full reconciliation against the documented 15,807 / 5,463 / 9,790 / 4,202 / 1,261 / 1,298 / 3,011 / 1,154 / 5,192 / 3,338 / 1,260 / 3,321 / 858 / 78 / 1,206 / 8,217 / 980 figures, plus a direct per-record recomputation for every city and year. Report: `reports/INDUSTRY_CUBE_CHECK.md`.
- `tsc -b` and Vite production build: passed. The Spatial route carries its own 85.74 kB chunk (29.32 kB gzip) holding `MapChart` and the geo modules, so the map costs nothing on other routes.
- `scripts/build_innovation_data.py` and `scripts/validate_innovation_data.py`: passed; 70 read-only checks on the published payloads (headline figures, per-year/per-city/per-domain reconciliation, zero-city notes, forbidden-field scan).
- 25 unit tests pass: geometry and boundary tests, taxonomy tests, `tests/test_industry_cube.py` (split rule plus published-cube and caliber invariants) and five innovation payload tests.
- Five-dimension scores were independently recomputed in Node for the full-period strict slice and matched the page: 珠海 86.0, 广州 85.7, 中山 84.4, 惠州 78.0, 东莞 76.2, 佛山 75.0, 江门 74.8, 深圳 74.3, 肇庆 67.3.
- Rendered verification in the in-app browser against `vite preview`: the choropleth colours correctly for all three metrics, the metric switch works, clicking Shenzhen navigates to `/cities/深圳市` while preserving the query string, the barycentre curve and the matrix render, and the methodology provenance table lists all nine cities.
- Industry page rendered section by section in the in-app browser against `vite preview`: slice bar and 5 KPIs, city structure charts and table, core triple cards + split bar + nine small multiples + core annual lines, four-major cards + treemap + ranking + annual stack, chain cards + annual + city chart, radar (main + 9 minis + ranked table), the 65-minor catalog with slice-driven counts, and the national-economy / evidence-level / limitations sections all render.
- Anonymous production checks after the access-control fix: `/`, `/evolution`, `/spatial`, `/industry`, `/cities`, `/cities/深圳市`, `/enterprises`, `/methodology`, `/data/overview.json` all return HTTP 200.
- Live entry bundle `assets/index-Cujzdiz7.js` matches the current local build, so the deployed site equals the pushed code.

Re-run locally:

```powershell
python scripts/build_data.py --source "<九市企业库.xlsx>" --taxonomy-workbook "<企业分类映射成果/01_国家65小类标准分类映射表.xlsx>" --chain-mapping "<企业分类映射成果/02_产业链上中下游映射表.xlsx>" --reclass-folder "<企业分类映射成果/二次分类成果>"
python scripts/build_maps.py --source "D:\huihui\Documents\低空经济产业研究\低空数据库\边界文件"
python scripts/build_innovation_data.py --source "<珠三角九市低空技术专利筛选结果_2000-2025_V1.0.xlsx>"
python scripts/validate_data.py
python scripts/validate_industry_cube.py
python scripts/validate_innovation_data.py
python -m unittest discover -s tests -v
pnpm build
pnpm dev
```

Note: the unit tests import `numpy`; install `requirements.txt` first in whichever Python runs them.

## GitHub state (done)

- Repository: `https://github.com/zhenghhhui-cmyk/gba-low-altitude-observatory`, public.
- Deployed commit: `8044e43` — 21 commits, 103 tracked files. The commits after it only update documentation and this handoff, so the deployed bundle still corresponds to `8044e43`. Verified with `git rev-parse HEAD` against `git ls-remote origin`.
- Pushed as `zhenghhhui-cmyk` after switching the GitHub connector account; the previously connected read-only account (`Nansonyeung`) is not used and has no access role. Do not connect it again.
- Local history was rewritten so all six commits carry `zhenghhhui-cmyk <367409527+zhenghhhui-cmyk@users.noreply.github.com>` as author and committer. The pre-rewrite tip is preserved in the local branch `backup-pre-identity` and in `refs/original/`.
- Git Credential Manager now stores a credential for `zhenghhhui-cmyk`, so later pushes need no new login.
- Network constraint in this environment: `github.com` HTTPS goes through the session proxy and is intermittent (`CONNECT tunnel failed, response 502`, `Empty reply from server`); a push may need two or three retries. `api.github.com` is stable. Git uses the session's `HTTP(S)_PROXY` env vars — no proxy address is hard-coded in the repo; local config keeps only `http.version=HTTP/1.1`.
- Do not upload `.local-data/enterprise_master.json`, original workbooks, or the original enterprise list. The classification master table is read at build time only; no enterprise identifier, address or business-scope text reaches `public/data/`.

## Netlify state (done)

- Site: `https://gba-low-altitude-observatory.netlify.app`; site ID `4023e5a4-e1db-462f-99b1-82bd5f8572ec`; account `huihui-zheng`.
- Linked to `https://github.com/zhenghhhui-cmyk/gba-low-altitude-observatory`, branch `main`, GitHub App installation `191336881`. Build command and publish directory come from `netlify.toml`.
- Latest production deploy is the Git-sourced build of `8044e43` (pushed 2026-12-11, ready in about a minute). Earlier deploys: `11b2d08` (rename + classified-only base), `de7a45b` (second-round classification, cube, radar), `547ff96` (innovation module), `6b1ace16ad782863072f39a8` for `908e782`, `6b1acdfae897d6451de0615a` for `f20cfa1`; `e44195e` was built the same way without a separate record.
- `sso_login` is off. Anonymous checks after the `8044e43` deploy: `/`, `/industry`, `/innovation`, `/methodology`, `/data/industry_cube.json` (135,998 bytes) and `/data/industry_statistics.json` all return HTTP 200. Live entry bundle `assets/index-ExclL_SW.js` and industry chunk `IndustryPage-Ba5XbnFj.js` match the local build filenames exactly, which proves production serves the current `dist/`. Live renders of `/industry?from=2015&to=2025` showed the 2015–2025 slice with 4,740 classified enterprises, the year-by-year charts in sections A/B/C/D/E/H, and section F as a single cross-section (radar, nine mini radars, ranked table) with no yearly trend card; the composites in that table (珠海 87.4 #1, 广州 85.8 #2, 深圳 74.4 #8, 肇庆 66.7 #9) were reproduced independently from `industry_cube.json`, and 高/中 evidence (2,717 · 57.3% and 2,023 · 42.7%) sums to exactly 4,740.

## Remaining work

None required. Continuous deployment is live: pushing `main` builds and publishes automatically.

Open data question: 65.5% of the sample is still 待判定 under the strict caliber (38.1% under the loose one), and 24 of 65 minor categories have no matched enterprise in this database. Improving coverage requires better product/project evidence in the source, not a different aggregation — widening the caliber further would blur the core-industry boundary that the whole module rests on.

Optional cleanups:

- Delete the local `backup-pre-identity` branch and `refs/original/` once the pushed history is confirmed good.
- Consider pinning `packageManager` in `package.json` if a future Netlify build image ships a pnpm version incompatible with `pnpm-lock.yaml` (lockfileVersion 9.0). Current builds pass without it.
- Keep the enterprise-list publication gate closed. The enterprise-minor associations exist now, but they deliberately stay out of `public/data/`: the site publishes only the aggregate industry module, and `EnterprisesPage` states that enterprise-level labels are not released.
- If the boundary source ever changes (different provider or vintage), re-run `build_maps.py` and re-check the area table on the methodology page; `sources.json` must be updated in the same commit.
