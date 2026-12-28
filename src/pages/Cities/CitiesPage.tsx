import { Link, useLocation } from 'react-router'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { KpiCard } from '../../components/KpiCard'
import { PageTitle } from '../../components/PageTitle'
import { useFilteredStats } from '../../hooks/useFilteredStats'
import { horizontalBarOption } from '../../utils/charts'
import { COLORS } from '../../utils/constants'

export function CitiesPage() {
  const { data, loading, cityEntries, rows, filters, summary } = useFilteredStats()
  const location = useLocation()
  if (loading || !data) return <div className="analysisPage"><div className="pageLoading">观测数据载入中…</div></div>
  const activeByCity = new Map<string, number>()
  const industryByCity = new Map<string, Map<string, number>>()
  for (const row of rows) {
    if (['存续', '在业', '开业', '正常'].includes(row.status)) activeByCity.set(row.city, (activeByCity.get(row.city) ?? 0) + row.count)
    const categories = industryByCity.get(row.city) ?? new Map<string, number>()
    categories.set(row.industry1, (categories.get(row.industry1) ?? 0) + row.count)
    industryByCity.set(row.city, categories)
  }
  const sortedCities = cityEntries.filter((item) => item.count > 0)
  const option = horizontalBarOption(sortedCities.map((item) => item.city.replace(/市$/, '')), sortedCities.map((item) => item.count), sortedCities.map((_, index) => COLORS.cities[index % COLORS.cities.length]))
  const query = location.search
  const labelCoverage = data.industry.classification.labelCoverage
  const labeledCount = labelCoverage?.labeledEnterprises ?? 0
  const exactCount = labelCoverage?.looseLabeledEnterprises ?? 0
  const exactShare = labeledCount ? `${(exactCount / labeledCount * 100).toFixed(1)}%` : '—'

  return <div className="analysisPage">
    <PageTitle kicker="04 / CITY PROFILES" title="珠三角九市分析" description="使用统一的城市模板比较样本规模、当前登记状态、国民经济行业结构与年度登记队列。城市为来源企业的注册地址城市。" tag="九市并列比较" />
    <div className="kpiGrid compactKpis">
      <KpiCard label="筛选后样本记录" value={summary.total.toLocaleString('zh-CN')} detail={`${filters.yearFrom}—${filters.yearTo} 年`} />
      <KpiCard label="当前城市筛选" value={filters.city === 'all' ? '九市合计' : filters.city.replace(/市$/, '')} detail="登记城市口径" accent="teal" />
      <KpiCard label="当前存续 / 在业" value={[...activeByCity.values()].reduce((sum, value) => sum + value, 0).toLocaleString('zh-CN')} detail="选定年份企业的当前状态" accent="violet" />
      <KpiCard label="国标分类关联覆盖" value={data.industry.taxonomyAssignmentsAvailable ? `${((labelCoverage?.coverage ?? 0) * 100).toFixed(1)}%` : '待接入'} detail={`宽口径 ${labeledCount.toLocaleString('zh-CN')} 家 · 官方精确对应 ${exactShare}`} accent="amber" />
    </div>
    <ChartCard title="九市企业样本记录排名" eyebrow="CITY COMPARISON" note={`${filters.yearFrom}—${filters.yearTo} · 按全局行业、状态和资本筛选结果统计`} className="citiesRanking">
      <Chart option={option} ariaLabel="九市企业样本记录比较" />
    </ChartCard>
    <div className="cityCardGrid">{data.cities.cityOrder.filter((city) => filters.city === 'all' || filters.city === city).map((city) => {
      const index = data.cities.cityOrder.indexOf(city)
      const count = cityEntries.find((item) => item.city === city)?.count ?? 0
      const active = activeByCity.get(city) ?? 0
      const industries = [...(industryByCity.get(city)?.entries() ?? [])].sort((a, b) => b[1] - a[1]).slice(0, 3)
      return <Link className="citySummaryCard" to={`/cities/${encodeURIComponent(city)}${query}`} key={city}>
        <div className="citySummaryTop"><span className="cityIndex">0{index + 1}</span><span className="cityDot" style={{ background: COLORS.cities[index] }} /><strong>{city}</strong><b>↗</b></div>
        <div className="citySummaryMetric"><strong>{count.toLocaleString('zh-CN')}</strong><small>条研究期记录</small></div>
        <div className="citySummarySplit"><span>当前存续 / 在业</span><b>{active.toLocaleString('zh-CN')}</b></div>
        <div className="cityIndustryPreview"><small>国民经济一级行业 · 当前筛选</small>{industries.length ? industries.map(([name, value]) => <div key={name}><span>{name}</span><b>{value.toLocaleString('zh-CN')}</b></div>) : <p>暂无可用行业记录</p>}</div>
      </Link>
    })}</div>
    <div className="cityCompareFoot"><span>年度图表以当前数据库中各企业的注册年份分组。</span><Link to={`/industry${query}`}>查看分类字段口径 →</Link></div>
  </div>
}
