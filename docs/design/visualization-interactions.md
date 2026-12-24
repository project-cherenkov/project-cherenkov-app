# Project Cherenkov visualizations: what we learned from Brilliant, and what was built

> Moved from docs/viz-interaction-improvements.md on 2026-11-08. Reorganised on 2026-12-12 after every recommendation was implemented; the original review is summarised in sections 1 and 3.

Audience: contributors (human or AI agent) who work on the viz engines in `components/viz/`.
Originally written 7 November 2026 from a read of the repo and public information about Brilliant.org. The recommendations were implemented the same day.

How to read this: section 1 is the whole story. Section 2 is what Brilliant does. Section 3 is how the engines work now. Section 4 describes what was built, with behaviour and rules. Section 5 lists what is not done. Section 6 lists what not to do. Section 7 lists sources and how far to trust each.

Labels used throughout (same convention as `docs/product/planner-context-transfer.md`):
- [USER-DECIDED]: the project owner said this explicitly. Do not change without asking.
- [OBSERVED]: read directly in the repo or on a public page.
- [RESEARCHED]: taken from a published source listed in section 7.
- [PROPOSED]: a choice made without user testing. Treat as a starting point.
- [UNVERIFIED]: believed likely but not confirmed. Do not build on it without checking.

---

## 1. Summary

[USER-DECIDED] Goal: learn from Brilliant's visualizations to improve Cherenkov's.

The key finding: Cherenkov's engine architecture was already close to what Brilliant describes. Both use declarative, validated configs so that no configuration can produce a broken scene. The gap was not the engine. It was how the reader interacts with it. Three differences mattered, and each now has an answer:

| Gap found | What was built | Section |
|---|---|---|
| Readers could only use sliders and playback; no direct manipulation | A draggable launch-angle handle in `trajectory-sandbox` | 4.2 |
| Scenes explained but never asked; no predict, act, check loop | An optional `challenge` field in `trajectory-sandbox` | 4.3 |
| Composed-scene steps snapped from one state to the next | Numeric params glide between adjacent steps | 4.1 |

Two cleanups went with them: a text alternative for composed scenes, and a shared canvas-sizing helper used by every canvas engine (4.4).

[USER-DECIDED] These four changes were implemented together. That also lifted an earlier constraint that existing engines' config shapes and type guards stay unchanged, which had applied to the composed-scene work only.

Do not copy Brilliant's technology stack. Section 6 explains why.

---

## 2. What Brilliant does

### 2.1 Confirmed from primary sources [RESEARCHED]

- Brilliant's interactives are driven by game-specific APIs designed for both human experts and LLMs, where every possible configuration is guaranteed to be correct, solvable and meaningful. (Brilliant job posting, section 7.)
- Authors design the game, the progression and the "aha moment". AI only handles technical implementation, and every generated problem goes through human review for design and correctness. (Brilliant blog, section 7.)
- Their stated philosophy is that understanding should come from doing, not reading, with the Super Mario "fall into the pit and learn" loop as the model. (Brilliant blog.)
- Per the interactives engineer job posting, the role works with Elm, JavaScript, TypeScript, HTML, CSS and SVG. Elm is described as helpful experience rather than a hard requirement.
- Rive's own case study says Brilliant uses Rive for day streaks and color-coded learning paths, including path nodes and connecting lines.

### 2.2 Observed on the public site [OBSERVED]

A scrape of the public course page `brilliant.org/courses/pre-algebra/` showed:
- A Next.js app (`/_next/static/` chunks).
- A Rive WebAssembly runtime and a `.riv` file named `koji-gameboard` preloaded.
- Panda CSS atomic class names.
- Heavy inline SVG.
- A `data-reduced-motion` attribute on `<html>`.

### 2.3 Not verified [UNVERIFIED]

Lesson pages are behind a login. The actual interactive runtime was not inspected. That Brilliant's lesson interactives are Elm-driven SVG is inferred from the job posting, not seen in shipped code. To check it, open a lesson with a free account and look at the Network and Elements panels in DevTools.

---

## 3. How the engines work now [OBSERVED]

### 3.1 Architecture

