import { useMemo, useState } from 'react'
import type { EnterpriseRecord, PatentRecord, TierKey } from '../../types/innovation'
import { CITIES } from '../../utils/constants'

const COUNT = new Intl.NumberFormat('zh-CN')
const PAGE_SIZE = 10

type Props = {
  enterprises: EnterpriseRecord[]
  byEnterprise: Record<string, string[]>
  patentMap: Map<string, PatentRecord>
  cityFilter: string
  onClearCity: () => void
}

const YEAR_BANDS = [
  { key: 'all', label: '全部注册年份', test: () => true },
  { key: 'pre2010', label: '2010 年之前', test: (year: number) => year < 2010 },
  { key: '2010s', label: '2010–2015', test: (year: number) => year >= 2010 && year <= 2015 },
  { key: '2016s', label: '2016–2020', test: (year: number) => year >= 2016 && year <= 2020 },
  { key: '2021s', label: '2021 年及以后', test: (year: number) => year >= 2021 },
] as const

export function EnterprisePanel({ enterprises, byEnterprise, patentMap, cityFilter, onClearCity }: Props) {
  const [topN, setTopN] = useState<10 | 20 | 50>(10)
  const [rankMetric, setRankMetric] = useState<'a' | 'candidates'>('a')
  const [query, setQuery] = useState('')
  const [city, setCity] = useState('all')
  const [band, setBand] = useState<string>('all')
  const [tier, setTier] = useState<'any' | TierKey>('any')
  const [sortBy, setSortBy] = useState<'a' | 'candidates' | 'b' | 'c'>('candidates')
  const [page, setPage] = useState(0)
  const [selectedName, setSelectedName] = useState<string | null>(null)

  const effectiveCity = cityFilter !== 'all' ? cityFilter : city

  const ranked = useMemo(() => {
    const sorted = [...enterprises].sort((left, right) => rankMetric === 'a'
      ? (right.a - left.a || right.candidates - left.candidates)
      : (right.candidates - left.candidates || right.a - left.a))
    return sorted.slice(0, topN)
  }, [enterprises, rankMetric, topN])

  const rows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase()
    const bandTest = YEAR_BANDS.find((item) => item.key === band)?.test ?? (() => true)
    return enterprises.filter((item) => {
      if (needle && !item.name.toLocaleLowerCase().includes(needle)) return false
      if (effectiveCity !== 'all' && item.city !== effectiveCity) return false
      if (!bandTest(item.registrationYear)) return false
      if (tier !== 'any' && !(item[tier.toLowerCase() as 'a' | 'b' | 'c'] > 0)) return false
      return true
    }).sort((left, right) => right[sortBy] - left[sortBy] || right.candidates - left.candidates)
  }, [enterprises, query, effectiveCity, band, tier, sortBy])

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const visible = rows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)
  const selected = enterprises.find((item) => item.name === selectedName) ?? null
  const selectedPatents = selected ? (byEnterprise[selected.name] ?? []).map((id) => patentMap.get(id)).filter((item): item is PatentRecord => Boolean(item)) : []

  return <div className="enterprisePanel">
    <div className="chartCard enterpriseRankCard">
      <header className="chartCardHeader">
        <div>
          <div className="eyebrow">LEADING INNOVATIVE ENTERPRISES</div>
          <h2>企业创新主体排行榜</h2>
          <p className="chartCardNote">按当前筛选层级去重统计；同一项共同申请专利可关联多家企业。</p>
        </div>
        <div className="metricSwitch">
          {([10, 20, 50] as const).map((value) => <button key={value} type="button" aria-pressed={topN === value} className={topN === value ? 'selected' : ''} onClick={() => setTopN(value)}>Top {value}</button>)}
        </div>
      </header>
      <div className="metricSwitch rankMetricSwitch">
        <button type="button" aria-pressed={rankMetric === 'a'} className={rankMetric === 'a' ? 'selected' : ''} onClick={() => setRankMetric('a')}>按 A 类排序</button>
        <button type="button" aria-pressed={rankMetric === 'candidates'} className={rankMetric === 'candidates' ? 'selected' : ''} onClick={() => setRankMetric('candidates')}>按候选总量排序</button>
      </div>
      <div className="taxonomyTableWrap"><table className="dataTable rankTable"><thead><tr>
        <th>排名</th><th>企业</th><th>城市</th><th>注册年份</th><th>候选专利</th><th>A 高置信</th><th>B 待复核</th><th>C 外观设计</th>
      </tr></thead><tbody>{ranked.map((item, index) => <tr key={item.name}>
        <td className="rankCell">{index + 1}</td>
        <td><strong>{item.name}</strong></td>
        <td>{item.city}</td>
        <td>{item.registrationYear}</td>
        <td>{COUNT.format(item.candidates)}</td>
        <td><b className="numA">{COUNT.format(item.a)}</b></td>
        <td>{COUNT.format(item.b)}</td>
        <td>{COUNT.format(item.c)}</td>
      </tr>)}</tbody></table></div>
    </div>

    <div className="chartCard enterpriseDbCard">
      <header className="chartCardHeader">
        <div>
          <div className="eyebrow">ENTERPRISE INNOVATION DATABASE</div>
          <h2>企业创新数据库</h2>
          <p className="chartCardNote">68 家至少关联一项候选专利的目标企业；公开页面不提供统一社会信用代码与内部企业 ID。</p>
        </div>
      </header>
      <div className="taxonomyControls wrapControls">
        <label className="taxonomySearch"><span>企业名称检索</span><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }} placeholder="输入企业名称片段" /></label>
        <label><span>所属城市</span><select value={effectiveCity} onChange={(event) => { setCity(event.target.value); setPage(0) }}><option value="all">九市合计</option>{CITIES.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label><span>注册年份</span><select value={band} onChange={(event) => { setBand(event.target.value); setPage(0) }}>{YEAR_BANDS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
        <label><span>分类层级</span><select value={tier} onChange={(event) => { setTier(event.target.value as 'any' | TierKey); setPage(0) }}>
          <option value="any">不限</option><option value="A">有 A 类专利</option><option value="B">有 B 类专利</option><option value="C">有 C 类外观设计</option>
        </select></label>
        <label><span>排序依据</span><select value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)}>
          <option value="candidates">候选专利数</option><option value="a">A 类专利数</option><option value="b">B 类专利数</option><option value="c">C 类外观设计数</option>
        </select></label>
      </div>
      <div className="patentToolbar">
        <span>命中 <b>{COUNT.format(rows.length)}</b> 家{effectiveCity !== 'all' ? ` · ${effectiveCity}` : ''}</span>
        <button type="button" className="ghostButton" onClick={() => { setQuery(''); setCity('all'); setBand('all'); setTier('any'); setPage(0); if (cityFilter !== 'all') onClearCity() }}>重置筛选</button>
      </div>
      {rows.length === 0
        ? <div className="emptyRecords">No matched records — 当前筛选组合没有企业记录。</div>
        : <div className="taxonomyTableWrap"><table className="dataTable"><thead><tr>
          <th>企业</th><th>城市</th><th>注册年份</th><th>候选专利</th><th>A</th><th>B</th><th>C</th>
        </tr></thead><tbody>{visible.map((item) => <tr key={item.name} className={item.name === selectedName ? 'rowSelected' : ''} onClick={() => setSelectedName(item.name === selectedName ? null : item.name)}>
          <td><strong>{item.name}</strong></td><td>{item.city}</td><td>{item.registrationYear}</td>
          <td>{COUNT.format(item.candidates)}</td><td>{item.a}</td><td>{item.b}</td><td>{item.c}</td>
        </tr>)}</tbody></table></div>}
      {rows.length > PAGE_SIZE && <div className="pager">
        <button type="button" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>上一页</button>
        <span>{safePage + 1} / {pageCount}</span>
        <button type="button" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>下一页</button>
      </div>}
      {selected && <div className="enterprisePatents">
        <div className="patentDetailHead">
          <div><span className="eyebrow">ASSOCIATED PATENTS</span><h3>{selected.name} · {selected.candidates} 项候选专利</h3></div>
          <button type="button" className="ghostButton" onClick={() => setSelectedName(null)}>关闭</button>
        </div>
        <p className="inlineDataNote">A {selected.a} · B {selected.b} · C {selected.c}；企业—专利关联 {selected.links} 条。专利数按企业内唯一专利 ID 去重。</p>
        <ul className="patentMiniList">{selectedPatents.slice(0, 20).map((item) => <li key={item.id}>
          <span className={`tierTag ${item.tier === 'A' ? 'tierA' : item.tier === 'B' ? 'tierB' : 'tierC'}`}>{item.tier}</span>
          <span className="patentMiniName">{item.name}</span>
          <span className="patentMiniMeta">{item.year} · {item.type.replace('专利', '')}</span>
        </li>)}</ul>
        {selectedPatents.length > 20 && <p className="inlineDataNote">仅显示前 20 项，其余 {selectedPatents.length - 20} 项可在上方专利检索中按企业名称搜索。</p>}
      </div>}
    </div>
  </div>
}
