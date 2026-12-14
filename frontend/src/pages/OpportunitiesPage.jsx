import { useMemo, useState } from 'react'
import { Plus, Wrench } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { demoOpportunities } from '../data/demo/workspace.js'
import { SectionHeading, FeatureUnavailable } from '../components/ui.jsx'

export default function OpportunitiesPage() {
  const { mode } = useWorkspace()
  const navigate = useNavigate()
  const [sort, setSort] = useState('synthetic')
  const opportunities = useMemo(() => sort === 'own'
    ? [...demoOpportunities].sort((a, b) => b.ownDemand - a.ownDemand)
    : [...demoOpportunities], [sort])

  if (mode === 'live') {
    return (
      <div className="page-stack">
        <SectionHeading eyebrow="Live workspace" title="Content Opportunities" />
        <FeatureUnavailable
          title="Opportunity scoring not yet available"
          description="The planned backend should provide opportunity scores and supporting evidence after audience clustering and gap analysis are implemented."
        />
      </div>
    )
  }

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
