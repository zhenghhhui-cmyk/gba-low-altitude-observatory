import { useMemo } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import type { AnnualView, CubeSlice, IndustryCube, ScaleView, Totals } from '../../types/industry'
import { AnnualPair } from './AnnualPair'

const COUNT = new Intl.NumberFormat('zh-CN')
const pct = (value: number) => `${(value * 100).toFixed(1)}%`
const AXIS_NAME = { color: '#5B6E80', fontSize: 10 }
const BADGE = <span className="sectionBadge">截面（当前切片）</span>
/** Segments narrower than this share (%) skip the inline label; tooltip and table give the numbers. */
const LABEL_MIN = 12

type Group = { key: string; label: string; color: string; ink: string }

/** Provider size labels (原始规模) — NOT the 国统字〔2017〕213号 statistical size class. */
const SIZE_GROUPS: Group[] = [
  { key: 'large', label: '大型', color: '#123B5C', ink: '#fff' },
  { key: 'medium', label: '中型', color: '#2F80ED', ink: '#fff' },
  { key: 'small', label: '小型', color: '#7FB0E8', ink: '#fff' },
  { key: 'micro', label: '微型', color: '#C6DCF5', ink: '#1F2A36' },
  { key: 'unknown', label: '未标注', color: '#C9D1DA', ink: '#1F2A36' },
]

/** Insured-persons proxy (参保人数分组): more insured persons = darker; missing = neutral grey. */
const INSURED_GROUPS: Group[] = [
  { key: 'zero', label: '0人', color: '#BFD9F2', ink: '#1F2A36' },
  { key: '1_9', label: '1—9人', color: '#8FB9E6', ink: '#1F2A36' },
  { key: '10_99', label: '10—99人', color: '#5C97D6', ink: '#fff' },
  { key: '100_299', label: '100—299人', color: '#3376BF', ink: '#fff' },
  { key: '300plus', label: '300人及以上', color: '#174E86', ink: '#fff' },
  { key: 'missing', label: '数据缺失', color: '#C9D1DA', ink: '#1F2A36' },
]

const SCALE_VIEWS: Array<{ key: ScaleView; label: string; hint: string }> = [
  { key: 'size', label: '规模分组（原始规模）', hint: '数据提供方「企业规模」原始标签：大型 / 中型 / 小型 / 微型 / 未标注' },
  { key: 'insured', label: '参保人数分组', hint: '提供方社保参保快照，作为人员规模代理；年份不一、缺失 26.7%，不等于从业人员' },
]

type Props = {
  cube: IndustryCube
  slice: CubeSlice
  mode: AnnualView
  totals: Totals
  rows: Array<{ city: string; totals: Totals }>
  annual: Array<{ year: number; totals: Totals }>
  annualCum: Array<{ year: number; totals: Totals }>
  read: (totals: Totals | undefined, key: string) => number
  withScope: (text: string) => string
  scopeLabel: string
  view: ScaleView
  onViewChange: (view: ScaleView) => void
  onSelectCity: (city: string) => void
}

type TableRow = {
  city: string
  shortName: string
  labeled: number
  counts: Record<string, number>
  shares: Record<string, number>
}

/** Round shares to 0.1% so each city's segments still add up to exactly 100.0%. */
function sharesFor(counts: Record<string, number>, groups: Group[], labeled: number): Record<string, number> {
  const result: Record<string, number> = {}
  if (!labeled) {
    for (const group of groups) result[group.key] = 0
    return result
  }
  let accumulated = 0
  groups.forEach((group, index) => {
    if (index === groups.length - 1) {
      result[group.key] = Math.round((100 - accumulated) * 10) / 10
      return
    }
    const rounded = Math.round((counts[group.key] / labeled) * 1000) / 10
    result[group.key] = rounded
    accumulated += rounded
  })
  return result
}

