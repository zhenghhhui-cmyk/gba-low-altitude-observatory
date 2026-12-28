import { Link, useLocation, useNavigate } from 'react-router'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { KpiCard } from '../../components/KpiCard'
import { Notice } from '../../components/Notice'
import { useFilteredStats } from '../../hooks/useFilteredStats'
import { annualLineOption, horizontalBarOption } from '../../utils/charts'
import { COLORS } from '../../utils/constants'
import { formatCount } from '../../services/filters'

const modules = [
  { to: '/evolution', index: '01', title: '年度演化', text: '样本规模的时间变化、年际增速与累计样本曲线。' },
  { to: '/spatial', index: '02', title: '空间格局', text: '以九市登记地数据比较城市规模和结构。' },
  { to: '/industry', index: '03', title: '产业结构', text: '浏览国家低空经济分类目录和可用行业字段。' },
  { to: '/cities', index: '04', title: '九市分析', text: '逐市查看年度分布、登记属性和行业构成。' },
  { to: '/enterprises', index: '05', title: '企业检索', text: '本地预览、组合筛选并导出经过白名单控制的字段。' },
  { to: '/methodology', index: '06', title: '研究方法', text: '核对数据版本、统计口径、质量检查和限制。' },
]

export function HomePage() {
  const { data, loading, annualYears, annualValues, cityEntries, summary, activeCount, params, filters } = useFilteredStats()
  const navigate = useNavigate()
  const location = useLocation()
  if (loading || !data) return <div className="homePage"><div className="pageLoading">观测数据载入中…</div></div>
  const sortedCities = cityEntries.filter((item) => item.count > 0)
  const topIndustries = [...summary.industries.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7)
  const industryOption = horizontalBarOption(topIndustries.map(([name]) => name), topIndustries.map(([, count]) => count), undefined, true)
  const cityOption = horizontalBarOption(sortedCities.map(({ city }) => city.replace(/市$/, '')), sortedCities.map(({ count }) => count), sortedCities.map((_, index) => COLORS.cities[index % COLORS.cities.length]), true)
  const trendOption = annualLineOption(annualYears, annualValues, true)
  const activeShare = summary.total ? `${(activeCount / summary.total * 100).toFixed(1)}%` : '—'
  const query = params.toString()
  const linkTo = (path: string) => `${path}${query ? `?${query}` : ''}`
  const labelCoverage = data.industry.classification.labelCoverage
  const labeledCount = labelCoverage?.labeledEnterprises ?? 0
  const exactCount = labelCoverage?.looseLabeledEnterprises ?? 0
  const exactShare = labeledCount ? `${(exactCount / labeledCount * 100).toFixed(1)}%` : '—'
  const excludedCount = data.overview.excludedInScope?.count ?? 0

  return <div className="homePage">
    <section className="homeHero">
      <div className="heroGrid" />
      <div className="heroOrb heroOrbA" /><div className="heroOrb heroOrbB" />
      <div className="heroContent">
        <div className="heroKicker"><span /> RESEARCH OBSERVATORY <i /> PEARL RIVER DELTA</div>
        <h1>PRD 珠三角<br /><em>Pearl River Delta</em></h1>
        <p className="heroChinese">粤港澳大湾区低空经济产业观测平台</p>
        <p className="heroDescription">以企业登记记录为观测入口，追踪珠三角九市低空经济相关企业样本的时间演化、城市分布与产业结构。</p>
        <div className="heroMetaRow"><span><b>研究期</b> 2000—2025</span><span><b>研究对象</b> 珠三角九市</span><span><b>数据快照</b> {data.metadata.sourceFileLastModified.slice(0, 10)}</span></div>
        <div className="heroActions"><Link className="primaryButton" to={linkTo('/evolution')}>进入产业分析 <span>↗</span></Link><Link className="textButton" to={linkTo('/methodology')}>查看数据口径 <span>→</span></Link></div>
      </div>
      <div className="heroCoverageCard">
        <div className="coverageTop"><div className="coveragePulse" /><span>OBSERVATION AREA</span><small>PRD · 9 CITIES</small></div>
        <div className="cityOrbit" aria-label="珠三角九市名单">
          {data.cities.cityOrder.map((city, index) => <button key={city} className={`orbitCity orbitCity${index + 1}`} onClick={() => navigate(`/cities/${encodeURIComponent(city)}${location.search}`)}><i />{city.replace(/市$/, '')}</button>)}
          <div className="orbitCore"><strong>PRD</strong><span>DELTA</span></div>
        </div>
        <div className="coverageBottom"><span>九市入口示意 · 非地理坐标</span><b>{data.metadata.mapBoundaryAvailable ? '九市边界已接入' : 'GeoJSON 待接入'}</b></div>
      </div>
    </section>

    <div className="homeBody">
      <Notice tone="dark" title="样本口径提示">
        当前数值描述九市企业候选数据库中注册年份为2000—2025年的九市主体（{formatCount(data.overview.studyPeriodCount)} 家纳入统计，另有 {formatCount(excludedCount)} 家分支机构/反低空玩具模型/非九市主体结构性排除）。数据库筛选标记尚无逐家业务证据核验表，年度曲线不代表全量工商注册或历史存量。
      </Notice>

      <section className="kpiGrid homeKpis" aria-label="核心观测指标">
        <KpiCard label="研究期企业记录" value={formatCount(summary.total)} detail={`${filters.yearFrom}—${filters.yearTo} 年 · 当前筛选口径`} accent="blue" />
        <KpiCard label="当前存续 / 在业" value={formatCount(activeCount)} detail={`${activeShare} · 当前状态快照，不作历史回推`} accent="teal" />
        <KpiCard label="城市覆盖" value={`${cityEntries.filter((item) => item.count > 0).length} / 9`} detail={filters.city === 'all' ? '珠三角九市' : `${filters.city}筛选结果`} accent="violet" />
        <KpiCard label="国标分类关联覆盖" value={data.industry.taxonomyAssignmentsAvailable ? `${((labelCoverage?.coverage ?? 0) * 100).toFixed(1)}%` : '待接入'} detail={`宽口径 ${formatCount(labeledCount)} 家（100%）· 官方精确对应 ${exactShare}`} accent="amber" />
      </section>

      <div className="homeSectionHeading"><div><span className="eyebrow">OBSERVED PATTERNS</span><h2>产业全景一览</h2></div><span className="sectionPeriod">筛选样本 · {filters.yearFrom}—{filters.yearTo}</span></div>
      <div className="homeChartGrid">
        <ChartCard className="darkChartCard homeTrendCard" eyebrow="01 / TIME SERIES" title="年度新增样本记录" note="按企业注册年份统计当前样本；悬停查看年度数量。">
          <Chart option={trendOption} ariaLabel="按注册年份统计的年度样本记录趋势" className="darkChart" />
        </ChartCard>
        <ChartCard className="darkChartCard" eyebrow="02 / CITY DISTRIBUTION" title="九市样本规模排名" note="城市点击后进入独立分析。">
          <Chart option={cityOption} ariaLabel="珠三角九市企业样本数量排名" className="darkChart" onClick={(index) => { const city = sortedCities[index]?.city; if (city) navigate(`/cities/${encodeURIComponent(city)}${location.search}`) }} />
        </ChartCard>
        <ChartCard className="darkChartCard" eyebrow="03 / SOURCE INDUSTRY FIELD" title="现有国民经济行业分布" note="使用数据库一级行业字段；不等同于低空经济国标分类。">
          <Chart option={industryOption} ariaLabel="样本国民经济一级行业分布" className="darkChart" />
        </ChartCard>
        <section className="darkTaxonomyCard">
          <div className="taxonomyCardHeading"><div><span className="eyebrow">04 / NATIONAL TAXONOMY</span><h3>低空经济国标目录</h3></div><span className="taxonomyStatus">目录已载入</span></div>
          <p>标签按企业分类成果3（宽口径）接入：九市主体 {formatCount(labeledCount)} 家全部获得至少一个官方 65 小类归类（100%），其中官方精确对应 {formatCount(exactCount)} 家（{exactShare}）为高可信子集；另有 {formatCount(excludedCount)} 家结构性排除主体不进入统计。</p>
          <div className="majorPreviewList">{data.industry.major.map((major) => <div key={major.code}><i style={{ background: major.color }} /><span>{major.name}</span><b>{formatCount(major.enterpriseCategoryPairs ?? 0)}</b></div>)}</div>
          <div className="taxonomyFoot"><span>{data.industry.taxonomy.middle.length} 个中类</span><span>{data.industry.taxonomy.minor.length} 个小类</span><span>{data.industry.classification.labelCoverage?.linkedMinors ?? 0} 个小类有命中</span></div>
          <Link to={linkTo('/industry')} className="taxonomyLink">浏览分类目录 <span>→</span></Link>
        </section>
      </div>

      <div className="homeSectionHeading modulesHeading"><div><span className="eyebrow">RESEARCH WORKSPACE</span><h2>从全景进入专题分析</h2></div><p>各模块共享当前城市、年份、行业和企业属性筛选条件。</p></div>
      <div className="moduleGrid">{modules.map((module) => <Link className="moduleCard" to={linkTo(module.to)} key={module.to}><span>{module.index}</span><div><h3>{module.title}<b>↗</b></h3><p>{module.text}</p></div></Link>)}</div>
      <div className="homeDataStamp"><span>DATA SNAPSHOT</span><strong>{data.metadata.sourceFileName}</strong><small>数据库记录 {formatCount(data.metadata.sourceRecordCount)} 条 · 公开页面只载入汇总数据</small></div>
    </div>
  </div>
}
