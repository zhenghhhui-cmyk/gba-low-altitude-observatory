# Deployment and data refresh

## Local development

Use Node.js 24.22.3 and Python 3.10 or later. Install JavaScript and Python dependencies:

```powershell
pnpm install
python -m pip install -r requirements.txt
```

Generate data without copying the source workbook into the repository:

```powershell
python scripts/build_data.py `
  --source "D:\path\to\nine-city-enterprise-database.xlsx" `
  --taxonomy-workbook "D:\path\to\01_国家65小类标准分类映射表.xlsx" `
  --chain-mapping "D:\path\to\02_产业链上中下游映射表.xlsx" `
  --reclass-folder "D:\path\to\二次分类成果"
python scripts/build_maps.py --source "D:\path\to\boundaries"
python scripts/build_innovation_data.py --source "D:\path\to\patents.xlsx"
python scripts/validate_data.py
python scripts/validate_industry_cube.py
python scripts/validate_innovation_data.py
python -m unittest discover -s tests -v
pnpm dev
```

`build_data.py` writes both the aggregate payloads and the city × year cube (`public/data/industry_cube.json`); there is no separate step for the cube.

The enterprise detail preview is served only by the local Vite development server. `pnpm build` does not run the private-data builder and does not include `.local-data/`.

## Refresh procedure

1. Confirm the chosen workbook and its update date.
2. Run `scripts/build_data.py` against the local source, the official 65-minor standard table, the chain mapping and the 二次分类成果 folder. The builder aborts if the three re-classification workbooks disagree on the enterprise set, if an identifier repeats or is blank, if a city or minor code falls outside the catalog, if a registration year cannot be parsed, or if a strict-caliber core label contradicts its hit minor codes.
3. Review `reports/data_quality_report.md`, `public/data/data_quality_report.json` and `reports/INDUSTRY_CUBE_CHECK.md`.
4. Run `scripts/validate_data.py`, `scripts/validate_industry_cube.py` and the Python unit tests.
5. Run `pnpm build`, inspect `dist/` for the absence of enterprise detail, and review the public fields before committing.
6. Commit the reviewed aggregates and source code. Netlify's Git-connected build uses `pnpm build` and publishes `dist/`.

If a hard check fails, the data build returns a non-zero status and leaves the previous aggregate files in place. Do not publish a failed refresh.

## Enterprise-list release gate

The default build writes a reduced list only under `.local-data/`. To generate a candidate public list after the field-level review, pass `--enable-public-enterprise-list`. That option writes `public/data/enterprise_master.json`; it is Git-ignored intentionally. Add it to a release only after review and with an explicit force-add. The generated list excludes source identifiers, legal representatives, precise addresses, registration authorities, business scopes, phones, and emails.

## Netlify

`netlify.toml` sets `pnpm build`, publishes `dist`, pins Node 24.22.3, and redirects SPA routes to `index.html`. The repository requires no runtime database or environment secret. A Git-connected Netlify site can deploy on each pushed commit.

## GitHub

Keep the repository free of original Excel/Stata files and `.local-data/`. Commit only source code, documentation, aggregate JSON that has passed checks, and taxonomy labels approved for use. Configure the Git remote for the repository `gba-low-altitude-observatory` after it exists.

## Current release state

Updated 2026-12-28 (0.6.0: Innovation module rebuilt on the 12.28 patent source V2; Industry page 5 boards + 274-measure cube unchanged since 0.5.2).

