import { useEffect, useMemo } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { KpiCard } from '../../components/KpiCard'
import { PageTitle } from '../../components/PageTitle'
import { useFilteredStats } from '../../hooks/useFilteredStats'
import { filterBreakdown, summarizeRows } from '../../services/filters'
import { horizontalBarOption } from '../../utils/charts'
import { CITIES, CAPITAL_TIERS } from '../../utils/constants'

export function CityDetailPage() {
  const { city: routeCity = '' } = useParams()
  const routeCityName = decodeURIComponent(routeCity)
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const { data, loading, filters, annualYears } = useFilteredStats()
  const activeCity = filters.city !== 'all' ? filters.city : routeCityName
  useEffect(() => {
    if (filters.city === 'all' && CITIES.includes(routeCityName)) {
      const next = new URLSearchParams(searchParams)
      next.set('city', routeCityName)
      setSearchParams(next, { replace: true })
    }
  }, [filters.city, routeCityName, searchParams, setSearchParams])
  const cityRows = useMemo(() => data ? filterBreakdown(data.annual.breakdown, { ...filters, city: activeCity }) : [], [data, filters, activeCity])
  if (loading || !data) return <div className="analysisPage"><div className="pageLoading">观测数据载入中…</div></div>
  if (!CITIES.includes(activeCity)) return <div className="analysisPage"><PageTitle kicker="CITY PROFILE" title="未找到城市" description="请从九市列表中选择一个城市。" /><Link to="/cities">返回九市分析 →</Link></div>
  const summary = summarizeRows(cityRows)
  const annualValues = annualYears.map((year) => summary.annual.get(year) ?? 0)
  const statusRows = [...summary.statuses.entries()].sort((a, b) => b[1] - a[1])
  const capitalValues = CAPITAL_TIERS.map((label) => cityRows.reduce((total, row) => total + (row.capitalTier === label ? row.count : 0), 0))
  const industryRows = [...summary.industries.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
  const statusOption = horizontalBarOption(statusRows.map(([status]) => status), statusRows.map(([, count]) => count))
  const capitalOption = horizontalBarOption(CAPITAL_TIERS, capitalValues, undefined)
  const industryOption = horizontalBarOption(industryRows.map(([name]) => name), industryRows.map(([, count]) => count))
  const search = location.search

  function changeCity(city: string) {
    const next = new URLSearchParams(searchParams)
    next.set('city', city)
    setSearchParams(next, { replace: true })
  }

  return <div className="analysisPage">
    <div className="backLine"><Link to={`/cities${search}`}>← 九市并列比较</Link><span>城市独立档案</span></div>
    <PageTitle kicker="CITY PROFILE / REGISTRATION LOCATION" title={activeCity} description="城市样本记录、年度注册队列、当前登记状态、注册资本梯队和工商行业结构。企业当前状态不回推至历史年度。" tag="城市分析模板" />
    <div className="citySelector">{CITIES.map((city) => <button key={city} className={activeCity === city ? 'selected' : ''} onClick={() => changeCity(city)}>{city.replace(/市$/, '')}</button>)}</div>
    <div className="kpiGrid compactKpis">
      <KpiCard label="研究期企业记录" value={summary.total.toLocaleString('zh-CN')} detail={`${filters.yearFrom}—${filters.yearTo} 年`} />
      <KpiCard label="当前存续 / 在业" value={['存续', '在业', '开业', '正常'].reduce((sum, status) => sum + (summary.statuses.get(status) ?? 0), 0).toLocaleString('zh-CN')} detail="当前登记状态快照" accent="teal" />
      <KpiCard label="一级行业类别" value={String(summary.industries.size)} detail="来源国民经济行业字段" accent="violet" />
      <KpiCard label="低空国标类别关联" value={data.industry.taxonomyAssignmentsAvailable ? '已接入' : '未生成'} detail="九市汇总口径 · 不从工商行业字段推断" accent="amber" />
    </div>
    <div className="twoChartGrid cityDetailCharts">
      <ChartCard title="年度登记样本" eyebrow="REGISTRATION YEAR" note="显示当前企业数据库中的注册年份分布。"><Chart option={horizontalBarOption(annualYears.map(String), annualValues)} ariaLabel={`${activeCity}年度登记样本`} /></ChartCard>
      <ChartCard title="当前登记状态" eyebrow="CURRENT REGISTRY STATUS" note="筛选年份限定样本范围，状态值仍为当前快照。"><Chart option={statusOption} ariaLabel={`${activeCity}当前登记状态`} /></ChartCard>
      <ChartCard title="注册资本梯队" eyebrow="REGISTERED CAPITAL ONLY" note="梯队采用既有研究分组，注册资本不代表企业经营规模。"><Chart option={capitalOption} ariaLabel={`${activeCity}注册资本梯队`} /></ChartCard>
      <ChartCard title="国民经济一级行业" eyebrow="SOURCE INDUSTRY FIELD" note="与国家低空经济统计分类体系分开展示。"><Chart option={industryOption} ariaLabel={`${activeCity}国民经济一级行业分布`} /></ChartCard>
    </div>
    <div className="twoColumnNotes">
      <Link className="cityIndustryLink" to={`/industry?city=${encodeURIComponent(activeCity)}`}>
        <strong>核心 / 非核心及上中下游城市结构</strong>
        <span>低空国标分类已接入：查看 {activeCity} 的核心与非核心构成、产业链环节、四大业态与五维评价 →</span>
      </Link>
      <Link className="cityIndustryLink" to={`/industry?tab=scale&city=${encodeURIComponent(activeCity)}`}>
        <strong>企业规模与生命周期（{activeCity}）</strong>
        <span>已接入提供方原始规模标签、参保人数分组、登记年龄与当前状态；统计口径划型（国统字〔2017〕213号）仍因缺同年从业人员、营业收入、资产总额而不可判定（0 家），不用注册资本替代 →</span>
      </Link>
    </div>
  </div>
}
