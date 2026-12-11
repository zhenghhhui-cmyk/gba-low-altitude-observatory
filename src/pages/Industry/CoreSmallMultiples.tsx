import { useMemo } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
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

const CORE_DARK = '#3B4A5A'
const CORE_LIGHT = '#B9C6D2'

/**
 * Nine small panels, one per city, showing that city's largest middle
 * categories. A bar is dark when the middle category contains at least one of
 * the 36 national core minor categories, light otherwise. Clicking a panel
 * switches the whole page slice to that city.
 */
export function CoreSmallMultiples({ cube, slice, rows, read, onSelectCity }: Props) {
  const caliber = slice.caliber

  const panels = useMemo(() => {
    const coreMiddles = new Set(
      cube.taxonomy.minors.filter((minor) => minor.isCore).map((minor) => minor.middleCode),
    )
    return cube.cities.map((city) => {
      const totals = rows.find((row) => row.city === city)?.totals
      const labeled = read(totals, `${caliber}.labeled`)
      const core = read(totals, `${caliber}.core`)
      const items = cube.taxonomy.middles
        .map((middle) => ({
          code: middle.code,
          name: middle.name,
          count: read(totals, `${caliber}.middle.${middle.code}`),
          core: coreMiddles.has(middle.code),
        }))
        .filter((item) => item.count > 0)
        .sort((left, right) => right.count - left.count)
        .slice(0, 6)
      return { city, labeled, core, items, sample: read(totals, 'sample') }
    })
  }, [cube, rows, caliber, read])

  return <>
    <div className="smallMultiplesGrid">
      {panels.map((panel) => {
        const ordered = [...panel.items].reverse()
        const option: EChartsOption = {
          grid: { left: 2, right: 30, top: 2, bottom: 2, containLabel: true },
          tooltip: {
            trigger: 'axis',
            axisPointer: { type: 'shadow' },
            formatter: (params: unknown) => {
              const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex: number; value: number }>
              const item = ordered[list[0]?.dataIndex ?? 0]
              return `<b>${item.name}</b><br/>关联企业 ${COUNT.format(item.count)}<br/>${item.core ? '含国家核心小类' : '非核心小类'}`
            },
          },
          xAxis: { type: 'value', show: false },
          yAxis: {
            type: 'category',
            data: ordered.map((item) => item.name),
            axisLabel: { color: '#607080', fontSize: 7, width: 74, overflow: 'truncate' },
            axisLine: { show: false },
            axisTick: { show: false },
          },
          series: [{
            type: 'bar',
            barMaxWidth: 7,
            data: ordered.map((item) => ({
              value: item.count,
              itemStyle: { color: item.core ? CORE_DARK : CORE_LIGHT, borderRadius: [0, 2, 2, 0] },
            })),
            label: { show: true, position: 'right', color: '#7C8A98', fontSize: 7, formatter: (params: any) => COUNT.format(Number(params.value ?? 0)) },
          }],
        }
        const active = slice.city === panel.city
        return (
          <article
            key={panel.city}
            className={active ? 'smallMultiplePanel active' : 'smallMultiplePanel'}
            onClick={() => onSelectCity(active ? 'all' : panel.city)}
            title={active ? '再次点击返回九市合计' : `切换到${panel.city}`}
          >
            <header>
              <strong>{panel.city.replace('市', '')}</strong>
              <span>{COUNT.format(panel.labeled)} 有标签</span>
              <b>{pct(panel.labeled ? panel.core / panel.labeled : 0)}</b>
            </header>
            <div className="smallMultipleTrack"><i style={{ width: `${Math.min(100, panel.labeled ? (panel.core / panel.labeled) * 100 : 0)}%` }} /></div>
            {panel.items.length > 0
              ? <Chart option={option} ariaLabel={`${panel.city}中类结构小图`} className="smallMultipleChart" />
              : <div className="smallMultipleEmpty">该切片内无有标签企业</div>}
          </article>
        )
      })}
    </div>
    <p className="inlineDataNote smallMultipleNote">
      每格是一个城市在本切片内关联企业数前 6 的中类；<i className="coreDarkSwatch" /> 深色表示该中类包含国家核心小类，
      <i className="coreLightSwatch" /> 浅色表示不含。右上角百分比为核心产业企业占有标签企业比例。点击任意一格把整页切换到该城市。
    </p>
  </>
}
