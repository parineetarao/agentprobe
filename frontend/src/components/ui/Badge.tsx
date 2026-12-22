import type { HTMLAttributes, ReactNode } from "react";

export type BadgeVariant =
  | "danger"
  | "warning"
  | "success"
  | "neutral"
  | "accent";

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  children: ReactNode;
}

export function Badge({
  variant = "neutral",
  className = "",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={`ui-badge ui-badge-${variant} ${className}`.trim()}
      {...props}
    >
      {children}
    </span>
  );
}
