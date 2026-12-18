import type { ReactNode } from "react";
import {
  ListColumnsGrid,
  ListNoteText,
  ListPageHeaderBox,
  ListPageHeading,
  ListPageIntro,
  ListPageSection,
} from "@/shared/list-page.style";

/** The body of a page that is mainly one list, such as the home page's shows. */
export function ListPage({ children }: { children: ReactNode }) {
  return <ListPageSection>{children}</ListPageSection>;
}

export function ListPageTitle({ children }: { children: string }) {
  return <ListPageHeading>{children}</ListPageHeading>;
}

export function ListPageHeader({ title, intro }: { title: string; intro: string }) {
  return (
    <ListPageHeaderBox>
      <ListPageHeading>{title}</ListPageHeading>
      <ListPageIntro>{intro}</ListPageIntro>
    </ListPageHeaderBox>
  );
}

/** Stands in for a list with nothing to show, saying why. */
export function ListNote({ children }: { children: string }) {
  return <ListNoteText>{children}</ListNoteText>;
}

/** Two lists side by side, one above the other on a phone. */
export function ListColumns({ children }: { children: ReactNode }) {
  return <ListColumnsGrid>{children}</ListColumnsGrid>;
}
