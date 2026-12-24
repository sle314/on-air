import type { ReactNode } from "react";
import {
  HeaderAction,
  HeaderDetails,
  HeaderFacts,
  HeaderTitleBlock,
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
  action,
  children,
}: {
  picture: ReactNode;
  above?: ReactNode;
  title: string;
  /** Under the details, as the favorite star. */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <PageHeader>
      {picture}
      <HeaderDetails>
        <HeaderTitleBlock>
          {above}
          <PageTitle>{title}</PageTitle>
        </HeaderTitleBlock>
        {children}
        {action && <HeaderAction>{action}</HeaderAction>}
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
