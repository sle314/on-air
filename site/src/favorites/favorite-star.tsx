"use client";

import { useTranslations } from "next-intl";
import { StarButton, StarError, StarIcon, StarText } from "@/favorites/favorite-star.style";
import { useFavoriteStar } from "@/favorites/use-favorite-star";
import type { NamedFavorite } from "@/marks/favorite-target";

/** A signed-in visitor's star for keeping what the page is about; nothing for anyone else. */
export function FavoriteStar({ favorite }: { favorite: NamedFavorite }) {
  const t = useTranslations("favorites");
  const star = useFavoriteStar(favorite);
  return (
    <>
      {star.shown && (
        <StarButton
          pressed={star.pressed}
          label={t("star", { name: favorite.name })}
          title={t(star.hint)}
          disabled={star.busy}
          onClick={star.toggle}
        >
          <StarIcon filled={star.pressed} />
          <StarText>{t("favorite")}</StarText>
        </StarButton>
      )}
      {star.error && <StarError>{t(star.error)}</StarError>}
    </>
  );
}
