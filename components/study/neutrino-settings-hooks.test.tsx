// @vitest-environment jsdom
// The Neutrino settings and the chat meter render both on /account (framed,
// console look) and inside the Neutrino panel (.nt-panel, which must never
// change). This renders each in both places and checks, against the real
// console.css, that the new hook classes match outside the panel and nothing
// inside it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import postcss from "postcss";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/components/study/own-key-settings", () => ({ OwnKeySettings: () => <span className="own-key" /> }));

import { DEFAULT_COMPANION_PREFS } from "@/lib/companion-settings";
vi.mock("@/components/study/use-companion-prefs", () => ({
  useCompanionPrefs: () => ({ prefs: { ...DEFAULT_COMPANION_PREFS, aiEnabled: true }, update: async () => "saved" }),
}));

import { ChatMeter } from "./chat-meter";
import { CompanionPreferences } from "./companion-preferences";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const FAMILIES = ["ui-legend", "ui-opts", "ui-opt", "ui-sw", "ui-sw-input"];
const css = readFileSync(join(__dirname, "../../app/console.css"), "utf8");
const selectors: string[] = [];
postcss.parse(css).walkRules((rule) => {
  for (const selector of rule.selectors) {
    if (FAMILIES.some((family) => new RegExp(`\\.${family}(?![\\w-])`).test(selector))) selectors.push(selector);
  }
});

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  document.documentElement.setAttribute("data-ui", "console");
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** Elements any of the console rules for the new hooks would style. */
function styled(scope: Element) {
  const hit = new Set<Element>();
  for (const selector of selectors) {
    for (const el of scope.querySelectorAll("*")) {
      try {
        if (el.matches(selector)) hit.add(el);
      } catch {
        // A selector jsdom cannot parse; the gating test in console-css covers its guard.
      }
    }
  }
  return hit;
}

describe("Neutrino settings hooks", () => {
  it("the new hooks are present and styled outside the panel", () => {
    act(() => root.render(<CompanionPreferences signedIn initial={DEFAULT_COMPANION_PREFS} />));
    for (const family of FAMILIES) expect(host.querySelector(`.${family}`), `${family} missing`).not.toBeNull();
    expect(styled(host).size, "matching works in jsdom").toBeGreaterThan(0);
  });

  it("styles nothing inside .nt-panel (compact variant)", () => {
    act(() =>
      root.render(
        <div className="nt-panel">
          <CompanionPreferences signedIn variant="compact" initial={DEFAULT_COMPANION_PREFS} />
          <ChatMeter label="Chats" value={3} max={15} valueText="3 of 15" style="smooth" />
        </div>,
      ),
    );
    expect(host.querySelector(".ui-opt")).not.toBeNull();
    expect([...styled(host)].map((el) => el.className)).toEqual([]);
  });

  it("the chat meter keeps its real role=meter and swaps the drawing only outside the panel", () => {
    act(() => root.render(<ChatMeter label="Chats" value={7} max={15} valueText="7 of 15" style="smooth" />));
    const meter = host.querySelector('[role="meter"]');
    expect(meter?.getAttribute("aria-valuenow")).toBe("7");
    expect(meter?.getAttribute("aria-valuetext")).toBe("7 of 15");
    // 7/15 of 20 cells rounds to 9 lit; the classic bar is marked as the part console drops.
    expect(meter?.querySelectorAll('.ui-meter i[data-on="true"]').length).toBe(9);
    expect(meter?.querySelectorAll(".ui-meter i").length).toBe(20);
    expect(meter?.querySelector(".ui-dup")).not.toBeNull();
    expect(meter?.querySelector(".ui-meter")?.getAttribute("aria-hidden")).toBe("true");
  });
});
