# 下一步升级 Prompt（V3：产业结构页板块化 + 「企业规模与生命周期」板块）

> 适用项目：`D:\ChatGPTspace\GBA-Low-Altitude-Observatory`（Vite + React 19 + TS，ECharts 6，Netlify 部署）
> 生成时间：2026-12-28（第三版）。当前线上版本 0.4.1（代码提交 `c7077de`、发布记录 `a813a90`）。
> 本轮两件事：**① 补上四维分类里缺的「企业主体属性维度」——企业规模与生命周期**（数据在 V3 工作簿里早就给了，只是没接入）；**② 产业结构页改为「默认总览下滑页 + 四个独立板块标签（C 四大业态 / D 核心与非核心 / E 产业链 / F 规模与生命周期）」**，五个标签里总览保持连续下滑（A 概览 → B 城市结构 → G 五维评价 → H 分类目录 → I 来源字段 → ! 口径与局限），C/D/E/F 一屏只看一个板块。

---

你是一名全栈数据工程师 + 前端工程师，请在 `D:\ChatGPTspace\GBA-Low-Altitude-Observatory` 做下一轮升级。
动手前先读：`HANDOFF.md`、`docs/METHODOLOGY.md`、`docs/DATA_SCHEMA.md`、`docs/UPGRADE_PROMPT_V2.md`、`docs/CHANGELOG.md`；
数据侧：`scripts/industry_reclass.py`（`load_enterprises`）、`scripts/build_industry_cube.py`、`scripts/validate_industry_cube.py`、`tests/test_industry_cube.py`；
源数据：`D:/huihui/Documents/低空经济产业研究/低空数据库/企业分类成果3/企业分类结果.xlsx` 的 **「企业四维分类宽表」**（15,742 行；`纳入九市主体=是` 15,358 行），口径定义见同目录 `企业分类说明.md`（第 48–49 行）与 `分维度表格/各维度达成率分析.md`；「企业年度属性」sheet（117,442 行，企业 × 观察年面板）**本轮不接入**（不新增信息量）。
页面侧：`src/pages/Industry/IndustryPage.tsx`（约 1,040 行，A–H 全部板块都在这个文件里，第 839 行起是 `.subnav`）、`src/pages/Industry/*.tsx`、`src/styles/global.css`、`src/App.tsx`、`src/pages/Evolution/EvolutionPage.tsx`（链接到 `/industry#major`、`#core`、`#chain`）、`src/pages/Cities/CityDetailPage.tsx`、`src/pages/Methodology/MethodologyPage.tsx`。

【必须守住的既定事实，不得改动】

1. 四维分类 = 业态（C 板块，15,358 家 100%）+ 产业关联/核心属性（D 板块，核心 10,412 / 非核心 4,946，互斥）+ 产业链（E 板块，主营链位 8,637 / 1,286 / 706 / 4,729）+ **企业主体属性（本轮新接入：规模、参保人数代理、登记年龄、当前状态、退出）**。四维之外另有 H·I 的分类目录与来源字段，以及 `!` 口径说明。
2. 既有数字与口径一律不动：宽口径 15,358 家（100% 归类，默认主口径）、官方精确对应 6,898 家；核心 10,412 / 非核心 4,946；链位 8,637 / 1,286 / 706 / 4,729；原始 15,742 = 纳入 15,358 + 结构性排除 384；`sample` / `broad.*` / `exact.*` 既有测度与数值一个都不能变。**不重跑 `build_data.py`**，不改 `overview/annual_statistics/city_statistics/chain_statistics/industry_statistics/data_quality_report/metadata/methodology` 等既有 JSON；数据侧只改 `industry_reclass.py`、`build_industry_cube.py`、`validate_industry_cube.py`、`tests/test_industry_cube.py`，只重生成 `public/data/industry_cube.json`（及其校验报告 `reports/INDUSTRY_CUBE_CHECK.md`）。
3. **新接入数据的口径边界（必须原样写进图注/局限卡，不得夸大）**：
   - **规模分组 = 数据提供方的原始规模标签**（`原始规模` / `宽口径_规模分组`；`原始规模来源及年份` = 「补全名录企业规模列，提供方划型标准与年份未载」）。宽口径全期：大型 36 / 中型 818 / 小型 4,431 / 微型 10,049 / 未标注（`数据缺失`/`-`）24；官方精确对应：32 / 488 / 2,190 / 4,184 / 4。**它不是国统字〔2017〕213号统计口径划型**：`统计口径企业规模` 15,358 家全部为「未知 / 待补同年统计指标」（缺同年从业人员、营业收入、资产总额，可判定 0 家）。文案里不得把规模分组写成「官方划型」「统计口径规模」，也不得用注册资本推定规模化型。
   - **参保人数分组**（人员规模代理；`参保人数分组`）：宽口径 0人 6,281 / 1—9人 3,863 / 10—99人 910 / 100—299人 135 / 300人及以上 61 / 数据缺失 4,108（26.7%）；`参保人数年份` 不一致（2025 年 8,745、2024 年 1,516、2023 年 507、2022 年 445、2021 年 32、2026 年 5），0 人照录；**不等于从业人员**，不用于统计口径划型。
   - **生命周期只用「工商登记年龄」**：`登记年龄_2025 = 2025 − 注册年份`（按 2025-12-31，年份差）；`年龄组_2025`：0—3年 3,222 / 4—5年 2,367 / 6—10年 8,178 / 11年及以上 1,591（宽口径；官方精确对应 1,486 / 1,048 / 3,453 / 911）。`低空业务开始年份` 全为空、`当年低空证据` 仅 19 条，**不得**把登记年龄称作「低空业务年限 / 低空经营年限」。
   - **当前状态是 2025 年快照**（`状态归组`，企查查快照）：存续 10,392 + 在业 639 = **存续/在业 11,031（71.8%）**、注销 3,603、吊销 637、撤销 79、其他或未知 7、迁出 1（后两类合并计 8）；`当前状态初筛=是` 即 11,031。它不是一个逐年状态序列。
   - **退出事件**：能从 `退出状态日期` 解析出日期的 4,018 家（注销 3,390 / 吊销 618 / 撤销 10），与非存续 4,327 家相差 309 家（迁出/其他/无日期）；退出年份 2013—2025（2021 年峰值 853；2017 年及以前合计仅 58 家：2013 1、2015 4、2016 6、2017 47），早期退出大概率漏记（存续者偏差），**不得**解读为「早年很少退出」。退出时存续时长 = 退出年份 − 注册年份（整年差 0—21，峰值 2 年 881 家，合计 4,018）。**不做存活率/生存分析**，不得写「存活率」「生存率」「平均寿命」「死亡率」；只描述名录内退出样本。
   - 官方精确对应口径（6,898 家）另算：规模 32 / 488 / 2,190 / 4,184 / 4；参保 0人 2,728 / 1—9人 1,710 / 10—99人 562 / 100—299人 112 / 300+ 51 / 缺失 1,735；年龄 1,486 / 1,048 / 3,453 / 911；状态 active 5,231 / 注销 1,443 / 吊销 204 / 撤销 17 / 其他 3；有日期退出 1,510。
