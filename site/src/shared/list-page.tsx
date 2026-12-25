import type { ReactNode } from "react";
import {
  ListColumnsGrid,
  ListNoteText,
  ListPageHeaderBox,
  ListPageHeading,
  ListPageIntro,
  ListPageSection,
} from "@/shared/list-page.style";

/** The body of a page that is mainly one list, such as the Radio page's shows. */
export function ListPage({ children }: { children: ReactNode }) {
  return <ListPageSection>{children}</ListPageSection>;
}

export function ListPageTitle({ children }: { children: string }) {
  return <ListPageHeading>{children}</ListPageHeading>;
}

/** A page's title and intro; a title with an id can be given focus. */
export function ListPageHeader({
  title,
  intro,
  id,
}: {
  title: string;
  intro: string;
  id?: string;
}) {
  return (
    <ListPageHeaderBox>
      <ListPageHeading id={id}>{title}</ListPageHeading>
      <ListPageIntro>{intro}</ListPageIntro>
    </ListPageHeaderBox>
  );
}

/** A paragraph introducing a part of a page, styled as a page's intro. */
export function ListIntro({ children }: { children: string }) {
  return <ListPageIntro>{children}</ListPageIntro>;
}

/** Stands in for a list with nothing to show, saying why. */
export function ListNote({ children }: { children: ReactNode }) {
  return <ListNoteText>{children}</ListNoteText>;
}

/** Two lists side by side, one above the other on a phone. */
export function ListColumns({ children }: { children: ReactNode }) {
  return <ListColumnsGrid>{children}</ListColumnsGrid>;
}
