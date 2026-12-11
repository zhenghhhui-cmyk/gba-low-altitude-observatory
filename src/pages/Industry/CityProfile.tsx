import { useMemo } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { COLORS } from '../../utils/constants'
import type { CubeSlice, IndustryCube, Totals } from '../../types/industry'

const COUNT = new Intl.NumberFormat('zh-CN')
const pct = (value: number) => `${(value * 100).toFixed(1)}%`

type Props = {
  cube: IndustryCube
  slice: CubeSlice
  totals: Totals
  annual: Array<{ year: number; totals: Totals }>
  read: (totals: Totals | undefined, key: string) => number
}

export function CityProfile({ cube, slice, totals, annual, read }: Props) {
  const caliber = slice.caliber
  const scopeLabel = slice.city === 'all' ? '九市合计' : slice.city
  const labeled = read(totals, `${caliber}.labeled`)

  const middleRank = useMemo(() => cube.taxonomy.middles
    .map((middle) => ({
      ...middle,
      count: read(totals, `${caliber}.middle.${middle.code}`),
      major: cube.taxonomy.majors.find((item) => item.code === middle.majorCode),
    }))
    .filter((middle) => middle.count > 0)
    .sort((left, right) => right.count - left.count)
    .slice(0, 8), [cube.taxonomy.middles, cube.taxonomy.majors, totals, caliber, read])

  const middleOption: EChartsOption = useMemo(() => {
    const ordered = [...middleRank].reverse()
    return {
      grid: { left: 6, right: 44, top: 8, bottom: 14, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number; value: number }>
          const item = ordered[list[0]?.dataIndex ?? 0]
          const share = labeled ? item.count / labeled : 0
          return `<b>${item.name}</b><br/>${item.major?.name ?? ''}<br/>关联企业 ${COUNT.format(item.count)}<br/>占有标签企业 ${pct(share)}`
        },
      },
      xAxis: {
        type: 'value',
        splitNumber: 3,
        axisLabel: { color: '#607080', fontSize: 8, formatter: (value: number) => value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${value}` },
        splitLine: { lineStyle: { color: '#E8EDF2' } },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: ordered.map((item) => item.name),
        axisLabel: { color: '#607080', fontSize: 9, width: 132, overflow: 'truncate' },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      series: [{
        type: 'bar',
        barMaxWidth: 12,
        data: ordered.map((item) => ({
          value: item.count,
          itemStyle: { color: item.major?.color ?? '#1687E8', borderRadius: [0, 4, 4, 0] },
        })),
        label: { show: true, position: 'right', color: '#607080', fontSize: 8, formatter: (params: any) => COUNT.format(Number(params.value ?? 0)) },
      }],
    }
  }, [middleRank, labeled])

  const segmentOption: EChartsOption = useMemo(() => {
    const segments = cube.segments.map((segment) => ({ name: segment.name, count: read(totals, `strict.segment.${segment.key}`) }))
    return {
      grid: { left: 6, right: 36, top: 10, bottom: 14, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number; value: number }>
          const item = segments[list[0]?.dataIndex ?? 0]
          return `<b>${item.name}</b><br/>关联企业 ${COUNT.format(item.count)}<br/>占有标签企业 ${pct(labeled ? item.count / labeled : 0)}`
        },
      },
      xAxis: { type: 'value', splitNumber: 3, axisLabel: { color: '#607080', fontSize: 8, formatter: (value: number) => value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${value}` }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
      yAxis: { type: 'category', inverse: true, data: segments.map((item) => item.name), axisLabel: { color: '#607080', fontSize: 9 }, axisLine: { show: false }, axisTick: { show: false } },
      series: [{
        type: 'bar',
        barMaxWidth: 13,
        data: segments.map((item, index) => ({ value: item.count, itemStyle: { color: COLORS.chain[index] ?? '#1687E8', borderRadius: [0, 4, 4, 0] } })),
        label: { show: true, position: 'right', color: '#607080', fontSize: 8, formatter: (params: any) => COUNT.format(Number(params.value ?? 0)) },
      }],
    }
  }, [cube.segments, totals, labeled, read])

  const chainOption: EChartsOption = useMemo(() => {
    const chains = cube.chains
    return {
      color: ['#2F6FB0', '#7FB2D8'],
      grid: { left: 6, right: 34, top: 30, bottom: 14, containLabel: true },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => COUNT.format(Number(value)) },
      legend: { top: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
      xAxis: { type: 'value', splitNumber: 3, axisLabel: { color: '#607080', fontSize: 8, formatter: (value: number) => value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${value}` }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
      yAxis: { type: 'category', inverse: true, data: chains, axisLabel: { color: '#607080', fontSize: 9 }, axisLine: { show: false }, axisTick: { show: false } },
      series: [
        { name: '主营链位', type: 'bar', barMaxWidth: 8, data: chains.map((chain) => read(totals, `${caliber}.chainMain.${chain}`)), itemStyle: { borderRadius: [0, 3, 3, 0] } },
        { name: '涉及链位', type: 'bar', barMaxWidth: 8, data: chains.map((chain) => read(totals, `${caliber}.chainPresence.${chain}`)), itemStyle: { borderRadius: [0, 3, 3, 0] } },
      ],
    }
  }, [cube.chains, totals, caliber, read])

  const years = annual.map((row) => row.year)
  const annualOption: EChartsOption = useMemo(() => ({
    color: ['#C9D6E2', '#0B9F92', '#1F2A36'],
    grid: { left: 44, right: 46, top: 34, bottom: 26, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { top: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: years, axisLabel: { color: '#607080', fontSize: 9, interval: Math.max(0, Math.ceil(years.length / 12) - 1) }, axisLine: { lineStyle: { color: '#E8EDF2' } }, axisTick: { show: false } },
    yAxis: [
      { type: 'value', name: '企业数', nameTextStyle: { color: '#607080', fontSize: 9 }, axisLabel: { color: '#607080', fontSize: 9 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
      { type: 'value', name: '有标签率', max: 100, nameTextStyle: { color: '#607080', fontSize: 9 }, axisLabel: { color: '#607080', fontSize: 9, formatter: '{value}%' }, splitLine: { show: false } },
    ],
    series: [
      { name: '样本企业', type: 'bar', barMaxWidth: 12, data: annual.map((row) => read(row.totals, 'sample')), itemStyle: { borderRadius: [2, 2, 0, 0] } },
      { name: '有标签企业', type: 'bar', barMaxWidth: 12, data: annual.map((row) => read(row.totals, `${caliber}.labeled`)), itemStyle: { borderRadius: [2, 2, 0, 0] } },
      {
        name: '有标签率', type: 'line', yAxisIndex: 1, smooth: 0.25, symbol: 'circle', symbolSize: 4,
        data: annual.map((row) => {
          const sample = read(row.totals, 'sample')
          return sample ? Math.round((read(row.totals, `${caliber}.labeled`) / sample) * 1000) / 10 : 0
        }),
      },
    ],
  }), [annual, years, caliber, read])

  return <>
    <div className="profileHeading">
      <h3>{scopeLabel} · 内部结构</h3>
      <p>当前切片：{slice.from}—{slice.to} · {cube.calibers[caliber].label} · 有标签企业 {COUNT.format(labeled)} 家</p>
    </div>
    <div className="cityProfileGrid">
      <ChartCard title="中类 Top 8" eyebrow="TOP MIDDLE CATEGORIES" note="按关联企业数排序；颜色对应所属大类，同一企业可命中多个中类。">
        <Chart option={middleOption} ariaLabel={`${scopeLabel}中类排名`} />
      </ChartCard>
      <ChartCard title="主营业务环节" eyebrow="BUSINESS SEGMENT" note={caliber === 'strict' ? '按主营环节五分类统计，五段之和等于有标签企业数。' : '业务环节为严格口径的分组字段，宽松口径不改变主营环节，因此仍按严格口径展示。'}>
        <Chart option={segmentOption} ariaLabel={`${scopeLabel}主营业务环节构成`} />
      </ChartCard>
      <ChartCard title="产业链位置" eyebrow="CHAIN POSITION" note="主营链位三段之和 = 有标签企业数；涉及链位为多标签计数，会超过有标签企业数。">
        <Chart option={chainOption} ariaLabel={`${scopeLabel}产业链位置对比`} />
      </ChartCard>
    </div>
    <ChartCard className="annualCard" title={`${scopeLabel} · 逐年企业与有标签率`} eyebrow="ANNUAL PROFILE" note="柱为当年注册的样本与有标签企业，折线为有标签率。早期年份样本少，比率波动大，应结合样本量阅读。">
      <Chart option={annualOption} ariaLabel={`${scopeLabel}逐年样本与有标签率`} />
    </ChartCard>
  </>
}
