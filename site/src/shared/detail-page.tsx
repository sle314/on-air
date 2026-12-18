import type { ReactNode } from "react";
import {
  HeaderDetails,
  HeaderFacts,
  HighlightsLink,
  PageBody,
  PageHeader,
  PageTitle,
} from "@/shared/detail-page.style";

export function DetailPage({ children }: { children: ReactNode }) {
  return <PageBody>{children}</PageBody>;
}

/** The header of a song, artist, episode or show page. */
export function DetailHeader({
  picture,
  above,
  title,
  children,
}: {
  picture: ReactNode;
  above?: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <PageHeader>
      {picture}
      <HeaderDetails>
        {above}
        <PageTitle>{title}</PageTitle>
        {children}
      </HeaderDetails>
    </PageHeader>
  );
}

/** A line of counts and dates under the title. */
export function DetailFacts({ children }: { children: ReactNode }) {
  return <HeaderFacts>{children}</HeaderFacts>;
}

export function DetailHighlightsLink({ href, children }: { href: string; children: string }) {
  return <HighlightsLink href={href}>{children}</HighlightsLink>;
}
