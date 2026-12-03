"use client";

import { useMemo, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { Material } from "#content";

import { usesMarker } from "@/components/mdx-marker";
import { useMDXComponent } from "@/components/use-mdx-component";
import { VizEngine } from "@/components/viz/viz-engine";

// Renders a material's compiled MDX body. A visualization is OPTIONAL for a
// material (R1), unlike an editorial, where a missing one is flagged as a
// content error. So:
//  - vizConfig "none": nothing is rendered for the visualization, and a stray
//    <Interactive /> in the body renders nothing;
//  - configured and <Interactive /> placed: the engine renders there;
//  - <Interactive stage="..." /> may appear several times, each a separate
//    instance with its own state; an engine with stages (the celestial sphere
//    explorer) uses the attribute to pick its preset, and a bare tag means the
//    engine's default mode (its stage switcher);
//  - configured but the tag forgotten: the engine renders above the body with
//    a notice, mirroring EditorialMDX, rather than silently dropping it.
// Engines are code-split inside VizEngine, so a material without a
// visualization downloads none of them.
export function MaterialMDX({
  code,
  vizConfig,
  contentLang,
}: {
  code: string;
  vizConfig: Material["vizConfig"];
  /** Language of the step notes, when it is not the page's. */
  contentLang?: string;
}) {
  const t = useTranslations("materials");
  const Component = useMDXComponent(code);

  return useMemo(() => {
    const hasViz = vizConfig.discriminant !== "none";

    // `stage` is a string literal in the MDX. Anything else is passed on as
    // text so the engine reports it as an unknown stage instead of ignoring it.
    function Interactive(props: { stage?: unknown }) {
      if (!hasViz) return null;
      const stage = props.stage === undefined ? undefined : String(props.stage);
      return (
        <div className="not-prose my-8">
          <VizEngine editorial={{ vizConfig }} stage={stage} contentLang={contentLang} />
        </div>
      );
    }

    const tree = Component({ components: { Interactive } }) as ReactNode;
    const embedsInteractive = usesMarker(tree, Interactive);

    return (
      <>
        {hasViz && !embedsInteractive && (
          <div className="not-prose my-8">
            <p className="label-code mb-2 text-warning">{t("vizFallbackNotice")}</p>
            <VizEngine editorial={{ vizConfig }} contentLang={contentLang} />
          </div>
        )}
        {tree}
      </>
    );
  }, [Component, vizConfig, contentLang, t]);
}
