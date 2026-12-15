import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactElement } from "react";
import { Artwork } from "@/components/artwork";
import { Badge } from "@/components/ui/badge";
import type { ListRow } from "@/lib/rows";
import { cn } from "@/lib/utils";

/** One row's content. Plain markup with no messages, so server pages and client lists share it. */
export function RowView({ row, rank }: { row: ListRow; rank?: number }) {
  const lead = rank ?? row.lead;
  return (
    <div className="flex items-center gap-3 py-2">
      {lead !== undefined && (
        <span
          className={cn(
            "shrink-0 text-right text-sm tabular-nums text-muted-foreground",
            rank === undefined ? "w-20" : "w-10",
          )}
        >
          {lead}
        </span>
      )}
      {row.image !== undefined && (
        <Artwork src={row.image} alt="" sizes="40px" className="size-10 shrink-0 rounded-md" />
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

/** A list of rows, numbered from `start` when it ranks them. */
export function RowList({
  rows,
  start = 1,
  numbered = true,
}: {
  rows: ListRow[];
  start?: number;
  numbered?: boolean;
}) {
  const List = numbered ? "ol" : "ul";
  return (
    <List start={numbered ? start : undefined} className="divide-y">
      {rows.map((row, index) => (
        <li key={row.key}>
          <RowView row={row} rank={numbered ? start + index : undefined} />
        </li>
      ))}
    </List>
  );
}
