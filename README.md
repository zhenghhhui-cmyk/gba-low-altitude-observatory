# PRD珠三角 · 低空经济产业观测平台

**PRD珠三角**（粤港澳大湾区低空经济产业观测平台）：面向学术研究的珠三角九市低空经济企业数据分析网站。当前分析样本来自用户确认的《广东珠三角九市-低空经济企业数据库1966-2025年》，研究期为 2000—2025 年。

## 当前数据结论

- 主数据表有 15,807 条企业记录、21 个字段；2000—2025 年研究期原始主体 15,742 家，其中纳入九市主体 **15,358 家**（100% 归类），结构性排除 **384 家**（分支机构 339、反低空/玩具模型 38、非九市 7），不进入任何统计分母。
- 九市统计合计与 26 个注册年份合计均为 15,358，数据校验已通过；`overview.excludedInScope` 单列 384 家及拆分。
- 国家发改委低空经济统计分类（4 大类、23 中类、65 小类）、36 个核心小类与 V3 链位映射（上游 24 / 中游 12 / 下游 12 / 横向支撑 17 个小类，`scripts/chain_by_code_v3.json`）已接入企业记录。企业标签统一来自《企业分类成果3》（`企业分类成果3/企业分类结果.xlsx`），发布两套口径：**宽口径**对 15,358 家九市主体 100% 归类（15,358 家，命中 63/65 小类，平均每家 1.80 个标签）；**官方精确对应**是宽口径中「官方精确对应=是」的 6,898 家（44.91%，平均 2.18 个标签）高可信子集。核心 / 非核心直接使用「宽口径_核心属性」标签：核心 10,412 / 非核心 4,946，互斥（both ≡ 0）；链位主营分布：上游 8,637 / 中游 1,286 / 下游 706 / 横向支撑 4,729。前端不展示置信度，严格口径不再保留。
- 统计口径（国统字〔2017〕213号）的大中小微企业划型仍无法判定（源数据缺同年从业人数、营业收入、资产总额，0 家可判定），注册资本只用于资本结构分析。产业结构页「规模与生命周期」板块发布的是**数据提供方原始规模标签**（大型 36 / 中型 818 / 小型 4,431 / 微型 10,049 / 未标注 24，宽口径）与**参保人数分组**（人员规模代理，0 人 6,281 / 1—9 人 3,863 / 10—99 人 910 / 100—299 人 135 / 300 人及以上 61 / 缺失 4,108，不同年份、缺失 26.7%），二者都不是官方划型。
- 2025 年快照主体属性：登记年龄（2025 − 注册年份）0—3 年 3,222 / 4—5 年 2,367 / 6—10 年 8,178 / 11 年及以上 1,591，是注册年份差而非低空业务经营年限；当前状态 存续/在业 11,031 / 注销 3,603 / 吊销 637 / 撤销 79 / 其他或未知 8。非存续 4,327 家中 4,018 家（92.9%）可解析退出日期（309 家无日期，2017 年及以前仅 58 家）：退出年份峰值 2021 年 853 家，退出年份 − 注册年份峰值 2 年 881 家。退出记录覆盖不全，不做存活率、平均寿命或生存分析。
- 九市行政边界已接入：底图为天地图·国家地理信息公共服务平台导出的九市矢量（EPSG:4490），几何面积合计 54,724.6 km²，逐市与公开陆地面积偏差在 −4.5%～+0.6% 之间。空间页面据此提供分级设色地图、密度与重心分析。
- 网站统计描述的是当前候选数据库中可观察到的记录，不代表经逐户核验的完整低空经济企业普查。
- 创新产出模块基于《珠三角九市低空技术专利筛选结果_2000-2025_V1.0》：主样本专利 21,538 项，初筛候选 769 项 = A 类高置信 576 + B 类待复核 120 + C 类外观设计 73；关联目标企业 68 家，企业—专利关联 820 条，跨城市共同申请 4 项。候选专利申请年份分布为 2014—2025。

更多来源审计、数据字段、统计口径和限制见 [数据源审计](docs/DATA_SOURCE_AUDIT.md)、[数据结构](docs/DATA_SCHEMA.md) 和 [研究方法](docs/METHODOLOGY.md)。

## 页面

首页、年度演化、空间格局、产业结构、创新产出、九市分析、企业检索、研究方法。城市详情使用 `/cities/:city` 路由。全局筛选条件会保留在页面地址中；创新产出使用独立的专利样本，因此该页不显示企业筛选条。

