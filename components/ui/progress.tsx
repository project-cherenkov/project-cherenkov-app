import * as React from "react";

import { cn } from "@/lib/utils";

// A bar with a text value. Colour is never the only cue: the value is always
// available as text (visible when `showValue` is set, otherwise as the
// accessible name of the meter). A `role="meter"` fits a measured quantity
// ("23 of 112 rated"); it is not a task-progress spinner.
export type ProgressProps = {
  value: number;
  max: number;
  /** Accessible name, e.g. "Topics rated". */
  label: string;
  /** Text read for the value, e.g. "23 of 112". Defaults to "value / max". */
  valueText?: string;
  showValue?: boolean;
  className?: string;
};

export function Progress({ value, max, label, valueText, showValue = false, className }: ProgressProps) {
  const safeMax = max > 0 ? max : 1;
  const clamped = Math.min(Math.max(value, 0), safeMax);
  const percent = Math.round((clamped / safeMax) * 100);
  const text = valueText ?? `${clamped} / ${max}`;

  return (
    <div className={cn("space-y-1", className)}>
      {showValue ? (
        <div className="flex items-baseline justify-between gap-3 text-xs text-foreground">
          <span>{label}</span>
          <span className="tabular-nums">{text}</span>
        </div>
      ) : null}
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={clamped}
        aria-valuetext={text}
        className="h-2 overflow-hidden rounded-full border border-border-strong bg-muted"
      >
        <div className="h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
