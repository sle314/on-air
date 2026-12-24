"use client";

import { useTranslations } from "next-intl";
import { RowStarButton, RowStarError, RowStarIcon } from "@/favorites/row-favorite.style";
import { useRowFavorite } from "@/favorites/use-row-favorite";
import type { ListRow } from "@/list/rows";

type Favorite = NonNullable<ListRow["favorite"]>;

/** A row's star for a signed-in visitor; nothing for anyone else. */
export function RowFavorite({ favorite }: { favorite: Favorite }) {
  const t = useTranslations("favorites");
  const star = useRowFavorite(favorite);
  return (
    <>
      {star.shown && (
        <RowStarButton
          pressed={star.pressed}
          label={t("star", { name: favorite.name })}
          disabled={star.busy}
          onClick={star.toggle}
        >
          <RowStarIcon filled={star.pressed} />
        </RowStarButton>
      )}
      {star.error && <RowStarError>{t(star.error)}</RowStarError>}
    </>
  );
}
