import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArtistHeader } from "@/artist/artist-header";
import { artistHubOf } from "@/artist/artist-hub";
import { artistRadioPageView } from "@/artist/artist-radio-page.helpers";
import {
  RadioShows,
  ShowPart,
  ShowPartBody,
  ShowPartFacts,
  ShowPartLink,
  ShowPartName,
  ShowPartSummary,
} from "@/artist/artist-radio-page.style";
import { artistShows, artistSongs } from "@/artist/queries";
import { DrillList } from "@/drill/drill-list";
import { HIDDEN } from "@/live/live-seo";
import { liveParams } from "@/routes/params";
import { pageMetadata } from "@/seo/metadata";
import { DetailPage } from "@/shared/detail-page";
import { ListNote } from "@/shared/list-page";
import { artistRadioPath } from "@/shared/urls";

interface Props {
  params: Promise<{ ref: string }>;
}

export const generateStaticParams = liveParams;

/** Only a band with concerts has this tab; any other artist's page already is its radio. */
async function radioHubOf(params: Props["params"]) {
  const hub = await artistHubOf(params);
  return hub?.radio && hub.live ? { ...hub, radio: hub.radio } : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const hub = await radioHubOf(params);
  if (!hub) return { title: t("notFound.title") };
  const metadata = await pageMetadata({
    title: t("artist.radioTitle", { name: hub.name }),
    description: t("seo.artistRadio", { name: hub.name }),
    path: artistRadioPath(hub.slug),
  });
  // A band with concerts is kept locally only, so none of its pages is for search engines.
  return { ...metadata, ...HIDDEN };
}

export default async function ArtistRadioPage({ params }: Props) {
  const hub = await radioHubOf(params);
  if (!hub) notFound();
  const t = await getTranslations();
  const shows = await artistShows(hub.radio.id);
  const parts = await Promise.all(
    shows.map(async (show) => ({
      show,
      songs: await artistSongs(hub.radio.id, { series: show.id }),
    })),
  );
  const view = artistRadioPageView(parts, t);
  return (
    <DetailPage>
      <ArtistHeader hub={hub} tab="radio" />
      {view.empty ? (
        <ListNote>{t("artist.showsEmpty")}</ListNote>
      ) : (
        <RadioShows>
          {view.shows.map((show) => (
            <ShowPart key={show.key} open={show.open}>
              <ShowPartSummary>
                <ShowPartName>{show.name}</ShowPartName>
                {show.facts && <ShowPartFacts>{show.facts}</ShowPartFacts>}
              </ShowPartSummary>
              <ShowPartBody>
                <ShowPartLink href={show.href}>{t("artist.seeShow")}</ShowPartLink>
                <DrillList above={["artist"]} rows={show.rows} />
              </ShowPartBody>
            </ShowPart>
          ))}
        </RadioShows>
      )}
    </DetailPage>
  );
}
