import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Artwork } from "@/artwork/artwork";
import { DrillList } from "@/drill/drill-list";
import { episodePageView, episodeRedirect } from "@/episode/episode-page.helpers";
import {
  ApproximateNote,
  EpisodeFacts,
  EpisodeListenLink,
  EpisodeShowLink,
  IncompleteListLink,
  IncompleteNote,
} from "@/episode/episode-page.style";
import { episodeMetadata } from "@/episode/episode-seo";
import { EpisodeStatus } from "@/episode/episode-status";
import { getEpisode, tracklist } from "@/episode/queries";
import { FavoriteStar } from "@/favorites/favorite-star";
import { episodeParams } from "@/routes/params";
import { DetailHeader, DetailPage } from "@/shared/detail-page";
import { ListNote } from "@/shared/list-page";
import { fromRef } from "@/shared/ref";
import { SectionHeading } from "@/shared/section-heading";

interface Props {
  params: Promise<{ ref: string }>;
}

export const generateStaticParams = episodeParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const episode = await fromRef(params, getEpisode);
  if (!episode) return { title: t("notFound.title") };
  return episodeMetadata(episode, episode.analysed ? await tracklist(episode.id) : []);
}

export default async function EpisodePage({ params }: Props) {
  const episode = await fromRef(params, getEpisode);
  if (!episode) notFound();
  const canonical = episodeRedirect((await params).ref, episode);
  if (canonical) permanentRedirect(canonical);
  const t = await getTranslations();
  const songs = episode.analysed ? await tracklist(episode.id) : [];
  const view = episodePageView(episode, songs, t);
  return (
    <DetailPage>
      <DetailHeader
        picture={<Artwork src={episode.imageUrl} alt="" sizes="160px" placement="pageHeader" />}
        above={
          view.show && <EpisodeShowLink href={view.show.href}>{view.show.name}</EpisodeShowLink>
        }
        title={episode.title}
        action={<FavoriteStar favorite={view.favorite} name={view.favoriteName} />}
      >
        <EpisodeFacts>
          <span>{view.aired}</span>
          <span>{view.duration}</span>
          <EpisodeStatus episode={episode} />
          {view.listen && (
            <EpisodeListenLink href={view.listen.href} label={view.listen.label}>
              {t("episode.listen")}
            </EpisodeListenLink>
          )}
        </EpisodeFacts>
      </DetailHeader>

      <section>
        <SectionHeading>{t("episode.tracklist")}</SectionHeading>
        {!episode.analysed ? (
          <ListNote>{t("episode.notAnalysedBody")}</ListNote>
        ) : (
          <>
            {episode.incomplete && (
              <IncompleteNote>
                {t("episode.incompleteBody")}{" "}
                <IncompleteListLink>{t("incomplete.seeAll")}</IncompleteListLink>
              </IncompleteNote>
            )}
            {view.noSongs ? (
              <ListNote>{t("episode.noSongs")}</ListNote>
            ) : (
              <DrillList above={["episode"]} numbered={false} rows={view.songRows} />
            )}
            <ApproximateNote>{t("episode.approximate")}</ApproximateNote>
          </>
        )}
      </section>
    </DetailPage>
  );
}
