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
import type { CitySummary, TierKey } from '../../types/innovation'
import { CITIES, COLORS } from '../../utils/constants'
import { CollaborationPanel } from './CollaborationPanel'
import { EnterprisePanel } from './EnterprisePanel'
import { PatentExplorer } from './PatentExplorer'

const COUNT = new Intl.NumberFormat('zh-CN')
const pct = (value: number) => `${(value * 100).toFixed(1)}%`
/** Shows every fifth year on crowded annual axes instead of all 26 labels. */
const yearTick = (year: number) => year % 5 === 0

const TIER_COLOR: Record<TierKey, string> = { A: '#12A889', B: '#E7973D', C: '#9AA7B4' }
const TIER_SHORT: Record<TierKey, string> = { A: 'A 高置信', B: 'B 待复核', C: 'C 外观设计' }
const TYPE_COLORS = ['#2F80ED', '#12A889', '#9AA7B4']

const MAP_METRICS = [
  { key: 'A', label: 'A 高置信 576' },
  { key: 'B', label: 'B 待复核 120' },
  { key: 'C', label: 'C 外观设计 73' },
  { key: 'candidates', label: '候选总量 769' },
] as const

const DOMAIN_METRICS = [
  { key: 'all', label: '全部候选' },
  { key: 'a', label: 'A 高置信' },
  { key: 'b', label: 'B 待复核' },
] as const

const METHOD_POINTS = [
  '专利数据来自珠三角九市低空经济企业专利匹配数据库。',
  '当前分析样本为 21,538 项主样本专利，仅保留至少关联一家研究期目标企业的专利。',
  '使用专利名称、摘要、主权项及 IPC 分类进行关键词初筛。',
  '原始关键词来自低空经济技术专利检索关键词体系（截图所列 19 项）。',
  '补充使用无人飞行器、无人驾驶航空器、垂直起降、多旋翼、VTOL、无人系统等扩展词。',
  '使用 IPC B64U 作为补充召回依据，与文本命中存在重叠。',
  'A 类为高置信规则筛选候选，B 类为正文命中待复核，C 类为外观设计单列。',
  '当前尚未完成全部候选专利的专家人工逐项审查。',
  '专利年度以申请年份为准。',
  '区域统计按专利唯一 ID 去重，城市统计按城市内部唯一 ID 去重。',
  '技术主题属于多标签识别，主题数量不可直接求和。',
  '当前结果不能直接等同于经过官方分类确认的低空技术专利全集。',
]

const FLOW_STEPS = [
  { label: 'Patent Database', note: '21,538 项主样本专利' },
  { label: 'Keyword & IPC Retrieval', note: '原始词 723 · 扩展/IPC 新增 46' },
  { label: 'Candidate Patents', note: '初筛候选 769 项' },
  { label: 'A · High-confidence', note: '576 项 · 标题或 IPC B64U' },
  { label: 'B · Potentially Relevant', note: '120 项 · 仅正文命中' },
  { label: 'C · Product Design', note: '73 项 · 外观设计单列' },
]

