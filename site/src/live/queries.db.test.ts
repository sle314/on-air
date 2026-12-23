import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { artistShows } from "@/artist/queries";
import { ANY_SONG, type ChildScope } from "@/db/scope";
import { childrenOf } from "@/drill/children";
import {
  concertList,
  concertSongs,
  getConcert,
  liveArtistSlugs,
  liveSeriesById,
  liveSeriesOf,
  newestConcerts,
} from "@/live/queries";
import { artistStats, songStats } from "@/stats/queries";
import { skipWithoutDatabase } from "@/testing/db";
import { sampleArtistIds, sampleShowId } from "@/testing/sample";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages });
const tc = createTranslator({ locale: "en", messages, namespace: "countries" });

const BAND = "the-sample-band";

const concertId = async (index: number) => {
  const series = await liveSeriesOf(BAND);
  const concerts = await concertList(series?.id ?? 0);
  return concerts[index]?.id ?? 0;
};

describe.skipIf(skipWithoutDatabase)("live queries", () => {
  it("find a band's concerts by its artist's address", async () => {
    expect(await liveSeriesOf(BAND)).toEqual({
      id: expect.any(Number),
      name: "The Sample Band",
      artistSlug: BAND,
      concerts: 2,
      known: 1,
      songs: 3,
      firstDate: "2025-04-11",
      lastDate: "2025-04-12",
    });
    expect(await liveSeriesOf("queen")).toBeUndefined();
    expect(await liveArtistSlugs()).toEqual(["nick-cave-the-bad-seeds", BAND]);
  });

  it("list its concerts newest first, an empty one with no songs", async () => {
    const series = await liveSeriesOf(BAND);
    expect(await concertList(series?.id ?? 0)).toEqual([
      {
        id: expect.any(Number),
        date: "2025-04-12",
        dayOrder: 0,
        venue: "Sample Hall",
        city: "Sampletown",
        country: "HR",
        tour: "Sample Tour",
        songs: 3,
      },
      {
        id: expect.any(Number),
        date: "2025-04-11",
        dayOrder: 0,
        venue: "Sample Hall",
        city: "Sampletown",
        country: "HR",
        tour: null,
        songs: 0,
      },
    ]);
    expect((await newestConcerts(2)).map((concert) => concert.artistSlug)).toEqual([
      "nick-cave-the-bad-seeds",
      BAND,
    ]);
  });

  it("give a concert with its band, and its songs in the order played", async () => {
    const id = await concertId(0);
    expect(await getConcert(id)).toMatchObject({
      id,
      title: "Sample Hall, Sampletown",
      bandName: "The Sample Band",
      artistSlug: BAND,
      url: "https://example.test/setlists/sample-2",
      note: null,
    });
    const songs = await concertSongs(id);
    expect(
      songs.map((s) => [
        s.position,
        s.setNumber,
        s.encore,
        s.title,
        s.cover,
        s.tape,
        s.songSlug !== null,
      ]),
    ).toEqual([
      [0, 0, null, "Sample Intro", false, true, false],
      [1, 0, null, "Sample Original", false, false, true],
      [2, 0, null, "Somebody to Love", true, false, true],
      [3, 0, null, "", false, false, false],
      [4, 1, 1, "Sample Closer", false, false, true],
    ]);
    expect(songs[2]).toMatchObject({ artist: "Queen", artistSlug: "queen" });
    expect(await getConcert(0)).toBeUndefined();
  });

  it("open a concert in place to its songs, the encore's named", async () => {
    const opened = await childrenOf(
      { kind: "concert", id: await concertId(0), scope: ANY_SONG },
      t,
      tc,
    );
    expect(opened?.rows.map((row) => [row.title, row.badge?.text, row.at])).toEqual([
      ["Sample Intro", "Tape", undefined],
      ["Sample Original", undefined, undefined],
      ["Somebody to Love", "Cover", undefined],
      ["Unknown song", undefined, undefined],
      ["Sample Closer", undefined, "Encore"],
    ]);
    expect(await childrenOf({ kind: "concert", id: 0, scope: ANY_SONG }, t, tc)).toBeNull();
  });

  it("count an artist's plays per show", async () => {
    const queen = (await sampleArtistIds())("queen");
    expect(await artistShows(queen)).toEqual([
      expect.objectContaining({ id: await sampleShowId(), slug: "sample-show" }),
    ]);
  });

  it("count a band's concerts in a scope of its series, a cover as the radio's song", async () => {
    const series = (await liveSeriesOf(BAND))?.id ?? 0;
    const songs = await songStats({ series });
    expect(
      songs.map(({ title, artist, plays, episodes }) => ({ title, artist, plays, episodes })),
    ).toEqual(
      expect.arrayContaining([
        { title: "Sample Original", artist: "The Sample Band", plays: 1, episodes: 1 },
        { title: "Somebody To Love", artist: "Queen", plays: 1, episodes: 1 },
        { title: "Sample Closer", artist: "The Sample Band", plays: 1, episodes: 1 },
      ]),
    );
    // Tapes and songs nobody named are never counted.
    expect(songs).toHaveLength(3);
    expect(songs.every((song) => song.lastAired === "2025-04-12")).toBe(true);
    expect((await artistStats({ series })).map((artist) => artist.name).sort()).toEqual([
      "Queen",
      "The Sample Band",
    ]);
  });

  it("open a band's song to the concerts it was played at, within the dates", async () => {
    const series = (await liveSeriesOf(BAND))?.id ?? 0;
    expect((await liveSeriesById(series))?.artistSlug).toBe(BAND);
    expect(await liveSeriesById(await sampleShowId())).toBeUndefined();
    const original = (await songStats({ series })).find((s) => s.title === "Sample Original");
    const trackId = original?.trackId ?? 0;
    const open = (scope: Partial<ChildScope>) =>
      childrenOf({ kind: "song", id: trackId, scope: { series, ...ANY_SONG, ...scope } }, t, tc);
    const opened = await open({});
    expect(opened?.rows.map((row) => [row.title, row.node?.kind])).toEqual([
      ["Apr 12, 2025", "concert"],
    ]);
    expect(await open({ to: "2025-04-11" })).toBeNull();
    // Only a song opens within a band's series; a made-up song has nothing to open to.
    expect(await open({ series: 0 })).toBeNull();
    expect(
      await childrenOf({ kind: "song", id: 0, scope: { series, ...ANY_SONG } }, t, tc),
    ).toBeNull();
    expect(
      await childrenOf({ kind: "artist", id: 1, scope: { series, ...ANY_SONG } }, t, tc),
    ).toBeNull();
  });
});
