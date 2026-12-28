# 本地测试报告

测试日期：2026-12-28<br>
项目：PRD珠三角 · 低空经济产业观测平台 0.5.0（产业结构页 5 板块：总览 + C 四大业态 / D 核心与非核心 / E 产业链 / F 规模与生命周期；企业主体属性 274 测度 + lifecycle 退出记录块）<br>
主数据源：用户确认的 `广东珠三角九市-低空经济企业数据库1966-2025年.xlsx`；企业标签来自 `企业分类成果3/企业分类结果.xlsx`（V3 四维分类宽表）

## 验收结论

| 检查项 | 结果 | 证据 |
|---|---|---|
| 数据处理与口径校验 | 通过 | `validate_data.py` PASSED；研究期 15,358 家；九市合计、26 个年度合计与注册资本梯队合计均为 15,358；`15,358 + 384 = 15,742` 对账一致；当前公开 JSON 仅含汇总数据。 |
| 产业结构立方体校验 | 通过 | `validate_industry_cube.py` 105 项全部通过：234 格 × 274 测度；四组主体属性（size 5 / insured 6 / age 4 / status 5，两套口径）逐格闭合到 `labeled` 并与硬编码合计对账；`lifecycle` 块（4,018 + 309 = 4,327 非存续、0—21 年 22 桶、2021 退出 853、类型 3,390 / 618 / 10、峰值 2 年 881、headline.lifecycleSummary 一致）；禁用词零命中；`broad` / `exact` 两口径；`core + nonCore = labeled` 且 `both = 0`；主营大类、主营链位合计 = labeled；中类—小类—大类层级可加性；headline 与 `industry_statistics.json` 双向对账（15,358 / 6,898 / 10,412 / 4,946 / 8,637·1,286·706·4,729 / 8,920·706·1,703·4,029）；敏感字段扫描。 |
| 创新数据校验 | 通过 | `validate_innovation_data.py` 70 项全部通过（与上次一致，未受本次迁移影响）。 |
| Python 单元测试 | 通过 | `python -m unittest discover -s tests -v` 共 32 项全部通过（新增主体属性分组闭合与 lifecycle 退出记录对账两项）：年份解析、城市/状态规范化、注册资本单位与梯队边界；标准分类表表头与缺失目录降级；`resolve_classification_workbook` 工作簿/目录解析与缺失报错、排除原因标签与排序；分号切分规则（顿号不切）；V3 立方体结构、单元格恒等式、切片合计与 headline 对账、口径块自洽；`chain_statistics` 四段链位 24/12/12/17 与主营 8,637/1,286/706/4,729；`overview.excludedInScope` 384 拆分；边界几何与发布载荷；创新产出对账。 |
| TypeScript 与生产构建 | 通过 | `npx tsc -b` 无报错；`pnpm build` 成功，入口 `assets/index-B-zFSx68.js`（270.27 kB / gzip 86.67 kB）、CSS `index-n0wPLt1D.css`（64.47 kB / gzip 14.14 kB）、`IndustryPage-Ciae4ntn.js`（103.76 kB / gzip 27.66 kB）、`Chart-Jz1kNGR3.js`（355.55 kB）、`ChartCard-NWlRY2c5.js`（328.05 kB）、`EvolutionPage-CzfcCGjd.js`、`CityDetailPage-CL7NwM5Y.js`、`MethodologyPage-apEkWifP.js`、`EnterprisesPage-B5Uat55Y.js`。 |
| 站内口径自洽 | 通过 | `overview.json`：studyPeriodCount 15,358、rawStudyPeriodCount 15,742、excludedInScope 384（分支 339 / 反低空玩具模型 38 / 非九市 7）、coreCount 10,412、nonCoreCount 4,946、chainCounts 8,637/1,286/706/4,729；`industry_statistics.json`：labelCoverage 15,358（100.0%）/ 6,898（44.91%）、63/65 小类、平均标签 1.80 / 2.18；`chain_statistics.json` 四段小类数 24/12/12/17。 |
| 立方体与文档数字对账 | 通过 | `industry_cube.json`（183,174 字节，274 测度 + `lifecycle` 块）与 `reports/INDUSTRY_CUBE_CHECK.md` 全部一致：纳入 15,358、官方精确对应 6,898、核心 10,412、非核心 4,946、主营链位 8,637/1,286/706/4,729、主营大类 8,920/706/1,703/4,029、横向支撑 4,729、宽口径平均标签 1.80、精确口径 2.18；主体属性 规模 36/818/4,431/10,049/24、参保 6,281/3,863/910/135/61/4,108、登记年龄 3,222/2,367/8,178/1,591、状态 11,031/3,603/637/79/8（精确口径 32/488/2,190/4,184/4、2,728/1,710/562/112/51/1,735、1,486/1,048/3,453/911、5,231/1,443/204/17/3）；退出记录 4,018 / 4,327 / 309、2021 年 853、峰值 2 年 881（精确口径 1,510 / 1,667 / 157）。 |
| 前端旧文案清理 | 通过 | `grep -rnE "严格|宽松|未分类|未获识别|核心与非核心存在重叠|二次分类成果|二次分类" src public/data/*.json` 无命中；`存活率|生存率|平均寿命|死亡率|低空业务年限|低空经营年限|官方划型` 在 `src` 与 `industry_cube.json` 零命中；`官方大中小微|官方企业规模` 旧文案零命中；Home / Evolution / Cities / Methodology / Industry 的分母与数字全部改为 15,358 / 6,898 / 10,412 / 4,946 / 8,637·1,286·706·4,729，链位说明改为 24/12/12/17，方法页对账行改为「纳入统计 15,358 + 排除主体 384 = 研究期原始 15,742」。 |
| 分类结果接入（V3） | 通过 | `build_data.py` 退出码 0：主库研究期 15,742 家与成果3 纳入 15,358 + 排除 384 对账闭合，企业代码一一对应；城市均落在九市内；注册年份可解析；小类代码均在 65 类目录内；核心小类 36 个、链位 24/12/12/17。7 条非致命预警写入质量报告（含 384 家排除拆分、宽口径 100% / 精确 44.91%、63/65 小类命中）。 |
| 年度双视图（逐年新增 / 累计总量） | 通过 | `cumulativeYearTotals()` 在切片层由 `Add(y)` 前缀和派生 `C(y)=Σ_{t=from..y} Add(t)`，末年累计 = 切片总量（`from` 改起点即可，如 `from=2000`）；`AnnualPair` 并排显示两图，各图独立 y 轴并在 note 注明「两图纵轴独立、不可按柱高比对」；`IndustrySliceBar` 三态开关 并排对比（默认）/ 仅逐年新增（`?mode=add`）/ 仅累计总量（`?mode=cum`），重置回到并排默认；A/B/C/D/E/H 年度图全部跟随；截面类图（结构构成、雷达、目录、排名）带「截面（当前切片）」徽标且不参与切换。 |
| 九市叠加雷达 | 通过 | `CityRadar` 增加「单市对比 / 九市叠加」（`?radar=overlay`）两个 tab；叠加时每市一个独立 radar series（九市配色），图例可逐市隐藏/显示，仅选中市 0.14 面积填充、其余仅轮廓；归一化保持同切片九市最优=100、五维等权；小雷达与排名表保留。 |
| 各市核心/非核心表达 | 通过 | 删除 `CoreSmallMultiples`（中类 Top6 深/浅色，曾被读成市级核心/非核心图）；新增 `CityCoreSplit`：各市横向 100% 堆叠条（核心 #0B9F92 / 非核心 #8794A8，段内标「X 家 · Y%」，核心占比降序：珠海 81.9% 居首、广州 64.3% 末位），下方附城市/已分类/核心/占比/非核心/占比小表，行点击切换城市。 |
| 图表去歧义与标注规范 | 通过 | 链位年度图与九市图改用主营链位 `chainMain`（四段互斥、合计 = 已分类），不再堆叠会重复计入的 `chainPresence`；H 图加入「其他行业（其余合计）」桶闭合到全部样本记录；横向条形图 category 轴标题 `nameLocation:'start'` 且不压首行，value 轴标题为「企业数（家）」等；图例位于顶部居中/底部居中且字号 ≥10；所有图 note 以「城市 · 年份 · 口径｜」开头；`CityDetailPage` 过期占位改为跳转 `/industry?city=…` 的链接；Evolution A 段标题对齐「逐年新增 / 累计总量」，B/C/D 链到 `/industry#major` `#core` `#chain`。 |
| 浏览器实测（桌面 + 移动端） | 通过 | 无头 Chrome 本地预览：`/industry` 默认并排（A 段左新增右累计、双 y 轴），`?mode=cum&radar=overlay` 单累计图 + 九市叠加雷达（9 条彩色轮廓 + 九市图例），B 结构 mix + 九市并排栈柱，C 四大业态，D `CityCoreSplit` + 小表，E 主营链位并排与九市图，H 含「其他行业（其余合计）」，局限卡新文案均正常；390px 宽移动端为单列不会横向溢出。 |
| 各市核心/非核心年度双视图（0.4.1） | 通过 | D 段新增并排图「各市核心占比年度对比」（九市折线，左 当年新增核心 ÷ 当年新增已分类，右 累计核心 ÷ 累计已分类，y 轴 0–100%，tooltip 按占比降序并给分子/分母，选单市时该市高亮）与「核心与非核心企业年度结构」（堆叠柱 核心 #0B9F92 / 非核心 #8794A8，堆叠合计 = 已分类，右轴折线为核心占比；范围 = 九市合计或所选市），均经 `AnnualPair` 跟随 `?mode` 开关；分母 < 5 家的小样本年份只画浅色散点、不连线（`SMALL_DENOM = 5`），tooltip 仍给数值并标「小样本」；末位累计占比逐市与 `CityCoreSplit` 截面一致（珠海 81.9%、江门 75.6%、中山 73.9%、肇庆 72.7%、惠州 71.5%、东莞 71.5%、深圳 69.7%、佛山 68.5%、广州 64.3%），已用立方体独立复算核对。 |
| 产业结构页 5 板块（0.5.0） | 通过 | 默认 `/industry` 仅挂载 `#panel-overview`（A → B → G → H → I → !，`.subnav` 六锚点 `#overview/#city/#radar/#taxonomy/#source/#notes`）；`?tab=major|core|chain|scale` 各仅挂载对应面板；hash 优先于 `tab`（`?tab=chain#core` → core、`#lifecycle` → scale、`#overview` → 总览），未知 `tab` 回落总览，`?radar=overlay` 无 `tab`/hash 停总览并滚到雷达，`?city=…` 停总览；切板块 push 历史并清 hash、浏览器后退/前进复原板块；切片栏改动（`mode=add` 等）保留 `tab`；「重置」只清 `caliber/city/from/to/mode/radar` 并保留 `?tab=scale`；吸顶标签栏（桌面 top=74px）状态下切板块落到新板块顶部；顶部口径提示默认折叠，「展开全文 / 收起全文」切换，「查看口径与局限 →」在非总览时回到总览 `#notes`。 |
| F 规模与生命周期板块（0.5.0） | 通过 | 数据：`industry_reclass.py` 读取 `原始规模 / 参保人数分组 / 年龄组_2025 / 状态归组 / 退出状态日期`；`build_industry_cube.py` 输出 274 测度与 `lifecycle` 块，硬对账通过。页面：F1 摘要条随视图切换（规模 36/818/4,431/10,049/24、大中型 5.6% 854 家 ⇄ 参保 6,281/3,863/910/135/61/4,108、有记录 4,969 家 32.4%），九市 100% 堆叠与数值表同步切换（表头 5 组 ⇄ 6 组），切到别板块再回来仍保持所选视图；数值表点击行切换城市并保留 `tab=scale`（珠海 432 家）；规模分组年度构成并排图跟随 `?mode=add`；F2 登记年龄 100% 堆叠、各注册年份队列当前状态构成（不随 `mode`）、退出年份分布与退出时存续时长分布随城市/口径（精确口径 6,898 / 32 / 520 / 退出 1,510）但不随 `from/to` 注册年份切片变化；口径边界写明「提供方原始标签，不是统计口径划型」「参保人数为代理、缺失 26.7%」「登记年龄 = 2025 − 注册年份，不是低空业务经营年限」「2025 快照」「退出记录仅含有日期者，不做存活/生存分析」。 |
| 浏览器交互与响应式（0.5.0） | 通过 | 无头 Chrome（CDP）对本地 `pnpm preview` 跑 75 项断言全部通过：面板挂载、URL/历史/后退前进、吸顶滚动落位、翻页按钮、键盘 ← → Home End 与焦点、口径提示折叠、subnav 与口径跳转滚动落位、视图切换与跨板块保持、城市行点击、重置、精确口径深链、无 JS 报错；390px 移动端五个板块均无横向溢出（scrollWidth = 390）且标签栏横向可滚，1440px 桌面无横向溢出（1407）。 |
| 结构与数据文档同步 | 通过 | `docs/DATA_SCHEMA.md` 已更新 overview / industry_statistics / cube / chain 字段口径与 `/industry` URL 参数（`mode`、`radar`）；`README.md`、`docs/METHODOLOGY.md`（两视图 / 累计定义与限制 / 图表阅读约定 / 雷达叠加）、`docs/CHANGELOG.md`（0.4.0）、`docs/UPGRADE_PROMPT_V2.md`、`HANDOFF.md`、本报告同步更新。 |

