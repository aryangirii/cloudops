export function LoadingState({ label = "Loading…" }) {
  return <div className="feedback-state" role="status" aria-busy="true">{label}</div>;
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="feedback-state feedback-error" role="alert">
      <p>{message}</p>
      {onRetry && <button className="button button-secondary" onClick={onRetry} type="button">Try again</button>}
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="feedback-state empty-state">
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </div>
  );
}
