import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react'
import type { EChartsOption, XAXisComponentOption, YAXisComponentOption } from 'echarts'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { KpiCard } from '../../components/KpiCard'
import { PageTitle } from '../../components/PageTitle'
import {
  cityScores,
  cityTotals,
  cumulativeYearTotals,
  makeReader,
  sliceTotals,
  useIndustryCube,
  yearTotals,
} from '../../services/industryCube'
import { useObservatoryData } from '../../services/data'
import { COLORS } from '../../utils/constants'
import type { BreakdownRow } from '../../types/data'
import type { AnnualView, CubeCaliber, CubeSlice, RadarView, ScaleView } from '../../types/industry'
import { AnnualPair } from './AnnualPair'
import { CityStructure } from './CityStructure'
import { CityProfile } from './CityProfile'
import { CityCoreSplit } from './CityCoreSplit'
import { CityRadar } from './CityRadar'
import { EnterpriseLifecycle } from './EnterpriseLifecycle'
import { EnterpriseScale } from './EnterpriseScale'
import { IndustrySliceBar } from './IndustrySliceBar'
import { SectionPager, SectionTabs } from './IndustryTabs'
import { parseTab } from './sectionTabs'
import type { SectionKey } from './sectionTabs'

const COUNT = new Intl.NumberFormat('zh-CN')
const pct = (value: number | null | undefined, digits = 1) => value == null ? '—' : `${(value * 100).toFixed(digits)}%`
const DEFAULT_SLICE: CubeSlice = { city: 'all', from: 2000, to: 2025, caliber: 'broad' }
const AXIS_NAME = { color: '#5B6E80', fontSize: 10 }
const BADGE = <span className="sectionBadge">截面（当前切片）</span>

type PagePatch = Partial<CubeSlice> & { mode?: AnnualView; radar?: RadarView }

/** One city-year point of the core share view: both the add and the cumulative series. */
type CityCorePoint = {
  year: number
  addCore: number
  addLabeled: number
  cumCore: number
  cumLabeled: number
  addPct: number | null
  cumPct: number | null
}
type CityCoreSeries = { city: string; color: string; points: CityCorePoint[] }
/** Year rows below this classified count are drawn faded: a share of 0/100% from 1-4 firms is noise. */
const SMALL_DENOM = 5

function parseSlice(params: URLSearchParams): CubeSlice {
  const bound = (key: string, fallback: number) => {
    const raw = Number(params.get(key) ?? '')
    return Number.isFinite(raw) && raw > 0 ? Math.max(2000, Math.min(2025, Math.trunc(raw))) : fallback
  }
  const from = bound('from', DEFAULT_SLICE.from)
  const to = bound('to', DEFAULT_SLICE.to)
  const caliber = params.get('caliber') === 'exact' ? 'exact' : 'broad'
  return { city: params.get('city') || 'all', from: Math.min(from, to), to: Math.max(from, to), caliber }
}

function parseAnnualView(params: URLSearchParams): AnnualView {
  const value = params.get('mode')
  return value === 'add' || value === 'cum' ? value : 'both'
}

function parseRadarView(params: URLSearchParams): RadarView {
  // Nine-city overlay is the default view; `?radar=single` opts into the
  // single-city profile against the nine-city average.
  return params.get('radar') === 'single' ? 'single' : 'overlay'
}

