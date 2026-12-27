import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Notice } from '../../components/Notice'
import { PageTitle } from '../../components/PageTitle'
import { useObservatoryData } from '../../services/data'
import { useFilteredStats } from '../../hooks/useFilteredStats'
import type { LocalEnterprise } from '../../types/data'
import { CAPITAL_TIERS, CITIES, CURRENT_STATUSES } from '../../utils/constants'

type LocalResponse = { items: LocalEnterprise[]; total: number; page: number; pageSize: number; error?: string }
type PublicResponse = { records: Array<Omit<LocalEnterprise, 'rowKey'>> }

const initialPage: LocalResponse = { items: [], total: 0, page: 1, pageSize: 25 }

export function EnterprisesPage() {
  const { data } = useObservatoryData()
  const { filters } = useFilteredStats()
  const [params, setParams] = useSearchParams()
  const [searchText, setSearchText] = useState(params.get('q') ?? '')
  const [result, setResult] = useState<LocalResponse>(initialPage)
  const [loading, setLoading] = useState(false)
  const [detail, setDetail] = useState<LocalEnterprise | null>(null)
  const [error, setError] = useState('')
  const isLocalPreview = import.meta.env.DEV
  const page = Math.max(1, Number(params.get('page') || 1))
  const pageSize = Math.min(100, Math.max(10, Number(params.get('pageSize') || 25)))
  const sort = params.get('sort') || 'year'
  const direction = params.get('direction') || 'desc'

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(patch)) {
      if (!value || value === 'all') next.delete(key)
      else next.set(key, value)
    }
    if (!('page' in patch)) next.delete('page')
    setParams(next, { replace: true })
  }

  useEffect(() => {
    if (!isLocalPreview && !data?.metadata.enterpriseListPublic) return
    let active = true
    setLoading(true)
    setError('')
    const current = new URLSearchParams(params)
    if (!current.has('city') && filters.city !== 'all') current.set('city', filters.city)
    if (!current.has('from')) current.set('from', String(filters.yearFrom))
    if (!current.has('to')) current.set('to', String(filters.yearTo))
    if (isLocalPreview) {
      const query = new URLSearchParams({
        q: current.get('q') ?? '', city: current.get('city') ?? 'all',
        yearFrom: current.get('from') ?? '2000', yearTo: current.get('to') ?? '2025',
        industry1: current.get('industry') ?? 'all', status: current.get('status') ?? 'all',
        capitalTier: current.get('capital') ?? 'all',
        page: String(page), pageSize: String(pageSize), sort, direction,
      })
      fetch(`/__local/enterprises?${query.toString()}`, { cache: 'no-store' })
        .then(async (response) => {
          const body = await response.json() as LocalResponse
          if (!response.ok) throw new Error(body.error ?? '本地预览数据不可用。')
          return body
        })
        .then((body) => { if (active) setResult(body) })
        .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : '读取本地企业数据失败。') })
        .finally(() => { if (active) setLoading(false) })
    } else {
      fetch('/data/enterprise_master.json', { cache: 'no-store' })
        .then(async (response) => {
          if (!response.ok) throw new Error('公开企业列表不可用。')
          return response.json() as Promise<PublicResponse>
        })
        .then((body) => {
          if (!active) return
          let rows = body.records.map((row, index) => ({ ...row, rowKey: index })) as LocalEnterprise[]
          const q = current.get('q')?.toLocaleLowerCase() ?? ''
          rows = rows.filter((row) => (!q || [row.name, row.city, row.county, row.industry1, row.industry2, row.industry3].some((value) => value.toLocaleLowerCase().includes(q)))
            && (!current.get('city') || current.get('city') === 'all' || row.city === current.get('city'))
            && row.year >= Number(current.get('from') ?? 2000) && row.year <= Number(current.get('to') ?? 2025)
            && (!current.get('status') || current.get('status') === 'all' || row.status === current.get('status'))
            && (!current.get('capital') || current.get('capital') === 'all' || row.capitalTier === current.get('capital'))
            && (!current.get('industry') || current.get('industry') === 'all' || row.industry1 === current.get('industry')))
          rows.sort((a, b) => {
            const av = a[sort as keyof LocalEnterprise]
            const bv = b[sort as keyof LocalEnterprise]
            const comparison = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av ?? '').localeCompare(String(bv ?? ''), 'zh-CN')
            return direction === 'asc' ? comparison : -comparison
          })
          const start = (page - 1) * pageSize
          setResult({ items: rows.slice(start, start + pageSize), total: rows.length, page, pageSize })
        })
        .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : '读取公开企业数据失败。') })
        .finally(() => { if (active) setLoading(false) })
    }
    return () => { active = false }
  }, [data?.metadata.enterpriseListPublic, direction, filters.city, filters.yearFrom, filters.yearTo, isLocalPreview, page, pageSize, params, sort])

  const totalPages = Math.max(1, Math.ceil(result.total / pageSize))
  const visibleFields = useMemo(() => [
    { key: 'name', label: '企业名称' }, { key: 'city', label: '城市' }, { key: 'county', label: '区县' },
    { key: 'year', label: '注册年份' }, { key: 'capitalTier', label: '注册资本梯队' }, { key: 'status', label: '当前状态' }, { key: 'industry1', label: '国民经济一级行业' },
  ] as const, [])

  async function exportCsv() {
    if (isLocalPreview) {
      const query = new URLSearchParams({
        q: params.get('q') ?? '', city: params.get('city') ?? 'all', yearFrom: params.get('from') ?? '2000', yearTo: params.get('to') ?? '2025',
        industry1: params.get('industry') ?? 'all', status: params.get('status') ?? 'all', capitalTier: params.get('capital') ?? 'all',
      })
      const response = await fetch(`/__local/enterprises.csv?${query.toString()}`)
      if (!response.ok) { setError('CSV 导出失败。'); return }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'gba-enterprise-preview.csv'
      anchor.click()
      URL.revokeObjectURL(url)
      return
    }
    const rows = result.items
    const headers = ['企业名称', '城市', '区县', '注册年份', '注册资本梯队', '当前状态', '国民经济一级行业']
    const values = rows.map((row) => [row.name, row.city, row.county, String(row.year), row.capitalTier, row.status, row.industry1])
    const csv = `\uFEFF${[headers, ...values].map((line) => line.map((value) => `"${value.replaceAll('"', '""')}"`).join(',')).join('\r\n')}`
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'gba-enterprises.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  function sortBy(field: string) {
    const nextDirection = sort === field && direction === 'desc' ? 'asc' : 'desc'
    update({ sort: field, direction: nextDirection })
  }

  const releaseDisabled = !isLocalPreview && !data?.metadata.enterpriseListPublic
  const currentFrom = params.get('from') ?? '2000'
  const currentTo = params.get('to') ?? '2025'

  return <div className="analysisPage">
    <PageTitle kicker="05 / ENTERPRISE REGISTER" title="企业数据库检索" description="组合检索九市企业候选记录。默认仅提供本机开发预览；线上企业明细列表需要经字段公开审核后单独启用。" tag={isLocalPreview ? '本地预览' : '公开审核门控'} />
    {releaseDisabled
      ? <Notice tone="warning" title="线上企业明细尚未公开">当前部署只含聚合数据，企业名单未随 GitHub 或 Netlify 发布。请先完成公开字段审核，再使用显式开关生成名单。</Notice>
      : <Notice tone="info" title={isLocalPreview ? '本地开发预览' : '公开列表已启用'}>{isLocalPreview ? '此列表由本机数据处理脚本生成，不会包含统一信用代码、法定代表人、精确地址、经营范围、电话或邮箱。' : '当前公开名单只包含经过脚本白名单筛选的基本字段。'}</Notice>}
    <div className="enterpriseToolbar">
      <label className="enterpriseSearch"><span>企业名称或行业关键词</span><div><input value={searchText} onChange={(event) => setSearchText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') update({ q: searchText || null }) }} placeholder="搜索企业名称、区县或行业" /><button onClick={() => update({ q: searchText || null })}>搜索</button></div></label>
      <button className="outlineButton" onClick={() => { setSearchText(''); update({ q: null }) }}>清除关键词</button>
      <button className="primaryButton smallButton" onClick={() => void exportCsv()} disabled={releaseDisabled || result.total === 0}>导出当前结果 CSV</button>
    </div>
    <div className="enterpriseFilters">
      <label><span>城市</span><select value={params.get('city') ?? filters.city} onChange={(event) => update({ city: event.target.value })}><option value="all">九市合计</option>{CITIES.map((city) => <option value={city} key={city}>{city}</option>)}</select></label>
      <label><span>起始年</span><input type="number" min="2000" max="2025" value={currentFrom} onChange={(event) => update({ from: event.target.value })} /></label>
      <label><span>结束年</span><input type="number" min="2000" max="2025" value={currentTo} onChange={(event) => update({ to: event.target.value })} /></label>
      <label><span>国民经济一级行业</span><select value={params.get('industry') ?? filters.industry1} onChange={(event) => update({ industry: event.target.value })}><option value="all">全部行业</option>{data?.industry.nationalEconomy.industry1.map((item) => <option key={item.name}>{item.name}</option>)}</select></label>
      <label><span>核心属性 / 产业链</span><select disabled value="企业级不公开"><option>企业级不公开</option></select></label>
      <label><span>注册资本梯队</span><select value={params.get('capital') ?? filters.capitalTier} onChange={(event) => update({ capital: event.target.value })}><option value="all">全部梯队</option>{CAPITAL_TIERS.map((tier) => <option key={tier}>{tier}</option>)}</select></label>
      <label><span>当前存续状态</span><select value={params.get('status') ?? filters.status} onChange={(event) => update({ status: event.target.value })}><option value="all">全部状态</option>{CURRENT_STATUSES.map((status) => <option key={status}>{status}</option>)}</select></label>
      <label><span>统计口径企业规模</span><select disabled value="未划型（缺同年指标）"><option>未划型（缺同年指标）</option></select></label>
    </div>
    <div className="enterpriseResultBar"><span>当前结果 <strong>{loading ? '…' : result.total.toLocaleString('zh-CN')}</strong> 条</span><label>每页 <select value={pageSize} onChange={(event) => update({ pageSize: event.target.value })}><option value="25">25</option><option value="50">50</option><option value="100">100</option></select></label><small>排序：点击表头切换</small></div>
    {error && <div className="inlineError">{error}{isLocalPreview && <span>；运行数据构建脚本后重试。</span>}</div>}
    <div className="enterpriseTableWrap"><table className="dataTable enterpriseTable"><thead><tr>{visibleFields.map((field) => <th key={field.key}><button onClick={() => sortBy(field.key)}>{field.label}<span>{sort === field.key ? (direction === 'asc' ? ' ↑' : ' ↓') : ' ↕'}</span></button></th>)}</tr></thead><tbody>
      {releaseDisabled ? <tr><td colSpan={visibleFields.length} className="emptyTableCell">公开字段审核完成后，企业记录将在此显示。</td></tr>
        : loading ? <tr><td colSpan={visibleFields.length} className="emptyTableCell">正在读取筛选结果…</td></tr>
          : result.items.length === 0 ? <tr><td colSpan={visibleFields.length} className="emptyTableCell">当前条件下没有企业记录。</td></tr>
            : result.items.map((row) => <tr key={row.rowKey} onClick={() => setDetail(row)} className="clickableRow">{visibleFields.map((field) => <td key={field.key}>{field.key === 'name' ? <strong>{row[field.key]}</strong> : row[field.key]}</td>)}</tr>)}
    </tbody></table></div>
    <div className="pagination"><span>第 {result.total ? page : 0} / {result.total ? totalPages : 0} 页</span><div><button disabled={page <= 1 || loading || releaseDisabled} onClick={() => update({ page: String(page - 1) })}>上一页</button><button disabled={page >= totalPages || loading || releaseDisabled} onClick={() => update({ page: String(page + 1) })}>下一页</button></div></div>
    {detail && <div className="modalBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetail(null) }}><section className="enterpriseModal" role="dialog" aria-modal="true" aria-labelledby="enterprise-detail-title"><button className="modalClose" onClick={() => setDetail(null)} aria-label="关闭详情">×</button><span className="eyebrow">ENTERPRISE RECORD · LOCAL SAFE FIELDS</span><h2 id="enterprise-detail-title">{detail.name}</h2><div className="detailGrid"><div><small>城市 / 区县</small><strong>{detail.city} · {detail.county || '未提供'}</strong></div><div><small>注册年份</small><strong>{detail.year}</strong></div><div><small>注册资本梯队</small><strong>{detail.capitalTier}</strong></div><div><small>当前登记状态</small><strong>{detail.status}</strong></div><div><small>国民经济行业</small><strong>{[detail.industry1, detail.industry2, detail.industry3].filter(Boolean).join(' / ') || '未提供'}</strong></div><div><small>统计口径企业规模</small><strong>未划型（缺同年指标）</strong></div><div><small>国标业态 / 小类</small><strong>企业级标签不公开</strong></div><div><small>产业链位置</small><strong>仅公开汇总口径</strong></div></div><p className="modalFootnote">详情仅显示当前允许在本地预览的字段。统一社会信用代码、法定代表人、精确地址和经营范围不在此页提供；企业—小类标签与核心属性只以汇总形式发布在「产业结构」页，不随企业记录返回。</p></section></div>}
  </div>
}
