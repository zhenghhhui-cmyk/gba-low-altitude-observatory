# 本地测试报告

测试日期：2026-12-28<br>
项目：PRD珠三角 · 低空经济产业观测平台 0.3.0（V3 企业分类成果3 口径）<br>
主数据源：用户确认的 `广东珠三角九市-低空经济企业数据库1966-2025年.xlsx`；企业标签来自 `企业分类成果3/企业分类结果.xlsx`（V3 四维分类宽表）

## 验收结论

| 检查项 | 结果 | 证据 |
|---|---|---|
| 数据处理与口径校验 | 通过 | `validate_data.py` PASSED；研究期 15,358 家；九市合计、26 个年度合计与注册资本梯队合计均为 15,358；`15,358 + 384 = 15,742` 对账一致；当前公开 JSON 仅含汇总数据。 |
| 产业结构立方体校验 | 通过 | `validate_industry_cube.py` 70 项全部通过：234 格 × 234 测度；`broad` / `exact` 两口径；`core + nonCore = labeled` 且 `both = 0`；主营大类、主营链位合计 = labeled；中类—小类—大类层级可加性；headline 与 `industry_statistics.json` 双向对账（15,358 / 6,898 / 10,412 / 4,946 / 8,637·1,286·706·4,729 / 8,920·706·1,703·4,029）；敏感字段扫描。 |
| 创新数据校验 | 通过 | `validate_innovation_data.py` 70 项全部通过（与上次一致，未受本次迁移影响）。 |
| Python 单元测试 | 通过 | `python -m unittest discover -s tests -v` 共 30 项全部通过：年份解析、城市/状态规范化、注册资本单位与梯队边界；标准分类表表头与缺失目录降级；`resolve_classification_workbook` 工作簿/目录解析与缺失报错、排除原因标签与排序；分号切分规则（顿号不切）；V3 立方体结构、单元格恒等式、切片合计与 headline 对账、口径块自洽；`chain_statistics` 四段链位 24/12/12/17 与主营 8,637/1,286/706/4,729；`overview.excludedInScope` 384 拆分；边界几何与发布载荷；创新产出对账。 |
| TypeScript 与生产构建 | 通过 | `npx tsc -b` 无报错；`pnpm build` 成功（5.50 s），入口 `assets/index-CUPEdg72.js`、`IndustryPage-7itaB_I1.js`、`MethodologyPage-DIXaIJly.js`、`CitiesPage-BQL-AN8_.js`、`EvolutionPage-CX0qNhWx.js`、`HomePage-DTCBLtgq.js`。 |
| 站内口径自洽 | 通过 | `overview.json`：studyPeriodCount 15,358、rawStudyPeriodCount 15,742、excludedInScope 384（分支 339 / 反低空玩具模型 38 / 非九市 7）、coreCount 10,412、nonCoreCount 4,946、chainCounts 8,637/1,286/706/4,729；`industry_statistics.json`：labelCoverage 15,358（100.0%）/ 6,898（44.91%）、63/65 小类、平均标签 1.80 / 2.18；`chain_statistics.json` 四段小类数 24/12/12/17。 |
| 立方体与文档数字对账 | 通过 | `industry_cube.json`（142,099 字节，234 测度）与 `reports/INDUSTRY_CUBE_CHECK.md` 全部一致：纳入 15,358、官方精确对应 6,898、核心 10,412、非核心 4,946、主营链位 8,637/1,286/706/4,729、主营大类 8,920/706/1,703/4,029、横向支撑 4,729、宽口径平均标签 1.80、精确口径 2.18。 |
| 前端旧文案清理 | 通过 | `grep -rnE "严格|宽松|未分类|未获识别|核心与非核心存在重叠|二次分类成果|二次分类" src public/data/*.json` 无命中；Home / Evolution / Cities / Methodology / Industry 的分母与数字全部改为 15,358 / 6,898 / 10,412 / 4,946 / 8,637·1,286·706·4,729，链位说明改为 24/12/12/17，方法页对账行改为「纳入统计 15,358 + 排除主体 384 = 研究期原始 15,742」。 |
| 分类结果接入（V3） | 通过 | `build_data.py` 退出码 0：主库研究期 15,742 家与成果3 纳入 15,358 + 排除 384 对账闭合，企业代码一一对应；城市均落在九市内；注册年份可解析；小类代码均在 65 类目录内；核心小类 36 个、链位 24/12/12/17。7 条非致命预警写入质量报告（含 384 家排除拆分、宽口径 100% / 精确 44.91%、63/65 小类命中）。 |
| 数据结构文档同步 | 通过 | `docs/DATA_SCHEMA.md` 已更新 overview / industry_statistics / cube / chain 字段口径；`README.md`、`docs/METHODOLOGY.md`、`docs/DATA_SOURCE_AUDIT.md`、`docs/CHANGELOG.md`、`docs/UPGRADE_PROMPT.md`、`HANDOFF.md` 同步更新。 |

