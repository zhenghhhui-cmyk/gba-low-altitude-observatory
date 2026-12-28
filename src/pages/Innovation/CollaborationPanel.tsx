import { useMemo, useState } from 'react'
import type { CollaborationPayload } from '../../types/innovation'
import { COUNT, pct } from './shared'

type Props = { collaboration: CollaborationPayload }

const SUMMARY_CARDS = [
  { key: 'doublePatents', label: '双企业共同申请专利', unit: '件', hint: '同一专利由 2 家关联企业共同拥有（专利级去重）' },
  { key: 'extraLinks', label: '关联级多计条目', unit: '条', hint: '关联级 − 专利级 = 双企业专利带来的额外企业—专利关联' },
  { key: 'sameCityPatents', label: '同城共同申请', unit: '件', hint: '共同关联企业均位于同一城市' },
  { key: 'crossCityPatents', label: '跨市共同申请', unit: '件', hint: '共同关联企业位于不同城市；本数据为 0' },
] as const

export function CollaborationPanel({ collaboration }: Props) {
  const [scope, setScope] = useState<'low' | 'all'>('low')
  const current = collaboration[scope]
  const maxCombo = useMemo(() => Math.max(...current.cityCombos.map((item) => item.patents), 1), [current])
  const isLow = scope === 'low'

  return <div className="collabLayout">
    <div className="collabScopeBar">
      <div className="metricSwitch">
        <button type="button" aria-pressed={scope === 'low'} className={scope === 'low' ? 'selected' : ''} onClick={() => setScope('low')}>低空技术专利 · 13 件双企业</button>
        <button type="button" aria-pressed={scope === 'all'} className={scope === 'all' ? 'selected' : ''} onClick={() => setScope('all')}>全部专利 · 42 件双企业</button>
      </div>
      <p className="inlineDataNote">
        {isLow
          ? `低空技术专利：专利级 ${COUNT.format(current.patentLevel)} 件，关联级 ${COUNT.format(current.linkLevel)} 条（+${current.extraLinks} 条来自 ${current.doublePatents} 件双企业专利）。`
          : `全部专利：专利级 ${COUNT.format(current.patentLevel)} 件，关联级 ${COUNT.format(current.linkLevel)} 条（+${current.extraLinks} 条来自 ${current.doublePatents} 件双企业专利）。`}
      </p>
    </div>

    <div className="collabSummary">
      {SUMMARY_CARDS.map((card) => <article key={card.key} className={card.key === 'crossCityPatents' ? 'collabZero' : ''}>
        <small>{card.label}</small>
        <strong>{COUNT.format(current[card.key])}<em>{card.unit}</em></strong>
        <p>{card.hint}</p>
      </article>)}
    </div>

    <div className="twoChartGrid collabTables">
      <section className="chartCard">
        <header className="chartCardHeader">
          <div>
            <div className="eyebrow">CO-APPLICATION PAIRS</div>
            <h2>企业共同申请对</h2>
            <p className="chartCardNote">按归一化企业名称聚合的双企业共同申请关系；仅覆盖当前专利数据中的共同关联关系，不代表企业间全部技术合作。</p>
          </div>
        </header>
        <div className="taxonomyTableWrap"><table className="dataTable collabEdgeTable"><thead><tr>
          <th>企业 A</th><th>企业 B</th><th>城市</th><th>共同申请</th><th>年份区间</th>
        </tr></thead><tbody>
          {current.enterpriseEdges.map((edge) => <tr key={`${edge.source}-${edge.target}`}>
            <td><strong>{edge.source}</strong></td>
            <td><strong>{edge.target}</strong></td>
            <td>{edge.city}</td>
            <td><b className="numA">{COUNT.format(edge.patents)}</b></td>
            <td>{edge.firstYear}{edge.lastYear !== edge.firstYear ? `–${edge.lastYear}` : ''}</td>
          </tr>)}
        </tbody></table></div>
        <p className="inlineDataNote">共 {current.enterpriseEdges.length} 对企业、{COUNT.format(current.doublePatents)} 件专利；全部为同城共同申请，未观测到跨市企业合作边。本模块不绘制网络图，也不构造任何未观测到的合作边。</p>
      </section>

      <section className="chartCard">
        <header className="chartCardHeader">
          <div>
            <div className="eyebrow">CITY COMBINATIONS</div>
            <h2>城市组合分布</h2>
            <p className="chartCardNote">双企业共同申请专利按所在城市汇总；同城计 1 次，跨市单独标注。</p>
          </div>
        </header>
        <div className="cityEdgeGrid collabCityGrid">
          {current.cityCombos.map((item) => <div className="cityEdgeCard" key={item.city}>
            <div className="cityEdgePair"><span>{item.city}</span></div>
            <strong>{COUNT.format(item.patents)}<small> 件</small></strong>
            <p>占双企业专利 {pct(item.patents / Math.max(current.doublePatents, 1))}</p>
            <div className="collabComboTrack"><i style={{ width: `${(item.patents / maxCombo) * 100}%` }} /></div>
          </div>)}
        </div>
        <div className="collabCityNote">
          <p><b>同城</b> {COUNT.format(current.sameCityPatents)} 件 · <b>跨市</b> {COUNT.format(current.crossCityPatents)} 件</p>
          <p>城市组合为共同关联企业所在城市的组合；本数据全部为单城市组合，因此不存在跨市共同申请专利。</p>
        </div>
      </section>
    </div>

    <section className="chartCard collabPatentCard">
      <header className="chartCardHeader">
        <div>
          <div className="eyebrow">CO-APPLIED PATENTS</div>
          <h2>{isLow ? '低空技术双企业专利清单' : '全部专利双企业专利清单'}</h2>
          <p className="chartCardNote">
            {isLow
              ? '13 件低空技术专利由 2 家同城企业共同关联；等级为技术侧分级（核心 / 支撑），专利级去重。'
              : '42 件全部专利由 2 家同城企业共同关联；全部专利不做低空技术分级。'}
          </p>
        </div>
        <span className="collabCountBadge">{COUNT.format(current.patents.length)} 件</span>
      </header>
      <div className="taxonomyTableWrap collabPatentWrap"><table className="dataTable"><thead><tr>
        <th>专利名称 / 申请号</th><th>年份</th><th>城市</th><th>关联企业（2 家）</th>{isLow && <th>技术等级</th>}
      </tr></thead><tbody>
        {current.patents.map((item) => <tr key={item.id}>
          <td><strong>{item.name}</strong><small>{item.id}</small></td>
          <td>{item.year}</td>
          <td>{item.city}</td>
          <td>{item.enterprises.join(' × ')}</td>
          {isLow && <td><span className={`levelTag ${item.level === '核心' ? 'levelCore' : 'levelSupport'}`}>{item.level ?? '—'}</span></td>}
        </tr>)}
      </tbody></table></div>
      <p className="inlineDataNote">{collaboration.notes.scope} {collaboration.notes.edge} {collaboration.notes.noNetwork}</p>
    </section>
  </div>
}
