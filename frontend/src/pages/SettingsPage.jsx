import { useState } from 'react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { API_BASE_URL } from '../services/apiClient.js'
import { SectionHeading } from '../components/ui.jsx'

export default function SettingsPage() {
  const { mode, setMode, backend, selectedChannel } = useWorkspace()
  const [reduced, setReduced] = useState(() => localStorage.getItem('audienceiq-reduced-motion') === 'true')
  function toggleReduced(value) {
    setReduced(value)
    localStorage.setItem('audienceiq-reduced-motion', String(value))
    document.documentElement.dataset.reducedMotion = value ? 'true' : 'false'
  }
  function clearPlanner() {
    localStorage.removeItem('audienceiq-planner')
  }

  return (
    <div className="page-stack">
      <SectionHeading eyebrow="Workspace configuration" title="Settings" />
      <div className="settings-grid">
        <article className="panel">
          <SectionHeading eyebrow="Connection" title="Backend" />
          <dl className="settings-list">
            <div><dt>API base URL</dt><dd>{API_BASE_URL}</dd></div>
            <div><dt>Health status</dt><dd><span className={`status-pill ${backend.status}`}>{backend.status}</span></dd></div>
            <div><dt>Current channel</dt><dd>{selectedChannel?.channel_name || 'No channel selected'}</dd></div>
          </dl>
        </article>
        <article className="panel">
          <SectionHeading eyebrow="Workspace mode" title="Demo and Live" />
          <div className="settings-toggle-row"><div><b>Application mode</b><p>Switch between synthetic demo evidence and actual backend data.</p></div><button type="button" className={`mode-toggle ${mode}`} onClick={() => setMode(mode === 'demo' ? 'live' : 'demo')}>{mode}</button></div>
          <div className="settings-toggle-row"><div><b>Reduced motion</b><p>Reduce interface and React Bits animation movement.</p></div><input type="checkbox" checked={reduced} onChange={(event) => toggleReduced(event.target.checked)} /></div>
        </article>
        <article className="panel">
          <SectionHeading eyebrow="Analysis preferences" title="Configured limits" />
          <dl className="settings-list">
            <div><dt>Maximum own videos</dt><dd>5</dd></div><div><dt>Maximum competitors</dt><dd>3</dd></div>
            <div><dt>Competitor videos</dt><dd>3</dd></div><div><dt>Comments per video</dt><dd>50</dd></div>
          </dl>
          <small>These values reflect backend configuration and are displayed, not edited here.</small>
        </article>
        <article className="panel">
          <SectionHeading eyebrow="Local data" title="Planner storage" />
          <p>Planner entries are stored only in this browser using localStorage.</p>
          <button className="danger-button" type="button" onClick={clearPlanner}>Clear local planner data</button>
        </article>
      </div>
    </div>
  )
}