## 数据质量提示

- 源记录 15,807 条；65 条注册年份早于 2000 年（1984—2025）；2000—2025 研究期原始主体 15,742 家。
- 成果3 纳入九市主体 15,358 家（100% 宽口径归类），结构性排除 384 家：分支机构 339、已核实不属于研究范围（反低空/玩具模型）38、城市不在九市 7。
- 宽口径 15,358 家覆盖 63/65 小类，平均每家 1.80 个标签；官方精确对应 6,898 家（44.91%），平均 2.18 个标签，覆盖 63/65 小类。
- 核心 / 非核心读 `宽口径_核心属性` 标签：10,412 / 4,946，互斥（both = 0）；官方精确对应口径核心 3,578 / 非核心 3,320。按「主∪次」小类集合重算会多出 1,607 家，禁止使用。
- 主营链位（`宽口径_产业链位置`）：上游 8,637 / 中游 1,286 / 下游 706 / 横向支撑 4,729（合计 15,358）；链位涉及（多标签）10,579 / 3,388 / 1,068 / 8,267，不可相加。主营大类：01 8,920 / 02 706 / 03 1,703 / 04 4,029。
- 6 组同名但统一社会信用代码不同的记录按不同主体保留；58 条纳入主体的注册资本无法按明确单位规则解析，归入「缺失/无法解析」。
- 宽口径为描述性归类（含产品归属、登记模板与行业/名称兜底），前端不展示置信度；A 级已核实业务主体仅 18 家，引用时请以官方精确对应（6,898）观察高可信子集。
- 统计口径（国统字〔2017〕213号）划型仍无判定依据（缺同年从业人数、营业收入、资产总额），0 家可判定；注册资本不作替代。页面发布的规模分组是数据提供方 `原始规模` 标签（大型 36 / 中型 818 / 小型 4,431 / 微型 10,049 / 未标注 24，宽口径），不是官方划型。
- 参保人数分组为 2025 社保快照代理：0 人 6,281 / 1—9 人 3,863 / 10—99 人 910 / 100—299 人 135 / 300 人及以上 61 / 数据缺失 4,108（26.7%）；参保年份不一（2025 年 8,745、2024 年 1,516、2023 年 507、2022 年 445、2021 年 32、2026 年 5），不等于从业人员，不用于划型。
- 登记年龄 = 2025 − 注册年份（0—3 年 3,222 / 4—5 年 2,367 / 6—10 年 8,178 / 11 年及以上 1,591），不是低空业务经营年限。当前状态为 2025 快照：存续/在业 11,031 / 注销 3,603 / 吊销 637 / 撤销 79 / 其他或未知 8。
- 退出记录仅含可解析退出日期的 4,018 家（非存续 4,327 家的 92.9%，309 家无日期），注销 3,390 / 吊销 618 / 撤销 10；2021 年峰值 853 家；2017 年及以前仅 58 家、2000—2012 年无有日期的退出记录（名录覆盖与日期记录不全，不得解读为早年很少退出）；退出年份 − 注册年份峰值 2 年（881 家）。不做存活率、平均寿命或生存分析。
- 九市行政边界来自天地图（EPSG:4490），几何面积合计 54,724.6 km²；逐市偏差 −4.5%（珠海）～+0.6%（肇庆），合计 −0.8%，未做几何修正。
- 企业只按登记城市归属到市级质心，不做地址级地理编码；密度与重心是城市尺度指标。

