import type { BankEngine } from "@/lib/viz-bank";
import { blackbodySpec } from "./specs/blackbody-spectrum-comparison";
import { celestialSphereSpec } from "./specs/celestial-sphere-explorer";
import { earthPrecessionSpec } from "./specs/earth-precession-sandbox";
import { graphArrayStepperSpec } from "./specs/graph-array-stepper";
import { orbitalSpec } from "./specs/orbital-sandbox";
import { relativePeriodSpec } from "./specs/relative-period-sandbox";
import { trajectorySpec } from "./specs/trajectory-sandbox";
import type { PlaygroundSpec } from "./types";

// One spec per engine a student can configure. An engine with no spec here is
// shown with the setups from the published pages only (the playground says so),
// never with an editor that could produce a broken picture.
//
// Imports only each engine's types module (constants and guard), never the
// engine component, so nothing here pulls a visualization into a bundle.
export const PLAYGROUND_SPECS: Partial<Record<BankEngine, PlaygroundSpec>> = {
  "blackbody-spectrum-comparison": blackbodySpec,
  "celestial-sphere-explorer": celestialSphereSpec,
  "earth-precession-sandbox": earthPrecessionSpec,
  "graph-array-stepper": graphArrayStepperSpec,
  "orbital-sandbox": orbitalSpec,
  "relative-period-sandbox": relativePeriodSpec,
  "trajectory-sandbox": trajectorySpec,
};

export function getPlaygroundSpec(engine: string): PlaygroundSpec | undefined {
  return (PLAYGROUND_SPECS as Record<string, PlaygroundSpec | undefined>)[engine];
}
