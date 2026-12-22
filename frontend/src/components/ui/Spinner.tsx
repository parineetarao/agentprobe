interface SpinnerProps {
  label?: string;
}

export function Spinner({ label = "Loading" }: SpinnerProps) {
  return (
    <div aria-label={label} className="ui-spinner-wrap" role="status">
      <span aria-hidden="true" className="ui-spinner" />
      <span>{label}</span>
    </div>
  );
}
