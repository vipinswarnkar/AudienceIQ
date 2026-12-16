import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight, Code2, Layers, ScanSearch, Workflow, BrainCircuit,
  BarChart3, MessageCircleQuestion, Search, Target, FileText,
} from 'lucide-react'
import GlassSurface from '../components/reactbits/GlassSurface.jsx'
import SlicedWaves from '../components/reactbits/SlicedWaves.jsx'
import StrokeText from '../components/reactbits/StrokeText.jsx'
import StarBorder from '../components/reactbits/StarBorder.jsx'
import VariableProximity from '../components/reactbits/VariableProximity.jsx'

const cards = [
  { number: '01', icon: ScanSearch, title: 'Problem Statement', subtitle: 'The challenge behind content creation.', detail: 'Content creators struggle to understand audience expectations hidden across thousands of comments. Manual research is time-consuming, competitor analysis is fragmented, and content decisions often rely on assumptions rather than real audience demand.' },
  { number: '02', icon: Layers, title: 'Project Description', subtitle: 'Intelligence built for creators.', detail: 'AudienceIQ is an AI-powered audience intelligence platform that analyzes YouTube channels, competitor activity and audience conversations to transform unstructured feedback into meaningful content insights.' },
  { number: '03', icon: Workflow, title: 'Our Solution', subtitle: 'From conversations to content decisions.', detail: 'AudienceIQ combines multilingual comment analysis, semantic intelligence, competitor research and retrieval-augmented generation to identify viewer demands, discover content gaps and recommend relevant video topics supported by audience evidence.' },
  {
    number: '04',
    icon: Code2,
    title: 'Technology Stack',
    subtitle: 'Inside the intelligence engine.',
    detail: 'AudienceIQ runs as one FastAPI service with SQLite and a local ChromaDB, plus a React frontend. No paid infrastructure; any OpenAI-compatible AI model works.',
    technologies: [
      { label: 'Frontend', value: 'React, Vite, Tailwind CSS, Recharts' },
      { label: 'Backend', value: 'Python, FastAPI, Pydantic' },
      { label: 'AI and retrieval', value: 'Any OpenAI-compatible model via LangChain, Sentence Transformers, ChromaDB RAG' },
      { label: 'Data and analytics', value: 'YouTube Data API, SQLite, SQLAlchemy, scikit-learn clustering, multilingual emotion rules' },
    ],
  },
]

const features = [
  { icon: BrainCircuit, title: 'Channel DNA', text: 'Recurring topics, formats, series and which uploads beat your own median, with verified facts kept apart from guesses.' },
  { icon: BarChart3, title: 'Audience Emotions', text: 'Nostalgia, curiosity, frustration, relatability and more, labeled on every comment in English, Hindi and Hinglish.' },
  { icon: Search, title: 'Competitor Themes', text: 'See what competitor audiences talk about, what you share and where you can stand apart.' },
  { icon: Target, title: 'Content Opportunities', text: 'Ideas built from audience themes, each labeled as explicit demand, inferred interest or creative suggestion.' },
  { icon: FileText, title: 'Content Briefs', text: 'Titles, hook, structure and thumbnail concept with the supporting comments attached. Refine in one line.' },
  { icon: MessageCircleQuestion, title: 'Audience AI Chat', text: 'Ask about your audience and get answers that cite real comments and videos.' },
]

