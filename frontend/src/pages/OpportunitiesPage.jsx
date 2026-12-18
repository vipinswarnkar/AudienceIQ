import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { FeatureUnavailable, SectionHeading } from '../components/ui.jsx'
import { BasisBadge, IntelligenceUnavailable, Limitations, OpportunityCard } from '../components/intelligence.jsx'
import { OPPORTUNITY_BASIS_LABELS, humanize, useInsights } from '../components/intelligenceData.js'

const BASIS_HELP = {
  explicit_audience_demand: 'Viewers directly asked for it.',
  inferred_audience_interest: 'Read from feelings such as nostalgia, relatability, curiosity or frustration.',
  audience_preference: 'Viewers praised something specific and want more of it.',
  content_continuation: 'Builds on one of your uploads that did well for your channel.',
  competitor_inspired: 'Seen in a competitor audience, to cover in your own voice.',
  niche_based_creative_suggestion: 'A creative idea from your niche, with no comment evidence.',
}

const SORTS = {
  rank: { label: 'Recommended order', fn: (a, b) => a.rank - b.rank },
  evidence: { label: 'Most supporting comments', fn: (a, b) => (b.supporting_comment_count || 0) - (a.supporting_comment_count || 0) || a.rank - b.rank },
  videos: { label: 'Most source videos', fn: (a, b) => (b.supporting_video_ids?.length || 0) - (a.supporting_video_ids?.length || 0) || a.rank - b.rank },
}

export default function OpportunitiesPage() {
  const { mode, analysisId } = useWorkspace()
  const { insights, error, reload } = useInsights()
  const [params] = useSearchParams()
  const focus = params.get('focus')
  const [basis, setBasis] = useState(params.get('basis') || 'all')
  const [emotion, setEmotion] = useState('all')
  const [sort, setSort] = useState('rank')
  const data = insights?.opportunities || {}
  const items = data.opportunities || []
  const briefs = insights?.content_briefs || {}
  const eyebrow = mode === 'demo' ? 'Sample channel · synthetic data' : 'Live workspace'

  useEffect(() => {
    if (!focus) return
    const timer = setTimeout(() => document.getElementById(`opportunity-${focus}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150)
    return () => clearTimeout(timer)
  }, [focus])

  if (error && !items.length) {
    return <div className="page-stack"><SectionHeading eyebrow={eyebrow} title="Content Opportunities" /><FeatureUnavailable title="Could not load opportunities" description={error} onRetry={reload} /></div>
  }
  if (!data.version) {
    return <div className="page-stack"><SectionHeading eyebrow={eyebrow} title="Content Opportunities" /><IntelligenceUnavailable /></div>
  }
  const counts = items.reduce((acc, o) => ({ ...acc, [o.evidence_basis]: (acc[o.evidence_basis] || 0) + 1 }), {})
  const emotions = [...new Set(items.map((o) => o.expressed_emotion).filter((e) => e && e !== 'unknown'))]
  const visible = items
    .filter((o) => (basis === 'all' || o.evidence_basis === basis) && (emotion === 'all' || o.expressed_emotion === emotion))
    .sort(SORTS[sort].fn)

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow={eyebrow}
        title="Content Opportunities"
        description="Audience feelings turned into video ideas. Each idea says what it is based on: only explicit demand means viewers asked for it."
      />
      <div className="basis-legend" role="group" aria-label="Filter by evidence basis">
        <button type="button" className={`basis-filter ${basis === 'all' ? 'active' : ''}`} onClick={() => setBasis('all')} aria-pressed={basis === 'all'}>
          <b>All ideas</b><span className="basis-count">{items.length}</span>
        </button>
        {Object.keys(OPPORTUNITY_BASIS_LABELS).map((key) => (
          <button type="button" key={key} className={`basis-filter ${basis === key ? 'active' : ''}`} onClick={() => setBasis(key)} aria-pressed={basis === key} disabled={!counts[key]} title={BASIS_HELP[key]}>
            <BasisBadge basis={key} />
            <span className="basis-count">{counts[key] || 0}</span>
            <small>{BASIS_HELP[key]}</small>
          </button>
        ))}
      </div>
      <div className="filter-bar">
        <select className="filter-select" value={emotion} onChange={(e) => setEmotion(e.target.value)} aria-label="Filter by emotion">
          <option value="all">All emotions</option>
          {emotions.map((e) => <option key={e} value={e}>{humanize(e)}</option>)}
        </select>
        <select className="filter-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort opportunities">
          {Object.entries(SORTS).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
        </select>
        <span className="muted-note">{visible.length} of {items.length} ideas</span>
      </div>
      {!data.has_explicit_demand && (
        <div className="info-banner">No comment in this analysis explicitly asked for a video, so ideas come from inferred interests, preferences, your uploads, competitors and your niche.</div>
      )}
      {visible.length ? (
        <div className="opportunity-grid">
          {visible.map((item) => (
            <OpportunityCard key={item.opportunity_id} opportunity={item} analysisId={analysisId} initialBrief={briefs[item.opportunity_id]} highlighted={focus === item.opportunity_id} />
          ))}
        </div>
      ) : <p className="muted-note">No ideas match these filters.</p>}
      <article className="panel">
        <SectionHeading eyebrow="Transparent ranking" title="How ideas are ordered" description={data.ranking_method} />
        <Limitations items={data.limitations} />
      </article>
    </div>
  )
}
