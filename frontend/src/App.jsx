import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import LandingPage from './pages/LandingPage.jsx'
import DashboardLayout from './layouts/DashboardLayout.jsx'

const OverviewPage = lazy(() => import('./pages/OverviewPage.jsx'))
const AnalyzePage = lazy(() => import('./pages/AnalyzePage.jsx'))
const CompetitorsPage = lazy(() => import('./pages/CompetitorsPage.jsx'))
const AudienceInsightsPage = lazy(() => import('./pages/AudienceInsightsPage.jsx'))
const ContentGapsPage = lazy(() => import('./pages/ContentGapsPage.jsx'))
const OpportunitiesPage = lazy(() => import('./pages/OpportunitiesPage.jsx'))
const ChatPage = lazy(() => import('./pages/ChatPage.jsx'))
const CommentExplorerPage = lazy(() => import('./pages/CommentExplorerPage.jsx'))
const ContentStudioPage = lazy(() => import('./pages/ContentStudioPage.jsx'))
const PlannerPage = lazy(() => import('./pages/PlannerPage.jsx'))
const HistoryPage = lazy(() => import('./pages/HistoryPage.jsx'))
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'))

function RouteFallback() {
  return <div className="route-loading" role="status"><span /><span /><span /></div>
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/app" element={<DashboardLayout />}>
        <Route index element={<Suspense fallback={<RouteFallback />}><OverviewPage /></Suspense>} />
        <Route path="analyze" element={<Suspense fallback={<RouteFallback />}><AnalyzePage /></Suspense>} />
        <Route path="competitors" element={<Suspense fallback={<RouteFallback />}><CompetitorsPage /></Suspense>} />
        <Route path="audience" element={<Suspense fallback={<RouteFallback />}><AudienceInsightsPage /></Suspense>} />
        <Route path="gaps" element={<Suspense fallback={<RouteFallback />}><ContentGapsPage /></Suspense>} />
        <Route path="opportunities" element={<Suspense fallback={<RouteFallback />}><OpportunitiesPage /></Suspense>} />
        <Route path="chat" element={<Suspense fallback={<RouteFallback />}><ChatPage /></Suspense>} />
        <Route path="comments" element={<Suspense fallback={<RouteFallback />}><CommentExplorerPage /></Suspense>} />
        <Route path="studio" element={<Suspense fallback={<RouteFallback />}><ContentStudioPage /></Suspense>} />
        <Route path="planner" element={<Suspense fallback={<RouteFallback />}><PlannerPage /></Suspense>} />
        <Route path="history" element={<Suspense fallback={<RouteFallback />}><HistoryPage /></Suspense>} />
        <Route path="settings" element={<Suspense fallback={<RouteFallback />}><SettingsPage /></Suspense>} />
        <Route path="" element={<Navigate to="/app" replace />} />
      </Route>
      <Route path="*" element={<Suspense fallback={<RouteFallback />}><NotFoundPage /></Suspense>} />
    </Routes>
  )
}
