import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import type { ObservatoryData } from '../types/data'

type DataState = { data: ObservatoryData | null; error: string | null; loading: boolean }
const DataContext = createContext<DataState>({ data: null, error: null, loading: true })

const files = {
  metadata: 'metadata.json',
  overview: 'overview.json',
  annual: 'annual_statistics.json',
  cities: 'city_statistics.json',
  industry: 'industry_statistics.json',
  chain: 'chain_statistics.json',
  methodology: 'methodology.json',
  quality: 'data_quality_report.json',
} as const

async function readJson<T>(filename: string): Promise<T> {
  const response = await fetch(`/data/${filename}`, { cache: 'no-store' })
  if (!response.ok) throw new Error(`Could not load ${filename} (${response.status})`)
  return response.json() as Promise<T>
}

export function DataProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<DataState>({ data: null, error: null, loading: true })
  useEffect(() => {
    let active = true
    Promise.all(Object.entries(files).map(async ([key, file]) => [key, await readJson(file)] as const))
      .then((entries) => {
        if (!active) return
        const parts = Object.fromEntries(entries) as Omit<ObservatoryData, 'metadata'> & { metadata: ObservatoryData['metadata'] }
        setState({ data: parts as ObservatoryData, error: null, loading: false })
      })
      .catch((error: unknown) => {
        if (!active) return
        setState({ data: null, error: error instanceof Error ? error.message : 'Data files could not be loaded.', loading: false })
      })
    return () => { active = false }
  }, [])

  const value = useMemo(() => state, [state])
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useObservatoryData() {
  return useContext(DataContext)
}
