import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { HomeVizCandidate } from "@/lib/home-viz-candidates";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) =>
    ({
      change: "Change",
      chooseTitle: "Choose your visualizations",
      chooseHelp: "Choose up to three.",
      editorial: "Editorial",
      material: "Material",
      count: "{count} of {max} chosen.",
      atLimit: "At limit.",
      needOne: "Choose at least one.",
      useDefaults: "Use defaults",
      cancel: "Cancel",
      save: "Save",
    })[key] ?? key,
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({ children, ...props }: { children: ReactNode; [key: string]: unknown }) => (
    <button {...props}>{children}</button>
  ),
}));

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ children }: { children: ReactNode }) => <>{children}</>,
  DialogTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
  DialogContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogDescription: ({ children }: { children: ReactNode }) => <p>{children}</p>,
  DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
  DialogClose: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

import { HomeVizChooser } from "./home-viz-chooser";

const candidates: HomeVizCandidate[] = [
  {
    key: "astronomy/celestial-sphere",
    kind: "material",
    subject: "astronomy",
    slug: "celestial-sphere",
    title: "Celestial Coordinate Systems",
    titleLang: "en",
    description: "Equatorial, horizontal and ecliptic coordinates.",
    descriptionLang: "en",
    vizConfig: { discriminant: "none", value: {} },
  },
  {
    key: "physics/projectile-range-symmetry",
    kind: "editorial",
    subject: "physics",
    slug: "projectile-range-symmetry",
    title: "Projectile range symmetry",
    titleLang: "en",
    description: "Equal ranges at complementary angles.",
    descriptionLang: "en",
    vizConfig: { discriminant: "none", value: {} },
  },
];

describe("HomeVizChooser", () => {
  it("labels each item as a material or editorial", () => {
    const html = renderToStaticMarkup(
      <HomeVizChooser
        candidates={candidates}
        picks={[]}
        hasSavedChoice={false}
        subjectLabel={(subject) => (subject === "astronomy" ? "Astronomy" : "Physics")}
        onSave={() => {}}
        onUseDefaults={() => {}}
      />,
    );

    expect(html).toContain("Astronomy · Material");
    expect(html).toContain("Physics · Editorial");
  });
});
