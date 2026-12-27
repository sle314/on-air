import { Fragment } from "react";
import { Artwork } from "@/artwork/artwork";
import { RowFavorite } from "@/favorites/row-favorite";
import { rowDetailView } from "@/list/row-view.helpers";
import {
  ListenIcon,
  ListenLink,
  ListenText,
  RowAt,
  RowBody,
  RowCount,
  RowDetailLine,
  RowDetailLink,
  RowHeading,
  RowLine,
  RowRank,
  RowTitle,
  RowTitleLink,
} from "@/list/row-view.style";
import type { ListRow } from "@/list/rows";
import { RowConcertMark } from "@/marks/row-concert-mark";
import { Badge } from "@/shared/ui/badge";

/** One row's content, drawn inside the client drill-down; a concert's row adds its mark, and
 * anything a visitor can keep as a favorite, its star. */
export function RowView({
  row,
  rank,
  rankDigits = 1,
}: {
  row: ListRow;
  rank?: number;
  /** Digits in the list's longest rank, so every row's number takes the same width. */
  rankDigits?: number;
}) {
  return (
    <RowLine>
      {rank !== undefined && <RowRank digits={rankDigits}>{rank}</RowRank>}
      {row.image !== undefined && (
        <Artwork
          src={row.image}
          alt=""
          sizes="40px"
          portrait={row.portrait}
          logo={row.logo}
          placement="rowThumbnail"
        />
      )}
      <RowBody>
        <RowHeading>
          {row.href ? (
            <RowTitleLink href={row.href}>{row.title}</RowTitleLink>
          ) : (
            <RowTitle>{row.title}</RowTitle>
          )}
          {row.badge && <Badge variant={row.badge.variant}>{row.badge.text}</Badge>}
        </RowHeading>
        <RowDetail row={row} />
      </RowBody>
      {row.at && <RowAt>{row.at}</RowAt>}
      {row.count && <RowCount>{row.count}</RowCount>}
      {row.listen && (
        <ListenLink href={row.listen.href} label={row.listen.label}>
          <ListenText>{row.listen.text}</ListenText>
          <ListenIcon />
        </ListenLink>
      )}
      {row.concert && <RowConcertMark concert={row.concert} />}
      {row.favorite && <RowFavorite favorite={row.favorite} />}
    </RowLine>
  );
}

function RowDetail({ row }: { row: ListRow }) {
  const view = rowDetailView(row);
  if (view.hidden) return null;
  return (
    <RowDetailLine>
      {view.pieces.map((piece) => (
        <Fragment key={piece.key}>
          {piece.separated && " · "}
          {piece.artists?.map((artist) => (
            <Fragment key={artist.href}>
              {artist.separated && ", "}
              <RowDetailLink href={artist.href}>{artist.name}</RowDetailLink>
            </Fragment>
          ))}
          {piece.link && <RowDetailLink href={piece.link.href}>{piece.link.text}</RowDetailLink>}
          {piece.text}
        </Fragment>
      ))}
    </RowDetailLine>
  );
}
