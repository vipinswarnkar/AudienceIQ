import { useRef, useState } from 'react'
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
  { number: '01', icon: ScanSearch, title: 'Problem Statement', subtitle: 'The challenge behind content creation.', detail: 'Content creators struggle to understand audience expectations hidden across thousands of comments. Manual research is fragmented, and decisions often rely on assumptions rather than real demand.' },
  { number: '02', icon: Layers, title: 'Project Description', subtitle: 'Intelligence built for creators.', detail: 'AudienceIQ analyzes YouTube channels, competitor activity and audience conversations to transform unstructured feedback into meaningful content intelligence.' },
  { number: '03', icon: Workflow, title: 'Our Solution', subtitle: 'From conversations to content decisions.', detail: 'AudienceIQ combines multilingual comment analysis, semantic intelligence, competitor research and retrieval-augmented generation to identify viewer demands and evidence-backed topics.' },
  { number: '04', icon: Code2, title: 'Technology Stack', subtitle: 'Inside the intelligence engine.', detail: 'React, Vite and Tailwind power the interface. FastAPI, Pydantic and YouTube Data API provide the backend. ChromaDB and RAG are planned; embeddings and preprocessing are implemented.', },
]

const features = [
  { icon: BrainCircuit, title: 'Audience Intelligence', text: 'Turn comments and viewer language into structured audience demand.' },
  { icon: Search, title: 'Competitor Discovery', text: 'Find relevant channels through real YouTube search and semantic ranking.' },
  { icon: BarChart3, title: 'Sentiment Analysis', text: 'Prepare for audience emotion and intent analysis in upcoming phases.' },
  { icon: Target, title: 'Content Gap Detection', text: 'Compare audience requests with existing channel coverage.' },
  { icon: MessageCircleQuestion, title: 'Audience AI Chat', text: 'A future research assistant grounded in retrieved audience evidence.' },
  { icon: FileText, title: 'Content Strategy', text: 'Move from audience signals to practical video briefs and planning.' },
]

export default function LandingPage() {
  const navigate = useNavigate()
  const proximityRef = useRef(null)
  const [expandedCard, setExpandedCard] = useState(null)

  const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })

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
              Transform audience conversations, competitor insights and real viewer demands into actionable content strategies powered by artificial intelligence.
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
              const expanded = expandedCard === card.number
              return (
                <GlassSurface
                  key={card.number}
                  borderRadius={16}
                  borderWidth={0.08}
                  blur={14}
                  opacity={0.72}
                  className={`hero-info-card ${expanded ? 'expanded' : ''}`}
                >
                  <button
                    type="button"
                    className="hero-info-button"
                    onClick={() => setExpandedCard(expanded ? null : card.number)}
                    onFocus={() => setExpandedCard(card.number)}
                    aria-expanded={expanded}
                  >
                    <span className="card-number">{card.number}</span>
                    <Icon className="card-icon" size={21} />
                    <div className="card-text">
                      <h3>{card.title}</h3>
                      <p className="card-subtitle">{card.subtitle}</p>
                      <p className="card-detail">{card.detail}</p>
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
              ['01', 'Connect Your Channel'],
              ['02', 'Discover Relevant Competitors'],
              ['03', 'Analyze Audience Conversations'],
              ['04', 'Identify Content Opportunities'],
              ['05', 'Build an Evidence-Backed Strategy'],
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
            <p className="architecture-description">Completed stages are part of the current backend. Planned analytics and RAG stages are shown separately.</p>
          </div>
          <div className="architecture">
            {[
              ['YouTube Data API', 'completed'],
              ['Channel and Competitor Discovery', 'completed'],
              ['Audience Comment Collection', 'completed'],
              ['Multilingual Preprocessing', 'completed'],
              ['Embeddings and ChromaDB', 'planned'],
              ['Semantic Clustering and Analytics', 'planned'],
              ['Retrieval-Augmented Generation', 'planned'],
              ['Audience Insights and Strategy', 'planned'],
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
          <p>Discover what viewers are asking for and turn real audience demand into a content strategy.</p>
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
    </div>
  )
}
