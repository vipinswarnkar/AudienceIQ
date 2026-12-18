import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { FeatureUnavailable, MetricCard, SectionHeading } from '../components/ui.jsx'
import { BasisBadge, DistributionBars, IntelligenceUnavailable, Limitations, ThemeCard } from '../components/intelligence.jsx'
import { humanize, useInsights } from '../components/intelligenceData.js'

const SOURCE_OPTIONS = [['all', 'All comments'], ['own', 'Your audience'], ['competitor', 'Competitor audiences']]

const CATEGORIES = [
  { key: 'experiences', title: 'Experiences and memories', intents: ['personal_experience', 'shared_memory'] },
  { key: 'appreciation', title: 'Specific appreciation', intents: ['specific_appreciation'] },
  { key: 'preferences', title: 'Preferences', intents: ['preference'] },
  { key: 'pain', title: 'Pain points and complaints', intents: ['pain_point', 'complaint', 'unmet_need'] },
  { key: 'curiosity', title: 'Curiosity and questions', intents: ['question'] },
  { key: 'requests', title: 'Explicit requests and suggestions', intents: ['explicit_content_request', 'suggestion'] },
]

// How a feeling becomes an idea even when nobody asked for a video.
const FEELING_PATHS = [
  { emotions: ['nostalgia'], label: 'Nostalgia', signal: 'Viewers relive shared memories.', move: 'Celebrate the specific memories they wrote about.' },
  { emotions: ['relatability'], label: 'Relatability', signal: 'Viewers say "this is me".', move: 'Act out more situations they describe in first person.' },
  { emotions: ['amusement', 'appreciation'], label: 'Appreciation', signal: 'Viewers quote and praise something specific.', move: 'Give the thing they love more screen time.' },
  { emotions: ['frustration'], label: 'Frustration', signal: 'Viewers describe a shared pain.', move: 'Make content that takes their side, with care.' },
]

