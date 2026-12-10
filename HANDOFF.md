# Handoff: GBA Low-Altitude Economy Observatory

Updated: 2026-12-10

This document is for the next AI/developer taking over the remaining GitHub and Netlify integration work.

## Project and source

- Workspace: `D:\ChatGPTspace\GBA-Low-Altitude-Observatory`
- User-confirmed analysis source: `D:\huihui\Documents\低空经济产业研究\低空数据库\广东珠三角九市-低空经济企业数据库1966-2025年.xlsx`
- Taxonomy source: `D:\huihui\Documents\低空经济产业研究\低空数据库\企业总体特征分析\02_统计结果\企业总体特征统计结果.xlsx`
- Original Excel/Stata files were not copied into this project. `.gitignore` excludes spreadsheet/Stata files, `.local-data/`, `.netlify/`, `dist/`, and `node_modules/`.

## Implemented

- React + TypeScript + Vite + React Router + Apache ECharts frontend.
- Seven sections: Home, Evolution, Spatial, Industry, Cities, Enterprises, Methodology. City detail routes use `/cities/:city`.
- Python ETL and validation: `scripts/build_data.py`, `scripts/validate_data.py`.
- Public aggregate JSON under `public/data/`; private local enterprise preview under `.local-data/enterprise_master.json`.
- Local enterprise preview supports search, filters, pagination, sorting, safe-field detail and CSV export. Public enterprise-list release remains disabled.
- Shared filters persist in URL parameters. A missing-year-bound parsing bug was fixed; the default window is 2000–2025.
- Netlify config in `netlify.toml` uses `pnpm build`, publishes `dist`, and includes SPA route fallback.
- Chinese README, schema, source audit, methodology, deployment/update guide, data-quality and test reports are present.

## Data findings and limits

- The selected nine-city workbook has 15,807 rows and 21 fields. The research cohort includes 15,742 records registered in 2000–2025; 65 earlier records are excluded from study-period totals.
- Nine-city counts sum to 15,742: Guangzhou 7,001; Shenzhen 6,303; Dongguan 919; Zhuhai 447; Huizhou 351; Foshan 344; Zhongshan 185; Zhaoqing 100; Jiangmen 92.
- Annual totals sum to 15,742. Source unified credit codes are unique; six same-name cases with distinct codes are retained.
- Current active/operating snapshot count: 11,266. Current status is not backcast to historical years.
- 398 registered-capital values could not be parsed under the supported explicit-unit rules.
- Existing research labels for the national low-altitude taxonomy (4 major, 23 middle, 65 minor classes), 36 core minor classes and 20/20/25 upstream/midstream/downstream classes are loaded. The current enterprise-to-minor-category association file is missing, so current low-altitude category, core/non-core and chain counts are `null`/pending, not zero.
- The source lacks headcount, operating revenue, total assets and official enterprise-size labels. Official large/medium/small/micro classification is undetermined; capital is not used as a substitute.
- No reliable nine-city GeoJSON was found. The Spatial page uses real city rankings/comparisons rather than drawing approximate boundaries.
- The source low-altitude flag is uniform across the workbook. The observed database is a candidate sample, not a verified census of all low-altitude businesses.

## Validation already run

- `scripts/validate_data.py`: passed; nine-city and annual totals reconcile; public JSON is aggregate-only.
- Python unit tests: 4 passed (year parsing, city normalization, status normalization, capital unit/tier boundaries).
- `pnpm build`: passed. Current ECharts chunk is 578.20 kB minified / 195.76 kB gzip and triggers Vite's 500 kB advisory; main chunk is 269.15 kB / 86.30 kB gzip.
- Local HTTP smoke checks: all primary routes and `/cities/深圳市` returned 200. Local enterprise API totals: 15,742; Guangzhou filter: 7,001; year 2000: 21.
- Local CSV field check: no credit code, exact address, business scope or email fields.
- Desktop and 390px mobile layout were inspected; mobile document width matched viewport without horizontal overflow.
- Netlify anonymous checks after the user made the project public: homepage, `/evolution`, and `/data/overview.json` all returned HTTP 200.

Re-run locally:

```powershell
python scripts/validate_data.py
python -m unittest discover -s tests -v
pnpm build
pnpm dev
```

## Current GitHub and Netlify state

- Local branch: `main`; latest local commit before this account handoff update: `66ade62 Add project handoff notes`.
- Local `origin`: `https://github.com/zhenghhhui-cmyk/gba-low-altitude-observatory.git`.
- Remote repository exists and is public, but the `main` branch is empty. No code has been pushed yet.
- User's explicit account instruction: use the user's `zhenghhhui` GitHub account directly; do not connect or grant repository access to `Nansonyeung`.
- The GitHub connector previously available in this chat was authenticated as `Nansonyeung` and reported `push=false`; do not use that connection for repository changes. The repository owner in the current remote URL is `zhenghhhui-cmyk`, so verify that the signed-in `zhenghhhui` account is the owner or has write access before pushing.
- A local GitHub CLI web-auth attempt failed because `https://github.com/login/device/code` timed out, and a previous `git push` failed with a connection reset. No GitHub access token is stored in this project.
- Netlify URL: `https://gba-low-altitude-observatory.netlify.app`; site ID `4023e5a4-e1db-462f-99b1-82bd5f8572ec`; successful manual production deploy ID `6b1aba898dda5988c6e923ae`.
- The Netlify site is public and serves correctly, but Netlify's site list still reports `repo_url: null`. It is not linked to GitHub, so automatic deploys are not enabled.

## Remaining work

1. Use the user's already logged-in `zhenghhhui` GitHub session or reconnect the GitHub integration as `zhenghhhui`; do not use or invite `Nansonyeung`. Verify the account can write to `zhenghhhui-cmyk/gba-low-altitude-observatory`. Do not ask the user to paste a personal access token into chat.
2. Push local `main` (including the handoff/account-instruction updates) to the empty remote. Confirm the remote branch head and files.
3. Connect the existing Netlify project to the GitHub repository, using `pnpm build` and `dist` from `netlify.toml`.
4. Trigger and verify a Git-connected production deploy; confirm SPA refresh, aggregate JSON, and public visibility afterward.
5. Update `reports/TEST_REPORT.md`, `docs/DEPLOYMENT.md`, and README with the final GitHub commit, Netlify link and deployment URL.

Do not upload `.local-data/enterprise_master.json`, original source workbooks, or the original enterprise list. Keep low-altitude class counts pending until the matching association file is found and validated.
