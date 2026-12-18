import { Clock3, ExternalLink } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { SectionHeading, EmptyState } from '../components/ui.jsx'
import { useEffect } from 'react'

export default function HistoryPage() {
  const { mode, history, loadLiveHistory, openLiveAnalysis, currentAnalysis, statistics } = useWorkspace()
  const navigate = useNavigate()

  useEffect(() => {
    if (mode === 'live') loadLiveHistory()
  }, [mode, loadLiveHistory])

  if (mode === 'demo') {
    return (
      <div className="page-stack">
        <SectionHeading eyebrow="Interactive demo" title="Analysis History" description="The demo contains one sample analysis. In the full app, every analysis is saved and can be reopened or retried here." />
        <div className="history-list">
          <article className="history-card">
            <div><span>{currentAnalysis?.dataset_info?.label || 'Sample'}</span><h3>{currentAnalysis?.channel?.channel_name}</h3><p>{currentAnalysis?.dataset_info?.analyzed_at ? new Date(currentAnalysis.dataset_info.analyzed_at).toLocaleDateString() : 'Date unavailable'}</p></div>
            <dl><div><dt>Competitors</dt><dd>{statistics?.competitor_count ?? 0}</dd></div><div><dt>Comments</dt><dd>{statistics?.total_collected_comments ?? 0}</dd></div><div><dt>Status</dt><dd>Completed</dd></div></dl>
            <button type="button" onClick={() => navigate('/app')}><ExternalLink size={15} /> Open</button>
          </article>
        </div>
      </div>
    )
  }

  return (
    <div className="page-stack">
      <SectionHeading eyebrow="Local session history" title="Analysis History" />
      {history.length ? (
        <div className="history-list">
          {history.map((item) => (
            <article className="history-card" key={item.id}>
              <div><span>{item.status}</span><h3>{item.channel}</h3><p>{new Date(item.date).toLocaleString()}</p></div>
              <dl><div><dt>Competitors</dt><dd>{item.competitors}</dd></div><div><dt>Comments</dt><dd>{item.comments}</dd></div></dl>
              <button type="button" onClick={async () => {
                const opened = await openLiveAnalysis(item.analysisId || item.id)
                if (opened) navigate('/app')
              }}><ExternalLink size={15} /> Open</button>
            </article>
          ))}
        </div>
      ) : <EmptyState icon={Clock3} title="No live analysis history" description="Completed live analysis sessions will appear here only after a persistent or session-level result exists." />}
    </div>
  )
}
