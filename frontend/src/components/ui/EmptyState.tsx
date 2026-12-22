interface EmptyStateProps {
  title: string;
  description?: string;
}

export function EmptyState({ title, description }: EmptyStateProps) {
  return (
    <div className="ui-empty-state" role="status">
      <span className="ui-empty-state-title">{title}</span>
      {description ? <p>{description}</p> : null}
    </div>
  );
}
