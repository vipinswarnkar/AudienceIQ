import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Copy, RotateCcw, Send } from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { FeatureUnavailable, SectionHeading } from '../components/ui.jsx'
import { sendChatMessage } from '../services/chatApi.js'
import { BasisBadge, BriefView } from '../components/intelligence.jsx'
import { copyText } from '../components/briefText.js'
import { createChatEngine, SUGGESTED_QUESTIONS } from '../demo/chatEngine.js'
import { DEMO_STORAGE_PREFIX } from '../config/appMode.js'

const DEMO_CHAT_KEY = `${DEMO_STORAGE_PREFIX}chat`
const DEMO_GREETING = {
  role: 'assistant',
  prerecorded: true,
  content: 'Ask about the sample audience. Answers in this demo are **prerecorded**: your question is matched to a fixed set of answer types built from the sample analysis. No AI model or backend is called.\n\nEvery claim links to the comments, themes and opportunities behind it.',
}

const liveQuestions = [
  'What emotions do my viewers express most?',
  'What is my audience really interested in?',
  'What should I create next?',
  'Which ideas are backed by explicit audience requests?',
  'What do competitor audiences care about that mine does not?',
  'Suggest content ideas based on my niche even if viewers have not asked.',
  'Turn the strongest audience feeling into a video idea.',
  'Make the O1 brief funnier.',
]

const BASIS_LABELS = {
  audience_demand: 'Explicit audience request',
  inferred_interest: 'Inferred audience interest',
  audience_preference: 'Audience preference',
  content_continuation: 'Continues your uploads',
  competitor_inspired: 'Competitor-inspired',
  niche_based: 'Niche-based creative idea',
}

export default function ChatPage() {
  const { mode } = useWorkspace()
  return mode === 'demo' ? <DemoChat /> : <LiveChat />
}

