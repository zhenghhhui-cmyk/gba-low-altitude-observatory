import { useMemo } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import type { CubeSlice, IndustryCube, Totals } from '../../types/industry'

const COUNT = new Intl.NumberFormat('zh-CN')
const pct = (value: number) => `${(value * 100).toFixed(1)}%`
const AXIS_NAME = { color: '#5B6E80', fontSize: 10 }
const BADGE = <span className="sectionBadge">截面（当前切片）</span>
const LABEL_MIN = 12

type Group = { key: string; label: string; color: string; ink: string }

const AGE_GROUPS: Group[] = [
  { key: '0_3', label: '0—3年', color: '#D7EEEA', ink: '#0B3B37' },
  { key: '4_5', label: '4—5年', color: '#8FD3CB', ink: '#0B3B37' },
  { key: '6_10', label: '6—10年', color: '#2FA79B', ink: '#fff' },
  { key: '11plus', label: '11年及以上', color: '#0B6E66', ink: '#fff' },
]

/** Cohort-outcome groups: 撤销 and 其他/未知 are merged into one neutral segment. */
const COHORT_GROUPS: Group[] = [
  { key: 'active', label: '存续/在业', color: '#0B9F92', ink: '#fff' },
  { key: 'dereg', label: '注销', color: '#8794A8', ink: '#fff' },
  { key: 'revoked', label: '吊销', color: '#E7973D', ink: '#fff' },
  { key: 'other', label: '撤销及其他', color: '#C9D1DA', ink: '#1F2A36' },
]

const EXIT_TYPES: Array<{ key: string; color: string }> = [
  { key: '注销', color: '#8794A8' },
  { key: '吊销', color: '#E7973D' },
  { key: '撤销', color: '#C9D1DA' },
]

const EXIT_YEARS = Array.from({ length: 13 }, (_, index) => String(2013 + index))

type Props = {
  cube: IndustryCube
  slice: CubeSlice
  totals: Totals
  rows: Array<{ city: string; totals: Totals }>
  annual: Array<{ year: number; totals: Totals }>
  read: (totals: Totals | undefined, key: string) => number
  withScope: (text: string) => string
  scopeLabel: string
}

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

/**
 * F2 — subject life cycle from the 2025 snapshot: registration age (工商登记年龄),
 * current registration status by registration cohort, and the exit records whose
 * exit date could be resolved. All three are descriptive; the site publishes no
 * survival analysis.
 */
