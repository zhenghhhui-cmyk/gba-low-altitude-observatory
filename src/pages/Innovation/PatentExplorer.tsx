import { useMemo, useState } from 'react'
import type { PatentRecord, TierKey } from '../../types/innovation'
import { CITIES } from '../../utils/constants'

const COUNT = new Intl.NumberFormat('zh-CN')
const PAGE_SIZE = 12
const TIER_LABEL: Record<TierKey, string> = { A: 'A 高置信', B: 'B 待复核', C: 'C 外观设计' }
const TIER_CLASS: Record<TierKey, string> = { A: 'tierA', B: 'tierB', C: 'tierC' }

type Props = { patents: PatentRecord[]; cityFilter?: string; onClearCity: () => void }

export function PatentExplorer({ patents, cityFilter = 'all', onClearCity }: Props) {
  const [tier, setTier] = useState<'all' | TierKey>('all')
  const [city, setCity] = useState(cityFilter)
  const [year, setYear] = useState('all')
  const [type, setType] = useState('all')
  const [theme, setTheme] = useState('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const effectiveCity = cityFilter !== 'all' ? cityFilter : city

  const years = useMemo(() => [...new Set(patents.map((item) => item.year))].sort((left, right) => right - left), [patents])
  const types = useMemo(() => [...new Set(patents.map((item) => item.type))], [patents])
  const themes = useMemo(() => [...new Set(patents.flatMap((item) => item.themes))].sort(), [patents])

  const rows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase()
    return patents.filter((item) => {
      if (tier !== 'all' && item.tier !== tier) return false
      if (effectiveCity !== 'all' && !item.cities.includes(effectiveCity)) return false
      if (year !== 'all' && String(item.year) !== year) return false
      if (type !== 'all' && item.type !== type) return false
      if (theme !== 'all' && !item.themes.includes(theme)) return false
      if (needle && !item.enterprises.some((name) => name.toLocaleLowerCase().includes(needle)) && !item.name.toLocaleLowerCase().includes(needle)) return false
      return true
    })
  }, [patents, tier, effectiveCity, year, type, theme, query])

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const visible = rows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)
  const selected = patents.find((item) => item.id === selectedId) ?? null

  const reset = () => {
    setTier('all'); setCity('all'); setYear('all'); setType('all'); setTheme('all'); setQuery(''); setPage(0)
    if (cityFilter !== 'all') onClearCity()
  }

  return <div className="patentExplorer">
    <div className="taxonomyControls patentFilters">
      <label><span>筛选层级</span><select value={tier} onChange={(event) => { setTier(event.target.value as 'all' | TierKey); setPage(0) }}>
        <option value="all">全部候选 769</option><option value="A">A 高置信 576</option><option value="B">B 待复核 120</option><option value="C">C 外观设计 73</option>
      </select></label>
      <label><span>所属城市</span><select value={effectiveCity} onChange={(event) => { setCity(event.target.value); setPage(0) }}>
        <option value="all">九市合计</option>{CITIES.map((item) => <option key={item} value={item}>{item}</option>)}
      </select></label>
      <label><span>申请年份</span><select value={year} onChange={(event) => { setYear(event.target.value); setPage(0) }}>
        <option value="all">全部年份</option>{years.map((item) => <option key={item} value={String(item)}>{item}</option>)}
      </select></label>
      <label><span>专利类型</span><select value={type} onChange={(event) => { setType(event.target.value); setPage(0) }}>
        <option value="all">全部类型</option>{types.map((item) => <option key={item} value={item}>{item}</option>)}
      </select></label>
      <label><span>技术主题</span><select value={theme} onChange={(event) => { setTheme(event.target.value); setPage(0) }}>
        <option value="all">全部主题</option>{themes.map((item) => <option key={item} value={item}>{item}</option>)}
      </select></label>
      <label className="taxonomySearch"><span>企业名称或专利名称检索</span><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }} placeholder="输入企业名或专利关键词" /></label>
    </div>

    <div className="patentToolbar">
      <span>命中 <b>{COUNT.format(rows.length)}</b> 项{[tier, effectiveCity, year, type, theme, query].filter((item) => item && item !== 'all').length ? ' · 已应用筛选' : ''}</span>
      <button type="button" className="ghostButton" onClick={reset}>重置筛选</button>
    </div>

    {rows.length === 0
      ? <div className="emptyRecords">No matched records — 当前筛选组合没有候选专利。</div>
      : <div className="taxonomyTableWrap"><table className="dataTable patentTable"><thead><tr>
        <th>专利名称</th><th>年份</th><th>类型</th><th>层级</th><th>城市</th><th>关联企业</th><th>技术主题</th>
      </tr></thead><tbody>{visible.map((item) => <tr key={item.id} className={item.id === selectedId ? 'rowSelected' : ''} onClick={() => setSelectedId(item.id === selectedId ? null : item.id)}>
        <td><strong>{item.name}</strong><small>{item.ipcPrimary || 'IPC 缺失'}</small></td>
        <td>{item.year}</td>
        <td>{item.type.replace('专利', '')}</td>
        <td><span className={`tierTag ${TIER_CLASS[item.tier]}`}>{item.tier}</span></td>
        <td>{item.cities.map((city) => city.replace(/市$/, '')).join(' / ')}</td>
        <td>{item.enterprises.join('；')}</td>
        <td className="themeCell">{item.themes.slice(0, 2).join(' · ')}{item.themes.length > 2 ? ` +${item.themes.length - 2}` : ''}</td>
      </tr>)}</tbody></table></div>}

    {rows.length > PAGE_SIZE && <div className="pager">
      <button type="button" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>上一页</button>
      <span>{safePage + 1} / {pageCount}</span>
      <button type="button" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>下一页</button>
    </div>}

    {selected && <div className="patentDetail">
      <div className="patentDetailHead">
        <div><span className={`tierTag ${TIER_CLASS[selected.tier]}`}>{TIER_LABEL[selected.tier]}</span><h3>{selected.name}</h3></div>
        <button type="button" className="ghostButton" onClick={() => setSelectedId(null)}>关闭</button>
      </div>
      <div className="detailGrid">
        <div><small>申请年份 / 类型</small><strong>{selected.year} · {selected.type}</strong></div>
        <div><small>专利唯一 ID</small><strong>{selected.id.replace('APP:', '')}</strong></div>
        <div><small>IPC 主分类</small><strong>{selected.ipcPrimary || '—'}</strong></div>
        <div><small>命中字段</small><strong>{selected.hitFields.join('、') || '—'}</strong></div>
        <div><small>命中关键词</small><strong>{selected.keywords.join('、') || 'IPC 仅分类命中'}</strong></div>
        <div><small>共同申请</small><strong>{selected.coapplied ? `是 · ${selected.coApplicants} 家申请人` : '否'}</strong></div>
        <div className="detailWide"><small>技术主题（多标签）</small><strong>{selected.themes.join(' · ') || '—'}</strong></div>
        <div className="detailWide"><small>关联企业</small><strong>{selected.enterprises.join('；')}</strong></div>
        <div className="detailWide"><small>原文证据片段</small><p className="evidenceText">{selected.evidence || '—'}</p></div>
        <div className="detailWide"><small>分类理由</small><p className="evidenceText">{selected.reason}</p></div>
        <div className="detailWide"><small>复核状态</small><strong>{selected.reviewStatus || '—'}</strong></div>
      </div>
      <p className="modalFootnote">为保护原始数据，摘要与主权项全文不在此页公开，仅提供命中字段与原文证据片段。</p>
    </div>}
  </div>
}
