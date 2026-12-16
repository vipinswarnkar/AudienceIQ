import { useState } from 'react'
import { ExternalLink, FileText, RefreshCw, Sparkles, Wand2 } from 'lucide-react'
import { generateBrief, refineBrief } from '../services/analysisApi.js'
import { OPPORTUNITY_BASIS_LABELS, humanize } from './intelligenceData.js'

export function BasisBadge({ basis, label }) {
  return <span className={`basis-badge basis-${basis}`}>{label || OPPORTUNITY_BASIS_LABELS[basis] || humanize(basis)}</span>
}

export function DistributionBars({ distribution, limit = 8 }) {
  const counts = Object.entries(distribution?.counts || {}).filter(([name]) => name !== 'unknown').slice(0, limit)
  const denominator = distribution?.denominator || 0
  if (!denominator || counts.length === 0) return <p className="muted-note">No labeled comments in this group.</p>
  const max = Math.max(...counts.map(([, value]) => value))
  return (
    <div className="distribution-bars">
      {counts.map(([name, value]) => (
        <div className="distribution-row" key={name}>
          <span>{humanize(name)}</span>
          <div className="distribution-track"><i style={{ width: `${(value / max) * 100}%` }} /></div>
          <b>{value} / {denominator} <small>({Math.round((value / denominator) * 100)}%)</small></b>
        </div>
      ))}
      <small className="muted-note">{distribution.note}</small>
    </div>
  )
}

export function CommentQuote({ comment }) {
  return (
    <div className="comment-quote">
      <p>“{comment.text}”</p>
      <small>
        <span className={`source-pill ${comment.source_type}`}>{comment.source_type === 'competitor' ? comment.channel_name || 'Competitor' : 'Your audience'}</span>
        {comment.video_title && <> on {comment.video_title}</>}
        {comment.like_count ? <> · {comment.like_count} likes</> : null}
        {comment.comment_url && <a href={comment.comment_url} target="_blank" rel="noreferrer" aria-label="Open comment on YouTube"> <ExternalLink size={11} /></a>}
      </small>
    </div>
  )
}

export function ThemeCard({ theme }) {
  const [open, setOpen] = useState(false)
  const comments = theme.representative_comments || []
  return (
    <article className="theme-card">
      <div className="theme-card-head">
        <span>{theme.theme_id} · {humanize(theme.source_type === 'both' ? 'own and competitor' : theme.source_type)}</span>
        <b>{theme.supporting_comment_count} comments · {theme.distinct_video_count} videos</b>
      </div>
      <h3>{theme.title || (theme.keywords || []).slice(0, 3).join(', ') || 'Unnamed theme'}</h3>
      {theme.description && <p>{theme.description}</p>}
      <div className="tag-list">
        {theme.expressed_emotion && theme.expressed_emotion !== 'unknown' && <span className="emotion-tag">{humanize(theme.expressed_emotion)}</span>}
        {theme.audience_intent && theme.audience_intent !== 'unknown' && <span>{humanize(theme.audience_intent)}</span>}
        {(theme.keywords || []).slice(0, 4).map((word) => <span key={word}>{word}</span>)}
      </div>
      {theme.underlying_interest && <p className="theme-interest"><b>Underlying interest:</b> {theme.underlying_interest}</p>}
      {comments.length > 0 && (
        <button type="button" className="link-button" onClick={() => setOpen(!open)}>
          {open ? 'Hide' : 'Show'} {comments.length} representative comments
        </button>
      )}
      {open && <div className="comment-quotes">{comments.map((c) => <CommentQuote key={c.comment_id} comment={c} />)}</div>}
      {theme.interpretation_limitations && <small className="muted-note">Limits: {theme.interpretation_limitations}</small>}
    </article>
  )
}

