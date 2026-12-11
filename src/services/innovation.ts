import { useEffect, useState } from 'react'
import type {
  AnnualPayload,
  CityAnnualPayload,
  CitySummaryPayload,
  CollaborationPayload,
  EnterprisePatentIndex,
  EnterprisePayload,
  InnovationData,
  OverviewPayload,
  PatentPayload,
  PatentTypePayload,
  ScreeningPayload,
  TechnologyDomainPayload,
} from '../types/innovation'

type State = { data: InnovationData | null; error: string | null; loading: boolean }

const BASE = '/data/innovation'

const files = {
  overview: 'overview.json',
  screening: 'screening.json',
  annual: 'annual.json',
  citySummary: 'city_summary.json',
  cityAnnual: 'city_annual.json',
  patentTypes: 'patent_types.json',
  domains: 'technology_domains.json',
  enterprises: 'enterprises.json',
  enterprisePatents: 'enterprise_patents.json',
  collaboration: 'collaboration.json',
  patents: 'patents.json',
} as const

async function readJson<T>(filename: string): Promise<T> {
  const response = await fetch(`${BASE}/${filename}`, { cache: 'no-store' })
  if (!response.ok) throw new Error(`${filename} 读取失败（HTTP ${response.status}）`)
  return response.json() as Promise<T>
}

let pending: Promise<InnovationData> | null = null

/** Loads the innovation payloads once per session; a failure is reported, never replaced with placeholders. */
export function loadInnovationData(): Promise<InnovationData> {
  if (!pending) {
    pending = Promise.all(Object.entries(files).map(async ([key, file]) => [key, await readJson(file)] as const))
      .then((entries) => Object.fromEntries(entries) as unknown as InnovationData)
      .catch((error: unknown) => {
        pending = null
        throw error
      })
  }
  return pending
}

export function useInnovationData(): State {
  const [state, setState] = useState<State>({ data: null, error: null, loading: true })
  useEffect(() => {
    let active = true
    loadInnovationData()
      .then((data) => { if (active) setState({ data, error: null, loading: false }) })
      .catch((error: unknown) => {
        if (!active) return
        setState({ data: null, error: error instanceof Error ? error.message : '创新产出数据读取失败', loading: false })
      })
    return () => { active = false }
  }, [])
  return state
}

export type {
  AnnualPayload,
  CityAnnualPayload,
  CitySummaryPayload,
  CollaborationPayload,
  EnterprisePatentIndex,
  EnterprisePayload,
  InnovationData,
  OverviewPayload,
  PatentPayload,
  PatentTypePayload,
  ScreeningPayload,
  TechnologyDomainPayload,
}
