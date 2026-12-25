import "server-only";
import {
  EVENT_KIND_OF_FAVORITE,
  type EventFavoriteKind,
  type FavoriteKind,
  type FavoriteTarget,
  isEventFavoriteKind,
} from "@/marks/favorite-target";
import type { Queryable } from "@/marks/marks-database";

/** Enough for anyone's favorites, and a limit on what a script could fill the table with. The
 * `favorites.full` message names it. */
export const MOST_FAVORITES = 2000;

// An episode's or concert's favorite keeps its source and id, which a load keeps, rather than
// its row id.
const EVENT_REF = "e.source || ':' || e.external_id";
const EVENT_OF_REF = `e.source = split_part(f.ref, ':', 1)
    and e.external_id = substr(f.ref, length(split_part(f.ref, ':', 1)) + 2)
    and e.kind = case f.kind ${Object.entries(EVENT_KIND_OF_FAVORITE)
      .map(([kind, event]) => `when '${kind}' then '${event}'`)
      .join(" ")} end`;

type SlugKind = Exclude<FavoriteKind, EventFavoriteKind>;
const SLUG_KINDS: SlugKind[] = ["song", "artist", "show"];

/** Every slug of a kind that names something on the site now. */
const SLUGS_ON_SITE: Record<SlugKind, string> = {
  song: "select slug from recording_slugs",
  artist: "select slug from artists",
  show: "select slug from series where kind = 'radio'",
};

/** A query for the ref to store for `$3`, when it names something on the site now. */
const storedRefQuery = (kind: FavoriteKind) =>
  isEventFavoriteKind(kind)
    ? `select ${EVENT_REF} from events e where e.kind = '${EVENT_KIND_OF_FAVORITE[kind]}' and e.id = $3`
    : `select slug from (${SLUGS_ON_SITE[kind]}) as on_site where slug = $3`;

/** Matches the stored favorite of `$3`, even one whose thing has gone: a slug is its own ref,
 * an event's id only names it while the event is on the site. */
const storedRefCondition = (kind: FavoriteKind) =>
  isEventFavoriteKind(kind) ? `ref in (${storedRefQuery(kind)})` : "ref = $3";

/** Keeps a favorite of something on the site, up to the most a visitor may keep. Returns
 * whether it is a favorite now, or "full" when the visitor already keeps the most. */
export async function addFavorite(
  db: Queryable,
  person: string,
  favorite: FavoriteTarget,
): Promise<boolean | "full"> {
  const { kind, ref } = favorite;
  await db.query(
    `insert into favorites (person, kind, ref)
     select $1, $2::text, stored.ref from (${storedRefQuery(kind)}) as stored (ref)
     where (select count(*) from favorites where person = $1) < $4
     on conflict do nothing`,
    [person, kind, ref, MOST_FAVORITES],
  );
  if (await isFavorite(db, person, favorite)) return true;
  // Full only when the thing is on the site; otherwise removing a favorite wouldn't help.
  const why = await db.query<{ full: boolean }>(
    `select exists (${storedRefQuery(kind)})
       and (select count(*) from favorites where person = $1) >= $2 as full`,
    [person, MOST_FAVORITES, ref],
  );
  return why.rows[0]?.full ? "full" : false;
}

export async function removeFavorite(
  db: Queryable,
  person: string,
  { kind, ref }: FavoriteTarget,
): Promise<void> {
  await db.query(
    `delete from favorites where person = $1 and kind = $2 and ${storedRefCondition(kind)}`,
    [person, kind, ref],
  );
}

export async function isFavorite(
  db: Queryable,
  person: string,
  { kind, ref }: FavoriteTarget,
): Promise<boolean> {
  const found = await db.query(
    `select from favorites where person = $1 and kind = $2 and ${storedRefCondition(kind)}`,
    [person, kind, ref],
  );
  return found.rowCount === 1;
}

/** The visitor's favorites that name something on the site now, the newest first. One that
 * names nothing now is kept, so it comes back if its thing returns at the same address. */
export async function favoriteTargets(db: Queryable, person: string): Promise<FavoriteTarget[]> {
  const found = await db.query<{ kind: FavoriteKind; ref: string }>(
    `select f.kind, f.ref, f.favorited_at from favorites f
     where f.person = $1 and (${SLUG_KINDS.map(
       (kind) => `(f.kind = '${kind}' and f.ref in (${SLUGS_ON_SITE[kind]}))`,
     ).join(" or ")})
     union all
     select f.kind, e.id::text, f.favorited_at from favorites f
     join events e on ${EVENT_OF_REF}
     where f.person = $1 and f.kind in (${Object.keys(EVENT_KIND_OF_FAVORITE)
       .map((kind) => `'${kind}'`)
       .join(", ")})
     order by favorited_at desc, kind, ref`,
    [person],
  );
  return found.rows.map((row) =>
    isEventFavoriteKind(row.kind)
      ? { kind: row.kind, ref: Number(row.ref) }
      : { kind: row.kind, ref: row.ref },
  );
}
