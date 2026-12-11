import type { CubeCaliber, CubeSlice, IndustryCube } from '../../types/industry'

const COUNT = new Intl.NumberFormat('zh-CN')
const pct = (value: number) => `${(value * 100).toFixed(1)}%`

type Props = {
  cube: IndustryCube
  slice: CubeSlice
  totals: Record<string, number>
  read: (totals: Record<string, number> | undefined, key: string) => number
  onChange: (patch: Partial<CubeSlice>) => void
  onReset: () => void
}

const PRESETS = [
  { label: '全期', from: 2000, to: 2025 },
  { label: '近十年', from: 2016, to: 2025 },
  { label: '近五年', from: 2021, to: 2025 },
  { label: '近三年', from: 2023, to: 2025 },
]

export function IndustrySliceBar({ cube, slice, totals, read, onChange, onReset }: Props) {
  const caliberMeta = cube.calibers[slice.caliber]
  const sample = read(totals, 'sample')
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
        {(['strict', 'loose'] as CubeCaliber[]).map((key) => (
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
        <span>样本 <b>{COUNT.format(sample)}</b></span>
        <span>有标签 <b>{COUNT.format(labeled)}</b>（{pct(sample ? labeled / sample : 0)}）</span>
        <span>核心产业 <b>{COUNT.format(core)}</b></span>
      </div>
      <button type="button" className="sliceReset" onClick={onReset} title="恢复九市合计、2000—2025、严格口径">重置</button>
      <p className="sliceDefinition">{caliberMeta.definition}{caliberMeta.note ? ` ${caliberMeta.note}` : ''}</p>
    </div>
  )
}
