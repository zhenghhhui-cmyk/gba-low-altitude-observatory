# Data source and version audit

Audit date: 2026-12-10. The files were inspected in place. No source workbook was modified or copied into this repository.

## Enterprise database versions

| File | Modified | Records | Fields | Audit result |
|---|---:|---:|---:|---|
| `广东珠三角九市-低空经济企业数据库1966-2025年.xlsx` | 2026-12-10 19:16 | 15,807 | 21 | Nine-city scope; selected as the current working source because it is the latest region-specific file. Unified credit codes are unique. |
| `低空经济企业数据库1966-2025年.xlsx` | 2026-11-24 21:45 | 88,133 | 21 | National file. All 15,807 nine-city codes are present; all 20 other fields match on those records. |
| `低空经济企业数据库1966-2025年.dta` | 2026-11-14 19:43 | 88,133 | 21 | National Stata copy; unique codes. Older than the Excel version. |

The 21 fields in the selected workbook are: unified credit code, company name, low-altitude-economy flag, low-altitude keywords, current enterprise status, legal representative, registration year, registration date, province, city, county/district, registered capital, national-economy industry levels 1–3, business-term start and end, registration authority, registered address, business scope, and source update date.

The newest nine-city workbook is an exact field-level subset of the November national Excel workbook. The user has confirmed this file, `广东珠三角九市-低空经济企业数据库1966-2025年.xlsx`, as the controlling enterprise analysis source. The older nationwide files are used only for version comparison, not as the site's statistical base.

## Related research outputs

The existing `企业总体特征统计结果.xlsx` was modified 2026-11-24 and describes a different sample of 100,750 enterprises, with 191,406 enterprise-to-minor-category associations. Its accompanying methodology says the underlying final-library source was stored under `E:\企业数据提取\低空经济企业识别成果_最终版\`; that path is not present on this machine. Those statistics do not reconcile to the current 15,807-row nine-city workbook and are not used as current counts.

The prior statistics workbook does contain a taxonomy extract with 4 major classes, 23 middle classes, 65 minor classes, 36 core minor classes, and the existing 20/20/25 chain mapping. The site reuses those labels and assignments as a directory. It does not reuse counts from the old sample.

## Selected scope and quality observations

- Selected source rows: 15,807; unique unified credit codes: 15,807; duplicate code rows: 0.
- Duplicate company-name rows: 6. These have different unified credit codes and are retained separately.
- Registration years: 1984–2025; 65 records precede the 2000–2025 study window. No record with a valid year is later than 2025.
- Study-period sample: 15,742; the nine city totals and 26 annual totals both reconcile to 15,742.
- The source's low-altitude-economy flag has a single value across the workbook. It is treated as a source screening label, not individual business verification.
- Registration capital can be parsed only when its unit is explicit and supported. Other values remain in `缺失/无法解析`.
- Current registration status is a snapshot field. It is not reconstructed as a historical status series.
- No enterprise-to-65-category association table, official enterprise-size inputs, or reliable city-boundary GeoJSON was found in the supplied database directory.

## Publication choice

Public aggregates are generated from the selected nine-city workbook. The full enterprise list is kept in the ignored `.local-data/` folder for local preview and is not written to the public JSON directory unless the explicit publication option is enabled after review.
