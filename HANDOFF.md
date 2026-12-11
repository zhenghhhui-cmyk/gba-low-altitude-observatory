# Handoff: GBA Low-Altitude Economy Observatory

Updated: 2026-12-11 (after the innovation-output module)

This document describes the current state of the project.

## Project and source

- Workspace: `D:\ChatGPTspace\GBA-Low-Altitude-Observatory`
- User-confirmed analysis source: `D:\huihui\Documents\低空经济产业研究\低空数据库\广东珠三角九市-低空经济企业数据库1966-2025年.xlsx`
- Classification results: `D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类映射成果` — `01_国家65小类标准分类映射表.xlsx` (taxonomy), `02_产业链上中下游映射表.xlsx` (chain), `03_珠三角九市企业国标分类总表.xlsx` (one row per enterprise).
- Original Excel/Stata files were not copied into this project. `.gitignore` excludes spreadsheet/Stata files, `.local-data/`, `.netlify/`, `dist/`, and `node_modules/`.

## Implemented

- React + TypeScript + Vite + React Router + Apache ECharts frontend.
- Eight sections: Home, Evolution, Spatial, Industry, Innovation, Cities, Enterprises, Methodology. City detail routes use `/cities/:city`. There was no Innovation page in any earlier commit.
- Python ETL and validation: `scripts/build_data.py`, `scripts/validate_data.py`, `scripts/build_maps.py` (boundary merge, area/centroid computation, area cross-check), `scripts/build_innovation_data.py` and `scripts/validate_innovation_data.py`.
- Boundary payload in `public/maps/`: `gba-nine-cities.geojson`, `city_geometry.json`, `sources.json`.
- Spatial page: ECharts choropleth with a record-count / density / active-share switch, hover read-out, click-through to city pages, enterprise barycentre and yearly displacement, plus area / density / distance columns in the city matrix.
- Industry page: coverage KPIs, four-major counts, drill-down treemap, top-10 minor ranking, four-major composition by registration year, core/non-core split with its annual trend, 20/20/25 chain cards with annual and city×chain charts, confidence distribution, and a 九市与年度 section (nine-city annual lines, city × year heatmap with a piecewise scale, city×major stacked bars) plus the full 65-minor table with enterprise counts.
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
- Enterprise classification is connected. 3,142 in-scope enterprises (20.0%) carry at least one minor label; 12,600 remain 待判定 and are never assigned to a residual or non-core group. Confidence: 高 192 / 中 1,906 / 低 1,044 / 待判定 12,600.
- 29 of the 65 minor categories have matched enterprises; the other 36 are measured zeros for this sample. There are 5,489 in-scope enterprise-minor links, 1.75 labels per labeled enterprise.
- Major counts are deduplicated by enterprise: 低空制造业 2,361; 低空运营业 1,035; 低空配套业 642; 低空基建与信息服务业 632. The sum (4,670) exceeds 3,142 because one enterprise can hold labels in several majors.
- Core 2,943 and non-core 900 overlap by 701 enterprises. Chain: 上游 254 / 中游 2,331 / 下游 1,488, each deduplicated inside the segment.
- The classification was run once on the whole database, so category counts are full-sample and do not follow the global city/year filters; only the national-economy chart on the Industry page is filter-driven.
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

- `scripts/validate_data.py`: passed; nine-city and annual totals reconcile; public JSON is aggregate-only.
- `tsc -b` and Vite production build: passed. The Spatial route carries its own 85.74 kB chunk (29.32 kB gzip) holding `MapChart` and the geo modules, so the map costs nothing on other routes.
- `scripts/build_innovation_data.py` and `scripts/validate_innovation_data.py`: passed; 70 read-only checks on the published payloads (headline figures, per-year/per-city/per-domain reconciliation, zero-city notes, forbidden-field scan).
- 20 unit tests pass: geometry and boundary tests, classification tests (header variants, label parsing, unknown-code rejection, core-attribute reconciliation) and five innovation payload tests.
- Rendered verification in the in-app browser against `vite preview`: the choropleth colours correctly for all three metrics, the metric switch works, clicking Shenzhen navigates to `/cities/深圳市` while preserving the query string, the barycentre curve and the matrix render, and the methodology provenance table lists all nine cities.
- Industry page rendered in the in-app browser against `vite preview`: coverage KPIs, major cards, drill-down treemap, minor ranking, core/non-core bar, chain cards, city×chain and city×major charts, confidence rows, and the 65-minor table with counts and zero values all render.
- Anonymous production checks after the access-control fix: `/`, `/evolution`, `/spatial`, `/industry`, `/cities`, `/cities/深圳市`, `/enterprises`, `/methodology`, `/data/overview.json` all return HTTP 200.
- Live entry bundle `assets/index-Cujzdiz7.js` matches the current local build, so the deployed site equals the pushed code.

