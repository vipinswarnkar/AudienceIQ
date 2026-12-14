import { useId } from 'react'

export function Tooltip({ children, content, side = 'top', className = '' }) {
  const id = useId()

  return (
    <span className={`ui-tooltip ${className}`.trim()}>
      <span aria-describedby={content ? id : undefined}>{children}</span>
      {content ? (
        <span id={id} role="tooltip" className={`ui-tooltip-content ui-tooltip-${side}`}>
          {content}
        </span>
      ) : null}
    </span>
  )
}
