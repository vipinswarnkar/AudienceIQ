import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Search, SkipForward, SlidersHorizontal } from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { validateChannel } from '../services/channelApi.js'
import {
  getAnalysisStatus,
  retryAnalysis,
  startAnalysis,
} from '../services/analysisApi.js'
import StarBorder from '../components/reactbits/StarBorder.jsx'
import FaultyTerminal from '../components/reactbits/FaultyTerminal.jsx'
import { SectionHeading } from '../components/ui.jsx'
import CollectionCoverage from '../components/CollectionCoverage.jsx'

const STAGE_LABELS = {
  queued: 'Queued',
  channel: 'Channel and niche',
  own_comments: 'Your comments',
  competitors: 'Competitors',
  preprocessing: 'Preprocessing',
  indexing: 'Embeddings and indexing',
  completed: 'Completed',
}
const POLL_INTERVAL_MS = 2000
const MAX_CONSECUTIVE_POLL_ERRORS = 3

function validYouTubeInput(value) {
  const text = value.trim()
  return text.startsWith('@') || /^UC[\w-]{22}$/.test(text) || /^https?:\/\/(www\.|m\.)?(youtube\.com)/i.test(text)
}

// Keep in sync with ANALYSIS_PRESETS in backend/app/schemas/analysis.py.
const PRESET_LIMITS = {
  quick: [3, 2, 3, 20],
  standard: [10, 3, 5, 50],
  deep: [20, 5, 10, 100],
}