## 构建提示

`pnpm build` 成功并按路由拆分。入口块 `index-B-zFSx68.js` 270.27 kB（gzip 86.67 kB），样式 `index-n0wPLt1D.css` 64.47 kB（gzip 14.14 kB），图表块 `Chart-Jz1kNGR3.js` 355.55 kB / `ChartCard-NWlRY2c5.js` 328.05 kB（gzip 112.19 kB），产业结构页分块 `IndustryPage-Ciae4ntn.js` 103.76 kB（gzip 27.66 kB），演化页 `EvolutionPage-CzfcCGjd.js`，城市详情页 `CityDetailPage-CL7NwM5Y.js`，研究方法页 `MethodologyPage-apEkWifP.js`，企业检索页 `EnterprisesPage-B5Uat55Y.js`。

## 发布状态

- **GitHub**：0.5.0 已发布到 `main` 为 `1c38b98`（作者 `zhenghhhui-cmyk`）；`github.com:443` 仍为代理 502，继续用 GitHub Git Data API 发布（24 个 blob → tree `725d2bab` → commit `1c38b983` → 更新 `main` ref），远端树与本地提交逐一文件一致，远端 commit 对象已回写本地，`main` / `origin/main` 均对齐 `1c38b983`。上一版 `c7077de`（0.4.1）、`6128279`（0.4.0）与发布记录保持在线。
- **Netlify**：更新 `main` 后自动构建并上线。2026-12-28 实测线上 `index.html` 引用 `assets/index-B-zFSx68.js`（270,277 B）+ `assets/index-n0wPLt1D.css`（64,472 B），`/assets/IndustryPage-Ciae4ntn.js`（103,768 B）与 `/assets/ChartCard-NWlRY2c5.js`（328,059 B）与本地构建字节一致；`/`、`/industry`、`/industry?tab=major|core|chain|scale`、`?tab=scale&mode=cum`、`?tab=scale&city=深圳市`、`#lifecycle`、`/data/industry_cube.json` 均返回 HTTP 200。线上立方体 183,174 字节：`layout` 274 测度、`cells` 234 格、`headline.labeledBroadInScope = 15358`、`broadSize` 36/818/4,431/10,049/24、`broadInsured` 6,281/3,863/910/135/61/4,108、`broadAge` 3,222/2,367/8,178/1,591、`broadStatus` 11,031/3,603/637/79/8、`lifecycle.byCaliber.broad.withExitDate = 4018` / `nonActive = 4327` / `withoutExitDate = 309`、2021 年退出 853、时长峰值 2 年 881。无头 Chrome 访问线上 `/industry`（仅总览面板）与 `/industry?tab=scale`（F1 10,049/4,431/818/36/5.6%、F2 11,031/3,603/637/4,018/881/2017）渲染正常、无 JS 报错。此前 `c7077de`（0.4.1）与 `6128279`（0.4.0）的线上核验记录保留在 HANDOFF。
- 上一版记录（0.4.1，`c7077de`）：线上 `index.html` 引用 `assets/index-FNdL7Awb.js` + `assets/index-CUvqmPBA.css`；`/assets/IndustryPage-BGe_ZwVe.js`（72,659 B）与本地构建一致；`/`、`/industry`、`/industry?mode=cum`、`/industry?city=珠海市`、`/data/industry_cube.json` 均 200，立方体 142,099 字节。
- 上一版记录（0.4.0，`6128279`）：推送后自动构建并上线，2026-12-28 实测线上 `index.html` 引用 `assets/index-Bf1Zvs_4.js` + `assets/index-CUvqmPBA.css`；`/assets/IndustryPage-D1xO1Vml.js`（67,678 B）、`/assets/EvolutionPage-B-PDjzKV.js`（9,707 B）与本地构建字节一致；`/`、`/industry`、`/industry?mode=cum&radar=overlay`、`/methodology`、`/cities`、`/evolution`、`/data/industry_cube.json`、`/data/industry_statistics.json` 均返回 HTTP 200；线上 `/data/industry_cube.json` 为 142,099 字节，`calibers` 仅 `broad` / `exact`，`headline` 中 `labeledBroadInScope = 15358`、`labeledExactInScope = 6898`、`broadCore = 10412`、`broadNonCore = 4946`、`broadBoth = 0`。
- 企业名单仍仅在本机开发预览中使用，未进入公开仓库或线上产物。
