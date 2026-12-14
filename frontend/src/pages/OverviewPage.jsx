import { useNavigate } from 'react-router-dom'
import { BarChart3, MessageCircle, Target, Users, Video, BrainCircuit } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from 'recharts'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { MetricCard, SectionHeading, EmptyState } from '../components/ui.jsx'
import { demoOpportunities } from '../data/demo/workspace.js'

export default function OverviewPage() {
  const navigate = useNavigate()
  const { mode, currentAnalysis, statistics, processedComments, competitors } = useWorkspace()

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
    { name: 'Own', comments: statistics?.own_comments || 118 },
    { name: 'Competitors', comments: statistics?.competitor_comments || 146 },
  ]
  const languageData = Object.entries(statistics?.language_distribution || { english: 112, hinglish: 84, hindi: 38, unknown: 30 })
    .map(([name, value]) => ({ name, value }))
  const qualityData = [
    { name: 'Eligible', value: statistics?.embedding_eligible_comments || statistics?.quality_distribution?.eligible || 238 },
    { name: 'Noise', value: statistics?.quality_distribution?.noise || 16 },
    { name: 'Spam', value: statistics?.quality_distribution?.suspected_spam || 10 },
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
        <MetricCard icon={MessageCircle} label="Comments collected" value={(statistics?.comments_collected ?? statistics?.total_comments ?? processedComments.length).toLocaleString()} detail="Retained audience records" />
        <MetricCard icon={Users} label="Competitors analyzed" value={statistics?.competitors_analyzed ?? competitors.length} detail="Selected competitors" />
        <MetricCard icon={Video} label="Videos analyzed" value={statistics?.videos_analyzed ?? statistics?.own_videos_analyzed ?? 'Unavailable'} detail="Own and competitor videos" unavailable={mode === 'live' && statistics?.videos_analyzed == null} />
        <MetricCard icon={Target} label="Embedding eligible" value={(statistics?.embedding_eligible_comments ?? 238).toLocaleString()} detail="Prepared in Phase 5" />
        <MetricCard icon={BarChart3} label="Audience sentiment" value="Unavailable" detail="Requires later backend analysis" unavailable />
        <MetricCard icon={SparkleIcon} label="Content opportunities" value={mode === 'demo' ? '2' : 'Unavailable'} detail={mode === 'demo' ? 'Synthetic examples' : 'Requires later backend analysis'} unavailable={mode === 'live'} />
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
