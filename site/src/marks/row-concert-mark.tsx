"use client";

import { useTranslations } from "next-intl";
import type { ListRow } from "@/list/rows";
import {
  RowMarkButton,
  RowMarkError,
  RowMarkIcon,
  RowMarkText,
  RowUnmarkIcon,
} from "@/marks/row-concert-mark.style";
import { useRowMark, useRowUnmark } from "@/marks/use-row-concert-mark";

type Concert = NonNullable<ListRow["concert"]>;

/** A concert row's mark: "I was there" for a signed-in visitor, or "Unmark" on their own list. */
export function RowConcertMark({ concert }: { concert: Concert }) {
  return concert.unmark ? <RowUnmark concert={concert} /> : <RowMark concert={concert} />;
}

/** Nothing for a visitor not signed in, but a word on why a change didn't go through. */
function RowMark({ concert }: { concert: Concert }) {
  const t = useTranslations("marks");
  const mark = useRowMark(concert.id, t("markRow", { name: concert.name }));
  return (
    <>
      {mark.shown && (
        <RowMarkButton
          pressed={mark.pressed}
          label={mark.label}
          title={t(mark.hint)}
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

function RowUnmark({ concert }: { concert: Concert }) {
  const t = useTranslations("marks");
  const { busy, error, unmark } = useRowUnmark(concert.id);
  return (
    <>
      <RowMarkButton label={t("unmarkRow", { name: concert.name })} busy={busy} onClick={unmark}>
        <RowUnmarkIcon />
        <RowMarkText>{t("unmark")}</RowMarkText>
      </RowMarkButton>
      {error && <RowMarkError>{t(error)}</RowMarkError>}
    </>
  );
}
