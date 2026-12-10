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

The production bundle was uploaded on 2026-12-10 to `https://gba-low-altitude-observatory.netlify.app` (deploy ID `6b1aba898dda5988c6e923ae`). Anonymous checks of the home page, an SPA route, and `overview.json` returned HTTP 401. Confirm **Project configuration → General → Visitor access → Project visibility → Public** in Netlify before sharing the URL. The Netlify CLI site list shows no Git repository URL. The public GitHub repository `zhenghhhui-cmyk/gba-low-altitude-observatory` now exists with an empty `main` branch; the local Git remote points to it. GitHub code push and Netlify continuous deployment remain pending: the connected GitHub account currently has read-only access to that repository, and local GitHub CLI authentication failed because the device authorization endpoint timed out.
