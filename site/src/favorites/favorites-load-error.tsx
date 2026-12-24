"use client";

import { useTranslations } from "next-intl";
import { FavoritesLoadErrorText } from "@/favorites/favorites-load-error.style";
import { useFavoritesLoadError } from "@/favorites/use-favorites-load-error";

/** Above a list with stars: why none shows, when the visitor's favorites didn't come. */
export function FavoritesLoadError() {
  const t = useTranslations("favorites");
  const { failed } = useFavoritesLoadError();
  return failed ? <FavoritesLoadErrorText>{t("listLoadFailed")}</FavoritesLoadErrorText> : null;
}