export function EnterpriseLifecycle({ cube, slice, totals, rows, annual, read, withScope, scopeLabel }: Props) {
  const caliber = slice.caliber
  const caliberLabel = cube.calibers[caliber].label
  const labeled = read(totals, `${caliber}.labeled`)

  const statusSummary = [
    { key: 'active', label: '存续/在业', color: '#0B9F92', count: read(totals, `${caliber}.status.active`) },
    { key: 'dereg', label: '注销', color: '#8794A8', count: read(totals, `${caliber}.status.dereg`) },
    { key: 'revoked', label: '吊销', color: '#E7973D', count: read(totals, `${caliber}.status.revoked`) },
    {
      key: 'other',
      label: '撤销及其他',
      color: '#C9D1DA',
      count: read(totals, `${caliber}.status.cancelled`) + read(totals, `${caliber}.status.other`),
    },
  ]
  const ageSummary = AGE_GROUPS.map((group) => ({
    ...group,
    count: read(totals, `${caliber}.age.${group.key}`),
  }))

  // ---- F2-A: registration age structure across the nine cities ----
  const ageTable = useMemo(() => rows.map(({ city, totals: cityTotals }) => {
    const cityLabeled = read(cityTotals, `${caliber}.labeled`)
    const counts: Record<string, number> = {}
    for (const group of AGE_GROUPS) counts[group.key] = read(cityTotals, `${caliber}.age.${group.key}`)
    return {
      city,
      shortName: city.replace('市', ''),
      labeled: cityLabeled,
      counts,
      shares: sharesFor(counts, AGE_GROUPS, cityLabeled),
    }
  }).sort((left, right) => right.labeled - left.labeled), [rows, caliber, read])

  const ageOption: EChartsOption = useMemo(() => ({
    color: AGE_GROUPS.map((group) => group.color),
    grid: { left: 24, right: 26, top: 44, bottom: 36, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number }>
        const row = ageTable[list[0]?.dataIndex ?? 0]
        if (!row) return ''
        const lines = AGE_GROUPS.map((group) => `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${group.color};margin-right:5px"></span>`
          + `${group.label}：${COUNT.format(row.counts[group.key])} 家（${pct(row.shares[group.key] / 100)}）`)
        return `<b>${row.city}</b><br/>已分类企业 ${COUNT.format(row.labeled)} 家<br/>${lines.join('<br/>')}`
          + `<br/><span style="color:#607080">登记年龄 = 2025 − 注册年份（2025-12-31 基准），不是低空业务经营年限</span>`
      },
    },
    legend: {
      top: 0,
      left: 'center',
      data: AGE_GROUPS.map((group) => group.label),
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
      data: ageTable.map((row) => row.shortName),
      axisLabel: { color: '#607080', fontSize: 10 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: AGE_GROUPS.map((group) => ({
      name: group.label,
      type: 'bar' as const,
      stack: 'age',
      barMaxWidth: 18,
      emphasis: { focus: 'series' as const },
      data: ageTable.map((row) => ({ value: row.shares[group.key], count: row.counts[group.key] })),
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
  }), [ageTable])

  // ---- F2-B: current status of each registration cohort (100% stacked by year) ----
  const years = annual.map((row) => row.year)
  const cohortRows = useMemo(() => annual.map(({ year, totals: yearTotals }) => {
    const yearLabeled = read(yearTotals, `${caliber}.labeled`)
    const counts: Record<string, number> = {
      active: read(yearTotals, `${caliber}.status.active`),
      dereg: read(yearTotals, `${caliber}.status.dereg`),
      revoked: read(yearTotals, `${caliber}.status.revoked`),
      other: read(yearTotals, `${caliber}.status.cancelled`) + read(yearTotals, `${caliber}.status.other`),
    }
    return { year, labeled: yearLabeled, counts, shares: sharesFor(counts, COHORT_GROUPS, yearLabeled) }
  }), [annual, caliber, read])

  const cohortOption: EChartsOption = useMemo(() => ({
    color: COHORT_GROUPS.map((group) => group.color),
    grid: { left: 50, right: 18, top: 46, bottom: 42, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      confine: true,
      formatter: (params: unknown) => {
        const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number }>
        const row = cohortRows[list[0]?.dataIndex ?? 0]
        if (!row) return ''
        const lines = COHORT_GROUPS.map((group) => `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${group.color};margin-right:5px"></span>`
          + `${group.label}：${COUNT.format(row.counts[group.key])} 家（${pct(row.shares[group.key] / 100)}）`)
        return `<b>${row.year} 年注册</b>（截至 2025-12-31 当前状态）<br/>当年注册已分类 ${COUNT.format(row.labeled)} 家<br/>${lines.join('<br/>')}`
      },
    },
    legend: {
      top: 0,
      left: 'center',
      data: COHORT_GROUPS.map((group) => group.label),
      textStyle: { color: '#607080', fontSize: 10 },
      itemWidth: 10,
      itemHeight: 10,
    },
    xAxis: {
      type: 'category',
      data: years,
      name: '注册年份',
      nameLocation: 'middle',
      nameGap: 28,
      nameTextStyle: AXIS_NAME,
      axisLabel: { color: '#607080', fontSize: 9, interval: Math.max(0, Math.ceil(years.length / 7) - 1) },
      axisLine: { lineStyle: { color: '#E8EDF2' } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      interval: 25,
      name: '占该年注册已分类（%）',
      nameTextStyle: AXIS_NAME,
      axisLabel: { color: '#607080', fontSize: 9, formatter: '{value}%' },
      splitLine: { lineStyle: { color: '#E8EDF2' } },
    },
    series: COHORT_GROUPS.map((group) => ({
      name: group.label,
      type: 'bar' as const,
      stack: 'cohort',
      barMaxWidth: 18,
      emphasis: { focus: 'series' as const },
      data: cohortRows.map((row) => ({ value: row.shares[group.key], count: row.counts[group.key] })),
      label: {
        show: true,
        position: 'inside' as const,
        color: group.ink,
        fontSize: 8,
        formatter: (params: any) => (Number(params.value ?? 0) >= 25 ? `${Math.round(Number(params.value))}%` : ''),
      },
    })),
  }), [cohortRows, years])

  // ---- F2-C / F2-D: exit records (follow only city and caliber, not the year window) ----
  const lifecycle = cube.lifecycle
  const block = lifecycle.byCaliber[caliber]
  const cityScoped = slice.city !== 'all'
  const exitRows = useMemo(() => EXIT_YEARS.map((year) => {
    const source = cityScoped ? block.exitsByCity[slice.city]?.[year] : block.exitsByYear[year]
    const counts = Object.fromEntries(EXIT_TYPES.map(({ key }) => [key, source?.[key] ?? 0])) as Record<string, number>
    return { year, counts, total: Object.values(counts).reduce((sum, value) => sum + value, 0) }
  }), [block, cityScoped, slice.city])

  const duration = useMemo(() => {
    const source = cityScoped ? block.durationByCity[slice.city] : block.durationByYear
    return source ?? Array.from({ length: 22 }, (_, index) => ({ years: index, count: 0 }))
  }, [block, cityScoped, slice.city])

  const withExit = exitRows.reduce((sum, row) => sum + row.total, 0)
  const exitTypeTotals = Object.fromEntries(EXIT_TYPES.map(({ key }) => [key, exitRows.reduce((sum, row) => sum + row.counts[key], 0)])) as Record<string, number>
  const nonActive = labeled - read(totals, `${caliber}.status.active`)
  const withoutDate = Math.max(0, nonActive - withExit)
  const earlyExits = exitRows.filter((row) => Number(row.year) <= 2017).reduce((sum, row) => sum + row.total, 0)
  const peak = duration.reduce((best, item) => (item.count > best.count ? item : best), { years: 0, count: 0 })
  const dateShare = nonActive ? withExit / nonActive : 0

  const exitYearOption: EChartsOption = useMemo(() => ({
    color: EXIT_TYPES.map((item) => item.color),
    grid: { left: 52, right: 14, top: 42, bottom: 40, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number; marker: string; seriesName: string }>
        const row = exitRows[list[0]?.dataIndex ?? 0]
        if (!row) return ''
        const lines = EXIT_TYPES.map(({ key }) => `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${EXIT_TYPES.find((item) => item.key === key)?.color};margin-right:5px"></span>`
          + `${key}：${COUNT.format(row.counts[key])} 家`)
        return `<b>${row.year} 年退出</b><br/>${lines.join('<br/>')}<br/>合计 ${COUNT.format(row.total)} 家`
      },
    },
    legend: {
      top: 0,
      left: 'center',
      data: EXIT_TYPES.map((item) => item.key),
      textStyle: { color: '#607080', fontSize: 10 },
      itemWidth: 10,
      itemHeight: 10,
    },
    xAxis: {
      type: 'category',
      data: EXIT_YEARS,
      name: '退出年份',
      nameLocation: 'middle',
      nameGap: 28,
      nameTextStyle: AXIS_NAME,
      axisLabel: { color: '#607080', fontSize: 9, interval: 0 },
      axisLine: { lineStyle: { color: '#E8EDF2' } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      name: '退出企业家数（家）',
      nameTextStyle: AXIS_NAME,
      axisLabel: { color: '#607080', fontSize: 9 },
      splitLine: { lineStyle: { color: '#E8EDF2' } },
    },
    series: EXIT_TYPES.map(({ key }) => ({
      name: key,
      type: 'bar' as const,
      stack: 'exit',
      barMaxWidth: 18,
      data: exitRows.map((row) => row.counts[key]),
    })),
  }), [exitRows])

  const exitDurationOption: EChartsOption = useMemo(() => ({
    grid: { left: 52, right: 18, top: 42, bottom: 40, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number }>
        const item = duration[list[0]?.dataIndex ?? 0]
        if (!item) return ''
        return `<b>存续 ${item.years} 年后退出</b><br/>${COUNT.format(item.count)} 家`
      },
    },
    xAxis: {
      type: 'category',
      data: duration.map((item) => String(item.years)),
      name: '退出时存续时长（年）',
      nameLocation: 'middle',
      nameGap: 28,
      nameTextStyle: AXIS_NAME,
      axisLabel: { color: '#607080', fontSize: 9, interval: 1 },
      axisLine: { lineStyle: { color: '#E8EDF2' } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      name: '退出企业家数（家）',
      nameTextStyle: AXIS_NAME,
      axisLabel: { color: '#607080', fontSize: 9 },
      splitLine: { lineStyle: { color: '#E8EDF2' } },
    },
    series: [{
      name: '退出企业',
      type: 'bar',
      barMaxWidth: 12,
      data: duration.map((item) => ({
        value: item.count,
        itemStyle: { color: item.years === peak.years && item.count > 0 ? '#123B5C' : '#7FB0E8', borderRadius: [2, 2, 0, 0] },
        label: item.years === peak.years && item.count > 0
          ? { show: true, position: 'top', color: '#1F2A36', fontSize: 9, formatter: `峰值 ${COUNT.format(item.count)} 家` }
          : { show: false },
      })),
    }],
  }), [duration, peak])

  return (
    <div className="analysisSection" id="lifecycle">
      <div className="sectionTitle">
        <div>
          <span className="sectionIndex">F2</span>
          <div>
            <h2>企业生命周期</h2>
            <p>工商登记年龄、当前登记状态与退出记录；均为 2025 年快照，不是低空业务经营年限</p>
          </div>
        </div>
        <span>基准日 {lifecycle.baseDate} · {caliberLabel}</span>
      </div>

      <p className="inlineDataNote">
        登记年龄 = 2025 − 注册年份（2025-12-31 基准，年份差），<strong>不是低空业务经营年限</strong>（低空业务开始年份未知）；
        当前登记状态为企查查 2025 年快照，不是逐年状态序列；退出记录只含可解析出日期的退出企业（注销/吊销/撤销），早期退出存在名录覆盖不足（存续者偏差）。
        本轮只做描述性统计，不做存活或生存分析。
      </p>

      <p className="scaleSummaryLabel">当前登记状态（2025 年快照）· {scopeLabel}</p>
      <div className="scaleSummary" aria-label="当前登记状态摘要">
        {statusSummary.map((item) => (
          <article key={item.key}>
            <span className="scaleDot" style={{ background: item.color }} />
            <div>
              <small>{item.label}</small>
              <b>{COUNT.format(item.count)}</b>
            </div>
            <em>{pct(labeled ? item.count / labeled : 0)}</em>
          </article>
        ))}
      </div>

      <p className="scaleSummaryLabel">登记年龄组（2025 − 注册年份）· {scopeLabel}</p>
      <div className="scaleSummary" aria-label="登记年龄组摘要">
        {ageSummary.map((item) => (
          <article key={item.key}>
            <span className="scaleDot" style={{ background: item.color }} />
            <div>
              <small>{item.label}</small>
              <b>{COUNT.format(item.count)}</b>
            </div>
            <em>{pct(labeled ? item.count / labeled : 0)}</em>
          </article>
        ))}
      </div>

      <ChartCard
        title="九市企业登记年龄结构"
        eyebrow="REGISTRATION AGE STRUCTURE BY CITY"
        note={withScope('截面（当前切片）：登记年龄 = 2025 − 注册年份（2025-12-31 基准，年份差；与注册年份一一对应）；不是低空业务经营年限（低空业务开始年份未知）；含全部已分类样本（含已注销/吊销）。每条为 100% 堆叠，按已分类企业数降序，柱内标「企业数 · 占比」，面积不足 ' + LABEL_MIN + '% 的段见 tooltip。')}
        action={BADGE}
      >
        <Chart option={ageOption} ariaLabel="九市企业登记年龄结构百分比堆叠图" className="scaleChart" />
      </ChartCard>

      <ChartCard
        title="各注册年份队列的当前状态构成"
        eyebrow="CURRENT STATUS BY REGISTRATION COHORT"
        note={withScope(`截面（当前切片，不随年度视图切换）：按截至 2025-12-31 的当前登记状态回看各注册队列结局；不是逐年状态变化，也不是生存分析；早年队列样本少（2000 年 21 家）；早期退出主体可能未被名录覆盖（存续者偏差），退出比例可能被低估。纵轴为占该年注册已分类企业的百分比，段内仅标注占比 ≥ 25% 的段，完整家数见 tooltip。当前范围：${scopeLabel}。`)}
        action={BADGE}
      >
        <Chart option={cohortOption} ariaLabel="各注册年份队列的当前状态构成百分比堆叠图" className="lifecycleCohortChart" />
      </ChartCard>

      <div className="lifecycleGrid">
        <ChartCard
          title="退出年份分布"
          eyebrow="EXITS BY YEAR"
          note={withScope(`仅含可解析退出日期的 ${COUNT.format(withExit)} 家（注销 ${COUNT.format(exitTypeTotals['注销'] ?? 0)} / 吊销 ${COUNT.format(exitTypeTotals['吊销'] ?? 0)} / 撤销 ${COUNT.format(exitTypeTotals['撤销'] ?? 0)}），占非存续 ${COUNT.format(nonActive)} 家的 ${pct(dateShare)}，另 ${COUNT.format(withoutDate)} 家无日期；2017 年及以前合计仅 ${COUNT.format(earlyExits)} 家，为名录覆盖与日期记录不全，不得解读为早年很少退出。横轴是退出年份（非注册年份），不受注册年份切片影响；当前范围：${scopeLabel}。`)}
        >
          <Chart option={exitYearOption} ariaLabel="退出年份分布堆叠柱图" className="lifecycleChart" />
        </ChartCard>
        <ChartCard
          title="退出时存续时长分布"
          eyebrow="YEARS FROM REGISTRATION TO EXIT"
          note={withScope(`仅上述 ${COUNT.format(withExit)} 家；横轴为退出时存续时长 = 退出年份 − 注册年份（整年差 0—21 年，非精确到日）；峰值 ${peak.years} 年（${COUNT.format(peak.count)} 家）；只描述名录内退出样本，不代表全行业企业寿命，不做存活或生存分析。不受注册年份切片影响；当前范围：${scopeLabel}。`)}
        >
          <Chart option={exitDurationOption} ariaLabel="退出时存续时长分布柱图" className="lifecycleChart" />
        </ChartCard>
      </div>
    </div>
  )
}
