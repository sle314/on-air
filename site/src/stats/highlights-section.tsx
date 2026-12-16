import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { airDate, countryName } from "@/i18n/format";
import { MoreList } from "@/shared/more-list";
import { artistPath, songPath } from "@/shared/urls";
import {
  catalogues,
  type Decade,
  decades,
  evergreens,
  favourites,
  oldest,
  pairs,
  releaseYear,
  type Share,
  shares,
  totals,
  typicalYear,
} from "@/stats/highlights";
import type { ShowArtist, ShowSong, SongPair } from "@/stats/queries";

type Text = Awaited<ReturnType<typeof getTranslations<"highlights">>>;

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
            <DecadeBars decades={byDecade} t={t} />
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

function Card({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="space-y-2 rounded-lg border p-4 text-sm">
      <div>
        <h3 className="font-heading font-semibold">{title}</h3>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      {children}
    </div>
  );
}

const Ranked = ({ children, more }: { children: ReactNode[]; more: string }) => (
  <MoreList items={children} more={more} />
);

function Entry({ name, value }: { name: ReactNode; value: string }) {
  return (
    <li className="flex items-baseline justify-between gap-3">
      <span className="min-w-0 [&_a]:hover:underline">{name}</span>
      <span className="shrink-0 text-right text-muted-foreground tabular-nums">{value}</span>
    </li>
  );
}

function SongName({ song }: { song: ShowSong }) {
  return (
    <span className="block truncate">
      <Link href={songPath(song.slug)}>{song.title}</Link>
      <span className="text-muted-foreground">
        {" · "}
        {song.artist}
      </span>
    </span>
  );
}

function Shares({ shares: listed, t }: { shares: Share[]; t: Text }) {
  return (
    <Ranked more={t("showMore")}>
      {listed.map((entry) => (
        <Entry key={entry.name} name={entry.name} value={t("share", { share: entry.share })} />
      ))}
    </Ranked>
  );
}

/** One bar per decade, its height its airings; the table beside it is for screen readers. */
function DecadeBars({ decades: found, t }: { decades: Decade[]; t: Text }) {
  const most = Math.max(...found.map((decade) => decade.plays));
  return (
    <>
      <div className="flex h-28 items-end gap-0.5" aria-hidden>
        {found.map((decade) => {
          const label = t("decadePlays", { start: String(decade.start), count: decade.plays });
          return (
            <div
              key={decade.start}
              className="group flex h-full min-w-0 flex-1 flex-col"
              title={label}
            >
              <div className="flex flex-1 items-end">
                <div
                  className="mx-auto w-full max-w-8 rounded-t bg-primary/70 group-hover:bg-primary"
                  style={{ height: `${(decade.plays / most) * 100}%` }}
                />
              </div>
              <span className="pt-1 text-center text-[10px] text-muted-foreground">
                {t("decade", { start: String(decade.start % 100).padStart(2, "0") })}
              </span>
            </div>
          );
        })}
      </div>
      <table className="sr-only">
        <thead>
          <tr>
            <th>{t("decadeColumn")}</th>
            <th>{t("airingsColumn")}</th>
          </tr>
        </thead>
        <tbody>
          {found.map((decade) => (
            <tr key={decade.start}>
              <td>{t("decade", { start: String(decade.start) })}</td>
              <td>{decade.plays}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
