import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { ACCOUNT_SECTIONS } from "./account-sections";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

describe("Neutrino's Settings tab and /account", () => {
  const account = read("app/[locale]/account/page.tsx");
  const accountIds = [...account.matchAll(/id="(section-[a-z-]+)"/g)].map((m) => m[1]!);
  const panelSettings = read("components/study/neutrino-site-settings.tsx");
  const panel = read("components/study/neutrino-panel.tsx");

  it("lists every /account section, so a new one forces a decision about the panel", () => {
    expect([...new Set(accountIds)].sort()).toEqual(ACCOUNT_SECTIONS.map((s) => s.id).sort());
  });

  it("renders every section marked inline (the Neutrino section is the preferences form the panel already hosts)", () => {
    for (const { id, panel: placement } of ACCOUNT_SECTIONS) {
      if (placement !== "inline" || id === "section-neutrino") continue;
      expect(panelSettings, id).toContain(`id="${id}"`);
    }
    expect(panel).toContain("<CompanionPreferences");
    expect(panel).toContain("<NeutrinoSiteSettings");
  });

  it("never puts the password or account deletion in the panel", () => {
    for (const source of [panelSettings, panel]) {
      expect(source).not.toMatch(/DeleteAccount|PasswordSettings|deleteUser|changePassword/);
    }
    expect(ACCOUNT_SECTIONS.filter((s) => s.panel === "link").map((s) => s.id)).toEqual(
      expect.arrayContaining(["section-security", "section-danger"]),
    );
  });

  it("points to /account instead", () => {
    expect(panelSettings).toContain('href="/account"');
  });
});
