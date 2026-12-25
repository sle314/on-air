import { describe, expect, it } from "vitest";
import {
  concertPageView,
  concertRedirect,
  concertSets,
  concertSongRows,
} from "@/live/concert-page.helpers";
import type { Concert, ConcertSong } from "@/live/queries";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;
const tc = (key: string) => key;

const song = (position: number, fields: Partial<ConcertSong> = {}): ConcertSong => ({
  position,
  setNumber: 0,
  setName: null,
  encore: null,
  title: `Song ${position}`,
  artist: "The Band",
  cover: false,
  tape: false,
  guest: null,
  note: null,
  songSlug: `song-${position}`,
  songTitle: `Song ${position}`,
  songArtist: "The Band",
  artistSlug: "the-band",
  ...fields,
});

const NO_PAGES = { artists: new Set<string>() };

const concert: Concert = {
  id: 7,
  date: "2025-04-12",
  dayOrder: 0,
  venue: "Hall",
  city: "Novi Sad",
  country: "RS",
  cityId: 1,
  tour: null,
  songs: 2,
  title: "Hall, Novi Sad",
  state: null,
  note: "Rain delay",
  bandName: "The Band",
  artistSlug: "the-band",
};

describe("concertSets", () => {
  it("numbers songs straight through sets and encores, naming sets only when there are several", () => {
    const sets = concertSets(
      [
        song(0),
        song(1),
        song(2, { setNumber: 1, encore: 1 }),
        song(3, { setNumber: 2, encore: 2 }),
      ],
      "the-band",
      NO_PAGES,
      t,
    );
    expect(sets.map((set) => [set.heading, set.start, set.rows.length])).toEqual([
      ["", 1, 2],
      ['concert.encore {"number":1}', 3, 1],
      ['concert.encore {"number":2}', 4, 1],
    ]);
  });

  it("names numbered sets, a set's own name first", () => {
    const sets = concertSets(
      [song(0), song(1, { setNumber: 1, setName: "Acoustic" }), song(2, { setNumber: 2 })],
      "the-band",
      NO_PAGES,
      t,
    );
    expect(sets.map((set) => set.heading)).toEqual([
      'concert.set {"number":1}',
      "Acoustic",
      'concert.set {"number":3}',
    ]);
  });

  it("links every song to its page under the band, and a cover's artist only when it has a page", () => {
    const [set] = concertSets(
      [
        song(0, {
          cover: true,
          artist: "Queen",
          artistSlug: "queen",
          songSlug: "somebody",
          songTitle: "Somebody To Love",
          songArtist: "Queen",
        }),
        song(1, { cover: true, artist: "Nobody", artistSlug: "nobody" }),
        song(2),
      ],
      "the-band",
      { artists: new Set(["queen", "the-band"]) },
      t,
    );
    expect(set?.rows).toEqual([
      {
        key: "song-0",
        href: "/artists/the-band/songs/somebody",
        title: "Song 0",
        artists: [{ href: "/artists/queen", name: "Queen" }],
        detail: undefined,
        badge: { text: "concert.cover", variant: "outline" },
        // Named as the song's page names it, not as the setlist did.
        favorite: {
          kind: "song",
          ref: "somebody",
          name: 'favorites.songName {"title":"Somebody To Love","artist":"Queen"}',
        },
      },
      {
        key: "song-1",
        href: "/artists/the-band/songs/song-1",
        title: "Song 1",
        artists: undefined,
        detail: "Nobody",
        badge: { text: "concert.cover", variant: "outline" },
        favorite: {
          kind: "song",
          ref: "song-1",
          name: 'favorites.songName {"title":"Song 1","artist":"The Band"}',
        },
      },
      // The band's own song names no artist: the page is the band's.
      {
        key: "song-2",
        href: "/artists/the-band/songs/song-2",
        title: "Song 2",
        artists: undefined,
        detail: undefined,
        badge: undefined,
        favorite: {
          kind: "song",
          ref: "song-2",
          name: 'favorites.songName {"title":"Song 2","artist":"The Band"}',
        },
      },
    ]);
  });

  it("marks tape, names an unnamed song, and gives the guest and note", () => {
    const [set] = concertSets(
      [
        song(0, { tape: true, title: "Intro" }),
        song(1, { title: "", songSlug: null }),
        song(2, { guest: "Someone", note: "acoustic" }),
      ],
      "the-band",
      NO_PAGES,
      t,
    );
    // A tape is never counted, so it has no page and no star; neither has a song nobody named.
    expect(set?.rows.map((row) => [row.href, row.favorite])).toEqual([
      [undefined, undefined],
      [undefined, undefined],
      ["/artists/the-band/songs/song-2", expect.objectContaining({ ref: "song-2" })],
    ]);
    expect(set?.rows.map((row) => [row.title, row.badge?.text, row.detail])).toEqual([
      ["Intro", "concert.tape", undefined],
      ["concert.unnamed", undefined, undefined],
      ["Song 2", undefined, 'concert.with {"guest":"Someone"} · acoustic'],
    ]);
  });
});

describe("concertSongRows", () => {
  it("lists the songs in one go, each after the first set saying which it is in", () => {
    const rows = concertSongRows(
      [song(0), song(1, { setNumber: 1, encore: 1 })],
      "the-band",
      { artists: [] },
      t,
    );
    expect(rows.map((row) => [row.title, row.at])).toEqual([
      ["Song 0", undefined],
      ["Song 1", 'concert.encore {"number":1}'],
    ]);
  });
});

describe("concertPageView", () => {
  it("names the concert by its venue and links the band's concerts", () => {
    const view = concertPageView({
      concert,
      songs: [],
      pages: { artists: [] },
      t,
      tc,
      signIn: false,
    });
    expect(view).toMatchObject({
      title: 'concert.title {"band":"The Band","place":"Hall"}',
      band: { href: "/artists/the-band", name: "The Band" },
      date: "Apr 12, 2025",
      place: "Hall, Novi Sad, Serbia",
      note: "Rain delay",
      noSongs: true,
      sets: [],
      mark: null,
      favorite: {
        kind: "concert",
        ref: concert.id,
        name: "The Band, Apr 12, 2025, Hall, Novi Sad, Serbia",
      },
    });
  });

  it("offers marking the concert when sign-in is configured", () => {
    const args = { concert, songs: [], pages: { artists: [] }, t, tc };
    expect(concertPageView({ ...args, signIn: true }).mark).toEqual({
      eventId: concert.id,
      labels: { mark: "marks.mark", signIn: "marks.signIn", failed: "marks.failed" },
    });
  });
});

describe("concertRedirect", () => {
  it("keeps the concert's own address and sends any other there", () => {
    expect(concertRedirect({ ref: "the-band", concert: "7-2025-04-12-novi-sad" }, concert)).toBe(
      undefined,
    );
    expect(concertRedirect({ ref: "the-band", concert: "7" }, concert)).toBe(
      "/artists/the-band/live/7-2025-04-12-novi-sad",
    );
    expect(concertRedirect({ ref: "other", concert: "7-2025-04-12-novi-sad" }, concert)).toBe(
      "/artists/the-band/live/7-2025-04-12-novi-sad",
    );
  });
});
