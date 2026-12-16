import { ExternalLink } from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { SectionHeading, FeatureUnavailable } from '../components/ui.jsx'
import { ThemeCard, BasisBadge } from '../components/intelligence.jsx'
import { useInsights } from '../components/intelligenceData.js'

export default function CompetitorsPage() {
  const { mode, competitors, selectedChannel, processedComments } = useWorkspace()
  const { insights } = useInsights()
  const themes = mode === 'live' ? (insights?.audience_signals?.themes || []) : []
  const sharedThemes = themes.filter((t) => t.source_type === 'both')
  const competitorThemes = themes.filter((t) => t.source_type === 'competitor')
  const competitorIdeas = mode === 'live'
    ? (insights?.opportunities?.opportunities || []).filter((o) => o.evidence_basis === 'competitor_inspired')
    : []
  if (mode === 'live' && competitors.length === 0) {
    return (
      <div className="page-stack">
        <SectionHeading eyebrow="Live workspace" title="Competitor intelligence" />
        <FeatureUnavailable
          title="No live competitor data"
          description="A REST analysis endpoint is required before real competitor discovery and semantic similarity scores can be displayed."
        />
      </div>
    )
  }

  return (
    <div className="page-stack">
      <SectionHeading eyebrow={mode === 'demo' ? 'Synthetic competitor workspace' : 'Live competitor workspace'} title="Competitor intelligence" description="Semantic relevance reflects real cosine similarity only in Live mode. Demo scores are illustrative synthetic values." />
      <article className="panel own-channel-summary">
        <div className="channel-avatar">{selectedChannel?.channel_name?.charAt(0) || 'A'}</div>
        <div><span>Own channel</span><h3>{selectedChannel?.channel_name || 'Unavailable'}</h3><p>{selectedChannel?.description || 'No live channel description available.'}</p></div>
        <div className="summary-stat"><span>Subscribers</span><b>{selectedChannel?.subscriber_count?.toLocaleString() || 'Unavailable'}</b></div>
        <div className="summary-stat"><span>Total videos</span><b>{selectedChannel?.video_count?.toLocaleString() || 'Unavailable'}</b></div>
      </article>
      <div className="competitor-grid">
        {competitors.map((competitor) => (
          <article className="competitor-card" key={competitor.channel_id}>
            <div className="competitor-card-head">
              <div className="channel-avatar">{competitor.channel_name.charAt(0)}</div>
              <div><span>Rank {competitor.rank}</span><h3>{competitor.channel_name}</h3></div>
              {competitor.channel_url && <a href={competitor.channel_url} target="_blank" rel="noreferrer" aria-label="Open channel"><ExternalLink size={16} /></a>}
            </div>
            <p>{competitor.description || 'No description available.'}</p>
            <div className="competitor-score">
              <span>Semantic similarity</span>
              <b>{competitor.similarity_score?.toFixed(2) ?? 'Unavailable'}</b>
            </div>
            <div className="tag-list">{competitor.matched_keywords?.map((tag) => <span key={tag}>{tag}</span>)}</div>
            <div className="competitor-mini-stats">
              <div><span>Subscribers</span><b>{competitor.subscriber_count?.toLocaleString() ?? 'Unavailable'}</b></div>
              <div><span>Comments</span><b>{competitor.comments_collected ?? processedComments.filter((c) => c.channel_id === competitor.channel_id).length}</b></div>
            </div>
            <div className="recent-videos">
              <span>Recent videos</span>
              {competitor.recent_videos?.length ? competitor.recent_videos.map((video) => (
                video.url ? <a href={video.url} target="_blank" rel="noreferrer" key={video.video_id}>{video.title}</a> : <b key={video.video_id}>{video.title}</b>
              )) : <small>Unavailable</small>}
            </div>
          </article>
        ))}
      </div>
      {mode === 'live' && themes.length > 0 && (
        <>
          <article className="panel">
            <SectionHeading eyebrow="Shared interests" title="Themes in both your and competitor audiences" description="Comments from both sides land in the same theme." />
            {sharedThemes.length ? <div className="theme-grid">{sharedThemes.map((t) => <ThemeCard key={t.theme_id} theme={t} />)}</div> : <p className="muted-note">No theme mixes comments from both audiences in this analysis.</p>}
          </article>
          <article className="panel">
            <SectionHeading eyebrow="Differentiation" title="What competitor audiences talk about that yours does not" description="Themes found only in competitor comments. Cover them in your own voice rather than copying titles." />
            {competitorThemes.length ? <div className="theme-grid">{competitorThemes.map((t) => <ThemeCard key={t.theme_id} theme={t} />)}</div> : <p className="muted-note">No competitor-only themes were found.</p>}
            {competitorIdeas.length > 0 && (
              <div className="evidence-list">{competitorIdeas.map((o) => (
                <div key={o.opportunity_id}><BasisBadge basis={o.evidence_basis} label={o.evidence_basis_label} /> <b>{o.suggested_title}</b><p>{o.differentiation_angle}</p></div>
              ))}</div>
            )}
          </article>
        </>
      )}
      {mode === 'demo' && (
        <article className="panel">
          <SectionHeading eyebrow="Synthetic comparison" title="Channel comparison" />
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Channel</th><th>Subscribers</th><th>Views</th><th>Similarity</th><th>Matched comments</th></tr></thead>
              <tbody>
                {competitors.map((item) => (
                  <tr key={item.channel_id}>
                    <td>{item.channel_name}</td><td>{item.subscriber_count?.toLocaleString()}</td><td>{item.view_count?.toLocaleString()}</td>
                    <td>{item.similarity_score.toFixed(2)}</td><td>{item.comments_collected}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      )}
    </div>
  )
}
