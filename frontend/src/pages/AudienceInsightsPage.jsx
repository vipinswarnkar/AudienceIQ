import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { SectionHeading, FeatureUnavailable } from '../components/ui.jsx'
import { Pie, PieChart, ResponsiveContainer, Tooltip, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts'

export default function AudienceInsightsPage() {
  const { mode, statistics, processedComments } = useWorkspace()
  const languageData = Object.entries(statistics?.language_distribution || {}).map(([name, value]) => ({ name, value }))
  const sourceData = [
    { name: 'Own', value: statistics?.own_comments || statistics?.own_comment_count || 0 },
    { name: 'Competitor', value: statistics?.competitor_comments || statistics?.competitor_comment_count || 0 },
  ]
  const colors = ['#818CF8', '#38BDF8', '#34D399', '#94A3B8']

  return (
    <div className="page-stack">
      <SectionHeading eyebrow={mode === 'demo' ? 'Synthetic audience workspace' : 'Live audience workspace'} title="Audience intelligence" description="Only actual preprocessing distributions are shown in Live mode." />
      {mode === 'live' ? (
        <FeatureUnavailable
          title="Sentiment and semantic analytics unavailable"
          description="Live preprocessing language distributions can appear when an analysis endpoint provides processed comments. Sentiment, intent, topic clusters and demand analysis require later backend phases."
        />
      ) : (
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
