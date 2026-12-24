"use client";

import { useTranslations } from "next-intl";
import {
  RowMarkButton,
  RowMarkError,
  RowMarkIcon,
  RowMarkText,
} from "@/marks/row-concert-mark.style";
import { useRowMark } from "@/marks/use-row-concert-mark";

/** "I was there" on a concert's row, for a signed-in visitor; nothing for anyone else, but a
 * word on why a change didn't go through. */
export function RowConcertMark({ concert }: { concert: { id: number; name: string } }) {
  const t = useTranslations("marks");
  const mark = useRowMark(concert.id, t("markRow", { name: concert.name }));
  return (
    <>
      {mark.shown && (
        <RowMarkButton
          pressed={mark.pressed}
          label={mark.label}
          disabled={mark.busy}
          onClick={mark.toggle}
        >
          <RowMarkIcon marked={mark.pressed} />
          <RowMarkText>{t("mark")}</RowMarkText>
        </RowMarkButton>
      )}
      {mark.error && <RowMarkError>{t(mark.error)}</RowMarkError>}
    </>
  );
}
