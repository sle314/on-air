import { describe, expect, it } from "vitest";
import type { BandConcert, LiveSeries, SetlistPlay } from "@/live/queries";
import { markedBands, myConcertsView, pickFromMarks } from "@/marks/my-concerts.helpers";
import { bandConcert, liveSeries } from "@/testing/live-rows";
import { songStat } from "@/testing/stats-rows";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;
const tc = (key: string) => key;

const band = liveSeries({
  concerts: 3,
  known: 3,
  songs: 3,
  firstDate: "2024-01-01",
  lastDate: "2025-06-01",
});

const song = (recording: string, episodes: number, lastAired: string) =>
  songStat(recording, {
    slug: recording.toLowerCase(),
    artist: "The Band",
    plays: episodes,
    episodes,
    firstAired: "2024-01-01",
    lastAired,
  });

const concert = (id: number, date: string, city: string, songCount = 2) =>
  bandConcert({
    id,
    date,
    venue: "Hall",
    city,
    country: "HR",
    songs: songCount,
    cityId: city === "Split" ? 1 : 2,
  });

const play = (at: number, date: string, recording: string): SetlistPlay => ({
  concert: at,
  date,
  recording,
  encore: false,
});

// Three concerts; the visitor went to the last two.
const plays = [
  play(1, "2024-01-01", "Old"),
  play(1, "2024-01-01", "Never"),
  play(2, "2025-01-01", "Old"),
  play(2, "2025-01-01", "New"),
  play(2, "2025-01-01", "Old"),
  play(3, "2025-06-01", "Old"),
  play(3, "2025-06-01", "Once"),
];
const songs = [
  song("Old", 3, "2025-06-01"),
  song("New", 1, "2025-01-01"),
  song("Once", 1, "2025-06-01"),
  song("Never", 1, "2024-01-01"),
];
const other: LiveSeries = { ...band, id: 5, name: "Another", artistSlug: "another" };
const ofOther = (marked: BandConcert): BandConcert => ({
  ...marked,
  seriesId: 5,
  bandName: "Another",
  artistSlug: "another",
});

const marked = [
  { ...concert(3, "2025-06-01", "Split"), tour: "Big Tour" },
  { ...concert(2, "2025-01-01", "Zagreb"), tour: "Big Tour" },
];
const mine = {
  pickedConcerts: marked,
  marked,
  bands: [{ band, count: 2 }],
  picked: {
    band,
    plays,
    songs,
    // The visitor's two concerts were one tour's, the first concert none.
    concerts: [
      concert(1, "2024-01-01", "Pula"),
      { ...concert(2, "2025-01-01", "Zagreb"), tour: "Big Tour" },
      { ...concert(3, "2025-06-01", "Split"), tour: "Big Tour" },
    ],
    albums: [
      {
        id: 1,
        title: "First Album",
        released: "2020-05-01",
        songs: [
          { title: "Old", recordings: ["Old"] },
          { title: "Never", recordings: ["Never"] },
        ],
      },
      { id: 2, title: "Announced", released: null, songs: [] },
    ],
  },
};

function bandOf(view: ReturnType<typeof myConcertsView>) {
  if (!view.band) throw new Error("no band shown");
  return view.band;
}

const entries = (view: ReturnType<typeof myConcertsView>, key: string) =>
  bandOf(view)
    .lists.find((list) => list.key === key)
    ?.entries.map((entry) => [entry.name, entry.value]);

describe("markedBands", () => {
  it("lists the bands marked, the most marked first, then by name", () => {
    const third: LiveSeries = { ...band, id: 6, name: "A Band" };
    const concerts = [
      ofOther(concert(9, "2025-02-01", "Pula")),
      ...marked,
      { ...concert(10, "2025-03-01", "Pula"), seriesId: 6 },
    ];
    expect(
      markedBands([band, other, third], concerts).map((found) => [found.band.name, found.count]),
    ).toEqual([
      ["The Band", 2],
      ["A Band", 1],
      ["Another", 1],
    ]);
  });
});

