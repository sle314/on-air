import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Artwork } from "@/artwork/artwork";
import { FavoriteStar } from "@/favorites/favorite-star";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { DetailFacts, DetailHeader, DetailHighlightsLink } from "@/shared/detail-page";
import { SegmentTabs } from "@/shared/segment-tabs";
import { showFromParams } from "@/show/from-params";
import { showHeaderView } from "@/show/show-header.helpers";
import {
  HeaderLoadingRow,
  HeaderLoadingStack,
  ShowDescription,
  TabLoading,
  TabsLoadingRow,
} from "@/show/show-header.style";

/** A show's name, artwork and progress, a link to its stats, and tabs for its sections. */
export async function ShowHeader({ params }: { params: Promise<{ slug: string }> }) {
  const show = await showFromParams(params);
  if (!show) notFound();
  const t = await getTranslations();
  const view = showHeaderView(show, t);
  return (
    <>
      <DetailHeader
        picture={<Artwork src={show.imageUrl} alt="" sizes="160px" placement="pageHeader" />}
        title={show.name}
        action={<FavoriteStar favorite={view.favorite} />}
      >
        {show.description && <ShowDescription>{show.description}</ShowDescription>}
        <DetailFacts>
          {view.progress}
          {view.incomplete}
        </DetailFacts>
        {view.highlightsHref && (
          <DetailHighlightsLink href={view.highlightsHref}>
            {t("stats.seeHighlights")}
          </DetailHighlightsLink>
        )}
      </DetailHeader>
      <SegmentTabs label={t("tabs.label")} tabs={view.tabs} />
    </>
  );
}

/** Purely visual: the section below it says the page is loading. */
export function ShowHeaderLoading() {
  return (
    <HeaderLoadingStack>
      <HeaderLoadingRow>
        <SkeletonGrid width="artwork" noShrink />
        <SkeletonGrid rows={2} variant="line" width="longTitle" />
      </HeaderLoadingRow>
      <TabsLoadingRow>
        <TabLoading>
          <SkeletonGrid variant="line" width="tabs" />
        </TabLoading>
      </TabsLoadingRow>
    </HeaderLoadingStack>
  );
}