- **GitHub.** `zhenghhhui-cmyk/gba-low-altitude-observatory` is public. `main` advanced on 2026-12-11 to `8044e43` (removed the five-dimension yearly trend, on top of `11b2d08`: rename to PRD珠三角, count only classified enterprises, year-by-year series in every industry block), on top of `de7a45b` (second-round classification, city × year cube, city radar), `547ff96` (innovation-output module), `3a0d699` (year and city industry slices), `3e1608c` (enterprise-classification integration) and `e44195e` (nine-city boundaries and spatial analysis); 21 commits, 103 tracked files. Commits after `8044e43` only record this deploy state and change no code or data. Every commit carries the `zhenghhhui-cmyk` author and committer identity. No force-push was ever needed because the remote branch was empty at the first push.
- **Netlify.** Site `4023e5a4-e1db-462f-99b1-82bd5f8572ec` serves `https://gba-low-altitude-observatory.netlify.app`. The live site now matches commit `8044e43`: the served entry bundle is `assets/index-ExclL_SW.js` and the industry chunk is `IndustryPage-Ba5XbnFj.js`, the same filenames as the local `pnpm build` output. Git-sourced builds reached production within about a minute of the push.
- **Industry payloads.** `/data/industry_cube.json` (135,998 bytes, 234 cells × 224 measures) and `/data/industry_statistics.json` are served statically and return HTTP 200 anonymously; the cube is fetched only on `/industry`.
- **Rename check.** The live document title reads `PRD珠三角 · 低空经济产业观测平台`, the header link carries `aria-label="PRD珠三角 首页"` and the footer reads `PRD 珠三角 · 低空经济产业观测平台`; no `GBA …` string remains in the source or the served bundle.
- **Innovation payloads.** `public/data/innovation/` is served statically as 10 top-level JSON files plus 15 detail shards (`patent_details/00–14.json`; 25 files, 15,937,115 bytes): `/data/innovation/overview.json` carries the 4,672 / 4,685 / 643 / 65,093 / 2,094 full figures and the nine-city 4,643 / 4,656 / 641 / 65,012 / 2,090 scope; `/data/innovation/patents.json` (1,363,252 bytes) lists all 4,672 low-altitude technology patents; `/data/innovation/patent_enterprises.json` (2,094 enterprises) and `patent_details/*.json` are fetched only when the reader switches E to all-patent mode or opens a patent detail. The page loads the 9 main payloads only on `/innovation`.
- **Access control.** The site had `sso_login` enabled, which returned HTTP 401 and a Netlify login redirect on every route. It was switched back off through the Netlify API; anonymous checks of `/`, `/evolution`, `/spatial`, `/industry`, `/cities`, `/cities/深圳市`, `/enterprises`, `/methodology` and `/data/overview.json` now return HTTP 200.
- **Continuous deployment.** Enabled. The Netlify project is linked to `https://github.com/zhenghhhui-cmyk/gba-low-altitude-observatory`, branch `main` (GitHub App installation `191336881`; build command and publish directory come from `netlify.toml`). Two Git-sourced builds ran on 2026-12-10: `6b1acdfae897d6451de0615a` for commit `f20cfa1` and `6b1ace16ad782863072f39a8` for commit `908e782`; the latter was the first Git-sourced production publish. Both reached `state: ready` with the `pnpm build` output. Later commits that touch only documentation rebuild the same `dist/` assets. An earlier API-triggered deploy (`6b1ac8664f6ff764a0caa0e2`) failed with `Unable to access repos` while the remote branch was still empty; it is superseded and harmless.
- **Network note.** In this environment `github.com` HTTPS is intermittent through the session proxy: `CONNECT tunnel failed, response 502` and `Empty reply from server` appear sporadically, and a push may need two or three retries. `api.github.com` is stable. Git uses the session's `HTTP(S)_PROXY` environment variables; the repository-local config keeps only `http.version=HTTP/1.1`. No proxy address is hard-coded in the repo.
- **Credentials.** Git Credential Manager holds a stored credential for `zhenghhhui-cmyk`, so later pushes do not need a new login. No token is stored in the repository.

### Verifying a Git-connected deploy

After a push, wait for the build to finish, then confirm the deploy lists `context: production` and the pushed commit, and that the site still answers anonymously:

```powershell
curl https://gba-low-altitude-observatory.netlify.app/data/overview.json
```

Check `/`, one SPA route such as `/cities/深圳市`, and `/data/overview.json`. If every route returns HTTP 401 with a `Login Redirect` body, the site's `sso_login` access control has been switched on again; turn it off in Project configuration → Access control, or with `PATCH /api/v1/sites/{site_id}` and `{"sso_login": false}`.

The fastest way to prove a deploy equals the current build without a Netlify token is to compare asset hashes:

```powershell
Select-String -Path dist/index.html -Pattern 'assets/index-[A-Za-z0-9_-]+\.js'
curl -s https://gba-low-altitude-observatory.netlify.app/ | Select-String 'assets/index-[A-Za-z0-9_-]+\.js'
```

Identical hashes mean production serves exactly the local `dist/`. Lazy-route chunks carry their own hashes, so a page-specific change can be confirmed by requesting `/assets/<Chunk>-<hash>.js` and expecting HTTP 200.
