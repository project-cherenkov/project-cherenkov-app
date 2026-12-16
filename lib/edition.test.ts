import { describe, expect, it } from "vitest";

import { editionIdFor, editionNumbers, formatEditionId } from "./edition";

const list = [
  { subject: "physics", slug: "b", publishedAt: "2026-08-01" },
  { subject: "informatics", slug: "z", publishedAt: "2026-08-01" },
  { subject: "astronomy", slug: "late", publishedAt: "2026-11-08" },
  { subject: "informatics", slug: "a", publishedAt: "2026-08-01" },
];

describe("editionNumbers", () => {
  it("ranks oldest first, ties by subject then slug", () => {
    const n = editionNumbers(list);
    expect(n.get("informatics/a")).toBe(1);
    expect(n.get("informatics/z")).toBe(2);
    expect(n.get("physics/b")).toBe(3);
    expect(n.get("astronomy/late")).toBe(4);
  });
  it("does not depend on input order", () => {
    expect(editionNumbers([...list].reverse())).toEqual(editionNumbers(list));
  });
  it("is stable when a newer editorial is added", () => {
    const next = editionNumbers([...list, { subject: "physics", slug: "new", publishedAt: "2027-01-01" }]);
    for (const [k, v] of editionNumbers(list)) expect(next.get(k)).toBe(v);
  });
  it("renumbers later ones when an older one is backdated (the known limit)", () => {
    const next = editionNumbers([...list, { subject: "physics", slug: "old", publishedAt: "2026-01-01" }]);
    expect(next.get("informatics/a")).toBe(2);
  });
});

describe("formatEditionId / editionIdFor", () => {
  it("pads to three digits", () => {
    expect(formatEditionId(4)).toBe("ED-004");
    expect(formatEditionId(1234)).toBe("ED-1234");
  });
  it("gives null for a draft that is not in the published list", () => {
    expect(editionIdFor({ subject: "physics", slug: "draft" }, list)).toBeNull();
    expect(editionIdFor({ subject: "informatics", slug: "a" }, list)).toBe("ED-001");
  });
});
