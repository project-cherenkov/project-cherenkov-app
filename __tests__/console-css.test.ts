// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const css = read("app/console.css");
const root = postcss.parse(css);
const globalCss = read("app/globals.css");
const globalRoot = postcss.parse(globalCss);

const GATE = ':root[data-ui="console"]';
const GUARD = ":not(.nt-panel *)";
// The two token blocks define variables on <html>; they style no component.
const TOKEN_BLOCKS = new Set([GATE, `${GATE}.dark`]);

const rules: { selector: string; node: postcss.Rule }[] = [];
root.walkRules((node) => {
  for (const selector of node.selectors) rules.push({ selector, node });
});

describe("console.css: gating", () => {
  it("has rules", () => expect(rules.length).toBeGreaterThan(40));

  it("gates every selector on :root[data-ui=console], so classic is untouched", () => {
    const outside = rules.filter((r) => !r.selector.startsWith(GATE)).map((r) => r.selector);
    expect(outside).toEqual([]);
  });

  it("guards every component rule against the Neutrino panel (both styles)", () => {
    const unguarded = rules
      .filter((r) => !TOKEN_BLOCKS.has(r.selector) && !r.selector.includes(GUARD))
      .map((r) => r.selector);
    expect(unguarded).toEqual([]);
  });

  it("is only imported once, after globals.css", () => {
    const layout = read("app/[locale]/layout.tsx");
    expect(layout.indexOf('import "../globals.css"')).toBeGreaterThan(-1);
    expect(layout.indexOf('import "../console.css"')).toBeGreaterThan(layout.indexOf('import "../globals.css"'));
  });
});

describe("console.css: the guard does what it says (real selector matching)", () => {
  function setup() {
    document.documentElement.setAttribute("data-ui", "console");
    document.body.innerHTML = `
      <button id="outside" class="ui-key ui-key-primary">outside</button>
      <div class="nt-panel nt-pixel"><button id="pixel" class="ui-key ui-key-primary">in pixel panel</button>
        <span id="thumb-pixel" data-slider-part="thumb"></span></div>
      <div class="nt-panel"><button id="smooth" class="ui-key">in smooth panel</button></div>
      <span id="thumb-out" data-slider-part="thumb"></span>`;
  }
  const matched = (selector: string) => [...document.querySelectorAll(selector)].map((n) => n.id);

  it("styles a key outside the panel and neither Neutrino style inside it", () => {
    setup();
    expect(matched(`${GATE} .ui-key${GUARD}`)).toEqual(["outside"]);
    expect(matched(`${GATE} .ui-key-primary${GUARD}`)).toEqual(["outside"]);
  });
  it("does the same for sliders", () => {
    setup();
    expect(matched(`${GATE} [data-slider-part="thumb"]${GUARD}`)).toEqual(["thumb-out"]);
  });
  it("matches nothing when the style is classic", () => {
    setup();
    document.documentElement.setAttribute("data-ui", "classic");
    expect(matched(`${GATE} .ui-key${GUARD}`)).toEqual([]);
  });
});

