import { useNavigate } from 'react-router-dom'
import { BarChart3, MessageCircle, Target, Users, Video, BrainCircuit } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from 'recharts'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { MetricCard, SectionHeading, EmptyState } from '../components/ui.jsx'
import { demoOpportunities } from '../data/demo/workspace.js'
import CollectionCoverage from '../components/CollectionCoverage.jsx'
import { ChannelDnaPanel, BasisBadge, Limitations } from '../components/intelligence.jsx'
import { useInsights, humanize } from '../components/intelligenceData.js'

export default function OverviewPage() {
  const navigate = useNavigate()
  const { mode, currentAnalysis, statistics, processedComments, competitors } = useWorkspace()
  const { insights } = useInsights()
  const live = mode === 'live' ? insights : null
  const signals = live?.audience_signals || {}
  const topEmotions = Object.entries(signals.distributions?.all?.emotions?.counts || {})
    .filter(([name]) => !['unknown', 'appreciation'].includes(name)).slice(0, 3)
  const emotionDenominator = signals.distributions?.all?.emotions?.denominator || 0
  const opportunityList = live?.opportunities?.opportunities || []

  if (mode === 'live' && !currentAnalysis) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No live analysis selected"
        description="Run a channel analysis to populate this workspace with real YouTube and preprocessing data."
        action={<button className="primary-button" type="button" onClick={() => navigate('/app/analyze')}>Start analysis</button>}
      />
    )
  }

  const sourceData = [
    { name: 'Own', comments: mode === 'demo' ? (statistics?.own_comments || 118) : (statistics?.own_audience_comments || 0) },
    { name: 'Competitors', comments: mode === 'demo' ? (statistics?.competitor_comments || 146) : (statistics?.competitor_audience_comments || 0) },
  ]
  const languageData = Object.entries(
    statistics?.language_distribution
      || (mode === 'demo' ? { english: 112, hinglish: 84, hindi: 38, unknown: 30 } : {}),
  )
    .map(([name, value]) => ({ name, value }))
  const qualityData = [
    { name: 'Eligible', value: mode === 'demo' ? (statistics?.embedding_eligible_comments || statistics?.quality_distribution?.eligible || 238) : (statistics?.eligible_comments || 0) },
    { name: 'Noise', value: mode === 'demo' ? (statistics?.quality_distribution?.noise || 16) : (statistics?.noise_comments || 0) },
    { name: 'Spam', value: mode === 'demo' ? (statistics?.quality_distribution?.suspected_spam || 10) : (statistics?.spam_comments || 0) },
  ]
  const colors = ['#818CF8', '#38BDF8', '#34D399', '#94A3B8']

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow={mode === 'demo' ? 'Synthetic demonstration workspace' : 'Live workspace'}
        title={currentAnalysis?.channel?.channel_name || 'Channel overview'}
        description={currentAnalysis?.niche?.primary_niche ? `Detected niche: ${currentAnalysis.niche.primary_niche}` : 'Real channel analytics appear after a live analysis.'}
        action={<button className="primary-button" type="button" onClick={() => navigate('/app/analyze')}><BrainCircuit size={16} /> New analysis</button>}
      />

      <div className="metrics-grid">
        <MetricCard icon={MessageCircle} label="Comments collected" value={(mode === 'demo' ? (statistics?.comments_collected ?? statistics?.total_comments ?? processedComments.length) : (statistics?.total_collected_comments ?? processedComments.length)).toLocaleString()} detail="Retained audience records" />
        <MetricCard icon={Users} label="Competitors analyzed" value={mode === 'demo' ? (statistics?.competitors_analyzed ?? competitors.length) : (statistics?.competitor_count ?? competitors.length)} detail="Selected competitors" />
        <MetricCard icon={Video} label="Videos analyzed" value={statistics?.videos_analyzed ?? statistics?.own_videos_analyzed ?? 'Unavailable'} detail="Own and competitor videos" unavailable={mode === 'live' && statistics?.videos_analyzed == null} />
        <MetricCard icon={Target} label="Embedding eligible" value={(mode === 'demo' ? (statistics?.embedding_eligible_comments ?? 238) : (statistics?.eligible_comments ?? 0)).toLocaleString()} detail="Prepared for retrieval" />
        <MetricCard icon={BarChart3} label="Audience themes" value={mode === 'demo' ? 'Unavailable' : (signals.theme_count ?? 'Unavailable')} detail={mode === 'demo' ? 'Run a live analysis' : 'Groups of similar comments'} unavailable={mode === 'demo' || signals.theme_count == null} />
        <MetricCard icon={SparkleIcon} label="Content opportunities" value={mode === 'demo' ? '2' : (opportunityList.length || 'Unavailable')} detail={mode === 'demo' ? 'Synthetic examples' : 'Evidence-labeled ideas'} unavailable={mode === 'live' && !opportunityList.length} />
      </div>

      <div className="dashboard-grid two-thirds">
        <article className="panel">
          <SectionHeading eyebrow="Comment distribution" title="Own vs competitor audience" />
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sourceData} margin={{ top: 10, right: 10, bottom: 0, left: -20 }}>
                <CartesianGrid stroke="#252D40" vertical={false} />
                <XAxis dataKey="name" stroke="#94A3B8" tickLine={false} />
                <YAxis stroke="#94A3B8" tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: '#101521', border: '1px solid #252D40', borderRadius: 8 }} />
                <Bar dataKey="comments" fill="#818CF8" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="panel">
          <SectionHeading eyebrow="Language distribution" title="Audience languages" />
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={languageData} dataKey="value" nameKey="name" innerRadius={54} outerRadius={82} paddingAngle={3}>
                  {languageData.map((_, index) => <Cell key={index} fill={colors[index % colors.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: '#101521', border: '1px solid #252D40', borderRadius: 8 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </article>
      </div>

      <div className="dashboard-grid equal">
        <article className="panel">
          <SectionHeading eyebrow="Data quality" title="Comment quality" />
          <div className="chart-box compact">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={qualityData} layout="vertical" margin={{ top: 5, right: 20, bottom: 5, left: 10 }}>
                <CartesianGrid stroke="#252D40" horizontal={false} />
                <XAxis type="number" stroke="#94A3B8" tickLine={false} />
                <YAxis type="category" dataKey="name" stroke="#94A3B8" tickLine={false} width={62} />
                <Tooltip contentStyle={{ background: '#101521', border: '1px solid #252D40', borderRadius: 8 }} />
                <Bar dataKey="value" fill="#38BDF8" radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="panel">
          <SectionHeading eyebrow="Quick actions" title="Continue analysis" />
          <div className="quick-actions">
            <button type="button" onClick={() => navigate('/app/comments')}><MessageCircle size={17} /> Explore comments</button>
            <button type="button" onClick={() => navigate('/app/competitors')}><Users size={17} /> Review competitors</button>
            <button type="button" onClick={() => navigate('/app/opportunities')}><Target size={17} /> View opportunities</button>
          </div>
        </article>
      </div>

      {live && (
        <>
          {live.collection && Object.keys(live.collection).length > 0 && <CollectionCoverage collection={live.collection} />}
          {live.channel_dna?.verified && (
            <article className="panel">
              <SectionHeading eyebrow="Channel DNA" title="What this channel is about" description="Verified facts come from public YouTube data. Inferred traits are estimates." />
              <ChannelDnaPanel dna={live.channel_dna} />
            </article>
          )}
          <div className="dashboard-grid equal">
            <article className="panel">
              <SectionHeading eyebrow="Audience signals" title="Strongest expressed emotions" description="Excludes plain appreciation, which is common everywhere." />
              {topEmotions.length ? (
                <div className="evidence-list">{topEmotions.map(([name, count]) => (
                  <div key={name}><b className="capitalize">{humanize(name)}</b><p>{count} of {emotionDenominator} usable comments (rule-based)</p></div>
                ))}</div>
              ) : <p className="muted-note">No strong emotional signal beyond general appreciation.</p>}
              <button type="button" className="link-button" onClick={() => navigate('/app/audience')}>Open audience insights →</button>
            </article>
            <article className="panel">
              <SectionHeading eyebrow="Content opportunities" title="Top ideas" />
              {opportunityList.length ? (<>
                <div className="evidence-list">
                  {opportunityList.slice(0, 4).map((item) => (
                    <div key={item.opportunity_id}>
                      <b>{item.suggested_title}</b>
                      <p><BasisBadge basis={item.evidence_basis} label={item.evidence_basis_label} />{item.supporting_comment_count ? ` ${item.supporting_comment_count} supporting comments` : ''}</p>
                    </div>
                  ))}
                </div>
                <button type="button" className="link-button" onClick={() => navigate('/app/opportunities')}>Open content opportunities →</button>
              </>) : <p className="muted-note">No opportunities stored for this analysis yet.</p>}
            </article>
          </div>
          {(signals.limitations || live.opportunities?.limitations) && (
            <article className="panel">
              <SectionHeading eyebrow="Read with care" title="Limitations" />
              <Limitations items={[...(signals.limitations || []), ...(live.channel_dna?.limitations || [])]} />
            </article>
          )}
        </>
      )}

      {mode === 'demo' && (
        <article className="panel">
          <SectionHeading eyebrow="Synthetic opportunity preview" title="Top content opportunities" />
          <div className="opportunity-preview">
            {demoOpportunities.map((item) => (
              <button type="button" key={item.id} onClick={() => navigate('/app/opportunities')}>
                <span>{item.title}</span><ArrowRightIcon />
              </button>
            ))}
          </div>
        </article>
      )}
    </div>
  )
}

function SparkleIcon(props) { return <Target {...props} /> }
function ArrowRightIcon() { return <span aria-hidden="true">→</span> }
