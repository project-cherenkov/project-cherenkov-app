// @vitest-environment jsdom
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  INTERFACE_STYLE_EVENT,
  INTERFACE_STYLE_INIT_SCRIPT,
  INTERFACE_STYLE_STORAGE_KEY,
  localStorageInterfaceStyleStore,
  parseInterfaceStyle,
  resolveInterfaceStyle,
} from "./interface-style";

afterEach(() => window.localStorage.clear());

describe("parseInterfaceStyle", () => {
  it("accepts the two styles and nothing else", () => {
    expect(parseInterfaceStyle("console")).toBe("console");
    expect(parseInterfaceStyle("classic")).toBe("classic");
    for (const bad of ["Console", "", "smooth", null, undefined, 1, {}]) expect(parseInterfaceStyle(bad)).toBeNull();
  });
});

describe("resolveInterfaceStyle", () => {
  it("defaults to console", () => {
    expect(resolveInterfaceStyle({ stored: null })).toBe("console");
    expect(resolveInterfaceStyle({ stored: "garbage" })).toBe("console");
  });
  it("defaults to classic for forced colours or more contrast when nothing is chosen", () => {
    expect(resolveInterfaceStyle({ stored: null, forcedColors: true })).toBe("classic");
    expect(resolveInterfaceStyle({ stored: null, contrastMore: true })).toBe("classic");
  });
  it("lets an explicit choice win over those preferences", () => {
    expect(resolveInterfaceStyle({ stored: "console", forcedColors: true, contrastMore: true })).toBe("console");
    expect(resolveInterfaceStyle({ stored: "classic" })).toBe("classic");
  });
});

describe("the blocking script", () => {
  function run(stored: string | null, forced: boolean, contrast: boolean, storageThrows = false) {
    const attrs: Record<string, string> = {};
    runInNewContext(INTERFACE_STYLE_INIT_SCRIPT, {
      document: { documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } },
      window: {
        localStorage: {
          getItem: () => {
            if (storageThrows) throw new Error("blocked");
            return stored;
          },
        },
        matchMedia: (q: string) => ({ matches: q.includes("forced-colors") ? forced : contrast }),
      },
    });
    return attrs["data-ui"];
  }

  it("gives the same answer as resolveInterfaceStyle for every input", () => {
    for (const stored of [null, "console", "classic", "nope"])
      for (const forced of [false, true])
        for (const contrast of [false, true])
          expect(run(stored, forced, contrast)).toBe(resolveInterfaceStyle({ stored, forcedColors: forced, contrastMore: contrast }));
  });
  it("still sets a style when storage is blocked", () => {
    expect(run(null, false, false, true)).toBe("console");
    expect(run(null, true, false, true)).toBe("classic");
  });
  it("uses the versioned key", () => {
    expect(INTERFACE_STYLE_INIT_SCRIPT).toContain(INTERFACE_STYLE_STORAGE_KEY);
    expect(INTERFACE_STYLE_STORAGE_KEY).toMatch(/-v\d+$/);
  });
});

describe("localStorageInterfaceStyleStore", () => {
  it("writes, reads, clears and notifies", () => {
    const listener = vi.fn();
    const stop = localStorageInterfaceStyleStore.subscribe(listener);
    expect(localStorageInterfaceStyleStore.read()).toBeNull();
    localStorageInterfaceStyleStore.write("classic");
    expect(localStorageInterfaceStyleStore.read()).toBe("classic");
    localStorageInterfaceStyleStore.write(null);
    expect(localStorageInterfaceStyleStore.read()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    window.dispatchEvent(new Event(INTERFACE_STYLE_EVENT));
    expect(listener).toHaveBeenCalledTimes(2);
  });
  it("hears a change made in another tab", () => {
    const listener = vi.fn();
    const stop = localStorageInterfaceStyleStore.subscribe(listener);
    window.dispatchEvent(new StorageEvent("storage", { key: INTERFACE_STYLE_STORAGE_KEY }));
    window.dispatchEvent(new StorageEvent("storage", { key: "something-else" }));
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });
  it("ignores a stored value that is not a style", () => {
    window.localStorage.setItem(INTERFACE_STYLE_STORAGE_KEY, "smooth");
    expect(localStorageInterfaceStyleStore.read()).toBeNull();
  });
});
