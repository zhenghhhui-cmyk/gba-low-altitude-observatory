export type LevelKey = '核心' | '支撑'
export type PatentType = '发明申请' | '发明授权' | '实用新型'

export type SourceFile = {
  key: string
  fileName: string
  sheet: string
  rows: number
  bytes: number
  lastModified: string
}

export type YearRange = { startYear: number; endYear: number }

export type InnovationMeta = {
  module: string
  dataVersion: string
  scriptVersion: string
  generatedAt: string
  sourceFileLastModified: string
  studyPeriod: YearRange
  observedRange: { all: YearRange; low: YearRange }
  sourceFiles: SourceFile[]
  techRuleVersion: string
  identificationMethod: string
  verificationStatus: string
  countingNote: string
}

export type ScopeStat = {
  enterprises: number
  patentEnterprises: number
  allPatents: number
  allLinks: number
  lowPatents: number
  lowLinks: number
  lowEnterprises: number
  corePatents?: number
  supportPatents?: number
  coreLinks?: number
  supportLinks?: number
}

export type NonNineCity = {
  city: string
  enterprises: number
  lowEnterprises: number
  allPatentEnterprises: number
  lowPatents: number
  allPatents: number
}

export type NonNineScope = ScopeStat & { cities: NonNineCity[] }

export type OverviewScope = {
  primary: string
  cities: string[]
  nine: ScopeStat
  full: ScopeStat
  nonNine: NonNineScope
}

export type KpiSet = {
  lowPatents: number
  lowLinks: number
  corePatents: number
  supportPatents: number
  lowEnterprises: number
  allPatents: number
  allLinks: number
  patentEnterprises: number
}

export type OverviewKpis = { nine: KpiSet; full: KpiSet }

export type LevelComposition = {
  patent: { core: number; support: number }
  link: { core: number; support: number }
}

export type TypeComposition = {
  patent: { inventionApply: number; inventionGrant: number; utility: number; design: number }
  link: { inventionApply: number; inventionGrant: number; utility: number; design: number }
}

export type BinaryComposition = {
  patent: { yes: number; no: number }
  link: { yes: number; no: number }
}

export type Composition = {
  level: LevelComposition
  type: TypeComposition
  granted: BinaryComposition
  ipcHit: BinaryComposition
  major: { patent: Record<string, number>; link: Record<string, number> }
  allPatents: {
    patent: { inventionApply: number; inventionGrant: number; utility: number; design: number; total: number }
  }
}

export type OverviewPayload = {
  meta: InnovationMeta
  scope: OverviewScope
  kpis: OverviewKpis
  composition: Composition
  otherTags: { patents: number; labels: number; distinct: number }
  excluded: {
    bPendingLowLinks: number
    bPendingAllLinks: number
    techCPendingPatents: number
    notes: string[]
  }
}

export type AnnualRow = {
  year: number
  all: number
  allInventionApply: number
  allInventionGrant: number
  allInvention: number
  allUtility: number
  allDesign: number
  low: number
  core: number
  support: number
  inventionApply: number
  inventionGrant: number
  invention: number
  utility: number
  granted: number
  ipcHit: number
  cumulativeLow: number
  cumulativeAll: number
}

export type AnnualPayload = {
  meta: InnovationMeta
  scope: string
  years: AnnualRow[]
  observedRange: { all: YearRange; low: YearRange }
  notes: { all: string; low: string; scale: string; tail: string }
}

export type CitySummary = {
  city: string
  low: number
  core: number
  support: number
  inventionApply: number
  inventionGrant: number
  invention: number
  utility: number
  granted: number
  ipcHit: number
  links: number
  all: number
  lowEnterprises: number
  lowCoreEnterprises: number
  allEnterprises: number
  share: number
  lowShareOfAll: number
  allShare: number
}

export type CitySummaryPayload = {
  meta: InnovationMeta
  scope: string
  cities: CitySummary[]
  nonNine: { enterprises: number; lowPatents: number; allPatents: number; note: string }
  notes: { city: string; links: string }
}

export type CityAnnualRow = { year: number; all: number; low: number; core: number; support: number }

export type CityAnnualPayload = {
  meta: InnovationMeta
  scope: string
  years: number[]
  cities: Record<string, CityAnnualRow[]>
  notes: { all: string; low: string }
}

export type MajorTechRow = {
  name: string
  patent: number
  links: number
  core: number
  support: number
  share: number
}

export type MidTechRow = { name: string; major: string; patent: number; share: number }