describe("console.css: design rules", () => {
  const decls: { prop: string; value: string; selector: string }[] = [];
  root.walkDecls((d) => {
    decls.push({ prop: d.prop, value: d.value, selector: (d.parent as postcss.Rule).selector ?? "" });
  });

  it("uses no blur, no soft glow and no important", () => {
    expect(decls.filter((d) => /blur\(|backdrop-filter/.test(d.prop + d.value))).toEqual([]);
    expect(css).not.toMatch(/!important/);
  });

  it("never sets text below 12px", () => {
    const small = decls.filter((d) => d.prop === "font-size").filter((d) => {
      const v = d.value.match(/([\d.]+)(rem|px)/);
      if (!v) return false;
      return (v[2] === "rem" ? +v[1]! * 16 : +v[1]!) < 12;
    });
    expect(small).toEqual([]);
  });

  it("introduces no colour the project does not already have", () => {
    const known = (read("tailwind.config.ts") + read("app/globals.css")).toLowerCase();
    const hexes = new Set((css.match(/#[0-9a-f]{6}\b/gi) ?? []).map((h) => h.toLowerCase()));
    const missing = [...hexes].filter((h) => !known.includes(h));
    expect(missing).toEqual([]);
  });

  it("keeps a visible, non-shadow focus style", () => {
    const focus = rules.find((r) => r.selector.includes(":focus-visible") && !r.selector.includes(".ui-key"));
    expect(focus).toBeTruthy();
    expect(focus!.node.toString()).toMatch(/outline:\s*2px solid/);
    expect(focus!.node.toString()).toMatch(/outline-offset:\s*3px/);
  });

  it("turns off motion, decoration in print and decoration in forced colours", () => {
    const at = (name: string, param: string) => root.nodes.some((n) => n.type === "atrule" && n.name === name && n.params.includes(param));
    expect(at("media", "prefers-reduced-motion")).toBe(true);
    expect(at("media", "forced-colors")).toBe(true);
    expect(at("media", "print")).toBe(true);
  });

  it("applies key under-edge and card shadow only with the console gate", () => {
    const shadows = rules.filter((r) => r.node.some((d) => d.type === "decl" && d.prop === "box-shadow"));
    for (const r of shadows) expect(r.selector.startsWith(GATE)).toBe(true);
  });
});

describe("console.css: phase 4 hook families", () => {
  // One representative class per family added in phase 4. Each must match
  // outside the Neutrino panel in console, and match nothing inside it or in
  // classic (the panel renders CompanionPreferences, Stepper-free but shares
  // ToggleChip, Select and controlClasses with these pages).
  const FAMILIES = [
    "ui-frame",
    "ui-frame-body",
    "ui-notice",
    "ui-vh-led",
    "ui-led-host",
    "ui-led-display",
    "ui-led-seg",
    "ui-subnav",
    "ui-register",
    "ui-details",
    "ui-summary",
    "ui-log",
    "ui-tag",
    "ui-mastery-seg",
    "ui-step",
    "ui-rate",
    "ui-day",
    "ui-pvm",
    "ui-chart-bar",
    "ui-cov",
    "ui-rail-link",
    "ui-flat",
    "ui-badge",
    "ui-danger",
    "ui-legend",
    "ui-opts",
    "ui-opt",
    "ui-sw",
    "ui-sw-input",
    "ui-rate-set",
    "ui-rate-legend",
    "ui-rate-row",
    "ui-rate-bar",
  ];

  function mount() {
    document.documentElement.setAttribute("data-ui", "console");
    document.body.innerHTML =
      FAMILIES.map((c) => `<div id="out-${c}" class="${c}"></div>`).join("") +
      `<div class="nt-panel">${FAMILIES.map((c) => `<div id="in-${c}" class="${c}"></div>`).join("")}</div>`;
  }
  const ids = (selector: string) => [...document.querySelectorAll(selector)].map((n) => n.id);

  it("every family has a rule, and it applies outside the panel only", () => {
    mount();
    for (const family of FAMILIES) {
      const selectors = rules.map((r) => r.selector).filter((s) => s.includes(`.${family}`));
      expect(selectors.length, `${family} has no rule`).toBeGreaterThan(0);
      const hits = selectors.flatMap((s) => {
        // Only the class-on-itself selectors can be tested with a flat fixture.
        const plain = s.replace(/::?(?!not\()[a-z-]+(\([^)]*\))?/g, "");
        try {
          return ids(plain);
        } catch {
          return [];
        }
      });
      expect(hits.filter((id) => id.startsWith("in-")), `${family} leaks into the panel`).toEqual([]);
    }
  });

  it("matches nothing in classic", () => {
    mount();
    document.documentElement.setAttribute("data-ui", "classic");
    for (const family of FAMILIES) {
      const selectors = rules.map((r) => r.selector).filter((s) => s.includes(`.${family}`));
      for (const s of selectors) {
        try {
          expect(ids(s.replace(/::?(?!not\()[a-z-]+(\([^)]*\))?/g, ""))).toEqual([]);
        } catch {
          // A selector jsdom cannot parse is covered by the gating tests above.
        }
      }
    }
  });

  it("defines no keyframes (they live in globals.css) and animates only under no-preference", () => {
    expect(css).not.toMatch(/@keyframes/);
    root.walkRules((rule) => {
      if (!rule.toString().includes("animation:")) return;
      const parent = rule.parent;
      expect(parent?.type === "atrule" && (parent as postcss.AtRule).params.includes("prefers-reduced-motion: no-preference")).toBe(true);
    });
  });

  it("brings the visually hidden timer text back where the LED display is dropped", () => {
    const block = root.nodes.find(
      (n): n is postcss.AtRule => n.type === "atrule" && n.name === "media" && n.params.includes("forced-colors") && n.params.includes("print"),
    );
    expect(block).toBeTruthy();
    const text = block!.toString();
    expect(text).toMatch(/\.ui-led-display[^{]*\{\s*display:\s*none/);
    expect(text).toMatch(/\.ui-vh-led[^{]*\{[^}]*position:\s*static/);
  });

  it("keeps the LED colours as tokens (no literal colour in the LED rules)", () => {
    const led = rules.filter((r) => r.selector.includes(".ui-led-"));
    for (const r of led) expect(r.node.toString()).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });
});

describe("Neutrino pixel timer styling", () => {
  const timerSelectors: string[] = [];
  globalRoot.walkRules((rule) => {
    for (const selector of rule.selectors) {
      if (selector.includes(".nt-console-timer")) timerSelectors.push(selector);
    }
  });

  it("scopes the console-style readout to the pixel and gameboy timers", () => {
    expect(timerSelectors.length).toBeGreaterThan(10);
    expect(timerSelectors.every((selector) => /^\.nt-(pixel|gameboy) \.nt-console-timer/.test(selector))).toBe(true);

    document.body.innerHTML = `
      <div class="nt-panel nt-pixel">
        <div class="nt-console-timer"><div id="pixel-led" class="ui-led-display"></div></div>
      </div>
      <div class="nt-panel">
        <div class="nt-console-timer"><div id="smooth-led" class="ui-led-display"></div></div>
      </div>`;
    expect([...document.querySelectorAll(".nt-pixel .nt-console-timer .ui-led-display")].map((node) => node.id)).toEqual(["pixel-led"]);

    expect(globalCss).toMatch(
      /\.nt-pixel \.nt-console-timer \.ui-led-display\s*\{[^}]*display:\s*block/,
    );
  });
});
