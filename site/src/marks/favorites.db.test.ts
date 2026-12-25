import pg from "pg";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import type { FavoriteTarget } from "@/marks/favorite-target";
import {
  addFavorite,
  favoriteTargets,
  isFavorite,
  MOST_FAVORITES,
  removeFavorite,
} from "@/marks/favorites";
import { isMarked, markConcert } from "@/marks/marks";
import { deleteVisitorData } from "@/marks/visitor-data";
import { databaseUrl, marksUrl, query, skipWithoutDatabase, testAdminUrl } from "@/testing/db";

/** One thing of each kind from the sample data. */
async function oneOfEach(): Promise<FavoriteTarget[]> {
  const first = async (sql: string) => {
    const [row] = await query<{ ref: string }>(databaseUrl ?? "", sql);
    if (!row) throw new Error(`the sample has nothing for: ${sql}`);
    return row.ref;
  };
  return [
    { kind: "song", ref: await first("select slug as ref from recording_slugs order by slug") },
    {
      kind: "artist",
      ref: await first("select slug as ref from artists where slug is not null order by slug"),
    },
    {
      kind: "show",
      ref: await first("select slug as ref from series where kind = 'radio' order by slug"),
    },
    {
      kind: "episode",
      ref: Number(
        await first("select id::text as ref from events where kind = 'radio' order by id"),
      ),
    },
    {
      kind: "concert",
      ref: Number(
        await first("select id::text as ref from events where kind = 'concert' order by id"),
      ),
    },
  ];
}

/** The first event of a kind from the sample data, as its id and the ref a favorite keeps. */
async function firstEvent(kind: string): Promise<{ id: number; ref: string }> {
  const [found] = await query<{ id: number; ref: string }>(
    databaseUrl ?? "",
    `select id::int as id, source || ':' || external_id as ref from events
     where kind = $1 order by id limit 1`,
    [kind],
  );
  if (!found) throw new Error(`the sample needs a ${kind}`);
  return found;
}

describe.skipIf(skipWithoutDatabase)("favorites", () => {
  const db = new pg.Pool({ connectionString: marksUrl ?? "" });
  // Names unlike the marks test's: the files run at once on one database.
  afterEach(async () => {
    const fans = "person in ('a fan', 'another fan', 'busy fan')";
    await query(testAdminUrl(), `delete from favorites where ${fans}`);
    await query(testAdminUrl(), `delete from concert_marks where ${fans}`);
  });
  afterAll(() => db.end());

  it("keeps and drops a favorite of each kind, once however often it is asked", async () => {
    for (const favorite of await oneOfEach()) {
      expect(await addFavorite(db, "a fan", favorite)).toBe(true);
      expect(await addFavorite(db, "a fan", favorite)).toBe(true);
      expect(await isFavorite(db, "another fan", favorite)).toBe(false);
      await removeFavorite(db, "a fan", favorite);
      expect(await isFavorite(db, "a fan", favorite)).toBe(false);
    }
  });

  it("keeps an episode or concert by its source and id, which a load keeps", async () => {
    const episode = await firstEvent("radio");
    const concert = await firstEvent("concert");
    await addFavorite(db, "a fan", { kind: "episode", ref: episode.id });
    await addFavorite(db, "a fan", { kind: "concert", ref: concert.id });
    const stored = await query(
      testAdminUrl(),
      "select kind, ref from favorites where person = 'a fan' order by kind",
    );
    expect(stored).toEqual([
      { kind: "concert", ref: concert.ref },
      { kind: "episode", ref: episode.ref },
    ]);
  });

  it("keeps nothing for a slug or event the site doesn't have as that kind", async () => {
    const [band] = await query<{ slug: string }>(
      databaseUrl ?? "",
      "select slug from series where kind = 'live' order by slug limit 1",
    );
    if (!band) throw new Error("the sample needs a band");
    const concert = await firstEvent("concert");
    const refused: FavoriteTarget[] = [
      { kind: "song", ref: "no-such-song" },
      { kind: "artist", ref: "no-such-artist" },
      { kind: "show", ref: "no-such-show" },
      { kind: "show", ref: band.slug },
      { kind: "episode", ref: 2_000_000_000 },
      { kind: "episode", ref: concert.id },
      { kind: "concert", ref: (await firstEvent("radio")).id },
    ];
    for (const favorite of refused) expect(await addFavorite(db, "a fan", favorite)).toBe(false);
    expect(await query(testAdminUrl(), "select * from favorites where person = 'a fan'")).toEqual(
      [],
    );
  });

  it("keeps no more than the most a visitor may", async () => {
    await query(
      testAdminUrl(),
      `insert into favorites (person, kind, ref)
       select 'busy fan', 'song', 'filler-' || n from generate_series(1, $1) as n`,
      [MOST_FAVORITES - 1],
    );
    const [song, artist] = await oneOfEach();
    if (!song || !artist) throw new Error("the sample needs a song and an artist");
    expect(await addFavorite(db, "busy fan", song)).toBe(true);
    expect(await addFavorite(db, "busy fan", artist)).toBe("full");
    // Removing one wouldn't help a thing that isn't on the site.
    expect(await addFavorite(db, "busy fan", { kind: "song", ref: "no-such-song" })).toBe(false);
  });

  it("lists the favorites that name something, the newest first, keeping the rest", async () => {
    const all = await oneOfEach();
    for (const favorite of all) {
      await addFavorite(db, "a fan", favorite);
      await addFavorite(db, "another fan", favorite);
    }
    const [newest, ...older] = all;
    if (!newest) throw new Error("the sample needs one of each");
    await removeFavorite(db, "another fan", newest);
    await query(
      testAdminUrl(),
      `update favorites set favorited_at = now() - (case kind when 'song' then 1 when 'artist' then 2
         when 'show' then 3 when 'episode' then 4 else 5 end) * interval '1 minute'
       where person in ('a fan', 'another fan')`,
    );
    const concert = await firstEvent("concert");
    await query(
      testAdminUrl(),
      `insert into favorites (person, kind, ref)
       values ('a fan', 'artist', 'gone-artist'), ('a fan', 'episode', $1)`,
      [concert.ref],
    );
    expect(await favoriteTargets(db, "a fan")).toEqual(all);
    expect(await favoriteTargets(db, "another fan")).toEqual(older);
    // One whose thing has gone stays, and can still be dropped.
    const gone = { kind: "artist", ref: "gone-artist" } as const;
    expect(await isFavorite(db, "a fan", gone)).toBe(true);
    await removeFavorite(db, "a fan", gone);
    expect(await isFavorite(db, "a fan", gone)).toBe(false);
  });

  it("deletes a visitor's favorites and marks together, and no one else's", async () => {
    const [song] = await oneOfEach();
    if (!song) throw new Error("the sample needs a song");
    const concert = await firstEvent("concert");
    await addFavorite(db, "a fan", song);
    await addFavorite(db, "another fan", song);
    expect(await markConcert(db, "a fan", concert.id)).toBe(true);
    expect(await markConcert(db, "another fan", concert.id)).toBe(true);
    await deleteVisitorData(db, "a fan");
    expect(await isFavorite(db, "a fan", song)).toBe(false);
    expect(await isMarked(db, "a fan", concert.id)).toBe(false);
    expect(await isFavorite(db, "another fan", song)).toBe(true);
    expect(await isMarked(db, "another fan", concert.id)).toBe(true);
  });
});
