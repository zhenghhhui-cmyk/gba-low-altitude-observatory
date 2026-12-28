# 成果3（V3 四维分类）口径迁移 · 交接包

Updated: 2026-12-28 · 分支 `main` · 未提交（工作区 13 个文件改动 + 2 个新文件）

---

## 0. 一句话现状

「产业结构页 + 切片立方体」这一侧已经**全量切到成果3（宽口径 15,358 / 官方精确对应 6,898）并通过自身校验**；
剩下的活集中在 **`scripts/build_data.py` 这条旧链路**（仍读「二次分类成果」三表、仍用严格/宽松语义），
它没改完 → `industry_statistics.json` / `chain_statistics.json` 还是旧口径 → 站内两套口径打架。

---

## 1. 已定案的口径（不要再改）

| 项 | 定案 |
|---|---|
| 数据源 | `D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类成果3\企业分类结果.xlsx`（13 sheet，35 MB） |
| 主口径 | **宽口径**：`纳入九市主体=是` 的 **15,358** 家，100% 归类（含产品归属、登记模板、行业/名称兜底） |
| 切换口径 | **官方精确对应**：`宽口径_官方精确对应=是` 的 **6,898** 家（44.91%），复用原「严格/宽松」切换控件 |
| 严格口径 | **不再保留**（达成率过低，A 级仅 18 家） |
| 置信度标记 | **前端不展示**（数据里可留，界面不出现） |
| 核心/非核心 | 直接用 `宽口径_核心属性` 标签 → 核心 10,412 / 非核心 4,946，**互斥，both ≡ 0** |
| 九市分母 | 15,742 原始 = 15,358 纳入 + 384 排除（分支 339 + 反低空/玩具 38 + 非九市 7） |
| 链位口径 | 用 `scripts/chain_by_code_v3.json`（来自成果3 `broad_rules.py`）：上游 24 / 中游 12 / 下游 12 / 横向支撑 17 小类 |
| 适用范围 | **全部页面**统一切到成果3（不只产业结构页） |

已对账闭合的数字（`public/data/industry_cube.json` 现有值，可直接引用）：

- corpus / inScope = 15,358；exact = 6,898
- 链位主段：上游 8,637 / 中游 1,286 / 下游 706 / 横向支撑 4,729（合计 15,358）
- 主营大类：01 = 8,920 / 02 = 706 / 03 = 1,703 / 04 = 4,029（合计 15,358）
- 命中 63 个 / 65 个小类；平均标签数：宽口径 1.80、精确口径 2.18
- 立方体：234 格（9 市 × 26 年）× 234 度量，layout 前缀 `broad.*` / `exact.*`

---

## 2. 已完成（已改完，可视为定稿）

| 文件 | 改了什么 |
|---|---|
| `scripts/chain_by_code_v3.json` **新** | 从 `work_class3/broad_rules.py` 提取的 `CHAIN_BY_CODE`（65 条链位映射） |
| `scripts/industry_reclass.py` | 整篇重写：读成果3 宽表单 sheet；`load_taxonomy(workbook)` / `load_enterprises(workbook, taxonomy)` 新签名；`CHAIN_VALUES` 加「横向支撑」；record 字段改 `broad_*` / `exact_*`；`load_taxonomy` 读「低空65小类字典」 |
| `scripts/build_industry_cube.py` | 整篇重写：前缀 `broad`/`exact`，删 `sales`；core/nonCore 用标签（不再由小类集合重算，否则会多出 1,607 家）；`check_cubes` 改为 `core+nonCore=labeled`；对账数字全部换成果3 |
| `scripts/build_industry_payload.py` | 整篇重写：`broad`/`exact` 双口径，core 用标签、both 恒 0，segments/confidence/sales 置空或 0；保留 `labelCoverage.looseLabeledEnterprises` / `looseCoverage` 两个旧键作 exact 别名 |
| `src/types/industry.ts` | `CubeCaliber = 'broad' \| 'exact'`；headline/cityTotals 字段换名 |
| `src/services/industryCube.ts` | `manufacturing` 一律 `read(totals, \`${caliber}.mainMajor.01\`)` |
| `src/utils/constants.ts` | `chain` 增第四色 `#8B70D6`（横向支撑） |
| `src/pages/Industry/IndustryPage.tsx` | 删 EVIDENCE/DRIFT/SALES 相关变量与卡片、删「主营业务环节年度构成」；三卡改核心/非核心/官方精确对应；构成条两段；KPI 卡换「官方精确对应」；口径说明重写 |
| `src/pages/Industry/IndustrySliceBar.tsx` | 切换枚举 `['broad','exact']`，重置按钮 title 改「宽口径」 |
| `src/pages/Industry/CityStructure.tsx` | manufacturing / major 统一 `mainMajor`；note 改「按企业主营大类统计」 |
| `src/pages/Industry/CityProfile.tsx` | 删「主营业务环节」卡片；链位 note 改「四段之和」 |
| `src/pages/Methodology/MethodologyPage.tsx` | 国标分类局限文案改宽口径 |
| `reports/INDUSTRY_CUBE_CHECK.md` | 由 `build_industry_cube.py` 重生成 |

