import { forwardRef, useId } from 'react'

export const Input = forwardRef(function Input(
  { label, hint, error, icon: Icon, className = '', id, size = 'md', ...props },
  ref,
) {
  const generatedId = useId()
  const inputId = id || generatedId
  const hintId = hint ? `${inputId}-hint` : undefined
  const errorId = error ? `${inputId}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={`ui-field ${className}`}>
      {label ? <label className="ui-label" htmlFor={inputId}>{label}</label> : null}
      <div className={`ui-input-shell ui-input-${size} ${error ? 'ui-input-error' : ''}`}>
        {Icon ? <Icon className="ui-input-icon" size={16} aria-hidden="true" /> : null}
        <input
          ref={ref}
          id={inputId}
          className="ui-input"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          {...props}
        />
      </div>
      {error ? <p className="ui-field-message ui-field-error" id={errorId}>{error}</p> : null}
      {!error && hint ? <p className="ui-field-message" id={hintId}>{hint}</p> : null}
    </div>
  )
})
