import { useState } from 'react'
import type { EChartsOption } from 'echarts'
import { Link } from 'react-router'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { GeoMap, type MapDatum } from '../../components/GeoMap'
import { KpiCard } from '../../components/KpiCard'
import { Notice } from '../../components/Notice'
import { PageTitle } from '../../components/PageTitle'
import { useInnovationData } from '../../services/innovation'
import { useBoundary } from '../../services/maps'
import type { CitySummary } from '../../types/innovation'
import { COLORS } from '../../utils/constants'
import { CollaborationPanel } from './CollaborationPanel'
import { EnterprisePanel } from './EnterprisePanel'
import { PatentExplorer } from './PatentExplorer'
import { ScopeCompareTable, type ScopeRow } from './ScopeCompareTable'
import {
  ALL_PATENT_COLOR,
  COUNT,
  LEVEL_COLOR,
  MAJOR_COLOR,
  MAJOR_ORDER,
  NINE_CITIES,
  TYPE_COLOR,
  fullCityName,
  pct,
  shortCityName,
} from './shared'

const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(16, 38, 58, .94)',
  borderWidth: 0,
  padding: [9, 12],
  textStyle: { color: '#E6EFF5', fontSize: 10 },
}

const METHOD_POINTS = [
  '数据源与版本：以 12.28 专利提取文件的 4 个工作表为唯一真值；数据版本 2026-12-28-V2，构建脚本 v2.0.0，技术规则 LOWALT-TECH-1.0。',
  '两阶段识别：第一阶段确定企业全部专利（65,093 件）；第二阶段按「组合文本证据及 IPC/CPC 候选辅助」规则识别低空技术专利，核验状态为规则分级，并非专家逐项人工复核。',
  '技术等级口径：技术 A 类 =「核心低空技术」，技术 B 类 =「低空支撑技术」，只使用「核心 / 支撑」；核心 + 支撑 = 低空技术专利（低空相关专利）。技术等级与企业侧 A 类样本无关。',
  '专利级与关联级：专利级按唯一申请号计数（低空 4,672 件，九市 4,643 件）；关联级按（企业, 专利）对计数（低空 4,685 条，九市 4,656 条）。13 件双企业专利各多计 1 条关联（核心 +4、支撑 +9）。',
  '主口径与全量：主口径为珠三角九市，进入九市图表、排行与企业榜单；全量为九市 + 非九市 7 家（名录）/ 2 家有低空专利企业，非九市低空 29 件（杭州 28、合肥 1）只在 A / H 披露差额。',
  '企业口径：有低空专利企业 643 家（九市 641，有核心 475 / 九市 473）；全部有专利企业 2,094 家（九市 2,090）；名录企业 15,742 家（九市 15,735）。企业榜单各列为关联级，合计 4,685 条而非 4,685 件专利。',
  '技术分类：每件专利只有 1 个主技术小类（13 个），三大类、11 个中类均由主技术小类汇总，互斥且可加总；其他低空技术标签为多标签（2,082 件专利、2,827 条、13 个小类），不可与主分类相加。',
  '时间口径：按申请年份统计；全部专利观测范围为 2000—2025 年，低空技术专利为 2009—2025 年。2025 年申请专利存在公开滞后，年末数值偏低，不宜单独解读为下降。',
  '共同申请：仅指当前口径下同一专利由 2 家关联企业共同拥有；低空 13 件、全部 42 件，均为同城，无跨市共同申请；不绘制网络图，不构造任何未观测到的合作边。',
  '未纳入统计：B 类待复核低空 569 条（关联级）主体证据不足，不计入任何合计，仅作上限参考；技术 C 类待核验 12,925 件（源表说明）未纳入统计。',
  '未公开字段：不发布统一社会信用代码、法定代表人、申请人地址与内部企业 ID；专利摘要与主权项来自源表，详情按分片懒加载。',
  '质量保证：构建脚本内建硬对账 + 独立校验脚本 + 单元测试；核验结果见 reports/INNOVATION_DATA_CHECK.md。',
]

const FLOW_PIPELINE = [
  { label: 'Source · 12.28 专利提取文件', note: '4 个源表：低空相关专利信息表 4,672 行 · 低空创新产出总表 15,742 行 · 全部专利信息表 65,093 行 · 创新产出总表 15,742 行' },
  { label: 'Stage 1 · 企业全部专利', note: '65,093 件全部专利（九市 65,012）· 2,094 家有专利企业（九市 2,090）· 名录 15,742 家（九市 15,735）' },
  { label: 'Stage 2 · 低空技术识别', note: '组合文本证据及 IPC/CPC 候选辅助 · 规则分级 · 核心 2,904 + 支撑 1,768 = 4,672 件（九市 4,643）' },
]
const FLOW_BRANCHES = [
  { label: '专利级 · 唯一申请号', note: '低空技术专利 4,672 件（九市 4,643；非九市 29：杭州 28、合肥 1）' },
  { label: '关联级 · 企业 × 专利', note: '企业—专利关联 4,685 条（九市 4,656）；13 件双企业专利各多计 1 条' },
  { label: '未纳入统计', note: 'B 类待复核低空 569 条（证据不足，仅作上限参考）· 技术 C 类待核验 12,925 件（源表说明）' },
]

