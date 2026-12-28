import type { EChartsOption } from 'echarts'
import type { AnnualView } from '../../types/industry'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'

type Props = {
  mode: AnnualView
  title: string
  eyebrow?: string
  note: string
  addOption: EChartsOption
  cumOption: EChartsOption
  ariaLabel: string
  className?: string
  addHint?: string
  cumHint?: string
}

const VIEW_TEXT: Record<Exclude<AnnualView, 'both'>, string> = {
  add: '逐年新增',
  cum: '累计总量',
}

/**
 * One analysis dimension, two annual views: left "逐年新增" (annual additions by
 * registration year) and right "累计总量" (cohort cumulative since the slice
 * start year). The top-level mode decides whether both are shown side by side
 * or one takes the full row. The two charts never share a y-axis, because the
 * cumulative scale is much larger than a single year's additions.
 */
export function AnnualPair({
  mode,
  title,
  eyebrow,
  note,
  addOption,
  cumOption,
  ariaLabel,
  className = '',
  addHint = '按注册年份，当年新增企业数',
  cumHint = '自切片起始年累计至该年（注册队列累计）',
}: Props) {
  const heading = mode === 'both' ? `${title}：逐年新增 / 累计总量` : `${title}：${VIEW_TEXT[mode]}`
  return (
    <ChartCard title={heading} eyebrow={eyebrow} note={note} className={`annualCard ${className}`}>
      <div className={mode === 'both' ? 'annualPair' : 'annualPair single'}>
        {mode !== 'cum' && (
          <section className="annualPanel" aria-label={`${ariaLabel} · 逐年新增`}>
            <h3 className="pairLabel">逐年新增 <small>{addHint}</small></h3>
            <Chart option={addOption} ariaLabel={`${ariaLabel}：逐年新增`} className="pairChart" />
          </section>
        )}
        {mode !== 'add' && (
          <section className="annualPanel" aria-label={`${ariaLabel} · 累计总量`}>
            <h3 className="pairLabel">累计总量 <small>{cumHint}</small></h3>
            <Chart option={cumOption} ariaLabel={`${ariaLabel}：累计总量`} className="pairChart" />
          </section>
        )}
      </div>
    </ChartCard>
  )
}
