export type TierKey = 'A' | 'B' | 'C'

export type InnovationMeta = {
  module: string
  sourceFileName: string
  dataVersion: string
  scriptVersion: string
  generatedAt: string
  sourceFileLastModified: string
  studyPeriod: { startYear: number; endYear: number }
  observedRange: { startYear: number; endYear: number }
  countingNote: string
}

export type InnovationKpis = {
  mainSamplePatents: number
  rawKeywordHits: number
  extendedOrIpcAdded: number
  screenedCandidates: number
  highConfidence: number
  potentiallyRelevant: number
  technicalCandidates: number
  productDesigns: number
  enterprises: number
  enterprisePatentLinks: number
  crossCityPatents: number
  ipcB64uCandidates: number
  inventionCandidates: number
  utilityCandidates: number
  cityDedupSum: number
}

export type InnovationTier = {
  key: TierKey
  name: string
  nameZh: string
  count: number
  types: Record<string, number>
  inConservativeCount: boolean
  definition: string
}

export type OverviewPayload = {
  meta: InnovationMeta
  kpis: InnovationKpis
  tiers: InnovationTier[]
  counters: { regionUnique: number; cityDedupSum: number; crossCityPatents: number; cityOvercount: number }
  observedRange: { startYear: number; endYear: number }
  preObservedNote: string
}

export type KeywordHit = {
  keyword: string
  source: string
  patents: number
  title: number | null
  abstract: number | null
  claims: number | null
}

export type ScreeningRule = { item: string; rule: string; note: string }

export type ScreeningPayload = {
  meta: InnovationMeta
  tiers: InnovationTier[]
  matches: { rawKeywordHits: number; extendedOrIpcAdded: number; screenedCandidates: number; ipcB64uCandidates: number }
  keywords: KeywordHit[]
  rules: ScreeningRule[]
  multiLabelWarning: string
}

export type AnnualRow = {
  year: number
  candidates: number
  a: number
  b: number
  c: number
  invention: number
  utility: number
  design: number
  cumulativeA: number
}

export type AnnualPayload = {
  meta: InnovationMeta
  years: AnnualRow[]
  observedRange: { startYear: number; endYear: number }
  preObservedNote: string
  annualSource: string
}

export type CitySummary = {
  city: string
  candidates: number
  a: number
  b: number
  c: number
  enterprises: number
  links: number
  invention: number
  utility: number
  design: number
}

export type CitySummaryPayload = {
  meta: InnovationMeta
  regionTotal: number
  cityDedupSum: number
  crossCityPatents: number
  cities: CitySummary[]
  zeroNote: string
}

export type CityAnnualRow = { year: number; candidates: number; a: number; b: number; c: number }
export type CityAnnualPayload = { meta: InnovationMeta; cities: Record<string, CityAnnualRow[]> }

export type PatentTypeTier = { key: TierKey; nameZh: string; rows: Array<{ type: string; count: number; share: number }> }
export type PatentTypePayload = { meta: InnovationMeta; tiers: PatentTypeTier[]; totals: { 发明: number; 实用新型: number; 外观设计: number } }

export type TechnologyDomain = { name: string; all: number; a: number; b: number; share: number; note: string }
export type TechnologyDomainPayload = {
  meta: InnovationMeta
  domains: TechnologyDomain[]
  overlapSum: number
  multiLabel: boolean
  note: string
}

export type EnterpriseRecord = {
  name: string
  city: string
  registrationYear: number
  candidates: number
  links: number
  a: number
  b: number
  c: number
}

export type EnterprisePayload = {
  meta: InnovationMeta
  enterprises: EnterpriseRecord[]
  count: number
  sumCandidates: number
  sumLinks: number
  note: string
}

export type EnterprisePatentIndex = { meta: InnovationMeta; byEnterprise: Record<string, string[]> }

export type EnterpriseEdge = {
  source: string
  target: string
  sourceCity: string
  targetCity: string
  patents: number
  firstYear: number
  lastYear: number
  sameCity: boolean
}

export type CityEdge = { source: string; target: string; patents: number; firstYear: number; lastYear: number }

export type CrossCityPatent = { id: string; name: string; year: number; tier: TierKey; cities: string[]; enterprises: string[] }

export type CollaborationPayload = {
  meta: InnovationMeta
  enterpriseEdges: EnterpriseEdge[]
  cityEdges: CityEdge[]
  crossCityPatents: CrossCityPatent[]
  summary: { enterpriseEdges: number; cityEdges: number; crossCityPatents: number; intraCityEdges: number; linkedEnterprises: number }
  note: string
}

export type PatentRecord = {
  id: string
  applicationNo: string
  name: string
  year: number
  type: string
  tier: TierKey
  ipcPrimary: string
  ipcAll: string
  keywords: string[]
  hitFields: string[]
  reason: string
  evidence: string
  cities: string[]
  enterprises: string[]
  themes: string[]
  coapplied: boolean
  coApplicants: number
  hasGrant: boolean
  reviewStatus: string
}

export type PatentPayload = { meta: InnovationMeta; count: number; patents: PatentRecord[]; excludedFields: string }

export type InnovationData = {
  overview: OverviewPayload
  screening: ScreeningPayload
  annual: AnnualPayload
  citySummary: CitySummaryPayload
  cityAnnual: CityAnnualPayload
  patentTypes: PatentTypePayload
  domains: TechnologyDomainPayload
  enterprises: EnterprisePayload
  enterprisePatents: EnterprisePatentIndex
  collaboration: CollaborationPayload
  patents: PatentPayload
}