export function IndustryPage() {
  const { cube, error: cubeError, loading: cubeLoading } = useIndustryCube()
  const { data } = useObservatoryData()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const slice = parseSlice(params)
  const mode = parseAnnualView(params)
  const radarView = parseRadarView(params)
  const tabInfo = parseTab(params, location.hash)
  const activeTab = tabInfo.tab
  const scrollAnchor = tabInfo.anchor
  const [majorCode, setMajorCode] = useState('all')
  const [search, setSearch] = useState('')
  const [noticeOpen, setNoticeOpen] = useState(false)
  const [scaleView, setScaleView] = useState<ScaleView>('size')
  const pendingTabScroll = useRef(false)

  const totals = useMemo(() => (cube ? sliceTotals(cube, slice) : {}), [cube, slice])
  const rows = useMemo(() => (cube ? cityTotals(cube, slice) : []), [cube, slice])
  const annual = useMemo(() => (cube ? yearTotals(cube, slice) : []), [cube, slice])
  const annualCum = useMemo(() => cumulativeYearTotals(annual), [annual])
  const scores = useMemo(() => (cube ? cityScores(cube, slice) : []), [cube, slice])
  const read = useMemo(() => (cube ? makeReader(cube) : () => 0), [cube])
  // Per-city core share by registration year: add uses the year's own core / labeled,
  // cumulative uses the running core / running labeled (a cohort share, not an average of shares).
  const cityCoreSeries = useMemo<CityCoreSeries[]>(() => {
    if (!cube) return []
    const caliberKey = slice.caliber
    return cube.cities.map((city, index) => {
      const addRows = yearTotals(cube, { ...slice, city })
      const cumRows = cumulativeYearTotals(addRows)
      const points = addRows.map((row, i): CityCorePoint => {
        const addLabeled = read(row.totals, `${caliberKey}.labeled`)
        const addCore = read(row.totals, `${caliberKey}.core`)
        const cumLabeled = read(cumRows[i]?.totals, `${caliberKey}.labeled`)
        const cumCore = read(cumRows[i]?.totals, `${caliberKey}.core`)
        return {
          year: row.year,
          addCore,
          addLabeled,
          cumCore,
          cumLabeled,
          addPct: addLabeled ? Math.round((addCore / addLabeled) * 1000) / 10 : null,
          cumPct: cumLabeled ? Math.round((cumCore / cumLabeled) * 1000) / 10 : null,
        }
      })
      return { city, color: COLORS.cities[index] ?? COLORS.cities[0], points }
    })
  }, [cube, slice, read])
  // ---- H. national economy (slice-driven, sample field) ----
  // Deep links such as /industry#radar or /industry#core must scroll after the
  // lazily loaded cube and the active board render; the browser tries to jump
  // before the sections exist. Targets that are already fully visible are left
  // alone so that toggling a view (e.g. radar=single on the overview board)
  // does not move the page.
  useEffect(() => {
    if (!cube || !scrollAnchor) return
    let second = 0
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => {
        const target = document.getElementById(scrollAnchor)
        if (!target) return
        const rect = target.getBoundingClientRect()
        if (rect.top >= 0 && rect.bottom <= window.innerHeight) return
        target.scrollIntoView()
      })
    })
    return () => {
      window.cancelAnimationFrame(first)
      window.cancelAnimationFrame(second)
    }
  }, [cube, scrollAnchor, activeTab])

  // Switching boards: if the tab bar is already stuck (the reader is past the
  // top of the page), land on the top of the new board; otherwise keep the
  // current scroll position.
  useEffect(() => {
    if (!pendingTabScroll.current) return
    pendingTabScroll.current = false
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`panel-${activeTab}`)?.scrollIntoView({ block: 'start' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [activeTab])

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

  function change(patch: PagePatch) {
    const next = new URLSearchParams(params)
    const merged = {
      city: patch.city ?? slice.city,
      from: patch.from ?? slice.from,
      to: patch.to ?? slice.to,
      caliber: patch.caliber ?? slice.caliber,
      mode: patch.mode ?? mode,
      radar: patch.radar ?? radarView,
    }
    if (merged.caliber === DEFAULT_SLICE.caliber) next.delete('caliber'); else next.set('caliber', merged.caliber)
    if (merged.city === 'all') next.delete('city'); else next.set('city', merged.city)
    if (merged.from === DEFAULT_SLICE.from) next.delete('from'); else next.set('from', String(merged.from))
    if (merged.to === DEFAULT_SLICE.to) next.delete('to'); else next.set('to', String(merged.to))
    if (merged.mode === 'both') next.delete('mode'); else next.set('mode', merged.mode)
    if (merged.radar === 'overlay') next.delete('radar'); else next.set('radar', merged.radar)
    setParams(next, { replace: true })
  }

  function reset() {
    const next = new URLSearchParams(params)
    for (const key of ['caliber', 'city', 'from', 'to', 'mode', 'radar']) next.delete(key)
    setParams(next, { replace: true })
  }

  const searchOf = (next: URLSearchParams) => {
    const value = next.toString()
    return value ? `?${value}` : ''
  }

  function onTabChange(key: SectionKey) {
    if (key === activeTab) return
    const bar = document.getElementById('industryTabs')
    const barTop = bar ? parseFloat(getComputedStyle(bar).top) || 0 : 0
    pendingTabScroll.current = Boolean(bar && bar.getBoundingClientRect().top <= barTop + 4)
    const next = new URLSearchParams(params)
    if (key === 'overview') next.delete('tab')
    else next.set('tab', key)
    navigate({ pathname: location.pathname, search: searchOf(next), hash: '' })
  }

  function jumpToAnchor(event: ReactMouseEvent<HTMLAnchorElement>, id: string) {
    event.preventDefault()
    document.getElementById(id)?.scrollIntoView()
    const next = new URLSearchParams(params)
    next.delete('tab')
    navigate({ pathname: location.pathname, search: searchOf(next), hash: `#${id}` }, { replace: true })
  }

  function goNotes() {
    if (activeTab === 'overview') {
      document.getElementById('notes')?.scrollIntoView()
      const next = new URLSearchParams(params)
      navigate({ pathname: location.pathname, search: searchOf(next), hash: '#notes' }, { replace: true })
      return
    }
    const next = new URLSearchParams(params)
    next.delete('tab')
    navigate({ pathname: location.pathname, search: searchOf(next), hash: '#notes' })
  }

  const caliber: CubeCaliber = slice.caliber
  const caliberMeta = cube.calibers[caliber]
  // The whole page now counts only classified enterprises: `labeled` is the base
  // unit, and unclassified records stay out of every share and denominator.
  const labeled = read(totals, `${caliber}.labeled`)
  const core = read(totals, `${caliber}.core`)
  const nonCore = read(totals, `${caliber}.nonCore`)
  const exactCount = read(totals, 'broad.exact')
  const manufacturing = read(totals, `${caliber}.mainMajor.01`)
  const scopeLabel = slice.city === 'all' ? '九市合计' : slice.city
  const scopeText = `${scopeLabel} · ${slice.from}—${slice.to} · ${caliberMeta.label}`
  const withScope = (text: string) => `${scopeText}｜${text}`
  const excludedInfo = data?.overview?.excludedInScope
  const excludedCount = excludedInfo?.count ?? 384
  const excludedDetail = excludedInfo?.breakdown?.length
    ? excludedInfo.breakdown.map((row) => `${row.label} ${COUNT.format(row.count)}`).join('、')
    : '分支机构 339、反低空/玩具模型 38、非九市 7'
  const rawStudyCount = data?.overview?.rawStudyPeriodCount ?? cube.headline.inScopeEnterpriseCount + excludedCount

  // ---- A. four major categories ----
  const majors = cube.taxonomy.majors.map((major) => ({
    ...major,
    count: read(totals, `${caliber}.mainMajor.${major.code}`),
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
        `${params.treePathInfo?.map((node: { name: string }) => node.name).filter(Boolean).join(' › ') ?? params.name}<br/>小类关联企业合计 ${COUNT.format(params.value ?? 0)} 家`,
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
    grid: { left: 24, right: 52, top: 28, bottom: 34, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number; marker: string; seriesName: string; value: number }>
        const item = [...topMinors].reverse()[list[0]?.dataIndex ?? 0]
        if (!item) return ''
        return `<b>${item.name}</b><br/>关联企业 ${COUNT.format(item.count)} 家<br/>占已分类企业 ${pct(labeled ? item.count / labeled : 0)}`
      },
    },
    xAxis: {
      type: 'value',
      name: '企业数（家）',
      nameTextStyle: AXIS_NAME,
      nameGap: 8,
      splitNumber: 3,
      axisLabel: { color: '#607080', fontSize: 9, formatter: (value: number) => value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${value}` },
      splitLine: { lineStyle: { color: '#E8EDF2' } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      name: '小类',
      nameLocation: 'start',
      nameGap: 14,
      nameTextStyle: AXIS_NAME,
      data: [...topMinors].reverse().map((minor) => minor.name),
      axisLabel: { color: '#607080', fontSize: 9, width: 148, overflow: 'truncate' },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [{
      type: 'bar',
      barMaxWidth: 14,
      data: [...topMinors].reverse().map((minor) => ({ value: minor.count, itemStyle: { color: minor.color, borderRadius: [0, 4, 4, 0] } })),
      label: { show: true, position: 'right', color: '#607080', fontSize: 9, formatter: (params: any) => COUNT.format(Number(params.value ?? 0)) },
    }],
  }

  // ---- A. annual overview: additions vs cumulative ----
  const annualYears = annual.map((row) => row.year)
  const yearAxisLabel = { color: '#607080', fontSize: 9, interval: Math.max(0, Math.ceil(annualYears.length / 7) - 1) }
  const yearAxis = (): XAXisComponentOption => ({
    type: 'category',
    data: annualYears,
    name: '注册年份',
    nameLocation: 'middle',
    nameGap: 28,
    nameTextStyle: AXIS_NAME,
    axisLabel: yearAxisLabel,
    axisLine: { lineStyle: { color: '#E8EDF2' } },
    axisTick: { show: false },
  })
  const countAxis = (view: 'add' | 'cum'): YAXisComponentOption => ({
    type: 'value',
    name: view === 'add' ? '企业数（家，当年新增）' : '企业数（家，累计）',
    nameTextStyle: AXIS_NAME,
    axisLabel: { color: '#607080', fontSize: 9 },
    splitLine: { lineStyle: { color: '#E8EDF2' } },
  })
  const legendTop = (bottom = false) => ({
    top: bottom ? undefined : 0,
    bottom: bottom ? 0 : undefined,
    left: 'center',
    textStyle: { color: '#607080', fontSize: 10 },
    itemWidth: 10,
    itemHeight: 10,
  })

  const coreRatio = (row: { totals: Record<string, number> }) => {
    const value = read(row.totals, `${caliber}.labeled`)
    return value ? Math.round((read(row.totals, `${caliber}.core`) / value) * 1000) / 10 : 0
  }

  const overviewAnnualOption = (view: 'add' | 'cum'): EChartsOption => {
    const seriesRows = view === 'add' ? annual : annualCum
    return {
      color: ['#5E9FD8', '#0B9F92', '#1F2A36'],
      grid: { left: 58, right: 58, top: 48, bottom: 42, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number }>
          const index = list[0]?.dataIndex ?? 0
          const addRow = annual[index]
          const cumRow = annualCum[index]
          const addLabeled = read(addRow?.totals, `${caliber}.labeled`)
          const cumLabeled = read(cumRow?.totals, `${caliber}.labeled`)
          const addCore = read(addRow?.totals, `${caliber}.core`)
          const cumCore = read(cumRow?.totals, `${caliber}.core`)
          return `<b>${annualYears[index]} 年</b>`
            + `<br/>已分类企业：当年新增 ${COUNT.format(addLabeled)} 家 ｜ 截至该年累计 ${COUNT.format(cumLabeled)} 家`
            + `<br/>核心产业企业：当年新增 ${COUNT.format(addCore)} 家 ｜ 截至该年累计 ${COUNT.format(cumCore)} 家`
            + `<br/>核心占比：当年 ${pct(addLabeled ? addCore / addLabeled : 0)} ｜ 累计 ${pct(cumLabeled ? cumCore / cumLabeled : 0)}`
            + `<br/><span style="color:#607080">当前为${view === 'add' ? '逐年新增' : '累计总量'}视图；占比分母为同期已分类企业</span>`
        },
      },
      legend: { ...legendTop(), data: ['已分类企业', '核心产业企业', '核心占比'] },
      xAxis: yearAxis(),
      yAxis: [
        countAxis(view),
        {
          type: 'value',
          name: '核心占比（%）',
          max: 100,
          nameTextStyle: AXIS_NAME,
          axisLabel: { color: '#607080', fontSize: 9, formatter: '{value}%' },
          splitLine: { show: false },
        },
      ],
      series: [
        { name: '已分类企业', type: 'bar', barMaxWidth: 14, data: seriesRows.map((row) => read(row.totals, `${caliber}.labeled`)), itemStyle: { borderRadius: [2, 2, 0, 0] } },
        { name: '核心产业企业', type: 'line', smooth: 0.25, symbol: 'circle', symbolSize: 4, lineStyle: { width: 2.2 }, data: seriesRows.map((row) => read(row.totals, `${caliber}.core`)) },
        { name: '核心占比', type: 'line', yAxisIndex: 1, smooth: 0.25, symbol: 'circle', symbolSize: 3, lineStyle: { width: 1.8, type: 'dashed' }, data: seriesRows.map((row) => coreRatio(row)) },
      ],
    }
  }

  const majorAnnualOption = (view: 'add' | 'cum'): EChartsOption => {
    const seriesRows = view === 'add' ? annual : annualCum
    return {
      color: [...majors.map((major) => major.color), '#1F2A36'],
      grid: { left: 58, right: 18, top: 66, bottom: 42, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number; marker: string; seriesName: string; seriesType: string }>
          const index = list[0]?.dataIndex ?? 0
          const addRow = annual[index]
          const cumRow = annualCum[index]
          const lines = list.filter((item) => item.seriesType === 'bar').map((item) => {
            const major = majors.find((entry) => entry.name === item.seriesName)
            const addValue = read(addRow?.totals, `${caliber}.mainMajor.${major?.code ?? ''}`)
            const cumValue = read(cumRow?.totals, `${caliber}.mainMajor.${major?.code ?? ''}`)
            return `${item.marker}${item.seriesName}：当年新增 ${COUNT.format(addValue)} 家 ｜ 截至该年累计 ${COUNT.format(cumValue)} 家`
          })
          return `<b>${annualYears[index]} 年</b><br/>${lines.join('<br/>')}`
            + `<br/><span style="color:#607080">四类互斥、合计 = 已分类企业：当年 ${COUNT.format(read(addRow?.totals, `${caliber}.labeled`))} 家 ｜ 累计 ${COUNT.format(read(cumRow?.totals, `${caliber}.labeled`))} 家</span>`
        },
      },
      legend: { ...legendTop(), data: [...majors.map((major) => major.name), '已分类企业（合计）'] },
      xAxis: yearAxis(),
      yAxis: countAxis(view),
      series: [
        ...majors.map((major) => ({
          name: major.name,
          type: 'bar' as const,
          stack: 'major',
          barMaxWidth: 18,
          data: seriesRows.map((row) => read(row.totals, `${caliber}.mainMajor.${major.code}`)),
        })),
        {
          name: '已分类企业（合计）',
          type: 'line' as const,
          smooth: 0.25,
          symbol: 'circle',
          symbolSize: 4,
          lineStyle: { width: 2, type: 'dashed' as const },
          itemStyle: { color: '#1F2A36' },
          data: seriesRows.map((row) => read(row.totals, `${caliber}.labeled`)),
        },
      ],
    }
  }

  // ---- D. core / non-core (mutually exclusive labels) ----
  const coreOnly = core
  const nonCoreOnly = nonCore

  // ---- D1. core share by city, annual add vs cumulative (nine lines, % axis) ----
  // Years whose classified count is below SMALL_DENOM are drawn as faint dots only:
  // a 0% / 100% share computed from 1-4 firms is noise, so it must not bend the line.
  const cityCoreShareOption = (view: 'add' | 'cum'): EChartsOption => {
    const pctKey = view === 'add' ? 'addPct' : 'cumPct'
    const denomKey = view === 'add' ? 'addLabeled' : 'cumLabeled'
    const coreKey = view === 'add' ? 'addCore' : 'cumCore'
    const viewName = view === 'add' ? '当年新增' : '截至该年累计'
    const smallDots: Array<{ value: [number, number]; itemStyle: { color: string; opacity: number } }> = []
    const lineSeries = cityCoreSeries.map((series) => {
      const focused = slice.city === 'all' || slice.city === series.city
      return {
        name: series.city,
        type: 'line' as const,
        smooth: 0.2,
        symbol: 'circle',
        symbolSize: 4,
        z: focused ? 3 : 2,
        lineStyle: { width: slice.city === 'all' ? 1.8 : focused ? 2.8 : 1.4, color: series.color, opacity: focused ? 1 : 0.5 },
        itemStyle: { color: series.color },
        emphasis: { focus: 'series' as const },
        data: series.points.map((point, i) => {
          const share = point[pctKey]
          if (share == null) return null
          if (point[denomKey] < SMALL_DENOM) {
            smallDots.push({ value: [i, share], itemStyle: { color: series.color, opacity: 0.4 } })
            return null
          }
          return share
        }),
      }
    })
    return {
      color: cityCoreSeries.map((series) => series.color),
      grid: { left: 50, right: 20, top: 56, bottom: 44, containLabel: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number; axisValue?: string | number }>
          // The category axis carries the year, so the tooltip index must come from
          // axisValue rather than dataIndex (a scatter series indexes its own points).
          const yearAtAxis = Number(list[0]?.axisValue)
          const index = annualYears.indexOf(yearAtAxis) >= 0 ? annualYears.indexOf(yearAtAxis) : list[0]?.dataIndex ?? 0
          const lines = [...cityCoreSeries]
            .sort((left, right) => (right.points[index]?.[pctKey] ?? -1) - (left.points[index]?.[pctKey] ?? -1))
            .map((series) => {
              const point = series.points[index]
              const denom = point?.[denomKey] ?? 0
              const share = point?.[pctKey]
              const flag = denom < SMALL_DENOM ? `（小样本：${viewName}仅 ${COUNT.format(denom)} 家，未连线）` : ''
              return `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${series.color};margin-right:5px"></span>`
                + `${series.city}：${share == null ? '—' : `${share.toFixed(1)}%`}（核心 ${COUNT.format(point?.[coreKey] ?? 0)} / 已分类 ${COUNT.format(denom)} 家）${flag}`
            })
          return `<b>${annualYears[index]} 年</b><br/>${lines.join('<br/>')}`
            + `<br/><span style="color:#607080">占比 = 核心 ÷ 已分类（${view === 'add' ? '当年新增' : '截至该年累计'}口径），按占比降序排列；浅色小点为分母不足 ${SMALL_DENOM} 家的年份</span>`
        },
      },
      legend: { ...legendTop(), type: 'scroll', data: cube.cities.slice() },
      xAxis: yearAxis(),
      yAxis: {
        type: 'value',
        name: '核心占比（%）',
        nameTextStyle: AXIS_NAME,
        min: 0,
        max: 100,
        interval: 20,
        axisLabel: { color: '#607080', fontSize: 9, formatter: '{value}%' },
        splitLine: { lineStyle: { color: '#E8EDF2' } },
      },
      series: [
        ...lineSeries,
        ...(smallDots.length
          ? [{
              name: '小样本年份',
              type: 'scatter' as const,
              symbolSize: 4,
              z: 1,
              itemStyle: { opacity: 0.4 },
              data: smallDots,
            }]
          : []),
      ],
    }
  }

  // ---- D2. core / non-core structure for the slice scope: stacked counts + share line ----
  const coreStructureAnnualOption = (view: 'add' | 'cum'): EChartsOption => {
    const seriesRows = view === 'add' ? annual : annualCum
    const smallDots: Array<{ value: [number, number]; itemStyle: { color: string; opacity: number } }> = []
    const shareData = seriesRows.map((row, i) => {
      const denom = read(row.totals, `${caliber}.labeled`)
      if (!denom) return null
      const share = Math.round((read(row.totals, `${caliber}.core`) / denom) * 1000) / 10
      if (denom < SMALL_DENOM) {
        smallDots.push({ value: [i, share], itemStyle: { color: '#1F2A36', opacity: 0.4 } })
        return null
      }
      return share
    })
    return {
      color: ['#0B9F92', '#8794A8', '#1F2A36'],
      grid: { left: 52, right: 52, top: 60, bottom: 42, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number }>
          const index = list[0]?.dataIndex ?? 0
          const addRow = annual[index]
          const cumRow = annualCum[index]
          const addLabeled = read(addRow?.totals, `${caliber}.labeled`)
          const addCore = read(addRow?.totals, `${caliber}.core`)
          const addNonCore = read(addRow?.totals, `${caliber}.nonCore`)
          const cumLabeled = read(cumRow?.totals, `${caliber}.labeled`)
          const cumCore = read(cumRow?.totals, `${caliber}.core`)
          const cumNonCore = read(cumRow?.totals, `${caliber}.nonCore`)
          return `<b>${annualYears[index]} 年</b>`
            + `<br/><span style="color:#0B9F92">■</span> 核心产业企业：当年新增 ${COUNT.format(addCore)} 家 ｜ 截至该年累计 ${COUNT.format(cumCore)} 家`
            + `<br/><span style="color:#8794A8">■</span> 非核心产业企业：当年新增 ${COUNT.format(addNonCore)} 家 ｜ 截至该年累计 ${COUNT.format(cumNonCore)} 家`
            + `<br/>已分类企业（堆叠合计）：当年新增 ${COUNT.format(addLabeled)} 家 ｜ 截至该年累计 ${COUNT.format(cumLabeled)} 家`
            + `<br/>核心占比（右轴）：当年 ${pct(addLabeled ? addCore / addLabeled : 0)} ｜ 累计 ${pct(cumLabeled ? cumCore / cumLabeled : 0)}`
            + `<br/><span style="color:#607080">当前为${view === 'add' ? '逐年新增' : '累计总量'}视图；占比分母为同期已分类企业</span>`
        },
      },
      legend: { ...legendTop(), data: ['核心产业企业', '非核心产业企业', '核心占比'] },
      xAxis: yearAxis(),
      yAxis: [
        countAxis(view),
        {
          type: 'value',
          name: '核心占比（%）',
          nameTextStyle: AXIS_NAME,
          min: 0,
          max: 100,
          interval: 25,
          axisLabel: { color: '#607080', fontSize: 9, formatter: '{value}%' },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: '核心产业企业',
          type: 'bar',
          stack: 'coreSplit',
          barMaxWidth: 18,
          itemStyle: { color: '#0B9F92' },
          data: seriesRows.map((row) => read(row.totals, `${caliber}.core`)),
        },
        {
          name: '非核心产业企业',
          type: 'bar',
          stack: 'coreSplit',
          barMaxWidth: 18,
          itemStyle: { color: '#8794A8', borderRadius: [3, 3, 0, 0] },
          data: seriesRows.map((row) => read(row.totals, `${caliber}.nonCore`)),
        },
        {
          name: '核心占比',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.25,
          symbol: 'circle',
          symbolSize: 4,
          z: 4,
          lineStyle: { width: 2, color: '#1F2A36' },
          itemStyle: { color: '#1F2A36' },
          data: shareData,
        },
        ...(smallDots.length
          ? [{
              name: '小样本占比',
              type: 'scatter' as const,
              yAxisIndex: 1,
              symbolSize: 4,
              z: 3,
              itemStyle: { opacity: 0.4 },
              data: smallDots,
            }]
          : []),
      ],
    }
  }

  // ---- E. chain (main chain position: exclusive, sums to labeled) ----
  const chainCards = cube.chains.map((chain, index) => ({
    name: chain,
    color: COLORS.chain[index],
    main: read(totals, `${caliber}.chainMain.${chain}`),
    presence: read(totals, `${caliber}.chainPresence.${chain}`),
    minorCount: cube.taxonomy.chainMinorCounts[chain] ?? 0,
  }))
  const chainTotal = chainCards.reduce((sum, card) => sum + card.presence, 0)

  const chainAnnualOption = (view: 'add' | 'cum'): EChartsOption => {
    const seriesRows = view === 'add' ? annual : annualCum
    return {
      color: [...COLORS.chain],
      grid: { left: 58, right: 18, top: 50, bottom: 42, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number; marker: string; seriesName: string }>
          const index = list[0]?.dataIndex ?? 0
          const addRow = annual[index]
          const cumRow = annualCum[index]
          const lines = list.map((item) => `${item.marker}${item.seriesName}：当年新增 ${COUNT.format(read(addRow?.totals, `${caliber}.chainMain.${item.seriesName}`))} 家 ｜ 截至该年累计 ${COUNT.format(read(cumRow?.totals, `${caliber}.chainMain.${item.seriesName}`))} 家`)
          return `<b>${annualYears[index]} 年</b><br/>${lines.join('<br/>')}`
            + `<br/><span style="color:#607080">主营链位四段互斥：当年合计 ${COUNT.format(read(addRow?.totals, `${caliber}.labeled`))} 家 ｜ 累计 ${COUNT.format(read(cumRow?.totals, `${caliber}.labeled`))} 家（= 已分类企业）</span>`
        },
      },
      legend: { ...legendTop(), data: [...cube.chains] },
      xAxis: yearAxis(),
      yAxis: countAxis(view),
      series: cube.chains.map((chain) => ({
        name: chain,
        type: 'bar' as const,
        stack: 'chain',
        barMaxWidth: 18,
        data: seriesRows.map((row) => read(row.totals, `${caliber}.chainMain.${chain}`)),
      })),
    }
  }

  const cityChainRows = [...rows].sort((left, right) => read(right.totals, `${caliber}.labeled`) - read(left.totals, `${caliber}.labeled`))
  const cityChainOption: EChartsOption = {
    color: COLORS.chain,
    grid: { left: 54, right: 18, top: 48, bottom: 42, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number; marker: string; seriesName: string; value: number }>
        const row = cityChainRows[list[0]?.dataIndex ?? 0]
        if (!row) return ''
        return `<b>${row.city}</b><br/>${list.map((item) => `${item.marker}${item.seriesName}：${COUNT.format(item.value ?? 0)} 家`).join('<br/>')}`
          + `<br/><span style="color:#607080">主营链位合计 ${COUNT.format(list.reduce((sum, item) => sum + Number(item.value ?? 0), 0))} 家 = 该市已分类企业 ${COUNT.format(read(row.totals, `${caliber}.labeled`))} 家</span>`
      },
    },
    legend: { ...legendTop(), data: [...cube.chains] },
    xAxis: {
      type: 'category',
      data: cityChainRows.map((row) => row.city.replace('市', '')),
      name: '城市',
      nameLocation: 'middle',
      nameGap: 28,
      nameTextStyle: AXIS_NAME,
      axisLabel: { color: '#607080', fontSize: 10 },
      axisLine: { lineStyle: { color: '#E8EDF2' } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      name: '企业数（家）',
      nameTextStyle: AXIS_NAME,
      axisLabel: { color: '#607080', fontSize: 9 },
      splitLine: { lineStyle: { color: '#E8EDF2' } },
    },
    series: cube.chains.map((chain) => ({
      name: chain,
      type: 'bar' as const,
      stack: 'chain',
      barMaxWidth: 26,
      data: cityChainRows.map((row) => read(row.totals, `${caliber}.chainMain.${chain}`)),
    })),
  }

  // ---- G. taxonomy table ----
  const taxonomyNodes = cube.taxonomy.minors
    .filter((minor) => (majorCode === 'all' || minor.majorCode === majorCode)
      && (!search || `${minor.code} ${minor.name} ${minor.middleName} ${minor.majorName}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())))
  const linkedMinors = minorRank.length

  // ---- H. national economy (slice-driven, sample field) ----
  const nationalOption: EChartsOption = {
    grid: { left: 92, right: 40, top: 30, bottom: 26, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = (Array.isArray(params) ? params : [params]) as Array<{ marker: string; name: string; value: number }>
        return `${list[0]?.marker ?? ''}${list[0]?.name ?? ''}<br/>样本记录 ${COUNT.format(list[0]?.value ?? 0)} 条`
      },
    },
    xAxis: {
      type: 'value',
      name: '样本记录数（条）',
      nameTextStyle: AXIS_NAME,
      nameGap: 8,
      axisLabel: { color: '#607080', fontSize: 9 },
      splitLine: { lineStyle: { color: '#E8EDF2' } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      name: '国民经济一级行业',
      nameLocation: 'start',
      nameGap: 14,
      nameTextStyle: AXIS_NAME,
      data: nationalIndustry.map(([name]) => name),
      axisLabel: { color: '#607080', fontSize: 9, width: 160, overflow: 'truncate' },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [{
      type: 'bar',
      barMaxWidth: 18,
      data: nationalIndustry.map(([, value]) => value),
      itemStyle: { color: '#1687E8', borderRadius: [0, 5, 5, 0] },
      label: { show: true, position: 'right', color: '#607080', fontSize: 9, formatter: (params: any) => COUNT.format(Number(params.value ?? 0)) },
    }],
  }

  // Computed after the early returns, so a plain IIFE rather than a hook.
  const nationalAnnual = (() => {
    const years: number[] = []
    for (let year = slice.from; year <= slice.to; year += 1) years.push(year)
    const source = ((data?.annual.breakdown ?? []) as BreakdownRow[]).filter((row) => {
      if (slice.city !== 'all' && row.city !== slice.city) return false
      return row.year >= slice.from && row.year <= slice.to
    })
    const industryTotals = new Map<string, number>()
    const byYear = new Map<number, Map<string, number>>()
    for (const row of source) {
      industryTotals.set(row.industry1, (industryTotals.get(row.industry1) ?? 0) + row.count)
      const bucket = byYear.get(row.year) ?? new Map<string, number>()
      bucket.set(row.industry1, (bucket.get(row.industry1) ?? 0) + row.count)
      byYear.set(row.year, bucket)
    }
    const top = [...industryTotals.entries()].sort((left, right) => right[1] - left[1]).slice(0, 6).map(([name]) => name)
    const otherName = '其他行业（其余合计）'
    const names = [...top, otherName]
    const add: Record<string, number[]> = Object.fromEntries(names.map((name) => [name, [] as number[]]))
    const addTotal: number[] = []
    for (const year of years) {
      const bucket = byYear.get(year) ?? new Map<string, number>()
      let total = 0
      for (const value of bucket.values()) total += value
      let topSum = 0
      for (const name of top) {
        const value = bucket.get(name) ?? 0
        add[name].push(value)
        topSum += value
      }
      add[otherName].push(total - topSum)
      addTotal.push(total)
    }
    const cum: Record<string, number[]> = {}
    for (const name of names) {
      let running = 0
      cum[name] = add[name].map((value) => { running += value; return running })
    }
    let totalRunning = 0
    const cumTotal = addTotal.map((value) => { totalRunning += value; return totalRunning })
    return { years, names, add, cum, addTotal, cumTotal }
  })()

  const nationalAnnualOption = (view: 'add' | 'cum'): EChartsOption => {
    const values = view === 'add' ? nationalAnnual.add : nationalAnnual.cum
    const palette = ['#1687E8', '#4FA3E3', '#7FB2D8', '#9BC2DE', '#B9D2E4', '#D5E3ED', '#A9B4BE']
    return {
      color: palette.slice(0, nationalAnnual.names.length),
      grid: { left: 58, right: 18, top: 78, bottom: 42, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number; marker: string; seriesName: string; value: number }>
          const index = list[0]?.dataIndex ?? 0
          const lines = list.map((item) => `${item.marker}${item.seriesName}：当年新增 ${COUNT.format(nationalAnnual.add[item.seriesName]?.[index] ?? 0)} 条 ｜ 截至该年累计 ${COUNT.format(nationalAnnual.cum[item.seriesName]?.[index] ?? 0)} 条`)
          return `<b>${nationalAnnual.years[index]} 年</b><br/>${lines.join('<br/>')}`
            + `<br/><span style="color:#607080">全行业合计（全部样本记录）：当年新增 ${COUNT.format(nationalAnnual.addTotal[index] ?? 0)} 条 ｜ 截至该年累计 ${COUNT.format(nationalAnnual.cumTotal[index] ?? 0)} 条</span>`
        },
      },
      legend: {
        ...legendTop(),
        data: nationalAnnual.names,
        formatter: (name: string) => name.length > 10 ? `${name.slice(0, 9)}…` : name,
      },
      xAxis: {
        type: 'category',
        data: nationalAnnual.years,
        name: '注册年份',
        nameLocation: 'middle',
        nameGap: 28,
        nameTextStyle: AXIS_NAME,
        axisLabel: { color: '#607080', fontSize: 9, interval: Math.max(0, Math.ceil(nationalAnnual.years.length / 7) - 1) },
        axisLine: { lineStyle: { color: '#E8EDF2' } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        name: view === 'add' ? '样本记录数（条，当年新增）' : '样本记录数（条，累计）',
        nameTextStyle: AXIS_NAME,
        axisLabel: { color: '#607080', fontSize: 9 },
        splitLine: { lineStyle: { color: '#E8EDF2' } },
      },
      series: nationalAnnual.names.map((name) => ({
        name,
        type: 'bar' as const,
        stack: 'industry',
        barMaxWidth: 18,
        data: values[name],
      })),
    }
  }

  return <div className="analysisPage industryPage">
    <PageTitle
      kicker="03 / INDUSTRIAL STRUCTURE"
      title="产业结构分析"
      description="只统计已分类企业：默认宽口径（15,358 家），可切「官方精确对应」高可信子集（6,898 家）。年度图默认把「逐年新增」与「累计总量」并排（左新增、右累计），可切换为只看其中一种；截面图标注「截面（当前切片）」。总览页含概览、城市结构、五维评价与目录来源；四大业态、核心与非核心、产业链、规模与生命周期见上方板块标签。"
      tag="4 大类 · 23 中类 · 65 小类"
    />

    <IndustrySliceBar cube={cube} slice={slice} mode={mode} totals={totals} read={read} onChange={change} onReset={reset} />

    <aside className="notice notice-info noticeFold">
      <strong>统计口径</strong>
      <div>
        <p className="noticeSummaryLine">
          宽口径 <b>{COUNT.format(cube.calibers.broad.labeledInScope)}</b> 家（默认）/ 官方精确对应 <b>{COUNT.format(cube.calibers.exact.labeledInScope)}</b> 家 · 当前切片 {COUNT.format(labeled)} 家已分类 · 累计为注册队列累计（非历史存量）
        </p>
        <div className="noticeActions">
          <button type="button" className="noticeToggle" aria-expanded={noticeOpen} aria-controls="industryNoticeBody" onClick={() => setNoticeOpen((value) => !value)}>
            {noticeOpen ? '收起全文' : '展开全文'}
          </button>
          <button type="button" className="noticeJump" onClick={goNotes}>查看口径与局限 →</button>
        </div>
        {noticeOpen && (
          <div className="noticeBody" id="industryNoticeBody">
            数据源为 <strong>{cube.source.folder}</strong>（{cube.source.files.join('、')}），分类标准为《低空经济及其核心产业统计分类（试行）》（发改低空〔2025〕1676号）。
            九市 2000—2025 原始主体 {COUNT.format(rawStudyCount)} 家中，纳入统计 {COUNT.format(cube.headline.inScopeEnterpriseCount)} 家；结构性排除 {COUNT.format(excludedCount)} 家（{excludedDetail}），不进入任何分母。
            研究期内：宽口径 <strong>{COUNT.format(cube.calibers.broad.labeledInScope)}</strong> 家（100% 归类，含兜底与产品归属推断），其中官方精确对应 <strong>{COUNT.format(cube.calibers.exact.labeledInScope)}</strong> 家（{pct(cube.calibers.exact.labeledInScope / cube.calibers.broad.labeledInScope)}）；本页以宽口径为默认主口径。
            当前切片：<strong>{scopeLabel} · {slice.from}—{slice.to} · {caliberMeta.label}</strong>，已分类企业 {COUNT.format(labeled)} 家。
            累计总量为<strong>按注册年份的队列累计</strong>（自切片起始年累计至该年），不是历史存续/在业存量，未扣除注销、迁出、吊销。
          </div>
        )}
      </div>
    </aside>

    <SectionTabs active={activeTab} onChange={onTabChange} />

    {activeTab === 'overview' && (
      <div className="sectionBoard" id="panel-overview" role="tabpanel" aria-labelledby="tab-overview" tabIndex={0}>
      <div className="subnav">
        <a href="#overview" onClick={(event) => jumpToAnchor(event, 'overview')}>A. 切片概览</a>
        <a href="#city" onClick={(event) => jumpToAnchor(event, 'city')}>B. 城市内部结构</a>
        <a href="#radar" onClick={(event) => jumpToAnchor(event, 'radar')}>G. 五维评价</a>
        <a href="#taxonomy" onClick={(event) => jumpToAnchor(event, 'taxonomy')}>H. 分类目录</a>
        <a href="#source" onClick={(event) => jumpToAnchor(event, 'source')}>I. 来源字段</a>
        <a href="#notes" onClick={(event) => jumpToAnchor(event, 'notes')}>! 口径与局限</a>
      </div>

      <div className="analysisSection" id="overview">
      <div className="sectionTitle"><div><span className="sectionIndex">A</span><div><h2>切片概览</h2><p>{scopeLabel} · {slice.from}—{slice.to} · {caliberMeta.label} · 只计已分类企业</p></div></div><span>{COUNT.format(labeled)} 家已分类</span></div>
      <section className="kpiGrid industryKpis">
        <KpiCard label="已分类企业" value={COUNT.format(labeled)} detail={`${scopeLabel} · ${slice.from}—${slice.to} 注册`} accent="teal" hint="按官方 65 小类归类、按企业唯一主体去重的企业；宽口径下全样本归类。" />
        <KpiCard label="核心产业企业" value={COUNT.format(core)} detail={`占已分类 ${pct(labeled ? core / labeled : 0)}`} accent="violet" hint="主营小类命中 36 个 ★ 核心小类的企业。" />
        <KpiCard label="主营制造" value={COUNT.format(manufacturing)} detail={`占已分类 ${pct(labeled ? manufacturing / labeled : 0)}`} accent="blue" hint="主营大类为低空制造业的企业。" />
        <KpiCard label="主营中游" value={COUNT.format(read(totals, `${caliber}.chainMain.中游`))} detail={`占已分类 ${pct(labeled ? read(totals, `${caliber}.chainMain.中游`) / labeled : 0)}`} accent="amber" hint="主营链位为中游（设施建设、飞行保障与平台运行）的企业。" />
        <KpiCard label="官方精确对应" value={COUNT.format(exactCount)} detail={`占已分类 ${pct(labeled ? exactCount / labeled : 0)}`} accent="green" hint="业务表述与官方 65 小类直接对应的企业，是宽口径的高可信子集。" />
      </section>
      <AnnualPair
        mode={mode}
        title="已分类企业与核心占比"
        eyebrow="CLASSIFIED ENTERPRISES BY REGISTRATION YEAR"
        ariaLabel="已分类企业与核心产业占比"
        addOption={overviewAnnualOption('add')}
        cumOption={overviewAnnualOption('cum')}
        note={withScope('按注册年份统计。柱为已分类企业，实线为其中核心产业企业，虚线为后者占同期已分类企业的比例；区间内每一年都在轴上，不跳年、不插值。左为当年新增，右为自切片起始年累计至该年；累计为注册队列累计，不是历史存续存量。左右纵轴量级不同，不可按柱高直接比较；核心占比在右图按累计口径计算，分母为同期已分类企业。')}
      />
    </div>

    <div className="analysisSection" id="city">
      <div className="sectionTitle"><div><span className="sectionIndex">B</span><div><h2>城市内部结构</h2><p>先看九市之间的总量对比，再看选中的单个城市内部构成</p></div></div><span>点击表格行可切换城市</span></div>
      <CityStructure cube={cube} slice={slice} mode={mode} rows={rows} read={read} onSelectCity={(city) => change({ city })} />
      <CityProfile cube={cube} slice={slice} totals={totals} read={read} />
    </div>

    <div className="analysisSection" id="radar">
      <div className="sectionTitle"><div><span className="sectionIndex">G</span><div><h2>城市五维评价</h2><p>规模、核心、链条、制造、动能的相对位置与综合得分</p></div></div><span>{slice.from}—{slice.to} · {caliberMeta.label}</span></div>
      <CityRadar
        cube={cube}
        slice={slice}
        scores={scores}
        selectedCity={slice.city}
        view={radarView}
        onChangeView={(view) => change({ radar: view })}
        onSelectCity={(city) => change({ city })}
      />
    </div>

    <div className="analysisSection taxonomyExplorer" id="taxonomy">
      <div className="sectionTitle"><div><span className="sectionIndex">H</span><div><h2>国家低空经济分类目录</h2><p>浏览中类、小类、核心属性、产业链映射及当前切片命中企业数</p></div></div><span>{BADGE} {taxonomyNodes.length} / {cube.taxonomy.minors.length} 个小类</span></div>
      <div className="taxonomyControls">
        <label><span>按大类筛选</span><select value={majorCode} onChange={(event) => setMajorCode(event.target.value)}><option value="all">全部四大类</option>{cube.taxonomy.majors.map((item) => <option value={item.code} key={item.code}>{item.name}</option>)}</select></label>
        <label className="taxonomySearch"><span>检索分类名称或代码</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="输入分类代码或关键词" /></label>
      </div>
      <div className="taxonomyTableWrap"><table className="dataTable"><thead><tr><th>小类代码</th><th>小类名称</th><th>中类</th><th>大类</th><th>核心属性</th><th>产业链</th><th>企业数</th><th>占已分类企业</th></tr></thead><tbody>{taxonomyNodes.map((node) => <tr key={node.code}>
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
      <div className="sectionTitle"><div><span className="sectionIndex">I</span><div><h2>国民经济行业来源字段</h2><p>来自九市企业主表的工商行业字段，跟随同一城市与年份切片</p></div></div><span>与低空国标分类分开</span></div>
      <ChartCard
        title="国民经济一级行业分布"
        eyebrow="SOURCE INDUSTRY FIELD"
        note={withScope(`截面（当前切片）：${scopeLabel} · ${slice.from}—${slice.to} · 样本记录（不受口径影响）；按样本记录数降序取前 12 个一级行业，其余未列出。`)}
        action={BADGE}
      >
        <Chart option={nationalOption} ariaLabel="国民经济一级行业来源字段分布" />
      </ChartCard>
      <AnnualPair
        mode={mode}
        title="国民经济一级行业逐年构成"
        eyebrow="SOURCE INDUSTRY BY YEAR"
        ariaLabel="国民经济一级行业逐年构成"
        addOption={nationalAnnualOption('add')}
        cumOption={nationalAnnualOption('cum')}
        note={withScope('按注册年份堆叠：当前切片内样本数前 6 的国民经济一级行业 + “其他行业（其余合计）”，堆叠合计 = 全部样本记录（不受口径影响，单位为条）。左为当年新增，右为自切片起始年累计至该年；累计为注册队列累计，不是历史存续存量。左右纵轴量级不同，不可按柱高直接比较。')}
      />
    </div>

    <div className="analysisSection industryLimits" id="notes">
      <div className="sectionTitle"><div><span className="sectionIndex">!</span><div><h2>口径说明与已知局限</h2><p>引用本站数字前请先读这一节</p></div></div><span>数据源与算法</span></div>
      <div className="limitsGrid">
        <article><h3>只统计纳入九市主体</h3><p>九市 2000—2025 原始主体 {COUNT.format(rawStudyCount)} 家中，纳入统计 {COUNT.format(cube.headline.inScopeEnterpriseCount)} 家（结构性排除 {COUNT.format(excludedCount)} 家：{excludedDetail}）。其中宽口径 {COUNT.format(cube.calibers.broad.labeledInScope)} 家（100%）获得官方 65 小类归类，官方精确对应 {COUNT.format(cube.calibers.exact.labeledInScope)} 家（{pct(cube.calibers.exact.labeledInScope / cube.calibers.broad.labeledInScope)}）。本页所有占比、构成、雷达与排名都以已分类集合为分母。</p></article>
        <article><h3>宽口径是描述性分类</h3><p>宽口径在直接业务证据之外，还采信产品归属、登记模板表述与行业/名称兜底，因此「已分类」不等于「有实证低空业务」。官方精确对应率 44.9%，即约一半企业的归类是推断而非直接证据；引用时请用「官方精确对应」口径观察高可信子集。</p></article>
        <article><h3>两个口径不能混用</h3><p>宽口径用于企业全景与城市/年度比较，官方精确对应用于高可信结构。两者分母不同（15,358 对 6,898），同一张图上的数字不可跨口径比较。</p></article>
        <article><h3>销售经销不等于制造</h3><p>仅有无人机销售经销的企业按产品归属归入制造小类，但业务角色标记为「销售经销」、官方精确对应=否，不能解读为实际制造活动。宽口径下上游占比偏高，部分即来源于此。</p></article>
        <article><h3>经营范围是登记行为</h3><p>登记≠实际经营，存在「登记了不做」「做了没登记」两类偏差；分公司与关联企业未做集团合并，本成果不构成企业主营业务调查结论。</p></article>
        <article><h3>企业规模（提供方标签）</h3><p>企业规模分组来自数据提供方「企业规模」原始标签（大型 / 中型 / 小型 / 微型 / 未标注），不是国统字〔2017〕213号统计口径划型——统计口径划型需同年从业人员、营业收入、资产总额，当前 0 家可判定；参保人数分组为社保参保快照（年份不一、缺失 26.7%），仅作人员规模代理，不等于从业人员；注册资本不用于规模划型。</p></article>
        <article><h3>企业生命周期（登记年龄与当前状态快照）</h3><p>登记年龄 = 2025 − 注册年份（2025-12-31 基准），不是低空业务经营年限（低空业务开始年份未知）；当前登记状态为 2025 年快照，不是逐年状态序列；退出记录只含可解析日期的 4,018 家（非存续 4,327 家），2017 年及以前仅 58 家，存在名录覆盖不足与存续者偏差，只作描述、不做生存分析。</p></article>
        <article><h3>年度图：逐年新增与累计总量</h3><p>所有年度图按注册年份归属，区间内每一年都给出数值（早期年份可能为 0，是实测零值而非缺测），不插值也不合并年份。逐年新增 = 该注册年当年企业数；累计总量 = 自当前切片起始年（from）累计至该年，末年累计等于切片总量，把起始年设为 2000 即从 2000 起累计。累计是「按注册年份的队列累计」，不是历史存续/在业存量，未扣除注销、迁出、吊销；注册年份分布也不代表全量工商年度新增注册。</p></article>
        <article><h3>五维评价与雷达</h3><p>五维评价是横截面打分：只对当前「城市 × 年份区间 × 口径」这一个切片，在九市之间归一化（最弱为 0、最强为 100），不做逐年拆解，换切片后五个维度整体重算，因此不同切片下的分数不可直接比较。雷达的「九市叠加」把九个城市画在同一坐标系，仅用于比较当前切片内的相对结构，不是经济体量、产值或创新能力的绝对评价。</p></article>
      </div>
      <p className="inlineDataNote">{cube.countingNote}</p>
    </div>
      <SectionPager active="overview" onChange={onTabChange} />
    </div>
    )}

    {activeTab === 'major' && (
      <div className="sectionBoard" id="panel-major" role="tabpanel" aria-labelledby="tab-major" tabIndex={0}>
    <div className="analysisSection" id="major">
      <div className="sectionTitle"><div><span className="sectionIndex">C</span><div><h2>国标四大业态</h2><p>按主营大类统计，四类互斥、之和等于已分类企业数</p></div></div><span>{COUNT.format(labeled)} 家已分类企业</span></div>
      <div className="majorDirectoryGrid">{majors.map((major, index) => <article className="majorDirectoryCard" key={major.code} style={{ '--major-color': major.color } as CSSProperties}>
        <div className="majorDirectoryTop"><span>{major.code}</span><b>{COUNT.format(major.count)}</b></div>
        <h3>{major.name}</h3>
        <div className="majorShareTrack"><i style={{ width: `${Math.min(100, labeled ? (major.count / labeled) * 100 : 0)}%`, background: major.color ?? COLORS.major[index] }} /></div>
        <div className="majorDirectoryFoot"><span>占已分类企业 {pct(labeled ? major.count / labeled : 0)}</span><span>涉及 {COUNT.format(major.presence)} 家</span></div>
      </article>)}</div>
      <div className="twoChartGrid taxonomyCharts">
        <ChartCard title="国标分类树状图" eyebrow="TAXONOMY TREEMAP" note={withScope('截面（当前切片）：显示 4 个大类；点击大类逐层下钻到中类、小类，面积为该切片内小类关联企业数（多标签，同一企业可命中多个小类）。')} action={BADGE}>
          <Chart option={treemapOption} ariaLabel="低空经济国家分类树状图" className="taxonomyTreemap" />
        </ChartCard>
        <ChartCard title="小类命中排名" eyebrow="TOP MINOR CATEGORIES" note={withScope(`截面（当前切片）：取当前切片前 10 小类；${linkedMinors} / 65 个小类在本切片中有命中，其余为 0（不是未知）。占比分母为已分类企业。`)} action={BADGE}>
          <Chart option={minorRankOption} ariaLabel="企业标签数最多的小类排名" />
        </ChartCard>
      </div>
      <AnnualPair
        mode={mode}
        title="四大业态年度构成"
        eyebrow="MAJOR MIX BY REGISTRATION YEAR"
        ariaLabel="四大业态年度构成"
        addOption={majorAnnualOption('add')}
        cumOption={majorAnnualOption('cum')}
        note={withScope('主营大类四类互斥；柱为各主营大类企业数，虚线为已分类企业合计，四类之和 = 已分类企业（分母为已分类企业）。左为当年新增，右为自切片起始年累计至该年；累计为注册队列累计，不是历史存续存量。左右纵轴量级不同，不可按柱高直接比较。')}
      />
    </div>

        <SectionPager active="major" onChange={onTabChange} />
      </div>
    )}

    {activeTab === 'core' && (
      <div className="sectionBoard" id="panel-core" role="tabpanel" aria-labelledby="tab-core" tabIndex={0}>
    <div className="analysisSection" id="core">
      <div className="sectionTitle"><div><span className="sectionIndex">D</span><div><h2>核心与非核心产业</h2><p>核心属性来自国标文件 36 个“★”小类，按企业主营小类判定，互斥且覆盖全部已分类企业</p></div></div><span>核心 {COUNT.format(core)} · 非核心 {COUNT.format(nonCore)}</span></div>
      <div className="coreTripleCards">
        <article><span className="coreSwatch" /><div><strong>核心产业企业</strong><small>占已分类 {pct(labeled ? core / labeled : 0)} · 主营小类命中 ★ 核心小类</small></div><b>{COUNT.format(core)}</b></article>
        <article><span className="nonCoreSwatch" /><div><strong>非核心产业企业</strong><small>占已分类 {pct(labeled ? nonCore / labeled : 0)} · 主营小类为非核心小类</small></div><b>{COUNT.format(nonCore)}</b></article>
        <article><span className="bothSwatch" /><div><strong>官方精确对应</strong><small>占已分类 {pct(labeled ? read(totals, 'broad.exact') / labeled : 0)} · 业务表述与官方 65 小类直接对应</small></div><b>{COUNT.format(read(totals, 'broad.exact'))}</b></article>
      </div>
      <div className="labelSplitBar" role="img" aria-label="已分类企业的核心与非核心构成">
        <i style={{ width: `${labeled ? (coreOnly / labeled) * 100 : 0}%`, background: '#0B9F92' }} />
        <i style={{ width: `${labeled ? (nonCoreOnly / labeled) * 100 : 0}%`, background: '#8794A8' }} />
      </div>
      <p className="inlineDataNote">
        核心与非核心为互斥标签：{COUNT.format(core)} + {COUNT.format(nonCore)} = {COUNT.format(labeled)} 家已分类企业，两者不重叠（当前切片截面）。
        核心属性按企业主营小类判定；多标签的次小类仅用于业态与链位构成，不改变核心属性标签。
      </p>
      <CityCoreSplit cube={cube} slice={slice} rows={rows} read={read} onSelectCity={(city) => change({ city })} />
      <AnnualPair
        mode={mode}
        title="各市核心占比年度对比"
        eyebrow="CORE SHARE BY CITY AND REGISTRATION YEAR"
        ariaLabel="九市核心占比年度对比"
        addOption={cityCoreShareOption('add')}
        cumOption={cityCoreShareOption('cum')}
        addHint="按注册年份，当年新增核心 ÷ 当年新增已分类（%）"
        cumHint="自切片起始年累计核心 ÷ 累计已分类（%）"
        note={withScope(`按城市绘制核心占比（核心产业企业 ÷ 已分类企业）。左为逐年新增口径（当年新增核心 ÷ 当年新增已分类），右为累计总量口径（截至该年累计核心 ÷ 截至该年累计已分类）；累计占比是队列占比，不是各年占比相加，末年累计占比 = 该切片截面核心占比。分母（当年新增或累计的已分类企业）少于 ${SMALL_DENOM} 家的年份不连线，仅以浅色小点示意（悬停仍显示数值与分子分母），避免 1–4 家企业造成的 0%／100% 假波动。当前范围：${scopeLabel}${slice.city === 'all' ? '（九市对比）' : `，选中的 ${slice.city} 高亮、其余城市淡化`}。左右两轴同为 0–100%，但口径不同，不按高低直接比较。`)}
      />
      <AnnualPair
        mode={mode}
        title="核心与非核心企业年度结构"
        eyebrow="CORE / NON-CORE STRUCTURE BY REGISTRATION YEAR"
        ariaLabel="核心与非核心企业年度结构"
        addOption={coreStructureAnnualOption('add')}
        cumOption={coreStructureAnnualOption('cum')}
        addHint="堆叠柱：当年新增企业数；折线（右轴）：核心占比"
        cumHint="堆叠柱：累计企业数；折线（右轴）：累计核心占比"
        note={withScope(`按注册年份统计。柱为核心产业企业（#0B9F92）与非核心产业企业（#8794A8），互斥标签，堆叠合计 = 已分类企业；折线为核心占比（右轴，0–100%，= 核心 ÷ 已分类）。左为当年新增，右为自切片起始年累计至该年；累计为注册队列累计，不是历史存续存量。分母少于 ${SMALL_DENOM} 家的年份折线不连接（仅浅色小点示意，悬停仍显示数值）。当前范围：${scopeLabel}（在切片栏切换城市可单看该市）。左右两图企业数纵轴量级不同，不可按柱高直接比较。`)}
      />
    </div>

        <SectionPager active="core" onChange={onTabChange} />
      </div>
    )}

    {activeTab === 'chain' && (
      <div className="sectionBoard" id="panel-chain" role="tabpanel" aria-labelledby="tab-chain" tabIndex={0}>
    <div className="analysisSection" id="chain">
      <div className="sectionTitle"><div><span className="sectionIndex">E</span><div><h2>产业链结构</h2><p>上中下游与横向支撑为研究分析映射，不是国家四大类的替代</p></div></div><span>上游24 · 中游12 · 下游12 · 横向支撑17</span></div>
      <div className="chainDirectoryGrid">{chainCards.map((card, index) => <article className="chainDirectoryCard" key={card.name} style={{ '--stage-color': card.color } as CSSProperties}>
        <div className="chainDirectoryHead"><span>0{index + 1}</span><h3>{card.name}</h3><b>{card.minorCount} 个小类</b></div>
        <div className="chainCountRow"><b>{COUNT.format(card.presence)}</b><span>涉及企业 · 占已分类 {pct(labeled ? card.presence / labeled : 0)}</span></div>
        <div className="chainShareTrack"><i style={{ width: `${Math.min(100, labeled ? (card.presence / labeled) * 100 : 0)}%`, background: card.color }} /></div>
        <div className="chainDirectoryFootNote">主营链位 {COUNT.format(card.main)} 家</div>
        <div className="chainTagList">{cube.taxonomy.minors.filter((minor) => minor.chain === card.name).map((minor) => <span key={minor.code}>{minor.name}</span>)}</div>
      </article>)}</div>
      <p className="inlineDataNote">同一企业可跨环节，四段「涉及」合计 {COUNT.format(chainTotal)} 大于 {COUNT.format(labeled)} 家已分类企业；「主营链位」四段互斥、合计等于已分类企业。横向支撑（{cube.taxonomy.lateralMinorCount} 个小类）单列为第四段，与上中下游并列。</p>
      <AnnualPair
        mode={mode}
        title="产业链环节年度走势"
        eyebrow="CHAIN MAIN POSITION BY REGISTRATION YEAR"
        ariaLabel="产业链主营链位年度走势"
        addOption={chainAnnualOption('add')}
        cumOption={chainAnnualOption('cum')}
        note={withScope('按注册年份统计的主营链位企业数（唯一归属，四段互斥，堆叠合计 = 已分类企业，分母为已分类企业）。左为当年新增，右为自切片起始年累计至该年；累计为注册队列累计，不是历史存续存量。此图不使用可重复计入的“涉及链位”；左右纵轴量级不同，不可按柱高直接比较。')}
      />
      <ChartCard
        title="九市产业链环节分布（主营链位）"
        eyebrow="CHAIN MAIN POSITION BY CITY"
        note={withScope('截面（当前切片）：按城市统计的主营链位企业数；四段互斥，堆叠合计 = 该市已分类企业数。与「涉及链位」多标签口径不同，不可混读。')}
        className="chainCityCard"
        action={BADGE}
      >
        <Chart option={cityChainOption} ariaLabel="九市主营链位企业分布" />
      </ChartCard>
    </div>

        <SectionPager active="chain" onChange={onTabChange} />
      </div>
    )}

    {activeTab === 'scale' && (
      <div className="sectionBoard" id="panel-scale" role="tabpanel" aria-labelledby="tab-scale" tabIndex={0}>
        <div className="boardIntro">
          <span className="sectionIndex">F</span>
          <div>
            <h2>规模与生命周期</h2>
            <p>企业主体属性维度：规模分组（提供方标签）、参保人数代理、登记年龄与当前登记状态；均为 2025 年快照口径，不是低空业务经营年限</p>
          </div>
        </div>
        <EnterpriseScale
          cube={cube}
          slice={slice}
          mode={mode}
          totals={totals}
          rows={rows}
          annual={annual}
          annualCum={annualCum}
          read={read}
          withScope={withScope}
          scopeLabel={scopeLabel}
          view={scaleView}
          onViewChange={setScaleView}
          onSelectCity={(city) => change({ city })}
        />
        <EnterpriseLifecycle
          cube={cube}
          slice={slice}
          totals={totals}
          rows={rows}
          annual={annual}
          read={read}
          withScope={withScope}
          scopeLabel={scopeLabel}
        />
        <SectionPager active="scale" onChange={onTabChange} />
      </div>
    )}

  </div>
}
