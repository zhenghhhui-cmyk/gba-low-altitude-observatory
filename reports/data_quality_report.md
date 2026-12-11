# Data Quality Report

- Source file: `广东珠三角九市-低空经济企业数据库1966-2025年.xlsx`
- Source modified: 2026-12-10T19:16:08+08:00
- Source rows: 15,807
- Rows in 2000–2025 scope: 15,742
- Fields: 21
- Unique unified credit codes: 15,807
- Duplicate code rows: 0
- Nine-city sum reconciles: yes
- Annual sum reconciles: yes
- Capital values not classified: 398
- Official enterprise size coverage: 0 / 15,742
- Current enterprise-to-taxonomy association file: available

## Warnings

- 65 records fall outside the 2000–2025 research window and are excluded from study statistics.
- 6 rows share a company name; distinct unique codes are retained as separate legal-entity records.
- 398 in-scope registration-capital values have no supported unit or could not be parsed; they remain unclassified.
- Headcount, operating revenue, total assets, and an official size result are absent; official large/medium/small/micro classification is undetermined for all in-scope records.
- 严格口径下 10,315 家研究期企业没有具体业务证据，计数只描述 5,427 家有标签企业；宽松口径另有 4,322 家仅靠登记模板或目录式表述获得标签。
- 严格口径下 24 个 of 65 小类在本轮样本中没有命中企业；计数为 0 而非未知。
- 来源表 03 有 24 家企业的宽松口径核心属性与其命中小类不一致；本站按小类代码复算核心属性，差异已记录在 industry_cube.json 与校验报告中。

## Release gate

Aggregate files are ready.
