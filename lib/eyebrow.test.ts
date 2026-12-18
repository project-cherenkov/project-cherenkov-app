import { describe, expect, it } from "vitest";
import { eyebrowCommand } from "./eyebrow";

describe("eyebrowCommand", () => {
  it("lists a bundle", () => expect(eyebrowCommand("docs.zip")).toBe("unzip -l"));
  it("reads everything else", () => {
    for (const name of ["about.md", "changelog.md", "editorials.log", "reference.md", "syllabus.toc", "readme.md", "404.md", "error.log", "notes"]) {
      expect(eyebrowCommand(name)).toBe("cat");
    }
  });
  it("ignores case and surrounding space", () => expect(eyebrowCommand(" DOCS.ZIP ")).toBe("unzip -l"));
});
