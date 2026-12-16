import { Clock3, ExternalLink } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { SectionHeading, EmptyState } from '../components/ui.jsx'
import { useEffect } from 'react'

export default function HistoryPage() {
  const { mode, history, loadLiveHistory, openLiveAnalysis } = useWorkspace()
  const navigate = useNavigate()

  useEffect(() => {
    if (mode === 'live') loadLiveHistory()
  }, [mode, loadLiveHistory])

  if (mode === 'demo') {
    return (
      <div className="page-stack">
        <SectionHeading eyebrow="Synthetic workspace" title="Analysis History" description="Demo history is illustrative and does not represent real previous API runs." />
        <div className="history-list">
          <article className="history-card">
            <div><span>Synthetic</span><h3>The Build Journal</h3><p>December 12, 2026</p></div>
            <dl><div><dt>Competitors</dt><dd>2</dd></div><div><dt>Comments</dt><dd>264</dd></div><div><dt>Status</dt><dd>Completed</dd></div></dl>
            <button type="button" onClick={() => navigate('/app')}><ExternalLink size={15} /> Open demo</button>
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
