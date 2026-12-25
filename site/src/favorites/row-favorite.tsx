"use client";

import { useTranslations } from "next-intl";
import {
  RowFavoriteError,
  RowRemoveButton,
  RowRemoveIcon,
  RowRemoveText,
  RowStarButton,
  RowStarIcon,
} from "@/favorites/row-favorite.style";
import { useRowRemove, useRowStar } from "@/favorites/use-row-favorite";
import type { ListRow } from "@/list/rows";

type Favorite = NonNullable<ListRow["favorite"]>;

/** A row's star for a signed-in visitor, or "Remove" on their own list; nothing for anyone
 * else. */
export function RowFavorite({ favorite }: { favorite: Favorite }) {
  return favorite.remove ? <RowRemove favorite={favorite} /> : <RowStar favorite={favorite} />;
}

function RowStar({ favorite }: { favorite: Favorite }) {
  const t = useTranslations("favorites");
  const star = useRowStar(favorite);
  return (
    <>
      {star.shown && (
        <RowStarButton
          pressed={star.pressed}
          label={t("star", { name: favorite.name })}
          title={t(star.hint)}
          disabled={star.busy}
          onClick={star.toggle}
        >
          <RowStarIcon filled={star.pressed} />
        </RowStarButton>
      )}
      {star.error && <RowFavoriteError>{t(star.error)}</RowFavoriteError>}
    </>
  );
}

function RowRemove({ favorite }: { favorite: Favorite }) {
  const t = useTranslations("favorites");
  const { busy, error, remove } = useRowRemove(favorite);
  return (
    <>
      <RowRemoveButton label={t("removeRow", { name: favorite.name })} busy={busy} onClick={remove}>
        <RowRemoveIcon />
        <RowRemoveText>{t("remove")}</RowRemoveText>
      </RowRemoveButton>
      {error && <RowFavoriteError>{t(error)}</RowFavoriteError>}
    </>
  );
}
