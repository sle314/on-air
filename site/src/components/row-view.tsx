import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactElement } from "react";
import { Artwork } from "@/components/artwork";
import { Badge } from "@/components/ui/badge";
import type { ListRow } from "@/lib/rows";
import { cn } from "@/lib/utils";

/** One row's content. Plain markup with no messages, so server pages and client lists share it. */
/** `rankDigits`: the longest rank in the list, so every row's number takes the same width. */
export function RowView({
  row,
  rank,
  rankDigits = 1,
}: {
  row: ListRow;
  rank?: number;
  rankDigits?: number;
}) {
  return (
    <div className="flex items-center gap-3 py-2">
      {rank !== undefined && (
        <span
          style={{ width: `${rankDigits}ch` }}
          className="shrink-0 text-right text-sm tabular-nums text-muted-foreground"
        >
          {rank}
        </span>
      )}
      {row.image !== undefined && (
        <Artwork
          src={row.image}
          alt=""
          sizes="40px"
          portrait={row.portrait}
          className={cn("size-10 shrink-0", row.portrait ? "rounded-full" : "rounded-md")}
        />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <Link href={row.href} className="font-medium hover:underline">
            {row.title}
          </Link>
          {row.badge && <Badge variant={row.badge.variant}>{row.badge.text}</Badge>}
        </div>
        <RowDetail row={row} />
      </div>
      {row.at && (
        <span className="shrink-0 text-right text-sm tabular-nums text-muted-foreground max-sm:w-20">
          {row.at}
        </span>
      )}
      {row.count && (
        <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{row.count}</span>
      )}
      {row.listen && (
        <a
          href={row.listen.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={row.listen.label}
          className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground hover:text-foreground hover:underline"
        >
          {row.listen.text}
          <ExternalLink aria-hidden="true" className="size-3.5" />
        </a>
      )}
    </div>
  );
}

function RowDetail({ row }: { row: ListRow }) {
  const pieces: ReactElement[] = [];
  if (row.artists) {
    pieces.push(
      <Fragment key="artists">
        {row.artists.map((artist, index) => (
          <Fragment key={artist.href}>
            {index > 0 && ", "}
            <QuietLink href={artist.href}>{artist.name}</QuietLink>
          </Fragment>
        ))}
      </Fragment>,
    );
  }
  if (row.detailLink) {
    pieces.push(
      <QuietLink key="show" href={row.detailLink.href}>
        {row.detailLink.text}
      </QuietLink>,
    );
  }
  if (row.detail) pieces.push(<Fragment key="detail">{row.detail}</Fragment>);
  if (pieces.length === 0) return null;
  return (
    <div className="truncate text-sm text-muted-foreground">
      {pieces.map((piece, index) => (
        <Fragment key={piece.key}>
          {index > 0 && " · "}
          {piece}
        </Fragment>
      ))}
    </div>
  );
}

function QuietLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="hover:text-foreground hover:underline">
      {children}
    </Link>
  );
}
