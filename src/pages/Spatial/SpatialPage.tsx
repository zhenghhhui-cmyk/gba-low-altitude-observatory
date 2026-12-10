import { Link, useLocation, useNavigate } from 'react-router'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { Notice } from '../../components/Notice'
import { PageTitle } from '../../components/PageTitle'
import { useFilteredStats } from '../../hooks/useFilteredStats'
import { horizontalBarOption } from '../../utils/charts'
import { COLORS } from '../../utils/constants'

export function SpatialPage() {
  const { data, loading, cityEntries, summary, filters, params, rows } = useFilteredStats()
  const navigate = useNavigate()
  const location = useLocation()
  if (loading || !data) return <div className="analysisPage"><div className="pageLoading">观测数据载入中…</div></div>
  const visibleCities = cityEntries.filter((item) => item.count > 0)
  const option = horizontalBarOption(visibleCities.map((item) => item.city.replace(/市$/, '')), visibleCities.map((item) => item.count), visibleCities.map((_, index) => COLORS.cities[index % COLORS.cities.length]))
  const resultShare = summary.total ? visibleCities.map((item) => ({ ...item, share: item.count / summary.total })) : []
  const activeByCity = new Map<string, number>()
  for (const row of rows) if (['存续', '在业', '开业', '正常'].includes(row.status)) activeByCity.set(row.city, (activeByCity.get(row.city) ?? 0) + row.count)
  const query = params.toString()

  return <div className="analysisPage">
    <PageTitle kicker="02 / URBAN PATTERN" title="空间分布与城市格局" description="依据企业登记城市比较九市样本规模与可用行业结构。行政边界底图尚未接入，因此当前使用统计排名和城市联动表。" tag="九市统计视图" />
    <Notice tone="warning" title="行政区边界数据待接入">
      当前提供的数据目录没有可靠的珠三角九市 GeoJSON。本页不绘制近似行政边界；排名图和城市卡片是真实登记城市统计，可点击进入城市分析。
    </Notice>
    <div className="spatialLayout">
      <ChartCard title="九市企业样本规模" eyebrow="CITY RANKING" note={`${filters.yearFrom}—${filters.yearTo} · 当前筛选共 ${summary.total.toLocaleString('zh-CN')} 条记录`} className="spatialRankCard">
        <Chart option={option} ariaLabel="九市企业样本数量排名" onClick={(index) => { const city = visibleCities[index]?.city; if (city) navigate(`/cities/${encodeURIComponent(city)}${location.search}`) }} />
      </ChartCard>
      <section className="mapStatusCard">
        <span className="eyebrow">SPATIAL DATA STATUS</span>
        <div className="mapIcon"><span className="mapCross" /><i /><i /><i /></div>
        <h2>九市边界图待接入</h2>
        <p>需要具有清晰来源与许可说明的行政区 GeoJSON，之后可加入缩放、悬停和地图联动。</p>
        <div className="mapStatusMeta"><span>已接入城市统计</span><b>{visibleCities.length} / 9</b></div>
        <Link to={`/methodology${query ? `?${query}` : ''}`}>查看空间数据说明 <span>→</span></Link>
      </section>
    </div>
    <ChartCard title="城市比较矩阵" eyebrow="CITY × OBSERVABLE ATTRIBUTES" note="当前矩阵只展示可从主表真实计算的企业主体指标，不用旧分类统计填充。" className="cityMatrixCard">
      <div className="comparisonTableWrap"><table className="dataTable"><thead><tr><th>排名</th><th>城市</th><th>研究期企业记录</th><th>区域占比</th><th>当前存续 / 在业</th><th>低空国标关联</th><th></th></tr></thead><tbody>
        {resultShare.map((item, index) => {
          const active = activeByCity.get(item.city) ?? 0
          return <tr key={item.city}><td><span className={`rankNumber rank${index + 1}`}>{String(index + 1).padStart(2, '0')}</span></td><td><strong>{item.city}</strong></td><td>{item.count.toLocaleString('zh-CN')}</td><td>{(item.share * 100).toFixed(1)}%</td><td>{active.toLocaleString('zh-CN')} <small>（状态快照）</small></td><td><span className="mutedValue">待接入</span></td><td><Link className="tableLink" to={`/cities/${encodeURIComponent(item.city)}${location.search}`}>城市分析 ↗</Link></td></tr>
        })}
      </tbody></table></div>
    </ChartCard>
    <div className="cityJumpRow">{data.cities.cityOrder.map((city, index) => <Link key={city} to={`/cities/${encodeURIComponent(city)}${location.search}`}><i style={{ background: COLORS.cities[index] }} />{city.replace(/市$/, '')}<span>→</span></Link>)}</div>
  </div>
}
