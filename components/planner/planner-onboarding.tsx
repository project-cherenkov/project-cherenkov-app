"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { PageShell } from "@/components/ui/page-shell";
import { Stepper } from "@/components/ui/stepper";
import { SettingsForm } from "./settings-form";
import { SelfRatingForm } from "./self-rating-form";
import type { PlannerPageData } from "@/lib/plan-view";
import { cardClasses } from "@/components/ui/card";

type Data = Exclude<PlannerPageData, { state: "plan" }>;

// Two-step onboarding: (1) what are you preparing for, (2) rate each topic.
// Submitting step 2 saves the ratings and generates the plan.
export function PlannerOnboarding({ data }: { data: Data }) {
  const t = useTranslations("planner.onboarding");
  const router = useRouter();

  return (
    <PageShell width="app" className="space-y-8 py-10">
      <header>
        <h1 className="text-3xl font-bold text-foreground">{t("title")}</h1>
        <Stepper
          className="mt-4 max-w-xs"
          current={data.state === "needs_settings" ? 1 : 2}
          total={2}
          label={(current, total) => t("stepLabel", { current, total })}
          steps={[t("step1Name"), t("step2Name")]}
        />
      </header>

      {data.state === "needs_settings" ? (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-foreground">{t("step1")}</h2>
          <p className="text-sm text-foreground/75">{t("step1Body")}</p>
          <SettingsForm initial={null} submitLabel={t("continue")} onSaved={() => router.refresh()} />
        </section>
      ) : (
        <>
          <section className="space-y-3">
            <details className={`ui-details ${cardClasses}`}>
              <summary className="ui-summary min-h-11 cursor-pointer px-4 py-3 text-sm font-medium text-foreground">{t("changeSettings")}</summary>
              <div className="px-4 pb-4">
                <SettingsForm initial={data.settings} submitLabel={t("saveSettings")} onSaved={() => router.refresh()} />
              </div>
            </details>
          </section>
          <section className="space-y-3">
            <h2 className="text-xl font-semibold text-foreground">{t("step2")}</h2>
            <p className="text-sm text-foreground/75">{t("step2Body")}</p>
            {data.topicsMissing ? (
              <p role="alert" className="text-sm text-danger">{t("topicsMissing")}</p>
            ) : (
              <SelfRatingForm topics={data.topics} submitLabel={t("generate")} onDone={() => router.refresh()} />
            )}
          </section>
        </>
      )}
    </PageShell>
  );
}
