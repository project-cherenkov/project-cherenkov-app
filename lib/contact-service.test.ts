import { describe, expect, it } from "vitest";
import { LOGO_PATHS, detectContactService } from "./contact-service";

describe("detectContactService", () => {
  it("knows the three services by label", () => {
    expect(detectContactService("GitHub", "https://example.org/x")).toBe("github");
    expect(detectContactService("LinkedIn", "https://example.org/x")).toBe("linkedin");
    expect(detectContactService("instagram", "https://example.org/x")).toBe("instagram");
  });
  it("knows them by address when the label is something else", () => {
    expect(detectContactService("My code", "https://github.com/someone")).toBe("github");
    expect(detectContactService("Profile", "https://www.linkedin.com/in/someone/")).toBe("linkedin");
    expect(detectContactService("Photos", "https://www.instagram.com/someone/")).toBe("instagram");
  });
  it("treats a mailto link as email", () => {
    expect(detectContactService("Email", "mailto:someone@example.org")).toBe("email");
  });
  it("gives no logo to anything else, so a portfolio or a personal site stays text", () => {
    expect(detectContactService("Portfolio", "https://akirenaki.github.io/")).toBeNull();
    expect(detectContactService("Fishtank", "https://yasinesfishtank.my.id/")).toBeNull();
  });
  it("does not match a look-alike host", () => {
    expect(detectContactService("Site", "https://evilgithub.com/x")).toBeNull();
    expect(detectContactService("Site", "not a url")).toBeNull();
  });
  it("has a path for each logo", () => {
    for (const path of Object.values(LOGO_PATHS)) expect(path.length).toBeGreaterThan(100);
  });
});
