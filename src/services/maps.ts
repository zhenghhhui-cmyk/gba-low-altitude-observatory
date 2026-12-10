import { useEffect, useState } from 'react'
import * as echarts from 'echarts/core'

export const BOUNDARY_MAP_NAME = 'gba-nine-city'

export type CityGeometry = {
  name: string
  adcode: string
  areaKm2: number
  centroid: [number, number]
  bbox: [number, number, number, number]
  polygons: number
}

export type BoundaryGeometry = {
  generatedAt: string
  crs: string
  cityCount: number
  totalAreaKm2: number
  areaTolerance: number
  cities: Record<string, CityGeometry>
  checks?: GeometryCheck[]
}

export type BoundaryState = { geometry: BoundaryGeometry | null; loading: boolean; error: string | null }

export type BoundarySource = {
  title: string
  provider: string
  obtainedVia: string
  crs: string
  license: string
  note: string
  areaCrossCheck: string
  features: string[]
  generatedAt: string
}

export type GeometryCheck = {
  city: string
  adcode: string
  areaKm2: number
  referenceAreaKm2: number
  deviation: number
  centroid: [number, number]
  polygons: number
}

export type BoundaryMeta = { source: BoundarySource; geometry: BoundaryGeometry & { checks?: GeometryCheck[] } }
export type BoundaryMetaState = { meta: BoundaryMeta | null; loading: boolean; error: string | null }

async function readJson<T>(url: string): Promise<T> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status})`)
  return response.json() as Promise<T>
}

let pending: Promise<BoundaryGeometry> | null = null

/** Loads the published boundary payload once and registers it as an ECharts map. */
export function loadBoundary(): Promise<BoundaryGeometry> {
  if (!pending) {
    pending = Promise.all([
      readJson<unknown>('/maps/gba-nine-cities.geojson'),
      readJson<BoundaryGeometry>('/maps/city_geometry.json'),
    ])
      .then(([geojson, geometry]) => {
        echarts.registerMap(BOUNDARY_MAP_NAME, geojson as Parameters<typeof echarts.registerMap>[1])
        return geometry
      })
      .catch((error: unknown) => {
        pending = null
        throw error
      })
  }
  return pending
}

export function useBoundary(): BoundaryState {
  const [state, setState] = useState<BoundaryState>({ geometry: null, loading: true, error: null })
  useEffect(() => {
    let active = true
    loadBoundary()
      .then((geometry) => { if (active) setState({ geometry, loading: false, error: null }) })
      .catch((error: unknown) => {
        if (!active) return
        setState({ geometry: null, loading: false, error: error instanceof Error ? error.message : '边界数据读取失败' })
      })
    return () => { active = false }
  }, [])
  return state
}

let metaPending: Promise<BoundaryMeta> | null = null

/** Provenance and area checks only — no geometry, so pages that merely cite the source stay light. */
export function loadBoundaryMeta(): Promise<BoundaryMeta> {
  if (!metaPending) {
    metaPending = Promise.all([
      readJson<BoundarySource>('/maps/sources.json'),
      readJson<BoundaryMeta['geometry']>('/maps/city_geometry.json'),
    ])
      .then(([source, geometry]) => ({ source, geometry }))
      .catch((error: unknown) => { metaPending = null; throw error })
  }
  return metaPending
}

export function useBoundaryMeta(): BoundaryMetaState {
  const [state, setState] = useState<BoundaryMetaState>({ meta: null, loading: true, error: null })
  useEffect(() => {
    let active = true
    loadBoundaryMeta()
      .then((meta) => { if (active) setState({ meta, loading: false, error: null }) })
      .catch((error: unknown) => {
        if (!active) return
        setState({ meta: null, loading: false, error: error instanceof Error ? error.message : '边界说明读取失败' })
      })
    return () => { active = false }
  }, [])
  return state
}
