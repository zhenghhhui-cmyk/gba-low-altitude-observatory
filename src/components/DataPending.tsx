type Props = { title: string; description: string; details?: string; compact?: boolean }

export function DataPending({ title, description, details, compact = false }: Props) {
  return <div className={`dataPending ${compact ? 'dataPendingCompact' : ''}`}>
    <span className="pendingMark">↗</span>
    <div><strong>{title}</strong><p>{description}</p>{details && <small>{details}</small>}</div>
    <b>待接入</b>
  </div>
}
