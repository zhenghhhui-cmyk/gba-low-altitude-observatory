import type { PropsWithChildren, ReactNode } from 'react'

type Props = PropsWithChildren<{ title: string; eyebrow?: string; note?: string; action?: ReactNode; className?: string }>

export function ChartCard({ title, eyebrow, note, action, className = '', children }: Props) {
  return (
    <section className={`chartCard ${className}`}>
      <header className="chartCardHeader">
        <div>
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          <h2>{title}</h2>
          {note && <p className="chartCardNote">{note}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}
