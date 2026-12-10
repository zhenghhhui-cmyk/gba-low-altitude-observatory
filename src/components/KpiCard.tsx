type Props = { label: string; value: string; detail: string; accent?: string }

export function KpiCard({ label, value, detail, accent = 'blue' }: Props) {
  return <article className={`kpiCard kpi-${accent}`}><span className="kpiLabel">{label}</span><strong>{value}</strong><span className="kpiDetail">{detail}</span></article>
}
