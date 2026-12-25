import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { signInOn } from "@/account/sign-in-settings";
import { creditedArtistSlugs } from "@/artist/queries";
import { DrillList } from "@/drill/drill-list";
import { FavoriteStar } from "@/favorites/favorite-star";
import { concertPageView, concertRedirect } from "@/live/concert-page.helpers";
import {
  ConcertBandLink,
  ConcertFacts,
  ConcertNote,
  ConcertSets,
  SetHeading,
} from "@/live/concert-page.style";
import { concertMetadata } from "@/live/live-seo";
import { concertSongs, getConcert } from "@/live/queries";
import { ConcertMark } from "@/marks/concert-mark";
import { concertParams } from "@/routes/params";
import { DetailHeader, DetailPage } from "@/shared/detail-page";
import { ListNote } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";
import { parseRef } from "@/shared/urls";
import { airedSongSlugs } from "@/song/queries";

interface Props {
  params: Promise<{ ref: string; concert: string }>;
}

export const generateStaticParams = concertParams;

async function concertOf(params: Props["params"]) {
  const id = parseRef((await params).concert)?.id;
  return id === undefined ? undefined : getConcert(id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const concert = await concertOf(params);
  if (!concert) return { title: t("notFound.title") };
  return concertMetadata(concert);
}

export default async function ConcertPage({ params }: Props) {
  const concert = await concertOf(params);
  if (!concert) notFound();
  const own = concertRedirect(await params, concert);
  if (own) permanentRedirect(own);
  const [t, tc, songs, songPages, artistPages] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    concertSongs(concert.id),
    airedSongSlugs(),
    creditedArtistSlugs(),
  ]);
  const view = concertPageView({
    concert,
    songs,
    pages: { songs: songPages, artists: artistPages },
    t,
    tc,
    signIn: signInOn(),
  });
  return (
    <DetailPage>
      <DetailHeader
        picture={null}
        above={<ConcertBandLink href={view.band.href}>{view.band.name}</ConcertBandLink>}
        title={view.title}
        action={<FavoriteStar favorite={view.favorite} name={view.favoriteName} />}
      >
        <ConcertFacts>
          <span>{view.date}</span>
          <span>{view.place}</span>
          {view.tour && <span>{view.tour}</span>}
        </ConcertFacts>
        {view.note && <ConcertNote>{view.note}</ConcertNote>}
        {view.mark && <ConcertMark eventId={view.mark.eventId} labels={view.mark.labels} />}
      </DetailHeader>
      <section>
        <SectionHeading>{t("concert.songs")}</SectionHeading>
        {view.noSongs ? (
          <ListNote>{t("concert.noSongs")}</ListNote>
        ) : (
          <ConcertSets>
            {view.sets.map((set) => (
              <div key={set.key}>
                {set.heading && <SetHeading>{set.heading}</SetHeading>}
                <DrillList rows={set.rows} start={set.start} />
              </div>
            ))}
          </ConcertSets>
        )}
      </section>
    </DetailPage>
  );
}
