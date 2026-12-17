import { useState } from 'react'
import { Copy, Send, SlidersHorizontal } from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { FeatureUnavailable, SectionHeading } from '../components/ui.jsx'
import { sendChatMessage } from '../services/chatApi.js'
import { BriefView } from '../components/intelligence.jsx'

const questions = [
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
  const { mode, datasetId } = useWorkspace()
  const [messages, setMessages] = useState(() => [{
    role: 'assistant',
    content: mode === 'demo'
      ? 'This is a synthetic demo conversation. No live RAG backend was contacted.'
      : 'Ask about your audience, uploaded videos, channel niche, or competitors.',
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
    setMessages((items) => [
      ...items,
      { role: 'user', content: prompt },
      { role: 'assistant', content: 'Synthetic response: viewers in this demo workspace repeatedly request an end-to-end RAG deployment project, practical evaluation methods and Hindi/Hinglish explanations. This response is not derived from real comments.' },
    ])
    setQuestion('')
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
          eyebrow={mode === 'demo' ? 'Synthetic evidence assistant' : 'Live RAG assistant'}
          title="Audience research"
          description={mode === 'demo' ? 'Demo responses use fictional evidence only.' : 'Answers use collected comments, video metadata, channel niche, and competitor context where relevant.'}
        />
        <div className="message-list">
          {messages.map((message, index) => (
            <div className={`chat-message ${message.role}`} key={index}>
              <div className="message-meta">{message.role === 'assistant' ? (mode === 'demo' ? 'AudienceIQ demo' : 'AudienceIQ live') : 'You'}{message.role === 'assistant' && <button type="button" aria-label="Copy response" onClick={() => navigator.clipboard?.writeText(message.content)}><Copy size={14} /></button>}</div>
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
        <div className="suggested-questions">{questions.map((item) => <button type="button" key={item} disabled={chatLoading} onClick={() => send(item)}>{item}</button>)}</div>
        <div className="chat-composer">
          <button type="button" aria-label="Source filters"><SlidersHorizontal size={17} /></button>
          <input value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && send()} placeholder={mode === 'demo' ? 'Ask about the demo audience' : 'Ask about the live audience'} disabled={chatLoading} />
          <button type="button" aria-label="Send message" onClick={() => send()} disabled={chatLoading}><Send size={17} /></button>
        </div>
      </article>
      <aside className="evidence-panel">
        <SectionHeading eyebrow="Supporting evidence" title="Sources" />
        {(mode === 'demo'
          ? [
              { evidence_id: 'SYNTH-C1', channel_name: 'Applied AI Notes', original_text: 'Complete RAG end-to-end project request' },
              { evidence_id: 'SYNTH-O1', channel_name: 'The Build Journal', original_text: 'Deployment part 2 request' },
            ]
          : liveEvidence).map((source) => (
          <div className="source-card" key={source.evidence_id || source.record_id}>
            <span>{source.evidence_id || source.comment_id}</span>
            <b>{source.channel_name || 'Channel unavailable'}</b>
            <p>{source.original_text || source.document}</p>
            {source.comment_url
              ? <a href={source.comment_url} target="_blank" rel="noreferrer"><small>Open source comment</small></a>
              : source.video_url
                ? <a href={source.video_url} target="_blank" rel="noreferrer"><small>Open source video</small></a>
              : <small>{mode === 'demo' ? 'Synthetic comment' : 'Source URL unavailable'}</small>}
          </div>
        ))}
      </aside>
    </div>
  )
}

// Minimal formatting for AI answers: **bold** and "- " bullet lines.
function FormattedText({ text }) {
  const lines = String(text || '').split('\n')
  const inline = (line) => line.split(/(\*\*[^*]+\*\*)/g).map((part, index) => (
    part.startsWith('**') && part.endsWith('**') ? <b key={index}>{part.slice(2, -2)}</b> : part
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