describe("pickFromMarks", () => {
  const theirs = ofOther(concert(9, "2025-02-01", "Pula"));

  it("keeps the concerts to the picked band, counting every band's", () => {
    const picked = pickFromMarks([band, other], [...marked, theirs], "5");
    expect(picked.picked?.id).toBe(5);
    expect(picked.pickedConcerts.map((found) => found.id)).toEqual([9]);
    expect(picked.bands.map((found) => [found.band.id, found.count])).toEqual([
      [4, 2],
      [5, 1],
    ]);
  });

  it("falls back to the most marked band for an unknown one", () => {
    const picked = pickFromMarks([band, other], [...marked, theirs], "77");
    expect(picked.picked?.id).toBe(4);
    expect(picked.pickedConcerts.map((found) => found.id)).toEqual([3, 2]);
  });

  it("picks nothing with no marks", () => {
    expect(pickFromMarks([band, other], [], null)).toEqual({
      pickedConcerts: [],
      marked: [],
      bands: [],
      picked: null,
    });
  });
});

describe("myConcertsView", () => {
  const view = myConcertsView({ mine, t, tc });

  it("counts the visitor's concerts, songs, places and longest wait of the band", () => {
    expect(bandOf(view).figures.map((figure) => figure.value)).toEqual([
      "2",
      "3",
      'myConcerts.coverageValue {"share":0.75,"under":"no"}',
      "1",
      "2",
      "1",
      'myConcerts.waitMonths {"count":5}',
    ]);
  });

  it("names the band and links its page, with no picker for one band", () => {
    expect(bandOf(view)).toMatchObject({
      name: "The Band",
      href: "/artists/the-band",
      picker: null,
    });
    expect(bandOf(view).yours.title).toBe('myConcerts.yours {"band":"The Band"}');
    // The years show for one band too, even within one year.
    expect(view.years?.entries.map((entry) => entry.name)).toEqual(["2025"]);
    expect(bandOf(view).years.bars.length).toBeGreaterThan(0);
  });

  it("offers every marked band, with its count, showing the one picked", () => {
    const two = myConcertsView({
      mine: {
        pickedConcerts: [ofOther(concert(9, "2025-02-01", "Pula"))],
        marked: [...marked, ofOther(concert(9, "2025-02-01", "Pula"))],
        picked: { band: other, plays: [], songs: [], concerts: [], albums: [] },
        bands: [
          { band, count: 2 },
          { band: other, count: 1 },
        ],
      },
      t,
      tc,
    });
    expect(bandOf(two).name).toBe("Another");
    expect(bandOf(two).picker).toEqual({
      param: "band",
      label: "myConcerts.bandLabel",
      picked: "5",
      options: [
        { value: "4", text: 'myConcerts.bandOption {"band":"The Band","count":2}' },
        { value: "5", text: 'myConcerts.bandOption {"band":"Another","count":1}' },
      ],
    });
  });

  it("ranks songs by how many of the visitor's concerts they were heard at, once a concert", () => {
    expect(entries(view, "heard")).toEqual([
      ["Old", 'myConcerts.concertCount {"count":2}'],
      ["New", 'myConcerts.concertCount {"count":1}'],
      ["Once", 'myConcerts.concertCount {"count":1}'],
    ]);
  });

  it("finds the debuts and rarities caught, newest first, leaving out what came before", () => {
    expect(entries(view, "debuts")).toEqual([
      ["Once", "Jun 1, 2025"],
      ["New", "Jan 1, 2025"],
    ]);
    expect(entries(view, "rarities")).toEqual([
      ["Once", 'myConcerts.concertCount {"count":1}'],
      ["New", 'myConcerts.concertCount {"count":1}'],
    ]);
  });

  it("ranks the visitor's concerts by the songs caught there, a debut and rarity at once counted once", () => {
    expect(entries(view, "luckiest")).toEqual([
      ["Jan 1, 2025", 'myConcerts.findCount {"count":2}'],
      ["Jun 1, 2025", 'myConcerts.findCount {"count":1}'],
    ]);
  });

  it("finds a song first played on a tour at the visitor's concert, after its debut before it", () => {
    const list = bandOf(view).lists.find((found) => found.key === "tourDebuts");
    expect(list?.entries.map((entry) => [entry.name, entry.value, entry.detail])).toEqual([
      ["Old", "Jan 1, 2025", "Big Tour"],
    ]);
  });

  it("lists the songs heard at every one of the visitor's concerts, and no pair heard just once", () => {
    expect(entries(view, "everyConcert")).toEqual([["Old", 'myConcerts.concertCount {"count":2}']]);
    expect(entries(view, "together")).toBeUndefined();
  });

  it("lists the tours of the visitor's concerts", () => {
    expect(entries(view, "tours")).toEqual([["Big Tour", 'myConcerts.concertCount {"count":2}']]);
  });

  it("lists the band's songs not heard yet, and those heard at the fewest concerts", () => {
    expect(entries(view, "toCatch")).toEqual([["Never", 'myConcerts.concertCount {"count":1}']]);
    // An album with no songs listed yet is left out.
    expect(entries(view, "albums")).toEqual([
      ["First Album", 'myConcerts.albumHeard {"heard":1,"total":2,"share":0.5,"under":"no"}'],
    ]);
    expect(entries(view, "least")).toEqual([
      ["New", 'myConcerts.concertCount {"count":1}'],
      ["Once", 'myConcerts.concertCount {"count":1}'],
      ["Old", 'myConcerts.concertCount {"count":2}'],
    ]);
  });

  it("counts a song first played at the band's first known setlist as a debut", () => {
    const first = myConcertsView({
      mine: {
        pickedConcerts: [concert(7, "2024-03-01", "Pula")],
        marked: [],
        bands: [{ band, count: 1 }],
        picked: {
          band,
          plays: [play(7, "2024-03-01", "Start"), play(8, "2025-03-01", "Later")],
          songs: [song("Start", 1, "2024-03-01"), song("Later", 1, "2025-03-01")],
          concerts: [],
          albums: [],
        },
      },
      t,
      tc,
    });
    expect(entries(first, "debuts")).toEqual([["Start", "Mar 1, 2024"]]);
  });

  it("lists every concert as a row to unmark, the latest first, without the band's name", () => {
    expect(bandOf(view).yours.rows.map((row) => [row.href, row.concert])).toEqual([
      [
        "/artists/the-band/live/3-2025-06-01-split",
        { id: 3, name: "Jun 1, 2025, Hall, Split, Croatia", unmark: true },
      ],
      [
        "/artists/the-band/live/2-2025-01-01-zagreb",
        { id: 2, name: "Jan 1, 2025, Hall, Zagreb, Croatia", unmark: true },
      ],
    ]);
  });

  it("says no setlist is known, instead of counting songs, when none of the concerts has one", () => {
    const unknown = myConcertsView({
      mine: {
        pickedConcerts: [concert(4, "2025-04-11", "Split", 0)],
        marked: [],
        bands: [{ band, count: 1 }],
        picked: { band, plays: [], songs, concerts: [], albums: [] },
      },
      t,
      tc,
    });
    expect(bandOf(unknown).noSetlists).toBe('myConcerts.noSetlists {"band":"The Band"}');
    expect(bandOf(unknown).figures.map((figure) => figure.label)).toEqual([
      "myConcerts.concerts",
      "myConcerts.countries",
      "myConcerts.cities",
    ]);
    expect(bandOf(view).noSetlists).toBeNull();
  });

  it("shows no band with no concerts marked", () => {
    expect(
      myConcertsView({ mine: { pickedConcerts: [], marked: [], bands: [], picked: null }, t, tc })
        .band,
    ).toBeNull();
  });
});
