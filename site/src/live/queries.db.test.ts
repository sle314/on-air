import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { artistShows } from "@/artist/queries";
import { ANY_SONG, type ChildScope } from "@/db/scope";
import { childrenOf } from "@/drill/children";
import {
  bandAlbums,
  bandCities,
  bandSetlists,
  bandSong,
  bandSongAddresses,
  bandTours,
  concertList,
  concertSongs,
  everyConcert,
  getConcert,
  liveArtistSlugs,
  liveCoversOf,
  livePerformancesOf,
  liveSeriesById,
  liveSeriesList,
  liveSeriesOf,
  newestConcerts,
  searchBands,
  searchLiveSongs,
} from "@/live/queries";
import { nameKey } from "@/search/fold";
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
      concerts: 3,
      known: 2,
      songs: 4,
      firstDate: "2024-06-01",
      lastDate: "2025-04-12",
      imageUrl: "https://upload.wikimedia.org/sample/400px-sample-band.jpg",
      // Credited, for the band's page header.
      photo: expect.objectContaining({ author: "Sample Photographer", licence: "CC BY 4.0" }),
    });
    expect(await liveSeriesOf("queen")).toBeUndefined();
    expect(await liveArtistSlugs()).toEqual(["nick-cave-the-bad-seeds", BAND]);
  });

  it("list its concerts newest first, an empty one with no songs", async () => {
    const series = await liveSeriesOf(BAND);
    const concerts = await concertList(series?.id ?? 0);
    expect(concerts).toEqual([
      {
        id: expect.any(Number),
        date: "2025-04-12",
        dayOrder: 0,
        venue: "Sample Hall",
        city: "Sampletown",
        country: "HR",
        cityId: expect.any(Number),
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
        cityId: expect.any(Number),
        tour: null,
        songs: 0,
      },
      {
        id: expect.any(Number),
        date: "2024-06-01",
        dayOrder: 0,
        venue: "Old Club",
        city: "Elsewhere",
        country: "SI",
        cityId: expect.any(Number),
        tour: "Early Tour",
        songs: 2,
      },
    ]);
    const [apr12, apr11, jun1] = concerts.map((concert) => concert.cityId);
    expect(apr11).toBe(apr12);
    expect(jun1).not.toBe(apr12);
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
      note: null,
      cityId: expect.any(Number),
    });
    const [apr12] = await concertList((await liveSeriesOf(BAND))?.id ?? 0);
    expect((await getConcert(id))?.cityId).toBe(apr12?.cityId);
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
    // Its star names the song as its page does, not as the setlist spelled it.
    expect(songs[2]).toMatchObject({
      artist: "Queen",
      artistSlug: "queen",
      songTitle: "Somebody To Love",
      songArtist: "Queen",
    });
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
        { title: "Sample Original", artist: "The Sample Band", plays: 2, episodes: 2 },
        { title: "Somebody To Love", artist: "Queen", plays: 1, episodes: 1 },
        { title: "Sample Closer", artist: "The Sample Band", plays: 1, episodes: 1 },
      ]),
    );
    // Tapes and songs nobody named are never counted.
    expect(songs).toHaveLength(4);
    expect(songs.find((song) => song.title === "Sample Rarity")?.lastAired).toBe("2024-06-01");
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
      ["Jun 1, 2024", "concert"],
    ]);
    expect((await open({ from: "2025-01-01" }))?.rows).toHaveLength(1);
    expect(await open({ from: "2024-06-02", to: "2025-04-11" })).toBeNull();
    // Only a song opens within a band's series; a made-up song has nothing to open to.
    expect(await open({ series: 0 })).toBeNull();
    expect(
      await childrenOf({ kind: "song", id: 0, scope: { series, ...ANY_SONG } }, t, tc),
    ).toBeNull();
    expect(
      await childrenOf({ kind: "artist", id: 1, scope: { series, ...ANY_SONG } }, t, tc),
    ).toBeNull();
  });

  it("give a song as the band played it: how often, and whether it opened, closed or was an encore", async () => {
    const series = (await liveSeriesOf(BAND))?.id ?? 0;
    const slugOf = async (title: string) =>
      (await songStats({ series })).find((song) => song.title === title)?.slug ?? "";
    const counts = async (title: string) => {
      const song = await bandSong(series, await slugOf(title));
      return (
        song && {
          title: song.title,
          plays: song.plays,
          concerts: song.concerts,
          opened: song.opened,
          closed: song.closed,
          encores: song.encores,
          dates: [song.firstPlayed, song.lastPlayed],
        }
      );
    };
    const day = ["2025-04-12", "2025-04-12"];
    // The tape before it never opens a concert.
    expect(await counts("Sample Original")).toEqual({
      title: "Sample Original",
      plays: 2,
      concerts: 2,
      opened: 2,
      closed: 0,
      encores: 0,
      dates: ["2024-06-01", "2025-04-12"],
    });
    expect(await counts("Sample Closer")).toEqual({
      title: "Sample Closer",
      plays: 1,
      concerts: 1,
      opened: 0,
      closed: 1,
      encores: 1,
      dates: day,
    });
    expect(await counts("Somebody To Love")).toMatchObject({ opened: 0, closed: 0 });
    // A song this band never played has no page under it, nor one that does not exist.
    const nickCave = (await liveSeriesOf("nick-cave-the-bad-seeds"))?.id ?? 0;
    expect(await bandSong(nickCave, await slugOf("Sample Original"))).toBeUndefined();
    expect(await bandSong(series, "no-such-song")).toBeUndefined();
  });

  it("list the addresses of each band's most played songs", async () => {
    const addresses = await bandSongAddresses(5);
    expect(addresses.filter((a) => a.artistSlug === BAND)).toHaveLength(4);
    expect(new Set(addresses.map((a) => a.artistSlug))).toEqual(
      new Set([BAND, "nick-cave-the-bad-seeds"]),
    );
    expect(await bandSongAddresses(1)).toHaveLength(2);
  });

  it("list a band's tours, the latest first, and keep its concerts, songs and rows to one", async () => {
    const series = (await liveSeriesOf(BAND))?.id ?? 0;
    const tours = await bandTours(series);
    expect(tours).toEqual([
      {
        id: expect.any(Number),
        name: "Sample Tour",
        concerts: 1,
        firstDate: "2025-04-12",
        lastDate: "2025-04-12",
      },
      {
        id: expect.any(Number),
        name: "Early Tour",
        concerts: 1,
        firstDate: "2024-06-01",
        lastDate: "2024-06-01",
      },
    ]);
    expect(await bandCities(series)).toEqual([
      { id: expect.any(Number), name: "Elsewhere", state: null, country: "SI", concerts: 1 },
      { id: expect.any(Number), name: "Sampletown", state: null, country: "HR", concerts: 2 },
    ]);
    const early = tours[1]?.id ?? 0;
    expect((await concertList(series, early)).map((concert) => concert.date)).toEqual([
      "2024-06-01",
    ]);
    const songs = await songStats({ series, tour: early });
    expect(songs.map((song) => [song.title, song.plays]).sort()).toEqual([
      ["Sample Original", 1],
      ["Sample Rarity", 1],
    ]);
    const original = songs.find((song) => song.title === "Sample Original")?.trackId ?? 0;
    const opened = await childrenOf(
      { kind: "song", id: original, scope: { series, tour: early, ...ANY_SONG } },
      t,
      tc,
    );
    expect(opened?.rows.map((row) => row.title)).toEqual(["Jun 1, 2024"]);
    expect(await bandTours(await sampleShowId())).toEqual([]);
  });

  it("give a band's counted songs concert by concert, in order, marking encores", async () => {
    const series = (await liveSeriesOf(BAND))?.id ?? 0;
    const titles = new Map(
      (await songStats({ series })).map((song) => [song.recording, song.title]),
    );
    const plays = await bandSetlists(series);
    expect(plays.map((play) => [play.date, titles.get(play.recording), play.encore])).toEqual([
      ["2024-06-01", "Sample Original", false],
      ["2024-06-01", "Sample Rarity", false],
      ["2025-04-12", "Sample Original", false],
      ["2025-04-12", "Somebody To Love", false],
      ["2025-04-12", "Sample Closer", true],
    ]);
    const early = (await bandTours(series))[1]?.id;
    expect((await bandSetlists(series, early)).map((play) => play.date)).toEqual([
      "2024-06-01",
      "2024-06-01",
    ]);
  });

  it("list every band, the latest playing first, and every concert of them all or of one", async () => {
    expect((await liveSeriesList()).map((band) => band.artistSlug)).toEqual([
      "nick-cave-the-bad-seeds",
      BAND,
    ]);
    const all = await everyConcert();
    expect(all.map((concert) => [concert.date, concert.bandName, concert.songs])).toEqual([
      ["2025-10-01", "Nick Cave & The Bad Seeds", 2],
      ["2025-04-12", "The Sample Band", 3],
      ["2025-04-11", "The Sample Band", 0],
      ["2024-06-01", "The Sample Band", 2],
    ]);
    const series = (await liveSeriesOf(BAND))?.id ?? 0;
    expect(all.filter((concert) => concert.bandName === "The Sample Band")).toEqual(
      all.filter((concert) => concert.seriesId === series),
    );
    expect((await everyConcert(series)).map((concert) => concert.bandName)).toEqual([
      "The Sample Band",
      "The Sample Band",
      "The Sample Band",
    ]);
  });

  it("give the bands that played a song live, and an artist's songs other bands played", async () => {
    const series = (await liveSeriesOf(BAND))?.id ?? 0;
    const cover = (await songStats({ series })).find((song) => song.artist === "Queen");
    const played = await livePerformancesOf(cover?.recording ?? "");
    expect(played).toEqual([
      {
        bandName: "The Sample Band",
        artistSlug: BAND,
        songSlug: cover?.slug,
        title: "Somebody To Love",
        plays: 1,
        concerts: 1,
        lastDate: "2025-04-12",
      },
    ]);
    const artists = await sampleArtistIds();
    expect(await liveCoversOf(artists("queen"))).toEqual(played);
    // A band's own songs at its own concerts are its Concerts tab, not covers.
    expect(await liveCoversOf(artists("nick-cave-the-bad-seeds"))).toEqual([]);
  });

  it("search the songs bands played, each under its band, and the bands by name", async () => {
    expect((await searchLiveSongs("sample")).map((found) => [found.title, found.plays])).toEqual([
      ["Sample Original", 2],
      ["Sample Ballad", 1],
      ["Sample Closer", 1],
      ["Sample Rarity", 1],
    ]);
    expect((await searchLiveSongs("queen")).map((found) => found.bandName)).toEqual([
      "The Sample Band",
    ]);
    expect((await searchBands(nameKey("SAMPLE"))).map((band) => band.artistSlug)).toEqual([BAND]);
    expect(await searchBands("queen")).toEqual([]);
  });

  it("list a band's albums oldest first, each song with the band's recordings of it played live", async () => {
    const albums = await bandAlbums((await liveSeriesOf(BAND))?.id ?? 0);
    expect(albums.map(({ title, kind, released }) => [title, kind, released])).toEqual([
      ["Sample Debut", "album", "2019-03-01"],
      ["Sample Return", "ep", "2023"],
    ]);
    const [debut, back] = albums;
    // The album's remastered title still finds the song played live.
    expect(debut?.songs.map(({ title, recordings }) => [title, recordings.length])).toEqual([
      ["Sample Original - Remastered", 1],
      ["Sample Rarity", 1],
      // A cover on the album is the song the band plays live, credited to its writer.
      ["Somebody to Love", 1],
      ["Sample Deep Cut", 0],
    ]);
    expect(back?.songs).toEqual([{ title: "Sample New", recordings: [] }]);
    expect(await bandAlbums((await liveSeriesOf("nick-cave-the-bad-seeds"))?.id ?? 0)).toEqual([]);
  });
});
