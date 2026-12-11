import { useEffect, useState } from 'react'
import type { CityScore, CubeCaliber, CubeSlice, IndustryCube, Totals } from '../types/industry'

const URL = '/data/industry_cube.json'

type State = { cube: IndustryCube | null; error: string | null; loading: boolean }

let pending: Promise<IndustryCube> | null = null

/** Loads the pre-aggregated cube once per session. */
export function loadIndustryCube(): Promise<IndustryCube> {
  if (!pending) {
    pending = fetch(URL, { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error(`产业结构切面数据读取失败（HTTP ${response.status}）`)
        return response.json() as Promise<IndustryCube>
      })
      .catch((error: unknown) => {
        pending = null
        throw error
      })
  }
  return pending
}

export function useIndustryCube(): State {
  const [state, setState] = useState<State>({ cube: null, error: null, loading: true })
  useEffect(() => {
    let active = true
    loadIndustryCube()
      .then((cube) => { if (active) setState({ cube, error: null, loading: false }) })
      .catch((error: unknown) => {
        if (!active) return
        setState({ cube: null, error: error instanceof Error ? error.message : '产业结构切面数据读取失败', loading: false })
      })
    return () => { active = false }
  }, [])
  return state
}

const EMPTY: Totals = {}

function indexOf(layout: string[]): Map<string, number> {
  return new Map(layout.map((key, position) => [key, position]))
}

function sumCells(cells: number[][], positions: number[]): Totals {
  const totals: Totals = {}
  for (const position of positions) {
    const cell = cells[position]
    for (let key = 0; key < cell.length; key += 1) totals[key] = (totals[key] ?? 0) + cell[key]
  }
  return totals
}

function positionsFor(cube: IndustryCube, slice: CubeSlice, cityFilter?: string): number[] {
  const yearStart = cube.years.indexOf(slice.from)
  const yearEnd = cube.years.indexOf(slice.to)
  const from = yearStart < 0 ? 0 : yearStart
  const to = yearEnd < 0 ? cube.years.length - 1 : yearEnd
  const positions: number[] = []
  cube.cities.forEach((city, cityIndex) => {
    if (cityFilter && city !== cityFilter) return
    if (!cityFilter && slice.city !== 'all' && city !== slice.city) return
    for (let year = from; year <= to; year += 1) positions.push(cityIndex * cube.years.length + year)
  })
  return positions
}

/**
 * Adds every city-year cell inside the slice. Cells are additive because an
 * enterprise belongs to exactly one city and one registration year, so the sum
 * equals a direct group-by over the same records — no browser-side de-duplication
 * of enterprises is needed or performed.
 */
export function sliceTotals(cube: IndustryCube, slice: CubeSlice): Totals {
  return sumCells(cube.cells, positionsFor(cube, slice))
}

export function cityTotals(cube: IndustryCube, slice: CubeSlice): Array<{ city: string; totals: Totals }> {
  return cube.cities.map((city) => ({ city, totals: sumCells(cube.cells, positionsFor(cube, slice, city)) }))
}

export function yearTotals(cube: IndustryCube, slice: CubeSlice): Array<{ year: number; totals: Totals }> {
  const yearStart = cube.years.indexOf(slice.from)
  const yearEnd = cube.years.indexOf(slice.to)
  const from = yearStart < 0 ? 0 : yearStart
  const to = yearEnd < 0 ? cube.years.length - 1 : yearEnd
  const rows: Array<{ year: number; totals: Totals }> = []
  const cityIndexes = cube.cities
    .map((city, index) => (slice.city === 'all' || city === slice.city ? index : -1))
    .filter((index) => index >= 0)
  for (let year = from; year <= to; year += 1) {
    const positions = cityIndexes.map((cityIndex) => cityIndex * cube.years.length + year)
    rows.push({ year: cube.years[year], totals: sumCells(cube.cells, positions) })
  }
  return rows
}

export function makeReader(cube: IndustryCube) {
  const index = indexOf(cube.layout)
  return (totals: Totals | undefined, key: string): number => {
    if (!totals) return 0
    const position = index.get(key)
    return position === undefined ? 0 : totals[position] ?? 0
  }
}

export function sumByPrefix(cube: IndustryCube, totals: Totals, prefix: string): number {
  const index = indexOf(cube.layout)
  let total = 0
  for (const [key, position] of index) {
    if (key.startsWith(prefix)) total += totals[position] ?? 0
  }
  return total
}

export const SCORE_DIMENSIONS = [
  {
    key: 'scale',
    label: '规模体量',
    short: '规模',
    hint: '研究期样本企业数，取对数后以九市最高值为 100，反映候选企业存量规模。',
  },
  {
    key: 'core',
    label: '核心集聚',
    short: '核心',
    hint: '核心产业企业占已分类企业比例，反映结构中的核心环节密度。',
  },
  {
    key: 'chain',
    label: '链条完整',
    short: '链条',
    hint: '上中下游覆盖度（命中链位数/3）与跨链位经营企业占比的均值。',
  },
  {
    key: 'manufacturing',
    label: '制造强度',
    short: '制造',
    hint: '低空制造业企业占已分类企业比例，反映制造环节权重。',
  },
  {
    key: 'momentum',
    label: '成长动能',
    short: '动能',
    hint: '所选区间最后五年注册企业占区间样本比例，反映新增密度。',
  },
] as const