export default function AnalyzePage() {
  const { mode, statistics, currentAnalysis, setLoading, setError, error, openLiveAnalysis } = useWorkspace()
  const [input, setInput] = useState('')
  const [initialPreset] = useState(() => {
    const saved = localStorage.getItem('audienceiq-default-preset')
    return PRESET_LIMITS[saved] ? saved : 'standard'
  })
  const [preset, setPreset] = useState(initialPreset)
  const [maxOwn, setMaxOwn] = useState(PRESET_LIMITS[initialPreset][0])
  const [maxCompetitors, setMaxCompetitors] = useState(PRESET_LIMITS[initialPreset][1])
  const [maxVideos, setMaxVideos] = useState(PRESET_LIMITS[initialPreset][2])
  const [maxComments, setMaxComments] = useState(PRESET_LIMITS[initialPreset][3])
  const [validation, setValidation] = useState(null)
  const [processing, setProcessing] = useState(false)
  const [progressMessage, setProgressMessage] = useState('Starting audience analysis')
  const [progress, setProgress] = useState({ stage: 'queued', percent: 0 })
  const [failedJob, setFailedJob] = useState(null)

  const maxPotentialComments =
    maxOwn * maxComments
    + maxCompetitors * maxVideos * maxComments

  function choosePreset(value) {
    const limits = PRESET_LIMITS[value]
    setPreset(value)
    setMaxOwn(limits[0])
    setMaxCompetitors(limits[1])
    setMaxVideos(limits[2])
    setMaxComments(limits[3])
  }

  async function analyze() {
    setValidation(null)
    setError(null)
    if (!validYouTubeInput(input)) {
      setValidation({ valid: false, message: 'Enter a YouTube handle such as @channel or a youtube.com/channel/… URL.' })
      return
    }
    setLoading(true)
    setProcessing(true)
    const validationResult = await validateChannel(input, maxOwn)
    if (validationResult.error) {
      setLoading(false)
      setProcessing(false)
      setValidation({ valid: false, message: validationResult.error.message })
      return
    }
    const started = await startAnalysis(input, maxOwn, {
      preset,
      maxCompetitors,
      maxCompetitorVideos: maxVideos,
      maxCommentsPerVideo: maxComments,
    })
    if (started.error) {
      setLoading(false)
      setProcessing(false)
      setValidation({ valid: false, message: started.error.message })
      return
    }
    setValidation({
      valid: true,
      message: started.data.reused_existing_job
        ? 'An analysis of this channel is already running; showing its progress.'
        : 'Live analysis started and is running.',
    })
    pollAnalysis(started.data.analysis_id)
  }

  function stopProcessing() {
    setLoading(false)
    setProcessing(false)
  }

  function pollAnalysis(analysisId) {
    let attempts = 0
    let consecutiveErrors = 0
    setFailedJob(null)
    const poll = window.setInterval(async () => {
      attempts += 1
      const statusResult = await getAnalysisStatus(analysisId)
      if (statusResult.error) {
        // A single dropped request should not abandon a running analysis.
        consecutiveErrors += 1
        if (consecutiveErrors < MAX_CONSECUTIVE_POLL_ERRORS) return
        window.clearInterval(poll)
        stopProcessing()
        setValidation({ valid: false, message: `${statusResult.error.message}. The analysis may still be running; reopen it from Analysis History.` })
        return
      }
      consecutiveErrors = 0
      const status = statusResult.data
      setProgressMessage(status.status_message || 'Analysis in progress')
      setProgress({ stage: status.stage || 'queued', percent: status.progress ?? 0 })
      if (status.status === 'completed') {
        window.clearInterval(poll)
        stopProcessing()
        setValidation({ valid: true, message: 'Live analysis completed.' })
        await openLiveAnalysis(analysisId)
      } else if (status.status === 'failed') {
        window.clearInterval(poll)
        stopProcessing()
        setFailedJob({ analysisId, retryable: status.retryable, stage: status.failed_stage })
        setValidation({
          valid: false,
          message: status.error_message || status.warnings?.at(-1) || 'Live analysis failed.',
        })
      } else if (attempts >= 450) {
        window.clearInterval(poll)
        stopProcessing()
        setValidation({ valid: false, message: 'Analysis is still running. It can be reopened from Analysis History.' })
      }
    }, POLL_INTERVAL_MS)
  }

  async function retryFailedAnalysis() {
    if (!failedJob) return
    setValidation(null)
    setLoading(true)
    setProcessing(true)
    const result = await retryAnalysis(failedJob.analysisId)
    if (result.error) {
      stopProcessing()
      setValidation({ valid: false, message: result.error.message })
      return
    }
    setValidation({ valid: true, message: 'Retrying the AI stages with the YouTube data already collected.' })
    pollAnalysis(failedJob.analysisId)
  }

  if (mode === 'demo') return <DemoAnalyze />

  return (
    <div className="page-stack">
      <SectionHeading eyebrow="Live channel analysis" title="Connect a YouTube channel" description="The backend validates the channel, starts a persisted analysis, and reports real processing stages." />
      <article className="panel onboarding-live">
        <label htmlFor="channel-input">YouTube channel URL or handle</label>
        <div className="input-action">
          <Search size={17} />
          <input id="channel-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder="@channel or https://youtube.com/channel/…" />
          <button className="primary-button" type="button" onClick={analyze} disabled={processing}>Start analysis</button>
        </div>
        {validation && (
          <div className={`validation-message ${validation.valid ? 'success' : 'error'}`}>
            {validation.valid ? <CheckCircle2 size={17} /> : <SlidersHorizontal size={17} />}
            {validation.message}
          </div>
        )}
        {error && <div className="validation-message error">{error}</div>}
        {failedJob && !processing && (
          <div className="retry-row">
            {failedJob.retryable ? (
              <>
                <span>Your collected YouTube data was saved. Retry only the failed AI stages without using YouTube quota again.</span>
                <button className="secondary-button" type="button" onClick={retryFailedAnalysis}>Retry failed stages</button>
              </>
            ) : (
              <span>Failed during {STAGE_LABELS[failedJob.stage] || failedJob.stage || 'an early stage'} before any data was saved. Check the message above and start a new analysis.</span>
            )}
          </div>
        )}

        <div className="analysis-settings">
          <label>Analysis preset<select value={preset} onChange={(event) => choosePreset(event.target.value)}><option value="quick">Quick</option><option value="standard">Standard</option><option value="deep">Deep</option></select></label>
          <label>Maximum own videos<input type="number" min="1" max="20" value={maxOwn} onChange={(event) => setMaxOwn(Number(event.target.value))} /></label>
          <label>Maximum competitors<input type="number" min="1" max="5" value={maxCompetitors} onChange={(event) => setMaxCompetitors(Number(event.target.value))} /></label>
          <label>Competitor videos<input type="number" min="1" max="10" value={maxVideos} onChange={(event) => setMaxVideos(Number(event.target.value))} /></label>
          <label>Comments per video<input type="number" min="1" max="100" value={maxComments} onChange={(event) => setMaxComments(Number(event.target.value))} /></label>
        </div>
        <p className="analysis-limit-note">
          Maximum potential collection: {maxPotentialComments.toLocaleString()} comments.
          Actual counts may be lower when videos have fewer comments, comments are disabled,
          or some videos are unavailable. Deep analysis may take longer. Limits can be customized.
        </p>
      </article>
      {mode === 'live' && !processing && currentAnalysis?.status === 'completed' && statistics && (
        <article className="panel collection-results">
          <h3>Analysis collection results</h3>
          <p>Collected {statistics.total_collected_comments ?? currentAnalysis.statistics?.total_comments ?? 0} comments:
            {' '}{statistics.own_audience_comments ?? 0} from your channel and
            {' '}{statistics.competitor_audience_comments ?? 0} from competitors.
            Analyzed {currentAnalysis.statistics?.own_videos_analyzed ?? currentAnalysis.recent_videos?.length ?? 0} own videos
            and {statistics.competitor_count ?? currentAnalysis.competitors?.length ?? 0} competitors.
          </p>
        </article>
      )}
      {mode === 'live' && !processing && currentAnalysis?.status === 'completed' && (
        <CollectionCoverage collection={currentAnalysis.statistics?.collection} />
      )}
      {processing && (
        <div className="processing-panel">
          <div className="processing-terminal"><FaultyTerminal tint="#818CF8" scanlineIntensity={0.22} glitchAmount={0.35} flickerAmount={0.15} brightness={0.7} mouseReact={false} pageLoadAnimation={false} className="contained-terminal" /></div>
          <div>
            <h3>{progressMessage}</h3>
            <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}>
              <div className="progress-fill" style={{ width: `${progress.percent}%` }} />
            </div>
            <ol className="stage-list">
              {['channel', 'own_comments', 'competitors', 'preprocessing', 'indexing'].map((stage) => {
                const order = ['queued', 'channel', 'own_comments', 'competitors', 'preprocessing', 'indexing', 'completed']
                const state = order.indexOf(progress.stage) > order.indexOf(stage) ? 'done' : progress.stage === stage ? 'active' : 'pending'
                return <li key={stage} className={state}>{STAGE_LABELS[stage]}</li>
              })}
            </ol>
            <p>{progress.percent}% · Real YouTube collection and indexing are running. Collected data is saved before the AI stages, so a model failure can be retried.</p>
          </div>
        </div>
      )}
    </div>
  )
}