## 本机运行

环境要求：Node.js 24.22.3、pnpm、Python 3.10 或更新版本。

```powershell
pnpm install
python -m pip install -r requirements.txt

python scripts/build_data.py `
  --source "D:\huihui\Documents\低空经济产业研究\低空数据库\广东珠三角九市-低空经济企业数据库1966-2025年.xlsx" `
  --taxonomy-workbook "D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类映射成果\01_国家65小类标准分类映射表.xlsx" `
  --chain-mapping "D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类映射成果\02_产业链上中下游映射表.xlsx" `
  --classification-workbook "D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类成果3\企业分类结果.xlsx"
python scripts/build_industry_cube.py
python scripts/build_maps.py `
  --source "D:\huihui\Documents\低空经济产业研究\低空数据库\边界文件"
python scripts/build_innovation_data.py `
  --source "D:\huihui\Documents\低空经济产业研究\低空数据库\珠三角九市低空技术专利筛选结果_2000-2025_V1.0.xlsx"
python scripts/validate_data.py
python scripts/validate_industry_cube.py
python scripts/validate_innovation_data.py
python -m unittest discover -s tests -v

pnpm dev
```

网站默认在 `http://127.0.0.1:5173/` 运行。数据构建脚本会把汇总 JSON 写入 `public/data/`，并将经筛选的企业预览数据写到被 Git 忽略的 `.local-data/`。开发服务器提供本机检索、分页、排序和 CSV 导出。生产构建不会包含企业名单。

更新本地源表后，先重新运行数据构建和校验，再运行单元测试及生产构建：

```powershell
python scripts/build_data.py --source "<本机九市企业数据库路径>" --taxonomy-workbook "<01_国家65小类标准分类映射表.xlsx>" --chain-mapping "<02_产业链上中下游映射表.xlsx>" --classification-workbook "<企业分类成果3\企业分类结果.xlsx>"
python scripts/build_industry_cube.py
python scripts/build_maps.py --source "<本机边界文件目录>"
python scripts/build_innovation_data.py --source "<珠三角九市低空技术专利筛选结果_2000-2025_V1.0.xlsx>"
python scripts/validate_data.py
python scripts/validate_industry_cube.py
python scripts/validate_innovation_data.py
python -m unittest discover -s tests -v
pnpm build
```

校验报告位于 `reports/data_quality_report.md` 和 `public/data/data_quality_report.json`。硬性校验失败时，数据脚本以非零状态退出并保留上一版汇总文件。请按[部署与更新说明](docs/DEPLOYMENT.md)复核公开字段后再发布。

## 空间边界数据

边界脚本 `scripts/build_maps.py` 读取研究团队从天地图下载的九市边界 GeoJSON，做四件事：按 `name` 与站点 `CITIES` 逐一对齐（缺一个市直接失败）、按 `gb` 字段校验行政区划代码、按球面公式计算面积与面积加权质心、与各市公开陆地面积交叉校验（容差 10%，实测偏差 −4.5%～+0.6%）。产物写入 `public/maps/`：

- `gba-nine-cities.geojson`：九个市的多边形，`properties` 为 `name` / `adcode` / `areaKm2`。
- `city_geometry.json`：逐市面积、质心、包围盒、多边形片数，以及校验结果 `checks`。
- `sources.json`：提供方、获取方式、坐标系、许可与面积校验结论，供研究方法页直接引用。

企业只按登记城市归属到市级质心，不做地址级地理编码；因此空间页面呈现城市尺度格局，不定位园区或具体点位。省界轮廓数据默认不发布（`--with-province` 可开启），因为九市本身已构成研究区，叠加全省轮廓会把九市压缩到画布中部。

## 产业结构分类数据

分类目录来自 `企业分类映射成果/`（`01_国家65小类标准分类映射表.xlsx` 提供 4 大类 / 23 中类 / 65 小类层级与 `核心产业小类` 标记；`02_产业链上中下游映射表.xlsx` 仅保留作历史对照，链位以 V3 为准），企业标签来自 `企业分类成果3/企业分类结果.xlsx`（13 个 sheet，35 MB）：

