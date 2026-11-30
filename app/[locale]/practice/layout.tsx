import type { ReactNode } from "react";

import { LibrarySubnav } from "@/components/site/library-subnav";

export default function PracticeLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <LibrarySubnav />
      {children}
    </>
  );
}
