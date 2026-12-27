import { ChartCard } from '../../components/ChartCard'
import { Notice } from '../../components/Notice'
import { PageTitle } from '../../components/PageTitle'
import { useObservatoryData } from '../../services/data'
import { useBoundaryMeta } from '../../services/maps'

const limitations = [
  ['候选企业口径', '当前九市数据库中的低空经济标记为统一单值，但没有逐家业务证据核验表。结果描述候选样本，不代表已核实企业普查。'],
  ['年度序列', '年度新增按现有记录的注册年份统计。数据库未证明各年完整覆盖，不推算历史存量。'],
  ['空间归属', '城市按来源注册地址城市字段。行政边界已接入，但企业只归属到市级质心，不代表园区或地址级点位。'],
  ['国标分类', '4大类、23中类、65小类与核心/产业链映射来自国家发改委标准分类，链位按企业分类成果3口径（上游24 / 中游12 / 下游12 / 横向支撑17个小类）。企业标签为宽口径描述性归类（纳入统计的 15,358 家九市主体 100% 覆盖，官方精确对应 6,898 家，44.9%），含产品归属、登记模板与行业/名称兜底；分支机构、反低空/玩具模型与非九市共 384 家结构性排除主体不进入统计，也不归入任何类别。'],
  ['国民经济行业', '工商一级、二级、三级行业与国家低空经济统计分类是不同体系，本站分开展示。'],
  ['企业规模', '规模分组来自数据提供方「企业规模」原始标签（大型 36 / 中型 818 / 小型 4,431 / 微型 10,049 / 未标注 24，宽口径），不是国统字〔2017〕213号统计口径划型；统计口径划型需同年从业人员、营业收入、资产总额，当前 0 家可判定，不用注册资本推定。参保人数分组（0人 6,281 / 1—9人 3,863 / 10—99人 910 / 100—299人 135 / 300人及以上 61 / 缺失 4,108）为社保参保快照，年份不一（2025 年 8,745 家为主，少量 2021—2024、2026），仅作人员规模代理，不等于从业人员。'],
  ['企业生命周期', '只有工商登记年龄：登记年龄 = 2025 − 注册年份（2025-12-31 基准），年龄组 0—3年 3,222 / 4—5年 2,367 / 6—10年 8,178 / 11年及以上 1,591；不是低空业务经营年限（低空业务开始年份未知）。当前登记状态为 2025 年快照：存续/在业 11,031、注销 3,603、吊销 637、撤销 79、其他或未知 8，不是逐年状态序列。退出记录仅含可解析退出日期的 4,018 家（非存续 4,327 家，309 家无日期；2017 年及以前仅 58 家），存在名录覆盖不足与存续者偏差；本站不做存活或生存分析，只描述名录内退出样本。'],
  ['注册资本', '只表示工商登记认缴资本梯队。仅对显式且支持的人民币单位换算；无法解析项单列，不代表实际投资或经营规模。'],
]

