import { describe, expect, it, vi } from "vitest";

// lib/viz-bank imports lib/content, which needs Velite's build output.
vi.mock("#content", () => ({ editorials: [], materials: [], editorialTranslations: [], materialTranslations: [], visualizations: [] }));

import { MAX_CONFIG_BYTES } from "@/lib/viz-playground/limits";
import { PLAYGROUND_SPECS } from "@/lib/viz-playground/specs";
import {
  checkSetupConfig,
  checkSetupRoom,
  cleanSetupName,
  isSavableEngine,
  isSetupId,
  isShareToken,
  newShareToken,
} from "./viz-setups";
import { kilobytes, VIZ_SETUP_MAX_COUNT, VIZ_SETUP_MAX_TOTAL_BYTES } from "./viz-setups-limits";

describe("limits", () => {
  it("keeps the worst case for one account small next to a 0.5 GB database", () => {
    expect(VIZ_SETUP_MAX_TOTAL_BYTES).toBe(64 * 1024);
    // 1 000 accounts at the cap would hold 64 MB: under a seventh of 512 MB.
    expect((1000 * VIZ_SETUP_MAX_TOTAL_BYTES) / (512 * 1024 * 1024)).toBeLessThan(1 / 7);
    // The per-setup limit is the one pasted JSON already uses, and several fit in the total.
    expect(MAX_CONFIG_BYTES).toBe(8 * 1024);
    expect(VIZ_SETUP_MAX_TOTAL_BYTES / MAX_CONFIG_BYTES).toBeGreaterThanOrEqual(2);
  });

  it("shows sizes in kilobytes, with a decimal while they are small", () => {
    expect(kilobytes(0)).toBe("0.0");
    expect(kilobytes(1536)).toBe("1.5");
    expect(kilobytes(64 * 1024)).toBe("64");
  });
});

describe("checkSetupConfig (the server never trusts the client)", () => {
  const good = PLAYGROUND_SPECS["blackbody-spectrum-comparison"]!.defaults;

  it("accepts a valid configuration and reports its compact size", () => {
    const result = checkSetupConfig("blackbody-spectrum-comparison", good);
    expect(result).toMatchObject({ ok: true });
    if (result.ok) expect(result.sizeBytes).toBe(new TextEncoder().encode(JSON.stringify(good)).length);
  });

  it("refuses an engine that has no editor, and engines that do not exist", () => {
    expect(checkSetupConfig("graph-array-stepper", {})).toEqual({ ok: false, error: "bad_engine" });
    expect(checkSetupConfig("composed-scene", {})).toEqual({ ok: false, error: "bad_engine" });
    expect(checkSetupConfig("nope", {})).toEqual({ ok: false, error: "bad_engine" });
  });

  it("accepts the celestial sphere, including its empty default, and refuses unknown keys", () => {
    expect(checkSetupConfig("celestial-sphere-explorer", {}).ok).toBe(true);
    expect(checkSetupConfig("celestial-sphere-explorer", { zoom: 2 })).toEqual({ ok: false, error: "bad_config" });
  });

  it("refuses anything the playground would refuse", () => {
    expect(checkSetupConfig("blackbody-spectrum-comparison", { temperatureK: -1 })).toEqual({ ok: false, error: "bad_config" });
    expect(checkSetupConfig("blackbody-spectrum-comparison", [])).toEqual({ ok: false, error: "bad_config" });
    expect(checkSetupConfig("blackbody-spectrum-comparison", "x")).toEqual({ ok: false, error: "bad_config" });
    expect(checkSetupConfig("trajectory-sandbox", { ...PLAYGROUND_SPECS["trajectory-sandbox"]!.defaults, gravity: 900 })).toEqual({ ok: false, error: "bad_config" });
  });

  it("refuses a configuration above the size limit", () => {
    const big = { ...good, padding: "x".repeat(MAX_CONFIG_BYTES) };
    expect(checkSetupConfig("blackbody-spectrum-comparison", big)).toEqual({ ok: false, error: "config_too_large" });
  });

  it("returns a copy, not the object it was given", () => {
    const result = checkSetupConfig("blackbody-spectrum-comparison", good);
    if (result.ok) expect(result.config).not.toBe(good);
  });
});

describe("checkSetupRoom", () => {
  it("allows a new setup under both limits", () => {
    expect(checkSetupRoom({ count: 3, totalBytes: 2000, newBytes: 300, isNew: true })).toBeNull();
  });

  it("stops at the number of setups, but not for a replacement", () => {
    expect(checkSetupRoom({ count: VIZ_SETUP_MAX_COUNT, totalBytes: 100, newBytes: 100, isNew: true })).toBe("setup_limit");
    expect(checkSetupRoom({ count: VIZ_SETUP_MAX_COUNT, totalBytes: 100, newBytes: 100, replacedBytes: 100, isNew: false })).toBeNull();
  });

  it("stops at the total size, counting a replacement only by what it adds", () => {
    expect(checkSetupRoom({ count: 2, totalBytes: VIZ_SETUP_MAX_TOTAL_BYTES - 100, newBytes: 101, isNew: true })).toBe("storage_limit");
    expect(checkSetupRoom({ count: 2, totalBytes: VIZ_SETUP_MAX_TOTAL_BYTES - 100, newBytes: 101, isNew: false, replacedBytes: 50 })).toBeNull();
    expect(checkSetupRoom({ count: 2, totalBytes: VIZ_SETUP_MAX_TOTAL_BYTES, newBytes: 10, isNew: false, replacedBytes: 5 })).toBe("storage_limit");
  });
});

describe("names, ids and tokens", () => {
  it("cleans names to one line of 1 to 60 characters", () => {
    expect(cleanSetupName("  Moon   shot \n")).toBe("Moon shot");
    expect(cleanSetupName("")).toBeNull();
    expect(cleanSetupName("   ")).toBeNull();
    expect(cleanSetupName("x".repeat(61))).toBeNull();
    expect(cleanSetupName("x".repeat(60))).toBe("x".repeat(60));
    expect(cleanSetupName(42)).toBeNull();
  });

  it("makes share tokens that are 22 url-safe characters and never repeat", () => {
    const tokens = new Set(Array.from({ length: 200 }, newShareToken));
    expect(tokens.size).toBe(200);
    for (const token of tokens) expect(isShareToken(token)).toBe(true);
    expect(isShareToken("short")).toBe(false);
    expect(isShareToken("a".repeat(21) + "/")).toBe(false);
    expect(isShareToken(null)).toBe(false);
  });

  it("recognises setup ids and savable engines", () => {
    expect(isSetupId("0b7e1c36-3f4d-4a39-9d1b-0e5f6a7b8c9d")).toBe(true);
    expect(isSetupId("1; drop table viz_setups")).toBe(false);
    expect(isSavableEngine("orbital-sandbox")).toBe(true);
    expect(isSavableEngine("graph-array-stepper")).toBe(false);
  });
});
