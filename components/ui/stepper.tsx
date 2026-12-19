import * as React from "react";

import { cn } from "@/lib/utils";

// "Step 2 of 3" as text, plus a segmented bar. The text carries the meaning;
// the segments are decoration (aria-hidden). The current step is exposed with
// aria-current="step" on a visually hidden list so a screen reader hears the
// position without the bar.
export type StepperProps = {
  current: number; // 1-based
  total: number;
  /** Formats the visible text, e.g. (c, t) => `Step ${c} of ${t}` (translated by the caller). */
  label: (current: number, total: number) => string;
  /** Optional names for the steps, used for the screen-reader list. */
  steps?: string[];
  className?: string;
};

export function Stepper({ current, total, label, steps, className }: StepperProps) {
  const safeTotal = Math.max(1, total);
  const safeCurrent = Math.min(Math.max(1, current), safeTotal);

  return (
    <div className={cn("space-y-2", className)}>
      <p className="label-mono text-foreground">{label(safeCurrent, safeTotal)}</p>
      <div aria-hidden="true" className="ui-steps flex gap-1.5">
        {Array.from({ length: safeTotal }, (_, index) => (
          <span
            key={index}
            data-n={index + 1}
            data-on={index < safeCurrent}
            data-current={index + 1 === safeCurrent}
            className={cn(
              "ui-step h-1.5 flex-1 rounded-full",
              index < safeCurrent ? "bg-brand" : "bg-muted border border-border-strong",
            )}
          />
        ))}
      </div>
      {steps && steps.length === safeTotal ? (
        <ol className="sr-only">
          {steps.map((name, index) => (
            <li key={name} aria-current={index + 1 === safeCurrent ? "step" : undefined}>
              {name}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
