import type { ReactNode } from "react";
import {
  HeaderAction,
  HeaderDetails,
  HeaderFacts,
  HeaderFactsRow,
  HeaderParentLink,
  HeaderTitleBlock,
  HighlightsLink,
  PageBody,
  PageHeader,
  PageTitle,
} from "@/shared/detail-page.style";

export function DetailPage({
  tabbed,
  children,
}: {
  /** A header over tabs, which sit closer below it than a page's own sections. */
  tabbed?: boolean;
  children: ReactNode;
}) {
  return <PageBody tabbed={tabbed}>{children}</PageBody>;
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

/** What the page belongs to, above its title: an episode's show, a concert's band. */
export function DetailParentLink({ href, children }: { href: string; children: string }) {
  return <HeaderParentLink href={href}>{children}</HeaderParentLink>;
}

/** Facts under the title, each its own item, as an episode's air date and length. */
export function DetailFactsRow({ children }: { children: ReactNode }) {
  return <HeaderFactsRow>{children}</HeaderFactsRow>;
}
