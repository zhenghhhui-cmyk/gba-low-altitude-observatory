# Methodology and data limitations

## Population

The current working population is the latest available nine-city enterprise candidate workbook. The source labels every record with the same low-altitude-economy flag and contains keyword screening fields. No company-by-company business-evidence table was supplied for this version. Results should therefore be read as the structure of the observed candidate database, not as a verified census of firms whose principal business is low-altitude economy.

## Geography and time

City is taken from the source registration city field. It is not inferred from a precise address. The main study window is 2000–2025, based on registration year. Sixty-five source records have registration years before 2000 and are excluded from study-period figures.

Annual counts show registration-year cohorts observed in the current candidate database. They do not establish complete annual registrations. A cumulative line is labeled cumulative sample records; it is not historical active stock. Current status is a source snapshot and is not backcast to earlier years.

## Industrial classifications

The low-altitude-economy national statistical classification (4 major, 23 middle, 65 minor categories) is distinct from the source workbook's national-economy industry levels 1–3. The 4/23/65 directory, core flags, and 20/20/25 chain mapping are extracted from the existing research statistics workbook, which was generated from the formal crosswalks described in the previous research scripts. Current enterprise counts require a matching enterprise-to-minor-category association file. No such file was found in the supplied source directory, so the site shows the taxonomy and marks its current counts as pending.

Core and non-core groups can overlap where one entity has multiple minor-category associations. Upstream, midstream, and downstream values also follow the existing association rule; the 12 horizontal-support labels in the prior methodology are not represented as a fourth exclusive chain stage.

## Enterprise attributes

- Registration capital is analyzed only as registration capital. The existing capital ladder is retained: 0–10, 10–50, 50–100, 100–200, 200–500, 500–1,000, 1,000–5,000, 5,000–10,000, and over 10,000 ten-thousand RMB, plus unparsed. The builder converts only explicit supported RMB units.
- Official large/medium/small/micro classification is undetermined because the current source lacks headcount, operating revenue, total assets, and an official classification result. Registration capital is not used to infer enterprise size.
- The source has many dated variants of registration status. The display normalizes them to a small set of current-status categories and retains the raw detail only nowhere in the public output.
- The existing research outputs do not provide a confirmed founding-year ladder for this source. The site uses annual registration-year data rather than inventing additional cohort cut points.

## Space

No reliable nine-city GeoJSON boundary file was supplied or found in the source directory. The Spatial page uses measured city counts, rankings, shares, and city links. It does not draw approximate administrative boundaries.
