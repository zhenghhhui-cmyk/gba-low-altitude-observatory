import { useMemo } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import type { CollaborationPayload, EnterpriseRecord } from '../../types/innovation'
import { CITIES, COLORS } from '../../utils/constants'

const COUNT = new Intl.NumberFormat('zh-CN')

type Props = { collaboration: CollaborationPayload; enterprises: EnterpriseRecord[] }

export function CollaborationPanel({ collaboration, enterprises }: Props) {
  const networkOption = useMemo<EChartsOption>(() => {
    const byName = new Map(enterprises.map((item) => [item.name, item]))
    const names = [...new Set(collaboration.enterpriseEdges.flatMap((edge) => [edge.source, edge.target]))]
    const cityOf = new Map<string, string>()
    for (const edge of collaboration.enterpriseEdges) {
      cityOf.set(edge.source, edge.sourceCity)
      cityOf.set(edge.target, edge.targetCity)
    }
    const activeCities = CITIES.filter((city) => [...cityOf.values()].includes(city))
    const colorOf = (city: string) => COLORS.cities[CITIES.indexOf(city)] ?? '#1687E8'

    const nodes = names.map((name) => {
      const record = byName.get(name)
      const a = record?.a ?? 0
      return {
        name,
        value: a,
        category: activeCities.indexOf(cityOf.get(name) ?? ''),
        symbolSize: 16 + Math.sqrt(Math.max(a, 1)) * 2.6,
        label: { show: true, position: 'bottom' as const, distance: 5, formatter: name.length > 10 ? `${name.slice(0, 10)}…` : name, fontSize: 7, color: '#33495c', lineHeight: 11 },
      }
    })
    const links = collaboration.enterpriseEdges.map((edge) => ({
      source: edge.source,
      target: edge.target,
      value: edge.patents,
      lineStyle: {
        width: 1 + Math.log2(edge.patents + 1) * 1.5,
        color: edge.sameCity ? '#9DB6C6' : '#E7973D',
        curveness: edge.sameCity ? 0 : 0.16,
      },
    }))

    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(16,38,58,.94)',
        borderWidth: 0,
        textStyle: { color: '#E6EFF5', fontSize: 10 },
        formatter: (params: any) => {
          if (params.dataType === 'edge') {
            const edge = collaboration.enterpriseEdges.find((item) => item.source === params.data.source && item.target === params.data.target)
            if (!edge) return ''
            const span = edge.lastYear !== edge.firstYear ? `${edge.firstYear}–${edge.lastYear}` : String(edge.firstYear)
            return `<b>${edge.source}</b><br/>× <b>${edge.target}</b><br/>共同申请 ${edge.patents} 项 · ${span}<br/>${edge.sameCity ? '同城合作' : '跨市合作'}`
          }
          const record = byName.get(params.name)
          return `<b>${params.name}</b><br/>${record?.city ?? ''} · 注册 ${record?.registrationYear ?? '—'}<br/>A 类 ${record?.a ?? 0} · 候选 ${record?.candidates ?? 0}`
        },
      },
      legend: [{
        bottom: 0, left: 'center', icon: 'circle', itemWidth: 8, itemHeight: 8,
        textStyle: { fontSize: 8, color: '#607080' },
        data: activeCities.map((city) => ({ name: city, itemStyle: { color: colorOf(city) } })),
      }],
      series: [{
        type: 'graph',
        layout: 'force',
        roam: true,
        draggable: true,
        top: 8,
        bottom: 30,
        force: { repulsion: 320, edgeLength: [70, 150], gravity: 0.08 },
        categories: activeCities.map((city) => ({ name: city, itemStyle: { color: colorOf(city) } })),
        data: nodes,
        links,
        lineStyle: { opacity: 0.85 },
        labelLayout: { hideOverlap: true },
        emphasis: { focus: 'adjacency', label: { fontSize: 8, fontWeight: 600 } },
      }],
    }
  }, [collaboration, enterprises])

  return <div className="collabLayout">
    <ChartCard
      title="企业共同申请网络"
      eyebrow="ENTERPRISE COLLABORATION NETWORK"
      note="节点颜色表示所属城市，节点大小按 A 类专利数，连线粗细表示共同申请候选专利数；橙色连线为跨市合作。当前仅 7 条合作边，网络保持简洁呈现。"
      className="collabNetworkCard"
    >
      <Chart option={networkOption} ariaLabel="企业共同申请合作网络" />
    </ChartCard>

    <div className="twoChartGrid collabTables">
      <ChartCard title="合作关系明细" eyebrow="CO-APPLICATION EDGES" note="企业合作边表原样读取；合作边不等于全部技术合作。">
        <div className="taxonomyTableWrap"><table className="dataTable"><thead><tr>
          <th>企业 A</th><th>城市</th><th>企业 B</th><th>城市</th><th>共同申请</th><th>年份</th>
        </tr></thead><tbody>{collaboration.enterpriseEdges.map((edge) => <tr key={`${edge.source}-${edge.target}`}>
          <td><strong>{edge.source}</strong></td><td>{edge.sourceCity}</td>
          <td><strong>{edge.target}</strong></td><td>{edge.targetCity}</td>
          <td><b className="numA">{edge.patents}</b></td>
          <td>{edge.firstYear}{edge.lastYear !== edge.firstYear ? `–${edge.lastYear}` : ''}{edge.sameCity ? '' : ' · 跨市'}</td>
        </tr>)}</tbody></table></div>
      </ChartCard>

      <ChartCard title="城市间共同申请" eyebrow="INTER-CITY COLLABORATION" note="来自当前候选专利中的跨城市共同申请关系，不代表城市间所有技术合作。">
        <div className="cityEdgeGrid">{collaboration.cityEdges.map((edge) => <div className="cityEdgeCard" key={`${edge.source}-${edge.target}`}>
          <div className="cityEdgePair">
            <span>{edge.source.replace(/市$/, '')}</span><i>—</i><span>{edge.target.replace(/市$/, '')}</span>
          </div>
          <strong>{COUNT.format(edge.patents)}<small> 项</small></strong>
          <p>{edge.firstYear}{edge.lastYear !== edge.firstYear ? `–${edge.lastYear}` : ''} · 跨城市共同申请</p>
        </div>)}</div>
        <div className="crossCityList">
          <div className="crossCityHead"><span>跨城市共同申请专利</span><b>{collaboration.summary.crossCityPatents} 项</b></div>
          <ul>{collaboration.crossCityPatents.map((item) => <li key={item.id}>
            <span className={`tierTag ${item.tier === 'A' ? 'tierA' : item.tier === 'B' ? 'tierB' : 'tierC'}`}>{item.tier}</span>
            <span className="patentMiniName">{item.name}</span>
            <span className="patentMiniMeta">{item.year} · {item.cities.map((city) => city.replace(/市$/, '')).join(' / ')}</span>
          </li>)}</ul>
        </div>
      </ChartCard>
    </div>

    <p className="inlineDataNote">企业合作边 {collaboration.summary.enterpriseEdges} 条（其中同城 {collaboration.summary.intraCityEdges} 条）、城市合作边 {collaboration.summary.cityEdges} 条、跨城市共同申请候选专利 {collaboration.summary.crossCityPatents} 项，涉及 {collaboration.summary.linkedEnterprises} 家主体。</p>
  </div>
}
