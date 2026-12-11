export type CubeCaliber = 'strict' | 'loose'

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
    labeledStrictCorpus: number
    labeledLooseCorpus: number
    labeledStrictInScope: number
    labeledLooseInScope: number
    strictCore: number
    strictNonCore: number
    strictBoth: number
    looseCore: number
    looseNonCore: number
    looseBoth: number
    salesEnterprises: number
    lateralEnterprises: number
    strictConfidence: Record<string, number>
    cityTotals: Record<string, { sample: number; strictLabeled: number; looseLabeled: number; strictCore: number }>
    coreLooseDrift: number
    coreLooseDriftNote: string | null
  }
  countingNote: string
}

export type CubeSlice = { city: string; from: number; to: number; caliber: CubeCaliber }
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
