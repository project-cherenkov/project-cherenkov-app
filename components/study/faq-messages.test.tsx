// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import { FaqMessages } from "./faq-messages";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mount(node: React.ReactNode) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return host;
}

describe("FaqMessages", () => {
  it("passes its children straight through with no intl provider", () => {
    const host = mount(<FaqMessages>faq here</FaqMessages>);
    expect(host.textContent).toBe("faq here");
  });

  it("does not fetch when the strings are already in the messages", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const host = mount(
      <NextIntlClientProvider locale="en" messages={{ companion: { faq: { hello: "Hi" } } }}>
        <FaqMessages>faq here</FaqMessages>
      </NextIntlClientProvider>,
    );
    expect(host.textContent).toBe("faq here");
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("shows a loading line, then fetches the strings once they are missing", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ hello: "Hi" }) });
    vi.stubGlobal("fetch", fetchSpy);
    const host = mount(
      <NextIntlClientProvider locale="en" messages={{ companion: { faqLoading: "Loading the FAQ…", faqLoadError: "Failed" } }}>
        <FaqMessages>faq here</FaqMessages>
      </NextIntlClientProvider>,
    );
    expect(host.textContent).toBe("Loading the FAQ…");
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchSpy).toHaveBeenCalledWith("/api/companion-faq/en");
    expect(host.textContent).toBe("faq here");
    vi.unstubAllGlobals();
  });
});