4. 禁用词（全站）：原有「严格」「宽松」「未分类」「未获识别」「核心与非核心存在重叠」「二次分类成果」「二次分类」继续零命中；新增禁用（`src/` 文案中）：`存活率|生存率|平均寿命|死亡率|低空业务年限|低空经营年限|官方划型`。
5. 仍只发布聚合数据（`aggregateOnly`），不公开企业级明细；本轮不做推断统计（不做生存曲线、回归、显著性检验）。

────────────────────────
一、数据层：把主体属性维度接进立方体（先做，页面才有数）
────────────────────────

1. **`scripts/industry_reclass.py` · `load_enterprises`**
   - `needed` 增加 `原始规模`（或 `宽口径_规模分组`）、`参保人数分组`、`年龄组_2025`、`状态归组`、`退出状态日期`、`注册年份`（已有）；缺任何一列直接 `ReclassError`（**不要静默当作 0/未知**）。
   - `EnterpriseRecord` 增加规范化字段：`size_group`（大型→`large`、中型→`medium`、小型→`small`、微型→`micro`、`-`/`数据缺失`/空→`unknown`）、`insured_group`（0人→`zero`、1—9人→`1_9`、10—99人→`10_99`、100—299人→`100_299`、300人及以上→`300plus`、缺失→`missing`）、`age_group`（0—3年→`0_3`、4—5年→`4_5`、6—10年→`6_10`、11年及以上→`11plus`）、`status_group`（存续/在业→`active`、注销→`dereg`、吊销→`revoked`、撤销→`cancelled`、其他或未知/迁出→`other`）、`exit_year`（解析 `退出状态日期` 的 `YYYY-MM-DD` 取年份，仅注销/吊销/撤销有值；其余 `None`）。
   - 在 `load_enterprises` 内做防御：任何一条记录的 5 个分组字段出现未知取值即 `ReclassError`；`sum(size) == sum(insured) == sum(age) == sum(status) == 纳入九市主体数` 自检。

