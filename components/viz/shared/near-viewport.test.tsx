// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

import { VIZ_PREPARE_EVENT } from "@/lib/pdf-export";
import { NearViewport } from "./near-viewport";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let trigger: ((entries: { isIntersecting: boolean }[]) => void) | undefined;
let disconnected = false;

beforeEach(() => {
  trigger = undefined;
  disconnected = false;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("NearViewport", () => {
  it("shows a placeholder until the element is near the viewport, then mounts the children for good", () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
          trigger = cb;
        }
        observe() {}
        disconnect() {
          disconnected = true;
        }
      },
    );
    act(() => root.render(<NearViewport><p>child</p></NearViewport>));
    expect(container.textContent).not.toContain("child");
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();

    act(() => trigger!([{ isIntersecting: false }]));
    expect(container.textContent).not.toContain("child");

    act(() => trigger!([{ isIntersecting: true }]));
    expect(container.textContent).toContain("child");
    expect(disconnected).toBe(true);

    act(() => trigger!([{ isIntersecting: false }]));
    expect(container.textContent).toContain("child"); // stays mounted
  });

  it("mounts at once where IntersectionObserver does not exist", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    act(() => root.render(<NearViewport><p>child</p></NearViewport>));
    expect(container.textContent).toContain("child");
  });
  it("mounts the children when the PDF export asks every placement to mount", () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor() {}
        observe() {}
        disconnect() {}
      },
    );
    act(() => root.render(<NearViewport><p>child</p></NearViewport>));
    expect(container.textContent).not.toContain("child");

    act(() => {
      window.dispatchEvent(new Event(VIZ_PREPARE_EVENT));
    });
    expect(container.textContent).toContain("child");
  });
});