- `企业四维分类宽表`：一企一行（15,742 行），`纳入九市主体=是` 的 15,358 家进入统计；宽口径字段（`宽口径_主小类`、`宽口径_大类代码`、`宽口径_核心属性`、`宽口径_产业链位置`、`宽口径_横向支撑`、`宽口径_官方精确对应`、`宽口径_次小类` 等）构成站点标签。
- `低空65小类字典`：官方 4/23/65 目录与 36 个核心小类标记。
- `scripts/chain_by_code_v3.json`：来自成果3 `broad_rules.py` 的 65 条链位映射（上游 24 / 中游 12 / 下游 12 / 横向支撑 17）。
- `排除及原因`：384 家结构性排除主体（分支机构 339、已核实不属于研究范围（反低空/玩具模型）38、城市不在九市 7），在 `overview.excludedInScope` 中单列拆分。

构建时的硬性校验：成果3 纳入主体 15,358 + 排除 384 = 主库研究期 15,742；两库企业代码一一对应；城市必须落在九市内；注册年份必须可解析；所有小类代码必须落在 65 类目录内，核心小类 36 个、链位 24/12/12/17。任何一项不通过即失败退出，不写出新的汇总文件。企业名称、地址、经营范围和信用代码都不会进入 `public/data/`。

两套发布口径并列而不是取其一：**宽口径**对全部 15,358 家九市主体按官方 65 小类归类（含产品归属、登记模板表述与行业/名称兜底），覆盖率 100%，属描述性分类；**官方精确对应**取其中 `宽口径_官方精确对应=是` 的 6,898 家（44.91%），是业务表述与官方小类直接对应的高可信子集。前端不展示置信度分级，不再保留严格口径。核心 / 非核心不按小类集合重算，而是直接读 `宽口径_核心属性` 标签（10,412 / 4,946，互斥，both ≡ 0，两步之和 = 15,358）；按「主∪次」小类重算会多出 1,607 家，禁止使用。

分类计数口径：小类数为企业数；中类、大类、核心/非核心、产业链按企业去重；同一企业可跨多个大类或多条小类，因此大类/小类计数会重叠。主营链位与主营大类为单值归属，各自合计精确等于已分类企业数。覆盖 63/65 小类，未命中的 2 个小类计为 0（实测零值，非缺测）。

### 城市 × 年份切面立方体

`scripts/build_industry_cube.py` 在数据层预聚合 `public/data/industry_cube.json`（234 个单元格 × 274 个测度 + 顶层 `lifecycle` 退出记录块），把「城市 × 年份」做成可任意切片的立方体：每个企业只属于一个城市和一个注册年份，因此单元格可直接相加，前端选定城市与年份区间后所有图同步重算，不做临时聚合。每个单元格内部仍保持去重口径（`core + nonCore = labeled` 且 `both = 0`；主营大类 / 主营链位 / 业务环节各自合计等于已分类企业数），构建脚本与 `scripts/validate_industry_cube.py` 逐格校验这些恒等式。

测度包括：`sample`、`broad.{labeled,core,nonCore,both,multiChain,multiMajor,lateral,exact}`、`exact.{labeled,core,nonCore,both,multiChain,multiMajor,lateral}`、两套口径的 65 个小类、23 个中类、4 个大类（主营与涉及各一组）、四段链位（主营与涉及各一组）、5 个业务环节，以及 2025 快照的四组主体属性（各两套口径）：`size.{large,medium,small,micro,unknown}`、`insured.{zero,1_9,10_99,100_299,300plus,missing}`、`age.{0_3,4_5,6_10,11plus}`、`status.{active,dereg,revoked,cancelled,other}`，每组闭合到 `{口径}.labeled`；口径前缀为 `broad.*` / `exact.*`。

退出记录不进单元格（按退出年份而非注册年份发生，不能随注册年份切片相加），放在顶层 `lifecycle` 块：`baseDate = 2025-12-31`，`byCaliber.{broad,exact}` 含 `withExitDate / nonActive / withoutExitDate`、`exitsByYear`、`exitsByCity`、`durationByYear`（0—21 年 22 项）、`durationByCity`；`headline` 另带 `broadSize/exactSize/broadInsured/exactInsured/broadAge/exactAge/broadStatus/exactStatus` 与 `lifecycleSummary`。校验脚本 `validate_industry_cube.py` 共 105 项，逐格检查四组属性闭合、逐项对账退出记录。

