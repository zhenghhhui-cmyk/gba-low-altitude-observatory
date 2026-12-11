import { useMemo } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { sliceTotals } from '../../services/industryCube'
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
  sample: number
  labeled: number
  core: number
  coreRate: number
  upstream: number
  midstream: number
  downstream: number
  manufacturingRate: number
  recentShare: number
  major: Record<string, number>
}

export function CityStructure({ cube, slice, rows, read, onSelectCity }: Props) {
  const caliber = slice.caliber
  const recentStart = Math.max(slice.from, slice.to - 4)

  const table = useMemo<Row[]>(() => rows.map(({ city, totals }) => {
    const sample = read(totals, 'sample')
    const labeled = read(totals, `${caliber}.labeled`)
    const core = read(totals, `${caliber}.core`)
    const manufacturing = caliber === 'strict'
      ? read(totals, 'strict.mainMajor.01')
      : read(totals, 'loose.majorPresence.01')
    const major: Record<string, number> = {}
    for (const item of cube.taxonomy.majors) {
      major[item.code] = read(totals, caliber === 'strict' ? `strict.mainMajor.${item.code}` : `loose.majorPresence.${item.code}`)
    }
    const recentLabeled = read(sliceTotals(cube, { ...slice, city, from: recentStart }), `${caliber}.labeled`)
    return {
      city,
      sample,
      labeled,
      core,
      coreRate: labeled ? core / labeled : 0,
      upstream: read(totals, `${caliber}.chainMain.上游`),
      midstream: read(totals, `${caliber}.chainMain.中游`),
      downstream: read(totals, `${caliber}.chainMain.下游`),
      manufacturingRate: labeled ? manufacturing / labeled : 0,
      recentShare: labeled ? recentLabeled / labeled : 0,
      major,
    }
  }), [rows, caliber, cube, read, slice, recentStart])

  const sorted = useMemo(() => [...table].sort((left, right) => right.labeled - left.labeled), [table])

  const mixOption: EChartsOption = useMemo(() => {
    const cities = sorted.map((row) => row.city.replace('市', ''))
    const totals = sorted.map((row) => cube.taxonomy.majors.reduce((sum, major) => sum + (row.major[major.code] ?? 0), 0))
    return {
      color: cube.taxonomy.majors.map((major) => major.color),
      grid: { left: 46, right: 16, top: 34, bottom: 14, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number; marker: string; seriesName: string; value: number }>
          const row = sorted[list[0]?.dataIndex ?? 0]
          const total = totals[list[0]?.dataIndex ?? 0] || 1
          const lines = list.map((item) => `${item.marker}${item.seriesName}：${COUNT.format(item.value)} 家（${pct(item.value / total)}）`)
          return `<b>${row?.city ?? ''}</b><br/>${lines.join('<br/>')}<br/><span style="color:#607080">该市已分类企业 ${COUNT.format(total)} 家</span>`
        },
      },
      legend: { top: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
      xAxis: { type: 'value', max: 100, axisLabel: { color: '#607080', fontSize: 9, formatter: '{value}%' }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
      yAxis: { type: 'category', inverse: true, data: cities, axisLabel: { color: '#607080', fontSize: 10 }, axisLine: { show: false }, axisTick: { show: false } },
      series: cube.taxonomy.majors.map((major) => ({
        name: major.name,
        type: 'bar' as const,
        stack: 'mix',
        barMaxWidth: 15,
        emphasis: { focus: 'series' as const },
        data: sorted.map((row, index) => ({ value: totals[index] ? ((row.major[major.code] ?? 0) / totals[index]) * 100 : 0 })),
      })),
    }
  }, [sorted, cube.taxonomy.majors])

  const annualOption: EChartsOption = useMemo(() => {
    const years: number[] = []
    for (let year = slice.from; year <= slice.to; year += 1) years.push(year)
    const palette = ['#2F6FB0', '#0B9F92', '#C08A3E', '#7C6BC4', '#4F9E4F', '#B4664F', '#3E9CB8', '#8C6FA6', '#8C9AA6']
    const series = sorted.map((row, index) => ({
      name: row.city.replace('市', ''),
      type: 'bar' as const,
      stack: 'city',
      barMaxWidth: 20,
      emphasis: { focus: 'series' as const },
      itemStyle: { color: palette[index % palette.length], borderRadius: index === sorted.length - 1 ? [2, 2, 0, 0] : undefined },
      data: years.map((year) => read(sliceTotals(cube, { ...slice, city: row.city, from: year, to: year }), `${caliber}.labeled`)),
    }))
    return {
      grid: { left: 44, right: 20, top: 34, bottom: 26, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ axisValue: string; marker: string; seriesName: string; value: number }>
          const positive = list.filter((item) => Number(item.value ?? 0) > 0)
          const total = positive.reduce((sum, item) => sum + Number(item.value ?? 0), 0)
          return `<b>${list[0]?.axisValue} 年</b><br/>${positive.map((item) => `${item.marker}${item.seriesName}：${COUNT.format(item.value ?? 0)}`).join('<br/>')}<br/><span style="color:#607080">九市合计 ${COUNT.format(total)} 家</span>`
        },
      },
      legend: { top: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
      xAxis: { type: 'category', data: years, axisLabel: { color: '#607080', fontSize: 9, interval: Math.max(0, Math.ceil(years.length / 7) - 1) }, axisLine: { lineStyle: { color: '#E8EDF2' } }, axisTick: { show: false } },
      yAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 9 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
      series,
    }
  }, [sorted, slice, cube, caliber, read])

  return <>
    <div className="twoChartGrid cityStructureCharts">
      <ChartCard
        title="九市内部结构：四大业态构成"
        eyebrow="MAJOR MIX INSIDE EACH CITY"
        note="每一条是一个城市自身的已分类企业构成（100% 堆叠），横轴为占比；比较的是结构差异，不是城市规模。严格口径取主营大类，宽松口径取涉及大类的并集。"
      >
        <Chart option={mixOption} ariaLabel="九市四大业态内部构成百分比堆叠" />
      </ChartCard>
      <ChartCard
        title="九市逐年已分类企业构成"
        eyebrow="CLASSIFIED ENTERPRISES BY CITY AND YEAR"
        note="按注册年份堆叠九市，柱高即当年九市合计的已分类企业数；同一城市逐年可加，段高即该市当年贡献。"
      >
        <Chart option={annualOption} ariaLabel="九市逐年已分类企业构成" />
      </ChartCard>
    </div>

    <div className="cityStructureTable">
      <table className="dataTable">
        <thead>
          <tr>
            <th>城市</th><th>库内样本</th><th>已分类企业</th><th>核心产业</th><th>核心占已分类</th>
            <th>上游</th><th>中游</th><th>下游</th><th>制造占已分类</th><th>近五年占已分类</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr
              key={row.city}
              className={slice.city === row.city ? 'activeCityRow' : undefined}
              onClick={() => onSelectCity(row.city)}
              title="点击切换为该城市切片"
            >
              <td><strong>{row.city}</strong>{slice.city === row.city && <span className="sliceTag">当前</span>}</td>
              <td>{COUNT.format(row.sample)}</td>
              <td>{COUNT.format(row.labeled)}</td>
              <td>{COUNT.format(row.core)}</td>
              <td>{pct(row.coreRate)}</td>
              <td>{COUNT.format(row.upstream)}</td>
              <td>{COUNT.format(row.midstream)}</td>
              <td>{COUNT.format(row.downstream)}</td>
              <td>{pct(row.manufacturingRate)}</td>
              <td>{pct(row.recentShare)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="inlineDataNote">
        表格按已分类企业数降序排列，可点击任意一行把整页切片切换到该城市。「库内样本」只作背景参考，不参与任何占比。
        链条三列为<strong>主营链位</strong>计数，三者之和等于该市已分类企业数；「涉及链位」的多标签计数见产业链一节。
      </p>
    </div>
  </>
}
