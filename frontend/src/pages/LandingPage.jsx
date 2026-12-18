import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight, BarChart3, BrainCircuit, Check, Code2, Database, FileText, FolderGit2,
  Languages, Layers, MessageCircleQuestion, PlayCircle, ScanSearch, Search, Sparkles, Target, Users,
} from 'lucide-react'
import GlassSurface from '../components/reactbits/GlassSurface.jsx'
import SlicedWaves from '../components/reactbits/SlicedWaves.jsx'
import StrokeText from '../components/reactbits/StrokeText.jsx'
import StarBorder from '../components/reactbits/StarBorder.jsx'
import VariableProximity from '../components/reactbits/VariableProximity.jsx'
import SignaturePipeline from '../components/landing/SignaturePipeline.jsx'
import DemoVideo from '../components/landing/DemoVideo.jsx'
import { DEMO_ONLY, DEMO_VIDEO_POSTER, DEMO_VIDEO_URL, GITHUB_URL } from '../config/appMode.js'

const STAGES = [
  { icon: Search, title: 'YouTube data collection', text: 'Your channel profile, recent uploads and their comments, collected in parallel through the YouTube Data API with a response cache.' },
  { icon: Users, title: 'Competitor discovery', text: 'Similar channels found from your niche keywords and ranked by semantic similarity, so their audiences can be compared with yours.' },
  { icon: Languages, title: 'Multilingual processing', text: 'English, Hindi and Hinglish comments cleaned, deduplicated and checked for spam and noise before analysis.' },
  { icon: Database, title: 'Semantic embeddings', text: 'A multilingual sentence-transformer model embeds every usable comment and stores it in a local ChromaDB index.' },
  { icon: BarChart3, title: 'Audience signal extraction', text: 'Comments labeled with emotions and intents, then clustered into themes that are named from representative comments.' },
  { icon: Sparkles, title: 'Emotion-to-opportunity generation', text: 'Themes become video ideas, each labeled by its evidence: explicit demand, inferred interest, preference, continuation, competitor or niche.' },
  { icon: MessageCircleQuestion, title: 'Multi-source RAG', text: 'Chat answers retrieve your comments, competitor comments, video metadata and Channel DNA, and cite what they used.' },
  { icon: FileText, title: 'Content briefs', text: 'Titles, hook, structure, key scenes and a thumbnail concept, with the supporting comments attached. Refine in one line.' },
]

const COMPARISON = [
  ['Real evidence', 'Every idea links to the actual comments behind it.', 'Works with whatever you paste in.'],
  ['Automated research', 'Collects your comments and competitors\' comments for you.', 'You gather and paste the data yourself.'],
  ['Emotional patterns', 'Labels every usable comment and groups them into themes.', 'Reads only what fits in the conversation.'],
  ['Competitor intelligence', 'Keeps competitor audience signals separate from yours.', 'Depends on what you provide.'],
  ['Traceable recommendations', 'Labels each idea as demand, inference or creative suggestion.', 'Usually does not separate evidence from ideas.'],
  ['Channel-specific strategy', 'Uses your Channel DNA: topics, formats and what beats your own median.', 'Needs you to describe your channel each time.'],
]

const FULL_STACK = [
  ['Frontend', 'React 19, Vite, Tailwind CSS, Recharts, React Router'],
  ['Backend', 'Python, FastAPI, Pydantic, SQLAlchemy with SQLite'],
  ['Data', 'YouTube Data API v3 with response caching'],
  ['Retrieval', 'Sentence Transformers (multilingual MiniLM), ChromaDB'],
  ['Analysis', 'scikit-learn clustering, multilingual emotion and intent rules'],
  ['AI', 'Any OpenAI-compatible model through LangChain, with time limits and fallbacks'],
]

const DEMO_STACK = [
  ['Build', 'The same React and Vite frontend, deployed as static files'],
  ['Data', 'A bundled sample analysis with consistent, traceable evidence'],
  ['Storage', 'Your browser\'s localStorage for chat and planner, with a reset'],
  ['Chat', 'Local question matching to prerecorded answers, clearly labeled'],
  ['Needs', 'No backend, no API keys, no AI model, no database'],
]

