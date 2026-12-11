import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import type { EChartsOption } from 'echarts'
import { useSearchParams } from 'react-router'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { KpiCard } from '../../components/KpiCard'
import { Notice } from '../../components/Notice'
import { PageTitle } from '../../components/PageTitle'
import {
  cityScores,
  cityTotals,
  makeReader,
  sliceTotals,
  useIndustryCube,
  yearTotals,
} from '../../services/industryCube'
import { useObservatoryData } from '../../services/data'
import { COLORS } from '../../utils/constants'
import type { BreakdownRow } from '../../types/data'
import type { CubeCaliber, CubeSlice } from '../../types/industry'
import { CityStructure } from './CityStructure'
import { CityProfile } from './CityProfile'
import { CoreSmallMultiples } from './CoreSmallMultiples'
import { CityRadar } from './CityRadar'
import { IndustrySliceBar } from './IndustrySliceBar'

const COUNT = new Intl.NumberFormat('zh-CN')
const pct = (value: number | null | undefined, digits = 1) => value == null ? '—' : `${(value * 100).toFixed(digits)}%`
const DEFAULT_SLICE: CubeSlice = { city: 'all', from: 2000, to: 2025, caliber: 'strict' }
const EVIDENCE_LABELS = ['高', '中', '待判定']
const EVIDENCE_COLORS = ['#0B9F92', '#4E8FCB', '#B9C4CE']

function parseSlice(params: URLSearchParams): CubeSlice {
  const bound = (key: string, fallback: number) => {
    const raw = Number(params.get(key) ?? '')
    return Number.isFinite(raw) && raw > 0 ? Math.max(2000, Math.min(2025, Math.trunc(raw))) : fallback
  }
  const from = bound('from', DEFAULT_SLICE.from)
  const to = bound('to', DEFAULT_SLICE.to)
  const caliber = params.get('caliber') === 'loose' ? 'loose' : 'strict'
  return { city: params.get('city') || 'all', from: Math.min(from, to), to: Math.max(from, to), caliber }
}

