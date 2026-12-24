import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { signInSettings } from "@/account/sign-in-settings";
import { HIDDEN } from "@/live/live-seo";
import { PAGE_HEADING } from "@/marks/my-concerts.helpers";
import { MyConcertsLoading } from "@/marks/my-concerts-loading";
import { MyConcertsSection } from "@/marks/my-concerts-section";
import { DetailPage } from "@/shared/detail-page";
import { ListPageHeader } from "@/shared/list-page";
import type { SearchParams } from "@/shared/urls";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("myConcerts");
  return { title: t("title"), ...HIDDEN };
}

/** The concerts the signed-in visitor marked; only its shell is prerendered. */
export default async function MyConcertsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  if (!signInSettings()) notFound();
  const t = await getTranslations("myConcerts");
  return (
    <DetailPage>
      <ListPageHeader id={PAGE_HEADING} title={t("title")} intro={t("intro")} />
      <Suspense fallback={<MyConcertsLoading />}>
        <MyConcertsSection searchParams={searchParams} />
      </Suspense>
    </DetailPage>
  );
}
