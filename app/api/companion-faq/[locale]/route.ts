import { NextResponse } from "next/server";

import { routing } from "@/i18n/routing";
import { loadMessages } from "@/messages";

// The Neutrino FAQ strings (about 21 KB of the 34 KB companion namespace),
// served as a static JSON file per locale. They are left out of the messages
// every page sends to the browser and fetched the first time the FAQ view is
// opened (components/study/faq-messages.tsx), so a visitor who never opens it
// never downloads them. Lives under /api so the locale middleware leaves the
// path alone, like the search index.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const messages = await loadMessages(locale as (typeof routing.locales)[number]);
  return NextResponse.json(messages.companion.faq);
}
