import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { airDate, countryName } from "@/i18n/format";
import { artistPath } from "@/shared/urls";
import { type AiredIn, sharedEpisodes, songsByArtist } from "@/stats/aired-in";
import {
  Bars,
  Card,
  decadeBars,
  Entry,
  EpisodeDates,
  Glance,
  percentOf,
  Ranked,
  Shares,
  SongName,
  SongPlays,
} from "@/stats/highlight-parts";
import {
  catalogues,
  decadeSongs,
  decades,
  evergreens,
  favourites,
  oldest,
  pairs,
  releaseYear,
  shares,
  totals,
  typicalYear,
} from "@/stats/highlights";
import type { ShowArtist, ShowSong, SongPair } from "@/stats/queries";

/** How many songs a decade's bar lists. */
const DECADE_SONGS = 10;

export async function Highlights({
  songs,
  artistSongs,
  artists,
  together,
  episodes,
  aired,
}: {
  songs: ShowSong[];
  /** The songs `artists` were counted from, which their panels list. */
  artistSongs: ShowSong[];
  artists: ShowArtist[];
  together: SongPair[];
  episodes: number;
  aired: AiredIn;
}) {
  const [t, tf, tu, tc] = await Promise.all([
    getTranslations("highlights"),
    getTranslations("highlights.figure"),
    getTranslations("units"),
    getTranslations("countries"),
  ]);
  const counted = totals(songs, artists);
  const byDecade = decades(songs);
  const year = typicalYear(songs);
  const oldestAired = oldest(songs);
  const loved = favourites(artists);
  const deep = catalogues(artists);
  const lasting = evergreens(songs);
  const paired = pairs(together, songs);
  const fromCountries = shares(songs, (song) =>
    song.countries.map((code) => countryName(code, (former) => tc(`former.${former}`))),
  );
  const genres = shares(songs, (song) => [song.genre]);
  const labels = shares(songs, (song) => [song.label]);
  const byArtist = songsByArtist(artistSongs);
  const plays = (count: number) => tu("plays", { count });
  const songsOf = (artist: ShowArtist) => ({
    title: t("panel.songsBy", { name: artist.name }),
    content: <SongPlays songs={byArtist.get(artist.id) ?? []} plays={plays} />,
  });
  return (
    <section aria-label={t("label")} className="space-y-4">
      <Glance
        title={t("glance")}
        beside={
          byDecade.length > 0 && (
            <Card title={t("decades")} note={t("decadesNote")}>
              <Bars
                bars={decadeBars(byDecade, t, (decade) => ({
                  title: t("panel.decadeSongs", { start: String(decade.start) }),
                  content: (
                    <SongPlays
                      songs={decadeSongs(songs, decade.start, DECADE_SONGS)}
                      plays={plays}
                      byline
                    />
                  ),
                }))}
                column={t("decadeColumn")}
                t={t}
              />
              {year !== null && (
                <p className="text-muted-foreground">{t("typicalYear", { year: String(year) })}</p>
              )}
            </Card>
          )
        }
        figures={[
          { label: tf("episodes"), value: tf("number", { value: episodes }) },
          { label: tf("airings"), value: tf("number", { value: counted.airings }) },
          { label: tf("songs"), value: tf("number", { value: counted.songs }) },
          { label: tf("artists"), value: tf("number", { value: counted.artists }) },
          ...(episodes > 0
            ? [
                {
                  label: tf("perEpisode"),
                  value: tf("decimal", { value: counted.airings / episodes }),
                },
              ]
            : []),
          ...(counted.songs > 0
            ? [
                {
                  label: tf("songsOnce"),
                  value: tf("percent", percentOf(counted.airedOnce / counted.songs)),
                  note: tu("songs", { count: counted.airedOnce }),
                },
              ]
            : []),
          ...(counted.artists > 0
            ? [
                {
                  label: tf("artistsOnce"),
                  value: tf("percent", percentOf(counted.artistsOnce / counted.artists)),
                  note: t("artistCount", { count: counted.artistsOnce }),
                },
              ]
            : []),
          ...(counted.countries > 0
            ? [{ label: tf("countries"), value: tf("number", { value: counted.countries }) }]
            : []),
          ...(counted.released
            ? [
                {
                  label: tf("released"),
                  value: tf("yearSpan", {
                    first: String(counted.released.first),
                    last: String(counted.released.last),
                  }),
                },
              ]
            : []),
        ]}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {loved.length > 0 && (
          <Card title={t("favourites")} note={t("favouritesNote")}>
            <Ranked>
              {loved.map((artist) => (
                <Entry
                  key={artist.id}
                  name={<Link href={artistPath(artist.slug)}>{artist.name}</Link>}
                  value={t("playsOfSongs", { plays: artist.plays, songs: artist.songs })}
                  opens={songsOf(artist)}
                />
              ))}
            </Ranked>
          </Card>
        )}
        {deep.length > 0 && (
          <Card title={t("catalogues")} note={t("cataloguesNote")}>
            <Ranked>
              {deep.map((artist) => (
                <Entry
                  key={artist.id}
                  name={<Link href={artistPath(artist.slug)}>{artist.name}</Link>}
                  value={tu("songs", { count: artist.songs })}
                  opens={songsOf(artist)}
                />
              ))}
            </Ranked>
          </Card>
        )}
        {oldestAired.length > 0 && (
          <Card title={t("oldest")} note={t("oldestNote")}>
            <Ranked>
              {oldestAired.map((song) => (
                <Entry
                  key={song.recording}
                  name={<SongName song={song} />}
                  value={String(releaseYear(song))}
                />
              ))}
            </Ranked>
          </Card>
        )}
        {lasting.length > 0 && (
          <Card title={t("evergreens")} note={t("evergreensNote")}>
            <Ranked>
              {lasting.map((song) => (
                <Entry
                  key={song.recording}
                  name={
                    <>
                      <SongName song={song} />
                      <span className="block text-xs text-muted-foreground">
                        {t("span", {
                          first: airDate(song.firstAired),
                          last: airDate(song.lastAired),
                        })}
                      </span>
                    </>
                  }
                  value={tu("plays", { count: song.plays })}
                  opens={{
                    title: t("panel.episodesWith", { name: song.title }),
                    content: <EpisodeDates episodes={aired.get(song.recording) ?? []} t={t} />,
                  }}
                />
              ))}
            </Ranked>
          </Card>
        )}
        {paired.length > 0 && (
          <Card title={t("together")} note={t("togetherNote")}>
            <Ranked>
              {paired.map(([first, second, count]) => (
                <Entry
                  key={`${first.recording} ${second.recording}`}
                  name={
                    <span className="block space-y-1 border-l-2 border-muted-foreground/30 pl-2.5">
                      <SongName song={first} />
                      <SongName song={second} />
                    </span>
                  }
                  value={t("inEpisodes", { count })}
                  opens={{
                    title: t("panel.episodesWithBoth"),
                    content: (
                      <EpisodeDates
                        episodes={sharedEpisodes(aired, first.recording, [second.recording]).map(
                          (episode) => ({ ...episode, plays: 1 }),
                        )}
                        t={t}
                      />
                    ),
                  }}
                />
              ))}
            </Ranked>
          </Card>
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {fromCountries.length > 0 && (
          <Card title={t("countries")} note={t("countriesNote")}>
            <Shares shares={fromCountries} t={t} />
          </Card>
        )}
        {genres.length > 0 && (
          <Card title={t("genres")}>
            <Shares shares={genres} t={t} />
          </Card>
        )}
        {labels.length > 0 && (
          <Card title={t("labels")}>
            <Shares shares={labels} t={t} />
          </Card>
        )}
      </div>
    </section>
  );
}
