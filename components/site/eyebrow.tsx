import { eyebrowCommand } from "@/lib/eyebrow";
import { cn } from "@/lib/utils";

// The small file name above a page title (docs/design/eyebrows.md). It is
// aria-hidden: a label, never information. In the console style it is drawn as
// a terminal line, `$ cat about.md▮`; the prompt and the cursor are extra
// decoration that classic never shows (`hidden` plus a console-only reveal
// class), and the file name stays the same text node it always was.
export function Eyebrow({ text, className }: { text: string; className?: string }) {
  return (
    <p className={cn("label-eyebrow", className)} aria-hidden="true">
      <span className="ui-prompt hidden ui-show-inline">
        <span className="ui-dollar">$</span> {eyebrowCommand(text)}{" "}
      </span>
      {text}
      <span className="ui-cursor hidden ui-show-inline-block" />
    </p>
  );
}
