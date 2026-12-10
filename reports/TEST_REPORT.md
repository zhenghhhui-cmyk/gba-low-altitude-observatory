# 本地测试报告

测试日期：2026-12-10<br>
项目：GBA Low-Altitude Economy Observatory 0.1.0<br>
主数据源：用户确认的 `广东珠三角九市-低空经济企业数据库1966-2025年.xlsx`

## 测试结果

| 检查项 | 结果 | 证据 |
|---|---|---|
| 数据处理与口径校验 | 通过 | 研究期 15,742 条；九市合计与 2000—2025 年度合计相等；当前公开 JSON 仅含汇总数据。 |
| Python 单元测试 | 通过 | 4 项通过：年份解析、城市规范化、状态规范化、注册资本单位与梯队边界。 |
| TypeScript 与生产构建 | 通过 | `pnpm build` 中 `tsc -b` 与 Vite 生产构建成功。 |
| 七个主页面与城市详情刷新 | 通过 | `/`、`/evolution`、`/spatial`、`/industry`、`/cities`、`/cities/深圳市`、`/enterprises`、`/methodology` 均返回 HTTP 200。 |
| 本机企业检索接口 | 通过 | 总数 15,742；广州筛选 7,001；2000 年筛选 21；分页返回 25 条。 |
| CSV 字段白名单 | 通过 | 导出不含统一社会信用代码、注册地址、经营范围或邮箱字段。 |
| PC 与移动端布局 | 通过 | 检查 1440px 桌面视口及 390px 移动视口；移动页面宽度无横向溢出。 |
| 发布数据目录 | 通过 | `public/data/` 不含企业名单；原始 Excel/Stata 格式和本机预览目录均列入 Git 忽略规则。 |
| GitHub 推送一致性 | 通过 | 本地 `HEAD` 与远端 `refs/heads/main` 同为 `f20cfa1`；远端共 6 个提交、59 个文件；提交作者为 `zhenghhhui-cmyk`。 |

## 数据质量提示

- 15,807 条源记录中，65 条注册年份早于 2000 年，未计入研究期汇总；注册年份覆盖 1984—2025 年。
- 有 6 组同名但统一社会信用代码不同的记录，按不同企业记录保留；未发现重复统一社会信用代码。
- 398 条注册资本无法按现有明确单位规则解析，归入“缺失/无法解析”。
- 当前数据没有企业与国标 65 个小类的匹配明细，因此低空业态、核心/非核心和产业链企业计数为待接入，没有将缺失计数视为零。
- 缺少从业人数、营业收入、资产总额或官方划型字段，所有企业官方规模均为无法判定。
- 未提供可靠的九市 GeoJSON 行政边界；空间页面以真实城市统计和排名替代地图。

## 构建提示

生产构建成功并按路由拆分了页面代码。图表依赖块为 578.20 kB（gzip 195.76 kB），高于 Vite 默认 500 kB 提示阈值；主入口块为 269.11 kB（gzip 86.29 kB）。此提示不影响构建成功或页面运行。

## 发布状态

更新于 2026-12-10（GitHub 交接后）。

- **GitHub 推送**：`zhenghhhui-cmyk/gba-low-altitude-observatory` 为公开仓库；`main` 已推送至 `908e782`（含文档提交），与本地 `HEAD` 及 `git ls-remote` 完全一致。提交作者与提交者已统一为 `zhenghhhui-cmyk <367409527+zhenghhhui-cmyk@users.noreply.github.com>`。
- **Netlify 线上**：`https://gba-low-altitude-observatory.netlify.app`。站点已与 GitHub 仓库绑定（`main` 分支，GitHub App 安装 `191336881`）；首个 Git 构建发布的生产部署为 `6b1ace16ad782863072f39a8`（提交 `908e782`，`pnpm build` 构建成功），线上入口包 `assets/index-Cujzdiz7.js` 与本地构建产物一致。此后提交仅涉及文档，构建产物不变。
- **连续部署**：已启用。2026-12-10 两次 Git 构建（`f20cfa1` → `6b1acdfae897d6451de0615a`，`908e782` → `6b1ace16ad782863072f39a8`）均为 `ready`。更早的 `6b1ac8664f6ff764a0caa0e2` 因远端分支为空而报 `Unable to access repos`，已被后续部署取代。
- **访问控制修复**：站点此前被置为 `sso_login=true`，所有路由返回 HTTP 401 并跳转 Netlify 登录页。经 Netlify API 关闭后，`/`、`/evolution`、`/spatial`、`/industry`、`/cities`、`/cities/深圳市`、`/enterprises`、`/methodology`、`/data/overview.json` 均恢复 HTTP 200 的匿名访问，且在 Git 构建发布后仍为 200。
- 企业名单仍仅在本机开发预览中使用，未进入公开仓库或线上产物。
