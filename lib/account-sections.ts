// Which parts of /account Neutrino's Settings tab repeats. The panel is meant to
// work as a portable assistant, so ordinary settings exist in both places; the
// two classes of thing that are easy to mis-tap in a small floating panel
// (credentials and deleting the account) do not, by decision: the panel shows a
// notice and a button to /account instead.
//
// components/study/neutrino-site-settings.tsx renders the "inline" sections and
// the notice; lib/account-sections.test.ts fails when /account gains a section
// that is not listed here, or when a listed "inline" section is missing from the
// panel, so the two cannot drift apart unnoticed.

export type PanelPlacement = "inline" | "link";

export const ACCOUNT_SECTIONS: ReadonlyArray<{ id: string; panel: PanelPlacement }> = [
  { id: "section-profile", panel: "link" }, // identity details and sign-out
  { id: "section-security", panel: "link" }, // password: credential, not for a floating panel
  { id: "section-appearance", panel: "inline" },
  { id: "section-calendar", panel: "inline" },
  { id: "section-neutrino", panel: "inline" }, // CompanionPreferences, already in the panel
  { id: "section-data", panel: "inline" },
  { id: "section-danger", panel: "link" }, // deleting the account: only on /account
];
