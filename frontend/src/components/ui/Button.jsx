import { forwardRef } from 'react'

export const Button = forwardRef(function Button(
  { children, variant = 'primary', size = 'md', icon: Icon, iconPosition = 'left', loading = false, className = '', disabled, type = 'button', ...props },
  ref,
) {
  const classes = [
    'ui-button',
    `ui-button-${variant}`,
    `ui-button-${size}`,
    loading ? 'ui-button-loading' : '',
    className,
  ].filter(Boolean).join(' ')

  return (
    <button ref={ref} type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading ? <span className="ui-spinner" aria-hidden="true" /> : null}
      {!loading && Icon && iconPosition === 'left' ? <Icon size={16} aria-hidden="true" /> : null}
      {children}
      {!loading && Icon && iconPosition === 'right' ? <Icon size={16} aria-hidden="true" /> : null}
    </button>
  )
})
