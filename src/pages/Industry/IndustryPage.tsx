import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { KpiCard } from '../../components/KpiCard'
import { Notice } from '../../components/Notice'
import { PageTitle } from '../../components/PageTitle'
import { useFilteredStats } from '../../hooks/useFilteredStats'
import { horizontalBarOption, stackedBarsOption } from '../../utils/charts'
import { COLORS } from '../../utils/constants'

const COUNT = new Intl.NumberFormat('zh-CN')
const pct = (value: number | null | undefined, digits = 1) => value == null ? '—' : `${(value * 100).toFixed(digits)}%`
const CONFIDENCE_LABELS = ['高', '中', '低', '待判定']
const CONFIDENCE_COLORS = ['#0B9F92', '#4E8FCB', '#E0A33C', '#B9C4CE']

export function IndustryPage() {
  const { data, loading, summary, filters } = useFilteredStats()
  const [majorCode, setMajorCode] = useState('all')
  const [search, setSearch] = useState('')
  const selectedNodes = useMemo(() => (data?.industry.minor ?? []).filter((node) =>
    (majorCode === 'all' || node.majorCode === majorCode)
    && (!search || `${node.code} ${node.name} ${node.middleName} ${node.majorName}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())),
  ), [data?.industry.minor, majorCode, search])
  if (loading || !data) return <div className="analysisPage"><div className="pageLoading">观测数据载入中…</div></div>

  const industry = data.industry
  const classification = industry.classification
  const coverage = classification.labelCoverage
  const labeled = coverage?.labeledEnterprises ?? 0
  const pending = coverage?.pendingEnterprises ?? 0
  const coreCount = industry.core.enterpriseCount ?? 0
  const nonCoreCount = industry.nonCore.enterpriseCount ?? 0
  const overlapCount = Math.max(coreCount + nonCoreCount - labeled, 0)
  const coreOnlyShare = labeled ? (coreCount - overlapCount) / labeled : 0
  const bothShare = labeled ? overlapCount / labeled : 0
  const nonCoreOnlyShare = labeled ? (nonCoreCount - overlapCount) / labeled : 0

  const majors = [...industry.major].sort((left, right) => (right.enterpriseCategoryPairs ?? 0) - (left.enterpriseCategoryPairs ?? 0))
  const rankedMinors = [...industry.minor]
    .filter((node) => (node.enterpriseCount ?? 0) > 0)
    .sort((left, right) => (right.enterpriseCount ?? 0) - (left.enterpriseCount ?? 0))
  const unlinkedMinors = industry.minor.length - rankedMinors.length

  const nationalIndustry = [...summary.industries.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
  const nationalOption = horizontalBarOption(nationalIndustry.map(([name]) => name), nationalIndustry.map(([, count]) => count))

  const treemapData = industry.major.map((major) => {
    const children = industry.middle.filter((middle) => middle.majorCode === major.code).map((middle) => {
      const minors = industry.minor.filter((minor) => minor.middleCode === middle.code && (minor.enterpriseCount ?? 0) > 0)
      const total = minors.reduce((sum, minor) => sum + (minor.enterpriseCount ?? 0), 0)
      return { name: middle.name, value: total, children: minors.map((minor) => ({ name: minor.name, value: minor.enterpriseCount ?? 0 })) }
    }).filter((node) => node.value > 0)
    return { name: major.name, value: children.reduce((sum, node) => sum + node.value, 0), itemStyle: { color: major.color }, children }
  }).filter((node) => node.value > 0)
  const treemapOption: EChartsOption = {
    tooltip: { formatter: (params: any) => `${params.name}<br/>${COUNT.format(params.value ?? 0)} 家企业标签` },
    series: [{
      type: 'treemap',
      roam: false,
      breadcrumb: { show: false },
      leafDepth: 1,
      nodeClick: 'zoomToNode',
      label: { show: true, formatter: '{b}', fontSize: 10, lineHeight: 14, color: '#fff', overflow: 'break' },
      upperLabel: { show: true, height: 18, color: '#fff', fontSize: 9 },
      itemStyle: { borderColor: '#fff', borderWidth: 1, gapWidth: 1 },
      data: treemapData,
    }],
  }

  const topMinors = rankedMinors.slice(0, 10)
  const minorRankOption: EChartsOption = {
    grid: { left: 6, right: 40, top: 8, bottom: 16, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => Number(value).toLocaleString('zh-CN') },
    xAxis: {
      type: 'value',
      splitNumber: 3,
      axisLabel: {
        color: '#607080',
        fontSize: 8,
        formatter: (value: number) => value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${value}`,
      },
      splitLine: { lineStyle: { color: '#E8EDF2' } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: [...topMinors].reverse().map((node) => node.name),
      axisLabel: { color: '#607080', fontSize: 8, width: 148, overflow: 'truncate' },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [{
      type: 'bar',
      barMaxWidth: 14,
      data: [...topMinors].reverse().map((node) => ({
        value: node.enterpriseCount ?? 0,
        itemStyle: { color: industry.major.find((major) => major.code === node.majorCode)?.color ?? '#1687E8', borderRadius: [0, 4, 4, 0] },
      })),
      label: { show: true, position: 'right', color: '#607080', fontSize: 8, formatter: (params: any) => Number(params.value).toLocaleString('zh-CN') },
    }],
  }

  const chainSegments = data.chain.segments
  const chainTotal = chainSegments.reduce((sum, segment) => sum + (segment.enterpriseCount ?? 0), 0)
  const chainCityOption = stackedBarsOption(
    data.cities.cityOrder,
    chainSegments.map((segment, index) => ({
      name: segment.name,
      color: COLORS.chain[index],
      data: data.cities.cityOrder.map((city) => data.chain.byCity?.[city]?.[segment.name] ?? 0),
    })),
  )

  const cityMajorOption = stackedBarsOption(
    data.cities.cityOrder,
    [...majors].sort((left, right) => (left.code ?? '').localeCompare(right.code ?? '')).map((major) => ({
      name: major.name,
      color: major.color ?? '#1687E8',
      data: data.cities.cityOrder.map((city) => industry.cityMajor?.[city]?.[major.code] ?? 0),
    })),
  )

  const confidence = coverage?.confidence ?? null
  const lateralCount = industry.taxonomy.minor.filter((node) => node.lateralSupport).length

  const annualLabeled = industry.annualLabeled ?? []
  const annualYears = annualLabeled.map((row) => row.year)
  const labeledByYear = new Map(annualLabeled.map((row) => [row.year, row]))
  const majorSeries = [...majors].sort((left, right) => (left.code ?? '').localeCompare(right.code ?? ''))
  const majorAnnualOption: EChartsOption = {
    color: [...majorSeries.map((major) => major.color ?? '#1687E8'), '#1F2A36'],
    grid: { left: 44, right: 20, top: 34, bottom: 30, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any) => {
        const rows = Array.isArray(params) ? params : [params]
        const year = rows[0]?.axisValue
        const labeledRow = labeledByYear.get(Number(year))
        const pairs = rows.filter((row: any) => row.seriesType === 'bar').reduce((sum: number, row: any) => sum + Number(row.value ?? 0), 0)
        const head = `<b>${year} 年</b>`
        const body = rows.map((row: any) => `${row.marker}${row.seriesName}：${COUNT.format(row.value ?? 0)}`).join('<br/>')
        const gap = pairs - (labeledRow?.labeled ?? 0)
        return `${head}<br/>${body}<br/><span style="color:#607080">大类标签合计 ${COUNT.format(pairs)}，比该年有标签企业数多 ${COUNT.format(gap)}（多标签）</span>`
      },
    },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: annualYears, axisLabel: { color: '#607080', fontSize: 9, interval: 4 }, axisLine: { lineStyle: { color: '#E8EDF2' } }, axisTick: { show: false } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 9 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: [
      ...majorSeries.map((major) => ({
        name: major.name,
        type: 'bar' as const,
        stack: 'major',
        barMaxWidth: 18,
        data: annualYears.map((year) => industry.annualMajor?.[major.code]?.find((point) => point.year === year)?.count ?? 0),
      })),
      {
        name: '该年有标签企业',
        type: 'line' as const,
        smooth: 0.25,
        symbol: 'circle',
        symbolSize: 4,
        lineStyle: { width: 2, type: 'dashed' as const },
        itemStyle: { color: '#1F2A36' },
        data: annualYears.map((year) => labeledByYear.get(year)?.labeled ?? 0),
      },
    ],
  }

  const coreAnnual = industry.annualCore
  const coreAnnualOption: EChartsOption = {
    color: ['#0B9F92', '#8794A8', '#9FB8AE', '#C8A24A'],
    grid: { left: 44, right: 20, top: 34, bottom: 30, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (value) => Number(value).toLocaleString('zh-CN') },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', boundaryGap: false, data: annualYears, axisLabel: { color: '#607080', fontSize: 9, interval: 4 }, axisLine: { lineStyle: { color: '#E8EDF2' } }, axisTick: { show: false } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 9 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: [
      { name: '核心产业', type: 'line', smooth: 0.25, symbol: 'circle', symbolSize: 4, lineStyle: { width: 2.4 }, data: annualYears.map((year) => coreAnnual?.core.find((point) => point.year === year)?.count ?? 0) },
      { name: '非核心关联', type: 'line', smooth: 0.25, symbol: 'circle', symbolSize: 4, lineStyle: { width: 2.4 }, data: annualYears.map((year) => coreAnnual?.nonCore.find((point) => point.year === year)?.count ?? 0) },
      { name: '两类都命中', type: 'line', smooth: 0.25, symbol: 'circle', symbolSize: 3, lineStyle: { width: 1.6, type: 'dotted' }, data: annualYears.map((year) => coreAnnual?.both.find((point) => point.year === year)?.count ?? 0) },
    ],
  }

  const chainAnnualOption: EChartsOption = {
    color: [...COLORS.chain, '#1F2A36'],
    grid: { left: 44, right: 20, top: 34, bottom: 30, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any) => {
        const rows = Array.isArray(params) ? params : [params]
        const labeledCount = labeledByYear.get(Number(rows[0]?.axisValue))?.labeled ?? 0
        return `<b>${rows[0]?.axisValue} 年</b><br/>${rows.map((row: any) => `${row.marker}${row.seriesName}：${COUNT.format(row.value ?? 0)}`).join('<br/>')}<br/><span style="color:#607080">该年有标签企业 ${COUNT.format(labeledCount)}，同一企业可跨环节重复计入</span>`
      },
    },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: annualYears, axisLabel: { color: '#607080', fontSize: 9, interval: 4 }, axisLine: { lineStyle: { color: '#E8EDF2' } }, axisTick: { show: false } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 9 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: [
      ...(['上游', '中游', '下游'] as const).map((chain) => ({
        name: chain,
        type: 'bar' as const,
        stack: 'chain',
        barMaxWidth: 18,
        data: annualYears.map((year) => industry.annualChain?.[chain]?.find((point) => point.year === year)?.count ?? 0),
      })),
      {
        name: '该年有标签企业',
        type: 'line' as const,
        smooth: 0.25,
        symbol: 'circle',
        symbolSize: 4,
        lineStyle: { width: 2, type: 'dashed' as const },
        itemStyle: { color: '#1F2A36' },
        data: annualYears.map((year) => labeledByYear.get(year)?.labeled ?? 0),
      },
    ],
  }

  const cityOrder = data.cities.cityOrder
  const cityYearLabeled = industry.cityYearLabeled
  const cityAnnualOption: EChartsOption = {
    color: COLORS.cities,
    grid: { left: 44, right: 16, top: 40, bottom: 30, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (value) => Number(value).toLocaleString('zh-CN') },
    legend: { top: 0, type: 'scroll', textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10, pageIconSize: 9, pageTextStyle: { color: '#607080', fontSize: 9 } },
    xAxis: { type: 'category', boundaryGap: false, data: annualYears, axisLabel: { color: '#607080', fontSize: 9, interval: 4 }, axisLine: { lineStyle: { color: '#E8EDF2' } }, axisTick: { show: false } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 9 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: cityOrder.map((city, index) => ({
      name: city,
      type: 'line' as const,
      smooth: 0.25,
      symbol: 'none',
      lineStyle: { width: 2, color: COLORS.cities[index] },
      emphasis: { focus: 'series' as const },
      data: annualYears.map((year) => cityYearLabeled?.[city]?.find((point) => point.year === year)?.labeled ?? 0),
    })),
  }

  const heatCells: Array<[number, number, number]> = []
  let heatMax = 0
  cityOrder.forEach((city, cityIndex) => {
    annualYears.forEach((year, yearIndex) => {
      const value = cityYearLabeled?.[city]?.find((point) => point.year === year)?.labeled ?? 0
      heatMax = Math.max(heatMax, value)
      heatCells.push([yearIndex, cityIndex, value])
    })
  })
  const cityYearHeatOption: EChartsOption = {
    grid: { left: 52, right: 22, top: 32, bottom: 56, containLabel: true },
    tooltip: {
      formatter: (params: any) => {
        const [yearIndex, cityIndex] = params.value as [number, number, number]
        const city = cityOrder[cityIndex]
        const row = cityYearLabeled?.[city]?.[yearIndex]
        const rate = row && row.total ? row.labeled / row.total : 0
        return `<b>${city} · ${annualYears[yearIndex]} 年</b><br/>有标签企业：${COUNT.format(row?.labeled ?? 0)}<br/>该年该市样本：${COUNT.format(row?.total ?? 0)}<br/>有标签率：${pct(rate)}`
      },
    },
    xAxis: { type: 'category', data: annualYears, splitArea: { show: false }, axisLabel: { color: '#607080', fontSize: 9, interval: 3 }, axisLine: { lineStyle: { color: '#E8EDF2' } }, axisTick: { show: false } },
    yAxis: { type: 'category', data: cityOrder, splitArea: { show: false }, axisLabel: { color: '#607080', fontSize: 9 }, axisLine: { show: false }, axisTick: { show: false } },
    visualMap: {
      type: 'piecewise',
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      itemWidth: 9,
      itemHeight: 11,
      itemGap: 5,
      textStyle: { color: '#607080', fontSize: 9 },
      pieces: [
        { min: 200, label: '200+', color: '#0A5F58' },
        { min: 100, max: 199, label: '100–199', color: '#0B9F92' },
        { min: 50, max: 99, label: '50–99', color: '#57B3A6' },
        { min: 10, max: 49, label: '10–49', color: '#9CD2C9' },
        { min: 1, max: 9, label: '1–9', color: '#D8EAE6' },
        { min: 0, max: 0, label: '0', color: '#EFF3F6' },
      ],
    },
    series: [{
      type: 'heatmap',
      data: heatCells,
      itemStyle: { borderColor: '#fff', borderWidth: 1 },
      emphasis: { itemStyle: { borderColor: '#1F2A36', borderWidth: 1 } },
    }],
  }

  return <div className="analysisPage">
    <PageTitle
      kicker="03 / INDUSTRIAL STRUCTURE"
      title="产业结构分析"
      description="国家低空经济统计分类已与企业记录接通：4 大类、23 中类、65 小类。标签按经营范围规则匹配生成，近八成样本尚未获得可靠标签，因此分类计数只描述有标签企业，不把未分类企业归入非核心产业。"
      tag="4 大类 · 23 中类 · 65 小类"
    />
    <Notice tone="info" title="分类口径与覆盖">
      分类标准为《低空经济及其核心产业统计分类（试行）》（发改低空〔2025〕1676号）；企业标签来自 <strong>{classification.sourceFolder ? `${classification.sourceFolder} / ` : ''}{classification.source ?? '企业分类映射成果'}</strong> 的规则匹配，只使用经营范围中可识别的产品与业务活动作为证据。
      研究期 {COUNT.format(labeled + pending)} 家企业中，<strong>{COUNT.format(labeled)} 家（{pct(coverage?.coverage)}）</strong>获得至少一个小类标签，{COUNT.format(pending)} 家仍待判定。
      A—D、F 与分类目录为<strong>全样本口径</strong>，不随顶部城市与年份筛选变化；A、B、C 段的年度走势按注册年份、F 段按注册城市与注册年份直接切分全样本，顶部筛选仅作用于 E 段国民经济行业图。
    </Notice>

    <div className="subnav"><a href="#major">A. 四大业态</a><a href="#core">B. 核心与非核心</a><a href="#chain">C. 产业链</a><a href="#confidence">D. 置信度</a><a href="#source">E. 国民经济行业</a><a href="#city">F. 城市与年度</a><a href="#taxonomy">G. 分类目录</a></div>

    <section className="kpiGrid industryKpis" aria-label="分类覆盖指标">
      <KpiCard label="有标签企业" value={COUNT.format(labeled)} detail={`${pct(coverage?.coverage)} 的研究期样本`} accent="teal" />
      <KpiCard label="待判定企业" value={COUNT.format(pending)} detail="无可靠小类证据，不默认归类" accent="amber" />
      <KpiCard label="小类命中" value={`${coverage?.linkedMinors ?? 0} / ${coverage?.catalogMinors ?? 65}`} detail={`${unlinkedMinors} 个小类本轮无企业命中`} accent="blue" />
      <KpiCard label="人均标签数" value={coverage?.averageLabelsPerLabeled?.toFixed(2) ?? '—'} detail="多标签主体按唯一企业去重" accent="violet" />
    </section>

    <div className="analysisSection" id="major">
      <div className="sectionTitle"><div><span className="sectionIndex">A</span><div><h2>国标四大业态</h2><p>按企业去重计数，一家企业可同时落入多个大类</p></div></div><span>{COUNT.format(labeled)} 家口径</span></div>
      <div className="majorDirectoryGrid">{majors.map((major, index) => <article className="majorDirectoryCard" key={major.code} style={{ '--major-color': major.color ?? COLORS.major[index] } as CSSProperties}>
        <div className="majorDirectoryTop"><span>{major.code}</span><b>{COUNT.format(major.enterpriseCategoryPairs ?? 0)}</b></div>
        <h3>{major.name}</h3>
        <div className="majorShareTrack"><i style={{ width: `${Math.min((major.shareOfLabeled ?? 0) * 100, 100)}%`, background: major.color ?? COLORS.major[index] }} /></div>
        <div className="majorDirectoryFoot"><span>占有标签企业 {pct(major.shareOfLabeled)}</span><span>{industry.middle.filter((node) => node.majorCode === major.code).length} 中类 · {industry.minor.filter((node) => node.majorCode === major.code).length} 小类</span></div>
      </article>)}</div>
      <div className="twoChartGrid taxonomyCharts">
        <ChartCard title="国标分类树状图" eyebrow="TAXONOMY TREEMAP" note={`显示 4 个大类；点击大类逐层下钻到中类、小类，面积为企业标签数。`}>
          <Chart option={treemapOption} ariaLabel="低空经济国家分类树状图" className="taxonomyTreemap" />
        </ChartCard>
        <ChartCard title="小类命中排名" eyebrow="TOP MINOR CATEGORIES" note="取标签企业数前 10 的小类；颜色对应所属大类。">
          <Chart option={minorRankOption} ariaLabel="企业标签数最多的小类排名" />
        </ChartCard>
      </div>
      <ChartCard title="四大业态年度构成" className="annualCard" eyebrow="MAJOR MIX BY REGISTRATION YEAR" note="按注册年份统计。柱为当年各大类标签数（多标签主体重复计入），虚线为当年有标签企业数；柱高合计大于虚线时，差额来自同一企业命中了多个大类。">
        <Chart option={majorAnnualOption} ariaLabel="四大业态年度标签构成" />
      </ChartCard>
    </div>

    <div className="analysisSection" id="core">
      <div className="sectionTitle"><div><span className="sectionIndex">B</span><div><h2>核心与非核心产业</h2><p>核心标记来自国标文件的 36 个“★”小类</p></div></div><span>有标签企业中 {pct(industry.core.shareOfLabeled)} 命中核心小类</span></div>
      <div className="coreTripleCards">
        <article><span className="coreSwatch" /><div><strong>核心产业企业</strong><small>{pct(industry.core.coverage)} 的全样本 · {pct(industry.core.shareOfLabeled)} 的有标签企业</small></div><b>{COUNT.format(coreCount)}</b></article>
        <article><span className="nonCoreSwatch" /><div><strong>非核心关联企业</strong><small>{pct(industry.nonCore.coverage)} 的全样本 · 无任一核心小类</small></div><b>{COUNT.format(nonCoreCount)}</b></article>
        <article><span className="pendingSwatch" /><div><strong>待判定</strong><small>未获得可靠小类，不计入非核心</small></div><b>{COUNT.format(pending)}</b></article>
      </div>
      <div className="labelSplitBar" role="img" aria-label="有标签企业的核心与非核心构成">
        <i style={{ width: `${coreOnlyShare * 100}%`, background: '#0B9F92' }} />
        <i style={{ width: `${bothShare * 100}%`, background: '#5E9E96' }} />
        <i style={{ width: `${nonCoreOnlyShare * 100}%`, background: '#8794A8' }} />
      </div>
      <p className="inlineDataNote">
        {COUNT.format(coreCount)} + {COUNT.format(nonCoreCount)} − {COUNT.format(overlapCount)} 家同时命中核心与非核心小类 = {COUNT.format(labeled)} 家有标签企业。柱中段是两类都命中的企业；{COUNT.format(pending)} 家未分类企业不进入该柱。
      </p>
      <ChartCard title="核心与非核心年度走势" className="annualCard" eyebrow="CORE SPLIT BY REGISTRATION YEAR" note="按注册年份统计。核心与非核心两条线之和大于当年有标签企业数，差额为两类都命中的企业；当年待判定企业 = 当年样本 − 当年有标签企业，量级远大于两类，未画入同轴以免压平曲线。">
        <Chart option={coreAnnualOption} ariaLabel="核心、非核心与待判定企业年度走势" />
      </ChartCard>
    </div>

    <div className="analysisSection" id="chain">
      <div className="sectionTitle"><div><span className="sectionIndex">C</span><div><h2>产业链结构</h2><p>上中下游为研究分析映射，不是国家四大类的替代</p></div></div><span>上游20 · 中游20 · 下游25</span></div>
      <div className="chainDirectoryGrid">{chainSegments.map((segment, index) => <article className="chainDirectoryCard" key={segment.name} style={{ '--stage-color': COLORS.chain[index] } as CSSProperties}>
        <div className="chainDirectoryHead"><span>0{index + 1}</span><h3>{segment.name}</h3><b>{segment.minorCount} 个小类</b></div>
        <div className="chainCountRow"><b>{COUNT.format(segment.enterpriseCount ?? 0)}</b><span>关联企业 · 占有标签企业 {pct(segment.shareOfLabeled)}</span></div>
        <div className="chainShareTrack"><i style={{ width: `${Math.min((segment.shareOfLabeled ?? 0) * 100, 100)}%`, background: COLORS.chain[index] }} /></div>
        <div className="chainTagList">{industry.minor.filter((node) => node.chain === segment.name).map((node) => <span key={node.code}>{node.name}</span>)}</div>
      </article>)}</div>
      <p className="inlineDataNote">同一企业可跨环节（例如同时具备中游制造与下游服务），三段合计 {COUNT.format(chainTotal)} 大于 {COUNT.format(labeled)} 家有标签企业；其中 {lateralCount} 个小类同时属横向支撑（保险、检测、会展等）。</p>
      <ChartCard title="产业链环节年度走势" className="annualCard" eyebrow="CHAIN BY REGISTRATION YEAR" note="按注册年份统计；同一企业跨环节时在各段分别计入，堆叠高度不等于当年有标签企业数（虚线）。" >
        <Chart option={chainAnnualOption} ariaLabel="产业链上中下游关联企业年度走势" />
      </ChartCard>
      <ChartCard title="九市产业链环节分布" eyebrow="CHAIN BY CITY" note="按企业注册城市去重计数，同一企业跨环节重复计入；堆叠高度不等于该市有标签企业数。" className="chainCityCard">
        <Chart option={chainCityOption} ariaLabel="九市上中下游关联企业分布" />
      </ChartCard>
    </div>

    <div className="analysisSection" id="confidence">
      <div className="sectionTitle"><div><span className="sectionIndex">D</span><div><h2>分类置信度与复核状态</h2><p>置信度反映经营范围文本的匹配强度，不代表经营规模或低空用途已核实</p></div></div><span>全部 {COUNT.format(labeled + pending)} 家</span></div>
      <div className="confidenceLayout">
        <div className="confidenceBars">
          {CONFIDENCE_LABELS.map((label, index) => {
            const count = confidence?.[label] ?? 0
            const share = labeled + pending ? count / (labeled + pending) : 0
            return <div className="confidenceRow" key={label}>
              <span className="confidenceLabel">{label}置信</span>
              <div className="confidenceTrack"><i style={{ width: `${share * 100}%`, background: CONFIDENCE_COLORS[index] }} /></div>
              <b>{COUNT.format(count)}</b>
              <small>{pct(share)}</small>
            </div>
          })}
          <p className="confidenceNote">高置信仍需抽查；待判定 {COUNT.format(confidence?.['待判定'] ?? 0)} 家需补充产品、项目或运营证据后才能用于分类统计。</p>
        </div>
        <div className="confidenceNotes">
          <div><b>{COUNT.format(confidence?.['高'] ?? 0)}</b><span>高置信：经营范围有明确产品、制造或服务条目，仍属规则判定</span></div>
          <div><b>{COUNT.format(confidence?.['中'] ?? 0)}</b><span>中置信：命中相关业务描述，但未写明低空用途或产品形态</span></div>
          <div><b>{COUNT.format(confidence?.['低'] ?? 0)}</b><span>低置信：仅有间接证据，需人工复核后再用于统计</span></div>
          <div><b>{COUNT.format(confidence?.['待判定'] ?? 0)}</b><span>待判定：经营范围未给出可识别的小类证据，保留为空缺</span></div>
          <p>{classification.confidenceMeaning}</p>
        </div>
      </div>
    </div>

    <div className="analysisSection" id="source">
      <div className="sectionTitle"><div><span className="sectionIndex">E</span><div><h2>国民经济行业来源字段</h2><p>来自九市企业主表的工商行业字段，可用于当前筛选样本对比</p></div></div><span>与低空经济国标分类分开</span></div>
      <ChartCard title="国民经济一级行业分布" eyebrow="SOURCE INDUSTRY FIELD" note={`${filters.yearFrom}—${filters.yearTo} · 当前筛选样本记录`}>
        <Chart option={nationalOption} ariaLabel="国民经济一级行业来源字段分布" />
      </ChartCard>
    </div>

    <div className="analysisSection" id="city">
      <div className="sectionTitle"><div><span className="sectionIndex">F</span><div><h2>九市与年度分布</h2><p>按注册城市与注册年份看有标签企业的规模、结构与覆盖率</p></div></div><span>按注册城市 / 注册年份归属</span></div>
      <ChartCard title="九市有标签企业年度走势" className="annualCard" eyebrow="LABELED BY CITY AND YEAR" note="每条线是一个城市按注册年份的有标签企业数；同一企业只计一次，可跨城市比较规模差异。">
        <Chart option={cityAnnualOption} ariaLabel="九市有标签企业年度走势" />
      </ChartCard>
      <ChartCard title="城市 × 年份 有标签企业矩阵" className="annualCard" eyebrow="CITY-YEAR MATRIX" note="颜色为有标签企业数；悬停可见该市该年样本量与有标签率。早期年份接近空白，是当年样本少而非缺少数据。">
        <Chart option={cityYearHeatOption} ariaLabel="九市逐年有标签企业矩阵" className="cityYearHeat" />
      </ChartCard>
      <ChartCard title="城市 × 国标大类" eyebrow="MAJOR BY CITY" note="按企业去重计数；同一企业跨大类时在各段分别计入，堆叠高度不等于该市有标签企业数。">
        <Chart option={cityMajorOption} ariaLabel="九市四大业态关联企业分布" />
      </ChartCard>
    </div>

    <div className="analysisSection taxonomyExplorer" id="taxonomy">
      <div className="sectionTitle"><div><span className="sectionIndex">G</span><div><h2>国家低空经济分类目录</h2><p>浏览中类、小类、核心属性、产业链映射及当前命中企业数</p></div></div><span>{selectedNodes.length} / {industry.minor.length} 个小类</span></div>
      <p className="inlineDataNote">计数为全样本企业数；{unlinkedMinors} 个小类本轮无企业命中，显示 0 而非“待接入”——空缺与零是两种含义。</p>
      <div className="taxonomyControls"><label><span>按大类筛选</span><select value={majorCode} onChange={(event) => setMajorCode(event.target.value)}><option value="all">全部四大类</option>{industry.major.map((item) => <option value={item.code} key={item.code}>{item.name}</option>)}</select></label><label className="taxonomySearch"><span>检索分类名称或代码</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="输入分类代码或关键词" /></label></div>
      <div className="taxonomyTableWrap"><table className="dataTable"><thead><tr><th>小类代码</th><th>小类名称</th><th>中类</th><th>大类</th><th>核心属性</th><th>产业链</th><th>企业数</th><th>占有标签企业</th></tr></thead><tbody>{selectedNodes.map((node) => <tr key={node.code}>
        <td className="codeCell">{node.code}</td>
        <td><strong>{node.name}</strong>{node.lateralSupport && <span className="lateralTag">横向</span>}</td>
        <td>{node.middleName}</td>
        <td>{node.majorName}</td>
        <td>{node.isCore ? <span className="coreTag">核心</span> : '非核心标记'}</td>
        <td><span className="chainTag">{node.chain || '—'}</span></td>
        <td>{node.enterpriseCount == null ? <span className="mutedValue">待接入</span> : node.enterpriseCount === 0 ? <span className="mutedValue">0</span> : COUNT.format(node.enterpriseCount)}</td>
        <td>{node.enterpriseCount ? pct(node.shareOfLabeled) : '—'}</td>
      </tr>)}</tbody></table></div>
    </div>
  </div>
}
