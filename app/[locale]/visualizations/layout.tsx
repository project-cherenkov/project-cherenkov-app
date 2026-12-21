import type { ReactNode } from "react";

import { LibrarySubnav } from "@/components/site/library-subnav";

// Puts the Library section bar above the visualization bank, like the archive.
export default function VisualizationBankLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <LibrarySubnav />
      {children}
    </>
  );
}
