export type IndustryNode = {
  code: string
  name: string
  majorCode?: string
  middleCode?: string
  majorName?: string
  middleName?: string
  isCore?: boolean
  chain?: string
  lateralSupport?: boolean
  lateralType?: string
  color?: string
  enterpriseCount?: number | null
  enterpriseCategoryPairs?: number | null
  shareOfMajorCategoryPairs?: number | null
  shareOfLabeled?: number | null
}

export type LabelCoverage = {
  labeledEnterprises: number
  pendingEnterprises: number
  coverage: number
  links: number
  linkedMinors: number
  catalogMinors: number
  averageLabelsPerLabeled: number | null
  confidence: Record<string, number> | null
  /** Official-exact subset (官方精确对应) published as an alias of the exact caliber. */
  looseLabeledEnterprises?: number
  looseCoverage?: number
}

export type ExcludedInScope = {
  count: number
  breakdown: Array<{ reason: string; label: string; count: number }>
}

export type ClassificationMeta = {
  available: boolean
  source: string | null
  sourceFolder: string | null
  standard: string | null
  standardReference: string
  ruleBasis: string
  confidenceMeaning: string
  labelCoverage: LabelCoverage | null
  countingNote: string
}

export type BreakdownRow = {
  year: number
  city: string
  industry1: string
  status: string
  capitalTier: string
  count: number
}

export type IndustryMetric = { name: string; count: number; share: number }

export type CityStat = {
  name: string
  shortName: string
  count: number
  share: number
  annual: Record<string, number>
  currentStatus: Record<string, number>
  capitalTiers: Record<string, number>
  nationalIndustry: Record<string, IndustryMetric[]>
}

export type ObservatoryData = {
  metadata: {
    generatedAt: string
    sourceFileName: string
    sourceFileLastModified: string
    sourceRecordCount: number
    studyPeriod: { startYear: number; endYear: number }
    studyPeriodCount?: number
    rawStudyPeriodCount?: number
    excludedInScope?: ExcludedInScope
    classificationSource?: string
    classificationSourceFolder?: string
    cityCount: number
    aggregateOnly: boolean
    enterpriseListPublic: boolean
    taxonomyAssignmentsAvailable: boolean
    officialSizeClassificationAvailable: boolean
    mapBoundaryAvailable: boolean
    evidenceLabel: string
  }
  overview: {
    sourceRecordCount: number
    studyPeriodCount: number
    rawStudyPeriodCount?: number
    excludedInScope?: ExcludedInScope
    currentActiveCount: number
    currentStatusDistribution: Record<string, number>
    cityCoverage: number
    cityCount: Record<string, number>
    annualCount: Record<string, number>
    capitalTiers: Array<{ label: string; count: number; share: number }>
    officialSize: { determinedCount: number; undeterminedCount: number; coverage: number; reason: string }
    lowAltitudeTaxonomy: { majorCount: number; middleCount: number; minorCount: number; assignmentCoverage: number | null }
    coreCount: number | null
    nonCoreCount: number | null
    chainCounts: Record<string, number | null>
    dataMeaning: string
  }
  annual: {
    years: Array<{ year: number; count: number; cumulativeSampleRecords: number; yearOverYearGrowth: number | null }>
    byCity: Record<string, Array<{ year: number; count: number }>>
    breakdown: BreakdownRow[]
    meaning: string
  }
  cities: { cities: CityStat[]; cityOrder: string[]; byYear: Record<string, Record<string, number>>; studyPeriodCount: number }
  industry: {
    taxonomy: { available: boolean; source: string | null; major: IndustryNode[]; middle: IndustryNode[]; minor: IndustryNode[]; validation: Record<string, unknown> }
    taxonomyAssignmentsAvailable: boolean
    taxonomyStatus: { status: string; reason: string | null; taxonomySource: string | null }
    classification: ClassificationMeta
    major: IndustryNode[]
    middle: IndustryNode[]
    minor: IndustryNode[]
    core: { enterpriseCount: number | null; coverage: number | null; shareOfLabeled?: number | null }
    nonCore: { enterpriseCount: number | null; coverage: number | null; shareOfLabeled?: number | null }
    annualMajor: Record<string, Array<{ year: number; count: number }>> | null
    cityMajor: Record<string, Record<string, number>> | null
    annualLabeled: Array<{ year: number; labeled: number; total: number }> | null
    annualCore: Record<'core' | 'nonCore' | 'both', Array<{ year: number; count: number }>> | null
    annualChain: Record<string, Array<{ year: number; count: number }>> | null
    cityYearLabeled: Record<string, Array<{ year: number; labeled: number; total: number }>> | null
    nationalEconomy: Record<string, IndustryMetric[]>
    note: string
  }
  chain: {
    mappingAvailable: boolean
    associationDataAvailable: boolean
    segments: Array<{ name: string; key?: string; minorCount: number; enterpriseCount: number | null; mainEnterpriseCount?: number | null; presenceEnterpriseCount?: number | null; share?: number | null; shareOfLabeled?: number | null; looseEnterpriseCount?: number | null }>
    byCity: Record<string, Record<string, number>> | null
    annual: unknown
    note: string
  }
  methodology: Record<string, string>
  quality: {
    sourceFileName: string
    sourceLastModified: string
    sourceRows: number
    inStudyPeriodRows: number
    hardErrors: string[]
    warnings: string[]
    publishAllowed: boolean
  }
}

export type GlobalFilters = {
  city: string
  yearFrom: number
  yearTo: number
  industry1: string
  status: string
  capitalTier: string
}

export type LocalEnterprise = {
  rowKey: number
  name: string
  city: string
  county: string
  year: number
  capitalTier: string
  status: string
  industry1: string
  industry2: string
  industry3: string
}
