"use client";

import { useEffect, useState } from "react";

// The account page's section navigation. Two columns from 820px (a sticky
// rail), a horizontal scrolling strip with 44px targets below. The current
// section is tracked with an IntersectionObserver and shown with
// aria-current="location"; without the observer (or before it has reported)
// there is simply no current item and every link still works. The danger
// zone link is set apart at the end. Same markup in both styles: classic draws
// a rule line and a bold current item, console numbers the items.
export type AccountRailItem = { id: string; label: string; danger?: boolean };

export function AccountRail({ items, label }: { items: AccountRailItem[]; label: string }) {
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        // The first listed section that is in the reading band wins; when none
        // is (a long gap between sections), keep the last one.
        const first = items.find((item) => visible.has(item.id));
        if (first) setCurrent(first.id);
      },
      // The band: below the header and its ribbons, above the lower half.
      { rootMargin: "-96px 0px -55% 0px" },
    );
    for (const item of items) {
      const element = document.getElementById(item.id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [items]);

  return (
    <nav aria-label={label} className="ui-rail">
      <ol className="ui-rail-list flex gap-1 overflow-x-auto border-b border-border min-[820px]:flex-col min-[820px]:gap-0 min-[820px]:overflow-visible min-[820px]:border-b-0 min-[820px]:border-l">
        {items.map((item, index) => (
          <li
            key={item.id}
            data-danger={item.danger ? "true" : undefined}
            className={item.danger ? "ml-auto shrink-0 min-[820px]:ml-0 min-[820px]:mt-4" : "shrink-0"}
          >
            <a
              href={`#${item.id}`}
              aria-current={current === item.id ? "location" : undefined}
              onClick={() => setCurrent(item.id)}
              className="ui-rail-link inline-flex min-h-11 w-full items-center gap-2 px-3 text-sm text-muted-foreground hover:text-foreground aria-[current=location]:font-semibold aria-[current=location]:text-foreground min-[820px]:-ml-px min-[820px]:border-l-2 min-[820px]:border-transparent min-[820px]:aria-[current=location]:border-foreground"
            >
              <span aria-hidden="true" className="ui-index hidden ui-show-inline">
                {String(index + 1).padStart(2, "0")}
              </span>
              {item.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
