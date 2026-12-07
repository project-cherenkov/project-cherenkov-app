import { useTranslations } from "next-intl";

// Print-only lines for the exported PDF: where the page came from at the top,
// and what a static copy cannot do at the end. Hidden on screen. The address is
// the canonical one, so a PDF passed around still points back at the live page,
// where the visualization works.
export function PrintHeader({ url }: { url: string }) {
  const t = useTranslations("pdfExport");
  const tSite = useTranslations("site");
  return (
    <p className="mb-4 hidden border-b border-border pb-2 font-mono text-xs text-muted-foreground print:block">
      {tSite("name")} · {t("source", { url })}
    </p>
  );
}

export function PrintFooter({ hasVisualization }: { hasVisualization: boolean }) {
  const t = useTranslations("pdfExport");
  if (!hasVisualization) return null;
  return (
    <p className="mt-8 hidden border-t border-border pt-2 text-xs text-muted-foreground print:block">
      {t("staticNote")}
    </p>
  );
}
