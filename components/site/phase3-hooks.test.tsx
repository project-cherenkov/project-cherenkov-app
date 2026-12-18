import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ToggleChip } from "@/components/ui/toggle-chip";
import { controlClasses } from "@/components/ui/input";
import { ContactLink } from "./contact-link";
import { Eyebrow } from "./eyebrow";

describe("Eyebrow", () => {
  const html = renderToStaticMarkup(<Eyebrow text="docs.zip" />);
  it("stays an aria-hidden label-eyebrow with the file name as its own text", () => {
    expect(html).toMatch(/^<p class="label-eyebrow" aria-hidden="true">/);
    expect(html).toContain("</span>docs.zip<span");
  });
  it("adds a prompt, the command and a cursor that classic never shows", () => {
    expect(html).toContain('class="ui-prompt hidden ui-show-inline"');
    expect(html).toContain("unzip -l");
    expect(html).toContain('class="ui-cursor hidden ui-show-inline-block"');
  });
});

describe("ContactLink", () => {
  it("draws a decorative logo for a known service and names the link by its label", () => {
    const html = renderToStaticMarkup(<ContactLink label="GitHub" href="https://github.com/x" value="GitHub" />);
    expect(html).toContain('aria-label="GitHub"');
    expect(html).toContain('<svg');
    expect(html).toContain('aria-hidden="true"');
  });
  it("names an email logo with the address", () => {
    const html = renderToStaticMarkup(<ContactLink label="Email" href="mailto:a@example.org" value="a@example.org" />);
    expect(html).toContain('aria-label="Email: a@example.org"');
  });
  it("keeps the text when there is no logo", () => {
    const html = renderToStaticMarkup(<ContactLink label="Portfolio" href="https://example.org" value="Portfolio" />);
    expect(html).not.toContain("<svg");
    expect(html).toContain(">Portfolio</a>");
  });
});

describe("shared hooks", () => {
  it("ToggleChip keeps aria-pressed and gains a hidden decorative lamp", () => {
    const html = renderToStaticMarkup(<ToggleChip selected>Only</ToggleChip>);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('class="ui-lamp-box hidden ui-show-inline-block"');
  });
  it("controlClasses carries the field hook and keeps the classic recipe", () => {
    expect(controlClasses.split(/\s+/)).toEqual(expect.arrayContaining(["ui-field", "min-h-11", "rounded-md"]));
  });
});
