import { Target } from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { SectionHeading, FeatureUnavailable } from '../components/ui.jsx'

export default function ContentGapsPage() {
  const { mode } = useWorkspace()
  return (
    <div className="page-stack">
      <SectionHeading eyebrow={mode === 'demo' ? 'Synthetic gap workspace' : 'Live gap workspace'} title="Content Gap Analysis" description="Live gap calculations require backend demand and coverage analysis." />
      {mode === 'demo' ? (
        <>
          <div className="gap-layout">
            <article className="panel">
              <SectionHeading eyebrow="Demand versus coverage" title="Synthetic gap visualization" />
              <div className="gap-bars">
                {[
                  ['RAG deployment', 84, 28],
                  ['RAG evaluation', 68, 42],
                  ['Vector database comparison', 61, 34],
                  ['Python package troubleshooting', 57, 49],
                ].map(([name, demand, coverage]) => (
                  <div className="gap-row" key={name}>
                    <span>{name}</span>
                    <div><i style={{ width: `${demand}%` }} /><b>{demand}% demand</b></div>
                    <div className="coverage"><i style={{ width: `${coverage}%` }} /><b>{coverage}% coverage</b></div>
                  </div>
                ))}
              </div>
            </article>
            <article className="panel evidence-panel">
              <SectionHeading eyebrow="Supporting evidence" title="Underserved topics" />
              {[
                ['RAG deployment', 'Synthetic comments request an end-to-end deployment walkthrough.'],
                ['RAG evaluation', 'Synthetic comments ask how to evaluate response quality.'],
              ].map(([title, detail]) => <button type="button" key={title}><Target size={16} /><span><b>{title}</b><small>{detail}</small></span></button>)}
            </article>
          </div>
        </>
      ) : (
        <FeatureUnavailable
          title="Content gaps require a later backend phase"
          description="Audience demand, own-content coverage and competitor content comparisons are not currently exposed by a REST API."
        />
      )}
    </div>
  )
}
