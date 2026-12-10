import type { BoundaryGeometry } from '../services/maps'
import type { BreakdownRow } from '../types/data'

const EARTH_RADIUS_KM = 6371.0088
const RAD = Math.PI / 180

/** Great-circle distance between two lon/lat points. */
export function distanceKm(a: [number, number], b: [number, number]): number {
  const deltaLat = (b[1] - a[1]) * RAD
  const deltaLng = (b[0] - a[0]) * RAD
  const h = Math.sin(deltaLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(deltaLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

export type CityLoad = { city: string; count: number }

/** Records per 100 km² — the comparable spatial intensity measure for units of very different size. */
export function densityPer100(count: number, areaKm2: number): number {
  return areaKm2 > 0 ? (count / areaKm2) * 100 : 0
}

/**
 * Enterprise barycentre: each city represented by its area-weighted centroid, weighted by its
 * record count. It is a description of where the sample sits, not a measured business location.
 */
export function weightedCentroid(loads: CityLoad[], geometry: BoundaryGeometry | null): [number, number] | null {
  if (!geometry) return null
  let total = 0
  let sumLng = 0
  let sumLat = 0
  for (const load of loads) {
    const city = geometry.cities[load.city]
    if (!city || load.count <= 0) continue
    total += load.count
    sumLng += city.centroid[0] * load.count
    sumLat += city.centroid[1] * load.count
  }
  if (total <= 0) return null
  return [sumLng / total, sumLat / total]
}

export type Concentration = { hhi: number; cr3: number; cr5: number; topShare: number }

/** Herfindahl index and concentration ratios across the nine cities (shares of the filtered sample). */
export function concentration(loads: CityLoad[]): Concentration {
  const total = loads.reduce((sum, item) => sum + item.count, 0)
  if (total <= 0) return { hhi: 0, cr3: 0, cr5: 0, topShare: 0 }
  const sorted = [...loads].sort((left, right) => right.count - left.count)
  const share = (value: number) => value / total
  return {
    hhi: loads.reduce((sum, item) => sum + share(item.count) ** 2, 0),
    cr3: sorted.slice(0, 3).reduce((sum, item) => sum + share(item.count), 0),
    cr5: sorted.slice(0, 5).reduce((sum, item) => sum + share(item.count), 0),
    topShare: share(sorted[0]?.count ?? 0),
  }
}

export type CentroidPoint = { year: number; count: number; point: [number, number] }

/**
 * Yearly enterprise barycentre from the filtered breakdown. Years with no records are skipped,
 * because an empty year has no centre and would otherwise plot at the map origin.
 */
export function annualCentroids(rows: BreakdownRow[], geometry: BoundaryGeometry | null): CentroidPoint[] {
  if (!geometry) return []
  const byYear = new Map<number, Map<string, number>>()
  for (const row of rows) {
    if (!row.count) continue
    const bucket = byYear.get(row.year) ?? new Map<string, number>()
    bucket.set(row.city, (bucket.get(row.city) ?? 0) + row.count)
    byYear.set(row.year, bucket)
  }
  const points: CentroidPoint[] = []
  for (const [year, bucket] of [...byYear.entries()].sort((left, right) => left[0] - right[0])) {
    const loads = [...bucket.entries()].map(([city, count]) => ({ city, count }))
    const point = weightedCentroid(loads, geometry)
    const count = loads.reduce((sum, item) => sum + item.count, 0)
    if (point && count > 0) points.push({ year, count, point })
  }
  return points
}

/** Distance in km from the earliest centroid to the last one. */
export function centroidShiftKm(points: CentroidPoint[]): number {
  if (points.length < 2) return 0
  return distanceKm(points[0].point, points[points.length - 1].point)
}

/** Cumulative displacement of each year's centroid from the first observed year. */
export function centroidOffsets(points: CentroidPoint[]): number[] {
  if (!points.length) return []
  return points.map((item) => distanceKm(points[0].point, item.point))
}

/** Distance of each city's centroid to a reference point, used for the distance-decay read-out. */
export function distanceToCentre(loads: CityLoad[], geometry: BoundaryGeometry | null): Array<CityLoad & { km: number }> {
  if (!geometry) return []
  const centre = weightedCentroid(loads, geometry)
  if (!centre) return []
  return loads.map((load) => {
    const city = geometry.cities[load.city]
    return { ...load, km: city ? distanceKm(centre, city.centroid) : Number.NaN }
  })
}
