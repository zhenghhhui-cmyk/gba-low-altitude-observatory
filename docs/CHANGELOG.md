# Changelog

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
