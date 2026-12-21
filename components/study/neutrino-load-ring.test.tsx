import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NeutrinoLoadRing } from "./neutrino-load-ring";

const html = (props: Partial<Parameters<typeof NeutrinoLoadRing>[0]> = {}) =>
  renderToStaticMarkup(<NeutrinoLoadRing pixel={false} phase="loading" progress={0.5} size={56} {...props} />);

describe("NeutrinoLoadRing", () => {
  it("draws nothing while idle", () => {
    expect(html({ phase: "idle" })).toBe("");
  });

  it("is decoration: hidden from assistive technology", () => {
    expect(html()).toContain('aria-hidden="true"');
  });

  it("smooth style: a track and a stroke filled to the progress", () => {
    const out = html({ pixel: false, progress: 0.25 });
    expect(out).toContain('data-nt-load-ring="smooth"');
    expect(out.match(/<circle/g)).toHaveLength(2);
    expect(out).not.toContain("<rect");
    const [, dash, offset] = /stroke-dasharray="([\d.]+)"[^>]*stroke-dashoffset="([\d.]+)"/.exec(out) ?? [];
    expect(Number(offset) / Number(dash)).toBeCloseTo(0.75, 3);
  });

  it("pixel style: separate boxes, lit in proportion to the progress", () => {
    const out = html({ pixel: true, progress: 0.5 });
    expect(out).toContain('data-nt-load-ring="pixel"');
    expect(out.match(/<rect/g)).toHaveLength(24);
    expect(out.match(/data-on="true"/g)).toHaveLength(12);
    expect(out).not.toContain("<circle");
  });

  it("pixel style lights every box when done", () => {
    const out = html({ pixel: true, phase: "done", progress: 1 });
    expect(out.match(/data-on="true"/g)).toHaveLength(24);
    expect(out).toContain('data-phase="done"');
  });
});
