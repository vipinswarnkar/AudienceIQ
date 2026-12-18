import { useNavigate } from 'react-router-dom'
import { BarChart3, BrainCircuit, MessageCircle, Sparkles, Target, Users, Video } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { EmptyState, MetricCard, SectionHeading } from '../components/ui.jsx'
import CollectionCoverage from '../components/CollectionCoverage.jsx'
import { BasisBadge, ChannelDnaPanel, Limitations } from '../components/intelligence.jsx'
import { humanize, useInsights } from '../components/intelligenceData.js'

const COLORS = ['#818CF8', '#38BDF8', '#34D399', '#94A3B8', '#F472B6']
const TOOLTIP = { background: '#101521', border: '1px solid #252D40', borderRadius: 8 }

export default function OverviewPage() {
  const navigate = useNavigate()
  const { mode, currentAnalysis, statistics, processedComments, competitors } = useWorkspace()
  const { insights } = useInsights()
  const isDemo = mode === 'demo'
  const synthetic = isDemo && currentAnalysis?.dataset_info?.kind !== 'recorded'

  if (!currentAnalysis) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No live analysis selected"
        description="Run a channel analysis to populate this workspace with real YouTube and preprocessing data."
        action={<button className="primary-button" type="button" onClick={() => navigate('/app/analyze')}>Start analysis</button>}
      />
    )
  }

  const signals = insights?.audience_signals || {}
  const distribution = signals.distributions?.all?.emotions || {}
  const topEmotions = Object.entries(distribution.counts || {})
    .filter(([name]) => !['unknown', 'appreciation'].includes(name)).slice(0, 4)
  const opportunityList = insights?.opportunities?.opportunities || []
  const themes = signals.themes || []
  const dna = insights?.channel_dna
  const stats = statistics || {}

  const sourceData = [
    { name: 'Your audience', comments: stats.own_audience_comments || 0 },
    { name: 'Competitors', comments: stats.competitor_audience_comments || 0 },
  ]
  const languageData = Object.entries(stats.language_distribution || {}).map(([name, value]) => ({ name, value }))
  const qualityData = [
    { name: 'Eligible', value: stats.eligible_comments || 0 },
    { name: 'Noise', value: stats.noise_comments || 0 },
    { name: 'Spam', value: stats.spam_comments || 0 },
  ]
  const niche = dna?.inferred?.primary_niche || currentAnalysis?.niche?.primary_niche

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow={isDemo ? (synthetic ? 'Sample channel · synthetic data' : 'Recorded analysis') : 'Live workspace'}
        title={currentAnalysis.channel?.channel_name || 'Channel overview'}
        description={niche ? `Niche: ${niche}` : 'Real channel analytics appear after a live analysis.'}
        action={<button className="primary-button" type="button" onClick={() => navigate('/app/analyze')}><BrainCircuit size={16} /> {isDemo ? 'Replay sample analysis' : 'New analysis'}</button>}
      />

      <div className="metrics-grid">
        <MetricCard icon={MessageCircle} label="Comments collected" value={(stats.total_collected_comments ?? processedComments.length).toLocaleString()} detail={`${stats.own_audience_comments ?? 0} yours · ${stats.competitor_audience_comments ?? 0} competitors`} />
        <MetricCard icon={Users} label="Competitors analyzed" value={stats.competitor_count ?? competitors.length} detail="Similar channels in the niche" />
        <MetricCard icon={Video} label="Videos analyzed" value={stats.videos_analyzed ?? 'Unavailable'} detail="Own and competitor videos" unavailable={stats.videos_analyzed == null} />
        <MetricCard icon={Target} label="Usable comments" value={(stats.eligible_comments ?? 0).toLocaleString()} detail={`${(stats.noise_comments ?? 0) + (stats.spam_comments ?? 0)} noise or spam removed`} />
        <MetricCard icon={BarChart3} label="Audience themes" value={signals.theme_count ?? 'Unavailable'} detail="Groups of similar comments" unavailable={signals.theme_count == null} />
        <MetricCard icon={Sparkles} label="Content opportunities" value={opportunityList.length || 'Unavailable'} detail="Each labeled by its evidence" unavailable={!opportunityList.length} />
      </div>

      {dna?.verified && (
        <article className="panel">
          <SectionHeading
            eyebrow="Channel DNA"
            title="What this channel is about"
            description={synthetic ? 'Fictional channel facts for the demo. In the full app, verified facts come from public YouTube data and inferred traits are labeled as estimates.' : 'Verified facts come from public YouTube data. Inferred traits are estimates.'}
          />
          <ChannelDnaPanel dna={dna} />
        </article>
      )}

      <div className="dashboard-grid equal">
        <article className="panel">
          <SectionHeading eyebrow="Audience signals" title="Strongest expressed emotions" description="Plain appreciation is left out because it appears everywhere." />
          {topEmotions.length ? (
            <div className="evidence-list">{topEmotions.map(([name, count]) => (
              <div key={name}><b className="capitalize">{humanize(name)}</b><p>{count} of {distribution.denominator} usable comments</p></div>
            ))}</div>
          ) : <p className="muted-note">No strong emotional signal beyond general appreciation.</p>}
          <button type="button" className="link-button" onClick={() => navigate('/app/audience')}>Open audience insights →</button>
        </article>
        <article className="panel">
          <SectionHeading eyebrow="Content opportunities" title="Top ideas" description="Ranked by evidence type, then by how many comments support them." />
          {opportunityList.length ? (<>
            <div className="evidence-list">
              {opportunityList.slice(0, 4).map((item) => (
                <button type="button" className="evidence-row-button" key={item.opportunity_id} onClick={() => navigate(`/app/opportunities?focus=${item.opportunity_id}`)}>
                  <b>{item.suggested_title}</b>
                  <p><BasisBadge basis={item.evidence_basis} label={item.evidence_basis_label} />{item.supporting_comment_count ? ` ${item.supporting_comment_count} supporting comments` : ' No comment evidence'}</p>
                </button>
              ))}
            </div>
            <button type="button" className="link-button" onClick={() => navigate('/app/opportunities')}>Open content opportunities →</button>
          </>) : <p className="muted-note">No opportunities stored for this analysis yet.</p>}
        </article>
      </div>

      {themes.length > 0 && (
        <article className="panel">
          <SectionHeading eyebrow="Audience themes" title="What viewers keep talking about" />
          <div className="theme-chip-grid">
            {themes.slice(0, 9).map((theme) => (
              <button type="button" key={theme.theme_id} className="theme-chip" onClick={() => navigate(`/app/audience?theme=${theme.theme_id}`)}>
                <span>{theme.theme_id} · {humanize(theme.expressed_emotion)} · {theme.source_type === 'both' ? 'both audiences' : theme.source_type === 'own' ? 'your audience' : 'competitors'}</span>
                <b>{theme.title}</b>
                <small>{theme.supporting_comment_count} comments · {theme.distinct_video_count} videos</small>
              </button>
            ))}
          </div>
        </article>
      )}

      <div className="dashboard-grid two-thirds">
        <article className="panel">
          <SectionHeading eyebrow="Comment sources" title="Your audience vs competitors" />
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sourceData} margin={{ top: 10, right: 10, bottom: 0, left: -20 }}>
                <CartesianGrid stroke="#252D40" vertical={false} />
                <XAxis dataKey="name" stroke="#94A3B8" tickLine={false} />
                <YAxis stroke="#94A3B8" tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={TOOLTIP} />
                <Bar dataKey="comments" fill="#818CF8" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="panel">
          <SectionHeading eyebrow="Languages" title="Comment languages" />
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={languageData} dataKey="value" nameKey="name" innerRadius={54} outerRadius={82} paddingAngle={3}>
                  {languageData.map((_, index) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={TOOLTIP} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="legend-row">{languageData.map((item, index) => <span key={item.name}><i style={{ background: COLORS[index % COLORS.length] }} />{item.name} {item.value}</span>)}</div>
        </article>
      </div>

      <div className="dashboard-grid equal">
        <article className="panel">
          <SectionHeading eyebrow="Data quality" title="Comment quality" />
          <div className="chart-box compact">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={qualityData} layout="vertical" margin={{ top: 5, right: 20, bottom: 5, left: 10 }}>
                <CartesianGrid stroke="#252D40" horizontal={false} />
                <XAxis type="number" stroke="#94A3B8" tickLine={false} allowDecimals={false} />
                <YAxis type="category" dataKey="name" stroke="#94A3B8" tickLine={false} width={62} />
                <Tooltip contentStyle={TOOLTIP} />
                <Bar dataKey="value" fill="#38BDF8" radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="panel">
          <SectionHeading eyebrow="Next steps" title="Explore the analysis" />
          <div className="quick-actions">
            <button type="button" onClick={() => navigate('/app/opportunities')}><Sparkles size={17} /> Content opportunities</button>
            <button type="button" onClick={() => navigate('/app/chat')}><MessageCircle size={17} /> Ask the audience chat</button>
            <button type="button" onClick={() => navigate('/app/competitors')}><Users size={17} /> Review competitors</button>
            <button type="button" onClick={() => navigate('/app/comments')}><Target size={17} /> Explore comment evidence</button>
          </div>
        </article>
      </div>

      {insights?.collection && Object.keys(insights.collection).length > 0 && <CollectionCoverage collection={insights.collection} />}

      {(signals.limitations || dna?.limitations || insights?.opportunities?.limitations) && (
        <article className="panel">
          <SectionHeading eyebrow="Read with care" title="Limitations" />
          <Limitations items={[...new Set([...(signals.limitations || []), ...(dna?.limitations || []), ...(insights?.opportunities?.limitations || [])])]} />
        </article>
      )}
    </div>
  )
}