产业结构页分为 5 个板块（0.5.0）：默认**总览**为连续下滑页（A 切片概览 → B 城市内部结构 → G 五维评价 → H 分类目录 → I 来源字段 → ! 口径与局限，保留 `.subnav` 锚点），另有四个独立板块各放一个维度：**C 四大业态**（`?tab=major`）、**D 核心与非核心**（`?tab=core`）、**E 产业链**（`?tab=chain`）与 **F 规模与生命周期**（`?tab=scale`）。板块只改变导航与展示顺序，所有板块读同一切片、同一立方体，任何数字不随板块变化。旧锚点仍有效：`#overview/#city/#radar/#taxonomy/#source/#notes` → 总览，`#major/#core/#chain`、`#scale/#lifecycle` → 对应板块；hash 优先于 `tab`，未知 `tab` 回落总览；`?radar=overlay` 且无 `tab`/hash 时停在总览并滚到雷达；切板块写历史记录并清 hash，切片栏改动保留 `tab`，「重置」只清 `caliber/city/from/to/mode/radar`。

F 板块（`EnterpriseScale` + `EnterpriseLifecycle`）包括：F1 企业规模（摘要条随视图切换、九市 100% 堆叠构成图，可在「规模分组（原始规模）」与「参保人数分组」间切换，下方数值表点击行可切换城市切片、规模分组年度构成并排图跟随 `?mode`）；F2 企业生命周期（登记年龄摘要与九市 100% 堆叠、各注册年份队列的当前状态构成 100% 堆叠、退出年份分布与退出时存续时长分布——后两图只随城市与口径变化，不随注册年份切片变化）。城市详情页的规模占位改为跳转 `/industry?tab=scale&city=…`。

产业结构页因此提供一套联动视图（切片口径 / 城市 / 年份区间写进地址栏，可分享），年度图默认把**逐年新增**与**累计总量**并排对照（左新增、右累计；`?mode=add|cum` 可只看其一），累计为自切片起始年的注册队列累计、不是历史存续存量；截面图统一标注「截面（当前切片）」。具体包括：切片概览（口径 / 城市 / 年份区间写进地址栏，可分享）配已分类企业与核心占比；九市内部结构对比（主营大类构成、九市逐年新增/累计堆叠、可排序表格）与单城市画像（中类 Top 8、产业链位置）；四大业态（树状图、小类排名、年度构成）；核心与非核心（三张卡、构成条、九市 100% 堆叠构成图 + 数值表、各市核心占比年度对比并排折线、核心与非核心年度结构堆叠柱 + 占比折线）；产业链（主营链位年度走势、九市主营链位分布）；城市五维雷达（默认九市叠加，可自选叠加城市；`?radar=single` 切单市对比）。五维评价不做逐年拆解，只对当前「城市 × 年份区间 × 口径」这一个切片打分，换区间后五维整体重算。城市五维（规模体量 / 核心集聚 / 链条完整 / 制造强度 / 成长动能）以同一切片内九市最优值为 100 归一，综合分取五维等权，等级线为 ≥85 领先、≥70 较强、≥55 中等、<55 起步。所有图均有横纵轴标题与单位、完整图例与带单位的 tooltip；堆叠只用于互斥且闭合的分类（主营大类、主营链位、核心/非核心、九市），国民经济年度图带「其他行业（其余合计）」桶以闭合到全部样本。比率类图（如核心占比）对分母少于 5 家的小样本年份不连线、仅以浅色点示意，tooltip 仍给出数值与分子分母。

`annualLabeled`、`annualCore`、`annualChain`、`cityYearLabeled` 等全样本切面仍在 `industry_statistics.json` 中保留，供不随切片变化的对照图使用。


## 创新产出数据

创新产出模块以 `珠三角九市低空技术专利筛选结果_2000-2025_V1.0.xlsx` 为唯一数据源，由 `scripts/build_innovation_data.py` 读取 20 张工作表中的 12 张，生成 `public/data/innovation/` 下的 11 个 JSON（约 951 KB）。前端不接触 Excel。

脚本不只抄写汇总表：它从 769 行 `全部候选专利明细` 重新聚合，再与 `九市总体统计`、`年度统计_全部候选`、`专利类型结构`、`技术主题统计`、`企业创新主体` 逐项比对，任一不一致即中止。校验项包括 21,538 / 723 / 46 / 769 / 576 / 120 / 73 / 68 / 820 / 4 等 15 个给定指标，以及 A 类 317 发明 + 259 实用新型、B 类 74 + 46、C 类 73 外观设计的结构数字。