2. **`scripts/build_industry_cube.py`**
   - `measure_layout()`：`broad` 与 `exact` 两组各新增 4 组 **20** 个测度（布局 234 → **274**）：
     - `{c}.size.{large,medium,small,micro,unknown}`
     - `{c}.insured.{zero,1_9,10_99,100_299,300plus,missing}`
     - `{c}.age.{0_3,4_5,6_10,11plus}`
     - `{c}.status.{active,dereg,revoked,cancelled,other}`
     每组在任一「市 × 年」单元格内合计 = `{c}.labeled`；`exact` 口径与既有测度同规则（仅 6,898 家）。`_add_for_caliber` 增加参数传入这些字段。
   - 新增顶层块 `lifecycle`（**不塞进 cells**，避免注册年 × 退出年的二维分布撑大 payload）：
     ```json
     "lifecycle": {
       "baseDate": "2025-12-31",
       "exitTypes": ["注销", "吊销", "撤销"],
       "byCaliber": {
         "broad": {
           "withExitDate": 4018, "nonActive": 4327, "withoutExitDate": 309,
           "exitsByYear": { "2013": {"注销": 1, "吊销": 0, "撤销": 0}, "...": {}, "2025": {} },
           "exitsByCity": { "广州市": { "2013": {"注销": 0, "吊销": 0, "撤销": 0}, "...": {} }, "...": {} },
           "durationByYear": [ {"years": 0, "count": 141}, "...", {"years": 21, "count": 1} ],
           "durationByCity": { "广州市": [ {"years": 0, "count": 0}, "..." ], "...": {} }
         },
         "exact": { "…同结构…": null }
       },
       "note": "退出记录仅含可从登记状态解析出日期的退出企业；早期退出存在名录覆盖不足，不作为存活分析。"
     }
     ```
     - `exitsByYear`：按退出年份 × 退出类型（`状态归组` 的 注销/吊销/撤销）计家数；只含有 `exit_year` 的记录。
     - `exitsByCity`：9 市 × 退出年份 × 退出类型；每市合计之和 = `withExitDate`。
     - `durationByYear` / `durationByCity`：退出时存续时长（年）的直方图（0—21 年，22 项，按退出类型合并计数）；`durationByYear` 合计 = `withExitDate`。
     - `nonActive` = 9 市 `状态归组` 非「存续/在业」家数（4,327）；`withoutExitDate = nonActive − withExitDate`（309）。
   - `headline` 追加：`broadSize / exactSize`、`broadInsured / exactInsured`、`broadAge / exactAge`、`broadStatus / exactStatus`（以中文标签为键的 map，风格同 `broadMainChain`，如 `{"大型":36,"中型":818,"小型":4431,"微型":10049,"未标注":24}`），以及 `lifecycleSummary`（`withExitDate / nonActive / withoutExitDate` 两个口径）。全部由 cells / lifecycle 汇总后写入并交叉核对。
   - `reports/INDUSTRY_CUBE_CHECK.md` 增补两节：「主体属性（规模 / 参保 / 年龄 / 状态）」「退出记录（lifecycle）」，列对账表。

3. **`scripts/validate_industry_cube.py`（现 70 项）+ `tests/test_industry_cube.py`（现 30 项）**
   - 新增测度齐全且唯一，`len(layout) == 274`；每行测度数 = 布局长度。
   - 闭合（每个口径 × 每组，9 市 × 26 年全量合计）：`size = insured = age = status = {c}.labeled`（15,358 / 6,898）。
   - 硬对账（独立按宽表复算或写死期望值）：上表全部数字（broad/exact 的规模、参保、年龄、状态五组）；`lifecycle`：`withExitDate` 4,018 / 1,510、`nonActive` 4,327 / 1,667、`withoutExitDate` 309 / 157、2021 年退出 853（broad）、`durationByYear` 合计 = `withExitDate` 且峰值 2 年 881（broad）、各市 `exitsByCity` 合计 = `withExitDate`。
   - 原有 70 项与 30 项测试全部保留通过；新增断言写在同文件里（不要删旧断言）。

4. 重建：`/c/Users/huihui/.workbuddy/binaries/python/envs/lowalt/Scripts/python scripts/build_industry_cube.py` → 只更新 `public/data/industry_cube.json` 与 `reports/INDUSTRY_CUBE_CHECK.md`；随后 `validate_industry_cube.py`、`validate_data.py`、`validate_innovation_data.py`、`unittest` 全过；`git diff --stat public/data` 只应出现 `industry_cube.json`。

────────────────────────
二、页面组织：默认「总览」下滑页 + 4 个独立板块标签（C / D / E / F）
────────────────────────

切片栏与 Notice 之下是一条 **5 项板块标签栏**（已与用户确认，默认项为「总览」）：

| 顺序 | `tab` key | 标签（徽标） | 呈现方式 | 内容（全部原样保留 + 新增） |
|---|---|---|---|---|
| 1 | `overview`（默认，不写 URL） | 总览 | **同一个下滑页** | 依次：A `#overview` 概览（5 张 KPI + 「已分类企业与核心占比」年度并排图）→ B `#city` 城市结构（`CityStructure` + `CityProfile`）→ G `#radar` 五维评价（`CityRadar` 单市/九市叠加 + 九市小雷达 + 排名表）→ H `#taxonomy` 分类目录（按大类筛选 + 搜索 + 65 行小类表）→ I `#source` 来源字段（国民经济分布 + 年度构成并排图）→ `!` 口径与局限（补 `id="notes"`，局限卡 + `countingNote`） |
| 2 | `major` | 四大业态（C） | 独立板块 | C `#major`：4 张业态目录卡 + 树状图 + 小类 Top10 + 「四大业态年度构成」并排图 |
| 3 | `core` | 核心与非核心（D） | 独立板块 | D `#core`：三张卡 + 构成条 + `CityCoreSplit`（100% 堆叠图 + 数值表）+ 「各市核心占比年度对比」+ 「核心与非核心企业年度结构」 |
| 4 | `chain` | 产业链（E） | 独立板块 | E `#chain`：4 张链位目录卡 + 「产业链环节年度走势」+ 九市主营链位分布 |
| 5 | `scale` | 规模与生命周期（F） | 独立板块 | **本轮新增，见第三节**（`#scale` + `#lifecycle` 两个小节） |

