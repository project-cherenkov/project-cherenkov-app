import * as React from "react";

import { cn } from "@/lib/utils";

// A loading placeholder. It is decorative (aria-hidden): whoever uses it puts
// the loading state in text or an aria-busy region. Give it the real size of
// what it stands in for, so nothing moves when the content arrives. The pulse
// stops under prefers-reduced-motion.
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-muted motion-reduce:animate-none", className)}
      {...props}
    />
  );
}
