/* eslint-disable @typescript-eslint/no-explicit-any */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/en";

// "#content" is Velite's build-time output; the card only needs the pure helpers of lib/viz-bank.
vi.mock("#content", () => ({
  editorials: [],
  materials: [],
  editorialTranslations: [],
  materialTranslations: [],
  visualizations: [],
}));
vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string, params?: Record<string, unknown>) => {
    const value = `${namespace}.${key}`
      .split(".")
      .reduce<any>((node, part) => (node ? node[part] : undefined), messages);
    if (typeof value !== "string") throw new Error(`missing message ${namespace}.${key}`);
    // Just enough ICU for these messages: {count, plural, one {...} other {...}} and {name}.
    const plural = /^\{(\w+), plural, one \{(.*)\} other \{(.*)\}\}$/.exec(value);
    if (plural) {
      const [, name, one, other] = plural;
      const n = Number(params?.[name!]);
      return (n === 1 ? one! : other!).replace("#", String(n));
    }
    return value.replace(/\{(\w+)\}/g, (_, name) => String(params?.[name] ?? ""));
  },
}));
vi.mock("@/i18n/routing", () => ({
  Link: ({ href, children, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import type { VizBankEntry, VizUsage } from "@/lib/viz-bank";
import { VizBankCard } from "./viz-bank-card";

const usage = (n: number, kind: VizUsage["kind"] = "editorial"): VizUsage => ({
  kind,
  subject: "physics",
  slug: `page-${n}`,
  title: `Page ${n}`,
  titleLang: "en",
  href: `/archive/physics/page-${n}`,
});

function entry(uses: VizUsage[], over: Partial<VizBankEntry> = {}): VizBankEntry {
  return {
    engine: "trajectory-sandbox",
    subjects: uses.length ? ["physics"] : [],
    usedIn: uses,
    presets: [],
    ...over,
  };
}

const html = (uses: VizUsage[], over: Partial<VizBankEntry> = {}) =>
  renderToStaticMarkup(<VizBankCard entry={entry(uses, over)} locale="en" />);

describe("VizBankCard", () => {
  it("links to the engine's page and names the engine, says what it lets you explore, and shows the subject", () => {
    const out = html([usage(1)]);
    expect(out).toContain('href="/visualizations/trajectory-sandbox"');
    expect(out).toContain("Trajectory sandbox");
    expect(out).toContain("Launch a projectile with your own speed and angle");
    expect(out).toContain("Physics");
  });

  it("shows at most two subject chips, and none for an engine no page uses", () => {
    const many = html([usage(1)], { subjects: ["astronomy", "informatics", "physics"] });
    expect(many).toContain("Astronomy");
    expect(many).toContain("Informatics");
    expect(many).not.toContain("Physics");
    const unused = html([]);
    expect(unused).not.toContain("Physics");
    expect(unused).not.toContain("label-code");
  });

  it("says plainly that an unused engine is not used in any page yet, with no rows", () => {
    const out = html([]);
    expect(out).toContain("Not used in any page yet");
    expect(out).not.toContain("ui-uses-row");
    expect(out).not.toContain("Used in 0");
  });

  it("puts the real engine id in the header strip and draws the engine glyph, as decoration", () => {
    const out = html([usage(1)]);
    expect(out).toMatch(/ui-strip-top[\s\S]*aria-hidden="true"[^>]*>[\s\S]*trajectory-sandbox/);
    expect(out).toContain("ui-glyph");
  });

  it("has no footer strip", () => {
    expect(html([usage(1)])).not.toContain("ui-strip-bottom");
  });

  it("lists one or two uses with the count and no 'more' line", () => {
    const one = html([usage(1)]);
    expect(one).toContain("Used in 1 page");
    expect(one.match(/ui-uses-row/g)).toHaveLength(1);
    expect(one).not.toContain("more");
    const two = html([usage(1), usage(2, "material")]);
    expect(two).toContain("Used in 2 pages");
    expect(two.match(/ui-uses-row/g)).toHaveLength(2);
  });

  it("lists exactly three uses without a 'more' line", () => {
    const out = html([usage(1), usage(2), usage(3)]);
    expect(out.match(/ui-uses-row/g)).toHaveLength(3);
    expect(out).not.toContain("+");
  });

  it("shows three rows and says how many are left out when there are more", () => {
    const out = html([usage(1), usage(2), usage(3), usage(4), usage(5), usage(6)]);
    expect(out).toContain("Used in 6 pages");
    expect(out).toContain("Page 3");
    expect(out).not.toContain("Page 4");
    // Three uses plus the "+3 more" line.
    expect(out.match(/ui-uses-row/g)).toHaveLength(4);
    expect(out).toContain("+3 more");
  });

  it("keeps the full kind word in the page and marks the short tag as decoration", () => {
    const out = html([usage(1, "editorial"), usage(2, "material")]);
    expect(out).toContain("Editorial: ");
    expect(out).toContain("Material: ");
    expect(out).toMatch(/aria-hidden="true" class="ui-uses-tag hidden ui-show-inline">ED</);
    expect(out).toMatch(/aria-hidden="true" class="ui-uses-tag hidden ui-show-inline">MAT</);
  });
});
