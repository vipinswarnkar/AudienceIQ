import { useMemo, useState } from 'react'
import { Plus, Wrench } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { demoOpportunities } from '../data/demo/workspace.js'
import { SectionHeading, FeatureUnavailable } from '../components/ui.jsx'
import { OpportunityCard, Limitations, IntelligenceUnavailable } from '../components/intelligence.jsx'
import { useInsights, OPPORTUNITY_BASIS_LABELS } from '../components/intelligenceData.js'

export default function OpportunitiesPage() {
  const { mode } = useWorkspace()
  const navigate = useNavigate()
  const [sort, setSort] = useState('synthetic')
  const opportunities = useMemo(() => sort === 'own'
    ? [...demoOpportunities].sort((a, b) => b.ownDemand - a.ownDemand)
    : [...demoOpportunities], [sort])

  if (mode === 'live') return <LiveOpportunities />

  return (
    <div className="page-stack">
      <SectionHeading eyebrow="Synthetic opportunity workspace" title="Content Opportunities" description="These are fictional examples; no real audience evidence or generated score is claimed." action={
        <select className="filter-select" value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort opportunities">
          <option value="synthetic">Synthetic default</option>
          <option value="own">Own demand</option>
        </select>
      } />
      <div className="opportunity-grid">
        {opportunities.map((item) => (
          <article className="opportunity-card" key={item.id}>
            <div className="opportunity-head"><span>Synthetic concept</span><b>Not scored</b></div>
            <h3>{item.title}</h3>
            <p>{item.gap}</p>
            <div className="opportunity-metrics">
              <div><span>Own audience demand</span><b>{item.ownDemand}</b></div>
              <div><span>Competitor audience demand</span><b>{item.competitorDemand}</b></div>
            </div>
            <div className="planned-weights">
              <span>Planned weights</span>
              <div><i style={{ width: '25%' }} /><i style={{ width: '25%' }} /><i style={{ width: '20%' }} /><i style={{ width: '15%' }} /><i style={{ width: '10%' }} /><i style={{ width: '5%' }} /></div>
            </div>
            <div className="evidence-tags">{item.evidence.map((id) => <span key={id}>{id}</span>)}</div>
            <div className="opportunity-actions">
              <button type="button" className="primary-button" onClick={() => navigate('/app/studio')}><Wrench size={15} /> Generate brief</button>
              <button type="button" className="secondary-button" onClick={() => navigate('/app/planner')}><Plus size={15} /> Add to planner</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}

function LiveOpportunities() {
  const { analysisId } = useWorkspace()
  const { insights, error, reload } = useInsights()
  const [basis, setBasis] = useState('all')
  const data = insights?.opportunities || {}
  const items = data.opportunities || []
  const briefs = insights?.content_briefs || {}

  if (error && !items.length) {
    return <div className="page-stack"><SectionHeading eyebrow="Live workspace" title="Content Opportunities" /><FeatureUnavailable title="Could not load opportunities" description={error} onRetry={reload} /></div>
  }
  if (!data.version) {
    return <div className="page-stack"><SectionHeading eyebrow="Live workspace" title="Content Opportunities" /><IntelligenceUnavailable /></div>
  }
  const bases = [...new Set(items.map((o) => o.evidence_basis))]
  const visible = basis === 'all' ? items : items.filter((o) => o.evidence_basis === basis)

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="Live workspace"
        title="Content Opportunities"
        description="Audience feelings turned into video ideas. Every idea is labeled with what it is based on; only explicit demand means viewers asked for it."
        action={
          <select className="filter-select" value={basis} onChange={(e) => setBasis(e.target.value)} aria-label="Filter by evidence basis">
            <option value="all">All evidence types</option>
            {bases.map((b) => <option key={b} value={b}>{OPPORTUNITY_BASIS_LABELS[b] || b}</option>)}
          </select>
        }
      />
      {!data.has_explicit_demand && (
        <div className="info-banner">No comment in this analysis explicitly asked for a video, so ideas come from inferred interests, preferences, your uploads, competitors and your niche.</div>
      )}
      <div className="opportunity-grid">
        {visible.map((item) => (
          <OpportunityCard key={item.opportunity_id} opportunity={item} analysisId={analysisId} initialBrief={briefs[item.opportunity_id]} />
        ))}
      </div>
      <article className="panel">
        <SectionHeading eyebrow="Transparent ranking" title="How ideas are ordered" description={data.ranking_method} />
        <Limitations items={data.limitations} />
      </article>
    </div>
  )
}