export default function AudienceInsightsPage() {
  const { mode, processedComments } = useWorkspace()
  const { insights, error, reload } = useInsights()
  const [params, setParams] = useSearchParams()
  const [source, setSource] = useState('all')
  const [emotion, setEmotion] = useState('all')
  const [intent, setIntent] = useState('all')
  const [video, setVideo] = useState('all')
  const themeFilter = params.get('theme') || 'all'
  const signals = insights?.audience_signals || {}
  const themes = useMemo(() => signals.themes || [], [signals.themes])
  const opportunities = insights?.opportunities?.opportunities || []
  const eyebrow = mode === 'demo' ? 'Sample audience · synthetic data' : 'Live audience workspace'

  const videoOptions = useMemo(() => {
    const titles = new Map()
    for (const c of processedComments || []) if (c.video_id) titles.set(c.video_id, c.video_title || c.video_id)
    for (const t of themes) for (const c of t.representative_comments || []) if (c.video_id && !titles.has(c.video_id)) titles.set(c.video_id, c.video_title || c.video_id)
    return [...titles.entries()].filter(([id]) => themes.some((t) => t.supporting_video_ids?.includes(id)))
  }, [processedComments, themes])

  if (error && !signals.themes) {
    return <div className="page-stack"><SectionHeading eyebrow={eyebrow} title="Audience intelligence" /><FeatureUnavailable title="Could not load insights" description={error} onRetry={reload} /></div>
  }
  if (!signals.version) {
    return <div className="page-stack"><SectionHeading eyebrow={eyebrow} title="Audience intelligence" /><IntelligenceUnavailable /></div>
  }

  const setTheme = (value) => {
    const next = new URLSearchParams(params)
    if (value === 'all') next.delete('theme'); else next.set('theme', value)
    setParams(next, { replace: true })
  }
  const distributions = signals.distributions?.[source] || {}
  const emotionOptions = [...new Set(themes.map((t) => t.expressed_emotion).filter((e) => e && e !== 'unknown'))]
  const intentOptions = [...new Set(themes.map((t) => t.audience_intent).filter((e) => e && e !== 'unknown'))]
  const visibleThemes = themes.filter((theme) =>
    (source === 'all' || theme.source_type === source || theme.source_type === 'both')
    && (emotion === 'all' || theme.expressed_emotion === emotion)
    && (intent === 'all' || theme.audience_intent === intent)
    && (video === 'all' || theme.supporting_video_ids?.includes(video))
    && (themeFilter === 'all' || theme.theme_id === themeFilter))
  const topQuotes = visibleThemes.flatMap((t) => (t.representative_comments || []).slice(0, 1))
    .sort((a, b) => (b.like_count || 0) - (a.like_count || 0)).slice(0, 4)
  const filtersActive = source !== 'all' || emotion !== 'all' || intent !== 'all' || video !== 'all' || themeFilter !== 'all'

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow={eyebrow}
        title="Audience intelligence"
        description="What viewers feel, what they care about underneath, and where it shows up. Emotions are interpretations of comment text, not measurements."
      />
      <div className="filter-bar" role="group" aria-label="Audience filters">
        <select className="filter-select" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Comment source">
          {SOURCE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select className="filter-select" value={emotion} onChange={(e) => setEmotion(e.target.value)} aria-label="Theme emotion">
          <option value="all">All emotions</option>
          {emotionOptions.map((e) => <option key={e} value={e}>{humanize(e)}</option>)}
        </select>
        <select className="filter-select" value={intent} onChange={(e) => setIntent(e.target.value)} aria-label="Theme intent">
          <option value="all">All intents</option>
          {intentOptions.map((e) => <option key={e} value={e}>{humanize(e)}</option>)}
        </select>
        <select className="filter-select" value={themeFilter} onChange={(e) => setTheme(e.target.value)} aria-label="Theme">
          <option value="all">All themes</option>
          {themes.map((t) => <option key={t.theme_id} value={t.theme_id}>{t.theme_id} · {t.title}</option>)}
        </select>
        {videoOptions.length > 0 && (
          <select className="filter-select" value={video} onChange={(e) => setVideo(e.target.value)} aria-label="Source video">
            <option value="all">All source videos</option>
            {videoOptions.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select>
        )}
        {filtersActive && <button type="button" className="link-button" onClick={() => { setSource('all'); setEmotion('all'); setIntent('all'); setVideo('all'); setTheme('all') }}>Clear filters</button>}
      </div>

      <div className="metrics-grid three">
        <MetricCard label="Usable comments labeled" value={signals.analyzed_comment_count ?? 0} detail="Spam and noise excluded" />
        <MetricCard label="Comments grouped" value={signals.clustered_comment_count ?? 0} detail={`${signals.unclustered_comment_count ?? 0} not part of any theme`} />
        <MetricCard label="Themes found" value={signals.theme_count ?? themes.length} detail="Groups of similar comments" />
      </div>

      <div className="dashboard-grid equal">
        <article className="panel">
          <SectionHeading eyebrow={SOURCE_OPTIONS.find(([v]) => v === source)[1]} title="Expressed emotions" />
          <DistributionBars distribution={distributions.emotions} />
        </article>
        <article className="panel">
          <SectionHeading eyebrow={SOURCE_OPTIONS.find(([v]) => v === source)[1]} title="Audience intents" />
          <DistributionBars distribution={distributions.intents} />
        </article>
      </div>

      <article className="panel">
        <SectionHeading eyebrow="No request needed" title="From feeling to opportunity" description="Most viewers never write “please make a video on…”. AudienceIQ reads what they feel instead, and labels every idea by the evidence behind it." />
        <div className="feeling-paths">
          {FEELING_PATHS.map((path) => {
            const theme = themes.find((t) => path.emotions.includes(t.expressed_emotion) && t.audience_intent !== 'explicit_content_request')
            const idea = theme && opportunities.find((o) => o.theme_id === theme.theme_id)
            return (
              <div className="feeling-path" key={path.label}>
                <span className="feeling-emotion">{path.label}</span>
                <p>{path.signal}</p>
                <p className="muted-note">{path.move}</p>
                {theme ? (
                  <div className="feeling-example">
                    <button type="button" className="link-button" onClick={() => setTheme(theme.theme_id)}>{theme.theme_id}: {theme.title}</button>
                    {idea && <Link className="feeling-idea" to={`/app/opportunities?focus=${idea.opportunity_id}`}><BasisBadge basis={idea.evidence_basis} label={idea.evidence_basis_label} /> {idea.suggested_title}</Link>}
                  </div>
                ) : <small className="muted-note">Not found in this analysis.</small>}
              </div>
            )
          })}
        </div>
      </article>

      <div className="insight-grid">
        {CATEGORIES.map((category) => {
          const matches = visibleThemes
            .map((t) => ({ theme: t, count: category.intents.reduce((sum, i) => sum + (t.rule_intent_counts?.[i] || 0), 0) }))
            .filter((m) => m.count > 0)
            .sort((a, b) => b.count - a.count)
          const total = matches.reduce((sum, m) => sum + m.count, 0)
          return (
            <article className="panel" key={category.key}>
              <SectionHeading eyebrow={`${total} comments in visible themes`} title={category.title} />
              {matches.length ? (
                <div className="evidence-list">{matches.slice(0, 3).map(({ theme, count }) => (
                  <button type="button" className="evidence-row-button" key={theme.theme_id} onClick={() => setTheme(theme.theme_id)}>
                    <b>{theme.title}</b>
                    <p>{count} of {theme.supporting_comment_count} comments{theme.representative_comments?.[0] ? ` · “${theme.representative_comments[0].text?.slice(0, 110)}”` : ''}</p>
                  </button>
                ))}</div>
              ) : <p className="muted-note">None in the visible themes.</p>}
            </article>
          )
        })}
        <article className="panel">
          <SectionHeading eyebrow="Underlying interests" title="What viewers care about" />
          {visibleThemes.length ? <ul className="plain-list">{visibleThemes.slice(0, 6).map((t) => <li key={t.theme_id}><b>{t.underlying_interest}</b> <small className="muted-note">({t.theme_id})</small></li>)}</ul> : <p className="muted-note">None in the visible themes.</p>}
        </article>
        <article className="panel">
          <SectionHeading eyebrow="Most liked" title="Representative comments" />
          {topQuotes.length ? <div className="evidence-list">{topQuotes.map((q) => <div key={q.comment_id}><b>“{q.text}”</b><p>{q.source_type === 'competitor' ? q.channel_name : 'Your audience'} · {q.video_title} · {q.like_count} likes</p></div>)}</div> : <p className="muted-note">None in the visible themes.</p>}
        </article>
      </div>

      <SectionHeading eyebrow={`${visibleThemes.length} of ${themes.length} themes`} title="Audience themes" description="Open a theme to read its comments." />
      {visibleThemes.length ? (
        <div className="theme-grid">{visibleThemes.map((theme) => <ThemeCard key={`${theme.theme_id}-${themeFilter}`} theme={theme} defaultOpen={themeFilter === theme.theme_id} />)}</div>
      ) : <p className="muted-note">No themes match these filters. Small datasets may not form themes; collect more comments for richer results.</p>}

      <article className="panel">
        <SectionHeading eyebrow="How this was produced" title="Method and limitations" />
        <ul className="plain-list">{Object.entries(signals.method || {}).map(([k, v]) => <li key={k}><b>{humanize(k)}:</b> {v}</li>)}</ul>
        <Limitations items={signals.limitations} />
      </article>
    </div>
  )
}
