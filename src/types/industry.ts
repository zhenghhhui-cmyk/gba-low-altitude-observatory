export type CubeCaliber = 'broad' | 'exact'

export type CubeMajor = { code: string; name: string; color: string }
export type CubeMiddle = { code: string; name: string; majorCode: string }
export type CubeMinor = {
  code: string
  name: string
  majorCode: string
  majorName: string
  middleCode: string
  middleName: string
  isCore: boolean
  chain: string
  lateralSupport: boolean
  lateralType: string
  color: string
}

export type CaliberMeta = {
  label: string
  definition: string
  labeledInScope: number
  labeledCorpus: number
  averageLabelsPerLabeled: number | null
  linkedMinors: number
  note?: string
}

export type IndustryCube = {
  generatedAt: string
  source: { folder: string; files: string[]; taxonomy: string; chainMapping: string; note: string }
  years: number[]
  cities: string[]
  calibers: Record<CubeCaliber, CaliberMeta>
  taxonomy: {
    majors: CubeMajor[]
    middles: CubeMiddle[]
    minors: CubeMinor[]
    chainMinorCounts: Record<string, number>
    lateralMinorCount: number
  }
  segments: Array<{ key: string; name: string }>
  chains: string[]
  evidenceLevels: string[]
  layout: string[]
  cells: number[][]
  headline: {
    corpusEnterpriseCount: number
    inScopeEnterpriseCount: number
    excludedBefore2000: number
    labeledBroadCorpus: number
    labeledExactCorpus: number
    labeledBroadInScope: number
    labeledExactInScope: number
    broadCore: number
    broadNonCore: number
    broadBoth: number
    exactCore: number
    exactNonCore: number
    exactBoth: number
    lateralEnterprises: number
    exactEnterprises: number
    cityTotals: Record<string, { sample: number; broadLabeled: number; exactLabeled: number; broadCore: number }>
  }
  countingNote: string
}

export type CubeSlice = { city: string; from: number; to: number; caliber: CubeCaliber }
/** Annual view: paired charts, or only one of them. */
export type AnnualView = 'both' | 'add' | 'cum'
/** Five-dimension radar view: single city vs nine-city overlay. */
export type RadarView = 'single' | 'overlay'
export type Totals = Record<string, number>

export type CityScore = {
  city: string
  shortName: string
  raw: Record<string, number>
  scores: Record<string, number>
  composite: number
  rank: number
  grade: string
  sample: number
  labeled: number
}