## 数据质量提示

- 源记录 15,807 条；65 条注册年份早于 2000 年（1984—2025）；2000—2025 研究期原始主体 15,742 家。
- 成果3 纳入九市主体 15,358 家（100% 宽口径归类），结构性排除 384 家：分支机构 339、已核实不属于研究范围（反低空/玩具模型）38、城市不在九市 7。
- 宽口径 15,358 家覆盖 63/65 小类，平均每家 1.80 个标签；官方精确对应 6,898 家（44.91%），平均 2.18 个标签，覆盖 63/65 小类。
- 核心 / 非核心读 `宽口径_核心属性` 标签：10,412 / 4,946，互斥（both = 0）；官方精确对应口径核心 3,578 / 非核心 3,320。按「主∪次」小类集合重算会多出 1,607 家，禁止使用。
- 主营链位（`宽口径_产业链位置`）：上游 8,637 / 中游 1,286 / 下游 706 / 横向支撑 4,729（合计 15,358）；链位涉及（多标签）10,579 / 3,388 / 1,068 / 8,267，不可相加。主营大类：01 8,920 / 02 706 / 03 1,703 / 04 4,029。
- 6 组同名但统一社会信用代码不同的记录按不同主体保留；58 条纳入主体的注册资本无法按明确单位规则解析，归入「缺失/无法解析」。
- 宽口径为描述性归类（含产品归属、登记模板与行业/名称兜底），前端不展示置信度；A 级已核实业务主体仅 18 家，引用时请以官方精确对应（6,898）观察高可信子集。
- 缺少同年从业人数、营业收入、资产总额或官方划型结果，15,358 家官方规模均无法判定；注册资本不作替代。
- 九市行政边界来自天地图（EPSG:4490），几何面积合计 54,724.6 km²；逐市偏差 −4.5%（珠海）～+0.6%（肇庆），合计 −0.8%，未做几何修正。
- 企业只按登记城市归属到市级质心，不做地址级地理编码；密度与重心是城市尺度指标。

## 构建提示

`pnpm build` 成功并按路由拆分。入口块 `index-CUPEdg72.js` 270.31 kB（gzip 86.69 kB），图表块 355.55 kB（gzip 118.56 kB，低于 500 kB 提示阈值），产业结构页分块 `IndustryPage-7itaB_I1.js` 53.82 kB（gzip 15.17 kB）。

## 发布状态

- **GitHub**：迁移提交 `a5296f9` 已推送到 `main`（作者 `zhenghhhui-cmyk`）。
- **Netlify**：推送后自动构建并上线，2026-12-28 实测线上入口 `assets/index-CUPEdg72.js` 与本地构建一致；`/`、`/industry`、`/methodology`、`/cities`、`/evolution`、`/data/industry_statistics.json` 均返回 HTTP 200；线上 `/data/industry_cube.json` 为 142,099 字节、234 个度量，`calibers` 仅 `broad` / `exact`，`headline.labeledBroadInScope = 15358`、`labeledExactInScope = 6898`；线上 `/data/overview.json` 的 `studyPeriodCount = 15358`、`rawStudyPeriodCount = 15742`、`excludedInScope.count = 384`、`coreCount = 10412`、`chainCounts = 8,637/1,286/706/4,729`。
- 企业名单仍仅在本机开发预览中使用，未进入公开仓库或线上产物。
