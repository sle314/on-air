import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { DrillList } from "@/components/drill-list";
import { SectionHeading } from "@/components/section-heading";
import { showEpisodeList } from "@/db/queries/episodes";
import { getShow, showParams } from "@/db/queries/shows";
import { showArtistStats, showSongStats } from "@/db/queries/stats";
import { artistRow, episodeRow, songRow } from "@/lib/rows";
import { ARTIST_TABLE, EPISODE_TABLE, firstRows, SONG_TABLE } from "@/lib/table";
import { decoded, type ShowSection, showSectionPath } from "@/lib/urls";

interface Props {
  params: Promise<{ slug: string }>;
}

export const generateStaticParams = showParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const show = await getShow(decoded((await params).slug));
  return { title: show?.name ?? t("notFound.title") };
}

export default async function ShowPage({ params }: Props) {
  const show = await getShow(decoded((await params).slug));
  if (!show) notFound();
  const t = await getTranslations();
  const [songs, artists, episodes] = await Promise.all([
    showSongStats(show.id),
    showArtistStats(show.id),
    showEpisodeList(show.id),
  ]);
  const topSongs = firstRows(songs, SONG_TABLE, TOP);
  const topArtists = firstRows(artists, ARTIST_TABLE, TOP);
  const allLink = (section: ShowSection, text: string) => (
    <Link href={showSectionPath(show.slug, section)} className="text-sm hover:underline">
      {text}
    </Link>
  );
  return (
    <div className="space-y-10">
      {songs.length === 0 ? (
        <p className="text-muted-foreground">
          {show.analysed === 0 ? t("show.notAnalysed") : t("show.noSongs")}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
          <section>
            <SectionHeading action={allLink("songs", t("show.allSongs"))}>
              {t("show.topSongs")}
            </SectionHeading>
            <DrillList rows={topSongs.map((song) => songRow(song, t, { show: show.id }))} />
          </section>
          <section>
            <SectionHeading action={allLink("artists", t("show.allArtists"))}>
              {t("show.topArtists")}
            </SectionHeading>
            <DrillList rows={topArtists.map((artist) => artistRow(artist, t, { show: show.id }))} />
          </section>
        </div>
      )}

      <section>
        <SectionHeading action={allLink("episodes", t("show.allEpisodes"))}>
          {t("show.latestEpisodes")}
        </SectionHeading>
        {episodes.length === 0 ? (
          <p className="text-muted-foreground">{t("episodes.empty")}</p>
        ) : (
          <DrillList
            numbered={false}
            rows={firstRows(episodes, EPISODE_TABLE, LATEST).map((episode) =>
              episodeRow(episode, t, { show: show.id, showName: show.name }),
            )}
          />
        )}
      </section>
    </div>
  );
}

const TOP = 10;
const LATEST = 8;
