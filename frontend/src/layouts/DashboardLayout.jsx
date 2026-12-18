import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity, BarChart3, ChevronLeft, ChevronRight, CircleUserRound, Clock3,
  FileText, LayoutDashboard, Menu, MessageCircleQuestion, Plus, Search,
  Settings, SlidersHorizontal, Sparkles, Users, X,
} from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'

const groups = [
  { label: 'Workspace', items: [
    { label: 'Overview', to: '/app', icon: LayoutDashboard, end: true },
    { label: 'Competitor Intelligence', to: '/app/competitors', icon: Users },
    { label: 'Audience Insights', to: '/app/audience', icon: BarChart3 },
  ]},
  { label: 'Strategy', items: [
    { label: 'Content Opportunities', to: '/app/opportunities', icon: Sparkles },
    { label: 'Audience AI Chat', to: '/app/chat', icon: MessageCircleQuestion },
  ]},
  { label: 'Creation', items: [
    { label: 'Comment Explorer', to: '/app/comments', icon: Search },
    { label: 'Content Studio', to: '/app/studio', icon: FileText },
    { label: 'Content Planner', to: '/app/planner', icon: Clock3 },
  ]},
  { label: 'System', items: [
    { label: 'Analysis History', to: '/app/history', icon: Activity },
    { label: 'Settings', to: '/app/settings', icon: Settings },
  ]},
]

const titles = {
  '/app': 'Overview',
  '/app/analyze': 'Channel Analysis',
  '/app/competitors': 'Competitor Intelligence',
  '/app/audience': 'Audience Insights',
  '/app/opportunities': 'Content Opportunities',
  '/app/chat': 'Audience AI Chat',
  '/app/comments': 'Comment Explorer',
  '/app/studio': 'Content Studio',
  '/app/planner': 'Content Planner',
  '/app/history': 'Analysis History',
  '/app/settings': 'Settings',
}

export default function DashboardLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { mode, setMode, selectedChannel, backend, demoOnly, demoVersion, currentAnalysis } = useWorkspace()
  const synthetic = mode === 'demo' && currentAnalysis?.dataset_info?.kind !== 'recorded'

  useEffect(() => setDrawerOpen(false), [location.pathname])

  const sidebar = (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-brand">
        <div className="brand-mark" aria-hidden="true"><span /><span /><span /></div>
        {!collapsed && <span>AudienceIQ</span>}
        <button className="sidebar-collapse" type="button" onClick={() => setCollapsed(!collapsed)} aria-label="Collapse sidebar">
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>
      <nav className="sidebar-nav" aria-label="Dashboard navigation">
        {groups.map((group) => (
          <div className="nav-group" key={group.label}>
            {!collapsed && <div className="nav-label">{group.label}</div>}
            {group.items.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                  title={collapsed ? item.label : undefined}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  {!collapsed && <span>{item.label}</span>}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>
    </aside>
  )

  return (
    <div className="app-shell">
      <div className="desktop-sidebar">{sidebar}</div>
      {drawerOpen && (
        <div className="mobile-drawer" role="dialog" aria-modal="true" aria-label="Navigation">
          <button className="drawer-backdrop" type="button" aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />
          <div className="drawer-panel">
            <button className="drawer-close" type="button" onClick={() => setDrawerOpen(false)} aria-label="Close navigation"><X size={18} /></button>
            {sidebar}
          </div>
        </div>
      )}
      <main className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu" type="button" onClick={() => setDrawerOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
            <div>
              <div className="breadcrumbs">Workspace / <span>{titles[location.pathname] || 'Page'}</span></div>
              <h1>{titles[location.pathname] || 'Workspace'}</h1>
            </div>
          </div>
          <div className="topbar-actions">
            <div className="channel-select">
              <CircleUserRound size={16} />
              <span>{selectedChannel?.channel_name || 'No channel selected'}</span>
            </div>
            {mode === 'live' && (
              <div className={`backend-status ${backend.status}`} title={backend.error || 'Backend status'}>
                <span /> {backend.status === 'checking' ? 'Checking' : backend.status === 'online' ? 'Backend online' : 'Backend offline'}
              </div>
            )}
            {demoOnly
              ? <span className="demo-badge" title="Frontend-only demo with a bundled sample dataset">Interactive Demo</span>
              : (
                <button
                  className={`mode-toggle ${mode}`}
                  type="button"
                  onClick={() => setMode(mode === 'demo' ? 'live' : 'demo')}
                  title="Switch between the sample demo and your live backend"
                >
                  {mode === 'demo' ? 'Demo' : 'Live'}
                </button>
              )}
            <button className="icon-action" type="button" onClick={() => navigate('/app/analyze')}><Plus size={17} /><span>New analysis</span></button>
            <button className="avatar" type="button" title="Workspace settings" onClick={() => navigate('/app/settings')}>
              <SlidersHorizontal size={17} />
            </button>
          </div>
        </header>
        {mode === 'demo' && (
          <div className="demo-banner" role="note">
            <span className="demo-dot" />
            {synthetic ? 'Interactive demo with a synthetic sample channel' : 'Interactive demo with a recorded analysis'}
            <span>{synthetic
              ? 'Channels, comments and numbers are illustrative, not real YouTube research. No backend or AI is called.'
              : 'Recorded earlier with the full app and replayed in the browser. No backend or AI is called.'}</span>
          </div>
        )}
        <div className="page-content" key={mode === 'demo' ? `demo-${demoVersion}` : 'live'}><Outlet /></div>
      </main>
    </div>
  )
}
