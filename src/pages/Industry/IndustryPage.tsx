import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import type { EChartsOption } from 'echarts'
import { Chart } from '../../components/Chart'
import { ChartCard } from '../../components/ChartCard'
import { DataPending } from '../../components/DataPending'
import { Notice } from '../../components/Notice'
import { PageTitle } from '../../components/PageTitle'
import { useFilteredStats } from '../../hooks/useFilteredStats'
import { horizontalBarOption } from '../../utils/charts'
import { COLORS } from '../../utils/constants'

export function IndustryPage() {
  const { data, loading, summary, filters } = useFilteredStats()
  const [majorCode, setMajorCode] = useState('all')
  const [search, setSearch] = useState('')
  const selectedNodes = useMemo(() => (data?.industry.minor ?? []).filter((node) =>
    (majorCode === 'all' || node.majorCode === majorCode)
    && (!search || `${node.code} ${node.name} ${node.middleName} ${node.majorName}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())),
  ), [data?.industry.minor, majorCode, search])
  if (loading || !data) return <div className="analysisPage"><div className="pageLoading">观测数据载入中…</div></div>

  const nationalIndustry = [...summary.industries.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
  const nationalOption = horizontalBarOption(nationalIndustry.map(([name]) => name), nationalIndustry.map(([, count]) => count))
  const treemapOption: EChartsOption = {
    tooltip: { trigger: 'item' },
    series: [{
      type: 'treemap',
      roam: false,
      breadcrumb: { show: true },
      nodeClick: 'zoomToNode',
      label: { show: true, formatter: '{b}' },
      data: data.industry.major.map((major) => ({
        name: major.name,
        itemStyle: { color: major.color },
        children: data.industry.middle.filter((middle) => middle.majorCode === major.code).map((middle) => ({
          name: middle.name,
          children: data.industry.minor.filter((minor) => minor.middleCode === middle.code).map((minor) => ({ name: minor.name, value: minor.enterpriseCount ?? 0 })),
        })),
      })),
    }],
  }
  const chainNodes = ['上游', '中游', '下游'].map((chain) => ({ chain, nodes: data.industry.minor.filter((node) => node.chain === chain) }))

  return <div className="analysisPage">
    <PageTitle kicker="03 / INDUSTRIAL STRUCTURE" title="产业结构分析" description="保留国标低空经济分类与国民经济行业分类两套结构。当前九市主表只有后者，企业与低空分类的对应统计待关联数据接入。" tag="4 大类 · 23 中类 · 65 小类" />
    <Notice tone="info" title="分类边界">
      低空经济国家统计分类来自既有研究目录；数据库的一级、二级、三级行业字段属于国民经济行业分类。以下两套结构分开展示，不相互推导。
    </Notice>

    <div className="analysisSection">
      <div className="sectionTitle"><div><span className="sectionIndex">A</span><div><h2>国标四大业态</h2><p>23个中类、65个小类，按既有映射标签组织</p></div></div><span>{data.industry.taxonomyAssignmentsAvailable ? '企业关联数据可用' : '当前样本企业计数待接入'}</span></div>
      <div className="majorDirectoryGrid">{data.industry.major.map((major, index) => <article className="majorDirectoryCard" key={major.code} style={{ '--major-color': major.color ?? COLORS.major[index] } as CSSProperties}>
        <div className="majorDirectoryTop"><span>{major.code}</span><b>{major.enterpriseCategoryPairs == null ? '—' : major.enterpriseCategoryPairs.toLocaleString('zh-CN')}</b></div>
        <h3>{major.name}</h3>
        <div className="majorDirectoryFoot"><span>{data.industry.middle.filter((node) => node.majorCode === major.code).length} 个中类</span><span>{data.industry.minor.filter((node) => node.majorCode === major.code).length} 个小类</span></div>
      </article>)}</div>
      {data.industry.taxonomyAssignmentsAvailable
        ? <ChartCard title="低空经济国标分类树状图" eyebrow="TAXONOMY TREEMAP" note="企业数按企业—小类关联口径，允许多标签重叠。"><Chart option={treemapOption} ariaLabel="低空经济国家分类树状图" /></ChartCard>
        : <DataPending title="国标分类结构 Treemap 与类别排名" description="企业—65小类关联表尚未在当前数据目录中找到，因此不将国民经济行业字段映射到低空分类。" details="下方目录保留官方分类层级，所有当前企业数量均留空。" />}
    </div>

    <div className="analysisSection">
      <div className="sectionTitle"><div><span className="sectionIndex">B</span><div><h2>核心与非核心产业</h2><p>按既有国标小类核心标记统计</p></div></div><span>目录中 {data.industry.taxonomy.minor.filter((node) => node.isCore).length} 个核心小类</span></div>
      <div className="corePairCards"><article><span className="coreSwatch" /><div><strong>核心产业企业</strong><small>36个核心小类的企业关联主体</small></div><b>{data.industry.core.enterpriseCount == null ? '待接入' : data.industry.core.enterpriseCount.toLocaleString('zh-CN')}</b></article><article><span className="nonCoreSwatch" /><div><strong>非核心关联产业企业</strong><small>其余国标小类的企业关联主体</small></div><b>{data.industry.nonCore.enterpriseCount == null ? '待接入' : data.industry.nonCore.enterpriseCount.toLocaleString('zh-CN')}</b></article></div>
      {!data.industry.taxonomyAssignmentsAvailable && <p className="inlineDataNote">未关联企业不得默认归入非核心产业。当前占比和城市分布未计算。</p>}
    </div>

    <div className="analysisSection">
      <div className="sectionTitle"><div><span className="sectionIndex">C</span><div><h2>产业链结构</h2><p>上中下游为研究分析映射，不是国家四大类的替代</p></div></div><span>上游20 · 中游20 · 下游25</span></div>
      <div className="chainDirectoryGrid">{chainNodes.map(({ chain, nodes }, index) => <article className="chainDirectoryCard" key={chain} style={{ '--stage-color': COLORS.chain[index] } as CSSProperties}><div className="chainDirectoryHead"><span>0{index + 1}</span><h3>{chain}</h3><b>{nodes.length} 个小类</b></div><div className="chainTagList">{nodes.map((node) => <span key={node.code}>{node.name}</span>)}</div><div className="chainDirectoryCount">关联企业 <strong>{data.industry.taxonomyAssignmentsAvailable ? '按映射统计' : '待接入'}</strong></div></article>)}</div>
    </div>

    <div className="analysisSection">
      <div className="sectionTitle"><div><span className="sectionIndex">D</span><div><h2>国民经济行业来源字段</h2><p>来自九市企业主表的工商行业字段，可用于当前样本对比</p></div></div><span>与低空经济国标分类分开</span></div>
      <ChartCard title="国民经济一级行业分布" eyebrow="SOURCE INDUSTRY FIELD" note={`${filters.yearFrom}—${filters.yearTo} · 当前筛选样本记录`}>
        <Chart option={nationalOption} ariaLabel="国民经济一级行业来源字段分布" />
      </ChartCard>
    </div>

    <div className="analysisSection taxonomyExplorer">
      <div className="sectionTitle"><div><span className="sectionIndex">E</span><div><h2>国家低空经济分类目录</h2><p>浏览中类、小类、核心属性及产业链映射</p></div></div><span>{selectedNodes.length} / {data.industry.taxonomy.minor.length} 个小类</span></div>
      <div className="taxonomyControls"><label><span>按大类筛选</span><select value={majorCode} onChange={(event) => setMajorCode(event.target.value)}><option value="all">全部四大类</option>{data.industry.taxonomy.major.map((item) => <option value={item.code} key={item.code}>{item.name}</option>)}</select></label><label className="taxonomySearch"><span>检索分类名称或代码</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="输入分类代码或关键词" /></label></div>
      <div className="taxonomyTableWrap"><table className="dataTable"><thead><tr><th>小类代码</th><th>小类名称</th><th>中类</th><th>大类</th><th>核心属性</th><th>产业链</th><th>当前企业数</th></tr></thead><tbody>{selectedNodes.map((node) => <tr key={node.code}><td className="codeCell">{node.code}</td><td><strong>{node.name}</strong></td><td>{node.middleName}</td><td>{node.majorName}</td><td>{node.isCore ? <span className="coreTag">核心</span> : '非核心标记'}</td><td><span className="chainTag">{node.chain || '—'}</span></td><td>{node.enterpriseCount == null ? <span className="mutedValue">待接入</span> : node.enterpriseCount.toLocaleString('zh-CN')}</td></tr>)}</tbody></table></div>
    </div>
  </div>
}
