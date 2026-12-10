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
  --taxonomy-workbook "D:\path\to\existing-research-statistics.xlsx"
python scripts/validate_data.py
python -m unittest discover -s tests -v
pnpm dev
```

The enterprise detail preview is served only by the local Vite development server. `pnpm build` does not run the private-data builder and does not include `.local-data/`.

## Refresh procedure

1. Confirm the chosen workbook and its update date.
2. Run `scripts/build_data.py` against the local source and existing taxonomy workbook; pass `--association-file` only when the matching company-to-small-category file is available.
3. Review `reports/data_quality_report.md` and `public/data/data_quality_report.json`.
4. Run `scripts/validate_data.py` and the Python unit tests.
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

Updated 2026-12-10 after the GitHub handoff.

- **GitHub.** `zhenghhhui-cmyk/gba-low-altitude-observatory` is public. `main` was pushed on 2026-12-10 at commit `f20cfa1` (6 commits, 59 tracked files). The push ran as `zhenghhhui-cmyk` after the connector account was switched from the previous read-only account; local history was rewritten so every commit carries the `zhenghhhui-cmyk` author and committer identity. No force-push was needed because the remote branch had been empty.
- **Netlify.** Site `4023e5a4-e1db-462f-99b1-82bd5f8572ec` serves `https://gba-low-altitude-observatory.netlify.app`. The current production deploy is `6b1aba898dda5988c6e923ae` (CLI upload of `pnpm build` output); its entry bundle `assets/index-Cujzdiz7.js` is byte-identical to the current local build, so the live site matches commit `f20cfa1`.
- **Access control.** The site had `sso_login` enabled, which returned HTTP 401 and a Netlify login redirect on every route. It was switched back off through the Netlify API; anonymous checks of `/`, `/evolution`, `/spatial`, `/industry`, `/cities`, `/cities/深圳市`, `/enterprises`, `/methodology` and `/data/overview.json` now return HTTP 200.
- **Continuous deployment.** Not yet enabled. The site is still unlinked (`repo_url` is null), and `PUT /api/v1/sites/{id}` with a `repo` object is silently ignored because the Netlify GitHub App has no installation yet. Linking requires one browser step: Project configuration → Developer settings → Continuous deployment → Repository → **Link repository** → GitHub → authorize the Netlify GitHub App for `zhenghhhui-cmyk` → select `gba-low-altitude-observatory`, branch `main`. Build command and publish directory come from `netlify.toml`, so nothing needs to be typed.
- **Network note.** In this environment `github.com` HTTPS is only reachable through the local proxy `http://127.0.0.1:58588`; `api.github.com` works directly. The repository-local Git config therefore sets `http.proxy` and `http.version=HTTP/1.1`. That config is local-only and is not committed.
- **Credentials.** Git Credential Manager now holds a stored credential for `zhenghhhui-cmyk`, so later pushes do not need a new login. No token is stored in the repository.

### Remaining release step

Link the repository in the Netlify UI (path above), then confirm that the automatically triggered deploy builds with `pnpm build` and publishes `dist`. After that, every push to `main` deploys. Until then, publish manual deploys with `pnpm build` followed by an upload of `dist/`.
