import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Artwork } from "@/artwork/artwork";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { showFromParams } from "@/show/from-params";
import { showHeaderView } from "@/show/show-header.helpers";
import {
  HeaderLoadingRow,
  HeaderLoadingStack,
  ShowDescription,
  ShowHeaderDetails,
  ShowHeaderRow,
  ShowProgress,
  ShowTitle,
  TabLoading,
  TabsLoadingRow,
} from "@/show/show-header.style";
import { ShowTabs } from "@/show/show-tabs";

/** A show's name, artwork and progress, with tabs for its sections. */
export async function ShowHeader({ params }: { params: Promise<{ slug: string }> }) {
  const show = await showFromParams(params);
  if (!show) notFound();
  const t = await getTranslations();
  const view = showHeaderView(show, t);
  return (
    <>
      <ShowHeaderRow>
        <Artwork src={show.imageUrl} alt="" sizes="160px" placement="pageHeader" />
        <ShowHeaderDetails>
          <ShowTitle>{show.name}</ShowTitle>
          {show.description && <ShowDescription>{show.description}</ShowDescription>}
          <ShowProgress>
            {view.progress}
            {view.incomplete}
          </ShowProgress>
        </ShowHeaderDetails>
      </ShowHeaderRow>
      <ShowTabs label={t("tabs.label")} tabs={view.tabs} />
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
