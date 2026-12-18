import { useEffect, useState } from 'react'

const STAGES = ['Comment', 'Emotion', 'Underlying interest', 'Opportunity', 'Video idea']

// Illustrative examples written for the landing page, not real comments.
const PIPELINE_EXAMPLES = [
  ['"This reminded me of my school days."', 'Nostalgia', 'Shared school memories', 'Relatable school-life comedy', 'Things Only Backbenchers Will Remember'],
  ['"How do you film a whole class with three people?"', 'Curiosity', 'The craft behind the channel', 'A behind-the-scenes story', 'How Three People Film an Entire Classroom'],
  ['"Explaining 72 marks at dinner was the hardest thing."', 'Frustration', 'Feeling understood about marks pressure', 'Kind comedy about results day', 'Results Day: Explaining Marks at Home'],
]

function prefersReducedMotion() {
  if (typeof window === 'undefined') return false
  return document.documentElement.dataset.reducedMotion === 'true'
    || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
}

export default function SignaturePipeline() {
  const [reduced] = useState(prefersReducedMotion)
  const [example, setExample] = useState(0)
  const [stage, setStage] = useState(reduced ? STAGES.length - 1 : 0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (reduced || paused) return undefined
    const timer = setTimeout(() => {
      if (stage < STAGES.length - 1) setStage(stage + 1)
      else { setExample((example + 1) % PIPELINE_EXAMPLES.length); setStage(0) }
    }, stage === STAGES.length - 1 ? 2600 : 900)
    return () => clearTimeout(timer)
  }, [stage, example, paused, reduced])

  const values = PIPELINE_EXAMPLES[example]
  return (
    <div
      className="signature-pipeline"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="signature-head">
        <span className="signature-label">Illustrative example</span>
        <div className="signature-tabs" role="tablist" aria-label="Pipeline examples">
          {PIPELINE_EXAMPLES.map((item, index) => (
            <button
              key={item[1]}
              type="button"
              role="tab"
              aria-selected={index === example}
              className={index === example ? 'active' : ''}
              onClick={() => { setExample(index); setStage(reduced ? STAGES.length - 1 : 0) }}
            >
              {item[1]}
            </button>
          ))}
        </div>
      </div>
      <ol className="signature-steps" aria-live="polite">
        {STAGES.map((label, index) => (
          <li key={label} className={`signature-step step-${index} ${index <= stage ? 'visible' : ''} ${index === stage ? 'current' : ''}`}>
            <span className="signature-step-label">{label}</span>
            <span className="signature-step-value">{values[index]}</span>
          </li>
        ))}
      </ol>
      <p className="signature-note">Nobody asked for this video. AudienceIQ reads the feeling, labels the idea as inferred interest and links it back to the comments behind it.</p>
    </div>
  )
}
