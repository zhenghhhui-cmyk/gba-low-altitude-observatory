# Data Quality Report

- Source file: `广东珠三角九市-低空经济企业数据库1966-2025年.xlsx`
- Source modified: 2026-12-11T14:02:39+08:00
- Source rows: 15,807
- Rows in 2000–2025 scope: 15,742
- In-scope nine-city subjects: 15,358 (structurally excluded: 384)
- Excluded breakdown: 分支机构 339、反低空/玩具模型 38、非九市 7
- Fields: 21
- Unique unified credit codes: 15,807
- Duplicate code rows: 0
- Nine-city sum reconciles: yes
- Annual sum reconciles: yes
- Capital values not classified: 58
- Official enterprise size coverage: 0 / 15,358
- Current enterprise-to-taxonomy association file: available

## Warnings

- 65 records fall outside the 2000–2025 research window and are excluded from study statistics.
- 6 rows share a company name; distinct unique codes are retained as separate legal-entity records.
- 58 in-scope registration-capital values have no supported unit or could not be parsed; they remain unclassified.
- 九市 2000–2025 原始主体 15,742 家中结构性排除 384 家（分支机构 339、反低空/玩具模型 38、非九市 7），不计入任何统计分母；宽口径统计主体为 15,358 家。
- Headcount, operating revenue, total assets, and an official size result are absent; official large/medium/small/micro classification is undetermined for all in-scope records.
- 宽口径下 15,358 家九市主体全部获得至少一个官方 65 小类归类（覆盖率 100.0%），其中官方精确对应 6,898 家（44.9%）。宽口径含产品归属、登记模板与行业/名称兜底，属描述性分类；两套口径分母不同，不可混用。
- 宽口径下 2 个 of 65 小类在本轮样本中没有命中企业；计数为 0 而非未知。

## Release gate

Aggregate files are ready.
