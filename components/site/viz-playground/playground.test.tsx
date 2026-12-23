// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/en";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string, params?: Record<string, unknown>) => {
    const value = `${namespace}.${key}`.split(".").reduce<any>((node, part) => (node ? node[part] : undefined), messages);
    if (typeof value !== "string") throw new Error(`missing message ${namespace}.${key}`);
    return value.replace(/\{(\w+)\}/g, (_, name) => String(params?.[name] ?? ""));
  },
}));

const { useSession } = vi.hoisted(() => ({ useSession: vi.fn((): { data: object | null } => ({ data: null })) }));
vi.mock("@/lib/auth-client", () => ({ useSession }));
vi.mock("@/i18n/routing", () => ({ Link: ({ href, children }: any) => <a href={href}>{children}</a> }));

// The real engines draw to a canvas. A stand-in that shows the configuration it
// was given, and how many times it was mounted, is all these tests need.
let mounts = 0;
vi.mock("@/components/viz/viz-engine", async () => {
  const React = await import("react");
  return {
    VizEngine: ({ editorial, description }: any) => {
      React.useEffect(() => {
        mounts += 1;
      }, []);
      return (
        <div data-testid="engine" data-engine={editorial.vizConfig.discriminant} data-config={JSON.stringify(editorial.vizConfig.value)}>
          {description}
        </div>
      );
    },
  };
});

import { Playground, type PlaygroundPreset } from "./playground";

const page: PlaygroundPreset = {
  id: "editorial--physics--projectile-range-symmetry",
  name: "Projectile range symmetry",
  kind: "editorial",
  config: {
    discriminant: "trajectory-sandbox",
    value: { physicsType: "projectile", gravity: 9.8, initial: { speed: 20, angleDeg: 30 }, speedRange: [5, 40], angleRange: [5, 85] },
  } as any,
  description: "Two angles, one landing place.",
  descriptionLang: "en",
};

let root: Root | undefined;
let host: HTMLElement | undefined;

function mount(ui: React.ReactElement) {
  mounts = 0;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(ui));
  return host;
}

afterEach(() => {
  useSession.mockReturnValue({ data: null });
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
  act(() => root?.unmount());
  host?.remove();
});

const engineConfig = () => JSON.parse(host!.querySelector<HTMLElement>('[data-testid="engine"]')!.dataset.config!);
const byLabel = (text: string) => {
  const label = [...host!.querySelectorAll("label")].find((l) => l.textContent?.startsWith(text));
  if (!label) throw new Error(`no label starting with "${text}"`);
  return document.getElementById(label.getAttribute("for")!) as HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement;
};

