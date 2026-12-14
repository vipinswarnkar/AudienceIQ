import { AlertTriangle } from 'lucide-react'
import { Button } from './Button.jsx'

export function ErrorState({ title = 'Unable to load this view', description, onRetry, retryLabel = 'Try again', className = '' }) {
  return (
    <div className={`ui-error-state ${className}`.trim()} role="alert">
      <span className="ui-error-icon"><AlertTriangle size={20} aria-hidden="true" /></span>
      <div>
        <h3>{title}</h3>
        {description ? <p>{description}</p> : null}
      </div>
      {onRetry ? <Button variant="secondary" onClick={onRetry}>{retryLabel}</Button> : null}
    </div>
  )
}