三档口径不可混用：A 类是规则筛选的高置信候选（标题直接命中对象词或 IPC 含 B64U），仍建议抽样核验；B 类仅在摘要或主权项命中，列为待复核；C 类为外观设计单列，不计入技术专利。**769 项不等于 769 项已确认的低空技术专利。**

去重与重复计数：区域按专利唯一 ID 去重（769），城市按城市内部专利 ID 去重（合计 773），差额 4 项来自跨城市共同申请，会在相关城市分别计数；企业按企业 ID × 专利 ID 关联（820），同一共同申请专利可关联多家企业。因此 773、820 都不能当作区域专利总量。

技术主题为多标签识别，11 个主题合计命中 1,346 次，大于 769 项，主题数量不可相加。

`scripts/validate_innovation_data.py` 只读 JSON 复核 70 项（含跨表对账、零值城市说明、隐私字段扫描）；`tests/test_innovation_data.py` 另设 5 项常驻断言。详细核验见 [创新产出数据核验报告](reports/INNOVATION_DATA_CHECK.md)。

## 隐私与发布门槛

原始 Excel / Stata 文件、完整企业名单和 `.local-data/` 均不得提交到公开仓库。默认企业明细仅供本地预览；`enterpriseListPublic` 关闭。企业明细公开开关只能在逐字段审查后显式启用。公开 JSON 仅包含通过汇总校验的统计和现有分类标签。

创新产出模块按研究设计公开 68 家“关联目标企业”的名称与专利计数（排行榜、企业检索、合作网络），除此之外不公开统一社会信用代码、内部企业 ID、法定代表人、地址、经营范围，也不公开专利摘要与主权项全文。企业级标签仍按原口径不进入首页与九市页的企业明细。

## 部署

网页版已部署：<https://gba-low-altitude-observatory.netlify.app>。`netlify.toml` 已配置 `pnpm build`、`dist` 发布目录、Node.js 24.22.3 和 SPA 刷新重写规则。

- 线上站点：[gba-low-altitude-observatory.netlify.app](https://gba-low-altitude-observatory.netlify.app)（Netlify site ID `4023e5a4-e1db-462f-99b1-82bd5f8572ec`），匿名访问首页、主页面、城市详情页、产业结构页 5 个板块（`/industry`、`?tab=major|core|chain|scale` 与组合参数）、`/data/overview.json` 与 `/data/industry_cube.json` 均返回 200。
- 代码仓库：[zhenghhhui-cmyk/gba-low-altitude-observatory](https://github.com/zhenghhhui-cmyk/gba-low-altitude-observatory)，`main` 上部署提交为 `1c38b98`（0.5.0：产业结构页拆为总览 + 四大业态 / 核心与非核心 / 产业链 / 规模与生命周期 5 个板块；新增 F 板块、2025 主体属性 274 测度与 `lifecycle` 退出记录块；数据口径说明同步更新），其后的提交只更新文档与发布记录。
- 线上产物由 Netlify 从 `1c38b98` 构建：入口包 `assets/index-B-zFSx68.js`（270,277 B）、样式 `assets/index-n0wPLt1D.css`（64,472 B）、产业结构页分块 `assets/IndustryPage-Ciae4ntn.js`（103,768 B）、`ChartCard-NWlRY2c5.js`（328,059 B）与本地 `pnpm build` 字节一致；`/`、`/industry`、`?tab=major|core|chain|scale`、`?tab=scale&mode=cum`、`?tab=scale&city=深圳市`、`#lifecycle` 与 `/data/industry_cube.json` 均返回 200。线上立方体 183,174 字节：`layout` 274 个测度、`cells` 234 格、`headline.labeledBroadInScope = 15358`、`broadSize` 36 / 818 / 4,431 / 10,049 / 24、`broadInsured` 6,281 / 3,863 / 910 / 135 / 61 / 4,108、`broadAge` 3,222 / 2,367 / 8,178 / 1,591、`broadStatus` 11,031 / 3,603 / 637 / 79 / 8、`lifecycle` `withExitDate = 4018` / `nonActive = 4327` / `withoutExitDate = 309`、2021 年退出 853、时长峰值 2 年 881。
- Netlify 已与 GitHub 仓库绑定（构建命令 `pnpm build`、发布目录 `dist` 均来自 `netlify.toml`），每次推送 `main` 自动构建发布。
