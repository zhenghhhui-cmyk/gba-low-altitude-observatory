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
  rate: number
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
    const recentSample = read(sliceTotals(cube, { ...slice, city, from: recentStart }), 'sample')
    return {
      city,
      sample,
      labeled,
      rate: sample ? labeled / sample : 0,
      core,
      coreRate: labeled ? core / labeled : 0,
      upstream: read(totals, `${caliber}.chainMain.上游`),
      midstream: read(totals, `${caliber}.chainMain.中游`),
      downstream: read(totals, `${caliber}.chainMain.下游`),
      manufacturingRate: labeled ? manufacturing / labeled : 0,
      recentShare: sample ? recentSample / sample : 0,
      major,
    }
  }), [rows, caliber, cube, read, slice, recentStart])

  const sorted = useMemo(() => [...table].sort((left, right) => right.sample - left.sample), [table])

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
          return `<b>${row?.city ?? ''}</b><br/>${lines.join('<br/>')}<br/><span style="color:#607080">该市有标签企业 ${COUNT.format(total)} 家</span>`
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

  const rateOption: EChartsOption = useMemo(() => {
    const cities = sorted.map((row) => row.city.replace('市', ''))
    return {
      color: ['#4E8FCB', '#0B9F92'],
      grid: { left: 46, right: 28, top: 34, bottom: 14, containLabel: true },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => `${Number(value).toFixed(1)}%` },
      legend: { top: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
      xAxis: { type: 'value', max: 100, axisLabel: { color: '#607080', fontSize: 9, formatter: '{value}%' }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
      yAxis: { type: 'category', inverse: true, data: cities, axisLabel: { color: '#607080', fontSize: 10 }, axisLine: { show: false }, axisTick: { show: false } },
      series: [
        { name: '有标签率', type: 'bar', barMaxWidth: 9, data: sorted.map((row) => Math.round(row.rate * 1000) / 10), itemStyle: { borderRadius: [0, 3, 3, 0] } },
        { name: '核心占有标签', type: 'bar', barMaxWidth: 9, data: sorted.map((row) => Math.round(row.coreRate * 1000) / 10), itemStyle: { borderRadius: [0, 3, 3, 0] } },
      ],
    }
  }, [sorted])

  return <>
    <div className="twoChartGrid cityStructureCharts">
      <ChartCard
        title="九市内部结构：四大业态构成"
        eyebrow="MAJOR MIX INSIDE EACH CITY"
        note="每一条是一个城市自身的有标签企业构成（100% 堆叠），横轴为占比；比较的是结构差异，不是城市规模。严格口径取主营大类，宽松口径取涉及大类的并集。"
      >
        <Chart option={mixOption} ariaLabel="九市四大业态内部构成百分比堆叠" />
      </ChartCard>
      <ChartCard
        title="九市总量对比：有标签率与核心占比"
        eyebrow="COVERAGE AND CORE SHARE"
        note="有标签率 = 有标签企业 ÷ 该市样本；核心占比 = 核心产业企业 ÷ 该市有标签企业。两者分母不同，不能相互替代。"
      >
        <Chart option={rateOption} ariaLabel="九市有标签率与核心产业占比对比" />
      </ChartCard>
    </div>

    <div className="cityStructureTable">
      <table className="dataTable">
        <thead>
          <tr>
            <th>城市</th><th>样本</th><th>有标签</th><th>有标签率</th><th>核心产业</th><th>核心占有标签</th>
            <th>上游</th><th>中游</th><th>下游</th><th>制造占有标签</th><th>近五年样本占比</th>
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
              <td>{pct(row.rate)}</td>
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
        表格按样本量降序排列，可点击任意一行把整页切片切换到该城市。链条三列为<strong>主营链位</strong>计数，
        三者之和等于该市有标签企业数；「涉及链位」的多标签计数见产业链一节。
      </p>
    </div>
  </>
}