export function InnovationPage() {
  const { data, loading, error } = useInnovationData()
  const boundary = useBoundary()
  const [cityFocus, setCityFocus] = useState('all')
  const [trendCity, setTrendCity] = useState('深圳')
  const [cityTrendMode, setCityTrendMode] = useState<'low' | 'all'>('low')
  const [mapMetric, setMapMetric] = useState<'low' | 'core' | 'support' | 'lowEnterprises'>('low')
  const [searchFocusId, setSearchFocusId] = useState<string | null>(null)

  if (loading) return <div className="analysisPage"><div className="pageLoading">创新产出数据载入中…</div></div>
  if (error || !data) {
    return <div className="analysisPage">
      <PageTitle kicker="INNOVATION OUTPUT" title="创新产出" description="基于低空技术专利（核心 + 支撑）的创新产出分析。" />
      <Notice tone="warning" title="数据加载失败">创新产出数据文件未能载入：{error ?? '未知错误'}。页面不会显示任何模拟数值，请检查 <code>/data/innovation/</code> 下的 JSON 是否已生成。</Notice>
    </div>
  }

  const { overview, annual, citySummary, cityAnnual, technology, enterprises, enterprisePatents, collaboration, patents } = data
  const { meta, scope, kpis, composition, otherTags, excluded } = overview
  const years = annual.years
  const yearLabels = years.map((row) => String(row.year))
  const patentMap = new Map(patents.patents.map((item) => [item.id, item]))
  const nineLowCoreEnterprises = citySummary.cities.reduce((sum, city) => sum + city.lowCoreEnterprises, 0)
  const nineGranted = citySummary.cities.reduce((sum, city) => sum + city.granted, 0)
  const nineIpcHit = citySummary.cities.reduce((sum, city) => sum + city.ipcHit, 0)
  const nineInvApply = citySummary.cities.reduce((sum, city) => sum + city.inventionApply, 0)
  const nineInvGrant = citySummary.cities.reduce((sum, city) => sum + city.inventionGrant, 0)
  const nineUtility = citySummary.cities.reduce((sum, city) => sum + city.utility, 0)

  /* ---- shared scope table rows (A + H) ----------------------------------- */
  const scopeRows: ScopeRow[] = [
    { label: '名录企业（家）', nine: scope.nine.enterprises, full: scope.full.enterprises, note: '源表企业名录 15,742 行；非九市 7 家' },
    { label: '有专利申请企业（家）', nine: scope.nine.patentEnterprises, full: scope.full.patentEnterprises, note: '至少关联 1 件全部专利' },
    { label: '全部专利（件，专利级）', nine: scope.nine.allPatents, full: scope.full.allPatents, note: '2000—2025 年申请；非九市 81 件' },
    { label: '全部专利（条，关联级）', nine: scope.nine.allLinks, full: scope.full.allLinks, note: '42 件双企业专利多计 42 条' },
    { label: '低空技术专利（件，专利级）', nine: scope.nine.lowPatents, full: scope.full.lowPatents, note: '核心 + 支撑；非九市 29 件（杭州 28、合肥 1）' },
    { label: '低空企业—专利关联（条，关联级）', nine: scope.nine.lowLinks, full: scope.full.lowLinks, note: '13 件双企业专利多计 13 条' },
    { label: '核心低空技术（件，专利级）', nine: scope.nine.corePatents ?? 0, full: scope.full.corePatents ?? 0, note: '技术 A 类：核心低空技术' },
    { label: '低空支撑技术（件，专利级）', nine: scope.nine.supportPatents ?? 0, full: scope.full.supportPatents ?? 0, note: '技术 B 类：低空支撑技术' },
    { label: '有低空专利企业（家）', nine: scope.nine.lowEnterprises, full: scope.full.lowEnterprises, note: '非九市 2 家（杭州、合肥）' },
    { label: '有核心低空技术专利企业（家）', nine: nineLowCoreEnterprises, full: enterprises.withCore, note: '至少 1 件核心低空技术专利' },
    { label: '低空专利已授权（件，专利级）', nine: nineGranted, full: composition.granted.patent.yes, note: '授权状态按源表；非九市 22 件' },
    { label: '低空 IPC/CPC 命中（件，专利级）', nine: nineIpcHit, full: composition.ipcHit.patent.yes, note: 'IPC/CPC 候选辅助命中标记' },
  ]

  const nonNineCities = scope.nonNine.cities
  const nonNineLow = nonNineCities.filter((item) => item.lowPatents > 0)

  /* ---- A. overview ------------------------------------------------------- */
  const compositionRows = [
    { label: '核心低空技术', patent: composition.level.patent.core, link: composition.level.link.core, note: '技术 A 类；关联级多 4 条' },
    { label: '低空支撑技术', patent: composition.level.patent.support, link: composition.level.link.support, note: '技术 B 类；关联级多 9 条' },
    { label: '发明申请', patent: composition.type.patent.inventionApply, link: composition.type.link.inventionApply, note: '低空类型之一' },
    { label: '发明授权', patent: composition.type.patent.inventionGrant, link: composition.type.link.inventionGrant, note: '关联级多 13 条' },
    { label: '实用新型', patent: composition.type.patent.utility, link: composition.type.link.utility, note: '低空类型之一' },
    { label: '外观设计', patent: composition.type.patent.design, link: composition.type.link.design, note: '低空技术专利无外观设计' },
    { label: '发明专利合计', patent: composition.type.patent.inventionApply + composition.type.patent.inventionGrant, link: composition.type.link.inventionApply + composition.type.link.inventionGrant, note: '发明申请 + 发明授权' },
    { label: '已授权', patent: composition.granted.patent.yes, link: composition.granted.link.yes, note: '专利级占 69.8%' },
    { label: '未授权', patent: composition.granted.patent.no, link: composition.granted.link.no, note: '授权状态为「否」' },
    { label: 'IPC/CPC 命中', patent: composition.ipcHit.patent.yes, link: composition.ipcHit.link.yes, note: '候选辅助命中' },
    { label: 'IPC/CPC 未命中', patent: composition.ipcHit.patent.no, link: composition.ipcHit.link.no, note: '仅文本证据' },
  ]

  /* ---- B. trend ---------------------------------------------------------- */
  const lowTrendOption: EChartsOption = {
    color: [LEVEL_COLOR.核心, LEVEL_COLOR.支撑, ALL_PATENT_COLOR],
    grid: { left: 48, right: 54, top: 42, bottom: 30, containLabel: true },
    tooltip: {
      trigger: 'axis',
      ...TOOLTIP_STYLE,
      formatter: (params: any) => {
        const index = params?.[0]?.dataIndex
        const row = years[index]
        if (!row) return ''
        return `<b>${row.year} 年</b><br/>核心低空技术：${COUNT.format(row.core)} 件<br/>低空支撑技术：${COUNT.format(row.support)} 件<br/>低空技术专利合计：${COUNT.format(row.low)} 件<br/><span style="color:#9FC3D8">累计至该年：${COUNT.format(row.cumulativeLow)} 件</span>`
      },
    },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 9 }, itemWidth: 10, itemHeight: 10 },
    xAxis: {
      type: 'category', data: yearLabels,
      axisLabel: { color: '#607080', fontSize: 8, interval: 4 },
      axisLine: { lineStyle: { color: '#E8EDF2' } },
    },
    yAxis: [
      { type: 'value', name: '年度新增（件）', nameTextStyle: { color: '#8493a1', fontSize: 8 }, axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
      { type: 'value', name: '累计（件）', nameTextStyle: { color: '#8493a1', fontSize: 8 }, axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { show: false } },
    ],
    series: [
      {
        name: '核心低空技术', type: 'bar', stack: 'low', barMaxWidth: 16, data: years.map((row) => row.core), emphasis: { focus: 'series' },
        markArea: {
          silent: true,
          itemStyle: { color: 'rgba(120,140,160,.085)' },
          label: { show: true, position: 'insideTop', color: '#8b99a6', fontSize: 8, formatter: '2009 年前无低空技术专利记录' },
          data: [[{ xAxis: yearLabels[0] }, { xAxis: '2008' }]],
        },
      },
      { name: '低空支撑技术', type: 'bar', stack: 'low', barMaxWidth: 16, data: years.map((row) => row.support), itemStyle: { borderRadius: [3, 3, 0, 0] }, emphasis: { focus: 'series' } },
      { name: '累计低空技术专利', type: 'line', yAxisIndex: 1, smooth: 0.2, symbol: 'none', lineStyle: { width: 2.2 }, data: years.map((row) => row.cumulativeLow) },
    ],
  }

  const allTrendOption: EChartsOption = {
    color: [TYPE_COLOR.发明申请, TYPE_COLOR.发明授权, TYPE_COLOR.实用新型, '#A9B4BE'],
    grid: { left: 48, right: 20, top: 38, bottom: 30, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...TOOLTIP_STYLE, valueFormatter: (value) => `${COUNT.format(Number(value))} 件` },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 9 }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: yearLabels, axisLabel: { color: '#607080', fontSize: 8, interval: 4 }, axisLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: [
      { name: '发明申请', type: 'bar', stack: 'all', barMaxWidth: 16, data: years.map((row) => row.allInventionApply), emphasis: { focus: 'series' } },
      { name: '发明授权', type: 'bar', stack: 'all', barMaxWidth: 16, data: years.map((row) => row.allInventionGrant), emphasis: { focus: 'series' } },
      { name: '实用新型', type: 'bar', stack: 'all', barMaxWidth: 16, data: years.map((row) => row.allUtility), emphasis: { focus: 'series' } },
      { name: '外观设计', type: 'bar', stack: 'all', barMaxWidth: 16, data: years.map((row) => row.allDesign), itemStyle: { borderRadius: [3, 3, 0, 0] }, emphasis: { focus: 'series' } },
    ],
  }

  const lowTypeTrendOption: EChartsOption = {
    color: [TYPE_COLOR.发明申请, TYPE_COLOR.发明授权, TYPE_COLOR.实用新型],
    grid: { left: 48, right: 20, top: 38, bottom: 30, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...TOOLTIP_STYLE, valueFormatter: (value) => `${COUNT.format(Number(value))} 件` },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 9 }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: yearLabels, axisLabel: { color: '#607080', fontSize: 8, interval: 4 }, axisLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: [
      { name: '发明申请', type: 'bar', stack: 'lowtype', barMaxWidth: 16, data: years.map((row) => row.inventionApply), emphasis: { focus: 'series' } },
      { name: '发明授权', type: 'bar', stack: 'lowtype', barMaxWidth: 16, data: years.map((row) => row.inventionGrant), emphasis: { focus: 'series' } },
      { name: '实用新型', type: 'bar', stack: 'lowtype', barMaxWidth: 16, data: years.map((row) => row.utility), itemStyle: { borderRadius: [3, 3, 0, 0] }, emphasis: { focus: 'series' } },
    ],
  }

  /* ---- C. space ---------------------------------------------------------- */
  const mapMetrics = [
    { key: 'low' as const, label: `低空技术专利 ${COUNT.format(kpis.nine.lowPatents)}` },
    { key: 'core' as const, label: `核心低空技术 ${COUNT.format(kpis.nine.corePatents)}` },
    { key: 'support' as const, label: `低空支撑技术 ${COUNT.format(kpis.nine.supportPatents)}` },
    { key: 'lowEnterprises' as const, label: `有低空专利企业 ${COUNT.format(kpis.nine.lowEnterprises)}` },
  ]
  const mapMetricLabel = mapMetrics.find((item) => item.key === mapMetric)?.label ?? ''
  const mapValue = (city: CitySummary) => {
    if (mapMetric === 'low') return city.low
    if (mapMetric === 'core') return city.core
    if (mapMetric === 'support') return city.support
    return city.lowEnterprises
  }
  const mapItems: MapDatum[] = citySummary.cities.map((city) => ({
    name: fullCityName(city.city),
    value: mapValue(city),
    primary: `低空 ${COUNT.format(city.low)} · 核心 ${COUNT.format(city.core)} · 支撑 ${COUNT.format(city.support)}`,
    secondary: `${COUNT.format(city.lowEnterprises)} 家有低空专利企业 · 占九市 ${pct(city.share)} · 全部专利 ${COUNT.format(city.all)}`,
  }))
  const mapMax = Math.max(...mapItems.map((item) => Number(item.value ?? 0)), 1)
  const focusedCity = cityFocus === 'all' ? null : citySummary.cities.find((item) => item.city === cityFocus) ?? null

  const rankedCities = [...citySummary.cities].sort((left, right) => mapValue(right) - mapValue(left))
  const cityRankOption: EChartsOption = {
    grid: { left: 8, right: 52, top: 8, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      ...TOOLTIP_STYLE,
      formatter: (params: any) => {
        const city = rankedCities[params?.[0]?.dataIndex]
        if (!city) return ''
        return `<b>${city.city}</b><br/>低空技术专利：${COUNT.format(city.low)} 件<br/>核心 ${COUNT.format(city.core)} · 支撑 ${COUNT.format(city.support)}<br/>有低空专利企业 ${COUNT.format(city.lowEnterprises)} 家<br/>全部专利 ${COUNT.format(city.all)} 件`
      },
    },
    xAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: {
      type: 'category', inverse: true,
      data: rankedCities.map((city) => city.city),
      axisLabel: { color: '#607080', fontSize: 9 }, axisLine: { show: false }, axisTick: { show: false },
    },
    series: [{
      type: 'bar', barMaxWidth: 16,
      data: rankedCities.map((city) => ({
        value: mapValue(city),
        itemStyle: { color: COLORS.cities[NINE_CITIES.indexOf(city.city)] ?? '#1687E8', borderRadius: [0, 4, 4, 0] },
      })),
      label: { show: true, position: 'right', color: '#607080', fontSize: 8, formatter: (params: any) => COUNT.format(Number(params.value)) },
    }],
  }

  const cityTypeOption: EChartsOption = {
    color: [TYPE_COLOR.发明申请, TYPE_COLOR.发明授权, TYPE_COLOR.实用新型],
    grid: { left: 44, right: 18, top: 34, bottom: 58, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...TOOLTIP_STYLE, valueFormatter: (value) => `${COUNT.format(Number(value))} 件` },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 9 }, itemWidth: 10, itemHeight: 10 },
    xAxis: {
      type: 'category', data: citySummary.cities.map((city) => city.city),
      axisLabel: { color: '#607080', fontSize: 8, interval: 0, rotate: 34, margin: 10 },
      axisLine: { lineStyle: { color: '#E8EDF2' } },
    },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: [
      { name: '发明申请', type: 'bar', stack: 'type', barMaxWidth: 22, data: citySummary.cities.map((city) => city.inventionApply), emphasis: { focus: 'series' } },
      { name: '发明授权', type: 'bar', stack: 'type', barMaxWidth: 22, data: citySummary.cities.map((city) => city.inventionGrant), emphasis: { focus: 'series' } },
      { name: '实用新型', type: 'bar', stack: 'type', barMaxWidth: 22, data: citySummary.cities.map((city) => city.utility), itemStyle: { borderRadius: [3, 3, 0, 0] }, emphasis: { focus: 'series' } },
    ],
  }

  const cityMajorOption: EChartsOption = {
    color: MAJOR_ORDER.map((name) => MAJOR_COLOR[name]),
    grid: { left: 44, right: 18, top: 34, bottom: 58, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...TOOLTIP_STYLE, valueFormatter: (value) => `${COUNT.format(Number(value))} 件` },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 9 }, itemWidth: 10, itemHeight: 10 },
    xAxis: {
      type: 'category', data: citySummary.cities.map((city) => city.city),
      axisLabel: { color: '#607080', fontSize: 8, interval: 0, rotate: 34, margin: 10 },
      axisLine: { lineStyle: { color: '#E8EDF2' } },
    },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: MAJOR_ORDER.map((name, index) => ({
      name, type: 'bar', stack: 'major', barMaxWidth: 22,
      data: citySummary.cities.map((city) => technology.cityMajor[city.city]?.[name] ?? 0),
      ...(index === MAJOR_ORDER.length - 1 ? { itemStyle: { borderRadius: [3, 3, 0, 0] } } : {}),
      emphasis: { focus: 'series' },
    })),
  }

  const cityRows = cityAnnual.cities[trendCity] ?? []
  const cityTrendOption: EChartsOption = {
    color: cityTrendMode === 'low' ? [LEVEL_COLOR.核心, LEVEL_COLOR.支撑] : [ALL_PATENT_COLOR],
    grid: { left: 48, right: 20, top: 38, bottom: 30, containLabel: true },
    tooltip: {
      trigger: 'axis', axisPointer: { type: 'shadow' }, ...TOOLTIP_STYLE,
      formatter: (params: any) => {
        const index = params?.[0]?.dataIndex
        const row = cityRows[index]
        if (!row) return ''
        if (cityTrendMode === 'all') return `<b>${trendCity} ${row.year} 年</b><br/>全部专利：${COUNT.format(row.all)} 件`
        return `<b>${trendCity} ${row.year} 年</b><br/>核心低空技术：${COUNT.format(row.core)} 件<br/>低空支撑技术：${COUNT.format(row.support)} 件<br/>低空技术专利合计：${COUNT.format(row.low)} 件`
      },
    },
    ...(cityTrendMode === 'low' ? { legend: { top: 0, textStyle: { color: '#607080', fontSize: 9 }, itemWidth: 10, itemHeight: 10 } } : {}),
    xAxis: { type: 'category', data: yearLabels, axisLabel: { color: '#607080', fontSize: 8, interval: 4 }, axisLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: cityTrendMode === 'low'
      ? [
        { name: '核心低空技术', type: 'bar', stack: 'cityLow', barMaxWidth: 18, data: cityRows.map((row) => row.core), emphasis: { focus: 'series' } },
        { name: '低空支撑技术', type: 'bar', stack: 'cityLow', barMaxWidth: 18, data: cityRows.map((row) => row.support), itemStyle: { borderRadius: [3, 3, 0, 0] }, emphasis: { focus: 'series' } },
      ]
      : [{ name: '全部专利', type: 'bar', barMaxWidth: 18, data: cityRows.map((row) => row.all), itemStyle: { borderRadius: [3, 3, 0, 0], color: ALL_PATENT_COLOR }, emphasis: { focus: 'series' } }],
  }

  /* ---- D. technology ----------------------------------------------------- */
  const sortedMinor = [...technology.minor].sort((left, right) => right.patent - left.patent)
  const sortedMid = [...technology.mid].sort((left, right) => right.patent - left.patent)
  const sortedOtherTags = [...technology.otherTags.rows].sort((left, right) => right.count - left.count)

  const minorOption: EChartsOption = {
    grid: { left: 8, right: 50, top: 8, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'axis', axisPointer: { type: 'shadow' }, ...TOOLTIP_STYLE,
      formatter: (params: any) => {
        const row = sortedMinor[params?.[0]?.dataIndex]
        if (!row) return ''
        return `<b>${row.code} ${row.name}</b><br/>${row.major} / ${row.mid}<br/>专利级 ${COUNT.format(row.patent)} 件（核心 ${COUNT.format(row.core)} · 支撑 ${COUNT.format(row.support)}）<br/>关联级 ${COUNT.format(row.links)} 条 · 占 ${pct(row.share)}`
      },
    },
    xAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: {
      type: 'category', inverse: true,
      data: sortedMinor.map((row) => `${row.code} ${row.name}`),
      axisLabel: { color: '#607080', fontSize: 8, width: 150, overflow: 'truncate' }, axisLine: { show: false }, axisTick: { show: false },
    },
    series: [{
      type: 'bar', barMaxWidth: 13,
      data: sortedMinor.map((row) => ({
        value: row.patent,
        itemStyle: { color: MAJOR_COLOR[row.major] ?? '#1687E8', borderRadius: [0, 4, 4, 0] },
      })),
      label: { show: true, position: 'right', color: '#607080', fontSize: 8, formatter: (params: any) => COUNT.format(Number(params.value)) },
    }],
  }

  const midOption: EChartsOption = {
    grid: { left: 8, right: 50, top: 8, bottom: 8, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...TOOLTIP_STYLE, valueFormatter: (value) => `${COUNT.format(Number(value))} 件` },
    xAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: {
      type: 'category', inverse: true,
      data: sortedMid.map((row) => row.name),
      axisLabel: { color: '#607080', fontSize: 8, width: 110, overflow: 'truncate' }, axisLine: { show: false }, axisTick: { show: false },
    },
    series: [{
      type: 'bar', barMaxWidth: 14,
      data: sortedMid.map((row) => ({
        value: row.patent,
        itemStyle: { color: MAJOR_COLOR[row.major] ?? '#1687E8', borderRadius: [0, 4, 4, 0] },
      })),
      label: { show: true, position: 'right', color: '#607080', fontSize: 8, formatter: (params: any) => COUNT.format(Number(params.value)) },
    }],
  }

  const otherTagOption: EChartsOption = {
    grid: { left: 8, right: 48, top: 8, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'axis', axisPointer: { type: 'shadow' }, ...TOOLTIP_STYLE,
      formatter: (params: any) => {
        const row = sortedOtherTags[params?.[0]?.dataIndex]
        if (!row) return ''
        return `<b>${row.code} ${row.name}</b><br/>${row.major}<br/>标签命中 ${COUNT.format(row.count)} 条`
      },
    },
    xAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: {
      type: 'category', inverse: true,
      data: sortedOtherTags.map((row) => `${row.code} ${row.name}`),
      axisLabel: { color: '#607080', fontSize: 8, width: 160, overflow: 'truncate' }, axisLine: { show: false }, axisTick: { show: false },
    },
    series: [{
      type: 'bar', barMaxWidth: 13,
      data: sortedOtherTags.map((row) => ({
        value: row.count,
        itemStyle: { color: MAJOR_COLOR[row.major] ?? '#1687E8', borderRadius: [0, 4, 4, 0] },
      })),
      label: { show: true, position: 'right', color: '#607080', fontSize: 8, formatter: (params: any) => COUNT.format(Number(params.value)) },
    }],
  }

  const openPatentFromEnterprise = (id: string) => {
    setSearchFocusId(id)
    window.setTimeout(() => document.getElementById('search')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

  return <div className="analysisPage innovationPage">
    <PageTitle
      kicker="INNOVATION OUTPUT"
      title="创新产出"
      description="Patent-based Innovation Performance of the Low-altitude Economy in the Pearl River Delta, 2000–2025. 使用 12.28 最新专利提取数据，以低空技术专利（核心低空技术 + 低空支撑技术）为口径，展示总体概览、时间演变、九市空间分布、低空技术领域、企业创新主体、共同申请与专利检索。"
      tag={`${meta.dataVersion} · 九市低空技术专利 ${COUNT.format(kpis.nine.lowPatents)} 件`}
    />

    <Notice tone="info" title="口径提示：主口径为珠三角九市">
      本模块使用 12.28 专利提取数据独立样本（4 个源表），不与首页 / 产业模块筛选联动。低空技术专利 = 核心低空技术 + 低空支撑技术（专利级按唯一申请号计数；关联级按企业—专利对计数，每处均标注）。主口径为珠三角九市；全量含 7 家非九市企业（低空专利 29 件：杭州 28、合肥 1），仅在 A / H 板块披露差额，不进入九市图表与排行。全量口径：低空技术专利 4,672 件（关联级 4,685 条）、有低空专利企业 643 家、全部专利 65,093 件（关联级 65,135 条）、有专利企业 2,094 家。
    </Notice>

    <div className="subnav innovationNav">
      <a href="#overview">A. 总体概览</a><a href="#trend">B. 时间演变</a><a href="#space">C. 九市空间分布</a>
      <a href="#tech">D. 低空技术领域</a><a href="#actors">E. 企业创新主体</a><a href="#collab">F. 共同申请</a>
      <a href="#search">G. 低空专利检索</a><a href="#method">H. 口径与方法</a>
    </div>

    {/* ================= A. overview ================= */}
    <div className="analysisSection" id="overview">
      <div className="sectionTitle"><div><span className="sectionIndex">A</span><div><h2>创新产出总体概览</h2><p>先看专利级总量，再看企业—专利关联级；主口径珠三角九市，全量差额同时披露</p></div></div><span>全量：低空 4,672 件 / 关联 4,685 条 · 非九市 7 家 / 29 件</span></div>
      <section className="kpiGrid innovationKpis" aria-label="创新产出核心指标（九市主口径）">
        <KpiCard label="低空技术专利（九市 · 专利级）" value={COUNT.format(kpis.nine.lowPatents)} detail={`核心 ${COUNT.format(kpis.nine.corePatents)} + 支撑 ${COUNT.format(kpis.nine.supportPatents)}；全量 ${COUNT.format(kpis.full.lowPatents)}（+29）`} accent="teal" hint="低空技术专利（核心 + 支撑）按唯一申请号计数；主口径为珠三角九市 4,643 件，全量 4,672 件，差额 29 件来自非九市（杭州 28、合肥 1）。" />
        <KpiCard label="核心低空技术（九市 · 专利级）" value={COUNT.format(kpis.nine.corePatents)} detail={`占九市低空 ${pct(kpis.nine.corePatents / kpis.nine.lowPatents)}；全量 ${COUNT.format(kpis.full.corePatents)}`} accent="teal" hint="技术 A 类 = 核心低空技术；核心 + 支撑 = 低空技术专利。技术等级只使用「核心 / 支撑」，与企业侧 A 类样本无关。" />
        <KpiCard label="低空支撑技术（九市 · 专利级）" value={COUNT.format(kpis.nine.supportPatents)} detail={`占九市低空 ${pct(kpis.nine.supportPatents / kpis.nine.lowPatents)}；全量 ${COUNT.format(kpis.full.supportPatents)}`} accent="amber" hint="技术 B 类 = 低空支撑技术；与核心低空技术互斥且可加总为低空技术专利。" />
        <KpiCard label="有低空专利企业（九市）" value={COUNT.format(kpis.nine.lowEnterprises)} detail={`全量 ${COUNT.format(kpis.full.lowEnterprises)}（+2）；有核心专利 ${COUNT.format(nineLowCoreEnterprises)} 家`} accent="blue" hint="至少关联 1 件低空技术专利的企业；九市 641 家，全量 643 家（另有杭州、合肥各 1 家）。" />
        <KpiCard label="低空企业—专利关联（九市 · 关联级）" value={COUNT.format(kpis.nine.lowLinks)} detail={`专利级 ${COUNT.format(kpis.nine.lowPatents)}；差额 ${kpis.nine.lowLinks - kpis.nine.lowPatents} 条来自双企业共同申请`} accent="violet" hint="关联级按（企业, 专利）对计数：同一件共同申请专利在各关联企业分别计数；13 件双企业低空专利使 4,672 件变为 4,685 条关联。" />
        <KpiCard label="全部专利（九市 · 专利级）" value={COUNT.format(kpis.nine.allPatents)} detail={`全量 ${COUNT.format(kpis.full.allPatents)}（+81）；关联级 ${COUNT.format(kpis.nine.allLinks)}；有专利企业 ${COUNT.format(kpis.nine.patentEnterprises)} 家`} accent="blue" hint="第一阶段样本企业 2000—2025 年申请的全部专利；九市 65,012 件，全量 65,093 件。" />
        <KpiCard label="低空专利已授权（九市 · 专利级）" value={COUNT.format(nineGranted)} detail={`占九市低空 ${pct(nineGranted / kpis.nine.lowPatents)}；全量 ${COUNT.format(composition.granted.patent.yes)}`} accent="teal" hint="已授权含发明授权与实用新型授权；授权状态来自源表。" />
        <KpiCard label="低空专利 IPC/CPC 命中（九市 · 专利级）" value={COUNT.format(nineIpcHit)} detail={`占九市低空 ${pct(nineIpcHit / kpis.nine.lowPatents)}；全量 ${COUNT.format(composition.ipcHit.patent.yes)}`} accent="violet" hint="IPC/CPC 仅作为候选辅助证据；未命中的专利也可能依据文本证据被识别为核心或支撑技术。" />
      </section>

      <div className="twoChartGrid identificationGrid">
        <ChartCard title="两阶段识别与计数口径" eyebrow="IDENTIFICATION & COUNTING" note="低空技术专利按核心 + 支撑识别；专利级按唯一申请号、关联级按企业—专利对分别计数，每处标注。">
          <ul className="screeningChain">
            <li><b>数据源 · 12.28 专利提取文件（4 个工作表）</b><span>{meta.sourceFiles.map((item) => `${item.fileName} ${COUNT.format(item.rows)} 行`).join(' · ')}。</span></li>
            <li><b>第一阶段 · 企业全部专利</b><span>全部专利 {COUNT.format(kpis.full.allPatents)} 件（九市 {COUNT.format(kpis.nine.allPatents)}）· 有专利企业 {COUNT.format(kpis.full.patentEnterprises)} 家（九市 {COUNT.format(kpis.nine.patentEnterprises)}）· 名录企业 {COUNT.format(scope.full.enterprises)} 家（九市 {COUNT.format(scope.nine.enterprises)}）</span></li>
            <li><b>第二阶段 · 低空技术识别（{meta.identificationMethod} · {meta.verificationStatus}）</b><span>核心低空技术 {COUNT.format(composition.level.patent.core)} 件 + 低空支撑技术 {COUNT.format(composition.level.patent.support)} 件 = 低空技术专利 {COUNT.format(kpis.full.lowPatents)} 件；九市 {COUNT.format(kpis.nine.corePatents)} + {COUNT.format(kpis.nine.supportPatents)} = {COUNT.format(kpis.nine.lowPatents)} 件</span></li>
            <li><b>专利级 vs 关联级</b><span>专利级按唯一申请号：{COUNT.format(kpis.full.lowPatents)} 件；关联级按（企业, 专利）对：{COUNT.format(kpis.full.lowLinks)} 条。{collaboration.low.doublePatents} 件双企业专利各多计 1 条关联（核心 +{composition.level.link.core - composition.level.patent.core}、支撑 +{composition.level.link.support - composition.level.patent.support}）。</span></li>
            <li><b>未纳入统计</b><span>B 类待复核低空 {COUNT.format(excluded.bPendingLowLinks)} 条（关联级，证据不足，仅作上限参考）；技术 C 类待核验 {COUNT.format(excluded.techCPendingPatents)} 件（源表说明）未纳入。两类均不计入任何合计。</span></li>
            <li><b>全量差额 · 非九市</b><span>非九市 7 家企业（名录口径），其中 {nonNineLow.length} 家有低空专利：{nonNineLow.map((item) => `${item.city} ${item.lowPatents} 件`).join('、')}，共 {COUNT.format(scope.nonNine.lowPatents)} 件；不进入九市图表与排行。</span></li>
          </ul>
          <p className="evidenceText">更多口径说明见 <a href="#method">H. 口径与方法</a> 或 <Link to="/methodology">研究方法</Link>。其他低空技术标签（多标签）命中 {COUNT.format(otherTags.patents)} 件专利、{COUNT.format(otherTags.labels)} 条标签、{otherTags.distinct} 个小类，不计入 {COUNT.format(kpis.full.lowPatents)} 件主技术小类总量。</p>
        </ChartCard>

        <ChartCard title="低空技术专利构成（全量口径）" eyebrow="COMPOSITION · PATENT VS LINK" note={`全量 ${COUNT.format(kpis.full.lowPatents)} 件 / ${COUNT.format(kpis.full.lowLinks)} 条（九市 ${COUNT.format(kpis.nine.lowPatents)} 件 / ${COUNT.format(kpis.nine.lowLinks)} 条）；技术等级只使用「核心 / 支撑」。`}>
          <div className="taxonomyTableWrap"><table className="dataTable compTable"><thead><tr>
            <th>指标</th><th>专利级（唯一申请号）</th><th>关联级（企业 × 专利）</th><th>说明</th>
          </tr></thead><tbody>
            {compositionRows.map((row) => <tr key={row.label}>
              <td><strong>{row.label}</strong></td>
              <td>{COUNT.format(row.patent)}</td>
              <td>{COUNT.format(row.link)}</td>
              <td><small>{row.note}</small></td>
            </tr>)}
          </tbody></table></div>
          <p className="inlineDataNote">发明专利合计 = 发明申请 + 发明授权 = {COUNT.format(composition.type.patent.inventionApply + composition.type.patent.inventionGrant)} 件（专利级）；低空技术专利无外观设计。</p>
        </ChartCard>
      </div>

      <ChartCard
        title="九市主口径与全量差额"
        eyebrow="SCOPE RECONCILIATION"
        note="全量 = 九市 + 非九市 7 家（低空专利 29 件：杭州 28、合肥 1）；主口径为珠三角九市，非九市仅在 A / H 披露差额，不进入九市图表与排行。"
        className="scopeCard"
      >
        <ScopeCompareTable rows={scopeRows} />
        <p className="inlineDataNote">
          非九市企业明细：{nonNineCities.map((item) => `${item.city}（企业 ${item.enterprises} 家 · 有专利 ${item.allPatentEnterprises} 家 · 低空专利 ${item.lowPatents} 件 · 全部专利 ${item.allPatents} 件）`).join('；')}。全量口径另披露：全部专利类型（专利级）发明申请 {COUNT.format(composition.allPatents.patent.inventionApply)}、发明授权 {COUNT.format(composition.allPatents.patent.inventionGrant)}、实用新型 {COUNT.format(composition.allPatents.patent.utility)}、外观设计 {COUNT.format(composition.allPatents.patent.design)}，合计 {COUNT.format(composition.allPatents.patent.total)} 件。
        </p>
      </ChartCard>
    </div>

    {/* ================= B. trend ================= */}
    <div className="analysisSection" id="trend">
      <div className="sectionTitle"><div><span className="sectionIndex">B</span><div><h2>低空技术专利时间演变</h2><p>按申请年份，专利级；低空技术专利观测范围 {annual.observedRange.low.startYear}—{annual.observedRange.low.endYear}，全部专利 {annual.observedRange.all.startYear}—{annual.observedRange.all.endYear}</p></div></div><span>九市口径 · 专利级</span></div>
      <ChartCard
        title="低空技术专利年度演变（九市）"
        eyebrow="ANNUAL LOW-ALTITUDE PATENTS"
        note="柱为年度新增（核心 + 支撑堆叠），线为累计总量（右轴，同单位「件」）。2009 年前无低空技术专利记录；2025 年申请专利公开存在滞后，年末数值偏低。"
      >
        <Chart option={lowTrendOption} ariaLabel="九市低空技术专利核心与支撑年度堆叠柱状及累计曲线" />
      </ChartCard>
      <div className="twoChartGrid annualPair">
        <ChartCard title="全部专利年度申请量（九市）" eyebrow="ALL PATENTS · NINE CITIES" note={`全部专利 ${COUNT.format(kpis.nine.allPatents)} 件，约为九市低空技术专利（${COUNT.format(kpis.nine.lowPatents)} 件）的 14 倍；两张图纵轴独立，柱高不可直接比较。${annual.notes.tail}`}>
          <Chart option={allTrendOption} ariaLabel="九市全部专利年度申请类型堆叠柱状图" />
        </ChartCard>
        <ChartCard title="低空技术专利类型构成（九市）" eyebrow="LOW-ALTITUDE PATENT TYPES" note={`九市低空技术专利按发明申请 / 发明授权 / 实用新型堆叠；发明专利合计 ${COUNT.format(nineInvApply + nineInvGrant)} 件（发明申请 ${COUNT.format(nineInvApply)} · 发明授权 ${COUNT.format(nineInvGrant)} · 实用新型 ${COUNT.format(nineUtility)}）；低空技术专利无外观设计。`}>
          <Chart option={lowTypeTrendOption} ariaLabel="九市低空技术专利类型年度堆叠柱状图" />
        </ChartCard>
      </div>
      <p className="inlineDataNote">{annual.notes.all} {annual.notes.low} {annual.notes.scale}</p>
    </div>

    {/* ================= C. space ================= */}
    <div className="analysisSection" id="space">
      <div className="sectionTitle"><div><span className="sectionIndex">C</span><div><h2>九市空间分布</h2><p>按关联企业所属城市归一化；九市为主口径，非九市 29 件不进入图表与排行</p></div></div><span>点击地图城市联动下方图表、企业列表与 G 板块检索</span></div>
      <ChartCard
        title="九市低空技术专利地图"
        eyebrow="SPATIAL DISTRIBUTION · NINE CITIES"
        note={`当前展示：${mapMetricLabel}。悬停查看低空 / 核心 / 支撑与企业数；点击城市联动排行、城市年度曲线、企业列表与 G 板块检索。主口径九市合计 ${COUNT.format(kpis.nine.lowPatents)} 件；非九市 29 件（杭州 28、合肥 1）不进入地图。`}
        action={<div className="metricSwitch">
          {mapMetrics.map((item) => <button key={item.key} type="button" aria-pressed={mapMetric === item.key} className={mapMetric === item.key ? 'selected' : ''} onClick={() => setMapMetric(item.key)}>{item.label}</button>)}
        </div>}
        className="innovationMapCard"
      >
        {boundary.geometry
          ? <GeoMap
            items={mapItems}
            min={0}
            max={mapMax}
            legendLow="0"
            legendHigh={COUNT.format(mapMax)}
            onSelect={(name) => { const short = shortCityName(name); setCityFocus(short); setTrendCity(short) }}
            ariaLabel={`九市${mapMetricLabel}分布图`}
          />
          : <div className="mapPlaceholder">{boundary.loading ? '行政边界载入中…' : `边界数据不可用${boundary.error ? `：${boundary.error}` : ''}`}</div>}
        {focusedCity && <div className="mapFocusBar">
          <span>已选中 <b>{focusedCity.city}</b> · 低空 {COUNT.format(focusedCity.low)} · 核心 {COUNT.format(focusedCity.core)} · 支撑 {COUNT.format(focusedCity.support)} · 低空关联 {COUNT.format(focusedCity.links)} · 有低空企业 {COUNT.format(focusedCity.lowEnterprises)} · 全部专利 {COUNT.format(focusedCity.all)}</span>
          <button type="button" className="ghostButton" onClick={() => setCityFocus('all')}>清除选择</button>
        </div>}
        <p className="inlineDataNote">{citySummary.notes.city} {citySummary.notes.links} {citySummary.nonNine.note}</p>
      </ChartCard>

      <div className="twoChartGrid cityChartPair">
        <ChartCard title="九市低空技术专利排行" eyebrow="CITY RANKING" note={`按 ${mapMetricLabel} 降序；九市口径，不含非九市。城市名称使用短名，完整名称为「XX 市」。`}>
          <Chart option={cityRankOption} ariaLabel="九市低空技术专利排行条形图" />
        </ChartCard>
        <ChartCard title="九市低空专利类型结构" eyebrow="PATENT TYPE BY CITY" note="按发明申请 / 发明授权 / 实用新型堆叠；堆叠高度等于该市低空技术专利（专利级），低空无外观设计。">
          <Chart option={cityTypeOption} ariaLabel="九市低空技术专利类型结构" />
        </ChartCard>
      </div>

      <ChartCard
        title="九市 × 技术大类分布"
        eyebrow="CITY × TECHNOLOGY MAJOR"
        note="九市口径（4,643 件）；每件专利只有 1 个主技术小类，三大类互斥且可加总。与全量技术结构（4,672 件，含非九市 29 件）的差额见 D 板块说明。"
        className="cityMajorCard"
      >
        <Chart option={cityMajorOption} ariaLabel="九市技术大类堆叠柱状图" />
      </ChartCard>

      <ChartCard title="九市低空专利明细" eyebrow="CITY TABLE" note="点击行可选中城市并联动下方城市年度曲线与企业列表。">
        <div className="taxonomyTableWrap"><table className="dataTable cityDataTable"><thead><tr>
          <th>城市</th><th>低空技术专利</th><th>核心</th><th>支撑</th><th>低空关联级</th><th>有低空专利企业</th><th>全部专利</th><th>占九市低空</th><th>低空占本市全部</th>
        </tr></thead><tbody>
          {citySummary.cities.map((city) => <tr key={city.city} className={city.city === focusedCity?.city ? 'rowSelected clickableRow' : 'clickableRow'} onClick={() => { setCityFocus(city.city); setTrendCity(city.city) }}>
            <td><strong>{city.city}</strong></td>
            <td><b className="numA">{COUNT.format(city.low)}</b></td>
            <td>{COUNT.format(city.core)}</td>
            <td>{COUNT.format(city.support)}</td>
            <td>{COUNT.format(city.links)}</td>
            <td>{COUNT.format(city.lowEnterprises)}</td>
            <td>{COUNT.format(city.all)}</td>
            <td>{pct(city.share)}</td>
            <td>{pct(city.lowShareOfAll)}</td>
          </tr>)}
          <tr className="totalRow">
            <td><strong>九市合计</strong></td>
            <td><b className="numA">{COUNT.format(kpis.nine.lowPatents)}</b></td>
            <td>{COUNT.format(kpis.nine.corePatents)}</td>
            <td>{COUNT.format(kpis.nine.supportPatents)}</td>
            <td>{COUNT.format(kpis.nine.lowLinks)}</td>
            <td>{COUNT.format(kpis.nine.lowEnterprises)}</td>
            <td>{COUNT.format(kpis.nine.allPatents)}</td>
            <td>100.0%</td>
            <td>{pct(kpis.nine.lowPatents / kpis.nine.allPatents)}</td>
          </tr>
        </tbody></table></div>
      </ChartCard>

      <ChartCard
        title={`${trendCity} 年度专利申请`}
        eyebrow="CITY ANNUAL TREND"
        note={cityTrendMode === 'low' ? '城市内低空技术专利（专利级），核心 + 支撑堆叠；2025 年公开滞后，年末偏低。' : '城市内全部专利（专利级）；与低空技术专利量级不同，纵轴独立，不与低空图直接比较。'}
        action={<div className="cityTrendActions">
          <div className="metricSwitch">
            {NINE_CITIES.map((city) => <button key={city} type="button" aria-pressed={trendCity === city} className={trendCity === city ? 'selected' : ''} onClick={() => { setTrendCity(city); setCityFocus(city) }}>{city}</button>)}
          </div>
          <div className="metricSwitch">
            <button type="button" aria-pressed={cityTrendMode === 'low'} className={cityTrendMode === 'low' ? 'selected' : ''} onClick={() => setCityTrendMode('low')}>低空技术专利</button>
            <button type="button" aria-pressed={cityTrendMode === 'all'} className={cityTrendMode === 'all' ? 'selected' : ''} onClick={() => setCityTrendMode('all')}>全部专利</button>
          </div>
        </div>}
        className="cityTrendCard"
      >
        {cityRows.length === 0
          ? <div className="emptyRecords">该市暂无年度记录。</div>
          : <Chart option={cityTrendOption} ariaLabel={`${trendCity}年度${cityTrendMode === 'low' ? '低空技术专利' : '全部专利'}柱状图`} />}
      </ChartCard>
    </div>

    {/* ================= D. technology ================= */}
    <div className="analysisSection" id="tech">
      <div className="sectionTitle"><div><span className="sectionIndex">D</span><div><h2>低空技术领域结构</h2><p>主技术小类单值口径：每件专利只有 1 个主技术小类；三大类、11 个中类均由 13 个小类汇总，互斥且可加总</p></div></div><span>全量 4,672 件 · 3 大类 / 11 中类 / 13 小类</span></div>
      <p className="inlineDataNote">本板块技术分类为全量口径（{COUNT.format(kpis.full.lowPatents)} 件，含非九市 29 件；{technology.scope}）。九市 × 技术大类（4,643 件）见 C 板块；两者差额来自非九市 29 件。</p>

      <div className="majorSummaryGrid">
        {technology.major.map((row) => <article key={row.name} className="majorSummaryCard" style={{ borderTopColor: MAJOR_COLOR[row.name] ?? '#1687E8' }}>
          <div className="majorSummaryHead"><span className="majorDot" style={{ background: MAJOR_COLOR[row.name] ?? '#1687E8' }} /><strong>{row.name}</strong><small>占 {pct(row.share)}</small></div>
          <div className="majorSummaryValue"><b>{COUNT.format(row.patent)}</b><span>件（专利级）</span></div>
          <div className="majorSummaryMeta">
            <span>核心 {COUNT.format(row.core)}</span><span>支撑 {COUNT.format(row.support)}</span><span>关联级 {COUNT.format(row.links)}</span>
          </div>
        </article>)}
      </div>

      <div className="twoChartGrid domainCharts">
        <ChartCard title="13 个低空技术小类（主技术小类）" eyebrow="MINOR TAXONOMY" note="按专利级降序；颜色对应三大类。每件专利只计入 1 个主技术小类，可与 4,672 件加总核对。">
          <Chart option={minorOption} className="domainBarChart" ariaLabel="13 个低空技术小类专利数条形图" />
        </ChartCard>
        <ChartCard title="11 个低空技术中类" eyebrow="MID TAXONOMY" note="由主技术小类汇总而来，互斥且可加总到 4,672 件；颜色对应三大类。">
          <Chart option={midOption} className="domainBarChart" ariaLabel="11 个低空技术中类专利数条形图" />
        </ChartCard>
      </div>

      <ChartCard title="低空技术分类目录（13 个小类）" eyebrow="TECHNOLOGY CATALOG" note="编号规则：大类.中类.小类；份额为占全量低空技术专利 4,672 件的比例。">
        <div className="taxonomyTableWrap"><table className="dataTable taxonomyCatalogTable"><thead><tr>
          <th>编号</th><th>技术大类</th><th>技术中类</th><th>技术小类</th><th>专利级</th><th>核心</th><th>支撑</th><th>关联级</th><th>份额</th>
        </tr></thead><tbody>
          {sortedMinor.map((row) => <tr key={row.code}>
            <td className="codeCell">{row.code}</td>
            <td><span className="majorTag" style={{ borderColor: MAJOR_COLOR[row.major] ?? '#1687E8', color: MAJOR_COLOR[row.major] ?? '#1687E8' }}>{row.major}</span></td>
            <td>{row.mid}</td>
            <td><strong>{row.name}</strong></td>
            <td><b className="numA">{COUNT.format(row.patent)}</b></td>
            <td>{COUNT.format(row.core)}</td>
            <td>{COUNT.format(row.support)}</td>
            <td>{COUNT.format(row.links)}</td>
            <td>{pct(row.share)}</td>
          </tr>)}
          <tr className="totalRow">
            <td>—</td><td>3 大类</td><td>11 中类</td><td><strong>合计（13 小类）</strong></td>
            <td><b className="numA">{COUNT.format(kpis.full.lowPatents)}</b></td>
            <td>{COUNT.format(composition.level.patent.core)}</td>
            <td>{COUNT.format(composition.level.patent.support)}</td>
            <td>{COUNT.format(kpis.full.lowLinks)}</td>
            <td>100.0%</td>
          </tr>
        </tbody></table></div>
      </ChartCard>

      <ChartCard
        title="其他低空技术标签（多标签）"
        eyebrow="OTHER LOW-ALTITUDE TAGS"
        note={technology.otherTags.note}
        className="otherTagCard"
      >
        <p className="inlineDataNote">共 {COUNT.format(otherTags.patents)} 件专利额外命中其他低空技术小类，合计 {COUNT.format(otherTags.labels)} 条标签、{otherTags.distinct} 个小类；多标签之间可重叠，不与主技术小类相加，也不计入 {COUNT.format(kpis.full.lowPatents)} 件总量。</p>
        <Chart option={otherTagOption} className="otherTagChart" ariaLabel="其他低空技术标签命中条数条形图" />
      </ChartCard>
    </div>

    {/* ================= E. actors ================= */}
    <div className="analysisSection" id="actors">
      <div className="sectionTitle"><div><span className="sectionIndex">E</span><div><h2>企业创新主体</h2><p>九市 {COUNT.format(enterprises.nineCount)} 家有低空专利企业；全量 {COUNT.format(enterprises.count)} 家、全部有专利企业 {COUNT.format(scope.full.patentEnterprises)} 家（九市 {COUNT.format(scope.nine.patentEnterprises)} 家）</p></div></div><span>企业榜单为关联级 · 非九市不进排行</span></div>
      <p className="inlineDataNote">有低空专利企业 {COUNT.format(enterprises.count)} 家（九市 {COUNT.format(enterprises.nineCount)}）合计低空关联 {COUNT.format(enterprises.sumLow)} 条，大于专利级 {COUNT.format(kpis.full.lowPatents)} 件，差额 {COUNT.format(enterprises.sumLow - kpis.full.lowPatents)} 条来自 {collaboration.low.doublePatents} 件双企业专利；企业全部专利合计 {COUNT.format(enterprises.sumAll)} 条（关联级）。{enterprises.notes.level}</p>
      <EnterprisePanel
        enterprises={enterprises}
        byEnterprise={enterprisePatents.byEnterprise}
        patentMap={patentMap}
        cityFilter={cityFocus}
        onClearCity={() => setCityFocus('all')}
        onOpenPatent={openPatentFromEnterprise}
        allPatentCounts={{ nine: scope.nine.patentEnterprises, full: scope.full.patentEnterprises }}
      />
    </div>

    {/* ================= F. collaboration ================= */}
    <div className="analysisSection" id="collab">
      <div className="sectionTitle"><div><span className="sectionIndex">F</span><div><h2>共同申请</h2><p>当前口径下同一专利由 2 家关联企业共同拥有：低空 13 件、全部 42 件，均为同城，无跨市</p></div></div><span>低空 3 对企业 · 全部 4 对企业 · 不绘制网络图</span></div>
      <CollaborationPanel collaboration={collaboration} />
    </div>

    {/* ================= G. search ================= */}
    <div className="analysisSection" id="search">
      <div className="sectionTitle"><div><span className="sectionIndex">G</span><div><h2>低空专利检索</h2><p>全部 {COUNT.format(patents.count)} 件低空技术专利（核心 + 支撑，专利级）；九市 {COUNT.format(patents.nineCount)} 件、非九市 {patents.count - patents.nineCount} 件（仅披露）</p></div></div><span>点击行查看专利详情（分片按需加载）</span></div>
      <PatentExplorer
        patents={patents.patents}
        catalog={patents.catalog}
        cityFilter={cityFocus}
        onClearCity={() => setCityFocus('all')}
        focusId={searchFocusId}
        onFocusHandled={() => setSearchFocusId(null)}
      />
    </div>

    {/* ================= H. method ================= */}
    <div className="analysisSection" id="method">
      <div className="sectionTitle"><div><span className="sectionIndex">H</span><div><h2>口径与方法</h2><p>识别流程、计数口径、全量差额与当前限制</p></div></div><span>{meta.dataVersion} · 脚本 v{meta.scriptVersion} · {meta.techRuleVersion}</span></div>

      <Notice tone="info" title="全量口径与差额（与 A 板块同时披露）">
        全量口径：名录企业 {COUNT.format(scope.full.enterprises)} 家、有低空专利企业 {COUNT.format(scope.full.lowEnterprises)} 家、低空技术专利 {COUNT.format(scope.full.lowPatents)} 件（关联级 {COUNT.format(scope.full.lowLinks)} 条）、全部专利 {COUNT.format(scope.full.allPatents)} 件（关联级 {COUNT.format(scope.full.allLinks)} 条）、有专利企业 {COUNT.format(scope.full.patentEnterprises)} 家。九市主口径：{COUNT.format(scope.nine.enterprises)} / {COUNT.format(scope.nine.lowEnterprises)} / {COUNT.format(scope.nine.lowPatents)} / {COUNT.format(scope.nine.lowLinks)} / {COUNT.format(scope.nine.allPatents)} / {COUNT.format(scope.nine.patentEnterprises)}。非九市 7 家企业（低空专利 29 件：杭州 28、合肥 1；全部专利 81 件）不进入九市图表与排行。
      </Notice>

      <div className="innovationMethod">
        <div className="methodFlow" aria-label="低空技术专利识别与计数流程">
          <div className="flowPipeline">
            {FLOW_PIPELINE.map((step, index) => <div className="flowStep" key={step.label}>
              <span className="flowIndex">{index + 1}</span>
              <div><strong>{step.label}</strong><small>{step.note}</small></div>
            </div>)}
          </div>
          <p className="flowBranchLabel">Counting units · 计数口径与未纳入</p>
          {FLOW_BRANCHES.map((step, index) => <div className="flowStep flowBranch" key={step.label}>
            <span className="flowIndex">{String.fromCharCode(65 + index)}</span>
            <div><strong>{step.label}</strong><small>{step.note}</small></div>
          </div>)}
        </div>
        <ol className="methodPoints">{METHOD_POINTS.map((point, index) => <li key={point}><span>{String(index + 1).padStart(2, '0')}</span>{point}</li>)}</ol>
      </div>

      <div className="methodMeta innovationMeta">
        <div><small>数据版本 / 构建脚本</small><strong>{meta.dataVersion} · v{meta.scriptVersion}</strong></div>
        <div><small>技术规则 / 识别方法</small><strong>{meta.techRuleVersion} · {meta.identificationMethod}</strong></div>
        <div><small>核验状态</small><strong>{meta.verificationStatus}</strong></div>
        <div><small>研究期 / 观测范围</small><strong>{meta.studyPeriod.startYear}—{meta.studyPeriod.endYear} · 全部 {meta.observedRange.all.startYear}—{meta.observedRange.all.endYear} / 低空 {meta.observedRange.low.startYear}—{meta.observedRange.low.endYear}</strong></div>
        <div><small>生成时间</small><strong>{meta.generatedAt.replace('T', ' ').slice(0, 19)}</strong></div>
        <div><small>源文件最后修改</small><strong>{meta.sourceFileLastModified.replace('T', ' ').slice(0, 19)}</strong></div>
      </div>

      <ChartCard title="全量口径与九市差额明细" eyebrow="SCOPE TABLE" note="主口径为珠三角九市；全量 = 九市 + 非九市。所有差额均同时披露，非九市不进入九市图表与排行。" className="scopeCard">
        <ScopeCompareTable rows={scopeRows} />
      </ChartCard>

      <ChartCard title="数据源（12.28 专利提取文件，只读）" eyebrow="DATA SOURCES" note={meta.countingNote} className="sourceCard">
        <div className="taxonomyTableWrap"><table className="dataTable sourceTable"><thead><tr>
          <th>key</th><th>文件名</th><th>工作表</th><th>行数（不含表头）</th><th>字节</th><th>最后修改</th>
        </tr></thead><tbody>
          {meta.sourceFiles.map((item) => <tr key={item.key}>
            <td className="codeCell">{item.key}</td>
            <td><strong>{item.fileName}</strong></td>
            <td>{item.sheet}</td>
            <td>{COUNT.format(item.rows)}</td>
            <td>{COUNT.format(item.bytes)}</td>
            <td>{item.lastModified.replace('T', ' ').slice(0, 19)}</td>
          </tr>)}
        </tbody></table></div>
        <p className="inlineDataNote">公开数据仅包含聚合统计与专利层面字段；不发布统一社会信用代码、法定代表人、申请人地址与内部企业 ID。专利详情按分片懒加载（共 {patents.detail.shards} 片，每片 ≤ 1 MB）。核验报告见仓库内 reports/INNOVATION_DATA_CHECK.md，更多方法见 <Link to="/methodology">研究方法</Link>。</p>
      </ChartCard>
    </div>
  </div>
}
