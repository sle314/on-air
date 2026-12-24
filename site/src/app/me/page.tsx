import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MyConcertsLoading } from "@/marks/my-concerts-loading";
import { MyConcertsPageBody } from "@/marks/my-concerts-page.style";
import { MyConcertsSection } from "@/marks/my-concerts-section";
import { ListIntro } from "@/shared/list-page";
import type { SearchParams } from "@/shared/urls";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("myConcerts");
  return { title: t("title") };
}

/** The concerts the signed-in visitor marked. */
export default async function MyConcertsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const t = await getTranslations("myConcerts");
  return (
    <MyConcertsPageBody>
      <ListIntro>{t("intro")}</ListIntro>
      <Suspense fallback={<MyConcertsLoading />}>
        <MyConcertsSection searchParams={searchParams} />
      </Suspense>
    </MyConcertsPageBody>
  );
}
