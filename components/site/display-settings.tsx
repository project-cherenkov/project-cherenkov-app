"use client";

import { useTranslations } from "next-intl";

import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { InterfaceStyleSetting } from "@/components/site/interface-style-setting";

/** The footer's "Display settings" link: opens a small dialog with the same setting as the account page. */
export function DisplaySettingsButton({ className }: { className?: string }) {
  const t = useTranslations("displaySettings");
  return (
    <Dialog>
      <DialogTrigger className={className}>{t("footerLink")}</DialogTrigger>
      <DialogContent>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
        <InterfaceStyleSetting className="mt-4" />
      </DialogContent>
    </Dialog>
  );
}
