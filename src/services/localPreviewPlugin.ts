import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

type LocalEnterprise = {
  rowKey: number
  name: string
  city: string
  county: string
  year: number
  capitalTier: string
  capital10k: number | null
  status: string
  industry1: string
  industry2: string
  industry3: string
}

type LocalData = { records: LocalEnterprise[]; generatedAt: string }

const sortFields = new Set<keyof LocalEnterprise>([
  'name', 'city', 'county', 'year', 'capitalTier', 'capital10k', 'status', 'industry1', 'industry2', 'industry3',
])
const exportFields: Array<[keyof LocalEnterprise, string]> = [
  ['name', '企业名称'], ['city', '城市'], ['county', '区县'], ['year', '注册年份'],
  ['capitalTier', '注册资本梯队'], ['status', '当前登记状态'],
  ['industry1', '国民经济行业一级'], ['industry2', '国民经济行业二级'], ['industry3', '国民经济行业三级'],
]

function sendJson(response: ServerResponse, status: number, payload: unknown) {
  response.statusCode = status
  response.setHeader('content-type', 'application/json; charset=utf-8')
  response.setHeader('cache-control', 'no-store')
  response.end(JSON.stringify(payload))
}

function matches(record: LocalEnterprise, query: URLSearchParams) {
  const q = (query.get('q') ?? '').trim().toLocaleLowerCase()
  if (q && ![record.name, record.county, record.industry1, record.industry2, record.industry3].some((value) => value.toLocaleLowerCase().includes(q))) return false
  if (query.get('city') && query.get('city') !== record.city) return false
  const yearFrom = Number(query.get('yearFrom') || 2000)
  const yearTo = Number(query.get('yearTo') || 2025)
  if (record.year < yearFrom || record.year > yearTo) return false
  if (query.get('status') && query.get('status') !== record.status) return false
  if (query.get('capitalTier') && query.get('capitalTier') !== record.capitalTier) return false
  if (query.get('industry1') && query.get('industry1') !== record.industry1) return false
  return true
}

async function getData(): Promise<LocalData> {
  const file = resolve(process.cwd(), '.local-data', 'enterprise_master.json')
  const contents = await readFile(file, 'utf8')
  return JSON.parse(contents) as LocalData
}

function safeCsv(value: unknown) {
  let text = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}

function sortRecords(records: LocalEnterprise[], query: URLSearchParams) {
  const requested = query.get('sort') as keyof LocalEnterprise | null
  const field = requested && sortFields.has(requested) ? requested : 'year'
  const direction = query.get('direction') === 'asc' ? 1 : -1
  return records.sort((left, right) => {
    const a = left[field]
    const b = right[field]
    if (a === null) return b === null ? left.rowKey - right.rowKey : 1
    if (b === null) return -1
    if (typeof a === 'number' && typeof b === 'number') return (a - b) * direction
    return String(a).localeCompare(String(b), 'zh-CN') * direction || left.rowKey - right.rowKey
  })
}

export function localEnterprisePreview(): Plugin {
  return {
    name: 'local-enterprise-preview',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (request: IncomingMessage, response: ServerResponse, next) => {
        const url = new URL(request.url ?? '/', 'http://127.0.0.1')
        if (!['/__local/enterprises', '/__local/enterprises.csv'].includes(url.pathname)) return next()
        if (request.method !== 'GET') return sendJson(response, 405, { error: 'GET only' })
        try {
          const { records, generatedAt } = await getData()
          const filtered = sortRecords(records.filter((record) => matches(record, url.searchParams)), url.searchParams)
          if (url.pathname.endsWith('.csv')) {
            const lines = [exportFields.map(([, label]) => safeCsv(label)).join(',')]
            for (const record of filtered) lines.push(exportFields.map(([field]) => safeCsv(record[field])).join(','))
            response.statusCode = 200
            response.setHeader('content-type', 'text/csv; charset=utf-8')
            response.setHeader('content-disposition', 'attachment; filename="gba-enterprises-preview.csv"')
            response.setHeader('cache-control', 'no-store')
            return response.end(`\uFEFF${lines.join('\r\n')}`)
          }
          const page = Math.max(1, Number(url.searchParams.get('page') || 1))
          const pageSize = Math.min(100, Math.max(10, Number(url.searchParams.get('pageSize') || 25)))
          const start = (page - 1) * pageSize
          const items = filtered.slice(start, start + pageSize).map(({ rowKey, name, city, county, year, capitalTier, status, industry1, industry2, industry3 }) => ({
            rowKey, name, city, county, year, capitalTier, status, industry1, industry2, industry3,
          }))
          return sendJson(response, 200, { items, total: filtered.length, page, pageSize, generatedAt, mode: 'local-preview' })
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Local preview data could not be read.'
          return sendJson(response, 404, { error: message, hint: 'Run scripts/build_data.py before opening the local enterprise preview.' })
        }
      })
    },
  }
}
