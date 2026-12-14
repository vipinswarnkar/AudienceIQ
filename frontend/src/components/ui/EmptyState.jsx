import { Box } from 'lucide-react'
import { Button } from './Button.jsx'

export function EmptyState({ icon: Icon = Box, title = 'Nothing to show', description, action, actionLabel, onAction, className = '' }) {
  return (
    <div className={`ui-empty-state ${className}`.trim()} role="status">
      <span className="ui-empty-icon"><Icon size={20} aria-hidden="true" /></span>
      <h3>{title}</h3>
      {description ? <p>{description}</p> : null}
      {action || (actionLabel && onAction) ? (
        action || <Button variant="secondary" onClick={onAction}>{actionLabel}</Button>
      ) : null}
    </div>
  )
}
