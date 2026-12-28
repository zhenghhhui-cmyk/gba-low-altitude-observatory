import { useCallback, useEffect, useState } from 'react'
import type {
  AnnualPayload,
  CityAnnualPayload,
  CitySummaryPayload,
  CollaborationPayload,
  EnterprisePatentsPayload,
  EnterprisesPayload,
  InnovationData,
  OverviewPayload,
  PatentDetail,
  PatentDetailShard,
  PatentEnterprisesPayload,
  PatentPayload,
  TechnologyPayload,
} from '../types/innovation'

const BASE = '/data/innovation'

const files = {
  overview: 'overview.json',
  annual: 'annual.json',
  citySummary: 'city_summary.json',
  cityAnnual: 'city_annual.json',
  technology: 'technology.json',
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

const messageOf = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback)

/* ---- Main bundle (9 payloads, loaded once per session) ------------------- */

let pending: Promise<InnovationData> | null = null

/** Loads the main innovation payloads once per session; a failure is reported, never replaced with placeholders. */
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

type InnovationState = { data: InnovationData | null; error: string | null; loading: boolean }

export function useInnovationData(): InnovationState {
  const [state, setState] = useState<InnovationState>({ data: null, error: null, loading: true })
  useEffect(() => {
    let active = true
    loadInnovationData()
      .then((data) => { if (active) setState({ data, error: null, loading: false }) })
      .catch((error: unknown) => {
        if (!active) return
        setState({ data: null, error: messageOf(error, '创新产出数据读取失败'), loading: false })
      })
    return () => { active = false }
  }, [])
  return state
}

/* ---- Lazy: all-patent enterprises (2,094 rows) --------------------------- */

let patentEnterprisesMemo: Promise<PatentEnterprisesPayload> | null = null

export function loadPatentEnterprises(): Promise<PatentEnterprisesPayload> {
  if (!patentEnterprisesMemo) {
    patentEnterprisesMemo = readJson<PatentEnterprisesPayload>('patent_enterprises.json').catch((error: unknown) => {
      patentEnterprisesMemo = null
      throw error
    })
  }
  return patentEnterprisesMemo
}

type LazyState<T> = { data: T | null; loading: boolean; error: string | null; reload: () => void }

/** Fetches patent_enterprises.json only when `enabled` turns true (E 板块切换「全部有专利企业」时). */
export function usePatentEnterprises(enabled: boolean): LazyState<PatentEnterprisesPayload> {
  const [data, setData] = useState<PatentEnterprisesPayload | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const reload = useCallback(() => {
    setError(null)
    setAttempt((value) => value + 1)
  }, [])

  useEffect(() => {
    if (!enabled || data) return
    let active = true
    setLoading(true)
    setError(null)
    loadPatentEnterprises()
      .then((payload) => { if (active) { setData(payload); setLoading(false) } })
      .catch((reason: unknown) => {
        if (!active) return
        setError(messageOf(reason, '全部有专利企业数据读取失败'))
        setLoading(false)
      })
    return () => { active = false }
  }, [enabled, data, attempt])

  return { data, loading, error, reload }
}

/* ---- Lazy: patent detail shards (15 files × ≤ 1 MB) ---------------------- */

const shardMemo = new Map<string, Promise<Map<string, PatentDetail>>>()

function loadShard(shard: number): Promise<Map<string, PatentDetail>> {
  const key = String(shard).padStart(2, '0')
  let request = shardMemo.get(key)
  if (!request) {
    request = readJson<PatentDetailShard>(`patent_details/${key}.json`)
      .then((payload) => new Map(payload.items.map((item) => [item.id, item])))
      .catch((error: unknown) => {
        shardMemo.delete(key)
        throw error
      })
    shardMemo.set(key, request)
  }
  return request
}

export async function loadPatentDetail(shard: number, id: string): Promise<PatentDetail> {
  const map = await loadShard(shard)
  const item = map.get(id)
  if (!item) throw new Error(`详情分片 ${String(shard).padStart(2, '0')}.json 中未找到 ${id}`)
  return item
}

/** Loads one patent's detail from its shard; never fabricates content when the shard fails. */
export function usePatentDetail(id: string | null, shard: number | null): LazyState<PatentDetail> {
  const [detail, setDetail] = useState<PatentDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const reload = useCallback(() => {
    setError(null)
    setAttempt((value) => value + 1)
  }, [])

  useEffect(() => {
    if (!id || shard === null) {
      setDetail(null)
      setLoading(false)
      setError(null)
      return
    }
    let active = true
    setDetail((previous) => (previous?.id === id ? previous : null))
    setLoading(true)
    setError(null)
    loadPatentDetail(shard, id)
      .then((item) => { if (active) { setDetail(item); setLoading(false) } })
      .catch((reason: unknown) => {
        if (!active) return
        setDetail(null)
        setError(messageOf(reason, '专利详情读取失败'))
        setLoading(false)
      })
    return () => { active = false }
  }, [id, shard, attempt])

  return { data: detail, loading, error, reload }
}

export type {
  AnnualPayload,
  CityAnnualPayload,
  CitySummaryPayload,
  CollaborationPayload,
  EnterprisePatentsPayload,
  EnterprisesPayload,
  InnovationData,
  OverviewPayload,
  PatentEnterprisesPayload,
  PatentPayload,
  TechnologyPayload,
}
