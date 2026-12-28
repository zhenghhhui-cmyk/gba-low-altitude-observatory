import type { AnnualView, CubeCaliber, CubeSlice, IndustryCube } from '../../types/industry'

const COUNT = new Intl.NumberFormat('zh-CN')
const pct = (value: number) => `${(value * 100).toFixed(1)}%`

const ANNUAL_VIEWS: Array<{ key: AnnualView; label: string; hint: string }> = [
  { key: 'both', label: '并排对比', hint: '同一维度内左图逐年新增、右图累计总量，同屏对照' },
  { key: 'add', label: '仅逐年新增', hint: '只看按注册年份的当年新增企业数' },
  { key: 'cum', label: '仅累计总量', hint: '只看自切片起始年起累计的注册队列总量' },
]

type Props = {
  cube: IndustryCube
  slice: CubeSlice
  mode: AnnualView
  totals: Record<string, number>
  read: (totals: Record<string, number> | undefined, key: string) => number
  onChange: (patch: Partial<CubeSlice> & { mode?: AnnualView }) => void
  onReset: () => void
}

const PRESETS = [
  { label: '全期', from: 2000, to: 2025 },
  { label: '近十年', from: 2016, to: 2025 },
  { label: '近五年', from: 2021, to: 2025 },
  { label: '近三年', from: 2023, to: 2025 },
]

export function IndustrySliceBar({ cube, slice, mode, totals, read, onChange, onReset }: Props) {
  const caliberMeta = cube.calibers[slice.caliber]
  const labeled = read(totals, `${slice.caliber}.labeled`)
  const core = read(totals, `${slice.caliber}.core`)

  function updateYear(key: 'from' | 'to', value: string) {
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return
    const clamped = Math.max(2000, Math.min(2025, Math.trunc(parsed)))
    onChange(key === 'from' ? { from: Math.min(clamped, slice.to) } : { to: Math.max(clamped, slice.from) })
  }

  return (
    <div className="sliceBar" aria-label="产业结构切片筛选">
      <div className="sliceHeading">
        <span className="sliceIcon">◧</span>
        <div><strong>切片</strong><small>口径 × 城市 × 年份区间 · 全页联动</small></div>
      </div>
      <div className="sliceCaliber" role="group" aria-label="判定口径">
        {(['broad', 'exact'] as CubeCaliber[]).map((key) => (
          <button
            key={key}
            type="button"
            className={slice.caliber === key ? 'sliceCaliberButton active' : 'sliceCaliberButton'}
            onClick={() => onChange({ caliber: key })}
            title={cube.calibers[key].definition}
          >
            {cube.calibers[key].label}
            <small>{COUNT.format(cube.calibers[key].labeledInScope)} 家</small>
          </button>
        ))}
      </div>
      <div className="sliceField sliceModeField">
        <span>年度视图</span>
        <div className="sliceMode" role="group" aria-label="年度视图">
          {ANNUAL_VIEWS.map((view) => (
            <button
              key={view.key}
              type="button"
              className={mode === view.key ? 'sliceModeButton active' : 'sliceModeButton'}
              aria-pressed={mode === view.key}
              onClick={() => onChange({ mode: view.key })}
              title={view.hint}
            >{view.label}</button>
          ))}
        </div>
      </div>
      <label className="sliceField"><span>城市</span>
        <select value={slice.city} onChange={(event) => onChange({ city: event.target.value })}>
          <option value="all">九市合计</option>
          {cube.cities.map((city) => <option key={city} value={city}>{city}</option>)}
        </select>
      </label>
      <label className="sliceField"><span>注册年份</span>
        <span className="sliceYears">
          <input aria-label="起始年份" type="number" min={2000} max={2025} value={slice.from} onChange={(event) => updateYear('from', event.target.value)} />
          <i>—</i>
          <input aria-label="结束年份" type="number" min={2000} max={2025} value={slice.to} onChange={(event) => updateYear('to', event.target.value)} />
        </span>
      </label>
      <div className="slicePresets">
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            className={slice.from === preset.from && slice.to === preset.to ? 'slicePreset active' : 'slicePreset'}
            onClick={() => onChange({ from: preset.from, to: preset.to })}
          >{preset.label}</button>
        ))}
      </div>
      <div className="sliceReadout">
        <span>已分类 <b>{COUNT.format(labeled)}</b></span>
        <span>核心产业 <b>{COUNT.format(core)}</b>（{pct(labeled ? core / labeled : 0)}）</span>
        <span>{slice.from === slice.to ? `${slice.to} 年` : `${slice.from}—${slice.to}`}</span>
      </div>
      <button type="button" className="sliceReset" onClick={onReset} title="恢复九市合计、2000—2025、宽口径、并排对比">重置</button>
      <p className="sliceDefinition">{caliberMeta.definition}{caliberMeta.note ? ` ${caliberMeta.note}` : ''}</p>
    </div>
  )
}
