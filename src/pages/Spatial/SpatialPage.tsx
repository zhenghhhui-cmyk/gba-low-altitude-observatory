import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { GeoMap, type MapDatum } from '../../components/GeoMap'
import { Notice } from '../../components/Notice'
import { PageTitle } from '../../components/PageTitle'
import { useFilteredStats } from '../../hooks/useFilteredStats'
import { useBoundary } from '../../services/maps'
import { annualLineOption, horizontalBarOption } from '../../utils/charts'
import { COLORS } from '../../utils/constants'
import {
  annualCentroids,
  centroidOffsets,
  centroidShiftKm,
  concentration,
  densityPer100,
  distanceToCentre,
  weightedCentroid,
} from '../../utils/spatial'

type MetricKey = 'count' | 'density' | 'active'

const METRICS: Record<MetricKey, { label: string; note: string; low: string; high: string }> = {
  count: { label: '企业记录', note: '当前筛选下的登记记录数，按登记城市归属', low: '少', high: '多' },
  density: { label: '企业密度', note: '每百平方公里记录数，用于抵消行政区面积差异', low: '稀疏', high: '密集' },
  active: { label: '存续在业占比', note: '当前状态为存续/在业/开业/正常的记录占比', low: '0%', high: '100%' },
}

export function SpatialPage() {
  const { data, loading, cityEntries, summary, filters, params, rows } = useFilteredStats()
  const boundary = useBoundary()
  const [metric, setMetric] = useState<MetricKey>('count')
  const navigate = useNavigate()
  const location = useLocation()

  const geometry = boundary.geometry

  const loads = useMemo(
    () => (data ? data.cities.cityOrder.map((city) => ({ city, count: summary.cities.get(city) ?? 0 })) : []),
    [data, summary],
  )
  const activeByCity = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of rows) if (['存续', '在业', '开业', '正常'].includes(row.status)) map.set(row.city, (map.get(row.city) ?? 0) + row.count)
    return map
  }, [rows])
  const centroids = useMemo(() => annualCentroids(rows, geometry), [rows, geometry])
  const offsets = useMemo(() => centroidOffsets(centroids), [centroids])

  if (loading || !data) return <div className="analysisPage"><div className="pageLoading">观测数据载入中…</div></div>

  const visibleCities = cityEntries.filter((item) => item.count > 0)
  const option = horizontalBarOption(
    visibleCities.map((item) => item.city.replace(/市$/, '')),
    visibleCities.map((item) => item.count),
    visibleCities.map((_, index) => COLORS.cities[index % COLORS.cities.length]),
  )
  const resultShare = summary.total ? visibleCities.map((item) => ({ ...item, share: item.count / summary.total })) : []
  const query = params.toString()

  const areaOf = (city: string) => geometry?.cities[city]?.areaKm2 ?? 0
  const densityOf = (city: string) => densityPer100(summary.cities.get(city) ?? 0, areaOf(city))
  const activeRateOf = (city: string) => {
    const total = summary.cities.get(city) ?? 0
    return total > 0 ? ((activeByCity.get(city) ?? 0) / total) * 100 : 0
  }

  const centre = weightedCentroid(loads, geometry)
  const spread = concentration(loads)
  const shiftKm = centroidShiftKm(centroids)
  const densityRanked = [...loads].map((item) => ({ ...item, density: densityOf(item.city) })).sort((left, right) => right.density - left.density)
  const densityLeader = densityRanked[0]
  const regionArea = geometry?.totalAreaKm2 ?? loads.reduce((sum, item) => sum + areaOf(item.city), 0)
  const regionDensity = densityPer100(summary.total, regionArea)
  const distances = distanceToCentre(loads, geometry)

  const mapItems: MapDatum[] = loads.map((item) => {
    const area = areaOf(item.city)
    const share = summary.total ? (item.count / summary.total) * 100 : 0
    if (metric === 'density') {
      return {
        name: item.city,
        value: densityOf(item.city),
        primary: `${densityOf(item.city).toFixed(1)} 家 / 百 km²`,
        secondary: `${item.count.toLocaleString('zh-CN')} 条记录 · 面积 ${area.toLocaleString('zh-CN')} km²`,
      }
    }
    if (metric === 'active') {
      const active = activeByCity.get(item.city) ?? 0
      return {
        name: item.city,
        value: item.count > 0 ? activeRateOf(item.city) : null,
        primary: `存续在业占比 ${activeRateOf(item.city).toFixed(1)}%`,
        secondary: `${active.toLocaleString('zh-CN')} / ${item.count.toLocaleString('zh-CN')} 条记录（状态快照）`,
      }
    }
    return {
      name: item.city,
      value: item.count,
      primary: `${item.count.toLocaleString('zh-CN')} 条记录`,
      secondary: `占区域 ${share.toFixed(1)}% · 面积 ${area.toLocaleString('zh-CN')} km²`,
    }
  })
  const mapMax = Math.max(...mapItems.map((item) => item.value ?? 0), 1)
  // 占比指标的量纲是 0–100，若从 0 起算所有城市会挤在同一档；改用实际取值下界，并把边界值写进图例。
  const numericValues = mapItems.map((item) => item.value).filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
  const mapMin = metric === 'active' && numericValues.length ? Math.max(0, Math.floor(Math.min(...numericValues))) : 0
  const legendLow = metric === 'active' ? `${mapMin}%` : METRICS[metric].low
  const legendHigh = metric === 'active' ? `${Math.ceil(mapMax)}%` : METRICS[metric].high
  const jumpToCity = (name: string) => navigate(`/cities/${encodeURIComponent(name)}${location.search}`)

  return <div className="analysisPage">
    <PageTitle
      kicker="02 / URBAN PATTERN"
      title="空间分布与城市格局"
      description="以九市行政边界为底图，比较样本规模、空间密度与年际重心迁移。边界为天地图 CGCS2000 矢量，面积经公开陆地面积交叉校验。"
      tag="九市统计视图"
    />
    <Notice tone="info" title="边界数据已接入">
      底图为天地图·国家地理信息公共服务平台导出的九市行政边界（EPSG:4490），九市几何面积合计 {(regionArea / 1000).toFixed(1)} 千 km²{geometry?.checks?.length ? `，逐市与公开陆地面积偏差均在 ±${Math.ceil(Math.max(...geometry.checks.map((check) => Math.abs(check.deviation))))}% 内` : ''}。
      企业仍按<strong>登记城市</strong>归属至市级质心，不代表精确点位，因此本页展示的是城市尺度的空间格局，不做园区或地址级定位。
    </Notice>

    <ChartCard
      title="九市空间分布"
      eyebrow="CHOROPLETH · NINE CITIES"
      note={boundary.error ? `边界数据读取失败：${boundary.error}` : `${METRICS[metric].note} · 可缩放拖动，点击城市进入城市分析`}
      className="spatialMapCard"
      action={<div className="metricSwitch">
        {(Object.keys(METRICS) as MetricKey[]).map((key) => (
          <button key={key} type="button" aria-pressed={key === metric} className={key === metric ? 'selected' : ''} onClick={() => setMetric(key)}>{METRICS[key].label}</button>
        ))}
      </div>}
    >
      {geometry
        ? <GeoMap items={mapItems} min={mapMin} max={mapMax} legendLow={legendLow} legendHigh={legendHigh} onSelect={jumpToCity} ariaLabel={`九市${METRICS[metric].label}分布图`} />
        : <div className="mapPlaceholder">{boundary.loading ? '行政边界载入中…' : `边界数据不可用${boundary.error ? `：${boundary.error}` : ''}`}</div>}
      <p className="mapFootnote">矢量：天地图行政区划边界 · 坐标系 EPSG:4490（CGCS2000）· 面积按 WGS84 球面计算 · 仅用于城市尺度展示</p>
    </ChartCard>

    <div className="spatialLayout">
      <ChartCard
        title="九市企业样本规模"
        eyebrow="CITY RANKING"
        note={`${filters.yearFrom}—${filters.yearTo} · 当前筛选共 ${summary.total.toLocaleString('zh-CN')} 条记录`}
        className="spatialRankCard"
      >
        <Chart option={option} ariaLabel="九市企业样本数量排名" onClick={(index) => { const city = visibleCities[index]?.city; if (city) jumpToCity(city) }} />
      </ChartCard>
      <section className="spatialStatsCard">
        <span className="eyebrow">SPATIAL READ-OUT</span>
        <h2>城市尺度空间指标</h2>
        <div className="spatialStatGrid">
          <div><span>九市总面积</span><b>{regionArea.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}<small>km²</small></b></div>
          <div><span>区域平均密度</span><b>{regionDensity.toFixed(1)}<small>家/百km²</small></b></div>
          <div><span>密度最高城市</span><b className="statText">{densityLeader ? densityLeader.city : '—'}<small>{densityLeader ? `${densityLeader.density.toFixed(1)} 家/百km²` : ''}</small></b></div>
          <div><span>企业空间重心</span><b className="statText">{centre ? `${centre[1].toFixed(3)}°N` : '—'}<small>{centre ? `${centre[0].toFixed(3)}°E` : ''}</small></b></div>
          <div><span>前三城集中度 CR3</span><b>{(spread.cr3 * 100).toFixed(1)}<small>%</small></b></div>
          <div><span>重心迁移合计</span><b>{shiftKm.toFixed(1)}<small>km</small></b></div>
        </div>
        <p className="spatialStatNote">
          重心按九市质心对企业记录数加权求取，反映样本总体的地理集中位置；迁移量为区间首末年重心的大圆距离，不是企业搬迁轨迹。
          HHI 指数 {(spread.hhi * 100).toFixed(0)}／10000。
        </p>
        <Link to={`/methodology${query ? `?${query}` : ''}`} className="spatialStatLink">查看空间数据说明 <span>→</span></Link>
      </section>
    </div>

    {centroids.length >= 2 && <ChartCard
      title="企业重心年际位移"
      eyebrow="BARYCENTRE DRIFT"
      note={`以 ${centroids[0].year} 年重心为原点，逐年重心与该点的直线距离；曲线回落表示重心向起点回摆，不是累计路程。共 ${centroids.length} 个有记录的年度。`}
      className="centreDriftCard"
    >
      <Chart option={annualLineOption(centroids.map((item) => item.year), offsets)} ariaLabel="企业空间重心年际位移（相对首年，单位公里）" />
    </ChartCard>}

    <ChartCard title="城市比较矩阵" eyebrow="CITY × OBSERVABLE ATTRIBUTES" note="面积来自行政边界几何计算，密度=记录数/面积×100；密度用于抵消惠州、肇庆、江门等大市与小市的面积差。" className="cityMatrixCard">
      <div className="comparisonTableWrap"><table className="dataTable"><thead><tr><th>排名</th><th>城市</th><th>研究期企业记录</th><th>区域占比</th><th>面积（km²）</th><th>密度（家/百km²）</th><th>距重心</th><th>当前存续 / 在业</th><th></th></tr></thead><tbody>
        {resultShare.map((item, index) => {
          const active = activeByCity.get(item.city) ?? 0
          const distance = distances.find((entry) => entry.city === item.city)?.km
          return <tr key={item.city}>
            <td><span className={`rankNumber rank${index + 1}`}>{String(index + 1).padStart(2, '0')}</span></td>
            <td><strong>{item.city}</strong></td>
            <td>{item.count.toLocaleString('zh-CN')}</td>
            <td>{(item.share * 100).toFixed(1)}%</td>
            <td>{areaOf(item.city).toLocaleString('zh-CN', { maximumFractionDigits: 0 })}</td>
            <td>{densityOf(item.city).toFixed(1)}</td>
            <td>{distance === undefined || Number.isNaN(distance) ? '—' : `${distance.toFixed(0)} km`}</td>
            <td>{active.toLocaleString('zh-CN')} <small>（状态快照）</small></td>
            <td><Link className="tableLink" to={`/cities/${encodeURIComponent(item.city)}${location.search}`}>城市分析 ↗</Link></td>
          </tr>
        })}
      </tbody></table></div>
    </ChartCard>
    <div className="cityJumpRow">{data.cities.cityOrder.map((city, index) => <Link key={city} to={`/cities/${encodeURIComponent(city)}${location.search}`}><i style={{ background: COLORS.cities[index] }} />{city.replace(/市$/, '')}<span>→</span></Link>)}</div>
  </div>
}
