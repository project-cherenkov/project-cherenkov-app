import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { NewVisualizationForm } from "./new-visualization-form";

function isSubmitDisabled(html: string): boolean {
  const match = html.match(/<button([^>]*type="submit"[^>]*)>/);
  if (!match) throw new Error("submit button not found");
  return /\bdisabled=""/.test(match[1] ?? "");
}

describe("NewVisualizationForm", () => {
  it("asks for a title, slug, optional subject and engine — and no required subject or editorial", () => {
    const html = renderToStaticMarkup(<NewVisualizationForm />);
    expect(html).toContain("Title");
    expect(html).toContain("Slug");
    expect(html).toContain("Subject (optional)");
    expect(html).toContain("Composed scene");
    expect(html).toContain("Programmable scene");
    expect(html).not.toContain("Choose a subject");
  });

  it("starts disabled, and its button opens the builder rather than creating anything", () => {
    const html = renderToStaticMarkup(<NewVisualizationForm />);
    expect(isSubmitDisabled(html)).toBe(true);
    expect(html).toContain("Open the scene builder");
    expect(html).not.toContain("Create and open");
  });

  it("makes no network request of its own", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    renderToStaticMarkup(<NewVisualizationForm />);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
