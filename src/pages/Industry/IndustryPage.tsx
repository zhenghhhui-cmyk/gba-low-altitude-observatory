import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { KpiCard } from '../../components/KpiCard'
import { Notice } from '../../components/Notice'
import { PageTitle } from '../../components/PageTitle'
import { useFilteredStats } from '../../hooks/useFilteredStats'
import { horizontalBarOption, stackedBarsOption } from '../../utils/charts'
import { COLORS } from '../../utils/constants'

const COUNT = new Intl.NumberFormat('zh-CN')
const pct = (value: number | null | undefined, digits = 1) => value == null ? '—' : `${(value * 100).toFixed(digits)}%`
const CONFIDENCE_LABELS = ['高', '中', '低', '待判定']
const CONFIDENCE_COLORS = ['#0B9F92', '#4E8FCB', '#E0A33C', '#B9C4CE']

export function IndustryPage() {
  const { data, loading, summary, filters } = useFilteredStats()
  const [majorCode, setMajorCode] = useState('all')
  const [search, setSearch] = useState('')
  const selectedNodes = useMemo(() => (data?.industry.minor ?? []).filter((node) =>
    (majorCode === 'all' || node.majorCode === majorCode)
    && (!search || `${node.code} ${node.name} ${node.middleName} ${node.majorName}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())),
  ), [data?.industry.minor, majorCode, search])
  if (loading || !data) return <div className="analysisPage"><div className="pageLoading">观测数据载入中…</div></div>

  const industry = data.industry
  const classification = industry.classification
  const coverage = classification.labelCoverage
  const labeled = coverage?.labeledEnterprises ?? 0
  const pending = coverage?.pendingEnterprises ?? 0
  const coreCount = industry.core.enterpriseCount ?? 0
  const nonCoreCount = industry.nonCore.enterpriseCount ?? 0
  const overlapCount = Math.max(coreCount + nonCoreCount - labeled, 0)
  const coreOnlyShare = labeled ? (coreCount - overlapCount) / labeled : 0
  const bothShare = labeled ? overlapCount / labeled : 0
  const nonCoreOnlyShare = labeled ? (nonCoreCount - overlapCount) / labeled : 0

  const majors = [...industry.major].sort((left, right) => (right.enterpriseCategoryPairs ?? 0) - (left.enterpriseCategoryPairs ?? 0))
  const rankedMinors = [...industry.minor]
    .filter((node) => (node.enterpriseCount ?? 0) > 0)
    .sort((left, right) => (right.enterpriseCount ?? 0) - (left.enterpriseCount ?? 0))
  const unlinkedMinors = industry.minor.length - rankedMinors.length

  const nationalIndustry = [...summary.industries.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
  const nationalOption = horizontalBarOption(nationalIndustry.map(([name]) => name), nationalIndustry.map(([, count]) => count))

  const treemapData = industry.major.map((major) => {
    const children = industry.middle.filter((middle) => middle.majorCode === major.code).map((middle) => {
      const minors = industry.minor.filter((minor) => minor.middleCode === middle.code && (minor.enterpriseCount ?? 0) > 0)
      const total = minors.reduce((sum, minor) => sum + (minor.enterpriseCount ?? 0), 0)
      return { name: middle.name, value: total, children: minors.map((minor) => ({ name: minor.name, value: minor.enterpriseCount ?? 0 })) }
    }).filter((node) => node.value > 0)
    return { name: major.name, value: children.reduce((sum, node) => sum + node.value, 0), itemStyle: { color: major.color }, children }
  }).filter((node) => node.value > 0)
  const treemapOption: EChartsOption = {
    tooltip: { formatter: (params: any) => `${params.name}<br/>${COUNT.format(params.value ?? 0)} 家企业标签` },
    series: [{
      type: 'treemap',
      roam: false,
      breadcrumb: { show: false },
      leafDepth: 1,
      nodeClick: 'zoomToNode',
      label: { show: true, formatter: '{b}', fontSize: 10, lineHeight: 14, color: '#fff', overflow: 'break' },
      upperLabel: { show: true, height: 18, color: '#fff', fontSize: 9 },
      itemStyle: { borderColor: '#fff', borderWidth: 1, gapWidth: 1 },
      data: treemapData,
    }],
  }

  const topMinors = rankedMinors.slice(0, 10)
  const minorRankOption: EChartsOption = {
    grid: { left: 6, right: 40, top: 8, bottom: 16, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => Number(value).toLocaleString('zh-CN') },
    xAxis: {
      type: 'value',
      splitNumber: 3,
      axisLabel: {
        color: '#607080',
        fontSize: 8,
        formatter: (value: number) => value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${value}`,
      },
      splitLine: { lineStyle: { color: '#E8EDF2' } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: [...topMinors].reverse().map((node) => node.name),
      axisLabel: { color: '#607080', fontSize: 8, width: 148, overflow: 'truncate' },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [{
      type: 'bar',
      barMaxWidth: 14,
      data: [...topMinors].reverse().map((node) => ({
        value: node.enterpriseCount ?? 0,
        itemStyle: { color: industry.major.find((major) => major.code === node.majorCode)?.color ?? '#1687E8', borderRadius: [0, 4, 4, 0] },
      })),
      label: { show: true, position: 'right', color: '#607080', fontSize: 8, formatter: (params: any) => Number(params.value).toLocaleString('zh-CN') },
    }],
  }

  const chainSegments = data.chain.segments
  const chainTotal = chainSegments.reduce((sum, segment) => sum + (segment.enterpriseCount ?? 0), 0)
  const chainCityOption = stackedBarsOption(
    data.cities.cityOrder,
    chainSegments.map((segment, index) => ({
      name: segment.name,
      color: COLORS.chain[index],
      data: data.cities.cityOrder.map((city) => data.chain.byCity?.[city]?.[segment.name] ?? 0),
    })),
  )

  const cityMajorOption = stackedBarsOption(
    data.cities.cityOrder,
    [...majors].sort((left, right) => (left.code ?? '').localeCompare(right.code ?? '')).map((major) => ({
      name: major.name,
      color: major.color ?? '#1687E8',
      data: data.cities.cityOrder.map((city) => industry.cityMajor?.[city]?.[major.code] ?? 0),
    })),
  )

  const confidence = coverage?.confidence ?? null
  const lateralCount = industry.taxonomy.minor.filter((node) => node.lateralSupport).length

  return <div className="analysisPage">
    <PageTitle
      kicker="03 / INDUSTRIAL STRUCTURE"
      title="产业结构分析"
      description="国家低空经济统计分类已与企业记录接通：4 大类、23 中类、65 小类。标签按经营范围规则匹配生成，近八成样本尚未获得可靠标签，因此分类计数只描述有标签企业，不把未分类企业归入非核心产业。"
      tag="4 大类 · 23 中类 · 65 小类"
    />
    <Notice tone="info" title="分类口径与覆盖">
      分类标准为《低空经济及其核心产业统计分类（试行）》（发改低空〔2025〕1676号）；企业标签来自 <strong>{classification.sourceFolder ? `${classification.sourceFolder} / ` : ''}{classification.source ?? '企业分类映射成果'}</strong> 的规则匹配，只使用经营范围中可识别的产品与业务活动作为证据。
      研究期 {COUNT.format(labeled + pending)} 家企业中，<strong>{COUNT.format(labeled)} 家（{pct(coverage?.coverage)}）</strong>获得至少一个小类标签，{COUNT.format(pending)} 家仍待判定。
      A—D 与分类目录为<strong>全样本口径</strong>，不随顶部城市与年份筛选变化；顶部筛选作用于 E 段国民经济行业图。
    </Notice>

    <div className="subnav"><a href="#major">A. 四大业态</a><a href="#core">B. 核心与非核心</a><a href="#chain">C. 产业链</a><a href="#confidence">D. 置信度</a><a href="#source">E. 国民经济行业</a><a href="#city">F. 城市分布</a><a href="#taxonomy">G. 分类目录</a></div>

    <section className="kpiGrid industryKpis" aria-label="分类覆盖指标">
      <KpiCard label="有标签企业" value={COUNT.format(labeled)} detail={`${pct(coverage?.coverage)} 的研究期样本`} accent="teal" />
      <KpiCard label="待判定企业" value={COUNT.format(pending)} detail="无可靠小类证据，不默认归类" accent="amber" />
      <KpiCard label="小类命中" value={`${coverage?.linkedMinors ?? 0} / ${coverage?.catalogMinors ?? 65}`} detail={`${unlinkedMinors} 个小类本轮无企业命中`} accent="blue" />
      <KpiCard label="人均标签数" value={coverage?.averageLabelsPerLabeled?.toFixed(2) ?? '—'} detail="多标签主体按唯一企业去重" accent="violet" />
    </section>

    <div className="analysisSection" id="major">
      <div className="sectionTitle"><div><span className="sectionIndex">A</span><div><h2>国标四大业态</h2><p>按企业去重计数，一家企业可同时落入多个大类</p></div></div><span>{COUNT.format(labeled)} 家口径</span></div>
      <div className="majorDirectoryGrid">{majors.map((major, index) => <article className="majorDirectoryCard" key={major.code} style={{ '--major-color': major.color ?? COLORS.major[index] } as CSSProperties}>
        <div className="majorDirectoryTop"><span>{major.code}</span><b>{COUNT.format(major.enterpriseCategoryPairs ?? 0)}</b></div>
        <h3>{major.name}</h3>
        <div className="majorShareTrack"><i style={{ width: `${Math.min((major.shareOfLabeled ?? 0) * 100, 100)}%`, background: major.color ?? COLORS.major[index] }} /></div>
        <div className="majorDirectoryFoot"><span>占有标签企业 {pct(major.shareOfLabeled)}</span><span>{industry.middle.filter((node) => node.majorCode === major.code).length} 中类 · {industry.minor.filter((node) => node.majorCode === major.code).length} 小类</span></div>
      </article>)}</div>
      <div className="twoChartGrid taxonomyCharts">
        <ChartCard title="国标分类树状图" eyebrow="TAXONOMY TREEMAP" note={`显示 4 个大类；点击大类逐层下钻到中类、小类，面积为企业标签数。`}>
          <Chart option={treemapOption} ariaLabel="低空经济国家分类树状图" className="taxonomyTreemap" />
        </ChartCard>
        <ChartCard title="小类命中排名" eyebrow="TOP MINOR CATEGORIES" note="取标签企业数前 10 的小类；颜色对应所属大类。">
          <Chart option={minorRankOption} ariaLabel="企业标签数最多的小类排名" />
        </ChartCard>
      </div>
    </div>

    <div className="analysisSection" id="core">
      <div className="sectionTitle"><div><span className="sectionIndex">B</span><div><h2>核心与非核心产业</h2><p>核心标记来自国标文件的 36 个“★”小类</p></div></div><span>有标签企业中 {pct(industry.core.shareOfLabeled)} 命中核心小类</span></div>
      <div className="coreTripleCards">
        <article><span className="coreSwatch" /><div><strong>核心产业企业</strong><small>{pct(industry.core.coverage)} 的全样本 · {pct(industry.core.shareOfLabeled)} 的有标签企业</small></div><b>{COUNT.format(coreCount)}</b></article>
        <article><span className="nonCoreSwatch" /><div><strong>非核心关联企业</strong><small>{pct(industry.nonCore.coverage)} 的全样本 · 无任一核心小类</small></div><b>{COUNT.format(nonCoreCount)}</b></article>
        <article><span className="pendingSwatch" /><div><strong>待判定</strong><small>未获得可靠小类，不计入非核心</small></div><b>{COUNT.format(pending)}</b></article>
      </div>
      <div className="labelSplitBar" role="img" aria-label="有标签企业的核心与非核心构成">
        <i style={{ width: `${coreOnlyShare * 100}%`, background: '#0B9F92' }} />
        <i style={{ width: `${bothShare * 100}%`, background: '#5E9E96' }} />
        <i style={{ width: `${nonCoreOnlyShare * 100}%`, background: '#8794A8' }} />
      </div>
      <p className="inlineDataNote">
        {COUNT.format(coreCount)} + {COUNT.format(nonCoreCount)} − {COUNT.format(overlapCount)} 家同时命中核心与非核心小类 = {COUNT.format(labeled)} 家有标签企业。柱中段是两类都命中的企业；{COUNT.format(pending)} 家未分类企业不进入该柱。
      </p>
    </div>

    <div className="analysisSection" id="chain">
      <div className="sectionTitle"><div><span className="sectionIndex">C</span><div><h2>产业链结构</h2><p>上中下游为研究分析映射，不是国家四大类的替代</p></div></div><span>上游20 · 中游20 · 下游25</span></div>
      <div className="chainDirectoryGrid">{chainSegments.map((segment, index) => <article className="chainDirectoryCard" key={segment.name} style={{ '--stage-color': COLORS.chain[index] } as CSSProperties}>
        <div className="chainDirectoryHead"><span>0{index + 1}</span><h3>{segment.name}</h3><b>{segment.minorCount} 个小类</b></div>
        <div className="chainCountRow"><b>{COUNT.format(segment.enterpriseCount ?? 0)}</b><span>关联企业 · 占有标签企业 {pct(segment.shareOfLabeled)}</span></div>
        <div className="chainShareTrack"><i style={{ width: `${Math.min((segment.shareOfLabeled ?? 0) * 100, 100)}%`, background: COLORS.chain[index] }} /></div>
        <div className="chainTagList">{industry.minor.filter((node) => node.chain === segment.name).map((node) => <span key={node.code}>{node.name}</span>)}</div>
      </article>)}</div>
      <p className="inlineDataNote">同一企业可跨环节（例如同时具备中游制造与下游服务），三段合计 {COUNT.format(chainTotal)} 大于 {COUNT.format(labeled)} 家有标签企业；其中 {lateralCount} 个小类同时属横向支撑（保险、检测、会展等）。</p>
      <ChartCard title="九市产业链环节分布" eyebrow="CHAIN BY CITY" note="按企业注册城市去重计数，同一企业跨环节重复计入；堆叠高度不等于该市有标签企业数。" className="chainCityCard">
        <Chart option={chainCityOption} ariaLabel="九市上中下游关联企业分布" />
      </ChartCard>
    </div>

    <div className="analysisSection" id="confidence">
      <div className="sectionTitle"><div><span className="sectionIndex">D</span><div><h2>分类置信度与复核状态</h2><p>置信度反映经营范围文本的匹配强度，不代表经营规模或低空用途已核实</p></div></div><span>全部 {COUNT.format(labeled + pending)} 家</span></div>
      <div className="confidenceLayout">
        <div className="confidenceBars">
          {CONFIDENCE_LABELS.map((label, index) => {
            const count = confidence?.[label] ?? 0
            const share = labeled + pending ? count / (labeled + pending) : 0
            return <div className="confidenceRow" key={label}>
              <span className="confidenceLabel">{label}置信</span>
              <div className="confidenceTrack"><i style={{ width: `${share * 100}%`, background: CONFIDENCE_COLORS[index] }} /></div>
              <b>{COUNT.format(count)}</b>
              <small>{pct(share)}</small>
            </div>
          })}
          <p className="confidenceNote">高置信仍需抽查；待判定 {COUNT.format(confidence?.['待判定'] ?? 0)} 家需补充产品、项目或运营证据后才能用于分类统计。</p>
        </div>
        <div className="confidenceNotes">
          <div><b>{COUNT.format(confidence?.['高'] ?? 0)}</b><span>高置信：经营范围有明确产品、制造或服务条目，仍属规则判定</span></div>
          <div><b>{COUNT.format(confidence?.['中'] ?? 0)}</b><span>中置信：命中相关业务描述，但未写明低空用途或产品形态</span></div>
          <div><b>{COUNT.format(confidence?.['低'] ?? 0)}</b><span>低置信：仅有间接证据，需人工复核后再用于统计</span></div>
          <div><b>{COUNT.format(confidence?.['待判定'] ?? 0)}</b><span>待判定：经营范围未给出可识别的小类证据，保留为空缺</span></div>
          <p>{classification.confidenceMeaning}</p>
        </div>
      </div>
    </div>

    <div className="analysisSection" id="source">
      <div className="sectionTitle"><div><span className="sectionIndex">E</span><div><h2>国民经济行业来源字段</h2><p>来自九市企业主表的工商行业字段，可用于当前筛选样本对比</p></div></div><span>与低空经济国标分类分开</span></div>
      <ChartCard title="国民经济一级行业分布" eyebrow="SOURCE INDUSTRY FIELD" note={`${filters.yearFrom}—${filters.yearTo} · 当前筛选样本记录`}>
        <Chart option={nationalOption} ariaLabel="国民经济一级行业来源字段分布" />
      </ChartCard>
    </div>

    <div className="analysisSection" id="city">
      <div className="sectionTitle"><div><span className="sectionIndex">F</span><div><h2>九市四大业态分布</h2><p>各市有标签企业按国标大类拆分，可比较城市间结构差异</p></div></div><span>按注册城市归属</span></div>
      <ChartCard title="城市 × 国标大类" eyebrow="MAJOR BY CITY" note="按企业去重计数；同一企业跨大类时在各段分别计入，堆叠高度不等于该市有标签企业数。">
        <Chart option={cityMajorOption} ariaLabel="九市四大业态关联企业分布" />
      </ChartCard>
    </div>

    <div className="analysisSection taxonomyExplorer" id="taxonomy">
      <div className="sectionTitle"><div><span className="sectionIndex">G</span><div><h2>国家低空经济分类目录</h2><p>浏览中类、小类、核心属性、产业链映射及当前命中企业数</p></div></div><span>{selectedNodes.length} / {industry.minor.length} 个小类</span></div>
      <p className="inlineDataNote">计数为全样本企业数；{unlinkedMinors} 个小类本轮无企业命中，显示 0 而非“待接入”——空缺与零是两种含义。</p>
      <div className="taxonomyControls"><label><span>按大类筛选</span><select value={majorCode} onChange={(event) => setMajorCode(event.target.value)}><option value="all">全部四大类</option>{industry.major.map((item) => <option value={item.code} key={item.code}>{item.name}</option>)}</select></label><label className="taxonomySearch"><span>检索分类名称或代码</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="输入分类代码或关键词" /></label></div>
      <div className="taxonomyTableWrap"><table className="dataTable"><thead><tr><th>小类代码</th><th>小类名称</th><th>中类</th><th>大类</th><th>核心属性</th><th>产业链</th><th>企业数</th><th>占有标签企业</th></tr></thead><tbody>{selectedNodes.map((node) => <tr key={node.code}>
        <td className="codeCell">{node.code}</td>
        <td><strong>{node.name}</strong>{node.lateralSupport && <span className="lateralTag">横向</span>}</td>
        <td>{node.middleName}</td>
        <td>{node.majorName}</td>
        <td>{node.isCore ? <span className="coreTag">核心</span> : '非核心标记'}</td>
        <td><span className="chainTag">{node.chain || '—'}</span></td>
        <td>{node.enterpriseCount == null ? <span className="mutedValue">待接入</span> : node.enterpriseCount === 0 ? <span className="mutedValue">0</span> : COUNT.format(node.enterpriseCount)}</td>
        <td>{node.enterpriseCount ? pct(node.shareOfLabeled) : '—'}</td>
      </tr>)}</tbody></table></div>
    </div>
  </div>
}