export function IndustryPage() {
  const { cube, error: cubeError, loading: cubeLoading } = useIndustryCube()
  const { data } = useObservatoryData()
  const [params, setParams] = useSearchParams()
  const slice = parseSlice(params)
  const [majorCode, setMajorCode] = useState('all')
  const [search, setSearch] = useState('')

  const totals = useMemo(() => (cube ? sliceTotals(cube, slice) : {}), [cube, slice])
  const rows = useMemo(() => (cube ? cityTotals(cube, slice) : []), [cube, slice])
  const annual = useMemo(() => (cube ? yearTotals(cube, slice) : []), [cube, slice])
  const scores = useMemo(() => (cube ? cityScores(cube, slice) : []), [cube, slice])
  const read = useMemo(() => (cube ? makeReader(cube) : () => 0), [cube])
  // ---- H. national economy (slice-driven, sample field) ----
  // Deep links such as /industry#radar must scroll after the lazily loaded cube
  // renders; the browser tries to jump before the sections exist.
  useEffect(() => {
    if (!cube) return
    const jump = () => {
      const id = window.location.hash.slice(1)
      if (!id) return
      document.getElementById(id)?.scrollIntoView()
    }
    // Two frames: the first lets the sections mount, the second waits for charts.
    const first = window.requestAnimationFrame(() => window.requestAnimationFrame(jump))
    window.addEventListener('hashchange', jump)
    return () => {
      window.cancelAnimationFrame(first)
      window.removeEventListener('hashchange', jump)
    }
  }, [cube])

  const nationalIndustry = useMemo(() => {
    if (!data) return []
    const counts = new Map<string, number>()
    for (const row of data.annual.breakdown as BreakdownRow[]) {
      if (slice.city !== 'all' && row.city !== slice.city) continue
      if (row.year < slice.from || row.year > slice.to) continue
      counts.set(row.industry1, (counts.get(row.industry1) ?? 0) + row.count)
    }
    return [...counts.entries()].sort((left, right) => right[1] - left[1]).slice(0, 12)
  }, [data, slice.city, slice.from, slice.to])

  if (cubeError) return <div className="analysisPage"><div className="dataLoadError">产业结构切面数据加载失败：{cubeError}</div></div>
  if (cubeLoading || !cube) return <div className="analysisPage"><div className="pageLoading">产业结构切面计算数据载入中…</div></div>

  function change(patch: Partial<CubeSlice>) {
    const next = new URLSearchParams(params)
    const merged = { ...slice, ...patch }
    if (merged.caliber === DEFAULT_SLICE.caliber) next.delete('caliber'); else next.set('caliber', merged.caliber)
    if (merged.city === 'all') next.delete('city'); else next.set('city', merged.city)
    if (merged.from === DEFAULT_SLICE.from) next.delete('from'); else next.set('from', String(merged.from))
    if (merged.to === DEFAULT_SLICE.to) next.delete('to'); else next.set('to', String(merged.to))
    setParams(next, { replace: true })
  }

  function reset() {
    const next = new URLSearchParams(params)
    for (const key of ['caliber', 'city', 'from', 'to']) next.delete(key)
    setParams(next, { replace: true })
  }

  const caliber: CubeCaliber = slice.caliber
  const caliberMeta = cube.calibers[caliber]
  const sample = read(totals, 'sample')
  const labeled = read(totals, `${caliber}.labeled`)
  const core = read(totals, `${caliber}.core`)
  const nonCore = read(totals, `${caliber}.nonCore`)
  const both = read(totals, `${caliber}.both`)
  const pending = Math.max(0, sample - labeled)
  const sales = read(totals, 'sales')
  const scopeLabel = slice.city === 'all' ? '九市合计' : slice.city

  // ---- A. four major categories ----
  const majors = cube.taxonomy.majors.map((major) => ({
    ...major,
    count: read(totals, caliber === 'strict' ? `strict.mainMajor.${major.code}` : `loose.majorPresence.${major.code}`),
    presence: read(totals, `${caliber}.majorPresence.${major.code}`),
    middleCount: cube.taxonomy.middles.filter((middle) => middle.majorCode === major.code).length,
    minorCount: cube.taxonomy.minors.filter((minor) => minor.majorCode === major.code).length,
  }))
  const rankedMajors = [...majors].sort((left, right) => right.presence - left.presence)

  const treemapData = rankedMajors.map((major) => {
    const children = cube.taxonomy.middles
      .filter((middle) => middle.majorCode === major.code)
      .map((middle) => {
        const minors = cube.taxonomy.minors
          .filter((minor) => minor.middleCode === middle.code)
          .map((minor) => ({ name: minor.name, value: read(totals, `${caliber}.minor.${minor.code}`) }))
          .filter((node) => node.value > 0)
        const value = minors.reduce((sum, node) => sum + node.value, 0)
        return { name: middle.name, value, middleCount: read(totals, `${caliber}.middle.${middle.code}`), children: minors }
      })
      .filter((node) => node.value > 0)
    return { name: major.name, value: children.reduce((sum, node) => sum + node.value, 0), itemStyle: { color: major.color }, children }
  }).filter((node) => node.value > 0)

  const treemapOption: EChartsOption = {
    tooltip: {
      formatter: (params: any) =>
        `${params.treePathInfo?.map((node: { name: string }) => node.name).filter(Boolean).join(' › ') ?? params.name}<br/>小类关联企业合计 ${COUNT.format(params.value ?? 0)}`,
    },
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

  const minorRank = cube.taxonomy.minors
    .map((minor) => ({ ...minor, count: read(totals, `${caliber}.minor.${minor.code}`) }))
    .filter((minor) => minor.count > 0)
    .sort((left, right) => right.count - left.count)
  const topMinors = minorRank.slice(0, 10)

  const minorRankOption: EChartsOption = {
    grid: { left: 6, right: 40, top: 8, bottom: 16, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => COUNT.format(Number(value)) },
    xAxis: {
      type: 'value',
      splitNumber: 3,
      axisLabel: { color: '#607080', fontSize: 8, formatter: (value: number) => value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${value}` },
      splitLine: { lineStyle: { color: '#E8EDF2' } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: [...topMinors].reverse().map((minor) => minor.name),
      axisLabel: { color: '#607080', fontSize: 8, width: 148, overflow: 'truncate' },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [{
      type: 'bar',
      barMaxWidth: 14,
      data: [...topMinors].reverse().map((minor) => ({ value: minor.count, itemStyle: { color: minor.color, borderRadius: [0, 4, 4, 0] } })),
      label: { show: true, position: 'right', color: '#607080', fontSize: 8, formatter: (params: any) => COUNT.format(Number(params.value ?? 0)) },
    }],
  }

  const annualYears = annual.map((row) => row.year)
  const majorAnnualOption: EChartsOption = {
    color: [...majors.map((major) => major.color), '#1F2A36'],
    grid: { left: 44, right: 20, top: 34, bottom: 30, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = (Array.isArray(params) ? params : [params]) as Array<{ axisValue: string; marker: string; seriesName: string; value: number; seriesType: string }>
        const index = annualYears.indexOf(Number(list[0]?.axisValue))
        const labeledValue = index >= 0 ? read(annual[index]?.totals, `${caliber}.labeled`) : 0
        const pairs = list.filter((item) => item.seriesType === 'bar').reduce((sum, item) => sum + Number(item.value ?? 0), 0)
        return `<b>${list[0]?.axisValue} 年</b><br/>${list.map((item) => `${item.marker}${item.seriesName}：${COUNT.format(item.value ?? 0)}`).join('<br/>')}`
          + `<br/><span style="color:#607080">标签合计 ${COUNT.format(pairs)}，当年有标签企业 ${COUNT.format(labeledValue)}</span>`
      },
    },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: annualYears, axisLabel: { color: '#607080', fontSize: 9, interval: Math.max(0, Math.ceil(annualYears.length / 7) - 1) }, axisLine: { lineStyle: { color: '#E8EDF2' } }, axisTick: { show: false } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 9 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: [
      ...majors.map((major) => ({
        name: major.name,
        type: 'bar' as const,
        stack: 'major',
        barMaxWidth: 18,
        data: annual.map((row) => read(row.totals, caliber === 'strict' ? `strict.mainMajor.${major.code}` : `loose.majorPresence.${major.code}`)),
      })),
      {
        name: '当年有标签企业',
        type: 'line' as const,
        smooth: 0.25,
        symbol: 'circle',
        symbolSize: 4,
        lineStyle: { width: 2, type: 'dashed' as const },
        itemStyle: { color: '#1F2A36' },
        data: annual.map((row) => read(row.totals, `${caliber}.labeled`)),
      },
    ],
  }

  // ---- D. core / non-core ----
  const coreOnly = Math.max(0, core - both)
  const nonCoreOnly = Math.max(0, nonCore - both)
  const coreAnnualOption: EChartsOption = {
    color: ['#0B9F92', '#8794A8', '#9FB8AE'],
    grid: { left: 44, right: 20, top: 34, bottom: 30, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (value) => COUNT.format(Number(value)) },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', boundaryGap: false, data: annualYears, axisLabel: { color: '#607080', fontSize: 9, interval: Math.max(0, Math.ceil(annualYears.length / 7) - 1) }, axisLine: { lineStyle: { color: '#E8EDF2' } }, axisTick: { show: false } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 9 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: [
      { name: '核心产业', type: 'line', smooth: 0.25, symbol: 'circle', symbolSize: 4, lineStyle: { width: 2.4 }, data: annual.map((row) => read(row.totals, `${caliber}.core`)) },
      { name: '非核心关联', type: 'line', smooth: 0.25, symbol: 'circle', symbolSize: 4, lineStyle: { width: 2.4 }, data: annual.map((row) => read(row.totals, `${caliber}.nonCore`)) },
      { name: '两类都命中', type: 'line', smooth: 0.25, symbol: 'circle', symbolSize: 3, lineStyle: { width: 1.6, type: 'dotted' }, data: annual.map((row) => read(row.totals, `${caliber}.both`)) },
    ],
  }

  // ---- E. chain ----
  const chainCards = cube.chains.map((chain, index) => ({
    name: chain,
    color: COLORS.chain[index],
    main: read(totals, `${caliber}.chainMain.${chain}`),
    presence: read(totals, `${caliber}.chainPresence.${chain}`),
    minorCount: cube.taxonomy.chainMinorCounts[chain] ?? 0,
  }))
  const chainTotal = chainCards.reduce((sum, card) => sum + card.presence, 0)

  const chainAnnualOption: EChartsOption = {
    color: [...COLORS.chain, '#1F2A36'],
    grid: { left: 44, right: 20, top: 34, bottom: 30, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = (Array.isArray(params) ? params : [params]) as Array<{ axisValue: string; marker: string; seriesName: string; value: number }>
        return `<b>${list[0]?.axisValue} 年</b><br/>${list.map((item) => `${item.marker}${item.seriesName}：${COUNT.format(item.value ?? 0)}`).join('<br/>')}<br/><span style="color:#607080">同一企业可跨环节重复计入</span>`
      },
    },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: annualYears, axisLabel: { color: '#607080', fontSize: 9, interval: Math.max(0, Math.ceil(annualYears.length / 7) - 1) }, axisLine: { lineStyle: { color: '#E8EDF2' } }, axisTick: { show: false } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 9 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: cube.chains.map((chain) => ({
      name: chain,
      type: 'bar' as const,
      stack: 'chain',
      barMaxWidth: 18,
      data: annual.map((row) => read(row.totals, `${caliber}.chainPresence.${chain}`)),
    })),
  }

  const cityChainOption: EChartsOption = {
    color: COLORS.chain,
    grid: { left: 44, right: 18, top: 38, bottom: 28, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => COUNT.format(Number(value)) },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: rows.map((row) => row.city.replace('市', '')), axisLabel: { color: '#607080', fontSize: 9 }, axisLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 9 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: cube.chains.map((chain) => ({
      name: chain,
      type: 'bar' as const,
      stack: 'chain',
      barMaxWidth: 22,
      data: rows.map((row) => read(row.totals, `${caliber}.chainPresence.${chain}`)),
    })),
  }

  // ---- G. taxonomy table ----
  const taxonomyNodes = cube.taxonomy.minors
    .filter((minor) => (majorCode === 'all' || minor.majorCode === majorCode)
      && (!search || `${minor.code} ${minor.name} ${minor.middleName} ${minor.majorName}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())))
  const linkedMinors = minorRank.length

  // ---- H. national economy (slice-driven, sample field) ----
  const nationalOption: EChartsOption = {
    grid: { left: 72, right: 26, top: 14, bottom: 14, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => COUNT.format(Number(value)) },
    xAxis: { type: 'value', axisLabel: { color: '#607080' }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: { type: 'category', inverse: true, data: nationalIndustry.map(([name]) => name), axisLabel: { color: '#607080', fontSize: 9, width: 160, overflow: 'truncate' }, axisLine: { show: false }, axisTick: { show: false } },
    series: [{
      type: 'bar',
      barMaxWidth: 18,
      data: nationalIndustry.map(([, value]) => value),
      itemStyle: { color: '#1687E8', borderRadius: [0, 5, 5, 0] },
      label: { show: true, position: 'right', color: '#607080', fontSize: 9, formatter: (params: any) => COUNT.format(Number(params.value ?? 0)) },
    }],
  }

  const evidence = EVIDENCE_LABELS.map((label) => ({
    label: label === '待判定' ? '待判定' : `${label}证据`,
    count: label === '待判定' ? pending : read(totals, `strict.confidence.${label}`),
  }))

  const drift = cube.headline.coreLooseDrift

  return <div className="analysisPage industryPage">
    <PageTitle
      kicker="03 / INDUSTRIAL STRUCTURE"
      title="产业结构分析"
      description="按二次分类成果重做：以经营范围中可识别的具体业务为证据，给出严格与宽松两个口径，并把「口径 × 城市 × 年份」预聚合成切面。选定城市与年份区间后，本页所有图同步切换。"
      tag="4 大类 · 23 中类 · 65 小类"
    />

    <IndustrySliceBar cube={cube} slice={slice} totals={totals} read={read} onChange={change} onReset={reset} />

    <Notice tone="info" title="口径与覆盖">
      数据源为 <strong>{cube.source.folder}</strong>（{cube.source.files.join('、')}），分类标准为《低空经济及其核心产业统计分类（试行）》（发改低空〔2025〕1676号）。
      全库 {COUNT.format(cube.headline.corpusEnterpriseCount)} 家企业中，研究期（2000—2025）为 {COUNT.format(cube.headline.inScopeEnterpriseCount)} 家，{cube.headline.excludedBefore2000} 家早于 2000 年，不计入研究期统计。
      严格口径 {COUNT.format(cube.calibers.strict.labeledInScope)} 家（{pct(cube.calibers.strict.labeledInScope / cube.headline.inScopeEnterpriseCount)}）有具体业务证据，宽松口径 {COUNT.format(cube.calibers.loose.labeledInScope)} 家（{pct(cube.calibers.loose.labeledInScope / cube.headline.inScopeEnterpriseCount)}）。
      当前切片：<strong>{scopeLabel} · {slice.from}—{slice.to} · {caliberMeta.label}</strong>，样本 {COUNT.format(sample)} 家，有标签 {COUNT.format(labeled)} 家（{pct(sample ? labeled / sample : 0)}）。
    </Notice>

    <div className="subnav">
      <a href="#overview">A. 切片概览</a>
      <a href="#city">B. 城市内部结构</a>
      <a href="#major">C. 四大业态</a>
      <a href="#core">D. 核心产业</a>
      <a href="#chain">E. 产业链</a>
      <a href="#radar">F. 五维评价</a>
      <a href="#taxonomy">G. 分类目录</a>
      <a href="#source">H. 来源字段</a>
    </div>

    <div className="analysisSection" id="overview">
      <div className="sectionTitle"><div><span className="sectionIndex">A</span><div><h2>切片概览</h2><p>{scopeLabel} · {slice.from}—{slice.to} · {caliberMeta.label}</p></div></div><span>{COUNT.format(sample)} 家样本</span></div>
      <section className="kpiGrid industryKpis">
        <KpiCard label="样本企业" value={COUNT.format(sample)} detail={`${scopeLabel} · ${slice.from}—${slice.to} 注册`} accent="blue" hint="当前切片内的候选企业记录数，按企业唯一主体去重。" />
        <KpiCard label="有标签企业" value={COUNT.format(labeled)} detail={`${pct(sample ? labeled / sample : 0)} 的切片样本`} accent="teal" hint="至少命中一个小类、且有具体业务证据（严格口径）或模板表述（宽松口径）的企业。" />
        <KpiCard label="核心产业企业" value={COUNT.format(core)} detail={`${pct(labeled ? core / labeled : 0)} 的有标签企业`} accent="violet" hint="命中 36 个核心小类中任意一个的企业，多标签时按企业去重。" />
        <KpiCard label="主营中游" value={COUNT.format(read(totals, `${caliber}.chainMain.中游`))} detail={`${pct(labeled ? read(totals, `${caliber}.chainMain.中游`) / labeled : 0)} 的有标签企业`} accent="amber" hint="主营链位为中游（整机制造、设施建设与系统集成）的企业。" />
        <KpiCard label="含销售/贸易环节" value={COUNT.format(sales)} detail={`${pct(sample ? sales / sample : 0)} 的切片样本`} accent="green" hint="经营范围出现销售、批发、零售、贸易、代理或进出口表述；纯销售企业在 65 小类中没有对应小类，不会被判为核心产业。" />
      </section>
      <p className="inlineDataNote">
        待判定 {COUNT.format(pending)} 家（{pct(sample ? pending / sample : 0)}）没有{caliber === 'strict' ? '具体业务' : '任何'}证据，保留为空缺，不归入非核心产业。
        {caliber === 'loose' && ` 宽松口径比严格口径多 ${COUNT.format(labeled - read(totals, 'strict.labeled'))} 家，主要来自登记模板「无人机软硬件的技术开发、应用」等表述。`}
      </p>
    </div>

    <div className="analysisSection" id="city">
      <div className="sectionTitle"><div><span className="sectionIndex">B</span><div><h2>城市内部结构</h2><p>先看九市之间的总量对比，再看选中的单个城市内部构成</p></div></div><span>点击表格行或小面板可切换城市</span></div>
      <CityStructure cube={cube} slice={slice} rows={rows} read={read} onSelectCity={(city) => change({ city })} />
      <CityProfile cube={cube} slice={slice} totals={totals} annual={annual} read={read} />
    </div>

    <div className="analysisSection" id="major">
      <div className="sectionTitle"><div><span className="sectionIndex">C</span><div><h2>国标四大业态</h2><p>{caliber === 'strict' ? '按主营大类统计，四类之和等于有标签企业数' : '按涉及大类统计，同一企业可落入多个大类'}</p></div></div><span>{COUNT.format(labeled)} 家有标签企业</span></div>
      <div className="majorDirectoryGrid">{majors.map((major, index) => <article className="majorDirectoryCard" key={major.code} style={{ '--major-color': major.color } as CSSProperties}>
        <div className="majorDirectoryTop"><span>{major.code}</span><b>{COUNT.format(major.count)}</b></div>
        <h3>{major.name}</h3>
        <div className="majorShareTrack"><i style={{ width: `${Math.min(100, labeled ? (major.count / labeled) * 100 : 0)}%`, background: major.color ?? COLORS.major[index] }} /></div>
        <div className="majorDirectoryFoot"><span>占有标签企业 {pct(labeled ? major.count / labeled : 0)}</span><span>涉及 {COUNT.format(major.presence)} 家</span></div>
      </article>)}</div>
      <div className="twoChartGrid taxonomyCharts">
        <ChartCard title="国标分类树状图" eyebrow="TAXONOMY TREEMAP" note="显示 4 个大类；点击大类逐层下钻到中类、小类，面积为该切片内小类关联企业数。">
          <Chart option={treemapOption} ariaLabel="低空经济国家分类树状图" className="taxonomyTreemap" />
        </ChartCard>
        <ChartCard title="小类命中排名" eyebrow="TOP MINOR CATEGORIES" note={`取当前切片前 10 小类；${linkedMinors} / 65 个小类在本切片中有命中，其余为 0（不是未知）。`}>
          <Chart option={minorRankOption} ariaLabel="企业标签数最多的小类排名" />
        </ChartCard>
      </div>
      <ChartCard title="四大业态年度构成" className="annualCard" eyebrow="MAJOR MIX BY REGISTRATION YEAR" note={caliber === 'strict' ? '柱为当年各主营大类企业数，虚线为当年有标签企业数；四类之和等于虚线。' : '柱为当年各涉及大类企业数（多标签重复计入），虚线为当年有标签企业数；柱高合计大于虚线。'}>
        <Chart option={majorAnnualOption} ariaLabel="四大业态年度构成" />
      </ChartCard>
    </div>

    <div className="analysisSection" id="core">
      <div className="sectionTitle"><div><span className="sectionIndex">D</span><div><h2>核心与非核心产业</h2><p>核心标记来自国标文件的 36 个“★”小类；九格小图可点击切换城市</p></div></div><span>核心 {COUNT.format(core)} · 非核心 {COUNT.format(nonCore)}</span></div>
      <div className="coreTripleCards">
        <article><span className="coreSwatch" /><div><strong>核心产业企业</strong><small>{pct(sample ? core / sample : 0)} 的切片样本 · {pct(labeled ? core / labeled : 0)} 的有标签企业</small></div><b>{COUNT.format(core)}</b></article>
        <article><span className="nonCoreSwatch" /><div><strong>非核心关联企业</strong><small>{pct(sample ? nonCore / sample : 0)} 的切片样本 · 仅命中非核心小类</small></div><b>{COUNT.format(nonCore)}</b></article>
        <article><span className="pendingSwatch" /><div><strong>待判定</strong><small>无{caliber === 'strict' ? '具体业务' : ''}证据，不计入非核心</small></div><b>{COUNT.format(pending)}</b></article>
      </div>
      <div className="labelSplitBar" role="img" aria-label="有标签企业的核心与非核心构成">
        <i style={{ width: `${labeled ? (coreOnly / labeled) * 100 : 0}%`, background: '#0B9F92' }} />
        <i style={{ width: `${labeled ? (both / labeled) * 100 : 0}%`, background: '#5E9E96' }} />
        <i style={{ width: `${labeled ? (nonCoreOnly / labeled) * 100 : 0}%`, background: '#8794A8' }} />
      </div>
      <p className="inlineDataNote">
        {COUNT.format(core)} + {COUNT.format(nonCore)} − {COUNT.format(both)} 家同时命中核心与非核心小类 = {COUNT.format(labeled)} 家有标签企业。
        中段为两类都命中的企业；{COUNT.format(pending)} 家未分类企业不进入该柱。
      </p>
      <CoreSmallMultiples cube={cube} slice={slice} rows={rows} read={read} onSelectCity={(city) => change({ city })} />
      <ChartCard title="核心与非核心年度走势" className="annualCard" eyebrow="CORE SPLIT BY REGISTRATION YEAR" note="按注册年份统计。核心与非核心两条线之和大于当年有标签企业数，差额为两类都命中的企业；待判定企业量级更大，未画入同轴以免压平曲线。">
        <Chart option={coreAnnualOption} ariaLabel="核心与非核心企业年度走势" />
      </ChartCard>
    </div>

    <div className="analysisSection" id="chain">
      <div className="sectionTitle"><div><span className="sectionIndex">E</span><div><h2>产业链结构</h2><p>上中下游为研究分析映射，不是国家四大类的替代</p></div></div><span>上游20 · 中游20 · 下游25</span></div>
      <div className="chainDirectoryGrid">{chainCards.map((card, index) => <article className="chainDirectoryCard" key={card.name} style={{ '--stage-color': card.color } as CSSProperties}>
        <div className="chainDirectoryHead"><span>0{index + 1}</span><h3>{card.name}</h3><b>{card.minorCount} 个小类</b></div>
        <div className="chainCountRow"><b>{COUNT.format(card.presence)}</b><span>涉及企业 · 占有标签企业 {pct(labeled ? card.presence / labeled : 0)}</span></div>
        <div className="chainShareTrack"><i style={{ width: `${Math.min(100, labeled ? (card.presence / labeled) * 100 : 0)}%`, background: card.color }} /></div>
        <div className="chainDirectoryFootNote">主营链位 {COUNT.format(card.main)} 家</div>
        <div className="chainTagList">{cube.taxonomy.minors.filter((minor) => minor.chain === card.name).map((minor) => <span key={minor.code}>{minor.name}</span>)}</div>
      </article>)}</div>
      <p className="inlineDataNote">同一企业可跨环节，三段涉及合计 {COUNT.format(chainTotal)} 大于 {COUNT.format(labeled)} 家有标签企业；其中 {cube.taxonomy.lateralMinorCount} 个小类同时属横向支撑（保险、检测、会展等）。</p>
      <ChartCard title="产业链环节年度走势" className="annualCard" eyebrow="CHAIN BY REGISTRATION YEAR" note="按注册年份统计的涉及链位企业数；同一企业跨环节时在各段分别计入，堆叠高度不等于当年有标签企业数。">
        <Chart option={chainAnnualOption} ariaLabel="产业链上中下游关联企业年度走势" />
      </ChartCard>
      <ChartCard title="九市产业链环节分布" eyebrow="CHAIN BY CITY" note="当前年份区间内按城市统计的涉及链位企业数；与上方表格的主营链位口径不同。" className="chainCityCard">
        <Chart option={cityChainOption} ariaLabel="九市上中下游关联企业分布" />
      </ChartCard>
    </div>

    <div className="analysisSection" id="radar">
      <div className="sectionTitle"><div><span className="sectionIndex">F</span><div><h2>城市五维评价</h2><p>规模、核心、链条、制造、动能的相对位置与综合得分</p></div></div><span>{slice.from}—{slice.to} · {caliberMeta.label}</span></div>
      <CityRadar cube={cube} scores={scores} selectedCity={slice.city} onSelectCity={(city) => change({ city })} />
    </div>

    <div className="analysisSection taxonomyExplorer" id="taxonomy">
      <div className="sectionTitle"><div><span className="sectionIndex">G</span><div><h2>国家低空经济分类目录</h2><p>浏览中类、小类、核心属性、产业链映射及当前切片命中企业数</p></div></div><span>{taxonomyNodes.length} / {cube.taxonomy.minors.length} 个小类</span></div>
      <div className="taxonomyControls">
        <label><span>按大类筛选</span><select value={majorCode} onChange={(event) => setMajorCode(event.target.value)}><option value="all">全部四大类</option>{cube.taxonomy.majors.map((item) => <option value={item.code} key={item.code}>{item.name}</option>)}</select></label>
        <label className="taxonomySearch"><span>检索分类名称或代码</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="输入分类代码或关键词" /></label>
      </div>
      <div className="taxonomyTableWrap"><table className="dataTable"><thead><tr><th>小类代码</th><th>小类名称</th><th>中类</th><th>大类</th><th>核心属性</th><th>产业链</th><th>企业数</th><th>占有标签企业</th></tr></thead><tbody>{taxonomyNodes.map((node) => <tr key={node.code}>
        <td className="codeCell">{node.code}</td>
        <td><strong>{node.name}</strong>{node.lateralSupport && <span className="lateralTag">横向</span>}</td>
        <td>{node.middleName}</td>
        <td>{node.majorName}</td>
        <td>{node.isCore ? <span className="coreTag">核心</span> : '非核心标记'}</td>
        <td><span className="chainTag">{node.chain || '—'}</span></td>
        <td>{(() => { const value = read(totals, `${caliber}.minor.${node.code}`); return value === 0 ? <span className="mutedValue">0</span> : COUNT.format(value) })()}</td>
        <td>{(() => { const value = read(totals, `${caliber}.minor.${node.code}`); return value ? pct(value / labeled) : '—' })()}</td>
      </tr>)}</tbody></table></div>
    </div>

    <div className="analysisSection" id="source">
      <div className="sectionTitle"><div><span className="sectionIndex">H</span><div><h2>国民经济行业来源字段</h2><p>来自九市企业主表的工商行业字段，跟随同一城市与年份切片</p></div></div><span>与低空国标分类分开</span></div>
      <ChartCard title="国民经济一级行业分布" eyebrow="SOURCE INDUSTRY FIELD" note={`${scopeLabel} · ${slice.from}—${slice.to} · 样本记录（不受口径影响）`}>
        <Chart option={nationalOption} ariaLabel="国民经济一级行业来源字段分布" />
      </ChartCard>
      <ChartCard title="证据等级分布" eyebrow="EVIDENCE LEVEL" note="证据等级只对严格口径有定义；待判定部分为未获得具体业务证据的企业。宽松口径下另有仅靠模板表述获得标签的企业，未计入本图。">
        <div className="evidenceRows">{evidence.map((item, index) => <div className="confidenceRow" key={item.label}>
          <span className="confidenceLabel">{item.label}</span>
          <div className="confidenceTrack"><i style={{ width: `${sample ? (item.count / sample) * 100 : 0}%`, background: EVIDENCE_COLORS[index] }} /></div>
          <b>{COUNT.format(item.count)}</b><small>{pct(sample ? item.count / sample : 0)}</small>
        </div>)}</div>
      </ChartCard>
    </div>

    <div className="analysisSection industryLimits">
      <div className="sectionTitle"><div><span className="sectionIndex">!</span><div><h2>口径说明与已知局限</h2><p>引用本站数字前请先读这一节</p></div></div><span>数据源与算法</span></div>
      <div className="limitsGrid">
        <article><h3>两个口径不能混用</h3><p>严格口径 {COUNT.format(cube.calibers.strict.labeledInScope)} 家、宽松口径 {COUNT.format(cube.calibers.loose.labeledInScope)} 家，分母不同。做规模与占比引用用严格口径；做企业全景与线索排查用宽松口径。</p></article>
        <article><h3>经营范围是登记行为</h3><p>登记≠实际经营，存在「登记了不做」「做了没登记」两类偏差；分公司与关联企业未做集团合并，本成果不构成企业主营业务调查结论。</p></article>
        <article><h3>宽松口径的集中度</h3><p>宽松口径新增的标签高度集中在「040102 低空工程技术研究和试验」，该小类同时属上游与横向支撑，会把研发类登记模板计入上游，因此宽松口径下上游占比明显偏高。</p></article>
        <article><h3>核心属性的 24 家修正</h3><p>来源表 03 有 {drift} 家企业的宽松口径核心属性与其命中小类不一致（标为核心但全部小类非核心）。本站按小类代码复算，并在此披露差异；全库宽松口径核心/非核心由 4,523 / 5,267 调整为 4,499 / 5,291。</p></article>
        <article><h3>纯销售不等于低空核心</h3><p>当前切片有 {COUNT.format(sales)} 家（{pct(sample ? sales / sample : 0)}）经营范围含销售/贸易表述，但国家 65 小类中没有「销售」类目，因此不会被判为核心产业。若要研究流通环节，应把这一列单独作为下游流通层。</p></article>
        <article><h3>五维得分是相对位置</h3><p>雷达与综合分都以九市之间归一化，最弱为 0、最强为 100；它描述结构差异，不是经济体量、产值或创新能力的绝对评价。</p></article>
      </div>
      <p className="inlineDataNote">{cube.countingNote}</p>
    </div>
  </div>
}
