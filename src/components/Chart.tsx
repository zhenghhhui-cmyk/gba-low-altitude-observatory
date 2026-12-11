import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, GraphChart, HeatmapChart, LineChart, RadarChart, TreemapChart } from 'echarts/charts'
import { AriaComponent, AxisPointerComponent, GridComponent, LegendComponent, MarkAreaComponent, RadarComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { EChartsOption } from 'echarts'

echarts.use([BarChart, GraphChart, HeatmapChart, LineChart, RadarChart, TreemapChart, AriaComponent, AxisPointerComponent, GridComponent, LegendComponent, MarkAreaComponent, RadarComponent, TooltipComponent, VisualMapComponent, CanvasRenderer])

type Props = { option: EChartsOption; className?: string; ariaLabel: string; onClick?: (dataIndex: number) => void }

export function Chart({ option, className = '', ariaLabel, onClick }: Props) {
  const element = useRef<HTMLDivElement>(null)
  const optionRef = useRef(option)
  const onClickRef = useRef(onClick)
  optionRef.current = option
  onClickRef.current = onClick

  useEffect(() => {
    if (!element.current) return
    const chart = echarts.init(element.current, undefined, { renderer: 'canvas' })
    chart.setOption(optionRef.current, { notMerge: true })
    chart.on('click', (event) => {
      if (typeof event.dataIndex === 'number') onClickRef.current?.(event.dataIndex)
    })
    const resize = new ResizeObserver(() => chart.resize())
    resize.observe(element.current)
    return () => {
      resize.disconnect()
      chart.dispose()
    }
  }, [])

  useEffect(() => {
    const chart = element.current ? echarts.getInstanceByDom(element.current) : undefined
    chart?.setOption(option, { notMerge: true })
  }, [option])

  return <div ref={element} className={`chartCanvas ${className}`} role="img" aria-label={ariaLabel} />
}