export function ChannelDnaPanel({ dna }) {
  if (!dna?.verified) return null
  const { verified, inferred = {} } = dna
  const cadence = verified.upload_cadence || {}
  return (
    <div className="dna-grid">
      <div className="dna-block">
        <span className="eyebrow">Verified from public data</span>
        <dl>
          <dt>Videos analyzed</dt><dd>{verified.videos_analyzed ?? 'Unknown'}</dd>
          <dt>Upload cadence</dt><dd>{cadence.median_days_between_uploads != null ? `About every ${cadence.median_days_between_uploads} days` : 'Unknown'}</dd>
          <dt>Median views (analyzed)</dt><dd>{verified.relative_performance?.median_views?.toLocaleString?.() ?? 'Unknown'}</dd>
        </dl>
        {dna.top_performing_videos?.length > 0 && (
          <>
            <span className="eyebrow">Above typical for this channel</span>
            <ul className="plain-list">{dna.top_performing_videos.slice(0, 3).map((v) => <li key={v.video_id}>{v.title} <small>({v.views_vs_median}× median)</small></li>)}</ul>
          </>
        )}
      </div>
      <div className="dna-block">
        <span className="eyebrow">Inferred (may be wrong)</span>
        <dl>
          <dt>Niche</dt><dd>{inferred.primary_niche}{inferred.niche_source && inferred.niche_source !== 'llm' ? ` (${humanize(inferred.niche_source)})` : ''}</dd>
          <dt>Style</dt><dd>{inferred.creator_style}</dd>
          <dt>Language</dt><dd>{inferred.content_language}</dd>
        </dl>
        <div className="tag-list">
          {(inferred.recurring_topics || []).slice(0, 8).map((t) => <span key={t.topic || t}>{t.topic || t}{t.video_count ? ` · ${t.video_count}` : ''}</span>)}
        </div>
        {Object.keys(inferred.content_formats?.distribution || {}).length > 0 && (
          <p className="muted-note">Formats: {Object.entries(inferred.content_formats.distribution).map(([name, count]) => `${humanize(name)} (${count})`).join(', ')}</p>
        )}
        {(inferred.target_audience_hypotheses || []).length > 0 && (
          <p className="muted-note">Audience hypotheses: {inferred.target_audience_hypotheses.join('; ')}</p>
        )}
      </div>
    </div>
  )
}

export function Limitations({ items }) {
  if (!items?.length) return null
  return <ul className="limitations-list">{items.map((item) => <li key={item}>{item}</li>)}</ul>
}

export function BriefView({ brief }) {
  if (!brief) return null
  return (
    <div className="brief-view">
      <div className="brief-meta">
        <span>Version {brief.version}</span>
        <span>{brief.generated_by === 'template' ? 'Template (AI unavailable)' : 'AI generated'}</span>
        {brief.revision_instruction && <span>Refined: “{brief.revision_instruction}”</span>}
      </div>
      {brief.warnings?.map((w) => <small className="chat-warning" key={w}>{w}</small>)}
      <h4>Title options</h4>
      <ol>{brief.titles?.map((t) => <li key={t}>{t}</li>)}</ol>
      {[
        ['Core concept', brief.core_concept],
        ['Target audience (hypothesis)', brief.target_audience_hypothesis],
        ['Emotional connection', brief.emotional_connection],
        ['Opening hook', brief.opening_hook],
        ['Thumbnail concept', brief.thumbnail_concept],
        ['Differentiation angle', brief.differentiation_angle],
      ].filter(([, v]) => v).map(([label, value]) => <div key={label}><h4>{label}</h4><p>{value}</p></div>)}
      {brief.video_structure?.length > 0 && (
        <>
          <h4>Structure</h4>
          <ol>{brief.video_structure.map((s, i) => <li key={i}><b>{s.section}</b>{s.purpose && ` · ${s.purpose}`}{s.notes && <small> {s.notes}</small>}</li>)}</ol>
        </>
      )}
      {brief.key_points?.length > 0 && (<><h4>Key points</h4><ul>{brief.key_points.map((p) => <li key={p}>{p}</li>)}</ul></>)}
      {brief.supporting_evidence && (
        <p className="muted-note">
          Evidence: {OPPORTUNITY_BASIS_LABELS[brief.supporting_evidence.evidence_basis] || humanize(brief.supporting_evidence.evidence_basis)}
          {brief.supporting_evidence.supporting_comment_count ? `, ${brief.supporting_evidence.supporting_comment_count} supporting comments` : ''}
        </p>
      )}
    </div>
  )
}

