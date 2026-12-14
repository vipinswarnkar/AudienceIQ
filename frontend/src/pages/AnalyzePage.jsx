import { useState } from 'react'
import { CheckCircle2, Search, SlidersHorizontal } from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { validateChannel } from '../services/channelApi.js'
import StarBorder from '../components/reactbits/StarBorder.jsx'
import FaultyTerminal from '../components/reactbits/FaultyTerminal.jsx'
import { SectionHeading, FeatureUnavailable } from '../components/ui.jsx'
import { demoNiche } from '../data/demo/workspace.js'

function validYouTubeInput(value) {
  const text = value.trim()
  return text.startsWith('@') || /^UC[\w-]{22}$/.test(text) || /^https?:\/\/(www\.|m\.)?(youtube\.com)/i.test(text)
}

export default function AnalyzePage() {
  const { mode, selectedChannel, competitors, setLoading, setError, error } = useWorkspace()
  const [input, setInput] = useState('')
  const [maxOwn, setMaxOwn] = useState(5)
  const [maxCompetitors, setMaxCompetitors] = useState(3)
  const [maxVideos, setMaxVideos] = useState(3)
  const [maxComments, setMaxComments] = useState(50)
  const [validation, setValidation] = useState(null)
  const [processing, setProcessing] = useState(false)

  async function analyze() {
    setValidation(null)
    setError(null)
    if (!validYouTubeInput(input)) {
      setValidation({ valid: false, message: 'Enter a YouTube handle such as @channel or a youtube.com/channel/… URL.' })
      return
    }
    setLoading(true)
    const result = await validateChannel(input, maxOwn)
    setLoading(false)
    if (result.error) {
      setValidation({ valid: false, message: result.error.message })
      return
    }
    setValidation({ valid: true, message: 'Channel input passed backend validation. Live Phase 4 analysis is not exposed as an API route yet.' })
  }

  if (mode === 'demo') {
    const channel = selectedChannel
    return (
      <div className="page-stack">
        <SectionHeading eyebrow="Synthetic analysis workflow" title="Channel onboarding" description="This complete workflow uses the fictional demo workspace." />
        <div className="onboarding-grid">
          <article className="panel">
            <div className="step-header"><span>01</span><div><h3>Connect channel</h3><p>Channel profile and detected niche</p></div></div>
            <div className="channel-profile">
              <div className="channel-avatar">{channel?.channel_name?.charAt(0) || 'A'}</div>
              <div>
                <h3>{channel?.channel_name}</h3>
                <p>Synthetic channel</p>
              </div>
            </div>
            <dl className="profile-details">
              <div><dt>Subscribers</dt><dd>{channel?.subscriber_count?.toLocaleString()}</dd></div>
              <div><dt>Total views</dt><dd>{channel?.view_count?.toLocaleString()}</dd></div>
              <div><dt>Total videos</dt><dd>{channel?.video_count?.toLocaleString()}</dd></div>
              <div><dt>Primary niche</dt><dd>{demoNiche.primary_niche}</dd></div>
              <div><dt>Language</dt><dd>{demoNiche.language}</dd></div>
            </dl>
            <div className="tag-list">{demoNiche.search_keywords.map((tag) => <span key={tag}>{tag}</span>)}</div>
          </article>
          <article className="panel">
            <div className="step-header"><span>02</span><div><h3>Competitor discovery</h3><p>Automatic ranking reflected from Phase 4</p></div></div>
            <div className="compact-competitor-list">
              {competitors.map((competitor) => (
                <div className="compact-competitor" key={competitor.channel_id}>
                  <div className="channel-avatar small">{competitor.channel_name.charAt(0)}</div>
                  <div><h4>{competitor.channel_name}</h4><p>{competitor.matched_keywords.join(' · ')}</p></div>
                  <b>{competitor.similarity_score.toFixed(2)}</b>
                </div>
              ))}
            </div>
          </article>
        </div>
        <article className="panel start-analysis">
          <div className="step-header"><span>03</span><div><h3>Analysis summary</h3><p>Demo workspace settings</p></div></div>
          <div className="analysis-summary">
            <span>5 own videos</span><span>2 competitors</span><span>3 competitor videos each</span><span>50 comments per video</span>
          </div>
          <StarBorder as="button" type="button" onClick={() => setProcessing(true)} color="#818CF8" trailColor="#38BDF8" theme="dark" className="hero-primary">
            Start synthetic analysis
          </StarBorder>
          {processing && (
            <div className="processing-panel">
              <div className="processing-terminal"><FaultyTerminal tint="#818CF8" scanlineIntensity={0.22} glitchAmount={0.35} flickerAmount={0.15} brightness={0.7} mouseReact={false} pageLoadAnimation={false} className="contained-terminal" /></div>
              <div><h3>Demo analysis complete</h3><p>The synthetic workflow is ready. No live request was sent.</p><button className="secondary-button" type="button" onClick={() => setProcessing(false)}>Clear processing state</button></div>
            </div>
          )}
        </article>
      </div>
    )
  }

  return (
    <div className="page-stack">
      <SectionHeading eyebrow="Live channel validation" title="Connect a YouTube channel" description="The current backend validates channel inputs but does not expose the complete analysis pipeline." />
      <article className="panel onboarding-live">
        <label htmlFor="channel-input">YouTube channel URL or handle</label>
        <div className="input-action">
          <Search size={17} />
          <input id="channel-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder="@channel or https://youtube.com/channel/…" />
          <button className="primary-button" type="button" onClick={analyze}>Validate</button>
        </div>
        {validation && (
          <div className={`validation-message ${validation.valid ? 'success' : 'error'}`}>
            {validation.valid ? <CheckCircle2 size={17} /> : <SlidersHorizontal size={17} />}
            {validation.message}
          </div>
        )}
        {error && <div className="validation-message error">{error}</div>}

        <div className="analysis-settings">
          <label>Maximum own videos<input type="number" min="1" max="10" value={maxOwn} onChange={(event) => setMaxOwn(Number(event.target.value))} /></label>
          <label>Maximum competitors<input type="number" min="1" max="10" value={maxCompetitors} onChange={(event) => setMaxCompetitors(Number(event.target.value))} /></label>
          <label>Competitor videos<input type="number" min="1" max="10" value={maxVideos} onChange={(event) => setMaxVideos(Number(event.target.value))} /></label>
          <label>Comments per video<input type="number" min="1" max="100" value={maxComments} onChange={(event) => setMaxComments(Number(event.target.value))} /></label>
        </div>
      </article>
      <FeatureUnavailable
        title="Complete live analysis endpoint unavailable"
        description="This frontend detects the existing validation and health routes. Implementing Phase 4 orchestration as a REST endpoint is separate backend work and is not inferred here."
        onRetry={() => analyze()}
      />
    </div>
  )
}
