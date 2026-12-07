"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FileDown } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  PRINT_DOC_ATTRIBUTE,
  endPrintSession,
  freezeForPrint,
  prepareForPrint,
} from "@/lib/pdf-export";

// "Download PDF" for an editorial or a material (lib/pdf-export.ts explains the
// method). The button sits inside the <article> it exports.
//
// It also listens for `beforeprint`, so Ctrl+P and the browser's own Print menu
// produce the same PDF as the button: the page is already styled for print by
// CSS, and the visualization is frozen at that moment. What only the button
// adds is the wait for the light-theme redraw and for any visualization that
// was not yet on screen.
export function PdfDownloadButton({
  documentTitle,
  className,
}: {
  /** Becomes the document title while printing, which browsers use as the PDF's file name. */
  documentTitle: string;
  className?: string;
}) {
  const t = useTranslations("pdfExport");
  const hintId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const root = () => buttonRef.current?.closest("article") ?? document.body;
    const html = document.documentElement;
    html.setAttribute(PRINT_DOC_ATTRIBUTE, "");

    const beforePrint = () => freezeForPrint(root(), documentTitle);
    const afterPrint = () => {
      endPrintSession();
      setBusy(false);
    };
    // Safari can report the end of printing only through the media query.
    const printQuery = window.matchMedia?.("print");
    const onQueryChange = (event: MediaQueryListEvent) => {
      if (!event.matches) afterPrint();
    };

    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    printQuery?.addEventListener?.("change", onQueryChange);
    return () => {
      window.removeEventListener("beforeprint", beforePrint);
      window.removeEventListener("afterprint", afterPrint);
      printQuery?.removeEventListener?.("change", onQueryChange);
      endPrintSession();
      html.removeAttribute(PRINT_DOC_ATTRIBUTE);
    };
  }, [documentTitle]);

  async function download() {
    const root = buttonRef.current?.closest("article") ?? document.body;
    setBusy(true);
    try {
      await prepareForPrint(root, documentTitle);
      // Blocks until the print dialog closes in most browsers; `afterprint`
      // then restores the page.
      window.print();
    } catch {
      endPrintSession();
      setBusy(false);
    }
  }

  return (
    <div className={`print:hidden ${className ?? ""}`}>
      <Button
        ref={buttonRef}
        type="button"
        variant="outline"
        size="sm"
        loading={busy}
        onClick={download}
        aria-describedby={hintId}
        title={t("hint")}
      >
        {!busy && <FileDown aria-hidden className="h-4 w-4" />}
        {busy ? t("preparing") : t("download")}
      </Button>
      <span id={hintId} className="sr-only">
        {t("hint")}
      </span>
    </div>
  );
}
