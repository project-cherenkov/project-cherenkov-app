"use client";

import type { MouseEvent } from "react";
import { Check, Minus, X } from "lucide-react";

import { cn } from "@/lib/utils";

// Where a question stands. Before grading: unanswered / partial / answered.
// After grading: correct / incorrect, or skipped when it was never answered.
export type ChipState = "unanswered" | "partial" | "answered" | "correct" | "incorrect" | "skipped";

export interface ChipItem {
  id: string;
  number: number;
  state: ChipState;
  // The accessible name, which spells the state out in words.
  label: string;
}

// Colour is never the only signal: a mark (tick, cross, dash) or a dashed edge
// says the same thing, and the label says it in words.
const stateClass: Record<ChipState, string> = {
  unanswered: "border-border bg-card text-muted-foreground hover:bg-muted",
  partial: "border-dashed border-border-strong bg-card text-foreground hover:bg-muted",
  answered: "border-border-strong bg-muted text-foreground",
  correct: "border-success-border bg-success-bg text-success",
  incorrect: "border-danger-border bg-danger-bg text-danger",
  skipped: "border-dashed border-border bg-card text-muted-foreground hover:bg-muted",
};

function Mark({ state }: { state: ChipState }) {
  const className = "h-3 w-3 shrink-0";
  if (state === "answered" || state === "correct") return <Check className={className} aria-hidden />;
  if (state === "incorrect") return <X className={className} aria-hidden />;
  if (state === "skipped") return <Minus className={className} aria-hidden />;
  return null;
}

export interface QuestionChipsProps {
  items: ChipItem[];
  onJump: (index: number) => void;
  // "grid" is the desktop side rail; "strip" is the scrolling row under the header on small screens.
  layout: "grid" | "strip";
}

// The numbered shortcuts to each question. Each is a real link to the
// question's anchor, so it works before the page has hydrated; once it has,
// the click is taken over to scroll smoothly (unless motion is reduced) and to
// move keyboard focus to the question.
export function QuestionChips({ items, onJump, layout }: QuestionChipsProps) {
  return (
    <ol
      className={cn(
        layout === "grid"
          ? "grid grid-cols-3 gap-1.5"
          : "flex gap-1.5 overflow-x-auto pb-1",
      )}
    >
      {items.map((item, index) => (
        <li key={item.id} className={layout === "strip" ? "shrink-0" : undefined}>
          <a
            href={`#${item.id}`}
            aria-label={item.label}
            data-state={item.state}
            onClick={(event: MouseEvent<HTMLAnchorElement>) => {
              event.preventDefault();
              onJump(index);
            }}
            className={cn(
              "ui-chipkey inline-flex items-center justify-center gap-1 rounded-md border px-2 font-mono text-xs transition-colors",
              layout === "grid"
                ? "min-h-9 w-full [@media(pointer:coarse)]:min-h-11"
                : "min-h-11 min-w-11",
              stateClass[item.state],
            )}
          >
            {item.number}
            <Mark state={item.state} />
          </a>
        </li>
      ))}
    </ol>
  );
}
