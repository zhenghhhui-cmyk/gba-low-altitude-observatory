# Handoff: GBA Low-Altitude Economy Observatory

Updated: 2026-12-11 (after the boundary integration)

This document describes the current state of the project.

## Project and source

- Workspace: `D:\ChatGPTspace\GBA-Low-Altitude-Observatory`
- User-confirmed analysis source: `D:\huihui\Documents\低空经济产业研究\低空数据库\广东珠三角九市-低空经济企业数据库1966-2025年.xlsx`
- Taxonomy source: `D:\huihui\Documents\低空经济产业研究\低空数据库\企业总体特征分析\02_统计结果\企业总体特征统计结果.xlsx`
- Original Excel/Stata files were not copied into this project. `.gitignore` excludes spreadsheet/Stata files, `.local-data/`, `.netlify/`, `dist/`, and `node_modules/`.

## Implemented

- React + TypeScript + Vite + React Router + Apache ECharts frontend.
- Seven sections: Home, Evolution, Spatial, Industry, Cities, Enterprises, Methodology. City detail routes use `/cities/:city`.
- Python ETL and validation: `scripts/build_data.py`, `scripts/validate_data.py`, `scripts/build_maps.py` (boundary merge, area/centroid computation, area cross-check).
- Boundary payload in `public/maps/`: `gba-nine-cities.geojson`, `city_geometry.json`, `sources.json`.
- Spatial page: ECharts choropleth with a record-count / density / active-share switch, hover read-out, click-through to city pages, enterprise barycentre and yearly displacement, plus area / density / distance columns in the city matrix.
- Methodology page: boundary provenance card with a per-city area reconciliation table.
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
- Existing research labels for the national low-altitude taxonomy (4 major, 23 middle, 65 minor classes), 36 core minor classes and 20/20/25 upstream/midstream/downstream classes are loaded. The enterprise-to-minor-category association file is missing, so low-altitude category, core/non-core and chain counts are `null`/pending, not zero.
- The source lacks headcount, operating revenue, total assets and official enterprise-size labels. Official size classification is undetermined; capital is not used as a substitute.
- Boundary layer: nine-city administrative vector from Tianditu, EPSG:4490 / CGCS2000, supplied by the research team on 2026-12-11 in `D:\huihui\Documents\低空经济产业研究\低空数据库\边界文件`. Geometric area totals 54,724.6 km²; per-city deviation from published land area runs −4.5% (Zhuhai) to +0.6% (Zhaoqing). The province outline exists in the source but is not published on purpose.
- Enterprises carry a registered city only; the map assigns them to city centroids, so density and barycentre are city-scale measures, not park-level locations.
- The source low-altitude flag is uniform across the workbook. The observed database is a candidate sample, not a verified census.

## Validation already run

- `scripts/validate_data.py`: passed; nine-city and annual totals reconcile; public JSON is aggregate-only.
- `tsc -b` and Vite production build: passed. The Spatial route carries its own 85.74 kB chunk (29.32 kB gzip) holding `MapChart` and the geo modules, so the map costs nothing on other routes.
- 11 unit tests pass, including the new geometry-maths and published-boundary-consistency tests in `tests/test_build_maps.py`.
- Rendered verification in the in-app browser against `vite preview`: the choropleth colours correctly for all three metrics, the metric switch works, clicking Shenzhen navigates to `/cities/深圳市` while preserving the query string, the barycentre curve and the matrix render, and the methodology provenance table lists all nine cities.
- Local HTTP smoke checks earlier covered all primary routes and `/cities/深圳市`.
- Anonymous production checks after the access-control fix: `/`, `/evolution`, `/spatial`, `/industry`, `/cities`, `/cities/深圳市`, `/enterprises`, `/methodology`, `/data/overview.json` all return HTTP 200.
- Live entry bundle `assets/index-Cujzdiz7.js` matches the current local build, so the deployed site equals the pushed code.

Re-run locally:

```powershell
python scripts/build_maps.py --source "D:\huihui\Documents\低空经济产业研究\低空数据库\边界文件"
python scripts/validate_data.py
python -m unittest discover -s tests -v
pnpm build
pnpm dev
```

Note: the unit tests import `numpy`; install `requirements.txt` first in whichever Python runs them.

## GitHub state (done)

- Repository: `https://github.com/zhenghhhui-cmyk/gba-low-altitude-observatory`, public.
- `main` HEAD: `908e782f84d2a6e3b5174bdf18cb367907423860` — 7 commits, 59 tracked files. Verified with `git rev-parse HEAD` against `git ls-remote origin`.
- Pushed as `zhenghhhui-cmyk` after switching the GitHub connector account; the previously connected read-only account (`Nansonyeung`) is not used and has no access role. Do not connect it again.
- Local history was rewritten so all six commits carry `zhenghhhui-cmyk <367409527+zhenghhhui-cmyk@users.noreply.github.com>` as author and committer. The pre-rewrite tip is preserved in the local branch `backup-pre-identity` and in `refs/original/`.
- Git Credential Manager now stores a credential for `zhenghhhui-cmyk`, so later pushes need no new login.
- Network constraint in this environment: `github.com` HTTPS goes through the session proxy and is intermittent (`CONNECT tunnel failed, response 502`, `Empty reply from server`); a push may need two or three retries. `api.github.com` is stable. Git uses the session's `HTTP(S)_PROXY` env vars — no proxy address is hard-coded in the repo; local config keeps only `http.version=HTTP/1.1`.
- Do not upload `.local-data/enterprise_master.json`, original workbooks, or the original enterprise list. Keep low-altitude class counts pending until the matching association file is found and validated.

## Netlify state (done)

- Site: `https://gba-low-altitude-observatory.netlify.app`; site ID `4023e5a4-e1db-462f-99b1-82bd5f8572ec`; account `huihui-zheng`.
- Linked to `https://github.com/zhenghhhui-cmyk/gba-low-altitude-observatory`, branch `main`, GitHub App installation `191336881`. Build command and publish directory come from `netlify.toml`.
- Published production deploy: `6b1ace16ad782863072f39a8` (commit `908e782`, Git-sourced, `pnpm build`, `state: ready`, published 2026-12-10T16:06:57Z). Earlier Git-sourced deploy `6b1acdfae897d6451de0615a` built commit `f20cfa1`.
- `sso_login` is off again. Anonymous checks after the Git-built deploy: `/`, `/evolution`, `/spatial`, `/industry`, `/cities`, `/cities/深圳市`, `/enterprises`, `/methodology`, `/data/overview.json` all return HTTP 200; live entry bundle `assets/index-Cujzdiz7.js` matches the local build.

## Remaining work

None required. Continuous deployment is live: pushing `main` builds and publishes automatically.

Open data question: the enterprise-to-minor-category association file is still missing, so low-altitude class, core/non-core and chain counts stay pending. The boundary work does not change that.

Optional cleanups:

- Delete the local `backup-pre-identity` branch and `refs/original/` once the pushed history is confirmed good.
- Consider pinning `packageManager` in `package.json` if a future Netlify build image ships a pnpm version incompatible with `pnpm-lock.yaml` (lockfileVersion 9.0). Current builds pass without it.
- Keep the enterprise-list publication gate closed until the association file and field review exist.
- If the boundary source ever changes (different provider or vintage), re-run `build_maps.py` and re-check the area table on the methodology page; `sources.json` must be updated in the same commit.
