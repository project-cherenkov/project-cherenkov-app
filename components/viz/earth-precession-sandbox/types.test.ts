import { describe, expect, it } from "vitest";

import { isEarthPrecessionSandboxConfig as guard } from "./types";

const editorial = { mode: "editorial", epochOffsetYears: 0, showTropicalSigns: true };
const material = { mode: "material", elapsedYears: 0 };

describe("earth-precession-sandbox config", () => {
  it("accepts both presentations, and the ends of their ranges", () => {
    expect(guard(editorial)).toBe(true);
    expect(guard(material)).toBe(true);
    for (const epochOffsetYears of [-2000, 12000]) expect(guard({ ...editorial, epochOffsetYears })).toBe(true);
    expect(guard({ ...material, elapsedYears: 25920 })).toBe(true);
    // Keystatic writes an unticked checkbox even for a material.
    expect(guard({ ...material, showTropicalSigns: false })).toBe(true);
  });

  it.each([
    null,
    [],
    {},
    { mode: "both" },
    { mode: "editorial" },
    { mode: "material" },
    { mode: "editorial", epochOffsetYears: 0 },
    { ...editorial, epochOffsetYears: Number.NaN },
    { ...editorial, epochOffsetYears: -2010 },
    { ...editorial, epochOffsetYears: 12010 },
    { ...editorial, elapsedYears: 0 },
    { ...editorial, showTropicalSigns: "yes" },
    { ...material, elapsedYears: Infinity },
    { ...material, elapsedYears: -10 },
    { ...material, elapsedYears: 25930 },
    { ...material, showTropicalSigns: true },
    { ...material, epochOffsetYears: 0 },
    { ...material, zoom: 2 },
  ])("rejects %j", (config) => {
    expect(guard(config)).toBe(false);
  });
});