export type MinorTechRow = {
  code: string
  name: string
  major: string
  mid: string
  patent: number
  core: number
  support: number
  links: number
  share: number
}

export type CatalogRow = { code: string; major: string; mid: string; minor: string }

export type OtherTagRow = { code: string; name: string; major: string; count: number }

export type OtherTagsPayload = { patents: number; labels: number; rows: OtherTagRow[]; note: string }

export type TechnologyPayload = {
  meta: InnovationMeta
  scope: string
  major: MajorTechRow[]
  mid: MidTechRow[]
  minor: MinorTechRow[]
  catalog: CatalogRow[]
  otherTags: OtherTagsPayload
  cityMajor: Record<string, Record<string, number>>
  notes: { main: string; cityMajor: string }
}

export type EnterpriseRecord = {
  name: string
  city: string
  nine: boolean
  regYear: number
  status: string
  scale: string
  industry: string
  four: string
  chain: string
  all: number
  low: number
  core: number
  support: number
  lowInvention: number
  lowUtility: number
  share: number
  firstYear: number
  lastYear: number
  bPending: number
}

export type AttrItem = { name: string; count: number }
export type AttrDistribution = { scale: AttrItem[]; status: AttrItem[]; four: AttrItem[]; chain: AttrItem[] }

export type AttributesPayload = {
  populations: { low: { label: string; count: number }; all: { label: string; count: number } }
  low: AttrDistribution
  all: AttrDistribution
  notes: { missing: string }
}

export type EnterprisesPayload = {
  meta: InnovationMeta
  scope: string
  count: number
  nineCount: number
  withCore: number
  sumLow: number
  sumAll: number
  enterprises: EnterpriseRecord[]
  attributes: AttributesPayload
  notes: { level: string; share: string; join: string }
}

export type PatentEnterpriseRecord = {
  name: string
  city: string
  nine: boolean
  regYear: number
  status: string
  scale: string
  industry: string
  four: string
  chain: string
  all: number
  invention: number
  utility: number
  design: number
  granted: number
  invGranted: number
  years: number
  firstYear: number
  lastYear: number
  bPending: number
}

export type PatentEnterprisesPayload = {
  meta: InnovationMeta
  scope: string
  count: number
  nineCount: number
  sumAll: number
  enterprises: PatentEnterpriseRecord[]
  notes: { level: string; usage: string }
}

export type EnterprisePatentsPayload = {
  meta: InnovationMeta
  count: number
  links: number
  byEnterprise: Record<string, string[]>
}

export type CityCombo = { city: string; patents: number }

export type EnterpriseEdge = {
  source: string
  target: string
  city: string
  patents: number
  firstYear: number
  lastYear: number
}

export type CollabPatent = {
  id: string
  name: string
  year: number
  city: string
  enterprises: string[]
  level?: LevelKey
}

export type CollabScope = {
  doublePatents: number
  extraLinks: number
  crossCityPatents: number
  sameCityPatents: number
  cityCombos: CityCombo[]
  enterpriseEdges: EnterpriseEdge[]
  patents: CollabPatent[]
  patentLevel: number
  linkLevel: number
}

export type CollaborationPayload = {
  meta: InnovationMeta
  low: CollabScope
  all: CollabScope
  notes: { scope: string; edge: string; noNetwork: string }
}

export type PatentRecord = {
  id: string
  name: string
  year: number
  type: PatentType
  level: LevelKey
  code: string
  city: string
  nine: boolean
  enterprises: string[]
  ipc: string
  granted: boolean
  ipcHit: boolean
  shard: number
}

export type PatentDetail = {
  id: string
  applyDate: string
  pubNo: string
  pubDate: string
  grantNo: string
  grantDate: string
  ipcAll: string
  applicant: string
  owner: string
  inventors: string
  abstract: string
  claims: string
  reason: string
  evidence: string
  otherTags: string[]
}

export type PatentDetailShard = { items: PatentDetail[] }

export type PatentPayload = {
  meta: InnovationMeta
  count: number
  nineCount: number
  catalog: CatalogRow[]
  patents: PatentRecord[]
  detail: { shards: number; path: string; itemCount: number }
}

/** Main bundle: 9 top-level payloads fetched on page load. */
export type InnovationData = {
  overview: OverviewPayload
  annual: AnnualPayload
  citySummary: CitySummaryPayload
  cityAnnual: CityAnnualPayload
  technology: TechnologyPayload
  enterprises: EnterprisesPayload
  enterprisePatents: EnterprisePatentsPayload
  collaboration: CollaborationPayload
  patents: PatentPayload
}