**已验证**：`npx tsc -b` 通过（exit 0，无输出）。`industry_cube.json` 已落盘为 broad/exact 版。

---

## 3. 剩余工作（打包清单，按顺序做）

### A. `scripts/build_data.py` —— 唯一阻塞项

未改动（`git status` 里没有它）。要改的点：

1. **L286 `resolve_reclass_folder(path)`**：语义从「目录」变「成果3 workbook 路径」；默认值写死
   `D:/huihui/Documents/低空经济产业研究/低空数据库/企业分类成果3/企业分类结果.xlsx`。
   建议新增 `--classification-workbook`，`--reclass-folder` 做向后兼容别名。
2. **L433-435** 调用换新签名：
   ```python
   reclass_workbook = resolve_classification_workbook(classification_source)
   reclass_taxonomy = reclass_load_taxonomy(reclass_workbook)      # 只接受 workbook 路径
   reclass_loaded  = reclass_load_enterprises(reclass_workbook, reclass_taxonomy)
   ```
   注意：旧写法 `reclass_load_taxonomy(taxonomy_source.parent ...)` 已失效（成果3 workbook 自带「低空65小类字典」sheet）。
   但 `taxonomy`（供 major/middle/minor 目录输出用）仍走旧 `01_国家65小类标准分类映射表.xlsx`，**不要一起换掉**。
3. **企业集合对账（L438-443）**：`in_scope_codes` 来自主库 2000–2025 的 **15,742** 家，
   而成果3 只有 **15,358** 家（`纳入九市主体=是`），旧断言 `len(reclass_records) != scope_count` 必炸。
   需要决策并在本文件记录：
   - 方案 1（推荐）：把 `overview.studyPeriodCount` 改为 15,358，另存 `excludedInScope` = 384（带三类拆分），
     `pending` 恒 0，`validate_data` 的 `labeled + pending == studyPeriodCount` 自然成立；
   - 方案 2：保留 15,742 作 studyPeriodCount，把 384 单列为"排除主体"并在页面上显式说明。
   ⚠️ 这会连带影响 Home / Evolution / Cities / Methodology 的分母（15,742 → 15,358），需同步文案。
4. **删旧字段引用**：`record.strict_minors` → `record.broad_minors`（`association_meta.rowCount` 改语义为"标签条数合计"）；
   `coverage_block["looseLabeledEnterprises"] / ["looseCoverage"]` 保留（新 payload 仍输出，别名指向 exact），但**文案要改**：
   `warnings` 里"严格口径下 … 宽松口径另有 …"、"来源表 03 … coreLooseDrift"（现恒 0，建议直接删这段 if）全部重写为宽口径/官方精确对应对账。
   `reclass_meta.get("coreLooseDrift", 0)` 在新 meta 里可能不存在 → 用 `.get` 或删。
5. **`association_meta["confidenceCounts"]`**（高/中/低/待判定）：成果3 无置信度分级，改为
   `exactEnterprises` / `exactCoverage`，或整块删掉（先 grep 是否被 methodologies 页/校验读）。

### B. 重建两条链路数据

```bash
python scripts/build_data.py ^
  --source "D:\huihui\Documents\低空经济产业研究\低空数据库\广东珠三角九市-低空经济企业数据库1966-2025年.xlsx" ^
  --taxonomy-workbook "D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类映射成果\01_国家65小类标准分类映射表.xlsx" ^
  --chain-mapping "D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类映射成果\02_产业链上中下游映射表.xlsx" ^
  --reclass-folder "D:\huihui\Documents\低空经济产业研究\低空数据库\企业分类成果3\企业分类结果.xlsx"
python scripts/build_industry_cube.py        # 若 A 改动了 cube 输入，需重跑
```
产物：`industry_statistics.json`、`chain_statistics.json`、`overview.json`、`metadata.json`、`data_quality_report.json`。

### C. 校验脚本与测试改口径

- `scripts/validate_industry_cube.py`：`CALIBERS = ("strict","loose")` → `("broad","exact")`；第 8 行 docstring 的
  `core + non-core − both = labeled` 改 `core + non-core = labeled`；读取 `industry_statistics.json` 的 `calibers` 键名同步。
