"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import type { Editorial } from "#content";

import { isGraphArrayStepperConfig } from "./graph-array-stepper/types";
import { isTrajectorySandboxConfig } from "./trajectory-sandbox/types";
import { isOrbitalSandboxConfig } from "./orbital-sandbox/types";
import { isBlackbodySpectrumComparisonConfig } from "./blackbody-spectrum-comparison/types";
import { isRelativePeriodSandboxConfig } from "./relative-period-sandbox/types";
import { isComposedSceneConfig } from "./composed-scene/types";
import { isProgrammableSceneConfig } from "./programmable-scene/types";
import { hasStage, isCelestialSphereExplorerConfig, isStageId } from "./celestial-sphere-explorer/types";
import { isEarthPrecessionSandboxConfig } from "./earth-precession-sandbox/types";
import { cardClasses, unitClasses } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { NearViewport } from "./shared/near-viewport";
import type { ValuesListener } from "./shared/values-listener";
import { VIZ_PLACEHOLDER_DEFAULT, VIZ_PLACEHOLDER_HEIGHT } from "./placeholder-heights";

// Each engine is its own dynamic import (ssr: false — they're all
// canvas/SVG + browser APIs like ResizeObserver) so an editorial page only
// downloads the one engine it actually uses, never all of them
// ("code-split visualization... bundles per editorial page rather
// than loading them globally").
const GraphArrayStepper = dynamic(
  () => import("./graph-array-stepper").then((m) => m.GraphArrayStepper),
  { ssr: false, loading: () => <VizSkeleton engine="graph-array-stepper" /> },
);
const TrajectorySandbox = dynamic(
  () => import("./trajectory-sandbox").then((m) => m.TrajectorySandbox),
  { ssr: false, loading: () => <VizSkeleton engine="trajectory-sandbox" /> },
);
const OrbitalSandbox = dynamic(
  () => import("./orbital-sandbox").then((m) => m.OrbitalSandbox),
  { ssr: false, loading: () => <VizSkeleton engine="orbital-sandbox" /> },
);
const BlackbodySpectrumComparison = dynamic(
  () =>
    import("./blackbody-spectrum-comparison").then((m) => m.BlackbodySpectrumComparison),
  { ssr: false, loading: () => <VizSkeleton engine="blackbody-spectrum-comparison" /> },
);
const RelativePeriodSandbox = dynamic(
  () => import("./relative-period-sandbox").then((m) => m.RelativePeriodSandbox),
  { ssr: false, loading: () => <VizSkeleton engine="relative-period-sandbox" /> },
);
const ComposedScene = dynamic(
  () => import("./composed-scene").then((m) => m.ComposedScene),
  { ssr: false, loading: () => <VizSkeleton engine="composed-scene" /> },
);
// This dynamic import is what keeps Blockly (a large,
// authoring-only dependency, pulled in transitively by
// components/site/scene-builder/block-editor.tsx) out of every reader-facing
// bundle — ProgrammableScene itself never imports block-editor.tsx, so a
// reader's editorial-page chunk for this engine never reaches it either.
const ProgrammableScene = dynamic(
  () => import("./programmable-scene").then((m) => m.ProgrammableScene),
  { ssr: false, loading: () => <VizSkeleton engine="programmable-scene" /> },
);

// One component serves every placement of the celestial sphere, so all
// placements on a page share this one downloaded chunk.
const CelestialSphereExplorer = dynamic(
  () => import("./celestial-sphere-explorer").then((m) => m.CelestialSphereExplorer),
  { ssr: false, loading: () => <VizSkeleton engine="celestial-sphere-explorer" /> },
);
const EarthPrecessionSandbox = dynamic(
  () => import("./earth-precession-sandbox").then((m) => m.EarthPrecessionSandbox),
  { ssr: false, loading: () => <VizSkeleton engine="earth-precession-sandbox" /> },
);

type VizEditorial = Pick<Editorial, "vizConfig">;


// One bordered card holds the sliders, the canvas and the playback controls,
// so the reader sees a single instrument rather than three loose pieces. The
// error and "missing" states are NOT framed: they are notices, not
// visualizations.
function VizFrame({ engine, children }: { engine: string; children: ReactNode }) {
  return (
    // flex + [&>*]:grow lets a frame be stretched by its parent (the home page's
    // carousel gives every slide the same height); in normal flow the frame is
    // content-sized and these do nothing.
    <div
      data-viz-frame
      className={cn(cardClasses, unitClasses, "ui-ticks ui-viz-frame flex flex-col border-border-strong/40 p-4 shadow-sm sm:p-5 [&>*]:grow")}
    >
      {/* Console style only (hidden in classic): the instrument's nameplate.
          The id is the engine's real discriminant, never a made-up name. */}
      <div aria-hidden="true" className="ui-strip ui-strip-frame ui-strip-viz hidden ui-show-flex">
        <span className="ui-id inline-flex items-center gap-2">
          <i className="ui-led" />
          {engine}
        </span>
      </div>
      {children}
    </div>
  );
}

// `description` is the authored one-sentence result of the visualization. It is
// a visible caption (not hidden text): the canvas itself is opaque to
// crawlers, AI tools and screen readers, and a sighted learner also gets the
// point before they start moving sliders.
export function VizEngine({
  editorial,
  description,
  contentLang,
  stage,
  onValuesChange,
}: {
  editorial: VizEditorial;
  description?: string;
  // Language of the prose written into the configuration (step notes), when it
  // is not the page's language. Only the engines that carry such prose use it.
  contentLang?: string;
  // A placement's stage (`<Interactive stage="horizontal" />`). Only engines
  // with stages read it; the celestial-sphere explorer is the first.
  stage?: string;
  // The playground listens for what the reader changes with the engine's own
  // controls. Engines with nothing to report ignore it.
  onValuesChange?: ValuesListener;
}) {
  const inner = (
    <VizEngineBase editorial={editorial} contentLang={contentLang} stage={stage} onValuesChange={onValuesChange} />
  );
  if (!description || editorial.vizConfig.discriminant === "none") return inner;
  return (
    <figure className="m-0">
      {inner}
      <figcaption className="mt-2 text-sm leading-snug text-foreground/80">{description}</figcaption>
    </figure>
  );
}