`components/viz/viz-engine.tsx` dispatches on `vizConfig.discriminant` to one of six engines. Each is loaded with `next/dynamic` and `ssr: false`, so an editorial page only downloads the engine it uses. Each engine has a type guard that rejects an invalid config before render (`isGraphArrayStepperConfig`, `isTrajectorySandboxConfig`, `isOrbitalSandboxConfig`, `isComposedSceneConfig`, `isProgrammableSceneConfig`, plus those for the blackbody, relative-period and celestial-sphere engines). The `vizConfig.value` field in `velite.config.ts` is `s.record(s.string(), s.unknown())`, so the schema itself is open and validation happens in the guards.

| Engine | Renders with | Interaction |
|---|---|---|
| `graph-array-stepper` | SVG | Playback controls |
| `trajectory-sandbox` | Canvas 2D | Two sliders (speed, angle), a draggable launch handle, playback, and an optional challenge |
| `orbital-sandbox` | Canvas 2D for the orbit, SVG for the light curve | Sliders + playback (rAF loop) |
| `blackbody-spectrum-comparison` | Canvas 2D | Law choice, temperature slider, wavelength cursor |
| `relative-period-sandbox` | Canvas 2D | Mode and period sliders, playback |
| `celestial-sphere-explorer` | Canvas 2D | View tabs, sliders, camera drag, sidereal-time playback |
| `earth-precession-sandbox` | Canvas 2D | Time slider, tropical-sign toggle (editorial), reset |
| `composed-scene` | Canvas 2D via a template registry | Sliders/toggles bound to params, timeline steps (with a glide between adjacent steps) + playback |
| `programmable-scene` | Same canvas renderer, driven by a bounded Blockly-authored interpreter | Controls read by the program |

`setupCanvasForDpr` (`components/viz/shared/canvas-dpr.ts`) sizes the canvas buffer for every canvas engine.

An engine reads its config as starting values only. On the public engine pages it reports what the reader changes with its own controls through the optional `onValuesChange` prop (`components/viz/shared/values-listener.ts`), from event handlers and never on mount. A "reset" control goes back to the config the engine mounted with. Added 2026-12-23.

### 3.2 Strengths worth keeping

- Closed template registry (`composed-scene/element-templates.ts`): every param is a bounded number, boolean, select or short text. No freeform expressions.
- Hard caps: `MAX_ELEMENTS = 12`, `MAX_STEPS = 20`, `MAX_REPEAT = 64`, `OPERATION_BUDGET = 5000`.
- `resolveElementParams` in `render-elements.ts` is a pure function with clear precedence: base params, then step overrides, then live control values. Base params are never mutated.
- `PlaybackControls` is shared across engines so the control surface feels consistent.
- Numeric readouts next to the canvas (range, max height) and a legend that stays in the layout to avoid height jumps at 45 degrees.
- A scene builder (Keystatic + Blockly) reuses `ComposedScene` unmodified as its live preview.

This is the same property Brilliant calls out in section 2.1. Do not weaken the guards when changing the engines.

### 3.3 Brilliant against Cherenkov

| Brilliant behavior | Cherenkov |
|---|---|
| Learner acts on the object itself (drag, place, connect) [RESEARCHED: "learn by doing"] | `trajectory-sandbox` has a draggable launch handle (4.2). The other engines still use sliders and playback. |
| Problem first: the learner is asked something and gets feedback [RESEARCHED] | `trajectory-sandbox` supports an optional challenge (4.3). Composed-scene steps carry a `note` (markdown + KaTeX) but no question or check. |
| Motion communicates change (Rive for UI, SVG/CSS for interactives) [RESEARCHED/OBSERVED] | Composed-scene steps glide when the reader moves one step (4.1). Autoplay is still a `setTimeout` per step (`STEP_INTERVAL_MS = 900`). |
| Interactives are DOM/SVG, so hit-testing, focus and pointer events come free [RESEARCHED] | Mixed: `graph-array-stepper` is SVG; the orbit, trajectory and composed scenes are Canvas 2D. On canvas, hit-testing and focus are hand-rolled, which is why the launch handle is a DOM element over the canvas (4.2). |

Caveat: the original review judged code and config, not visual output. Look and feel (spacing, color, pacing) was not assessed.

---

## 4. What was built

Implementation rule for changes to the engines: deliver changes as unified diffs against the repo, keep `pnpm test` (vitest) green, and add strings to both locales (`messages/`; `messages-parity.test.ts` enforces parity).

