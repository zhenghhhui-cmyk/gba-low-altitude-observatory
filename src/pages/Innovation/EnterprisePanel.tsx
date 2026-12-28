import { useEffect, useMemo, useState } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { Notice } from '../../components/Notice'
import { usePatentEnterprises } from '../../services/innovation'
import type { AttrDistribution, EnterprisesPayload, PatentEnterpriseRecord, PatentRecord } from '../../types/innovation'
import { COLORS } from '../../utils/constants'
import { COUNT, NINE_CITIES, pct } from './shared'

const PAGE_SIZE = 10

type LowMetric = 'low' | 'core' | 'all'
type AllMetric = 'all' | 'invention' | 'granted' | 'utility'
type AttrField = keyof AttrDistribution

const LOW_METRICS: Array<{ key: LowMetric; label: string }> = [
  { key: 'low', label: '低空相关专利（关联级）' },
  { key: 'core', label: '核心低空技术' },
  { key: 'all', label: '全部专利' },
]
const ALL_METRICS: Array<{ key: AllMetric; label: string }> = [
  { key: 'all', label: '全部专利' },
  { key: 'invention', label: '发明专利' },
  { key: 'granted', label: '已授权' },
  { key: 'utility', label: '实用新型' },
]
const ATTR_FIELDS: Array<{ key: AttrField; label: string }> = [
  { key: 'scale', label: '企业规模' },
  { key: 'status', label: '经营状态' },
  { key: 'four', label: '四大产业分类' },
  { key: 'chain', label: '产业链环节' },
]
const ATTR_COLORS = ['#1687E8', '#0B9F92', '#8B70D6', '#E7973D', '#5B8DEF', '#D96B8A', '#6FA36F', '#B08A5A']
const MISSING_NAMES = new Set(['未标注', '待判定'])

type Props = {
  enterprises: EnterprisesPayload
  byEnterprise: Record<string, string[]>
  patentMap: Map<string, PatentRecord>
  cityFilter: string
  onClearCity: () => void
  onOpenPatent: (id: string) => void
  allPatentCounts: { nine: number; full: number }
}

