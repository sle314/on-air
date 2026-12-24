import "server-only";
import type { FavoriteKind, FavoriteTarget } from "@/marks/action-input";
import type { Queryable } from "@/marks/marks-database";

/** Enough for anyone's favorites, and a limit on what a script could fill the table with. */
export const MOST_FAVORITES = 2000;

// An episode's favorite keeps its source and id, which a load keeps, rather than its row id.
const EPISODE_REF = "e.source || ':' || e.external_id";
const EPISODE_OF_REF = `e.kind = 'radio' and e.source = split_part(f.ref, ':', 1)
    and e.external_id = substr(f.ref, length(split_part(f.ref, ':', 1)) + 2)`;

/** A query for the ref to store for `$3`, when it names something on the site now. */
function storedRefQuery(kind: FavoriteKind): string {
  switch (kind) {
    case "song":
      return "select slug from recording_slugs where slug = $3";
    case "artist":
      return "select slug from artists where slug = $3";
    case "show":
      return "select slug from series where kind = 'radio' and slug = $3";
    case "episode":
      return `select ${EPISODE_REF} from events e where e.kind = 'radio' and e.id = $3`;
  }
}

/** Matches the stored favorite of `$3`, even one whose thing has gone: a slug is its own ref,
 * an episode's id only names it while the episode is on the site. */
const storedRefCondition = (kind: FavoriteKind) =>
  kind === "episode" ? `ref in (${storedRefQuery(kind)})` : "ref = $3";

/** Keeps a favorite of something on the site, up to the most a visitor may keep. Returns
 * whether it is a favorite now. */
export async function addFavorite(
  db: Queryable,
  person: string,
  favorite: FavoriteTarget,
): Promise<boolean> {
  const { kind, ref } = favorite;
  await db.query(
    `insert into favorites (person, kind, ref)
     select $1, $2::text, stored.ref from (${storedRefQuery(kind)}) as stored (ref)
     where (select count(*) from favorites where person = $1) < $4
     on conflict do nothing`,
    [person, kind, ref, MOST_FAVORITES],
  );
  return isFavorite(db, person, favorite);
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
 * names nothing now is kept, so it comes back if its thing does. */
export async function favoriteTargets(db: Queryable, person: string): Promise<FavoriteTarget[]> {
  const found = await db.query<{ kind: FavoriteKind; ref: string }>(
    `select f.kind, f.ref, f.favorited_at from favorites f
     where f.person = $1 and (
         (f.kind = 'song' and exists (select from recording_slugs r where r.slug = f.ref))
         or (f.kind = 'artist' and exists (select from artists a where a.slug = f.ref))
         or (f.kind = 'show'
             and exists (select from series s where s.kind = 'radio' and s.slug = f.ref)))
     union all
     select f.kind, e.id::text, f.favorited_at from favorites f
     join events e on ${EPISODE_OF_REF}
     where f.person = $1 and f.kind = 'episode'
     order by favorited_at desc, kind, ref`,
    [person],
  );
  return found.rows.map((row) =>
    row.kind === "episode"
      ? { kind: row.kind, ref: Number(row.ref) }
      : { kind: row.kind, ref: row.ref },
  );
}
