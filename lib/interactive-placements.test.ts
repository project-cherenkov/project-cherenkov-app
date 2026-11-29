import { describe, expect, it } from "vitest";

import { checkPlacements, findInteractiveTags } from "./interactive-placements";

const STAGES = ["overview", "equatorial", "horizontal", "ecliptic", "compare"];
const doc = (...parts: string[]) => parts.join("\n\n");

describe("findInteractiveTags", () => {
  it("reads bare and staged tags with their lines", () => {
    const { tags, problems } = findInteractiveTags(doc("Intro.", '<Interactive stage="overview" />', "Middle.", "<Interactive />"));
    expect(problems).toEqual([]);
    expect(tags).toEqual([{ line: 3, stage: "overview" }, { line: 7 }]);
  });

  it("flags attributes other than a stage string literal", () => {
    for (const tag of ['<Interactive stage={"overview"} />', '<Interactive stage="a" foo="b" />', "<Interactive stage />", "text <Interactive />"]) {
      expect(findInteractiveTags(doc("a", tag, "b")).problems, tag).toHaveLength(1);
    }
  });

  it("flags a tag without a blank line above or below", () => {
    expect(findInteractiveTags("Text.\n<Interactive />\n\nMore.").problems[0]).toContain("above");
    expect(findInteractiveTags("Text.\n\n<Interactive />\nMore.").problems[0]).toContain("below");
  });

  it("ignores tags inside a code fence", () => {
    expect(findInteractiveTags("```mdx\n<Interactive stage=\"x\" />\n```").tags).toEqual([]);
  });
});

describe("checkPlacements", () => {
  it("accepts any subset of stages in any order, each once", () => {
    expect(checkPlacements([{ line: 1, stage: "compare" }, { line: 5, stage: "overview" }], STAGES)).toEqual([]);
    expect(checkPlacements([], STAGES)).toEqual([]);
  });

  it("fails when a stage names one absent from the config", () => {
    expect(checkPlacements([{ line: 1, stage: "compare" }], ["overview"])[0]).toContain("not in the config");
  });

  it("fails when the same stage appears twice", () => {
    expect(checkPlacements([{ line: 1, stage: "overview" }, { line: 9, stage: "overview" }], STAGES)[0]).toContain("twice");
  });

  it("allows one bare tag but not two", () => {
    expect(checkPlacements([{ line: 1 }], STAGES)).toEqual([]);
    expect(checkPlacements([{ line: 1 }, { line: 4 }], STAGES)).toHaveLength(1);
  });

  it("rejects a stage on an engine that has none", () => {
    expect(checkPlacements([{ line: 1, stage: "overview" }], null)).toHaveLength(1);
    expect(checkPlacements([{ line: 1 }], null)).toEqual([]);
  });
});