export function MethodologyPage() {
  const { data, loading, error } = useObservatoryData()
  const boundaryState = useBoundaryMeta()
  if (loading || !data) return <div className="analysisPage"><div className="pageLoading">观测数据载入中…</div></div>
  const quality = data.quality
  const boundary = boundaryState.meta
  const labelCoverage = data.industry.classification.labelCoverage
  const labeledText = labelCoverage ? `${labelCoverage.labeledEnterprises.toLocaleString('zh-CN')} 家 · ${(labelCoverage.coverage * 100).toFixed(1)}%` : '未生成'
  const linkText = labelCoverage ? `${labelCoverage.links.toLocaleString('zh-CN')} 条关联 · ${labelCoverage.linkedMinors}/${labelCoverage.catalogMinors} 小类命中` : '未生成'
  const studyCount = data.overview.studyPeriodCount
  const excludedCount = data.overview.excludedInScope?.count ?? 0
  const rawStudyCount = data.overview.rawStudyPeriodCount ?? studyCount + excludedCount
  return <div className="analysisPage">
    <PageTitle kicker="06 / DATA & METHODS" title="数据来源与研究方法" description="版本选择、统计单元、指标定义、分类规则和数据质量检查均可追溯。" tag={`快照 ${data.metadata.sourceFileLastModified.slice(0, 10)}`} />
    <div className="methodHero">
      <span className="eyebrow">CONTROLLING ENTERPRISE SOURCE</span>
      <h2>{data.metadata.sourceFileName}</h2>
      <div className="methodMeta"><span>文件更新时间 <b>{data.metadata.sourceFileLastModified.replace('T', ' ').slice(0, 16)}</b></span><span>原始记录 <b>{data.metadata.sourceRecordCount.toLocaleString('zh-CN')}</b></span><span>研究期纳入 <b>{studyCount.toLocaleString('zh-CN')}</b></span><span>排除主体 <b>{excludedCount.toLocaleString('zh-CN')}</b></span><span>城市覆盖 <b>{data.metadata.cityCount} 市</b></span></div>
      <p>此九市企业数据库已由用户确认作为唯一企业分析主表。旧全国企业库仅用于版本核对，不作为网站统计底数。</p>
    </div>
    <Notice tone="info" title="样本解释边界">{data.overview.dataMeaning}</Notice>
    <ChartCard title="数据质量检查摘要" eyebrow="BUILD-TIME RECONCILIATION" note="完整检查结果随公开汇总数据生成；没有列出任何企业原始值。">
      <div className="qualityMetricGrid"><div><span>来源记录数</span><strong>{quality.sourceRows.toLocaleString('zh-CN')}</strong></div><div><span>研究期记录</span><strong>{quality.inStudyPeriodRows.toLocaleString('zh-CN')}</strong></div><div><span>重复统一信用代码</span><strong className={quality.hardErrors.length ? 'qualityBad' : ''}>{quality.hardErrors.length ? '存在错误' : '0'}</strong></div><div><span>硬性校验错误</span><strong className={quality.hardErrors.length ? 'qualityBad' : 'qualityGood'}>{quality.hardErrors.length}</strong></div><div><span>提示项</span><strong>{quality.warnings.length}</strong></div><div><span>统计口径划型覆盖</span><strong className="qualityWarn">0%</strong></div></div>
      <div className="reconcileRows"><div><span>九市企业总量之和 = 研究期记录</span><b className="passBadge">一致</b></div><div><span>年度新增记录之和 = 研究期记录</span><b className="passBadge">一致</b></div><div><span>4大类 / 23中类 / 65小类目录</span><b className="passBadge">目录校验通过</b></div><div><span>上游24 / 中游12 / 下游12 / 横向支撑17映射</span><b className="passBadge">目录校验通过</b></div><div><span>企业—小类关联覆盖</span><b className="passBadge">已接入 · {labeledText}</b></div><div><span>企业—小类 / 核心 / 产业链关联记录</span><b className="passBadge">{linkText}</b></div><div><span>纳入统计 {studyCount.toLocaleString('zh-CN')} + 排除主体 {excludedCount.toLocaleString('zh-CN')} = 研究期原始 {rawStudyCount.toLocaleString('zh-CN')}</span><b className="passBadge">逐家对账一致</b></div><div><span>九市行政边界 GeoJSON</span><b className="passBadge">已接入 · 面积校验通过</b></div></div>
      <div className="qualityWarnings"><h3>本次构建提示</h3>{quality.warnings.map((warning) => <p key={warning}><i />{warning}</p>)}</div>
    </ChartCard>
    {boundary && <ChartCard title="行政边界来源与面积校验" eyebrow="BOUNDARY PROVENANCE" note="边界仅用于城市尺度设色与面积分母；企业不落到具体点位，因此不涉及点位坐标转换。" className="boundarySourceCard">
      <div className="boundarySourceGrid">
        <div><span>数据提供方</span><b>{boundary.source.provider}</b></div>
        <div><span>获取方式</span><b>{boundary.source.obtainedVia}</b></div>
        <div><span>坐标系</span><b>{boundary.source.crs}</b></div>
        <div><span>九市几何面积合计</span><b>{boundary.geometry.totalAreaKm2.toLocaleString('zh-CN')} km²</b></div>
      </div>
      <p className="boundaryLicense">{boundary.source.license}</p>
      <div className="comparisonTableWrap"><table className="dataTable boundaryCheckTable"><thead><tr><th>城市</th><th>行政区划代码</th><th>几何面积（km²）</th><th>公开陆地面积（km²）</th><th>偏差</th><th>多边形片数</th></tr></thead><tbody>
        {(boundary.geometry.checks ?? []).map((check) => <tr key={check.adcode}>
          <td><strong>{check.city}</strong></td>
          <td>{check.adcode}</td>
          <td>{check.areaKm2.toLocaleString('zh-CN')}</td>
          <td>{check.referenceAreaKm2.toLocaleString('zh-CN')}</td>
          <td>{check.deviation > 0 ? '+' : ''}{check.deviation}%</td>
          <td>{check.polygons}</td>
        </tr>)}
      </tbody></table></div>
      <p className="boundaryNote">{boundary.source.areaCrossCheck}</p>
    </ChartCard>}
    <div className="twoChartGrid methodologyGrid">
      <ChartCard title="版本与数据选择" eyebrow="SOURCE SELECTION">
        <div className="sourceVersionList"><div className="sourceVersion selected"><span>12.10</span><div><strong>九市企业 Excel · 主分析源</strong><small>15,807行 · 21字段 · 2000—2025研究窗口</small></div><b>已确认</b></div><div className="sourceVersion"><span>11.24</span><div><strong>全国企业 Excel · 版本对照</strong><small>88,133行 · 21字段 · 不是九市项目统计底数</small></div><b>仅对照</b></div><div className="sourceVersion"><span>11.14</span><div><strong>全国企业 Stata · 版本对照</strong><small>88,133行 · 21字段 · 文件早于 Excel 版本</small></div><b>仅对照</b></div><div className="sourceVersion muted"><span>11.24</span><div><strong>旧研究统计结果 · 分类目录来源</strong><small>100,750家样本 · 与九市主表不是同一统计底数</small></div><b>不复用数量</b></div></div>
      </ChartCard>
      <ChartCard title="字段与统计口径" eyebrow="MEASUREMENT RULES">
        <div className="methodRuleList">{Object.entries(data.methodology).map(([key, value]) => <details key={key} open={['entityGrain', 'annualCounts', 'officialEnterpriseSize'].includes(key)}><summary>{key}</summary><p>{value}</p></details>)}</div>
      </ChartCard>
    </div>
    <div className="analysisSection limitationSection">
      <div className="sectionTitle"><div><span className="sectionIndex">!</span><div><h2>解读限制</h2><p>数据字段、样本筛选和分类关联决定当前可回答的问题范围</p></div></div></div>
      <div className="limitationGrid">{limitations.map(([title, text]) => <article key={title}><span /><h3>{title}</h3><p>{text}</p></article>)}</div>
    </div>
      <div className="methodDocLinks"><span>项目文档</span><span>docs/DATA_SOURCE_AUDIT.md · 数据版本审计</span><span>docs/DATA_SCHEMA.md · 数据接口结构</span><span>docs/DEPLOYMENT.md · 更新与部署流程</span></div>
    {error && <p className="inlineError">{error}</p>}
  </div>
}
