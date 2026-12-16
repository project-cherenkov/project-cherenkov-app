import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

import { Button, buttonVariants } from "./button";
import { Chip, chipClasses } from "./chip";
import { cardClasses, interactiveCardClasses, unitClasses } from "./card";

// Classic must keep every class it had. The console style is added beside them
// as `ui-*` hooks that only app/console.css (gated on data-ui=console) styles.
const has = (classes: string, tokens: string) => tokens.split(" ").every((t) => classes.split(/\s+/).includes(t));

describe("classic recipes are preserved", () => {
  it("card", () => {
    expect(has(cardClasses, "rounded-lg border border-border bg-card")).toBe(true);
    expect(has(interactiveCardClasses, "transition-colors hover:border-brand focus-within:border-brand")).toBe(true);
  });
  it("chip", () => {
    expect(has(chipClasses("tag"), "rounded-full bg-chip px-2.5 py-0.5 text-xs text-chip-foreground")).toBe(true);
    expect(has(chipClasses("subject"), "rounded bg-muted px-2 py-0.5 text-xs text-brand")).toBe(true);
    expect(has(chipClasses("outline"), "rounded border border-border-strong px-2 py-0.5 text-xs text-foreground")).toBe(true);
  });
  it("button variants and sizes", () => {
    const base = "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 aria-pressed:bg-muted aria-pressed:ring-1 aria-pressed:ring-border-strong";
    expect(has(buttonVariants(), base)).toBe(true);
    expect(has(buttonVariants(), "bg-cherenkov-blue text-cherenkov-ink hover:brightness-95 active:brightness-90 h-10 px-4 py-2")).toBe(true);
    expect(has(buttonVariants({ variant: "outline" }), "border border-border-strong bg-transparent hover:bg-muted text-foreground")).toBe(true);
    expect(has(buttonVariants({ variant: "ghost" }), "bg-transparent hover:bg-muted text-foreground")).toBe(true);
    expect(has(buttonVariants({ variant: "link" }), "bg-transparent underline-offset-4 hover:underline p-0 h-auto text-foreground")).toBe(true);
    expect(has(buttonVariants({ variant: "destructive" }), "border border-danger bg-transparent text-danger hover:bg-danger hover:text-background")).toBe(true);
    expect(has(buttonVariants({ size: "sm" }), "h-9 rounded-md px-3 text-xs")).toBe(true);
    expect(has(buttonVariants({ size: "icon" }), "h-11 w-11")).toBe(true);
  });
});

describe("console hooks", () => {
  it("each variant carries its own hook", () => {
    expect(buttonVariants()).toContain("ui-key");
    expect(buttonVariants()).toContain("ui-key-primary");
    expect(buttonVariants({ variant: "ghost" })).toContain("ui-key-ghost");
    expect(buttonVariants({ variant: "destructive" })).toContain("ui-key-destructive");
    expect(buttonVariants({ variant: "link" })).toContain("ui-key-link");
    expect(buttonVariants({ size: "sm" })).toContain("ui-key-sm");
    expect(cardClasses).toContain("ui-card");
    expect(unitClasses).toBe("ui-unit");
    expect(chipClasses("subject")).toContain("ui-chip-subject");
  });
  it("renders a real button with the hook and no extra element", () => {
    const html = renderToStaticMarkup(<Button variant="outline">Go</Button>);
    expect(html).toMatch(/^<button[^>]*class="[^"]*ui-key[^"]*"[^>]*>Go<\/button>$/);
  });
  it("a chip is still one span", () => {
    expect(renderToStaticMarkup(<Chip>x</Chip>)).toMatch(/^<span class="[^"]*ui-chip[^"]*">x<\/span>$/);
  });
});
