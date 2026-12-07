// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PRINT_DOC_ATTRIBUTE } from "@/lib/pdf-export";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

import { PdfDownloadButton } from "./pdf-download-button";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  document.title = "Original";
  document.documentElement.className = "";
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

function render() {
  act(() =>
    root.render(
      <article>
        <PdfDownloadButton documentTitle="A title · Project Cherenkov" />
        <canvas width="10" height="10" aria-label="plot" />
      </article>,
    ),
  );
}

describe("PdfDownloadButton", () => {
  it("turns the print rules on for the page while it is mounted, and off again", () => {
    render();
    expect(document.documentElement.hasAttribute(PRINT_DOC_ATTRIBUTE)).toBe(true);
    act(() => root.unmount());
    expect(document.documentElement.hasAttribute(PRINT_DOC_ATTRIBUTE)).toBe(false);
    root = createRoot(container);
  });

  it("prepares the page, opens the print window, and restores the page afterwards", async () => {
    const print = vi.fn();
    vi.stubGlobal("print", print);
    render();
    const button = container.querySelector("button")!;
    expect(button.textContent).toContain("download");

    await act(async () => {
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 400));
    });

    expect(print).toHaveBeenCalledTimes(1);
    expect(document.title).toBe("A title · Project Cherenkov");
    expect(container.querySelector(".print-snapshot-text")?.textContent).toBe("plot");
    expect(button.textContent).toContain("preparing");

    await act(async () => {
      window.dispatchEvent(new Event("afterprint"));
    });
    expect(document.title).toBe("Original");
    expect(container.querySelector(".print-snapshot")).toBeNull();
    expect(button.textContent).toContain("download");
  });

  it("also prepares the page when the reader prints from the browser menu", async () => {
    render();
    await act(async () => {
      window.dispatchEvent(new Event("beforeprint"));
    });
    expect(document.title).toBe("A title · Project Cherenkov");
    expect(container.querySelector(".print-snapshot-text")).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new Event("afterprint"));
    });
    expect(document.title).toBe("Original");
  });

  it("is hidden in the PDF itself", () => {
    render();
    expect(container.querySelector(".print\\:hidden")).not.toBeNull();
  });
});