export default function LandingPage() {
  const navigate = useNavigate()
  const proximityRef = useRef(null)
  const [activeCard, setActiveCard] = useState(null)
  const ActiveCardIcon = activeCard?.icon
  const [panelPosition, setPanelPosition] = useState({ left: 0, top: 0, placement: 'right' })
  const [panelReady, setPanelReady] = useState(false)
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 860px)').matches
  )
  const activeAnchorRef = useRef(null)
  const floatingPanelRef = useRef(null)
  const closeTimerRef = useRef(null)

  const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })

  const cancelClose = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  const scheduleClose = () => {
    cancelClose()
    closeTimerRef.current = window.setTimeout(() => setActiveCard(null), 140)
  }

  const openCard = (card, anchor) => {
    cancelClose()
    activeAnchorRef.current = anchor
    setPanelReady(isMobile)
    setActiveCard(card)
  }

  useEffect(() => {
    const media = window.matchMedia('(max-width: 860px)')
    const handleChange = (event) => setIsMobile(event.matches)
    media.addEventListener?.('change', handleChange)

    const closeOnOutsidePointer = (event) => {
      if (!activeCard) return
      if (
        activeAnchorRef.current?.contains(event.target) ||
        floatingPanelRef.current?.contains(event.target)
      ) return
      setActiveCard(null)
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    return () => {
      cancelClose()
      media.removeEventListener?.('change', handleChange)
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
    }
  }, [activeCard])

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === 'Escape') setActiveCard(null)
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [])

  useLayoutEffect(() => {
    if (!activeCard || isMobile) return undefined

    const positionPanel = () => {
      const anchor = activeAnchorRef.current
      const panel = floatingPanelRef.current
      if (!anchor || !panel) return

      const anchorRect = anchor.getBoundingClientRect()
      const panelRect = panel.getBoundingClientRect()
      const gap = 14
      const viewportPad = 16
      const width = panelRect.width
      const height = panelRect.height
      const viewportWidth = window.innerWidth
      const viewportHeight = window.innerHeight

      let left
      let top
      let placement = 'right'

      if (anchorRect.right + gap + width <= viewportWidth - viewportPad) {
        left = anchorRect.right + gap
        placement = 'right'
      } else if (anchorRect.left - gap - width >= viewportPad) {
        left = anchorRect.left - gap - width
        placement = 'left'
      } else {
        left = Math.min(
          Math.max(viewportPad, anchorRect.left + (anchorRect.width - width) / 2),
          viewportWidth - width - viewportPad,
        )
        placement = 'bottom'
      }

      top = anchorRect.top + (anchorRect.height - height) / 2

      if (placement === 'bottom') {
        if (anchorRect.bottom + gap + height <= viewportHeight - viewportPad) {
          top = anchorRect.bottom + gap
        } else if (anchorRect.top - gap - height >= viewportPad) {
          top = anchorRect.top - gap - height
          placement = 'top'
        } else {
          top = viewportPad
        }
      }

      left = Math.min(Math.max(viewportPad, left), viewportWidth - width - viewportPad)
      top = Math.min(Math.max(viewportPad, top), viewportHeight - height - viewportPad)
      setPanelPosition({ left, top, placement })
      setPanelReady(true)
    }

    positionPanel()
    window.addEventListener('resize', positionPanel)
    window.addEventListener('scroll', positionPanel, true)
    return () => {
      window.removeEventListener('resize', positionPanel)
      window.removeEventListener('scroll', positionPanel, true)
    }
  }, [activeCard, isMobile])

  return (
    <div className="landing">
      <nav className="landing-nav" aria-label="Primary navigation">
        <GlassSurface borderRadius={18} borderWidth={0.06} blur={18} opacity={0.5} className="nav-glass">
          <button className="landing-brand" type="button" onClick={() => scrollTo('top')} aria-label="AudienceIQ home">
            <span className="brand-mark"><span /><span /><span /></span>
            <span>AudienceIQ</span>
          </button>
          <div className="landing-links">
            <button type="button" onClick={() => scrollTo('product')}>Product</button>
            <button type="button" onClick={() => scrollTo('workflow')}>How It Works</button>
            <button type="button" onClick={() => scrollTo('features')}>Features</button>
            <button type="button" onClick={() => scrollTo('technology')}>Technology</button>
          </div>
          <button className="nav-launch" type="button" onClick={() => navigate('/app')}>Launch Dashboard <ArrowRight size={15} /></button>
        </GlassSurface>
      </nav>

      <section className="hero" id="top">
        <div className="hero-waves" aria-hidden="true">
          <SlicedWaves
            color1="#3730A3" color2="#818CF8" color3="#38BDF8"
            ribbons={2} spacing={22} barWidth={0.4} ribbonHeight={0.20}
            spread={0.08} amplitude={0.08} frequency={1.2} speed={0.25}
            perspective={0.35} curve={0.4} blur={0.6} glow={0.35}
            brightness={0.8} position={0.85} grain={0.03} fade={0.7}
            opacity={0.35} mouseInteraction intro lightMode={false} dpr={1.5}
          />
        </div>
        <div className="hero-overlay" />
        <div className="hero-inner">
          <div className="hero-copy">
            <div className="hero-eyebrow"><span /> AI-POWERED CREATOR INTELLIGENCE</div>
            <StrokeText
              text="AudienceIQ"
              strokeColor="#818CF8"
              fillColor="#F1F5F9"
              strokeWidth={1.2}
              drawDuration={1.3}
              fillDelay={0.15}
              stagger={0.045}
              ease="power2.out"
              trigger="mount"
              fillMode="wipe"
              wipeFrom="left"
              fontSize={112}
              fontWeight={800}
              letterSpacing={-5}
              className="hero-stroke"
            />
            <h2>Understand your audience.<br /><span>Create what matters.</span></h2>
            <p className="hero-description">
              Convert audience feelings into content opportunities. AudienceIQ reads your comments and your competitors', finds what viewers feel and care about, and turns it into evidence-labeled video ideas and briefs.
            </p>
            <div className="hero-buttons">
              <StarBorder as="button" type="button" onClick={() => navigate('/app')} color="#818CF8" trailColor="#38BDF8" theme="dark" className="hero-primary">
                Launch Dashboard <ArrowRight size={16} />
              </StarBorder>
              <button className="hero-secondary" type="button" onClick={() => scrollTo('workflow')}>How It Works</button>
            </div>
            <div className="capability-strip">
              <span>Audience Intelligence</span><i /><span>Competitor Analysis</span><i /><span>Evidence-Backed AI</span>
            </div>
          </div>

          <div className="hero-card-grid" id="product">
            {cards.map((card) => {
              const Icon = card.icon
              const active = activeCard?.number === card.number
              return (
                <GlassSurface
                  key={card.number}
                  borderRadius={16}
                  borderWidth={0.08}
                  blur={14}
                  opacity={0.72}
                  className={`hero-info-card ${active ? 'active' : ''}`}
                >
                  <button
                    type="button"
                    className="hero-info-button"
                    onMouseEnter={(event) => openCard(card, event.currentTarget)}
                    onMouseLeave={scheduleClose}
                    onFocus={(event) => openCard(card, event.currentTarget)}
                    onBlur={scheduleClose}
                    onClick={(event) => {
                      if (active) scheduleClose()
                      else openCard(card, event.currentTarget)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        if (active) scheduleClose()
                        else openCard(card, event.currentTarget)
                      }
                    }}
                    aria-haspopup="dialog"
                    aria-expanded={active}
                    aria-controls="hero-information-panel"
                  >
                    <span className="card-number">{card.number}</span>
                    <Icon className="card-icon" size={21} />
                    <div className="card-text">
                      <h3>{card.title}</h3>
                      <p className="card-subtitle">{card.subtitle}</p>
                    </div>
                    <ArrowRight className="card-arrow" size={17} />
                  </button>
                </GlassSurface>
              )
            })}
          </div>
        </div>
      </section>

      <section className="landing-section" id="features">
        <div className="landing-section-inner">
          <div className="section-kicker">Core capabilities</div>
          <div ref={proximityRef} className="variable-heading-wrap">
            <VariableProximity
              label="Intelligence beyond analytics."
              containerRef={proximityRef}
              radius={120}
              falloff="gaussian"
              fromFontVariationSettings="'wght' 500, 'opsz' 9"
              toFontVariationSettings="'wght' 850, 'opsz' 40"
              fromColor="#94A3B8"
              toColor="#F1F5F9"
              scale={1.08}
              lift={-2}
              idleWave
              className="variable-heading"
            />
          </div>
          <div className="feature-grid">
            {features.map((feature) => {
              const Icon = feature.icon
              return (
                <article className="feature-card" key={feature.title}>
                  <span className="feature-icon"><Icon size={20} /></span>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      <section className="landing-section" id="workflow">
        <div className="landing-section-inner">
          <div className="section-kicker">How AudienceIQ works</div>
          <h2 className="landing-section-title">From audience signals to content strategy.</h2>
          <div className="workflow">
            {[
              ['01', 'Paste Your Channel Link'],
              ['02', 'Collect Your and Competitor Comments'],
              ['03', 'Find Emotions and Themes'],
              ['04', 'Get Evidence-Labeled Ideas'],
              ['05', 'Generate and Refine Briefs'],
            ].map(([number, title], index) => (
              <div className="workflow-step" key={title}>
                <span>{number}</span>
                <div><ArrowRight size={17} /></div>
                <h3>{title}</h3>
                {index < 4 && <i />}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-section" id="technology">
        <div className="landing-section-inner architecture-layout">
          <div>
            <div className="section-kicker">Technology architecture</div>
            <h2 className="landing-section-title">One intelligence pipeline.</h2>
            <p className="architecture-description">Every stage listed here runs in the current version. Collected data is saved before the AI stages, so a failed AI step can be retried without downloading again.</p>
          </div>
          <div className="architecture">
            {[
              ['Channel and Competitor Discovery', 'live'],
              ['Parallel Comment Collection with Cache', 'live'],
              ['Multilingual Preprocessing', 'live'],
              ['Embeddings and ChromaDB', 'live'],
              ['Channel DNA', 'live'],
              ['Emotion Labels and Theme Clustering', 'live'],
              ['Content Opportunity Engine', 'live'],
              ['Content Brief Generator', 'live'],
              ['Retrieval-Augmented Chat', 'live'],
            ].map(([label, status]) => (
              <div className={`architecture-row ${status}`} key={label}>
                <span>{label}</span><b>{status}</b>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-cta">
        <div>
          <div className="section-kicker">Start with real audience evidence</div>
          <h2>Your next great video starts with your audience.</h2>
          <p>See what viewers feel, what they ask for and what they have not asked for yet, with every idea labeled by the evidence behind it.</p>
        </div>
        <StarBorder as="button" type="button" onClick={() => navigate('/app')} color="#818CF8" trailColor="#38BDF8" theme="dark" className="hero-primary">
          Start Analyzing <ArrowRight size={16} />
        </StarBorder>
      </section>

      <footer className="landing-footer">
        <button className="landing-brand" type="button" onClick={() => scrollTo('top')}>
          <span className="brand-mark"><span /><span /><span /></span><span>AudienceIQ</span>
        </button>
        <span>Audience intelligence for better creator decisions.</span>
      </footer>

      {activeCard && createPortal(
        <>
          {isMobile && (
            <button
              type="button"
              className="hero-card-popover-backdrop"
              aria-label="Close information panel"
              onClick={() => setActiveCard(null)}
            />
          )}
          <aside
            ref={floatingPanelRef}
            id="hero-information-panel"
            role="dialog"
            aria-modal={isMobile ? 'true' : undefined}
            aria-label={`${activeCard.title} details`}
            className={`hero-card-popover ${panelReady ? 'hero-card-popover-ready' : ''} ${isMobile ? 'hero-card-popover-mobile' : ''}`}
            style={isMobile ? undefined : {
              left: `${panelPosition.left}px`,
              top: `${panelPosition.top}px`,
              '--popover-placement': panelPosition.placement,
            }}
            onMouseEnter={cancelClose}
            onMouseLeave={scheduleClose}
          >
            <div className="hero-card-popover-header">
              <span className="hero-card-popover-number">{activeCard.number}</span>
              {ActiveCardIcon && <ActiveCardIcon className="hero-card-popover-icon" size={20} aria-hidden="true" />}
            </div>
            <h3>{activeCard.title}</h3>
            <div className="hero-card-popover-divider" />
            <p className="hero-card-popover-detail">{activeCard.detail}</p>
            {activeCard.technologies && (
              <div className="hero-card-popover-tech">
                {activeCard.technologies.map((item) => (
                  <div key={item.label}>
                    <span>{item.label}</span>
                    <p>{item.value}</p>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </>,
        document.body,
      )}
    </div>
  )
}