export function OpportunityCard({ opportunity, analysisId, initialBrief }) {
  const [showEvidence, setShowEvidence] = useState(false)
  const [entry, setEntry] = useState(initialBrief || null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [instruction, setInstruction] = useState('')
  const comments = opportunity.representative_comments || []
  const factors = opportunity.ranking_factors || {}

  async function runBrief(regenerate = false) {
    setBusy(true); setError(null)
    const result = await generateBrief(analysisId, opportunity.opportunity_id, { regenerate })
    setBusy(false)
    if (result.error) setError(result.error.message); else setEntry(result.data)
  }
  async function runRefine(event) {
    event.preventDefault()
    if (instruction.trim().length < 3) return
    setBusy(true); setError(null)
    const result = await refineBrief(analysisId, opportunity.opportunity_id, instruction.trim())
    setBusy(false)
    if (result.error) setError(result.error.message); else { setEntry(result.data); setInstruction('') }
  }

  return (
    <article className={`opportunity-card live ${opportunity.is_observed_demand ? '' : 'creative'}`}>
      <div className="opportunity-head">
        <span>#{opportunity.rank} · {opportunity.opportunity_id}</span>
        <BasisBadge basis={opportunity.evidence_basis} label={opportunity.evidence_basis_label} />
      </div>
      <h3>{opportunity.suggested_title}</h3>
      <p>{opportunity.why_appeals || opportunity.topic}</p>
      <dl className="opportunity-facts">
        <dt>Audience signal</dt><dd>{opportunity.audience_signal}</dd>
        {opportunity.expressed_emotion && !['unknown', 'ambiguous'].includes(opportunity.expressed_emotion) && <><dt>Emotion</dt><dd>{humanize(opportunity.expressed_emotion)}</dd></>}
        {opportunity.underlying_interest && <><dt>Interest</dt><dd>{opportunity.underlying_interest}</dd></>}
        <dt>Format</dt><dd>{opportunity.content_format || 'Unknown'}</dd>
        <dt>Evidence</dt><dd>{opportunity.supporting_comment_count ? `${opportunity.supporting_comment_count} comments across ${factors.distinct_source_videos ?? opportunity.supporting_video_ids?.length ?? 0} videos` : 'No comment evidence'}</dd>
        {opportunity.why_fits_creator && <><dt>Why it fits</dt><dd>{opportunity.why_fits_creator}</dd></>}
        {opportunity.differentiation_angle && <><dt>Angle</dt><dd>{opportunity.differentiation_angle}</dd></>}
      </dl>
      {factors.duplicate_penalty && opportunity.similar_existing_upload && (
        <small className="chat-warning">Close to an existing upload: {opportunity.similar_existing_upload}</small>
      )}
      {opportunity.evidence_limitations && <small className="muted-note">Limits: {opportunity.evidence_limitations}</small>}
      {comments.length > 0 && (
        <button type="button" className="link-button" onClick={() => setShowEvidence(!showEvidence)}>
          {showEvidence ? 'Hide' : 'View'} supporting comments
        </button>
      )}
      {showEvidence && <div className="comment-quotes">{comments.map((c) => <CommentQuote key={c.comment_id} comment={c} />)}</div>}
      {opportunity.supporting_video_ids?.length > 0 && (
        <div className="evidence-tags">
          {opportunity.supporting_video_ids.slice(0, 4).map((id) => (
            <a key={id} href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noreferrer">{id}</a>
          ))}
        </div>
      )}
      <div className="opportunity-actions">
        {!entry && <button type="button" className="primary-button" disabled={busy || !analysisId} onClick={() => runBrief(false)}><FileText size={15} /> {busy ? 'Writing brief…' : 'Generate brief'}</button>}
        {entry && <button type="button" className="secondary-button" disabled={busy} onClick={() => runBrief(true)}><RefreshCw size={15} /> Regenerate</button>}
      </div>
      {error && <small className="chat-warning">{error}</small>}
      {entry?.current && (
        <>
          <BriefView brief={entry.current} />
          <form className="brief-refine" onSubmit={runRefine}>
            <input value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="Refine: e.g. make it funnier, shorter, more emotional" aria-label="Refine brief" />
            <button type="submit" className="secondary-button" disabled={busy || instruction.trim().length < 3}><Wand2 size={15} /> Refine</button>
          </form>
        </>
      )}
    </article>
  )
}

export function IntelligenceUnavailable() {
  return (
    <div className="feature-unavailable" role="status">
      <span className="unavailable-icon"><Sparkles size={20} /></span>
      <div>
        <h3>No audience intelligence for this analysis yet</h3>
        <p>Analyses created before this version have no themes or opportunities. Use Retry on the Analyze page or run a new analysis.</p>
      </div>
    </div>
  )
}
