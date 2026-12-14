import { AlertTriangle, RefreshCw } from 'lucide-react'

export function MetricCard({ icon: Icon, label, value, detail, unavailable = false }) {
  return (
    <article className="metric-card">
      <div className="metric-card-head">
        {Icon && <span className="metric-icon">{<Icon size={17} />}</span>}
        <span>{label}</span>
      </div>
      <div className={`metric-value ${unavailable ? 'unavailable' : ''}`}>{unavailable ? 'Unavailable' : value}</div>
      {detail && <div className="metric-detail">{detail}</div>}
    </article>
  )
}

export function SectionHeading({ eyebrow, title, description, action }) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function FeatureUnavailable({ title = 'Feature unavailable', description, onRetry }) {
  return (
    <div className="feature-unavailable" role="status">
      <span className="unavailable-icon"><AlertTriangle size={20} /></span>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      {onRetry && <button className="secondary-button" type="button" onClick={onRetry}><RefreshCw size={15} /> Retry</button>}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="empty-state">
      {Icon && <span className="empty-icon"><Icon size={22} /></span>}
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  )
}
