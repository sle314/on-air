"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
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
  const retry = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (takeFocus) retry.current?.focus();
  }, [takeFocus]);
  return (
    <p className="flex items-center gap-3 py-2 text-sm text-muted-foreground">
      {t("failed")}
      <Button ref={retry} size="sm" variant="outline" onClick={onRetry}>
        {t("retry")}
      </Button>
    </p>
  );
}
