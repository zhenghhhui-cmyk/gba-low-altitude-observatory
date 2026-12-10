import type { BreakdownRow, GlobalFilters, ObservatoryData } from '../types/data'

export const DEFAULT_FILTERS: GlobalFilters = {
  city: 'all',
  yearFrom: 2000,
  yearTo: 2025,
  industry1: 'all',
  status: 'all',
  capitalTier: 'all',
}

function parseBound(value: string | null, fallback: number) {
  if (value === null || value.trim() === '') return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.max(2000, Math.min(2025, Math.trunc(parsed))) : fallback
}

export function parseFilters(search: URLSearchParams): GlobalFilters {
  const from = parseBound(search.get('from'), DEFAULT_FILTERS.yearFrom)
  const to = parseBound(search.get('to'), DEFAULT_FILTERS.yearTo)
  return {
    city: search.get('city') || 'all',
    yearFrom: Math.min(from, to),
    yearTo: Math.max(from, to),
    industry1: search.get('industry') || 'all',
    status: search.get('status') || 'all',
    capitalTier: search.get('capital') || 'all',
  }
}

export function filterBreakdown(rows: BreakdownRow[], filters: GlobalFilters): BreakdownRow[] {
  return rows.filter((row) =>
    (filters.city === 'all' || row.city === filters.city)
    && row.year >= filters.yearFrom && row.year <= filters.yearTo
    && (filters.industry1 === 'all' || row.industry1 === filters.industry1)
    && (filters.status === 'all' || row.status === filters.status)
    && (filters.capitalTier === 'all' || row.capitalTier === filters.capitalTier),
  )
}

export function summarizeRows(rows: BreakdownRow[]) {
  const annual = new Map<number, number>()
  const cities = new Map<string, number>()
  const industries = new Map<string, number>()
  const statuses = new Map<string, number>()
  let total = 0
  for (const row of rows) {
    total += row.count
    annual.set(row.year, (annual.get(row.year) ?? 0) + row.count)
    cities.set(row.city, (cities.get(row.city) ?? 0) + row.count)
    industries.set(row.industry1, (industries.get(row.industry1) ?? 0) + row.count)
    statuses.set(row.status, (statuses.get(row.status) ?? 0) + row.count)
  }
  return { total, annual, cities, industries, statuses }
}

export function industryOptions(data: ObservatoryData | null) {
  return data?.industry.nationalEconomy.industry1?.map((item) => item.name) ?? []
}

export function formatCount(value: number | null | undefined) {
  return value == null ? '待接入' : new Intl.NumberFormat('zh-CN').format(value)
}
