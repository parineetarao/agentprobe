import { Button } from "./Button";

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry: () => void;
}

export function ErrorState({
  title = "Unable to load data",
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="ui-error-state" role="alert">
      <div>
        <strong>{title}</strong>
        <p>{message}</p>
      </div>
      <Button onClick={onRetry} variant="secondary">
        Retry
      </Button>
    </div>
  );
}
