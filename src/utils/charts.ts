import type { EChartsOption } from 'echarts'

export const baseText = '#607080'
export const gridLine = '#E8EDF2'

export function annualLineOption(years: number[], values: number[], dark = false): EChartsOption {
  const text = dark ? '#C7D8E8' : baseText
  return {
    color: ['#38A8FF', '#14C9B6'],
    grid: { left: 48, right: 20, top: 28, bottom: 30, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (value) => Number(value).toLocaleString('zh-CN') },
    xAxis: { type: 'category', data: years, boundaryGap: false, axisLabel: { color: text }, axisLine: { lineStyle: { color: dark ? '#294356' : gridLine } }, axisTick: { show: false } },
    yAxis: { type: 'value', min: 0, axisLabel: { color: text, formatter: (value: number) => value.toLocaleString('zh-CN') }, splitLine: { lineStyle: { color: dark ? 'rgba(125,172,201,.13)' : gridLine } } },
    series: [{ type: 'line', data: values, smooth: 0.28, symbol: 'circle', symbolSize: 6, lineStyle: { width: 3 }, areaStyle: { opacity: dark ? 0.16 : 0.1 }, emphasis: { focus: 'series' } }],
  }
}

export function horizontalBarOption(labels: string[], values: number[], colors?: string[], dark = false): EChartsOption {
  const text = dark ? '#D6E4EE' : baseText
  return {
    grid: { left: 72, right: 26, top: 14, bottom: 14, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => Number(value).toLocaleString('zh-CN') },
    xAxis: { type: 'value', axisLabel: { color: text }, splitLine: { lineStyle: { color: dark ? 'rgba(125,172,201,.13)' : gridLine } } },
    yAxis: { type: 'category', inverse: true, data: labels, axisLabel: { color: text }, axisLine: { show: false }, axisTick: { show: false } },
    series: [{ type: 'bar', data: values.map((value, index) => ({ value, itemStyle: { color: colors?.[index] ?? '#1687E8', borderRadius: [0, 5, 5, 0] } })), barMaxWidth: 18, label: { show: true, position: 'right', color: text, formatter: (params) => Number(params.value).toLocaleString('zh-CN') } }],
  }
}

export function stackedBarsOption(categories: string[], series: Array<{ name: string; data: number[]; color: string }>, dark = false): EChartsOption {
  const text = dark ? '#D6E4EE' : baseText
  return {
    color: series.map((item) => item.color),
    grid: { left: 44, right: 18, top: 38, bottom: 50, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => Number(value).toLocaleString('zh-CN') },
    legend: { top: 0, textStyle: { color: text }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: categories, axisLabel: { color: text, interval: Math.max(0, Math.ceil(categories.length / 13) - 1) }, axisLine: { lineStyle: { color: dark ? '#294356' : gridLine } } },
    yAxis: { type: 'value', axisLabel: { color: text }, splitLine: { lineStyle: { color: dark ? 'rgba(125,172,201,.13)' : gridLine } } },
    series: series.map((item) => ({ name: item.name, type: 'bar', stack: 'total', data: item.data, emphasis: { focus: 'series' } })),
  }
}
