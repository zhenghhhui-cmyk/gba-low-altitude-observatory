# Changelog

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
