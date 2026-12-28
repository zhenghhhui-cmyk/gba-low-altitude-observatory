# Handoff: PRD珠三角 · 低空经济产业观测平台

Updated: 2026-12-28 (V3 企业分类成果3 migration complete)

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
| Cube | 234 cells (9 × 26) × 234 measures, prefixes `broad.*` / `exact.*` |

## Implemented

- React + TypeScript + Vite + React Router + Apache ECharts frontend. Eight sections: Home, Evolution, Spatial, Industry, Innovation, Cities, Enterprises, Methodology. City detail routes use `/cities/:city`.
- Python ETL and validation: `scripts/build_data.py` (accepts `--classification-workbook`, with `--reclass-folder` as a backward-compatible alias; default resolution points at `企业分类成果3/企业分类结果.xlsx`), `scripts/industry_reclass.py` (V3 loader: `load_taxonomy(workbook)` / `load_enterprises(workbook, taxonomy)`, records expose `broad_*` / `exact_*`, meta exposes `excludedReasons`), `scripts/build_industry_payload.py`, `scripts/build_industry_cube.py`, `scripts/validate_data.py`, `scripts/validate_industry_cube.py`, `scripts/build_maps.py`, `scripts/build_innovation_data.py`, `scripts/validate_innovation_data.py`.
- `build_data.py` reconciles 15,358 included + 384 excluded = 15,742 raw; filters all aggregates (annual, city, capital, status, national-economy industry, local preview) to the 15,358 population and takes city/year on that population from the V3 workbook so city totals reconcile exactly with the cube.
- Chain payload (`chain_statistics.json`) publishes four exclusive main-chain segments (24/12/12/17 minors, 8,637/1,286/706/4,729 enterprises, sum = labeled) plus `presenceEnterpriseCount` for the multi-label presence view; `overview.chainCounts` uses the main-chain counts.
- Industry page: driven by the pre-aggregated cube with switchable `broad` / `exact` calibers, city and year range in the URL. Sections A–H, five-dimension city radar, 65-minor catalog, national-economy source field, limitations. Core/non-core cards, main-major / main-chain splits and all shares follow the cube; unclassified copy removed.
- Home / Evolution / Cities / Methodology copy synced: 15,358 included, 384 excluded, 6,898 exact (44.91%), 10,412 / 4,946 mutually exclusive, chain 24/12/12/17; no retired caliber wording remains in `src/`.
- `public/data/industry_cube.json`: 234 × 234 cube rebuilt from V3 (`broad` / `exact` prefixes, `sales` and confidence measures removed). `CityProfile`, `CityStructure`, `CoreSmallMultiples`, `CityRadar`, `IndustrySliceBar` updated.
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
- Official enterprise size remains undetermined (no same-year headcount/revenue/assets); capital is not a substitute.
- Boundary layer: Tianditu nine-city vector, EPSG:4490, geometric area 54,724.6 km², per-city deviation −4.5%～+0.6%; enterprises assigned to city centroids only.
- Innovation sample: 21,538 main-sample patents, 769 candidates = 576 A + 120 B + 73 C; 68 enterprises, 820 links, 4 cross-city co-applications; region 769 vs city sum 773 vs enterprise links 820 must not be mixed.

## Validation already run (2026-12-28)

- `python scripts/validate_data.py`: DATA VALIDATION PASSED (15,358 study-period entities; nine-city / annual / capital / labeled reconciliation; broad/exact calibers and excluded-subject breakdown).
- `python scripts/validate_industry_cube.py`: INDUSTRY CUBE VALIDATION PASSED — 70 checks.
- `python scripts/validate_innovation_data.py`: 70 checks passed.
- `python -m unittest discover -s tests -v`: 30 tests passed.
- `npx tsc -b`: clean. `pnpm build`: clean (entry `assets/index-CUPEdg72.js`, `IndustryPage-7itaB_I1.js`, `MethodologyPage-DIXaIJly.js`, `CitiesPage-BQL-AN8_.js`, `EvolutionPage-CX0qNhWx.js`, `HomePage-DTCBLtgq.js`).
- `scripts/build_data.py` run with `--source` nine-city workbook, `--taxonomy-workbook` 01, `--chain-mapping` 02, `--reclass-folder` 企业分类成果3/企业分类结果.xlsx: exit 0, 7 non-fatal warnings, outputs regenerated.
- `scripts/build_industry_cube.py`: previously rebuilt `public/data/industry_cube.json` (V3; 142,099 bytes) and `reports/INDUSTRY_CUBE_CHECK.md`; re-run if the classification workbook changes.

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
- Do not upload `.local-data/`, original workbooks or the enterprise list. The V3 workbook is read at build time only.

## Netlify state

- Site: `https://gba-low-altitude-observatory.netlify.app`; site ID `4023e5a4-e1db-462f-99b1-82bd5f8572ec`; account `huihui-zheng`.
- Linked to the GitHub repo, branch `main`; build command and publish dir come from `netlify.toml`. Pushing `main` triggers a build automatically.
- Deploy of `a5296f9` verified 2026-12-28: live entry `assets/index-CUPEdg72.js` matches local build; `/`, `/industry`, `/methodology`, `/cities`, `/evolution`, `/data/industry_statistics.json` return HTTP 200; live `/data/industry_cube.json` is 142,099 bytes with 234 measures, `calibers` keys only `broad` / `exact`, `headline.labeledBroadInScope = 15358`, `labeledExactInScope = 6898`; live `/data/overview.json` has `studyPeriodCount = 15358`, `rawStudyPeriodCount = 15742`, `excludedInScope.count = 384`, `coreCount = 10412`, `chainCounts` 8,637 / 1,286 / 706 / 4,729.

## Remaining work

- Out of scope for this migration (tracked in `docs/UPGRADE_PROMPT.md`): incremental/stock switch (`?view=incremental|stock`), nine-city overlay radar, axis/legend/label normalization. Do not mix into the caliber migration.
- Keep the enterprise-list publication gate closed.
- If the classification workbook changes, re-run `build_data.py`, `build_industry_cube.py`, all validators and rebuild.
