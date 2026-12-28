import type { LevelKey, PatentType } from '../../types/innovation'

export const COUNT = new Intl.NumberFormat('zh-CN')

export const pct = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`

/** Short city names used inside the innovation payloads (no 市 suffix). */
export const NINE_CITIES = ['广州', '深圳', '珠海', '佛山', '东莞', '中山', '惠州', '江门', '肇庆']

export const fullCityName = (short: string) => (short.endsWith('市') ? short : `${short}市`)
export const shortCityName = (name: string) => name.replace(/市$/, '')

export const LEVEL_COLOR: Record<LevelKey, string> = { 核心: '#0B9F92', 支撑: '#E39A3B' }
export const LEVEL_LIST: LevelKey[] = ['核心', '支撑']

export const TYPE_COLOR: Record<PatentType, string> = {
  发明申请: '#3B82F6',
  发明授权: '#0B9F92',
  实用新型: '#8B70D6',
}
export const TYPE_LIST: PatentType[] = ['发明申请', '发明授权', '实用新型']

export const MAJOR_COLOR: Record<string, string> = {
  飞行器技术: '#1687E8',
  运行与支撑技术: '#0B9F92',
  任务应用技术: '#E7973D',
}
export const MAJOR_ORDER = ['飞行器技术', '运行与支撑技术', '任务应用技术']

export const ALL_PATENT_COLOR = '#1687E8'

export const stripTime = (value: string) => {
  const trimmed = (value ?? '').trim()
  if (!trimmed) return '—'
  return trimmed.split(' ')[0] || trimmed
}

export const safeShare = (part: number, total: number) => (total > 0 ? part / total : 0)