- **默认 `/industry` 打开「总览」**：A→B→G→H→I→! 在同一页连续下滑；C/D/E/F 各自一个标签，点开只看该板块。
- **字母与 id 不变**：A/B/G/H/I/! 在总览页内，C/D/E/F 做标签徽标；元素 id 与 hash（`#overview`、`#city`、`#major`、`#core`、`#chain`、`#scale`、`#lifecycle`、`#radar`、`#taxonomy`、`#source`、`#notes`）一律不改，既有深链全部照常。
- 总览页内部保留一个 `.subnav` 锚点导览（**只在总览板块显示**）：`A 概览 / B 城市结构 / G 五维评价 / H 分类目录 / I 来源字段 / ! 口径与局限`，href 指向对应 id；位于 A 段之前、标签栏之下。
- **条件渲染**：`overview` 时挂载 A/B/G/H/I/! 六个 `analysisSection`；`major`/`core`/`chain`/`scale` 时只挂载对应的板块面板（`{activeTab === 'core' && (…)}`），不要用 CSS 隐藏。未显示板块的 ECharts 容器不得初始化（0 宽会画歪/空白），切回时重新挂载。
- 非总览板块面板顶部保留原 `.sectionTitle`（字母徽标 + `h2` + 一句话说明 + 右侧关键数字）；面板包在 `role="tabpanel"` 容器里。
- C/D/E/F 板块内部各 `.analysisSection` 的 id（`major`、`core`、`chain`、`scale`、`lifecycle`）保留，供板块内锚点与深链滚动使用。

**标签栏交互与 URL**

1. 位置：`PageTitle` → `IndustrySliceBar` → 「统计口径」`Notice` → **板块标签栏** → 当前板块 → 底部翻页条。切片栏、Notice、标签栏常驻；切换板块**不重置** `caliber / city / from / to / mode / radar`；改切片后所有板块用同一状态；`mode`（并排/新增/累计）、截面徽标、九市叠加等既有行为不变。
2. ARIA：`role="tablist" aria-label="产业结构板块"`；标签 `<button role="tab" id="tab-<key>" aria-controls="panel-<key>" aria-selected tabIndex={选中?0:-1}>`；面板 `role="tabpanel" id="panel-<key>" aria-labelledby="tab-<key>" tabIndex={0}`；键盘 `← → Home End` 切换并写 URL；焦点环可见；标签 = 字母徽标 + 短名 + `title` 一句话提示（总览可只有短名 + 提示「概览 · 城市结构 · 五维评价 · 目录与来源 · 口径与局限」）。
3. URL：非总览板块写 `?tab=major|core|chain|scale`；总览不写 `tab`。**解析优先级：hash > `tab` > 默认 `overview`**：
   - hash ∈ {`#major`,`#core`,`#chain`,`#scale`,`#lifecycle`} → 打开对应板块（`#lifecycle` 打开 `scale` 并滚到 F2 小节）；
   - hash ∈ {`#overview`,`#city`,`#radar`,`#taxonomy`,`#source`,`#notes`} → 停在总览页并滚到该锚点；
   - 无 hash 时用 `tab`；未知 `tab` 按总览处理；
   - `?radar=overlay` 且无 `tab`、无 hash 时：停留总览页并滚到 `#radar`（不改写 hash，保留 `radar=overlay`）；若同时带 `tab=…` 以 `tab` 为准。
4. 点标签：**push** 到新板块（`overview` 从 search 中删 `tab`），并**清除 hash**（如从 `/industry#core` 进入后点产业链，地址应为 `?tab=chain`，不能残留 `#core`；`setSearchParams` 清不掉 hash 时用 `navigate({ pathname, search, hash: '' })`）。切片类 `change()` 保持 replace 并保留 `tab`；`reset()` 只清 `caliber, city, from, to, mode, radar`，**保留 `tab`**。刷新、前进/后退、复制链接都回到正确板块与切片。
5. 切换标签后的落点：若页面已滚过标签栏（标签栏吸顶中），切后把窗口滚到新板块顶部（标签栏下第一屏就是该板块标题）；若仍在页面顶部区域（未滚过标签栏），保持滚动位置不动。总览 → 某板块时总在新板块顶部开始；pager 同规则。
6. 深链滚动：改造现有「等 cube 加载后 `scrollIntoView`」的 `useEffect`（`IndustryPage.tsx` 约第 115 行）：等 `activeTab` 与 cube 都就绪、目标元素已挂载后再滚（总览页锚点建议 `requestAnimationFrame` 两帧或 `setTimeout(…, 0)` 后再 `scrollIntoView()`，保证图表容器已撑开）；`analysisSection` 的 `scroll-margin-top` 适配吸顶栏（≥1024px 约 150px，<1024px 约 16px）。
7. 标签栏吸顶：≥1024px `position: sticky; top: 74px; z-index: 20`（`.topbar` 74px / z-index 30），不透明背景 + 底边线；<1024px 不吸顶。总览页内 `.subnav` 不需要吸顶。
8. 移动端 ≤640px：标签栏单行横向滚动（`overflow-x: auto; white-space: nowrap;`，隐藏滚动条），激活项变化时 `scrollIntoView({ inline: 'nearest', block: 'nearest' })`；不换行、不挤压、页面 `scrollWidth ≤ 390`。总览页 `.subnav` 允许换行。
9. 状态保留：切走再回，H 段目录筛选（`majorCode`）与搜索词（`search`）保留——把这两个 state 留在 `IndustryPage`（或提升）而不是丢在被卸载的子树里；F1-A 的「规模分组 / 参保人数分组」视图切换保留（可放页面级 state 或 sessionStorage）；URL 切片状态天然保留。
10. 底部翻页条（pager）：顺序 总览 → 四大业态 → 核心与非核心 → 产业链 → 规模与生命周期；文案「← 上一板块：X」「下一板块：Y →」；首尾只显示存在的一侧；宽屏标签栏右侧显示 `4 / 5` 计数（<1200px 隐藏）。
11. 样式：沿用 `.sliceMode` 的分段语言（浅灰底、激活白底 + `#1d4f74`、9px 字号）；字母徽标用 `.sectionIndex` 风格缩小；总览标签可略宽以容纳两字。