### 4.1 Glide between steps in `composed-scene`

When the reader moves from step N to step N+1, numeric params glide to their new values instead of snapping. No schema change and no new UI.

How it works:
- `interpolateStepOverrides(elements, fromStep, toStep, t)` in `composed-scene/render-elements.ts` is a pure function. For each element it takes `from = {...base, ...fromStep.overrides[id]}` and `to = {...base, ...toStep.overrides[id]}`, over the union of both steps' override keys.
- Numbers: linear interpolation with an ease-in-out curve applied to `t` (`easeInOut`). Booleans, strings and selects switch at `t >= 0.5`.
- It returns a synthetic `SceneStep` that is passed to `renderElements` as `currentStep`. Control values keep their higher precedence.
- `ComposedScene` (`goToStep` and the glide loop in `composed-scene/index.tsx`) runs a short `requestAnimationFrame` animation (about 400 ms, shorter than `STEP_INTERVAL_MS`) whenever the step changes by exactly 1.

Rules:
- At `t = 0` the output equals the previous step's resolved params. At `t = 1` it equals the next step's.
- Interpolated numbers always stay inside the template's declared `min`/`max`.
- Base params are never mutated.
- Autoplay still advances on its timer and does not skip steps.
- `programmable-scene` is unaffected.

Choices made [PROPOSED, not validated with users]:
- A click during a glide restarts from the state on screen, not from the previous step.
- Reset, a new config, a scrub, a move of more than one step and `prefers-reduced-motion` all snap.
- Dragging the scrubber snaps, because it fires one change per notch and should follow the pointer. Only the step buttons and autoplay glide.

### 4.2 Draggable launch handle in `trajectory-sandbox`

The reader can aim by dragging. The angle slider stays as the accessible fallback, and the two stay in sync.

Design constraints from the code:
- The drawing scale in `trajectory-sandbox/index.tsx` refits whenever range or peak changes, so a handle placed at the arc's end would jitter under the pointer. The handle sits at a fixed radius from the launch origin, along the launch direction. The origin is `(PADDING_PX, CANVAS_HEIGHT - PADDING_PX)` in CSS pixels and does not depend on the scale. The angle is `atan2` of the pointer relative to that origin.
- There is no pointer handling on the whole canvas. On phones, `touch-action: none` over a full-width canvas would trap page scrolling. The handle is a small DOM element (`role="slider"`) positioned over the canvas, with `touch-action: none` on the handle only.

How it works:
- Geometry lives in `trajectory-sandbox/launch-handle.ts` (pure functions); the handle element is in `trajectory-sandbox/index.tsx`.
- `onPointerDown` calls `setPointerCapture`; `onPointerMove` computes the angle and clamps it to `config.angleRange ?? [5, 85]`; release on `onPointerUp`.
- Keyboard: `aria-valuemin`, `aria-valuemax`, `aria-valuenow` and `aria-label`. Arrow keys move 1 degree, Shift+arrow 5, Home/End jump to the bounds.
- Angle only, snapped to the slider's grid. Speed stays on its slider.
- It reuses the existing effect that resets `simTime` and stops playback when the angle changes.

### 4.3 Optional `challenge` field: predict, act, check

A sandbox becomes a problem. Implemented in `trajectory-sandbox` only (type, guard and solvability check in `trajectory-sandbox/types.ts`; target, verdict and hint in `trajectory-sandbox/index.tsx`).

Shape (additive and optional):

    challenge?: {
      prompt: string;           // markdown + KaTeX, rendered with MarkdownText
      target: { rangeM: number; toleranceM: number };
      hint?: string;
      successNote?: string;
    }

Behavior:
- The target appears on the ground line, including its tolerance band. The reader sets angle and speed and launches with the existing Play button.
- When the flight ends, the engine checks `|landingX - target.rangeM| <= toleranceM` and shows success or "try again", with how far short or long the landing was. The verdict clears when speed or angle changes.
- After missed launches, the hint appears (attempts are counted in local component state only) and stays visible until the reader hits the target.
- The drawing scale includes the target so it is never clipped.
- An attempt is a flight that runs to its end after Play was pressed from t = 0. Scrubbing or stepping to the end does not count, and neither does pressing Play when the marker is already parked at the landing. Reset then Play counts again.

