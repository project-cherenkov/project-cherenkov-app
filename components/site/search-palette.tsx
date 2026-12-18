"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Search } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useRouter } from "@/i18n/routing";
import { searchEntries, type SearchEntry } from "@/lib/search";

type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; entries: SearchEntry[] }
  | { status: "error" };

// Site search. Opens from the header button or Ctrl/Cmd+K. The index (a
// static JSON file built from the content) is fetched the first time the
// dialog opens, then every query is scored in the browser: nothing typed is
// ever sent to a server.
//
// Accessibility: the input is a combobox controlling a listbox, with
// aria-activedescendant for the highlighted result, Up/Down to move, Enter to
// open, Escape to close (Radix Dialog supplies focus trapping and return).
export function SearchPalette() {
  const t = useTranslations("search");
  const tSubjects = useTranslations("syllabus.subjects");
  const tNav = useTranslations("nav");
  // Subjects arrive as slugs; only the three syllabus subjects have a name.
  const subjectLabel = (slug: string) =>
    slug === "informatics" || slug === "physics" || slug === "astronomy" ? tSubjects(slug) : slug;
  const locale = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [state, setState] = useState<LoadState>({ status: "idle" });
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  // The shortcut is shown on the button from `md` up. The modifier depends on
  // the platform, which is only known in the browser, so it is set after mount.
  const [shortcut, setShortcut] = useState<string | null>(null);
  useEffect(() => {
    const platform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform ?? "";
    setShortcut(/mac|iphone|ipad/i.test(platform) ? "⌘K" : "Ctrl K");
  }, []);

  // Ctrl/Cmd+K toggles the palette from anywhere on the site.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const load = useCallback(() => {
    setState((current) => (current.status === "idle" || current.status === "error" ? { status: "loading" } : current));
    fetch(`/api/search-index/${locale}`)
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<SearchEntry[]>;
      })
      .then((entries) => setState({ status: "ready", entries }))
      .catch(() => setState({ status: "error" }));
  }, [locale]);

  useEffect(() => {
    if (open && state.status === "idle") load();
  }, [open, state.status, load]);

  // A new locale means a different index.
  useEffect(() => {
    setState({ status: "idle" });
  }, [locale]);

  const hits = useMemo(
    () => (state.status === "ready" ? searchEntries(state.entries, query) : []),
    [state, query],
  );

  // What the list shows. With a query: the matches, grouped by kind (groups in
  // the order their best match appears). With none: a few suggested places
  // instead of an empty box (a link to the syllabus and the docs, then the
  // newest editorials), so the first thing a visitor sees is somewhere to go.
  type Row = { id: string; title: string; summary: string; href: string; tag: string };
  const { rows, groups } = useMemo(() => {
    const toRow = (entry: SearchEntry): Row => ({
      id: entry.id,
      title: entry.title,
      summary: entry.summary,
      href: entry.href,
      tag: `${t(`kinds.${entry.kind}`)}${entry.subject ? ` · ${subjectLabel(entry.subject)}` : ""}`,
    });
    if (state.status !== "ready") return { rows: [] as Row[], groups: [] as { key: string; label: string; rows: Row[] }[] };
    if (!query.trim()) {
      const newest = state.entries
        .filter((entry) => entry.kind === "editorial" && entry.date)
        .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
        .slice(0, 3)
        .map((entry): Row => ({ ...toRow(entry), tag: t("newest") }));
      const links: Row[] = [
        { id: "nav:syllabus", title: tNav("syllabus"), summary: "", href: "/syllabus", tag: "" },
        { id: "nav:docs", title: tNav("docs"), summary: "", href: "/docs", tag: "" },
      ];
      const all = [...links, ...newest];
      return { rows: all, groups: [{ key: "suggested", label: t("suggested"), rows: all }] };
    }
    const order: string[] = [];
    const byKind = new Map<string, Row[]>();
    for (const { entry } of hits) {
      if (!byKind.has(entry.kind)) {
        byKind.set(entry.kind, []);
        order.push(entry.kind);
      }
      byKind.get(entry.kind)!.push(toRow(entry));
    }
    const grouped = order.map((kind) => ({ key: kind, label: t(`kinds.${kind}` as never), rows: byKind.get(kind)! }));
    return { rows: grouped.flatMap((group) => group.rows), groups: grouped };
    // t and subjectLabel are stable for a locale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, query, hits, locale]);

  // Arrow keys move `active` through a scrolling list (max-h-80); without this
  // the highlighted option can sit out of view below the fold of the list.
  useEffect(() => {
    if (!open || rows.length === 0) return;
    const element = document.getElementById(optionId(active));
    if (element && typeof element.scrollIntoView === "function") {
      element.scrollIntoView({ block: "nearest" });
    }
    // optionId is derived from listId, which is stable for the component's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, open, rows.length]);

  function go(entry: { href: string }) {
    setOpen(false);
    router.push(entry.href);
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((prev) => (rows.length === 0 ? 0 : (prev + 1) % rows.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((prev) => (rows.length === 0 ? 0 : (prev - 1 + rows.length) % rows.length));
    } else if (event.key === "Enter" && rows[active]) {
      event.preventDefault();
      go(rows[active]);
    }
  }

  const trimmed = query.trim();
  const optionId = (index: number) => `${listId}-option-${index}`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("open")}
        aria-keyshortcuts="Control+K Meta+K"
        className="ui-readout inline-flex h-11 w-11 items-center justify-center gap-2 rounded-md border border-border p-2 text-muted-foreground hover:bg-card hover:text-foreground md:w-auto md:px-3"
      >
        <Search className="h-4 w-4" aria-hidden />
        {shortcut ? (
          <kbd aria-hidden="true" className="ui-kbd hidden font-mono text-xs md:inline">
            {shortcut}
          </kbd>
        ) : null}
      </button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setQuery("");
            setActive(0);
          }
        }}
      >
        <DialogContent
          className="top-16 max-w-xl -translate-y-0 p-4 sm:top-24 sm:p-6 [&>button]:right-4 [&>button]:top-[1.3rem] sm:[&>button]:right-5 sm:[&>button]:top-[1.8rem]"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            inputRef.current?.focus();
          }}
        >
          <DialogTitle className="sr-only">{t("title")}</DialogTitle>
          <DialogDescription className="sr-only">{t("description")}</DialogDescription>

          {/* In console the input sits in a recessed field with a "FIND" label
              cell; the label is decoration (aria-hidden) and hidden in classic. */}
          <div className="ui-find">
          <span aria-hidden="true" className="ui-find-label ui-caps hidden ui-show-flex">
            {t("findLabel")}
          </span>
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={rows.length > 0}
            aria-controls={listId}
            aria-activedescendant={rows.length > 0 ? optionId(active) : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKeyDown}
            placeholder={t("placeholder")}
            className="ui-find-input w-full text-ellipsis rounded-md border border-border-strong bg-background px-3 py-2 pr-11 text-base text-foreground placeholder:text-sm sm:placeholder:text-base"
          />
          </div>

          <div id={listId} role="listbox" aria-label={t("results")} className="mt-3 max-h-80 overflow-y-auto">
            {(() => {
              let index = -1;
              return groups.map((group) => (
                <div key={group.key} role="group" aria-labelledby={`${listId}-group-${group.key}`}>
                  <div
                    id={`${listId}-group-${group.key}`}
                    role="presentation"
                    className="label-code px-3 pb-1 pt-2"
                  >
                    {group.label}
                  </div>
                  {group.rows.map((row) => {
                    index += 1;
                    const position = index;
                    return (
                      <div
                        key={row.id}
                        id={optionId(position)}
                        role="option"
                        aria-selected={position === active}
                        onMouseEnter={() => setActive(position)}
                        onClick={() => go(row)}
                        className={["ui-result cursor-pointer rounded-md px-3 py-2", position === active ? "bg-muted" : ""].join(" ")}
                      >
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="font-medium text-foreground">{row.title}</span>
                          {row.tag ? <span className="label-code shrink-0">{row.tag}</span> : null}
                        </span>
                        {row.summary ? (
                          <span className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">{row.summary}</span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ));
            })()}
          </div>

          {/* One polite live region announces the state, not every keystroke. */}
          <p role="status" aria-live="polite" className="mt-2 text-sm text-muted-foreground">
            {state.status === "loading" ? t("loading") : null}
            {state.status === "error" ? t("error") : null}
            {state.status === "ready" && trimmed && hits.length === 0 ? t("noResults", { query: trimmed }) : null}
            {state.status === "ready" && trimmed && hits.length > 0 ? t("resultCount", { count: hits.length }) : null}
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