function VizEngineBase({
  editorial,
  contentLang,
  stage,
  onValuesChange,
}: {
  editorial: VizEditorial;
  contentLang?: string;
  stage?: string;
  onValuesChange?: ValuesListener;
}) {
  const { discriminant, value } = editorial.vizConfig;
  switch (discriminant) {
    case "graph-array-stepper":
      if (!isGraphArrayStepperConfig(value)) {
        return <VizConfigError engine={discriminant} />;
      }
      return (
        <VizFrame engine={discriminant}>
          <GraphArrayStepper config={value} noteLang={contentLang} />
        </VizFrame>
      );

    case "trajectory-sandbox":
      if (!isTrajectorySandboxConfig(value)) {
        return <VizConfigError engine={discriminant} />;
      }
      return (
        <VizFrame engine={discriminant}>
          <TrajectorySandbox config={value} onValuesChange={onValuesChange} />
        </VizFrame>
      );

    case "orbital-sandbox":
      if (!isOrbitalSandboxConfig(value)) {
        return <VizConfigError engine={discriminant} />;
      }
      return (
        <VizFrame engine={discriminant}>
          <OrbitalSandbox config={value} onValuesChange={onValuesChange} />
        </VizFrame>
      );

    case "blackbody-spectrum-comparison":
      if (!isBlackbodySpectrumComparisonConfig(value)) {
        return <VizConfigError engine={discriminant} />;
      }
      return (
        <VizFrame engine={discriminant}>
          <BlackbodySpectrumComparison config={value} onValuesChange={onValuesChange} />
        </VizFrame>
      );

    case "relative-period-sandbox":
      if (!isRelativePeriodSandboxConfig(value)) {
        return <VizConfigError engine={discriminant} />;
      }
      return (
        <VizFrame engine={discriminant}>
          <RelativePeriodSandbox config={value} onValuesChange={onValuesChange} />
        </VizFrame>
      );

    case "composed-scene":
      if (!isComposedSceneConfig(value)) {
        return <VizConfigError engine={discriminant} />;
      }
      return (
        <VizFrame engine={discriminant}>
          <ComposedScene config={value} />
        </VizFrame>
      );

    case "programmable-scene":
      if (!isProgrammableSceneConfig(value)) {
        return <VizConfigError engine={discriminant} />;
      }
      return (
        <VizFrame engine={discriminant}>
          <ProgrammableScene config={value} />
        </VizFrame>
      );

    case "celestial-sphere-explorer":
      if (!isCelestialSphereExplorerConfig(value)) {
        return <VizConfigError engine={discriminant} />;
      }
      // A stage the config does not offer is an authoring error, shown as one
      // rather than silently falling back to another stage.
      const placement = stage === undefined ? undefined : isStageId(stage) && hasStage(value, stage) ? stage : null;
      if (placement === null) return <VizStageError stage={stage as string} />;
      return (
        <VizFrame engine={discriminant}>
          <NearViewport placeholderClassName="h-96">
            <CelestialSphereExplorer config={value} stage={placement} onValuesChange={onValuesChange} />
          </NearViewport>
        </VizFrame>
      );

    case "earth-precession-sandbox":
      if (!isEarthPrecessionSandboxConfig(value)) {
        return <VizConfigError engine={discriminant} />;
      }
      return (
        <VizFrame engine={discriminant}>
          <EarthPrecessionSandbox config={value} onValuesChange={onValuesChange} />
        </VizFrame>
      );

    case "none":
    default:
      return <VizMissing />;
  }
}

function VizSkeleton({ engine }: { engine?: string }) {
  const t = useTranslations("viz");
  // The engines are client-only (ssr: false), so this placeholder is all the
  // server renders — and all a screen reader finds until the chunk arrives.
  return (
    <div
      role="status"
      aria-busy="true"
      className={`flex w-full animate-pulse motion-reduce:animate-none items-center justify-center rounded-md border border-border bg-muted ${
        (engine && VIZ_PLACEHOLDER_HEIGHT[engine]) || VIZ_PLACEHOLDER_DEFAULT
      }`}
    >
      <span className="sr-only">{t("loading")}</span>
    </div>
  );
}

// Schema/UI conflict (see velite.config.ts) — an editorial with no
// usable visualization is treated as a flagged content error, not hidden.
function VizMissing() {
  const t = useTranslations("editorial");
  return (
    <div className="rounded-md border border-dashed border-cherenkov-pink-pastel bg-cherenkov-pink/20 p-4 text-sm text-foreground/80">
      {t("vizMissing")}
    </div>
  );
}

function VizStageError({ stage }: { stage: string }) {
  const t = useTranslations("materials");
  return (
    <div className="rounded-md border border-dashed border-danger-border bg-danger-bg p-4 text-sm text-danger">
      {t("vizStageError", { stage })}
    </div>
  );
}

function VizConfigError({ engine }: { engine: string }) {
  const t = useTranslations("editorial");
  return (
    <div className="rounded-md border border-dashed border-danger-border bg-danger-bg p-4 text-sm text-danger">
      {t("vizConfigError", { engine })}
    </div>
  );
}
