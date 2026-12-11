type Props = { label: string; value: string; detail: string; accent?: string; hint?: string }

export function KpiCard({ label, value, detail, accent = 'blue', hint }: Props) {
  return <article className={`kpiCard kpi-${accent}`} title={hint ?? `${label}：${detail}`}><span className="kpiLabel">{label}</span><strong>{value}</strong><span className="kpiDetail">{detail}</span></article>
}