export const SCORE_WEIGHTS: Record<string, number> = {
  scale: 0.2,
  core: 0.2,
  chain: 0.2,
  manufacturing: 0.2,
  momentum: 0.2,
}

function normalize(values: number[], logFirst = false): number[] {
  // Every dimension is expressed as a percentage of the strongest city (100),
  // so a city that is weakest on one dimension still keeps a readable shape on
  // the radar. Log scaling keeps the two dominant cities from flattening the
  // other seven on the size dimension.
  const transformed = logFirst ? values.map((value) => Math.log10(value + 1)) : values
  const max = Math.max(...transformed)
  if (!Number.isFinite(max) || max <= 0) return transformed.map(() => 0)
  return transformed.map((value) => Math.max(0, (value / max) * 100))
}

function gradeOf(score: number): string {
  if (score >= 85) return '领先'
  if (score >= 70) return '较强'
  if (score >= 55) return '中等'
  return '起步'
}

/**
 * Scores every city inside the same slice on five dimensions.
 *
 * The scores are relative positions among the nine cities (strongest 100), not
 * an absolute benchmark. The composite is an equal-weight mean; it is
 * a description of relative structure, not a ranking of economic output, which
 * this database cannot measure.
 */
export function cityScores(cube: IndustryCube, slice: CubeSlice): CityScore[] {
  const read = makeReader(cube)
  const caliber = slice.caliber
  const lastFiveStart = Math.max(slice.from, slice.to - 4)
  const rows = cube.cities.map((city) => {
    const totals = sliceTotals(cube, { ...slice, city })
    const labeled = read(totals, `${caliber}.labeled`)
    const sample = read(totals, 'sample')
    const recent = sliceTotals(cube, { ...slice, city, from: lastFiveStart, to: slice.to })
    const recentSample = read(recent, 'sample')
    const coveredChains = cube.chains.filter((chain) => read(totals, `${caliber}.chainPresence.${chain}`) > 0).length
    const multiChain = read(totals, `${caliber}.multiChain`)
    const manufacturing = caliber === 'strict'
      ? read(totals, 'strict.mainMajor.01')
      : read(totals, 'loose.majorPresence.01')
    return {
      city,
      shortName: city.replace('市', ''),
      sample,
      labeled,
      raw: {
        scale: sample,
        core: labeled ? read(totals, `${caliber}.core`) / labeled : 0,
        chain: labeled ? 0.5 * (coveredChains / 3) + 0.5 * (multiChain / labeled) : 0,
        manufacturing: labeled ? manufacturing / labeled : 0,
        momentum: sample ? recentSample / sample : 0,
      },
    }
  })
  const scores: Record<string, number[]> = {}
  for (const dimension of SCORE_DIMENSIONS) {
    scores[dimension.key] = normalize(rows.map((row) => row.raw[dimension.key]), dimension.key === 'scale')
  }
  const scored: CityScore[] = rows.map((row, index) => {
    const dimensionScores = Object.fromEntries(
      SCORE_DIMENSIONS.map((dimension) => [dimension.key, Math.round(scores[dimension.key][index] * 10) / 10]),
    )
    const composite = Math.round(
      SCORE_DIMENSIONS.reduce((sum, dimension) => sum + scores[dimension.key][index] * (SCORE_WEIGHTS[dimension.key] ?? 0), 0) * 10,
    ) / 10
    return { ...row, scores: dimensionScores, composite, rank: 0, grade: gradeOf(composite) }
  })
  const ranked = [...scored].sort((left, right) => right.composite - left.composite)
  ranked.forEach((row, index) => { row.rank = index + 1 })
  return scored
}

export const EMPTY_TOTALS = EMPTY

export type ScoreTrendPoint = { year: number; composite: number; scores: Record<string, number> }

/**
 * Composite trend for one city (or the nine-city mean) across the slice years.
 *
 * Each point is scored inside a rolling five-year window ending at that year, so
 * the five dimensions keep the same meaning as the snapshot radar: every window
 * is normalised across the nine cities, and 成长动能 keeps measuring the share
 * of the window's newest year. Without the window the momentum dimension would
 * be constant 1 for a single-year slice and the curve would be meaningless.
 */
export function cityScoreTrend(cube: IndustryCube, slice: CubeSlice, city: string): ScoreTrendPoint[] {
  const points: ScoreTrendPoint[] = []
  for (let year = slice.from; year <= slice.to; year += 1) {
    const window = { ...slice, city: 'all', from: Math.max(slice.from, year - 4), to: year }
    const rows = cityScores(cube, window)
    if (city === 'all') {
      const dimensionScores = Object.fromEntries(SCORE_DIMENSIONS.map((dimension) => {
        const mean = rows.reduce((sum, row) => sum + (row.scores[dimension.key] ?? 0), 0) / (rows.length || 1)
        return [dimension.key, Math.round(mean * 10) / 10]
      }))
      const composite = rows.reduce((sum, row) => sum + row.composite, 0) / (rows.length || 1)
      points.push({ year, composite: Math.round(composite * 10) / 10, scores: dimensionScores })
    } else {
      const row = rows.find((item) => item.city === city)
      points.push({ year, composite: row?.composite ?? 0, scores: row?.scores ?? {} })
    }
  }
  return points
}

export const SCORE_MAX = 100

export function pctOf(numerator: number, denominator: number): number {
  return denominator ? numerator / denominator : 0
}

export type { CubeCaliber }
