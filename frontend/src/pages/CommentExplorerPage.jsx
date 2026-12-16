import { useEffect, useMemo, useState } from 'react'
import { ExternalLink, Filter, Search, X } from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { SectionHeading, EmptyState } from '../components/ui.jsx'
import { getAnalysisComments } from '../services/analysisApi.js'

export default function CommentExplorerPage() {
  const { mode, processedComments, analysisId } = useWorkspace()
  const [query, setQuery] = useState('')
  const [source, setSource] = useState('all')
  const [language, setLanguage] = useState('all')
  const [quality, setQuality] = useState('all')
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
    const haystack = `${comment.original_text || ''} ${comment.cleaned_text || ''} ${comment.channel_name || ''} ${comment.video_title || ''}`.toLowerCase()
    if (query && !haystack.includes(query.toLowerCase())) return false
    if (source !== 'all' && comment.source_type !== source) return false
    if (language !== 'all' && comment.language !== language) return false
    if (quality === 'noise' && !comment.is_noise) return false
    if (quality === 'spam' && !comment.is_suspected_spam) return false
    if (quality === 'eligible' && !comment.embedding_eligible) return false
    return true
  }), [mode, baseComments, query, source, language, quality])

  const pageCount = Math.max(1, Math.ceil((mode === 'live' ? liveTotal : filtered.length) / pageSize))
  const visible = mode === 'live'
    ? filtered
    : filtered.slice((Math.min(page, pageCount) - 1) * pageSize, Math.min(page, pageCount) * pageSize)
  const languages = [...new Set(baseComments.map((comment) => comment.language).filter(Boolean))]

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
      <SectionHeading eyebrow={mode === 'demo' ? 'Synthetic comment workspace' : 'Live processed data'} title="Comment Explorer" description="Search and filter the existing processed comment dataset." />
      <div className="comment-toolbar">
        <div className="search-box"><Search size={16} /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Search comment text or metadata" /></div>
        <select value={source} onChange={(event) => { setSource(event.target.value); setPage(1) }} aria-label="Source type filter"><option value="all">All sources</option><option value="own">Own audience</option><option value="competitor">Competitor audience</option></select>
        <select value={language} onChange={(event) => { setLanguage(event.target.value); setPage(1) }} aria-label="Language filter"><option value="all">All languages</option>{languages.map((item) => <option key={item} value={item}>{item}</option>)}</select>
        <select value={quality} onChange={(event) => { setQuality(event.target.value); setPage(1) }} aria-label="Quality filter"><option value="all">All quality states</option><option value="eligible">Embedding eligible</option><option value="noise">Noise</option><option value="spam">Suspected spam</option></select>
      </div>
      <article className="panel table-panel">
        <div className="table-wrap">
          <table className="data-table comments-table">
            <thead><tr><th>Comment text</th><th>Source</th><th>Channel</th><th>Language</th><th>Likes</th><th>Replies</th><th>Quality</th><th>Source link</th></tr></thead>
            <tbody>
              {visible.map((comment) => (
                <tr key={comment.comment_id} onClick={() => setSelected(comment)}>
                  <td className="comment-text">{comment.cleaned_text || comment.original_text}</td>
                  <td><span className={`source-pill ${comment.source_type}`}>{comment.source_type}</span></td>
                  <td>{comment.channel_name || 'Unavailable'}</td>
                  <td>{comment.language || 'unknown'}</td>
                  <td>{comment.like_count ?? 'Unavailable'}</td>
                  <td>{comment.reply_count ?? 'Unavailable'}</td>
                  <td><span className={`quality-pill ${comment.embedding_eligible ? 'good' : 'flagged'}`}>{comment.embedding_eligible ? 'Eligible' : 'Ineligible'}</span></td>
                  <td>{comment.comment_url || comment.video_url ? <a href={comment.comment_url || comment.video_url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} aria-label="Open source"><ExternalLink size={15} /></a> : <span>Unavailable</span>}</td>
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
            {mode === 'demo' && <div className="synthetic-label">Synthetic comment evidence</div>}
          </aside>
        </div>
      )}
    </div>
  )
}
