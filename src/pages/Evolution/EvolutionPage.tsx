import type { CSSProperties } from 'react'
import type { EChartsOption } from 'echarts'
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

  return <div className="analysisPage">
    <PageTitle kicker="01 / TIME SERIES" title="年度演化" description="观察九市企业候选样本按登记年份的变化。状态、资本和行业筛选应用于当前企业记录；当前状态不会被解释为历史状态。" tag="样本期 2000—2025" />
    <Notice tone="info" title="年度含义">
      年度数量是当前企业候选数据库中的注册年份分布，不代表全量工商年度新增注册，也不构成历史存量。当前筛选：{filters.city === 'all' ? '九市合计' : filters.city} · {filters.industry1 === 'all' ? '全部国民经济一级行业' : filters.industry1} · {filters.status === 'all' ? '全部当前状态' : filters.status}。
    </Notice>

    <div className="subnav"><a href="#scale">A. 总体规模</a><a href="#major">B. 四大业态</a><a href="#core">C. 核心与非核心</a><a href="#chain">D. 产业链</a></div>

    <section id="scale" className="analysisSection">
      <div className="sectionTitle"><div><span className="sectionIndex">A</span><div><h2>总体规模</h2><p>研究期内按注册年份统计的样本记录数量</p></div></div><span>{summary.total.toLocaleString('zh-CN')} 条当前筛选记录</span></div>
      <div className="twoChartGrid">
        <ChartCard title="年度新增样本记录" eyebrow="REGISTRATION YEAR COHORTS" note="柱高为当前候选库中该年注册记录数。">
          <Chart option={annualLineOption(annualYears, annualValues)} ariaLabel="年度新增样本记录" />
        </ChartCard>
        <ChartCard title="累计样本记录" eyebrow="CUMULATIVE OBSERVED COHORT" note="从所选年份区间起点累计；不代表历史企业存量。">
          <Chart option={cumulativeOption} ariaLabel="所选区间累计样本记录" />
        </ChartCard>
        <ChartCard title="年度同比变化" eyebrow="YEAR-OVER-YEAR CHANGE" note="与前一注册年份比较；上一年为零时不计算。">
          <Chart option={growthOption} ariaLabel="年度同比变化率" />
        </ChartCard>
      </div>
    </section>

    <section id="major" className="analysisSection">
      <div className="sectionTitle"><div><span className="sectionIndex">B</span><div><h2>四大业态演化</h2><p>低空经济国家统计分类的4大类、23中类、65小类</p></div></div><span>分类目录可浏览 · 当前企业计数待接入</span></div>
      <div className="majorColorRow">{major.map((item, index) => <div key={item.code} className="majorColorChip"><i style={{ background: item.color ?? COLORS.major[index] }} /><span>{item.name}</span><b>—</b></div>)}</div>
      <DataPending title="四大业态年度新增、结构占比与堆叠面积图" description="当前九市企业主表没有企业—65小类关联字段，无法将企业记录准确分配到国标业态。" details="接入匹配版本的企业与65小类关联表后，按唯一企业主体与多标签关联口径分别生成年度序列。" />
    </section>

    <section id="core" className="analysisSection">
      <div className="sectionTitle"><div><span className="sectionIndex">C</span><div><h2>核心与非核心产业演化</h2><p>沿用既有研究对核心产业小类的标记</p></div></div><span>36 个核心小类标签已载入</span></div>
      <DataPending title="核心 / 非核心年度变化" description="核心属性属于国标小类映射，不能从国民经济行业字段推断。当前没有企业小类关联记录。" details="当前计数显示为待接入，未归类企业不计入非核心。" />
    </section>

    <section id="chain" className="analysisSection">
      <div className="sectionTitle"><div><span className="sectionIndex">D</span><div><h2>产业链演化</h2><p>研究口径：上游20个、中游20个、下游25个小类</p></div></div><span>映射标签来自既有研究</span></div>
      <div className="chainStageGrid">{segments.map((segment, index) => <div className="chainStage" key={segment.name} style={{ '--stage-color': COLORS.chain[index] } as CSSProperties}><span>0{index + 1}</span><strong>{segment.name}</strong><b>{segment.minorCount} 个小类</b><small>企业计数待接入</small></div>)}</div>
      <DataPending compact title="产业链年度新增量与结构变化" description="需加载当前九市样本对应的企业—小类关联表。" />
    </section>
  </div>
}
