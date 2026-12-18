import { Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { FeatureUnavailable, SectionHeading } from '../components/ui.jsx'
import { BasisBadge, ThemeCard } from '../components/intelligence.jsx'
import { humanize, useInsights } from '../components/intelligenceData.js'

function topEntries(values, n = 3) {
  const counts = {}
  for (const v of values) if (v && v !== 'unknown') counts[v] = (counts[v] || 0) + 1
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, n)
}

export default function CompetitorsPage() {
  const { mode, competitors, selectedChannel, processedComments } = useWorkspace()
  const { insights } = useInsights()
  const isDemo = mode === 'demo'
  const themes = insights?.audience_signals?.themes || []
  const themeById = Object.fromEntries(themes.map((t) => [t.theme_id, t]))
  const sharedThemes = themes.filter((t) => t.source_type === 'both')
  const competitorThemes = themes.filter((t) => t.source_type === 'competitor')
  const competitorIdeas = (insights?.opportunities?.opportunities || []).filter((o) => o.evidence_basis === 'competitor_inspired')

  if (!competitors.length) {
    return (
      <div className="page-stack">
        <SectionHeading eyebrow="Live workspace" title="Competitor intelligence" />
        <FeatureUnavailable title="No competitor data" description="Run or reopen a completed analysis to see competitors discovered for your niche." />
      </div>
    )
  }

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow={isDemo ? 'Fictional competitors · synthetic data' : 'Live competitor workspace'}
        title="Competitor intelligence"
        description="Competitor signals are kept separate from your own audience. Use them to find what to cover in your own voice, not to copy titles."
      />
      <article className="panel own-channel-summary">
        <div className="channel-avatar">{selectedChannel?.channel_name?.charAt(0) || 'A'}</div>
        <div><span>Your channel</span><h3>{selectedChannel?.channel_name || 'Unavailable'}</h3><p>{selectedChannel?.description || 'No channel description available.'}</p></div>
        <div className="summary-stat"><span>Subscribers</span><b>{selectedChannel?.subscriber_count?.toLocaleString() || 'Unavailable'}</b></div>
        <div className="summary-stat"><span>Total videos</span><b>{selectedChannel?.video_count?.toLocaleString() || 'Unavailable'}</b></div>
      </article>
      <div className="competitor-grid">
        {competitors.map((competitor) => {
          const comments = processedComments.filter((c) => c.channel_id === competitor.channel_id || c.channel_name === competitor.channel_name)
          const usable = comments.filter((c) => c.embedding_eligible !== false)
          const emotions = topEntries(usable.map((c) => c.emotion))
          const themeIds = topEntries(usable.map((c) => c.theme_id), 3)
          const feedback = [...usable].sort((a, b) => (b.like_count || 0) - (a.like_count || 0))[0]
          return (
            <article className="competitor-card" key={competitor.channel_id}>
              <div className="competitor-card-head">
                <div className="channel-avatar">{competitor.channel_name.charAt(0)}</div>
                <div><span>Rank {competitor.rank}</span><h3>{competitor.channel_name}</h3></div>
                {competitor.channel_url && <a href={competitor.channel_url} target="_blank" rel="noreferrer" aria-label="Open channel"><ExternalLink size={16} /></a>}
              </div>
              <p>{competitor.description || 'No description available.'}</p>
              <div className="competitor-score">
                <span>Niche similarity{isDemo ? ' (illustrative)' : ''}</span>
                <b>{competitor.similarity_score?.toFixed(2) ?? 'Unavailable'}</b>
              </div>
              <div className="tag-list">{competitor.matched_keywords?.map((tag) => <span key={tag}>{tag}</span>)}</div>
              <div className="competitor-mini-stats">
                <div><span>Subscribers</span><b>{competitor.subscriber_count?.toLocaleString() ?? 'Unavailable'}</b></div>
                <div><span>Comments analyzed</span><b>{competitor.comments_collected ?? comments.length}</b></div>
              </div>
              <div className="recent-videos">
                <span>Topics covered</span>
                {competitor.recent_videos?.length ? competitor.recent_videos.map((video) => (
                  video.url ? <a href={video.url} target="_blank" rel="noreferrer" key={video.video_id}>{video.title}</a> : <b key={video.video_id}>{video.title}</b>
                )) : <small>Unavailable</small>}
              </div>
              {emotions.length > 0 && (
                <div className="recent-videos">
                  <span>Audience emotions</span>
                  <div className="tag-list">{emotions.map(([name, count]) => <span key={name} className="emotion-tag">{humanize(name)} · {count}</span>)}</div>
                </div>
              )}
              {themeIds.length > 0 && (
                <div className="recent-videos">
                  <span>Audience interests</span>
                  {themeIds.map(([id]) => themeById[id] && <small key={id}>{themeById[id].underlying_interest} <Link to={`/app/audience?theme=${id}`}>({id})</Link></small>)}
                </div>
              )}
              {feedback && (
                <div className="recent-videos">
                  <span>Most liked feedback</span>
                  <small>“{feedback.original_text || feedback.cleaned_text}”{isDemo && <> <Link to={`/app/comments?ids=${feedback.comment_id}`}>{feedback.comment_id}</Link></>}</small>
                </div>
              )}
            </article>
          )
        })}
      </div>
      {themes.length > 0 && (
        <>
          <article className="panel">
            <SectionHeading eyebrow="Shared interests" title="Themes in both your and competitor audiences" description="Comments from both sides land in the same theme. Proven interest, but also more competition." />
            {sharedThemes.length ? <div className="theme-grid">{sharedThemes.map((t) => <ThemeCard key={t.theme_id} theme={t} />)}</div> : <p className="muted-note">No theme mixes comments from both audiences in this analysis.</p>}
          </article>
          <article className="panel">
            <SectionHeading eyebrow="Differentiation" title="What competitor audiences talk about that yours does not" description="Themes found only in competitor comments. Your audience has not shown this interest yet." />
            {competitorThemes.length ? <div className="theme-grid">{competitorThemes.map((t) => <ThemeCard key={t.theme_id} theme={t} />)}</div> : <p className="muted-note">No competitor-only themes were found.</p>}
          </article>
          {competitorIdeas.length > 0 && (
            <article className="panel">
              <SectionHeading eyebrow="How to stand apart" title="Competitor-inspired ideas, in your voice" />
              <div className="evidence-list">{competitorIdeas.map((o) => (
                <Link className="evidence-row-button" key={o.opportunity_id} to={`/app/opportunities?focus=${o.opportunity_id}`}>
                  <b><BasisBadge basis={o.evidence_basis} label={o.evidence_basis_label} /> {o.suggested_title}</b>
                  <p>{o.differentiation_angle}</p>
                </Link>
              ))}</div>
            </article>
          )}
        </>
      )}
    </div>
  )
}
