import { useMemo } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { SCORE_DIMENSIONS, SCORE_WEIGHTS } from '../../services/industryCube'
import { COLORS } from '../../utils/constants'
import type { CityScore, IndustryCube } from '../../types/industry'

const COUNT = new Intl.NumberFormat('zh-CN')

type Props = {
  cube: IndustryCube
  scores: CityScore[]
  selectedCity: string
  onSelectCity: (city: string) => void
}

export function CityRadar({ cube, scores, selectedCity, onSelectCity }: Props) {
  const average = useMemo(() => Object.fromEntries(
    SCORE_DIMENSIONS.map((dimension) => [
      dimension.key,
      Math.round((scores.reduce((sum, row) => sum + row.scores[dimension.key], 0) / Math.max(1, scores.length)) * 10) / 10,
    ]),
  ), [scores])

  const selected = scores.find((row) => row.city === selectedCity) ?? null
  const ranked = [...scores].sort((left, right) => right.composite - left.composite)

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

  return <>
    <div className="radarLayout">
      <ChartCard
        title={selected ? `${selected.city} 五维结构` : '九市均值五维结构'}
        eyebrow="FIVE-DIMENSION PROFILE"
        note="五个维度都以九市最高值折算为 100（规模维度按对数），虚线为九市均值。得分描述的是结构特征，不是经济体量或产业实力的绝对评价。"
      >
        <Chart option={mainOption} ariaLabel="城市五维雷达图" className="radarMain" />
      </ChartCard>

      <div className="radarSide">
        <div className="radarDimensionList">
          {SCORE_DIMENSIONS.map((dimension) => (
            <div key={dimension.key}>
              <span><b>{dimension.label}</b><small>{dimension.hint}</small></span>
              <em>{SCORE_WEIGHTS[dimension.key] ? `${Math.round(SCORE_WEIGHTS[dimension.key] * 100)}%` : '—'}</em>
            </div>
          ))}
        </div>
        <p className="radarFormula">
          综合得分 = 五维得分等权平均（各 20%）。等级划分：≥85 领先、70—85 较强、55—70 中等、&lt;55 起步。
        </p>
      </div>
    </div>

    <div className="radarGrid">
      {scores.map((row) => (
        <article
          key={row.city}
          className={selectedCity === row.city ? 'radarCard active' : 'radarCard'}
          onClick={() => onSelectCity(selectedCity === row.city ? 'all' : row.city)}
          title={`切换到${row.city}`}
        >
          <header><strong>{row.city.replace('市', '')}</strong><span>第 {row.rank} 名 · {row.composite.toFixed(1)}</span></header>
          <Chart option={miniOption(row)} ariaLabel={`${row.city}五维雷达`} className="radarMini" />
          <footer><span>{row.grade}</span><em>{COUNT.format(row.labeled)} 有标签</em></footer>
        </article>
      ))}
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
          {ranked.map((row) => (
            <tr
              key={row.city}
              className={selectedCity === row.city ? 'activeCityRow' : undefined}
              onClick={() => onSelectCity(selectedCity === row.city ? 'all' : row.city)}
              title="点击切换为该城市切片"
            >
              <td><span className={row.rank <= 3 ? 'rankBadge top' : 'rankBadge'}>{row.rank}</span></td>
              <td><strong>{row.city}</strong></td>
              {SCORE_DIMENSIONS.map((dimension) => <td key={dimension.key}>{row.scores[dimension.key].toFixed(0)}</td>)}
              <td><b>{row.composite.toFixed(1)}</b></td>
              <td>{row.grade}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="inlineDataNote">
        五维得分每项都以九市最优为 100，因此同一分数在不同切片下含义会变化；综合分只用于同一页面内的横向比较。
        规模维度取样本数的对数后折算，避免深圳、广州的体量把其余七个城市压到接近 0。等级阈值是描述性分段，不是统计检验结果。
      </p>
    </div>
  </>
}
