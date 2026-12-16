import { useState } from 'react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { SectionHeading, FeatureUnavailable, MetricCard } from '../components/ui.jsx'
import { DistributionBars, ThemeCard, Limitations, IntelligenceUnavailable } from '../components/intelligence.jsx'
import { useInsights, humanize } from '../components/intelligenceData.js'
import { Pie, PieChart, ResponsiveContainer, Tooltip, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts'

export default function AudienceInsightsPage() {
  const { mode, statistics, processedComments } = useWorkspace()
  if (mode === 'live') return <LiveAudienceInsights />
  const languageData = Object.entries(statistics?.language_distribution || {}).map(([name, value]) => ({ name, value }))
  const sourceData = [
    { name: 'Own', value: statistics?.own_comments || statistics?.own_comment_count || 0 },
    { name: 'Competitor', value: statistics?.competitor_comments || statistics?.competitor_comment_count || 0 },
  ]
  const colors = ['#818CF8', '#38BDF8', '#34D399', '#94A3B8']

  return (
    <div className="page-stack">
      <SectionHeading eyebrow={mode === 'demo' ? 'Synthetic audience workspace' : 'Live audience workspace'} title="Audience intelligence" description="Only actual preprocessing distributions are shown in Live mode." />
      {(
        <div className="dashboard-grid equal">
          <article className="panel">
            <SectionHeading eyebrow="Language" title="Language distribution" />
            <div className="chart-box"><ResponsiveContainer width="100%" height="100%">
              <PieChart><Pie data={languageData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={82} paddingAngle={3}>{languageData.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}</Pie><Tooltip contentStyle={{ background: '#101521', border: '1px solid #252D40' }} /></PieChart>
            </ResponsiveContainer></div>
          </article>
          <article className="panel">
            <SectionHeading eyebrow="Sources" title="Own vs competitor comments" />
            <div className="chart-box"><ResponsiveContainer width="100%" height="100%">
              <BarChart data={sourceData}><CartesianGrid stroke="#252D40" vertical={false} /><XAxis dataKey="name" stroke="#94A3B8" /><YAxis stroke="#94A3B8" /><Tooltip contentStyle={{ background: '#101521', border: '1px solid #252D40' }} /><Bar dataKey="value" fill="#818CF8" radius={[5, 5, 0, 0]} /></BarChart>
            </ResponsiveContainer></div>
          </article>
        </div>
      )}
      <div className="insight-grid">
        {[
          ['Representative comments', processedComments.slice(0, 3)],
          ['Audience requests', mode === 'demo' ? ['Complete RAG project', 'Deployment tutorial', 'RAG evaluation'] : null],
          ['Pain points', mode === 'demo' ? ['Dependency issues', 'Missing deployment steps'] : null],
        ].map(([title, items]) => (
          <article className="panel" key={title}>
            <SectionHeading eyebrow="Available evidence" title={title} />
            {items ? <div className="evidence-list">{Array.isArray(items) && items.map((item, index) => (
              <div key={index}>{typeof item === 'string' ? item : <><b>{item.channel_name}</b><p>{item.cleaned_text || item.original_text}</p></>}</div>
            ))}</div> : <FeatureUnavailable title="Unavailable" description="Requires later audience intelligence analysis." />}
          </article>
        ))}
      </div>
    </div>
  )
}

const SOURCE_OPTIONS = [['all', 'All comments'], ['own', 'Your audience'], ['competitor', 'Competitor audiences']]

function LiveAudienceInsights() {
  const { insights, error, reload } = useInsights()
  const [source, setSource] = useState('all')
  const [emotion, setEmotion] = useState('all')
  const signals = insights?.audience_signals || {}
  const themes = signals.themes || []

  if (error && !signals.themes) {
    return <div className="page-stack"><SectionHeading eyebrow="Live audience workspace" title="Audience intelligence" /><FeatureUnavailable title="Could not load insights" description={error} onRetry={reload} /></div>
  }
  if (!signals.version) {
    return <div className="page-stack"><SectionHeading eyebrow="Live audience workspace" title="Audience intelligence" /><IntelligenceUnavailable /></div>
  }

  const distributions = signals.distributions?.[source] || {}
  const emotionOptions = [...new Set(themes.map((t) => t.expressed_emotion).filter((e) => e && e !== 'unknown'))]
  const visibleThemes = themes.filter((theme) =>
    (source === 'all' || theme.source_type === source || theme.source_type === 'both')
    && (emotion === 'all' || theme.expressed_emotion === emotion))
  const group = (intents) => themes.filter((t) => intents.includes(t.audience_intent)).slice(0, 4)
  const highlights = [
    ['Preferences and praise', group(['preference', 'specific_appreciation'])],
    ['Pain points and complaints', group(['pain_point', 'complaint', 'unmet_need'])],
    ['Curiosity and questions', group(['question', 'explicit_content_request'])],
  ]

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="Live audience workspace"
        title="Audience intelligence"
        description="Emotions are interpretations of public comment text, labeled by rules on every usable comment and named by AI on small representative samples."
        action={
          <div className="filter-row">
            <select className="filter-select" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Comment source">
              {SOURCE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select className="filter-select" value={emotion} onChange={(e) => setEmotion(e.target.value)} aria-label="Theme emotion">
              <option value="all">All emotions</option>
              {emotionOptions.map((e) => <option key={e} value={e}>{humanize(e)}</option>)}
            </select>
          </div>
        }
      />
      <div className="metrics-grid">
        <MetricCard label="Usable comments labeled" value={signals.analyzed_comment_count ?? 0} detail="Spam and noise excluded" />
        <MetricCard label="Comments grouped" value={signals.clustered_comment_count ?? 0} detail={`${signals.unclustered_comment_count ?? 0} left unclustered`} />
        <MetricCard label="Themes found" value={signals.theme_count ?? themes.length} detail="Groups of similar comments" />
      </div>
      <div className="dashboard-grid equal">
        <article className="panel">
          <SectionHeading eyebrow={`Rule-based · ${SOURCE_OPTIONS.find(([v]) => v === source)[1]}`} title="Expressed emotions" />
          <DistributionBars distribution={distributions.emotions} />
        </article>
        <article className="panel">
          <SectionHeading eyebrow={`Rule-based · ${SOURCE_OPTIONS.find(([v]) => v === source)[1]}`} title="Audience intents" />
          <DistributionBars distribution={distributions.intents} />
        </article>
      </div>
      <div className="insight-grid">
        {highlights.map(([title, items]) => (
          <article className="panel" key={title}>
            <SectionHeading eyebrow="From themes" title={title} />
            {items.length ? (
              <div className="evidence-list">{items.map((t) => (
                <div key={t.theme_id}><b>{t.title || t.keywords?.join(', ')}</b><p>{t.supporting_comment_count} comments{t.representative_comments?.[0] ? ` · “${t.representative_comments[0].text?.slice(0, 120)}”` : ''}</p></div>
              ))}</div>
            ) : <p className="muted-note">No theme in this analysis was labeled this way.</p>}
          </article>
        ))}
      </div>
      <SectionHeading eyebrow={`${visibleThemes.length} of ${themes.length} themes`} title="Audience themes" />
      {visibleThemes.length ? (
        <div className="theme-grid">{visibleThemes.map((theme) => <ThemeCard key={theme.theme_id} theme={theme} />)}</div>
      ) : <p className="muted-note">No themes match these filters. Small datasets may not form themes; collect more comments for richer results.</p>}
      <article className="panel">
        <SectionHeading eyebrow="How this was produced" title="Method and limitations" />
        <ul className="plain-list">{Object.entries(signals.method || {}).map(([k, v]) => <li key={k}><b>{humanize(k)}:</b> {v}</li>)}</ul>
        <Limitations items={signals.limitations} />
      </article>
    </div>
  )
}
