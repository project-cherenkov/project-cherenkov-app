// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const css = read("app/console.css");
const root = postcss.parse(css);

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
