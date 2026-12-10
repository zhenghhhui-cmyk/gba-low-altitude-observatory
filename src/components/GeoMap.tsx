import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { MapChart } from 'echarts/charts'
import { GeoComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { BOUNDARY_MAP_NAME } from '../services/maps'

echarts.use([MapChart, GeoComponent, TooltipComponent, VisualMapComponent, CanvasRenderer])

export type MapDatum = { name: string; value: number | null; primary: string; secondary: string }

type Props = {
  items: MapDatum[]
  min?: number
  max: number
  legendLow: string
  legendHigh: string
  onSelect: (name: string) => void
  ariaLabel: string
}

const RAMP = ['#E9F1FA', '#C3DAEF', '#8DB8DF', '#4E8FCB', '#1E5B95']

export function GeoMap({ items, min = 0, max, legendLow, legendHigh, onSelect, ariaLabel }: Props) {
  const element = useRef<HTMLDivElement>(null)
  const optionRef = useRef<echarts.EChartsCoreOption>({})
  const selectRef = useRef(onSelect)
  selectRef.current = onSelect

  const lookup = new Map(items.map((item) => [item.name, item]))

  optionRef.current = {
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(16, 38, 58, .94)',
      borderWidth: 0,
      padding: [9, 12],
      textStyle: { color: '#E6EFF5', fontSize: 11 },
      formatter: (params: any) => {
        const item = params?.name ? lookup.get(params.name) : undefined
        if (!item) return params?.name ?? ''
        return `<b style="font-size:12px">${item.name}</b><br/><span style="color:#9FC3D8">${item.primary}</span><br/><span style="color:#7C99AD;font-size:10px">${item.secondary}</span>`
      },
    },
    visualMap: {
      type: 'continuous',
      min,
      max: Math.max(max, min + 1),
      inRange: { color: RAMP },
      text: [legendHigh, legendLow],
      textStyle: { color: '#8095A5', fontSize: 9 },
      itemWidth: 9,
      itemHeight: 62,
      left: 2,
      bottom: 8,
      calculable: false,
      precision: 0,
    },
    series: [{
      type: 'map',
      map: BOUNDARY_MAP_NAME,
      roam: true,
      scaleLimit: { min: 0.9, max: 8 },
      left: 44,
      right: 10,
      top: 6,
      bottom: 6,
      selectedMode: false,
      label: {
        show: true,
        color: '#2B4B66',
        fontSize: 10,
        textBorderColor: '#FFFFFF',
        textBorderWidth: 2.4,
        formatter: (params: any) => String(params?.name ?? '').replace(/市$/, ''),
      },
      itemStyle: { areaColor: '#F1F5F9', borderColor: '#FFFFFF', borderWidth: 1 },
      emphasis: {
        label: { show: true, color: '#12293D', fontSize: 11, fontWeight: 600, textBorderWidth: 2.6 },
        itemStyle: { areaColor: '#E9A93D', borderColor: '#FFFFFF', borderWidth: 1.4 },
      },
      data: items.map((item) => ({ name: item.name, value: item.value })),
    }],
  } as echarts.EChartsCoreOption

  useEffect(() => {
    if (!element.current) return
    const chart = echarts.init(element.current, undefined, { renderer: 'canvas' })
    chart.setOption(optionRef.current, { notMerge: true })
    chart.on('click', (event) => {
      const name = (event as { name?: string }).name
      if (name) selectRef.current(name)
    })
    const resize = new ResizeObserver(() => chart.resize())
    resize.observe(element.current)
    return () => { resize.disconnect(); chart.dispose() }
  }, [])

  useEffect(() => {
    const chart = element.current ? echarts.getInstanceByDom(element.current) : undefined
    chart?.setOption(optionRef.current)
  })

  return <div ref={element} className="mapCanvas" role="img" aria-label={ariaLabel} />
}
