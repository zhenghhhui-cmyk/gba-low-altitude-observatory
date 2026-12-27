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
    /** Subject-attribute group maps keyed by their Chinese label (2025 snapshot). */
    broadSize: Record<string, number>
    exactSize: Record<string, number>
    broadInsured: Record<string, number>
    exactInsured: Record<string, number>
    broadAge: Record<string, number>
    exactAge: Record<string, number>
    broadStatus: Record<string, number>
    exactStatus: Record<string, number>
    lifecycleSummary: Record<CubeCaliber, LifecycleSummary>
  }
  lifecycle: IndustryLifecycle
  countingNote: string
}

export type CubeSlice = { city: string; from: number; to: number; caliber: CubeCaliber }
/** Annual view: paired charts, or only one of them. */
export type AnnualView = 'both' | 'add' | 'cum'
/** Five-dimension radar view: single city vs nine-city overlay. */
export type RadarView = 'single' | 'overlay'
/** F1-A subject-size view: provider size label vs insured-persons proxy. */
export type ScaleView = 'size' | 'insured'
export type Totals = Record<string, number>

/** Exit records (registration-date resolvable) for one caliber; see scripts/build_industry_cube.py. */
export type LifecycleCaliber = {
  withExitDate: number
  nonActive: number
  withoutExitDate: number
  exitsByYear: Record<string, Record<string, number>>
  exitsByCity: Record<string, Record<string, Record<string, number>>>
  durationByYear: Array<{ years: number; count: number }>
  durationByCity: Record<string, Array<{ years: number; count: number }>>
}

export type IndustryLifecycle = {
  baseDate: string
  exitTypes: string[]
  byCaliber: Record<CubeCaliber, LifecycleCaliber>
  note: string
}

export type LifecycleSummary = { withExitDate: number; nonActive: number; withoutExitDate: number }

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
