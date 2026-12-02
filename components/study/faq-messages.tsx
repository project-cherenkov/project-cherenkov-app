"use client";

import { useEffect, useState, type ReactNode } from "react";
import { NextIntlClientProvider, useLocale, useMessages, useTranslations, type AbstractIntlMessages } from "next-intl";

// The FAQ strings are not part of the messages every page ships; they are
// fetched when the FAQ view first renders and given to it through a nested
// provider. The FAQ component reads only `companion.faq.*`, so the nested
// provider carries just that. Where the strings are already present (the test
// catalogue, or a future page that sends them), nothing is fetched.
const cache = new Map<string, Record<string, unknown>>();

// Rendered with no intl provider at all (a bare unit test of the panel), it
// simply passes its children through.
function useIntlProbe(): { locale: string; hasFaq: boolean } | null {
  try {
    // A hook that throws outside a provider throws on every render alike, so the
    // order of hooks never changes between renders.
    const locale = useLocale();
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const messages = useMessages() as { companion?: { faq?: unknown } };
    return { locale, hasFaq: Boolean(messages.companion?.faq) };
  } catch {
    return null;
  }
}

export function FaqMessages({ children }: { children: ReactNode }) {
  const probe = useIntlProbe();
  if (!probe || probe.hasFaq) return <>{children}</>;
  return <FaqMessagesLoader locale={probe.locale}>{children}</FaqMessagesLoader>;
}

function FaqMessagesLoader({ locale, children }: { locale: string; children: ReactNode }) {
  const t = useTranslations("companion");
  const alreadyHere = false;
  const [faq, setFaq] = useState<Record<string, unknown> | null>(() => cache.get(locale) ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (alreadyHere || faq) return;
    let cancelled = false;
    fetch(`/api/companion-faq/${locale}`)
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<Record<string, unknown>>;
      })
      .then((loaded) => {
        cache.set(locale, loaded);
        if (!cancelled) setFaq(loaded);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [alreadyHere, faq, locale]);

  if (alreadyHere) return <>{children}</>;
  if (failed) return <p role="alert" className="text-sm text-muted-foreground">{t("faqLoadError")}</p>;
  if (!faq) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t("faqLoading")}
      </p>
    );
  }
  return (
    <NextIntlClientProvider locale={locale} messages={{ companion: { faq } } as AbstractIntlMessages}>
      {children}
    </NextIntlClientProvider>
  );
}
