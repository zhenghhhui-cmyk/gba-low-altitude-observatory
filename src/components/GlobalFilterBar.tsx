import { useSearchParams } from 'react-router'
import { useObservatoryData } from '../services/data'
import { DEFAULT_FILTERS, industryOptions, parseFilters } from '../services/filters'
import { CAPITAL_TIERS, CURRENT_STATUSES, CITIES } from '../utils/constants'

export function GlobalFilterBar() {
  const [params, setParams] = useSearchParams()
  const { data } = useObservatoryData()
  const filters = parseFilters(params)

  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (!value || value === 'all') next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  function updateYear(key: 'from' | 'to', value: string) {
    const number = Math.max(2000, Math.min(2025, Number(value) || (key === 'from' ? 2000 : 2025)))
    const other = key === 'from' ? filters.yearTo : filters.yearFrom
    const selected = key === 'from' ? Math.min(number, other) : Math.max(number, other)
    update(key, String(selected))
  }

  function clear() { setParams(new URLSearchParams(), { replace: true }) }

  return (
    <div className="globalFilters" aria-label="全局筛选">
      <div className="filterHeading"><span className="filterIcon">⌕</span><span>研究筛选</span></div>
      <label><span>城市</span><select value={filters.city} onChange={(event) => update('city', event.target.value)}><option value="all">九市合计</option>{CITIES.map((city) => <option key={city} value={city}>{city}</option>)}</select></label>
      <label><span>注册年份</span><div className="yearRange"><input aria-label="起始年份" type="number" min="2000" max="2025" value={filters.yearFrom} onChange={(event) => updateYear('from', event.target.value)} /><i>—</i><input aria-label="结束年份" type="number" min="2000" max="2025" value={filters.yearTo} onChange={(event) => updateYear('to', event.target.value)} /></div></label>
      <label><span>国民经济一级行业</span><select value={filters.industry1} onChange={(event) => update('industry', event.target.value)}><option value="all">全部行业</option>{industryOptions(data).map((item) => <option key={item}>{item}</option>)}</select></label>
      <label><span>当前登记状态</span><select value={filters.status} onChange={(event) => update('status', event.target.value)}><option value="all">全部状态</option>{CURRENT_STATUSES.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label><span>注册资本梯队</span><select value={filters.capitalTier} onChange={(event) => update('capital', event.target.value)}><option value="all">全部梯队</option>{CAPITAL_TIERS.map((item) => <option key={item}>{item}</option>)}</select></label>
      <button className="filterReset" onClick={clear} title="恢复2000–2025默认范围">重置</button>
      {filters.yearFrom === DEFAULT_FILTERS.yearFrom && filters.yearTo === DEFAULT_FILTERS.yearTo && <span className="filterPeriodHint">2000—2025</span>}
    </div>
  )
}
