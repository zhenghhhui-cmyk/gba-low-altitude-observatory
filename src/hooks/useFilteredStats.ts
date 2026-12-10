import { useSearchParams } from 'react-router'
import { useObservatoryData } from '../services/data'
import { filterBreakdown, parseFilters, summarizeRows } from '../services/filters'

export function useFilteredStats() {
  const { data, loading, error } = useObservatoryData()
  const [params] = useSearchParams()
  const filters = parseFilters(params)
  const rows = data ? filterBreakdown(data.annual.breakdown, filters) : []
  const summary = summarizeRows(rows)
  const annualYears = Array.from({ length: filters.yearTo - filters.yearFrom + 1 }, (_, index) => filters.yearFrom + index)
  const annualValues = annualYears.map((year) => summary.annual.get(year) ?? 0)
  const cityEntries = data
    ? data.cities.cityOrder.map((city) => ({ city, count: summary.cities.get(city) ?? 0 })).sort((left, right) => right.count - left.count)
    : []
  const activeCount = rows.reduce((sum, row) => sum + (['存续', '在业', '开业', '正常'].includes(row.status) ? row.count : 0), 0)
  return { data, loading, error, filters, rows, summary, annualYears, annualValues, cityEntries, activeCount, params }
}