Re-run locally:

```powershell
python scripts/build_data.py --source "<九市企业库.xlsx>" --taxonomy-workbook "<企业分类映射成果/01_国家65小类标准分类映射表.xlsx>" --chain-mapping "<企业分类映射成果/02_产业链上中下游映射表.xlsx>" --classification-workbook "<企业分类映射成果/03_珠三角九市企业国标分类总表.xlsx>"
python scripts/build_maps.py --source "D:\huihui\Documents\低空经济产业研究\低空数据库\边界文件"
python scripts/validate_data.py
python -m unittest discover -s tests -v
pnpm build
pnpm dev
```

Note: the unit tests import `numpy`; install `requirements.txt` first in whichever Python runs them.

## GitHub state (done)

- Repository: `https://github.com/zhenghhhui-cmyk/gba-low-altitude-observatory`, public.
- `main` HEAD: `547ff963e46f06bd5f3b79292c200e112602c176` — 14 commits, 88 tracked files. Verified with `git rev-parse HEAD` against `git ls-remote origin`.
- Pushed as `zhenghhhui-cmyk` after switching the GitHub connector account; the previously connected read-only account (`Nansonyeung`) is not used and has no access role. Do not connect it again.
- Local history was rewritten so all six commits carry `zhenghhhui-cmyk <367409527+zhenghhhui-cmyk@users.noreply.github.com>` as author and committer. The pre-rewrite tip is preserved in the local branch `backup-pre-identity` and in `refs/original/`.
- Git Credential Manager now stores a credential for `zhenghhhui-cmyk`, so later pushes need no new login.
- Network constraint in this environment: `github.com` HTTPS goes through the session proxy and is intermittent (`CONNECT tunnel failed, response 502`, `Empty reply from server`); a push may need two or three retries. `api.github.com` is stable. Git uses the session's `HTTP(S)_PROXY` env vars — no proxy address is hard-coded in the repo; local config keeps only `http.version=HTTP/1.1`.
- Do not upload `.local-data/enterprise_master.json`, original workbooks, or the original enterprise list. The classification master table is read at build time only; no enterprise identifier, address or business-scope text reaches `public/data/`.

## Netlify state (done)

- Site: `https://gba-low-altitude-observatory.netlify.app`; site ID `4023e5a4-e1db-462f-99b1-82bd5f8572ec`; account `huihui-zheng`.
- Linked to `https://github.com/zhenghhhui-cmyk/gba-low-altitude-observatory`, branch `main`, GitHub App installation `191336881`. Build command and publish directory come from `netlify.toml`.
- Latest production deploy is the Git-sourced build of `547ff96` (pushed 2026-12-11, ready within about 20 seconds). Earlier deploys: `6b1ace16ad782863072f39a8` for `908e782`, `6b1acdfae897d6451de0615a` for `f20cfa1`; `e44195e` was built the same way without a separate record.
- `sso_login` is off. Anonymous checks after the `547ff96` deploy: `/`, `/innovation`, `/evolution`, `/spatial`, `/industry`, `/cities`, `/cities/深圳市`, `/enterprises`, `/methodology`, `/data/innovation/overview.json`, `/data/innovation/patents.json` all return HTTP 200. Live entry bundle `assets/index-DUQJjUlG.js` and innovation chunk `InnovationPage-B-zMC5T7.js` match the local build filenames exactly, which proves production serves the current `dist/`.

## Remaining work

None required. Continuous deployment is live: pushing `main` builds and publishes automatically.

Open data question: 80% of the sample is still 待判定 and 36 of 65 minor categories have no matched enterprise. Improving coverage requires better product/project evidence, not a different aggregation.

Optional cleanups:

- Delete the local `backup-pre-identity` branch and `refs/original/` once the pushed history is confirmed good.
- Consider pinning `packageManager` in `package.json` if a future Netlify build image ships a pnpm version incompatible with `pnpm-lock.yaml` (lockfileVersion 9.0). Current builds pass without it.
- Keep the enterprise-list publication gate closed. The enterprise-minor associations exist now, but they deliberately stay out of `public/data/`: the site publishes only the aggregate industry module, and `EnterprisesPage` states that enterprise-level labels are not released.
- If the boundary source ever changes (different provider or vintage), re-run `build_maps.py` and re-check the area table on the methodology page; `sources.json` must be updated in the same commit.
