# Handoff: GBA Low-Altitude Economy Observatory

Updated: 2026-12-10 (after the GitHub push)

This document describes the state of the project and the single remaining integration step.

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
- No reliable nine-city GeoJSON was found. The Spatial page uses real city rankings/comparisons rather than approximate boundaries.
- The source low-altitude flag is uniform across the workbook. The observed database is a candidate sample, not a verified census.

## Validation already run

- `scripts/validate_data.py`: passed; nine-city and annual totals reconcile; public JSON is aggregate-only.
- `tsc -b` and Vite production build: passed. ECharts chunk is 578.20 kB minified / 195.76 kB gzip (Vite 500 kB advisory only); main chunk 269.15 kB / 86.30 kB gzip.
- Local HTTP smoke checks earlier covered all primary routes and `/cities/深圳市`.
- Anonymous production checks after the access-control fix: `/`, `/evolution`, `/spatial`, `/industry`, `/cities`, `/cities/深圳市`, `/enterprises`, `/methodology`, `/data/overview.json` all return HTTP 200.
- Live entry bundle `assets/index-Cujzdiz7.js` matches the current local build, so the deployed site equals the pushed code.

Re-run locally:

```powershell
python scripts/validate_data.py
python -m unittest discover -s tests -v
pnpm build
pnpm dev
```

Note: the unit tests import `numpy`; install `requirements.txt` first in whichever Python runs them.

## GitHub state (done)

- Repository: `https://github.com/zhenghhhui-cmyk/gba-low-altitude-observatory`, public.
- `main` HEAD: `f20cfa1f777963146ca44b15e852300ba08f795f` — 6 commits, 59 tracked files. Verified with `git ls-remote origin`.
- Pushed as `zhenghhhui-cmyk` after switching the GitHub connector account; the previously connected read-only account (`Nansonyeung`) is not used and has no access role. Do not connect it again.
- Local history was rewritten so all six commits carry `zhenghhhui-cmyk <367409527+zhenghhhui-cmyk@users.noreply.github.com>` as author and committer. The pre-rewrite tip is preserved in the local branch `backup-pre-identity` and in `refs/original/`.
- Git Credential Manager now stores a credential for `zhenghhhui-cmyk`, so later pushes need no new login.
- Network constraint in this environment: `github.com` HTTPS only works through the local proxy `http://127.0.0.1:58588`, while `api.github.com` works directly. The repository-local Git config pins `http.proxy` and `http.version=HTTP/1.1`; this is local-only, not committed.
- Do not upload `.local-data/enterprise_master.json`, original workbooks, or the original enterprise list. Keep low-altitude class counts pending until the matching association file is found and validated.

## Netlify state

- Site: `https://gba-low-altitude-observatory.netlify.app`; site ID `4023e5a4-e1db-462f-99b1-82bd5f8572ec`; account `huihui-zheng`.
- Current production deploy: `6b1aba898dda5988c6e923ae` (CLI upload of `pnpm build` output). Site content is public again after `sso_login` was switched off via `PATCH /api/v1/sites/{id}`.
- The site is **not** linked to GitHub: `repo_url` is null and `PUT /api/v1/sites/{id}` with a `repo` object is silently ignored, because the Netlify GitHub App has no installation for this account. There is no public API endpoint to create that installation.

## Remaining work (one browser step)

1. Open the Netlify project → **Project configuration → Developer settings → Continuous deployment → Repository → Link repository → GitHub**.
2. Authorize/install the Netlify GitHub App for `zhenghhhui-cmyk` if prompted (grant access to `gba-low-altitude-observatory`), then select that repository with branch `main`.
3. Leave build command and publish directory untouched — `netlify.toml` supplies `pnpm build` and `dist`.
4. Verify the auto-triggered deploy: the build log should run `pnpm build`, the deploy should be a production deploy of `main`, and after it finishes `/`, an SPA route and `/data/overview.json` should return HTTP 200 anonymously.
5. Then update `docs/DEPLOYMENT.md`, `reports/TEST_REPORT.md` and `README.md` with the Git-connected deploy ID and remove the "not linked" notes.

Optional cleanups after that:

- Delete the local `backup-pre-identity` branch and `refs/original/` once the pushed history is confirmed good.
- Decide whether to keep `http.proxy` in `.git/config`; it is machine-specific.
