import { useEffect, useState } from 'react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { API_BASE_URL } from '../services/apiClient.js'
import { SectionHeading } from '../components/ui.jsx'
import { getPublicSettings } from '../services/channelApi.js'

const PRESET_LABELS = { quick: 'Quick', standard: 'Standard', deep: 'Deep' }
const LIMIT_ROWS = [
  ['max_videos', 'Own videos'],
  ['max_competitors', 'Competitors'],
  ['max_competitor_videos', 'Videos per competitor'],
  ['max_comments_per_video', 'Comments per video'],
]

function formatSeconds(value) {
  if (value == null) return 'Unknown'
  if (value === 0) return 'Off'
  if (value >= 3600) return `${Math.round(value / 3600)} h`
  if (value >= 60) return `${Math.round(value / 60)} min`
  return `${value} s`
}

let lastDemoReset = 0

export default function SettingsPage() {
  const { mode, setMode, backend, selectedChannel, demoOnly, resetDemo } = useWorkspace()
  const isDemo = mode === 'demo'
  // Reset remounts this page, so remember the confirmation outside component state.
  const [resetDone] = useState(() => Date.now() - lastDemoReset < 4000)
  const [config, setConfig] = useState(null)
  const [configError, setConfigError] = useState(null)
  const [defaultPreset, setDefaultPreset] = useState(() => localStorage.getItem('audienceiq-default-preset') || 'standard')
  useEffect(() => {
    if (isDemo) return undefined
    const controller = new AbortController()
    getPublicSettings(controller.signal).then((result) => {
      if (result.error?.cancelled) return
      if (result.error) setConfigError(result.error.message)
      else setConfig(result.data)
    })
    return () => controller.abort()
  }, [backend.status, isDemo])
  function chooseDefaultPreset(value) {
    setDefaultPreset(value)
    localStorage.setItem('audienceiq-default-preset', value)
  }
  const [reduced, setReduced] = useState(() => localStorage.getItem('audienceiq-reduced-motion') === 'true')
  function toggleReduced(value) {
    setReduced(value)
    localStorage.setItem('audienceiq-reduced-motion', String(value))
    document.documentElement.dataset.reducedMotion = value ? 'true' : 'false'
  }
  const [plannerCleared, setPlannerCleared] = useState(false)
  function clearPlanner() {
    localStorage.removeItem('audienceiq-planner')
    setPlannerCleared(true)
  }
  function runReset() {
    lastDemoReset = Date.now()
    resetDemo()
  }

  return (
    <div className="page-stack">
      <SectionHeading eyebrow="Workspace configuration" title="Settings" />
      <div className="settings-grid">
        {isDemo && (
          <article className="panel">
            <SectionHeading eyebrow="Interactive demo" title="Reset demo" />
            <p>Clears the chat history, planner and anything else the demo saved in this browser, and returns every page to its starting state. The sample dataset itself never changes.</p>
            <button className="danger-button" type="button" onClick={runReset}>Reset demo</button>
            {resetDone && <p className="muted-note" role="status">Demo reset. Saved chat and planner entries were cleared.</p>}
          </article>
        )}
        <article className="panel">
          <SectionHeading eyebrow="Connection" title="Backend" />
          {isDemo ? (
            <dl className="settings-list">
              <div><dt>Backend</dt><dd>Not used. The demo runs entirely in your browser.</dd></div>
              <div><dt>API keys</dt><dd>None needed</dd></div>
              <div><dt>Current channel</dt><dd>{selectedChannel?.channel_name || 'No channel selected'}</dd></div>
            </dl>
          ) : (
            <dl className="settings-list">
              <div><dt>API base URL</dt><dd>{API_BASE_URL}</dd></div>
              <div><dt>Health status</dt><dd><span className={`status-pill ${backend.status}`}>{backend.status}</span></dd></div>
              <div><dt>Current channel</dt><dd>{selectedChannel?.channel_name || 'No channel selected'}</dd></div>
            </dl>
          )}
        </article>
        <article className="panel">
          <SectionHeading eyebrow="Workspace" title={demoOnly ? 'Display' : 'Demo and Live'} />
          {demoOnly
            ? <div className="settings-toggle-row"><div><b>Interactive demo build</b><p>This deployment only contains the demo. Run the full-stack app locally with VITE_APP_MODE=live for live analysis.</p></div></div>
            : <div className="settings-toggle-row"><div><b>Application mode</b><p>Switch between the sample demo and your live backend.</p></div><button type="button" className={`mode-toggle ${mode}`} onClick={() => setMode(mode === 'demo' ? 'live' : 'demo')}>{mode}</button></div>}
          <div className="settings-toggle-row"><div><b>Reduced motion</b><p>Reduce interface and React Bits animation movement.</p></div><input type="checkbox" checked={reduced} onChange={(event) => toggleReduced(event.target.checked)} /></div>
        </article>
        <article className="panel settings-wide">
          <SectionHeading eyebrow="Analysis presets" title="Collection limits" description="Pick the preset the Analyze page starts with. You can still change each limit there before running an analysis." />
          {config ? (
            <div className="table-wrap">
              <table className="data-table preset-table">
                <thead>
                  <tr><th>Limit</th>{Object.keys(config.presets).map((name) => (
                    <th key={name}>
                      <button type="button" className={`preset-choice ${defaultPreset === name ? 'active' : ''}`} onClick={() => chooseDefaultPreset(name)} aria-pressed={defaultPreset === name}>
                        {PRESET_LABELS[name] || name}{defaultPreset === name ? ' · default' : ''}
                      </button>
                    </th>
                  ))}<th>Maximum</th></tr>
                </thead>
                <tbody>
                  {LIMIT_ROWS.map(([key, label]) => (
                    <tr key={key}><td>{label}</td>{Object.entries(config.presets).map(([name, limits]) => <td key={name}>{limits[key]}</td>)}<td>{config.maximums[key]}</td></tr>
                  ))}
                  <tr><td>Most comments collected</td>{Object.entries(config.presets).map(([name, l]) => (
                    <td key={name}>{(l.max_videos * l.max_comments_per_video + l.max_competitors * l.max_competitor_videos * l.max_comments_per_video).toLocaleString()}</td>
                  ))}<td /></tr>
                </tbody>
              </table>
            </div>
          ) : <p className="muted-note">{isDemo ? 'Collection presets come from the backend and are not part of the interactive demo.' : configError ? `Could not load settings: ${configError}` : 'Loading backend settings…'}</p>}
        </article>
        <article className="panel">
          <SectionHeading eyebrow="Backend configuration" title="Collection speed" />
          {isDemo && <p className="muted-note">Backend configuration is not part of the interactive demo.</p>}
          {config && (
            <dl className="settings-list">
              <div><dt>Parallel YouTube requests</dt><dd>{config.collection.youtube_max_workers}</dd></div>
              <div><dt>Comment pages per video (max)</dt><dd>{config.collection.max_comment_pages_per_video}</dd></div>
              <div><dt>Share of recent comments</dt><dd>{Math.round(config.collection.recent_comment_fraction * 100)}%</dd></div>
              <div><dt>YouTube response cache</dt><dd>{formatSeconds(config.collection.youtube_cache_ttl_seconds)}</dd></div>
              <div><dt>Job timeout</dt><dd>{formatSeconds(config.collection.analysis_job_timeout_seconds)}</dd></div>
            </dl>
          )}
          <small className="muted-note">Change these in backend/.env and restart the backend.</small>
        </article>
        <article className="panel">
          <SectionHeading eyebrow="Backend configuration" title="AI and themes" />
          {isDemo && <p className="muted-note">No AI model is used in the interactive demo.</p>}
          {config && (
            <dl className="settings-list">
              <div><dt>AI model</dt><dd>{config.ai.model || 'Not configured'}</dd></div>
              <div><dt>Fallback models</dt><dd>{config.ai.fallback_model_count}</dd></div>
              <div><dt>AI timeout / retries</dt><dd>{formatSeconds(config.ai.timeout_seconds)} / {config.ai.max_retries}</dd></div>
              <div><dt>Minimum theme size</dt><dd>{config.intelligence.min_theme_size} comments</dd></div>
              <div><dt>Themes named per AI call</dt><dd>{config.intelligence.themes_per_llm_call}</dd></div>
            </dl>
          )}
          <small className="muted-note">API keys are never shown here.</small>
        </article>
        {!isDemo && (
          <article className="panel">
            <SectionHeading eyebrow="Local data" title="Planner storage" />
            <p>Planner entries are stored only in this browser using localStorage.</p>
            <button className="danger-button" type="button" onClick={clearPlanner}>Clear local planner data</button>
            {plannerCleared && <p className="muted-note" role="status">Planner data cleared.</p>}
          </article>
        )}
      </div>
    </div>
  )
}