Guard rules (this carries over Brilliant's "guaranteed solvable" principle):
- `toleranceM > 0` and `rangeM > 0`, both finite.
- The challenge must be solvable within `speedRange` and `angleRange`: using range = v^2 * sin(2 * theta) / g, some allowed (speed, angle) pair must land within tolerance. The config is rejected otherwise, so a published editorial can never contain an impossible challenge.
- Solvability is checked on the slider grid (whole 1 m/s and 1 degree steps starting from each range's minimum), not on the continuous range, because the sliders and the handle snap to those steps. A speed range wider than 5000 steps is rejected rather than searched.

`vizConfig.value` stays `s.record(s.string(), s.unknown())`, so no velite schema change was needed.

### 4.4 Cleanups

- Composed scenes expose the current step note to assistive tech: `aria-describedby` on the canvas points at the note element (`composed-scene/index.tsx`).
- `trajectory-sandbox` and `orbital-sandbox` now call `setupCanvasForDpr` instead of inlining the same logic. The helper's header comment (`shared/canvas-dpr.ts`) records the history.
- The rAF loops call `setState` every frame. This is fine at the current scale. Do not optimize without a measured problem.

---

## 5. Not done, and ideas for later

- Challenges in `composed-scene`: not done. A target-and-tolerance check there would need a template for the target.
- Keystatic authoring of `challenge`: not done. Keystatic's reader rejects an editorial whose `vizConfig.value` contains `challenge` ("Invalid data"), the same class of limit as the programmable-scene fixture, so a challenge is authored in the file. Supporting it in the form needs an optional conditional field plus a normalisation step, and is a separate change.
- Attempt tracking is local component state only. If it should feed the planner/progress system later, that is a new decision.
- `blindAim` idea: in a challenge, the dashed full-flight preview and the "range" readout both show where the launch will land, so a reader can line the arc up with the target without predicting anything. A `blindAim` option that hides them until the first launch would restore the predict step.

---

## 6. What not to do

- Do not adopt Elm, or write a custom game engine to mirror Brilliant. The valuable property (validated, bounded configs) already exists here. A five-person Next.js project gains little from a second language.
- Do not rewrite the engines from canvas to SVG. `ElementTemplate.render` takes a `CanvasRenderingContext2D`, so SVG would mean a second render path for every template. If a scene needs draggable objects, use the DOM-overlay-handle pattern from 4.2 instead. Revisit SVG only if many draggable objects are needed in one scene.
- Do not add Rive now. It could suit progress or streak animations later, but nothing in the viz engines needs it.
- Do not loosen guards or raise caps (`MAX_ELEMENTS`, `MAX_STEPS`, `OPERATION_BUDGET`) to make a new feature easier.
- Do not use an LLM to explain concepts to readers. Brilliant's own blog says they stayed away from tutoring chatbots and use AI to build games under human review. Their approach is a reference, not a requirement.

---

## 7. Sources and how far to trust them

| Source | Used for | Trust |
|---|---|---|
| Brilliant job posting, "Software Engineer (Interactives)", `jobs.lever.co/brilliant/2e86ce40-3c7e-4924-b3cb-bfe74b492353` | APIs guaranteeing solvable configs; Elm/JS/TS/HTML/CSS/SVG | High for what Brilliant says it hires for; says nothing about what ships in every lesson |
| Brilliant blog, "Hand-crafted, machine-made: How we make learning games with AI", `blog.brilliant.org/hand-crafted-machine-made/` | Game engine, authors in control, human review, learning philosophy | High (first party); marketing-flavored |
| Rive blog, "How Brilliant.org motivates learners with animations" (May 2024), `rive.app/blog/how-brilliant-org-motivates-learners-with-rive-animations` | Rive used for streaks and paths | Medium (vendor case study) |
| Scrape of `brilliant.org/courses/pre-algebra/` | Next.js, Rive runtime, Panda CSS, SVG, reduced-motion attribute | High for the public page only; lessons not inspected |
| Cherenkov repo, read in November 2026 | All [OBSERVED] statements about Cherenkov | High for the files read: `viz-engine.tsx`, `composed-scene/*`, `trajectory-sandbox/*`, `programmable-scene/interpreter.ts` (header), `orbital-sandbox/physics-functions.ts` (head), `playback-controls.tsx`, `velite.config.ts` (viz fields). Other files were not reviewed. |