function type(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function choose(select: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!;
  act(() => {
    setter.call(select, value);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

const button = (text: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(text))!;

describe("Playground", () => {
  it("offers Default, each page's setup and Custom, starting from the default", () => {
    mount(<Playground engine="trajectory-sandbox" presets={[page]} locale="en" />);
    const select = byLabel("Setup");
    expect([...select.options].map((o) => o.text)).toEqual(["Default", "Projectile range symmetry (Editorial)", "Custom"]);
    expect(select.value).toBe("default");
    expect(engineConfig().gravity).toBe(9.8);
  });

  it("uses a page's setup, with that page's caption, and leaves the page's data alone", () => {
    mount(<Playground engine="trajectory-sandbox" presets={[page]} locale="en" />);
    const before = JSON.stringify(page);
    choose(byLabel("Setup"), `preset:${page.id}`);
    expect(engineConfig().initial).toEqual({ speed: 20, angleDeg: 30 });
    expect(host!.textContent).toContain("Two angles, one landing place.");
    type(byLabel("Gravity"), "1.62");
    expect(JSON.stringify(page)).toBe(before);
  });

  it("applies a valid change, remounts the engine and switches to Custom", () => {
    mount(<Playground engine="trajectory-sandbox" presets={[]} locale="en" />);
    const mountsBefore = mounts;
    type(byLabel("Gravity"), "1.62");
    expect(engineConfig().gravity).toBe(1.62);
    expect(mounts).toBeGreaterThan(mountsBefore);
    expect(byLabel("Setup").value).toBe("custom");
  });

  it("keeps the last valid setup running when a change is refused, and says why", () => {
    mount(<Playground engine="trajectory-sandbox" presets={[]} locale="en" />);
    type(byLabel("Gravity"), "400");
    expect(engineConfig().gravity).toBe(9.8);
    expect(host!.querySelector('[role="alert"]')!.textContent).toContain("Use a value from 0.5 to 30.");
    // The field keeps what was typed, marked invalid, and is described by the message.
    const field = byLabel("Gravity");
    expect(field.value).toBe("400");
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(field.getAttribute("aria-describedby")).toBeTruthy();
    // A valid value afterwards clears the refusal.
    type(field, "3.71");
    expect(engineConfig().gravity).toBe(3.71);
    expect(host!.querySelector('[role="alert"]')).toBeNull();
  });

  it("treats an empty field as a refused change, not as zero", () => {
    mount(<Playground engine="trajectory-sandbox" presets={[]} locale="en" />);
    type(byLabel("Gravity"), "");
    expect(engineConfig().gravity).toBe(9.8);
    expect(host!.querySelector('[role="alert"]')!.textContent).toContain("Enter a number.");
  });

  it("sets gravity from a quick value", () => {
    mount(<Playground engine="trajectory-sandbox" presets={[]} locale="en" />);
    act(() => button("Mars").click());
    expect(engineConfig().gravity).toBe(3.71);
    expect((byLabel("Gravity") as HTMLInputElement).value).toBe("3.71");
  });

  it("resets to the defaults and says so once, politely", () => {
    mount(<Playground engine="trajectory-sandbox" presets={[]} locale="en" />);
    type(byLabel("Gravity"), "1.62");
    act(() => button("Reset to defaults").click());
    expect(engineConfig().gravity).toBe(9.8);
    expect(byLabel("Setup").value).toBe("default");
    expect(byLabel("Gravity").value).toBe("9.8");
    const status = host!.querySelector('[role="status"]')!;
    expect(status.getAttribute("aria-live")).toBe("polite");
    expect(status.textContent).toBe("Settings reset to the defaults.");
  });

  it("keeps the student's custom values when they look at a page's setup and come back", () => {
    mount(<Playground engine="trajectory-sandbox" presets={[page]} locale="en" />);
    type(byLabel("Gravity"), "1.62");
    choose(byLabel("Setup"), `preset:${page.id}`);
    expect(engineConfig().gravity).toBe(9.8);
    choose(byLabel("Setup"), "custom");
    expect(engineConfig().gravity).toBe(1.62);
  });

  it("announces nothing while a number is being typed", () => {
    mount(<Playground engine="trajectory-sandbox" presets={[]} locale="en" />);
    type(byLabel("Gravity"), "2");
    type(byLabel("Gravity"), "2.5");
    expect(host!.querySelector('[role="status"]')!.textContent).toBe("");
  });

  describe("pasted JSON", () => {
    it("refuses text that is not JSON, and keeps the setup", () => {
      mount(<Playground engine="blackbody-spectrum-comparison" presets={[]} locale="en" />);
      type(byLabel("Configuration as JSON"), "{ nope");
      act(() => button("Apply").click());
      expect(host!.textContent).toContain("That text is not valid JSON.");
      expect(engineConfig().temperatureK).toBe(6000);
    });

    it("refuses JSON the engine cannot use", () => {
      mount(<Playground engine="blackbody-spectrum-comparison" presets={[]} locale="en" />);
      type(byLabel("Configuration as JSON"), JSON.stringify({ temperatureK: -5 }));
      act(() => button("Apply").click());
      expect(engineConfig().temperatureK).toBe(6000);
      expect(host!.textContent).toContain("Use a value from 500 to 50000.");
    });

    it("applies a valid setup and shows it in the controls", () => {
      mount(<Playground engine="blackbody-spectrum-comparison" presets={[]} locale="en" />);
      type(byLabel("Configuration as JSON"), JSON.stringify({ temperatureK: 4000, temperatureRangeK: [3000, 6000], temperatureStepK: 100 }));
      act(() => button("Apply").click());
      expect(engineConfig()).toEqual({ temperatureK: 4000, temperatureRangeK: [3000, 6000], temperatureStepK: 100 });
      expect(byLabel("Starting temperature").value).toBe("4000");
      expect(byLabel("Setup").value).toBe("custom");
    });

    it("shows text as text: markup in a pasted string is never rendered", () => {
      mount(<Playground engine="trajectory-sandbox" presets={[]} locale="en" />);
      const hostile = { ...(page.config.value as object), challenge: { prompt: "<img src=x onerror=alert(1)>", target: { rangeM: 35, toleranceM: 5 } } };
      type(byLabel("Configuration as JSON"), JSON.stringify(hostile));
      act(() => button("Apply").click());
      expect(host!.querySelector("img")).toBeNull();
    });
  });

  it("copies the current setup as JSON", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    mount(<Playground engine="blackbody-spectrum-comparison" presets={[]} locale="en" />);
    await act(async () => button("Copy").click());
    expect(JSON.parse(writeText.mock.calls[0]![0])).toMatchObject({ temperatureK: 6000 });
    expect(host!.querySelector('[role="status"]')!.textContent).toBe("Copied to the clipboard.");
  });

  it("offers only the pages' setups for an engine that has no editor yet", () => {
    const stepper: PlaygroundPreset = { ...page, id: "material--informatics--binary-search", name: "Stepper", config: { discriminant: "graph-array-stepper", value: {} } as any };
    mount(<Playground engine="graph-array-stepper" presets={[stepper]} locale="en" />);
    expect([...byLabel("Setup").options].map((o) => o.text)).toEqual(["Stepper (Editorial)"]);
    expect(host!.textContent).toContain("Editing the values of this engine is not available yet.");
    expect(host!.querySelector('input[type="number"]')).toBeNull();
    expect(button("Reset to defaults")).toBeUndefined();
  });

  it("says so, rather than showing an empty engine, when there is nothing to show", () => {
    mount(<Playground engine="graph-array-stepper" presets={[]} locale="en" />);
    expect(host!.querySelector('[data-testid="engine"]')).toBeNull();
    expect(host!.textContent).toContain("No published page sets this engine up yet.");
  });
});

describe("Playground: saved setups and share links", () => {
  const signedInFetch = (routes: Record<string, (init?: RequestInit) => unknown>) =>
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = url.split("?")[0]!;
      const handler = routes[`${init?.method ?? "GET"} ${path}`];
      if (!handler) throw new Error(`unexpected ${init?.method ?? "GET"} ${url}`);
      const body = handler(init) as { status?: number; json: unknown };
      return { ok: (body.status ?? 200) < 400, status: body.status ?? 200, json: async () => body.json };
    });
  const usage = { count: 0, maxCount: 20, bytes: 0, maxBytes: 65536 };
  const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

  it("tells a signed-out student that saving exists, and offers no save button", () => {
    mount(<Playground engine="trajectory-sandbox" presets={[]} locale="en" />);
    expect(host!.textContent).toContain("Sign in to save setups and share them by link.");
    expect(button("Save as new")).toBeUndefined();
  });

  it("saves the current values under a name, and selects the saved setup", async () => {
    useSession.mockReturnValue({ data: { user: {} } });
    const created = { id: "0b7e1c36-3f4d-4a39-9d1b-0e5f6a7b8c9d", engine: "trajectory-sandbox", name: "Moon", config: {}, sizeBytes: 120, shareToken: null, updatedAt: "" };
    let list: unknown[] = [];
    const fetchMock = signedInFetch({
      "GET /api/viz-setups": () => ({ json: { setups: list, usage } }),
      "POST /api/viz-setups": () => {
        list = [{ ...created, config: JSON.parse(fetchMock.mock.calls.at(-1)![1]!.body as string).config }];
        return { status: 201, json: { setup: list[0], usage } };
      },
    });
    vi.stubGlobal("fetch", fetchMock);
    mount(<Playground engine="trajectory-sandbox" presets={[]} locale="en" />);
    await flush();
    type(byLabel("Gravity"), "1.62");
    type(byLabel("Name for this setup"), "Moon");
    await act(async () => button("Save as new").click());
    await flush();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST")!;
    expect(JSON.parse(post[1]!.body as string)).toMatchObject({ engine: "trajectory-sandbox", name: "Moon", config: { gravity: 1.62 } });
    expect(byLabel("Setup").value).toBe(`saved:${created.id}`);
    expect(host!.querySelector('[role="status"]')!.textContent).toBe("Saved “Moon”.");
  });

  it("explains a refused save, such as the limit, and keeps the setup", async () => {
    useSession.mockReturnValue({ data: { user: {} } });
    const fetchMock = signedInFetch({
      "GET /api/viz-setups": () => ({ json: { setups: [], usage: { ...usage, count: 20 } } }),
      "POST /api/viz-setups": () => ({ status: 409, json: { error: "setup_limit" } }),
    });
    vi.stubGlobal("fetch", fetchMock);
    mount(<Playground engine="trajectory-sandbox" presets={[]} locale="en" />);
    await flush();
    type(byLabel("Name for this setup"), "One more");
    await act(async () => button("Save as new").click());
    await flush();
    expect(host!.querySelector('[role="alert"]')!.textContent).toContain("limit of 20 saved setups");
    expect(engineConfig().gravity).toBe(9.8);
  });

  it("allows a share link only for a saved setup with no unsaved edits", async () => {
    useSession.mockReturnValue({ data: { user: {} } });
    const config = { ...JSON.parse(JSON.stringify(page.config.value)), gravity: 3.71 };
    const saved = { id: "0b7e1c36-3f4d-4a39-9d1b-0e5f6a7b8c9d", engine: "trajectory-sandbox", name: "Mars", config, sizeBytes: 150, shareToken: null, updatedAt: "" };
    let shareToken: string | null = null;
    const fetchMock = signedInFetch({
      "GET /api/viz-setups": () => ({ json: { setups: [{ ...saved, shareToken }], usage } }),
      [`PATCH /api/viz-setups/${saved.id}`]: () => { shareToken = "A".repeat(22); return { json: { setup: { ...saved, shareToken }, usage } }; },
    });
    vi.stubGlobal("fetch", fetchMock);
    mount(<Playground engine="trajectory-sandbox" presets={[]} locale="en" />);
    await flush();
    expect(host!.textContent).toContain("Only a saved setup can be shared by link.");
    choose(byLabel("Setup"), `saved:${saved.id}`);
    expect(engineConfig().gravity).toBe(3.71);
    type(byLabel("Gravity"), "2");
    expect(button("Create share link").disabled).toBe(true);
    expect(host!.textContent).toContain("Save your changes before sharing");
    choose(byLabel("Setup"), `saved:${saved.id}`);
    expect(button("Create share link").disabled).toBe(false);
    await act(async () => button("Create share link").click());
    await flush();
    expect((byLabel("Share link") as HTMLInputElement).value).toContain(`?setup=${"A".repeat(22)}`);
  });

  it("opens a shared setup from the link, after checking it like pasted JSON", async () => {
    window.history.replaceState(null, "", `/?setup=${"B".repeat(22)}`);
    const shared = { engine: "blackbody-spectrum-comparison", name: "Cool star", config: { temperatureK: 3500 } };
    vi.stubGlobal("fetch", signedInFetch({ [`GET /api/viz-setups/shared/${"B".repeat(22)}`]: () => ({ json: shared }) }));
    mount(<Playground engine="blackbody-spectrum-comparison" presets={[]} locale="en" />);
    await flush();
    expect(engineConfig().temperatureK).toBe(3500);
    expect(host!.textContent).toContain("Opened a shared setup: “Cool star”.");
    expect(byLabel("Setup").value).toBe("custom");
  });

  it("does not use a shared setup that fails the checks, or is for another engine, or is gone", async () => {
    for (const reply of [
      { status: 200, json: { engine: "blackbody-spectrum-comparison", name: "Bad", config: { temperatureK: -5 } } },
      { status: 200, json: { engine: "orbital-sandbox", name: "Other", config: {} } },
      { status: 404, json: { error: "not_found" } },
    ]) {
      window.history.replaceState(null, "", `/?setup=${"C".repeat(22)}`);
      vi.stubGlobal("fetch", signedInFetch({ [`GET /api/viz-setups/shared/${"C".repeat(22)}`]: () => reply }));
      mount(<Playground engine="blackbody-spectrum-comparison" presets={[]} locale="en" />);
      await flush();
      expect(engineConfig().temperatureK).toBe(6000);
      expect(host!.textContent).toContain("This shared setup is not available any more.");
      act(() => root?.unmount());
      host?.remove();
    }
  });

  it("ignores a malformed token without calling the server", async () => {
    window.history.replaceState(null, "", "/?setup=../../etc/passwd");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    mount(<Playground engine="blackbody-spectrum-comparison" presets={[]} locale="en" />);
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Playground: a saved setup the engine can no longer use, and renaming", () => {
  const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  const usage = { count: 1, maxCount: 20, bytes: 20, maxBytes: 65536 };
  const setup = (config: object, name = "Old") => ({ id: "s1", engine: "blackbody-spectrum-comparison", name, config, sizeBytes: 20, shareToken: null, updatedAt: "2026-12-22" });

  async function open(config: object) {
    useSession.mockReturnValue({ data: { user: {} } });
    const calls: { method: string; body?: any }[] = [];
    let current = [setup(config)];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ method, body: init?.body ? JSON.parse(init.body as string) : undefined });
      if (method === "DELETE") current = [];
      if (method === "PATCH") current = [setup(config, "New name")];
      return { ok: true, status: 200, json: async () => ({ setups: current, usage, setup: current[0] }) };
    }));
    mount(<Playground engine="blackbody-spectrum-comparison" presets={[]} locale="en" />);
    await flush();
    const select = byLabel("Setup");
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, "saved:s1");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    return calls;
  }

  it("keeps it away from the engine, says why, and deletes it on request", async () => {
    const calls = await open({ temperatureK: -5 });
    expect(engineConfig().temperatureK).not.toBe(-5);
    expect(host!.textContent).toContain("can no longer be used");
    expect(button("Save changes")).toBeUndefined();
    act(() => button("Delete this saved setup")!.click());
    await flush();
    expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    expect(host!.textContent).not.toContain("can no longer be used");
  });

  it("renames the selected setup from the name field", async () => {
    const calls = await open({ temperatureK: 5000 });
    type(byLabel("Name for this setup"), "New name");
    act(() => button("Rename")!.click());
    await flush();
    expect(calls.find((c) => c.method === "PATCH")!.body).toEqual({ name: "New name" });
  });
});
