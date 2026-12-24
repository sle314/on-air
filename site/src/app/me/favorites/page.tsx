import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MyFavoritesLoading } from "@/favorites/my-favorites-loading";
import { MyFavoritesSection } from "@/favorites/my-favorites-section";
import { ListIntro } from "@/shared/list-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("favorites");
  return { title: t("title") };
}

/** What the signed-in visitor starred. */
export default async function MyFavoritesPage() {
  const t = await getTranslations("favorites");
  return (
    <>
      <ListIntro>{t("intro")}</ListIntro>
      <Suspense fallback={<MyFavoritesLoading />}>
        <MyFavoritesSection />
      </Suspense>
    </>
  );
}
