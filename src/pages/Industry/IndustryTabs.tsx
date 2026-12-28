import { useEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import { SECTION_TABS } from './sectionTabs'
import type { SectionKey } from './sectionTabs'

type TabsProps = {
  active: SectionKey
  onChange: (key: SectionKey) => void
}

/**
 * Board tab bar. Five boards: 总览 (the scrolling page) + C/D/E/F.
 * Sticky right below the top bar at every width (the bar wraps on small
 * screens, so the offset is measured from the real top bar height). Keyboard:
 * ← → Home End move the selection and the focus together.
 */
export function SectionTabs({ active, onChange }: TabsProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const activeIndex = SECTION_TABS.findIndex((tab) => tab.key === active)

  useEffect(() => {
    refs.current[activeIndex]?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [activeIndex])

  // Keep the sticky offset in sync with the real top bar height (74px on
  // desktop, two rows on narrow screens) and expose the combined bar height so
  // anchor jumps land below the sticky tab bar instead of underneath it.
  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return
    const topbar = document.querySelector<HTMLElement>('.topbar')
    const sync = () => {
      const top = Math.round((topbar ?? wrap).getBoundingClientRect().height) || 74
      wrap.style.setProperty('--tabsTop', `${top}px`)
      document.documentElement.style.setProperty('--tabsOffset', `${top + Math.round(wrap.getBoundingClientRect().height) + 12}px`)
    }
    sync()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync)
    observer?.observe(wrap)
    if (topbar) observer?.observe(topbar)
    window.addEventListener('resize', sync)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', sync)
      document.documentElement.style.removeProperty('--tabsOffset')
    }
  }, [])

  function select(index: number) {
    const tab = SECTION_TABS[index]
    if (!tab) return
    if (tab.key !== active) onChange(tab.key)
    refs.current[index]?.focus()
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      select((activeIndex + 1) % SECTION_TABS.length)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      select((activeIndex - 1 + SECTION_TABS.length) % SECTION_TABS.length)
    } else if (event.key === 'Home') {
      event.preventDefault()
      select(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      select(SECTION_TABS.length - 1)
    }
  }

  return (
    <div className="sectionTabsWrap" id="industryTabs" ref={wrapRef}>
      <div className="sectionTabs" role="tablist" aria-label="产业结构板块" onKeyDown={onKeyDown}>
        {SECTION_TABS.map((tab, index) => {
          const selected = tab.key === active
          return (
            <button
              key={tab.key}
              ref={(node) => { refs.current[index] = node }}
              type="button"
              role="tab"
              id={`tab-${tab.key}`}
              aria-controls={`panel-${tab.key}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className={selected ? 'sectionTab active' : 'sectionTab'}
              title={tab.hint}
              onClick={() => onChange(tab.key)}
            >
              {tab.badge && <span className="sectionTabIndex">{tab.badge}</span>}
              <span className="sectionTabLabel">{tab.label}</span>
            </button>
          )
        })}
      </div>
      <span className="sectionTabsCount" aria-hidden="true">{activeIndex + 1} / {SECTION_TABS.length}</span>
    </div>
  )
}

/** Previous / next board links at the bottom of each board. */
export function SectionPager({ active, onChange }: TabsProps) {
  const index = SECTION_TABS.findIndex((tab) => tab.key === active)
  const prev = index > 0 ? SECTION_TABS[index - 1] : null
  const next = index >= 0 && index < SECTION_TABS.length - 1 ? SECTION_TABS[index + 1] : null
  const labelOf = (tab: (typeof SECTION_TABS)[number]) => (tab.badge ? `${tab.badge} ${tab.label}` : tab.label)
  return (
    <nav className="sectionPager" aria-label="板块翻页">
      {prev
        ? <button type="button" className="sectionPagerButton" onClick={() => onChange(prev.key)}>← 上一板块：{labelOf(prev)}</button>
        : <span />}
      {next
        ? <button type="button" className="sectionPagerButton next" onClick={() => onChange(next.key)}>下一板块：{labelOf(next)} →</button>
        : <span />}
    </nav>
  )
}
