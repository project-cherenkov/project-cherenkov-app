import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// Same render-test convention as the rest of this repo's component tests.
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import { VizEngine } from "./viz-engine";

// next/dynamic's ssr:false components render nothing at all during a
// server render (that's the documented point of ssr:false — skip SSR
// entirely for browser-API-dependent code) — true for all four engines
// alike, not something specific to composed-scene. So a successful
// dispatch is verified here by confirming the switch reaches past the
// guard into the dynamic-import branch (neither VizConfigError nor
// VizMissing renders) rather than by asserting on the engine's own DOM,
// which renderToStaticMarkup structurally cannot observe for any of the
// four cases. The engine's own rendering is covered by its own component
// test/type-guard test instead.
describe("VizEngine dispatch", () => {
  it("renders VizConfigError, not the engine or VizMissing, for an invalid composed-scene config", () => {
    const html = renderToStaticMarkup(
      <VizEngine
        editorial={{ vizConfig: { discriminant: "composed-scene", value: { not: "a valid scene" } } }}
      />,
    );
    expect(html).toContain("vizConfigError");
    expect(html).not.toContain("vizMissing");
  });

  it("does not fall through to VizConfigError/VizMissing for a valid composed-scene config", () => {
    const html = renderToStaticMarkup(
      <VizEngine
        editorial={{
          vizConfig: {
            discriminant: "composed-scene",
            value: {
              canvas: { widthPx: 320, heightPx: 200 },
              elements: [
                { id: "el-1", templateId: "shape-circle", params: { x: 40, y: 40, radius: 10 } },
              ],
            },
          },
        }}
      />,
    );
    expect(html).not.toContain("vizConfigError");
    expect(html).not.toContain("vizMissing");
  });

  it("renders VizConfigError for an invalid blackbody-spectrum-comparison config", () => {
    const html = renderToStaticMarkup(
      <VizEngine
        editorial={{
          vizConfig: { discriminant: "blackbody-spectrum-comparison", value: { temperatureRangeK: [0, 100] } },
        }}
      />,
    );
    expect(html).toContain("vizConfigError");
    expect(html).not.toContain("vizMissing");
  });

  it("does not fall through to VizConfigError/VizMissing for a valid (even empty) blackbody config", () => {
    for (const value of [{}, { temperatureK: 6000, temperatureRangeK: [3000, 12000], temperatureStepK: 250 }]) {
      const html = renderToStaticMarkup(
        <VizEngine editorial={{ vizConfig: { discriminant: "blackbody-spectrum-comparison", value } }} />,
      );
      expect(html).not.toContain("vizConfigError");
      expect(html).not.toContain("vizMissing");
    }
  });

  it("renders VizConfigError for an invalid relative-period-sandbox config", () => {
    const html = renderToStaticMarkup(
      <VizEngine editorial={{ vizConfig: { discriminant: "relative-period-sandbox", value: { mode: "mars" } } }} />,
    );
    expect(html).toContain("vizConfigError");
  });

  it("accepts valid relative-period-sandbox configs, including an empty one", () => {
    for (const value of [{}, { mode: "planetary-orbits", periodADays: 365.2564, periodBDays: 4330.6 }]) {
      const html = renderToStaticMarkup(
        <VizEngine editorial={{ vizConfig: { discriminant: "relative-period-sandbox", value } }} />,
      );
      expect(html).not.toContain("vizConfigError");
      expect(html).not.toContain("vizMissing");
    }
  });

  it("renders VizConfigError for an invalid celestial-sphere-explorer config", () => {
    for (const value of [{ stages: { nightly: {} } }, { stages: { overview: { star: "antares" } } }, { obliquityDeg: 90 }]) {
      const html = renderToStaticMarkup(
        <VizEngine editorial={{ vizConfig: { discriminant: "celestial-sphere-explorer", value } }} />,
      );
      expect(html).toContain("vizConfigError");
    }
  });

  it("accepts a valid celestial-sphere-explorer config, with or without a stage", () => {
    for (const stage of [undefined, "overview"]) {
      const html = renderToStaticMarkup(
        <VizEngine
          editorial={{ vizConfig: { discriminant: "celestial-sphere-explorer", value: { stages: { overview: {} } } } }}
          stage={stage}
        />,
      );
      expect(html).not.toContain("vizConfigError");
      expect(html).not.toContain("vizStageError");
      expect(html).not.toContain("vizMissing");
    }
  });

  it("reports a stage that is not in the config", () => {
    const html = renderToStaticMarkup(
      <VizEngine
        editorial={{ vizConfig: { discriminant: "celestial-sphere-explorer", value: { stages: { overview: {} } } } }}
        stage="compare"
      />,
    );
    expect(html).toContain("vizStageError");
  });

  it("still renders VizMissing for vizConfig.discriminant: none, unaffected by the new case", () => {
    const html = renderToStaticMarkup(
      <VizEngine editorial={{ vizConfig: { discriminant: "none", value: {} } }} />,
    );
    expect(html).toContain("vizMissing");
  });

  it("still renders VizConfigError for an invalid trajectory-sandbox config, unaffected by the new case", () => {
    const html = renderToStaticMarkup(
      <VizEngine
        editorial={{ vizConfig: { discriminant: "trajectory-sandbox", value: { not: "valid" } } }}
      />,
    );
    expect(html).toContain("vizConfigError");
  });

  // PROG-004: the fifth engine, added the same way composed-scene (the
  // fourth) was — see this file's own comments above, unchanged, for why
  // renderToStaticMarkup can't observe the engine's own DOM here.
  it("renders VizConfigError, not the engine or VizMissing, for an invalid programmable-scene config", () => {
    const html = renderToStaticMarkup(
      <VizEngine
        editorial={{
          vizConfig: { discriminant: "programmable-scene", value: { not: "a valid program" } },
        }}
      />,
    );
    expect(html).toContain("vizConfigError");
    expect(html).not.toContain("vizMissing");
  });

  it("does not fall through to VizConfigError/VizMissing for a valid programmable-scene config", () => {
    const html = renderToStaticMarkup(
      <VizEngine
        editorial={{
          vizConfig: {
            discriminant: "programmable-scene",
            value: {
              canvas: { widthPx: 320, heightPx: 200 },
              program: { kind: "sequence", body: [] },
            },
          },
        }}
      />,
    );
    expect(html).not.toContain("vizConfigError");
    expect(html).not.toContain("vizMissing");
  });
});
