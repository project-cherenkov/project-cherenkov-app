import type { ReactNode } from "react";

import { LibrarySubnav } from "@/components/site/library-subnav";

// Puts the Library section bar above every syllabus page.
export default function ArchiveSectionLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <LibrarySubnav />
      {children}
    </>
  );
}
