import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Artwork } from "@/components/artwork";
import { DrillList } from "@/components/drill-list";
import { EpisodeStatus } from "@/components/episode-status";
import { SectionHeading } from "@/components/section-heading";
import { getEpisode, tracklist } from "@/db/queries/episodes";
import { episodeParams } from "@/db/queries/routes";
import { airDate, approximateTime, duration } from "@/i18n/format";
import { fromRef } from "@/lib/ref";
import { songRow } from "@/lib/rows";
import { hostName, showPath, webUrl } from "@/lib/urls";

interface Props {
  params: Promise<{ ref: string }>;
}

export const generateStaticParams = episodeParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const episode = await fromRef(params, getEpisode);
  return { title: episode?.title ?? t("notFound.title") };
}

export default async function EpisodePage({ params }: Props) {
  const episode = await fromRef(params, getEpisode);
  if (!episode) notFound();
  const t = await getTranslations();
  const songs = episode.analysed ? await tracklist(episode.id) : [];
  const source = webUrl(episode.url);
  return (
    <div className="space-y-10">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end">
        <Artwork src={episode.imageUrl} alt="" sizes="160px" className="w-40 shrink-0" header />
        <div className="space-y-2">
          {episode.showSlug && episode.showName && (
            <Link
              href={showPath(episode.showSlug)}
              className="text-sm text-muted-foreground hover:underline"
            >
              {episode.showName}
            </Link>
          )}
          <h1 className="font-heading text-3xl font-semibold tracking-tight">{episode.title}</h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span>{airDate(episode.airDate)}</span>
            <span>{duration(episode.durationS)}</span>
            <EpisodeStatus episode={episode} />
            {source && (
              <a
                href={source}
                className="hover:underline"
                rel="noopener noreferrer"
                target="_blank"
                aria-label={t("episode.listenTo", {
                  date: airDate(episode.airDate),
                  host: hostName(source),
                })}
              >
                {t("episode.listen")}
              </a>
            )}
          </p>
        </div>
      </header>

      <section>
        <SectionHeading>{t("episode.tracklist")}</SectionHeading>
        {!episode.analysed ? (
          <p className="text-muted-foreground">{t("episode.notAnalysedBody")}</p>
        ) : (
          <>
            {episode.incomplete && (
              <p className="mb-3 text-sm text-muted-foreground">
                {t("episode.incompleteBody")}{" "}
                <Link href="/incomplete" className="underline hover:text-foreground">
                  {t("incomplete.seeAll")}
                </Link>
              </p>
            )}
            {songs.length === 0 ? (
              <p className="text-muted-foreground">{t("episode.noSongs")}</p>
            ) : (
              <DrillList
                above={["episode"]}
                numbered={false}
                rows={songs.map((song) =>
                  songRow(song, t, {
                    at: t("song.appearsAt", { time: approximateTime(song.startS) }),
                    key: `${song.startS}-${song.trackId}`,
                  }),
                )}
              />
            )}
            <p className="mt-3 text-xs text-muted-foreground">{t("episode.approximate")}</p>
          </>
        )}
      </section>
    </div>
  );
}
