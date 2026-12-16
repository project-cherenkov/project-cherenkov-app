import { describe, expect, it } from "vitest";

import { editionIdFor, editionNumbers, formatEditionId, formatMaterialId, materialIdFor, materialNumbers } from "./edition";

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

describe("material numbers (MAT-NNN)", () => {
  const none = [
    { subject: "informatics", slug: "binary-search", publishedAt: "" },
    { subject: "astronomy", slug: "sidereal-synodic-periods" },
    { subject: "astronomy", slug: "celestial-sphere", publishedAt: "" },
  ];

  it("with no dates, ranks by subject then slug", () => {
    const n = materialNumbers(none);
    expect(n.get("astronomy/celestial-sphere")).toBe(1);
    expect(n.get("astronomy/sidereal-synodic-periods")).toBe(2);
    expect(n.get("informatics/binary-search")).toBe(3);
  });

  it("puts undated materials first, so adding a dated one does not renumber them", () => {
    const next = materialNumbers([...none, { subject: "physics", slug: "new", publishedAt: "2027-02-01" }]);
    for (const [k, v] of materialNumbers(none)) expect(next.get(k)).toBe(v);
    expect(next.get("physics/new")).toBe(4);
  });

  it("orders dated materials oldest first", () => {
    const n = materialNumbers([
      { subject: "physics", slug: "b", publishedAt: "2027-03-01" },
      { subject: "physics", slug: "a", publishedAt: "2027-01-01" },
    ]);
    expect(n.get("physics/a")).toBe(1);
    expect(n.get("physics/b")).toBe(2);
  });

  it("renumbers later ones when a new undated material is added (the known limit)", () => {
    const next = materialNumbers([...none, { subject: "astronomy", slug: "aaa" }]);
    expect(next.get("astronomy/celestial-sphere")).toBe(2);
  });

  it("pads to three digits and gives null for a draft", () => {
    expect(formatMaterialId(3)).toBe("MAT-003");
    expect(materialIdFor({ subject: "physics", slug: "draft" }, none)).toBeNull();
    expect(materialIdFor({ subject: "informatics", slug: "binary-search" }, none)).toBe("MAT-003");
  });
});
