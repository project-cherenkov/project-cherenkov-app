import * as React from "react";

import { cn } from "@/lib/utils";

// An empty list should say what is missing and offer one next step, not just
// "Nothing here". The icon is optional and decorative.
export type EmptyStateProps = {
  icon?: React.ReactNode;
  children: React.ReactNode; // one sentence
  action?: React.ReactNode; // one link or button
  className?: string;
};

export function EmptyState({ icon, children, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-3 rounded-lg border border-dashed border-border-strong p-5 text-sm text-foreground/80",
        className,
      )}
    >
      {icon ? (
        <span aria-hidden="true" className="text-muted-foreground">
          {icon}
        </span>
      ) : null}
      <p>{children}</p>
      {action ? <div>{action}</div> : null}
    </div>
  );
}
