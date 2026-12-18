import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ExternalLink, Filter, Search, X } from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { SectionHeading, EmptyState } from '../components/ui.jsx'
import { getAnalysisComments } from '../services/analysisApi.js'
import { BasisBadge } from '../components/intelligence.jsx'
import { humanize } from '../components/intelligenceData.js'

const uniqueSorted = (values) => [...new Set(values.filter(Boolean))].sort()

export default function CommentExplorerPage() {
  const { mode, processedComments, analysisId, currentAnalysis } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') || '')
  const [source, setSource] = useState('all')
  const [language, setLanguage] = useState('all')
  const [quality, setQuality] = useState('all')
  const [emotion, setEmotion] = useState('all')
  const [intent, setIntent] = useState('all')
  const [video, setVideo] = useState('all')
  const themeParam = params.get('theme') || 'all'
  const opportunityParam = params.get('opportunity')
  const idsParam = params.get('ids')
  const isDemo = mode === 'demo'
  const synthetic = isDemo && currentAnalysis?.dataset_info?.kind !== 'recorded'
  const themes = currentAnalysis?.audience_signals?.themes || []
  const opportunity = opportunityParam
    ? (currentAnalysis?.opportunities?.opportunities || []).find((o) => o.opportunity_id === opportunityParam)
    : null
  // Evidence focus from an opportunity, theme or explicit id list.
  const focusIds = useMemo(() => {
    if (opportunity) return new Set(opportunity.supporting_comment_ids || [])
    if (idsParam) return new Set(idsParam.split(',').map((id) => id.trim()).filter(Boolean))
    return null
  }, [opportunity, idsParam])
  const focusTheme = themes.find((t) => t.theme_id === themeParam)

  function setThemeParam(value) {
    const next = new URLSearchParams(params)
    if (value === 'all') next.delete('theme'); else next.set('theme', value)
    setParams(next, { replace: true })
    setPage(1)
  }
  function clearFocus() {
    const next = new URLSearchParams(params)
    next.delete('opportunity'); next.delete('ids')
    setParams(next, { replace: true })
    setPage(1)
  }
  const [selected, setSelected] = useState(null)
  const [page, setPage] = useState(1)
  const pageSize = 10
  const [liveComments, setLiveComments] = useState([])
  const [liveTotal, setLiveTotal] = useState(0)

  useEffect(() => {
    if (mode !== 'live' || !analysisId) return
    const controller = new AbortController()
    getAnalysisComments(
      analysisId,
      {
        limit: pageSize,
        offset: (page - 1) * pageSize,
        sourceType: source === 'all' ? undefined : source,
        language: language === 'all' ? undefined : language,
        search: query || undefined,
        quality,
      },
      controller.signal,
    ).then((result) => {
      if (!result.error) {
        setLiveComments(result.data.items || [])
        setLiveTotal(result.data.total || 0)
      }
    })
    return () => controller.abort()
  }, [mode, analysisId, page, source, language, query, quality])

  const baseComments = mode === 'live' ? liveComments : processedComments
  // Live comments are already filtered and paginated by the backend.
  const filtered = useMemo(() => mode === 'live' ? baseComments : baseComments.filter((comment) => {
    const haystack = `${comment.original_text || ''} ${comment.cleaned_text || ''} ${comment.channel_name || ''} ${comment.video_title || ''} ${comment.comment_id}`.toLowerCase()
    if (focusIds && !focusIds.has(comment.comment_id)) return false
    if (query && !haystack.includes(query.toLowerCase())) return false
    if (source !== 'all' && comment.source_type !== source) return false
    if (language !== 'all' && comment.language !== language) return false
    if (quality === 'noise' && !comment.is_noise) return false
    if (quality === 'spam' && !comment.is_suspected_spam) return false
    if (quality === 'eligible' && !comment.embedding_eligible) return false
    if (emotion !== 'all' && comment.emotion !== emotion) return false
    if (intent !== 'all' && comment.intent !== intent) return false
    if (video !== 'all' && comment.video_id !== video) return false
    if (themeParam !== 'all' && (themeParam === 'none' ? comment.theme_id : comment.theme_id !== themeParam)) return false
    return true
  }), [mode, baseComments, query, source, language, quality, emotion, intent, video, themeParam, focusIds])

  const pageCount = Math.max(1, Math.ceil((mode === 'live' ? liveTotal : filtered.length) / pageSize))
  const visible = mode === 'live'
    ? filtered
    : filtered.slice((Math.min(page, pageCount) - 1) * pageSize, Math.min(page, pageCount) * pageSize)
  const languages = uniqueSorted(baseComments.map((comment) => comment.language))
  const emotions = uniqueSorted(baseComments.map((comment) => comment.emotion))
  const intents = uniqueSorted(baseComments.map((comment) => comment.intent))
  const videos = [...new Map(baseComments.map((c) => [c.video_id, c.video_title || c.video_id])).entries()]
  const reset = (setter) => (event) => { setter(event.target.value); setPage(1) }

  if (mode === 'live' && processedComments.length === 0) {
    return (
      <div className="page-stack">
        <SectionHeading eyebrow="Live workspace" title="Comment Explorer" />
        <EmptyState
          icon={Search}
          title="No processed comments loaded"
          description="Live comments require an analysis result containing Phase 5 processed comment records."
        />
      </div>
    )
  }

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow={isDemo ? (synthetic ? 'Sample comments · synthetic, illustrative only' : 'Recorded analysis') : 'Live processed data'}
        title="Comment Explorer"
        description={isDemo ? 'Every theme, opportunity and chat answer in the demo points back to these records.' : 'Search and filter the existing processed comment dataset.'}
      />
      {(opportunity || idsParam) && (
        <div className="evidence-focus" role="status">
          {opportunity
            ? <span>Evidence for <b>{opportunity.opportunity_id}: {opportunity.suggested_title}</b> <BasisBadge basis={opportunity.evidence_basis} label={opportunity.evidence_basis_label} /> · {opportunity.supporting_comment_count} supporting comments</span>
            : <span>Showing {focusIds?.size || 0} referenced comment{focusIds?.size === 1 ? '' : 's'}</span>}
          {opportunity && <Link to={`/app/opportunities?focus=${opportunity.opportunity_id}`}>Back to opportunity</Link>}
          <button type="button" className="link-button" onClick={clearFocus}>Show all comments</button>
        </div>
      )}
      {opportunityParam && !opportunity && <div className="info-banner">Opportunity {opportunityParam} was not found in this analysis.</div>}
      {focusTheme && !opportunity && (
        <div className="evidence-focus" role="status">
          <span>Theme <b>{focusTheme.theme_id}: {focusTheme.title}</b> · {focusTheme.supporting_comment_count} comments</span>
          <Link to={`/app/audience?theme=${focusTheme.theme_id}`}>Open in Audience Insights</Link>
          <button type="button" className="link-button" onClick={() => setThemeParam('all')}>Clear theme</button>
        </div>
      )}
      <div className={`comment-toolbar ${isDemo ? 'extended' : ''}`}>
        <div className="search-box"><Search size={16} /><input value={query} onChange={reset(setQuery)} placeholder="Search comment text or metadata" aria-label="Search comments" /></div>
        <select value={source} onChange={reset(setSource)} aria-label="Source type filter"><option value="all">All sources</option><option value="own">Own audience</option><option value="competitor">Competitor audience</option></select>
        {isDemo && <select value={emotion} onChange={reset(setEmotion)} aria-label="Emotion filter"><option value="all">All emotions</option>{emotions.map((item) => <option key={item} value={item}>{humanize(item)}</option>)}</select>}
        {isDemo && <select value={intent} onChange={reset(setIntent)} aria-label="Intent filter"><option value="all">All intents</option>{intents.map((item) => <option key={item} value={item}>{humanize(item)}</option>)}</select>}
        {isDemo && <select value={themeParam} onChange={(event) => setThemeParam(event.target.value)} aria-label="Theme filter"><option value="all">All themes</option>{themes.map((t) => <option key={t.theme_id} value={t.theme_id}>{t.theme_id} · {t.title}</option>)}<option value="none">Not in a theme</option></select>}
        {isDemo && <select value={video} onChange={reset(setVideo)} aria-label="Video filter"><option value="all">All videos</option>{videos.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select>}
        <select value={language} onChange={reset(setLanguage)} aria-label="Language filter"><option value="all">All languages</option>{languages.map((item) => <option key={item} value={item}>{item}</option>)}</select>
        <select value={quality} onChange={reset(setQuality)} aria-label="Quality filter"><option value="all">All quality states</option><option value="eligible">Embedding eligible</option><option value="noise">Noise</option><option value="spam">Suspected spam</option></select>
      </div>
      <article className="panel table-panel">
        <div className="table-wrap">
          <table className="data-table comments-table">
            <thead><tr>{isDemo && <th>ID</th>}<th>Comment text</th><th>Source</th><th>Channel</th>{isDemo ? <><th>Emotion</th><th>Intent</th><th>Theme</th></> : <><th>Language</th><th>Replies</th></>}<th>Likes</th><th>Quality</th><th>Source link</th></tr></thead>
            <tbody>
              {visible.map((comment) => (
                <tr key={comment.comment_id} onClick={() => setSelected(comment)} tabIndex={0} onKeyDown={(event) => event.key === 'Enter' && setSelected(comment)}>
                  {isDemo && <td className="mono-cell">{comment.comment_id}</td>}
                  <td className="comment-text">{comment.cleaned_text || comment.original_text}</td>
                  <td><span className={`source-pill ${comment.source_type}`}>{comment.source_type}</span></td>
                  <td>{comment.channel_name || 'Unavailable'}</td>
                  {isDemo ? (
                    <>
                      <td className="capitalize">{comment.emotion ? humanize(comment.emotion) : 'Not labeled'}</td>
                      <td className="capitalize">{comment.intent ? humanize(comment.intent) : 'Not labeled'}</td>
                      <td>{comment.theme_id || 'None'}</td>
                    </>
                  ) : (
                    <>
                      <td>{comment.language || 'unknown'}</td>
                      <td>{comment.reply_count ?? 'Unavailable'}</td>
                    </>
                  )}
                  <td>{comment.like_count ?? 'Unavailable'}</td>
                  <td><span className={`quality-pill ${comment.embedding_eligible ? 'good' : 'flagged'}`}>{comment.embedding_eligible ? 'Eligible' : 'Ineligible'}</span></td>
                  <td>{comment.comment_url || comment.video_url ? <a href={comment.comment_url || comment.video_url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} aria-label="Open source"><ExternalLink size={15} /></a> : <span>{synthetic ? 'Synthetic' : 'Unavailable'}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {visible.length === 0 && <EmptyState icon={Filter} title="No matching comments" description="Adjust the current filters to show results." />}
        <div className="pagination">
          <span>{mode === 'live' ? liveTotal : filtered.length} records</span>
          <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
          <span>Page {Math.min(page, pageCount)} of {pageCount}</span>
          <button type="button" disabled={page >= pageCount} onClick={() => setPage((value) => value + 1)}>Next</button>
        </div>
      </article>
      {selected && (
        <div className="drawer-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setSelected(null)}>
          <aside className="detail-drawer" role="dialog" aria-modal="true" aria-label="Comment detail">
            <div className="drawer-head"><div><span>Comment detail</span><h3>{selected.comment_id}</h3></div><button type="button" onClick={() => setSelected(null)} aria-label="Close detail"><X size={18} /></button></div>
            <div className="detail-section"><span>Original comment</span><p>{selected.original_text}</p></div>
            <div className="detail-section"><span>Cleaned comment</span><p>{selected.cleaned_text}</p></div>
            <div className="detail-section"><span>Embedding-ready text</span><p>{selected.embedding_text}</p></div>
            <div className="detail-grid">
              <div><span>Language</span><b>{selected.language}</b></div>
              <div><span>Script</span><b>{selected.script}</b></div>
              <div><span>Duplicate text count</span><b>{selected.duplicate_text_count || 1}</b></div>
              <div><span>Likes</span><b>{selected.like_count ?? 'Unavailable'}</b></div>
            </div>
            <div className="detail-section"><span>Quality flags</span><div className="tag-list">{selected.quality_flags?.length ? selected.quality_flags.map((flag) => <span key={flag}>{flag}</span>) : <span>None</span>}</div></div>
            <div className="detail-section"><span>Channel and video</span><p>{selected.channel_name || 'Unavailable'} · {selected.video_title || 'Unavailable'}</p></div>
            {isDemo && (
              <div className="detail-grid">
                <div><span>Emotion</span><b className="capitalize">{selected.emotion ? humanize(selected.emotion) : 'Not labeled'}</b></div>
                <div><span>Intent</span><b className="capitalize">{selected.intent ? humanize(selected.intent) : 'Not labeled'}</b></div>
                <div><span>Theme</span><b>{selected.theme_id ? <Link to={`/app/audience?theme=${selected.theme_id}`}>{selected.theme_id}</Link> : 'None'}</b></div>
                <div><span>Used by</span><b>{(currentAnalysis?.opportunities?.opportunities || []).filter((o) => o.supporting_comment_ids?.includes(selected.comment_id)).map((o) => <Link key={o.opportunity_id} to={`/app/opportunities?focus=${o.opportunity_id}`}>{o.opportunity_id} </Link>)}</b></div>
              </div>
            )}
            {isDemo && <div className="synthetic-label">{synthetic ? 'Synthetic comment written for this demo. It has no YouTube link because it is not a real comment.' : 'Recorded comment, replayed from a saved analysis.'}</div>}
          </aside>
        </div>
      )}
    </div>
  )
}
