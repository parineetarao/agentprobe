import type { HTMLAttributes, ReactNode } from "react";

interface PanelProps extends HTMLAttributes<HTMLElement> {
  title?: string;
  children: ReactNode;
}

export function Panel({
  title,
  className = "",
  children,
  ...props
}: PanelProps) {
  return (
    <section className={`ui-panel ${className}`.trim()} {...props}>
      {title ? <div className="ui-panel-header">{title}</div> : null}
      <div className="ui-panel-content">{children}</div>
    </section>
  );
}
