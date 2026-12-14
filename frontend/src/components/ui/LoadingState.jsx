export function LoadingState({ label = 'Loading', rows = 3, className = '' }) {
  return (
    <div className={`ui-loading ${className}`.trim()} role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => (
        <span className="ui-skeleton" key={index} style={{ width: index === rows - 1 ? '72%' : '100%' }} />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  )
}