export function InnovationPage() {
  const { data, loading, error } = useInnovationData()
  const boundary = useBoundary()
  const [tierFocus, setTierFocus] = useState<'all' | TierKey>('all')
  const [mapMetric, setMapMetric] = useState<'candidates' | TierKey>('A')
  const [domainMetric, setDomainMetric] = useState<'all' | 'a' | 'b'>('all')
  const [cityFocus, setCityFocus] = useState('all')
  const [trendCity, setTrendCity] = useState('深圳市')

  if (loading) return <div className="analysisPage"><div className="pageLoading">创新产出数据载入中…</div></div>
  if (error || !data) {
    return <div className="analysisPage">
      <PageTitle kicker="INNOVATION OUTPUT" title="创新产出" description="基于低空技术专利筛选结果的创新绩效分析。" />
      <Notice tone="warning" title="数据加载失败">创新产出数据文件未能载入：{error ?? '未知错误'}。页面不会显示任何模拟数值，请检查 <code>/data/innovation/</code> 下的 JSON 是否已生成。</Notice>
    </div>
  }

  const { overview, screening, annual, citySummary, cityAnnual, patentTypes, domains, enterprises, enterprisePatents, collaboration, patents } = data
  const kpis = overview.kpis
  const years = annual.years
  const yearLabels = years.map((row) => String(row.year))
  const observed = annual.observedRange

  const patentMap = new Map(patents.patents.map((item) => [item.id, item]))
  const cityByName = new Map(citySummary.cities.map((item) => [item.city, item]))
  const focusedCity = cityFocus === 'all' ? null : cityByName.get(cityFocus) ?? null

  /* ---- A. overview ---- */
  const tierSeries = (['A', 'B', 'C'] as TierKey[]).filter((key) => tierFocus === 'all' || key === tierFocus)
  const annualOption: EChartsOption = {
    color: tierSeries.map((key) => TIER_COLOR[key]),
    grid: { left: 46, right: 18, top: 36, bottom: 44, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => COUNT.format(Number(value)) },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 9 }, itemWidth: 10, itemHeight: 10 },
    xAxis: {
      type: 'category', data: yearLabels,
      axisLabel: { color: '#607080', fontSize: 8, interval: yearTick },
      axisLine: { lineStyle: { color: '#E8EDF2' } },
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: '#607080', fontSize: 8 },
      splitLine: { lineStyle: { color: '#E8EDF2' } },
    },
    series: tierSeries.map((key) => ({
      name: TIER_SHORT[key],
      type: 'bar',
      stack: tierFocus === 'all' ? 'total' : undefined,
      barMaxWidth: 20,
      data: years.map((row) => (key === 'A' ? row.a : key === 'B' ? row.b : row.c)),
      emphasis: { focus: 'series' },
      ...(key === tierSeries[0] ? {
        markArea: {
          silent: true,
          itemStyle: { color: 'rgba(120,140,160,.085)' },
          label: {
            show: true, position: 'insideTop', color: '#8b99a6', fontSize: 8,
            formatter: `${observed.startYear} 年前：当前筛选无候选记录`,
          },
          data: [[{ xAxis: yearLabels[0] }, { xAxis: String(observed.startYear - 1) }]],
        },
      } : {}),
    })),
  }

  const typeCompositionOption: EChartsOption = {
    color: [TYPE_COLORS[0], TYPE_COLORS[1]],
    grid: { left: 44, right: 18, top: 32, bottom: 44, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => COUNT.format(Number(value)) },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 9 }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: yearLabels, axisLabel: { color: '#607080', fontSize: 8, interval: yearTick }, axisLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: [
      { name: '发明专利', type: 'bar', stack: 'tech', barMaxWidth: 20, data: years.map((row) => row.invention), emphasis: { focus: 'series' } },
      { name: '实用新型专利', type: 'bar', stack: 'tech', barMaxWidth: 20, data: years.map((row) => row.utility), emphasis: { focus: 'series' } },
    ],
  }

  const cumulativeOption: EChartsOption = {
    color: [TIER_COLOR.A],
    grid: { left: 46, right: 18, top: 24, bottom: 44, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (value) => `${COUNT.format(Number(value))} 项` },
    xAxis: { type: 'category', boundaryGap: false, data: yearLabels, axisLabel: { color: '#607080', fontSize: 8, interval: yearTick }, axisLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: [{
      name: '累计 A 类候选', type: 'line', smooth: 0.22, symbol: 'circle', symbolSize: 5,
      lineStyle: { width: 2.4 }, areaStyle: { opacity: 0.12 },
      data: years.map((row) => row.cumulativeA),
    }],
  }

  /* ---- B. spatial ---- */
  const mapValue = (city: CitySummary) => (mapMetric === 'candidates' ? city.candidates : city[mapMetric.toLowerCase() as 'a' | 'b' | 'c'])
  const mapItems: MapDatum[] = citySummary.cities.map((city) => ({
    name: city.city,
    value: mapValue(city),
    primary: `A ${COUNT.format(city.a)} · B ${COUNT.format(city.b)} · C ${COUNT.format(city.c)}`,
    secondary: mapValue(city) === 0
      ? 'No matched records in the current screened dataset'
      : `${city.enterprises} 家企业 · 关联 ${city.links} 条 · 候选 ${city.candidates}`,
  }))
  const mapMax = Math.max(...mapItems.map((item) => Number(item.value ?? 0)), 1)
  const mapMetricLabel = MAP_METRICS.find((item) => item.key === mapMetric)?.label ?? ''

  const rankedCities = [...citySummary.cities].sort((left, right) => right.candidates - left.candidates)
  const cityRankOption: EChartsOption = {
    grid: { left: 8, right: 44, top: 8, bottom: 10, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => `${COUNT.format(Number(value))} 项` },
    xAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: {
      type: 'category', inverse: true,
      data: [...rankedCities].reverse().map((city) => city.city.replace(/市$/, '')),
      axisLabel: { color: '#607080', fontSize: 9 }, axisLine: { show: false }, axisTick: { show: false },
    },
    series: [{
      type: 'bar', barMaxWidth: 16,
      data: [...rankedCities].reverse().map((city) => ({
        value: city.candidates,
        itemStyle: {
          color: city.candidates === 0 ? '#DCE4EA' : COLORS.cities[CITIES.indexOf(city.city)] ?? '#1687E8',
          borderRadius: [0, 4, 4, 0],
        },
      })),
      label: { show: true, position: 'right', color: '#607080', fontSize: 8, formatter: (params: any) => COUNT.format(Number(params.value)) },
    }],
  }

  const cityTypeOption: EChartsOption = {
    color: TYPE_COLORS,
    grid: { left: 44, right: 18, top: 34, bottom: 62, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => COUNT.format(Number(value)) },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 9 }, itemWidth: 10, itemHeight: 10 },
    xAxis: {
      type: 'category',
      data: citySummary.cities.map((city) => city.city.replace(/市$/, '')),
      axisLabel: { color: '#607080', fontSize: 8, interval: 0, rotate: 34, margin: 10 },
      axisLine: { lineStyle: { color: '#E8EDF2' } },
    },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: [
      { name: '发明专利', type: 'bar', stack: 'type', data: citySummary.cities.map((city) => city.invention), emphasis: { focus: 'series' } },
      { name: '实用新型', type: 'bar', stack: 'type', data: citySummary.cities.map((city) => city.utility), emphasis: { focus: 'series' } },
      { name: '外观设计', type: 'bar', stack: 'type', data: citySummary.cities.map((city) => city.design), emphasis: { focus: 'series' } },
    ],
  }

  const cityYearRows = cityAnnual.cities[trendCity] ?? []
  const cityTrendOption: EChartsOption = {
    color: ['#1687E8', TIER_COLOR.A, TIER_COLOR.B, TIER_COLOR.C],
    grid: { left: 44, right: 18, top: 30, bottom: 40, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (value) => COUNT.format(Number(value)) },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 9 }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', boundaryGap: false, data: cityYearRows.map((row) => String(row.year)), axisLabel: { color: '#607080', fontSize: 8, interval: yearTick }, axisLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    series: [
      { name: '候选总量', type: 'line', smooth: 0.2, symbol: 'circle', symbolSize: 4, lineStyle: { width: 2 }, data: cityYearRows.map((row) => row.candidates) },
      { name: 'A 高置信', type: 'line', smooth: 0.2, symbol: 'none', lineStyle: { width: 1.8 }, data: cityYearRows.map((row) => row.a) },
      { name: 'B 待复核', type: 'line', smooth: 0.2, symbol: 'none', lineStyle: { width: 1.4, type: 'dashed' }, data: cityYearRows.map((row) => row.b) },
      { name: 'C 外观设计', type: 'line', smooth: 0.2, symbol: 'none', lineStyle: { width: 1.4, type: 'dotted' }, data: cityYearRows.map((row) => row.c) },
    ],
  }

  /* ---- C. technology ---- */
  const sortedDomains = [...domains.domains].sort((left, right) => right[domainMetric] - left[domainMetric])
  const domainOption: EChartsOption = {
    grid: { left: 8, right: 44, top: 8, bottom: 8, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => `${COUNT.format(Number(value))} 项` },
    xAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
    yAxis: {
      type: 'category', inverse: true,
      data: sortedDomains.map((domain) => domain.name),
      axisLabel: { color: '#607080', fontSize: 8, width: 152, overflow: 'truncate' },
      axisLine: { show: false }, axisTick: { show: false },
    },
    series: [{
      type: 'bar', barMaxWidth: 14,
      data: sortedDomains.map((domain, index) => ({
        value: domain[domainMetric],
        itemStyle: {
          color: domainMetric === 'a' ? TIER_COLOR.A : domainMetric === 'b' ? TIER_COLOR.B : ['#0B7EA8', '#1687E8', '#2F95D8', '#5AAEDE', '#7FC0E4'][index % 5],
          borderRadius: [0, 4, 4, 0],
        },
      })),
      label: { show: true, position: 'right', color: '#607080', fontSize: 8, formatter: (params: any) => COUNT.format(Number(params.value)) },
    }],
  }

  const domainTreemapOption: EChartsOption = {
    tooltip: { formatter: (params: any) => `${params.name}<br/>${COUNT.format(params.value ?? 0)} 项 · ${pct((params.value ?? 0) / Math.max(domains.overlapSum, 1))} 的多标签命中` },
    series: [{
      type: 'treemap', roam: false, breadcrumb: { show: false }, leafDepth: 1,
      label: { show: true, formatter: '{b}', fontSize: 9, lineHeight: 13, color: '#fff', overflow: 'break' },
      itemStyle: { borderColor: '#fff', borderWidth: 2, gapWidth: 2 },
      data: sortedDomains.map((domain, index) => ({
        name: domain.name,
        value: domain[domainMetric],
        itemStyle: { color: ['#0B7A8C', '#12879C', '#1A95A8', '#2BA5B4', '#46B5C0', '#66C3CB', '#8ACFD4', '#ACC0C7', '#C2CFD5', '#D3DDE2', '#E1E8EC'][index] },
      })),
    }],
  }

  return <div className="analysisPage innovationPage">
    <PageTitle
      kicker="INNOVATION OUTPUT"
      title="创新产出"
      description="Patent-based Innovation Performance of the Low-altitude Economy in the Pearl River Delta, 2000–2025. 以低空技术专利筛选结果为口径，展示时间演变、空间差异、技术结构、创新主体与合作关系。"
      tag={`${overview.meta.dataVersion} · ${COUNT.format(kpis.screenedCandidates)} 项候选`}
    />

    <Notice tone="info" title="独立专利样本">
      本模块使用独立的专利筛选样本（{overview.meta.sourceFileName}），不与首页的企业筛选联动。区域统计按专利唯一 ID 去重；九市城市内去重合计 {COUNT.format(citySummary.cityDedupSum)} 项，比区域唯一数 {COUNT.format(kpis.screenedCandidates)} 项多出的 {kpis.crossCityPatents} 项来自跨城市共同申请。
    </Notice>

    <div className="subnav">
      <a href="#overview">A. 总体概览</a><a href="#trend">B. 时间演变</a><a href="#space">C. 空间分布</a>
      <a href="#tech">D. 技术结构</a><a href="#actors">E. 创新主体</a><a href="#collab">F. 合作网络</a>
      <a href="#search">G. 专利检索</a><a href="#method">H. 数据与方法</a>
    </div>

    <div className="analysisSection" id="overview">
      <div className="sectionTitle"><div><span className="sectionIndex">A</span><div><h2>创新产出总体概览</h2><p>三种统计口径分开呈现，A 类为当前保守口径</p></div></div><span>悬停卡片可查看口径解释</span></div>
      <section className="kpiGrid innovationKpis" aria-label="创新产出核心指标">
        <KpiCard label="Patent Screening Pool" value={COUNT.format(kpis.mainSamplePatents)} detail="主样本专利总量 · 至少关联一家研究期目标企业" accent="blue" hint="主样本专利总量：仅保留至少关联一家注册年份 2000—2025 目标企业的专利，作为本次筛选的全集。" />
        <KpiCard label="Total Screened Candidates" value={COUNT.format(kpis.screenedCandidates)} detail={`原始词命中 ${kpis.rawKeywordHits} + 扩展/IPC 补充 ${kpis.extendedOrIpcAdded}`} accent="violet" hint="初筛候选总量：原始关键词、扩展词或 IPC B64U 任一命中后的专利唯一 ID 并集，不等于已确认的低空技术专利。" />
        <KpiCard label="High-confidence Technical Candidates" value={COUNT.format(kpis.highConfidence)} detail={`发明 ${patentTypes.tiers[0].rows[0].count} · 实用新型 ${patentTypes.tiers[0].rows[1].count}`} accent="teal" hint="A 类：发明/实用新型中标题直接命中对象词或 IPC 含 B64U 的候选，是当前建议采用的保守口径，仍建议抽样核验。" />
        <KpiCard label="Potentially Relevant Patents" value={COUNT.format(kpis.potentiallyRelevant)} detail={`发明 ${patentTypes.tiers[1].rows[0].count} · 实用新型 ${patentTypes.tiers[1].rows[1].count}`} accent="amber" hint="B 类：仅在摘要或主权项命中相关词，标题与 IPC 无直接证据，列为待复核，不并入已确认低空技术专利。" />
        <KpiCard label="Product Design Patents" value={COUNT.format(kpis.productDesigns)} detail="外观设计 · 单列，不计入技术专利" accent="blue" hint="C 类：低空产品外观设计，单独统计，不与发明、实用新型混合计算。" />
        <KpiCard label="Patent-matched Enterprises" value={COUNT.format(kpis.enterprises)} detail="至少关联一项候选专利的目标企业" accent="teal" hint="关联目标企业数：在当前候选专利中至少出现一次的样本企业，不代表全部具备低空技术能力的企业。" />
        <KpiCard label="Enterprise–Patent Links" value={COUNT.format(kpis.enterprisePatentLinks)} detail="企业 ID × 专利 ID 关联记录" accent="violet" hint="企业—专利关联数量：同一项共同申请专利可关联多家企业，因此 820 条关联与 769 项专利不是同一口径。" />
      </section>

      <div className="twoChartGrid identificationGrid">
        <ChartCard title="Patent Identification" eyebrow="SCREENING METHOD" note="本次采用专利名称、摘要、主权项关键词，以及 IPC 分类 B64U 等规则进行初步筛选。">
          <ul className="screeningChain">
            <li><b>19 项截图原始关键词</b><span>低空空域、低空飞行、无人机、eVTOL 等，命中 {COUNT.format(kpis.rawKeywordHits)} 项</span></li>
            <li><b>6 个扩展召回词 + IPC B64U</b><span>无人飞行器、垂直起降、多旋翼、VTOL 等，新增 {COUNT.format(kpis.extendedOrIpcAdded)} 项，IPC 命中 {COUNT.format(kpis.ipcB64uCandidates)} 项</span></li>
            <li><b>三档分流</b><span>A 高置信 {COUNT.format(kpis.highConfidence)} · B 待复核 {COUNT.format(kpis.potentiallyRelevant)} · C 外观设计 {COUNT.format(kpis.productDesigns)}</span></li>
          </ul>
          <p className="evidenceText">关键词之间存在重叠，命中数不能直接相加。完整规则见 <Link to="/methodology">研究方法</Link> 或下方 <a href="#method">H. 数据与方法</a>。</p>
        </ChartCard>
        <ChartCard title="口径分布" eyebrow="TIER COMPOSITION" note="769 = 576 + 120 + 73；三项互不重叠，但只有 A 类进入保守口径。">
          <div className="tierStack">
            {overview.tiers.map((tier) => <div className="tierStackRow" key={tier.key}>
              <span className={`tierTag ${tier.key === 'A' ? 'tierA' : tier.key === 'B' ? 'tierB' : 'tierC'}`}>{tier.key}</span>
              <div className="tierStackMain">
                <div className="tierStackLabel"><strong>{tier.nameZh}</strong><span>{tier.name}</span></div>
                <div className="tierStackTrack"><i style={{ width: `${(tier.count / kpis.screenedCandidates) * 100}%`, background: TIER_COLOR[tier.key] }} /></div>
              </div>
              <div className="tierStackValue"><b>{COUNT.format(tier.count)}</b><small>{pct(tier.count / kpis.screenedCandidates)}</small></div>
            </div>)}
          </div>
        </ChartCard>
      </div>
    </div>

    <div className="analysisSection" id="trend">
      <div className="sectionTitle"><div><span className="sectionIndex">B</span><div><h2>创新产出时间演变</h2><p>以专利申请年份为时间口径，观察范围为 {observed.startYear}—{observed.endYear}</p></div></div><span>2000—2025 完整时间轴</span></div>
      <ChartCard
        title="Annual Low-altitude Patent Candidates"
        eyebrow="ANNUAL SCREENED CANDIDATES"
        note={`${observed.startYear} 年之前未检索到候选记录，时间轴保留但标注为空；不补齐、不模拟。`}
        action={<div className="metricSwitch">
          {([['all', '全部'], ['A', 'A 高置信'], ['B', 'B 待复核'], ['C', 'C 外观设计']] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={tierFocus === key} className={tierFocus === key ? 'selected' : ''} onClick={() => setTierFocus(key)}>{label}</button>)}
        </div>}
      >
        <Chart option={annualOption} ariaLabel="年度低空专利候选数量堆叠柱状图" />
      </ChartCard>
      <div className="twoChartGrid annualPair">
        <ChartCard title="Annual Technical Patent Composition" eyebrow="INVENTION VS UTILITY" note="仅统计发明与实用新型（A+B）；外观设计属产品设计，不混入技术专利构成。">
          <Chart option={typeCompositionOption} ariaLabel="发明专利与实用新型年度构成" />
        </ChartCard>
        <ChartCard title="Cumulative High-confidence Candidates" eyebrow="CUMULATIVE A-CLASS" note={`A 类累计至 2025 年为 ${COUNT.format(kpis.highConfidence)} 项；2014 年前无新增。`}>
          <Chart option={cumulativeOption} ariaLabel="A 类高置信候选累计曲线" />
        </ChartCard>
      </div>
    </div>

    <div className="analysisSection" id="space">
      <div className="sectionTitle"><div><span className="sectionIndex">C</span><div><h2>九市创新产出空间分布</h2><p>按企业注册城市归属，城市内按专利唯一 ID 去重</p></div></div><span>点击城市联动下方统计与企业列表</span></div>
      <ChartCard
        title="High-confidence Patent Innovation Map"
        eyebrow="SPATIAL DISTRIBUTION"
        note={`当前展示：${mapMetricLabel}。悬停查看 A/B/C 与企业数；点击城市联动企业列表与城市年度曲线。`}
        action={<div className="metricSwitch">
          {MAP_METRICS.map((item) => <button key={item.key} type="button" aria-pressed={mapMetric === item.key} className={mapMetric === item.key ? 'selected' : ''} onClick={() => setMapMetric(item.key)}>{item.label}</button>)}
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
            onSelect={(name) => { setCityFocus(name); setTrendCity(name) }}
            ariaLabel={`九市${mapMetricLabel}分布图`}
          />
          : <div className="mapPlaceholder">{boundary.loading ? '行政边界载入中…' : `边界数据不可用${boundary.error ? `：${boundary.error}` : ''}`}</div>}
        {focusedCity && <div className="mapFocusBar">
          <span>已选中 <b>{focusedCity.city}</b> · 候选 {focusedCity.candidates} · A {focusedCity.a} · 企业 {focusedCity.enterprises}</span>
          <button type="button" className="ghostButton" onClick={() => setCityFocus('all')}>清除选择</button>
        </div>}
        <p className="inlineDataNote">{citySummary.zeroNote}</p>
      </ChartCard>

      <div className="twoChartGrid cityChartPair">
        <ChartCard title="City-level Patent Ranking" eyebrow="CITY RANKING" note="按候选专利唯一数排序；城市内去重，四项跨城市共同申请会在相关城市分别计数。">
          <Chart option={cityRankOption} ariaLabel="九市候选专利数量排名" />
        </ChartCard>
        <ChartCard title="City-level Patent Type Structure" eyebrow="PATENT TYPE BY CITY" note="城市内按专利类型拆分；堆叠高度等于该市候选专利唯一数。">
          <Chart option={cityTypeOption} ariaLabel="九市专利类型结构" />
        </ChartCard>
      </div>

      <ChartCard
        title={`${trendCity.replace(/市$/, '')} 年度专利产出`}
        eyebrow="CITY ANNUAL TREND"
        note="城市内去重口径；零值年份表示当前筛选无匹配记录。"
        action={<div className="metricSwitch citySwitch">
          {CITIES.map((city) => <button key={city} type="button" aria-pressed={trendCity === city} className={trendCity === city ? 'selected' : ''} onClick={() => setTrendCity(city)}>{city.replace(/市$/, '')}</button>)}
        </div>}
        className="cityTrendCard"
      >
        {cityYearRows.length === 0
          ? <div className="emptyRecords">No matched records — 该市在当前筛选结果中无候选专利。</div>
          : <Chart option={cityTrendOption} ariaLabel={`${trendCity}年度专利产出曲线`} />}
      </ChartCard>
    </div>

    <div className="analysisSection" id="tech">
      <div className="sectionTitle"><div><span className="sectionIndex">D</span><div><h2>低空技术领域结构</h2><p>技术主题来自名称、摘要、主权项的多标签关键词识别</p></div></div><span>{domains.domains.length} 个主题 · 合计命中 {COUNT.format(domains.overlapSum)}</span></div>
      <p className="inlineDataNote">Multi-label classification. Categories are not mutually exclusive. — 多标签分类，各主题之间存在重叠，主题数量相加不等于 {COUNT.format(kpis.screenedCandidates)} 项候选总量。</p>
      <div className="twoChartGrid domainCharts">
        <ChartCard
          title="Low-altitude Technology Domains"
          eyebrow="TECHNOLOGY DOMAINS"
          note="按候选专利数降序；切换 A/B 层级可对比高置信与待复核的主题分布差异。"
          action={<div className="metricSwitch">
            {DOMAIN_METRICS.map((item) => <button key={item.key} type="button" aria-pressed={domainMetric === item.key} className={domainMetric === item.key ? 'selected' : ''} onClick={() => setDomainMetric(item.key)}>{item.label}</button>)}
          </div>}
        >
          <Chart option={domainOption} ariaLabel="低空技术主题横向条形图" />
        </ChartCard>
        <ChartCard title="Technology Domain Distribution" eyebrow="DOMAIN TREEMAP" note="面积表示该主题的候选专利命中数；同一专利可属于多个主题，面积极差小于专利总量差。">
          <Chart option={domainTreemapOption} ariaLabel="技术主题矩形树图" />
        </ChartCard>
      </div>
    </div>

    <div className="analysisSection" id="actors">
      <div className="sectionTitle"><div><span className="sectionIndex">E</span><div><h2>企业创新主体</h2><p>{COUNT.format(kpis.enterprises)} 家关联目标企业，按候选专利与企业—专利关联分开计数</p></div></div><span>企业内部按专利唯一 ID 去重</span></div>
      <p className="inlineDataNote">同一项共同申请专利可关联多家目标企业，因此 {enterprises.count} 家企业专利数合计 {COUNT.format(enterprises.sumCandidates)} 项，大于区域唯一数 {COUNT.format(kpis.screenedCandidates)} 项；企业—专利关联 {COUNT.format(kpis.enterprisePatentLinks)} 条与专利唯一数不是同一指标。</p>
      <EnterprisePanel
        enterprises={enterprises.enterprises}
        byEnterprise={enterprisePatents.byEnterprise}
        patentMap={patentMap}
        cityFilter={cityFocus}
        onClearCity={() => setCityFocus('all')}
      />
    </div>

    <div className="analysisSection" id="collab">
      <div className="sectionTitle"><div><span className="sectionIndex">F</span><div><h2>创新合作网络</h2><p>基于候选专利中的共同申请关系，{collaboration.summary.enterpriseEdges} 条企业合作边</p></div></div><span>跨城市共同申请 {collaboration.summary.crossCityPatents} 项</span></div>
      <CollaborationPanel collaboration={collaboration} enterprises={enterprises.enterprises} />
    </div>

    <div className="analysisSection" id="search">
      <div className="sectionTitle"><div><span className="sectionIndex">G</span><div><h2>候选专利检索</h2><p>全部 {COUNT.format(patents.count)} 项初筛候选，可按层级、城市、年份、类型、主题与企业检索</p></div></div><span>点击行查看证据片段</span></div>
      <PatentExplorer patents={patents.patents} cityFilter={cityFocus === 'all' ? 'all' : cityFocus} onClearCity={() => setCityFocus('all')} />
    </div>

    <div className="analysisSection" id="method">
      <div className="sectionTitle"><div><span className="sectionIndex">H</span><div><h2>Data &amp; Methodology</h2><p>筛选规则、计数口径与当前限制</p></div></div><span>{overview.meta.dataVersion} · 脚本 v{overview.meta.scriptVersion}</span></div>
      <div className="innovationMethod">
        <div className="methodFlow" aria-label="专利筛选流程">
          <div className="flowPipeline">
            {FLOW_STEPS.slice(0, 3).map((step, index) => <div className="flowStep" key={step.label}>
              <span className="flowIndex">{index + 1}</span>
              <div><strong>{step.label}</strong><small>{step.note}</small></div>
            </div>)}
          </div>
          <p className="flowBranchLabel">Tier routing · 三档分流</p>
          {FLOW_STEPS.slice(3).map((step, index) => <div className="flowStep flowBranch" key={step.label}>
            <span className="flowIndex">{String.fromCharCode(65 + index)}</span>
            <div><strong>{step.label}</strong><small>{step.note}</small></div>
          </div>)}
        </div>
        <ol className="methodPoints">{METHOD_POINTS.map((point, index) => <li key={point}><span>{String(index + 1).padStart(2, '0')}</span>{point}</li>)}</ol>
      </div>
      <div className="methodMeta innovationMeta">
        <div><small>数据源</small><strong>{overview.meta.sourceFileName}</strong></div>
        <div><small>数据版本 / 脚本</small><strong>{overview.meta.dataVersion} · v{overview.meta.scriptVersion}</strong></div>
        <div><small>研究期 / 观测范围</small><strong>{overview.meta.studyPeriod.startYear}—{overview.meta.studyPeriod.endYear} · 候选 {observed.startYear}—{observed.endYear}</strong></div>
        <div><small>生成时间</small><strong>{overview.meta.generatedAt.replace('T', ' ').slice(0, 19)}</strong></div>
      </div>
      <p className="inlineDataNote">公开数据仅包含聚合统计与专利层面字段；摘要全文、主权项全文、企业统一社会信用代码与内部企业 ID 不进入前端数据。技术主题说明：{domains.note}</p>
    </div>

    <div className="screeningRules">
      <h3>筛选规则原文</h3>
      <div className="taxonomyTableWrap"><table className="dataTable"><thead><tr><th>项目</th><th>规则 / 定义</th><th>说明</th></tr></thead><tbody>
        {screening.rules.map((rule) => <tr key={rule.item}><td><strong>{rule.item}</strong></td><td>{rule.rule}</td><td>{rule.note}</td></tr>)}
      </tbody></table></div>
    </div>
  </div>
}
