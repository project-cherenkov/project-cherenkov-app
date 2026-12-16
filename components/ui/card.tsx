import * as React from "react";

import { cn } from "@/lib/utils";

// The "rounded-lg border border-border bg-card" recipe was written out by hand
// in 26 places. Radius rule: controls are `rounded-md`, cards and panels are
// `rounded-lg`, chips are `rounded-full`. The edge is the soft `border-border`
// on purpose: a card edge is decoration, not a UI boundary (WCAG 1.4.11 does
// not ask for 3:1 there), unlike a form control (see `Input`).
export const cardClasses = "ui-card rounded-lg border border-border bg-card";

// Console style only: the hard dithered offset shadow behind a panel. Classic
// ignores the class. Not on cards that scroll or clip (the shadow is a
// pseudo-element outside the box), and not on cards inside dense lists.
export const unitClasses = "ui-unit";

// Cards that are a whole link share one hover edge. It was the pastel blue
// (1.59:1) on syllabus and materials cards and blue-600 on editorial cards;
// a hover edge is a UI boundary, so it uses the stronger control border.
export const interactiveCardClasses =
  "ui-card-link transition-colors hover:border-brand focus-within:border-brand";

export type CardProps = React.HTMLAttributes<HTMLDivElement> & {
  /** Use when the whole card is (or contains) a link. */
  interactive?: boolean;
};

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, interactive = false, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(cardClasses, "p-5", interactive && interactiveCardClasses, className)}
      {...props}
    />
  ),
);
Card.displayName = "Card";
