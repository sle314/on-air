"use client";

import { useTranslations } from "next-intl";
import { StarButton, StarError, StarIcon, StarText } from "@/favorites/favorite-star.style";
import { useFavoriteStar } from "@/favorites/use-favorite-star";
import type { FavoriteTarget } from "@/marks/favorite-target";

/** A signed-in visitor's star for keeping a song, artist, show or episode; nothing for anyone
 * else. */
export function FavoriteStar({ favorite, name }: { favorite: FavoriteTarget; name: string }) {
  const t = useTranslations("favorites");
  const star = useFavoriteStar(favorite);
  return (
    <>
      {star.shown && (
        <StarButton
          pressed={star.pressed}
          label={t("star", { name })}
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
