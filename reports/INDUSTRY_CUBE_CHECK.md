# Industry Cube Check (V3)

- Generated: 2026-12-28T11:16:18+08:00
- Source folder: `企业分类成果3`
- Corpus enterprises: 15,358 (excluded: 384)
- In-scope enterprises (2000–2025): 15,358 (excluded: 0)
- Cube cells: 234 (9 cities × 26 years)
- Measures per cell: 234
- Payload size: 138.8 kB

## Caliber totals

| 口径 | 有标签（全库） | 有标签（研究期） | 平均标签数 | 命中/65 小类 |
|---|---|---|---|---|
| 宽口径 | 15,358 | 15,358 | 1.8 | 63 |
| 官方精确对应 | 6,898 | 6,898 | 2.18 | 63 |

## Recomputed aggregates

Core / non-core are read from the V3 label (`宽口径_核心属性`), which follows the
main minor only; `core + nonCore = labeled` holds and `both` is always 0.

| 指标 | 宽口径 | 官方精确对应 |
|---|---|---|
| 核心产业 | 10,412 | 3,578 |
| 非核心产业 | 4,946 | 3,320 |
| 上游（主营） | 8,637 | 2,594 |
| 中游（主营） | 1,286 | 444 |
| 下游（主营） | 706 | 637 |
| 横向支撑（主营） | 4,729 | 3,223 |
| 跨链位企业 | 6,232 | 3,869 |

## City totals (broad)

| 城市 | 样本 | 有标签 | 官方精确对应 | 核心产业 |
|---|---|---|---|---|
| 广州市 | 6,915 | 6,915 | 1,806 | 4,443 |
| 深圳市 | 6,135 | 6,135 | 3,729 | 4,274 |
| 珠海市 | 432 | 432 | 266 | 354 |
| 佛山市 | 311 | 311 | 175 | 213 |
| 东莞市 | 888 | 888 | 532 | 635 |
| 中山市 | 180 | 180 | 101 | 133 |
| 惠州市 | 323 | 323 | 173 | 231 |
| 江门市 | 86 | 86 | 55 | 65 |
| 肇庆市 | 88 | 88 | 61 | 64 |

## Checks passed

- Every measure is a non-negative integer; labeled ≤ sample; exact labeled ≤ broad labeled.
- Per cell: core + non-core = labeled (label caliber); main-major and main-chain counts sum to labeled.
- Cube totals equal an independent per-record recomputation for sample, labeled, core, non-core and exact.
- Every city and every year reconciles with the direct record count.
- Headline figures equal the figures published in `企业分类说明.md` (V3):
  15,358 / 6,898 / 10,412 / 4,946 / 8,637 / 1,286 / 706 / 4,729 / 8,920 / 706 / 1,703 / 4,029.

