import type { CSSProperties } from 'react'
import type { EChartsOption } from 'echarts'
import { Link } from 'react-router'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { DataPending } from '../../components/DataPending'
import { Notice } from '../../components/Notice'
import { PageTitle } from '../../components/PageTitle'
import { useFilteredStats } from '../../hooks/useFilteredStats'
import { filterBreakdown, summarizeRows } from '../../services/filters'
import { annualLineOption } from '../../utils/charts'
import { COLORS } from '../../utils/constants'

export function EvolutionPage() {
  const { data, loading, filters, annualYears, annualValues, summary } = useFilteredStats()
  if (loading || !data) return <div className="analysisPage"><div className="pageLoading">观测数据载入中…</div></div>
  const fullPeriod = summarizeRows(filterBreakdown(data.annual.breakdown, { ...filters, yearFrom: 2000, yearTo: 2025 }))
  const cumulative: number[] = []
  let running = 0
  for (const count of annualValues) { running += count; cumulative.push(running) }
  const growth = annualYears.map((year) => {
    const current = fullPeriod.annual.get(year) ?? 0
    const previous = fullPeriod.annual.get(year - 1) ?? 0
    return previous ? (current - previous) / previous : null
  })
  const growthOption: EChartsOption = {
    color: ['#7C64D5'],
    grid: { left: 48, right: 24, top: 26, bottom: 28, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (value) => value == null ? '—' : `${(Number(value) * 100).toFixed(1)}%` },
    xAxis: { type: 'category', data: annualYears, axisLabel: { color: '#607080' }, axisTick: { show: false }, axisLine: { lineStyle: { color: '#E5EBF0' } } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', formatter: (value: number) => `${(value * 100).toFixed(0)}%` }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: [{ type: 'bar', data: growth.map((value) => value == null ? null : value), barMaxWidth: 22, itemStyle: { borderRadius: [4, 4, 0, 0] } }],
  }
  const cumulativeOption = annualLineOption(annualYears, cumulative)
  const major = data.industry.taxonomy.major
  const segments = data.chain.segments
  const annualMajor = data.industry.annualMajor
  const labelCoverage = data.industry.classification.labelCoverage
  const coreCount = data.industry.core.enterpriseCount ?? 0
  const nonCoreCount = data.industry.nonCore.enterpriseCount ?? 0
  const exactCount = labelCoverage?.looseLabeledEnterprises ?? 0
  const exactShare = labelCoverage?.labeledEnterprises ? `${(exactCount / labelCoverage.labeledEnterprises * 100).toFixed(1)}%` : '—'
  const excludedCount = data.overview.excludedInScope?.count ?? 0
  const majorYearOption: EChartsOption | null = annualMajor ? {
    color: major.map((item) => item.color ?? '#1687E8'),
    grid: { left: 46, right: 22, top: 40, bottom: 30, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (value) => Number(value).toLocaleString('zh-CN') },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 9 }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: annualYears, axisLabel: { color: '#607080' }, axisTick: { show: false }, axisLine: { lineStyle: { color: '#E5EBF0' } } },
    yAxis: { type: 'value', min: 0, axisLabel: { color: '#607080', formatter: (value: number) => value.toLocaleString('zh-CN') }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: major.map((item) => ({
      name: item.name,
      type: 'line',
      smooth: 0.24,
      symbol: 'circle',
      symbolSize: 4,
      data: annualYears.map((year) => annualMajor[item.code]?.find((row) => row.year === year)?.count ?? 0),
    })),
  } : null

  return <div className="analysisPage">
    <PageTitle kicker="01 / TIME SERIES" title="年度演化" description="观察九市企业候选样本按登记年份的变化。状态、资本和行业筛选应用于当前企业记录；当前状态不会被解释为历史状态。" tag="样本期 2000—2025" />
    <Notice tone="info" title="年度含义">
      年度数量是当前企业候选数据库中的注册年份分布，不代表全量工商年度新增注册，也不构成历史存量。当前筛选：{filters.city === 'all' ? '九市合计' : filters.city} · {filters.industry1 === 'all' ? '全部国民经济一级行业' : filters.industry1} · {filters.status === 'all' ? '全部当前状态' : filters.status}。
      四大业态年度序列为全样本口径，不随顶部筛选变化。
    </Notice>

    <div className="subnav"><a href="#scale">A. 总体规模</a><a href="#major">B. 四大业态</a><a href="#core">C. 核心与非核心</a><a href="#chain">D. 产业链</a></div>

    <section id="scale" className="analysisSection">
      <div className="sectionTitle"><div><span className="sectionIndex">A</span><div><h2>总体规模</h2><p>研究期内按注册年份统计的样本记录数量</p></div></div><span>{summary.total.toLocaleString('zh-CN')} 条当前筛选记录</span></div>
      <div className="twoChartGrid">
        <ChartCard title="逐年新增样本记录" eyebrow="REGISTRATION YEAR COHORTS" note="柱高为当前候选库中该年注册记录数，按注册年份逐年新增。">
          <Chart option={annualLineOption(annualYears, annualValues)} ariaLabel="年度新增样本记录" />
        </ChartCard>
        <ChartCard title="累计总量样本记录" eyebrow="CUMULATIVE OBSERVED COHORT" note="自所选年份区间起点累计至该年（注册队列累计）；不代表历史存续企业存量。">
          <Chart option={cumulativeOption} ariaLabel="所选区间累计样本记录" />
        </ChartCard>
        <ChartCard title="年度同比变化" eyebrow="YEAR-OVER-YEAR CHANGE" note="与前一注册年份比较；上一年为零时不计算。">
          <Chart option={growthOption} ariaLabel="年度同比变化率" />
        </ChartCard>
      </div>
    </section>

    <section id="major" className="analysisSection">
      <div className="sectionTitle"><div><span className="sectionIndex">B</span><div><h2>四大业态演化</h2><p>低空经济国家统计分类的4大类、23中类、65小类</p></div></div><span>企业标签已接入 · 全样本口径</span></div>
      <div className="majorColorRow">{major.map((item, index) => <div key={item.code} className="majorColorChip"><i style={{ background: item.color ?? COLORS.major[index] }} /><span>{item.name}</span><b>{data.industry.major.find((node) => node.code === item.code)?.enterpriseCategoryPairs?.toLocaleString('zh-CN') ?? '—'}</b></div>)}</div>
      {majorYearOption
        ? <><ChartCard title="四大业态逐年新增已分类企业数" eyebrow="MAJOR BY REGISTRATION YEAR" note="按注册年份统计的已分类企业当年新增数；同一企业跨大类时在各系列分别计入，四条线之和大于已分类企业数。"><Chart option={majorYearOption} ariaLabel="四大业态逐年新增已分类企业数" /></ChartCard>
          <p className="inlineDataNote">四大业态的逐年新增与累计总量并排图、九市拆分见 <Link to="/industry#major">产业结构页 · 四大业态</Link>。</p></>
        : <DataPending title="四大业态年度序列不可用" description="当前数据包未生成按注册年份拆分的业态序列，请重新运行数据构建脚本。" />}
    </section>

    <section id="core" className="analysisSection">
      <div className="sectionTitle"><div><span className="sectionIndex">C</span><div><h2>核心与非核心产业</h2><p>按「宽口径_核心属性」标签互斥划分</p></div></div><span>{coreCount.toLocaleString('zh-CN')} 家核心 / {nonCoreCount.toLocaleString('zh-CN')} 家非核心</span></div>
      <div className="chainStageGrid">
        <div className="chainStage" style={{ '--stage-color': '#0B9F92' } as CSSProperties}><span>01</span><strong>核心产业</strong><b>36 个核心小类</b><small>覆盖 {((data.industry.core.shareOfLabeled ?? data.industry.core.coverage ?? 0) * 100).toFixed(1)}% 的已分类企业</small></div>
        <div className="chainStage" style={{ '--stage-color': '#8794A8' } as CSSProperties}><span>02</span><strong>非核心产业</strong><b>29 个非核心小类</b><small>按宽口径_核心属性标签，与核心产业互斥</small></div>
        <div className="chainStage" style={{ '--stage-color': '#C3CCD4' } as CSSProperties}><span>03</span><strong>宽口径闭合</strong><b>{((labelCoverage?.labeledEnterprises ?? 0)).toLocaleString('zh-CN')} 家已分类</b><small>核心 + 非核心合计等于已分类企业，另有 {excludedCount} 家结构性排除</small></div>
      </div>
      <p className="inlineDataNote">核心与非核心按「宽口径_核心属性」标签互斥划分：{coreCount.toLocaleString('zh-CN')} + {nonCoreCount.toLocaleString('zh-CN')} = {(coreCount + nonCoreCount).toLocaleString('zh-CN')} 家已分类企业，无交集；宽口径 100% 覆盖九市纳入统计主体，官方精确对应为 {exactCount.toLocaleString('zh-CN')} 家（{exactShare}）。逐年新增与累计总量并排图见 <Link to="/industry#core">产业结构页 · 核心与非核心</Link>。</p>
    </section>

    <section id="chain" className="analysisSection">
      <div className="sectionTitle"><div><span className="sectionIndex">D</span><div><h2>产业链演化</h2><p>研究口径：上游24个、中游12个、下游12个、横向支撑17个小类</p></div></div><span>映射标签来自企业分类成果3</span></div>
      <div className="chainStageGrid">{segments.map((segment, index) => <div className="chainStage" key={segment.name} style={{ '--stage-color': COLORS.chain[index] } as CSSProperties}><span>0{index + 1}</span><strong>{segment.name}</strong><b>{segment.minorCount} 个小类</b><small>{segment.enterpriseCount?.toLocaleString('zh-CN') ?? '—'} 家主营企业 · 占已分类企业 {((segment.shareOfLabeled ?? 0) * 100).toFixed(1)}%</small></div>)}</div>
      <p className="inlineDataNote">产业链按主营链位（宽口径_产业链位置）唯一归属：上游／中游／下游／横向支撑四段互斥，合计等于已分类企业数；同一企业可命中多个小类，涉及链位（多标签）与逐年新增 / 累计总量并排图见 <Link to="/industry#chain">产业结构页 · 产业链结构</Link>。</p>
    </section>
  </div>
}