export default function LandingPage() {
  const navigate = useNavigate()
  const proximityRef = useRef(null)
  const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="landing">
      <nav className="landing-nav" aria-label="Primary navigation">
        <GlassSurface borderRadius={18} borderWidth={0.06} blur={18} opacity={0.5} className="nav-glass">
          <button className="landing-brand" type="button" onClick={() => scrollTo('top')} aria-label="AudienceIQ home">
            <span className="brand-mark"><span /><span /><span /></span>
            <span>AudienceIQ</span>
          </button>
          <div className="landing-links">
            <button type="button" onClick={() => scrollTo('problem')}>Product</button>
            <button type="button" onClick={() => scrollTo('workflow')}>How It Works</button>
            <button type="button" onClick={() => scrollTo('demo-video')}>Demo Video</button>
            <button type="button" onClick={() => scrollTo('technology')}>Technology</button>
          </div>
          <button className="nav-launch" type="button" onClick={() => navigate('/app/analyze')}>Explore Demo <ArrowRight size={15} /></button>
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
            <div className="hero-eyebrow"><span /> Audience intelligence for YouTube creators</div>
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
            <h1 className="hero-tagline">Turn Audience Emotions Into <span>Your Next Great Video.</span></h1>
            <p className="hero-description">
              Discover what your audience feels, understand what matters to them, and transform real audience signals into your next content opportunity.
            </p>
            <div className="hero-buttons">
              <StarBorder as="button" type="button" onClick={() => navigate('/app/analyze')} color="#818CF8" trailColor="#38BDF8" theme="dark" className="hero-primary">
                Explore Interactive Demo <ArrowRight size={16} />
              </StarBorder>
              <button className="hero-secondary" type="button" onClick={() => scrollTo('demo-video')}><PlayCircle size={16} /> Watch Product Demo</button>
              <a className="hero-secondary" href={GITHUB_URL} target="_blank" rel="noreferrer"><FolderGit2 size={16} /> View GitHub Repository</a>
            </div>
            <blockquote className="hero-philosophy">
              Your audience is already telling you what matters. They just aren't always asking directly.
            </blockquote>
          </div>
          <GlassSurface borderRadius={18} borderWidth={0.08} blur={14} opacity={0.72} className="hero-pipeline-card">
            <SignaturePipeline />
          </GlassSurface>
        </div>
      </section>

      <section className="landing-section" id="problem">
        <div className="landing-section-inner problem-solution">
          <article className="story-card">
            <span className="story-icon"><ScanSearch size={20} /></span>
            <div className="section-kicker">The problem</div>
            <h2>The best ideas hide in comments nobody has time to read.</h2>
            <p>Creators get thousands of comments across their own videos and their competitors'. Most never say "please make a video on this". They share memories, laugh at a character, complain about a pressure or ask how something was made. Reading all of it by hand is slow, and decisions end up based on guesses.</p>
          </article>
          <article className="story-card">
            <span className="story-icon"><Layers size={20} /></span>
            <div className="section-kicker">The solution</div>
            <h2>Read the feeling, find the interest, label the evidence.</h2>
            <p>AudienceIQ collects comments from your channel and similar channels, labels the emotions and intents behind them, and groups them into themes. It turns those themes into video ideas and briefs, and labels every idea honestly: asked for, inferred from a feeling, or a creative suggestion.</p>
          </article>
        </div>
      </section>

      <section className="landing-section" id="workflow">
        <div className="landing-section-inner">
          <div className="section-kicker">How AudienceIQ works</div>
          <h2 className="landing-section-title">Eight stages from comments to a content brief.</h2>
          <div className="stage-grid">
            {STAGES.map((stage, index) => {
              const Icon = stage.icon
              return (
                <article className="stage-card" key={stage.title}>
                  <div className="stage-card-head"><span>{String(index + 1).padStart(2, '0')}</span><Icon size={18} /></div>
                  <h3>{stage.title}</h3>
                  <p>{stage.text}</p>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      <section className="landing-section" id="demo-video">
        <div className="landing-section-inner video-section">
          <div>
            <div className="section-kicker">Product walkthrough</div>
            <h2 className="landing-section-title">See AudienceIQ in Action</h2>
            <p className="architecture-description">Watch how AudienceIQ goes from a channel link to audience emotions, evidence-labeled content opportunities and a ready-to-use content brief.</p>
            <button type="button" className="hero-secondary" onClick={() => navigate('/app/analyze')}>Try the interactive demo <ArrowRight size={15} /></button>
          </div>
          <DemoVideo src={DEMO_VIDEO_URL} poster={DEMO_VIDEO_POSTER} />
        </div>
      </section>

      <section className="landing-section" id="compare">
        <div className="landing-section-inner">
          <div className="section-kicker">Why a dedicated tool</div>
          <div ref={proximityRef} className="variable-heading-wrap">
            <VariableProximity
              label="Evidence, not guesses."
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
          <div className="table-wrap comparison-wrap">
            <table className="comparison-table">
              <thead><tr><th scope="col">Capability</th><th scope="col">AudienceIQ</th><th scope="col">Pasting comments into a general chat assistant</th></tr></thead>
              <tbody>
                {COMPARISON.map(([label, ours, generic]) => (
                  <tr key={label}><th scope="row">{label}</th><td><Check size={14} /> {ours}</td><td>{generic}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted-note comparison-note">General assistants are useful for many things. The difference is the pipeline around the model: collection, labeling, clustering and evidence tracking.</p>
        </div>
      </section>

      <section className="landing-section" id="technology">
        <div className="landing-section-inner">
          <div className="section-kicker">Technology</div>
          <h2 className="landing-section-title">One codebase, two ways to run it.</h2>
          <div className="tech-columns">
            <article className="tech-card">
              <div className="tech-card-head"><BrainCircuit size={18} /><h3>Full-stack application</h3></div>
              <p>Runs locally with your own YouTube API key and any OpenAI-compatible model. No paid infrastructure.</p>
              <dl>{FULL_STACK.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </article>
            <article className="tech-card">
              <div className="tech-card-head"><Code2 size={18} /><h3>Interactive demo (this site)</h3></div>
              <p>The same frontend running on a bundled sample analysis, so anyone can explore it without setup.</p>
              <dl>{DEMO_STACK.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </article>
          </div>
        </div>
      </section>

      <section className="landing-cta">
        <div>
          <div className="section-kicker">Try it now</div>
          <h2>Your next great video starts with your audience.</h2>
          <p>Explore a sample channel's emotions, themes, opportunities and briefs. {DEMO_ONLY ? 'The demo uses synthetic data and runs entirely in your browser.' : 'Switch to Live mode to analyze your own channel.'}</p>
        </div>
        <StarBorder as="button" type="button" onClick={() => navigate('/app/analyze')} color="#818CF8" trailColor="#38BDF8" theme="dark" className="hero-primary">
          Explore Interactive Demo <Target size={16} />
        </StarBorder>
      </section>

      <footer className="landing-footer">
        <button className="landing-brand" type="button" onClick={() => scrollTo('top')}>
          <span className="brand-mark"><span /><span /><span /></span><span>AudienceIQ</span>
        </button>
        <span>Turn audience emotions into your next great video.</span>
        <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="footer-link"><FolderGit2 size={14} /> Source on GitHub</a>
      </footer>
    </div>
  )
}
