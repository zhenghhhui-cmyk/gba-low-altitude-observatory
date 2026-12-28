import { useMemo } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { sliceTotals } from '../../services/industryCube'
import { COLORS } from '../../utils/constants'
import type { AnnualView, CubeSlice, IndustryCube, Totals } from '../../types/industry'
import { AnnualPair } from './AnnualPair'

const COUNT = new Intl.NumberFormat('zh-CN')
const pct = (value: number) => `${(value * 100).toFixed(1)}%`

type Props = {
  cube: IndustryCube
  slice: CubeSlice
  mode: AnnualView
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

export function CityStructure({ cube, slice, mode, rows, read, onSelectCity }: Props) {
  const caliber = slice.caliber
  const recentStart = Math.max(slice.from, slice.to - 4)
  const scopeText = `${slice.city === 'all' ? '九市合计' : slice.city} · ${slice.from}—${slice.to} · ${cube.calibers[caliber].label}`
  const withScope = (text: string) => `${scopeText}｜${text}`

  const table = useMemo<Row[]>(() => rows.map(({ city, totals }) => {
    const sample = read(totals, 'sample')
    const labeled = read(totals, `${caliber}.labeled`)
    const core = read(totals, `${caliber}.core`)
    const manufacturing = read(totals, `${caliber}.mainMajor.01`)
    const major: Record<string, number> = {}
    for (const item of cube.taxonomy.majors) {
      major[item.code] = read(totals, `${caliber}.mainMajor.${item.code}`)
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
      grid: { left: 58, right: 26, top: 46, bottom: 34, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number; marker: string; seriesName: string; value: number }>
          const row = sorted[list[0]?.dataIndex ?? 0]
          const total = totals[list[0]?.dataIndex ?? 0] || 1
          const lines = list.map((item) => `${item.marker}${item.seriesName}：${COUNT.format(item.value)} 家（${pct(item.value / total)}）`)
          return `<b>${row?.city ?? ''}</b><br/>${lines.join('<br/>')}<br/><span style="color:#607080">该市已分类企业 ${COUNT.format(total)} 家（分母 = 该市已分类企业）</span>`
        },
      },
      legend: { top: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
      xAxis: {
        type: 'value',
        max: 100,
        name: '占该市已分类企业（%）',
        nameLocation: 'middle',
        nameGap: 24,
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
        data: cities,
        axisLabel: { color: '#607080', fontSize: 10 },
        axisLine: { show: false },
        axisTick: { show: false },
      },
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

  const years = useMemo(() => {
    const list: number[] = []
    for (let year = slice.from; year <= slice.to; year += 1) list.push(year)
    return list
  }, [slice.from, slice.to])

  const annualData = useMemo(() => {
    const citySeries = sorted.map((row) => {
      const add = years.map((year) => read(sliceTotals(cube, { ...slice, city: row.city, from: year, to: year }), `${caliber}.labeled`))
      let running = 0
      const cum = add.map((value) => { running += value; return running })
      const color = COLORS.cities[cube.cities.indexOf(row.city)] ?? COLORS.cities[0]
      return { city: row.city, short: row.city.replace('市', ''), add, cum, color }
    })
    const totalAdd = years.map((_, index) => citySeries.reduce((sum, item) => sum + item.add[index], 0))
    let totalRunning = 0
    const totalCum = totalAdd.map((value) => { totalRunning += value; return totalRunning })
    return { citySeries, totalAdd, totalCum }
  }, [sorted, years, cube, slice, caliber, read])

  const makeAnnualOption = (view: 'add' | 'cum'): EChartsOption => {
    const { citySeries, totalAdd, totalCum } = annualData
    const key = view === 'add' ? 'add' : 'cum'
    return {
      grid: { left: 54, right: 18, top: 58, bottom: 42, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number; marker: string; seriesName: string }>
          const index = list[0]?.dataIndex ?? 0
          const lines = list.map((item) => {
            const series = citySeries.find((entry) => entry.short === item.seriesName)
            if (!series) return ''
            return `${item.marker}${item.seriesName}：当年新增 ${COUNT.format(series.add[index] ?? 0)} 家 ｜ 截至该年累计 ${COUNT.format(series.cum[index] ?? 0)} 家`
          }).filter(Boolean)
          return `<b>${years[index]} 年</b><br/>${lines.join('<br/>')}`
            + `<br/><span style="color:#607080">九市合计：当年新增 ${COUNT.format(totalAdd[index] ?? 0)} 家 ｜ 截至该年累计 ${COUNT.format(totalCum[index] ?? 0)} 家</span>`
        },
      },
      legend: {
        top: 0,
        left: 'center',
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
        nameTextStyle: { color: '#5B6E80', fontSize: 10 },
        axisLabel: { color: '#607080', fontSize: 9, interval: Math.max(0, Math.ceil(years.length / 7) - 1) },
        axisLine: { lineStyle: { color: '#E8EDF2' } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        name: view === 'add' ? '企业数（家，当年新增）' : '企业数（家，累计）',
        nameTextStyle: { color: '#5B6E80', fontSize: 10 },
        axisLabel: { color: '#607080', fontSize: 9 },
        splitLine: { lineStyle: { color: '#E8EDF2' } },
      },
      series: citySeries.map((item) => ({
        name: item.short,
        type: 'bar' as const,
        stack: 'city',
        barMaxWidth: 20,
        emphasis: { focus: 'series' as const },
        itemStyle: { color: item.color },
        data: item[key],
      })),
    }
  }

  return <>
    <div className="cityStructureCharts">
      <ChartCard
        title="九市内部结构：四大业态构成"
        eyebrow="MAJOR MIX INSIDE EACH CITY"
        note={withScope('截面（当前切片）：每一条是一个城市自身的已分类企业构成（100% 堆叠），横轴为占比；比较的是结构差异，不是城市规模。按企业主营大类统计，四类互斥，之和等于该市已分类企业数，分母为该市已分类企业。')}
        action={<span className="sectionBadge">截面（当前切片）</span>}
      >
        <Chart option={mixOption} ariaLabel="九市四大业态内部构成百分比堆叠" />
      </ChartCard>
      <AnnualPair
        mode={mode}
        title="九市已分类企业构成"
        eyebrow="CLASSIFIED ENTERPRISES BY CITY AND YEAR"
        ariaLabel="九市分城市年度已分类企业"
        addOption={makeAnnualOption('add')}
        cumOption={makeAnnualOption('cum')}
        note={withScope('左/右图分别按注册年份堆叠九市：左为当年新增，右为自切片起始年（from）累计至该年；同一城市逐年可加，段高即该市当年/累计贡献。累计为注册队列累计，不代表历史存续企业存量。左右纵轴量级不同，不可按柱高直接比较；分母/合计为同期九市已分类企业。')}
      />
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
        表格为当前切片截面，按已分类企业数降序排列，可点击任意一行把整页切片切换到该城市。「库内样本」只作背景参考，不参与任何占比。
        链条三列为<strong>主营链位</strong>计数，三者之和等于该市已分类企业数；「涉及链位」的多标签计数见产业链一节。
      </p>
    </div>
  </>
}