export function EnterprisePanel({ enterprises, byEnterprise, patentMap, cityFilter, onClearCity, onOpenPatent, allPatentCounts }: Props) {
  const [mode, setMode] = useState<'low' | 'all'>('low')
  const [topN, setTopN] = useState<10 | 20>(10)
  const [lowMetric, setLowMetric] = useState<LowMetric>('low')
  const [allMetric, setAllMetric] = useState<AllMetric>('all')
  const [query, setQuery] = useState('')
  const [city, setCity] = useState('all')
  const [scale, setScale] = useState('all')
  const [page, setPage] = useState(0)
  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [attrPopulation, setAttrPopulation] = useState<'low' | 'all'>('low')

  const allRequest = usePatentEnterprises(mode === 'all')
  const effectiveCity = cityFilter !== 'all' ? cityFilter : city

  useEffect(() => {
    setSelectedName(null)
    setPage(0)
    setScale('all')
    setQuery('')
  }, [mode])

  const lowNineRows = useMemo(() => enterprises.enterprises.filter((row) => row.nine), [enterprises])
  const allNineRows = useMemo<PatentEnterpriseRecord[]>(() => (allRequest.data?.enterprises ?? []).filter((row) => row.nine), [allRequest.data])

  const lowRows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase()
    return lowNineRows.filter((row) => {
      if (needle && !row.name.toLocaleLowerCase().includes(needle)) return false
      if (effectiveCity !== 'all' && row.city !== effectiveCity) return false
      if (scale !== 'all' && row.scale !== scale) return false
      return true
    }).sort((left, right) => right[lowMetric] - left[lowMetric] || right.low - left.low)
  }, [lowNineRows, query, effectiveCity, scale, lowMetric])

  const allRows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase()
    return allNineRows.filter((row) => {
      if (needle && !row.name.toLocaleLowerCase().includes(needle)) return false
      if (effectiveCity !== 'all' && row.city !== effectiveCity) return false
      if (scale !== 'all' && row.scale !== scale) return false
      return true
    }).sort((left, right) => right[allMetric] - left[allMetric] || right.all - left.all)
  }, [allNineRows, query, effectiveCity, scale, allMetric])

  const activeRows = mode === 'low' ? lowRows : allRows
  const pageCount = Math.max(1, Math.ceil(activeRows.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const visibleLow = lowRows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)
  const visibleAll = allRows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)

  const rankEntries = useMemo(() => {
    if (mode === 'low') {
      return [...lowRows]
        .sort((left, right) => right[lowMetric] - left[lowMetric] || right.low - left.low)
        .slice(0, topN)
        .map((row) => ({ name: row.name, city: row.city, value: row[lowMetric], extra: `低空相关 ${COUNT.format(row.low)} · 核心 ${COUNT.format(row.core)} · 全部 ${COUNT.format(row.all)}` }))
    }
    return [...allRows]
      .sort((left, right) => right[allMetric] - left[allMetric] || right.all - left.all)
      .slice(0, topN)
      .map((row) => ({ name: row.name, city: row.city, value: row[allMetric], extra: `全部 ${COUNT.format(row.all)} · 发明 ${COUNT.format(row.invention)} · 已授权 ${COUNT.format(row.granted)}` }))
  }, [mode, lowRows, allRows, lowMetric, allMetric, topN])

  const metricLabel = mode === 'low'
    ? LOW_METRICS.find((item) => item.key === lowMetric)?.label ?? ''
    : ALL_METRICS.find((item) => item.key === allMetric)?.label ?? ''

  const rankOption: EChartsOption = useMemo(() => {
    const ordered = rankEntries
    return {
      grid: { left: 8, right: 58, top: 8, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: 'rgba(16,38,58,.94)',
        borderWidth: 0,
        textStyle: { color: '#E6EFF5', fontSize: 10 },
        formatter: (params: any) => {
          const entry = ordered[params?.[0]?.dataIndex]
          if (!entry) return ''
          return `<b>${entry.name}</b><br/>${entry.city} · ${metricLabel}：${COUNT.format(entry.value)}<br/><span style="color:#9FC3D8">${entry.extra}</span>`
        },
      },
      xAxis: { type: 'value', axisLabel: { color: '#607080', fontSize: 8 }, splitLine: { lineStyle: { color: '#E8EDF2' } } },
      yAxis: {
        type: 'category', inverse: true,
        data: ordered.map((entry) => entry.name),
        axisLabel: { color: '#607080', fontSize: 8, width: 190, overflow: 'truncate' },
        axisLine: { show: false }, axisTick: { show: false },
      },
      series: [{
        type: 'bar', barMaxWidth: 14,
        data: ordered.map((entry) => ({
          value: entry.value,
          itemStyle: {
            color: COLORS.cities[NINE_CITIES.indexOf(entry.city)] ?? '#1687E8',
            borderRadius: [0, 4, 4, 0],
          },
        })),
        label: { show: true, position: 'right', color: '#607080', fontSize: 8, formatter: (params: any) => COUNT.format(Number(params.value)) },
      }],
    }
  }, [rankEntries, metricLabel])

  /* ---- low-city attribute distribution (nine-city rows, 641) -------------- */
  const lowNineAttributes = useMemo<AttrDistribution>(() => {
    const build = (field: AttrField) => {
      const source = enterprises.attributes.low[field]
      const counts = new Map<string, number>()
      for (const row of lowNineRows) counts.set(row[field], (counts.get(row[field]) ?? 0) + 1)
      const names = [...source.map((item) => item.name)]
      for (const name of counts.keys()) if (!names.includes(name)) names.push(name)
      return names.map((name) => ({ name, count: counts.get(name) ?? 0 }))
    }
    return { scale: build('scale'), status: build('status'), four: build('four'), chain: build('chain') }
  }, [enterprises, lowNineRows])

  const attrDist = attrPopulation === 'low' ? lowNineAttributes : enterprises.attributes.all
  const attrTotal = attrPopulation === 'low' ? enterprises.nineCount : enterprises.attributes.populations.all.count

  const scaleOptions = mode === 'low' ? enterprises.attributes.low.scale.map((item) => item.name) : enterprises.attributes.all.scale.map((item) => item.name)
  const selectedLow = mode === 'low' && selectedName ? enterprises.enterprises.find((row) => row.name === selectedName) ?? null : null
  const selectedAll = mode === 'all' && selectedName ? allRequest.data?.enterprises.find((row) => row.name === selectedName) ?? null : null
  const selectedLowPatents = useMemo(() => {
    if (!selectedName) return [] as PatentRecord[]
    const ids = byEnterprise[selectedName] ?? []
    return ids.map((id) => patentMap.get(id)).filter((item): item is PatentRecord => Boolean(item))
  }, [selectedName, byEnterprise, patentMap])

  const onFilter = (apply: () => void) => { apply(); setPage(0) }
  const resetFilters = () => {
    setQuery(''); setCity('all'); setScale('all'); setPage(0)
    if (cityFilter !== 'all') onClearCity()
  }

  const renderMiniPatents = (name: string) => {
    const ids = byEnterprise[name] ?? []
    const items = selectedName === name ? selectedLowPatents : ids.map((id) => patentMap.get(id)).filter((item): item is PatentRecord => Boolean(item))
    if (items.length === 0) return <p className="inlineDataNote">该企业不在 643 家有低空技术专利企业名单内，或当前数据中没有关联低空专利。</p>
    return <>
      <ul className="patentMiniList">
        {items.slice(0, 30).map((item) => (
          <li key={item.id}>
            <button type="button" className="patentMiniButton" onClick={() => onOpenPatent(item.id)} title="在 G 板块查看该专利详情">
              <span className={`levelTag ${item.level === '核心' ? 'levelCore' : 'levelSupport'}`}>{item.level}</span>
              <span className="patentMiniName">{item.name}</span>
              <span className="patentMiniMeta">{item.year} · {item.type} · {item.city}</span>
            </button>
          </li>
        ))}
      </ul>
      {items.length > 30 && <p className="inlineDataNote">仅显示前 30 件，共 {COUNT.format(items.length)} 件；可在 G 板块按企业名称检索全部。</p>}
    </>
  }

  return <div className="enterprisePanel">
    <div className="enterpriseScopeBar">
      <div className="metricSwitch">
        <button type="button" aria-pressed={mode === 'low'} className={mode === 'low' ? 'selected' : ''} onClick={() => setMode('low')}>有低空专利企业 · 九市 {COUNT.format(enterprises.nineCount)}</button>
        <button type="button" aria-pressed={mode === 'all'} className={mode === 'all' ? 'selected' : ''} onClick={() => setMode('all')}>全部有专利企业 · 九市 {COUNT.format(allPatentCounts.nine)}</button>
      </div>
      <p className="inlineDataNote">
        {mode === 'low'
          ? `当前为九市主口径：${COUNT.format(enterprises.nineCount)} 家有低空技术专利企业；全量 ${COUNT.format(enterprises.count)} 家，另有非九市 ${enterprises.count - enterprises.nineCount} 家（杭州、合肥）不进入九市排行与列表。`
          : `当前为九市主口径：${COUNT.format(allPatentCounts.nine)} 家拥有专利的企业；全量 ${COUNT.format(allPatentCounts.full)} 家，另有非九市 ${allPatentCounts.full - allPatentCounts.nine} 家不进入九市排行与列表。`}
      </p>
    </div>

    {mode === 'all' && allRequest.loading && <div className="dataPending"><span className="pendingMark">…</span><div><strong>正在按需加载全部有专利企业（2,094 家）</strong><p>该文件较大（约 1 MB），仅在切换到本视图时读取。</p></div></div>}
    {mode === 'all' && allRequest.error && <Notice tone="warning" title="全部有专利企业数据读取失败">
      {allRequest.error}。页面不会显示占位数值。
      <button type="button" className="ghostButton" onClick={allRequest.reload}>重试加载</button>
    </Notice>}

    <div className="chartCard enterpriseRankCard">
      <header className="chartCardHeader">
        <div>
          <div className="eyebrow">LEADING INNOVATIVE ENTERPRISES</div>
          <h2>{mode === 'low' ? '低空技术专利企业排行' : '全部专利企业排行'}</h2>
          <p className="chartCardNote">
            {mode === 'low'
              ? `九市 ${COUNT.format(enterprises.nineCount)} 家有低空技术专利企业，按关联级（企业—专利关联）排序；同一件共同申请专利在各关联企业分别计数。${effectiveCity === 'all' ? '' : ` 当前城市：${effectiveCity}。`}`
              : `九市 ${COUNT.format(allPatentCounts.nine)} 家有专利企业，按企业全部专利（关联级）排序；数据按需加载。${effectiveCity === 'all' ? '' : ` 当前城市：${effectiveCity}。`}`}
          </p>
        </div>
        <div className="rankHeaderActions">
          <div className="metricSwitch">
            {(mode === 'low' ? LOW_METRICS : ALL_METRICS).map((item) => {
              const active = mode === 'low' ? lowMetric === item.key : allMetric === item.key
              return <button key={item.key} type="button" aria-pressed={active} className={active ? 'selected' : ''} onClick={() => mode === 'low' ? setLowMetric(item.key as LowMetric) : setAllMetric(item.key as AllMetric)}>{item.label}</button>
            })}
          </div>
          <div className="metricSwitch">
            {([10, 20] as const).map((value) => <button key={value} type="button" aria-pressed={topN === value} className={topN === value ? 'selected' : ''} onClick={() => setTopN(value)}>Top {value}</button>)}
          </div>
        </div>
      </header>
      {mode === 'all' && (allRequest.loading || allRequest.error || !allRequest.data)
        ? <div className="emptyRecords">{allRequest.loading ? '全部有专利企业排行载入中…' : allRequest.error ? '排行数据读取失败，未生成图表。' : '暂无数据'}</div>
        : rankEntries.length === 0
          ? <div className="emptyRecords">No matched records — 当前筛选组合没有企业。</div>
          : <Chart option={rankOption} className={`enterpriseRankChart ${topN === 20 ? 'rankTall' : ''}`} ariaLabel={`${mode === 'low' ? '低空技术专利企业' : '全部专利企业'} Top ${topN} 排行`} />}
    </div>

    <div className="chartCard enterpriseDbCard">
      <header className="chartCardHeader">
        <div>
          <div className="eyebrow">ENTERPRISE INNOVATION DATABASE</div>
          <h2>{mode === 'low' ? '低空技术专利企业数据库' : '全部有专利企业数据库'}</h2>
          <p className="chartCardNote">
            {mode === 'low'
              ? '九市有低空技术专利企业；点击企业行查看企业属性与关联低空专利明细，点击专利可在 G 板块打开详情。'
              : '九市拥有专利企业（按需加载）；点击企业行查看企业层汇总。'}
          </p>
        </div>
      </header>
      <div className="taxonomyControls wrapControls">
        <label className="taxonomySearch"><span>企业名称检索</span><input value={query} onChange={(event) => onFilter(() => setQuery(event.target.value))} placeholder="输入企业名称片段" /></label>
        <label><span>所属城市</span><select value={effectiveCity} onChange={(event) => onFilter(() => { setCity(event.target.value); if (cityFilter !== 'all') onClearCity() })}>
          <option value="all">九市合计</option>
          {NINE_CITIES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select></label>
        <label><span>企业规模</span><select value={scale} onChange={(event) => onFilter(() => setScale(event.target.value))}>
          <option value="all">全部规模</option>
          {scaleOptions.map((item) => <option key={item} value={item}>{item}</option>)}
        </select></label>
        <label><span>排序依据</span><select value={mode === 'low' ? lowMetric : allMetric} onChange={(event) => onFilter(() => mode === 'low' ? setLowMetric(event.target.value as LowMetric) : setAllMetric(event.target.value as AllMetric))}>
          {(mode === 'low' ? LOW_METRICS : ALL_METRICS).map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </select></label>
      </div>
      <div className="patentToolbar">
        <span>{mode === 'low' ? '低空技术专利企业' : '全部有专利企业'} · 命中 <b>{COUNT.format(activeRows.length)}</b> 家{effectiveCity !== 'all' ? ` · ${effectiveCity}` : ''} · 第 {safePage + 1} / {pageCount} 页</span>
        <button type="button" className="ghostButton" onClick={resetFilters}>重置筛选</button>
      </div>

      {mode === 'low' && (lowRows.length === 0
        ? <div className="emptyRecords">No matched records — 当前筛选组合没有企业记录。</div>
        : <div className="taxonomyTableWrap"><table className="dataTable enterpriseTable"><thead><tr>
          <th>企业</th><th>城市</th><th>注册年份</th><th>规模</th><th>状态</th><th>低空相关专利</th><th>核心</th><th>支撑</th><th>全部专利</th><th>低空占比</th>
        </tr></thead><tbody>{visibleLow.map((row) => <tr key={row.name} className={row.name === selectedName ? 'rowSelected' : ''} onClick={() => setSelectedName(row.name === selectedName ? null : row.name)}>
          <td><strong>{row.name}</strong></td><td>{row.city}</td><td>{row.regYear}</td><td>{row.scale}</td><td>{row.status}</td>
          <td><b className="numA">{COUNT.format(row.low)}</b></td><td>{COUNT.format(row.core)}</td><td>{COUNT.format(row.support)}</td>
          <td>{COUNT.format(row.all)}</td><td>{pct(row.share)}</td>
        </tr>)}</tbody></table></div>)}

      {mode === 'all' && (allRequest.loading
        ? <div className="emptyRecords">全部有专利企业数据库载入中…</div>
        : allRequest.error
          ? <div className="emptyRecords">全部有专利企业数据读取失败，未生成表格。</div>
          : allRows.length === 0
            ? <div className="emptyRecords">No matched records — 当前筛选组合没有企业记录。</div>
            : <div className="taxonomyTableWrap"><table className="dataTable enterpriseTable enterpriseTableWide"><thead><tr>
              <th>企业</th><th>城市</th><th>注册年份</th><th>规模</th><th>状态</th><th>全部专利</th><th>发明</th><th>实用新型</th><th>外观设计</th><th>已授权</th><th>发明授权</th><th>覆盖年份</th>
            </tr></thead><tbody>{visibleAll.map((row) => <tr key={row.name} className={row.name === selectedName ? 'rowSelected' : ''} onClick={() => setSelectedName(row.name === selectedName ? null : row.name)}>
              <td><strong>{row.name}</strong></td><td>{row.city}</td><td>{row.regYear}</td><td>{row.scale}</td><td>{row.status}</td>
              <td><b className="numA">{COUNT.format(row.all)}</b></td><td>{COUNT.format(row.invention)}</td><td>{COUNT.format(row.utility)}</td><td>{COUNT.format(row.design)}</td>
              <td>{COUNT.format(row.granted)}</td><td>{COUNT.format(row.invGranted)}</td><td>{row.firstYear}–{row.lastYear}</td>
            </tr>)}</tbody></table></div>)}

      {activeRows.length > PAGE_SIZE && <div className="pager">
        <button type="button" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>上一页</button>
        <span>{safePage + 1} / {pageCount}</span>
        <button type="button" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>下一页</button>
      </div>}

      {selectedLow && <div className="enterprisePatents">
        <div className="patentDetailHead">
          <div><span className="eyebrow">ENTERPRISE PROFILE · 关联级</span><h3>{selectedLow.name}</h3></div>
          <button type="button" className="ghostButton" onClick={() => setSelectedName(null)}>关闭</button>
        </div>
        <div className="detailGrid">
          <div><small>所属城市</small><strong>{selectedLow.city}</strong></div>
          <div><small>注册年份 / 经营状态</small><strong>{selectedLow.regYear} · {selectedLow.status}</strong></div>
          <div><small>企业规模</small><strong>{selectedLow.scale}</strong></div>
          <div><small>一级行业</small><strong>{selectedLow.industry}</strong></div>
          <div><small>四大产业分类</small><strong>{selectedLow.four}</strong></div>
          <div><small>产业链环节</small><strong>{selectedLow.chain}</strong></div>
          <div><small>低空相关专利（关联级）</small><strong>{COUNT.format(selectedLow.low)}</strong></div>
          <div><small>核心 / 支撑（关联级）</small><strong>核心 {COUNT.format(selectedLow.core)} · 支撑 {COUNT.format(selectedLow.support)}</strong></div>
          <div><small>低空发明 / 实用新型</small><strong>{COUNT.format(selectedLow.lowInvention)} / {COUNT.format(selectedLow.lowUtility)}</strong></div>
          <div><small>全部专利（关联级）</small><strong>{COUNT.format(selectedLow.all)}</strong></div>
          <div><small>低空占比（低空 ÷ 全部）</small><strong>{pct(selectedLow.share)}</strong></div>
          <div><small>低空专利申请年份</small><strong>{selectedLow.firstYear}–{selectedLow.lastYear}</strong></div>
        </div>
        <p className="inlineDataNote">低空相关专利数按企业—专利关联（关联级）计数，共同申请专利会在各关联企业分别计数；B 类待复核低空专利 {selectedLow.bPending} 条未计入。点击下方专利可在 G 板块打开详情。</p>
        {renderMiniPatents(selectedLow.name)}
      </div>}

      {selectedAll && <div className="enterprisePatents">
        <div className="patentDetailHead">
          <div><span className="eyebrow">ENTERPRISE PROFILE · 全部专利</span><h3>{selectedAll.name}</h3></div>
          <button type="button" className="ghostButton" onClick={() => setSelectedName(null)}>关闭</button>
        </div>
        <div className="detailGrid">
          <div><small>所属城市</small><strong>{selectedAll.city}</strong></div>
          <div><small>注册年份 / 经营状态</small><strong>{selectedAll.regYear} · {selectedAll.status}</strong></div>
          <div><small>企业规模</small><strong>{selectedAll.scale}</strong></div>
          <div><small>一级行业</small><strong>{selectedAll.industry}</strong></div>
          <div><small>四大产业分类</small><strong>{selectedAll.four}</strong></div>
          <div><small>产业链环节</small><strong>{selectedAll.chain}</strong></div>
          <div><small>全部专利（关联级）</small><strong>{COUNT.format(selectedAll.all)}</strong></div>
          <div><small>发明 / 实用新型 / 外观设计</small><strong>{COUNT.format(selectedAll.invention)} / {COUNT.format(selectedAll.utility)} / {COUNT.format(selectedAll.design)}</strong></div>
          <div><small>已授权 / 发明授权</small><strong>{COUNT.format(selectedAll.granted)} / {COUNT.format(selectedAll.invGranted)}</strong></div>
          <div><small>专利覆盖年份 / 年数</small><strong>{selectedAll.firstYear}–{selectedAll.lastYear} · {selectedAll.years} 年</strong></div>
          <div><small>B 类待复核（未计入）</small><strong>{COUNT.format(selectedAll.bPending)}</strong></div>
        </div>
        <p className="inlineDataNote">全部专利企业表为关联级企业层汇总；低空技术专利明细仅在「有低空专利企业」或 G 板块提供。{selectedAll.bPending > 0 ? 'B 类待复核条目未计入全部专利合计。' : ''}</p>
        {byEnterprise[selectedAll.name]?.length ? renderMiniPatents(selectedAll.name) : <p className="inlineDataNote">该企业不在 643 家有低空技术专利企业名单内。</p>}
      </div>}
    </div>

    <ChartCard
      title="企业属性分布（缺失值单列）"
      eyebrow="ENTERPRISE ATTRIBUTES"
      note="企业规模缺失（源表“-”）单列为「未标注」；四大产业分类与产业链环节缺失（源表“待判定”）单列为「待判定」，均排在末尾，不与有效类别合并。"
      action={<div className="metricSwitch">
        <button type="button" aria-pressed={attrPopulation === 'low'} className={attrPopulation === 'low' ? 'selected' : ''} onClick={() => setAttrPopulation('low')}>有低空专利企业 · 九市 {COUNT.format(enterprises.nineCount)}</button>
        <button type="button" aria-pressed={attrPopulation === 'all'} className={attrPopulation === 'all' ? 'selected' : ''} onClick={() => setAttrPopulation('all')}>全部企业 · 全量 {COUNT.format(enterprises.attributes.populations.all.count)}</button>
      </div>}
      className="attrCard"
    >
      <p className="inlineDataNote">
        {attrPopulation === 'low'
          ? `统计口径：九市 ${COUNT.format(enterprises.nineCount)} 家有低空技术专利企业（全量 643 家含非九市 2 家；此处按九市主口径剔除）。`
          : `统计口径：全部企业 ${COUNT.format(enterprises.attributes.populations.all.count)} 家（全量口径，含非九市 7 家；九市为 15,735 家）。该分布不随城市联动。`}
      </p>
      <div className="attrGrid">
        {ATTR_FIELDS.map((field) => {
          const items = attrDist[field.key]
          return <div className="attrBlock" key={field.key}>
            <div className="attrBlockHead"><strong>{field.label}</strong><span>合计 {COUNT.format(attrTotal)} 家</span></div>
            <div className="attrStackBar" role="img" aria-label={`${field.label}构成`}>
              {items.filter((item) => item.count > 0).map((item) => (
                <i key={item.name} title={`${item.name} ${COUNT.format(item.count)} 家 · ${pct(item.count / Math.max(attrTotal, 1))}`} style={{ width: `${(item.count / Math.max(attrTotal, 1)) * 100}%`, background: MISSING_NAMES.has(item.name) ? '#C3CCD4' : ATTR_COLORS[items.indexOf(item) % ATTR_COLORS.length] }} />
              ))}
            </div>
            <ul className="attrLegend">
              {items.map((item, index) => <li key={item.name} className={MISSING_NAMES.has(item.name) ? 'attrMissing' : ''}>
                <i style={{ background: MISSING_NAMES.has(item.name) ? '#C3CCD4' : ATTR_COLORS[index % ATTR_COLORS.length] }} />
                <span>{item.name}{MISSING_NAMES.has(item.name) && <em>缺失单列</em>}</span>
                <b>{COUNT.format(item.count)}</b>
                <small>{pct(item.count / Math.max(attrTotal, 1))}</small>
              </li>)}
            </ul>
          </div>
        })}
      </div>
    </ChartCard>
  </div>
}
