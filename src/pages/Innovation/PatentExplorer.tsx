import { useEffect, useMemo, useState } from 'react'
import { usePatentDetail } from '../../services/innovation'
import type { CatalogRow, LevelKey, PatentRecord, PatentType } from '../../types/innovation'
import { COUNT, NINE_CITIES, TYPE_LIST, stripTime } from './shared'

const PAGE_SIZE = 12

type Props = {
  patents: PatentRecord[]
  catalog: CatalogRow[]
  cityFilter?: string
  onClearCity: () => void
  focusId?: string | null
  onFocusHandled?: () => void
}

export function PatentExplorer({ patents, catalog, cityFilter = 'all', onClearCity, focusId, onFocusHandled }: Props) {
  const [level, setLevel] = useState<'all' | LevelKey>('all')
  const [major, setMajor] = useState('all')
  const [mid, setMid] = useState('all')
  const [minor, setMinor] = useState('all')
  const [city, setCity] = useState(cityFilter)
  const [year, setYear] = useState('all')
  const [type, setType] = useState<'all' | PatentType>('all')
  const [granted, setGranted] = useState<'all' | 'yes' | 'no'>('all')
  const [ipc, setIpc] = useState<'all' | 'hit' | 'miss'>('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const effectiveCity = cityFilter !== 'all' ? cityFilter : city
  const catalogByCode = useMemo(() => new Map(catalog.map((row) => [row.code, row])), [catalog])
  const majors = useMemo(() => [...new Set(catalog.map((row) => row.major))], [catalog])
  const mids = useMemo(() => [...new Set(catalog.filter((row) => major === 'all' || row.major === major).map((row) => row.mid))], [catalog, major])
  const minors = useMemo(
    () => catalog.filter((row) => (major === 'all' || row.major === major) && (mid === 'all' || row.mid === mid)),
    [catalog, major, mid],
  )
  const years = useMemo(() => [...new Set(patents.map((item) => item.year))].sort((left, right) => right - left), [patents])
  const cityCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of patents) counts.set(item.city, (counts.get(item.city) ?? 0) + 1)
    return counts
  }, [patents])
  const otherCities = useMemo(
    () => [...new Set(patents.filter((item) => !item.nine).map((item) => item.city))].sort((left, right) => (cityCounts.get(right) ?? 0) - (cityCounts.get(left) ?? 0)),
    [patents, cityCounts],
  )

  const rows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase()
    return patents.filter((item) => {
      if (level !== 'all' && item.level !== level) return false
      if (effectiveCity === 'nine' && !item.nine) return false
      if (effectiveCity !== 'all' && effectiveCity !== 'nine' && item.city !== effectiveCity) return false
      if (year !== 'all' && String(item.year) !== year) return false
      if (type !== 'all' && item.type !== type) return false
      if (granted === 'yes' && !item.granted) return false
      if (granted === 'no' && item.granted) return false
      if (ipc === 'hit' && !item.ipcHit) return false
      if (ipc === 'miss' && item.ipcHit) return false
      const metaRow = catalogByCode.get(item.code)
      if (major !== 'all' && metaRow?.major !== major) return false
      if (mid !== 'all' && metaRow?.mid !== mid) return false
      if (minor !== 'all' && item.code !== minor) return false
      if (needle) {
        const haystack = `${item.name} ${item.id} ${item.enterprises.join(' ')} ${item.ipc}`.toLocaleLowerCase()
        if (!haystack.includes(needle)) return false
      }
      return true
    })
  }, [patents, catalogByCode, level, effectiveCity, year, type, granted, ipc, major, mid, minor, query])

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const visible = rows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)
  const selected = selectedId ? patents.find((item) => item.id === selectedId) ?? null : null
  const detail = usePatentDetail(selected?.id ?? null, selected?.shard ?? null)

  const onFilter = (apply: () => void) => { apply(); setPage(0) }

  const clearFilters = () => {
    setLevel('all'); setMajor('all'); setMid('all'); setMinor('all'); setCity('all')
    setYear('all'); setType('all'); setGranted('all'); setIpc('all'); setQuery(''); setPage(0)
    if (cityFilter !== 'all') onClearCity()
  }

  useEffect(() => {
    if (!focusId) return
    clearFilters()
    setSelectedId(focusId)
    const index = patents.findIndex((item) => item.id === focusId)
    if (index >= 0) setPage(Math.floor(index / PAGE_SIZE))
    onFocusHandled?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId])

  const activeFilters = [level, major, mid, minor, effectiveCity, year, type, granted, ipc, query].filter((item) => item && item !== 'all').length
  const selectedCatalog = selected ? catalogByCode.get(selected.code) : undefined
  const detailItem = detail.data

  return <div className="patentExplorer">
    <p className="inlineDataNote">
      检索范围为全部低空技术专利（核心 + 支撑，专利级）{COUNT.format(patents.length)} 件：珠三角九市 {COUNT.format(patents.filter((item) => item.nine).length)} 件，非九市 {COUNT.format(patents.filter((item) => !item.nine).length)} 件（杭州 28、合肥 1）。九市为主口径；非九市仅在此处与 A / H 板块披露，不进入九市图表与排行。
    </p>
    <div className="taxonomyControls patentFilters">
      <label><span>技术等级</span><select value={level} onChange={(event) => onFilter(() => setLevel(event.target.value as 'all' | LevelKey))}>
        <option value="all">全部（核心 + 支撑）</option>
        <option value="核心">核心低空技术</option>
        <option value="支撑">低空支撑技术</option>
      </select></label>
      <label><span>技术大类</span><select value={major} onChange={(event) => onFilter(() => { setMajor(event.target.value); setMid('all'); setMinor('all') })}>
        <option value="all">全部大类</option>
        {majors.map((item) => <option key={item} value={item}>{item}</option>)}
      </select></label>
      <label><span>技术中类</span><select value={mid} onChange={(event) => onFilter(() => { setMid(event.target.value); setMinor('all') })}>
        <option value="all">全部中类</option>
        {mids.map((item) => <option key={item} value={item}>{item}</option>)}
      </select></label>
      <label><span>技术小类</span><select value={minor} onChange={(event) => onFilter(() => setMinor(event.target.value))}>
        <option value="all">全部小类</option>
        {minors.map((item) => <option key={item.code} value={item.code}>{item.code} {item.minor}</option>)}
      </select></label>
      <label><span>所属城市</span><select value={effectiveCity} onChange={(event) => onFilter(() => { setCity(event.target.value); if (cityFilter !== 'all') onClearCity() })}>
        <option value="all">全部城市（含非九市）</option>
        <option value="nine">珠三角九市合计</option>
        {NINE_CITIES.map((item) => <option key={item} value={item}>{item}（{COUNT.format(cityCounts.get(item) ?? 0)}）</option>)}
        {otherCities.map((item) => <option key={item} value={item}>{item}（非九市 · {COUNT.format(cityCounts.get(item) ?? 0)}）</option>)}
      </select></label>
      <label><span>申请年份</span><select value={year} onChange={(event) => onFilter(() => setYear(event.target.value))}>
        <option value="all">全部年份</option>
        {years.map((item) => <option key={item} value={String(item)}>{item}</option>)}
      </select></label>
      <label><span>专利类型</span><select value={type} onChange={(event) => onFilter(() => setType(event.target.value as 'all' | PatentType))}>
        <option value="all">全部类型</option>
        {TYPE_LIST.map((item) => <option key={item} value={item}>{item}</option>)}
      </select></label>
      <label><span>授权状态</span><select value={granted} onChange={(event) => onFilter(() => setGranted(event.target.value as typeof granted))}>
        <option value="all">不限</option><option value="yes">已授权</option><option value="no">未授权</option>
      </select></label>
      <label><span>IPC 命中</span><select value={ipc} onChange={(event) => onFilter(() => setIpc(event.target.value as typeof ipc))}>
        <option value="all">不限</option><option value="hit">IPC / CPC 命中</option><option value="miss">未命中</option>
      </select></label>
      <label className="taxonomySearch"><span>企业名称、专利名称或申请号</span><input value={query} onChange={(event) => onFilter(() => setQuery(event.target.value))} placeholder="输入关键词，如 大疆 / 无人机 / CN2025…" /></label>
    </div>

    <div className="patentToolbar">
      <span>命中 <b>{COUNT.format(rows.length)}</b> 件{activeFilters > 0 ? ` · 已应用 ${activeFilters} 项筛选` : ''} · 第 {safePage + 1} / {pageCount} 页</span>
      <button type="button" className="ghostButton" onClick={() => { clearFilters(); setSelectedId(null) }}>重置筛选</button>
    </div>

    {rows.length === 0
      ? <div className="emptyRecords">No matched records — 当前筛选组合没有低空技术专利。</div>
      : <div className="taxonomyTableWrap"><table className="dataTable patentTable"><thead><tr>
        <th>专利名称 / 申请号</th><th>年份</th><th>类型</th><th>等级</th><th>城市</th><th>关联企业</th><th>主技术小类</th>
      </tr></thead><tbody>{visible.map((item) => {
        const metaRow = catalogByCode.get(item.code)
        return <tr key={item.id} className={item.id === selectedId ? 'rowSelected' : ''} onClick={() => setSelectedId(item.id === selectedId ? null : item.id)}>
          <td><strong>{item.name}</strong><small>{item.id}{item.ipc ? ` · ${item.ipc}` : ''}</small></td>
          <td>{item.year}</td>
          <td>{item.type}</td>
          <td><span className={`levelTag ${item.level === '核心' ? 'levelCore' : 'levelSupport'}`}>{item.level}</span></td>
          <td>{item.city}{item.nine ? '' : <small>非九市</small>}</td>
          <td>{item.enterprises.join('；')}</td>
          <td className="themeCell">{metaRow ? `${item.code} ${metaRow.minor}` : item.code}</td>
        </tr>
      })}</tbody></table></div>}

    {rows.length > PAGE_SIZE && <div className="pager">
      <button type="button" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>上一页</button>
      <span>{safePage + 1} / {pageCount}</span>
      <button type="button" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>下一页</button>
    </div>}

    {selected && <div className="patentDetail">
      <div className="patentDetailHead">
        <div>
          <span className="eyebrow">PATENT DETAIL · 按需加载分片 {String(selected.shard).padStart(2, '0')}.json</span>
          <h3>{selected.name}</h3>
          <div className="patentDetailTags">
            <span className={`levelTag ${selected.level === '核心' ? 'levelCore' : 'levelSupport'}`}>{selected.level === '核心' ? '核心低空技术' : '低空支撑技术'}</span>
            <span className="patentMetaTag">{selected.type}</span>
            <span className="patentMetaTag">{selected.city}{selected.nine ? '' : ' · 非九市'}</span>
            <span className="patentMetaTag">{selected.year}</span>
            <span className="patentMetaTag">{selected.granted ? '已授权' : '未授权'}</span>
          </div>
        </div>
        <button type="button" className="ghostButton" onClick={() => setSelectedId(null)}>关闭</button>
      </div>

      <div className="detailGrid">
        <div><small>申请号</small><strong>{selected.id}</strong></div>
        <div><small>申请日</small><strong>{detailItem ? stripTime(detailItem.applyDate) : '—'}</strong></div>
        <div><small>专利类型 / 授权状态</small><strong>{selected.type} · {selected.granted ? '已授权' : '未授权'}</strong></div>
        <div><small>技术等级（技术侧）</small><strong>{selected.level === '核心' ? '核心低空技术' : '低空支撑技术'}</strong></div>
        <div><small>主技术分类</small><strong>{selected.code}{selectedCatalog ? ` · ${selectedCatalog.major} / ${selectedCatalog.mid} / ${selectedCatalog.minor}` : ''}</strong></div>
        <div><small>所属城市</small><strong>{selected.city}{selected.nine ? '（珠三角九市）' : '（非九市，仅披露）'}</strong></div>
        <div className="detailWide"><small>关联企业（关联级 {selected.enterprises.length} 条）</small><strong>{selected.enterprises.join('；')}</strong></div>
        <div><small>主 IPC 分类</small><strong>{selected.ipc || '—'}</strong></div>
        <div><small>IPC / CPC 候选命中</small><strong>{selected.ipcHit ? '是' : '否'}</strong></div>
        <div><small>公开号 / 公开日</small><strong>{detailItem ? `${detailItem.pubNo || '—'} · ${stripTime(detailItem.pubDate)}` : '—'}</strong></div>
        <div><small>授权号 / 授权日</small><strong>{detailItem ? `${detailItem.grantNo || '—'} · ${stripTime(detailItem.grantDate)}` : '—'}</strong></div>
        <div><small>当前权利人</small><strong>{detailItem?.owner || '—'}</strong></div>
        <div><small>申请人</small><strong>{detailItem?.applicant || '—'}</strong></div>
        <div><small>发明人</small><strong>{detailItem?.inventors || '—'}</strong></div>
        <div><small>其他低空技术标签</small><strong>{detailItem ? (detailItem.otherTags.length ? detailItem.otherTags.map((tag) => `${tag} ${catalogByCode.get(tag)?.minor ?? ''}`.trim()).join(' · ') : '无') : '—'}</strong></div>
        <div className="detailWide"><small>IPC 全部分类</small><strong>{detailItem ? (detailItem.ipcAll ? detailItem.ipcAll.split(';').map((item) => item.trim()).filter(Boolean).join(' · ') : '—') : '—'}</strong></div>
      </div>

      {detail.loading && <div className="detailLoading">专利详情分片读取中…</div>}
      {detail.error && <div className="detailError">
        <span>专利详情读取失败：{detail.error}</span>
        <button type="button" className="ghostButton" onClick={detail.reload}>重试</button>
      </div>}
      {detailItem && <>
        <div className="patentLongBlock"><small>摘要</small><p>{detailItem.abstract || '—'}</p></div>
        <div className="patentLongBlock"><small>主权项</small><p>{detailItem.claims || '—'}</p></div>
        <div className="patentReasonGrid">
          <div><small>低空识别依据</small><p className="evidenceText">{detailItem.evidence || '—'}</p></div>
          <div><small>分类理由</small><p className="evidenceText">{detailItem.reason || '—'}</p></div>
        </div>
      </>}
      <p className="modalFootnote">详情按需读取分片文件，仅展示源表已有字段；不包含申请人地址、统一社会信用代码与内部企业 ID。技术等级只使用「核心 / 支撑」，与企业侧样本分类无关。</p>
    </div>}
  </div>
}
