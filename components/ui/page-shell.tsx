import * as React from "react";

import { cn } from "@/lib/utils";

// Page containers had drifted across max-w-2xl, 3xl, 4xl and 5xl, so a sub-nav
// and its page body did not share a left edge. Three named widths, used by
// both the page and its sub-nav, put the edges back on one line.
export const pageWidths = {
  prose: "max-w-3xl", // reading and single-column forms
  app: "max-w-4xl", // planner, timer, account
  wide: "max-w-5xl", // indexes and grids (the header's own width)
} as const;

export type PageWidth = keyof typeof pageWidths;

export type PageShellProps = React.HTMLAttributes<HTMLDivElement> & {
  width?: PageWidth;
};

/** The same container as a class string, for pages that keep their own element (`<main>`, a grid). */
export function pageShellClasses(width: PageWidth = "prose") {
  return `mx-auto px-4 sm:px-6 ${pageWidths[width]}`;
}

export function PageShell({ width = "prose", className, ...props }: PageShellProps) {
  return <div className={cn("mx-auto px-4 sm:px-6", pageWidths[width], className)} {...props} />;
}
