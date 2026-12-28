/**
 * Section tabs of the Industry page.
 *
 * The page is organised as one scrolling "总览" board (A 概览, B 城市结构,
 * G 五维评价, H 分类目录, I 来源字段, ! 口径与局限) plus four standalone
 * boards that each hold one classification dimension: C 四大业态, D 核心与
 * 非核心, E 产业链, F 规模与生命周期. The board is stored as `?tab=<key>`;
 * the default `overview` is never written. Hash always wins over `tab`, so old
 * deep links such as /industry#core or /industry#radar keep working.
 */
export type SectionKey = 'overview' | 'major' | 'core' | 'chain' | 'scale'

export type SectionTab = {
  key: SectionKey
  /** Letter badge; the overview board has none. */
  badge?: string
  label: string
  hint: string
}

export const SECTION_TABS: SectionTab[] = [
  { key: 'overview', label: '总览', hint: '概览 · 城市结构 · 五维评价 · 分类目录 · 来源字段 · 口径与局限，同一页连续下滑' },
  { key: 'major', badge: 'C', label: '四大业态', hint: '国标四大主营业态：目录卡、树状图、小类 Top10 与年度构成' },
  { key: 'core', badge: 'D', label: '核心与非核心', hint: '核心 / 非核心互斥标签：构成条、九市 100% 堆叠图与两组年度并排图' },
  { key: 'chain', badge: 'E', label: '产业链', hint: '主营链位（上中下游 + 横向支撑）：目录卡、年度走势与九市分布' },
  { key: 'scale', badge: 'F', label: '规模与生命周期', hint: '企业主体属性维度：规模分组、参保人数代理、登记年龄、当前状态与退出' },
]

export const SECTION_KEYS = SECTION_TABS.map((tab) => tab.key)

/** Anchors that live on the scrolling overview board. */
export const OVERVIEW_ANCHORS = ['overview', 'city', 'radar', 'taxonomy', 'source', 'notes'] as const

/** Every known hash → board mapping (keeps the legacy A–H anchors working). */
export const HASH_TO_TAB: Record<string, SectionKey> = {
  overview: 'overview',
  city: 'overview',
  radar: 'overview',
  taxonomy: 'overview',
  source: 'overview',
  notes: 'overview',
  major: 'major',
  core: 'core',
  chain: 'chain',
  scale: 'scale',
  lifecycle: 'scale',
}

export type TabLocation = {
  tab: SectionKey
  /** Element id to scroll to once mounted, if any. */
  anchor: string
  /** True when the anchor comes from the URL hash. */
  fromHash: boolean
}

/**
 * Resolve the active board. Precedence: hash > `tab` > default (overview).
 * `?radar=overlay` / `?radar=single` without `tab` or hash stays on the overview
 * board and asks the page to scroll to the radar section instead of changing
 * the URL.
 */
export function parseTab(params: URLSearchParams, hash: string): TabLocation {
  const hashId = hash.replace(/^#/, '')
  if (hashId) {
    const mapped = HASH_TO_TAB[hashId]
    if (mapped) return { tab: mapped, anchor: hashId, fromHash: true }
  }
  const raw = params.get('tab')
  if (raw && (SECTION_KEYS as string[]).includes(raw)) {
    return { tab: raw as SectionKey, anchor: '', fromHash: false }
  }
  if (!raw && !hashId && params.has('radar')) {
    return { tab: 'overview', anchor: 'radar', fromHash: false }
  }
  return { tab: 'overview', anchor: '', fromHash: false }
}