────────────────────────
三、新板块 F「企业规模与生命周期」
────────────────────────

结构：`scale` 面板内放两个 `.analysisSection`：`id="scale"`（F1 企业规模）与 `id="lifecycle"`（F2 企业生命周期），各有自己的 `.sectionTitle`；面板顶部主标题「规模与生命周期」，说明「企业主体属性维度：规模分组（提供方标签）、参保人数代理、登记年龄与当前登记状态；均为 2025 年快照口径，不是低空业务年限」。所有图跟随 **城市 × 年份区间 × 口径** 切片（除 F2-C/F2-D 明确只跟城市与口径），图注用 `withScope(...)` 开头；配色沿用站点色板，新色板在文件顶部集中定义。

**F1 企业规模（`id="scale"`）**
- 提示条（`inlineDataNote` 或 `.coreSplitNote` 同款）：规模分组取自数据提供方「企业规模」列（划型标准与年份未载；15,334 家有标签、24 家未标注）；**不是**国家统计局统计口径划型——统计口径划型需同年从业人员、营业收入、资产总额，当前 0 家可判定；注册资本不用于规模划型。
- 摘要数字（随切片重算）：大型 / 中型 / 小型 / 微型 / 未标注 的家数与占已分类比，另给「大中型（中型+大型）占比」。
- **F1-A「九市企业规模构成」**（截面，当前切片；`截面（当前切片）` 徽标）：横向 100% 堆叠条形图，9 市各一条，按已分类企业数降序；段 = 大型 / 中型 / 小型 / 微型 / 未标注，蓝色系由深到浅（建议 `#123B5C`、`#2F80ED`、`#7FB0E8`、`#C6DCF5`，未标注 `#C9D1DA`）；段内标「X 家 · Y%」，占比阈值沿用 `CityCoreSplit`（段宽 <12% / <14% 不显示，tooltip 与表给全）；tooltip 给 城市 / 已分类 N 家 / 各规模家数+占比 / 大中型占比；x 轴 `占该市已分类企业（%）` 0–100，y 轴 `城市`（`nameLocation:'start', nameGap:14`）；图例齐全可点击；图下小表（城市 / 已分类 / 大型 / 中型 / 小型 / 微型 / 未标注 / 大中型占比），行点击切城市。
  - **卡内视图切换**（segmented：「规模分组（原始规模）」默认 / 「参保人数分组」）：切到参保人数后同一图 + 小表改为 6 段：0人 / 1—9人 / 10—99人 / 100—299人 / 300人及以上 / 数据缺失（缺失用中性灰 `#C9D1DA`；0 人视为最低档，人数越多颜色越深）；小表列改为各段家数与占比；切换状态不写 URL（页面级或 sessionStorage，切走再回保留）。参保视图的 note 必须写：提供方社保参保快照，`参保人数年份` 不一致（2025 年 8,745 家、2024 年 1,516、2023 年 507、2022 年 445、2021 年 32、2026 年 5），缺失 4,108 家（26.7%），0 人照录；仅作人员规模代理，不等于从业人员，不用于统计口径划型。
- **F1-B「规模分组年度构成」**（`AnnualPair`，跟随 `mode`）：堆叠柱 5 段（大型/中型/小型/微型/未标注，同色板，stack 必须闭合 = 已分类），左「逐年新增」/ 右「累计总量」（单图模式占满）；`legend` 顶部居中横排；tooltip 同时给「当年新增 X 家 ｜ 截至该年累计 Y 家」及各段；y 轴 `企业数（家，当年新增）/（家，累计）`；note 写清规模为提供方标签、按注册年份、早年样本少（2000—2010 年每年 ≤105 家）、累计为注册队列累计。
- 不做规模 × 核心/链位交叉表、不做推断统计（控制板块长度）。

