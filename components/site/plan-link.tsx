"use client";

import type { ReactNode } from "react";

import { Link } from "@/i18n/routing";
import { useSession } from "@/lib/auth-client";

// The home page is static, so it cannot know who is looking. This small client
// link keeps the page static and, once the session is known, points a signed-in
// reader at their own plan instead of the documentation about it. Signed out
// (and while the session is still unknown) it shows the signed-out version, so
// the common case never changes under the reader.
export function PlanLink({
  signedOutHref,
  signedInHref,
  signedOutLabel,
  signedInLabel,
  className,
  children,
}: {
  signedOutHref: string;
  signedInHref: string;
  signedOutLabel?: ReactNode;
  signedInLabel?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const { data: session } = useSession();
  const signedIn = Boolean(session);
  return (
    <Link href={signedIn ? signedInHref : signedOutHref} className={className}>
      {children ?? (signedIn ? signedInLabel : signedOutLabel)}
    </Link>
  );
}
