import { useState } from 'react'
import { Check, Copy, RefreshCw } from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { SectionHeading, FeatureUnavailable } from '../components/ui.jsx'

export default function ContentStudioPage() {
  const { mode } = useWorkspace()
  const [copied, setCopied] = useState('')
  async function copy(label, text) {
    await navigator.clipboard?.writeText(text)
    setCopied(label)
    setTimeout(() => setCopied(''), 1200)
  }

  if (mode === 'live') {
    return (
      <div className="page-stack">
        <SectionHeading eyebrow="Live workspace" title="Content Studio" />
        <FeatureUnavailable
          title="Live brief generation unavailable"
          description="A future backend brief-generation contract is required. The browser does not generate or call a fake AI response."
        />
      </div>
    )
  }

  const brief = {
    title: 'Build and deploy a RAG project end to end',
    hook: 'You do not need another RAG overview. You need a project that handles evaluation and deployment.',
    audience: 'Developers building practical AI applications',
    pain: 'Missing deployment steps, unclear evaluation methods and outdated package guidance.',
    outline: ['Define the audience request', 'Set up the retrieval pipeline', 'Evaluate answer quality', 'Deploy a working interface', 'Document the production tradeoffs'],
  }

  return (
    <div className="page-stack">
      <SectionHeading eyebrow="Synthetic content brief" title="Content Studio" description="This is a locally prepared fictional outline, not live AI-generated guidance." action={<button className="primary-button" type="button"><RefreshCw size={15} /> Regenerate unavailable in live mode</button>} />
      <div className="studio-layout">
        <article className="panel brief-preview">
          {[
            ['Suggested title', brief.title],
            ['Opening hook', brief.hook],
            ['Target audience', brief.audience],
            ['Audience pain points', brief.pain],
          ].map(([label, text]) => (
            <div className="brief-section" key={label}>
              <div><span>{label}</span><button type="button" onClick={() => copy(label, text)} aria-label={`Copy ${label}`}>{copied === label ? <Check size={15} /> : <Copy size={15} />}</button></div>
              <p>{text}</p>
            </div>
          ))}
          <div className="brief-section">
            <div><span>Content outline</span></div>
            <ol>{brief.outline.map((item) => <li key={item}>{item}</li>)}</ol>
          </div>
        </article>
        <aside className="panel evidence-panel">
          <SectionHeading eyebrow="Supporting evidence" title="Synthetic sources" />
          <div className="source-card"><span>SYNTH-C1</span><b>Applied AI Notes</b><p>Complete RAG end-to-end project request</p></div>
          <div className="source-card"><span>SYNTH-O1</span><b>The Build Journal</b><p>Deployment part 2 request</p></div>
          <button className="secondary-button" type="button" onClick={() => copy('complete brief', JSON.stringify(brief, null, 2))}>Copy complete brief</button>
        </aside>
      </div>
    </div>
  )
}
