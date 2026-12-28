import { useMemo } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import type { CubeSlice, IndustryCube, Totals } from '../../types/industry'

const COUNT = new Intl.NumberFormat('zh-CN')
const pct = (value: number) => `${(value * 100).toFixed(1)}%`

type Props = {
  cube: IndustryCube
  slice: CubeSlice
  rows: Array<{ city: string; totals: Totals }>
  read: (totals: Totals | undefined, key: string) => number
  onSelectCity: (city: string) => void
}

type Row = {
  city: string
  shortName: string
  labeled: number
  core: number
  nonCore: number
  coreShare: number
}

/**
 * The city-level core / non-core split for the current slice.
 *
 * Core and non-core are mutually exclusive labels (core + nonCore = labeled),
 * so a 100% stacked horizontal bar is exact: each city is one full bar whose
 * two segments always add up to that city's classified enterprises. The table
 * below repeats the same numbers so readers can check them without reading
 * segment widths. This replaces the old dark / light middle-category panels,
 * whose colour only marked whether a middle category contained a core minor.
 */
export function CityCoreSplit({ cube, slice, rows, read, onSelectCity }: Props) {
  const caliber = slice.caliber

  const table = useMemo<Row[]>(() => rows
    .map(({ city, totals }) => {
      const labeled = read(totals, `${caliber}.labeled`)
      const core = read(totals, `${caliber}.core`)
      const nonCore = read(totals, `${caliber}.nonCore`)
      return {
        city,
        shortName: city.replace('市', ''),
        labeled,
        core,
        nonCore,
        coreShare: labeled ? core / labeled : 0,
      }
    })
    .sort((left, right) => right.coreShare - left.coreShare || right.labeled - left.labeled), [rows, caliber, read])

  const option: EChartsOption = useMemo(() => ({
    color: ['#0B9F92', '#8794A8'],
    grid: { left: 24, right: 26, top: 44, bottom: 36, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number }>
        const row = table[list[0]?.dataIndex ?? 0]
        if (!row) return ''
        return `<b>${row.city}</b><br/>已分类企业 ${COUNT.format(row.labeled)} 家`
          + `<br/>核心产业 ${COUNT.format(row.core)} 家（${pct(row.coreShare)}）`
          + `<br/>非核心产业 ${COUNT.format(row.nonCore)} 家（${pct(row.labeled ? row.nonCore / row.labeled : 0)}）`
      },
    },
    legend: {
      top: 0,
      data: ['核心产业企业', '非核心产业企业'],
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
      nameTextStyle: { color: '#5B6E80', fontSize: 10 },
      axisLabel: { color: '#607080', fontSize: 9, formatter: '{value}%' },
      splitLine: { lineStyle: { color: '#E8EDF2' } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      name: '城市',
      nameLocation: 'start',
      nameGap: 14,
      nameTextStyle: { color: '#5B6E80', fontSize: 10 },
      data: table.map((row) => row.shortName),
      axisLabel: { color: '#607080', fontSize: 10 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      {
        name: '核心产业企业',
        type: 'bar',
        stack: 'share',
        barMaxWidth: 18,
        emphasis: { focus: 'series' },
        data: table.map((row) => ({
          value: Math.round(row.coreShare * 1000) / 10,
          count: row.core,
        })),
        label: {
          show: true,
          position: 'inside',
          color: '#fff',
          fontSize: 9,
          formatter: (params: any) => (Number(params.value ?? 0) >= 12 ? `${COUNT.format(params.data?.count ?? 0)} 家 · ${Number(params.value).toFixed(1)}%` : ''),
        },
      },
      {
        name: '非核心产业企业',
        type: 'bar',
        stack: 'share',
        barMaxWidth: 18,
        emphasis: { focus: 'series' },
        data: table.map((row) => ({
          value: Math.round((1 - row.coreShare) * 1000) / 10,
          count: row.nonCore,
        })),
        label: {
          show: true,
          position: 'inside',
          color: '#fff',
          fontSize: 9,
          formatter: (params: any) => (Number(params.value ?? 0) >= 14 ? `${COUNT.format(params.data?.count ?? 0)} 家 · ${Number(params.value).toFixed(1)}%` : ''),
        },
      },
    ],
  }), [table])

  return <>
    <ChartCard
      title="九市核心 / 非核心企业构成"
      eyebrow="CORE SPLIT BY CITY"
      note={`${slice.city === 'all' ? '九市合计' : slice.city} · ${slice.from}—${slice.to} · ${cube.calibers[caliber].label}｜截面（当前切片）：按“宽口径_核心属性”标签互斥划分，核心 + 非核心 = 该市已分类企业，不重叠；每条为 100% 堆叠，柱内标“企业数 · 占比”，面积不足时数值见 tooltip 与下方表格。按核心占比降序，分母为各市已分类企业。`}
      action={<span className="sectionBadge">截面（当前切片）</span>}
    >
      <Chart option={option} ariaLabel="九市核心与非核心企业构成百分比堆叠图" className="coreSplitChart" />
    </ChartCard>
    <div className="coreSplitTable">
      <table className="dataTable">
        <thead>
          <tr><th>城市</th><th>已分类企业</th><th>核心产业</th><th>核心占比</th><th>非核心产业</th><th>非核心占比</th></tr>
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
              <td>{COUNT.format(row.core)}</td>
              <td>{pct(row.coreShare)}</td>
              <td>{COUNT.format(row.nonCore)}</td>
              <td>{pct(row.labeled ? row.nonCore / row.labeled : 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="inlineDataNote">数值与上方堆叠图一致，可逐市核对；点击任意一行把整页切片切换到该城市。</p>
    </div>
  </>
}
