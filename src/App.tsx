import { lazy, Suspense } from 'react'
import { Link, NavLink, Outlet, Route, Routes, useLocation } from 'react-router'
import { ErrorBoundary } from './components/ErrorBoundary'
import { GlobalFilterBar } from './components/GlobalFilterBar'
import { useObservatoryData } from './services/data'

const HomePage = lazy(() => import('./pages/Home/HomePage').then((module) => ({ default: module.HomePage })))
const EvolutionPage = lazy(() => import('./pages/Evolution/EvolutionPage').then((module) => ({ default: module.EvolutionPage })))
const SpatialPage = lazy(() => import('./pages/Spatial/SpatialPage').then((module) => ({ default: module.SpatialPage })))
const IndustryPage = lazy(() => import('./pages/Industry/IndustryPage').then((module) => ({ default: module.IndustryPage })))
const InnovationPage = lazy(() => import('./pages/Innovation/InnovationPage').then((module) => ({ default: module.InnovationPage })))
const CitiesPage = lazy(() => import('./pages/Cities/CitiesPage').then((module) => ({ default: module.CitiesPage })))
const CityDetailPage = lazy(() => import('./pages/Cities/CityDetailPage').then((module) => ({ default: module.CityDetailPage })))
const EnterprisesPage = lazy(() => import('./pages/Enterprises/EnterprisesPage').then((module) => ({ default: module.EnterprisesPage })))
const MethodologyPage = lazy(() => import('./pages/Methodology/MethodologyPage').then((module) => ({ default: module.MethodologyPage })))

const navigation = [
  { to: '/', label: '首页', en: 'Home', end: true },
  { to: '/evolution', label: '年度演化', en: 'Evolution' },
  { to: '/spatial', label: '空间格局', en: 'Spatial' },
  { to: '/industry', label: '产业结构', en: 'Industry' },
  { to: '/innovation', label: '创新产出', en: 'Innovation' },
  { to: '/cities', label: '九市分析', en: 'Cities' },
  { to: '/enterprises', label: '企业检索', en: 'Enterprises' },
  { to: '/methodology', label: '研究方法', en: 'Methodology' },
]

function AppLayout() {
  const location = useLocation()
  const { data, loading, error } = useObservatoryData()
  const isHome = location.pathname === '/'
  // The innovation module runs on an independent patent sample and the industry
  // page carries its own caliber × city × year slice bar, so the enterprise-level
  // global filter bar would only duplicate or contradict those controls.
  const showFilters = location.pathname !== '/innovation' && location.pathname !== '/industry'
  return (
    <div className={`appFrame ${isHome ? 'appHome' : 'appAnalysis'}`}>
      <header className="topbar">
        <Link className="brand" to={{ pathname: '/', search: location.search }} aria-label="GBA Observatory 首页">
          <span className="brandMark"><i /><i /><i /></span>
          <span className="brandCopy"><strong>GBA OBSERVATORY</strong><small>粤港澳大湾区低空经济产业观测平台</small></span>
        </Link>
        <nav className="mainNav" aria-label="主导航">
          {navigation.map((item) => <NavLink key={item.to} to={{ pathname: item.to, search: location.search }} end={item.end} className={({ isActive }) => isActive ? 'navLink active' : 'navLink'}>
            <span>{item.label}</span><small>{item.en}</small>
          </NavLink>)}
        </nav>
        <div className="topbarMeta"><span className="liveDot" />{loading ? '数据载入中' : error ? '数据读取异常' : '研究数据已载入'}</div>
      </header>
      {showFilters && <GlobalFilterBar />}
      {error && <div className="dataLoadError">数据文件加载失败：{error}</div>}
      <main className="routeMain"><ErrorBoundary><Outlet /></ErrorBoundary></main>
      <footer className="siteFooter">
        <div><strong>GBA Low-Altitude Economy Observatory</strong><span>粤港澳大湾区低空经济产业观测平台</span></div>
        <p>研究对象：珠三角九市 · 研究期：2000—2025 · 数据口径与限制见研究方法</p>
        <span className="footerEdition">RESEARCH EDITION · {data?.metadata.sourceFileLastModified.slice(0, 10) ?? 'DATA PENDING'}</span>
      </footer>
    </div>
  )
}

export function App() {
  return <Suspense fallback={<div className="routeLoading">模块载入中…</div>}>
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="evolution" element={<EvolutionPage />} />
        <Route path="spatial" element={<SpatialPage />} />
        <Route path="industry" element={<IndustryPage />} />
        <Route path="innovation" element={<InnovationPage />} />
        <Route path="cities" element={<CitiesPage />} />
        <Route path="cities/:city" element={<CityDetailPage />} />
        <Route path="enterprises" element={<EnterprisesPage />} />
        <Route path="methodology" element={<MethodologyPage />} />
      </Route>
    </Routes>
  </Suspense>
}