function LiveChat() {
  const { mode, datasetId } = useWorkspace()
  const [messages, setMessages] = useState(() => [{
    role: 'assistant',
    content: 'Ask about your audience, uploaded videos, channel niche, or competitors.',
  }])
  const [question, setQuestion] = useState('')
  const [chatSessionId, setChatSessionId] = useState(null)
  const [liveEvidence, setLiveEvidence] = useState([])
  const [chatLoading, setChatLoading] = useState(false)

  async function send(text) {
    const prompt = text || question.trim()
    if (!prompt || chatLoading) return
    if (mode === 'live') {
      if (!datasetId) {
        setMessages((items) => [
          ...items,
          { role: 'user', content: prompt },
          { role: 'assistant', content: 'Complete a live analysis first so the assistant has a valid dataset.' },
        ])
        setQuestion('')
        return
      }
      setChatLoading(true)
      setMessages((items) => [...items, { role: 'user', content: prompt }])
      const result = await sendChatMessage(
        prompt,
        datasetId,
        { chatSessionId },
      )
      setChatLoading(false)
      setQuestion('')
      if (result.error) {
        setMessages((items) => [
          ...items,
          { role: 'assistant', content: `Request failed: ${result.error.message}` },
        ])
        return
      }
      setChatSessionId(result.data.chat_session_id)
      setLiveEvidence(result.data.retrieved_evidence || [])
      setMessages((items) => [
        ...items,
        {
          role: 'assistant',
          content: result.data.brief ? `Updated the brief for ${result.data.brief.opportunity_id} (version ${result.data.brief.version}).` : result.data.answer,
          recommendations: result.data.recommendations || [],
          warnings: result.data.warnings || [],
          brief: result.data.brief || null,
        },
      ])
      return
    }
  }

  if (mode === 'live') {
    if (!datasetId) {
      return (
        <div className="page-stack">
          <SectionHeading eyebrow="Live workspace" title="Audience AI Chat" />
          <FeatureUnavailable
            title="No live dataset selected"
            description="Complete an analysis or reopen one from Analysis History before asking audience questions."
          />
        </div>
      )
    }
  }

  return (
    <div className="chat-layout">
      <article className="chat-panel">
        <SectionHeading
          eyebrow="Live RAG assistant"
          title="Audience research"
          description="Answers use collected comments, video metadata, channel niche, and competitor context where relevant."
        />
        <div className="message-list">
          {messages.map((message, index) => (
            <div className={`chat-message ${message.role}`} key={index}>
              <div className="message-meta">{message.role === 'assistant' ? 'AudienceIQ live' : 'You'}{message.role === 'assistant' && <button type="button" aria-label="Copy response" onClick={() => navigator.clipboard?.writeText(message.content)}><Copy size={14} /></button>}</div>
              <FormattedText text={message.content} />
              {message.warnings?.map((warning) => <small className="chat-warning" key={warning}>{warning}</small>)}
              {message.brief && <BriefView brief={message.brief} />}
              {message.recommendations?.length > 0 && (
                <div className="recommendation-list">
                  {message.recommendations.map((item, recommendationIndex) => (
                    <article className="recommendation-card" key={`${item.title}-${recommendationIndex}`}>
                      <span className={`recommendation-basis ${item.basis}`}>{BASIS_LABELS[item.basis] || item.basis.replaceAll('_', ' ')}</span>
                      {item.generated_by === 'template' && <span className="recommendation-basis template-note">Template idea (AI unavailable)</span>}
                      <h4>{item.title}</h4>
                      <p>{item.description}</p>
                      <small>{item.format} · {item.why_it_fits}</small>
                      {item.evidence_limitations && <small>Evidence limits: {item.evidence_limitations}</small>}
                    </article>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        {chatLoading && <div className="chat-message assistant thinking"><div className="message-meta">AudienceIQ live</div><p>Thinking… AI answers can take up to a minute on free models.</p></div>}
        <div className="suggested-questions">{liveQuestions.map((item) => <button type="button" key={item} disabled={chatLoading} onClick={() => send(item)}>{item}</button>)}</div>
        <div className="chat-composer">
          <input value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && send()} placeholder="Ask about the live audience" disabled={chatLoading} />
          <button type="button" aria-label="Send message" onClick={() => send()} disabled={chatLoading}><Send size={17} /></button>
        </div>
      </article>
      <aside className="evidence-panel">
        <SectionHeading eyebrow="Supporting evidence" title="Sources" />
        {liveEvidence.map((source) => (
          <div className="source-card" key={source.evidence_id || source.record_id}>
            <span>{source.evidence_id || source.comment_id}</span>
            <b>{source.channel_name || 'Channel unavailable'}</b>
            <p>{source.original_text || source.document}</p>
            {source.comment_url
              ? <a href={source.comment_url} target="_blank" rel="noreferrer"><small>Open source comment</small></a>
              : source.video_url
                ? <a href={source.video_url} target="_blank" rel="noreferrer"><small>Open source video</small></a>
              : <small>Source URL unavailable</small>}
          </div>
        ))}
      </aside>
    </div>
  )
}

function DemoChat() {
  const { currentAnalysis, processedComments } = useWorkspace()
  const engine = useMemo(() => createChatEngine(currentAnalysis), [currentAnalysis])
  const [messages, setMessages] = useState(() => {
    try { return JSON.parse(localStorage.getItem(DEMO_CHAT_KEY) || 'null') || [DEMO_GREETING] } catch { return [DEMO_GREETING] }
  })
  const [question, setQuestion] = useState('')
  const [thinking, setThinking] = useState(false)
  const timer = useRef(null)
  const listRef = useRef(null)
  const byId = useMemo(() => Object.fromEntries(processedComments.map((c) => [c.comment_id, c])), [processedComments])
  const opportunities = useMemo(() => Object.fromEntries((currentAnalysis?.opportunities?.opportunities || []).map((o) => [o.opportunity_id, o])), [currentAnalysis])
  const themes = useMemo(() => Object.fromEntries((currentAnalysis?.audience_signals?.themes || []).map((t) => [t.theme_id, t])), [currentAnalysis])
  const lastAnswer = [...messages].reverse().find((m) => m.role === 'assistant' && m.evidence?.length)

  useEffect(() => {
    localStorage.setItem(DEMO_CHAT_KEY, JSON.stringify(messages.slice(-40)))
    listRef.current?.lastElementChild?.scrollIntoView?.({ block: 'nearest' })
  }, [messages])
  useEffect(() => () => clearTimeout(timer.current), [])

  function send(text) {
    const prompt = (text || question).trim()
    if (!prompt || thinking) return
    const lastOpportunityIds = [...messages].reverse().find((m) => m.opportunities?.length)?.opportunities
    setMessages((items) => [...items, { role: 'user', content: prompt }])
    setQuestion('')
    setThinking(true)
    const reply = engine.answer(prompt, { lastOpportunityIds })
    // A short pause so the reply reads like a conversation. Nothing is computed remotely.
    timer.current = setTimeout(() => {
      setThinking(false)
      setMessages((items) => [...items, { role: 'assistant', prerecorded: true, ...reply }])
    }, 550 + Math.min(700, reply.content.length / 3))
  }

  function clearChat() {
    clearTimeout(timer.current)
    setThinking(false)
    setMessages([DEMO_GREETING])
  }

  return (
    <div className="chat-layout">
      <article className="chat-panel">
        <SectionHeading
          eyebrow="Prerecorded demo answers · no AI model"
          title="Audience research chat"
          description="Questions are matched locally to answers composed from the sample analysis. In the full app, answers come from retrieval over real comments plus an AI model."
          action={<button type="button" className="secondary-button" onClick={clearChat}><RotateCcw size={15} /> Clear chat</button>}
        />
        <div className="message-list" ref={listRef} aria-live="polite">
          {messages.map((message, index) => (
            <div className={`chat-message ${message.role} ${message.unsupported ? 'unsupported' : ''}`} key={index}>
              <div className="message-meta">
                <span>{message.role === 'assistant' ? <>AudienceIQ demo <span className="prerecorded-tag">Prerecorded</span></> : 'You'}</span>
                {message.role === 'assistant' && <button type="button" aria-label="Copy response" onClick={() => copyText(message.content)}><Copy size={14} /></button>}
              </div>
              <FormattedText text={message.content} citations={byId} />
              {(message.opportunities?.length > 0 || message.themes?.length > 0) && (
                <div className="chat-refs">
                  {message.opportunities?.map((id) => opportunities[id] && (
                    <Link key={id} className="chat-ref opportunity" to={`/app/opportunities?focus=${id}`}>
                      <BasisBadge basis={opportunities[id].evidence_basis} label={opportunities[id].evidence_basis_label} /> {id}: {opportunities[id].suggested_title}
                    </Link>
                  ))}
                  {message.themes?.map((id) => themes[id] && <Link key={id} className="chat-ref" to={`/app/audience?theme=${id}`}>{id}: {themes[id].title}</Link>)}
                  {message.evidence?.length > 0 && <Link className="chat-ref" to={`/app/comments?ids=${message.evidence.join(',')}`}>View {message.evidence.length} cited comments</Link>}
                  {message.briefOpportunityId && <Link className="chat-ref" to={`/app/studio?opportunity=${message.briefOpportunityId}`}>Open full brief</Link>}
                </div>
              )}
            </div>
          ))}
          {thinking && <div className="chat-message assistant thinking"><div className="message-meta">AudienceIQ demo</div><p>Finding the matching prerecorded answer…</p></div>}
        </div>
        <div className="suggested-questions">{SUGGESTED_QUESTIONS.map((item) => <button type="button" key={item} disabled={thinking} onClick={() => send(item)}>{item}</button>)}</div>
        <form className="chat-composer" onSubmit={(event) => { event.preventDefault(); send() }}>
          <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about the sample audience, e.g. why O3?" aria-label="Ask a question" disabled={thinking} />
          <button type="submit" aria-label="Send message" disabled={thinking || !question.trim()}><Send size={17} /></button>
        </form>
      </article>
      <aside className="evidence-panel">
        <SectionHeading eyebrow="Supporting evidence" title="Cited comments" />
        {lastAnswer ? lastAnswer.evidence.map((id) => byId[id] && (
          <Link className="source-card" key={id} to={`/app/comments?ids=${id}`}>
            <span>{id} · {byId[id].source_type === 'competitor' ? 'Competitor audience' : 'Your audience'}</span>
            <b>{byId[id].channel_name}</b>
            <p>{byId[id].original_text}</p>
            <small>{byId[id].video_title} · {byId[id].like_count} likes · {currentAnalysis?.dataset_info?.kind === 'recorded' ? 'Recorded comment' : 'Synthetic comment'}</small>
          </Link>
        )) : <p className="muted-note">Ask a question to see the comments behind the answer.</p>}
      </aside>
    </div>
  )
}

// Minimal formatting for answers: **bold**, "- " bullet lines and [c001] citations.
function FormattedText({ text, citations }) {
  const lines = String(text || '').split('\n')
  const cite = (part, index) => part.split(/(\[c\d+\])/g).map((piece, j) => {
    const id = piece.match(/^\[(c\d+)\]$/)?.[1]
    return id && citations?.[id]
      ? <Link key={`${index}-${j}`} className="citation" to={`/app/comments?ids=${id}`} title={citations[id].original_text}>{id}</Link>
      : piece
  })
  const inline = (line) => line.split(/(\*\*[^*]+\*\*)/g).map((part, index) => (
    part.startsWith('**') && part.endsWith('**') ? <b key={index}>{part.slice(2, -2)}</b> : <span key={index}>{cite(part, index)}</span>
  ))
  return (
    <div className="formatted-text">
      {lines.map((line, index) => {
        const trimmed = line.trim()
        if (!trimmed) return <div className="formatted-gap" key={index} />
        if (/^[-*•]\s+/.test(trimmed)) return <p className="formatted-bullet" key={index}>• {inline(trimmed.replace(/^[-*•]\s+/, ''))}</p>
        if (/^#{1,4}\s+/.test(trimmed)) return <p key={index}><b>{trimmed.replace(/^#{1,4}\s+/, '')}</b></p>
        return <p key={index}>{inline(line)}</p>
      })}
    </div>
  )
}
