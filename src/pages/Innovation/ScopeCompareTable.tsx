import { COUNT } from './shared'

export type ScopeRow = {
  label: string
  nine: number
  full: number
  note: string
}

export function ScopeCompareTable({ rows }: { rows: ScopeRow[] }) {
  return <div className="taxonomyTableWrap"><table className="dataTable scopeTable"><thead><tr>
    <th>指标</th><th>九市（主口径）</th><th>全量（含非九市）</th><th>非九市差额</th><th>说明</th>
  </tr></thead><tbody>
    {rows.map((row) => <tr key={row.label}>
      <td><strong>{row.label}</strong></td>
      <td><b className="numA">{COUNT.format(row.nine)}</b></td>
      <td>{COUNT.format(row.full)}</td>
      <td>{row.full - row.nine > 0 ? `+${COUNT.format(row.full - row.nine)}` : '—'}</td>
      <td><small>{row.note}</small></td>
    </tr>)}
  </tbody></table></div>
}
