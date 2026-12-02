// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";

import { EmptyState } from "./empty-state";
import { Field } from "./field";
import { Input } from "./input";
import { PageShell, pageWidths } from "./page-shell";
import { Progress } from "./progress";
import { Stepper } from "./stepper";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function render(node: React.ReactNode) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return {
    host,
    cleanup() {
      act(() => root.unmount());
      host.remove();
    },
  };
}

describe("Field", () => {
  it("ties label, hint and error to the control", () => {
    const { host, cleanup } = render(
      <Field label="Password" hint="At least 8 characters." error="Too short.">
        {(control) => <Input {...control} />}
      </Field>,
    );
    const input = host.querySelector("input")!;
    const label = host.querySelector("label")!;
    expect(label.htmlFor).toBe(input.id);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const [hintId = "", errorId = "", ...rest] = input.getAttribute("aria-describedby")!.split(" ");
    expect(rest).toHaveLength(0);
    expect(host.querySelector(`#${CSS.escape(hintId)}`)!.textContent).toBe("At least 8 characters.");
    const error = host.querySelector(`#${CSS.escape(errorId)}`)!;
    expect(error.textContent).toBe("Too short.");
    expect(error.getAttribute("role")).toBe("alert");
    cleanup();
  });

  it("leaves the control valid and undescribed when there is nothing to say", () => {
    const { host, cleanup } = render(<Field label="Name">{(control) => <Input {...control} />}</Field>);
    const input = host.querySelector("input")!;
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(input.hasAttribute("aria-describedby")).toBe(false);
    cleanup();
  });

  it("does not announce an error that was already there at load", () => {
    const { host, cleanup } = render(
      <Field label="Name" error="Required." announceError={false}>
        {(control) => <Input {...control} />}
      </Field>,
    );
    expect(host.querySelector("p[role]")).toBeNull();
    cleanup();
  });
});

describe("Progress", () => {
  it("exposes the value as text and clamps it", () => {
    const { host, cleanup } = render(<Progress value={150} max={100} label="Topics rated" valueText="100 of 100" />);
    const meter = host.querySelector('[role="meter"]')!;
    expect(meter.getAttribute("aria-valuenow")).toBe("100");
    expect(meter.getAttribute("aria-valuetext")).toBe("100 of 100");
    expect(meter.getAttribute("aria-label")).toBe("Topics rated");
    cleanup();
  });

  it("survives a zero maximum", () => {
    const { host, cleanup } = render(<Progress value={0} max={0} label="Empty" />);
    expect(host.querySelector('[role="meter"]')!.getAttribute("aria-valuemax")).toBe("1");
    cleanup();
  });
});

describe("Stepper", () => {
  it("states the position as text and marks the current step", () => {
    const { host, cleanup } = render(
      <Stepper current={2} total={3} label={(c, t) => `Step ${c} of ${t}`} steps={["Subject", "Ratings", "Plan"]} />,
    );
    expect(host.textContent).toContain("Step 2 of 3");
    const current = host.querySelector('[aria-current="step"]')!;
    expect(current.textContent).toBe("Ratings");
    cleanup();
  });
});

describe("EmptyState and PageShell", () => {
  it("renders a sentence and one action", () => {
    const { host, cleanup } = render(<EmptyState action={<button type="button">Start</button>}>Nothing yet.</EmptyState>);
    expect(host.textContent).toContain("Nothing yet.");
    expect(host.querySelector("button")!.textContent).toBe("Start");
    cleanup();
  });

  it("maps its width names onto one vocabulary", () => {
    expect(pageWidths).toEqual({ prose: "max-w-3xl", app: "max-w-4xl", wide: "max-w-5xl" });
    const { host, cleanup } = render(<PageShell width="app">x</PageShell>);
    expect(host.firstElementChild!.className).toContain("max-w-4xl");
    cleanup();
  });
});

import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { Skeleton } from "./skeleton";
import { Switch } from "./switch";
import { Textarea } from "./textarea";

describe("Button states", () => {
  it("loading disables the button, sets aria-busy and keeps the label", () => {
    const { host, cleanup } = render(<Button loading>Save</Button>);
    const button = host.querySelector("button")!;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.textContent).toBe("Save");
    cleanup();
  });

  it("is not busy by default, and a destructive variant exists", () => {
    const { host, cleanup } = render(<Button variant="destructive">Delete</Button>);
    const button = host.querySelector("button")!;
    expect(button.hasAttribute("aria-busy")).toBe(false);
    expect(button.className).toContain("border-danger");
    cleanup();
  });
});

describe("Switch, Checkbox, Textarea, Skeleton", () => {
  it("a switch is a role=switch button that reports and flips its state", () => {
    let value = false;
    const { host, cleanup } = render(<Switch checked={value} onCheckedChange={(next) => (value = next)} aria-label="Alerts" />);
    const control = host.querySelector('[role="switch"]') as HTMLButtonElement;
    expect(control.getAttribute("aria-checked")).toBe("false");
    act(() => control.click());
    expect(value).toBe(true);
    cleanup();
  });

  it("a checkbox is a native checkbox inside its label", () => {
    const { host, cleanup } = render(<Checkbox>Remember me</Checkbox>);
    const input = host.querySelector("input")!;
    expect(input.type).toBe("checkbox");
    expect(input.closest("label")!.textContent).toBe("Remember me");
    cleanup();
  });

  it("a textarea shares the control look and takes the invalid attribute", () => {
    const { host, cleanup } = render(<Textarea aria-invalid />);
    const area = host.querySelector("textarea")!;
    expect(area.className).toContain("border-border-strong");
    expect(area.getAttribute("aria-invalid")).toBe("true");
    cleanup();
  });

  it("a skeleton is hidden from assistive technology", () => {
    const { host, cleanup } = render(<Skeleton className="h-6 w-24" />);
    expect(host.firstElementChild!.getAttribute("aria-hidden")).toBe("true");
    cleanup();
  });
});