export function EnterpriseScale({
  cube, slice, mode, totals, rows, annual, annualCum, read, withScope, scopeLabel,
  view, onViewChange, onSelectCity,
}: Props) {
  const caliber = slice.caliber
  const caliberLabel = cube.calibers[caliber].label
  const labeled = read(totals, `${caliber}.labeled`)
  const groups = view === 'size' ? SIZE_GROUPS : INSURED_GROUPS
  const measureGroup = view === 'size' ? 'size' : 'insured'

  const sizeSummary = useMemo(() => SIZE_GROUPS.map((group) => {
    const count = read(totals, `${caliber}.size.${group.key}`)
    return { ...group, count, share: labeled ? count / labeled : 0 }
  }), [totals, caliber, labeled, read])
  const largeMedium = sizeSummary.filter((item) => item.key === 'large' || item.key === 'medium')
    .reduce((sum, item) => sum + item.count, 0)
  const unknownCount = sizeSummary.find((item) => item.key === 'unknown')?.count ?? 0
  // Summary strip follows the active view (size groups or insured-persons groups).
  const summary = useMemo(() => groups.map((group) => {
    const count = read(totals, `${caliber}.${measureGroup}.${group.key}`)
    return { ...group, count, share: labeled ? count / labeled : 0 }
  }), [groups, totals, caliber, measureGroup, labeled, read])
  const insuredCoveredTotal = summary
    .filter((item) => item.key !== 'missing' && item.key !== 'zero')
    .reduce((sum, item) => sum + item.count, 0)
  const coveredTotal = view === 'size' ? largeMedium : insuredCoveredTotal

  const table = useMemo<TableRow[]>(() => rows.map(({ city, totals: cityTotals }) => {
    const cityLabeled = read(cityTotals, `${caliber}.labeled`)
    const counts: Record<string, number> = {}
    for (const group of groups) counts[group.key] = read(cityTotals, `${caliber}.${measureGroup}.${group.key}`)
    return {
      city,
      shortName: city.replace('市', ''),
      labeled: cityLabeled,
      counts,
      shares: sharesFor(counts, groups, cityLabeled),
    }
  }).sort((left, right) => right.labeled - left.labeled), [rows, caliber, groups, measureGroup, read])

  const insuredCovered = (row: TableRow) => groups
    .filter((group) => group.key !== 'missing' && group.key !== 'zero')
    .reduce((sum, group) => sum + row.counts[group.key], 0)

  const option: EChartsOption = useMemo(() => ({
    color: groups.map((group) => group.color),
    grid: { left: 24, right: 26, top: 46, bottom: 36, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number }>
        const row = table[list[0]?.dataIndex ?? 0]
        if (!row) return ''
        const lines = groups.map((group) => `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${group.color};margin-right:5px"></span>`
          + `${group.label}：${COUNT.format(row.counts[group.key])} 家（${pct(row.shares[group.key] / 100)}）`)
        const tail = view === 'size'
          ? `大中型（中型+大型）占比：${pct(row.labeled ? (row.counts.large + row.counts.medium) / row.labeled : 0)}`
          : `参保人数有记录（≥1人）占比：${pct(row.labeled ? insuredCovered(row) / row.labeled : 0)}；缺失 ${COUNT.format(row.counts.missing)} 家`
        return `<b>${row.city}</b><br/>已分类企业 ${COUNT.format(row.labeled)} 家<br/>${lines.join('<br/>')}<br/><span style="color:#607080">${tail}</span>`
      },
    },
    legend: {
      top: 0,
      left: 'center',
      data: groups.map((group) => group.label),
      textStyle: { color: '#607080', fontSize: 10 },
      itemWidth: 10,
      itemHeight: 10,
    },
    xAxis: {
      type: 'value',
      min: 0,
      max: 100,
      name: '占该市已分类企业（%）',
      nameLocation: 'middle',
      nameGap: 26,
      nameTextStyle: AXIS_NAME,
      axisLabel: { color: '#607080', fontSize: 9, formatter: '{value}%' },
      splitLine: { lineStyle: { color: '#E8EDF2' } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      name: '城市',
      nameLocation: 'start',
      nameGap: 14,
      nameTextStyle: AXIS_NAME,
      data: table.map((row) => row.shortName),
      axisLabel: { color: '#607080', fontSize: 10 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: groups.map((group) => ({
      name: group.label,
      type: 'bar' as const,
      stack: 'scale',
      barMaxWidth: 18,
      emphasis: { focus: 'series' as const },
      data: table.map((row) => ({ value: row.shares[group.key], count: row.counts[group.key] })),
      label: {
        show: true,
        position: 'inside' as const,
        color: group.ink,
        fontSize: 9,
        formatter: (params: any) => (Number(params.value ?? 0) >= LABEL_MIN
          ? `${COUNT.format(params.data?.count ?? 0)} 家 · ${Number(params.value).toFixed(1)}%`
          : ''),
      },
    })),
  }), [groups, table, view])

  // ---- F1-B: size groups by registration year (follows the annual view switch) ----
  const years = annual.map((row) => row.year)
  const yearAxis = {
    type: 'category' as const,
    data: years,
    name: '注册年份',
    nameLocation: 'middle' as const,
    nameGap: 28,
    nameTextStyle: AXIS_NAME,
    axisLabel: { color: '#607080', fontSize: 9, interval: Math.max(0, Math.ceil(years.length / 7) - 1) },
    axisLine: { lineStyle: { color: '#E8EDF2' } },
    axisTick: { show: false },
  }
  const sizeAnnualOption = (annualView: 'add' | 'cum'): EChartsOption => {
    const seriesRows = annualView === 'add' ? annual : annualCum
    return {
      color: SIZE_GROUPS.map((group) => group.color),
      grid: { left: 58, right: 18, top: 62, bottom: 42, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number }>
          const index = list[0]?.dataIndex ?? 0
          const addRow = annual[index]
          const cumRow = annualCum[index]
          const lines = SIZE_GROUPS.map((group) => `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${group.color};margin-right:5px"></span>`
            + `${group.label}：当年新增 ${COUNT.format(read(addRow?.totals, `${caliber}.size.${group.key}`))} 家 ｜ 截至该年累计 ${COUNT.format(read(cumRow?.totals, `${caliber}.size.${group.key}`))} 家`)
          return `<b>${years[index]} 年</b><br/>${lines.join('<br/>')}`
            + `<br/><span style="color:#607080">五组互斥、合计 = 已分类企业：当年新增 ${COUNT.format(read(addRow?.totals, `${caliber}.labeled`))} 家 ｜ 截至该年累计 ${COUNT.format(read(cumRow?.totals, `${caliber}.labeled`))} 家；规模分组为数据提供方原始标签，不是统计口径划型</span>`
        },
      },
      legend: {
        top: 0,
        left: 'center',
        data: SIZE_GROUPS.map((group) => group.label),
        textStyle: { color: '#607080', fontSize: 10 },
        itemWidth: 10,
        itemHeight: 10,
      },
      xAxis: yearAxis,
      yAxis: {
        type: 'value',
        name: annualView === 'add' ? '企业数（家，当年新增）' : '企业数（家，累计）',
        nameTextStyle: AXIS_NAME,
        axisLabel: { color: '#607080', fontSize: 9 },
        splitLine: { lineStyle: { color: '#E8EDF2' } },
      },
      series: SIZE_GROUPS.map((group) => ({
        name: group.label,
        type: 'bar' as const,
        stack: 'size',
        barMaxWidth: 18,
        data: seriesRows.map((row) => read(row.totals, `${caliber}.size.${group.key}`)),
      })),
    }
  }

  const tableColumns = view === 'size'
    ? SIZE_GROUPS.map((group) => group.label)
    : INSURED_GROUPS.map((group) => group.label)
  const currentViewLabel = SCALE_VIEWS.find((item) => item.key === view)?.label ?? ''

  return (
    <div className="analysisSection" id="scale">
      <div className="sectionTitle">
        <div>
          <span className="sectionIndex">F1</span>
          <div>
            <h2>企业规模</h2>
            <p>数据提供方「企业规模」原始标签（不是统计口径划型）；可切换看参保人数代理</p>
          </div>
        </div>
        <span>{COUNT.format(labeled)} 家已分类 · {caliberLabel}</span>
      </div>

      <p className="inlineDataNote">
        规模分组取自数据提供方「企业规模」列（划型标准与年份未载；{COUNT.format(labeled - unknownCount)} 家有标签、{COUNT.format(unknownCount)} 家未标注），
        <strong>不是</strong>国家统计局统计口径划型——统计口径划型需同年从业人员、营业收入、资产总额，当前 0 家可判定；注册资本不用于规模划型。
        参保人数分组是提供方社保参保快照，仅作人员规模代理，不等于从业人员。
      </p>

      <div className="scaleSummary" aria-label={view === 'size' ? '规模分组摘要（随切片重算）' : '参保人数分组摘要（随切片重算）'}>
        {summary.map((item) => (
          <article key={item.key}>
            <span className="scaleDot" style={{ background: item.color }} />
            <div>
              <small>{item.label}</small>
              <b>{COUNT.format(item.count)}</b>
            </div>
            <em>{pct(item.share)}</em>
          </article>
        ))}
        <article className="scaleSummaryWide">
          <span className="scaleDot" style={{ background: '#123B5C' }} />
          <div>
            <small>{view === 'size' ? '大中型（中型 + 大型）占比' : '参保有记录（≥1人）占比'}</small>
            <b>{pct(labeled ? coveredTotal / labeled : 0)}</b>
          </div>
          <em>{COUNT.format(coveredTotal)} 家</em>
        </article>
      </div>

      <ChartCard
        title="九市企业规模构成"
        eyebrow="SIZE STRUCTURE BY CITY"
        note={withScope(
          `截面（当前切片）：按${currentViewLabel}统计，各市每条为 100% 堆叠，按已分类企业数降序；柱内标「企业数 · 占比」，面积不足 ${LABEL_MIN}% 的段不显示标签，数值见 tooltip 与下方表格。`
          + (view === 'size'
            ? '规模分组是数据提供方原始标签（大型 / 中型 / 小型 / 微型 / 未标注），不是官方统计口径划型。'
            : '参保人数分组为提供方社保参保快照：参保人数年份不一致（2025 年 8,745 家、2024 年 1,516、2023 年 507、2022 年 445、2021 年 32、2026 年 5），缺失 4,108 家（26.7%），0 人照录；仅作人员规模代理，不等于从业人员，不用于统计口径划型（全期为九市合计数字，随切片缩放）。'),
        )}
        action={BADGE}
      >
        <div className="scaleSwitch" role="group" aria-label="规模口径视图">
          {SCALE_VIEWS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={view === item.key ? 'scaleSwitchButton active' : 'scaleSwitchButton'}
              aria-pressed={view === item.key}
              title={item.hint}
              onClick={() => onViewChange(item.key)}
            >{item.label}</button>
          ))}
        </div>
        <Chart option={option} ariaLabel="九市企业规模构成百分比堆叠图" className="scaleChart" />
      </ChartCard>

      <div className="coreSplitTable scaleTable">
        <table className="dataTable">
          <thead>
            <tr>
              <th>城市</th>
              <th>已分类企业</th>
              {tableColumns.map((label) => <th key={label}>{label}</th>)}
              <th>{view === 'size' ? '大中型占比' : '参保（≥1人）占比'}</th>
            </tr>
          </thead>
          <tbody>
            {table.map((row) => (
              <tr
                key={row.city}
                className={slice.city === row.city ? 'activeCityRow' : undefined}
                onClick={() => onSelectCity(row.city)}
                title="点击切换为该城市切片"
              >
                <td><strong>{row.city}</strong>{slice.city === row.city && <span className="sliceTag">当前</span>}</td>
                <td>{COUNT.format(row.labeled)}</td>
                {groups.map((group) => (
                  <td key={group.key}>
                    <strong className="scaleCellCount">{COUNT.format(row.counts[group.key])}</strong>
                    <small className="scaleCellShare">{pct(row.shares[group.key] / 100)}</small>
                  </td>
                ))}
                <td>{view === 'size'
                  ? pct(row.labeled ? (row.counts.large + row.counts.medium) / row.labeled : 0)
                  : pct(row.labeled ? insuredCovered(row) / row.labeled : 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="inlineDataNote">
          数值与上方堆叠图一致（家数 + 占该市已分类企业比）；切换上方视图后表格同步切换为{view === 'size' ? '参保人数分组' : '规模分组'}。
          点击任意一行把整页切片切换到该城市。
        </p>
      </div>

      <AnnualPair
        mode={mode}
        title="规模分组年度构成"
        eyebrow="SIZE MIX BY REGISTRATION YEAR"
        ariaLabel="规模分组年度构成"
        addOption={sizeAnnualOption('add')}
        cumOption={sizeAnnualOption('cum')}
        addHint="堆叠柱：当年新增规模分组企业数"
        cumHint="堆叠柱：截至该年累计规模分组企业数"
        note={withScope(
          `按注册年份统计的企业规模分组（大型 / 中型 / 小型 / 微型 / 未标注；提供方原始标签，不是统计口径划型）。五组互斥，堆叠合计 = 已分类企业；早年样本少（2000—2010 年每年不超过 105 家），单年分组波动大，宜结合区间累计看。`
          + `左为当年新增，右为自切片起始年累计至该年；累计为注册队列累计，不是历史存续存量。左右纵轴量级不同，不可按柱高直接比较。当前范围：${scopeLabel}。`,
        )}
      />
    </div>
  )
}
