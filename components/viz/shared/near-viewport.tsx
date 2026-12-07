"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";

import { VIZ_PREPARE_EVENT } from "@/lib/pdf-export";

// Mounts its children only once the placeholder is near the viewport, then
// keeps them mounted. A material can place one engine several times; without
// this every placement would build its state and start measuring on page load.
// Where IntersectionObserver does not exist (old browsers, test DOMs) the
// children mount at once, so nothing is ever left permanently blank.
export function NearViewport({
  children,
  rootMargin = "300px 0px",
  placeholderClassName = "h-64",
}: {
  children: ReactNode;
  rootMargin?: string;
  placeholderClassName?: string;
}) {
  const t = useTranslations("viz");
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    if (near) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [near, rootMargin]);

  // The PDF export asks every waiting placement to mount, so none is an empty
  // box in the file (lib/pdf-export.ts).
  useEffect(() => {
    if (near) return;
    const mountNow = () => setNear(true);
    window.addEventListener(VIZ_PREPARE_EVENT, mountNow);
    return () => window.removeEventListener(VIZ_PREPARE_EVENT, mountNow);
  }, [near]);

  if (near) return <>{children}</>;
  return (
    <div
      ref={ref}
      role="status"
      aria-busy="true"
      className={`flex w-full items-center justify-center rounded-md border border-border bg-muted ${placeholderClassName}`}
    >
      <span className="sr-only">{t("loading")}</span>
    </div>
  );
}
