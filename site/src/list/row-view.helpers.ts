import type { ListRow } from "@/list/rows";

/** One part of the line under a row's title, set off from the part before it. */
interface RowPiece {
  key: "artists" | "show" | "detail";
  separated: boolean;
  artists?: { href: string; name: string; separated: boolean }[];
  link?: { href: string; text: string };
  text?: string;
}

export function rowDetailView(row: ListRow) {
  const pieces: Omit<RowPiece, "separated">[] = [];
  if (row.artists) {
    pieces.push({
      key: "artists",
      artists: row.artists.map((artist, index) => ({ ...artist, separated: index > 0 })),
    });
  }
  if (row.detailLink) pieces.push({ key: "show", link: row.detailLink });
  if (row.detail) pieces.push({ key: "detail", text: row.detail });
  return {
    hidden: pieces.length === 0,
    pieces: pieces.map((piece, index): RowPiece => ({ ...piece, separated: index > 0 })),
  };
}