**F2 企业生命周期（`id="lifecycle"`）**
- 摘要数字（随切片重算；快照口径）：存续/在业 11,031（71.8%）、注销 3,603、吊销 637、撤销及其他 87；年龄组 0—3年 3,222 / 4—5年 2,367 / 6—10年 8,178 / 11年及以上 1,591。
- **F2-A「九市企业登记年龄结构」**（截面，当前切片；基准 2025-12-31；徽标）：横向 100% 堆叠，9 市 × 4 段（0—3年 / 4—5年 / 6—10年 / 11年及以上；同色系青绿由浅到深，建议 `#D7EEEA`、`#8FD3CB`、`#2FA79B`、`#0B6E66`），按已分类企业数降序；段内标注、tooltip、轴标题同 F1-A；note：「登记年龄 = 2025 − 注册年份（2025-12-31 基准，年份差；与注册年份一一对应）；**不是低空业务经营年限**（低空业务开始年份未知）；含全部已分类样本（含已注销/吊销）。」
- **F2-B「各注册年份队列的当前状态构成」**（截面，徽标；**不随 `mode` 切换**）：竖向 100% 堆叠柱，x = 切片 `from..to` 的每个注册年份；段 = 存续/在业（`#0B9F92`）/ 注销（`#8794A8`）/ 吊销（`#E7973D`）/ 撤销及其他（`#C9D1DA`）；y 轴 `占该年注册已分类（%）` 0–100；x 轴 `注册年份`；tooltip：当年注册 N 家 / 各行家数与占比；数据 = `{caliber}.status.*` 按注册年份汇总（当前城市）。note：「按截至 2025-12-31 的当前登记状态回看各注册队列结局；不是逐年状态变化，也不是生存分析；早年队列样本少（2000 年 21 家）；早期退出主体可能未被名录覆盖（存续者偏差），退出比例可能被低估。」
- **F2-C 与 F2-D（同一行两列，窄屏单列；只跟城市与口径，不随年份区间与 `mode`，note 说明「横轴是退出年份/退出时存续时长，不是注册年份，故不受注册年份切片影响」）**：
  - **F2-C「退出年份分布」**：堆叠柱，x = 退出年份 2013—2025，3 段 = 注销 / 吊销 / 撤销（`#8794A8`、`#E7973D`、`#C9D1DA`）；y 轴 `退出企业家数（家）`；tooltip 给该年合计与各类型家数；note：「仅含可解析退出日期的 4,018 家（注销 3,390 / 吊销 618 / 撤销 10），占非存续 4,327 家的 92.9%，另 309 家无日期；2017 年及以前合计仅 58 家，为名录覆盖与日期记录不全，不得解读为早年很少退出。」
  - **F2-D「退出时存续时长分布」**：柱状，x = 存续时长（年，`退出年份 − 注册年份`，0—21），y = `退出企业家数（家）`；在 2 年柱上标注「峰值 881 家」或 tooltip 标出；note：「仅上述 4,018 家；年份差非精确到日；只描述名录内退出样本，不代表全行业企业寿命。」
  - 数据取 `lifecycle.byCaliber[caliber].exitsByYear / exitsByCity`（九市时用 `exitsByYear`，单市时用 `exitsByCity[city]`）与 `durationByYear / durationByCity`。

────────────────────────
四、配套修改
────────────────────────

1. `PageTitle` 的 `description` 精简到 2 句以内：只统计已分类企业；默认宽口径、可切官方精确对应；年度图左「逐年新增」右「累计总量」；总览页含概览、城市结构、五维评价与目录来源，四大业态 / 核心与非核心 / 产业链 / 规模与生命周期见上方板块标签；截面图有标记；五维评价支持九市叠加。
2. 「统计口径」`Notice` 保留全文但**默认折叠为一行摘要**（`<details>` 或按钮 + `aria-expanded`）：摘要行「统计口径 · 宽口径 15,358 家（默认）/ 官方精确对应 6,898 家 · 当前切片 15,358 家已分类 · 累计为注册队列累计（非历史存量）」；末尾给「查看口径与局限 →」链接，指向 `#notes`（总览页锚点；当前在别的板块时点击应切回总览并滚到 `#notes`）；展开状态不写 URL。
3. `src/pages/Cities/CityDetailPage.tsx`：把 `<DataPending title="官方大中小微企业划型" …>` 改为入口卡（`Link` 到 `/industry?tab=scale&city=<该市>`），标题「企业规模与生命周期」，文案「已接入提供方原始规模标签、参保人数分组、登记年龄与当前状态；统计口径划型（国统字〔2017〕213号）仍因缺同年从业人员、营业收入、资产总额而不可判定（0 家），不用注册资本替代。」
4. `src/pages/Methodology/MethodologyPage.tsx` 的 `limitations`：改写「企业规模」条目（提供方原始规模标签非统计口径划型；参保人数为代理、年份不一、缺失 26.7%；统计口径划型 0 家）；新增「企业生命周期」条目（登记年龄=2025−注册年份、不是低空业务年限；当前状态为 2025 快照；退出日期 4,018/4,327、早期漏记、存续者偏差；不做存活分析）。
5. 总览页 `!` 局限卡：把现有「规模划型与历史存量待补」卡改写为准确的「企业规模（提供方标签）」与「企业生命周期（登记年龄与当前状态快照）」两张卡（年度图/雷达两张卡不动）；(`EnterprisePage` 的「官方企业规模」筛选保留禁用并写「统计口径未划型（缺同年指标）」，不新增企业级披露。)
6. 文档同步：`README.md`（总览下滑页 + C/D/E/F 四个板块标签 + `?tab` + 新维度）、`docs/DATA_SCHEMA.md`（cube 新测度 4 组 20 个/口径、`lifecycle` 块结构、URL 参数 `tab` 与 hash 映射）、`docs/METHODOLOGY.md`（规模与生命周期口径、快照与存续者偏差、登记年龄定义；板块只是导航）、`docs/CHANGELOG.md`（新增 `## 0.5.0 — 2026-12-28`）、`docs/DATA_SOURCE_AUDIT.md`（补主体属性字段来源与限制）、`HANDOFF.md`、`reports/TEST_REPORT.md`。

