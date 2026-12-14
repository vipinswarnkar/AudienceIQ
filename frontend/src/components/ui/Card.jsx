export function Card({ children, as: Component = 'article', elevated = false, interactive = false, className = '', ...props }) {
  const classes = [
    'ui-card',
    elevated ? 'ui-card-elevated' : '',
    interactive ? 'ui-card-interactive' : '',
    className,
  ].filter(Boolean).join(' ')

  return <Component className={classes} {...props}>{children}</Component>
}