const SIM_STEP_MS = 850

function demoSteps(analysis) {
  const stats = analysis?.statistics || {}
  const signals = analysis?.audience_signals || {}
  const removed = (stats.noise_comments || 0) + (stats.spam_comments || 0)
  return [
    ['YouTube data collection', `Channel profile and ${stats.own_videos_analyzed ?? analysis?.recent_videos?.length ?? 0} recent uploads`],
    ['Competitor discovery', `${stats.competitor_count ?? 0} similar channels in the niche`],
    ['Comment collection', `${stats.total_collected_comments ?? 0} comments from ${stats.videos_analyzed ?? 0} videos`],
    ['Multilingual processing', `English, Hindi and Hinglish cleaned; ${removed} noise or spam removed`],
    ['Semantic embeddings', `${signals.clustered_comment_count ?? 0} comments grouped into ${signals.theme_count ?? 0} themes`],
    ['Audience signal extraction', 'Emotions, intents and underlying interests labeled'],
    ['Emotion-to-opportunity generation', `${analysis?.opportunities?.opportunities?.length ?? 0} ideas, each labeled by its evidence`],
    ['Content briefs and chat', 'Briefs and answers prepared for the workspace'],
  ]
}

function DemoAnalyze() {
  const navigate = useNavigate()
  const { currentAnalysis, competitors } = useWorkspace()
  const [step, setStep] = useState(-1)
  const timer = useRef(null)
  const steps = demoSteps(currentAnalysis)
  const running = step >= 0 && step < steps.length
  const done = step >= steps.length
  const channel = currentAnalysis?.channel
  const synthetic = currentAnalysis?.dataset_info?.kind !== 'recorded'

  useEffect(() => {
    if (!running) return undefined
    timer.current = setTimeout(() => setStep((value) => value + 1), SIM_STEP_MS)
    return () => clearTimeout(timer.current)
  }, [running, step])

  useEffect(() => {
    if (!done) return undefined
    const leave = setTimeout(() => navigate('/app'), 900)
    return () => clearTimeout(leave)
  }, [done, navigate])

  const percent = done ? 100 : step < 0 ? 0 : Math.round((step / steps.length) * 100)

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="Simulated analysis · no data is being collected"
        title="Analyze a channel"
        description="The interactive demo replays a saved sample analysis to show what the full app does. It cannot analyze other channels: run the full-stack app with your own YouTube API key for that."
      />
      <article className="panel onboarding-live">
        <label htmlFor="demo-channel-input">Sample channel</label>
        <div className="input-action">
          <Search size={17} />
          <input id="demo-channel-input" value={`${channel?.channel_name || 'Sample channel'}${synthetic ? ' (fictional)' : ''}`} readOnly aria-readonly="true" />
          <StarBorder as="button" type="button" onClick={() => setStep(0)} color="#818CF8" trailColor="#38BDF8" theme="dark" className="hero-primary" disabled={running}>
            {running ? 'Running simulation…' : done ? 'Opening workspace…' : 'Run sample analysis'}
          </StarBorder>
        </div>
        <p className="muted-note demo-channel-description">{channel?.description}</p>
        {competitors.length > 0 && (
          <div className="tag-list">{competitors.map((c) => <span key={c.channel_id}>{c.channel_name}</span>)}</div>
        )}
        <div className="demo-analyze-actions">
          <button type="button" className="secondary-button" onClick={() => { clearTimeout(timer.current); navigate('/app') }}>
            <SkipForward size={15} /> Skip to dashboard
          </button>
          <small className="muted-note">Takes about {Math.round((steps.length * SIM_STEP_MS) / 1000)} seconds.</small>
        </div>
      </article>
      {step >= 0 && (
        <div className="processing-panel">
          <div className="processing-terminal"><FaultyTerminal tint="#818CF8" scanlineIntensity={0.22} glitchAmount={0.35} flickerAmount={0.15} brightness={0.7} mouseReact={false} pageLoadAnimation={false} className="contained-terminal" /></div>
          <div>
            <span className="simulation-label">Simulation</span>
            <h3>{done ? 'Sample analysis ready' : steps[step]?.[0]}</h3>
            <div className="progress-track" role="progressbar" aria-label="Simulated analysis progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
              <div className="progress-fill" style={{ width: `${percent}%` }} />
            </div>
            <ol className="stage-list detailed">
              {steps.map(([label, detail], index) => (
                <li key={label} className={index < step ? 'done' : index === step ? 'active' : 'pending'}>
                  <b>{label}</b> <small>{detail}</small>
                </li>
              ))}
            </ol>
            <p>{done ? 'Opening the workspace.' : 'Replaying saved results. No YouTube, AI or backend request is made.'}</p>
          </div>
        </div>
      )}
    </div>
  )
}
