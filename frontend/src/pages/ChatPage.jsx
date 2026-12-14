import { useState } from 'react'
import { Copy, Send, SlidersHorizontal } from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { FeatureUnavailable, SectionHeading } from '../components/ui.jsx'

const questions = [
  'What topics does my audience want me to cover?',
  'What are my competitors viewers requesting?',
  'Which audience problems are not being addressed?',
  'What should my next YouTube video be about?',
]

export default function ChatPage() {
  const { mode } = useWorkspace()
  const [messages, setMessages] = useState([{ role: 'assistant', content: 'This is a synthetic demo conversation. No live RAG backend was contacted.' }])
  const [question, setQuestion] = useState('')

  function send(text) {
    const prompt = text || question.trim()
    if (!prompt) return
    setMessages((items) => [
      ...items,
      { role: 'user', content: prompt },
      { role: 'assistant', content: 'Synthetic response: viewers in this demo workspace repeatedly request an end-to-end RAG deployment project, practical evaluation methods and Hindi/Hinglish explanations. This response is not derived from real comments.' },
    ])
    setQuestion('')
  }

  if (mode === 'live') {
    return (
      <div className="page-stack">
        <SectionHeading eyebrow="Live workspace" title="Audience AI Chat" />
        <FeatureUnavailable
          title="Audience chatbot unavailable"
          description="Phase 7 RAG retrieval and chat endpoints are not implemented. The browser does not call the LLM provider directly."
        />
      </div>
    )
  }

  return (
    <div className="chat-layout">
      <article className="chat-panel">
        <SectionHeading eyebrow="Synthetic evidence assistant" title="Audience research" description="Demo responses use fictional evidence only." />
        <div className="message-list">
          {messages.map((message, index) => (
            <div className={`chat-message ${message.role}`} key={index}>
              <div className="message-meta">{message.role === 'assistant' ? 'AudienceIQ demo' : 'You'}{message.role === 'assistant' && <button type="button" aria-label="Copy response" onClick={() => navigator.clipboard?.writeText(message.content)}><Copy size={14} /></button>}</div>
              <p>{message.content}</p>
            </div>
          ))}
        </div>
        <div className="suggested-questions">{questions.map((item) => <button type="button" key={item} onClick={() => send(item)}>{item}</button>)}</div>
        <div className="chat-composer">
          <button type="button" aria-label="Source filters"><SlidersHorizontal size={17} /></button>
          <input value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && send()} placeholder="Ask about the demo audience" />
          <button type="button" aria-label="Send message" onClick={() => send()}><Send size={17} /></button>
        </div>
      </article>
      <aside className="evidence-panel">
        <SectionHeading eyebrow="Supporting evidence" title="Sources" />
        <div className="source-card"><span>SYNTH-C1</span><b>Applied AI Notes</b><p>Complete RAG end-to-end project request</p><small>Synthetic comment</small></div>
        <div className="source-card"><span>SYNTH-O1</span><b>The Build Journal</b><p>Request for deployment part 2</p><small>Synthetic comment</small></div>
      </aside>
    </div>
  )
}