────────────────────────
五、代码组织（建议）
────────────────────────

- 新建 `src/pages/Industry/sectionTabs.ts`：配置 `SECTION_TABS`（key / 徽标 / 标签 / hint / 是否总览）顺序 `overview, major, core, chain, scale`；`parseTab(searchParams, hash)`；`HASH_TO_TAB`；`OVERVIEW_ANCHORS`（`#overview/#city/#radar/#taxonomy/#source/#notes`）。
- 新建 `src/pages/Industry/IndustryTabs.tsx`：`SectionTabs`（标签栏 + 键盘 + 移动端滚动 + sticky + 计数）与 `SectionPager`（上一板块 / 下一板块）。
- 新建 `src/pages/Industry/EnterpriseScale.tsx`（F1：摘要、F1-A 视图切换图 + 小表、F1-B 复用 `AnnualPair`）与 `src/pages/Industry/EnterpriseLifecycle.tsx`（F2 三组图 + 摘要）；可在文件内私有定义 F 段色板常量。
- `IndustryPage.tsx`：新增 `useLocation` / `activeTab` / `onTabChange`；`overview` 面板渲染原 A/B/G/H/I/! 六段（A 段前加总览 `.subnav`），`major/core/chain/scale` 各用 `activeTab === '<key>' && …` 包裹在原位置；保留所有既有计算与 option 函数；新增 F 段的两个 option 函数（`sizeStructureOption` / `sizeAnnualOption(view)`、`ageStructureOption` / `statusCohortOption` / `exitYearOption` / `exitDurationOption`）或放在子组件内；`majorCode`/`search` 与 F1-A 视图切换 state 留在 `IndustryPage`。`Totals` 类型 `Record<string, number>`，新测度无需改类型；`industryCube.ts` 若加辅助（如 `Lifecycle` 类型）保持纯函数。
- `global.css`：新增 `.sectionTabs / .sectionTab / .sectionTab.active / .sectionTabIndex / .sectionTabsCount / .sectionPager / .scaleSummary / .scaleTable / .scaleSwitch` 等；`.subnav` 保留（总览页与其它页共用）；补 900/640px 媒体查询。不要删除原 `.analysisSection` 样式。

────────────────────────
验收标准
────────────────────────

1. 数据与校验：`python scripts/build_industry_cube.py` 退出码 0（输出 `234 cells × 274 measures`）；`validate_industry_cube.py` 全过（≥ 原 70 项 + 新增）；`validate_data.py`、`validate_innovation_data.py` PASSED；`unittest discover -s tests -t .` 全过（含新增断言）；`npx tsc -b` 无报错；`pnpm build` 成功。`git status` 中 `public/data/` 只有 `industry_cube.json` 改动，其余 JSON 与 `scripts/build_data.py` 未动。
2. 数字对账（可写独立 python 脚本或页面实测）：`broad`：size 36/818/4,431/10,049/24；insured 6,281/3,863/910/135/61/4,108；age 3,222/2,367/8,178/1,591；status 11,031/3,603/637/79/8；lifecycle withExitDate 4,018、nonActive 4,327、without 309、2021=853、duration 峰值 2 年 881。`exact`：size 32/488/2,190/4,184/4；insured 2,728/1,710/562/112/51/1,735；age 1,486/1,048/3,453/911；status 5,231/1,443/204/17/3；withExitDate 1,510。每口径每组测度 9×26 合计 = labeled（15,358 / 6,898）。
3. 浏览器实测（`pnpm preview` + headless Chrome / DOM 检查）：
   - 默认 `/industry`：显示「总览」下滑页，A 概览 → B 城市结构 → G 五维评价 → H 分类目录 → I 来源字段 → ! 口径与局限 连续存在（含 `.subnav` 六个锚点），C/D/E/F 内容不在 DOM 中。
   - 5 个标签逐个点开，仅当前板块挂载：`major` 与 0.4.1 的 C 段一致；`core` 为 3 卡 + 构成条 + 1 图 + 1 表 + 2 组并排图；`chain` 为 4 卡 + 2 图；`scale` 显示 F1 两图（含切换）+ F2 四组图。
   - 直达链接：`/industry?tab=major`、`/industry?tab=core`、`/industry?tab=chain`、`/industry?tab=scale`、`/industry?tab=scale&city=深圳市`（F1-A 表内深圳 微型 3,952 / 小型 1,769 / 中型 395 / 大型 18 / 未标注 1，合计 6,135）、`/industry?tab=scale&caliber=exact`（大型 32…）、`/industry#lifecycle`（进 `scale` 并滚到生命周期小节）、`/industry#major`（`major`）、`/industry#core`（`core`）、`/industry#chain`（`chain`）、`/industry#radar`（总览并滚到雷达）、`/industry#taxonomy`、`/industry?tab=foo`（总览）。
   - hash 与 `tab` 组合/优先级：`/industry?tab=chain#core` → `core`（hash 优先）；`/industry?city=珠海市` → 总览且切片生效；`/industry?radar=overlay` → 总览并滚到 `#radar`、雷达叠加选中；`/industry?tab=core&radar=overlay` → `core`（不动雷达）。
   - 从 `/industry#core` 点「产业链」后 URL 为 `?tab=chain` 无 `#core` 残留；后退回 `core`；点「总览」后 URL 无 `tab` 无 hash；刷新停同一板块；`reset()` 只重置切片且仍停在当前板块；切换板块后 `caliber/city/from/to/mode/radar` 不变。
   - F 段复核：F1-A 默认「规模分组」5 段合计 100%，切「参保人数分组」为 6 段（宽口径全期 6,281/3,863/910/135/61/4,108 合计 15,358），切走再回选项保留；F1-B 跟随 `mode` 三态、stack 合计 = 已分类；F2-B 仅随注册年份区间与城市变化，不随 `mode`；F2-C/F2-D 切年份区间不变、切城市变化；F2-B 早年队列标签不拥挤。
   - 切 tab 后图表宽度正常（`core → chain → scale → core` 连续 3 轮，无 0 宽/空白/溢出/控制台报错）；总览页滚到中部后切到 `chain` 落在新板块顶部且不被 sticky 标签栏遮挡；总览页内点击 `.subnav` 锚点滚动正确；`← → Home End` 可切换并写 URL。
   - 1440px 与 390px 截图：5 个标签（390px 单行横滑、激活可见、页面 `scrollWidth ≤ 390`）、Notice 折叠、pager、总览页 subnav、F1 表（390px 可横滑或堆叠）、F2 并排图单列正常。
