import type { EpisodeSummary } from "@/db/queries/episodes";
import type { ShowArtist, ShowSong } from "@/db/queries/stats";

/** Rows a page can show; the first is the default. */
export const PAGE_SIZES = [20, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

/** Letters a row can be filed under; `#` holds everything that doesn't start with a–z. */
export const LETTERS = [..."abcdefghijklmnopqrstuvwxyz", "#"] as const;
export type Letter = (typeof LETTERS)[number];

type Compare<Row> = (a: Row, b: Row) => number;

export interface TableSpec<Row, Sort extends string> {
  /** The first is the default. */
  sorts: readonly Sort[];
  order: Record<Sort, Compare<Row>>;
  /** The folded key whose first character files a row under a letter; none for no letters. */
  letterKey?: (row: Row) => string;
  /** Whether the default order is a ranking worth numbering. */
  ranks: boolean;
}

export interface TableState<Sort extends string> {
  sort: Sort;
  letter: Letter | null;
  page: number;
  size: PageSize;
}

export interface TablePage<Row> {
  rows: Row[];
  total: number;
  page: number;
  pages: number;
  /** Letters that have rows, before filtering, so every one stays reachable. */
  letters: Letter[];
  /** The rank of the first row shown. */
  start: number;
  /** The table has no rows at all, whatever the letter. */
  empty: boolean;
}

export type SearchParams = Record<string, string | string[] | undefined>;

export function letterOf(key: string): Letter {
  const first = key.charAt(0);
  return first >= "a" && first <= "z" ? (first as Letter) : "#";
}

export function parseTable<Row, Sort extends string>(
  raw: SearchParams,
  spec: TableSpec<Row, Sort>,
): TableState<Sort> {
  const value = (name: string) => [raw[name]].flat()[0];
  const sort = value("sort");
  const letter = spec.letterKey ? LETTERS.find((known) => known === value("letter")) : undefined;
  const page = value("page");
  const size = PAGE_SIZES.find((known) => String(known) === value("size"));
  return {
    sort: spec.sorts.find((known) => known === sort) ?? defaultSort(spec),
    letter: letter ?? null,
    page: page && /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1,
    size: size ?? PAGE_SIZES[0],
  };
}

export function tablePage<Row, Sort extends string>(
  rows: Row[],
  state: TableState<Sort>,
  spec: TableSpec<Row, Sort>,
  size: number = state.size,
): TablePage<Row> {
  const { letterKey } = spec;
  const filed = new Set(letterKey ? rows.map((row) => letterOf(letterKey(row))) : []);
  const kept =
    letterKey && state.letter
      ? rows.filter((row) => letterOf(letterKey(row)) === state.letter)
      : rows;
  const pages = Math.max(1, Math.ceil(kept.length / size));
  const page = Math.min(state.page, pages);
  const first = (page - 1) * size;
  return {
    rows: kept.toSorted(spec.order[state.sort]).slice(first, first + size),
    total: kept.length,
    page,
    pages,
    letters: LETTERS.filter((letter) => filed.has(letter)),
    start: first + 1,
    empty: rows.length === 0,
  };
}

/** Whether a row's place is a rank worth numbering: a ranking's default order, every letter. */
export const isRanking = <Row, Sort extends string>(
  state: TableState<Sort>,
  spec: TableSpec<Row, Sort>,
) => spec.ranks && state.letter === null && state.sort === defaultSort(spec);

/** The first rows in the table's default order, e.g. a top 10. */
export const firstRows = <Row, Sort extends string>(
  rows: Row[],
  spec: TableSpec<Row, Sort>,
  count: number,
) => tablePage(rows, parseTable({}, spec), spec, count).rows;

/** A link to the table with some of its state changed; a new sort, letter or size starts at page 1,
 * and defaults are left out so each view has one address. */
export function tableHref<Row, Sort extends string>(
  base: string,
  state: TableState<Sort>,
  change: Partial<TableState<Sort>>,
  spec: TableSpec<Row, Sort>,
): string {
  const next = { ...state, ...("page" in change ? {} : { page: 1 }), ...change };
  const query = new URLSearchParams();
  if (next.sort !== defaultSort(spec)) query.set("sort", next.sort);
  if (next.letter) query.set("letter", next.letter);
  if (next.page > 1) query.set("page", String(next.page));
  if (next.size !== PAGE_SIZES[0]) query.set("size", String(next.size));
  const search = query.toString();
  return search ? `${base}?${search}` : base;
}

/** Page numbers to offer: the first, the last and the current one's neighbours, with a gap
 * wherever numbers are skipped. */
export function pageNumbers(page: number, pages: number): (number | "gap")[] {
  const shown = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((number) => number >= 1 && number <= pages)
    .sort((a, b) => a - b);
  return shown.flatMap((number, index) =>
    index > 0 && number - (shown[index - 1] ?? 0) > 1 ? ["gap" as const, number] : [number],
  );
}

const defaultSort = <Row, Sort extends string>(spec: TableSpec<Row, Sort>) => spec.sorts[0] as Sort;

const byOrder =
  <Row>(...compares: Compare<Row>[]): Compare<Row> =>
  (a, b) => {
    for (const compare of compares) {
      const order = compare(a, b);
      if (order !== 0) return order;
    }
    return 0;
  };

const most =
  <Row>(value: (row: Row) => number): Compare<Row> =>
  (a, b) =>
    value(b) - value(a);

const latest =
  <Row>(day: (row: Row) => string): Compare<Row> =>
  (a, b) =>
    codeUnits(day(b), day(a));

const earliest =
  <Row>(day: (row: Row) => string): Compare<Row> =>
  (a, b) =>
    codeUnits(day(a), day(b));

const lowest =
  <Row>(id: (row: Row) => number): Compare<Row> =>
  (a, b) =>
    id(a) - id(b);

/** A–Z by folded key, letters first and the `#` bucket after "z", matching the letter bar. */
const alphabetical =
  <Row>(key: (row: Row) => string): Compare<Row> =>
  (a, b) =>
    Number(letterOf(key(a)) === "#") - Number(letterOf(key(b)) === "#") ||
    codeUnits(key(a), key(b));

const codeUnits = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const titleKey = (song: ShowSong) => song.songKey.split("|")[1] ?? "";

/** The artist a song is filed under: the first one its row links, else its credit text. */
export const songArtistKey = (song: ShowSong) =>
  song.artists[0]?.nameKey ?? song.songKey.split("|")[0] ?? "";

export const SONG_TABLE: TableSpec<ShowSong, "plays" | "recent" | "title" | "artist"> = {
  sorts: ["plays", "recent", "title", "artist"],
  order: {
    plays: byOrder(
      most((s) => s.plays),
      latest((s) => s.lastAired),
      alphabetical(titleKey),
      lowest((s) => s.trackId),
    ),
    recent: byOrder(
      latest((s) => s.lastAired),
      most((s) => s.plays),
      alphabetical(titleKey),
      lowest((s) => s.trackId),
    ),
    title: byOrder(
      alphabetical(titleKey),
      most((s) => s.plays),
      lowest((s) => s.trackId),
    ),
    artist: byOrder(
      alphabetical(songArtistKey),
      alphabetical(titleKey),
      lowest((s) => s.trackId),
    ),
  },
  letterKey: songArtistKey,
  ranks: true,
};

export const ARTIST_TABLE: TableSpec<ShowArtist, "plays" | "recent" | "name"> = {
  sorts: ["plays", "recent", "name"],
  order: {
    plays: byOrder(
      most((a) => a.plays),
      latest((a) => a.lastAired),
      alphabetical((a) => a.nameKey),
      lowest((a) => a.id),
    ),
    recent: byOrder(
      latest((a) => a.lastAired),
      most((a) => a.plays),
      alphabetical((a) => a.nameKey),
      lowest((a) => a.id),
    ),
    name: byOrder(
      alphabetical((a) => a.nameKey),
      most((a) => a.plays),
      lowest((a) => a.id),
    ),
  },
  letterKey: (artist) => artist.nameKey,
  ranks: true,
};

export const EPISODE_TABLE: TableSpec<EpisodeSummary, "newest" | "oldest"> = {
  sorts: ["newest", "oldest"],
  order: {
    newest: byOrder(
      latest((e) => e.airDate),
      most((e) => e.id),
    ),
    oldest: byOrder(
      earliest((e) => e.airDate),
      lowest((e) => e.id),
    ),
  },
  ranks: false,
};
