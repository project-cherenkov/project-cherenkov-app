import { describe, expect, it } from "vitest";
import { COVERAGE_CELLS, coverageCells } from "./coverage-meter";

describe("coverageCells", () => {
  it("is empty only when nothing is covered, or there are no topics", () => {
    expect(coverageCells(0, 58)).toBe(0);
    expect(coverageCells(0, 0)).toBe(0);
    expect(coverageCells(3, 0)).toBe(0);
  });
  it("shows at least one cell for any coverage (1 of 58 is under 2%)", () => {
    expect(coverageCells(1, 58)).toBe(1);
  });
  it("is full only when everything is covered", () => {
    expect(coverageCells(58, 58)).toBe(COVERAGE_CELLS);
    expect(coverageCells(57, 58)).toBe(COVERAGE_CELLS - 1);
  });
  it("rounds to the nearest twentieth in between", () => {
    expect(coverageCells(2, 29)).toBe(1); // 6.9%
    expect(coverageCells(15, 29)).toBe(10); // 51.7%
    expect(coverageCells(1, 2)).toBe(10);
  });
  it("respects a different cell count", () => {
    expect(coverageCells(1, 2, 10)).toBe(5);
  });
});
