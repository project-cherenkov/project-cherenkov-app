"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { createSlugger } from "@/lib/docs-headings";

type Entry = { id: string; title: string };

// In-page navigation for a long editorial. The compiled MDX has no heading ids
// (only the docs add them at build time), so this reads the rendered <h2>s of
// the article body on mount, stamps an id on any that lacks one, and lists
// them. Server HTML renders nothing: the editorial reads the same without it,
// so a failure here costs a convenience, not content.
//
// `variant="rail"` is the sticky list beside the text at `xl`; `variant="jump"`
// is the short inline row shown under the title below `xl`.
export function EditorialContents({
  bodyId,
  variant,
}: {
  bodyId: string;
  variant: "rail" | "jump";
}) {
  const t = useTranslations("editorial");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);

  useEffect(() => {
    const body = document.getElementById(bodyId);
    if (!body) return;
    const slug = createSlugger();
    const found: Entry[] = [];
    body.querySelectorAll<HTMLHeadingElement>("h2").forEach((heading) => {
      const title = (heading.textContent ?? "").trim();
      if (!title) return;
      if (!heading.id) heading.id = slug(title);
      found.push({ id: heading.id, title });
    });
    setEntries(found);
  }, [bodyId]);

  // Scroll-spy for the rail: the heading nearest the top of the viewport is the
  // current section. A passive observer, no scroll listener; skipped when the
  // browser has no IntersectionObserver.
  useEffect(() => {
    if (variant !== "rail" || entries.length < 2 || typeof IntersectionObserver === "undefined") return;
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (observed) => {
        for (const item of observed) {
          if (item.isIntersecting) visible.add(item.target.id);
          else visible.delete(item.target.id);
        }
        const firstVisible = entries.find((entry) => visible.has(entry.id));
        if (firstVisible) setCurrentId(firstVisible.id);
      },
      { rootMargin: "-80px 0px -65% 0px" },
    );
    for (const entry of entries) {
      const element = document.getElementById(entry.id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [entries, variant]);

  if (entries.length < 2) return null;

  if (variant === "jump") {
    return (
      <nav aria-label={t("contentsLabel")} className="mt-4 xl:hidden">
        <ul className="flex flex-wrap gap-x-4 text-sm">
          {entries.map((entry) => (
            <li key={entry.id}>
              <a
                href={`#${entry.id}`}
                className="inline-flex min-h-6 items-center text-brand underline underline-offset-4 hover:text-foreground"
              >
                {entry.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label={t("contentsLabel")} className="sticky top-[calc(var(--header-h)+3rem)] hidden max-h-[calc(100dvh-var(--header-h)-5rem)] overflow-y-auto text-sm xl:block">
      <p className="font-heading font-semibold text-foreground">{t("contentsLabel")}</p>
      <ul className="mt-2 space-y-1 border-l border-border pl-3">
        {entries.map((entry) => (
          <li key={entry.id}>
            <a
              href={`#${entry.id}`}
              aria-current={currentId === entry.id ? "location" : undefined}
              className={`inline-flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline ${
                currentId === entry.id ? "-ml-[calc(0.75rem+1px)] border-l-2 border-brand pl-3 font-medium text-foreground" : "text-muted-foreground"
              }`}
            >
              {entry.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
