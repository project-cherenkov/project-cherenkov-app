import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { AuthPage } from "@/components/auth/auth-page";
import { pageMetadata } from "@/lib/seo-metadata";
import { isEmailConfigured } from "@/lib/email";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth.login" });
  return pageMetadata({ locale, path: "/login", title: t("title"), description: t("title"), noindex: true });
}

// Google button visibility is decided server-side (GOOGLE_CLIENT_ID
// isn't a NEXT_PUBLIC_* var) and passed down as a plain boolean — same
// graceful-degradation pattern already used for Keystatic's GitHub OAuth.
export default function LoginPage() {
  const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  const githubEnabled = Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
  return (
    <Suspense><AuthPage defaultTab="login" resetEnabled={isEmailConfigured()} googleEnabled={googleEnabled} githubEnabled={githubEnabled} /></Suspense>
  );
}
