"use client";

import { useTranslations } from "next-intl";
import { LoadFailedMessage } from "@/loading/load-failed.style";
import { useLoadFailed } from "@/loading/use-load-failed";
import { Button } from "@/shared/ui/button";

/** Says something couldn't be loaded, with a button to try again. */
export function LoadFailed({
  onRetry,
  takeFocus = false,
}: {
  onRetry: () => void;
  takeFocus?: boolean;
}) {
  const t = useTranslations("status");
  const { retryRef } = useLoadFailed(takeFocus);
  return (
    <LoadFailedMessage>
      {t("failed")}
      <Button ref={retryRef} size="sm" variant="outline" onClick={onRetry}>
        {t("retry")}
      </Button>
    </LoadFailedMessage>
  );
}
