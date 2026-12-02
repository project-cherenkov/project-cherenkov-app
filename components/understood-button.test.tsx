// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { useSession, getUnderstood, setUnderstoodMark } = vi.hoisted(() => ({
  useSession: vi.fn(),
  getUnderstood: vi.fn(),
  setUnderstoodMark: vi.fn(),
}));

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/i18n/routing", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
  usePathname: () => "/archive/physics/some-slug",
}));
vi.mock("@/lib/auth-client", () => ({ useSession }));
vi.mock("@/lib/study-session-actions", () => ({ getUnderstood, setUnderstoodMark }));

import { UnderstoodButton } from "./understood-button";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function mount() {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(<UnderstoodButton kind="editorial" subject="physics" slug="some-slug" />);
    await Promise.resolve();
  });
  return host;
}

beforeEach(() => {
  document.body.innerHTML = "";
  getUnderstood.mockReset();
  setUnderstoodMark.mockReset();
});

describe("UnderstoodButton", () => {
  it("reserves its slot while the session is still resolving", async () => {
    useSession.mockReturnValue({ data: null, isPending: true });
    const host = await mount();
    expect(host.firstElementChild!.className).toContain("min-h-10");
    expect(host.querySelector("button")).toBeNull();
    expect(host.querySelector("a")).toBeNull();
  });

  it("tells a signed-out reader the feature exists, and returns them here after login", async () => {
    useSession.mockReturnValue({ data: null, isPending: false });
    const host = await mount();
    const link = host.querySelector("a")!;
    expect(host.textContent).toContain("signInHint");
    expect(link.getAttribute("href")).toBe("/login?next=%2Farchive%2Fphysics%2Fsome-slug");
  });

  it("shows the toggle to a signed-in reader once their state has loaded", async () => {
    useSession.mockReturnValue({ data: { user: { id: "u1" } }, isPending: false });
    getUnderstood.mockResolvedValue({ ok: true, understood: false });
    const host = await mount();
    const button = host.querySelector("button")!;
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.textContent).toContain("mark");
  });
});
