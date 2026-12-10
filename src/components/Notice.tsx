import type { PropsWithChildren } from 'react'

type Props = PropsWithChildren<{ tone?: 'info' | 'warning' | 'dark'; title?: string; className?: string }>

export function Notice({ tone = 'info', title, className = '', children }: Props) {
  return <aside className={`notice notice-${tone} ${className}`}>{title && <strong>{title}</strong>}<div>{children}</div></aside>
}
