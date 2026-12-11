# Industry Cube Check

- Generated: 2026-12-11T12:55:30+08:00
- Source folder: `二次分类成果`
- Corpus enterprises: 15,807
- In-scope enterprises (2000–2025): 15,742 (excluded: 65)
- Cube cells: 234 (9 cities × 26 years)
- Measures per cell: 222
- Payload size: 131.7 kB

## Caliber totals

| 口径 | 有标签（全库） | 有标签（研究期） | 平均标签数 | 命中/65 小类 |
|---|---|---|---|---|
| 严格 | 5,463 | 5,427 | 1.61 | 41 |
| 宽松 | 9,790 | 9,749 | 1.35 | 51 |

## Recomputed aggregates

Group counts overlap (an enterprise can carry a core and a non-core minor), so the group counts
are not exclusive labels. `core + nonCore − both = labeled` for every cell.

| 指标 | 严格口径 | 宽松口径 |
|---|---|---|
| 核心产业（组计数，含两类都命中） | 4,172 | 4,469 |
| 非核心产业（组计数，含两类都命中） | 2,734 | 6,788 |
| 两类都命中 | 1,479 | 1,508 |
| 核心产业（核心优先口径，含两类都命中） | 4,172 | 4,499 |
| 非核心产业（不含两类都命中） | 1,255 | 5,291 |
| 上游（主营） | 1,292 | 5,182 |
| 中游（主营） | 2,995 | 3,320 |
| 下游（主营） | 1,140 | 1,247 |
| 跨链位企业 | 1,587 | 2,292 |

## City totals (strict)

| 城市 | 样本 | 有标签 | 有标签率 | 核心产业 | 核心占有标签 |
|---|---|---|---|---|---|
| 广州市 | 7,001 | 1,147 | 16.4% | 1,079 | 94.1% |
| 深圳市 | 6,303 | 3,077 | 48.8% | 2,128 | 69.2% |
| 珠海市 | 447 | 251 | 56.2% | 218 | 86.9% |
| 佛山市 | 344 | 156 | 45.3% | 118 | 75.6% |
| 东莞市 | 919 | 412 | 44.8% | 327 | 79.4% |
| 中山市 | 185 | 89 | 48.1% | 77 | 86.5% |
| 惠州市 | 351 | 172 | 49.0% | 129 | 75.0% |
| 江门市 | 92 | 63 | 68.5% | 43 | 68.3% |
| 肇庆市 | 100 | 60 | 60.0% | 53 | 88.3% |

## Checks passed

- Every measure is a non-negative integer; labeled ≤ sample; loose labeled ≥ strict labeled.
- Per cell: core + non-core − both = labeled; main-major and main-chain counts sum to labeled;
  business-segment counts sum to strict labeled; middle counts sit between their largest minor and the sum of minors.
- Cube totals equal an independent per-record recomputation for sample, labeled, core, non-core and sales.
- Every city and every year reconciles with the direct record count.
- Headline figures equal the figures published in `00_二次分类说明.md` (5,463 / 9,790 / 1,298 / 3,011 / 1,154 / 3,321 / 858 / 78 / 1,206 / 4,202 / 1,261 / 8,217).

- Loose-caliber core label drift corrected from the source table: 24 enterprises.
  The workbook labels them 核心产业 while every minor code they carry is non-core; the label is
  recomputed from the codes. Corpus exclusive labels move from the source's 4,523 核心 / 5,267 非核心
  to the recomputed 4,499 / 5,291 (sum unchanged at 9,790).
