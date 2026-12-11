# GBA Low-Altitude Economy Observatory

**粤港澳大湾区低空经济产业观测平台**：面向学术研究的珠三角九市低空经济企业数据分析网站。当前分析样本来自用户确认的《广东珠三角九市-低空经济企业数据库1966-2025年》，研究期为 2000—2025 年。

## 当前数据结论

- 主数据表有 15,807 条企业记录、21 个字段；研究期内记录为 15,742 条。
- 九市统计合计与 26 个注册年份合计均为 15,742，数据校验已通过。
- 国家发改委低空经济统计分类（4 大类、23 中类、65 小类）、36 个核心小类与上中下游 20/20/25 个小类映射已接入企业记录。企业标签改由《二次分类成果》三张表提供，并保留两套口径：**严格口径**只采信经营范围中写明具体产品或业务活动的证据，研究期 15,742 家中 5,427 家（34.5%）有标签、41 个小类有企业命中；**宽松口径**另采信登记模板表述与目录式罗列，9,749 家（61.9%）有标签、51 个小类命中。分类计数只描述有标签企业，未分类企业不归入非核心产业。
- 当前源数据不含从业人数、营业收入、资产总额或正式企业划型结果，官方大中小微规模无法判定；注册资本只用于资本结构分析。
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
  --reclass-folder "D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类映射成果\二次分类成果"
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
python scripts/build_data.py --source "<本机九市企业数据库路径>" --taxonomy-workbook "<01_国家65小类标准分类映射表.xlsx>" --chain-mapping "<02_产业链上中下游映射表.xlsx>" --reclass-folder "<二次分类成果目录>"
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

分类目录来自 `企业分类映射成果/`，企业标签来自 `企业分类映射成果/二次分类成果/`，构建脚本按以下顺序读取并校验：

- `01_国家65小类标准分类映射表.xlsx`：4 大类 / 23 中类 / 65 小类的标准层级、`核心产业小类` 标记与官方说明；
- `02_产业链上中下游映射表.xlsx`：65 个小类的上中下游位置与 12 个横向支撑类型；
- `二次分类成果/01_企业产业链分类表.xlsx`：一企一行的主营小类、涉及链位、横向支撑、证据等级与两套口径的命中小类；
- `二次分类成果/02_企业国家四大类分类表.xlsx`：主营大类与涉及大类；
- `二次分类成果/03_企业核心产业属性表.xlsx`：核心 / 非核心小类代码与主营业务环节。

构建时的硬性校验：三张表必须是同一批企业且标识唯一；城市必须落在九市内；注册年份必须可解析；所有小类代码、中类、大类必须落在 65 类目录内；严格口径的核心产业标记必须能由命中小类的核心属性复算。任何一项不通过即失败退出，不写出新的汇总文件。企业名称、地址、经营范围和信用代码都不会进入 `public/data/`。

两套口径并列而不是取其一：严格口径只采信「经营范围写明具体产品或业务活动」的证据，用于核心产业规模的下限判断；宽松口径额外采信登记模板表述与目录式罗列，用于判断产业覆盖的上限。宽松口径的核心属性标记有 24 家与命中小类不自洽（源表标为「核心产业」但命中的小类全属非核心），站点按代码复算并保留原值对照（全库 4,523 / 5,267 → 4,499 / 5,291），未做静默修正。

分类计数口径：小类数为企业数；中类、大类、核心/非核心、产业链环节按企业去重，但同一企业可跨多个大类或环节，因此各类别企业数会重叠。未命中任何小类的企业计为「待判定」，不默认归入非核心产业。

### 城市 × 年份切面立方体

`scripts/build_industry_cube.py` 在数据层预聚合 `public/data/industry_cube.json`（234 个单元格 × 222 个测度，约 129 KB），把「城市 × 年份」做成可任意切片的立方体：每个企业只属于一个城市和一个注册年份，因此单元格可直接相加，前端选定城市与年份区间后所有图同步重算，不做临时聚合。每个单元格内部仍保持去重口径（核心 + 非核心 − 两者兼有 = 有标签，主营大类 / 主营链条 / 业务环节三套拆分各自合计等于有标签数），构建脚本与 `scripts/validate_industry_cube.py` 逐格校验这些恒等式。

测度包括：`sample`、`sales`（含销售/贸易环节）、`{strict|loose}.{labeled,core,nonCore,both,multiChain,multiMajor}`、两套口径的 65 个小类、23 个中类、4 个大类（主营与涉及各一组）、上/中/下游（主营与涉及各一组）、5 个业务环节、证据等级与横向配套。

产业结构页因此提供四个联动视图：切片概览（口径 / 城市 / 年份区间写进地址栏，可分享）、九市内部结构对比（主营大类构成、覆盖率与核心率、可排序表格）、单城市画像（中类 Top 8、业务环节、产业链位置、逐年样本与有标签率）、是否核心产业的九宫格小图（点击任一城市即切换该市数据，再点一次回到九市合计）。城市五维雷达（规模体量 / 核心集聚 / 链条完整 / 制造强度 / 成长动能）以同一切片内九市最优值为 100 归一，综合分取五维等权，等级线为 ≥85 领先、≥70 较强、≥55 中等、<55 起步。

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

- 线上站点：[gba-low-altitude-observatory.netlify.app](https://gba-low-altitude-observatory.netlify.app)（Netlify site ID `4023e5a4-e1db-462f-99b1-82bd5f8572ec`），匿名访问首页、七个主页面、城市详情页、`/data/overview.json` 与 `/data/industry_cube.json` 均返回 200。
- 代码仓库：[zhenghhhui-cmyk/gba-low-altitude-observatory](https://github.com/zhenghhhui-cmyk/gba-low-altitude-observatory)，`main` 上部署提交为 `de7a45b`（共 17 个提交、103 个文件，其后的提交只更新文档与发布记录）。
- 线上产物由 Netlify 从 GitHub 构建：`de7a45b` 的线上入口包 `assets/index-DxBz482k.js`、产业结构页分块 `assets/IndustryPage-DaGjEQQU.js` 与本地 `pnpm build` 输出文件名一致，`/data/industry_cube.json`（134,879 字节）可匿名获取。
- Netlify 已与 GitHub 仓库绑定（构建命令 `pnpm build`、发布目录 `dist` 均来自 `netlify.toml`），每次推送 `main` 自动构建发布。