4. 文案扫描：`grep -rnE "严格|宽松|未分类|未获识别|核心与非核心存在重叠|二次分类成果|二次分类" src public/data/*.json` 无命中；`grep -rnE "存活率|生存率|平均寿命|死亡率|低空业务年限|低空经营年限|官方划型" src` 无命中。页面文案里「原始规模」「提供方标签」「统计口径划型 0 家」表述一致。
5. 提交与发布：`git add -A`、commit（作者 `zhenghhhui-cmyk <367409527+zhenghhhui-cmyk@users.noreply.github.com>`）、`git push origin main`；若 `github.com:443` 仍被会话代理拦截（502），沿用 GitHub Git Data API 发布（blob → tree → commit → 更新 `refs/heads/main`），再把远端提交对象写回本地使 `main` 与 `origin/main` 对齐。等 Netlify 自动部署后核验线上：`/`、`/industry`、`/industry?tab=major`、`/industry?tab=core`、`/industry?tab=chain`、`/industry?tab=scale`、`/industry?tab=scale&mode=cum`、`/industry#lifecycle` 均 200 且线上入口 / `IndustryPage` 分块文件名与本地 `pnpm build` 一致；线上 `/data/industry_cube.json` 为 274 个测度、`headline.labeledBroadInScope=15358`、`headline.broadSize["微型"]=10049`、`lifecycle.byCaliber.broad.withExitDate=4018`；发布状态写入 HANDOFF/TEST_REPORT 并补一条发布记录提交。

【环境】bash 先执行
`export PATH="/c/Users/huihui/.workbuddy/binaries/PortableGit/versions/1.2.0/usr/bin:/c/Users/huihui/.workbuddy/binaries/PortableGit/versions/1.2.0/bin:$PATH"`；
Python 用 `/c/Users/huihui/.workbuddy/binaries/python/envs/lowalt/Scripts/python`；截图用
`"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --hide-scrollbars --window-size=1440,9000 --virtual-time-budget=10000 --screenshot=<png> "<url>"`，输出放 `D:\WorkBuddyspace\2026-12-28-11-58-53\`，完成后清理临时 png。

────────────────────────
已确认 / 待确认
────────────────────────

已确认（2026-12-28 与用户对齐，不用再问）：

1. **F = 规模与生命周期**（新板块），五维评价仍是 G；共 **5 个标签**：总览（默认滑块页，A·B·G·H·I·!）/ 四大业态 C / 核心与非核心 D / 产业链 E / 规模与生命周期 F。id 与 hash 全部不变。
2. 总览页保留 `.subnav` 锚点导览（A/B/G/H/I/!），其余四个标签不显示 subnav。

默认取值（不同意请直接说）：

1. 默认标签的文字用「总览」，不带字母徽标；其余四个带 C/D/E/F 徽标。
2. 「统计口径」Notice 默认折叠为一行摘要 + 可展开（保留全部数字与说明）。
3. 规模板块主图默认为「规模分组（提供方原始规模标签）」，可切「参保人数分组」；不搬注册资本，不做统计口径划型的伪恢复；目录搜索词/筛选与 F1-A 视图切换在页面级保留（不写 URL）。