- `scripts/validate_data.py`：L115 `set(calibers) != {"strict","loose"}` → `{"broad","exact"}`；
  L118 `- both` 语义调整（both 恒 0 可保留等式但注释改）；L131-135 `loose >= strict` → `exact <= broad`；
  L141 `strictLabeled / looseLabeled / strictCore` 键名换 broad/exact；L149-150 城市分段分母 `calibers["strict"]` → `calibers["broad"]`。
- `tests/test_industry_cube.py`：`required` 里删 `sample`/`sales`，断言全部换 `broad.*` / `exact.*`，
  headline 字段换 `labeledBroadInScope` / `labeledExactInScope` / `broadCore` / `broadBoth`；
  L114 `loose > strict` → `exact < broad`。
- `tests/test_build_data.py`：docstring / fixture 里「二次分类」字样与相关断言同步。

### D. 前端残留旧文案（4 处，会露给用户）

| 位置 | 问题 |
|---|---|
| `src/pages/Home/HomePage.tsx:65` | KPI「国标分类关联覆盖」detail「其余未分类」→ 应为「宽口径 100% · 官方精确对应 44.9%」 |
| `src/pages/Home/HomePage.tsx:81` | "标签按二次分类成果接入 … 其余记录未获识别" → 成果3 宽口径表述 |
| `src/pages/Evolution/EvolutionPage.tsx:91,93` | "未分类 不计入" + "核心与非核心存在重叠 … 大于 … 已分类企业" → 新口径下互斥、无未分类，整段要重写 |
| `src/pages/Methodology/MethodologyPage.tsx:37` | "上游20 / 中游20 / 下游25映射" → 上游24/中游12/下游12/横向支撑17；"已分类 + 未分类 = 研究期记录" → "宽口径 15,358 + 排除主体 384 = 15,742" |
| `src/pages/Industry/IndustryPage.tsx:395,526` | "未获识别的企业不进入任何占比" → 宽口径 100% 覆盖，改为"被排除的 384 家（分支/反低空/非九市）不进入统计" |

### E. 文档

`README.md`（构建命令里的 `--reclass-folder` 说明、口径段落）、`docs/DATA_SCHEMA.md`（caliber 字段）、
`docs/METHODOLOGY.md`、`docs/CHANGELOG.md`、`HANDOFF.md`（源头路径 + 已实现清单）、
`docs/DATA_SOURCE_AUDIT.md`（数据源换成果3 + 三项短板说明）、`reports/TEST_REPORT.md`、
`docs/UPGRADE_PROMPT.md`（补一节"口径决策定案"）。

### F. 全量验收与发布

```bash
python scripts/validate_data.py
python scripts/validate_industry_cube.py
python scripts/validate_innovation_data.py
python -m unittest discover -s tests -v
npx tsc -b
pnpm build
```
全绿后 `git add -A && git commit`，push `main` → Netlify 自动发布，核对线上产物文件名与 `/data/industry_cube.json` 可匿名取到。

---

## 4. 验收标准（做到才算完成）

1. 站内任意页面不再出现「严格/宽松」「未分类」「核心与非核心存在重叠」「二次分类成果」字样。
2. Home / Evolution / Cities / Methodology / Industry 五处口径数字自洽：15,358 / 6,898 / 10,412 / 4,946 / 上游8,637·中游1,286·下游706·横向4,729。
3. `validate_data.py`、`validate_industry_cube.py`、`unittest`、`tsc -b`、`pnpm build` 五关全绿。
4. 线上 `industry_cube.json` 的 `calibers` 只有 `broad` / `exact`，`headline.labeledBroadInScope = 15358`。

---

## 5. 并行待办（不在本次迁移范围，别混进来）

`docs/UPGRADE_PROMPT.md` 里的三件事尚未实现：**增量/存量切换开关**（选型已定：切换开关，非双轴）、
**雷达图九市叠加**、**图表轴/图例文字说明规范化**。建议口径迁移发布并验证后再单开一轮。

---

## 6. 关键坑位速查

- 成果3「核心属性」标签只看**主小类**（10,412/4,946），按"主∪次"组计数会得 12,019/8,788（多 1,607 家）——**必须用标签**。
- `宽口径_业态大类` 是「代码+空格+名称」拼接串，用前要 split；`宽口径_主小类` 单值（55 个不同值）、`宽口径_次小类` 分号多值。
- 成果3 企业 ID 是 18 位统一信用代码，与主库 code 同格式；主库 15,807 / 研究期 15,742 / 成果3 原始 15,742 / 纳入九市 15,358，**四个数不要混用**。
- 本机 bash 需先 `export PATH="/c/Users/huihui/.workbuddy/binaries/PortableGit/versions/1.2.0/usr/bin:/c/Users/huihui/.workbuddy/binaries/PortableGit/versions/1.2.0/bin:$PATH"`，否则 `ls/dirname` 报 command not found。
- Python 用 Windows 路径（`D:/...`），不要 msys 的 `/d/...`。
