// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let mockPath = "/en/materials";
vi.mock("next/navigation", () => ({ usePathname: () => mockPath }));

import { usePageLoading, type PageLoadState } from "./use-page-loading";

let latest: PageLoadState;
function Probe({ enabled = true }: { enabled?: boolean }) {
  latest = usePageLoading(enabled);
  return null;
}

let root: Root;
let container: HTMLDivElement;
const render = (enabled = true) => act(() => root.render(<Probe enabled={enabled} />));
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

function clickLink(href: string) {
  const anchor = document.createElement("a");
  anchor.setAttribute("href", href);
  // Like next/link, which handles the navigation itself after preventDefault.
  anchor.addEventListener("click", (event) => event.preventDefault());
  document.body.appendChild(anchor);
  act(() => {
    anchor.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
  });
  anchor.remove();
}

beforeEach(() => {
  vi.useFakeTimers();
  mockPath = "/en/materials";
  window.history.replaceState({}, "", "/en/materials");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("usePageLoading", () => {
  it("shows the ring after a short delay, fills it, completes it when the path changes, then clears", () => {
    render();
    expect(latest.phase).toBe("idle");

    clickLink("/en/archive");
    advance(100);
    expect(latest.phase).toBe("idle");
    advance(100);
    expect(latest.phase).toBe("loading");
    const first = latest.progress;
    advance(600);
    expect(latest.progress).toBeGreaterThan(first);
    expect(latest.progress).toBeLessThanOrEqual(0.9);

    mockPath = "/en/archive";
    render();
    expect(latest).toEqual({ phase: "done", progress: 1 });
    advance(400);
    expect(latest.phase).toBe("idle");
  });

  it("never shows for a navigation that finishes inside the delay", () => {
    render();
    clickLink("/en/archive");
    advance(50);
    mockPath = "/en/archive";
    render();
    advance(1000);
    expect(latest.phase).toBe("idle");
  });

  it("ignores links to the same page and to a hash", () => {
    render();
    clickLink("/en/materials");
    clickLink("#top");
    advance(500);
    expect(latest.phase).toBe("idle");
  });

  it("gives up on a navigation that never changes the path", () => {
    render();
    clickLink("/en/archive");
    advance(1000);
    expect(latest.phase).toBe("loading");
    advance(8000);
    expect(latest.phase).toBe("idle");
  });

  it("does nothing while disabled", () => {
    render(false);
    clickLink("/en/archive");
    advance(1000);
    expect(latest.phase).toBe("idle");
  });
});
