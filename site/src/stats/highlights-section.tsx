import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { airDate, countryName } from "@/i18n/format";
import { artistPath } from "@/shared/urls";
import { Bars, Card, decadeBars, Entry, Ranked, Shares, SongName } from "@/stats/highlight-parts";
import {
  catalogues,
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

export async function Highlights({
  songs,
  artists,
  together,
  episodes,
}: {
  songs: ShowSong[];
  artists: ShowArtist[];
  together: SongPair[];
  episodes: number;
}) {
  const [t, tu, tc] = await Promise.all([
    getTranslations("highlights"),
    getTranslations("units"),
    getTranslations("countries"),
  ]);
  const counted = totals(songs, artists);
  const byDecade = decades(songs);
  const year = typicalYear(songs);
  const loved = favourites(artists);
  const deep = catalogues(artists);
  const lasting = evergreens(songs);
  const paired = pairs(together, songs);
  const fromCountries = shares(songs, (song) =>
    song.countries.map((code) => countryName(code, (former) => tc(`former.${former}`))),
  );
  const genres = shares(songs, (song) => [song.genre]);
  const labels = shares(songs, (song) => [song.label]);
  return (
    <section aria-label={t("label")} className="space-y-3">
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title={t("glance")}>
          <p>
            {[
              tu("episodes", { count: episodes }),
              t("airings", { count: counted.airings }),
              tu("songs", { count: counted.songs }),
              t("artists", { count: counted.artists }),
            ].join(" · ")}
          </p>
          <p className="text-muted-foreground">
            {t("airedOnce", {
              count: counted.airedOnce,
              share: counted.airedOnce / counted.songs,
            })}
          </p>
        </Card>
        {loved.length > 0 && (
          <Card title={t("favourites")} note={t("favouritesNote")}>
            <Ranked more={t("showMore")}>
              {loved.map((artist) => (
                <Entry
                  key={artist.id}
                  name={<Link href={artistPath(artist.slug)}>{artist.name}</Link>}
                  value={t("playsOfSongs", { plays: artist.plays, songs: artist.songs })}
                />
              ))}
            </Ranked>
          </Card>
        )}
        {deep.length > 0 && (
          <Card title={t("catalogues")} note={t("cataloguesNote")}>
            <Ranked more={t("showMore")}>
              {deep.map((artist) => (
                <Entry
                  key={artist.id}
                  name={<Link href={artistPath(artist.slug)}>{artist.name}</Link>}
                  value={tu("songs", { count: artist.songs })}
                />
              ))}
            </Ranked>
          </Card>
        )}
        {byDecade.length > 0 && (
          <Card title={t("decades")} note={t("decadesNote")}>
            <Bars bars={decadeBars(byDecade, t)} column={t("decadeColumn")} t={t} />
            {year !== null && (
              <p className="text-muted-foreground">{t("typicalYear", { year: String(year) })}</p>
            )}
            <p className="pt-1 font-medium">{t("oldest")}</p>
            <Ranked more={t("showMore")}>
              {oldest(songs).map((song) => (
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
            <Ranked more={t("showMore")}>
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
                />
              ))}
            </Ranked>
          </Card>
        )}
        {paired.length > 0 && (
          <Card title={t("together")} note={t("togetherNote")}>
            <Ranked more={t("showMore")}>
              {paired.map(([first, second, count]) => (
                <Entry
                  key={`${first.recording} ${second.recording}`}
                  name={
                    <>
                      <SongName song={first} />
                      <SongName song={second} />
                    </>
                  }
                  value={t("inEpisodes", { count })}
                />
              ))}
            </Ranked>
          </Card>
        )}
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
