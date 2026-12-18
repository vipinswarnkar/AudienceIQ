import { Link, useSearchParams } from 'react-router-dom'
import { FileText } from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { EmptyState, FeatureUnavailable, SectionHeading } from '../components/ui.jsx'
import { BasisBadge, BriefView, CommentQuote, IntelligenceUnavailable } from '../components/intelligence.jsx'
import { useInsights } from '../components/intelligenceData.js'

export default function ContentStudioPage() {
  const { mode } = useWorkspace()
  const { insights, error, reload } = useInsights()
  const [params, setParams] = useSearchParams()
  const isDemo = mode === 'demo'
  const opportunities = insights?.opportunities?.opportunities || []
  const briefs = insights?.content_briefs || {}
  const withBrief = opportunities.filter((o) => briefs[o.opportunity_id]?.current)
  const selectedId = params.get('opportunity') || withBrief[0]?.opportunity_id
  const opportunity = opportunities.find((o) => o.opportunity_id === selectedId)
  const brief = selectedId ? briefs[selectedId]?.current : null
  const eyebrow = isDemo ? 'Prerecorded briefs · synthetic sample' : 'Live workspace'

  if (error && !opportunities.length) {
    return <div className="page-stack"><SectionHeading eyebrow={eyebrow} title="Content Studio" /><FeatureUnavailable title="Could not load briefs" description={error} onRetry={reload} /></div>
  }
  if (!insights?.opportunities?.version) {
    return <div className="page-stack"><SectionHeading eyebrow={eyebrow} title="Content Studio" /><IntelligenceUnavailable /></div>
  }

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow={eyebrow}
        title="Content Studio"
        description={isDemo
          ? 'Content briefs prepared for each sample opportunity. Copy or download them as text. In the full app, briefs are written by an AI model on request and can be refined in one line.'
          : 'Briefs you generated on the Content Opportunities page. Copy or download them as text.'}
      />
      {withBrief.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No briefs yet"
          description="Generate a brief from any idea on the Content Opportunities page."
          action={<Link className="primary-button" to="/app/opportunities">Open opportunities</Link>}
        />
      ) : (
        <div className="studio-layout">
          <nav className="panel studio-list" aria-label="Briefs">
            {withBrief.map((o) => (
              <button
                type="button"
                key={o.opportunity_id}
                className={`studio-item ${o.opportunity_id === selectedId ? 'active' : ''}`}
                aria-current={o.opportunity_id === selectedId ? 'true' : undefined}
                onClick={() => setParams({ opportunity: o.opportunity_id }, { replace: true })}
              >
                <span>#{o.rank} · {o.opportunity_id}</span>
                <b>{o.suggested_title}</b>
                <BasisBadge basis={o.evidence_basis} label={o.evidence_basis_label} />
              </button>
            ))}
          </nav>
          <article className="panel brief-preview">
            {opportunity && brief ? (
              <>
                <div className="opportunity-head">
                  <span>{opportunity.opportunity_id} · {opportunity.content_format}</span>
                  <BasisBadge basis={opportunity.evidence_basis} label={opportunity.evidence_basis_label} />
                </div>
                <h3 className="studio-title">{opportunity.suggested_title}</h3>
                <BriefView brief={brief} opportunity={opportunity} />
                {opportunity.representative_comments?.length > 0 && (
                  <>
                    <h4 className="studio-subhead">Supporting comments</h4>
                    <div className="comment-quotes">{opportunity.representative_comments.map((c) => <CommentQuote key={c.comment_id} comment={c} />)}</div>
                    {isDemo && <Link className="link-button" to={`/app/comments?opportunity=${opportunity.opportunity_id}`}>View all {opportunity.supporting_comment_count} supporting comments →</Link>}
                  </>
                )}
                {opportunity.evidence_limitations && <p className="muted-note">Limits: {opportunity.evidence_limitations}</p>}
              </>
            ) : <p className="muted-note">No brief recorded for {selectedId}. Pick another idea from the list.</p>}
          </article>
        </div>
      )}
    </div>
  )
}
