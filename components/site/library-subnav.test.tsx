import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

let mockPathname = "/syllabus";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/i18n/routing", () => ({
  Link: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  usePathname: () => mockPathname,
}));

import { LibrarySubnav, isTabActive } from "./library-subnav";

function render(pathname: string) {
  mockPathname = pathname;
  return renderToStaticMarkup(<LibrarySubnav />);
}

function currentHrefs(html: string): string[] {
  return [...html.matchAll(/<a href="([^"]+)"[^>]*aria-current="page"/g)].map((m) => m[1]!);
}

describe("LibrarySubnav", () => {
  it("links to all five sections, in order, inside a labelled <nav>", () => {
    const html = render("/syllabus");
    expect(html).toContain('<nav aria-label="librarySections"');
    const hrefs = [...html.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual(["/syllabus", "/materials", "/archive", "/practice", "/visualizations"]);
  });

  it.each([
    ["/syllabus", "/syllabus"],
    ["/syllabus/physics", "/syllabus"],
    ["/materials/informatics/binary-search", "/materials"],
    ["/archive", "/archive"],
    ["/archive/informatics/binary-search-on-answer", "/archive"],
    ["/practice", "/practice"],
    ["/practice/astronomy/topic-1", "/practice"],
    ["/visualizations", "/visualizations"],
    ["/visualizations/orbit-sandbox", "/visualizations"],
  ])("marks exactly one tab current on %s", (pathname, expected) => {
    expect(currentHrefs(render(pathname))).toEqual([expected]);
  });

  it("marks nothing current outside the Library sections", () => {
    expect(currentHrefs(render("/about"))).toEqual([]);
  });

  it("does not treat a lookalike prefix as a match", () => {
    expect(isTabActive("/archived", "/archive")).toBe(false);
  });
});
