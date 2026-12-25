"use client";

import { useTranslations } from "next-intl";
import type { ConcertMarkLabels } from "@/marks/concert-mark.helpers";
import { MarkBox, MarkButton, MarkError, MarkIcon } from "@/marks/concert-mark.style";
import { useConcertMark } from "@/marks/use-concert-mark";

/** "I was there" for a signed-in visitor; a way to sign in for everyone else. */
export function ConcertMark({ eventId, labels }: { eventId: number; labels: ConcertMarkLabels }) {
  const t = useTranslations("marks");
  const { signedOut, marked, hint, checking, failed, signIn, toggle } = useConcertMark(eventId);
  return (
    <MarkBox>
      {signedOut ? (
        <MarkButton onClick={signIn}>{labels.signIn}</MarkButton>
      ) : (
        <MarkButton onClick={toggle} pressed={marked} title={t(hint)} disabled={checking}>
          <MarkIcon marked={marked} />
          {labels.mark}
        </MarkButton>
      )}
      {failed && <MarkError>{labels.failed}</MarkError>}
    </MarkBox>
  );
}
