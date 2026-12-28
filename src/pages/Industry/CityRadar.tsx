import { useEffect, useMemo, useState } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { SCORE_DIMENSIONS, SCORE_WEIGHTS } from '../../services/industryCube'
import { COLORS } from '../../utils/constants'
import type { CityScore, CubeSlice, IndustryCube, RadarView } from '../../types/industry'

const COUNT = new Intl.NumberFormat('zh-CN')

type Props = {
  cube: IndustryCube
  slice: CubeSlice
  scores: CityScore[]
  selectedCity: string
  view: RadarView
  onChangeView: (view: RadarView) => void
  onSelectCity: (city: string) => void
}

const RADAR_VIEWS: Array<{ key: RadarView; label: string }> = [
  { key: 'overlay', label: '九市叠加' },
  { key: 'single', label: '单市对比' },
]

export function CityRadar({ cube, slice, scores, selectedCity, view, onChangeView, onSelectCity }: Props) {
  const scopeText = `${slice.city === 'all' ? '九市合计' : slice.city} · ${slice.from}—${slice.to} · ${cube.calibers[slice.caliber].label}`
  // Cities checked into the overlay. All nine by default; at least one is kept.
  const [overlayCities, setOverlayCities] = useState<string[]>(() => [...cube.cities])
  useEffect(() => {
    setOverlayCities((current) => {
      const kept = cube.cities.filter((city) => current.includes(city))
      return kept.length ? kept : [...cube.cities]
    })
  }, [cube])

  const average = useMemo(() => Object.fromEntries(
    SCORE_DIMENSIONS.map((dimension) => [
      dimension.key,
      Math.round((scores.reduce((sum, row) => sum + row.scores[dimension.key], 0) / Math.max(1, scores.length)) * 10) / 10,
    ]),
  ), [scores])

  const selected = scores.find((row) => row.city === selectedCity) ?? null
  const ranked = [...scores].sort((left, right) => right.composite - left.composite)
  const overlayRows = useMemo(
    () => scores.filter((row) => overlayCities.includes(row.city)),
    [scores, overlayCities],
  )
  const allOverlay = overlayCities.length === cube.cities.length
  // Per-dimension leader / trailer among the overlaid cities (at least two).
  const leaders = useMemo(() => {
    if (overlayRows.length < 2) return null
    return Object.fromEntries(SCORE_DIMENSIONS.map((dimension) => {
      const sorted = [...overlayRows].sort((left, right) => right.scores[dimension.key] - left.scores[dimension.key])
      const top = sorted[0]
      const bottom = sorted[sorted.length - 1]
      return [dimension.key, { top, bottom }]
    })) as Record<string, { top: CityScore; bottom: CityScore }>
  }, [overlayRows])

  const toggleOverlayCity = (city: string) => {
    setOverlayCities((current) => {
      if (current.includes(city)) {
        if (current.length <= 1) return current
        return cube.cities.filter((entry) => current.includes(entry) && entry !== city)
      }
      return cube.cities.filter((entry) => current.includes(entry) || entry === city)
    })
  }
  const selectAllOverlay = () => setOverlayCities([...cube.cities])

  const mainOption: EChartsOption = useMemo(() => {
    const values = selected ? SCORE_DIMENSIONS.map((dimension) => selected.scores[dimension.key]) : SCORE_DIMENSIONS.map((dimension) => average[dimension.key])
    return {
      color: [selected ? COLORS.cities[cube.cities.indexOf(selected.city)] ?? '#0B9F92' : '#0B9F92', '#9AA7B4'],
      tooltip: { trigger: 'item' },
      legend: { bottom: 0, textStyle: { color: '#607080', fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
      radar: {
        center: ['50%', '48%'],
        radius: '64%',
        indicator: SCORE_DIMENSIONS.map((dimension) => ({ name: dimension.label, max: 100 })),
        axisName: { color: '#42525F', fontSize: 10 },
        splitArea: { areaStyle: { color: ['rgba(240,245,249,.55)', 'rgba(255,255,255,.5)'] } },
        splitLine: { lineStyle: { color: '#DFE7EE' } },
        axisLine: { lineStyle: { color: '#DFE7EE' } },
      },
      series: [{
        type: 'radar',
        symbolSize: 4,
        data: selected
          ? [
            { value: values, name: selected.city, areaStyle: { opacity: 0.18 }, lineStyle: { width: 2.4 } },
            { value: SCORE_DIMENSIONS.map((dimension) => average[dimension.key]), name: '九市均值', areaStyle: { opacity: 0.06 }, lineStyle: { width: 1.4, type: 'dashed' } },
          ]
          : [{ value: values, name: '九市均值', areaStyle: { opacity: 0.14 }, lineStyle: { width: 2.2 } }],
      }],
    }
  }, [selected, average, cube.cities])

  /**
   * Multi-city overlay: one closed five-dimension profile per checked city, one
   * radar series per city. Cities are picked with the chips above the chart
   * (all nine by default, at least one kept); the slice-selected city gets a
   * light fill and a thicker line. The in-chart legend is hidden so the chip
   * row is the single source of truth for which cities are overlaid.
   */
  const overlayOption: EChartsOption = useMemo(() => {
    const selectedColorOf = (city: string) => COLORS.cities[cube.cities.indexOf(city)] ?? '#0B9F92'
    return {
      tooltip: {
        trigger: 'item',
        formatter: (params: unknown) => {
          const item = params as { seriesName?: string; name?: string; value?: number[] }
          const city = item.seriesName ?? item.name ?? ''
          const row = scores.find((entry) => entry.city === city)
          const values = Array.isArray(item.value) ? item.value : []
          const lines = SCORE_DIMENSIONS.map((dimension, index) => `${dimension.label}：${values[index] ?? '—'} 分`)
          return `<b>${city}</b>${row ? ` · 综合 ${row.composite.toFixed(1)}（第 ${row.rank} 名）` : ''}<br/>${lines.join('<br/>')}`
            + '<br/><span style="color:#607080">得分 0–100（同一城市×年份区间×口径内九市最高=100）</span>'
        },
      },
      radar: {
        center: ['50%', '50%'],
        radius: '62%',
        indicator: SCORE_DIMENSIONS.map((dimension) => ({ name: dimension.label, max: 100 })),
        axisName: { color: '#42525F', fontSize: 10 },
        splitArea: { areaStyle: { color: ['rgba(240,245,249,.55)', 'rgba(255,255,255,.5)'] } },
        splitLine: { lineStyle: { color: '#DFE7EE' } },
        axisLine: { lineStyle: { color: '#DFE7EE' } },
      },
      series: overlayRows.map((row) => {
        const active = selectedCity === row.city
        const color = selectedColorOf(row.city)
        return {
          type: 'radar' as const,
          name: row.city,
          symbol: 'circle',
          symbolSize: active ? 4 : 3,
          lineStyle: { width: active ? 3 : 1.8, color },
          itemStyle: { color },
          areaStyle: active ? { opacity: 0.14, color } : undefined,
          emphasis: { lineStyle: { width: 3.5, color }, areaStyle: { opacity: 0.14, color } },
          data: [{ value: SCORE_DIMENSIONS.map((dimension) => row.scores[dimension.key]), name: row.city }],
        }
      }),
    }
  }, [cube.cities, scores, selectedCity, overlayRows])

  const miniOption = (row: CityScore): EChartsOption => ({
    radar: {
      center: ['50%', '52%'],
      radius: '66%',
      indicator: SCORE_DIMENSIONS.map((dimension) => ({ name: dimension.short, max: 100 })),
      axisName: { show: false },
      splitNumber: 3,
      splitArea: { show: false },
      splitLine: { lineStyle: { color: '#E4EBF1' } },
      axisLine: { lineStyle: { color: '#E4EBF1' } },
    },
    series: [{
      type: 'radar',
      symbol: 'none',
      lineStyle: { width: 1.6, color: COLORS.cities[cube.cities.indexOf(row.city)] ?? '#0B9F92' },
      areaStyle: { opacity: 0.16, color: COLORS.cities[cube.cities.indexOf(row.city)] ?? '#0B9F92' },
      data: [{ value: SCORE_DIMENSIONS.map((dimension) => row.scores[dimension.key]) }],
    }],
  })

  const overlayTitle = allOverlay ? '九市五维叠加' : `${overlayRows.length} 市五维叠加`

  return <>
    <div className="radarControls">
      <div className="radarViewBar" role="tablist" aria-label="五维评价视图">
        {RADAR_VIEWS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={view === item.key}
            className={view === item.key ? 'radarViewButton active' : 'radarViewButton'}
            onClick={() => onChangeView(item.key)}
          >{item.label}</button>
        ))}
      </div>
      {view === 'overlay' && (
        <div className="radarCityPicker" role="group" aria-label="选择要叠加的城市">
          <span className="radarPickerLabel">叠加城市</span>
          {cube.cities.map((city) => {
            const on = overlayCities.includes(city)
            return (
              <button
                key={city}
                type="button"
                aria-pressed={on}
                className={on ? 'radarCityChip on' : 'radarCityChip'}
                onClick={() => toggleOverlayCity(city)}
                title={on
                  ? (overlayCities.length <= 1 ? '至少保留一个城市' : `取消叠加${city}`)
                  : `叠加${city}`}
              >
                <i style={{ background: COLORS.cities[cube.cities.indexOf(city)] ?? '#0B9F92' }} />
                {city.replace('市', '')}
              </button>
            )
          })}
          <button
            type="button"
            className="radarPickerAll"
            onClick={selectAllOverlay}
            disabled={allOverlay}
          >全选九市</button>
        </div>
      )}
    </div>

    <div className="radarLayout">
      <ChartCard
        title={view === 'overlay' ? overlayTitle : selected ? `${selected.city} 五维结构` : '九市均值五维结构'}
        eyebrow={view === 'overlay' ? (allOverlay ? 'NINE-CITY OVERLAY' : 'CITY OVERLAY') : 'FIVE-DIMENSION PROFILE'}
        note={view === 'overlay'
          ? `${scopeText}｜截面（当前切片）· 多市叠加：每个叠加城市一条闭合曲线（九市配色），上方城市标签可增减叠加城市（至少保留 1 个）；五个维度都以当前切片内九市最高值折算为 100（规模维度按对数），综合分为五维等权；只描述切片内的相对结构，不是绝对体量或产业实力。`
          : `${scopeText}｜截面（当前切片）· 五个维度都以当前切片内九市最高值折算为 100（规模维度按对数），虚线为九市均值。得分描述的是相对结构，不是经济体量或产业实力的绝对评价。`}
        action={view === 'overlay'
          ? (
            <span className="radarCardActions">
              <span className="sectionBadge">叠加 {overlayRows.length}/9 市</span>
              {selected && <span className="sectionBadge">已高亮 {selected.city}</span>}
            </span>
          )
          : undefined}
      >
        <Chart
          option={view === 'overlay' ? overlayOption : mainOption}
          ariaLabel={view === 'overlay' ? `多市叠加五维雷达图（当前叠加 ${overlayRows.length} 市）` : '城市五维雷达图'}
          className={view === 'overlay' ? 'radarMain radarOverlay' : 'radarMain'}
        />
      </ChartCard>

      <div className="radarSide">
        <div className="radarDimensionList">
          {SCORE_DIMENSIONS.map((dimension) => (
            <div key={dimension.key}>
              <span>
                <b>{dimension.label}</b>
                <small>{dimension.hint}</small>
                {view === 'overlay' && leaders && (
                  <small className="radarLeader">
                    最高 {leaders[dimension.key].top.city.replace('市', '')} {leaders[dimension.key].top.scores[dimension.key].toFixed(1)}
                    {' · '}最低 {leaders[dimension.key].bottom.city.replace('市', '')} {leaders[dimension.key].bottom.scores[dimension.key].toFixed(1)}
                  </small>
                )}
              </span>
              <em>{SCORE_WEIGHTS[dimension.key] ? `${Math.round(SCORE_WEIGHTS[dimension.key] * 100)}%` : '—'}</em>
            </div>
          ))}
        </div>
        <p className="radarFormula">
          综合得分 = 五维得分等权平均（各 20%）。等级划分：≥85 领先、70—85 较强、55—70 中等、&lt;55 起步。九市叠加与单市对比使用同一套得分，切换视图或增减叠加城市都不重算；叠加视图的「最高 / 最低」只统计当前已叠加的城市。
        </p>
      </div>
    </div>

    <div className="radarGrid">
      {scores.map((row) => {
        const active = selectedCity === row.city
        const dimmed = view === 'overlay' && !overlayCities.includes(row.city)
        const className = ['radarCard', active ? 'active' : '', dimmed ? 'dimmed' : ''].filter(Boolean).join(' ')
        return (
          <article
            key={row.city}
            className={className}
            onClick={() => onSelectCity(selectedCity === row.city ? 'all' : row.city)}
            title={`切换到${row.city}`}
          >
            <header><strong>{row.city.replace('市', '')}</strong><span>第 {row.rank} 名 · {row.composite.toFixed(1)}</span></header>
            <Chart option={miniOption(row)} ariaLabel={`${row.city}五维雷达`} className="radarMini" />
            <footer><span>{row.grade}</span><em>{COUNT.format(row.labeled)} 已分类</em></footer>
          </article>
        )
      })}
    </div>

    <div className="cityScoreTable">
      <table className="dataTable">
        <thead>
          <tr>
            <th>排名</th><th>城市</th>
            {SCORE_DIMENSIONS.map((dimension) => <th key={dimension.key}>{dimension.label}</th>)}
            <th>综合得分</th><th>等级</th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((row) => {
            const classNames = [
              selectedCity === row.city ? 'activeCityRow' : '',
              view === 'overlay' && !overlayCities.includes(row.city) ? 'radarDimRow' : '',
            ].filter(Boolean).join(' ') || undefined
            return (
              <tr
                key={row.city}
                className={classNames}
                onClick={() => onSelectCity(selectedCity === row.city ? 'all' : row.city)}
                title="点击切换为该城市切片"
              >
                <td><span className={row.rank <= 3 ? 'rankBadge top' : 'rankBadge'}>{row.rank}</span></td>
                <td><strong>{row.city}</strong></td>
                {SCORE_DIMENSIONS.map((dimension) => <td key={dimension.key}>{row.scores[dimension.key].toFixed(0)}</td>)}
                <td><b>{row.composite.toFixed(1)}</b></td>
                <td>{row.grade}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="inlineDataNote">
        五维得分每项都以九市最优为 100，因此同一分数在不同切片下含义会变化；综合分只用于同一页面内的横向比较。
        规模维度取样本数的对数后折算，避免深圳、广州的体量把其余七个城市压到接近 0。等级阈值是描述性分段，不是统计检验结果。
      </p>
    </div>
  </>
}
