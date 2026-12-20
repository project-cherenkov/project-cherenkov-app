"use client";

import { useEffect, useState } from "react";

// Past the offset a fragment link scrolls to (root scroll-padding-top), so a
// section that a link has just landed on counts as reached.
const READING_SLACK_PX = 24;

// The account page's section navigation. Two columns from 820px (a sticky
// rail), a horizontal scrolling strip with 44px targets below. The current
// section is the last one whose top has passed a reading line just under the
// header (the same offset a link scrolls to), and the last item once the page
// is scrolled to the bottom (the final sections are shorter than the viewport
// and may never reach the line). It is shown with aria-current="location";
// every link works without it. The danger zone link is set apart at the end. Same markup in both styles: classic draws
// a rule line and a bold current item, console numbers the items.
export type AccountRailItem = { id: string; label: string; danger?: boolean };

export function AccountRail({ items, label }: { items: AccountRailItem[]; label: string }) {
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line =
        (Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 96) + READING_SLACK_PX;
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      let next: string | null = null;
      if (atBottom && window.scrollY > 0) {
        next = items.at(-1)?.id ?? null;
      } else {
        for (const item of items) {
          const element = document.getElementById(item.id);
          if (element && element.getBoundingClientRect().top <= line) next = item.id;
        }
        // Above the first section: the first one, so the rail never reads empty.
        next ??= items[0]?.id ?? null;
      }
      setCurrent(next);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", schedule);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", schedule);
    };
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
